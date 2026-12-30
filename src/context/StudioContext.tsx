import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActivityEntry,
  AudioChannelState,
  CameraSettings,
  CameraSourceConfig,
  ChromaConfig,
  GraphicElementKey,
  GraphicsConfig,
  GraphicsPreset,
  LowerThirdPreset,
  MediaAsset,
  NavPageId,
  PlatformStreamConfig,
  RecordingRecord,
  SceneItem,
  SceneLayer,
  SceneLayerKind,
  ScenePreset,
  StreamQualityConfig,
  StudioPreferences,
  TransitionType,
} from '../types/studio';
import {
  ALL_HIDDEN,
  ALL_VISIBLE,
  BUILT_IN_GRAPHICS_PRESETS,
  BUILT_IN_LOWER_THIRD_PRESETS,
  BUILT_IN_MEDIA,
  DEFAULT_GRAPHICS,
  STUDIO_IMAGES,
  normalizeGraphicsConfig,
} from '../utils/assets';
import {
  DEFAULT_BROADCAST_SCENES,
  DEFAULT_CAMERA_SOURCES,
  buildLayersForScene,
  createDefaultLayer,
  loadScenesSync,
  normalizeSceneItem,
  saveScenesSync,
} from '../utils/scenes';
import { createId } from '../utils/format';
import {
  enumerateStudioDevices,
  formatCameraError,
  requestCameraStream,
  stopMediaStream,
} from '../services/camera/cameraService';
import { openCameraSourceStream } from '../services/camera/multiCameraService';
import {
  RemoteCameraHostClient,
  createRemoteCamSession,
  deleteRemoteCamSession,
  type GuestMediaState,
  type RemoteHostStatus,
} from '../services/camera/remoteCameraService';
import {
  getSupportedRecordingMimeType,
  isRecordingSupported,
} from '../services/recording/recordingService';
import {
  deleteMediaAsset,
  deleteRecording,
  loadCustomGraphicsPresets,
  loadGraphics,
  loadGraphicsSync,
  loadLowerThirdPresets,
  loadMediaAssets,
  loadRecordings,
  loadScenes,
  saveCustomGraphicsPresets,
  saveGraphics,
  saveLowerThirdPresets,
  saveMediaAsset,
  saveRecording,
  saveScenes,
} from '../services/storage/indexedDb';
import { loadPreferences, savePreferences } from '../services/storage/preferences';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timestamp: number;
  read: boolean;
}

export interface RemoteCameraInviteState {
  roomId: string | null;
  guestUrl: string;
  status: RemoteHostStatus;
  statusNote: string;
  guestName: string | null;
  guestOnline: boolean;
  guestMedia: GuestMediaState | null;
  loading: boolean;
  error: string | null;
}

interface StudioContextValue {
  activePage: NavPageId;
  setActivePage: (page: NavPageId) => void;
  // Scenes & Switcher
  scenes: SceneItem[];
  previewSceneId: string;
  programSceneId: string;
  outgoingSceneId: string | null;
  setPreviewSceneId: (id: string) => void;
  takeToProgram: (id?: string, transition?: TransitionType) => void;
  cutToProgram: (id?: string) => void;
  activeTransition: TransitionType;
  setActiveTransition: (t: TransitionType) => void;
  transitionDurationSec: number;
  setTransitionDurationSec: (sec: number) => void;
  isTransitioning: boolean;
  addCustomScene: (name: string, labelBn: string, backgroundUrl: string) => void;
  updateScene: (id: string, patch: Partial<SceneItem>) => void;
  saveSceneConfig: (id: string) => void;
  saveSceneAsNew: (sourceId: string, newName: string) => void;
  duplicateScene: (id: string) => void;
  renameScene: (id: string, newName: string) => void;
  deleteScene: (id: string) => void;
  restoreDefaultScenes: () => void;
  applyScenePresetToScene: (sceneId: string, preset: ScenePreset) => void;
  addSceneLayer: (sceneId: string, kind: SceneLayerKind) => void;
  updateSceneLayer: (sceneId: string, layerId: string, patch: Partial<SceneLayer>) => void;
  removeSceneLayer: (sceneId: string, layerId: string) => void;
  reorderSceneLayer: (sceneId: string, layerId: string, dir: -1 | 1) => void;
  toggleSceneGraphicsVisibility: (sceneId: string, key: GraphicElementKey) => void;
  // Primary & Multi-Camera
  cameraSettings: CameraSettings;
  setCameraSettings: React.Dispatch<React.SetStateAction<CameraSettings>>;
  mediaStream: MediaStream | null;
  cameraActive: boolean;
  cameraLoading: boolean;
  cameraError: string | null;
  micMuted: boolean;
  toggleMicMute: () => void;
  videoDevices: MediaDeviceInfo[];
  audioDevices: MediaDeviceInfo[];
  startCamera: (override?: Partial<CameraSettings>) => Promise<void>;
  stopCamera: () => void;
  switchFacingMode: () => Promise<void>;
  refreshDevices: () => Promise<void>;
  cameraSources: CameraSourceConfig[];
  cameraStreams: Record<string, MediaStream>;
  enableCameraSource: (sourceId: string) => Promise<void>;
  disableCameraSource: (sourceId: string) => void;
  updateCameraSource: (sourceId: string, patch: Partial<CameraSourceConfig>) => void;
  // Remote Camera Invite Link (WebRTC)
  remoteCamInvite: RemoteCameraInviteState;
  createGuestCameraInvite: () => Promise<void>;
  disconnectGuestCamera: () => void;
  closeGuestCameraSession: () => Promise<void>;
  // Graphics (Phase 02)
  graphics: GraphicsConfig;
  updateGraphics: (patch: Partial<GraphicsConfig>) => void;
  setGraphicVisibility: (key: GraphicElementKey, visible: boolean) => void;
  toggleGraphicVisibility: (key: GraphicElementKey) => void;
  showAllGraphics: () => void;
  hideAllGraphics: () => void;
  resetGraphics: () => void;
  graphicsPresets: GraphicsPreset[];
  applyGraphicsPreset: (preset: GraphicsPreset) => void;
  saveCustomPreset: (name: string) => void;
  deleteCustomPreset: (id: string) => void;
  lowerThirdPresets: LowerThirdPreset[];
  saveLowerThirdPreset: (name: string) => void;
  applyLowerThirdPreset: (preset: LowerThirdPreset) => void;
  deleteLowerThirdPreset: (id: string) => void;
  // Media Library
  mediaAssets: MediaAsset[];
  uploadMediaFiles: (files: FileList | File[], kind: MediaAsset['kind']) => Promise<void>;
  removeMediaAsset: (id: string) => Promise<void>;
  togglePlaylistItem: (id: string) => Promise<void>;
  // Audio Mixer
  audioChannels: AudioChannelState[];
  masterVolume: number;
  setMasterVolume: (val: number) => void;
  updateAudioChannel: (id: AudioChannelState['id'], patch: Partial<AudioChannelState>) => void;
  // Chroma Key
  chroma: ChromaConfig;
  updateChroma: (patch: Partial<ChromaConfig>) => void;
  // Streaming
  facebookStream: PlatformStreamConfig;
  youtubeStream: PlatformStreamConfig;
  streamQuality: StreamQualityConfig;
  updateFacebookStream: (patch: Partial<PlatformStreamConfig>) => void;
  updateYoutubeStream: (patch: Partial<PlatformStreamConfig>) => void;
  updateStreamQuality: (patch: Partial<StreamQualityConfig>) => void;
  // Recording
  isRecording: boolean;
  recordingDurationSec: number;
  recordingError: string | null;
  recordings: RecordingRecord[];
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  removeRecording: (id: string) => Promise<void>;
  addExternalRecording: (record: RecordingRecord) => void;
  // Preferences & logs
  preferences: StudioPreferences;
  updatePreferences: (patch: Partial<StudioPreferences>) => void;
  activities: ActivityEntry[];
  addActivity: (category: ActivityEntry['category'], title: string, detail: string) => void;
  notifications: NotificationItem[];
  markAllNotificationsRead: () => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

const INITIAL_AUDIO_CHANNELS: AudioChannelState[] = [
  { id: 'main-mic', label: 'Main Microphone', labelBn: 'প্রধান মাইক্রোফোন', volume: 82, muted: false, noiseReduction: true, sourceActive: false },
  { id: 'ext-mic', label: 'External Microphone', labelBn: 'এক্সটার্নাল মাইক্রোফোন', volume: 65, muted: true, noiseReduction: false, sourceActive: false },
  { id: 'bgm', label: 'Background Music', labelBn: 'ব্যাকগ্রাউন্ড মিউজিক', volume: 28, muted: false, noiseReduction: false, sourceActive: false },
  { id: 'video', label: 'Video Audio', labelBn: 'ভিডিও অডিও', volume: 75, muted: false, noiseReduction: false, sourceActive: false },
];

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activePage, setActivePage] = useState<NavPageId>('dashboard');

  const [scenes, setScenes] = useState<SceneItem[]>(() => {
    const cached = loadScenesSync();
    return cached && cached.length > 0 ? cached : DEFAULT_BROADCAST_SCENES;
  });
  const [previewSceneId, setPreviewSceneId] = useState<string>(() => {
    const cached = loadScenesSync();
    return (cached && cached[1]?.id) || DEFAULT_BROADCAST_SCENES[1].id;
  });
  const [programSceneId, setProgramSceneId] = useState<string>(() => {
    const cached = loadScenesSync();
    return (cached && cached[0]?.id) || DEFAULT_BROADCAST_SCENES[0].id;
  });
  const [outgoingSceneId, setOutgoingSceneId] = useState<string | null>(null);
  const [activeTransition, setActiveTransition] = useState<TransitionType>('dissolve');
  const [transitionDurationSec, setTransitionDurationSec] = useState<number>(0.6);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const transitionTimerRef = useRef<number | null>(null);

  const [cameraSettings, setCameraSettings] = useState<CameraSettings>({
    videoDeviceId: '',
    audioDeviceId: '',
    facingMode: 'user',
    resolution: '1280x720',
    fps: 30,
    mirrorPreview: true,
  });
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);

  const [cameraSources, setCameraSources] = useState<CameraSourceConfig[]>(DEFAULT_CAMERA_SOURCES);
  const [cameraStreams, setCameraStreams] = useState<Record<string, MediaStream>>({});

  // Remote Camera Guest Link state
  const [remoteCamInvite, setRemoteCamInvite] = useState<RemoteCameraInviteState>({
    roomId: null,
    guestUrl: '',
    status: 'idle',
    statusNote: 'একটি লিংক তৈরি করে যে কাউকে পাঠান — সে ক্যামেরা অন করলে এখানে লাইভ দেখাবে।',
    guestName: null,
    guestOnline: false,
    guestMedia: null,
    loading: false,
    error: null,
  });
  const remoteHostClientRef = useRef<RemoteCameraHostClient | null>(null);
  const remoteHostTokenRef = useRef<string | null>(null);
  const remoteRoomIdRef = useRef<string | null>(null);

  const [graphics, setGraphics] = useState<GraphicsConfig>(() =>
    normalizeGraphicsConfig(loadGraphicsSync())
  );
  const [customGraphicsPresets, setCustomGraphicsPresets] = useState<GraphicsPreset[]>([]);
  const [customLowerThirdPresets, setCustomLowerThirdPresets] = useState<LowerThirdPreset[]>([]);

  const [userMediaAssets, setUserMediaAssets] = useState<MediaAsset[]>([]);
  const [audioChannels, setAudioChannels] = useState<AudioChannelState[]>(INITIAL_AUDIO_CHANNELS);
  const [masterVolume, setMasterVolume] = useState(85);

  const [chroma, setChroma] = useState<ChromaConfig>({
    enabled: false,
    keyColor: '#00B140',
    similarity: 34,
    smoothness: 18,
    spillReduction: 25,
    backgroundUrl: STUDIO_IMAGES.newsroom,
    backgroundType: 'image',
  });

  const [facebookStream, setFacebookStream] = useState<PlatformStreamConfig>({
    enabled: false,
    rtmpsUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/',
    streamKey: '',
    status: 'not-connected',
    statusNote: 'রিলে সার্ভার সংযুক্ত নয় (Not Connected)',
  });
  const [youtubeStream, setYoutubeStream] = useState<PlatformStreamConfig>({
    enabled: false,
    rtmpsUrl: 'rtmps://a.rtmps.youtube.com/live2',
    streamKey: '',
    status: 'not-connected',
    statusNote: 'রিলে সার্ভার সংযুক্ত নয় (Not Connected)',
  });
  const [streamQuality, setStreamQuality] = useState<StreamQualityConfig>({
    resolution: '1280x720',
    fps: 30,
    videoBitrateKbps: 3500,
    audioBitrateKbps: 128,
    relayEndpoint: '',
  });

  const [isRecording, setIsRecording] = useState(false);
  const [recordingDurationSec, setRecordingDurationSec] = useState(0);
  const [recordingError, setRecordingError] = useState<string | null>(null);
  const [recordings, setRecordings] = useState<RecordingRecord[]>([]);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);

  const [preferences, setPreferences] = useState<StudioPreferences>(() => loadPreferences());
  const [activities, setActivities] = useState<ActivityEntry[]>([
    {
      id: createId('act'),
      timestamp: Date.now(),
      title: 'সিন সুইচার প্রস্তুত',
      detail: '৯টি ব্রডকাস্ট সিন ও মাল্টি-ক্যামেরা কন্ট্রোল রুম চালু হয়েছে।',
      category: 'studio',
    },
  ]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: createId('not'),
      title: 'সিন সুইচার আপডেট',
      message: 'Preview/Program মনিটর, ৫টি ট্রানজিশন ইফেক্ট, লেয়ার কম্পোজার এবং মাল্টি-ক্যামেরা ব্যবস্থাপনা যুক্ত হয়েছে।',
      timestamp: Date.now(),
      read: false,
    },
  ]);

  const addActivity = useCallback(
    (category: ActivityEntry['category'], title: string, detail: string) => {
      setActivities((prev) => [
        { id: createId('act'), timestamp: Date.now(), category, title, detail },
        ...prev.slice(0, 19),
      ]);
    },
    []
  );

  const persistScenesAll = useCallback((next: SceneItem[]) => {
    saveScenesSync(next);
    void saveScenes(next);
  }, []);

  // Hydrate persisted IndexedDB state on mount
  useEffect(() => {
    void (async () => {
      const [
        storedMedia,
        storedRecordings,
        storedScenes,
        storedGraphics,
        storedPresets,
        storedLtPresets,
      ] = await Promise.all([
        loadMediaAssets(),
        loadRecordings(),
        loadScenes(),
        loadGraphics(),
        loadCustomGraphicsPresets(),
        loadLowerThirdPresets(),
      ]);
      if (storedMedia.length > 0) setUserMediaAssets(storedMedia);
      if (storedRecordings.length > 0) setRecordings(storedRecordings);
      if (storedScenes && storedScenes.length > 0) {
        const normalized = storedScenes.map(normalizeSceneItem);
        setScenes(normalized);
        saveScenesSync(normalized);
      }
      if (storedGraphics) setGraphics(normalizeGraphicsConfig(storedGraphics));
      if (storedPresets) setCustomGraphicsPresets(storedPresets);
      if (storedLtPresets) setCustomLowerThirdPresets(storedLtPresets);
    })();
  }, []);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamsRef = useRef<Record<string, MediaStream>>({});
  useEffect(() => {
    mediaStreamRef.current = mediaStream;
  }, [mediaStream]);
  useEffect(() => {
    cameraStreamsRef.current = cameraStreams;
  }, [cameraStreams]);

  useEffect(() => {
    return () => {
      stopMediaStream(mediaStreamRef.current);
      Object.values(cameraStreamsRef.current).forEach((s) => stopMediaStream(s));
      remoteHostClientRef.current?.destroy();
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (transitionTimerRef.current) window.clearTimeout(transitionTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!mediaStream) return;
    mediaStream.getAudioTracks().forEach((track) => {
      track.enabled = !micMuted;
    });
    setAudioChannels((prev) =>
      prev.map((ch) =>
        ch.id === 'main-mic'
          ? { ...ch, sourceActive: mediaStream.getAudioTracks().length > 0, muted: micMuted }
          : ch
      )
    );
  }, [mediaStream, micMuted]);

  const refreshDevices = useCallback(async () => {
    try {
      const list = await enumerateStudioDevices();
      setVideoDevices(list.videoInputs);
      setAudioDevices(list.audioInputs);
    } catch {
      // Ignore
    }
  }, []);

  const startCamera = useCallback(
    async (override?: Partial<CameraSettings>) => {
      setCameraLoading(true);
      setCameraError(null);
      const nextSettings: CameraSettings = { ...cameraSettings, ...override };
      try {
        stopMediaStream(mediaStream);
        const stream = await requestCameraStream(nextSettings);
        setCameraSettings(nextSettings);
        setMediaStream(stream);
        setCameraStreams((prev) => ({ ...prev, 'cam-main': stream }));
        setCameraSources((prev) =>
          prev.map((c) =>
            c.id === 'cam-main'
              ? {
                  ...c,
                  enabled: true,
                  status: 'connected',
                  errorMessage: undefined,
                  resolution: nextSettings.resolution,
                  fps: nextSettings.fps,
                  mirror: nextSettings.mirrorPreview,
                  deviceId: nextSettings.videoDeviceId,
                  audioDeviceId: nextSettings.audioDeviceId,
                  facingMode: nextSettings.facingMode,
                }
              : c
          )
        );
        setMicMuted(false);
        await refreshDevices();
        addActivity('camera', 'প্রধান ক্যামেরা চালু হয়েছে', `${nextSettings.resolution} @ ${nextSettings.fps} FPS`);
      } catch (err) {
        const msg = formatCameraError(err);
        setCameraError(msg);
        setMediaStream(null);
        setCameraSources((prev) =>
          prev.map((c) => (c.id === 'cam-main' ? { ...c, enabled: false, status: 'error', errorMessage: msg } : c))
        );
      } finally {
        setCameraLoading(false);
      }
    },
    [cameraSettings, mediaStream, refreshDevices, addActivity]
  );

  const stopCamera = useCallback(() => {
    stopMediaStream(mediaStream);
    setMediaStream(null);
    setCameraStreams((prev) => {
      const copy = { ...prev };
      delete copy['cam-main'];
      return copy;
    });
    setCameraSources((prev) =>
      prev.map((c) => (c.id === 'cam-main' ? { ...c, enabled: false, status: 'disconnected' } : c))
    );
    setAudioChannels((prev) =>
      prev.map((ch) => (ch.id === 'main-mic' ? { ...ch, sourceActive: false } : ch))
    );
    addActivity('camera', 'ক্যামেরা বন্ধ করা হয়েছে', 'মিডিয়া স্ট্রিম নিরাপদে রিলিজ হয়েছে।');
  }, [mediaStream, addActivity]);

  const enableCameraSource = useCallback(
    async (sourceId: string) => {
      const source = cameraSources.find((c) => c.id === sourceId);
      if (!source) return;

      setCameraSources((prev) =>
        prev.map((c) =>
          c.id === sourceId ? { ...c, status: 'connecting', errorMessage: undefined } : c
        )
      );

      try {
        const existing = cameraStreamsRef.current[sourceId];
        if (existing) stopMediaStream(existing);
        const stream = await openCameraSourceStream(source);
        setCameraStreams((prev) => ({ ...prev, [sourceId]: stream }));
        if (sourceId === 'cam-main' || !mediaStreamRef.current) {
          setMediaStream(stream);
        }
        setCameraSources((prev) =>
          prev.map((c) =>
            c.id === sourceId ? { ...c, enabled: true, status: 'connected', errorMessage: undefined } : c
          )
        );
        await refreshDevices();
        addActivity('camera', `${source.labelBn} সংযুক্ত`, `${source.resolution} @ ${source.fps} FPS`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'ক্যামেরা চালু করা যায়নি।';
        setCameraSources((prev) =>
          prev.map((c) =>
            c.id === sourceId
              ? {
                  ...c,
                  enabled: false,
                  status: source.role === 'remote' ? 'standby-remote' : 'error',
                  errorMessage: msg,
                }
              : c
          )
        );
      }
    },
    [cameraSources, refreshDevices, addActivity]
  );

  const disableCameraSource = useCallback(
    (sourceId: string) => {
      const existing = cameraStreamsRef.current[sourceId];
      if (existing) {
        stopMediaStream(existing);
      }
      setCameraStreams((prev) => {
        const copy = { ...prev };
        delete copy[sourceId];
        return copy;
      });
      if (sourceId === 'cam-main') {
        setMediaStream(null);
      }
      setCameraSources((prev) =>
        prev.map((c) =>
          c.id === sourceId
            ? {
                ...c,
                enabled: false,
                status: c.role === 'remote' ? 'standby-remote' : 'disconnected',
                errorMessage: undefined,
              }
            : c
        )
      );
      addActivity('camera', 'ক্যামেরা বিচ্ছিন্ন', `উৎস: ${sourceId}`);
    },
    [addActivity]
  );

  const updateCameraSource = useCallback((sourceId: string, patch: Partial<CameraSourceConfig>) => {
    setCameraSources((prev) =>
      prev.map((c) => (c.id === sourceId ? { ...c, ...patch } : c))
    );
  }, []);

  const createGuestCameraInvite = useCallback(async () => {
    setRemoteCamInvite((prev) => ({ ...prev, loading: true, error: null }));
    try {
      // Clean up previous session if any
      if (remoteHostClientRef.current) {
        remoteHostClientRef.current.destroy();
        remoteHostClientRef.current = null;
      }
      if (remoteRoomIdRef.current && remoteHostTokenRef.current) {
        void deleteRemoteCamSession(remoteRoomIdRef.current, remoteHostTokenRef.current);
      }

      const session = await createRemoteCamSession();
      const guestUrl = `${window.location.origin}${session.guestPath}`;
      remoteRoomIdRef.current = session.roomId;
      remoteHostTokenRef.current = session.hostToken;

      const hostClient = new RemoteCameraHostClient(session.roomId, session.hostToken, {
        onStatusChange: (status, note) => {
          setRemoteCamInvite((prev) => ({
            ...prev,
            status,
            statusNote: note || prev.statusNote,
          }));
          if (status === 'connected') {
            setCameraSources((prev) =>
              prev.map((c) =>
                c.id === 'cam-remote'
                  ? { ...c, enabled: true, status: 'connected', errorMessage: undefined }
                  : c
              )
            );
          } else if (status === 'waiting-guest') {
            setCameraSources((prev) =>
              prev.map((c) =>
                c.id === 'cam-remote' ? { ...c, enabled: false, status: 'standby-remote' } : c
              )
            );
          }
        },
        onRemoteStream: (stream) => {
          setCameraStreams((prev) => {
            const next = { ...prev };
            if (stream) {
              next['cam-remote'] = stream;
            } else {
              delete next['cam-remote'];
            }
            return next;
          });
        },
        onGuestInfo: (info) => {
          setRemoteCamInvite((prev) => ({
            ...prev,
            guestOnline: info.online,
            guestName: info.name !== null ? info.name : info.online ? prev.guestName : null,
            guestMedia: info.media ?? (info.online ? prev.guestMedia : null),
          }));
          if (info.online && info.name) {
            addActivity('camera', 'রিমোট ক্যামেরা যুক্ত হয়েছে', `${info.name} সংযুক্ত হয়েছেন`);
          }
        },
        onError: (message) => {
          setRemoteCamInvite((prev) => ({ ...prev, error: message }));
        },
      });

      remoteHostClientRef.current = hostClient;
      setRemoteCamInvite({
        roomId: session.roomId,
        guestUrl,
        status: 'waiting-guest',
        statusNote: 'লিংক তৈরি হয়েছে! লিংকটি পাঠান — অতিথি ক্যামেরা অন করলেই এখানে দেখাবে।',
        guestName: null,
        guestOnline: false,
        guestMedia: null,
        loading: false,
        error: null,
      });
      hostClient.start();
      addActivity('camera', 'রিমোট ক্যামেরা লিংক তৈরি', 'অতিথি ক্যামেরা সংযোগের জন্য নতুন লিংক প্রস্তুত');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'রিমোট ক্যামেরা লিংক তৈরি করা যায়নি।';
      setRemoteCamInvite((prev) => ({ ...prev, loading: false, error: msg }));
    }
  }, [addActivity]);

  const disconnectGuestCamera = useCallback(() => {
    remoteHostClientRef.current?.kickGuest();
    setCameraStreams((prev) => {
      const copy = { ...prev };
      delete copy['cam-remote'];
      return copy;
    });
    setCameraSources((prev) =>
      prev.map((c) =>
        c.id === 'cam-remote' ? { ...c, enabled: false, status: 'standby-remote' } : c
      )
    );
    addActivity('camera', 'রিমোট ক্যামেরা বিচ্ছিন্ন', 'হোস্টের নির্দেশে অতিথি ক্যামেরা বিচ্ছিন্ন করা হয়েছে।');
  }, [addActivity]);

  const closeGuestCameraSession = useCallback(async () => {
    remoteHostClientRef.current?.destroy();
    remoteHostClientRef.current = null;
    if (remoteRoomIdRef.current && remoteHostTokenRef.current) {
      await deleteRemoteCamSession(remoteRoomIdRef.current, remoteHostTokenRef.current);
    }
    remoteRoomIdRef.current = null;
    remoteHostTokenRef.current = null;
    setCameraStreams((prev) => {
      const copy = { ...prev };
      delete copy['cam-remote'];
      return copy;
    });
    setCameraSources((prev) =>
      prev.map((c) =>
        c.id === 'cam-remote' ? { ...c, enabled: false, status: 'standby-remote' } : c
      )
    );
    setRemoteCamInvite({
      roomId: null,
      guestUrl: '',
      status: 'idle',
      statusNote: 'একটি লিংক তৈরি করে যে কাউকে পাঠান — সে ক্যামেরা অন করলে এখানে লাইভ দেখাবে।',
      guestName: null,
      guestOnline: false,
      guestMedia: null,
      loading: false,
      error: null,
    });
  }, []);

  const switchFacingMode = useCallback(async () => {
    const nextFacing = cameraSettings.facingMode === 'user' ? 'environment' : 'user';
    await startCamera({ facingMode: nextFacing, videoDeviceId: '', mirrorPreview: nextFacing === 'user' });
  }, [cameraSettings.facingMode, startCamera]);

  const toggleMicMute = useCallback(() => setMicMuted((prev) => !prev), []);

  // Scene Switching with real outgoing/incoming transition state
  const takeToProgram = useCallback(
    (id?: string, transition?: TransitionType) => {
      const targetId = id || previewSceneId;
      const mode = transition || activeTransition;
      const durationMs = Math.max(200, Math.min(3000, Math.round(transitionDurationSec * 1000)));

      if (targetId === programSceneId && mode === 'cut') return;

      if (transitionTimerRef.current) {
        window.clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }

      if (mode === 'cut' || targetId === programSceneId) {
        setOutgoingSceneId(null);
        setIsTransitioning(false);
        setProgramSceneId(targetId);
      } else {
        setOutgoingSceneId(programSceneId);
        setIsTransitioning(true);
        setProgramSceneId(targetId);
        transitionTimerRef.current = window.setTimeout(() => {
          setIsTransitioning(false);
          setOutgoingSceneId(null);
        }, durationMs);
      }

      const target = scenes.find((s) => s.id === targetId);
      if (target) {
        addActivity(
          'studio',
          'অন-এয়ার সিন পরিবর্তন',
          `Program: ${target.labelBn} · ${mode} (${transitionDurationSec.toFixed(1)}s)`
        );
      }
    },
    [previewSceneId, programSceneId, activeTransition, transitionDurationSec, scenes, addActivity]
  );

  const cutToProgram = useCallback(
    (id?: string) => takeToProgram(id, 'cut'),
    [takeToProgram]
  );

  const addCustomScene = useCallback(
    (name: string, labelBn: string, backgroundUrl: string) => {
      const item: SceneItem = {
        id: createId('scene'),
        name,
        labelBn: labelBn || name,
        type: 'custom',
        backgroundUrl,
        showCamera: true,
        showGraphics: true,
        cameraSourceId: 'cam-main',
        description: 'ব্যবহারকারীর তৈরি কাস্টম সিন',
        accentColor: '#D4AF37',
        graphicsVisibility: { ...graphics.visibility },
        layers: buildLayersForScene(['background', 'camera', 'channelLogo', 'lowerThird'], backgroundUrl, 'cam-main'),
        updatedAt: Date.now(),
      };
      setScenes((prev) => {
        const next = [...prev, item];
        persistScenesAll(next);
        return next;
      });
      addActivity('studio', 'নতুন সিন যুক্ত হয়েছে', item.labelBn);
    },
    [graphics.visibility, persistScenesAll, addActivity]
  );

  const updateScene = useCallback(
    (id: string, patch: Partial<SceneItem>) => {
      setScenes((prev) => {
        const next = prev.map((s) => (s.id === id ? { ...s, ...patch, updatedAt: Date.now() } : s));
        persistScenesAll(next);
        return next;
      });
    },
    [persistScenesAll]
  );

  const saveSceneConfig = useCallback(
    (id: string) => {
      setScenes((prev) => {
        const next = prev.map((s) => (s.id === id ? { ...s, updatedAt: Date.now() } : s));
        persistScenesAll(next);
        const found = next.find((s) => s.id === id);
        if (found) addActivity('studio', 'সিন সংরক্ষিত হয়েছে', found.labelBn);
        return next;
      });
    },
    [persistScenesAll, addActivity]
  );

  const duplicateScene = useCallback(
    (id: string) => {
      const source = scenes.find((s) => s.id === id);
      if (!source) return;
      const cloned: SceneItem = JSON.parse(JSON.stringify(source)) as SceneItem;
      cloned.id = createId('scene');
      cloned.name = `${source.name} Copy`;
      cloned.labelBn = `${source.labelBn} (কপি)`;
      cloned.updatedAt = Date.now();
      setScenes((prev) => {
        const next = [...prev, cloned];
        persistScenesAll(next);
        return next;
      });
      setPreviewSceneId(cloned.id);
      addActivity('studio', 'সিন ডুপ্লিকেট হয়েছে', cloned.labelBn);
    },
    [scenes, persistScenesAll, addActivity]
  );

  const saveSceneAsNew = useCallback(
    (sourceId: string, newName: string) => {
      const trimmed = newName.trim();
      const source = scenes.find((s) => s.id === sourceId);
      if (!source || !trimmed) return;
      const cloned: SceneItem = JSON.parse(JSON.stringify(source)) as SceneItem;
      cloned.id = createId('scene');
      cloned.name = trimmed;
      cloned.labelBn = trimmed;
      cloned.type = 'custom';
      cloned.updatedAt = Date.now();
      setScenes((prev) => {
        const next = [...prev, cloned];
        persistScenesAll(next);
        return next;
      });
      setPreviewSceneId(cloned.id);
      addActivity('studio', 'নতুন সিন হিসেবে সংরক্ষিত', trimmed);
    },
    [scenes, persistScenesAll, addActivity]
  );

  const renameScene = useCallback(
    (id: string, newName: string) => {
      const trimmed = newName.trim();
      if (!trimmed) return;
      updateScene(id, { name: trimmed, labelBn: trimmed });
      addActivity('studio', 'সিনের নাম পরিবর্তিত', trimmed);
    },
    [updateScene, addActivity]
  );

  const deleteScene = useCallback(
    (id: string) => {
      if (scenes.length <= 1) return;
      setScenes((prev) => {
        const next = prev.filter((s) => s.id !== id);
        persistScenesAll(next);
        if (previewSceneId === id && next[0]) setPreviewSceneId(next[0].id);
        if (programSceneId === id && next[0]) setProgramSceneId(next[0].id);
        return next;
      });
      addActivity('studio', 'সিন মুছে ফেলা হয়েছে', id);
    },
    [scenes.length, previewSceneId, programSceneId, persistScenesAll, addActivity]
  );

  const restoreDefaultScenes = useCallback(() => {
    const fresh = DEFAULT_BROADCAST_SCENES.map((s) => JSON.parse(JSON.stringify(s)) as SceneItem);
    setScenes(fresh);
    setProgramSceneId(fresh[0].id);
    setPreviewSceneId(fresh[1].id);
    setOutgoingSceneId(null);
    persistScenesAll(fresh);
    addActivity('studio', 'ডিফল্ট সিন পুনরুদ্ধার', '৯টি মূল ব্রডকাস্ট সিন ফিরিয়ে আনা হয়েছে।');
  }, [persistScenesAll, addActivity]);

  const applyScenePresetToScene = useCallback(
    (sceneId: string, preset: ScenePreset) => {
      setScenes((prev) => {
        const next = prev.map((s) => {
          if (s.id !== sceneId) return s;
          return {
            ...s,
            showCamera: preset.showCamera,
            showGraphics: preset.showGraphics,
            graphicsVisibility: { ...preset.graphicsVisibility },
            layers: buildLayersForScene(preset.layerKinds, s.backgroundUrl, s.cameraSourceId || 'cam-main'),
            presetId: preset.id,
            updatedAt: Date.now(),
          };
        });
        persistScenesAll(next);
        return next;
      });
      addActivity('studio', 'সিন প্রিসেট প্রয়োগ', preset.labelBn);
    },
    [persistScenesAll, addActivity]
  );

  const addSceneLayer = useCallback(
    (sceneId: string, kind: SceneLayerKind) => {
      setScenes((prev) => {
        const next = prev.map((s) => {
          if (s.id !== sceneId) return s;
          const existing = s.layers || [];
          const newLayer = createDefaultLayer(kind, existing.length, s.backgroundUrl);
          return { ...s, layers: [...existing, newLayer], updatedAt: Date.now() };
        });
        persistScenesAll(next);
        return next;
      });
    },
    [persistScenesAll]
  );

  const updateSceneLayer = useCallback(
    (sceneId: string, layerId: string, patch: Partial<SceneLayer>) => {
      setScenes((prev) => {
        const next = prev.map((s) => {
          if (s.id !== sceneId) return s;
          const layers = (s.layers || []).map((l) => (l.id === layerId ? { ...l, ...patch } : l));
          return { ...s, layers, updatedAt: Date.now() };
        });
        persistScenesAll(next);
        return next;
      });
    },
    [persistScenesAll]
  );

  const removeSceneLayer = useCallback(
    (sceneId: string, layerId: string) => {
      setScenes((prev) => {
        const next = prev.map((s) => {
          if (s.id !== sceneId) return s;
          const layers = (s.layers || []).filter((l) => l.id !== layerId);
          return { ...s, layers, updatedAt: Date.now() };
        });
        persistScenesAll(next);
        return next;
      });
    },
    [persistScenesAll]
  );

  const reorderSceneLayer = useCallback(
    (sceneId: string, layerId: string, dir: -1 | 1) => {
      setScenes((prev) => {
        const next = prev.map((s) => {
          if (s.id !== sceneId) return s;
          const layers = [...(s.layers || [])];
          const idx = layers.findIndex((l) => l.id === layerId);
          const target = idx + dir;
          if (idx === -1 || target < 0 || target >= layers.length) return s;
          [layers[idx], layers[target]] = [layers[target], layers[idx]];
          const reindexed = layers.map((l, i) => ({ ...l, zIndex: i }));
          return { ...s, layers: reindexed, updatedAt: Date.now() };
        });
        persistScenesAll(next);
        return next;
      });
    },
    [persistScenesAll]
  );

  const toggleSceneGraphicsVisibility = useCallback(
    (sceneId: string, key: GraphicElementKey) => {
      setScenes((prev) => {
        const next = prev.map((s) => {
          if (s.id !== sceneId) return s;
          const base = { ...graphics.visibility, ...(s.graphicsVisibility || {}) };
          return {
            ...s,
            graphicsVisibility: { ...base, [key]: !base[key] },
            updatedAt: Date.now(),
          };
        });
        persistScenesAll(next);
        return next;
      });
    },
    [graphics.visibility, persistScenesAll]
  );

  // Graphics state mutators
  const persistGraphics = useCallback((next: GraphicsConfig) => {
    void saveGraphics(next);
  }, []);

  const updateGraphics = useCallback(
    (patch: Partial<GraphicsConfig>) => {
      setGraphics((prev) => {
        const next: GraphicsConfig = {
          ...prev,
          ...patch,
          visibility: patch.visibility ? { ...prev.visibility, ...patch.visibility } : prev.visibility,
        };
        if (patch.tickerMessages) {
          next.tickerText = patch.tickerMessages.map((m) => m.text).filter(Boolean).join('  •  ');
        }
        persistGraphics(next);
        return next;
      });
    },
    [persistGraphics]
  );

  const setGraphicVisibility = useCallback(
    (key: GraphicElementKey, visible: boolean) => {
      setGraphics((prev) => {
        const next = { ...prev, visibility: { ...prev.visibility, [key]: visible } };
        persistGraphics(next);
        return next;
      });
    },
    [persistGraphics]
  );

  const toggleGraphicVisibility = useCallback(
    (key: GraphicElementKey) => {
      setGraphics((prev) => {
        const next = { ...prev, visibility: { ...prev.visibility, [key]: !prev.visibility[key] } };
        persistGraphics(next);
        return next;
      });
    },
    [persistGraphics]
  );

  const showAllGraphics = useCallback(() => {
    setGraphics((prev) => {
      const next = { ...prev, visibility: { ...ALL_VISIBLE } };
      persistGraphics(next);
      return next;
    });
    addActivity('graphics', 'সব গ্রাফিক্স চালু হয়েছে', '১২টি গ্রাফিক্স এলিমেন্ট দৃশ্যমান করা হয়েছে।');
  }, [persistGraphics, addActivity]);

  const hideAllGraphics = useCallback(() => {
    setGraphics((prev) => {
      const next = { ...prev, visibility: { ...ALL_HIDDEN } };
      persistGraphics(next);
      return next;
    });
    addActivity('graphics', 'সব গ্রাফিক্স লুকানো হয়েছে', 'ক্লিন আউটপুটের জন্য সব ওভারলে বন্ধ করা হয়েছে।');
  }, [persistGraphics, addActivity]);

  const resetGraphics = useCallback(() => {
    setGraphics(DEFAULT_GRAPHICS);
    persistGraphics(DEFAULT_GRAPHICS);
    addActivity('graphics', 'গ্রাফিক্স রিসেট হয়েছে', 'ডিফল্ট বাংলা ব্রডকাস্ট কনফিগারেশন ফিরিয়ে আনা হয়েছে।');
  }, [persistGraphics, addActivity]);

  const graphicsPresets = useMemo(
    () => [...BUILT_IN_GRAPHICS_PRESETS, ...customGraphicsPresets],
    [customGraphicsPresets]
  );

  const applyGraphicsPreset = useCallback(
    (preset: GraphicsPreset) => {
      setGraphics((prev) => {
        const next = normalizeGraphicsConfig({
          ...prev,
          ...preset.config,
          visibility: { ...preset.config.visibility },
        });
        persistGraphics(next);
        return next;
      });
      addActivity('graphics', 'গ্রাফিক্স প্রিসেট লোড হয়েছে', preset.labelBn || preset.name);
    },
    [persistGraphics, addActivity]
  );

  const saveCustomPreset = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const preset: GraphicsPreset = {
        id: createId('gpreset'),
        name: trimmed,
        labelBn: trimmed,
        builtIn: false,
        config: JSON.parse(JSON.stringify(graphics)) as GraphicsConfig,
      };
      setCustomGraphicsPresets((prev) => {
        const next = [preset, ...prev];
        void saveCustomGraphicsPresets(next);
        return next;
      });
      addActivity('graphics', 'কাস্টম প্রিসেট সংরক্ষিত', trimmed);
    },
    [graphics, addActivity]
  );

  const deleteCustomPreset = useCallback((id: string) => {
    setCustomGraphicsPresets((prev) => {
      const next = prev.filter((p) => p.id !== id);
      void saveCustomGraphicsPresets(next);
      return next;
    });
  }, []);

  const lowerThirdPresets = useMemo(
    () => [...BUILT_IN_LOWER_THIRD_PRESETS, ...customLowerThirdPresets],
    [customLowerThirdPresets]
  );

  const saveLowerThirdPreset = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const preset: LowerThirdPreset = {
        id: createId('ltpreset'),
        name: trimmed,
        presenterName: graphics.presenterName,
        designation: graphics.designation,
        location: graphics.location,
        subtitle: graphics.subtitle,
        template: graphics.lowerThirdTemplate,
      };
      setCustomLowerThirdPresets((prev) => {
        const next = [preset, ...prev];
        void saveLowerThirdPresets(next);
        return next;
      });
      addActivity('graphics', 'লোয়ার থার্ড প্রিসেট সংরক্ষিত', trimmed);
    },
    [graphics, addActivity]
  );

  const applyLowerThirdPreset = useCallback(
    (preset: LowerThirdPreset) => {
      updateGraphics({
        presenterName: preset.presenterName,
        designation: preset.designation,
        location: preset.location,
        subtitle: preset.subtitle,
        lowerThirdTemplate: preset.template,
      });
    },
    [updateGraphics]
  );

  const deleteLowerThirdPreset = useCallback((id: string) => {
    setCustomLowerThirdPresets((prev) => {
      const next = prev.filter((p) => p.id !== id);
      void saveLowerThirdPresets(next);
      return next;
    });
  }, []);

  const mediaAssets = useMemo(() => [...userMediaAssets, ...BUILT_IN_MEDIA], [userMediaAssets]);

  const uploadMediaFiles = useCallback(
    async (files: FileList | File[], kind: MediaAsset['kind']) => {
      const list = Array.from(files);
      for (const file of list) {
        const asset: MediaAsset = {
          id: createId('media'),
          name: file.name,
          kind,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          createdAt: Date.now(),
          blob: file,
          url: URL.createObjectURL(file),
          inPlaylist: false,
        };
        setUserMediaAssets((prev) => [asset, ...prev]);
        try {
          await saveMediaAsset(asset);
        } catch {
          // Keeps in memory
        }
        addActivity('media', 'মিডিয়া আপলোড হয়েছে', file.name);
      }
    },
    [addActivity]
  );

  const removeMediaAsset = useCallback(async (id: string) => {
    setUserMediaAssets((prev) => {
      const target = prev.find((m) => m.id === id);
      if (target?.url && target.url.startsWith('blob:')) URL.revokeObjectURL(target.url);
      return prev.filter((m) => m.id !== id);
    });
    try {
      await deleteMediaAsset(id);
    } catch {
      // Ignore
    }
  }, []);

  const togglePlaylistItem = useCallback(async (id: string) => {
    setUserMediaAssets((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        const updated = { ...m, inPlaylist: !m.inPlaylist };
        void saveMediaAsset(updated).catch(() => {});
        return updated;
      })
    );
  }, []);

  const updateAudioChannel = useCallback(
    (id: AudioChannelState['id'], patch: Partial<AudioChannelState>) => {
      setAudioChannels((prev) => prev.map((ch) => (ch.id === id ? { ...ch, ...patch } : ch)));
      if (id === 'main-mic' && typeof patch.muted === 'boolean') {
        setMicMuted(patch.muted);
      }
    },
    []
  );

  const updateChroma = useCallback((patch: Partial<ChromaConfig>) => {
    setChroma((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateFacebookStream = useCallback((patch: Partial<PlatformStreamConfig>) => {
    setFacebookStream((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateYoutubeStream = useCallback((patch: Partial<PlatformStreamConfig>) => {
    setYoutubeStream((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateStreamQuality = useCallback((patch: Partial<StreamQualityConfig>) => {
    setStreamQuality((prev) => ({ ...prev, ...patch }));
  }, []);

  const startRecording = useCallback(async () => {
    setRecordingError(null);
    if (!isRecordingSupported()) {
      setRecordingError('এই ব্রাউজারটি লোকাল রেকর্ডিং (MediaRecorder API) সমর্থন করে না।');
      return;
    }
    if (!mediaStream) {
      setRecordingError('রেকর্ডিং শুরু করার আগে অনুগ্রহ করে ক্যামেরা চালু করুন।');
      return;
    }
    const mimeType = getSupportedRecordingMimeType();
    try {
      const recorder = mimeType
        ? new MediaRecorder(mediaStream, { mimeType })
        : new MediaRecorder(mediaStream);

      recordChunksRef.current = [];
      recordStartRef.current = Date.now();
      setRecordingDurationSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        const duration = Math.max(1, Math.floor((Date.now() - recordStartRef.current) / 1000));
        const finalMime = mimeType || recorder.mimeType || 'video/webm';
        const blob = new Blob(recordChunksRef.current, { type: finalMime });
        const record: RecordingRecord = {
          id: createId('rec'),
          title: `JAGROTO_REC_${new Date().toLocaleTimeString('en-GB', { hour12: false }).replace(/:/g, '')}`,
          createdAt: Date.now(),
          durationSec: duration,
          size: blob.size,
          mimeType: finalMime,
          blob,
          resolution: cameraSettings.resolution,
        };
        setRecordings((prev) => [record, ...prev]);
        if (preferences.saveRecordingsLocally) {
          void saveRecording(record).catch(() => {
            setRecordingError('ব্রাউজার স্টোরেজ পূর্ণ হওয়ায় রেকর্ডিং স্থায়ীভাবে সংরক্ষণ করা যায়নি। দয়া করে ডাউনলোড করুন।');
          });
        }
        setIsRecording(false);
        addActivity('recording', 'রেকর্ডিং সংরক্ষিত হয়েছে', `${record.title} (${duration}s)`);
      };

      recorder.onerror = () => {
        setRecordingError('রেকর্ডিং চলাকালীন একটি ব্রাউজার ত্রুটি ঘটেছে।');
        setIsRecording(false);
      };

      recorder.start(1000);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        setRecordingDurationSec(Math.floor((Date.now() - recordStartRef.current) / 1000));
      }, 500);
      addActivity('recording', 'রেকর্ডিং শুরু হয়েছে', `রেজোলিউশন: ${cameraSettings.resolution}`);
    } catch (err) {
      setRecordingError(err instanceof Error ? err.message : 'রেকর্ডিং শুরু করা যায়নি।');
    }
  }, [mediaStream, cameraSettings.resolution, preferences.saveRecordingsLocally, addActivity]);

  const stopRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') rec.stop();
    mediaRecorderRef.current = null;
  }, []);

  const removeRecording = useCallback(async (id: string) => {
    setRecordings((prev) => prev.filter((r) => r.id !== id));
    try {
      await deleteRecording(id);
    } catch {
      // Ignore
    }
  }, []);

  const addExternalRecording = useCallback(
    (record: RecordingRecord) => {
      setRecordings((prev) => [record, ...prev]);
      if (preferences.saveRecordingsLocally) {
        void saveRecording(record).catch(() => {
          setRecordingError(
            'ব্রাউজার স্টোরেজ পূর্ণ হওয়ায় রেকর্ডিং স্থায়ীভাবে সংরক্ষণ করা যায়নি। দয়া করে ডাউনলোড করুন।'
          );
        });
      }
      addActivity('recording', 'প্রোগ্রাম আউটপুট রেকর্ড সংরক্ষিত', `${record.title} (${record.durationSec}s)`);
    },
    [preferences.saveRecordingsLocally, addActivity]
  );

  const updatePreferences = useCallback((patch: Partial<StudioPreferences>) => {
    setPreferences((prev) => {
      const next = { ...prev, ...patch };
      savePreferences(next);
      return next;
    });
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const value: StudioContextValue = {
    activePage,
    setActivePage,
    scenes,
    previewSceneId,
    programSceneId,
    outgoingSceneId,
    setPreviewSceneId,
    takeToProgram,
    cutToProgram,
    activeTransition,
    setActiveTransition,
    transitionDurationSec,
    setTransitionDurationSec,
    isTransitioning,
    addCustomScene,
    updateScene,
    saveSceneConfig,
    saveSceneAsNew,
    duplicateScene,
    renameScene,
    deleteScene,
    restoreDefaultScenes,
    applyScenePresetToScene,
    addSceneLayer,
    updateSceneLayer,
    removeSceneLayer,
    reorderSceneLayer,
    toggleSceneGraphicsVisibility,
    cameraSettings,
    setCameraSettings,
    mediaStream,
    cameraActive: !!mediaStream,
    cameraLoading,
    cameraError,
    micMuted,
    toggleMicMute,
    videoDevices,
    audioDevices,
    startCamera,
    stopCamera,
    switchFacingMode,
    refreshDevices,
    cameraSources,
    cameraStreams,
    enableCameraSource,
    disableCameraSource,
    updateCameraSource,
    remoteCamInvite,
    createGuestCameraInvite,
    disconnectGuestCamera,
    closeGuestCameraSession,
    graphics,
    updateGraphics,
    setGraphicVisibility,
    toggleGraphicVisibility,
    showAllGraphics,
    hideAllGraphics,
    resetGraphics,
    graphicsPresets,
    applyGraphicsPreset,
    saveCustomPreset,
    deleteCustomPreset,
    lowerThirdPresets,
    saveLowerThirdPreset,
    applyLowerThirdPreset,
    deleteLowerThirdPreset,
    mediaAssets,
    uploadMediaFiles,
    removeMediaAsset,
    togglePlaylistItem,
    audioChannels,
    masterVolume,
    setMasterVolume,
    updateAudioChannel,
    chroma,
    updateChroma,
    facebookStream,
    youtubeStream,
    streamQuality,
    updateFacebookStream,
    updateYoutubeStream,
    updateStreamQuality,
    isRecording,
    recordingDurationSec,
    recordingError,
    recordings,
    startRecording,
    stopRecording,
    removeRecording,
    addExternalRecording,
    preferences,
    updatePreferences,
    activities,
    addActivity,
    notifications,
    markAllNotificationsRead,
  };

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
};

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used inside StudioProvider');
  return ctx;
}
