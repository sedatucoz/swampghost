import { getBossConfig, isBossLevel } from './boss';
import { getCharacterDefinition } from './characters';
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_ORDER,
  DIFFICULTY_PROFILES,
  type DifficultyId,
  getComboMultiplierForStreak,
  resolveDifficultyId,
} from './difficulty';
import {
  claimDailyLoginReward,
  DAILY_LOGIN_GOLD_SCHEDULE,
  formatLocalDateKey,
  getDailyLoginStatus,
  grantRewardCosmeticToWallet,
  creditGoldToWallet,
  type GoldWalletState,
} from './goldEconomy';
import { MAX_PLAYABLE_RELEASE_LEVEL } from './levels';
import {
  getDifficultyMapProgress,
  getHighestCompletedLevelFromProgress,
  type WorldMapProgressStore,
} from './mapProgress';
import {
  DEFAULT_PERFORMANCE_MODE,
  normalizePerformanceProfileMode,
  type PerformanceProfileMode,
} from './performanceProfile';
import {
  COLLECTION_CATALOG,
  isCollectionEntryDiscovered,
  type ProgressionState,
} from './progressionSystem';
import {
  ABILITY_DEFINITIONS,
  ABILITY_IDS,
  ABILITY_MAX_CHARGES,
  type AbilityId,
  isAbilityId,
} from './abilities';
import {
  getShopCatalogItem,
  HELPER_MAX_LEVEL,
  type ShopCatalogItem,
} from './shopCatalog';
import type { GhostKind } from './types';
import type { PlayerProfileData } from '../services/leaderboardService';

// ============================================================================
// Stage 10 — Player Profile Overview, Enhanced 7-Day Daily Login,
// Smart First-Unlock Tutorial, Persistent Player Settings & Parental Gate
// ============================================================================

export const PLAYER_SETTINGS_STORAGE_KEY = 'swamp_ghost_player_settings_v1';
export const SMART_TUTORIAL_STORAGE_KEY = 'swamp_ghost_smart_tutorial_v1';

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

// ----------------------------------------------------------------------------
// A. Player Profile Overview (Shared Wallet + 5 Separate Difficulty Profiles)
// ----------------------------------------------------------------------------

export interface DifficultyProfileProgressRow {
  readonly difficulty: DifficultyId;
  readonly label: string;
  readonly shortTag: string;
  readonly highestUnlockedLevel: number;
  readonly completedLevelsCount: number;
  readonly maxPlayableLevels: number;
  readonly earnedStars: number;
  readonly maxStars: number;
  readonly totalXp: number;
  readonly bestScore: number;
  readonly level10BossDefeated: boolean;
  readonly level20BossDefeated: boolean;
}

export interface OwnedHelperSummary {
  readonly id: string;
  readonly name: string;
  readonly level: number;
  readonly maxLevel: number;
  readonly isEquipped: boolean;
}

export interface OwnedCosmeticSummary {
  readonly id: string;
  readonly name: string;
  readonly category: 'effect';
  readonly isEquipped: boolean;
}

export interface OwnedAbilitySummary {
  readonly id: AbilityId;
  readonly name: string;
  readonly charges: number;
  readonly maxCharges: number;
}

export interface PlayerProfileOverview {
  readonly playerLevel: number;
  readonly playerTitle: string;
  readonly totalXp: number;
  readonly currentGold: number;
  readonly totalGoldEarned: number;
  readonly totalGoldSpent: number;
  readonly totalGhostsCaught: number;
  readonly totalCompletedLevels: number;
  readonly maxTotalCompletedLevels: number;
  readonly totalStars: number;
  readonly maxTotalStars: number;
  readonly highestComboStreak: number;
  readonly highestComboMultiplier: number;
  readonly totalBossesDefeated: number;
  readonly level10BossDefeatedAny: boolean;
  readonly level20BossDefeatedAny: boolean;
  readonly collectionUnlockedCount: number;
  readonly collectionTotalCount: number;
  readonly ownedHelpers: readonly OwnedHelperSummary[];
  readonly ownedAbilities: readonly OwnedAbilitySummary[];
  readonly ownedEffects: readonly OwnedCosmeticSummary[];
  readonly perDifficulty: readonly DifficultyProfileProgressRow[];
}

function getBestScoreByDifficulty(
  profile: PlayerProfileData,
  difficulty: DifficultyId
): number {
  switch (difficulty) {
    case 'very_easy':
      return profile.bestVeryEasy ?? 0;
    case 'easy':
      return profile.bestEasy ?? 0;
    case 'normal':
      return profile.bestNormal ?? 0;
    case 'hard':
      return profile.bestHard ?? 0;
    case 'master':
      return profile.bestMaster ?? 0;
    default:
      return 0;
  }
}

/**
 * Derives Player Level strictly from the highest successfully completed level
 * across difficulties (0 before Level 1 is cleared, 1 after Level 1, 5 after Level 5, 20 after Level 20).
 * Never counts XP inflation, unlocked-but-unfinished levels, or abandoned runs.
 */
export function computePlayerAccountLevel(
  _totalXp: number,
  highestCompletedAcrossDifficulties: number
): { readonly level: number; readonly title: string } {
  const level = Math.max(
    0,
    Math.min(50, Math.floor(Number.isFinite(highestCompletedAcrossDifficulties) ? highestCompletedAcrossDifficulties : 0))
  );

  let title = 'Bataklık Çırağı';
  if (level >= 20) title = 'Bataklık Efsanesi';
  else if (level >= 15) title = 'Köy Koruyucusu';
  else if (level >= 10) title = 'Boss Avcısı';
  else if (level >= 5) title = 'Hayalet Kaşifi';

  return { level, title };
}

export function buildPlayerProfileOverview(params: {
  readonly profile: PlayerProfileData;
  readonly goldWallet: GoldWalletState;
  readonly mapProgressStore: WorldMapProgressStore;
  readonly progression: ProgressionState;
}): PlayerProfileOverview {
  const { profile, goldWallet, mapProgressStore, progression } = params;

  let totalMapXp = 0;
  let totalCompletedLevels = 0;
  let totalStars = 0;
  let highestCompletedAcross = 0;
  let level10BossDefeatedAny = false;
  let level20BossDefeatedAny = false;
  let distinctDifficultyBossClears = 0;

  const perDifficulty: DifficultyProfileProgressRow[] = DIFFICULTY_ORDER.map((diffId) => {
    const diffProfile = DIFFICULTY_PROFILES[diffId];
    const mapProg = getDifficultyMapProgress(mapProgressStore, diffId);
    let completedCount = 0;
    let earnedStars = 0;
    let bestMapScore = 0;

    for (let lv = 1; lv <= MAX_PLAYABLE_RELEASE_LEVEL; lv++) {
      const rec = mapProg.completedLevels[lv];
      if (rec?.completed) {
        completedCount += 1;
        earnedStars += Math.max(0, Math.min(3, Math.floor(rec.stars || 0)));
        if (rec.bestScore > bestMapScore) {
          bestMapScore = rec.bestScore;
        }
      }
    }

    const l10Cleared = Boolean(
      mapProg.map1Completed || mapProg.completedLevels[10]?.completed
    );
    const l20Cleared = Boolean(
      mapProg.map2Completed || mapProg.completedLevels[20]?.completed
    );
    if (l10Cleared) {
      level10BossDefeatedAny = true;
      distinctDifficultyBossClears += 1;
    }
    if (l20Cleared) {
      level20BossDefeatedAny = true;
      distinctDifficultyBossClears += 1;
    }

    const diffXp = Math.max(0, Math.floor(mapProg.totalXp || 0));
    totalMapXp += diffXp;
    totalCompletedLevels += completedCount;
    totalStars += earnedStars;
    highestCompletedAcross = Math.max(
      highestCompletedAcross,
      getHighestCompletedLevelFromProgress(mapProg)
    );

    const bestScore = Math.max(getBestScoreByDifficulty(profile, diffId), bestMapScore);

    return {
      difficulty: diffId,
      label: diffProfile.label,
      shortTag: diffProfile.shortTag,
      highestUnlockedLevel: Math.max(
        1,
        Math.min(MAX_PLAYABLE_RELEASE_LEVEL, mapProg.highestUnlockedLevel || 1)
      ),
      completedLevelsCount: completedCount,
      maxPlayableLevels: MAX_PLAYABLE_RELEASE_LEVEL,
      earnedStars,
      maxStars: MAX_PLAYABLE_RELEASE_LEVEL * 3,
      totalXp: diffXp,
      bestScore,
      level10BossDefeated: l10Cleared,
      level20BossDefeated: l20Cleared,
    };
  });

  const totalXp = Math.max(Math.max(0, Math.floor(profile.totalXp || 0)), totalMapXp);
  const { level: playerLevel, title: playerTitle } = computePlayerAccountLevel(
    totalXp,
    highestCompletedAcross
  );

  // Total catches across Stage 9 progression stats + collection catches
  let collectionCatchSum = 0;
  let collectionUnlockedCount = 0;
  for (const entry of COLLECTION_CATALOG) {
    const rec = progression.collection[entry.id];
    if (isCollectionEntryDiscovered(progression, entry, 'all')) {
      collectionUnlockedCount += 1;
    }
    if (rec && rec.caughtCount > 0) {
      collectionCatchSum += rec.caughtCount;
    }
  }
  const legacyNewGhostCatches =
    (profile.caughtGiant || 0) +
    (profile.caughtScary || 0) +
    (profile.caughtScholar || 0) +
    (profile.caughtFiery || 0) +
    (profile.caughtPrankster || 0) +
    (profile.caughtWealthy || 0);
  const totalGhostsCaught = Math.max(
    progression.stats.totalCatches || 0,
    collectionCatchSum,
    legacyNewGhostCatches
  );

  const highestComboStreak = Math.max(
    0,
    Math.floor(profile.bestCombo || 0),
    progression.stats.totalComboX5Hits > 0 ? 20 : 0
  );
  const highestComboMultiplier = getComboMultiplierForStreak(highestComboStreak);

  const totalBossesDefeated = Math.max(
    progression.stats.totalBossDefeats || 0,
    distinctDifficultyBossClears
  );

  // Shared owned helpers, active abilities, and effects (single account across all 5 difficulties)
  const ownedHelpers: OwnedHelperSummary[] = [];
  const ownedEffects: OwnedCosmeticSummary[] = [];

  for (const itemId of goldWallet.ownedItemIds) {
    const item = getShopCatalogItem(itemId);
    if (!item) continue;
    if (item.category === 'helper') {
      ownedHelpers.push({
        id: item.id,
        name: item.name,
        level: Math.max(1, Math.min(HELPER_MAX_LEVEL, goldWallet.helperLevels[item.id] ?? 1)),
        maxLevel: HELPER_MAX_LEVEL,
        isEquipped: goldWallet.equippedHelperId === item.id,
      });
    } else if (item.category === 'effect') {
      ownedEffects.push({
        id: item.id,
        name: item.name,
        category: 'effect',
        isEquipped: goldWallet.equippedEffectId === item.id,
      });
    }
  }

  const ownedAbilities: OwnedAbilitySummary[] = ABILITY_IDS.map((id) => ({
    id,
    name: ABILITY_DEFINITIONS[id].name,
    charges: goldWallet.abilityCharges[id] ?? 0,
    maxCharges: ABILITY_MAX_CHARGES,
  })).filter((entry) => entry.charges > 0);

  return {
    playerLevel,
    playerTitle,
    totalXp,
    currentGold: goldWallet.balance,
    totalGoldEarned: goldWallet.totalEarned,
    totalGoldSpent: goldWallet.totalSpent,
    totalGhostsCaught,
    totalCompletedLevels,
    maxTotalCompletedLevels: DIFFICULTY_ORDER.length * MAX_PLAYABLE_RELEASE_LEVEL,
    totalStars,
    maxTotalStars: DIFFICULTY_ORDER.length * MAX_PLAYABLE_RELEASE_LEVEL * 3,
    highestComboStreak,
    highestComboMultiplier,
    totalBossesDefeated,
    level10BossDefeatedAny:
      level10BossDefeatedAny || Boolean((progression.collection.boss_rare?.caughtCount ?? 0) > 0),
    level20BossDefeatedAny:
      level20BossDefeatedAny ||
      progression.stats.level20BossDefeats > 0 ||
      Boolean((progression.collection.boss_giant?.caughtCount ?? 0) > 0),
    collectionUnlockedCount,
    collectionTotalCount: COLLECTION_CATALOG.length,
    ownedHelpers,
    ownedAbilities,
    ownedEffects,
    perDifficulty,
  };
}

// ----------------------------------------------------------------------------
// B. Enhanced 7-Day Daily Login Rewards (Controlled Gold + Day 7 Cosmetic)
// ----------------------------------------------------------------------------

/**
 * Curated starter-friendly Effect & Ability pool eligible for the Day 7 Weekly Daily Login bonus.
 * Never grants high-end helpers or inflates the gold economy; if all are owned/full,
 * awards a controlled +15 Altın duplicate fallback bonus.
 */
export const DAILY_LOGIN_DAY7_COSMETIC_POOL: readonly string[] = Object.freeze([
  'fx_golden_sparkle',
  'fx_green_nature',
  'fx_blue_magic',
  'ability_magic_lantern',
  'ability_hourglass',
  'ability_swamp_shield',
]);

export const DAILY_LOGIN_DAY7_DUPLICATE_GOLD_BONUS = 8;

export interface DailyLoginCalendarDay {
  readonly day: number; // 1..7
  readonly goldAmount: number;
  readonly hasCosmeticBonus: boolean;
  readonly cosmeticBonusLabel: string | null;
  readonly cosmeticPreviewItem: ShopCatalogItem | null;
  readonly status: 'claimed' | 'available_today' | 'locked';
}

export interface DailyLoginOverview {
  readonly todayDateKey: string;
  readonly canClaimToday: boolean;
  readonly nextStreakDay: number;
  readonly currentStreakDay: number;
  readonly totalClaims: number;
  readonly nextRewardGold: number;
  readonly nextCosmeticReward: ShopCatalogItem | null;
  readonly days: readonly DailyLoginCalendarDay[];
}

export function pickNextDailyLoginCosmetic(
  wallet: GoldWalletState
): ShopCatalogItem | null {
  for (const itemId of DAILY_LOGIN_DAY7_COSMETIC_POOL) {
    const item = getShopCatalogItem(itemId);
    if (!item) continue;
    if (item.category === 'ability' && isAbilityId(item.id)) {
      if ((wallet.abilityCharges[item.id] ?? 0) < ABILITY_MAX_CHARGES) {
        return item;
      }
    } else if (!wallet.ownedItemIds.includes(itemId)) {
      return item;
    }
  }
  return null;
}

export function getDailyLoginOverview(
  wallet: GoldWalletState,
  todayDateKey: string = formatLocalDateKey()
): DailyLoginOverview {
  const status = getDailyLoginStatus(wallet, todayDateKey);
  const nextCosmeticForDay7 = pickNextDailyLoginCosmetic(wallet);

  const days: DailyLoginCalendarDay[] = DAILY_LOGIN_GOLD_SCHEDULE.map((goldAmount, idx) => {
    const day = idx + 1;
    const isDay7 = day === 7;
    let dayStatus: DailyLoginCalendarDay['status'] = 'locked';

    if (status.canClaimToday) {
      if (day < status.nextStreakDay) {
        dayStatus = 'claimed';
      } else if (day === status.nextStreakDay) {
        dayStatus = 'available_today';
      }
    } else {
      if (day <= status.currentStreakDay) {
        dayStatus = 'claimed';
      }
    }

    return {
      day,
      goldAmount,
      hasCosmeticBonus: isDay7,
      cosmeticBonusLabel: isDay7
        ? nextCosmeticForDay7
          ? `+ ${nextCosmeticForDay7.name}`
          : `+${DAILY_LOGIN_DAY7_DUPLICATE_GOLD_BONUS} Bonus Altın`
        : null,
      cosmeticPreviewItem: isDay7 ? nextCosmeticForDay7 : null,
      status: dayStatus,
    };
  });

  return {
    todayDateKey,
    canClaimToday: status.canClaimToday,
    nextStreakDay: status.nextStreakDay,
    currentStreakDay: status.currentStreakDay,
    totalClaims: wallet.dailyLogin.totalClaims,
    nextRewardGold: status.nextRewardGold,
    nextCosmeticReward: status.nextStreakDay === 7 ? nextCosmeticForDay7 : null,
    days,
  };
}

export interface ClaimEnhancedDailyLoginResult {
  readonly ok: boolean;
  readonly alreadyClaimed: boolean;
  readonly blockedByAdmin: boolean;
  readonly streakDay: number;
  readonly goldAwarded: number;
  readonly cosmeticAwarded: ShopCatalogItem | null;
  readonly duplicateFallbackGold: number;
  readonly headline: string;
  readonly subtext: string;
  readonly wallet: GoldWalletState;
}

/**
 * Claims today's daily login reward atomically:
 * - Strictly blocked if already claimed on `todayDateKey` (even across restarts/reloads)
 * - Strictly isolated from Admin Test Mode
 * - Awards the balanced gold schedule from `goldEconomy.ts`
 * - On Day 7, additionally grants 1 unowned starter cosmetic (or +15 Altın fallback)
 */
export function claimEnhancedDailyLoginReward(
  wallet: GoldWalletState,
  todayDateKey: string = formatLocalDateKey(),
  options?: {
    readonly isAdminTest?: boolean;
    readonly timestampMs?: number;
  }
): ClaimEnhancedDailyLoginResult {
  if (options?.isAdminTest) {
    return {
      ok: false,
      alreadyClaimed: false,
      blockedByAdmin: true,
      streakDay: wallet.dailyLogin.streakDay,
      goldAwarded: 0,
      cosmeticAwarded: null,
      duplicateFallbackGold: 0,
      headline: 'Admin Test Koruması',
      subtext: 'Admin test modunda günlük giriş ödülü alınamaz.',
      wallet,
    };
  }

  const baseClaim = claimDailyLoginReward(wallet, todayDateKey, false);
  if (!baseClaim.ok) {
    return {
      ok: false,
      alreadyClaimed: baseClaim.alreadyClaimed,
      blockedByAdmin: false,
      streakDay: baseClaim.streakDay,
      goldAwarded: 0,
      cosmeticAwarded: null,
      duplicateFallbackGold: 0,
      headline: 'Bugünün Ödülü Alındı',
      subtext: 'Yarın yeni günlük giriş ödülün hazır olacak.',
      wallet,
    };
  }

  let nextWallet = baseClaim.wallet;
  let cosmeticAwarded: ShopCatalogItem | null = null;
  let duplicateFallbackGold = 0;

  if (baseClaim.streakDay === 7) {
    const candidate = pickNextDailyLoginCosmetic(nextWallet);
    if (candidate) {
      const grantRes = grantRewardCosmeticToWallet(nextWallet, candidate.id, {
        isAdminTest: false,
        sourceLabel: `7. Gün Giriş Ödülü: ${candidate.name}`,
        timestampMs: options?.timestampMs,
      });
      if (grantRes.ok && grantRes.item) {
        nextWallet = grantRes.wallet;
        cosmeticAwarded = grantRes.item;
      }
    }

    if (!cosmeticAwarded) {
      const bonusCredit = creditGoldToWallet(nextWallet, {
        amount: DAILY_LOGIN_DAY7_DUPLICATE_GOLD_BONUS,
        source: 'daily_login',
        label: '7. Gün Ödül Yedek Bonusu',
        idempotencyKey: `daily_login_day7_bonus:${todayDateKey}`,
        timestampMs: options?.timestampMs,
      });
      if (bonusCredit.ok) {
        nextWallet = bonusCredit.wallet;
        duplicateFallbackGold = bonusCredit.appliedAmount;
      }
    }
  }

  const totalGold = baseClaim.rewardGold + duplicateFallbackGold;
  const headline = cosmeticAwarded
    ? `+${totalGold} Altın & ${cosmeticAwarded.name}!`
    : `+${totalGold} Altın Kazanıldı!`;
  const subtext = cosmeticAwarded
    ? `7. Gün haftalık seri ödülün ve özel hediyen hesabına eklendi.`
    : `Gün ${baseClaim.streakDay}/7 giriş ödülü ortak altın cüzdanına eklendi.`;

  return {
    ok: true,
    alreadyClaimed: false,
    blockedByAdmin: false,
    streakDay: baseClaim.streakDay,
    goldAwarded: totalGold,
    cosmeticAwarded,
    duplicateFallbackGold,
    headline,
    subtext,
    wallet: nextWallet,
  };
}

// ----------------------------------------------------------------------------
// C. Smart First-Unlock Tutorial (Exact requiredHits from characters.ts / boss.ts)
// ----------------------------------------------------------------------------

export type SmartTutorialId =
  | 'normal'
  | 'small'
  | 'approacher'
  | 'tall'
  | 'fat'
  | 'boss_10'
  | 'scholar'
  | 'scary'
  | 'fiery'
  | 'prankster'
  | 'wealthy'
  | 'boss_20';

export interface SmartTutorialEntry {
  readonly id: SmartTutorialId;
  readonly kind: GhostKind;
  readonly unlockLevel: number;
  readonly isBoss: boolean;
  readonly title: string;
  /** Exact tap requirement sourced directly from CHARACTER_REGISTRY or getBossConfig */
  readonly requiredHits: number;
  readonly shortTip: string;
  readonly kidFriendlyHint: string;
}

function createGhostTutorialEntry(
  id: Exclude<SmartTutorialId, 'boss_10' | 'boss_20'>,
  kind: GhostKind,
  shortTip: string,
  kidFriendlyHint: string
): SmartTutorialEntry {
  const def = getCharacterDefinition(kind);
  return Object.freeze({
    id,
    kind,
    unlockLevel: def.unlockLevel,
    isBoss: false,
    title: def.name,
    // Read strictly from source code (CHARACTER_REGISTRY), never hardcoded/guessed
    requiredHits: def.requiredHits,
    shortTip,
    kidFriendlyHint,
  });
}

function createBossTutorialEntry(
  id: 'boss_10' | 'boss_20',
  bossLevel: 10 | 20,
  title: string,
  shortTip: string,
  kidFriendlyHint: string
): SmartTutorialEntry {
  const bossCfg = getBossConfig(bossLevel);
  return Object.freeze({
    id,
    kind: bossCfg.kind,
    unlockLevel: bossLevel,
    isBoss: true,
    title,
    // Read strictly from source code (getBossConfig), never hardcoded/guessed
    requiredHits: bossCfg.maxHp,
    shortTip,
    kidFriendlyHint,
  });
}

export const SMART_TUTORIAL_CATALOG: readonly SmartTutorialEntry[] = Object.freeze([
  createGhostTutorialEntry(
    'normal',
    'normal',
    'Bataklıktan çıkınca tek dokunuşla yakala!',
    'Sakin hareket eder, başlangıç için harika bir alıştırma!'
  ),
  createGhostTutorialEntry(
    'small',
    'small',
    'Minik ve çevik! Hızlıca kaybolmadan yakala.',
    'Boyu küçük olduğu için çıktığı anda hemen dokun.'
  ),
  createGhostTutorialEntry(
    'approacher',
    'approacher',
    'Uzak bataklıktan sana doğru hızla gelir!',
    'Yaklaşıp büyümeden önce yakalarsan kaçamaz.'
  ),
  createGhostTutorialEntry(
    'tall',
    'tall',
    'Uzun hayaleti yakalamak için art arda dokun!',
    'İlk dokunuşta küçülür, ikinci dokunuşta tamamen yakalanır.'
  ),
  createGhostTutorialEntry(
    'fat',
    'fat',
    'Tombul ve dayanıklı! Yakalamak için hızlıca 3 kez dokun.',
    'Sakin yükselir ama tamamen gitmesi için 3 dokunuş ister.'
  ),
  createBossTutorialEntry(
    'boss_10',
    10,
    'Seviye 10 Boss · Nadir Hayalet',
    'Tam 50 başarılı dokunuşla yen! Saldırılarına dikkat et.',
    'Her saldırısı kaçan sayacını artırır, hızlı dokunarak onu geri it!'
  ),
  createGhostTutorialEntry(
    'scholar',
    'scholar',
    'Kitap okuyan Bilgin Hayalet bol Puan kazandırır!',
    'Tek dokunuşla yakalanır ve seviye çubuğunu hızla doldurur.'
  ),
  createGhostTutorialEntry(
    'scary',
    'scary',
    'İlk dokunuşta pençe savurur, ikinci dokunuşta yakalanır!',
    'Korkma, geri çekilince bir kez daha dokunman yeterli.'
  ),
  createGhostTutorialEntry(
    'fiery',
    'fiery',
    'İlk dokunuşta yana kaçar! Peşinden 2. kez dokun.',
    'Sağa ya da sola zıplayınca gözün onda olsun, hemen yakala!'
  ),
  createGhostTutorialEntry(
    'prankster',
    'prankster',
    'İlk çıkışında şaka yapıp dalar, 2. çıkışında yakalanır!',
    'Dil çıkarıp kaybolduğunda bekle, tekrar çıkınca hemen dokun.'
  ),
  createGhostTutorialEntry(
    'wealthy',
    'wealthy',
    'Taçlı Zengin Hayalet ekstra altın kazandırır!',
    'Kaçırmadan dokun, cüzdanına 1–4 arası altın eklensin.'
  ),
  createBossTutorialEntry(
    'boss_20',
    20,
    'Seviye 20 Boss · Dev Hayalet',
    'Büyük final! Tam 100 başarılı dokunuşla Dev Hayaleti yen.',
    'Ritmini koru, saldırı uyarısında temponu artır ve ilk 20 seviyeyi tamamla!'
  ),
]);

const SMART_TUTORIAL_BY_ID: Readonly<Record<SmartTutorialId, SmartTutorialEntry>> =
  SMART_TUTORIAL_CATALOG.reduce(
    (acc, entry) => {
      acc[entry.id] = entry;
      return acc;
    },
    {} as Record<SmartTutorialId, SmartTutorialEntry>
  );

export function getSmartTutorialEntry(id: SmartTutorialId): SmartTutorialEntry {
  return SMART_TUTORIAL_BY_ID[id];
}

export function resolveSmartTutorialIdForLevel(level: number): SmartTutorialId | null {
  switch (Math.floor(level)) {
    case 2:
      return 'small';
    case 3:
      return 'approacher';
    case 4:
      return 'tall';
    case 5:
      return 'fat';
    case 10:
      return 'boss_10';
    case 11:
      return 'scholar';
    case 12:
      return 'scary';
    case 13:
      return 'fiery';
    case 14:
      return 'prankster';
    case 15:
      return 'wealthy';
    case 20:
      return 'boss_20';
    default:
      return null;
  }
}

export function resolveSmartTutorialIdForGhost(
  kind: GhostKind,
  isBoss: boolean,
  level: number
): SmartTutorialId | null {
  if (isBoss) {
    if (level === 10 && kind === 'rare') return 'boss_10';
    if (level === 20 && kind === 'giant') return 'boss_20';
    return null;
  }
  switch (kind) {
    case 'small':
    case 'approacher':
    case 'tall':
    case 'fat':
    case 'scholar':
    case 'scary':
    case 'fiery':
    case 'prankster':
    case 'wealthy':
      return kind;
    default:
      return null;
  }
}

/**
 * Separate in-game tip popups ("İPUCU" pill) are removed on Levels 1–6,
 * Levels 11–16, and ALL Boss levels (10, 20, 30, 40, 50) because every tip
 * is now consolidated directly inside the matching ghost or Boss notification card.
 */
export function isSeparateTipSuppressedForLevel(level: number): boolean {
  const lvl = Math.floor(level);
  if (lvl >= 1 && lvl <= 6) return true;
  if (lvl >= 11 && lvl <= 16) return true;
  return isBossLevel(lvl);
}

/**
 * Returns the consolidated tip text (shortTip + kidFriendlyHint) to embed directly
 * inside a ghost's or Boss's own notification card so zero tutorial information is lost
 * and tips never bleed between different ghosts or Bosses.
 */
export function getConsolidatedTipForNotice(params: {
  level: number;
  ghostKind?: GhostKind;
  isBoss?: boolean;
  bossMaxHp?: number;
}): string | null {
  const lvl = Math.floor(params.level);

  if (params.isBoss || isBossLevel(lvl)) {
    if (lvl === 10) {
      const entry = SMART_TUTORIAL_BY_ID.boss_10;
      return `${entry.shortTip} ${entry.kidFriendlyHint}`;
    }
    if (lvl === 20) {
      const entry = SMART_TUTORIAL_BY_ID.boss_20;
      return `${entry.shortTip} ${entry.kidFriendlyHint}`;
    }
    const hp = Math.max(1, Math.floor(params.bossMaxHp ?? getBossConfig(lvl).maxHp));
    return `Tam ${hp} başarılı dokunuşla yen! Her saldırısı kaçan sayacını +1 artırır, ritmini koruyup hızlıca dokun.`;
  }

  if (lvl === 6) {
    return 'Normal ve Minik 1, Uzun 2, Şişman 3 dokunuş ister; Hızlı yaklaşanı büyümeden yakala!';
  }

  const kind = params.ghostKind;
  if (!kind) return null;

  if (kind === 'normal') {
    const entry = SMART_TUTORIAL_BY_ID.normal;
    return `${entry.shortTip} ${entry.kidFriendlyHint}`;
  }

  const tutId = resolveSmartTutorialIdForGhost(kind, false, lvl);
  if (!tutId) return null;
  const entry = SMART_TUTORIAL_BY_ID[tutId];
  return entry ? `${entry.shortTip} ${entry.kidFriendlyHint}` : null;
}

export interface SmartTutorialState {
  readonly version: 1;
  readonly seenIds: readonly SmartTutorialId[];
  readonly tipsEnabled: boolean;
}

export function createInitialSmartTutorialState(): SmartTutorialState {
  return {
    version: 1,
    seenIds: [],
    tipsEnabled: true,
  };
}

export function normalizeSmartTutorialState(raw: unknown): SmartTutorialState {
  if (!raw || typeof raw !== 'object') {
    return createInitialSmartTutorialState();
  }
  const obj = raw as Record<string, unknown>;
  const validSet = new Set<string>(SMART_TUTORIAL_CATALOG.map((e) => e.id));
  const seen: SmartTutorialId[] = [];
  if (Array.isArray(obj.seenIds)) {
    for (const id of obj.seenIds) {
      if (typeof id === 'string' && validSet.has(id) && !seen.includes(id as SmartTutorialId)) {
        seen.push(id as SmartTutorialId);
      }
    }
  }
  return {
    version: 1,
    seenIds: seen,
    tipsEnabled: typeof obj.tipsEnabled === 'boolean' ? obj.tipsEnabled : true,
  };
}

export function loadSmartTutorialState(storage?: StorageLike | null): SmartTutorialState {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return createInitialSmartTutorialState();
  try {
    const raw = store.getItem(SMART_TUTORIAL_STORAGE_KEY);
    if (!raw) return createInitialSmartTutorialState();
    return normalizeSmartTutorialState(JSON.parse(raw));
  } catch {
    return createInitialSmartTutorialState();
  }
}

export function saveSmartTutorialState(
  state: SmartTutorialState,
  storage?: StorageLike | null
): boolean {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return false;
  try {
    store.setItem(
      SMART_TUTORIAL_STORAGE_KEY,
      JSON.stringify(normalizeSmartTutorialState(state))
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Checks whether a smart tutorial tip should be displayed on first unlock/encounter,
 * returning the entry and updated persisted state. Strictly isolated from Admin Test Mode.
 */
export function triggerSmartTutorialIfUnseen(
  state: SmartTutorialState,
  tutorialId: SmartTutorialId | null,
  options?: { readonly isAdminTest?: boolean }
): {
  readonly entry: SmartTutorialEntry | null;
  readonly nextState: SmartTutorialState;
  readonly newlySeen: boolean;
} {
  if (!tutorialId || !state.tipsEnabled) {
    return { entry: null, nextState: state, newlySeen: false };
  }
  if (state.seenIds.includes(tutorialId)) {
    return { entry: null, nextState: state, newlySeen: false };
  }
  const entry = getSmartTutorialEntry(tutorialId);
  if (options?.isAdminTest) {
    // In Admin Test Mode, do NOT mutate real persisted seenIds
    return { entry: null, nextState: state, newlySeen: false };
  }
  return {
    entry,
    nextState: {
      ...state,
      seenIds: [...state.seenIds, tutorialId],
    },
    newlySeen: true,
  };
}

export function resetSmartTutorialSeen(state: SmartTutorialState): SmartTutorialState {
  return {
    ...state,
    seenIds: [],
    tipsEnabled: true,
  };
}

// ----------------------------------------------------------------------------
// D. Persistent Player Settings (Music, SFX, Vibration, Visual Effects, Helper)
// ----------------------------------------------------------------------------

export type VisualEffectIntensity = 'off' | 'low' | 'normal' | 'high';

export const VISUAL_EFFECT_INTENSITY_META: Readonly<
  Record<
    VisualEffectIntensity,
    {
      readonly label: string;
      readonly description: string;
      readonly scaleMultiplier: number;
      readonly alphaMultiplier: number;
      readonly enabled: boolean;
    }
  >
> = Object.freeze({
  off: Object.freeze({
    label: 'Kapalı',
    description: 'Ekstra yakalama parıltıları kapalı',
    scaleMultiplier: 0,
    alphaMultiplier: 0,
    enabled: false,
  }),
  low: Object.freeze({
    label: 'Düşük',
    description: 'Sade ve hafif görsel efektler',
    scaleMultiplier: 0.72,
    alphaMultiplier: 0.55,
    enabled: true,
  }),
  normal: Object.freeze({
    label: 'Normal',
    description: 'Dengeli ve net Swamp Ghost görünümü',
    scaleMultiplier: 1.0,
    alphaMultiplier: 1.0,
    enabled: true,
  }),
  high: Object.freeze({
    label: 'Yüksek',
    description: 'Canlı parıltılar (hayaletleri kapatmaz)',
    scaleMultiplier: 1.18,
    alphaMultiplier: 1.15,
    enabled: true,
  }),
});

export interface PlayerSettingsState {
  readonly version: 1;
  /** 0..100 ambient swamp music volume */
  readonly musicVolume: number;
  /** 0..100 existing gameplay sound effects volume */
  readonly sfxVolume: number;
  /** Haptic tactile feedback on supported devices */
  readonly vibrationEnabled: boolean;
  /** Visual effect intensity level */
  readonly visualEffectIntensity: VisualEffectIntensity;
  /** Visual performance profile mode ('auto' default or manual lock) */
  readonly performanceMode: PerformanceProfileMode;
  /** Whether the active Helper Companion widget is displayed during gameplay */
  readonly showHelperCompanion: boolean;
  /** Optional parental purchase lock requiring Parental Gate before shop/store purchases */
  readonly parentalPurchaseProtection: boolean;
}

export const DEFAULT_PLAYER_SETTINGS: PlayerSettingsState = Object.freeze({
  version: 1,
  musicVolume: 65,
  sfxVolume: 85,
  vibrationEnabled: true,
  visualEffectIntensity: 'normal',
  performanceMode: DEFAULT_PERFORMANCE_MODE,
  showHelperCompanion: true,
  parentalPurchaseProtection: false,
});

function clampPercent(value: unknown, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function normalizeIntensity(value: unknown): VisualEffectIntensity {
  if (value === 'off' || value === 'low' || value === 'normal' || value === 'high') {
    return value;
  }
  return 'normal';
}

export function normalizePlayerSettings(raw: unknown): PlayerSettingsState {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_PLAYER_SETTINGS;
  }
  const obj = raw as Record<string, unknown>;
  return {
    version: 1,
    musicVolume: clampPercent(obj.musicVolume, DEFAULT_PLAYER_SETTINGS.musicVolume),
    sfxVolume: clampPercent(obj.sfxVolume, DEFAULT_PLAYER_SETTINGS.sfxVolume),
    vibrationEnabled:
      typeof obj.vibrationEnabled === 'boolean'
        ? obj.vibrationEnabled
        : DEFAULT_PLAYER_SETTINGS.vibrationEnabled,
    visualEffectIntensity: normalizeIntensity(obj.visualEffectIntensity),
    performanceMode: normalizePerformanceProfileMode(obj.performanceMode),
    showHelperCompanion:
      typeof obj.showHelperCompanion === 'boolean'
        ? obj.showHelperCompanion
        : DEFAULT_PLAYER_SETTINGS.showHelperCompanion,
    parentalPurchaseProtection: false,
  };
}

export function loadPlayerSettings(
  storage?: StorageLike | null,
  legacyEffectsEnabled?: boolean
): PlayerSettingsState {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) {
    if (legacyEffectsEnabled === false) {
      return { ...DEFAULT_PLAYER_SETTINGS, visualEffectIntensity: 'off' };
    }
    return DEFAULT_PLAYER_SETTINGS;
  }
  try {
    const raw = store.getItem(PLAYER_SETTINGS_STORAGE_KEY);
    if (!raw) {
      if (legacyEffectsEnabled === false) {
        return { ...DEFAULT_PLAYER_SETTINGS, visualEffectIntensity: 'off' };
      }
      return DEFAULT_PLAYER_SETTINGS;
    }
    return normalizePlayerSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_PLAYER_SETTINGS;
  }
}

export function savePlayerSettings(
  settings: PlayerSettingsState,
  storage?: StorageLike | null
): boolean {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return false;
  try {
    store.setItem(
      PLAYER_SETTINGS_STORAGE_KEY,
      JSON.stringify(normalizePlayerSettings(settings))
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Triggers a gentle, child-friendly haptic pulse only when vibration is enabled
 * and the device supports `navigator.vibrate`.
 */
export function triggerHapticFeedback(
  settings: Pick<PlayerSettingsState, 'vibrationEnabled'>,
  pattern: number | number[] = 12
): boolean {
  if (!settings.vibrationEnabled) return false;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return false;
  }
  try {
    return navigator.vibrate(pattern);
  } catch {
    return false;
  }
}

// ----------------------------------------------------------------------------
// E. Google Play Families-Compliant Parental Gate & Child-Safe Purchase Controls
// ----------------------------------------------------------------------------

const TURKISH_NUMBER_WORDS: Readonly<Record<number, string>> = Object.freeze({
  3: 'Üç',
  4: 'Dört',
  5: 'Beş',
  6: 'Altı',
  7: 'Yedi',
  8: 'Sekiz',
  9: 'Dokuz',
  11: 'On bir',
  12: 'On iki',
});

export interface ParentalGateChallenge {
  readonly id: string;
  readonly promptText: string;
  readonly hintText: string;
  readonly expectedAnswer: number;
}

const PARENTAL_GATE_PAIRS: readonly (readonly [number, number])[] = Object.freeze([
  [6, 7],
  [7, 8],
  [8, 9],
  [6, 9],
  [7, 9],
  [4, 12],
  [3, 12],
  [5, 11],
  [6, 8],
  [4, 9],
  [7, 11],
  [8, 12],
]);

/**
 * Generates an adult-readable Turkish multiplication word challenge compliant with
 * Google Play Families Parental Gate requirements (prevents young children from
 * randomly tapping through real-money purchase or parental settings screens).
 */
export function generateParentalGateChallenge(
  rng: () => number = Math.random
): ParentalGateChallenge {
  const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * PARENTAL_GATE_PAIRS.length);
  const [a, b] = PARENTAL_GATE_PAIRS[idx] ?? [7, 8];
  const wordA = TURKISH_NUMBER_WORDS[a] ?? String(a);
  const wordB = (TURKISH_NUMBER_WORDS[b] ?? String(b)).toLocaleLowerCase('tr-TR');
  const expectedAnswer = a * b;
  return {
    id: `pg_${a}x${b}_${idx}`,
    promptText: `${wordA} çarpı ${wordB} kaç eder?`,
    hintText: 'Sadece yetişkinler / ebeveynler için doğrulama',
    expectedAnswer,
  };
}

export function verifyParentalGateAnswer(
  challenge: ParentalGateChallenge,
  rawInput: string
): boolean {
  const trimmed = rawInput.trim();
  if (!/^\d{1,4}$/.test(trimmed)) return false;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isFinite(parsed) && parsed === challenge.expectedAnswer;
}

export interface RealMoneyPackageDisplay {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** Real-money price is NEVER hardcoded; populated solely by Google Play Store on Android */
  readonly clearPriceDisplay: string | null;
  readonly priceSource: 'google_play_console';
  readonly goldAmount: number;
  readonly billingChannel: 'google_play';
  readonly isAvailableInWebPreview: boolean;
}

/**
 * Transparent Google Play gold pack catalog (strictly non-gacha, exact fixed gold amount).
 * Prices are managed exclusively in Google Play Console and localized dynamically per country/currency
 * by Google Play Billing on Android. Zero prices are hardcoded in application code.
 */
export const GOOGLE_PLAY_TRANSPARENT_PACKAGES: readonly RealMoneyPackageDisplay[] = Object.freeze([
  Object.freeze({
    id: 'swamp_gold_mini_100',
    name: 'Mini Paket',
    description: 'Tam 100 Altın — Sabit ve açık içerik, rastgele çekiliş içermez.',
    clearPriceDisplay: null,
    priceSource: 'google_play_console',
    goldAmount: 100,
    billingChannel: 'google_play',
    isAvailableInWebPreview: false,
  }),
  Object.freeze({
    id: 'swamp_gold_medium_300',
    name: 'Orta Paket',
    description: 'Tam 300 Altın — Sabit ve açık içerik, rastgele çekiliş içermez.',
    clearPriceDisplay: null,
    priceSource: 'google_play_console',
    goldAmount: 300,
    billingChannel: 'google_play',
    isAvailableInWebPreview: false,
  }),
  Object.freeze({
    id: 'swamp_gold_large_700',
    name: 'Büyük Paket',
    description: 'Tam 700 Altın — Sabit ve açık içerik, rastgele çekiliş içermez.',
    clearPriceDisplay: null,
    priceSource: 'google_play_console',
    goldAmount: 700,
    billingChannel: 'google_play',
    isAvailableInWebPreview: false,
  }),
  Object.freeze({
    id: 'swamp_gold_mega_1500',
    name: 'Mega Paket',
    description: 'Tam 1.500 Altın — Sabit ve açık içerik, rastgele çekiliş içermez.',
    clearPriceDisplay: null,
    priceSource: 'google_play_console',
    goldAmount: 1500,
    billingChannel: 'google_play',
    isAvailableInWebPreview: false,
  }),
]);
