import React from 'react';
import { Camera, Volume2, VolumeX } from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { useAudioMeter } from '../../hooks/useAudioMeter';

export const AudioMixerPage: React.FC = () => {
  const {
    audioChannels,
    updateAudioChannel,
    masterVolume,
    setMasterVolume,
    mediaStream,
    cameraActive,
    micMuted,
    startCamera,
  } = useStudio();

  const liveMicLevel = useAudioMeter(mediaStream, cameraActive && !micMuted);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">অডিও মিক্সার</h2>
          <p className="text-sm text-[#AAB6C5] mt-0.5">
            Web Audio API এর মাধ্যমে প্রধান মাইক্রোফোনের রিয়েল-টাইম লেভেল মনিটরিং।
          </p>
        </div>
        {!cameraActive && (
          <button
            type="button"
            onClick={() => void startCamera()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#0B1120] hover:bg-[#E2BF4E] cursor-pointer min-h-[44px]"
          >
            <Camera className="w-4 h-4" />
            <span>মাইক্রোফোন সক্রিয় করুন</span>
          </button>
        )}
      </div>

      {/* Mixer Console Channels */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {audioChannels.map((ch) => {
          const isRealMic = ch.id === 'main-mic';
          const effectiveLevel =
            isRealMic && cameraActive && !ch.muted
              ? Math.round((liveMicLevel * (ch.volume / 100) * (masterVolume / 100)))
              : 0;

          return (
            <div
              key={ch.id}
              className="rounded-xl border border-[#24354F] bg-[#111C2E] p-5 flex flex-col justify-between gap-5"
            >
              <div>
                <div className="text-sm font-semibold text-white">{ch.labelBn}</div>
                <div className="text-xs text-[#AAB6C5] mt-0.5">
                  {ch.sourceActive ? 'ইনপুট সংযুক্ত' : 'উৎস সংযুক্ত নয়'}
                </div>
              </div>

              {/* Vertical Meter + Volume Slider */}
              <div className="flex items-center justify-center gap-6 py-2">
                <div className="h-40 w-4 rounded-full bg-[#0B1120] border border-[#24354F] overflow-hidden flex flex-col justify-end">
                  <div
                    className="w-full transition-all duration-100 rounded-full"
                    style={{
                      height: `${effectiveLevel}%`,
                      backgroundColor:
                        effectiveLevel > 80 ? '#E31B23' : effectiveLevel > 55 ? '#D4AF37' : '#19C37D',
                    }}
                  />
                </div>
                <div className="flex flex-col items-center gap-2">
                  <span className="text-xl font-bold font-mono tabular-nums text-white">{ch.volume}%</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={ch.volume}
                    onChange={(e) => updateAudioChannel(ch.id, { volume: Number(e.target.value) })}
                    aria-label={`${ch.labelBn} ভলিউম`}
                    className="studio-slider w-24"
                  />
                  <span className="text-[11px] font-mono tabular-nums text-[#AAB6C5]">
                    {effectiveLevel} dB%
                  </span>
                </div>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-[#24354F]">
                <button
                  type="button"
                  onClick={() => updateAudioChannel(ch.id, { muted: !ch.muted })}
                  className={`w-full inline-flex items-center justify-center gap-2 rounded-lg border py-2.5 text-xs font-semibold cursor-pointer min-h-[42px] transition-colors ${
                    ch.muted
                      ? 'border-[#E31B23]/60 bg-[#E31B23]/15 text-[#ff8a8f]'
                      : 'border-[#24354F] bg-[#1A2940] text-white hover:border-[#19C37D]'
                  }`}
                >
                  {ch.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#19C37D]" />}
                  <span>{ch.muted ? 'মিউট আছে' : 'চালু আছে'}</span>
                </button>

                <label className="flex items-center justify-between text-xs text-[#AAB6C5] cursor-pointer">
                  <span>নয়েজ রিডাকশন (প্রস্তুত)</span>
                  <input
                    type="checkbox"
                    checked={ch.noiseReduction}
                    onChange={(e) =>
                      updateAudioChannel(ch.id, { noiseReduction: e.target.checked })
                    }
                    className="accent-[#D4AF37]"
                  />
                </label>
              </div>
            </div>
          );
        })}

        {/* Master Bus */}
        <div className="rounded-xl border border-[#D4AF37]/40 bg-[#1A2940] p-5 flex flex-col justify-between gap-5">
          <div>
            <div className="text-sm font-bold text-[#D4AF37]">মাস্টার আউটপুট</div>
            <div className="text-xs text-[#AAB6C5] mt-0.5">সকল চ্যানেলের সম্মিলিত গেইন</div>
          </div>

          <div className="space-y-3 py-4 text-center">
            <div className="text-4xl font-bold font-mono tabular-nums text-white">{masterVolume}%</div>
            <input
              type="range"
              min={0}
              max={100}
              value={masterVolume}
              onChange={(e) => setMasterVolume(Number(e.target.value))}
              aria-label="মাস্টার ভলিউম"
              className="studio-slider w-full"
            />
            <div className="h-2.5 w-full rounded-full bg-[#0B1120] border border-[#24354F] overflow-hidden mt-3">
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${cameraActive && !micMuted ? Math.round((liveMicLevel * masterVolume) / 100) : 0}%`,
                  backgroundColor: '#D4AF37',
                }}
              />
            </div>
          </div>

          <div className="rounded-lg border border-[#24354F] bg-[#0B1120]/70 p-3 text-xs text-[#AAB6C5] leading-relaxed">
            এক্সটার্নাল মাইক, BGM এবং ভিডিও অডিও মিক্সিং Phase 02 Web Audio গ্রাফে যুক্ত হবে।
          </div>
        </div>
      </div>
    </div>
  );
};
