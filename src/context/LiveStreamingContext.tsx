import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useStudio } from './StudioContext';
import { ProgramCompositor } from '../services/streaming/programCompositor';
import {
  createStreamingEngine,
  sanitizeSecretText,
  upgradeKnownRtmpUrl,
  type StreamPlatformId,
  type StreamingEngine,
  type StreamingEngineStatusSnapshot,
} from '../services/streaming/streamingEngine';
import {
  WhipPublisher,
  type WhipConnectionState,
  type WhipStats,
} from '../services/streaming/whipPublisher';
import {
  relayApiClient,
  type EncodingPreset,
  type RelayHealthResponse,
  type RelayStatusResponse,
  type RelayTarget,
} from '../services/streaming/relayApiClient';
import {
  RECORDING_QUALITY_PRESETS,
  getSupportedRecordingMimeType,
  isRecordingSupported,
  type RecordingQualityPreset,
} from '../services/recording/recordingService';
import { createId } from '../utils/format';
import type { RecordingRecord } from '../types/studio';

export interface TurnConfig {
  url: string;
  username: string;
  credential: string;
}

export interface StreamLogEntry {
  id: string;
  timestamp: number;
  level: 'info' | 'warn' | 'error';
  message: string;
}

interface NonSensitiveStreamPrefs {
  facebookRtmpsUrl: string;
  facebookEnabled: boolean;
  youtubeRtmpsUrl: string;
  youtubeEnabled: boolean;
  resolution: '1920x1080' | '1280x720' | '854x480';
  fps: 24 | 30 | 60;
  videoBitrateKbps: number;
  audioBitrateKbps: number;
  savedAt: number;
}

const STREAM_PREFS_KEY = 'jagroto_stream_settings_v1';

function loadNonSensitiveStreamPrefs(): NonSensitiveStreamPrefs | null {
  try {
    const raw = window.localStorage.getItem(STREAM_PREFS_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as NonSensitiveStreamPrefs;
  } catch {
    return null;
  }
}

function saveNonSensitiveStreamPrefs(prefs: NonSensitiveStreamPrefs): void {
  try {
    // Strictly excludes stream keys, API tokens, and TURN credentials
    window.localStorage.setItem(STREAM_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota issues
  }
}

interface LiveStreamingContextValue {
  // Modular StreamingEngine (Phase 1 Web / Phase 2 Android Native APK)
  engineMode: 'web-browser' | 'android-native';
  engineLabel: string;
  engineStatus: StreamingEngineStatusSnapshot;
  validatePlatformDestination: (platform: StreamPlatformId) => Promise<void>;
  startEngineBroadcast: (targets?: StreamPlatformId[]) => Promise<void>;
  stopEngineBroadcast: (targets?: StreamPlatformId[]) => Promise<void>;
  disconnectDestination: (platform: StreamPlatformId) => Promise<void>;
  saveDestinationSettings: () => void;
  lastSavedAt: number | null;
  updateEngineBitrate: (videoBitrateKbps: number, audioBitrateKbps?: number) => Promise<void>;
  // Secret-redacted real event logs
  streamLogs: StreamLogEntry[];
  clearStreamLogs: () => void;
  // Real Program Output Local Recording
  isProgramRecording: boolean;
  programRecordingDurationSec: number;
  programRecordingQualityId: RecordingQualityPreset['id'];
  setProgramRecordingQualityId: (id: RecordingQualityPreset['id']) => void;
  programRecordingError: string | null;
  latestProgramRecording: RecordingRecord | null;
  startProgramRecording: () => Promise<void>;
  stopProgramRecording: () => void;
  // Real audio master level (0..100) from Web Audio AnalyserNode
  audioLevel: number;
  // Existing optional WHIP / Relay support (preserved without requiring VPS)
  relayApiUrl: string;
  setRelayApiUrl: (v: string) => void;
  whipUrl: string;
  setWhipUrl: (v: string) => void;
  apiToken: string;
  setApiToken: (v: string) => void;
  whipToken: string;
  setWhipToken: (v: string) => void;
  encodingPreset: EncodingPreset;
  setEncodingPreset: (v: EncodingPreset) => void;
  turnConfig: TurnConfig;
  setTurnConfig: React.Dispatch<React.SetStateAction<TurnConfig>>;
  isOnAir: boolean;
  isBusy: boolean;
  actionError: string | null;
  actionNotice: string | null;
  clearMessages: () => void;
  whipState: WhipConnectionState;
  whipNote: string;
  whipStats: WhipStats | null;
  compositorFps: number;
  health: RelayHealthResponse | null;
  healthError: string | null;
  checkingHealth: boolean;
  relayStatus: RelayStatusResponse | null;
  statusPollError: string | null;
  checkServerHealth: () => Promise<RelayHealthResponse | null>;
  refreshRelayStatus: () => Promise<RelayStatusResponse | null>;
  startStream: (target: RelayTarget) => Promise<void>;
  stopStream: (target: RelayTarget) => Promise<void>;
  getCompositorCanvas: () => HTMLCanvasElement | null;
  setPreviewActive: (active: boolean) => void;
}

const LiveStreamingContext = createContext<LiveStreamingContextValue | null>(null);

export const LiveStreamingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    scenes,
    programSceneId,
    outgoingSceneId,
    activeTransition,
    transitionDurationSec,
    graphics,
    chroma,
    cameraStreams,
    mediaStream,
    cameraSettings,
    micMuted,
    audioChannels,
    masterVolume,
    facebookStream,
    youtubeStream,
    streamQuality,
    updateFacebookStream,
    updateYoutubeStream,
    updateStreamQuality,
    addExternalRecording,
    addActivity,
  } = useStudio();

  // Modular StreamingEngine instance
  const engineRef = useRef<StreamingEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = createStreamingEngine();
  }

  const [engineStatus, setEngineStatus] = useState<StreamingEngineStatusSnapshot>(() =>
    engineRef.current!.getStreamStatus()
  );

  // Secret-redacted real log entries
  const [streamLogs, setStreamLogs] = useState<StreamLogEntry[]>([]);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);

  const fbKeyRef = useRef(facebookStream.streamKey);
  const ytKeyRef = useRef(youtubeStream.streamKey);
  useEffect(() => {
    fbKeyRef.current = facebookStream.streamKey;
  }, [facebookStream.streamKey]);
  useEffect(() => {
    ytKeyRef.current = youtubeStream.streamKey;
  }, [youtubeStream.streamKey]);

  const appendLog = useCallback((level: 'info' | 'warn' | 'error', rawMessage: string) => {
    let msg = sanitizeSecretText(rawMessage, fbKeyRef.current);
    msg = sanitizeSecretText(msg, ytKeyRef.current);
    setStreamLogs((prev) => [
      { id: createId('slog'), timestamp: Date.now(), level, message: msg },
      ...prev.slice(0, 39),
    ]);
  }, []);

  const clearStreamLogs = useCallback(() => setStreamLogs([]), []);

  // Load saved NON-SENSITIVE destination settings on mount (never stream keys)
  useEffect(() => {
    const saved = loadNonSensitiveStreamPrefs();
    if (saved) {
      if (saved.facebookRtmpsUrl) {
        const fbUrl = upgradeKnownRtmpUrl('facebook', saved.facebookRtmpsUrl).url;
        updateFacebookStream({ rtmpsUrl: fbUrl, enabled: saved.facebookEnabled });
      }
      if (saved.youtubeRtmpsUrl) {
        const ytUrl = upgradeKnownRtmpUrl('youtube', saved.youtubeRtmpsUrl).url;
        updateYoutubeStream({ rtmpsUrl: ytUrl, enabled: saved.youtubeEnabled });
      }
      updateStreamQuality({
        resolution: saved.resolution,
        fps: saved.fps,
        videoBitrateKbps: saved.videoBitrateKbps,
        audioBitrateKbps: saved.audioBitrateKbps,
      });
      setLastSavedAt(saved.savedAt || null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Initialize modular StreamingEngine
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    void engine
      .initialize({
        quality: {
          resolution: streamQuality.resolution,
          fps: streamQuality.fps,
          videoBitrateKbps: streamQuality.videoBitrateKbps,
          audioBitrateKbps: streamQuality.audioBitrateKbps,
        },
        onLog: appendLog,
        onStatusUpdate: (snapshot) => setEngineStatus(snapshot),
      })
      .then(() => {
        setEngineStatus(engine.getStreamStatus());
      });
    // Only initialize once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Strictly volatile in-memory optional relay config
  const [relayApiUrl, setRelayApiUrl] = useState('');
  const [whipUrl, setWhipUrl] = useState('');
  const [apiToken, setApiToken] = useState('');
  const [whipToken, setWhipToken] = useState('');
  const [encodingPreset, setEncodingPreset] = useState<EncodingPreset>('veryfast');
  const [turnConfig, setTurnConfig] = useState<TurnConfig>({
    url: '',
    username: '',
    credential: '',
  });

  const [whipState, setWhipState] = useState<WhipConnectionState>('idle');
  const [whipNote, setWhipNote] = useState('WebRTC পাবলিশার বন্ধ রয়েছে');
  const [whipStats, setWhipStats] = useState<WhipStats | null>(null);
  const [compositorFps, setCompositorFps] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);

  const [health, setHealth] = useState<RelayHealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const [relayStatus, setRelayStatus] = useState<RelayStatusResponse | null>(null);
  const [statusPollError, setStatusPollError] = useState<string | null>(null);

  const [isBusy, setIsBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [previewActive, setPreviewActive] = useState(false);

  // Real Program Output Local Recording state
  const [isProgramRecording, setIsProgramRecording] = useState(false);
  const [programRecordingDurationSec, setProgramRecordingDurationSec] = useState(0);
  const [programRecordingQualityId, setProgramRecordingQualityId] =
    useState<RecordingQualityPreset['id']>('standard');
  const [programRecordingError, setProgramRecordingError] = useState<string | null>(null);
  const [latestProgramRecording, setLatestProgramRecording] = useState<RecordingRecord | null>(null);

  const compositorRef = useRef<ProgramCompositor | null>(null);
  const whipRef = useRef<WhipPublisher | null>(null);
  const transitionStartMsRef = useRef<number>(0);
  const prevOutgoingIdRef = useRef<string | null>(null);
  const isPublishingRef = useRef(false);

  const progRecorderRef = useRef<MediaRecorder | null>(null);
  const progRecordStreamRef = useRef<MediaStream | null>(null);
  const progRecordChunksRef = useRef<Blob[]>([]);
  const progRecordTimerRef = useRef<number | null>(null);
  const progRecordStartRef = useRef<number>(0);

  // Init compositor & whip publisher
  useEffect(() => {
    try {
      compositorRef.current = new ProgramCompositor();
    } catch {
      compositorRef.current = null;
    }
    whipRef.current = new WhipPublisher();

    const meterTimer = window.setInterval(() => {
      if (compositorRef.current) {
        setCompositorFps(compositorRef.current.getMeasuredFps());
        setAudioLevel(compositorRef.current.getAudioLevel());
      }
    }, 120);

    return () => {
      window.clearInterval(meterTimer);
      if (progRecordTimerRef.current) window.clearInterval(progRecordTimerRef.current);
      if (progRecorderRef.current && progRecorderRef.current.state !== 'inactive') {
        progRecorderRef.current.stop();
      }
      progRecordStreamRef.current?.getTracks().forEach((t) => t.stop());
      void whipRef.current?.stop();
      compositorRef.current?.destroy();
      compositorRef.current = null;
      whipRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (outgoingSceneId && outgoingSceneId !== prevOutgoingIdRef.current) {
      transitionStartMsRef.current = performance.now();
    }
    prevOutgoingIdRef.current = outgoingSceneId;
  }, [outgoingSceneId]);

  const programScene = useMemo(
    () => scenes.find((s) => s.id === programSceneId) || scenes[0],
    [scenes, programSceneId]
  );
  const outgoingScene = useMemo(
    () => (outgoingSceneId ? scenes.find((s) => s.id === outgoingSceneId) || null : null),
    [scenes, outgoingSceneId]
  );
  const mainMicVolume = useMemo(
    () => audioChannels.find((c) => c.id === 'main-mic')?.volume ?? 80,
    [audioChannels]
  );

  // Feed latest PROGRAM snapshot into compositor
  useEffect(() => {
    const comp = compositorRef.current;
    if (!comp || !programScene) return;
    comp.setOutputFormat(streamQuality.resolution, streamQuality.fps);
    comp.updateSnapshot({
      programScene,
      outgoingScene,
      transitionType: activeTransition,
      transitionStartMs: transitionStartMsRef.current,
      transitionDurationMs: Math.max(200, Math.min(3000, Math.round(transitionDurationSec * 1000))),
      graphics,
      chroma,
      cameraStreams,
      fallbackStream: mediaStream,
      mirrorCamera: cameraSettings.mirrorPreview,
      micMuted,
      mainMicVolume,
      masterVolume,
    });
  }, [
    programScene,
    outgoingScene,
    activeTransition,
    transitionDurationSec,
    graphics,
    chroma,
    cameraStreams,
    mediaStream,
    cameraSettings.mirrorPreview,
    micMuted,
    mainMicVolume,
    masterVolume,
    streamQuality.resolution,
    streamQuality.fps,
  ]);

  // Keep compositor active during preview, recording, or streaming
  useEffect(() => {
    const comp = compositorRef.current;
    if (!comp) return;
    const publishing =
      whipState === 'connecting' || whipState === 'connected' || whipState === 'reconnecting';
    isPublishingRef.current = publishing;
    if (previewActive || isProgramRecording || publishing) {
      comp.start();
    } else {
      comp.stop();
    }
  }, [previewActive, isProgramRecording, whipState]);

  // Strict honest ON AIR: true only if native Android bridge or backend server confirms live frames
  const isOnAir = engineStatus.isLive || relayStatus?.onAir === true;

  // Warn before accidental close during live or recording
  useEffect(() => {
    if (!isOnAir && !isProgramRecording && whipState !== 'connected') return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isOnAir, isProgramRecording, whipState]);

  // Save only NON-SENSITIVE destination URLs & quality settings
  const saveDestinationSettings = useCallback(() => {
    const fbChecked = upgradeKnownRtmpUrl('facebook', facebookStream.rtmpsUrl);
    const ytChecked = upgradeKnownRtmpUrl('youtube', youtubeStream.rtmpsUrl);
    if (fbChecked.upgraded) {
      updateFacebookStream({ rtmpsUrl: fbChecked.url });
    }
    if (ytChecked.upgraded) {
      updateYoutubeStream({ rtmpsUrl: ytChecked.url });
    }
    const savedAt = Date.now();
    saveNonSensitiveStreamPrefs({
      facebookRtmpsUrl: fbChecked.url,
      facebookEnabled: facebookStream.enabled,
      youtubeRtmpsUrl: ytChecked.url,
      youtubeEnabled: youtubeStream.enabled,
      resolution: streamQuality.resolution,
      fps: streamQuality.fps,
      videoBitrateKbps: streamQuality.videoBitrateKbps,
      audioBitrateKbps: streamQuality.audioBitrateKbps,
      savedAt,
    });
    setLastSavedAt(savedAt);
    setActionError(null);
    const upgradeNote =
      fbChecked.upgraded || ytChecked.upgraded
        ? ' (rtmp:// স্বয়ংক্রিয়ভাবে নিরাপদ rtmps://-এ আপগ্রেড হয়েছে)'
        : '';
    setActionNotice(
      `RTMPS সার্ভার URL ও কোয়ালিটি সেটিংস সংরক্ষিত হয়েছে${upgradeNote}। নিরাপত্তার কারণে Stream Key শুধুমাত্র এই সেশনের মেমোরিতে রাখা হয়।`
    );
    appendLog(
      'info',
      `নন-সেনসিটিভ স্ট্রিমিং সেটিংস সংরক্ষিত${upgradeNote} (Stream Key সংরক্ষিত হয়নি)`
    );
  }, [
    facebookStream,
    youtubeStream,
    streamQuality,
    updateFacebookStream,
    updateYoutubeStream,
    appendLog,
  ]);

  const validatePlatformDestination = useCallback(
    async (platform: StreamPlatformId) => {
      setActionError(null);
      setActionNotice(null);
      const engine = engineRef.current;
      if (!engine) return;
      const cfg = platform === 'facebook' ? facebookStream : youtubeStream;
      const checked = upgradeKnownRtmpUrl(platform, cfg.rtmpsUrl);
      if (checked.upgraded) {
        if (platform === 'facebook') {
          updateFacebookStream({ rtmpsUrl: checked.url });
        } else {
          updateYoutubeStream({ rtmpsUrl: checked.url });
        }
        appendLog(
          'info',
          `${platform === 'facebook' ? 'Facebook Live' : 'YouTube Live'} URL নিরাপদ rtmps://-এ আপগ্রেড করা হয়েছে।`
        );
      }
      const res = await engine.connect({
        platform,
        enabled: cfg.enabled,
        rtmpsUrl: checked.url,
        streamKey: cfg.streamKey,
      });
      setEngineStatus(engine.getStreamStatus());
      if (res.ok) {
        setActionNotice(
          checked.upgraded
            ? `${res.message} (স্বয়ংক্রিয়ভাবে নিরাপদ rtmps:// ব্যবহার করা হয়েছে)`
            : res.message
        );
      } else {
        setActionError(res.message);
      }
    },
    [facebookStream, youtubeStream, updateFacebookStream, updateYoutubeStream, appendLog]
  );

  const startEngineBroadcast = useCallback(
    async (targets?: StreamPlatformId[]) => {
      setActionError(null);
      setActionNotice(null);
      const engine = engineRef.current;
      const comp = compositorRef.current;
      if (!engine || !comp) {
        setActionError('স্ট্রিমিং ইঞ্জিন প্রস্তুত নয়।');
        return;
      }

      const activeTargets: StreamPlatformId[] =
        targets && targets.length > 0
          ? targets
          : ([
              facebookStream.enabled ? 'facebook' : null,
              youtubeStream.enabled ? 'youtube' : null,
            ].filter(Boolean) as StreamPlatformId[]);

      if (activeTargets.length === 0) {
        setActionError('অন্তত একটি গন্তব্য (Facebook Live বা YouTube Live) সক্রিয় করুন।');
        return;
      }

      setIsBusy(true);
      try {
        // Validate every requested destination first
        for (const platform of activeTargets) {
          const cfg = platform === 'facebook' ? facebookStream : youtubeStream;
          const res = await engine.connect({
            platform,
            enabled: true,
            rtmpsUrl: cfg.rtmpsUrl,
            streamKey: cfg.streamKey,
          });
          if (!res.ok) {
            setEngineStatus(engine.getStreamStatus());
            setActionError(res.message);
            return;
          }
        }

        // Capture real PROGRAM output canvas + Web Audio mixed output
        const programStream = comp.createRecordingStream();
        const result = await engine.startStreaming(programStream, activeTargets);
        // Stop cloned capture tracks immediately if browser engine didn't start real transmission
        if (!result.started) {
          programStream.getTracks().forEach((t) => t.stop());
        }
        setEngineStatus(engine.getStreamStatus());

        if (result.started) {
          setActionNotice(result.results.map((r) => r.message).join(' · '));
        } else {
          setActionError(
            result.results[0]?.message ||
              'সরাসরি ব্রাউজার থেকে RTMPS সম্প্রচার সমর্থিত নয়।'
          );
        }
      } finally {
        setIsBusy(false);
      }
    },
    [facebookStream, youtubeStream]
  );

  const stopEngineBroadcast = useCallback(async (targets?: StreamPlatformId[]) => {
    const engine = engineRef.current;
    if (!engine) return;
    setIsBusy(true);
    try {
      await engine.stopStreaming(targets);
      setEngineStatus(engine.getStreamStatus());
      setActionNotice('স্ট্রিমিং সেশন বন্ধ করা হয়েছে।');
    } finally {
      setIsBusy(false);
    }
  }, []);

  const disconnectDestination = useCallback(async (platform: StreamPlatformId) => {
    const engine = engineRef.current;
    if (!engine) return;
    await engine.disconnect([platform]);
    setEngineStatus(engine.getStreamStatus());
  }, []);

  const updateEngineBitrate = useCallback(
    async (videoBitrateKbps: number, audioBitrateKbps?: number) => {
      const clampedV = Math.min(12000, Math.max(500, Math.round(videoBitrateKbps)));
      const clampedA =
        typeof audioBitrateKbps === 'number'
          ? Math.min(320, Math.max(64, Math.round(audioBitrateKbps)))
          : streamQuality.audioBitrateKbps;
      updateStreamQuality({ videoBitrateKbps: clampedV, audioBitrateKbps: clampedA });
      if (engineRef.current) {
        await engineRef.current.updateBitrate(clampedV, clampedA);
        setEngineStatus(engineRef.current.getStreamStatus());
      }
    },
    [streamQuality.audioBitrateKbps, updateStreamQuality]
  );

  // Real Browser Local Recording of the actual PROGRAM OUTPUT
  const startProgramRecording = useCallback(async () => {
    setProgramRecordingError(null);
    if (!isRecordingSupported()) {
      const msg = 'এই ব্রাউজারে MediaRecorder API সমর্থিত নয়।';
      setProgramRecordingError(msg);
      appendLog('error', msg);
      return;
    }

    const comp = compositorRef.current;
    if (!comp) {
      const msg = 'Program Output কম্পোজিটর প্রস্তুত নয়।';
      setProgramRecordingError(msg);
      appendLog('error', msg);
      return;
    }

    const preset =
      RECORDING_QUALITY_PRESETS.find((p) => p.id === programRecordingQualityId) ||
      RECORDING_QUALITY_PRESETS[1];

    try {
      comp.setOutputFormat(preset.resolution, streamQuality.fps);
      const stream = comp.createRecordingStream();
      progRecordStreamRef.current = stream;

      const mimeType = getSupportedRecordingMimeType();
      const options: MediaRecorderOptions = {
        videoBitsPerSecond: preset.videoBitsPerSecond,
        audioBitsPerSecond: preset.audioBitsPerSecond,
      };
      if (mimeType) options.mimeType = mimeType;

      const recorder = new MediaRecorder(stream, options);
      progRecordChunksRef.current = [];
      progRecordStartRef.current = Date.now();
      setProgramRecordingDurationSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) progRecordChunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        if (progRecordTimerRef.current) {
          window.clearInterval(progRecordTimerRef.current);
          progRecordTimerRef.current = null;
        }
        progRecordStreamRef.current?.getTracks().forEach((t) => t.stop());
        progRecordStreamRef.current = null;

        const duration = Math.max(1, Math.floor((Date.now() - progRecordStartRef.current) / 1000));
        const finalMime = mimeType || recorder.mimeType || 'video/webm';
        const blob = new Blob(progRecordChunksRef.current, { type: finalMime });
        const record: RecordingRecord = {
          id: createId('rec'),
          title: `JAGROTO_PGM_${new Date()
            .toLocaleTimeString('en-GB', { hour12: false })
            .replace(/:/g, '')}`,
          createdAt: Date.now(),
          durationSec: duration,
          size: blob.size,
          mimeType: finalMime,
          blob,
          resolution: preset.resolution,
        };
        setLatestProgramRecording(record);
        addExternalRecording(record);
        setIsProgramRecording(false);
        appendLog('info', `প্রোগ্রাম আউটপুট রেকর্ডিং সম্পন্ন (${preset.resolution}, ${duration}s)`);
      };

      recorder.onerror = () => {
        setProgramRecordingError('প্রোগ্রাম রেকর্ডিং চলাকালীন ব্রাউজার ত্রুটি ঘটেছে।');
        setIsProgramRecording(false);
        appendLog('error', 'MediaRecorder প্রোগ্রাম রেকর্ডিংয়ে ত্রুটি ঘটেছে।');
      };

      recorder.start(1000);
      progRecorderRef.current = recorder;
      setIsProgramRecording(true);
      progRecordTimerRef.current = window.setInterval(() => {
        setProgramRecordingDurationSec(
          Math.floor((Date.now() - progRecordStartRef.current) / 1000)
        );
      }, 500);
      appendLog('info', `প্রোগ্রাম আউটপুট রেকর্ডিং শুরু (${preset.resolution} · ${finalCodecLabel(mimeType)})`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'প্রোগ্রাম রেকর্ডিং শুরু করা যায়নি।';
      setProgramRecordingError(msg);
      appendLog('error', msg);
    }
  }, [programRecordingQualityId, streamQuality.fps, addExternalRecording, appendLog]);

  const stopProgramRecording = useCallback(() => {
    const rec = progRecorderRef.current;
    if (rec && rec.state !== 'inactive') rec.stop();
    progRecorderRef.current = null;
  }, []);

  // Optional external relay methods preserved
  const checkServerHealth = useCallback(async () => {
    setHealthError(null);
    if (!relayApiUrl.trim()) {
      setHealth(null);
      setHealthError('প্রথমে Backend Relay API URL প্রদান করুন।');
      return null;
    }
    setCheckingHealth(true);
    try {
      const data = await relayApiClient.health(relayApiUrl);
      setHealth(data);
      appendLog(
        'info',
        `রিলে হেলথ চেক: FFmpeg=${data.ffmpegAvailable ? 'OK' : 'NO'}, MediaMTX=${
          data.mediaMtxReachable ? 'OK' : 'NO'
        }`
      );
      addActivity(
        'streaming',
        'রিলে সার্ভার হেলথ চেক',
        `FFmpeg: ${data.ffmpegAvailable ? 'উপলব্ধ' : 'অনুপস্থিত'} · MediaMTX: ${
          data.mediaMtxReachable ? 'সংযুক্ত' : 'অপ্রাপ্য'
        }`
      );
      return data;
    } catch (err) {
      setHealth(null);
      const msg =
        err instanceof Error
          ? err.message
          : 'রিলে সার্ভারে পৌঁছানো যায়নি। সার্ভার চালু ও HTTPS/CORS কনফিগারেশন যাচাই করুন।';
      setHealthError(msg);
      appendLog('error', msg);
      return null;
    } finally {
      setCheckingHealth(false);
    }
  }, [relayApiUrl, appendLog, addActivity]);

  const refreshRelayStatus = useCallback(async () => {
    if (!relayApiUrl.trim() || !apiToken.trim()) return null;
    try {
      const data = await relayApiClient.status(relayApiUrl, apiToken);
      setRelayStatus(data);
      setStatusPollError(null);
      return data;
    } catch (err) {
      setStatusPollError(err instanceof Error ? err.message : 'সার্ভার স্ট্যাটাস পড়া যায়নি।');
      return null;
    }
  }, [relayApiUrl, apiToken]);

  useEffect(() => {
    const backendActive =
      relayStatus?.platforms.facebook.status === 'live' ||
      relayStatus?.platforms.facebook.status === 'starting' ||
      relayStatus?.platforms.youtube.status === 'live' ||
      relayStatus?.platforms.youtube.status === 'starting';

    if (!relayApiUrl.trim() || !apiToken.trim()) return;
    if (!isPublishingRef.current && !backendActive) return;

    const timer = window.setInterval(() => {
      void refreshRelayStatus();
    }, 2000);
    return () => window.clearInterval(timer);
  }, [relayApiUrl, apiToken, whipState, relayStatus, refreshRelayStatus]);

  const clearMessages = useCallback(() => {
    setActionError(null);
    setActionNotice(null);
  }, []);

  const buildIceServers = useCallback((): RTCIceServer[] => {
    const servers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];
    const url = turnConfig.url.trim();
    if (url) {
      const entry: RTCIceServer = { urls: url };
      if (turnConfig.username.trim()) entry.username = turnConfig.username.trim();
      if (turnConfig.credential.trim()) entry.credential = turnConfig.credential.trim();
      servers.push(entry);
    }
    return servers;
  }, [turnConfig]);

  const startStream = useCallback(
    async (target: RelayTarget) => {
      setActionError(null);
      setActionNotice(null);

      if (!relayApiUrl.trim() || !whipUrl.trim() || !apiToken.trim()) {
        setActionError('কাস্টম WHIP/Relay ব্যবহার করতে Relay API URL, WHIP URL এবং Studio API Token দিন।');
        return;
      }

      const comp = compositorRef.current;
      const whip = whipRef.current;
      if (!comp || !whip) {
        setActionError('ব্রডকাস্ট কম্পোজিটর প্রস্তুত নয়।');
        return;
      }

      setIsBusy(true);
      try {
        if (!whip.isActive()) {
          comp.setOutputFormat(streamQuality.resolution, streamQuality.fps);
          const programStream = comp.captureProgramStream();
          await whip.start(programStream, {
            whipUrl: whipUrl.trim(),
            bearerToken: whipToken.trim() || undefined,
            iceServers: buildIceServers(),
            maxVideoBitrateKbps: streamQuality.videoBitrateKbps,
            maxAudioBitrateKbps: streamQuality.audioBitrateKbps,
            onStateChange: (state, note) => {
              setWhipState(state);
              if (note) setWhipNote(note);
            },
            onStats: (stats) => setWhipStats(stats),
          });
        }

        const payload = {
          target,
          quality: {
            resolution: streamQuality.resolution,
            fps: streamQuality.fps,
            videoBitrateKbps: streamQuality.videoBitrateKbps,
            audioBitrateKbps: streamQuality.audioBitrateKbps,
            preset: encodingPreset,
          },
          ...(target === 'facebook' || target === 'both'
            ? {
                facebook: {
                  rtmpsUrl: facebookStream.rtmpsUrl.trim(),
                  streamKey: facebookStream.streamKey.trim(),
                },
              }
            : {}),
          ...(target === 'youtube' || target === 'both'
            ? {
                youtube: {
                  rtmpsUrl: youtubeStream.rtmpsUrl.trim(),
                  streamKey: youtubeStream.streamKey.trim(),
                },
              }
            : {}),
        };

        const status = await relayApiClient.start(relayApiUrl, apiToken, payload);
        setRelayStatus(status);
        setStatusPollError(null);
        setActionNotice(
          'রিলে কমান্ড পাঠানো হয়েছে। FFmpeg ফ্রেম নিশ্চিত করলে লাল ON AIR সিগন্যাল চালু হবে।'
        );
        appendLog('info', `ঐচ্ছিক WHIP/Relay শুরু অনুরোধ পাঠানো হয়েছে (${target})`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'লাইভ স্ট্রিমিং শুরু করা যায়নি।';
        setActionError(msg);
        appendLog('error', msg);
        if (whip.isActive()) {
          await whip.stop();
          setWhipStats(null);
        }
      } finally {
        setIsBusy(false);
      }
    },
    [
      relayApiUrl,
      whipUrl,
      apiToken,
      whipToken,
      facebookStream,
      youtubeStream,
      streamQuality,
      encodingPreset,
      buildIceServers,
      appendLog,
    ]
  );

  const stopStream = useCallback(
    async (target: RelayTarget) => {
      setActionError(null);
      setActionNotice(null);
      setIsBusy(true);
      try {
        let nextStatus: RelayStatusResponse | null = null;
        if (relayApiUrl.trim() && apiToken.trim()) {
          nextStatus = await relayApiClient.stop(relayApiUrl, apiToken, target);
          setRelayStatus(nextStatus);
        }
        const stillRunning =
          nextStatus &&
          (nextStatus.platforms.facebook.status === 'live' ||
            nextStatus.platforms.facebook.status === 'starting' ||
            nextStatus.platforms.youtube.status === 'live' ||
            nextStatus.platforms.youtube.status === 'starting');
        if (target === 'both' || !stillRunning) {
          await whipRef.current?.stop();
          setWhipStats(null);
        }
        appendLog('info', `ঐচ্ছিক WHIP/Relay বন্ধ করা হয়েছে (${target})`);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'স্ট্রিম বন্ধ করতে সমস্যা হয়েছে।');
      } finally {
        setIsBusy(false);
      }
    },
    [relayApiUrl, apiToken, appendLog]
  );

  const getCompositorCanvas = useCallback(() => compositorRef.current?.getCanvas() || null, []);

  const value: LiveStreamingContextValue = {
    engineMode: engineRef.current.mode,
    engineLabel: engineRef.current.label,
    engineStatus,
    validatePlatformDestination,
    startEngineBroadcast,
    stopEngineBroadcast,
    disconnectDestination,
    saveDestinationSettings,
    lastSavedAt,
    updateEngineBitrate,
    streamLogs,
    clearStreamLogs,
    isProgramRecording,
    programRecordingDurationSec,
    programRecordingQualityId,
    setProgramRecordingQualityId,
    programRecordingError,
    latestProgramRecording,
    startProgramRecording,
    stopProgramRecording,
    audioLevel,
    relayApiUrl,
    setRelayApiUrl,
    whipUrl,
    setWhipUrl,
    apiToken,
    setApiToken,
    whipToken,
    setWhipToken,
    encodingPreset,
    setEncodingPreset,
    turnConfig,
    setTurnConfig,
    isOnAir,
    isBusy,
    actionError,
    actionNotice,
    clearMessages,
    whipState,
    whipNote,
    whipStats,
    compositorFps,
    health,
    healthError,
    checkingHealth,
    relayStatus,
    statusPollError,
    checkServerHealth,
    refreshRelayStatus,
    startStream,
    stopStream,
    getCompositorCanvas,
    setPreviewActive,
  };

  return (
    <LiveStreamingContext.Provider value={value}>{children}</LiveStreamingContext.Provider>
  );
};

function finalCodecLabel(mimeType: string): string {
  if (!mimeType) return 'default';
  if (mimeType.includes('vp9')) return 'VP9/Opus';
  if (mimeType.includes('vp8')) return 'VP8/Opus';
  if (mimeType.includes('h264')) return 'H.264/Opus';
  if (mimeType.includes('mp4')) return 'MP4';
  return mimeType;
}

export function useLiveStreaming(): LiveStreamingContextValue {
  const ctx = useContext(LiveStreamingContext);
  if (!ctx) throw new Error('useLiveStreaming must be used inside LiveStreamingProvider');
  return ctx;
}
