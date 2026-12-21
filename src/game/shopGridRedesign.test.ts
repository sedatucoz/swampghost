import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ABILITY_IDS, ABILITY_DEFINITIONS } from './abilities';
import {
  SHOP_CHEST_OFFERS,
  createInitialSwampCrystalWallet,
  getDailyDealsSnapshot,
  getMagicItemPackOptions,
  getSpecialOffersCatalog,
  purchaseDailyMixedDeal,
  claimDailyFreeGiftDeal,
  purchaseShopChestMultiBuy,
  openPremiumShopChest,
} from './crystalAndShopSystem';
import {
  CATALOG_HELPER_IDS,
  DRAGON_HELPER_ID,
  getSortedCatalogHelpers,
} from './economyConfig';
import {
  createInitialGoldWallet,
  purchaseAbilityPack,
  purchaseCatalogItem,
  toggleEquipShopItem,
  upgradeOwnedHelper,
} from './goldEconomy';
import { getShopCatalogByCategory } from './shopCatalog';

const ROOT = process.cwd();

function readSource(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('Opportunities screen matches reference layout with unified 3x3 grid and all 9 offers + Collector Seal', () => {
  const shopSrc = readSource('src/components/GhostShopModal.tsx');

  // Reference heading, UTC subtitle, countdown, and sub-headers
  assert.ok(shopSrc.includes('Günün Bataklık Fırsatları'), 'Opportunities header must match reference');
  assert.ok(shopSrc.includes('Karışık Altın &amp; Kristal Fırsatları'), 'Sub-header must match reference');
  assert.ok(shopSrc.includes('Tekli Günlük İndirim'), 'Right sub-header must match reference');
  assert.ok(shopSrc.includes('KRİSTAL FIRSATI'), 'Crystal deal card label must match reference');
  assert.ok(shopSrc.includes('ALTIN FIRSATI'), 'Gold deal card label must match reference');

  // Unified 3x3 grid container
  assert.ok(shopSrc.includes('data-testid="opportunities-3x3-grid"'));
  const gridIdx = shopSrc.indexOf('data-testid="opportunities-3x3-grid"');
  const gridTag = shopSrc.slice(gridIdx, gridIdx + 120);
  assert.ok(gridTag.includes('grid-cols-3'), 'Opportunities grid must be 3 columns');

  // Verify data sources populate exactly 9 cards (3 mixed + 3 daily slots + 3 timed weekly offers)
  const fixedNow = Date.UTC(2026, 4, 20, 12, 0, 0);
  const deals = getDailyDealsSnapshot(createInitialSwampCrystalWallet(), fixedNow);
  assert.equal(deals.mixedOffers.length, 3, 'Expected 3 daily mixed offers');
  const timedOffers = getSpecialOffersCatalog(fixedNow).filter((o) => o.category !== 'collection_item');
  const collectorOffers = getSpecialOffersCatalog(fixedNow).filter((o) => o.category === 'collection_item');
  assert.equal(timedOffers.length, 3, 'Expected 3 timed weekly offers to complete the 3x3 grid');
  assert.equal(collectorOffers.length, 1, 'Permanent collector seal preserved below grid');
});

test('Items and Chests screens both use the unified 3x3 grid design system', () => {
  const shopSrc = readSource('src/components/GhostShopModal.tsx');

  // Items 3x3 grid
  const itemsGridIdx = shopSrc.indexOf('data-testid="items-3x3-grid"');
  assert.ok(itemsGridIdx > 0, 'Items 3x3 grid must exist');
  assert.ok(
    shopSrc.slice(itemsGridIdx, itemsGridIdx + 120).includes('grid-cols-3'),
    'Items grid must use grid-cols-3'
  );

  // Chests 3x3 grid
  const chestsGridIdx = shopSrc.indexOf('data-testid="chests-3x3-grid"');
  assert.ok(chestsGridIdx > 0, 'Chests 3x3 grid must exist');
  assert.ok(
    shopSrc.slice(chestsGridIdx, chestsGridIdx + 120).includes('grid-cols-3'),
    'Chests grid must use grid-cols-3'
  );

  // Full-width drop rate drawer preserved cleanly outside narrow card columns
  assert.ok(shopSrc.includes('data-testid={`shop-chest-rates-${openRatesChest}`}'));
  assert.ok(shopSrc.includes('data-testid="shop-open-all-chests-btn"'));

  // Economy catalog intact
  assert.equal(ABILITY_IDS.length, 5, 'All 5 magic items must remain available');
  assert.equal(SHOP_CHEST_OFFERS.length, 4, 'All 4 shop chest offers must remain available');
  for (const abilityId of ABILITY_IDS) {
    const packs = getMagicItemPackOptions(abilityId);
    assert.equal(packs.length, 1);
    assert.equal(packs[0].packSize, 1);
    assert.equal(packs[0].goldPrice, ABILITY_DEFINITIONS[abilityId].price);
  }
});

test('Special Ghosts screen uses a clean 4x4 grid layout with all 19 ghosts and full detail modals', () => {
  const shopSrc = readSource('src/components/GhostShopModal.tsx');
  const modalsSrc = readSource('src/components/ShopSpecialGhostModals.tsx');
  const evoModalSrc = readSource('src/components/HelperEvolutionDetailModal.tsx');

  // 4x4 grid container + filter pills
  const gridIdx = shopSrc.indexOf('data-testid="special-ghosts-4x4-grid"');
  assert.ok(gridIdx > 0, 'Special Ghosts 4x4 grid must exist');
  assert.ok(
    shopSrc.slice(gridIdx, gridIdx + 120).includes('grid-cols-4'),
    'Special Ghosts grid must use grid-cols-4'
  );

  assert.ok(shopSrc.includes('data-testid={`special-ghosts-filter-${f.id}`}'));
  assert.ok(shopSrc.includes("id: 'featured'"));
  assert.ok(shopSrc.includes("id: 'classic'"));
  assert.ok(shopSrc.includes('data-testid="permanent-extra-life-card"'));

  // All 19 ghosts accounted for: Phoenix (1) + Dragon (1) + 11 Basic/Advanced Catalog (11) + 6 Classic (6) = 19
  const nonDragonCatalog = getSortedCatalogHelpers().filter((h) => h.id !== DRAGON_HELPER_ID);
  const classicHelpers = getShopCatalogByCategory('helper');
  assert.equal(CATALOG_HELPER_IDS.length, 12);
  assert.equal(nonDragonCatalog.length, 11);
  assert.equal(classicHelpers.length, 6);
  assert.equal(1 + 1 + nonDragonCatalog.length + classicHelpers.length, 19);

  // Detail modals exist and preserve Dragon purchase restore
  assert.ok(modalsSrc.includes('data-testid="phoenix-detail-modal"'));
  assert.ok(modalsSrc.includes('data-testid="classic-helper-detail-modal"'));
  assert.ok(modalsSrc.includes('data-testid="locked-helper-info-modal"'));
  assert.ok(evoModalSrc.includes('data-testid="shop-dragon-restore-btn"'));

  // Zero Elmas wording in new modal file
  const strippedModals = modalsSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.ok(!/elmas/i.test(strippedModals), 'ShopSpecialGhostModals must use Kristal, never Elmas');
});

test('Core shop economy flows (items, chests, daily deals, helpers) remain 100% functional', () => {
  const fixedNow = Date.UTC(2026, 4, 20, 12, 0, 0);

  // 1. Magic item purchase
  let goldWallet = { ...createInitialGoldWallet(), balance: 50000 };
  const testAbilityId = ABILITY_IDS[0];
  const beforeStock = goldWallet.abilityCharges[testAbilityId] ?? 0;
  const testAbilityPrice = ABILITY_DEFINITIONS[testAbilityId].price;
  const buyRes = purchaseAbilityPack(goldWallet, testAbilityId, 1, testAbilityPrice);
  assert.equal(buyRes.ok, true);
  goldWallet = buyRes.wallet;
  assert.equal(goldWallet.abilityCharges[testAbilityId], beforeStock + 1);

  // 2. Daily free gift & mixed deal purchase
  let crystalWallet = { ...createInitialSwampCrystalWallet(), balance: 500 };
  const giftRes = claimDailyFreeGiftDeal(crystalWallet, goldWallet, { trustedNowMs: fixedNow });
  assert.equal(giftRes.ok, true);
  goldWallet = giftRes.nextGoldWallet;
  crystalWallet = giftRes.nextCrystalWallet;

  const snapshot = getDailyDealsSnapshot(crystalWallet, fixedNow);
  const mixedRes = purchaseDailyMixedDeal(
    crystalWallet,
    goldWallet,
    snapshot.mixedOffers[0].id,
    1,
    { trustedNowMs: fixedNow }
  );
  assert.equal(mixedRes.ok, true);
  goldWallet = mixedRes.nextGoldWallet;
  crystalWallet = mixedRes.nextCrystalWallet;

  // 3. Premium crystal chest purchase & opening
  const chestBuy = purchaseShopChestMultiBuy(goldWallet, crystalWallet, 'rare_item', 1, {
    playerMaxLevel: 20,
    unlockedDifficulties: ['easy', 'normal', 'hard'],
    timestampMs: fixedNow,
  });
  assert.equal(chestBuy.ok, true);
  goldWallet = chestBuy.nextGoldWallet;
  crystalWallet = chestBuy.nextCrystalWallet;
  assert.equal(crystalWallet.premiumChests.rare_item, 1);

  const chestOpen = openPremiumShopChest(crystalWallet, goldWallet, 'rare_item');
  assert.equal(chestOpen.ok, true);
  assert.equal(chestOpen.nextCrystalWallet.premiumChests.rare_item, 0);

  // 4. Classic helper purchase, equip, and upgrade
  const classicHelpers = getShopCatalogByCategory('helper');
  const firstClassic = classicHelpers[0];
  const helperBuy = purchaseCatalogItem(goldWallet, firstClassic.id, { persist: false });
  assert.equal(helperBuy.ok, true);
  goldWallet = helperBuy.wallet;
  assert.equal(goldWallet.equippedHelperId, firstClassic.id);

  const unequipRes = toggleEquipShopItem(goldWallet, firstClassic.id, { persist: false });
  assert.equal(unequipRes.ok, true);
  assert.equal(unequipRes.wallet.equippedHelperId, null);

  const equipRes = toggleEquipShopItem(unequipRes.wallet, firstClassic.id, { persist: false });
  assert.equal(equipRes.ok, true);
  goldWallet = equipRes.wallet;
  assert.equal(goldWallet.equippedHelperId, firstClassic.id);

  const upgRes = upgradeOwnedHelper(goldWallet, firstClassic.id, { persist: false });
  assert.equal(upgRes.ok, true);
  assert.equal(upgRes.wallet.helperLevels[firstClassic.id], 2);
});
