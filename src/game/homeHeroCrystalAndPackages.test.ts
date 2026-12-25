import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  createInitialPurchaseLedgerState,
  executeGooglePlayPurchaseFlow,
  GOOGLE_PLAY_CRYSTAL_PACKS,
  GOOGLE_PLAY_GOLD_PACKS,
  mergeCatalogWithStoreProducts,
  mergeCrystalStoreProducts,
  type BillingServerClient,
  type GooglePlayBillingNativeBridge,
  type GooglePlayProductId,
} from './googlePlayBilling';
import { createInitialGoldWallet } from './goldEconomy';
import { createInitialSwampCrystalWallet } from './crystalAndShopSystem';

const ROOT = process.cwd();

test('Closer home hero artwork and top-right controls assets exist and are wired in TitleHomeScreen', () => {
  const heroPath = path.join(ROOT, 'public/assets/home_hero_closeup_tall.jpg');
  const cleanHeroPath = path.join(ROOT, 'public/assets/home_hero_static_clean.jpg');
  const controlsPath = path.join(ROOT, 'public/assets/home_top_right_controls.png');
  assert.equal(fs.existsSync(heroPath), true, 'home_hero_closeup_tall.jpg must exist');
  assert.equal(fs.existsSync(cleanHeroPath), true, 'home_hero_static_clean.jpg must exist');
  assert.equal(fs.existsSync(controlsPath), true, 'home_top_right_controls.png must exist');

  const src = fs.readFileSync(path.join(ROOT, 'src/components/TitleHomeScreen.tsx'), 'utf8');
  assert.ok(src.includes("TITLE_SCREEN_HERO_CLOSEUP_SRC = '/assets/home_hero_closeup_tall.jpg'"));
  assert.ok(
    src.includes("TITLE_SCREEN_TOP_RIGHT_CONTROLS_SRC = '/assets/home_top_right_controls.png'")
  );
  assert.ok(src.includes('src={TITLE_SCREEN_HERO_STATIC_CLEAN_SRC}'));
  assert.ok(src.includes('data-testid="title-coins"'));
  assert.ok(src.includes('data-testid="title-crystals"'));
  assert.ok(src.includes('data-testid="title-add-coins-btn"'));
  assert.ok(src.includes('data-testid="title-add-crystals-btn"'));
});

test('Home Gold and Crystal buttons open the exact same Google Play modal with gold vs crystal initialSection', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
  assert.ok(appSrc.includes('onOpenHomeGoldPackages={() =>'));
  assert.ok(appSrc.includes("{ initialSection: 'gold' }"));
  assert.ok(appSrc.includes('onOpenHomeCrystalPackages={() =>'));
  assert.ok(appSrc.includes("{ initialSection: 'crystal' }"));
  assert.ok(appSrc.includes('crystalStoreProducts={crystalStoreProducts}'));
  assert.ok(appSrc.includes('initialSection={parentalGate.initialSection}'));
  assert.ok(appSrc.includes('onPurchaseGooglePlayCrystalPack='));

  const modalSrc = fs.readFileSync(path.join(ROOT, 'src/components/ParentalGateModal.tsx'), 'utf8');
  const goldSectionIdx = modalSrc.indexOf('data-testid="gp-gold-packages-section"');
  const crystalSectionIdx = modalSrc.indexOf('data-testid="gp-crystal-packages-section"');
  assert.ok(goldSectionIdx > 0, 'Gold packages section must exist inside ParentalGateModal');
  assert.ok(crystalSectionIdx > 0, 'Crystal packages section must exist inside ParentalGateModal');
  assert.ok(
    goldSectionIdx < crystalSectionIdx,
    'Crystal packages section must appear directly underneath Gold packages in the same modal'
  );
  assert.ok(modalSrc.includes("initialSection === 'crystal'"));
});

test('Existing Google Play Gold and Crystal pack catalogs preserve exact IDs, amounts, and prices', () => {
  assert.deepEqual(
    GOOGLE_PLAY_GOLD_PACKS.map((p) => [p.productId, p.goldAmount, p.defaultPriceLabel]),
    [
      ['swamp_gold_1000', 1000, '9,99 TL'],
      ['swamp_gold_3000', 3000, '24,99 TL'],
      ['swamp_gold_7000', 7000, '49,99 TL'],
      ['swamp_gold_15000', 15000, '99,99 TL'],
    ]
  );

  assert.deepEqual(
    GOOGLE_PLAY_CRYSTAL_PACKS.map((p) => [p.productId, p.crystalAmount, p.defaultPriceLabel]),
    [
      ['swamp_diamond_50', 50, '39,99 TL'],
      ['swamp_diamond_120', 120, '74,99 TL'],
      ['swamp_diamond_280', 280, '149,99 TL'],
      ['swamp_diamond_600', 600, '299,99 TL'],
    ]
  );
});

test('Google Play billing strictly separates Gold and Crystal credits and rejects canceled/duplicate purchases', async () => {
  const goldProducts = mergeCatalogWithStoreProducts(
    [
      {
        productId: 'swamp_gold_1000',
        formattedPrice: '₺9,99',
        priceCurrencyCode: 'TRY',
        priceAmountMicros: 9990000,
      },
    ],
    true
  );
  const crystalProducts = mergeCrystalStoreProducts(
    [
      {
        productId: 'swamp_diamond_50',
        formattedPrice: '₺39,99',
        priceCurrencyCode: 'TRY',
        priceAmountMicros: 39990000,
      },
    ],
    true
  );

  const goldProd = goldProducts.find((p) => p.productId === 'swamp_gold_1000')!;
  const crystalProd = crystalProducts.find((p) => p.productId === 'swamp_diamond_50')!;

  let nextPurchaseOutcome: 'purchased' | 'canceled' = 'purchased';
  let tokenCounter = 1;
  let fixedToken: string | null = null;

  const mockBridge: GooglePlayBillingNativeBridge = {
    async getBillingAvailability() {
      return { available: true, billingLibraryVersion: '7.0.0', packageName: 'com.swampghost.game' };
    },
    async queryProducts() {
      return { products: [] };
    },
    async launchPurchase({ productId }: { productId: string }) {
      if (nextPurchaseOutcome === 'canceled') {
        return { outcome: 'canceled', responseCode: 1, debugMessage: 'User canceled' };
      }
      const token = fixedToken ?? `token_gp_000${tokenCounter++}`;
      return {
        outcome: 'purchased',
        responseCode: 0,
        purchase: {
          productId,
          purchaseToken: token,
          orderId: `GPA.${token}`,
          purchaseState: 'PURCHASED',
          packageName: 'com.swampghost.game',
        },
      };
    },
    async queryPurchases() {
      return { purchases: [] };
    },
    async consumePurchase() {
      return { consumed: true, responseCode: 0 };
    },
    async acknowledgePurchase() {
      return { acknowledged: true, responseCode: 0 };
    },
  };

  const mockServer: BillingServerClient = {
    async getStatus() {
      return {
        ok: true,
        verificationConfigured: true,
        packageName: 'com.swampghost.game',
        mode: 'google_play_developer_api',
        message: 'OK',
      };
    },
    async verifyPurchase(req) {
      if (req.productId === 'swamp_gold_1000') {
        return {
          ok: true,
          status: 'verified',
          goldGranted: 1000,
          crystalsGranted: 0,
          alreadyGranted: false,
          productId: req.productId as GooglePlayProductId,
          orderId: req.orderId ?? undefined,
          transactionKey: `tx_${req.purchaseToken}`,
          shouldConsume: true,
          message: 'Doğrulandı',
        };
      }
      return {
        ok: true,
        status: 'verified',
        goldGranted: 0,
        crystalsGranted: 50,
        alreadyGranted: false,
        productId: req.productId as GooglePlayProductId,
        orderId: req.orderId ?? undefined,
        transactionKey: `tx_${req.purchaseToken}`,
        shouldConsume: true,
        message: 'Doğrulandı',
      };
    },
  };

  let goldWallet = createInitialGoldWallet(240);
  let crystalWallet = createInitialSwampCrystalWallet(0);
  let ledger = createInitialPurchaseLedgerState();

  // 1. Gold pack credits ONLY Gold
  const goldRes = await executeGooglePlayPurchaseFlow({
    productId: 'swamp_gold_1000',
    storeProduct: goldProd,
    isAndroidRuntime: true,
    bridge: mockBridge,
    serverClient: mockServer,
    wallet: goldWallet,
    crystalWallet,
    ledger,
    isAdminTest: false,
    playerUid: 'test_player',
  });
  assert.equal(goldRes.ok, true);
  assert.equal(goldRes.wallet.balance, goldWallet.balance + 1000);
  assert.equal(goldRes.crystalWallet?.balance, crystalWallet.balance);
  goldWallet = goldRes.wallet;
  crystalWallet = goldRes.crystalWallet ?? crystalWallet;
  ledger = goldRes.ledger;

  // 2. Crystal pack credits ONLY Crystals
  fixedToken = 'tok_crystal_once';
  const crystalRes = await executeGooglePlayPurchaseFlow({
    productId: 'swamp_diamond_50',
    storeProduct: crystalProd,
    isAndroidRuntime: true,
    bridge: mockBridge,
    serverClient: mockServer,
    wallet: goldWallet,
    crystalWallet,
    ledger,
    isAdminTest: false,
    playerUid: 'test_player',
  });
  assert.equal(crystalRes.ok, true);
  assert.equal(crystalRes.wallet.balance, goldWallet.balance);
  assert.equal(crystalRes.crystalWallet?.balance, crystalWallet.balance + 50);
  goldWallet = crystalRes.wallet;
  crystalWallet = crystalRes.crystalWallet ?? crystalWallet;
  ledger = crystalRes.ledger;

  // 3. Duplicate token must NEVER double-credit Crystals
  const dupRes = await executeGooglePlayPurchaseFlow({
    productId: 'swamp_diamond_50',
    storeProduct: crystalProd,
    isAndroidRuntime: true,
    bridge: mockBridge,
    serverClient: mockServer,
    wallet: goldWallet,
    crystalWallet,
    ledger,
    isAdminTest: false,
    playerUid: 'test_player',
  });
  assert.equal(dupRes.crystalWallet?.balance, crystalWallet.balance);
  assert.equal(dupRes.wallet.balance, goldWallet.balance);

  // 4. Canceled purchase alters NEITHER balance
  fixedToken = null;
  nextPurchaseOutcome = 'canceled';
  const cancelRes = await executeGooglePlayPurchaseFlow({
    productId: 'swamp_diamond_50',
    storeProduct: crystalProd,
    isAndroidRuntime: true,
    bridge: mockBridge,
    serverClient: mockServer,
    wallet: goldWallet,
    crystalWallet,
    ledger,
    isAdminTest: false,
    playerUid: 'test_player',
  });
  assert.equal(cancelRes.status, 'canceled');
  assert.equal(cancelRes.wallet.balance, goldWallet.balance);
  assert.equal(cancelRes.crystalWallet?.balance, crystalWallet.balance);
});
