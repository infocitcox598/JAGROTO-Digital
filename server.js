// server.ts
import crypto from "node:crypto";
import http from "node:http";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import express from "express";
import { WebSocket, WebSocketServer } from "ws";
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number.parseInt(process.env.PORT ?? "3000", 10) || 3e3;
var IS_PROD = process.env.NODE_ENV === "production";
var ROOM_TTL_MS = 6 * 60 * 60 * 1e3;
var MAX_ROOMS = 500;
var ROOM_ID_REGEX = /^[a-f0-9]{16}$/;
var rooms = /* @__PURE__ */ new Map();
var CREATE_WINDOW_MS = 10 * 60 * 1e3;
var CREATE_LIMIT = 30;
var createBuckets = /* @__PURE__ */ new Map();
function allowCreateSession(ip) {
  const now = Date.now();
  const entry = createBuckets.get(ip);
  if (!entry || entry.resetAt <= now) {
    createBuckets.set(ip, { count: 1, resetAt: now + CREATE_WINDOW_MS });
    return true;
  }
  entry.count += 1;
  return entry.count <= CREATE_LIMIT;
}
function hashToken(token) {
  return crypto.createHash("sha256").update(token, "utf8").digest();
}
function verifyHostToken(provided, expectedHash) {
  if (!provided || typeof provided !== "string") return false;
  const providedHash = hashToken(provided);
  return crypto.timingSafeEqual(providedHash, expectedHash);
}
function sanitizeDisplayName(value) {
  if (typeof value !== "string") return "\u09B0\u09BF\u09AA\u09CB\u09B0\u09CD\u099F\u09BE\u09B0";
  const cleaned = value.replace(/[\x00-\x1f\x7f<>]/g, "").trim().slice(0, 40);
  return cleaned || "\u09B0\u09BF\u09AA\u09CB\u09B0\u09CD\u099F\u09BE\u09B0";
}
function sendJson(ws, payload) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
  }
}
setInterval(() => {
  const now = Date.now();
  for (const [id, room] of rooms.entries()) {
    const expired = now - room.lastActivityAt > ROOM_TTL_MS;
    if (expired) {
      room.hostWs?.close(1e3, "Session expired");
      room.guestWs?.close(1e3, "Session expired");
      rooms.delete(id);
    }
  }
  for (const [ip, bucket] of createBuckets.entries()) {
    if (bucket.resetAt <= now) createBuckets.delete(ip);
  }
}, 5 * 60 * 1e3).unref();
var socketMeta = /* @__PURE__ */ new WeakMap();
async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "16kb" }));
  app.post("/api/remote-cam/session", (req, res) => {
    const ip = req.ip || "unknown";
    if (!allowCreateSession(ip)) {
      res.status(429).json({ error: "\u0985\u09A4\u09BF\u09B0\u09BF\u0995\u09CD\u09A4 \u09B2\u09BF\u0982\u0995 \u09A4\u09C8\u09B0\u09BF \u09B9\u09AF\u09BC\u09C7\u099B\u09C7\u0964 \u0995\u09BF\u099B\u09C1\u0995\u09CD\u09B7\u09A3 \u09AA\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964" });
      return;
    }
    if (rooms.size >= MAX_ROOMS) {
      let oldestId = null;
      let oldestTs = Infinity;
      for (const [id, room] of rooms.entries()) {
        if (!room.hostWs && !room.guestWs && room.lastActivityAt < oldestTs) {
          oldestTs = room.lastActivityAt;
          oldestId = id;
        }
      }
      if (oldestId) rooms.delete(oldestId);
    }
    const roomId = crypto.randomBytes(8).toString("hex");
    const hostToken = crypto.randomBytes(16).toString("hex");
    const now = Date.now();
    rooms.set(roomId, {
      roomId,
      hostTokenHash: hashToken(hostToken),
      createdAt: now,
      lastActivityAt: now,
      hostWs: null,
      guestWs: null,
      guestName: "",
      guestMedia: {
        videoEnabled: true,
        audioEnabled: true,
        facingMode: "user"
      }
    });
    res.status(201).json({
      roomId,
      hostToken,
      guestPath: `/?guest-cam=${roomId}`
    });
  });
  app.get("/api/remote-cam/session/:roomId", (req, res) => {
    const roomId = String(req.params.roomId || "");
    if (!ROOM_ID_REGEX.test(roomId)) {
      res.status(404).json({ exists: false, error: "\u0985\u09AC\u09C8\u09A7 \u09B0\u09BF\u09AE\u09CB\u099F \u0995\u09CD\u09AF\u09BE\u09AE\u09C7\u09B0\u09BE \u09B2\u09BF\u0982\u0995\u0964" });
      return;
    }
    const room = rooms.get(roomId);
    if (!room) {
      res.status(404).json({ exists: false, error: "\u098F\u0987 \u09B2\u09BF\u0982\u0995\u099F\u09BF \u09AE\u09C7\u09AF\u09BC\u09BE\u09A6\u09CB\u09A4\u09CD\u09A4\u09C0\u09B0\u09CD\u09A3 \u09AC\u09BE \u09AC\u09A8\u09CD\u09A7 \u09B9\u09AF\u09BC\u09C7 \u0997\u09C7\u099B\u09C7\u0964" });
      return;
    }
    res.status(200).json({
      exists: true,
      hostOnline: Boolean(room.hostWs && room.hostWs.readyState === WebSocket.OPEN),
      guestConnected: Boolean(room.guestWs && room.guestWs.readyState === WebSocket.OPEN),
      guestName: room.guestName || null
    });
  });
  app.delete("/api/remote-cam/session/:roomId", (req, res) => {
    const roomId = String(req.params.roomId || "");
    const authHeader = req.headers.authorization ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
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
      res.status(401).json({ error: "\u0985\u09A8\u09A8\u09C1\u09AE\u09CB\u09A6\u09BF\u09A4 \u0985\u09A8\u09C1\u09B0\u09CB\u09A7\u0964" });
      return;
    }
    sendJson(room.guestWs, { type: "session:closed" });
    room.guestWs?.close(1e3, "Session closed by host");
    room.hostWs?.close(1e3, "Session closed by host");
    rooms.delete(roomId);
    res.status(200).json({ ok: true });
  });
  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({
    server: httpServer,
    path: "/ws/remote-cam",
    maxPayload: 64 * 1024
  });
  wss.on("connection", (ws) => {
    ws.on("message", (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString("utf8"));
      } catch {
        return;
      }
      const type = typeof msg.type === "string" ? msg.type : "";
      if (type === "peer:ping") {
        sendJson(ws, { type: "peer:pong", ts: Date.now() });
        return;
      }
      if (type === "join") {
        const roomId = typeof msg.roomId === "string" ? msg.roomId.trim() : "";
        const role = msg.role === "host" || msg.role === "guest" ? msg.role : null;
        if (!role || !ROOM_ID_REGEX.test(roomId)) {
          sendJson(ws, { type: "error", message: "\u0985\u09AC\u09C8\u09A7 \u09B0\u09C1\u09AE \u0986\u0987\u09A1\u09BF \u09AC\u09BE \u09B0\u09CB\u09B2\u0964" });
          ws.close(1008, "Invalid room or role");
          return;
        }
        const room2 = rooms.get(roomId);
        if (!room2) {
          sendJson(ws, {
            type: "error",
            message: "\u098F\u0987 \u0995\u09CD\u09AF\u09BE\u09AE\u09C7\u09B0\u09BE \u09B2\u09BF\u0982\u0995\u099F\u09BF \u09AC\u09A8\u09CD\u09A7 \u0985\u09A5\u09AC\u09BE \u09AE\u09C7\u09AF\u09BC\u09BE\u09A6\u09CB\u09A4\u09CD\u09A4\u09C0\u09B0\u09CD\u09A3 \u09B9\u09AF\u09BC\u09C7 \u0997\u09C7\u099B\u09C7\u0964"
          });
          ws.close(1008, "Room not found");
          return;
        }
        room2.lastActivityAt = Date.now();
        if (role === "host") {
          const hostToken = typeof msg.hostToken === "string" ? msg.hostToken : "";
          if (!verifyHostToken(hostToken, room2.hostTokenHash)) {
            sendJson(ws, { type: "error", message: "\u09B9\u09CB\u09B8\u09CD\u099F \u099F\u09CB\u0995\u09C7\u09A8 \u09B8\u09A0\u09BF\u0995 \u09A8\u09AF\u09BC\u0964" });
            ws.close(1008, "Unauthorized host");
            return;
          }
          if (room2.hostWs && room2.hostWs !== ws) {
            try {
              room2.hostWs.close(1e3, "Replaced by new host connection");
            } catch {
            }
          }
          room2.hostWs = ws;
          socketMeta.set(ws, { roomId, role: "host" });
          sendJson(ws, {
            type: "joined",
            role: "host",
            roomId,
            guestOnline: Boolean(room2.guestWs && room2.guestWs.readyState === WebSocket.OPEN),
            guestName: room2.guestName || null,
            guestMedia: room2.guestMedia
          });
          if (room2.guestWs && room2.guestWs.readyState === WebSocket.OPEN) {
            sendJson(room2.guestWs, { type: "host:online" });
          }
          return;
        }
        const guestName = sanitizeDisplayName(msg.name);
        if (room2.guestWs && room2.guestWs !== ws && room2.guestWs.readyState === WebSocket.OPEN) {
          sendJson(room2.guestWs, { type: "session:replaced" });
          try {
            room2.guestWs.close(1e3, "Replaced by newer guest session");
          } catch {
          }
        }
        room2.guestWs = ws;
        room2.guestName = guestName;
        socketMeta.set(ws, { roomId, role: "guest" });
        sendJson(ws, {
          type: "joined",
          role: "guest",
          roomId,
          hostOnline: Boolean(room2.hostWs && room2.hostWs.readyState === WebSocket.OPEN)
        });
        sendJson(room2.hostWs, {
          type: "guest:joined",
          name: guestName,
          media: room2.guestMedia
        });
        return;
      }
      const meta = socketMeta.get(ws);
      if (!meta) return;
      const room = rooms.get(meta.roomId);
      if (!room) return;
      room.lastActivityAt = Date.now();
      if (type === "webrtc:offer" && meta.role === "guest") {
        sendJson(room.hostWs, { type: "webrtc:offer", sdp: msg.sdp });
      } else if (type === "webrtc:answer" && meta.role === "host") {
        sendJson(room.guestWs, { type: "webrtc:answer", sdp: msg.sdp });
      } else if (type === "webrtc:ice") {
        const target = meta.role === "host" ? room.guestWs : room.hostWs;
        sendJson(target, { type: "webrtc:ice", candidate: msg.candidate });
      } else if (type === "guest:media-state" && meta.role === "guest") {
        const nextMedia = {
          videoEnabled: Boolean(msg.videoEnabled),
          audioEnabled: Boolean(msg.audioEnabled),
          facingMode: msg.facingMode === "environment" ? "environment" : "user"
        };
        room.guestMedia = nextMedia;
        sendJson(room.hostWs, { type: "guest:media-state", media: nextMedia });
      } else if (type === "host:request-offer" && meta.role === "host") {
        sendJson(room.guestWs, { type: "host:request-offer" });
      } else if (type === "host:kick" && meta.role === "host") {
        sendJson(room.guestWs, { type: "host:kicked" });
        room.guestWs?.close(1e3, "Disconnected by studio host");
        room.guestWs = null;
        room.guestName = "";
        sendJson(room.hostWs, { type: "guest:left" });
      }
    });
    ws.on("close", () => {
      const meta = socketMeta.get(ws);
      if (!meta) return;
      const room = rooms.get(meta.roomId);
      if (!room) return;
      if (meta.role === "host" && room.hostWs === ws) {
        room.hostWs = null;
        sendJson(room.guestWs, { type: "host:offline" });
      } else if (meta.role === "guest" && room.guestWs === ws) {
        room.guestWs = null;
        room.guestName = "";
        sendJson(room.hostWs, { type: "guest:left" });
      }
    });
  });
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== "true"
      },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`[JAGROTO Digital] Studio & WebRTC Signaling Server running on port ${PORT}`);
  });
}
void startServer();
