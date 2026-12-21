import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_ORDER,
  type DifficultyId,
  getDifficultyProfile,
  resolveDifficultyId,
} from './difficulty';
import { getCharacterDefinition } from './characters';
import { ABILITY_IDS, ABILITY_MAX_CHARGES, isAbilityId } from './abilities';
import {
  creditGoldToWallet,
  formatLocalDateKey,
  grantAbilityChargeToWallet,
  grantRewardCosmeticToWallet,
  type GoldWalletState,
  type WalletStorageLike,
} from './goldEconomy';
import { MAX_GAME_LEVEL, MAX_PLAYABLE_RELEASE_LEVEL } from './levels';
import type { WorldMapProgressStore } from './mapProgress';
import {
  getShopCatalogItem,
  SHOP_CATALOG,
  type ShopCatalogItem,
  type ShopItemRarity,
} from './shopCatalog';
import { GHOST_LEVEL_INTRO_DESCRIPTIONS } from './ghostIntroCatalog';
import type { GhostKind } from './types';

// ============================================================================
// Stage 9 — Level 1–20 Collection Book, Daily Quests, Permanent Achievements,
// Earned Treasure Chests & Per-Difficulty Level 5/10/15/20 Milestones
// ============================================================================

export const PROGRESSION_STORAGE_KEY = 'swamp_ghost_progression_v1';
const MAX_PROCESSED_COMPLETION_IDS = 120;

export type CollectionGroupId = 'first_group' | 'second_group' | 'boss';

export interface GhostCollectionEntryDefinition {
  readonly id: string;
  readonly kind: GhostKind;
  readonly isBoss: boolean;
  readonly group: CollectionGroupId;
  readonly name: string;
  readonly unlockLevel: number;
  readonly description: string;
  readonly tapHint: string;
  /** Strictly true ONLY for Level 20 Dev Ghost Boss */
  readonly bossOnly?: boolean;
}

/**
 * Authoritative Level 1–20 playable Collection Book catalog (12 entries total):
 * - 5 First Group ghosts (Levels 1–5)
 * - 5 Second Group ghosts (Levels 11–15)
 * - 2 First-Release Bosses (Level 10 Rare Ghost Boss & Level 20 Dev Ghost Boss ONLY)
 *
 * Strictly excludes Level 21–50 bosses (angry_boss, poison_balloon, swamp_monster).
 */
export const COLLECTION_CATALOG: readonly GhostCollectionEntryDefinition[] = Object.freeze([
  // 1. Grup — Bataklık Bölgesi (Level 1–9)
  {
    id: 'ghost_normal',
    kind: 'normal',
    isBoss: false,
    group: 'first_group',
    name: 'Normal Hayalet',
    unlockLevel: 1,
    description: GHOST_LEVEL_INTRO_DESCRIPTIONS.normal,
    tapHint: '1 dokunuş',
  },
  {
    id: 'ghost_small',
    kind: 'small',
    isBoss: false,
    group: 'first_group',
    name: 'Küçük Hayalet',
    unlockLevel: 2,
    description: GHOST_LEVEL_INTRO_DESCRIPTIONS.small,
    tapHint: '1 dokunuş',
  },
  {
    id: 'ghost_approacher',
    kind: 'approacher',
    isBoss: false,
    group: 'first_group',
    name: 'Hızlı Hayalet',
    unlockLevel: 3,
    description: GHOST_LEVEL_INTRO_DESCRIPTIONS.approacher,
    tapHint: '1 dokunuş',
  },
  {
    id: 'ghost_tall',
    kind: 'tall',
    isBoss: false,
    group: 'first_group',
    name: 'Uzun Hayalet',
    unlockLevel: 4,
    description: GHOST_LEVEL_INTRO_DESCRIPTIONS.tall,
    tapHint: '2 dokunuş',
  },
  {
    id: 'ghost_fat',
    kind: 'fat',
    isBoss: false,
    group: 'first_group',
    name: 'Şişman Hayalet',
    unlockLevel: 5,
    description: GHOST_LEVEL_INTRO_DESCRIPTIONS.fat,
    tapHint: '3 dokunuş',
  },

  // 2. Grup — Gizemli Köy Bölgesi (Level 11–19)
  {
    id: 'ghost_scholar',
    kind: 'scholar',
    isBoss: false,
    group: 'second_group',
    name: 'Bilgin Hayalet',
    unlockLevel: 11,
    description: GHOST_LEVEL_INTRO_DESCRIPTIONS.scholar,
    tapHint: '1 dokunuş · Yüksek Puan',
  },
  {
    id: 'ghost_scary',
    kind: 'scary',
    isBoss: false,
    group: 'second_group',
    name: 'Korkunç Hayalet',
    unlockLevel: 12,
    description: GHOST_LEVEL_INTRO_DESCRIPTIONS.scary,
    tapHint: '2 dokunuş',
  },
  {
    id: 'ghost_fiery',
    kind: 'fiery',
    isBoss: false,
    group: 'second_group',
    name: 'Ateşli Hayalet',
    unlockLevel: 13,
    description: GHOST_LEVEL_INTRO_DESCRIPTIONS.fiery,
    tapHint: '2 dokunuş',
  },
  {
    id: 'ghost_prankster',
    kind: 'prankster',
    isBoss: false,
    group: 'second_group',
    name: 'Şakacı Hayalet',
    unlockLevel: 14,
    description: GHOST_LEVEL_INTRO_DESCRIPTIONS.prankster,
    tapHint: '2 dokunuş',
  },
  {
    id: 'ghost_wealthy',
    kind: 'wealthy',
    isBoss: false,
    group: 'second_group',
    name: 'Zengin Hayalet',
    unlockLevel: 15,
    description: GHOST_LEVEL_INTRO_DESCRIPTIONS.wealthy,
    tapHint: '1 dokunuş · Altın Ödülü',
  },

  // Bosslar — İlk Sürüm (Level 10 & Level 20)
  {
    id: 'boss_rare',
    kind: 'rare',
    isBoss: true,
    group: 'boss',
    name: 'Nadir Hayalet Boss',
    unlockLevel: 10,
    description: GHOST_LEVEL_INTRO_DESCRIPTIONS.boss_rare,
    tapHint: '50 dokunuş · Seviye 10 Boss',
  },
  {
    id: 'boss_giant',
    kind: 'giant',
    isBoss: true,
    group: 'boss',
    name: 'Dev Hayalet Boss',
    unlockLevel: 20,
    description: GHOST_LEVEL_INTRO_DESCRIPTIONS.boss_giant,
    tapHint: '100 dokunuş · Seviye 20 Boss',
    bossOnly: true,
  },
]);

export const COLLECTION_GROUP_LABELS: Readonly<Record<CollectionGroupId, string>> = Object.freeze({
  first_group: '1. GRUP · BATAKLIK (SV. 1–9)',
  second_group: '2. GRUP · GİZEMLİ KÖY (SV. 11–19)',
  boss: 'BOSSLAR (SV. 10 & SV. 20)',
});

export interface GhostCollectionRecord {
  readonly encountered: boolean;
  readonly encounteredCount: number;
  readonly caughtCount: number;
  readonly firstEncounteredAt: number | null;
  readonly firstCaughtAt: number | null;
  /** Optional golden collector's crest awarded from Treasure Chests for discovered ghosts */
  readonly goldCrestUnlocked?: boolean;
}

export function resolveCollectionEntryId(kind: GhostKind, isBoss: boolean): string | null {
  if (kind === 'giant') {
    // Dev Ghost is strictly shown ONLY as Level 20 Boss in the Level 1-20 Collection Book
    return isBoss ? 'boss_giant' : null;
  }
  if (kind === 'rare') {
    return 'boss_rare';
  }
  const found = COLLECTION_CATALOG.find((entry) => entry.kind === kind && entry.isBoss === isBoss);
  if (found) return found.id;
  // Regular ghosts never match boss-only entries
  if (!isBoss) {
    const regular = COLLECTION_CATALOG.find((entry) => entry.kind === kind && !entry.isBoss);
    return regular?.id ?? null;
  }
  return null;
}

// ============================================================================
// B. Daily Quests (5-Difficulty Scaled, Deterministic Daily Rotation)
// ============================================================================

export type DailyQuestMetric =
  | 'catch_normal'
  | 'combo_x5'
  | 'complete_level'
  | 'collect_gold'
  | 'defeat_boss'
  | 'valid_taps';

export type TreasureChestType = 'normal' | 'gold' | 'special';

export interface DailyQuestTemplate {
  readonly id: string;
  readonly metric: DailyQuestMetric;
  readonly title: string;
  readonly descriptionTemplate: string;
  /** Difficulty-scaled target values: Bebek easiest -> Usta hardest */
  readonly targetsByDifficulty: Readonly<Record<DifficultyId, number>>;
  readonly rewardGold: number;
  readonly rewardChest: TreasureChestType | null;
}

export const DAILY_QUEST_TEMPLATES: readonly DailyQuestTemplate[] = Object.freeze([
  {
    id: 'dq_catch_normal',
    metric: 'catch_normal',
    title: 'Hayalet Avı',
    descriptionTemplate: '{target} normal hayalet yakala.',
    targetsByDifficulty: Object.freeze({
      very_easy: 8,
      easy: 14,
      normal: 22,
      hard: 30,
      master: 40,
    }),
    rewardGold: 3,
    rewardChest: null,
  },
  {
    id: 'dq_complete_level',
    metric: 'complete_level',
    title: 'Bölüm Fatihi',
    descriptionTemplate: '{target} bölüm tamamla.',
    targetsByDifficulty: Object.freeze({
      very_easy: 1,
      easy: 1,
      normal: 2,
      hard: 2,
      master: 3,
    }),
    rewardGold: 4,
    rewardChest: 'normal',
  },
  {
    id: 'dq_combo_x5',
    metric: 'combo_x5',
    title: 'Combo x5 Ustası',
    descriptionTemplate: 'Combo x5 seviyesine {target} kez ulaş.',
    targetsByDifficulty: Object.freeze({
      very_easy: 1,
      easy: 1,
      normal: 2,
      hard: 2,
      master: 3,
    }),
    rewardGold: 5,
    rewardChest: null,
  },
  {
    id: 'dq_collect_gold',
    metric: 'collect_gold',
    title: 'Altın Toplayıcı',
    descriptionTemplate: 'Oyunda toplam {target} altın topla.',
    targetsByDifficulty: Object.freeze({
      very_easy: 10,
      easy: 18,
      normal: 28,
      hard: 40,
      master: 55,
    }),
    rewardGold: 4,
    rewardChest: null,
  },
  {
    id: 'dq_defeat_boss',
    metric: 'defeat_boss',
    title: 'Boss Meydan Okuması',
    descriptionTemplate: '{target} Boss yen (Seviye 10 veya 20).',
    targetsByDifficulty: Object.freeze({
      very_easy: 1,
      easy: 1,
      normal: 1,
      hard: 1,
      master: 2,
    }),
    rewardGold: 7,
    rewardChest: 'gold',
  },
  {
    id: 'dq_valid_taps',
    metric: 'valid_taps',
    title: 'Keskin Dokunuş',
    descriptionTemplate: 'Hayaletlere {target} başarılı dokunuş yap.',
    targetsByDifficulty: Object.freeze({
      very_easy: 12,
      easy: 22,
      normal: 34,
      hard: 48,
      master: 65,
    }),
    rewardGold: 3,
    rewardChest: null,
  },
]);

export interface ActiveDailyQuestView {
  readonly id: string;
  readonly templateId?: string;
  readonly metric: DailyQuestMetric;
  readonly title: string;
  readonly description: string;
  readonly progress: number;
  readonly target: number;
  readonly completed: boolean;
  readonly claimed: boolean;
  readonly rewardGold: number;
  readonly rewardChest: TreasureChestType | null;
  readonly tier?: number;
}

export interface ActiveDailyQuestSlot {
  readonly instanceId: string;
  readonly templateId: string;
  readonly metric: DailyQuestMetric;
  readonly tier: number;
  readonly baseline: number;
  readonly targetMultiplier: number;
}

export interface CompletedDailyQuestRecord {
  readonly instanceId: string;
  readonly templateId: string;
  readonly title: string;
  readonly description: string;
  readonly completedAtMs: number;
  readonly dateKey: string;
  readonly rewardGold: number;
  readonly rewardChest: TreasureChestType | null;
}

export interface CompletedAchievementRecord {
  readonly id: string;
  readonly baseId: string;
  readonly tier: number;
  readonly title: string;
  readonly description: string;
  readonly completedAtMs: number;
  readonly rewardGold: number;
  readonly rewardChest: TreasureChestType;
}

function hashDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

/**
 * Deterministically picks 4 balanced Daily Quests for a given local YYYY-MM-DD date.
 * Always includes `dq_catch_normal` and `dq_complete_level`, plus 2 rotating special quests.
 */
export function selectDailyQuestIdsForDate(dateKey: string): readonly string[] {
  const rotatingPool = [
    'dq_combo_x5',
    'dq_collect_gold',
    'dq_defeat_boss',
    'dq_valid_taps',
  ] as const;
  const seed = hashDateKey(dateKey);
  const idxA = seed % rotatingPool.length;
  const idxB = (idxA + 1 + (Math.floor(seed / 7) % (rotatingPool.length - 1))) % rotatingPool.length;
  return ['dq_catch_normal', 'dq_complete_level', rotatingPool[idxA], rotatingPool[idxB]];
}

// ============================================================================
// C. Permanent Achievements (Level 1–20 Scope, One-Time Rewards)
// ============================================================================

export type AchievementMetric =
  | 'boss_defeats'
  | 'total_catches'
  | 'levels_completed'
  | 'three_star_clears'
  | 'combo_x5_hits'
  | 'collection_unlocked'
  | 'level_20_boss_defeats';

export interface AchievementDefinition {
  readonly id: string;
  readonly metric: AchievementMetric;
  readonly title: string;
  readonly description: string;
  readonly target: number;
  readonly rewardGold: number;
  readonly rewardChest: TreasureChestType;
}

export const ACHIEVEMENT_CATALOG: readonly AchievementDefinition[] = Object.freeze([
  {
    id: 'ach_first_boss',
    metric: 'boss_defeats',
    title: 'İlk Boss Zaferi',
    description: 'Seviye 10 veya Seviye 20 Boss’unu ilk kez yen.',
    target: 1,
    rewardGold: 10,
    rewardChest: 'gold',
  },
  {
    id: 'ach_catch_100',
    metric: 'total_catches',
    title: '100 Hayalet Avcısı',
    description: 'Toplam 100 hayalet yakala.',
    target: 100,
    rewardGold: 9,
    rewardChest: 'normal',
  },
  {
    id: 'ach_complete_10_levels',
    metric: 'levels_completed',
    title: 'Bataklık Gezgini',
    description: 'Seviye 1–20 arasında toplam 10 bölüm tamamla.',
    target: 10,
    rewardGold: 8,
    rewardChest: 'normal',
  },
  {
    id: 'ach_three_star',
    metric: 'three_star_clears',
    title: 'Kusursuz 3 Yıldız',
    description: 'Herhangi bir bölümü 3 yıldızla tamamla.',
    target: 1,
    rewardGold: 6,
    rewardChest: 'normal',
  },
  {
    id: 'ach_combo_x5',
    metric: 'combo_x5_hits',
    title: 'Combo x5 Şampiyonu',
    description: 'Kesintisiz yakalama ile Combo x5 çarpanına ulaş.',
    target: 1,
    rewardGold: 5,
    rewardChest: 'normal',
  },
  {
    id: 'ach_collection_6',
    metric: 'collection_unlocked',
    title: 'Koleksiyon Kaşifi',
    description: 'Hayalet Koleksiyon Kitabında 6 farklı hayalet keşfet.',
    target: 6,
    rewardGold: 8,
    rewardChest: 'gold',
  },
  {
    id: 'ach_collection_12',
    metric: 'collection_unlocked',
    title: 'Bataklık Ansiklopedisi',
    description: 'Seviye 1–20 koleksiyonundaki tüm 12 hayaleti keşfet.',
    target: COLLECTION_CATALOG.length,
    rewardGold: 18,
    rewardChest: 'special',
  },
  {
    id: 'ach_level_20_boss',
    metric: 'level_20_boss_defeats',
    title: 'İlk Sürüm Kahramanı',
    description: 'Seviye 20 Dev Hayalet Boss’unu yenerek ilk sürümü tamamla.',
    target: 1,
    rewardGold: 15,
    rewardChest: 'special',
  },
]);

export interface AchievementView extends AchievementDefinition {
  readonly baseId?: string;
  readonly tier?: number;
  readonly progress: number;
  readonly completed: boolean;
  readonly claimed: boolean;
}

// ============================================================================
// D. Treasure Chests (Earned-Only, Transparent Drop Odds, Zero Paid Gacha)
// ============================================================================

export type ChestDropCategory = 'gold' | 'ability' | 'effect' | 'collection';

export interface ChestDropRateRow {
  readonly category: ChestDropCategory;
  readonly label: string;
  /** Exact transparent probability percentage (sum of rows = 100) */
  readonly chancePercent: number;
  readonly detail: string;
}

export interface TreasureChestDefinition {
  readonly type: TreasureChestType;
  readonly name: string;
  readonly subtitle: string;
  readonly earnSourcesText: string;
  readonly goldRange: readonly [number, number];
  readonly abilityGrantCount: number;
  readonly duplicateAbilityGold: number;
  readonly duplicateEffectGold: number;
  readonly collectionBonusGold: number;
  readonly dropTable: readonly ChestDropRateRow[];
}

export const CHEST_TYPE_ORDER: readonly TreasureChestType[] = Object.freeze([
  'normal',
  'gold',
  'special',
]);

export const CHEST_DEFINITIONS: Readonly<Record<TreasureChestType, TreasureChestDefinition>> =
  Object.freeze({
    normal: Object.freeze({
      type: 'normal',
      name: 'Normal Sandık',
      subtitle: 'Her bölümde ilk 3 yıldız, günlük görev ve başarım ödülü',
      earnSourcesText: 'Satın alınamaz · Yalnızca altın (1–3) verir',
      goldRange: [1, 3] as const,
      abilityGrantCount: 0,
      duplicateAbilityGold: 3,
      duplicateEffectGold: 3,
      collectionBonusGold: 3,
      dropTable: Object.freeze<readonly ChestDropRateRow[]>([
        {
          category: 'gold',
          label: 'Altın (1–3)',
          chancePercent: 100,
          detail: 'Yalnızca 1–3 Altın (yetenek veya eşya vermez)',
        },
      ]),
    }),
    gold: Object.freeze({
      type: 'gold',
      name: 'Altın Sandık',
      subtitle: 'Boss başarımı, Boss görevi ve Seviye 10 / 15 kilometre taşı ödülü',
      earnSourcesText: 'Satın alınamaz · Çoğunlukla 2–3 altın, nadiren yetenek',
      goldRange: [2, 3] as const,
      abilityGrantCount: 1,
      duplicateAbilityGold: 3,
      duplicateEffectGold: 3,
      collectionBonusGold: 3,
      dropTable: Object.freeze<readonly ChestDropRateRow[]>([
        { category: 'gold', label: 'Altın (2–3)', chancePercent: 88, detail: '2–3 Altın' },
        {
          category: 'ability',
          label: 'Nadir Yetenek',
          chancePercent: 12,
          detail: '+1 Rastgele Yetenek (tümü doluysa +3 Altın)',
        },
      ]),
    }),
    special: Object.freeze({
      type: 'special',
      name: 'Özel Ödül Sandığı',
      subtitle: 'Her 10. seviye Boss (Sv. 10/20/30/40/50) ve büyük başarım ödülü',
      earnSourcesText: 'Satın alınamaz · Ana ödül yetenek, çok nadir 8–13 altın',
      goldRange: [8, 13] as const,
      abilityGrantCount: 2,
      duplicateAbilityGold: 8,
      duplicateEffectGold: 8,
      collectionBonusGold: 8,
      dropTable: Object.freeze<readonly ChestDropRateRow[]>([
        {
          category: 'ability',
          label: 'Özel Yetenek Paketi',
          chancePercent: 90,
          detail: '+2 Rastgele Yetenek (tümü doluysa +8 Altın)',
        },
        {
          category: 'gold',
          label: 'Çok Nadir Altın (8–13)',
          chancePercent: 10,
          detail: '8–13 Altın',
        },
      ]),
    }),
  });

export interface ChestOpenOutcome {
  readonly ok: boolean;
  readonly error?: string;
  readonly chestType: TreasureChestType;
  readonly rewardKind: 'gold' | 'ability' | 'effect' | 'collection';
  readonly goldAwarded: number;
  readonly itemAwarded: ShopCatalogItem | null;
  readonly collectionEntryAwarded?: GhostCollectionEntryDefinition | null;
  readonly convertedFromDuplicate: boolean;
  readonly headline: string;
  readonly subtext: string;
  readonly nextState: ProgressionState;
  readonly nextWallet: GoldWalletState;
}

// ============================================================================
// E. Level Milestones (Levels 5, 10, 15, 20 — Per Difficulty, Distinct from Boss Gold)
// ============================================================================

export type MilestoneLevel = 5 | 10 | 15 | 20;

export const MILESTONE_LEVELS: readonly MilestoneLevel[] = Object.freeze([5, 10, 15, 20]);

export interface LevelMilestoneDefinition {
  readonly level: MilestoneLevel;
  readonly title: string;
  readonly description: string;
  readonly rewardChest: TreasureChestType;
  readonly chestCount: number;
  /** Note clarifying Boss gold is paid separately on L10/L20 (zero double-payment) */
  readonly distinctRewardNote: string;
}

export const LEVEL_MILESTONE_DEFINITIONS: readonly LevelMilestoneDefinition[] = Object.freeze([
  {
    level: 5,
    title: 'Seviye 5 Kilometre Taşı',
    description: 'Bataklık bölgesinin yarısına ulaştın!',
    rewardChest: 'normal',
    chestCount: 1,
    distinctRewardNote: '1× Normal Sandık (her zorlukta ayrı kazanılır)',
  },
  {
    level: 10,
    title: 'Seviye 10 Kilometre Taşı',
    description: 'Nadir Hayalet Boss’unu yenip Harita 1’i tamamladın!',
    rewardChest: 'gold',
    chestCount: 1,
    distinctRewardNote: '1× Altın Sandık (Boss altın ödülünden ayrıdır)',
  },
  {
    level: 15,
    title: 'Seviye 15 Kilometre Taşı',
    description: 'Gizemli Köy’ün derinliklerinde ustalaştın!',
    rewardChest: 'gold',
    chestCount: 1,
    distinctRewardNote: '1× Altın Sandık (her zorlukta ayrı kazanılır)',
  },
  {
    level: 20,
    title: 'Seviye 20 İlk Sürüm Kilometre Taşı',
    description: 'Dev Hayalet Boss’unu yenip ilk sürümü tamamladın!',
    rewardChest: 'gold',
    chestCount: 1,
    distinctRewardNote: '1× Altın Sandık (Boss Özel Sandığı ve Boss altınından ayrıdır)',
  },
]);

/** Every level 1–50 grants 1 Normal Chest on first-time 3-star completion (per difficulty) */
export const THREE_STAR_CHEST_BONUS_LEVELS: readonly number[] = Object.freeze(
  Array.from({ length: MAX_GAME_LEVEL }, (_, i) => i + 1)
);

/** Every 10th Boss level (10, 20, 30, 40, 50) grants 1 Special Chest on first completion per difficulty */
export const BOSS_SPECIAL_CHEST_LEVELS: readonly number[] = Object.freeze([10, 20, 30, 40, 50]);

// ============================================================================
// Persisted Progression State
// ============================================================================

export interface DailyQuestProgressBucket {
  readonly catch_normal: number;
  readonly combo_x5: number;
  readonly complete_level: number;
  readonly collect_gold: number;
  readonly defeat_boss: number;
  readonly valid_taps: number;
}

export interface LifetimeProgressionStats {
  readonly totalCatches: number;
  readonly totalValidTaps: number;
  readonly totalBossDefeats: number;
  readonly level20BossDefeats: number;
  readonly totalLevelsCompleted: number;
  readonly totalThreeStarClears: number;
  readonly totalComboX5Hits: number;
  readonly totalChestsOpened: number;
}

export interface DifficultyMilestoneProgress {
  readonly unlockedLevels: readonly MilestoneLevel[];
  readonly claimedLevels: readonly MilestoneLevel[];
}

export interface ProgressionState {
  readonly version: 1;
  readonly collection: Readonly<Record<string, GhostCollectionRecord>>;
  /** Highest level reached/played independently on each of the 5 difficulties (gates Collection unlocks) */
  readonly highestReachedLevelByDifficulty: Readonly<Record<DifficultyId, number>>;
  readonly dailyDateKey: string;
  readonly dailyQuestIds: readonly string[];
  readonly dailyProgress: DailyQuestProgressBucket;
  readonly dailyClaimedIds: readonly string[];
  /** Active auto-replacing daily quest slots (optional for 100% backwards-compatible legacy saves) */
  readonly activeDailyQuestSlots?: readonly ActiveDailyQuestSlot[];
  /** Permanent completed daily quest history (never wiped on claim or date rollover) */
  readonly completedDailyQuestHistory?: readonly CompletedDailyQuestRecord[];
  /** Monotonic daily quest replacement sequence */
  readonly dailyQuestRotationSeq?: number;
  readonly stats: LifetimeProgressionStats;
  readonly claimedAchievementIds: readonly string[];
  /** Active achievement tier map by base catalog ID (optional for backwards-compatible legacy saves) */
  readonly activeAchievementTiers?: Readonly<Record<string, number>>;
  /** Snapshot metric baseline per base achievement ID when the current active tier started (so replacements start at 0) */
  readonly achievementBaselines?: Readonly<Record<string, number>>;
  /** Permanent completed achievement history (never wiped on claim) */
  readonly completedAchievementHistory?: readonly CompletedAchievementRecord[];
  readonly chests: Readonly<Record<TreasureChestType, number>>;
  readonly milestonesByDifficulty: Readonly<Record<DifficultyId, DifficultyMilestoneProgress>>;
  /** Keys of already-awarded first-time 3-star Normal Chests (`${diff}:L${level}`, Levels 1–50) */
  readonly awardedThreeStarChestKeys: readonly string[];
  /** Keys of already-awarded first-time Boss Special Chests (`${diff}:BOSS_L${level}`, Levels 10/20/30/40/50) */
  readonly awardedBossSpecialChestKeys: readonly string[];
  /** Deduplication ledger for completed level events */
  readonly processedCompletionIds: readonly string[];
}

function createEmptyCollectionRecord(): GhostCollectionRecord {
  return {
    encountered: false,
    encounteredCount: 0,
    caughtCount: 0,
    firstEncounteredAt: null,
    firstCaughtAt: null,
  };
}

function createEmptyReachedLevelsByDifficulty(): Record<DifficultyId, number> {
  return {
    very_easy: 0,
    easy: 0,
    normal: 0,
    hard: 0,
    master: 0,
  };
}

function createEmptyDailyProgress(): DailyQuestProgressBucket {
  return {
    catch_normal: 0,
    combo_x5: 0,
    complete_level: 0,
    collect_gold: 0,
    defeat_boss: 0,
    valid_taps: 0,
  };
}

function createEmptyMilestonesByDifficulty(): Record<DifficultyId, DifficultyMilestoneProgress> {
  return {
    very_easy: { unlockedLevels: [], claimedLevels: [] },
    easy: { unlockedLevels: [], claimedLevels: [] },
    normal: { unlockedLevels: [], claimedLevels: [] },
    hard: { unlockedLevels: [], claimedLevels: [] },
    master: { unlockedLevels: [], claimedLevels: [] },
  };
}

function buildInitialDailyQuestSlots(questIds: readonly string[]): ActiveDailyQuestSlot[] {
  const slots: ActiveDailyQuestSlot[] = [];
  for (const id of questIds) {
    const tpl = DAILY_QUEST_TEMPLATES.find((t) => t.id === id);
    if (!tpl) continue;
    slots.push({
      instanceId: tpl.id,
      templateId: tpl.id,
      metric: tpl.metric,
      tier: 1,
      baseline: 0,
      targetMultiplier: 1,
    });
  }
  return slots;
}

export function createInitialProgressionState(now: Date = new Date()): ProgressionState {
  const dateKey = formatLocalDateKey(now);
  const collection: Record<string, GhostCollectionRecord> = {};
  for (const entry of COLLECTION_CATALOG) {
    collection[entry.id] = createEmptyCollectionRecord();
  }
  const initialDailyIds = selectDailyQuestIdsForDate(dateKey);
  return {
    version: 1,
    collection,
    highestReachedLevelByDifficulty: createEmptyReachedLevelsByDifficulty(),
    dailyDateKey: dateKey,
    dailyQuestIds: initialDailyIds,
    dailyProgress: createEmptyDailyProgress(),
    dailyClaimedIds: [],
    activeDailyQuestSlots: buildInitialDailyQuestSlots(initialDailyIds),
    completedDailyQuestHistory: [],
    dailyQuestRotationSeq: 0,
    stats: {
      totalCatches: 0,
      totalValidTaps: 0,
      totalBossDefeats: 0,
      level20BossDefeats: 0,
      totalLevelsCompleted: 0,
      totalThreeStarClears: 0,
      totalComboX5Hits: 0,
      totalChestsOpened: 0,
    },
    claimedAchievementIds: [],
    activeAchievementTiers: {},
    achievementBaselines: {},
    completedAchievementHistory: [],
    chests: {
      normal: 0,
      gold: 0,
      special: 0,
    },
    milestonesByDifficulty: createEmptyMilestonesByDifficulty(),
    awardedThreeStarChestKeys: [],
    awardedBossSpecialChestKeys: [],
    processedCompletionIds: [],
  };
}

function sanitizeCount(val: unknown): number {
  const n = Math.floor(Number(val));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function sanitizeMilestoneArray(raw: unknown): MilestoneLevel[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set<MilestoneLevel>();
  for (const v of raw) {
    if (v === 5 || v === 10 || v === 15 || v === 20) {
      valid.add(v);
    }
  }
  return MILESTONE_LEVELS.filter((lv) => valid.has(lv));
}

export function normalizeProgressionState(
  raw: unknown,
  now: Date = new Date()
): ProgressionState {
  const fallback = createInitialProgressionState(now);
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;

  const todayKey = formatLocalDateKey(now);
  const rawDateKey =
    typeof obj.dailyDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.dailyDateKey)
      ? obj.dailyDateKey
      : todayKey;

  const isSameDay = rawDateKey === todayKey;
  const dailyQuestIds = selectDailyQuestIdsForDate(todayKey);

  // Normalize Collection (strictly limited to the 12 Level 1-20 catalog entries)
  const rawCollection =
    obj.collection && typeof obj.collection === 'object'
      ? (obj.collection as Record<string, unknown>)
      : {};
  const collection: Record<string, GhostCollectionRecord> = {};
  for (const entry of COLLECTION_CATALOG) {
    const rec =
      rawCollection[entry.id] && typeof rawCollection[entry.id] === 'object'
        ? (rawCollection[entry.id] as Record<string, unknown>)
        : null;
    const encounteredCount = sanitizeCount(rec?.encounteredCount);
    const caughtCount = sanitizeCount(rec?.caughtCount);
    const encountered = Boolean(rec?.encountered) || encounteredCount > 0 || caughtCount > 0;
    collection[entry.id] = {
      encountered,
      encounteredCount: Math.max(encountered ? 1 : 0, encounteredCount, caughtCount),
      caughtCount,
      firstEncounteredAt:
        typeof rec?.firstEncounteredAt === 'number' && Number.isFinite(rec.firstEncounteredAt)
          ? rec.firstEncounteredAt
          : null,
      firstCaughtAt:
        typeof rec?.firstCaughtAt === 'number' && Number.isFinite(rec.firstCaughtAt)
          ? rec.firstCaughtAt
          : null,
      goldCrestUnlocked: Boolean(rec?.goldCrestUnlocked),
    };
  }

  // Normalize Daily Progress (automatically refreshes when local date rolls over)
  const rawDaily =
    isSameDay && obj.dailyProgress && typeof obj.dailyProgress === 'object'
      ? (obj.dailyProgress as Record<string, unknown>)
      : {};
  const dailyProgress: DailyQuestProgressBucket = isSameDay
    ? {
        catch_normal: sanitizeCount(rawDaily.catch_normal),
        combo_x5: sanitizeCount(rawDaily.combo_x5),
        complete_level: sanitizeCount(rawDaily.complete_level),
        collect_gold: sanitizeCount(rawDaily.collect_gold),
        defeat_boss: sanitizeCount(rawDaily.defeat_boss),
        valid_taps: sanitizeCount(rawDaily.valid_taps),
      }
    : createEmptyDailyProgress();

  const validTemplateIds = new Set(DAILY_QUEST_TEMPLATES.map((t) => t.id));
  const dailyClaimedIds =
    isSameDay && Array.isArray(obj.dailyClaimedIds)
      ? Array.from(
          new Set(
            obj.dailyClaimedIds.filter(
              (id): id is string =>
                typeof id === 'string' &&
                id.length > 0 &&
                (validTemplateIds.has(id) || id.includes('__r'))
            )
          )
        )
      : [];

  const rawActiveDailySlots =
    isSameDay && Array.isArray(obj.activeDailyQuestSlots)
      ? obj.activeDailyQuestSlots
          .filter(
            (slot): slot is ActiveDailyQuestSlot =>
              Boolean(slot) &&
              typeof slot === 'object' &&
              typeof (slot as ActiveDailyQuestSlot).instanceId === 'string' &&
              validTemplateIds.has((slot as ActiveDailyQuestSlot).templateId)
          )
          .map((slot) => ({
            instanceId: slot.instanceId,
            templateId: slot.templateId,
            metric:
              DAILY_QUEST_TEMPLATES.find((t) => t.id === slot.templateId)?.metric ??
              slot.metric,
            tier: Math.max(1, sanitizeCount(slot.tier) || 1),
            baseline: sanitizeCount(slot.baseline),
            targetMultiplier:
              typeof slot.targetMultiplier === 'number' &&
              Number.isFinite(slot.targetMultiplier) &&
              slot.targetMultiplier >= 1
                ? slot.targetMultiplier
                : 1,
          }))
      : buildInitialDailyQuestSlots(dailyQuestIds);

  const activeDailyQuestSlots =
    rawActiveDailySlots.length > 0
      ? rawActiveDailySlots
      : buildInitialDailyQuestSlots(dailyQuestIds);

  const completedDailyQuestHistory: CompletedDailyQuestRecord[] = Array.isArray(
    obj.completedDailyQuestHistory
  )
    ? obj.completedDailyQuestHistory
        .filter(
          (rec): rec is CompletedDailyQuestRecord =>
            Boolean(rec) &&
            typeof rec === 'object' &&
            typeof (rec as CompletedDailyQuestRecord).instanceId === 'string' &&
            typeof (rec as CompletedDailyQuestRecord).title === 'string'
        )
        .slice(0, 120)
    : [];

  const dailyQuestRotationSeq = isSameDay ? sanitizeCount(obj.dailyQuestRotationSeq) : 0;

  // Normalize Lifetime Stats
  const rawStats =
    obj.stats && typeof obj.stats === 'object'
      ? (obj.stats as Record<string, unknown>)
      : {};
  const stats: LifetimeProgressionStats = {
    totalCatches: sanitizeCount(rawStats.totalCatches),
    totalValidTaps: sanitizeCount(rawStats.totalValidTaps),
    totalBossDefeats: sanitizeCount(rawStats.totalBossDefeats),
    level20BossDefeats: sanitizeCount(rawStats.level20BossDefeats),
    totalLevelsCompleted: sanitizeCount(rawStats.totalLevelsCompleted),
    totalThreeStarClears: sanitizeCount(rawStats.totalThreeStarClears),
    totalComboX5Hits: sanitizeCount(rawStats.totalComboX5Hits),
    totalChestsOpened: sanitizeCount(rawStats.totalChestsOpened),
  };

  // Normalize Achievements (preserve Tier 1 base IDs + Tier 2+ replacement IDs)
  const validAchSet = new Set(ACHIEVEMENT_CATALOG.map((a) => a.id));
  const claimedAchievementIds = Array.isArray(obj.claimedAchievementIds)
    ? Array.from(
        new Set(
          obj.claimedAchievementIds.filter(
            (id): id is string =>
              typeof id === 'string' &&
              id.length > 0 &&
              (validAchSet.has(id) ||
                Array.from(validAchSet).some((base) => id.startsWith(`${base}__t`)))
          )
        )
      )
    : [];

  const activeAchievementTiers: Record<string, number> = {};
  if (obj.activeAchievementTiers && typeof obj.activeAchievementTiers === 'object') {
    for (const [k, v] of Object.entries(obj.activeAchievementTiers as Record<string, unknown>)) {
      if (validAchSet.has(k)) {
        const tier = Math.max(1, sanitizeCount(v) || 1);
        activeAchievementTiers[k] = tier;
      }
    }
  }
  const achievementBaselines: Record<string, number> = {};
  if (obj.achievementBaselines && typeof obj.achievementBaselines === 'object') {
    for (const [k, v] of Object.entries(obj.achievementBaselines as Record<string, unknown>)) {
      if (validAchSet.has(k)) {
        achievementBaselines[k] = sanitizeCount(v);
      }
    }
  }
  const completedAchievementHistory: CompletedAchievementRecord[] = Array.isArray(
    obj.completedAchievementHistory
  )
    ? obj.completedAchievementHistory
        .filter(
          (rec): rec is CompletedAchievementRecord =>
            Boolean(rec) &&
            typeof rec === 'object' &&
            typeof (rec as CompletedAchievementRecord).id === 'string' &&
            typeof (rec as CompletedAchievementRecord).title === 'string'
        )
        .slice(0, 120)
    : [];

  // Backwards-compatible legacy save migration: if an old save had claimed Tier 1 achievements
  // without activeAchievementTiers/history yet, preserve them in history and advance to Tier 2.
  const recordedAchIds = new Set(completedAchievementHistory.map((h) => h.id));
  for (const baseAch of ACHIEVEMENT_CATALOG) {
    if (claimedAchievementIds.includes(baseAch.id)) {
      if (!recordedAchIds.has(baseAch.id)) {
        completedAchievementHistory.push({
          id: baseAch.id,
          baseId: baseAch.id,
          tier: 1,
          title: baseAch.title,
          description: baseAch.description,
          completedAtMs: now.getTime(),
          rewardGold: baseAch.rewardGold,
          rewardChest: baseAch.rewardChest,
        });
        recordedAchIds.add(baseAch.id);
      }
      if ((activeAchievementTiers[baseAch.id] ?? 1) < 2) {
        activeAchievementTiers[baseAch.id] = 2;
      }
    }
  }

  // Normalize Chest Inventory
  const rawChests =
    obj.chests && typeof obj.chests === 'object'
      ? (obj.chests as Record<string, unknown>)
      : {};
  const chests: Record<TreasureChestType, number> = {
    normal: sanitizeCount(rawChests.normal),
    gold: sanitizeCount(rawChests.gold),
    special: sanitizeCount(rawChests.special),
  };

  // Normalize Per-Difficulty Milestones
  const rawMilestones =
    obj.milestonesByDifficulty && typeof obj.milestonesByDifficulty === 'object'
      ? (obj.milestonesByDifficulty as Record<string, unknown>)
      : {};
  const milestonesByDifficulty = createEmptyMilestonesByDifficulty();
  for (const diff of DIFFICULTY_ORDER) {
    const entry =
      rawMilestones[diff] && typeof rawMilestones[diff] === 'object'
        ? (rawMilestones[diff] as Record<string, unknown>)
        : null;
    const claimed = sanitizeMilestoneArray(entry?.claimedLevels);
    const unlockedSet = new Set<MilestoneLevel>([
      ...sanitizeMilestoneArray(entry?.unlockedLevels),
      ...claimed,
    ]);
    milestonesByDifficulty[diff] = {
      unlockedLevels: MILESTONE_LEVELS.filter((lv) => unlockedSet.has(lv)),
      claimedLevels: claimed,
    };
  }

  // Normalize per-difficulty highest reached levels (migration-safe for existing saves)
  const rawReached =
    obj.highestReachedLevelByDifficulty &&
    typeof obj.highestReachedLevelByDifficulty === 'object'
      ? (obj.highestReachedLevelByDifficulty as Record<string, unknown>)
      : null;
  const highestReachedLevelByDifficulty = createEmptyReachedLevelsByDifficulty();
  if (rawReached) {
    for (const diff of DIFFICULTY_ORDER) {
      highestReachedLevelByDifficulty[diff] = Math.min(
        MAX_GAME_LEVEL,
        sanitizeCount(rawReached[diff])
      );
    }
  } else {
    // Legacy save migration: infer conservative reached level from previously unlocked milestones
    for (const diff of DIFFICULTY_ORDER) {
      const m = milestonesByDifficulty[diff];
      const maxM = m.unlockedLevels.length > 0 ? Math.max(...m.unlockedLevels) : 0;
      highestReachedLevelByDifficulty[diff] = maxM;
    }
  }

  const awardedThreeStarChestKeys = Array.isArray(obj.awardedThreeStarChestKeys)
    ? Array.from(
        new Set(
          obj.awardedThreeStarChestKeys.filter((k): k is string => typeof k === 'string')
        )
      ).slice(0, 300)
    : [];

  const awardedBossSpecialChestKeys = Array.isArray(obj.awardedBossSpecialChestKeys)
    ? Array.from(
        new Set(
          obj.awardedBossSpecialChestKeys.filter((k): k is string => typeof k === 'string')
        )
      ).slice(0, 60)
    : [];

  const processedCompletionIds = Array.isArray(obj.processedCompletionIds)
    ? Array.from(
        new Set(
          obj.processedCompletionIds.filter((k): k is string => typeof k === 'string')
        )
      ).slice(0, MAX_PROCESSED_COMPLETION_IDS)
    : [];

  return {
    version: 1,
    collection,
    highestReachedLevelByDifficulty,
    dailyDateKey: todayKey,
    dailyQuestIds,
    dailyProgress,
    dailyClaimedIds,
    activeDailyQuestSlots,
    completedDailyQuestHistory,
    dailyQuestRotationSeq,
    stats,
    claimedAchievementIds,
    activeAchievementTiers,
    achievementBaselines,
    completedAchievementHistory,
    chests,
    milestonesByDifficulty,
    awardedThreeStarChestKeys,
    awardedBossSpecialChestKeys,
    processedCompletionIds,
  };
}

export function loadProgressionState(
  storage?: WalletStorageLike | null,
  now: Date = new Date()
): ProgressionState {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return createInitialProgressionState(now);
  try {
    const raw = store.getItem(PROGRESSION_STORAGE_KEY);
    if (!raw) {
      const init = createInitialProgressionState(now);
      saveProgressionState(init, store);
      return init;
    }
    const normalized = normalizeProgressionState(JSON.parse(raw), now);
    // Persist immediately if date rolled over
    if (raw.indexOf(normalized.dailyDateKey) === -1) {
      saveProgressionState(normalized, store);
    }
    return normalized;
  } catch {
    return createInitialProgressionState(now);
  }
}

export function saveProgressionState(
  state: ProgressionState,
  storage?: WalletStorageLike | null
): boolean {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return false;
  try {
    store.setItem(PROGRESSION_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function refreshDailyQuestsIfNeeded(
  state: ProgressionState,
  now: Date = new Date()
): ProgressionState {
  const todayKey = formatLocalDateKey(now);
  if (state.dailyDateKey === todayKey) return state;
  const freshIds = selectDailyQuestIdsForDate(todayKey);
  return {
    ...state,
    dailyDateKey: todayKey,
    dailyQuestIds: freshIds,
    dailyProgress: createEmptyDailyProgress(),
    dailyClaimedIds: [],
    activeDailyQuestSlots: buildInitialDailyQuestSlots(freshIds),
    dailyQuestRotationSeq: 0,
  };
}

/**
 * Retroactively unlocks earned Level 5, 10, 15, 20 milestones from existing per-difficulty
 * map progress saves without claiming them automatically or duplicating rewards.
 */
export function syncMilestonesFromMapStore(
  state: ProgressionState,
  mapStore: WorldMapProgressStore
): ProgressionState {
  let changed = false;
  const nextMilestones = { ...state.milestonesByDifficulty };

  for (const diff of DIFFICULTY_ORDER) {
    const diffMap = mapStore.byDifficulty[diff];
    if (!diffMap) continue;
    const current = state.milestonesByDifficulty[diff] ?? {
      unlockedLevels: [],
      claimedLevels: [],
    };
    const unlockedSet = new Set<MilestoneLevel>(current.unlockedLevels);
    for (const lv of MILESTONE_LEVELS) {
      if (diffMap.completedLevels[lv]) {
        if (!unlockedSet.has(lv)) {
          unlockedSet.add(lv);
          changed = true;
        }
      }
    }
    if (unlockedSet.size !== current.unlockedLevels.length) {
      nextMilestones[diff] = {
        ...current,
        unlockedLevels: MILESTONE_LEVELS.filter((lv) => unlockedSet.has(lv)),
      };
    }
  }

  return changed ? { ...state, milestonesByDifficulty: nextMilestones } : state;
}

/**
 * Synchronizes progress-gated Collection Book unlocks from the authoritative 5-difficulty
 * WorldMapProgressStore.
 * - Tracks each difficulty's highest reached level independently.
 * - Unlocks ghosts automatically when the player reaches their unlock level (catching NOT required).
 * - Never unlocks ghosts from unreached future levels.
 */
export function syncCollectionFromMapStore(
  state: ProgressionState,
  mapStore: WorldMapProgressStore,
  now: Date = new Date()
): ProgressionState {
  let reachedChanged = false;
  const nextReached: Record<DifficultyId, number> = {
    ...state.highestReachedLevelByDifficulty,
  };

  for (const diff of DIFFICULTY_ORDER) {
    const diffMap = mapStore.byDifficulty[diff];
    if (!diffMap) continue;
    const completedKeys = Object.keys(diffMap.completedLevels)
      .map((k) => Number(k))
      .filter((n) => Number.isFinite(n) && n >= 1 && Boolean(diffMap.completedLevels[n]?.completed));
    const maxCompleted = completedKeys.length > 0 ? Math.max(...completedKeys) : 0;
    const hasPlayedThisDifficulty =
      maxCompleted > 0 || diffMap.highestUnlockedLevel > 1 || (diffMap.totalXp ?? 0) > 0;
    const derivedReached = hasPlayedThisDifficulty
      ? Math.max(diffMap.highestUnlockedLevel || 1, maxCompleted)
      : 0;
    if (derivedReached > (nextReached[diff] ?? 0)) {
      nextReached[diff] = Math.min(MAX_GAME_LEVEL, derivedReached);
      reachedChanged = true;
    }
  }

  const maxReachedAcross = Math.max(0, ...DIFFICULTY_ORDER.map((d) => nextReached[d] ?? 0));
  let collectionChanged = false;
  const nextCollection: Record<string, GhostCollectionRecord> = { ...state.collection };
  const ts = now.getTime();

  for (const entry of COLLECTION_CATALOG) {
    const existing = state.collection[entry.id] ?? createEmptyCollectionRecord();
    if (maxReachedAcross >= entry.unlockLevel && !existing.encountered) {
      nextCollection[entry.id] = {
        ...existing,
        encountered: true,
        encounteredCount: Math.max(1, existing.encounteredCount),
        firstEncounteredAt: existing.firstEncounteredAt ?? ts,
      };
      collectionChanged = true;
    }
  }

  if (!reachedChanged && !collectionChanged) return state;
  return {
    ...state,
    highestReachedLevelByDifficulty: nextReached,
    collection: nextCollection,
  };
}

function unlockCollectionUpToReachedLevel(
  collection: Readonly<Record<string, GhostCollectionRecord>>,
  maxReachedLevel: number,
  ts: number
): Record<string, GhostCollectionRecord> {
  const nextCollection: Record<string, GhostCollectionRecord> = { ...collection };
  for (const entry of COLLECTION_CATALOG) {
    if (entry.unlockLevel <= maxReachedLevel) {
      const existing = nextCollection[entry.id] ?? createEmptyCollectionRecord();
      if (!existing.encountered) {
        nextCollection[entry.id] = {
          ...existing,
          encountered: true,
          encounteredCount: Math.max(1, existing.encounteredCount),
          firstEncounteredAt: existing.firstEncounteredAt ?? ts,
        };
      }
    }
  }
  return nextCollection;
}

// ============================================================================
// F. Real Gameplay Event Processor (Zero Fake Completions, Strict Admin Guard)
// ============================================================================

export type GameplayProgressionEvent =
  | {
      readonly type: 'level_started';
      readonly level: number;
      readonly difficulty: DifficultyId;
      readonly isAdminTest?: boolean;
      readonly timestampMs?: number;
    }
  | {
      readonly type: 'ghost_emerged';
      readonly ghostId: number;
      readonly kind: GhostKind;
      readonly isBoss: boolean;
      readonly level: number;
      readonly difficulty: DifficultyId;
      readonly isAdminTest?: boolean;
      readonly timestampMs?: number;
    }
  | {
      readonly type: 'valid_tap';
      readonly level: number;
      readonly difficulty: DifficultyId;
      readonly isAdminTest?: boolean;
      readonly timestampMs?: number;
    }
  | {
      readonly type: 'ghost_caught';
      readonly ghostId: number;
      readonly kind: GhostKind;
      readonly isBoss: boolean;
      readonly level: number;
      readonly difficulty: DifficultyId;
      readonly comboMultiplier: number;
      readonly comboReachedX5ThisCatch?: boolean;
      readonly coinsAwarded: number;
      readonly isAdminTest?: boolean;
      readonly timestampMs?: number;
    }
  | {
      readonly type: 'gold_collected';
      readonly amount: number;
      readonly level: number;
      readonly difficulty: DifficultyId;
      readonly isAdminTest?: boolean;
      readonly timestampMs?: number;
    }
  | {
      readonly type: 'level_completed';
      readonly completionId: string;
      readonly level: number;
      readonly difficulty: DifficultyId;
      readonly starsEarned: 1 | 2 | 3;
      readonly isBoss: boolean;
      readonly isAdminTest?: boolean;
      readonly timestampMs?: number;
    };

export interface ProgressionEventResult {
  readonly state: ProgressionState;
  readonly changed: boolean;
  readonly bonusChestAwarded: TreasureChestType | null;
  readonly normalChestAwarded: boolean;
  readonly specialChestAwarded: boolean;
}

/**
 * Applies a single real gameplay event to progression state.
 * - Strictly ignores Admin Test Mode (`isAdminTest: true`)
 * - Collection Book unlocks strictly by reached level (never early-unlocked for unreached levels)
 * - Every Level 1–50 awards 1 Normal Chest on first-time 3-star clear per difficulty
 * - Every 10th Boss Level (10, 20, 30, 40, 50) awards 1 Special Chest on first clear per difficulty
 * - Guarantees 1 level completion / 1 catch never double-counts
 */
export function applyGameplayProgressionEvent(
  prevState: ProgressionState,
  event: GameplayProgressionEvent,
  now: Date = new Date()
): ProgressionEventResult {
  const noChange: ProgressionEventResult = {
    state: prevState,
    changed: false,
    bonusChestAwarded: null,
    normalChestAwarded: false,
    specialChestAwarded: false,
  };

  if (event.isAdminTest) {
    return noChange;
  }

  // Level completion & level_started support the full Level 1–50 chest & reached-level architecture;
  // Stage 9 per-catch/tap counters remain scoped to Level 1–20 first release.
  const maxAllowedLevel =
    event.type === 'level_completed' || event.type === 'level_started'
      ? MAX_GAME_LEVEL
      : MAX_PLAYABLE_RELEASE_LEVEL;
  if (event.level < 1 || event.level > maxAllowedLevel) {
    return noChange;
  }

  const state = refreshDailyQuestsIfNeeded(prevState, now);
  const ts = event.timestampMs ?? now.getTime();
  const diff = resolveDifficultyId(event.difficulty);

  if (event.type === 'level_started') {
    const prevReached = state.highestReachedLevelByDifficulty[diff] ?? 0;
    const nextDiffReached = Math.max(prevReached, Math.floor(event.level));
    const nextReachedByDiff: Record<DifficultyId, number> = {
      ...state.highestReachedLevelByDifficulty,
      [diff]: nextDiffReached,
    };
    const maxReachedAcross = Math.max(
      0,
      ...DIFFICULTY_ORDER.map((d) => nextReachedByDiff[d] ?? 0)
    );
    const nextCollection = unlockCollectionUpToReachedLevel(
      state.collection,
      maxReachedAcross,
      ts
    );

    return {
      state: {
        ...state,
        highestReachedLevelByDifficulty: nextReachedByDiff,
        collection: nextCollection,
      },
      changed: true,
      bonusChestAwarded: null,
      normalChestAwarded: false,
      specialChestAwarded: false,
    };
  }

  if (event.type === 'ghost_emerged') {
    const prevReached = state.highestReachedLevelByDifficulty[diff] ?? 0;
    const nextDiffReached = Math.max(prevReached, Math.floor(event.level));
    const nextReachedByDiff: Record<DifficultyId, number> = {
      ...state.highestReachedLevelByDifficulty,
      [diff]: nextDiffReached,
    };
    const maxReachedAcross = Math.max(
      0,
      ...DIFFICULTY_ORDER.map((d) => nextReachedByDiff[d] ?? 0)
    );

    const entryId = resolveCollectionEntryId(event.kind, event.isBoss);
    const entryDef = entryId ? COLLECTION_CATALOG.find((e) => e.id === entryId) : null;
    if (!entryId || !entryDef || entryDef.unlockLevel > maxReachedAcross) {
      return {
        state: {
          ...state,
          highestReachedLevelByDifficulty: nextReachedByDiff,
        },
        changed: nextDiffReached !== prevReached || state !== prevState,
        bonusChestAwarded: null,
        normalChestAwarded: false,
        specialChestAwarded: false,
      };
    }

    const baseCollection = unlockCollectionUpToReachedLevel(
      state.collection,
      maxReachedAcross,
      ts
    );
    const existing = baseCollection[entryId] ?? createEmptyCollectionRecord();
    const updated: GhostCollectionRecord = {
      ...existing,
      encountered: true,
      encounteredCount: existing.encounteredCount + 1,
      firstEncounteredAt: existing.firstEncounteredAt ?? ts,
    };
    return {
      state: {
        ...state,
        highestReachedLevelByDifficulty: nextReachedByDiff,
        collection: {
          ...baseCollection,
          [entryId]: updated,
        },
      },
      changed: true,
      bonusChestAwarded: null,
      normalChestAwarded: false,
      specialChestAwarded: false,
    };
  }

  if (event.type === 'valid_tap') {
    return {
      state: {
        ...state,
        dailyProgress: {
          ...state.dailyProgress,
          valid_taps: state.dailyProgress.valid_taps + 1,
        },
        stats: {
          ...state.stats,
          totalValidTaps: state.stats.totalValidTaps + 1,
        },
      },
      changed: true,
      bonusChestAwarded: null,
      normalChestAwarded: false,
      specialChestAwarded: false,
    };
  }

  if (event.type === 'gold_collected') {
    const safeGold = Math.max(0, Math.floor(event.amount));
    if (safeGold <= 0) {
      return {
        state,
        changed: state !== prevState,
        bonusChestAwarded: null,
        normalChestAwarded: false,
        specialChestAwarded: false,
      };
    }
    return {
      state: {
        ...state,
        dailyProgress: {
          ...state.dailyProgress,
          collect_gold: state.dailyProgress.collect_gold + safeGold,
        },
      },
      changed: true,
      bonusChestAwarded: null,
      normalChestAwarded: false,
      specialChestAwarded: false,
    };
  }

  if (event.type === 'ghost_caught') {
    const prevReached = state.highestReachedLevelByDifficulty[diff] ?? 0;
    const nextDiffReached = Math.max(prevReached, Math.floor(event.level));
    const nextReachedByDiff: Record<DifficultyId, number> = {
      ...state.highestReachedLevelByDifficulty,
      [diff]: nextDiffReached,
    };
    const maxReachedAcross = Math.max(
      0,
      ...DIFFICULTY_ORDER.map((d) => nextReachedByDiff[d] ?? 0)
    );

    const entryId = resolveCollectionEntryId(event.kind, event.isBoss);
    const entryDef = entryId ? COLLECTION_CATALOG.find((e) => e.id === entryId) : null;
    const nextCollection = unlockCollectionUpToReachedLevel(
      state.collection,
      maxReachedAcross,
      ts
    );
    if (entryId && entryDef && entryDef.unlockLevel <= maxReachedAcross) {
      const existing = nextCollection[entryId] ?? createEmptyCollectionRecord();
      nextCollection[entryId] = {
        ...existing,
        encountered: true,
        encounteredCount: Math.max(existing.encounteredCount, existing.caughtCount + 1),
        caughtCount: existing.caughtCount + 1,
        firstEncounteredAt: existing.firstEncounteredAt ?? ts,
        firstCaughtAt: existing.firstCaughtAt ?? ts,
      };
    }

    const hitComboX5 = Boolean(event.comboReachedX5ThisCatch);
    const coins = Math.max(0, Math.floor(event.coinsAwarded));
    const isLevel20DevBoss = event.isBoss && event.kind === 'giant' && event.level === 20;

    return {
      state: {
        ...state,
        highestReachedLevelByDifficulty: nextReachedByDiff,
        collection: nextCollection,
        dailyProgress: {
          ...state.dailyProgress,
          catch_normal: state.dailyProgress.catch_normal + (event.isBoss ? 0 : 1),
          defeat_boss: state.dailyProgress.defeat_boss + (event.isBoss ? 1 : 0),
          combo_x5: state.dailyProgress.combo_x5 + (hitComboX5 ? 1 : 0),
          collect_gold: state.dailyProgress.collect_gold + coins,
        },
        stats: {
          ...state.stats,
          totalCatches: state.stats.totalCatches + 1,
          totalBossDefeats: state.stats.totalBossDefeats + (event.isBoss ? 1 : 0),
          level20BossDefeats: state.stats.level20BossDefeats + (isLevel20DevBoss ? 1 : 0),
          totalComboX5Hits: state.stats.totalComboX5Hits + (hitComboX5 ? 1 : 0),
        },
      },
      changed: true,
      bonusChestAwarded: null,
      normalChestAwarded: false,
      specialChestAwarded: false,
    };
  }

  if (event.type === 'level_completed') {
    if (state.processedCompletionIds.includes(event.completionId)) {
      return {
        state,
        changed: false,
        bonusChestAwarded: null,
        normalChestAwarded: false,
        specialChestAwarded: false,
      };
    }

    const nextProcessed = [event.completionId, ...state.processedCompletionIds].slice(
      0,
      MAX_PROCESSED_COMPLETION_IDS
    );

    // Completing Level N reaches Level N+1 (capped at MAX_PLAYABLE_RELEASE_LEVEL for Collection)
    const nextUnlockedOnMap = Math.min(MAX_GAME_LEVEL, Math.floor(event.level) + 1);
    const prevReached = state.highestReachedLevelByDifficulty[diff] ?? 0;
    const nextDiffReached = Math.max(prevReached, nextUnlockedOnMap);
    const nextReachedByDiff: Record<DifficultyId, number> = {
      ...state.highestReachedLevelByDifficulty,
      [diff]: nextDiffReached,
    };
    const maxReachedAcross = Math.max(
      0,
      ...DIFFICULTY_ORDER.map((d) => nextReachedByDiff[d] ?? 0)
    );
    const nextCollection = unlockCollectionUpToReachedLevel(
      state.collection,
      maxReachedAcross,
      ts
    );

    // Unlock per-difficulty Level 5, 10, 15, 20 milestone if reached
    const nextMilestones = { ...state.milestonesByDifficulty };
    if (
      event.level === 5 ||
      event.level === 10 ||
      event.level === 15 ||
      event.level === 20
    ) {
      const cur = state.milestonesByDifficulty[diff] ?? {
        unlockedLevels: [],
        claimedLevels: [],
      };
      if (!cur.unlockedLevels.includes(event.level)) {
        const set = new Set<MilestoneLevel>([...cur.unlockedLevels, event.level]);
        nextMilestones[diff] = {
          ...cur,
          unlockedLevels: MILESTONE_LEVELS.filter((lv) => set.has(lv)),
        };
      }
    }

    let normalChestAwarded = false;
    let specialChestAwarded = false;
    let nextNormalCount = state.chests.normal;
    let nextSpecialCount = state.chests.special;
    let nextThreeStarKeys = state.awardedThreeStarChestKeys;
    let nextBossSpecialKeys = state.awardedBossSpecialChestKeys;

    // 1. Every level (1–50, normal or Boss) awards 1 Normal Chest on first-time 3-star completion per difficulty
    if (event.starsEarned === 3 && event.level >= 1 && event.level <= MAX_GAME_LEVEL) {
      const threeStarKey = `${diff}:L${event.level}`;
      if (!state.awardedThreeStarChestKeys.includes(threeStarKey)) {
        normalChestAwarded = true;
        nextNormalCount += 1;
        nextThreeStarKeys = [threeStarKey, ...state.awardedThreeStarChestKeys].slice(0, 300);
      }
    }

    // 2. Every 10th Boss level (10, 20, 30, 40, 50) awards 1 Special Chest on first completion per difficulty
    if (
      event.isBoss &&
      BOSS_SPECIAL_CHEST_LEVELS.includes(event.level)
    ) {
      const bossSpecialKey = `${diff}:BOSS_L${event.level}`;
      if (!state.awardedBossSpecialChestKeys.includes(bossSpecialKey)) {
        specialChestAwarded = true;
        nextSpecialCount += 1;
        nextBossSpecialKeys = [bossSpecialKey, ...state.awardedBossSpecialChestKeys].slice(0, 60);
      }
    }

    const nextChests: Record<TreasureChestType, number> =
      normalChestAwarded || specialChestAwarded
        ? {
            ...state.chests,
            normal: nextNormalCount,
            special: nextSpecialCount,
          }
        : state.chests;

    const bonusChestAwarded: TreasureChestType | null = specialChestAwarded
      ? 'special'
      : normalChestAwarded
      ? 'normal'
      : null;

    return {
      state: {
        ...state,
        highestReachedLevelByDifficulty: nextReachedByDiff,
        collection: nextCollection,
        dailyProgress: {
          ...state.dailyProgress,
          complete_level: state.dailyProgress.complete_level + 1,
        },
        stats: {
          ...state.stats,
          totalLevelsCompleted: state.stats.totalLevelsCompleted + 1,
          totalThreeStarClears:
            state.stats.totalThreeStarClears + (event.starsEarned === 3 ? 1 : 0),
        },
        chests: nextChests,
        milestonesByDifficulty: nextMilestones,
        awardedThreeStarChestKeys: nextThreeStarKeys,
        awardedBossSpecialChestKeys: nextBossSpecialKeys,
        processedCompletionIds: nextProcessed,
      },
      changed: true,
      bonusChestAwarded,
      normalChestAwarded,
      specialChestAwarded,
    };
  }

  return {
    state,
    changed: false,
    bonusChestAwarded: null,
    normalChestAwarded: false,
    specialChestAwarded: false,
  };
}

// ============================================================================
// Selectors & View Builders
// ============================================================================

export function getReachedLevelForDifficulty(
  state: ProgressionState,
  difficulty: DifficultyId
): number {
  const safe = resolveDifficultyId(difficulty);
  return Math.max(0, Math.floor(state.highestReachedLevelByDifficulty?.[safe] ?? 0));
}

export function getMaxReachedLevelAcrossDifficulties(state: ProgressionState): number {
  let maxReached = 0;
  for (const diff of DIFFICULTY_ORDER) {
    maxReached = Math.max(maxReached, getReachedLevelForDifficulty(state, diff));
  }
  return maxReached;
}

/**
 * Progress-gated Collection Book check:
 * - When `difficultyFilter` is a specific DifficultyId: unlocked iff reached level on that difficulty >= entry.unlockLevel.
 * - When `difficultyFilter` is `'all'` (default account-wide): unlocked iff max reached level across any difficulty >= entry.unlockLevel.
 * - Strictly prevents early unlocks for unreached levels.
 */
export function isCollectionEntryDiscovered(
  state: ProgressionState,
  entry: GhostCollectionEntryDefinition,
  difficultyFilter: DifficultyId | 'all' = 'all'
): boolean {
  if (difficultyFilter !== 'all') {
    const reachedForDiff = getReachedLevelForDifficulty(state, difficultyFilter);
    return reachedForDiff >= entry.unlockLevel;
  }
  const maxReached = getMaxReachedLevelAcrossDifficulties(state);
  if (maxReached > 0) {
    return maxReached >= entry.unlockLevel;
  }
  // Backward-compatible fallback only for legacy saves before highestReachedLevelByDifficulty existed
  return Boolean(state.collection[entry.id]?.encountered);
}

export function getUnlockedCollectionCount(
  state: ProgressionState,
  difficultyFilter: DifficultyId | 'all' = 'all'
): number {
  let count = 0;
  for (const entry of COLLECTION_CATALOG) {
    if (isCollectionEntryDiscovered(state, entry, difficultyFilter)) {
      count++;
    }
  }
  return count;
}

export function getCollectionEntryRequiredHits(entry: GhostCollectionEntryDefinition): number {
  if (entry.isBoss) return entry.unlockLevel === 10 ? 25 : 40;
  return getCharacterDefinition(entry.kind).requiredHits;
}

function toRomanTierSuffix(tier: number): string {
  const numerals = ['', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  if (tier <= 1) return '';
  return numerals[tier - 1] ?? `Sv.${tier}`;
}

function resolveActiveDailySlots(state: ProgressionState): readonly ActiveDailyQuestSlot[] {
  if (state.activeDailyQuestSlots && state.activeDailyQuestSlots.length > 0) {
    return state.activeDailyQuestSlots;
  }
  return buildInitialDailyQuestSlots(state.dailyQuestIds);
}

export function getCompletedDailyQuestHistory(
  state: ProgressionState
): readonly CompletedDailyQuestRecord[] {
  return state.completedDailyQuestHistory ?? [];
}

export function getCompletedAchievementHistory(
  state: ProgressionState
): readonly CompletedAchievementRecord[] {
  return state.completedAchievementHistory ?? [];
}

export function getDailyQuestsView(
  state: ProgressionState,
  difficulty: DifficultyId = DEFAULT_DIFFICULTY
): readonly ActiveDailyQuestView[] {
  const safeDiff = resolveDifficultyId(difficulty);
  const slots = resolveActiveDailySlots(state);
  return slots
    .map((slot): ActiveDailyQuestView | null => {
      const template = DAILY_QUEST_TEMPLATES.find((t) => t.id === slot.templateId);
      if (!template) return null;
      const baseTarget = template.targetsByDifficulty[safeDiff];
      const target = Math.max(1, Math.round(baseTarget * (slot.targetMultiplier || 1)));
      const rawMetric = state.dailyProgress[template.metric] ?? 0;
      const deltaProgress = Math.max(0, rawMetric - (slot.baseline ?? 0));
      const progress = Math.min(target, deltaProgress);
      const claimed = state.dailyClaimedIds.includes(slot.instanceId);
      const tierSuffix = slot.tier > 1 ? ` ${toRomanTierSuffix(slot.tier)}` : '';
      const rewardGold = Math.round(template.rewardGold * (1 + Math.min(0.6, (slot.tier - 1) * 0.15)));
      return {
        id: slot.instanceId,
        templateId: template.id,
        metric: template.metric,
        title: `${template.title}${tierSuffix}`,
        description: template.descriptionTemplate.replace('{target}', String(target)),
        progress,
        target,
        completed: progress >= target,
        claimed,
        rewardGold,
        rewardChest: template.rewardChest,
        tier: slot.tier,
      };
    })
    .filter((q): q is ActiveDailyQuestView => q !== null);
}

export function getAchievementMetricValue(
  state: ProgressionState,
  metric: AchievementMetric
): number {
  switch (metric) {
    case 'boss_defeats':
      return state.stats.totalBossDefeats;
    case 'total_catches':
      return state.stats.totalCatches;
    case 'levels_completed':
      return state.stats.totalLevelsCompleted;
    case 'three_star_clears':
      return state.stats.totalThreeStarClears;
    case 'combo_x5_hits':
      return state.stats.totalComboX5Hits;
    case 'collection_unlocked':
      return getUnlockedCollectionCount(state);
    case 'level_20_boss_defeats':
      return state.stats.level20BossDefeats;
  }
}

function buildTieredAchievementDefinition(
  base: AchievementDefinition,
  tier: number
): AchievementDefinition {
  if (tier <= 1) return base;
  const suffix = toRomanTierSuffix(tier);
  const stepIndex = tier - 1;
  // Collection milestones are capped at 12 ghosts, so Tier 2+ transitions smoothly into repeatable hunt goals
  if (base.metric === 'collection_unlocked') {
    const nextTarget = 25 * stepIndex + (base.id === 'ach_collection_12' ? 25 : 0);
    return {
      id: `${base.id}__t${tier}`,
      metric: 'total_catches',
      title: `${base.title} ${suffix}`,
      description: `Yeni hedef: ${nextTarget} hayalet daha yakala.`,
      target: nextTarget,
      rewardGold: base.rewardGold + stepIndex * 3,
      rewardChest: base.rewardChest,
    };
  }

  let nextTarget = base.target;
  let description = base.description;
  switch (base.metric) {
    case 'boss_defeats':
      nextTarget = Math.max(1, stepIndex + 1);
      description = `Yeni hedef: ${nextTarget} Boss daha yen.`;
      break;
    case 'total_catches':
      nextTarget = Math.round(base.target * (1 + stepIndex * 0.5));
      description = `Yeni hedef: ${nextTarget} hayalet daha yakala.`;
      break;
    case 'levels_completed':
      nextTarget = base.target + stepIndex * 5;
      description = `Yeni hedef: ${nextTarget} bölüm daha tamamla.`;
      break;
    case 'three_star_clears':
      nextTarget = Math.max(2, stepIndex * 2);
      description = `Yeni hedef: ${nextTarget} bölümü 3 yıldızla tamamla.`;
      break;
    case 'combo_x5_hits':
      nextTarget = Math.max(2, stepIndex * 2);
      description = `Yeni hedef: ${nextTarget} kez daha Combo x5’e ulaş.`;
      break;
    case 'level_20_boss_defeats':
      nextTarget = Math.max(1, stepIndex + 1);
      description = `Yeni hedef: Seviye 20 Dev Hayalet Boss’unu ${nextTarget} kez daha yen.`;
      break;
  }

  return {
    id: `${base.id}__t${tier}`,
    metric: base.metric,
    title: `${base.title} ${suffix}`,
    description,
    target: nextTarget,
    rewardGold: base.rewardGold + stepIndex * 3,
    rewardChest: base.rewardChest,
  };
}

export function getAchievementsView(state: ProgressionState): readonly AchievementView[] {
  return ACHIEVEMENT_CATALOG.map((baseAch) => {
    const activeTier = Math.max(1, state.activeAchievementTiers?.[baseAch.id] ?? 1);
    const activeDef = buildTieredAchievementDefinition(baseAch, activeTier);
    const raw = getAchievementMetricValue(state, activeDef.metric);
    const baseline = activeTier > 1 ? state.achievementBaselines?.[baseAch.id] ?? 0 : 0;
    const effectiveValue = Math.max(0, raw - baseline);
    const progress = Math.min(activeDef.target, effectiveValue);
    const claimed = state.claimedAchievementIds.includes(activeDef.id);
    return {
      ...activeDef,
      baseId: baseAch.id,
      tier: activeTier,
      progress,
      completed: effectiveValue >= activeDef.target,
      claimed,
    };
  });
}

export interface LevelMilestoneView extends LevelMilestoneDefinition {
  readonly difficulty: DifficultyId;
  readonly unlocked: boolean;
  readonly claimed: boolean;
}

export function getLevelMilestonesView(
  state: ProgressionState,
  difficulty: DifficultyId
): readonly LevelMilestoneView[] {
  const safeDiff = resolveDifficultyId(difficulty);
  const entry = state.milestonesByDifficulty[safeDiff] ?? {
    unlockedLevels: [],
    claimedLevels: [],
  };
  return LEVEL_MILESTONE_DEFINITIONS.map((def) => ({
    ...def,
    difficulty: safeDiff,
    unlocked: entry.unlockedLevels.includes(def.level),
    claimed: entry.claimedLevels.includes(def.level),
  }));
}

export function getTotalOwnedChests(state: ProgressionState): number {
  return state.chests.normal + state.chests.gold + state.chests.special;
}

export function countClaimableProgressionBadges(
  state: ProgressionState,
  difficulty: DifficultyId
): {
  readonly quests: number;
  readonly achievements: number;
  readonly milestones: number;
  readonly chests: number;
  readonly total: number;
} {
  const quests = getDailyQuestsView(state, difficulty).filter(
    (q) => q.completed && !q.claimed
  ).length;
  const achievements = getAchievementsView(state).filter(
    (a) => a.completed && !a.claimed
  ).length;
  let milestones = 0;
  for (const diff of DIFFICULTY_ORDER) {
    milestones += getLevelMilestonesView(state, diff).filter(
      (m) => m.unlocked && !m.claimed
    ).length;
  }
  const chests = getTotalOwnedChests(state);
  return {
    quests,
    achievements,
    milestones,
    chests,
    total: quests + achievements + milestones + chests,
  };
}

// ============================================================================
// Claiming Daily Quests, Permanent Achievements, Milestones & Opening Chests
// ============================================================================

export interface ClaimRewardOutcome {
  readonly ok: boolean;
  readonly duplicate: boolean;
  readonly error?: string;
  readonly goldAwarded: number;
  readonly chestAwarded: TreasureChestType | null;
  readonly nextState: ProgressionState;
  readonly nextWallet: GoldWalletState;
}

export function claimDailyQuestReward(
  state: ProgressionState,
  wallet: GoldWalletState,
  questId: string,
  difficulty: DifficultyId,
  options?: { readonly isAdminTest?: boolean; readonly timestampMs?: number }
): ClaimRewardOutcome {
  if (options?.isAdminTest) {
    return {
      ok: false,
      duplicate: false,
      error: 'Admin test modunda günlük görev ödülü alınamaz.',
      goldAwarded: 0,
      chestAwarded: null,
      nextState: state,
      nextWallet: wallet,
    };
  }

  // Strictly block duplicate claims even after the completed quest has been archived and replaced
  if (state.dailyClaimedIds.includes(questId)) {
    return {
      ok: false,
      duplicate: true,
      error: 'Bu görev ödülü zaten alındı.',
      goldAwarded: 0,
      chestAwarded: null,
      nextState: state,
      nextWallet: wallet,
    };
  }

  const quest = getDailyQuestsView(state, difficulty).find((q) => q.id === questId);
  if (!quest) {
    return {
      ok: false,
      duplicate: false,
      error: 'Görev bugün aktif değil.',
      goldAwarded: 0,
      chestAwarded: null,
      nextState: state,
      nextWallet: wallet,
    };
  }
  if (!quest.completed) {
    return {
      ok: false,
      duplicate: false,
      error: 'Görev henüz tamamlanmadı.',
      goldAwarded: 0,
      chestAwarded: null,
      nextState: state,
      nextWallet: wallet,
    };
  }

  const ts = options?.timestampMs ?? Date.now();
  const credit = creditGoldToWallet(wallet, {
    amount: quest.rewardGold,
    source: 'daily_quest',
    label: `Günlük Görev: ${quest.title}`,
    idempotencyKey: `dq:${state.dailyDateKey}:${quest.id}`,
    difficulty,
    timestampMs: ts,
  });

  const nextChests = quest.rewardChest
    ? {
        ...state.chests,
        [quest.rewardChest]: state.chests[quest.rewardChest] + 1,
      }
    : state.chests;

  // Archive completed quest cleanly in permanent history and immediately insert a fresh replacement quest at 0 progress
  const currentSlots = [...resolveActiveDailySlots(state)];
  const slotIdx = currentSlots.findIndex((s) => s.instanceId === quest.id);
  const completedSlot = slotIdx >= 0 ? currentSlots[slotIdx] : null;
  const nextSeq = (state.dailyQuestRotationSeq ?? 0) + 1;
  const otherTemplateIds = new Set(
    currentSlots
      .filter((_, idx) => idx !== slotIdx)
      .map((s) => s.templateId)
  );
  const candidateTemplates = DAILY_QUEST_TEMPLATES.filter(
    (tpl) => !otherTemplateIds.has(tpl.id) && tpl.id !== completedSlot?.templateId
  );
  const fallbackTemplates = DAILY_QUEST_TEMPLATES.filter(
    (tpl) => !otherTemplateIds.has(tpl.id)
  );
  const pool =
    candidateTemplates.length > 0
      ? candidateTemplates
      : fallbackTemplates.length > 0
      ? fallbackTemplates
      : DAILY_QUEST_TEMPLATES;
  const pickedTemplate = pool[(hashDateKey(state.dailyDateKey) + nextSeq) % pool.length];
  const nextTier = (completedSlot?.tier ?? 1) + 1;
  const replacementSlot: ActiveDailyQuestSlot = {
    instanceId: `${pickedTemplate.id}__r${nextSeq}`,
    templateId: pickedTemplate.id,
    metric: pickedTemplate.metric,
    tier: nextTier,
    baseline: state.dailyProgress[pickedTemplate.metric] ?? 0,
    targetMultiplier: 1 + Math.min(0.5, (nextTier - 1) * 0.15),
  };

  if (slotIdx >= 0) {
    currentSlots.splice(slotIdx, 1, replacementSlot);
  } else {
    currentSlots.push(replacementSlot);
  }

  const archivedRecord: CompletedDailyQuestRecord = {
    instanceId: quest.id,
    templateId: quest.templateId ?? completedSlot?.templateId ?? quest.id,
    title: quest.title,
    description: quest.description,
    completedAtMs: ts,
    dateKey: state.dailyDateKey,
    rewardGold: credit.appliedAmount,
    rewardChest: quest.rewardChest,
  };
  const nextHistory = [
    archivedRecord,
    ...(state.completedDailyQuestHistory ?? []),
  ].slice(0, 120);

  return {
    ok: true,
    duplicate: false,
    goldAwarded: credit.appliedAmount,
    chestAwarded: quest.rewardChest,
    nextState: {
      ...state,
      dailyClaimedIds: [...state.dailyClaimedIds, quest.id],
      activeDailyQuestSlots: currentSlots,
      completedDailyQuestHistory: nextHistory,
      dailyQuestRotationSeq: nextSeq,
      chests: nextChests,
    },
    nextWallet: credit.wallet,
  };
}

export function claimAchievementReward(
  state: ProgressionState,
  wallet: GoldWalletState,
  achievementId: string,
  options?: { readonly isAdminTest?: boolean; readonly timestampMs?: number }
): ClaimRewardOutcome {
  if (options?.isAdminTest) {
    return {
      ok: false,
      duplicate: false,
      error: 'Admin test modunda başarım ödülü alınamaz.',
      goldAwarded: 0,
      chestAwarded: null,
      nextState: state,
      nextWallet: wallet,
    };
  }

  // Strictly block duplicate claims even after the completed achievement has been archived and replaced
  if (state.claimedAchievementIds.includes(achievementId)) {
    return {
      ok: false,
      duplicate: true,
      error: 'Bu başarım ödülü zaten alındı.',
      goldAwarded: 0,
      chestAwarded: null,
      nextState: state,
      nextWallet: wallet,
    };
  }

  const ach = getAchievementsView(state).find((a) => a.id === achievementId);
  if (!ach) {
    return {
      ok: false,
      duplicate: false,
      error: 'Başarım bulunamadı.',
      goldAwarded: 0,
      chestAwarded: null,
      nextState: state,
      nextWallet: wallet,
    };
  }
  if (!ach.completed) {
    return {
      ok: false,
      duplicate: false,
      error: 'Başarım koşulu henüz tamamlanmadı.',
      goldAwarded: 0,
      chestAwarded: null,
      nextState: state,
      nextWallet: wallet,
    };
  }

  const ts = options?.timestampMs ?? Date.now();
  const credit = creditGoldToWallet(wallet, {
    amount: ach.rewardGold,
    source: 'achievement',
    label: `Başarım: ${ach.title}`,
    idempotencyKey: `ach:${ach.id}`,
    timestampMs: ts,
  });

  const nextChests = {
    ...state.chests,
    [ach.rewardChest]: state.chests[ach.rewardChest] + 1,
  };

  // Preserve completed achievement in permanent history and immediately replace with next tier starting at 0 progress
  const baseId = ach.baseId ?? ach.id;
  const currentTier = ach.tier ?? 1;
  const nextTier = currentTier + 1;
  const baseDef = ACHIEVEMENT_CATALOG.find((c) => c.id === baseId) ?? ach;
  const nextTierDef = buildTieredAchievementDefinition(baseDef, nextTier);
  const nextBaseline = getAchievementMetricValue(state, nextTierDef.metric);

  const archivedAch: CompletedAchievementRecord = {
    id: ach.id,
    baseId,
    tier: currentTier,
    title: ach.title,
    description: ach.description,
    completedAtMs: ts,
    rewardGold: credit.appliedAmount,
    rewardChest: ach.rewardChest,
  };
  const nextHistory = [
    archivedAch,
    ...(state.completedAchievementHistory ?? []),
  ].slice(0, 120);

  return {
    ok: true,
    duplicate: false,
    goldAwarded: credit.appliedAmount,
    chestAwarded: ach.rewardChest,
    nextState: {
      ...state,
      claimedAchievementIds: [...state.claimedAchievementIds, ach.id],
      activeAchievementTiers: {
        ...(state.activeAchievementTiers ?? {}),
        [baseId]: nextTier,
      },
      achievementBaselines: {
        ...(state.achievementBaselines ?? {}),
        [baseId]: nextBaseline,
      },
      completedAchievementHistory: nextHistory,
      chests: nextChests,
    },
    nextWallet: credit.wallet,
  };
}

export interface BulkClaimRewardOutcome {
  readonly ok: boolean;
  readonly error?: string;
  readonly claimedCount: number;
  readonly claimedIds: readonly string[];
  readonly totalGoldAwarded: number;
  readonly chestsAwarded: Readonly<Record<TreasureChestType, number>>;
  readonly nextState: ProgressionState;
  readonly nextWallet: GoldWalletState;
}

/**
 * Claims ONLY currently completed & unclaimed daily quests in one atomic batch.
 * Takes a snapshot of eligible IDs upfront so freshly rotated replacement quests
 * (starting at 0 progress) are never claimed or touched.
 */
export function claimAllCompletedDailyQuests(
  state: ProgressionState,
  wallet: GoldWalletState,
  difficulty: DifficultyId,
  options?: { readonly isAdminTest?: boolean; readonly timestampMs?: number }
): BulkClaimRewardOutcome {
  const emptyChests: Record<TreasureChestType, number> = { normal: 0, gold: 0, special: 0 };
  if (options?.isAdminTest) {
    return {
      ok: false,
      error: 'Admin test modunda günlük görev ödülü alınamaz.',
      claimedCount: 0,
      claimedIds: [],
      totalGoldAwarded: 0,
      chestsAwarded: emptyChests,
      nextState: state,
      nextWallet: wallet,
    };
  }

  const eligibleIds = getDailyQuestsView(state, difficulty)
    .filter((q) => q.completed && !q.claimed)
    .map((q) => q.id);

  if (eligibleIds.length === 0) {
    return {
      ok: false,
      error: 'Alınacak tamamlanmış görev ödülü bulunmuyor.',
      claimedCount: 0,
      claimedIds: [],
      totalGoldAwarded: 0,
      chestsAwarded: emptyChests,
      nextState: state,
      nextWallet: wallet,
    };
  }

  const baseTs = options?.timestampMs ?? Date.now();
  let curState = state;
  let curWallet = wallet;
  const claimedIds: string[] = [];
  let totalGoldAwarded = 0;
  const chestsAwarded: Record<TreasureChestType, number> = { normal: 0, gold: 0, special: 0 };

  for (let i = 0; i < eligibleIds.length; i++) {
    const res = claimDailyQuestReward(curState, curWallet, eligibleIds[i], difficulty, {
      isAdminTest: false,
      timestampMs: baseTs + i,
    });
    if (!res.ok) continue;
    curState = res.nextState;
    curWallet = res.nextWallet;
    claimedIds.push(eligibleIds[i]);
    totalGoldAwarded += res.goldAwarded;
    if (res.chestAwarded) {
      chestsAwarded[res.chestAwarded] += 1;
    }
  }

  return {
    ok: claimedIds.length > 0,
    error: claimedIds.length > 0 ? undefined : 'Alınacak tamamlanmış görev ödülü bulunmuyor.',
    claimedCount: claimedIds.length,
    claimedIds,
    totalGoldAwarded,
    chestsAwarded,
    nextState: curState,
    nextWallet: curWallet,
  };
}

/**
 * Claims ONLY currently completed & unclaimed achievements in one atomic batch.
 * Takes a snapshot of eligible IDs upfront so newly tiered replacement achievements
 * (starting at 0 progress) are never claimed or touched.
 */
export function claimAllCompletedAchievements(
  state: ProgressionState,
  wallet: GoldWalletState,
  options?: { readonly isAdminTest?: boolean; readonly timestampMs?: number }
): BulkClaimRewardOutcome {
  const emptyChests: Record<TreasureChestType, number> = { normal: 0, gold: 0, special: 0 };
  if (options?.isAdminTest) {
    return {
      ok: false,
      error: 'Admin test modunda başarım ödülü alınamaz.',
      claimedCount: 0,
      claimedIds: [],
      totalGoldAwarded: 0,
      chestsAwarded: emptyChests,
      nextState: state,
      nextWallet: wallet,
    };
  }

  const eligibleIds = getAchievementsView(state)
    .filter((a) => a.completed && !a.claimed)
    .map((a) => a.id);

  if (eligibleIds.length === 0) {
    return {
      ok: false,
      error: 'Alınacak tamamlanmış başarım ödülü bulunmuyor.',
      claimedCount: 0,
      claimedIds: [],
      totalGoldAwarded: 0,
      chestsAwarded: emptyChests,
      nextState: state,
      nextWallet: wallet,
    };
  }

  const baseTs = options?.timestampMs ?? Date.now();
  let curState = state;
  let curWallet = wallet;
  const claimedIds: string[] = [];
  let totalGoldAwarded = 0;
  const chestsAwarded: Record<TreasureChestType, number> = { normal: 0, gold: 0, special: 0 };

  for (let i = 0; i < eligibleIds.length; i++) {
    const res = claimAchievementReward(curState, curWallet, eligibleIds[i], {
      isAdminTest: false,
      timestampMs: baseTs + i,
    });
    if (!res.ok) continue;
    curState = res.nextState;
    curWallet = res.nextWallet;
    claimedIds.push(eligibleIds[i]);
    totalGoldAwarded += res.goldAwarded;
    if (res.chestAwarded) {
      chestsAwarded[res.chestAwarded] += 1;
    }
  }

  return {
    ok: claimedIds.length > 0,
    error: claimedIds.length > 0 ? undefined : 'Alınacak tamamlanmış başarım ödülü bulunmuyor.',
    claimedCount: claimedIds.length,
    claimedIds,
    totalGoldAwarded,
    chestsAwarded,
    nextState: curState,
    nextWallet: curWallet,
  };
}

export function claimLevelMilestoneReward(
  state: ProgressionState,
  difficulty: DifficultyId,
  level: MilestoneLevel,
  options?: { readonly isAdminTest?: boolean }
): {
  readonly ok: boolean;
  readonly duplicate: boolean;
  readonly error?: string;
  readonly chestAwarded: TreasureChestType | null;
  readonly chestCount: number;
  readonly nextState: ProgressionState;
} {
  if (options?.isAdminTest) {
    return {
      ok: false,
      duplicate: false,
      error: 'Admin test modunda kilometre taşı ödülü alınamaz.',
      chestAwarded: null,
      chestCount: 0,
      nextState: state,
    };
  }

  const safeDiff = resolveDifficultyId(difficulty);
  const milestone = getLevelMilestonesView(state, safeDiff).find((m) => m.level === level);
  if (!milestone) {
    return {
      ok: false,
      duplicate: false,
      error: 'Kilometre taşı bulunamadı.',
      chestAwarded: null,
      chestCount: 0,
      nextState: state,
    };
  }
  if (milestone.claimed) {
    return {
      ok: false,
      duplicate: true,
      error: `${getDifficultyProfile(safeDiff).label} · Seviye ${level} ödülü zaten alındı.`,
      chestAwarded: null,
      chestCount: 0,
      nextState: state,
    };
  }
  if (!milestone.unlocked) {
    return {
      ok: false,
      duplicate: false,
      error: `Önce ${getDifficultyProfile(safeDiff).label} zorluğunda Seviye ${level}'i tamamla.`,
      chestAwarded: null,
      chestCount: 0,
      nextState: state,
    };
  }

  const diffBucket = state.milestonesByDifficulty[safeDiff];
  const nextClaimed = MILESTONE_LEVELS.filter(
    (lv) => diffBucket.claimedLevels.includes(lv) || lv === level
  );

  return {
    ok: true,
    duplicate: false,
    chestAwarded: milestone.rewardChest,
    chestCount: milestone.chestCount,
    nextState: {
      ...state,
      chests: {
        ...state.chests,
        [milestone.rewardChest]: state.chests[milestone.rewardChest] + milestone.chestCount,
      },
      milestonesByDifficulty: {
        ...state.milestonesByDifficulty,
        [safeDiff]: {
          ...diffBucket,
          claimedLevels: nextClaimed,
        },
      },
    },
  };
}

/**
 * Opens 1 owned Treasure Chest using the published transparent drop table.
 * Strictly earned-only (no paid lootbox purchase). If a cosmetic/effect roll hits an
 * already-owned pool, converts fairly into a duplicate-safe Gold bonus.
 */
export function openTreasureChest(
  state: ProgressionState,
  wallet: GoldWalletState,
  chestType: TreasureChestType,
  options?: {
    readonly rng?: () => number;
    readonly isAdminTest?: boolean;
    readonly timestampMs?: number;
  }
): ChestOpenOutcome {
  if (options?.isAdminTest) {
    return {
      ok: false,
      error: 'Admin test modunda sandık açılamaz.',
      chestType,
      rewardKind: 'gold',
      goldAwarded: 0,
      itemAwarded: null,
      convertedFromDuplicate: false,
      headline: 'Admin Test Koruması',
      subtext: 'Gerçek sandıklar etkilenmedi.',
      nextState: state,
      nextWallet: wallet,
    };
  }

  const ownedCount = state.chests[chestType] ?? 0;
  if (ownedCount <= 0) {
    return {
      ok: false,
      error: 'Bu sandıktan elinde bulunmuyor.',
      chestType,
      rewardKind: 'gold',
      goldAwarded: 0,
      itemAwarded: null,
      convertedFromDuplicate: false,
      headline: 'Sandık Yok',
      subtext: 'Görevler, başarımlar ve kilometre taşlarıyla sandık kazan!',
      nextState: state,
      nextWallet: wallet,
    };
  }

  const def = CHEST_DEFINITIONS[chestType];
  const rng = options?.rng ?? Math.random;
  const rollPercent = Math.max(0, Math.min(99.9999, rng() * 100));
  const ts = options?.timestampMs ?? Date.now();

  let chosenCategory: ChestDropCategory = 'gold';
  let cumulative = 0;
  for (const row of def.dropTable) {
    cumulative += row.chancePercent;
    if (rollPercent < cumulative) {
      chosenCategory = row.category;
      break;
    }
  }

  const decrementedState: ProgressionState = {
    ...state,
    chests: {
      ...state.chests,
      [chestType]: ownedCount - 1,
    },
    stats: {
      ...state.stats,
      totalChestsOpened: state.stats.totalChestsOpened + 1,
    },
  };

  const chestOpenIdempotencyKey = `chest_open:${chestType}:${decrementedState.stats.totalChestsOpened}:${ts}`;

  if (chosenCategory === 'ability' && def.abilityGrantCount > 0) {
    const candidates = ABILITY_IDS.filter(
      (id) => (wallet.abilityCharges[id] ?? 0) < ABILITY_MAX_CHARGES
    );
    if (candidates.length > 0) {
      const pickedId =
        candidates[Math.floor(Math.max(0, Math.min(0.9999, rng())) * candidates.length)];
      const pickedItem = getShopCatalogItem(pickedId);
      if (pickedItem && isAbilityId(pickedItem.id)) {
        const grant = grantAbilityChargeToWallet(wallet, pickedItem.id, def.abilityGrantCount, {
          sourceLabel: `${def.name}: +${def.abilityGrantCount} ${pickedItem.name}`,
          timestampMs: ts,
        });
        if (grant.ok) {
          let finalWallet = grant.wallet;
          let remainingToGrant = Math.max(0, def.abilityGrantCount - grant.addedCount);
          let extraSpillItem: ShopCatalogItem | null = null;
          let spillGoldAwarded = 0;

          // If Özel Sandık (+2) picked an ability with only 1 space left, spill +1 to another non-full ability
          if (remainingToGrant > 0) {
            const otherCandidates = ABILITY_IDS.filter(
              (id) =>
                id !== pickedItem.id && (finalWallet.abilityCharges[id] ?? 0) < ABILITY_MAX_CHARGES
            );
            if (otherCandidates.length > 0) {
              const secondId =
                otherCandidates[
                  Math.floor(Math.max(0, Math.min(0.9999, rng())) * otherCandidates.length)
                ];
              const secondItem = getShopCatalogItem(secondId);
              if (secondItem && isAbilityId(secondItem.id)) {
                const grant2 = grantAbilityChargeToWallet(
                  finalWallet,
                  secondItem.id,
                  remainingToGrant,
                  {
                    sourceLabel: `${def.name}: +${remainingToGrant} ${secondItem.name}`,
                    timestampMs: ts,
                  }
                );
                if (grant2.ok) {
                  finalWallet = grant2.wallet;
                  extraSpillItem = secondItem;
                  remainingToGrant = Math.max(0, remainingToGrant - grant2.addedCount);
                }
              }
            }
            if (remainingToGrant > 0) {
              const spillCredit = creditGoldToWallet(finalWallet, {
                amount: Math.max(6, Math.round(def.duplicateAbilityGold / 2)),
                source: 'treasure_chest',
                label: `${def.name} (Dolu Yetenek Altın Telafisi)`,
                idempotencyKey: `${chestOpenIdempotencyKey}:spill`,
                timestampMs: ts,
              });
              if (spillCredit.ok) {
                finalWallet = spillCredit.wallet;
                spillGoldAwarded = spillCredit.appliedAmount;
              }
            }
          }

          const headline = extraSpillItem
            ? `+${grant.addedCount} ${pickedItem.name} & +1 ${extraSpillItem.name}`
            : spillGoldAwarded > 0
            ? `+${grant.addedCount} ${pickedItem.name} & +${spillGoldAwarded} Altın`
            : `+${grant.addedCount} ${pickedItem.name}`;
          return {
            ok: true,
            chestType,
            rewardKind: 'ability',
            goldAwarded: spillGoldAwarded,
            itemAwarded: pickedItem,
            convertedFromDuplicate: false,
            headline,
            subtext: `${def.name} içinden oyun içi yetenek kazandın!`,
            nextState: decrementedState,
            nextWallet: finalWallet,
          };
        }
      }
    }
    // Duplicate-safe Gold fallback when all abilities are already at max stack
    const credit = creditGoldToWallet(wallet, {
      amount: def.duplicateAbilityGold,
      source: 'treasure_chest',
      label: `${def.name} (Yetenek Altın Dönüşümü)`,
      idempotencyKey: chestOpenIdempotencyKey,
      timestampMs: ts,
    });
    return {
      ok: true,
      chestType,
      rewardKind: 'gold',
      goldAwarded: credit.appliedAmount,
      itemAwarded: null,
      convertedFromDuplicate: true,
      headline: `+${credit.appliedAmount} Altın`,
      subtext: 'Tüm yetenek stokların dolu olduğu için altın telafisi verildi!',
      nextState: decrementedState,
      nextWallet: credit.wallet,
    };
  }

  if (chosenCategory === 'effect') {
    const candidates = SHOP_CATALOG.filter(
      (item) => item.category === 'effect' && !wallet.ownedItemIds.includes(item.id)
    );
    if (candidates.length > 0) {
      const picked = candidates[Math.floor(Math.max(0, Math.min(0.9999, rng())) * candidates.length)];
      const grant = grantRewardCosmeticToWallet(wallet, picked.id, {
        sourceLabel: `${def.name}: ${picked.name}`,
        timestampMs: ts,
      });
      if (grant.ok && grant.item) {
        return {
          ok: true,
          chestType,
          rewardKind: 'effect',
          goldAwarded: 0,
          itemAwarded: grant.item,
          convertedFromDuplicate: false,
          headline: grant.item.name,
          subtext: `${def.name} içinden yeni yakalama efekti kazandın!`,
          nextState: decrementedState,
          nextWallet: grant.wallet,
        };
      }
    }
    const credit = creditGoldToWallet(wallet, {
      amount: def.duplicateEffectGold,
      source: 'treasure_chest',
      label: `${def.name} (Efekt Altın Dönüşümü)`,
      idempotencyKey: chestOpenIdempotencyKey,
      timestampMs: ts,
    });
    return {
      ok: true,
      chestType,
      rewardKind: 'gold',
      goldAwarded: credit.appliedAmount,
      itemAwarded: null,
      convertedFromDuplicate: true,
      headline: `+${credit.appliedAmount} Altın`,
      subtext: 'Tüm efektlere sahip olduğun için altın bonusu verildi!',
      nextState: decrementedState,
      nextWallet: credit.wallet,
    };
  }

  if (chosenCategory === 'collection') {
    const discoveredWithoutCrest = COLLECTION_CATALOG.filter((entry) => {
      const rec = state.collection[entry.id];
      return Boolean(rec?.encountered) && !rec?.goldCrestUnlocked;
    });
    const credit = creditGoldToWallet(wallet, {
      amount: def.collectionBonusGold,
      source: 'treasure_chest',
      label: `${def.name} (Koleksiyon Ödülü)`,
      idempotencyKey: chestOpenIdempotencyKey,
      timestampMs: ts,
    });
    if (discoveredWithoutCrest.length > 0) {
      const pickedEntry =
        discoveredWithoutCrest[
          Math.floor(Math.max(0, Math.min(0.9999, rng())) * discoveredWithoutCrest.length)
        ];
      const prevRec = decrementedState.collection[pickedEntry.id] ?? createEmptyCollectionRecord();
      const nextCollectionState: ProgressionState = {
        ...decrementedState,
        collection: {
          ...decrementedState.collection,
          [pickedEntry.id]: {
            ...prevRec,
            goldCrestUnlocked: true,
          },
        },
      };
      return {
        ok: true,
        chestType,
        rewardKind: 'collection',
        goldAwarded: credit.appliedAmount,
        itemAwarded: null,
        collectionEntryAwarded: pickedEntry,
        convertedFromDuplicate: false,
        headline: `${pickedEntry.name} Altın Rozeti`,
        subtext: `Koleksiyon kartına Altın Rozet eklendi + ${credit.appliedAmount} Altın kazandın!`,
        nextState: nextCollectionState,
        nextWallet: credit.wallet,
      };
    }
    return {
      ok: true,
      chestType,
      rewardKind: 'collection',
      goldAwarded: credit.appliedAmount,
      itemAwarded: null,
      collectionEntryAwarded: null,
      convertedFromDuplicate: false,
      headline: `Koleksiyon Bonusu +${credit.appliedAmount} Altın`,
      subtext: `${def.name} içinden koleksiyon altın ödülü kazandın!`,
      nextState: decrementedState,
      nextWallet: credit.wallet,
    };
  }

  // Gold reward roll within published range
  const [minGold, maxGold] = def.goldRange;
  const span = Math.max(0, maxGold - minGold);
  const rolledGold = minGold + Math.floor(Math.max(0, Math.min(0.9999, rng())) * (span + 1));
  const credit = creditGoldToWallet(wallet, {
    amount: rolledGold,
    source: 'treasure_chest',
    label: `${def.name} Altın Ödülü`,
    idempotencyKey: chestOpenIdempotencyKey,
    timestampMs: ts,
  });

  return {
    ok: true,
    chestType,
    rewardKind: 'gold',
    goldAwarded: credit.appliedAmount,
    itemAwarded: null,
    convertedFromDuplicate: false,
    headline: `+${credit.appliedAmount} Altın`,
    subtext: `${def.name} ortak altın cüzdanına eklendi!`,
    nextState: decrementedState,
    nextWallet: credit.wallet,
  };
}

export function getShopItemForChestPreview(itemId: string): ShopCatalogItem | undefined {
  return getShopCatalogItem(itemId) ?? undefined;
}

/** Minimum owned chest count (> 3, i.e. at least 4) required to expose the "Tüm Sandıkları Aç" action */
export const BULK_CHEST_MIN_COUNT = 4;

export interface BulkChestAwardedItemSummary {
  readonly item: ShopCatalogItem;
  readonly count: number;
}

export interface BulkChestOpenOutcome {
  readonly ok: boolean;
  readonly error?: string;
  readonly chestType: TreasureChestType | 'all';
  readonly openedCount: number;
  readonly openedByType: Readonly<Record<TreasureChestType, number>>;
  readonly totalGoldAwarded: number;
  readonly itemsAwarded: readonly BulkChestAwardedItemSummary[];
  readonly collectionCrestsAwarded: readonly GhostCollectionEntryDefinition[];
  readonly outcomes: readonly ChestOpenOutcome[];
  readonly headline: string;
  readonly subtext: string;
  readonly nextState: ProgressionState;
  readonly nextWallet: GoldWalletState;
}

/**
 * Atomically opens every currently openable Treasure Chest (either all chests of a specific
 * `chestType` or all owned chests across normal/gold/special when `chestType` is omitted).
 *
 * Strictly preserves existing single-chest drop tables, probabilities, duplicate-safe gold
 * conversions, and inventory limits by executing `openTreasureChest` individually for each chest
 * with unique monotonically increasing timestamps/idempotency keys. Each chest is decremented
 * once and can never be opened twice.
 */
export function openAllTreasureChests(
  state: ProgressionState,
  wallet: GoldWalletState,
  options?: {
    readonly chestType?: TreasureChestType;
    readonly rng?: () => number;
    readonly isAdminTest?: boolean;
    readonly timestampMs?: number;
  }
): BulkChestOpenOutcome {
  const targetScope: TreasureChestType | 'all' = options?.chestType ?? 'all';
  const emptyOpenedByType: Record<TreasureChestType, number> = {
    normal: 0,
    gold: 0,
    special: 0,
  };

  if (options?.isAdminTest) {
    return {
      ok: false,
      error: 'Admin test modunda sandık açılamaz.',
      chestType: targetScope,
      openedCount: 0,
      openedByType: emptyOpenedByType,
      totalGoldAwarded: 0,
      itemsAwarded: [],
      collectionCrestsAwarded: [],
      outcomes: [],
      headline: 'Admin Test Koruması',
      subtext: 'Gerçek sandıklar etkilenmedi.',
      nextState: state,
      nextWallet: wallet,
    };
  }

  const typesToOpen: readonly TreasureChestType[] = options?.chestType
    ? [options.chestType]
    : CHEST_TYPE_ORDER;

  const totalToOpen = typesToOpen.reduce(
    (sum, t) => sum + Math.max(0, Math.floor(state.chests[t] ?? 0)),
    0
  );

  if (totalToOpen <= 0) {
    return {
      ok: false,
      error: 'Açılabilir sandık bulunmuyor.',
      chestType: targetScope,
      openedCount: 0,
      openedByType: emptyOpenedByType,
      totalGoldAwarded: 0,
      itemsAwarded: [],
      collectionCrestsAwarded: [],
      outcomes: [],
      headline: 'Sandık Yok',
      subtext: 'Görevler, başarımlar ve kilometre taşlarıyla sandık kazan!',
      nextState: state,
      nextWallet: wallet,
    };
  }

  const baseTs = options?.timestampMs ?? Date.now();
  let curState = state;
  let curWallet = wallet;
  let seq = 0;

  const outcomes: ChestOpenOutcome[] = [];
  const openedByType: Record<TreasureChestType, number> = {
    normal: 0,
    gold: 0,
    special: 0,
  };
  let totalGoldAwarded = 0;
  const itemAwardMap = new Map<string, { item: ShopCatalogItem; count: number }>();
  const collectionCrestMap = new Map<string, GhostCollectionEntryDefinition>();

  for (const chestType of typesToOpen) {
    const countForType = Math.max(0, Math.floor(curState.chests[chestType] ?? 0));
    for (let i = 0; i < countForType; i++) {
      const prevCharges = { ...curWallet.abilityCharges };
      const outcome = openTreasureChest(curState, curWallet, chestType, {
        rng: options?.rng,
        isAdminTest: false,
        timestampMs: baseTs + seq,
      });
      seq += 1;
      if (!outcome.ok) break;

      outcomes.push(outcome);
      openedByType[chestType] += 1;
      totalGoldAwarded += outcome.goldAwarded;

      if (outcome.rewardKind === 'ability') {
        // Compute exact per-ability charge deltas so +2 / spill grants are reflected 100% accurately
        for (const abId of ABILITY_IDS) {
          const delta =
            (outcome.nextWallet.abilityCharges[abId] ?? 0) - (prevCharges[abId] ?? 0);
          if (delta > 0) {
            const abItem = getShopCatalogItem(abId);
            if (abItem) {
              const prev = itemAwardMap.get(abItem.id);
              itemAwardMap.set(abItem.id, {
                item: abItem,
                count: (prev?.count ?? 0) + delta,
              });
            }
          }
        }
      } else if (outcome.itemAwarded) {
        const prev = itemAwardMap.get(outcome.itemAwarded.id);
        itemAwardMap.set(outcome.itemAwarded.id, {
          item: outcome.itemAwarded,
          count: (prev?.count ?? 0) + 1,
        });
      }

      if (outcome.collectionEntryAwarded) {
        collectionCrestMap.set(
          outcome.collectionEntryAwarded.id,
          outcome.collectionEntryAwarded
        );
      }

      curState = outcome.nextState;
      curWallet = outcome.nextWallet;
    }
  }

  const openedCount = outcomes.length;
  const itemsAwarded = Array.from(itemAwardMap.values());
  const collectionCrestsAwarded = Array.from(collectionCrestMap.values());

  const headline =
    totalGoldAwarded > 0
      ? `${openedCount} Sandık Açıldı · +${totalGoldAwarded} Altın`
      : `${openedCount} Sandık Açıldı!`;

  const summaryParts: string[] = [];
  if (totalGoldAwarded > 0) summaryParts.push(`+${totalGoldAwarded} Altın`);
  if (itemsAwarded.length > 0) {
    const totalItems = itemsAwarded.reduce((sum, entry) => sum + entry.count, 0);
    summaryParts.push(`${totalItems} Eşya`);
  }
  if (collectionCrestsAwarded.length > 0) {
    summaryParts.push(`${collectionCrestsAwarded.length} Altın Rozet`);
  }

  const subtext =
    summaryParts.length > 0
      ? `Toplam kazanç: ${summaryParts.join(' · ')} — tümü cüzdan ve envanterine eklendi!`
      : 'Tüm sandık ödülleri hesabına eklendi!';

  return {
    ok: openedCount > 0,
    chestType: targetScope,
    openedCount,
    openedByType,
    totalGoldAwarded,
    itemsAwarded,
    collectionCrestsAwarded,
    outcomes,
    headline,
    subtext,
    nextState: curState,
    nextWallet: curWallet,
  };
}

