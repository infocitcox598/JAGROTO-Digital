import type { CameraSettings } from '../../types/studio';
import { resolutionToDims } from '../../utils/format';

export interface MediaDeviceLists {
  videoInputs: MediaDeviceInfo[];
  audioInputs: MediaDeviceInfo[];
}

export function isMediaDevicesSupported(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

export async function enumerateStudioDevices(): Promise<MediaDeviceLists> {
  if (!navigator.mediaDevices?.enumerateDevices) {
    return { videoInputs: [], audioInputs: [] };
  }
  const all = await navigator.mediaDevices.enumerateDevices();
  return {
    videoInputs: all.filter((d) => d.kind === 'videoinput'),
    audioInputs: all.filter((d) => d.kind === 'audioinput'),
  };
}

export function formatCameraError(err: unknown): string {
  if (!(err instanceof Error)) {
    return 'ক্যামেরা চালু করতে অজানা সমস্যা হয়েছে।';
  }
  switch (err.name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'ক্যামেরা বা মাইক্রোফোন ব্যবহারের অনুমতি প্রত্যাখ্যান করা হয়েছে। ব্রাউজার সেটিংস থেকে অনুমতি দিন।';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'কোনো ক্যামেরা বা মাইক্রোফোন ডিভাইস পাওয়া যায়নি।';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'ক্যামেরাটি অন্য কোনো অ্যাপ্লিকেশন ব্যবহার করছে। অনুগ্রহ করে সেটি বন্ধ করুন।';
    case 'OverconstrainedError':
      return 'নির্বাচিত রেজোলিউশন বা FPS এই ক্যামেরায় সমর্থিত নয়। অন্য অপশন চেষ্টা করুন।';
    default:
      return err.message || 'ক্যামেরা চালু করা সম্ভব হয়নি।';
  }
}

export async function requestCameraStream(settings: CameraSettings): Promise<MediaStream> {
  if (!isMediaDevicesSupported()) {
    throw new Error('এই ব্রাউজারটি ক্যামেরা অ্যাক্সেস (getUserMedia) সমর্থন করে না।');
  }
  const { width, height } = resolutionToDims(settings.resolution);
  const videoConstraint: MediaTrackConstraints = settings.videoDeviceId
    ? {
        deviceId: { exact: settings.videoDeviceId },
        width: { ideal: width },
        height: { ideal: height },
        frameRate: { ideal: settings.fps, max: settings.fps },
      }
    : {
        facingMode: { ideal: settings.facingMode },
        width: { ideal: width },
        height: { ideal: height },
        frameRate: { ideal: settings.fps, max: settings.fps },
      };

  const audioConstraint: MediaTrackConstraints | boolean = settings.audioDeviceId
    ? {
        deviceId: { exact: settings.audioDeviceId },
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      }
    : {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      };

  return navigator.mediaDevices.getUserMedia({
    video: videoConstraint,
    audio: audioConstraint,
  });
}

export function stopMediaStream(stream: MediaStream | null): void {
  if (!stream) return;
  stream.getTracks().forEach((track) => track.stop());
}
