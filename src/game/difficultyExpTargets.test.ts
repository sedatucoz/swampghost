import test from 'node:test';
import assert from 'node:assert/strict';
import { getBossConfig } from './boss';
import { CHARACTER_REGISTRY } from './characters';
import {
  DIFFICULTY_ORDER,
  DIFFICULTY_PROFILES,
  type DifficultyId,
  getComboMultiplierForStreak,
  getDifficultyMultiplier,
  getDifficultyXpTargetMultiplier,
} from './difficulty';
import {
  adminAddExp,
  adminSetDifficulty,
  adminSetLevelExp,
  createInitialState,
  getGhostVisualBounds,
  getHudSnapshot,
  handlePointerTap,
  setGameDifficulty,
  startGame,
  stepGame,
} from './engine';
import {
  getBaseLevelRequiredXp,
  getLevelConfig,
  getLevelRequiredXp,
  MAX_GAME_LEVEL,
} from './levels';
import { calculateGhostExpGain, GHOST_BASE_XP } from './rewards';

function makeDeterministicRng(seed = 0.42): () => number {
  let s = Math.floor(seed * 100000) || 12345;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function advanceUntilVisibleGhost(
  state: ReturnType<typeof createInitialState>,
  rng: () => number
) {
  for (let i = 0; i < 240; i++) {
    stepGame(state, 0.04, rng);
    const live = state.ghosts.find(
      (g) => !g.caught && !g.ambient && g.lifecycle !== 'bubbling' && g.emergeProgress >= 0.4
    );
    if (live) return live;
  }
  return null;
}

function tapGhostUntilCaught(
  state: ReturnType<typeof createInitialState>,
  ghostId: number,
  rng: () => number
) {
  let lastResult = null;
  for (let i = 0; i < 300; i++) {
    const ghost = state.ghosts.find((g) => g.id === ghostId);
    if (!ghost || ghost.caught) break;
    const spawn = state.spawnPoints.find((sp) => sp.id === ghost.spawnId);
    assert.ok(spawn, 'Expected spawn point for active ghost');
    const bounds = getGhostVisualBounds(ghost, spawn, state.swampMesh);
    lastResult = handlePointerTap(state, bounds.cx, bounds.hitCy, rng);
    state.hitstopTimer = 0;
    if (ghost.caught || lastResult.bossDefeated) break;
  }
  return lastResult;
}

test('1. Exact EXP gain multipliers preserved AND exact EXP target multipliers applied once across all 5 difficulties', () => {
  const expectedGain: Record<DifficultyId, number> = {
    very_easy: 1.0,
    easy: 1.25,
    normal: 1.5,
    hard: 2.0,
    master: 3.0,
  };
  const expectedTarget: Record<DifficultyId, number> = {
    very_easy: 1.0,
    easy: 1.05,
    normal: 1.2,
    hard: 1.5,
    master: 2.0,
  };

  for (const diff of DIFFICULTY_ORDER) {
    assert.equal(getDifficultyMultiplier(diff), expectedGain[diff]);
    assert.equal(DIFFICULTY_PROFILES[diff].multiplier, expectedGain[diff]);
    assert.equal(getDifficultyXpTargetMultiplier(diff), expectedTarget[diff]);
    assert.equal(DIFFICULTY_PROFILES[diff].xpTargetMultiplier, expectedTarget[diff]);
  }

  // Exact spec example: Base 1,000 EXP -> Bebek 1,000, Çocuk 1,050, Ergen 1,200, Yetişkin 1,500, Usta 2,000
  const sampleBase = 1000;
  assert.equal(Math.round(sampleBase * getDifficultyXpTargetMultiplier('very_easy')), 1000);
  assert.equal(Math.round(sampleBase * getDifficultyXpTargetMultiplier('easy')), 1050);
  assert.equal(Math.round(sampleBase * getDifficultyXpTargetMultiplier('normal')), 1200);
  assert.equal(Math.round(sampleBase * getDifficultyXpTargetMultiplier('hard')), 1500);
  assert.equal(Math.round(sampleBase * getDifficultyXpTargetMultiplier('master')), 2000);

  // Every level 1..50 applies target multiplier strictly ONCE to getBaseLevelRequiredXp(level)
  for (let level = 1; level <= MAX_GAME_LEVEL; level++) {
    const base = getBaseLevelRequiredXp(level);
    assert.equal(getLevelRequiredXp(level), base, 'Omitting difficulty returns unscaled 1.0x base');
    for (const diff of DIFFICULTY_ORDER) {
      const expected = Math.max(1, Math.round(base * expectedTarget[diff]));
      assert.equal(getLevelRequiredXp(level, diff), expected);
      assert.equal(getLevelConfig(level, diff).requiredXp, expected);
    }
  }
});

test('2. Smooth monotonic curve across Levels 1–50 on all 5 difficulties with zero abrupt cliffs', () => {
  for (const diff of DIFFICULTY_ORDER) {
    for (let lvl = 1; lvl < 20; lvl++) {
      const curr = getLevelRequiredXp(lvl, diff);
      const next = getLevelRequiredXp(lvl + 1, diff);
      assert.ok(next > curr, `L${lvl + 1} (${next}) must strictly exceed L${lvl} (${curr}) on ${diff}`);
    }
    for (let lvl = 21; lvl < MAX_GAME_LEVEL; lvl++) {
      const curr = getLevelRequiredXp(lvl, diff);
      const next = getLevelRequiredXp(lvl + 1, diff);
      assert.ok(next > curr, `L${lvl + 1} (${next}) must strictly exceed L${lvl} (${curr}) on ${diff}`);
    }
    // Verify monotonic ordering across difficulties for every level
    for (let lvl = 1; lvl <= MAX_GAME_LEVEL; lvl++) {
      const v = getLevelRequiredXp(lvl, 'very_easy');
      const e = getLevelRequiredXp(lvl, 'easy');
      const n = getLevelRequiredXp(lvl, 'normal');
      const h = getLevelRequiredXp(lvl, 'hard');
      const m = getLevelRequiredXp(lvl, 'master');
      assert.ok(v < e && e < n && n < h && h < m, `L${lvl} targets must increase from Bebek to Usta`);
    }
  }
});

test('3. Combo x1..x5 & difficulty EXP gain preserved; Usta pace slows by 2x vs old unscaled curve while high-combo stays rewarding', () => {
  // Confirm combo x1..x5 multipliers untouched
  assert.equal(getComboMultiplierForStreak(1), 1);
  assert.equal(getComboMultiplierForStreak(5), 2);
  assert.equal(getComboMultiplierForStreak(10), 3);
  assert.equal(getComboMultiplierForStreak(15), 4);
  assert.equal(getComboMultiplierForStreak(20), 5);

  // Confirm base ghost points & EXP untouched
  assert.equal(CHARACTER_REGISTRY.normal.points, 10);
  assert.equal(GHOST_BASE_XP.normal, 10);
  assert.equal(GHOST_BASE_XP.fat, 35);
  assert.equal(GHOST_BASE_XP.scholar, 60);

  // Compare catches required at Level 15 (Base 3,550 EXP) using Normal Ghost (10 base) across Ergen, Yetişkin, Usta at x1 and x5 combo
  const baseL15 = getBaseLevelRequiredXp(15);
  const compareDiffs: DifficultyId[] = ['normal', 'hard', 'master'];
  for (const diff of compareDiffs) {
    const x1Gain = calculateGhostExpGain('normal', diff, 1).earnedXp;
    const x5Gain = calculateGhostExpGain('normal', diff, 20).earnedXp;
    assert.equal(x5Gain, Math.round(GHOST_BASE_XP.normal * getDifficultyMultiplier(diff) * 5));

    const scaledTarget = getLevelRequiredXp(15, diff);
    const oldCatchesX5 = Math.ceil(baseL15 / x5Gain);
    const newCatchesX5 = Math.ceil(scaledTarget / x5Gain);
    const newCatchesX1 = Math.ceil(scaledTarget / x1Gain);

    assert.ok(
      newCatchesX5 > oldCatchesX5,
      `${diff} at x5 combo must require more catches than old unscaled curve (${newCatchesX5} vs ${oldCatchesX5})`
    );
    assert.ok(
      newCatchesX5 < newCatchesX1,
      `High combo (x5) on ${diff} must still advance noticeably faster than x1 (${newCatchesX5} vs ${newCatchesX1})`
    );
  }

  // Specifically on Usta (master): target is exactly 2x old curve -> takes 2x as many catches at x5 combo vs old unscaled system
  const masterGainX5 = calculateGhostExpGain('normal', 'master', 20).earnedXp; // 10 * 3 * 5 = 150
  assert.equal(masterGainX5, 150);
  const oldMasterCatches = baseL15 / masterGainX5;
  const newMasterCatches = getLevelRequiredXp(15, 'master') / masterGainX5;
  assert.equal(newMasterCatches, oldMasterCatches * 2);

  // Even with Usta's 2x target, Usta x3 EXP gain still rewards skilled play faster than Bebek x1 at equal combo
  const bebekCatchesL15X5 = getLevelRequiredXp(15, 'very_easy') / calculateGhostExpGain('normal', 'very_easy', 20).earnedXp;
  assert.ok(
    newMasterCatches < bebekCatchesL15X5,
    `Usta skilled play (${newMasterCatches.toFixed(1)}) stays faster/more rewarding than Bebek (${bebekCatchesL15X5.toFixed(1)})`
  );
});

test('4. HUD progress bar reflects real active difficulty target (50% / 75% / 100% level-up) on all 5 difficulties', () => {
  const rng = makeDeterministicRng(0.51);

  for (const diff of DIFFICULTY_ORDER) {
    const state = createInitialState(1280, 720, 0, diff);
    startGame(state, rng, 11, diff, true);

    const target = getLevelRequiredXp(11, diff);
    const snapStart = getHudSnapshot(state);
    assert.equal(snapStart.levelRequiredXp, target);
    assert.equal(snapStart.levelXp, 0);
    assert.equal(snapStart.levelXpPercent, 0);
    assert.equal(snapStart.levelXpRemaining, target);

    // 50% threshold
    const halfXp = Math.round(target * 0.5);
    adminSetLevelExp(state, halfXp);
    const snap50 = getHudSnapshot(state);
    assert.equal(snap50.level, 11);
    assert.equal(snap50.levelRequiredXp, target);
    assert.equal(snap50.levelXpPercent, 50);
    assert.equal(snap50.levelXpRemaining, target - halfXp);

    // 75% threshold
    const threeQuartersXp = Math.round(target * 0.75);
    adminSetLevelExp(state, threeQuartersXp);
    const snap75 = getHudSnapshot(state);
    assert.equal(snap75.level, 11);
    assert.equal(snap75.levelXpPercent, 75);
    assert.equal(snap75.levelXpRemaining, target - threeQuartersXp);

    // Reaching exact 100% triggers real level-up into Level 12 with Level 12's difficulty-scaled target
    const res = adminAddExp(state, target - threeQuartersXp);
    assert.equal(res?.leveledUpTo, 12);
    const snap12 = getHudSnapshot(state);
    assert.equal(snap12.level, 12);
    assert.equal(snap12.levelXp, 0);
    assert.equal(snap12.levelRequiredXp, getLevelRequiredXp(12, diff));
  }

  // Exact ratio check on Usta Level 11 (doubled Level 1-20 base 8,200 -> Usta 16,400: 8,200 = 50%, 12,300 = 75%, 16,400 = level up)
  const masterState = createInitialState(1280, 720, 0, 'master');
  startGame(masterState, rng, 11, 'master', true);
  assert.equal(masterState.levelRequiredXp, 16400);
  adminSetLevelExp(masterState, 8200);
  assert.equal(getHudSnapshot(masterState).levelXpPercent, 50);
  adminSetLevelExp(masterState, 12300);
  assert.equal(getHudSnapshot(masterState).levelXpPercent, 75);
  const upRes = adminAddExp(masterState, 4100);
  assert.equal(upRes?.leveledUpTo, 12);
  assert.equal(masterState.level, 12);
  assert.equal(masterState.levelRequiredXp, getLevelRequiredXp(12, 'master'));
});

test('5. Switching difficulty recalculates levelRequiredXp cleanly without double-applying multipliers or erasing earned EXP', () => {
  const rng = makeDeterministicRng(0.67);

  // Title screen switching
  const titleState = createInitialState(1280, 720, 0, 'very_easy');
  assert.equal(titleState.levelRequiredXp, getLevelRequiredXp(1, 'very_easy'));

  for (const diff of ['master', 'normal', 'master', 'hard', 'easy', 'very_easy'] as const) {
    assert.equal(setGameDifficulty(titleState, diff), true);
    assert.equal(
      titleState.levelRequiredXp,
      getLevelRequiredXp(1, diff),
      `Repeated title difficulty switch to ${diff} must never compound target multiplier`
    );
  }

  // Admin mid-run switching preserves earned levelXp & runXp and updates levelRequiredXp cleanly
  const runState = createInitialState(1280, 720, 0, 'normal');
  startGame(runState, rng, 11, 'normal', true);
  adminSetLevelExp(runState, 900);
  runState.runXp = 5400;

  assert.equal(adminSetDifficulty(runState, 'master'), true);
  assert.equal(runState.levelXp, 900, 'Switching difficulty must NEVER wipe earned levelXp');
  assert.equal(runState.runXp, 5400, 'Switching difficulty must NEVER wipe earned runXp');
  assert.equal(runState.levelRequiredXp, getLevelRequiredXp(11, 'master'));

  // Switching repeatedly never compounds
  assert.equal(adminSetDifficulty(runState, 'hard'), true);
  assert.equal(adminSetDifficulty(runState, 'master'), true);
  assert.equal(runState.levelRequiredXp, getLevelRequiredXp(11, 'master'));
  assert.equal(runState.levelXp, 900);
  assert.equal(runState.runXp, 5400);
});

test('6. Boss levels (10/20/30/40/50) preserve exact HP (50/100/150/200/250) and defeat condition across all 5 difficulties', () => {
  const rng = makeDeterministicRng(0.83);
  const bossLevels = [10, 20, 30, 40, 50] as const;
  const expectedHp = [50, 100, 150, 200, 250];

  for (const diff of DIFFICULTY_ORDER) {
    bossLevels.forEach((lvl, idx) => {
      const cfg = getBossConfig(lvl);
      assert.equal(cfg.maxHp, expectedHp[idx]);

      const state = createInitialState(1280, 720, 0, diff);
      startGame(state, rng, lvl, diff, true);
      const bossGhost = state.ghosts.find((g) => g.isBoss);
      assert.ok(bossGhost && bossGhost.boss);
      assert.equal(bossGhost.boss.maxHp, expectedHp[idx]);

      // Adding huge EXP on a Boss level NEVER bypasses Boss defeat
      const expRes = adminAddExp(state, 50000);
      assert.equal(expRes?.leveledUpTo, null, `Boss Level ${lvl} on ${diff} must require Boss defeat, not EXP`);
      assert.equal(state.level, lvl);
    });
  }

  // Real gameplay catch on Level 1 across Bebek vs Usta verifies exact engine behavior
  for (const diff of ['very_easy', 'master'] as const) {
    const state = createInitialState(1280, 720, 0, diff);
    startGame(state, rng, 1, diff);
    assert.equal(state.levelRequiredXp, getLevelRequiredXp(1, diff));
    const ghost = advanceUntilVisibleGhost(state, rng);
    assert.ok(ghost);
    tapGhostUntilCaught(state, ghost.id, rng);
    const expectedCatchXp = calculateGhostExpGain(ghost.kind, diff, 1).earnedXp;
    assert.equal(state.levelXp, expectedCatchXp);
    assert.equal(getHudSnapshot(state).levelRequiredXp, getLevelRequiredXp(1, diff));
  }
});
