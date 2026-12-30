import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';

dotenv.config();

type PlatformId = 'facebook' | 'youtube';
type StartTarget = PlatformId | 'both';
type TargetState = 'idle' | 'starting' | 'live' | 'stopping' | 'error';

interface StreamQualityConfig {
  resolution: '1920x1080' | '1280x720' | '854x480';
  fps: 24 | 30 | 60;
  videoBitrateKbps: number;
  audioBitrateKbps: number;
  preset: 'ultrafast' | 'superfast' | 'veryfast' | 'faster' | 'fast' | 'medium';
}

interface DestinationCredentials {
  rtmpsUrl: string;
  streamKey: string;
}

interface PlatformTelemetry {
  fps: number | null;
  bitrateKbps: number | null;
  framesSent: number;
  dropFrames: number;
  outTimeSec: number;
}

interface PlatformRuntime {
  id: PlatformId;
  status: TargetState;
  startedAt: number | null;
  lastError: string | null;
  process: ChildProcessWithoutNullStreams | null;
  activeKeyForRedaction: string | null;
  activeUrlForRedaction: string | null;
  stoppingRequested: boolean;
  progressBuffer: string;
  telemetry: PlatformTelemetry;
}

const PORT = Number.parseInt(process.env.PORT ?? '8080', 10) || 8080;
const STUDIO_API_TOKEN = (process.env.STUDIO_API_TOKEN ?? '').trim();
const MEDIAMTX_RTSP_INPUT_URL = (
  process.env.MEDIAMTX_RTSP_INPUT_URL ?? 'rtsp://mediamtx:8554/jagroto/program'
).trim();
const MEDIAMTX_HEALTH_URL = (
  process.env.MEDIAMTX_HEALTH_URL ?? 'http://mediamtx:9997/v3/paths/list'
).trim();
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const VALID_RESOLUTIONS = new Set<StreamQualityConfig['resolution']>([
  '1920x1080',
  '1280x720',
  '854x480',
]);
const VALID_FPS = new Set<number>([24, 30, 60]);
const VALID_PRESETS = new Set<StreamQualityConfig['preset']>([
  'ultrafast',
  'superfast',
  'veryfast',
  'faster',
  'fast',
  'medium',
]);

const PLATFORM_ALLOWED_HOSTS: Record<PlatformId, { exact: Set<string>; suffixes: string[] }> = {
  facebook: {
    exact: new Set(['live-api-s.facebook.com', 'rtmps-api.facebook.com']),
    suffixes: ['.facebook.com'],
  },
  youtube: {
    exact: new Set([
      'a.rtmps.youtube.com',
      'b.rtmps.youtube.com',
      'x.rtmps.youtube.com',
    ]),
    suffixes: ['.youtube.com'],
  },
};

function createEmptyTelemetry(): PlatformTelemetry {
  return {
    fps: null,
    bitrateKbps: null,
    framesSent: 0,
    dropFrames: 0,
    outTimeSec: 0,
  };
}

function createRuntime(id: PlatformId): PlatformRuntime {
  return {
    id,
    status: 'idle',
    startedAt: null,
    lastError: null,
    process: null,
    activeKeyForRedaction: null,
    activeUrlForRedaction: null,
    stoppingRequested: false,
    progressBuffer: '',
    telemetry: createEmptyTelemetry(),
  };
}

const runtimes: Record<PlatformId, PlatformRuntime> = {
  facebook: createRuntime('facebook'),
  youtube: createRuntime('youtube'),
};

// Lightweight in-memory rate limiter (no external dependency)
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 120;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    next();
    return;
  }
  entry.count += 1;
  if (entry.count > RATE_LIMIT_MAX_REQUESTS) {
    res.status(429).json({ error: 'অতিরিক্ত অনুরোধ পাঠানো হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।' });
    return;
  }
  next();
}

// Periodically prune expired rate-limit buckets
setInterval(() => {
  const now = Date.now();
  for (const [ip, bucket] of rateBuckets.entries()) {
    if (bucket.resetAt <= now) {
      rateBuckets.delete(ip);
    }
  }
}, RATE_LIMIT_WINDOW_MS).unref();

function safeCompareToken(provided: string, expected: string): boolean {
  const providedDigest = crypto.createHash('sha256').update(provided, 'utf8').digest();
  const expectedDigest = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(providedDigest, expectedDigest);
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!STUDIO_API_TOKEN) {
    res.status(503).json({
      error: 'সার্ভারে STUDIO_API_TOKEN কনফিগার করা হয়নি। আগে .env ফাইল সেটআপ করুন।',
    });
    return;
  }
  const authHeader = req.headers.authorization ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'অনুমোদিত Bearer টোকেন প্রয়োজন।' });
    return;
  }
  const providedToken = authHeader.slice('Bearer '.length).trim();
  if (!providedToken || !safeCompareToken(providedToken, STUDIO_API_TOKEN)) {
    res.status(401).json({ error: 'ভুল API টোকেন। অনুগ্রহ করে সঠিক টোকেন দিন।' });
    return;
  }
  next();
}

function redactSensitiveText(text: string, runtime?: PlatformRuntime): string {
  let clean = text;
  if (runtime?.activeKeyForRedaction) {
    clean = clean.split(runtime.activeKeyForRedaction).join('[REDACTED_KEY]');
  }
  if (runtime?.activeUrlForRedaction) {
    clean = clean.split(runtime.activeUrlForRedaction).join('[REDACTED_URL]');
  }
  // Remove any RTMPS/RTMP/RTSP URLs and query strings defensively
  clean = clean.replace(/rtmps?:\/\/\S+/gi, '[REDACTED_RTMPS]');
  clean = clean.replace(/rtsps?:\/\/\S+/gi, '[REDACTED_RTSP]');
  clean = clean.replace(/[\r\n\t]+/g, ' ').trim();
  if (clean.length > 260) {
    clean = `${clean.slice(0, 260)}...`;
  }
  return clean;
}

function isValidRtspInputUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'rtsp:' || parsed.protocol === 'rtsps:';
  } catch {
    return false;
  }
}

function validateDestination(
  platform: PlatformId,
  raw: unknown,
): { ok: true; value: DestinationCredentials } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      error: `${platform === 'facebook' ? 'Facebook' : 'YouTube'} এর RTMPS তথ্য অনুপস্থিত।`,
    };
  }
  const record = raw as Record<string, unknown>;
  const rtmpsUrl = typeof record.rtmpsUrl === 'string' ? record.rtmpsUrl.trim() : '';
  const streamKey = typeof record.streamKey === 'string' ? record.streamKey.trim() : '';

  if (!rtmpsUrl) {
    return {
      ok: false,
      error: `${platform === 'facebook' ? 'Facebook' : 'YouTube'} RTMPS URL দিন।`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(rtmpsUrl);
  } catch {
    return { ok: false, error: 'অবৈধ RTMPS URL ফরম্যাট।' };
  }

  if (parsed.protocol !== 'rtmps:') {
    return { ok: false, error: 'নিরাপত্তার জন্য শুধুমাত্র rtmps:// URL গ্রহণযোগ্য।' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'RTMPS URL এ ইউজারনেম বা পাসওয়ার্ড রাখা যাবে না।' };
  }

  const host = parsed.hostname.toLowerCase();
  const rules = PLATFORM_ALLOWED_HOSTS[platform];
  const hostAllowed =
    rules.exact.has(host) || rules.suffixes.some((suffix) => host.endsWith(suffix));

  if (!hostAllowed) {
    return {
      ok: false,
      error:
        platform === 'facebook'
          ? 'অনুমোদিত নয় এমন Facebook RTMPS সার্ভার হোস্ট।'
          : 'অনুমোদিত নয় এমন YouTube RTMPS সার্ভার হোস্ট।',
    };
  }

  if (!streamKey || streamKey.length < 4 || streamKey.length > 256) {
    return {
      ok: false,
      error: `${platform === 'facebook' ? 'Facebook' : 'YouTube'} স্ট্রিম কী সঠিক নয়।`,
    };
  }

  if (
    streamKey.startsWith('-') ||
    /[\s"'`;\\$<>|&\x00-\x1f\x7f]/.test(streamKey)
  ) {
    return {
      ok: false,
      error: 'স্ট্রিম কী-তে অবৈধ চিহ্ন বা ফাঁকা স্থান রয়েছে।',
    };
  }

  return {
    ok: true,
    value: {
      rtmpsUrl: rtmpsUrl.replace(/\/+$/, ''),
      streamKey,
    },
  };
}

function validateQuality(
  raw: unknown,
): { ok: true; value: StreamQualityConfig } | { ok: false; error: string } {
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const resolution =
    typeof input.resolution === 'string' &&
    VALID_RESOLUTIONS.has(input.resolution as StreamQualityConfig['resolution'])
      ? (input.resolution as StreamQualityConfig['resolution'])
      : '1280x720';

  const fpsNum = Number(input.fps);
  const fps = VALID_FPS.has(fpsNum) ? (fpsNum as 24 | 30 | 60) : 30;

  const videoBitrateRaw = Number(input.videoBitrateKbps);
  const videoBitrateKbps = Number.isFinite(videoBitrateRaw)
    ? Math.min(12000, Math.max(500, Math.round(videoBitrateRaw)))
    : 4500;

  const audioBitrateRaw = Number(input.audioBitrateKbps);
  const audioBitrateKbps = Number.isFinite(audioBitrateRaw)
    ? Math.min(320, Math.max(64, Math.round(audioBitrateRaw)))
    : 128;

  const preset =
    typeof input.preset === 'string' &&
    VALID_PRESETS.has(input.preset as StreamQualityConfig['preset'])
      ? (input.preset as StreamQualityConfig['preset'])
      : 'veryfast';

  return {
    ok: true,
    value: { resolution, fps, videoBitrateKbps, audioBitrateKbps, preset },
  };
}

function serializePlatform(runtime: PlatformRuntime) {
  const durationSec =
    runtime.startedAt && (runtime.status === 'live' || runtime.status === 'starting')
      ? Math.max(0, Math.floor((Date.now() - runtime.startedAt) / 1000))
      : 0;
  return {
    id: runtime.id,
    status: runtime.status,
    startedAt: runtime.startedAt,
    durationSec,
    lastError: runtime.lastError,
    telemetry: {
      fps: runtime.telemetry.fps,
      bitrateKbps: runtime.telemetry.bitrateKbps,
      framesSent: runtime.telemetry.framesSent,
      dropFrames: runtime.telemetry.dropFrames,
      outTimeSec: runtime.telemetry.outTimeSec,
    },
  };
}

function buildStatusPayload() {
  const onAir = runtimes.facebook.status === 'live' || runtimes.youtube.status === 'live';
  return {
    onAir,
    updatedAt: new Date().toISOString(),
    platforms: {
      facebook: serializePlatform(runtimes.facebook),
      youtube: serializePlatform(runtimes.youtube),
    },
  };
}

function checkFfmpegAvailable(): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (ok: boolean) => {
      if (!settled) {
        settled = true;
        resolve(ok);
      }
    };
    try {
      const child = spawn('ffmpeg', ['-version'], { shell: false });
      child.on('error', () => done(false));
      child.on('close', (code) => done(code === 0));
      setTimeout(() => {
        try {
          child.kill('SIGTERM');
        } catch {
          // ignore
        }
        done(false);
      }, 2500).unref();
    } catch {
      done(false);
    }
  });
}

async function checkMediaMtxHealth(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(MEDIAMTX_HEALTH_URL, {
      method: 'GET',
      signal: controller.signal,
    });
    clearTimeout(timeout);
    return res.ok;
  } catch {
    return false;
  }
}

function parseProgressBlock(runtime: PlatformRuntime, chunkText: string): void {
  runtime.progressBuffer += chunkText;
  const lines = runtime.progressBuffer.split(/\r?\n/);
  runtime.progressBuffer = lines.pop() ?? '';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    const val = line.slice(eqIndex + 1).trim();

    if (key === 'fps') {
      const num = Number.parseFloat(val);
      if (Number.isFinite(num)) runtime.telemetry.fps = Math.round(num * 10) / 10;
    } else if (key === 'frame') {
      const num = Number.parseInt(val, 10);
      if (Number.isFinite(num) && num >= 0) {
        runtime.telemetry.framesSent = num;
        if (num > 0 && runtime.status === 'starting' && !runtime.stoppingRequested) {
          runtime.status = 'live';
          runtime.lastError = null;
        }
      }
    } else if (key === 'drop_frames') {
      const num = Number.parseInt(val, 10);
      if (Number.isFinite(num) && num >= 0) runtime.telemetry.dropFrames = num;
    } else if (key === 'bitrate') {
      const match = /^([0-9.]+)\s*kbits\/s$/i.exec(val);
      if (match) {
        const kbps = Number.parseFloat(match[1]);
        if (Number.isFinite(kbps)) runtime.telemetry.bitrateKbps = Math.round(kbps);
      }
    } else if (key === 'out_time_us' || key === 'out_time_ms') {
      const num = Number.parseInt(val, 10);
      if (Number.isFinite(num) && num >= 0) {
        const sec = Math.floor(num / 1_000_000);
        runtime.telemetry.outTimeSec = sec;
      }
    }
  }
}

function buildFfmpegArgs(
  rtspInput: string,
  destination: DestinationCredentials,
  quality: StreamQualityConfig,
): string[] {
  const [widthStr, heightStr] = quality.resolution.split('x');
  const gop = quality.fps * 2;
  const fullTarget = `${destination.rtmpsUrl}/${destination.streamKey}`;

  return [
    '-nostdin',
    '-hide_banner',
    '-loglevel',
    'warning',
    '-progress',
    'pipe:1',
    '-rtsp_transport',
    'tcp',
    '-i',
    rtspInput,
    '-vf',
    `scale=${widthStr}:${heightStr}:force_original_aspect_ratio=decrease,pad=${widthStr}:${heightStr}:(ow-iw)/2:(oh-ih)/2`,
    '-c:v',
    'libx264',
    '-preset',
    quality.preset,
    '-tune',
    'zerolatency',
    '-pix_fmt',
    'yuv420p',
    '-r',
    String(quality.fps),
    '-g',
    String(gop),
    '-keyint_min',
    String(gop),
    '-sc_threshold',
    '0',
    '-b:v',
    `${quality.videoBitrateKbps}k`,
    '-maxrate',
    `${quality.videoBitrateKbps}k`,
    '-bufsize',
    `${quality.videoBitrateKbps * 2}k`,
    '-c:a',
    'aac',
    '-b:a',
    `${quality.audioBitrateKbps}k`,
    '-ar',
    '48000',
    '-ac',
    '2',
    '-f',
    'flv',
    '-flvflags',
    'no_duration_filesize',
    fullTarget,
  ];
}

function startPlatformRelay(
  platform: PlatformId,
  destination: DestinationCredentials,
  quality: StreamQualityConfig,
): { ok: boolean; error?: string } {
  const runtime = runtimes[platform];

  if (runtime.process && (runtime.status === 'starting' || runtime.status === 'live')) {
    return {
      ok: false,
      error: `${platform === 'facebook' ? 'Facebook' : 'YouTube'} স্ট্রিম ইতিমধ্যেই চালু রয়েছে।`,
    };
  }

  if (!isValidRtspInputUrl(MEDIAMTX_RTSP_INPUT_URL)) {
    return {
      ok: false,
      error: 'MEDIAMTX_RTSP_INPUT_URL সঠিক rtsp:// অথবা rtsps:// ফরম্যাটে নেই।',
    };
  }

  runtime.status = 'starting';
  runtime.startedAt = Date.now();
  runtime.lastError = null;
  runtime.stoppingRequested = false;
  runtime.progressBuffer = '';
  runtime.telemetry = createEmptyTelemetry();
  runtime.activeKeyForRedaction = destination.streamKey;
  runtime.activeUrlForRedaction = destination.rtmpsUrl;

  const args = buildFfmpegArgs(MEDIAMTX_RTSP_INPUT_URL, destination, quality);

  let child: ChildProcessWithoutNullStreams;
  try {
    child = spawn('ffmpeg', args, {
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    }) as unknown as ChildProcessWithoutNullStreams;
  } catch (err) {
    runtime.status = 'error';
    runtime.startedAt = null;
    runtime.activeKeyForRedaction = null;
    runtime.activeUrlForRedaction = null;
    runtime.lastError = redactSensitiveText(
      err instanceof Error ? err.message : 'FFmpeg চালু করা যায়নি।',
      runtime,
    );
    return { ok: false, error: runtime.lastError };
  }

  runtime.process = child;
  let lastStderrLine = '';

  child.stdout.on('data', (chunk: Buffer) => {
    parseProgressBlock(runtime, chunk.toString('utf8'));
  });

  child.stderr.on('data', (chunk: Buffer) => {
    const clean = redactSensitiveText(chunk.toString('utf8'), runtime);
    if (clean) {
      lastStderrLine = clean;
    }
  });

  child.on('error', (err) => {
    runtime.process = null;
    runtime.startedAt = null;
    runtime.status = 'error';
    runtime.lastError = redactSensitiveText(
      err.message || 'FFmpeg প্রসেসে ত্রুটি দেখা দিয়েছে।',
      runtime,
    );
    runtime.activeKeyForRedaction = null;
    runtime.activeUrlForRedaction = null;
  });

  child.on('close', (code, signal) => {
    runtime.process = null;
    const wasManualStop = runtime.stoppingRequested;
    runtime.stoppingRequested = false;
    runtime.activeKeyForRedaction = null;
    runtime.activeUrlForRedaction = null;

    if (wasManualStop) {
      runtime.status = 'idle';
      runtime.startedAt = null;
      runtime.lastError = null;
      runtime.telemetry = createEmptyTelemetry();
      return;
    }

    runtime.startedAt = null;
    if (code === 0) {
      runtime.status = 'idle';
      runtime.lastError = null;
    } else {
      runtime.status = 'error';
      runtime.lastError =
        lastStderrLine ||
        `FFmpeg প্রসেস বন্ধ হয়ে গেছে (code: ${code ?? 'none'}, signal: ${signal ?? 'none'})।`;
    }
  });

  return { ok: true };
}

function stopPlatformRelay(platform: PlatformId): Promise<void> {
  const runtime = runtimes[platform];
  const child = runtime.process;
  if (!child) {
    runtime.status = 'idle';
    runtime.startedAt = null;
    runtime.stoppingRequested = false;
    runtime.activeKeyForRedaction = null;
    runtime.activeUrlForRedaction = null;
    runtime.telemetry = createEmptyTelemetry();
    return Promise.resolve();
  }

  runtime.stoppingRequested = true;
  runtime.status = 'stopping';

  return new Promise((resolve) => {
    let finished = false;
    const done = () => {
      if (!finished) {
        finished = true;
        resolve();
      }
    };

    const forceTimer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // already exited
      }
      done();
    }, 5000);
    forceTimer.unref();

    child.once('close', () => {
      clearTimeout(forceTimer);
      done();
    });

    try {
      child.kill('SIGTERM');
    } catch {
      clearTimeout(forceTimer);
      done();
    }
  });
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser requests (no Origin header) such as server probes
      if (!origin) {
        callback(null, true);
        return;
      }
      if (ALLOWED_ORIGINS.length === 0) {
        callback(null, false);
        return;
      }
      if (ALLOWED_ORIGINS.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    credentials: false,
    maxAge: 600,
  }),
);

app.use(express.json({ limit: '32kb' }));
app.use(rateLimit);

app.get('/api/stream/health', async (_req: Request, res: Response) => {
  const [ffmpegAvailable, mediaMtxReachable] = await Promise.all([
    checkFfmpegAvailable(),
    checkMediaMtxHealth(),
  ]);

  res.status(200).json({
    ok: ffmpegAvailable && Boolean(STUDIO_API_TOKEN),
    service: 'jagroto-digital-relay',
    timestamp: new Date().toISOString(),
    ffmpegAvailable,
    mediaMtxReachable,
    authConfigured: Boolean(STUDIO_API_TOKEN),
  });
});

app.get('/api/stream/status', requireAuth, (_req: Request, res: Response) => {
  res.status(200).json(buildStatusPayload());
});

app.post('/api/stream/start', requireAuth, (req: Request, res: Response) => {
  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const targetRaw = body.target;
  const target: StartTarget | null =
    targetRaw === 'facebook' || targetRaw === 'youtube' || targetRaw === 'both'
      ? targetRaw
      : null;

  if (!target) {
    res.status(400).json({ error: 'সঠিক target দিন: facebook, youtube অথবা both।' });
    return;
  }

  const qualityCheck = validateQuality(body.quality);
  if (!qualityCheck.ok) {
    res.status(400).json({ error: qualityCheck.error });
    return;
  }

  const targets: PlatformId[] = target === 'both' ? ['facebook', 'youtube'] : [target];
  const results: Record<string, { ok: boolean; error?: string }> = {};

  for (const platform of targets) {
    const validated = validateDestination(platform, body[platform]);
    if (!validated.ok) {
      results[platform] = { ok: false, error: validated.error };
      runtimes[platform].lastError = validated.error;
      continue;
    }
    results[platform] = startPlatformRelay(platform, validated.value, qualityCheck.value);
  }

  const anyStarted = Object.values(results).some((r) => r.ok);
  const statusCode = anyStarted ? 200 : 400;

  res.status(statusCode).json({
    ...buildStatusPayload(),
    results,
  });
});

app.post('/api/stream/stop', requireAuth, async (req: Request, res: Response) => {
  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const targetRaw = body.target ?? 'both';
  const target: StartTarget | null =
    targetRaw === 'facebook' || targetRaw === 'youtube' || targetRaw === 'both'
      ? targetRaw
      : null;

  if (!target) {
    res.status(400).json({ error: 'সঠিক target দিন: facebook, youtube অথবা both।' });
    return;
  }

  const targets: PlatformId[] = target === 'both' ? ['facebook', 'youtube'] : [target];
  await Promise.all(targets.map((platform) => stopPlatformRelay(platform)));

  res.status(200).json(buildStatusPayload());
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err && typeof err === 'object' && 'type' in err && err.type === 'entity.too.large') {
    res.status(413).json({ error: 'রিকোয়েস্ট ডেটা সীমার চেয়ে বড়।' });
    return;
  }
  res.status(500).json({ error: 'সার্ভারে অভ্যন্তরীণ ত্রুটি ঘটেছে।' });
});

const server = app.listen(PORT, '0.0.0.0', () => {
  if (!STUDIO_API_TOKEN) {
    console.warn('[JAGROTO Relay] STUDIO_API_TOKEN is not set. Protected routes will return 503.');
  }
  if (ALLOWED_ORIGINS.length === 0) {
    console.warn('[JAGROTO Relay] ALLOWED_ORIGINS is empty. Browser CORS requests will be blocked.');
  }
  console.log(`[JAGROTO Relay] Listening on port ${PORT}`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`[JAGROTO Relay] Received ${signal}, stopping active FFmpeg pipelines...`);
  await Promise.all([stopPlatformRelay('facebook'), stopPlatformRelay('youtube')]);
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 7000).unref();
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
