import {
  DEFAULT_DIFFICULTY,
  type DifficultyId,
  resolveDifficultyId,
} from './difficulty';

// ============================================================================
// Swamp Ghost Active Ability System (Yetenekler)
// ============================================================================

export type AbilityId =
  | 'ability_magic_lantern'
  | 'ability_hourglass'
  | 'ability_magic_net'
  | 'ability_swamp_shield'
  | 'ability_gold_magnet';

export const ABILITY_IDS: readonly AbilityId[] = Object.freeze([
  'ability_magic_lantern',
  'ability_hourglass',
  'ability_magic_net',
  'ability_swamp_shield',
  'ability_gold_magnet',
]);

export function isAbilityId(id: string): id is AbilityId {
  return (ABILITY_IDS as readonly string[]).includes(id);
}

/** Maximum consumable charges a player can carry in wallet per ability (supports 1x, 3x, 5x packs) */
export const ABILITY_MAX_CHARGES = 25;

/** Effective movement/timer speed multiplier for ghosts & Boss while Zaman Kum Saati is active */
export const HOURGLASS_SPEED_MULTIPLIER = 0.45;

/** Active durations (seconds) — exact gameplay specification */
export const MAGIC_LANTERN_DURATION_SEC = 3.0;
export const HOURGLASS_DURATION_SEC = 4.0;
export const MAGIC_NET_DURATION_SEC = 3.0;
export const SWAMP_SHIELD_DURATION_SEC = 5.0;
export const GOLD_MAGNET_DURATION_SEC = 8.0;

export interface AbilityDefinition {
  readonly id: AbilityId;
  readonly name: string;
  readonly shortName: string;
  readonly description: string;
  readonly effectBadge: string;
  readonly price: number;
  readonly durationSec: number;
  readonly baseCooldownSec: number;
  readonly maxUsesPerLevelByDifficulty: Readonly<Record<DifficultyId, number>>;
  readonly accentColor: string;
  readonly worksOnBoss: boolean;
  readonly sortOrder: number;
}

/**
 * Cooldown scaling by difficulty so Yetişkin & Usta remain genuinely demanding
 * while abilities still provide crisp, meaningful tactical moments.
 */
export const ABILITY_COOLDOWN_MULTIPLIER_BY_DIFFICULTY: Readonly<Record<DifficultyId, number>> =
  Object.freeze({
    very_easy: 0.85,
    easy: 0.95,
    normal: 1.0,
    hard: 1.3,
    master: 1.6,
  });

export const ABILITY_DEFINITIONS: Readonly<Record<AbilityId, AbilityDefinition>> = Object.freeze({
  ability_magic_lantern: Object.freeze({
    id: 'ability_magic_lantern',
    name: 'Sihirli Fener',
    shortName: 'Fener',
    description:
      'Ekrandaki tüm hayaletleri ve Boss’u 3 saniyeliğine dondurur. Donmuş hedefleri yakalamaya devam edebilirsin.',
    effectBadge: '3 sn Tüm Hayalet & Boss Donma',
    price: 150,
    durationSec: MAGIC_LANTERN_DURATION_SEC,
    baseCooldownSec: 14,
    maxUsesPerLevelByDifficulty: Object.freeze({
      very_easy: 3,
      easy: 3,
      normal: 2,
      hard: 1,
      master: 1,
    }),
    accentColor: '#7DD3FC',
    worksOnBoss: true,
    sortOrder: 1,
  }),
  ability_hourglass: Object.freeze({
    id: 'ability_hourglass',
    name: 'Zaman Kum Saati',
    shortName: 'Kum Saati',
    description:
      'Tüm hayaletlerin ve Boss’un hareket hızını 4 saniyeliğine belirgin şekilde yavaşlatır.',
    effectBadge: '4 sn Hareket Yavaşlatma',
    price: 125,
    durationSec: HOURGLASS_DURATION_SEC,
    baseCooldownSec: 12,
    maxUsesPerLevelByDifficulty: Object.freeze({
      very_easy: 3,
      easy: 3,
      normal: 2,
      hard: 2,
      master: 1,
    }),
    accentColor: '#67E8F9',
    worksOnBoss: true,
    sortOrder: 2,
  }),
  ability_magic_net: Object.freeze({
    id: 'ability_magic_net',
    name: 'Sihirli Ağ',
    shortName: 'Ağ',
    description:
      'Aktif et ve sabitlemek istediğin 1 normal hayalete dokun. Seçtiğin hayaleti 3 saniyeliğine yerinde sabitler. Boss üzerinde çalışmaz.',
    effectBadge: '3 sn Seçili Hayaleti Sabitle',
    price: 75,
    durationSec: MAGIC_NET_DURATION_SEC,
    baseCooldownSec: 7,
    maxUsesPerLevelByDifficulty: Object.freeze({
      very_easy: 5,
      easy: 4,
      normal: 3,
      hard: 2,
      master: 2,
    }),
    accentColor: '#86EFAC',
    worksOnBoss: false,
    sortOrder: 3,
  }),
  ability_swamp_shield: Object.freeze({
    id: 'ability_swamp_shield',
    name: 'Bataklık Kalkanı',
    shortName: 'Kalkan',
    description:
      '5 saniye boyunca aktif kalır ve bu süre boyunca kaçan tüm hayaletlerin kaçış kotasını artırmasını engeller.',
    effectBadge: '5 sn · Tüm Kaçışları Engeller',
    price: 95,
    durationSec: SWAMP_SHIELD_DURATION_SEC,
    baseCooldownSec: 11,
    maxUsesPerLevelByDifficulty: Object.freeze({
      very_easy: 3,
      easy: 3,
      normal: 2,
      hard: 1,
      master: 1,
    }),
    accentColor: '#4ADE80',
    worksOnBoss: false,
    sortOrder: 4,
  }),
  ability_gold_magnet: Object.freeze({
    id: 'ability_gold_magnet',
    name: 'Altın Mıknatısı',
    shortName: 'Mıknatıs',
    description:
      '8 saniye boyunca bataklıkta beliren altın düşüşlerini kendine çekerek otomatik toplar. Yeni altın üretmez.',
    effectBadge: '8 sn Altın Çekimi',
    price: 115,
    durationSec: GOLD_MAGNET_DURATION_SEC,
    baseCooldownSec: 10,
    maxUsesPerLevelByDifficulty: Object.freeze({
      very_easy: 4,
      easy: 4,
      normal: 3,
      hard: 2,
      master: 2,
    }),
    accentColor: '#FACC15',
    worksOnBoss: false,
    sortOrder: 5,
  }),
});

export function getAbilityDefinition(id: AbilityId): AbilityDefinition {
  return ABILITY_DEFINITIONS[id];
}

export function getAbilityCooldownSec(
  id: AbilityId,
  difficulty: DifficultyId = DEFAULT_DIFFICULTY
): number {
  const safeDiff = resolveDifficultyId(difficulty);
  const def = ABILITY_DEFINITIONS[id];
  const mult = ABILITY_COOLDOWN_MULTIPLIER_BY_DIFFICULTY[safeDiff] ?? 1.0;
  return Number((def.baseCooldownSec * mult).toFixed(1));
}

export function getAbilityMaxUsesPerLevel(
  id: AbilityId,
  difficulty: DifficultyId = DEFAULT_DIFFICULTY
): number {
  const safeDiff = resolveDifficultyId(difficulty);
  return ABILITY_DEFINITIONS[id].maxUsesPerLevelByDifficulty[safeDiff] ?? 2;
}

export type AbilityChargesMap = Readonly<Record<AbilityId, number>>;

export function createEmptyAbilityCharges(): AbilityChargesMap {
  return {
    ability_magic_lantern: 0,
    ability_hourglass: 0,
    ability_magic_net: 0,
    ability_swamp_shield: 0,
    ability_gold_magnet: 0,
  };
}

export function normalizeAbilityCharges(raw: unknown): AbilityChargesMap {
  const out: Record<AbilityId, number> = {
    ability_magic_lantern: 0,
    ability_hourglass: 0,
    ability_magic_net: 0,
    ability_swamp_shield: 0,
    ability_gold_magnet: 0,
  };
  if (!raw || typeof raw !== 'object') return out;
  const src = raw as Record<string, unknown>;
  for (const id of ABILITY_IDS) {
    const val = Math.floor(Number(src[id]) || 0);
    out[id] = Math.max(0, Math.min(ABILITY_MAX_CHARGES, val));
  }
  return out;
}

/**
 * Runtime state tracked inside GameState during active gameplay.
 * Reset cleanly whenever a new run or level starts.
 */
export interface AbilityRuntimeState {
  /** Sihirli Fener remaining freeze duration (0..3.0s) */
  lanternRemaining: number;
  /** Zaman Kum Saati remaining slow duration (0..4.0s) */
  hourglassRemaining: number;
  /** Sihirli Ağ currently armed and awaiting player's manual ghost target tap */
  netTargetingActive: boolean;
  /** Sihirli Ağ currently immobilized single non-Boss ghost ID (or null) */
  nettedGhostId: number | null;
  /** Sihirli Ağ remaining immobilize duration (0..3.0s) */
  netRemaining: number;
  /** Bataklık Kalkanı remaining active window (0..5.0s; blocks ALL escaped ghosts until expiry) */
  shieldRemaining: number;
  /** Legacy compatibility mirror (stays > 0 while shieldRemaining > 0) */
  shieldBlocksRemaining: number;
  /** Altın Mıknatısı remaining active duration (0..8.0s) */
  magnetRemaining: number;
  /** Per-ability cooldown timers remaining (seconds) */
  cooldowns: Record<AbilityId, number>;
  /** Per-ability activation counts used within the current level */
  usesThisLevel: Record<AbilityId, number>;
  /** Brief flash timer when shield blocks an escape (for light emerald feedback) */
  shieldBlockFlashTimer: number;
}

export function createInitialAbilityRuntimeState(): AbilityRuntimeState {
  return {
    lanternRemaining: 0,
    hourglassRemaining: 0,
    netTargetingActive: false,
    nettedGhostId: null,
    netRemaining: 0,
    shieldRemaining: 0,
    shieldBlocksRemaining: 0,
    magnetRemaining: 0,
    cooldowns: {
      ability_magic_lantern: 0,
      ability_hourglass: 0,
      ability_magic_net: 0,
      ability_swamp_shield: 0,
      ability_gold_magnet: 0,
    },
    usesThisLevel: {
      ability_magic_lantern: 0,
      ability_hourglass: 0,
      ability_magic_net: 0,
      ability_swamp_shield: 0,
      ability_gold_magnet: 0,
    },
    shieldBlockFlashTimer: 0,
  };
}

export interface AbilitySlotHudSnapshot {
  readonly id: AbilityId;
  readonly activeRemaining: number;
  readonly durationSec: number;
  readonly cooldownRemaining: number;
  readonly cooldownTotal: number;
  readonly usesThisLevel: number;
  readonly maxUsesPerLevel: number;
  readonly shieldBlocksRemaining?: number;
}

export interface AbilityHudSnapshot {
  readonly lanternActive: boolean;
  readonly hourglassActive: boolean;
  readonly netTargetingActive: boolean;
  readonly netActive: boolean;
  readonly shieldActive: boolean;
  readonly magnetActive: boolean;
  readonly slots: Readonly<Record<AbilityId, AbilitySlotHudSnapshot>>;
}

export function buildAbilityHudSnapshot(
  runtime: AbilityRuntimeState,
  difficulty: DifficultyId
): AbilityHudSnapshot {
  const mkSlot = (id: AbilityId, activeRemaining: number): AbilitySlotHudSnapshot => ({
    id,
    activeRemaining: Number(Math.max(0, activeRemaining).toFixed(2)),
    durationSec: ABILITY_DEFINITIONS[id].durationSec,
    cooldownRemaining: Number(Math.max(0, runtime.cooldowns[id] ?? 0).toFixed(2)),
    cooldownTotal: getAbilityCooldownSec(id, difficulty),
    usesThisLevel: runtime.usesThisLevel[id] ?? 0,
    maxUsesPerLevel: getAbilityMaxUsesPerLevel(id, difficulty),
    ...(id === 'ability_swamp_shield'
      ? { shieldBlocksRemaining: runtime.shieldBlocksRemaining }
      : {}),
  });

  return {
    lanternActive: runtime.lanternRemaining > 0,
    hourglassActive: runtime.hourglassRemaining > 0,
    netTargetingActive: Boolean(runtime.netTargetingActive),
    netActive: runtime.netRemaining > 0 && runtime.nettedGhostId !== null,
    shieldActive: runtime.shieldRemaining > 0,
    magnetActive: runtime.magnetRemaining > 0,
    slots: {
      ability_magic_lantern: mkSlot('ability_magic_lantern', runtime.lanternRemaining),
      ability_hourglass: mkSlot('ability_hourglass', runtime.hourglassRemaining),
      ability_magic_net: mkSlot('ability_magic_net', runtime.netRemaining),
      ability_swamp_shield: mkSlot('ability_swamp_shield', runtime.shieldRemaining),
      ability_gold_magnet: mkSlot('ability_gold_magnet', runtime.magnetRemaining),
    },
  };
}
