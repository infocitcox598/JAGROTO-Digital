import React from 'react';
import { AlignCenter, AlignLeft, AlignRight } from 'lucide-react';
import type { GraphicBoxStyle } from '../../types/studio';

interface BoxStyleControlProps {
  value: Omit<GraphicBoxStyle, 'position'>;
  onChange: (patch: Partial<GraphicBoxStyle>) => void;
}

export const BoxStyleControl: React.FC<BoxStyleControlProps> = ({ value, onChange }) => {
  return (
    <div className="space-y-3 pt-2 border-t border-[#24354F]">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#AAB6C5]">
            <span>ফন্ট সাইজ</span>
            <span className="font-mono tabular-nums text-white">{value.fontSize}px</span>
          </div>
          <input
            type="range"
            min={9}
            max={26}
            value={value.fontSize}
            onChange={(e) => onChange({ fontSize: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#AAB6C5]">
            <span>স্বচ্ছতা (Opacity)</span>
            <span className="font-mono tabular-nums text-white">{value.bgOpacity}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={value.bgOpacity}
            onChange={(e) => onChange({ bgOpacity: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="space-y-1">
          <label className="text-[11px] text-[#AAB6C5] block">টেক্সট</label>
          <input
            type="color"
            value={value.textColor}
            onChange={(e) => onChange({ textColor: e.target.value })}
            className="h-9 w-full rounded-md border border-[#24354F] bg-[#0B1120] cursor-pointer"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] text-[#AAB6C5] block">ব্যাকগ্রাউন্ড</label>
          <input
            type="color"
            value={value.bgColor}
            onChange={(e) => onChange({ bgColor: e.target.value })}
            className="h-9 w-full rounded-md border border-[#24354F] bg-[#0B1120] cursor-pointer"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] text-[#AAB6C5] block">বর্ডার</label>
          <input
            type="color"
            value={value.borderColor}
            onChange={(e) => onChange({ borderColor: e.target.value })}
            className="h-9 w-full rounded-md border border-[#24354F] bg-[#0B1120] cursor-pointer"
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#AAB6C5]">
            <span>প্যাডিং X</span>
            <span className="font-mono text-white">{value.paddingX}</span>
          </div>
          <input
            type="range"
            min={0}
            max={28}
            value={value.paddingX}
            onChange={(e) => onChange({ paddingX: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#AAB6C5]">
            <span>প্যাডিং Y</span>
            <span className="font-mono text-white">{value.paddingY}</span>
          </div>
          <input
            type="range"
            min={0}
            max={20}
            value={value.paddingY}
            onChange={(e) => onChange({ paddingY: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#AAB6C5]">
            <span>বর্ডার (px)</span>
            <span className="font-mono text-white">{value.borderWidth}</span>
          </div>
          <input
            type="range"
            min={0}
            max={4}
            value={value.borderWidth}
            onChange={(e) => onChange({ borderWidth: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-[11px] text-[#AAB6C5]">অ্যালাইনমেন্ট</span>
        <div className="inline-flex rounded-md border border-[#24354F] bg-[#0B1120] p-0.5">
          {(
            [
              { id: 'left', icon: AlignLeft },
              { id: 'center', icon: AlignCenter },
              { id: 'right', icon: AlignRight },
            ] as const
          ).map(({ id, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onChange({ align: id })}
              aria-label={`Align ${id}`}
              className={`p-1.5 rounded cursor-pointer ${
                value.align === id ? 'bg-[#1A2940] text-[#D4AF37]' : 'text-[#AAB6C5]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
