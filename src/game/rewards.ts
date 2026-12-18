import {
  DEFAULT_DIFFICULTY,
  type DifficultyId,
  getComboMultiplierForStreak,
  getDifficultyMultiplier,
  getDifficultyProfile,
  resolveDifficultyId,
} from './difficulty';
import type { GhostEncounterCategory, GhostKind } from './types';

/** Base EXP earned for catching a standard Normal Ghost (before difficulty & combo multipliers) */
export const NORMAL_GHOST_XP = 10;

/** Signature high Base EXP earned for catching a Bilgin (Scholar) Ghost (before multipliers) */
export const SCHOLAR_GHOST_XP = 60;

/**
 * Centralized Base EXP table per ghost kind (before difficulty & combo multipliers).
 * Calibrated alongside required tap counts, unlock progression, and Level 1–50 EXP targets:
 *   Earned EXP = Math.round(baseXp * difficultyMultiplier * comboMultiplier)
 */
export const GHOST_BASE_XP: Readonly<Record<GhostKind, number>> = {
  normal: NORMAL_GHOST_XP,
  small: 15,
  approacher: 20,
  tall: 25,
  fat: 35,
  prankster: 25,
  wealthy: 30,
  scary: 35,
  fiery: 35,
  scholar: SCHOLAR_GHOST_XP,
  rare: 45,
  angry_boss: 55,
  poison_balloon: 65,
  giant: 75,
  swamp_monster: 500,
};

/** One-time Base EXP reward granted strictly on defeating a milestone Boss */
export const BOSS_DEFEAT_BASE_XP: Readonly<Record<10 | 20 | 30 | 40 | 50, number>> = {
  10: 100,
  20: 200,
  30: 300,
  40: 400,
  50: 500,
};

/** Weighted coin reward range for catching a Zengin (Wealthy) Ghost (50% rebalanced: 0–2 coins, EV 0.60) */
export const WEALTHY_GHOST_COIN_MIN = 0;
export const WEALTHY_GHOST_COIN_MAX = 2;

/**
 * Rebalanced weighted probabilities for Zengin Hayalet coin rewards (50% of previous 1.21 EV -> 0.60 EV):
 * - 0 coins: 50%
 * - 1 coin:  40%
 * - 2 coins: 10%
 * Expected value: 0.60 coins per catch (exact 50% reduction without dropping below zero).
 */
export const WEALTHY_GHOST_COIN_WEIGHTS: readonly {
  readonly coins: 0 | 1 | 2;
  readonly probability: number;
}[] = Object.freeze([
  Object.freeze({ coins: 0, probability: 0.5 }),
  Object.freeze({ coins: 1, probability: 0.4 }),
  Object.freeze({ coins: 2, probability: 0.1 }),
]);

/**
 * Rolls a weighted coin reward (0..2) strictly on a completed Zengin Hayalet catch.
 */
export function rollWealthyGhostCoins(rng: () => number = Math.random): 0 | 1 | 2 {
  const rolled = rng();
  const rawRoll = Number.isFinite(rolled) ? rolled : 0.5;
  const clamped = Math.max(0, Math.min(0.999999, rawRoll));
  let cumulative = 0;
  for (let i = 0; i < WEALTHY_GHOST_COIN_WEIGHTS.length; i++) {
    cumulative += WEALTHY_GHOST_COIN_WEIGHTS[i].probability;
    if (clamped < cumulative) {
      return WEALTHY_GHOST_COIN_WEIGHTS[i].coins;
    }
  }
  return 2;
}

export type NewGhostKind =
  | 'giant'
  | 'scary'
  | 'scholar'
  | 'fiery'
  | 'prankster'
  | 'wealthy';

export const NEW_GHOST_KINDS: readonly NewGhostKind[] = [
  'giant',
  'scary',
  'scholar',
  'fiery',
  'prankster',
  'wealthy',
];

export const NEW_GHOST_UNLOCK_LEVELS: Record<NewGhostKind, number> = {
  scholar: 11,
  scary: 12,
  fiery: 13,
  prankster: 14,
  wealthy: 15,
  giant: 25,
};

/**
 * Distinct Level 15+ Special Rare Ghost encounter parameters.
 * Strictly separate from Boss encounters AND from post-defeat Boss regular returns:
 * - Never spawns before Level 15, never on Boss levels
 * - Requires exact 4 successful taps
 * - Low spawn probability with strict anti-consecutive guard
 * - Noticeably elevated Gold & Life drop chances (never guaranteed)
 */
export const SPECIAL_RARE_UNLOCK_LEVEL = 15;
export const SPECIAL_RARE_REQUIRED_HITS = 4;
export const SPECIAL_RARE_SPAWN_CHANCE = 0.045;
export const SPECIAL_RARE_BASE_POINTS = 55;
export const SPECIAL_RARE_BASE_XP = 50;

export interface SpecialDropProfile {
  readonly lifeChance: number;
  readonly goldBaseChance: number;
  readonly goldAmount: number;
}

export const SPECIAL_RARE_DROP_RATES: Readonly<SpecialDropProfile> = Object.freeze({
  lifeChance: 0.025, // 2.5% (untouched)
  goldBaseChance: 0.05, // 5% base (50% of previous 10%; scales by level up to 12.5% hard cap)
  goldAmount: 2,
});

/**
 * Elevated (yet non-guaranteed) Gold & Life drop rates for defeated milestone Bosses
 * returning in regular encounters at Levels 15+, 25+, 35+, 45+ (Gold chance halved 50%).
 */
export const DEFEATED_BOSS_REGULAR_DROP_RATES: Readonly<
  Partial<Record<GhostKind, SpecialDropProfile>>
> = Object.freeze({
  rare: Object.freeze({ lifeChance: 0.015, goldBaseChance: 0.035, goldAmount: 2 }),
  giant: Object.freeze({ lifeChance: 0.018, goldBaseChance: 0.04, goldAmount: 2 }),
  angry_boss: Object.freeze({ lifeChance: 0.02, goldBaseChance: 0.045, goldAmount: 3 }),
  poison_balloon: Object.freeze({ lifeChance: 0.022, goldBaseChance: 0.05, goldAmount: 3 }),
});

export interface NewGhostCatchCounts {
  giant: number;
  scary: number;
  scholar: number;
  fiery: number;
  prankster: number;
  wealthy: number;
}

export interface ExpGainCalculation {
  baseXp: number;
  difficulty: DifficultyId;
  difficultyLabel: string;
  difficultyMultiplier: number;
  comboMultiplier: number;
  earnedXp: number;
}

export interface CatchReward {
  xp: number;
  coins: number;
  expBreakdown: ExpGainCalculation;
}

export function isNewGhostKind(kind: GhostKind): kind is NewGhostKind {
  return (
    kind === 'giant' ||
    kind === 'scary' ||
    kind === 'scholar' ||
    kind === 'fiery' ||
    kind === 'prankster' ||
    kind === 'wealthy'
  );
}

export function createEmptyNewGhostCounts(): NewGhostCatchCounts {
  return {
    giant: 0,
    scary: 0,
    scholar: 0,
    fiery: 0,
    prankster: 0,
    wealthy: 0,
  };
}

export function sumNewGhostCounts(counts: Partial<NewGhostCatchCounts>): number {
  return (
    Math.max(0, Math.floor(counts.giant ?? 0)) +
    Math.max(0, Math.floor(counts.scary ?? 0)) +
    Math.max(0, Math.floor(counts.scholar ?? 0)) +
    Math.max(0, Math.floor(counts.fiery ?? 0)) +
    Math.max(0, Math.floor(counts.prankster ?? 0)) +
    Math.max(0, Math.floor(counts.wealthy ?? 0))
  );
}

export function mergeNewGhostCounts(
  base: NewGhostCatchCounts,
  delta: Partial<NewGhostCatchCounts>
): NewGhostCatchCounts {
  return {
    giant: base.giant + Math.max(0, Math.floor(delta.giant ?? 0)),
    scary: base.scary + Math.max(0, Math.floor(delta.scary ?? 0)),
    scholar: base.scholar + Math.max(0, Math.floor(delta.scholar ?? 0)),
    fiery: base.fiery + Math.max(0, Math.floor(delta.fiery ?? 0)),
    prankster: base.prankster + Math.max(0, Math.floor(delta.prankster ?? 0)),
    wealthy: base.wealthy + Math.max(0, Math.floor(delta.wealthy ?? 0)),
  };
}

export function getGhostBaseXp(kind: GhostKind): number {
  return GHOST_BASE_XP[kind] ?? NORMAL_GHOST_XP;
}

export function getBossDefeatBaseXp(level: number): number {
  const safeLevel = Math.max(10, Math.floor(level));
  if (safeLevel === 10 || safeLevel === 20 || safeLevel === 30 || safeLevel === 40 || safeLevel === 50) {
    return BOSS_DEFEAT_BASE_XP[safeLevel];
  }
  const tier = Math.max(1, Math.min(5, Math.floor(safeLevel / 10)));
  return tier * 100;
}

/**
 * Single centralized EXP formula applying difficulty and combo multipliers strictly ONCE:
 *   EarnedEXP = Math.round(BaseGhostEXP * DifficultyMultiplier * ComboMultiplier)
 */
export function calculateExpWithMultipliers(
  baseXp: number,
  difficulty: DifficultyId = DEFAULT_DIFFICULTY,
  streak = 0
): ExpGainCalculation {
  const safeBase = Math.max(0, Number.isFinite(baseXp) ? baseXp : 0);
  const profile = getDifficultyProfile(difficulty);
  const difficultyMultiplier = profile.multiplier;
  const comboMultiplier = getComboMultiplierForStreak(streak);
  const earnedXp = Math.max(0, Math.round(safeBase * difficultyMultiplier * comboMultiplier));
  return {
    baseXp: safeBase,
    difficulty: profile.id,
    difficultyLabel: profile.label,
    difficultyMultiplier,
    comboMultiplier,
    earnedXp,
  };
}

export function calculateGhostExpGain(
  kind: GhostKind,
  difficulty: DifficultyId = DEFAULT_DIFFICULTY,
  streak = 0
): ExpGainCalculation {
  return calculateExpWithMultipliers(getGhostBaseXp(kind), difficulty, streak);
}

export function calculateBossExpGain(
  level: number,
  difficulty: DifficultyId = DEFAULT_DIFFICULTY,
  streak = 0
): ExpGainCalculation {
  return calculateExpWithMultipliers(getBossDefeatBaseXp(level), difficulty, streak);
}

/**
 * Single centralized reward calculation for EXP and Coins on ghost catch.
 * - EXP applies BaseGhostEXP * DifficultyMultiplier * ComboMultiplier strictly once.
 *   (Defaults to Bebek x1 and Combo x1 when difficulty/streak are omitted.)
 * - Coins are completely independent of score, difficulty, and EXP:
 *     Zengin Hayalet ('wealthy') -> weighted integer 1..4 coins (55% / 27% / 13% / 5%)
 *     All other ghosts           -> 0 coins
 */
export function calculateGhostCatchRewards(
  kind: GhostKind,
  rng: () => number = Math.random,
  difficulty: DifficultyId = 'very_easy',
  streak = 0,
  options?: { isHelperAutoCatch?: boolean }
): CatchReward {
  const expBreakdown = calculateGhostExpGain(kind, difficulty, streak);
  // Stage 5B rule: Helper ghost automatic catches NEVER generate gold.
  if (options?.isHelperAutoCatch) {
    return { xp: expBreakdown.earnedXp, coins: 0, expBreakdown };
  }
  if (kind === 'wealthy') {
    const coins = rollWealthyGhostCoins(rng);
    return { xp: expBreakdown.earnedXp, coins, expBreakdown };
  }
  return { xp: expBreakdown.earnedXp, coins: 0, expBreakdown };
}

/**
 * Baseline minimum EXP helper (Bebek x1, Combo x1) for backwards-compatible callers.
 */
export function computeExpectedRunXp(caughtCount: number, scholarCaught: number): number {
  const safeCaught = Math.max(0, Math.floor(caughtCount));
  const safeScholar = Math.max(0, Math.min(safeCaught, Math.floor(scholarCaught)));
  return (safeCaught - safeScholar) * NORMAL_GHOST_XP + safeScholar * SCHOLAR_GHOST_XP;
}

/**
 * Computes valid [minXp, maxXp] anti-cheat bounds for a completed run given its
 * difficulty, catches, scholar catches, and Boss tiers reached.
 */
export function computeRunXpBounds(
  caughtCount: number,
  scholarCaught: number,
  difficulty: DifficultyId = DEFAULT_DIFFICULTY,
  levelReached = 1
): { minXp: number; maxXp: number } {
  const safeCaught = Math.max(0, Math.floor(caughtCount));
  const safeScholar = Math.max(0, Math.min(safeCaught, Math.floor(scholarCaught)));
  const diffMult = getDifficultyMultiplier(difficulty);
  if (safeCaught === 0) {
    return { minXp: 0, maxXp: 0 };
  }
  // Minimum possible EXP: every non-scholar ghost is Normal (10 base), combo x1
  const minPerNormal = Math.round(NORMAL_GHOST_XP * diffMult * 1);
  const minPerScholar = Math.round(SCHOLAR_GHOST_XP * diffMult * 1);
  const minXp = (safeCaught - safeScholar) * minPerNormal + safeScholar * minPerScholar;

  // Maximum possible EXP: highest regular ghost base (75) * diffMult * max combo (x5) + milestone Boss XP bonuses
  const bossTiers = Math.min(5, Math.floor(Math.max(1, Math.floor(levelReached)) / 10));
  let maxBossBonus = 0;
  for (let t = 1; t <= bossTiers; t++) {
    maxBossBonus += Math.ceil(t * 100 * diffMult * 5);
  }
  const maxPerRegular = Math.ceil(75 * diffMult * 5);
  const maxXp = safeCaught * maxPerRegular + maxBossBonus + 50;
  return { minXp, maxXp };
}

/**
 * Very rare Life Drop base probabilities per successful final capture.
 * Completely independent of difficulty multiplier and never rolled on partial taps or misses.
 */
export const LIFE_DROP_RATES: Readonly<Record<GhostKind, number>> = {
  normal: 0.0015, // 0.15%
  small: 0.001, // 0.10%
  tall: 0.0015, // 0.15%
  fat: 0.002, // 0.20%
  approacher: 0.001, // 0.10%
  rare: 0.005, // 0.50%
  giant: 0.0035, // 0.35%
  scary: 0.002, // 0.20%
  scholar: 0.002, // 0.20%
  fiery: 0.0015, // 0.15%
  prankster: 0.0025, // 0.25%
  wealthy: 0.002, // 0.20%
  angry_boss: 0.006, // 0.60%
  poison_balloon: 0.007, // 0.70%
  swamp_monster: 0.008, // 0.80%
};

/**
 * Rare Gold Drop base probabilities per successful final capture at Levels 1-5 (50% of previous rates).
 * Scaled gradually by level and strictly capped at GOLD_DROP_MAX_CAP (12.5%).
 * Completely independent of difficulty multiplier.
 */
export const GOLD_DROP_BASE_RATES: Readonly<Record<GhostKind, number>> = {
  normal: 0.004, // 0.4% (was 0.8%)
  small: 0.003, // 0.3% (was 0.6%)
  tall: 0.005, // 0.5% (was 1.0%)
  fat: 0.006, // 0.6% (was 1.2%)
  approacher: 0.004, // 0.4% (was 0.8%)
  rare: 0.0175, // 1.75% (was 3.5%)
  giant: 0.0125, // 1.25% (was 2.5%)
  scary: 0.006, // 0.6% (was 1.2%)
  scholar: 0.008, // 0.8% (was 1.6%)
  fiery: 0.007, // 0.7% (was 1.4%)
  prankster: 0.008, // 0.8% (was 1.6%)
  wealthy: 0.0275, // 2.75% (was 5.5%)
  angry_boss: 0.02, // 2.0% (was 4.0%)
  poison_balloon: 0.0225, // 2.25% (was 4.5%)
  swamp_monster: 0.025, // 2.5% (was 5.0%)
};

/** Hard upper cap (12.5%, halved from 25%) for any effective Gold Drop probability at any level */
export const GOLD_DROP_MAX_CAP = 0.125;

/** Coin value granted when tapping a spawned Gold Drop collectible */
export const GOLD_DROP_COIN_VALUES: Readonly<Record<GhostKind, number>> = {
  normal: 1,
  small: 1,
  tall: 1,
  fat: 1,
  approacher: 1,
  rare: 2,
  giant: 2,
  scary: 1,
  scholar: 1,
  fiery: 1,
  prankster: 1,
  wealthy: 2,
  angry_boss: 3,
  poison_balloon: 3,
  swamp_monster: 4,
};

/**
 * Exact on-screen visibility duration (seconds) for tap-to-collect swamp drops
 * (gold, life, and any other reward drop) scaled by difficulty:
 * - Bebek (very_easy): 15s
 * - Çocuk (easy):      12s
 * - Ergen (normal):    10s
 * - Yetişkin (hard):    8s
 * - Usta (master):      5s
 */
export const SWAMP_DROP_LIFETIME_BY_DIFFICULTY: Readonly<Record<DifficultyId, number>> =
  Object.freeze({
    very_easy: 15,
    easy: 12,
    normal: 10,
    hard: 8,
    master: 5,
  });

/** Default swamp visibility duration for tap-to-collect Life & Gold drops (Ergen / normal = 10s) */
export const SWAMP_DROP_LIFETIME_SEC = SWAMP_DROP_LIFETIME_BY_DIFFICULTY.normal;

/** Returns exact drop on-screen lifetime in seconds for the given difficulty */
export function getSwampDropLifetimeSec(
  difficulty: DifficultyId = DEFAULT_DIFFICULTY
): number {
  const safeDiff = resolveDifficultyId(difficulty);
  return SWAMP_DROP_LIFETIME_BY_DIFFICULTY[safeDiff] ?? SWAMP_DROP_LIFETIME_SEC;
}

export function getLifeDropRate(
  kind: GhostKind,
  encounterCategory: GhostEncounterCategory = 'standard'
): number {
  if (encounterCategory === 'rare_special') {
    return SPECIAL_RARE_DROP_RATES.lifeChance;
  }
  if (encounterCategory === 'defeated_boss') {
    const bossDrop = DEFEATED_BOSS_REGULAR_DROP_RATES[kind];
    if (bossDrop) return bossDrop.lifeChance;
  }
  return LIFE_DROP_RATES[kind] ?? LIFE_DROP_RATES.normal;
}

/**
 * Gradual level multiplier for Gold Drop chances:
 * - Level 1-5:   1.0x
 * - Level 6-10:  1.2x
 * - Level 11-15: 1.4x
 * - Level 16-20: 1.6x
 * - Level 21-30: 1.8x
 * - Level 31+:   2.0x
 */
export function getGoldDropLevelMultiplier(level: number): number {
  const safeLevel = Math.max(1, Math.floor(Number.isFinite(level) ? level : 1));
  if (safeLevel >= 31) return 2.0;
  if (safeLevel >= 21) return 1.8;
  if (safeLevel >= 16) return 1.6;
  if (safeLevel >= 11) return 1.4;
  if (safeLevel >= 6) return 1.2;
  return 1.0;
}

/**
 * Computes effective Gold Drop probability for a ghost type at the given level.
 * Strictly capped at 25% (GOLD_DROP_MAX_CAP) and independent of difficulty.
 */
export function getEffectiveGoldDropRate(
  kind: GhostKind,
  level: number,
  encounterCategory: GhostEncounterCategory = 'standard'
): number {
  let base = GOLD_DROP_BASE_RATES[kind] ?? GOLD_DROP_BASE_RATES.normal;
  if (encounterCategory === 'rare_special') {
    base = SPECIAL_RARE_DROP_RATES.goldBaseChance;
  } else if (encounterCategory === 'defeated_boss') {
    const bossDrop = DEFEATED_BOSS_REGULAR_DROP_RATES[kind];
    if (bossDrop) base = bossDrop.goldBaseChance;
  }
  const scaled = base * getGoldDropLevelMultiplier(level);
  return Math.min(GOLD_DROP_MAX_CAP, Number(scaled.toFixed(6)));
}

export function getGoldDropAmount(
  kind: GhostKind,
  encounterCategory: GhostEncounterCategory = 'standard'
): number {
  if (encounterCategory === 'rare_special') {
    return SPECIAL_RARE_DROP_RATES.goldAmount;
  }
  if (encounterCategory === 'defeated_boss') {
    const bossDrop = DEFEATED_BOSS_REGULAR_DROP_RATES[kind];
    if (bossDrop) return bossDrop.goldAmount;
  }
  return GOLD_DROP_COIN_VALUES[kind] ?? 1;
}

export interface CaptureDropRollResult {
  spawnLife: boolean;
  spawnGold: boolean;
  goldAmount: number;
  lifeChance: number;
  goldChance: number;
}

/**
 * Rolls rare tap-to-collect Life and Gold drops once upon a successful final ghost capture.
 * Independent rolls: a single capture uses two separate rng() draws.
 */
export function rollCaptureDrops(
  kind: GhostKind,
  level: number,
  rng: () => number = Math.random,
  encounterCategory: GhostEncounterCategory = 'standard',
  options?: { isHelperAutoCatch?: boolean }
): CaptureDropRollResult {
  const lifeChance = getLifeDropRate(kind, encounterCategory);
  // Stage 5B rule: Helper ghost automatic catches NEVER spawn gold drops.
  const helperNoGold = Boolean(options?.isHelperAutoCatch);
  const goldChance = helperNoGold ? 0 : getEffectiveGoldDropRate(kind, level, encounterCategory);
  const rawLife = rng();
  const rawGold = rng();
  const lifeRoll = Number.isFinite(rawLife) ? rawLife : 1;
  const goldRoll = Number.isFinite(rawGold) ? rawGold : 1;
  const spawnLife = lifeRoll >= 0 && lifeRoll < lifeChance;
  const spawnGold = !helperNoGold && goldRoll >= 0 && goldRoll < goldChance;
  return {
    spawnLife,
    spawnGold,
    goldAmount: spawnGold ? getGoldDropAmount(kind, encounterCategory) : 0,
    lifeChance,
    goldChance,
  };
}

