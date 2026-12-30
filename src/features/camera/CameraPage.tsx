import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Check,
  Copy,
  Edit3,
  FlipHorizontal2,
  Link2,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  RefreshCw,
  Share2,
  Video,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { useAudioMeter } from '../../hooks/useAudioMeter';
import { isMediaDevicesSupported } from '../../services/camera/cameraService';
import type { CameraSourceConfig } from '../../types/studio';

const CameraSlotPreview: React.FC<{ stream: MediaStream | undefined; mirror: boolean }> = ({
  stream,
  mirror,
}) => {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream || null;
    if (stream) el.play().catch(() => {});
  }, [stream]);

  if (!stream) {
    return (
      <div className="aspect-video w-full rounded-lg bg-[#070B14] border border-[#24354F] flex flex-col items-center justify-center gap-1.5 text-[#AAB6C5]">
        <CameraOff className="w-5 h-5 text-[#334A6E]" />
        <span className="text-[11px]">সংযুক্ত নয়</span>
      </div>
    );
  }

  return (
    <div className="aspect-video w-full overflow-hidden rounded-lg bg-[#070B14] border border-[#19C37D]/50">
      <video
        ref={ref}
        autoPlay
        muted
        playsInline
        className={`h-full w-full object-cover ${mirror ? '-scale-x-100' : ''}`}
      />
    </div>
  );
};

export const CameraPage: React.FC = () => {
  const {
    mediaStream,
    cameraActive,
    cameraLoading,
    cameraError,
    cameraSettings,
    setCameraSettings,
    videoDevices,
    audioDevices,
    micMuted,
    toggleMicMute,
    startCamera,
    stopCamera,
    switchFacingMode,
    refreshDevices,
    cameraSources,
    cameraStreams,
    enableCameraSource,
    disableCameraSource,
    updateCameraSource,
    remoteCamInvite,
    createGuestCameraInvite,
    disconnectGuestCamera,
    closeGuestCameraSession,
    setActivePage,
  } = useStudio();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const remotePreviewRef = useRef<HTMLVideoElement | null>(null);
  const micLevel = useAudioMeter(mediaStream, cameraActive && !micMuted);
  const supported = isMediaDevicesSupported();
  const [editingCamId, setEditingCamId] = useState<string | null>(null);
  const [camNameDraft, setCamNameDraft] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [guestAudioMuted, setGuestAudioMuted] = useState(true);

  const remoteStream = cameraStreams['cam-remote'];

  useEffect(() => {
    const el = remotePreviewRef.current;
    if (!el) return;
    el.srcObject = remoteStream || null;
    if (remoteStream) el.play().catch(() => {});
  }, [remoteStream]);

  const handleCopyInvite = async () => {
    if (!remoteCamInvite.guestUrl) return;
    try {
      await navigator.clipboard.writeText(remoteCamInvite.guestUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleShareInvite = async () => {
    if (!remoteCamInvite.guestUrl || !navigator.share) return;
    try {
      await navigator.share({
        title: 'JAGROTO Digital — রিমোট ক্যামেরা লিংক',
        text: 'এই লিংকে প্রবেশ করে আপনার ক্যামেরা চালু করলে সরাসরি JAGROTO Digital স্টুডিওতে যুক্ত হবেন:',
        url: remoteCamInvite.guestUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const whatsappHref = remoteCamInvite.guestUrl
    ? `https://wa.me/?text=${encodeURIComponent(
        `JAGROTO Digital লাইভ স্টুডিওতে আপনার ক্যামেরা যুক্ত করতে এই লিংকে প্রবেশ করুন:\n${remoteCamInvite.guestUrl}`
      )}`
    : '';

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.srcObject = mediaStream;
    if (mediaStream) el.play().catch(() => {});
  }, [mediaStream]);

  useEffect(() => {
    void refreshDevices();
  }, [refreshDevices]);

  const statusLabel = (s: CameraSourceConfig['status']) => {
    switch (s) {
      case 'connected':
        return 'সংযুক্ত (সক্রিয়)';
      case 'connecting':
        return 'সংযোগ হচ্ছে...';
      case 'error':
        return 'ত্রুটি / অনুমতি নেই';
      case 'standby-remote':
        return 'WebRTC প্রস্তুত (সংযুক্ত নয়)';
      default:
        return 'বিচ্ছিন্ন (Not Connected)';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">মাল্টি-ক্যামেরা ও ইনপুট কন্ট্রোল</h2>
          <p className="text-sm text-[#AAB6C5] mt-0.5">
            বাস্তব ব্রাউজার ক্যামেরা API দিয়ে একাধিক ইনপুট পরিচালনা করুন।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshDevices()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#24354F] bg-[#1A2940] px-3.5 py-2.5 text-xs font-medium text-white hover:border-[#D4AF37] cursor-pointer min-h-[44px]"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>ডিভাইস স্ক্যান</span>
          </button>
          {cameraActive ? (
            <>
              <button
                type="button"
                onClick={() => void switchFacingMode()}
                className="inline-flex items-center gap-2 rounded-lg border border-[#24354F] bg-[#1A2940] px-4 py-2.5 text-sm font-medium text-white hover:border-[#D4AF37] cursor-pointer min-h-[44px]"
              >
                <FlipHorizontal2 className="w-4 h-4 text-[#D4AF37]" />
                <span>ক্যামেরা বদলান</span>
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-2 rounded-lg bg-[#E31B23] px-4 py-2.5 text-sm font-semibold text-white cursor-pointer min-h-[44px]"
              >
                <CameraOff className="w-4 h-4" />
                <span>বন্ধ করুন</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={cameraLoading || !supported}
              onClick={() => void startCamera()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-semibold text-[#0B1120] hover:bg-[#E2BF4E] disabled:opacity-50 cursor-pointer min-h-[44px]"
            >
              <Camera className="w-4 h-4" />
              <span>{cameraLoading ? 'চালু হচ্ছে...' : 'প্রধান ক্যামেরা চালু'}</span>
            </button>
          )}
        </div>
      </div>

      {!supported && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
          এই ব্রাউজারটি সরাসরি ক্যামেরা অ্যাক্সেস (getUserMedia) সমর্থন করে না। HTTPS সংযোগে Android Chrome ব্যবহার করুন।
        </div>
      )}

      {cameraError && (
        <div className="rounded-xl border border-[#E31B23]/50 bg-[#E31B23]/10 p-4 text-sm text-[#ffb3b6]">
          {cameraError}
        </div>
      )}

      {/* Primary Camera Preview & Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 rounded-xl border border-[#24354F] bg-[#111C2E] p-4 space-y-3">
          <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-[#24354F] bg-[#070B14]">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className={`h-full w-full object-cover ${cameraSettings.mirrorPreview ? '-scale-x-100' : ''} ${
                cameraActive ? 'opacity-100' : 'opacity-0'
              }`}
            />
            {!cameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-3">
                <div className="w-14 h-14 rounded-full bg-[#1A2940] border border-[#24354F] flex items-center justify-center">
                  <Video className="w-7 h-7 text-[#D4AF37]" />
                </div>
                <div className="text-sm font-semibold text-white">প্রধান ক্যামেরা প্রিভিউ বন্ধ আছে</div>
                <p className="text-xs text-[#AAB6C5] max-w-sm">
                  কোনো ভুয়া ক্যামেরা ফিড দেখানো হয় না। চালু করতে ব্রাউজারের ক্যামেরা অনুমতি দিন।
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-mono tabular-nums text-[#AAB6C5]">
              {cameraActive ? 'সক্রিয় ফিড' : 'অফলাইন'} · {cameraSettings.resolution} · {cameraSettings.fps} FPS
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCameraSettings((p) => ({ ...p, mirrorPreview: !p.mirrorPreview }))}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs cursor-pointer ${
                  cameraSettings.mirrorPreview
                    ? 'border-[#D4AF37]/50 bg-[#1A2940] text-[#D4AF37]'
                    : 'border-[#24354F] text-[#AAB6C5]'
                }`}
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                <span>মিরর</span>
              </button>
              <button
                type="button"
                onClick={toggleMicMute}
                disabled={!cameraActive}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs ${
                  !cameraActive
                    ? 'border-[#24354F] text-[#AAB6C5]/40 cursor-not-allowed'
                    : micMuted
                      ? 'border-[#E31B23]/50 bg-[#E31B23]/15 text-[#ff8a8f] cursor-pointer'
                      : 'border-[#19C37D]/50 bg-[#19C37D]/10 text-[#19C37D] cursor-pointer'
                }`}
              >
                {micMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{micMuted ? 'মিউট' : 'মাইক চালু'}</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2 border-t border-[#24354F]">
            <span className="text-xs text-[#AAB6C5]">অডিও ইনপুট</span>
            <div className="flex-1 h-2 rounded-full bg-[#0B1120] overflow-hidden border border-[#24354F]">
              <div
                className="h-full transition-all duration-100"
                style={{ width: `${micLevel}%`, backgroundColor: micLevel > 80 ? '#E31B23' : '#19C37D' }}
              />
            </div>
            <span className="text-xs font-mono tabular-nums text-[#AAB6C5] w-9 text-right">{micLevel}%</span>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl border border-[#24354F] bg-[#111C2E] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">প্রধান ইনপুট সেটিংস</h3>
          <div className="space-y-1.5">
            <label className="text-xs text-[#AAB6C5]">ভিডিও ডিভাইস</label>
            <select
              value={cameraSettings.videoDeviceId}
              onChange={(e) => {
                const videoDeviceId = e.target.value;
                setCameraSettings((p) => ({ ...p, videoDeviceId }));
                if (cameraActive) void startCamera({ videoDeviceId });
              }}
              className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2.5 text-sm text-white"
            >
              <option value="">ডিফল্ট ক্যামেরা</option>
              {videoDevices.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `ক্যামেরা ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-[#AAB6C5]">অডিও ইনপুট</label>
            <select
              value={cameraSettings.audioDeviceId}
              onChange={(e) => {
                const audioDeviceId = e.target.value;
                setCameraSettings((p) => ({ ...p, audioDeviceId }));
                if (cameraActive) void startCamera({ audioDeviceId });
              }}
              className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2.5 text-sm text-white"
            >
              <option value="">ডিফল্ট মাইক্রোফোন</option>
              {audioDevices.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `মাইক্রোফোন ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={cameraSettings.resolution}
              onChange={(e) => {
                const resolution = e.target.value as '1920x1080' | '1280x720' | '854x480';
                setCameraSettings((p) => ({ ...p, resolution }));
                if (cameraActive) void startCamera({ resolution });
              }}
              className="rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2.5 text-sm text-white font-mono"
            >
              <option value="1920x1080">1080p</option>
              <option value="1280x720">720p</option>
              <option value="854x480">480p</option>
            </select>
            <select
              value={cameraSettings.fps}
              onChange={(e) => {
                const fps = Number(e.target.value) as 24 | 30 | 60;
                setCameraSettings((p) => ({ ...p, fps }));
                if (cameraActive) void startCamera({ fps });
              }}
              className="rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2.5 text-sm text-white font-mono"
            >
              <option value={24}>24 FPS</option>
              <option value={30}>30 FPS</option>
              <option value={60}>60 FPS</option>
            </select>
          </div>
          <div className="text-xs text-[#AAB6C5] pt-2 border-t border-[#24354F]">
            শনাক্তকৃত ডিভাইস: {videoDevices.length} ক্যামেরা · {audioDevices.length} মাইক্রোফোন
          </div>
        </div>
      </div>

      {/* Shareable Remote Camera Invite Link Panel (WebRTC Live Peer) */}
      <section className="rounded-xl border border-[#D4AF37]/40 bg-[#111C2E] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#D4AF37]" />
              <span>রিমোট ক্যামেরা ইনভাইট লিংক (অন্যের ক্যামেরা যুক্ত করুন)</span>
            </h3>
            <p className="text-xs text-[#AAB6C5] mt-0.5">
              একটি লিংক তৈরি করে কাউকে পাঠান — সে লিংকে ঢুকে ক্যামেরা অন করলে সরাসরি আপনার স্টুডিওর <span className="text-white font-medium">রিমোট ক্যামেরা</span> স্লটে দেখা যাবে।
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold shrink-0 ${
              remoteCamInvite.status === 'connected'
                ? 'border-[#19C37D]/50 bg-[#19C37D]/15 text-[#89efc4]'
                : remoteCamInvite.status === 'waiting-guest' || remoteCamInvite.status === 'guest-connecting'
                  ? 'border-[#D4AF37]/50 bg-[#D4AF37]/10 text-[#f6e3a1]'
                  : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                remoteCamInvite.status === 'connected'
                  ? 'bg-[#19C37D] animate-pulse'
                  : remoteCamInvite.status === 'waiting-guest' || remoteCamInvite.status === 'guest-connecting'
                    ? 'bg-[#D4AF37] animate-pulse'
                    : 'bg-[#AAB6C5]/40'
              }`}
            />
            <span>
              {remoteCamInvite.status === 'connected'
                ? `সংযুক্ত: ${remoteCamInvite.guestName || 'রিপোর্টার'}`
                : remoteCamInvite.status === 'guest-connecting'
                  ? 'ভিডিও সংযোগ হচ্ছে...'
                  : remoteCamInvite.status === 'waiting-guest'
                    ? 'অতিথির অপেক্ষায়...'
                    : 'তৈরি নয়'}
            </span>
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          {/* Live Guest Preview */}
          <div className="lg:col-span-5 relative aspect-video overflow-hidden rounded-lg border border-[#24354F] bg-[#070B14]">
            <video
              ref={remotePreviewRef}
              autoPlay
              muted={guestAudioMuted}
              playsInline
              className={`h-full w-full object-cover ${remoteStream ? 'opacity-100' : 'opacity-0'}`}
            />
            {!remoteStream && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center gap-1.5 text-[#AAB6C5]">
                <Radio className="w-7 h-7 text-[#D4AF37]/60" />
                <span className="text-xs">{remoteCamInvite.statusNote}</span>
              </div>
            )}
            {remoteStream && (
              <>
                <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded bg-[#19C37D] px-2 py-0.5 text-[10px] font-bold text-[#0B1120]">
                  <span>LIVE</span>
                </div>
                <button
                  type="button"
                  onClick={() => setGuestAudioMuted((v) => !v)}
                  className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded bg-black/70 px-2.5 py-1 text-[11px] text-white cursor-pointer"
                >
                  {guestAudioMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  <span>{guestAudioMuted ? 'শুনুন' : 'মিউট'}</span>
                </button>
              </>
            )}
          </div>

          {/* Invite Link & Actions */}
          <div className="lg:col-span-7 space-y-3">
            {!remoteCamInvite.roomId ? (
              <button
                type="button"
                disabled={remoteCamInvite.loading}
                onClick={() => void createGuestCameraInvite()}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#D4AF37] hover:bg-[#e3c04f] disabled:opacity-60 px-5 py-2.5 text-sm font-bold text-[#0B1120] cursor-pointer"
              >
                {remoteCamInvite.loading ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Link2 className="w-4 h-4" />
                )}
                <span>রিমোট ক্যামেরা লিংক তৈরি করুন</span>
              </button>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    readOnly
                    value={remoteCamInvite.guestUrl}
                    className="flex-1 rounded-lg border border-[#24354F] bg-[#0B1120] px-3.5 py-2.5 text-xs sm:text-sm font-mono text-white select-all focus:outline-none focus:border-[#D4AF37]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyInvite()}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#e3c04f] px-4 py-2 text-xs font-bold text-[#0B1120] cursor-pointer shrink-0"
                  >
                    {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedLink ? 'কপি হয়েছে' : 'লিংক কপি'}</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                    <button
                      type="button"
                      onClick={() => void handleShareInvite()}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#24354F] bg-[#1A2940] hover:border-[#D4AF37] px-3.5 py-2 text-xs font-medium text-white cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>শেয়ার করুন</span>
                    </button>
                  )}

                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#19C37D]/40 bg-[#19C37D]/10 hover:bg-[#19C37D]/20 px-3.5 py-2 text-xs font-semibold text-[#89efc4]"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>WhatsApp-এ পাঠান</span>
                  </a>

                  {remoteStream && (
                    <>
                      <button
                        type="button"
                        onClick={() => setActivePage('studio')}
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-[#19C37D] px-3.5 py-2 text-xs font-bold text-[#0B1120] cursor-pointer"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>লাইভ স্টুডিওতে ব্যবহার</span>
                      </button>
                      <button
                        type="button"
                        onClick={disconnectGuestCamera}
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#E31B23]/50 bg-[#E31B23]/15 px-3.5 py-2 text-xs font-semibold text-[#ffb3b6] cursor-pointer"
                      >
                        <PhoneOff className="w-3.5 h-3.5" />
                        <span>অতিথি বিচ্ছিন্ন</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => void createGuestCameraInvite()}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#24354F] bg-[#1A2940] hover:border-[#D4AF37] px-3 py-2 text-xs text-[#AAB6C5] hover:text-white cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>নতুন লিংক</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void closeGuestCameraSession()}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#24354F] bg-[#0B1120] hover:border-[#E31B23] px-3 py-2 text-xs text-[#AAB6C5] hover:text-[#ffb3b6] cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>লিংক বন্ধ</span>
                  </button>
                </div>

                <div className="text-[11px] text-[#AAB6C5] leading-relaxed">
                  টিপস: লিংকটি খুলে অতিথি <span className="text-white">ক্যামেরা চালু ও সংযোগ করুন</span> চাপলে তার ভিডিও ও অডিও সরাসরি এখানে এবং <span className="text-white">লাইভ স্টুডিও</span>-তে <span className="text-[#D4AF37]">রিমোট ক্যামেরা</span> হিসেবে ব্যবহার করতে পারবেন।
                </div>
              </div>
            )}

            {remoteCamInvite.error && (
              <div className="rounded-lg border border-[#E31B23]/40 bg-[#E31B23]/10 px-3 py-2 text-xs text-[#ffb3b6]">
                {remoteCamInvite.error}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Multi-Camera Sources Grid (6 slots) */}
      <section className="space-y-3">
        <div>
          <h3 className="text-base font-semibold text-white">মাল্টি-ক্যামেরা স্লটসমূহ</h3>
          <p className="text-xs text-[#AAB6C5]">
            প্রতিটি ক্যামেরার নাম, ডিভাইস, রেজোলিউশন, FPS ও সংযোগ অবস্থা আলাদাভাবে নিয়ন্ত্রণ করুন।
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {cameraSources.map((cam) => {
            const activeStream = cameraStreams[cam.id];
            const isConnected = cam.status === 'connected';
            return (
              <div
                key={cam.id}
                className="rounded-xl border border-[#24354F] bg-[#111C2E] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  {editingCamId === cam.id ? (
                    <div className="flex gap-1.5 flex-1">
                      <input
                        type="text"
                        value={camNameDraft}
                        onChange={(e) => setCamNameDraft(e.target.value)}
                        className="flex-1 min-w-0 rounded border border-[#D4AF37] bg-[#0B1120] px-2 py-1 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (camNameDraft.trim()) updateCameraSource(cam.id, { labelBn: camNameDraft.trim() });
                          setEditingCamId(null);
                        }}
                        className="rounded bg-[#D4AF37] px-2 py-1 text-[11px] font-semibold text-[#0B1120] cursor-pointer"
                      >
                        সেভ
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-semibold text-white truncate">{cam.labelBn}</span>
                      <button
                        type="button"
                        aria-label="নাম পরিবর্তন"
                        onClick={() => {
                          setEditingCamId(cam.id);
                          setCamNameDraft(cam.labelBn);
                        }}
                        className="text-[#AAB6C5] hover:text-white cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <span
                    className={`text-[11px] font-medium shrink-0 ${
                      isConnected
                        ? 'text-[#19C37D]'
                        : cam.status === 'error'
                          ? 'text-[#E31B23]'
                          : 'text-[#AAB6C5]'
                    }`}
                  >
                    {statusLabel(cam.status)}
                  </span>
                </div>

                <CameraSlotPreview stream={activeStream} mirror={cam.mirror} />

                {cam.role === 'remote' ? (
                  <div className="space-y-2">
                    <div className="text-[11px] text-[#AAB6C5]">
                      {remoteStream
                        ? `সংযুক্ত অতিথি: ${remoteCamInvite.guestName || 'রিপোর্টার'}`
                        : 'উপরের "রিমোট ক্যামেরা ইনভাইট লিংক" থেকে লিংক তৈরি করে পাঠান।'}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        remoteStream ? disconnectGuestCamera() : void createGuestCameraInvite()
                      }
                      className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-semibold cursor-pointer min-h-[40px] ${
                        remoteStream
                          ? 'bg-[#E31B23] text-white'
                          : 'border border-[#D4AF37]/40 bg-[#1A2940] text-[#D4AF37]'
                      }`}
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>{remoteStream ? 'অতিথি বিচ্ছিন্ন করুন' : 'নতুন ইনভাইট লিংক তৈরি'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={cam.deviceId}
                        onChange={(e) => updateCameraSource(cam.id, { deviceId: e.target.value })}
                        className="rounded-lg border border-[#24354F] bg-[#0B1120] px-2 py-2 text-[11px] text-white"
                      >
                        <option value="">স্বয়ংক্রিয় ডিভাইস</option>
                        {videoDevices.map((d, i) => (
                          <option key={d.deviceId || i} value={d.deviceId}>
                            {d.label || `ক্যামেরা ${i + 1}`}
                          </option>
                        ))}
                      </select>
                      <select
                        value={cam.resolution}
                        onChange={(e) =>
                          updateCameraSource(cam.id, {
                            resolution: e.target.value as '1920x1080' | '1280x720' | '854x480',
                          })
                        }
                        className="rounded-lg border border-[#24354F] bg-[#0B1120] px-2 py-2 text-[11px] text-white font-mono"
                      >
                        <option value="1920x1080">1080p</option>
                        <option value="1280x720">720p</option>
                        <option value="854x480">480p</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={cam.fps}
                        onChange={(e) =>
                          updateCameraSource(cam.id, { fps: Number(e.target.value) as 24 | 30 | 60 })
                        }
                        className="rounded-lg border border-[#24354F] bg-[#0B1120] px-2 py-2 text-[11px] text-white font-mono"
                      >
                        <option value={24}>24 FPS</option>
                        <option value={30}>30 FPS</option>
                        <option value={60}>60 FPS</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          isConnected ? disableCameraSource(cam.id) : void enableCameraSource(cam.id)
                        }
                        className={`rounded-lg py-2 text-xs font-semibold cursor-pointer min-h-[38px] ${
                          isConnected
                            ? 'bg-[#E31B23] text-white'
                            : 'bg-[#D4AF37] text-[#0B1120] hover:bg-[#E2BF4E]'
                        }`}
                      >
                        {isConnected ? 'বন্ধ করুন' : 'চালু করুন'}
                      </button>
                    </div>
                  </div>
                )}

                {cam.errorMessage && (
                  <div className="text-[11px] text-[#ff9398] leading-snug">{cam.errorMessage}</div>
                )}
              </div>
            );
          })}
        </div>

      </section>
    </div>
  );
};
