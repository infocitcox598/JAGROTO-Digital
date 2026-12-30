export type WhipConnectionState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'failed';

export interface WhipStats {
  bitrateKbps: number;
  width: number;
  height: number;
  fps: number;
  packetsLost: number;
  framesDropped: number;
  bytesSent: number;
}

export interface WhipPublishOptions {
  whipUrl: string;
  bearerToken?: string;
  iceServers?: RTCIceServer[];
  maxVideoBitrateKbps?: number;
  maxAudioBitrateKbps?: number;
  onStateChange?: (state: WhipConnectionState, note?: string) => void;
  onStats?: (stats: WhipStats) => void;
}

/**
 * Real standards-compliant WebRTC / WHIP publisher (RFC 9725 compatible)
 * for MediaMTX and compatible WebRTC ingest servers.
 *
 * Publishes the actual Program output MediaStream (video + mixed audio).
 * Never fakes a connected state.
 */
export class WhipPublisher {
  private pc: RTCPeerConnection | null = null;
  private resourceUrl: string | null = null;
  private statsTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private stoppedByUser = false;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 3;
  private lastBytesSent = 0;
  private lastStatsTs = 0;
  private currentState: WhipConnectionState = 'idle';
  private activeOptions: WhipPublishOptions | null = null;
  private activeStream: MediaStream | null = null;

  public getState(): WhipConnectionState {
    return this.currentState;
  }

  public isActive(): boolean {
    return (
      this.currentState === 'connecting' ||
      this.currentState === 'connected' ||
      this.currentState === 'reconnecting'
    );
  }

  private setState(state: WhipConnectionState, note?: string) {
    this.currentState = state;
    this.activeOptions?.onStateChange?.(state, note);
  }

  public async start(stream: MediaStream, options: WhipPublishOptions): Promise<void> {
    if (this.isActive()) {
      throw new Error('ইতোমধ্যেই একটি WebRTC WHIP সেশন চালু রয়েছে।');
    }

    const trimmedUrl = options.whipUrl.trim();
    if (!trimmedUrl) {
      throw new Error('MediaMTX WHIP Endpoint URL প্রদান করা হয়নি।');
    }

    let parsed: URL;
    try {
      parsed = new URL(trimmedUrl);
    } catch {
      throw new Error('WHIP Endpoint URL এর ফরম্যাট সঠিক নয়।');
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('WHIP URL অবশ্যই https:// বা http:// হতে হবে।');
    }

    this.stoppedByUser = false;
    this.reconnectAttempts = 0;
    this.activeOptions = options;
    this.activeStream = stream;

    await this.connectOnce(stream, options);
  }

  private async connectOnce(stream: MediaStream, options: WhipPublishOptions): Promise<void> {
    this.setState(
      this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting',
      this.reconnectAttempts > 0
        ? `পুনঃসংযোগের চেষ্টা (${this.reconnectAttempts}/${this.maxReconnectAttempts})...`
        : 'MediaMTX WHIP সার্ভারে সংযোগ হচ্ছে...'
    );

    const iceServers: RTCIceServer[] =
      options.iceServers && options.iceServers.length > 0
        ? options.iceServers
        : [{ urls: 'stun:stun.l.google.com:19302' }];

    const pc = new RTCPeerConnection({ iceServers, bundlePolicy: 'max-bundle' });
    this.pc = pc;

    // Add real video and audio tracks from Program Output MediaStream
    for (const track of stream.getTracks()) {
      const sender = pc.addTrack(track, stream);
      try {
        const params = sender.getParameters();
        if (!params.encodings || params.encodings.length === 0) {
          params.encodings = [{}];
        }
        if (track.kind === 'video' && options.maxVideoBitrateKbps) {
          params.encodings[0].maxBitrate = options.maxVideoBitrateKbps * 1000;
        }
        if (track.kind === 'audio' && options.maxAudioBitrateKbps) {
          params.encodings[0].maxBitrate = options.maxAudioBitrateKbps * 1000;
        }
        await sender.setParameters(params);
      } catch {
        // Some mobile browsers reject sender.setParameters before negotiation
      }
    }

    pc.onconnectionstatechange = () => {
      if (this.stoppedByUser) return;
      const st = pc.connectionState;
      if (st === 'connected') {
        this.reconnectAttempts = 0;
        this.setState('connected', 'WebRTC সংযোগ সক্রিয় (MediaMTX-এ প্রচার চলছে)');
        this.startStatsPolling();
      } else if (st === 'disconnected') {
        this.stopStatsPolling();
        this.setState('reconnecting', 'নেটওয়ার্ক বিচ্ছিন্ন হয়েছে — পুনঃসংযোগ চেষ্টা চলছে...');
        this.scheduleReconnect();
      } else if (st === 'failed') {
        this.stopStatsPolling();
        this.setState('failed', 'WebRTC সংযোগ ব্যর্থ হয়েছে (STUN/TURN বা সার্ভার যাচাই করুন)।');
        this.scheduleReconnect();
      } else if (st === 'closed') {
        this.stopStatsPolling();
        this.setState('disconnected', 'WebRTC সেশন বন্ধ হয়েছে।');
      }
    };

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await this.waitForIceGathering(pc, 4000);

      const sdp = pc.localDescription?.sdp;
      if (!sdp) {
        throw new Error('লোকাল WebRTC SDP তৈরি করা যায়নি।');
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/sdp',
      };
      if (options.bearerToken?.trim()) {
        headers.Authorization = `Bearer ${options.bearerToken.trim()}`;
      }

      const response = await fetch(options.whipUrl.trim(), {
        method: 'POST',
        headers,
        body: sdp,
      });

      if (!response.ok) {
        throw new Error(
          `WHIP সার্ভার সংযোগ প্রত্যাখ্যান করেছে (HTTP ${response.status})।`
        );
      }

      const location = response.headers.get('Location');
      if (location) {
        try {
          this.resourceUrl = new URL(location, options.whipUrl.trim()).toString();
        } catch {
          this.resourceUrl = null;
        }
      }

      const answerSdp = await response.text();
      await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
    } catch (err) {
      this.cleanupPeerConnection();
      const message =
        err instanceof Error
          ? err.message
          : 'MediaMTX WHIP সার্ভারে সংযোগ করা যায়নি।';
      this.setState('failed', message);
      throw new Error(message);
    }
  }

  private waitForIceGathering(pc: RTCPeerConnection, timeoutMs: number): Promise<void> {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        pc.removeEventListener('icegatheringstatechange', check);
        resolve();
      }, timeoutMs);
      const check = () => {
        if (pc.iceGatheringState === 'complete') {
          window.clearTimeout(timer);
          pc.removeEventListener('icegatheringstatechange', check);
          resolve();
        }
      };
      pc.addEventListener('icegatheringstatechange', check);
    });
  }

  private scheduleReconnect(): void {
    if (this.stoppedByUser || !this.activeStream || !this.activeOptions) return;
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.setState('failed', 'পুনঃসংযোগের সর্বোচ্চ চেষ্টা ব্যর্থ হয়েছে। পুনরায় শুরু করুন।');
      return;
    }
    this.reconnectAttempts += 1;
    const delayMs = 2000 * this.reconnectAttempts;
    if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = window.setTimeout(() => {
      if (this.stoppedByUser || !this.activeStream || !this.activeOptions) return;
      this.cleanupPeerConnection();
      void this.connectOnce(this.activeStream, this.activeOptions).catch(() => {
        // Error surfaced through state callback
      });
    }, delayMs);
  }

  private startStatsPolling(): void {
    this.stopStatsPolling();
    this.lastBytesSent = 0;
    this.lastStatsTs = performance.now();

    this.statsTimer = window.setInterval(async () => {
      if (!this.pc) return;
      try {
        const report = await this.pc.getStats();
        let bytesSent = 0;
        let width = 0;
        let height = 0;
        let fps = 0;
        let packetsLost = 0;
        let framesDropped = 0;

        report.forEach((stat) => {
          if (stat.type === 'outbound-rtp' && stat.kind === 'video') {
            bytesSent += Number(stat.bytesSent || 0);
            width = Number(stat.frameWidth || width);
            height = Number(stat.frameHeight || height);
            fps = Number(stat.framesPerSecond || fps);
            framesDropped += Number(stat.framesDropped || 0);
          }
          if (stat.type === 'outbound-rtp' && stat.kind === 'audio') {
            bytesSent += Number(stat.bytesSent || 0);
          }
          if (stat.type === 'remote-inbound-rtp') {
            packetsLost += Number(stat.packetsLost || 0);
          }
        });

        const now = performance.now();
        const elapsedSec = Math.max(0.2, (now - this.lastStatsTs) / 1000);
        const deltaBytes = Math.max(0, bytesSent - this.lastBytesSent);
        const bitrateKbps =
          this.lastBytesSent > 0 ? Math.round((deltaBytes * 8) / 1000 / elapsedSec) : 0;

        this.lastBytesSent = bytesSent;
        this.lastStatsTs = now;

        this.activeOptions?.onStats?.({
          bitrateKbps,
          width,
          height,
          fps: Math.round(fps),
          packetsLost,
          framesDropped,
          bytesSent,
        });
      } catch {
        // Ignore transient getStats failure
      }
    }, 1000);
  }

  private stopStatsPolling(): void {
    if (this.statsTimer !== null) {
      window.clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
  }

  private cleanupPeerConnection(): void {
    this.stopStatsPolling();
    if (this.pc) {
      this.pc.onconnectionstatechange = null;
      this.pc.close();
      this.pc = null;
    }
  }

  public async stop(): Promise<void> {
    this.stoppedByUser = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const resUrl = this.resourceUrl;
    const token = this.activeOptions?.bearerToken;
    this.resourceUrl = null;
    this.cleanupPeerConnection();

    if (resUrl) {
      try {
        const headers: Record<string, string> = {};
        if (token?.trim()) headers.Authorization = `Bearer ${token.trim()}`;
        await fetch(resUrl, { method: 'DELETE', headers });
      } catch {
        // Best-effort WHIP teardown
      }
    }

    this.activeStream = null;
    this.setState('idle', 'WebRTC পাবলিশার বন্ধ রয়েছে');
  }
}
