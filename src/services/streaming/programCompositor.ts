import type {
  ChromaConfig,
  ClockToken,
  GraphicPosition,
  GraphicsConfig,
  SceneItem,
  TransitionType,
} from '../../types/studio';
import {
  formatStudioDate,
  formatStudioDay,
  formatStudioTime,
  hexToRgba,
} from '../../utils/dhakaTime';
import { resolutionToDims } from '../../utils/format';

export interface ProgramRenderSnapshot {
  programScene: SceneItem;
  outgoingScene: SceneItem | null;
  transitionType: TransitionType;
  transitionStartMs: number;
  transitionDurationMs: number;
  graphics: GraphicsConfig;
  chroma: ChromaConfig;
  cameraStreams: Record<string, MediaStream>;
  fallbackStream: MediaStream | null;
  mirrorCamera: boolean;
  micMuted: boolean;
  mainMicVolume: number; // 0..100
  masterVolume: number; // 0..100
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLVideoElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  mirror = false
) {
  const sw =
    source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const sh =
    source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (!sw || !sh) return;

  const srcRatio = sw / sh;
  const dstRatio = dw / dh;
  let sx = 0;
  let sy = 0;
  let sWidth = sw;
  let sHeight = sh;

  if (srcRatio > dstRatio) {
    sWidth = sh * dstRatio;
    sx = (sw - sWidth) / 2;
  } else {
    sHeight = sw / dstRatio;
    sy = (sh - sHeight) / 2;
  }

  ctx.save();
  if (mirror) {
    ctx.translate(dx + dw, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(source, sx, sy, sWidth, sHeight, 0, 0, dw, dh);
  } else {
    ctx.drawImage(source, sx, sy, sWidth, sHeight, dx, dy, dw, dh);
  }
  ctx.restore();
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').padEnd(6, '0').slice(0, 6);
  const n = parseInt(clean, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function resolveBoxOrigin(
  pos: GraphicPosition,
  cw: number,
  ch: number,
  boxW: number,
  boxH: number,
  bottomClearance: number
): { x: number; y: number } {
  const padX = Math.round(cw * 0.03);
  const padY = Math.round(ch * 0.03);
  const bottomY = ch - padY - bottomClearance - boxH;

  if (pos.anchor === 'custom') {
    const cx = (Math.max(2, Math.min(98, pos.x)) / 100) * cw;
    const cy = (Math.max(2, Math.min(98, pos.y)) / 100) * ch;
    return { x: cx - boxW / 2, y: cy - boxH / 2 };
  }

  switch (pos.anchor) {
    case 'top-left':
      return { x: padX, y: padY };
    case 'top-center':
      return { x: (cw - boxW) / 2, y: padY };
    case 'top-right':
      return { x: cw - padX - boxW, y: padY };
    case 'bottom-left':
      return { x: padX, y: bottomY };
    case 'bottom-center':
      return { x: (cw - boxW) / 2, y: bottomY };
    case 'bottom-right':
      return { x: cw - padX - boxW, y: bottomY };
  }
}

/**
 * Dedicated Program Output broadcast compositor rendering the active PROGRAM scene
 * (background, camera, chroma key, transitions, media layers, all 12 graphics overlays,
 * and Asia/Dhaka clock) onto an HTMLCanvasElement, capturing video via captureStream()
 * and mixing audio via Web Audio API MediaStreamDestination.
 *
 * Never captures the Preview monitor or raw uncomposed camera feed.
 */
export class ProgramCompositor {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private offscreenCanvas: HTMLCanvasElement;
  private offscreenCtx: CanvasRenderingContext2D;
  private chromaCanvas: HTMLCanvasElement;
  private chromaCtx: CanvasRenderingContext2D;

  private imageCache = new Map<string, HTMLImageElement>();
  private videoCache = new Map<string, HTMLVideoElement>();
  private cameraVideoEls = new Map<string, HTMLVideoElement>();

  private rafId: number | null = null;
  private running = false;
  private snapshot: ProgramRenderSnapshot | null = null;
  private lastFrameTs = 0;
  private targetFps = 30;
  private tickerOffset = 0;

  private audioCtx: AudioContext | null = null;
  private audioDest: MediaStreamAudioDestinationNode | null = null;
  private audioSourceNode: MediaStreamAudioSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private analyserBuffer: Uint8Array<ArrayBuffer> | null = null;
  private currentAudioTrackId: string | null = null;

  private outputStream: MediaStream | null = null;
  private frameCount = 0;
  private fpsMeasured = 0;
  private fpsWindowStart = performance.now();

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1280;
    this.canvas.height = 720;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is not available in this browser.');
    this.ctx = ctx;

    this.offscreenCanvas = document.createElement('canvas');
    this.offscreenCanvas.width = 1280;
    this.offscreenCanvas.height = 720;
    this.offscreenCtx = this.offscreenCanvas.getContext('2d')!;

    this.chromaCanvas = document.createElement('canvas');
    this.chromaCanvas.width = 640;
    this.chromaCanvas.height = 360;
    this.chromaCtx = this.chromaCanvas.getContext('2d', { willReadFrequently: true })!;
  }

  public getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  public getMeasuredFps(): number {
    return this.fpsMeasured;
  }

  public setOutputFormat(
    resolution: '1920x1080' | '1280x720' | '854x480',
    fps: 24 | 30 | 60
  ): void {
    const { width, height } = resolutionToDims(resolution);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.offscreenCanvas.width = width;
      this.offscreenCanvas.height = height;
    }
    this.targetFps = fps;
  }

  public updateSnapshot(snapshot: ProgramRenderSnapshot): void {
    this.snapshot = snapshot;
    this.syncAudioGraph(snapshot);
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastFrameTs = performance.now();
    this.fpsWindowStart = performance.now();
    this.frameCount = 0;

    const loop = (now: number) => {
      if (!this.running) return;
      const minDelta = 1000 / Math.max(15, this.targetFps);
      const elapsed = now - this.lastFrameTs;
      if (elapsed >= minDelta - 2) {
        this.lastFrameTs = now;
        this.renderFrame(now, elapsed);
        this.frameCount++;
        const winElapsed = now - this.fpsWindowStart;
        if (winElapsed >= 1000) {
          this.fpsMeasured = Math.round((this.frameCount * 1000) / winElapsed);
          this.frameCount = 0;
          this.fpsWindowStart = now;
        }
      }
      this.rafId = window.requestAnimationFrame(loop);
    };

    this.rafId = window.requestAnimationFrame(loop);
  }

  public captureProgramStream(): MediaStream {
    this.start();
    if (!('captureStream' in this.canvas)) {
      throw new Error('এই ব্রাউজারটি Canvas.captureStream() সমর্থন করে না।');
    }

    const canvasStream = this.canvas.captureStream(this.targetFps);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    // Attach mixed Web Audio API destination track (creates silent bus if no mic yet so SDP stays stable)
    this.ensureAudioContext();
    if (this.audioDest) {
      tracks.push(...this.audioDest.stream.getAudioTracks());
    }

    this.outputStream = new MediaStream(tracks);
    return this.outputStream;
  }

  /**
   * Returns a dedicated MediaStream of the actual PROGRAM output (video + mixed audio)
   * suitable for browser MediaRecorder local recording without altering other active consumers.
   */
  public createRecordingStream(): MediaStream {
    this.start();
    if (!('captureStream' in this.canvas)) {
      throw new Error('এই ব্রাউজারটি Canvas.captureStream() সমর্থন করে না।');
    }

    const canvasStream = this.canvas.captureStream(this.targetFps);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    this.ensureAudioContext();
    if (this.audioDest) {
      for (const audioTrack of this.audioDest.stream.getAudioTracks()) {
        tracks.push(audioTrack.clone());
      }
    }

    return new MediaStream(tracks);
  }

  /**
   * Returns real-time audio master RMS level (0..100) from the Web Audio AnalyserNode.
   */
  public getAudioLevel(): number {
    if (!this.analyserNode || !this.analyserBuffer) return 0;
    this.analyserNode.getByteTimeDomainData(this.analyserBuffer);
    let sumSq = 0;
    for (let i = 0; i < this.analyserBuffer.length; i++) {
      const norm = (this.analyserBuffer[i] - 128) / 128;
      sumSq += norm * norm;
    }
    const rms = Math.sqrt(sumSq / this.analyserBuffer.length);
    return Math.min(100, Math.round(rms * 240));
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.outputStream?.getTracks().forEach((t) => t.stop());
    this.outputStream = null;
  }

  public destroy(): void {
    this.stop();
    this.cameraVideoEls.forEach((v) => {
      v.pause();
      v.srcObject = null;
    });
    this.cameraVideoEls.clear();
    this.videoCache.forEach((v) => {
      v.pause();
      v.removeAttribute('src');
      v.load();
    });
    this.videoCache.clear();
    this.imageCache.clear();
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
      this.audioDest = null;
      this.audioSourceNode = null;
      this.gainNode = null;
      this.analyserNode = null;
      this.analyserBuffer = null;
    }
  }

  private ensureAudioContext(): void {
    if (this.audioCtx) {
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.audioCtx = new AudioCtx();
    this.audioDest = this.audioCtx.createMediaStreamDestination();
    this.gainNode = this.audioCtx.createGain();
    this.gainNode.gain.value = 1;
    this.analyserNode = this.audioCtx.createAnalyser();
    this.analyserNode.fftSize = 256;
    this.analyserBuffer = new Uint8Array(new ArrayBuffer(this.analyserNode.fftSize));
    this.gainNode.connect(this.analyserNode);
    this.analyserNode.connect(this.audioDest);

    // Keep-alive ultra-low silence oscillator so browsers emit valid Opus audio frames even when mic is muted
    const silentOsc = this.audioCtx.createOscillator();
    const silentGain = this.audioCtx.createGain();
    silentGain.gain.value = 0.00001;
    silentOsc.connect(silentGain);
    silentGain.connect(this.audioDest);
    silentOsc.start();
  }

  private syncAudioGraph(snapshot: ProgramRenderSnapshot): void {
    if (!this.audioCtx || !this.gainNode) return;
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }

    const effectiveGain = snapshot.micMuted
      ? 0
      : (snapshot.mainMicVolume / 100) * (snapshot.masterVolume / 100);
    this.gainNode.gain.setTargetAtTime(effectiveGain, this.audioCtx.currentTime, 0.05);

    const activeCamId =
      snapshot.programScene.layers?.find((l) => l.kind === 'camera')?.cameraSourceId ||
      snapshot.programScene.cameraSourceId ||
      'cam-main';
    const stream =
      snapshot.cameraStreams[activeCamId] ||
      (activeCamId === 'cam-main' ? snapshot.fallbackStream : null);
    const audioTrack = stream?.getAudioTracks()[0] || null;
    const nextTrackId = audioTrack?.id || null;

    if (nextTrackId !== this.currentAudioTrackId) {
      if (this.audioSourceNode) {
        try {
          this.audioSourceNode.disconnect();
        } catch {
          // Ignore
        }
        this.audioSourceNode = null;
      }
      if (stream && audioTrack) {
        try {
          this.audioSourceNode = this.audioCtx.createMediaStreamSource(stream);
          this.audioSourceNode.connect(this.gainNode);
        } catch {
          this.audioSourceNode = null;
        }
      }
      this.currentAudioTrackId = nextTrackId;
    }
  }

  private getImage(url: string): HTMLImageElement | null {
    if (!url) return null;
    let img = this.imageCache.get(url);
    if (!img) {
      img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = url;
      this.imageCache.set(url, img);
    }
    return img.complete && img.naturalWidth > 0 ? img : null;
  }

  private getMediaVideo(url: string): HTMLVideoElement | null {
    if (!url) return null;
    let vid = this.videoCache.get(url);
    if (!vid) {
      vid = document.createElement('video');
      vid.src = url;
      vid.muted = true;
      vid.loop = true;
      vid.playsInline = true;
      vid.crossOrigin = 'anonymous';
      vid.play().catch(() => {});
      this.videoCache.set(url, vid);
    }
    return vid.readyState >= 2 ? vid : null;
  }

  private getCameraVideo(key: string, stream: MediaStream | null): HTMLVideoElement | null {
    if (!stream) return null;
    let vid = this.cameraVideoEls.get(key);
    if (!vid) {
      vid = document.createElement('video');
      vid.muted = true;
      vid.playsInline = true;
      vid.autoplay = true;
      this.cameraVideoEls.set(key, vid);
    }
    if (vid.srcObject !== stream) {
      vid.srcObject = stream;
      vid.play().catch(() => {});
    }
    return vid.readyState >= 2 ? vid : null;
  }

  private renderSceneOnto(
    ctx: CanvasRenderingContext2D,
    scene: SceneItem,
    snapshot: ProgramRenderSnapshot,
    cw: number,
    ch: number
  ): void {
    ctx.fillStyle = '#070B14';
    ctx.fillRect(0, 0, cw, ch);

    // 1. Background image
    const bgImg = this.getImage(scene.backgroundUrl);
    if (bgImg) {
      drawCoverImage(ctx, bgImg, 0, 0, cw, ch, false);
    }

    // 2. Active scene camera feed (with optional chroma key composition!)
    const camLayer = scene.layers?.find((l) => l.kind === 'camera');
    const activeCamId = camLayer?.cameraSourceId || scene.cameraSourceId || 'cam-main';
    const camStream =
      snapshot.cameraStreams[activeCamId] ||
      (activeCamId === 'cam-main' ? snapshot.fallbackStream : null);
    const showCam = camLayer ? camLayer.visible : scene.showCamera;

    if (showCam && camStream) {
      const camVid = this.getCameraVideo(activeCamId, camStream);
      if (camVid) {
        if (snapshot.chroma.enabled) {
          this.drawChromaKeyedVideo(ctx, camVid, cw, ch, snapshot.chroma, snapshot.mirrorCamera);
        } else {
          drawCoverImage(ctx, camVid, 0, 0, cw, ch, snapshot.mirrorCamera);
        }
      }
    }

    // 3. Extra composed image / video layers
    const extraMedia = (scene.layers || []).filter(
      (l) => l.visible && (l.kind === 'image' || l.kind === 'video') && l.sourceUrl
    );
    for (const layer of extraMedia) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
      const lx = (layer.x / 100) * cw;
      const ly = (layer.y / 100) * ch;
      const lw = (layer.width / 100) * cw;
      const lh = (layer.height / 100) * ch;
      if (layer.kind === 'video' && layer.sourceUrl) {
        const vid = this.getMediaVideo(layer.sourceUrl);
        if (vid) drawCoverImage(ctx, vid, lx, ly, lw, lh, false);
      } else if (layer.sourceUrl) {
        const img = this.getImage(layer.sourceUrl);
        if (img) drawCoverImage(ctx, img, lx, ly, lw, lh, false);
      }
      ctx.restore();
    }

    // 4. Subtle vignette scrim for graphics readability
    const grad = ctx.createLinearGradient(0, 0, 0, ch);
    grad.addColorStop(0, 'rgba(0,0,0,0.28)');
    grad.addColorStop(0.5, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.68)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);

    // 5. Scene-specific graphics overlays (same 12 toggles as Graphics Studio & Program monitor)
    if (!scene.showGraphics) return;

    const g = snapshot.graphics;
    const vis = { ...g.visibility, ...(scene.graphicsVisibility || {}) };
    const scale = cw / 1280;
    const fontFamily = `"${g.fontFamily}", "Hind Siliguri", sans-serif`;

    const tickerHeight = vis.newsTicker ? Math.round(g.tickerHeight * scale * 1.4) : 0;
    const bannerClearance =
      tickerHeight + (vis.breakingBanner || vis.headlineBar ? Math.round(58 * scale) : 0);

    // Channel Logo
    if (vis.channelLogo) {
      const text = g.logoText || 'JAGROTO Digital';
      const fontSize = Math.round(Math.max(12, g.logoSize * 1.45) * scale);
      ctx.font = `700 ${fontSize}px ${fontFamily}`;
      const tw = ctx.measureText(text).width;
      const bw = tw + Math.round(44 * scale);
      const bh = Math.round(40 * scale);
      const { x, y } = resolveBoxOrigin(g.logoPosition, cw, ch, bw, bh, tickerHeight);

      ctx.fillStyle = 'rgba(11, 17, 32, 0.88)';
      ctx.fillRect(x, y, bw, bh);
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.65)';
      ctx.lineWidth = Math.max(1, scale);
      ctx.strokeRect(x, y, bw, bh);

      ctx.fillStyle = '#E31B23';
      ctx.beginPath();
      ctx.arc(x + 16 * scale, y + bh / 2, 5 * scale, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(text, x + 29 * scale, y + bh / 2 + 1);
    }

    // Asia/Dhaka Date / Time / Day Overlays
    const now = new Date();
    const dateStr = formatStudioDate(now, g.date);
    const timeStr = formatStudioTime(now, g.time);
    const dayStr = formatStudioDay(now, g.day);

    const drawTextBadge = (
      text: string,
      pos: GraphicPosition,
      fontSizePx: number,
      textColor: string,
      bgColor: string,
      bgOpacity: number,
      borderColor: string,
      borderWidth: number,
      padX: number,
      padY: number,
      bold = false
    ) => {
      const fs = Math.round(fontSizePx * scale * 1.45);
      ctx.font = `${bold ? '700' : '500'} ${fs}px ${fontFamily}`;
      const tw = ctx.measureText(text).width;
      const px = Math.round(padX * scale * 1.4);
      const py = Math.round(padY * scale * 1.4);
      const bw = tw + px * 2;
      const bh = fs + py * 2;
      const { x, y } = resolveBoxOrigin(pos, cw, ch, bw, bh, tickerHeight);

      ctx.fillStyle = hexToRgba(bgColor, bgOpacity);
      ctx.fillRect(x, y, bw, bh);
      if (borderWidth > 0) {
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = borderWidth * scale;
        ctx.strokeRect(x, y, bw, bh);
      }
      ctx.fillStyle = textColor;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(text, x + px, y + bh / 2 + 1);
    };

    if (g.clockCombo.mode === 'combined') {
      const map: Record<ClockToken, string> = { day: dayStr, date: dateStr, time: timeStr };
      const visMap: Record<ClockToken, boolean> = {
        day: vis.dayName,
        date: vis.date,
        time: vis.time,
      };
      const parts = g.clockCombo.order.filter((t) => visMap[t]).map((t) => map[t]);
      if (parts.length > 0) {
        drawTextBadge(
          parts.join(g.clockCombo.separator || ' | '),
          g.clockCombo.position,
          g.clockCombo.fontSize,
          g.clockCombo.textColor,
          g.clockCombo.bgColor,
          g.clockCombo.bgOpacity,
          g.clockCombo.borderColor,
          g.clockCombo.borderWidth,
          g.clockCombo.paddingX,
          g.clockCombo.paddingY,
          true
        );
      }
    } else {
      if (vis.dayName) {
        drawTextBadge(
          dayStr, g.day.position, g.day.fontSize, g.day.textColor, g.day.bgColor,
          g.day.bgOpacity, g.day.borderColor, g.day.borderWidth, g.day.paddingX, g.day.paddingY
        );
      }
      if (vis.date) {
        drawTextBadge(
          dateStr, g.date.position, g.date.fontSize, g.date.textColor, g.date.bgColor,
          g.date.bgOpacity, g.date.borderColor, g.date.borderWidth, g.date.paddingX, g.date.paddingY
        );
      }
      if (vis.time) {
        drawTextBadge(
          timeStr, g.time.position, g.time.fontSize, g.time.textColor, g.time.bgColor,
          g.time.bgOpacity, g.time.borderColor, g.time.borderWidth, g.time.paddingX, g.time.paddingY, true
        );
      }
    }

    // Custom Text Overlay
    if (vis.customText && g.customText.trim()) {
      drawTextBadge(
        g.customText,
        g.customBox.position,
        g.customBox.fontSize,
        g.customBox.textColor,
        g.customBox.bgColor,
        g.customBox.bgOpacity,
        g.customBox.borderColor,
        g.customBox.borderWidth,
        g.customBox.paddingX,
        g.customBox.paddingY,
        true
      );
    }

    // Breaking News Banner
    if (vis.breakingBanner && g.breakingText.trim()) {
      const bw = cw * 0.92;
      const bh = Math.round(48 * scale);
      const { x, y } = resolveBoxOrigin(g.breakingPosition, cw, ch, bw, bh, tickerHeight);
      const labelFs = Math.round(16 * scale);
      ctx.font = `700 ${labelFs}px ${fontFamily}`;
      const labelText = g.breakingLabel || 'ব্রেকিং নিউজ';
      const lw = ctx.measureText(labelText).width + 32 * scale;

      ctx.fillStyle = '#E31B23';
      ctx.fillRect(x, y, lw, bh);
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText(labelText, x + lw / 2, y + bh / 2 + 1);

      ctx.fillStyle = hexToRgba(g.bgColor, 94);
      ctx.fillRect(x + lw, y, bw - lw, bh);
      ctx.strokeStyle = 'rgba(227, 27, 35, 0.8)';
      ctx.lineWidth = Math.max(1, scale);
      ctx.strokeRect(x, y, bw, bh);

      ctx.fillStyle = g.textColor;
      ctx.font = `600 ${Math.round(18 * scale)}px ${fontFamily}`;
      ctx.textAlign = 'left';
      ctx.fillText(g.breakingText, x + lw + 18 * scale, y + bh / 2 + 1, bw - lw - 32 * scale);
    }

    // Headline Bar
    if (vis.headlineBar && g.headlineText.trim()) {
      const bw = cw * 0.92;
      const bh = Math.round(46 * scale);
      const extraClear = tickerHeight + (vis.breakingBanner ? Math.round(56 * scale) : 0);
      const { x, y } = resolveBoxOrigin(g.headlinePosition, cw, ch, bw, bh, extraClear);
      ctx.fillStyle = hexToRgba(g.bgColor, 90);
      ctx.fillRect(x, y, bw, bh);
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.strokeRect(x, y, bw, bh);
      ctx.fillStyle = g.textColor;
      ctx.font = `600 ${Math.round(g.fontSize * 1.25 * scale)}px ${fontFamily}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(g.headlineText, x + 20 * scale, y + bh / 2 + 1, bw - 40 * scale);
    }

    // Lower Third
    if (vis.lowerThird) {
      const lines: { text: string; fs: number; color: string; bold: boolean }[] = [];
      if (vis.presenterName && g.presenterName.trim()) {
        lines.push({ text: g.presenterName, fs: Math.round(24 * scale), color: g.textColor, bold: true });
      }
      const subParts: string[] = [];
      if (vis.presenterDesignation && g.designation.trim()) subParts.push(g.designation);
      if (vis.locationTag && g.location.trim()) subParts.push(g.location);
      if (subParts.length > 0) {
        lines.push({ text: subParts.join(' · '), fs: Math.round(16 * scale), color: g.accentColor, bold: false });
      }
      if (g.subtitle.trim() && g.lowerThirdTemplate !== 'classic-bar') {
        lines.push({ text: g.subtitle, fs: Math.round(14 * scale), color: '#AAB6C5', bold: false });
      }

      if (lines.length > 0) {
        let maxW = 280 * scale;
        for (const l of lines) {
          ctx.font = `${l.bold ? '700' : '500'} ${l.fs}px ${fontFamily}`;
          maxW = Math.max(maxW, ctx.measureText(l.text).width);
        }
        const bw = Math.min(cw * 0.78, maxW + 44 * scale);
        const bh = lines.reduce((sum, l) => sum + l.fs + 9 * scale, 22 * scale);
        const { x, y } = resolveBoxOrigin(g.lowerThirdPosition, cw, ch, bw, bh, bannerClearance);

        ctx.fillStyle = hexToRgba(g.bgColor, g.lowerThirdTemplate === 'minimal-glass' ? 68 : 92);
        ctx.fillRect(x, y, bw, bh);
        ctx.fillStyle = g.lowerThirdTemplate === 'breaking-slate' ? '#E31B23' : g.accentColor;
        ctx.fillRect(x, y, bw, 4 * scale);

        let curY = y + 14 * scale;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        for (const l of lines) {
          ctx.font = `${l.bold ? '700' : '500'} ${l.fs}px ${fontFamily}`;
          ctx.fillStyle = l.color;
          ctx.fillText(l.text, x + 22 * scale, curY, bw - 36 * scale);
          curY += l.fs + 8 * scale;
        }
      }
    }

    // News Ticker
    if (vis.newsTicker) {
      const tickerStr =
        g.tickerMessages.length > 0
          ? g.tickerMessages.map((m) => m.text).filter(Boolean).join('   •   ')
          : g.tickerText;
      if (tickerStr.trim()) {
        const y = ch - tickerHeight;
        ctx.fillStyle = hexToRgba(g.tickerBgColor, 96);
        ctx.fillRect(0, y, cw, tickerHeight);

        const labelText = g.tickerLabel || 'শিরোনাম';
        const fs = Math.round(g.tickerFontSize * scale * 1.45);
        ctx.font = `700 ${fs}px ${fontFamily}`;
        const lw = ctx.measureText(labelText).width + 38 * scale;

        ctx.save();
        ctx.beginPath();
        ctx.rect(lw, y, cw - lw, tickerHeight);
        ctx.clip();
        ctx.fillStyle = g.tickerTextColor;
        ctx.font = `500 ${fs}px ${fontFamily}`;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        const tw = ctx.measureText(tickerStr).width;
        const span = cw - lw + tw;
        const drawX =
          g.tickerDirection === 'ltr'
            ? lw - tw + ((this.tickerOffset % span) + span) % span
            : cw - ((this.tickerOffset % span) + span) % span;
        ctx.fillText(tickerStr, drawX, y + tickerHeight / 2 + 1);
        ctx.restore();

        ctx.fillStyle = g.tickerAccentColor;
        ctx.fillRect(0, y, lw, tickerHeight);
        ctx.fillStyle = '#0B1120';
        ctx.font = `700 ${fs}px ${fontFamily}`;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.fillText(labelText, lw / 2, y + tickerHeight / 2 + 1);
      }
    }
  }

  private drawChromaKeyedVideo(
    ctx: CanvasRenderingContext2D,
    video: HTMLVideoElement,
    cw: number,
    ch: number,
    chroma: ChromaConfig,
    mirror: boolean
  ): void {
    const kw = this.chromaCanvas.width;
    const kh = this.chromaCanvas.height;
    drawCoverImage(this.chromaCtx, video, 0, 0, kw, kh, mirror);
    const frame = this.chromaCtx.getImageData(0, 0, kw, kh);
    const data = frame.data;
    const [kr, kg, kb] = hexToRgb(chroma.keyColor);
    const simThreshold = chroma.similarity * 2.2;
    const smoothRange = Math.max(8, chroma.smoothness * 1.4);
    const spillFactor = chroma.spillReduction / 100;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const dist = Math.hypot(r - kr, g - kg, b - kb);
      if (dist < simThreshold) {
        data[i + 3] = 0;
      } else if (dist < simThreshold + smoothRange) {
        data[i + 3] = Math.round(((dist - simThreshold) / smoothRange) * 255);
      } else if (spillFactor > 0 && g > r * 1.15 && g > b * 1.15) {
        data[i + 1] = Math.round(g - (g - Math.max(r, b)) * spillFactor * 0.5);
      }
    }
    this.chromaCtx.putImageData(frame, 0, 0);
    ctx.drawImage(this.chromaCanvas, 0, 0, cw, ch);
  }

  private renderFrame(now: number, elapsedMs: number): void {
    const snapshot = this.snapshot;
    if (!snapshot) return;

    const cw = this.canvas.width;
    const ch = this.canvas.height;

    // Advance continuous ticker scrolling
    if (!snapshot.graphics.tickerPaused) {
      const speedPxPerSec = (cw * 1.2) / Math.max(8, snapshot.graphics.tickerSpeed);
      this.tickerOffset += (speedPxPerSec * Math.min(elapsedMs, 100)) / 1000;
    }

    const inTransition =
      snapshot.outgoingScene &&
      snapshot.transitionType !== 'cut' &&
      now - snapshot.transitionStartMs < snapshot.transitionDurationMs;

    if (!inTransition || !snapshot.outgoingScene) {
      this.renderSceneOnto(this.ctx, snapshot.programScene, snapshot, cw, ch);
      return;
    }

    const progress = Math.max(
      0,
      Math.min(1, (now - snapshot.transitionStartMs) / Math.max(1, snapshot.transitionDurationMs))
    );

    // Draw outgoing scene first
    this.renderSceneOnto(this.ctx, snapshot.outgoingScene, snapshot, cw, ch);
    // Draw incoming scene to offscreen canvas
    this.renderSceneOnto(this.offscreenCtx, snapshot.programScene, snapshot, cw, ch);

    this.ctx.save();
    if (snapshot.transitionType === 'dissolve') {
      this.ctx.globalAlpha = progress;
      this.ctx.drawImage(this.offscreenCanvas, 0, 0);
    } else if (snapshot.transitionType === 'fade') {
      if (progress < 0.5) {
        this.ctx.fillStyle = `rgba(0,0,0,${progress * 2})`;
        this.ctx.fillRect(0, 0, cw, ch);
      } else {
        this.ctx.drawImage(this.offscreenCanvas, 0, 0);
        this.ctx.fillStyle = `rgba(0,0,0,${(1 - progress) * 2})`;
        this.ctx.fillRect(0, 0, cw, ch);
      }
    } else if (snapshot.transitionType === 'slide-left') {
      const offsetX = Math.round((1 - progress) * cw);
      this.ctx.drawImage(this.offscreenCanvas, offsetX, 0);
    } else if (snapshot.transitionType === 'slide-right') {
      const offsetX = Math.round((progress - 1) * cw);
      this.ctx.drawImage(this.offscreenCanvas, offsetX, 0);
    }
    this.ctx.restore();
  }
}
