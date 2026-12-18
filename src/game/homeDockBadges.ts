import type { DifficultyId } from './difficulty';
import {
  WEEKLY_CRYSTAL_QUESTS,
  getDailyDealsSnapshot,
  type SwampCrystalWalletState,
} from './crystalAndShopSystem';
import {
  getDailyQuestsView,
  getTotalOwnedChests,
  type ProgressionState,
} from './progressionSystem';

export interface HomeDockBadgeCounts {
  /** Hayalet Dükkânı: ONLY shop-scoped claimable rewards (completed & unclaimed weekly crystal quests) */
  readonly shop: number;
  /** Kitap / Görevler: ONLY completed & unclaimed daily quests (excludes achievements, milestones & chests) */
  readonly quests: number;
  /** Sandıklar: ONLY unopened chests waiting to be opened */
  readonly chests: number;
  /** Fırsatlar: ONLY valid unclaimed daily deal rewards (e.g. unclaimed daily free gift) */
  readonly deals: number;
  /** Oynanış Rehberi (?): never displays a badge */
  readonly guide: 0;
}

/**
 * Computes strictly isolated, real-data notification badge counts for each
 * bottom dock icon on the Home screen. Never mixes counts across sections and
 * returns 0 when nothing is pending so zero-value badges remain hidden.
 */
export function computeHomeDockBadges(params: {
  readonly progression: ProgressionState;
  readonly selectedDifficulty: DifficultyId;
  readonly crystalWallet: SwampCrystalWalletState;
  readonly trustedNowMs: number;
}): HomeDockBadgeCounts {
  const { progression, selectedDifficulty, crystalWallet, trustedNowMs } = params;

  // 1. Book / Quests: ONLY completed and unclaimed daily quests
  const quests = getDailyQuestsView(progression, selectedDifficulty).filter(
    (q) => q.completed && !q.claimed
  ).length;

  // 2. Chests: ONLY unopened chests waiting in inventory
  const chests =
    getTotalOwnedChests(progression) +
    Math.max(0, Math.floor(crystalWallet.premiumChests?.rare_item ?? 0)) +
    Math.max(0, Math.floor(crystalWallet.premiumChests?.weekly_special ?? 0));

  // 3. Deals (Fırsatlar): ONLY unclaimed valid daily free gift in Fırsatlar
  const dealsSnapshot = getDailyDealsSnapshot(crystalWallet, trustedNowMs);
  const deals = dealsSnapshot.freeGift.claimed ? 0 : 1;

  // 4. Shop (Hayalet Dükkânı): ONLY completed & unclaimed weekly crystal quests living in Shop
  const claimedWeekly = crystalWallet.weeklyQuests?.claimedQuestIds ?? [];
  const shop = WEEKLY_CRYSTAL_QUESTS.filter(
    (q) =>
      (crystalWallet.weeklyQuests?.[q.metric] ?? 0) >= q.target &&
      !claimedWeekly.includes(q.id)
  ).length;

  return {
    shop,
    quests,
    chests,
    deals,
    guide: 0,
  };
}
