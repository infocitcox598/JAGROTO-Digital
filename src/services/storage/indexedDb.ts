import type {
  GraphicsConfig,
  GraphicsPreset,
  LowerThirdPreset,
  MediaAsset,
  RecordingRecord,
  SceneItem,
} from '../../types/studio';

const DB_NAME = 'jagroto_digital_studio_db';
const DB_VERSION = 1;

const STORES = {
  media: 'media_assets',
  recordings: 'recordings',
  kv: 'studio_state',
} as const;

let dbPromise: Promise<IDBDatabase> | null = null;

function openStudioDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is not supported in this browser.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.media)) {
        db.createObjectStore(STORES.media, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.recordings)) {
        db.createObjectStore(STORES.recordings, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.kv)) {
        db.createObjectStore(STORES.kv, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Failed to open IndexedDB.'));
    };
  });

  return dbPromise;
}

export async function saveMediaAsset(asset: MediaAsset): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.media, 'readwrite');
    const storable = { ...asset, url: undefined };
    tx.objectStore(STORES.media).put(storable);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to store media asset.'));
  });
}

export async function loadMediaAssets(): Promise<MediaAsset[]> {
  try {
    const db = await openStudioDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORES.media, 'readonly');
      const req = tx.objectStore(STORES.media).getAll();
      req.onsuccess = () => {
        const items = (req.result as MediaAsset[]) || [];
        const hydrated = items.map((item) => ({
          ...item,
          url: item.blob ? URL.createObjectURL(item.blob) : item.url,
        }));
        resolve(hydrated.sort((a, b) => b.createdAt - a.createdAt));
      };
      req.onerror = () => reject(req.error || new Error('Failed to read media assets.'));
    });
  } catch {
    return [];
  }
}

export async function deleteMediaAsset(id: string): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.media, 'readwrite');
    tx.objectStore(STORES.media).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to delete media asset.'));
  });
}

export async function saveRecording(record: RecordingRecord): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.recordings, 'readwrite');
    tx.objectStore(STORES.recordings).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save recording.'));
  });
}

export async function loadRecordings(): Promise<RecordingRecord[]> {
  try {
    const db = await openStudioDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORES.recordings, 'readonly');
      const req = tx.objectStore(STORES.recordings).getAll();
      req.onsuccess = () => {
        const items = (req.result as RecordingRecord[]) || [];
        resolve(items.sort((a, b) => b.createdAt - a.createdAt));
      };
      req.onerror = () => reject(req.error || new Error('Failed to load recordings.'));
    });
  } catch {
    return [];
  }
}

export async function deleteRecording(id: string): Promise<void> {
  const db = await openStudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.recordings, 'readwrite');
    tx.objectStore(STORES.recordings).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to delete recording.'));
  });
}

export async function saveStudioKV<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openStudioDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORES.kv, 'readwrite');
      tx.objectStore(STORES.kv).put({ key, value });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Gracefully skip if storage is unavailable
  }
}

export async function loadStudioKV<T>(key: string): Promise<T | null> {
  try {
    const db = await openStudioDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORES.kv, 'readonly');
      const req = tx.objectStore(STORES.kv).get(key);
      req.onsuccess = () => resolve(req.result ? (req.result.value as T) : null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveScenes(scenes: SceneItem[]): Promise<void> {
  return saveStudioKV('scenes', scenes);
}

export async function loadScenes(): Promise<SceneItem[] | null> {
  return loadStudioKV<SceneItem[]>('scenes');
}

const GRAPHICS_CACHE_KEY = 'jagroto_graphics_config_v2';

export async function saveGraphics(config: GraphicsConfig): Promise<void> {
  try {
    localStorage.setItem(GRAPHICS_CACHE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
  return saveStudioKV('graphics', config);
}

export function loadGraphicsSync(): GraphicsConfig | null {
  try {
    const raw = localStorage.getItem(GRAPHICS_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as GraphicsConfig;
  } catch {
    return null;
  }
}

export async function loadGraphics(): Promise<GraphicsConfig | null> {
  return loadStudioKV<GraphicsConfig>('graphics');
}

export async function saveCustomGraphicsPresets(presets: GraphicsPreset[]): Promise<void> {
  return saveStudioKV('custom_graphics_presets', presets);
}

export async function loadCustomGraphicsPresets(): Promise<GraphicsPreset[] | null> {
  return loadStudioKV<GraphicsPreset[]>('custom_graphics_presets');
}

export async function saveLowerThirdPresets(presets: LowerThirdPreset[]): Promise<void> {
  return saveStudioKV('custom_lower_third_presets', presets);
}

export async function loadLowerThirdPresets(): Promise<LowerThirdPreset[] | null> {
  return loadStudioKV<LowerThirdPreset[]>('custom_lower_third_presets');
}
