import {
  type ActiveDifficultyId,
  type DifficultyId,
  normalizeActiveDifficultyId,
} from './difficulty';

/** Static ghost-free swamp forest + Swamp Mage + SWAMP GHOST logo backdrop */
export const TITLE_HERO_STATIC_CLEAN_SRC = '/assets/home_hero_static_clean.jpg';
/** 1:1 aligned transparent Swamp Mage + crystal staff foreground cutout (always rendered ABOVE ghosts) */
export const TITLE_HERO_FOREGROUND_CUTOUT_SRC = '/assets/home_hero_foreground_cutout.webp';
/** Legacy reference exports kept for compatibility */
export const TITLE_HERO_EASY_SRC = TITLE_HERO_STATIC_CLEAN_SRC;
export const TITLE_HERO_NORMAL_SRC = TITLE_HERO_STATIC_CLEAN_SRC;
export const TITLE_HERO_MASTER_SRC = TITLE_HERO_STATIC_CLEAN_SRC;

export type DecorativeGhostEnterEdge = 'left' | 'right' | 'top' | 'bottom';
export type DecorativeGhostExitEdge = 'left' | 'right' | 'top' | 'bottom';
export type DecorativeGhostAuraTone = 'none' | 'cyan' | 'violet' | 'amber' | 'emerald';
export type DecorativeGhostGroup = 'core' | 'easy_only' | 'normal_only' | 'master_only';
export type DecorativeGhostDepthTier = 'far' | 'mid' | 'near';

export interface DecorativeGhostPlacement {
  readonly xPct: number;
  readonly yPct: number;
  readonly flipX?: boolean;
  readonly widthPct?: number;
  readonly heightPct?: number;
  readonly depthTier?: DecorativeGhostDepthTier;
}

export type DecorativeGhostId =
  // 5 Core ghosts (always present across Kolay, Normal, and Usta — dynamically repositioned per mode!)
  | 'core_normal'
  | 'core_small'
  | 'core_fast'
  | 'core_tall'
  | 'core_fat'
  // 5 Easy-only ghosts (Kolay = 5 Core + 5 Easy = 10)
  | 'easy_scholar'
  | 'easy_scary'
  | 'easy_fiery'
  | 'easy_prankster'
  | 'easy_rich'
  // 10 Normal-only ghosts (Normal = 5 Core + 10 Normal = 15)
  | 'normal_cloud'
  | 'normal_mushroom'
  | 'normal_gift'
  | 'normal_detective'
  | 'normal_alien'
  | 'normal_rainbow'
  | 'normal_athlete'
  | 'normal_sleepy'
  | 'normal_musician'
  | 'normal_nature'
  // 8 Master-only primary ghosts
  | 'master_pirate'
  | 'master_robot'
  | 'master_wizard'
  | 'master_ninja'
  | 'master_thief'
  | 'master_knight'
  | 'master_mummy'
  | 'master_scientist'
  // 7 Master-only second instances (Usta = 5 Core + 8 Master + 7 Duplicates = 20 total!)
  | 'master_dup_normal'
  | 'master_dup_small'
  | 'master_dup_fast'
  | 'master_dup_pirate'
  | 'master_dup_robot'
  | 'master_dup_wizard'
  | 'master_dup_ninja';

export interface DecorativeGhostSpriteSpec {
  readonly id: DecorativeGhostId;
  /** Canonical character kind key for exact per-character count verification */
  readonly characterKind: string;
  readonly label: string;
  readonly spriteSrc: string;
  /** Semantic roster group for central difficulty control */
  readonly group: DecorativeGhostGroup;
  /** Visual depth layer behind the Swamp Mage hero (far = smaller & softer, near = larger & crisp) */
  readonly depthTier: DecorativeGhostDepthTier;
  /** Exact difficulty modes where this decorative ghost is active on the Title Screen */
  readonly activeDifficulties: readonly ActiveDifficultyId[];
  /** Default center X percentage strictly inside safe unclipped bounds */
  readonly xPct: number;
  /** Default center Y percentage strictly inside safe unclipped bounds */
  readonly yPct: number;
  /**
   * Optional per-difficulty dynamic coordinates & scale so staying Core ghosts smoothly glide
   * to brand-new spots and reshape the entire composition on every difficulty change.
   */
  readonly positionsByDifficulty?: Partial<Record<ActiveDifficultyId, DecorativeGhostPlacement>>;
  /** Width percentage of the hero stage */
  readonly widthPct: number;
  /** Height percentage of the hero stage */
  readonly heightPct: number;
  /** Edge this ghost glides IN from when entering the scene */
  readonly enterFrom: DecorativeGhostEnterEdge;
  /** Edge this ghost glides OUT toward when leaving the scene */
  readonly exitTo: DecorativeGhostExitEdge;
  /** Individual staggered entrance delay in milliseconds */
  readonly enterDelayMs: number;
  /** Individual staggered exit delay in milliseconds */
  readonly exitDelayMs: number;
  /** Individual entrance glide duration in milliseconds */
  readonly enterDurationMs: number;
  /** Individual exit glide duration in milliseconds */
  readonly exitDurationMs: number;
  /** Individual reposition glide duration & stagger when staying Core ghosts relocate */
  readonly repositionDurationMs?: number;
  readonly repositionDelayMs?: number;
  /** Individual continuous gentle float duration in seconds */
  readonly floatDurationSec: number;
  /** Negative phase offset so ghosts never move in robotic unison */
  readonly floatPhaseDelaySec: number;
  /** Gentle vertical bobbing amplitude in px */
  readonly floatAmplitudePx: number;
  /** Gentle sway rotation in degrees */
  readonly swayDeg: number;
  /** Subtle glow aura tone (amplified with violet/cool energy in Master mode) */
  readonly auraTone: DecorativeGhostAuraTone;
  /** Default horizontal flip so ghosts face naturally across the scene */
  readonly flipX?: boolean;
  /** Stacking layer order strictly behind the Hero Foreground Cutout */
  readonly zIndex: number;
}

export const CORE_DECORATIVE_GHOST_IDS: readonly DecorativeGhostId[] = [
  'core_normal',
  'core_small',
  'core_fast',
  'core_tall',
  'core_fat',
] as const;

export const EASY_ONLY_DECORATIVE_GHOST_IDS: readonly DecorativeGhostId[] = [
  'easy_scholar',
  'easy_scary',
  'easy_fiery',
  'easy_prankster',
  'easy_rich',
] as const;

export const NORMAL_ONLY_DECORATIVE_GHOST_IDS: readonly DecorativeGhostId[] = [
  'normal_cloud',
  'normal_mushroom',
  'normal_gift',
  'normal_detective',
  'normal_alien',
  'normal_rainbow',
  'normal_athlete',
  'normal_sleepy',
  'normal_musician',
  'normal_nature',
] as const;

export const MASTER_ONLY_DECORATIVE_GHOST_IDS: readonly DecorativeGhostId[] = [
  'master_pirate',
  'master_robot',
  'master_wizard',
  'master_ninja',
  'master_thief',
  'master_knight',
  'master_mummy',
  'master_scientist',
  'master_dup_normal',
  'master_dup_small',
  'master_dup_fast',
  'master_dup_pirate',
  'master_dup_robot',
  'master_dup_wizard',
  'master_dup_ninja',
] as const;

/**
 * Exact expected per-character counts in Master (Usta) mode (Total = 20 across 13 Master characters):
 * Normal x2, Küçük x2, Uzun x1, Şişman x1, Hızlı x2, Korsan x2, Robot x2, Sihirbaz x2,
 * Ninja x2, Hırsız x1, Şövalye x1, Mumya x1, Bilimadamı x1.
 */
export const MASTER_EXPECTED_CHARACTER_COUNTS: Readonly<Record<string, number>> = {
  normal: 2,
  small: 2,
  tall: 1,
  fat: 1,
  fast: 2,
  pirate: 2,
  robot: 2,
  wizard: 2,
  ninja: 2,
  thief: 1,
  knight: 1,
  mummy: 1,
  scientist: 1,
};

/**
 * Minimum safe top edge (%) inside `.swamp-home-ghost-stage` so NO decorative ghost ever
 * touches or overlaps the painted `SWAMP GHOST` title on wide desktop OR mobile viewports.
 */
export const TITLE_SAFE_MIN_TOP_PCT = 28.5;
/**
 * Extra vertical clearance directly beneath the `SWAMP GHOST` title + crescent moon band
 * (horizontal center band `24% <= xPct <= 76%`).
 */
export const TITLE_CENTER_SAFE_MIN_TOP_PCT = 32.5;
/** Maximum safe bottom edge (%) so NO decorative ghost hides behind the lower difficulty panel. */
export const TITLE_SAFE_MAX_BOTTOM_PCT = 72.0;

/**
 * Central Difficulty Ghost Roster for the Swamp Ghost Title Screen:
 *
 * - Kolay (easy):   10 ghosts = 5 Core + 5 Easy-only (Bilgin, Korkunç, Ateşli, Şakacı, Zengin)
 * - Normal (normal): 15 ghosts = 5 Core + 10 Normal-only (Bulut, Mantar, Hediye, Dedektif,
 *                     Uzaylı, Gökkuşağı, Sporcu, Uykucu, Müzisyen, Doğal)
 * - Usta (master):  20 ghosts = 5 Core + 8 Master-only + 7 varied second instances (13 unique chars)
 *
 * All ghosts sit strictly BELOW the `SWAMP GHOST` title safe zone and BEHIND the transparent
 * Swamp Mage foreground cutout layer (z-[5] vs z-[12]), spreading organically across the middle
 * and lower forest openings with varied depth scales (far / mid / near), zero 3D/scaleX flipping,
 * zero title-crossing enter/exit paths, and zero edge clipping.
 */
export const TITLE_DECORATIVE_GHOST_SPRITES: readonly DecorativeGhostSpriteSpec[] = [
  // =========================================================================
  // GROUP 1: CORE 5 — Persist across all 3 modes & smoothly glide to NEW spots
  // =========================================================================
  {
    id: 'core_normal',
    characterKind: 'normal',
    label: 'Normal Hayalet',
    spriteSrc: '/assets/ghosts/normal.png',
    group: 'core',
    depthTier: 'near',
    activeDifficulties: ['easy', 'normal', 'master'],
    xPct: 14.5,
    yPct: 40.5,
    positionsByDifficulty: {
      easy: { xPct: 14.5, yPct: 40.5, flipX: false, widthPct: 12.6, heightPct: 11.4, depthTier: 'near' },
      normal: { xPct: 73.5, yPct: 38.5, flipX: false, widthPct: 11.2, heightPct: 10.4, depthTier: 'mid' },
      master: { xPct: 56.5, yPct: 38.0, flipX: false, widthPct: 10.0, heightPct: 9.2, depthTier: 'mid' },
    },
    widthPct: 12.6,
    heightPct: 11.4,
    enterFrom: 'left',
    exitTo: 'left',
    enterDelayMs: 30,
    exitDelayMs: 0,
    enterDurationMs: 680,
    exitDurationMs: 520,
    repositionDurationMs: 820,
    repositionDelayMs: 40,
    floatDurationSec: 3.9,
    floatPhaseDelaySec: -0.4,
    floatAmplitudePx: 6,
    swayDeg: 2.1,
    auraTone: 'cyan',
    zIndex: 6,
  },
  {
    id: 'core_small',
    characterKind: 'small',
    label: 'Küçük Hayalet',
    spriteSrc: '/assets/ghosts/small.png',
    group: 'core',
    depthTier: 'far',
    activeDifficulties: ['easy', 'normal', 'master'],
    xPct: 31.5,
    yPct: 39.5,
    positionsByDifficulty: {
      easy: { xPct: 31.5, yPct: 39.5, flipX: false, widthPct: 9.2, heightPct: 8.6, depthTier: 'far' },
      normal: { xPct: 51.0, yPct: 38.0, flipX: false, widthPct: 9.0, heightPct: 8.4, depthTier: 'far' },
      master: { xPct: 86.0, yPct: 43.5, flipX: false, widthPct: 9.8, heightPct: 9.2, depthTier: 'mid' },
    },
    widthPct: 9.2,
    heightPct: 8.6,
    enterFrom: 'left',
    exitTo: 'left',
    enterDelayMs: 90,
    exitDelayMs: 0,
    enterDurationMs: 720,
    exitDurationMs: 520,
    repositionDurationMs: 760,
    repositionDelayMs: 95,
    floatDurationSec: 3.3,
    floatPhaseDelaySec: -1.7,
    floatAmplitudePx: 5,
    swayDeg: -2.4,
    auraTone: 'cyan',
    zIndex: 4,
  },
  {
    id: 'core_fast',
    characterKind: 'fast',
    label: 'Hızlı Hayalet',
    spriteSrc: '/assets/ghosts/fast.png',
    group: 'core',
    depthTier: 'mid',
    activeDifficulties: ['easy', 'normal', 'master'],
    xPct: 84.0,
    yPct: 36.5,
    positionsByDifficulty: {
      easy: { xPct: 84.0, yPct: 36.5, flipX: false, widthPct: 11.8, heightPct: 10.8, depthTier: 'near' },
      normal: { xPct: 15.0, yPct: 35.5, flipX: false, widthPct: 10.8, heightPct: 10.0, depthTier: 'mid' },
      master: { xPct: 68.5, yPct: 49.0, flipX: false, widthPct: 11.2, heightPct: 10.2, depthTier: 'near' },
    },
    widthPct: 11.4,
    heightPct: 10.4,
    enterFrom: 'right',
    exitTo: 'right',
    enterDelayMs: 70,
    exitDelayMs: 0,
    enterDurationMs: 640,
    exitDurationMs: 500,
    repositionDurationMs: 700,
    repositionDelayMs: 140,
    floatDurationSec: 2.9,
    floatPhaseDelaySec: -0.9,
    floatAmplitudePx: 6.5,
    swayDeg: -2.6,
    auraTone: 'cyan',
    zIndex: 6,
  },
  {
    id: 'core_tall',
    characterKind: 'tall',
    label: 'Uzun Hayalet',
    spriteSrc: '/assets/ghosts/tall.png',
    group: 'core',
    depthTier: 'near',
    activeDifficulties: ['easy', 'normal', 'master'],
    xPct: 86.5,
    yPct: 50.0,
    positionsByDifficulty: {
      easy: { xPct: 86.5, yPct: 50.0, flipX: false, widthPct: 11.8, heightPct: 12.4, depthTier: 'near' },
      normal: { xPct: 11.5, yPct: 48.0, flipX: false, widthPct: 11.6, heightPct: 12.4, depthTier: 'near' },
      master: { xPct: 10.5, yPct: 61.5, flipX: false, widthPct: 11.6, heightPct: 12.2, depthTier: 'near' },
    },
    widthPct: 11.6,
    heightPct: 12.4,
    enterFrom: 'right',
    exitTo: 'right',
    enterDelayMs: 120,
    exitDelayMs: 0,
    enterDurationMs: 760,
    exitDurationMs: 540,
    repositionDurationMs: 880,
    repositionDelayMs: 70,
    floatDurationSec: 4.5,
    floatPhaseDelaySec: -2.5,
    floatAmplitudePx: 5.5,
    swayDeg: -1.7,
    auraTone: 'emerald',
    zIndex: 7,
  },
  {
    id: 'core_fat',
    characterKind: 'fat',
    label: 'Şişman Hayalet',
    spriteSrc: '/assets/ghosts/fat.png',
    group: 'core',
    depthTier: 'near',
    activeDifficulties: ['easy', 'normal', 'master'],
    xPct: 13.5,
    yPct: 60.5,
    positionsByDifficulty: {
      easy: { xPct: 13.5, yPct: 60.5, flipX: false, widthPct: 13.0, heightPct: 12.0, depthTier: 'near' },
      normal: { xPct: 87.5, yPct: 59.5, flipX: false, widthPct: 12.4, heightPct: 11.4, depthTier: 'near' },
      master: { xPct: 88.0, yPct: 34.5, flipX: false, widthPct: 10.4, heightPct: 9.6, depthTier: 'mid' },
    },
    widthPct: 12.4,
    heightPct: 11.4,
    enterFrom: 'bottom',
    exitTo: 'left',
    enterDelayMs: 160,
    exitDelayMs: 0,
    enterDurationMs: 820,
    exitDurationMs: 560,
    repositionDurationMs: 920,
    repositionDelayMs: 185,
    floatDurationSec: 4.7,
    floatPhaseDelaySec: -3.1,
    floatAmplitudePx: 4.5,
    swayDeg: 1.5,
    auraTone: 'emerald',
    zIndex: 7,
  },

  // =========================================================================
  // GROUP 2: EASY-ONLY 5 — Visible in Kolay (total 10), calm open organic spread
  // =========================================================================
  {
    id: 'easy_scholar',
    characterKind: 'scholar',
    label: 'Bilgin Hayalet',
    spriteSrc: '/assets/ghosts/scholar.png',
    group: 'easy_only',
    depthTier: 'mid',
    activeDifficulties: ['easy'],
    xPct: 42.0,
    yPct: 38.5,
    widthPct: 10.4,
    heightPct: 9.8,
    enterFrom: 'left',
    exitTo: 'left',
    enterDelayMs: 60,
    exitDelayMs: 25,
    enterDurationMs: 740,
    exitDurationMs: 540,
    floatDurationSec: 4.1,
    floatPhaseDelaySec: -1.1,
    floatAmplitudePx: 5.5,
    swayDeg: 1.9,
    auraTone: 'cyan',
    zIndex: 5,
  },
  {
    id: 'easy_scary',
    characterKind: 'scary',
    label: 'Korkunç Hayalet',
    spriteSrc: '/assets/ghosts/scary.png',
    group: 'easy_only',
    depthTier: 'far',
    activeDifficulties: ['easy'],
    xPct: 71.5,
    yPct: 42.5,
    widthPct: 9.6,
    heightPct: 9.0,
    enterFrom: 'right',
    exitTo: 'right',
    enterDelayMs: 140,
    exitDelayMs: 95,
    enterDurationMs: 700,
    exitDurationMs: 580,
    floatDurationSec: 3.4,
    floatPhaseDelaySec: -2.0,
    floatAmplitudePx: 6,
    swayDeg: -2.3,
    auraTone: 'violet',
    zIndex: 4,
  },
  {
    id: 'easy_fiery',
    characterKind: 'fiery',
    label: 'Ateşli Hayalet',
    spriteSrc: '/assets/ghosts/fiery.png',
    group: 'easy_only',
    depthTier: 'far',
    activeDifficulties: ['easy'],
    xPct: 59.0,
    yPct: 38.0,
    widthPct: 9.8,
    heightPct: 9.2,
    enterFrom: 'right',
    exitTo: 'right',
    enterDelayMs: 215,
    exitDelayMs: 165,
    enterDurationMs: 660,
    exitDurationMs: 500,
    floatDurationSec: 3.1,
    floatPhaseDelaySec: -0.6,
    floatAmplitudePx: 6.5,
    swayDeg: 2.5,
    auraTone: 'amber',
    zIndex: 4,
  },
  {
    id: 'easy_prankster',
    characterKind: 'prankster',
    label: 'Şakacı Hayalet',
    spriteSrc: '/assets/ghosts/prankster.png',
    group: 'easy_only',
    depthTier: 'mid',
    activeDifficulties: ['easy'],
    xPct: 26.5,
    yPct: 52.5,
    widthPct: 11.2,
    heightPct: 10.4,
    enterFrom: 'left',
    exitTo: 'left',
    enterDelayMs: 295,
    exitDelayMs: 220,
    enterDurationMs: 780,
    exitDurationMs: 620,
    floatDurationSec: 3.2,
    floatPhaseDelaySec: -1.8,
    floatAmplitudePx: 6.5,
    swayDeg: -2.6,
    auraTone: 'violet',
    zIndex: 5,
  },
  {
    id: 'easy_rich',
    characterKind: 'wealthy',
    label: 'Zengin Hayalet',
    spriteSrc: '/assets/ghosts/wealthy.png',
    group: 'easy_only',
    depthTier: 'near',
    activeDifficulties: ['easy'],
    xPct: 82.0,
    yPct: 62.5,
    widthPct: 12.4,
    heightPct: 11.4,
    enterFrom: 'bottom',
    exitTo: 'right',
    enterDelayMs: 365,
    exitDelayMs: 285,
    enterDurationMs: 840,
    exitDurationMs: 660,
    floatDurationSec: 3.8,
    floatPhaseDelaySec: -2.9,
    floatAmplitudePx: 5.5,
    swayDeg: -2.0,
    auraTone: 'amber',
    zIndex: 7,
  },

  // =========================================================================
  // GROUP 3: NORMAL-ONLY 10 — Enter on Normal (total 15), full mid/lower spread
  // =========================================================================
  {
    id: 'normal_cloud',
    characterKind: 'cloud',
    label: 'Bulut Hayalet',
    spriteSrc: '/assets/ghosts/title/cloud.png',
    group: 'normal_only',
    depthTier: 'far',
    activeDifficulties: ['normal'],
    xPct: 86.5,
    yPct: 35.0,
    widthPct: 10.2,
    heightPct: 8.8,
    enterFrom: 'right',
    exitTo: 'right',
    enterDelayMs: 55,
    exitDelayMs: 30,
    enterDurationMs: 760,
    exitDurationMs: 560,
    floatDurationSec: 4.4,
    floatPhaseDelaySec: -0.7,
    floatAmplitudePx: 5.5,
    swayDeg: 1.6,
    auraTone: 'cyan',
    zIndex: 3,
  },
  {
    id: 'normal_mushroom',
    characterKind: 'mushroom',
    label: 'Mantar Hayalet',
    spriteSrc: '/assets/ghosts/title/mushroom.png',
    group: 'normal_only',
    depthTier: 'mid',
    activeDifficulties: ['normal'],
    xPct: 28.5,
    yPct: 64.0,
    widthPct: 10.8,
    heightPct: 10.0,
    enterFrom: 'bottom',
    exitTo: 'left',
    enterDelayMs: 115,
    exitDelayMs: 75,
    enterDurationMs: 790,
    exitDurationMs: 590,
    floatDurationSec: 4.2,
    floatPhaseDelaySec: -1.5,
    floatAmplitudePx: 5,
    swayDeg: 1.8,
    auraTone: 'emerald',
    zIndex: 6,
  },
  {
    id: 'normal_gift',
    characterKind: 'gift',
    label: 'Hediye Hayalet',
    spriteSrc: '/assets/ghosts/title/gift.png',
    group: 'normal_only',
    depthTier: 'mid',
    activeDifficulties: ['normal'],
    xPct: 73.0,
    yPct: 63.5,
    widthPct: 10.8,
    heightPct: 10.4,
    enterFrom: 'bottom',
    exitTo: 'right',
    enterDelayMs: 170,
    exitDelayMs: 120,
    enterDurationMs: 720,
    exitDurationMs: 540,
    floatDurationSec: 3.7,
    floatPhaseDelaySec: -2.3,
    floatAmplitudePx: 5.5,
    swayDeg: -2.0,
    auraTone: 'amber',
    zIndex: 6,
  },
  {
    id: 'normal_detective',
    characterKind: 'detective',
    label: 'Dedektif Hayalet',
    spriteSrc: '/assets/ghosts/title/detective.png',
    group: 'normal_only',
    depthTier: 'mid',
    activeDifficulties: ['normal'],
    xPct: 27.5,
    yPct: 44.5,
    widthPct: 9.8,
    heightPct: 9.2,
    enterFrom: 'left',
    exitTo: 'left',
    enterDelayMs: 220,
    exitDelayMs: 155,
    enterDurationMs: 700,
    exitDurationMs: 520,
    floatDurationSec: 3.8,
    floatPhaseDelaySec: -0.9,
    floatAmplitudePx: 5,
    swayDeg: 1.7,
    auraTone: 'none',
    zIndex: 4,
  },
  {
    id: 'normal_alien',
    characterKind: 'alien',
    label: 'Uzaylı Hayalet',
    spriteSrc: '/assets/ghosts/title/alien.png',
    group: 'normal_only',
    depthTier: 'near',
    activeDifficulties: ['normal'],
    xPct: 87.5,
    yPct: 46.0,
    widthPct: 11.8,
    heightPct: 11.0,
    enterFrom: 'right',
    exitTo: 'right',
    enterDelayMs: 265,
    exitDelayMs: 190,
    enterDurationMs: 680,
    exitDurationMs: 500,
    floatDurationSec: 3.3,
    floatPhaseDelaySec: -2.8,
    floatAmplitudePx: 6,
    swayDeg: -2.2,
    auraTone: 'cyan',
    zIndex: 6,
  },
  {
    id: 'normal_rainbow',
    characterKind: 'rainbow',
    label: 'Gökkuşağı Hayalet',
    spriteSrc: '/assets/ghosts/title/rainbow.png',
    group: 'normal_only',
    depthTier: 'far',
    activeDifficulties: ['normal'],
    xPct: 37.5,
    yPct: 38.0,
    widthPct: 9.4,
    heightPct: 8.8,
    enterFrom: 'left',
    exitTo: 'left',
    enterDelayMs: 310,
    exitDelayMs: 225,
    enterDurationMs: 820,
    exitDurationMs: 610,
    floatDurationSec: 3.6,
    floatPhaseDelaySec: -1.2,
    floatAmplitudePx: 6,
    swayDeg: 2.1,
    auraTone: 'violet',
    zIndex: 3,
  },
  {
    id: 'normal_athlete',
    characterKind: 'athlete',
    label: 'Sporcu Hayalet',
    spriteSrc: '/assets/ghosts/title/athlete.png',
    group: 'normal_only',
    depthTier: 'near',
    activeDifficulties: ['normal'],
    xPct: 23.0,
    yPct: 55.0,
    widthPct: 11.8,
    heightPct: 10.8,
    enterFrom: 'left',
    exitTo: 'left',
    enterDelayMs: 355,
    exitDelayMs: 260,
    enterDurationMs: 660,
    exitDurationMs: 530,
    floatDurationSec: 3.2,
    floatPhaseDelaySec: -2.0,
    floatAmplitudePx: 5.5,
    swayDeg: 2.0,
    auraTone: 'emerald',
    zIndex: 7,
  },
  {
    id: 'normal_sleepy',
    characterKind: 'sleepy',
    label: 'Uykucu Hayalet',
    spriteSrc: '/assets/ghosts/title/sleepy.png',
    group: 'normal_only',
    depthTier: 'far',
    activeDifficulties: ['normal'],
    xPct: 62.5,
    yPct: 38.5,
    widthPct: 9.2,
    heightPct: 8.8,
    enterFrom: 'right',
    exitTo: 'right',
    enterDelayMs: 400,
    exitDelayMs: 295,
    enterDurationMs: 880,
    exitDurationMs: 650,
    floatDurationSec: 4.9,
    floatPhaseDelaySec: -3.4,
    floatAmplitudePx: 4.5,
    swayDeg: -1.4,
    auraTone: 'none',
    zIndex: 3,
  },
  {
    id: 'normal_musician',
    characterKind: 'musician',
    label: 'Müzisyen Hayalet',
    spriteSrc: '/assets/ghosts/title/musician.png',
    group: 'normal_only',
    depthTier: 'mid',
    activeDifficulties: ['normal'],
    xPct: 74.5,
    yPct: 50.5,
    widthPct: 10.8,
    heightPct: 10.0,
    enterFrom: 'right',
    exitTo: 'right',
    enterDelayMs: 445,
    exitDelayMs: 110,
    enterDurationMs: 740,
    exitDurationMs: 570,
    floatDurationSec: 3.5,
    floatPhaseDelaySec: -1.6,
    floatAmplitudePx: 6,
    swayDeg: -2.4,
    auraTone: 'amber',
    zIndex: 5,
  },
  {
    id: 'normal_nature',
    characterKind: 'nature',
    label: 'Doğal Hayalet',
    spriteSrc: '/assets/ghosts/title/nature.png',
    group: 'normal_only',
    depthTier: 'near',
    activeDifficulties: ['normal'],
    xPct: 11.0,
    yPct: 63.0,
    widthPct: 11.6,
    heightPct: 10.8,
    enterFrom: 'bottom',
    exitTo: 'left',
    enterDelayMs: 485,
    exitDelayMs: 330,
    enterDurationMs: 840,
    exitDurationMs: 620,
    floatDurationSec: 4.3,
    floatPhaseDelaySec: -2.6,
    floatAmplitudePx: 5,
    swayDeg: 1.8,
    auraTone: 'emerald',
    zIndex: 7,
  },

  // =========================================================================
  // GROUP 4: MASTER-ONLY 15 (8 primary + 7 varied 2nd instances => 20 TOTAL!)
  // Rich organic depth strictly below the SWAMP GHOST title across mid/lower zones.
  // =========================================================================
  {
    id: 'master_pirate',
    characterKind: 'pirate',
    label: 'Korsan Hayalet',
    spriteSrc: '/assets/ghosts/title/pirate.png',
    group: 'master_only',
    depthTier: 'mid',
    activeDifficulties: ['master'],
    xPct: 33.5,
    yPct: 38.5,
    widthPct: 10.2,
    heightPct: 9.6,
    enterFrom: 'left',
    exitTo: 'left',
    enterDelayMs: 45,
    exitDelayMs: 25,
    enterDurationMs: 700,
    exitDurationMs: 520,
    floatDurationSec: 3.6,
    floatPhaseDelaySec: -0.5,
    floatAmplitudePx: 6.5,
    swayDeg: 2.4,
    auraTone: 'violet',
    zIndex: 5,
  },
  {
    id: 'master_robot',
    characterKind: 'robot',
    label: 'Robot Hayalet',
    spriteSrc: '/assets/ghosts/title/robot.png',
    group: 'master_only',
    depthTier: 'near',
    activeDifficulties: ['master'],
    xPct: 76.5,
    yPct: 41.5,
    widthPct: 11.6,
    heightPct: 10.8,
    enterFrom: 'right',
    exitTo: 'right',
    enterDelayMs: 95,
    exitDelayMs: 65,
    enterDurationMs: 660,
    exitDurationMs: 500,
    floatDurationSec: 3.4,
    floatPhaseDelaySec: -1.8,
    floatAmplitudePx: 5.5,
    swayDeg: -1.9,
    auraTone: 'cyan',
    zIndex: 7,
  },
  {
    id: 'master_wizard',
    characterKind: 'wizard',
    label: 'Sihirbaz Hayalet',
    spriteSrc: '/assets/ghosts/title/wizard.png',
    group: 'master_only',
    depthTier: 'near',
    activeDifficulties: ['master'],
    xPct: 11.5,
    yPct: 35.0,
    widthPct: 11.6,
    heightPct: 10.8,
    enterFrom: 'left',
    exitTo: 'left',
    enterDelayMs: 140,
    exitDelayMs: 105,
    enterDurationMs: 780,
    exitDurationMs: 560,
    floatDurationSec: 3.9,
    floatPhaseDelaySec: -1.1,
    floatAmplitudePx: 7,
    swayDeg: 2.2,
    auraTone: 'violet',
    zIndex: 7,
  },
  {
    id: 'master_ninja',
    characterKind: 'ninja',
    label: 'Ninja Hayalet',
    spriteSrc: '/assets/ghosts/title/ninja.png',
    group: 'master_only',
    depthTier: 'near',
    activeDifficulties: ['master'],
    xPct: 11.5,
    yPct: 52.5,
    widthPct: 11.8,
    heightPct: 10.8,
    enterFrom: 'left',
    exitTo: 'left',
    enterDelayMs: 185,
    exitDelayMs: 140,
    enterDurationMs: 620,
    exitDurationMs: 470,
    floatDurationSec: 2.8,
    floatPhaseDelaySec: -2.2,
    floatAmplitudePx: 7,
    swayDeg: 2.8,
    auraTone: 'violet',
    zIndex: 7,
  },
  {
    id: 'master_thief',
    characterKind: 'thief',
    label: 'Hırsız Hayalet',
    spriteSrc: '/assets/ghosts/title/thief.png',
    group: 'master_only',
    depthTier: 'mid',
    activeDifficulties: ['master'],
    xPct: 11.0,
    yPct: 44.0,
    widthPct: 10.4,
    heightPct: 9.8,
    enterFrom: 'left',
    exitTo: 'left',
    enterDelayMs: 225,
    exitDelayMs: 175,
    enterDurationMs: 680,
    exitDurationMs: 510,
    floatDurationSec: 3.1,
    floatPhaseDelaySec: -0.9,
    floatAmplitudePx: 6.5,
    swayDeg: 2.6,
    auraTone: 'amber',
    zIndex: 6,
  },
  {
    id: 'master_knight',
    characterKind: 'knight',
    label: 'Şövalye Hayalet',
    spriteSrc: '/assets/ghosts/title/knight.png',
    group: 'master_only',
    depthTier: 'near',
    activeDifficulties: ['master'],
    xPct: 24.5,
    yPct: 63.5,
    widthPct: 11.2,
    heightPct: 10.8,
    enterFrom: 'bottom',
    exitTo: 'left',
    enterDelayMs: 265,
    exitDelayMs: 210,
    enterDurationMs: 820,
    exitDurationMs: 590,
    floatDurationSec: 4.1,
    floatPhaseDelaySec: -2.7,
    floatAmplitudePx: 5.5,
    swayDeg: 1.8,
    auraTone: 'cyan',
    zIndex: 7,
  },
  {
    id: 'master_mummy',
    characterKind: 'mummy',
    label: 'Mumya Hayalet',
    spriteSrc: '/assets/ghosts/title/mummy.png',
    group: 'master_only',
    depthTier: 'mid',
    activeDifficulties: ['master'],
    xPct: 74.5,
    yPct: 61.5,
    widthPct: 10.8,
    heightPct: 10.4,
    enterFrom: 'bottom',
    exitTo: 'right',
    enterDelayMs: 310,
    exitDelayMs: 245,
    enterDurationMs: 860,
    exitDurationMs: 620,
    floatDurationSec: 4.3,
    floatPhaseDelaySec: -3.2,
    floatAmplitudePx: 5,
    swayDeg: -1.9,
    auraTone: 'violet',
    zIndex: 6,
  },
  {
    id: 'master_scientist',
    characterKind: 'scientist',
    label: 'Bilimadamı Hayalet',
    spriteSrc: '/assets/ghosts/title/scientist.png',
    group: 'master_only',
    depthTier: 'near',
    activeDifficulties: ['master'],
    xPct: 89.5,
    yPct: 53.5,
    widthPct: 11.6,
    heightPct: 10.8,
    enterFrom: 'right',
    exitTo: 'right',
    enterDelayMs: 350,
    exitDelayMs: 275,
    enterDurationMs: 760,
    exitDurationMs: 560,
    floatDurationSec: 3.5,
    floatPhaseDelaySec: -1.4,
    floatAmplitudePx: 6,
    swayDeg: -2.3,
    auraTone: 'cyan',
    zIndex: 7,
  },

  // --- 7 Varied 2nd Master Instances (different size, depth & position — zero mirroring) ---
  {
    id: 'master_dup_normal',
    characterKind: 'normal',
    label: 'Normal Hayalet',
    spriteSrc: '/assets/ghosts/normal.png',
    group: 'master_only',
    depthTier: 'far',
    activeDifficulties: ['master'],
    xPct: 21.5,
    yPct: 52.0,
    widthPct: 8.4,
    heightPct: 8.0,
    enterFrom: 'left',
    exitTo: 'left',
    enterDelayMs: 390,
    exitDelayMs: 115,
    enterDurationMs: 740,
    exitDurationMs: 530,
    floatDurationSec: 4.6,
    floatPhaseDelaySec: -2.1,
    floatAmplitudePx: 4.5,
    swayDeg: -1.8,
    auraTone: 'cyan',
    zIndex: 3,
  },
  {
    id: 'master_dup_small',
    characterKind: 'small',
    label: 'Küçük Hayalet',
    spriteSrc: '/assets/ghosts/small.png',
    group: 'master_only',
    depthTier: 'far',
    activeDifficulties: ['master'],
    xPct: 45.0,
    yPct: 37.5,
    widthPct: 8.0,
    heightPct: 7.6,
    enterFrom: 'left',
    exitTo: 'left',
    enterDelayMs: 425,
    exitDelayMs: 150,
    enterDurationMs: 690,
    exitDurationMs: 500,
    floatDurationSec: 3.7,
    floatPhaseDelaySec: -0.8,
    floatAmplitudePx: 5,
    swayDeg: 2.2,
    auraTone: 'violet',
    zIndex: 3,
  },
  {
    id: 'master_dup_fast',
    characterKind: 'fast',
    label: 'Hızlı Hayalet',
    spriteSrc: '/assets/ghosts/fast.png',
    group: 'master_only',
    depthTier: 'far',
    activeDifficulties: ['master'],
    xPct: 22.5,
    yPct: 37.5,
    widthPct: 8.6,
    heightPct: 8.2,
    enterFrom: 'left',
    exitTo: 'left',
    enterDelayMs: 460,
    exitDelayMs: 185,
    enterDurationMs: 640,
    exitDurationMs: 480,
    floatDurationSec: 3.2,
    floatPhaseDelaySec: -2.9,
    floatAmplitudePx: 5.5,
    swayDeg: 2.5,
    auraTone: 'cyan',
    zIndex: 3,
  },
  {
    id: 'master_dup_pirate',
    characterKind: 'pirate',
    label: 'Korsan Hayalet',
    spriteSrc: '/assets/ghosts/title/pirate.png',
    group: 'master_only',
    depthTier: 'near',
    activeDifficulties: ['master'],
    xPct: 88.5,
    yPct: 63.5,
    widthPct: 11.4,
    heightPct: 10.6,
    enterFrom: 'bottom',
    exitTo: 'right',
    enterDelayMs: 495,
    exitDelayMs: 220,
    enterDurationMs: 790,
    exitDurationMs: 560,
    floatDurationSec: 4.0,
    floatPhaseDelaySec: -1.5,
    floatAmplitudePx: 6,
    swayDeg: -2.1,
    auraTone: 'amber',
    zIndex: 7,
  },
  {
    id: 'master_dup_robot',
    characterKind: 'robot',
    label: 'Robot Hayalet',
    spriteSrc: '/assets/ghosts/title/robot.png',
    group: 'master_only',
    depthTier: 'far',
    activeDifficulties: ['master'],
    xPct: 27.5,
    yPct: 45.0,
    widthPct: 8.6,
    heightPct: 8.2,
    enterFrom: 'left',
    exitTo: 'left',
    enterDelayMs: 530,
    exitDelayMs: 255,
    enterDurationMs: 750,
    exitDurationMs: 540,
    floatDurationSec: 4.4,
    floatPhaseDelaySec: -3.1,
    floatAmplitudePx: 4.5,
    swayDeg: 1.6,
    auraTone: 'cyan',
    zIndex: 3,
  },
  {
    id: 'master_dup_wizard',
    characterKind: 'wizard',
    label: 'Sihirbaz Hayalet',
    spriteSrc: '/assets/ghosts/title/wizard.png',
    group: 'master_only',
    depthTier: 'far',
    activeDifficulties: ['master'],
    xPct: 67.5,
    yPct: 37.5,
    widthPct: 8.8,
    heightPct: 8.4,
    enterFrom: 'right',
    exitTo: 'right',
    enterDelayMs: 565,
    exitDelayMs: 290,
    enterDurationMs: 810,
    exitDurationMs: 580,
    floatDurationSec: 4.5,
    floatPhaseDelaySec: -2.4,
    floatAmplitudePx: 5.5,
    swayDeg: -2.0,
    auraTone: 'violet',
    zIndex: 3,
  },
  {
    id: 'master_dup_ninja',
    characterKind: 'ninja',
    label: 'Ninja Hayalet',
    spriteSrc: '/assets/ghosts/title/ninja.png',
    group: 'master_only',
    depthTier: 'mid',
    activeDifficulties: ['master'],
    xPct: 78.5,
    yPct: 50.0,
    widthPct: 9.2,
    heightPct: 8.8,
    enterFrom: 'right',
    exitTo: 'right',
    enterDelayMs: 600,
    exitDelayMs: 325,
    enterDurationMs: 670,
    exitDurationMs: 510,
    floatDurationSec: 3.1,
    floatPhaseDelaySec: -0.7,
    floatAmplitudePx: 6,
    swayDeg: -2.5,
    auraTone: 'violet',
    zIndex: 5,
  },
];

export interface TitleDecorativeGhostTier {
  readonly difficulty: ActiveDifficultyId;
  readonly heroBackdropSrc: string;
  readonly visibleGhostIds: readonly DecorativeGhostId[];
  readonly visibleSprites: readonly DecorativeGhostSpriteSpec[];
  readonly visibleCount: number;
}

export interface DecorativeGhostTransitionDiff {
  readonly from: ActiveDifficultyId;
  readonly to: ActiveDifficultyId;
  readonly stayingIds: readonly DecorativeGhostId[];
  readonly exitingIds: readonly DecorativeGhostId[];
  readonly enteringIds: readonly DecorativeGhostId[];
}

export function isDecorativeGhostVisibleForDifficulty(
  ghost: DecorativeGhostSpriteSpec,
  difficulty: DifficultyId | null | undefined
): boolean {
  const active = normalizeActiveDifficultyId(difficulty ?? 'normal');
  return ghost.activeDifficulties.includes(active);
}

/**
 * Resolves the active (xPct, yPct, flipX, widthPct, heightPct, depthTier) for a decorative ghost
 * on the given difficulty. Staying Core 5 ghosts resolve distinct coordinates & scales per difficulty
 * so the whole scene composition transforms dynamically on every difficulty switch.
 * Always keeps `flipX: false` so ghosts NEVER mirror, invert, or thin like paper during transitions.
 */
export function resolveDecorativeGhostPlacement(
  ghost: DecorativeGhostSpriteSpec,
  difficulty: DifficultyId | null | undefined
): Required<DecorativeGhostPlacement> {
  const active = normalizeActiveDifficultyId(difficulty ?? 'normal');
  const override = ghost.positionsByDifficulty?.[active];
  return {
    xPct: override?.xPct ?? ghost.xPct,
    yPct: override?.yPct ?? ghost.yPct,
    flipX: false,
    widthPct: override?.widthPct ?? ghost.widthPct,
    heightPct: override?.heightPct ?? ghost.heightPct,
    depthTier: override?.depthTier ?? ghost.depthTier,
  };
}

function buildTier(difficulty: ActiveDifficultyId): TitleDecorativeGhostTier {
  const visibleSprites = TITLE_DECORATIVE_GHOST_SPRITES.filter((g) =>
    g.activeDifficulties.includes(difficulty)
  );
  return {
    difficulty,
    heroBackdropSrc: TITLE_HERO_STATIC_CLEAN_SRC,
    visibleGhostIds: visibleSprites.map((g) => g.id),
    visibleSprites,
    visibleCount: visibleSprites.length,
  };
}

export const TITLE_DECORATIVE_GHOST_TIERS: Readonly<
  Record<ActiveDifficultyId, TitleDecorativeGhostTier>
> = {
  easy: buildTier('easy'),
  normal: buildTier('normal'),
  master: buildTier('master'),
};

/**
 * Resolves the exact decorative ghost roster for the selected Title Screen difficulty:
 *   - Kolay (easy):   10 decorative ghosts (5 Core + 5 Easy-only)
 *   - Normal (normal): 15 decorative ghosts (5 Core + 10 Normal-only)
 *   - Usta (master):  20 decorative ghosts (13 unique Master characters with exact per-character counts)
 */
export function resolveTitleDecorativeGhostTier(
  difficulty: DifficultyId | null | undefined
): TitleDecorativeGhostTier {
  const active = normalizeActiveDifficultyId(difficulty ?? 'normal');
  return TITLE_DECORATIVE_GHOST_TIERS[active];
}

/**
 * Compares previous vs next difficulty rosters so:
 *  - Staying ghosts remain mounted and smoothly glide to their new coordinates.
 *  - Exiting ghosts glide cleanly off the viewport edges.
 *  - Entering ghosts glide in from the left/right/bottom edges with staggered timing.
 */
export function computeDecorativeGhostTransition(
  fromDifficulty: DifficultyId | null | undefined,
  toDifficulty: DifficultyId | null | undefined
): DecorativeGhostTransitionDiff {
  const from = normalizeActiveDifficultyId(fromDifficulty ?? 'normal');
  const to = normalizeActiveDifficultyId(toDifficulty ?? 'normal');
  const prevSet = new Set(TITLE_DECORATIVE_GHOST_TIERS[from].visibleGhostIds);
  const nextSet = new Set(TITLE_DECORATIVE_GHOST_TIERS[to].visibleGhostIds);

  const stayingIds: DecorativeGhostId[] = [];
  const exitingIds: DecorativeGhostId[] = [];
  const enteringIds: DecorativeGhostId[] = [];

  for (const ghost of TITLE_DECORATIVE_GHOST_SPRITES) {
    const inPrev = prevSet.has(ghost.id);
    const inNext = nextSet.has(ghost.id);
    if (inPrev && inNext) {
      stayingIds.push(ghost.id);
    } else if (inPrev && !inNext) {
      exitingIds.push(ghost.id);
    } else if (!inPrev && inNext) {
      enteringIds.push(ghost.id);
    }
  }

  return { from, to, stayingIds, exitingIds, enteringIds };
}

/**
 * Returns pure 2D off-screen CSS translation offsets (NO scaleX, NO rotateY, NO rotateX,
 * NO distortion) so entering ghosts glide smoothly in from outside the viewport edges and
 * exiting ghosts slide completely off-screen while preserving exact 1:1 original aspect ratio.
 */
export function getDecorativeGhostEdgeTransform(
  edge: DecorativeGhostEnterEdge | DecorativeGhostExitEdge
): string {
  switch (edge) {
    case 'left':
      return 'translate3d(calc(-58vw - 84px), 0px, 0px)';
    case 'right':
      return 'translate3d(calc(58vw + 84px), 0px, 0px)';
    case 'bottom':
      return 'translate3d(0px, calc(34dvh + 84px), 0px)';
    case 'top':
    default:
      return 'translate3d(calc(-58vw - 84px), 0px, 0px)';
  }
}

/**
 * Legacy numeric pixel helper kept for backwards compatibility with older callers.
 */
export function getDecorativeGhostEdgeOffset(edge: DecorativeGhostEnterEdge): {
  readonly xPx: number;
  readonly yPx: number;
} {
  switch (edge) {
    case 'left':
      return { xPx: -240, yPx: 0 };
    case 'right':
      return { xPx: 240, yPx: 0 };
    case 'bottom':
      return { xPx: 0, yPx: 180 };
    case 'top':
    default:
      return { xPx: -240, yPx: 0 };
  }
}
