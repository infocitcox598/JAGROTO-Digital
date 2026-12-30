import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Eye,
  EyeOff,
  Grid,
  Move,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import {
  BroadcastMonitor,
  type DraggableElementId,
} from '../../components/BroadcastMonitor';
import { PositionControl } from './PositionControl';
import { BoxStyleControl } from './BoxStyleControl';
import { createId } from '../../utils/format';
import type {
  ClockToken,
  DateFormatPreset,
  GraphicElementKey,
  GraphicPosition,
  LowerThirdTemplate,
  OverlayAnimation,
} from '../../types/studio';

type ControlTab =
  | 'date'
  | 'time'
  | 'day'
  | 'combo'
  | 'lowerThird'
  | 'ticker'
  | 'other';

const VISIBILITY_CONTROLS: { key: GraphicElementKey; label: string; labelEn: string }[] = [
  { key: 'channelLogo', label: 'চ্যানেল লোগো', labelEn: 'Channel Logo' },
  { key: 'date', label: 'তারিখ', labelEn: 'Date' },
  { key: 'time', label: 'সময়', labelEn: 'Time' },
  { key: 'dayName', label: 'বার', labelEn: 'Day Name' },
  { key: 'lowerThird', label: 'লোয়ার থার্ড', labelEn: 'Lower Third' },
  { key: 'breakingBanner', label: 'ব্রেকিং নিউজ ব্যানার', labelEn: 'Breaking News' },
  { key: 'newsTicker', label: 'নিউজ টিকার', labelEn: 'News Ticker' },
  { key: 'headlineBar', label: 'হেডলাইন বার', labelEn: 'Headline Bar' },
  { key: 'presenterName', label: 'উপস্থাপকের নাম', labelEn: 'Presenter Name' },
  { key: 'presenterDesignation', label: 'উপস্থাপকের পদবি', labelEn: 'Designation' },
  { key: 'locationTag', label: 'লোকেশন ট্যাগ', labelEn: 'Location Tag' },
  { key: 'customText', label: 'কাস্টম টেক্সট', labelEn: 'Custom Text' },
];

export const GraphicsStudioPage: React.FC = () => {
  const {
    graphics,
    updateGraphics,
    toggleGraphicVisibility,
    showAllGraphics,
    hideAllGraphics,
    resetGraphics,
    graphicsPresets,
    applyGraphicsPreset,
    saveCustomPreset,
    deleteCustomPreset,
    lowerThirdPresets,
    saveLowerThirdPreset,
    applyLowerThirdPreset,
    deleteLowerThirdPreset,
    scenes,
    programSceneId,
    mediaStream,
    cameraSettings,
    mediaAssets,
  } = useStudio();

  const [tab, setTab] = useState<ControlTab>('date');
  const [dragMode, setDragMode] = useState(true);
  const [showSafeMargins, setShowSafeMargins] = useState(false);
  const [selectedElement, setSelectedElement] = useState<DraggableElementId | null>(null);
  const [presetName, setPresetName] = useState('');
  const [showSavePreset, setShowSavePreset] = useState(false);
  const [ltPresetName, setLtPresetName] = useState('');
  const [newTickerText, setNewTickerText] = useState('');

  const activeScene = scenes.find((s) => s.id === programSceneId) || scenes[0];
  const uploadedLogos = mediaAssets.filter((m) => m.kind === 'logo' && m.url);

  const handlePositionDrag = (id: DraggableElementId, pos: GraphicPosition) => {
    switch (id) {
      case 'logo':
        updateGraphics({ logoPosition: pos });
        break;
      case 'date':
        updateGraphics({ date: { ...graphics.date, position: pos } });
        break;
      case 'time':
        updateGraphics({ time: { ...graphics.time, position: pos } });
        break;
      case 'day':
        updateGraphics({ day: { ...graphics.day, position: pos } });
        break;
      case 'clockCombo':
        updateGraphics({ clockCombo: { ...graphics.clockCombo, position: pos } });
        break;
      case 'lowerThird':
        updateGraphics({ lowerThirdPosition: pos });
        break;
      case 'breaking':
        updateGraphics({ breakingPosition: pos });
        break;
      case 'headline':
        updateGraphics({ headlinePosition: pos });
        break;
      case 'customText':
        updateGraphics({ customBox: { ...graphics.customBox, position: pos } });
        break;
    }
  };

  const handleSavePresetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    saveCustomPreset(presetName);
    setPresetName('');
    setShowSavePreset(false);
  };

  const moveOrderToken = (index: number, dir: -1 | 1) => {
    const next = [...graphics.clockCombo.order];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    updateGraphics({ clockCombo: { ...graphics.clockCombo, order: next } });
  };

  const addTickerMessage = () => {
    const text = newTickerText.trim();
    if (!text) return;
    updateGraphics({
      tickerMessages: [...graphics.tickerMessages, { id: createId('tick'), text }],
    });
    setNewTickerText('');
  };

  const tokenLabels: Record<ClockToken, string> = {
    day: 'বার (Day)',
    date: 'তারিখ (Date)',
    time: 'সময় (Time)',
  };

  const tabs: { id: ControlTab; label: string }[] = [
    { id: 'date', label: 'তারিখ' },
    { id: 'time', label: 'সময়' },
    { id: 'day', label: 'বার' },
    { id: 'combo', label: 'একত্রিত' },
    { id: 'lowerThird', label: 'লোয়ার থার্ড' },
    { id: 'ticker', label: 'টিকার' },
    { id: 'other', label: 'অন্যান্য' },
  ];

  const visibleCount = Object.values(graphics.visibility).filter(Boolean).length;

  return (
    <div className="space-y-5">
      {/* Header & Master Graphics Control Panel */}
      <div className="rounded-xl border border-[#24354F] bg-[#111C2E] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white">গ্রাফিক্স কন্ট্রোল সিস্টেম</h2>
            <p className="text-xs text-[#AAB6C5] mt-0.5 tabular-nums">
              সক্রিয় ওভারলে: {visibleCount} / ১২ · সময় অঞ্চল: Asia/Dhaka
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={showAllGraphics}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#19C37D] px-3.5 py-2 text-xs font-semibold text-[#0B1120] hover:bg-[#22d38a] cursor-pointer min-h-[38px] whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>SHOW ALL</span>
            </button>
            <button
              type="button"
              onClick={hideAllGraphics}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E31B23]/60 bg-[#E31B23]/15 px-3.5 py-2 text-xs font-semibold text-[#ff9398] hover:bg-[#E31B23]/25 cursor-pointer min-h-[38px] whitespace-nowrap"
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>HIDE ALL</span>
            </button>
            <button
              type="button"
              onClick={resetGraphics}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#24354F] bg-[#1A2940] px-3.5 py-2 text-xs font-medium text-white hover:border-[#D4AF37] cursor-pointer min-h-[38px] whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>RESET</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSavePreset((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-semibold text-[#0B1120] hover:bg-[#E2BF4E] cursor-pointer min-h-[38px] whitespace-nowrap"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>SAVE PRESET</span>
            </button>
          </div>
        </div>

        {showSavePreset && (
          <form onSubmit={handleSavePresetSubmit} className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#24354F]">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="প্রিসেটের নাম লিখুন (যেমন: রাতের বুলেটিন)"
              className="flex-1 min-w-[200px] rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2 text-sm text-white placeholder-[#AAB6C5]/50 focus:border-[#D4AF37] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#0B1120] cursor-pointer"
            >
              সংরক্ষণ করুন
            </button>
          </form>
        )}

        {/* Built-in & Custom Graphics Presets */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#24354F]">
          <span className="text-xs text-[#AAB6C5] mr-1">প্রিসেট:</span>
          {graphicsPresets.map((preset) => (
            <div key={preset.id} className="inline-flex items-center">
              <button
                type="button"
                onClick={() => applyGraphicsPreset(preset)}
                className="rounded-md border border-[#24354F] bg-[#0B1120] px-3 py-1.5 text-xs font-medium text-white hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors cursor-pointer whitespace-nowrap"
              >
                {preset.labelBn}
              </button>
              {!preset.builtIn && (
                <button
                  type="button"
                  onClick={() => deleteCustomPreset(preset.id)}
                  aria-label="প্রিসেট মুছুন"
                  className="ml-0.5 p-1 text-[#AAB6C5] hover:text-[#E31B23] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Main Split: Preview + 12 Independent Switches | Deep Controllers */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Live 16:9 Canvas + Independent Visibility Matrix */}
        <div className="xl:col-span-7 space-y-4">
          <div className="rounded-xl border border-[#24354F] bg-[#111C2E] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-white">১৬:৯ লাইভ ব্রডকাস্ট প্রিভিউ</span>
                {selectedElement && (
                  <span className="text-[#D4AF37] font-mono">· নির্বাচিত: {selectedElement}</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDragMode((p) => !p)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    dragMode
                      ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#D4AF37]'
                      : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
                  }`}
                >
                  <Move className="w-3 h-3" />
                  <span>ড্র্যাগ মোড</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSafeMargins((p) => !p)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    showSafeMargins
                      ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#D4AF37]'
                      : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
                  }`}
                >
                  <Grid className="w-3 h-3" />
                  <span>সেফ মার্জিন</span>
                </button>
              </div>
            </div>

            <BroadcastMonitor
              scene={activeScene}
              graphics={graphics}
              mediaStream={mediaStream}
              mirrorCamera={cameraSettings.mirrorPreview}
              showGraphicsOverride={true}
              draggable={dragMode}
              selectedElement={selectedElement}
              onSelectElement={setSelectedElement}
              onPositionChange={handlePositionDrag}
              showSafeMargins={showSafeMargins}
            />

            {dragMode && (
              <div className="text-[11px] text-[#AAB6C5]">
                টিপস: প্রিভিউ ক্যানভাসের যেকোনো গ্রাফিক্স মাউস বা আঙুল দিয়ে ড্র্যাগ করে পছন্দমতো অবস্থানে রাখুন।
              </div>
            )}
          </div>

          {/* 12 Independent Graphics Visibility Controls */}
          <div className="rounded-xl border border-[#24354F] bg-[#111C2E] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">১২টি স্বাধীন ভিজিবিলিটি কন্ট্রোল</h3>
              <span className="text-xs text-[#AAB6C5]">প্রতিটি আলাদাভাবে নিয়ন্ত্রণযোগ্য</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {VISIBILITY_CONTROLS.map((ctrl) => {
                const isOn = graphics.visibility[ctrl.key];
                return (
                  <button
                    key={ctrl.key}
                    type="button"
                    aria-pressed={isOn}
                    onClick={() => toggleGraphicVisibility(ctrl.key)}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer min-h-[44px] ${
                      isOn
                        ? 'border-[#19C37D]/50 bg-[#19C37D]/10 text-white'
                        : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5] hover:text-white'
                    }`}
                  >
                    <span className="text-xs font-medium truncate">{ctrl.label}</span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold shrink-0 ${
                        isOn ? 'text-[#19C37D]' : 'text-[#AAB6C5]/70'
                      }`}
                    >
                      {isOn ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{isOn ? 'ON' : 'OFF'}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Dedicated Element Controllers */}
        <div className="xl:col-span-5 rounded-xl border border-[#24354F] bg-[#111C2E] overflow-hidden">
          <div className="flex overflow-x-auto border-b border-[#24354F] bg-[#0B1120]/70">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-3 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border-b-2 transition-colors ${
                  tab === t.id
                    ? 'border-[#D4AF37] text-[#D4AF37] bg-[#111C2E]'
                    : 'border-transparent text-[#AAB6C5] hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-5 space-y-4">
            {/* DATE CONTROLLER */}
            {tab === 'date' && (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-white">তারিখ কন্ট্রোলার (Asia/Dhaka)</h3>
                    <p className="text-xs text-[#AAB6C5]">স্বয়ংক্রিয় সিস্টেম তারিখ প্রদর্শন</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleGraphicVisibility('date')}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      graphics.visibility.date
                        ? 'border-[#19C37D]/50 bg-[#19C37D]/15 text-[#19C37D]'
                        : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
                    }`}
                  >
                    {graphics.visibility.date ? 'দৃশ্যমান' : 'লুকানো'}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs text-[#AAB6C5]">তারিখের ভাষা</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['bn', 'en'] as const).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() =>
                          updateGraphics({
                            date: {
                              ...graphics.date,
                              language: lang,
                              format: lang === 'bn' ? 'full-bn' : 'full-en',
                            },
                          })
                        }
                        className={`rounded-lg border py-2 text-xs font-medium cursor-pointer ${
                          graphics.date.language === lang
                            ? 'border-[#D4AF37] bg-[#1A2940] text-[#D4AF37]'
                            : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
                        }`}
                      >
                        {lang === 'bn' ? 'বাংলা' : 'English'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs text-[#AAB6C5]">ফরম্যাট নির্বাচন</label>
                  <select
                    value={graphics.date.format}
                    onChange={(e) =>
                      updateGraphics({
                        date: { ...graphics.date, format: e.target.value as DateFormatPreset },
                      })
                    }
                    className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2.5 text-sm text-white"
                  >
                    <option value="full-bn">বাংলা পূর্ণ (যেমন: ৩০ ডিসেম্বর ২০২৬)</option>
                    <option value="full-en">English Short (যেমন: 30 Dec 2026)</option>
                    <option value="slash">স্ল্যাশ (যেমন: 30/12/2026)</option>
                    <option value="dash-bn">বাংলা ড্যাশ (যেমন: ৩০-১২-২০২৬)</option>
                    <option value="custom">কাস্টম ফরম্যাট</option>
                  </select>
                </div>

                {graphics.date.format === 'custom' && (
                  <div className="space-y-1.5">
                    <label className="text-xs text-[#AAB6C5]">কাস্টম প্যাটার্ন (DD, MM, MMM, YYYY)</label>
                    <input
                      type="text"
                      value={graphics.date.customPattern}
                      onChange={(e) =>
                        updateGraphics({ date: { ...graphics.date, customPattern: e.target.value } })
                      }
                      placeholder="DD MMM YYYY"
                      className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2 text-sm font-mono text-white"
                    />
                  </div>
                )}

                <BoxStyleControl
                  value={graphics.date}
                  onChange={(patch) => updateGraphics({ date: { ...graphics.date, ...patch } })}
                />
                <PositionControl
                  label="তারিখের অবস্থান (Independent মোডে)"
                  value={graphics.date.position}
                  onChange={(position) => updateGraphics({ date: { ...graphics.date, position } })}
                />
              </>
            )}

            {/* TIME CONTROLLER */}
            {tab === 'time' && (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-white">সময় কন্ট্রোলার (ডিজিটাল ঘড়ি)</h3>
                    <p className="text-xs text-[#AAB6C5]">রিয়েল-টাইম আপডেট · Asia/Dhaka</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleGraphicVisibility('time')}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      graphics.visibility.time
                        ? 'border-[#19C37D]/50 bg-[#19C37D]/15 text-[#19C37D]'
                        : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
                    }`}
                  >
                    {graphics.visibility.time ? 'দৃশ্যমান' : 'লুকানো'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => updateGraphics({ time: { ...graphics.time, hour12: true } })}
                    className={`rounded-lg border py-2 text-xs font-medium cursor-pointer ${
                      graphics.time.hour12
                        ? 'border-[#D4AF37] bg-[#1A2940] text-[#D4AF37]'
                        : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
                    }`}
                  >
                    ১২-ঘণ্টা ফরম্যাট
                  </button>
                  <button
                    type="button"
                    onClick={() => updateGraphics({ time: { ...graphics.time, hour12: false } })}
                    className={`rounded-lg border py-2 text-xs font-medium cursor-pointer ${
                      !graphics.time.hour12
                        ? 'border-[#D4AF37] bg-[#1A2940] text-[#D4AF37]'
                        : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
                    }`}
                  >
                    ২৪-ঘণ্টা ফরম্যাট
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => updateGraphics({ time: { ...graphics.time, numerals: 'bn' } })}
                    className={`rounded-lg border py-2 text-xs font-medium cursor-pointer ${
                      graphics.time.numerals === 'bn'
                        ? 'border-[#D4AF37] bg-[#1A2940] text-[#D4AF37]'
                        : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
                    }`}
                  >
                    বাংলা সংখ্যা (০৮:৩০)
                  </button>
                  <button
                    type="button"
                    onClick={() => updateGraphics({ time: { ...graphics.time, numerals: 'en' } })}
                    className={`rounded-lg border py-2 text-xs font-medium cursor-pointer ${
                      graphics.time.numerals === 'en'
                        ? 'border-[#D4AF37] bg-[#1A2940] text-[#D4AF37]'
                        : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
                    }`}
                  >
                    English (08:30)
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <label className="flex items-center justify-between text-xs text-white cursor-pointer rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2.5">
                    <span>সেকেন্ড দেখান</span>
                    <input
                      type="checkbox"
                      checked={graphics.time.showSeconds}
                      onChange={(e) =>
                        updateGraphics({ time: { ...graphics.time, showSeconds: e.target.checked } })
                      }
                      className="accent-[#D4AF37]"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-white cursor-pointer rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2.5">
                    <span>AM / PM</span>
                    <input
                      type="checkbox"
                      checked={graphics.time.showAmPm}
                      onChange={(e) =>
                        updateGraphics({ time: { ...graphics.time, showAmPm: e.target.checked } })
                      }
                      className="accent-[#D4AF37]"
                    />
                  </label>
                </div>

                <BoxStyleControl
                  value={graphics.time}
                  onChange={(patch) => updateGraphics({ time: { ...graphics.time, ...patch } })}
                />
                <PositionControl
                  label="সময়ের অবস্থান (Independent মোডে)"
                  value={graphics.time.position}
                  onChange={(position) => updateGraphics({ time: { ...graphics.time, position } })}
                />
              </>
            )}

            {/* DAY CONTROLLER */}
            {tab === 'day' && (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-white">বার কন্ট্রোলার (Day Name)</h3>
                    <p className="text-xs text-[#AAB6C5]">Asia/Dhaka অনুযায়ী স্বয়ংক্রিয় বার</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleGraphicVisibility('dayName')}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      graphics.visibility.dayName
                        ? 'border-[#19C37D]/50 bg-[#19C37D]/15 text-[#19C37D]'
                        : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
                    }`}
                  >
                    {graphics.visibility.dayName ? 'দৃশ্যমান' : 'লুকানো'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {(['bn', 'en'] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => updateGraphics({ day: { ...graphics.day, language: lang } })}
                      className={`rounded-lg border py-2 text-xs font-medium cursor-pointer ${
                        graphics.day.language === lang
                          ? 'border-[#D4AF37] bg-[#1A2940] text-[#D4AF37]'
                          : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
                      }`}
                    >
                      {lang === 'bn' ? 'বাংলা (বুধবার)' : 'English (Wednesday)'}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {(['full', 'short'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => updateGraphics({ day: { ...graphics.day, format: fmt } })}
                      className={`rounded-lg border py-2 text-xs font-medium cursor-pointer ${
                        graphics.day.format === fmt
                          ? 'border-[#D4AF37] bg-[#1A2940] text-[#D4AF37]'
                          : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
                      }`}
                    >
                      {fmt === 'full' ? 'পূর্ণ নাম' : 'সংক্ষিপ্ত (বুধ / Wed)'}
                    </button>
                  ))}
                </div>

                <BoxStyleControl
                  value={graphics.day}
                  onChange={(patch) => updateGraphics({ day: { ...graphics.day, ...patch } })}
                />
                <PositionControl
                  label="বারের অবস্থান (Independent মোডে)"
                  value={graphics.day.position}
                  onChange={(position) => updateGraphics({ day: { ...graphics.day, position } })}
                />
              </>
            )}

            {/* COMBINED DATE + TIME + DAY */}
            {tab === 'combo' && (
              <>
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-white">তারিখ + সময় + বার কম্বিনেশন</h3>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateGraphics({ clockCombo: { ...graphics.clockCombo, mode: 'combined' } })
                      }
                      className={`rounded-lg border py-2.5 text-xs font-medium cursor-pointer ${
                        graphics.clockCombo.mode === 'combined'
                          ? 'border-[#D4AF37] bg-[#1A2940] text-[#D4AF37]'
                          : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
                      }`}
                    >
                      একত্রিত বার (Combined)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateGraphics({ clockCombo: { ...graphics.clockCombo, mode: 'independent' } })
                      }
                      className={`rounded-lg border py-2.5 text-xs font-medium cursor-pointer ${
                        graphics.clockCombo.mode === 'independent'
                          ? 'border-[#D4AF37] bg-[#1A2940] text-[#D4AF37]'
                          : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
                      }`}
                    >
                      আলাদা বক্স (Independent)
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs text-[#AAB6C5]">দ্রুত কম্বিনেশন টেমপ্লেট</span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateGraphics({
                          visibility: { ...graphics.visibility, date: true, dayName: false, time: false },
                          date: { ...graphics.date, language: 'bn', format: 'full-bn' },
                          clockCombo: { ...graphics.clockCombo, mode: 'combined', order: ['date'] },
                        })
                      }
                      className="rounded-lg border border-[#24354F] bg-[#0B1120] p-2 text-left text-[11px] text-white hover:border-[#D4AF37] cursor-pointer"
                    >
                      Option A · শুধু তারিখ (বাংলা)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateGraphics({
                          visibility: { ...graphics.visibility, date: true, dayName: true, time: false },
                          date: { ...graphics.date, language: 'bn', format: 'full-bn' },
                          day: { ...graphics.day, language: 'bn', format: 'full' },
                          clockCombo: { ...graphics.clockCombo, mode: 'combined', order: ['day', 'date', 'time'], separator: ' | ' },
                        })
                      }
                      className="rounded-lg border border-[#24354F] bg-[#0B1120] p-2 text-left text-[11px] text-white hover:border-[#D4AF37] cursor-pointer"
                    >
                      Option B · বার | তারিখ
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateGraphics({
                          visibility: { ...graphics.visibility, date: true, dayName: true, time: true },
                          date: { ...graphics.date, language: 'bn', format: 'full-bn' },
                          day: { ...graphics.day, language: 'bn', format: 'full' },
                          time: { ...graphics.time, hour12: true, numerals: 'bn', showSeconds: false, showAmPm: true },
                          clockCombo: { ...graphics.clockCombo, mode: 'combined', order: ['day', 'date', 'time'], separator: ' | ' },
                        })
                      }
                      className="rounded-lg border border-[#24354F] bg-[#0B1120] p-2 text-left text-[11px] text-white hover:border-[#D4AF37] cursor-pointer"
                    >
                      Option C · বাংলা সম্পূর্ণ
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateGraphics({
                          visibility: { ...graphics.visibility, date: true, dayName: true, time: true },
                          date: { ...graphics.date, language: 'en', format: 'full-en' },
                          day: { ...graphics.day, language: 'en', format: 'full' },
                          time: { ...graphics.time, hour12: true, numerals: 'en', showSeconds: true, showAmPm: true },
                          clockCombo: { ...graphics.clockCombo, mode: 'combined', order: ['day', 'date', 'time'], separator: ' | ' },
                        })
                      }
                      className="rounded-lg border border-[#24354F] bg-[#0B1120] p-2 text-left text-[11px] text-white hover:border-[#D4AF37] cursor-pointer"
                    >
                      Option D · English সম্পূর্ণ
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs text-[#AAB6C5]">প্রদর্শনের ক্রম (Order)</span>
                  <div className="space-y-1.5">
                    {graphics.clockCombo.order.map((tok, i) => (
                      <div
                        key={tok}
                        className="flex items-center justify-between rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2 text-xs text-white"
                      >
                        <span>{i + 1}. {tokenLabels[tok]}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveOrderToken(i, -1)}
                            disabled={i === 0}
                            className="p-1 text-[#AAB6C5] hover:text-white disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveOrderToken(i, 1)}
                            disabled={i === graphics.clockCombo.order.length - 1}
                            className="p-1 text-[#AAB6C5] hover:text-white disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs text-[#AAB6C5]">বিভাজক চিহ্ন (Separator)</span>
                  <div className="grid grid-cols-4 gap-2">
                    {[' | ', ' · ', ' — ', ' / '].map((sep) => (
                      <button
                        key={sep}
                        type="button"
                        onClick={() =>
                          updateGraphics({ clockCombo: { ...graphics.clockCombo, separator: sep } })
                        }
                        className={`rounded-lg border py-2 text-xs font-mono cursor-pointer ${
                          graphics.clockCombo.separator === sep
                            ? 'border-[#D4AF37] bg-[#1A2940] text-[#D4AF37]'
                            : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
                        }`}
                      >
                        {sep.trim()}
                      </button>
                    ))}
                  </div>
                </div>

                <BoxStyleControl
                  value={graphics.clockCombo}
                  onChange={(patch) =>
                    updateGraphics({ clockCombo: { ...graphics.clockCombo, ...patch } })
                  }
                />
                <PositionControl
                  label="একত্রিত বারের অবস্থান"
                  value={graphics.clockCombo.position}
                  onChange={(position) =>
                    updateGraphics({ clockCombo: { ...graphics.clockCombo, position } })
                  }
                />
              </>
            )}

            {/* LOWER THIRD CONTROLLER */}
            {tab === 'lowerThird' && (
              <>
                <div className="space-y-2">
                  <div className="text-xs text-[#AAB6C5]">টেমপ্লেট</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'gold-editorial', label: 'গোল্ড এডিটোরিয়াল' },
                        { id: 'classic-bar', label: 'ক্লাসিক বার' },
                        { id: 'breaking-slate', label: 'ব্রেকিং স্লেট' },
                        { id: 'minimal-glass', label: 'মিনিমাল গ্লাস' },
                      ] as { id: LowerThirdTemplate; label: string }[]
                    ).map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => updateGraphics({ lowerThirdTemplate: tpl.id })}
                        className={`rounded-lg border py-2 text-xs font-medium cursor-pointer ${
                          graphics.lowerThirdTemplate === tpl.id
                            ? 'border-[#D4AF37] bg-[#1A2940] text-[#D4AF37]'
                            : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
                        }`}
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label className="text-xs text-[#AAB6C5]">উপস্থাপকের নাম</label>
                    <input
                      type="text"
                      value={graphics.presenterName}
                      onChange={(e) => updateGraphics({ presenterName: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-[#AAB6C5]">পদবি</label>
                    <input
                      type="text"
                      value={graphics.designation}
                      onChange={(e) => updateGraphics({ designation: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-[#AAB6C5]">লোকেশন</label>
                    <input
                      type="text"
                      value={graphics.location}
                      onChange={(e) => updateGraphics({ location: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-[#AAB6C5]">কাস্টম সাবটাইটেল</label>
                    <input
                      type="text"
                      value={graphics.subtitle}
                      onChange={(e) => updateGraphics({ subtitle: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#24354F]">
                  <span className="text-xs text-[#AAB6C5]">লোয়ার থার্ড প্রিসেট</span>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {lowerThirdPresets.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2"
                      >
                        <button
                          type="button"
                          onClick={() => applyLowerThirdPreset(p)}
                          className="text-left flex-1 min-w-0 cursor-pointer"
                        >
                          <div className="text-xs font-medium text-white truncate">{p.name}</div>
                          <div className="text-[11px] text-[#AAB6C5] truncate">{p.presenterName}</div>
                        </button>
                        {!p.id.startsWith('lt-') && (
                          <button
                            type="button"
                            onClick={() => deleteLowerThirdPreset(p.id)}
                            className="p-1 text-[#AAB6C5] hover:text-[#E31B23] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={ltPresetName}
                      onChange={(e) => setLtPresetName(e.target.value)}
                      placeholder="নতুন প্রিসেটের নাম"
                      className="flex-1 rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!ltPresetName.trim()) return;
                        saveLowerThirdPreset(ltPresetName);
                        setLtPresetName('');
                      }}
                      className="rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-semibold text-[#0B1120] cursor-pointer"
                    >
                      সেভ
                    </button>
                  </div>
                </div>

                <PositionControl
                  label="লোয়ার থার্ড অবস্থান"
                  value={graphics.lowerThirdPosition}
                  onChange={(lowerThirdPosition) => updateGraphics({ lowerThirdPosition })}
                />
              </>
            )}

            {/* ENHANCED NEWS TICKER */}
            {tab === 'ticker' && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white">নিউজ টিকার কন্ট্রোলার</h3>
                  <button
                    type="button"
                    onClick={() => updateGraphics({ tickerPaused: !graphics.tickerPaused })}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      graphics.tickerPaused
                        ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                        : 'border-[#19C37D]/50 bg-[#19C37D]/15 text-[#19C37D]'
                    }`}
                  >
                    {graphics.tickerPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    <span>{graphics.tickerPaused ? 'চালু করুন' : 'বিরতি দিন'}</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs text-[#AAB6C5]">টিকার লেবেল</label>
                  <input
                    type="text"
                    value={graphics.tickerLabel}
                    onChange={(e) => updateGraphics({ tickerLabel: e.target.value })}
                    className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2 text-sm text-white"
                  />
                </div>

                <div className="space-y-2">
                  <span className="text-xs text-[#AAB6C5]">স্ক্রলিং বার্তাসমূহ ({graphics.tickerMessages.length})</span>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {graphics.tickerMessages.map((msg) => (
                      <div key={msg.id} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={msg.text}
                          onChange={(e) =>
                            updateGraphics({
                              tickerMessages: graphics.tickerMessages.map((m) =>
                                m.id === msg.id ? { ...m, text: e.target.value } : m
                              ),
                            })
                          }
                          className="flex-1 rounded-lg border border-[#24354F] bg-[#0B1120] px-2.5 py-1.5 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateGraphics({
                              tickerMessages: graphics.tickerMessages.filter((m) => m.id !== msg.id),
                            })
                          }
                          className="p-1.5 text-[#AAB6C5] hover:text-[#E31B23] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newTickerText}
                      onChange={(e) => setNewTickerText(e.target.value)}
                      placeholder="নতুন শিরোনাম যোগ করুন..."
                      className="flex-1 rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={addTickerMessage}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] px-3 py-2 text-xs font-semibold text-[#0B1120] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>যোগ</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-[#AAB6C5]">
                      <span>গতি (সেকেন্ড)</span>
                      <span className="font-mono text-white">{graphics.tickerSpeed}s</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={80}
                      value={graphics.tickerSpeed}
                      onChange={(e) => updateGraphics({ tickerSpeed: Number(e.target.value) })}
                      className="studio-slider w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#AAB6C5] block">দিক (Direction)</label>
                    <select
                      value={graphics.tickerDirection}
                      onChange={(e) =>
                        updateGraphics({ tickerDirection: e.target.value as 'rtl' | 'ltr' })
                      }
                      className="w-full rounded-md border border-[#24354F] bg-[#0B1120] px-2 py-1.5 text-xs text-white"
                    >
                      <option value="rtl">ডান থেকে বামে</option>
                      <option value="ltr">বাম থেকে ডানে</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-[#AAB6C5]">
                      <span>ফন্ট সাইজ</span>
                      <span className="font-mono text-white">{graphics.tickerFontSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={22}
                      value={graphics.tickerFontSize}
                      onChange={(e) => updateGraphics({ tickerFontSize: Number(e.target.value) })}
                      className="studio-slider w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-[#AAB6C5]">
                      <span>উচ্চতা</span>
                      <span className="font-mono text-white">{graphics.tickerHeight}px</span>
                    </div>
                    <input
                      type="range"
                      min={26}
                      max={56}
                      value={graphics.tickerHeight}
                      onChange={(e) => updateGraphics({ tickerHeight: Number(e.target.value) })}
                      className="studio-slider w-full"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#AAB6C5] block">ব্যাকগ্রাউন্ড</label>
                    <input
                      type="color"
                      value={graphics.tickerBgColor}
                      onChange={(e) => updateGraphics({ tickerBgColor: e.target.value })}
                      className="h-9 w-full rounded-md border border-[#24354F] bg-[#0B1120] cursor-pointer"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#AAB6C5] block">টেক্সট</label>
                    <input
                      type="color"
                      value={graphics.tickerTextColor}
                      onChange={(e) => updateGraphics({ tickerTextColor: e.target.value })}
                      className="h-9 w-full rounded-md border border-[#24354F] bg-[#0B1120] cursor-pointer"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#AAB6C5] block">লেবেল রঙ</label>
                    <input
                      type="color"
                      value={graphics.tickerAccentColor}
                      onChange={(e) => updateGraphics({ tickerAccentColor: e.target.value })}
                      className="h-9 w-full rounded-md border border-[#24354F] bg-[#0B1120] cursor-pointer"
                    />
                  </div>
                </div>
              </>
            )}

            {/* OTHER ELEMENTS: Breaking, Headline, Logo, Custom Text, Global Style */}
            {tab === 'other' && (
              <div className="space-y-5 max-h-[600px] overflow-y-auto pr-1">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-white">ব্রেকিং নিউজ ব্যানার</div>
                  <input
                    type="text"
                    value={graphics.breakingLabel}
                    onChange={(e) => updateGraphics({ breakingLabel: e.target.value })}
                    placeholder="লেবেল"
                    className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2 text-xs text-white"
                  />
                  <textarea
                    rows={2}
                    value={graphics.breakingText}
                    onChange={(e) => updateGraphics({ breakingText: e.target.value })}
                    className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2 text-xs text-white"
                  />
                </div>

                <div className="space-y-2 border-t border-[#24354F] pt-3">
                  <div className="text-xs font-semibold text-white">হেডলাইন বার</div>
                  <input
                    type="text"
                    value={graphics.headlineText}
                    onChange={(e) => updateGraphics({ headlineText: e.target.value })}
                    className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2 text-xs text-white"
                  />
                </div>

                <div className="space-y-2 border-t border-[#24354F] pt-3">
                  <div className="text-xs font-semibold text-white">চ্যানেল লোগো</div>
                  <input
                    type="text"
                    value={graphics.logoText}
                    onChange={(e) => updateGraphics({ logoText: e.target.value })}
                    className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2 text-xs text-white"
                  />
                  {uploadedLogos.length > 0 && (
                    <select
                      value={graphics.logoUrl || ''}
                      onChange={(e) => updateGraphics({ logoUrl: e.target.value || undefined })}
                      className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2 text-xs text-white"
                    >
                      <option value="">ডিফল্ট আইকন</option>
                      {uploadedLogos.map((l) => (
                        <option key={l.id} value={l.url}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <PositionControl
                    label="লোগোর অবস্থান"
                    value={graphics.logoPosition}
                    onChange={(logoPosition) => updateGraphics({ logoPosition })}
                  />
                </div>

                <div className="space-y-2 border-t border-[#24354F] pt-3">
                  <div className="text-xs font-semibold text-white">কাস্টম টেক্সট ওভারলে</div>
                  <input
                    type="text"
                    value={graphics.customText}
                    onChange={(e) => updateGraphics({ customText: e.target.value })}
                    className="w-full rounded-lg border border-[#24354F] bg-[#0B1120] px-3 py-2 text-xs text-white"
                  />
                  <BoxStyleControl
                    value={graphics.customBox}
                    onChange={(patch) =>
                      updateGraphics({ customBox: { ...graphics.customBox, ...patch } })
                    }
                  />
                  <PositionControl
                    label="কাস্টম টেক্সট অবস্থান"
                    value={graphics.customBox.position}
                    onChange={(position) =>
                      updateGraphics({ customBox: { ...graphics.customBox, position } })
                    }
                  />
                </div>

                <div className="space-y-2 border-t border-[#24354F] pt-3">
                  <div className="text-xs font-semibold text-white">গ্লোবাল ফন্ট ও অ্যানিমেশন</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['Hind Siliguri', 'Plus Jakarta Sans'] as const).map((font) => (
                      <button
                        key={font}
                        type="button"
                        onClick={() => updateGraphics({ fontFamily: font })}
                        className={`rounded-lg border py-2 text-xs cursor-pointer ${
                          graphics.fontFamily === font
                            ? 'border-[#D4AF37] bg-[#1A2940] text-[#D4AF37]'
                            : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
                        }`}
                      >
                        {font}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'none', label: 'কোনোটি নয়' },
                        { id: 'fade', label: 'Fade In' },
                        { id: 'slide-left', label: 'Slide Left' },
                        { id: 'slide-up', label: 'Slide Up' },
                      ] as { id: OverlayAnimation; label: string }[]
                    ).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => updateGraphics({ animation: preset.id })}
                        className={`rounded-lg border py-2 text-xs cursor-pointer ${
                          graphics.animation === preset.id
                            ? 'border-[#D4AF37] bg-[#1A2940] text-[#D4AF37]'
                            : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
