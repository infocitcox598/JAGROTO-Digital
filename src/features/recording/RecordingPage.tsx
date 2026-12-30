import React, { useMemo, useState } from 'react';
import { Camera, Disc, Download, Layers, Play, Square, Trash2, X } from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { useLiveStreaming } from '../../context/LiveStreamingContext';
import type { RecordingRecord } from '../../types/studio';
import {
  RECORDING_QUALITY_PRESETS,
  getExtensionFromMime,
  getSupportedRecordingMimeTypes,
  isRecordingSupported,
  triggerBlobDownload,
} from '../../services/recording/recordingService';
import { formatBytes, formatDuration, formatRelativeTime } from '../../utils/format';

export const RecordingPage: React.FC = () => {
  const {
    isRecording,
    recordingDurationSec,
    recordingError,
    recordings,
    startRecording,
    stopRecording,
    removeRecording,
    cameraActive,
    startCamera,
    cameraSettings,
  } = useStudio();

  const {
    isProgramRecording,
    programRecordingDurationSec,
    programRecordingQualityId,
    setProgramRecordingQualityId,
    programRecordingError,
    startProgramRecording,
    stopProgramRecording,
  } = useLiveStreaming();

  const [source, setSource] = useState<'program' | 'camera'>('program');
  const [previewRecord, setPreviewRecord] = useState<RecordingRecord | null>(null);
  const supported = isRecordingSupported();
  const supportedMimes = useMemo(() => getSupportedRecordingMimeTypes(), []);

  const activeRec = source === 'program' ? isProgramRecording : isRecording;
  const anyRec = isProgramRecording || isRecording;
  const activeDuration =
    source === 'program' ? programRecordingDurationSec : recordingDurationSec;
  const activeError = source === 'program' ? programRecordingError : recordingError;

  const previewUrl = useMemo(() => {
    if (!previewRecord?.blob) return null;
    return URL.createObjectURL(previewRecord.blob);
  }, [previewRecord]);

  const closePreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewRecord(null);
  };

  const handleDownload = (rec: RecordingRecord) => {
    if (!rec.blob) return;
    const ext = getExtensionFromMime(rec.mimeType);
    triggerBlobDownload(rec.blob, `${rec.title}.${ext}`);
  };

  const handleToggleRecord = () => {
    if (isProgramRecording) {
      stopProgramRecording();
      return;
    }
    if (isRecording) {
      stopRecording();
      return;
    }
    if (source === 'program') {
      void startProgramRecording();
    } else {
      void startRecording();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">লোকাল রেকর্ডিং</h2>
          <p className="text-sm text-[#AAB6C5] mt-0.5">
            সম্পূর্ণ PROGRAM আউটপুট (গ্রাফিক্স, লোয়ার থার্ড, টিকার ও অডিওসহ) অথবা শুধু ক্যামেরা রেকর্ড ও ডাউনলোড করুন।
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {!cameraActive && !anyRec && (
            <button
              type="button"
              onClick={() => void startCamera()}
              className="inline-flex items-center gap-2 rounded-lg border border-[#24354F] bg-[#1A2940] px-4 py-2.5 text-sm font-medium text-white hover:border-[#D4AF37] cursor-pointer min-h-[44px]"
            >
              <Camera className="w-4 h-4 text-[#D4AF37]" />
              <span>ক্যামেরা চালু করুন</span>
            </button>
          )}

          <button
            type="button"
            disabled={!supported || (source === 'camera' && !cameraActive && !anyRec)}
            onClick={handleToggleRecord}
            className={`inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold min-h-[44px] transition-colors ${
              !supported || (source === 'camera' && !cameraActive && !anyRec)
                ? 'bg-[#1A2940] text-[#AAB6C5]/50 border border-[#24354F] cursor-not-allowed'
                : anyRec
                  ? 'bg-[#E31B23] text-white hover:bg-[#c8161d] cursor-pointer'
                  : 'bg-[#D4AF37] text-[#0B1120] hover:bg-[#E2BF4E] cursor-pointer'
            }`}
          >
            {anyRec ? (
              <>
                <Square className="w-4 h-4 fill-current" />
                <span>রেকর্ডিং বন্ধ করুন</span>
              </>
            ) : (
              <>
                <Disc className="w-4 h-4" />
                <span>রেকর্ডিং শুরু করুন</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Source & Quality Selection */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[#24354F] bg-[#111C2E] p-4 space-y-2.5">
          <div className="text-xs font-medium text-[#AAB6C5]">রেকর্ডিং সোর্স</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={anyRec}
              onClick={() => setSource('program')}
              className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                source === 'program'
                  ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]'
                  : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>প্রোগ্রাম আউটপুট</span>
            </button>
            <button
              type="button"
              disabled={anyRec}
              onClick={() => setSource('camera')}
              className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                source === 'camera'
                  ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]'
                  : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
              }`}
            >
              <Camera className="w-4 h-4" />
              <span>শুধু ক্যামেরা ফিড</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-[#24354F] bg-[#111C2E] p-4 space-y-2.5">
          <label className="text-xs font-medium text-[#AAB6C5] block">সমর্থিত কোয়ালিটি ও কোডেক</label>
          <select
            value={programRecordingQualityId}
            disabled={anyRec || source === 'camera'}
            onChange={(e) =>
              setProgramRecordingQualityId(e.target.value as 'high' | 'standard' | 'compact')
            }
            className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2.5 text-sm font-mono text-white disabled:opacity-50"
          >
            {RECORDING_QUALITY_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.labelBn}
              </option>
            ))}
          </select>
          <div className="text-[11px] font-mono text-[#AAB6C5] truncate">
            {supportedMimes[0] ? `কোডেক: ${supportedMimes[0]}` : 'MediaRecorder ডিফল্ট কোডেক'}
          </div>
        </div>
      </div>

      {!supported && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
          এই ব্রাউজারে MediaRecorder API সমর্থিত নয়। অনুগ্রহ করে সর্বশেষ Android Chrome বা ডেস্কটপ Chrome ব্যবহার করুন।
        </div>
      )}

      {activeError && (
        <div className="rounded-xl border border-[#E31B23]/50 bg-[#E31B23]/10 p-4 text-sm text-[#ffb3b6]">
          {activeError}
        </div>
      )}

      {/* Active Recording Meter Panel */}
      <div className="rounded-xl border border-[#24354F] bg-[#111C2E] p-6 flex flex-wrap items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div
            className={`w-12 h-12 rounded-full flex items-center justify-center border ${
              anyRec ? 'border-[#E31B23] bg-[#E31B23]/15' : 'border-[#24354F] bg-[#1A2940]'
            }`}
          >
            <Disc className={`w-6 h-6 ${anyRec ? 'text-[#E31B23]' : 'text-[#AAB6C5]'}`} />
          </div>
          <div>
            <div className="text-xs text-[#AAB6C5]">
              {activeRec
                ? source === 'program'
                  ? 'প্রোগ্রাম আউটপুট রেকর্ডিং চলমান'
                  : 'ক্যামেরা রেকর্ডিং চলমান'
                : anyRec
                  ? 'অন্য সোর্সে রেকর্ডিং চলমান'
                  : source === 'program'
                    ? 'প্রোগ্রাম রেকর্ডিংয়ের জন্য প্রস্তুত'
                    : cameraActive
                      ? 'ক্যামেরা রেকর্ডিংয়ের জন্য প্রস্তুত'
                      : 'ক্যামেরা চালু নয়'}
            </div>
            <div className="text-3xl font-bold font-mono tabular-nums text-white mt-0.5">
              {formatDuration(
                isProgramRecording
                  ? programRecordingDurationSec
                  : isRecording
                    ? recordingDurationSec
                    : activeDuration
              )}
            </div>
          </div>
        </div>

        <div className="text-xs text-[#AAB6C5] font-mono tabular-nums flex flex-wrap items-center gap-3">
          <span>রেজোলিউশন: {cameraSettings.resolution}</span>
          <span aria-hidden="true">·</span>
          <span>FPS: {cameraSettings.fps}</span>
          <span aria-hidden="true">·</span>
          <span>মোট রেকর্ড: {recordings.length}</span>
        </div>
      </div>

      {/* Recording History */}
      <div className="rounded-xl border border-[#24354F] bg-[#111C2E] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#24354F] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">রেকর্ডিং তালিকা</h3>
          <span className="text-xs text-[#AAB6C5]">IndexedDB লোকাল আর্কাইভ</span>
        </div>

        {recordings.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Disc className="w-9 h-9 text-[#AAB6C5]/40 mx-auto" />
            <div className="text-sm text-[#AAB6C5]">এখনও কোনো রেকর্ডিং তৈরি হয়নি।</div>
          </div>
        ) : (
          <div className="divide-y divide-[#24354F]">
            {recordings.map((rec) => (
              <div
                key={rec.id}
                className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-[#1A2940]/40 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">{rec.title}</div>
                  <div className="text-xs text-[#AAB6C5] font-mono tabular-nums mt-0.5">
                    {formatDuration(rec.durationSec)} · {formatBytes(rec.size)} · {rec.resolution} ·{' '}
                    <span className="font-sans">{formatRelativeTime(rec.createdAt)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!rec.blob}
                    onClick={() => setPreviewRecord(rec)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#24354F] bg-[#1A2940] px-3 py-2 text-xs font-medium text-white hover:border-[#D4AF37] disabled:opacity-40 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>প্লেব্যাক</span>
                  </button>
                  <button
                    type="button"
                    disabled={!rec.blob}
                    onClick={() => handleDownload(rec)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#24354F] bg-[#1A2940] px-3 py-2 text-xs font-medium text-white hover:border-[#19C37D] disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#19C37D]" />
                    <span>ডাউনলোড</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeRecording(rec.id)}
                    aria-label="রেকর্ডিং মুছুন"
                    className="p-2 rounded-lg text-[#AAB6C5] hover:text-[#E31B23] hover:bg-[#E31B23]/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Video Playback Modal */}
      {previewRecord && previewUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-3xl rounded-xl border border-[#24354F] bg-[#111C2E] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#24354F] flex items-center justify-between">
              <span className="text-sm font-semibold text-white truncate">{previewRecord.title}</span>
              <button
                type="button"
                onClick={closePreview}
                aria-label="বন্ধ করুন"
                className="p-1.5 text-[#AAB6C5] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-[#070B14] aspect-video">
              <video src={previewUrl} controls autoPlay className="h-full w-full object-contain" />
            </div>
            <div className="px-4 py-3 border-t border-[#24354F] flex items-center justify-between">
              <span className="text-xs font-mono tabular-nums text-[#AAB6C5]">
                {formatDuration(previewRecord.durationSec)} · {formatBytes(previewRecord.size)}
              </span>
              <button
                type="button"
                onClick={() => handleDownload(previewRecord)}
                className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#0B1120] hover:bg-[#E2BF4E] cursor-pointer"
              >
                ফাইল ডাউনলোড করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
