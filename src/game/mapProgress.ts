import { createDefaultDefeatedBossState } from './characters';
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_ORDER,
  getMaxEscapedGhosts,
  resolveDifficultyId,
  type DifficultyId,
} from './difficulty';
import { MAX_GAME_LEVEL, MAX_PLAYABLE_RELEASE_LEVEL } from './levels';
import type { DefeatedBossState } from './types';

export type MapZoneId = 'map1_swamp' | 'map2_village';

export type MapNodeStatus = 'completed' | 'active' | 'locked';

export interface MapLevelNode {
  level: number;
  /** Horizontal anchor percentage (0..100) aligned to the illustrated winding path */
  xPct: number;
  /** Vertical anchor percentage (0..100) aligned to the illustrated winding path */
  yPct: number;
  isBoss?: boolean;
  bossLabel?: string;
}

export interface MapZoneDefinition {
  id: MapZoneId;
  index: 1 | 2;
  title: string;
  shortTitle: string;
  subtitle: string;
  levelStart: number;
  levelEnd: number;
  bossLevel: number;
  bossName: string;
  accentColor: string;
  nodes: readonly MapLevelNode[];
}

export interface LevelCompletionRecord {
  completed: boolean;
  stars: 0 | 1 | 2 | 3;
  bestScore: number;
}

export interface WorldMapProgress {
  version: 1;
  /** Highest level unlocked for regular Level 1-20 progression (clamped 1..20) */
  highestUnlockedLevel: number;
  /** Total EXP accumulated strictly within this difficulty profile */
  totalXp: number;
  /** Per-level completion & best star records */
  completedLevels: Record<number, LevelCompletionRecord>;
  /** True once Level 10 Rare Ghost Boss is defeated */
  map1Completed: boolean;
  /** True once Map 2 (Gizemli Köy, Level 11-20) is unlocked */
  map2Unlocked: boolean;
  /** True once Level 20 Dev Ghost Boss is defeated */
  map2Completed: boolean;
  /** Idempotent guard ensuring Boss map-completion rewards/ceremonies trigger strictly once */
  claimedBossMapRewards: Record<number, boolean>;
}

export interface RecordLevelCompletionOptions {
  /** Total ghosts/Boss attacks escaped during this completed level (for 3-star formula) */
  escapedCount?: number;
  /** Difficulty of this completed level (used with escapedCount for star thresholds) */
  difficulty?: DifficultyId;
  /** Real EXP earned in this completed level (saved independently per difficulty) */
  earnedXp?: number;
}

export interface LevelCompletionResult {
  next: WorldMapProgress;
  starsEarned: 1 | 2 | 3;
  newlyCompletedMap1: boolean;
  newlyUnlockedMap2: boolean;
  newlyCompletedMap2: boolean;
  bossMapRewardFirstTime: boolean;
}

export interface MapStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export const MAP_PROGRESS_STORAGE_KEY = 'swamp_ghost_map_progress_v1';

/**
 * Strictly Level 1-20 map definitions for the First Release.
 * Extensible array structure ready for future Maps 3, 4, and 5 (Levels 21-50)
 * without touching or disabling any existing Level 21-50 game engine code.
 */
export const MAP_ZONES: readonly MapZoneDefinition[] = [
  {
    id: 'map1_swamp',
    index: 1,
    title: 'Harita 1 · Bataklık',
    shortTitle: 'Bataklık',
    subtitle: 'Seviye 1 – 10',
    levelStart: 1,
    levelEnd: 10,
    bossLevel: 10,
    bossName: 'Nadir Hayalet Boss',
    accentColor: '#34D399',
    nodes: [
      { level: 1, xPct: 38, yPct: 90.5 },
      { level: 2, xPct: 32, yPct: 81.5 },
      { level: 3, xPct: 26, yPct: 72.5 },
      { level: 4, xPct: 45, yPct: 63.8 },
      { level: 5, xPct: 57, yPct: 55.2 },
      { level: 6, xPct: 65, yPct: 46.2 },
      { level: 7, xPct: 70, yPct: 36.8 },
      { level: 8, xPct: 56, yPct: 28.8 },
      { level: 9, xPct: 47, yPct: 20.4 },
      { level: 10, xPct: 52, yPct: 9.2, isBoss: true, bossLabel: 'BOSS' },
    ],
  },
  {
    id: 'map2_village',
    index: 2,
    title: 'Harita 2 · Gizemli Köy',
    shortTitle: 'Gizemli Köy',
    subtitle: 'Seviye 11 – 20',
    levelStart: 11,
    levelEnd: 20,
    bossLevel: 20,
    bossName: 'Dev Hayalet Boss',
    accentColor: '#38BDF8',
    nodes: [
      { level: 11, xPct: 45, yPct: 92.5 },
      { level: 12, xPct: 62, yPct: 84.0 },
      { level: 13, xPct: 67.5, yPct: 74.5 },
      { level: 14, xPct: 46, yPct: 66.5 },
      { level: 15, xPct: 31.5, yPct: 58.2 },
      { level: 16, xPct: 62, yPct: 51.8 },
      { level: 17, xPct: 64, yPct: 40.5 },
      { level: 18, xPct: 41, yPct: 33.8 },
      { level: 19, xPct: 62, yPct: 26.8 },
      { level: 20, xPct: 50, yPct: 16.5, isBoss: true, bossLabel: 'BOSS' },
    ],
  },
];

export function createInitialMapProgress(): WorldMapProgress {
  return {
    version: 1,
    highestUnlockedLevel: 1,
    totalXp: 0,
    completedLevels: {},
    map1Completed: false,
    map2Unlocked: false,
    map2Completed: false,
    claimedBossMapRewards: {},
  };
}

export function createAdminPreviewMapProgress(
  baseProgress?: WorldMapProgress | null
): WorldMapProgress {
  const completedLevels: Record<number, LevelCompletionRecord> = {};
  if (baseProgress) {
    for (let lvl = 1; lvl <= MAX_PLAYABLE_RELEASE_LEVEL; lvl++) {
      const rec = baseProgress.completedLevels[lvl];
      if (rec?.completed) {
        completedLevels[lvl] = {
          completed: true,
          stars: Math.max(1, Math.min(3, Math.floor(rec.stars || 1))) as 1 | 2 | 3,
          bestScore: Math.max(0, Math.round(rec.bestScore || 0)),
        };
      }
    }
  }
  return {
    version: 1,
    highestUnlockedLevel: MAX_PLAYABLE_RELEASE_LEVEL,
    totalXp: baseProgress?.totalXp ?? 0,
    completedLevels,
    map1Completed: Boolean(baseProgress?.map1Completed || completedLevels[10]?.completed),
    map2Unlocked: true,
    map2Completed: Boolean(baseProgress?.map2Completed || completedLevels[20]?.completed),
    claimedBossMapRewards: { ...(baseProgress?.claimedBossMapRewards ?? {}) },
  };
}

export function getMapZoneById(id: MapZoneId): MapZoneDefinition {
  return MAP_ZONES.find((z) => z.id === id) ?? MAP_ZONES[0];
}

export function getMapZoneForLevel(level: number): MapZoneDefinition {
  const clamped = Math.max(1, Math.min(MAX_PLAYABLE_RELEASE_LEVEL, Math.floor(level)));
  return clamped <= 10 ? MAP_ZONES[0] : MAP_ZONES[1];
}

/**
 * Automatically resolves which map MUST be shown to the player based on progression:
 * - Level 1–10 progression (before Level 10 Boss defeat) -> Map 1: Bataklık
 * - Level 11–20 progression (after Level 10 Boss defeat) -> Map 2: Gizemli Köy
 */
export function getAutomaticMapZone(progress: WorldMapProgress): MapZoneId {
  return progress.map2Unlocked ? 'map2_village' : 'map1_swamp';
}

export type PostLevelContinueAction =
  | {
      action: 'start_next_level';
      nextLevel: number;
      zoneId: MapZoneId;
    }
  | {
      action: 'open_map';
      zoneId: MapZoneId;
      firstReleaseComplete: boolean;
    };

/**
 * Pure transition rule for the "DEVAM" button on LevelCompleteModal:
 * - Regular Levels 1–19 (including Level 10 Boss -> Level 11): automatically advances to & starts `level + 1`.
 * - Level 20 Boss (First Release Finale): NEVER advances to Level 21 for regular players; returns to Map 2.
 * - Admin Test Mode: allowed to advance up to MAX_GAME_LEVEL (50).
 */
export function resolvePostLevelContinueAction(
  completedLevel: number,
  isAdminTest = false
): PostLevelContinueAction {
  const safeLevel = Math.max(
    1,
    Math.floor(Number.isFinite(completedLevel) ? completedLevel : 1)
  );
  if (isAdminTest) {
    if (safeLevel < MAX_GAME_LEVEL) {
      const nextLevel = safeLevel + 1;
      return {
        action: 'start_next_level',
        nextLevel,
        zoneId: nextLevel <= 10 ? 'map1_swamp' : 'map2_village',
      };
    }
    return {
      action: 'open_map',
      zoneId: 'map2_village',
      firstReleaseComplete: true,
    };
  }

  if (safeLevel < MAX_PLAYABLE_RELEASE_LEVEL) {
    const nextLevel = safeLevel + 1;
    return {
      action: 'start_next_level',
      nextLevel,
      zoneId: nextLevel <= 10 ? 'map1_swamp' : 'map2_village',
    };
  }

  return {
    action: 'open_map',
    zoneId: 'map2_village',
    firstReleaseComplete: true,
  };
}

/**
 * Returns the exact integer escape-count ceilings for 3 stars (<= 10%) and 2 stars (<= 30%)
 * for any of the 5 difficulties (50 / 40 / 30 / 20 / 10):
 * - Bebek (50):    3★ 0–5,  2★ 6–15, 1★ 16+
 * - Çocuk (40):    3★ 0–4,  2★ 5–12, 1★ 13+
 * - Ergen (30):    3★ 0–3,  2★ 4–9,  1★ 10+
 * - Yetişkin (20): 3★ 0–2,  2★ 3–6,  1★ 7+
 * - Usta (10):     3★ 0–1,  2★ 2–3,  1★ 4+
 */
export function getStarEscapeThresholds(difficulty: DifficultyId): {
  escapeLimit: number;
  threeStarMaxEscapes: number;
  twoStarMaxEscapes: number;
} {
  const escapeLimit = getMaxEscapedGhosts(resolveDifficultyId(difficulty));
  return {
    escapeLimit,
    threeStarMaxEscapes: Math.floor(escapeLimit * 0.1 + 1e-9),
    twoStarMaxEscapes: Math.floor(escapeLimit * 0.3 + 1e-9),
  };
}

/**
 * Authoritative 3-star calculation for a successfully completed level across all 5 difficulties.
 * Uses integer percentage ceilings that never exceed 10% (3★) and 30% (2★) of the difficulty's
 * escape limit; any completed run above 30% earns 1★. Game Over never awards stars.
 */
export function calculateLevelStarsFromEscapes(
  escapedCount: number,
  difficulty: DifficultyId
): 1 | 2 | 3 {
  const safeEscapes = Math.max(0, Math.floor(Number.isFinite(escapedCount) ? escapedCount : 0));
  const { threeStarMaxEscapes, twoStarMaxEscapes } = getStarEscapeThresholds(difficulty);
  if (safeEscapes <= threeStarMaxEscapes) return 3;
  if (safeEscapes <= twoStarMaxEscapes) return 2;
  return 1;
}

/**
 * Legacy helper retained for backward compatibility.
 */
export function calculateLevelStars(livesRemaining: number): 1 | 2 | 3 {
  const safeLives = Math.floor(Number.isFinite(livesRemaining) ? livesRemaining : 1);
  if (safeLives >= 3) return 3;
  if (safeLives === 2) return 2;
  return 1;
}

export function isMapZoneUnlocked(
  progress: WorldMapProgress,
  zoneId: MapZoneId,
  isAdminPreview = false
): boolean {
  if (isAdminPreview) return true;
  if (zoneId === 'map1_swamp') return true;
  return Boolean(progress.map2Unlocked || progress.highestUnlockedLevel >= 11);
}

/**
 * Authoritative gate deciding whether a player may start a given level.
 * - Regular players: strictly Level 1..20, and never above highestUnlockedLevel.
 *   Level 11..20 also requires map2Unlocked (Level 10 Boss defeated).
 * - Admin Test Mode: any level 1..MAX_GAME_LEVEL (50).
 */
export function canStartLevel(
  progress: WorldMapProgress,
  level: number,
  isAdminTest = false
): boolean {
  if (!Number.isFinite(level)) return false;
  const lvl = Math.floor(level);
  if (isAdminTest) {
    return lvl >= 1 && lvl <= MAX_GAME_LEVEL;
  }
  if (lvl < 1 || lvl > MAX_PLAYABLE_RELEASE_LEVEL) return false;
  if (lvl >= 11 && !progress.map2Unlocked) return false;
  return lvl <= progress.highestUnlockedLevel;
}

export function getLevelNodeStatus(
  progress: WorldMapProgress,
  level: number,
  isAdminPreview = false
): MapNodeStatus {
  const rec = progress.completedLevels[level];
  if (rec?.completed) {
    return 'completed';
  }
  if (isAdminPreview) {
    return level === progress.highestUnlockedLevel ? 'active' : 'completed';
  }
  if (!canStartLevel(progress, level, false)) {
    return 'locked';
  }
  if (level === progress.highestUnlockedLevel) {
    return 'active';
  }
  return 'active';
}

export function getActiveLevelForZone(
  progress: WorldMapProgress,
  zoneId: MapZoneId,
  isAdminPreview = false
): number {
  const zone = getMapZoneById(zoneId);
  if (isAdminPreview) {
    return zone.levelStart;
  }
  if (!isMapZoneUnlocked(progress, zoneId, false)) {
    return zone.levelStart;
  }
  if (
    progress.highestUnlockedLevel >= zone.levelStart &&
    progress.highestUnlockedLevel <= zone.levelEnd
  ) {
    return progress.highestUnlockedLevel;
  }
  return zone.levelEnd;
}

/**
 * Pure, strictly idempotent transition when a regular player completes `level` (1..20).
 * - Preserves highest stars & best score for replays.
 * - Defeating Level 10 Boss marks Map 1 completed, unlocks Map 2 & Level 11, and flags
 *   `bossMapRewardFirstTime = true` strictly once.
 * - Defeating Level 20 Boss marks Map 2 completed and flags `bossMapRewardFirstTime = true`
 *   strictly once without unlocking Level 21 in regular play.
 */
export function recordLevelCompletion(
  progress: WorldMapProgress,
  level: number,
  score: number,
  livesRemaining: number,
  options?: RecordLevelCompletionOptions
): LevelCompletionResult {
  const safeLevel = Math.max(1, Math.min(MAX_PLAYABLE_RELEASE_LEVEL, Math.floor(level)));
  const starsEarned =
    options?.escapedCount !== undefined && options?.difficulty !== undefined
      ? calculateLevelStarsFromEscapes(options.escapedCount, options.difficulty)
      : calculateLevelStars(livesRemaining);
  const safeScore = Math.max(0, Math.round(Number.isFinite(score) ? score : 0));
  const safeEarnedXp = Math.max(
    0,
    Math.round(Number.isFinite(options?.earnedXp) ? Number(options?.earnedXp) : 0)
  );

  const prevRec = progress.completedLevels[safeLevel];
  const mergedStars = Math.max(prevRec?.stars ?? 0, starsEarned) as 1 | 2 | 3;
  const mergedBest = Math.max(prevRec?.bestScore ?? 0, safeScore);

  const nextCompletedLevels: Record<number, LevelCompletionRecord> = {
    ...progress.completedLevels,
    [safeLevel]: {
      completed: true,
      stars: mergedStars,
      bestScore: mergedBest,
    },
  };

  const nextHighest = Math.min(
    MAX_PLAYABLE_RELEASE_LEVEL,
    Math.max(progress.highestUnlockedLevel, safeLevel + 1)
  );

  const isMap1Boss = safeLevel === 10;
  const isMap2Boss = safeLevel === 20;

  const newlyCompletedMap1 = isMap1Boss && !progress.map1Completed;
  const newlyUnlockedMap2 = isMap1Boss && !progress.map2Unlocked;
  const newlyCompletedMap2 = isMap2Boss && !progress.map2Completed;

  const bossMapRewardFirstTime =
    (isMap1Boss || isMap2Boss) && !progress.claimedBossMapRewards[safeLevel];

  const nextClaimedBossRewards: Record<number, boolean> = {
    ...progress.claimedBossMapRewards,
  };
  if (isMap1Boss || isMap2Boss) {
    nextClaimedBossRewards[safeLevel] = true;
  }

  const next: WorldMapProgress = {
    version: 1,
    highestUnlockedLevel: nextHighest,
    totalXp: Math.max(0, Math.round((progress.totalXp || 0) + safeEarnedXp)),
    completedLevels: nextCompletedLevels,
    map1Completed: progress.map1Completed || isMap1Boss,
    map2Unlocked: progress.map2Unlocked || isMap1Boss,
    map2Completed: progress.map2Completed || isMap2Boss,
    claimedBossMapRewards: nextClaimedBossRewards,
  };

  return {
    next,
    starsEarned,
    newlyCompletedMap1,
    newlyUnlockedMap2,
    newlyCompletedMap2,
    bossMapRewardFirstTime,
  };
}

export function getZoneStarStats(
  progress: WorldMapProgress,
  zoneId: MapZoneId
): { earned: number; max: number; completedCount: number; totalCount: number } {
  const zone = getMapZoneById(zoneId);
  let earned = 0;
  let completedCount = 0;
  const totalCount = zone.levelEnd - zone.levelStart + 1;
  for (let lvl = zone.levelStart; lvl <= zone.levelEnd; lvl++) {
    const rec = progress.completedLevels[lvl];
    if (rec?.completed) {
      completedCount += 1;
      earned += Math.max(0, Math.min(3, rec.stars));
    }
  }
  return { earned, max: totalCount * 3, completedCount, totalCount };
}

export function getTotalReleaseStars(progress: WorldMapProgress): {
  earned: number;
  max: number;
} {
  const m1 = getZoneStarStats(progress, 'map1_swamp');
  const m2 = getZoneStarStats(progress, 'map2_village');
  return {
    earned: m1.earned + m2.earned,
    max: m1.max + m2.max,
  };
}

export function normalizeMapProgress(raw: unknown): WorldMapProgress {
  const fallback = createInitialMapProgress();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<WorldMapProgress>;

  const completedLevels: Record<number, LevelCompletionRecord> = {};
  let highestFromCompleted = 1;

  if (obj.completedLevels && typeof obj.completedLevels === 'object') {
    for (let lvl = 1; lvl <= MAX_PLAYABLE_RELEASE_LEVEL; lvl++) {
      const rec = obj.completedLevels[lvl];
      if (rec && typeof rec === 'object' && rec.completed) {
        const stars = Math.max(1, Math.min(3, Math.floor(Number(rec.stars) || 1))) as 1 | 2 | 3;
        const bestScore = Math.max(0, Math.round(Number(rec.bestScore) || 0));
        completedLevels[lvl] = { completed: true, stars, bestScore };
        highestFromCompleted = Math.min(
          MAX_PLAYABLE_RELEASE_LEVEL,
          Math.max(highestFromCompleted, lvl + 1)
        );
      }
    }
  }

  let hasCompletedMap2Level = false;
  for (let lvl = 11; lvl <= MAX_PLAYABLE_RELEASE_LEVEL; lvl++) {
    if (completedLevels[lvl]?.completed) {
      hasCompletedMap2Level = true;
      break;
    }
  }

  const map1Completed = Boolean(obj.map1Completed || completedLevels[10]?.completed);
  const map2Unlocked = Boolean(obj.map2Unlocked || map1Completed || hasCompletedMap2Level);
  const map2Completed = Boolean(obj.map2Completed || completedLevels[20]?.completed);

  const rawHighest = Number.isFinite(Number(obj.highestUnlockedLevel))
    ? Math.floor(Number(obj.highestUnlockedLevel))
    : 1;
  let highestUnlockedLevel = Math.max(1, highestFromCompleted, rawHighest);
  if (!map2Unlocked) {
    highestUnlockedLevel = Math.min(10, highestUnlockedLevel);
  } else {
    highestUnlockedLevel = Math.min(MAX_PLAYABLE_RELEASE_LEVEL, highestUnlockedLevel);
  }

  const claimedBossMapRewards: Record<number, boolean> = {};
  if (obj.claimedBossMapRewards && typeof obj.claimedBossMapRewards === 'object') {
    for (const bossLvl of [10, 20, 30, 40, 50] as const) {
      if (obj.claimedBossMapRewards[bossLvl]) {
        claimedBossMapRewards[bossLvl] = true;
      }
    }
  }
  if (map1Completed) claimedBossMapRewards[10] = true;
  if (map2Completed) claimedBossMapRewards[20] = true;

  const totalXp = Math.max(0, Math.round(Number(obj.totalXp) || 0));

  return {
    version: 1,
    highestUnlockedLevel,
    totalXp,
    completedLevels,
    map1Completed,
    map2Unlocked,
    map2Completed,
    claimedBossMapRewards,
  };
}

export function loadMapProgress(storage?: MapStorageLike | null): WorldMapProgress {
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return createInitialMapProgress();
  try {
    const raw = store.getItem(MAP_PROGRESS_STORAGE_KEY);
    if (!raw) return createInitialMapProgress();
    return normalizeMapProgress(JSON.parse(raw));
  } catch {
    return createInitialMapProgress();
  }
}

export function saveMapProgress(
  progress: WorldMapProgress,
  storage?: MapStorageLike | null
): boolean {
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return false;
  try {
    store.setItem(MAP_PROGRESS_STORAGE_KEY, JSON.stringify(normalizeMapProgress(progress)));
    return true;
  } catch {
    return false;
  }
}

// ============================================================================
// Independent 5-Difficulty Progression & Boss Defeat Persistence (v2)
// Each difficulty (Bebek, Çocuk, Ergen, Yetişkin, Usta) maintains a completely
// isolated profile: current level, unlocked levels, completed levels, stars,
// map locks, and Boss defeat flags.
// ============================================================================

export const MAP_PROGRESS_BY_DIFFICULTY_STORAGE_KEY =
  'swamp_ghost_map_progress_by_difficulty_v2';

export const DEFEATED_BOSSES_BY_DIFFICULTY_STORAGE_KEY =
  'swamp-ghost-defeated-bosses-by-difficulty-v2';
export const LEGACY_DEFEATED_BOSSES_STORAGE_KEY = 'swamp-ghost-defeated-bosses-v1';
export const LEGACY_DEV_BOSS_STORAGE_KEY = 'swamp-ghost-dev-boss-defeated-v1';

export interface WorldMapProgressStore {
  version: 2;
  byDifficulty: Record<DifficultyId, WorldMapProgress>;
}

export interface DifficultyLevelCompletionResult extends LevelCompletionResult {
  difficulty: DifficultyId;
  nextStore: WorldMapProgressStore;
}

export interface DefeatedBossesByDifficultyStore {
  version: 2;
  byDifficulty: Record<DifficultyId, DefeatedBossState>;
}

export function createInitialDifficultyMapStore(): WorldMapProgressStore {
  const byDifficulty = {} as Record<DifficultyId, WorldMapProgress>;
  for (const diff of DIFFICULTY_ORDER) {
    byDifficulty[diff] = createInitialMapProgress();
  }
  return {
    version: 2,
    byDifficulty,
  };
}

export function getDifficultyMapProgress(
  store: WorldMapProgressStore,
  difficulty: DifficultyId
): WorldMapProgress {
  const safeDiff = resolveDifficultyId(difficulty);
  return store.byDifficulty[safeDiff] ?? createInitialMapProgress();
}

/**
 * Pure, immutable per-difficulty level completion transition.
 * Updates ONLY the target difficulty profile and guarantees zero mutation or
 * spillover to the other 4 difficulties.
 */
export function recordLevelCompletionForDifficulty(
  store: WorldMapProgressStore,
  difficulty: DifficultyId,
  level: number,
  score: number,
  livesRemaining: number,
  options?: Omit<RecordLevelCompletionOptions, 'difficulty'>
): DifficultyLevelCompletionResult {
  const safeDiff = resolveDifficultyId(difficulty);
  const currentForDiff = getDifficultyMapProgress(store, safeDiff);
  const res = recordLevelCompletion(currentForDiff, level, score, livesRemaining, {
    ...options,
    difficulty: safeDiff,
  });

  const nextStore: WorldMapProgressStore = {
    version: 2,
    byDifficulty: {
      ...store.byDifficulty,
      [safeDiff]: res.next,
    },
  };

  return {
    ...res,
    difficulty: safeDiff,
    nextStore,
  };
}

export function normalizeDifficultyMapStore(raw: unknown): WorldMapProgressStore {
  const base = createInitialDifficultyMapStore();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as { byDifficulty?: Record<string, unknown> };
  if (!obj.byDifficulty || typeof obj.byDifficulty !== 'object') return base;

  const byDifficulty = {} as Record<DifficultyId, WorldMapProgress>;
  for (const diff of DIFFICULTY_ORDER) {
    const entry = obj.byDifficulty[diff];
    byDifficulty[diff] = entry ? normalizeMapProgress(entry) : createInitialMapProgress();
  }

  return {
    version: 2,
    byDifficulty,
  };
}

export function saveDifficultyMapStore(
  progressStore: WorldMapProgressStore,
  storage?: MapStorageLike | null
): boolean {
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return false;
  try {
    store.setItem(
      MAP_PROGRESS_BY_DIFFICULTY_STORAGE_KEY,
      JSON.stringify(normalizeDifficultyMapStore(progressStore))
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads the independent 5-difficulty progression store.
 * - If v2 per-difficulty store exists, loads and normalizes all 5 profiles.
 * - Otherwise, if a legacy single-profile v1 save exists, safely migrates it ONLY
 *   into `legacyTargetDifficulty` (preserving player progress without wiping or
 *   deleting the legacy key) while initializing the remaining 4 difficulties fresh at Level 1.
 */
export function loadDifficultyMapStore(
  storage?: MapStorageLike | null,
  legacyTargetDifficulty: DifficultyId = DEFAULT_DIFFICULTY
): WorldMapProgressStore {
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return createInitialDifficultyMapStore();

  try {
    const rawV2 = store.getItem(MAP_PROGRESS_BY_DIFFICULTY_STORAGE_KEY);
    if (rawV2) {
      const parsedV2 = JSON.parse(rawV2) as { byDifficulty?: unknown } | null;
      if (parsedV2 && typeof parsedV2 === 'object' && parsedV2.byDifficulty) {
        return normalizeDifficultyMapStore(parsedV2);
      }
    }
  } catch {
    // Fall through to legacy migration or clean initial store
  }

  try {
    const rawLegacy = store.getItem(MAP_PROGRESS_STORAGE_KEY);
    if (rawLegacy) {
      const legacyProgress = normalizeMapProgress(JSON.parse(rawLegacy));
      const migrated = createInitialDifficultyMapStore();
      const targetDiff = resolveDifficultyId(legacyTargetDifficulty);
      migrated.byDifficulty[targetDiff] = legacyProgress;
      saveDifficultyMapStore(migrated, store);
      return migrated;
    }
  } catch {
    // Ignore malformed legacy payload and return clean store
  }

  return createInitialDifficultyMapStore();
}

function normalizeDefeatedBossState(raw: unknown): DefeatedBossState {
  const base = createDefaultDefeatedBossState();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<DefeatedBossState>;
  base.rare = Boolean(obj.rare);
  base.giant = Boolean(obj.giant);
  base.angry_boss = Boolean(obj.angry_boss);
  base.poison_balloon = Boolean(obj.poison_balloon);
  base.swamp_monster = Boolean(obj.swamp_monster);
  return base;
}

export function createInitialDefeatedBossesStore(): DefeatedBossesByDifficultyStore {
  const byDifficulty = {} as Record<DifficultyId, DefeatedBossState>;
  for (const diff of DIFFICULTY_ORDER) {
    byDifficulty[diff] = createDefaultDefeatedBossState();
  }
  return {
    version: 2,
    byDifficulty,
  };
}

export function loadDefeatedBossesStore(
  storage?: MapStorageLike | null,
  legacyTargetDifficulty: DifficultyId = DEFAULT_DIFFICULTY
): DefeatedBossesByDifficultyStore {
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return createInitialDefeatedBossesStore();

  try {
    const rawV2 = store.getItem(DEFEATED_BOSSES_BY_DIFFICULTY_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as { byDifficulty?: Record<string, unknown> } | null;
      if (parsed && typeof parsed === 'object' && parsed.byDifficulty) {
        const result = createInitialDefeatedBossesStore();
        for (const diff of DIFFICULTY_ORDER) {
          result.byDifficulty[diff] = normalizeDefeatedBossState(parsed.byDifficulty[diff]);
        }
        return result;
      }
    }
  } catch {
    // Fall through to legacy migration
  }

  try {
    const rawLegacy = store.getItem(LEGACY_DEFEATED_BOSSES_STORAGE_KEY);
    const legacyDev = store.getItem(LEGACY_DEV_BOSS_STORAGE_KEY) === '1';
    if (rawLegacy || legacyDev) {
      const migrated = createInitialDefeatedBossesStore();
      const targetDiff = resolveDifficultyId(legacyTargetDifficulty);
      const legacyState = rawLegacy
        ? normalizeDefeatedBossState(JSON.parse(rawLegacy))
        : createDefaultDefeatedBossState();
      if (legacyDev) {
        legacyState.giant = true;
      }
      migrated.byDifficulty[targetDiff] = legacyState;
      store.setItem(DEFEATED_BOSSES_BY_DIFFICULTY_STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    }
  } catch {
    // Ignore storage restrictions
  }

  return createInitialDefeatedBossesStore();
}

export function loadDefeatedBossesForDifficulty(
  difficulty: DifficultyId,
  storage?: MapStorageLike | null,
  legacyTargetDifficulty: DifficultyId = DEFAULT_DIFFICULTY
): DefeatedBossState {
  const safeDiff = resolveDifficultyId(difficulty);
  const fullStore = loadDefeatedBossesStore(storage, legacyTargetDifficulty);
  return { ...fullStore.byDifficulty[safeDiff] };
}

export function saveDefeatedBossesForDifficulty(
  difficulty: DifficultyId,
  defeated: DefeatedBossState,
  storage?: MapStorageLike | null,
  legacyTargetDifficulty: DifficultyId = DEFAULT_DIFFICULTY
): boolean {
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return false;
  try {
    const safeDiff = resolveDifficultyId(difficulty);
    const current = loadDefeatedBossesStore(store, legacyTargetDifficulty);
    const next: DefeatedBossesByDifficultyStore = {
      version: 2,
      byDifficulty: {
        ...current.byDifficulty,
        [safeDiff]: normalizeDefeatedBossState(defeated),
      },
    };
    store.setItem(DEFEATED_BOSSES_BY_DIFFICULTY_STORAGE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns the highest level number that has been successfully completed (`completed === true`)
 * in a single difficulty's WorldMapProgress. Returns 0 when no level has been completed yet.
 * Strictly ignores `highestUnlockedLevel`, entered, or unfinished levels.
 */
export function getHighestCompletedLevelFromProgress(progress: WorldMapProgress): number {
  let highest = 0;
  for (const [key, rec] of Object.entries(progress.completedLevels)) {
    if (!rec?.completed) continue;
    const lv = Math.floor(Number(key));
    if (Number.isFinite(lv) && lv > highest && lv <= MAX_GAME_LEVEL) {
      highest = lv;
    }
  }
  return highest;
}

/**
 * Returns the highest level number successfully completed across all difficulty profiles.
 * Equals 0 before Level 1 is cleared, 1 after Level 1 is cleared, 5 after Level 5 is cleared, etc.
 * Never counts unlocked, entered, or abandoned levels.
 */
export function getHighestCompletedLevelFromMapStore(store: WorldMapProgressStore): number {
  let highest = 0;
  for (const diff of DIFFICULTY_ORDER) {
    const prog = store.byDifficulty[diff];
    if (!prog) continue;
    const diffMax = getHighestCompletedLevelFromProgress(prog);
    if (diffMax > highest) {
      highest = diffMax;
    }
  }
  return highest;
}

export interface LevelCompletionFlowInput {
  readonly completionId: string;
  readonly completedLevel: number;
  readonly isBoss: boolean;
  readonly isAdminTest: boolean;
  readonly alreadyCompletedBefore: boolean;
  readonly alreadyProcessedCompletionId: boolean;
}

export interface LevelCompletionFlowDecision {
  readonly validLevel: boolean;
  readonly duplicateCompletion: boolean;
  readonly shouldShowModal: boolean;
  readonly shouldPersistProgress: boolean;
  readonly isReplay: boolean;
}

/**
 * Separates showing LevelCompleteModal from persisting new progression/rewards:
 * - Previously completed levels (replays) ALWAYS open LevelCompleteModal on completion.
 * - First-time completions, Boss completions (L10/L20), and isolated Admin replays ALL open LevelCompleteModal.
 * - Duplicate completionIds for the same completion are strictly blocked so the modal never double-opens.
 * - Progression/wallet persistence runs strictly for non-admin sessions (`shouldPersistProgress`).
 */
export function resolveLevelCompletionFlow(
  input: LevelCompletionFlowInput
): LevelCompletionFlowDecision {
  const maxAllowedLevel = input.isAdminTest ? MAX_GAME_LEVEL : MAX_PLAYABLE_RELEASE_LEVEL;
  const validLevel =
    Number.isInteger(input.completedLevel) &&
    input.completedLevel >= 1 &&
    input.completedLevel <= maxAllowedLevel;
  const duplicateCompletion = !input.completionId || input.alreadyProcessedCompletionId;
  const shouldShowModal = validLevel && !duplicateCompletion;
  const shouldPersistProgress = shouldShowModal && !input.isAdminTest;
  return {
    validLevel,
    duplicateCompletion,
    shouldShowModal,
    shouldPersistProgress,
    isReplay: Boolean(input.alreadyCompletedBefore),
  };
}

