/**
 * Centralized Swamp Ghost Shop & Economy Product Catalog.
 *
 * Single source of truth for all purchasable items across EXACTLY 3 shop tabs:
 * 1. Yardımcı Hayaletler ('helper') — Exact 6 Helper Ghosts with Level 1–5 upgrade ladder
 * 2. Yetenekler ('ability') — 5 Active Gameplay Abilities (consumable tactical charges)
 * 3. Efektler ('effect') — Exact 5 Catch & Motion Effects
 *
 * Wearable accessories and Wardrobe items are permanently removed from the shop.
 */

import {
  ABILITY_DEFINITIONS,
  ABILITY_IDS,
  ABILITY_MAX_CHARGES,
  type AbilityId,
} from './abilities';
import { type DifficultyId } from './difficulty';
import {
  getHelperEffectiveTapInterval,
  getHelperUpgradedBaseInterval,
  HELPER_BASE_TAP_INTERVALS,
  type HelperId,
  isHelperId,
} from './helperCompanion';

export type ShopItemCategory = 'helper' | 'ability' | 'effect';

/**
 * Legacy type preserved solely for backwards-compatible save-data normalization.
 * No wearable accessories exist in the active shop or gameplay.
 */
export type AccessorySubgroup =
  | 'hat'
  | 'crown'
  | 'glasses'
  | 'neck'
  | 'special_head';

export const ACCESSORY_SUBGROUP_ORDER: readonly AccessorySubgroup[] = Object.freeze([]);

export const ACCESSORY_SUBGROUP_LABELS: Readonly<Record<AccessorySubgroup, string>> =
  Object.freeze({
    hat: 'ŞAPKALAR',
    crown: 'TAÇLAR',
    glasses: 'GÖZLÜKLER',
    neck: 'FULAR VE PAPYON',
    special_head: 'ÖZEL BAŞ AKSESUARLARI',
  });

export type ShopItemRarity =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic';

export interface RarityMeta {
  readonly id: ShopItemRarity;
  readonly label: string;
  readonly color: string;
  readonly abilityPriceRange: readonly [number, number];
  readonly effectPriceRange: readonly [number, number];
}

/**
 * Coherent rarity-based pricing bands calibrated against the balanced 5-difficulty
 * Level 1–20 gold economy simulation (Starter Helper = 100 gold).
 */
export const SHOP_RARITY_META: Readonly<Record<ShopItemRarity, RarityMeta>> = Object.freeze({
  common: Object.freeze({
    id: 'common',
    label: 'Yaygın',
    color: '#A7F3D0',
    abilityPriceRange: [30, 50] as const,
    effectPriceRange: [60, 85] as const,
  }),
  uncommon: Object.freeze({
    id: 'uncommon',
    label: 'Sıra Dışı',
    color: '#60A5FA',
    abilityPriceRange: [50, 70] as const,
    effectPriceRange: [120, 160] as const,
  }),
  rare: Object.freeze({
    id: 'rare',
    label: 'Nadir',
    color: '#C084FC',
    abilityPriceRange: [65, 95] as const,
    effectPriceRange: [240, 300] as const,
  }),
  epic: Object.freeze({
    id: 'epic',
    label: 'Destansı',
    color: '#F472B6',
    abilityPriceRange: [75, 110] as const,
    effectPriceRange: [480, 600] as const,
  }),
  legendary: Object.freeze({
    id: 'legendary',
    label: 'Efsanevi',
    color: '#FACC15',
    abilityPriceRange: [110, 160] as const,
    effectPriceRange: [950, 1200] as const,
  }),
  mythic: Object.freeze({
    id: 'mythic',
    label: 'Mitik',
    color: '#38BDF8',
    abilityPriceRange: [160, 240] as const,
    effectPriceRange: [2000, 2400] as const,
  }),
});

export const HELPER_MAX_LEVEL = 5;

/**
 * Long-term balanced Helper upgrade cost multipliers relative to the helper's base price:
 * - Lv 1 -> 2: 0.75x base
 * - Lv 2 -> 3: 1.20x base
 * - Lv 3 -> 4: 1.75x base
 * - Lv 4 -> 5: 2.50x base
 */
export const HELPER_UPGRADE_COST_FACTORS: Readonly<Record<1 | 2 | 3 | 4, number>> =
  Object.freeze({
    1: 0.75,
    2: 1.2,
    3: 1.75,
    4: 2.5,
  });

export interface HelperTapRangeSpec {
  readonly minTaps: number;
  readonly maxTaps: number;
  /** Exact Stage 7 upgraded base valid-player-tap interval (before difficulty multiplier) */
  readonly baseTapInterval: number;
}

export interface HelperStatsProfile {
  readonly maxLevel: number;
  /** Level 1 base valid-player-tap interval */
  readonly baseTapInterval: number;
  /** Index 0..4 corresponds to Helper Level 1..5 */
  readonly levels: readonly [
    HelperTapRangeSpec,
    HelperTapRangeSpec,
    HelperTapRangeSpec,
    HelperTapRangeSpec,
    HelperTapRangeSpec,
  ];
}

function buildHelperProfile(
  helperId: HelperId,
  maxTapsByLevel: readonly [number, number, number, number, number]
): HelperStatsProfile {
  const levels = ([1, 2, 3, 4, 5] as const).map((lv, idx) =>
    Object.freeze({
      minTaps: 1,
      maxTaps: maxTapsByLevel[idx],
      baseTapInterval: getHelperUpgradedBaseInterval(helperId, lv),
    })
  ) as unknown as readonly [
    HelperTapRangeSpec,
    HelperTapRangeSpec,
    HelperTapRangeSpec,
    HelperTapRangeSpec,
    HelperTapRangeSpec,
  ];
  return Object.freeze({
    maxLevel: HELPER_MAX_LEVEL,
    baseTapInterval: HELPER_BASE_TAP_INTERVALS[helperId],
    levels: Object.freeze(levels),
  });
}

export interface ShopCatalogItem {
  readonly id: string;
  readonly category: ShopItemCategory;
  readonly name: string;
  readonly description: string;
  readonly rarity: ShopItemRarity;
  readonly price: number;
  /** Helper upgrade & tap-interval specification (only for category === 'helper') */
  readonly helperProfile?: HelperStatsProfile;
  /** Active ability metadata (only for category === 'ability') */
  readonly abilityId?: AbilityId;
  readonly durationSec?: number;
  readonly maxCharges?: number;
  readonly effectBadge?: string;
  /** Display sort order within its category */
  readonly sortOrder: number;
}

/**
 * Preserved starting prices for the 6 Helper Ghosts (Stage 5D & Stage 7).
 * Helper automatic catches NEVER generate gold, EXP, or combo.
 */
export const HELPER_GHOST_PRICES = Object.freeze({
  helper_basic: 100,
  helper_explorer: 250,
  helper_mage: 500,
  helper_royal: 1000,
  helper_nature: 2000,
  helper_cosmic: 4000,
});

const ABILITY_RARITIES: Readonly<Record<AbilityId, ShopItemRarity>> = Object.freeze({
  ability_magic_lantern: 'rare',
  ability_hourglass: 'uncommon',
  ability_magic_net: 'common',
  ability_swamp_shield: 'common',
  ability_gold_magnet: 'uncommon',
});

const ABILITY_CATALOG_ITEMS: readonly ShopCatalogItem[] = ABILITY_IDS.map((id) => {
  const def = ABILITY_DEFINITIONS[id];
  return Object.freeze({
    id: def.id,
    category: 'ability' as const,
    name: def.name,
    description: def.description,
    rarity: ABILITY_RARITIES[id],
    price: def.price,
    abilityId: def.id,
    durationSec: def.durationSec,
    maxCharges: ABILITY_MAX_CHARGES,
    effectBadge: def.effectBadge,
    sortOrder: def.sortOrder,
  });
});

export const SHOP_CATALOG: readonly ShopCatalogItem[] = Object.freeze([
  // =========================================================================
  // 1. HELPER GHOSTS (Exact 6 Helpers from Reference — 100 to 4,000 gold)
  // Base tap intervals: Basit 15, Kaşif 12, Büyücü 9, Kraliyet 6, Doğa 4, Kozmik 2
  // =========================================================================
  Object.freeze({
    id: 'helper_basic',
    category: 'helper',
    name: 'Basit Hayalet',
    description: 'Bataklıkta yanında dolaşıp her 15 geçerli dokunuşta 1 normal hayalet yakalar.',
    rarity: 'common',
    price: HELPER_GHOST_PRICES.helper_basic,
    helperProfile: buildHelperProfile('helper_basic', [1, 1, 2, 2, 2]),
    sortOrder: 1,
  }),
  Object.freeze({
    id: 'helper_explorer',
    category: 'helper',
    name: 'Kaşif Hayalet',
    description: 'Sırt çantası ve şapkasıyla her 12 geçerli dokunuşta 1 normal hayalet yakalar.',
    rarity: 'uncommon',
    price: HELPER_GHOST_PRICES.helper_explorer,
    helperProfile: buildHelperProfile('helper_explorer', [2, 2, 2, 3, 3]),
    sortOrder: 2,
  }),
  Object.freeze({
    id: 'helper_mage',
    category: 'helper',
    name: 'Büyücü Hayalet',
    description: 'Bataklık rünleriyle her 9 geçerli dokunuşta 1 normal hayalet yakalar.',
    rarity: 'rare',
    price: HELPER_GHOST_PRICES.helper_mage,
    helperProfile: buildHelperProfile('helper_mage', [2, 3, 3, 3, 4]),
    sortOrder: 3,
  }),
  Object.freeze({
    id: 'helper_royal',
    category: 'helper',
    name: 'Kraliyet Hayaleti',
    description: 'Altın tacı ve peleriniyle her 6 geçerli dokunuşta 1 normal hayalet yakalar.',
    rarity: 'epic',
    price: HELPER_GHOST_PRICES.helper_royal,
    helperProfile: buildHelperProfile('helper_royal', [3, 3, 4, 4, 4]),
    sortOrder: 4,
  }),
  Object.freeze({
    id: 'helper_nature',
    category: 'helper',
    name: 'Doğa Hayaleti',
    description: 'Sarmaşık ve çiçek tacıyla her 4 geçerli dokunuşta 1 normal hayalet yakalar.',
    rarity: 'legendary',
    price: HELPER_GHOST_PRICES.helper_nature,
    helperProfile: buildHelperProfile('helper_nature', [3, 4, 4, 4, 4]),
    sortOrder: 5,
  }),
  Object.freeze({
    id: 'helper_cosmic',
    category: 'helper',
    name: 'Kozmik Hayalet',
    description: 'Yıldız ışığı ve galaksi enerjisiyle her 2 geçerli dokunuşta 1 normal hayalet yakalar.',
    rarity: 'mythic',
    price: HELPER_GHOST_PRICES.helper_cosmic,
    helperProfile: buildHelperProfile('helper_cosmic', [4, 4, 4, 4, 4]),
    sortOrder: 6,
  }),

  // =========================================================================
  // 2. ACTIVE ABILITIES (Yetenekler — 5 Tactical Consumable Items)
  // =========================================================================
  ...ABILITY_CATALOG_ITEMS,

  // =========================================================================
  // 3. CATCH & MOTION EFFECTS — EXACT 5 Items from Reference "EFEKT KOLEKSİYONU"
  // =========================================================================
  Object.freeze({
    id: 'fx_golden_sparkle',
    category: 'effect',
    name: 'Altın Parıltı',
    description: 'Yakalama ve hareket anında sıcak altın yıldız izi bırakır.',
    rarity: 'common',
    price: 75,
    sortOrder: 1,
  }),
  Object.freeze({
    id: 'fx_green_nature',
    category: 'effect',
    name: 'Yeşil Doğa İzi',
    description: 'Zümrüt esinti şeridi ve uçuşan taze yapraklarla patlar.',
    rarity: 'uncommon',
    price: 140,
    sortOrder: 2,
  }),
  Object.freeze({
    id: 'fx_blue_magic',
    category: 'effect',
    name: 'Mavi Büyü İzi',
    description: 'Kıvrılan mavi büyü şeridi ve parlayan rün halkası oluşturur.',
    rarity: 'rare',
    price: 260,
    sortOrder: 3,
  }),
  Object.freeze({
    id: 'fx_purple_star',
    category: 'effect',
    name: 'Mor Yıldız İzi',
    description: 'Gizemli mor yıldız tozu dalgası ve parlak yıldız patlaması yayar.',
    rarity: 'epic',
    price: 520,
    sortOrder: 4,
  }),
  Object.freeze({
    id: 'fx_rainbow_trail',
    category: 'effect',
    name: 'Gökkuşağı İzi',
    description: 'Canlı çizgi film gökkuşağı şeridi ve renkli bulut patlaması sunar.',
    rarity: 'legendary',
    price: 1100,
    sortOrder: 5,
  }),
]);

const CATALOG_BY_ID: ReadonlyMap<string, ShopCatalogItem> = new Map(
  SHOP_CATALOG.map((item) => [item.id, item])
);

export function getShopCatalogItem(itemId: string): ShopCatalogItem | null {
  return CATALOG_BY_ID.get(itemId) ?? null;
}

export function getShopCatalogByCategory(
  category: ShopItemCategory
): readonly ShopCatalogItem[] {
  return SHOP_CATALOG.filter((item) => item.category === category).sort(
    (a, b) => a.sortOrder - b.sortOrder
  );
}

/**
 * Legacy helper retained as empty list for backwards compatibility.
 */
export function getAccessoriesBySubgroup(
  _subgroup: AccessorySubgroup
): readonly ShopCatalogItem[] {
  return [];
}

export function getShopItemPrice(itemId: string): number | null {
  const item = getShopCatalogItem(itemId);
  return item ? item.price : null;
}

/**
 * Returns the upgrade gold cost to advance an owned helper from `currentLevel` to `currentLevel + 1`.
 * Returns `null` when already at HELPER_MAX_LEVEL or item is not a helper.
 */
export function getHelperUpgradeCost(
  helperId: string,
  currentLevel: number
): number | null {
  const item = getShopCatalogItem(helperId);
  if (!item || item.category !== 'helper') return null;
  const lv = Math.floor(currentLevel);
  if (lv < 1 || lv >= HELPER_MAX_LEVEL) return null;
  const factor = HELPER_UPGRADE_COST_FACTORS[lv as 1 | 2 | 3 | 4];
  const raw = item.price * factor;
  // Clean rounding to nearest 5 gold for crisp UI pricing
  return Math.max(25, Math.round(raw / 5) * 5);
}

/**
 * Returns the active capture tap-range specification for a helper at a given level (1..5).
 * When unowned (level 0), returns Level 1 preview stats so players see starting capability.
 */
export function getHelperLevelSpec(
  helperId: string,
  level: number
): HelperTapRangeSpec | null {
  const item = getShopCatalogItem(helperId);
  if (!item?.helperProfile) return null;
  const idx = Math.max(0, Math.min(HELPER_MAX_LEVEL - 1, Math.max(1, Math.floor(level)) - 1));
  return item.helperProfile.levels[idx];
}

export function formatHelperTapRange(spec: HelperTapRangeSpec): string {
  return `Her ${spec.baseTapInterval} dokunuşta 1`;
}

export function getHelperShopEffectiveInterval(
  helperId: string,
  level: number,
  difficulty: DifficultyId
): number | null {
  if (!isHelperId(helperId)) return null;
  return getHelperEffectiveTapInterval(helperId, Math.max(1, level), difficulty);
}
