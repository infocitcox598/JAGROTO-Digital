import React from 'react';
import type { AnchorPreset, GraphicPosition } from '../../types/studio';

interface PositionControlProps {
  label?: string;
  value: GraphicPosition;
  onChange: (pos: GraphicPosition) => void;
}

const ANCHORS: { id: AnchorPreset; label: string }[] = [
  { id: 'top-left', label: 'উপরে বামে' },
  { id: 'top-center', label: 'উপরে মাঝে' },
  { id: 'top-right', label: 'উপরে ডানে' },
  { id: 'bottom-left', label: 'নিচে বামে' },
  { id: 'bottom-center', label: 'নিচে মাঝে' },
  { id: 'bottom-right', label: 'নিচে ডানে' },
];

export const PositionControl: React.FC<PositionControlProps> = ({
  label = 'অবস্থান (Position)',
  value,
  onChange,
}) => {
  return (
    <div className="space-y-2.5 pt-2 border-t border-[#24354F]">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#AAB6C5] font-medium">{label}</span>
        <button
          type="button"
          onClick={() => onChange({ ...value, anchor: 'custom' })}
          className={`text-[11px] font-medium cursor-pointer ${
            value.anchor === 'custom' ? 'text-[#D4AF37]' : 'text-[#AAB6C5] hover:text-white'
          }`}
        >
          কাস্টম X/Y
        </button>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {ANCHORS.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => onChange({ ...value, anchor: a.id })}
            className={`rounded-md border py-2 px-1 text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap truncate ${
              value.anchor === a.id
                ? 'border-[#D4AF37] bg-[#1A2940] text-[#D4AF37]'
                : 'border-[#24354F] bg-[#0B1120] text-[#AAB6C5] hover:text-white'
            }`}
          >
            {a.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 pt-1">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#AAB6C5]">
            <span>X (%)</span>
            <span className="font-mono tabular-nums text-white">{value.x}%</span>
          </div>
          <input
            type="range"
            min={4}
            max={96}
            value={value.x}
            onChange={(e) =>
              onChange({ anchor: 'custom', x: Number(e.target.value), y: value.y })
            }
            className="studio-slider w-full"
          />
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#AAB6C5]">
            <span>Y (%)</span>
            <span className="font-mono tabular-nums text-white">{value.y}%</span>
          </div>
          <input
            type="range"
            min={4}
            max={94}
            value={value.y}
            onChange={(e) =>
              onChange({ anchor: 'custom', x: value.x, y: Number(e.target.value) })
            }
            className="studio-slider w-full"
          />
        </div>
      </div>
    </div>
  );
};
