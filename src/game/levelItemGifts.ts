import { ABILITY_DEFINITIONS, type AbilityId } from './abilities';
import {
  grantAbilityChargeToWallet,
  type GoldWalletState,
} from './goldEconomy';

// ============================================================================
// Swamp Ghost Level-Based Free Item Gifts & Guided Intro Persistence
// ============================================================================

export const LEVEL_ITEM_GIFT_STORAGE_KEY = 'swamp_ghost_level_item_gifts_v1';

/** Mandatory celebration & input-lock duration before opening LevelCompleteModal */
export const LEVEL_COMPLETE_CELEBRATION_DURATION_MS = 2000;

/**
 * Exact real-gameplay duration (in seconds / ms) on first entry to Levels 2-6
 * during which normal play runs before the ~1s item intro transition effect starts.
 * Uniform across ALL difficulties; excludes loading screens, videos, and pauses.
 */
export const ITEM_INTRO_NORMAL_PLAY_DELAY_SEC = 5.0;
export const ITEM_INTRO_NORMAL_PLAY_DELAY_MS = 5000;

/**
 * Special ~1-second transition effect + temporary ghost emergence surge played
 * right at the 5th second (5.0s -> 6.0s) before smoothly opening the item intro modal.
 */
export const ITEM_INTRO_SURGE_BUILDUP_SEC = 1.0;
export const ITEM_INTRO_SURGE_BUILDUP_MS = 1000;
export const ITEM_INTRO_SURGE_START_SEC = ITEM_INTRO_NORMAL_PLAY_DELAY_SEC;
export const ITEM_INTRO_MODAL_OPEN_SEC = Number(
  (ITEM_INTRO_NORMAL_PLAY_DELAY_SEC + ITEM_INTRO_SURGE_BUILDUP_SEC).toFixed(2)
);
export const ITEM_INTRO_MODAL_OPEN_MS = Math.round(ITEM_INTRO_MODAL_OPEN_SEC * 1000);

/**
 * Mandatory input-lock duration (2 seconds) after LevelItemGiftModal appears
 * so KULLAN and ATLA cannot be accidentally tapped right as the modal opens.
 */
export const ITEM_INTRO_BUTTON_LOCK_MS = 2000;

export type LevelItemIntroTimingPhase =
  | 'inactive'
  | 'waiting_normal_play'
  | 'surge_buildup'
  | 'open_modal';

export type LevelGiftIntroOutcome = 'pending' | 'used' | 'skipped';

export interface LevelItemGiftDefinition {
  readonly level: number;
  readonly abilityId: AbilityId;
  readonly displayName: string;
  readonly badge: string;
  readonly whatItDoes: string;
  readonly howToUse: string;
  readonly guidedPrompt: string;
}

export const LEVEL_ITEM_GIFTS: readonly LevelItemGiftDefinition[] = Object.freeze([
  Object.freeze({
    level: 2,
    abilityId: 'ability_magic_lantern',
    displayName: ABILITY_DEFINITIONS.ability_magic_lantern.name,
    badge: 'SEVİYE 2 HEDİYESİ · +1 ÜCRETSİZ',
    whatItDoes: ABILITY_DEFINITIONS.ability_magic_lantern.description,
    howToUse:
      'Alt yetenek çubuğundaki Sihirli Fener ikonuna dokunarak hayaletleri anında dondurabilirsin.',
    guidedPrompt: 'Dondurmak için Sihirli Fener ikonuna dokun!',
  }),
  Object.freeze({
    level: 3,
    abilityId: 'ability_hourglass',
    displayName: ABILITY_DEFINITIONS.ability_hourglass.name,
    badge: 'SEVİYE 3 HEDİYESİ · +1 ÜCRETSİZ',
    whatItDoes: ABILITY_DEFINITIONS.ability_hourglass.description,
    howToUse:
      'Alt yetenek çubuğundaki Zaman Kum Saati ikonuna dokunarak zamanı yavaşlat.',
    guidedPrompt: 'Yavaşlatmak için Zaman Kum Saati ikonuna dokun!',
  }),
  Object.freeze({
    level: 4,
    abilityId: 'ability_magic_net',
    displayName: ABILITY_DEFINITIONS.ability_magic_net.name,
    badge: 'SEVİYE 4 HEDİYESİ · +1 ÜCRETSİZ',
    whatItDoes: ABILITY_DEFINITIONS.ability_magic_net.description,
    howToUse:
      'Ekranda normal bir hayalet görünürken alt çubuktaki Sihirli Ağ ikonuna dokun.',
    guidedPrompt: 'Hayalet çıkınca Sihirli Ağ ikonuna dokun!',
  }),
  Object.freeze({
    level: 5,
    abilityId: 'ability_swamp_shield',
    displayName: ABILITY_DEFINITIONS.ability_swamp_shield.name,
    badge: 'SEVİYE 5 HEDİYESİ · +1 ÜCRETSİZ',
    whatItDoes: ABILITY_DEFINITIONS.ability_swamp_shield.description,
    howToUse:
      'Alt yetenek çubuğundaki Bataklık Kalkanı ikonuna dokunarak koruyucu kalkanı aç.',
    guidedPrompt: 'Korumak için Bataklık Kalkanı ikonuna dokun!',
  }),
  Object.freeze({
    level: 6,
    abilityId: 'ability_gold_magnet',
    displayName: 'Altın Mıknatısı Stoğu',
    badge: 'SEVİYE 6 HEDİYESİ · +1 ÜCRETSİZ',
    whatItDoes: ABILITY_DEFINITIONS.ability_gold_magnet.description,
    howToUse:
      'Alt yetenek çubuğundaki Altın Mıknatısı ikonuna dokunarak otomatik toplamayı başlat.',
    guidedPrompt: 'Altın toplamak için Altın Mıknatısı ikonuna dokun!',
  }),
]);

export const LEVEL_ITEM_GIFT_BY_LEVEL: Readonly<Record<number, LevelItemGiftDefinition>> =
  Object.freeze(
    LEVEL_ITEM_GIFTS.reduce<Record<number, LevelItemGiftDefinition>>((acc, item) => {
      acc[item.level] = item;
      return acc;
    }, {})
  );

export function getLevelItemGiftForLevel(level: number): LevelItemGiftDefinition | null {
  const safeLevel = Math.floor(level);
  return LEVEL_ITEM_GIFT_BY_LEVEL[safeLevel] ?? null;
}

export interface LevelItemGiftState {
  readonly version: 1;
  readonly grantedLevels: readonly number[];
  readonly introStatusByLevel: Readonly<Record<string, LevelGiftIntroOutcome>>;
}

export interface GiftStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export function createInitialLevelItemGiftState(): LevelItemGiftState {
  return {
    version: 1,
    grantedLevels: [],
    introStatusByLevel: {},
  };
}

export function normalizeLevelItemGiftState(raw: unknown): LevelItemGiftState {
  if (!raw || typeof raw !== 'object') {
    return createInitialLevelItemGiftState();
  }
  const obj = raw as Record<string, unknown>;
  const grantedSet = new Set<number>();
  if (Array.isArray(obj.grantedLevels)) {
    for (const lv of obj.grantedLevels) {
      const n = Math.floor(Number(lv));
      if (Number.isFinite(n) && n in LEVEL_ITEM_GIFT_BY_LEVEL) {
        grantedSet.add(n);
      }
    }
  }

  const introStatusByLevel: Record<string, LevelGiftIntroOutcome> = {};
  if (obj.introStatusByLevel && typeof obj.introStatusByLevel === 'object') {
    for (const [key, val] of Object.entries(obj.introStatusByLevel as Record<string, unknown>)) {
      const n = Math.floor(Number(key));
      if (
        n in LEVEL_ITEM_GIFT_BY_LEVEL &&
        (val === 'pending' || val === 'used' || val === 'skipped')
      ) {
        introStatusByLevel[String(n)] = val;
      }
    }
  }

  return {
    version: 1,
    grantedLevels: Array.from(grantedSet).sort((a, b) => a - b),
    introStatusByLevel,
  };
}

export function loadLevelItemGiftState(
  storage?: GiftStorageLike | null
): LevelItemGiftState {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return createInitialLevelItemGiftState();
  try {
    const raw = store.getItem(LEVEL_ITEM_GIFT_STORAGE_KEY);
    if (!raw) return createInitialLevelItemGiftState();
    return normalizeLevelItemGiftState(JSON.parse(raw));
  } catch {
    return createInitialLevelItemGiftState();
  }
}

export function saveLevelItemGiftState(
  state: LevelItemGiftState,
  storage?: GiftStorageLike | null
): boolean {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return false;
  try {
    store.setItem(
      LEVEL_ITEM_GIFT_STORAGE_KEY,
      JSON.stringify(normalizeLevelItemGiftState(state))
    );
    return true;
  } catch {
    return false;
  }
}

export interface ClaimLevelItemGiftResult {
  readonly gift: LevelItemGiftDefinition | null;
  readonly granted: boolean;
  readonly shouldShowIntro: boolean;
  readonly blockedByAdmin: boolean;
  readonly nextGiftState: LevelItemGiftState;
  readonly nextWallet: GoldWalletState;
}

/**
 * Claims the one-time free item gift for Levels 2–6 upon first entry.
 * - Strictly idempotent: replaying a level or reopening the app NEVER grants the item twice.
 * - Preserves all existing inventory, gold, and purchased items.
 * - Strictly isolated from Admin Test Mode.
 */
export function claimLevelItemGiftForLevel(
  giftState: LevelItemGiftState,
  wallet: GoldWalletState,
  level: number,
  options?: {
    readonly isAdminTest?: boolean;
    readonly timestampMs?: number;
  }
): ClaimLevelItemGiftResult {
  const gift = getLevelItemGiftForLevel(level);
  if (!gift) {
    return {
      gift: null,
      granted: false,
      shouldShowIntro: false,
      blockedByAdmin: false,
      nextGiftState: giftState,
      nextWallet: wallet,
    };
  }

  if (options?.isAdminTest) {
    return {
      gift,
      granted: false,
      shouldShowIntro: false,
      blockedByAdmin: true,
      nextGiftState: giftState,
      nextWallet: wallet,
    };
  }

  const levelKey = String(gift.level);
  const alreadyGranted = giftState.grantedLevels.includes(gift.level);

  if (alreadyGranted) {
    const status = giftState.introStatusByLevel[levelKey];
    const introNotResolved = status !== 'used' && status !== 'skipped';
    return {
      gift,
      granted: false,
      shouldShowIntro: introNotResolved,
      blockedByAdmin: false,
      nextGiftState:
        introNotResolved && status !== 'pending'
          ? {
              ...giftState,
              introStatusByLevel: {
                ...giftState.introStatusByLevel,
                [levelKey]: 'pending',
              },
            }
          : giftState,
      nextWallet: wallet,
    };
  }

  const grantRes = grantAbilityChargeToWallet(wallet, gift.abilityId, 1, {
    isAdminTest: false,
    sourceLabel: `Seviye ${gift.level} Ücretsiz Hediye: +1 ${gift.displayName}`,
    timestampMs: options?.timestampMs,
  });

  const nextGiftState: LevelItemGiftState = {
    version: 1,
    grantedLevels: [...giftState.grantedLevels, gift.level].sort((a, b) => a - b),
    introStatusByLevel: {
      ...giftState.introStatusByLevel,
      [levelKey]: 'pending',
    },
  };

  return {
    gift,
    granted: grantRes.ok,
    shouldShowIntro: true,
    blockedByAdmin: false,
    nextGiftState,
    nextWallet: grantRes.wallet,
  };
}

/**
 * Marks a level's item gift intro as resolved ('used' or 'skipped') so it never appears again.
 */
export function resolveLevelItemGiftIntro(
  giftState: LevelItemGiftState,
  level: number,
  outcome: 'used' | 'skipped'
): LevelItemGiftState {
  const safeLevel = Math.floor(level);
  if (!(safeLevel in LEVEL_ITEM_GIFT_BY_LEVEL)) return giftState;
  const levelKey = String(safeLevel);
  if (giftState.introStatusByLevel[levelKey] === outcome) return giftState;
  return {
    ...giftState,
    introStatusByLevel: {
      ...giftState.introStatusByLevel,
      [levelKey]: outcome,
    },
  };
}

/**
 * Returns true strictly when entering a gifted level (Levels 2-6) whose item intro
 * has NOT yet been resolved ('used' or 'skipped') and we are NOT in Admin Test Mode.
 * Prevents the delayed item intro AND temporary ghost emergence surge from ever
 * re-firing after the player has already seen/completed/skipped the intro.
 */
export function isLevelItemGiftIntroEligible(
  giftState: LevelItemGiftState,
  level: number,
  options?: { readonly isAdminTest?: boolean }
): boolean {
  if (options?.isAdminTest) return false;
  const gift = getLevelItemGiftForLevel(level);
  if (!gift) return false;
  const status = giftState.introStatusByLevel[String(gift.level)];
  return status !== 'used' && status !== 'skipped';
}

/**
 * Evaluates the exact real-gameplay phase for the Level 2-6 item intro sequence:
 * - [0, 5.0s): 'waiting_normal_play' — completely normal gameplay dynamics.
 * - [5.0s, 6.0s): 'surge_buildup' — ~1-second special transition effect + temporary ghost density surge.
 * - [6.0s, ∞): 'open_modal' — triggered right after the 1s transition effect completes; grants gift & smoothly opens modal.
 * Identical across every difficulty; relies strictly on active gameplay seconds.
 */
export function evaluateLevelItemIntroPhase(
  elapsedPlaySec: number,
  isEligible: boolean
): LevelItemIntroTimingPhase {
  if (!isEligible) return 'inactive';
  const EPSILON = 1e-6;
  const safeSec = Number.isFinite(elapsedPlaySec) ? Math.max(0, elapsedPlaySec) : 0;
  if (safeSec + EPSILON < ITEM_INTRO_SURGE_START_SEC) {
    return 'waiting_normal_play';
  }
  if (safeSec + EPSILON < ITEM_INTRO_MODAL_OPEN_SEC) {
    return 'surge_buildup';
  }
  return 'open_modal';
}

// ============================================================================
// Pure Single-Fire Delayed Level Complete Celebration Scheduler
// ============================================================================

export interface ScheduledCelebrationHandle {
  readonly completionId: string;
  readonly delayMs: number;
  readonly cancel: () => void;
}

export interface LevelCompleteDelayController<TPayload> {
  readonly schedule: (
    completionId: string,
    payload: TPayload,
    onRevealModal: (payload: TPayload) => void
  ) => ScheduledCelebrationHandle | null;
  readonly cancelPending: () => void;
  readonly isCelebrating: () => boolean;
  readonly reset: () => void;
}

/**
 * Coordinates the mandatory 2-second post-completion celebration & input lock
 * before opening LevelCompleteModal, ensuring each completionId fires strictly once.
 */
export function createLevelCompleteDelayController<TPayload>(
  delayMs = LEVEL_COMPLETE_CELEBRATION_DURATION_MS,
  scheduler?: {
    readonly setTimeout: (fn: () => void, ms: number) => unknown;
    readonly clearTimeout: (handle: unknown) => void;
  }
): LevelCompleteDelayController<TPayload> {
  const setTimer =
    scheduler?.setTimeout ??
    ((fn: () => void, ms: number) => globalThis.setTimeout(fn, ms));
  const clearTimer =
    scheduler?.clearTimeout ??
    ((handle: unknown) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>));

  const seenIds = new Set<string>();
  let activeHandle: unknown = null;
  let celebrating = false;

  const cancelPending = () => {
    if (activeHandle !== null) {
      clearTimer(activeHandle);
      activeHandle = null;
    }
    celebrating = false;
  };

  return {
    schedule(completionId, payload, onRevealModal) {
      if (!completionId || seenIds.has(completionId)) {
        return null;
      }
      seenIds.add(completionId);
      cancelPending();
      celebrating = true;

      let fired = false;
      const safeDelay = Math.max(0, Math.floor(delayMs));
      activeHandle = setTimer(() => {
        if (fired) return;
        fired = true;
        activeHandle = null;
        celebrating = false;
        onRevealModal(payload);
      }, safeDelay);

      return {
        completionId,
        delayMs: safeDelay,
        cancel: cancelPending,
      };
    },
    cancelPending,
    isCelebrating: () => celebrating,
    reset() {
      cancelPending();
      seenIds.clear();
    },
  };
}
