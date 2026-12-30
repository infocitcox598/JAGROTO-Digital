import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Disc,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Lock,
  Play,
  Radio,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  Smartphone,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  Wifi,
  XCircle,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { useLiveStreaming } from '../../context/LiveStreamingContext';
import {
  RECORDING_QUALITY_PRESETS,
  getExtensionFromMime,
  getSupportedRecordingMimeTypes,
  isRecordingSupported,
  triggerBlobDownload,
} from '../../services/recording/recordingService';
import {
  OFFICIAL_DEFAULT_RTMPS_URLS,
  looksLikeUrlInStreamKey,
  upgradeKnownRtmpUrl,
  type DestinationState,
} from '../../services/streaming/streamingEngine';
import type { EncodingPreset } from '../../services/streaming/relayApiClient';
import { formatBytes, formatDuration, formatRelativeTime } from '../../utils/format';

type StreamingTab = 'studio' | 'android' | 'relay';

const DEST_STATE_META: Record<
  DestinationState,
  { label: string; dot: string; text: string; border: string }
> = {
  unconfigured: {
    label: 'কনফিগার করা হয়নি',
    dot: 'bg-[#AAB6C5]/40',
    text: 'text-[#AAB6C5]',
    border: 'border-[#24354F]',
  },
  'ready-validated': {
    label: 'যাচাইকৃত (প্রস্তুত)',
    dot: 'bg-[#19C37D]',
    text: 'text-[#89efc4]',
    border: 'border-[#19C37D]/40',
  },
  connecting: {
    label: 'সংযোগ হচ্ছে...',
    dot: 'bg-[#D4AF37] animate-pulse',
    text: 'text-[#D4AF37]',
    border: 'border-[#D4AF37]/40',
  },
  live: {
    label: 'ON AIR',
    dot: 'bg-[#E31B23] animate-pulse',
    text: 'text-[#ff7b80]',
    border: 'border-[#E31B23]',
  },
  'unsupported-in-browser': {
    label: 'ব্রাউজারে অসমর্থিত',
    dot: 'bg-[#D4AF37]',
    text: 'text-[#f6e3a1]',
    border: 'border-[#D4AF37]/40',
  },
  error: {
    label: 'ত্রুটি',
    dot: 'bg-[#E31B23]',
    text: 'text-[#ffb3b6]',
    border: 'border-[#E31B23]/50',
  },
  disconnected: {
    label: 'বিচ্ছিন্ন',
    dot: 'bg-[#AAB6C5]/60',
    text: 'text-[#AAB6C5]',
    border: 'border-[#24354F]',
  },
};

export const StreamingSetupPage: React.FC = () => {
  const {
    scenes,
    programSceneId,
    cameraActive,
    micMuted,
    facebookStream,
    youtubeStream,
    streamQuality,
    updateFacebookStream,
    updateYoutubeStream,
    updateStreamQuality,
    setActivePage,
  } = useStudio();

  const {
    engineMode,
    engineLabel,
    engineStatus,
    validatePlatformDestination,
    startEngineBroadcast,
    stopEngineBroadcast,
    saveDestinationSettings,
    lastSavedAt,
    updateEngineBitrate,
    streamLogs,
    clearStreamLogs,
    isProgramRecording,
    programRecordingDurationSec,
    programRecordingQualityId,
    setProgramRecordingQualityId,
    programRecordingError,
    latestProgramRecording,
    startProgramRecording,
    stopProgramRecording,
    audioLevel,
    isOnAir,
    isBusy,
    actionError,
    actionNotice,
    compositorFps,
    getCompositorCanvas,
    setPreviewActive,
    // Optional Relay controls (preserved cleanly)
    relayApiUrl,
    setRelayApiUrl,
    whipUrl,
    setWhipUrl,
    apiToken,
    setApiToken,
    encodingPreset,
    setEncodingPreset,
    health,
    healthError,
    checkingHealth,
    checkServerHealth,
    startStream,
    stopStream,
    whipState,
  } = useLiveStreaming();

  const [tab, setTab] = useState<StreamingTab>('studio');
  const [fbEditing, setFbEditing] = useState(true);
  const [ytEditing, setYtEditing] = useState(true);
  const [showFbKey, setShowFbKey] = useState(false);
  const [showYtKey, setShowYtKey] = useState(false);
  const [showApiToken, setShowApiToken] = useState(false);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const recordingSupported = isRecordingSupported();
  const supportedMimes = useMemo(() => getSupportedRecordingMimeTypes(), []);

  // Activate ProgramCompositor while on this page and mirror its exact output pixels
  useEffect(() => {
    setPreviewActive(true);
    let rafId = 0;

    const mirror = () => {
      const src = getCompositorCanvas();
      const dst = previewCanvasRef.current;
      if (src && dst) {
        if (dst.width !== src.width || dst.height !== src.height) {
          dst.width = src.width;
          dst.height = src.height;
        }
        const ctx = dst.getContext('2d');
        if (ctx) {
          ctx.drawImage(src, 0, 0, dst.width, dst.height);
        }
      }
      rafId = window.requestAnimationFrame(mirror);
    };

    rafId = window.requestAnimationFrame(mirror);
    return () => {
      window.cancelAnimationFrame(rafId);
      setPreviewActive(false);
    };
  }, [getCompositorCanvas, setPreviewActive]);

  const activeProgramScene = useMemo(
    () => scenes.find((s) => s.id === programSceneId) || scenes[0],
    [scenes, programSceneId]
  );

  const fbRuntime = engineStatus.destinations.facebook;
  const ytRuntime = engineStatus.destinations.youtube;
  const fbMeta = DEST_STATE_META[fbRuntime.state];
  const ytMeta = DEST_STATE_META[ytRuntime.state];

  const handleSaveFb = () => {
    saveDestinationSettings();
    setFbEditing(false);
  };

  const handleSaveYt = () => {
    saveDestinationSettings();
    setYtEditing(false);
  };

  const handleDownloadLatest = () => {
    if (!latestProgramRecording?.blob) return;
    const ext = getExtensionFromMime(latestProgramRecording.mimeType);
    triggerBlobDownload(latestProgramRecording.blob, `${latestProgramRecording.title}.${ext}`);
  };

  const caps = engineStatus.capabilities;

  return (
    <div className="space-y-5">
      {/* Header + Honest ON AIR / Engine Mode Badge */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
            <Radio className={`w-5 h-5 ${isOnAir ? 'text-[#E31B23]' : 'text-[#D4AF37]'}`} />
            <span>স্ট্রিমিং কন্ট্রোল রুম</span>
          </h2>
          <p className="text-sm text-[#AAB6C5] mt-0.5">
            রিয়েল-টাইম PROGRAM আউটপুট, Facebook ও YouTube সেটিংস, লোকাল রেকর্ডিং এবং Android APK ইঞ্জিন আর্কিটেকচার।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-lg border border-[#24354F] bg-[#111C2E] px-3 py-1.5 text-xs text-[#AAB6C5] flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>
              {engineMode === 'android-native' ? 'Android Native RTMP' : 'Web Engine (Phase 1)'}
            </span>
          </div>
          <div
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-1.5 text-xs font-bold tracking-wide ${
              isOnAir
                ? 'bg-[#E31B23] border-[#E31B23] text-white'
                : 'bg-[#111C2E] border-[#24354F] text-[#AAB6C5]'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isOnAir ? 'bg-white animate-pulse' : 'bg-[#AAB6C5]/40'
              }`}
            />
            <span>{isOnAir ? 'ON AIR' : 'OFF AIR'}</span>
          </div>
        </div>
      </div>

      {/* Top Broadcast Row: Program Output Live Canvas + Master Controls & Recording */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-xl border border-[#24354F] bg-[#111C2E] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#24354F] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-white min-w-0">
              <span className="w-2 h-2 rounded-full bg-[#E31B23] shrink-0" />
              <span className="truncate">
                PROGRAM আউটপুট — {activeProgramScene?.labelBn || 'Main Studio'}
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono text-[#AAB6C5] shrink-0">
              <span>{streamQuality.resolution}</span>
              <span className="tabular-nums">{compositorFps || streamQuality.fps} FPS</span>
            </div>
          </div>

          <div className="relative aspect-video bg-[#070B14]">
            <canvas
              ref={previewCanvasRef}
              className="w-full h-full object-contain block"
              aria-label="প্রোগ্রাম আউটপুট প্রিভিউ"
            />
            {isProgramRecording && (
              <div className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded bg-[#E31B23] px-2.5 py-1 text-[11px] font-bold text-white font-mono tabular-nums shadow">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                <span>REC {formatDuration(programRecordingDurationSec)}</span>
              </div>
            )}
          </div>

          {/* Master Audio Output Meter Bar */}
          <div className="px-4 py-2.5 bg-[#0B1120]/70 border-t border-[#24354F] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-[200px] flex-1">
              {micMuted ? (
                <VolumeX className="w-4 h-4 text-[#E31B23] shrink-0" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#19C37D] shrink-0" />
              )}
              <div className="flex-1 h-2 rounded-full bg-[#1A2940] overflow-hidden">
                <div
                  className="h-full transition-all duration-100 rounded-full"
                  style={{
                    width: `${micMuted ? 0 : audioLevel}%`,
                    backgroundColor:
                      audioLevel > 85 ? '#E31B23' : audioLevel > 60 ? '#D4AF37' : '#19C37D',
                  }}
                />
              </div>
              <span className="text-[11px] font-mono text-[#AAB6C5] w-10 text-right tabular-nums">
                {micMuted ? 'MUTE' : `${audioLevel}%`}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setActivePage('studio')}
              className="text-xs text-[#D4AF37] hover:underline font-medium cursor-pointer shrink-0"
            >
              লাইভ স্টুডিওতে সিন পরিবর্তন →
            </button>
          </div>
        </div>

        {/* Stream & Program Recording Control Card */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="rounded-xl border border-[#24354F] bg-[#111C2E] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#D4AF37]" />
                <span>ব্রডকাস্ট কন্ট্রোল</span>
              </div>
              <span className="text-xs text-[#AAB6C5]">
                {cameraActive ? 'ক্যামেরা সক্রিয়' : 'ক্যামেরা বন্ধ'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void startEngineBroadcast()}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#E31B23] hover:bg-[#c8161d] disabled:opacity-60 px-4 py-2.5 text-sm font-bold text-white cursor-pointer transition-colors"
              >
                {isBusy ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4 fill-white" />
                )}
                <span>START STREAM</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void stopEngineBroadcast()}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#24354F] bg-[#1A2940] hover:border-[#E31B23] disabled:opacity-50 px-4 py-2.5 text-sm font-bold text-white cursor-pointer transition-colors"
              >
                <Square className="w-4 h-4 fill-current" />
                <span>STOP STREAM</span>
              </button>
            </div>

            <div className="rounded-lg border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 py-2 text-[11px] leading-relaxed text-[#f6e3a1]">
              ওয়েব ব্রাউজার সরাসরি TCP/TLS সকেট দিয়ে Facebook বা YouTube RTMPS সার্ভারে স্ট্রিম পাঠাতে পারে না। তাই কোনো ভুয়া LIVE স্ট্যাটাস দেখানো হয় না। Phase 2 Android APK-এ একই ইন্টারফেস দিয়ে সরাসরি RTMPS লাইভ চলবে।
            </div>
          </div>

          {/* Real Browser Local Program Output Recording */}
          <div className="rounded-xl border border-[#24354F] bg-[#111C2E] p-4 space-y-3 flex-1">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-semibold text-white flex items-center gap-2">
                <Disc
                  className={`w-4 h-4 ${
                    isProgramRecording ? 'text-[#E31B23] animate-pulse' : 'text-[#19C37D]'
                  }`}
                />
                <span>লোকাল প্রোগ্রাম রেকর্ডিং</span>
              </div>
              <span className="text-xs font-mono tabular-nums text-[#AAB6C5]">
                {isProgramRecording ? formatDuration(programRecordingDurationSec) : 'প্রস্তুত'}
              </span>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#AAB6C5]">রেকর্ডিং কোয়ালিটি (MediaRecorder)</label>
              <select
                value={programRecordingQualityId}
                disabled={isProgramRecording}
                onChange={(e) =>
                  setProgramRecordingQualityId(e.target.value as 'high' | 'standard' | 'compact')
                }
                className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2 text-xs font-mono text-white disabled:opacity-50"
              >
                {RECORDING_QUALITY_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.labelBn}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!recordingSupported}
                onClick={isProgramRecording ? stopProgramRecording : () => void startProgramRecording()}
                className={`min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold cursor-pointer transition-colors disabled:opacity-50 ${
                  isProgramRecording
                    ? 'bg-[#E31B23] text-white hover:bg-[#c8161d]'
                    : 'bg-[#19C37D] text-[#0B1120] hover:bg-[#22d38a]'
                }`}
              >
                {isProgramRecording ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>রেকর্ডিং বন্ধ করুন</span>
                  </>
                ) : (
                  <>
                    <Disc className="w-4 h-4" />
                    <span>প্রোগ্রাম রেকর্ড করুন</span>
                  </>
                )}
              </button>

              {latestProgramRecording?.blob && (
                <button
                  type="button"
                  onClick={handleDownloadLatest}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#24354F] bg-[#1A2940] hover:border-[#D4AF37] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#D4AF37]" />
                  <span>ডাউনলোড</span>
                </button>
              )}
            </div>

            {latestProgramRecording && (
              <div className="text-[11px] text-[#AAB6C5] font-mono tabular-nums">
                সর্বশেষ: {latestProgramRecording.title} · {formatDuration(latestProgramRecording.durationSec)} ·{' '}
                {formatBytes(latestProgramRecording.size)}
              </div>
            )}

            {programRecordingError && (
              <div className="text-xs text-[#ffb3b6] bg-[#E31B23]/10 border border-[#E31B23]/40 rounded-lg px-3 py-2">
                {programRecordingError}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Feedback Messages */}
      {actionError && (
        <div className="rounded-xl border border-[#E31B23]/50 bg-[#E31B23]/10 px-4 py-3 text-xs sm:text-sm text-[#ffb3b6] flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#E31B23]" />
          <span>{actionError}</span>
        </div>
      )}
      {actionNotice && (
        <div className="rounded-xl border border-[#19C37D]/40 bg-[#19C37D]/10 px-4 py-3 text-xs sm:text-sm text-[#a6f3d4] flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#19C37D]" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* Workspace Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#24354F] pb-2">
        {(
          [
            { id: 'studio', label: 'গন্তব্য ও কোয়ালিটি', icon: Radio },
            { id: 'android', label: 'ব্রাউজার রিপোর্ট ও APK প্রস্তুতি', icon: Smartphone },
            { id: 'relay', label: 'ঐচ্ছিক WHIP/Relay', icon: Server },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[42px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-medium cursor-pointer transition-colors ${
                active
                  ? 'bg-[#1A2940] text-[#D4AF37] border border-[#D4AF37]/40'
                  : 'text-[#AAB6C5] hover:text-white border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Destinations (Facebook + YouTube), Quality Settings, & Secret-Redacted Logs */}
      {tab === 'studio' && (
        <div className="space-y-5">
          {/* Independent Facebook & YouTube Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Facebook Live */}
            <div className={`rounded-xl border ${fbMeta.border} bg-[#111C2E] p-5 space-y-4`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-white">Facebook Live</h3>
                  <div className={`text-xs mt-0.5 flex items-center gap-1.5 font-medium ${fbMeta.text}`}>
                    <span className={`w-2 h-2 rounded-full ${fbMeta.dot}`} />
                    <span>{fbMeta.label}</span>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-[#AAB6C5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={facebookStream.enabled}
                    onChange={(e) => updateFacebookStream({ enabled: e.target.checked })}
                    className="accent-[#D4AF37] w-4 h-4"
                  />
                  <span>সক্রিয়</span>
                </label>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-[#AAB6C5]">RTMPS Server URL</label>
                  {fbEditing &&
                    facebookStream.rtmpsUrl.trim() !== OFFICIAL_DEFAULT_RTMPS_URLS.facebook && (
                      <button
                        type="button"
                        onClick={() =>
                          updateFacebookStream({ rtmpsUrl: OFFICIAL_DEFAULT_RTMPS_URLS.facebook })
                        }
                        className="text-[11px] font-medium text-[#D4AF37] hover:underline cursor-pointer"
                      >
                        ডিফল্ট RTMPS বসান
                      </button>
                    )}
                </div>
                <input
                  type="text"
                  disabled={!fbEditing}
                  value={facebookStream.rtmpsUrl}
                  onChange={(e) => updateFacebookStream({ rtmpsUrl: e.target.value })}
                  placeholder={OFFICIAL_DEFAULT_RTMPS_URLS.facebook}
                  className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2.5 text-xs sm:text-sm font-mono text-white disabled:opacity-60 focus:border-[#D4AF37] focus:outline-none"
                />
                {facebookStream.rtmpsUrl.trim().toLowerCase().startsWith('rtmp://') && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-2.5 py-1.5 text-[11px] text-[#f6e3a1]">
                    <span>rtmp:// নিরাপদ নয়—rtmps:// ব্যবহার করুন।</span>
                    <button
                      type="button"
                      onClick={() => {
                        const upgraded = upgradeKnownRtmpUrl('facebook', facebookStream.rtmpsUrl);
                        updateFacebookStream({
                          rtmpsUrl: upgraded.upgraded
                            ? upgraded.url
                            : OFFICIAL_DEFAULT_RTMPS_URLS.facebook,
                        });
                        setFbEditing(true);
                      }}
                      className="font-semibold text-white underline cursor-pointer"
                    >
                      rtmps:// ঠিক করুন
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#AAB6C5] flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-[#D4AF37]" />
                  <span>Stream Key (শুধুমাত্র এই সেশনের মেমোরিতে)</span>
                </label>
                <div className="relative">
                  <input
                    type={showFbKey ? 'text' : 'password'}
                    disabled={!fbEditing}
                    value={facebookStream.streamKey}
                    onChange={(e) => updateFacebookStream({ streamKey: e.target.value })}
                    placeholder="FB-•••••••• (URL নয়)"
                    autoComplete="off"
                    className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] pl-3 pr-11 py-2.5 text-xs sm:text-sm font-mono text-white placeholder-[#AAB6C5]/40 disabled:opacity-60 focus:border-[#D4AF37] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowFbKey((p) => !p)}
                    aria-label="Facebook Stream Key দেখান বা লুকান"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#AAB6C5] hover:text-white cursor-pointer"
                  >
                    {showFbKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {looksLikeUrlInStreamKey(facebookStream.streamKey) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E31B23]/40 bg-[#E31B23]/10 px-2.5 py-2 text-[11px] text-[#ffb8bc] leading-relaxed">
                    <span>এখানে Server URL পেস্ট করা হয়েছে! শুধু Facebook Stream Key দিন।</span>
                    <button
                      type="button"
                      onClick={() => {
                        updateFacebookStream({ streamKey: '' });
                        setFbEditing(true);
                      }}
                      className="font-semibold text-white underline cursor-pointer shrink-0"
                    >
                      খালি করুন
                    </button>
                  </div>
                )}
              </div>

              {fbRuntime.lastError && (
                <div
                  className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs leading-relaxed ${
                    fbRuntime.state === 'unsupported-in-browser'
                      ? 'border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#f6e3a1]'
                      : 'border-[#E31B23]/40 bg-[#E31B23]/10 text-[#ffb8bc]'
                  }`}
                >
                  {fbRuntime.state === 'unsupported-in-browser' ? (
                    <CheckCircle2 className="w-4 h-4 text-[#19C37D] shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-[#E31B23] shrink-0 mt-0.5" />
                  )}
                  <span>{fbRuntime.lastError}</span>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                {fbEditing ? (
                  <button
                    type="button"
                    onClick={handleSaveFb}
                    className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#e3c04f] px-3.5 py-2 text-xs font-bold text-[#0B1120] cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>সেটিংস সংরক্ষণ</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setFbEditing(true)}
                    className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border border-[#24354F] bg-[#1A2940] hover:border-[#D4AF37] px-3.5 py-2 text-xs font-medium text-white cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>সম্পাদনা</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void validatePlatformDestination('facebook')}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border border-[#24354F] bg-[#1A2940] hover:border-[#19C37D] px-3.5 py-2 text-xs font-medium text-white cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#19C37D]" />
                  <span>সংযোগ যাচাই</span>
                </button>
              </div>
            </div>

            {/* YouTube Live */}
            <div className={`rounded-xl border ${ytMeta.border} bg-[#111C2E] p-5 space-y-4`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-white">YouTube Live</h3>
                  <div className={`text-xs mt-0.5 flex items-center gap-1.5 font-medium ${ytMeta.text}`}>
                    <span className={`w-2 h-2 rounded-full ${ytMeta.dot}`} />
                    <span>{ytMeta.label}</span>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-[#AAB6C5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={youtubeStream.enabled}
                    onChange={(e) => updateYoutubeStream({ enabled: e.target.checked })}
                    className="accent-[#D4AF37] w-4 h-4"
                  />
                  <span>সক্রিয়</span>
                </label>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-[#AAB6C5]">RTMPS Server URL</label>
                  {ytEditing &&
                    youtubeStream.rtmpsUrl.trim() !== OFFICIAL_DEFAULT_RTMPS_URLS.youtube && (
                      <button
                        type="button"
                        onClick={() =>
                          updateYoutubeStream({ rtmpsUrl: OFFICIAL_DEFAULT_RTMPS_URLS.youtube })
                        }
                        className="text-[11px] font-medium text-[#D4AF37] hover:underline cursor-pointer"
                      >
                        ডিফল্ট RTMPS বসান
                      </button>
                    )}
                </div>
                <input
                  type="text"
                  disabled={!ytEditing}
                  value={youtubeStream.rtmpsUrl}
                  onChange={(e) => updateYoutubeStream({ rtmpsUrl: e.target.value })}
                  placeholder={OFFICIAL_DEFAULT_RTMPS_URLS.youtube}
                  className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2.5 text-xs sm:text-sm font-mono text-white disabled:opacity-60 focus:border-[#D4AF37] focus:outline-none"
                />
                {youtubeStream.rtmpsUrl.trim().toLowerCase().startsWith('rtmp://') && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-2.5 py-1.5 text-[11px] text-[#f6e3a1]">
                    <span>rtmp:// নিরাপদ নয়—rtmps:// ব্যবহার করুন।</span>
                    <button
                      type="button"
                      onClick={() => {
                        const upgraded = upgradeKnownRtmpUrl('youtube', youtubeStream.rtmpsUrl);
                        updateYoutubeStream({
                          rtmpsUrl: upgraded.upgraded
                            ? upgraded.url
                            : OFFICIAL_DEFAULT_RTMPS_URLS.youtube,
                        });
                        setYtEditing(true);
                      }}
                      className="font-semibold text-white underline cursor-pointer"
                    >
                      rtmps:// ঠিক করুন
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#AAB6C5] flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-[#D4AF37]" />
                  <span>Stream Key (শুধুমাত্র এই সেশনের মেমোরিতে)</span>
                </label>
                <div className="relative">
                  <input
                    type={showYtKey ? 'text' : 'password'}
                    disabled={!ytEditing}
                    value={youtubeStream.streamKey}
                    onChange={(e) => updateYoutubeStream({ streamKey: e.target.value })}
                    placeholder="xxxx-xxxx-xxxx-xxxx (URL নয়)"
                    autoComplete="off"
                    className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] pl-3 pr-11 py-2.5 text-xs sm:text-sm font-mono text-white placeholder-[#AAB6C5]/40 disabled:opacity-60 focus:border-[#D4AF37] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowYtKey((p) => !p)}
                    aria-label="YouTube Stream Key দেখান বা লুকান"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#AAB6C5] hover:text-white cursor-pointer"
                  >
                    {showYtKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {looksLikeUrlInStreamKey(youtubeStream.streamKey) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E31B23]/40 bg-[#E31B23]/10 px-2.5 py-2 text-[11px] text-[#ffb8bc] leading-relaxed">
                    <span>
                      এখানে Backup/Server URL পেস্ট করা হয়েছে! YouTube Studio থেকে শুধু আসল Stream Key কপি করে দিন।
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        updateYoutubeStream({ streamKey: '' });
                        setYtEditing(true);
                      }}
                      className="font-semibold text-white underline cursor-pointer shrink-0"
                    >
                      খালি করুন
                    </button>
                  </div>
                )}
              </div>

              {ytRuntime.lastError && (
                <div
                  className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs leading-relaxed ${
                    ytRuntime.state === 'unsupported-in-browser'
                      ? 'border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#f6e3a1]'
                      : 'border-[#E31B23]/40 bg-[#E31B23]/10 text-[#ffb8bc]'
                  }`}
                >
                  {ytRuntime.state === 'unsupported-in-browser' ? (
                    <CheckCircle2 className="w-4 h-4 text-[#19C37D] shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-[#E31B23] shrink-0 mt-0.5" />
                  )}
                  <span>{ytRuntime.lastError}</span>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                {ytEditing ? (
                  <button
                    type="button"
                    onClick={handleSaveYt}
                    className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#e3c04f] px-3.5 py-2 text-xs font-bold text-[#0B1120] cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>সেটিংস সংরক্ষণ</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setYtEditing(true)}
                    className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border border-[#24354F] bg-[#1A2940] hover:border-[#D4AF37] px-3.5 py-2 text-xs font-medium text-white cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>সম্পাদনা</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void validatePlatformDestination('youtube')}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border border-[#24354F] bg-[#1A2940] hover:border-[#19C37D] px-3.5 py-2 text-xs font-medium text-white cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#19C37D]" />
                  <span>সংযোগ যাচাই</span>
                </button>
              </div>
            </div>
          </div>

          {/* Quality Controls */}
          <div className="rounded-xl border border-[#24354F] bg-[#111C2E] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-white">ভিডিও ও অডিও কোয়ালিটি সেটিংস</h3>
              {lastSavedAt && (
                <span className="text-xs text-[#AAB6C5]">
                  সর্বশেষ সংরক্ষিত: {formatRelativeTime(lastSavedAt)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs text-[#AAB6C5]">রেজোলিউশন</label>
                <select
                  value={streamQuality.resolution}
                  onChange={(e) =>
                    updateStreamQuality({
                      resolution: e.target.value as '1920x1080' | '1280x720' | '854x480',
                    })
                  }
                  className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2.5 text-sm font-mono text-white"
                >
                  <option value="1920x1080">1920×1080 (Full HD)</option>
                  <option value="1280x720">1280×720 (HD)</option>
                  <option value="854x480">854×480 (SD)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#AAB6C5]">ফ্রেম রেট</label>
                <select
                  value={streamQuality.fps}
                  onChange={(e) =>
                    updateStreamQuality({ fps: Number(e.target.value) as 24 | 30 | 60 })
                  }
                  className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2.5 text-sm font-mono text-white"
                >
                  <option value={24}>24 FPS</option>
                  <option value={30}>30 FPS</option>
                  <option value={60}>60 FPS</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#AAB6C5]">ভিডিও বিটরেট (kbps)</label>
                <input
                  type="number"
                  min={500}
                  max={12000}
                  step={250}
                  value={streamQuality.videoBitrateKbps}
                  onChange={(e) => void updateEngineBitrate(Number(e.target.value) || 3500)}
                  className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3.5 py-2.5 text-sm font-mono text-white tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#AAB6C5]">অডিও বিটরেট (AAC kbps)</label>
                <select
                  value={streamQuality.audioBitrateKbps}
                  onChange={(e) =>
                    void updateEngineBitrate(streamQuality.videoBitrateKbps, Number(e.target.value))
                  }
                  className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2.5 text-sm font-mono text-white"
                >
                  <option value={64}>64 kbps</option>
                  <option value={96}>96 kbps</option>
                  <option value={128}>128 kbps</option>
                  <option value={192}>192 kbps</option>
                </select>
              </div>
            </div>
          </div>

          {/* Secret-Redacted Event Logs */}
          <div className="rounded-xl border border-[#24354F] bg-[#111C2E] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#24354F] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">ইভেন্ট লগ ও ত্রুটি বার্তা (Key সুরক্ষিত)</h3>
              {streamLogs.length > 0 && (
                <button
                  type="button"
                  onClick={clearStreamLogs}
                  className="inline-flex items-center gap-1 text-xs text-[#AAB6C5] hover:text-white cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>মুছুন</span>
                </button>
              )}
            </div>
            {streamLogs.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#AAB6C5]">এখনো কোনো লগ তৈরি হয়নি।</div>
            ) : (
              <div className="divide-y divide-[#24354F] max-h-60 overflow-y-auto">
                {streamLogs.map((log) => (
                  <div key={log.id} className="px-4 py-2.5 flex items-start gap-2.5 text-xs">
                    {log.level === 'error' ? (
                      <XCircle className="w-3.5 h-3.5 text-[#E31B23] shrink-0 mt-0.5" />
                    ) : log.level === 'warn' ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#19C37D] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <span className="text-white leading-relaxed">{log.message}</span>
                    </div>
                    <span className="text-[10px] font-mono text-[#AAB6C5] shrink-0">
                      {new Date(log.timestamp).toLocaleTimeString('en-GB', { hour12: false })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Honest Browser Capability Report & Phase 2 Android APK Architecture */}
      {tab === 'android' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-xl border border-[#24354F] bg-[#111C2E] p-5 space-y-3">
            <h3 className="text-base font-semibold text-white">ব্রাউজার সক্ষমতা যাচাই (লাইভ)</h3>
            <div className="divide-y divide-[#24354F] text-xs">
              {[
                { label: 'HTTPS Secure Context', ok: caps.secureContext },
                { label: 'Program Canvas Capture (captureStream)', ok: caps.canvasCaptureStream },
                { label: 'Web Audio API Master Mixing', ok: caps.webAudioDestination },
                { label: 'Local Video Recording (MediaRecorder)', ok: caps.mediaRecorder },
                { label: 'WebRTC PeerConnection', ok: caps.webRtcPeerConnection },
                { label: 'সরাসরি RTMP/RTMPS Socket (Facebook/YouTube)', ok: caps.directRtmpsSocket },
                { label: 'Android Native Bridge (Phase 2 APK)', ok: caps.nativeAndroidBridge },
              ].map((item) => (
                <div key={item.label} className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-white">{item.label}</span>
                  <span
                    className={`inline-flex items-center gap-1 font-medium shrink-0 ${
                      item.ok ? 'text-[#19C37D]' : 'text-[#D4AF37]'
                    }`}
                  >
                    {item.ok ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>সমর্থিত</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>অসমর্থিত</span>
                      </>
                    )}
                  </span>
                </div>
              ))}
            </div>
            {supportedMimes.length > 0 && (
              <div className="rounded-lg border border-[#24354F] bg-[#0B1120] p-3 text-[11px] font-mono text-[#AAB6C5]">
                সমর্থিত রেকর্ডিং কোডেক: {supportedMimes.join(', ')}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#24354F] bg-[#111C2E] p-5 space-y-3 text-xs sm:text-sm text-[#AAB6C5] leading-relaxed">
            <h3 className="text-base font-semibold text-white">Phase 2 Android APK — নেটিভ ফাইল প্রস্তুত</h3>
            <p className="text-xs text-[#D4AF37] font-mono">{engineLabel}</p>
            <p className="text-xs">
              Android APK-তে প্যাক করার জন্য Capacitor কনফিগারেশন ও নেটিভ Kotlin (RootEncoder RTMPS) ব্রিজ তৈরি করা হয়েছে। <span className="font-mono text-white">window.JagrotoNativeStreamer</span> সক্রিয় হলেই সরাসরি Facebook Live ও YouTube Live চালু হবে:
            </p>
            <div className="rounded-lg border border-[#24354F] bg-[#0B1120] p-3 font-mono text-[11px] text-white space-y-1">
              <div className="flex items-center gap-2 text-[#89efc4]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>/.github/workflows/build-apk.yml (কম্পিউটার ছাড়া ক্লাউড APK)</span>
              </div>
              <div className="flex items-center gap-2 text-[#89efc4]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>/capacitor.config.json</span>
              </div>
              <div className="flex items-center gap-2 text-[#89efc4]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>/android-app/AndroidManifest.xml</span>
              </div>
              <div className="flex items-center gap-2 text-[#89efc4]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>/android-app/build.gradle.kts (RootEncoder)</span>
              </div>
              <div className="flex items-center gap-2 text-[#89efc4]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>/android-app/MainActivity.kt (HTTPS AssetLoader)</span>
              </div>
              <div className="flex items-center gap-2 text-[#89efc4]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>/android-app/JagrotoNativeStreamerPlugin.kt</span>
              </div>
              <div className="flex items-center gap-2 text-[#89efc4]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>/android-app/README.md (মোবাইল APK গাইড)</span>
              </div>
            </div>
            <div className="rounded-lg border border-[#D4AF37]/30 bg-[#D4AF37]/10 p-3 text-xs text-[#f6e3a1]">
              কম্পিউটার না থাকলে Google AI Studio থেকে <strong>GitHub</strong>-এ পুশ করুন—GitHub <span className="font-mono text-white">Actions</span> নিজে থেকেই ফ্রি ক্লাউড সার্ভারে <span className="font-mono text-white">app-debug.apk</span> বানিয়ে দেবে (বিস্তারিত <span className="font-mono text-white">/android-app/README.md</span>-এ)।
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Optional Custom WHIP/Relay (Preserved, zero VPS required for Phase 1) */}
      {tab === 'relay' && (
        <div className="rounded-xl border border-[#24354F] bg-[#111C2E] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-white">ঐচ্ছিক কাস্টম WHIP / MediaMTX রিলে</h3>
              <p className="text-xs text-[#AAB6C5] mt-0.5">
                Phase 1 ওয়েব ব্যবহারের জন্য এটি আবশ্যক নয়। আপনার নিজস্ব MediaMTX/FFmpeg সার্ভার থাকলে এখানে সংযুক্ত করতে পারবেন।
              </p>
            </div>
            <button
              type="button"
              disabled={checkingHealth}
              onClick={() => void checkServerHealth()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#24354F] bg-[#1A2940] hover:border-[#D4AF37] px-3.5 py-2 text-xs text-white cursor-pointer"
            >
              {checkingHealth ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wifi className="w-3.5 h-3.5 text-[#D4AF37]" />
              )}
              <span>সার্ভার যাচাই</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs text-[#AAB6C5]">Relay API Base URL</label>
              <input
                type="url"
                value={relayApiUrl}
                onChange={(e) => setRelayApiUrl(e.target.value)}
                placeholder="https://relay.your-domain.com"
                autoComplete="off"
                className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3.5 py-2.5 text-sm font-mono text-white placeholder-[#AAB6C5]/40"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-[#AAB6C5]">WHIP URL</label>
              <input
                type="url"
                value={whipUrl}
                onChange={(e) => setWhipUrl(e.target.value)}
                placeholder="https://relay.your-domain.com/jagroto/program/whip"
                autoComplete="off"
                className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3.5 py-2.5 text-sm font-mono text-white placeholder-[#AAB6C5]/40"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-[#AAB6C5]">Studio API Token (শুধু মেমোরিতে)</label>
              <div className="relative">
                <input
                  type={showApiToken ? 'text' : 'password'}
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                  placeholder="STUDIO_API_TOKEN"
                  autoComplete="off"
                  className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] pl-3.5 pr-11 py-2.5 text-sm font-mono text-white placeholder-[#AAB6C5]/40"
                />
                <button
                  type="button"
                  onClick={() => setShowApiToken((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#AAB6C5] hover:text-white cursor-pointer"
                >
                  {showApiToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-[#AAB6C5]">FFmpeg Preset</label>
              <select
                value={encodingPreset}
                onChange={(e) => setEncodingPreset(e.target.value as EncodingPreset)}
                className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2.5 text-sm font-mono text-white"
              >
                <option value="ultrafast">ultrafast</option>
                <option value="superfast">superfast</option>
                <option value="veryfast">veryfast</option>
                <option value="faster">faster</option>
                <option value="fast">fast</option>
                <option value="medium">medium</option>
              </select>
            </div>
          </div>

          {health && (
            <div className="text-xs text-[#89efc4]">
              FFmpeg: {health.ffmpegAvailable ? 'উপলব্ধ' : 'অনুপস্থিত'} · MediaMTX:{' '}
              {health.mediaMtxReachable ? 'সংযুক্ত' : 'অপ্রাপ্য'} · WHIP: {whipState}
            </div>
          )}
          {healthError && <div className="text-xs text-[#ffb3b6]">{healthError}</div>}

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void startStream('both')}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0B1120] cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>রিলে স্ট্রিম শুরু করুন</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void stopStream('both')}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-lg border border-[#24354F] bg-[#1A2940] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>রিলে বন্ধ করুন</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
