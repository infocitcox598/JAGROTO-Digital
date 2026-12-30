import type {
  CameraSourceConfig,
  GraphicsVisibility,
  SceneItem,
  SceneLayer,
  SceneLayerKind,
  ScenePreset,
} from '../types/studio';
import { STUDIO_IMAGES, ALL_HIDDEN } from './assets';
import { createId } from './format';

export const LAYER_KIND_LABELS: Record<SceneLayerKind, string> = {
  background: 'ব্যাকগ্রাউন্ড',
  camera: 'ক্যামেরা ফিড',
  image: 'ছবি ওভারলে',
  video: 'ভিডিও প্লেয়ার',
  channelLogo: 'চ্যানেল লোগো',
  lowerThird: 'লোয়ার থার্ড',
  newsTicker: 'নিউজ টিকার',
  breakingBanner: 'ব্রেকিং নিউজ ব্যানার',
  date: 'তারিখ',
  time: 'সময়',
  dayName: 'বার',
  presenterName: 'উপস্থাপকের নাম',
  presenterDesignation: 'উপস্থাপকের পদবি',
  locationTag: 'লোকেশন ট্যাগ',
  customText: 'কাস্টম টেক্সট',
};

export function createDefaultLayer(kind: SceneLayerKind, zIndex = 1, sourceUrl?: string): SceneLayer {
  const defaults: Record<SceneLayerKind, Partial<SceneLayer>> = {
    background: { x: 0, y: 0, width: 100, height: 100, zIndex: 0 },
    camera: { x: 0, y: 0, width: 100, height: 100, zIndex: 1, cameraSourceId: 'cam-main' },
    image: { x: 64, y: 12, width: 32, height: 32, zIndex: 2, sourceUrl: sourceUrl || STUDIO_IMAGES.field },
    video: { x: 0, y: 0, width: 100, height: 100, zIndex: 2, sourceUrl },
    channelLogo: { x: 3, y: 4, width: 22, height: 10, zIndex: 10 },
    lowerThird: { x: 3, y: 68, width: 52, height: 18, zIndex: 11 },
    newsTicker: { x: 0, y: 90, width: 100, height: 10, zIndex: 15 },
    breakingBanner: { x: 4, y: 78, width: 92, height: 11, zIndex: 14 },
    date: { x: 70, y: 12, width: 26, height: 8, zIndex: 12 },
    time: { x: 72, y: 4, width: 24, height: 8, zIndex: 12 },
    dayName: { x: 74, y: 20, width: 22, height: 7, zIndex: 12 },
    presenterName: { x: 4, y: 70, width: 38, height: 8, zIndex: 13 },
    presenterDesignation: { x: 4, y: 78, width: 38, height: 6, zIndex: 13 },
    locationTag: { x: 4, y: 84, width: 28, height: 6, zIndex: 13 },
    customText: { x: 24, y: 4, width: 24, height: 7, zIndex: 12, text: 'সরাসরি সম্প্রচার' },
  };

  return {
    id: createId('lyr'),
    kind,
    label: LAYER_KIND_LABELS[kind],
    visible: true,
    locked: kind === 'background',
    opacity: 100,
    zIndex,
    x: 10,
    y: 10,
    width: 30,
    height: 20,
    ...defaults[kind],
  };
}

export function buildLayersForScene(
  kinds: SceneLayerKind[],
  bgUrl: string,
  cameraSourceId = 'cam-main'
): SceneLayer[] {
  return kinds.map((kind, idx) => {
    const layer = createDefaultLayer(kind, idx);
    if (kind === 'background') layer.sourceUrl = bgUrl;
    if (kind === 'camera') layer.cameraSourceId = cameraSourceId;
    return layer;
  });
}

const STANDARD_VIS: GraphicsVisibility = {
  channelLogo: true,
  date: true,
  time: true,
  dayName: true,
  lowerThird: true,
  breakingBanner: false,
  newsTicker: true,
  headlineBar: false,
  presenterName: true,
  presenterDesignation: true,
  locationTag: true,
  customText: false,
};

const BREAKING_VIS: GraphicsVisibility = {
  channelLogo: true,
  date: true,
  time: true,
  dayName: true,
  lowerThird: false,
  breakingBanner: true,
  newsTicker: true,
  headlineBar: false,
  presenterName: false,
  presenterDesignation: false,
  locationTag: true,
  customText: true,
};

const INTERVIEW_VIS: GraphicsVisibility = {
  channelLogo: true,
  date: false,
  time: true,
  dayName: false,
  lowerThird: true,
  breakingBanner: false,
  newsTicker: false,
  headlineBar: false,
  presenterName: true,
  presenterDesignation: true,
  locationTag: false,
  customText: false,
};

const REPORTER_VIS: GraphicsVisibility = {
  channelLogo: true,
  date: true,
  time: true,
  dayName: false,
  lowerThird: true,
  breakingBanner: false,
  newsTicker: true,
  headlineBar: false,
  presenterName: true,
  presenterDesignation: true,
  locationTag: true,
  customText: true,
};

const MEDIA_VIS: GraphicsVisibility = {
  channelLogo: true,
  date: false,
  time: true,
  dayName: false,
  lowerThird: false,
  breakingBanner: false,
  newsTicker: true,
  headlineBar: true,
  presenterName: false,
  presenterDesignation: false,
  locationTag: false,
  customText: false,
};

export const PROFESSIONAL_SCENE_PRESETS: ScenePreset[] = [
  {
    id: 'sp-standard-news',
    name: 'Standard News Broadcast',
    labelBn: 'স্ট্যান্ডার্ড নিউজ ব্রডকাস্ট',
    description: 'লোগো, সময়-তারিখ, লোয়ার থার্ড এবং নিউজ টিকারসহ মূল সংবাদ সেটআপ',
    sceneType: 'main',
    showCamera: true,
    showGraphics: true,
    graphicsVisibility: STANDARD_VIS,
    layerKinds: ['background', 'camera', 'channelLogo', 'lowerThird', 'newsTicker', 'date', 'time', 'dayName'],
  },
  {
    id: 'sp-breaking-news',
    name: 'Breaking News Broadcast',
    labelBn: 'ব্রেকিং নিউজ ব্রডকাস্ট',
    description: 'জরুরি ব্রেকিং ব্যানার, স্ক্রলিং টিকার এবং লাইভ স্টুডিও লুক',
    sceneType: 'breaking',
    showCamera: true,
    showGraphics: true,
    graphicsVisibility: BREAKING_VIS,
    layerKinds: ['background', 'camera', 'channelLogo', 'breakingBanner', 'newsTicker', 'time', 'customText'],
  },
  {
    id: 'sp-interview',
    name: 'Interview Layout',
    labelBn: 'সাক্ষাৎকার লেআউট',
    description: 'টক-শো ও অতিথির আলোচনার জন্য পরিচ্ছন্ন লোয়ার থার্ড বিন্যাস',
    sceneType: 'interview',
    showCamera: true,
    showGraphics: true,
    graphicsVisibility: INTERVIEW_VIS,
    layerKinds: ['background', 'camera', 'channelLogo', 'lowerThird', 'time'],
  },
  {
    id: 'sp-reporter-live',
    name: 'Reporter Live Layout',
    labelBn: 'রিপোর্টার লাইভ লেআউট',
    description: 'মাঠ প্রতিবেদকের নাম, লোকেশন ট্যাগ ও সরাসরি সম্প্রচার ব্যাজসহ',
    sceneType: 'reporter-live',
    showCamera: true,
    showGraphics: true,
    graphicsVisibility: REPORTER_VIS,
    layerKinds: ['background', 'camera', 'channelLogo', 'lowerThird', 'locationTag', 'customText', 'newsTicker'],
  },
  {
    id: 'sp-fullscreen-media',
    name: 'Full Screen Media',
    labelBn: 'ফুল স্ক্রিন মিডিয়া',
    description: 'ভিডিও প্যাকেজ বা পূর্ণ স্ক্রিন ছবি প্রদর্শনের জন্য সেটআপ',
    sceneType: 'media',
    showCamera: false,
    showGraphics: true,
    graphicsVisibility: MEDIA_VIS,
    layerKinds: ['background', 'image', 'channelLogo', 'newsTicker'],
  },
  {
    id: 'sp-clean-camera',
    name: 'Clean Camera View',
    labelBn: 'ক্লিন ক্যামেরা ভিউ',
    description: 'কোনো গ্রাফিক্স ছাড়াই সম্পূর্ণ পরিষ্কার ক্যামেরা আউটপুট',
    sceneType: 'fullscreen-camera',
    showCamera: true,
    showGraphics: false,
    graphicsVisibility: { ...ALL_HIDDEN },
    layerKinds: ['camera'],
  },
];

export const DEFAULT_BROADCAST_SCENES: SceneItem[] = [
  {
    id: 'scene-main',
    name: 'Main News Studio',
    labelBn: 'প্রধান নিউজ স্টুডিও',
    type: 'main',
    backgroundUrl: STUDIO_IMAGES.newsroom,
    showCamera: true,
    showGraphics: true,
    cameraSourceId: 'cam-main',
    description: 'প্রধান সংবাদ পাঠক ডেস্ক এবং পূর্ণ গ্রাফিক্স ওভারলে',
    accentColor: '#D4AF37',
    graphicsVisibility: STANDARD_VIS,
    layers: buildLayersForScene(
      ['background', 'camera', 'channelLogo', 'lowerThird', 'newsTicker', 'date', 'time', 'dayName'],
      STUDIO_IMAGES.newsroom,
      'cam-main'
    ),
    presetId: 'sp-standard-news',
  },
  {
    id: 'scene-breaking',
    name: 'Breaking News',
    labelBn: 'ব্রেকিং নিউজ',
    type: 'breaking',
    backgroundUrl: STUDIO_IMAGES.breaking,
    showCamera: true,
    showGraphics: true,
    cameraSourceId: 'cam-main',
    description: 'জরুরি সংবাদ ব্যানার এবং কন্ট্রোল রুম ব্যাকড্রপ',
    accentColor: '#E31B23',
    graphicsVisibility: BREAKING_VIS,
    layers: buildLayersForScene(
      ['background', 'camera', 'channelLogo', 'breakingBanner', 'newsTicker', 'time', 'customText'],
      STUDIO_IMAGES.breaking,
      'cam-main'
    ),
    presetId: 'sp-breaking-news',
  },
  {
    id: 'scene-interview',
    name: 'Interview',
    labelBn: 'সাক্ষাৎকার',
    type: 'interview',
    backgroundUrl: STUDIO_IMAGES.interview,
    showCamera: true,
    showGraphics: true,
    cameraSourceId: 'cam-secondary',
    description: 'টক-শো ও অতিথি আলোচনার জন্য স্টুডিও সেট',
    accentColor: '#D4AF37',
    graphicsVisibility: INTERVIEW_VIS,
    layers: buildLayersForScene(
      ['background', 'camera', 'channelLogo', 'lowerThird', 'time'],
      STUDIO_IMAGES.interview,
      'cam-secondary'
    ),
    presetId: 'sp-interview',
  },
  {
    id: 'scene-field',
    name: 'Field Report',
    labelBn: 'মাঠ প্রতিবেদন',
    type: 'field',
    backgroundUrl: STUDIO_IMAGES.field,
    showCamera: true,
    showGraphics: true,
    cameraSourceId: 'cam-back',
    description: 'মাঠ পর্যায়ের সংবাদ সংগ্রহ ও ব্যাক ক্যামেরা ফিড',
    accentColor: '#19C37D',
    graphicsVisibility: REPORTER_VIS,
    layers: buildLayersForScene(
      ['background', 'camera', 'channelLogo', 'lowerThird', 'locationTag', 'newsTicker'],
      STUDIO_IMAGES.field,
      'cam-back'
    ),
    presetId: 'sp-reporter-live',
  },
  {
    id: 'scene-reporter-live',
    name: 'Reporter Live',
    labelBn: 'রিপোর্টার লাইভ',
    type: 'reporter-live',
    backgroundUrl: STUDIO_IMAGES.field,
    showCamera: true,
    showGraphics: true,
    cameraSourceId: 'cam-front',
    description: 'সরাসরি রিপোর্টারের লাইভ সংযোগ এবং লোকেশন ট্যাগ',
    accentColor: '#E31B23',
    graphicsVisibility: REPORTER_VIS,
    layers: buildLayersForScene(
      ['background', 'camera', 'channelLogo', 'lowerThird', 'locationTag', 'customText', 'newsTicker'],
      STUDIO_IMAGES.field,
      'cam-front'
    ),
    presetId: 'sp-reporter-live',
  },
  {
    id: 'scene-media',
    name: 'Media Playback',
    labelBn: 'মিডিয়া প্লেব্যাক',
    type: 'media',
    backgroundUrl: STUDIO_IMAGES.newsroom,
    showCamera: false,
    showGraphics: true,
    description: 'আপলোড করা ভিডিও প্যাকেজ বা রিপোর্ট প্লেব্যাক',
    accentColor: '#3B82F6',
    graphicsVisibility: MEDIA_VIS,
    layers: buildLayersForScene(
      ['background', 'video', 'channelLogo', 'newsTicker'],
      STUDIO_IMAGES.newsroom
    ),
    presetId: 'sp-fullscreen-media',
  },
  {
    id: 'scene-fullscreen-cam',
    name: 'Full Screen Camera',
    labelBn: 'ফুল স্ক্রিন ক্যামেরা',
    type: 'fullscreen-camera',
    backgroundUrl: STUDIO_IMAGES.newsroom,
    showCamera: true,
    showGraphics: false,
    cameraSourceId: 'cam-main',
    description: 'গ্রাফিক্স ছাড়া সম্পূর্ণ ক্যামেরা ভিউ',
    accentColor: '#19C37D',
    graphicsVisibility: { ...ALL_HIDDEN },
    layers: buildLayersForScene(['camera'], STUDIO_IMAGES.newsroom, 'cam-main'),
    presetId: 'sp-clean-camera',
  },
  {
    id: 'scene-fullscreen-img',
    name: 'Full Screen Image',
    labelBn: 'ফুল স্ক্রিন ছবি',
    type: 'fullscreen-image',
    backgroundUrl: STUDIO_IMAGES.breaking,
    showCamera: false,
    showGraphics: true,
    description: 'তথ্যচিত্র, ইনফোগ্রাফিক বা পূর্ণ স্ক্রিন ছবি প্রদর্শন',
    accentColor: '#D4AF37',
    graphicsVisibility: MEDIA_VIS,
    layers: buildLayersForScene(
      ['background', 'channelLogo', 'newsTicker'],
      STUDIO_IMAGES.breaking
    ),
    presetId: 'sp-fullscreen-media',
  },
  {
    id: 'scene-custom',
    name: 'Custom Scene',
    labelBn: 'কাস্টম সিন',
    type: 'custom',
    backgroundUrl: STUDIO_IMAGES.interview,
    showCamera: true,
    showGraphics: true,
    cameraSourceId: 'cam-main',
    description: 'প্রয়োজন অনুযায়ী কাস্টমাইজযোগ্য সম্প্রচার দৃশ্য',
    accentColor: '#AAB6C5',
    graphicsVisibility: STANDARD_VIS,
    layers: buildLayersForScene(
      ['background', 'camera', 'channelLogo', 'customText'],
      STUDIO_IMAGES.interview,
      'cam-main'
    ),
  },
];

export const DEFAULT_CAMERA_SOURCES: CameraSourceConfig[] = [
  {
    id: 'cam-main',
    name: 'Main Camera',
    labelBn: 'প্রধান ক্যামেরা',
    role: 'main',
    enabled: false,
    deviceId: '',
    audioDeviceId: '',
    facingMode: 'user',
    resolution: '1280x720',
    fps: 30,
    mirror: true,
    status: 'disconnected',
  },
  {
    id: 'cam-secondary',
    name: 'Secondary Camera',
    labelBn: 'দ্বিতীয় ক্যামেরা',
    role: 'secondary',
    enabled: false,
    deviceId: '',
    audioDeviceId: '',
    facingMode: 'environment',
    resolution: '1280x720',
    fps: 30,
    mirror: false,
    status: 'disconnected',
  },
  {
    id: 'cam-front',
    name: 'Front Camera',
    labelBn: 'ফ্রন্ট ক্যামেরা',
    role: 'front',
    enabled: false,
    deviceId: '',
    audioDeviceId: '',
    facingMode: 'user',
    resolution: '1280x720',
    fps: 30,
    mirror: true,
    status: 'disconnected',
  },
  {
    id: 'cam-back',
    name: 'Back Camera',
    labelBn: 'ব্যাক ক্যামেরা',
    role: 'back',
    enabled: false,
    deviceId: '',
    audioDeviceId: '',
    facingMode: 'environment',
    resolution: '1280x720',
    fps: 30,
    mirror: false,
    status: 'disconnected',
  },
  {
    id: 'cam-usb',
    name: 'External USB Camera',
    labelBn: 'এক্সটার্নাল USB ক্যামেরা',
    role: 'usb',
    enabled: false,
    deviceId: '',
    audioDeviceId: '',
    resolution: '1920x1080',
    fps: 30,
    mirror: false,
    status: 'disconnected',
  },
  {
    id: 'cam-remote',
    name: 'Remote Camera (WebRTC)',
    labelBn: 'রিমোট ক্যামেরা (WebRTC)',
    role: 'remote',
    enabled: false,
    deviceId: '',
    audioDeviceId: '',
    resolution: '1280x720',
    fps: 30,
    mirror: false,
    status: 'standby-remote',
    remoteUrl: '',
  },
];

export function normalizeSceneItem(scene: SceneItem): SceneItem {
  if (scene.layers && scene.layers.length > 0) {
    return {
      ...scene,
      cameraSourceId: scene.cameraSourceId || 'cam-main',
    };
  }
  const kinds: SceneLayerKind[] = ['background'];
  if (scene.showCamera) kinds.push('camera');
  if (scene.showGraphics) {
    kinds.push('channelLogo', 'lowerThird', 'newsTicker', 'date', 'time');
  }
  return {
    ...scene,
    cameraSourceId: scene.cameraSourceId || 'cam-main',
    layers: buildLayersForScene(kinds, scene.backgroundUrl, scene.cameraSourceId || 'cam-main'),
  };
}

const SCENES_CACHE_KEY = 'jagroto_scenes_v3';

export function saveScenesSync(scenes: SceneItem[]): void {
  try {
    localStorage.setItem(SCENES_CACHE_KEY, JSON.stringify(scenes));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadScenesSync(): SceneItem[] | null {
  try {
    const raw = localStorage.getItem(SCENES_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SceneItem[];
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed.map(normalizeSceneItem)
      : null;
  } catch {
    return null;
  }
}
