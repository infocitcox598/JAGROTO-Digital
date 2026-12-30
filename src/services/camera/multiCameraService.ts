import type { CameraSourceConfig } from '../../types/studio';
import { formatCameraError, isMediaDevicesSupported } from './cameraService';
import { resolutionToDims } from '../../utils/format';

export interface RemoteCameraAdapter {
  readonly id: string;
  readonly label: string;
  checkEndpoint(url: string): Promise<{ ok: boolean; message: string }>;
}

/**
 * Clean integration boundary for future WebRTC / MediaMTX WHEP remote camera feeds.
 * Never fakes an active video stream or connected state.
 */
export const remoteCameraAdapter: RemoteCameraAdapter = {
  id: 'mediamtx-whep-remote',
  label: 'WebRTC / MediaMTX Remote Camera Adapter (ভবিষ্যৎ ইন্টিগ্রেশন)',
  async checkEndpoint(url: string) {
    const trimmed = url.trim();
    if (!trimmed) {
      return {
        ok: false,
        message: 'রিমোট ক্যামেরা সংযোগের জন্য WHEP/WebRTC সার্ভার URL দিন।',
      };
    }
    try {
      new URL(trimmed);
    } catch {
      return { ok: false, message: 'রিমোট ক্যামেরা URL সঠিক নয়।' };
    }
    return {
      ok: false,
      message: 'WebRTC / MediaMTX সিগনালিং ব্যাকএন্ড সংযুক্ত নেই। Phase 04 রিমোট সার্ভারে সক্রিয় হবে।',
    };
  },
};

export async function openCameraSourceStream(source: CameraSourceConfig): Promise<MediaStream> {
  if (source.role === 'remote') {
    throw new Error('রিমোট ক্যামেরা (WebRTC) সংযোগের জন্য MediaMTX/WHEP সিগনালিং সার্ভার প্রয়োজন।');
  }

  if (!isMediaDevicesSupported()) {
    throw new Error('এই ব্রাউজারটি ক্যামেরা অ্যাক্সেস (getUserMedia) সমর্থন করে না।');
  }

  const { width, height } = resolutionToDims(source.resolution);

  const videoConstraint: MediaTrackConstraints = source.deviceId
    ? {
        deviceId: { exact: source.deviceId },
        width: { ideal: width },
        height: { ideal: height },
        frameRate: { ideal: source.fps, max: source.fps },
      }
    : source.facingMode
      ? {
          facingMode: { ideal: source.facingMode },
          width: { ideal: width },
          height: { ideal: height },
          frameRate: { ideal: source.fps, max: source.fps },
        }
      : {
          width: { ideal: width },
          height: { ideal: height },
          frameRate: { ideal: source.fps, max: source.fps },
        };

  const audioConstraint: MediaTrackConstraints = source.audioDeviceId
    ? {
        deviceId: { exact: source.audioDeviceId },
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      }
    : {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      };

  try {
    return await navigator.mediaDevices.getUserMedia({
      video: videoConstraint,
      audio: audioConstraint,
    });
  } catch (err) {
    throw new Error(formatCameraError(err));
  }
}
