import React, { useEffect, useRef } from 'react';
import { Camera, Sparkles } from 'lucide-react';
import { useStudio } from '../../context/StudioContext';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const ChromaKeyPage: React.FC = () => {
  const { chroma, updateChroma, mediaStream, cameraActive, startCamera, mediaAssets } = useStudio();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);

  const backgrounds = mediaAssets.filter(
    (m) => (m.kind === 'background' || m.kind === 'image') && m.url
  );

  // Real-time Canvas chroma key processor when camera stream & enabled are active
  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    if (!cameraActive || !mediaStream) {
      video.srcObject = null;
      return;
    }

    video.srcObject = mediaStream;
    video.play().catch(() => {});

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const bgImg = new Image();
    bgImg.crossOrigin = 'anonymous';
    bgImg.src = chroma.backgroundUrl;
    bgImgRef.current = bgImg;

    let rafId = 0;
    const [kr, kg, kb] = hexToRgb(chroma.keyColor);
    const simThreshold = chroma.similarity * 2.2;
    const smoothRange = Math.max(8, chroma.smoothness * 1.4);
    const spillFactor = chroma.spillReduction / 100;

    const render = () => {
      if (video.readyState >= 2) {
        const w = 640;
        const h = 360;
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;

        if (!chroma.enabled) {
          ctx.drawImage(video, 0, 0, w, h);
        } else {
          ctx.drawImage(video, 0, 0, w, h);
          const frame = ctx.getImageData(0, 0, w, h);
          const data = frame.data;

          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const dist = Math.hypot(r - kr, g - kg, b - kb);

            if (dist < simThreshold) {
              data[i + 3] = 0;
            } else if (dist < simThreshold + smoothRange) {
              const alpha = (dist - simThreshold) / smoothRange;
              data[i + 3] = Math.round(alpha * 255);
              if (spillFactor > 0 && g > r && g > b) {
                data[i + 1] = Math.round(g - (g - Math.max(r, b)) * spillFactor);
              }
            } else if (spillFactor > 0 && g > r * 1.15 && g > b * 1.15) {
              data[i + 1] = Math.round(g - (g - Math.max(r, b)) * spillFactor * 0.5);
            }
          }

          ctx.putImageData(frame, 0, 0);
          if (bgImgRef.current?.complete && bgImgRef.current.naturalWidth > 0) {
            ctx.globalCompositeOperation = 'destination-over';
            ctx.drawImage(bgImgRef.current, 0, 0, w, h);
            ctx.globalCompositeOperation = 'source-over';
          }
        }
      }
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [cameraActive, mediaStream, chroma]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">ক্রোমা কি (গ্রিন স্ক্রিন)</h2>
          <p className="text-sm text-[#AAB6C5] mt-0.5">
            সক্রিয় ক্যামেরা ফিডের সাথে HTML5 Canvas রিয়েল-টাইম ক্রোমা কি প্রক্রিয়াকরণ।
          </p>
        </div>

        <button
          type="button"
          onClick={() => updateChroma({ enabled: !chroma.enabled })}
          className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold cursor-pointer min-h-[44px] ${
            chroma.enabled
              ? 'border-[#19C37D]/60 bg-[#19C37D]/15 text-[#19C37D]'
              : 'border-[#24354F] bg-[#1A2940] text-white hover:border-[#D4AF37]'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>{chroma.enabled ? 'ক্রোমা কি চালু' : 'ক্রোমা কি চালু করুন'}</span>
        </button>
      </div>

      <video ref={videoRef} muted playsInline className="hidden" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 rounded-xl border border-[#24354F] bg-[#111C2E] p-4 space-y-3">
          <div className="relative aspect-video overflow-hidden rounded-lg border border-[#24354F] bg-[#070B14]">
            {cameraActive ? (
              <canvas ref={canvasRef} className="h-full w-full object-cover" />
            ) : (
              <>
                <img
                  src={chroma.backgroundUrl}
                  alt="Chroma virtual background"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center p-6 text-center gap-3">
                  <div className="text-sm font-semibold text-white">
                    ক্রোমা কি প্রিভিউর জন্য ক্যামেরা চালু করুন
                  </div>
                  <p className="text-xs text-[#AAB6C5] max-w-sm">
                    ক্যামেরা চালু না থাকলে শুধুমাত্র নির্বাচিত ভার্চুয়াল ব্যাকগ্রাউন্ড প্রদর্শিত হচ্ছে।
                  </p>
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#0B1120] hover:bg-[#E2BF4E] cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>ক্যামেরা চালু করুন</span>
                  </button>
                </div>
              </>
            )}
          </div>
          <div className="text-xs text-[#AAB6C5] flex items-center justify-between">
            <span>
              ইঞ্জিন: Canvas 2D Chroma Processor {chroma.enabled && cameraActive ? '· সক্রিয়' : '· স্ট্যান্ডবাই'}
            </span>
            <span className="font-mono">640×360 প্রসেসিং</span>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl border border-[#24354F] bg-[#111C2E] p-5 space-y-5">
          <div className="space-y-1.5">
            <label className="text-xs text-[#AAB6C5] block">কি কালার (Key Color)</label>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={chroma.keyColor}
                onChange={(e) => updateChroma({ keyColor: e.target.value })}
                className="h-10 w-16 rounded-lg border border-[#24354F] bg-[#0B1120] cursor-pointer"
              />
              <span className="text-sm font-mono text-white">{chroma.keyColor.toUpperCase()}</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[#AAB6C5]">
              <span>সিমিলারিটি (Similarity)</span>
              <span className="font-mono tabular-nums">{chroma.similarity}%</span>
            </div>
            <input
              type="range"
              min={5}
              max={85}
              value={chroma.similarity}
              onChange={(e) => updateChroma({ similarity: Number(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[#AAB6C5]">
              <span>স্মুথনেস (Smoothness)</span>
              <span className="font-mono tabular-nums">{chroma.smoothness}%</span>
            </div>
            <input
              type="range"
              min={1}
              max={60}
              value={chroma.smoothness}
              onChange={(e) => updateChroma({ smoothness: Number(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[#AAB6C5]">
              <span>স্পিল রিডাকশন (Spill Reduction)</span>
              <span className="font-mono tabular-nums">{chroma.spillReduction}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={chroma.spillReduction}
              onChange={(e) => updateChroma({ spillReduction: Number(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>

          <div className="space-y-2 pt-2 border-t border-[#24354F]">
            <label className="text-xs text-[#AAB6C5] block">ভার্চুয়াল ব্যাকগ্রাউন্ড</label>
            <div className="grid grid-cols-2 gap-2">
              {backgrounds.slice(0, 4).map((bg) => (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() => bg.url && updateChroma({ backgroundUrl: bg.url })}
                  className={`relative aspect-video overflow-hidden rounded-lg border cursor-pointer ${
                    chroma.backgroundUrl === bg.url ? 'border-[#D4AF37]' : 'border-[#24354F]'
                  }`}
                >
                  <img src={bg.url} alt={bg.name} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
