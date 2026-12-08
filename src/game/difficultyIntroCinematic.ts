// ============================================================================
// Swamp Ghost Per-Difficulty First-Entry Intro Video Persistence & Controller
// ============================================================================
// Completely independent from:
//  1) The main 45s first-launch app opening cinematic (`swamp_ghost_intro_cinematic_v1`)
//  2) Per-difficulty World Map level progress (`swamp_ghost_world_map_v1`)
//  3) Player gold wallet, XP, helpers, abilities, and profile saves.
//
// Guarantees:
//  - Each of the 5 difficulties (`very_easy`, `easy`, `normal`, `hard`, `master`)
//    has its own independent first-entry completion record.
//  - Completing one difficulty's video never marks any other difficulty completed.
//  - If the app closes or a playback error occurs before natural `ended`, the
//    difficulty remains `completed: false` and replays on the next Start attempt.
//  - Selecting a difficulty on the Title Screen never triggers playback; only
//    explicitly pressing Start after choosing a difficulty runs this check.

import { DIFFICULTY_ORDER, type DifficultyId, resolveDifficultyId } from './difficulty';
import type { IntroStorageLike } from './introCinematic';

export const DIFFICULTY_INTRO_STORAGE_KEY = 'swamp_ghost_difficulty_intro_v1';
export const DIFFICULTY_INTRO_ASSET_ID = 'swamp_ghost_difficulty_casting_v1';
export const DIFFICULTY_INTRO_RELATIVE_PATH = 'assets/aistudio/casting_8a25877d.mp4';
export const DIFFICULTY_INTRO_FALLBACK_RELATIVE_PATH = 'assets/intro/difficulty_intro.mp4';

/**
 * Resolves Vite's runtime `import.meta.env.BASE_URL` safely in both browser builds
 * and Node.js unit-test contexts (where `import.meta.env` may be undefined).
 */
export function getRuntimeBaseUrl(explicitBaseUrl?: string): string {
  if (typeof explicitBaseUrl === 'string' && explicitBaseUrl.trim().length > 0) {
    return explicitBaseUrl.trim();
  }
  try {
    const env = (import.meta as unknown as { env?: { BASE_URL?: string } }).env;
    if (env && typeof env.BASE_URL === 'string' && env.BASE_URL.trim().length > 0) {
      return env.BASE_URL.trim();
    }
  } catch {
    // Ignore in non-Vite runtimes
  }
  return '/';
}

/**
 * Builds a base-path-safe public asset URL that works consistently in:
 * - Google AI Studio Preview (root or sub-path proxied URLs)
 * - Vite production builds (`dist/` with custom or default `base`)
 * - Capacitor Android WebView (`https://localhost/...` or relative `./`)
 */
export function resolvePublicAssetUrl(
  assetRelativePath: string,
  baseUrl?: string
): string {
  const cleanAsset = assetRelativePath.replace(/^\/+/, '');
  const rawBase = getRuntimeBaseUrl(baseUrl);
  if (rawBase === './' || rawBase === '.') {
    return `./${cleanAsset}`;
  }
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return `${normalizedBase}${cleanAsset}`;
}

export const DIFFICULTY_INTRO_VIDEO_SRC = resolvePublicAssetUrl(DIFFICULTY_INTRO_RELATIVE_PATH);
export const DIFFICULTY_INTRO_FALLBACK_SRC = resolvePublicAssetUrl(
  DIFFICULTY_INTRO_FALLBACK_RELATIVE_PATH
);

export function getDifficultyIntroVideoSources(baseUrl?: string): readonly string[] {
  return [
    resolvePublicAssetUrl(DIFFICULTY_INTRO_RELATIVE_PATH, baseUrl),
    resolvePublicAssetUrl(DIFFICULTY_INTRO_FALLBACK_RELATIVE_PATH, baseUrl),
  ];
}

export const DIFFICULTY_INTRO_VIDEO_SOURCES: readonly string[] =
  getDifficultyIntroVideoSources();

export interface DifficultyIntroEntry {
  readonly completed: boolean;
  readonly startedCount: number;
  readonly completedAtMs: number | null;
  readonly lastStartedAtMs: number | null;
}

export interface DifficultyIntroStore {
  readonly version: 1;
  readonly assetId: string;
  readonly entries: Record<DifficultyId, DifficultyIntroEntry>;
}

export type DifficultyStartAction =
  | { readonly action: 'require_selection' }
  | { readonly action: 'play_intro'; readonly difficulty: DifficultyId }
  | { readonly action: 'open_map'; readonly difficulty: DifficultyId };

function getDefaultStorage(): IntroStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted WebViews
  }
  return null;
}

export function createInitialDifficultyIntroEntry(): DifficultyIntroEntry {
  return {
    completed: false,
    startedCount: 0,
    completedAtMs: null,
    lastStartedAtMs: null,
  };
}

export function createInitialDifficultyIntroStore(): DifficultyIntroStore {
  return {
    version: 1,
    assetId: DIFFICULTY_INTRO_ASSET_ID,
    entries: {
      very_easy: createInitialDifficultyIntroEntry(),
      easy: createInitialDifficultyIntroEntry(),
      normal: createInitialDifficultyIntroEntry(),
      hard: createInitialDifficultyIntroEntry(),
      master: createInitialDifficultyIntroEntry(),
    },
  };
}

function normalizeEntry(raw: unknown): DifficultyIntroEntry {
  if (!raw || typeof raw !== 'object') {
    return createInitialDifficultyIntroEntry();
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

  return {
    completed,
    startedCount,
    completedAtMs,
    lastStartedAtMs,
  };
}

export function normalizeDifficultyIntroStore(raw: unknown): DifficultyIntroStore {
  const base = createInitialDifficultyIntroStore();
  if (!raw || typeof raw !== 'object') return base;

  const obj = raw as Record<string, unknown>;
  const rawEntries =
    obj.entries && typeof obj.entries === 'object'
      ? (obj.entries as Record<string, unknown>)
      : {};

  const entries = {} as Record<DifficultyId, DifficultyIntroEntry>;
  for (const diffId of DIFFICULTY_ORDER) {
    entries[diffId] = normalizeEntry(rawEntries[diffId]);
  }

  return {
    version: 1,
    assetId:
      typeof obj.assetId === 'string' && obj.assetId.length > 0
        ? obj.assetId
        : DIFFICULTY_INTRO_ASSET_ID,
    entries,
  };
}

export function loadDifficultyIntroStore(
  storage: IntroStorageLike | null = getDefaultStorage()
): DifficultyIntroStore {
  if (!storage) return createInitialDifficultyIntroStore();
  try {
    const raw = storage.getItem(DIFFICULTY_INTRO_STORAGE_KEY);
    if (!raw) return createInitialDifficultyIntroStore();
    return normalizeDifficultyIntroStore(JSON.parse(raw));
  } catch {
    return createInitialDifficultyIntroStore();
  }
}

export function saveDifficultyIntroStore(
  store: DifficultyIntroStore,
  storage: IntroStorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(DIFFICULTY_INTRO_STORAGE_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

export function hasCompletedDifficultyIntro(
  difficulty: DifficultyId,
  storage: IntroStorageLike | null = getDefaultStorage()
): boolean {
  const safe = resolveDifficultyId(difficulty);
  const store = loadDifficultyIntroStore(storage);
  return store.entries[safe].completed === true;
}

export function shouldPlayDifficultyIntro(
  difficulty: DifficultyId,
  storage: IntroStorageLike | null = getDefaultStorage()
): boolean {
  return !hasCompletedDifficultyIntro(difficulty, storage);
}

/**
 * Logs that a difficulty's first-entry intro started playing while keeping
 * `completed: false`. If the app closes or fails mid-playback, the video will
 * play again the next time the player starts this difficulty.
 */
export function markDifficultyIntroStarted(
  difficulty: DifficultyId,
  storage: IntroStorageLike | null = getDefaultStorage(),
  nowMs: number = Date.now()
): DifficultyIntroStore {
  const safe = resolveDifficultyId(difficulty);
  const prev = loadDifficultyIntroStore(storage);
  const prevEntry = prev.entries[safe];
  const next: DifficultyIntroStore = {
    version: 1,
    assetId: DIFFICULTY_INTRO_ASSET_ID,
    entries: {
      ...prev.entries,
      [safe]: {
        ...prevEntry,
        completed: false,
        startedCount: prevEntry.startedCount + 1,
        lastStartedAtMs: nowMs,
      },
    },
  };
  saveDifficultyIntroStore(next, storage);
  return next;
}

/**
 * Permanently marks ONLY the specified difficulty's intro video as completed
 * strictly after natural video completion (`ended`). All other difficulties
 * remain completely unaffected.
 */
export function markDifficultyIntroCompleted(
  difficulty: DifficultyId,
  storage: IntroStorageLike | null = getDefaultStorage(),
  nowMs: number = Date.now()
): DifficultyIntroStore {
  const safe = resolveDifficultyId(difficulty);
  const prev = loadDifficultyIntroStore(storage);
  const prevEntry = prev.entries[safe];
  const next: DifficultyIntroStore = {
    version: 1,
    assetId: DIFFICULTY_INTRO_ASSET_ID,
    entries: {
      ...prev.entries,
      [safe]: {
        completed: true,
        startedCount: Math.max(1, prevEntry.startedCount),
        completedAtMs: nowMs,
        lastStartedAtMs: prevEntry.lastStartedAtMs ?? nowMs,
      },
    },
  };
  saveDifficultyIntroStore(next, storage);
  return next;
}

/**
 * Pure decision function invoked strictly when the player taps the Start button.
 */
export function resolveDifficultyStartAction(
  selectedDifficulty: DifficultyId | null,
  storage: IntroStorageLike | null = getDefaultStorage()
): DifficultyStartAction {
  if (!selectedDifficulty) {
    return { action: 'require_selection' };
  }
  const safe = resolveDifficultyId(selectedDifficulty);
  if (shouldPlayDifficultyIntro(safe, storage)) {
    return { action: 'play_intro', difficulty: safe };
  }
  return { action: 'open_map', difficulty: safe };
}
