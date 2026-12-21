import test from 'node:test';
import assert from 'node:assert/strict';

import { ABILITY_IDS, SWAMP_SHIELD_DURATION_SEC } from './abilities';
import {
  calculateDailyDealMultiBuyPricing,
  CATALOG_HELPER_DEFINITIONS,
  CATALOG_HELPER_IDS,
  DAILY_DEAL_MULTI_BUY_CONFIG,
  DIAMOND_PACK_CONFIGS,
  evaluateShopPurchaseLock,
  getPlayerMaxLevelFromMapStore,
  getUnlockedDifficultiesFromMapStore,
  GOLD_PACK_CONFIGS,
  PHOENIX_BUNDLE_CONFIG,
} from './economyConfig';
import {
  createInitialSwampCrystalWallet,
  creditCrystalsToWallet,
  getDailyDealsSnapshot,
  normalizeSwampCrystalWallet,
  purchaseDailyMixedDeal,
} from './crystalAndShopSystem';
import {
  DIFFICULTY_DISPLAY_NAMES,
  DIFFICULTY_ORDER,
  getMaxEscapedGhosts,
  resolveDifficultyId,
} from './difficulty';
import {
  activateAbility,
  createInitialState,
  enterLevelCompleteRetreat,
  getGhostVisualBounds,
  getHudSnapshot,
  handlePointerTap,
  setActiveHelperCompanion,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import {
  createInitialGoldWallet,
  creditGoldToWallet,
  grantPurchasedCatalogHelperToWallet,
  grantVerifiedPhoenixHelper,
  normalizeGoldWallet,
  purchaseCatalogHelperWithGold,
  selectActiveHelper,
  syncWalletCatalogHelperUnlocks,
} from './goldEconomy';
import {
  getGooglePlayProduct,
  GOOGLE_PLAY_CRYSTAL_PACKS,
  GOOGLE_PLAY_GOLD_PACKS,
  GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
  mergeCatalogWithStoreProducts,
  mergeCrystalStoreProducts,
  mergePhoenixStoreProduct,
} from './googlePlayBilling';
import { PHOENIX_HELPER_ID } from './helperCompanion';
import {
  createInitialDifficultyMapStore,
  recordLevelCompletionForDifficulty,
} from './mapProgress';
import {
  applyGameplayProgressionEvent,
  claimAchievementReward,
  claimDailyQuestReward,
  createInitialProgressionState,
  getAchievementsView,
  getCompletedAchievementHistory,
  getCompletedDailyQuestHistory,
  getDailyQuestsView,
  normalizeProgressionState,
} from './progressionSystem';

function ensureActiveGhosts(
  state: ReturnType<typeof createInitialState>,
  minCount: number,
  rng: () => number = () => 0.45
) {
  let guard = 0;
  while (
    state.ghosts.filter((g) => !g.isBoss && g.lifecycle !== 'dying').length < minCount &&
    guard < 40
  ) {
    spawnRandomGhost(state, rng);
    guard++;
  }
  for (let i = 0; i < 16; i++) {
    stepGame(state, 0.04, rng);
  }
  return state.ghosts.filter((g) => !g.isBoss && g.lifecycle !== 'dying');
}

function forceOneEscape(
  state: ReturnType<typeof createInitialState>,
  rng: () => number = () => 0.45
) {
  let g = state.ghosts.find((x) => !x.isBoss && !x.ambient && x.lifecycle !== 'dying');
  let guard = 0;
  while (!g && guard < 30) {
    spawnRandomGhost(state, rng);
    g = state.ghosts.find((x) => !x.isBoss && !x.ambient && x.lifecycle !== 'dying');
    if (!g) stepGame(state, 0.05, rng);
    guard++;
  }
  if (!g) return false;
  g.lifecycle = 'sinking';
  g.phaseDuration = 0.04;
  g.phaseTime = 0.035;
  g.emergeProgress = 0.04;
  stepGame(state, 0.05, rng);
  return true;
}

test('1. 3-tier difficulty display labels and legacy alias normalization', () => {
  assert.deepEqual(DIFFICULTY_ORDER, ['very_easy', 'easy', 'normal', 'hard', 'master']);
  assert.equal(DIFFICULTY_DISPLAY_NAMES.very_easy, 'Kolay');
  assert.equal(DIFFICULTY_DISPLAY_NAMES.easy, 'Kolay');
  assert.equal(DIFFICULTY_DISPLAY_NAMES.normal, 'Normal');
  assert.equal(DIFFICULTY_DISPLAY_NAMES.hard, 'Normal');
  assert.equal(DIFFICULTY_DISPLAY_NAMES.master, 'Usta');
  assert.equal(resolveDifficultyId('Bebek'), 'very_easy');
  assert.equal(resolveDifficultyId('Çok Kolay'), 'very_easy');
  assert.equal(resolveDifficultyId('Çocuk'), 'easy');
  assert.equal(resolveDifficultyId('Kolay'), 'easy');
  assert.equal(resolveDifficultyId('Ergen'), 'normal');
  assert.equal(resolveDifficultyId('Yetişkin'), 'hard');
  assert.equal(resolveDifficultyId('Usta'), 'master');
});

test('2. Phoenix 49,99 TL configurable bundle + idempotent first grant & 0 bonus on restore', () => {
  assert.equal(PHOENIX_BUNDLE_CONFIG.defaultTargetPriceTry, '49,99 TL');
  assert.equal(PHOENIX_BUNDLE_CONFIG.bonusGold, 250);
  assert.equal(PHOENIX_BUNDLE_CONFIG.bonusDiamonds, 50);
  assert.equal(PHOENIX_BUNDLE_CONFIG.bonusEachAbilityQty, 2);

  // Live Google Play price ALWAYS overrides configured default
  const defaultProduct = mergePhoenixStoreProduct([], false, false);
  assert.equal(defaultProduct.displayPrice, '₺49,99');
  assert.equal(defaultProduct.priceSource, 'configured_default');
  assert.equal(defaultProduct.bonusCrystalAmount, 50);
  assert.equal(defaultProduct.bonusEachAbilityQty, 2);

  const liveProduct = mergePhoenixStoreProduct(
    [
      {
        productId: GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
        formattedPrice: '₺54,99',
        priceCurrencyCode: 'TRY',
      },
    ],
    true,
    false
  );
  assert.equal(liveProduct.displayPrice, '₺54,99');
  assert.equal(liveProduct.priceSource, 'google_play');

  // First verified purchase grants permanent ownership + 250 gold + x2 of all 5 active abilities
  const w0 = createInitialGoldWallet();
  const firstGrant = grantVerifiedPhoenixHelper(w0, {
    transactionKey: 'gp_tx_phoenix_1',
    bonusGoldAmount: 250,
    bonusAbilityGrants: Object.fromEntries(ABILITY_IDS.map((id) => [id, 2])),
    persist: false,
  });
  assert.equal(firstGrant.ok, true);
  assert.equal(firstGrant.bonusGoldAdded, 250);
  assert.equal(firstGrant.wallet.ownedItemIds.includes(PHOENIX_HELPER_ID), true);
  for (const abId of ABILITY_IDS) {
    assert.equal(firstGrant.wallet.abilityCharges[abId], 2);
  }

  // Restore / replay grants 0 bonus gold & 0 bonus abilities while preserving ownership
  const restoreGrant = grantVerifiedPhoenixHelper(firstGrant.wallet, {
    transactionKey: 'gp_tx_phoenix_restore',
    bonusGoldAmount: 0,
    bonusAbilityGrants: {},
    persist: false,
  });
  assert.equal(restoreGrant.bonusGoldAdded, 0);
  assert.equal(restoreGrant.wallet.balance, firstGrant.wallet.balance);
  for (const abId of ABILITY_IDS) {
    assert.equal(restoreGrant.wallet.abilityCharges[abId], 2);
  }
});

test('3. 12 catalog helpers: permanent silhouette unlocks, dual-condition Gold locks, single-active switching', () => {
  assert.equal(CATALOG_HELPER_IDS.length, 12);
  const basic = CATALOG_HELPER_IDS.map((id) => CATALOG_HELPER_DEFINITIONS[id]).filter(
    (d) => d.tier === 'basic'
  );
  const advanced = CATALOG_HELPER_IDS.map((id) => CATALOG_HELPER_DEFINITIONS[id]).filter(
    (d) => d.tier === 'advanced'
  );
  assert.equal(basic.length, 6);
  assert.equal(advanced.length, 6);
  assert.deepEqual(
    basic.map((b) => [b.id, b.price]),
    [
      ['helper_mushroom', 4000],
      ['helper_candle', 4000],
      ['helper_pirate', 4500],
      ['helper_slime', 4500],
      ['helper_detective', 5000],
      ['helper_pumpkin', 5000],
    ]
  );
  for (const b of basic) {
    assert.equal(b.currency, 'gold');
    assert.equal(b.attackIntervalSec, 12);
  }

  // Permanent silhouette unlock persists across reloads
  let wallet = createInitialGoldWallet();
  wallet = syncWalletCatalogHelperUnlocks(wallet, 7, { persist: false });
  assert.equal((wallet.unlockedCatalogHelperIds ?? []).includes('helper_mushroom'), true);
  assert.equal((wallet.unlockedCatalogHelperIds ?? []).includes('helper_candle'), true);
  assert.equal((wallet.unlockedCatalogHelperIds ?? []).includes('helper_pirate'), true);
  assert.equal((wallet.unlockedCatalogHelperIds ?? []).includes('helper_dragon'), false);

  const reloaded = normalizeGoldWallet(JSON.parse(JSON.stringify(wallet)));
  assert.equal((reloaded.unlockedCatalogHelperIds ?? []).includes('helper_pirate'), true);

  // Gold helper requires BOTH level AND required difficulty (Korsan needs Sv.7 + Çocuk)
  const richWallet = creditGoldToWallet(reloaded, {
    amount: 20000,
    source: 'level_clear',
    label: 'Test',
  }).wallet;

  const blockedByDiff = purchaseCatalogHelperWithGold(
    richWallet,
    'helper_pirate',
    { playerMaxLevel: 8, unlockedDifficulties: ['very_easy'] },
    { persist: false }
  );
  assert.equal(blockedByDiff.ok, false);
  assert.equal(blockedByDiff.code, 'LOCKED');

  const boughtPirate = purchaseCatalogHelperWithGold(
    richWallet,
    'helper_pirate',
    { playerMaxLevel: 8, unlockedDifficulties: ['very_easy', 'easy'] },
    { persist: false }
  );
  assert.equal(boughtPirate.ok, true);
  assert.equal(boughtPirate.spentGold, 4500);
  assert.equal(boughtPirate.wallet.equippedHelperId, 'helper_pirate');

  // Grant Elektrik and switch active helper -> strictly 1 active helper at a time
  const withElectric = grantPurchasedCatalogHelperToWallet(boughtPirate.wallet, 'helper_electric', {
    persist: false,
  });
  assert.equal(withElectric.ok, true);
  const switched = selectActiveHelper(withElectric.wallet, 'helper_electric', { persist: false });
  assert.equal(switched.ok, true);
  assert.equal(switched.wallet.equippedHelperId, 'helper_electric');
});

test('4. Special helper gameplay effects: Buzul freeze, Gölge 2-hit, Elektrik 3-chain, Ejderha 3-target, Makinist 8-tap', () => {
  const rng = () => 0.45;

  // Buzul Hayalet: freezes up to 3 active ghosts for ~1.6s
  const frostState = createInitialState(430, 900, 0, 'normal');
  startGame(frostState, rng, 1, 'normal', false);
  setActiveHelperCompanion(frostState, 'helper_frost', 1, true);
  const frostGhosts = ensureActiveGhosts(frostState, 3, rng);
  for (const g of frostGhosts) {
    g.maxHp = 3;
    g.hp = 3;
  }
  frostState.helperCompanion.autoAttackTimerSec =
    frostState.helperCompanion.autoAttackIntervalSec - 0.02;
  stepGame(frostState, 0.05, rng);
  const frozenCount = frostState.ghosts.filter((g) => (g.helperFreezeTimer ?? 0) > 0.5).length;
  assert.ok(frozenCount >= 2, `Expected Buzul to freeze active ghosts, got ${frozenCount}`);

  // Elektrik Hayalet: chain-strikes up to 3 ghosts in one cycle
  const elecState = createInitialState(430, 900, 0, 'normal');
  startGame(elecState, rng, 1, 'normal', false);
  setActiveHelperCompanion(elecState, 'helper_electric', 1, true);
  const elecGhosts = ensureActiveGhosts(elecState, 3, rng);
  for (const g of elecGhosts) {
    g.maxHp = 1;
    g.hp = 1;
  }
  const elecCaughtBefore = elecState.caughtCount;
  elecState.helperCompanion.autoAttackTimerSec =
    elecState.helperCompanion.autoAttackIntervalSec - 0.02;
  stepGame(elecState, 0.05, rng);
  assert.ok(
    elecState.caughtCount - elecCaughtBefore >= 3,
    `Expected Elektrik to catch 3 ghosts, got ${elecState.caughtCount - elecCaughtBefore}`
  );

  // Gölge Hayalet: deals 2 real hits to a 2-HP ghost in a single strike
  const shadowState = createInitialState(430, 900, 0, 'normal');
  startGame(shadowState, rng, 1, 'normal', false);
  setActiveHelperCompanion(shadowState, 'helper_shadow', 1, true);
  const shadowTargets = ensureActiveGhosts(shadowState, 1, rng);
  assert.ok(shadowTargets.length >= 1);
  shadowTargets[0].maxHp = 2;
  shadowTargets[0].hp = 2;
  const shadowCaughtBefore = shadowState.caughtCount;
  shadowState.helperCompanion.autoAttackTimerSec =
    shadowState.helperCompanion.autoAttackIntervalSec - 0.02;
  stepGame(shadowState, 0.05, rng);
  assert.ok(
    shadowState.caughtCount > shadowCaughtBefore,
    'Gölge Hayalet should finish a 2-HP target in one 2-hit shadow strike'
  );

  // Ejderha Hayalet (Sv. 3 Ejderha Nefesi): 2 primary hits + secondary breath sweep across 3 ghosts
  const dragonState = createInitialState(430, 900, 0, 'normal');
  startGame(dragonState, rng, 1, 'normal', false);
  setActiveHelperCompanion(dragonState, 'helper_dragon', 3, true);
  const dGhosts = ensureActiveGhosts(dragonState, 3, rng);
  for (let i = 0; i < dGhosts.length; i++) {
    dGhosts[i].maxHp = i === 0 ? 2 : 1;
    dGhosts[i].hp = i === 0 ? 2 : 1;
  }
  const dragonCaughtBefore = dragonState.caughtCount;
  dragonState.helperCompanion.autoAttackTimerSec =
    dragonState.helperCompanion.autoAttackIntervalSec - 0.02;
  stepGame(dragonState, 0.05, rng);
  assert.ok(
    dragonState.caughtCount - dragonCaughtBefore >= 3,
    `Expected Ejderha to catch 3 ghosts, got ${dragonState.caughtCount - dragonCaughtBefore}`
  );

  // Makinist Hayalet: triggers bonus real attack every 8 valid player taps
  const mechState = createInitialState(430, 900, 0, 'normal');
  startGame(mechState, rng, 1, 'normal', false);
  setActiveHelperCompanion(mechState, 'helper_machinist', 1, true);
  mechState.helperCompanion.autoAttackTimerSec = 0; // isolate 8-tap trigger
  const mechGhosts = ensureActiveGhosts(mechState, 2, rng);
  assert.ok(mechGhosts.length >= 2);
  mechGhosts[0].maxHp = 25;
  mechGhosts[0].hp = 25;
  mechGhosts[1].maxHp = 1;
  mechGhosts[1].hp = 1;
  const beforeAutoCatches = mechState.helperCompanion.autoCatchCount;
  for (let i = 0; i < 8; i++) {
    const sp = mechState.spawnPoints.find((p) => p.id === mechGhosts[0].spawnId)!;
    const bounds = getGhostVisualBounds(mechGhosts[0], sp, mechState.swampMesh);
    const tap = handlePointerTap(mechState, bounds.cx, bounds.hitCy, rng);
    assert.equal(tap.hit, true, `Tap ${i + 1} should hit the target ghost`);
  }
  assert.ok(
    mechState.helperCompanion.autoCatchCount > beforeAutoCatches,
    'Makinist must trigger a real bonus attack on the 8th valid player tap'
  );
});

test('5. Bataklık Kalkanı blocks ALL escaped ghosts for full 5s duration and resumes after expiry', () => {
  const rng = () => 0.45;
  const state = createInitialState(430, 900, 0, 'normal');
  startGame(state, rng, 1, 'normal', false);
  ensureActiveGhosts(state, 3, rng);

  const act = activateAbility(state, 'ability_swamp_shield');
  assert.equal(act.ok, true);
  assert.equal(state.abilities.shieldRemaining, SWAMP_SHIELD_DURATION_SEC);

  const livesBefore = state.lives;
  const tickBefore = state.lifeLossTick;

  // Force 3 simultaneous escapes while shield is active -> ALL 3 blocked!
  for (const g of state.ghosts) {
    g.lifecycle = 'sinking';
    g.phaseDuration = 0.04;
    g.phaseTime = 0.035;
    g.emergeProgress = 0.04;
  }
  const ev = stepGame(state, 0.05, rng);
  assert.equal(ev.shieldBlockedEscape, true);
  assert.equal(state.missedCount, 0);
  assert.equal(state.lives, livesBefore);
  assert.equal(state.lifeLossTick, tickBefore);
  assert.ok(state.abilities.shieldRemaining > 4.5);

  // Advance past full 5s duration (120 * 0.05s = 6.0s) -> shield expires & escapes resume
  for (let i = 0; i < 120; i++) {
    stepGame(state, 0.05, rng);
  }
  assert.equal(state.abilities.shieldRemaining, 0);

  forceOneEscape(state, rng);
  assert.ok(state.missedCount >= 1);
});

test('6. 2-second Level-End Ghost Retreat locks inputs/spawns, awards 0 XP/gold/miss, clears all ghosts', () => {
  const rng = () => 0.45;
  const state = createInitialState(430, 900, 0, 'normal');
  startGame(state, rng, 1, 'normal', false);
  const active = ensureActiveGhosts(state, 3, rng);
  assert.ok(active.length >= 2);
  const sp = state.spawnPoints.find((p) => p.id === active[0].spawnId)!;
  const bounds = getGhostVisualBounds(active[0], sp, state.swampMesh);
  const xpBefore = state.levelXp;
  const coinsBefore = state.runCoins;
  const missBefore = state.missedCount;

  enterLevelCompleteRetreat(state, 2.0);
  assert.equal(state.levelCompleteRetreatTimer, 2.0);

  // Taps during retreat are completely ignored
  const tapRes = handlePointerTap(state, bounds.cx, bounds.hitCy, rng);
  assert.equal(tapRes.hit, false);
  assert.equal(state.levelXp, xpBefore);
  assert.equal(state.runCoins, coinsBefore);

  // Step 1.0s (20 * 0.05s) -> ghosts smoothly sinking back into swamp, 0 new spawns
  const countAtStart = state.ghosts.length;
  for (let i = 0; i < 20; i++) {
    stepGame(state, 0.05, rng);
  }
  assert.ok(state.ghosts.length <= countAtStart);
  for (const g of state.ghosts) {
    assert.ok(g.emergeProgress < 0.75, 'Retreating ghosts should sink smoothly');
  }

  // Finish remaining 1.1s (22 * 0.05s) -> 0 active ghosts remain, 0 misses, 0 extra XP/gold
  for (let i = 0; i < 22; i++) {
    stepGame(state, 0.05, rng);
  }
  assert.equal(state.ghosts.length, 0);
  assert.equal(state.missedCount, missBefore);
  assert.equal(state.levelXp, xpBefore);
  assert.equal(state.runCoins, coinsBefore);
});

test('7. Subtle life-loss tick increments strictly once per life lost and syncs into HUD snapshot', () => {
  const rng = () => 0.45;
  const state = createInitialState(430, 900, 0, 'master'); // escape quota = 10
  startGame(state, rng, 1, 'master', false);
  const quota = getMaxEscapedGhosts('master');
  const startLives = state.lives;
  assert.equal(state.lifeLossTick, 0);

  let escapeGuard = 0;
  while (state.missedCount < quota - 1 && escapeGuard < 40) {
    forceOneEscape(state, rng);
    escapeGuard++;
  }
  assert.equal(state.missedCount, quota - 1);
  assert.equal(state.lives, startLives);
  assert.equal(state.lifeLossTick, 0);

  forceOneEscape(state, rng);
  assert.equal(state.lives, startLives - 1);
  assert.equal(state.lifeLossTick, 1);
  assert.equal(getHudSnapshot(state).lifeLossTick, 1);
});

test('8. Quests & Achievements auto-replace cleanly at 0 progress & preserve permanent history', () => {
  const testDate = new Date(2026, 5, 1, 12, 0, 0);
  let prog = createInitialProgressionState(testDate);
  const initialQuests = getDailyQuestsView(prog, 'normal');
  // Drive all metrics (catches, high combo, level clear) until at least 1 active quest completes
  for (let i = 0; i < 120; i++) {
    prog = applyGameplayProgressionEvent(
      prog,
      {
        type: 'ghost_caught',
        ghostId: i + 1,
        kind: 'normal',
        isBoss: false,
        level: 1,
        difficulty: 'normal',
        comboMultiplier: 5,
        comboReachedX5ThisCatch: i === 10,
        coinsAwarded: 2,
      },
      testDate
    ).state;
  }
  prog = applyGameplayProgressionEvent(
    prog,
    {
      type: 'level_completed',
      completionId: 'test_cmp_1',
      level: 1,
      difficulty: 'normal',
      starsEarned: 3,
      isBoss: false,
    },
    testDate
  ).state;

  const readyQuest = getDailyQuestsView(prog, 'normal').find((q) => q.completed);
  assert.ok(readyQuest, 'At least one daily quest must complete after catches + level completion');

  let wallet = createInitialGoldWallet();
  const claimRes = claimDailyQuestReward(prog, wallet, readyQuest.id, 'normal');
  assert.equal(claimRes.ok, true);
  prog = claimRes.nextState;
  wallet = claimRes.nextWallet;

  // Duplicate claim strictly blocked
  const dupRes = claimDailyQuestReward(prog, wallet, readyQuest.id, 'normal');
  assert.equal(dupRes.ok, false);
  assert.equal(dupRes.duplicate, true);

  // Completed quest archived in history & replaced in active list at 0 progress
  const qHistory = getCompletedDailyQuestHistory(prog);
  assert.equal(qHistory.some((h) => h.instanceId === readyQuest.id), true);

  const afterQuests = getDailyQuestsView(prog, 'normal');
  assert.equal(afterQuests.some((q) => q.id === readyQuest.id), false);
  const replacedSlot = afterQuests.find((q) => !initialQuests.some((orig) => orig.id === q.id));
  assert.ok(replacedSlot, 'A fresh replacement daily quest must be inserted immediately');
  assert.equal(replacedSlot.progress, 0);

  // Permanent Achievement auto-replacement + permanent history preservation (ach_catch_100 is already >=120!)
  const catchAch = getAchievementsView(prog).find((a) => a.id === 'ach_catch_100');
  assert.ok(catchAch && catchAch.completed, 'ach_catch_100 should be ready after 120 catches');
  const achClaim = claimAchievementReward(prog, wallet, 'ach_catch_100');
  assert.equal(achClaim.ok, true);
  prog = achClaim.nextState;
  wallet = achClaim.nextWallet;

  const achHistory = getCompletedAchievementHistory(prog);
  assert.equal(achHistory.some((h) => h.id === 'ach_catch_100'), true);

  const nextAchList = getAchievementsView(prog);
  assert.equal(nextAchList.some((a) => a.id === 'ach_catch_100'), false);
  const nextCatchTier = nextAchList.find((a) => a.id.startsWith('ach_catch_100__t'))!;
  assert.ok(nextCatchTier, 'Next tier of catch achievement must appear immediately');
  assert.equal(nextCatchTier.progress, 0);
});

test('9. Daily Mixed Deals: single-currency mix, 1x/2x/3x discounts, 36% cap, hard 3/day limit', () => {
  const p1 = calculateDailyDealMultiBuyPricing(100, 30, 1)!;
  const p2 = calculateDailyDealMultiBuyPricing(100, 30, 2)!;
  const p3 = calculateDailyDealMultiBuyPricing(100, 30, 3)!;
  assert.equal(p1.multiBuyBonusPercent, 0);
  assert.equal(p2.multiBuyBonusPercent, 2);
  assert.equal(p3.multiBuyBonusPercent, 4);
  assert.equal(p3.effectiveCombinedDiscountPercent, 34);

  const capped = calculateDailyDealMultiBuyPricing(100, 35, 3)!;
  assert.equal(
    capped.effectiveCombinedDiscountPercent,
    DAILY_DEAL_MULTI_BUY_CONFIG.maxCombinedDiscountPercent
  );
  assert.equal(capped.discountCapped, true);
  assert.equal(calculateDailyDealMultiBuyPricing(100, 20, 4), null);

  const nowMs = Date.UTC(2026, 6, 15, 12, 0, 0);
  let cw = creditCrystalsToWallet(createInitialSwampCrystalWallet(nowMs), {
    amount: 500,
    source: 'boss_victory',
    label: 'Seed',
    timestampMs: nowMs,
  }).wallet;
  let gw = creditGoldToWallet(createInitialGoldWallet(), {
    amount: 5000,
    source: 'level_clear',
    label: 'Seed',
    timestampMs: nowMs,
  }).wallet;

  const snap = getDailyDealsSnapshot(cw, nowMs);
  assert.equal(snap.mixedOffers.length, 3);
  assert.equal(snap.mixedOffers.some((o) => o.currency === 'gold'), true);
  assert.equal(snap.mixedOffers.some((o) => o.currency === 'crystal'), true);

  const firstOffer = snap.mixedOffers[0];
  const reject2 = purchaseDailyMixedDeal(cw, gw, firstOffer.id, 2, { trustedNowMs: nowMs });
  assert.equal(reject2.ok, false);

  const buy1 = purchaseDailyMixedDeal(cw, gw, firstOffer.id, 1, { trustedNowMs: nowMs });
  assert.equal(buy1.ok, true);
  assert.equal(buy1.purchasedQty, 1);
  cw = buy1.nextCrystalWallet;
  gw = buy1.nextGoldWallet;

  const secondBlocked = purchaseDailyMixedDeal(cw, gw, firstOffer.id, 1, { trustedNowMs: nowMs });
  assert.equal(secondBlocked.ok, false);
});

test('10. Real-money Diamond & Gold pack catalogs, zero lock on real money, legacy save migration', () => {
  assert.equal(DIAMOND_PACK_CONFIGS.length, 4);
  assert.equal(GOLD_PACK_CONFIGS.length, 4);
  assert.deepEqual(
    GOOGLE_PLAY_CRYSTAL_PACKS.map((p) => p.crystalAmount),
    [50, 120, 280, 600]
  );
  assert.deepEqual(
    GOOGLE_PLAY_GOLD_PACKS.map((p) => p.goldAmount),
    [1000, 3000, 7000, 15000]
  );

  // Legacy SKUs stay valid for backwards-compatible verification
  assert.ok(getGooglePlayProduct('swamp_gold_mini_100'));
  assert.ok(getGooglePlayProduct('swamp_crystal_small_50'));

  const mergedGold = mergeCatalogWithStoreProducts([], false);
  const mergedDiamond = mergeCrystalStoreProducts([], false);
  assert.equal(mergedGold[0].defaultPriceLabel, '9,99 TL');
  assert.equal(mergedDiamond[0].defaultPriceLabel, '39,99 TL');

  // Real money products NEVER have level or difficulty locks
  const realMoneyLock = evaluateShopPurchaseLock({
    paymentCurrency: 'real_money',
    requiredLevel: 99,
    requiredDifficulty: 'master',
    playerMaxLevel: 1,
    unlockedDifficulties: ['very_easy'],
  });
  assert.equal(realMoneyLock.allowed, true);

  // Backwards-compatible legacy save migration preserves ALL prior balances, ownership & progress
  const legacyWallet = normalizeGoldWallet({
    version: 1,
    balance: 4321,
    totalEarned: 9000,
    totalSpent: 4679,
    ownedItemIds: ['helper_basic', 'helper_phoenix'],
    equippedHelperId: 'helper_phoenix',
    abilityCharges: { ability_swamp_shield: 4 },
  });
  assert.equal(legacyWallet.balance, 4321);
  assert.equal(legacyWallet.ownedItemIds.includes('helper_basic'), true);
  assert.equal(legacyWallet.ownedItemIds.includes('helper_phoenix'), true);
  assert.equal(legacyWallet.abilityCharges.ability_swamp_shield, 4);
  assert.deepEqual(legacyWallet.unlockedCatalogHelperIds, []);

  const legacyCrystal = normalizeSwampCrystalWallet({
    version: 1,
    balance: 88,
    totalEarned: 120,
    totalSpent: 32,
  });
  assert.equal(legacyCrystal.balance, 88);
  assert.deepEqual(legacyCrystal.dailyDeals.mixedPurchasedByOfferKey, {});

  const legacyProg = normalizeProgressionState({
    version: 1,
    stats: { totalCatches: 175 },
    claimedAchievementIds: ['ach_catch_100'],
  });
  assert.equal(legacyProg.stats.totalCatches, 175);
  assert.equal(legacyProg.claimedAchievementIds.includes('ach_catch_100'), true);

  let mapStore = createInitialDifficultyMapStore();
  mapStore = recordLevelCompletionForDifficulty(mapStore, 'very_easy', 5, 1200, 3).nextStore;
  assert.ok(getPlayerMaxLevelFromMapStore(mapStore) >= 5);
  assert.equal(getUnlockedDifficultiesFromMapStore(mapStore).includes('easy'), true);
});
