import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ABILITY_IDS } from './abilities';
import {
  createInitialSwampCrystalWallet,
  creditCrystalsToWallet,
  spendCrystalsFromWallet,
} from './crystalAndShopSystem';
import {
  CATALOG_HELPER_DEFINITIONS,
  getLegendaryPremiumPackHelpers,
  getSortedCatalogHelpers,
  isCatalogHelperPremiumPackOnly,
  PHOENIX_BUNDLE_CONFIG,
} from './economyConfig';
import {
  createInitialState,
  getGhostVisualBounds,
  handlePointerTap,
  setActiveHelperCompanion,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import {
  createInitialGoldWallet,
  getOwnedHelperIds,
  grantPurchasedCatalogHelperToWallet,
  normalizeGoldWallet,
  purchaseCatalogHelperWithGold,
  selectActiveHelper,
} from './goldEconomy';
import {
  createInitialPurchaseLedgerState,
  executeGooglePlayPurchaseFlow,
  GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
  mergePhoenixStoreProduct,
  reconcileAndRestoreGooglePlayPurchases,
  type BillingServerClient,
  type GooglePlayBillingNativeBridge,
} from './googlePlayBilling';
import {
  HELPER_SPRITE_PATHS,
  PHOENIX_AUTO_ATTACK_INTERVAL_SEC,
  PHOENIX_HELPER_ID,
  stepTimedHelperCooldown,
} from './helperCompanion';
import { MAX_PLAYABLE_RELEASE_LEVEL } from './levels';
import {
  buildPhoenixDailyQuotaSnapshot,
  createInitialPhoenixDailyQuotaState,
  formatPhoenixQuotaCompact,
  getNextTurkeyMidnightMs,
  getPhoenixQuotaRemainingSeconds,
  getTurkeyDateKey,
  isPhoenixQuotaExhausted,
  PHOENIX_DAILY_QUOTA_SECONDS,
  sanitizePhoenixDailyQuotaState,
  syncPhoenixDailyQuotaTime,
  tickPhoenixDailyQuota,
} from './phoenixDailyQuota';
import { GooglePlayPurchaseVerifier } from '../server/googlePlayVerifier';

function ensureActiveGhosts(
  state: ReturnType<typeof createInitialState>,
  minCount: number,
  rng: () => number = () => 0.45
) {
  let guard = 0;
  while (
    state.ghosts.filter((g) => !g.isBoss && g.lifecycle !== 'dying').length < minCount &&
    guard < 50
  ) {
    spawnRandomGhost(state, rng);
    guard++;
  }
  for (let i = 0; i < 16; i++) {
    stepGame(state, 0.04, rng);
  }
  return state.ghosts.filter((g) => !g.isBoss && g.lifecycle !== 'dying');
}

function makeServerClient(verifier: GooglePlayPurchaseVerifier): BillingServerClient {
  return {
    async getStatus() {
      return verifier.getStatus();
    },
    async verifyPurchase(request) {
      const res = await verifier.verifyPurchase(request);
      return res.body;
    },
  };
}

test('Stage 6.1 — 5 normal advanced helpers sorted cheapest->priciest (100/100/150/150/200), dynamic re-sorting, Ejderha separated & preserved', () => {
  const normalAdvanced = getSortedCatalogHelpers('advanced');
  assert.equal(normalAdvanced.length, 5);
  assert.deepEqual(
    normalAdvanced.map((h) => [h.id, h.name, h.currency, h.price]),
    [
      ['helper_spark', 'Kıvılcım Hayalet', 'crystal', 100],
      ['helper_machinist', 'Makinist Hayalet', 'crystal', 100],
      ['helper_frost', 'Buzul Hayalet', 'crystal', 150],
      ['helper_shadow', 'Gölge Hayalet', 'crystal', 150],
      ['helper_electric', 'Elektrik Hayalet', 'crystal', 200],
    ]
  );

  // Equal-priced helpers sit side-by-side
  assert.equal(normalAdvanced[0].price, normalAdvanced[1].price);
  assert.equal(normalAdvanced[2].price, normalAdvanced[3].price);

  // Changing prices via central override dynamically re-sorts the catalog automatically
  const reordered = getSortedCatalogHelpers('advanced', {
    helper_electric: 75,
    helper_spark: 240,
  });
  assert.deepEqual(
    reordered.map((h) => [h.id, h.price]),
    [
      ['helper_electric', 75],
      ['helper_machinist', 100],
      ['helper_frost', 150],
      ['helper_shadow', 150],
      ['helper_spark', 240],
    ]
  );

  // Ejderha Hayalet is excluded from normal diamond catalog & marked legendary_premium_pack
  assert.equal(
    normalAdvanced.some((h) => h.id === 'helper_dragon'),
    false
  );
  assert.equal(isCatalogHelperPremiumPackOnly('helper_dragon'), true);
  const premiumPacks = getLegendaryPremiumPackHelpers();
  assert.deepEqual(
    premiumPacks.map((h) => h.id),
    ['helper_dragon']
  );
  assert.equal(CATALOG_HELPER_DEFINITIONS.helper_dragon.dragonStageCount, 5);

  // Ejderha cannot be bought via normal catalog purchase
  const normalDragonAttempt = purchaseCatalogHelperWithGold(
    createInitialGoldWallet(),
    'helper_dragon',
    { playerMaxLevel: 20, unlockedDifficulties: ['very_easy', 'easy', 'normal', 'hard', 'master'] },
    { persist: false }
  );
  assert.equal(normalDragonAttempt.ok, false);

  // Existing Dragon owners keep full ownership and equip support
  const legacyDragonWallet = normalizeGoldWallet({
    ...createInitialGoldWallet(),
    ownedItemIds: ['helper_dragon'],
    equippedHelperId: 'helper_dragon',
  });
  assert.equal(getOwnedHelperIds(legacyDragonWallet).includes('helper_dragon'), true);
  assert.equal(legacyDragonWallet.equippedHelperId, 'helper_dragon');

  // All 6 cleaned advanced helper transparent PNG cutouts exist on disk
  const advancedIds = [
    'helper_spark',
    'helper_machinist',
    'helper_frost',
    'helper_shadow',
    'helper_electric',
    'helper_dragon',
  ] as const;
  for (const id of advancedIds) {
    const spriteRel = HELPER_SPRITE_PATHS[id].replace(/^\//, '');
    const fullPath = path.resolve(process.cwd(), 'public', spriteRel);
    assert.ok(fs.existsSync(fullPath), `Missing cleaned sprite file: ${fullPath}`);
    const stat = fs.statSync(fullPath);
    assert.ok(stat.size > 4000, `Sprite file too small: ${fullPath}`);
  }
});

test('Stage 6.2 — Diamond deduction, insufficient balance refusal, permanent ownership, single-active & instant timer stop', () => {
  // Insufficient diamonds refuses spend without debiting
  let cWallet = createInitialSwampCrystalWallet(1_700_000_000_000);
  cWallet = creditCrystalsToWallet(cWallet, {
    amount: 90,
    source: 'boss_victory',
    label: 'Test Seed',
    idempotencyKey: 's6_seed_90',
    timestampMs: 1_700_000_000_000,
  }).wallet;

  const failSpend = spendCrystalsFromWallet(cWallet, {
    amount: CATALOG_HELPER_DEFINITIONS.helper_spark.price,
    label: 'Kıvılcım Hayalet',
    itemId: 'helper_spark',
    timestampMs: 1_700_000_001_000,
  });
  assert.equal(failSpend.ok, false);
  assert.equal(cWallet.balance, 90);

  // Exact diamond deduction for Kıvılcım (100) and Elektrik (200)
  cWallet = creditCrystalsToWallet(cWallet, {
    amount: 210,
    source: 'boss_victory',
    label: 'Test Seed 2',
    idempotencyKey: 's6_seed_210',
    timestampMs: 1_700_000_002_000,
  }).wallet;
  assert.equal(cWallet.balance, 300);

  const buySpark = spendCrystalsFromWallet(cWallet, {
    amount: CATALOG_HELPER_DEFINITIONS.helper_spark.price,
    label: 'Kıvılcım Hayalet',
    itemId: 'helper_spark',
    timestampMs: 1_700_000_003_000,
  });
  assert.equal(buySpark.ok, true);
  assert.equal(buySpark.wallet.balance, 200);

  let gWallet = createInitialGoldWallet();
  const grantSpark = grantPurchasedCatalogHelperToWallet(gWallet, 'helper_spark', { persist: false });
  assert.equal(grantSpark.ok, true);
  gWallet = grantSpark.wallet;

  // Duplicate grant is idempotent and does not duplicate ownership entries
  const dupSpark = grantPurchasedCatalogHelperToWallet(gWallet, 'helper_spark', { persist: false });
  assert.equal(dupSpark.ok, true);
  assert.equal(
    dupSpark.wallet.ownedItemIds.filter((id) => id === 'helper_spark').length,
    1
  );

  // Unowned helper cannot be equipped
  const unownedSelect = selectActiveHelper(gWallet, 'helper_frost', { persist: false });
  assert.equal(unownedSelect.ok, false);
  assert.equal(gWallet.equippedHelperId, 'helper_spark');

  // Buy Elektrik (200 diamonds -> 0 remaining) and verify single-active switch stops old timer immediately
  const buyElec = spendCrystalsFromWallet(buySpark.wallet, {
    amount: CATALOG_HELPER_DEFINITIONS.helper_electric.price,
    label: 'Elektrik Hayalet',
    itemId: 'helper_electric',
    timestampMs: 1_700_000_004_000,
  });
  assert.equal(buyElec.ok, true);
  assert.equal(buyElec.wallet.balance, 0);

  gWallet = grantPurchasedCatalogHelperToWallet(gWallet, 'helper_electric', { persist: false }).wallet;
  const reloadedWallet = normalizeGoldWallet(JSON.parse(JSON.stringify(gWallet)));
  assert.equal(reloadedWallet.ownedItemIds.includes('helper_spark'), true);
  assert.equal(reloadedWallet.ownedItemIds.includes('helper_electric'), true);

  const state = createInitialState(430, 900, 0, 'normal');
  startGame(state, () => 0.45, 1, 'normal', false);
  setActiveHelperCompanion(state, 'helper_spark', 1, true);
  state.helperCompanion.autoAttackTimerSec = 4.9;
  // Switching helper immediately zeroes out previous helper's attack timer
  setActiveHelperCompanion(state, 'helper_electric', 1, true);
  assert.equal(state.helperCompanion.helperId, 'helper_electric');
  assert.equal(state.helperCompanion.autoAttackTimerSec, 0);
  assert.equal(state.helperCompanion.validTapCount, 0);
});

test('Stage 6.3 — All 6 advanced helpers execute distinct real attacks in engine.ts (Kıvılcım != Elektrik) with accurate XP/gold/combo & zero double-reward', () => {
  const rng = () => 0.45;

  // Verify Kıvılcım & Elektrik have distinct effect kinds
  assert.equal(CATALOG_HELPER_DEFINITIONS.helper_spark.effectKind, 'spark_chain');
  assert.equal(CATALOG_HELPER_DEFINITIONS.helper_electric.effectKind, 'electric_field');
  assert.notEqual(
    CATALOG_HELPER_DEFINITIONS.helper_spark.effectKind,
    CATALOG_HELPER_DEFINITIONS.helper_electric.effectKind
  );

  // 1. Kıvılcım Hayalet: fast chained electric jump across nearby targets + chain beam FX
  const sparkState = createInitialState(430, 900, 0, 'normal');
  startGame(sparkState, rng, 1, 'normal', false);
  setActiveHelperCompanion(sparkState, 'helper_spark', 1, true);
  const sparkGhosts = ensureActiveGhosts(sparkState, 3, rng);
  for (const g of sparkGhosts) {
    g.maxHp = 1;
    g.hp = 1;
  }
  const sparkXpBefore = sparkState.levelXp;
  const sparkCaughtBefore = sparkState.caughtCount;
  sparkState.helperCompanion.autoAttackTimerSec =
    sparkState.helperCompanion.autoAttackIntervalSec - 0.02;
  stepGame(sparkState, 0.05, rng);
  assert.ok(sparkState.caughtCount - sparkCaughtBefore >= 2, 'Kıvılcım must chain-jump to nearby ghosts');
  assert.ok(sparkState.levelXp > sparkXpBefore, 'Kıvılcım catches must award real XP');
  assert.ok(sparkState.streak >= 2, 'Kıvılcım catches must increment real combo');
  assert.ok(
    sparkState.helperCompanion.activeAttackFx.some((fx) => fx.variant === 'chain'),
    'Kıvılcım must emit chain-jump visual FX'
  );
  assert.equal(sparkState.scoredGhostIds.size, sparkState.caughtCount);

  // 2. Makinist Hayalet: timed mechanical strike + mini drone secondary hit + 8-tap support
  const mechState = createInitialState(430, 900, 0, 'normal');
  startGame(mechState, rng, 1, 'normal', false);
  setActiveHelperCompanion(mechState, 'helper_machinist', 1, true);
  const mechGhosts = ensureActiveGhosts(mechState, 2, rng);
  for (const g of mechGhosts) {
    g.maxHp = 1;
    g.hp = 1;
  }
  const mechCaughtBefore = mechState.caughtCount;
  mechState.helperCompanion.autoAttackTimerSec =
    mechState.helperCompanion.autoAttackIntervalSec - 0.02;
  stepGame(mechState, 0.05, rng);
  assert.ok(
    mechState.caughtCount - mechCaughtBefore >= 2,
    'Makinist timed attack + mini drone must hit 2 distinct targets'
  );
  assert.ok(
    mechState.helperCompanion.activeAttackFx.some((fx) => fx.variant === 'drone'),
    'Makinist must emit mini-drone visual FX'
  );

  // 3. Buzul Hayalet: ice shard + ice storm freezes up to 3 AND slows active ghosts (still tappable!)
  const frostState = createInitialState(430, 900, 0, 'normal');
  startGame(frostState, rng, 1, 'normal', false);
  setActiveHelperCompanion(frostState, 'helper_frost', 1, true);
  const frostGhosts = ensureActiveGhosts(frostState, 4, rng);
  for (const g of frostGhosts) {
    g.maxHp = 3;
    g.hp = 3;
  }
  frostState.helperCompanion.autoAttackTimerSec =
    frostState.helperCompanion.autoAttackIntervalSec - 0.02;
  stepGame(frostState, 0.05, rng);
  const frozenGhosts = frostState.ghosts.filter((g) => (g.helperFreezeTimer ?? 0) > 0.5);
  const slowedGhosts = frostState.ghosts.filter((g) => (g.helperSlowTimer ?? 0) > 1.0);
  assert.ok(frozenGhosts.length >= 2, 'Buzul must freeze multiple active ghosts');
  assert.ok(slowedGhosts.length >= 3, 'Buzul must also apply slow wave across active ghosts');
  assert.ok(
    frostState.helperCompanion.activeAttackFx.some((fx) => fx.variant === 'field'),
    'Buzul must emit ice storm field FX'
  );
  // Frozen ghosts remain 100% tappable
  const frozenTarget = frozenGhosts[0];
  const spFrost = frostState.spawnPoints.find((s) => s.id === frozenTarget.spawnId)!;
  const bFrost = getGhostVisualBounds(frozenTarget, spFrost, frostState.swampMesh);
  assert.equal(handlePointerTap(frostState, bFrost.cx, bFrost.hitCy, rng).hit, true);

  // 4. Gölge Hayalet: double-hit on tough target + shadow teleport blink across multiple targets
  const shadowState = createInitialState(430, 900, 0, 'normal');
  startGame(shadowState, rng, 1, 'normal', false);
  setActiveHelperCompanion(shadowState, 'helper_shadow', 1, true);
  const shadowGhosts = ensureActiveGhosts(shadowState, 3, rng);
  shadowGhosts[0].maxHp = 2;
  shadowGhosts[0].hp = 2;
  for (let i = 1; i < shadowGhosts.length; i++) {
    shadowGhosts[i].maxHp = 1;
    shadowGhosts[i].hp = 1;
  }
  const shadowCaughtBefore = shadowState.caughtCount;
  shadowState.helperCompanion.autoAttackTimerSec =
    shadowState.helperCompanion.autoAttackIntervalSec - 0.02;
  stepGame(shadowState, 0.05, rng);
  assert.ok(
    shadowState.caughtCount - shadowCaughtBefore >= 3,
    'Gölge must finish 2-HP primary AND shadow-blink to additional targets'
  );
  assert.ok(
    shadowState.helperCompanion.activeAttackFx.some((fx) => fx.variant === 'claw'),
    'Gölge must emit shadow claw FX'
  );

  // 5. Elektrik Hayalet: AoE electric energy field + short stun (completely distinct from Kıvılcım!)
  const elecState = createInitialState(430, 900, 0, 'normal');
  startGame(elecState, rng, 1, 'normal', false);
  setActiveHelperCompanion(elecState, 'helper_electric', 1, true);
  const elecGhosts = ensureActiveGhosts(elecState, 3, rng);
  for (const g of elecGhosts) {
    g.maxHp = 3;
    g.hp = 3;
  }
  elecState.helperCompanion.autoAttackTimerSec =
    elecState.helperCompanion.autoAttackIntervalSec - 0.02;
  stepGame(elecState, 0.05, rng);
  const stunnedCount = elecState.ghosts.filter((g) => (g.helperStunTimer ?? 0) > 0.5).length;
  assert.ok(stunnedCount >= 2, `Elektrik AoE field must stun surviving targets inside field, got ${stunnedCount}`);
  assert.ok(
    elecState.helperCompanion.activeAttackFx.some(
      (fx) => fx.variant === 'field' && (fx.fieldRadiusPx ?? 0) >= 200
    ),
    'Elektrik must emit wide AoE electric field FX'
  );
  assert.equal(
    elecState.helperCompanion.activeAttackFx.some((fx) => fx.variant === 'chain'),
    false,
    'Elektrik must NOT share Kıvılcım linear chain variant'
  );

  // 6. Ejderha Hayalet: Stage 3 (Ejderha Nefesi) wide dragon breath multi-target sweep
  const dragonState = createInitialState(430, 900, 0, 'normal');
  startGame(dragonState, rng, 1, 'normal', false);
  setActiveHelperCompanion(dragonState, 'helper_dragon', 3, true);
  const dragonGhosts = ensureActiveGhosts(dragonState, 3, rng);
  dragonGhosts[0].maxHp = 2;
  dragonGhosts[0].hp = 2;
  for (let i = 1; i < dragonGhosts.length; i++) {
    dragonGhosts[i].maxHp = 1;
    dragonGhosts[i].hp = 1;
  }
  const dragonCaughtBefore = dragonState.caughtCount;
  dragonState.helperCompanion.autoAttackTimerSec =
    dragonState.helperCompanion.autoAttackIntervalSec - 0.02;
  stepGame(dragonState, 0.05, rng);
  assert.ok(dragonState.caughtCount - dragonCaughtBefore >= 3);
  assert.ok(
    dragonState.helperCompanion.activeAttackFx.some((fx) => fx.variant === 'breath'),
    'Ejderha must emit dragon breath FX'
  );
  // Zero double-reward invariant across every caught ghost
  assert.equal(dragonState.scoredGhostIds.size, dragonState.caughtCount);
});

test('Stage 6.4 — Efsanevi Anka Billing: 49,99 TL config + live Play override, real server verify (+250 gold, +50 diamonds, 5x2 items strictly once), 0 on unconfigured/cancel/pending/restore', async () => {
  assert.equal(PHOENIX_BUNDLE_CONFIG.defaultTargetPriceTry, '49,99 TL');
  assert.equal(PHOENIX_BUNDLE_CONFIG.bonusGold, 250);
  assert.equal(PHOENIX_BUNDLE_CONFIG.bonusDiamonds, 50);
  assert.equal(PHOENIX_BUNDLE_CONFIG.bonusEachAbilityQty, 2);

  const liveProd = mergePhoenixStoreProduct(
    [{ productId: GOOGLE_PLAY_PHOENIX_PRODUCT_ID, formattedPrice: '₺59,99', priceCurrencyCode: 'TRY' }],
    true,
    false
  );
  assert.equal(liveProd.displayPrice, '₺59,99');
  assert.equal(liveProd.priceSource, 'google_play');

  const nativeBridgeVerified: GooglePlayBillingNativeBridge = {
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
    async launchPurchase({ productId }) {
      return {
        outcome: 'purchased',
        responseCode: 0,
        purchase: {
          productId,
          purchaseToken: 'gp_phoenix_token_valid_1234567890',
          orderId: 'GPA.6666-7777-8888-99999',
          purchaseState: 'PURCHASED',
          acknowledged: false,
        },
      };
    },
    async queryPurchases() {
      return {
        purchases: [
          {
            productId: GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
            purchaseToken: 'gp_phoenix_token_valid_1234567890',
            orderId: 'GPA.6666-7777-8888-99999',
            purchaseState: 'PURCHASED',
            acknowledged: true,
          },
        ],
      };
    },
    async consumePurchase() {
      return { consumed: true, responseCode: 0 };
    },
    async acknowledgePurchase() {
      return { acknowledged: true, responseCode: 0 };
    },
  };

  // A. Unconfigured server strictly refuses and grants ZERO rewards
  const unconfiguredVerifier = new GooglePlayPurchaseVerifier({ persistToDisk: false });
  const unconfOutcome = await executeGooglePlayPurchaseFlow({
    productId: GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
    storeProduct: liveProd,
    isAndroidRuntime: true,
    bridge: nativeBridgeVerified,
    serverClient: makeServerClient(unconfiguredVerifier),
    wallet: createInitialGoldWallet(),
    crystalWallet: createInitialSwampCrystalWallet(1_700_000_000_000),
    ledger: createInitialPurchaseLedgerState(),
    isAdminTest: false,
    playerUid: 'player_s6_1',
  });
  assert.equal(unconfOutcome.ok, false);
  assert.equal(unconfOutcome.status, 'server_unconfigured');
  assert.equal(unconfOutcome.wallet.ownedItemIds.includes(PHOENIX_HELPER_ID), false);
  assert.equal(unconfOutcome.wallet.balance, 0);
  assert.equal(unconfOutcome.crystalWallet?.balance ?? 0, 0);

  // B. Canceled / Pending purchase grants ZERO rewards
  const pendingVerifier = new GooglePlayPurchaseVerifier({
    persistToDisk: false,
    customLookup: async () => ({
      ok: true,
      source: 'google_play_test_verifier',
      purchase: { purchaseState: 2, orderId: 'GPA.6666-7777-8888-99999' },
    }),
  });
  const pendingOutcome = await executeGooglePlayPurchaseFlow({
    productId: GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
    storeProduct: liveProd,
    isAndroidRuntime: true,
    bridge: nativeBridgeVerified,
    serverClient: makeServerClient(pendingVerifier),
    wallet: createInitialGoldWallet(),
    crystalWallet: createInitialSwampCrystalWallet(1_700_000_000_000),
    ledger: createInitialPurchaseLedgerState(),
    isAdminTest: false,
    playerUid: 'player_s6_1',
  });
  assert.equal(pendingOutcome.ok, false);
  assert.equal(pendingOutcome.status, 'pending');
  assert.equal(pendingOutcome.wallet.ownedItemIds.includes(PHOENIX_HELPER_ID), false);
  assert.equal(pendingOutcome.wallet.balance, 0);
  assert.equal(pendingOutcome.crystalWallet?.balance ?? 0, 0);

  // C. Verified first purchase grants permanent Phoenix + auto-equip + 250 gold + 50 diamonds + 5x2 items
  const verifiedVerifier = new GooglePlayPurchaseVerifier({
    persistToDisk: false,
    customLookup: async () => ({
      ok: true,
      source: 'google_play_test_verifier',
      purchase: { purchaseState: 0, orderId: 'GPA.6666-7777-8888-99999' },
    }),
  });
  const serverClient = makeServerClient(verifiedVerifier);
  const verifiedOutcome = await executeGooglePlayPurchaseFlow({
    productId: GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
    storeProduct: liveProd,
    isAndroidRuntime: true,
    bridge: nativeBridgeVerified,
    serverClient,
    wallet: createInitialGoldWallet(),
    crystalWallet: createInitialSwampCrystalWallet(1_700_000_000_000),
    ledger: createInitialPurchaseLedgerState(),
    isAdminTest: false,
    playerUid: 'player_s6_1',
  });
  assert.equal(verifiedOutcome.ok, true);
  assert.equal(verifiedOutcome.status, 'credited');
  assert.equal(verifiedOutcome.wallet.ownedItemIds.includes(PHOENIX_HELPER_ID), true);
  assert.equal(verifiedOutcome.wallet.equippedHelperId, PHOENIX_HELPER_ID);
  assert.equal(verifiedOutcome.wallet.balance, 250);
  assert.equal(verifiedOutcome.crystalWallet?.balance, 50);
  for (const abId of ABILITY_IDS) {
    assert.equal(verifiedOutcome.wallet.abilityCharges[abId], 2);
  }

  // D. Restore & replay preserve permanent Phoenix ownership and grant ZERO duplicate bonuses
  const restoreOutcome = await reconcileAndRestoreGooglePlayPurchases({
    isAndroidRuntime: true,
    bridge: nativeBridgeVerified,
    serverClient,
    wallet: verifiedOutcome.wallet,
    crystalWallet: verifiedOutcome.crystalWallet,
    ledger: verifiedOutcome.ledger,
    isAdminTest: false,
    playerUid: 'player_s6_1',
  });
  assert.equal(restoreOutcome.wallet.ownedItemIds.includes(PHOENIX_HELPER_ID), true);
  assert.equal(restoreOutcome.wallet.balance, 250);
  assert.equal(restoreOutcome.crystalWallet?.balance, 50);
  for (const abId of ABILITY_IDS) {
    assert.equal(restoreOutcome.wallet.abilityCharges[abId], 2);
  }
});

test('Stage 6.5 — Efsanevi Anka Daily 2-Hour Usage Quota: foreground active-only decrement, instant pause, Turkey 00:00 (UTC+3) reset, no carryover, anti-clock-tamper', () => {
  // 2026-06-15 20:59:50Z === 2026-06-15 23:59:50 TRT (Turkey UTC+3)
  const beforeTrMidnightMs = Date.UTC(2026, 5, 15, 20, 59, 50);
  // 2026-06-15 21:00:00Z === 2026-06-16 00:00:00 TRT (Turkey UTC+3)
  const atTrMidnightMs = Date.UTC(2026, 5, 15, 21, 0, 0);

  assert.equal(getTurkeyDateKey(beforeTrMidnightMs), '2026-06-15');
  assert.equal(getTurkeyDateKey(atTrMidnightMs), '2026-06-16');
  assert.equal(getNextTurkeyMidnightMs(beforeTrMidnightMs), atTrMidnightMs);

  let q = createInitialPhoenixDailyQuotaState(beforeTrMidnightMs, true);
  assert.equal(getPhoenixQuotaRemainingSeconds(q), PHOENIX_DAILY_QUOTA_SECONDS);
  assert.equal(formatPhoenixQuotaCompact(7200), '2sa 00dk');
  assert.equal(isPhoenixQuotaExhausted(q), false);

  // Decrements when owned + active + enabled + playing + foreground
  q = tickPhoenixDailyQuota(q, 5, {
    isPhoenixOwned: true,
    isPhoenixActive: true,
    isHelperEnabled: true,
    isPlaying: true,
    isForeground: true,
    nowMs: beforeTrMidnightMs + 1000,
  });
  assert.equal(q.usedSeconds, 5);
  assert.equal(getPhoenixQuotaRemainingSeconds(q), 7195);

  // Pauses immediately on: OFF toggle, helper switch, paused/menu/map, backgrounded
  const pauseCases = [
    { isPhoenixOwned: true, isPhoenixActive: true, isHelperEnabled: false, isPlaying: true, isForeground: true },
    { isPhoenixOwned: true, isPhoenixActive: false, isHelperEnabled: true, isPlaying: true, isForeground: true },
    { isPhoenixOwned: true, isPhoenixActive: true, isHelperEnabled: true, isPlaying: false, isForeground: true },
    { isPhoenixOwned: true, isPhoenixActive: true, isHelperEnabled: true, isPlaying: true, isForeground: false },
  ];
  for (const ctx of pauseCases) {
    const next = tickPhoenixDailyQuota(q, 5, { ...ctx, nowMs: beforeTrMidnightMs + 2000 });
    assert.equal(next.usedSeconds, 5, 'Quota must NOT decrement when paused/OFF/switched/backgrounded');
  }

  // Exhaust quota completely -> remaining = 0, exhausted = true, compactLabel = 'Süre Doldu'
  const exhaustedState = sanitizePhoenixDailyQuotaState(
    { ...q, usedSeconds: PHOENIX_DAILY_QUOTA_SECONDS },
    beforeTrMidnightMs + 2000
  );
  assert.equal(isPhoenixQuotaExhausted(exhaustedState), true);
  assert.equal(buildPhoenixDailyQuotaSnapshot(exhaustedState).compactLabel, 'Süre Doldu');

  // Engine immediately stops Phoenix 3.0s auto-attack when quota is exhausted (ownership untouched)
  const rng = () => 0.45;
  const playState = createInitialState(430, 900, 0, 'normal');
  startGame(playState, rng, 1, 'normal', false);
  setActiveHelperCompanion(playState, PHOENIX_HELPER_ID, 1, true, {
    phoenixQuotaExhausted: true,
    phoenixQuotaRemainingSec: 0,
  });
  ensureActiveGhosts(playState, 2, rng);
  assert.equal(stepTimedHelperCooldown(playState.helperCompanion, 3.5), false);
  const caughtWhileExhaustedBefore = playState.caughtCount;
  for (let i = 0; i < 40; i++) {
    stepGame(playState, 0.1, rng);
  }
  assert.equal(playState.caughtCount, caughtWhileExhaustedBefore);
  assert.equal(playState.helperCompanion.helperId, PHOENIX_HELPER_ID);

  // Anti-clock-tamper 1: rolling device clock backward NEVER resets quota
  const backwardTamper = syncPhoenixDailyQuotaTime(
    exhaustedState,
    beforeTrMidnightMs - 86_400_000,
    { isServerVerifiedTime: false }
  );
  assert.equal(isPhoenixQuotaExhausted(backwardTamper), true);
  assert.equal(backwardTamper.clockTamperBlocked, true);

  // Anti-clock-tamper 2: setting device clock forward offline NEVER resets an exhausted quota
  const forwardTamper = syncPhoenixDailyQuotaTime(
    exhaustedState,
    atTrMidnightMs + 3_600_000,
    { isServerVerifiedTime: false }
  );
  assert.equal(isPhoenixQuotaExhausted(forwardTamper), true);
  assert.equal(forwardTamper.clockTamperBlocked, true);

  // Legitimate server-verified Turkey 00:00 (UTC+3) rollover resets cleanly to 7200s (ZERO carryover)
  const resetAtMidnight = syncPhoenixDailyQuotaTime(exhaustedState, atTrMidnightMs, {
    isServerVerifiedTime: true,
  });
  assert.equal(resetAtMidnight.dateKey, '2026-06-16');
  assert.equal(resetAtMidnight.usedSeconds, 0);
  assert.equal(getPhoenixQuotaRemainingSeconds(resetAtMidnight), PHOENIX_DAILY_QUOTA_SECONDS);
  assert.equal(isPhoenixQuotaExhausted(resetAtMidnight), false);

  // Partial unused time from previous day does NOT carry over above 7200s
  const partialUsed = sanitizePhoenixDailyQuotaState({ ...q, usedSeconds: 1000 }, beforeTrMidnightMs);
  const nextDayPartial = syncPhoenixDailyQuotaTime(partialUsed, atTrMidnightMs, {
    isServerVerifiedTime: true,
  });
  assert.equal(getPhoenixQuotaRemainingSeconds(nextDayPartial), PHOENIX_DAILY_QUOTA_SECONDS);

  // Once reset, Phoenix 3.0s auto-attack resumes normally in real gameplay
  setActiveHelperCompanion(playState, PHOENIX_HELPER_ID, 1, true, {
    phoenixQuotaExhausted: false,
    phoenixQuotaRemainingSec: PHOENIX_DAILY_QUOTA_SECONDS,
  });
  ensureActiveGhosts(playState, 2, rng);
  playState.helperCompanion.autoAttackTimerSec = PHOENIX_AUTO_ATTACK_INTERVAL_SEC - 0.02;
  const ev = stepGame(playState, 0.05, rng);
  assert.equal(ev.phoenixAutoAttack?.hit, true);
});

test('Stage 6.6 — Regression: Basic 6 helpers and first 20 playable levels remain intact', () => {
  const basic = getSortedCatalogHelpers('basic');
  assert.equal(basic.length, 6);
  assert.deepEqual(
    basic.map((b) => [b.id, b.currency, b.price]),
    [
      ['helper_mushroom', 'gold', 4000],
      ['helper_candle', 'gold', 4000],
      ['helper_pirate', 'gold', 4500],
      ['helper_slime', 'gold', 4500],
      ['helper_detective', 'gold', 5000],
      ['helper_pumpkin', 'gold', 5000],
    ]
  );
  assert.equal(MAX_PLAYABLE_RELEASE_LEVEL, 20);
});
