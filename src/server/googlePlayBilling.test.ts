import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  createInitialGoldWallet,
  loadGoldWallet,
  saveGoldWallet,
  type WalletStorageLike,
} from '../game/goldEconomy.ts';
import {
  type BillingServerClient,
  createInitialPurchaseLedgerState,
  executeGooglePlayPurchaseFlow,
  GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
  GOOGLE_PLAY_GOLD_PACKS,
  type GooglePlayBillingNativeBridge,
  loadGooglePlayPurchaseLedger,
  mergeCatalogWithStoreProducts,
  type NativeLaunchPurchaseResult,
  type NativePlayPurchase,
  reconcileAndRestoreGooglePlayPurchases,
  saveGooglePlayPurchaseLedger,
} from '../game/googlePlayBilling.ts';
import {
  type GooglePlayApiProductPurchase,
  GooglePlayPurchaseVerifier,
} from './googlePlayVerifier.ts';

function createMemoryStorage(): WalletStorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (k) => (store.has(k) ? store.get(k)! : null),
    setItem: (k, v) => {
      store.set(k, v);
    },
  };
}

function createVerifierBackedServerClient(
  verifier: GooglePlayPurchaseVerifier
): BillingServerClient {
  return {
    async getStatus() {
      return verifier.getStatus();
    },
    async verifyPurchase(payload) {
      const res = await verifier.verifyPurchase(payload);
      return res.body;
    },
  };
}

interface PlayTestEnv {
  readonly playPurchasesByToken: Map<string, GooglePlayApiProductPurchase>;
  readonly ownedUnconsumed: Map<string, NativePlayPurchase>;
  readonly consumedTokens: string[];
  nextLaunchResult: NativeLaunchPurchaseResult;
  readonly bridge: GooglePlayBillingNativeBridge;
  createVerifier: (ledgerDir: string) => GooglePlayPurchaseVerifier;
}

function createGooglePlayTestHarness(): PlayTestEnv {
  const playPurchasesByToken = new Map<string, GooglePlayApiProductPurchase>();
  const ownedUnconsumed = new Map<string, NativePlayPurchase>();
  const consumedTokens: string[] = [];

  const env: PlayTestEnv = {
    playPurchasesByToken,
    ownedUnconsumed,
    consumedTokens,
    nextLaunchResult: {
      outcome: 'canceled',
      responseCode: 1,
    },
    bridge: {
      async getBillingAvailability() {
        return {
          available: true,
          billingLibraryVersion: '7.1.1',
          packageName: GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
        };
      },
      async queryProducts({ productIds }) {
        return {
          products: productIds.map((id) => ({
            productId: id,
            formattedPrice: id === 'swamp_gold_mini_100' ? '₺19,99' : '$4.99',
            priceCurrencyCode: id === 'swamp_gold_mini_100' ? 'TRY' : 'USD',
            priceAmountMicros: id === 'swamp_gold_mini_100' ? 19_990_000 : 4_990_000,
          })),
        };
      },
      async launchPurchase() {
        return env.nextLaunchResult;
      },
      async queryPurchases() {
        return {
          purchases: Array.from(ownedUnconsumed.values()),
        };
      },
      async consumePurchase({ purchaseToken }) {
        consumedTokens.push(purchaseToken);
        ownedUnconsumed.delete(purchaseToken);
        return { consumed: true, responseCode: 0 };
      },
    },
    createVerifier(ledgerDir: string) {
      return new GooglePlayPurchaseVerifier({
        packageName: GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
        ledgerDir,
        ledgerFilename: 'test-billing-ledger.json',
        persistToDisk: true,
        customLookup: async ({ purchaseToken }) => {
          const found = playPurchasesByToken.get(purchaseToken);
          if (!found) {
            return {
              ok: false,
              reason: 'not_found',
              message: 'Test satın alma kaydı Google Play üzerinde bulunamadı.',
            };
          }
          return {
            ok: true,
            source: 'google_play_test_verifier',
            purchase: found,
          };
        },
      });
    },
  };

  return env;
}

test('A. Catalog defines exact 4 starter gold packs, zero hardcoded prices, dynamic localization, and Android-only gate', async () => {
  assert.deepEqual(
    GOOGLE_PLAY_GOLD_PACKS.map((p) => ({ id: p.productId, name: p.name, gold: p.goldAmount })),
    [
      { id: 'swamp_gold_1000', name: 'Başlangıç Altın Kesesi', gold: 1000 },
      { id: 'swamp_gold_3000', name: 'Avcı Altın Torbası', gold: 3000 },
      { id: 'swamp_gold_7000', name: 'Bataklık Altın Sandığı', gold: 7000 },
      { id: 'swamp_gold_15000', name: 'Efsanevi Altın Hazinesi', gold: 15000 },
    ]
  );

  // On Web (non-Android), live formattedPrice stays null and purchasing is blocked
  const webProducts = mergeCatalogWithStoreProducts([], false);
  for (const p of webProducts) {
    assert.equal(p.formattedPrice, null);
    assert.equal(p.priceCurrencyCode, null);
    assert.equal(p.availableForPurchase, false);
  }

  // On Android, prices localize directly from Google Play ProductDetails
  const eurProducts = mergeCatalogWithStoreProducts(
    [
      {
        productId: 'swamp_gold_1000',
        formattedPrice: '€1,99',
        priceCurrencyCode: 'EUR',
        priceAmountMicros: 1_990_000,
      },
    ],
    true
  );
  const starter = eurProducts.find((p) => p.productId === 'swamp_gold_1000')!;
  assert.equal(starter.formattedPrice, '€1,99');
  assert.equal(starter.priceCurrencyCode, 'EUR');
  assert.equal(starter.availableForPurchase, true);

  // Purchasing on non-Android (Web) strictly rejected with 0 gold
  const wallet = createInitialGoldWallet(25);
  const ledger = createInitialPurchaseLedgerState();
  const unconfiguredVerifier = new GooglePlayPurchaseVerifier({ persistToDisk: false });
  const webAttempt = await executeGooglePlayPurchaseFlow({
    productId: 'swamp_gold_mini_100',
    isAndroidRuntime: false,
    bridge: null,
    serverClient: createVerifierBackedServerClient(unconfiguredVerifier),
    wallet,
    ledger,
  });
  assert.equal(webAttempt.ok, false);
  assert.equal(webAttempt.status, 'blocked_non_android');
  assert.equal(webAttempt.goldAdded, 0);
  assert.equal(webAttempt.wallet.balance, 25);
});

test('B. Unconfigured server honestly refuses verification and NEVER trusts client confirmation alone', async () => {
  const harness = createGooglePlayTestHarness();
  const unconfiguredVerifier = new GooglePlayPurchaseVerifier({ persistToDisk: false });
  assert.equal(unconfiguredVerifier.isConfigured(), false);
  assert.equal(unconfiguredVerifier.getStatus().mode, 'unconfigured');

  const token = 'gp_token_unconfigured_0001';
  harness.nextLaunchResult = {
    outcome: 'purchased',
    responseCode: 0,
    purchase: {
      productId: 'swamp_gold_mini_100',
      purchaseToken: token,
      orderId: 'GPA.0001-0001-0001-00001',
      purchaseState: 'PURCHASED',
      packageName: GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
    },
  };

  const result = await executeGooglePlayPurchaseFlow({
    productId: 'swamp_gold_mini_100',
    isAndroidRuntime: true,
    bridge: harness.bridge,
    serverClient: createVerifierBackedServerClient(unconfiguredVerifier),
    wallet: createInitialGoldWallet(50),
    ledger: createInitialPurchaseLedgerState(),
  });

  assert.equal(result.ok, false);
  assert.equal(result.status, 'server_unconfigured');
  assert.equal(result.goldAdded, 0);
  assert.equal(result.wallet.balance, 50);
  // Purchase token is NOT consumed and is safely preserved for later server reconciliation
  assert.equal(harness.consumedTokens.length, 0);
  assert.equal(result.ledger.pendingTokens.length, 1);
});

test('D1-D4. Test environment verifies Successful, Canceled, Pending->Completed, Duplicate Replay, and Admin Isolation', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swamp-gp-test-'));
  try {
    const harness = createGooglePlayTestHarness();
    const verifier = harness.createVerifier(tmpDir);
    const serverClient = createVerifierBackedServerClient(verifier);

    let wallet = createInitialGoldWallet(100);
    let ledger = createInitialPurchaseLedgerState();

    // --- Scenario 1: Successful Purchase (Orta Paket = +300 Altın) ---
    const successToken = 'gp_test_token_success_300_a1';
    harness.playPurchasesByToken.set(successToken, {
      purchaseState: 0, // PURCHASED
      purchaseType: 0, // Google Play License Test purchase (no real charge)
      orderId: 'GPA.3301-1111-2222-33331',
    });
    harness.nextLaunchResult = {
      outcome: 'purchased',
      responseCode: 0,
      purchase: {
        productId: 'swamp_gold_medium_300',
        purchaseToken: successToken,
        orderId: 'GPA.3301-1111-2222-33331',
        purchaseState: 'PURCHASED',
        packageName: GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
      },
    };

    const s1 = await executeGooglePlayPurchaseFlow({
      productId: 'swamp_gold_medium_300',
      isAndroidRuntime: true,
      bridge: harness.bridge,
      serverClient,
      wallet,
      ledger,
      playerUid: 'tester_1',
    });
    assert.equal(s1.ok, true);
    assert.equal(s1.status, 'credited');
    assert.equal(s1.goldAdded, 300);
    assert.equal(s1.wallet.balance, 400);
    assert.equal(harness.consumedTokens.includes(successToken), true);
    wallet = s1.wallet;
    ledger = s1.ledger;

    // --- Scenario 4: Duplicate submission of the SAME purchase token -> 0 extra gold ---
    const dupServerRes = await verifier.verifyPurchase({
      productId: 'swamp_gold_medium_300',
      purchaseToken: successToken,
      orderId: 'GPA.3301-1111-2222-33331',
      packageName: GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
      playerUid: 'tester_1',
    });
    assert.equal(dupServerRes.body.ok, true);
    assert.equal(dupServerRes.body.status, 'already_granted');
    assert.equal(dupServerRes.body.alreadyGranted, true);
    assert.equal(dupServerRes.body.goldGranted, 0);

    const dupFlow = await executeGooglePlayPurchaseFlow({
      productId: 'swamp_gold_medium_300',
      isAndroidRuntime: true,
      bridge: harness.bridge,
      serverClient,
      wallet,
      ledger,
      playerUid: 'tester_1',
    });
    assert.equal(dupFlow.status, 'already_credited');
    assert.equal(dupFlow.goldAdded, 0);
    assert.equal(dupFlow.wallet.balance, 400);

    // --- Scenario 2: Canceled Purchase (both user cancel & server purchaseState=1) -> 0 gold ---
    harness.nextLaunchResult = { outcome: 'canceled', responseCode: 1 };
    const s2UserCancel = await executeGooglePlayPurchaseFlow({
      productId: 'swamp_gold_mini_100',
      isAndroidRuntime: true,
      bridge: harness.bridge,
      serverClient,
      wallet,
      ledger,
    });
    assert.equal(s2UserCancel.ok, false);
    assert.equal(s2UserCancel.status, 'canceled');
    assert.equal(s2UserCancel.goldAdded, 0);
    assert.equal(s2UserCancel.wallet.balance, 400);
    ledger = s2UserCancel.ledger;

    const serverCanceledToken = 'gp_test_token_canceled_100_b2';
    harness.playPurchasesByToken.set(serverCanceledToken, {
      purchaseState: 1, // CANCELED
      purchaseType: 0,
      orderId: 'GPA.3301-1111-2222-33332',
    });
    const s2ServerCancel = await verifier.verifyPurchase({
      productId: 'swamp_gold_mini_100',
      purchaseToken: serverCanceledToken,
      packageName: GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
    });
    assert.equal(s2ServerCancel.body.ok, false);
    assert.equal(s2ServerCancel.body.status, 'canceled');
    assert.equal(s2ServerCancel.body.goldGranted, 0);

    // --- Scenario 3: Pending Purchase (Büyük Paket = 700) -> 0 gold while pending, +700 once settled ---
    const pendingToken = 'gp_test_token_pending_700_c3';
    harness.playPurchasesByToken.set(pendingToken, {
      purchaseState: 2, // PENDING
      purchaseType: 0,
      orderId: 'GPA.3301-1111-2222-33333',
    });
    const pendingNative: NativePlayPurchase = {
      productId: 'swamp_gold_large_700',
      purchaseToken: pendingToken,
      orderId: 'GPA.3301-1111-2222-33333',
      purchaseState: 'PENDING',
      packageName: GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
    };
    harness.ownedUnconsumed.set(pendingToken, pendingNative);
    harness.nextLaunchResult = {
      outcome: 'pending',
      responseCode: 0,
      purchase: pendingNative,
    };

    const s3Pending = await executeGooglePlayPurchaseFlow({
      productId: 'swamp_gold_large_700',
      isAndroidRuntime: true,
      bridge: harness.bridge,
      serverClient,
      wallet,
      ledger,
    });
    assert.equal(s3Pending.ok, false);
    assert.equal(s3Pending.status, 'pending');
    assert.equal(s3Pending.goldAdded, 0);
    assert.equal(s3Pending.wallet.balance, 400);
    assert.equal(harness.consumedTokens.includes(pendingToken), false);
    assert.equal(s3Pending.ledger.pendingTokens.length, 1);
    ledger = s3Pending.ledger;

    // Now Google Play completes the pending payment -> reconcile grants +700 ONCE and consumes
    harness.playPurchasesByToken.set(pendingToken, {
      purchaseState: 0, // PURCHASED
      purchaseType: 0,
      orderId: 'GPA.3301-1111-2222-33333',
    });
    harness.ownedUnconsumed.set(pendingToken, {
      ...pendingNative,
      purchaseState: 'PURCHASED',
    });

    const s3Settled = await reconcileAndRestoreGooglePlayPurchases({
      isAndroidRuntime: true,
      bridge: harness.bridge,
      serverClient,
      wallet,
      ledger,
    });
    assert.equal(s3Settled.ok, true);
    assert.equal(s3Settled.creditedCount, 1);
    assert.equal(s3Settled.totalGoldAdded, 700);
    assert.equal(s3Settled.wallet.balance, 1100);
    assert.equal(harness.consumedTokens.includes(pendingToken), true);
    assert.equal(s3Settled.ledger.pendingTokens.length, 0);

    // Admin Test Mode strictly isolated
    const adminBlocked = await executeGooglePlayPurchaseFlow({
      productId: 'swamp_gold_mini_100',
      isAndroidRuntime: true,
      bridge: harness.bridge,
      serverClient,
      wallet: s3Settled.wallet,
      ledger: s3Settled.ledger,
      isAdminTest: true,
    });
    assert.equal(adminBlocked.status, 'blocked_admin_test');
    assert.equal(adminBlocked.goldAdded, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('D5-D6. App close & reopen persistence, purchase restore & verification, and refunded/voided/invalid rejection', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swamp-gp-restart-'));
  try {
    const clientStorage = createMemoryStorage();
    const harness = createGooglePlayTestHarness();

    // Session 1: User buys Mini Paket (+100), plus has a Mega Paket (+1500) unconsumed purchase
    // (simulating app crash right after Play Store payment before client received callback)
    const verifierSession1 = harness.createVerifier(tmpDir);
    const serverClient1 = createVerifierBackedServerClient(verifierSession1);

    const token1 = 'gp_restart_token_mini_100_d4';
    harness.playPurchasesByToken.set(token1, {
      purchaseState: 0,
      purchaseType: 0,
      orderId: 'GPA.4400-0001-0001-00001',
    });
    harness.nextLaunchResult = {
      outcome: 'purchased',
      responseCode: 0,
      purchase: {
        productId: 'swamp_gold_mini_100',
        purchaseToken: token1,
        orderId: 'GPA.4400-0001-0001-00001',
        purchaseState: 'PURCHASED',
        packageName: GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
      },
    };

    const buy1 = await executeGooglePlayPurchaseFlow({
      productId: 'swamp_gold_mini_100',
      isAndroidRuntime: true,
      bridge: harness.bridge,
      serverClient: serverClient1,
      wallet: createInitialGoldWallet(0),
      ledger: createInitialPurchaseLedgerState(),
    });
    assert.equal(buy1.wallet.balance, 100);
    saveGoldWallet(buy1.wallet, clientStorage);
    saveGooglePlayPurchaseLedger(buy1.ledger, clientStorage);

    // --- Simulate complete App + Server Close & Reopen ---
    const verifierSession2 = harness.createVerifier(tmpDir); // reloads disk ledger!
    const serverClient2 = createVerifierBackedServerClient(verifierSession2);
    const reloadedWallet = loadGoldWallet(0, clientStorage);
    const reloadedLedger = loadGooglePlayPurchaseLedger(clientStorage);
    assert.equal(reloadedWallet.balance, 100);
    assert.equal(reloadedLedger.records.length, 1);
    assert.equal(reloadedLedger.records[0].status, 'verified_credited');

    // Replaying token1 after full server + app restart MUST NOT grant gold again
    const replayAfterRestart = await verifierSession2.verifyPurchase({
      productId: 'swamp_gold_mini_100',
      purchaseToken: token1,
      packageName: GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
    });
    assert.equal(replayAfterRestart.body.alreadyGranted, true);
    assert.equal(replayAfterRestart.body.goldGranted, 0);

    // --- Scenario 6: Purchase Restore with valid unconsumed Mega Paket (+1500),
    //     a Refunded token (0 gold), a Voided token (0 gold), and an Invalid token (0 gold) ---
    const megaRestoreToken = 'gp_restore_token_mega_1500_e5';
    const refundedToken = 'gp_restore_token_refunded_300_f6';
    const voidedToken = 'gp_restore_token_voided_700_g7';
    const invalidToken = 'gp_restore_token_invalid_100_h8';

    harness.playPurchasesByToken.set(megaRestoreToken, {
      purchaseState: 0,
      purchaseType: 0,
      orderId: 'GPA.4400-0001-0001-00002',
    });
    harness.playPurchasesByToken.set(refundedToken, {
      purchaseState: 0,
      refunded: true,
      purchaseType: 0,
      orderId: 'GPA.4400-0001-0001-00003',
    });
    harness.playPurchasesByToken.set(voidedToken, {
      purchaseState: 0,
      voided: true,
      purchaseType: 0,
      orderId: 'GPA.4400-0001-0001-00004',
    });
    // invalidToken intentionally absent from Google Play API -> not_found

    harness.ownedUnconsumed.set(megaRestoreToken, {
      productId: 'swamp_gold_mega_1500',
      purchaseToken: megaRestoreToken,
      orderId: 'GPA.4400-0001-0001-00002',
      purchaseState: 'PURCHASED',
      packageName: GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
    });
    harness.ownedUnconsumed.set(refundedToken, {
      productId: 'swamp_gold_medium_300',
      purchaseToken: refundedToken,
      orderId: 'GPA.4400-0001-0001-00003',
      purchaseState: 'PURCHASED',
      packageName: GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
    });
    harness.ownedUnconsumed.set(voidedToken, {
      productId: 'swamp_gold_large_700',
      purchaseToken: voidedToken,
      orderId: 'GPA.4400-0001-0001-00004',
      purchaseState: 'PURCHASED',
      packageName: GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
    });
    harness.ownedUnconsumed.set(invalidToken, {
      productId: 'swamp_gold_mini_100',
      purchaseToken: invalidToken,
      purchaseState: 'PURCHASED',
      packageName: GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
    });

    const restored = await reconcileAndRestoreGooglePlayPurchases({
      isAndroidRuntime: true,
      bridge: harness.bridge,
      serverClient: serverClient2,
      wallet: reloadedWallet,
      ledger: reloadedLedger,
    });

    assert.equal(restored.ok, true);
    assert.equal(restored.checkedCount, 4);
    assert.equal(restored.creditedCount, 1);
    assert.equal(restored.rejectedCount, 3);
    assert.equal(restored.totalGoldAdded, 1500);
    assert.equal(restored.wallet.balance, 1600); // 100 + 1500 only!
    assert.equal(harness.consumedTokens.includes(megaRestoreToken), true);
    assert.equal(harness.consumedTokens.includes(refundedToken), false);
    assert.equal(harness.consumedTokens.includes(voidedToken), false);
    assert.equal(harness.consumedTokens.includes(invalidToken), false);

    // Check persisted statuses in client ledger
    const statuses = new Set(restored.ledger.records.map((r) => r.status));
    assert.equal(statuses.has('verified_credited'), true);
    assert.equal(statuses.has('refunded'), true);
    assert.equal(statuses.has('voided'), true);
    assert.equal(statuses.has('invalid'), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
