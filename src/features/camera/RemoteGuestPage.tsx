import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  FlipHorizontal2,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Video,
  VideoOff,
  AlertTriangle,
} from 'lucide-react';
import { BrandWordmark } from '../../components/BrandWordmark';
import {
  RemoteCameraGuestClient,
  checkRemoteCamSession,
  type RemoteGuestStatus,
} from '../../services/camera/remoteCameraService';

interface RemoteGuestPageProps {
  roomId: string;
}

export const RemoteGuestPage: React.FC<RemoteGuestPageProps> = ({ roomId }) => {
  const [status, setStatus] = useState<RemoteGuestStatus>('checking');
  const [statusNote, setStatusNote] = useState('লিংক যাচাই করা হচ্ছে...');
  const [error, setError] = useState<string | null>(null);
  const [guestName, setGuestName] = useState('');
  const [joined, setJoined] = useState(false);

  const [videoEnabled, setVideoEnabled] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const clientRef = useRef<RemoteCameraGuestClient | null>(null);

  useEffect(() => {
    let active = true;
    void checkRemoteCamSession(roomId).then((res) => {
      if (!active) return;
      if (!res.exists) {
        setStatus('invalid-link');
        setStatusNote(res.error || 'এই ক্যামেরা লিংকটি বৈধ নয় বা মেয়াদ শেষ হয়েছে।');
        return;
      }
      setStatus('ready');
      setStatusNote(
        res.hostOnline
          ? 'স্টুডিও অনলাইনে প্রস্তুত — আপনার নাম লিখে ক্যামেরা চালু করুন।'
          : 'লিংক সঠিক — ক্যামেরা চালু করলে স্টুডিওর সাথে সংযুক্ত হবে।'
      );
    });

    return () => {
      active = false;
      clientRef.current?.destroy();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [roomId]);

  const stopAll = () => {
    clientRef.current?.destroy();
    clientRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setJoined(false);
  };

  const handleStartCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('এই ব্রাউজারটি ক্যামেরা অ্যাক্সেস সমর্থন করে না। HTTPS লিংকে Chrome ব্যবহার করুন।');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 },
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      const displayName = guestName.trim() || 'রিপোর্টার';
      const client = new RemoteCameraGuestClient(roomId, displayName, {
        onStatusChange: (nextStatus, note) => {
          setStatus(nextStatus);
          if (note) setStatusNote(note);
        },
        onError: (msg) => setError(msg),
      });
      clientRef.current = client;
      setJoined(true);
      client.start(stream, {
        videoEnabled: true,
        audioEnabled: true,
        facingMode,
      });
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'ক্যামেরা ও মাইক্রোফোনের অনুমতি দেওয়া হয়নি। ব্রাউজার সেটিংস থেকে Allow করুন।'
          : 'ক্যামেরা চালু করা যায়নি। অন্য কোনো অ্যাপে ক্যামেরা ব্যবহার হচ্ছে কি না দেখুন।';
      setError(msg);
    }
  };

  const handleToggleMic = () => {
    const next = !audioEnabled;
    setAudioEnabled(next);
    streamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    clientRef.current?.updateMediaState({ videoEnabled, audioEnabled: next, facingMode });
  };

  const handleToggleVideo = () => {
    const next = !videoEnabled;
    setVideoEnabled(next);
    streamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    clientRef.current?.updateMediaState({ videoEnabled: next, audioEnabled, facingMode });
  };

  const handleFlipCamera = async () => {
    const nextFacing: 'user' | 'environment' = facingMode === 'user' ? 'environment' : 'user';
    setError(null);
    try {
      const newVideoStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { exact: nextFacing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      const newTrack = newVideoStream.getVideoTracks()[0];
      if (!newTrack) return;
      newTrack.enabled = videoEnabled;

      const oldStream = streamRef.current;
      const audioTracks = oldStream ? oldStream.getAudioTracks() : [];
      oldStream?.getVideoTracks().forEach((t) => t.stop());

      const combined = new MediaStream([newTrack, ...audioTracks]);
      streamRef.current = combined;
      if (videoRef.current) {
        videoRef.current.srcObject = combined;
        await videoRef.current.play().catch(() => {});
      }

      setFacingMode(nextFacing);
      await clientRef.current?.replaceVideoTrack(newTrack, combined);
      clientRef.current?.updateMediaState({
        videoEnabled,
        audioEnabled,
        facingMode: nextFacing,
      });
    } catch {
      setError('এই ডিভাইসে ক্যামেরা পরিবর্তন করা যায়নি।');
    }
  };

  const handleDisconnect = () => {
    stopAll();
    setStatus('ready');
    setStatusNote('আপনি স্টুডিও থেকে বিচ্ছিন্ন হয়েছেন। চাইলে আবার চালু করতে পারেন।');
  };

  const isConnected = status === 'connected';
  const isInvalid = status === 'invalid-link' || status === 'closed' || status === 'kicked';

  return (
    <div className="min-h-screen bg-[#0B1120] text-white flex flex-col">
      {/* Minimal Header */}
      <header className="h-14 px-4 border-b border-[#24354F] bg-[#111C2E] flex items-center justify-between gap-3">
        <BrandWordmark compact />
        <div
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
            isConnected
              ? 'bg-[#19C37D]/15 border-[#19C37D]/50 text-[#89efc4]'
              : status === 'connecting'
                ? 'bg-[#D4AF37]/15 border-[#D4AF37]/50 text-[#f6e3a1]'
                : 'bg-[#1A2940] border-[#24354F] text-[#AAB6C5]'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              isConnected
                ? 'bg-[#19C37D] animate-pulse'
                : status === 'connecting'
                  ? 'bg-[#D4AF37] animate-pulse'
                  : 'bg-[#AAB6C5]/40'
            }`}
          />
          <span>
            {isConnected ? 'স্টুডিওতে সংযুক্ত' : status === 'connecting' ? 'সংযুক্ত হচ্ছে...' : 'রিমোট ক্যামেরা'}
          </span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto p-4 sm:p-6 flex flex-col justify-center gap-4">
        <div className="text-center space-y-1">
          <h1 className="text-lg sm:text-xl font-bold text-white flex items-center justify-center gap-2">
            <Radio className="w-5 h-5 text-[#D4AF37]" />
            <span>রিমোট ক্যামেরা সংযোগ</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#AAB6C5]">{statusNote}</p>
        </div>

        {error && (
          <div className="rounded-xl border border-[#E31B23]/50 bg-[#E31B23]/12 px-4 py-3 text-xs sm:text-sm text-[#ffb3b6] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#E31B23]" />
            <span>{error}</span>
          </div>
        )}

        {/* Video Preview Frame */}
        <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[#24354F] bg-[#070B14]">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className={`h-full w-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''} ${
              joined && videoEnabled ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {!joined && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-2">
              {isInvalid ? (
                <CameraOff className="w-10 h-10 text-[#E31B23]/70" />
              ) : (
                <Camera className="w-10 h-10 text-[#D4AF37]" />
              )}
              <div className="text-sm font-medium text-[#AAB6C5]">
                {isInvalid ? 'এই লিংকটি আর সক্রিয় নেই' : 'নিচের বাটনে চাপ দিয়ে আপনার ক্যামেরা চালু করুন'}
              </div>
            </div>
          )}

          {joined && !videoEnabled && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#070B14]/90">
              <VideoOff className="w-9 h-9 text-[#AAB6C5]" />
              <span className="text-xs text-[#AAB6C5]">ক্যামেরা সাময়িকভাবে বন্ধ আছে</span>
            </div>
          )}

          {isConnected && (
            <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded bg-[#E31B23] px-2.5 py-1 text-[11px] font-bold text-white shadow">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              <span>LIVE TO STUDIO</span>
            </div>
          )}
        </div>

        {/* Join Form OR Live Controls */}
        {!joined && !isInvalid && status !== 'checking' && (
          <div className="rounded-xl border border-[#24354F] bg-[#111C2E] p-5 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs text-[#AAB6C5]">আপনার নাম বা অবস্থান (ঐচ্ছিক)</label>
              <input
                type="text"
                maxLength={40}
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="যেমন: মো. করিম — ঢাকা প্রেস ক্লাব"
                className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3.5 py-3 text-sm text-white placeholder-[#AAB6C5]/40 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => void handleStartCamera()}
              className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#D4AF37] hover:bg-[#e3c04f] px-5 py-3 text-sm sm:text-base font-bold text-[#0B1120] cursor-pointer transition-colors"
            >
              <Camera className="w-5 h-5" />
              <span>ক্যামেরা চালু ও সংযোগ করুন</span>
            </button>
          </div>
        )}

        {joined && (
          <div className="rounded-xl border border-[#24354F] bg-[#111C2E] p-4 space-y-3">
            {isConnected && (
              <div className="flex items-center justify-center gap-1.5 text-xs text-[#89efc4]">
                <CheckCircle2 className="w-4 h-4" />
                <span>আপনার ভিডিও ও অডিও সরাসরি স্টুডিওতে যাচ্ছে</span>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={handleToggleMic}
                className={`min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                  audioEnabled
                    ? 'border-[#19C37D]/40 bg-[#19C37D]/10 text-[#89efc4]'
                    : 'border-[#E31B23]/50 bg-[#E31B23]/15 text-[#ffb3b6]'
                }`}
              >
                {audioEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                <span>{audioEnabled ? 'মাইক চালু' : 'মিউট'}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleVideo}
                className={`min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                  videoEnabled
                    ? 'border-[#19C37D]/40 bg-[#19C37D]/10 text-[#89efc4]'
                    : 'border-[#E31B23]/50 bg-[#E31B23]/15 text-[#ffb3b6]'
                }`}
              >
                {videoEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                <span>{videoEnabled ? 'ভিডিও চালু' : 'ভিডিও বন্ধ'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleFlipCamera()}
                className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#24354F] bg-[#1A2940] hover:border-[#D4AF37] px-3 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <FlipHorizontal2 className="w-4 h-4 text-[#D4AF37]" />
                <span>ক্যামেরা বদল</span>
              </button>

              <button
                type="button"
                onClick={handleDisconnect}
                className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#E31B23] hover:bg-[#c8161d] px-3 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <PhoneOff className="w-4 h-4" />
                <span>বিচ্ছিন্ন</span>
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
