import { ABILITY_IDS, type AbilityId } from './abilities';
import {
  DIFFICULTY_DISPLAY_NAMES,
  DIFFICULTY_ORDER,
  type DifficultyId,
  resolveDifficultyId,
} from './difficulty';
import type { WorldMapProgressStore } from './mapProgress';

// ============================================================================
// Centralized Configurable Economy, Helpers, Packs, Dual Locks & Multi-Buy
// Single source of truth for prices, rewards, powers, lock rules, and caps.
// ============================================================================

/** Internal balance guideline only (1 Elmas ≈ 50 Altın). Never exposed as a converter. */
export const DIAMOND_TO_GOLD_BALANCE_RATIO = 50;

// ----------------------------------------------------------------------------
// 1. Efsanevi Anka Hayaleti Configurable Bundle
// ----------------------------------------------------------------------------

export const PHOENIX_BUNDLE_CONFIG = Object.freeze({
  productId: 'swamp_legendary_phoenix_ghost',
  helperId: 'helper_phoenix',
  /** Default TR suggested target price; live Google Play localized price ALWAYS overrides this */
  defaultTargetPriceTry: '49,99 TL',
  defaultTargetPriceSymbol: '₺49,99',
  autoAttackIntervalSec: 3.0,
  bonusGold: 250,
  bonusDiamonds: 50,
  bonusEachAbilityQty: 2,
  bonusAbilityIds: ABILITY_IDS,
});

// ----------------------------------------------------------------------------
// 2. Real-Money Diamond & Gold Pack Configurable Catalog (TR Suggested Defaults)
//    Live Google Play localized prices always take precedence when available.
// ----------------------------------------------------------------------------

export interface DiamondPackConfig {
  readonly productId: string;
  readonly name: string;
  readonly diamondAmount: number;
  readonly defaultPriceTry: string;
  readonly badge?: string;
  readonly description: string;
}

export interface GoldPackConfig {
  readonly productId: string;
  readonly name: string;
  readonly goldAmount: number;
  readonly defaultPriceTry: string;
  readonly badge?: string;
  readonly description: string;
}

export const DIAMOND_PACK_CONFIGS: readonly DiamondPackConfig[] = Object.freeze([
  Object.freeze({
    productId: 'swamp_diamond_50',
    name: 'Küçük Kristal Kesesi',
    diamondAmount: 50,
    defaultPriceTry: '39,99 TL',
    description: 'Başlangıç için 50 Kristal paketi.',
  }),
  Object.freeze({
    productId: 'swamp_diamond_120',
    name: 'Orta Kristal Sandığı',
    diamondAmount: 120,
    defaultPriceTry: '74,99 TL',
    badge: 'Popüler',
    description: '120 Kristal ile gelişmiş yardımcılar ve günlük fırsatlar.',
  }),
  Object.freeze({
    productId: 'swamp_diamond_280',
    name: 'Büyük Kristal Hazinesi',
    diamondAmount: 280,
    defaultPriceTry: '149,99 TL',
    badge: 'Avantajlı',
    description: '280 Kristal ile özel sandıklar ve üst düzey yardımcılar.',
  }),
  Object.freeze({
    productId: 'swamp_diamond_600',
    name: 'Kraliyet Kristal Kasası',
    diamondAmount: 600,
    defaultPriceTry: '299,99 TL',
    badge: 'En İyi Değer',
    description: '600 Kristal içeren en yüksek değerli hazine paketi.',
  }),
]);

export const GOLD_PACK_CONFIGS: readonly GoldPackConfig[] = Object.freeze([
  Object.freeze({
    productId: 'swamp_gold_1000',
    name: 'Başlangıç Altın Kesesi',
    goldAmount: 1000,
    defaultPriceTry: '9,99 TL',
    description: '1.000 Altın anında ortak cüzdanına eklenir.',
  }),
  Object.freeze({
    productId: 'swamp_gold_3000',
    name: 'Avcı Altın Torbası',
    goldAmount: 3000,
    defaultPriceTry: '24,99 TL',
    badge: 'Popüler',
    description: '3.000 Altın ile eşya paketleri ve yardımcılar aç.',
  }),
  Object.freeze({
    productId: 'swamp_gold_7000',
    name: 'Bataklık Altın Sandığı',
    goldAmount: 7000,
    defaultPriceTry: '49,99 TL',
    badge: 'Avantajlı',
    description: '7.000 Altın içeren zengin hazine sandığı.',
  }),
  Object.freeze({
    productId: 'swamp_gold_15000',
    name: 'Efsanevi Altın Hazinesi',
    goldAmount: 15000,
    defaultPriceTry: '99,99 TL',
    badge: 'En İyi Değer',
    description: '15.000 Altın içeren en büyük bataklık hazinesi.',
  }),
]);

// ----------------------------------------------------------------------------
// 3. 12 Catalog Helper Ghosts Configurable Specification
// ----------------------------------------------------------------------------

export type CatalogHelperId =
  | 'helper_mushroom'
  | 'helper_pirate'
  | 'helper_candle'
  | 'helper_detective'
  | 'helper_slime'
  | 'helper_pumpkin'
  | 'helper_spark'
  | 'helper_frost'
  | 'helper_electric'
  | 'helper_machinist'
  | 'helper_shadow'
  | 'helper_dragon';

export type CatalogHelperTier = 'basic' | 'advanced';

export type CatalogHelperEffectKind =
  | 'single_attack'
  | 'spark_chain'
  | 'freeze_burst'
  | 'electric_field'
  | 'auto_tap_support'
  | 'shadow_strike'
  | 'dragon_legendary';

export type CatalogHelperPurchaseChannel = 'normal' | 'legendary_premium_pack';

export interface CatalogHelperDefinition {
  readonly id: CatalogHelperId;
  readonly name: string;
  readonly tier: CatalogHelperTier;
  readonly portraitSrc: string;
  readonly accentColor: string;
  readonly glowColor: string;
  readonly tagline: string;
  readonly description: string;
  /** Primary purchase currency */
  readonly currency: 'gold' | 'crystal';
  /** Purchase channel: normal shop currency vs separate Legendary Premium Package (Ejderha) */
  readonly purchaseChannel?: CatalogHelperPurchaseChannel;
  /** Configurable price in primary currency */
  readonly price: number;
  /** Optional configurable gold alternative for advanced helpers when policy enables it */
  readonly optionalGoldPrice?: number;
  /** Required player level to permanently reveal silhouette & unlock purchase */
  readonly unlockLevel: number;
  /** Required unlocked difficulty for gold-priced dual-condition lock */
  readonly requiredDifficulty: DifficultyId;
  /** Configurable timed auto-attack interval in seconds */
  readonly attackIntervalSec: number;
  /** Gameplay special effect kind */
  readonly effectKind: CatalogHelperEffectKind;
  /** Number of distinct ghosts struck per attack (1 for single target, 2-3 for multi-target) */
  readonly maxTargets: number;
  /** Number of real hits applied to primary target (2 for Gölge / Ejderha) */
  readonly hitsPerTarget: number;
  /** Optional freeze duration in seconds (Buzul Hayalet) */
  readonly freezeDurationSec?: number;
  /** Optional short slow duration in seconds (Buzul Hayalet ice wave/storm) */
  readonly slowDurationSec?: number;
  /** Optional short stun duration in seconds (Elektrik Hayalet energy field) */
  readonly stunDurationSec?: number;
  /** Optional jump radius (px) for Kıvılcım Hayalet chained electric hops */
  readonly chainRadiusPx?: number;
  /** Optional energy field radius (px) for Elektrik Hayalet AoE field */
  readonly fieldRadiusPx?: number;
  /** Optional tap-support cadence (Makinist Hayalet fires bonus attack every N player taps) */
  readonly tapSupportInterval?: number;
  /** Reserved stage count for future 5-stage Dragon designs (character identity preserved) */
  readonly dragonStageCount?: number;
  readonly sortOrder: number;
}

/**
 * Configurable global helper economy policy:
 * - Basic 6 helpers: Gold currency, dual-locked by player level + difficulty unlock.
 * - Advanced 6 helpers: Diamond (Elmas) currency by default; `allowGoldAlternativeForAdvanced`
 *   can be flipped to true in one place if a gold alternative is ever desired.
 */
export const HELPER_ECONOMY_POLICY = Object.freeze({
  allowGoldAlternativeForAdvanced: false,
  requireDifficultyLockForDiamonds: false,
});

export const CATALOG_HELPER_IDS: readonly CatalogHelperId[] = Object.freeze([
  'helper_mushroom',
  'helper_candle',
  'helper_pirate',
  'helper_slime',
  'helper_detective',
  'helper_pumpkin',
  'helper_spark',
  'helper_machinist',
  'helper_frost',
  'helper_shadow',
  'helper_electric',
  'helper_dragon',
]);

export function isCatalogHelperId(id: string): id is CatalogHelperId {
  return (CATALOG_HELPER_IDS as readonly string[]).includes(id);
}

export const CATALOG_HELPER_DEFINITIONS: Readonly<
  Record<CatalogHelperId, CatalogHelperDefinition>
> = Object.freeze({
  // --- 6 TEMEL YARDIMCI HAYALET (Altın · En Ucuzdan En Pahalıya · 12 sn'de Bir Otomatik Dokunuş) ---
  helper_mushroom: Object.freeze({
    id: 'helper_mushroom',
    name: 'Mantar Hayalet',
    tier: 'basic',
    portraitSrc: '/assets/helpers/mantar_level_1.png',
    accentColor: '#EF4444',
    glowColor: '#FCA5A5',
    tagline: '12 sn’de Bir Otomatik Dokunuş',
    description:
      'Her 12 saniyede bir spor parçacıklarıyla ekrandaki hayalete gerçek otomatik dokunuş yapar. XP, altın ve kombo kazandırır.',
    currency: 'gold',
    price: 4000,
    unlockLevel: 3,
    requiredDifficulty: 'very_easy',
    attackIntervalSec: 12,
    effectKind: 'single_attack',
    maxTargets: 1,
    hitsPerTarget: 1,
    sortOrder: 1,
  }),
  helper_candle: Object.freeze({
    id: 'helper_candle',
    name: 'Mum Hayalet',
    tier: 'basic',
    portraitSrc: '/assets/helpers/mum_level_1.png',
    accentColor: '#F59E0B',
    glowColor: '#FDE68A',
    tagline: '12 sn’de Bir Otomatik Dokunuş',
    description:
      'Sıcak alev saldırısıyla her 12 saniyede bir yakındaki hayalete gerçek dokunuş yapar.',
    currency: 'gold',
    price: 4000,
    unlockLevel: 5,
    requiredDifficulty: 'easy',
    attackIntervalSec: 12,
    effectKind: 'single_attack',
    maxTargets: 1,
    hitsPerTarget: 1,
    sortOrder: 2,
  }),
  helper_pirate: Object.freeze({
    id: 'helper_pirate',
    name: 'Korsan Hayalet',
    tier: 'basic',
    portraitSrc: '/assets/helpers/korsan_level_1.png',
    accentColor: '#60A5FA',
    glowColor: '#93C5FD',
    tagline: '12 sn’de Bir Otomatik Dokunuş',
    description:
      'Kılıç ve hançer saldırısıyla her 12 saniyede bir hayalete otomatik dokunuş indirir. Gerçek oyun akışına tam uyumludur.',
    currency: 'gold',
    price: 4500,
    unlockLevel: 7,
    requiredDifficulty: 'easy',
    attackIntervalSec: 12,
    effectKind: 'single_attack',
    maxTargets: 1,
    hitsPerTarget: 1,
    sortOrder: 3,
  }),
  helper_slime: Object.freeze({
    id: 'helper_slime',
    name: 'Balçık Hayalet',
    tier: 'basic',
    portraitSrc: '/assets/helpers/balcik_level_1.png',
    accentColor: '#22C55E',
    glowColor: '#86EFAC',
    tagline: '12 sn’de Bir Otomatik Dokunuş',
    description:
      'Yapışkan balçık saldırısıyla her 12 saniyede bir aktif hayaleti hedef alır ve gerçek ödül kazandırır.',
    currency: 'gold',
    price: 4500,
    unlockLevel: 9,
    requiredDifficulty: 'normal',
    attackIntervalSec: 12,
    effectKind: 'single_attack',
    maxTargets: 1,
    hitsPerTarget: 1,
    sortOrder: 4,
  }),
  helper_detective: Object.freeze({
    id: 'helper_detective',
    name: 'Dedektif Hayalet',
    tier: 'basic',
    portraitSrc: '/assets/helpers/dedektif_level_1.png',
    accentColor: '#D97706',
    glowColor: '#FCD34D',
    tagline: '12 sn’de Bir Otomatik Dokunuş',
    description:
      'Hedef tespit ve enerji ışınıyla her 12 saniyede bir hayalete gerçek vuruş yapar.',
    currency: 'gold',
    price: 5000,
    unlockLevel: 11,
    requiredDifficulty: 'normal',
    attackIntervalSec: 12,
    effectKind: 'single_attack',
    maxTargets: 1,
    hitsPerTarget: 1,
    sortOrder: 5,
  }),
  helper_pumpkin: Object.freeze({
    id: 'helper_pumpkin',
    name: 'Kabak Hayalet',
    tier: 'basic',
    portraitSrc: '/assets/helpers/kabak_level_1.png',
    accentColor: '#F97316',
    glowColor: '#FDBA74',
    tagline: '12 sn’de Bir Otomatik Dokunuş',
    description:
      'Tohum ve sonbahar enerji saldırısıyla her 12 saniyede bir hayalete otomatik dokunuş yapar. XP ve komboya etki eder.',
    currency: 'gold',
    price: 5000,
    unlockLevel: 13,
    requiredDifficulty: 'hard',
    attackIntervalSec: 12,
    effectKind: 'single_attack',
    maxTargets: 1,
    hitsPerTarget: 1,
    sortOrder: 6,
  }),

  // --- 5 NORMAL GELİŞMİŞ YARDIMCI HAYALET (Elmas · Ucuzdan Pahalıya: 100 / 100 / 150 / 150 / 200) ---
  helper_spark: Object.freeze({
    id: 'helper_spark',
    name: 'Kıvılcım Hayalet',
    tier: 'advanced',
    purchaseChannel: 'normal',
    portraitSrc: '/assets/helpers/kivilcim_level_1.png',
    accentColor: '#38BDF8',
    glowColor: '#A855F7',
    tagline: '5.5 sn’de Hızlı Zincirleme Elektrik',
    description:
      'Her 5.5 saniyede mavi-camgöbeği-mor yüksek hızlı elektrik enerjisiyle yakın hedefler arasında zincirleme sıçrama yapar.',
    currency: 'crystal',
    price: 100,
    unlockLevel: 10,
    requiredDifficulty: 'normal',
    attackIntervalSec: 5.5,
    effectKind: 'spark_chain',
    maxTargets: 3,
    hitsPerTarget: 1,
    chainRadiusPx: 260,
    sortOrder: 7,
  }),
  helper_machinist: Object.freeze({
    id: 'helper_machinist',
    name: 'Makinist Hayalet',
    tier: 'advanced',
    purchaseChannel: 'normal',
    portraitSrc: '/assets/helpers/makinist_level_1.png',
    accentColor: '#D97706',
    glowColor: '#FBBF24',
    tagline: '6 sn’de Mekanik Piston & Drone Desteği',
    description:
      'Her 6 saniyede piston ve mini yardımcı drone ile mekanik saldırı yapar; her 8 oyuncu dokunuşunda ek destek saldırısı tetikler.',
    currency: 'crystal',
    price: 100,
    unlockLevel: 12,
    requiredDifficulty: 'normal',
    attackIntervalSec: 6.0,
    effectKind: 'auto_tap_support',
    maxTargets: 2,
    hitsPerTarget: 1,
    tapSupportInterval: 8,
    sortOrder: 8,
  }),
  helper_frost: Object.freeze({
    id: 'helper_frost',
    name: 'Buzul Hayalet',
    tier: 'advanced',
    purchaseChannel: 'normal',
    portraitSrc: '/assets/helpers/buzul_level_1.png',
    accentColor: '#38BDF8',
    glowColor: '#BAE6FD',
    tagline: '6 sn’de Buz Dalgası & Dondurma',
    description:
      'Her 6 saniyede buz parçacıkları ve buz fırtınasıyla en fazla 3 hayaleti dondurur, çevredeki hedefleri kısa süre yavaşlatır.',
    currency: 'crystal',
    price: 150,
    unlockLevel: 14,
    requiredDifficulty: 'hard',
    attackIntervalSec: 6.0,
    effectKind: 'freeze_burst',
    maxTargets: 3,
    hitsPerTarget: 1,
    freezeDurationSec: 1.6,
    slowDurationSec: 2.4,
    sortOrder: 9,
  }),
  helper_shadow: Object.freeze({
    id: 'helper_shadow',
    name: 'Gölge Hayalet',
    tier: 'advanced',
    purchaseChannel: 'normal',
    portraitSrc: '/assets/helpers/golge_level_1.png',
    accentColor: '#A855F7',
    glowColor: '#D8B4FE',
    tagline: '6 sn’de Gölge Işınlanma & Pençe Alanı',
    description:
      'Her 6 saniyede hedefler arasında ışınlanarak gölge pençesiyle çift vuruş ve çoklu gölge alanı saldırısı indirir.',
    currency: 'crystal',
    price: 150,
    unlockLevel: 16,
    requiredDifficulty: 'hard',
    attackIntervalSec: 6.0,
    effectKind: 'shadow_strike',
    maxTargets: 3,
    hitsPerTarget: 2,
    sortOrder: 10,
  }),
  helper_electric: Object.freeze({
    id: 'helper_electric',
    name: 'Elektrik Hayalet',
    tier: 'advanced',
    purchaseChannel: 'normal',
    portraitSrc: '/assets/helpers/elektrik_level_1.png',
    accentColor: '#FACC15',
    glowColor: '#FEF08A',
    tagline: '6 sn’de Elektrik Enerji Alanı & Sersemletme',
    description:
      'Her 6 saniyede geniş elektrik enerji alanı oluşturarak alandaki hedeflere şok indirir ve kısa süreli sersemletme uygular.',
    currency: 'crystal',
    price: 200,
    unlockLevel: 18,
    requiredDifficulty: 'hard',
    attackIntervalSec: 6.0,
    effectKind: 'electric_field',
    maxTargets: 3,
    hitsPerTarget: 1,
    fieldRadiusPx: 220,
    stunDurationSec: 1.4,
    sortOrder: 11,
  }),

  // --- AYRI EFSANEVİ PREMİUM PAKET (Normal elmas mağaza sıralamasına dahil edilmez) ---
  helper_dragon: Object.freeze({
    id: 'helper_dragon',
    name: 'Efsanevi Ejderha',
    tier: 'advanced',
    purchaseChannel: 'legendary_premium_pack',
    portraitSrc: '/assets/helpers/ejderha_level_1.png',
    accentColor: '#10B981',
    glowColor: '#FDE047',
    tagline: 'Sürekli Saldırı · 5 Aşamalı Gelişim',
    description:
      'Sıradan yardımcılar gibi beklemeden kesintisiz saldırı gerçekleştiren efsanevi özel yardımcı. 5 aşamalı ejderha gelişimiyle ateş topundan efsanevi ejderha ateşine yükselir.',
    currency: 'crystal',
    price: 0,
    unlockLevel: 20,
    requiredDifficulty: 'master',
    attackIntervalSec: 0.95,
    effectKind: 'dragon_legendary',
    maxTargets: 1,
    hitsPerTarget: 1,
    dragonStageCount: 5,
    sortOrder: 12,
  }),
});

// ----------------------------------------------------------------------------
// 3B. Efsanevi Ejderha Premium Pack & 5-Stage Real-Money Evolution System
//     Live Google Play localized prices ALWAYS override configured defaults.
//     Gold and Diamonds can NEVER purchase Dragon or Dragon evolution stages.
// ----------------------------------------------------------------------------

export const DRAGON_HELPER_ID = 'helper_dragon' as const;
export type DragonEvolutionLevel = 1 | 2 | 3 | 4 | 5;
export type DragonUpgradeStage = 2 | 3 | 4 | 5;

export const DRAGON_MAX_EVOLUTION_LEVEL: DragonEvolutionLevel = 5;

export const DRAGON_STARTER_PACK_CONFIG = Object.freeze({
  productId: 'swamp_legendary_dragon_pack' as const,
  helperId: DRAGON_HELPER_ID,
  name: 'Efsanevi Ejderha Paketi',
  badgeLabel: 'EFSANEVİ PREMİUM',
  /** Configured TR target price; live Google Play localized price ALWAYS overrides this */
  defaultTargetPriceTry: '249,99 TL',
  defaultTargetPriceSymbol: '₺249,99',
  bonusGold: 5000,
  bonusDiamonds: 250,
  bonusEachAbilityQty: 2,
  bonusAbilityIds: ABILITY_IDS,
  initialDragonLevel: 1 as DragonEvolutionLevel,
});

export interface DragonSingleUpgradeSpec {
  readonly productId:
    | 'swamp_dragon_evo_1_to_2'
    | 'swamp_dragon_evo_2_to_3'
    | 'swamp_dragon_evo_3_to_4'
    | 'swamp_dragon_evo_4_to_5';
  readonly fromLevel: 1 | 2 | 3 | 4;
  readonly toLevel: DragonUpgradeStage;
  readonly name: string;
  readonly defaultTargetPriceTry: string;
  readonly defaultTargetPriceSymbol: string;
  readonly bonusGold: number;
  readonly bonusDiamonds: number;
}

export interface DragonEvolutionStageSpec {
  readonly level: DragonEvolutionLevel;
  readonly name: string;
  readonly attackTitle: string;
  readonly tagline: string;
  readonly description: string;
  readonly spritePath: string;
  readonly accentColor: string;
  readonly glowColor: string;
  readonly attackIntervalSec: number;
  readonly maxTargets: number;
  readonly primaryHits: number;
  readonly waveRadiusPx: number;
  /** Real-money single upgrade required to reach this stage from (level - 1); null for Level 1 */
  readonly upgradeFromPrevious: DragonSingleUpgradeSpec | null;
}

export const DRAGON_EVOLUTION_STAGES: Readonly<
  Record<DragonEvolutionLevel, DragonEvolutionStageSpec>
> = Object.freeze({
  1: Object.freeze({
    level: 1,
    name: 'Temel Ejderha Hayaleti',
    attackTitle: 'Sürekli Küçük Ateş Topu',
    tagline: 'Sürekli Saldırı · Küçük Ateş Topu',
    description:
      'Normal yardımcılar gibi beklemeden ekrandaki hayaletlere kesintisiz küçük ateş topu fırlatır.',
    spritePath: '/assets/helpers/ejderha_level_1.png',
    accentColor: '#10B981',
    glowColor: '#FDE047',
    attackIntervalSec: 0.95,
    maxTargets: 1,
    primaryHits: 1,
    waveRadiusPx: 0,
    upgradeFromPrevious: null,
  }),
  2: Object.freeze({
    level: 2,
    name: 'Ateş Gücü',
    attackTitle: 'Sürekli Hızlı Ateş Topları',
    tagline: 'Sürekli Saldırı · Hızlı Ateş Topları',
    description:
      'Kesintisiz çift ateş topuyla 2 hedefe veya güçlü hayalete aralıksız çift vuruş desteği sunar.',
    spritePath: '/assets/helpers/ejderha_level_2.png',
    accentColor: '#10B981',
    glowColor: '#FB923C',
    attackIntervalSec: 0.85,
    maxTargets: 2,
    primaryHits: 2,
    waveRadiusPx: 0,
    upgradeFromPrevious: Object.freeze({
      productId: 'swamp_dragon_evo_1_to_2',
      fromLevel: 1,
      toLevel: 2,
      name: 'Ejderha Gelişimi · Sv. 1 → 2',
      defaultTargetPriceTry: '99,99 TL',
      defaultTargetPriceSymbol: '₺99,99',
      bonusGold: 2000,
      bonusDiamonds: 50,
    }),
  }),
  3: Object.freeze({
    level: 3,
    name: 'Ejderha Nefesi',
    attackTitle: 'Sürekli Alev Püskürtme',
    tagline: 'Sürekli Saldırı · Ejderha Nefesi',
    description:
      'Kesintisiz alev püskürtme saldırısıyla 3 hedefe kadar sürekli ejderha nefesi uygular.',
    spritePath: '/assets/helpers/ejderha_level_3.png',
    accentColor: '#F59E0B',
    glowColor: '#FDBA74',
    attackIntervalSec: 0.75,
    maxTargets: 3,
    primaryHits: 2,
    waveRadiusPx: 145,
    upgradeFromPrevious: Object.freeze({
      productId: 'swamp_dragon_evo_2_to_3',
      fromLevel: 2,
      toLevel: 3,
      name: 'Ejderha Gelişimi · Sv. 2 → 3',
      defaultTargetPriceTry: '139,99 TL',
      defaultTargetPriceSymbol: '₺139,99',
      bonusGold: 3000,
      bonusDiamonds: 75,
    }),
  }),
  4: Object.freeze({
    level: 4,
    name: 'Kadim Ateş Ejderhası',
    attackTitle: 'Sürekli Geniş Ateş Dalgası',
    tagline: 'Sürekli Saldırı · Geniş Ateş Dalgası',
    description:
      'Kesintisiz geniş ateş dalgasıyla 4 hedefe kadar aralıksız alan saldırısı desteği sağlar.',
    spritePath: '/assets/helpers/ejderha_level_4.png',
    accentColor: '#EF4444',
    glowColor: '#FBBF24',
    attackIntervalSec: 0.65,
    maxTargets: 4,
    primaryHits: 2,
    waveRadiusPx: 210,
    upgradeFromPrevious: Object.freeze({
      productId: 'swamp_dragon_evo_3_to_4',
      fromLevel: 3,
      toLevel: 4,
      name: 'Ejderha Gelişimi · Sv. 3 → 4',
      defaultTargetPriceTry: '179,99 TL',
      defaultTargetPriceSymbol: '₺179,99',
      bonusGold: 4000,
      bonusDiamonds: 100,
    }),
  }),
  5: Object.freeze({
    level: 5,
    name: 'Efsanevi Ejderha Hayaleti',
    attackTitle: 'Sürekli Efsanevi Ejderha Ateşi',
    tagline: 'Sürekli Saldırı · Efsanevi Ejderha Ateşi',
    description:
      'En üst seviye kesintisiz ejderha ateşiyle geniş alanda 5 hedefe kadar efsanevi alev fırtınası sürdürür.',
    spritePath: '/assets/helpers/ejderha_level_5.png',
    accentColor: '#DC2626',
    glowColor: '#FDE047',
    attackIntervalSec: 0.55,
    maxTargets: 5,
    primaryHits: 3,
    waveRadiusPx: 260,
    upgradeFromPrevious: Object.freeze({
      productId: 'swamp_dragon_evo_4_to_5',
      fromLevel: 4,
      toLevel: 5,
      name: 'Ejderha Gelişimi · Sv. 4 → 5',
      defaultTargetPriceTry: '239,99 TL',
      defaultTargetPriceSymbol: '₺239,99',
      bonusGold: 5000,
      bonusDiamonds: 150,
    }),
  }),
});

export const DRAGON_SINGLE_UPGRADES: readonly DragonSingleUpgradeSpec[] = Object.freeze([
  DRAGON_EVOLUTION_STAGES[2].upgradeFromPrevious!,
  DRAGON_EVOLUTION_STAGES[3].upgradeFromPrevious!,
  DRAGON_EVOLUTION_STAGES[4].upgradeFromPrevious!,
  DRAGON_EVOLUTION_STAGES[5].upgradeFromPrevious!,
]);

export type DragonFullEvolutionProductId =
  | 'swamp_dragon_full_evo_from_1'
  | 'swamp_dragon_full_evo_from_2'
  | 'swamp_dragon_full_evo_from_3';

export interface DragonFullEvolutionOffer {
  readonly productId: DragonFullEvolutionProductId;
  readonly fromLevel: 1 | 2 | 3;
  readonly targetLevel: 5;
  readonly remainingStages: readonly DragonUpgradeStage[];
  readonly name: string;
  readonly defaultTargetPriceTry: string;
  readonly defaultTargetPriceSymbol: string;
  readonly originalSumTry: string;
  readonly discountPercent: number;
  readonly totalBonusGold: number;
  readonly totalBonusDiamonds: number;
}

export const DRAGON_FULL_EVOLUTION_OFFERS: readonly DragonFullEvolutionOffer[] = Object.freeze([
  Object.freeze({
    productId: 'swamp_dragon_full_evo_from_1',
    fromLevel: 1,
    targetLevel: 5,
    remainingStages: Object.freeze([2, 3, 4, 5] as const),
    name: 'Tam Gelişim Paketi (Sv. 2 → 5)',
    defaultTargetPriceTry: '529,99 TL',
    defaultTargetPriceSymbol: '₺529,99',
    originalSumTry: '659,96 TL',
    discountPercent: 20,
    totalBonusGold: 14000,
    totalBonusDiamonds: 375,
  }),
  Object.freeze({
    productId: 'swamp_dragon_full_evo_from_2',
    fromLevel: 2,
    targetLevel: 5,
    remainingStages: Object.freeze([3, 4, 5] as const),
    name: 'Tam Gelişim Paketi (Sv. 3 → 5)',
    defaultTargetPriceTry: '449,99 TL',
    defaultTargetPriceSymbol: '₺449,99',
    originalSumTry: '559,97 TL',
    discountPercent: 20,
    totalBonusGold: 12000,
    totalBonusDiamonds: 325,
  }),
  Object.freeze({
    productId: 'swamp_dragon_full_evo_from_3',
    fromLevel: 3,
    targetLevel: 5,
    remainingStages: Object.freeze([4, 5] as const),
    name: 'Tam Gelişim Paketi (Sv. 4 → 5)',
    defaultTargetPriceTry: '339,99 TL',
    defaultTargetPriceSymbol: '₺339,99',
    originalSumTry: '419,98 TL',
    discountPercent: 19,
    totalBonusGold: 9000,
    totalBonusDiamonds: 250,
  }),
]);

export function clampDragonEvolutionLevel(level: number): DragonEvolutionLevel {
  if (!Number.isFinite(level)) return 1;
  const clamped = Math.max(1, Math.min(DRAGON_MAX_EVOLUTION_LEVEL, Math.floor(level)));
  return clamped as DragonEvolutionLevel;
}

export function getDragonEvolutionStage(level: number): DragonEvolutionStageSpec {
  return DRAGON_EVOLUTION_STAGES[clampDragonEvolutionLevel(level)];
}

export function getDragonNextSingleUpgrade(currentLevel: number): DragonSingleUpgradeSpec | null {
  if (!Number.isFinite(currentLevel)) return null;
  const lv = Math.floor(currentLevel);
  if (lv < 1 || lv >= DRAGON_MAX_EVOLUTION_LEVEL) return null;
  const nextStage = (lv + 1) as DragonUpgradeStage;
  return DRAGON_EVOLUTION_STAGES[nextStage].upgradeFromPrevious;
}

/**
 * Computes the dynamic "Tam Gelişim Paketi" offer strictly for REMAINING stages.
 * - Level 1: covers Stages 2, 3, 4, 5 (529,99 TL · +14.000 Altın + 375 Elmas)
 * - Level 2: covers ONLY Stages 3, 4, 5 (449,99 TL · +12.000 Altın + 325 Elmas)
 * - Level 3: covers ONLY Stages 4, 5 (339,99 TL · +9.000 Altın + 250 Elmas)
 * - Level 4: returns null (only single Sv. 4 → 5 upgrade remains; never re-sells completed stages)
 * - Level 5: returns null (completely hidden at max level)
 */
export function getDragonFullEvolutionOffer(currentLevel: number): DragonFullEvolutionOffer | null {
  if (!Number.isFinite(currentLevel)) return null;
  const lv = Math.floor(currentLevel);
  if (lv < 1 || lv >= 4) return null;
  return DRAGON_FULL_EVOLUTION_OFFERS.find((o) => o.fromLevel === lv) ?? null;
}

// ----------------------------------------------------------------------------
// 3C. Unified 12-Helper Independent 5-Stage Evolution System (60 Authentic PNGs)
//     Every basic & advanced catalog helper scales independently across Levels 1..5.
//     Proposed Gold / Gold+Crystal upgrade costs are centralized here and remain
//     strictly gated (`HELPER_UPGRADE_PRICING_APPROVED = false`) until player/owner approval.
// ----------------------------------------------------------------------------

export type HelperEvolutionLevel = 1 | 2 | 3 | 4 | 5;
export type HelperUpgradeTransitionFrom = 1 | 2 | 3 | 4;

export const HELPER_EVOLUTION_MAX_LEVEL: HelperEvolutionLevel = 5;

export const HELPER_EVOLUTION_FILE_KEYS: Readonly<Record<CatalogHelperId, string>> = Object.freeze({
  helper_mushroom: 'mantar',
  helper_candle: 'mum',
  helper_pirate: 'korsan',
  helper_slime: 'balcik',
  helper_detective: 'dedektif',
  helper_pumpkin: 'kabak',
  helper_spark: 'kivilcim',
  helper_machinist: 'makinist',
  helper_frost: 'buzul',
  helper_shadow: 'golge',
  helper_electric: 'elektrik',
  helper_dragon: 'ejderha',
});

export interface CatalogHelperEvolutionStageSpec {
  readonly helperId: CatalogHelperId;
  readonly level: HelperEvolutionLevel;
  readonly name: string;
  readonly attackTitle: string;
  readonly tagline: string;
  readonly spritePath: string;
  readonly attackIntervalSec: number;
  readonly maxTargets: number;
  readonly primaryHits: number;
  readonly fieldRadiusPx?: number;
  readonly chainRadiusPx?: number;
  readonly slowDurationSec?: number;
  readonly freezeDurationSec?: number;
  readonly stunDurationSec?: number;
  readonly tapSupportInterval?: number;
  readonly poisonSlowSec?: number;
  readonly bonusBurnHits?: number;
}

function helperStagePath(helperId: CatalogHelperId, level: HelperEvolutionLevel): string {
  return `/assets/helpers/${HELPER_EVOLUTION_FILE_KEYS[helperId]}_level_${level}.png`;
}

function makeStage(
  helperId: CatalogHelperId,
  level: HelperEvolutionLevel,
  spec: Omit<CatalogHelperEvolutionStageSpec, 'helperId' | 'level' | 'spritePath'>
): CatalogHelperEvolutionStageSpec {
  return Object.freeze({
    helperId,
    level,
    spritePath: helperStagePath(helperId, level),
    ...spec,
  });
}

export const CATALOG_HELPER_EVOLUTION_STAGES: Readonly<
  Record<CatalogHelperId, Readonly<Record<HelperEvolutionLevel, CatalogHelperEvolutionStageSpec>>>
> = Object.freeze({
  // --- 6 TEMEL YARDIMCI HAYALET ---
  helper_mushroom: Object.freeze({
    1: makeStage('helper_mushroom', 1, {
      name: 'Başlangıç Mantar',
      attackTitle: 'Temel Spor Saldırısı',
      tagline: '12 sn’de Temel Spor Saldırısı',
      attackIntervalSec: 12.0,
      maxTargets: 1,
      primaryHits: 1,
    }),
    2: makeStage('helper_mushroom', 2, {
      name: 'Güçlenen Mantar',
      attackTitle: 'Hızlı Spor Saldırısı',
      tagline: '10,5 sn’de Hızlı Spor Saldırısı',
      attackIntervalSec: 10.5,
      maxTargets: 1,
      primaryHits: 1,
      poisonSlowSec: 1.2,
    }),
    3: makeStage('helper_mushroom', 3, {
      name: 'Zehirli Spor Mantar',
      attackTitle: 'Zehirli Spor Saldırısı',
      tagline: '9,2 sn’de Zehirli Spor Saldırısı',
      attackIntervalSec: 9.2,
      maxTargets: 1,
      primaryHits: 2,
      poisonSlowSec: 2.0,
    }),
    4: makeStage('helper_mushroom', 4, {
      name: 'Bataklık Muhafızı Mantar',
      attackTitle: 'Çoklu Spor Saldırısı',
      tagline: '8 sn’de Çoklu Spor Saldırısı',
      attackIntervalSec: 8.0,
      maxTargets: 2,
      primaryHits: 2,
      fieldRadiusPx: 165,
      poisonSlowSec: 2.4,
    }),
    5: makeStage('helper_mushroom', 5, {
      name: 'Efsanevi Mantar',
      attackTitle: 'Geniş Alan Spor Patlaması',
      tagline: '6,8 sn’de Geniş Alan Spor Patlaması',
      attackIntervalSec: 6.8,
      maxTargets: 3,
      primaryHits: 2,
      fieldRadiusPx: 215,
      poisonSlowSec: 2.8,
    }),
  }),

  helper_candle: Object.freeze({
    1: makeStage('helper_candle', 1, {
      name: 'Başlangıç Mum',
      attackTitle: 'Temel Alev Saldırısı',
      tagline: '12 sn’de Temel Alev Saldırısı',
      attackIntervalSec: 12.0,
      maxTargets: 1,
      primaryHits: 1,
    }),
    2: makeStage('helper_candle', 2, {
      name: 'Parlayan Mum',
      attackTitle: 'Hızlı Ateş Topu',
      tagline: '10,5 sn’de Hızlı Ateş Topu',
      attackIntervalSec: 10.5,
      maxTargets: 1,
      primaryHits: 1,
      bonusBurnHits: 1,
    }),
    3: makeStage('helper_candle', 3, {
      name: 'Büyülü Mum',
      attackTitle: 'Yanma Etkili Saldırı',
      tagline: '9,2 sn’de Yanma Etkili Saldırı',
      attackIntervalSec: 9.2,
      maxTargets: 1,
      primaryHits: 2,
      bonusBurnHits: 1,
    }),
    4: makeStage('helper_candle', 4, {
      name: 'Bataklık Ateş Muhafızı',
      attackTitle: 'Çoklu Ateş Dalgası',
      tagline: '8 sn’de Çoklu Ateş Dalgası',
      attackIntervalSec: 8.0,
      maxTargets: 2,
      primaryHits: 2,
      fieldRadiusPx: 160,
      bonusBurnHits: 1,
    }),
    5: makeStage('helper_candle', 5, {
      name: 'Efsanevi Alev Mumu',
      attackTitle: 'Geniş Alan Ateş Patlaması',
      tagline: '6,8 sn’de Geniş Alan Ateş Patlaması',
      attackIntervalSec: 6.8,
      maxTargets: 3,
      primaryHits: 2,
      fieldRadiusPx: 220,
      bonusBurnHits: 1,
    }),
  }),

  helper_pirate: Object.freeze({
    1: makeStage('helper_pirate', 1, {
      name: 'Başlangıç Korsan',
      attackTitle: 'Temel Korsan Saldırısı',
      tagline: '12 sn’de Temel Korsan Saldırısı',
      attackIntervalSec: 12.0,
      maxTargets: 1,
      primaryHits: 1,
    }),
    2: makeStage('helper_pirate', 2, {
      name: 'Güçlenen Korsan',
      attackTitle: 'Hızlı Bıçak Fırlatma',
      tagline: '10,2 sn’de Hızlı Bıçak Fırlatma',
      attackIntervalSec: 10.2,
      maxTargets: 1,
      primaryHits: 2,
    }),
    3: makeStage('helper_pirate', 3, {
      name: 'Hayalet Kaptan',
      attackTitle: 'Güçlü Kılıç Enerjisi',
      tagline: '9 sn’de Güçlü Kılıç Enerjisi',
      attackIntervalSec: 9.0,
      maxTargets: 2,
      primaryHits: 2,
    }),
    4: makeStage('helper_pirate', 4, {
      name: 'Bataklık Korsan Kaptanı',
      attackTitle: 'Çoklu Kılıç Dalgası',
      tagline: '7,8 sn’de Çoklu Kılıç Dalgası',
      attackIntervalSec: 7.8,
      maxTargets: 2,
      primaryHits: 2,
      fieldRadiusPx: 170,
    }),
    5: makeStage('helper_pirate', 5, {
      name: 'Efsanevi Hayalet Korsan',
      attackTitle: 'Geniş Alan Korsan Dalgası',
      tagline: '6,6 sn’de Geniş Alan Korsan Dalgası',
      attackIntervalSec: 6.6,
      maxTargets: 3,
      primaryHits: 3,
      fieldRadiusPx: 225,
    }),
  }),

  helper_slime: Object.freeze({
    1: makeStage('helper_slime', 1, {
      name: 'Başlangıç Balçık',
      attackTitle: 'Tek Hedefe Balçık Damlası',
      tagline: '12 sn’de Tek Hedefe Balçık Damlası',
      attackIntervalSec: 12.0,
      maxTargets: 1,
      primaryHits: 1,
    }),
    2: makeStage('helper_slime', 2, {
      name: 'Yapışkan Balçık',
      attackTitle: 'Çift Yapışkan Balçık Topu',
      tagline: '10,5 sn’de Çift Yapışkan Balçık Topu',
      attackIntervalSec: 10.5,
      maxTargets: 2,
      primaryHits: 1,
      slowDurationSec: 1.5,
    }),
    3: makeStage('helper_slime', 3, {
      name: 'Zehirli Bataklık Balçığı',
      attackTitle: 'Zehirli Balçık Saldırısı',
      tagline: '9,2 sn’de Zehirli Balçık Saldırısı',
      attackIntervalSec: 9.2,
      maxTargets: 2,
      primaryHits: 2,
      poisonSlowSec: 2.2,
    }),
    4: makeStage('helper_slime', 4, {
      name: 'Bataklık Balçık Canavarı',
      attackTitle: 'Çoklu Balçık Dalgası',
      tagline: '8 sn’de Çoklu Balçık Dalgası',
      attackIntervalSec: 8.0,
      maxTargets: 3,
      primaryHits: 2,
      fieldRadiusPx: 175,
      poisonSlowSec: 2.5,
    }),
    5: makeStage('helper_slime', 5, {
      name: 'Efsanevi Bataklık Balçığı',
      attackTitle: 'Efsanevi Balçık Patlaması',
      tagline: '6,8 sn’de Efsanevi Balçık Patlaması',
      attackIntervalSec: 6.8,
      maxTargets: 4,
      primaryHits: 2,
      fieldRadiusPx: 230,
      poisonSlowSec: 3.0,
    }),
  }),

  helper_detective: Object.freeze({
    1: makeStage('helper_detective', 1, {
      name: 'Başlangıç Dedektif',
      attackTitle: 'Temel Dedektif Saldırısı',
      tagline: '12 sn’de Temel Dedektif Saldırısı',
      attackIntervalSec: 12.0,
      maxTargets: 1,
      primaryHits: 1,
    }),
    2: makeStage('helper_detective', 2, {
      name: 'İz Sürücü Dedektif',
      attackTitle: 'Büyüteç Enerji Işını',
      tagline: '10,4 sn’de Büyüteç Enerji Işını',
      attackIntervalSec: 10.4,
      maxTargets: 1,
      primaryHits: 2,
    }),
    3: makeStage('helper_detective', 3, {
      name: 'Gizem Avcısı',
      attackTitle: 'Zayıf Nokta Hassas Saldırı',
      tagline: '9 sn’de Zayıf Nokta Hassas Saldırı',
      attackIntervalSec: 9.0,
      maxTargets: 1,
      primaryHits: 3,
    }),
    4: makeStage('helper_detective', 4, {
      name: 'Bataklık Baş Dedektifi',
      attackTitle: 'Çoklu Hedef Işın Saldırısı',
      tagline: '7,8 sn’de Çoklu Hedef Işın Saldırısı',
      attackIntervalSec: 7.8,
      maxTargets: 2,
      primaryHits: 2,
    }),
    5: makeStage('helper_detective', 5, {
      name: 'Efsanevi Gizem Dedektifi',
      attackTitle: 'Geniş Alan Eş Zamanlı Saldırı',
      tagline: '6,6 sn’de Geniş Alan Eş Zamanlı Saldırı',
      attackIntervalSec: 6.6,
      maxTargets: 3,
      primaryHits: 3,
      fieldRadiusPx: 225,
    }),
  }),

  helper_pumpkin: Object.freeze({
    1: makeStage('helper_pumpkin', 1, {
      name: 'Başlangıç Kabak',
      attackTitle: 'Tek Hedefe Balkabağı Tohumu',
      tagline: '12 sn’de Tek Hedefe Balkabağı Tohumu',
      attackIntervalSec: 12.0,
      maxTargets: 1,
      primaryHits: 1,
    }),
    2: makeStage('helper_pumpkin', 2, {
      name: 'Ateşli Kabak',
      attackTitle: 'Yanma Etkili Ateşli Tohumlar',
      tagline: '10,5 sn’de Yanma Etkili Ateşli Tohumlar',
      attackIntervalSec: 10.5,
      maxTargets: 1,
      primaryHits: 2,
      bonusBurnHits: 1,
    }),
    3: makeStage('helper_pumpkin', 3, {
      name: 'Patlayıcı Kabak',
      attackTitle: 'Küçük Alan Hasarlı Kabak Bombaları',
      tagline: '9,2 sn’de Kabak Bombaları',
      attackIntervalSec: 9.2,
      maxTargets: 2,
      primaryHits: 2,
      fieldRadiusPx: 145,
      bonusBurnHits: 1,
    }),
    4: makeStage('helper_pumpkin', 4, {
      name: 'Bataklık Kabak Muhafızı',
      attackTitle: 'Geniş Patlama ve Yanma Alanı',
      tagline: '8 sn’de Geniş Patlama ve Yanma Alanı',
      attackIntervalSec: 8.0,
      maxTargets: 3,
      primaryHits: 2,
      fieldRadiusPx: 195,
      bonusBurnHits: 1,
    }),
    5: makeStage('helper_pumpkin', 5, {
      name: 'Efsanevi Kabak',
      attackTitle: 'Efsanevi Geniş Alan Kabak Patlaması',
      tagline: '6,8 sn’de Efsanevi Kabak Patlaması',
      attackIntervalSec: 6.8,
      maxTargets: 4,
      primaryHits: 2,
      fieldRadiusPx: 245,
      bonusBurnHits: 1,
    }),
  }),

  // --- 5 GELİŞMİŞ KRİSTAL YARDIMCI HAYALET ---
  helper_spark: Object.freeze({
    1: makeStage('helper_spark', 1, {
      name: 'Temel Kıvılcım',
      attackTitle: 'Hızlı Elektrik Kıvılcımı',
      tagline: '5,5 sn’de Hızlı Zincirleme Elektrik',
      attackIntervalSec: 5.5,
      maxTargets: 3,
      primaryHits: 1,
      chainRadiusPx: 260,
    }),
    2: makeStage('helper_spark', 2, {
      name: 'Elektrik Ustası',
      attackTitle: 'Seri Elektrik Darbeleri',
      tagline: '5,1 sn’de Seri Elektrik Darbeleri',
      attackIntervalSec: 5.1,
      maxTargets: 3,
      primaryHits: 2,
      chainRadiusPx: 280,
    }),
    3: makeStage('helper_spark', 3, {
      name: 'Zincir Yıldırım Hayaleti',
      attackTitle: 'Zincirleme Yıldırım',
      tagline: '4,8 sn’de Zincirleme Yıldırım',
      attackIntervalSec: 4.8,
      maxTargets: 4,
      primaryHits: 2,
      chainRadiusPx: 310,
    }),
    4: makeStage('helper_spark', 4, {
      name: 'Fırtına Muhafızı',
      attackTitle: 'Geniş Zincir Saldırısı',
      tagline: '4,5 sn’de Geniş Zincir Saldırısı',
      attackIntervalSec: 4.5,
      maxTargets: 4,
      primaryHits: 2,
      chainRadiusPx: 345,
    }),
    5: makeStage('helper_spark', 5, {
      name: 'Efsanevi Kıvılcım',
      attackTitle: 'Efsanevi Zincir Yıldırım',
      tagline: '4,1 sn’de Efsanevi Zincir Yıldırım',
      attackIntervalSec: 4.1,
      maxTargets: 5,
      primaryHits: 3,
      chainRadiusPx: 390,
    }),
  }),

  helper_machinist: Object.freeze({
    1: makeStage('helper_machinist', 1, {
      name: 'Temel Makinist',
      attackTitle: 'Temel Mekanik Enerji Saldırısı',
      tagline: '6 sn’de Mekanik Piston & Drone Desteği',
      attackIntervalSec: 6.0,
      maxTargets: 2,
      primaryHits: 1,
      tapSupportInterval: 8,
    }),
    2: makeStage('helper_machinist', 2, {
      name: 'Mekanik Usta',
      attackTitle: 'Hızlı Otomatik Mekanik Saldırı',
      tagline: '5,5 sn’de Hızlı Otomatik Mekanik Saldırı',
      attackIntervalSec: 5.5,
      maxTargets: 2,
      primaryHits: 1,
      tapSupportInterval: 7,
    }),
    3: makeStage('helper_machinist', 3, {
      name: 'Otomasyon Makinisti',
      attackTitle: 'Seri Aparat Saldırısı',
      tagline: '5,1 sn’de Seri Aparat Saldırısı',
      attackIntervalSec: 5.1,
      maxTargets: 3,
      primaryHits: 2,
      tapSupportInterval: 6,
    }),
    4: makeStage('helper_machinist', 4, {
      name: 'Bataklık Makine Muhafızı',
      attackTitle: 'Çoklu Otomatik Saldırı',
      tagline: '4,7 sn’de Çoklu Otomatik Saldırı',
      attackIntervalSec: 4.7,
      maxTargets: 3,
      primaryHits: 2,
      tapSupportInterval: 5,
    }),
    5: makeStage('helper_machinist', 5, {
      name: 'Efsanevi Makinist',
      attackTitle: 'Efsanevi Otomatik Mekanizma',
      tagline: '4,3 sn’de Efsanevi Otomatik Mekanizma',
      attackIntervalSec: 4.3,
      maxTargets: 4,
      primaryHits: 2,
      tapSupportInterval: 4,
    }),
  }),

  helper_frost: Object.freeze({
    1: makeStage('helper_frost', 1, {
      name: 'Temel Buzul',
      attackTitle: 'Tek Hedefe Küçük Buz Saldırısı',
      tagline: '6 sn’de Buz Dalgası & Dondurma',
      attackIntervalSec: 6.0,
      maxTargets: 3,
      primaryHits: 1,
      freezeDurationSec: 1.6,
      slowDurationSec: 2.4,
    }),
    2: makeStage('helper_frost', 2, {
      name: 'Kristal Buzul',
      attackTitle: 'Hızlı Buz ve Güçlü Yavaşlatma',
      tagline: '5,6 sn’de Hızlı Buz ve Güçlü Yavaşlatma',
      attackIntervalSec: 5.6,
      maxTargets: 3,
      primaryHits: 1,
      freezeDurationSec: 1.9,
      slowDurationSec: 2.9,
    }),
    3: makeStage('helper_frost', 3, {
      name: 'Dondurucu Ruh',
      attackTitle: 'Çoklu Hedefe Kısa Süreli Dondurma',
      tagline: '5,2 sn’de Çoklu Hedefe Dondurma',
      attackIntervalSec: 5.2,
      maxTargets: 4,
      primaryHits: 2,
      freezeDurationSec: 2.2,
      slowDurationSec: 3.3,
    }),
    4: makeStage('helper_frost', 4, {
      name: 'Bataklık Buz Muhafızı',
      attackTitle: 'Geniş Alan Buz Dalgası ve Dondurma',
      tagline: '4,8 sn’de Geniş Alan Buz Dalgası',
      attackIntervalSec: 4.8,
      maxTargets: 4,
      primaryHits: 2,
      fieldRadiusPx: 210,
      freezeDurationSec: 2.5,
      slowDurationSec: 3.7,
    }),
    5: makeStage('helper_frost', 5, {
      name: 'Efsanevi Buzul',
      attackTitle: 'Efsanevi Buz Fırtınası',
      tagline: '4,4 sn’de Efsanevi Buz Fırtınası',
      attackIntervalSec: 4.4,
      maxTargets: 5,
      primaryHits: 2,
      fieldRadiusPx: 265,
      freezeDurationSec: 2.9,
      slowDurationSec: 4.2,
    }),
  }),

  helper_shadow: Object.freeze({
    1: makeStage('helper_shadow', 1, {
      name: 'Temel Gölge',
      attackTitle: 'Tek Hedefe Karanlık Darbe',
      tagline: '6 sn’de Gölge Işınlanma & Pençe Alanı',
      attackIntervalSec: 6.0,
      maxTargets: 3,
      primaryHits: 2,
    }),
    2: makeStage('helper_shadow', 2, {
      name: 'Karanlık Savaşçı',
      attackTitle: 'Hızlı Gölge Pençesi',
      tagline: '5,5 sn’de Hızlı Gölge Pençesi',
      attackIntervalSec: 5.5,
      maxTargets: 3,
      primaryHits: 2,
    }),
    3: makeStage('helper_shadow', 3, {
      name: 'Gölge Avcısı',
      attackTitle: 'Çoklu Gölge Sıçraması',
      tagline: '5,1 sn’de Çoklu Gölge Sıçraması',
      attackIntervalSec: 5.1,
      maxTargets: 4,
      primaryHits: 2,
    }),
    4: makeStage('helper_shadow', 4, {
      name: 'Bataklığın Karanlık Muhafızı',
      attackTitle: 'Alan Tabanlı Gölge Saldırısı',
      tagline: '4,7 sn’de Alan Tabanlı Gölge Saldırısı',
      attackIntervalSec: 4.7,
      maxTargets: 4,
      primaryHits: 3,
      fieldRadiusPx: 205,
    }),
    5: makeStage('helper_shadow', 5, {
      name: 'Efsanevi Gölge',
      attackTitle: 'Efsanevi Gölge Fırtınası',
      tagline: '4,3 sn’de Efsanevi Gölge Fırtınası',
      attackIntervalSec: 4.3,
      maxTargets: 5,
      primaryHits: 3,
      fieldRadiusPx: 260,
    }),
  }),

  helper_electric: Object.freeze({
    1: makeStage('helper_electric', 1, {
      name: 'Temel Elektrik Hayaleti',
      attackTitle: 'Küçük Elektrik Kıvılcımı',
      tagline: '6 sn’de Elektrik Enerji Alanı & Sersemletme',
      attackIntervalSec: 6.0,
      maxTargets: 3,
      primaryHits: 1,
      fieldRadiusPx: 220,
      stunDurationSec: 1.4,
    }),
    2: makeStage('helper_electric', 2, {
      name: 'Güçlenen Elektrik',
      attackTitle: 'Yoğun Elektrik Boşalması',
      tagline: '5,6 sn’de Yoğun Elektrik Boşalması',
      attackIntervalSec: 5.6,
      maxTargets: 3,
      primaryHits: 2,
      fieldRadiusPx: 245,
      stunDurationSec: 1.6,
    }),
    3: makeStage('helper_electric', 3, {
      name: 'Elektrik Alanı',
      attackTitle: 'Bölgesel Elektrik Alanı',
      tagline: '5,2 sn’de Bölgesel Elektrik Alanı',
      attackIntervalSec: 5.2,
      maxTargets: 4,
      primaryHits: 2,
      fieldRadiusPx: 275,
      stunDurationSec: 1.9,
    }),
    4: makeStage('helper_electric', 4, {
      name: 'Yüksek Voltaj',
      attackTitle: 'Geniş Alan ve Sersemletme',
      tagline: '4,8 sn’de Yüksek Voltaj Sersemletme',
      attackIntervalSec: 4.8,
      maxTargets: 4,
      primaryHits: 2,
      fieldRadiusPx: 310,
      stunDurationSec: 2.2,
    }),
    5: makeStage('helper_electric', 5, {
      name: 'Efsanevi Elektrik Hayaleti',
      attackTitle: 'Efsanevi Alan Boşalması',
      tagline: '4,4 sn’de Efsanevi Alan Boşalması',
      attackIntervalSec: 4.4,
      maxTargets: 5,
      primaryHits: 3,
      fieldRadiusPx: 350,
      stunDurationSec: 2.6,
    }),
  }),

  // --- EFSANEVİ EJDERHA (Syncs with DRAGON_EVOLUTION_STAGES) ---
  helper_dragon: Object.freeze({
    1: makeStage('helper_dragon', 1, {
      name: DRAGON_EVOLUTION_STAGES[1].name,
      attackTitle: DRAGON_EVOLUTION_STAGES[1].attackTitle,
      tagline: DRAGON_EVOLUTION_STAGES[1].tagline,
      attackIntervalSec: DRAGON_EVOLUTION_STAGES[1].attackIntervalSec,
      maxTargets: DRAGON_EVOLUTION_STAGES[1].maxTargets,
      primaryHits: DRAGON_EVOLUTION_STAGES[1].primaryHits,
      fieldRadiusPx: DRAGON_EVOLUTION_STAGES[1].waveRadiusPx,
    }),
    2: makeStage('helper_dragon', 2, {
      name: DRAGON_EVOLUTION_STAGES[2].name,
      attackTitle: DRAGON_EVOLUTION_STAGES[2].attackTitle,
      tagline: DRAGON_EVOLUTION_STAGES[2].tagline,
      attackIntervalSec: DRAGON_EVOLUTION_STAGES[2].attackIntervalSec,
      maxTargets: DRAGON_EVOLUTION_STAGES[2].maxTargets,
      primaryHits: DRAGON_EVOLUTION_STAGES[2].primaryHits,
      fieldRadiusPx: DRAGON_EVOLUTION_STAGES[2].waveRadiusPx,
    }),
    3: makeStage('helper_dragon', 3, {
      name: DRAGON_EVOLUTION_STAGES[3].name,
      attackTitle: DRAGON_EVOLUTION_STAGES[3].attackTitle,
      tagline: DRAGON_EVOLUTION_STAGES[3].tagline,
      attackIntervalSec: DRAGON_EVOLUTION_STAGES[3].attackIntervalSec,
      maxTargets: DRAGON_EVOLUTION_STAGES[3].maxTargets,
      primaryHits: DRAGON_EVOLUTION_STAGES[3].primaryHits,
      fieldRadiusPx: DRAGON_EVOLUTION_STAGES[3].waveRadiusPx,
    }),
    4: makeStage('helper_dragon', 4, {
      name: DRAGON_EVOLUTION_STAGES[4].name,
      attackTitle: DRAGON_EVOLUTION_STAGES[4].attackTitle,
      tagline: DRAGON_EVOLUTION_STAGES[4].tagline,
      attackIntervalSec: DRAGON_EVOLUTION_STAGES[4].attackIntervalSec,
      maxTargets: DRAGON_EVOLUTION_STAGES[4].maxTargets,
      primaryHits: DRAGON_EVOLUTION_STAGES[4].primaryHits,
      fieldRadiusPx: DRAGON_EVOLUTION_STAGES[4].waveRadiusPx,
    }),
    5: makeStage('helper_dragon', 5, {
      name: DRAGON_EVOLUTION_STAGES[5].name,
      attackTitle: DRAGON_EVOLUTION_STAGES[5].attackTitle,
      tagline: DRAGON_EVOLUTION_STAGES[5].tagline,
      attackIntervalSec: DRAGON_EVOLUTION_STAGES[5].attackIntervalSec,
      maxTargets: DRAGON_EVOLUTION_STAGES[5].maxTargets,
      primaryHits: DRAGON_EVOLUTION_STAGES[5].primaryHits,
      fieldRadiusPx: DRAGON_EVOLUTION_STAGES[5].waveRadiusPx,
    }),
  }),
});

export function clampCatalogHelperEvolutionLevel(level: number): HelperEvolutionLevel {
  if (!Number.isFinite(level)) return 1;
  const clamped = Math.max(1, Math.min(HELPER_EVOLUTION_MAX_LEVEL, Math.floor(level)));
  return clamped as HelperEvolutionLevel;
}

export function getCatalogHelperStage(
  helperId: CatalogHelperId,
  level: number
): CatalogHelperEvolutionStageSpec {
  return CATALOG_HELPER_EVOLUTION_STAGES[helperId][clampCatalogHelperEvolutionLevel(level)];
}

export interface HelperStageUpgradeCost {
  readonly fromLevel: HelperUpgradeTransitionFrom;
  readonly toLevel: 2 | 3 | 4 | 5;
  readonly gold: number;
  readonly crystal: number;
}

/**
 * Centralized approval gate for the 11 Gold/Crystal catalog helpers' proposed 5-stage upgrade costs.
 * MUST remain `false` until the proposed pricing table is explicitly approved by the user/owner.
 * (Dragon's real-money Google Play 5-stage evolution remains independently active.)
 */
export const HELPER_UPGRADE_PRICING_APPROVED = false;

/**
 * Helper Ghost upgrade Gold multiplier (1.5× increase applied strictly to Gold upgrade costs;
 * Crystal costs and Dragon real-money upgrades remain completely unchanged).
 */
export const HELPER_UPGRADE_GOLD_MULTIPLIER = 1.5;

type NonDragonCatalogHelperId = Exclude<CatalogHelperId, typeof DRAGON_HELPER_ID>;

function scaleHelperUpgradeGold(baseGold: number): number {
  return Math.round(baseGold * HELPER_UPGRADE_GOLD_MULTIPLIER);
}

function buildHelperUpgradeSchedule(
  g12: number,
  g23: number,
  g34: number,
  c34: number,
  g45: number,
  c45: number
): Readonly<Record<HelperUpgradeTransitionFrom, HelperStageUpgradeCost>> {
  return Object.freeze({
    1: Object.freeze({ fromLevel: 1, toLevel: 2, gold: scaleHelperUpgradeGold(g12), crystal: 0 }),
    2: Object.freeze({ fromLevel: 2, toLevel: 3, gold: scaleHelperUpgradeGold(g23), crystal: 0 }),
    3: Object.freeze({ fromLevel: 3, toLevel: 4, gold: scaleHelperUpgradeGold(g34), crystal: c34 }),
    4: Object.freeze({ fromLevel: 4, toLevel: 5, gold: scaleHelperUpgradeGold(g45), crystal: c45 }),
  });
}

/**
 * Proposed 5-stage upgrade pricing table (Gold-only for 1→2 & 2→3; Gold+Crystal for 3→4 & 4→5).
 * Calibrated against measured Level 1..20 economy (~437-539 gold per difficulty + chests/quests/daily)
 * and existing base helper prices (4.000-5.000 Altın / 100-200 Kristal).
 * NOT directly activated for player spending while `HELPER_UPGRADE_PRICING_APPROVED === false`.
 */
export const PROPOSED_HELPER_UPGRADE_COSTS: Readonly<
  Record<NonDragonCatalogHelperId, Readonly<Record<HelperUpgradeTransitionFrom, HelperStageUpgradeCost>>>
> = Object.freeze({
  // 6 Basic Helpers (Base 4.000 / 4.500 / 5.000 Altın)
  helper_mushroom: buildHelperUpgradeSchedule(1500, 3000, 4500, 20, 7500, 45),
  helper_candle: buildHelperUpgradeSchedule(1500, 3000, 4500, 20, 7500, 45),
  helper_pirate: buildHelperUpgradeSchedule(1750, 3500, 5000, 25, 8500, 50),
  helper_slime: buildHelperUpgradeSchedule(1750, 3500, 5000, 25, 8500, 50),
  helper_detective: buildHelperUpgradeSchedule(2000, 4000, 5500, 30, 9500, 60),
  helper_pumpkin: buildHelperUpgradeSchedule(2000, 4000, 5500, 30, 9500, 60),

  // 5 Advanced Crystal Helpers (Base 100 / 150 / 200 Kristal)
  helper_spark: buildHelperUpgradeSchedule(2500, 5000, 7500, 40, 12000, 80),
  helper_machinist: buildHelperUpgradeSchedule(2500, 5000, 7500, 40, 12000, 80),
  helper_frost: buildHelperUpgradeSchedule(3000, 6000, 9000, 50, 14500, 100),
  helper_shadow: buildHelperUpgradeSchedule(3000, 6000, 9000, 50, 14500, 100),
  helper_electric: buildHelperUpgradeSchedule(3500, 7000, 10500, 65, 17000, 125),
});

export function isHelperUpgradePricingApproved(helperId: CatalogHelperId): boolean {
  if (helperId === DRAGON_HELPER_ID) return true;
  return HELPER_UPGRADE_PRICING_APPROVED;
}

export function getProposedHelperUpgradeCost(
  helperId: CatalogHelperId,
  currentLevel: number
): HelperStageUpgradeCost | null {
  if (helperId === DRAGON_HELPER_ID) return null;
  if (!Number.isFinite(currentLevel)) return null;
  const lv = Math.floor(currentLevel);
  if (lv < 1 || lv >= HELPER_EVOLUTION_MAX_LEVEL) return null;
  const schedule = PROPOSED_HELPER_UPGRADE_COSTS[helperId];
  return schedule[lv as HelperUpgradeTransitionFrom] ?? null;
}

/**
 * Dynamically sorts helper ghost definitions from cheapest to most expensive.
 * Same-priced helpers stay adjacent via deterministic `sortOrder` & Turkish name tie-breakers.
 * Automatically re-orders whenever prices change in centralized config.
 */
export function sortCatalogHelpersByPrice(
  helpers: readonly CatalogHelperDefinition[]
): CatalogHelperDefinition[] {
  return [...helpers].sort((a, b) => {
    if (a.price !== b.price) return a.price - b.price;
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.name.localeCompare(b.name, 'tr');
  });
}

export function isCatalogHelperPremiumPackOnly(id: string): boolean {
  if (!isCatalogHelperId(id)) return false;
  return CATALOG_HELPER_DEFINITIONS[id].purchaseChannel === 'legendary_premium_pack';
}

/**
 * Returns catalog helpers filtered by optional tier (`basic` | `advanced`) and
 * automatically sorted from cheapest to most expensive.
 * By default, excludes separate Legendary Premium Package helpers (e.g. Ejderha Hayalet)
 * from normal shop currency listings unless `options.includePremiumPacks` is true.
 */
export function getSortedCatalogHelpers(
  tier?: CatalogHelperTier,
  priceOverrides?: Partial<Record<CatalogHelperId, number>>,
  options?: { readonly includePremiumPacks?: boolean }
): CatalogHelperDefinition[] {
  const includePremiumPacks = options?.includePremiumPacks === true;
  const base = CATALOG_HELPER_IDS.map((id) => {
    const def = CATALOG_HELPER_DEFINITIONS[id];
    const overridePrice = priceOverrides?.[id];
    if (typeof overridePrice === 'number' && Number.isFinite(overridePrice) && overridePrice > 0) {
      return { ...def, price: Math.floor(overridePrice) };
    }
    return def;
  });
  const filtered = base.filter((d) => {
    if (tier && d.tier !== tier) return false;
    if (!includePremiumPacks && d.purchaseChannel === 'legendary_premium_pack') return false;
    return true;
  });
  return sortCatalogHelpersByPrice(filtered);
}

/**
 * Returns separate Legendary Premium Package helpers (currently Ejderha Hayalet),
 * intentionally isolated from the normal diamond shop price catalog.
 */
export function getLegendaryPremiumPackHelpers(): CatalogHelperDefinition[] {
  return CATALOG_HELPER_IDS.map((id) => CATALOG_HELPER_DEFINITIONS[id]).filter(
    (d) => d.purchaseChannel === 'legendary_premium_pack'
  );
}

export const CATALOG_HELPERS_LIST: readonly CatalogHelperDefinition[] = Object.freeze([
  ...getSortedCatalogHelpers('basic'),
  ...getSortedCatalogHelpers('advanced', undefined, { includePremiumPacks: true }),
]);

export function getCatalogHelperDefinition(id: string): CatalogHelperDefinition | null {
  return isCatalogHelperId(id) ? CATALOG_HELPER_DEFINITIONS[id] : null;
}

// ----------------------------------------------------------------------------
// 4. Dual-Condition Shop Lock System (Player Level + Difficulty Unlock)
//    - Gold-priced products require BOTH player level AND difficulty unlock.
//    - Real-money products NEVER have level or difficulty locks.
//    - Diamond-priced products follow configurable policy (level silhouette).
// ----------------------------------------------------------------------------

export interface ShopPurchaseLockInput {
  readonly paymentCurrency: 'gold' | 'crystal' | 'real_money';
  readonly requiredLevel?: number;
  readonly requiredDifficulty?: DifficultyId;
  readonly playerMaxLevel: number;
  readonly unlockedDifficulties: readonly DifficultyId[];
  /** Existing permanent silhouette unlocks never re-lock */
  readonly permanentlyUnlocked?: boolean;
}

export interface ShopPurchaseLockResult {
  readonly allowed: boolean;
  readonly levelMet: boolean;
  readonly difficultyMet: boolean;
  readonly missingLevel: number | null;
  readonly missingDifficulty: DifficultyId | null;
  readonly reason: string | null;
}

/**
 * Derives which difficulties the player has unlocked/proven progression in
 * without ever taking away existing gold or penalizing Bebek/Çocuk players.
 */
export function getUnlockedDifficultiesFromMapStore(
  mapStore: WorldMapProgressStore
): readonly DifficultyId[] {
  const unlocked = new Set<DifficultyId>(['very_easy']); // Bebek always open

  const hasClearedAny = (diff: DifficultyId): boolean => {
    const p = mapStore.byDifficulty[diff];
    if (!p) return false;
    return Object.keys(p.completedLevels).length > 0 || p.highestUnlockedLevel > 1;
  };
  const maxLvl = (diff: DifficultyId): number => {
    const p = mapStore.byDifficulty[diff];
    if (!p) return 1;
    const completed = Object.keys(p.completedLevels).map(Number).filter(Number.isFinite);
    return Math.max(p.highestUnlockedLevel || 1, completed.length ? Math.max(...completed) : 1);
  };

  if (hasClearedAny('easy') || maxLvl('very_easy') >= 5) unlocked.add('easy');
  if (hasClearedAny('normal') || maxLvl('easy') >= 10) unlocked.add('normal');
  if (hasClearedAny('hard') || maxLvl('normal') >= 10) unlocked.add('hard');
  if (hasClearedAny('master') || Boolean(mapStore.byDifficulty.hard?.completedLevels[10]?.completed)) {
    unlocked.add('master');
  }

  // If a higher difficulty is unlocked, ensure all lower difficulties are also marked unlocked
  const highestIdx = DIFFICULTY_ORDER.reduce(
    (best, d, idx) => (unlocked.has(d) ? Math.max(best, idx) : best),
    0
  );
  for (let i = 0; i <= highestIdx; i++) {
    unlocked.add(DIFFICULTY_ORDER[i]);
  }

  return DIFFICULTY_ORDER.filter((d) => unlocked.has(d));
}

export function getPlayerMaxLevelFromMapStore(mapStore: WorldMapProgressStore): number {
  let maxLevel = 1;
  for (const diff of DIFFICULTY_ORDER) {
    const p = mapStore.byDifficulty[diff];
    if (!p) continue;
    maxLevel = Math.max(maxLevel, Math.floor(p.highestUnlockedLevel || 1));
    for (const k of Object.keys(p.completedLevels)) {
      const lv = Number(k);
      if (Number.isFinite(lv) && p.completedLevels[lv]?.completed) {
        maxLevel = Math.max(maxLevel, lv);
      }
    }
  }
  return maxLevel;
}

export function evaluateShopPurchaseLock(input: ShopPurchaseLockInput): ShopPurchaseLockResult {
  // Real-money products NEVER have level or difficulty locks
  if (input.paymentCurrency === 'real_money') {
    return {
      allowed: true,
      levelMet: true,
      difficultyMet: true,
      missingLevel: null,
      missingDifficulty: null,
      reason: null,
    };
  }

  const reqLevel = Math.max(1, Math.floor(input.requiredLevel ?? 1));
  const reqDiff = input.requiredDifficulty ? resolveDifficultyId(input.requiredDifficulty) : null;
  const levelMet = Boolean(input.permanentlyUnlocked) || input.playerMaxLevel >= reqLevel;

  const checkDifficulty =
    input.paymentCurrency === 'gold'
      ? Boolean(reqDiff)
      : Boolean(reqDiff) && HELPER_ECONOMY_POLICY.requireDifficultyLockForDiamonds;

  const difficultyMet =
    !checkDifficulty ||
    !reqDiff ||
    input.unlockedDifficulties.includes(reqDiff);

  if (levelMet && difficultyMet) {
    return {
      allowed: true,
      levelMet: true,
      difficultyMet: true,
      missingLevel: null,
      missingDifficulty: null,
      reason: null,
    };
  }

  const parts: string[] = [];
  if (!levelMet) parts.push(`Seviye ${reqLevel}`);
  if (!difficultyMet && reqDiff) {
    parts.push(`${DIFFICULTY_DISPLAY_NAMES[reqDiff]} zorluğu`);
  }

  return {
    allowed: false,
    levelMet,
    difficultyMet,
    missingLevel: levelMet ? null : reqLevel,
    missingDifficulty: difficultyMet ? null : reqDiff,
    reason: `Kilitli: ${parts.join(' + ')} gerekli.`,
  };
}

// ----------------------------------------------------------------------------
// 5. Daily Deals Multi-Buy Pricing Configuration (1x / 2x / 3x Max Cap)
// ----------------------------------------------------------------------------

export type DailyDealQuantity = 1 | 2 | 3;

export const DAILY_DEAL_MULTI_BUY_CONFIG = Object.freeze({
  maxQuantity: 3 as const,
  /** Extra discount percentage added on top of base daily discount for bulk quantity */
  bonusDiscountByQuantity: Object.freeze<Record<DailyDealQuantity, number>>({
    1: 0,
    2: 2,
    3: 4,
  }),
  /** Hard ceiling on combined daily + multi-buy discount to protect economy balance */
  maxCombinedDiscountPercent: 36,
});

export interface DailyDealMultiBuyPricing {
  readonly quantity: DailyDealQuantity;
  readonly baseUnitPrice: number;
  readonly baseDailyDiscountPercent: number;
  readonly multiBuyBonusPercent: number;
  readonly effectiveCombinedDiscountPercent: number;
  readonly discountCapped: boolean;
  readonly originalTotalPrice: number;
  readonly finalTotalPrice: number;
  readonly savedAmount: number;
}

export function calculateDailyDealMultiBuyPricing(
  baseUnitPrice: number,
  baseDailyDiscountPercent: number,
  quantity: number
): DailyDealMultiBuyPricing | null {
  const safeQty = Math.floor(quantity);
  if (safeQty < 1 || safeQty > DAILY_DEAL_MULTI_BUY_CONFIG.maxQuantity) {
    return null;
  }
  const qty = safeQty as DailyDealQuantity;
  const safeUnit = Math.max(1, Math.floor(baseUnitPrice));
  const safeDailyPct = Math.max(0, Math.min(80, Math.floor(baseDailyDiscountPercent)));
  const bonusPct = DAILY_DEAL_MULTI_BUY_CONFIG.bonusDiscountByQuantity[qty];
  const rawCombined = safeDailyPct + bonusPct;
  const effectiveCombined = Math.min(
    DAILY_DEAL_MULTI_BUY_CONFIG.maxCombinedDiscountPercent,
    rawCombined
  );
  const originalTotal = safeUnit * qty;
  const rawFinal = Math.round(originalTotal * (1 - effectiveCombined / 100));
  const finalTotal = Math.max(qty, rawFinal);

  return {
    quantity: qty,
    baseUnitPrice: safeUnit,
    baseDailyDiscountPercent: safeDailyPct,
    multiBuyBonusPercent: bonusPct,
    effectiveCombinedDiscountPercent: effectiveCombined,
    discountCapped: rawCombined > DAILY_DEAL_MULTI_BUY_CONFIG.maxCombinedDiscountPercent,
    originalTotalPrice: originalTotal,
    finalTotalPrice: finalTotal,
    savedAmount: Math.max(0, originalTotal - finalTotal),
  };
}

/**
 * Centralized standard multi-buy configuration for shop items & chests.
 * Single transaction cap: max 3 units.
 * Discounts apply to the TOTAL purchase price:
 *   - 1 unit: 0% discount (normal price)
 *   - 2 units: 2% discount off total
 *   - 3 units: 4% discount off total
 */
export type ShopMultiBuyQuantity = 1 | 2 | 3;

export const SHOP_MULTI_BUY_CONFIG = Object.freeze({
  maxQuantity: 3 as const,
  discountPercentByQuantity: Object.freeze<Record<ShopMultiBuyQuantity, number>>({
    1: 0,
    2: 2,
    3: 4,
  }),
});

export interface ShopMultiBuyPricing {
  readonly quantity: ShopMultiBuyQuantity;
  readonly unitPrice: number;
  readonly originalTotalPrice: number;
  readonly discountPercent: number;
  readonly finalTotalPrice: number;
  readonly savedAmount: number;
}

/**
 * Calculates total multi-buy pricing for any Gold or Crystal shop item.
 * Strictly rejects quantities < 1, > 3, or non-integer values by returning `null`.
 */
export function calculateShopMultiBuyPricing(
  unitPrice: number,
  quantity: number
): ShopMultiBuyPricing | null {
  if (
    !Number.isFinite(quantity) ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > SHOP_MULTI_BUY_CONFIG.maxQuantity
  ) {
    return null;
  }
  const qty = quantity as ShopMultiBuyQuantity;
  const safeUnit = Math.max(1, Math.floor(Number.isFinite(unitPrice) ? unitPrice : 1));
  const originalTotalPrice = safeUnit * qty;
  const discountPercent = SHOP_MULTI_BUY_CONFIG.discountPercentByQuantity[qty];
  const rawFinal = Math.round(originalTotalPrice * (1 - discountPercent / 100));
  const finalTotalPrice = Math.max(qty, rawFinal);

  return Object.freeze({
    quantity: qty,
    unitPrice: safeUnit,
    originalTotalPrice,
    discountPercent,
    finalTotalPrice,
    savedAmount: Math.max(0, originalTotalPrice - finalTotalPrice),
  });
}

/**
 * Gold lock thresholds for standard Magic Item 3x packs and gold shop chests
 * (requires BOTH player level AND unlocked difficulty; never blocks real-money items
 * and keeps 1x starter items accessible).
 */
export const GOLD_SHOP_DUAL_LOCKS: Readonly<
  Record<string, { readonly requiredLevel: number; readonly requiredDifficulty: DifficultyId }>
> = Object.freeze({
  ability_magic_lantern_3x: { requiredLevel: 6, requiredDifficulty: 'easy' },
  ability_hourglass_3x: { requiredLevel: 6, requiredDifficulty: 'easy' },
  ability_gold_magnet_3x: { requiredLevel: 6, requiredDifficulty: 'easy' },
  shop_chest_gold: { requiredLevel: 4, requiredDifficulty: 'very_easy' },
});

