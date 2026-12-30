import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Lock,
  Plus,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { LAYER_KIND_LABELS, PROFESSIONAL_SCENE_PRESETS } from '../../utils/scenes';
import type { GraphicElementKey, SceneItem, SceneLayerKind } from '../../types/studio';

interface SceneComposerPanelProps {
  scene: SceneItem;
}

type InspectorTab = 'layers' | 'graphics' | 'presets' | 'cameras';

const GRAPHICS_ITEMS: { key: GraphicElementKey; label: string }[] = [
  { key: 'channelLogo', label: 'চ্যানেল লোগো' },
  { key: 'date', label: 'তারিখ' },
  { key: 'time', label: 'সময়' },
  { key: 'dayName', label: 'বার' },
  { key: 'lowerThird', label: 'লোয়ার থার্ড' },
  { key: 'breakingBanner', label: 'ব্রেকিং নিউজ ব্যানার' },
  { key: 'newsTicker', label: 'নিউজ টিকার' },
  { key: 'headlineBar', label: 'হেডলাইন বার' },
  { key: 'presenterName', label: 'উপস্থাপকের নাম' },
  { key: 'presenterDesignation', label: 'উপস্থাপকের পদবি' },
  { key: 'locationTag', label: 'লোকেশন ট্যাগ' },
  { key: 'customText', label: 'কাস্টম টেক্সট' },
];

export const SceneComposerPanel: React.FC<SceneComposerPanelProps> = ({ scene }) => {
  const {
    graphics,
    mediaAssets,
    cameraSources,
    enableCameraSource,
    disableCameraSource,
    addSceneLayer,
    updateSceneLayer,
    removeSceneLayer,
    reorderSceneLayer,
    toggleSceneGraphicsVisibility,
    applyScenePresetToScene,
    updateScene,
  } = useStudio();

  const [tab, setTab] = useState<InspectorTab>('layers');
  const [newLayerKind, setNewLayerKind] = useState<SceneLayerKind>('image');
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);

  const layers = scene.layers || [];
  const selectedLayer = layers.find((l) => l.id === selectedLayerId) || null;
  const effectiveVis = { ...graphics.visibility, ...(scene.graphicsVisibility || {}) };

  const mediaImages = mediaAssets.filter((m) => m.url && m.kind !== 'video');
  const mediaVideos = mediaAssets.filter((m) => m.url && m.kind === 'video');

  return (
    <div className="rounded-xl border border-[#24354F] bg-[#111C2E] overflow-hidden">
      <div className="flex overflow-x-auto border-b border-[#24354F] bg-[#0B1120]/70">
        {(
          [
            { id: 'layers', label: 'লেয়ার কম্পোজার' },
            { id: 'graphics', label: 'সিন গ্রাফিক্স' },
            { id: 'presets', label: 'সিন প্রিসেট' },
            { id: 'cameras', label: 'মাল্টি-ক্যামেরা' },
          ] as { id: InspectorTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-3 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border-b-2 transition-colors min-h-[44px] ${
              tab === t.id
                ? 'border-[#D4AF37] text-[#D4AF37] bg-[#111C2E]'
                : 'border-transparent text-[#AAB6C5] hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="p-4 sm:p-5 space-y-4">
        {/* LAYER COMPOSER */}
        {tab === 'layers' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[#AAB6C5]">
                সক্রিয় সিন: <span className="text-white font-semibold">{scene.labelBn}</span> ({layers.length}টি লেয়ার)
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={newLayerKind}
                  onChange={(e) => setNewLayerKind(e.target.value as SceneLayerKind)}
                  aria-label="লেয়ারের ধরন"
                  className="rounded-lg border border-[#24354F] bg-[#0B1120] px-2.5 py-2 text-xs text-white min-h-[38px]"
                >
                  {(Object.keys(LAYER_KIND_LABELS) as SceneLayerKind[]).map((k) => (
                    <option key={k} value={k}>
                      {LAYER_KIND_LABELS[k]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => addSceneLayer(scene.id, newLayerKind)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] px-3 py-2 text-xs font-semibold text-[#0B1120] hover:bg-[#E2BF4E] cursor-pointer min-h-[38px] whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>লেয়ার যোগ</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Layer Stack */}
              <div className="lg:col-span-6 space-y-1.5 max-h-72 overflow-y-auto pr-1">
                {layers.map((layer, idx) => {
                  const active = selectedLayer?.id === layer.id;
                  return (
                    <div
                      key={layer.id}
                      onClick={() => setSelectedLayerId(layer.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedLayerId(layer.id);
                        }
                      }}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 cursor-pointer transition-colors ${
                        active
                          ? 'border-[#D4AF37] bg-[#1A2940]'
                          : 'border-[#24354F] bg-[#0B1120] hover:border-[#3A537A]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white truncate">{layer.label}</div>
                        <div className="text-[10px] text-[#AAB6C5] font-mono tabular-nums">
                          {layer.x}%, {layer.y}% · {layer.width}×{layer.height}% · z:{idx}
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => reorderSceneLayer(scene.id, layer.id, -1)}
                          disabled={idx === 0 || layer.locked}
                          aria-label="উপরে নিন"
                          className="p-1.5 text-[#AAB6C5] hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => reorderSceneLayer(scene.id, layer.id, 1)}
                          disabled={idx === layers.length - 1 || layer.locked}
                          aria-label="নিচে নিন"
                          className="p-1.5 text-[#AAB6C5] hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateSceneLayer(scene.id, layer.id, { visible: !layer.visible })
                          }
                          aria-label="প্রদর্শন বা লুকান"
                          className={`p-1.5 cursor-pointer ${
                            layer.visible ? 'text-[#19C37D]' : 'text-[#AAB6C5]'
                          }`}
                        >
                          {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateSceneLayer(scene.id, layer.id, { locked: !layer.locked })
                          }
                          aria-label="লক বা আনলক"
                          className={`p-1.5 cursor-pointer ${
                            layer.locked ? 'text-[#D4AF37]' : 'text-[#AAB6C5]'
                          }`}
                        >
                          {layer.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          disabled={layer.locked}
                          onClick={() => removeSceneLayer(scene.id, layer.id)}
                          aria-label="লেয়ার মুছুন"
                          className="p-1.5 text-[#AAB6C5] hover:text-[#E31B23] disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Selected Layer Properties */}
              <div className="lg:col-span-6 rounded-lg border border-[#24354F] bg-[#0B1120] p-4 space-y-3">
                {!selectedLayer ? (
                  <div className="text-xs text-[#AAB6C5] py-8 text-center">
                    অবস্থান, আকার ও উৎস পরিবর্তন করতে বাম তালিকা থেকে একটি লেয়ার নির্বাচন করুন।
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white">{selectedLayer.label}</span>
                      {selectedLayer.locked && (
                        <span className="text-[11px] text-[#D4AF37]">লক করা আছে</span>
                      )}
                    </div>

                    {selectedLayer.kind === 'camera' && (
                      <div className="space-y-1">
                        <label className="text-[11px] text-[#AAB6C5]">ক্যামেরা উৎস</label>
                        <select
                          disabled={selectedLayer.locked}
                          value={selectedLayer.cameraSourceId || scene.cameraSourceId || 'cam-main'}
                          onChange={(e) => {
                            updateSceneLayer(scene.id, selectedLayer.id, { cameraSourceId: e.target.value });
                            updateScene(scene.id, { cameraSourceId: e.target.value });
                          }}
                          className="w-full rounded-md border border-[#24354F] bg-[#111C2E] px-2.5 py-2 text-xs text-white"
                        >
                          {cameraSources.map((cam) => (
                            <option key={cam.id} value={cam.id}>
                              {cam.labelBn} ({cam.status === 'connected' ? 'সংযুক্ত' : 'বন্ধ'})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {(selectedLayer.kind === 'image' || selectedLayer.kind === 'background') && (
                      <div className="space-y-1">
                        <label className="text-[11px] text-[#AAB6C5]">মিডিয়া লাইব্রেরি থেকে ছবি</label>
                        <select
                          disabled={selectedLayer.locked}
                          value={selectedLayer.sourceUrl || ''}
                          onChange={(e) => {
                            const url = e.target.value;
                            updateSceneLayer(scene.id, selectedLayer.id, { sourceUrl: url });
                            if (selectedLayer.kind === 'background') {
                              updateScene(scene.id, { backgroundUrl: url });
                            }
                          }}
                          className="w-full rounded-md border border-[#24354F] bg-[#111C2E] px-2.5 py-2 text-xs text-white"
                        >
                          {mediaImages.map((m) => (
                            <option key={m.id} value={m.url}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {selectedLayer.kind === 'video' && (
                      <div className="space-y-1">
                        <label className="text-[11px] text-[#AAB6C5]">ভিডিও ফাইল</label>
                        <select
                          disabled={selectedLayer.locked}
                          value={selectedLayer.sourceUrl || ''}
                          onChange={(e) =>
                            updateSceneLayer(scene.id, selectedLayer.id, { sourceUrl: e.target.value })
                          }
                          className="w-full rounded-md border border-[#24354F] bg-[#111C2E] px-2.5 py-2 text-xs text-white"
                        >
                          <option value="">কোনো ভিডিও নির্বাচিত নয়</option>
                          {mediaVideos.map((m) => (
                            <option key={m.id} value={m.url}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      {(
                        [
                          { k: 'x', label: 'X অবস্থান (%)' },
                          { k: 'y', label: 'Y অবস্থান (%)' },
                          { k: 'width', label: 'প্রস্থ (%)' },
                          { k: 'height', label: 'উচ্চতা (%)' },
                        ] as const
                      ).map((f) => (
                        <div key={f.k} className="space-y-1">
                          <div className="flex justify-between text-[11px] text-[#AAB6C5]">
                            <span>{f.label}</span>
                            <span className="font-mono text-white">{selectedLayer[f.k]}</span>
                          </div>
                          <input
                            type="range"
                            disabled={selectedLayer.locked}
                            min={f.k === 'width' || f.k === 'height' ? 5 : 0}
                            max={100}
                            value={selectedLayer[f.k]}
                            onChange={(e) =>
                              updateSceneLayer(scene.id, selectedLayer.id, {
                                [f.k]: Number(e.target.value),
                              })
                            }
                            className="studio-slider w-full disabled:opacity-40"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-[#AAB6C5]">
                        <span>স্বচ্ছতা (Opacity)</span>
                        <span className="font-mono text-white">{selectedLayer.opacity}%</span>
                      </div>
                      <input
                        type="range"
                        disabled={selectedLayer.locked}
                        min={10}
                        max={100}
                        value={selectedLayer.opacity}
                        onChange={(e) =>
                          updateSceneLayer(scene.id, selectedLayer.id, {
                            opacity: Number(e.target.value),
                          })
                        }
                        className="studio-slider w-full disabled:opacity-40"
                      />
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* PER-SCENE GRAPHICS VISIBILITY */}
        {tab === 'graphics' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[#AAB6C5]">
                <span className="text-white font-semibold">{scene.labelBn}</span> সিনের জন্য স্বাধীন গ্রাফিক্স ভিজিবিলিটি
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={scene.showGraphics}
                  onChange={(e) => updateScene(scene.id, { showGraphics: e.target.checked })}
                  className="accent-[#D4AF37]"
                />
                <span>সিন গ্রাফিক্স চালু</span>
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {GRAPHICS_ITEMS.map((item) => {
                const isOn = Boolean(effectiveVis[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleSceneGraphicsVisibility(scene.id, item.key)}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-xs font-medium cursor-pointer min-h-[42px] transition-colors ${
                      isOn
                        ? 'border-[#19C37D]/50 bg-[#19C37D]/10 text-white'
                        : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5]'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    <span className={isOn ? 'text-[#19C37D] font-semibold' : 'text-[#AAB6C5]/70'}>
                      {isOn ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* PROFESSIONAL SCENE PRESETS */}
        {tab === 'presets' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {PROFESSIONAL_SCENE_PRESETS.map((preset) => (
              <div
                key={preset.id}
                className="rounded-lg border border-[#24354F] bg-[#0B1120] p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-semibold text-white">{preset.labelBn}</div>
                  <p className="text-xs text-[#AAB6C5] mt-1 leading-relaxed">{preset.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => applyScenePresetToScene(scene.id, preset)}
                  className="w-full rounded-lg border border-[#D4AF37]/50 bg-[#1A2940] py-2 text-xs font-semibold text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0B1120] transition-colors cursor-pointer min-h-[40px]"
                >
                  প্রিভিউ সিনে প্রয়োগ করুন
                </button>
              </div>
            ))}
          </div>
        )}

        {/* MULTI-CAMERA QUICK SWITCHER */}
        {tab === 'cameras' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {cameraSources.map((cam) => {
              const isConnected = cam.status === 'connected';
              return (
                <div
                  key={cam.id}
                  className="rounded-lg border border-[#24354F] bg-[#0B1120] p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-white truncate">{cam.labelBn}</div>
                    <span
                      className={`text-[11px] font-medium shrink-0 ${
                        isConnected
                          ? 'text-[#19C37D]'
                          : cam.status === 'error'
                            ? 'text-[#E31B23]'
                            : 'text-[#AAB6C5]'
                      }`}
                    >
                      {isConnected
                        ? 'সংযুক্ত'
                        : cam.status === 'connecting'
                          ? 'সংযোগ হচ্ছে'
                          : cam.status === 'standby-remote'
                            ? 'প্রস্তুত (WebRTC)'
                            : cam.status === 'error'
                              ? 'ত্রুটি'
                              : 'বন্ধ'}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#AAB6C5] font-mono tabular-nums">
                    {cam.resolution} · {cam.fps} FPS
                  </div>
                  {cam.errorMessage && (
                    <div className="text-[11px] text-[#ff9398] leading-snug">{cam.errorMessage}</div>
                  )}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        isConnected ? disableCameraSource(cam.id) : void enableCameraSource(cam.id)
                      }
                      className={`flex-1 rounded-md py-2 text-[11px] font-semibold cursor-pointer min-h-[36px] ${
                        isConnected
                          ? 'bg-[#E31B23]/20 text-[#ff9398] border border-[#E31B23]/50'
                          : 'bg-[#1A2940] text-white border border-[#24354F] hover:border-[#D4AF37]'
                      }`}
                    >
                      {isConnected ? 'বন্ধ করুন' : 'চালু করুন'}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateScene(scene.id, { cameraSourceId: cam.id, showCamera: true })}
                      className="rounded-md bg-[#D4AF37]/15 border border-[#D4AF37]/40 px-2.5 py-2 text-[11px] font-semibold text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0B1120] cursor-pointer min-h-[36px] whitespace-nowrap"
                    >
                      সিনে দিন
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
