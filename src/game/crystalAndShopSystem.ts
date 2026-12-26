import {
  ABILITY_DEFINITIONS,
  ABILITY_IDS,
  type AbilityId,
} from './abilities';
import {
  DEFAULT_DIFFICULTY,
  resolveDifficultyId,
  type DifficultyId,
} from './difficulty';
import {
  creditGoldToWallet,
  grantAbilityChargeToWallet,
  purchaseAbilityPack,
  saveGoldWallet,
  spendGoldFromWallet,
  syncActiveDifficultySlice,
  type GoldWalletState,
  type WalletStorageLike,
} from './goldEconomy';
import type { ChestDropRateRow, TreasureChestType } from './progressionSystem';
import {
  calculateDailyDealMultiBuyPricing,
  calculateShopMultiBuyPricing,
  CATALOG_HELPER_DEFINITIONS,
  clampCatalogHelperEvolutionLevel,
  DAILY_DEAL_MULTI_BUY_CONFIG,
  DIAMOND_TO_GOLD_BALANCE_RATIO,
  DRAGON_HELPER_ID,
  evaluateShopPurchaseLock,
  getProposedHelperUpgradeCost,
  GOLD_SHOP_DUAL_LOCKS,
  isCatalogHelperId,
  isHelperUpgradePricingApproved,
  SHOP_MULTI_BUY_CONFIG,
  type CatalogHelperId,
  type DailyDealMultiBuyPricing,
  type DailyDealQuantity,
  type HelperStageUpgradeCost,
  type ShopMultiBuyQuantity,
} from './economyConfig';

// ============================================================================
// Swamp Ghost Premium Economy:
// 1. Bataklık Kristali (Swamp Crystal) Separate Currency & Balanced Earning
// 2. Permanent +1 Can (Extra Life Capacity) Entitlements & HUD Formatting
// 3. Magic Item 1x / 3x / 5x Packs
// 4. Expandable Shop Chests (Gold, Special, Rare Item, Weekly Special)
// 5. Daily Deals (Free Gift, Discounted Pack, Crystal Special) + Trusted Clock
// 6. Configurable Timed Special Offers & Weekly Crystal Quests
// ============================================================================

export const SWAMP_CRYSTAL_STORAGE_KEY = 'swamp_ghost_crystal_wallet_v1';
export const PERMANENT_EXTRA_LIFE_STORAGE_KEY = 'swamp_ghost_perm_extra_lives_v1';
export const MAX_CRYSTAL_HISTORY_ENTRIES = 60;
export const MAX_CRYSTAL_REWARD_KEYS = 400;

export const BASE_MAX_LIVES = 3;
export const STANDARD_HEART_SLOTS_CAP = 5;
export const MAX_PERMANENT_EXTRA_LIFE_PACKS = 6; // Up to 5 hearts + 4 extra = 9 total capacity

export type CrystalSourceKind =
  | 'boss_victory'
  | 'special_quest'
  | 'weekly_quest'
  | 'special_achievement'
  | 'event_reward'
  | 'google_play_purchase'
  | 'shop_spend';

export interface CrystalTransactionEntry {
  readonly id: string;
  readonly timestampMs: number;
  readonly type: 'earn' | 'spend';
  readonly source: CrystalSourceKind;
  readonly amount: number;
  readonly balanceAfter: number;
  readonly label: string;
  readonly itemId?: string;
}

export type PremiumShopChestType = 'rare_item' | 'weekly_special';
export type AnyShopChestType = TreasureChestType | PremiumShopChestType;

export interface WeeklyQuestProgress {
  readonly weekKey: string;
  readonly catches: number;
  readonly levelsCompleted: number;
  readonly bossesDefeated: number;
  readonly claimedQuestIds: readonly string[];
}

export interface DailyDealsLedger {
  /** Monotonic trusted UTC date key YYYY-MM-DD (never rolls backward if device clock tampers) */
  readonly activeDateKey: string;
  /** Highest trusted timestamp ever observed (server clock watermark) */
  readonly lastTrustedTimeMs: number;
  readonly freeGiftClaimedDateKey: string | null;
  readonly discountClaimedDateKey: string | null;
  readonly crystalDealClaimedDateKey: string | null;
  /** Per-day multi-buy purchase counts keyed by `${dateKey}:${offerId}` (max 3 units per offer) */
  readonly mixedPurchasedByOfferKey?: Readonly<Record<string, number>>;
}

export interface SwampCrystalWalletState {
  readonly version: 1;
  readonly balance: number;
  readonly totalEarned: number;
  readonly totalSpent: number;
  readonly claimedRewardKeys: readonly string[];
  readonly history: readonly CrystalTransactionEntry[];
  /** Extra shop-exclusive chest inventory (rare_item & weekly_special) */
  readonly premiumChests: Readonly<Record<PremiumShopChestType, number>>;
  /** Owned collector badges / special items bought in Özel Ürünler */
  readonly ownedSpecialProductIds: readonly string[];
  /** Weekly Crystal Quests progress */
  readonly weeklyQuests: WeeklyQuestProgress;
  /** Anti-tamper Daily Deals claim tracker (strictly separate from Daily Login) */
  readonly dailyDeals: DailyDealsLedger;
}

/**
 * Separate persistent store for Permanent +1 Can real-money entitlements so
 * "Oyunu Sıfırla" NEVER wipes verified real-money permanent upgrades.
 */
export interface PermanentExtraLifeState {
  readonly version: 1;
  readonly purchasedPackCount: number;
  readonly verifiedTransactionKeys: readonly string[];
  readonly ownedTierProductIds: readonly string[];
  readonly updatedAtMs: number;
}

export interface LifeCapacityDisplay {
  readonly purchasedPacks: number;
  readonly maxLives: number;
  /** Standard hearts rendered in HUD (3, 4, or 5) */
  readonly heartSlots: 3 | 4 | 5;
  /** Extra capacity counter rendered next to the 5 hearts (+1, +2, +3, ...) */
  readonly extraCapacityCounter: number;
  readonly summaryLabel: string;
}

/**
 * Exact Permanent +1 Can capacity formula:
 * - 0 packs -> 3 kalp (max 3)
 * - 1 pack  -> 4 kalp (max 4)
 * - 2 packs -> 5 kalp (max 5)
 * - 3 packs -> 5 kalp + 1 ek can (max 6)
 * - 4 packs -> 5 kalp + 2 ek can (max 7)
 * - N packs (N >= 2) -> 5 kalp + (N - 2) ek can (max 3 + N)
 */
export function computeMaxLifeCapacity(purchasedPackCount: number): number {
  const safePacks = Math.max(0, Math.floor(Number(purchasedPackCount) || 0));
  return BASE_MAX_LIVES + safePacks;
}

export function formatLifeCapacityDisplay(purchasedPackCount: number): LifeCapacityDisplay {
  const safePacks = Math.max(0, Math.floor(Number(purchasedPackCount) || 0));
  const maxLives = computeMaxLifeCapacity(safePacks);
  const heartSlots = Math.min(STANDARD_HEART_SLOTS_CAP, maxLives) as 3 | 4 | 5;
  const extraCapacityCounter = Math.max(0, maxLives - STANDARD_HEART_SLOTS_CAP);
  const summaryLabel =
    extraCapacityCounter > 0
      ? `5 Kalp + ${extraCapacityCounter} Ek Can`
      : `${heartSlots} Kalp`;
  return {
    purchasedPacks: safePacks,
    maxLives,
    heartSlots,
    extraCapacityCounter,
    summaryLabel,
  };
}

export const HUD_MAX_VISIBLE_HEARTS = 3 as const;

export interface HudHeartsDisplayState {
  readonly visibleHeartSlots: 3;
  readonly filledHearts: 0 | 1 | 2 | 3;
  readonly emptyHearts: 0 | 1 | 2 | 3;
  readonly currentLives: number;
  readonly maxLives: number;
  readonly extraLivesOverflow: number;
  readonly extraLivesLabel: string | null;
}

/**
 * Pure gameplay HUD heart display mapping:
 * - Always renders at most 3 heart icons (`visibleHeartSlots === 3`).
 * - Any lives above 3 are displayed compactly next to the 3 hearts as `+N` (e.g. `+1`, `+2`, `+4`, `+5`).
 * - Purely visual/layout formatting; underlying life purchase, consumption, and capacity math stay untouched.
 */
export function computeHudHeartsDisplay(
  currentLives: number,
  maxLives: number
): HudHeartsDisplayState {
  const safeMax = Math.max(
    HUD_MAX_VISIBLE_HEARTS,
    Math.floor(Number.isFinite(maxLives) ? maxLives : HUD_MAX_VISIBLE_HEARTS)
  );
  const safeCurrent = Math.max(
    0,
    Math.floor(Number.isFinite(currentLives) ? currentLives : 0)
  );
  const filledHearts = Math.min(HUD_MAX_VISIBLE_HEARTS, safeCurrent) as 0 | 1 | 2 | 3;
  const emptyHearts = (HUD_MAX_VISIBLE_HEARTS - filledHearts) as 0 | 1 | 2 | 3;
  const extraLivesOverflow = Math.max(0, safeCurrent - HUD_MAX_VISIBLE_HEARTS);
  return {
    visibleHeartSlots: HUD_MAX_VISIBLE_HEARTS,
    filledHearts,
    emptyHearts,
    currentLives: safeCurrent,
    maxLives: safeMax,
    extraLivesOverflow,
    extraLivesLabel: extraLivesOverflow > 0 ? `+${extraLivesOverflow}` : null,
  };
}

export function createInitialPermanentExtraLifeState(
  nowMs = Date.now()
): PermanentExtraLifeState {
  return {
    version: 1,
    purchasedPackCount: 0,
    verifiedTransactionKeys: [],
    ownedTierProductIds: [],
    updatedAtMs: nowMs,
  };
}

export function normalizePermanentExtraLifeState(raw: unknown): PermanentExtraLifeState {
  if (!raw || typeof raw !== 'object') {
    return createInitialPermanentExtraLifeState();
  }
  const obj = raw as Record<string, unknown>;
  const verifiedTransactionKeys = Array.isArray(obj.verifiedTransactionKeys)
    ? Array.from(
        new Set(
          obj.verifiedTransactionKeys.filter(
            (k): k is string => typeof k === 'string' && k.trim().length > 0
          )
        )
      ).slice(-40)
    : [];
  const ownedTierProductIds = Array.isArray(obj.ownedTierProductIds)
    ? Array.from(
        new Set(
          obj.ownedTierProductIds.filter(
            (k): k is string => typeof k === 'string' && k.trim().length > 0
          )
        )
      )
    : [];
  const rawCount = Math.max(0, Math.floor(Number(obj.purchasedPackCount) || 0));
  const purchasedPackCount = Math.min(
    MAX_PERMANENT_EXTRA_LIFE_PACKS,
    Math.max(rawCount, ownedTierProductIds.length, verifiedTransactionKeys.length)
  );
  return {
    version: 1,
    purchasedPackCount,
    verifiedTransactionKeys,
    ownedTierProductIds,
    updatedAtMs:
      typeof obj.updatedAtMs === 'number' && Number.isFinite(obj.updatedAtMs)
        ? obj.updatedAtMs
        : Date.now(),
  };
}

function getDefaultStorage(): WalletStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadPermanentExtraLifeState(
  storage?: WalletStorageLike | null
): PermanentExtraLifeState {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return createInitialPermanentExtraLifeState();
  try {
    const raw = store.getItem(PERMANENT_EXTRA_LIFE_STORAGE_KEY);
    if (!raw) return createInitialPermanentExtraLifeState();
    return normalizePermanentExtraLifeState(JSON.parse(raw));
  } catch {
    return createInitialPermanentExtraLifeState();
  }
}

export function savePermanentExtraLifeState(
  state: PermanentExtraLifeState,
  storage?: WalletStorageLike | null
): boolean {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return false;
  try {
    store.setItem(
      PERMANENT_EXTRA_LIFE_STORAGE_KEY,
      JSON.stringify(normalizePermanentExtraLifeState(state))
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Applies a server-verified Permanent +1 Can entitlement idempotently.
 * Never double-counts the same transactionKey or tier productId across retries/restores.
 */
export function applyVerifiedPermanentExtraLife(
  state: PermanentExtraLifeState,
  params: {
    readonly transactionKey: string;
    readonly productId: string;
    readonly amount?: number;
    readonly isAdminTest?: boolean;
    readonly timestampMs?: number;
  }
): {
  readonly ok: boolean;
  readonly duplicate: boolean;
  readonly addedPacks: number;
  readonly state: PermanentExtraLifeState;
} {
  if (params.isAdminTest) {
    return { ok: false, duplicate: false, addedPacks: 0, state };
  }
  const txKey = params.transactionKey.trim();
  const productId = params.productId.trim();
  if (!txKey || !productId) {
    return { ok: false, duplicate: false, addedPacks: 0, state };
  }
  if (
    state.verifiedTransactionKeys.includes(txKey) ||
    state.ownedTierProductIds.includes(productId)
  ) {
    return { ok: true, duplicate: true, addedPacks: 0, state };
  }
  if (state.purchasedPackCount >= MAX_PERMANENT_EXTRA_LIFE_PACKS) {
    return { ok: false, duplicate: false, addedPacks: 0, state };
  }
  const add = Math.min(
    MAX_PERMANENT_EXTRA_LIFE_PACKS - state.purchasedPackCount,
    Math.max(1, Math.floor(params.amount ?? 1))
  );
  const nextState: PermanentExtraLifeState = {
    version: 1,
    purchasedPackCount: state.purchasedPackCount + add,
    verifiedTransactionKeys: [...state.verifiedTransactionKeys, txKey],
    ownedTierProductIds: [...state.ownedTierProductIds, productId],
    updatedAtMs: params.timestampMs ?? Date.now(),
  };
  return { ok: true, duplicate: false, addedPacks: add, state: nextState };
}

// ============================================================================
// Trusted UTC Date & ISO Week Helpers (Anti-Clock-Tampering)
// ============================================================================

export function formatUtcDateKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatIsoWeekKey(ms: number): string {
  const d = new Date(ms);
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getNextUtcMidnightMs(nowMs: number): number {
  const d = new Date(nowMs);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0);
}

/**
 * Resolves monotonic trusted time: never lets a rolled-back device clock move
 * earlier than the last server-verified or previously observed trusted timestamp.
 */
export function resolveMonotonicTrustedTimeMs(
  previousTrustedMs: number,
  candidateNowMs: number
): number {
  const safePrev = Number.isFinite(previousTrustedMs) && previousTrustedMs > 0 ? previousTrustedMs : 0;
  const safeCand = Number.isFinite(candidateNowMs) && candidateNowMs > 0 ? candidateNowMs : Date.now();
  return Math.max(safePrev, safeCand);
}

// ============================================================================
// Bataklık Kristali Wallet Persistence & Balanced In-Game Earning
// ============================================================================

export function createInitialSwampCrystalWallet(
  nowMs = Date.now()
): SwampCrystalWalletState {
  const dateKey = formatUtcDateKey(nowMs);
  const weekKey = formatIsoWeekKey(nowMs);
  return {
    version: 1,
    balance: 0,
    totalEarned: 0,
    totalSpent: 0,
    claimedRewardKeys: [],
    history: [],
    premiumChests: {
      rare_item: 0,
      weekly_special: 0,
    },
    ownedSpecialProductIds: [],
    weeklyQuests: {
      weekKey,
      catches: 0,
      levelsCompleted: 0,
      bossesDefeated: 0,
      claimedQuestIds: [],
    },
    dailyDeals: {
      activeDateKey: dateKey,
      lastTrustedTimeMs: nowMs,
      freeGiftClaimedDateKey: null,
      discountClaimedDateKey: null,
      crystalDealClaimedDateKey: null,
      mixedPurchasedByOfferKey: {},
    },
  };
}

export function normalizeSwampCrystalWallet(
  raw: unknown,
  nowMs = Date.now()
): SwampCrystalWalletState {
  const fallback = createInitialSwampCrystalWallet(nowMs);
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;

  const rawDaily = (obj.dailyDeals && typeof obj.dailyDeals === 'object'
    ? obj.dailyDeals
    : {}) as Record<string, unknown>;
  const savedTrusted =
    typeof rawDaily.lastTrustedTimeMs === 'number' && Number.isFinite(rawDaily.lastTrustedTimeMs)
      ? rawDaily.lastTrustedTimeMs
      : 0;
  const effectiveTrustedMs = resolveMonotonicTrustedTimeMs(savedTrusted, nowMs);
  const activeDateKey = formatUtcDateKey(effectiveTrustedMs);

  const rawWeekly = (obj.weeklyQuests && typeof obj.weeklyQuests === 'object'
    ? obj.weeklyQuests
    : {}) as Record<string, unknown>;
  const currentWeekKey = formatIsoWeekKey(effectiveTrustedMs);
  const isSameWeek = rawWeekly.weekKey === currentWeekKey;

  const rawChests = (obj.premiumChests && typeof obj.premiumChests === 'object'
    ? obj.premiumChests
    : {}) as Record<string, unknown>;

  return {
    version: 1,
    balance: Math.max(0, Math.floor(Number(obj.balance) || 0)),
    totalEarned: Math.max(0, Math.floor(Number(obj.totalEarned) || 0)),
    totalSpent: Math.max(0, Math.floor(Number(obj.totalSpent) || 0)),
    claimedRewardKeys: Array.isArray(obj.claimedRewardKeys)
      ? Array.from(
          new Set(
            obj.claimedRewardKeys.filter(
              (k): k is string => typeof k === 'string' && k.trim().length > 0
            )
          )
        ).slice(-MAX_CRYSTAL_REWARD_KEYS)
      : [],
    history: Array.isArray(obj.history)
      ? (obj.history as CrystalTransactionEntry[])
          .filter((e) => e && typeof e.id === 'string' && typeof e.amount === 'number')
          .slice(0, MAX_CRYSTAL_HISTORY_ENTRIES)
      : [],
    premiumChests: {
      rare_item: Math.max(0, Math.floor(Number(rawChests.rare_item) || 0)),
      weekly_special: Math.max(0, Math.floor(Number(rawChests.weekly_special) || 0)),
    },
    ownedSpecialProductIds: Array.isArray(obj.ownedSpecialProductIds)
      ? Array.from(
          new Set(
            obj.ownedSpecialProductIds.filter(
              (k): k is string => typeof k === 'string' && k.trim().length > 0
            )
          )
        )
      : [],
    weeklyQuests: isSameWeek
      ? {
          weekKey: currentWeekKey,
          catches: Math.max(0, Math.floor(Number(rawWeekly.catches) || 0)),
          levelsCompleted: Math.max(0, Math.floor(Number(rawWeekly.levelsCompleted) || 0)),
          bossesDefeated: Math.max(0, Math.floor(Number(rawWeekly.bossesDefeated) || 0)),
          claimedQuestIds: Array.isArray(rawWeekly.claimedQuestIds)
            ? rawWeekly.claimedQuestIds.filter((k): k is string => typeof k === 'string')
            : [],
        }
      : {
          weekKey: currentWeekKey,
          catches: 0,
          levelsCompleted: 0,
          bossesDefeated: 0,
          claimedQuestIds: [],
        },
    dailyDeals: {
      activeDateKey,
      lastTrustedTimeMs: effectiveTrustedMs,
      freeGiftClaimedDateKey:
        typeof rawDaily.freeGiftClaimedDateKey === 'string'
          ? rawDaily.freeGiftClaimedDateKey
          : null,
      discountClaimedDateKey:
        typeof rawDaily.discountClaimedDateKey === 'string'
          ? rawDaily.discountClaimedDateKey
          : null,
      crystalDealClaimedDateKey:
        typeof rawDaily.crystalDealClaimedDateKey === 'string'
          ? rawDaily.crystalDealClaimedDateKey
          : null,
      mixedPurchasedByOfferKey: (() => {
        const clean: Record<string, number> = {};
        if (
          rawDaily.mixedPurchasedByOfferKey &&
          typeof rawDaily.mixedPurchasedByOfferKey === 'object'
        ) {
          for (const [k, v] of Object.entries(
            rawDaily.mixedPurchasedByOfferKey as Record<string, unknown>
          )) {
            const count = Math.max(
              0,
              Math.min(DAILY_DEAL_MULTI_BUY_CONFIG.maxQuantity, Math.floor(Number(v) || 0))
            );
            if (count > 0 && k.startsWith(activeDateKey)) {
              clean[k] = count;
            }
          }
        }
        return clean;
      })(),
    },
  };
}

export function loadSwampCrystalWallet(
  storage?: WalletStorageLike | null,
  nowMs = Date.now()
): SwampCrystalWalletState {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return createInitialSwampCrystalWallet(nowMs);
  try {
    const raw = store.getItem(SWAMP_CRYSTAL_STORAGE_KEY);
    if (!raw) return createInitialSwampCrystalWallet(nowMs);
    return normalizeSwampCrystalWallet(JSON.parse(raw), nowMs);
  } catch {
    return createInitialSwampCrystalWallet(nowMs);
  }
}

export function saveSwampCrystalWallet(
  state: SwampCrystalWalletState,
  storage?: WalletStorageLike | null
): boolean {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return false;
  try {
    store.setItem(SWAMP_CRYSTAL_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function syncCrystalWalletWithTrustedTime(
  state: SwampCrystalWalletState,
  serverTimeMs: number
): SwampCrystalWalletState {
  const nextTrustedMs = resolveMonotonicTrustedTimeMs(
    state.dailyDeals.lastTrustedTimeMs,
    serverTimeMs
  );
  const nextDateKey = formatUtcDateKey(nextTrustedMs);
  const nextWeekKey = formatIsoWeekKey(nextTrustedMs);
  const weekReset = state.weeklyQuests.weekKey !== nextWeekKey;
  if (
    nextTrustedMs === state.dailyDeals.lastTrustedTimeMs &&
    nextDateKey === state.dailyDeals.activeDateKey &&
    !weekReset
  ) {
    return state;
  }
  return {
    ...state,
    weeklyQuests: weekReset
      ? {
          weekKey: nextWeekKey,
          catches: 0,
          levelsCompleted: 0,
          bossesDefeated: 0,
          claimedQuestIds: [],
        }
      : state.weeklyQuests,
    dailyDeals: {
      ...state.dailyDeals,
      activeDateKey: nextDateKey,
      lastTrustedTimeMs: nextTrustedMs,
    },
  };
}

export interface CrystalMutationResult {
  readonly ok: boolean;
  readonly duplicate: boolean;
  readonly blockedByAdmin: boolean;
  readonly delta: number;
  readonly error?: string;
  readonly wallet: SwampCrystalWalletState;
}

export function creditCrystalsToWallet(
  wallet: SwampCrystalWalletState,
  params: {
    readonly amount: number;
    readonly source: CrystalSourceKind;
    readonly label: string;
    readonly idempotencyKey?: string;
    readonly isAdminTest?: boolean;
    readonly timestampMs?: number;
  }
): CrystalMutationResult {
  if (params.isAdminTest) {
    return {
      ok: false,
      duplicate: false,
      blockedByAdmin: true,
      delta: 0,
      error: 'Admin Test Modunda Bataklık Kristali eklenmez.',
      wallet,
    };
  }
  const safeAmount = Math.floor(params.amount);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    return {
      ok: false,
      duplicate: false,
      blockedByAdmin: false,
      delta: 0,
      error: 'Geçersiz kristal miktarı.',
      wallet,
    };
  }
  const key = params.idempotencyKey?.trim();
  if (key && wallet.claimedRewardKeys.includes(key)) {
    return {
      ok: false,
      duplicate: true,
      blockedByAdmin: false,
      delta: 0,
      error: 'Bu kristal ödülü daha önce alındı.',
      wallet,
    };
  }
  const ts = params.timestampMs ?? Date.now();
  const nextBalance = wallet.balance + safeAmount;
  const entry: CrystalTransactionEntry = {
    id: `cr_earn_${params.source}_${ts}_${wallet.history.length}`,
    timestampMs: ts,
    type: 'earn',
    source: params.source,
    amount: safeAmount,
    balanceAfter: nextBalance,
    label: params.label.trim() || 'Bataklık Kristali Ödülü',
  };
  return {
    ok: true,
    duplicate: false,
    blockedByAdmin: false,
    delta: safeAmount,
    wallet: {
      ...wallet,
      balance: nextBalance,
      totalEarned: wallet.totalEarned + safeAmount,
      claimedRewardKeys: key
        ? [...wallet.claimedRewardKeys, key].slice(-MAX_CRYSTAL_REWARD_KEYS)
        : wallet.claimedRewardKeys,
      history: [entry, ...wallet.history].slice(0, MAX_CRYSTAL_HISTORY_ENTRIES),
    },
  };
}

export function spendCrystalsFromWallet(
  wallet: SwampCrystalWalletState,
  params: {
    readonly amount: number;
    readonly label: string;
    readonly itemId?: string;
    readonly idempotencyKey?: string;
    readonly isAdminTest?: boolean;
    readonly timestampMs?: number;
  }
): CrystalMutationResult {
  if (params.isAdminTest) {
    return {
      ok: false,
      duplicate: false,
      blockedByAdmin: true,
      delta: 0,
      error: 'Admin Test Modunda Bataklık Kristali harcanamaz.',
      wallet,
    };
  }
  const safeAmount = Math.floor(params.amount);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    return {
      ok: false,
      duplicate: false,
      blockedByAdmin: false,
      delta: 0,
      error: 'Geçersiz kristal tutarı.',
      wallet,
    };
  }
  const key = params.idempotencyKey?.trim();
  if (key && wallet.claimedRewardKeys.includes(key)) {
    return {
      ok: false,
      duplicate: true,
      blockedByAdmin: false,
      delta: 0,
      error: 'Bu kristal harcaması zaten tamamlandı.',
      wallet,
    };
  }
  if (wallet.balance < safeAmount) {
    return {
      ok: false,
      duplicate: false,
      blockedByAdmin: false,
      delta: 0,
      error: `Yetersiz Bataklık Kristali! ${safeAmount} kristal gerekiyor.`,
      wallet,
    };
  }
  const ts = params.timestampMs ?? Date.now();
  const nextBalance = wallet.balance - safeAmount;
  const entry: CrystalTransactionEntry = {
    id: `cr_spend_${params.itemId ?? 'shop'}_${ts}_${wallet.history.length}`,
    timestampMs: ts,
    type: 'spend',
    source: 'shop_spend',
    amount: safeAmount,
    balanceAfter: nextBalance,
    label: params.label.trim() || 'Kristal Harcaması',
    itemId: params.itemId,
  };
  return {
    ok: true,
    duplicate: false,
    blockedByAdmin: false,
    delta: -safeAmount,
    wallet: {
      ...wallet,
      balance: nextBalance,
      totalSpent: wallet.totalSpent + safeAmount,
      claimedRewardKeys: key
        ? [...wallet.claimedRewardKeys, key].slice(-MAX_CRYSTAL_REWARD_KEYS)
        : wallet.claimedRewardKeys,
      history: [entry, ...wallet.history].slice(0, MAX_CRYSTAL_HISTORY_ENTRIES),
    },
  };
}

// ============================================================================
// Balanced In-Game Crystal Earning Tables (Non-Paying Players Can Earn Steadily)
// ============================================================================

export const BOSS_FIRST_VICTORY_CRYSTALS: Readonly<Record<number, number>> = Object.freeze({
  10: 1, // was 5 (25% -> 1.25 -> 1)
  20: 2, // was 8 (25% -> 2)
  30: 3, // was 10 (25% -> 2.5 -> 3)
  40: 3, // was 12 (25% -> 3)
  50: 4, // was 15 (25% -> 3.75 -> 4)
});

export function getBossVictoryCrystalReward(
  bossLevel: number,
  difficulty: DifficultyId,
  alreadyClaimedKeys: readonly string[]
): { readonly amount: number; readonly idempotencyKey: string; readonly label: string } | null {
  const safeLv = Math.floor(bossLevel);
  const firstReward = BOSS_FIRST_VICTORY_CRYSTALS[safeLv];
  if (!firstReward) return null;
  const firstKey = `crystal_boss_first:${difficulty}:${safeLv}`;
  if (!alreadyClaimedKeys.includes(firstKey)) {
    return {
      amount: firstReward,
      idempotencyKey: firstKey,
      label: `Seviye ${safeLv} Boss Zaferi (+${firstReward} Kristal)`,
    };
  }
  return null;
}

export const SPECIAL_ACHIEVEMENT_CRYSTAL_BONUS: Readonly<Record<string, number>> = Object.freeze({
  ach_boss_10: 1, // was 4 (25%)
  ach_boss_20: 2, // was 6 (25% -> 1.5 -> 2)
  ach_three_star_5: 1, // was 4 (25%)
  ach_chests_10: 1, // was 5 (25% -> 1.25 -> 1)
  ach_combo_x5: 1, // was 3 (25% -> 0.75 -> 1 min)
  ach_catches_500: 1, // was 5 (25% -> 1.25 -> 1)
});

export interface WeeklyCrystalQuestDefinition {
  readonly id: 'wk_catch_60' | 'wk_clear_5' | 'wk_boss_1';
  readonly title: string;
  readonly description: string;
  readonly target: number;
  readonly crystalReward: number;
  readonly metric: 'catches' | 'levelsCompleted' | 'bossesDefeated';
}

export const WEEKLY_CRYSTAL_QUESTS: readonly WeeklyCrystalQuestDefinition[] = Object.freeze([
  Object.freeze({
    id: 'wk_catch_60',
    title: 'Haftalık Avcı',
    description: 'Bu hafta 60 hayalet yakala',
    target: 60,
    crystalReward: 2, // was 6 (25% -> 1.5 -> 2)
    metric: 'catches',
  }),
  Object.freeze({
    id: 'wk_clear_5',
    title: 'Bataklık Kaşifi',
    description: 'Bu hafta 5 bölüm tamamla',
    target: 5,
    crystalReward: 2, // was 8 (25% -> 2)
    metric: 'levelsCompleted',
  }),
  Object.freeze({
    id: 'wk_boss_1',
    title: 'Haftalık Boss Meydan Okuması',
    description: 'Bu hafta 1 Boss savaşını kazan',
    target: 1,
    crystalReward: 3, // was 10 (25% -> 2.5 -> 3)
    metric: 'bossesDefeated',
  }),
]);

export function recordWeeklyQuestGameplayProgress(
  wallet: SwampCrystalWalletState,
  event: { readonly catches?: number; readonly levelsCompleted?: number; readonly bossesDefeated?: number },
  isAdminTest = false
): SwampCrystalWalletState {
  if (isAdminTest) return wallet;
  const addCatches = Math.max(0, Math.floor(event.catches ?? 0));
  const addLevels = Math.max(0, Math.floor(event.levelsCompleted ?? 0));
  const addBosses = Math.max(0, Math.floor(event.bossesDefeated ?? 0));
  if (addCatches === 0 && addLevels === 0 && addBosses === 0) return wallet;
  return {
    ...wallet,
    weeklyQuests: {
      ...wallet.weeklyQuests,
      catches: wallet.weeklyQuests.catches + addCatches,
      levelsCompleted: wallet.weeklyQuests.levelsCompleted + addLevels,
      bossesDefeated: wallet.weeklyQuests.bossesDefeated + addBosses,
    },
  };
}

export function claimWeeklyCrystalQuest(
  wallet: SwampCrystalWalletState,
  questId: WeeklyCrystalQuestDefinition['id'],
  options?: { readonly isAdminTest?: boolean; readonly timestampMs?: number }
): CrystalMutationResult {
  const def = WEEKLY_CRYSTAL_QUESTS.find((q) => q.id === questId);
  if (!def) {
    return {
      ok: false,
      duplicate: false,
      blockedByAdmin: false,
      delta: 0,
      error: 'Haftalık görev bulunamadı.',
      wallet,
    };
  }
  const progress = wallet.weeklyQuests[def.metric];
  if (progress < def.target) {
    return {
      ok: false,
      duplicate: false,
      blockedByAdmin: false,
      delta: 0,
      error: `Görev henüz tamamlanmadı (${progress}/${def.target}).`,
      wallet,
    };
  }
  const idempotencyKey = `weekly_quest:${wallet.weeklyQuests.weekKey}:${def.id}`;
  if (wallet.weeklyQuests.claimedQuestIds.includes(def.id)) {
    return {
      ok: false,
      duplicate: true,
      blockedByAdmin: false,
      delta: 0,
      error: 'Bu haftalık görev ödülü zaten alındı.',
      wallet,
    };
  }
  const credit = creditCrystalsToWallet(wallet, {
    amount: def.crystalReward,
    source: 'weekly_quest',
    label: `Haftalık Görev: ${def.title} (+${def.crystalReward} Kristal)`,
    idempotencyKey,
    isAdminTest: options?.isAdminTest,
    timestampMs: options?.timestampMs,
  });
  if (!credit.ok) return credit;
  return {
    ...credit,
    wallet: {
      ...credit.wallet,
      weeklyQuests: {
        ...credit.wallet.weeklyQuests,
        claimedQuestIds: [...credit.wallet.weeklyQuests.claimedQuestIds, def.id],
      },
    },
  };
}

// ============================================================================
// 3. Magic Item 1x / 2x / 3x Multi-Buy Pricing (Max 3: 0% / 2% / 4% Off Total)
// ============================================================================

export type MagicItemPackSize = ShopMultiBuyQuantity;
export type MagicItemPackQuantity = MagicItemPackSize;

export interface MagicItemPackOption {
  readonly abilityId: AbilityId;
  readonly packSize: MagicItemPackSize;
  readonly originalGoldPrice: number;
  readonly goldPrice: number;
  readonly savingsPercent: number;
}

export function getMagicItemPackOptions(abilityId: AbilityId): readonly MagicItemPackOption[] {
  const base = ABILITY_DEFINITIONS[abilityId].price;
  // Single-unit purchase only: no 2x/3x pack bundles or multi-buy quantity discounts
  return Object.freeze([
    Object.freeze({
      abilityId,
      packSize: 1 as MagicItemPackSize,
      originalGoldPrice: base,
      goldPrice: base,
      savingsPercent: 0,
    }),
  ]);
}

export interface PurchaseShopChestMultiBuyResult {
  readonly ok: boolean;
  readonly code?:
    | 'ADMIN_TEST_BLOCKED'
    | 'INVALID_OFFER'
    | 'MAX_QUANTITY_EXCEEDED'
    | 'INVALID_QUANTITY'
    | 'LOCKED'
    | 'INSUFFICIENT_GOLD'
    | 'INSUFFICIENT_CRYSTAL'
    | 'DUPLICATE_KEY';
  readonly error?: string;
  readonly message: string;
  readonly chestType: AnyShopChestType;
  readonly quantity: number;
  readonly currency: 'gold' | 'crystal';
  readonly totalPrice: number;
  readonly discountPercent: number;
  readonly nextGoldWallet: GoldWalletState;
  readonly nextCrystalWallet: SwampCrystalWalletState;
  readonly addedStandardChestCount: number;
}

/**
 * Atomically & idempotently purchases 1–3 shop chests (Gold or Crystal) using centralized
 * multi-buy rules (1x=0%, 2x=2%, 3x=4% off total) and dual Gold locks (level + difficulty).
 */
export function purchaseShopChestMultiBuy(
  goldWallet: GoldWalletState,
  crystalWallet: SwampCrystalWalletState,
  chestType: AnyShopChestType,
  quantity: number,
  options?: {
    readonly playerMaxLevel?: number;
    readonly unlockedDifficulties?: readonly DifficultyId[];
    readonly idempotencyKey?: string;
    readonly isAdminTest?: boolean;
    readonly timestampMs?: number;
  }
): PurchaseShopChestMultiBuyResult {
  const offer = SHOP_CHEST_OFFERS.find((o) => o.chestType === chestType);
  const fail = (
    code: NonNullable<PurchaseShopChestMultiBuyResult['code']>,
    error: string
  ): PurchaseShopChestMultiBuyResult => ({
    ok: false,
    code,
    error,
    message: error,
    chestType,
    quantity: Math.floor(quantity),
    currency: offer?.currency ?? 'gold',
    totalPrice: 0,
    discountPercent: 0,
    nextGoldWallet: goldWallet,
    nextCrystalWallet: crystalWallet,
    addedStandardChestCount: 0,
  });

  if (options?.isAdminTest) {
    return fail('ADMIN_TEST_BLOCKED', 'Admin Test Modunda sandık satın alınamaz.');
  }
  if (!offer) {
    return fail('INVALID_OFFER', 'Sandık teklifi bulunamadı.');
  }
  if (!Number.isFinite(quantity) || !Number.isInteger(quantity) || quantity < 1) {
    return fail('INVALID_QUANTITY', 'Geçersiz satın alma miktarı.');
  }
  if (quantity > SHOP_MULTI_BUY_CONFIG.maxQuantity) {
    return fail(
      'MAX_QUANTITY_EXCEEDED',
      `Tek işlemde en fazla ${SHOP_MULTI_BUY_CONFIG.maxQuantity} adet satın alınabilir.`
    );
  }
  const pricing = calculateShopMultiBuyPricing(offer.price, quantity);
  if (!pricing) {
    return fail('INVALID_QUANTITY', 'Geçersiz satın alma miktarı.');
  }

  // Dual lock applies strictly to Gold-purchased items (never Crystal / real-money)
  if (offer.currency === 'gold') {
    const chestLockRule = GOLD_SHOP_DUAL_LOCKS[offer.id];
    if (chestLockRule) {
      const lockEval = evaluateShopPurchaseLock({
        paymentCurrency: 'gold',
        requiredLevel: chestLockRule.requiredLevel,
        requiredDifficulty: chestLockRule.requiredDifficulty,
        playerMaxLevel: options?.playerMaxLevel ?? 1,
        unlockedDifficulties: options?.unlockedDifficulties ?? ['very_easy'],
      });
      if (!lockEval.allowed) {
        return fail(
          'LOCKED',
          lockEval.reason || 'Bu sandık için seviye ve zorluk kilidi henüz açılmadı.'
        );
      }
    }
  }

  const ts = options?.timestampMs ?? Date.now();
  const label =
    pricing.quantity > 1
      ? `Mağaza Sandığı: ${pricing.quantity}× ${offer.name} (-%${pricing.discountPercent})`
      : `Mağaza Sandığı: ${offer.name}`;

  let nextGold = goldWallet;
  let nextCrystal = crystalWallet;

  if (offer.currency === 'gold') {
    const spend = spendGoldFromWallet(goldWallet, {
      amount: pricing.finalTotalPrice,
      label,
      itemId: offer.id,
      idempotencyKey: options?.idempotencyKey,
      isAdminTest: false,
      timestampMs: ts,
    });
    if (!spend.ok) {
      return fail(
        spend.code === 'DUPLICATE_KEY' ? 'DUPLICATE_KEY' : 'INSUFFICIENT_GOLD',
        spend.error || 'Yetersiz altın.'
      );
    }
    nextGold = spend.wallet;
  } else {
    const spend = spendCrystalsFromWallet(crystalWallet, {
      amount: pricing.finalTotalPrice,
      label,
      itemId: offer.id,
      idempotencyKey: options?.idempotencyKey,
      isAdminTest: false,
      timestampMs: ts,
    });
    if (!spend.ok) {
      return fail(
        spend.duplicate ? 'DUPLICATE_KEY' : 'INSUFFICIENT_CRYSTAL',
        spend.error || 'Yetersiz Kristal.'
      );
    }
    nextCrystal = spend.wallet;
  }

  let addedStandardChestCount = 0;
  if (chestType === 'normal' || chestType === 'gold' || chestType === 'special') {
    addedStandardChestCount = pricing.quantity;
  } else {
    nextCrystal = {
      ...nextCrystal,
      premiumChests: {
        ...nextCrystal.premiumChests,
        [chestType]: (nextCrystal.premiumChests[chestType] ?? 0) + pricing.quantity,
      },
    };
  }

  return {
    ok: true,
    message:
      pricing.quantity > 1
        ? `${pricing.quantity}× ${offer.name} sandıklarına eklendi!`
        : `${offer.name} sandıklarına eklendi!`,
    chestType,
    quantity: pricing.quantity,
    currency: offer.currency,
    totalPrice: pricing.finalTotalPrice,
    discountPercent: pricing.discountPercent,
    nextGoldWallet: nextGold,
    nextCrystalWallet: nextCrystal,
    addedStandardChestCount,
  };
}

// ============================================================================
// 4. Expandable Chest Shop Definitions (Preserves Existing Gold & Special Odds!)
// ============================================================================

export interface ShopChestOfferDefinition {
  readonly id: string;
  readonly chestType: AnyShopChestType;
  readonly name: string;
  readonly subtitle: string;
  readonly badge?: string;
  readonly currency: 'gold' | 'crystal';
  readonly price: number;
  readonly dropTable: readonly ChestDropRateRow[];
}
export type ShopChestOffer = ShopChestOfferDefinition;

export const PREMIUM_CHEST_DROP_TABLES: Readonly<
  Record<PremiumShopChestType, readonly ChestDropRateRow[]>
> = Object.freeze({
  rare_item: Object.freeze<readonly ChestDropRateRow[]>([
    {
      category: 'ability',
      label: '2× Nadir Sihirli Eşya',
      chancePercent: 72,
      detail: 'Sihirli Fener, Zaman Kum Saati veya Altın Mıknatısı (+2 adet)',
    },
    {
      category: 'ability',
      label: '3× Karışık Sihirli Eşya',
      chancePercent: 20,
      detail: 'Envanterde boş yeri olan 3 adet sihirli eşya',
    },
    {
      category: 'gold',
      label: 'Hazine Altını (35–60)',
      chancePercent: 8,
      detail: '35–60 Altın doğrudan cüzdana eklenir',
    },
  ]),
  weekly_special: Object.freeze<readonly ChestDropRateRow[]>([
    {
      category: 'ability',
      label: '4× Sihirli Eşya Paketi',
      chancePercent: 65,
      detail: 'Tüm sihirli eşyalardan toplam +4 adet',
    },
    {
      category: 'gold',
      label: 'Büyük Hazine Altını (70–110)',
      chancePercent: 25,
      detail: '70–110 Altın doğrudan cüzdana eklenir',
    },
    {
      category: 'ability',
      label: '5× Tam Takım Sihirli Eşya',
      chancePercent: 10,
      detail: '5 sihirli eşyanın her birinden +1 adet',
    },
  ]),
});

export const SHOP_CHEST_OFFERS: readonly ShopChestOfferDefinition[] = Object.freeze([
  Object.freeze({
    id: 'shop_chest_gold',
    chestType: 'gold',
    name: 'Altın Sandık',
    subtitle: 'Mevcut Altın Sandık oranlarıyla (%88 Altın · %12 Nadir Yetenek)',
    currency: 'gold',
    price: 90,
    dropTable: Object.freeze<ChestDropRateRow[]>([
      { category: 'gold', label: 'Altın (2–3)', chancePercent: 88, detail: '2–3 Altın' },
      {
        category: 'ability',
        label: 'Nadir Yetenek',
        chancePercent: 12,
        detail: '+1 Rastgele Yetenek (tümü doluysa +3 Altın)',
      },
    ]),
  }),
  Object.freeze({
    id: 'shop_chest_special',
    chestType: 'special',
    name: 'Özel Ödül Sandığı',
    subtitle: 'Yüksek eşya ihtimalli mevcut Özel Sandık (%90 +2 Yetenek · %10 Altın)',
    currency: 'crystal',
    price: 18,
    dropTable: Object.freeze<ChestDropRateRow[]>([
      {
        category: 'ability',
        label: 'Özel Yetenek Paketi',
        chancePercent: 90,
        detail: '+2 Rastgele Yetenek (tümü doluysa +8 Altın)',
      },
      {
        category: 'gold',
        label: 'Çok Nadir Altın (8–13)',
        chancePercent: 10,
        detail: '8–13 Altın',
      },
    ]),
  }),
  Object.freeze({
    id: 'shop_chest_rare_item',
    chestType: 'rare_item',
    name: 'Nadir Eşya Sandığı',
    subtitle: 'Sihirli Fener, Kum Saati ve Mıknatıs odaklı yeni nesil sandık',
    badge: 'Nadir',
    currency: 'crystal',
    price: 25,
    dropTable: PREMIUM_CHEST_DROP_TABLES.rare_item,
  }),
  Object.freeze({
    id: 'shop_chest_weekly_special',
    chestType: 'weekly_special',
    name: 'Haftalık Özel Sandık',
    subtitle: 'En zengin haftalık sihirli eşya ve büyük altın ödül havuzu',
    badge: 'Haftalık',
    currency: 'crystal',
    price: 40,
    dropTable: PREMIUM_CHEST_DROP_TABLES.weekly_special,
  }),
]);

export interface OpenPremiumShopChestOutcome {
  readonly ok: boolean;
  readonly error?: string;
  readonly chestType: PremiumShopChestType;
  readonly goldAwarded: number;
  readonly awardedAbilities: readonly { readonly abilityId: AbilityId; readonly count: number }[];
  readonly headline: string;
  readonly subtext: string;
  readonly nextCrystalWallet: SwampCrystalWalletState;
  readonly nextGoldWallet: GoldWalletState;
}

/**
 * Opens an owned shop-exclusive chest (rare_item or weekly_special) atomically
 * using its independent drop table.
 */
export function openPremiumShopChest(
  crystalWallet: SwampCrystalWalletState,
  goldWallet: GoldWalletState,
  chestType: PremiumShopChestType,
  options?: {
    readonly isAdminTest?: boolean;
    readonly rng?: () => number;
    readonly timestampMs?: number;
  }
): OpenPremiumShopChestOutcome {
  if (options?.isAdminTest) {
    return {
      ok: false,
      error: 'Admin Test Modunda sandık açılamaz.',
      chestType,
      goldAwarded: 0,
      awardedAbilities: [],
      headline: '',
      subtext: '',
      nextCrystalWallet: crystalWallet,
      nextGoldWallet: goldWallet,
    };
  }
  const owned = crystalWallet.premiumChests[chestType] ?? 0;
  if (owned <= 0) {
    return {
      ok: false,
      error: 'Bu türde açılacak sandığın yok.',
      chestType,
      goldAwarded: 0,
      awardedAbilities: [],
      headline: '',
      subtext: '',
      nextCrystalWallet: crystalWallet,
      nextGoldWallet: goldWallet,
    };
  }
  const rng = options?.rng ?? Math.random;
  const ts = options?.timestampMs ?? Date.now();
  const roll = Math.max(0, Math.min(0.999999, rng())) * 100;

  let workingGold = goldWallet;
  let goldAwarded = 0;
  const awardedMap = new Map<AbilityId, number>();

  const grantRandomAbilities = (pool: readonly AbilityId[], count: number, fallbackGoldEach: number) => {
    for (let i = 0; i < count; i++) {
      const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * pool.length);
      const picked = pool[idx];
      const grant = grantAbilityChargeToWallet(workingGold, picked, 1, {
        sourceLabel: `${chestType === 'weekly_special' ? 'Haftalık Özel Sandık' : 'Nadir Eşya Sandığı'}: +1 ${ABILITY_DEFINITIONS[picked].name}`,
        timestampMs: ts + i,
      });
      if (grant.ok && grant.addedCount > 0) {
        workingGold = grant.wallet;
        awardedMap.set(picked, (awardedMap.get(picked) ?? 0) + grant.addedCount);
      } else {
        const credit = creditGoldToWallet(workingGold, {
          amount: fallbackGoldEach,
          source: 'treasure_chest',
          label: 'Sandık Dolu Stok Altın Dönüşümü',
          timestampMs: ts + i,
        });
        if (credit.ok) {
          workingGold = credit.wallet;
          goldAwarded += credit.appliedAmount;
        }
      }
    }
  };

  if (chestType === 'rare_item') {
    const rarePool: readonly AbilityId[] = [
      'ability_magic_lantern',
      'ability_hourglass',
      'ability_gold_magnet',
    ];
    if (roll < 72) {
      grantRandomAbilities(rarePool, 2, 18);
    } else if (roll < 92) {
      grantRandomAbilities(ABILITY_IDS, 3, 15);
    } else {
      const amount = 35 + Math.floor(Math.max(0, Math.min(0.999999, rng())) * 26);
      const credit = creditGoldToWallet(workingGold, {
        amount,
        source: 'treasure_chest',
        label: `Nadir Eşya Sandığı: +${amount} Altın`,
        timestampMs: ts,
      });
      if (credit.ok) {
        workingGold = credit.wallet;
        goldAwarded += credit.appliedAmount;
      }
    }
  } else {
    // weekly_special
    if (roll < 65) {
      grantRandomAbilities(ABILITY_IDS, 4, 20);
    } else if (roll < 90) {
      const amount = 70 + Math.floor(Math.max(0, Math.min(0.999999, rng())) * 41);
      const credit = creditGoldToWallet(workingGold, {
        amount,
        source: 'treasure_chest',
        label: `Haftalık Özel Sandık: +${amount} Altın`,
        timestampMs: ts,
      });
      if (credit.ok) {
        workingGold = credit.wallet;
        goldAwarded += credit.appliedAmount;
      }
    } else {
      for (let i = 0; i < ABILITY_IDS.length; i++) {
        const id = ABILITY_IDS[i];
        const grant = grantAbilityChargeToWallet(workingGold, id, 1, {
          sourceLabel: `Haftalık Özel Sandık Tam Takım: +1 ${ABILITY_DEFINITIONS[id].name}`,
          timestampMs: ts + i,
        });
        if (grant.ok && grant.addedCount > 0) {
          workingGold = grant.wallet;
          awardedMap.set(id, (awardedMap.get(id) ?? 0) + grant.addedCount);
        } else {
          const credit = creditGoldToWallet(workingGold, {
            amount: 20,
            source: 'treasure_chest',
            label: 'Haftalık Sandık Altın Dönüşümü',
            timestampMs: ts + i,
          });
          if (credit.ok) {
            workingGold = credit.wallet;
            goldAwarded += credit.appliedAmount;
          }
        }
      }
    }
  }

  const awardedAbilities = Array.from(awardedMap.entries()).map(([abilityId, count]) => ({
    abilityId,
    count,
  }));

  const parts: string[] = [];
  if (awardedAbilities.length > 0) {
    parts.push(
      awardedAbilities
        .map((a) => `+${a.count} ${ABILITY_DEFINITIONS[a.abilityId].name}`)
        .join(', ')
    );
  }
  if (goldAwarded > 0) {
    parts.push(`+${goldAwarded} Altın`);
  }

  const nextCrystalWallet: SwampCrystalWalletState = {
    ...crystalWallet,
    premiumChests: {
      ...crystalWallet.premiumChests,
      [chestType]: Math.max(0, owned - 1),
    },
  };

  return {
    ok: true,
    chestType,
    goldAwarded,
    awardedAbilities,
    headline:
      chestType === 'weekly_special'
        ? 'Haftalık Özel Sandık Açıldı!'
        : 'Nadir Eşya Sandığı Açıldı!',
    subtext: parts.join(' · ') || 'Ödüllerin envanterine eklendi.',
    nextCrystalWallet,
    nextGoldWallet: workingGold,
  };
}

// ============================================================================
// 5. Daily Deals (Günlük Fırsatlar — Independent from Daily Login, Trusted Time)
// ============================================================================

export interface DailyFreeGiftDeal {
  readonly dateKey: string;
  readonly rewardKind: 'gold' | 'ability';
  readonly goldAmount: number;
  readonly abilityId: AbilityId | null;
  readonly title: string;
  readonly subtitle: string;
  readonly claimed: boolean;
}

export interface DailyDiscountDeal {
  readonly dateKey: string;
  readonly abilityId: AbilityId;
  readonly packSize: 1;
  readonly title: string;
  readonly originalGoldPrice: number;
  readonly discountedGoldPrice: number;
  readonly discountPercent: number;
  readonly claimed: boolean;
}

export interface DailyCrystalSpecialDeal {
  readonly dateKey: string;
  readonly rewardKind: 'rare_item_chest' | 'ability_bundle';
  readonly title: string;
  readonly description: string;
  readonly crystalPrice: number;
  readonly abilityId: AbilityId | null;
  readonly abilityCount: number;
  readonly claimed: boolean;
}

export interface DailyMixedDealOffer {
  readonly id: 'mixed_deal_0' | 'mixed_deal_1' | 'mixed_deal_2';
  readonly dateKey: string;
  /** Strictly one currency per offer (never dual gold+crystal on the same offer) */
  readonly currency: 'gold' | 'crystal';
  readonly rewardKind: 'ability' | 'rare_item_chest';
  readonly abilityId: AbilityId | null;
  readonly title: string;
  readonly description: string;
  readonly baseUnitPrice: number;
  readonly baseDailyDiscountPercent: number;
  readonly purchasedToday: number;
  readonly remainingToday: number;
  /** Single-unit daily purchase only (no 2x/3x multi-buy) */
  readonly maxQuantity: 1;
  readonly pricingByQty: Readonly<Record<1, DailyDealMultiBuyPricing>>;
}

export interface DailyDealsSnapshot {
  readonly dateKey: string;
  readonly nextResetMs: number;
  readonly freeGift: DailyFreeGiftDeal;
  readonly discount: DailyDiscountDeal;
  readonly crystalDeal: DailyCrystalSpecialDeal;
  /** Balanced daily rotating mixed gold & crystal single-unit deals (no multi-buy packs) */
  readonly mixedOffers: readonly DailyMixedDealOffer[];
}

function hashDateKeyToInt(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getDailyDealsSnapshot(
  crystalWallet: SwampCrystalWalletState,
  trustedNowMs?: number
): DailyDealsSnapshot {
  const effectiveMs = resolveMonotonicTrustedTimeMs(
    crystalWallet.dailyDeals.lastTrustedTimeMs,
    trustedNowMs ?? Date.now()
  );
  const dateKey = formatUtcDateKey(effectiveMs);
  const seed = hashDateKeyToInt(dateKey);

  // 1. Günün Ücretsiz Hediyesi (alternates Gold vs Magic Item)
  const freeIsGold = seed % 2 === 0;
  const freeAbilityId = ABILITY_IDS[(seed >>> 2) % ABILITY_IDS.length];
  const freeGift: DailyFreeGiftDeal = freeIsGold
    ? {
        dateKey,
        rewardKind: 'gold',
        goldAmount: 8,
        abilityId: null,
        title: '+8 Ücretsiz Altın',
        subtitle: 'Bugüne özel mağaza hediyesi (günde 1 kez)',
        claimed: crystalWallet.dailyDeals.freeGiftClaimedDateKey === dateKey,
      }
    : {
        dateKey,
        rewardKind: 'ability',
        goldAmount: 0,
        abilityId: freeAbilityId,
        title: `+1 ${ABILITY_DEFINITIONS[freeAbilityId].name}`,
        subtitle: 'Bugüne özel ücretsiz sihirli eşya (günde 1 kez)',
        claimed: crystalWallet.dailyDeals.freeGiftClaimedDateKey === dateKey,
      };

  // 2. Günün İndirimi (Genuine ~30% real discount on a single Magic Item — single-unit only)
  const discountAbilityId = ABILITY_IDS[(seed >>> 5) % ABILITY_IDS.length];
  const packSize = 1 as const;
  const baseUnit = ABILITY_DEFINITIONS[discountAbilityId].price;
  const originalGoldPrice = baseUnit;
  const discountedGoldPrice = Math.max(15, Math.round((originalGoldPrice * 0.7) / 5) * 5);
  const discountPercent = Math.round((1 - discountedGoldPrice / originalGoldPrice) * 100);
  const discount: DailyDiscountDeal = {
    dateKey,
    abilityId: discountAbilityId,
    packSize,
    title: ABILITY_DEFINITIONS[discountAbilityId].name,
    originalGoldPrice,
    discountedGoldPrice,
    discountPercent,
    claimed: crystalWallet.dailyDeals.discountClaimedDateKey === dateKey,
  };

  // 3. Günün Özel Fırsatı (Single-unit Crystal deal — preserves existing Crystal price levels)
  const crystalIsChest = (seed >>> 11) % 2 === 0;
  const specialAbilityId = ABILITY_IDS[(seed >>> 13) % ABILITY_IDS.length];
  const crystalDeal: DailyCrystalSpecialDeal = crystalIsChest
    ? {
        dateKey,
        rewardKind: 'rare_item_chest',
        title: 'Nadir Eşya Sandığı (Günlük Fırsat)',
        description: 'Güne özel indirimli Bataklık Kristali fırsatıyla +1 Nadir Eşya Sandığı.',
        crystalPrice: 18,
        abilityId: null,
        abilityCount: 0,
        claimed: crystalWallet.dailyDeals.crystalDealClaimedDateKey === dateKey,
      }
    : {
        dateKey,
        rewardKind: 'ability_bundle',
        title: ABILITY_DEFINITIONS[specialAbilityId].name,
        description: 'Güne özel kristal fırsatıyla doğrudan envanterine 1 adet eklenir.',
        crystalPrice: 5,
        abilityId: specialAbilityId,
        abilityCount: 1,
        claimed: crystalWallet.dailyDeals.crystalDealClaimedDateKey === dateKey,
      };

  // 4. Karışık Altın & Kristal Günlük İndirim Teklifleri (Tekli / 1 adet alım, çoklu paket indirimi yok)
  // Keep Crystal unit prices anchored to the original baseline so Gold price updates never raise Crystal prices.
  const LEGACY_CRYSTAL_BASELINE_GOLD: Readonly<Record<AbilityId, number>> = {
    ability_magic_net: 35,
    ability_swamp_shield: 45,
    ability_gold_magnet: 55,
    ability_hourglass: 60,
    ability_magic_lantern: 75,
  };
  const mixPatternSeed = hashDateKeyToInt(`mix_pattern:${dateKey}`);
  const mixPermSeed = hashDateKeyToInt(`mix_perm:${dateKey}`);
  // Patterns always contain BOTH gold and crystal (either 2G+1C or 1G+2C) in varied slot orders
  const currencyPatterns: readonly (readonly ['gold' | 'crystal', 'gold' | 'crystal', 'gold' | 'crystal'])[] = [
    ['gold', 'crystal', 'gold'],
    ['crystal', 'gold', 'crystal'],
    ['gold', 'gold', 'crystal'],
    ['crystal', 'crystal', 'gold'],
    ['crystal', 'gold', 'gold'],
    ['gold', 'crystal', 'crystal'],
  ];
  const dayPattern = currencyPatterns[(mixPatternSeed + (mixPermSeed % 5)) % currencyPatterns.length];

  const usedAbilities = new Set<AbilityId>();
  const mixedOffers: DailyMixedDealOffer[] = (['mixed_deal_0', 'mixed_deal_1', 'mixed_deal_2'] as const).map(
    (offerId, slotIdx) => {
      const slotHash = hashDateKeyToInt(`mix_slot:${dateKey}:${slotIdx}`);
      const currency = dayPattern[slotIdx];
      const purchasedMap = crystalWallet.dailyDeals.mixedPurchasedByOfferKey ?? {};
      const purchasedToday = Math.max(
        0,
        Math.min(1, Math.floor(purchasedMap[`${dateKey}:${offerId}`] ?? 0))
      );
      const remainingToday = Math.max(0, 1 - purchasedToday);

      // Slot 2 on crystal days occasionally features Nadir Eşya Sandığı; otherwise distinct Magic Items
      const isChestOffer = currency === 'crystal' && slotIdx === 2 && slotHash % 3 === 0;
      let chosenAbility: AbilityId | null = null;
      if (!isChestOffer) {
        for (let attempt = 0; attempt < ABILITY_IDS.length; attempt++) {
          const candidate = ABILITY_IDS[(slotHash + attempt) % ABILITY_IDS.length];
          if (!usedAbilities.has(candidate)) {
            chosenAbility = candidate;
            usedAbilities.add(candidate);
            break;
          }
        }
        chosenAbility = chosenAbility ?? ABILITY_IDS[slotIdx % ABILITY_IDS.length];
      }

      const baseDailyDiscountPercent = 20 + (slotHash % 11); // 20%..30% real daily discount
      const baseUnitPrice = isChestOffer
        ? 25
        : currency === 'gold'
        ? ABILITY_DEFINITIONS[chosenAbility!].price
        : Math.max(
            2,
            Math.round(
              (LEGACY_CRYSTAL_BASELINE_GOLD[chosenAbility!] * 2) / DIAMOND_TO_GOLD_BALANCE_RATIO
            )
          );

      const p1 = calculateDailyDealMultiBuyPricing(baseUnitPrice, baseDailyDiscountPercent, 1)!;

      return Object.freeze({
        id: offerId,
        dateKey,
        currency,
        rewardKind: isChestOffer ? 'rare_item_chest' : 'ability',
        abilityId: chosenAbility,
        title: isChestOffer
          ? 'Nadir Eşya Sandığı'
          : ABILITY_DEFINITIONS[chosenAbility!].name,
        description: isChestOffer
          ? 'Günlük kristal indirimiyle 1 adet Nadir Eşya Sandığı.'
          : `${ABILITY_DEFINITIONS[chosenAbility!].effectBadge} · Günlük tekli indirim.`,
        baseUnitPrice,
        baseDailyDiscountPercent,
        purchasedToday,
        remainingToday,
        maxQuantity: 1 as const,
        pricingByQty: Object.freeze({ 1: p1 }),
      });
    }
  );

  return {
    dateKey,
    nextResetMs: getNextUtcMidnightMs(effectiveMs),
    freeGift,
    discount,
    crystalDeal,
    mixedOffers: Object.freeze(mixedOffers),
  };
}

export interface DailyDealActionResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly message: string;
  readonly nextCrystalWallet: SwampCrystalWalletState;
  readonly nextGoldWallet: GoldWalletState;
}

export function claimDailyFreeGiftDeal(
  crystalWallet: SwampCrystalWalletState,
  goldWallet: GoldWalletState,
  options?: { readonly trustedNowMs?: number; readonly isAdminTest?: boolean }
): DailyDealActionResult {
  if (options?.isAdminTest) {
    return {
      ok: false,
      error: 'Admin Test Modunda günlük fırsat alınamaz.',
      message: 'Admin Test Modunda günlük fırsat alınamaz.',
      nextCrystalWallet: crystalWallet,
      nextGoldWallet: goldWallet,
    };
  }
  const effectiveMs = resolveMonotonicTrustedTimeMs(
    crystalWallet.dailyDeals.lastTrustedTimeMs,
    options?.trustedNowMs ?? Date.now()
  );
  const snapshot = getDailyDealsSnapshot(crystalWallet, effectiveMs);
  if (snapshot.freeGift.claimed) {
    return {
      ok: false,
      error: 'Bugünün ücretsiz mağaza hediyesi zaten alındı.',
      message: 'Bugünün ücretsiz mağaza hediyesi zaten alındı.',
      nextCrystalWallet: crystalWallet,
      nextGoldWallet: goldWallet,
    };
  }

  let nextGold = goldWallet;
  if (snapshot.freeGift.rewardKind === 'gold') {
    const credit = creditGoldToWallet(goldWallet, {
      amount: snapshot.freeGift.goldAmount,
      source: 'daily_quest',
      label: `Günün Ücretsiz Hediyesi (+${snapshot.freeGift.goldAmount} Altın)`,
      idempotencyKey: `daily_shop_free:${snapshot.dateKey}`,
      timestampMs: effectiveMs,
    });
    if (!credit.ok) {
      return {
        ok: false,
        error: 'Bugünün ücretsiz hediyesi zaten işlendi.',
        message: 'Bugünün ücretsiz hediyesi zaten işlendi.',
        nextCrystalWallet: crystalWallet,
        nextGoldWallet: goldWallet,
      };
    }
    nextGold = credit.wallet;
  } else if (snapshot.freeGift.abilityId) {
    const grant = grantAbilityChargeToWallet(goldWallet, snapshot.freeGift.abilityId, 1, {
      sourceLabel: `Günün Ücretsiz Hediyesi: +1 ${ABILITY_DEFINITIONS[snapshot.freeGift.abilityId].name}`,
      timestampMs: effectiveMs,
    });
    if (grant.ok) {
      nextGold = grant.wallet;
    } else {
      // If item stack is full, gracefully award 15 gold instead of blocking free gift
      const credit = creditGoldToWallet(goldWallet, {
        amount: 15,
        source: 'daily_quest',
        label: 'Günün Ücretsiz Hediyesi (Dolu Stok Dönüşümü +15 Altın)',
        idempotencyKey: `daily_shop_free:${snapshot.dateKey}`,
        timestampMs: effectiveMs,
      });
      if (credit.ok) nextGold = credit.wallet;
    }
  }

  const nextCrystal: SwampCrystalWalletState = {
    ...crystalWallet,
    dailyDeals: {
      ...crystalWallet.dailyDeals,
      activeDateKey: snapshot.dateKey,
      lastTrustedTimeMs: effectiveMs,
      freeGiftClaimedDateKey: snapshot.dateKey,
    },
  };

  return {
    ok: true,
    message: `Günün ücretsiz hediyesi alındı: ${snapshot.freeGift.title}!`,
    nextCrystalWallet: nextCrystal,
    nextGoldWallet: nextGold,
  };
}

export function purchaseDailyDiscountDeal(
  crystalWallet: SwampCrystalWalletState,
  goldWallet: GoldWalletState,
  options?: { readonly trustedNowMs?: number; readonly isAdminTest?: boolean }
): {
  readonly ok: boolean;
  readonly error?: string;
  readonly message: string;
  readonly nextCrystalWallet: SwampCrystalWalletState;
  readonly nextGoldWallet: GoldWalletState;
} {
  if (options?.isAdminTest) {
    return {
      ok: false,
      error: 'Admin Test Modunda satın alma yapılamaz.',
      message: 'Admin Test Modunda satın alma yapılamaz.',
      nextCrystalWallet: crystalWallet,
      nextGoldWallet: goldWallet,
    };
  }
  const effectiveMs = resolveMonotonicTrustedTimeMs(
    crystalWallet.dailyDeals.lastTrustedTimeMs,
    options?.trustedNowMs ?? Date.now()
  );
  const snapshot = getDailyDealsSnapshot(crystalWallet, effectiveMs);
  if (snapshot.discount.claimed) {
    return {
      ok: false,
      error: 'Günün indirimi bugün zaten kullanıldı.',
      message: 'Günün indirimi bugün zaten kullanıldı.',
      nextCrystalWallet: crystalWallet,
      nextGoldWallet: goldWallet,
    };
  }

  const buy = purchaseAbilityPack(
    goldWallet,
    snapshot.discount.abilityId,
    snapshot.discount.packSize,
    snapshot.discount.discountedGoldPrice,
    {
      label: `Günün İndirimi: ${snapshot.discount.title}`,
      idempotencyKey: `daily_shop_discount:${snapshot.dateKey}`,
      timestampMs: effectiveMs,
    }
  );
  if (!buy.ok) {
    return {
      ok: false,
      error: buy.error || 'İndirimli paket alınamadı.',
      message: buy.error || 'İndirimli paket alınamadı.',
      nextCrystalWallet: crystalWallet,
      nextGoldWallet: goldWallet,
    };
  }

  return {
    ok: true,
    message: `${snapshot.discount.title} indirimle satın alındı (-${snapshot.discount.discountedGoldPrice} Altın)!`,
    nextCrystalWallet: {
      ...crystalWallet,
      dailyDeals: {
        ...crystalWallet.dailyDeals,
        activeDateKey: snapshot.dateKey,
        lastTrustedTimeMs: effectiveMs,
        discountClaimedDateKey: snapshot.dateKey,
      },
    },
    nextGoldWallet: buy.wallet,
  };
}

export function purchaseDailyCrystalDeal(
  crystalWallet: SwampCrystalWalletState,
  goldWallet: GoldWalletState,
  options?: { readonly trustedNowMs?: number; readonly isAdminTest?: boolean }
): {
  readonly ok: boolean;
  readonly error?: string;
  readonly message: string;
  readonly nextCrystalWallet: SwampCrystalWalletState;
  readonly nextGoldWallet: GoldWalletState;
} {
  if (options?.isAdminTest) {
    return {
      ok: false,
      error: 'Admin Test Modunda kristal harcanamaz.',
      message: 'Admin Test Modunda kristal harcanamaz.',
      nextCrystalWallet: crystalWallet,
      nextGoldWallet: goldWallet,
    };
  }
  const effectiveMs = resolveMonotonicTrustedTimeMs(
    crystalWallet.dailyDeals.lastTrustedTimeMs,
    options?.trustedNowMs ?? Date.now()
  );
  const snapshot = getDailyDealsSnapshot(crystalWallet, effectiveMs);
  if (snapshot.crystalDeal.claimed) {
    return {
      ok: false,
      error: 'Günün kristal fırsatı bugün zaten alındı.',
      message: 'Günün kristal fırsatı bugün zaten alındı.',
      nextCrystalWallet: crystalWallet,
      nextGoldWallet: goldWallet,
    };
  }

  const spend = spendCrystalsFromWallet(crystalWallet, {
    amount: snapshot.crystalDeal.crystalPrice,
    label: `Günün Özel Fırsatı: ${snapshot.crystalDeal.title}`,
    itemId: `daily_crystal_${snapshot.dateKey}`,
    idempotencyKey: `daily_shop_crystal:${snapshot.dateKey}`,
    timestampMs: effectiveMs,
  });
  if (!spend.ok) {
    return {
      ok: false,
      error: spend.error || 'Yetersiz Bataklık Kristali.',
      message: spend.error || 'Yetersiz Bataklık Kristali.',
      nextCrystalWallet: crystalWallet,
      nextGoldWallet: goldWallet,
    };
  }

  let nextGold = goldWallet;
  let nextCrystal = spend.wallet;

  if (snapshot.crystalDeal.rewardKind === 'rare_item_chest') {
    nextCrystal = {
      ...nextCrystal,
      premiumChests: {
        ...nextCrystal.premiumChests,
        rare_item: nextCrystal.premiumChests.rare_item + 1,
      },
    };
  } else if (snapshot.crystalDeal.abilityId) {
    const grant = grantAbilityChargeToWallet(
      goldWallet,
      snapshot.crystalDeal.abilityId,
      snapshot.crystalDeal.abilityCount,
      {
        sourceLabel: `Günün Kristal Fırsatı: ${snapshot.crystalDeal.title}`,
        timestampMs: effectiveMs,
      }
    );
    if (grant.ok) {
      nextGold = grant.wallet;
    } else {
      return {
        ok: false,
        error: 'Eşya stoğu dolu olduğu için kristal harcanmadı.',
        message: 'Eşya stoğu dolu olduğu için kristal harcanmadı.',
        nextCrystalWallet: crystalWallet,
        nextGoldWallet: goldWallet,
      };
    }
  }

  return {
    ok: true,
    message: `${snapshot.crystalDeal.title} satın alındı (-${snapshot.crystalDeal.crystalPrice} Kristal)!`,
    nextCrystalWallet: {
      ...nextCrystal,
      dailyDeals: {
        ...nextCrystal.dailyDeals,
        activeDateKey: snapshot.dateKey,
        lastTrustedTimeMs: effectiveMs,
        crystalDealClaimedDateKey: snapshot.dateKey,
      },
    },
    nextGoldWallet: nextGold,
  };
}

export interface PurchaseDailyMixedDealResult extends DailyDealActionResult {
  readonly purchasedQty: number;
  readonly spentAmount: number;
  readonly currency: 'gold' | 'crystal' | null;
  readonly effectiveDiscountPercent: number;
}

/**
 * Atomically purchases 1, 2, or 3 units of a Daily Mixed Deal (either Gold OR Crystal/Diamond,
 * strictly single-currency per offer) with multi-buy bonus discounts (1x: +0%, 2x: +2%, 3x: +4%),
 * total combined discount ceiling, hard daily cap of 3 units per offer, and idempotent rollback safety.
 */
export function purchaseDailyMixedDeal(
  crystalWallet: SwampCrystalWalletState,
  goldWallet: GoldWalletState,
  offerId: DailyMixedDealOffer['id'],
  quantity: number,
  options?: { readonly trustedNowMs?: number; readonly isAdminTest?: boolean }
): PurchaseDailyMixedDealResult {
  const fail = (error: string): PurchaseDailyMixedDealResult => ({
    ok: false,
    error,
    message: error,
    purchasedQty: 0,
    spentAmount: 0,
    currency: null,
    effectiveDiscountPercent: 0,
    nextCrystalWallet: crystalWallet,
    nextGoldWallet: goldWallet,
  });

  if (options?.isAdminTest) {
    return fail('Admin Test Modunda günlük indirim satın alınamaz.');
  }

  const safeQty = Math.floor(Number(quantity) || 0);
  if (safeQty !== 1) {
    return fail('Günlük fırsatlar yalnızca tekli (1 adet) olarak satın alınabilir.');
  }

  const effectiveMs = resolveMonotonicTrustedTimeMs(
    crystalWallet.dailyDeals.lastTrustedTimeMs,
    options?.trustedNowMs ?? Date.now()
  );
  const snapshot = getDailyDealsSnapshot(crystalWallet, effectiveMs);
  const offer = snapshot.mixedOffers.find((o) => o.id === offerId);
  if (!offer) {
    return fail('Günlük teklif bulunamadı.');
  }

  if (offer.remainingToday <= 0) {
    return fail('Bu günlük fırsat bugün zaten satın alındı.');
  }

  const pricing = calculateDailyDealMultiBuyPricing(
    offer.baseUnitPrice,
    offer.baseDailyDiscountPercent,
    1
  );
  if (!pricing) {
    return fail('Geçersiz miktar seçimi.');
  }

  // Pre-check inventory capacity BEFORE deducting any currency (zero partial failure!)
  if (offer.rewardKind === 'ability' && offer.abilityId) {
    const currentCharges = goldWallet.abilityCharges[offer.abilityId] ?? 0;
    if (currentCharges + safeQty > 25) {
      return fail(
        `Envanter kapasitesi yetersiz (Mevcut: ${currentCharges}/25, Seçilen: +${safeQty}).`
      );
    }
  }

  const offerLedgerKey = `${snapshot.dateKey}:${offer.id}`;
  const nextTotalPurchased = offer.purchasedToday + safeQty;
  const txKey = `daily_mixed:${offerLedgerKey}:to_${nextTotalPurchased}`;

  let nextGold = goldWallet;
  let nextCrystal = crystalWallet;

  if (offer.currency === 'gold') {
    if (offer.rewardKind === 'ability' && offer.abilityId) {
      const buy = purchaseAbilityPack(
        goldWallet,
        offer.abilityId,
        safeQty,
        pricing.finalTotalPrice,
        {
          label: `Günlük İndirim: ${safeQty}× ${offer.title} (-%${pricing.effectiveCombinedDiscountPercent})`,
          idempotencyKey: txKey,
          timestampMs: effectiveMs,
        }
      );
      if (!buy.ok) {
        return fail(buy.error || 'Yetersiz altın.');
      }
      nextGold = buy.wallet;
    } else {
      const spend = spendGoldFromWallet(goldWallet, {
        amount: pricing.finalTotalPrice,
        label: `Günlük İndirim: ${safeQty}× ${offer.title}`,
        itemId: offer.id,
        idempotencyKey: txKey,
        timestampMs: effectiveMs,
      });
      if (!spend.ok) {
        return fail(spend.error || 'Yetersiz altın.');
      }
      nextGold = spend.wallet;
      nextCrystal = {
        ...nextCrystal,
        premiumChests: {
          ...nextCrystal.premiumChests,
          rare_item: nextCrystal.premiumChests.rare_item + safeQty,
        },
      };
    }
  } else {
    // Strictly Crystal/Diamond currency
    const spend = spendCrystalsFromWallet(crystalWallet, {
      amount: pricing.finalTotalPrice,
      label: `Günlük Kristal Fırsatı: ${safeQty}× ${offer.title} (-%${pricing.effectiveCombinedDiscountPercent})`,
      itemId: offer.id,
      idempotencyKey: txKey,
      timestampMs: effectiveMs,
    });
    if (!spend.ok) {
      return fail(spend.error || 'Yetersiz Kristal.');
    }
    nextCrystal = spend.wallet;

    if (offer.rewardKind === 'rare_item_chest') {
      nextCrystal = {
        ...nextCrystal,
        premiumChests: {
          ...nextCrystal.premiumChests,
          rare_item: nextCrystal.premiumChests.rare_item + safeQty,
        },
      };
    } else if (offer.abilityId) {
      const grant = grantAbilityChargeToWallet(goldWallet, offer.abilityId, safeQty, {
        sourceLabel: `Günlük Kristal Fırsatı: +${safeQty} ${offer.title}`,
        timestampMs: effectiveMs,
      });
      if (!grant.ok || grant.addedCount < safeQty) {
        // Atomic rollback: return untouched wallets
        return fail('Eşya stoğu yetersiz olduğu için kristal harcanmadı.');
      }
      nextGold = grant.wallet;
    }
  }

  const nextMixedMap: Record<string, number> = {
    ...(nextCrystal.dailyDeals.mixedPurchasedByOfferKey ?? {}),
    [offerLedgerKey]: nextTotalPurchased,
  };

  nextCrystal = {
    ...nextCrystal,
    dailyDeals: {
      ...nextCrystal.dailyDeals,
      activeDateKey: snapshot.dateKey,
      lastTrustedTimeMs: effectiveMs,
      mixedPurchasedByOfferKey: nextMixedMap,
    },
  };

  const currencyLabel = offer.currency === 'gold' ? 'Altın' : 'Kristal';
  return {
    ok: true,
    message: `${safeQty}× ${offer.title} satın alındı (-${pricing.finalTotalPrice} ${currencyLabel} · -%${pricing.effectiveCombinedDiscountPercent})!`,
    purchasedQty: safeQty,
    spentAmount: pricing.finalTotalPrice,
    currency: offer.currency,
    effectiveDiscountPercent: pricing.effectiveCombinedDiscountPercent,
    nextCrystalWallet: nextCrystal,
    nextGoldWallet: nextGold,
  };
}

// ============================================================================
// 6. Configurable Timed Special Offers Catalog (Özel Ürünler)
// ============================================================================

export type SpecialOfferCategory =
  | 'weekly_offer'
  | 'rare_pack'
  | 'special_chest'
  | 'collection_item';

export interface SpecialOfferDefinition {
  readonly id: string;
  readonly category: SpecialOfferCategory;
  readonly name: string;
  readonly description: string;
  readonly crystalPrice: number;
  /** Optional UTC start/end timestamps (ms); null means permanent/always available */
  readonly startsAtMs: number | null;
  readonly endsAtMs: number | null;
  /** True for one-time permanent collector items */
  readonly oneTimeOnly?: boolean;
  readonly reward:
    | { readonly kind: 'all_abilities_pack'; readonly countEach: number }
    | { readonly kind: 'rare_abilities_pack'; readonly countEach: number }
    | { readonly kind: 'weekly_special_chest'; readonly count: number }
    | { readonly kind: 'collector_seal'; readonly bonusGold: number };
}

/**
 * Generates the current active configurable Special Offers catalog anchored to
 * the current trusted UTC week so weekly timed deals have genuine start & end dates.
 */
export function getSpecialOffersCatalog(trustedNowMs: number): readonly SpecialOfferDefinition[] {
  const d = new Date(trustedNowMs);
  const day = d.getUTCDay() || 7; // 1 = Mon .. 7 = Sun
  const weekStartMs = Date.UTC(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate() - (day - 1),
    0,
    0,
    0,
    0
  );
  const weekEndMs = weekStartMs + 7 * 86_400_000 - 1;

  return Object.freeze<SpecialOfferDefinition[]>([
    Object.freeze({
      id: `special_weekly_hunter_${formatIsoWeekKey(trustedNowMs)}`,
      category: 'weekly_offer',
      name: 'Haftalık Avcı Paketi',
      description: '5 Sihirli Eşyanın tamamından +2’şer adet (toplam 10 eşya) — haftalık süreli teklif.',
      crystalPrice: 55,
      startsAtMs: weekStartMs,
      endsAtMs: weekEndMs,
      reward: { kind: 'all_abilities_pack' as const, countEach: 2 },
    }),
    Object.freeze({
      id: 'special_rare_tactical_pack',
      category: 'rare_pack',
      name: 'Nadir Eşya Paketi',
      description: 'Sihirli Fener, Zaman Kum Saati ve Altın Mıknatısı’ndan +2’şer adet içerir.',
      crystalPrice: 36,
      startsAtMs: weekStartMs,
      endsAtMs: weekEndMs,
      reward: { kind: 'rare_abilities_pack' as const, countEach: 2 },
    }),
    Object.freeze({
      id: 'special_weekly_chest_offer',
      category: 'special_chest',
      name: 'Haftalık Özel Sandık',
      description: 'Yüksek ödüllü +1 Haftalık Özel Sandık — Sandıklar bölümünden hemen açılabilir.',
      crystalPrice: 40,
      startsAtMs: weekStartMs,
      endsAtMs: weekEndMs,
      reward: { kind: 'weekly_special_chest' as const, count: 1 },
    }),
    Object.freeze({
      id: 'special_collector_emerald_seal',
      category: 'collection_item',
      name: 'Zümrüt Bataklık Mührü',
      description: 'Kalıcı koleksiyon nişanı + tek seferlik +120 Altın hazine bonusu.',
      crystalPrice: 65,
      startsAtMs: null,
      endsAtMs: null,
      oneTimeOnly: true,
      reward: { kind: 'collector_seal' as const, bonusGold: 120 },
    }),
  ]);
}

export function isSpecialOfferActiveAt(
  offer: SpecialOfferDefinition,
  trustedNowMs: number
): { readonly active: boolean; readonly reason?: 'not_started' | 'expired' } {
  if (offer.startsAtMs !== null && trustedNowMs < offer.startsAtMs) {
    return { active: false, reason: 'not_started' };
  }
  if (offer.endsAtMs !== null && trustedNowMs > offer.endsAtMs) {
    return { active: false, reason: 'expired' };
  }
  return { active: true };
}

export interface SpecialOfferActionResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly message: string;
  readonly nextCrystalWallet: SwampCrystalWalletState;
  readonly nextGoldWallet: GoldWalletState;
}

export function purchaseSpecialOffer(
  crystalWallet: SwampCrystalWalletState,
  goldWallet: GoldWalletState,
  offer: SpecialOfferDefinition,
  options?: { readonly trustedNowMs?: number; readonly isAdminTest?: boolean }
): SpecialOfferActionResult {
  if (options?.isAdminTest) {
    return {
      ok: false,
      error: 'Admin Test Modunda özel ürün alınamaz.',
      message: 'Admin Test Modunda özel ürün alınamaz.',
      nextCrystalWallet: crystalWallet,
      nextGoldWallet: goldWallet,
    };
  }
  const effectiveMs = resolveMonotonicTrustedTimeMs(
    crystalWallet.dailyDeals.lastTrustedTimeMs,
    options?.trustedNowMs ?? Date.now()
  );
  const windowCheck = isSpecialOfferActiveAt(offer, effectiveMs);
  if (!windowCheck.active) {
    const err =
      windowCheck.reason === 'expired'
        ? 'Bu süreli teklifin süresi doldu ve artık satın alınamaz.'
        : 'Bu süreli teklif henüz başlamadı.';
    return {
      ok: false,
      error: err,
      message: err,
      nextCrystalWallet: crystalWallet,
      nextGoldWallet: goldWallet,
    };
  }
  if (offer.oneTimeOnly && crystalWallet.ownedSpecialProductIds.includes(offer.id)) {
    return {
      ok: false,
      error: 'Bu koleksiyon ürününe zaten sahipsin.',
      message: 'Bu koleksiyon ürününe zaten sahipsin.',
      nextCrystalWallet: crystalWallet,
      nextGoldWallet: goldWallet,
    };
  }

  const spend = spendCrystalsFromWallet(crystalWallet, {
    amount: offer.crystalPrice,
    label: `Özel Ürün: ${offer.name}`,
    itemId: offer.id,
    idempotencyKey: offer.oneTimeOnly ? `special_offer_once:${offer.id}` : undefined,
    timestampMs: effectiveMs,
  });
  if (!spend.ok) {
    return {
      ok: false,
      error: spend.error || 'Yetersiz Bataklık Kristali.',
      message: spend.error || 'Yetersiz Bataklık Kristali.',
      nextCrystalWallet: crystalWallet,
      nextGoldWallet: goldWallet,
    };
  }

  let nextGold = goldWallet;
  let nextCrystal = spend.wallet;

  if (offer.reward.kind === 'all_abilities_pack') {
    for (const id of ABILITY_IDS) {
      const grant = grantAbilityChargeToWallet(nextGold, id, offer.reward.countEach, {
        sourceLabel: `${offer.name}: +${offer.reward.countEach} ${ABILITY_DEFINITIONS[id].name}`,
        timestampMs: effectiveMs,
      });
      if (grant.ok) nextGold = grant.wallet;
    }
  } else if (offer.reward.kind === 'rare_abilities_pack') {
    const rareIds: readonly AbilityId[] = [
      'ability_magic_lantern',
      'ability_hourglass',
      'ability_gold_magnet',
    ];
    for (const id of rareIds) {
      const grant = grantAbilityChargeToWallet(nextGold, id, offer.reward.countEach, {
        sourceLabel: `${offer.name}: +${offer.reward.countEach} ${ABILITY_DEFINITIONS[id].name}`,
        timestampMs: effectiveMs,
      });
      if (grant.ok) nextGold = grant.wallet;
    }
  } else if (offer.reward.kind === 'weekly_special_chest') {
    nextCrystal = {
      ...nextCrystal,
      premiumChests: {
        ...nextCrystal.premiumChests,
        weekly_special: nextCrystal.premiumChests.weekly_special + offer.reward.count,
      },
    };
  } else if (offer.reward.kind === 'collector_seal') {
    const credit = creditGoldToWallet(nextGold, {
      amount: offer.reward.bonusGold,
      source: 'achievement',
      label: `${offer.name} Hazine Bonusu (+${offer.reward.bonusGold} Altın)`,
      idempotencyKey: `collector_seal_bonus:${offer.id}`,
      timestampMs: effectiveMs,
    });
    if (credit.ok) nextGold = credit.wallet;
    nextCrystal = {
      ...nextCrystal,
      ownedSpecialProductIds: [...nextCrystal.ownedSpecialProductIds, offer.id],
    };
  }

  return {
    ok: true,
    message: `${offer.name} satın alındı (-${offer.crystalPrice} Kristal)!`,
    nextCrystalWallet: nextCrystal,
    nextGoldWallet: nextGold,
  };
}

// ============================================================================
// H. Per-Type Bulk Opening for Premium Shop Chests (Rare Item & Weekly Special)
// ============================================================================

export interface BulkPremiumChestOpenOutcome {
  readonly ok: boolean;
  readonly error?: string;
  readonly chestType: PremiumShopChestType;
  readonly openedCount: number;
  readonly totalGoldAwarded: number;
  readonly abilitiesAwarded: readonly { readonly abilityId: AbilityId; readonly count: number }[];
  readonly headline: string;
  readonly subtext: string;
  readonly nextCrystalWallet: SwampCrystalWalletState;
  readonly nextGoldWallet: GoldWalletState;
}

/**
 * Opens ALL owned chests of ONE specific premium chest type (`rare_item` OR `weekly_special`),
 * rolling each chest independently against its own existing probability table without mixing
 * any other chest type.
 */
export function openAllPremiumShopChestsOfType(
  crystalWallet: SwampCrystalWalletState,
  goldWallet: GoldWalletState,
  chestType: PremiumShopChestType,
  options?: {
    readonly isAdminTest?: boolean;
    readonly rng?: () => number;
    readonly timestampMs?: number;
  }
): BulkPremiumChestOpenOutcome {
  if (options?.isAdminTest) {
    return {
      ok: false,
      error: 'Admin Test Modunda toplu sandık açılamaz.',
      chestType,
      openedCount: 0,
      totalGoldAwarded: 0,
      abilitiesAwarded: [],
      headline: '',
      subtext: '',
      nextCrystalWallet: crystalWallet,
      nextGoldWallet: goldWallet,
    };
  }

  const owned = Math.max(0, Math.floor(crystalWallet.premiumChests[chestType] ?? 0));
  if (owned <= 0) {
    return {
      ok: false,
      error: 'Bu türde açılacak sandığın yok.',
      chestType,
      openedCount: 0,
      totalGoldAwarded: 0,
      abilitiesAwarded: [],
      headline: '',
      subtext: '',
      nextCrystalWallet: crystalWallet,
      nextGoldWallet: goldWallet,
    };
  }

  let curCrystal = crystalWallet;
  let curGold = goldWallet;
  let openedCount = 0;
  let totalGoldAwarded = 0;
  const abilityTotals = new Map<AbilityId, number>();
  const baseTs = options?.timestampMs ?? Date.now();

  for (let i = 0; i < owned; i++) {
    const res = openPremiumShopChest(curCrystal, curGold, chestType, {
      isAdminTest: false,
      rng: options?.rng,
      timestampMs: baseTs + i,
    });
    if (!res.ok) break;
    curCrystal = res.nextCrystalWallet;
    curGold = res.nextGoldWallet;
    openedCount += 1;
    totalGoldAwarded += res.goldAwarded;
    for (const a of res.awardedAbilities) {
      abilityTotals.set(a.abilityId, (abilityTotals.get(a.abilityId) ?? 0) + a.count);
    }
  }

  const abilitiesAwarded = Array.from(abilityTotals.entries()).map(([abilityId, count]) => ({
    abilityId,
    count,
  }));
  const label = chestType === 'weekly_special' ? 'Haftalık Özel Sandık' : 'Nadir Eşya Sandığı';
  const summaryParts: string[] = [];
  if (totalGoldAwarded > 0) summaryParts.push(`+${totalGoldAwarded} Altın`);
  for (const a of abilitiesAwarded) {
    summaryParts.push(`+${a.count} ${ABILITY_DEFINITIONS[a.abilityId].name}`);
  }

  return {
    ok: openedCount > 0,
    chestType,
    openedCount,
    totalGoldAwarded,
    abilitiesAwarded,
    headline: `${openedCount} ${label} Açıldı!`,
    subtext: summaryParts.join(' · ') || 'Ödüllerin envanterine eklendi.',
    nextCrystalWallet: curCrystal,
    nextGoldWallet: curGold,
  };
}

// ============================================================================
// I. Persistent Active Lives Preservation Across Level Transitions (Per Difficulty)
// ============================================================================

export const ACTIVE_LIVES_BY_DIFFICULTY_STORAGE_KEY = 'swamp_ghost_active_lives_v1';

export type LifeGainSource = 'chest' | 'ghost_drop' | 'shop_purchase';

export interface ActiveLivesByDifficultyState {
  readonly version: 1;
  /** Remaining lives carried between levels for each difficulty. Missing key means full maxLives. */
  readonly livesByDifficulty: Readonly<Partial<Record<DifficultyId, number>>>;
}

export function createInitialActiveLivesState(): ActiveLivesByDifficultyState {
  return {
    version: 1,
    livesByDifficulty: {},
  };
}

export function normalizeActiveLivesState(raw: unknown): ActiveLivesByDifficultyState {
  if (!raw || typeof raw !== 'object') return createInitialActiveLivesState();
  const obj = raw as Record<string, unknown>;
  const mapRaw =
    obj.livesByDifficulty && typeof obj.livesByDifficulty === 'object'
      ? (obj.livesByDifficulty as Record<string, unknown>)
      : {};
  const validDiffs: readonly DifficultyId[] = ['very_easy', 'easy', 'normal', 'hard', 'master'];
  const cleaned: Partial<Record<DifficultyId, number>> = {};
  for (const d of validDiffs) {
    const val = mapRaw[d];
    if (typeof val === 'number' && Number.isFinite(val) && val >= 1) {
      cleaned[d] = Math.min(12, Math.floor(val));
    }
  }
  return {
    version: 1,
    livesByDifficulty: cleaned,
  };
}

export function loadActiveLivesByDifficulty(
  storage: WalletStorageLike | null = getDefaultStorage()
): ActiveLivesByDifficultyState {
  if (!storage) return createInitialActiveLivesState();
  try {
    const raw = storage.getItem(ACTIVE_LIVES_BY_DIFFICULTY_STORAGE_KEY);
    if (!raw) return createInitialActiveLivesState();
    return normalizeActiveLivesState(JSON.parse(raw));
  } catch {
    return createInitialActiveLivesState();
  }
}

export function saveActiveLivesByDifficulty(
  state: ActiveLivesByDifficultyState,
  storage: WalletStorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(ACTIVE_LIVES_BY_DIFFICULTY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors safely
  }
}

/**
 * Resolves the exact starting lives for launching a level:
 * - `'continue_progression'` (level transition / next level / map launch on same difficulty):
 *   preserves missing lives (`>= 1`) without auto-refilling to maxLives!
 * - `'fresh_session'` (brand-new run after Game Over where lives hit 0): starts at `maxLives`.
 */
export function resolveStartingLivesForLevel(
  store: ActiveLivesByDifficultyState,
  difficulty: DifficultyId,
  maxLives: number,
  mode: 'continue_progression' | 'fresh_session' = 'continue_progression'
): number {
  const safeMax = Math.max(BASE_MAX_LIVES, Math.min(12, Math.floor(maxLives)));
  if (mode === 'fresh_session') {
    return safeMax;
  }
  const stored = store.livesByDifficulty[difficulty];
  if (typeof stored === 'number' && Number.isFinite(stored) && stored >= 1) {
    return Math.max(1, Math.min(safeMax, Math.floor(stored)));
  }
  return safeMax;
}

/**
 * Syncs live gameplay lives into persistent per-difficulty storage:
 * - When `currentLives <= 0` (Game Over), clears the depleted difficulty entry so the next
 *   brand-new session starts fresh with full `maxLives`.
 * - When `currentLives >= 1`, preserves the exact remaining count (including missing lives)
 *   across level transitions and app reloads.
 */
export function recordCurrentLivesForDifficulty(
  store: ActiveLivesByDifficultyState,
  difficulty: DifficultyId,
  currentLives: number,
  maxLives: number,
  isAdminTest = false
): ActiveLivesByDifficultyState {
  if (isAdminTest) return store;
  const safeMax = Math.max(BASE_MAX_LIVES, Math.min(12, Math.floor(maxLives)));
  const clamped = Math.max(0, Math.min(safeMax, Math.floor(Number(currentLives) || 0)));

  if (clamped <= 0) {
    if (store.livesByDifficulty[difficulty] === undefined) return store;
    const nextMap = { ...store.livesByDifficulty };
    delete nextMap[difficulty];
    return { version: 1, livesByDifficulty: nextMap };
  }

  if (store.livesByDifficulty[difficulty] === clamped) {
    return store;
  }

  return {
    version: 1,
    livesByDifficulty: {
      ...store.livesByDifficulty,
      [difficulty]: clamped,
    },
  };
}

/**
 * Increases stored current lives for a difficulty ONLY from allowed life-gain sources
 * (chest reward, ghost life drop, or direct shop/revive life purchase).
 * Never exceeds `maxLives` and NEVER runs during normal level transitions.
 */
export function grantExtraCurrentLifeInStore(
  store: ActiveLivesByDifficultyState,
  difficulty: DifficultyId,
  amount: number,
  maxLives: number,
  _source: LifeGainSource,
  isAdminTest = false
): { readonly state: ActiveLivesByDifficultyState; readonly added: number; readonly currentLives: number } {
  const safeMax = Math.max(BASE_MAX_LIVES, Math.min(12, Math.floor(maxLives)));
  const before = resolveStartingLivesForLevel(store, difficulty, safeMax, 'continue_progression');
  if (isAdminTest) {
    return { state: store, added: 0, currentLives: before };
  }
  const safeAdd = Math.max(0, Math.floor(Number(amount) || 0));
  if (safeAdd <= 0 || before >= safeMax) {
    return { state: store, added: 0, currentLives: before };
  }
  const after = Math.min(safeMax, before + safeAdd);
  const nextState = recordCurrentLivesForDifficulty(store, difficulty, after, safeMax, false);
  return {
    state: nextState,
    added: after - before,
    currentLives: after,
  };
}

// ============================================================================
// 8. Independent 5-Stage Catalog Helper Evolution Engine (Gold & Dual-Currency)
//    - 1→2 & 2→3: Gold only
//    - 3→4 & 4→5: Gold + Crystal (atomic dual-currency pre-check & deduction)
//    - Dragon keeps its Google Play real-money evolution flow
//    - Gated by HELPER_UPGRADE_PRICING_APPROVED until pricing is approved
// ============================================================================

export type UpgradeCatalogHelperStageErrorCode =
  | 'ADMIN_TEST_BLOCKED'
  | 'INVALID_HELPER'
  | 'DRAGON_REAL_MONEY_ONLY'
  | 'NOT_OWNED'
  | 'MAX_LEVEL_REACHED'
  | 'PRICING_PENDING_APPROVAL'
  | 'INSUFFICIENT_GOLD'
  | 'INSUFFICIENT_CRYSTAL'
  | 'DUPLICATE_KEY';

export interface UpgradeCatalogHelperStageResult {
  readonly ok: boolean;
  readonly code?: UpgradeCatalogHelperStageErrorCode;
  readonly error?: string;
  readonly message: string;
  readonly helperId: string;
  readonly previousLevel: number;
  readonly newLevel: number;
  readonly cost: HelperStageUpgradeCost | null;
  readonly nextGoldWallet: GoldWalletState;
  readonly nextCrystalWallet: SwampCrystalWalletState;
}

export function upgradeCatalogHelperStage(
  goldWallet: GoldWalletState,
  crystalWallet: SwampCrystalWalletState,
  helperId: string,
  options?: {
    readonly isAdminTest?: boolean;
    /** Must stay false in production until proposed helper upgrade pricing is approved */
    readonly allowUnapprovedForTesting?: boolean;
    readonly persist?: boolean;
    readonly storage?: WalletStorageLike | null;
    readonly timestampMs?: number;
  }
): UpgradeCatalogHelperStageResult {
  const currentLevel = clampCatalogHelperEvolutionLevel(goldWallet.helperLevels[helperId] ?? 1);
  const fail = (
    code: UpgradeCatalogHelperStageErrorCode,
    error: string,
    cost: HelperStageUpgradeCost | null = null
  ): UpgradeCatalogHelperStageResult => ({
    ok: false,
    code,
    error,
    message: error,
    helperId,
    previousLevel: currentLevel,
    newLevel: currentLevel,
    cost,
    nextGoldWallet: goldWallet,
    nextCrystalWallet: crystalWallet,
  });

  if (options?.isAdminTest) {
    return fail('ADMIN_TEST_BLOCKED', 'Admin Test Modunda yardımcı hayalet geliştirilemez.');
  }
  if (!isCatalogHelperId(helperId)) {
    return fail('INVALID_HELPER', 'Geçersiz yardımcı hayalet kimliği.');
  }
  if (helperId === DRAGON_HELPER_ID) {
    return fail(
      'DRAGON_REAL_MONEY_ONLY',
      'Efsanevi Ejderha yalnızca Google Play Ejderha Gelişim paketleriyle yükseltilebilir.'
    );
  }
  const def = CATALOG_HELPER_DEFINITIONS[helperId as CatalogHelperId];
  if (!goldWallet.ownedItemIds.includes(helperId)) {
    return fail('NOT_OWNED', `${def.name} önce satın alınmalıdır.`);
  }
  if (currentLevel >= 5) {
    return fail('MAX_LEVEL_REACHED', `${def.name} zaten maksimum 5. seviyede.`);
  }

  const cost = getProposedHelperUpgradeCost(helperId, currentLevel);
  if (!cost) {
    return fail('MAX_LEVEL_REACHED', `${def.name} için yeni geliştirme aşaması bulunmuyor.`);
  }

  if (!isHelperUpgradePricingApproved(helperId) && !options?.allowUnapprovedForTesting) {
    return fail(
      'PRICING_PENDING_APPROVAL',
      'Yardımcı hayalet geliştirme fiyatları onay bekliyor. Onaylandıktan sonra aktif edilecektir.',
      cost
    );
  }

  // Atomic pre-validation of BOTH currencies BEFORE deducting either!
  if (goldWallet.balance < cost.gold) {
    return fail(
      'INSUFFICIENT_GOLD',
      `Yetersiz Altın: ${def.name} Sv.${cost.toLevel} için ${cost.gold} Altın gerekiyor (Mevcut: ${goldWallet.balance}).`,
      cost
    );
  }
  if (cost.crystal > 0 && crystalWallet.balance < cost.crystal) {
    return fail(
      'INSUFFICIENT_CRYSTAL',
      `Yetersiz Kristal: ${def.name} Sv.${cost.toLevel} için ${cost.crystal} Kristal gerekiyor (Mevcut: ${crystalWallet.balance}).`,
      cost
    );
  }

  const ts = options?.timestampMs ?? Date.now();
  const activeDiff = resolveDifficultyId(goldWallet.activeDifficulty ?? DEFAULT_DIFFICULTY);
  const idempotencyKey = `helper_evo:${activeDiff}:${helperId}:to_${cost.toLevel}`;

  const goldSpend = spendGoldFromWallet(goldWallet, {
    amount: cost.gold,
    label: `${def.name} Geliştirme (Sv.${cost.fromLevel} → Sv.${cost.toLevel})`,
    itemId: helperId,
    idempotencyKey,
    isAdminTest: false,
    timestampMs: ts,
  });
  if (!goldSpend.ok) {
    return fail(
      goldSpend.code === 'DUPLICATE_KEY' ? 'DUPLICATE_KEY' : 'INSUFFICIENT_GOLD',
      goldSpend.error || 'Altın harcaması tamamlanamadı.',
      cost
    );
  }

  let nextCrystal = crystalWallet;
  if (cost.crystal > 0) {
    const crystalSpend = spendCrystalsFromWallet(crystalWallet, {
      amount: cost.crystal,
      label: `${def.name} Geliştirme (Sv.${cost.fromLevel} → Sv.${cost.toLevel})`,
      itemId: helperId,
      idempotencyKey,
      isAdminTest: false,
      timestampMs: ts,
    });
    if (!crystalSpend.ok) {
      // Atomic rollback: return original untouched gold & crystal wallets
      return fail(
        crystalSpend.duplicate ? 'DUPLICATE_KEY' : 'INSUFFICIENT_CRYSTAL',
        crystalSpend.error || 'Kristal harcaması tamamlanamadı.',
        cost
      );
    }
    nextCrystal = crystalSpend.wallet;
  }

  const nextGold: GoldWalletState = syncActiveDifficultySlice({
    ...goldSpend.wallet,
    helperLevels: {
      ...goldSpend.wallet.helperLevels,
      [helperId]: cost.toLevel,
    },
  });

  if (options?.persist) {
    saveGoldWallet(nextGold, options.storage);
    if (cost.crystal > 0) {
      saveSwampCrystalWallet(nextCrystal, options.storage);
    }
  }

  return {
    ok: true,
    message:
      cost.crystal > 0
        ? `${def.name} Seviye ${cost.toLevel} aşamasına yükseltildi (-${cost.gold} Altın, -${cost.crystal} Kristal)!`
        : `${def.name} Seviye ${cost.toLevel} aşamasına yükseltildi (-${cost.gold} Altın)!`,
    helperId,
    previousLevel: cost.fromLevel,
    newLevel: cost.toLevel,
    cost,
    nextGoldWallet: nextGold,
    nextCrystalWallet: nextCrystal,
  };
}


