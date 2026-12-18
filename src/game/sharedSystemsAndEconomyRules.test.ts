import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { ABILITY_DEFINITIONS, ABILITY_IDS } from './abilities';
import {
  createInitialSwampCrystalWallet,
  getDailyDealsSnapshot,
  getMagicItemPackOptions,
  loadSwampCrystalWallet,
  purchaseDailyMixedDeal,
  purchaseShopChestMultiBuy,
  saveSwampCrystalWallet,
  type SwampCrystalWalletState,
} from './crystalAndShopSystem';
import { DIFFICULTY_ORDER, getMaxEscapedGhosts } from './difficulty';
import {
  calculateShopMultiBuyPricing,
  evaluateShopPurchaseLock,
  GOLD_SHOP_DUAL_LOCKS,
  SHOP_MULTI_BUY_CONFIG,
} from './economyConfig';
import {
  activateAbility,
  createInitialState,
  enterLevelCompleteRetreat,
  getGhostVisualBounds,
  getHudSnapshot,
  handlePointerTap,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import {
  createInitialGoldWallet,
  loadGoldWallet,
  purchaseAbilityPack,
  saveGoldWallet,
} from './goldEconomy';
import { getLevel11To20SceneryLayout } from './level11To20Scenery';
import { getLevel1To10SceneryLayout, SWAMP_GHOST_SIGN_TEXT } from './levelScenery';
import { getLevelConfig } from './levels';
import {
  applyGameplayProgressionEvent,
  claimAchievementReward,
  claimDailyQuestReward,
  createInitialProgressionState,
  getAchievementsView,
  getDailyQuestsView,
  loadProgressionState,
  saveProgressionState,
} from './progressionSystem';
import { resolveSharedLevelScenery } from './sharedLevelScenery';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string): string | null {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      map.set(key, value);
    },
    removeItem(key: string): void {
      map.delete(key);
    },
  };
}

function ensureRealGhosts(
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
  for (let i = 0; i < 12; i++) {
    stepGame(state, 0.04, rng);
  }
  return state.ghosts.filter((g) => !g.isBoss && g.lifecycle !== 'dying');
}

function forceSingleGhostEscape(
  state: ReturnType<typeof createInitialState>,
  rng: () => number = () => 0.45
): boolean {
  let g = state.ghosts.find(
    (x) => !x.isBoss && !x.ambient && !x.noMissPenalty && x.lifecycle !== 'dying' && x.kind !== 'prankster'
  );
  let guard = 0;
  while (!g && guard < 40) {
    spawnRandomGhost(state, rng);
    g = state.ghosts.find(
      (x) => !x.isBoss && !x.ambient && !x.noMissPenalty && x.lifecycle !== 'dying' && x.kind !== 'prankster'
    );
    if (!g) stepGame(state, 0.04, rng);
    guard++;
  }
  if (!g) return false;
  g.lifecycle = 'sinking';
  g.phaseDuration = 0.04;
  g.phaseTime = 0.036;
  g.emergeProgress = 0.03;
  stepGame(state, 0.05, rng);
  return true;
}

// ============================================================================
// TEST 1: Unified 74px Ghost Notice Component across all levels & future levels
// ============================================================================
test('1. Hayalet bildirimi tüm seviyelerde ortak SwampNoticeCard bileşeni ve sabit 74px yükseklikle tanımlıdır', () => {
  const noticeSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/SwampNoticeCard.tsx'),
    'utf8'
  );
  assert.match(noticeSrc, /h-\[74px\]\s+min-h-\[74px\]\s+max-h-\[74px\]/);
  assert.match(noticeSrc, /overflow-hidden/);
  assert.match(noticeSrc, /line-clamp-2/);

  const hudSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/GameHud.tsx'),
    'utf8'
  );
  const noticeUsages = hudSrc.match(/<SwampNoticeCard\b/g) ?? [];
  assert.ok(noticeUsages.length >= 6, `Expected >= 6 SwampNoticeCard usages, got ${noticeUsages.length}`);
});

// ============================================================================
// TEST 2: Heart loss animation triggers strictly once per actual life loss
// ============================================================================
test('2. Can kaybında kalp animasyon sayacı yalnızca gerçek can kaybında bir kez artar', () => {
  const rng = () => 0.45;
  const state = createInitialState(400, 800, 0, 'master');
  startGame(state, rng, 1, 'master', false);
  const quota = getMaxEscapedGhosts('master'); // 10

  assert.equal(getHudSnapshot(state).lives, 3);
  assert.equal(getHudSnapshot(state).lifeLossTick, 0);

  // Drive escapes right up to quota - 1: zero lives lost, lifeLossTick stays 0
  let safety = 0;
  while (state.missedCount < quota - 1 && safety < 40) {
    forceSingleGhostEscape(state, rng);
    safety++;
  }
  assert.equal(state.missedCount, quota - 1);
  assert.equal(state.lives, 3);
  assert.equal(getHudSnapshot(state).lifeLossTick, 0);

  // Trigger the exact quota escape -> 1 life lost -> lifeLossTick increments strictly once (0 -> 1)
  forceSingleGhostEscape(state, rng);
  assert.equal(state.lives, 2);
  assert.equal(getHudSnapshot(state).lifeLossTick, 1);

  // Idle frames with no additional life loss MUST NOT re-trigger heart pulse
  stepGame(state, 0.15, rng);
  stepGame(state, 0.15, rng);
  assert.equal(getHudSnapshot(state).lifeLossTick, 1);
});

// ============================================================================
// TEST 3: Claiming a completed quest removes it & adds a fresh quest at 0 progress
// ============================================================================
test('3. Tamamlanan görev ödülü alındığında listeden kalkar ve yerine 0 ilerlemeyle yeni görev gelir', () => {
  const now = new Date(Date.UTC(2026, 6, 12, 10, 0, 0));
  let prog = createInitialProgressionState(now);
  let gold = createInitialGoldWallet(0);

  const beforeViews = getDailyQuestsView(prog, 'normal');
  assert.ok(beforeViews.length >= 3);

  // Drive real gameplay events so at least one daily quest completes
  for (let i = 0; i < 120; i++) {
    prog = applyGameplayProgressionEvent(
      prog,
      {
        type: 'ghost_caught',
        ghostId: i + 1,
        kind: 'normal',
        isBoss: false,
        level: 5,
        difficulty: 'normal',
        comboMultiplier: 5,
        comboReachedX5ThisCatch: i === 5,
        coinsAwarded: 2,
      },
      now
    ).state;
  }

  const readyView = getDailyQuestsView(prog, 'normal').find((q) => q.completed && !q.claimed);
  assert.ok(readyView, 'At least one daily quest should be completed and claimable');

  const claimRes = claimDailyQuestReward(prog, gold, readyView.id, 'normal');
  assert.equal(claimRes.ok, true);
  assert.ok(claimRes.nextWallet.balance > gold.balance);
  prog = claimRes.nextState;
  gold = claimRes.nextWallet;

  const afterViews = getDailyQuestsView(prog, 'normal');
  assert.equal(
    afterViews.some((q) => q.id === readyView.id),
    false,
    'Claimed quest must be removed from active daily quest list'
  );
  assert.equal(afterViews.length, beforeViews.length);

  const replacement = afterViews.find((q) => !beforeViews.some((prev) => prev.id === q.id));
  assert.ok(replacement, 'A new replacement quest must be inserted');
  assert.equal(replacement.progress, 0, 'Replacement quest must start at 0 progress');
  assert.equal(replacement.claimed, false);

  // Double-claim protection on the already-claimed quest ID
  const dupClaim = claimDailyQuestReward(prog, gold, readyView.id, 'normal');
  assert.equal(dupClaim.ok, false);
  assert.equal(dupClaim.duplicate, true);
  assert.equal(dupClaim.nextWallet.balance, gold.balance);
});

// ============================================================================
// TEST 4: Achievement reward cannot be claimed twice & unlocks next tier cleanly
// ============================================================================
test('4. Başarım ödülü iki kez alınamaz ve çok aşamalı başarımda sonraki aşama açılır', () => {
  const now = new Date(Date.UTC(2026, 6, 12, 11, 0, 0));
  let prog = createInitialProgressionState(now);
  const gold = createInitialGoldWallet(0);

  // Trigger catch-count achievement stage 1 (100 catches) via real events
  for (let i = 0; i < 110; i++) {
    prog = applyGameplayProgressionEvent(
      prog,
      {
        type: 'ghost_caught',
        ghostId: i + 1,
        kind: 'normal',
        isBoss: false,
        level: 1,
        difficulty: 'normal',
        comboMultiplier: 2,
        comboReachedX5ThisCatch: false,
        coinsAwarded: 2,
      },
      now
    ).state;
  }

  const claimable = getAchievementsView(prog).find((a) => a.id === 'ach_catch_100' && a.completed && !a.claimed);
  assert.ok(claimable, 'Expected ach_catch_100 to be completed and claimable');

  const claim1 = claimAchievementReward(prog, gold, claimable.id);
  assert.equal(claim1.ok, true);
  assert.ok(claim1.nextWallet.balance > gold.balance);
  const goldAfterClaim1 = claim1.nextWallet.balance;

  // Immediate duplicate claim MUST fail with zero extra gold
  const claimDup = claimAchievementReward(claim1.nextState, claim1.nextWallet, claimable.id);
  assert.equal(claimDup.ok, false);
  assert.equal(claimDup.duplicate, true);
  assert.equal(claimDup.nextWallet.balance, goldAfterClaim1);

  // Multi-stage achievement unlocks next stage starting cleanly at 0 progress
  const nextStage = getAchievementsView(claim1.nextState).find((a) =>
    a.id.startsWith('ach_catch_100__t')
  );
  assert.ok(nextStage, 'Next multi-stage achievement tier must unlock cleanly');
  assert.equal(nextStage.progress, 0);
});

// ============================================================================
// TEST 5: Level-end ghost retreat completes within 2s with zero extra actions/rewards
// ============================================================================
test('5. Seviye bitişinde hayaletler 2 saniye içinde geri çekilir, yeni saldırı/spawn/ödül oluşmaz', () => {
  const rng = () => 0.45;
  const state = createInitialState(400, 800, 0, 'normal');
  startGame(state, rng, 3, 'normal', false);
  const ghosts = ensureRealGhosts(state, 3, rng);
  assert.ok(ghosts.length >= 2);

  const scoreBefore = state.score;
  const livesBefore = state.lives;
  const missedBefore = state.missedCount;

  enterLevelCompleteRetreat(state, 2.0);
  assert.equal(state.levelCompleteRetreatTimer, 2.0);
  for (const g of state.ghosts) {
    assert.equal(g.noMissPenalty, true);
  }

  // Tapping a retreating ghost MUST be blocked (zero extra catch/reward)
  const sp = state.spawnPoints.find((s) => s.id === ghosts[0].spawnId)!;
  const bounds = getGhostVisualBounds(ghosts[0], sp, state.swampMesh);
  const tapRes = handlePointerTap(state, bounds.cx, bounds.cy, rng);
  assert.equal(tapRes.hit, false);
  assert.equal(state.score, scoreBefore);

  // Step through full 2.0s retreat window
  for (let i = 0; i < 42; i++) {
    stepGame(state, 0.05, rng);
  }
  assert.equal(state.levelCompleteRetreatTimer, 0);
  assert.equal(state.ghosts.length, 0, 'All retreating ghosts must cleanly finish sinking within 2s');
  assert.equal(state.lives, livesBefore);
  assert.equal(state.missedCount, missedBefore);
  assert.equal(state.score, scoreBefore);
});

// ============================================================================
// TEST 6: Bataklık Kalkanı active blocks multiple escaped ghosts across all difficulties
// ============================================================================
test('6. Bataklık Kalkanı aktifken tüm zorluklarda birden fazla kaçan hayalet kotayı artırmaz ve can düşürmez', () => {
  const rng = () => 0.45;
  for (const diff of DIFFICULTY_ORDER) {
    const state = createInitialState(400, 800, 0, diff);
    startGame(state, rng, 2, diff, false);
    ensureRealGhosts(state, 3, rng);

    const act = activateAbility(state, 'ability_swamp_shield');
    assert.equal(act.ok, true, `Shield must activate on ${diff}`);
    assert.ok(state.abilities.shieldRemaining > 0);

    // Force 12 ghosts to escape while shield is active (exceeds even Hard quota of 10!)
    for (let i = 0; i < 12; i++) {
      forceSingleGhostEscape(state, rng);
    }

    assert.equal(state.missedCount, 0, `Shield must block escape quota on ${diff}`);
    assert.equal(state.lives, 3, `Shield must prevent all life loss on ${diff}`);
    assert.equal(state.lifeLossTick, 0);
  }
});

// ============================================================================
// TEST 7: When Bataklık Kalkanı expires, normal escape quota resumes cleanly
// ============================================================================
test('7. Bataklık Kalkanı bittiğinde normal kaçış kotası sıfırlanmadan ve geriye dönük ceza olmadan devam eder', () => {
  const rng = () => 0.45;
  const state = createInitialState(400, 800, 0, 'hard');
  startGame(state, rng, 2, 'hard', false);

  // Pre-existing 3 escaped ghosts before activating shield
  while (state.missedCount < 3) {
    forceSingleGhostEscape(state, rng);
  }
  assert.equal(state.missedCount, 3);

  // Activate shield and let 5 ghosts escape -> count stays strictly at 3
  const act = activateAbility(state, 'ability_swamp_shield');
  assert.equal(act.ok, true);
  for (let i = 0; i < 5; i++) {
    forceSingleGhostEscape(state, rng);
  }
  assert.equal(state.missedCount, 3);

  // Let shield expire cleanly
  state.abilities.shieldRemaining = 0.04;
  stepGame(state, 0.08, rng);
  assert.equal(state.abilities.shieldRemaining, 0);
  assert.equal(state.missedCount, 3, 'No retroactive penalty or quota reset when shield ends');

  // Next escaped ghost increments quota normally (3 -> 4)
  forceSingleGhostEscape(state, rng);
  assert.equal(state.missedCount, 4);
});

// ============================================================================
// TEST 8: Gold purchase dual-lock requires BOTH level AND difficulty
// ============================================================================
test('8. Altınla satın alımlarda hem seviye hem zorluk koşulu birlikte kontrol edilir', () => {
  const rule = GOLD_SHOP_DUAL_LOCKS.ability_magic_lantern_3x;
  assert.ok(rule);

  const missDiff = evaluateShopPurchaseLock({
    paymentCurrency: 'gold',
    requiredLevel: rule.requiredLevel,
    requiredDifficulty: rule.requiredDifficulty,
    playerMaxLevel: rule.requiredLevel + 4,
    unlockedDifficulties: ['very_easy'],
  });
  assert.equal(missDiff.allowed, false);

  const missLevel = evaluateShopPurchaseLock({
    paymentCurrency: 'gold',
    requiredLevel: rule.requiredLevel,
    requiredDifficulty: rule.requiredDifficulty,
    playerMaxLevel: rule.requiredLevel - 1,
    unlockedDifficulties: ['very_easy', rule.requiredDifficulty],
  });
  assert.equal(missLevel.allowed, false);

  const bothOk = evaluateShopPurchaseLock({
    paymentCurrency: 'gold',
    requiredLevel: rule.requiredLevel,
    requiredDifficulty: rule.requiredDifficulty,
    playerMaxLevel: rule.requiredLevel,
    unlockedDifficulties: ['very_easy', rule.requiredDifficulty],
  });
  assert.equal(bothOk.allowed, true);
});

// ============================================================================
// TEST 9: Real-money items are NEVER blocked by level or difficulty locks
// ============================================================================
test('9. Gerçek para ile alınan ürünlerde seviye veya zorluk kilidi asla uygulanmaz', () => {
  const realMoneyEval = evaluateShopPurchaseLock({
    paymentCurrency: 'real_money',
    requiredLevel: 20,
    requiredDifficulty: 'hard',
    playerMaxLevel: 1,
    unlockedDifficulties: ['very_easy'],
  });
  assert.equal(realMoneyEval.allowed, true);
  assert.equal(realMoneyEval.reason, null);
});

// ============================================================================
// TEST 10: Daily deals stay fixed on the same day across reloads (mixed gold & crystal)
// ============================================================================
test('10. Günlük fırsatlar aynı gün içinde yeniden açıldığında sabit kalır ve karma para birimli tekil teklifler sunar', () => {
  const storage = createMemoryStorage();
  const dayMs = Date.UTC(2026, 7, 20, 12, 0, 0);
  const wallet = createInitialSwampCrystalWallet(dayMs);
  saveSwampCrystalWallet(wallet, storage);

  const snap1 = getDailyDealsSnapshot(wallet, dayMs);
  const reloaded = loadSwampCrystalWallet(storage, dayMs + 3_600_000);
  const snap2 = getDailyDealsSnapshot(reloaded, dayMs + 3_600_000);

  assert.equal(snap1.dateKey, snap2.dateKey);
  assert.deepEqual(
    snap1.mixedOffers.map((o) => ({
      id: o.id,
      title: o.title,
      currency: o.currency,
      baseUnitPrice: o.baseUnitPrice,
      baseDailyDiscountPercent: o.baseDailyDiscountPercent,
    })),
    snap2.mixedOffers.map((o) => ({
      id: o.id,
      title: o.title,
      currency: o.currency,
      baseUnitPrice: o.baseUnitPrice,
      baseDailyDiscountPercent: o.baseDailyDiscountPercent,
    }))
  );

  const currencies = new Set(snap1.mixedOffers.map((o) => o.currency));
  assert.equal(currencies.has('gold'), true);
  assert.equal(currencies.has('crystal'), true);
  for (const offer of snap1.mixedOffers) {
    assert.ok(offer.currency === 'gold' || offer.currency === 'crystal');
  }
});

// ============================================================================
// TEST 11: Multi-buy exact discount rates: 1x = 0%, 2x = 2%, 3x = 4% off total
// ============================================================================
test('11. Çoklu satın almada 1 adet %0, 2 adet %2, 3 adet %4 toplam indirim uygular', () => {
  assert.equal(SHOP_MULTI_BUY_CONFIG.maxQuantity, 3);

  const p1 = calculateShopMultiBuyPricing(100, 1)!;
  const p2 = calculateShopMultiBuyPricing(100, 2)!;
  const p3 = calculateShopMultiBuyPricing(100, 3)!;

  assert.equal(p1.discountPercent, 0);
  assert.equal(p1.finalTotalPrice, 100);

  assert.equal(p2.discountPercent, 2);
  assert.equal(p2.originalTotalPrice, 200);
  assert.equal(p2.finalTotalPrice, 196);

  assert.equal(p3.discountPercent, 4);
  assert.equal(p3.originalTotalPrice, 300);
  assert.equal(p3.finalTotalPrice, 288);

  for (const id of ABILITY_IDS) {
    const base = ABILITY_DEFINITIONS[id].price;
    const packs = getMagicItemPackOptions(id);
    assert.deepEqual(
      packs.map((p) => p.packSize),
      [1]
    );
    assert.equal(packs[0].goldPrice, base);
    assert.equal(packs[0].savingsPercent, 0);
  }
});

// ============================================================================
// TEST 12: Purchasing 4 or more units in a single transaction is strictly rejected
// ============================================================================
test('12. Tek işlemde 4 veya daha fazla adet satın alma kesin olarak engellenir', () => {
  assert.equal(calculateShopMultiBuyPricing(100, 4), null);
  assert.equal(calculateShopMultiBuyPricing(100, 5), null);
  assert.equal(calculateShopMultiBuyPricing(100, 0), null);

  const gold = createInitialGoldWallet(5000);
  const crystal: SwampCrystalWalletState = {
    ...createInitialSwampCrystalWallet(Date.UTC(2026, 7, 20)),
    balance: 500,
  };

  const ability4 = purchaseAbilityPack(gold, 'ability_magic_lantern', 4, 300);
  assert.equal(ability4.ok, false);
  assert.equal(ability4.code, 'MAX_QUANTITY_EXCEEDED');
  assert.equal(ability4.wallet.balance, 5000);
  assert.equal(ability4.wallet.abilityCharges.ability_magic_lantern, 0);

  const chest4 = purchaseShopChestMultiBuy(gold, crystal, 'rare_item', 4);
  assert.equal(chest4.ok, false);
  assert.equal(chest4.code, 'MAX_QUANTITY_EXCEEDED');
  assert.equal(chest4.nextCrystalWallet.balance, 500);
  assert.equal(chest4.nextCrystalWallet.premiumChests.rare_item, 0);

  const snap = getDailyDealsSnapshot(crystal, Date.UTC(2026, 7, 20));
  const daily4 = purchaseDailyMixedDeal(crystal, gold, snap.mixedOffers[0].id, 4, {
    trustedNowMs: Date.UTC(2026, 7, 20),
  });
  assert.equal(daily4.ok, false);
});

// ============================================================================
// TEST 13: Insufficient balance causes zero currency deduction and zero item grant
// ============================================================================
test('13. Yetersiz altın veya kristal bakiyesinde para düşülmez ve eşya eklenmez', () => {
  const lowGold = createInitialGoldWallet(10);
  const lowCrystal: SwampCrystalWalletState = {
    ...createInitialSwampCrystalWallet(Date.UTC(2026, 7, 20)),
    balance: 2,
  };

  const pack1 = getMagicItemPackOptions('ability_swamp_shield')[0];
  const buyFail = purchaseAbilityPack(lowGold, 'ability_swamp_shield', 1, pack1.goldPrice);
  assert.equal(buyFail.ok, false);
  assert.equal(buyFail.code, 'INSUFFICIENT_GOLD');
  assert.equal(buyFail.wallet.balance, 10);
  assert.equal(buyFail.wallet.abilityCharges.ability_swamp_shield, 0);

  const richGold = createInitialGoldWallet(99999);
  const crystalChestFail = purchaseShopChestMultiBuy(richGold, lowCrystal, 'rare_item', 2);
  assert.equal(crystalChestFail.ok, false);
  assert.equal(crystalChestFail.code, 'INSUFFICIENT_CRYSTAL');
  assert.equal(crystalChestFail.nextCrystalWallet.balance, 2);
  assert.equal(crystalChestFail.nextGoldWallet.balance, 99999);
  assert.equal(crystalChestFail.nextCrystalWallet.premiumChests.rare_item, 0);
});

// ============================================================================
// TEST 14: Duplicate purchase request with same idempotencyKey never double-charges
// ============================================================================
test('14. Aynı satın alma isteğinin tekrarlanmasında çift ücret kesilmez ve çift eşya verilmez', () => {
  const gold = createInitialGoldWallet(2000);
  const crystal: SwampCrystalWalletState = {
    ...createInitialSwampCrystalWallet(Date.UTC(2026, 7, 20)),
    balance: 200,
  };

  const pack1 = getMagicItemPackOptions('ability_swamp_shield')[0];
  const first = purchaseAbilityPack(gold, 'ability_swamp_shield', 1, pack1.goldPrice, {
    idempotencyKey: 'tx_test_shield_1x_unique',
  });
  assert.equal(first.ok, true);
  assert.equal(first.wallet.abilityCharges.ability_swamp_shield, 1);
  assert.equal(first.wallet.balance, 2000 - pack1.goldPrice);

  const dup = purchaseAbilityPack(first.wallet, 'ability_swamp_shield', 1, pack1.goldPrice, {
    idempotencyKey: 'tx_test_shield_1x_unique',
  });
  assert.equal(dup.ok, false);
  assert.equal(dup.code, 'DUPLICATE_KEY');
  assert.equal(dup.wallet.balance, first.wallet.balance);
  assert.equal(dup.wallet.abilityCharges.ability_swamp_shield, 1);

  const cFirst = purchaseShopChestMultiBuy(first.wallet, crystal, 'rare_item', 3, {
    idempotencyKey: 'tx_test_rare_chest_3x_unique',
  });
  assert.equal(cFirst.ok, true);
  assert.equal(cFirst.discountPercent, 4);
  assert.equal(cFirst.nextCrystalWallet.premiumChests.rare_item, 3);

  const cDup = purchaseShopChestMultiBuy(
    cFirst.nextGoldWallet,
    cFirst.nextCrystalWallet,
    'rare_item',
    3,
    { idempotencyKey: 'tx_test_rare_chest_3x_unique' }
  );
  assert.equal(cDup.ok, false);
  assert.equal(cDup.code, 'DUPLICATE_KEY');
  assert.equal(cDup.nextCrystalWallet.balance, cFirst.nextCrystalWallet.balance);
  assert.equal(cDup.nextCrystalWallet.premiumChests.rare_item, 3);
});

// ============================================================================
// TEST 15: Existing player saves & progress survive reload/migration intact
// ============================================================================
test('15. Mevcut oyuncu kayıtları (altın, kristal, envanter, görev/başarım geçmişi) yeniden yüklemede eksiksiz korunur', () => {
  const storage = createMemoryStorage();
  const now = new Date(Date.UTC(2026, 7, 20, 15, 0, 0));

  let gold = createInitialGoldWallet(1450);
  gold = {
    ...gold,
    ownedItemIds: ['helper_spark', 'helper_phoenix'],
    equippedHelperId: 'helper_phoenix',
    abilityCharges: {
      ...gold.abilityCharges,
      ability_swamp_shield: 4,
      ability_magic_lantern: 2,
    },
  };
  saveGoldWallet(gold, storage);

  const crystal: SwampCrystalWalletState = {
    ...createInitialSwampCrystalWallet(now.getTime()),
    balance: 85,
    totalEarned: 120,
    totalSpent: 35,
    premiumChests: { rare_item: 2, weekly_special: 1 },
  };
  saveSwampCrystalWallet(crystal, storage);

  let prog = createInitialProgressionState(now);
  prog = applyGameplayProgressionEvent(
    prog,
    {
      type: 'level_completed',
      completionId: 'save_preserve_L12',
      level: 12,
      difficulty: 'normal',
      starsEarned: 3,
      isBoss: false,
    },
    now
  ).state;
  saveProgressionState(prog, storage);

  const goldLoaded = loadGoldWallet(0, storage);
  const crystalLoaded = loadSwampCrystalWallet(storage, now.getTime());
  const progLoaded = loadProgressionState(storage, now);

  assert.equal(goldLoaded.balance, 1450);
  assert.deepEqual(goldLoaded.ownedItemIds, ['helper_spark', 'helper_phoenix']);
  assert.equal(goldLoaded.equippedHelperId, 'helper_phoenix');
  assert.equal(goldLoaded.abilityCharges.ability_swamp_shield, 4);
  assert.equal(goldLoaded.abilityCharges.ability_magic_lantern, 2);

  assert.equal(crystalLoaded.balance, 85);
  assert.equal(crystalLoaded.premiumChests.rare_item, 2);
  assert.equal(crystalLoaded.premiumChests.weekly_special, 1);

  assert.equal(progLoaded.highestReachedLevelByDifficulty.normal, 13);
  assert.equal(progLoaded.chests.normal, 1);
});

// ============================================================================
// TEST 16 (Extensibility Check): Future Levels (> 20, e.g. Level 21 & Level 25)
// automatically inherit all shared systems without per-level duplication
// ============================================================================
test('16. Yeni/gelecek seviyeler (Seviye 21 ve 25) ortak sistemlerle (harita tabelası, kalkan, geri çekilme, görev/başarım, bildirim) otomatik çalışır', () => {
  const rng = () => 0.45;

  // 1. Shared scenery & SWAMP GHOST sign dispatcher works automatically for L1..20 AND L21+
  assert.equal(resolveSharedLevelScenery(1).themeId, 'twilight_swamp');
  assert.equal(resolveSharedLevelScenery(10).themeId, 'twilight_swamp');
  assert.equal(resolveSharedLevelScenery(11).themeId, 'ancient_ruins');
  assert.equal(resolveSharedLevelScenery(20).themeId, 'ancient_ruins');
  assert.equal(resolveSharedLevelScenery(21).themeId, 'twilight_swamp');
  assert.equal(resolveSharedLevelScenery(21).signText, SWAMP_GHOST_SIGN_TEXT);
  assert.equal(resolveSharedLevelScenery(35).themeId, 'ancient_ruins');
  assert.equal(resolveSharedLevelScenery(35).signText, SWAMP_GHOST_SIGN_TEXT);

  const l1Layout = getLevel1To10SceneryLayout(390, 844, 340);
  const l11Layout = getLevel11To20SceneryLayout(390, 844, 340);
  assert.ok(l1Layout.signX > 0 && l1Layout.signX < 390);
  assert.ok(l11Layout.signX > 0 && l11Layout.signX < l11Layout.archCenterX);

  const worldMapSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/WorldMapView.tsx'),
    'utf8'
  );
  assert.match(worldMapSrc, /data-testid="world-map-signpost-brand"[\s\S]*SWAMP GHOST/);

  // 2. Gameplay engine on future Levels 21 & 25 automatically runs shield protection, heart loss tick & 2s retreat
  for (const futureLevel of [21, 25]) {
    const cfg = getLevelConfig(futureLevel);
    assert.equal(cfg.level, futureLevel);

    const state = createInitialState(390, 844, 0, 'normal');
    startGame(state, rng, futureLevel, 'normal', true);
    assert.equal(state.level, futureLevel);

    ensureRealGhosts(state, 2, rng);
    const act = activateAbility(state, 'ability_swamp_shield');
    assert.equal(act.ok, true);
    for (let i = 0; i < 6; i++) {
      forceSingleGhostEscape(state, rng);
    }
    assert.equal(state.missedCount, 0);
    assert.equal(state.lives, 3);

    // 2s level-end ghost retreat works identically on Level 21+
    ensureRealGhosts(state, 2, rng);
    enterLevelCompleteRetreat(state, 2.0);
    for (let i = 0; i < 42; i++) {
      stepGame(state, 0.05, rng);
    }
    assert.equal(state.ghosts.length, 0);
  }

  // 3. Quests & achievements automatically track completions on Level 21+
  const now = new Date(Date.UTC(2026, 7, 20, 16, 0, 0));
  const initProg = createInitialProgressionState(now);
  const comp21 = applyGameplayProgressionEvent(
    initProg,
    {
      type: 'level_completed',
      completionId: 'future_L21_test',
      level: 21,
      difficulty: 'normal',
      starsEarned: 3,
      isBoss: false,
    },
    now
  );
  assert.equal(comp21.changed, true);
  assert.equal(comp21.state.stats.totalLevelsCompleted, 1);
  assert.equal(comp21.state.chests.normal, 1);
});
