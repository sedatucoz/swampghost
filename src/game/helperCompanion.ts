/**
 * Centralized Helper Companion System (Pure Decoupled Logic).
 *
 * Manages ALL Helper Ghosts in one unified single-active architecture:
 * 1. Efsanevi Anka Hayaleti (`helper_phoenix`):
 *    - Legendary real-money companion (one-time permanent unlock + 250 gold + 50 elmas + 5 items x2).
 *    - Timed real auto-attack every 3.0 seconds when active & enabled.
 * 2. Twelve Catalog Helper Ghosts (`helper_mushroom` .. `helper_dragon`):
 *    - 6 Basic Gold helpers (12s real auto-attack) + 6 Advanced Elmas helpers
 *      (Kıvılcım 5.5s fast, Makinist 6s + tap support, Buzul 6s freeze burst,
 *       Gölge 6s double strike, Elektrik 6s 3-target chain, Ejderha 6s 3-target legendary).
 *    - Permanent silhouette level-unlock system (once unlocked by reaching unlockLevel, never re-locks).
 * 3. Six Legacy Shop Helper Ghosts (`helper_basic` .. `helper_cosmic`):
 *    - Fully preserved backwards-compatibly for existing players who already own them.
 *
 * Strict Invariants:
 * - Only ONE helper ghost may be active at a time (`helperId: HelperId | null`).
 * - Selecting/switching to another helper immediately resets timers/counters of the previous helper.
 * - Player ON/OFF toggle (`enabled`) immediately stops or resumes helper attacks cleanly.
 */

import { type DifficultyId, resolveDifficultyId } from './difficulty';
import {
  CATALOG_HELPER_DEFINITIONS,
  CATALOG_HELPER_IDS,
  type CatalogHelperDefinition,
  type CatalogHelperEffectKind,
  type CatalogHelperId,
  DRAGON_HELPER_ID,
  getCatalogHelperStage,
  getDragonEvolutionStage,
  isCatalogHelperId,
  PHOENIX_BUNDLE_CONFIG,
} from './economyConfig';

export const PHOENIX_HELPER_ID = 'helper_phoenix' as const;
export const PHOENIX_AUTO_ATTACK_INTERVAL_SEC = PHOENIX_BUNDLE_CONFIG.autoAttackIntervalSec;
export const PHOENIX_BONUS_GOLD_AMOUNT = PHOENIX_BUNDLE_CONFIG.bonusGold;
export const PHOENIX_BONUS_DIAMONDS_AMOUNT = PHOENIX_BUNDLE_CONFIG.bonusDiamonds;
export const PHOENIX_BONUS_EACH_ABILITY_COUNT = PHOENIX_BUNDLE_CONFIG.bonusEachAbilityQty;
export const PHOENIX_DEFAULT_PRICE_LABEL = PHOENIX_BUNDLE_CONFIG.defaultTargetPriceTry;
export const PHOENIX_DEFAULT_PRICE_SYMBOL = PHOENIX_BUNDLE_CONFIG.defaultTargetPriceSymbol;
export const PHOENIX_TAGLINE = 'Otomatik Dokunuş • 3 Saniyede Bir Dokunuş';

export type ShopHelperId =
  | 'helper_basic'
  | 'helper_explorer'
  | 'helper_mage'
  | 'helper_royal'
  | 'helper_nature'
  | 'helper_cosmic';

export type HelperId = typeof PHOENIX_HELPER_ID | CatalogHelperId | ShopHelperId;

export type HelperAttackMode = 'timed_real_attack' | 'tap_assisted';

export const SHOP_HELPER_IDS: readonly ShopHelperId[] = Object.freeze([
  'helper_basic',
  'helper_explorer',
  'helper_mage',
  'helper_royal',
  'helper_nature',
  'helper_cosmic',
]);

export const HELPER_IDS: readonly HelperId[] = Object.freeze([
  PHOENIX_HELPER_ID,
  ...CATALOG_HELPER_IDS,
  ...SHOP_HELPER_IDS,
]);

export const HELPER_MIN_LEVEL = 1;
export const HELPER_COMPANION_MAX_LEVEL = 5;

/**
 * Exact base valid-tap intervals at Helper Level 1 (for legacy tap-assisted shop helpers).
 * Timed helpers (Phoenix & 12 Catalog helpers) use timed intervals instead (base tap interval 0).
 */
export const HELPER_BASE_TAP_INTERVALS: Readonly<Record<HelperId, number>> = Object.freeze({
  helper_phoenix: 0,
  helper_mushroom: 0,
  helper_pirate: 0,
  helper_candle: 0,
  helper_detective: 0,
  helper_slime: 0,
  helper_pumpkin: 0,
  helper_spark: 0,
  helper_frost: 0,
  helper_electric: 0,
  helper_machinist: 0,
  helper_shadow: 0,
  helper_dragon: 0,
  helper_basic: 15,
  helper_explorer: 12,
  helper_mage: 9,
  helper_royal: 6,
  helper_nature: 4,
  helper_cosmic: 2,
});

/**
 * Display names for all helper ghosts (Legendary Phoenix + 12 catalog + 6 legacy shop helpers).
 */
export const HELPER_DISPLAY_NAMES: Readonly<Record<HelperId, string>> = Object.freeze({
  helper_phoenix: 'Efsanevi Anka Hayaleti',
  helper_mushroom: CATALOG_HELPER_DEFINITIONS.helper_mushroom.name,
  helper_pirate: CATALOG_HELPER_DEFINITIONS.helper_pirate.name,
  helper_candle: CATALOG_HELPER_DEFINITIONS.helper_candle.name,
  helper_detective: CATALOG_HELPER_DEFINITIONS.helper_detective.name,
  helper_slime: CATALOG_HELPER_DEFINITIONS.helper_slime.name,
  helper_pumpkin: CATALOG_HELPER_DEFINITIONS.helper_pumpkin.name,
  helper_spark: CATALOG_HELPER_DEFINITIONS.helper_spark.name,
  helper_frost: CATALOG_HELPER_DEFINITIONS.helper_frost.name,
  helper_electric: CATALOG_HELPER_DEFINITIONS.helper_electric.name,
  helper_machinist: CATALOG_HELPER_DEFINITIONS.helper_machinist.name,
  helper_shadow: CATALOG_HELPER_DEFINITIONS.helper_shadow.name,
  helper_dragon: CATALOG_HELPER_DEFINITIONS.helper_dragon.name,
  helper_basic: 'Basit Hayalet',
  helper_explorer: 'Kaşif Hayalet',
  helper_mage: 'Büyücü Hayalet',
  helper_royal: 'Kraliyet Hayaleti',
  helper_nature: 'Doğa Hayaleti',
  helper_cosmic: 'Kozmik Hayalet',
});

export const HELPER_SHORT_NAMES: Readonly<Record<HelperId, string>> = Object.freeze({
  helper_phoenix: 'Anka',
  helper_mushroom: 'Mantar',
  helper_pirate: 'Korsan',
  helper_candle: 'Mum',
  helper_detective: 'Dedektif',
  helper_slime: 'Balçık',
  helper_pumpkin: 'Kabak',
  helper_spark: 'Kıvılcım',
  helper_frost: 'Buzul',
  helper_electric: 'Elektrik',
  helper_machinist: 'Makinist',
  helper_shadow: 'Gölge',
  helper_dragon: 'Ejderha',
  helper_basic: 'Basit',
  helper_explorer: 'Kaşif',
  helper_mage: 'Büyücü',
  helper_royal: 'Kraliyet',
  helper_nature: 'Doğa',
  helper_cosmic: 'Kozmik',
});

/**
 * Artwork paths for all helper ghosts.
 */
export const HELPER_SPRITE_PATHS: Readonly<Record<HelperId, string>> = Object.freeze({
  helper_phoenix: '/assets/helpers/helper_phoenix.png',
  helper_mushroom: CATALOG_HELPER_DEFINITIONS.helper_mushroom.portraitSrc,
  helper_pirate: CATALOG_HELPER_DEFINITIONS.helper_pirate.portraitSrc,
  helper_candle: CATALOG_HELPER_DEFINITIONS.helper_candle.portraitSrc,
  helper_detective: CATALOG_HELPER_DEFINITIONS.helper_detective.portraitSrc,
  helper_slime: CATALOG_HELPER_DEFINITIONS.helper_slime.portraitSrc,
  helper_pumpkin: CATALOG_HELPER_DEFINITIONS.helper_pumpkin.portraitSrc,
  helper_spark: CATALOG_HELPER_DEFINITIONS.helper_spark.portraitSrc,
  helper_frost: CATALOG_HELPER_DEFINITIONS.helper_frost.portraitSrc,
  helper_electric: CATALOG_HELPER_DEFINITIONS.helper_electric.portraitSrc,
  helper_machinist: CATALOG_HELPER_DEFINITIONS.helper_machinist.portraitSrc,
  helper_shadow: CATALOG_HELPER_DEFINITIONS.helper_shadow.portraitSrc,
  helper_dragon: CATALOG_HELPER_DEFINITIONS.helper_dragon.portraitSrc,
  helper_basic: '/assets/helpers/helper_basic.png',
  helper_explorer: '/assets/helpers/helper_explorer.png',
  helper_mage: '/assets/helpers/helper_mage.png',
  helper_royal: '/assets/helpers/helper_royal.png',
  helper_nature: '/assets/helpers/helper_nature.png',
  helper_cosmic: '/assets/helpers/helper_cosmic.png',
});

export type HelperAttackParticleStyle =
  | 'flame'
  | 'mist'
  | 'spark'
  | 'arcane'
  | 'crown'
  | 'leaf'
  | 'star'
  | 'spark_chain'
  | 'machinist_drone'
  | 'frost'
  | 'electric_field'
  | 'lightning'
  | 'shadow'
  | 'dragon'
  | 'spores'
  | 'candle_flame'
  | 'pirate_blade'
  | 'sticky_slime'
  | 'detective_scan'
  | 'pumpkin_seeds';

export interface HelperVisualTheme {
  readonly primaryColor: string;
  readonly secondaryColor: string;
  readonly coreColor: string;
  readonly particleStyle: HelperAttackParticleStyle;
  readonly badgeLabel: string;
  readonly attackSummary: string;
}

export const HELPER_VISUAL_THEMES: Readonly<Record<HelperId, HelperVisualTheme>> = Object.freeze({
  helper_phoenix: {
    primaryColor: '#FF8A1E',
    secondaryColor: '#FFD166',
    coreColor: '#FFF4C2',
    particleStyle: 'flame',
    badgeLabel: 'EFSANEVİ',
    attackSummary: PHOENIX_TAGLINE,
  },
  helper_mushroom: {
    primaryColor: '#EF4444',
    secondaryColor: '#FCA5A5',
    coreColor: '#FEF2F2',
    particleStyle: 'spores',
    badgeLabel: 'Temel',
    attackSummary: CATALOG_HELPER_DEFINITIONS.helper_mushroom.tagline,
  },
  helper_candle: {
    primaryColor: '#F59E0B',
    secondaryColor: '#FDE68A',
    coreColor: '#FFFBEB',
    particleStyle: 'candle_flame',
    badgeLabel: 'Temel',
    attackSummary: CATALOG_HELPER_DEFINITIONS.helper_candle.tagline,
  },
  helper_pirate: {
    primaryColor: '#60A5FA',
    secondaryColor: '#E2E8F0',
    coreColor: '#F8FAFC',
    particleStyle: 'pirate_blade',
    badgeLabel: 'Temel',
    attackSummary: CATALOG_HELPER_DEFINITIONS.helper_pirate.tagline,
  },
  helper_slime: {
    primaryColor: '#22C55E',
    secondaryColor: '#86EFAC',
    coreColor: '#F0FDF4',
    particleStyle: 'sticky_slime',
    badgeLabel: 'Temel',
    attackSummary: CATALOG_HELPER_DEFINITIONS.helper_slime.tagline,
  },
  helper_detective: {
    primaryColor: '#D97706',
    secondaryColor: '#FCD34D',
    coreColor: '#FFFBEB',
    particleStyle: 'detective_scan',
    badgeLabel: 'Temel',
    attackSummary: CATALOG_HELPER_DEFINITIONS.helper_detective.tagline,
  },
  helper_pumpkin: {
    primaryColor: '#F97316',
    secondaryColor: '#FDBA74',
    coreColor: '#FFF7ED',
    particleStyle: 'pumpkin_seeds',
    badgeLabel: 'Temel',
    attackSummary: CATALOG_HELPER_DEFINITIONS.helper_pumpkin.tagline,
  },
  helper_spark: {
    primaryColor: '#38BDF8',
    secondaryColor: '#A855F7',
    coreColor: '#FFFFFF',
    particleStyle: 'spark_chain',
    badgeLabel: 'Gelişmiş',
    attackSummary: CATALOG_HELPER_DEFINITIONS.helper_spark.tagline,
  },
  helper_machinist: {
    primaryColor: '#D97706',
    secondaryColor: '#FBBF24',
    coreColor: '#FEF3C7',
    particleStyle: 'machinist_drone',
    badgeLabel: 'Gelişmiş',
    attackSummary: CATALOG_HELPER_DEFINITIONS.helper_machinist.tagline,
  },
  helper_frost: {
    primaryColor: '#38BDF8',
    secondaryColor: '#BAE6FD',
    coreColor: '#F0F9FF',
    particleStyle: 'frost',
    badgeLabel: 'Gelişmiş',
    attackSummary: CATALOG_HELPER_DEFINITIONS.helper_frost.tagline,
  },
  helper_shadow: {
    primaryColor: '#A855F7',
    secondaryColor: '#D8B4FE',
    coreColor: '#FAF5FF',
    particleStyle: 'shadow',
    badgeLabel: 'Gelişmiş',
    attackSummary: CATALOG_HELPER_DEFINITIONS.helper_shadow.tagline,
  },
  helper_electric: {
    primaryColor: '#FACC15',
    secondaryColor: '#38BDF8',
    coreColor: '#FEFCE8',
    particleStyle: 'electric_field',
    badgeLabel: 'Gelişmiş',
    attackSummary: CATALOG_HELPER_DEFINITIONS.helper_electric.tagline,
  },
  helper_dragon: {
    primaryColor: '#10B981',
    secondaryColor: '#FDE047',
    coreColor: '#ECFDF5',
    particleStyle: 'dragon',
    badgeLabel: 'Efsanevi',
    attackSummary: CATALOG_HELPER_DEFINITIONS.helper_dragon.tagline,
  },
  helper_basic: {
    primaryColor: '#9ED8BE',
    secondaryColor: '#69B596',
    coreColor: '#ECFFF6',
    particleStyle: 'mist',
    badgeLabel: 'Başlangıç',
    attackSummary: 'Dokunuş destekli bataklık yakalayıcı',
  },
  helper_explorer: {
    primaryColor: '#7DD3FC',
    secondaryColor: '#38BDF8',
    coreColor: '#F0F9FF',
    particleStyle: 'spark',
    badgeLabel: 'Keşif',
    attackSummary: 'Pusula kıvılcımlı hızlı destek',
  },
  helper_mage: {
    primaryColor: '#C084FC',
    secondaryColor: '#A855F7',
    coreColor: '#FAF5FF',
    particleStyle: 'arcane',
    badgeLabel: 'Büyü',
    attackSummary: 'Mistik büyü ışınıyla destek atışı',
  },
  helper_royal: {
    primaryColor: '#FACC15',
    secondaryColor: '#EAB308',
    coreColor: '#FEFCE8',
    particleStyle: 'crown',
    badgeLabel: 'Kraliyet',
    attackSummary: 'Altın taç enerjili güçlü destek',
  },
  helper_nature: {
    primaryColor: '#4ADE80',
    secondaryColor: '#22C55E',
    coreColor: '#F0FDF4',
    particleStyle: 'leaf',
    badgeLabel: 'Doğa',
    attackSummary: 'Bataklık yaprak dalgalı seri destek',
  },
  helper_cosmic: {
    primaryColor: '#818CF8',
    secondaryColor: '#F472B6',
    coreColor: '#EEF2FF',
    particleStyle: 'star',
    badgeLabel: 'Kozmik',
    attackSummary: 'Yıldız patlamalı üst düzey destek',
  },
});

/**
 * Difficulty support percentages controlling how frequently legacy tap-assisted helpers trigger:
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

export interface HelperAttackBeamFx {
  readonly id: number;
  readonly helperId: HelperId;
  readonly fromX: number;
  readonly fromY: number;
  readonly toX: number;
  readonly toY: number;
  /** Optional area-of-effect radius (e.g. Elektrik energy field or Buzul ice storm) */
  readonly fieldRadiusPx?: number;
  /** Optional variant tag (e.g. 'primary' | 'chain' | 'drone' | 'field' | 'claw' | 'breath') */
  readonly variant?: 'primary' | 'chain' | 'drone' | 'field' | 'claw' | 'breath';
  age: number;
  readonly duration: number;
}

export interface HelperCompanionConfig {
  readonly helperId: string | null;
  readonly level: number;
  /** Persistent player ON/OFF switch (defaults to true when omitted) */
  readonly enabled?: boolean;
  /** When true for Phoenix, daily 2-hour usage quota is exhausted until next Turkey midnight (00:00 TRT) */
  readonly phoenixQuotaExhausted?: boolean;
  /** Remaining daily Phoenix quota in seconds (0..7200) for compact HUD display */
  readonly phoenixQuotaRemainingSec?: number;
}

export interface HelperCompanionState {
  /** Currently equipped helper ID, or null when no helper is active */
  helperId: HelperId | null;
  /** Clamped upgrade level (1..5 when active, 0 when none) */
  level: number;
  /** Persistent player ON/OFF control: when false, ALL helper attacks stop completely */
  enabled: boolean;
  /** True strictly when Phoenix's daily 2-hour usage quota has reached 0 (ownership continues) */
  phoenixQuotaExhausted: boolean;
  /** Remaining daily Phoenix quota in seconds (0..7200) */
  phoenixQuotaRemainingSec: number;
  /** Attack mode for the active helper ('timed_real_attack' for Phoenix & 12 catalog helpers, 'tap_assisted' for legacy shop helpers) */
  attackMode: HelperAttackMode | null;
  /** Elapsed active gameplay seconds toward the next timed attack */
  autoAttackTimerSec: number;
  /** Required interval in seconds for timed helpers (3.0s for Phoenix, 5.5s-12s for catalog helpers, 0 for legacy tap-assisted) */
  autoAttackIntervalSec: number;
  /** Valid player gameplay taps accumulated toward the next automatic catch (legacy helpers & Makinist tap-support) */
  validTapCount: number;
  /** Effective valid taps required to trigger 1 automatic catch on active difficulty */
  effectiveTapInterval: number;
  /** Total helper automatic catches/hits triggered inside the current level/run */
  autoCatchCount: number;
  /** Monotonic tick incremented on each automatic attack/catch for HUD feedback */
  lastAutoCatchTick: number;
  /** Short decaying visual feedback timer (seconds) in the companion HUD widget */
  lastAutoCatchFlashTimer: number;
  /** Active canvas attack projectile/beam animations launched by the active helper */
  activeAttackFx: HelperAttackBeamFx[];
  /** Sequence counter for unique beam FX IDs */
  attackFxSeq: number;
}

export interface HelperCompanionHudInfo {
  readonly helperId: HelperId;
  readonly name: string;
  readonly shortName: string;
  readonly spritePath: string;
  readonly tagline: string;
  readonly effectKind: CatalogHelperEffectKind | 'phoenix_flame' | 'legacy_tap_assist';
  readonly level: number;
  readonly enabled: boolean;
  readonly phoenixQuotaExhausted: boolean;
  readonly phoenixQuotaRemainingSec: number;
  readonly isLegendary: boolean;
  readonly isContinuousAttack: boolean;
  readonly attackMode: HelperAttackMode;
  readonly autoAttackTimerSec: number;
  readonly autoAttackIntervalSec: number;
  readonly validTapCount: number;
  readonly effectiveTapInterval: number;
  readonly baseTapInterval: number;
  readonly supportPercent: number;
  readonly autoCatchCount: number;
  readonly lastAutoCatchTick: number;
  readonly flashActive: boolean;
}

export function isContinuousAttackHelper(value: string | null | undefined): boolean {
  return value === DRAGON_HELPER_ID;
}

export function isPhoenixHelperId(
  value: string | null | undefined
): value is typeof PHOENIX_HELPER_ID {
  return value === PHOENIX_HELPER_ID;
}

export function isShopHelperId(value: string | null | undefined): value is ShopHelperId {
  if (!value) return false;
  return (SHOP_HELPER_IDS as readonly string[]).includes(value);
}

export function isHelperId(value: string | null | undefined): value is HelperId {
  if (!value) return false;
  return (HELPER_IDS as readonly string[]).includes(value);
}

export function isTimedHelperId(value: string | null | undefined): boolean {
  if (!value) return false;
  return value === PHOENIX_HELPER_ID || isCatalogHelperId(value);
}

export function getHelperCatalogSpec(helperId: HelperId | null): CatalogHelperDefinition | null {
  if (!helperId || !isCatalogHelperId(helperId)) return null;
  return CATALOG_HELPER_DEFINITIONS[helperId];
}

export function getHelperAttackMode(helperId: HelperId | null): HelperAttackMode | null {
  if (!helperId) return null;
  if (helperId === PHOENIX_HELPER_ID || isCatalogHelperId(helperId)) {
    return 'timed_real_attack';
  }
  return 'tap_assisted';
}

export function getHelperAttackParticleStyle(
  helperId: HelperId
): HelperAttackParticleStyle {
  return HELPER_VISUAL_THEMES[helperId].particleStyle;
}

export function getHelperSpritePath(helperId: HelperId, level = 1): string {
  if (helperId === DRAGON_HELPER_ID) {
    return getDragonEvolutionStage(level).spritePath;
  }
  if (isCatalogHelperId(helperId)) {
    return getCatalogHelperStage(helperId, level).spritePath;
  }
  return HELPER_SPRITE_PATHS[helperId];
}

export function getHelperAutoAttackIntervalSec(helperId: HelperId | null, level = 1): number {
  if (!helperId) return 0;
  if (helperId === PHOENIX_HELPER_ID) return PHOENIX_AUTO_ATTACK_INTERVAL_SEC;
  if (helperId === DRAGON_HELPER_ID) {
    return getDragonEvolutionStage(level).attackIntervalSec;
  }
  if (isCatalogHelperId(helperId)) {
    return getCatalogHelperStage(helperId, level).attackIntervalSec;
  }
  return 0;
}

export function clampHelperLevel(level: number): number {
  if (!Number.isFinite(level)) return HELPER_MIN_LEVEL;
  return Math.max(HELPER_MIN_LEVEL, Math.min(HELPER_COMPANION_MAX_LEVEL, Math.floor(level)));
}

/**
 * Returns the helper's upgraded base tap interval (before difficulty scaling).
 * Timed helpers return 0 (except Makinist which uses its dedicated tapSupportInterval).
 */
export function getHelperUpgradedBaseInterval(helperId: HelperId, level: number): number {
  if (isTimedHelperId(helperId)) return 0;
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
 * for a given tap-assisted helper, upgrade level (1..5), and difficulty.
 * Returns Makinist's tapSupportInterval for `helper_machinist`, or 0 for other timed helpers.
 */
export function getHelperEffectiveTapInterval(
  helperId: HelperId,
  level: number,
  difficulty: DifficultyId
): number {
  if (helperId === 'helper_machinist') {
    return getCatalogHelperStage('helper_machinist', level).tapSupportInterval ?? 8;
  }
  if (isTimedHelperId(helperId)) return 0;
  const upgradedBase = getHelperUpgradedBaseInterval(helperId, level);
  const supportRate = getHelperDifficultySupportRate(difficulty);
  return Math.max(1, Math.round(upgradedBase / supportRate));
}

/**
 * Permanent Silhouette Reveal / Level-Unlock Synchronizer:
 * Once a player reaches `def.unlockLevel`, that catalog helper is permanently added
 * to `unlockedCatalogHelperIds` and NEVER re-locks on reload or difficulty changes.
 */
export function syncPermanentCatalogHelperUnlocks(
  existingUnlockedIds: readonly string[],
  playerMaxLevel: number,
  ownedItemIds: readonly string[] = []
): readonly CatalogHelperId[] {
  const safeMaxLevel = Math.max(1, Math.floor(playerMaxLevel));
  const unlocked = new Set<CatalogHelperId>();

  for (const id of existingUnlockedIds) {
    if (isCatalogHelperId(id)) unlocked.add(id);
  }
  for (const id of ownedItemIds) {
    if (isCatalogHelperId(id)) unlocked.add(id);
  }
  for (const id of CATALOG_HELPER_IDS) {
    if (safeMaxLevel >= CATALOG_HELPER_DEFINITIONS[id].unlockLevel) {
      unlocked.add(id);
    }
  }

  return CATALOG_HELPER_IDS.filter((id) => unlocked.has(id));
}

export function createHelperCompanionState(
  helperId: string | null = null,
  level = 1,
  difficulty: DifficultyId = 'normal',
  enabled = true
): HelperCompanionState {
  if (!isHelperId(helperId)) {
    return {
      helperId: null,
      level: 0,
      enabled: Boolean(enabled),
      phoenixQuotaExhausted: false,
      phoenixQuotaRemainingSec: 7200,
      attackMode: null,
      autoAttackTimerSec: 0,
      autoAttackIntervalSec: 0,
      validTapCount: 0,
      effectiveTapInterval: 0,
      autoCatchCount: 0,
      lastAutoCatchTick: 0,
      lastAutoCatchFlashTimer: 0,
      activeAttackFx: [],
      attackFxSeq: 0,
    };
  }
  const safeLevel = helperId === PHOENIX_HELPER_ID ? 1 : clampHelperLevel(level);
  const attackMode = getHelperAttackMode(helperId);
  return {
    helperId,
    level: safeLevel,
    enabled: Boolean(enabled),
    phoenixQuotaExhausted: false,
    phoenixQuotaRemainingSec: 7200,
    attackMode,
    autoAttackTimerSec: 0,
    autoAttackIntervalSec: getHelperAutoAttackIntervalSec(helperId, safeLevel),
    validTapCount: 0,
    effectiveTapInterval: getHelperEffectiveTapInterval(helperId, safeLevel, difficulty),
    autoCatchCount: 0,
    lastAutoCatchTick: 0,
    lastAutoCatchFlashTimer: 0,
    activeAttackFx: [],
    attackFxSeq: 0,
  };
}

/**
 * Syncs equipped helper, upgrade level, ON/OFF toggle, and Phoenix daily quota state cleanly.
 * Enforces the single-active-helper invariant: switching helpers or disabling immediately
 * clears all previous helper timers and tap counters so the prior helper stops instantaneously.
 */
export function syncHelperCompanionConfig(
  companion: HelperCompanionState,
  helperId: string | null,
  level: number,
  difficulty: DifficultyId,
  enabled?: boolean,
  quotaStatus?: {
    readonly phoenixQuotaExhausted?: boolean;
    readonly phoenixQuotaRemainingSec?: number;
  }
): boolean {
  const nextId = isHelperId(helperId) ? helperId : null;
  const nextLevel = nextId
    ? nextId === PHOENIX_HELPER_ID
      ? 1
      : clampHelperLevel(level)
    : 0;
  const nextEnabled = typeof enabled === 'boolean' ? enabled : companion.enabled;
  const nextQuotaExhausted =
    typeof quotaStatus?.phoenixQuotaExhausted === 'boolean'
      ? quotaStatus.phoenixQuotaExhausted
      : companion.phoenixQuotaExhausted;
  const nextQuotaRemaining =
    typeof quotaStatus?.phoenixQuotaRemainingSec === 'number' &&
    Number.isFinite(quotaStatus.phoenixQuotaRemainingSec)
      ? Math.max(0, Math.min(7200, Math.floor(quotaStatus.phoenixQuotaRemainingSec)))
      : companion.phoenixQuotaRemainingSec;
  const nextMode = getHelperAttackMode(nextId);
  const nextInterval = nextId ? getHelperEffectiveTapInterval(nextId, nextLevel, difficulty) : 0;
  const nextAutoIntervalSec = getHelperAutoAttackIntervalSec(nextId, nextLevel);

  const changed =
    companion.helperId !== nextId ||
    companion.level !== nextLevel ||
    companion.enabled !== nextEnabled ||
    companion.phoenixQuotaExhausted !== nextQuotaExhausted ||
    companion.phoenixQuotaRemainingSec !== nextQuotaRemaining ||
    companion.attackMode !== nextMode ||
    companion.effectiveTapInterval !== nextInterval ||
    companion.autoAttackIntervalSec !== nextAutoIntervalSec;

  if (!changed) return false;

  const helperSwappedOrUpgraded =
    companion.helperId !== nextId || companion.level !== nextLevel;
  const toggledOff = companion.enabled && !nextEnabled;
  const quotaBecameExhausted = !companion.phoenixQuotaExhausted && nextQuotaExhausted;

  companion.helperId = nextId;
  companion.level = nextLevel;
  companion.enabled = nextEnabled;
  companion.phoenixQuotaExhausted = nextQuotaExhausted;
  companion.phoenixQuotaRemainingSec = nextQuotaRemaining;
  companion.attackMode = nextMode;
  companion.effectiveTapInterval = nextInterval;
  companion.autoAttackIntervalSec = nextAutoIntervalSec;

  if (helperSwappedOrUpgraded || !nextId) {
    companion.validTapCount = 0;
    companion.autoAttackTimerSec = 0;
    companion.lastAutoCatchFlashTimer = 0;
    companion.activeAttackFx = [];
  } else if (toggledOff || (nextId === PHOENIX_HELPER_ID && quotaBecameExhausted)) {
    companion.autoAttackTimerSec = 0;
    companion.lastAutoCatchFlashTimer = 0;
  } else if (nextInterval > 0 && companion.validTapCount > nextInterval) {
    companion.validTapCount = nextInterval;
  }
  return true;
}

/**
 * Resets per-level tap & timer progress cleanly on level start, restart, level advance,
 * or return to title while preserving the equipped helper & persistent ON/OFF toggle.
 */
export function resetHelperCompanionForLevel(
  companion: HelperCompanionState,
  difficulty: DifficultyId
): void {
  companion.validTapCount = 0;
  companion.autoAttackTimerSec = 0;
  companion.autoCatchCount = 0;
  companion.lastAutoCatchFlashTimer = 0;
  companion.activeAttackFx = [];
  companion.attackMode = getHelperAttackMode(companion.helperId);
  companion.autoAttackIntervalSec = getHelperAutoAttackIntervalSec(
    companion.helperId,
    companion.level
  );
  companion.effectiveTapInterval = companion.helperId
    ? getHelperEffectiveTapInterval(companion.helperId, companion.level, difficulty)
    : 0;
}

/**
 * Advances active timed helper cooldown (Phoenix: 3.0s, Basic catalog: 12s, Advanced catalog: 5.5s-6s).
 * Returns true strictly when helper is active, enabled, within daily quota (for Phoenix), and ready to strike.
 * Clamps accumulator at interval so pausing or waiting without a valid target
 * never bursts multiple attacks at once.
 */
export function stepTimedHelperCooldown(
  companion: HelperCompanionState,
  dt: number
): boolean {
  if (
    !companion.helperId ||
    !companion.enabled ||
    companion.attackMode !== 'timed_real_attack' ||
    companion.autoAttackIntervalSec <= 0
  ) {
    return false;
  }
  if (companion.helperId === PHOENIX_HELPER_ID && companion.phoenixQuotaExhausted) {
    return false;
  }
  const safeDt = Math.max(0, Math.min(0.25, dt));
  companion.autoAttackTimerSec = Math.min(
    companion.autoAttackIntervalSec,
    companion.autoAttackTimerSec + safeDt
  );
  return companion.autoAttackTimerSec >= companion.autoAttackIntervalSec;
}

/**
 * Consumes a fired timed auto-attack and resets its cooldown cycle cleanly.
 */
export function consumeTimedHelperAttack(companion: HelperCompanionState): void {
  companion.autoAttackTimerSec = 0;
  companion.autoCatchCount += 1;
  companion.lastAutoCatchTick += 1;
  companion.lastAutoCatchFlashTimer = 0.75;
}

/**
 * Records a short canvas attack beam animation from the bottom-left helper dock (or chain node) to the target ghost.
 */
export function pushHelperAttackBeamFx(
  companion: HelperCompanionState,
  helperId: HelperId,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  extra?: {
    readonly fieldRadiusPx?: number;
    readonly variant?: HelperAttackBeamFx['variant'];
  }
): void {
  companion.attackFxSeq += 1;
  companion.activeAttackFx.push({
    id: companion.attackFxSeq,
    helperId,
    fromX,
    fromY,
    toX,
    toY,
    fieldRadiusPx: extra?.fieldRadiusPx,
    variant: extra?.variant,
    age: 0,
    duration:
      helperId === 'helper_dragon'
        ? 0.62
        : helperId === PHOENIX_HELPER_ID
          ? 0.48
          : helperId === 'helper_electric' || helperId === 'helper_frost'
            ? 0.44
            : helperId === 'helper_spark' || helperId === 'helper_shadow'
              ? 0.38
              : 0.36,
  });
  if (companion.activeAttackFx.length > 14) {
    companion.activeAttackFx.splice(0, companion.activeAttackFx.length - 14);
  }
}

/**
 * Steps and expires active helper attack beam animations.
 */
export function stepHelperAttackFx(companion: HelperCompanionState, dt: number): void {
  if (companion.activeAttackFx.length === 0) return;
  const remaining: HelperAttackBeamFx[] = [];
  for (let i = 0; i < companion.activeAttackFx.length; i++) {
    const fx = companion.activeAttackFx[i];
    fx.age += dt;
    if (fx.age < fx.duration) {
      remaining.push(fx);
    }
  }
  companion.activeAttackFx = remaining;
}

/**
 * Advances Makinist Hayalet's bonus tap-support counter (fires 1 bonus auto-attack every 8 player taps).
 */
export function advanceMachinistTapSupport(
  companion: HelperCompanionState
): { active: boolean; readyToSupport: boolean; validTapCount: number; threshold: number } {
  if (companion.helperId !== 'helper_machinist' || !companion.enabled) {
    return { active: false, readyToSupport: false, validTapCount: 0, threshold: 0 };
  }
  const threshold =
    getCatalogHelperStage('helper_machinist', companion.level).tapSupportInterval ?? 8;
  companion.effectiveTapInterval = threshold;
  companion.validTapCount = Math.min(threshold, companion.validTapCount + 1);
  return {
    active: true,
    readyToSupport: companion.validTapCount >= threshold,
    validTapCount: companion.validTapCount,
    threshold,
  };
}

export function consumeMachinistTapSupport(companion: HelperCompanionState): void {
  companion.validTapCount = 0;
  companion.autoCatchCount += 1;
  companion.lastAutoCatchTick += 1;
  companion.lastAutoCatchFlashTimer = 0.7;
}

/**
 * Advances the valid player tap counter by 1 for legacy tap-assisted shop helpers and reports
 * whether the threshold for an automatic helper catch has been reached.
 */
export function advanceHelperValidTapCounter(
  companion: HelperCompanionState,
  difficulty: DifficultyId
): { active: boolean; readyToCatch: boolean; validTapCount: number; effectiveTapInterval: number } {
  if (
    !companion.helperId ||
    !companion.enabled ||
    companion.attackMode !== 'tap_assisted'
  ) {
    return { active: false, readyToCatch: false, validTapCount: 0, effectiveTapInterval: 0 };
  }
  const interval = getHelperEffectiveTapInterval(
    companion.helperId,
    companion.level,
    difficulty
  );
  companion.effectiveTapInterval = interval;
  companion.validTapCount = Math.min(interval, companion.validTapCount + 1);
  return {
    active: true,
    readyToCatch: companion.validTapCount >= interval,
    validTapCount: companion.validTapCount,
    effectiveTapInterval: interval,
  };
}

/**
 * Consumes the accumulated valid taps when a legacy tap-assisted helper successfully executes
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
  const isLegendary =
    companion.helperId === PHOENIX_HELPER_ID || companion.helperId === 'helper_dragon';
  const attackMode = getHelperAttackMode(companion.helperId) ?? 'tap_assisted';
  const effectiveInterval = getHelperEffectiveTapInterval(
    companion.helperId,
    companion.level,
    difficulty
  );
  const catalogSpec = getHelperCatalogSpec(companion.helperId);
  const effectKind: HelperCompanionHudInfo['effectKind'] =
    companion.helperId === PHOENIX_HELPER_ID
      ? 'phoenix_flame'
      : catalogSpec
        ? catalogSpec.effectKind
        : 'legacy_tap_assist';

  const dragonStage =
    companion.helperId === DRAGON_HELPER_ID ? getDragonEvolutionStage(companion.level) : null;
  const catalogStage =
    !dragonStage && isCatalogHelperId(companion.helperId)
      ? getCatalogHelperStage(companion.helperId, companion.level)
      : null;

  return {
    helperId: companion.helperId,
    name: dragonStage
      ? dragonStage.name
      : catalogStage
        ? catalogStage.name
        : HELPER_DISPLAY_NAMES[companion.helperId],
    shortName: HELPER_SHORT_NAMES[companion.helperId],
    spritePath: getHelperSpritePath(companion.helperId, companion.level),
    tagline: dragonStage
      ? dragonStage.tagline
      : catalogStage
        ? catalogStage.tagline
        : HELPER_VISUAL_THEMES[companion.helperId].attackSummary,
    effectKind,
    level: companion.level,
    enabled: companion.enabled,
    phoenixQuotaExhausted: companion.phoenixQuotaExhausted,
    phoenixQuotaRemainingSec: companion.phoenixQuotaRemainingSec,
    isLegendary,
    isContinuousAttack: isContinuousAttackHelper(companion.helperId),
    attackMode,
    autoAttackTimerSec: Number(companion.autoAttackTimerSec.toFixed(2)),
    autoAttackIntervalSec: companion.autoAttackIntervalSec,
    validTapCount:
      attackMode === 'tap_assisted' || companion.helperId === 'helper_machinist'
        ? Math.min(companion.validTapCount, effectiveInterval)
        : 0,
    effectiveTapInterval: effectiveInterval,
    baseTapInterval: getHelperUpgradedBaseInterval(companion.helperId, companion.level),
    supportPercent: getHelperDifficultySupportPercent(difficulty),
    autoCatchCount: companion.autoCatchCount,
    lastAutoCatchTick: companion.lastAutoCatchTick,
    flashActive: companion.lastAutoCatchFlashTimer > 0,
  };
}

export interface HelperLiveCounterDisplay {
  readonly visible: boolean;
  readonly kind: 'seconds' | 'taps' | 'none';
  readonly value: number;
  readonly text: string;
}

/**
 * Computes the canvas-space attack origin matching the bottom-right HUD helper ghost logo.
 * Keeps every helper projectile, beam, flame, lightning, and drone launching cleanly from the
 * helper's actual bottom-right visual position across desktop and mobile viewports.
 */
export function computeHelperDockOrigin(
  canvasWidth: number,
  canvasHeight: number
): { readonly x: number; readonly y: number } {
  const safeW = Math.max(120, Number.isFinite(canvasWidth) ? canvasWidth : 390);
  const safeH = Math.max(120, Number.isFinite(canvasHeight) ? canvasHeight : 844);
  const rightInset = Math.max(36, Math.min(54, safeW * 0.13));
  return {
    x: Math.max(40, safeW - rightInset),
    y: Math.max(84, safeH - 56),
  };
}

export interface HelperPanelEntry {
  readonly helperId: HelperId;
  readonly level: number;
  readonly attackMode: HelperAttackMode;
  readonly powerScore: number;
}

export interface GroupedHelperPanelLists {
  readonly tapHelpers: readonly HelperPanelEntry[];
  readonly timedHelpers: readonly HelperPanelEntry[];
}

/**
 * Computes a deterministic power score for sorting owned helper ghosts from strongest to weakest
 * within their group (Dokunuş Yardımcıları vs Süre Yardımcıları).
 * Does NOT modify any gameplay stats, intervals, damage, or costs.
 */
export function computeHelperPowerScore(helperId: HelperId, level = 1): number {
  const safeLevel = clampHelperLevel(level);
  const mode = getHelperAttackMode(helperId);

  if (mode === 'tap_assisted') {
    // Lower tap interval = attacks much more frequently = stronger (Cosmic -> Nature -> Royal -> Mage -> Explorer -> Basic)
    const baseInterval = Math.max(1, HELPER_BASE_TAP_INTERVALS[helperId] || 15);
    const effectiveInterval = getHelperEffectiveTapInterval(helperId, safeLevel, 'normal');
    const freqScore = 1000 / Math.max(1, effectiveInterval);
    const baseTierScore = 100 / baseInterval;
    return Math.round((freqScore * 10 + baseTierScore * 20 + safeLevel * 5) * 100) / 100;
  }

  // Timed helpers: Dragon (continuous legendary) > Phoenix (3s legendary) > Advanced 5 (crystal) > Basic 6 (gold)
  if (helperId === DRAGON_HELPER_ID) {
    const evo = getDragonEvolutionStage(safeLevel);
    return 10000 + evo.level * 250 + evo.maxTargets * 40 + evo.primaryHits * 30;
  }
  if (helperId === PHOENIX_HELPER_ID) {
    return 8000 + safeLevel * 120;
  }
  if (isCatalogHelperId(helperId)) {
    const def = CATALOG_HELPER_DEFINITIONS[helperId];
    const stage = getCatalogHelperStage(helperId, safeLevel);
    const tierBase = def.tier === 'advanced' ? 4000 : 1000;
    const intervalSec = Math.max(0.5, stage.attackIntervalSec || def.attackIntervalSec || 12);
    const maxTargets = Math.max(1, stage.maxTargets || def.maxTargets || 1);
    const hits = Math.max(1, stage.primaryHits || def.hitsPerTarget || 1);
    const dpsProxy = (maxTargets * hits * 100) / intervalSec;
    return Math.round((tierBase + def.sortOrder * 65 + safeLevel * 45 + dpsProxy) * 100) / 100;
  }
  return safeLevel * 10;
}

/**
 * Splits ONLY owned helper ghosts into 2 cleanly separated groups for the HUD switcher panel:
 * 1. `tapHelpers` ("DOKUNUŞ YARDIMCILARI") — sorted descending by power (strongest first)
 * 2. `timedHelpers` ("SÜRE YARDIMCILARI") — sorted descending by power (strongest first)
 */
export function groupAndSortOwnedHelpersForPanel(
  ownedHelperIds: readonly HelperId[],
  helperLevels?: Readonly<Record<string, number>> | null,
  dragonEvolutionLevel = 1
): GroupedHelperPanelLists {
  const uniqueOwned = Array.from(new Set(ownedHelperIds.filter((id): id is HelperId => isHelperId(id))));
  const tapHelpers: HelperPanelEntry[] = [];
  const timedHelpers: HelperPanelEntry[] = [];

  for (const helperId of uniqueOwned) {
    const rawLevel =
      helperLevels?.[helperId] ?? (helperId === DRAGON_HELPER_ID ? dragonEvolutionLevel : 1);
    const level = clampHelperLevel(rawLevel);
    const attackMode: HelperAttackMode = getHelperAttackMode(helperId) ?? 'timed_real_attack';
    const entry: HelperPanelEntry = {
      helperId,
      level,
      attackMode,
      powerScore: computeHelperPowerScore(helperId, level),
    };
    if (attackMode === 'tap_assisted') {
      tapHelpers.push(entry);
    } else {
      timedHelpers.push(entry);
    }
  }

  const compareDesc = (a: HelperPanelEntry, b: HelperPanelEntry): number => {
    if (b.powerScore !== a.powerScore) return b.powerScore - a.powerScore;
    if (b.level !== a.level) return b.level - a.level;
    return HELPER_DISPLAY_NAMES[a.helperId].localeCompare(HELPER_DISPLAY_NAMES[b.helperId], 'tr');
  };

  tapHelpers.sort(compareDesc);
  timedHelpers.sort(compareDesc);

  return { tapHelpers, timedHelpers };
}

/**
 * Formats the live remaining countdown anchored directly above the HUD helper ghost icon:
 * - Timed helpers -> remaining seconds until next attack (e.g. "8 sn")
 * - Tap-assisted helpers -> ONLY the remaining valid tap digit (e.g. "3", "2", "1");
 *   NEVER shows text/icons, NEVER shows "0", and stays hidden for 1-tap helpers (`interval <= 1`).
 * - Continuous helpers (e.g. Dragon) or exhausted/inactive state -> hidden
 */
export function formatHelperLiveCounter(
  info:
    | Pick<
        HelperCompanionHudInfo,
        | 'helperId'
        | 'enabled'
        | 'isContinuousAttack'
        | 'attackMode'
        | 'autoAttackTimerSec'
        | 'autoAttackIntervalSec'
        | 'validTapCount'
        | 'effectiveTapInterval'
        | 'phoenixQuotaExhausted'
      >
    | null
    | undefined
): HelperLiveCounterDisplay {
  if (!info || !info.enabled) {
    return { visible: false, kind: 'none', value: 0, text: '' };
  }
  if (info.isContinuousAttack) {
    return { visible: false, kind: 'none', value: 0, text: '' };
  }
  if (info.helperId === PHOENIX_HELPER_ID && info.phoenixQuotaExhausted) {
    return { visible: false, kind: 'none', value: 0, text: '' };
  }
  if (info.attackMode === 'timed_real_attack' && info.autoAttackIntervalSec > 0) {
    const remainingSec = Math.max(
      0,
      Math.ceil(info.autoAttackIntervalSec - info.autoAttackTimerSec)
    );
    if (remainingSec <= 0) {
      return { visible: false, kind: 'none', value: 0, text: '' };
    }
    return {
      visible: true,
      kind: 'seconds',
      value: remainingSec,
      text: `${remainingSec} sn`,
    };
  }
  if (info.attackMode === 'tap_assisted' && info.effectiveTapInterval > 1) {
    const remainingTaps = Math.max(0, info.effectiveTapInterval - info.validTapCount);
    if (remainingTaps <= 0) {
      return { visible: false, kind: 'none', value: 0, text: '' };
    }
    return {
      visible: true,
      kind: 'taps',
      value: remainingTaps,
      text: String(remainingTaps),
    };
  }
  return { visible: false, kind: 'none', value: 0, text: '' };
}
