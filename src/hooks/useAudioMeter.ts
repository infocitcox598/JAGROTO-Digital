import { useEffect, useRef, useState } from 'react';

/**
 * Computes real RMS audio level (0..100) from a live MediaStream using Web Audio API.
 * Returns 0 when no audio track is active or stream is muted.
 */
export function useAudioMeter(stream: MediaStream | null, enabled: boolean): number {
  const [level, setLevel] = useState(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!stream || !enabled || stream.getAudioTracks().length === 0) {
      setLevel(0);
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      setLevel(0);
      return;
    }

    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          sum += data[i] * data[i];
        }
        const rms = Math.sqrt(sum / data.length);
        const normalized = Math.min(100, Math.round((rms / 170) * 100));
        setLevel(normalized);
        rafRef.current = window.requestAnimationFrame(tick);
      };
      tick();
    } catch {
      setLevel(0);
    }

    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      if (ctx) {
        ctx.close().catch(() => {});
      }
    };
  }, [stream, enabled]);

  return level;
}
