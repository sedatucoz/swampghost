import test from 'node:test';
import assert from 'node:assert/strict';
import { DIFFICULTY_ORDER, type DifficultyId } from './difficulty';
import {
  createInitialState,
  getGhostVisualBounds,
  getHudSnapshot,
  handlePointerTap,
  pauseGame,
  setActiveHelperCompanion,
  spawnBossForLevel,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import {
  createInitialGoldWallet,
  normalizeGoldWallet,
  purchaseCatalogItem,
  toggleEquipShopItem,
  upgradeOwnedHelper,
} from './goldEconomy';
import {
  getHelperDifficultySupportPercent,
  getHelperEffectiveTapInterval,
  getHelperUpgradedBaseInterval,
  HELPER_BASE_TAP_INTERVALS,
  HELPER_IDS,
  HELPER_SPRITE_PATHS,
  SHOP_HELPER_IDS,
  type ShopHelperId,
} from './helperCompanion';
import {
  getHelperLevelSpec,
  getHelperUpgradeCost,
  getShopCatalogItem,
  HELPER_GHOST_PRICES,
  HELPER_MAX_LEVEL,
} from './shopCatalog';
import type { GameState, GhostEntity, GhostKind } from './types';

function spawnHoveringGhost(
  state: GameState,
  kind: GhostKind,
  nx: number,
  ny = 0.72
): GhostEntity {
  const g = spawnRandomGhost(state, () => 0.5, false, kind, 'emerge', { forcedNx: nx });
  assert.ok(g, `Expected ${kind} ghost to spawn`);
  g.lifecycle = 'hovering';
  g.phaseTime = 0;
  g.phaseDuration = 12;
  g.emergeProgress = 1;
  g.opacity = 1;
  if (kind === 'prankster') {
    g.prankStage = 'real';
  }
  const sp = state.spawnPoints.find((s) => s.id === g.spawnId);
  assert.ok(sp);
  sp.nx = nx;
  sp.ny = ny;
  sp.x = state.width * nx;
  sp.y = state.height * ny;
  return g;
}

function tapGhostCenter(state: GameState, ghost: GhostEntity) {
  const sp = state.spawnPoints.find((s) => s.id === ghost.spawnId);
  assert.ok(sp, `Missing spawn point for ghost ${ghost.id}`);
  const b = getGhostVisualBounds(ghost, sp, state.swampMesh);
  return handlePointerTap(state, b.cx, b.hitCy, () => 0.5);
}

test('Stage 7: Exact 6 helper prices, sprite paths, base intervals, and Level 1–5 upgrade floor (>= 1)', () => {
  const expected: Array<{
    id: ShopHelperId;
    price: number;
    base: number;
    levels: [number, number, number, number, number];
  }> = [
    { id: 'helper_basic', price: 100, base: 15, levels: [15, 14, 13, 12, 11] },
    { id: 'helper_explorer', price: 250, base: 12, levels: [12, 11, 10, 9, 8] },
    { id: 'helper_mage', price: 500, base: 9, levels: [9, 8, 7, 6, 5] },
    { id: 'helper_royal', price: 1000, base: 6, levels: [6, 5, 4, 3, 2] },
    { id: 'helper_nature', price: 2000, base: 4, levels: [4, 3, 2, 1, 1] },
    { id: 'helper_cosmic', price: 4000, base: 2, levels: [2, 1, 1, 1, 1] },
  ];

  assert.equal(SHOP_HELPER_IDS.length, 6);
  assert.equal(HELPER_IDS.length, 19);
  for (const row of expected) {
    assert.equal(HELPER_GHOST_PRICES[row.id], row.price);
    assert.equal(getShopCatalogItem(row.id)?.price, row.price);
    assert.equal(HELPER_BASE_TAP_INTERVALS[row.id], row.base);
    assert.equal(HELPER_SPRITE_PATHS[row.id], `/assets/helpers/${row.id}.png`);

    for (let lv = 1; lv <= HELPER_MAX_LEVEL; lv++) {
      const upgraded = getHelperUpgradedBaseInterval(row.id, lv);
      assert.equal(upgraded, row.levels[lv - 1], `${row.id} Lv ${lv}`);
      assert.ok(upgraded >= 1, `${row.id} Lv ${lv} must never drop below 1 tap`);
      assert.equal(getHelperLevelSpec(row.id, lv)?.baseTapInterval, upgraded);
    }

    // Upgrade costs exist strictly for Lv 1->2, 2->3, 3->4, 4->5 and are null at Lv 5
    for (let lv = 1; lv < HELPER_MAX_LEVEL; lv++) {
      const cost = getHelperUpgradeCost(row.id, lv);
      assert.ok(cost !== null && cost > 0);
    }
    assert.equal(getHelperUpgradeCost(row.id, HELPER_MAX_LEVEL), null);
  }
});

test('Stage 7: All 6 helpers × all 5 difficulties exact support rates (100/80/60/30/15%) & monotonic scaling', () => {
  assert.equal(getHelperDifficultySupportPercent('very_easy'), 100);
  assert.equal(getHelperDifficultySupportPercent('easy'), 80);
  assert.equal(getHelperDifficultySupportPercent('normal'), 60);
  assert.equal(getHelperDifficultySupportPercent('hard'), 30);
  assert.equal(getHelperDifficultySupportPercent('master'), 15);

  const expectedLv1: Record<ShopHelperId, Record<DifficultyId, number>> = {
    helper_basic: { very_easy: 15, easy: 19, normal: 25, hard: 50, master: 100 },
    helper_explorer: { very_easy: 12, easy: 15, normal: 20, hard: 40, master: 80 },
    helper_mage: { very_easy: 9, easy: 11, normal: 15, hard: 30, master: 60 },
    helper_royal: { very_easy: 6, easy: 8, normal: 10, hard: 20, master: 40 },
    helper_nature: { very_easy: 4, easy: 5, normal: 7, hard: 13, master: 27 },
    helper_cosmic: { very_easy: 2, easy: 3, normal: 3, hard: 7, master: 13 },
  };

  for (const helperId of SHOP_HELPER_IDS) {
    for (let lv = 1; lv <= HELPER_MAX_LEVEL; lv++) {
      let prev = 0;
      for (const diff of DIFFICULTY_ORDER) {
        const eff = getHelperEffectiveTapInterval(helperId, lv, diff);
        assert.ok(eff >= 1, `${helperId} Lv${lv} ${diff} >= 1`);
        assert.ok(
          eff >= prev,
          `${helperId} Lv${lv}: ${diff} (${eff}) must be >= easier difficulty (${prev})`
        );
        prev = eff;
        if (lv === 1) {
          assert.equal(eff, expectedLv1[helperId][diff], `${helperId} Lv1 ${diff}`);
        }
      }
    }
  }
});

test('Stage 7: Empty taps, non-playing phases, and idle time NEVER advance tap counter or trigger auto-catch', () => {
  const state = createInitialState(430, 900, 0, 'very_easy');
  setActiveHelperCompanion(state, 'helper_cosmic', 1); // Bebek Lv1 -> 2 valid taps

  // Taps on title screen do nothing
  handlePointerTap(state, 200, 500, () => 0.5);
  handlePointerTap(state, 200, 500, () => 0.5);
  assert.equal(state.helperCompanion.validTapCount, 0);

  startGame(state, () => 0.5, 1, 'very_easy');
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  state.spawnCooldown = 99;

  const g1 = spawnHoveringGhost(state, 'normal', 0.25, 0.7);
  const g2 = spawnHoveringGhost(state, 'normal', 0.75, 0.7);

  // Empty water taps MUST NOT advance counter
  for (let i = 0; i < 6; i++) {
    const miss = handlePointerTap(state, 215, 860, () => 0.5);
    assert.equal(miss.hit, false);
  }
  assert.equal(state.helperCompanion.validTapCount, 0);
  assert.equal(state.helperCompanion.autoCatchCount, 0);

  // 1 valid tap advances to 1/2
  const firstHit = tapGhostCenter(state, g1);
  assert.equal(firstHit.hit, true);
  assert.equal(firstHit.helperAutoCaught, undefined);
  assert.equal(state.helperCompanion.validTapCount, 1);

  // Player stops tapping: advancing 25 seconds of idle frames MUST NOT advance counter or catch g2
  g2.phaseDuration = 40;
  for (let i = 0; i < 250; i++) {
    stepGame(state, 0.05, () => 0.5);
  }
  assert.equal(state.helperCompanion.validTapCount, 1);
  assert.equal(state.helperCompanion.autoCatchCount, 0);
  assert.equal(g2.caught, false);

  // Paused taps MUST NOT advance counter
  pauseGame(state);
  const pausedTap = tapGhostCenter(state, g2);
  assert.equal(pausedTap.hit, false);
  assert.equal(state.helperCompanion.validTapCount, 1);
});

test('Stage 7: Helper auto-catch triggers on exact tap threshold across all 5 difficulties with ZERO Combo/EXP/Gold/Escape/Lives side effects', () => {
  for (const diff of DIFFICULTY_ORDER) {
    const state = createInitialState(430, 900, 0, diff);
    // Use Kozmik Lv 1: Bebek=2, Çocuk=3, Ergen=3, Yetişkin=7, Usta=13
    setActiveHelperCompanion(state, 'helper_cosmic', 1);
    startGame(state, () => 0.5, 1, diff);

    const expectedInterval = getHelperEffectiveTapInterval('helper_cosmic', 1, diff);
    assert.equal(state.helperCompanion.effectiveTapInterval, expectedInterval);

    state.ghosts = [];
    state.spawnPoints = [];
    state.poolSurfaces = [];
    state.spawnCooldown = 99;
    // Prevent premature level-up during multi-tap test on Usta (13 taps)
    state.levelRequiredXp = 999999;

    // Spawn a high-reward normal ghost (Wealthy & Scholar) as bystander target to prove helper produces ZERO gold & ZERO EXP!
    const bystanderWealthy = spawnHoveringGhost(state, 'wealthy', 0.8, 0.74);

    let lastResult = null;
    for (let t = 1; t <= expectedInterval; t++) {
      const playerTarget = spawnHoveringGhost(state, 'normal', 0.22, 0.68);
      const streakBefore = state.streak;
      const xpBefore = state.runXp;
      const levelXpBefore = state.levelXp;
      const coinsBefore = state.runCoins;
      const missedBefore = state.missedCount;
      const livesBefore = state.lives;
      const cooldownBefore = state.spawnCooldown;

      const res = tapGhostCenter(state, playerTarget);
      lastResult = res;
      assert.equal(res.hit, true);

      // Player tap always yields its own single normal catch (+1 streak, its own EXP, 0 coins)
      assert.equal(state.streak, streakBefore + 1, `${diff} tap ${t}: streak only from player`);
      assert.equal(
        state.runXp - xpBefore,
        res.xpAwarded ?? 0,
        `${diff} tap ${t}: runXp strictly equals player tap EXP`
      );
      assert.equal(
        state.levelXp - levelXpBefore,
        res.xpAwarded ?? 0,
        `${diff} tap ${t}: levelXp strictly equals player tap EXP`
      );
      assert.equal(
        state.runCoins - coinsBefore,
        res.coinsAwarded ?? 0,
        `${diff} tap ${t}: ZERO gold from helper auto-catch even on Wealthy ghost`
      );
      assert.equal(state.missedCount, missedBefore, `${diff} tap ${t}: escape count untouched`);
      assert.equal(state.lives, livesBefore, `${diff} tap ${t}: lives untouched`);
      assert.equal(state.spawnCooldown, cooldownBefore, `${diff} tap ${t}: spawn cooldown untouched`);

      if (t < expectedInterval) {
        assert.equal(res.helperAutoCaught, undefined);
        assert.equal(state.helperCompanion.validTapCount, t);
        assert.equal(bystanderWealthy.caught, false);
      }
    }

    assert.ok(lastResult?.helperAutoCaught, `${diff}: expected helper auto-catch on tap ${expectedInterval}`);
    assert.equal(lastResult.helperAutoCaught.ghostId, bystanderWealthy.id);
    assert.equal(lastResult.helperAutoCaught.ghostKind, 'wealthy');
    assert.equal(lastResult.helperAutoCaught.helperId, 'helper_cosmic');

    // Verify clean dying transition + anti-double-processing guards + zero extra rewards
    assert.equal(bystanderWealthy.caught, true);
    assert.equal(bystanderWealthy.caughtByHelper, true);
    assert.equal(bystanderWealthy.lifecycle, 'dying');
    assert.equal(bystanderWealthy.opacity, 1);
    assert.ok(state.scoredGhostIds.has(bystanderWealthy.id));
    assert.ok(state.rewardedGhostIds.has(bystanderWealthy.id));
    assert.ok(state.dropRolledGhostIds.has(bystanderWealthy.id));
    assert.equal(state.helperCompanion.validTapCount, 0);
    assert.equal(state.helperCompanion.autoCatchCount, 1);
    assert.equal(state.streak, expectedInterval, `${diff}: total streak strictly equals player taps`);
    assert.equal(state.caughtCount, expectedInterval, `${diff}: player caughtCount not inflated`);
    assert.equal(state.runCoins, 0, `${diff}: Wealthy ghost caught by helper produced 0 gold`);

    // Stepping through death burst MUST NOT count helper-caught ghost as escaped or double-award
    for (let i = 0; i < 40; i++) {
      stepGame(state, 0.04, () => 0.5);
    }
    assert.equal(state.missedCount, 0);
    assert.equal(state.levelEscapedCount, 0);
    assert.equal(state.runCoins, 0);
  }
});

test('Stage 7: Helper NEVER auto-catches Boss ghosts and resets counter on restart, level advance, and helper swap', () => {
  const state = createInitialState(430, 900, 0, 'very_easy');
  setActiveHelperCompanion(state, 'helper_cosmic', 2); // Bebek Lv2 -> 1 tap interval!
  assert.equal(state.helperCompanion.effectiveTapInterval, 1);

  // Level 10 Boss test: tapping Boss advances counter, but Boss is NEVER auto-caught
  startGame(state, () => 0.5, 10, 'very_easy');
  const boss = state.ghosts.find((g) => g.isBoss) ?? spawnBossForLevel(state, () => 0.5);
  assert.ok(boss && boss.boss);
  boss.lifecycle = 'hovering';
  boss.emergeProgress = 1;
  boss.boss.approachProgress = 0.9;
  const hpBefore = boss.boss.hp;
  const bossTap = tapGhostCenter(state, boss);
  assert.equal(bossTap.hit, true);
  assert.equal(bossTap.bossHit, true);
  assert.equal(bossTap.helperAutoCaught, undefined);
  assert.equal(boss.boss.hp, hpBefore - 1);
  assert.equal(boss.caught, false);

  // Reset on restart: accumulate 1 valid tap on Basit Lv1 (15 taps), then restart -> resets to 0
  setActiveHelperCompanion(state, 'helper_basic', 1);
  startGame(state, () => 0.5, 1, 'very_easy');
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  state.spawnCooldown = 99;
  const g1 = spawnHoveringGhost(state, 'normal', 0.35, 0.7);
  tapGhostCenter(state, g1);
  assert.equal(state.helperCompanion.validTapCount, 1);

  startGame(state, () => 0.5, 1, 'very_easy');
  assert.equal(state.helperCompanion.validTapCount, 0);
  assert.equal(state.helperCompanion.autoCatchCount, 0);

  // Reset on level advance
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  state.spawnCooldown = 99;
  state.levelXp = state.levelRequiredXp - 1; // Next normal ghost levels up cleanly
  const gLevelUp = spawnHoveringGhost(state, 'normal', 0.4, 0.7);
  const lvlRes = tapGhostCenter(state, gLevelUp);
  assert.equal(lvlRes.leveledUpTo, 2);
  assert.equal(state.helperCompanion.validTapCount, 0);

  // Reset on helper switch & upgrade
  state.levelTransitionTimer = 0;
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  const gNext = spawnHoveringGhost(state, 'normal', 0.78, 0.7);
  tapGhostCenter(state, gNext);
  assert.equal(state.helperCompanion.validTapCount, 1);

  setActiveHelperCompanion(state, 'helper_royal', 3);
  assert.equal(state.helperCompanion.helperId, 'helper_royal');
  assert.equal(state.helperCompanion.level, 3);
  assert.equal(state.helperCompanion.validTapCount, 0);
  assert.equal(state.helperCompanion.effectiveTapInterval, 4); // Royal Lv3: 6 - 2 = 4 on Bebek (100%)

  const hud = getHudSnapshot(state);
  assert.ok(hud.helperCompanion);
  assert.equal(hud.helperCompanion.helperId, 'helper_royal');
  assert.equal(hud.helperCompanion.level, 3);
  assert.equal(hud.helperCompanion.validTapCount, 0);
  assert.equal(hud.helperCompanion.effectiveTapInterval, 4);
  assert.equal(hud.helperCompanion.spritePath, '/assets/helpers/helper_royal.png');
});

test('Stage 7: Purchase, single-active equip, 5-level upgrade persistence, and Admin isolation', () => {
  let wallet = createInitialGoldWallet(50000);

  // Buy Basit (100) and Kozmik (4000)
  const buyBasic = purchaseCatalogItem(wallet, 'helper_basic');
  assert.equal(buyBasic.ok, true);
  assert.equal(buyBasic.spentGold, 100);
  wallet = buyBasic.wallet;
  assert.equal(wallet.equippedHelperId, 'helper_basic');

  // Cannot buy Basit twice
  const buyDup = purchaseCatalogItem(wallet, 'helper_basic');
  assert.equal(buyDup.ok, false);

  // Buy Kozmik -> keeps existing equipped Basit until player switches; toggling equips Kozmik (strictly 1 active helper!)
  const buyCosmic = purchaseCatalogItem(wallet, 'helper_cosmic');
  assert.equal(buyCosmic.ok, true);
  assert.equal(buyCosmic.spentGold, 4000);
  wallet = buyCosmic.wallet;
  assert.equal(wallet.equippedHelperId, 'helper_basic');
  const eqCosmic = toggleEquipShopItem(wallet, 'helper_cosmic');
  assert.equal(eqCosmic.ok, true);
  assert.equal(eqCosmic.equipped, true);
  wallet = eqCosmic.wallet;
  assert.equal(wallet.equippedHelperId, 'helper_cosmic');

  // Upgrade Kozmik from Lv 1 -> Lv 5
  for (let expectedLv = 2; expectedLv <= HELPER_MAX_LEVEL; expectedLv++) {
    const up = upgradeOwnedHelper(wallet, 'helper_cosmic');
    assert.equal(up.ok, true);
    assert.equal(up.newLevel, expectedLv);
    wallet = up.wallet;
  }
  // Cannot upgrade beyond Lv 5
  const upOver = upgradeOwnedHelper(wallet, 'helper_cosmic');
  assert.equal(upOver.ok, false);

  // Switch active helper back to Basit -> strictly 1 active helper
  const eqBasic = toggleEquipShopItem(wallet, 'helper_basic');
  assert.equal(eqBasic.ok, true);
  assert.equal(eqBasic.equipped, true);
  wallet = eqBasic.wallet;
  assert.equal(wallet.equippedHelperId, 'helper_basic');

  // Persist & reload cleanly
  const reloaded = normalizeGoldWallet(JSON.parse(JSON.stringify(wallet)));
  assert.equal(reloaded.balance, wallet.balance);
  assert.equal(reloaded.equippedHelperId, 'helper_basic');
  assert.equal(reloaded.helperLevels.helper_cosmic, 5);
  assert.equal(reloaded.helperLevels.helper_basic, 1);

  // Admin test isolation: cannot mutate real wallet via purchase/upgrade/equip
  const adminBuy = purchaseCatalogItem(wallet, 'helper_mage', { isAdminTest: true });
  assert.equal(adminBuy.ok, false);
  assert.equal(adminBuy.wallet.balance, wallet.balance);
  const adminUp = upgradeOwnedHelper(wallet, 'helper_basic', { isAdminTest: true });
  assert.equal(adminUp.ok, false);
  assert.equal(adminUp.wallet.helperLevels.helper_basic, 1);
  const adminEq = toggleEquipShopItem(wallet, 'helper_cosmic', { isAdminTest: true });
  assert.equal(adminEq.ok, false);
  assert.equal(adminEq.wallet.equippedHelperId, 'helper_basic');
});
