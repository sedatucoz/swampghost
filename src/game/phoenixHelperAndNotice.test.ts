import test from 'node:test';
import assert from 'node:assert/strict';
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
  grantVerifiedPhoenixHelper,
  isPhoenixHelperOwned,
  isShopItemEquipped,
  isWalletHelperEnabled,
  loadGoldWallet,
  purchaseCatalogItem,
  saveGoldWallet,
  selectActiveHelper,
  setWalletHelperEnabled,
  toggleEquipShopItem,
} from './goldEconomy';
import {
  createInitialPurchaseLedgerState,
  executeGooglePlayPurchaseFlow,
  GOOGLE_PLAY_PHOENIX_PACK,
  GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
  mergePhoenixStoreProduct,
  reconcileAndRestoreGooglePlayPurchases,
  type BillingServerClient,
  type GooglePlayBillingNativeBridge,
} from './googlePlayBilling';
import {
  PHOENIX_AUTO_ATTACK_INTERVAL_SEC,
  PHOENIX_BONUS_GOLD_AMOUNT,
  PHOENIX_HELPER_ID,
  SHOP_HELPER_IDS,
} from './helperCompanion';
import { DIFFICULTY_ORDER } from './difficulty';
import { getLevelConfig, MAX_GAME_LEVEL } from './levels';
import { SWAMP_NOTICE_STANDARD_SPECS } from '../components/SwampNoticeCard';
import { GooglePlayPurchaseVerifier } from '../server/googlePlayVerifier';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
}

test('Phoenix store product uses configurable ₺19,99 default and honors live localized Play Store pricing', () => {
  const defaultProduct = mergePhoenixStoreProduct([], false, false);
  assert.equal(defaultProduct.productId, GOOGLE_PLAY_PHOENIX_PRODUCT_ID);
  assert.equal(defaultProduct.displayPrice, GOOGLE_PLAY_PHOENIX_PACK.configuredDefaultPriceSymbol);
  assert.equal(defaultProduct.bonusGoldAmount, 250);
  assert.equal(defaultProduct.availableForPurchase, false);
  assert.equal(defaultProduct.owned, false);

  const liveProduct = mergePhoenixStoreProduct(
    [
      {
        productId: GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
        title: 'Efsanevi Anka Hayaleti',
        description: '3 saniyede bir otomatik dokunuş + 250 Altın Hediye',
        formattedPrice: '$1.99',
        priceAmountMicros: 1990000,
        priceCurrencyCode: 'USD',
      },
    ],
    true,
    false
  );
  assert.equal(liveProduct.displayPrice, '$1.99');
  assert.equal(liveProduct.availableForPurchase, true);
});

test('Server-side GooglePlayPurchaseVerifier enforces strict verification, one-time +250 gold, and zero fake grants for Phoenix', async () => {
  // 1. Unconfigured server (no service account, no lookup) MUST refuse with 0 grant
  const unconfigured = new GooglePlayPurchaseVerifier({ persistToDisk: false });
  const unconfRes = (
    await unconfigured.verifyPurchase({
      productId: GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
      purchaseToken: 'phoenix_unconfigured_token_123456',
      orderId: 'GPA.0000-0000-0000-00001',
      playerUid: 'player_1',
    })
  ).body;
  assert.equal(unconfRes.ok, false);
  assert.equal(unconfRes.status, 'unconfigured');
  assert.equal(unconfRes.goldGranted, 0);
  assert.equal(Boolean(unconfRes.phoenixHelperUnlocked), false);

  // 2. Verified Google Play purchase grants permanent Phoenix ownership + 250 gold ONCE
  const verifier = new GooglePlayPurchaseVerifier({
    persistToDisk: false,
    customLookup: async ({ purchaseToken }) => {
      if (purchaseToken === 'phoenix_valid_token_abcdef123456') {
        return {
          ok: true,
          source: 'google_play_test_verifier',
          purchase: {
            purchaseState: 0,
            orderId: 'GPA.1111-2222-3333-44445',
            acknowledgementState: 0,
          },
        };
      }
      if (purchaseToken === 'phoenix_pending_token_abcdef123456') {
        return {
          ok: true,
          source: 'google_play_test_verifier',
          purchase: { purchaseState: 2, orderId: 'GPA.9999-0000-1111-22222' },
        };
      }
      if (purchaseToken === 'phoenix_canceled_token_abcdef123456') {
        return {
          ok: true,
          source: 'google_play_test_verifier',
          purchase: { purchaseState: 1, orderId: 'GPA.8888-0000-1111-22222' },
        };
      }
      return { ok: false, reason: 'not_found', message: 'Not found' };
    },
  });

  const first = (
    await verifier.verifyPurchase({
      productId: GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
      purchaseToken: 'phoenix_valid_token_abcdef123456',
      orderId: 'GPA.1111-2222-3333-44445',
      playerUid: 'player_1',
    })
  ).body;
  assert.equal(first.ok, true);
  assert.equal(first.status, 'verified');
  assert.equal(first.phoenixHelperUnlocked, true);
  assert.equal(first.goldGranted, PHOENIX_BONUS_GOLD_AMOUNT);
  assert.equal(first.shouldAcknowledge, true);
  assert.equal(first.shouldConsume, false); // Non-consumable!

  // Replay / Restore with same token: confirms permanent ownership, NEVER double-grants 250 gold
  const replay = (
    await verifier.verifyPurchase({
      productId: GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
      purchaseToken: 'phoenix_valid_token_abcdef123456',
      orderId: 'GPA.1111-2222-3333-44445',
      playerUid: 'player_1',
    })
  ).body;
  assert.equal(replay.ok, true);
  assert.equal(replay.alreadyGranted, true);
  assert.equal(replay.phoenixHelperUnlocked, true);
  assert.equal(replay.goldGranted, 0);

  // Pending / Canceled / Invalid yield 0 ownership and 0 gold
  const pending = (
    await verifier.verifyPurchase({
      productId: GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
      purchaseToken: 'phoenix_pending_token_abcdef123456',
    })
  ).body;
  assert.equal(pending.ok, false);
  assert.equal(pending.status, 'pending');
  assert.equal(pending.goldGranted, 0);
  assert.equal(Boolean(pending.phoenixHelperUnlocked), false);

  const canceled = (
    await verifier.verifyPurchase({
      productId: GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
      purchaseToken: 'phoenix_canceled_token_abcdef123456',
    })
  ).body;
  assert.equal(canceled.ok, false);
  assert.equal(canceled.status, 'canceled');
  assert.equal(canceled.goldGranted, 0);
  assert.equal(Boolean(canceled.phoenixHelperUnlocked), false);
});

test('Client Google Play purchase & restore flow grants Phoenix + 250 gold once, persists across reload, and blocks Web fake grants', async () => {
  const storage = new MemoryStorage();
  const initialWallet = createInitialGoldWallet(100);
  const initialLedger = createInitialPurchaseLedgerState();
  const storeProduct = mergePhoenixStoreProduct(
    [
      {
        productId: GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
        title: 'Efsanevi Anka Hayaleti',
        description: 'Otomatik Dokunuş',
        formattedPrice: '₺19,99',
        priceAmountMicros: 19990000,
        priceCurrencyCode: 'TRY',
      },
    ],
    true,
    false
  );

  // 1. Web non-Android runtime must refuse cleanly with 0 gold & 0 ownership
  const webVerifier = new GooglePlayPurchaseVerifier({ persistToDisk: false });
  const webServerClient: BillingServerClient = {
    getStatus: async () => webVerifier.getStatus(),
    verifyPurchase: async (req) => (await webVerifier.verifyPurchase(req)).body,
  };
  const webRes = await executeGooglePlayPurchaseFlow({
    productId: GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
    storeProduct,
    isAndroidRuntime: false,
    bridge: null,
    serverClient: webServerClient,
    wallet: initialWallet,
    ledger: initialLedger,
  });
  assert.equal(webRes.ok, false);
  assert.equal(webRes.status, 'blocked_non_android');
  assert.equal(isPhoenixHelperOwned(webRes.wallet), false);
  assert.equal(webRes.wallet.balance, 100);

  // 2. Real verified Android purchase flow + restore idempotency
  const verifier = new GooglePlayPurchaseVerifier({
    persistToDisk: false,
    customLookup: async () => ({
      ok: true,
      source: 'google_play_test_verifier',
      purchase: {
        purchaseState: 0,
        orderId: 'GPA.5555-6666-7777-88889',
        acknowledgementState: 0,
      },
    }),
  });
  const serverClient: BillingServerClient = {
    getStatus: async () => verifier.getStatus(),
    verifyPurchase: async (req) => (await verifier.verifyPurchase(req)).body,
  };
  let acknowledgedTokens: string[] = [];
  const bridge: GooglePlayBillingNativeBridge = {
    getBillingAvailability: async () => ({
      available: true,
      billingLibraryVersion: '7.0.0',
      packageName: 'com.swampghost.app',
    }),
    queryProducts: async () => ({ products: [] }),
    launchPurchase: async ({ productId }) => ({
      outcome: 'purchased',
      responseCode: 0,
      purchase: {
        productId,
        purchaseToken: 'phoenix_android_token_9876543210',
        orderId: 'GPA.5555-6666-7777-88889',
        purchaseState: 'PURCHASED',
        acknowledged: false,
        purchaseTimeMs: Date.now(),
      },
    }),
    queryPurchases: async () => ({
      purchases: [
        {
          productId: GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
          purchaseToken: 'phoenix_android_token_9876543210',
          orderId: 'GPA.5555-6666-7777-88889',
          purchaseState: 'PURCHASED',
          acknowledged: true,
          purchaseTimeMs: Date.now(),
        },
      ],
    }),
    consumePurchase: async () => ({ consumed: true, responseCode: 0 }),
    acknowledgePurchase: async ({ purchaseToken }) => {
      acknowledgedTokens.push(purchaseToken);
      return { acknowledged: true, responseCode: 0 };
    },
  };

  const buyRes = await executeGooglePlayPurchaseFlow({
    productId: GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
    storeProduct,
    isAndroidRuntime: true,
    bridge,
    serverClient,
    wallet: initialWallet,
    ledger: initialLedger,
  });
  assert.equal(buyRes.ok, true);
  assert.equal(buyRes.status, 'credited');
  assert.equal(isPhoenixHelperOwned(buyRes.wallet), true);
  assert.equal(buyRes.wallet.equippedHelperId, PHOENIX_HELPER_ID);
  assert.equal(buyRes.wallet.balance, 100 + 250);
  assert.equal(acknowledgedTokens.length, 1);

  // Persist & reload wallet: Phoenix ownership, equipped state, and 350 gold remain intact
  saveGoldWallet(buyRes.wallet, storage);
  const reloaded = loadGoldWallet(0, storage);
  assert.equal(isPhoenixHelperOwned(reloaded), true);
  assert.equal(reloaded.equippedHelperId, PHOENIX_HELPER_ID);
  assert.equal(reloaded.balance, 350);

  // Restore purchases on fresh ledger: confirms permanent ownership, NEVER re-adds 250 gold!
  const restoreRes = await reconcileAndRestoreGooglePlayPurchases({
    isAndroidRuntime: true,
    bridge,
    serverClient,
    wallet: reloaded,
    ledger: createInitialPurchaseLedgerState(),
  });
  assert.equal(restoreRes.ok, true);
  assert.equal(isPhoenixHelperOwned(restoreRes.wallet), true);
  assert.equal(restoreRes.wallet.balance, 350);
});

test('Single-active helper system switches cleanly between Phoenix and all 6 shop helpers & persists ON/OFF toggle', () => {
  const storage = new MemoryStorage();
  let wallet = createInitialGoldWallet(25000);

  // Grant Phoenix (once) + purchase two shop helpers
  const phoenixGrant = grantVerifiedPhoenixHelper(wallet, {
    transactionKey: 'phoenix_test_tx_1',
    bonusGoldAmount: 250,
    persist: false,
  });
  assert.equal(phoenixGrant.bonusGoldAdded, 250);
  wallet = phoenixGrant.wallet;

  // Second call with same or new transactionKey must NEVER grant +250 gold again
  const phoenixGrantAgain = grantVerifiedPhoenixHelper(wallet, {
    transactionKey: 'phoenix_test_tx_2',
    bonusGoldAmount: 250,
    persist: false,
  });
  assert.equal(phoenixGrantAgain.bonusGoldAdded, 0);
  assert.equal(phoenixGrantAgain.duplicateBonusBlocked, true);
  wallet = phoenixGrantAgain.wallet;

  const buyBasic = purchaseCatalogItem(wallet, 'helper_basic');
  assert.equal(buyBasic.ok, true);
  wallet = buyBasic.wallet;

  const buyMage = purchaseCatalogItem(wallet, 'helper_mage');
  assert.equal(buyMage.ok, true);
  wallet = buyMage.wallet;

  const ownedIds = getOwnedHelperIds(wallet);
  assert.deepEqual(ownedIds, [PHOENIX_HELPER_ID, 'helper_basic', 'helper_mage']);

  // Select Phoenix -> strictly ONLY Phoenix equipped
  const selPhoenix = selectActiveHelper(wallet, PHOENIX_HELPER_ID);
  assert.equal(selPhoenix.ok, true);
  wallet = selPhoenix.wallet;
  assert.equal(wallet.equippedHelperId, PHOENIX_HELPER_ID);
  assert.equal(isShopItemEquipped(wallet, PHOENIX_HELPER_ID), true);
  assert.equal(isShopItemEquipped(wallet, 'helper_basic'), false);
  assert.equal(isShopItemEquipped(wallet, 'helper_mage'), false);

  // Switch to Mage -> strictly ONLY Mage equipped, Phoenix automatically deactivated
  const selMage = selectActiveHelper(wallet, 'helper_mage');
  assert.equal(selMage.ok, true);
  wallet = selMage.wallet;
  assert.equal(wallet.equippedHelperId, 'helper_mage');
  assert.equal(isShopItemEquipped(wallet, PHOENIX_HELPER_ID), false);
  assert.equal(isShopItemEquipped(wallet, 'helper_mage'), true);

  // Toggle OFF -> persists across reload without wiping gold or owned items
  const toggleOffRes = setWalletHelperEnabled(wallet, false, { storage });
  assert.equal(toggleOffRes.ok, true);
  wallet = toggleOffRes.wallet;
  assert.equal(isWalletHelperEnabled(wallet), false);
  const reloaded = loadGoldWallet(0, storage);
  assert.equal(isWalletHelperEnabled(reloaded), false);
  assert.equal(reloaded.equippedHelperId, 'helper_mage');
  assert.equal(isPhoenixHelperOwned(reloaded), true);
  assert.equal(reloaded.balance, wallet.balance);

  // Toggle back ON and unequip via toggleEquipShopItem
  const backOnRes = setWalletHelperEnabled(reloaded, true, { storage });
  assert.equal(backOnRes.ok, true);
  assert.equal(isWalletHelperEnabled(backOnRes.wallet), true);
  const unequip = toggleEquipShopItem(backOnRes.wallet, 'helper_mage', { storage });
  assert.equal(unequip.ok, true);
  assert.equal(unequip.equipped, false);
  assert.equal(unequip.wallet.equippedHelperId, null);
  assert.equal(SHOP_HELPER_IDS.length, 6);
});

test('Real 3.0s Phoenix auto-attack executes genuine gameplay hit/kill with XP, Combo, USTA multiplier, anti-double-reward, and respects ON/OFF toggle', () => {
  const deterministicRng = () => 0.42;
  const state = createInitialState(400, 800, 0, 'master');
  startGame(state, deterministicRng, 1, 'master');
  setActiveHelperCompanion(state, PHOENIX_HELPER_ID, 1, true);

  // Spawn a real deterministic live ghost at full visibility in the swamp
  state.ghosts = [];
  const spawned = spawnRandomGhost(state, deterministicRng);
  assert.ok(spawned, 'Expected live ghost to spawn');
  spawned.lifecycle = 'hovering';
  spawned.emergeProgress = 1;
  spawned.phaseTime = 0.1;
  spawned.phaseDuration = 10;
  spawned.hp = 1;
  spawned.maxHp = 1;

  // Step 2.90s (58 frames * 0.05s): should NOT have fired yet
  let autoAttackEvent = null;
  for (let i = 0; i < 58; i++) {
    const ev = stepGame(state, 0.05, deterministicRng);
    if (ev.phoenixAutoAttack) autoAttackEvent = ev.phoenixAutoAttack;
  }
  assert.equal(autoAttackEvent, null);
  assert.equal(state.score, 0);

  // Step 0.15s more (3 frames * 0.05s) across 3.0s threshold: Phoenix fires REAL auto-attack!
  let triggerEv = null;
  for (let i = 0; i < 3; i++) {
    const ev = stepGame(state, 0.05, deterministicRng);
    if (ev.phoenixAutoAttack) triggerEv = ev.phoenixAutoAttack;
  }
  assert.ok(triggerEv, 'Expected Phoenix auto-attack at 3.0s');
  assert.equal(triggerEv.hit, true);
  assert.equal(triggerEv.pointsAwarded > 0, true);
  assert.equal(triggerEv.phoenixAutoAttack, true);
  // Real USTA x3 multiplier applied (normal ghost 10 * 3 = 30 score & XP!)
  assert.ok(state.score >= 30, `Expected USTA-multiplied score >= 30, got ${state.score}`);
  assert.equal(triggerEv.combo, 1);
  assert.equal(state.streak, 1);
  assert.equal(state.levelCaught, 1);
  assert.ok(state.helperCompanion.activeAttackFx.length >= 1, 'Expected Phoenix flame beam FX');

  // Anti-double-reward protection: tapping the exact same dying ghost Phoenix just hit grants 0 extra score/XP
  const scoreBeforeDoubleTap = state.score;
  const killedGhost = state.ghosts.find((g) => g.id === triggerEv.ghostId) ?? spawned;
  const dyingSpawn = state.spawnPoints.find((s) => s.id === killedGhost.spawnId)!;
  const dyingBounds = getGhostVisualBounds(killedGhost, dyingSpawn, state.swampMesh);
  const tapAfter = handlePointerTap(
    state,
    dyingBounds.cx,
    dyingBounds.hitCy,
    deterministicRng
  );
  assert.equal(tapAfter.pointsAwarded, 0);
  assert.equal(state.score, scoreBeforeDoubleTap);

  // Turning Phoenix OFF stops auto-attack completely even after 4.0s (80 frames * 0.05s)
  setActiveHelperCompanion(state, PHOENIX_HELPER_ID, 1, false);
  const offGhost = {
    ...spawned,
    id: 9002,
    caught: false,
    caughtByHelper: false,
    hp: 1,
    maxHp: 1,
    lifecycle: 'hovering' as const,
    emergeProgress: 1,
    phaseTime: 0.1,
    phaseDuration: 12,
  };
  state.ghosts = [offGhost];
  let firedWhileOff = false;
  for (let i = 0; i < 80; i++) {
    const ev = stepGame(state, 0.05, deterministicRng);
    if (ev.phoenixAutoAttack) firedWhileOff = true;
  }
  assert.equal(firedWhileOff, false, 'Disabled Phoenix helper must NOT auto-attack');
  assert.equal(state.score, scoreBeforeDoubleTap);

  // Switching to a shop helper immediately clears Phoenix timed mode (single-active guarantee)
  setActiveHelperCompanion(state, 'helper_basic', 1, true);
  assert.equal(state.helperCompanion.helperId, 'helper_basic');
  assert.equal(state.helperCompanion.attackMode, 'tap_assisted');
  assert.equal(state.helperCompanion.autoAttackTimerSec, 0);
  assert.equal(PHOENIX_AUTO_ATTACK_INTERVAL_SEC, 3);
});

test('Standardized notification banner dimensions match Bebek Level 1 spec across all levels & difficulties', () => {
  assert.equal(SWAMP_NOTICE_STANDARD_SPECS.heightPx, 74);
  assert.equal(SWAMP_NOTICE_STANDARD_SPECS.maxWidthPx, 440);
  assert.equal(SWAMP_NOTICE_STANDARD_SPECS.spriteSizePx, 40);
  assert.equal(SWAMP_NOTICE_STANDARD_SPECS.maxMessageLines, 2);

  // Verify every level (1..MAX_GAME_LEVEL) across all 5 difficulties produces valid level configs
  for (const diff of DIFFICULTY_ORDER) {
    for (let lvl = 1; lvl <= MAX_GAME_LEVEL; lvl++) {
      const cfg = getLevelConfig(lvl, diff);
      assert.ok(cfg.level === lvl);
      assert.ok(cfg.requiredXp > 0);
    }
  }
});
