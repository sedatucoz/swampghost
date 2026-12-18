import test from 'node:test';
import assert from 'node:assert/strict';

import {
  calculateDailyDealMultiBuyPricing,
  CATALOG_HELPER_DEFINITIONS,
  DAILY_DEAL_MULTI_BUY_CONFIG,
  DIAMOND_TO_GOLD_BALANCE_RATIO,
  evaluateShopPurchaseLock,
  getSortedCatalogHelpers,
  GOLD_SHOP_DUAL_LOCKS,
  type CatalogHelperId,
} from './economyConfig';
import {
  createInitialSwampCrystalWallet,
  creditCrystalsToWallet,
  getDailyDealsSnapshot,
  normalizeSwampCrystalWallet,
  purchaseDailyMixedDeal,
} from './crystalAndShopSystem';
import { DIFFICULTY_ORDER, getMaxEscapedGhosts } from './difficulty';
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
  calculateLevelClearGold,
  createInitialGoldWallet,
  creditGoldToWallet,
  getDifficultyGoldMultiplier,
  getOwnedHelperIds,
  normalizeGoldWallet,
  purchaseCatalogHelperWithGold,
  selectActiveHelper,
} from './goldEconomy';
import { getHelperAttackParticleStyle } from './helperCompanion';
import {
  applyGameplayProgressionEvent,
  claimAchievementReward,
  claimDailyQuestReward,
  createInitialProgressionState,
  getAchievementsView,
  getCompletedAchievementHistory,
  getCompletedDailyQuestHistory,
  getDailyQuestsView,
} from './progressionSystem';

function ensureGhosts(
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

function forceEscape(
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

// ============================================================================
// AŞAMA 3: Oynanış Mekanikleri ve Görsel Geri Bildirimler
// ============================================================================

test('Stage 3.1 — Bataklık Kalkanı blocks all escaped ghosts across ALL 5 difficulties & resumes on expiry', () => {
  const rng = () => 0.45;
  for (const difficulty of DIFFICULTY_ORDER) {
    const state = createInitialState(430, 900, 0, difficulty);
    startGame(state, rng, 1, difficulty, false);
    ensureGhosts(state, 3, rng);

    const act = activateAbility(state, 'ability_swamp_shield');
    assert.equal(act.ok, true, `Shield must activate on ${difficulty}`);

    // Escape 3 ghosts simultaneously -> 0 added to escape quota, 0 life lost
    for (const g of state.ghosts) {
      g.lifecycle = 'sinking';
      g.phaseDuration = 0.04;
      g.phaseTime = 0.035;
      g.emergeProgress = 0.04;
    }
    stepGame(state, 0.05, rng);
    assert.equal(state.missedCount, 0, `Shield must block all escapes on ${difficulty}`);

    // Let 5s shield expire -> normal escape quota resumes
    for (let i = 0; i < 120; i++) {
      stepGame(state, 0.05, rng);
    }
    assert.equal(state.abilities.shieldRemaining, 0);
    forceEscape(state, rng);
    assert.ok(state.missedCount >= 1, `Normal escape quota must resume after expiry on ${difficulty}`);
  }
});

test('Stage 3.2 — 2s Level-End Ghost Retreat blocks inputs, helper attacks, spawns, and rewards', () => {
  const rng = () => 0.45;
  const state = createInitialState(430, 900, 0, 'normal');
  startGame(state, rng, 1, 'normal', false);
  setActiveHelperCompanion(state, 'helper_mushroom', 1, true);
  state.helperCompanion.autoAttackTimerSec = 11.98; // right before firing

  const ghosts = ensureGhosts(state, 3, rng);
  assert.ok(ghosts.length >= 2);
  const xpBefore = state.levelXp;
  const coinsBefore = state.runCoins;
  const scoreBefore = state.score;
  const missBefore = state.missedCount;
  const autoCatchBefore = state.helperCompanion.autoCatchCount;

  enterLevelCompleteRetreat(state, 2.0);
  const countAtStart = state.ghosts.length;

  // Player tap during retreat is ignored
  const sp = state.spawnPoints.find((p) => p.id === ghosts[0].spawnId)!;
  const bounds = getGhostVisualBounds(ghosts[0], sp, state.swampMesh);
  assert.equal(handlePointerTap(state, bounds.cx, bounds.hitCy, rng).hit, false);

  // Advance full 2.1s retreat
  for (let i = 0; i < 42; i++) {
    stepGame(state, 0.05, rng);
    assert.ok(state.ghosts.length <= countAtStart, 'No new ghosts may spawn during retreat');
  }

  assert.equal(state.ghosts.length, 0, 'Zero active ghosts when level-complete modal opens');
  assert.equal(state.levelXp, xpBefore);
  assert.equal(state.runCoins, coinsBefore);
  assert.equal(state.score, scoreBefore);
  assert.equal(state.missedCount, missBefore);
  assert.equal(state.helperCompanion.autoCatchCount, autoCatchBefore);
});

test('Stage 3.3 & 3.4 — Quest/Achievement single-claim auto-replacement + single heart-loss pulse', () => {
  const testDate = new Date(2026, 7, 10, 12, 0, 0);
  let prog = createInitialProgressionState(testDate);
  let wallet = createInitialGoldWallet();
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
        comboReachedX5ThisCatch: i === 5,
        coinsAwarded: 2,
      },
      testDate
    ).state;
  }
  const completedQuest = getDailyQuestsView(prog, 'normal').find((q) => q.completed)!;
  assert.ok(completedQuest);

  const q1 = claimDailyQuestReward(prog, wallet, completedQuest.id, 'normal');
  assert.equal(q1.ok, true);
  const qDup = claimDailyQuestReward(q1.nextState, q1.nextWallet, completedQuest.id, 'normal');
  assert.equal(qDup.ok, false);
  assert.equal(qDup.duplicate, true);
  assert.equal(
    getDailyQuestsView(q1.nextState, 'normal').some((q) => q.id === completedQuest.id),
    false
  );
  assert.equal(
    getCompletedDailyQuestHistory(q1.nextState).some((h) => h.instanceId === completedQuest.id),
    true
  );

  const ach = getAchievementsView(q1.nextState).find((a) => a.id === 'ach_catch_100')!;
  assert.equal(ach.completed, true);
  const a1 = claimAchievementReward(q1.nextState, q1.nextWallet, 'ach_catch_100');
  assert.equal(a1.ok, true);
  const aDup = claimAchievementReward(a1.nextState, a1.nextWallet, 'ach_catch_100');
  assert.equal(aDup.ok, false);
  assert.equal(aDup.duplicate, true);
  assert.equal(
    getCompletedAchievementHistory(a1.nextState).some((h) => h.id === 'ach_catch_100'),
    true
  );
  const nextAch = getAchievementsView(a1.nextState).find((a) => a.id.startsWith('ach_catch_100__t'))!;
  assert.equal(nextAch.progress, 0);

  // Heart loss pulse fires strictly once per life loss
  const rng = () => 0.45;
  const s = createInitialState(430, 900, 0, 'master');
  startGame(s, rng, 1, 'master', false);
  const quota = getMaxEscapedGhosts('master');
  let guard = 0;
  while (s.missedCount < quota - 1 && guard < 40) {
    forceEscape(s, rng);
    guard++;
  }
  assert.equal(s.lifeLossTick, 0);
  forceEscape(s, rng);
  assert.equal(s.lifeLossTick, 1);
  assert.equal(getHudSnapshot(s).lifeLossTick, 1);
});

// ============================================================================
// AŞAMA 4: Mağaza, Altın Ekonomisi ve Günlük İndirimler
// ============================================================================

test('Stage 4 — USTA gold advantage, dual locks, balanced daily deals, multi-buy 1x-3x, rollback & idempotency', () => {
  // USTA gold advantage strictly exceeds lower difficulties
  assert.ok(
    getDifficultyGoldMultiplier('master') > getDifficultyGoldMultiplier('hard') &&
      getDifficultyGoldMultiplier('hard') > getDifficultyGoldMultiplier('normal'),
    'USTA gold multiplier must exceed lower difficulties'
  );
  const normalReward = calculateLevelClearGold(5, 3, 'normal', 0);
  const masterReward = calculateLevelClearGold(5, 3, 'master', 0);
  assert.ok(
    masterReward > normalReward,
    `USTA gold reward (${masterReward}) must exceed Ergen (${normalReward})`
  );

  // Gold chest dual lock enforced
  const goldChestLock = GOLD_SHOP_DUAL_LOCKS.shop_chest_gold;
  assert.ok(goldChestLock);
  assert.equal(
    evaluateShopPurchaseLock({
      paymentCurrency: 'gold',
      requiredLevel: goldChestLock.requiredLevel,
      requiredDifficulty: goldChestLock.requiredDifficulty,
      playerMaxLevel: 1,
      unlockedDifficulties: ['very_easy'],
    }).allowed,
    false
  );
  assert.equal(
    evaluateShopPurchaseLock({
      paymentCurrency: 'gold',
      requiredLevel: goldChestLock.requiredLevel,
      requiredDifficulty: goldChestLock.requiredDifficulty,
      playerMaxLevel: goldChestLock.requiredLevel,
      unlockedDifficulties: ['very_easy', goldChestLock.requiredDifficulty],
    }).allowed,
    true
  );

  // Daily mixed deals: identical on same day across reloads, rotates next day, both gold & diamond present
  const day1Morning = Date.UTC(2026, 8, 1, 8, 0, 0);
  const day1Evening = Date.UTC(2026, 8, 1, 21, 30, 0);
  const day2Morning = Date.UTC(2026, 8, 2, 8, 0, 0);

  let cw = creditCrystalsToWallet(createInitialSwampCrystalWallet(day1Morning), {
    amount: 200,
    source: 'boss_victory',
    label: 'Seed',
    timestampMs: day1Morning,
  }).wallet;
  let gw = creditGoldToWallet(createInitialGoldWallet(), {
    amount: 5000,
    source: 'level_clear',
    label: 'Seed',
    timestampMs: day1Morning,
  }).wallet;

  const snap1a = getDailyDealsSnapshot(cw, day1Morning);
  const snap1b = getDailyDealsSnapshot(
    normalizeSwampCrystalWallet(JSON.parse(JSON.stringify(cw)), day1Evening),
    day1Evening
  );
  assert.deepEqual(
    snap1a.mixedOffers.map((o) => [o.id, o.currency, o.title, o.baseUnitPrice, o.baseDailyDiscountPercent]),
    snap1b.mixedOffers.map((o) => [o.id, o.currency, o.title, o.baseUnitPrice, o.baseDailyDiscountPercent])
  );
  assert.equal(snap1a.mixedOffers.some((o) => o.currency === 'gold'), true);
  assert.equal(snap1a.mixedOffers.some((o) => o.currency === 'crystal'), true);

  // Verify diamond reference balance guideline (1 Elmas ≈ 50 Altın)
  assert.equal(DIAMOND_TO_GOLD_BALANCE_RATIO, 50);

  const snap2 = getDailyDealsSnapshot(cw, day2Morning);
  assert.notEqual(snap1a.dateKey, snap2.dateKey);
  const sig1 = snap1a.mixedOffers.map((o) => `${o.currency}:${o.title}:${o.baseDailyDiscountPercent}`).join('|');
  const sig2 = snap2.mixedOffers.map((o) => `${o.currency}:${o.title}:${o.baseDailyDiscountPercent}`).join('|');
  assert.notEqual(sig1, sig2, 'Daily refresh must generate fresh offers on a new day');

  // Multi-buy 1x / 2x / 3x discounts + cap + 4th blocked + insufficient balance preserves state
  assert.equal(DAILY_DEAL_MULTI_BUY_CONFIG.bonusDiscountByQuantity[1], 0);
  assert.equal(DAILY_DEAL_MULTI_BUY_CONFIG.bonusDiscountByQuantity[2], 2);
  assert.equal(DAILY_DEAL_MULTI_BUY_CONFIG.bonusDiscountByQuantity[3], 4);
  assert.equal(calculateDailyDealMultiBuyPricing(100, 25, 4), null);

  const poorGw = createInitialGoldWallet();
  const poorCw = createInitialSwampCrystalWallet(day1Morning);
  const goldOffer = snap1a.mixedOffers.find((o) => o.currency === 'gold')!;
  const failBuy = purchaseDailyMixedDeal(poorCw, poorGw, goldOffer.id, 1, { trustedNowMs: day1Morning });
  assert.equal(failBuy.ok, false);
  assert.equal(failBuy.nextGoldWallet.balance, poorGw.balance);
  assert.deepEqual(failBuy.nextGoldWallet.abilityCharges, poorGw.abilityCharges);

  // Reject multi-buy 2x -> single-unit 1x succeeds once -> 2nd purchase blocked
  const abilityId = goldOffer.abilityId!;
  const chargesBefore = gw.abilityCharges[abilityId] ?? 0;
  const reject2 = purchaseDailyMixedDeal(cw, gw, goldOffer.id, 2, { trustedNowMs: day1Morning });
  assert.equal(reject2.ok, false);

  const buy1 = purchaseDailyMixedDeal(cw, gw, goldOffer.id, 1, {
    trustedNowMs: day1Morning,
  });
  assert.equal(buy1.ok, true);
  assert.equal(buy1.nextGoldWallet.abilityCharges[abilityId], chargesBefore + 1);
  assert.equal(buy1.nextGoldWallet.balance, gw.balance - goldOffer.pricingByQty[1].finalTotalPrice);

  const buy2nd = purchaseDailyMixedDeal(buy1.nextCrystalWallet, buy1.nextGoldWallet, goldOffer.id, 1, {
    trustedNowMs: day1Morning,
  });
  assert.equal(buy2nd.ok, false);
  assert.equal(buy2nd.nextGoldWallet.balance, buy1.nextGoldWallet.balance);
});

// ============================================================================
// AŞAMA 5: Altı Temel Yardımcı Hayaletin Entegrasyonu
// ============================================================================

test('Stage 5.1–5.3 — Exact prices, cheapest-to-most-expensive order, dynamic resort, sprites & 6 distinct attack styles', () => {
  const sortedBasic = getSortedCatalogHelpers('basic');
  assert.deepEqual(
    sortedBasic.map((h) => [h.id, h.name, h.price, h.portraitSrc]),
    [
      ['helper_mushroom', 'Mantar Hayalet', 4000, '/assets/helpers/mantar_level_1.png'],
      ['helper_candle', 'Mum Hayalet', 4000, '/assets/helpers/mum_level_1.png'],
      ['helper_pirate', 'Korsan Hayalet', 4500, '/assets/helpers/korsan_level_1.png'],
      ['helper_slime', 'Balçık Hayalet', 4500, '/assets/helpers/balcik_level_1.png'],
      ['helper_detective', 'Dedektif Hayalet', 5000, '/assets/helpers/dedektif_level_1.png'],
      ['helper_pumpkin', 'Kabak Hayalet', 5000, '/assets/helpers/kabak_level_1.png'],
    ]
  );

  // Dynamic sorting automatically reorders when central prices change
  const dynamicallyResorted = getSortedCatalogHelpers('basic', {
    helper_pumpkin: 3500,
    helper_mushroom: 6000,
  });
  assert.equal(dynamicallyResorted[0].id, 'helper_pumpkin');
  assert.equal(dynamicallyResorted[dynamicallyResorted.length - 1].id, 'helper_mushroom');

  // Distinct character-matched attack visual styles for all 6 basic helpers
  assert.equal(getHelperAttackParticleStyle('helper_mushroom'), 'spores');
  assert.equal(getHelperAttackParticleStyle('helper_candle'), 'candle_flame');
  assert.equal(getHelperAttackParticleStyle('helper_pirate'), 'pirate_blade');
  assert.equal(getHelperAttackParticleStyle('helper_slime'), 'sticky_slime');
  assert.equal(getHelperAttackParticleStyle('helper_detective'), 'detective_scan');
  assert.equal(getHelperAttackParticleStyle('helper_pumpkin'), 'pumpkin_seeds');
});

test('Stage 5.4–5.7 — Purchase, persistence, single-active switching, timer stop, real gameplay attacks & zero double-reward for all 6 basic helpers', () => {
  const basicIds: readonly CatalogHelperId[] = [
    'helper_mushroom',
    'helper_candle',
    'helper_pirate',
    'helper_slime',
    'helper_detective',
    'helper_pumpkin',
  ];

  // Unowned helper cannot be equipped
  let wallet = createInitialGoldWallet();
  assert.equal(selectActiveHelper(wallet, 'helper_mushroom', { persist: false }).ok, false);

  // Insufficient gold cannot buy
  const poorBuy = purchaseCatalogHelperWithGold(
    wallet,
    'helper_mushroom',
    { playerMaxLevel: 20, unlockedDifficulties: DIFFICULTY_ORDER },
    { persist: false }
  );
  assert.equal(poorBuy.ok, false);
  assert.equal(poorBuy.code, 'INSUFFICIENT_GOLD');

  // Fund exact total (4000 + 4000 + 4500 + 4500 + 5000 + 5000 = 27000) and buy all 6
  wallet = creditGoldToWallet(wallet, {
    amount: 27000,
    source: 'level_clear',
    label: 'Seed',
  }).wallet;

  for (const id of basicIds) {
    const expectedPrice = CATALOG_HELPER_DEFINITIONS[id].price;
    const beforeBal = wallet.balance;
    const buy = purchaseCatalogHelperWithGold(
      wallet,
      id,
      { playerMaxLevel: 20, unlockedDifficulties: DIFFICULTY_ORDER },
      { persist: false }
    );
    assert.equal(buy.ok, true, `Should purchase ${id}`);
    assert.equal(buy.spentGold, expectedPrice);
    assert.equal(buy.wallet.balance, beforeBal - expectedPrice);
    wallet = buy.wallet;

    // Duplicate purchase strictly rejected
    const dupBuy = purchaseCatalogHelperWithGold(
      wallet,
      id,
      { playerMaxLevel: 20, unlockedDifficulties: DIFFICULTY_ORDER },
      { persist: false }
    );
    assert.equal(dupBuy.ok, false);
    assert.equal(dupBuy.code, 'ALREADY_OWNED');
  }
  assert.equal(wallet.balance, 0);

  // Permanent persistence & price-ascending owned helper list order
  const reloaded = normalizeGoldWallet(JSON.parse(JSON.stringify(wallet)));
  assert.deepEqual(getOwnedHelperIds(reloaded), basicIds);

  // Real gameplay test for ALL 6 basic helpers: attack fires at 12s, updates XP/combo/score, emits beam FX, never double-rewards, switching resets timer!
  const rng = () => 0.45;
  for (let idx = 0; idx < basicIds.length; idx++) {
    const id = basicIds[idx];
    const nextId = basicIds[(idx + 1) % basicIds.length];

    const state = createInitialState(430, 900, 0, 'normal');
    startGame(state, rng, 1, 'normal', false);
    setActiveHelperCompanion(state, id, 1, true);
    const ghosts = ensureGhosts(state, 2, rng);
    assert.ok(ghosts.length >= 1);
    ghosts[0].maxHp = 1;
    ghosts[0].hp = 1;

    // Disabled helper never attacks
    setActiveHelperCompanion(state, id, 1, false);
    state.helperCompanion.autoAttackTimerSec = 11.99;
    stepGame(state, 0.05, rng);
    assert.equal(state.helperCompanion.autoCatchCount, 0);

    // Enable and advance to 12.0s -> real attack triggers
    setActiveHelperCompanion(state, id, 1, true);
    state.helperCompanion.autoAttackTimerSec = 11.98;
    const scoreBefore = state.score;
    const xpBefore = state.levelXp;
    const caughtBefore = state.caughtCount;
    stepGame(state, 0.05, rng);

    assert.equal(state.helperCompanion.autoCatchCount, 1, `${id} must execute 1 real attack at 12s`);
    assert.ok(state.helperCompanion.activeAttackFx.some((fx) => fx.helperId === id), `${id} must emit signature attack FX`);
    assert.ok(state.score > scoreBefore, `${id} attack must award real score`);
    assert.ok(state.levelXp > xpBefore, `${id} attack must award real XP`);
    assert.equal(state.caughtCount, caughtBefore + 1, `${id} must catch target exactly once`);
    assert.ok(state.streak >= 1, `${id} attack must update combo streak`);

    // Attempting to hit the already-scored ghost grants 0 extra reward
    const scoredGhostId = [...state.scoredGhostIds][0];
    assert.ok(scoredGhostId !== undefined);
    const dupTap = handlePointerTap(state, state.width * 0.5, state.height * 0.5, rng, {
      source: 'phoenix_helper',
      targetGhostId: scoredGhostId,
    });
    assert.equal(dupTap.hit, false);

    // Switching helper immediately zeroes previous helper's timer & clears active FX
    state.helperCompanion.autoAttackTimerSec = 9.5;
    setActiveHelperCompanion(state, nextId, 1, true);
    assert.equal(state.helperCompanion.helperId, nextId);
    assert.equal(state.helperCompanion.autoAttackTimerSec, 0);
    assert.equal(state.helperCompanion.activeAttackFx.length, 0);
  }
});
