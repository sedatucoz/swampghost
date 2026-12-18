import { PALETTE } from './palette';
import type {
  DefeatedBossKind,
  DefeatedBossState,
  GhostKind,
  GhostMovementMode,
} from './types';

export type EmergeAnimStyle =
  | 'billow'
  | 'hop-pop'
  | 'stretch-uncoil'
  | 'heavy-heave'
  | 'lunge-surge'
  | 'radiant-float'
  | 'titan-rise'
  | 'ambush-snarl'
  | 'scholarly-bob'
  | 'flame-flare'
  | 'prank-zip'
  | 'royal-gleam';

export type HoverAnimStyle =
  | 'calm-sway'
  | 'nimble-bob'
  | 'pendulum-loom'
  | 'jelly-wobble'
  | 'predator-surge'
  | 'mystic-orbit'
  | 'titan-breathe'
  | 'menacing-stalk'
  | 'reading-sway'
  | 'fiery-dart'
  | 'cheeky-tease'
  | 'golden-strut';

export type DeathAnimStyle =
  | 'squash-pop'
  | 'zip-pop'
  | 'accordion-collapse'
  | 'inflate-burst'
  | 'streak-shatter'
  | 'radiant-nova'
  | 'titan-splash'
  | 'claw-vanish'
  | 'page-scatter'
  | 'flame-extinguish'
  | 'goofy-poof'
  | 'coin-shower';

export interface GhostTheme {
  id: string;
  label: string;
  variant: GhostKind;
  bodyColor: string;
  bodyHighlight: string;
  bodyShadowStop: string;
  dripColor: string;
  outlineColor: string;
  eyeCoreColor: string;
  eyeGlowColor: string;
  accentDotColor: string;
  showAccentDot: boolean;
  burstColors: readonly string[];
}

export interface CharacterDefinition {
  kind: GhostKind;
  name: string;
  description: string;
  /** Default movement behavior: 'approach' for Yaklaşan Hayalet, 'emerge' for swamp-rising species */
  defaultMovementMode: GhostMovementMode;
  /** Default level at which this character unlocks (overridable via UnlockSchedule) */
  unlockLevel: number;
  /** Base relative spawn weight once unlocked */
  baseWeight: number;
  /** Additional weight ramp per level after unlock */
  weightRampPerLevel: number;
  /** Maximum relative spawn weight */
  maxWeight: number;
  /** Score awarded when caught */
  points: number;
  /** Number of taps required to catch this ghost (1 = normal/small/approacher, 2 = tall, 3 = fat) */
  requiredHits: number;
  /** When true, excluded from regular ghost spawns and reserved strictly for Boss encounters */
  bossOnly?: boolean;
  /** Width multiplier relative to Normal Ghost */
  widthScale: number;
  /** Height multiplier relative to Normal Ghost */
  heightScale: number;
  /** Emergence height factor relative to sprite height */
  riseHeightFactor: number;
  /** Movement & lifecycle timing multipliers */
  bubbleMultiplier: number;
  riseMultiplier: number;
  hoverMultiplier: number;
  sinkMultiplier: number;
  deathDuration: number;
  /** Character-specific choreography keys */
  emergeStyle: EmergeAnimStyle;
  hoverStyle: HoverAnimStyle;
  deathStyle: DeathAnimStyle;
  /** Optional short Turkish ability highlight shown in the unlock banner & collection */
  abilitySummary?: string;
  /** Strict flat matte reference visual theme */
  theme: GhostTheme;
}

export type CharacterUnlockSchedule = Partial<Record<GhostKind, number>>;

export interface CharacterWeightOptions {
  /** Legacy alias for defeatedBosses.giant (Level 20 Dev Ghost Boss defeated) */
  devBossDefeated?: boolean;
  /** Authoritative map of defeated milestone Bosses unlocking 5% rare regular encounters */
  defeatedBosses?: Partial<DefeatedBossState>;
}

export interface RegularDefeatedBossConfig {
  readonly kind: DefeatedBossKind;
  readonly bossLevel: number;
  readonly unlockLevel: number;
  readonly requiredHits: number;
  readonly basePoints: number;
  readonly spawnChance: number;
  readonly enabled: boolean;
}

/**
 * Strictly separated, immutable regular-encounter specifications for defeated milestone Bosses.
 * Boss encounters ALWAYS read HP/rewards from `boss.ts` (50/100/150/200/250 HP, 150..750 pts),
 * while post-defeat rare regular appearances ALWAYS read from these immutable regular stats.
 */
export const REGULAR_DEFEATED_BOSS_CONFIGS: Readonly<
  Record<DefeatedBossKind, RegularDefeatedBossConfig>
> = Object.freeze({
  rare: Object.freeze({
    kind: 'rare',
    bossLevel: 10,
    unlockLevel: 15,
    requiredHits: 2,
    basePoints: 35,
    spawnChance: 0.05,
    enabled: true,
  }),
  giant: Object.freeze({
    kind: 'giant',
    bossLevel: 20,
    unlockLevel: 20,
    requiredHits: 4,
    basePoints: 60,
    spawnChance: 0,
    enabled: false,
  }),
  angry_boss: Object.freeze({
    kind: 'angry_boss',
    bossLevel: 30,
    unlockLevel: 35,
    requiredHits: 3,
    basePoints: 45,
    spawnChance: 0.05,
    enabled: true,
  }),
  poison_balloon: Object.freeze({
    kind: 'poison_balloon',
    bossLevel: 40,
    unlockLevel: 45,
    requiredHits: 3,
    basePoints: 50,
    spawnChance: 0.05,
    enabled: true,
  }),
  swamp_monster: Object.freeze({
    kind: 'swamp_monster',
    bossLevel: 50,
    unlockLevel: 50,
    requiredHits: 0,
    basePoints: 0,
    spawnChance: 0,
    enabled: false,
  }),
});

export const REGULAR_DEFEATED_BOSS_KINDS: readonly DefeatedBossKind[] = [
  'rare',
  'angry_boss',
  'poison_balloon',
];

/**
 * Strictly separated regular ghost groups:
 * - FIRST_GROUP_GHOST_KINDS: active in Level 1–9 regular play ONLY (never in Level 11–19).
 * - SECOND_GROUP_GHOST_KINDS: active in Level 11–19 regular play (unlocking strictly one per level L11–15).
 */
export const FIRST_GROUP_GHOST_KINDS: readonly GhostKind[] = Object.freeze([
  'normal',
  'small',
  'approacher',
  'tall',
  'fat',
]);

export const SECOND_GROUP_GHOST_KINDS: readonly GhostKind[] = Object.freeze([
  'scholar',
  'scary',
  'fiery',
  'prankster',
  'wealthy',
]);

export function isFirstGroupGhostKind(kind: GhostKind): boolean {
  return (
    kind === 'normal' ||
    kind === 'small' ||
    kind === 'approacher' ||
    kind === 'tall' ||
    kind === 'fat'
  );
}

export function isSecondGroupGhostKind(kind: GhostKind): boolean {
  return (
    kind === 'scholar' ||
    kind === 'scary' ||
    kind === 'fiery' ||
    kind === 'prankster' ||
    kind === 'wealthy'
  );
}

export function createDefaultDefeatedBossState(): DefeatedBossState {
  return {
    rare: false,
    giant: false,
    angry_boss: false,
    poison_balloon: false,
    swamp_monster: false,
  };
}

export function isDefeatedBossKind(kind: GhostKind): kind is DefeatedBossKind {
  return (
    kind === 'rare' ||
    kind === 'giant' ||
    kind === 'angry_boss' ||
    kind === 'poison_balloon' ||
    kind === 'swamp_monster'
  );
}

export function isReturnableDefeatedBossKind(
  kind: GhostKind
): kind is 'rare' | 'giant' | 'angry_boss' | 'poison_balloon' {
  return (
    kind === 'rare' ||
    kind === 'giant' ||
    kind === 'angry_boss' ||
    kind === 'poison_balloon'
  );
}

export function resolveDefeatedBossFlag(
  kind: DefeatedBossKind,
  options?: CharacterWeightOptions
): boolean {
  const explicit = options?.defeatedBosses?.[kind];
  if (typeof explicit === 'boolean') return explicit;
  if (kind === 'giant') {
    return Boolean(options?.devBossDefeated);
  }
  return false;
}

/**
 * Centralized registry of all 6 Swamp Ghost characters.
 * Every species is distinct in silhouette proportions, visual design, AND movement choreography:
 * 1. normal     — Klasik karakter (classic hood & calm sway)
 * 2. small      — Ufak ve hızlı (tiny nimble hopper with rapid zig-zag bob & short catch window)
 * 3. approacher — Yaklaşan hayalet (distant-to-near 1/Z forward-surging predator silhouette)
 * 4. tall       — İnce ve uzun (serpentine S-curve with slow uncoil & pendulum loom sway)
 * 5. fat        — Geniş ve yuvarlak (heavy pear silhouette with buoyant heave & jelly belly wobble)
 * 6. rare       — Nadir özel karakter (crowned swamp king with mystic figure-8 orbit & 50 pts)
 *
 * STRICT COLOR RULE: Every color uses ONLY the 8 flat matte tokens from PALETTE.
 */
export const CHARACTER_REGISTRY: Record<GhostKind, CharacterDefinition> = {
  normal: {
    kind: 'normal',
    name: 'Normal Hayalet',
    description: 'Büyük yuvarlak başlı, el sallayan ve sivri etekli klasik bataklık hayaleti.',
    defaultMovementMode: 'emerge',
    unlockLevel: 1,
    baseWeight: 1.0,
    weightRampPerLevel: 0,
    maxWeight: 1.0,
    points: 10,
    requiredHits: 1,
    widthScale: 1.08,
    heightScale: 1.0,
    riseHeightFactor: 1.08,
    bubbleMultiplier: 1.0,
    riseMultiplier: 1.0,
    hoverMultiplier: 1.0,
    sinkMultiplier: 1.0,
    deathDuration: 0.36,
    emergeStyle: 'billow',
    hoverStyle: 'calm-sway',
    deathStyle: 'squash-pop',
    theme: {
      id: 'swamp-normal',
      label: 'Normal Hayalet',
      variant: 'normal',
      bodyColor: PALETTE.ghostBody,
      bodyHighlight: PALETTE.ghostBody,
      bodyShadowStop: PALETTE.ghostBody,
      dripColor: PALETTE.ghostBody,
      outlineColor: PALETTE.ghostEdge,
      eyeCoreColor: PALETTE.ghostEyeLight,
      eyeGlowColor: PALETTE.ghostEyeCream,
      accentDotColor: PALETTE.ghostBody,
      showAccentDot: false,
      burstColors: [
        PALETTE.swampSurface,
        PALETTE.light,
        PALETTE.cream,
        PALETTE.muted,
      ],
    },
  },
  small: {
    kind: 'small',
    name: 'Küçük Hayalet',
    description: 'Kısa gövdeli, iri sevimli gözlü ve çok çevik zıplayan küçük hayalet.',
    defaultMovementMode: 'emerge',
    unlockLevel: 2,
    baseWeight: 0.34,
    weightRampPerLevel: 0.028,
    maxWeight: 0.56,
    points: 15,
    requiredHits: 1,
    widthScale: 0.72,
    heightScale: 0.56,
    riseHeightFactor: 1.24,
    bubbleMultiplier: 0.62,
    riseMultiplier: 0.54,
    hoverMultiplier: 0.62,
    sinkMultiplier: 0.58,
    deathDuration: 0.26,
    emergeStyle: 'hop-pop',
    hoverStyle: 'nimble-bob',
    deathStyle: 'zip-pop',
    theme: {
      id: 'swamp-small',
      label: 'Küçük Hayalet',
      variant: 'small',
      bodyColor: PALETTE.ghostBody,
      bodyHighlight: PALETTE.ghostBody,
      bodyShadowStop: PALETTE.ghostBody,
      dripColor: PALETTE.ghostBody,
      outlineColor: PALETTE.ghostEdge,
      eyeCoreColor: PALETTE.ghostEyeLight,
      eyeGlowColor: PALETTE.ghostEyeCream,
      accentDotColor: PALETTE.ghostBody,
      showAccentDot: false,
      burstColors: [
        PALETTE.swampSurface,
        PALETTE.cream,
        PALETTE.light,
        PALETTE.muted,
      ],
    },
  },
  approacher: {
    kind: 'approacher',
    name: 'Hızlı Hayalet',
    description: 'Öne eğilerek hız çizgileriyle uzak bataklıktan oyuncuya doğru atılan kararlı hayalet.',
    defaultMovementMode: 'approach',
    unlockLevel: 3,
    baseWeight: 0.34,
    weightRampPerLevel: 0.045,
    maxWeight: 0.88,
    points: 20,
    requiredHits: 1,
    widthScale: 1.24,
    heightScale: 0.96,
    riseHeightFactor: 1.1,
    bubbleMultiplier: 0.58,
    riseMultiplier: 0.58,
    hoverMultiplier: 0.68,
    sinkMultiplier: 0.58,
    deathDuration: 0.26,
    emergeStyle: 'lunge-surge',
    hoverStyle: 'predator-surge',
    deathStyle: 'streak-shatter',
    theme: {
      id: 'swamp-approacher',
      label: 'Hızlı Hayalet',
      variant: 'approacher',
      bodyColor: PALETTE.ghostBody,
      bodyHighlight: PALETTE.ghostBody,
      bodyShadowStop: PALETTE.ghostBody,
      dripColor: PALETTE.ghostBody,
      outlineColor: PALETTE.ghostEdge,
      eyeCoreColor: PALETTE.ghostEyeLight,
      eyeGlowColor: PALETTE.ghostEyeCream,
      accentDotColor: PALETTE.ghostBody,
      showAccentDot: false,
      burstColors: [
        PALETTE.swampSurface,
        PALETTE.light,
        PALETTE.cream,
        PALETTE.muted,
      ],
    },
  },
  tall: {
    kind: 'tall',
    name: 'Uzun Hayalet',
    description: 'S şeklinde organik kıvrılan, uzunlamasına yükselen ve 2 dokunuşla yakalanan hayalet.',
    defaultMovementMode: 'emerge',
    unlockLevel: 4,
    baseWeight: 0.32,
    weightRampPerLevel: 0.025,
    maxWeight: 0.52,
    points: 25,
    requiredHits: 2,
    widthScale: 0.76,
    heightScale: 1.46,
    riseHeightFactor: 1.06,
    bubbleMultiplier: 1.06,
    riseMultiplier: 1.18,
    hoverMultiplier: 1.12,
    sinkMultiplier: 1.12,
    deathDuration: 0.38,
    emergeStyle: 'stretch-uncoil',
    hoverStyle: 'pendulum-loom',
    deathStyle: 'accordion-collapse',
    theme: {
      id: 'swamp-tall',
      label: 'Uzun Hayalet',
      variant: 'tall',
      bodyColor: PALETTE.ghostBody,
      bodyHighlight: PALETTE.ghostBody,
      bodyShadowStop: PALETTE.ghostBody,
      dripColor: PALETTE.ghostBody,
      outlineColor: PALETTE.ghostEdge,
      eyeCoreColor: PALETTE.ghostEyeLight,
      eyeGlowColor: PALETTE.ghostEyeCream,
      accentDotColor: PALETTE.ghostBody,
      showAccentDot: false,
      burstColors: [
        PALETTE.swampSurface,
        PALETTE.light,
        PALETTE.cream,
        PALETTE.muted,
      ],
    },
  },
  fat: {
    kind: 'fat',
    name: 'Şişman Hayalet',
    description: 'Geniş yuvarlak gövdeli, yavaşça şişip küçülerek bataklığa karışan ve 3 dokunuşla yakalanan tombul hayalet.',
    defaultMovementMode: 'emerge',
    unlockLevel: 5,
    baseWeight: 0.3,
    weightRampPerLevel: 0.024,
    maxWeight: 0.48,
    points: 40,
    requiredHits: 3,
    widthScale: 1.5,
    heightScale: 0.94,
    riseHeightFactor: 1.08,
    bubbleMultiplier: 1.24,
    riseMultiplier: 1.32,
    hoverMultiplier: 1.26,
    sinkMultiplier: 1.45,
    deathDuration: 0.44,
    emergeStyle: 'heavy-heave',
    hoverStyle: 'jelly-wobble',
    deathStyle: 'inflate-burst',
    theme: {
      id: 'swamp-fat',
      label: 'Şişman Hayalet',
      variant: 'fat',
      bodyColor: PALETTE.ghostBody,
      bodyHighlight: PALETTE.ghostBody,
      bodyShadowStop: PALETTE.ghostBody,
      dripColor: PALETTE.ghostBody,
      outlineColor: PALETTE.ghostEdge,
      eyeCoreColor: PALETTE.ghostEyeLight,
      eyeGlowColor: PALETTE.ghostEyeCream,
      accentDotColor: PALETTE.ghostBody,
      showAccentDot: false,
      burstColors: [
        PALETTE.swampSurface,
        PALETTE.cream,
        PALETTE.light,
        PALETTE.muted,
      ],
    },
  },
  rare: {
    kind: 'rare',
    name: 'Nadir Hayalet',
    description:
      'Level 10 Boss (50 HP) yenildikten sonra Seviye 15+ normal havuza döner; 2 dokunuşta yakalanır.',
    abilitySummary: 'Yenilmiş Boss (Lv. 15+) · 2 dokunuş · 35 Temel Puan · Yüksek Altın/Can Düşüşü',
    defaultMovementMode: 'emerge',
    unlockLevel: 15,
    baseWeight: 0.05,
    weightRampPerLevel: 0,
    maxWeight: 0.05,
    points: 35,
    requiredHits: 2,
    bossOnly: false,
    widthScale: 1.32,
    heightScale: 1.08,
    riseHeightFactor: 1.04,
    bubbleMultiplier: 0.84,
    riseMultiplier: 0.84,
    hoverMultiplier: 0.78,
    sinkMultiplier: 0.84,
    deathDuration: 0.42,
    emergeStyle: 'radiant-float',
    hoverStyle: 'mystic-orbit',
    deathStyle: 'radiant-nova',
    theme: {
      id: 'swamp-rare',
      label: 'Nadir Hayalet',
      variant: 'rare',
      bodyColor: PALETTE.ghostBody,
      bodyHighlight: PALETTE.ghostBody,
      bodyShadowStop: PALETTE.ghostBody,
      dripColor: PALETTE.ghostBody,
      outlineColor: PALETTE.ghostEdge,
      eyeCoreColor: PALETTE.ghostEyeLight,
      eyeGlowColor: PALETTE.ghostEyeCream,
      accentDotColor: PALETTE.ghostBody,
      showAccentDot: false,
      burstColors: [
        PALETTE.swampSurface,
        PALETTE.cream,
        PALETTE.light,
        PALETTE.muted,
      ],
    },
  },
  giant: {
    kind: 'giant',
    name: 'Dev Hayalet',
    description:
      'Yalnızca Level 20 özel Dev Hayalet Boss karşılaşmasında ortaya çıkan 100 HP dev hayalet.',
    abilitySummary: 'Level 20 Özel Boss · 100 HP · 100 Başarılı Dokunuş',
    defaultMovementMode: 'emerge',
    unlockLevel: 20,
    baseWeight: 0,
    weightRampPerLevel: 0,
    maxWeight: 0,
    points: 300,
    requiredHits: 4,
    bossOnly: true,
    widthScale: 1.78,
    heightScale: 1.36,
    riseHeightFactor: 1.06,
    bubbleMultiplier: 1.32,
    riseMultiplier: 1.46,
    hoverMultiplier: 1.48,
    sinkMultiplier: 1.48,
    deathDuration: 0.54,
    emergeStyle: 'titan-rise',
    hoverStyle: 'titan-breathe',
    deathStyle: 'titan-splash',
    theme: {
      id: 'swamp-giant',
      label: 'Dev Hayalet',
      variant: 'giant',
      bodyColor: PALETTE.ghostBody,
      bodyHighlight: PALETTE.ghostBody,
      bodyShadowStop: PALETTE.ghostBody,
      dripColor: PALETTE.ghostBody,
      outlineColor: PALETTE.ghostEdge,
      eyeCoreColor: PALETTE.ghostEyeLight,
      eyeGlowColor: PALETTE.ghostEyeCream,
      accentDotColor: PALETTE.ghostBody,
      showAccentDot: false,
      burstColors: [PALETTE.swampSurface, PALETTE.cream, PALETTE.light, PALETTE.muted],
    },
  },
  scary: {
    kind: 'scary',
    name: 'Korkunç Hayalet',
    description: 'Sivri dişli, saldırgan pençeli hayalet; ilk dokunuşta pençe saldırısı yapıp geri çekilir, 2. dokunuşta yakalanır.',
    abilitySummary: 'Level 12 · İlk dokunuşta pençe saldırısı · 2 dokunuşta yakalanır · 35 Puan',
    defaultMovementMode: 'emerge',
    unlockLevel: 12,
    baseWeight: 0.26,
    weightRampPerLevel: 0.025,
    maxWeight: 0.44,
    points: 35,
    requiredHits: 2,
    widthScale: 1.04,
    heightScale: 0.9,
    riseHeightFactor: 1.08,
    bubbleMultiplier: 0.92,
    riseMultiplier: 0.94,
    hoverMultiplier: 1.18,
    sinkMultiplier: 0.96,
    deathDuration: 0.38,
    emergeStyle: 'ambush-snarl',
    hoverStyle: 'menacing-stalk',
    deathStyle: 'claw-vanish',
    theme: {
      id: 'swamp-scary',
      label: 'Korkunç Hayalet',
      variant: 'scary',
      bodyColor: PALETTE.ghostBody,
      bodyHighlight: PALETTE.ghostBody,
      bodyShadowStop: PALETTE.ghostBody,
      dripColor: PALETTE.ghostBody,
      outlineColor: PALETTE.ghostEdge,
      eyeCoreColor: PALETTE.ghostEyeLight,
      eyeGlowColor: PALETTE.ghostEyeCream,
      accentDotColor: '#D97757',
      showAccentDot: false,
      burstColors: [PALETTE.swampSurface, PALETTE.cream, PALETTE.light, PALETTE.dark],
    },
  },
  scholar: {
    kind: 'scholar',
    name: 'Bilgin Hayalet',
    description: 'Gözlüklü, mezuniyet şapkalı ve kitap okuyan hayalet; yakalandığında yüksek XP kazandırır.',
    abilitySummary: 'Level 11 · Yakalandığında yüksek Puan kazandırır · Sayfalar havaya uçuşur',
    defaultMovementMode: 'emerge',
    unlockLevel: 11,
    baseWeight: 0.26,
    weightRampPerLevel: 0.022,
    maxWeight: 0.42,
    points: 30,
    requiredHits: 1,
    widthScale: 0.94,
    heightScale: 0.86,
    riseHeightFactor: 1.08,
    bubbleMultiplier: 0.98,
    riseMultiplier: 1.02,
    hoverMultiplier: 1.08,
    sinkMultiplier: 1.0,
    deathDuration: 0.4,
    emergeStyle: 'scholarly-bob',
    hoverStyle: 'reading-sway',
    deathStyle: 'page-scatter',
    theme: {
      id: 'swamp-scholar',
      label: 'Bilgin Hayalet',
      variant: 'scholar',
      bodyColor: PALETTE.ghostBody,
      bodyHighlight: PALETTE.ghostBody,
      bodyShadowStop: PALETTE.ghostBody,
      dripColor: PALETTE.ghostBody,
      outlineColor: PALETTE.ghostEdge,
      eyeCoreColor: PALETTE.ghostEyeLight,
      eyeGlowColor: PALETTE.ghostEyeCream,
      accentDotColor: '#EAB308',
      showAccentDot: false,
      burstColors: [PALETTE.cream, PALETTE.light, PALETTE.swampSurface, '#EAB308'],
    },
  },
  fiery: {
    kind: 'fiery',
    name: 'Ateşli Hayalet',
    description: 'İlk dokunuşta sağa veya sola kaçış hamlesi yapar; kaçışından sonra 2. dokunuşta yakalanır.',
    abilitySummary: 'Level 13 · İlk dokunuşta yana kaçar · 2 dokunuşta yakalanır · 35 Puan',
    defaultMovementMode: 'emerge',
    unlockLevel: 13,
    baseWeight: 0.26,
    weightRampPerLevel: 0.024,
    maxWeight: 0.44,
    points: 35,
    requiredHits: 2,
    widthScale: 0.92,
    heightScale: 0.84,
    riseHeightFactor: 1.12,
    bubbleMultiplier: 0.72,
    riseMultiplier: 0.72,
    hoverMultiplier: 0.92,
    sinkMultiplier: 0.78,
    deathDuration: 0.36,
    emergeStyle: 'flame-flare',
    hoverStyle: 'fiery-dart',
    deathStyle: 'flame-extinguish',
    theme: {
      id: 'swamp-fiery',
      label: 'Ateşli Hayalet',
      variant: 'fiery',
      bodyColor: PALETTE.ghostBody,
      bodyHighlight: PALETTE.ghostBody,
      bodyShadowStop: PALETTE.ghostBody,
      dripColor: PALETTE.ghostBody,
      outlineColor: PALETTE.ghostEdge,
      eyeCoreColor: '#FDE047',
      eyeGlowColor: '#F97316',
      accentDotColor: '#F97316',
      showAccentDot: false,
      burstColors: ['#F97316', '#FB923C', '#FDE047', PALETTE.swampSurface],
    },
  },
  prankster: {
    kind: 'prankster',
    name: 'Şakacı Hayalet',
    description: 'Dil çıkaran komik hayalet; ilk çıkışta bataklığa dalıp şaka yapar, ikinci çıkışında yakalanır.',
    abilitySummary: 'Level 14 · Sahte çıkışla şaka yapar, 2. çıkışında yakalanır · 25 Puan',
    defaultMovementMode: 'emerge',
    unlockLevel: 14,
    baseWeight: 0.25,
    weightRampPerLevel: 0.022,
    maxWeight: 0.42,
    points: 25,
    requiredHits: 1,
    widthScale: 0.86,
    heightScale: 0.78,
    riseHeightFactor: 1.14,
    bubbleMultiplier: 0.76,
    riseMultiplier: 0.62,
    hoverMultiplier: 1.0,
    sinkMultiplier: 0.78,
    deathDuration: 0.36,
    emergeStyle: 'prank-zip',
    hoverStyle: 'cheeky-tease',
    deathStyle: 'goofy-poof',
    theme: {
      id: 'swamp-prankster',
      label: 'Şakacı Hayalet',
      variant: 'prankster',
      bodyColor: PALETTE.ghostBody,
      bodyHighlight: PALETTE.ghostBody,
      bodyShadowStop: PALETTE.ghostBody,
      dripColor: PALETTE.ghostBody,
      outlineColor: PALETTE.ghostEdge,
      eyeCoreColor: PALETTE.ghostEyeLight,
      eyeGlowColor: PALETTE.ghostEyeCream,
      accentDotColor: '#E58A7E',
      showAccentDot: false,
      burstColors: [PALETTE.cream, PALETTE.light, '#E58A7E', PALETTE.swampSurface],
    },
  },
  wealthy: {
    kind: 'wealthy',
    name: 'Zengin Hayalet',
    description: 'Altın taçlı, kolyeli ve para keseli hayalet; yakalandığında ağırlıklı olasılıkla 1–4 arası coin kazandırır.',
    abilitySummary: 'Level 15 · Yakalandığında 1–4 Altın Coin kazandırır · 30 Puan',
    defaultMovementMode: 'emerge',
    unlockLevel: 15,
    baseWeight: 0.24,
    weightRampPerLevel: 0.02,
    maxWeight: 0.38,
    points: 30,
    requiredHits: 1,
    widthScale: 0.96,
    heightScale: 0.86,
    riseHeightFactor: 1.08,
    bubbleMultiplier: 0.94,
    riseMultiplier: 0.96,
    hoverMultiplier: 1.02,
    sinkMultiplier: 0.94,
    deathDuration: 0.42,
    emergeStyle: 'royal-gleam',
    hoverStyle: 'golden-strut',
    deathStyle: 'coin-shower',
    theme: {
      id: 'swamp-wealthy',
      label: 'Zengin Hayalet',
      variant: 'wealthy',
      bodyColor: PALETTE.ghostBody,
      bodyHighlight: PALETTE.ghostBody,
      bodyShadowStop: PALETTE.ghostBody,
      dripColor: PALETTE.ghostBody,
      outlineColor: PALETTE.ghostEdge,
      eyeCoreColor: PALETTE.ghostEyeLight,
      eyeGlowColor: '#FACC15',
      accentDotColor: '#FACC15',
      showAccentDot: false,
      burstColors: ['#FACC15', '#EAB308', '#FEF08A', PALETTE.swampSurface],
    },
  },
  angry_boss: {
    kind: 'angry_boss',
    name: 'Kızgın Hayalet',
    description:
      'Level 30 Boss (150 HP) yenildikten sonra Seviye 35+ normal havuza döner; 3 dokunuşta yakalanır.',
    abilitySummary: 'Yenilmiş Boss (Lv. 35+) · 3 dokunuş · 45 Temel Puan · Yüksek Altın/Can Düşüşü',
    defaultMovementMode: 'emerge',
    unlockLevel: 35,
    baseWeight: 0.05,
    weightRampPerLevel: 0,
    maxWeight: 0.05,
    points: 45,
    requiredHits: 3,
    bossOnly: false,
    widthScale: 1.18,
    heightScale: 1.32,
    riseHeightFactor: 1.04,
    bubbleMultiplier: 0.9,
    riseMultiplier: 0.92,
    hoverMultiplier: 1.1,
    sinkMultiplier: 0.94,
    deathDuration: 0.5,
    emergeStyle: 'ambush-snarl',
    hoverStyle: 'menacing-stalk',
    deathStyle: 'radiant-nova',
    theme: {
      id: 'swamp-angry-boss',
      label: 'Kızgın Hayalet',
      variant: 'angry_boss',
      bodyColor: PALETTE.light,
      bodyHighlight: PALETTE.light,
      bodyShadowStop: PALETTE.muted,
      dripColor: PALETTE.swampSurface,
      outlineColor: PALETTE.ghostEdge,
      eyeCoreColor: '#FFFFFF',
      eyeGlowColor: '#F87171',
      accentDotColor: '#DC2626',
      showAccentDot: false,
      burstColors: ['#F8FAFC', '#EF4444', PALETTE.swampSurface, PALETTE.cream],
    },
  },
  poison_balloon: {
    kind: 'poison_balloon',
    name: 'Zehirli Balon',
    description:
      'Level 40 Boss (200 HP) yenildikten sonra Seviye 45+ normal havuza döner; 3 dokunuşta yakalanır.',
    abilitySummary: 'Yenilmiş Boss (Lv. 45+) · 3 dokunuş · 50 Temel Puan · Yüksek Altın/Can Düşüşü',
    defaultMovementMode: 'emerge',
    unlockLevel: 45,
    baseWeight: 0.05,
    weightRampPerLevel: 0,
    maxWeight: 0.05,
    points: 50,
    requiredHits: 3,
    bossOnly: false,
    widthScale: 1.24,
    heightScale: 1.28,
    riseHeightFactor: 1.04,
    bubbleMultiplier: 0.96,
    riseMultiplier: 1.0,
    hoverMultiplier: 1.12,
    sinkMultiplier: 0.96,
    deathDuration: 0.54,
    emergeStyle: 'heavy-heave',
    hoverStyle: 'jelly-wobble',
    deathStyle: 'inflate-burst',
    theme: {
      id: 'swamp-poison-balloon',
      label: 'Zehirli Balon',
      variant: 'poison_balloon',
      bodyColor: '#8B2E6B',
      bodyHighlight: '#A855F7',
      bodyShadowStop: '#7F1D1D',
      dripColor: '#84CC16',
      outlineColor: PALETTE.ghostEdge,
      eyeCoreColor: '#F0ABFC',
      eyeGlowColor: '#C084FC',
      accentDotColor: '#A855F7',
      showAccentDot: false,
      burstColors: ['#A855F7', '#C026D3', '#84CC16', PALETTE.cream],
    },
  },
  swamp_monster: {
    kind: 'swamp_monster',
    name: 'Bataklık Canavarı',
    description: 'Çamurlu gövdesi, çoklu parlayan gözleri ve başındaki bataklık bitkileriyle yalnızca Level 50 Final Boss canavarı.',
    defaultMovementMode: 'emerge',
    unlockLevel: 50,
    baseWeight: 0,
    weightRampPerLevel: 0,
    maxWeight: 0,
    points: 750,
    requiredHits: 1,
    bossOnly: true,
    widthScale: 1.44,
    heightScale: 1.32,
    riseHeightFactor: 1.04,
    bubbleMultiplier: 1.12,
    riseMultiplier: 1.16,
    hoverMultiplier: 1.14,
    sinkMultiplier: 1.12,
    deathDuration: 0.62,
    emergeStyle: 'titan-rise',
    hoverStyle: 'titan-breathe',
    deathStyle: 'titan-splash',
    theme: {
      id: 'swamp-monster',
      label: 'Bataklık Canavarı',
      variant: 'swamp_monster',
      bodyColor: '#5B4E38',
      bodyHighlight: '#858B52',
      bodyShadowStop: '#3A3122',
      dripColor: '#4A402E',
      outlineColor: PALETTE.ghostEdge,
      eyeCoreColor: '#FEF9C3',
      eyeGlowColor: '#BEF264',
      accentDotColor: '#84CC16',
      showAccentDot: false,
      burstColors: ['#5B4E38', '#858B52', PALETTE.swampSurface, PALETTE.cream],
    },
  },
};

export const CHARACTER_KINDS: readonly GhostKind[] = [
  'normal',
  'small',
  'approacher',
  'tall',
  'fat',
  'rare',
  'giant',
  'scary',
  'scholar',
  'fiery',
  'prankster',
  'wealthy',
  'angry_boss',
  'poison_balloon',
  'swamp_monster',
];

/**
 * Configurable Character Management System controlling unlock levels,
 * per-level active rosters, unlock notices, and weighted spawning.
 */
export class CharacterManager {
  private unlockOverrides: CharacterUnlockSchedule;

  constructor(unlockOverrides: CharacterUnlockSchedule = {}) {
    this.unlockOverrides = { ...unlockOverrides };
  }

  public getUnlockLevel(kind: GhostKind): number {
    const override = this.unlockOverrides[kind];
    if (typeof override === 'number' && Number.isFinite(override) && override >= 1) {
      return Math.floor(override);
    }
    return CHARACTER_REGISTRY[kind].unlockLevel;
  }

  public setUnlockLevel(kind: GhostKind, level: number): void {
    this.unlockOverrides[kind] = Math.max(1, Math.floor(level));
  }

  public getDefinition(kind: GhostKind): CharacterDefinition {
    return CHARACTER_REGISTRY[kind];
  }

  public isEligibleRegularCharacter(
    kind: GhostKind,
    level: number,
    options?: CharacterWeightOptions
  ): boolean {
    const def = CHARACTER_REGISTRY[kind];
    if (def.bossOnly) return false;
    const safeLevel = Math.max(1, Math.floor(level));

    // Level 11–19: STRICTLY isolated Second Ghost Group pool.
    // First-group ghosts (normal, small, approacher, tall, fat) and Boss ghosts NEVER enter this pool.
    // Unlock sequence:
    // - L11: scholar
    // - L12: scholar + scary
    // - L13: scholar + scary + fiery
    // - L14: scholar + scary + fiery + prankster
    // - L15–19: scholar + scary + fiery + prankster + wealthy
    if (safeLevel >= 11 && safeLevel <= 19) {
      if (!isSecondGroupGhostKind(kind)) return false;
      const unlockLvl = this.getUnlockLevel(kind);
      return safeLevel >= unlockLvl;
    }

    // Defeated milestone Bosses returning as rare regular ghosts follow strict 5-level milestone,
    // Boss-defeat, and non-Boss-level gates (never on Boss levels or inside Level 11–19 isolated pool)
    if (isDefeatedBossKind(kind)) {
      const cfg = REGULAR_DEFEATED_BOSS_CONFIGS[kind];
      if (!cfg.enabled) return false;
      if (safeLevel >= 10 && safeLevel % 10 === 0) return false;
      const unlockLvl = Math.max(cfg.unlockLevel, this.getUnlockLevel(kind));
      if (safeLevel < unlockLvl) return false;
      return resolveDefeatedBossFlag(kind, options);
    }

    const unlockLvl = this.getUnlockLevel(kind);
    return safeLevel >= unlockLvl;
  }

  public getUnlockedCharacters(
    level: number,
    options?: CharacterWeightOptions
  ): CharacterDefinition[] {
    const safeLevel = Math.max(1, Math.floor(level));
    return CHARACTER_KINDS.filter((kind) =>
      this.isEligibleRegularCharacter(kind, safeLevel, options)
    ).map((kind) => CHARACTER_REGISTRY[kind]);
  }

  public getNewlyUnlockedCharacters(
    level: number,
    options?: CharacterWeightOptions
  ): CharacterDefinition[] {
    const safeLevel = Math.max(1, Math.floor(level));
    if (safeLevel <= 1) return [];
    return CHARACTER_KINDS.filter((kind) => {
      if (!this.isEligibleRegularCharacter(kind, safeLevel, options)) return false;
      return this.getUnlockLevel(kind) === safeLevel;
    }).map((kind) => CHARACTER_REGISTRY[kind]);
  }

  public getWeightsForLevel(
    level: number,
    options?: CharacterWeightOptions
  ): Record<GhostKind, number> {
    const safeLevel = Math.max(1, Math.floor(level));
    const weights: Record<GhostKind, number> = {
      normal: 0,
      small: 0,
      approacher: 0,
      tall: 0,
      fat: 0,
      rare: 0,
      giant: 0,
      scary: 0,
      scholar: 0,
      fiery: 0,
      prankster: 0,
      wealthy: 0,
      angry_boss: 0,
      poison_balloon: 0,
      swamp_monster: 0,
    };

    const rawOrdinary: Partial<Record<GhostKind, number>> = {};
    let rawOrdinarySum = 0;
    const eligibleRareBosses: RegularDefeatedBossConfig[] = [];

    for (const kind of CHARACTER_KINDS) {
      const def = CHARACTER_REGISTRY[kind];
      if (!this.isEligibleRegularCharacter(kind, safeLevel, options)) {
        weights[kind] = 0;
        continue;
      }

      if (isDefeatedBossKind(kind)) {
        const cfg = REGULAR_DEFEATED_BOSS_CONFIGS[kind];
        if (cfg.enabled && cfg.spawnChance > 0) {
          eligibleRareBosses.push(cfg);
        }
        continue;
      }

      const unlockLvl = this.getUnlockLevel(kind);
      let w = 0;
      if (safeLevel >= 5 && safeLevel <= 9 && isFirstGroupGhostKind(kind)) {
        // Balanced Level 5–9 First Group distribution:
        // - Level 1–4 remains 100% untouched.
        // - Level 5 gives Fat Ghost a strong debut while keeping all 5 species active.
        // - Levels 6–9 evaluate each level individually so Normal, Small, Fast, Tall, and Fat
        //   appear in a varied, balanced mix and Fast Ghost (approacher) never dominates.
        const firstGroupTable: Record<
          5 | 6 | 7 | 8 | 9,
          Record<'normal' | 'small' | 'approacher' | 'tall' | 'fat', number>
        > = {
          5: { normal: 0.24, small: 0.19, approacher: 0.16, tall: 0.18, fat: 0.23 },
          6: { normal: 0.23, small: 0.21, approacher: 0.17, tall: 0.20, fat: 0.19 },
          7: { normal: 0.21, small: 0.21, approacher: 0.18, tall: 0.21, fat: 0.19 },
          8: { normal: 0.20, small: 0.20, approacher: 0.18, tall: 0.22, fat: 0.20 },
          9: { normal: 0.20, small: 0.20, approacher: 0.18, tall: 0.21, fat: 0.21 },
        };
        const levelRow = firstGroupTable[safeLevel as 5 | 6 | 7 | 8 | 9];
        w = levelRow[kind as keyof typeof levelRow] ?? 0.2;
      } else if (safeLevel >= 11 && safeLevel <= 19 && isSecondGroupGhostKind(kind)) {
        // Balanced Level 11–19 Second Group distribution:
        // - Debut level gives the newly unlocked ghost a clear, learnable presence
        // - Levels 15–19 keep all 5 species evenly mixed (~18–22% each) so no species dominates
        const levelsSinceUnlock = safeLevel - unlockLvl;
        const baseTarget: Record<'scholar' | 'scary' | 'fiery' | 'prankster' | 'wealthy', number> = {
          scholar: 0.21,
          scary: 0.20,
          fiery: 0.20,
          prankster: 0.21,
          wealthy: 0.18,
        };
        const kindBase = baseTarget[kind as keyof typeof baseTarget] ?? 0.2;
        if (levelsSinceUnlock === 0 && safeLevel >= 12 && safeLevel <= 15) {
          // Generous debut focus so players reliably meet & learn the newly unlocked ghost
          w = kindBase * 1.38;
        } else if (levelsSinceUnlock === 1 && safeLevel <= 16) {
          w = kindBase * 1.12;
        } else {
          w = kindBase;
        }
      } else if (kind === 'normal') {
        const unlockedCount = this.getUnlockedCharacters(safeLevel, options).length;
        const levelEase = Math.min(0.22, Math.max(0, safeLevel - 5) * 0.015);
        w = Math.max(0.36, 1.0 - (unlockedCount - 1) * 0.065 - levelEase);
      } else {
        const levelsSinceUnlock = safeLevel - unlockLvl;
        w = Math.min(def.maxWeight, def.baseWeight + levelsSinceUnlock * def.weightRampPerLevel);
      }
      rawOrdinary[kind] = w;
      rawOrdinarySum += w;
    }

    // Reserve exact independent 5% (0.05) probability for each eligible defeated Boss ghost
    let rareBossProbabilitySum = 0;
    for (const cfg of eligibleRareBosses) {
      weights[cfg.kind] = cfg.spawnChance;
      rareBossProbabilitySum += cfg.spawnChance;
    }

    const ordinaryBudget = Math.max(0, 1 - rareBossProbabilitySum);
    if (rawOrdinarySum > 0 && ordinaryBudget > 0) {
      for (const kind of CHARACTER_KINDS) {
        const rawW = rawOrdinary[kind];
        if (typeof rawW === 'number' && rawW > 0) {
          weights[kind] = Number(((rawW / rawOrdinarySum) * ordinaryBudget).toFixed(6));
        }
      }
    }

    return weights;
  }

  public pickCharacterForLevel(
    level: number,
    rng: () => number,
    excludeKinds?: readonly GhostKind[],
    options?: CharacterWeightOptions
  ): GhostKind {
    const weights = this.getWeightsForLevel(level, options);
    let total = 0;
    let firstActiveKind: GhostKind | null = null;
    for (const kind of CHARACTER_KINDS) {
      if (weights[kind] > 0 && firstActiveKind === null) {
        firstActiveKind = kind;
      }
      if (excludeKinds && excludeKinds.includes(kind)) continue;
      total += weights[kind];
    }
    const fallbackKind: GhostKind =
      firstActiveKind ?? (level >= 11 && level <= 19 ? 'scholar' : 'normal');
    if (total <= 0) return fallbackKind;

    let cursor = rng() * total;
    for (const kind of CHARACTER_KINDS) {
      if (excludeKinds && excludeKinds.includes(kind)) continue;
      const w = weights[kind];
      if (w <= 0) continue;
      if (cursor < w) return kind;
      cursor -= w;
    }
    return fallbackKind;
  }
}

export const defaultCharacterManager = new CharacterManager();

export function getCharacterDefinition(kind: GhostKind): CharacterDefinition {
  return CHARACTER_REGISTRY[kind];
}
