import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ABILITY_IDS } from './abilities';
import {
  createInitialPermanentExtraLifeState,
  createInitialSwampCrystalWallet,
} from './crystalAndShopSystem';
import {
  DRAGON_EVOLUTION_STAGES,
  DRAGON_HELPER_ID,
  DRAGON_MAX_EVOLUTION_LEVEL,
  DRAGON_STARTER_PACK_CONFIG,
  getDragonEvolutionStage,
  getDragonFullEvolutionOffer,
  getDragonNextSingleUpgrade,
  type DragonEvolutionLevel,
} from './economyConfig';
import {
  createInitialState,
  setActiveHelperCompanion,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import {
  createInitialGoldWallet,
  getDragonEvolutionLevel,
  grantVerifiedDragonEvolution,
  grantVerifiedDragonStarterPack,
  isDragonHelperOwned,
  normalizeGoldWallet,
  purchaseCatalogHelperWithGold,
  upgradeOwnedHelper,
} from './goldEconomy';
import {
  createInitialPurchaseLedgerState,
  executeGooglePlayPurchaseFlow,
  GOOGLE_PLAY_DRAGON_PRODUCT_IDS,
  GOOGLE_PLAY_DRAGON_STARTER_PRODUCT_ID,
  mergeDragonStoreProducts,
  reconcileAndRestoreGooglePlayPurchases,
  type BillingServerClient,
  type GooglePlayBillingNativeBridge,
  type NativePlayPurchase,
  type NativeProductDetailsItem,
} from './googlePlayBilling';
import {
  buildHelperCompanionHudInfo,
  createHelperCompanionState,
  getHelperAutoAttackIntervalSec,
  getHelperSpritePath,
} from './helperCompanion';
import { GooglePlayPurchaseVerifier } from '../server/googlePlayVerifier';

const REPO_ROOT = process.cwd();

function makeDeterministicRng(seed = 777): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function makeServerClient(verifier: GooglePlayPurchaseVerifier): BillingServerClient {
  return {
    async getStatus() {
      return verifier.getStatus();
    },
    async verifyPurchase(req) {
      const res = await verifier.verifyPurchase(req);
      return res.body;
    },
  };
}

function createMockNativeBridge(
  launchOutcome: {
    readonly outcome: 'purchased' | 'pending' | 'canceled' | 'error';
    readonly responseCode: number;
    readonly purchase?: NativePlayPurchase;
    readonly message?: string;
  },
  ownedPurchases: readonly NativePlayPurchase[] = []
): GooglePlayBillingNativeBridge & { acknowledgedTokens: string[] } {
  const acknowledgedTokens: string[] = [];
  return {
    acknowledgedTokens,
    async getBillingAvailability() {
      return {
        available: true,
        billingLibraryVersion: '7.0.0',
        packageName: 'com.bataklikhayaleti.swampghost',
      };
    },
    async queryProducts() {
      return { products: [] };
    },
    async launchPurchase() {
      return launchOutcome;
    },
    async queryPurchases() {
      return { purchases: ownedPurchases };
    },
    async consumePurchase() {
      return { consumed: true, responseCode: 0 };
    },
    async acknowledgePurchase(opts) {
      acknowledgedTokens.push(opts.purchaseToken);
      return { acknowledged: true, responseCode: 0 };
    },
  };
}

function ensureActiveGhosts(
  state: ReturnType<typeof createInitialState>,
  minCount: number,
  rng: () => number
) {
  let guard = 0;
  while (
    state.ghosts.filter((g) => !g.isBoss && g.lifecycle !== 'dying').length < minCount &&
    guard < 50
  ) {
    spawnRandomGhost(state, rng);
    guard += 1;
  }
  for (let i = 0; i < 16; i += 1) {
    stepGame(state, 0.04, rng);
  }
  const active = state.ghosts.filter((g) => !g.isBoss && g.lifecycle !== 'dying');
  for (const g of active) {
    g.maxHp = 1;
    g.hp = 1;
  }
  return active;
}

test('Stage 7: all 5 authentic Dragon PNG evolution assets exist and are valid PNGs', () => {
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const levels: readonly DragonEvolutionLevel[] = [1, 2, 3, 4, 5];
  assert.equal(Object.keys(DRAGON_EVOLUTION_STAGES).length, 5);
  for (const lvl of levels) {
    const stage = DRAGON_EVOLUTION_STAGES[lvl];
    const expectedPath = `/assets/helpers/ejderha_level_${lvl}.png`;
    assert.equal(stage.spritePath, expectedPath);
    assert.equal(getHelperSpritePath(DRAGON_HELPER_ID, lvl), expectedPath);
    const fullDiskPath = path.join(REPO_ROOT, 'public', expectedPath);
    assert.ok(fs.existsSync(fullDiskPath), `Missing sprite: ${fullDiskPath}`);
    const bytes = fs.readFileSync(fullDiskPath);
    assert.ok(bytes.length > 5000, `Sprite too small: ${fullDiskPath}`);
    assert.ok(bytes.subarray(0, 8).equals(pngSig), `Not a valid PNG: ${fullDiskPath}`);
  }
});

test('Stage 7: Shop tab special_offers is renamed cleanly to Özel Hayaletler without creating extra tabs', () => {
  const modalSource = fs.readFileSync(
    path.join(REPO_ROOT, 'src/components/GhostShopModal.tsx'),
    'utf8'
  );
  assert.ok(
    modalSource.includes(
      "{ id: 'special_offers', label: 'Özel Hayaletler', shortLabel: 'Özel Hayaletler' }"
    ),
    'Expected special_offers tab to display Özel Hayaletler'
  );
  assert.ok(
    !modalSource.includes("label: 'Özel Ürünler'"),
    'Old label Özel Ürünler must be completely replaced'
  );
});

test('Stage 7: Dragon is strictly real-money only — gold and diamond purchases/upgrades are blocked', () => {
  const richWallet = {
    ...createInitialGoldWallet(),
    balance: 999_999,
    ownedItemIds: [DRAGON_HELPER_ID],
    helperLevels: { [DRAGON_HELPER_ID]: 1 },
  };
  const goldBuyAttempt = purchaseCatalogHelperWithGold(
    createInitialGoldWallet(),
    DRAGON_HELPER_ID,
    {
      playerMaxLevel: 20,
      unlockedDifficulties: ['very_easy', 'easy', 'normal', 'hard', 'master'],
    }
  );
  assert.equal(goldBuyAttempt.ok, false);

  const goldUpgradeAttempt = upgradeOwnedHelper(richWallet, DRAGON_HELPER_ID, { persist: false });
  assert.equal(goldUpgradeAttempt.ok, false);
  assert.equal(getDragonEvolutionLevel(goldUpgradeAttempt.wallet), 1);
  assert.equal(goldUpgradeAttempt.wallet.balance, 999_999);
});

test('Stage 7: Dragon catalog pricing defaults, live Google Play override, and dynamic Tam Gelişim Paketi by level', () => {
  assert.equal(GOOGLE_PLAY_DRAGON_PRODUCT_IDS.length, 8);

  // Unowned -> starter pack 249,99 TL, no upgrades
  const unownedCatalog = mergeDragonStoreProducts([], false, false, 0);
  assert.equal(unownedCatalog.starterPack.displayPrice, '249,99 TL');
  assert.equal(unownedCatalog.starterPack.priceSource, 'configured_default');
  assert.equal(unownedCatalog.starterPack.bonusGoldAmount, 5000);
  assert.equal(unownedCatalog.starterPack.bonusCrystalAmount, 250);
  assert.equal(unownedCatalog.starterPack.bonusEachAbilityQty, 2);
  assert.equal(unownedCatalog.nextSingleUpgrade, null);
  assert.equal(unownedCatalog.fullEvolutionPack, null);

  // Live Google Play localized price override
  const liveProducts: NativeProductDetailsItem[] = [
    {
      productId: GOOGLE_PLAY_DRAGON_STARTER_PRODUCT_ID,
      title: 'Efsanevi Ejderha',
      description: 'Live Play',
      formattedPrice: '$7.99',
      priceCurrencyCode: 'USD',
      priceAmountMicros: 7_990_000,
    },
    {
      productId: 'swamp_dragon_full_evo_from_1',
      title: 'Tam Gelişim',
      description: 'Live Play',
      formattedPrice: '$16.99',
      priceCurrencyCode: 'USD',
      priceAmountMicros: 16_990_000,
    },
  ];
  const liveUnowned = mergeDragonStoreProducts(liveProducts, true, false, 0);
  assert.equal(liveUnowned.starterPack.displayPrice, '$7.99');
  assert.equal(liveUnowned.starterPack.priceSource, 'google_play');
  assert.equal(liveUnowned.starterPack.availableForPurchase, true);

  // Level 1 -> single 1->2 (99,99 TL) + full evo from 1 (529,99 TL, stages [2,3,4,5], 14000 gold + 375 diamonds)
  const lvl1 = mergeDragonStoreProducts([], false, true, 1);
  assert.equal(lvl1.nextSingleUpgrade?.productId, 'swamp_dragon_evo_1_to_2');
  assert.equal(lvl1.nextSingleUpgrade?.displayPrice, '99,99 TL');
  assert.equal(lvl1.nextSingleUpgrade?.bonusGoldAmount, 2000);
  assert.equal(lvl1.nextSingleUpgrade?.bonusCrystalAmount, 50);
  assert.equal(lvl1.fullEvolutionPack?.productId, 'swamp_dragon_full_evo_from_1');
  assert.equal(lvl1.fullEvolutionPack?.displayPrice, '529,99 TL');
  assert.deepEqual(lvl1.fullEvolutionPack?.remainingStages, [2, 3, 4, 5]);
  assert.equal(lvl1.fullEvolutionPack?.totalBonusGold, 14_000);
  assert.equal(lvl1.fullEvolutionPack?.totalBonusDiamonds, 375);

  const lvl1Live = mergeDragonStoreProducts(liveProducts, true, true, 1);
  assert.equal(lvl1Live.fullEvolutionPack?.displayPrice, '$16.99');
  assert.equal(lvl1Live.fullEvolutionPack?.priceSource, 'google_play');

  // Level 2 -> single 2->3 (139,99 TL) + full evo from 2 (449,99 TL, stages [3,4,5], 12000 gold + 325 diamonds)
  const lvl2 = mergeDragonStoreProducts([], false, true, 2);
  assert.equal(lvl2.nextSingleUpgrade?.productId, 'swamp_dragon_evo_2_to_3');
  assert.equal(lvl2.nextSingleUpgrade?.displayPrice, '139,99 TL');
  assert.equal(lvl2.nextSingleUpgrade?.bonusGoldAmount, 3000);
  assert.equal(lvl2.nextSingleUpgrade?.bonusCrystalAmount, 75);
  assert.equal(lvl2.fullEvolutionPack?.productId, 'swamp_dragon_full_evo_from_2');
  assert.equal(lvl2.fullEvolutionPack?.displayPrice, '449,99 TL');
  assert.deepEqual(lvl2.fullEvolutionPack?.remainingStages, [3, 4, 5]);
  assert.equal(lvl2.fullEvolutionPack?.totalBonusGold, 12_000);
  assert.equal(lvl2.fullEvolutionPack?.totalBonusDiamonds, 325);

  // Level 3 -> single 3->4 (179,99 TL) + full evo from 3 (339,99 TL, stages [4,5], 9000 gold + 250 diamonds)
  const lvl3 = mergeDragonStoreProducts([], false, true, 3);
  assert.equal(lvl3.nextSingleUpgrade?.productId, 'swamp_dragon_evo_3_to_4');
  assert.equal(lvl3.nextSingleUpgrade?.displayPrice, '179,99 TL');
  assert.equal(lvl3.nextSingleUpgrade?.bonusGoldAmount, 4000);
  assert.equal(lvl3.nextSingleUpgrade?.bonusCrystalAmount, 100);
  assert.equal(lvl3.fullEvolutionPack?.productId, 'swamp_dragon_full_evo_from_3');
  assert.equal(lvl3.fullEvolutionPack?.displayPrice, '339,99 TL');
  assert.deepEqual(lvl3.fullEvolutionPack?.remainingStages, [4, 5]);
  assert.equal(lvl3.fullEvolutionPack?.totalBonusGold, 9_000);
  assert.equal(lvl3.fullEvolutionPack?.totalBonusDiamonds, 250);

  // Level 4 -> ONLY single 4->5 (239,99 TL); Tam Gelişim Paketi strictly hidden!
  const lvl4 = mergeDragonStoreProducts([], false, true, 4);
  assert.equal(lvl4.nextSingleUpgrade?.productId, 'swamp_dragon_evo_4_to_5');
  assert.equal(lvl4.nextSingleUpgrade?.displayPrice, '239,99 TL');
  assert.equal(lvl4.nextSingleUpgrade?.bonusGoldAmount, 5000);
  assert.equal(lvl4.nextSingleUpgrade?.bonusCrystalAmount, 150);
  assert.equal(lvl4.fullEvolutionPack, null);
  assert.equal(getDragonFullEvolutionOffer(4), null);

  // Level 5 -> BOTH single upgrade and Tam Gelişim Paketi strictly hidden!
  const lvl5 = mergeDragonStoreProducts([], false, true, 5);
  assert.equal(lvl5.isMaxLevel, true);
  assert.equal(lvl5.nextSingleUpgrade, null);
  assert.equal(lvl5.fullEvolutionPack, null);
  assert.equal(getDragonNextSingleUpgrade(5), null);
  assert.equal(getDragonFullEvolutionOffer(5), null);
});

test('Stage 7: End-to-end real server verifier — starter pack, single upgrade, dynamic full bundle, security rejections & zero-duplicate restore', async () => {
  let wallet = createInitialGoldWallet();
  let crystalWallet = createInitialSwampCrystalWallet(1_700_000_000_000);
  const extraLife = createInitialPermanentExtraLifeState();
  let ledger = createInitialPurchaseLedgerState();

  const verifier = new GooglePlayPurchaseVerifier({
    persistToDisk: false,
    customLookup: async ({ purchaseToken }) => {
      if (purchaseToken.startsWith('gp_pending_')) {
        return { ok: true, source: 'google_play_test_verifier', purchase: { purchaseState: 2 } };
      }
      if (purchaseToken.startsWith('gp_canceled_')) {
        return { ok: true, source: 'google_play_test_verifier', purchase: { purchaseState: 1 } };
      }
      return {
        ok: true,
        source: 'google_play_test_verifier',
        purchase: { purchaseState: 0, orderId: `GPA.${purchaseToken.slice(-8)}` },
      };
    },
  });
  const serverClient = makeServerClient(verifier);

  const startGold = wallet.balance;
  const startCrystals = crystalWallet.balance;
  const startAbilities = { ...wallet.abilityCharges };

  // 1. Web runtime strictly blocked — zero rewards!
  const webAttempt = await executeGooglePlayPurchaseFlow({
    productId: GOOGLE_PLAY_DRAGON_STARTER_PRODUCT_ID,
    storeProduct: mergeDragonStoreProducts([], false, false, 0).starterPack,
    isAndroidRuntime: false,
    bridge: null,
    serverClient,
    wallet,
    crystalWallet,
    permanentExtraLife: extraLife,
    ledger,
    isAdminTest: false,
    playerUid: 'player_dragon_1',
  });
  assert.equal(webAttempt.ok, false);
  assert.equal(webAttempt.status, 'blocked_non_android');
  assert.equal(isDragonHelperOwned(webAttempt.wallet), false);
  assert.equal(webAttempt.wallet.balance, startGold);

  // 2. Unconfigured server strictly refuses with 0 rewards
  const unconfiguredVerifier = new GooglePlayPurchaseVerifier({ persistToDisk: false });
  const unconfOutcome = await executeGooglePlayPurchaseFlow({
    productId: GOOGLE_PLAY_DRAGON_STARTER_PRODUCT_ID,
    storeProduct: {
      ...mergeDragonStoreProducts([], true, false, 0).starterPack,
      availableForPurchase: true,
    },
    isAndroidRuntime: true,
    bridge: createMockNativeBridge({
      outcome: 'purchased',
      responseCode: 0,
      purchase: {
        productId: GOOGLE_PLAY_DRAGON_STARTER_PRODUCT_ID,
        purchaseToken: 'gp_valid_unconf_token_123456',
        orderId: 'GPA.UNCONF.1',
        purchaseState: 'PURCHASED',
        acknowledged: false,
      },
    }),
    serverClient: makeServerClient(unconfiguredVerifier),
    wallet,
    crystalWallet,
    permanentExtraLife: extraLife,
    ledger,
    isAdminTest: false,
    playerUid: 'player_dragon_1',
  });
  assert.equal(unconfOutcome.ok, false);
  assert.equal(unconfOutcome.status, 'server_unconfigured');
  assert.equal(isDragonHelperOwned(unconfOutcome.wallet), false);
  assert.equal(unconfOutcome.goldAdded, 0);
  assert.equal(unconfOutcome.crystalsAdded ?? 0, 0);

  // 3. Pending & refunded/canceled purchases grant ZERO rewards
  for (const badToken of ['gp_pending_token_12345678', 'gp_canceled_token_12345678']) {
    const badRes = await executeGooglePlayPurchaseFlow({
      productId: GOOGLE_PLAY_DRAGON_STARTER_PRODUCT_ID,
      storeProduct: {
        ...mergeDragonStoreProducts([], true, false, 0).starterPack,
        availableForPurchase: true,
      },
      isAndroidRuntime: true,
      bridge: createMockNativeBridge({
        outcome: 'purchased',
        responseCode: 0,
        purchase: {
          productId: GOOGLE_PLAY_DRAGON_STARTER_PRODUCT_ID,
          purchaseToken: badToken,
          orderId: 'GPA.BAD.1',
          purchaseState: 'PURCHASED',
          acknowledged: false,
        },
      }),
      serverClient,
      wallet,
      crystalWallet,
      permanentExtraLife: extraLife,
      ledger,
      isAdminTest: false,
      playerUid: 'player_dragon_1',
    });
    assert.equal(badRes.ok, false);
    assert.equal(isDragonHelperOwned(badRes.wallet), false);
    assert.equal(badRes.goldAdded, 0);
    assert.equal(badRes.crystalsAdded ?? 0, 0);
  }

  // 4. Attempting to upgrade before owning Dragon is strictly blocked!
  const upgradeBeforeOwned = await executeGooglePlayPurchaseFlow({
    productId: 'swamp_dragon_evo_1_to_2',
    storeProduct: {
      ...mergeDragonStoreProducts([], true, true, 1).nextSingleUpgrade!,
      availableForPurchase: true,
    },
    isAndroidRuntime: true,
    bridge: createMockNativeBridge({ outcome: 'canceled', responseCode: 1 }),
    serverClient,
    wallet,
    crystalWallet,
    permanentExtraLife: extraLife,
    ledger,
    isAdminTest: false,
    playerUid: 'player_dragon_1',
  });
  assert.equal(upgradeBeforeOwned.ok, false);
  assert.equal(isDragonHelperOwned(upgradeBeforeOwned.wallet), false);

  // 5. Verified Android starter pack grants Dragon Lv1 + 5000 gold + 250 crystals + 5x2 abilities
  const starterToken = 'gp_dragon_starter_valid_1001';
  const starterBridge = createMockNativeBridge({
    outcome: 'purchased',
    responseCode: 0,
    purchase: {
      productId: GOOGLE_PLAY_DRAGON_STARTER_PRODUCT_ID,
      purchaseToken: starterToken,
      orderId: 'GPA.DRG.1001',
      purchaseState: 'PURCHASED',
      acknowledged: false,
    },
  });
  const starterOutcome = await executeGooglePlayPurchaseFlow({
    productId: GOOGLE_PLAY_DRAGON_STARTER_PRODUCT_ID,
    storeProduct: {
      ...mergeDragonStoreProducts([], true, false, 0).starterPack,
      availableForPurchase: true,
    },
    isAndroidRuntime: true,
    bridge: starterBridge,
    serverClient,
    wallet,
    crystalWallet,
    permanentExtraLife: extraLife,
    ledger,
    isAdminTest: false,
    playerUid: 'player_dragon_1',
  });
  assert.equal(starterOutcome.ok, true);
  assert.equal(starterOutcome.status, 'credited');
  assert.equal(starterOutcome.goldAdded, DRAGON_STARTER_PACK_CONFIG.bonusGold);
  assert.equal(starterOutcome.crystalsAdded, DRAGON_STARTER_PACK_CONFIG.bonusDiamonds);
  assert.equal(starterOutcome.dragonNewLevel, 1);
  assert.deepEqual(starterBridge.acknowledgedTokens, [starterToken]);

  wallet = starterOutcome.wallet;
  crystalWallet = starterOutcome.crystalWallet!;
  ledger = starterOutcome.ledger;
  assert.equal(isDragonHelperOwned(wallet), true);
  assert.equal(getDragonEvolutionLevel(wallet), 1);
  assert.equal(wallet.equippedHelperId, DRAGON_HELPER_ID);
  assert.equal(wallet.balance, startGold + 5000);
  assert.equal(crystalWallet.balance, startCrystals + 250);
  for (const ab of ABILITY_IDS) {
    assert.equal(wallet.abilityCharges[ab], (startAbilities[ab] ?? 0) + 2);
  }

  // 6. Attempting to skip stage (2->3 while at Level 1) is strictly blocked!
  const skipStage = await executeGooglePlayPurchaseFlow({
    productId: 'swamp_dragon_evo_2_to_3',
    storeProduct: {
      ...mergeDragonStoreProducts([], true, true, 2).nextSingleUpgrade!,
      availableForPurchase: true,
    },
    isAndroidRuntime: true,
    bridge: createMockNativeBridge({ outcome: 'canceled', responseCode: 1 }),
    serverClient,
    wallet,
    crystalWallet,
    permanentExtraLife: extraLife,
    ledger,
    isAdminTest: false,
    playerUid: 'player_dragon_1',
  });
  assert.equal(skipStage.ok, false);
  assert.equal(getDragonEvolutionLevel(skipStage.wallet), 1);

  // 7. Verified single upgrade 1 -> 2 (+2000 gold + 50 crystals)
  const evo2Token = 'gp_dragon_evo2_valid_1002';
  const evo2Bridge = createMockNativeBridge({
    outcome: 'purchased',
    responseCode: 0,
    purchase: {
      productId: 'swamp_dragon_evo_1_to_2',
      purchaseToken: evo2Token,
      orderId: 'GPA.DRG.1002',
      purchaseState: 'PURCHASED',
      acknowledged: false,
    },
  });
  const evo2Outcome = await executeGooglePlayPurchaseFlow({
    productId: 'swamp_dragon_evo_1_to_2',
    storeProduct: {
      ...mergeDragonStoreProducts([], true, true, 1).nextSingleUpgrade!,
      availableForPurchase: true,
    },
    isAndroidRuntime: true,
    bridge: evo2Bridge,
    serverClient,
    wallet,
    crystalWallet,
    permanentExtraLife: extraLife,
    ledger,
    isAdminTest: false,
    playerUid: 'player_dragon_1',
  });
  assert.equal(evo2Outcome.ok, true);
  assert.equal(evo2Outcome.goldAdded, 2000);
  assert.equal(evo2Outcome.crystalsAdded, 50);
  assert.equal(evo2Outcome.dragonNewLevel, 2);
  assert.deepEqual(evo2Bridge.acknowledgedTokens, [evo2Token]);

  wallet = evo2Outcome.wallet;
  crystalWallet = evo2Outcome.crystalWallet!;
  ledger = evo2Outcome.ledger;
  assert.equal(getDragonEvolutionLevel(wallet), 2);
  assert.equal(wallet.balance, startGold + 5000 + 2000);
  assert.equal(crystalWallet.balance, startCrystals + 250 + 50);

  // 8. Verified Dynamic Tam Gelişim Paketi from Level 2 -> 5 (stages [3,4,5]: +12000 gold + 325 crystals)
  const fullFrom2Token = 'gp_dragon_full2_valid_1003';
  const fullFrom2Bridge = createMockNativeBridge({
    outcome: 'purchased',
    responseCode: 0,
    purchase: {
      productId: 'swamp_dragon_full_evo_from_2',
      purchaseToken: fullFrom2Token,
      orderId: 'GPA.DRG.1003',
      purchaseState: 'PURCHASED',
      acknowledged: false,
    },
  });
  const fullFrom2Outcome = await executeGooglePlayPurchaseFlow({
    productId: 'swamp_dragon_full_evo_from_2',
    storeProduct: {
      ...mergeDragonStoreProducts([], true, true, 2).fullEvolutionPack!,
      availableForPurchase: true,
    },
    isAndroidRuntime: true,
    bridge: fullFrom2Bridge,
    serverClient,
    wallet,
    crystalWallet,
    permanentExtraLife: extraLife,
    ledger,
    isAdminTest: false,
    playerUid: 'player_dragon_1',
  });
  assert.equal(fullFrom2Outcome.ok, true);
  assert.equal(fullFrom2Outcome.goldAdded, 12_000);
  assert.equal(fullFrom2Outcome.crystalsAdded, 325);
  assert.equal(fullFrom2Outcome.dragonNewLevel, 5);
  assert.deepEqual(fullFrom2Bridge.acknowledgedTokens, [fullFrom2Token]);

  wallet = fullFrom2Outcome.wallet;
  crystalWallet = fullFrom2Outcome.crystalWallet!;
  ledger = fullFrom2Outcome.ledger;
  assert.equal(getDragonEvolutionLevel(wallet), 5);
  assert.equal(wallet.balance, startGold + 19_000);
  assert.equal(crystalWallet.balance, startCrystals + 625);

  // 9. Restore purchases on a fresh device/wallet restores Dragon Lv 5 with ZERO duplicate bonuses!
  const freshWallet = createInitialGoldWallet();
  const freshCrystals = createInitialSwampCrystalWallet(1_700_000_000_000);
  const freshLedger = createInitialPurchaseLedgerState();
  const restoreBridge = createMockNativeBridge(
    { outcome: 'canceled', responseCode: 1 },
    [
      {
        productId: GOOGLE_PLAY_DRAGON_STARTER_PRODUCT_ID,
        purchaseToken: starterToken,
        orderId: 'GPA.DRG.1001',
        purchaseState: 'PURCHASED',
        acknowledged: true,
      },
      {
        productId: 'swamp_dragon_full_evo_from_2',
        purchaseToken: fullFrom2Token,
        orderId: 'GPA.DRG.1003',
        purchaseState: 'PURCHASED',
        acknowledged: true,
      },
    ]
  );
  const restoreResult = await reconcileAndRestoreGooglePlayPurchases({
    isAndroidRuntime: true,
    bridge: restoreBridge,
    serverClient,
    wallet: freshWallet,
    crystalWallet: freshCrystals,
    permanentExtraLife: extraLife,
    ledger: freshLedger,
    isAdminTest: false,
    playerUid: 'player_dragon_1',
  });
  assert.equal(restoreResult.ok, true);
  assert.equal(restoreResult.dragonHelperRestored, true);
  assert.equal(restoreResult.dragonRestoredLevel, 5);
  assert.equal(isDragonHelperOwned(restoreResult.wallet), true);
  assert.equal(getDragonEvolutionLevel(restoreResult.wallet), 5);
  assert.equal(restoreResult.totalGoldAdded, 0);
  assert.equal(restoreResult.totalCrystalsAdded ?? 0, 0);
  assert.equal(restoreResult.wallet.balance, freshWallet.balance);
  assert.equal(restoreResult.crystalWallet?.balance ?? 0, freshCrystals.balance);
});

test('Stage 7: Backward-compatible wallet persistence & per-stage idempotency never double-grant overlapping stages', () => {
  // Legacy owner who had helper_dragon without helperLevels entry -> safely defaults to Level 1
  const legacyNormalized = normalizeGoldWallet({
    ownedItemIds: [DRAGON_HELPER_ID],
    helperLevels: {},
  });
  assert.equal(isDragonHelperOwned(legacyNormalized), true);
  assert.equal(getDragonEvolutionLevel(legacyNormalized), 1);

  // Level 4 owner survives serialization & normalization untouched
  const stage4Normalized = normalizeGoldWallet({
    ownedItemIds: [DRAGON_HELPER_ID],
    helperLevels: { [DRAGON_HELPER_ID]: 4 },
    equippedHelperId: DRAGON_HELPER_ID,
  });
  assert.equal(getDragonEvolutionLevel(stage4Normalized), 4);
  assert.equal(stage4Normalized.equippedHelperId, DRAGON_HELPER_ID);

  // Per-stage idempotency in direct grant helpers never double-grants already claimed stages
  const firstGrant = grantVerifiedDragonStarterPack(createInitialGoldWallet(), {
    transactionKey: 'tx_s7_starter_1',
    persist: false,
  });
  assert.equal(firstGrant.bonusGoldAdded, 5000);
  const secondGrant = grantVerifiedDragonStarterPack(firstGrant.wallet, {
    transactionKey: 'tx_s7_starter_2',
    persist: false,
  });
  assert.equal(secondGrant.bonusGoldAdded, 0);
  assert.equal(Object.keys(secondGrant.bonusAbilitiesAdded).length, 0);

  const evo2 = grantVerifiedDragonEvolution(firstGrant.wallet, {
    transactionKey: 'tx_s7_evo2',
    targetLevel: 2,
    stages: [2],
    allowGoldBonuses: true,
    persist: false,
  });
  assert.equal(evo2.bonusGoldAdded, 2000);
  assert.deepEqual(evo2.stagesApplied, [2]);

  const evoFullOverlap = grantVerifiedDragonEvolution(evo2.wallet, {
    transactionKey: 'tx_s7_full_overlap',
    targetLevel: 5,
    stages: [2, 3, 4, 5],
    allowGoldBonuses: true,
    persist: false,
  });
  // Stage 2 was already claimed -> ONLY stages 3, 4, 5 (3000+4000+5000=12000 gold) granted!
  assert.equal(evoFullOverlap.bonusGoldAdded, 12_000);
  assert.deepEqual(evoFullOverlap.stagesApplied, [3, 4, 5]);
  assert.equal(getDragonEvolutionLevel(evoFullOverlap.wallet), DRAGON_MAX_EVOLUTION_LEVEL);
});

test('Stage 7: 5-stage Dragon real gameplay attacks scale cadence & targets, award real score/combo, and stop on helper switch', () => {
  const expectedIntervals = [0.95, 0.85, 0.75, 0.65, 0.55];
  const expectedTargetCounts = [1, 2, 3, 4, 5];

  for (let lvl = 1; lvl <= 5; lvl += 1) {
    assert.equal(getHelperAutoAttackIntervalSec(DRAGON_HELPER_ID, lvl), expectedIntervals[lvl - 1]);
    const st = createHelperCompanionState(DRAGON_HELPER_ID, lvl);
    const hudInfo = buildHelperCompanionHudInfo(st, 'normal');
    const stageSpec = getDragonEvolutionStage(lvl);
    assert.ok(hudInfo !== null);
    assert.equal(hudInfo.spritePath, stageSpec.spritePath);
    assert.equal(hudInfo.name, stageSpec.name);
    assert.equal(hudInfo.level, lvl);

    // Real engine attack test for each stage 1..5
    const rng = makeDeterministicRng(900 + lvl);
    const state = createInitialState(430, 900, 0, 'normal');
    startGame(state, rng, 1, 'normal', false);
    ensureActiveGhosts(state, 5, rng);
    setActiveHelperCompanion(state, DRAGON_HELPER_ID, lvl, true);

    const caughtBefore = state.caughtCount;
    const scoreBefore = state.score;
    state.helperCompanion.autoAttackTimerSec = state.helperCompanion.autoAttackIntervalSec - 0.02;
    stepGame(state, 0.05, rng);

    const deltaCaught = state.caughtCount - caughtBefore;
    assert.ok(
      deltaCaught >= expectedTargetCounts[lvl - 1],
      `Stage ${lvl} Dragon should catch >= ${expectedTargetCounts[lvl - 1]} ghosts, caught ${deltaCaught}`
    );
    assert.ok(state.score > scoreBefore, `Stage ${lvl} Dragon must award real score`);
    assert.equal(
      state.scoredGhostIds.size,
      state.caughtCount,
      `Stage ${lvl} anti-double-reward invariant must hold`
    );

    if (lvl === 5) {
      // Switching active helper immediately stops Dragon and resets attack timer to 0
      setActiveHelperCompanion(state, 'helper_spark', 1, true);
      assert.equal(state.helperCompanion.helperId, 'helper_spark');
      assert.equal(state.helperCompanion.autoAttackTimerSec, 0);
      const switchedHud = buildHelperCompanionHudInfo(state.helperCompanion, 'normal');
      assert.equal(switchedHud?.spritePath, '/assets/helpers/kivilcim_level_1.png');
    }
  }
});
