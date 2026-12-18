import assert from 'node:assert/strict';
import test from 'node:test';
import { DIFFICULTY_ORDER } from './difficulty';
import {
  applyLevelCompletionGold,
  calculateBossDefeatGold,
  calculateLevelClearGold,
  calculateLevelMilestoneGold,
  claimDailyLoginReward,
  createInitialGoldWallet,
  creditGoldToWallet,
  GOLD_WALLET_STORAGE_KEY,
  isShopItemEquipped,
  loadGoldWallet,
  purchaseCatalogItem,
  reconcileWalletWithExternalBalance,
  saveGoldWallet,
  simulateAllDifficultiesEconomyL1To20,
  toggleEquipShopItem,
  upgradeOwnedHelper,
  type WalletStorageLike,
} from './goldEconomy';
import { calculateGhostCatchRewards, rollCaptureDrops } from './rewards';
import {
  getHelperLevelSpec,
  getHelperUpgradeCost,
  getShopCatalogByCategory,
  getShopCatalogItem,
  HELPER_GHOST_PRICES,
  HELPER_MAX_LEVEL,
  SHOP_CATALOG,
  SHOP_RARITY_META,
} from './shopCatalog';

function createMemoryStorage(failWrites = false): WalletStorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      if (failWrites) throw new Error('Simulated storage write failure');
      data.set(key, value);
    },
  };
}

test('Stage 5A: Shared gold wallet preserves existing coins across difficulties & isolates Admin tests', () => {
  const storage = createMemoryStorage();

  // Existing player with 120 legacy coins -> never lost or reset on first wallet load
  const loaded = loadGoldWallet(120, storage);
  assert.equal(loaded.balance, 120);
  assert.equal(loaded.totalEarned, 120);
  assert.equal(loaded.totalSpent, 0);

  // Earn gold on Bebek, then earn gold on Usta -> accumulates in ONE shared wallet
  const bebekRes = applyLevelCompletionGold(loaded, {
    completionId: 'r1:L1:1',
    difficulty: 'very_easy',
    level: 1,
    starsEarned: 3,
    gameplayCoins: 4,
    isBoss: false,
  });
  assert.equal(bebekRes.gameplayCoins, 4);
  assert.equal(bebekRes.levelClearBonus, 1); // Map1 3★ Bebek (50% rebalanced) = 1
  assert.equal(bebekRes.wallet.balance, 125);

  const ustaRes = applyLevelCompletionGold(bebekRes.wallet, {
    completionId: 'r2:L1:1',
    difficulty: 'master',
    level: 1,
    starsEarned: 3,
    gameplayCoins: 3,
    isBoss: false,
  });
  assert.equal(ustaRes.levelClearBonus, 3); // Map1 3★ Usta (round(2 * 2.68 * 0.5)) = 3
  assert.equal(ustaRes.wallet.balance, 131);

  // Persist and reload -> balance & history intact
  saveGoldWallet(ustaRes.wallet, storage);
  const reloaded = loadGoldWallet(0, storage);
  assert.equal(reloaded.balance, 131);
  assert.equal(reloaded.totalEarned, 131);

  // Admin test mode MUST NEVER alter real balance, history, or claims
  const adminEarn = creditGoldToWallet(reloaded, {
    amount: 500,
    source: 'boss_reward',
    isAdminTest: true,
  });
  assert.equal(adminEarn.ok, false);
  assert.equal(adminEarn.blockedByAdmin, true);
  assert.equal(adminEarn.wallet.balance, 131);

  const adminLevel = applyLevelCompletionGold(reloaded, {
    completionId: 'admin:L10:1',
    difficulty: 'master',
    level: 10,
    starsEarned: 3,
    gameplayCoins: 20,
    isBoss: true,
    isAdminTest: true,
  });
  assert.equal(adminLevel.totalAdded, 0);
  assert.equal(adminLevel.wallet.balance, 131);

  const adminBuy = purchaseCatalogItem(reloaded, 'helper_basic', {
    isAdminTest: true,
    storage,
  });
  assert.equal(adminBuy.ok, false);
  assert.equal(adminBuy.code, 'ADMIN_TEST_BLOCKED');
  assert.equal(adminBuy.wallet.balance, 131);
  assert.equal(adminBuy.wallet.ownedItemIds.length, 0);
});

test('Stage 5B: All 8 gold sources work cleanly, never stack/inflate, and helper auto-catches yield 0 gold', () => {
  // 1) Helper ghost auto-catch NEVER produces direct coins or gold drops (even on Wealthy Ghost!)
  const helperWealthy = calculateGhostCatchRewards('wealthy', () => 0.01, 'master', 20, {
    isHelperAutoCatch: true,
  });
  assert.equal(helperWealthy.coins, 0, 'Helper auto-catch must NEVER award Wealthy Ghost coins');
  assert.ok(helperWealthy.xp > 0, 'Helper auto-catch still preserves EXP calculation');

  const helperDrop = rollCaptureDrops('rare', 20, () => 0.0001, 'rare_special', {
    isHelperAutoCatch: true,
  });
  assert.equal(helperDrop.spawnGold, false, 'Helper auto-catch must NEVER spawn gold drops');
  assert.equal(helperDrop.goldAmount, 0);

  // Normal player catch still awards rebalanced Wealthy coins (0-2, weighted EV 0.60)
  const playerWealthy = calculateGhostCatchRewards('wealthy', () => 0.75, 'very_easy', 0);
  assert.ok(playerWealthy.coins >= 1 && playerWealthy.coins <= 2);

  // 2) Boss level rewards do NOT stack with regular level-clear rewards (50% rebalanced)
  assert.equal(calculateLevelClearGold(10, 3, 'very_easy', 0), 0);
  assert.equal(calculateLevelClearGold(20, 3, 'master', 0), 0);
  assert.equal(calculateBossDefeatGold(10, 'very_easy', true), 8);
  assert.equal(calculateBossDefeatGold(20, 'very_easy', true), 14);

  // 3) Replaying an already 3-star regular level grants 0 level-clear gold (anti-farming)
  let wallet = createInitialGoldWallet(0);
  const firstL11 = applyLevelCompletionGold(wallet, {
    completionId: 'c1',
    difficulty: 'very_easy',
    level: 11,
    starsEarned: 2,
    gameplayCoins: 0,
    isBoss: false,
  });
  assert.equal(firstL11.levelClearBonus, 1); // 2★ Map2 Bebek (round(2 * 0.5)) = 1

  // Replay with SAME 2 stars -> 0 bonus
  const replaySame = applyLevelCompletionGold(firstL11.wallet, {
    completionId: 'c2',
    difficulty: 'very_easy',
    level: 11,
    starsEarned: 2,
    gameplayCoins: 0,
    isBoss: false,
  });
  assert.equal(replaySame.levelClearBonus, 0);

  // Replay upgrading 2★ -> 3★ -> grants ONLY the +1 star delta (2 - 1 = 1)
  const replayUpgrade = applyLevelCompletionGold(replaySame.wallet, {
    completionId: 'c3',
    difficulty: 'very_easy',
    level: 11,
    starsEarned: 3,
    gameplayCoins: 0,
    isBoss: false,
  });
  assert.equal(replayUpgrade.levelClearBonus, 1);

  // Same completionId cannot apply twice
  const dup = applyLevelCompletionGold(replayUpgrade.wallet, {
    completionId: 'c3',
    difficulty: 'very_easy',
    level: 11,
    starsEarned: 3,
    gameplayCoins: 10,
    isBoss: false,
  });
  assert.equal(dup.totalAdded, 0);

  // 4) Daily login, daily quest, achievement, treasure chest, and milestone are all supported & idempotent (50% rebalanced)
  wallet = replayUpgrade.wallet;
  const dl1 = claimDailyLoginReward(wallet, '2026-12-06');
  assert.equal(dl1.ok, true);
  assert.equal(dl1.rewardGold, 3);
  const dlDup = claimDailyLoginReward(dl1.wallet, '2026-12-06');
  assert.equal(dlDup.ok, false);
  assert.equal(dlDup.alreadyClaimed, true);

  // Consecutive day 2 advances streak to 2 (+3 gold)
  const dl2 = claimDailyLoginReward(dl1.wallet, '2026-12-07');
  assert.equal(dl2.ok, true);
  assert.equal(dl2.streakDay, 2);
  assert.equal(dl2.rewardGold, 3);

  // Daily quest, achievement, and treasure chest credit cleanly with idempotency
  const dq = creditGoldToWallet(dl2.wallet, {
    amount: 4,
    source: 'daily_quest',
    idempotencyKey: 'dq:2026-12-07:catch_50',
  });
  assert.equal(dq.ok, true);
  const ach = creditGoldToWallet(dq.wallet, {
    amount: 10,
    source: 'achievement',
    idempotencyKey: 'ach:first_boss',
  });
  assert.equal(ach.ok, true);
  const chest = creditGoldToWallet(ach.wallet, {
    amount: 3,
    source: 'treasure_chest',
    idempotencyKey: 'chest:map1_normal',
  });
  assert.equal(chest.ok, true);
  assert.equal(
    chest.wallet.balance,
    2 + 3 + 3 + 4 + 10 + 3
  );
  // Milestone L5 Bebek = 3, L20 Usta = round(11 * 2.68) = 29
  assert.equal(calculateLevelMilestoneGold(5, 'very_easy'), 3);
  assert.equal(calculateLevelMilestoneGold(20, 'master'), 29);
});

test('Stage 5C: 5-Difficulty Level 1–20 rebalanced gold economy rises smoothly without extreme cliff', () => {
  const sims = simulateAllDifficultiesEconomyL1To20(2);
  assert.equal(sims.length, DIFFICULTY_ORDER.length);

  for (let i = 0; i < sims.length; i++) {
    const s = sims[i];
    assert.ok(
      s.canAffordStarterHelper,
      `${s.label} must afford Basit Hayalet (100 gold) by Level 20 (got ${s.totalGoldL1To20})`
    );
    assert.ok(
      s.canAffordStarterPlusAccessory,
      `${s.label} must afford Basit Hayalet + abilities/effect by Level 20 (got ${s.totalGoldL1To20})`
    );
    // Long-term top-tier helpers (Kraliyet 1,000 / Doğa 2,000 / Kozmik 4,000) remain true long-term goals (no inflation)
    assert.ok(
      s.totalGoldL1To20 < HELPER_GHOST_PRICES.helper_royal,
      `${s.label} single L1-20 run (${s.totalGoldL1To20}) must stay non-inflationary (< 1,000)`
    );
    if (i > 0) {
      assert.ok(
        s.totalGoldL1To20 > sims[i - 1].totalGoldL1To20,
        `Higher difficulty (${s.label}: ${s.totalGoldL1To20}) must earn proportionally more than ${sims[i - 1].label} (${sims[i - 1].totalGoldL1To20})`
      );
    }
  }

  // Rebalanced Bebek -> Usta spread must be fair & controlled (~15%..35%, no 3x cliff)
  const bebekTotal = sims[0].totalGoldL1To20;
  const ustaTotal = sims[sims.length - 1].totalGoldL1To20;
  const spreadRatio = ustaTotal / bebekTotal;
  assert.ok(
    spreadRatio >= 1.15 && spreadRatio <= 1.35,
    `Expected fair Bebek->Usta ratio in [1.15, 1.35], got ${spreadRatio.toFixed(3)} (${bebekTotal} -> ${ustaTotal})`
  );
});

test('Stage 5D & 5E: Central 3-category catalog has exact 6 helpers, 5 abilities, and 5 effects (0 accessories)', () => {
  assert.equal(getShopCatalogItem('helper_basic')?.price, 100);
  assert.equal(getShopCatalogItem('helper_explorer')?.price, 250);
  assert.equal(getShopCatalogItem('helper_mage')?.price, 500);
  assert.equal(getShopCatalogItem('helper_royal')?.price, 1000);
  assert.equal(getShopCatalogItem('helper_nature')?.price, 2000);
  assert.equal(getShopCatalogItem('helper_cosmic')?.price, 4000);

  const helpers = getShopCatalogByCategory('helper');
  const abilities = getShopCatalogByCategory('ability');
  const effects = getShopCatalogByCategory('effect');
  assert.equal(helpers.length, 6);
  assert.equal(abilities.length, 5);
  assert.equal(effects.length, 5);
  assert.equal(SHOP_CATALOG.length, 16);

  assert.deepEqual(
    abilities.map((a) => a.id),
    [
      'ability_magic_lantern',
      'ability_hourglass',
      'ability_magic_net',
      'ability_swamp_shield',
      'ability_gold_magnet',
    ]
  );

  // Unique IDs across entire single catalog
  const ids = new Set(SHOP_CATALOG.map((item) => item.id));
  assert.equal(ids.size, SHOP_CATALOG.length);

  for (const fx of effects) {
    const [min, max] = SHOP_RARITY_META[fx.rarity].effectPriceRange;
    assert.ok(
      fx.price >= min && fx.price <= max,
      `Effect ${fx.id} (${fx.price}) outside ${fx.rarity} range [${min}, ${max}]`
    );
  }
});

test('Stage 5F & 5G: Purchase security blocks insufficient gold, double-buy, failed persistence & tracks history', () => {
  const storage = createMemoryStorage();
  const initial = createInitialGoldWallet(90);

  // 1) Insufficient gold -> blocked, zero mutation
  const tooPoor = purchaseCatalogItem(initial, 'helper_basic', { storage });
  assert.equal(tooPoor.ok, false);
  assert.equal(tooPoor.code, 'INSUFFICIENT_GOLD');
  assert.equal(tooPoor.wallet.balance, 90);
  assert.equal(tooPoor.wallet.ownedItemIds.length, 0);

  // Add 60 gold -> total 150
  const funded = creditGoldToWallet(initial, {
    amount: 60,
    source: 'boss_reward',
    label: 'Level 10 Boss',
  }).wallet;
  assert.equal(funded.balance, 150);

  // 2) Simulated crash / persistence write failure -> rolls back completely (no half-applied purchase)
  const failingStorage = createMemoryStorage(true);
  const failedPersist = purchaseCatalogItem(funded, 'helper_basic', {
    storage: failingStorage,
    requestId: 'buy_req_fail_1',
  });
  assert.equal(failedPersist.ok, false);
  assert.equal(failedPersist.code, 'PERSISTENCE_FAILED');
  assert.equal(failedPersist.wallet.balance, 150);
  assert.equal(failedPersist.wallet.ownedItemIds.length, 0);

  // 3) Valid purchase succeeds atomically and persists permanently
  const bought = purchaseCatalogItem(funded, 'helper_basic', {
    storage,
    requestId: 'buy_req_ok_1',
  });
  assert.equal(bought.ok, true);
  assert.equal(bought.spentGold, 100);
  assert.equal(bought.wallet.balance, 50);
  assert.equal(bought.wallet.totalEarned, 150);
  assert.equal(bought.wallet.totalSpent, 100);
  assert.deepEqual(bought.wallet.ownedItemIds, ['helper_basic']);

  // Reload from storage confirms atomic save of both balance & ownership
  assert.ok(storage.data.has(GOLD_WALLET_STORAGE_KEY));
  const afterRestart = loadGoldWallet(0, storage);
  assert.equal(afterRestart.balance, 50);
  assert.equal(afterRestart.totalSpent, 100);
  assert.deepEqual(afterRestart.ownedItemIds, ['helper_basic']);

  // 4) Buying the same item again (or replaying same requestId) is blocked with zero gold deducted
  const duplicateBuy = purchaseCatalogItem(afterRestart, 'helper_basic', {
    storage,
    requestId: 'buy_req_ok_2',
  });
  assert.equal(duplicateBuy.ok, false);
  assert.equal(duplicateBuy.code, 'ALREADY_OWNED');
  assert.equal(duplicateBuy.wallet.balance, 50);

  // 5) History tracks newest transactions with earned/spent integrity
  assert.equal(afterRestart.history[0].type, 'spend');
  assert.equal(afterRestart.history[0].source, 'shop_purchase');
  assert.equal(afterRestart.history[0].amount, 100);
  assert.equal(afterRestart.history[0].balanceAfter, 50);

  // 6) Reconciling with external cloud balance never erases spend history
  const reconciled = reconcileWalletWithExternalBalance(afterRestart, 200);
  assert.equal(reconciled.totalEarned, 200);
  assert.equal(reconciled.totalSpent, 100);
  assert.equal(reconciled.balance, 100);
});

test('Stage 6: Helper upgrade ladder (Lv 1–5), per-slot equip/unequip, reload persistence & Admin isolation', () => {
  const storage = createMemoryStorage();
  let wallet = createInitialGoldWallet(1500);

  // 1) Buy Basit Hayalet (100 gold) -> starts at Level 1 and auto-equips
  const boughtBasic = purchaseCatalogItem(wallet, 'helper_basic', { storage });
  assert.equal(boughtBasic.ok, true);
  wallet = boughtBasic.wallet;
  assert.equal(wallet.balance, 1400);
  assert.equal(wallet.helperLevels.helper_basic, 1);
  assert.equal(wallet.equippedHelperId, 'helper_basic');
  assert.equal(isShopItemEquipped(wallet, 'helper_basic'), true);

  // 2) Upgrade Basit Hayalet Lv 1 -> 2 through Lv 5 (1.5x gold costs: 113, 180, 263, 375 = 931 total)
  const expectedCosts = [113, 180, 263, 375];
  for (let lv = 1; lv < HELPER_MAX_LEVEL; lv++) {
    const cost = getHelperUpgradeCost('helper_basic', lv);
    assert.equal(cost, expectedCosts[lv - 1]);
    const up = upgradeOwnedHelper(wallet, 'helper_basic', { storage });
    assert.equal(up.ok, true);
    assert.equal(up.newLevel, lv + 1);
    assert.equal(up.spentGold, cost);
    wallet = up.wallet;
  }
  assert.equal(wallet.helperLevels.helper_basic, HELPER_MAX_LEVEL);
  assert.equal(wallet.balance, 1400 - 931);
  assert.equal(getHelperUpgradeCost('helper_basic', HELPER_MAX_LEVEL), null);
  assert.equal(getHelperLevelSpec('helper_basic', 5)?.maxTaps, 2);

  // Attempting to upgrade beyond Lv 5 is cleanly rejected
  const overMax = upgradeOwnedHelper(wallet, 'helper_basic', { storage });
  assert.equal(overMax.ok, false);
  assert.equal(overMax.code, 'MAX_LEVEL_REACHED');
  assert.equal(overMax.wallet.balance, wallet.balance);

  // 3) Buy repeatable abilities + effect, verify charges increment & persist cleanly
  const boughtNet1 = purchaseCatalogItem(wallet, 'ability_magic_net', { storage });
  assert.equal(boughtNet1.ok, true);
  wallet = boughtNet1.wallet;
  assert.equal(wallet.abilityCharges.ability_magic_net, 1);

  const boughtNet2 = purchaseCatalogItem(wallet, 'ability_magic_net', { storage });
  assert.equal(boughtNet2.ok, true);
  wallet = boughtNet2.wallet;
  assert.equal(wallet.abilityCharges.ability_magic_net, 2);

  // Buy effect & confirm persistence across reload
  const boughtFx = purchaseCatalogItem(wallet, 'fx_golden_sparkle', { storage });
  assert.equal(boughtFx.ok, true);
  wallet = boughtFx.wallet;
  assert.equal(wallet.equippedEffectId, 'fx_golden_sparkle');

  const reloaded = loadGoldWallet(0, storage);
  assert.equal(reloaded.balance, wallet.balance);
  assert.equal(reloaded.helperLevels.helper_basic, HELPER_MAX_LEVEL);
  assert.equal(reloaded.equippedHelperId, 'helper_basic');
  assert.equal(reloaded.equippedEffectId, 'fx_golden_sparkle');
  assert.equal(reloaded.abilityCharges.ability_magic_net, 2);

  // 4) Admin test mode strictly blocks upgrades & equip changes
  const adminEquip = toggleEquipShopItem(reloaded, 'helper_basic', {
    isAdminTest: true,
    storage,
  });
  assert.equal(adminEquip.ok, false);
  assert.equal(adminEquip.wallet.equippedHelperId, 'helper_basic');

  // Upgrade persistence failure rolls back atomically
  const boughtExplorer = purchaseCatalogItem(reloaded, 'helper_explorer', {
    storage: createMemoryStorage(),
  });
  assert.equal(boughtExplorer.ok, false); // balance is 170 < 250 -> INSUFFICIENT_GOLD
  assert.equal(boughtExplorer.code, 'INSUFFICIENT_GOLD');

  const fundedWallet = creditGoldToWallet(reloaded, {
    amount: 500,
    source: 'boss_reward',
  }).wallet;
  const explorerOwned = purchaseCatalogItem(fundedWallet, 'helper_explorer', { storage }).wallet;
  const failingStorage = createMemoryStorage(true);
  const failedUp = upgradeOwnedHelper(explorerOwned, 'helper_explorer', {
    storage: failingStorage,
  });
  assert.equal(failedUp.ok, false);
  assert.equal(failedUp.code, 'PERSISTENCE_FAILED');
  assert.equal(failedUp.wallet.helperLevels.helper_explorer, 1);
  assert.equal(failedUp.wallet.balance, explorerOwned.balance);
});

