import React, { useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Camera,
  Copy,
  Disc,
  Edit3,
  Maximize2,
  Mic,
  MicOff,
  Plus,
  Radio,
  RotateCcw,
  Save,
  Scissors,
  Square,
  Trash2,
  Wifi,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { SceneMonitor } from '../../components/SceneMonitor';
import { SceneComposerPanel } from './SceneComposerPanel';
import { useAudioMeter } from '../../hooks/useAudioMeter';
import { formatDuration } from '../../utils/format';
import { STUDIO_IMAGES } from '../../utils/assets';
import type { TransitionType } from '../../types/studio';

export const LiveStudioPage: React.FC = () => {
  const {
    scenes,
    previewSceneId,
    programSceneId,
    outgoingSceneId,
    setPreviewSceneId,
    takeToProgram,
    cutToProgram,
    activeTransition,
    setActiveTransition,
    transitionDurationSec,
    setTransitionDurationSec,
    isTransitioning,
    addCustomScene,
    saveSceneConfig,
    saveSceneAsNew,
    duplicateScene,
    renameScene,
    deleteScene,
    restoreDefaultScenes,
    graphics,
    mediaStream,
    cameraStreams,
    cameraActive,
    cameraSettings,
    startCamera,
    micMuted,
    toggleMicMute,
    isRecording,
    recordingDurationSec,
    recordingError,
    startRecording,
    stopRecording,
    setActivePage,
    streamQuality,
  } = useStudio();

  const programContainerRef = useRef<HTMLDivElement | null>(null);
  const micLevel = useAudioMeter(mediaStream, cameraActive && !micMuted);

  const [newSceneName, setNewSceneName] = useState('');
  const [showAddScene, setShowAddScene] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [streamNotice, setStreamNotice] = useState<string | null>(null);

  const previewScene = scenes.find((s) => s.id === previewSceneId) || scenes[0];
  const programScene = scenes.find((s) => s.id === programSceneId) || scenes[0];
  const outgoingScene = outgoingSceneId ? scenes.find((s) => s.id === outgoingSceneId) || null : null;

  const showToast = (msg: string) => {
    setSaveToast(msg);
    window.setTimeout(() => setSaveToast(null), 2200);
  };

  const handleFullscreen = () => {
    const el = programContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
  };

  const handleCreateScene = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSceneName.trim();
    if (!trimmed) return;
    addCustomScene(trimmed, trimmed, STUDIO_IMAGES.interview);
    setNewSceneName('');
    setShowAddScene(false);
    showToast('নতুন সিন তৈরি হয়েছে');
  };

  const handleRenameSubmit = (id: string) => {
    if (renameText.trim()) {
      renameScene(id, renameText);
      showToast('সিনের নাম পরিবর্তিত হয়েছে');
    }
    setRenamingId(null);
    setRenameText('');
  };

  const transitions: { id: TransitionType; label: string }[] = [
    { id: 'cut', label: 'Cut' },
    { id: 'fade', label: 'Fade' },
    { id: 'dissolve', label: 'Cross Dissolve' },
    { id: 'slide-left', label: 'Slide Left' },
    { id: 'slide-right', label: 'Slide Right' },
  ];

  return (
    <div className="space-y-5">
      {/* Control Room Status Header */}
      <div className="rounded-xl border border-[#24354F] bg-[#111C2E] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${isRecording ? 'bg-[#E31B23]' : 'bg-[#334A6E]'}`} />
            <span className="font-semibold text-white">
              {isRecording ? 'রেকর্ডিং চলছে' : 'অফলাইন · স্ট্যান্ডবাই'}
            </span>
          </div>
          <span aria-hidden="true" className="text-[#334A6E]">·</span>
          <span className="text-[#D4AF37] font-medium">অন-এয়ার: {programScene.labelBn}</span>
          <span aria-hidden="true" className="text-[#334A6E]">·</span>
          <span className="font-mono tabular-nums text-[#AAB6C5]">
            {formatDuration(isRecording ? recordingDurationSec : 0)} · {cameraSettings.fps} FPS · {cameraSettings.resolution} · {streamQuality.videoBitrateKbps} kbps
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#AAB6C5]">
          <Wifi className="w-3.5 h-3.5" />
          <span>Facebook/YouTube: Not Connected</span>
        </div>
      </div>

      {/* Dual Broadcast Monitors: PREVIEW & PROGRAM */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[#D4AF37]/40 bg-[#111C2E] p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#D4AF37]">প্রিভিউ (পরবর্তী সিন) · {previewScene.labelBn}</span>
            <span className="text-[#AAB6C5]">প্রস্তুত</span>
          </div>
          <SceneMonitor
            scene={previewScene}
            graphics={graphics}
            cameraStreams={cameraStreams}
            fallbackStream={mediaStream}
            mirrorCamera={cameraSettings.mirrorPreview}
            label="PREVIEW"
          />
        </div>

        <div className="rounded-xl border border-[#E31B23]/55 bg-[#111C2E] p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-white">
              প্রোগ্রাম (অন-এয়ার আউটপুট) · <span className="text-[#ff8a8f]">{programScene.labelBn}</span>
            </span>
            <button
              type="button"
              onClick={handleFullscreen}
              className="inline-flex items-center gap-1.5 text-xs text-[#AAB6C5] hover:text-white cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>ফুলস্ক্রিন</span>
            </button>
          </div>
          <div ref={programContainerRef}>
            <SceneMonitor
              scene={programScene}
              outgoingScene={outgoingScene}
              transitionType={activeTransition}
              transitionDurationSec={transitionDurationSec}
              isTransitioning={isTransitioning}
              graphics={graphics}
              cameraStreams={cameraStreams}
              fallbackStream={mediaStream}
              mirrorCamera={cameraSettings.mirrorPreview}
              isRecording={isRecording}
              label="PROGRAM"
            />
          </div>
        </div>
      </div>

      {/* Primary Switcher Transition Bar (Large Android Touch Targets) */}
      <div className="rounded-xl border border-[#24354F] bg-[#111C2E] p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* TAKE & CUT Buttons */}
          <div className="grid grid-cols-2 sm:flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => takeToProgram(previewSceneId, activeTransition)}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-6 py-3 text-sm font-bold text-[#0B1120] hover:bg-[#E2BF4E] active:scale-[0.98] transition cursor-pointer min-h-[48px] whitespace-nowrap"
            >
              <ArrowRightLeft className="w-4 h-4" />
              <span>TAKE</span>
            </button>
            <button
              type="button"
              onClick={() => cutToProgram(previewSceneId)}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#E31B23] px-5 py-3 text-sm font-bold text-white hover:bg-[#c9161d] active:scale-[0.98] transition cursor-pointer min-h-[48px] whitespace-nowrap"
            >
              <Scissors className="w-4 h-4" />
              <span>CUT</span>
            </button>
          </div>

          {/* Transition Effects + Duration Slider */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 lg:justify-center">
            <div className="flex overflow-x-auto gap-1 rounded-lg bg-[#0B1120] p-1 border border-[#24354F]">
              {transitions.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTransition(t.id)}
                  className={`px-3 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[38px] ${
                    activeTransition === t.id
                      ? 'bg-[#1A2940] text-[#D4AF37]'
                      : 'text-[#AAB6C5] hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2.5 min-w-[180px]">
              <span className="text-[11px] text-[#AAB6C5] whitespace-nowrap">সময়কাল</span>
              <input
                type="range"
                min={0.2}
                max={3.0}
                step={0.1}
                value={transitionDurationSec}
                onChange={(e) => setTransitionDurationSec(Number(e.target.value))}
                className="studio-slider flex-1"
              />
              <span className="text-xs font-mono tabular-nums text-[#D4AF37] w-9 text-right">
                {transitionDurationSec.toFixed(1)}s
              </span>
            </div>
          </div>

          {/* Studio Utilities */}
          <div className="flex flex-wrap items-center gap-2">
            {!cameraActive && (
              <button
                type="button"
                onClick={() => void startCamera()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#24354F] bg-[#1A2940] px-3.5 py-2.5 text-xs font-medium text-white hover:border-[#D4AF37] cursor-pointer min-h-[44px]"
              >
                <Camera className="w-4 h-4 text-[#D4AF37]" />
                <span>ক্যামেরা</span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleMicMute}
              disabled={!cameraActive}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2.5 text-xs font-medium min-h-[44px] ${
                !cameraActive
                  ? 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]/40 cursor-not-allowed'
                  : micMuted
                    ? 'border-[#E31B23]/60 bg-[#E31B23]/15 text-[#ff8a8f] cursor-pointer'
                    : 'border-[#24354F] bg-[#1A2940] text-white cursor-pointer'
              }`}
            >
              {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#19C37D]" />}
              <span>{micMuted ? 'আনমিউট' : 'মিউট'}</span>
            </button>
            <button
              type="button"
              onClick={isRecording ? stopRecording : () => void startRecording()}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2.5 text-xs font-semibold cursor-pointer min-h-[44px] ${
                isRecording
                  ? 'bg-[#E31B23] text-white'
                  : 'border border-[#E31B23]/60 bg-[#1A2940] text-white hover:bg-[#E31B23]/20'
              }`}
            >
              {isRecording ? <Square className="w-3.5 h-3.5 fill-current" /> : <Disc className="w-4 h-4 text-[#E31B23]" />}
              <span>{isRecording ? 'রেকর্ডিং বন্ধ' : 'রেকর্ড'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setStreamNotice(
                  'সিন সুইচার শুধুমাত্র স্থানীয় কম্পোজিশন নিয়ন্ত্রণ করে। Facebook বা YouTube লাইভ সম্প্রচারের জন্য স্ট্রিমিং সেটআপে MediaMTX/FFmpeg রিলে সার্ভার যুক্ত করতে হবে।'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/50 bg-[#1A2940] px-3.5 py-2.5 text-xs font-semibold text-[#D4AF37] cursor-pointer min-h-[44px]"
            >
              <Radio className="w-4 h-4" />
              <span>লাইভ স্ট্রিম</span>
            </button>
          </div>
        </div>

        {/* Audio Meter */}
        <div className="flex items-center gap-3 pt-2 border-t border-[#24354F]">
          <span className="text-xs text-[#AAB6C5] whitespace-nowrap">মাইক লেভেল</span>
          <div className="flex-1 h-2 rounded-full bg-[#0B1120] overflow-hidden border border-[#24354F]">
            <div
              className="h-full transition-all duration-100"
              style={{
                width: `${micLevel}%`,
                backgroundColor: micLevel > 80 ? '#E31B23' : micLevel > 55 ? '#D4AF37' : '#19C37D',
              }}
            />
          </div>
          <span className="text-xs font-mono tabular-nums text-[#AAB6C5] w-10 text-right">{micLevel}%</span>
        </div>

        {recordingError && (
          <div className="rounded-lg border border-[#E31B23]/40 bg-[#E31B23]/10 px-3.5 py-2 text-xs text-[#ffb3b6]">
            {recordingError}
          </div>
        )}
        {streamNotice && (
          <div className="rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-2.5 text-xs text-[#f6e3a1] flex flex-wrap items-center justify-between gap-2">
            <span>{streamNotice}</span>
            <button
              type="button"
              onClick={() => setActivePage('streaming')}
              className="text-xs font-semibold text-[#D4AF37] underline cursor-pointer"
            >
              স্ট্রিমিং সেটআপ
            </button>
          </div>
        )}
        {saveToast && (
          <div className="rounded-lg border border-[#19C37D]/40 bg-[#19C37D]/10 px-4 py-2 text-xs text-[#9cefd0]">
            {saveToast}
          </div>
        )}
      </div>

      {/* Scene Management Deck (Horizontal Scroll on Mobile, Grid on Desktop) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white">সিন সুইচার ({scenes.length}টি সিন)</h3>
            <p className="text-xs text-[#AAB6C5]">প্রিভিউতে লোড করতে সিন বেছে নিন, অথবা সরাসরি অন-এয়ারে পাঠান।</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                saveSceneConfig(previewScene.id);
                showToast(`"${previewScene.labelBn}" সংরক্ষিত হয়েছে`);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#24354F] bg-[#1A2940] px-3 py-2 text-xs font-medium text-white hover:border-[#D4AF37] cursor-pointer min-h-[40px]"
            >
              <Save className="w-3.5 h-3.5 text-[#19C37D]" />
              <span>সংরক্ষণ</span>
            </button>
            <button
              type="button"
              onClick={() => {
                saveSceneAsNew(previewScene.id, `${previewScene.labelBn} নতুন`);
                showToast('নতুন সিন হিসেবে সংরক্ষিত হয়েছে');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#24354F] bg-[#1A2940] px-3 py-2 text-xs font-medium text-white hover:border-[#D4AF37] cursor-pointer min-h-[40px]"
            >
              <Copy className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>নতুন হিসেবে সংরক্ষণ</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddScene((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-semibold text-[#0B1120] hover:bg-[#E2BF4E] cursor-pointer min-h-[40px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>নতুন সিন</span>
            </button>
            <button
              type="button"
              onClick={() => {
                restoreDefaultScenes();
                showToast('ডিফল্ট ৯টি সিন পুনরুদ্ধার হয়েছে');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2 text-xs text-[#AAB6C5] hover:text-white cursor-pointer min-h-[40px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ডিফল্ট পুনরুদ্ধার</span>
            </button>
          </div>
        </div>

        {showAddScene && (
          <form onSubmit={handleCreateScene} className="rounded-xl border border-[#24354F] bg-[#111C2E] p-4 flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={newSceneName}
              onChange={(e) => setNewSceneName(e.target.value)}
              placeholder="সিনের নাম লিখুন (যেমন: রাতের বিশেষ আলোচনা)"
              className="flex-1 min-w-[200px] rounded-lg border border-[#24354F] bg-[#0B1120] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#0B1120] cursor-pointer min-h-[42px]"
            >
              তৈরি করুন
            </button>
            <button
              type="button"
              onClick={() => setShowAddScene(false)}
              className="rounded-lg border border-[#24354F] px-4 py-2.5 text-sm text-[#AAB6C5] cursor-pointer min-h-[42px]"
            >
              বাতিল
            </button>
          </form>
        )}

        {/* Mobile horizontal scroll strip -> Desktop 3-column grid */}
        <div className="flex md:grid md:grid-cols-2 lg:grid-cols-3 gap-3.5 overflow-x-auto md:overflow-visible pb-2 md:pb-0 snap-x">
          {scenes.map((scene) => {
            const isPreview = scene.id === previewSceneId;
            const isProgram = scene.id === programSceneId;
            return (
              <div
                key={scene.id}
                onClick={() => setPreviewSceneId(scene.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setPreviewSceneId(scene.id);
                  }
                }}
                className={`snap-start shrink-0 w-[260px] md:w-auto rounded-xl border p-3 transition-colors cursor-pointer bg-[#111C2E] ${
                  isProgram
                    ? 'border-[#E31B23]'
                    : isPreview
                      ? 'border-[#D4AF37]'
                      : 'border-[#24354F] hover:border-[#3A537A]'
                }`}
              >
                <div className="relative aspect-video overflow-hidden rounded-lg bg-[#070B14] mb-2.5">
                  <img
                    src={scene.backgroundUrl}
                    alt={scene.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                  <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-white truncate">{scene.labelBn}</span>
                    {isProgram && <span className="font-mono font-bold text-[#ff7c80]">ON AIR</span>}
                    {!isProgram && isPreview && <span className="font-mono font-bold text-[#D4AF37]">PVW</span>}
                  </div>
                </div>

                {renamingId === scene.id ? (
                  <div
                    className="flex gap-1.5 mb-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="text"
                      value={renameText}
                      onChange={(e) => setRenameText(e.target.value)}
                      autoFocus
                      className="flex-1 min-w-0 rounded border border-[#D4AF37] bg-[#0B1120] px-2 py-1 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => handleRenameSubmit(scene.id)}
                      className="rounded bg-[#D4AF37] px-2 py-1 text-[11px] font-semibold text-[#0B1120] cursor-pointer"
                    >
                      সেভ
                    </button>
                  </div>
                ) : (
                  <div className="text-[11px] text-[#AAB6C5] truncate mb-2.5">
                    {scene.layers?.length || 0} লেয়ার · {scene.showGraphics ? 'গ্রাফিক্স চালু' : 'ক্লিন ভিউ'}
                  </div>
                )}

                <div className="flex items-center justify-between gap-1.5" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewSceneId(scene.id)}
                      className="rounded-md border border-[#24354F] bg-[#0B1120] px-2.5 py-1.5 text-[11px] font-medium text-white hover:border-[#D4AF37] cursor-pointer min-h-[34px]"
                    >
                      প্রিভিউ
                    </button>
                    <button
                      type="button"
                      onClick={() => takeToProgram(scene.id, activeTransition)}
                      className="rounded-md bg-[#D4AF37]/15 border border-[#D4AF37]/50 px-2.5 py-1.5 text-[11px] font-semibold text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0B1120] cursor-pointer min-h-[34px]"
                    >
                      TAKE
                    </button>
                  </div>

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      aria-label="নাম পরিবর্তন"
                      onClick={() => {
                        setRenamingId(scene.id);
                        setRenameText(scene.labelBn);
                      }}
                      className="p-1.5 rounded text-[#AAB6C5] hover:text-white cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="ডুপ্লিকেট"
                      onClick={() => {
                        duplicateScene(scene.id);
                        showToast('সিন ডুপ্লিকেট হয়েছে');
                      }}
                      className="p-1.5 rounded text-[#AAB6C5] hover:text-white cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={scenes.length <= 1}
                      aria-label="মুছুন"
                      onClick={() => deleteScene(scene.id)}
                      className="p-1.5 rounded text-[#AAB6C5] hover:text-[#E31B23] disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Scene Composer & Inspector (Layers / Scene Graphics / Presets / Multi-Camera) */}
      <SceneComposerPanel scene={previewScene} />
    </div>
  );
};
