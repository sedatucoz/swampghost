import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_ORDER,
  type DifficultyId,
  getDifficultyMultiplier,
  getMaxEscapedGhosts,
} from './difficulty';
import {
  createInitialState,
  finishRound,
  getActiveBoss,
  getHudSnapshot,
  reviveFromGameOver,
  setGameDifficulty,
  spawnRandomGhost,
  STARTING_RUN_LIVES,
  startGame,
  stepGame,
} from './engine';
import {
  computeWoodenSignLogoRect,
  getLevel1To10SceneryLayout,
  sampleShoreRidgeY,
} from './levelScenery';
import { getSwampHorizonRatio } from './spawnLayout';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function forceRegularEscape(state: ReturnType<typeof createInitialState>): void {
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  const g = spawnRandomGhost(state, () => 0.42, false, 'normal', 'emerge');
  assert.ok(g);
  g.lifecycle = 'sinking';
  g.phaseTime = g.phaseDuration;
  g.emergeProgress = 0.02;
  for (let i = 0; i < 6 && state.phase === 'playing' && state.ghosts.includes(g); i++) {
    stepGame(state, 0.05, () => 0.5);
  }
}

test('1. Level 1-10 background scenery layout stays strictly above/behind swamp horizon and below top HUD on desktop & mobile', () => {
  const viewports = [
    { name: 'Desktop 1440x900', w: 1440, h: 900 },
    { name: 'Laptop 1280x720', w: 1280, h: 720 },
    { name: 'Mobile 390x844', w: 390, h: 844 },
    { name: 'Small Mobile 360x640', w: 360, h: 640 },
    { name: 'Tablet 768x1024', w: 768, h: 1024 },
  ];

  for (const vp of viewports) {
    const horizonY = vp.h * getSwampHorizonRatio(vp.w, vp.h);
    const layout = getLevel1To10SceneryLayout(vp.w, vp.h, horizonY);

    // Proportional scaling stays bounded without stretching
    assert.ok(layout.propScale >= 0.72 && layout.propScale <= 1.16, `${vp.name} propScale out of range`);

    // Moon stays cleanly inside upper-left sky, safely below HUD and above shoreline/hills
    assert.ok(layout.moonX >= 70 && layout.moonX <= vp.w * 0.4, `${vp.name} moonX out of upper-left sky`);
    assert.ok(layout.moonY >= 100 && layout.moonY < horizonY * 0.7, `${vp.name} moonY overlaps HUD or swamp`);

    // Shoreline ridge always sits strictly above the existing swamp horizon line across the entire width
    for (let nx = 0; nx <= 1; nx += 0.1) {
      const ridgeY = sampleShoreRidgeY(nx * vp.w, vp.w, horizonY, layout.propScale);
      assert.ok(
        ridgeY < horizonY - 8,
        `${vp.name} shore ridge at nx=${nx.toFixed(1)} (${ridgeY.toFixed(1)}) must remain behind/above swamp horizon (${horizonY.toFixed(1)})`
      );
    }

    // Wooden sign & cattails remain horizontally inside viewport and anchored near shoreline
    assert.ok(layout.signX > vp.w * 0.65 && layout.signX < vp.w * 0.96, `${vp.name} signX out of right shore`);
    assert.ok(layout.cattailX > vp.w * 0.45 && layout.cattailX < vp.w * 0.72, `${vp.name} cattailX out of center-right shore`);
  }
});

test('2. Every new run starts with 3 full lives across all 5 internal difficulties while preserving multipliers & Normal default', () => {
  assert.equal(STARTING_RUN_LIVES, 3);
  assert.equal(DEFAULT_DIFFICULTY, 'normal');

  const expectedQuotas: Record<DifficultyId, { quota: number; mult: number }> = {
    very_easy: { quota: 50, mult: 1 },
    easy: { quota: 40, mult: 1.25 },
    normal: { quota: 20, mult: 1.5 },
    hard: { quota: 20, mult: 2 },
    master: { quota: 10, mult: 3 },
  };

  for (const diff of DIFFICULTY_ORDER) {
    assert.equal(getMaxEscapedGhosts(diff), expectedQuotas[diff].quota);
    assert.equal(getDifficultyMultiplier(diff), expectedQuotas[diff].mult);

    const state = createInitialState(1440, 900, 0, diff);
    assert.equal(state.lives, 3);
    assert.equal(state.maxLives, 3);

    startGame(state, makeSeededRng(10 + diff.length), 1, diff);
    const snap = getHudSnapshot(state);
    assert.equal(snap.lives, 3, `${diff} HUD must start with 3 full hearts`);
    assert.equal(snap.maxLives, 3);
    assert.equal(snap.missedCount, 0);
    assert.equal(snap.maxEscapedGhosts, expectedQuotas[diff].quota);
  }
});

test('3. Exact 3-life quota cycle on all 5 difficulties (50/40/30/20/10): reset ONLY on quota completion, never exceed quota, Game Over strictly once', () => {
  const quotas: Record<DifficultyId, number> = {
    very_easy: 50,
    easy: 40,
    normal: 20,
    hard: 20,
    master: 10,
  };

  for (const diff of DIFFICULTY_ORDER) {
    const quota = quotas[diff];
    const state = createInitialState(1440, 900, 0, diff);
    startGame(state, makeSeededRng(42), 2, diff);
    state.spawnCooldown = 999;

    // Quota 1: escapes 1..quota-1 keep lives=3 and increment counter without resetting
    for (let e = 1; e < quota; e++) {
      state.timeRemaining = 55;
      forceRegularEscape(state);
      assert.equal(state.lives, 3);
      assert.equal(state.missedCount, e);
      assert.equal(state.phase, 'playing');
    }
    // Escape == quota: deduct EXACTLY 1 life (3 -> 2), reset counter to 0, keep level 2 running
    state.timeRemaining = 55;
    forceRegularEscape(state);
    assert.equal(state.lives, 2, `${diff} must have 2 lives after 1st quota`);
    assert.equal(state.missedCount, 0, `${diff} counter must reset to 0 after 1st quota`);
    assert.equal(state.phase, 'playing');
    assert.equal(state.level, 2, `${diff} must continue same level after 1st life loss`);

    // Quota 2: deduct EXACTLY 1 life (2 -> 1), reset counter to 0, continue playing
    for (let e = 1; e <= quota; e++) {
      state.timeRemaining = 55;
      forceRegularEscape(state);
      if (e < quota) {
        assert.equal(state.lives, 2);
        assert.equal(state.missedCount, e);
      }
    }
    assert.equal(state.lives, 1, `${diff} must have 1 life after 2nd quota`);
    assert.equal(state.missedCount, 0, `${diff} counter must reset to 0 after 2nd quota`);
    assert.equal(state.phase, 'playing');

    // Quota 3: deduct final life (1 -> 0) and trigger Game Over ONCE
    for (let e = 1; e <= quota; e++) {
      state.timeRemaining = 55;
      forceRegularEscape(state);
    }
    assert.equal(state.lives, 0, `${diff} must have 0 lives after 3rd quota`);
    assert.equal(state.phase, 'gameover');
    assert.equal(state.gameOverReason, 'escaped_limit');
    const runCounterAfterGameOver = state.runCounter;

    // Duplicate finishRound calls and post-Game-Over steps MUST NOT deduct lives or trigger duplicate Game Over
    finishRound(state, 'escaped_limit');
    assert.equal(state.runCounter, runCounterAfterGameOver, 'Duplicate Game Over callback must be blocked');
    assert.equal(state.lives, 0);
  }
});

test('4. Boss escapes across all 5 Bosses (L10/20/30/40/50) share the exact 3-life quota without reducing Boss HP or double-counting', () => {
  for (const bossLevel of [10, 20, 30, 40, 50] as const) {
    const rng = makeSeededRng(bossLevel * 71);
    const state = createInitialState(1440, 900, 0, 'master'); // quota = 10
    startGame(state, rng, bossLevel, 'master');
    for (let i = 0; i < 40; i++) stepGame(state, 0.025, rng);

    const boss = getActiveBoss(state);
    assert.ok(boss && boss.boss);
    const initialHp = boss.boss.hp;
    assert.equal(state.lives, 3);

    // Position right before quota #1 completion (9/10) and let Boss naturally cross lower swamp boundary
    state.missedCount = 9;
    let escapedCount = 0;
    for (let i = 0; i < 900; i++) {
      const ev = stepGame(state, 0.025, rng);
      if (ev.bossEscaped) {
        escapedCount += 1;
        break;
      }
    }
    assert.equal(escapedCount, 1, `L${bossLevel} Boss escape must count strictly once`);
    assert.equal(state.lives, 2, `L${bossLevel} Boss completing quota #1 must remove exact 1 life (3 -> 2)`);
    assert.equal(state.missedCount, 0, `L${bossLevel} counter must reset to 0 after Boss quota completion`);
    assert.equal(state.phase, 'playing', `L${bossLevel} Boss encounter must continue with 2 lives left`);
    assert.equal(boss.boss.hp, initialHp, `L${bossLevel} Boss escape must NEVER reduce Boss HP`);
    assert.equal(state.score, 0, `L${bossLevel} Boss escape must NEVER award score`);
    assert.equal(state.bossDefeatInfo, null, `L${bossLevel} Boss escape must NEVER trigger victory`);
  }
});

test('5. Changing difficulty before a new run applies the new quota & restores 3 full lives; revive restores 1 life safely', () => {
  const state = createInitialState(1440, 900, 0, 'easy');
  startGame(state, makeSeededRng(5), 1, 'easy');
  assert.equal(state.maxEscapedGhosts, 40);
  assert.equal(state.lives, 3);

  // Exhaust all 3 lives on easy (120 escapes)
  state.spawnCooldown = 999;
  for (let i = 0; i < 120; i++) {
    state.timeRemaining = 50;
    forceRegularEscape(state);
  }
  assert.equal(state.phase, 'gameover');
  assert.equal(state.lives, 0);

  // Revive via rewarded ad restores exact 1 life and resets counter to 0 (and blocks 2nd ad revive)
  assert.equal(reviveFromGameOver(state, 'ad'), true);
  assert.equal(state.phase, 'playing');
  assert.equal(state.lives, 1);
  assert.equal(state.missedCount, 0);

  // Exhaust that 1 revived life -> Game Over
  for (let i = 0; i < 40; i++) {
    state.timeRemaining = 50;
    forceRegularEscape(state);
  }
  assert.equal(state.phase, 'gameover');
  assert.equal(state.lives, 0);
  assert.equal(reviveFromGameOver(state, 'ad'), false);

  // Switch difficulty on Game Over to Usta (quota = 10) and start new run -> 3 fresh lives, quota = 10
  assert.equal(setGameDifficulty(state, 'master'), true);
  startGame(state, makeSeededRng(9), 1, 'master');
  assert.equal(state.lives, 3);
  assert.equal(state.missedCount, 0);
  assert.equal(state.maxEscapedGhosts, 10);
});

test('6. Level 1–10 wooden sign logo fits centered inside plank bounds with preserved aspect ratio', () => {
  for (const propScale of [0.72, 0.89, 1.0, 1.16]) {
    const bw = 46 * propScale;
    const bh = 21 * propScale;
    const rect = computeWoodenSignLogoRect(bw, bh);

    // Centered horizontally and vertically inside the wooden signboard
    assert.ok(Math.abs(rect.x + rect.width * 0.5) < 1e-6);
    assert.ok(Math.abs(rect.y + rect.height * 0.5) < 1e-6);

    // Fits cleanly inside plank inner bounds without overflowing or clipping
    assert.ok(rect.width > bw * 1.4 && rect.width <= bw * 1.8);
    assert.ok(rect.height > bh * 1.3 && rect.height <= bh * 1.75);

    // Preserves exact canonical SwampTitleEmblem aspect ratio (360 / 162)
    assert.ok(Math.abs(rect.width / rect.height - 360 / 162) < 0.01);
  }
});

