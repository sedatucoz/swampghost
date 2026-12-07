/**
 * Stage 7 – Six Helper Ghosts & Upgrade System (Pure Decoupled Logic).
 *
 * Implements the exact tap-driven automatic catch rules across all 5 difficulties:
 * - Six helpers with fixed base valid-tap intervals:
 *   Basit (15), Kaşif (12), Büyücü (9), Kraliyet (6), Doğa (4), Kozmik (2)
 * - 5 upgrade levels (Lv 1..5): each upgrade reduces base tap interval by 1,
 *   strictly floored at >= 1 valid player tap (never faster than 1 tap).
 * - Difficulty support multipliers scaling effective tap cadence:
 *   Bebek %100, Çocuk %80, Ergen %60, Yetişkin %30, Usta %15.
 * - Purely tap-driven: stopping taps stops helper progress completely (zero timers).
 * - Reset cleanly on level start/restart, level advance, or helper switch.
 */

import { type DifficultyId, resolveDifficultyId } from './difficulty';

export type HelperId =
  | 'helper_basic'
  | 'helper_explorer'
  | 'helper_mage'
  | 'helper_royal'
  | 'helper_nature'
  | 'helper_cosmic';

export const HELPER_IDS: readonly HelperId[] = Object.freeze([
  'helper_basic',
  'helper_explorer',
  'helper_mage',
  'helper_royal',
  'helper_nature',
  'helper_cosmic',
]);

export const HELPER_MIN_LEVEL = 1;
export const HELPER_COMPANION_MAX_LEVEL = 5;

/**
 * Exact base valid-tap intervals at Helper Level 1 (before upgrades & difficulty scaling).
 */
export const HELPER_BASE_TAP_INTERVALS: Readonly<Record<HelperId, number>> = Object.freeze({
  helper_basic: 15,
  helper_explorer: 12,
  helper_mage: 9,
  helper_royal: 6,
  helper_nature: 4,
  helper_cosmic: 2,
});

/**
 * Display names matching the uploaded Helper Ghost artwork & Ghost Shop catalog.
 */
export const HELPER_DISPLAY_NAMES: Readonly<Record<HelperId, string>> = Object.freeze({
  helper_basic: 'Basit Hayalet',
  helper_explorer: 'Kaşif Hayalet',
  helper_mage: 'Büyücü Hayalet',
  helper_royal: 'Kraliyet Hayaleti',
  helper_nature: 'Doğa Hayaleti',
  helper_cosmic: 'Kozmik Hayalet',
});

/**
 * Verbatim extracted PNG artwork paths for the 6 uploaded helper ghosts.
 */
export const HELPER_SPRITE_PATHS: Readonly<Record<HelperId, string>> = Object.freeze({
  helper_basic: '/assets/helpers/helper_basic.png',
  helper_explorer: '/assets/helpers/helper_explorer.png',
  helper_mage: '/assets/helpers/helper_mage.png',
  helper_royal: '/assets/helpers/helper_royal.png',
  helper_nature: '/assets/helpers/helper_nature.png',
  helper_cosmic: '/assets/helpers/helper_cosmic.png',
});

/**
 * Difficulty support percentages controlling how frequently an equipped helper triggers:
 * - Bebek (very_easy):   100% support (1.00)
 * - Çocuk (easy):         80% support (0.80)
 * - Ergen (normal):       60% support (0.60)
 * - Yetişkin (hard):      30% support (0.30)
 * - Usta (master):        15% support (0.15)
 */
export const HELPER_DIFFICULTY_SUPPORT_RATES: Readonly<Record<DifficultyId, number>> =
  Object.freeze({
    very_easy: 1.0,
    easy: 0.8,
    normal: 0.6,
    hard: 0.3,
    master: 0.15,
  });

export interface HelperCompanionConfig {
  readonly helperId: string | null;
  readonly level: number;
}

export interface HelperCompanionState {
  /** Currently equipped helper ID, or null when no helper is active */
  helperId: HelperId | null;
  /** Clamped upgrade level (1..5 when active, 0 when none) */
  level: number;
  /** Valid player gameplay taps accumulated toward the next automatic catch */
  validTapCount: number;
  /** Effective valid taps required to trigger 1 automatic catch on active difficulty */
  effectiveTapInterval: number;
  /** Total helper automatic catches triggered inside the current level/run */
  autoCatchCount: number;
  /** Monotonic tick incremented on each automatic catch for subtle HUD feedback */
  lastAutoCatchTick: number;
  /** Short decaying visual feedback timer (seconds) in the companion HUD widget */
  lastAutoCatchFlashTimer: number;
}

export interface HelperCompanionHudInfo {
  readonly helperId: HelperId;
  readonly name: string;
  readonly spritePath: string;
  readonly level: number;
  readonly validTapCount: number;
  readonly effectiveTapInterval: number;
  readonly baseTapInterval: number;
  readonly supportPercent: number;
  readonly autoCatchCount: number;
  readonly lastAutoCatchTick: number;
  readonly flashActive: boolean;
}

export function isHelperId(value: string | null | undefined): value is HelperId {
  if (!value) return false;
  return (HELPER_IDS as readonly string[]).includes(value);
}

export function clampHelperLevel(level: number): number {
  if (!Number.isFinite(level)) return HELPER_MIN_LEVEL;
  return Math.max(HELPER_MIN_LEVEL, Math.min(HELPER_COMPANION_MAX_LEVEL, Math.floor(level)));
}

/**
 * Returns the helper's upgraded base tap interval (before difficulty scaling).
 * Formula: Lv 1 = base, Lv 2 = max(1, base - 1), ..., Lv 5 = max(1, base - 4).
 * Strictly never drops below 1 valid player tap.
 */
export function getHelperUpgradedBaseInterval(helperId: HelperId, level: number): number {
  const base = HELPER_BASE_TAP_INTERVALS[helperId];
  const clamped = clampHelperLevel(level);
  return Math.max(1, base - (clamped - 1));
}

export function getHelperDifficultySupportRate(difficulty: DifficultyId): number {
  const safeDiff = resolveDifficultyId(difficulty);
  return HELPER_DIFFICULTY_SUPPORT_RATES[safeDiff];
}

export function getHelperDifficultySupportPercent(difficulty: DifficultyId): number {
  return Math.round(getHelperDifficultySupportRate(difficulty) * 100);
}

/**
 * Computes the exact integer valid-player-tap interval required for 1 automatic catch
 * for a given helper, upgrade level (1..5), and difficulty.
 *
 * Lower support rate on harder difficulties proportionally stretches the required
 * valid player tap count while guaranteeing a strict floor of >= 1 tap.
 */
export function getHelperEffectiveTapInterval(
  helperId: HelperId,
  level: number,
  difficulty: DifficultyId
): number {
  const upgradedBase = getHelperUpgradedBaseInterval(helperId, level);
  const supportRate = getHelperDifficultySupportRate(difficulty);
  return Math.max(1, Math.round(upgradedBase / supportRate));
}

export function createHelperCompanionState(
  helperId: string | null = null,
  level = 1,
  difficulty: DifficultyId = 'normal'
): HelperCompanionState {
  if (!isHelperId(helperId)) {
    return {
      helperId: null,
      level: 0,
      validTapCount: 0,
      effectiveTapInterval: 0,
      autoCatchCount: 0,
      lastAutoCatchTick: 0,
      lastAutoCatchFlashTimer: 0,
    };
  }
  const safeLevel = clampHelperLevel(level);
  return {
    helperId,
    level: safeLevel,
    validTapCount: 0,
    effectiveTapInterval: getHelperEffectiveTapInterval(helperId, safeLevel, difficulty),
    autoCatchCount: 0,
    lastAutoCatchTick: 0,
    lastAutoCatchFlashTimer: 0,
  };
}

/**
 * Syncs equipped helper or upgrade level cleanly into the live companion state.
 * Resets `validTapCount` to 0 whenever the active helper changes or upgrades so
 * stale progress never leaks across helper swaps.
 */
export function syncHelperCompanionConfig(
  companion: HelperCompanionState,
  helperId: string | null,
  level: number,
  difficulty: DifficultyId
): boolean {
  const nextId = isHelperId(helperId) ? helperId : null;
  const nextLevel = nextId ? clampHelperLevel(level) : 0;
  const nextInterval = nextId
    ? getHelperEffectiveTapInterval(nextId, nextLevel, difficulty)
    : 0;

  const changed =
    companion.helperId !== nextId ||
    companion.level !== nextLevel ||
    companion.effectiveTapInterval !== nextInterval;

  if (!changed) return false;

  const helperSwappedOrUpgraded =
    companion.helperId !== nextId || companion.level !== nextLevel;

  companion.helperId = nextId;
  companion.level = nextLevel;
  companion.effectiveTapInterval = nextInterval;
  if (helperSwappedOrUpgraded || !nextId) {
    companion.validTapCount = 0;
    companion.lastAutoCatchFlashTimer = 0;
  } else if (companion.validTapCount > nextInterval) {
    companion.validTapCount = nextInterval;
  }
  return true;
}

/**
 * Resets per-level tap progress cleanly on level start, restart, level advance,
 * or return to title while preserving the equipped helper & recalculating its
 * effective tap interval for the active difficulty.
 */
export function resetHelperCompanionForLevel(
  companion: HelperCompanionState,
  difficulty: DifficultyId
): void {
  companion.validTapCount = 0;
  companion.autoCatchCount = 0;
  companion.lastAutoCatchFlashTimer = 0;
  companion.effectiveTapInterval = companion.helperId
    ? getHelperEffectiveTapInterval(companion.helperId, companion.level, difficulty)
    : 0;
}

/**
 * Advances the valid player tap counter by 1 and reports whether the threshold
 * for an automatic helper catch has been reached.
 *
 * NOTE: Caller MUST invoke this ONLY on valid gameplay taps inside active 'playing'
 * phase (never on empty water taps, menus, paused screens, or idle time).
 */
export function advanceHelperValidTapCounter(
  companion: HelperCompanionState,
  difficulty: DifficultyId
): { active: boolean; readyToCatch: boolean; validTapCount: number; effectiveTapInterval: number } {
  if (!companion.helperId) {
    return { active: false, readyToCatch: false, validTapCount: 0, effectiveTapInterval: 0 };
  }
  const interval = getHelperEffectiveTapInterval(
    companion.helperId,
    companion.level,
    difficulty
  );
  companion.effectiveTapInterval = interval;
  // Cap at interval so waiting for a normal ghost never overflows or fires multiple catches at once
  companion.validTapCount = Math.min(interval, companion.validTapCount + 1);
  return {
    active: true,
    readyToCatch: companion.validTapCount >= interval,
    validTapCount: companion.validTapCount,
    effectiveTapInterval: interval,
  };
}

/**
 * Consumes the accumulated valid taps when the helper successfully executes
 * 1 automatic normal-ghost catch.
 */
export function consumeHelperAutoCatch(companion: HelperCompanionState): void {
  companion.validTapCount = 0;
  companion.autoCatchCount += 1;
  companion.lastAutoCatchTick += 1;
  companion.lastAutoCatchFlashTimer = 0.85;
}

export function buildHelperCompanionHudInfo(
  companion: HelperCompanionState,
  difficulty: DifficultyId
): HelperCompanionHudInfo | null {
  if (!companion.helperId) return null;
  const effectiveInterval = getHelperEffectiveTapInterval(
    companion.helperId,
    companion.level,
    difficulty
  );
  return {
    helperId: companion.helperId,
    name: HELPER_DISPLAY_NAMES[companion.helperId],
    spritePath: HELPER_SPRITE_PATHS[companion.helperId],
    level: companion.level,
    validTapCount: Math.min(companion.validTapCount, effectiveInterval),
    effectiveTapInterval: effectiveInterval,
    baseTapInterval: getHelperUpgradedBaseInterval(companion.helperId, companion.level),
    supportPercent: getHelperDifficultySupportPercent(difficulty),
    autoCatchCount: companion.autoCatchCount,
    lastAutoCatchTick: companion.lastAutoCatchTick,
    flashActive: companion.lastAutoCatchFlashTimer > 0,
  };
}
