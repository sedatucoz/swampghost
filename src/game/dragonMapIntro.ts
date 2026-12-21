import { DIFFICULTY_ORDER, resolveDifficultyId, type DifficultyId } from './difficulty';

export const DRAGON_MAP_INTRO_STORAGE_KEY = 'swamp_ghost_dragon_map_intro_v1';
export const DRAGON_MAP_INTRO_MIN_LEVEL = 11;

export interface DragonMapIntroStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export interface DragonMapIntroState {
  readonly version: 1;
  /** Map zone IDs where the Dragon intro modal was already shown, tracked per difficulty */
  readonly shownZonesByDifficulty: Readonly<Record<DifficultyId, readonly string[]>>;
}

function getDefaultStorage(): DragonMapIntroStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted storage environments
  }
  return null;
}

export function createInitialDragonMapIntroState(): DragonMapIntroState {
  const shown = {} as Record<DifficultyId, readonly string[]>;
  for (const diff of DIFFICULTY_ORDER) {
    shown[diff] = [];
  }
  return {
    version: 1,
    shownZonesByDifficulty: shown,
  };
}

export function normalizeDragonMapIntroState(raw: unknown): DragonMapIntroState {
  const base = createInitialDragonMapIntroState();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  const rawMap =
    obj.shownZonesByDifficulty && typeof obj.shownZonesByDifficulty === 'object'
      ? (obj.shownZonesByDifficulty as Record<string, unknown>)
      : {};

  const shown = {} as Record<DifficultyId, readonly string[]>;
  for (const diff of DIFFICULTY_ORDER) {
    const arr = rawMap[diff];
    if (Array.isArray(arr)) {
      const unique: string[] = [];
      for (const item of arr) {
        if (
          typeof item === 'string' &&
          item.trim().length > 0 &&
          item.length <= 64 &&
          !unique.includes(item)
        ) {
          unique.push(item);
        }
      }
      shown[diff] = unique;
    } else {
      shown[diff] = [];
    }
  }

  return {
    version: 1,
    shownZonesByDifficulty: shown,
  };
}

export function loadDragonMapIntroState(
  storage?: DragonMapIntroStorageLike | null
): DragonMapIntroState {
  const store = storage ?? getDefaultStorage();
  if (!store) return createInitialDragonMapIntroState();
  try {
    const raw = store.getItem(DRAGON_MAP_INTRO_STORAGE_KEY);
    if (!raw) return createInitialDragonMapIntroState();
    return normalizeDragonMapIntroState(JSON.parse(raw));
  } catch {
    return createInitialDragonMapIntroState();
  }
}

export function saveDragonMapIntroState(
  state: DragonMapIntroState,
  storage?: DragonMapIntroStorageLike | null
): void {
  const store = storage ?? getDefaultStorage();
  if (!store) return;
  try {
    store.setItem(DRAGON_MAP_INTRO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

/**
 * Returns true if the given map zone represents Level 11+ content (Map 2 and any future
 * Map 3/4/5+ zones) and the player has reached at least Level 11 on this difficulty.
 */
export function isDragonMapIntroEligibleZone(
  zoneId: string,
  highestUnlockedLevel: number
): boolean {
  if (!zoneId || zoneId === 'map1_swamp') return false;
  return Number.isFinite(highestUnlockedLevel) && highestUnlockedLevel >= DRAGON_MAP_INTRO_MIN_LEVEL;
}

export interface ShouldShowDragonMapIntroParams {
  readonly state: DragonMapIntroState;
  readonly difficulty: DifficultyId;
  readonly zoneId: string;
  readonly highestUnlockedLevel: number;
  readonly isDragonOwned: boolean;
  readonly isAdminPreview?: boolean;
  readonly map1CeremonyOpen?: boolean;
  readonly phoenixOfferOpen?: boolean;
}

/**
 * Determines whether the Ejderha Hayaleti map introduction notification should auto-open:
 * - Never shown before Level 11 or on Map 1 (map1_swamp)
 * - Shown on first entry into Map 2 (Level 11+) and on first entry into every subsequent new map zone
 * - Never repeated for the same map zone on the same difficulty
 * - Never shown if the player already owns the Dragon Ghost on that difficulty
 * - Never overlaps Map 1 ceremony, Phoenix intro modal, or Admin preview mode
 */
export function shouldShowDragonMapIntro(params: ShouldShowDragonMapIntroParams): boolean {
  if (params.isAdminPreview) return false;
  if (params.map1CeremonyOpen) return false;
  if (params.phoenixOfferOpen) return false;
  if (params.isDragonOwned) return false;
  if (!isDragonMapIntroEligibleZone(params.zoneId, params.highestUnlockedLevel)) {
    return false;
  }
  const diff = resolveDifficultyId(params.difficulty);
  const shownZones = params.state.shownZonesByDifficulty[diff] ?? [];
  return !shownZones.includes(params.zoneId);
}

export function markDragonMapIntroShown(
  state: DragonMapIntroState,
  difficulty: DifficultyId,
  zoneId: string,
  options?: { readonly persist?: boolean; readonly storage?: DragonMapIntroStorageLike | null }
): DragonMapIntroState {
  if (!zoneId) return state;
  const diff = resolveDifficultyId(difficulty);
  const existing = state.shownZonesByDifficulty[diff] ?? [];
  if (existing.includes(zoneId)) {
    return state;
  }
  const next: DragonMapIntroState = {
    version: 1,
    shownZonesByDifficulty: {
      ...state.shownZonesByDifficulty,
      [diff]: [...existing, zoneId],
    },
  };
  if (options?.persist) {
    saveDragonMapIntroState(next, options.storage);
  }
  return next;
}
