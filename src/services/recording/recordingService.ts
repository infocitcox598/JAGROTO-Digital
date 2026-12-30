export interface RecordingQualityPreset {
  id: 'high' | 'standard' | 'compact';
  labelBn: string;
  resolution: '1920x1080' | '1280x720' | '854x480';
  videoBitsPerSecond: number;
  audioBitsPerSecond: number;
}

export const RECORDING_QUALITY_PRESETS: RecordingQualityPreset[] = [
  {
    id: 'high',
    labelBn: 'উচ্চ মান (1080p · 5 Mbps)',
    resolution: '1920x1080',
    videoBitsPerSecond: 5_000_000,
    audioBitsPerSecond: 192_000,
  },
  {
    id: 'standard',
    labelBn: 'স্ট্যান্ডার্ড (720p · 3 Mbps)',
    resolution: '1280x720',
    videoBitsPerSecond: 3_000_000,
    audioBitsPerSecond: 128_000,
  },
  {
    id: 'compact',
    labelBn: 'কম্প্যাক্ট (480p · 1.5 Mbps)',
    resolution: '854x480',
    videoBitsPerSecond: 1_500_000,
    audioBitsPerSecond: 96_000,
  },
];

export function isRecordingSupported(): boolean {
  return typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined';
}

export function getSupportedRecordingMimeTypes(): string[] {
  if (!isRecordingSupported()) return [];
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=h264,opus',
    'video/webm',
    'video/mp4',
  ];
  return candidates.filter((type) => {
    try {
      return MediaRecorder.isTypeSupported(type);
    } catch {
      return false;
    }
  });
}

export function getSupportedRecordingMimeType(): string {
  return getSupportedRecordingMimeTypes()[0] || '';
}

export function getExtensionFromMime(mimeType: string): string {
  if (mimeType.includes('mp4')) return 'mp4';
  return 'webm';
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
