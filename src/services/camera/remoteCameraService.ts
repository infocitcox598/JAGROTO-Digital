export type RemoteHostStatus =
  | 'idle'
  | 'waiting-guest'
  | 'guest-connecting'
  | 'connected'
  | 'error';

export type RemoteGuestStatus =
  | 'checking'
  | 'ready'
  | 'invalid-link'
  | 'connecting'
  | 'connected'
  | 'host-offline'
  | 'kicked'
  | 'closed'
  | 'error';

export interface GuestMediaState {
  videoEnabled: boolean;
  audioEnabled: boolean;
  facingMode: 'user' | 'environment';
}

export interface CreateRemoteCamSessionResponse {
  roomId: string;
  hostToken: string;
  guestPath: string;
}

export interface CheckRemoteCamSessionResponse {
  exists: boolean;
  hostOnline?: boolean;
  guestConnected?: boolean;
  guestName?: string | null;
  error?: string;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

function getWsUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws/remote-cam`;
}

export async function createRemoteCamSession(): Promise<CreateRemoteCamSessionResponse> {
  const res = await fetch('/api/remote-cam/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  const body = (await res.json().catch(() => ({}))) as Partial<CreateRemoteCamSessionResponse> & {
    error?: string;
  };
  if (!res.ok || !body.roomId || !body.hostToken || !body.guestPath) {
    throw new Error(body.error || 'রিমোট ক্যামেরা লিংক তৈরি করা যায়নি।');
  }
  return {
    roomId: body.roomId,
    hostToken: body.hostToken,
    guestPath: body.guestPath,
  };
}

export async function checkRemoteCamSession(
  roomId: string
): Promise<CheckRemoteCamSessionResponse> {
  const res = await fetch(`/api/remote-cam/session/${encodeURIComponent(roomId)}`, {
    method: 'GET',
  });
  const body = (await res.json().catch(() => ({}))) as CheckRemoteCamSessionResponse;
  if (!res.ok) {
    return {
      exists: false,
      error: body.error || 'এই রিমোট ক্যামেরা লিংকটি বৈধ নয় অথবা মেয়াদোত্তীর্ণ।',
    };
  }
  return body;
}

export async function deleteRemoteCamSession(roomId: string, hostToken: string): Promise<void> {
  try {
    await fetch(`/api/remote-cam/session/${encodeURIComponent(roomId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${hostToken}` },
    });
  } catch {
    // Best-effort cleanup
  }
}

export interface HostCallbacks {
  onStatusChange: (status: RemoteHostStatus, note?: string) => void;
  onRemoteStream: (stream: MediaStream | null) => void;
  onGuestInfo: (info: { name: string | null; online: boolean; media?: GuestMediaState }) => void;
  onError: (message: string) => void;
}

/**
 * Studio Host WebRTC receiver client.
 * Connects to /ws/remote-cam with the authenticated hostToken and receives
 * the guest's real camera + audio stream into JAGROTO Digital.
 */
export class RemoteCameraHostClient {
  private roomId: string;
  private hostToken: string;
  private cb: HostCallbacks;
  private ws: WebSocket | null = null;
  private pc: RTCPeerConnection | null = null;
  private remoteStream: MediaStream | null = null;
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private pingTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private closedByUser = false;

  constructor(roomId: string, hostToken: string, cb: HostCallbacks) {
    this.roomId = roomId;
    this.hostToken = hostToken;
    this.cb = cb;
  }

  public start(): void {
    this.closedByUser = false;
    this.openSocket();
  }

  private openSocket(): void {
    if (this.closedByUser) return;
    this.cb.onStatusChange('waiting-guest', 'অতিথির ক্যামেরা চালু করার অপেক্ষায়...');

    const ws = new WebSocket(getWsUrl());
    this.ws = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'join',
          role: 'host',
          roomId: this.roomId,
          hostToken: this.hostToken,
        })
      );
      if (this.pingTimer) window.clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'peer:ping' }));
        }
      }, 25000);
    };

    ws.onmessage = (ev) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
      } catch {
        return;
      }
      void this.handleMessage(msg);
    };

    ws.onclose = () => {
      if (this.pingTimer) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      if (this.closedByUser) return;
      this.reconnectTimer = window.setTimeout(() => {
        if (!this.closedByUser) this.openSocket();
      }, 2500);
    };

    ws.onerror = () => {
      this.cb.onError('সিগন্যালিং সার্ভারে সংযোগ সমস্যা হয়েছে। পুনঃসংযোগ চেষ্টা চলছে...');
    };
  }

  private async handleMessage(msg: Record<string, unknown>): Promise<void> {
    const type = typeof msg.type === 'string' ? msg.type : '';

    if (type === 'error') {
      this.cb.onError(String(msg.message || 'রিমোট ক্যামেরা ত্রুটি।'));
      this.cb.onStatusChange('error');
      return;
    }

    if (type === 'joined') {
      const guestOnline = Boolean(msg.guestOnline);
      const guestName = typeof msg.guestName === 'string' ? msg.guestName : null;
      if (guestOnline) {
        this.cb.onGuestInfo({ name: guestName, online: true });
        this.cb.onStatusChange('guest-connecting', 'অতিথি যুক্ত হয়েছেন, ভিডিও সংযোগ হচ্ছে...');
        this.send({ type: 'host:request-offer' });
      } else {
        this.cb.onGuestInfo({ name: null, online: false });
        this.cb.onStatusChange('waiting-guest', 'লিংকটি পাঠান — অতিথি ক্যামেরা অন করলে এখানে দেখাবে।');
      }
      return;
    }

    if (type === 'guest:joined') {
      const name = typeof msg.name === 'string' ? msg.name : 'রিপোর্টার';
      this.cb.onGuestInfo({
        name,
        online: true,
        media: msg.media as GuestMediaState | undefined,
      });
      this.cb.onStatusChange('guest-connecting', `${name} যুক্ত হয়েছেন — ভিডিও আসছে...`);
      return;
    }

    if (type === 'guest:media-state') {
      this.cb.onGuestInfo({
        name: null,
        online: true,
        media: msg.media as GuestMediaState | undefined,
      });
      return;
    }

    if (type === 'guest:left') {
      this.teardownPeer();
      this.cb.onRemoteStream(null);
      this.cb.onGuestInfo({ name: null, online: false });
      this.cb.onStatusChange('waiting-guest', 'অতিথি সংযোগ বিচ্ছিন্ন করেছেন। পুনরায় অপেক্ষায়...');
      return;
    }

    if (type === 'webrtc:offer' && msg.sdp) {
      await this.handleOffer(msg.sdp as RTCSessionDescriptionInit);
      return;
    }

    if (type === 'webrtc:ice' && msg.candidate) {
      const candidate = msg.candidate as RTCIceCandidateInit;
      if (this.pc && this.pc.remoteDescription) {
        try {
          await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore stale ICE candidates
        }
      } else {
        this.pendingCandidates.push(candidate);
      }
    }
  }

  private async handleOffer(sdp: RTCSessionDescriptionInit): Promise<void> {
    this.teardownPeer();

    const pc = new RTCPeerConnection({ iceServers: DEFAULT_ICE_SERVERS });
    this.pc = pc;
    this.pendingCandidates = [];

    const inboundStream = new MediaStream();
    this.remoteStream = inboundStream;

    pc.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        this.remoteStream = event.streams[0];
      } else {
        inboundStream.addTrack(event.track);
        this.remoteStream = inboundStream;
      }
      this.cb.onRemoteStream(this.remoteStream);
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.send({ type: 'webrtc:ice', candidate: event.candidate.toJSON() });
      }
    };

    pc.onconnectionstatechange = () => {
      if (this.closedByUser) return;
      if (pc.connectionState === 'connected') {
        this.cb.onStatusChange('connected', 'রিমোট ক্যামেরা লাইভ সংযুক্ত রয়েছে');
      } else if (pc.connectionState === 'connecting') {
        this.cb.onStatusChange('guest-connecting', 'ভিডিও স্ট্রিম স্থাপন হচ্ছে...');
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        this.cb.onStatusChange('waiting-guest', 'নেটওয়ার্ক বিচ্ছিন্ন হয়েছে — পুনঃসংযোগের অপেক্ষায়...');
      }
    };

    try {
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      for (const cand of this.pendingCandidates) {
        await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
      }
      this.pendingCandidates = [];

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      this.send({ type: 'webrtc:answer', sdp: answer });
    } catch {
      this.cb.onError('WebRTC ভিডিও সংযোগ স্থাপন ব্যর্থ হয়েছে।');
      this.cb.onStatusChange('error');
    }
  }

  public kickGuest(): void {
    this.send({ type: 'host:kick' });
    this.teardownPeer();
    this.cb.onRemoteStream(null);
    this.cb.onGuestInfo({ name: null, online: false });
    this.cb.onStatusChange('waiting-guest', 'অতিথিকে বিচ্ছিন্ন করা হয়েছে।');
  }

  private send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private teardownPeer(): void {
    if (this.pc) {
      this.pc.ontrack = null;
      this.pc.onicecandidate = null;
      this.pc.onconnectionstatechange = null;
      this.pc.close();
      this.pc = null;
    }
    this.remoteStream = null;
    this.pendingCandidates = [];
  }

  public destroy(): void {
    this.closedByUser = true;
    if (this.pingTimer) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.teardownPeer();
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
  }
}

export interface GuestCallbacks {
  onStatusChange: (status: RemoteGuestStatus, note?: string) => void;
  onError: (message: string) => void;
}

/**
 * Guest Remote Camera publisher client.
 * Captures the guest's real camera + mic and streams directly to the Studio Host via WebRTC.
 */
export class RemoteCameraGuestClient {
  private roomId: string;
  private name: string;
  private cb: GuestCallbacks;
  private ws: WebSocket | null = null;
  private pc: RTCPeerConnection | null = null;
  private stream: MediaStream | null = null;
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private pingTimer: number | null = null;
  private closedByUser = false;

  constructor(roomId: string, name: string, cb: GuestCallbacks) {
    this.roomId = roomId;
    this.name = name;
    this.cb = cb;
  }

  public start(stream: MediaStream, initialMedia: GuestMediaState): void {
    this.closedByUser = false;
    this.stream = stream;
    this.cb.onStatusChange('connecting', 'স্টুডিওর সাথে সংযোগ হচ্ছে...');

    const ws = new WebSocket(getWsUrl());
    this.ws = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'join',
          role: 'guest',
          roomId: this.roomId,
          name: this.name,
        })
      );
      ws.send(
        JSON.stringify({
          type: 'guest:media-state',
          ...initialMedia,
        })
      );
      if (this.pingTimer) window.clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'peer:ping' }));
        }
      }, 25000);
    };

    ws.onmessage = (ev) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
      } catch {
        return;
      }
      void this.handleMessage(msg);
    };

    ws.onerror = () => {
      this.cb.onError('স্টুডিও সার্ভারে সংযোগ করা যায়নি। ইন্টারনেট সংযোগ যাচাই করুন।');
      this.cb.onStatusChange('error');
    };

    ws.onclose = () => {
      if (this.pingTimer) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      if (!this.closedByUser) {
        this.cb.onStatusChange('host-offline', 'সংযোগ বিচ্ছিন্ন হয়েছে। আবার চেষ্টা করুন।');
      }
    };
  }

  private async handleMessage(msg: Record<string, unknown>): Promise<void> {
    const type = typeof msg.type === 'string' ? msg.type : '';

    if (type === 'error') {
      this.cb.onError(String(msg.message || 'সংযোগ ত্রুটি।'));
      this.cb.onStatusChange('error');
      return;
    }

    if (type === 'joined') {
      if (msg.hostOnline) {
        await this.createAndSendOffer();
      } else {
        this.cb.onStatusChange('host-offline', 'স্টুডিও এখনো অনলাইনে আসেনি — অপেক্ষা করা হচ্ছে...');
      }
      return;
    }

    if (type === 'host:online' || type === 'host:request-offer') {
      await this.createAndSendOffer();
      return;
    }

    if (type === 'host:offline') {
      this.teardownPeer();
      this.cb.onStatusChange('host-offline', 'স্টুডিও সাময়িকভাবে অফলাইন হয়েছে...');
      return;
    }

    if (type === 'host:kicked') {
      this.closedByUser = true;
      this.cb.onStatusChange('kicked', 'স্টুডিও হোস্ট আপনাকে বিচ্ছিন্ন করেছেন।');
      this.destroy();
      return;
    }

    if (type === 'session:closed') {
      this.closedByUser = true;
      this.cb.onStatusChange('closed', 'স্টুডিও এই লিংকটি বন্ধ করে দিয়েছে।');
      this.destroy();
      return;
    }

    if (type === 'webrtc:answer' && msg.sdp && this.pc) {
      try {
        await this.pc.setRemoteDescription(
          new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit)
        );
        for (const cand of this.pendingCandidates) {
          await this.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
        this.pendingCandidates = [];
      } catch {
        this.cb.onError('স্টুডিওর সাথে ভিডিও সমন্বয় ব্যর্থ হয়েছে।');
      }
      return;
    }

    if (type === 'webrtc:ice' && msg.candidate) {
      const candidate = msg.candidate as RTCIceCandidateInit;
      if (this.pc && this.pc.remoteDescription) {
        await this.pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
      } else {
        this.pendingCandidates.push(candidate);
      }
    }
  }

  private async createAndSendOffer(): Promise<void> {
    if (!this.stream) return;
    this.teardownPeer();

    const pc = new RTCPeerConnection({ iceServers: DEFAULT_ICE_SERVERS });
    this.pc = pc;
    this.pendingCandidates = [];

    for (const track of this.stream.getTracks()) {
      pc.addTrack(track, this.stream);
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.send({ type: 'webrtc:ice', candidate: event.candidate.toJSON() });
      }
    };

    pc.onconnectionstatechange = () => {
      if (this.closedByUser) return;
      if (pc.connectionState === 'connected') {
        this.cb.onStatusChange('connected', 'আপনার ক্যামেরা এখন স্টুডিওতে দেখা যাচ্ছে!');
      } else if (pc.connectionState === 'connecting') {
        this.cb.onStatusChange('connecting', 'ভিডিও পাঠানো শুরু হচ্ছে...');
      } else if (pc.connectionState === 'failed') {
        this.cb.onStatusChange('error', 'ভিডিও সংযোগ ব্যর্থ হয়েছে। Wi-Fi বা অন্য নেটওয়ার্কে চেষ্টা করুন।');
      }
    };

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.send({ type: 'webrtc:offer', sdp: offer });
    } catch {
      this.cb.onError('ভিডিও অফার তৈরি করা যায়নি।');
    }
  }

  public async replaceVideoTrack(newTrack: MediaStreamTrack, nextStream: MediaStream): Promise<void> {
    this.stream = nextStream;
    if (!this.pc) return;
    const sender = this.pc.getSenders().find((s) => s.track && s.track.kind === 'video');
    if (sender) {
      await sender.replaceTrack(newTrack);
    }
  }

  public updateMediaState(media: GuestMediaState): void {
    this.send({ type: 'guest:media-state', ...media });
  }

  private send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private teardownPeer(): void {
    if (this.pc) {
      this.pc.onicecandidate = null;
      this.pc.onconnectionstatechange = null;
      this.pc.close();
      this.pc = null;
    }
    this.pendingCandidates = [];
  }

  public destroy(): void {
    this.closedByUser = true;
    if (this.pingTimer) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.teardownPeer();
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
  }
}
