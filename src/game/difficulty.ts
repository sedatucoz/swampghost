export type DifficultyId = 'very_easy' | 'easy' | 'normal' | 'hard' | 'master';

/** The 3 active player-facing difficulty tiers (KOLAY, NORMAL default, USTA). */
export type ActiveDifficultyId = 'easy' | 'normal' | 'master';

export const DEFAULT_DIFFICULTY: ActiveDifficultyId = 'normal';

/** Player-facing 3-tier difficulty list used across Home, Settings, Leaderboard, and Guides. */
export const ACTIVE_DIFFICULTY_ORDER: readonly ActiveDifficultyId[] = [
  'easy',
  'normal',
  'master',
];

/**
 * Full internal storage & engine compatibility key list preserving legacy saves
 * and per-difficulty records across all historical keys.
 */
export const DIFFICULTY_ORDER: readonly DifficultyId[] = [
  'very_easy',
  'easy',
  'normal',
  'hard',
  'master',
];

export interface BossAttackTimingProfile {
  /** Consistent cooldown between foreground Boss attacks (seconds, decoupled from approach speed) */
  cooldownSec: number;
  /** Telegraph windup duration before Boss lunges forward (seconds) */
  windupSec: number;
  /** Forward strike lunge animation duration (seconds) */
  strikeSec: number;
  /** Smooth recovery return to foreground battle stance (seconds) */
  recoverSec: number;
  /** Distant-to-foreground approach speed multiplier (decoupled from attack cadence) */
  approachSpeedScale: number;
}

export interface DifficultyProfile {
  id: DifficultyId;
  label: string;
  leaderboardTitle: string;
  collectionName: string;
  profileBestField:
    | 'bestVeryEasy'
    | 'bestEasy'
    | 'bestNormal'
    | 'bestHard'
    | 'bestMaster';
  shortTag: string;
  description: string;
  multiplier: number;
  /** Multiplier applied strictly once to base level EXP targets (Bebek 1.0 .. Usta 2.0) */
  xpTargetMultiplier: number;
  /** Level 1 spawn delay bounds in seconds [min, max] */
  spawnIntervalRange: readonly [number, number];
  /** Asymptotic minimum spawn delay at deep levels (L20+) */
  spawnIntervalFloor: number;
  /** Level 1 hover/stay duration bounds in seconds [min, max] */
  hoverDurationRange: readonly [number, number];
  /** Asymptotic minimum hover duration at deep levels (L20+) */
  hoverDurationFloor: number;
  /** Level 1–4 simultaneous active ghost range [startLevel1, maxLevel4] */
  earlyConcurrentRange: readonly [number, number];
  /** Level 5–10 simultaneous active ghost range [startLevel5, maxLevel10] */
  midConcurrentRange: readonly [number, number];
  /** Overall concurrent active ghost bounds [startLevel1, maxCapLevel11Plus] */
  concurrentRange: readonly [number, number];
  /** Maximum concurrent approaching ghosts cap */
  maxConcurrentApproachers: number;
  /** Base approach traversal duration in seconds at unlock (higher = slower approach) */
  approachDurationBase: number;
  /** Minimum approach traversal duration floor at deep levels */
  approachDurationFloor: number;
  /** Fair pause duration (seconds) an approaching ghost holds at foreground before retreating */
  approachHoldDuration: number;
  /** Smooth retreat/submerge animation duration (seconds) back into the swamp if uncaught */
  approachRetreatDuration: number;
  /** Base probability of spawning an approaching ghost once unlocked */
  approachChanceBase: number;
  /** Maximum probability of spawning an approaching ghost at deep levels */
  approachChanceMax: number;
  /** Smooth exponential level ramp speed from Level 5 onward (lower = gentler curve across levels) */
  levelRampRate: number;
  /** Movement animation speed multiplier at Level 1 -> deep levels (strictly separate from score multiplier) */
  movementSpeedBase: number;
  movementSpeedMax: number;
  /** Emergence & sink timing scale (>1 = slower & gentler, <1 = faster & sharper) */
  emergeTimingScale: number;
  /** Target score scale keeping level durations balanced with each difficulty's multiplier & tempo */
  targetScoreScale: number;
  /** Base level timer duration at Level 1 (seconds) */
  baseLevelDurationSec: number;
  /** Exact number of escaped ghosts (or Boss attacks) per life quota on this difficulty */
  maxEscapedGhosts: number;
  /** Difficulty-scaled foreground Boss attack cadence and animation timing */
  bossAttack: BossAttackTimingProfile;
}

export const DIFFICULTY_PROFILES: Record<DifficultyId, DifficultyProfile> = {
  very_easy: {
    id: 'very_easy',
    label: 'KOLAY',
    leaderboardTitle: 'Kolay Sıralaması',
    collectionName: 'scores_very_easy',
    profileBestField: 'bestVeryEasy',
    shortTag: 'x1',
    description:
      'Çocuklar ve yeni başlayanlar için yavaş, öngörülebilir hayaletler ve geniş yakalama süresi.',
    multiplier: 1.0,
    xpTargetMultiplier: 1.0,
    spawnIntervalRange: [3.0, 4.0],
    spawnIntervalFloor: 1.38,
    hoverDurationRange: [3.8, 4.8],
    hoverDurationFloor: 2.15,
    earlyConcurrentRange: [1, 1],
    midConcurrentRange: [2, 2],
    concurrentRange: [1, 2],
    maxConcurrentApproachers: 1,
    approachDurationBase: 5.4,
    approachDurationFloor: 3.35,
    approachHoldDuration: 0.95,
    approachRetreatDuration: 0.82,
    approachChanceBase: 0.14,
    approachChanceMax: 0.24,
    levelRampRate: 0.058,
    movementSpeedBase: 0.78,
    movementSpeedMax: 1.08,
    emergeTimingScale: 1.28,
    targetScoreScale: 0.85,
    baseLevelDurationSec: 45,
    maxEscapedGhosts: 50,
    bossAttack: {
      cooldownSec: 5.8,
      windupSec: 1.05,
      strikeSec: 0.34,
      recoverSec: 0.66,
      approachSpeedScale: 0.95,
    },
  },
  easy: {
    id: 'easy',
    label: 'KOLAY',
    leaderboardTitle: 'Kolay Sıralaması',
    collectionName: 'scores_easy',
    profileBestField: 'bestEasy',
    shortTag: 'x1.25',
    description:
      'Çocuklar ve yeni başlayanlar için yavaş, öngörülebilir hayaletler ve geniş yakalama süresi.',
    multiplier: 1.25,
    xpTargetMultiplier: 1.05,
    spawnIntervalRange: [2.6, 3.6],
    spawnIntervalFloor: 0.98,
    hoverDurationRange: [3.4, 4.4],
    hoverDurationFloor: 1.72,
    earlyConcurrentRange: [1, 1],
    midConcurrentRange: [2, 3],
    concurrentRange: [1, 3],
    maxConcurrentApproachers: 1,
    approachDurationBase: 4.7,
    approachDurationFloor: 2.6,
    approachHoldDuration: 0.85,
    approachRetreatDuration: 0.78,
    approachChanceBase: 0.2,
    approachChanceMax: 0.34,
    levelRampRate: 0.08,
    movementSpeedBase: 0.84,
    movementSpeedMax: 1.22,
    emergeTimingScale: 1.18,
    targetScoreScale: 1.15,
    baseLevelDurationSec: 42,
    maxEscapedGhosts: 40,
    bossAttack: {
      cooldownSec: 4.6,
      windupSec: 0.9,
      strikeSec: 0.32,
      recoverSec: 0.58,
      approachSpeedScale: 1.12,
    },
  },
  normal: {
    id: 'normal',
    label: 'NORMAL',
    leaderboardTitle: 'Normal Sıralaması',
    collectionName: 'scores_normal',
    profileBestField: 'bestNormal',
    shortTag: 'x1.5',
    description:
      'Varsayılan dengeli oyun deneyimi. Dengeli hayalet akışı ve kararlı tempo artışı.',
    multiplier: 1.5,
    xpTargetMultiplier: 1.2,
    spawnIntervalRange: [2.3, 3.2],
    spawnIntervalFloor: 0.68,
    hoverDurationRange: [3.0, 4.0],
    hoverDurationFloor: 1.32,
    earlyConcurrentRange: [1, 2],
    midConcurrentRange: [2, 3],
    concurrentRange: [1, 4],
    maxConcurrentApproachers: 2,
    approachDurationBase: 4.2,
    approachDurationFloor: 2.05,
    approachHoldDuration: 0.74,
    approachRetreatDuration: 0.74,
    approachChanceBase: 0.25,
    approachChanceMax: 0.43,
    levelRampRate: 0.105,
    movementSpeedBase: 0.9,
    movementSpeedMax: 1.32,
    emergeTimingScale: 1.08,
    targetScoreScale: 1.4,
    baseLevelDurationSec: 40,
    maxEscapedGhosts: 20,
    bossAttack: {
      cooldownSec: 3.6,
      windupSec: 0.76,
      strikeSec: 0.3,
      recoverSec: 0.5,
      approachSpeedScale: 1.32,
    },
  },
  hard: {
    id: 'hard',
    label: 'NORMAL',
    leaderboardTitle: 'Normal Sıralaması',
    collectionName: 'scores_hard',
    profileBestField: 'bestHard',
    shortTag: 'x2',
    description:
      'Varsayılan dengeli oyun deneyimi. Sakin başlangıç, dengeli hayalet akışı ve kararlı tempo artışı.',
    multiplier: 2.0,
    xpTargetMultiplier: 1.5,
    spawnIntervalRange: [1.55, 2.2],
    spawnIntervalFloor: 0.48,
    hoverDurationRange: [2.3, 3.05],
    hoverDurationFloor: 1.04,
    earlyConcurrentRange: [1, 2],
    midConcurrentRange: [3, 4],
    concurrentRange: [1, 5],
    maxConcurrentApproachers: 2,
    approachDurationBase: 3.45,
    approachDurationFloor: 1.84,
    approachHoldDuration: 0.62,
    approachRetreatDuration: 0.68,
    approachChanceBase: 0.3,
    approachChanceMax: 0.49,
    levelRampRate: 0.145,
    movementSpeedBase: 1.0,
    movementSpeedMax: 1.42,
    emergeTimingScale: 0.94,
    targetScoreScale: 1.85,
    baseLevelDurationSec: 38,
    maxEscapedGhosts: 20,
    bossAttack: {
      cooldownSec: 2.75,
      windupSec: 0.64,
      strikeSec: 0.28,
      recoverSec: 0.44,
      approachSpeedScale: 1.56,
    },
  },
  master: {
    id: 'master',
    label: 'USTA',
    leaderboardTitle: 'Usta Sıralaması',
    collectionName: 'scores_master',
    profileBestField: 'bestMaster',
    shortTag: 'x3',
    description:
      'Deneyimli oyuncular için en hızlı tempo artışı, kısa tepki süresi ve yoğun hayalet akışı.',
    multiplier: 3.0,
    xpTargetMultiplier: 2.0,
    spawnIntervalRange: [1.25, 1.8],
    spawnIntervalFloor: 0.4,
    hoverDurationRange: [1.95, 2.6],
    hoverDurationFloor: 0.96,
    earlyConcurrentRange: [2, 2],
    midConcurrentRange: [4, 5],
    concurrentRange: [1, 6],
    maxConcurrentApproachers: 2,
    approachDurationBase: 3.05,
    approachDurationFloor: 1.68,
    approachHoldDuration: 0.5,
    approachRetreatDuration: 0.6,
    approachChanceBase: 0.34,
    approachChanceMax: 0.54,
    levelRampRate: 0.175,
    movementSpeedBase: 1.08,
    movementSpeedMax: 1.52,
    emergeTimingScale: 0.86,
    targetScoreScale: 2.7,
    baseLevelDurationSec: 36,
    maxEscapedGhosts: 10,
    bossAttack: {
      cooldownSec: 2.1,
      windupSec: 0.54,
      strikeSec: 0.26,
      recoverSec: 0.38,
      approachSpeedScale: 1.82,
    },
  },
};

/**
 * Authoritative 3-tier difficulty display names (Title Case) used consistently
 * across UI, shop locks, notifications, quests, stats, and reports.
 * Legacy internal keys ('very_easy', 'hard') resolve cleanly to Kolay / Normal.
 */
export const DIFFICULTY_DISPLAY_NAMES: Readonly<Record<DifficultyId, string>> = Object.freeze({
  very_easy: 'Kolay',
  easy: 'Kolay',
  normal: 'Normal',
  hard: 'Normal',
  master: 'Usta',
});

/**
 * Backwards-compatible legacy key/label map so pre-migration player saves
 * referencing older labels ("Bebek", "Çocuk", "Ergen", "Yetişkin", "Çok Kolay", "Zor")
 * load cleanly without losing any progress, scores, or unlocks.
 */
const LEGACY_DIFFICULTY_ALIASES: Readonly<Record<string, DifficultyId>> = Object.freeze({
  very_easy: 'very_easy',
  bebek: 'very_easy',
  'çok kolay': 'very_easy',
  'cok kolay': 'very_easy',
  cok_kolay: 'very_easy',
  easy: 'easy',
  çocuk: 'easy',
  cocuk: 'easy',
  kolay: 'easy',
  normal: 'normal',
  ergen: 'normal',
  hard: 'hard',
  yetişkin: 'hard',
  yetiskin: 'hard',
  zor: 'hard',
  master: 'master',
  usta: 'master',
});

export function isValidDifficultyId(value: unknown): value is DifficultyId {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(DIFFICULTY_PROFILES, value)
  );
}

export function resolveDifficultyId(value: unknown): DifficultyId {
  if (isValidDifficultyId(value)) return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLocaleLowerCase('tr-TR');
    const mapped = LEGACY_DIFFICULTY_ALIASES[normalized];
    if (mapped) return mapped;
  }
  return DEFAULT_DIFFICULTY;
}

/**
 * Maps any historical or incoming difficulty key onto the 3 active player-facing
 * difficulties: KOLAY ('easy'), NORMAL ('normal', default), USTA ('master').
 */
export function normalizeActiveDifficultyId(value: unknown): ActiveDifficultyId {
  const resolved = resolveDifficultyId(value);
  if (resolved === 'very_easy' || resolved === 'easy') return 'easy';
  if (resolved === 'master') return 'master';
  return 'normal';
}

export function getDifficultyDisplayName(difficulty: DifficultyId): string {
  return DIFFICULTY_DISPLAY_NAMES[resolveDifficultyId(difficulty)];
}

export function getDifficultyProfile(difficulty: DifficultyId): DifficultyProfile {
  return DIFFICULTY_PROFILES[resolveDifficultyId(difficulty)];
}

export function getDifficultyMultiplier(difficulty: DifficultyId): number {
  return getDifficultyProfile(difficulty).multiplier;
}

export function getDifficultyXpTargetMultiplier(difficulty: DifficultyId): number {
  return getDifficultyProfile(difficulty).xpTargetMultiplier;
}

export function getMaxEscapedGhosts(difficulty: DifficultyId): number {
  return getDifficultyProfile(difficulty).maxEscapedGhosts;
}

export function getBossAttackProfile(difficulty: DifficultyId): BossAttackTimingProfile {
  return getDifficultyProfile(difficulty).bossAttack;
}

export function formatDifficultyMultiplier(difficulty: DifficultyId): string {
  const mult = getDifficultyMultiplier(difficulty);
  return Number.isInteger(mult) ? `x${mult}` : `x${mult}`;
}

/**
 * Controlled, milestone-stepped COMBO multiplier (capped at 5x):
 * - 0-4 catches   -> 1x
 * - 5-9 catches   -> 2x
 * - 10-14 catches -> 3x
 * - 15-19 catches -> 4x
 * - 20+ catches   -> 5x (maximum cap)
 */
export const COMBO_STEP_SIZE = 5;
export const COMBO_MAX_MULTIPLIER = 5;

export function getComboMultiplierForStreak(streak: number): number {
  const s = Math.max(0, Math.floor(streak));
  if (s >= 20) return 5;
  if (s >= 15) return 4;
  if (s >= 10) return 3;
  if (s >= 5) return 2;
  return 1;
}

export interface ComboProgressInfo {
  streak: number;
  multiplier: number;
  nextMultiplier: number | null;
  /** Cumulative streak milestone needed to reach nextMultiplier (5, 10, 15, 20) or null at max x5 */
  nextThreshold: number | null;
  currentStep: number;
  stepTarget: number;
  remaining: number;
  isMax: boolean;
}

/**
 * Computes progress toward the next COMBO multiplier tier for HUD display
 * (e.g., streak = 12 -> COMBO x3, 12 / 15).
 */
export function getComboProgress(streak: number): ComboProgressInfo {
  const s = Math.max(0, Math.floor(streak));
  const multiplier = getComboMultiplierForStreak(s);
  if (multiplier >= COMBO_MAX_MULTIPLIER) {
    return {
      streak: s,
      multiplier: COMBO_MAX_MULTIPLIER,
      nextMultiplier: null,
      nextThreshold: null,
      currentStep: COMBO_STEP_SIZE,
      stepTarget: COMBO_STEP_SIZE,
      remaining: 0,
      isMax: true,
    };
  }
  const currentStep = s % COMBO_STEP_SIZE;
  const nextThreshold = multiplier * COMBO_STEP_SIZE;
  return {
    streak: s,
    multiplier,
    nextMultiplier: multiplier + 1,
    nextThreshold,
    currentStep,
    stepTarget: COMBO_STEP_SIZE,
    remaining: COMBO_STEP_SIZE - currentStep,
    isMax: false,
  };
}

/**
 * Single centralized score calculation function for all ghost catches and Boss defeats:
 *   FinalScore = Math.round(BaseGhostScore * DifficultyMultiplier * ComboMultiplier)
 * Always returns a non-negative integer (zero decimal scores).
 */
export function calculateFinalGhostScore(
  baseGhostScore: number,
  difficulty: DifficultyId,
  streak = 1
): number {
  const safeBase = Math.max(0, Number.isFinite(baseGhostScore) ? baseGhostScore : 0);
  const diffMult = getDifficultyMultiplier(difficulty);
  const comboMult = getComboMultiplierForStreak(streak);
  return Math.max(0, Math.round(safeBase * diffMult * comboMult));
}
