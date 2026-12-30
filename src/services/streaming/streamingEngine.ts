export type StreamPlatformId = 'facebook' | 'youtube';

export type EngineMode = 'web-browser' | 'android-native';

export type DestinationState =
  | 'unconfigured'
  | 'ready-validated'
  | 'connecting'
  | 'live'
  | 'unsupported-in-browser'
  | 'error'
  | 'disconnected';

export interface StreamQualitySettings {
  resolution: '1920x1080' | '1280x720' | '854x480';
  fps: 24 | 30 | 60;
  videoBitrateKbps: number;
  audioBitrateKbps: number;
}

export interface StreamDestinationConfig {
  platform: StreamPlatformId;
  enabled: boolean;
  rtmpsUrl: string;
  /** Strictly volatile in-memory value. Never persist or log. */
  streamKey: string;
}

export interface StreamingEngineInitConfig {
  quality: StreamQualitySettings;
  onLog?: (level: 'info' | 'warn' | 'error', message: string) => void;
  onStatusUpdate?: (snapshot: StreamingEngineStatusSnapshot) => void;
}

export interface DestinationConnectionResult {
  platform: StreamPlatformId;
  ok: boolean;
  state: DestinationState;
  message: string;
}

export interface StreamingEngineResult {
  started: boolean;
  results: DestinationConnectionResult[];
}

export interface DestinationRuntimeStatus {
  platform: StreamPlatformId;
  state: DestinationState;
  message: string;
  validatedAt: number | null;
  startedAt: number | null;
  lastError: string | null;
}

export interface BrowserCapabilities {
  secureContext: boolean;
  canvasCaptureStream: boolean;
  webAudioDestination: boolean;
  mediaRecorder: boolean;
  webRtcPeerConnection: boolean;
  directRtmpsSocket: boolean;
  nativeAndroidBridge: boolean;
}

export interface StreamingEngineStatusSnapshot {
  mode: EngineMode;
  initialized: boolean;
  isLive: boolean;
  videoBitrateKbps: number;
  audioBitrateKbps: number;
  capabilities: BrowserCapabilities;
  destinations: Record<StreamPlatformId, DestinationRuntimeStatus>;
}

/**
 * Modular StreamingEngine contract shared between:
 *  - Phase 1: WebBrowserStreamingEngine (honest browser validation + recording + capability checks)
 *  - Phase 2: AndroidNativeBridgeEngine (native RTMP/RTMPS MediaCodec encoder inside Android APK)
 */
export interface StreamingEngine {
  readonly mode: EngineMode;
  readonly label: string;
  initialize(config: StreamingEngineInitConfig): Promise<void>;
  connect(destination: StreamDestinationConfig): Promise<DestinationConnectionResult>;
  startStreaming(
    stream: MediaStream | null,
    targets?: StreamPlatformId[]
  ): Promise<StreamingEngineResult>;
  stopStreaming(targets?: StreamPlatformId[]): Promise<void>;
  disconnect(targets?: StreamPlatformId[]): Promise<void>;
  getStreamStatus(): StreamingEngineStatusSnapshot;
  updateBitrate(videoBitrateKbps: number, audioBitrateKbps?: number): Promise<void>;
}

const ALLOWED_RTMPS_HOSTS: Record<StreamPlatformId, { exact: Set<string>; suffixes: string[] }> = {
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

export const OFFICIAL_DEFAULT_RTMPS_URLS: Record<StreamPlatformId, string> = {
  facebook: 'rtmps://live-api-s.facebook.com:443/rtmp/',
  youtube: 'rtmps://a.rtmps.youtube.com/live2',
};

export function looksLikeUrlInStreamKey(rawKey: string): boolean {
  const trimmed = rawKey.trim().toLowerCase();
  return (
    trimmed.startsWith('rtmp://') ||
    trimmed.startsWith('rtmps://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://')
  );
}

/**
 * Safely upgrades ONLY exact official YouTube / Facebook rtmp:// ingest URLs
 * to their encrypted rtmps:// equivalents. Unknown hosts are left untouched so
 * strict allowlist and rtmps:// enforcement remains intact.
 */
export function upgradeKnownRtmpUrl(
  platform: StreamPlatformId,
  rawUrl: string
): { url: string; upgraded: boolean } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { url: trimmed, upgraded: false };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { url: trimmed, upgraded: false };
  }
  if (parsed.protocol !== 'rtmp:') {
    return { url: trimmed, upgraded: false };
  }
  const host = parsed.hostname.toLowerCase();
  if (platform === 'youtube') {
    const ytMap: Record<string, string> = {
      'a.rtmp.youtube.com': 'a.rtmps.youtube.com',
      'b.rtmp.youtube.com': 'b.rtmps.youtube.com',
      'x.rtmp.youtube.com': 'x.rtmps.youtube.com',
      'a.rtmps.youtube.com': 'a.rtmps.youtube.com',
      'b.rtmps.youtube.com': 'b.rtmps.youtube.com',
      'x.rtmps.youtube.com': 'x.rtmps.youtube.com',
    };
    const safeHost = ytMap[host];
    if (safeHost) {
      const path = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname : '/live2';
      return { url: `rtmps://${safeHost}${path}`, upgraded: true };
    }
  }
  if (platform === 'facebook') {
    if (host === 'live-api-s.facebook.com' || host === 'rtmps-api.facebook.com') {
      const path = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname : '/rtmp/';
      return { url: `rtmps://${host}:443${path}`, upgraded: true };
    }
  }
  return { url: trimmed, upgraded: false };
}

export function sanitizeSecretText(text: string, secretKey?: string): string {
  let clean = text;
  if (secretKey && secretKey.trim().length > 0) {
    clean = clean.split(secretKey.trim()).join('[REDACTED_KEY]');
  }
  clean = clean.replace(/rtmps?:\/\/\S+/gi, '[REDACTED_RTMPS]');
  return clean;
}

export function validateRtmpsDestination(
  platform: StreamPlatformId,
  rtmpsUrl: string,
  streamKey: string
): { ok: true } | { ok: false; error: string } {
  const label = platform === 'facebook' ? 'Facebook Live' : 'YouTube Live';
  const defaultUrl = OFFICIAL_DEFAULT_RTMPS_URLS[platform];
  const trimmedUrl = rtmpsUrl.trim();
  const trimmedKey = streamKey.trim();

  if (!trimmedUrl) {
    return {
      ok: false,
      error: `${label} RTMPS Server URL খালি রাখা যাবে না। যেমন: ${defaultUrl}`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmedUrl);
  } catch {
    return {
      ok: false,
      error: `${label} RTMPS URL এর ফরম্যাট সঠিক নয়। সঠিক উদাহরণ: ${defaultUrl}`,
    };
  }

  if (parsed.protocol !== 'rtmps:') {
    return {
      ok: false,
      error: `${label} নিরাপত্তার জন্য অবশ্যই rtmps:// ব্যবহার করতে হবে। সঠিক ঠিকানা: ${defaultUrl}`,
    };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: `${label} RTMPS URL এ ইউজারনেম বা পাসওয়ার্ড রাখা যাবে না।` };
  }

  const host = parsed.hostname.toLowerCase();
  const rules = ALLOWED_RTMPS_HOSTS[platform];
  const hostAllowed =
    rules.exact.has(host) || rules.suffixes.some((suffix) => host.endsWith(suffix));

  if (!hostAllowed) {
    return {
      ok: false,
      error:
        platform === 'facebook'
          ? `অনুমোদিত নয় এমন Facebook সার্ভার হোস্ট (${host})।`
          : `অনুমোদিত নয় এমন YouTube সার্ভার হোস্ট (${host})।`,
    };
  }

  if (!trimmedKey) {
    return { ok: false, error: `${label} Stream Key প্রদান করুন।` };
  }

  if (looksLikeUrlInStreamKey(trimmedKey)) {
    return {
      ok: false,
      error:
        platform === 'youtube'
          ? 'আপনি Stream Key-এর ঘরে Backup/Server URL পেস্ট করেছেন! YouTube Studio থেকে শুধু আসল Stream Key (যেমন: xxxx-xxxx-xxxx-xxxx) কপি করে দিন।'
          : 'আপনি Stream Key-এর ঘরে Server URL পেস্ট করেছেন! Facebook Live Producer থেকে শুধু আসল Stream Key কপি করে দিন।',
    };
  }

  if (trimmedKey.length < 4 || trimmedKey.length > 256) {
    return { ok: false, error: `${label} Stream Key এর দৈর্ঘ্য সঠিক নয়।` };
  }

  if (trimmedKey.startsWith('-') || /[\s"'`;\\$<>|&\x00-\x1f\x7f]/.test(trimmedKey)) {
    return {
      ok: false,
      error: `${label} Stream Key তে অবৈধ চিহ্ন বা ফাঁকা স্থান রয়েছে।`,
    };
  }

  return { ok: true };
}

export function detectBrowserCapabilities(): BrowserCapabilities {
  if (typeof window === 'undefined') {
    return {
      secureContext: false,
      canvasCaptureStream: false,
      webAudioDestination: false,
      mediaRecorder: false,
      webRtcPeerConnection: false,
      directRtmpsSocket: false,
      nativeAndroidBridge: false,
    };
  }

  return {
    secureContext: Boolean(window.isSecureContext),
    canvasCaptureStream:
      typeof HTMLCanvasElement !== 'undefined' &&
      'captureStream' in HTMLCanvasElement.prototype,
    webAudioDestination:
      'AudioContext' in window || 'webkitAudioContext' in window,
    mediaRecorder: typeof MediaRecorder !== 'undefined',
    webRtcPeerConnection: 'RTCPeerConnection' in window,
    // Standard web browsers cannot open raw TCP/TLS sockets for RTMP/RTMPS publishing
    directRtmpsSocket: false,
    nativeAndroidBridge: Boolean(getNativeAndroidBridge()),
  };
}

/**
 * Contract for the future Phase 2 native Android bridge (e.g. Capacitor / WebView JS interface).
 */
export interface JagrotoNativeStreamerBridge {
  initialize(configJson: string): Promise<void> | void;
  connect(destinationJson: string): Promise<{ ok: boolean; message: string }>;
  startStreaming(targetsJson: string): Promise<{ ok: boolean; message: string }>;
  stopStreaming(targetsJson: string): Promise<void>;
  disconnect(targetsJson: string): Promise<void>;
  getStreamStatus(): Promise<string> | string;
  updateBitrate(videoBitrateKbps: number, audioBitrateKbps: number): Promise<void> | void;
}

declare global {
  interface Window {
    JagrotoNativeStreamer?: JagrotoNativeStreamerBridge;
  }
}

export function getNativeAndroidBridge(): JagrotoNativeStreamerBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = window.JagrotoNativeStreamer;
  if (
    bridge &&
    typeof bridge.initialize === 'function' &&
    typeof bridge.connect === 'function' &&
    typeof bridge.startStreaming === 'function' &&
    typeof bridge.stopStreaming === 'function' &&
    typeof bridge.disconnect === 'function' &&
    typeof bridge.getStreamStatus === 'function' &&
    typeof bridge.updateBitrate === 'function'
  ) {
    return bridge;
  }
  return null;
}

function createInitialDestinationStatus(platform: StreamPlatformId): DestinationRuntimeStatus {
  return {
    platform,
    state: 'unconfigured',
    message: 'কনফিগার করা হয়নি',
    validatedAt: null,
    startedAt: null,
    lastError: null,
  };
}

/**
 * Phase 1 honest browser StreamingEngine.
 * Validates Facebook & YouTube RTMPS configs without ever leaking Stream Keys,
 * checks real browser API capabilities, and explicitly reports that direct
 * RTMPS publishing is unsupported in standard browsers (requires Phase 2 Android APK).
 */
export class WebBrowserStreamingEngine implements StreamingEngine {
  readonly mode: EngineMode = 'web-browser';
  readonly label = 'Web Browser Engine (Phase 1 — RTMPS Validation & Recording)';

  private initialized = false;
  private videoBitrateKbps = 3500;
  private audioBitrateKbps = 128;
  private onLog?: (level: 'info' | 'warn' | 'error', message: string) => void;
  private destinations: Record<StreamPlatformId, DestinationRuntimeStatus> = {
    facebook: createInitialDestinationStatus('facebook'),
    youtube: createInitialDestinationStatus('youtube'),
  };
  private configuredDestinations = new Map<StreamPlatformId, StreamDestinationConfig>();

  async initialize(config: StreamingEngineInitConfig): Promise<void> {
    this.videoBitrateKbps = config.quality.videoBitrateKbps;
    this.audioBitrateKbps = config.quality.audioBitrateKbps;
    this.onLog = config.onLog;
    this.initialized = true;
    this.onLog?.(
      'info',
      `StreamingEngine প্রস্তুত (${config.quality.resolution} @ ${config.quality.fps} FPS, ${config.quality.videoBitrateKbps} kbps)`
    );
  }

  async connect(destination: StreamDestinationConfig): Promise<DestinationConnectionResult> {
    const label = destination.platform === 'facebook' ? 'Facebook Live' : 'YouTube Live';
    const check = validateRtmpsDestination(
      destination.platform,
      destination.rtmpsUrl,
      destination.streamKey
    );

    if (!check.ok) {
      const safeMsg = sanitizeSecretText(check.error, destination.streamKey);
      this.destinations[destination.platform] = {
        platform: destination.platform,
        state: 'error',
        message: safeMsg,
        validatedAt: null,
        startedAt: null,
        lastError: safeMsg,
      };
      this.onLog?.('error', safeMsg);
      return {
        platform: destination.platform,
        ok: false,
        state: 'error',
        message: safeMsg,
      };
    }

    this.configuredDestinations.set(destination.platform, destination);
    const message = `${label} RTMPS কনফিগারেশন বৈধ। সরাসরি ব্রাউজার থেকে RTMPS সংযোগ সমর্থিত নয় (Phase 2 Android APK প্রয়োজন)।`;

    this.destinations[destination.platform] = {
      platform: destination.platform,
      state: 'ready-validated',
      message,
      validatedAt: Date.now(),
      startedAt: null,
      lastError: null,
    };

    this.onLog?.('info', `${label} কনফিগারেশন যাচাই সফল (Stream Key নিরাপদে গোপন রাখা হয়েছে)`);
    return {
      platform: destination.platform,
      ok: true,
      state: 'ready-validated',
      message,
    };
  }

  async startStreaming(
    stream: MediaStream | null,
    targets: StreamPlatformId[] = ['facebook', 'youtube']
  ): Promise<StreamingEngineResult> {
    if (!this.initialized) {
      this.onLog?.('warn', 'স্ট্রিমিং ইঞ্জিন এখনো initialize হয়নি।');
    }

    if (!stream || stream.getVideoTracks().length === 0) {
      const msg = 'Program Output ভিডিও স্ট্রিম পাওয়া যায়নি। আগে প্রোগ্রাম প্রিভিউ প্রস্তুত করুন।';
      this.onLog?.('error', msg);
      return {
        started: false,
        results: targets.map((platform) => ({
          platform,
          ok: false,
          state: 'error' as const,
          message: msg,
        })),
      };
    }

    const results: DestinationConnectionResult[] = [];
    for (const platform of targets) {
      const label = platform === 'facebook' ? 'Facebook Live' : 'YouTube Live';
      const cfg = this.configuredDestinations.get(platform);
      if (!cfg) {
        const msg = `${label} সেটিংস এখনো যাচাই করা হয়নি।`;
        this.destinations[platform] = {
          ...this.destinations[platform],
          state: 'error',
          message: msg,
          lastError: msg,
        };
        results.push({ platform, ok: false, state: 'error', message: msg });
        continue;
      }

      // Honest browser limitation: NEVER simulate LIVE or pretend MediaRecorder sends RTMPS
      const msg = `${label} URL ও Stream Key সঠিক আছে। তবে Chrome থেকে ইনস্টল করা অ্যাপটি (PWA) একটি ওয়েব ব্রাউজার—এখান থেকে সরাসরি ${label}-এ RTMPS লাইভ পাঠানো যায় না। সরাসরি লাইভ করতে Phase 2-এর আসল app-debug.apk ইনস্টল করুন (GitHub Actions দিয়ে কম্পিউটার ছাড়াই বানানো যাবে), অথবা এখন লোকাল রেকর্ডিং ব্যবহার করুন।`;

      this.destinations[platform] = {
        ...this.destinations[platform],
        state: 'unsupported-in-browser',
        message: msg,
        startedAt: null,
        lastError: msg,
      };
      this.onLog?.('warn', `${label}: সরাসরি RTMPS ব্রাউজারে অসমর্থিত — Phase 2 Android APK প্রয়োজন।`);
      results.push({
        platform,
        ok: false,
        state: 'unsupported-in-browser',
        message: msg,
      });
    }

    return { started: false, results };
  }

  async stopStreaming(targets: StreamPlatformId[] = ['facebook', 'youtube']): Promise<void> {
    for (const platform of targets) {
      const prev = this.destinations[platform];
      this.destinations[platform] = {
        ...prev,
        state: this.configuredDestinations.has(platform) ? 'ready-validated' : 'unconfigured',
        startedAt: null,
        message: 'বন্ধ রয়েছে',
      };
    }
    this.onLog?.('info', 'স্ট্রিম সেশন বন্ধ করা হয়েছে।');
  }

  async disconnect(targets: StreamPlatformId[] = ['facebook', 'youtube']): Promise<void> {
    for (const platform of targets) {
      this.configuredDestinations.delete(platform);
      this.destinations[platform] = createInitialDestinationStatus(platform);
    }
    this.onLog?.('info', 'ডিস্টিনেশন সেশন ডিসকানেক্ট করা হয়েছে।');
  }

  getStreamStatus(): StreamingEngineStatusSnapshot {
    return {
      mode: this.mode,
      initialized: this.initialized,
      // WebBrowserStreamingEngine NEVER reports fake live transmission
      isLive: false,
      videoBitrateKbps: this.videoBitrateKbps,
      audioBitrateKbps: this.audioBitrateKbps,
      capabilities: detectBrowserCapabilities(),
      destinations: {
        facebook: { ...this.destinations.facebook },
        youtube: { ...this.destinations.youtube },
      },
    };
  }

  async updateBitrate(videoBitrateKbps: number, audioBitrateKbps?: number): Promise<void> {
    this.videoBitrateKbps = Math.min(12000, Math.max(500, Math.round(videoBitrateKbps)));
    if (typeof audioBitrateKbps === 'number') {
      this.audioBitrateKbps = Math.min(320, Math.max(64, Math.round(audioBitrateKbps)));
    }
    this.onLog?.(
      'info',
      `বিটরেট আপডেট হয়েছে: ভিডিও ${this.videoBitrateKbps} kbps · অডিও ${this.audioBitrateKbps} kbps`
    );
  }
}

/**
 * Phase 2 Android APK StreamingEngine adapter.
 * Automatically activates once window.JagrotoNativeStreamer is injected by native Android code.
 */
export class AndroidNativeBridgeEngine implements StreamingEngine {
  readonly mode: EngineMode = 'android-native';
  readonly label = 'Android Native RTMP/RTMPS Bridge (Phase 2)';

  private bridge: JagrotoNativeStreamerBridge;
  private initialized = false;
  private videoBitrateKbps = 3500;
  private audioBitrateKbps = 128;
  private isLiveFlag = false;
  private onLog?: (level: 'info' | 'warn' | 'error', message: string) => void;
  private onStatusUpdate?: (snapshot: StreamingEngineStatusSnapshot) => void;
  private eventListenerBound = false;
  private destinations: Record<StreamPlatformId, DestinationRuntimeStatus> = {
    facebook: createInitialDestinationStatus('facebook'),
    youtube: createInitialDestinationStatus('youtube'),
  };

  constructor(bridge: JagrotoNativeStreamerBridge) {
    this.bridge = bridge;
  }

  private handleNativeEvent = (ev: Event) => {
    const detail = (ev as CustomEvent<{
      platform?: string;
      state?: string;
      message?: string;
      bitrateKbps?: number;
    }>).detail;
    if (!detail) return;
    const platform: StreamPlatformId | null =
      detail.platform === 'facebook' || detail.platform === 'youtube' ? detail.platform : null;
    if (!platform) return;

    const nextState: DestinationState =
      detail.state === 'live'
        ? 'live'
        : detail.state === 'connecting'
          ? 'connecting'
          : detail.state === 'error'
            ? 'error'
            : detail.state === 'disconnected'
              ? 'disconnected'
              : 'ready-validated';

    const message = sanitizeSecretText(String(detail.message || ''));
    const prev = this.destinations[platform];
    this.destinations[platform] = {
      ...prev,
      state: nextState,
      message: message || prev.message,
      startedAt: nextState === 'live' ? prev.startedAt || Date.now() : null,
      lastError: nextState === 'error' ? message : null,
    };

    this.isLiveFlag =
      this.destinations.facebook.state === 'live' ||
      this.destinations.youtube.state === 'live';

    if (typeof detail.bitrateKbps === 'number' && detail.bitrateKbps > 0) {
      this.videoBitrateKbps = detail.bitrateKbps;
    }

    if (message && nextState !== 'connecting') {
      this.onLog?.(nextState === 'error' ? 'error' : 'info', message);
    }
    this.onStatusUpdate?.(this.getStreamStatus());
  };

  async initialize(config: StreamingEngineInitConfig): Promise<void> {
    this.videoBitrateKbps = config.quality.videoBitrateKbps;
    this.audioBitrateKbps = config.quality.audioBitrateKbps;
    this.onLog = config.onLog;
    this.onStatusUpdate = config.onStatusUpdate;
    if (typeof window !== 'undefined' && !this.eventListenerBound) {
      window.addEventListener('jagroto:native-stream-event', this.handleNativeEvent);
      this.eventListenerBound = true;
    }
    await this.bridge.initialize(JSON.stringify(config.quality));
    this.initialized = true;
    this.onLog?.('info', 'Android Native Streaming Bridge সফলভাবে প্রস্তুত হয়েছে।');
  }

  async connect(destination: StreamDestinationConfig): Promise<DestinationConnectionResult> {
    const check = validateRtmpsDestination(
      destination.platform,
      destination.rtmpsUrl,
      destination.streamKey
    );
    if (!check.ok) {
      this.destinations[destination.platform] = {
        ...this.destinations[destination.platform],
        state: 'error',
        message: check.error,
        lastError: check.error,
      };
      return { platform: destination.platform, ok: false, state: 'error', message: check.error };
    }

    try {
      const res = await this.bridge.connect(JSON.stringify(destination));
      const safeMsg = sanitizeSecretText(res.message, destination.streamKey);
      const state: DestinationState = res.ok ? 'ready-validated' : 'error';
      this.destinations[destination.platform] = {
        platform: destination.platform,
        state,
        message: safeMsg,
        validatedAt: res.ok ? Date.now() : null,
        startedAt: null,
        lastError: res.ok ? null : safeMsg,
      };
      this.onLog?.(res.ok ? 'info' : 'error', safeMsg);
      return { platform: destination.platform, ok: res.ok, state, message: safeMsg };
    } catch (err) {
      const msg = sanitizeSecretText(
        err instanceof Error ? err.message : 'Android Native ব্রিজ সংযোগ ব্যর্থ।',
        destination.streamKey
      );
      this.destinations[destination.platform] = {
        ...this.destinations[destination.platform],
        state: 'error',
        message: msg,
        lastError: msg,
      };
      return { platform: destination.platform, ok: false, state: 'error', message: msg };
    }
  }

  async startStreaming(
    _stream: MediaStream | null,
    targets: StreamPlatformId[] = ['facebook', 'youtube']
  ): Promise<StreamingEngineResult> {
    try {
      const res = await this.bridge.startStreaming(JSON.stringify({ targets }));
      // Strictly wait for native onConnectionSuccess event before marking ON AIR
      const results: DestinationConnectionResult[] = targets.map((platform) => {
        const state: DestinationState = res.ok ? 'connecting' : 'error';
        this.destinations[platform] = {
          ...this.destinations[platform],
          state,
          message: res.message,
          startedAt: null,
          lastError: res.ok ? null : res.message,
        };
        return { platform, ok: res.ok, state, message: res.message };
      });
      this.onLog?.(res.ok ? 'info' : 'error', res.message);
      this.onStatusUpdate?.(this.getStreamStatus());
      return { started: res.ok, results };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Android Native স্ট্রিম শুরু ব্যর্থ।';
      this.isLiveFlag = false;
      this.onLog?.('error', msg);
      return {
        started: false,
        results: targets.map((platform) => ({
          platform,
          ok: false,
          state: 'error' as const,
          message: msg,
        })),
      };
    }
  }

  async stopStreaming(targets: StreamPlatformId[] = ['facebook', 'youtube']): Promise<void> {
    await this.bridge.stopStreaming(JSON.stringify({ targets }));
    this.isLiveFlag = false;
    for (const platform of targets) {
      this.destinations[platform] = {
        ...this.destinations[platform],
        state: 'disconnected',
        startedAt: null,
        message: 'বন্ধ করা হয়েছে',
      };
    }
  }

  async disconnect(targets: StreamPlatformId[] = ['facebook', 'youtube']): Promise<void> {
    await this.bridge.disconnect(JSON.stringify({ targets }));
    this.isLiveFlag = false;
    for (const platform of targets) {
      this.destinations[platform] = createInitialDestinationStatus(platform);
    }
  }

  getStreamStatus(): StreamingEngineStatusSnapshot {
    return {
      mode: this.mode,
      initialized: this.initialized,
      isLive: this.isLiveFlag,
      videoBitrateKbps: this.videoBitrateKbps,
      audioBitrateKbps: this.audioBitrateKbps,
      capabilities: detectBrowserCapabilities(),
      destinations: {
        facebook: { ...this.destinations.facebook },
        youtube: { ...this.destinations.youtube },
      },
    };
  }

  async updateBitrate(videoBitrateKbps: number, audioBitrateKbps?: number): Promise<void> {
    this.videoBitrateKbps = Math.min(12000, Math.max(500, Math.round(videoBitrateKbps)));
    if (typeof audioBitrateKbps === 'number') {
      this.audioBitrateKbps = Math.min(320, Math.max(64, Math.round(audioBitrateKbps)));
    }
    await this.bridge.updateBitrate(this.videoBitrateKbps, this.audioBitrateKbps);
  }
}

export function createStreamingEngine(): StreamingEngine {
  const nativeBridge = getNativeAndroidBridge();
  if (nativeBridge) {
    return new AndroidNativeBridgeEngine(nativeBridge);
  }
  return new WebBrowserStreamingEngine();
}
