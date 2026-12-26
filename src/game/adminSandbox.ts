/**
 * Pure, Isolated Admin Full-Privilege Sandbox Module (ZERO DOM / localStorage / Billing Side Effects).
 *
 * Strictly gated behind server-verified `canAccessAdmin === true`:
 * - Clones current player state into an ephemeral in-memory bundle (`AdminSandboxBundle`)
 *   so admin tests, free purchases, helper switching, and unlocked content NEVER mutate
 *   normal players' real balances, inventories, progression, or persistent saves.
 * - Grants instant FREE access (0 Gold, 0 Crystals, 0 TL — zero billing calls) to every
 *   defined shop product, helper ghost (all 19 `HELPER_IDS`), effect, magic ability,
 *   standard/premium chest, daily deal, special offer, Phoenix, Dragon (Lv. 1–5),
 *   Permanent +1 Can, Gold pack, and Crystal pack.
 * - Never invents new helpers/bosses or modifies any existing gameplay/economy stats.
 */

import {
  ABILITY_DEFINITIONS,
  ABILITY_IDS,
  ABILITY_MAX_CHARGES,
  type AbilityChargesMap,
  type AbilityId,
} from './abilities';
import { EFFECT_IDS, isEffectId } from './cosmetics';
import {
  type AnyShopChestType,
  type DailyMixedDealOffer,
  MAX_PERMANENT_EXTRA_LIFE_PACKS,
  type PermanentExtraLifeState,
  type SwampCrystalWalletState,
  getDailyDealsSnapshot,
  getSpecialOffersCatalog,
} from './crystalAndShopSystem';
import { DIFFICULTY_ORDER, type DifficultyId, resolveDifficultyId } from './difficulty';
import {
  CATALOG_HELPER_IDS,
  type CatalogHelperId,
  DRAGON_HELPER_ID,
  DRAGON_MAX_EVOLUTION_LEVEL,
  getCatalogHelperDefinition,
} from './economyConfig';
import { type GoldWalletState } from './goldEconomy';
import {
  HELPER_COMPANION_MAX_LEVEL,
  HELPER_DISPLAY_NAMES,
  HELPER_IDS,
  HELPER_MIN_LEVEL,
  type HelperId,
  PHOENIX_BONUS_DIAMONDS_AMOUNT,
  PHOENIX_BONUS_EACH_ABILITY_COUNT,
  PHOENIX_BONUS_GOLD_AMOUNT,
  PHOENIX_HELPER_ID,
  isHelperId,
} from './helperCompanion';
import {
  COLLECTION_CATALOG,
  type ProgressionState,
  type TreasureChestType,
} from './progressionSystem';
import { getShopCatalogItem } from './shopCatalog';

export interface AdminSandboxBundle {
  readonly goldWallet: GoldWalletState;
  readonly crystalWallet: SwampCrystalWalletState;
  readonly permanentExtraLife: PermanentExtraLifeState;
  readonly progression: ProgressionState;
}

export type AdminFreePurchaseRequest =
  | { readonly kind: 'catalog_item'; readonly itemId: string }
  | { readonly kind: 'catalog_helper'; readonly helperId: CatalogHelperId }
  | { readonly kind: 'upgrade_helper'; readonly helperId: HelperId }
  | { readonly kind: 'magic_item_pack'; readonly abilityId: AbilityId; readonly quantity?: number }
  | { readonly kind: 'shop_chest'; readonly chestType: AnyShopChestType; readonly quantity?: number }
  | { readonly kind: 'daily_free_gift'; readonly nowMs: number }
  | { readonly kind: 'daily_discount'; readonly nowMs: number }
  | { readonly kind: 'daily_crystal_deal'; readonly nowMs: number }
  | {
      readonly kind: 'daily_mixed_deal';
      readonly offerId: DailyMixedDealOffer['id'];
      readonly quantity?: number;
      readonly nowMs: number;
    }
  | { readonly kind: 'special_offer'; readonly offerId: string; readonly nowMs: number }
  | { readonly kind: 'google_play_gold_pack'; readonly goldAmount: number; readonly packName: string }
  | {
      readonly kind: 'google_play_crystal_pack';
      readonly crystalAmount: number;
      readonly packName: string;
    }
  | { readonly kind: 'permanent_extra_life' }
  | { readonly kind: 'phoenix_pack' }
  | { readonly kind: 'dragon_starter' }
  | { readonly kind: 'dragon_single_upgrade'; readonly toLevel: number }
  | { readonly kind: 'dragon_full_evolution' };

export interface AdminFreePurchaseResult {
  readonly ok: boolean;
  readonly message: string;
  readonly error?: string;
  readonly bundle: AdminSandboxBundle;
  readonly addedCrystals?: number;
}

function clampHelperLevel(level: number): number {
  if (!Number.isFinite(level)) return HELPER_MIN_LEVEL;
  return Math.max(HELPER_MIN_LEVEL, Math.min(HELPER_COMPANION_MAX_LEVEL, Math.floor(level)));
}

function uniqueStrings(list: readonly string[]): string[] {
  return Array.from(new Set(list));
}

function cloneAbilityCharges(
  charges?: Partial<AbilityChargesMap> | null
): Record<AbilityId, number> {
  return {
    ability_magic_lantern: Math.max(0, Math.min(ABILITY_MAX_CHARGES, charges?.ability_magic_lantern ?? 0)),
    ability_hourglass: Math.max(0, Math.min(ABILITY_MAX_CHARGES, charges?.ability_hourglass ?? 0)),
    ability_magic_net: Math.max(0, Math.min(ABILITY_MAX_CHARGES, charges?.ability_magic_net ?? 0)),
    ability_swamp_shield: Math.max(0, Math.min(ABILITY_MAX_CHARGES, charges?.ability_swamp_shield ?? 0)),
    ability_gold_magnet: Math.max(0, Math.min(ABILITY_MAX_CHARGES, charges?.ability_gold_magnet ?? 0)),
  };
}

function addAbilityCharges(
  charges: AbilityChargesMap,
  abilityId: AbilityId,
  delta: number
): AbilityChargesMap {
  const next = cloneAbilityCharges(charges);
  next[abilityId] = Math.max(0, Math.min(ABILITY_MAX_CHARGES, (next[abilityId] ?? 0) + delta));
  return next;
}

function addAllAbilityCharges(charges: AbilityChargesMap, delta: number): AbilityChargesMap {
  const next = cloneAbilityCharges(charges);
  for (const id of ABILITY_IDS) {
    next[id] = Math.max(0, Math.min(ABILITY_MAX_CHARGES, (next[id] ?? 0) + delta));
  }
  return next;
}

function syncSandboxDifficultyInventories(wallet: GoldWalletState): GoldWalletState {
  const helperOwned = wallet.ownedItemIds.filter((id) => isHelperId(id));
  const helperLevels: Record<string, number> = { ...wallet.helperLevels };
  const unlockedCatalog = uniqueStrings(wallet.unlockedCatalogHelperIds ?? []);
  const sharedAbilities = cloneAbilityCharges(
    wallet.sharedPurchasedAbilityCharges ?? wallet.abilityCharges
  );

  const prevInventories = wallet.difficultyInventories;
  const nextInventories = {} as Record<
    DifficultyId,
    NonNullable<GoldWalletState['difficultyInventories']>[DifficultyId]
  >;
  for (const diff of DIFFICULTY_ORDER) {
    const existing = prevInventories?.[diff];
    nextInventories[diff] = {
      abilityCharges: existing
        ? cloneAbilityCharges(existing.abilityCharges)
        : cloneAbilityCharges(wallet.abilityCharges),
      ownedHelperIds: uniqueStrings([...(existing?.ownedHelperIds ?? []), ...helperOwned]),
      helperLevels: { ...(existing?.helperLevels ?? {}), ...helperLevels },
      equippedHelperId: wallet.equippedHelperId,
      helperEnabled: wallet.helperEnabled ?? true,
      unlockedCatalogHelperIds: uniqueStrings([
        ...(existing?.unlockedCatalogHelperIds ?? []),
        ...unlockedCatalog,
      ]),
    };
  }

  return {
    ...wallet,
    sharedPurchasedAbilityCharges: sharedAbilities,
    difficultyInventories: nextInventories,
  };
}

/**
 * Deep-clones the player's current real state into an isolated in-memory Admin Sandbox bundle.
 * Mutating the returned bundle NEVER touches the player's persisted objects or storage.
 */
export function createAdminSandboxBundle(base: AdminSandboxBundle): AdminSandboxBundle {
  const goldWallet: GoldWalletState = {
    ...base.goldWallet,
    ownedItemIds: [...base.goldWallet.ownedItemIds],
    abilityCharges: cloneAbilityCharges(base.goldWallet.abilityCharges),
    sharedPurchasedAbilityCharges: base.goldWallet.sharedPurchasedAbilityCharges
      ? cloneAbilityCharges(base.goldWallet.sharedPurchasedAbilityCharges)
      : cloneAbilityCharges(base.goldWallet.abilityCharges),
    helperLevels: { ...base.goldWallet.helperLevels },
    equippedAccessories: { ...base.goldWallet.equippedAccessories },
    history: [...base.goldWallet.history],
    claimedRewardKeys: [...base.goldWallet.claimedRewardKeys],
    rewardedLevelStars: { ...base.goldWallet.rewardedLevelStars },
    unlockedCatalogHelperIds: [...(base.goldWallet.unlockedCatalogHelperIds ?? [])],
    dailyLogin: { ...base.goldWallet.dailyLogin },
  };

  const crystalWallet: SwampCrystalWalletState = {
    ...base.crystalWallet,
    claimedRewardKeys: [...base.crystalWallet.claimedRewardKeys],
    history: [...base.crystalWallet.history],
    premiumChests: { ...base.crystalWallet.premiumChests },
    ownedSpecialProductIds: [...base.crystalWallet.ownedSpecialProductIds],
    weeklyQuests: {
      ...base.crystalWallet.weeklyQuests,
      claimedQuestIds: [...base.crystalWallet.weeklyQuests.claimedQuestIds],
    },
    dailyDeals: {
      ...base.crystalWallet.dailyDeals,
      mixedPurchasedByOfferKey: {
        ...(base.crystalWallet.dailyDeals.mixedPurchasedByOfferKey ?? {}),
      },
    },
  };

  const permanentExtraLife: PermanentExtraLifeState = {
    ...base.permanentExtraLife,
    verifiedTransactionKeys: [...base.permanentExtraLife.verifiedTransactionKeys],
    ownedTierProductIds: [...base.permanentExtraLife.ownedTierProductIds],
  };

  const clonedCollection: Record<string, ProgressionState['collection'][string]> = {};
  for (const [id, rec] of Object.entries(base.progression.collection)) {
    clonedCollection[id] = { ...rec };
  }

  const clonedMilestones: Record<
    DifficultyId,
    ProgressionState['milestonesByDifficulty'][DifficultyId]
  > = {
    very_easy: { ...base.progression.milestonesByDifficulty.very_easy, claimedLevels: [...base.progression.milestonesByDifficulty.very_easy.claimedLevels] },
    easy: { ...base.progression.milestonesByDifficulty.easy, claimedLevels: [...base.progression.milestonesByDifficulty.easy.claimedLevels] },
    normal: { ...base.progression.milestonesByDifficulty.normal, claimedLevels: [...base.progression.milestonesByDifficulty.normal.claimedLevels] },
    hard: { ...base.progression.milestonesByDifficulty.hard, claimedLevels: [...base.progression.milestonesByDifficulty.hard.claimedLevels] },
    master: { ...base.progression.milestonesByDifficulty.master, claimedLevels: [...base.progression.milestonesByDifficulty.master.claimedLevels] },
  };

  const progression: ProgressionState = {
    ...base.progression,
    collection: clonedCollection,
    highestReachedLevelByDifficulty: { ...base.progression.highestReachedLevelByDifficulty },
    dailyQuestIds: [...base.progression.dailyQuestIds],
    dailyProgress: { ...base.progression.dailyProgress },
    dailyClaimedIds: [...base.progression.dailyClaimedIds],
    stats: { ...base.progression.stats },
    claimedAchievementIds: [...base.progression.claimedAchievementIds],
    chests: { ...base.progression.chests },
    milestonesByDifficulty: clonedMilestones,
    awardedThreeStarChestKeys: [...base.progression.awardedThreeStarChestKeys],
    awardedBossSpecialChestKeys: [...base.progression.awardedBossSpecialChestKeys],
    processedCompletionIds: [...base.progression.processedCompletionIds],
  };

  return {
    goldWallet: syncSandboxDifficultyInventories(goldWallet),
    crystalWallet,
    permanentExtraLife,
    progression,
  };
}

/**
 * Switches the active difficulty view inside the sandbox without losing sandbox unlocks.
 */
export function switchAdminSandboxDifficulty(
  bundle: AdminSandboxBundle,
  difficulty: DifficultyId
): AdminSandboxBundle {
  const safeDiff = resolveDifficultyId(difficulty);
  if (bundle.goldWallet.activeDifficulty === safeDiff) return bundle;
  return {
    ...bundle,
    goldWallet: {
      ...bundle.goldWallet,
      activeDifficulty: safeDiff,
    },
  };
}

/**
 * Unlocks ALL defined game content in sandbox memory:
 * - All 19 defined Helper Ghosts (Phoenix + 12 Catalog incl. Dragon + 6 Legacy Shop)
 * - All 5 Catch & Motion Effects
 * - All 5 Magic Abilities stocked to 9/9
 * - +5 of every Standard & Premium Chest
 * - All Collection Book Ghosts (unlocking every Profile Avatar too)
 * - Max Permanent +1 Can capacity
 */
export function unlockAllAdminSandboxContent(
  bundle: AdminSandboxBundle,
  canAccessAdmin: boolean,
  helperLevel = 1
): AdminSandboxBundle {
  if (!canAccessAdmin) return bundle;
  const targetLevel = clampHelperLevel(helperLevel);
  const nextHelperLevels: Record<string, number> = { ...bundle.goldWallet.helperLevels };
  for (const helperId of HELPER_IDS) {
    const existing = nextHelperLevels[helperId] ?? 0;
    nextHelperLevels[helperId] = Math.max(existing, targetLevel);
  }

  const maxAbilities: AbilityChargesMap = {
    ability_magic_lantern: ABILITY_MAX_CHARGES,
    ability_hourglass: ABILITY_MAX_CHARGES,
    ability_magic_net: ABILITY_MAX_CHARGES,
    ability_swamp_shield: ABILITY_MAX_CHARGES,
    ability_gold_magnet: ABILITY_MAX_CHARGES,
  };

  const nextOwned = uniqueStrings([
    ...bundle.goldWallet.ownedItemIds,
    ...HELPER_IDS,
    ...EFFECT_IDS,
  ]);
  const nextUnlockedCatalog = uniqueStrings([
    ...(bundle.goldWallet.unlockedCatalogHelperIds ?? []),
    ...CATALOG_HELPER_IDS,
  ]);

  const nextGoldWallet = syncSandboxDifficultyInventories({
    ...bundle.goldWallet,
    ownedItemIds: nextOwned,
    unlockedCatalogHelperIds: nextUnlockedCatalog,
    helperLevels: nextHelperLevels,
    equippedHelperId: bundle.goldWallet.equippedHelperId ?? PHOENIX_HELPER_ID,
    helperEnabled: true,
    abilityCharges: maxAbilities,
    sharedPurchasedAbilityCharges: maxAbilities,
  });

  const nextCrystalWallet: SwampCrystalWalletState = {
    ...bundle.crystalWallet,
    premiumChests: {
      rare_item: Math.max(5, (bundle.crystalWallet.premiumChests.rare_item ?? 0) + 5),
      weekly_special: Math.max(5, (bundle.crystalWallet.premiumChests.weekly_special ?? 0) + 5),
    },
  };

  const nextExtraLife: PermanentExtraLifeState = {
    ...bundle.permanentExtraLife,
    purchasedPackCount: MAX_PERMANENT_EXTRA_LIFE_PACKS,
    updatedAtMs: Date.now(),
  };

  const nextCollection = { ...bundle.progression.collection };
  const nowMs = Date.now();
  for (const entry of COLLECTION_CATALOG) {
    const prev = nextCollection[entry.id];
    nextCollection[entry.id] = {
      encountered: true,
      encounteredCount: Math.max(1, prev?.encounteredCount ?? 0),
      caughtCount: Math.max(1, prev?.caughtCount ?? 0),
      firstEncounteredAt: prev?.firstEncounteredAt ?? nowMs,
      firstCaughtAt: prev?.firstCaughtAt ?? nowMs,
    };
  }

  const nextProgression: ProgressionState = {
    ...bundle.progression,
    collection: nextCollection,
    highestReachedLevelByDifficulty: {
      very_easy: 50,
      easy: 50,
      normal: 50,
      hard: 50,
      master: 50,
    },
    chests: {
      normal: Math.max(5, (bundle.progression.chests.normal ?? 0) + 5),
      gold: Math.max(5, (bundle.progression.chests.gold ?? 0) + 5),
      special: Math.max(5, (bundle.progression.chests.special ?? 0) + 5),
    },
  };

  return {
    goldWallet: nextGoldWallet,
    crystalWallet: nextCrystalWallet,
    permanentExtraLife: nextExtraLife,
    progression: nextProgression,
  };
}

/**
 * Individually unlocks (if needed), sets level (1–5), and activates ANY of the 19 defined helpers
 * inside sandbox memory with zero restrictions.
 */
export function adminSandboxSelectHelper(
  bundle: AdminSandboxBundle,
  helperId: HelperId,
  canAccessAdmin: boolean,
  level?: number
): AdminSandboxBundle {
  if (!canAccessAdmin || !isHelperId(helperId)) return bundle;
  const currentLevel = bundle.goldWallet.helperLevels[helperId] ?? HELPER_MIN_LEVEL;
  const nextLevel =
    level !== undefined ? clampHelperLevel(level) : clampHelperLevel(currentLevel);

  const nextOwned = uniqueStrings([...bundle.goldWallet.ownedItemIds, helperId]);
  const nextUnlockedCatalog = (CATALOG_HELPER_IDS as readonly string[]).includes(helperId)
    ? uniqueStrings([...(bundle.goldWallet.unlockedCatalogHelperIds ?? []), helperId])
    : [...(bundle.goldWallet.unlockedCatalogHelperIds ?? [])];

  const nextGoldWallet = syncSandboxDifficultyInventories({
    ...bundle.goldWallet,
    ownedItemIds: nextOwned,
    unlockedCatalogHelperIds: nextUnlockedCatalog,
    helperLevels: {
      ...bundle.goldWallet.helperLevels,
      [helperId]: nextLevel,
    },
    equippedHelperId: helperId,
    helperEnabled: true,
  });

  return {
    ...bundle,
    goldWallet: nextGoldWallet,
  };
}

/**
 * Toggles helper active ON/OFF state inside sandbox memory.
 */
export function adminSandboxSetHelperEnabled(
  bundle: AdminSandboxBundle,
  enabled: boolean,
  canAccessAdmin: boolean
): AdminSandboxBundle {
  if (!canAccessAdmin) return bundle;
  return {
    ...bundle,
    goldWallet: syncSandboxDifficultyInventories({
      ...bundle.goldWallet,
      helperEnabled: enabled,
    }),
  };
}

/**
 * Sets evolution/upgrade level (1–5) for any defined helper inside sandbox memory.
 */
export function adminSandboxSetHelperLevel(
  bundle: AdminSandboxBundle,
  helperId: HelperId,
  level: number,
  canAccessAdmin: boolean
): AdminSandboxBundle {
  if (!canAccessAdmin || !isHelperId(helperId)) return bundle;
  const clamped = clampHelperLevel(level);
  const nextOwned = uniqueStrings([...bundle.goldWallet.ownedItemIds, helperId]);
  const nextUnlockedCatalog = (CATALOG_HELPER_IDS as readonly string[]).includes(helperId)
    ? uniqueStrings([...(bundle.goldWallet.unlockedCatalogHelperIds ?? []), helperId])
    : [...(bundle.goldWallet.unlockedCatalogHelperIds ?? [])];

  return {
    ...bundle,
    goldWallet: syncSandboxDifficultyInventories({
      ...bundle.goldWallet,
      ownedItemIds: nextOwned,
      unlockedCatalogHelperIds: nextUnlockedCatalog,
      helperLevels: {
        ...bundle.goldWallet.helperLevels,
        [helperId]: clamped,
      },
    }),
  };
}

/**
 * Grants ANY game product (Gold, Crystal, or Real-Money IAP) completely FREE inside the
 * verified admin's isolated in-memory sandbox without charging any currency or invoking billing.
 */
export function adminSandboxGrantFreePurchase(
  bundle: AdminSandboxBundle,
  req: AdminFreePurchaseRequest,
  canAccessAdmin: boolean
): AdminFreePurchaseResult {
  if (!canAccessAdmin) {
    return {
      ok: false,
      message: 'Ücretsiz satın alma yetkisi yalnızca doğrulanmış yönetici hesabında geçerlidir.',
      error: 'Ücretsiz satın alma yetkisi yalnızca doğrulanmış yönetici hesabında geçerlidir.',
      bundle,
    };
  }

  switch (req.kind) {
    case 'catalog_item': {
      const item = getShopCatalogItem(req.itemId);
      const label = item?.name ?? req.itemId;
      if (item?.category === 'ability' && item.abilityId) {
        const nextCharges = addAbilityCharges(bundle.goldWallet.abilityCharges, item.abilityId, 1);
        const nextWallet = syncSandboxDifficultyInventories({
          ...bundle.goldWallet,
          abilityCharges: nextCharges,
          sharedPurchasedAbilityCharges: nextCharges,
        });
        return {
          ok: true,
          message: `[Admin Test · Ücretsiz] ${label} envantere eklendi!`,
          bundle: { ...bundle, goldWallet: nextWallet },
        };
      }
      if (isHelperId(req.itemId)) {
        const nextBundle = adminSandboxSelectHelper(
          bundle,
          req.itemId,
          canAccessAdmin,
          bundle.goldWallet.helperLevels[req.itemId] ?? 1
        );
        return {
          ok: true,
          message: `[Admin Test · Ücretsiz] ${label} ücretsiz açıldı ve aktif edildi!`,
          bundle: nextBundle,
        };
      }
      const nextOwned = uniqueStrings([...bundle.goldWallet.ownedItemIds, req.itemId]);
      const nextWallet = syncSandboxDifficultyInventories({
        ...bundle.goldWallet,
        ownedItemIds: nextOwned,
        equippedEffectId: isEffectId(req.itemId) ? req.itemId : bundle.goldWallet.equippedEffectId,
      });
      return {
        ok: true,
        message: `[Admin Test · Ücretsiz] ${label} ücretsiz açıldı!`,
        bundle: { ...bundle, goldWallet: nextWallet },
      };
    }

    case 'catalog_helper': {
      const def = getCatalogHelperDefinition(req.helperId);
      if (!def) {
        return { ok: false, message: 'Yardımcı hayalet bulunamadı.', bundle };
      }
      const nextBundle = adminSandboxSelectHelper(
        bundle,
        def.id,
        canAccessAdmin,
        bundle.goldWallet.helperLevels[def.id] ?? 1
      );
      return {
        ok: true,
        message: `[Admin Test · Ücretsiz] ${def.name} ücretsiz açıldı ve aktif edildi!`,
        bundle: nextBundle,
      };
    }

    case 'upgrade_helper': {
      const curLevel = bundle.goldWallet.helperLevels[req.helperId] ?? 1;
      if (curLevel >= HELPER_COMPANION_MAX_LEVEL) {
        return {
          ok: false,
          message: `${HELPER_DISPLAY_NAMES[req.helperId]} zaten maksimum Sv. 5 seviyesinde.`,
          bundle,
        };
      }
      const nextLevel = clampHelperLevel(curLevel + 1);
      const nextBundle = adminSandboxSetHelperLevel(
        bundle,
        req.helperId,
        nextLevel,
        canAccessAdmin
      );
      return {
        ok: true,
        message: `[Admin Test · Ücretsiz] ${HELPER_DISPLAY_NAMES[req.helperId]} Sv. ${nextLevel} yapıldı!`,
        bundle: nextBundle,
      };
    }

    case 'magic_item_pack': {
      const qty = Math.max(1, Math.floor(req.quantity ?? 1));
      const def = ABILITY_DEFINITIONS[req.abilityId];
      const nextCharges = addAbilityCharges(bundle.goldWallet.abilityCharges, req.abilityId, qty);
      const nextWallet = syncSandboxDifficultyInventories({
        ...bundle.goldWallet,
        abilityCharges: nextCharges,
        sharedPurchasedAbilityCharges: nextCharges,
      });
      return {
        ok: true,
        message: `[Admin Test · Ücretsiz] +${qty} ${def.name} eklendi!`,
        bundle: { ...bundle, goldWallet: nextWallet },
      };
    }

    case 'shop_chest': {
      const qty = Math.max(1, Math.floor(req.quantity ?? 1));
      if (req.chestType === 'normal' || req.chestType === 'gold' || req.chestType === 'special') {
        const chestKey: TreasureChestType = req.chestType;
        const nextProgression: ProgressionState = {
          ...bundle.progression,
          chests: {
            ...bundle.progression.chests,
            [chestKey]: (bundle.progression.chests[chestKey] ?? 0) + qty,
          },
        };
        return {
          ok: true,
          message: `[Admin Test · Ücretsiz] +${qty} sandık eklendi! Hemen açabilirsin.`,
          bundle: { ...bundle, progression: nextProgression },
        };
      }
      const nextCrystalWallet: SwampCrystalWalletState = {
        ...bundle.crystalWallet,
        premiumChests: {
          ...bundle.crystalWallet.premiumChests,
          [req.chestType]: (bundle.crystalWallet.premiumChests[req.chestType] ?? 0) + qty,
        },
      };
      return {
        ok: true,
        message: `[Admin Test · Ücretsiz] +${qty} özel sandık eklendi! Hemen açabilirsin.`,
        bundle: { ...bundle, crystalWallet: nextCrystalWallet },
      };
    }

    case 'daily_free_gift': {
      const snap = getDailyDealsSnapshot(bundle.crystalWallet, req.nowMs);
      let nextGold = bundle.goldWallet;
      if (snap.freeGift.rewardKind === 'gold') {
        nextGold = {
          ...nextGold,
          balance: nextGold.balance + snap.freeGift.goldAmount,
        };
      } else if (snap.freeGift.abilityId) {
        const nextCharges = addAbilityCharges(nextGold.abilityCharges, snap.freeGift.abilityId, 1);
        nextGold = syncSandboxDifficultyInventories({
          ...nextGold,
          abilityCharges: nextCharges,
          sharedPurchasedAbilityCharges: nextCharges,
        });
      }
      return {
        ok: true,
        message: `[Admin Test · Ücretsiz] ${snap.freeGift.title} alındı!`,
        bundle: { ...bundle, goldWallet: nextGold },
      };
    }

    case 'daily_discount': {
      const snap = getDailyDealsSnapshot(bundle.crystalWallet, req.nowMs);
      const nextCharges = addAbilityCharges(
        bundle.goldWallet.abilityCharges,
        snap.discount.abilityId,
        snap.discount.packSize
      );
      const nextGold = syncSandboxDifficultyInventories({
        ...bundle.goldWallet,
        abilityCharges: nextCharges,
        sharedPurchasedAbilityCharges: nextCharges,
      });
      return {
        ok: true,
        message: `[Admin Test · Ücretsiz] ${snap.discount.title} ücretsiz eklendi!`,
        bundle: { ...bundle, goldWallet: nextGold },
      };
    }

    case 'daily_crystal_deal': {
      const snap = getDailyDealsSnapshot(bundle.crystalWallet, req.nowMs);
      const nextCrystal: SwampCrystalWalletState = {
        ...bundle.crystalWallet,
        premiumChests: {
          ...bundle.crystalWallet.premiumChests,
          rare_item: (bundle.crystalWallet.premiumChests.rare_item ?? 0) + 1,
        },
      };
      return {
        ok: true,
        message: `[Admin Test · Ücretsiz] ${snap.crystalDeal.title} ücretsiz eklendi!`,
        bundle: { ...bundle, crystalWallet: nextCrystal },
      };
    }

    case 'daily_mixed_deal': {
      const snap = getDailyDealsSnapshot(bundle.crystalWallet, req.nowMs);
      const offer = snap.mixedOffers.find((o) => o.id === req.offerId);
      if (!offer) {
        return { ok: false, message: 'Günlük fırsat bulunamadı.', bundle };
      }
      const qty = Math.max(1, Math.floor(req.quantity ?? 1));
      if (offer.rewardKind === 'ability' && offer.abilityId) {
        const nextCharges = addAbilityCharges(bundle.goldWallet.abilityCharges, offer.abilityId, qty);
        const nextGold = syncSandboxDifficultyInventories({
          ...bundle.goldWallet,
          abilityCharges: nextCharges,
          sharedPurchasedAbilityCharges: nextCharges,
        });
        return {
          ok: true,
          message: `[Admin Test · Ücretsiz] ${offer.title} ücretsiz eklendi!`,
          bundle: { ...bundle, goldWallet: nextGold },
        };
      }
      const nextCrystal: SwampCrystalWalletState = {
        ...bundle.crystalWallet,
        premiumChests: {
          ...bundle.crystalWallet.premiumChests,
          rare_item: (bundle.crystalWallet.premiumChests.rare_item ?? 0) + qty,
        },
      };
      return {
        ok: true,
        message: `[Admin Test · Ücretsiz] ${offer.title} ücretsiz eklendi!`,
        bundle: { ...bundle, crystalWallet: nextCrystal },
      };
    }

    case 'special_offer': {
      const offer = getSpecialOffersCatalog(req.nowMs).find((o) => o.id === req.offerId);
      if (!offer) {
        return { ok: false, message: 'Özel teklif bulunamadı.', bundle };
      }
      let nextGold = bundle.goldWallet;
      let nextCrystal = bundle.crystalWallet;
      if (offer.reward.kind === 'all_abilities_pack') {
        const nextCharges = addAllAbilityCharges(nextGold.abilityCharges, offer.reward.countEach);
        nextGold = syncSandboxDifficultyInventories({
          ...nextGold,
          abilityCharges: nextCharges,
          sharedPurchasedAbilityCharges: nextCharges,
        });
      } else if (offer.reward.kind === 'rare_abilities_pack') {
        let nextCharges = cloneAbilityCharges(nextGold.abilityCharges);
        for (const abId of [
          'ability_magic_lantern',
          'ability_hourglass',
          'ability_gold_magnet',
        ] as const) {
          nextCharges = cloneAbilityCharges(addAbilityCharges(nextCharges, abId, offer.reward.countEach));
        }
        nextGold = syncSandboxDifficultyInventories({
          ...nextGold,
          abilityCharges: nextCharges,
          sharedPurchasedAbilityCharges: nextCharges,
        });
      } else if (offer.reward.kind === 'weekly_special_chest') {
        nextCrystal = {
          ...nextCrystal,
          premiumChests: {
            ...nextCrystal.premiumChests,
            weekly_special:
              (nextCrystal.premiumChests.weekly_special ?? 0) + offer.reward.count,
          },
        };
      } else if (offer.reward.kind === 'collector_seal') {
        nextGold = {
          ...nextGold,
          balance: nextGold.balance + offer.reward.bonusGold,
        };
        nextCrystal = {
          ...nextCrystal,
          ownedSpecialProductIds: uniqueStrings([
            ...nextCrystal.ownedSpecialProductIds,
            offer.id,
          ]),
        };
      }
      return {
        ok: true,
        message: `[Admin Test · Ücretsiz] ${offer.name} ücretsiz tanımlandı!`,
        bundle: { ...bundle, goldWallet: nextGold, crystalWallet: nextCrystal },
      };
    }

    case 'google_play_gold_pack': {
      const amount = Math.max(0, Math.floor(req.goldAmount));
      const nextGold: GoldWalletState = {
        ...bundle.goldWallet,
        balance: bundle.goldWallet.balance + amount,
      };
      return {
        ok: true,
        message: `[Admin Test · Ücretsiz] ${req.packName} (+${amount} Altın) ücretsiz eklendi!`,
        bundle: { ...bundle, goldWallet: nextGold },
      };
    }

    case 'google_play_crystal_pack': {
      const amount = Math.max(0, Math.floor(req.crystalAmount));
      const nextCrystal: SwampCrystalWalletState = {
        ...bundle.crystalWallet,
        balance: bundle.crystalWallet.balance + amount,
      };
      return {
        ok: true,
        message: `[Admin Test · Ücretsiz] ${req.packName} (+${amount} Kristal) ücretsiz eklendi!`,
        bundle: { ...bundle, crystalWallet: nextCrystal },
        addedCrystals: amount,
      };
    }

    case 'permanent_extra_life': {
      if (bundle.permanentExtraLife.purchasedPackCount >= MAX_PERMANENT_EXTRA_LIFE_PACKS) {
        return {
          ok: false,
          message: 'Maksimum kalıcı can kapasitesine zaten ulaştın.',
          bundle,
        };
      }
      const nextCount = bundle.permanentExtraLife.purchasedPackCount + 1;
      const nextExtraLife: PermanentExtraLifeState = {
        ...bundle.permanentExtraLife,
        purchasedPackCount: nextCount,
        updatedAtMs: Date.now(),
      };
      return {
        ok: true,
        message: `[Admin Test · Ücretsiz] Kalıcı +1 Can eklendi (${nextCount}/${MAX_PERMANENT_EXTRA_LIFE_PACKS})!`,
        bundle: { ...bundle, permanentExtraLife: nextExtraLife },
      };
    }

    case 'phoenix_pack': {
      const withPhoenix = adminSandboxSelectHelper(bundle, PHOENIX_HELPER_ID, canAccessAdmin, 1);
      const nextCharges = addAllAbilityCharges(
        withPhoenix.goldWallet.abilityCharges,
        PHOENIX_BONUS_EACH_ABILITY_COUNT
      );
      const nextGold = syncSandboxDifficultyInventories({
        ...withPhoenix.goldWallet,
        balance: withPhoenix.goldWallet.balance + PHOENIX_BONUS_GOLD_AMOUNT,
        abilityCharges: nextCharges,
        sharedPurchasedAbilityCharges: nextCharges,
      });
      const nextCrystal: SwampCrystalWalletState = {
        ...withPhoenix.crystalWallet,
        balance: withPhoenix.crystalWallet.balance + PHOENIX_BONUS_DIAMONDS_AMOUNT,
      };
      return {
        ok: true,
        message:
          '[Admin Test · Ücretsiz] Efsanevi Anka Hayaleti ve tüm paket bonusları ücretsiz tanımlandı!',
        bundle: { ...withPhoenix, goldWallet: nextGold, crystalWallet: nextCrystal },
        addedCrystals: PHOENIX_BONUS_DIAMONDS_AMOUNT,
      };
    }

    case 'dragon_starter': {
      const nextBundle = adminSandboxSelectHelper(bundle, DRAGON_HELPER_ID, canAccessAdmin, 1);
      return {
        ok: true,
        message: '[Admin Test · Ücretsiz] Efsanevi Ejderha Hayaleti (Sv. 1) ücretsiz açıldı!',
        bundle: nextBundle,
      };
    }

    case 'dragon_single_upgrade': {
      const target = Math.max(1, Math.min(DRAGON_MAX_EVOLUTION_LEVEL, Math.floor(req.toLevel)));
      const nextBundle = adminSandboxSelectHelper(bundle, DRAGON_HELPER_ID, canAccessAdmin, target);
      return {
        ok: true,
        message: `[Admin Test · Ücretsiz] Efsanevi Ejderha Sv. ${target} seviyesine yükseltildi!`,
        bundle: nextBundle,
      };
    }

    case 'dragon_full_evolution': {
      const nextBundle = adminSandboxSelectHelper(
        bundle,
        DRAGON_HELPER_ID,
        canAccessAdmin,
        DRAGON_MAX_EVOLUTION_LEVEL
      );
      return {
        ok: true,
        message: '[Admin Test · Ücretsiz] Efsanevi Ejderha Tam Gelişim (Sv. 5) ücretsiz açıldı!',
        bundle: nextBundle,
      };
    }
  }
}
