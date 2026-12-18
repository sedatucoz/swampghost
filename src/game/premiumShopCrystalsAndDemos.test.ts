import assert from 'node:assert/strict';
import test from 'node:test';
import { ABILITY_DEFINITIONS, ABILITY_IDS, ABILITY_MAX_CHARGES } from './abilities';
import {
  applyVerifiedPermanentExtraLife,
  claimDailyFreeGiftDeal,
  claimWeeklyCrystalQuest,
  computeMaxLifeCapacity,
  createInitialPermanentExtraLifeState,
  createInitialSwampCrystalWallet,
  creditCrystalsToWallet,
  formatLifeCapacityDisplay,
  getBossVictoryCrystalReward,
  getDailyDealsSnapshot,
  getMagicItemPackOptions,
  getSpecialOffersCatalog,
  isSpecialOfferActiveAt,
  loadPermanentExtraLifeState,
  loadSwampCrystalWallet,
  openPremiumShopChest,
  PERMANENT_EXTRA_LIFE_STORAGE_KEY,
  PREMIUM_CHEST_DROP_TABLES,
  purchaseDailyCrystalDeal,
  purchaseDailyDiscountDeal,
  purchaseSpecialOffer,
  recordWeeklyQuestGameplayProgress,
  savePermanentExtraLifeState,
  saveSwampCrystalWallet,
  SHOP_CHEST_OFFERS,
  spendCrystalsFromWallet,
  SWAMP_CRYSTAL_STORAGE_KEY,
  syncCrystalWalletWithTrustedTime,
} from './crystalAndShopSystem';
import type { DifficultyId } from './difficulty';
import {
  activateAbility,
  adminAddExp,
  autoCollectRemainingDropsOnLevelComplete,
  cancelItemIntroDemo,
  commitItemIntroUse,
  createInitialState,
  getActiveBoss,
  getGhostVisualBounds,
  handlePointerTap,
  setPermanentMaxLives,
  spawnBossForLevel,
  startGame,
  startItemIntroSurge,
  stepGame,
  stopItemIntroSurge,
} from './engine';
import { executeSafePlayerProgressReset } from './gameReset';
import { createInitialGoldWallet, purchaseAbilityPack } from './goldEconomy';
import {
  executeGooglePlayPurchaseFlow,
  getGooglePlayProduct,
  GOOGLE_PLAY_CRYSTAL_PACKS,
  GOOGLE_PLAY_EXTRA_LIFE_TIERS,
  createInitialPurchaseLedgerState,
  reconcileAndRestoreGooglePlayPurchases,
  type BillingServerClient,
  type GooglePlayBillingNativeBridge,
} from './googlePlayBilling';
import { CHEST_DEFINITIONS } from './progressionSystem';
import { getSwampDropLifetimeSec, SWAMP_DROP_LIFETIME_BY_DIFFICULTY } from './rewards';
import { GooglePlayPurchaseVerifier } from '../server/googlePlayVerifier';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    dump: () => map,
  };
}

test('Bataklık Kristali separate persistence, balanced free earning & idempotency', () => {
  const storage = createMemoryStorage();
  const baseNow = Date.UTC(2026, 4, 10, 12, 0, 0);
  let wallet = createInitialSwampCrystalWallet(baseNow);

  // Boss first-victory crystal reward is strictly idempotent
  const bossReward = getBossVictoryCrystalReward(10, 'normal', wallet.claimedRewardKeys);
  assert.ok(bossReward && bossReward.amount > 0);
  const earn1 = creditCrystalsToWallet(wallet, {
    amount: bossReward.amount,
    source: 'boss_victory',
    label: bossReward.label,
    idempotencyKey: bossReward.idempotencyKey,
    timestampMs: baseNow,
  });
  assert.equal(earn1.ok, true);
  assert.equal(earn1.wallet.balance, bossReward.amount);
  wallet = earn1.wallet;

  // Re-claiming same boss key is rejected
  const earnDup = creditCrystalsToWallet(wallet, {
    amount: bossReward.amount,
    source: 'boss_victory',
    label: bossReward.label,
    idempotencyKey: bossReward.idempotencyKey,
    timestampMs: baseNow + 1000,
  });
  assert.equal(earnDup.ok, false);
  assert.equal(earnDup.duplicate, true);
  assert.equal(earnDup.wallet.balance, bossReward.amount);

  // Weekly Quest progress & claim without paying real money (25% crystal rebalance: 6 -> 2)
  wallet = recordWeeklyQuestGameplayProgress(wallet, { catches: 65, levelsCompleted: 5, bossesDefeated: 1 });
  const wkRes = claimWeeklyCrystalQuest(wallet, 'wk_catch_60', { timestampMs: baseNow + 2000 });
  assert.equal(wkRes.ok, true);
  assert.equal(wkRes.delta, 2);
  wallet = wkRes.wallet;

  // Duplicate weekly claim fails
  const wkDup = claimWeeklyCrystalQuest(wallet, 'wk_catch_60', { timestampMs: baseNow + 3000 });
  assert.equal(wkDup.ok, false);
  assert.equal(wkDup.duplicate, true);

  // Spend validation rejects insufficient crystals & accepts valid spend
  const tooExpensive = spendCrystalsFromWallet(wallet, {
    amount: wallet.balance + 10,
    label: 'Too Expensive',
  });
  assert.equal(tooExpensive.ok, false);

  const validSpend = spendCrystalsFromWallet(wallet, {
    amount: 2,
    label: 'Valid Crystal Spend',
    itemId: 'test_item',
  });
  assert.equal(validSpend.ok, true);
  assert.equal(validSpend.wallet.balance, wallet.balance - 2);
  wallet = validSpend.wallet;

  // Separate persistence round-trip
  saveSwampCrystalWallet(wallet, storage);
  assert.ok(storage.getItem(SWAMP_CRYSTAL_STORAGE_KEY));
  const reloaded = loadSwampCrystalWallet(storage, baseNow + 5000);
  assert.equal(reloaded.balance, wallet.balance);
  assert.equal(reloaded.totalEarned, wallet.totalEarned);
  assert.equal(reloaded.totalSpent, wallet.totalSpent);
});

test('Permanent +1 Can capacity formula, HUD formatting, non-refill rule & reset preservation', () => {
  const expected: readonly [number, number, 3 | 4 | 5, number, string][] = [
    [0, 3, 3, 0, '3 Kalp'],
    [1, 4, 4, 0, '4 Kalp'],
    [2, 5, 5, 0, '5 Kalp'],
    [3, 6, 5, 1, '5 Kalp + 1 Ek Can'],
    [4, 7, 5, 2, '5 Kalp + 2 Ek Can'],
    [5, 8, 5, 3, '5 Kalp + 3 Ek Can'],
    [6, 9, 5, 4, '5 Kalp + 4 Ek Can'],
  ];

  for (const [packs, maxLives, hearts, extra, label] of expected) {
    assert.equal(computeMaxLifeCapacity(packs), maxLives);
    const fmt = formatLifeCapacityDisplay(packs);
    assert.equal(fmt.maxLives, maxLives);
    assert.equal(fmt.heartSlots, hearts);
    assert.equal(fmt.extraCapacityCounter, extra);
    assert.equal(fmt.summaryLabel, label);
  }

  // Idempotent verified entitlement application
  let lifeState = createInitialPermanentExtraLifeState(1000);
  const tier1 = applyVerifiedPermanentExtraLife(lifeState, {
    transactionKey: 'gp_tx_tier_1',
    productId: 'swamp_perm_extra_life_tier_1',
    timestampMs: 2000,
  });
  assert.equal(tier1.ok, true);
  assert.equal(tier1.duplicate, false);
  assert.equal(tier1.state.purchasedPackCount, 1);
  lifeState = tier1.state;

  const tier1Dup = applyVerifiedPermanentExtraLife(lifeState, {
    transactionKey: 'gp_tx_tier_1',
    productId: 'swamp_perm_extra_life_tier_1',
    timestampMs: 3000,
  });
  assert.equal(tier1Dup.ok, true);
  assert.equal(tier1Dup.duplicate, true);
  assert.equal(tier1Dup.addedPacks, 0);
  assert.equal(tier1Dup.state.purchasedPackCount, 1);

  // Engine setPermanentMaxLives increases capacity WITHOUT auto-refilling current lives
  const gs = createInitialState(400, 760, 0, 'normal');
  startGame(gs, Math.random, 1, 'normal');
  gs.lives = 2; // Player lost 1 heart during play
  setPermanentMaxLives(gs, 6);
  assert.equal(gs.maxLives, 6);
  assert.equal(gs.lives, 2, 'Purchasing permanent +1 life must NOT auto-refill current lives');

  // Safe player progress reset resets crystal wallet but PRESERVES verified Permanent +1 Can
  const storage = createMemoryStorage();
  savePermanentExtraLifeState(lifeState, storage);
  saveSwampCrystalWallet(createInitialSwampCrystalWallet(5000), storage);
  const resetRes = executeSafePlayerProgressReset(storage);
  assert.equal(resetRes.ok, true);
  assert.equal(storage.getItem(SWAMP_CRYSTAL_STORAGE_KEY), null);
  assert.ok(storage.getItem(PERMANENT_EXTRA_LIFE_STORAGE_KEY));
  const preserved = loadPermanentExtraLifeState(storage);
  assert.equal(preserved.purchasedPackCount, 1);
});

test('Magic item single-unit purchases, chest odds integrity, anti-clock-tamper Daily Deals & timed Special Offers', () => {
  // 1. Magic items are single-unit only (no 2x/3x packs or quantity discounts)
  let goldWallet = createInitialGoldWallet(2000);
  for (const abilityId of ABILITY_IDS) {
    const packs = getMagicItemPackOptions(abilityId);
    assert.deepEqual(
      packs.map((p) => p.packSize),
      [1]
    );
    assert.equal(packs[0].savingsPercent, 0);
    assert.equal(packs[0].goldPrice, ABILITY_DEFINITIONS[abilityId].price);
  }
  const lantern1 = getMagicItemPackOptions('ability_magic_lantern')[0];
  const buyPack = purchaseAbilityPack(
    goldWallet,
    'ability_magic_lantern',
    lantern1.packSize,
    lantern1.goldPrice,
    { label: 'Sihirli Fener' }
  );
  assert.equal(buyPack.ok, true);
  assert.equal(buyPack.wallet.abilityCharges.ability_magic_lantern, 1);
  assert.equal(buyPack.wallet.balance, 2000 - lantern1.goldPrice);
  assert.equal(ABILITY_MAX_CHARGES, 25);
  goldWallet = buyPack.wallet;

  // 2. Existing Gold & Special chest drop tables untouched + new premium chest drop tables sum to 100%
  assert.equal(
    CHEST_DEFINITIONS.gold.dropTable.reduce((s, r) => s + r.chancePercent, 0),
    100
  );
  assert.equal(
    CHEST_DEFINITIONS.special.dropTable.reduce((s, r) => s + r.chancePercent, 0),
    100
  );
  assert.equal(
    PREMIUM_CHEST_DROP_TABLES.rare_item.reduce((s, r) => s + r.chancePercent, 0),
    100
  );
  assert.equal(
    PREMIUM_CHEST_DROP_TABLES.weekly_special.reduce((s, r) => s + r.chancePercent, 0),
    100
  );
  assert.equal(SHOP_CHEST_OFFERS.length, 4);

  // Open owned rare_item chest atomically and verify double-open blocked when empty
  const day1Ms = Date.UTC(2026, 4, 15, 10, 0, 0);
  let cWallet = {
    ...createInitialSwampCrystalWallet(day1Ms),
    balance: 120,
    premiumChests: { rare_item: 1, weekly_special: 0 },
  };
  const openRare = openPremiumShopChest(cWallet, goldWallet, 'rare_item', {
    rng: () => 0.1,
    timestampMs: day1Ms,
  });
  assert.equal(openRare.ok, true);
  assert.equal(openRare.nextCrystalWallet.premiumChests.rare_item, 0);
  assert.ok(openRare.awardedAbilities.length > 0);
  cWallet = openRare.nextCrystalWallet;
  goldWallet = openRare.nextGoldWallet;

  const openRareEmpty = openPremiumShopChest(cWallet, goldWallet, 'rare_item', {
    timestampMs: day1Ms,
  });
  assert.equal(openRareEmpty.ok, false);

  // 3. Anti-clock-tampering Daily Deals
  const freeClaim = claimDailyFreeGiftDeal(cWallet, goldWallet, { trustedNowMs: day1Ms });
  assert.equal(freeClaim.ok, true);
  cWallet = freeClaim.nextCrystalWallet;
  goldWallet = freeClaim.nextGoldWallet;

  // Tampering device clock backward by 3 days CANNOT reset or allow re-claiming!
  const tamperedPastMs = day1Ms - 3 * 86_400_000;
  cWallet = syncCrystalWalletWithTrustedTime(cWallet, tamperedPastMs);
  const snapAfterTamper = getDailyDealsSnapshot(cWallet, tamperedPastMs);
  assert.equal(snapAfterTamper.freeGift.claimed, true);
  const tamperReclaim = claimDailyFreeGiftDeal(cWallet, goldWallet, {
    trustedNowMs: tamperedPastMs,
  });
  assert.equal(tamperReclaim.ok, false);

  // Discount deal & Crystal deal work once per trusted day
  const discRes = purchaseDailyDiscountDeal(cWallet, goldWallet, { trustedNowMs: day1Ms });
  assert.equal(discRes.ok, true);
  cWallet = discRes.nextCrystalWallet;
  goldWallet = discRes.nextGoldWallet;
  const discDup = purchaseDailyDiscountDeal(cWallet, goldWallet, { trustedNowMs: day1Ms });
  assert.equal(discDup.ok, false);

  const crDealRes = purchaseDailyCrystalDeal(cWallet, goldWallet, { trustedNowMs: day1Ms });
  assert.equal(crDealRes.ok, true);
  cWallet = crDealRes.nextCrystalWallet;
  goldWallet = crDealRes.nextGoldWallet;

  // Advancing to the next real UTC day unlocks fresh daily deals
  const day2Ms = day1Ms + 86_400_000;
  const snapDay2 = getDailyDealsSnapshot(cWallet, day2Ms);
  assert.equal(snapDay2.freeGift.claimed, false);
  assert.equal(snapDay2.discount.claimed, false);

  // 4. Configurable Timed Special Offers reject expired timestamps
  const offers = getSpecialOffersCatalog(day1Ms);
  const weeklyOffer = offers.find((o) => o.endsAtMs !== null);
  assert.ok(weeklyOffer && weeklyOffer.endsAtMs !== null);
  assert.equal(isSpecialOfferActiveAt(weeklyOffer, day1Ms).active, true);
  const expiredMs = weeklyOffer.endsAtMs + 60_000;
  assert.equal(isSpecialOfferActiveAt(weeklyOffer, expiredMs).active, false);
  const expiredBuy = purchaseSpecialOffer(cWallet, goldWallet, weeklyOffer, {
    trustedNowMs: expiredMs,
  });
  assert.equal(expiredBuy.ok, false);
});

test('Server-side Google Play verification & restore for Crystal Packs and Permanent +1 Can tiers', async () => {
  assert.equal(GOOGLE_PLAY_CRYSTAL_PACKS.length, 4);
  assert.equal(GOOGLE_PLAY_EXTRA_LIFE_TIERS.length, 6);
  assert.equal(getGooglePlayProduct('swamp_crystal_medium_150')?.crystalAmount, 150);
  assert.equal(getGooglePlayProduct('swamp_perm_extra_life_tier_1')?.consumable, false);

  // Unconfigured verifier strictly refuses to grant anything (never fakes)
  const unconfigured = new GooglePlayPurchaseVerifier({
    packageName: 'com.swampghost.game',
    serviceAccountJson: '',
    persistToDisk: false,
  });
  const refused = await unconfigured.verifyPurchase({
    productId: 'swamp_crystal_small_50',
    purchaseToken: 'fake_tok_1234567890',
    packageName: 'com.swampghost.game',
  });
  assert.equal(refused.body.ok, false);
  assert.equal(refused.body.crystalsGranted ?? 0, 0);
  assert.equal(refused.body.permanentExtraLivesGranted ?? 0, 0);

  // Configured verifier with mock Google Play Developer API response
  const configured = new GooglePlayPurchaseVerifier({
    packageName: 'com.swampghost.game',
    persistToDisk: false,
    customLookup: async () => ({
      ok: true,
      source: 'google_play_test_verifier',
      purchase: {
        purchaseState: 0,
        consumptionState: 0,
        acknowledgementState: 0,
        orderId: 'GPA.3311-2222-3333-44444',
        purchaseTimeMillis: String(Date.now()),
      },
    }),
  });

  // 1. Crystal pack verification (consumable) + duplicate token rejection
  const verCrystal = await configured.verifyPurchase({
    productId: 'swamp_crystal_medium_150',
    purchaseToken: 'real_crystal_tok_abcdef123456',
    packageName: 'com.swampghost.game',
  });
  assert.equal(verCrystal.body.ok, true);
  assert.equal(verCrystal.body.crystalsGranted, 150);
  assert.equal(verCrystal.body.shouldConsume, true);
  assert.equal(verCrystal.body.shouldAcknowledge, false);

  const verCrystalDup = await configured.verifyPurchase({
    productId: 'swamp_crystal_medium_150',
    purchaseToken: 'real_crystal_tok_abcdef123456',
    packageName: 'com.swampghost.game',
  });
  assert.equal(verCrystalDup.body.status, 'already_granted');
  assert.equal(verCrystalDup.body.crystalsGranted ?? 0, 0);

  // 2. Permanent +1 Can verification (non-consumable -> shouldConsume: false, shouldAcknowledge: true)
  const verLife = await configured.verifyPurchase({
    productId: 'swamp_perm_extra_life_tier_1',
    purchaseToken: 'real_life_tok_xyz987654321',
    packageName: 'com.swampghost.game',
  });
  assert.equal(verLife.body.ok, true);
  assert.equal(verLife.body.permanentExtraLivesGranted, 1);
  assert.equal(verLife.body.shouldConsume, false);
  assert.equal(verLife.body.shouldAcknowledge, true);

  // Full client flow settles crystals + permanent extra life cleanly and blocks non-Android Web
  const nonAndroidBlocked = await executeGooglePlayPurchaseFlow({
    productId: 'swamp_crystal_small_50',
    isAndroidRuntime: false,
    bridge: null,
    serverClient: {
      getStatus: async () => configured.getStatus(),
      verifyPurchase: async (r) => (await configured.verifyPurchase(r)).body,
    },
    wallet: createInitialGoldWallet(0),
    crystalWallet: createInitialSwampCrystalWallet(),
    permanentExtraLife: createInitialPermanentExtraLifeState(),
    ledger: createInitialPurchaseLedgerState(),
  });
  assert.equal(nonAndroidBlocked.ok, false);
  assert.equal(nonAndroidBlocked.status, 'blocked_non_android');

  // Reconcile/restore on Android restores permanent extra life non-consumable safely
  const acknowledgedTokens: string[] = [];
  const mockBridge: GooglePlayBillingNativeBridge = {
    getBillingAvailability: async () => ({
      available: true,
      billingLibraryVersion: '7.0.0',
      packageName: 'com.swampghost.game',
    }),
    queryProducts: async () => ({ products: [] }),
    launchPurchase: async () => ({ outcome: 'canceled', responseCode: 1 }),
    queryPurchases: async () => ({
      purchases: [
        {
          productId: 'swamp_perm_extra_life_tier_1',
          purchaseToken: 'real_life_tok_xyz987654321',
          purchaseState: 'PURCHASED',
          acknowledged: false,
        },
      ],
    }),
    consumePurchase: async () => ({ consumed: true, responseCode: 0 }),
    acknowledgePurchase: async ({ purchaseToken }) => {
      acknowledgedTokens.push(purchaseToken);
      return { acknowledged: true, responseCode: 0 };
    },
  };
  const mockClient: BillingServerClient = {
    getStatus: async () => configured.getStatus(),
    verifyPurchase: async (req) => (await configured.verifyPurchase(req)).body,
  };

  const restored = await reconcileAndRestoreGooglePlayPurchases({
    isAndroidRuntime: true,
    bridge: mockBridge,
    serverClient: mockClient,
    wallet: createInitialGoldWallet(0),
    crystalWallet: createInitialSwampCrystalWallet(),
    permanentExtraLife: createInitialPermanentExtraLifeState(),
    ledger: createInitialPurchaseLedgerState(),
  });
  assert.equal(restored.ok, true);
  assert.equal(restored.totalExtraLivesAdded, 1);
  assert.equal(restored.permanentExtraLife?.purchasedPackCount, 1);
  assert.ok(acknowledgedTokens.includes('real_life_tok_xyz987654321'));
});

test('Difficulty-scaled floor drop durations (15/12/10/8/5s) & auto-collect on regular and Boss level completion', () => {
  const expectedDurations: readonly [DifficultyId, number][] = [
    ['very_easy', 15],
    ['easy', 12],
    ['normal', 10],
    ['hard', 8],
    ['master', 5],
  ];
  for (const [diff, sec] of expectedDurations) {
    assert.equal(SWAMP_DROP_LIFETIME_BY_DIFFICULTY[diff], sec);
    assert.equal(getSwampDropLifetimeSec(diff), sec);
  }

  // Regular level completion auto-collects remaining active floor gold & life drops idempotently
  const gs = createInitialState(400, 760, 0, 'normal');
  setPermanentMaxLives(gs, 5);
  startGame(gs, Math.random, 2, 'normal', true);
  gs.lives = 3; // maxLives is 5, so active life drop increases lives to 4
  gs.drops = [
    {
      id: 1,
      kind: 'gold',
      x: 100,
      y: 420,
      amount: 3,
      sourceGhostId: 101,
      age: 1,
      maxLife: 10,
      bobPhase: 0,
      collected: false,
      collectAnim: 0,
    },
    {
      id: 2,
      kind: 'gold',
      x: 180,
      y: 460,
      amount: 2,
      sourceGhostId: 102,
      age: 1,
      maxLife: 10,
      bobPhase: 0,
      collected: false,
      collectAnim: 0,
    },
    {
      id: 3,
      kind: 'life',
      x: 260,
      y: 500,
      amount: 1,
      sourceGhostId: 103,
      age: 1,
      maxLife: 10,
      bobPhase: 0,
      collected: false,
      collectAnim: 0,
    },
    {
      id: 4,
      kind: 'gold',
      x: 300,
      y: 520,
      amount: 5,
      sourceGhostId: 104,
      age: 11, // Expired drop must NOT be collected
      maxLife: 10,
      bobPhase: 0,
      collected: false,
      collectAnim: 0,
    },
  ];
  const coinsBefore = gs.runCoins;
  const levelCoinsBefore = gs.levelEarnedCoins;
  adminAddExp(gs, gs.levelRequiredXp + 100);
  assert.equal(gs.runCoins, coinsBefore + 5);
  assert.equal(gs.lastCompletedLevelStats?.coins, levelCoinsBefore + 5);
  assert.equal(gs.lives, 4);
  assert.equal(gs.drops.length, 0);

  // Calling autoCollectRemainingDropsOnLevelComplete again is strictly idempotent (zero duplicate credit)
  const repeatCollect = autoCollectRemainingDropsOnLevelComplete(gs);
  assert.equal(repeatCollect.collectedGoldCoins, 0);
  assert.equal(repeatCollect.restoredLives, 0);

  // Boss level completion also auto-collects active floor gold drops before freezing stats
  const bossGs = createInitialState(400, 760, 0, 'normal');
  setPermanentMaxLives(bossGs, 4);
  startGame(bossGs, Math.random, 10, 'normal');
  bossGs.lives = 3;
  const boss = getActiveBoss(bossGs) ?? spawnBossForLevel(bossGs, Math.random);
  assert.ok(boss, 'Level 10 Boss should spawn');
  boss.lifecycle = 'hovering';
  boss.emergeProgress = 1;
  boss.opacity = 1;
  if (boss.boss) {
    boss.boss.hp = 1;
  }
  const bossSp = bossGs.spawnPoints.find((s) => s.id === boss.spawnId);
  const tapX = boss.boss?.screenX ?? bossSp?.x ?? 200;
  const tapY = (boss.boss?.screenY ?? bossSp?.y ?? 420) - 24;
  bossGs.drops = [
    {
      id: 11,
      kind: 'gold',
      x: 140,
      y: 440,
      amount: 4,
      sourceGhostId: 201,
      age: 0.5,
      maxLife: 10,
      bobPhase: 0,
      collected: false,
      collectAnim: 0,
    },
  ];
  const bossCoinsBefore = bossGs.runCoins;
  const tapRes = handlePointerTap(bossGs, tapX, tapY, () => 0.99);
  assert.equal(tapRes.hit, true);
  assert.equal(tapRes.bossDefeated, true);
  assert.equal(bossGs.runCoins, bossCoinsBefore + 4);
  assert.equal(bossGs.lastCompletedLevelStats?.coins, 4);
  assert.equal(bossGs.drops.length, 0);
});

test('Level 2-6 interactive item demos: fixes ghost auto-disappearance bug & Level 6 9-coin Gold Magnet choreography', () => {
  // 1. Level 2-5: Demo ghosts do NOT disappear when KULLAN (commitItemIntroUse) is clicked!
  for (const level of [2, 3, 4, 5] as const) {
    const gs = createInitialState(390, 844, 0, 'normal');
    startGame(gs, Math.random, level, 'normal');
    startItemIntroSurge(gs, Math.random);
    const demoGhostsBefore = gs.ghosts.filter((g) => g.isIntroDemoGhost);
    assert.ok(demoGhostsBefore.length >= 2, `Level ${level} should stage demo ghosts`);

    // Calling stopItemIntroSurge during active demo does NOT wipe it (defensive guard)
    commitItemIntroUse(gs);
    stopItemIntroSurge(gs);
    assert.equal(gs.activeItemDemo?.phase, 'awaiting_use');

    // Step for 3.5 seconds while waiting for player to tap ability — demo ghosts MUST remain alive!
    for (let i = 0; i < 70; i++) {
      stepGame(gs, 0.05);
    }
    const stillAlive = gs.ghosts.filter((g) => g.isIntroDemoGhost && !g.caught && g.lifecycle !== 'dying');
    assert.ok(
      stillAlive.length >= 2,
      `Level ${level} demo ghosts must NOT disappear before item is used!`
    );

    // Skipping via cancelItemIntroDemo cleanly removes demo flag
    cancelItemIntroDemo(gs);
    assert.equal(gs.activeItemDemo, null);
  }

  // 2. Level 4 Magic Net arms manual targeting and captures the player-tapped demo ghost
  const gs4 = createInitialState(390, 844, 0, 'normal');
  startGame(gs4, Math.random, 4, 'normal');
  startItemIntroSurge(gs4, Math.random);
  commitItemIntroUse(gs4);
  for (let i = 0; i < 16; i++) stepGame(gs4, 0.05);
  const netRes = activateAbility(gs4, 'ability_magic_net');
  assert.equal(netRes.ok, true);
  assert.equal(netRes.targetingArmed, true);
  const demoGhost = gs4.ghosts.find((g) => !g.ambient && !g.caught && !g.isBoss)!;
  assert.ok(demoGhost);
  const sp4 = gs4.spawnPoints.find((s) => s.id === demoGhost.spawnId)!;
  const b4 = getGhostVisualBounds(demoGhost, sp4, gs4.swampMesh);
  const tap4 = handlePointerTap(gs4, b4.cx, b4.hitCy);
  assert.equal(tap4.netAppliedGhostId, demoGhost.id);
  assert.equal(gs4.activeItemDemo?.phase, 'effect_playing');

  // 3. Level 6 Gold Magnet: spawns 9 spread non-overlapping real gold drops, stays until tapped,
  //    then visibly pulls all 9 into treasury and credits exact +9 gold with zero duplicates!
  const gs6 = createInitialState(390, 844, 0, 'normal');
  startGame(gs6, Math.random, 6, 'normal');
  startItemIntroSurge(gs6, Math.random);
  const stagedCoins = gs6.drops.filter((d) => d.kind === 'gold' && d.isIntroDemoDrop);
  assert.equal(stagedCoins.length, 9, 'Level 6 must stage exactly 9 spread gold drops');

  // Verify non-overlapping spread across swamp field
  for (let i = 0; i < stagedCoins.length; i++) {
    for (let j = i + 1; j < stagedCoins.length; j++) {
      const dist = Math.hypot(
        stagedCoins[i].x - stagedCoins[j].x,
        stagedCoins[i].y - stagedCoins[j].y
      );
      assert.ok(dist >= 36, `Level 6 coins ${i} and ${j} must not overlap (dist=${dist})`);
    }
  }

  // Click KULLAN and wait 3 seconds before tapping Magnet -> all 9 coins must STILL be on the floor!
  commitItemIntroUse(gs6);
  const coinsBeforeMagnet = gs6.runCoins;
  for (let i = 0; i < 60; i++) {
    stepGame(gs6, 0.05);
  }
  const waitingCoins = gs6.drops.filter((d) => d.kind === 'gold' && d.isIntroDemoDrop && !d.collected);
  assert.equal(waitingCoins.length, 9, 'All 9 Level 6 demo coins must remain visible until Magnet is tapped');
  assert.equal(gs6.runCoins, coinsBeforeMagnet);

  // Activate Gold Magnet -> pulls all 9 coins into treasury & credits exact +9 gold!
  const magRes = activateAbility(gs6, 'ability_gold_magnet');
  assert.equal(magRes.ok, true);
  assert.equal(gs6.activeItemDemo?.phase, 'effect_playing');

  // Step 2.5s so staggered pull finishes completely
  for (let i = 0; i < 50; i++) {
    stepGame(gs6, 0.05);
  }
  assert.equal(
    gs6.runCoins,
    coinsBeforeMagnet + 9,
    'Gold Magnet must credit exact +9 gold for all 9 pulled coins with zero duplicates'
  );
  assert.equal(
    gs6.drops.filter((d) => d.isIntroDemoDrop).length,
    0,
    'All pulled demo coins should clear after reaching treasury'
  );
  // Sanity check that ABILITY_DEFINITIONS remains intact
  assert.equal(Object.keys(ABILITY_DEFINITIONS).length, 5);
});
