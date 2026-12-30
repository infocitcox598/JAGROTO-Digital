import React from 'react';
import {
  ArrowRight,
  Camera,
  Disc,
  FolderOpen,
  Layers,
  Mic,
  MicOff,
  Radio,
  Sliders,
  Sparkles,
  Wifi,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { BroadcastMonitor } from '../../components/BroadcastMonitor';
import { formatBytes, formatDuration, formatRelativeTime } from '../../utils/format';

export const DashboardPage: React.FC = () => {
  const {
    setActivePage,
    preferences,
    scenes,
    programSceneId,
    graphics,
    mediaStream,
    cameraActive,
    cameraSettings,
    micMuted,
    facebookStream,
    youtubeStream,
    recordings,
    mediaAssets,
    activities,
    isRecording,
    recordingDurationSec,
  } = useStudio();

  const programScene = scenes.find((s) => s.id === programSceneId) || scenes[0];

  const totalRecordSeconds = recordings.reduce((sum, r) => sum + r.durationSec, 0);

  const quickActions = [
    { id: 'camera' as const, title: 'ক্যামেরা', desc: 'ফ্রন্ট/ব্যাক ক্যামেরা ও মাইক নির্বাচন', icon: Camera },
    { id: 'graphics' as const, title: 'গ্রাফিক্স স্টুডিও', desc: 'লোয়ার থার্ড, ব্রেকিং ও টিকার এডিটর', icon: Layers },
    { id: 'media' as const, title: 'মিডিয়া লাইব্রেরি', desc: 'ছবি, ভিডিও ও লোগো ব্যবস্থাপনা', icon: FolderOpen },
    { id: 'audio' as const, title: 'অডিও মিক্সার', desc: 'চ্যানেল ভলিউম ও লাইভ মিটার', icon: Sliders },
    { id: 'chroma' as const, title: 'ক্রোমা কি', desc: 'গ্রিন স্ক্রিন ও ব্যাকড্রপ সেটআপ', icon: Sparkles },
    { id: 'streaming' as const, title: 'স্ট্রিমিং সেটআপ', desc: 'Facebook ও YouTube রিলে কনফিগার', icon: Wifi },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Hero Split with Live Studio Preview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-5 rounded-xl border border-[#24354F] bg-[#111C2E] p-6 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="text-xs text-[#D4AF37] font-medium">
              {preferences.stationName} · কন্ট্রোল রুম
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white leading-tight [text-wrap:balance]">
              স্বাগতম, {preferences.operatorName}
            </h2>
            <p className="text-sm text-[#AAB6C5] leading-relaxed">
              আপনার ব্রাউজার-ভিত্তিক ডিজিটাল সংবাদ সম্প্রচার স্টুডিও প্রস্তুত। ক্যামেরা, বাংলা গ্রাফিক্স ও লোকাল রেকর্ডিং এখন সরাসরি পরিচালনা করা যাবে।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setActivePage('studio')}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-3 text-sm font-semibold text-[#0B1120] hover:bg-[#E2BF4E] transition-colors cursor-pointer min-h-[44px] whitespace-nowrap"
            >
              <Radio className="w-4 h-4" />
              <span>লাইভ স্টুডিও চালু করুন</span>
            </button>
            <button
              type="button"
              onClick={() => setActivePage('camera')}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#24354F] bg-[#1A2940] px-4 py-3 text-sm font-medium text-white hover:border-[#D4AF37]/60 transition-colors cursor-pointer min-h-[44px] whitespace-nowrap"
            >
              <Camera className="w-4 h-4 text-[#D4AF37]" />
              <span>{cameraActive ? 'ক্যামেরা দেখুন' : 'ক্যামেরা চালু'}</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-[#24354F] bg-[#111C2E] p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between text-xs text-[#AAB6C5]">
            <span className="font-medium text-white">বর্তমান প্রোগ্রাম আউটপুট</span>
            <span className="font-mono tabular-nums">
              {programScene.labelBn} · {cameraSettings.resolution} · {cameraSettings.fps} FPS
            </span>
          </div>
          <BroadcastMonitor
            scene={programScene}
            graphics={graphics}
            mediaStream={mediaStream}
            mirrorCamera={cameraSettings.mirrorPreview}
            isRecording={isRecording}
            label="PROGRAM"
            compact
          />
        </div>
      </section>

      {/* Hardware & Platform Status Grid — Strictly Honest Statuses */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setActivePage('streaming')}
          className="text-left rounded-xl border border-[#24354F] bg-[#1A2940] p-4 hover:border-[#D4AF37]/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#AAB6C5]">Facebook Live</span>
            <Wifi className="w-4 h-4 text-[#AAB6C5]" />
          </div>
          <div className="mt-2 text-base font-semibold text-white">
            {facebookStream.status === 'not-connected' ? 'Not Connected' : 'Relay Required'}
          </div>
          <div className="mt-1 text-xs text-[#AAB6C5]">
            {facebookStream.enabled ? 'প্রস্তুত · রিলে অপেক্ষমাণ' : 'নিষ্ক্রিয় · Phase 02 রিলে প্রয়োজন'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActivePage('streaming')}
          className="text-left rounded-xl border border-[#24354F] bg-[#1A2940] p-4 hover:border-[#D4AF37]/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#AAB6C5]">YouTube Live</span>
            <Wifi className="w-4 h-4 text-[#AAB6C5]" />
          </div>
          <div className="mt-2 text-base font-semibold text-white">
            {youtubeStream.status === 'not-connected' ? 'Not Connected' : 'Relay Required'}
          </div>
          <div className="mt-1 text-xs text-[#AAB6C5]">
            {youtubeStream.enabled ? 'প্রস্তুত · রিলে অপেক্ষমাণ' : 'নিষ্ক্রিয় · Phase 02 রিলে প্রয়োজন'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActivePage('camera')}
          className="text-left rounded-xl border border-[#24354F] bg-[#1A2940] p-4 hover:border-[#D4AF37]/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#AAB6C5]">ক্যামেরা স্ট্যাটাস</span>
            <Camera className={`w-4 h-4 ${cameraActive ? 'text-[#19C37D]' : 'text-[#AAB6C5]'}`} />
          </div>
          <div className={`mt-2 text-base font-semibold ${cameraActive ? 'text-[#19C37D]' : 'text-white'}`}>
            {cameraActive ? 'সংযুক্ত (সক্রিয়)' : 'বন্ধ (Not Started)'}
          </div>
          <div className="mt-1 text-xs text-[#AAB6C5] font-mono tabular-nums">
            {cameraSettings.resolution} · {cameraSettings.fps} FPS
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActivePage('audio')}
          className="text-left rounded-xl border border-[#24354F] bg-[#1A2940] p-4 hover:border-[#D4AF37]/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#AAB6C5]">মাইক্রোফোন স্ট্যাটাস</span>
            {cameraActive && !micMuted ? (
              <Mic className="w-4 h-4 text-[#19C37D]" />
            ) : (
              <MicOff className="w-4 h-4 text-[#AAB6C5]" />
            )}
          </div>
          <div className={`mt-2 text-base font-semibold ${cameraActive && !micMuted ? 'text-[#19C37D]' : 'text-white'}`}>
            {!cameraActive ? 'অপেক্ষমাণ' : micMuted ? 'মিউট করা আছে' : 'সক্রিয়'}
          </div>
          <div className="mt-1 text-xs text-[#AAB6C5]">
            {cameraActive ? 'Web Audio মিটার প্রস্তুত' : 'ক্যামেরা চালু হলে সক্রিয় হবে'}
          </div>
        </button>
      </section>

      {/* Broadcast Session Summary Row */}
      <section className="rounded-xl border border-[#24354F] bg-[#111C2E] px-5 py-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 divide-y sm:divide-y-0 sm:divide-x divide-[#24354F]">
          <div className="pt-2 sm:pt-0 sm:pl-4 first:pl-0">
            <div className="text-xs text-[#AAB6C5]">মোট সিন</div>
            <div className="mt-1 text-2xl font-bold text-white font-mono tabular-nums">{scenes.length}</div>
          </div>
          <div className="pt-2 sm:pt-0 sm:pl-4">
            <div className="text-xs text-[#AAB6C5]">মিডিয়া অ্যাসেট</div>
            <div className="mt-1 text-2xl font-bold text-white font-mono tabular-nums">{mediaAssets.length}</div>
          </div>
          <div className="pt-2 sm:pt-0 sm:pl-4">
            <div className="text-xs text-[#AAB6C5]">সংরক্ষিত রেকর্ডিং</div>
            <div className="mt-1 text-2xl font-bold text-white font-mono tabular-nums">{recordings.length}</div>
          </div>
          <div className="pt-2 sm:pt-0 sm:pl-4">
            <div className="text-xs text-[#AAB6C5]">রেকর্ডিং সময়কাল</div>
            <div className="mt-1 text-2xl font-bold text-[#D4AF37] font-mono tabular-nums">
              {formatDuration(isRecording ? totalRecordSeconds + recordingDurationSec : totalRecordSeconds)}
            </div>
          </div>
        </div>
      </section>

      {/* Quick Access Feature Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-white">দ্রুত প্রবেশ</h3>
          <span className="text-xs text-[#AAB6C5]">স্টুডিও মডিউলসমূহ</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {quickActions.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setActivePage(card.id)}
                className="group text-left rounded-xl border border-[#24354F] bg-[#111C2E] p-5 hover:bg-[#1A2940] hover:border-[#D4AF37]/40 transition-colors cursor-pointer flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="w-10 h-10 rounded-lg bg-[#1A2940] border border-[#24354F] flex items-center justify-center group-hover:border-[#D4AF37]/50 transition-colors">
                    <Icon className="w-5 h-5 text-[#D4AF37]" />
                  </div>
                  <div className="text-sm font-semibold text-white pt-1">{card.title}</div>
                  <div className="text-xs text-[#AAB6C5]">{card.desc}</div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#AAB6C5] group-hover:text-[#D4AF37] shrink-0 mt-1 transition-colors" />
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Recordings & Recent Activities */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-[#24354F] bg-[#111C2E] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#24354F] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">সাম্প্রতিক রেকর্ডিং</h3>
            <button
              type="button"
              onClick={() => setActivePage('recording')}
              className="text-xs text-[#D4AF37] hover:underline cursor-pointer"
            >
              সব দেখুন
            </button>
          </div>
          {recordings.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <Disc className="w-8 h-8 text-[#AAB6C5]/60 mx-auto" />
              <p className="text-sm text-[#AAB6C5]">এখনও কোনো রেকর্ডিং সংরক্ষিত হয়নি।</p>
              <button
                type="button"
                onClick={() => setActivePage('recording')}
                className="inline-flex items-center gap-2 rounded-lg border border-[#24354F] bg-[#1A2940] px-4 py-2 text-xs font-medium text-white hover:border-[#D4AF37]/50 cursor-pointer"
              >
                রেকর্ডিং শুরু করুন
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#24354F]">
              {recordings.slice(0, 4).map((rec) => (
                <div key={rec.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">{rec.title}</div>
                    <div className="text-xs text-[#AAB6C5] font-mono tabular-nums mt-0.5">
                      {formatDuration(rec.durationSec)} · {formatBytes(rec.size)} · {rec.resolution}
                    </div>
                  </div>
                  <span className="text-xs text-[#AAB6C5] shrink-0">{formatRelativeTime(rec.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#24354F] bg-[#111C2E] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#24354F] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">সাম্প্রতিক কার্যক্রম</h3>
            <span className="text-xs text-[#AAB6C5]">সেশন লগ</span>
          </div>
          <div className="divide-y divide-[#24354F] max-h-72 overflow-y-auto">
            {activities.slice(0, 6).map((act) => (
              <div key={act.id} className="px-5 py-3.5 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white">{act.title}</div>
                  <div className="text-xs text-[#AAB6C5] mt-0.5 truncate">{act.detail}</div>
                </div>
                <span className="text-xs text-[#AAB6C5] shrink-0">{formatRelativeTime(act.timestamp)}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
