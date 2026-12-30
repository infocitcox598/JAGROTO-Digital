import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ROOM_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const MAX_ROOMS = 500;
const ROOM_ID_REGEX = /^[a-f0-9]{16}$/;

interface GuestMediaState {
  videoEnabled: boolean;
  audioEnabled: boolean;
  facingMode: 'user' | 'environment';
}

interface RoomSession {
  roomId: string;
  hostTokenHash: Buffer;
  createdAt: number;
  lastActivityAt: number;
  hostWs: WebSocket | null;
  guestWs: WebSocket | null;
  guestName: string;
  guestMedia: GuestMediaState;
}

const rooms = new Map<string, RoomSession>();

// Per-IP rate limit for session creation
const CREATE_WINDOW_MS = 10 * 60 * 1000;
const CREATE_LIMIT = 30;
const createBuckets = new Map<string, { count: number; resetAt: number }>();

function allowCreateSession(ip: string): boolean {
  const now = Date.now();
  const entry = createBuckets.get(ip);
  if (!entry || entry.resetAt <= now) {
    createBuckets.set(ip, { count: 1, resetAt: now + CREATE_WINDOW_MS });
    return true;
  }
  entry.count += 1;
  return entry.count <= CREATE_LIMIT;
}

function hashToken(token: string): Buffer {
  return crypto.createHash('sha256').update(token, 'utf8').digest();
}

function verifyHostToken(provided: string, expectedHash: Buffer): boolean {
  if (!provided || typeof provided !== 'string') return false;
  const providedHash = hashToken(provided);
  return crypto.timingSafeEqual(providedHash, expectedHash);
}

function sanitizeDisplayName(value: unknown): string {
  if (typeof value !== 'string') return 'রিপোর্টার';
  const cleaned = value.replace(/[\x00-\x1f\x7f<>]/g, '').trim().slice(0, 40);
  return cleaned || 'রিপোর্টার';
}

function sendJson(ws: WebSocket | null, payload: Record<string, unknown>): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // Ignore closed socket send errors
  }
}

// Cleanup expired rooms & rate-limit buckets every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [id, room] of rooms.entries()) {
    const expired = now - room.lastActivityAt > ROOM_TTL_MS;
    if (expired) {
      room.hostWs?.close(1000, 'Session expired');
      room.guestWs?.close(1000, 'Session expired');
      rooms.delete(id);
    }
  }
  for (const [ip, bucket] of createBuckets.entries()) {
    if (bucket.resetAt <= now) createBuckets.delete(ip);
  }
}, 5 * 60 * 1000).unref();

interface ClientMeta {
  roomId: string;
  role: 'host' | 'guest';
}

const socketMeta = new WeakMap<WebSocket, ClientMeta>();

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  // Create a new isolated Remote Camera invite session
  app.post('/api/remote-cam/session', (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!allowCreateSession(ip)) {
      res.status(429).json({ error: 'অতিরিক্ত লিংক তৈরি হয়েছে। কিছুক্ষণ পর চেষ্টা করুন।' });
      return;
    }

    if (rooms.size >= MAX_ROOMS) {
      // Evict oldest inactive room first
      let oldestId: string | null = null;
      let oldestTs = Infinity;
      for (const [id, room] of rooms.entries()) {
        if (!room.hostWs && !room.guestWs && room.lastActivityAt < oldestTs) {
          oldestTs = room.lastActivityAt;
          oldestId = id;
        }
      }
      if (oldestId) rooms.delete(oldestId);
    }

    const roomId = crypto.randomBytes(8).toString('hex');
    const hostToken = crypto.randomBytes(16).toString('hex');
    const now = Date.now();

    rooms.set(roomId, {
      roomId,
      hostTokenHash: hashToken(hostToken),
      createdAt: now,
      lastActivityAt: now,
      hostWs: null,
      guestWs: null,
      guestName: '',
      guestMedia: {
        videoEnabled: true,
        audioEnabled: true,
        facingMode: 'user',
      },
    });

    res.status(201).json({
      roomId,
      hostToken,
      guestPath: `/?guest-cam=${roomId}`,
    });
  });

  // Check if an invite room exists (returns non-sensitive info only)
  app.get('/api/remote-cam/session/:roomId', (req: Request, res: Response) => {
    const roomId = String(req.params.roomId || '');
    if (!ROOM_ID_REGEX.test(roomId)) {
      res.status(404).json({ exists: false, error: 'অবৈধ রিমোট ক্যামেরা লিংক।' });
      return;
    }
    const room = rooms.get(roomId);
    if (!room) {
      res.status(404).json({ exists: false, error: 'এই লিংকটি মেয়াদোত্তীর্ণ বা বন্ধ হয়ে গেছে।' });
      return;
    }
    res.status(200).json({
      exists: true,
      hostOnline: Boolean(room.hostWs && room.hostWs.readyState === WebSocket.OPEN),
      guestConnected: Boolean(room.guestWs && room.guestWs.readyState === WebSocket.OPEN),
      guestName: room.guestName || null,
    });
  });

  // Close & invalidate an invite room (authenticated by hostToken)
  app.delete('/api/remote-cam/session/:roomId', (req: Request, res: Response) => {
    const roomId = String(req.params.roomId || '');
    const authHeader = req.headers.authorization ?? '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!ROOM_ID_REGEX.test(roomId)) {
      res.status(404).json({ ok: false });
      return;
    }
    const room = rooms.get(roomId);
    if (!room) {
      res.status(200).json({ ok: true });
      return;
    }
    if (!verifyHostToken(token, room.hostTokenHash)) {
      res.status(401).json({ error: 'অননুমোদিত অনুরোধ।' });
      return;
    }

    sendJson(room.guestWs, { type: 'session:closed' });
    room.guestWs?.close(1000, 'Session closed by host');
    room.hostWs?.close(1000, 'Session closed by host');
    rooms.delete(roomId);
    res.status(200).json({ ok: true });
  });

  const httpServer = http.createServer(app);

  // WebSocket signaling server attached to same HTTP server & port 3000
  const wss = new WebSocketServer({
    server: httpServer,
    path: '/ws/remote-cam',
    maxPayload: 64 * 1024,
  });

  wss.on('connection', (ws: WebSocket) => {
    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString('utf8')) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';

      if (type === 'peer:ping') {
        sendJson(ws, { type: 'peer:pong', ts: Date.now() });
        return;
      }

      if (type === 'join') {
        const roomId = typeof msg.roomId === 'string' ? msg.roomId.trim() : '';
        const role = msg.role === 'host' || msg.role === 'guest' ? msg.role : null;

        if (!role || !ROOM_ID_REGEX.test(roomId)) {
          sendJson(ws, { type: 'error', message: 'অবৈধ রুম আইডি বা রোল।' });
          ws.close(1008, 'Invalid room or role');
          return;
        }

        const room = rooms.get(roomId);
        if (!room) {
          sendJson(ws, {
            type: 'error',
            message: 'এই ক্যামেরা লিংকটি বন্ধ অথবা মেয়াদোত্তীর্ণ হয়ে গেছে।',
          });
          ws.close(1008, 'Room not found');
          return;
        }

        room.lastActivityAt = Date.now();

        if (role === 'host') {
          const hostToken = typeof msg.hostToken === 'string' ? msg.hostToken : '';
          if (!verifyHostToken(hostToken, room.hostTokenHash)) {
            sendJson(ws, { type: 'error', message: 'হোস্ট টোকেন সঠিক নয়।' });
            ws.close(1008, 'Unauthorized host');
            return;
          }

          if (room.hostWs && room.hostWs !== ws) {
            try {
              room.hostWs.close(1000, 'Replaced by new host connection');
            } catch {
              // ignore
            }
          }
          room.hostWs = ws;
          socketMeta.set(ws, { roomId, role: 'host' });

          sendJson(ws, {
            type: 'joined',
            role: 'host',
            roomId,
            guestOnline: Boolean(room.guestWs && room.guestWs.readyState === WebSocket.OPEN),
            guestName: room.guestName || null,
            guestMedia: room.guestMedia,
          });

          if (room.guestWs && room.guestWs.readyState === WebSocket.OPEN) {
            sendJson(room.guestWs, { type: 'host:online' });
          }
          return;
        }

        // role === 'guest'
        const guestName = sanitizeDisplayName(msg.name);
        if (room.guestWs && room.guestWs !== ws && room.guestWs.readyState === WebSocket.OPEN) {
          // Notify previous guest and replace cleanly so reconnects work smoothly
          sendJson(room.guestWs, { type: 'session:replaced' });
          try {
            room.guestWs.close(1000, 'Replaced by newer guest session');
          } catch {
            // ignore
          }
        }

        room.guestWs = ws;
        room.guestName = guestName;
        socketMeta.set(ws, { roomId, role: 'guest' });

        sendJson(ws, {
          type: 'joined',
          role: 'guest',
          roomId,
          hostOnline: Boolean(room.hostWs && room.hostWs.readyState === WebSocket.OPEN),
        });

        sendJson(room.hostWs, {
          type: 'guest:joined',
          name: guestName,
          media: room.guestMedia,
        });
        return;
      }

      // All subsequent signaling messages require an already-joined socket
      const meta = socketMeta.get(ws);
      if (!meta) return;
      const room = rooms.get(meta.roomId);
      if (!room) return;
      room.lastActivityAt = Date.now();

      if (type === 'webrtc:offer' && meta.role === 'guest') {
        sendJson(room.hostWs, { type: 'webrtc:offer', sdp: msg.sdp });
      } else if (type === 'webrtc:answer' && meta.role === 'host') {
        sendJson(room.guestWs, { type: 'webrtc:answer', sdp: msg.sdp });
      } else if (type === 'webrtc:ice') {
        const target = meta.role === 'host' ? room.guestWs : room.hostWs;
        sendJson(target, { type: 'webrtc:ice', candidate: msg.candidate });
      } else if (type === 'guest:media-state' && meta.role === 'guest') {
        const nextMedia: GuestMediaState = {
          videoEnabled: Boolean(msg.videoEnabled),
          audioEnabled: Boolean(msg.audioEnabled),
          facingMode: msg.facingMode === 'environment' ? 'environment' : 'user',
        };
        room.guestMedia = nextMedia;
        sendJson(room.hostWs, { type: 'guest:media-state', media: nextMedia });
      } else if (type === 'host:request-offer' && meta.role === 'host') {
        sendJson(room.guestWs, { type: 'host:request-offer' });
      } else if (type === 'host:kick' && meta.role === 'host') {
        sendJson(room.guestWs, { type: 'host:kicked' });
        room.guestWs?.close(1000, 'Disconnected by studio host');
        room.guestWs = null;
        room.guestName = '';
        sendJson(room.hostWs, { type: 'guest:left' });
      }
    });

    ws.on('close', () => {
      const meta = socketMeta.get(ws);
      if (!meta) return;
      const room = rooms.get(meta.roomId);
      if (!room) return;

      if (meta.role === 'host' && room.hostWs === ws) {
        room.hostWs = null;
        sendJson(room.guestWs, { type: 'host:offline' });
      } else if (meta.role === 'guest' && room.guestWs === ws) {
        room.guestWs = null;
        room.guestName = '';
        sendJson(room.hostWs, { type: 'guest:left' });
      }
    });
  });

  // Mount Vite middleware in dev, or serve static dist/ in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[JAGROTO Digital] Studio & WebRTC Signaling Server running on port ${PORT}`);
  });
}

void startServer();
