export type NavPageId =
  | 'dashboard'
  | 'studio'
  | 'camera'
  | 'graphics'
  | 'media'
  | 'audio'
  | 'chroma'
  | 'streaming'
  | 'recording'
  | 'settings';

export type SceneType =
  | 'main'
  | 'breaking'
  | 'interview'
  | 'field'
  | 'reporter-live'
  | 'media'
  | 'fullscreen-camera'
  | 'fullscreen-image'
  | 'custom';

export type TransitionType =
  | 'cut'
  | 'fade'
  | 'dissolve'
  | 'slide-left'
  | 'slide-right';

export type SceneLayerKind =
  | 'background'
  | 'camera'
  | 'image'
  | 'video'
  | 'channelLogo'
  | 'lowerThird'
  | 'newsTicker'
  | 'breakingBanner'
  | 'date'
  | 'time'
  | 'dayName'
  | 'presenterName'
  | 'presenterDesignation'
  | 'locationTag'
  | 'customText';

export interface SceneLayer {
  id: string;
  kind: SceneLayerKind;
  label: string;
  visible: boolean;
  locked: boolean;
  /** Percentage 0..100 */
  x: number;
  y: number;
  width: number;
  height: number;
  /** 0..100 */
  opacity: number;
  zIndex: number;
  sourceUrl?: string;
  cameraSourceId?: string;
  text?: string;
}

export interface SceneItem {
  id: string;
  name: string;
  labelBn: string;
  type: SceneType;
  backgroundUrl: string;
  showCamera: boolean;
  showGraphics: boolean;
  cameraSourceId?: string;
  mediaAssetId?: string;
  description: string;
  accentColor: string;
  layers?: SceneLayer[];
  /** Independent per-scene override for the 12 graphics visibility flags */
  graphicsVisibility?: Partial<GraphicsVisibility>;
  presetId?: string;
  updatedAt?: number;
}

export type CameraRole =
  | 'main'
  | 'secondary'
  | 'front'
  | 'back'
  | 'usb'
  | 'remote';

export type CameraConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error'
  | 'standby-remote';

export interface CameraSourceConfig {
  id: string;
  name: string;
  labelBn: string;
  role: CameraRole;
  enabled: boolean;
  deviceId: string;
  audioDeviceId: string;
  facingMode?: 'user' | 'environment';
  resolution: '1920x1080' | '1280x720' | '854x480';
  fps: 24 | 30 | 60;
  mirror: boolean;
  status: CameraConnectionStatus;
  errorMessage?: string;
  remoteUrl?: string;
}

export interface ScenePreset {
  id: string;
  name: string;
  labelBn: string;
  description: string;
  sceneType: SceneType;
  showCamera: boolean;
  showGraphics: boolean;
  graphicsVisibility: GraphicsVisibility;
  layerKinds: SceneLayerKind[];
}

export type OverlayAnimation = 'none' | 'fade' | 'slide-left' | 'slide-up';

export type AnchorPreset =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'
  | 'custom';

export interface GraphicPosition {
  anchor: AnchorPreset;
  x: number;
  y: number;
}

export type GraphicElementKey =
  | 'channelLogo'
  | 'date'
  | 'time'
  | 'dayName'
  | 'lowerThird'
  | 'breakingBanner'
  | 'newsTicker'
  | 'headlineBar'
  | 'presenterName'
  | 'presenterDesignation'
  | 'locationTag'
  | 'customText';

export type GraphicsVisibility = Record<GraphicElementKey, boolean>;

export type DateFormatPreset =
  | 'full-bn'
  | 'full-en'
  | 'slash'
  | 'dash-bn'
  | 'custom';

export interface GraphicBoxStyle {
  fontSize: number;
  textColor: string;
  bgColor: string;
  bgOpacity: number;
  align: 'left' | 'center' | 'right';
  borderWidth: number;
  borderColor: string;
  paddingX: number;
  paddingY: number;
  position: GraphicPosition;
}

export interface DateGraphicConfig extends GraphicBoxStyle {
  language: 'bn' | 'en';
  format: DateFormatPreset;
  customPattern: string;
}

export interface TimeGraphicConfig extends GraphicBoxStyle {
  hour12: boolean;
  numerals: 'bn' | 'en';
  showAmPm: boolean;
  showSeconds: boolean;
  timeZone: 'Asia/Dhaka';
}

export interface DayGraphicConfig extends GraphicBoxStyle {
  language: 'bn' | 'en';
  format: 'full' | 'short';
}

export type ClockToken = 'day' | 'date' | 'time';

export interface ClockComboConfig {
  mode: 'independent' | 'combined';
  order: ClockToken[];
  separator: string;
  position: GraphicPosition;
  fontSize: number;
  textColor: string;
  bgColor: string;
  bgOpacity: number;
  borderWidth: number;
  borderColor: string;
  paddingX: number;
  paddingY: number;
  align: 'left' | 'center' | 'right';
}

export type LowerThirdTemplate =
  | 'classic-bar'
  | 'gold-editorial'
  | 'breaking-slate'
  | 'minimal-glass';

export interface LowerThirdPreset {
  id: string;
  name: string;
  presenterName: string;
  designation: string;
  location: string;
  subtitle: string;
  template: LowerThirdTemplate;
}

export interface TickerMessage {
  id: string;
  text: string;
}

export interface GraphicsConfig {
  visibility: GraphicsVisibility;
  presenterName: string;
  designation: string;
  location: string;
  subtitle: string;
  lowerThirdTemplate: LowerThirdTemplate;
  lowerThirdPosition: GraphicPosition;
  breakingLabel: string;
  breakingText: string;
  breakingPosition: GraphicPosition;
  tickerLabel: string;
  tickerMessages: TickerMessage[];
  tickerText: string;
  tickerSpeed: number;
  tickerDirection: 'rtl' | 'ltr';
  tickerHeight: number;
  tickerFontSize: number;
  tickerBgColor: string;
  tickerTextColor: string;
  tickerAccentColor: string;
  tickerPaused: boolean;
  headlineText: string;
  headlinePosition: GraphicPosition;
  logoUrl?: string;
  logoText: string;
  logoSize: number;
  logoPosition: GraphicPosition;
  customText: string;
  customBox: GraphicBoxStyle;
  date: DateGraphicConfig;
  time: TimeGraphicConfig;
  day: DayGraphicConfig;
  clockCombo: ClockComboConfig;
  fontFamily: 'Hind Siliguri' | 'Plus Jakarta Sans';
  fontSize: number;
  textColor: string;
  bgColor: string;
  accentColor: string;
  animation: OverlayAnimation;
  showSafeMargins?: boolean;
}

export interface GraphicsPreset {
  id: string;
  name: string;
  labelBn: string;
  builtIn?: boolean;
  config: Partial<GraphicsConfig> & { visibility: GraphicsVisibility };
}

export type MediaKind = 'image' | 'video' | 'logo' | 'background';

export interface MediaAsset {
  id: string;
  name: string;
  kind: MediaKind;
  mimeType: string;
  size: number;
  createdAt: number;
  url?: string;
  blob?: Blob;
  builtIn?: boolean;
  inPlaylist?: boolean;
}

export interface AudioChannelState {
  id: 'main-mic' | 'ext-mic' | 'bgm' | 'video';
  label: string;
  labelBn: string;
  volume: number;
  muted: boolean;
  noiseReduction: boolean;
  sourceActive: boolean;
}

export interface ChromaConfig {
  enabled: boolean;
  keyColor: string;
  similarity: number;
  smoothness: number;
  spillReduction: number;
  backgroundUrl: string;
  backgroundType: 'image' | 'video';
}

export type StreamConnectionStatus =
  | 'not-connected'
  | 'relay-required'
  | 'testing'
  | 'error';

export interface PlatformStreamConfig {
  enabled: boolean;
  rtmpsUrl: string;
  streamKey: string;
  status: StreamConnectionStatus;
  statusNote: string;
}

export interface StreamQualityConfig {
  resolution: '1920x1080' | '1280x720' | '854x480';
  fps: 24 | 30 | 60;
  videoBitrateKbps: number;
  audioBitrateKbps: number;
  relayEndpoint: string;
}

export interface RecordingRecord {
  id: string;
  title: string;
  createdAt: number;
  durationSec: number;
  size: number;
  mimeType: string;
  blob?: Blob;
  resolution: string;
}

export interface ActivityEntry {
  id: string;
  timestamp: number;
  title: string;
  detail: string;
  category: 'studio' | 'camera' | 'graphics' | 'media' | 'recording' | 'streaming';
}

export interface CameraSettings {
  videoDeviceId: string;
  audioDeviceId: string;
  facingMode: 'user' | 'environment';
  resolution: '1920x1080' | '1280x720' | '854x480';
  fps: 24 | 30 | 60;
  mirrorPreview: boolean;
}

export interface StudioPreferences {
  operatorName: string;
  operatorRole: string;
  stationName: string;
  language: 'bn' | 'en';
  autoSwitchTransition: TransitionType;
  confirmBeforeStop: boolean;
  saveRecordingsLocally: boolean;
}
