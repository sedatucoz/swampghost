import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CATALOG_HELPER_IDS,
  DRAGON_EVOLUTION_STAGES,
  DRAGON_HELPER_ID,
  DRAGON_STARTER_PACK_CONFIG,
  HELPER_UPGRADE_GOLD_MULTIPLIER,
  PROPOSED_HELPER_UPGRADE_COSTS,
  getProposedHelperUpgradeCost,
} from './economyConfig';
import { getHelperUpgradeCost } from './shopCatalog';

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('Requirement 3: All 11 non-Dragon catalog helper Gold upgrade costs increased exactly 1.5x while Crystal & Dragon costs remain unchanged', () => {
  assert.equal(HELPER_UPGRADE_GOLD_MULTIPLIER, 1.5);

  const expectedTable: Record<
    string,
    readonly [
      readonly [number, number],
      readonly [number, number],
      readonly [number, number],
      readonly [number, number],
    ]
  > = {
    helper_mushroom: [[2250, 0], [4500, 0], [6750, 20], [11250, 45]],
    helper_candle: [[2250, 0], [4500, 0], [6750, 20], [11250, 45]],
    helper_pirate: [[2625, 0], [5250, 0], [7500, 25], [12750, 50]],
    helper_slime: [[2625, 0], [5250, 0], [7500, 25], [12750, 50]],
    helper_detective: [[3000, 0], [6000, 0], [8250, 30], [14250, 60]],
    helper_pumpkin: [[3000, 0], [6000, 0], [8250, 30], [14250, 60]],
    helper_spark: [[3750, 0], [7500, 0], [11250, 40], [18000, 80]],
    helper_machinist: [[3750, 0], [7500, 0], [11250, 40], [18000, 80]],
    helper_frost: [[4500, 0], [9000, 0], [13500, 50], [21750, 100]],
    helper_shadow: [[4500, 0], [9000, 0], [13500, 50], [21750, 100]],
    helper_electric: [[5250, 0], [10500, 0], [15750, 65], [25500, 125]],
  };

  const nonDragonIds = CATALOG_HELPER_IDS.filter((id) => id !== DRAGON_HELPER_ID);
  assert.equal(nonDragonIds.length, 11);

  for (const id of nonDragonIds) {
    const expected = expectedTable[id];
    assert.ok(expected, `Missing expected 1.5x table entry for ${id}`);
    for (const lv of [1, 2, 3, 4] as const) {
      const cost = getProposedHelperUpgradeCost(id, lv);
      assert.ok(cost, `Missing cost for ${id} level ${lv}`);
      assert.equal(cost.gold, expected[lv - 1][0], `${id} Lv${lv}->${lv + 1} gold`);
      assert.equal(cost.crystal, expected[lv - 1][1], `${id} Lv${lv}->${lv + 1} crystal unchanged`);
      assert.equal(Number.isInteger(cost.gold), true);
    }
    assert.ok(PROPOSED_HELPER_UPGRADE_COSTS[id]);
  }

  // Dragon real-money pricing untouched
  assert.equal(DRAGON_STARTER_PACK_CONFIG.defaultTargetPriceTry, '249,99 TL');
  assert.equal(Object.keys(DRAGON_EVOLUTION_STAGES).length, 5);
  assert.equal(getProposedHelperUpgradeCost(DRAGON_HELPER_ID, 1), null);

  // Legacy helper Gold upgrade cost also 1.5x rounded integer
  assert.equal(getHelperUpgradeCost('helper_basic', 1), 113);
  assert.equal(getHelperUpgradeCost('helper_basic', 2), 180);
  assert.equal(getHelperUpgradeCost('helper_basic', 3), 263);
  assert.equal(getHelperUpgradeCost('helper_basic', 4), 375);
});

test('Requirement 1 & 2: 4 special offer categories live ONLY in Fırsatlar and locked helpers cannot open upgrade detail modal', () => {
  const shopSrc = readSrc('src/components/GhostShopModal.tsx');

  // Verify specialOffers.map appears exactly once, inside daily_deals (before crystals/special_offers)
  const specialOfferMatches = shopSrc.match(/specialOffers\.map\(/g) ?? [];
  assert.equal(specialOfferMatches.length, 1, 'specialOffers must render in exactly one tab (zero duplication)');

  const dailyDealsIdx = shopSrc.indexOf("activeTab === 'daily_deals'");
  const specialOffersRenderIdx = shopSrc.indexOf('specialOffers.map(');
  const crystalsTabIdx = shopSrc.indexOf("activeTab === 'crystals'");
  const specialOffersTabIdx = shopSrc.indexOf("activeTab === 'special_offers'");

  assert.ok(dailyDealsIdx > 0 && specialOffersRenderIdx > dailyDealsIdx, 'specialOffers must be inside daily_deals');
  assert.ok(specialOffersRenderIdx < crystalsTabIdx, 'specialOffers must finish before crystals tab');
  assert.ok(specialOffersRenderIdx < specialOffersTabIdx, 'specialOffers must not be in special_offers tab');

  // Verify locked helpers cannot open detail modal
  assert.ok(shopSrc.includes('disabled={isSilhouetteLocked}'));
  assert.ok(shopSrc.includes('if (isSilhouetteLocked) return;'));
  assert.ok(shopSrc.includes('if (!isInspectedDragon && !permUnlocked) return null;'));
  assert.ok(shopSrc.includes('singleTabOnly'));
});

test('Requirement 4 & 5: Profile Ghost Collection removes difficulty filter buttons and hides Görevler/Başarımlar/Sandıklar tabs', () => {
  const progSrc = readSrc('src/components/ProgressionHubModal.tsx');

  assert.equal(progSrc.includes('collection-filter-all'), false, 'Difficulty filter Tümü must be removed');
  assert.equal(progSrc.includes('collection-filter-${diffId}'), false, 'Difficulty filter buttons must be removed');
  assert.ok(progSrc.includes('singleSectionMode'), 'ProgressionHubModal must support singleSectionMode');
  assert.ok(progSrc.includes('{!effectiveSingleSection && ('), '4-tab bar must hide in Profile and direct single-section views');
});

test('Requirement 6: SmartTutorialGuideModal renders a single-view tabless story-driven OYNANIŞ REHBERİ grounded in real code constants', () => {
  const guideSrc = readSrc('src/components/SmartTutorialGuideModal.tsx');
  assert.equal(guideSrc.includes('role="tablist"'), false, 'Guide must have zero tab bar');
  assert.equal(guideSrc.includes('formatDifficultyMultiplier'), false, 'Guide must NOT display score multipliers');
  assert.ok(guideSrc.includes('OYNANIŞ REHBERİ'));
  assert.ok(guideSrc.includes('Bataklığın derinliklerinde yaşayan hayaletler'));
  for (const sectionId of [
    'story',
    'ghosts',
    'bosses',
    'helpers',
    'items',
    'economy',
    'progression',
    'difficulties',
  ]) {
    assert.ok(
      guideSrc.includes(`guide-section-${sectionId}`),
      `Guide modal must include single-view section: ${sectionId}`
    );
  }
  assert.ok(guideSrc.includes('DIFFICULTY_PROFILES'));
  assert.ok(guideSrc.includes('SMART_TUTORIAL_CATALOG'));
  assert.ok(guideSrc.includes('PROPOSED_HELPER_UPGRADE_COSTS'));
  assert.ok(guideSrc.includes('ABILITY_DEFINITIONS'));
  assert.ok(guideSrc.includes('SHOP_CHEST_OFFERS'));
  assert.ok(guideSrc.includes('ACHIEVEMENT_CATALOG'));
  assert.ok(guideSrc.includes('getHelperSpritePath'));
});

test('Requirement 7 & 8: Home dock direct routing and new branded Home Screen artwork with exact SWAMP GHOST logo', () => {
  const appSrc = readSrc('src/App.tsx');
  assert.ok(appSrc.includes("onOpenShop={() => handleOpenShop('crystals', { singleTabOnly: false })}"));
  assert.ok(appSrc.includes("onOpenDeals={() => handleOpenShop('daily_deals', { singleTabOnly: true })}"));
  assert.ok(appSrc.includes("onOpenQuests={() => handleOpenProgression('quests', { singleSectionMode: 'quests' })}"));
  assert.ok(appSrc.includes("onOpenChests={() => handleOpenProgression('chests', { singleSectionMode: 'chests' })}"));
  assert.ok(appSrc.includes("singleSectionMode: 'collection'"));

  const homeSrc = readSrc('src/components/TitleHomeScreen.tsx');
  assert.ok(homeSrc.includes('/assets/home_new_branded_base.jpg'));
  assert.ok(homeSrc.includes('/assets/home_new_hero_wide.jpg'));
  assert.ok(homeSrc.includes('/assets/swamp_ghost_logo_exact.png'));

  for (const assetRel of [
    'public/assets/home_new_branded_base.jpg',
    'public/assets/home_new_hero_wide.jpg',
    'public/assets/swamp_ghost_logo_exact.png',
  ]) {
    const stat = fs.statSync(path.join(ROOT, assetRel));
    assert.ok(stat.size > 10_000, `Asset ${assetRel} must be a valid non-empty image`);
  }
});
