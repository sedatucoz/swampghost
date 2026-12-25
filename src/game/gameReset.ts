import {
  ACTIVE_LIVES_BY_DIFFICULTY_STORAGE_KEY,
  PERMANENT_EXTRA_LIFE_STORAGE_KEY,
  SWAMP_CRYSTAL_STORAGE_KEY,
} from './crystalAndShopSystem';
import { DIFFICULTY_INTRO_STORAGE_KEY } from './difficultyIntroCinematic';
import { DRAGON_MAP_INTRO_STORAGE_KEY } from './dragonMapIntro';
import {
  DAILY_LOGIN_PROMPT_STORAGE_KEY,
  GOLD_WALLET_STORAGE_KEY,
} from './goldEconomy';
import { INTRO_CINEMATIC_STORAGE_KEY } from './introCinematic';
import { LEVEL_GHOST_INTRO_STORAGE_KEY } from './levelGhostIntros';
import { LEVEL_ITEM_GIFT_STORAGE_KEY } from './levelItemGifts';
import { ONBOARDING_TUTORIAL_STORAGE_KEY } from './onboardingTutorial';
import {
  DEFEATED_BOSSES_BY_DIFFICULTY_STORAGE_KEY,
  LEGACY_DEFEATED_BOSSES_STORAGE_KEY,
  LEGACY_DEV_BOSS_STORAGE_KEY,
  MAP_PROGRESS_BY_DIFFICULTY_STORAGE_KEY,
  MAP_PROGRESS_STORAGE_KEY,
} from './mapProgress';
import { SMART_TUTORIAL_STORAGE_KEY } from './playerSystems';
import { PROFILE_AVATAR_STORAGE_KEY } from './profileAvatar';
import { PROGRESSION_STORAGE_KEY } from './progressionSystem';
import { PLAYED_LEVELS_STORAGE_KEY } from './worldMapReferenceHotspots';

// ============================================================================
// Safe, Allowlisted Player Progress Reset (Settings -> "Oyunu Sıfırla")
// ============================================================================

export interface ResettableStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

/**
 * Exact allowlist of known Swamp Ghost player progression & save keys cleared
 * ONLY when the player explicitly confirms "Oyunu Sıfırla" in Settings.
 *
 * Strictly EXCLUDES:
 * - Technical app / device / Android / Capacitor configuration keys
 * - Player audio & display preferences (`swamp_ghost_player_settings_v1`, `swamp_ghost_muted_v1`, `swamp_ghost_visual_settings_v1`)
 * - Server-verified Google Play real-money receipt audit ledger (`swamp_ghost_gp_purchase_ledger_v1`)
 * - Server-verified Permanent +1 Can real-money entitlements (`swamp_ghost_perm_extra_lives_v1`)
 */
export const PLAYER_RESET_STORAGE_KEYS: readonly string[] = Object.freeze([
  // Opening cinematic & all 5 per-difficulty intro cinematic records
  INTRO_CINEMATIC_STORAGE_KEY,
  DIFFICULTY_INTRO_STORAGE_KEY,

  // Shared gold wallet, Bataklık Kristali wallet, active lives, daily prompt, owned helpers, abilities & reward keys
  GOLD_WALLET_STORAGE_KEY,
  SWAMP_CRYSTAL_STORAGE_KEY,
  ACTIVE_LIVES_BY_DIFFICULTY_STORAGE_KEY,
  DAILY_LOGIN_PROMPT_STORAGE_KEY,

  // Collection Book, Daily Quests, Permanent Achievements, Chests, Milestones & 3-star chest keys
  PROGRESSION_STORAGE_KEY,

  // Per-difficulty Level 1-50 Map progression & Boss defeat records (v2 + legacy v1)
  MAP_PROGRESS_BY_DIFFICULTY_STORAGE_KEY,
  MAP_PROGRESS_STORAGE_KEY,
  PLAYED_LEVELS_STORAGE_KEY,
  DEFEATED_BOSSES_BY_DIFFICULTY_STORAGE_KEY,
  LEGACY_DEFEATED_BOSSES_STORAGE_KEY,
  LEGACY_DEV_BOSS_STORAGE_KEY,

  // First-encounter banners, smart tutorial seen tips, level item gifts, best score, local profile & offline queue
  'swamp-ghost-seen-intros-v1',
  SMART_TUTORIAL_STORAGE_KEY,
  LEVEL_ITEM_GIFT_STORAGE_KEY,
  'swamp_ghost_best_score_v1',
  'swamp_ghost_local_profile_v1',
  'swamp_ghost_selected_difficulty_v1',
  'swamp_ghost_pending_scores_v1',
  PROFILE_AVATAR_STORAGE_KEY,
  DRAGON_MAP_INTRO_STORAGE_KEY,
  LEVEL_GHOST_INTRO_STORAGE_KEY,
  ONBOARDING_TUTORIAL_STORAGE_KEY,
]);

/**
 * Technical preferences & verified receipt audit / permanent purchase entitlement keys
 * that MUST NEVER be deleted during a player progression reset.
 */
export const PRESERVED_TECHNICAL_STORAGE_KEYS: readonly string[] = Object.freeze([
  'swamp_ghost_player_settings_v1',
  'swamp_ghost_muted_v1',
  'swamp_ghost_visual_settings_v1',
  'swamp_ghost_gp_purchase_ledger_v1',
  PERMANENT_EXTRA_LIFE_STORAGE_KEY,
]);

/** Exact confirmation title & message required for the Settings Reset modal */
export const GAME_RESET_CONFIRM_TITLE = 'Oyunu Sıfırlamak İstiyor musunuz?';
export const GAME_RESET_CONFIRM_MESSAGE =
  'Tüm oyun ilerlemeniz, seviyeleriniz, altınlarınız, XP puanlarınız, yardımcı hayaletleriniz, satın aldığınız oyun içi eşyalarınız, koleksiyonunuz, görev ilerlemeleriniz ve kayıtlı ödülleriniz silinecek. Oyuna en baştan başlayacaksınız. Bu işlem geri alınamaz. Emin misiniz?';

export interface GameResetExecutionResult {
  readonly ok: boolean;
  readonly skippedAlreadyInProgress: boolean;
  readonly removedKeys: readonly string[];
  readonly failedKeys: readonly string[];
}

let resetInProgressLock = false;

export function isGameResetInProgress(): boolean {
  return resetInProgressLock;
}

/**
 * Safely deletes ONLY the allowlisted Swamp Ghost player progression keys.
 * Never calls `storage.clear()` so technical settings, Capacitor keys, and
 * non-game data are 100% preserved. Protected by an atomic in-flight lock so
 * rapid repeated clicks can never execute overlapping resets.
 */
export function executeSafePlayerProgressReset(
  storage?: ResettableStorageLike | null
): GameResetExecutionResult {
  if (resetInProgressLock) {
    return {
      ok: false,
      skippedAlreadyInProgress: true,
      removedKeys: [],
      failedKeys: [],
    };
  }

  resetInProgressLock = true;
  const removedKeys: string[] = [];
  const failedKeys: string[] = [];

  try {
    const store =
      storage ??
      (typeof window !== 'undefined' && window.localStorage ? window.localStorage : null);

    if (store) {
      for (const key of PLAYER_RESET_STORAGE_KEYS) {
        try {
          store.removeItem(key);
          removedKeys.push(key);
        } catch {
          failedKeys.push(key);
        }
      }
    }

    return {
      ok: failedKeys.length === 0,
      skippedAlreadyInProgress: false,
      removedKeys,
      failedKeys,
    };
  } finally {
    resetInProgressLock = false;
  }
}
