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
import {
  ABILITY_MAX_CHARGES,
  type AbilityChargesMap,
  type AbilityId,
  createEmptyAbilityCharges,
  getAbilityDefinition,
  isAbilityId,
  normalizeAbilityCharges,
} from './abilities';
import {
  type AccessorySubgroup,
  getHelperUpgradeCost,
  getShopCatalogItem,
  HELPER_MAX_LEVEL,
  type ShopCatalogItem,
} from './shopCatalog';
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

export interface GoldWalletState {
  readonly version: 1;
  /** Shared live gold balance across all 5 difficulties */
  readonly balance: number;
  /** Lifetime cumulative gold earned */
  readonly totalEarned: number;
  /** Lifetime cumulative gold spent in the shop */
  readonly totalSpent: number;
  /** Permanently owned shop item IDs (helpers and effects; legacy acc_* IDs preserved harmlessly) */
  readonly ownedItemIds: readonly string[];
  /** Consumable charge inventory (0..9) for each of the 5 Active Abilities */
  readonly abilityCharges: AbilityChargesMap;
  /** Upgrade level (1..5) for each owned Helper Ghost */
  readonly helperLevels: Readonly<Record<string, number>>;
  /** Currently selected Helper Ghost ID (or null) */
  readonly equippedHelperId: string | null;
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
 * Base first-clear gold rewards for non-Boss levels by map zone and stars earned.
 * On replay, only positive star upgrades grant the delta — preventing infinite L1 farming.
 */
export const LEVEL_CLEAR_BASE_GOLD_BY_STAR = Object.freeze({
  map1: Object.freeze({ 1: 1, 2: 1, 3: 2 }), // Levels 1-9
  map2: Object.freeze({ 1: 1, 2: 2, 3: 3 }), // Levels 11-19
  map3Plus: Object.freeze({ 1: 2, 2: 3, 3: 5 }), // Future Levels 21+
});

/**
 * Base Boss defeat gold rewards (replaces regular level-clear on Boss levels; never stacks).
 * First defeat grants full Boss bounty; subsequent replays grant a small repeat bonus.
 */
export const BOSS_FIRST_CLEAR_BASE_GOLD: Readonly<Record<number, number>> = Object.freeze({
  10: 16,
  20: 28,
  30: 40,
  40: 55,
  50: 72,
});

export const BOSS_REPEAT_CLEAR_BASE_GOLD: Readonly<Record<number, number>> = Object.freeze({
  10: 2,
  20: 4,
  30: 6,
  40: 8,
  50: 10,
});

/**
 * One-time per-difficulty Level Milestone gold rewards (Levels 5, 10, 15, 20).
 */
export const LEVEL_MILESTONE_BASE_GOLD: Readonly<Record<number, number>> = Object.freeze({
  5: 6,
  10: 10,
  15: 14,
  20: 22,
});

/**
 * 7-day repeating Daily Login gold schedule (total 78 gold/week — supplemental, non-inflationary).
 */
export const DAILY_LOGIN_GOLD_SCHEDULE: readonly number[] = Object.freeze([
  5, // Gün 1
  6, // Gün 2
  8, // Gün 3
  10, // Gün 4
  12, // Gün 5
  15, // Gün 6
  22, // Gün 7 (Haftalık Bonus)
]);

/**
 * Rebalanced Daily Quest gold tiers (supplemental to ghost catching, non-inflationary).
 */
export const DAILY_QUEST_GOLD_REWARDS = Object.freeze({
  easy: 6,
  medium: 8,
  hard: 14,
});

/**
 * Rebalanced Achievement gold tiers (one-time claims).
 */
export const ACHIEVEMENT_GOLD_REWARDS = Object.freeze({
  bronze: 12,
  silver: 18,
  gold: 30,
  master: 45,
});

/**
 * Rebalanced Treasure Chest gold ranges (Normal: 1-5, Gold: 3-6, Special rare gold: 15-25).
 */
export const TREASURE_CHEST_GOLD_RANGES = Object.freeze({
  bronze: Object.freeze({ min: 1, max: 5 }),
  silver: Object.freeze({ min: 3, max: 6 }),
  gold: Object.freeze({ min: 15, max: 25 }),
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
  const targetGold = Math.round(zoneTable[starsEarned] * mult);
  const prevGold =
    previousBestStars === 1 || previousBestStars === 2 || previousBestStars === 3
      ? Math.round(zoneTable[previousBestStars] * mult)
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
  const base = table[safeLevel] ?? Math.round((safeLevel / 10) * (isFirstDefeat ? 20 : 4));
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

export function createInitialGoldWallet(openingBalance = 0): GoldWalletState {
  const safeBalance = Math.max(0, Math.floor(Number.isFinite(openingBalance) ? openingBalance : 0));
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
    helperLevels: {},
    equippedHelperId: null,
    equippedAccessories: {},
    equippedEffectId: null,
    history,
    claimedRewardKeys: [],
    rewardedLevelStars: {},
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

export function normalizeGoldWallet(raw: unknown): GoldWalletState {
  if (!raw || typeof raw !== 'object') {
    return createInitialGoldWallet(0);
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
    rawEquippedHelper && getShopCatalogItem(rawEquippedHelper)?.category === 'helper'
      ? rawEquippedHelper
      : null;

  // Legacy equippedAccessories cleared safely (wearable accessories permanently retired)
  const equippedAccessories: Readonly<Partial<Record<AccessorySubgroup, string>>> = {};

  const abilityCharges = normalizeAbilityCharges(obj.abilityCharges);

  const rawEquippedEffect =
    typeof obj.equippedEffectId === 'string' && ownedSet.has(obj.equippedEffectId)
      ? obj.equippedEffectId
      : null;
  const equippedEffectId =
    rawEquippedEffect && getShopCatalogItem(rawEquippedEffect)?.category === 'effect'
      ? rawEquippedEffect
      : null;

  return {
    version: 1,
    balance,
    totalEarned,
    totalSpent,
    ownedItemIds: ownedList,
    abilityCharges,
    helperLevels,
    equippedHelperId,
    equippedAccessories,
    equippedEffectId,
    history,
    claimedRewardKeys: claimedKeys,
    rewardedLevelStars,
    dailyLogin: {
      lastClaimDate,
      streakDay,
      totalClaims,
    },
  };
}

export function loadGoldWallet(
  fallbackOpeningBalance = 0,
  storage?: WalletStorageLike | null
): GoldWalletState {
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) {
    return createInitialGoldWallet(fallbackOpeningBalance);
  }
  try {
    const raw = store.getItem(GOLD_WALLET_STORAGE_KEY);
    if (!raw) {
      const initial = createInitialGoldWallet(fallbackOpeningBalance);
      saveGoldWallet(initial, store);
      return initial;
    }
    const parsed = JSON.parse(raw);
    const normalized = normalizeGoldWallet(parsed);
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
    return createInitialGoldWallet(fallbackOpeningBalance);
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
  const canClaimToday = lastDate !== todayDateKey;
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
  const purchaseKey = `owned_buy:${item.id}`;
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
    wallet.claimedRewardKeys.includes(purchaseKey)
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
      const nextCharges = Math.min(
        ABILITY_MAX_CHARGES,
        (wallet.abilityCharges[abilityId] ?? 0) + 1
      );
      const entry: GoldTransactionEntry = {
        id: reqKey ? `tx_${reqKey}` : `tx_buy_${item.id}_${ts}`,
        timestampMs: ts,
        type: 'spend',
        source: 'shop_purchase',
        amount: item.price,
        balanceAfter: nextBalance,
        label: `Yetenek Alındı: ${item.name} (Stok ${nextCharges})`,
        itemId: item.id,
      };
      const nextKeys = [
        ...(reqKey ? [reqKey] : []),
        ...wallet.claimedRewardKeys,
      ].slice(0, MAX_CLAIMED_REWARD_KEYS);

      const nextWallet: GoldWalletState = {
        ...wallet,
        balance: nextBalance,
        totalSpent: wallet.totalSpent + item.price,
        abilityCharges: {
          ...wallet.abilityCharges,
          [abilityId]: nextCharges,
        },
        history: [entry, ...wallet.history].slice(0, MAX_GOLD_HISTORY_ENTRIES),
        claimedRewardKeys: nextKeys,
      };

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

    const nextWallet: GoldWalletState = {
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
    };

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
 * Consumes 1 charge of an active ability from the shared wallet and persists atomically.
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
  const current = wallet.abilityCharges[abilityId] ?? 0;
  if (options?.isAdminTest) {
    return { ok: true, remainingCharges: current, wallet };
  }
  if (current <= 0) {
    return { ok: false, remainingCharges: 0, wallet };
  }
  const remainingCharges = Math.max(0, current - 1);
  const nextWallet: GoldWalletState = {
    ...wallet,
    abilityCharges: {
      ...wallet.abilityCharges,
      [abilityId]: remainingCharges,
    },
  };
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
 * Grants 1+ consumable charges of an active ability (e.g. from Treasure Chest or Daily Login)
 * up to ABILITY_MAX_CHARGES. Strictly isolated from Admin Test Mode.
 */
export function grantAbilityChargeToWallet(
  wallet: GoldWalletState,
  abilityId: AbilityId,
  count = 1,
  options?: {
    readonly isAdminTest?: boolean;
    readonly sourceLabel?: string;
    readonly timestampMs?: number;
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
  const safeCount = Math.max(1, Math.floor(count));
  const current = wallet.abilityCharges[abilityId] ?? 0;
  if (current >= ABILITY_MAX_CHARGES) {
    return {
      ok: false,
      addedCount: 0,
      atMaxStack: true,
      blockedByAdmin: false,
      wallet,
    };
  }
  const nextCharges = Math.min(ABILITY_MAX_CHARGES, current + safeCount);
  const addedCount = nextCharges - current;
  const def = getAbilityDefinition(abilityId);
  const ts = options?.timestampMs ?? Date.now();
  const entry: GoldTransactionEntry = {
    id: `tx_ability_grant_${abilityId}_${ts}`,
    timestampMs: ts,
    type: 'earn',
    source: 'treasure_chest',
    amount: 0,
    balanceAfter: wallet.balance,
    label: options?.sourceLabel?.trim() || `Yetenek Ödülü: +${addedCount} ${def.name}`,
    itemId: abilityId,
  };
  return {
    ok: true,
    addedCount,
    atMaxStack: false,
    blockedByAdmin: false,
    wallet: {
      ...wallet,
      abilityCharges: {
        ...wallet.abilityCharges,
        [abilityId]: nextCharges,
      },
      history: [entry, ...wallet.history].slice(0, MAX_GOLD_HISTORY_ENTRIES),
    },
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
    const upgradeKey = `upgrade:${item.id}:L${nextLevel}`;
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

    const nextWallet: GoldWalletState = {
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
    };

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
    nextWallet = {
      ...wallet,
      equippedHelperId: already ? null : item.id,
    };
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

