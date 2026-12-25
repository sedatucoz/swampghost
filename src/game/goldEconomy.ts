import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_ORDER,
  type DifficultyId,
  getDifficultyProfile,
  resolveDifficultyId,
} from './difficulty';
import {
  estimateExpectedBaseXp,
  getLevelConfig,
  MAX_PLAYABLE_RELEASE_LEVEL,
} from './levels';
import {
  getEffectiveGoldDropRate,
  getGoldDropAmount,
  WEALTHY_GHOST_COIN_WEIGHTS,
} from './rewards';
import { SHOP_MULTI_BUY_CONFIG } from './economyConfig';
import {
  ABILITY_IDS,
  ABILITY_MAX_CHARGES,
  type AbilityChargesMap,
  type AbilityId,
  createEmptyAbilityCharges,
  getAbilityDefinition,
  isAbilityId,
  normalizeAbilityCharges,
} from './abilities';
import {
  type CatalogHelperDefinition,
  type CatalogHelperId,
  clampCatalogHelperEvolutionLevel,
  clampDragonEvolutionLevel,
  DRAGON_EVOLUTION_STAGES,
  DRAGON_HELPER_ID,
  DRAGON_MAX_EVOLUTION_LEVEL,
  DRAGON_STARTER_PACK_CONFIG,
  type DragonEvolutionLevel,
  type DragonUpgradeStage,
  evaluateShopPurchaseLock,
  getCatalogHelperDefinition,
  getSortedCatalogHelpers,
  isCatalogHelperId,
  isCatalogHelperPremiumPackOnly,
} from './economyConfig';
import {
  type AccessorySubgroup,
  getHelperUpgradeCost,
  getShopCatalogItem,
  HELPER_MAX_LEVEL,
  type ShopCatalogItem,
} from './shopCatalog';
import {
  type HelperId,
  isHelperId,
  isPhoenixHelperId,
  PHOENIX_BONUS_EACH_ABILITY_COUNT,
  PHOENIX_BONUS_GOLD_AMOUNT,
  PHOENIX_HELPER_ID,
  syncPermanentCatalogHelperUnlocks,
} from './helperCompanion';
import type { GhostKind } from './types';

// ============================================================================
// Swamp Ghost Shared Gold Economy & Atomic Wallet Ledger (Stage 5)
// ============================================================================

export const GOLD_WALLET_STORAGE_KEY = 'swamp_ghost_gold_wallet_v1';
export const MAX_GOLD_HISTORY_ENTRIES = 60;
export const MAX_CLAIMED_REWARD_KEYS = 400;

export type GoldSourceKind =
  | 'normal_ghost'
  | 'boss_reward'
  | 'level_clear'
  | 'daily_quest'
  | 'achievement'
  | 'treasure_chest'
  | 'daily_login'
  | 'level_milestone'
  | 'rewarded_ad'
  | 'google_play_purchase'
  | 'shop_purchase'
  | 'legacy_balance';

export const GOLD_SOURCE_LABELS: Readonly<Record<GoldSourceKind, string>> = Object.freeze({
  normal_ghost: 'Hayalet Ödülü',
  boss_reward: 'Boss Ödülü',
  level_clear: 'Bölüm Başarısı',
  daily_quest: 'Günlük Görev',
  achievement: 'Başarım',
  treasure_chest: 'Hazine Sandığı',
  daily_login: 'Günlük Giriş',
  level_milestone: 'Seviye Kilometre Taşı',
  rewarded_ad: 'Ödüllü Reklam',
  google_play_purchase: 'Google Play Alımı',
  shop_purchase: 'Mağaza Alımı',
  legacy_balance: 'Mevcut Bakiye',
});

export interface GoldTransactionEntry {
  readonly id: string;
  readonly timestampMs: number;
  readonly type: 'earn' | 'spend';
  readonly source: GoldSourceKind;
  readonly amount: number;
  readonly balanceAfter: number;
  readonly label: string;
  readonly difficulty?: DifficultyId;
  readonly itemId?: string;
}

export interface DailyLoginState {
  /** YYYY-MM-DD of the most recent daily login claim */
  readonly lastClaimDate: string | null;
  /** 1..7 day index of the most recent claim (0 when never claimed) */
  readonly streakDay: number;
  readonly totalClaims: number;
}

export interface DifficultyInventorySlice {
  /** Consumable charge inventory (0..9) for each of the 5 Active Abilities on this difficulty */
  readonly abilityCharges: AbilityChargesMap;
  /** Helper Ghost IDs owned strictly on this difficulty */
  readonly ownedHelperIds: readonly string[];
  /** Upgrade level (1..5) for each Helper Ghost owned strictly on this difficulty */
  readonly helperLevels: Readonly<Record<string, number>>;
  /** Currently equipped Helper Ghost ID (or null) strictly on this difficulty */
  readonly equippedHelperId: string | null;
  /** Persistent player ON/OFF toggle for the active helper ghost on this difficulty */
  readonly helperEnabled: boolean;
  /** Permanently revealed/unlocked catalog helper silhouettes strictly on this difficulty */
  readonly unlockedCatalogHelperIds: readonly string[];
}

export interface GoldWalletState {
  readonly version: 1;
  /** Shared live gold balance across all 5 difficulties */
  readonly balance: number;
  /** Lifetime cumulative gold earned */
  readonly totalEarned: number;
  /** Lifetime cumulative gold spent in the shop */
  readonly totalSpent: number;
  /** Permanently owned shop item IDs (helpers reflect activeDifficulty; effects shared) */
  readonly ownedItemIds: readonly string[];
  /** Effective consumable charge inventory (0..9) for activeDifficulty = difficultyEarned + sharedPurchased */
  readonly abilityCharges: AbilityChargesMap;
  /** Gold-purchased consumable ability charges (0..9) shared globally across ALL difficulties */
  readonly sharedPurchasedAbilityCharges?: AbilityChargesMap;
  /** Upgrade level (1..5) for each owned Helper Ghost on activeDifficulty */
  readonly helperLevels: Readonly<Record<string, number>>;
  /** Currently selected Helper Ghost ID (or null) on activeDifficulty — strictly at most 1 active helper */
  readonly equippedHelperId: string | null;
  /** Persistent player ON/OFF toggle for the active helper ghost on activeDifficulty (defaults to true) */
  readonly helperEnabled?: boolean;
  /** Legacy field preserved empty for save-data compatibility (wearable accessories removed) */
  readonly equippedAccessories: Readonly<Partial<Record<AccessorySubgroup, string>>>;
  /** Currently selected Catch & Motion Effect ID (or null) */
  readonly equippedEffectId: string | null;
  /** Recent gold transactions (newest first, capped at MAX_GOLD_HISTORY_ENTRIES) */
  readonly history: readonly GoldTransactionEntry[];
  /** Idempotent keys preventing double-crediting or double-spending */
  readonly claimedRewardKeys: readonly string[];
  /** Highest stars rewarded per difficulty & level (format: `${diff}:${level}`) for anti-farming star-delta logic */
  readonly rewardedLevelStars: Readonly<Record<string, 0 | 1 | 2 | 3>>;
  /** Permanently revealed/unlocked catalog helper silhouettes for activeDifficulty */
  readonly unlockedCatalogHelperIds?: readonly string[];
  /** Active difficulty whose isolated inventory & helper progression is projected onto top-level fields */
  readonly activeDifficulty?: DifficultyId;
  /** Isolated per-difficulty earned inventories & helper progression across all 5 difficulties */
  readonly difficultyInventories?: Readonly<Record<DifficultyId, DifficultyInventorySlice>>;
  /** Daily login streak & last claimed date */
  readonly dailyLogin: DailyLoginState;
}

export interface WalletStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

// ============================================================================
// Proportional Difficulty Gold Scaling & Non-Inflating Reward Schedules
// ============================================================================

/**
 * Balanced difficulty gold reward multipliers for structured rewards
 * (level clears, Boss defeats, milestones).
 * Rebalanced across all 5 difficulties so total Level 1–20 gold climbs smoothly
 * within a ~20–30% Bebek -> Usta spread (eliminating any 4x cliff) while keeping
 * EXP rewards, EXP multipliers, and level-up targets completely untouched.
 */
export const DIFFICULTY_GOLD_REWARD_MULTIPLIER: Readonly<Record<DifficultyId, number>> =
  Object.freeze({
    very_easy: 1.0, // Bebek
    easy: 1.54, // Çocuk
    normal: 1.9, // Ergen
    hard: 2.28, // Yetişkin
    master: 2.68, // Usta
  });

export function getDifficultyGoldMultiplier(difficulty: DifficultyId): number {
  const safe = resolveDifficultyId(difficulty);
  return DIFFICULTY_GOLD_REWARD_MULTIPLIER[safe] ?? 1.0;
}

/**
 * Gameplay Gold reward scale factor (50% of previous baseline — 2x harder to earn Gold via gameplay).
 * Applied strictly ONCE inside calculateLevelClearGold; other base tables below already store halved values
 * to guarantee zero double-reduction.
 */
export const GAMEPLAY_GOLD_REWARD_SCALE = 0.5;

/**
 * Base first-clear gold rewards for non-Boss levels by map zone and stars earned (pre-scale reference).
 * On replay, only positive star upgrades grant the delta — preventing infinite L1 farming.
 */
export const LEVEL_CLEAR_BASE_GOLD_BY_STAR = Object.freeze({
  map1: Object.freeze({ 1: 1, 2: 1, 3: 2 }), // Levels 1-9
  map2: Object.freeze({ 1: 1, 2: 2, 3: 3 }), // Levels 11-19
  map3Plus: Object.freeze({ 1: 2, 2: 3, 3: 5 }), // Future Levels 21+
});

/**
 * Base Boss defeat gold rewards (50% rebalanced; replaces regular level-clear on Boss levels; never stacks).
 * First defeat grants full Boss bounty; subsequent replays grant a small repeat bonus.
 */
export const BOSS_FIRST_CLEAR_BASE_GOLD: Readonly<Record<number, number>> = Object.freeze({
  10: 8,
  20: 14,
  30: 20,
  40: 28,
  50: 36,
});

export const BOSS_REPEAT_CLEAR_BASE_GOLD: Readonly<Record<number, number>> = Object.freeze({
  10: 1,
  20: 2,
  30: 3,
  40: 4,
  50: 5,
});

/**
 * One-time per-difficulty Level Milestone gold rewards (50% rebalanced; Levels 5, 10, 15, 20).
 */
export const LEVEL_MILESTONE_BASE_GOLD: Readonly<Record<number, number>> = Object.freeze({
  5: 3,
  10: 5,
  15: 7,
  20: 11,
});

/**
 * 7-day repeating Daily Login gold schedule (50% rebalanced: 78 -> 40 gold/week).
 */
export const DAILY_LOGIN_GOLD_SCHEDULE: readonly number[] = Object.freeze([
  3, // Gün 1 (was 5)
  3, // Gün 2 (was 6)
  4, // Gün 3 (was 8)
  5, // Gün 4 (was 10)
  6, // Gün 5 (was 12)
  8, // Gün 6 (was 15)
  11, // Gün 7 (was 22)
]);

/**
 * Rebalanced Daily Quest gold tiers (50% of previous values).
 */
export const DAILY_QUEST_GOLD_REWARDS = Object.freeze({
  easy: 3,
  medium: 4,
  hard: 7,
});

/**
 * Rebalanced Achievement gold tiers (50% of previous values, one-time claims).
 */
export const ACHIEVEMENT_GOLD_REWARDS = Object.freeze({
  bronze: 6,
  silver: 9,
  gold: 15,
  master: 23,
});

/**
 * Rebalanced Treasure Chest gold ranges (50% of previous values: Normal 1-3, Gold 2-3, Special 8-13).
 */
export const TREASURE_CHEST_GOLD_RANGES = Object.freeze({
  bronze: Object.freeze({ min: 1, max: 3 }),
  silver: Object.freeze({ min: 2, max: 3 }),
  gold: Object.freeze({ min: 8, max: 13 }),
});

export function calculateLevelClearGold(
  level: number,
  starsEarned: 1 | 2 | 3,
  difficulty: DifficultyId,
  previousBestStars: 0 | 1 | 2 | 3 = 0
): number {
  const safeLevel = Math.max(1, Math.floor(level));
  // Boss levels use Boss reward instead of level-clear reward (anti-stacking)
  if (safeLevel % 10 === 0) return 0;

  const zoneTable =
    safeLevel <= 10
      ? LEVEL_CLEAR_BASE_GOLD_BY_STAR.map1
      : safeLevel <= 20
      ? LEVEL_CLEAR_BASE_GOLD_BY_STAR.map2
      : LEVEL_CLEAR_BASE_GOLD_BY_STAR.map3Plus;

  const mult = getDifficultyGoldMultiplier(difficulty);
  const targetGold = Math.max(1, Math.round(zoneTable[starsEarned] * mult * GAMEPLAY_GOLD_REWARD_SCALE));
  const prevGold =
    previousBestStars === 1 || previousBestStars === 2 || previousBestStars === 3
      ? Math.max(1, Math.round(zoneTable[previousBestStars] * mult * GAMEPLAY_GOLD_REWARD_SCALE))
      : 0;

  return Math.max(0, targetGold - prevGold);
}

export function calculateBossDefeatGold(
  bossLevel: number,
  difficulty: DifficultyId,
  isFirstDefeat: boolean
): number {
  const safeLevel = Math.max(10, Math.floor(bossLevel));
  if (safeLevel % 10 !== 0) return 0;
  const table = isFirstDefeat ? BOSS_FIRST_CLEAR_BASE_GOLD : BOSS_REPEAT_CLEAR_BASE_GOLD;
  const base = table[safeLevel] ?? Math.round((safeLevel / 10) * (isFirstDefeat ? 10 : 2));
  return Math.max(1, Math.round(base * getDifficultyGoldMultiplier(difficulty)));
}

export function calculateLevelMilestoneGold(
  level: number,
  difficulty: DifficultyId
): number {
  const base = LEVEL_MILESTONE_BASE_GOLD[Math.floor(level)];
  if (!base) return 0;
  return Math.max(1, Math.round(base * getDifficultyGoldMultiplier(difficulty)));
}

// ============================================================================
// Wallet Creation, Normalization & Atomic Persistence
// ============================================================================

export function isHelperOwnedItemId(itemId: string): boolean {
  return (
    isPhoenixHelperId(itemId) ||
    isCatalogHelperId(itemId) ||
    isHelperId(itemId) ||
    getShopCatalogItem(itemId)?.category === 'helper'
  );
}

export function createEmptyDifficultyInventorySlice(): DifficultyInventorySlice {
  return {
    abilityCharges: createEmptyAbilityCharges(),
    ownedHelperIds: [],
    helperLevels: {},
    equippedHelperId: null,
    helperEnabled: true,
    unlockedCatalogHelperIds: [],
  };
}

function normalizeDifficultyInventorySlice(raw: unknown): DifficultyInventorySlice {
  if (!raw || typeof raw !== 'object') {
    return createEmptyDifficultyInventorySlice();
  }
  const obj = raw as Record<string, unknown>;
  const ownedHelperSet = new Set<string>();
  const rawHelpers = Array.isArray(obj.ownedHelperIds) ? obj.ownedHelperIds : [];
  for (const id of rawHelpers) {
    if (typeof id === 'string' && id.length > 0 && id.length <= 64 && isHelperOwnedItemId(id)) {
      ownedHelperSet.add(id);
    }
  }
  const ownedHelperIds = Array.from(ownedHelperSet);

  const helperLevels: Record<string, number> = {};
  const rawLevels =
    obj.helperLevels && typeof obj.helperLevels === 'object'
      ? (obj.helperLevels as Record<string, unknown>)
      : {};
  for (const id of ownedHelperIds) {
    if (id === DRAGON_HELPER_ID) {
      helperLevels[id] = clampDragonEvolutionLevel(Number(rawLevels[id]) || 1);
      continue;
    }
    if (isPhoenixHelperId(id)) {
      helperLevels[id] = 1;
      continue;
    }
    if (isCatalogHelperId(id)) {
      helperLevels[id] = clampCatalogHelperEvolutionLevel(Number(rawLevels[id]) || 1);
      continue;
    }
    const parsedLv = Math.floor(Number(rawLevels[id]) || 1);
    helperLevels[id] = Math.max(1, Math.min(HELPER_MAX_LEVEL, parsedLv));
  }

  const equippedHelperId =
    typeof obj.equippedHelperId === 'string' && ownedHelperSet.has(obj.equippedHelperId)
      ? obj.equippedHelperId
      : null;

  const helperEnabled = typeof obj.helperEnabled === 'boolean' ? obj.helperEnabled : true;

  const rawUnlocked = Array.isArray(obj.unlockedCatalogHelperIds)
    ? obj.unlockedCatalogHelperIds.filter((id): id is string => typeof id === 'string')
    : [];
  const unlockedCatalogHelperIds = syncPermanentCatalogHelperUnlocks(
    rawUnlocked,
    1,
    ownedHelperIds
  );

  return {
    abilityCharges: normalizeAbilityCharges(obj.abilityCharges),
    ownedHelperIds,
    helperLevels,
    equippedHelperId,
    helperEnabled,
    unlockedCatalogHelperIds,
  };
}

function createEmptyDifficultyInventoriesMap(): Record<DifficultyId, DifficultyInventorySlice> {
  const map = {} as Record<DifficultyId, DifficultyInventorySlice>;
  for (const diff of DIFFICULTY_ORDER) {
    map[diff] = createEmptyDifficultyInventorySlice();
  }
  return map;
}

export type AbilityOwnershipScope = 'difficulty_earned' | 'shared_purchased';

export interface AbilityChargeBreakdown {
  readonly total: number;
  readonly difficultyEarned: number;
  readonly sharedPurchased: number;
}

export function computeEffectiveAbilityCharges(
  difficultyEarned: AbilityChargesMap,
  sharedPurchased: AbilityChargesMap
): AbilityChargesMap {
  const result = createEmptyAbilityCharges() as Record<AbilityId, number>;
  for (const id of ABILITY_IDS) {
    const earned = Math.max(0, Math.floor(difficultyEarned[id] ?? 0));
    const shared = Math.max(0, Math.floor(sharedPurchased[id] ?? 0));
    result[id] = Math.min(ABILITY_MAX_CHARGES, earned + shared);
  }
  return result;
}

export function getAbilityChargeBreakdown(
  wallet: GoldWalletState,
  abilityId: AbilityId
): AbilityChargeBreakdown {
  const activeDiff = resolveDifficultyId(wallet.activeDifficulty ?? DEFAULT_DIFFICULTY);
  const sharedMap = normalizeAbilityCharges(wallet.sharedPurchasedAbilityCharges);
  const sharedPurchased = sharedMap[abilityId] ?? 0;
  const existingSlice = wallet.difficultyInventories?.[activeDiff];
  const rawEarned = existingSlice
    ? normalizeAbilityCharges(existingSlice.abilityCharges)[abilityId] ?? 0
    : Math.max(0, (wallet.abilityCharges[abilityId] ?? 0) - sharedPurchased);
  const total = Math.min(ABILITY_MAX_CHARGES, rawEarned + sharedPurchased);
  return {
    total,
    difficultyEarned: rawEarned,
    sharedPurchased,
  };
}

/**
 * Extracts the active difficulty's isolated earned inventory & helper snapshot from the wallet
 * and writes it back into `difficultyInventories[activeDifficulty]`, while keeping
 * `sharedPurchasedAbilityCharges` globally shared and projecting `abilityCharges` = earned + shared.
 */
export function syncActiveDifficultySlice(
  wallet: GoldWalletState,
  options?: {
    readonly earnedAbilityCharges?: AbilityChargesMap;
  }
): GoldWalletState {
  const activeDiff = resolveDifficultyId(wallet.activeDifficulty ?? DEFAULT_DIFFICULTY);
  const ownedHelperIds = wallet.ownedItemIds.filter((id) => isHelperOwnedItemId(id));
  const sharedPurchased = normalizeAbilityCharges(wallet.sharedPurchasedAbilityCharges);
  const existingSlice = wallet.difficultyInventories?.[activeDiff]
    ? normalizeDifficultyInventorySlice(wallet.difficultyInventories[activeDiff])
    : null;

  let resolvedEarned: AbilityChargesMap;
  if (options?.earnedAbilityCharges) {
    resolvedEarned = normalizeAbilityCharges(options.earnedAbilityCharges);
  } else if (existingSlice) {
    const projectedFromExisting = computeEffectiveAbilityCharges(
      existingSlice.abilityCharges,
      sharedPurchased
    );
    const derived = createEmptyAbilityCharges() as Record<AbilityId, number>;
    for (const id of ABILITY_IDS) {
      const currentTop = Math.max(0, Math.floor(wallet.abilityCharges[id] ?? 0));
      if (currentTop === projectedFromExisting[id]) {
        derived[id] = existingSlice.abilityCharges[id] ?? 0;
      } else {
        derived[id] = Math.min(
          ABILITY_MAX_CHARGES,
          Math.max(0, currentTop - (sharedPurchased[id] ?? 0))
        );
      }
    }
    resolvedEarned = derived;
  } else {
    const derived = createEmptyAbilityCharges() as Record<AbilityId, number>;
    for (const id of ABILITY_IDS) {
      const currentTop = Math.max(0, Math.floor(wallet.abilityCharges[id] ?? 0));
      derived[id] = Math.min(
        ABILITY_MAX_CHARGES,
        Math.max(0, currentTop - (sharedPurchased[id] ?? 0))
      );
    }
    resolvedEarned = derived;
  }

  const slice = normalizeDifficultyInventorySlice({
    abilityCharges: resolvedEarned,
    ownedHelperIds,
    helperLevels: wallet.helperLevels,
    equippedHelperId: wallet.equippedHelperId,
    helperEnabled: wallet.helperEnabled !== false,
    unlockedCatalogHelperIds: wallet.unlockedCatalogHelperIds ?? [],
  });
  const baseMap = createEmptyDifficultyInventoriesMap();
  if (wallet.difficultyInventories) {
    for (const diff of DIFFICULTY_ORDER) {
      if (diff !== activeDiff && wallet.difficultyInventories[diff]) {
        baseMap[diff] = normalizeDifficultyInventorySlice(wallet.difficultyInventories[diff]);
      }
    }
  }
  baseMap[activeDiff] = slice;
  const effectiveAbilityCharges = computeEffectiveAbilityCharges(
    slice.abilityCharges,
    sharedPurchased
  );
  return {
    ...wallet,
    activeDifficulty: activeDiff,
    abilityCharges: effectiveAbilityCharges,
    sharedPurchasedAbilityCharges: sharedPurchased,
    difficultyInventories: baseMap,
  };
}

export function getDifficultyInventorySlice(
  wallet: GoldWalletState,
  difficulty: DifficultyId
): DifficultyInventorySlice {
  const safeDiff = resolveDifficultyId(difficulty);
  const synced = syncActiveDifficultySlice(wallet);
  return synced.difficultyInventories?.[safeDiff] ?? createEmptyDifficultyInventorySlice();
}

/**
 * Switches the active difficulty projection on the wallet:
 * 1. Snapshots the outgoing difficulty's earned inventory & helpers into its isolated slice.
 * 2. Loads ONLY the target difficulty's isolated earned items, helpers, levels, unlocks, and active helper.
 * 3. Preserves Gold-purchased `sharedPurchasedAbilityCharges` globally across ALL difficulties
 *    and projects `abilityCharges` = targetDifficultyEarned + sharedPurchased.
 * Shared account-level Gold balance, history, effects, and daily login state remain intact.
 */
export function switchGoldWalletDifficulty(
  wallet: GoldWalletState,
  nextDifficulty: DifficultyId,
  options?: {
    readonly storage?: WalletStorageLike | null;
    readonly persist?: boolean;
  }
): GoldWalletState {
  const safeNext = resolveDifficultyId(nextDifficulty);
  const synced = syncActiveDifficultySlice(wallet);
  if (synced.activeDifficulty === safeNext) {
    return synced;
  }
  const targetSlice =
    synced.difficultyInventories?.[safeNext] ?? createEmptyDifficultyInventorySlice();
  const sharedPurchased = normalizeAbilityCharges(synced.sharedPurchasedAbilityCharges);
  const nonHelperOwned = synced.ownedItemIds.filter((id) => !isHelperOwnedItemId(id));
  const nextOwnedItemIds = Array.from(new Set([...nonHelperOwned, ...targetSlice.ownedHelperIds]));

  const nextWallet: GoldWalletState = {
    ...synced,
    activeDifficulty: safeNext,
    ownedItemIds: nextOwnedItemIds,
    abilityCharges: computeEffectiveAbilityCharges(targetSlice.abilityCharges, sharedPurchased),
    sharedPurchasedAbilityCharges: sharedPurchased,
    helperLevels: { ...targetSlice.helperLevels },
    equippedHelperId: targetSlice.equippedHelperId,
    helperEnabled: targetSlice.helperEnabled,
    unlockedCatalogHelperIds: [...targetSlice.unlockedCatalogHelperIds],
  };

  if (options?.persist !== false) {
    saveGoldWallet(nextWallet, options?.storage);
  }
  return nextWallet;
}

export function createInitialGoldWallet(
  openingBalance = 0,
  activeDifficulty: DifficultyId = DEFAULT_DIFFICULTY
): GoldWalletState {
  const safeBalance = Math.max(0, Math.floor(Number.isFinite(openingBalance) ? openingBalance : 0));
  const safeDiff = resolveDifficultyId(activeDifficulty);
  const history: GoldTransactionEntry[] =
    safeBalance > 0
      ? [
          {
            id: `legacy_init_${safeBalance}`,
            timestampMs: Date.now(),
            type: 'earn',
            source: 'legacy_balance',
            amount: safeBalance,
            balanceAfter: safeBalance,
            label: 'Önceki Altın Bakiyesi Korundu',
          },
        ]
      : [];

  return {
    version: 1,
    balance: safeBalance,
    totalEarned: safeBalance,
    totalSpent: 0,
    ownedItemIds: [],
    abilityCharges: createEmptyAbilityCharges(),
    sharedPurchasedAbilityCharges: createEmptyAbilityCharges(),
    helperLevels: {},
    equippedHelperId: null,
    helperEnabled: true,
    equippedAccessories: {},
    equippedEffectId: null,
    history,
    claimedRewardKeys: [],
    rewardedLevelStars: {},
    unlockedCatalogHelperIds: [],
    activeDifficulty: safeDiff,
    difficultyInventories: createEmptyDifficultyInventoriesMap(),
    dailyLogin: {
      lastClaimDate: null,
      streakDay: 0,
      totalClaims: 0,
    },
  };
}

function sanitizeTransaction(raw: unknown): GoldTransactionEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' && r.id.length > 0 ? r.id.slice(0, 80) : null;
  const type = r.type === 'earn' || r.type === 'spend' ? r.type : null;
  const source =
    typeof r.source === 'string' && r.source in GOLD_SOURCE_LABELS
      ? (r.source as GoldSourceKind)
      : null;
  const amount = Math.max(0, Math.floor(Number(r.amount) || 0));
  const balanceAfter = Math.max(0, Math.floor(Number(r.balanceAfter) || 0));
  const timestampMs =
    typeof r.timestampMs === 'number' && Number.isFinite(r.timestampMs) && r.timestampMs > 0
      ? Math.floor(r.timestampMs)
      : Date.now();
  const label =
    typeof r.label === 'string' && r.label.trim().length > 0
      ? r.label.trim().slice(0, 80)
      : source
      ? GOLD_SOURCE_LABELS[source]
      : 'Altın İşlemi';

  if (!id || !type || !source || amount <= 0) return null;

  return {
    id,
    timestampMs,
    type,
    source,
    amount,
    balanceAfter,
    label,
    ...(typeof r.difficulty === 'string'
      ? { difficulty: resolveDifficultyId(r.difficulty) }
      : {}),
    ...(typeof r.itemId === 'string' && r.itemId.length > 0
      ? { itemId: r.itemId.slice(0, 64) }
      : {}),
  };
}

export function normalizeGoldWallet(
  raw: unknown,
  preferredDifficulty: DifficultyId = DEFAULT_DIFFICULTY
): GoldWalletState {
  if (!raw || typeof raw !== 'object') {
    return createInitialGoldWallet(0, preferredDifficulty);
  }
  const obj = raw as Record<string, unknown>;
  const balance = Math.max(0, Math.floor(Number(obj.balance) || 0));
  const totalSpent = Math.max(0, Math.floor(Number(obj.totalSpent) || 0));
  const rawEarned = Math.max(0, Math.floor(Number(obj.totalEarned) || 0));
  // Invariant: totalEarned must be at least balance + totalSpent
  const totalEarned = Math.max(rawEarned, balance + totalSpent);

  const ownedSet = new Set<string>();
  if (Array.isArray(obj.ownedItemIds)) {
    for (const id of obj.ownedItemIds) {
      if (typeof id === 'string' && id.length > 0 && id.length <= 64) {
        ownedSet.add(id);
      }
    }
  }

  const history: GoldTransactionEntry[] = [];
  if (Array.isArray(obj.history)) {
    for (const entry of obj.history) {
      const clean = sanitizeTransaction(entry);
      if (clean) {
        history.push(clean);
      }
      if (history.length >= MAX_GOLD_HISTORY_ENTRIES) break;
    }
  }

  const claimedKeys: string[] = [];
  const seenKeys = new Set<string>();
  if (Array.isArray(obj.claimedRewardKeys)) {
    for (const k of obj.claimedRewardKeys) {
      if (typeof k === 'string' && k.length > 0 && k.length <= 96 && !seenKeys.has(k)) {
        seenKeys.add(k);
        claimedKeys.push(k);
        if (claimedKeys.length >= MAX_CLAIMED_REWARD_KEYS) break;
      }
    }
  }

  const rewardedLevelStars: Record<string, 0 | 1 | 2 | 3> = {};
  if (obj.rewardedLevelStars && typeof obj.rewardedLevelStars === 'object') {
    for (const [k, v] of Object.entries(obj.rewardedLevelStars as Record<string, unknown>)) {
      const stars = Math.max(0, Math.min(3, Math.floor(Number(v) || 0))) as 0 | 1 | 2 | 3;
      if (stars > 0 && k.length <= 32) {
        rewardedLevelStars[k] = stars;
      }
    }
  }

  const dlRaw =
    obj.dailyLogin && typeof obj.dailyLogin === 'object'
      ? (obj.dailyLogin as Record<string, unknown>)
      : {};
  const lastClaimDate =
    typeof dlRaw.lastClaimDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dlRaw.lastClaimDate)
      ? dlRaw.lastClaimDate
      : null;
  const streakDay = Math.max(0, Math.min(7, Math.floor(Number(dlRaw.streakDay) || 0)));
  const totalClaims = Math.max(0, Math.floor(Number(dlRaw.totalClaims) || 0));

  const ownedList = Array.from(ownedSet);

  // Backwards-compatible Helper Levels: every owned helper defaults cleanly to Level 1
  const helperLevels: Record<string, number> = {};
  const rawLevels =
    obj.helperLevels && typeof obj.helperLevels === 'object'
      ? (obj.helperLevels as Record<string, unknown>)
      : {};
  for (const id of ownedList) {
    if (id === DRAGON_HELPER_ID) {
      helperLevels[id] = clampDragonEvolutionLevel(Number(rawLevels[id]) || 1);
      continue;
    }
    if (isPhoenixHelperId(id)) {
      helperLevels[id] = 1;
      continue;
    }
    if (isCatalogHelperId(id)) {
      helperLevels[id] = clampCatalogHelperEvolutionLevel(Number(rawLevels[id]) || 1);
      continue;
    }
    const item = getShopCatalogItem(id);
    if (item?.category === 'helper') {
      const parsedLv = Math.floor(Number(rawLevels[id]) || 1);
      helperLevels[id] = Math.max(1, Math.min(HELPER_MAX_LEVEL, parsedLv));
    }
  }

  const rawEquippedHelper =
    typeof obj.equippedHelperId === 'string' && ownedSet.has(obj.equippedHelperId)
      ? obj.equippedHelperId
      : null;
  const equippedHelperId =
    rawEquippedHelper &&
    (isPhoenixHelperId(rawEquippedHelper) ||
      isCatalogHelperId(rawEquippedHelper) ||
      getShopCatalogItem(rawEquippedHelper)?.category === 'helper')
      ? rawEquippedHelper
      : null;

  const helperEnabled = typeof obj.helperEnabled === 'boolean' ? obj.helperEnabled : true;

  // Preserve permanently unlocked catalog helper silhouettes (and ensure owned ones stay unlocked)
  const rawUnlockedHelpers = Array.isArray(obj.unlockedCatalogHelperIds)
    ? obj.unlockedCatalogHelperIds.filter((id): id is string => typeof id === 'string')
    : [];
  const unlockedCatalogHelperIds = syncPermanentCatalogHelperUnlocks(
    rawUnlockedHelpers,
    1,
    ownedList
  );

  // Legacy equippedAccessories cleared safely (wearable accessories permanently retired)
  const equippedAccessories: Readonly<Partial<Record<AccessorySubgroup, string>>> = {};

  const rawTopAbilityCharges = normalizeAbilityCharges(obj.abilityCharges);
  const sharedPurchasedAbilityCharges = normalizeAbilityCharges(obj.sharedPurchasedAbilityCharges);

  const rawEquippedEffect =
    typeof obj.equippedEffectId === 'string' && ownedSet.has(obj.equippedEffectId)
      ? obj.equippedEffectId
      : null;
  const equippedEffectId =
    rawEquippedEffect && getShopCatalogItem(rawEquippedEffect)?.category === 'effect'
      ? rawEquippedEffect
      : null;

  const activeDifficulty =
    typeof obj.activeDifficulty === 'string'
      ? resolveDifficultyId(obj.activeDifficulty)
      : resolveDifficultyId(preferredDifficulty);

  // Safe migration & per-difficulty normalization:
  // - Existing saves with `difficultyInventories` preserve every difficulty's earned slice cleanly.
  // - Legacy flat saves without `difficultyInventories` migrate existing abilityCharges safely
  //   into `activeDifficulty` earned charges without wiping data.
  const difficultyInventories = createEmptyDifficultyInventoriesMap();
  let rawActiveSlice: DifficultyInventorySlice | null = null;
  if (obj.difficultyInventories && typeof obj.difficultyInventories === 'object') {
    const rawMap = obj.difficultyInventories as Record<string, unknown>;
    for (const diff of DIFFICULTY_ORDER) {
      if (rawMap[diff]) {
        const normalizedSlice = normalizeDifficultyInventorySlice(rawMap[diff]);
        if (diff === activeDifficulty) {
          rawActiveSlice = normalizedSlice;
        } else {
          difficultyInventories[diff] = normalizedSlice;
        }
      }
    }
  }

  let activeEarnedCharges: AbilityChargesMap;
  if (rawActiveSlice) {
    const projected = computeEffectiveAbilityCharges(
      rawActiveSlice.abilityCharges,
      sharedPurchasedAbilityCharges
    );
    const derived = createEmptyAbilityCharges() as Record<AbilityId, number>;
    for (const id of ABILITY_IDS) {
      if (rawTopAbilityCharges[id] === projected[id]) {
        derived[id] = rawActiveSlice.abilityCharges[id] ?? 0;
      } else {
        derived[id] = Math.min(
          ABILITY_MAX_CHARGES,
          Math.max(0, (rawTopAbilityCharges[id] ?? 0) - (sharedPurchasedAbilityCharges[id] ?? 0))
        );
      }
    }
    activeEarnedCharges = derived;
  } else {
    const derived = createEmptyAbilityCharges() as Record<AbilityId, number>;
    for (const id of ABILITY_IDS) {
      derived[id] = Math.min(
        ABILITY_MAX_CHARGES,
        Math.max(0, (rawTopAbilityCharges[id] ?? 0) - (sharedPurchasedAbilityCharges[id] ?? 0))
      );
    }
    activeEarnedCharges = derived;
  }

  const activeSlice = normalizeDifficultyInventorySlice({
    abilityCharges: activeEarnedCharges,
    ownedHelperIds: ownedList.filter((id) => isHelperOwnedItemId(id)),
    helperLevels,
    equippedHelperId,
    helperEnabled,
    unlockedCatalogHelperIds,
  });
  difficultyInventories[activeDifficulty] = activeSlice;

  const effectiveAbilityCharges = computeEffectiveAbilityCharges(
    activeSlice.abilityCharges,
    sharedPurchasedAbilityCharges
  );

  return {
    version: 1,
    balance,
    totalEarned,
    totalSpent,
    ownedItemIds: ownedList,
    abilityCharges: effectiveAbilityCharges,
    sharedPurchasedAbilityCharges,
    helperLevels,
    equippedHelperId,
    helperEnabled,
    equippedAccessories,
    equippedEffectId,
    history,
    claimedRewardKeys: claimedKeys,
    rewardedLevelStars,
    unlockedCatalogHelperIds,
    activeDifficulty,
    difficultyInventories,
    dailyLogin: {
      lastClaimDate,
      streakDay,
      totalClaims,
    },
  };
}

export function loadGoldWallet(
  fallbackOpeningBalance = 0,
  storage?: WalletStorageLike | null,
  activeDifficulty: DifficultyId = DEFAULT_DIFFICULTY
): GoldWalletState {
  const safeActiveDifficulty = resolveDifficultyId(activeDifficulty);
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) {
    return createInitialGoldWallet(fallbackOpeningBalance, safeActiveDifficulty);
  }
  try {
    const raw = store.getItem(GOLD_WALLET_STORAGE_KEY);
    if (!raw) {
      const initial = createInitialGoldWallet(fallbackOpeningBalance, safeActiveDifficulty);
      saveGoldWallet(initial, store);
      return initial;
    }
    const parsed = JSON.parse(raw);
    let normalized = normalizeGoldWallet(parsed, safeActiveDifficulty);
    if (normalized.activeDifficulty !== safeActiveDifficulty) {
      normalized = switchGoldWalletDifficulty(normalized, safeActiveDifficulty, {
        persist: false,
      });
    }
    // Never lose existing coins if legacy profile has higher balance before any spending occurred
    if (
      normalized.totalSpent === 0 &&
      fallbackOpeningBalance > normalized.balance
    ) {
      const reconciled = reconcileWalletWithExternalBalance(
        normalized,
        fallbackOpeningBalance
      );
      saveGoldWallet(reconciled, store);
      return reconciled;
    }
    return normalized;
  } catch {
    return createInitialGoldWallet(fallbackOpeningBalance, safeActiveDifficulty);
  }
}

export function saveGoldWallet(
  wallet: GoldWalletState,
  storage?: WalletStorageLike | null
): boolean {
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return false;
  try {
    // Single atomic serialization write to prevent half-applied purchase corruption
    store.setItem(GOLD_WALLET_STORAGE_KEY, JSON.stringify(normalizeGoldWallet(wallet)));
    return true;
  } catch {
    return false;
  }
}

/**
 * Safely reconciles an existing wallet with an external/cloud profile totalCoins
 * (e.g. upon Google sign-in) without ever erasing earned/spent history or losing coins.
 */
export function reconcileWalletWithExternalBalance(
  wallet: GoldWalletState,
  externalCoins: number
): GoldWalletState {
  const safeExternal = Math.max(0, Math.floor(Number.isFinite(externalCoins) ? externalCoins : 0));
  if (safeExternal <= wallet.totalEarned) {
    return wallet;
  }
  const delta = safeExternal - wallet.totalEarned;
  const nextBalance = wallet.balance + delta;
  const entry: GoldTransactionEntry = {
    id: `sync_${Date.now()}_${delta}`,
    timestampMs: Date.now(),
    type: 'earn',
    source: 'legacy_balance',
    amount: delta,
    balanceAfter: nextBalance,
    label: 'Hesap Altın Senkronizasyonu',
  };
  return {
    ...wallet,
    balance: nextBalance,
    totalEarned: wallet.totalEarned + delta,
    history: [entry, ...wallet.history].slice(0, MAX_GOLD_HISTORY_ENTRIES),
  };
}

// ============================================================================
// Idempotent Gold Earning & Level/Boss/Milestone/Daily Login Transactions
// ============================================================================

export interface CreditGoldOptions {
  readonly amount: number;
  readonly source: GoldSourceKind;
  readonly label?: string;
  readonly idempotencyKey?: string;
  readonly difficulty?: DifficultyId;
  readonly isAdminTest?: boolean;
  readonly timestampMs?: number;
}

export interface CreditGoldResult {
  readonly ok: boolean;
  readonly appliedAmount: number;
  readonly duplicate: boolean;
  readonly blockedByAdmin: boolean;
  readonly wallet: GoldWalletState;
}

export function creditGoldToWallet(
  wallet: GoldWalletState,
  options: CreditGoldOptions
): CreditGoldResult {
  if (options.isAdminTest) {
    return {
      ok: false,
      appliedAmount: 0,
      duplicate: false,
      blockedByAdmin: true,
      wallet,
    };
  }

  const safeAmount = Math.max(0, Math.floor(Number.isFinite(options.amount) ? options.amount : 0));
  if (safeAmount <= 0) {
    return {
      ok: false,
      appliedAmount: 0,
      duplicate: false,
      blockedByAdmin: false,
      wallet,
    };
  }

  const key = options.idempotencyKey?.trim();
  if (key && wallet.claimedRewardKeys.includes(key)) {
    return {
      ok: false,
      appliedAmount: 0,
      duplicate: true,
      blockedByAdmin: false,
      wallet,
    };
  }

  const ts = options.timestampMs ?? Date.now();
  const nextBalance = wallet.balance + safeAmount;
  const entry: GoldTransactionEntry = {
    id: key ? `tx_${key}` : `tx_${options.source}_${ts}_${Math.random().toString(36).slice(2, 7)}`,
    timestampMs: ts,
    type: 'earn',
    source: options.source,
    amount: safeAmount,
    balanceAfter: nextBalance,
    label: options.label?.trim() || GOLD_SOURCE_LABELS[options.source],
    ...(options.difficulty ? { difficulty: resolveDifficultyId(options.difficulty) } : {}),
  };

  const nextClaimedKeys = key
    ? [key, ...wallet.claimedRewardKeys].slice(0, MAX_CLAIMED_REWARD_KEYS)
    : wallet.claimedRewardKeys;

  return {
    ok: true,
    appliedAmount: safeAmount,
    duplicate: false,
    blockedByAdmin: false,
    wallet: {
      ...wallet,
      balance: nextBalance,
      totalEarned: wallet.totalEarned + safeAmount,
      history: [entry, ...wallet.history].slice(0, MAX_GOLD_HISTORY_ENTRIES),
      claimedRewardKeys: nextClaimedKeys,
    },
  };
}

export interface LevelCompletionGoldBreakdown {
  readonly gameplayCoins: number;
  readonly levelClearBonus: number;
  readonly bossBonus: number;
  readonly milestoneBonus: number;
  readonly totalAdded: number;
  readonly wallet: GoldWalletState;
}

/**
 * Applies all gold earned from a single completed level atomically and idempotently:
 * 1. Gameplay ghost/drop coins collected during the level (never from helper auto-catches)
 * 2. Either Level-Clear bonus (regular levels, star-delta anti-farming) OR Boss bonus (L10/L20, never stacked)
 * 3. One-time per-difficulty Level Milestone bonus (L5, L10, L15, L20)
 *
 * Strictly isolated from Admin Test Mode.
 */
export function applyLevelCompletionGold(
  wallet: GoldWalletState,
  params: {
    readonly completionId: string;
    readonly difficulty: DifficultyId;
    readonly level: number;
    readonly starsEarned: 1 | 2 | 3;
    readonly gameplayCoins: number;
    readonly isBoss: boolean;
    readonly isAdminTest?: boolean;
    readonly timestampMs?: number;
  }
): LevelCompletionGoldBreakdown {
  if (params.isAdminTest) {
    return {
      gameplayCoins: 0,
      levelClearBonus: 0,
      bossBonus: 0,
      milestoneBonus: 0,
      totalAdded: 0,
      wallet,
    };
  }

  const diff = resolveDifficultyId(params.difficulty);
  const diffLabel = getDifficultyProfile(diff).label;
  const level = Math.max(1, Math.floor(params.level));
  const ts = params.timestampMs ?? Date.now();
  const completionGuardKey = `lvl_done:${params.completionId}`;

  if (wallet.claimedRewardKeys.includes(completionGuardKey)) {
    return {
      gameplayCoins: 0,
      levelClearBonus: 0,
      bossBonus: 0,
      milestoneBonus: 0,
      totalAdded: 0,
      wallet,
    };
  }

  let current = wallet;
  let appliedGameplay = 0;
  let appliedClear = 0;
  let appliedBoss = 0;
  let appliedMilestone = 0;

  // 1) Coins collected directly from ghosts / swamp gold drops during this level
  const safeGameplayCoins = Math.max(0, Math.floor(params.gameplayCoins));
  if (safeGameplayCoins > 0) {
    const res = creditGoldToWallet(current, {
      amount: safeGameplayCoins,
      source: 'normal_ghost',
      label: `Seviye ${level} Hayalet Altını (${diffLabel})`,
      idempotencyKey: `gameplay:${params.completionId}`,
      difficulty: diff,
      timestampMs: ts,
    });
    current = res.wallet;
    appliedGameplay = res.appliedAmount;
  }

  // 2) Boss Reward OR Regular Level Clear Reward (NEVER stacked on the same level)
  if (params.isBoss || level % 10 === 0) {
    const firstBossKey = `boss_first:${diff}:L${level}`;
    const isFirstBoss = !current.claimedRewardKeys.includes(firstBossKey);
    const bossGold = calculateBossDefeatGold(level, diff, isFirstBoss);
    if (bossGold > 0) {
      const res = creditGoldToWallet(current, {
        amount: bossGold,
        source: 'boss_reward',
        label: isFirstBoss
          ? `Seviye ${level} Boss Zaferi (${diffLabel})`
          : `Seviye ${level} Boss Tekrar Ödülü (${diffLabel})`,
        idempotencyKey: isFirstBoss ? firstBossKey : `boss_rep:${params.completionId}`,
        difficulty: diff,
        timestampMs: ts + 1,
      });
      current = res.wallet;
      appliedBoss = res.appliedAmount;
    }
  } else {
    const starKey = `${diff}:${level}`;
    const prevBestStars = current.rewardedLevelStars[starKey] ?? 0;
    const clearGold = calculateLevelClearGold(
      level,
      params.starsEarned,
      diff,
      prevBestStars
    );
    if (clearGold > 0) {
      const res = creditGoldToWallet(current, {
        amount: clearGold,
        source: 'level_clear',
        label:
          prevBestStars > 0
            ? `Seviye ${level} Yıldız Gelişimi (${params.starsEarned}★ · ${diffLabel})`
            : `Seviye ${level} Başarı Ödülü (${params.starsEarned}★ · ${diffLabel})`,
        idempotencyKey: `clear:${params.completionId}`,
        difficulty: diff,
        timestampMs: ts + 1,
      });
      current = res.wallet;
      appliedClear = res.appliedAmount;
    }
    if (params.starsEarned > prevBestStars) {
      current = {
        ...current,
        rewardedLevelStars: {
          ...current.rewardedLevelStars,
          [starKey]: params.starsEarned,
        },
      };
    }
  }

  // 3) One-time per-difficulty Level Milestone bonus (L5, L10, L15, L20)
  const milestoneGold = calculateLevelMilestoneGold(level, diff);
  if (milestoneGold > 0) {
    const milestoneKey = `milestone:${diff}:L${level}`;
    const res = creditGoldToWallet(current, {
      amount: milestoneGold,
      source: 'level_milestone',
      label: `Seviye ${level} Kilometre Taşı (${diffLabel})`,
      idempotencyKey: milestoneKey,
      difficulty: diff,
      timestampMs: ts + 2,
    });
    current = res.wallet;
    appliedMilestone = res.appliedAmount;
  }

  // Mark the overall completionId as processed so re-invoking can never replay anything
  current = {
    ...current,
    claimedRewardKeys: [completionGuardKey, ...current.claimedRewardKeys].slice(
      0,
      MAX_CLAIMED_REWARD_KEYS
    ),
  };

  return {
    gameplayCoins: appliedGameplay,
    levelClearBonus: appliedClear,
    bossBonus: appliedBoss,
    milestoneBonus: appliedMilestone,
    totalAdded: appliedGameplay + appliedClear + appliedBoss + appliedMilestone,
    wallet: current,
  };
}

// ============================================================================
// Daily Login Gold Claim (7-Day Cycle, Calendar-Day Idempotent)
// ============================================================================

export function formatLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPreviousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) - 1);
  return formatLocalDateKey(dt);
}

export interface DailyLoginStatus {
  readonly canClaimToday: boolean;
  readonly todayDateKey: string;
  readonly nextStreakDay: number; // 1..7
  readonly nextRewardGold: number;
  readonly currentStreakDay: number;
}

export function getDailyLoginStatus(
  wallet: GoldWalletState,
  todayDateKey: string = formatLocalDateKey()
): DailyLoginStatus {
  const lastDate = wallet.dailyLogin.lastClaimDate;
  // Guard against backward device clock tampering: never treat a date earlier than lastClaimDate as claimable
  const regressedClock = Boolean(lastDate && todayDateKey < lastDate);
  const canClaimToday = !regressedClock && lastDate !== todayDateKey;
  let nextStreakDay = 1;
  if (!canClaimToday) {
    nextStreakDay = Math.max(1, Math.min(7, wallet.dailyLogin.streakDay || 1));
  } else if (lastDate && lastDate === getPreviousDateKey(todayDateKey)) {
    nextStreakDay = wallet.dailyLogin.streakDay >= 7 ? 1 : wallet.dailyLogin.streakDay + 1;
  } else {
    nextStreakDay = 1;
  }
  const nextRewardGold =
    DAILY_LOGIN_GOLD_SCHEDULE[nextStreakDay - 1] ?? DAILY_LOGIN_GOLD_SCHEDULE[0];

  return {
    canClaimToday,
    todayDateKey,
    nextStreakDay,
    nextRewardGold,
    currentStreakDay: wallet.dailyLogin.streakDay,
  };
}

// ============================================================================
// Persistent Daily Login Auto-Popup Tracking (Strictly Separated From Claiming)
// ============================================================================
// Tracks ONLY whether the Daily Login popup has already auto-opened on the
// current trusted calendar day — completely independent of whether the player
// claimed the reward (`wallet.dailyLogin.lastClaimDate`).
// Uses a monotonic timestamp watermark + trusted server clock so changing the
// device clock backward cannot re-trigger the popup or reset daily rewards.

export const DAILY_LOGIN_PROMPT_STORAGE_KEY = 'swamp_ghost_daily_login_prompt_v1';

export interface DailyLoginPromptRecord {
  readonly version: 1;
  readonly lastPromptedDateKey: string | null;
  readonly highWaterTimestampMs: number;
}

export function createInitialDailyLoginPromptRecord(): DailyLoginPromptRecord {
  return {
    version: 1,
    lastPromptedDateKey: null,
    highWaterTimestampMs: 0,
  };
}

export function formatTrustedCalendarDateKey(trustedNowMs: number): string {
  const safeMs = Number.isFinite(trustedNowMs) && trustedNowMs > 0 ? trustedNowMs : Date.now();
  const d = new Date(safeMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function resolveMonotonicDailyDateKey(
  record: DailyLoginPromptRecord,
  trustedNowMs: number
): { readonly dateKey: string; readonly effectiveNowMs: number } {
  const safeNow = Number.isFinite(trustedNowMs) && trustedNowMs > 0 ? trustedNowMs : Date.now();
  const effectiveNowMs = Math.max(safeNow, record.highWaterTimestampMs || 0);
  let dateKey = formatTrustedCalendarDateKey(effectiveNowMs);
  if (record.lastPromptedDateKey && dateKey < record.lastPromptedDateKey) {
    dateKey = record.lastPromptedDateKey;
  }
  return { dateKey, effectiveNowMs };
}

export function normalizeDailyLoginPromptRecord(raw: unknown): DailyLoginPromptRecord {
  if (!raw || typeof raw !== 'object') return createInitialDailyLoginPromptRecord();
  const obj = raw as Record<string, unknown>;
  const lastPromptedDateKey =
    typeof obj.lastPromptedDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.lastPromptedDateKey)
      ? obj.lastPromptedDateKey
      : null;
  const highWaterTimestampMs =
    typeof obj.highWaterTimestampMs === 'number' &&
    Number.isFinite(obj.highWaterTimestampMs) &&
    obj.highWaterTimestampMs > 0
      ? Math.floor(obj.highWaterTimestampMs)
      : 0;
  return {
    version: 1,
    lastPromptedDateKey,
    highWaterTimestampMs,
  };
}

export function loadDailyLoginPromptRecord(
  storage?: WalletStorageLike | null
): DailyLoginPromptRecord {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return createInitialDailyLoginPromptRecord();
  try {
    const raw = target.getItem(DAILY_LOGIN_PROMPT_STORAGE_KEY);
    if (!raw) return createInitialDailyLoginPromptRecord();
    return normalizeDailyLoginPromptRecord(JSON.parse(raw));
  } catch {
    return createInitialDailyLoginPromptRecord();
  }
}

export function saveDailyLoginPromptRecord(
  record: DailyLoginPromptRecord,
  storage?: WalletStorageLike | null
): void {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return;
  try {
    target.setItem(DAILY_LOGIN_PROMPT_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors safely
  }
}

/**
 * Returns true ONLY on the player's first login of a trusted calendar day
 * (i.e. `lastPromptedDateKey !== monotonicTodayDateKey`).
 */
export function shouldAutoShowDailyLoginModal(
  record: DailyLoginPromptRecord,
  trustedNowMs: number
): boolean {
  const { dateKey } = resolveMonotonicDailyDateKey(record, trustedNowMs);
  return record.lastPromptedDateKey !== dateKey;
}

/**
 * Marks today's trusted calendar date as prompted and advances the monotonic
 * high-water timestamp so reloads, screen transitions, or backward clock changes
 * on the same day never re-open the modal automatically.
 */
export function markDailyLoginModalPrompted(
  record: DailyLoginPromptRecord,
  trustedNowMs: number
): DailyLoginPromptRecord {
  const { dateKey, effectiveNowMs } = resolveMonotonicDailyDateKey(record, trustedNowMs);
  return {
    version: 1,
    lastPromptedDateKey: dateKey,
    highWaterTimestampMs: Math.max(record.highWaterTimestampMs || 0, effectiveNowMs),
  };
}

export interface ClaimDailyLoginResult {
  readonly ok: boolean;
  readonly alreadyClaimed: boolean;
  readonly rewardGold: number;
  readonly streakDay: number;
  readonly wallet: GoldWalletState;
}

export function claimDailyLoginReward(
  wallet: GoldWalletState,
  todayDateKey: string = formatLocalDateKey(),
  isAdminTest = false
): ClaimDailyLoginResult {
  if (isAdminTest) {
    return {
      ok: false,
      alreadyClaimed: false,
      rewardGold: 0,
      streakDay: wallet.dailyLogin.streakDay,
      wallet,
    };
  }
  const status = getDailyLoginStatus(wallet, todayDateKey);
  if (!status.canClaimToday) {
    return {
      ok: false,
      alreadyClaimed: true,
      rewardGold: 0,
      streakDay: wallet.dailyLogin.streakDay,
      wallet,
    };
  }

  const creditRes = creditGoldToWallet(wallet, {
    amount: status.nextRewardGold,
    source: 'daily_login',
    label: `Günlük Giriş Ödülü (Gün ${status.nextStreakDay}/7)`,
    idempotencyKey: `daily_login:${todayDateKey}`,
  });

  if (!creditRes.ok) {
    return {
      ok: false,
      alreadyClaimed: creditRes.duplicate,
      rewardGold: 0,
      streakDay: wallet.dailyLogin.streakDay,
      wallet,
    };
  }

  return {
    ok: true,
    alreadyClaimed: false,
    rewardGold: status.nextRewardGold,
    streakDay: status.nextStreakDay,
    wallet: {
      ...creditRes.wallet,
      dailyLogin: {
        lastClaimDate: todayDateKey,
        streakDay: status.nextStreakDay,
        totalClaims: wallet.dailyLogin.totalClaims + 1,
      },
    },
  };
}

// ============================================================================
// Stage 5F: Purchase Safety — Atomic, Idempotent, Re-Entrancy Protected
// ============================================================================

export type PurchaseErrorCode =
  | 'ADMIN_TEST_BLOCKED'
  | 'ITEM_NOT_FOUND'
  | 'ALREADY_OWNED'
  | 'MAX_CHARGES_REACHED'
  | 'INSUFFICIENT_GOLD'
  | 'DUPLICATE_REQUEST'
  | 'PURCHASE_IN_PROGRESS'
  | 'PERSISTENCE_FAILED';

export interface PurchaseResult {
  readonly ok: boolean;
  readonly code?: PurchaseErrorCode;
  readonly error?: string;
  readonly item?: ShopCatalogItem;
  readonly spentGold: number;
  readonly wallet: GoldWalletState;
}

/** Synchronous in-memory lock preventing concurrent double-tap purchase execution */
const inFlightPurchaseItems = new Set<string>();

export function purchaseCatalogItem(
  wallet: GoldWalletState,
  itemId: string,
  options?: {
    readonly requestId?: string;
    readonly isAdminTest?: boolean;
    readonly storage?: WalletStorageLike | null;
    readonly persist?: boolean;
    readonly timestampMs?: number;
  }
): PurchaseResult {
  if (options?.isAdminTest) {
    return {
      ok: false,
      code: 'ADMIN_TEST_BLOCKED',
      error: 'Admin test modunda gerçek altın ile satın alma yapılamaz.',
      spentGold: 0,
      wallet,
    };
  }

  const item = getShopCatalogItem(itemId);
  if (!item) {
    return {
      ok: false,
      code: 'ITEM_NOT_FOUND',
      error: 'Ürün katalogda bulunamadı.',
      spentGold: 0,
      wallet,
    };
  }

  if (inFlightPurchaseItems.has(item.id)) {
    return {
      ok: false,
      code: 'PURCHASE_IN_PROGRESS',
      error: 'Satın alma işlemi zaten devam ediyor.',
      item,
      spentGold: 0,
      wallet,
    };
  }

  const isAbility = item.category === 'ability' && isAbilityId(item.id);
  const activeDiff = resolveDifficultyId(wallet.activeDifficulty ?? DEFAULT_DIFFICULTY);
  const purchaseKey =
    item.category === 'helper'
      ? `owned_buy:${activeDiff}:${item.id}`
      : `owned_buy:${item.id}`;
  const reqKey = options?.requestId ? `req_buy:${options.requestId}` : null;

  if (isAbility) {
    const abilityId = item.id as AbilityId;
    const currentCharges = wallet.abilityCharges[abilityId] ?? 0;
    if (currentCharges >= ABILITY_MAX_CHARGES) {
      return {
        ok: false,
        code: 'MAX_CHARGES_REACHED',
        error: `${item.name} en fazla ${ABILITY_MAX_CHARGES} adet taşınabilir.`,
        item,
        spentGold: 0,
        wallet,
      };
    }
  } else if (
    wallet.ownedItemIds.includes(item.id) ||
    (item.category !== 'helper' && wallet.claimedRewardKeys.includes(purchaseKey))
  ) {
    return {
      ok: false,
      code: 'ALREADY_OWNED',
      error: `${item.name} zaten satın alınmış.`,
      item,
      spentGold: 0,
      wallet,
    };
  }

  if (reqKey && wallet.claimedRewardKeys.includes(reqKey)) {
    return {
      ok: false,
      code: 'DUPLICATE_REQUEST',
      error: 'Bu satın alma isteği zaten işlendi.',
      item,
      spentGold: 0,
      wallet,
    };
  }

  if (wallet.balance < item.price) {
    return {
      ok: false,
      code: 'INSUFFICIENT_GOLD',
      error: `Yetersiz altın! Gerekli: ${item.price.toLocaleString('tr-TR')}, Mevcut: ${wallet.balance.toLocaleString('tr-TR')}.`,
      item,
      spentGold: 0,
      wallet,
    };
  }

  inFlightPurchaseItems.add(item.id);
  try {
    const ts = options?.timestampMs ?? Date.now();
    const nextBalance = wallet.balance - item.price;

    if (isAbility) {
      const abilityId = item.id as AbilityId;
      const syncedBase = syncActiveDifficultySlice(wallet);
      const activeEarned = syncedBase.difficultyInventories![syncedBase.activeDifficulty!].abilityCharges;
      const prevShared = normalizeAbilityCharges(syncedBase.sharedPurchasedAbilityCharges);
      const nextShared: AbilityChargesMap = {
        ...prevShared,
        [abilityId]: Math.min(ABILITY_MAX_CHARGES, (prevShared[abilityId] ?? 0) + 1),
      };
      const nextCharges = Math.min(
        ABILITY_MAX_CHARGES,
        (activeEarned[abilityId] ?? 0) + (nextShared[abilityId] ?? 0)
      );
      const entry: GoldTransactionEntry = {
        id: reqKey ? `tx_${reqKey}` : `tx_buy_${item.id}_${ts}`,
        timestampMs: ts,
        type: 'spend',
        source: 'shop_purchase',
        amount: item.price,
        balanceAfter: nextBalance,
        label: `Yetenek Alındı (Ortak): ${item.name} (Stok ${nextCharges})`,
        itemId: item.id,
      };
      const nextKeys = [
        ...(reqKey ? [reqKey] : []),
        ...syncedBase.claimedRewardKeys,
      ].slice(0, MAX_CLAIMED_REWARD_KEYS);

      const nextWallet: GoldWalletState = syncActiveDifficultySlice(
        {
          ...syncedBase,
          balance: nextBalance,
          totalSpent: syncedBase.totalSpent + item.price,
          sharedPurchasedAbilityCharges: nextShared,
          history: [entry, ...syncedBase.history].slice(0, MAX_GOLD_HISTORY_ENTRIES),
          claimedRewardKeys: nextKeys,
        },
        { earnedAbilityCharges: activeEarned }
      );

      if (options?.persist !== false) {
        const saved = saveGoldWallet(nextWallet, options?.storage);
        if (!saved && (options?.storage || typeof window !== 'undefined')) {
          return {
            ok: false,
            code: 'PERSISTENCE_FAILED',
            error: 'Satın alma kaydedilemediği için işlem güvenle iptal edildi.',
            item,
            spentGold: 0,
            wallet,
          };
        }
      }

      return {
        ok: true,
        item,
        spentGold: item.price,
        wallet: nextWallet,
      };
    }

    const entry: GoldTransactionEntry = {
      id: reqKey ? `tx_${reqKey}` : `tx_buy_${item.id}_${ts}`,
      timestampMs: ts,
      type: 'spend',
      source: 'shop_purchase',
      amount: item.price,
      balanceAfter: nextBalance,
      label: `Satın Alındı: ${item.name}`,
      itemId: item.id,
    };

    const nextKeys = [purchaseKey, ...(reqKey ? [reqKey] : []), ...wallet.claimedRewardKeys].slice(
      0,
      MAX_CLAIMED_REWARD_KEYS
    );

    const nextHelperLevels =
      item.category === 'helper'
        ? { ...wallet.helperLevels, [item.id]: 1 }
        : wallet.helperLevels;

    const nextEquippedHelperId =
      item.category === 'helper' && !wallet.equippedHelperId
        ? item.id
        : wallet.equippedHelperId;

    const nextEquippedEffectId =
      item.category === 'effect' && !wallet.equippedEffectId
        ? item.id
        : wallet.equippedEffectId;

    const nextWallet: GoldWalletState = syncActiveDifficultySlice({
      ...wallet,
      balance: nextBalance,
      totalSpent: wallet.totalSpent + item.price,
      ownedItemIds: [...wallet.ownedItemIds, item.id],
      helperLevels: nextHelperLevels,
      equippedHelperId: nextEquippedHelperId,
      equippedAccessories: {},
      equippedEffectId: nextEquippedEffectId,
      history: [entry, ...wallet.history].slice(0, MAX_GOLD_HISTORY_ENTRIES),
      claimedRewardKeys: nextKeys,
    });

    // Atomic persistence check: if persistence fails, roll back completely (zero corruption)
    if (options?.persist !== false) {
      const saved = saveGoldWallet(nextWallet, options?.storage);
      if (!saved && (options?.storage || typeof window !== 'undefined')) {
        return {
          ok: false,
          code: 'PERSISTENCE_FAILED',
          error: 'Satın alma kaydedilemediği için işlem güvenle iptal edildi.',
          item,
          spentGold: 0,
          wallet,
        };
      }
    }

    return {
      ok: true,
      item,
      spentGold: item.price,
      wallet: nextWallet,
    };
  } finally {
    inFlightPurchaseItems.delete(item.id);
  }
}

export interface ConsumeAbilityChargeResult {
  readonly ok: boolean;
  readonly remainingCharges: number;
  readonly wallet: GoldWalletState;
}

/**
 * Consumes 1 charge of an active ability from the wallet and persists atomically.
 * Consumes difficulty-earned charges FIRST so globally shared Gold-purchased charges are preserved
 * until earned charges for the active difficulty are depleted.
 * Strictly blocked from altering real wallet in Admin Test Mode (returns ok: true with unchanged wallet).
 */
export function consumeAbilityCharge(
  wallet: GoldWalletState,
  abilityId: AbilityId,
  options?: {
    readonly isAdminTest?: boolean;
    readonly storage?: WalletStorageLike | null;
    readonly persist?: boolean;
  }
): ConsumeAbilityChargeResult {
  const syncedBase = syncActiveDifficultySlice(wallet);
  const current = syncedBase.abilityCharges[abilityId] ?? 0;
  if (options?.isAdminTest) {
    return { ok: true, remainingCharges: current, wallet };
  }
  if (current <= 0) {
    return { ok: false, remainingCharges: 0, wallet: syncedBase };
  }
  const activeEarned = syncedBase.difficultyInventories![syncedBase.activeDifficulty!].abilityCharges;
  const sharedPurchased = normalizeAbilityCharges(syncedBase.sharedPurchasedAbilityCharges);
  const earnedCount = activeEarned[abilityId] ?? 0;
  const sharedCount = sharedPurchased[abilityId] ?? 0;

  let nextEarned = activeEarned;
  let nextShared = sharedPurchased;
  if (earnedCount > 0) {
    nextEarned = {
      ...activeEarned,
      [abilityId]: Math.max(0, earnedCount - 1),
    };
  } else if (sharedCount > 0) {
    nextShared = {
      ...sharedPurchased,
      [abilityId]: Math.max(0, sharedCount - 1),
    };
  }

  const nextWallet: GoldWalletState = syncActiveDifficultySlice(
    {
      ...syncedBase,
      sharedPurchasedAbilityCharges: nextShared,
    },
    { earnedAbilityCharges: nextEarned }
  );
  const remainingCharges = nextWallet.abilityCharges[abilityId] ?? 0;
  if (options?.persist !== false) {
    saveGoldWallet(nextWallet, options?.storage);
  }
  return { ok: true, remainingCharges, wallet: nextWallet };
}

export interface GrantAbilityChargeResult {
  readonly ok: boolean;
  readonly addedCount: number;
  readonly atMaxStack: boolean;
  readonly blockedByAdmin: boolean;
  readonly wallet: GoldWalletState;
}

/**
 * Grants 1+ consumable charges of an active ability (e.g. from Level Gifts, Treasure Chest, or Daily Login)
 * up to ABILITY_MAX_CHARGES.
 * By default (`ownershipScope: 'difficulty_earned'`), granted gameplay items belong strictly to the active
 * difficulty. Passing `ownershipScope: 'shared_purchased'` stores them globally across all difficulties.
 * Strictly isolated from Admin Test Mode.
 */
export function grantAbilityChargeToWallet(
  wallet: GoldWalletState,
  abilityId: AbilityId,
  count = 1,
  options?: {
    readonly isAdminTest?: boolean;
    readonly sourceLabel?: string;
    readonly timestampMs?: number;
    readonly ownershipScope?: AbilityOwnershipScope;
  }
): GrantAbilityChargeResult {
  if (options?.isAdminTest) {
    return {
      ok: false,
      addedCount: 0,
      atMaxStack: false,
      blockedByAdmin: true,
      wallet,
    };
  }
  const syncedBase = syncActiveDifficultySlice(wallet);
  const safeCount = Math.max(1, Math.floor(count));
  const current = syncedBase.abilityCharges[abilityId] ?? 0;
  if (current >= ABILITY_MAX_CHARGES) {
    return {
      ok: false,
      addedCount: 0,
      atMaxStack: true,
      blockedByAdmin: false,
      wallet: syncedBase,
    };
  }
  const nextCharges = Math.min(ABILITY_MAX_CHARGES, current + safeCount);
  const addedCount = nextCharges - current;
  const def = getAbilityDefinition(abilityId);
  const ts = options?.timestampMs ?? Date.now();
  const scope: AbilityOwnershipScope = options?.ownershipScope ?? 'difficulty_earned';
  const activeEarned = syncedBase.difficultyInventories![syncedBase.activeDifficulty!].abilityCharges;
  const prevShared = normalizeAbilityCharges(syncedBase.sharedPurchasedAbilityCharges);

  const nextEarned: AbilityChargesMap =
    scope === 'difficulty_earned'
      ? {
          ...activeEarned,
          [abilityId]: Math.min(ABILITY_MAX_CHARGES, (activeEarned[abilityId] ?? 0) + addedCount),
        }
      : activeEarned;
  const nextShared: AbilityChargesMap =
    scope === 'shared_purchased'
      ? {
          ...prevShared,
          [abilityId]: Math.min(ABILITY_MAX_CHARGES, (prevShared[abilityId] ?? 0) + addedCount),
        }
      : prevShared;

  const entry: GoldTransactionEntry = {
    id: `tx_ability_grant_${abilityId}_${ts}`,
    timestampMs: ts,
    type: 'earn',
    source: 'treasure_chest',
    amount: 0,
    balanceAfter: syncedBase.balance,
    label: options?.sourceLabel?.trim() || `Yetenek Ödülü: +${addedCount} ${def.name}`,
    itemId: abilityId,
  };
  return {
    ok: true,
    addedCount,
    atMaxStack: false,
    blockedByAdmin: false,
    wallet: syncActiveDifficultySlice(
      {
        ...syncedBase,
        sharedPurchasedAbilityCharges: nextShared,
        history: [entry, ...syncedBase.history].slice(0, MAX_GOLD_HISTORY_ENTRIES),
      },
      { earnedAbilityCharges: nextEarned }
    ),
  };
}

export interface SpendGoldResult {
  readonly ok: boolean;
  readonly code?: 'ADMIN_TEST_BLOCKED' | 'INVALID_AMOUNT' | 'INSUFFICIENT_GOLD' | 'DUPLICATE_KEY';
  readonly error?: string;
  readonly spentGold: number;
  readonly wallet: GoldWalletState;
}

/**
 * Atomically deducts gold for structured shop actions (chest purchases, daily deals, multi-packs)
 * with optional idempotency key and strict Admin Test Mode isolation.
 */
export function spendGoldFromWallet(
  wallet: GoldWalletState,
  params: {
    readonly amount: number;
    readonly label: string;
    readonly itemId?: string;
    readonly idempotencyKey?: string;
    readonly isAdminTest?: boolean;
    readonly timestampMs?: number;
  }
): SpendGoldResult {
  if (params.isAdminTest) {
    return {
      ok: false,
      code: 'ADMIN_TEST_BLOCKED',
      error: 'Admin Test Modunda gerçek altın harcanamaz.',
      spentGold: 0,
      wallet,
    };
  }
  const safeAmount = Math.floor(params.amount);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    return {
      ok: false,
      code: 'INVALID_AMOUNT',
      error: 'Geçersiz altın tutarı.',
      spentGold: 0,
      wallet,
    };
  }
  const key = params.idempotencyKey?.trim();
  if (key && wallet.claimedRewardKeys.includes(key)) {
    return {
      ok: false,
      code: 'DUPLICATE_KEY',
      error: 'Bu işlem zaten tamamlandı.',
      spentGold: 0,
      wallet,
    };
  }
  if (wallet.balance < safeAmount) {
    return {
      ok: false,
      code: 'INSUFFICIENT_GOLD',
      error: `Yetersiz altın! ${safeAmount.toLocaleString('tr-TR')} altın gerekiyor.`,
      spentGold: 0,
      wallet,
    };
  }
  const ts = params.timestampMs ?? Date.now();
  const nextBalance = wallet.balance - safeAmount;
  const entry: GoldTransactionEntry = {
    id: `tx_spend_${params.itemId ?? 'shop'}_${ts}`,
    timestampMs: ts,
    type: 'spend',
    source: 'shop_purchase',
    amount: safeAmount,
    balanceAfter: nextBalance,
    label: params.label.trim() || 'Mağaza Alımı',
    itemId: params.itemId,
  };
  const nextKeys = key
    ? [...wallet.claimedRewardKeys, key].slice(-MAX_CLAIMED_REWARD_KEYS)
    : wallet.claimedRewardKeys;
  return {
    ok: true,
    spentGold: safeAmount,
    wallet: {
      ...wallet,
      balance: nextBalance,
      totalSpent: wallet.totalSpent + safeAmount,
      claimedRewardKeys: nextKeys,
      history: [entry, ...wallet.history].slice(0, MAX_GOLD_HISTORY_ENTRIES),
    },
  };
}

export interface PurchaseAbilityPackResult {
  readonly ok: boolean;
  readonly code?:
    | 'ADMIN_TEST_BLOCKED'
    | 'INVALID_PACK'
    | 'MAX_CHARGES_REACHED'
    | 'INSUFFICIENT_GOLD'
    | 'DUPLICATE_KEY'
    | 'MAX_QUANTITY_EXCEEDED'
    | 'PERSISTENCE_FAILED';
  readonly error?: string;
  readonly abilityId: AbilityId;
  readonly packCount: number;
  readonly addedCount: number;
  readonly spentGold: number;
  readonly wallet: GoldWalletState;
}

/**
 * Atomically purchases a 1x, 3x, or 5x Magic Item pack (or discounted daily deal pack)
 * directly into `wallet.abilityCharges` while checking stack limits and gold balance.
 */
export function purchaseAbilityPack(
  wallet: GoldWalletState,
  abilityId: AbilityId,
  packCount: number,
  unitOrPackPrice: number,
  options?: {
    readonly isAdminTest?: boolean;
    readonly label?: string;
    readonly idempotencyKey?: string;
    readonly storage?: WalletStorageLike | null;
    readonly timestampMs?: number;
  }
): PurchaseAbilityPackResult {
  if (options?.isAdminTest) {
    return {
      ok: false,
      code: 'ADMIN_TEST_BLOCKED',
      error: 'Admin Test Modunda gerçek satın alma yapılamaz.',
      abilityId,
      packCount,
      addedCount: 0,
      spentGold: 0,
      wallet,
    };
  }
  const safeCount = Math.floor(packCount);
  const safePrice = Math.floor(unitOrPackPrice);
  if (!isAbilityId(abilityId) || !Number.isInteger(packCount) || safeCount < 1 || safePrice < 0) {
    return {
      ok: false,
      code: 'INVALID_PACK',
      error: 'Geçersiz eşya paketi.',
      abilityId,
      packCount: safeCount,
      addedCount: 0,
      spentGold: 0,
      wallet,
    };
  }
  if (safeCount > SHOP_MULTI_BUY_CONFIG.maxQuantity) {
    return {
      ok: false,
      code: 'MAX_QUANTITY_EXCEEDED',
      error: `Tek işlemde en fazla ${SHOP_MULTI_BUY_CONFIG.maxQuantity} adet satın alınabilir.`,
      abilityId,
      packCount: safeCount,
      addedCount: 0,
      spentGold: 0,
      wallet,
    };
  }
  const current = wallet.abilityCharges[abilityId] ?? 0;
  if (current + safeCount > ABILITY_MAX_CHARGES) {
    return {
      ok: false,
      code: 'MAX_CHARGES_REACHED',
      error: `Envanter kapasitesi yetersiz (Mevcut: ${current}/${ABILITY_MAX_CHARGES}, Paket: +${safeCount}).`,
      abilityId,
      packCount: safeCount,
      addedCount: 0,
      spentGold: 0,
      wallet,
    };
  }
  if (safePrice > 0 && wallet.balance < safePrice) {
    return {
      ok: false,
      code: 'INSUFFICIENT_GOLD',
      error: `Yetersiz altın! ${safePrice.toLocaleString('tr-TR')} altın gerekiyor.`,
      abilityId,
      packCount: safeCount,
      addedCount: 0,
      spentGold: 0,
      wallet,
    };
  }

  const def = getAbilityDefinition(abilityId);
  const ts = options?.timestampMs ?? Date.now();
  const label = options?.label?.trim() || `${def.name} (${safeCount}x Paket)`;
  let workingWallet = wallet;
  if (safePrice > 0) {
    const spendRes = spendGoldFromWallet(workingWallet, {
      amount: safePrice,
      label,
      itemId: abilityId,
      idempotencyKey: options?.idempotencyKey,
      isAdminTest: false,
      timestampMs: ts,
    });
    if (!spendRes.ok) {
      return {
        ok: false,
        code:
          spendRes.code === 'INSUFFICIENT_GOLD'
            ? 'INSUFFICIENT_GOLD'
            : spendRes.code === 'DUPLICATE_KEY'
            ? 'DUPLICATE_KEY'
            : 'INVALID_PACK',
        error: spendRes.error,
        abilityId,
        packCount: safeCount,
        addedCount: 0,
        spentGold: 0,
        wallet,
      };
    }
    workingWallet = spendRes.wallet;
  }

  const syncedWorking = syncActiveDifficultySlice(workingWallet);
  const activeEarned = syncedWorking.difficultyInventories![syncedWorking.activeDifficulty!].abilityCharges;
  const prevShared = normalizeAbilityCharges(syncedWorking.sharedPurchasedAbilityCharges);
  const addedCount = Math.max(0, Math.min(ABILITY_MAX_CHARGES, current + safeCount) - current);

  // Gold-purchased ability packs (safePrice > 0) are shared globally across ALL difficulties.
  // Free (safePrice === 0) grants stay scoped to the active difficulty.
  const isGoldPurchased = safePrice > 0;
  const nextEarned: AbilityChargesMap = isGoldPurchased
    ? activeEarned
    : {
        ...activeEarned,
        [abilityId]: Math.min(ABILITY_MAX_CHARGES, (activeEarned[abilityId] ?? 0) + addedCount),
      };
  const nextShared: AbilityChargesMap = isGoldPurchased
    ? {
        ...prevShared,
        [abilityId]: Math.min(ABILITY_MAX_CHARGES, (prevShared[abilityId] ?? 0) + addedCount),
      }
    : prevShared;

  const nextWallet: GoldWalletState = syncActiveDifficultySlice(
    {
      ...syncedWorking,
      sharedPurchasedAbilityCharges: nextShared,
    },
    { earnedAbilityCharges: nextEarned }
  );

  if (options?.storage !== undefined) {
    const saved = saveGoldWallet(nextWallet, options.storage);
    if (!saved) {
      return {
        ok: false,
        code: 'PERSISTENCE_FAILED',
        error: 'Kayıt sırasında bir sorun oluştu. Altının kesilmedi.',
        abilityId,
        packCount: safeCount,
        addedCount: 0,
        spentGold: 0,
        wallet,
      };
    }
  }

  return {
    ok: true,
    abilityId,
    packCount: safeCount,
    addedCount,
    spentGold: safePrice,
    wallet: nextWallet,
  };
}

export type HelperUpgradeErrorCode =
  | 'ADMIN_TEST_BLOCKED'
  | 'ITEM_NOT_FOUND'
  | 'NOT_OWNED'
  | 'MAX_LEVEL_REACHED'
  | 'INSUFFICIENT_GOLD'
  | 'UPGRADE_IN_PROGRESS'
  | 'PERSISTENCE_FAILED';

export interface HelperUpgradeResult {
  readonly ok: boolean;
  readonly code?: HelperUpgradeErrorCode;
  readonly error?: string;
  readonly item?: ShopCatalogItem;
  readonly newLevel: number;
  readonly spentGold: number;
  readonly wallet: GoldWalletState;
}

const inFlightUpgradeItems = new Set<string>();

/**
 * Atomically upgrades an owned Helper Ghost by +1 level (up to HELPER_MAX_LEVEL = 5)
 * using the shared Gold Wallet with full purchase safety & rollback guarantees.
 */
export function upgradeOwnedHelper(
  wallet: GoldWalletState,
  helperId: string,
  options?: {
    readonly isAdminTest?: boolean;
    readonly storage?: WalletStorageLike | null;
    readonly persist?: boolean;
    readonly timestampMs?: number;
  }
): HelperUpgradeResult {
  if (options?.isAdminTest) {
    return {
      ok: false,
      code: 'ADMIN_TEST_BLOCKED',
      error: 'Admin test modunda yardımcı geliştirilemez.',
      newLevel: wallet.helperLevels[helperId] ?? 0,
      spentGold: 0,
      wallet,
    };
  }

  if (helperId === DRAGON_HELPER_ID) {
    return {
      ok: false,
      code: 'ITEM_NOT_FOUND',
      error: 'Efsanevi Ejderha altın veya kristalle geliştirilemez; yalnızca Google Play geliştirme paketleriyle yükseltilebilir.',
      newLevel: wallet.ownedItemIds.includes(DRAGON_HELPER_ID)
        ? clampDragonEvolutionLevel(wallet.helperLevels[DRAGON_HELPER_ID] ?? 1)
        : 0,
      spentGold: 0,
      wallet,
    };
  }

  const item = getShopCatalogItem(helperId);
  if (!item || item.category !== 'helper') {
    return {
      ok: false,
      code: 'ITEM_NOT_FOUND',
      error: 'Yardımcı hayalet bulunamadı.',
      newLevel: 0,
      spentGold: 0,
      wallet,
    };
  }

  if (!wallet.ownedItemIds.includes(item.id)) {
    return {
      ok: false,
      code: 'NOT_OWNED',
      error: `Önce ${item.name} satın alınmalı.`,
      item,
      newLevel: 0,
      spentGold: 0,
      wallet,
    };
  }

  const currentLevel = Math.max(1, Math.min(HELPER_MAX_LEVEL, wallet.helperLevels[item.id] ?? 1));
  if (currentLevel >= HELPER_MAX_LEVEL) {
    return {
      ok: false,
      code: 'MAX_LEVEL_REACHED',
      error: `${item.name} zaten maksimum seviyede (${HELPER_MAX_LEVEL}/${HELPER_MAX_LEVEL}).`,
      item,
      newLevel: currentLevel,
      spentGold: 0,
      wallet,
    };
  }

  const cost = getHelperUpgradeCost(item.id, currentLevel);
  if (cost === null) {
    return {
      ok: false,
      code: 'MAX_LEVEL_REACHED',
      error: 'Geliştirme seviyesi tamamlandı.',
      item,
      newLevel: currentLevel,
      spentGold: 0,
      wallet,
    };
  }

  if (wallet.balance < cost) {
    return {
      ok: false,
      code: 'INSUFFICIENT_GOLD',
      error: `Yetersiz altın! Geliştirme için ${cost.toLocaleString('tr-TR')} altın gerekli.`,
      item,
      newLevel: currentLevel,
      spentGold: 0,
      wallet,
    };
  }

  if (inFlightUpgradeItems.has(item.id)) {
    return {
      ok: false,
      code: 'UPGRADE_IN_PROGRESS',
      error: 'Geliştirme işlemi zaten devam ediyor.',
      item,
      newLevel: currentLevel,
      spentGold: 0,
      wallet,
    };
  }

  inFlightUpgradeItems.add(item.id);
  try {
    const nextLevel = currentLevel + 1;
    const activeDiff = resolveDifficultyId(wallet.activeDifficulty ?? DEFAULT_DIFFICULTY);
    const upgradeKey = `upgrade:${activeDiff}:${item.id}:L${nextLevel}`;
    if (wallet.claimedRewardKeys.includes(upgradeKey)) {
      return {
        ok: false,
        code: 'UPGRADE_IN_PROGRESS',
        error: 'Bu geliştirme zaten uygulandı.',
        item,
        newLevel: currentLevel,
        spentGold: 0,
        wallet,
      };
    }

    const ts = options?.timestampMs ?? Date.now();
    const nextBalance = wallet.balance - cost;
    const entry: GoldTransactionEntry = {
      id: `tx_${upgradeKey}_${ts}`,
      timestampMs: ts,
      type: 'spend',
      source: 'shop_purchase',
      amount: cost,
      balanceAfter: nextBalance,
      label: `Geliştirildi: ${item.name} (Sv. ${nextLevel}/${HELPER_MAX_LEVEL})`,
      itemId: item.id,
    };

    const nextWallet: GoldWalletState = syncActiveDifficultySlice({
      ...wallet,
      balance: nextBalance,
      totalSpent: wallet.totalSpent + cost,
      helperLevels: {
        ...wallet.helperLevels,
        [item.id]: nextLevel,
      },
      history: [entry, ...wallet.history].slice(0, MAX_GOLD_HISTORY_ENTRIES),
      claimedRewardKeys: [upgradeKey, ...wallet.claimedRewardKeys].slice(
        0,
        MAX_CLAIMED_REWARD_KEYS
      ),
    });

    if (options?.persist !== false) {
      const saved = saveGoldWallet(nextWallet, options?.storage);
      if (!saved && (options?.storage || typeof window !== 'undefined')) {
        return {
          ok: false,
          code: 'PERSISTENCE_FAILED',
          error: 'Geliştirme kaydedilemediği için işlem iptal edildi.',
          item,
          newLevel: currentLevel,
          spentGold: 0,
          wallet,
        };
      }
    }

    return {
      ok: true,
      item,
      newLevel: nextLevel,
      spentGold: cost,
      wallet: nextWallet,
    };
  } finally {
    inFlightUpgradeItems.delete(item.id);
  }
}

export interface EquipShopItemResult {
  readonly ok: boolean;
  readonly equipped: boolean;
  readonly item?: ShopCatalogItem;
  /** IDs of previously equipped items automatically unequipped due to slot/zone conflict */
  readonly replacedItemIds?: readonly string[];
  readonly error?: string;
  readonly wallet: GoldWalletState;
}

/**
 * Equips or unequips an owned helper, accessory (respecting cross-slot compatibility
 * rules), or catch/motion effect and persists the updated loadout atomically.
 */
export function toggleEquipShopItem(
  wallet: GoldWalletState,
  itemId: string,
  options?: {
    readonly isAdminTest?: boolean;
    readonly storage?: WalletStorageLike | null;
    readonly persist?: boolean;
  }
): EquipShopItemResult {
  if (options?.isAdminTest) {
    return {
      ok: false,
      equipped: false,
      error: 'Admin test modunda mağaza seçimi değiştirilemez.',
      wallet,
    };
  }

  if (isPhoenixHelperId(itemId) || isCatalogHelperId(itemId)) {
    const helperLabel = isPhoenixHelperId(itemId)
      ? 'Efsanevi Anka Hayaleti'
      : getCatalogHelperDefinition(itemId)?.name ?? 'Yardımcı Hayalet';
    if (!wallet.ownedItemIds.includes(itemId)) {
      return {
        ok: false,
        equipped: false,
        error: `${helperLabel} seçmek için önce satın almalısın.`,
        wallet,
      };
    }
    const already = wallet.equippedHelperId === itemId;
    const replacedItemIds =
      !already && wallet.equippedHelperId ? [wallet.equippedHelperId] : [];
    const nextWallet: GoldWalletState = syncActiveDifficultySlice({
      ...wallet,
      equippedHelperId: already ? null : itemId,
    });
    if (options?.persist !== false) {
      saveGoldWallet(nextWallet, options?.storage);
    }
    return {
      ok: true,
      equipped: !already,
      replacedItemIds,
      wallet: nextWallet,
    };
  }

  const item = getShopCatalogItem(itemId);
  if (!item) {
    return { ok: false, equipped: false, error: 'Ürün bulunamadı.', wallet };
  }
  if (!wallet.ownedItemIds.includes(item.id)) {
    return {
      ok: false,
      equipped: false,
      item,
      error: 'Bu ürünü seçmek için önce satın almalısın.',
      wallet,
    };
  }

  let nextWallet: GoldWalletState = wallet;
  let equipped = false;
  let replacedItemIds: readonly string[] = [];

  if (item.category === 'helper') {
    const already = wallet.equippedHelperId === item.id;
    equipped = !already;
    if (!already && wallet.equippedHelperId) {
      replacedItemIds = [wallet.equippedHelperId];
    }
    nextWallet = syncActiveDifficultySlice({
      ...wallet,
      equippedHelperId: already ? null : item.id,
    });
  } else if (item.category === 'effect') {
    const already = wallet.equippedEffectId === item.id;
    equipped = !already;
    if (!already && wallet.equippedEffectId) {
      replacedItemIds = [wallet.equippedEffectId];
    }
    nextWallet = {
      ...wallet,
      equippedEffectId: already ? null : item.id,
    };
  } else {
    return {
      ok: false,
      equipped: false,
      item,
      error: 'Yetenek eşyaları oyun içindeki yetenek çubuğundan kullanılır.',
      wallet,
    };
  }

  if (options?.persist !== false) {
    saveGoldWallet(nextWallet, options?.storage);
  }

  return {
    ok: true,
    equipped,
    item,
    replacedItemIds,
    wallet: nextWallet,
  };
}

export const PHOENIX_BONUS_GOLD_CLAIM_KEY = 'phoenix_helper_bonus_gold_once';

export function isPhoenixHelperOwned(wallet: GoldWalletState): boolean {
  return wallet.ownedItemIds.includes(PHOENIX_HELPER_ID);
}

export function isWalletHelperEnabled(wallet: GoldWalletState): boolean {
  return wallet.helperEnabled !== false;
}

export function getOwnedHelperIds(wallet: GoldWalletState): HelperId[] {
  const ownedSet = new Set(wallet.ownedItemIds);
  const result: HelperId[] = [];
  if (ownedSet.has(PHOENIX_HELPER_ID)) {
    result.push(PHOENIX_HELPER_ID);
  }
  // Keep owned catalog helpers in consistent price-ascending order matching shop & catalog
  for (const def of [
    ...getSortedCatalogHelpers('basic'),
    ...getSortedCatalogHelpers('advanced', undefined, { includePremiumPacks: true }),
  ]) {
    if (ownedSet.has(def.id) && !result.includes(def.id)) {
      result.push(def.id);
    }
  }
  for (const id of wallet.ownedItemIds) {
    if (id !== PHOENIX_HELPER_ID && isHelperId(id) && !result.includes(id)) {
      result.push(id);
    }
  }
  return result;
}

/**
 * Selects strictly ONE owned helper ghost as the active helper (or clears to null).
 * Persists atomically without ever allowing multiple helpers to be active at once.
 */
export function selectActiveHelper(
  wallet: GoldWalletState,
  helperId: HelperId | null,
  options?: {
    readonly isAdminTest?: boolean;
    readonly storage?: WalletStorageLike | null;
    readonly persist?: boolean;
  }
): { readonly ok: boolean; readonly error?: string; readonly wallet: GoldWalletState } {
  if (options?.isAdminTest) {
    return {
      ok: false,
      error: 'Admin test modunda aktif yardımcı hayalet değiştirilemez.',
      wallet,
    };
  }
  if (helperId !== null) {
    if (!isHelperId(helperId) || !wallet.ownedItemIds.includes(helperId)) {
      return {
        ok: false,
        error: 'Bu yardımcı hayaleti seçmek için önce sahip olmalısın.',
        wallet,
      };
    }
  }
  const nextWallet: GoldWalletState = syncActiveDifficultySlice({
    ...wallet,
    equippedHelperId: helperId,
  });
  if (options?.persist !== false) {
    saveGoldWallet(nextWallet, options?.storage);
  }
  return { ok: true, wallet: nextWallet };
}

/**
 * Persists the player's helper ON/OFF toggle cleanly without resetting any progress or ownership.
 */
export function setWalletHelperEnabled(
  wallet: GoldWalletState,
  enabled: boolean,
  options?: {
    readonly isAdminTest?: boolean;
    readonly storage?: WalletStorageLike | null;
    readonly persist?: boolean;
  }
): { readonly ok: boolean; readonly enabled: boolean; readonly wallet: GoldWalletState } {
  const safeEnabled = Boolean(enabled);
  const nextWallet: GoldWalletState = syncActiveDifficultySlice({
    ...wallet,
    helperEnabled: safeEnabled,
  });
  if (!options?.isAdminTest && options?.persist !== false) {
    saveGoldWallet(nextWallet, options?.storage);
  }
  return { ok: true, enabled: safeEnabled, wallet: nextWallet };
}

export interface GrantPhoenixHelperOutcome {
  readonly ok: boolean;
  readonly newlyUnlocked: boolean;
  readonly bonusGoldAdded: number;
  readonly bonusAbilitiesAdded: Readonly<Partial<Record<AbilityId, number>>>;
  readonly duplicateBonusBlocked: boolean;
  readonly wallet: GoldWalletState;
}

/**
 * Atomically grants permanent ownership of Efsanevi Anka Hayaleti (`helper_phoenix`)
 * after authoritative server-side Google Play verification, plus its strictly one-time
 * +250 Altın bonus gift and x2 of all 5 active abilities.
 * (The +50 Elmas bonus is granted atomically alongside this inside verifyAndSettleNativePurchase.)
 *
 * Security & Idempotency Guarantees:
 * - Permanent ownership is restored idempotently on reinstall / Google Play restore.
 * - One-time bonus rewards use a dedicated permanent claim key (`phoenix_helper_bonus_gold_once`)
 *   so replays, retries, or restores NEVER grant bonuses a second time.
 * - Blocked strictly in Admin Test Mode.
 */
export function grantVerifiedPhoenixHelper(
  wallet: GoldWalletState,
  params: {
    readonly transactionKey: string;
    readonly bonusGoldAmount?: number;
    readonly bonusAbilityGrants?: Readonly<Partial<Record<AbilityId, number>>>;
    readonly autoEquip?: boolean;
    readonly isAdminTest?: boolean;
    readonly timestampMs?: number;
    readonly storage?: WalletStorageLike | null;
    readonly persist?: boolean;
  }
): GrantPhoenixHelperOutcome {
  if (params.isAdminTest) {
    return {
      ok: false,
      newlyUnlocked: false,
      bonusGoldAdded: 0,
      bonusAbilitiesAdded: {},
      duplicateBonusBlocked: false,
      wallet,
    };
  }

  const ts = params.timestampMs ?? Date.now();
  const safeBonus = Math.max(
    0,
    Math.floor(
      typeof params.bonusGoldAmount === 'number'
        ? params.bonusGoldAmount
        : PHOENIX_BONUS_GOLD_AMOUNT
    )
  );
  const alreadyOwned = wallet.ownedItemIds.includes(PHOENIX_HELPER_ID);
  const txBonusKey = `${PHOENIX_BONUS_GOLD_CLAIM_KEY}:${params.transactionKey}`;
  const bonusAlreadyClaimed =
    wallet.claimedRewardKeys.includes(PHOENIX_BONUS_GOLD_CLAIM_KEY) ||
    wallet.claimedRewardKeys.includes(txBonusKey);

  const bonusGoldAdded = !bonusAlreadyClaimed && safeBonus > 0 ? safeBonus : 0;
  const nextBalance = wallet.balance + bonusGoldAdded;
  const nextTotalEarned = wallet.totalEarned + bonusGoldAdded;

  // Grant x2 of all 5 active abilities strictly once on first verified purchase (never on restore!)
  const nextAbilityCharges: Record<AbilityId, number> = { ...wallet.abilityCharges };
  const bonusAbilitiesAdded: Partial<Record<AbilityId, number>> = {};
  if (!bonusAlreadyClaimed && safeBonus > 0) {
    const requestedGrants = params.bonusAbilityGrants;
    for (const abilityId of ABILITY_IDS) {
      const qty = requestedGrants
        ? Math.max(0, Math.floor(requestedGrants[abilityId] ?? 0))
        : PHOENIX_BONUS_EACH_ABILITY_COUNT;
      if (qty > 0) {
        const prev = nextAbilityCharges[abilityId] ?? 0;
        const nextVal = Math.min(ABILITY_MAX_CHARGES, prev + qty);
        const added = Math.max(0, nextVal - prev);
        nextAbilityCharges[abilityId] = nextVal;
        if (added > 0) {
          bonusAbilitiesAdded[abilityId] = added;
        }
      }
    }
  }

  const nextOwnedIds = alreadyOwned
    ? wallet.ownedItemIds
    : [...wallet.ownedItemIds, PHOENIX_HELPER_ID];
  const nextHelperLevels = {
    ...wallet.helperLevels,
    [PHOENIX_HELPER_ID]: 1,
  };
  const shouldEquip =
    params.autoEquip !== false && (!alreadyOwned || !wallet.equippedHelperId);
  const nextEquippedHelperId = shouldEquip ? PHOENIX_HELPER_ID : wallet.equippedHelperId;

  const newKeys: string[] = [];
  if (!wallet.claimedRewardKeys.includes(PHOENIX_BONUS_GOLD_CLAIM_KEY)) {
    newKeys.push(PHOENIX_BONUS_GOLD_CLAIM_KEY);
  }
  if (params.transactionKey && !wallet.claimedRewardKeys.includes(txBonusKey)) {
    newKeys.push(txBonusKey);
  }
  const nextClaimedKeys = [...newKeys, ...wallet.claimedRewardKeys].slice(
    0,
    MAX_CLAIMED_REWARD_KEYS
  );

  const nextHistory =
    bonusGoldAdded > 0
      ? [
          {
            id: `tx_phoenix_${params.transactionKey}_${ts}`.slice(0, 80),
            timestampMs: ts,
            type: 'earn' as const,
            source: 'google_play_purchase' as const,
            amount: bonusGoldAdded,
            balanceAfter: nextBalance,
            label: `Efsanevi Anka Paketi (+${bonusGoldAdded} Altın · 5 Eşya ×${PHOENIX_BONUS_EACH_ABILITY_COUNT})`,
            itemId: PHOENIX_HELPER_ID,
          },
          ...wallet.history,
        ].slice(0, MAX_GOLD_HISTORY_ENTRIES)
      : wallet.history;

  const nextWallet: GoldWalletState = syncActiveDifficultySlice({
    ...wallet,
    balance: nextBalance,
    totalEarned: nextTotalEarned,
    ownedItemIds: nextOwnedIds,
    abilityCharges: nextAbilityCharges,
    helperLevels: nextHelperLevels,
    equippedHelperId: nextEquippedHelperId,
    helperEnabled: alreadyOwned ? isWalletHelperEnabled(wallet) : true,
    history: nextHistory,
    claimedRewardKeys: nextClaimedKeys,
  });

  if (params.persist !== false) {
    saveGoldWallet(nextWallet, params.storage);
  }

  return {
    ok: true,
    newlyUnlocked: !alreadyOwned,
    bonusGoldAdded,
    bonusAbilitiesAdded,
    duplicateBonusBlocked: bonusAlreadyClaimed && safeBonus > 0,
    wallet: nextWallet,
  };
}

// ============================================================================
// Stage 7: Efsanevi Ejderha Premium Pack & 5-Stage Evolution Persistence
// ============================================================================

export const DRAGON_STARTER_PACK_CLAIM_KEY = 'dragon_starter_pack_once';
export const DRAGON_STARTER_CRYSTALS_CLAIM_KEY = 'dragon_starter_crystals_once';

export function getDragonStageGoldClaimKey(stage: DragonUpgradeStage): string {
  return `dragon_evo_stage_${stage}_gold_once`;
}

export function getDragonStageCrystalClaimKey(stage: DragonUpgradeStage): string {
  return `dragon_evo_stage_${stage}_crystals_once`;
}

export function isDragonHelperOwned(wallet: GoldWalletState): boolean {
  return wallet.ownedItemIds.includes(DRAGON_HELPER_ID);
}

export function getDragonEvolutionLevel(wallet: GoldWalletState): 0 | DragonEvolutionLevel {
  if (!isDragonHelperOwned(wallet)) return 0;
  return clampDragonEvolutionLevel(wallet.helperLevels[DRAGON_HELPER_ID] ?? 1);
}

export interface GrantDragonStarterOutcome {
  readonly ok: boolean;
  readonly newlyUnlocked: boolean;
  readonly dragonLevel: DragonEvolutionLevel;
  readonly bonusGoldAdded: number;
  readonly bonusAbilitiesAdded: Readonly<Partial<Record<AbilityId, number>>>;
  readonly duplicateBonusBlocked: boolean;
  readonly wallet: GoldWalletState;
}

/**
 * Atomically grants permanent ownership of Efsanevi Ejderha (`helper_dragon`) at Level 1
 * after authoritative server-side Google Play verification, plus strictly one-time
 * +5.000 Altın and 5 active magic items ×2. (+250 Elmas is granted atomically alongside
 * in verifyAndSettleNativePurchase with its own permanent claim key.)
 */
export function grantVerifiedDragonStarterPack(
  wallet: GoldWalletState,
  params: {
    readonly transactionKey: string;
    readonly bonusGoldAmount?: number;
    readonly bonusAbilityGrants?: Readonly<Partial<Record<AbilityId, number>>>;
    readonly autoEquip?: boolean;
    readonly isAdminTest?: boolean;
    readonly timestampMs?: number;
    readonly storage?: WalletStorageLike | null;
    readonly persist?: boolean;
  }
): GrantDragonStarterOutcome {
  if (params.isAdminTest) {
    return {
      ok: false,
      newlyUnlocked: false,
      dragonLevel: isDragonHelperOwned(wallet) ? clampDragonEvolutionLevel(wallet.helperLevels[DRAGON_HELPER_ID] ?? 1) : 1,
      bonusGoldAdded: 0,
      bonusAbilitiesAdded: {},
      duplicateBonusBlocked: false,
      wallet,
    };
  }

  const ts = params.timestampMs ?? Date.now();
  const safeBonus = Math.max(
    0,
    Math.floor(
      typeof params.bonusGoldAmount === 'number'
        ? params.bonusGoldAmount
        : DRAGON_STARTER_PACK_CONFIG.bonusGold
    )
  );
  const alreadyOwned = isDragonHelperOwned(wallet);
  const txClaimKey = `${DRAGON_STARTER_PACK_CLAIM_KEY}:${params.transactionKey}`;
  const bonusAlreadyClaimed =
    wallet.claimedRewardKeys.includes(DRAGON_STARTER_PACK_CLAIM_KEY) ||
    wallet.claimedRewardKeys.includes(txClaimKey);

  const bonusGoldAdded = !bonusAlreadyClaimed && safeBonus > 0 ? safeBonus : 0;
  const nextBalance = wallet.balance + bonusGoldAdded;
  const nextTotalEarned = wallet.totalEarned + bonusGoldAdded;

  const nextAbilityCharges: Record<AbilityId, number> = { ...wallet.abilityCharges };
  const bonusAbilitiesAdded: Partial<Record<AbilityId, number>> = {};
  if (!bonusAlreadyClaimed && safeBonus > 0) {
    const requestedGrants = params.bonusAbilityGrants;
    for (const abilityId of ABILITY_IDS) {
      const qty = requestedGrants
        ? Math.max(0, Math.floor(requestedGrants[abilityId] ?? 0))
        : DRAGON_STARTER_PACK_CONFIG.bonusEachAbilityQty;
      if (qty > 0) {
        const prev = nextAbilityCharges[abilityId] ?? 0;
        const nextVal = Math.min(ABILITY_MAX_CHARGES, prev + qty);
        const added = Math.max(0, nextVal - prev);
        nextAbilityCharges[abilityId] = nextVal;
        if (added > 0) {
          bonusAbilitiesAdded[abilityId] = added;
        }
      }
    }
  }

  const existingLevel = alreadyOwned
    ? clampDragonEvolutionLevel(wallet.helperLevels[DRAGON_HELPER_ID] ?? 1)
    : 1;
  const nextOwnedIds = alreadyOwned
    ? wallet.ownedItemIds
    : [...wallet.ownedItemIds, DRAGON_HELPER_ID];
  const nextUnlocked = syncPermanentCatalogHelperUnlocks(
    wallet.unlockedCatalogHelperIds ?? [],
    1,
    nextOwnedIds
  );
  const nextHelperLevels = {
    ...wallet.helperLevels,
    [DRAGON_HELPER_ID]: existingLevel,
  };
  const shouldEquip =
    params.autoEquip !== false && (!alreadyOwned || !wallet.equippedHelperId);
  const nextEquippedHelperId = shouldEquip ? DRAGON_HELPER_ID : wallet.equippedHelperId;

  const newKeys: string[] = [];
  if (!wallet.claimedRewardKeys.includes(DRAGON_STARTER_PACK_CLAIM_KEY)) {
    newKeys.push(DRAGON_STARTER_PACK_CLAIM_KEY);
  }
  if (params.transactionKey && !wallet.claimedRewardKeys.includes(txClaimKey)) {
    newKeys.push(txClaimKey);
  }
  const nextClaimedKeys = [...newKeys, ...wallet.claimedRewardKeys].slice(
    0,
    MAX_CLAIMED_REWARD_KEYS
  );

  const nextHistory =
    bonusGoldAdded > 0
      ? [
          {
            id: `tx_dragon_pack_${params.transactionKey}_${ts}`.slice(0, 80),
            timestampMs: ts,
            type: 'earn' as const,
            source: 'google_play_purchase' as const,
            amount: bonusGoldAdded,
            balanceAfter: nextBalance,
            label: `Efsanevi Ejderha Paketi (+${bonusGoldAdded.toLocaleString('tr-TR')} Altın · 5 Eşya ×${DRAGON_STARTER_PACK_CONFIG.bonusEachAbilityQty})`,
            itemId: DRAGON_HELPER_ID,
          },
          ...wallet.history,
        ].slice(0, MAX_GOLD_HISTORY_ENTRIES)
      : wallet.history;

  const nextWallet: GoldWalletState = syncActiveDifficultySlice({
    ...wallet,
    balance: nextBalance,
    totalEarned: nextTotalEarned,
    ownedItemIds: nextOwnedIds,
    unlockedCatalogHelperIds: nextUnlocked,
    abilityCharges: nextAbilityCharges,
    helperLevels: nextHelperLevels,
    equippedHelperId: nextEquippedHelperId,
    helperEnabled: alreadyOwned ? isWalletHelperEnabled(wallet) : true,
    history: nextHistory,
    claimedRewardKeys: nextClaimedKeys,
  });

  if (params.persist !== false) {
    saveGoldWallet(nextWallet, params.storage);
  }

  return {
    ok: true,
    newlyUnlocked: !alreadyOwned,
    dragonLevel: existingLevel,
    bonusGoldAdded,
    bonusAbilitiesAdded,
    duplicateBonusBlocked: bonusAlreadyClaimed && safeBonus > 0,
    wallet: nextWallet,
  };
}

export interface GrantDragonEvolutionOutcome {
  readonly ok: boolean;
  readonly previousLevel: number;
  readonly newLevel: DragonEvolutionLevel;
  readonly stagesApplied: readonly DragonUpgradeStage[];
  readonly bonusGoldAdded: number;
  readonly duplicateBlocked: boolean;
  readonly wallet: GoldWalletState;
}

/**
 * Atomically advances Efsanevi Ejderha's verified evolution level (1..5) and grants
 * per-stage gold bonuses strictly ONCE per stage (`dragon_evo_stage_${stage}_gold_once`).
 * Never downgrades an existing higher Dragon level and never double-credits any stage
 * even across mixed single-upgrade + full-evolution restore flows.
 */
export function grantVerifiedDragonEvolution(
  wallet: GoldWalletState,
  params: {
    readonly transactionKey: string;
    readonly targetLevel: DragonUpgradeStage;
    readonly stages: readonly DragonUpgradeStage[];
    readonly allowGoldBonuses: boolean;
    readonly isAdminTest?: boolean;
    readonly timestampMs?: number;
    readonly storage?: WalletStorageLike | null;
    readonly persist?: boolean;
  }
): GrantDragonEvolutionOutcome {
  const prevLevel = getDragonEvolutionLevel(wallet);
  if (params.isAdminTest) {
    return {
      ok: false,
      previousLevel: prevLevel,
      newLevel: clampDragonEvolutionLevel(Math.max(1, prevLevel)),
      stagesApplied: [],
      bonusGoldAdded: 0,
      duplicateBlocked: false,
      wallet,
    };
  }

  const ts = params.timestampMs ?? Date.now();
  const safeTarget = clampDragonEvolutionLevel(
    Math.max(2, Math.min(DRAGON_MAX_EVOLUTION_LEVEL, params.targetLevel))
  );
  const nextLevel = clampDragonEvolutionLevel(Math.max(prevLevel || 1, safeTarget));

  const alreadyOwned = isDragonHelperOwned(wallet);
  const nextOwnedIds = alreadyOwned
    ? wallet.ownedItemIds
    : [...wallet.ownedItemIds, DRAGON_HELPER_ID];
  const nextUnlocked = syncPermanentCatalogHelperUnlocks(
    wallet.unlockedCatalogHelperIds ?? [],
    1,
    nextOwnedIds
  );

  let bonusGoldAdded = 0;
  const stagesApplied: DragonUpgradeStage[] = [];
  const newKeys: string[] = [];
  const existingKeys = new Set(wallet.claimedRewardKeys);
  const txKey = `dragon_evo_tx:${params.transactionKey}`;
  const txAlreadyClaimed = existingKeys.has(txKey);

  if (params.allowGoldBonuses && !txAlreadyClaimed) {
    for (const stage of params.stages) {
      const stageSpec = DRAGON_EVOLUTION_STAGES[stage]?.upgradeFromPrevious;
      if (!stageSpec) continue;
      const stageKey = getDragonStageGoldClaimKey(stage);
      if (existingKeys.has(stageKey)) continue;
      existingKeys.add(stageKey);
      newKeys.push(stageKey);
      stagesApplied.push(stage);
      bonusGoldAdded += stageSpec.bonusGold;
    }
  }
  if (params.transactionKey && !existingKeys.has(txKey)) {
    newKeys.push(txKey);
  }

  const nextBalance = wallet.balance + bonusGoldAdded;
  const nextTotalEarned = wallet.totalEarned + bonusGoldAdded;
  const nextClaimedKeys = [...newKeys, ...wallet.claimedRewardKeys].slice(
    0,
    MAX_CLAIMED_REWARD_KEYS
  );

  const nextHistory =
    bonusGoldAdded > 0
      ? [
          {
            id: `tx_dragon_evo_${nextLevel}_${ts}`.slice(0, 80),
            timestampMs: ts,
            type: 'earn' as const,
            source: 'google_play_purchase' as const,
            amount: bonusGoldAdded,
            balanceAfter: nextBalance,
            label:
              stagesApplied.length > 1
                ? `Ejderha Tam Gelişim → Sv. ${nextLevel} (+${bonusGoldAdded.toLocaleString('tr-TR')} Altın)`
                : `Ejderha Gelişimi → Sv. ${nextLevel} (+${bonusGoldAdded.toLocaleString('tr-TR')} Altın)`,
            itemId: DRAGON_HELPER_ID,
          },
          ...wallet.history,
        ].slice(0, MAX_GOLD_HISTORY_ENTRIES)
      : wallet.history;

  const nextWallet: GoldWalletState = syncActiveDifficultySlice({
    ...wallet,
    balance: nextBalance,
    totalEarned: nextTotalEarned,
    ownedItemIds: nextOwnedIds,
    unlockedCatalogHelperIds: nextUnlocked,
    helperLevels: {
      ...wallet.helperLevels,
      [DRAGON_HELPER_ID]: nextLevel,
    },
    history: nextHistory,
    claimedRewardKeys: nextClaimedKeys,
  });

  if (params.persist !== false) {
    saveGoldWallet(nextWallet, params.storage);
  }

  return {
    ok: true,
    previousLevel: prevLevel,
    newLevel: nextLevel,
    stagesApplied,
    bonusGoldAdded,
    duplicateBlocked: params.allowGoldBonuses && bonusGoldAdded === 0,
    wallet: nextWallet,
  };
}

/**
 * Syncs permanent catalog helper silhouette unlocks whenever the player reaches higher levels.
 * Once a helper silhouette is unlocked, it stays unlocked permanently across reloads.
 */
export function syncWalletCatalogHelperUnlocks(
  wallet: GoldWalletState,
  playerMaxLevel: number,
  options?: {
    readonly isAdminTest?: boolean;
    readonly storage?: WalletStorageLike | null;
    readonly persist?: boolean;
  }
): GoldWalletState {
  const prev = wallet.unlockedCatalogHelperIds ?? [];
  const next = syncPermanentCatalogHelperUnlocks(prev, playerMaxLevel, wallet.ownedItemIds);
  if (
    next.length === prev.length &&
    next.every((id, idx) => prev[idx] === id)
  ) {
    return wallet;
  }
  const nextWallet: GoldWalletState = syncActiveDifficultySlice({
    ...wallet,
    unlockedCatalogHelperIds: next,
  });
  if (!options?.isAdminTest && options?.persist !== false) {
    saveGoldWallet(nextWallet, options?.storage);
  }
  return nextWallet;
}

export interface PurchaseCatalogHelperResult {
  readonly ok: boolean;
  readonly code?:
    | 'ADMIN_TEST_BLOCKED'
    | 'ITEM_NOT_FOUND'
    | 'ALREADY_OWNED'
    | 'LOCKED'
    | 'WRONG_CURRENCY'
    | 'INSUFFICIENT_GOLD'
    | 'PERSISTENCE_FAILED';
  readonly error?: string;
  readonly helper?: CatalogHelperDefinition;
  readonly spentGold: number;
  readonly wallet: GoldWalletState;
}

/**
 * Atomically purchases one of the 12 Catalog Helper Ghosts with Gold, enforcing:
 * - Dual-condition lock (Player Level + Required Difficulty unlock)
 * - Ownership idempotency (never buy twice)
 * - Atomic gold deduction & rollback safety
 */
export function purchaseCatalogHelperWithGold(
  wallet: GoldWalletState,
  helperId: CatalogHelperId,
  lockContext: {
    readonly playerMaxLevel: number;
    readonly unlockedDifficulties: readonly DifficultyId[];
    readonly allowOptionalGoldPrice?: boolean;
  },
  options?: {
    readonly isAdminTest?: boolean;
    readonly storage?: WalletStorageLike | null;
    readonly persist?: boolean;
    readonly timestampMs?: number;
  }
): PurchaseCatalogHelperResult {
  if (options?.isAdminTest) {
    return {
      ok: false,
      code: 'ADMIN_TEST_BLOCKED',
      error: 'Admin test modunda yardımcı hayalet satın alınamaz.',
      spentGold: 0,
      wallet,
    };
  }
  const helper = getCatalogHelperDefinition(helperId);
  if (!helper) {
    return {
      ok: false,
      code: 'ITEM_NOT_FOUND',
      error: 'Yardımcı hayalet bulunamadı.',
      spentGold: 0,
      wallet,
    };
  }
  if (wallet.ownedItemIds.includes(helper.id)) {
    return {
      ok: false,
      code: 'ALREADY_OWNED',
      error: `${helper.name} zaten sende mevcut.`,
      helper,
      spentGold: 0,
      wallet,
    };
  }
  if (isCatalogHelperPremiumPackOnly(helper.id)) {
    return {
      ok: false,
      code: 'WRONG_CURRENCY',
      error: `${helper.name} ayrı Efsanevi Premium Paket olarak sunulacaktır.`,
      helper,
      spentGold: 0,
      wallet,
    };
  }
  const goldPrice =
    helper.currency === 'gold'
      ? helper.price
      : lockContext.allowOptionalGoldPrice && helper.optionalGoldPrice
        ? helper.optionalGoldPrice
        : null;
  if (goldPrice === null) {
    return {
      ok: false,
      code: 'WRONG_CURRENCY',
      error: `${helper.name} Kristal ile satın alınabilir.`,
      helper,
      spentGold: 0,
      wallet,
    };
  }

  const permanentlyUnlocked = (wallet.unlockedCatalogHelperIds ?? []).includes(helper.id);
  const lockCheck = evaluateShopPurchaseLock({
    paymentCurrency: 'gold',
    requiredLevel: helper.unlockLevel,
    requiredDifficulty: helper.requiredDifficulty,
    playerMaxLevel: lockContext.playerMaxLevel,
    unlockedDifficulties: lockContext.unlockedDifficulties,
    permanentlyUnlocked,
  });
  if (!lockCheck.allowed) {
    return {
      ok: false,
      code: 'LOCKED',
      error: lockCheck.reason ?? 'Bu yardımcı hayalet henüz kilitli.',
      helper,
      spentGold: 0,
      wallet,
    };
  }

  if (wallet.balance < goldPrice) {
    return {
      ok: false,
      code: 'INSUFFICIENT_GOLD',
      error: `Yetersiz altın! Gerekli: ${goldPrice.toLocaleString('tr-TR')}, Mevcut: ${wallet.balance.toLocaleString('tr-TR')}.`,
      helper,
      spentGold: 0,
      wallet,
    };
  }

  const ts = options?.timestampMs ?? Date.now();
  const activeDiff = resolveDifficultyId(wallet.activeDifficulty ?? DEFAULT_DIFFICULTY);
  const purchaseKey = `owned_buy:${activeDiff}:${helper.id}`;
  const spendRes = spendGoldFromWallet(wallet, {
    amount: goldPrice,
    label: `Yardımcı Hayalet: ${helper.name}`,
    itemId: helper.id,
    idempotencyKey: purchaseKey,
    isAdminTest: false,
    timestampMs: ts,
  });
  if (!spendRes.ok) {
    return {
      ok: false,
      code: spendRes.code === 'INSUFFICIENT_GOLD' ? 'INSUFFICIENT_GOLD' : 'ALREADY_OWNED',
      error: spendRes.error,
      helper,
      spentGold: 0,
      wallet,
    };
  }

  const nextUnlocked = syncPermanentCatalogHelperUnlocks(
    spendRes.wallet.unlockedCatalogHelperIds ?? [],
    lockContext.playerMaxLevel,
    [...spendRes.wallet.ownedItemIds, helper.id]
  );
  const nextWallet: GoldWalletState = syncActiveDifficultySlice({
    ...spendRes.wallet,
    ownedItemIds: [...spendRes.wallet.ownedItemIds, helper.id],
    helperLevels: {
      ...spendRes.wallet.helperLevels,
      [helper.id]: 1,
    },
    equippedHelperId: spendRes.wallet.equippedHelperId ?? helper.id,
    unlockedCatalogHelperIds: nextUnlocked,
  });

  if (options?.persist !== false) {
    const saved = saveGoldWallet(nextWallet, options?.storage);
    if (!saved && (options?.storage || typeof window !== 'undefined')) {
      return {
        ok: false,
        code: 'PERSISTENCE_FAILED',
        error: 'Satın alma kaydedilemediği için işlem güvenle iptal edildi.',
        helper,
        spentGold: 0,
        wallet,
      };
    }
  }

  return {
    ok: true,
    helper,
    spentGold: goldPrice,
    wallet: nextWallet,
  };
}

/**
 * Grants permanent ownership of a Catalog Helper Ghost after an atomic Elmas (Crystal) purchase.
 */
export function grantPurchasedCatalogHelperToWallet(
  wallet: GoldWalletState,
  helperId: CatalogHelperId,
  options?: {
    readonly isAdminTest?: boolean;
    readonly storage?: WalletStorageLike | null;
    readonly persist?: boolean;
  }
): { readonly ok: boolean; readonly wallet: GoldWalletState } {
  if (options?.isAdminTest) return { ok: false, wallet };
  const helper = getCatalogHelperDefinition(helperId);
  if (!helper) return { ok: false, wallet };
  if (wallet.ownedItemIds.includes(helper.id)) {
    return { ok: true, wallet };
  }
  const nextUnlocked = syncPermanentCatalogHelperUnlocks(
    wallet.unlockedCatalogHelperIds ?? [],
    helper.unlockLevel,
    [...wallet.ownedItemIds, helper.id]
  );
  const nextWallet: GoldWalletState = syncActiveDifficultySlice({
    ...wallet,
    ownedItemIds: [...wallet.ownedItemIds, helper.id],
    helperLevels: {
      ...wallet.helperLevels,
      [helper.id]: 1,
    },
    equippedHelperId: wallet.equippedHelperId ?? helper.id,
    unlockedCatalogHelperIds: nextUnlocked,
  });
  if (options?.persist !== false) {
    const saved = saveGoldWallet(nextWallet, options?.storage);
    if (!saved && (options?.storage || typeof window !== 'undefined')) {
      return { ok: false, wallet };
    }
  }
  return { ok: true, wallet: nextWallet };
}

/**
 * Legacy no-op preserved for API compatibility (wearable accessories removed).
 */
export function unequipAllAccessories(
  wallet: GoldWalletState,
  options?: {
    readonly isAdminTest?: boolean;
    readonly storage?: WalletStorageLike | null;
    readonly persist?: boolean;
  }
): { readonly ok: boolean; readonly removedCount: number; readonly wallet: GoldWalletState } {
  if (options?.isAdminTest) {
    return { ok: false, removedCount: 0, wallet };
  }
  return { ok: true, removedCount: 0, wallet };
}

export function isShopItemEquipped(wallet: GoldWalletState, itemId: string): boolean {
  if (isPhoenixHelperId(itemId) || isCatalogHelperId(itemId)) {
    return wallet.equippedHelperId === itemId;
  }
  const item = getShopCatalogItem(itemId);
  if (!item) return false;
  if (item.category === 'helper') return wallet.equippedHelperId === item.id;
  if (item.category === 'effect') return wallet.equippedEffectId === item.id;
  return false;
}

// ============================================================================
// Stage 5C: Real 5-Difficulty Level 1–20 Gold Economy Simulation
// ============================================================================

export interface DifficultyEconomySimulation {
  readonly difficulty: DifficultyId;
  readonly label: string;
  readonly goldMultiplier: number;
  readonly estimatedGhostsCaughtL1To20: number;
  readonly ghostAndDropGold: number;
  readonly levelClearGold: number;
  readonly bossGold: number;
  readonly milestoneGold: number;
  readonly totalGoldL1To20: number;
  readonly canAffordStarterHelper: boolean;
  readonly canAffordStarterPlusAccessory: boolean;
}

const WEALTHY_COIN_EV = WEALTHY_GHOST_COIN_WEIGHTS.reduce(
  (sum, entry) => sum + entry.coins * entry.probability,
  0
);

/**
 * Simulates real expected gold earnings across Levels 1–20 for a given difficulty
 * using the actual doubled Level 1–20 EXP targets, character spawn weights,
 * Zengin Hayalet coin EV, tap-to-collect Gold Drop rates, plus structured
 * level-clear, Boss, and milestone rewards.
 */
export function simulateDifficultyEconomyL1To20(
  difficulty: DifficultyId = DEFAULT_DIFFICULTY,
  avgStars: 1 | 2 | 3 = 2,
  avgComboMultiplier = 2.0
): DifficultyEconomySimulation {
  const safeDiff = resolveDifficultyId(difficulty);
  const profile = getDifficultyProfile(safeDiff);
  const goldMult = getDifficultyGoldMultiplier(safeDiff);

  let estimatedGhostsCaughtL1To20 = 0;
  let ghostAndDropGoldRaw = 0;
  let levelClearGold = 0;
  let bossGold = 0;
  let milestoneGold = 0;

  for (let level = 1; level <= MAX_PLAYABLE_RELEASE_LEVEL; level++) {
    milestoneGold += calculateLevelMilestoneGold(level, safeDiff);

    if (level % 10 === 0) {
      bossGold += calculateBossDefeatGold(level, safeDiff, true);
      // Boss final defeat also rolls a single drop chance
      const bossKind: GhostKind = level === 10 ? 'rare' : 'giant';
      ghostAndDropGoldRaw +=
        getEffectiveGoldDropRate(bossKind, level) * getGoldDropAmount(bossKind);
      continue;
    }

    levelClearGold += calculateLevelClearGold(level, avgStars, safeDiff, 0);

    const cfg = getLevelConfig(level, safeDiff);
    const avgBaseXp = estimateExpectedBaseXp(cfg.characterWeights);
    const avgXpPerCatch = Math.max(
      1,
      avgBaseXp * profile.multiplier * Math.max(1, avgComboMultiplier)
    );
    const catchesInLevel = Math.ceil(cfg.requiredXp / avgXpPerCatch);
    estimatedGhostsCaughtL1To20 += catchesInLevel;

    // Weight-normalized expected gold per catch (Wealthy direct coins + rare gold drops)
    const entries = Object.entries(cfg.characterWeights) as [GhostKind, number][];
    const totalWeight = entries.reduce((acc, [, w]) => acc + Math.max(0, w), 0) || 1;

    let expectedGoldPerCatch = 0;
    for (const [kind, rawW] of entries) {
      const p = Math.max(0, rawW) / totalWeight;
      if (p <= 0) continue;
      if (kind === 'wealthy') {
        expectedGoldPerCatch += p * WEALTHY_COIN_EV;
      } else {
        // Assume players tap ~75% of rare swamp gold drops
        expectedGoldPerCatch +=
          p * getEffectiveGoldDropRate(kind, level) * getGoldDropAmount(kind) * 0.75;
      }
    }
    ghostAndDropGoldRaw += catchesInLevel * expectedGoldPerCatch;
  }

  const ghostAndDropGold = Math.round(ghostAndDropGoldRaw);
  const totalGoldL1To20 = ghostAndDropGold + levelClearGold + bossGold + milestoneGold;

  return {
    difficulty: safeDiff,
    label: profile.label,
    goldMultiplier: goldMult,
    estimatedGhostsCaughtL1To20,
    ghostAndDropGold,
    levelClearGold,
    bossGold,
    milestoneGold,
    totalGoldL1To20,
    canAffordStarterHelper: totalGoldL1To20 >= 100,
    canAffordStarterPlusAccessory: totalGoldL1To20 >= 145,
  };
}

export function simulateAllDifficultiesEconomyL1To20(
  avgStars: 1 | 2 | 3 = 2
): readonly DifficultyEconomySimulation[] {
  return DIFFICULTY_ORDER.map((diff) => simulateDifficultyEconomyL1To20(diff, avgStars));
}

// ============================================================================
// Stage 9: Earned Treasure Chest Cosmetic Grant (Zero Paid Gacha)
// ============================================================================

export interface GrantRewardCosmeticResult {
  readonly ok: boolean;
  readonly alreadyOwned: boolean;
  readonly blockedByAdmin: boolean;
  readonly item?: ShopCatalogItem;
  readonly wallet: GoldWalletState;
}

/**
 * Grants an earned Effect or Active Ability charge directly into the shared GoldWallet
 * without spending gold. Strictly isolated from Admin Test Mode.
 */
export function grantRewardCosmeticToWallet(
  wallet: GoldWalletState,
  itemId: string,
  options?: {
    readonly isAdminTest?: boolean;
    readonly sourceLabel?: string;
    readonly timestampMs?: number;
  }
): GrantRewardCosmeticResult {
  if (options?.isAdminTest) {
    return {
      ok: false,
      alreadyOwned: false,
      blockedByAdmin: true,
      wallet,
    };
  }

  const item = getShopCatalogItem(itemId);
  if (!item || (item.category !== 'effect' && item.category !== 'ability')) {
    return {
      ok: false,
      alreadyOwned: false,
      blockedByAdmin: false,
      wallet,
    };
  }

  if (item.category === 'ability' && isAbilityId(item.id)) {
    const res = grantAbilityChargeToWallet(wallet, item.id, 1, {
      isAdminTest: options?.isAdminTest,
      sourceLabel: options?.sourceLabel,
      timestampMs: options?.timestampMs,
    });
    return {
      ok: res.ok,
      alreadyOwned: res.atMaxStack,
      blockedByAdmin: res.blockedByAdmin,
      item,
      wallet: res.wallet,
    };
  }

  if (wallet.ownedItemIds.includes(item.id)) {
    return {
      ok: false,
      alreadyOwned: true,
      blockedByAdmin: false,
      item,
      wallet,
    };
  }

  const ts = options?.timestampMs ?? Date.now();
  const rewardKey = `chest_grant:${item.id}`;
  const nextKeys = [rewardKey, ...wallet.claimedRewardKeys].slice(0, MAX_CLAIMED_REWARD_KEYS);

  const nextEquippedEffectId =
    item.category === 'effect' && !wallet.equippedEffectId
      ? item.id
      : wallet.equippedEffectId;

  const entry: GoldTransactionEntry = {
    id: `tx_chest_item_${item.id}_${ts}`,
    timestampMs: ts,
    type: 'earn',
    source: 'treasure_chest',
    amount: 0,
    balanceAfter: wallet.balance,
    label: options?.sourceLabel?.trim() || `Sandık Ödülü: ${item.name}`,
    itemId: item.id,
  };

  return {
    ok: true,
    alreadyOwned: false,
    blockedByAdmin: false,
    item,
    wallet: {
      ...wallet,
      ownedItemIds: [...wallet.ownedItemIds, item.id],
      equippedAccessories: {},
      equippedEffectId: nextEquippedEffectId,
      history: [entry, ...wallet.history].slice(0, MAX_GOLD_HISTORY_ENTRIES),
      claimedRewardKeys: nextKeys,
    },
  };
}

