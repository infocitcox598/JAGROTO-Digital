import type { StudioPreferences } from '../../types/studio';

const PREFS_KEY = 'jagroto_digital_prefs_v1';

export const DEFAULT_PREFERENCES: StudioPreferences = {
  operatorName: 'মোজাম্মেল হক',
  operatorRole: 'ব্রডকাস্ট প্রডিউসার',
  stationName: 'JAGROTO Digital',
  language: 'bn',
  autoSwitchTransition: 'fade',
  confirmBeforeStop: true,
  saveRecordingsLocally: true,
};

/**
 * Stores non-sensitive user preferences ONLY.
 * Stream keys and private relay tokens are NEVER written to localStorage.
 */
export function loadPreferences(): StudioPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<StudioPreferences>;
    return { ...DEFAULT_PREFERENCES, ...parsed };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: StudioPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}
