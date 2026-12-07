// ============================================================================
// Swamp Ghost First-Launch Opening Cinematic Persistence & Controller
// ============================================================================
// Strictly isolated from gameplay saves (gold, EXP, levels, profile, helpers).
// Guarantees:
//  - Plays automatically ONLY on first launch (when `completed !== true`).
//  - If the app is closed or refreshed BEFORE the 45s video naturally finishes,
//    `completed` remains `false` so the next launch replays it from the start.
//  - Once natural playback completes (`onEnded`), `completed: true` is persisted
//    permanently and all subsequent launches/reloads open directly to Main Menu.

export const INTRO_CINEMATIC_STORAGE_KEY = 'swamp_ghost_intro_cinematic_v1';
export const INTRO_CINEMATIC_ASSET_ID = 'swamp_ghost_opening_45s_v1';
export const INTRO_CINEMATIC_PRIMARY_SRC = '/assets/intro/opening_cinematic.mp4';
export const INTRO_CINEMATIC_FALLBACK_SRC =
  '/assets/aistudio/lv_0_20261207115539_776ed333.mp4';
export const INTRO_CINEMATIC_DURATION_SEC = 45;

export interface IntroStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export interface IntroCinematicRecord {
  readonly version: 1;
  readonly completed: boolean;
  readonly startedCount: number;
  readonly completedAtMs: number | null;
  readonly lastStartedAtMs: number | null;
  readonly videoAssetId: string;
}

export interface ShouldPlayIntroOptions {
  /** Direct gameplay test query (?autostart=1) bypasses the opening cinematic */
  readonly autostart?: boolean;
  /** Optional debug/QA query (?replayIntro=1) to inspect first-launch flow cleanly */
  readonly forceReplay?: boolean;
}

function getDefaultStorage(): IntroStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted webviews
  }
  return null;
}

export function createInitialIntroCinematicRecord(): IntroCinematicRecord {
  return {
    version: 1,
    completed: false,
    startedCount: 0,
    completedAtMs: null,
    lastStartedAtMs: null,
    videoAssetId: INTRO_CINEMATIC_ASSET_ID,
  };
}

export function normalizeIntroCinematicRecord(raw: unknown): IntroCinematicRecord {
  if (!raw || typeof raw !== 'object') {
    return createInitialIntroCinematicRecord();
  }
  const obj = raw as Record<string, unknown>;
  const completed = obj.completed === true;
  const startedCount = Math.max(0, Math.floor(Number(obj.startedCount) || 0));
  const completedAtMs =
    completed && typeof obj.completedAtMs === 'number' && Number.isFinite(obj.completedAtMs)
      ? obj.completedAtMs
      : null;
  const lastStartedAtMs =
    typeof obj.lastStartedAtMs === 'number' && Number.isFinite(obj.lastStartedAtMs)
      ? obj.lastStartedAtMs
      : null;
  const videoAssetId =
    typeof obj.videoAssetId === 'string' && obj.videoAssetId.length > 0
      ? obj.videoAssetId
      : INTRO_CINEMATIC_ASSET_ID;

  return {
    version: 1,
    completed,
    startedCount,
    completedAtMs,
    lastStartedAtMs,
    videoAssetId,
  };
}

export function loadIntroCinematicRecord(
  storage: IntroStorageLike | null = getDefaultStorage()
): IntroCinematicRecord {
  if (!storage) return createInitialIntroCinematicRecord();
  try {
    const raw = storage.getItem(INTRO_CINEMATIC_STORAGE_KEY);
    if (!raw) return createInitialIntroCinematicRecord();
    return normalizeIntroCinematicRecord(JSON.parse(raw));
  } catch {
    return createInitialIntroCinematicRecord();
  }
}

export function saveIntroCinematicRecord(
  record: IntroCinematicRecord,
  storage: IntroStorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(INTRO_CINEMATIC_STORAGE_KEY, JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

/**
 * Determines synchronously on app boot whether the first-launch opening
 * cinematic must play before mounting the Main Menu / game canvas.
 */
export function shouldPlayOpeningCinematic(
  storage: IntroStorageLike | null = getDefaultStorage(),
  options: ShouldPlayIntroOptions = {}
): boolean {
  if (options.autostart) return false;
  if (options.forceReplay) return true;
  const record = loadIntroCinematicRecord(storage);
  return !record.completed;
}

/**
 * Records that opening cinematic playback started, while explicitly keeping
 * `completed: false` so an interrupted launch replays from the beginning next time.
 */
export function markIntroCinematicStarted(
  storage: IntroStorageLike | null = getDefaultStorage(),
  nowMs: number = Date.now()
): IntroCinematicRecord {
  const prev = loadIntroCinematicRecord(storage);
  const next: IntroCinematicRecord = {
    ...prev,
    version: 1,
    completed: false,
    startedCount: prev.startedCount + 1,
    lastStartedAtMs: nowMs,
    videoAssetId: INTRO_CINEMATIC_ASSET_ID,
  };
  saveIntroCinematicRecord(next, storage);
  return next;
}

/**
 * Persists permanent completion strictly after the opening cinematic finishes
 * its natural full playback (`ended` event).
 */
export function markIntroCinematicCompleted(
  storage: IntroStorageLike | null = getDefaultStorage(),
  nowMs: number = Date.now()
): IntroCinematicRecord {
  const prev = loadIntroCinematicRecord(storage);
  const next: IntroCinematicRecord = {
    ...prev,
    version: 1,
    completed: true,
    startedCount: Math.max(1, prev.startedCount),
    completedAtMs: nowMs,
    videoAssetId: INTRO_CINEMATIC_ASSET_ID,
  };
  saveIntroCinematicRecord(next, storage);
  return next;
}

/**
 * Computes effective volume (0..1) for the opening cinematic synchronized
 * with the player's existing audio settings (`muted` + `musicVolume`/`sfxVolume`).
 */
export function computeIntroVideoVolume(
  muted: boolean,
  musicVolumePercent: number,
  sfxVolumePercent: number
): number {
  if (muted) return 0;
  const peak = Math.max(
    0,
    Math.min(100, Math.max(Number(musicVolumePercent) || 0, Number(sfxVolumePercent) || 0))
  );
  return Number((peak / 100).toFixed(2));
}
