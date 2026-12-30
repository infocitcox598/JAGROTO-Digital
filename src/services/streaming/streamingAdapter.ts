import type { PlatformStreamConfig, StreamQualityConfig } from '../../types/studio';

export interface RelayTestResult {
  reachable: boolean;
  message: string;
  checkedAt: number;
}

/**
 * Clean adapter interface for future MediaMTX / FFmpeg WebRTC-to-RTMPS relay integration.
 * Browsers cannot open raw RTMP/RTMPS TCP sockets directly; a backend relay is required.
 */
export interface StreamingRelayAdapter {
  readonly id: string;
  readonly label: string;
  testRelay(relayEndpoint: string): Promise<RelayTestResult>;
  validateDestination(platform: 'facebook' | 'youtube', config: PlatformStreamConfig): string | null;
  prepareSessionPayload(
    quality: StreamQualityConfig,
    facebook: PlatformStreamConfig,
    youtube: PlatformStreamConfig
  ): {
    mode: 'relay-required';
    destinations: string[];
    videoCodec: string;
    audioCodec: string;
    resolution: string;
    fps: number;
    videoBitrateKbps: number;
    audioBitrateKbps: number;
  };
}

class MediaMTXRelayAdapter implements StreamingRelayAdapter {
  readonly id = 'mediamtx-whip-rtmps';
  readonly label = 'MediaMTX / FFmpeg Relay Adapter (Phase 02 Ready)';

  async testRelay(relayEndpoint: string): Promise<RelayTestResult> {
    const trimmed = relayEndpoint.trim();
    if (!trimmed) {
      return {
        reachable: false,
        message: 'রিলে সার্ভার URL (WHIP/WebRTC endpoint) দেওয়া হয়নি। সরাসরি ব্রাউজার থেকে RTMPS স্ট্রিমিং সমর্থিত নয়।',
        checkedAt: Date.now(),
      };
    }

    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:' && parsed.protocol !== 'wss:') {
        return {
          reachable: false,
          message: 'অবৈধ প্রোটোকল। অনুগ্রহ করে https:// বা wss:// রিলে URL দিন।',
          checkedAt: Date.now(),
        };
      }
    } catch {
      return {
        reachable: false,
        message: 'রিলে সার্ভার URL এর ফরম্যাট সঠিক নয়।',
        checkedAt: Date.now(),
      };
    }

    // Attempt a quick HEAD/OPTIONS probe with strict timeout — never fake success
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(trimmed, { method: 'OPTIONS', signal: controller.signal });
      window.clearTimeout(timer);
      if (res.ok || res.status === 204 || res.status === 405) {
        return {
          reachable: true,
          message: `রিলে এন্ডপয়েন্ট থেকে উত্তর পাওয়া গেছে (HTTP ${res.status})। Phase 02 সার্ভার অথেনটিকেশন প্রয়োজন।`,
          checkedAt: Date.now(),
        };
      }
      return {
        reachable: false,
        message: `রিলে সার্ভার উত্তর দিয়েছে কিন্তু প্রস্তুত নয় (HTTP ${res.status})।`,
        checkedAt: Date.now(),
      };
    } catch {
      window.clearTimeout(timer);
      return {
        reachable: false,
        message: 'রিলে সার্ভারে সংযোগ করা যায়নি। MediaMTX বা FFmpeg ব্যাকএন্ড চালু আছে কি না যাচাই করুন।',
        checkedAt: Date.now(),
      };
    }
  }

  validateDestination(platform: 'facebook' | 'youtube', config: PlatformStreamConfig): string | null {
    if (!config.enabled) return null;
    if (!config.rtmpsUrl.trim()) {
      return `${platform === 'facebook' ? 'Facebook' : 'YouTube'} RTMPS URL আবশ্যক।`;
    }
    if (!config.rtmpsUrl.trim().startsWith('rtmps://')) {
      return 'নিরাপদ সম্প্রচারের জন্য rtmps:// URL ব্যবহার করুন।';
    }
    if (!config.streamKey.trim()) {
      return `${platform === 'facebook' ? 'Facebook' : 'YouTube'} Stream Key খালি রাখা যাবে না।`;
    }
    return null;
  }

  prepareSessionPayload(
    quality: StreamQualityConfig,
    facebook: PlatformStreamConfig,
    youtube: PlatformStreamConfig
  ) {
    const destinations: string[] = [];
    if (facebook.enabled && facebook.rtmpsUrl) destinations.push('facebook-live');
    if (youtube.enabled && youtube.rtmpsUrl) destinations.push('youtube-live');

    // Intentionally excludes raw stream keys from returned preview/log payloads
    return {
      mode: 'relay-required' as const,
      destinations,
      videoCodec: 'H.264 / WebRTC VP8→H.264',
      audioCodec: 'Opus→AAC',
      resolution: quality.resolution,
      fps: quality.fps,
      videoBitrateKbps: quality.videoBitrateKbps,
      audioBitrateKbps: quality.audioBitrateKbps,
    };
  }
}

export const streamingAdapter: StreamingRelayAdapter = new MediaMTXRelayAdapter();
