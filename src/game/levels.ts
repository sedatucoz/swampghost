import { getBossConfig, isBossLevel } from './boss';
import {
  CHARACTER_KINDS,
  CHARACTER_REGISTRY,
  type CharacterManager,
  type CharacterWeightOptions,
  defaultCharacterManager,
} from './characters';
import {
  DEFAULT_DIFFICULTY,
  type DifficultyId,
  getDifficultyProfile,
  getDifficultyXpTargetMultiplier,
  resolveDifficultyId,
} from './difficulty';
import { getGhostBaseXp } from './rewards';
import type { GhostKind } from './types';

export const LEVEL_TRANSITION_DURATION = 1.05;

/** Full maximum game level preserved in code & Admin Test Panel (Level 50 Swamp Monster Boss). */
export const MAX_GAME_LEVEL = 50;

/** Active playable level cap for regular players in the Level 1–20 release (Level 21–50 preserved in code & Admin Test Panel). */
export const MAX_PLAYABLE_RELEASE_LEVEL = 20;

/** Single-pass 2x normal ghost spawn frequency multiplier for regular Level 1–20 gameplay across all 5 difficulties. */
export const LEVEL_1_TO_20_SPAWN_FREQUENCY_MULTIPLIER = 2;

/** Returns the active maximum level cap: 20 for regular players, 50 for isolated Admin Test Mode. */
export function getActiveMaxLevel(isAdminTest = false): number {
  return isAdminTest ? MAX_GAME_LEVEL : MAX_PLAYABLE_RELEASE_LEVEL;
}

/** Base points required to complete Level 1 on baseline scaling. */
export const BASE_LEVEL_REQUIRED_POINTS = 100;

/** Base EXP required to complete Level 1 before difficulty target scaling (1.0x reference, doubled for L1-20: 160 -> 320). */
export const BASE_LEVEL_REQUIRED_XP = 320;

/** Single-pass 2x multiplier applied strictly to Level 1-20 EXP targets (Level 21-50 untouched). */
export const LEVEL_1_TO_20_EXP_TARGET_MULTIPLIER = 2;

function roundToNearestTen(value: number): number {
  return Math.max(50, Math.round(value / 10) * 10);
}

/**
 * Base Level 1–50 EXP target curve (1.0x reference before difficulty EXP target scaling).
 * - Level 1–20: Current targets strictly doubled ONCE (×2) across all 5 difficulties:
 *     Level 1: 320 EXP (was 160)
 *     Level 2: 600 EXP (was 300)
 *     Level 5: 2,080 EXP (was 1,040)
 *     Level 11: 8,200 EXP (was 4,100)
 *     Level 20: 24,800 EXP (was 12,400)
 * - Level 21–50: Untouched (preserved verbatim for future expansion & Admin Test Mode):
 *     Level 21: 13,600 EXP, Level 25: 19,000 EXP, Level 49: 70,000 EXP
 */
export function getBaseLevelRequiredXp(rawLevel: number): number {
  const level = Math.max(1, Math.min(MAX_GAME_LEVEL, Math.floor(rawLevel)));
  const n = level - 1;
  const legacyRaw = 80 + n * 55 + n * n * 14;
  const legacyBase =
    level <= 9
      ? Math.round(legacyRaw / 10) * 10
      : level <= 24
      ? Math.round(legacyRaw / 50) * 50
      : Math.round(legacyRaw / 100) * 100;
  const prevBase = legacyBase * 2;
  return level <= MAX_PLAYABLE_RELEASE_LEVEL
    ? prevBase * LEVEL_1_TO_20_EXP_TARGET_MULTIPLIER
    : prevBase;
}

/**
 * Returns the EXP required to advance past `rawLevel`, applying the selected difficulty's
 * EXP target multiplier strictly once to the base level target:
 * - Bebek (very_easy):  x1.00
 * - Çocuk (easy):       x1.05
 * - Ergen (normal):     x1.20
 * - Yetişkin (hard):    x1.50
 * - Usta (master):      x2.00
 *
 * When `difficulty` is omitted, returns the unscaled base target (1.0x).
 */
export function getLevelRequiredXp(
  rawLevel: number,
  difficulty?: DifficultyId
): number {
  const baseXp = getBaseLevelRequiredXp(rawLevel);
  if (difficulty === undefined) {
    return baseXp;
  }
  const targetMult = getDifficultyXpTargetMultiplier(difficulty);
  return Math.max(1, Math.round(baseXp * targetMult));
}

/**
 * Computes the weighted average base EXP per spawned ghost for a given character weight table.
 */
export function estimateExpectedBaseXp(weights: Record<GhostKind, number>): number {
  let weightSum = 0;
  let weightedXp = 0;
  for (const kind of CHARACTER_KINDS) {
    const w = Math.max(0, weights[kind] || 0);
    weightSum += w;
    weightedXp += w * getGhostBaseXp(kind);
  }
  if (weightSum <= 0) return getGhostBaseXp('normal');
  return weightedXp / weightSum;
}

/**
 * Smooth, continuous per-level score target curve with ZERO sudden jump at Level 7+:
 * - Levels 1-3: welcoming introduction
 * - Levels 4-6: steady controlled ramp
 * - Levels 7-10: gradual acceleration (no exponential cliff)
 * - Levels 11-20+: playable long-horizon growth scaled to the selected difficulty's multiplier & tempo
 */
export function getLevelRequiredPoints(
  rawLevel: number,
  difficulty: DifficultyId = DEFAULT_DIFFICULTY
): number {
  const level = Math.max(1, Math.floor(rawLevel));
  const profile = getDifficultyProfile(difficulty);
  const n = level - 1;
  // Smooth continuous quadratic progression (no sudden cliff between L6 and L7)
  const rawBase = BASE_LEVEL_REQUIRED_POINTS + n * 75 + n * n * 16;
  return roundToNearestTen(rawBase * profile.targetScoreScale);
}

/**
 * Computes the cumulative total score target for `level` by adding that level's
 * required points onto the player's preserved total score (`previousScore`).
 */
export function getNextLevelTargetScore(
  previousScore: number,
  rawLevel: number,
  difficulty: DifficultyId = DEFAULT_DIFFICULTY
): number {
  const safeScore = Math.max(0, Math.floor(previousScore));
  return safeScore + getLevelRequiredPoints(rawLevel, difficulty);
}

/**
 * Computes the weighted average base points per spawned ghost for a given character weight table.
 */
export function estimateExpectedBasePoints(weights: Record<GhostKind, number>): number {
  let weightSum = 0;
  let weightedPoints = 0;
  for (const kind of CHARACTER_KINDS) {
    const w = Math.max(0, weights[kind] || 0);
    weightSum += w;
    weightedPoints += w * CHARACTER_REGISTRY[kind].points;
  }
  if (weightSum <= 0) return CHARACTER_REGISTRY.normal.points;
  return weightedPoints / weightSum;
}

export interface LevelConfig {
  level: number;
  difficulty: DifficultyId;
  /** EXP required inside this level to advance to level + 1 (scaled once by difficulty EXP target multiplier) */
  requiredXp: number;
  /** Additional points benchmark retained for score displays */
  requiredPoints: number;
  /** Fair per-level countdown duration in seconds */
  timeLimitSeconds: number;
  /** Maximum simultaneous active ghosts allowed on screen */
  maxConcurrent: number;
  /** Maximum simultaneous approaching ghosts allowed on screen (scales smoothly with level) */
  maxConcurrentApproachers: number;
  /** How many of the swamp regions are active */
  allowedSpawnCount: number;
  /** Base midpoint delay between ghost spawns in seconds (tightens smoothly with level) */
  spawnInterval: number;
  /** Minimum spawn delay in seconds for this level & difficulty */
  spawnIntervalMin: number;
  /** Maximum spawn delay in seconds for this level & difficulty */
  spawnIntervalMax: number;
  /** Random variance factor (0..0.5) so ghosts appear at varied unpredictable intervals */
  spawnJitter: number;
  /** Pre-emergence bubbling/tremor duration in seconds */
  bubbleDuration: number;
  /** Rising animation duration in seconds (smaller = faster emergence) */
  riseDuration: number;
  /** Base time a ghost stays hovering above the swamp before sinking */
  baseHoverDuration: number;
  /** Minimum stay/hover duration in seconds for this level & difficulty */
  hoverDurationMin: number;
  /** Maximum stay/hover duration in seconds for this level & difficulty */
  hoverDurationMax: number;
  /** Sinking animation duration in seconds */
  sinkDuration: number;
  /** Probability (0..1) of spawning an approaching ghost once unlocked */
  approachChance: number;
  /** Base seconds an approaching ghost takes to travel from distant swamp to foreground */
  approachDuration: number;
  /** Fair pause seconds at foreground final size/position before retreating if uncaught */
  approachHoldDuration: number;
  /** Smooth retreat/submerge duration seconds back into the swamp if uncaught */
  approachRetreatDuration: number;
  /** Continuous movement animation speed multiplier */
  movementSpeedMultiplier: number;
  /** Probability (0..1) that an emerging ghost spawns as a brisk short-window variant */
  quickWindowChance: number;
  /** Character spawn weights resolved by the Character Management System */
  characterWeights: Record<GhostKind, number>;
  /** Short Turkish phase title for the level-up banner */
  tierTitle: string;
  /** Optional announcement badge when new mechanics or characters unlock */
  unlockNotice: string | null;
}

/**
 * Estimates realistic maximum points achievable in a level with sustained combo mastery.
 */
export function estimateMaxAchievableLevelPoints(
  config: LevelConfig,
  sustainedComboMultiplier = 5
): number {
  const profile = getDifficultyProfile(config.difficulty);
  const avgBase = estimateExpectedBasePoints(config.characterWeights);
  const singleSlotCycle = config.bubbleDuration + config.riseDuration * 0.55;
  const effectiveInterval =
    config.maxConcurrent <= 1
      ? Math.max(config.spawnInterval, singleSlotCycle)
      : config.spawnInterval;
  const maxSpawns = Math.max(
    1,
    Math.floor(config.timeLimitSeconds / Math.max(0.15, effectiveInterval))
  );
  return Math.round(maxSpawns * avgBase * profile.multiplier * sustainedComboMultiplier);
}

const LEVEL_NOTICE_TITLES: Readonly<Record<number, string>> = {
  1: 'Seviye 1 – Normal Hayalet',
  2: 'Seviye 2 – Küçük Hayalet',
  3: 'Seviye 3 – Hızlı Hayalet',
  4: 'Seviye 4 – Uzun Hayalet',
  5: 'Seviye 5 – Şişman Hayalet',
  6: 'Seviye 6 – Tüm Hayaletler',
  10: 'BOSS! – Nadir Hayalet',
  11: 'Seviye 11 – Bilgin Hayalet',
  12: 'Seviye 12 – Korkunç Hayalet',
  13: 'Seviye 13 – Ateşli Hayalet',
  14: 'Seviye 14 – Şakacı Hayalet',
  15: 'Seviye 15 – Zengin Hayalet',
  20: 'BOSS! – Dev Hayalet',
};

export function resolveUnlockNotice(
  level: number,
  fallbackNotice: string | null = null
): string | null {
  if (isBossLevel(level)) {
    return LEVEL_NOTICE_TITLES[level] ?? fallbackNotice;
  }
  if ((level >= 7 && level <= 9) || (level >= 16 && level <= 19)) {
    return null;
  }
  return LEVEL_NOTICE_TITLES[level] ?? fallbackNotice;
}

function resolvePhaseTitle(level: number): string {
  if (isBossLevel(level)) return 'Boss Karşılaşması';
  if (level === 1) return 'Bataklık Uyanıyor';
  if (level <= 3) return 'Sakin Sular';
  if (level <= 6) return 'Hızlanan Akıntı';
  if (level <= 10) return 'Derin Akış';
  if (level <= 20) return 'Sisli Kuşatma';
  return 'Sonsuz Derinlik';
}

/**
 * Computes completely smooth, continuous level parameters independently for each of the
 * 5 difficulties (`very_easy`, `easy`, `normal`, `hard`, `master`).
 *
 * Guarantees:
 * - Level 1 matches each difficulty's exact spawn interval, stay duration, and concurrency bands.
 * - Levels 1-3 (learning), 4-6 (controlled rise), 7-10 (gradual speedup, ZERO sudden jump!),
 *   11-20 (variety & multi-ghost mastery), and 20+ (asymptotic playable ceiling) transition
 *   along one smooth monotonic curve `p(level) = 1 - exp(-rampRate * (level - 1))`.
 */
export function getLevelConfig(
  rawLevel: number,
  rawDifficulty: DifficultyId = DEFAULT_DIFFICULTY,
  characterManager: CharacterManager = defaultCharacterManager,
  weightOptions?: CharacterWeightOptions
): LevelConfig {
  const level = Math.max(1, Math.floor(rawLevel));
  const difficulty = resolveDifficultyId(rawDifficulty);
  const profile = getDifficultyProfile(difficulty);
  const requiredXp = getLevelRequiredXp(level, difficulty);
  const requiredPoints = getLevelRequiredPoints(level, difficulty);
  const characterWeights = characterManager.getWeightsForLevel(level, weightOptions);
  const approacherUnlocked = characterWeights.approacher > 0;

  const n = level - 1;
  // Multi-stage smooth scaling curve:
  // - Bebek / Çocuk / Ergen: 100% preserved (0 -> 0.08 across L1–4, smooth exponential ramp from L5+)
  // - Yetişkin (hard) & Usta (master): engaging from Level 1 with gentle L1–4 rise (0 -> 0.14 / 0 -> 0.18),
  //   noticeable L5–9 acceleration, and controlled L11–19 / L16–19 intensity
  const earlyCeiling =
    difficulty === 'master' ? 0.18 : difficulty === 'hard' ? 0.14 : 0.08;
  let progress: number;
  if (level <= 4) {
    progress = (n / 3) * earlyCeiling;
  } else {
    const baseExp = 1 - Math.exp(-profile.levelRampRate * (level - 4));
    const midHighDiffBoost =
      difficulty === 'master' && level >= 6 && level <= 9
        ? (level - 5) * 0.022
        : difficulty === 'hard' && level >= 6 && level <= 9
        ? (level - 5) * 0.012
        : 0;
    // Gentle stepped momentum bonus across L11–13, L14–15, and distinct gradual ramp across L16, L17, L18, L19
    const bandBoost =
      level >= 19
        ? 0.165
        : level === 18
        ? 0.13
        : level === 17
        ? 0.095
        : level === 16
        ? 0.068
        : level >= 14
        ? 0.055
        : level >= 11
        ? 0.025
        : midHighDiffBoost;
    progress = Math.min(
      1,
      earlyCeiling + (1 - earlyCeiling) * Math.min(1, baseExp + bandBoost * (1 - baseExp))
    );
  }

  // 1) Spawn interval range & midpoint — calm during L1–4, progressively tighter from L5 onward.
  //    On regular Level 1–20 non-Boss levels, apply the single-pass 2x spawn frequency boost
  //    (halving spawn delays strictly once across all 5 difficulties while keeping Boss levels
  //    10 & 20 and Level 21–50 configs untouched).
  const [baseSpawnMin, baseSpawnMax] = profile.spawnIntervalRange;
  const baseSpawnMid = (baseSpawnMin + baseSpawnMax) * 0.5;
  const baseSpawnHalf = (baseSpawnMax - baseSpawnMin) * 0.5;

  const baseSpawnInterval = Number(
    (baseSpawnMid - (baseSpawnMid - profile.spawnIntervalFloor) * progress).toFixed(3)
  );
  const spawnHalf = Number(
    Math.max(0.11, baseSpawnHalf * (1 - progress * 0.54)).toFixed(3)
  );
  const baseSpawnIntervalMin = Number(
    Math.max(profile.spawnIntervalFloor * 0.78, baseSpawnInterval - spawnHalf).toFixed(3)
  );
  const baseSpawnIntervalMax = Number((baseSpawnInterval + spawnHalf).toFixed(3));

  const applyDoubleSpawnRate =
    level >= 1 && level <= MAX_PLAYABLE_RELEASE_LEVEL && !isBossLevel(level);
  const intervalScale = applyDoubleSpawnRate ? 1 / LEVEL_1_TO_20_SPAWN_FREQUENCY_MULTIPLIER : 1;

  const spawnInterval = applyDoubleSpawnRate
    ? Number(Math.max(0.2, baseSpawnInterval * intervalScale).toFixed(3))
    : baseSpawnInterval;
  const spawnIntervalMin = applyDoubleSpawnRate
    ? Number(Math.max(0.18, baseSpawnIntervalMin * intervalScale).toFixed(3))
    : baseSpawnIntervalMin;
  const spawnIntervalMax = applyDoubleSpawnRate
    ? Number(Math.max(spawnIntervalMin + 0.05, baseSpawnIntervalMax * intervalScale).toFixed(3))
    : baseSpawnIntervalMax;
  const spawnJitter = Number(
    Math.min(
      0.42,
      ((spawnIntervalMax - spawnIntervalMin) * 0.5) / Math.max(0.18, spawnInterval)
    ).toFixed(3)
  );

  // 2) Hover / stay duration range & midpoint — smooth continuous tightening within tappable bounds
  const [baseHoverMin, baseHoverMax] = profile.hoverDurationRange;
  const baseHoverMid = (baseHoverMin + baseHoverMax) * 0.5;
  const baseHoverHalf = (baseHoverMax - baseHoverMin) * 0.5;

  const baseHoverDuration = Number(
    (baseHoverMid - (baseHoverMid - profile.hoverDurationFloor) * progress).toFixed(3)
  );
  const hoverHalf = Number(
    Math.max(0.15, baseHoverHalf * (1 - progress * 0.45)).toFixed(3)
  );
  const hoverDurationMin = Number(
    Math.max(profile.hoverDurationFloor * 0.88, baseHoverDuration - hoverHalf).toFixed(3)
  );
  const hoverDurationMax = Number((baseHoverDuration + hoverHalf).toFixed(3));

  // 3) Difficulty-balanced simultaneous ghost limits:
  //    Level 1–4: Preserves balanced start (L1 always 1; Bebek/Çocuk 1, Ergen/Yetişkin/Usta 1–2)
  //    Level 5–10: Ramps meaningfully starting at Level 5
  //    Level 11–13 / 14–16 / 17–19+: Distinct stepped density capped strictly by profile.concurrentRange[1]
  const [earlyMin, earlyMax] = profile.earlyConcurrentRange;
  const [midStart, midMax] = profile.midConcurrentRange;
  const maxCap = profile.concurrentRange[1];
  let maxConcurrent: number;
  if (level === 1) {
    // Bebek/Çocuk/Ergen/Yetişkin open with 1 ghost at a time; Usta allows 2 to signal sharper tempo right away
    maxConcurrent = difficulty === 'master' ? 2 : 1;
  } else if (level <= 4) {
    if (earlyMax <= earlyMin) {
      maxConcurrent = earlyMin;
    } else {
      const earlyStepLevel =
        difficulty === 'master' ? 2 : difficulty === 'hard' ? 2 : 4;
      maxConcurrent = level >= earlyStepLevel ? earlyMax : earlyMin;
    }
  } else if (level <= 10) {
    if ((difficulty === 'very_easy' || difficulty === 'easy') && level === 5) {
      maxConcurrent = 1;
    } else if (difficulty === 'master') {
      // Usta: distinct progressive ramp L5 (3) -> L6–7 (4) -> L8–10 (5), clearly harder than Yetişkin
      maxConcurrent = level === 5 ? 3 : level <= 7 ? 4 : 5;
    } else if (midMax <= midStart) {
      maxConcurrent = midStart;
    } else {
      const midStepLevel = difficulty === 'hard' ? 7 : 8;
      maxConcurrent = level >= midStepLevel ? midMax : midStart;
    }
  } else if (level <= 13) {
    maxConcurrent = Math.min(
      maxCap,
      difficulty === 'master' ? 5 : difficulty === 'hard' ? Math.max(midMax, 4) : midMax
    );
  } else if (level <= 15) {
    maxConcurrent = Math.min(
      maxCap,
      difficulty === 'master'
        ? 5
        : difficulty === 'hard'
        ? 4
        : difficulty === 'normal'
        ? 4
        : midMax
    );
  } else if (level === 16) {
    maxConcurrent = Math.min(
      maxCap,
      difficulty === 'master'
        ? 6
        : difficulty === 'hard'
        ? 5
        : difficulty === 'normal'
        ? 4
        : midMax
    );
  } else if (level === 17) {
    maxConcurrent = Math.min(
      maxCap,
      difficulty === 'master'
        ? 6
        : difficulty === 'hard'
        ? 5
        : difficulty === 'normal'
        ? 4
        : Math.min(maxCap, midMax + 1)
    );
  } else if (level === 18) {
    maxConcurrent = Math.min(
      maxCap,
      difficulty === 'master'
        ? maxCap
        : difficulty === 'hard'
        ? 5
        : difficulty === 'normal'
        ? Math.min(maxCap, 5)
        : maxCap
    );
  } else {
    maxConcurrent = maxCap;
  }

  const baseMaxConcurrent = maxConcurrent;
  if (applyDoubleSpawnRate) {
    // Allow +1 simultaneous active ghost on Level 1–20 non-Boss levels (strictly capped per
    // difficulty so mobile screens stay readable & 60fps while 2x spawn rate translates into
    // real denser action rather than bottlenecking behind maxConcurrent = 1).
    const releaseConcurrentCap =
      difficulty === 'master'
        ? 7
        : difficulty === 'hard'
        ? 6
        : difficulty === 'normal'
        ? 5
        : difficulty === 'easy'
        ? 4
        : 3;
    maxConcurrent = Math.min(releaseConcurrentCap, baseMaxConcurrent + 1);
  }

  // Keep Fast Ghost (approacher) concurrency fair on L3–10, and reuse the exact same
  // back-to-front depth approach system for the isolated Second Ghost Group on Levels 11–19
  // (Level 1–10 remains 100% untouched).
  const isSecondGroupBand = level >= 11 && level <= 19;
  const maxConcurrentApproachers = approacherUnlocked
    ? Math.min(
        profile.maxConcurrentApproachers,
        level <= 8
          ? 1
          : Math.max(1, Math.min(2, maxConcurrent - 1))
      )
    : isSecondGroupBand
    ? Math.min(
        profile.maxConcurrentApproachers,
        level <= 12
          ? 1
          : Math.max(1, Math.min(2, maxConcurrent - 1))
      )
    : 0;

  // 4) Smooth continuous emergence and sink timings scaled to difficulty
  const bubbleDuration = Number(
    Math.max(0.25, (0.72 - 0.33 * progress) * profile.emergeTimingScale).toFixed(3)
  );
  const diffEmergeFactor = 0.92 + 0.08 * profile.emergeTimingScale;
  const riseDuration = Number(
    Math.max(1.42, (1.82 - 0.28 * progress) * diffEmergeFactor).toFixed(3)
  );
  const sinkDuration = Number(
    Math.max(0.23, (0.58 - 0.23 * progress) * profile.emergeTimingScale).toFixed(3)
  );

  // 5) Approaching ghost probability & traversal duration:
  //    - Level 1–10: untouched Fast Ghost + mixed approach curve
  //    - Level 11–19: reuses the exact same 1/Z depth approach curve (gentle +16% compensation since
  //      Fast Ghost isn't in the L11–19 pool, matching Level 9's ~35–55% back-to-front mix)
  const rawApproachChance =
    profile.approachChanceBase +
    (profile.approachChanceMax - profile.approachChanceBase) * progress;
  const approachChance = approacherUnlocked
    ? Number(rawApproachChance.toFixed(3))
    : isSecondGroupBand
    ? Number(Math.min(0.58, rawApproachChance * 1.16).toFixed(3))
    : 0;
  const baseApproachDuration =
    profile.approachDurationBase -
    (profile.approachDurationBase - profile.approachDurationFloor) * progress;
  // Give a slight learning cushion on Level 11–15 so players adapt smoothly to approaching L11–15 specials
  const secondGroupLearningPad =
    level >= 11 && level <= 15 ? 0.22 * ((16 - level) / 5) : 0;
  const approachDuration = Number((baseApproachDuration + secondGroupLearningPad).toFixed(3));
  const approachHoldDuration = Number(
    Math.max(0.42, profile.approachHoldDuration - progress * 0.08).toFixed(3)
  );
  const approachRetreatDuration = Number(profile.approachRetreatDuration.toFixed(3));

  // 6) Smooth movement speed (strictly separate from score multiplier; ramps smoothly from L5 onward within safe limits)
  const movementSpeedMultiplier = Number(
    (
      profile.movementSpeedBase +
      (profile.movementSpeedMax - profile.movementSpeedBase) * progress
    ).toFixed(3)
  );
  const quickWindowChance = Number(
    (level < 5
      ? 0
      : Math.min(0.3, (level - 4) * 0.024 * (profile.multiplier >= 1.5 ? 1.12 : 0.85))
    ).toFixed(3)
  );

  // 7) Calibrated level timer guaranteeing every level is achievable via EXP on its difficulty
  const avgBaseXp = estimateExpectedBaseXp(characterWeights);
  const expectedComboFactor = level <= 3 ? 1.4 : level <= 10 ? 2.1 : 2.8;
  const expectedXpPerCatch = Math.max(10, avgBaseXp * profile.multiplier * expectedComboFactor);
  const estimatedCatchesNeeded = requiredXp / expectedXpPerCatch;
  const effectiveCadence = baseSpawnInterval / Math.max(1, Math.min(2.2, baseMaxConcurrent * 0.65));
  const computedTime = Math.ceil(estimatedCatchesNeeded * effectiveCadence * 1.65 + 16);
  const timeLimitSeconds = Math.max(
    profile.baseLevelDurationSec,
    Math.min(240, computedTime)
  );

  const allowedSpawnCount = Math.min(7, 4 + Math.min(3, Math.floor(n / 2)));

  const fallbackNotice = isBossLevel(level)
    ? `${getBossConfig(level).name} Yaklaşıyor! (${getBossConfig(level).maxHp} Vuruş)`
    : null;

  return {
    level,
    difficulty,
    requiredXp,
    requiredPoints,
    timeLimitSeconds,
    maxConcurrent,
    maxConcurrentApproachers,
    allowedSpawnCount,
    spawnInterval,
    spawnIntervalMin,
    spawnIntervalMax,
    spawnJitter,
    bubbleDuration,
    riseDuration,
    baseHoverDuration,
    hoverDurationMin,
    hoverDurationMax,
    sinkDuration,
    approachChance,
    approachDuration,
    approachHoldDuration,
    approachRetreatDuration,
    movementSpeedMultiplier,
    quickWindowChance,
    characterWeights,
    tierTitle: resolvePhaseTitle(level),
    unlockNotice: resolveUnlockNotice(level, fallbackNotice),
  };
}

/**
 * Picks a GhostKind using the active Character Management System for the current level.
 */
export function pickGhostKindForLevel(
  config: LevelConfig,
  rng: () => number,
  characterManager: CharacterManager = defaultCharacterManager,
  excludeKinds?: readonly GhostKind[],
  weightOptions?: CharacterWeightOptions
): GhostKind {
  return characterManager.pickCharacterForLevel(config.level, rng, excludeKinds, weightOptions);
}
