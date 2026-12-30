export type RelayTarget = 'facebook' | 'youtube' | 'both';
export type PlatformRelayState = 'idle' | 'starting' | 'live' | 'stopping' | 'error';
export type EncodingPreset =
  | 'ultrafast'
  | 'superfast'
  | 'veryfast'
  | 'faster'
  | 'fast'
  | 'medium';

export interface PlatformTelemetry {
  fps: number | null;
  bitrateKbps: number | null;
  framesSent: number;
  dropFrames: number;
  outTimeSec: number;
}

export interface PlatformBackendStatus {
  id: 'facebook' | 'youtube';
  status: PlatformRelayState;
  startedAt: number | null;
  durationSec: number;
  lastError: string | null;
  telemetry: PlatformTelemetry;
}

export interface RelayHealthResponse {
  ok: boolean;
  service: string;
  timestamp: string;
  ffmpegAvailable: boolean;
  mediaMtxReachable: boolean;
  authConfigured: boolean;
}

export interface RelayStatusResponse {
  onAir: boolean;
  updatedAt: string;
  platforms: {
    facebook: PlatformBackendStatus;
    youtube: PlatformBackendStatus;
  };
  results?: Record<string, { ok: boolean; error?: string }>;
}

export interface StartRelayPayload {
  target: RelayTarget;
  quality: {
    resolution: '1920x1080' | '1280x720' | '854x480';
    fps: 24 | 30 | 60;
    videoBitrateKbps: number;
    audioBitrateKbps: number;
    preset: EncodingPreset;
  };
  facebook?: { rtmpsUrl: string; streamKey: string };
  youtube?: { rtmpsUrl: string; streamKey: string };
}

function buildBaseUrl(apiBaseUrl: string): string {
  const cleaned = apiBaseUrl.trim().replace(/\/+$/, '');
  if (!cleaned) {
    throw new Error('ব্যাকএন্ড রিলে সার্ভার URL প্রদান করা হয়নি।');
  }
  const parsed = new URL(cleaned);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('সার্ভার URL অবশ্যই https:// বা http:// হতে হবে।');
  }
  return cleaned;
}

function authHeaders(token: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }
  return headers;
}

/**
 * Authenticated HTTP client matching /server/src/index.ts.
 * Never logs, persists, or caches stream keys or API tokens.
 */
export const relayApiClient = {
  async health(apiBaseUrl: string): Promise<RelayHealthResponse> {
    const base = buildBaseUrl(apiBaseUrl);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`${base}/api/stream/health`, {
        method: 'GET',
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`সার্ভার হেলথ চেক ব্যর্থ (HTTP ${res.status})।`);
      }
      return (await res.json()) as RelayHealthResponse;
    } finally {
      window.clearTimeout(timer);
    }
  },

  async status(apiBaseUrl: string, token: string): Promise<RelayStatusResponse> {
    const base = buildBaseUrl(apiBaseUrl);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`${base}/api/stream/status`, {
        method: 'GET',
        headers: authHeaders(token),
        signal: controller.signal,
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string } & Partial<RelayStatusResponse>;
      if (!res.ok) {
        throw new Error(
          body.error ||
            (res.status === 401
              ? 'অননুমোদিত অ্যাক্সেস — সঠিক Studio API Token দিন।'
              : `স্ট্যাটাস যাচাই ব্যর্থ (HTTP ${res.status})।`)
        );
      }
      return body as RelayStatusResponse;
    } finally {
      window.clearTimeout(timer);
    }
  },

  async start(
    apiBaseUrl: string,
    token: string,
    payload: StartRelayPayload
  ): Promise<RelayStatusResponse> {
    const base = buildBaseUrl(apiBaseUrl);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(`${base}/api/stream/start`, {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string } & Partial<RelayStatusResponse>;
      if (!res.ok) {
        throw new Error(
          body.error ||
            (res.status === 401
              ? 'অননুমোদিত অনুরোধ — সঠিক Studio API Token দিন।'
              : `স্ট্রিমিং শুরু ব্যর্থ (HTTP ${res.status})।`)
        );
      }
      return body as RelayStatusResponse;
    } finally {
      window.clearTimeout(timer);
    }
  },

  async stop(
    apiBaseUrl: string,
    token: string,
    target: RelayTarget
  ): Promise<RelayStatusResponse> {
    const base = buildBaseUrl(apiBaseUrl);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(`${base}/api/stream/stop`, {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({ target }),
        signal: controller.signal,
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string } & Partial<RelayStatusResponse>;
      if (!res.ok) {
        throw new Error(body.error || `স্ট্রিমিং বন্ধ করা যায়নি (HTTP ${res.status})।`);
      }
      return body as RelayStatusResponse;
    } finally {
      window.clearTimeout(timer);
    }
  },
};
