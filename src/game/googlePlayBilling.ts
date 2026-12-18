import { Capacitor, registerPlugin } from '@capacitor/core';
import { ABILITY_IDS, type AbilityId } from './abilities';
import {
  applyVerifiedPermanentExtraLife,
  creditCrystalsToWallet,
  formatLifeCapacityDisplay,
  type PermanentExtraLifeState,
  type SwampCrystalWalletState,
} from './crystalAndShopSystem';
import {
  DIAMOND_PACK_CONFIGS,
  DRAGON_EVOLUTION_STAGES,
  DRAGON_FULL_EVOLUTION_OFFERS,
  DRAGON_HELPER_ID,
  DRAGON_MAX_EVOLUTION_LEVEL,
  DRAGON_SINGLE_UPGRADES,
  DRAGON_STARTER_PACK_CONFIG,
  type DragonEvolutionLevel,
  type DragonFullEvolutionProductId,
  type DragonUpgradeStage,
  getDragonEvolutionStage,
  getDragonFullEvolutionOffer,
  getDragonNextSingleUpgrade,
  GOLD_PACK_CONFIGS,
} from './economyConfig';
import {
  creditGoldToWallet,
  DRAGON_STARTER_CRYSTALS_CLAIM_KEY,
  getDragonEvolutionLevel,
  getDragonStageCrystalClaimKey,
  grantVerifiedDragonEvolution,
  grantVerifiedDragonStarterPack,
  grantVerifiedPhoenixHelper,
  isDragonHelperOwned,
  type GoldWalletState,
  type WalletStorageLike,
} from './goldEconomy';
import {
  PHOENIX_BONUS_DIAMONDS_AMOUNT,
  PHOENIX_BONUS_EACH_ABILITY_COUNT,
  PHOENIX_BONUS_GOLD_AMOUNT,
  PHOENIX_DEFAULT_PRICE_LABEL,
  PHOENIX_DEFAULT_PRICE_SYMBOL,
  PHOENIX_HELPER_ID,
  PHOENIX_TAGLINE,
} from './helperCompanion';

// ============================================================================
// Stage 11: Google Play Billing — Authoritative Gold Pack Catalog & Flow
// ============================================================================
// Rules enforced:
// 1. Active ONLY on native Android (Google Play) builds; strictly disabled on Web.
// 2. Real-money prices are NEVER hardcoded in app code — fetched dynamically
//    from Google Play Billing ProductDetails (country & currency localized).
// 3. Client-side purchase confirmation alone is NEVER trusted to grant gold;
//    every purchase must pass server-side verification before gold is credited
//    and before consumable purchase consumption occurs.
// 4. Strict idempotency prevents double-crediting across retries & restarts.
// 5. Pending, canceled, refunded, voided, and invalid purchases never grant gold.
// ============================================================================

export const GOOGLE_PLAY_ANDROID_PACKAGE_NAME = 'com.swampghost.game';
export const GOOGLE_PLAY_PURCHASE_LEDGER_KEY = 'swamp_ghost_gp_purchase_ledger_v1';
export const MAX_CLIENT_PURCHASE_RECORDS = 40;

export type GooglePlayGoldPackId =
  | 'swamp_gold_1000'
  | 'swamp_gold_3000'
  | 'swamp_gold_7000'
  | 'swamp_gold_15000'
  | 'swamp_gold_mini_100'
  | 'swamp_gold_medium_300'
  | 'swamp_gold_large_700'
  | 'swamp_gold_mega_1500';

export interface GooglePlayGoldPackDefinition {
  readonly productId: GooglePlayGoldPackId;
  readonly name: string;
  readonly goldAmount: number;
  readonly badge?: string;
  readonly defaultPriceLabel?: string;
  readonly description: string;
  readonly productType: 'inapp';
  readonly consumable: true;
  /** Real-money price is managed solely in Google Play Console — live localized price overrides default */
  readonly priceSource: 'google_play_console';
}

export const GOOGLE_PLAY_GOLD_PACKS: readonly GooglePlayGoldPackDefinition[] = Object.freeze(
  GOLD_PACK_CONFIGS.map((cfg) =>
    Object.freeze({
      productId: cfg.productId as GooglePlayGoldPackId,
      name: cfg.name,
      goldAmount: cfg.goldAmount,
      badge: cfg.badge,
      defaultPriceLabel: cfg.defaultPriceTry,
      description: cfg.description,
      productType: 'inapp' as const,
      consumable: true as const,
      priceSource: 'google_play_console' as const,
    })
  )
);

/** Legacy Gold Pack SKUs kept valid in verifier/ledger for backwards compatibility */
export const LEGACY_GOOGLE_PLAY_GOLD_PACKS: readonly GooglePlayGoldPackDefinition[] = Object.freeze([
  Object.freeze({
    productId: 'swamp_gold_mini_100',
    name: 'Mini Paket',
    goldAmount: 100,
    description: 'Tam 100 Altın — Sabit ve açık içerik, rastgele çekiliş içermez.',
    productType: 'inapp',
    consumable: true,
    priceSource: 'google_play_console',
  }),
  Object.freeze({
    productId: 'swamp_gold_medium_300',
    name: 'Orta Paket',
    goldAmount: 300,
    description: 'Tam 300 Altın — Sabit ve açık içerik, rastgele çekiliş içermez.',
    productType: 'inapp',
    consumable: true,
    priceSource: 'google_play_console',
  }),
  Object.freeze({
    productId: 'swamp_gold_large_700',
    name: 'Büyük Paket',
    goldAmount: 700,
    description: 'Tam 700 Altın — Sabit ve açık içerik, rastgele çekiliş içermez.',
    productType: 'inapp',
    consumable: true,
    priceSource: 'google_play_console',
  }),
  Object.freeze({
    productId: 'swamp_gold_mega_1500',
    name: 'Mega Paket',
    goldAmount: 1500,
    description: 'Tam 1.500 Altın — Sabit ve açık içerik, rastgele çekiliş içermez.',
    productType: 'inapp',
    consumable: true,
    priceSource: 'google_play_console',
  }),
]);

export const GOOGLE_PLAY_PRODUCT_IDS: readonly GooglePlayGoldPackId[] = Object.freeze(
  GOOGLE_PLAY_GOLD_PACKS.map((p) => p.productId)
);

export function getGooglePlayGoldPack(
  productId: string
): GooglePlayGoldPackDefinition | undefined {
  return (
    GOOGLE_PLAY_GOLD_PACKS.find((p) => p.productId === productId) ??
    LEGACY_GOOGLE_PLAY_GOLD_PACKS.find((p) => p.productId === productId)
  );
}

// ============================================================================
// Elmas / Bataklık Kristali Packs (Real Money — Google Play Consumable Products)
// ============================================================================

export type GooglePlayCrystalPackId =
  | 'swamp_diamond_50'
  | 'swamp_diamond_120'
  | 'swamp_diamond_280'
  | 'swamp_diamond_600'
  | 'swamp_crystal_small_50'
  | 'swamp_crystal_medium_150'
  | 'swamp_crystal_large_400'
  | 'swamp_crystal_giant_1000';

export interface GooglePlayCrystalPackDefinition {
  readonly productId: GooglePlayCrystalPackId;
  readonly name: string;
  readonly crystalAmount: number;
  readonly badge?: string;
  readonly defaultPriceLabel?: string;
  readonly description: string;
  readonly productType: 'inapp';
  readonly consumable: true;
  readonly priceSource: 'google_play_console';
}

export const GOOGLE_PLAY_CRYSTAL_PACKS: readonly GooglePlayCrystalPackDefinition[] = Object.freeze(
  DIAMOND_PACK_CONFIGS.map((cfg) =>
    Object.freeze({
      productId: cfg.productId as GooglePlayCrystalPackId,
      name: cfg.name,
      crystalAmount: cfg.diamondAmount,
      badge: cfg.badge,
      defaultPriceLabel: cfg.defaultPriceTry,
      description: cfg.description,
      productType: 'inapp' as const,
      consumable: true as const,
      priceSource: 'google_play_console' as const,
    })
  )
);

/** Legacy Crystal Pack SKUs kept valid in verifier/ledger for backwards compatibility */
export const LEGACY_GOOGLE_PLAY_CRYSTAL_PACKS: readonly GooglePlayCrystalPackDefinition[] =
  Object.freeze([
    Object.freeze({
      productId: 'swamp_crystal_small_50',
      name: 'Küçük Kristal Paketi',
      crystalAmount: 50,
      description: '50 Bataklık Kristali — Sandık, günlük özel fırsat ve nadir eşyalar için.',
      productType: 'inapp',
      consumable: true,
      priceSource: 'google_play_console',
    }),
    Object.freeze({
      productId: 'swamp_crystal_medium_150',
      name: 'Orta Kristal Paketi',
      crystalAmount: 150,
      badge: 'Popüler',
      description: '150 Bataklık Kristali — Özel sandıklar ve haftalık fırsatlar için dengeli paket.',
      productType: 'inapp',
      consumable: true,
      priceSource: 'google_play_console',
    }),
    Object.freeze({
      productId: 'swamp_crystal_large_400',
      name: 'Büyük Kristal Paketi',
      crystalAmount: 400,
      badge: 'Avantajlı',
      description: '400 Bataklık Kristali — Uzun soluklu avcılar için yüksek kristal rezervi.',
      productType: 'inapp',
      consumable: true,
      priceSource: 'google_play_console',
    }),
    Object.freeze({
      productId: 'swamp_crystal_giant_1000',
      name: 'Dev Kristal Paketi',
      crystalAmount: 1000,
      badge: 'En İyi Değer',
      description: '1.000 Bataklık Kristali — Bataklık hazinesinin en büyük kristal paketi.',
      productType: 'inapp',
      consumable: true,
      priceSource: 'google_play_console',
    }),
  ]);

export function getGooglePlayCrystalPack(
  productId: string
): GooglePlayCrystalPackDefinition | undefined {
  return (
    GOOGLE_PLAY_CRYSTAL_PACKS.find((p) => p.productId === productId) ??
    LEGACY_GOOGLE_PLAY_CRYSTAL_PACKS.find((p) => p.productId === productId)
  );
}

// ============================================================================
// Permanent +1 Can Paketi (Real Money — Google Play Non-Consumable Tiers)
// ============================================================================

export type GooglePlayExtraLifeTierId =
  | 'swamp_perm_extra_life_tier_1'
  | 'swamp_perm_extra_life_tier_2'
  | 'swamp_perm_extra_life_tier_3'
  | 'swamp_perm_extra_life_tier_4'
  | 'swamp_perm_extra_life_tier_5'
  | 'swamp_perm_extra_life_tier_6';

export interface GooglePlayExtraLifeTierDefinition {
  readonly productId: GooglePlayExtraLifeTierId;
  readonly tierIndex: 1 | 2 | 3 | 4 | 5 | 6;
  readonly name: string;
  readonly extraLifeAmount: 1;
  readonly description: string;
  readonly productType: 'inapp';
  readonly consumable: false;
  readonly priceSource: 'google_play_console';
}

export const GOOGLE_PLAY_EXTRA_LIFE_TIERS: readonly GooglePlayExtraLifeTierDefinition[] =
  Object.freeze([
    Object.freeze({
      productId: 'swamp_perm_extra_life_tier_1',
      tierIndex: 1,
      name: 'Kalıcı +1 Can Paketi (I)',
      extraLifeAmount: 1,
      description: 'Maksimum can kapasiteni kalıcı olarak 3 Kalp → 4 Kalp seviyesine çıkarır.',
      productType: 'inapp',
      consumable: false,
      priceSource: 'google_play_console',
    }),
    Object.freeze({
      productId: 'swamp_perm_extra_life_tier_2',
      tierIndex: 2,
      name: 'Kalıcı +1 Can Paketi (II)',
      extraLifeAmount: 1,
      description: 'Maksimum can kapasiteni kalıcı olarak 4 Kalp → 5 Kalp seviyesine çıkarır.',
      productType: 'inapp',
      consumable: false,
      priceSource: 'google_play_console',
    }),
    Object.freeze({
      productId: 'swamp_perm_extra_life_tier_3',
      tierIndex: 3,
      name: 'Kalıcı +1 Can Paketi (III)',
      extraLifeAmount: 1,
      description: 'Maksimum can kapasiteni kalıcı olarak 5 Kalp + 1 Ek Can seviyesine çıkarır.',
      productType: 'inapp',
      consumable: false,
      priceSource: 'google_play_console',
    }),
    Object.freeze({
      productId: 'swamp_perm_extra_life_tier_4',
      tierIndex: 4,
      name: 'Kalıcı +1 Can Paketi (IV)',
      extraLifeAmount: 1,
      description: 'Maksimum can kapasiteni kalıcı olarak 5 Kalp + 2 Ek Can seviyesine çıkarır.',
      productType: 'inapp',
      consumable: false,
      priceSource: 'google_play_console',
    }),
    Object.freeze({
      productId: 'swamp_perm_extra_life_tier_5',
      tierIndex: 5,
      name: 'Kalıcı +1 Can Paketi (V)',
      extraLifeAmount: 1,
      description: 'Maksimum can kapasiteni kalıcı olarak 5 Kalp + 3 Ek Can seviyesine çıkarır.',
      productType: 'inapp',
      consumable: false,
      priceSource: 'google_play_console',
    }),
    Object.freeze({
      productId: 'swamp_perm_extra_life_tier_6',
      tierIndex: 6,
      name: 'Kalıcı +1 Can Paketi (VI)',
      extraLifeAmount: 1,
      description: 'Maksimum can kapasiteni kalıcı olarak 5 Kalp + 4 Ek Can seviyesine çıkarır.',
      productType: 'inapp',
      consumable: false,
      priceSource: 'google_play_console',
    }),
  ]);

export function getGooglePlayExtraLifeTier(
  productId: string
): GooglePlayExtraLifeTierDefinition | undefined {
  return GOOGLE_PLAY_EXTRA_LIFE_TIERS.find((t) => t.productId === productId);
}

export const GOOGLE_PLAY_PHOENIX_PRODUCT_ID = 'swamp_legendary_phoenix_ghost' as const;
export type GooglePlayPhoenixProductId = typeof GOOGLE_PLAY_PHOENIX_PRODUCT_ID;

export interface GooglePlayPhoenixPackDefinition {
  readonly productId: GooglePlayPhoenixProductId;
  readonly helperId: typeof PHOENIX_HELPER_ID;
  readonly name: string;
  readonly badgeLabel: string;
  readonly tagline: string;
  readonly description: string;
  readonly bonusGoldAmount: number;
  readonly bonusCrystalAmount: number;
  readonly bonusEachAbilityQty: number;
  readonly abilityGrants: Readonly<Record<AbilityId, number>>;
  readonly configuredDefaultPriceLabel: string;
  readonly configuredDefaultPriceSymbol: string;
  readonly productType: 'inapp';
  readonly consumable: false;
}

const PHOENIX_ABILITY_GRANTS: Readonly<Record<AbilityId, number>> = Object.freeze(
  ABILITY_IDS.reduce(
    (acc, id) => {
      acc[id] = PHOENIX_BONUS_EACH_ABILITY_COUNT;
      return acc;
    },
    {} as Record<AbilityId, number>
  )
);

export const GOOGLE_PLAY_PHOENIX_PACK: GooglePlayPhoenixPackDefinition = Object.freeze({
  productId: GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
  helperId: PHOENIX_HELPER_ID,
  name: 'EFSANEVİ ANKA HAYALETİ',
  badgeLabel: 'EFSANEVİ',
  tagline: PHOENIX_TAGLINE,
  description:
    'Kalıcı tek seferlik satın alma. Her 3 saniyede bir gerçek hayalet saldırısı yapar ve ilk doğrulamada +250 Altın, +50 Kristal ve tüm 5 sihirli eşyadan ×2 hediye eder.',
  bonusGoldAmount: PHOENIX_BONUS_GOLD_AMOUNT,
  bonusCrystalAmount: PHOENIX_BONUS_DIAMONDS_AMOUNT,
  bonusEachAbilityQty: PHOENIX_BONUS_EACH_ABILITY_COUNT,
  abilityGrants: PHOENIX_ABILITY_GRANTS,
  configuredDefaultPriceLabel: PHOENIX_DEFAULT_PRICE_LABEL,
  configuredDefaultPriceSymbol: PHOENIX_DEFAULT_PRICE_SYMBOL,
  productType: 'inapp',
  consumable: false,
});

export const GOOGLE_PLAY_DRAGON_STARTER_PRODUCT_ID = DRAGON_STARTER_PACK_CONFIG.productId;
export type GooglePlayDragonStarterProductId = typeof GOOGLE_PLAY_DRAGON_STARTER_PRODUCT_ID;
export type GooglePlayDragonSingleUpgradeProductId =
  | 'swamp_dragon_evo_1_to_2'
  | 'swamp_dragon_evo_2_to_3'
  | 'swamp_dragon_evo_3_to_4'
  | 'swamp_dragon_evo_4_to_5';
export type GooglePlayDragonFullEvolutionProductId = DragonFullEvolutionProductId;
export type GooglePlayDragonProductId =
  | GooglePlayDragonStarterProductId
  | GooglePlayDragonSingleUpgradeProductId
  | GooglePlayDragonFullEvolutionProductId;

const DRAGON_ABILITY_GRANTS: Readonly<Record<AbilityId, number>> = Object.freeze(
  ABILITY_IDS.reduce(
    (acc, id) => {
      acc[id] = DRAGON_STARTER_PACK_CONFIG.bonusEachAbilityQty;
      return acc;
    },
    {} as Record<AbilityId, number>
  )
);

export const GOOGLE_PLAY_DRAGON_STARTER_PACK = Object.freeze({
  productId: GOOGLE_PLAY_DRAGON_STARTER_PRODUCT_ID,
  helperId: DRAGON_HELPER_ID,
  name: DRAGON_STARTER_PACK_CONFIG.name,
  badgeLabel: DRAGON_STARTER_PACK_CONFIG.badgeLabel,
  description:
    'Kalıcı tek seferlik satın alma. Efsanevi Ejderha (Seviye 1), +250 Kristal, +5.000 Altın ve tüm 5 sihirli eşyadan ×2 kazandırır.',
  bonusGoldAmount: DRAGON_STARTER_PACK_CONFIG.bonusGold,
  bonusCrystalAmount: DRAGON_STARTER_PACK_CONFIG.bonusDiamonds,
  bonusEachAbilityQty: DRAGON_STARTER_PACK_CONFIG.bonusEachAbilityQty,
  abilityGrants: DRAGON_ABILITY_GRANTS,
  configuredDefaultPriceLabel: DRAGON_STARTER_PACK_CONFIG.defaultTargetPriceTry,
  configuredDefaultPriceSymbol: DRAGON_STARTER_PACK_CONFIG.defaultTargetPriceSymbol,
  productType: 'inapp' as const,
  consumable: false as const,
});

export const GOOGLE_PLAY_DRAGON_PRODUCT_IDS: readonly GooglePlayDragonProductId[] = Object.freeze([
  GOOGLE_PLAY_DRAGON_STARTER_PRODUCT_ID,
  ...DRAGON_SINGLE_UPGRADES.map((u) => u.productId),
  ...DRAGON_FULL_EVOLUTION_OFFERS.map((o) => o.productId),
]);

export type GooglePlayProductId =
  | GooglePlayGoldPackId
  | GooglePlayCrystalPackId
  | GooglePlayExtraLifeTierId
  | GooglePlayPhoenixProductId
  | GooglePlayDragonProductId;

export type GooglePlayProductKind =
  | 'gold_pack'
  | 'crystal_pack'
  | 'permanent_extra_life'
  | 'legendary_phoenix_helper'
  | 'legendary_dragon_pack'
  | 'dragon_evolution'
  | 'dragon_full_evolution';

export interface GooglePlayResolvedProduct {
  readonly productId: GooglePlayProductId;
  readonly kind: GooglePlayProductKind;
  readonly name: string;
  readonly description: string;
  readonly goldAmount: number;
  readonly crystalAmount: number;
  readonly extraLifeAmount: number;
  readonly abilityGrants?: Readonly<Partial<Record<AbilityId, number>>>;
  readonly unlocksHelperId?: typeof PHOENIX_HELPER_ID | typeof DRAGON_HELPER_ID;
  readonly requiredCurrentDragonLevel?: number;
  readonly targetDragonLevel?: DragonEvolutionLevel;
  readonly dragonStages?: readonly DragonUpgradeStage[];
  readonly consumable: boolean;
}

export const GOOGLE_PLAY_ALL_PRODUCT_IDS: readonly GooglePlayProductId[] = Object.freeze([
  ...GOOGLE_PLAY_GOLD_PACKS.map((p) => p.productId),
  ...GOOGLE_PLAY_CRYSTAL_PACKS.map((p) => p.productId),
  ...GOOGLE_PLAY_EXTRA_LIFE_TIERS.map((p) => p.productId),
  GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
  ...GOOGLE_PLAY_DRAGON_PRODUCT_IDS,
]);

export function getGooglePlayProduct(productId: string): GooglePlayResolvedProduct | undefined {
  if (productId === GOOGLE_PLAY_PHOENIX_PRODUCT_ID) {
    return {
      productId: GOOGLE_PLAY_PHOENIX_PACK.productId,
      kind: 'legendary_phoenix_helper',
      name: GOOGLE_PLAY_PHOENIX_PACK.name,
      description: GOOGLE_PLAY_PHOENIX_PACK.description,
      goldAmount: GOOGLE_PLAY_PHOENIX_PACK.bonusGoldAmount,
      crystalAmount: GOOGLE_PLAY_PHOENIX_PACK.bonusCrystalAmount,
      extraLifeAmount: 0,
      abilityGrants: GOOGLE_PLAY_PHOENIX_PACK.abilityGrants,
      unlocksHelperId: PHOENIX_HELPER_ID,
      consumable: false,
    };
  }
  if (productId === GOOGLE_PLAY_DRAGON_STARTER_PRODUCT_ID) {
    return {
      productId: GOOGLE_PLAY_DRAGON_STARTER_PACK.productId,
      kind: 'legendary_dragon_pack',
      name: GOOGLE_PLAY_DRAGON_STARTER_PACK.name,
      description: GOOGLE_PLAY_DRAGON_STARTER_PACK.description,
      goldAmount: GOOGLE_PLAY_DRAGON_STARTER_PACK.bonusGoldAmount,
      crystalAmount: GOOGLE_PLAY_DRAGON_STARTER_PACK.bonusCrystalAmount,
      extraLifeAmount: 0,
      abilityGrants: GOOGLE_PLAY_DRAGON_STARTER_PACK.abilityGrants,
      unlocksHelperId: DRAGON_HELPER_ID,
      targetDragonLevel: 1,
      consumable: false,
    };
  }
  const singleDragonUpgrade = DRAGON_SINGLE_UPGRADES.find((u) => u.productId === productId);
  if (singleDragonUpgrade) {
    return {
      productId: singleDragonUpgrade.productId,
      kind: 'dragon_evolution',
      name: singleDragonUpgrade.name,
      description: `Efsanevi Ejderha Seviye ${singleDragonUpgrade.fromLevel} → ${singleDragonUpgrade.toLevel} gelişimi (+${singleDragonUpgrade.bonusGold.toLocaleString('tr-TR')} Altın + ${singleDragonUpgrade.bonusDiamonds} Kristal).`,
      goldAmount: singleDragonUpgrade.bonusGold,
      crystalAmount: singleDragonUpgrade.bonusDiamonds,
      extraLifeAmount: 0,
      unlocksHelperId: DRAGON_HELPER_ID,
      requiredCurrentDragonLevel: singleDragonUpgrade.fromLevel,
      targetDragonLevel: singleDragonUpgrade.toLevel,
      dragonStages: [singleDragonUpgrade.toLevel],
      consumable: false,
    };
  }
  const fullDragonOffer = DRAGON_FULL_EVOLUTION_OFFERS.find((o) => o.productId === productId);
  if (fullDragonOffer) {
    return {
      productId: fullDragonOffer.productId,
      kind: 'dragon_full_evolution',
      name: fullDragonOffer.name,
      description: `Kalan tüm Ejderha gelişim aşamalarını (Sv. ${fullDragonOffer.remainingStages[0]}–5) tek seferde açar (+${fullDragonOffer.totalBonusGold.toLocaleString('tr-TR')} Altın + ${fullDragonOffer.totalBonusDiamonds} Kristal).`,
      goldAmount: fullDragonOffer.totalBonusGold,
      crystalAmount: fullDragonOffer.totalBonusDiamonds,
      extraLifeAmount: 0,
      unlocksHelperId: DRAGON_HELPER_ID,
      requiredCurrentDragonLevel: fullDragonOffer.fromLevel,
      targetDragonLevel: 5,
      dragonStages: fullDragonOffer.remainingStages,
      consumable: false,
    };
  }
  const gold = getGooglePlayGoldPack(productId);
  if (gold) {
    return {
      productId: gold.productId,
      kind: 'gold_pack',
      name: gold.name,
      description: gold.description,
      goldAmount: gold.goldAmount,
      crystalAmount: 0,
      extraLifeAmount: 0,
      consumable: true,
    };
  }
  const crystal = getGooglePlayCrystalPack(productId);
  if (crystal) {
    return {
      productId: crystal.productId,
      kind: 'crystal_pack',
      name: crystal.name,
      description: crystal.description,
      goldAmount: 0,
      crystalAmount: crystal.crystalAmount,
      extraLifeAmount: 0,
      consumable: true,
    };
  }
  const extraLife = getGooglePlayExtraLifeTier(productId);
  if (extraLife) {
    return {
      productId: extraLife.productId,
      kind: 'permanent_extra_life',
      name: extraLife.name,
      description: extraLife.description,
      goldAmount: 0,
      crystalAmount: 0,
      extraLifeAmount: extraLife.extraLifeAmount,
      consumable: false,
    };
  }
  return undefined;
}

// ============================================================================
// Dynamic Store Product Details (Populated Exclusively by Google Play Billing)
// ============================================================================

export interface GooglePlayStoreProduct {
  readonly productId: GooglePlayGoldPackId;
  readonly name: string;
  readonly goldAmount: number;
  readonly badge?: string;
  readonly defaultPriceLabel?: string;
  readonly description: string;
  /** Localized real-money price string returned by Google Play (null when unavailable) */
  readonly formattedPrice: string | null;
  /** ISO-4217 currency code returned by Google Play (e.g., TRY, USD, EUR) */
  readonly priceCurrencyCode: string | null;
  /** Price in micro-units returned by Google Play */
  readonly priceAmountMicros: number | null;
  /** True only when live Google Play Billing returned valid offer details on Android */
  readonly availableForPurchase: boolean;
}

export interface NativeProductDetailsItem {
  readonly productId: string;
  readonly title?: string;
  readonly description?: string;
  readonly formattedPrice?: string;
  readonly priceCurrencyCode?: string;
  readonly priceAmountMicros?: number;
}

export type NativePurchaseState = 'PURCHASED' | 'PENDING' | 'UNSPECIFIED';

export interface NativePlayPurchase {
  readonly productId: string;
  readonly purchaseToken: string;
  readonly orderId?: string;
  readonly purchaseTimeMs?: number;
  readonly purchaseState: NativePurchaseState;
  readonly acknowledged?: boolean;
  readonly packageName?: string;
}

export interface NativeLaunchPurchaseResult {
  readonly outcome: 'purchased' | 'pending' | 'canceled' | 'already_owned' | 'error';
  readonly responseCode: number;
  readonly debugMessage?: string;
  readonly purchase?: NativePlayPurchase;
}

export interface NativeBillingAvailabilityResult {
  readonly available: boolean;
  readonly billingLibraryVersion: string;
  readonly packageName: string;
  readonly reason?: string;
}

export interface GooglePlayCrystalStoreProduct {
  readonly productId: GooglePlayCrystalPackId;
  readonly name: string;
  readonly crystalAmount: number;
  readonly badge?: string;
  readonly defaultPriceLabel?: string;
  readonly description: string;
  readonly formattedPrice: string | null;
  readonly priceCurrencyCode: string | null;
  readonly priceAmountMicros: number | null;
  readonly availableForPurchase: boolean;
}

export interface GooglePlayExtraLifeStoreProduct {
  readonly productId: GooglePlayExtraLifeTierId;
  readonly tierIndex: number;
  readonly name: string;
  readonly description: string;
  readonly currentCapacityLabel: string;
  readonly nextCapacityLabel: string;
  readonly formattedPrice: string | null;
  readonly priceCurrencyCode: string | null;
  readonly priceAmountMicros: number | null;
  readonly availableForPurchase: boolean;
  readonly isMaxed: boolean;
}

export interface GooglePlayPhoenixStoreProduct {
  readonly productId: GooglePlayPhoenixProductId;
  readonly name: string;
  readonly badgeLabel: string;
  readonly tagline: string;
  readonly bonusGoldAmount: number;
  readonly bonusCrystalAmount: number;
  readonly bonusEachAbilityQty: number;
  /** Live localized price returned by Google Play Billing when connected, or null */
  readonly formattedPrice: string | null;
  /** Configurable default display price shown on offer card when store price hasn't loaded */
  readonly displayPrice: string;
  readonly priceSource: 'google_play' | 'configured_default';
  readonly priceCurrencyCode: string | null;
  readonly priceAmountMicros: number | null;
  readonly availableForPurchase: boolean;
  readonly owned: boolean;
}

export interface GooglePlayDragonPriceOffer {
  readonly productId: GooglePlayDragonProductId;
  readonly name: string;
  readonly formattedPrice: string | null;
  readonly displayPrice: string;
  readonly priceSource: 'google_play' | 'configured_default';
  readonly priceCurrencyCode: string | null;
  readonly priceAmountMicros: number | null;
  readonly availableForPurchase: boolean;
}

export interface GooglePlayDragonStarterStoreProduct extends GooglePlayDragonPriceOffer {
  readonly productId: GooglePlayDragonStarterProductId;
  readonly bonusGoldAmount: number;
  readonly bonusCrystalAmount: number;
  readonly bonusEachAbilityQty: number;
  readonly owned: boolean;
}

export interface GooglePlayDragonSingleUpgradeStoreProduct extends GooglePlayDragonPriceOffer {
  readonly productId: GooglePlayDragonSingleUpgradeProductId;
  readonly fromLevel: 1 | 2 | 3 | 4;
  readonly toLevel: DragonUpgradeStage;
  readonly targetStageName: string;
  readonly targetAttackTitle: string;
  readonly bonusGoldAmount: number;
  readonly bonusCrystalAmount: number;
}

export interface GooglePlayDragonFullEvolutionStoreProduct extends GooglePlayDragonPriceOffer {
  readonly productId: GooglePlayDragonFullEvolutionProductId;
  readonly fromLevel: 1 | 2 | 3;
  readonly targetLevel: 5;
  readonly remainingStages: readonly DragonUpgradeStage[];
  readonly originalSumLabel: string;
  readonly discountPercent: number;
  readonly totalBonusGold: number;
  readonly totalBonusDiamonds: number;
}

export interface GooglePlayDragonStoreCatalog {
  readonly owned: boolean;
  readonly currentLevel: 0 | DragonEvolutionLevel;
  readonly isMaxLevel: boolean;
  readonly starterPack: GooglePlayDragonStarterStoreProduct;
  readonly nextSingleUpgrade: GooglePlayDragonSingleUpgradeStoreProduct | null;
  readonly fullEvolutionPack: GooglePlayDragonFullEvolutionStoreProduct | null;
}

export interface GooglePlayBillingNativeBridge {
  getBillingAvailability(): Promise<NativeBillingAvailabilityResult>;
  queryProducts(options: {
    readonly productIds: readonly string[];
  }): Promise<{ readonly products: readonly NativeProductDetailsItem[] }>;
  launchPurchase(options: {
    readonly productId: string;
    readonly obfuscatedAccountId?: string;
  }): Promise<NativeLaunchPurchaseResult>;
  queryPurchases(): Promise<{ readonly purchases: readonly NativePlayPurchase[] }>;
  consumePurchase(options: {
    readonly purchaseToken: string;
  }): Promise<{ readonly consumed: boolean; readonly responseCode: number }>;
  acknowledgePurchase?(options: {
    readonly purchaseToken: string;
  }): Promise<{ readonly acknowledged: boolean; readonly responseCode: number }>;
}

const NativeGooglePlayBillingPlugin = registerPlugin<GooglePlayBillingNativeBridge>(
  'GooglePlayBilling'
);

/**
 * Returns true ONLY inside the native Android Capacitor runtime distributed via Google Play.
 * Web previews and desktop browsers always return false.
 */
export function isGooglePlayAndroidRuntime(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function getNativeGooglePlayBridge(): GooglePlayBillingNativeBridge | null {
  if (!isGooglePlayAndroidRuntime()) return null;
  return NativeGooglePlayBillingPlugin;
}

export function mergeCatalogWithStoreProducts(
  nativeProducts: readonly NativeProductDetailsItem[],
  isAndroidPlayAvailable: boolean
): readonly GooglePlayStoreProduct[] {
  const byId = new Map<string, NativeProductDetailsItem>();
  for (const item of nativeProducts) {
    if (item && typeof item.productId === 'string') {
      byId.set(item.productId, item);
    }
  }

  return GOOGLE_PLAY_GOLD_PACKS.map((def) => {
    const storeItem = byId.get(def.productId);
    const formattedPrice =
      isAndroidPlayAvailable &&
      typeof storeItem?.formattedPrice === 'string' &&
      storeItem.formattedPrice.trim().length > 0
        ? storeItem.formattedPrice.trim()
        : null;
    const priceCurrencyCode =
      formattedPrice &&
      typeof storeItem?.priceCurrencyCode === 'string' &&
      storeItem.priceCurrencyCode.trim().length > 0
        ? storeItem.priceCurrencyCode.trim()
        : null;
    const priceAmountMicros =
      formattedPrice &&
      typeof storeItem?.priceAmountMicros === 'number' &&
      Number.isFinite(storeItem.priceAmountMicros)
        ? storeItem.priceAmountMicros
        : null;

    return {
      productId: def.productId,
      name: def.name,
      goldAmount: def.goldAmount,
      badge: def.badge,
      defaultPriceLabel: def.defaultPriceLabel,
      description: def.description,
      formattedPrice,
      priceCurrencyCode,
      priceAmountMicros,
      availableForPurchase: Boolean(isAndroidPlayAvailable && formattedPrice),
    };
  });
}

export function mergeCrystalStoreProducts(
  nativeProducts: readonly NativeProductDetailsItem[],
  isAndroidPlayAvailable: boolean
): readonly GooglePlayCrystalStoreProduct[] {
  const byId = new Map<string, NativeProductDetailsItem>();
  for (const item of nativeProducts) {
    if (item && typeof item.productId === 'string') {
      byId.set(item.productId, item);
    }
  }
  return GOOGLE_PLAY_CRYSTAL_PACKS.map((def) => {
    const storeItem = byId.get(def.productId);
    const formattedPrice =
      isAndroidPlayAvailable &&
      typeof storeItem?.formattedPrice === 'string' &&
      storeItem.formattedPrice.trim().length > 0
        ? storeItem.formattedPrice.trim()
        : null;
    const priceCurrencyCode =
      formattedPrice &&
      typeof storeItem?.priceCurrencyCode === 'string' &&
      storeItem.priceCurrencyCode.trim().length > 0
        ? storeItem.priceCurrencyCode.trim()
        : null;
    const priceAmountMicros =
      formattedPrice &&
      typeof storeItem?.priceAmountMicros === 'number' &&
      Number.isFinite(storeItem.priceAmountMicros)
        ? storeItem.priceAmountMicros
        : null;

    return {
      productId: def.productId,
      name: def.name,
      crystalAmount: def.crystalAmount,
      badge: def.badge,
      defaultPriceLabel: def.defaultPriceLabel,
      description: def.description,
      formattedPrice,
      priceCurrencyCode,
      priceAmountMicros,
      availableForPurchase: Boolean(isAndroidPlayAvailable && formattedPrice),
    };
  });
}

export function getNextExtraLifeStoreProduct(
  extraLifeState: PermanentExtraLifeState,
  nativeProducts: readonly NativeProductDetailsItem[],
  isAndroidPlayAvailable: boolean
): GooglePlayExtraLifeStoreProduct {
  const ownedCount = extraLifeState.purchasedPackCount;
  const currentDisplay = formatLifeCapacityDisplay(ownedCount);
  const nextTier = GOOGLE_PLAY_EXTRA_LIFE_TIERS.find(
    (t) => !extraLifeState.ownedTierProductIds.includes(t.productId)
  );
  if (!nextTier || ownedCount >= GOOGLE_PLAY_EXTRA_LIFE_TIERS.length) {
    const lastTier = GOOGLE_PLAY_EXTRA_LIFE_TIERS[GOOGLE_PLAY_EXTRA_LIFE_TIERS.length - 1];
    return {
      productId: lastTier.productId,
      tierIndex: lastTier.tierIndex,
      name: 'Kalıcı +1 Can Paketi',
      description: 'Maksimum kalıcı can kapasitesine ulaşıldı.',
      currentCapacityLabel: currentDisplay.summaryLabel,
      nextCapacityLabel: currentDisplay.summaryLabel,
      formattedPrice: null,
      priceCurrencyCode: null,
      priceAmountMicros: null,
      availableForPurchase: false,
      isMaxed: true,
    };
  }

  const nextDisplay = formatLifeCapacityDisplay(ownedCount + 1);
  const storeItem = nativeProducts.find((item) => item?.productId === nextTier.productId);
  const formattedPrice =
    isAndroidPlayAvailable &&
    typeof storeItem?.formattedPrice === 'string' &&
    storeItem.formattedPrice.trim().length > 0
      ? storeItem.formattedPrice.trim()
      : null;
  const priceCurrencyCode =
    formattedPrice &&
    typeof storeItem?.priceCurrencyCode === 'string' &&
    storeItem.priceCurrencyCode.trim().length > 0
      ? storeItem.priceCurrencyCode.trim()
      : null;
  const priceAmountMicros =
    formattedPrice &&
    typeof storeItem?.priceAmountMicros === 'number' &&
    Number.isFinite(storeItem.priceAmountMicros)
      ? storeItem.priceAmountMicros
      : null;

  return {
    productId: nextTier.productId,
    tierIndex: nextTier.tierIndex,
    name: 'Kalıcı +1 Can Paketi',
    description: `Maksimum can kapasiteni kalıcı olarak +1 artırır (${currentDisplay.summaryLabel} → ${nextDisplay.summaryLabel}).`,
    currentCapacityLabel: currentDisplay.summaryLabel,
    nextCapacityLabel: nextDisplay.summaryLabel,
    formattedPrice,
    priceCurrencyCode,
    priceAmountMicros,
    availableForPurchase: Boolean(isAndroidPlayAvailable && formattedPrice),
    isMaxed: false,
  };
}

export function mergePhoenixStoreProduct(
  nativeProducts: readonly NativeProductDetailsItem[],
  isAndroidPlayAvailable: boolean,
  isOwned: boolean,
  configuredDefaultPrice?: string
): GooglePlayPhoenixStoreProduct {
  const storeItem = nativeProducts.find(
    (item) => item?.productId === GOOGLE_PLAY_PHOENIX_PRODUCT_ID
  );
  const formattedPrice =
    isAndroidPlayAvailable &&
    typeof storeItem?.formattedPrice === 'string' &&
    storeItem.formattedPrice.trim().length > 0
      ? storeItem.formattedPrice.trim()
      : null;
  const priceCurrencyCode =
    formattedPrice &&
    typeof storeItem?.priceCurrencyCode === 'string' &&
    storeItem.priceCurrencyCode.trim().length > 0
      ? storeItem.priceCurrencyCode.trim()
      : null;
  const priceAmountMicros =
    formattedPrice &&
    typeof storeItem?.priceAmountMicros === 'number' &&
    Number.isFinite(storeItem.priceAmountMicros)
      ? storeItem.priceAmountMicros
      : null;
  const fallbackPrice =
    configuredDefaultPrice?.trim() || GOOGLE_PLAY_PHOENIX_PACK.configuredDefaultPriceSymbol;

  return {
    productId: GOOGLE_PLAY_PHOENIX_PACK.productId,
    name: GOOGLE_PLAY_PHOENIX_PACK.name,
    badgeLabel: GOOGLE_PLAY_PHOENIX_PACK.badgeLabel,
    tagline: GOOGLE_PLAY_PHOENIX_PACK.tagline,
    bonusGoldAmount: GOOGLE_PLAY_PHOENIX_PACK.bonusGoldAmount,
    bonusCrystalAmount: GOOGLE_PLAY_PHOENIX_PACK.bonusCrystalAmount,
    bonusEachAbilityQty: GOOGLE_PLAY_PHOENIX_PACK.bonusEachAbilityQty,
    formattedPrice,
    displayPrice: formattedPrice ?? fallbackPrice,
    priceSource: formattedPrice ? 'google_play' : 'configured_default',
    priceCurrencyCode,
    priceAmountMicros,
    availableForPurchase: Boolean(isAndroidPlayAvailable && formattedPrice && !isOwned),
    owned: isOwned,
  };
}

function resolveNativePriceFields(
  nativeProducts: readonly NativeProductDetailsItem[],
  productId: string,
  isAndroidPlayAvailable: boolean,
  configuredFallback: string
): {
  readonly formattedPrice: string | null;
  readonly displayPrice: string;
  readonly priceSource: 'google_play' | 'configured_default';
  readonly priceCurrencyCode: string | null;
  readonly priceAmountMicros: number | null;
} {
  const storeItem = nativeProducts.find((item) => item?.productId === productId);
  const formattedPrice =
    isAndroidPlayAvailable &&
    typeof storeItem?.formattedPrice === 'string' &&
    storeItem.formattedPrice.trim().length > 0
      ? storeItem.formattedPrice.trim()
      : null;
  const priceCurrencyCode =
    formattedPrice &&
    typeof storeItem?.priceCurrencyCode === 'string' &&
    storeItem.priceCurrencyCode.trim().length > 0
      ? storeItem.priceCurrencyCode.trim()
      : null;
  const priceAmountMicros =
    formattedPrice &&
    typeof storeItem?.priceAmountMicros === 'number' &&
    Number.isFinite(storeItem.priceAmountMicros)
      ? storeItem.priceAmountMicros
      : null;

  return {
    formattedPrice,
    displayPrice: formattedPrice ?? configuredFallback,
    priceSource: formattedPrice ? 'google_play' : 'configured_default',
    priceCurrencyCode,
    priceAmountMicros,
  };
}

/**
 * Merges live Google Play localized prices with centralized Dragon Starter Pack,
 * next sequential Single Evolution upgrade, and dynamic remaining-stages Tam Gelişim Paketi.
 */
export function mergeDragonStoreProducts(
  nativeProducts: readonly NativeProductDetailsItem[],
  isAndroidPlayAvailable: boolean,
  isOwned: boolean,
  currentDragonLevel: number
): GooglePlayDragonStoreCatalog {
  const safeLevel: 0 | DragonEvolutionLevel = isOwned
    ? (Math.max(1, Math.min(DRAGON_MAX_EVOLUTION_LEVEL, Math.floor(currentDragonLevel || 1))) as DragonEvolutionLevel)
    : 0;
  const isMaxLevel = isOwned && safeLevel >= DRAGON_MAX_EVOLUTION_LEVEL;

  const starterPrice = resolveNativePriceFields(
    nativeProducts,
    GOOGLE_PLAY_DRAGON_STARTER_PRODUCT_ID,
    isAndroidPlayAvailable,
    GOOGLE_PLAY_DRAGON_STARTER_PACK.configuredDefaultPriceLabel
  );

  const starterPack: GooglePlayDragonStarterStoreProduct = {
    productId: GOOGLE_PLAY_DRAGON_STARTER_PRODUCT_ID,
    name: GOOGLE_PLAY_DRAGON_STARTER_PACK.name,
    bonusGoldAmount: GOOGLE_PLAY_DRAGON_STARTER_PACK.bonusGoldAmount,
    bonusCrystalAmount: GOOGLE_PLAY_DRAGON_STARTER_PACK.bonusCrystalAmount,
    bonusEachAbilityQty: GOOGLE_PLAY_DRAGON_STARTER_PACK.bonusEachAbilityQty,
    ...starterPrice,
    availableForPurchase: Boolean(isAndroidPlayAvailable && starterPrice.formattedPrice && !isOwned),
    owned: isOwned,
  };

  const singleSpec = isOwned ? getDragonNextSingleUpgrade(safeLevel) : null;
  const nextSingleUpgrade: GooglePlayDragonSingleUpgradeStoreProduct | null = singleSpec
    ? (() => {
        const price = resolveNativePriceFields(
          nativeProducts,
          singleSpec.productId,
          isAndroidPlayAvailable,
          singleSpec.defaultTargetPriceTry
        );
        const targetStage = getDragonEvolutionStage(singleSpec.toLevel);
        return {
          productId: singleSpec.productId,
          name: singleSpec.name,
          fromLevel: singleSpec.fromLevel,
          toLevel: singleSpec.toLevel,
          targetStageName: targetStage.name,
          targetAttackTitle: targetStage.attackTitle,
          bonusGoldAmount: singleSpec.bonusGold,
          bonusCrystalAmount: singleSpec.bonusDiamonds,
          ...price,
          availableForPurchase: Boolean(isAndroidPlayAvailable && price.formattedPrice),
        };
      })()
    : null;

  const fullSpec = isOwned ? getDragonFullEvolutionOffer(safeLevel) : null;
  const fullEvolutionPack: GooglePlayDragonFullEvolutionStoreProduct | null = fullSpec
    ? (() => {
        const price = resolveNativePriceFields(
          nativeProducts,
          fullSpec.productId,
          isAndroidPlayAvailable,
          fullSpec.defaultTargetPriceTry
        );
        return {
          productId: fullSpec.productId,
          name: fullSpec.name,
          fromLevel: fullSpec.fromLevel,
          targetLevel: fullSpec.targetLevel,
          remainingStages: fullSpec.remainingStages,
          originalSumLabel: fullSpec.originalSumTry,
          discountPercent: fullSpec.discountPercent,
          totalBonusGold: fullSpec.totalBonusGold,
          totalBonusDiamonds: fullSpec.totalBonusDiamonds,
          ...price,
          availableForPurchase: Boolean(isAndroidPlayAvailable && price.formattedPrice),
        };
      })()
    : null;

  return {
    owned: isOwned,
    currentLevel: safeLevel,
    isMaxLevel,
    starterPack,
    nextSingleUpgrade,
    fullEvolutionPack,
  };
}

// ============================================================================
// Server Verification Contracts (Client Never Self-Grants Currency/Upgrades)
// ============================================================================

export type ServerVerificationStatus =
  | 'verified'
  | 'already_granted'
  | 'pending'
  | 'canceled'
  | 'refunded'
  | 'voided'
  | 'invalid'
  | 'unconfigured';

export interface ServerVerifyPurchaseRequest {
  readonly productId: string;
  readonly purchaseToken: string;
  readonly orderId?: string;
  readonly packageName: string;
  readonly playerUid?: string;
}

export interface ServerVerifyPurchaseResponse {
  readonly ok: boolean;
  readonly status: ServerVerificationStatus;
  readonly code?: string;
  readonly message: string;
  readonly productId?: GooglePlayProductId;
  readonly orderId?: string;
  readonly transactionKey?: string;
  readonly goldGranted: number;
  readonly crystalsGranted?: number;
  readonly abilityGrants?: Readonly<Partial<Record<AbilityId, number>>>;
  readonly permanentExtraLivesGranted?: number;
  readonly phoenixHelperUnlocked?: boolean;
  readonly dragonHelperUnlocked?: boolean;
  readonly dragonTargetLevel?: DragonEvolutionLevel;
  readonly dragonStagesGranted?: readonly DragonUpgradeStage[];
  readonly alreadyGranted: boolean;
  readonly shouldConsume: boolean;
  readonly shouldAcknowledge?: boolean;
  readonly verifiedAtMs?: number;
  readonly verificationSource?: 'google_play_developer_api' | 'google_play_test_verifier';
}

export interface ServerBillingStatusResponse {
  readonly ok: boolean;
  readonly verificationConfigured: boolean;
  readonly packageName: string;
  readonly mode: 'google_play_developer_api' | 'unconfigured';
  readonly message: string;
}

export interface BillingServerClient {
  getStatus(): Promise<ServerBillingStatusResponse>;
  verifyPurchase(
    payload: ServerVerifyPurchaseRequest,
    authToken?: string
  ): Promise<ServerVerifyPurchaseResponse>;
}

function resolveApiUrl(path: string): string {
  const configuredBase =
    typeof import.meta !== 'undefined' &&
    typeof (import.meta as { env?: Record<string, string | undefined> }).env
      ?.VITE_API_BASE_URL === 'string'
      ? (import.meta as { env?: Record<string, string | undefined> }).env!.VITE_API_BASE_URL!.trim()
      : '';
  if (!configuredBase || !/^https?:\/\//i.test(configuredBase)) return path;
  return `${configuredBase.replace(/\/+$/, '')}${path}`;
}

export function createHttpBillingServerClient(
  fetchImpl: typeof fetch = fetch
): BillingServerClient {
  return {
    async getStatus(): Promise<ServerBillingStatusResponse> {
      try {
        const res = await fetchImpl(resolveApiUrl('/api/billing/google-play/status'), {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        const data = (await res.json()) as Partial<ServerBillingStatusResponse>;
        return {
          ok: Boolean(data.ok),
          verificationConfigured: Boolean(data.verificationConfigured),
          packageName:
            typeof data.packageName === 'string'
              ? data.packageName
              : GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
          mode:
            data.mode === 'google_play_developer_api'
              ? 'google_play_developer_api'
              : 'unconfigured',
          message:
            typeof data.message === 'string'
              ? data.message
              : 'Google Play doğrulama sunucusu durumu alınamadı.',
        };
      } catch {
        return {
          ok: false,
          verificationConfigured: false,
          packageName: GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
          mode: 'unconfigured',
          message: 'Sunucu doğrulama servisine ulaşılamadı.',
        };
      }
    },

    async verifyPurchase(
      payload: ServerVerifyPurchaseRequest,
      authToken?: string
    ): Promise<ServerVerifyPurchaseResponse> {
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        };
        if (authToken && authToken.trim().length > 0) {
          headers.Authorization = `Bearer ${authToken.trim()}`;
        }
        const res = await fetchImpl(resolveApiUrl('/api/billing/google-play/verify'), {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as Partial<ServerVerifyPurchaseResponse>;
        return {
          ok: Boolean(data.ok),
          status: data.status ?? 'invalid',
          code: data.code,
          message:
            typeof data.message === 'string'
              ? data.message
              : 'Satın alma sunucu tarafından doğrulanamadı.',
          productId: data.productId,
          orderId: data.orderId,
          transactionKey: data.transactionKey,
          goldGranted:
            typeof data.goldGranted === 'number' && Number.isFinite(data.goldGranted)
              ? Math.max(0, Math.floor(data.goldGranted))
              : 0,
          crystalsGranted:
            typeof data.crystalsGranted === 'number' && Number.isFinite(data.crystalsGranted)
              ? Math.max(0, Math.floor(data.crystalsGranted))
              : 0,
          abilityGrants:
            data.abilityGrants && typeof data.abilityGrants === 'object'
              ? (data.abilityGrants as Readonly<Partial<Record<AbilityId, number>>>)
              : undefined,
          permanentExtraLivesGranted:
            typeof data.permanentExtraLivesGranted === 'number' &&
            Number.isFinite(data.permanentExtraLivesGranted)
              ? Math.max(0, Math.floor(data.permanentExtraLivesGranted))
              : 0,
          phoenixHelperUnlocked: Boolean(data.phoenixHelperUnlocked),
          dragonHelperUnlocked: Boolean(data.dragonHelperUnlocked),
          dragonTargetLevel:
            typeof data.dragonTargetLevel === 'number' &&
            data.dragonTargetLevel >= 1 &&
            data.dragonTargetLevel <= 5
              ? (Math.floor(data.dragonTargetLevel) as DragonEvolutionLevel)
              : undefined,
          dragonStagesGranted: Array.isArray(data.dragonStagesGranted)
            ? data.dragonStagesGranted.filter(
                (s): s is DragonUpgradeStage => s === 2 || s === 3 || s === 4 || s === 5
              )
            : undefined,
          alreadyGranted: Boolean(data.alreadyGranted),
          shouldConsume: Boolean(data.shouldConsume),
          shouldAcknowledge: Boolean(data.shouldAcknowledge),
          verifiedAtMs: data.verifiedAtMs,
          verificationSource: data.verificationSource,
        };
      } catch {
        return {
          ok: false,
          status: 'unconfigured',
          code: 'NETWORK_ERROR',
          message:
            'Doğrulama sunucusuna bağlanılamadı. İşleminiz kaybolmadı — bağlantı sağlandığında "Geri Yükle ve Doğrula" ile tamamlanabilir.',
          goldGranted: 0,
          crystalsGranted: 0,
          permanentExtraLivesGranted: 0,
          alreadyGranted: false,
          shouldConsume: false,
          shouldAcknowledge: false,
        };
      }
    },
  };
}

// ============================================================================
// Persistent Client Purchase Records & Pending Reconciliation Queue
// ============================================================================

export type ClientPurchaseRecordStatus =
  | 'pending'
  | 'verified_credited'
  | 'canceled'
  | 'refunded'
  | 'voided'
  | 'invalid'
  | 'awaiting_server_verification';

export interface ClientPurchaseRecord {
  readonly id: string;
  readonly productId: GooglePlayProductId;
  readonly packName: string;
  readonly goldAmount: number;
  readonly crystalAmount?: number;
  readonly extraLifeAmount?: number;
  readonly formattedPrice: string | null;
  readonly currencyCode: string | null;
  readonly orderId: string | null;
  readonly transactionKey: string | null;
  readonly status: ClientPurchaseRecordStatus;
  readonly consumed: boolean;
  readonly createdAtMs: number;
  readonly updatedAtMs: number;
  readonly verifiedAtMs: number | null;
  readonly message: string;
}

export interface PendingTokenEntry {
  readonly productId: GooglePlayProductId;
  readonly purchaseToken: string;
  readonly orderId: string | null;
  readonly formattedPrice: string | null;
  readonly currencyCode: string | null;
  readonly recordedAtMs: number;
}

export interface GooglePlayPurchaseLedgerState {
  readonly version: 1;
  readonly records: readonly ClientPurchaseRecord[];
  /** Unfinalized tokens kept solely until server verifies & Play consumes them */
  readonly pendingTokens: readonly PendingTokenEntry[];
  readonly lastReconciledAtMs: number | null;
}

export function createInitialPurchaseLedgerState(): GooglePlayPurchaseLedgerState {
  return {
    version: 1,
    records: [],
    pendingTokens: [],
    lastReconciledAtMs: null,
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

export function loadGooglePlayPurchaseLedger(
  storage?: WalletStorageLike | null
): GooglePlayPurchaseLedgerState {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return createInitialPurchaseLedgerState();
  try {
    const raw = store.getItem(GOOGLE_PLAY_PURCHASE_LEDGER_KEY);
    if (!raw) return createInitialPurchaseLedgerState();
    const parsed = JSON.parse(raw) as Partial<GooglePlayPurchaseLedgerState>;
    if (!parsed || typeof parsed !== 'object') return createInitialPurchaseLedgerState();

    const records = Array.isArray(parsed.records)
      ? parsed.records
          .filter(
            (r): r is ClientPurchaseRecord =>
              Boolean(r) &&
              typeof r.id === 'string' &&
              typeof r.productId === 'string' &&
              Boolean(getGooglePlayProduct(r.productId))
          )
          .slice(0, MAX_CLIENT_PURCHASE_RECORDS)
      : [];

    const pendingTokens = Array.isArray(parsed.pendingTokens)
      ? parsed.pendingTokens
          .filter(
            (p): p is PendingTokenEntry =>
              Boolean(p) &&
              typeof p.purchaseToken === 'string' &&
              p.purchaseToken.trim().length > 0 &&
              typeof p.productId === 'string' &&
              Boolean(getGooglePlayProduct(p.productId))
          )
          .slice(0, 20)
      : [];

    return {
      version: 1,
      records,
      pendingTokens,
      lastReconciledAtMs:
        typeof parsed.lastReconciledAtMs === 'number' && Number.isFinite(parsed.lastReconciledAtMs)
          ? parsed.lastReconciledAtMs
          : null,
    };
  } catch {
    return createInitialPurchaseLedgerState();
  }
}

export function saveGooglePlayPurchaseLedger(
  state: GooglePlayPurchaseLedgerState,
  storage?: WalletStorageLike | null
): boolean {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return false;
  try {
    store.setItem(GOOGLE_PLAY_PURCHASE_LEDGER_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** Deterministic non-cryptographic short fingerprint for client display IDs only (server uses SHA-256) */
export function buildClientRecordId(productId: string, tokenOrOrder: string): string {
  let hash = 2166136261;
  const input = `${productId}:${tokenOrOrder}`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `gp_rec_${(hash >>> 0).toString(16)}`;
}

function upsertPurchaseRecord(
  ledger: GooglePlayPurchaseLedgerState,
  nextRecord: ClientPurchaseRecord,
  options?: {
    readonly keepPendingToken?: PendingTokenEntry | null;
    readonly removePendingToken?: string | null;
    readonly reconciledAtMs?: number;
  }
): GooglePlayPurchaseLedgerState {
  const existingIdx = ledger.records.findIndex(
    (r) =>
      r.id === nextRecord.id ||
      (nextRecord.transactionKey && r.transactionKey === nextRecord.transactionKey) ||
      (nextRecord.orderId && r.orderId === nextRecord.orderId)
  );

  let nextRecords: ClientPurchaseRecord[];
  if (existingIdx >= 0) {
    const existing = ledger.records[existingIdx];
    const merged: ClientPurchaseRecord = {
      ...existing,
      ...nextRecord,
      createdAtMs: existing.createdAtMs,
      verifiedAtMs: nextRecord.verifiedAtMs ?? existing.verifiedAtMs,
      consumed: existing.consumed || nextRecord.consumed,
    };
    nextRecords = [
      merged,
      ...ledger.records.filter((_, idx) => idx !== existingIdx),
    ].slice(0, MAX_CLIENT_PURCHASE_RECORDS);
  } else {
    nextRecords = [nextRecord, ...ledger.records].slice(0, MAX_CLIENT_PURCHASE_RECORDS);
  }

  let nextPending = [...ledger.pendingTokens];
  if (options?.removePendingToken) {
    nextPending = nextPending.filter((p) => p.purchaseToken !== options.removePendingToken);
  }
  if (options?.keepPendingToken) {
    const pt = options.keepPendingToken;
    const idx = nextPending.findIndex((p) => p.purchaseToken === pt.purchaseToken);
    if (idx >= 0) {
      nextPending[idx] = pt;
    } else {
      nextPending = [pt, ...nextPending].slice(0, 20);
    }
  }

  return {
    version: 1,
    records: nextRecords,
    pendingTokens: nextPending,
    lastReconciledAtMs: options?.reconciledAtMs ?? ledger.lastReconciledAtMs,
  };
}

// ============================================================================
// End-to-End Purchase & Restore Orchestration (Strict Server-Verified Grant)
// ============================================================================

export interface GooglePlayPurchaseExecutionOutcome {
  readonly ok: boolean;
  readonly status:
    | 'credited'
    | 'already_credited'
    | 'pending'
    | 'canceled'
    | 'refunded'
    | 'voided'
    | 'invalid'
    | 'blocked_non_android'
    | 'blocked_admin_test'
    | 'server_unconfigured'
    | 'error';
  readonly goldAdded: number;
  readonly crystalsAdded?: number;
  readonly abilitiesAdded?: Readonly<Partial<Record<AbilityId, number>>>;
  readonly extraLivesAdded?: number;
  readonly phoenixHelperUnlocked?: boolean;
  readonly dragonHelperUnlocked?: boolean;
  readonly dragonNewLevel?: DragonEvolutionLevel;
  readonly message: string;
  readonly wallet: GoldWalletState;
  readonly crystalWallet?: SwampCrystalWalletState;
  readonly permanentExtraLife?: PermanentExtraLifeState;
  readonly ledger: GooglePlayPurchaseLedgerState;
}

export interface VerifySinglePurchaseDependencies {
  readonly bridge: GooglePlayBillingNativeBridge;
  readonly serverClient: BillingServerClient;
  readonly wallet: GoldWalletState;
  readonly crystalWallet?: SwampCrystalWalletState;
  readonly permanentExtraLife?: PermanentExtraLifeState;
  readonly ledger: GooglePlayPurchaseLedgerState;
  readonly isAdminTest?: boolean;
  readonly playerUid?: string;
  readonly authToken?: string;
  readonly nowMs?: number;
}

/**
 * Verifies a single native Google Play purchase strictly through the server
 * before crediting gold, crystals, or permanent +1 life entitlements.
 */
export async function verifyAndSettleNativePurchase(
  purchase: NativePlayPurchase,
  priceMeta: { readonly formattedPrice: string | null; readonly currencyCode: string | null },
  deps: VerifySinglePurchaseDependencies
): Promise<GooglePlayPurchaseExecutionOutcome> {
  const nowMs = deps.nowMs ?? Date.now();
  if (deps.isAdminTest) {
    return {
      ok: false,
      status: 'blocked_admin_test',
      goldAdded: 0,
      crystalsAdded: 0,
      extraLivesAdded: 0,
      message: 'Admin Test Modu aktifken gerçek para satın alma işlemi uygulanmaz.',
      wallet: deps.wallet,
      crystalWallet: deps.crystalWallet,
      permanentExtraLife: deps.permanentExtraLife,
      ledger: deps.ledger,
    };
  }

  const pack = getGooglePlayProduct(purchase.productId);
  if (!pack || !purchase.purchaseToken || purchase.purchaseToken.trim().length < 6) {
    return {
      ok: false,
      status: 'invalid',
      goldAdded: 0,
      crystalsAdded: 0,
      extraLivesAdded: 0,
      message: 'Geçersiz ürün veya satın alma belirteci.',
      wallet: deps.wallet,
      crystalWallet: deps.crystalWallet,
      permanentExtraLife: deps.permanentExtraLife,
      ledger: deps.ledger,
    };
  }

  const recId = buildClientRecordId(pack.productId, purchase.purchaseToken);

  // Pending purchase reported directly by Google Play Billing -> NEVER grant gold yet!
  if (purchase.purchaseState === 'PENDING') {
    const pendingLedger = upsertPurchaseRecord(
      deps.ledger,
      {
        id: recId,
        productId: pack.productId,
        packName: pack.name,
        goldAmount: pack.goldAmount,
        formattedPrice: priceMeta.formattedPrice,
        currencyCode: priceMeta.currencyCode,
        orderId: purchase.orderId ?? null,
        transactionKey: null,
        status: 'pending',
        consumed: false,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        verifiedAtMs: null,
        message: 'Ödeme Google Play tarafından bekleniyor. Onaylandığında altın eklenecektir.',
      },
      {
        keepPendingToken: {
          productId: pack.productId,
          purchaseToken: purchase.purchaseToken,
          orderId: purchase.orderId ?? null,
          formattedPrice: priceMeta.formattedPrice,
          currencyCode: priceMeta.currencyCode,
          recordedAtMs: nowMs,
        },
      }
    );

    return {
      ok: false,
      status: 'pending',
      goldAdded: 0,
      message:
        'Satın alma beklemede. Ödeme tamamlanana kadar altın eklenmez; onaylandığında hesabınıza otomatik yansıtılır.',
      wallet: deps.wallet,
      ledger: pendingLedger,
    };
  }

  // Send token to server for authoritative Google Play Developer API verification
  const serverResult = await deps.serverClient.verifyPurchase(
    {
      productId: pack.productId,
      purchaseToken: purchase.purchaseToken,
      orderId: purchase.orderId,
      packageName: purchase.packageName || GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
      playerUid: deps.playerUid,
    },
    deps.authToken
  );

  // Pending reported by Google Play server API (purchaseState === 2)
  if (serverResult.status === 'pending') {
    const pendingLedger = upsertPurchaseRecord(
      deps.ledger,
      {
        id: recId,
        productId: pack.productId,
        packName: pack.name,
        goldAmount: pack.goldAmount,
        formattedPrice: priceMeta.formattedPrice,
        currencyCode: priceMeta.currencyCode,
        orderId: serverResult.orderId ?? purchase.orderId ?? null,
        transactionKey: serverResult.transactionKey ?? null,
        status: 'pending',
        consumed: false,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        verifiedAtMs: null,
        message: serverResult.message,
      },
      {
        keepPendingToken: {
          productId: pack.productId,
          purchaseToken: purchase.purchaseToken,
          orderId: serverResult.orderId ?? purchase.orderId ?? null,
          formattedPrice: priceMeta.formattedPrice,
          currencyCode: priceMeta.currencyCode,
          recordedAtMs: nowMs,
        },
      }
    );
    return {
      ok: false,
      status: 'pending',
      goldAdded: 0,
      message: serverResult.message,
      wallet: deps.wallet,
      ledger: pendingLedger,
    };
  }

  // Server unconfigured or temporarily unreachable -> keep pending token safely, NEVER self-grant gold!
  if (serverResult.status === 'unconfigured') {
    const waitingLedger = upsertPurchaseRecord(
      deps.ledger,
      {
        id: recId,
        productId: pack.productId,
        packName: pack.name,
        goldAmount: pack.goldAmount,
        formattedPrice: priceMeta.formattedPrice,
        currencyCode: priceMeta.currencyCode,
        orderId: purchase.orderId ?? null,
        transactionKey: null,
        status: 'awaiting_server_verification',
        consumed: false,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        verifiedAtMs: null,
        message: serverResult.message,
      },
      {
        keepPendingToken: {
          productId: pack.productId,
          purchaseToken: purchase.purchaseToken,
          orderId: purchase.orderId ?? null,
          formattedPrice: priceMeta.formattedPrice,
          currencyCode: priceMeta.currencyCode,
          recordedAtMs: nowMs,
        },
      }
    );
    return {
      ok: false,
      status: 'server_unconfigured',
      goldAdded: 0,
      message: serverResult.message,
      wallet: deps.wallet,
      ledger: waitingLedger,
    };
  }

  // Canceled, Refunded, Voided, or Invalid -> zero gold granted, remove from pending queue
  if (
    serverResult.status === 'canceled' ||
    serverResult.status === 'refunded' ||
    serverResult.status === 'voided' ||
    serverResult.status === 'invalid' ||
    !serverResult.ok
  ) {
    const finalStatus: ClientPurchaseRecordStatus =
      serverResult.status === 'canceled'
        ? 'canceled'
        : serverResult.status === 'refunded'
        ? 'refunded'
        : serverResult.status === 'voided'
        ? 'voided'
        : 'invalid';

    const rejectedLedger = upsertPurchaseRecord(
      deps.ledger,
      {
        id: recId,
        productId: pack.productId,
        packName: pack.name,
        goldAmount: pack.goldAmount,
        formattedPrice: priceMeta.formattedPrice,
        currencyCode: priceMeta.currencyCode,
        orderId: serverResult.orderId ?? purchase.orderId ?? null,
        transactionKey: serverResult.transactionKey ?? null,
        status: finalStatus,
        consumed: false,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        verifiedAtMs: null,
        message: serverResult.message,
      },
      { removePendingToken: purchase.purchaseToken }
    );

    return {
      ok: false,
      status: finalStatus,
      goldAdded: 0,
      message: serverResult.message,
      wallet: deps.wallet,
      ledger: rejectedLedger,
    };
  }

  // Verified OR Already Granted by Server!
  const txKey = serverResult.transactionKey || `gp_purchase:${recId}`;
  let nextWallet = deps.wallet;
  let nextCrystalWallet = deps.crystalWallet;
  let nextExtraLife = deps.permanentExtraLife;
  let goldAdded = 0;
  let crystalsAdded = 0;
  let abilitiesAdded: Readonly<Partial<Record<AbilityId, number>>> = {};
  let extraLivesAdded = 0;
  let phoenixHelperUnlocked = false;
  let dragonHelperUnlocked = false;
  let dragonNewLevel: DragonEvolutionLevel | undefined;
  let wasAlreadyCredited = serverResult.alreadyGranted;

  const grantedGold = Math.max(0, Math.floor(serverResult.goldGranted || 0));
  const grantedCrystals = Math.max(0, Math.floor(serverResult.crystalsGranted || 0));
  const grantedExtraLives = Math.max(0, Math.floor(serverResult.permanentExtraLivesGranted || 0));
  const verifiedPhoenixUnlock =
    pack.kind === 'legendary_phoenix_helper' && Boolean(serverResult.phoenixHelperUnlocked);
  const verifiedDragonStarter =
    pack.kind === 'legendary_dragon_pack' && Boolean(serverResult.dragonHelperUnlocked);
  const verifiedDragonEvolution =
    (pack.kind === 'dragon_evolution' || pack.kind === 'dragon_full_evolution') &&
    Boolean(serverResult.dragonHelperUnlocked) &&
    typeof (serverResult.dragonTargetLevel ?? pack.targetDragonLevel) === 'number';

  if (verifiedPhoenixUnlock) {
    const phoenixOutcome = grantVerifiedPhoenixHelper(nextWallet, {
      transactionKey: txKey,
      bonusGoldAmount: grantedGold,
      bonusAbilityGrants: serverResult.abilityGrants,
      autoEquip: true,
      isAdminTest: false,
      timestampMs: serverResult.verifiedAtMs ?? nowMs,
      persist: false,
    });
    if (phoenixOutcome.ok) {
      nextWallet = phoenixOutcome.wallet;
      goldAdded = phoenixOutcome.bonusGoldAdded;
      abilitiesAdded = phoenixOutcome.bonusAbilitiesAdded;
      phoenixHelperUnlocked = true;
      if (phoenixOutcome.newlyUnlocked || phoenixOutcome.bonusGoldAdded > 0) {
        wasAlreadyCredited = false;
      } else {
        wasAlreadyCredited = true;
      }
    }
  } else if (verifiedDragonStarter) {
    const dragonOutcome = grantVerifiedDragonStarterPack(nextWallet, {
      transactionKey: txKey,
      bonusGoldAmount: grantedGold,
      bonusAbilityGrants: serverResult.abilityGrants,
      autoEquip: true,
      isAdminTest: false,
      timestampMs: serverResult.verifiedAtMs ?? nowMs,
      persist: false,
    });
    if (dragonOutcome.ok) {
      nextWallet = dragonOutcome.wallet;
      goldAdded = dragonOutcome.bonusGoldAdded;
      abilitiesAdded = dragonOutcome.bonusAbilitiesAdded;
      dragonHelperUnlocked = true;
      dragonNewLevel = dragonOutcome.dragonLevel;
      if (dragonOutcome.newlyUnlocked || dragonOutcome.bonusGoldAdded > 0) {
        wasAlreadyCredited = false;
      } else {
        wasAlreadyCredited = true;
      }
    }
  } else if (verifiedDragonEvolution) {
    const resolvedTarget = (serverResult.dragonTargetLevel ??
      pack.targetDragonLevel ??
      2) as DragonUpgradeStage;
    const authoritativeStages =
      Array.isArray(serverResult.dragonStagesGranted) && serverResult.dragonStagesGranted.length > 0
        ? serverResult.dragonStagesGranted
        : !serverResult.alreadyGranted && grantedGold > 0
        ? (pack.dragonStages ?? [resolvedTarget])
        : [];
    const evoOutcome = grantVerifiedDragonEvolution(nextWallet, {
      transactionKey: txKey,
      targetLevel: resolvedTarget,
      stages: authoritativeStages,
      allowGoldBonuses: !serverResult.alreadyGranted && grantedGold > 0,
      isAdminTest: false,
      timestampMs: serverResult.verifiedAtMs ?? nowMs,
      persist: false,
    });
    if (evoOutcome.ok) {
      nextWallet = evoOutcome.wallet;
      goldAdded = evoOutcome.bonusGoldAdded;
      dragonHelperUnlocked = true;
      dragonNewLevel = evoOutcome.newLevel;
      if (evoOutcome.newLevel > evoOutcome.previousLevel || evoOutcome.bonusGoldAdded > 0) {
        wasAlreadyCredited = false;
      } else {
        wasAlreadyCredited = true;
      }
    }
  } else if (
    grantedGold > 0 &&
    (!serverResult.alreadyGranted || !deps.wallet.claimedRewardKeys.includes(txKey))
  ) {
    const creditRes = creditGoldToWallet(deps.wallet, {
      amount: grantedGold,
      source: 'google_play_purchase',
      label: `Google Play: ${pack.name} (+${grantedGold} Altın)`,
      idempotencyKey: txKey,
      isAdminTest: false,
      timestampMs: serverResult.verifiedAtMs ?? nowMs,
    });
    if (creditRes.duplicate) {
      wasAlreadyCredited = true;
    } else if (creditRes.ok) {
      nextWallet = creditRes.wallet;
      goldAdded = creditRes.appliedAmount;
      wasAlreadyCredited = false;
    }
  }

  // Per-stage crystal grants for Dragon evolution (prevents double-reward across single + full-evo)
  if (verifiedDragonEvolution && nextCrystalWallet && !serverResult.alreadyGranted && grantedCrystals > 0) {
    const stagesForCrystals: readonly DragonUpgradeStage[] =
      Array.isArray(serverResult.dragonStagesGranted) && serverResult.dragonStagesGranted.length > 0
        ? serverResult.dragonStagesGranted
        : (pack.dragonStages ?? []);
    for (const stage of stagesForCrystals) {
      const stageSpec = DRAGON_EVOLUTION_STAGES[stage]?.upgradeFromPrevious;
      if (!stageSpec || stageSpec.bonusDiamonds <= 0) continue;
      const stageCrystalKey = getDragonStageCrystalClaimKey(stage);
      const cRes = creditCrystalsToWallet(nextCrystalWallet, {
        amount: stageSpec.bonusDiamonds,
        source: 'google_play_purchase',
        label: `Ejderha Gelişimi Sv. ${stage} (+${stageSpec.bonusDiamonds} Kristal)`,
        idempotencyKey: stageCrystalKey,
        isAdminTest: false,
        timestampMs: serverResult.verifiedAtMs ?? nowMs,
      });
      if (cRes.ok) {
        nextCrystalWallet = cRes.wallet;
        crystalsAdded += cRes.delta;
        wasAlreadyCredited = false;
      }
    }
  } else {
    const crystalIdempotencyKey = verifiedPhoenixUnlock
      ? 'phoenix_helper_bonus_diamonds_once'
      : verifiedDragonStarter
      ? DRAGON_STARTER_CRYSTALS_CLAIM_KEY
      : txKey;

    if (
      grantedCrystals > 0 &&
      nextCrystalWallet &&
      (!serverResult.alreadyGranted || !nextCrystalWallet.claimedRewardKeys.includes(crystalIdempotencyKey))
    ) {
      const cRes = creditCrystalsToWallet(nextCrystalWallet, {
        amount: grantedCrystals,
        source: 'google_play_purchase',
        label: verifiedPhoenixUnlock
          ? `Efsanevi Anka Paketi (+${grantedCrystals} Kristal Hediye)`
          : verifiedDragonStarter
          ? `Efsanevi Ejderha Paketi (+${grantedCrystals} Kristal Hediye)`
          : `Google Play: ${pack.name} (+${grantedCrystals} Kristal)`,
        idempotencyKey: crystalIdempotencyKey,
        isAdminTest: false,
        timestampMs: serverResult.verifiedAtMs ?? nowMs,
      });
      if (cRes.duplicate) {
        if (!verifiedPhoenixUnlock && !verifiedDragonStarter) wasAlreadyCredited = true;
      } else if (cRes.ok) {
        nextCrystalWallet = cRes.wallet;
        crystalsAdded = cRes.delta;
        wasAlreadyCredited = false;
      }
    }
  }

  if (grantedExtraLives > 0 && nextExtraLife) {
    const lRes = applyVerifiedPermanentExtraLife(nextExtraLife, {
      transactionKey: txKey,
      productId: pack.productId,
      amount: grantedExtraLives,
      isAdminTest: false,
      timestampMs: serverResult.verifiedAtMs ?? nowMs,
    });
    if (lRes.duplicate) {
      wasAlreadyCredited = true;
    } else if (lRes.ok) {
      nextExtraLife = lRes.state;
      extraLivesAdded = lRes.addedPacks;
      wasAlreadyCredited = false;
    }
  }

  // Finalize purchase on Google Play ONLY after server verified it:
  // - Consumable packs (Gold / Crystal) -> consumePurchase
  // - Non-consumable upgrades (Permanent +1 Can, Phoenix, Dragon Starter & Evolutions) -> acknowledgePurchase
  let finalizedOnPlay = false;
  if (serverResult.shouldConsume) {
    try {
      const consumeRes = await deps.bridge.consumePurchase({
        purchaseToken: purchase.purchaseToken,
      });
      finalizedOnPlay = Boolean(consumeRes.consumed);
    } catch {
      finalizedOnPlay = false;
    }
  } else if (serverResult.shouldAcknowledge) {
    if (typeof deps.bridge.acknowledgePurchase === 'function') {
      try {
        const ackRes = await deps.bridge.acknowledgePurchase({
          purchaseToken: purchase.purchaseToken,
        });
        finalizedOnPlay = Boolean(ackRes.acknowledged);
      } catch {
        finalizedOnPlay = false;
      }
    } else {
      finalizedOnPlay = true;
    }
  }

  const anyCredited =
    goldAdded > 0 ||
    crystalsAdded > 0 ||
    Object.keys(abilitiesAdded).length > 0 ||
    extraLivesAdded > 0 ||
    (phoenixHelperUnlocked && !wasAlreadyCredited) ||
    (dragonHelperUnlocked && !wasAlreadyCredited);
  const successSummary = phoenixHelperUnlocked
    ? goldAdded > 0 || crystalsAdded > 0
      ? `Efsanevi Anka Hayaleti kalıcı olarak açıldı! +${goldAdded.toLocaleString('tr-TR')} Altın, +${crystalsAdded} Kristal ve tüm 5 sihirli eşyadan ×${PHOENIX_BONUS_EACH_ABILITY_COUNT} eklendi.`
      : 'Efsanevi Anka Hayaleti kalıcı sahipliğin Google Play üzerinde doğrulandı.'
    : verifiedDragonStarter
    ? goldAdded > 0 || crystalsAdded > 0
      ? `Efsanevi Ejderha Paketi doğrulandı! Ejderha (Sv. 1), +${goldAdded.toLocaleString('tr-TR')} Altın, +${crystalsAdded} Kristal ve tüm 5 sihirli eşyadan ×${DRAGON_STARTER_PACK_CONFIG.bonusEachAbilityQty} eklendi.`
      : 'Efsanevi Ejderha kalıcı sahipliğin Google Play üzerinde doğrulandı.'
    : verifiedDragonEvolution
    ? goldAdded > 0 || crystalsAdded > 0
      ? `Efsanevi Ejderha Seviye ${dragonNewLevel ?? 5} aşamasına yükseldi! +${goldAdded.toLocaleString('tr-TR')} Altın ve +${crystalsAdded} Kristal eklendi.`
      : `Efsanevi Ejderha Seviye ${dragonNewLevel ?? 5} sahipliğin Google Play üzerinde doğrulandı.`
    : crystalsAdded > 0
    ? `${pack.name} doğrulandı ve +${crystalsAdded.toLocaleString('tr-TR')} Kristal hesabına eklendi.`
    : extraLivesAdded > 0
    ? `${pack.name} doğrulandı! Maksimum can kapasiten kalıcı olarak +${extraLivesAdded} arttı.`
    : goldAdded > 0
    ? `${pack.name} doğrulandı ve +${goldAdded.toLocaleString('tr-TR')} Altın hesabına eklendi.`
    : 'Bu işlem daha önce ödüllendirildi; aynı satın alma iki kez eklenmez.';

  const nextLedger = upsertPurchaseRecord(
    deps.ledger,
    {
      id: recId,
      productId: pack.productId,
      packName: pack.name,
      goldAmount: pack.goldAmount,
      crystalAmount: pack.crystalAmount,
      extraLifeAmount: pack.extraLifeAmount,
      formattedPrice: priceMeta.formattedPrice,
      currencyCode: priceMeta.currencyCode,
      orderId: serverResult.orderId ?? purchase.orderId ?? null,
      transactionKey: txKey,
      status: 'verified_credited',
      consumed: finalizedOnPlay,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
      verifiedAtMs: serverResult.verifiedAtMs ?? nowMs,
      message: successSummary,
    },
    {
      removePendingToken: finalizedOnPlay ? purchase.purchaseToken : null,
      keepPendingToken: finalizedOnPlay
        ? null
        : {
            productId: pack.productId,
            purchaseToken: purchase.purchaseToken,
            orderId: serverResult.orderId ?? purchase.orderId ?? null,
            formattedPrice: priceMeta.formattedPrice,
            currencyCode: priceMeta.currencyCode,
            recordedAtMs: nowMs,
          },
    }
  );

  return {
    ok: true,
    status: wasAlreadyCredited && !anyCredited ? 'already_credited' : 'credited',
    goldAdded,
    crystalsAdded,
    abilitiesAdded,
    extraLivesAdded,
    phoenixHelperUnlocked,
    dragonHelperUnlocked,
    dragonNewLevel,
    message: successSummary,
    wallet: nextWallet,
    crystalWallet: nextCrystalWallet,
    permanentExtraLife: nextExtraLife,
    ledger: nextLedger,
  };
}

/**
 * Initiates a Google Play purchase on Android, then verifies via server before crediting gold.
 */
export async function executeGooglePlayPurchaseFlow(params: {
  readonly productId: GooglePlayProductId;
  readonly storeProduct?:
    | GooglePlayStoreProduct
    | GooglePlayCrystalStoreProduct
    | GooglePlayExtraLifeStoreProduct
    | GooglePlayPhoenixStoreProduct
    | GooglePlayDragonPriceOffer
    | null;
  readonly isAndroidRuntime: boolean;
  readonly bridge: GooglePlayBillingNativeBridge | null;
  readonly serverClient: BillingServerClient;
  readonly wallet: GoldWalletState;
  readonly crystalWallet?: SwampCrystalWalletState;
  readonly permanentExtraLife?: PermanentExtraLifeState;
  readonly ledger: GooglePlayPurchaseLedgerState;
  readonly isAdminTest?: boolean;
  readonly playerUid?: string;
  readonly authToken?: string;
  readonly nowMs?: number;
}): Promise<GooglePlayPurchaseExecutionOutcome> {
  const nowMs = params.nowMs ?? Date.now();

  if (!params.isAndroidRuntime || !params.bridge) {
    return {
      ok: false,
      status: 'blocked_non_android',
      goldAdded: 0,
      crystalsAdded: 0,
      extraLivesAdded: 0,
      message:
        'Gerçek para ile satın alma yalnızca Google Play üzerinden dağıtılan Android sürümünde aktiftir.',
      wallet: params.wallet,
      crystalWallet: params.crystalWallet,
      permanentExtraLife: params.permanentExtraLife,
      ledger: params.ledger,
    };
  }

  if (params.isAdminTest) {
    return {
      ok: false,
      status: 'blocked_admin_test',
      goldAdded: 0,
      crystalsAdded: 0,
      extraLivesAdded: 0,
      message: 'Admin Test Modu aktifken gerçek para satın alma işlemi yapılamaz.',
      wallet: params.wallet,
      crystalWallet: params.crystalWallet,
      permanentExtraLife: params.permanentExtraLife,
      ledger: params.ledger,
    };
  }

  const pack = getGooglePlayProduct(params.productId);
  if (!pack) {
    return {
      ok: false,
      status: 'invalid',
      goldAdded: 0,
      crystalsAdded: 0,
      extraLivesAdded: 0,
      message: 'Seçilen ürün paketi geçersiz.',
      wallet: params.wallet,
      crystalWallet: params.crystalWallet,
      permanentExtraLife: params.permanentExtraLife,
      ledger: params.ledger,
    };
  }

  // Strict Dragon ownership & sequential evolution guards (never skip levels or re-sell completed stages)
  const dragonOwned = isDragonHelperOwned(params.wallet);
  const currentDragonLevel = getDragonEvolutionLevel(params.wallet);
  if (pack.kind === 'legendary_dragon_pack' && dragonOwned) {
    return {
      ok: false,
      status: 'already_credited',
      goldAdded: 0,
      crystalsAdded: 0,
      extraLivesAdded: 0,
      message: 'Efsanevi Ejderha zaten hesabında kalıcı olarak aktif.',
      wallet: params.wallet,
      crystalWallet: params.crystalWallet,
      permanentExtraLife: params.permanentExtraLife,
      ledger: params.ledger,
    };
  }
  if (pack.kind === 'dragon_evolution' || pack.kind === 'dragon_full_evolution') {
    if (!dragonOwned) {
      return {
        ok: false,
        status: 'invalid',
        goldAdded: 0,
        crystalsAdded: 0,
        extraLivesAdded: 0,
        message: 'Ejderha gelişimi için önce Efsanevi Ejderha Paketi satın alınmalıdır.',
        wallet: params.wallet,
        crystalWallet: params.crystalWallet,
        permanentExtraLife: params.permanentExtraLife,
        ledger: params.ledger,
      };
    }
    if (currentDragonLevel >= DRAGON_MAX_EVOLUTION_LEVEL) {
      return {
        ok: false,
        status: 'already_credited',
        goldAdded: 0,
        crystalsAdded: 0,
        extraLivesAdded: 0,
        message: 'Efsanevi Ejderha zaten maksimum Seviye 5 aşamasına ulaştı.',
        wallet: params.wallet,
        crystalWallet: params.crystalWallet,
        permanentExtraLife: params.permanentExtraLife,
        ledger: params.ledger,
      };
    }
    if (
      typeof pack.requiredCurrentDragonLevel === 'number' &&
      currentDragonLevel !== pack.requiredCurrentDragonLevel
    ) {
      return {
        ok: false,
        status: 'invalid',
        goldAdded: 0,
        crystalsAdded: 0,
        extraLivesAdded: 0,
        message:
          pack.kind === 'dragon_full_evolution'
            ? `Bu Tam Gelişim Paketi mevcut Ejderha seviyen (Sv. ${currentDragonLevel}) ile uyuşmuyor; yalnızca kalan aşamalar satın alınabilir.`
            : `Ejderha gelişimi sırayla ilerler. Önce Seviye ${currentDragonLevel} → ${currentDragonLevel + 1} aşaması tamamlanmalıdır.`,
        wallet: params.wallet,
        crystalWallet: params.crystalWallet,
        permanentExtraLife: params.permanentExtraLife,
        ledger: params.ledger,
      };
    }
  }

  const launchRes = await params.bridge.launchPurchase({
    productId: pack.productId,
    obfuscatedAccountId: params.playerUid,
  });

  if (launchRes.outcome === 'canceled') {
    const cancelLedger = upsertPurchaseRecord(params.ledger, {
      id: buildClientRecordId(pack.productId, `cancel_${nowMs}`),
      productId: pack.productId,
      packName: pack.name,
      goldAmount: pack.goldAmount,
      crystalAmount: pack.crystalAmount,
      extraLifeAmount: pack.extraLifeAmount,
      formattedPrice: params.storeProduct?.formattedPrice ?? null,
      currencyCode: params.storeProduct?.priceCurrencyCode ?? null,
      orderId: null,
      transactionKey: null,
      status: 'canceled',
      consumed: false,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
      verifiedAtMs: null,
      message: 'Satın alma kullanıcı tarafından iptal edildi. Ücret alınmadı.',
    });
    return {
      ok: false,
      status: 'canceled',
      goldAdded: 0,
      crystalsAdded: 0,
      extraLivesAdded: 0,
      message: 'Satın alma iptal edildi. Hesabınızdan ücret alınmadı.',
      wallet: params.wallet,
      crystalWallet: params.crystalWallet,
      permanentExtraLife: params.permanentExtraLife,
      ledger: cancelLedger,
    };
  }

  if (launchRes.outcome === 'error' || !launchRes.purchase) {
    return {
      ok: false,
      status: 'error',
      goldAdded: 0,
      crystalsAdded: 0,
      extraLivesAdded: 0,
      message:
        launchRes.debugMessage ||
        'Google Play satın alma başlatılamadı. Lütfen Google Play bağlantınızı kontrol edin.',
      wallet: params.wallet,
      crystalWallet: params.crystalWallet,
      permanentExtraLife: params.permanentExtraLife,
      ledger: params.ledger,
    };
  }

  return verifyAndSettleNativePurchase(
    launchRes.purchase,
    {
      formattedPrice: params.storeProduct?.formattedPrice ?? null,
      currencyCode: params.storeProduct?.priceCurrencyCode ?? null,
    },
    {
      bridge: params.bridge,
      serverClient: params.serverClient,
      wallet: params.wallet,
      crystalWallet: params.crystalWallet,
      permanentExtraLife: params.permanentExtraLife,
      ledger: params.ledger,
      isAdminTest: params.isAdminTest,
      playerUid: params.playerUid,
      authToken: params.authToken,
      nowMs,
    }
  );
}

export interface ReconcileRestoreOutcome {
  readonly ok: boolean;
  readonly checkedCount: number;
  readonly creditedCount: number;
  readonly pendingCount: number;
  readonly rejectedCount: number;
  readonly totalGoldAdded: number;
  readonly totalCrystalsAdded?: number;
  readonly totalExtraLivesAdded?: number;
  readonly phoenixHelperRestored?: boolean;
  readonly dragonHelperRestored?: boolean;
  readonly dragonRestoredLevel?: DragonEvolutionLevel;
  readonly message: string;
  readonly wallet: GoldWalletState;
  readonly crystalWallet?: SwampCrystalWalletState;
  readonly permanentExtraLife?: PermanentExtraLifeState;
  readonly ledger: GooglePlayPurchaseLedgerState;
}

/**
 * Queries Google Play for owned/pending purchases + merges locally remembered
 * unfinalized tokens, then verifies every single one with the server.
 * Safe to invoke on app launch, app resume, or manual "Geri Yükle ve Doğrula".
 */
export async function reconcileAndRestoreGooglePlayPurchases(params: {
  readonly isAndroidRuntime: boolean;
  readonly bridge: GooglePlayBillingNativeBridge | null;
  readonly serverClient: BillingServerClient;
  readonly wallet: GoldWalletState;
  readonly crystalWallet?: SwampCrystalWalletState;
  readonly permanentExtraLife?: PermanentExtraLifeState;
  readonly ledger: GooglePlayPurchaseLedgerState;
  readonly isAdminTest?: boolean;
  readonly playerUid?: string;
  readonly authToken?: string;
  readonly nowMs?: number;
}): Promise<ReconcileRestoreOutcome> {
  const nowMs = params.nowMs ?? Date.now();
  if (!params.isAndroidRuntime || !params.bridge) {
    return {
      ok: false,
      checkedCount: 0,
      creditedCount: 0,
      pendingCount: 0,
      rejectedCount: 0,
      totalGoldAdded: 0,
      totalCrystalsAdded: 0,
      totalExtraLivesAdded: 0,
      message: 'Satın alma geri yükleme yalnızca Google Play Android sürümünde çalışır.',
      wallet: params.wallet,
      crystalWallet: params.crystalWallet,
      permanentExtraLife: params.permanentExtraLife,
      ledger: params.ledger,
    };
  }

  if (params.isAdminTest) {
    return {
      ok: false,
      checkedCount: 0,
      creditedCount: 0,
      pendingCount: 0,
      rejectedCount: 0,
      totalGoldAdded: 0,
      totalCrystalsAdded: 0,
      totalExtraLivesAdded: 0,
      message: 'Admin Test Modu aktifken satın alma geri yükleme çalıştırılmaz.',
      wallet: params.wallet,
      crystalWallet: params.crystalWallet,
      permanentExtraLife: params.permanentExtraLife,
      ledger: params.ledger,
    };
  }

  const queried = await params.bridge.queryPurchases();
  const byToken = new Map<
    string,
    {
      purchase: NativePlayPurchase;
      formattedPrice: string | null;
      currencyCode: string | null;
    }
  >();

  for (const p of queried.purchases || []) {
    if (p && p.purchaseToken) {
      byToken.set(p.purchaseToken, {
        purchase: p,
        formattedPrice: null,
        currencyCode: null,
      });
    }
  }

  for (const pending of params.ledger.pendingTokens) {
    if (!byToken.has(pending.purchaseToken)) {
      byToken.set(pending.purchaseToken, {
        purchase: {
          productId: pending.productId,
          purchaseToken: pending.purchaseToken,
          orderId: pending.orderId ?? undefined,
          purchaseState: 'PURCHASED',
          packageName: GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
        },
        formattedPrice: pending.formattedPrice,
        currencyCode: pending.currencyCode,
      });
    } else {
      const existing = byToken.get(pending.purchaseToken)!;
      byToken.set(pending.purchaseToken, {
        ...existing,
        formattedPrice: existing.formattedPrice ?? pending.formattedPrice,
        currencyCode: existing.currencyCode ?? pending.currencyCode,
      });
    }
  }

  let currentWallet = params.wallet;
  let currentCrystalWallet = params.crystalWallet;
  let currentExtraLife = params.permanentExtraLife;
  let currentLedger: GooglePlayPurchaseLedgerState = {
    ...params.ledger,
    lastReconciledAtMs: nowMs,
  };
  let creditedCount = 0;
  let pendingCount = 0;
  let rejectedCount = 0;
  let totalGoldAdded = 0;
  let totalCrystalsAdded = 0;
  let totalExtraLivesAdded = 0;
  let phoenixHelperRestored = false;
  let dragonHelperRestored = false;
  let dragonRestoredLevel: DragonEvolutionLevel | undefined;

  for (const entry of byToken.values()) {
    const res = await verifyAndSettleNativePurchase(
      entry.purchase,
      {
        formattedPrice: entry.formattedPrice,
        currencyCode: entry.currencyCode,
      },
      {
        bridge: params.bridge,
        serverClient: params.serverClient,
        wallet: currentWallet,
        crystalWallet: currentCrystalWallet,
        permanentExtraLife: currentExtraLife,
        ledger: currentLedger,
        isAdminTest: params.isAdminTest,
        playerUid: params.playerUid,
        authToken: params.authToken,
        nowMs,
      }
    );
    currentWallet = res.wallet;
    currentCrystalWallet = res.crystalWallet;
    currentExtraLife = res.permanentExtraLife;
    currentLedger = { ...res.ledger, lastReconciledAtMs: nowMs };
    if (res.phoenixHelperUnlocked) {
      phoenixHelperRestored = true;
    }
    if (res.dragonHelperUnlocked) {
      dragonHelperRestored = true;
      if (res.dragonNewLevel) {
        dragonRestoredLevel = dragonRestoredLevel
          ? (Math.max(dragonRestoredLevel, res.dragonNewLevel) as DragonEvolutionLevel)
          : res.dragonNewLevel;
      }
    }
    const addedAnything =
      res.goldAdded > 0 ||
      (res.crystalsAdded ?? 0) > 0 ||
      (res.extraLivesAdded ?? 0) > 0 ||
      (res.phoenixHelperUnlocked && res.status === 'credited') ||
      (res.dragonHelperUnlocked && res.status === 'credited');
    if (addedAnything) {
      creditedCount += 1;
      totalGoldAdded += res.goldAdded;
      totalCrystalsAdded += res.crystalsAdded ?? 0;
      totalExtraLivesAdded += res.extraLivesAdded ?? 0;
    } else if (res.status === 'pending' || res.status === 'server_unconfigured') {
      pendingCount += 1;
    } else if (
      res.status === 'canceled' ||
      res.status === 'refunded' ||
      res.status === 'voided' ||
      res.status === 'invalid'
    ) {
      rejectedCount += 1;
    }
  }

  const checkedCount = byToken.size;
  const restoredParts: string[] = [];
  if (phoenixHelperRestored) restoredParts.push('Efsanevi Anka Hayaleti');
  if (dragonHelperRestored) {
    restoredParts.push(
      dragonRestoredLevel
        ? `Efsanevi Ejderha (Sv. ${dragonRestoredLevel})`
        : 'Efsanevi Ejderha'
    );
  }
  if (totalGoldAdded > 0) restoredParts.push(`+${totalGoldAdded.toLocaleString('tr-TR')} Altın`);
  if (totalCrystalsAdded > 0)
    restoredParts.push(`+${totalCrystalsAdded.toLocaleString('tr-TR')} Kristal`);
  if (totalExtraLivesAdded > 0) restoredParts.push(`+${totalExtraLivesAdded} Kalıcı Can`);

  let message = 'Tüm Google Play satın alma kayıtları güncel.';
  if (restoredParts.length > 0) {
    message = `${Math.max(1, creditedCount)} doğrulanmış satın alma geri yüklendi (${restoredParts.join(', ')}).`;
  } else if (pendingCount > 0) {
    message = `${pendingCount} satın alma Google Play onayını bekliyor. Onaylandığında hesabınıza eklenecektir.`;
  } else if (rejectedCount > 0) {
    message = `${rejectedCount} iptal/iade veya geçersiz işlem tespit edildi.`;
  }

  return {
    ok: true,
    checkedCount,
    creditedCount,
    pendingCount,
    rejectedCount,
    totalGoldAdded,
    totalCrystalsAdded,
    totalExtraLivesAdded,
    phoenixHelperRestored,
    dragonHelperRestored,
    dragonRestoredLevel,
    message,
    wallet: currentWallet,
    crystalWallet: currentCrystalWallet,
    permanentExtraLife: currentExtraLife,
    ledger: currentLedger,
  };
}
