import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARACTER_REGISTRY,
  FIRST_GROUP_GHOST_KINDS,
  defaultCharacterManager,
} from './characters';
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
  createInitialState,
  getGhostVisualBounds,
  getHudSnapshot,
  handlePointerTap,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import {
  BASE_LEVEL_REQUIRED_XP,
  getBaseLevelRequiredXp,
  getLevelConfig,
  getLevelRequiredXp,
  MAX_GAME_LEVEL,
} from './levels';
import { calculateGhostExpGain, GHOST_BASE_XP } from './rewards';
import type { GhostKind } from './types';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function legacyBaseRequiredXp(rawLevel: number): number {
  const level = Math.max(1, Math.min(MAX_GAME_LEVEL, Math.floor(rawLevel)));
  const n = level - 1;
  const raw = 80 + n * 55 + n * n * 14;
  if (level <= 9) return Math.round(raw / 10) * 10;
  if (level <= 24) return Math.round(raw / 50) * 50;
  return Math.round(raw / 100) * 100;
}

test('1-4. Level 5–9 spawn balance: all 5 First Group ghosts balanced, Fast Ghost never dominates, zero consecutive repeats, L1–4 untouched, L6–9 gradual ramp', () => {
  // Verify Level 1–4 weights remain completely untouched
  assert.equal(defaultCharacterManager.getWeightsForLevel(1).normal, 1);
  assert.ok(defaultCharacterManager.getWeightsForLevel(2).small > 0);
  assert.ok(defaultCharacterManager.getWeightsForLevel(3).approacher > 0);
  assert.ok(defaultCharacterManager.getWeightsForLevel(4).tall > 0);
  assert.equal(defaultCharacterManager.getWeightsForLevel(4).fat, 0);

  // Verify Level 5–9 theoretical weights keep approacher <= other ghosts
  for (const level of [5, 6, 7, 8, 9] as const) {
    const w = defaultCharacterManager.getWeightsForLevel(level);
    for (const k of FIRST_GROUP_GHOST_KINDS) {
      assert.ok(w[k] >= 0.15 && w[k] <= 0.25, `Level ${level} weight for ${k} (${w[k]}) outside balanced range`);
    }
    assert.ok(
      w.approacher <= w.normal && w.approacher <= w.small && w.approacher <= w.tall && w.approacher <= w.fat,
      `Level ${level}: Fast Ghost weight (${w.approacher}) must not exceed other ghosts`
    );
  }

  // Real 500-spawn simulation on Levels 5, 6, 7, 8, and 9
  for (const level of [5, 6, 7, 8, 9] as const) {
    const rng = makeSeededRng(5000 + level * 131);
    const state = createInitialState(430, 900);
    startGame(state, rng, level, 'normal');
    state.levelIntroInfo = null;
    state.levelIntroTimer = 0;

    const counts: Record<string, number> = {
      normal: 0,
      small: 0,
      approacher: 0,
      tall: 0,
      fat: 0,
    };
    let prev: GhostKind | null = null;
    let consecutiveRepeats = 0;

    for (let i = 0; i < 500; i++) {
      state.ghosts = [];
      state.spawnPoints = [];
      state.poolSurfaces = [];
      const g = spawnRandomGhost(state, rng, false);
      assert.ok(g);
      assert.ok(FIRST_GROUP_GHOST_KINDS.includes(g.kind), `Level ${level} spawned non-first-group kind ${g.kind}`);
      counts[g.kind]++;
      if (prev === g.kind) consecutiveRepeats++;
      prev = g.kind;
    }

    assert.equal(consecutiveRepeats, 0, `Level ${level} should not repeat the same ghost consecutively`);
    const approacherShare = counts.approacher / 500;
    const maxOtherShare = Math.max(counts.normal, counts.small, counts.tall, counts.fat) / 500;
    assert.ok(
      approacherShare <= 0.22 && approacherShare <= maxOtherShare,
      `Level ${level} Fast Ghost share ${(approacherShare * 100).toFixed(1)}% must not over-spawn (maxOther=${(maxOtherShare * 100).toFixed(1)}%)`
    );
    for (const k of FIRST_GROUP_GHOST_KINDS) {
      const share = counts[k] / 500;
      assert.ok(
        share >= 0.13 && share <= 0.27,
        `Level ${level} real spawn share for ${k} = ${(share * 100).toFixed(1)}% outside balanced [13%, 27%]`
      );
    }
  }

  // Verify Fast Ghost movement speed & durability are untouched
  assert.equal(CHARACTER_REGISTRY.approacher.requiredHits, 1);
  assert.equal(CHARACTER_REGISTRY.approacher.points, 20);
  assert.equal(CHARACTER_REGISTRY.approacher.defaultMovementMode, 'approach');

  // Verify Level 6 -> 7 -> 8 -> 9 gradual spawn density ramp
  for (const diff of ['normal', 'hard', 'master'] as const) {
    const c6 = getLevelConfig(6, diff);
    const c7 = getLevelConfig(7, diff);
    const c8 = getLevelConfig(8, diff);
    const c9 = getLevelConfig(9, diff);
    assert.ok(c7.spawnInterval < c6.spawnInterval);
    assert.ok(c8.spawnInterval < c7.spawnInterval);
    assert.ok(c9.spawnInterval < c8.spawnInterval);
    assert.ok(c9.maxConcurrent >= c6.maxConcurrent);
  }
});

test('5-9. Level 1–50 EXP targets strictly doubled ONCE across all 5 difficulties; EXP rewards, combo, Level 50 cap, overflow carry, and saves preserved', () => {
  assert.equal(BASE_LEVEL_REQUIRED_XP, 320);

  for (let level = 1; level <= MAX_GAME_LEVEL; level++) {
    const oldBase = legacyBaseRequiredXp(level);
    const newBase = getBaseLevelRequiredXp(level);
    const expectedBase = level <= 20 ? oldBase * 4 : oldBase * 2;
    assert.equal(newBase, expectedBase, `Level ${level} base EXP must match target (${expectedBase})`);

    for (const diff of DIFFICULTY_ORDER) {
      const targetMult = getDifficultyXpTargetMultiplier(diff);
      const expected = Math.round(newBase * targetMult);
      assert.equal(getLevelRequiredXp(level, diff), expected);
      assert.equal(getLevelConfig(level, diff).requiredXp, expected);

      // Verify exact ratio preserved vs Bebek (1.0x)
      const bebekTarget = getLevelRequiredXp(level, 'very_easy');
      assert.equal(expected, Math.round(bebekTarget * targetMult));
    }
  }

  // Confirm EXP earn rewards & combo multipliers are 100% unchanged
  assert.equal(GHOST_BASE_XP.normal, 10);
  assert.equal(GHOST_BASE_XP.small, 15);
  assert.equal(GHOST_BASE_XP.approacher, 20);
  assert.equal(GHOST_BASE_XP.tall, 25);
  assert.equal(GHOST_BASE_XP.fat, 35);
  assert.equal(GHOST_BASE_XP.scholar, 60);
  assert.equal(getDifficultyMultiplier('very_easy'), 1);
  assert.equal(getDifficultyMultiplier('easy'), 1.25);
  assert.equal(getDifficultyMultiplier('normal'), 1.5);
  assert.equal(getDifficultyMultiplier('hard'), 2);
  assert.equal(getDifficultyMultiplier('master'), 3);
  assert.equal(getComboMultiplierForStreak(20), 5);
  assert.equal(calculateGhostExpGain('normal', 'master', 20).earnedXp, 150);

  // Multi-level overflow EXP carry-over never loses excess EXP and respects Level 50 cap
  const rng = makeSeededRng(909);
  const state = createInitialState(430, 900, 0, 'normal');
  startGame(state, rng, 1, 'normal', true);
  const req1 = getLevelRequiredXp(1, 'normal'); // 320 * 1.2 = 384
  const req2 = getLevelRequiredXp(2, 'normal'); // 600 * 1.2 = 720
  assert.equal(req1, 384);
  assert.equal(req2, 720);

  const over = adminAddExp(state, req1 + req2 + 45);
  assert.equal(over?.leveledUpTo, 3);
  assert.equal(state.level, 3);
  assert.equal(state.levelXp, 45, 'Excess EXP after multi-level jump must carry over cleanly');
  assert.equal(getHudSnapshot(state).levelRequiredXp, getLevelRequiredXp(3, 'normal'));

  // Level 50 max level cap stays intact
  const capState = createInitialState(430, 900, 0, 'master');
  startGame(capState, rng, 50, 'master', true);
  assert.equal(getHudSnapshot(capState).isMaxLevel, true);
  adminAddExp(capState, 500000);
  assert.equal(capState.level, 50);
});

test('10-15. Approaching ghost glides back->front, holds fairly at foreground, smoothly retreats/submerges if untouched, counts miss strictly ONCE, cancels on catch, and triggers Game Over', () => {
  // A) Full untouched lifecycle: approaching -> holding -> retreating -> removed & missedCount += 1 strictly once
  const rng = makeSeededRng(3031);
  const state = createInitialState(430, 900, 0, 'normal');
  startGame(state, rng, 6, 'normal');
  state.levelIntroInfo = null;
  state.levelIntroTimer = 0;
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  state.spawnCooldown = 999;

  const ghost = spawnRandomGhost(state, rng, false, 'approacher', 'approach')!;
  assert.ok(ghost && ghost.approach);
  assert.equal(ghost.approach.approachStage, 'approaching');

  let sawApproaching = false;
  let sawHolding = false;
  let holdFrames = 0;
  let holdScale = 0;
  let sawRetreating = false;
  let retreatFrames = 0;
  let firstRetreatScale = 0;
  let lastRetreatScale = Infinity;
  let firstRetreatOpacity = 0;
  let lastRetreatOpacity = 1;
  let firstRetreatEmerge = 0;
  let lastRetreatEmerge = 1;

  for (let step = 0; step < 300; step++) {
    stepGame(state, 0.05, rng);
    const live = state.ghosts.find((g) => g.id === ghost.id);
    if (!live) break;
    const stage = live.approach?.approachStage;
    const sp = state.spawnPoints.find((p) => p.id === live.spawnId);
    if (stage === 'approaching') {
      sawApproaching = true;
    } else if (stage === 'holding') {
      sawHolding = true;
      holdFrames++;
      if (sp) holdScale = Math.max(holdScale, sp.scale);
      assert.equal(live.opacity, 1, 'Holding ghost must remain fully visible');
    } else if (stage === 'retreating') {
      sawRetreating = true;
      retreatFrames++;
      assert.equal(live.lifecycle, 'sinking', 'Retreating ghost should enter smooth sinking lifecycle');
      if (retreatFrames === 1 && sp) {
        firstRetreatScale = sp.scale;
        firstRetreatOpacity = live.opacity;
        firstRetreatEmerge = live.emergeProgress;
      }
      if (sp) lastRetreatScale = Math.min(lastRetreatScale, sp.scale);
      lastRetreatOpacity = Math.min(lastRetreatOpacity, live.opacity);
      lastRetreatEmerge = Math.min(lastRetreatEmerge, live.emergeProgress);
    }
  }

  assert.equal(sawApproaching, true, 'Ghost must travel back-to-front first');
  assert.equal(sawHolding, true, 'Ghost must hold at foreground final size/position');
  assert.ok(holdFrames >= 10, `Foreground hold should last multiple frames (saw ${holdFrames} frames)`);
  assert.equal(sawRetreating, true, 'Untouched ghost must enter smooth swamp retreat animation');
  assert.ok(retreatFrames >= 10, `Retreat animation must NEVER vanish in 1 frame (saw ${retreatFrames} frames)`);
  assert.ok(lastRetreatScale < firstRetreatScale * 0.85, 'Retreating ghost scale must shrink naturally');
  assert.ok(lastRetreatOpacity < firstRetreatOpacity * 0.35, 'Retreating ghost opacity must fade smoothly');
  assert.ok(lastRetreatEmerge < firstRetreatEmerge * 0.35, 'Retreating ghost must sink smoothly below waterline');
  assert.equal(state.ghosts.some((g) => g.id === ghost.id), false, 'Ghost must be completely removed after retreat');
  assert.equal(state.missedCount, 1, 'Escaped approaching ghost must increment missedCount strictly ONCE');

  // Extra ticks after removal never double-count the miss
  for (let i = 0; i < 20; i++) stepGame(state, 0.05, rng);
  assert.equal(state.missedCount, 1);

  // B) Catching during foreground hold cancels retreat, awards rewards ONCE, and NEVER counts as miss
  const catchGhost = spawnRandomGhost(state, rng, false, 'approacher', 'approach')!;
  for (let step = 0; step < 200; step++) {
    stepGame(state, 0.05, rng);
    if (catchGhost.approach?.approachStage === 'holding') break;
  }
  assert.equal(catchGhost.approach?.approachStage, 'holding');
  const spCatch = state.spawnPoints.find((p) => p.id === catchGhost.spawnId)!;
  const bCatch = getGhostVisualBounds(catchGhost, spCatch, state.swampMesh);
  const scoreBefore = state.score;
  const tap1 = handlePointerTap(state, bCatch.cx, bCatch.hitCy, rng);
  assert.equal(tap1.hit, true);
  assert.equal(catchGhost.caught, true);
  assert.equal(catchGhost.lifecycle, 'dying');
  assert.ok(state.score > scoreBefore);
  // Tapping again during death animation can NEVER double-catch
  const tapDup = handlePointerTap(state, bCatch.cx, bCatch.hitCy, rng);
  assert.equal(tapDup.hit, false);
  const scoreAfter = state.score;
  for (let i = 0; i < 40; i++) stepGame(state, 0.05, rng);
  assert.equal(state.score, scoreAfter);
  assert.equal(state.missedCount, 1, 'Caught ghost must never increment missedCount');

  // C) Foreground strike triggers strictly ONE escape; subsequent downward sink is visual-only and NEVER double-counts
  const strikeSinkGhost = spawnRandomGhost(state, rng, false, 'normal', 'approach')!;
  const missesBeforeStrike = state.missedCount;
  for (let step = 0; step < 260; step++) {
    stepGame(state, 0.05, rng);
    if (strikeSinkGhost.approach?.approachStage === 'retreating') break;
  }
  assert.equal(strikeSinkGhost.approach?.approachStage, 'retreating');
  assert.equal(strikeSinkGhost.approach?.strikeLanded, true, 'Foreground strike lunge must have landed');
  assert.equal(strikeSinkGhost.missHandled, true, 'Strike must mark missHandled strictly once');
  assert.equal(
    state.missedCount,
    missesBeforeStrike + 1,
    'Foreground strike must increment missedCount by strictly 1'
  );
  const spRet = state.spawnPoints.find((p) => p.id === strikeSinkGhost.spawnId)!;
  const bRet = getGhostVisualBounds(strikeSinkGhost, spRet, state.swampMesh);
  const postStrikeTap = handlePointerTap(state, bRet.cx, bRet.hitCy, rng);
  assert.equal(postStrikeTap.hit, false, 'Visual-only post-strike sinking ghost must not be re-caught');
  // Finish the downward sink animation completely -> missedCount MUST NOT increment a second time
  for (let step = 0; step < 60; step++) {
    stepGame(state, 0.05, rng);
  }
  assert.equal(
    state.ghosts.some((g) => g.id === strikeSinkGhost.id),
    false,
    'Sinking ghost should be removed once downward sink animation finishes'
  );
  assert.equal(
    state.missedCount,
    missesBeforeStrike + 1,
    'Visual-only downward sink after strike must NEVER count as a second escape'
  );

  // D) Escaping approaching ghost on final life & final quota triggers existing Game Over cleanly
  const goState = createInitialState(430, 900, 0, 'master');
  startGame(goState, rng, 6, 'master');
  goState.levelIntroInfo = null;
  goState.levelIntroTimer = 0;
  goState.ghosts = [];
  goState.spawnPoints = [];
  goState.poolSurfaces = [];
  goState.spawnCooldown = 999;
  goState.lives = 1;
  goState.missedCount = goState.maxEscapedGhosts - 1;
  const lastGhost = spawnRandomGhost(goState, rng, false, 'approacher', 'approach')!;
  for (let step = 0; step < 260; step++) {
    const ev = stepGame(goState, 0.05, rng);
    if (ev.endedRound) break;
  }
  assert.equal(lastGhost.missHandled, true);
  assert.equal(goState.phase, 'gameover');
  assert.equal(goState.gameOverReason, 'escaped_limit');
});

test('16-20. Yetişkin & Usta difficulty pacing: engaging from Level 1, Usta clearly harder than Yetişkin, smooth ramp L6–9 & L11–19, fair playable limits, Bebek/Çocuk/Ergen preserved', () => {
  // Bebek, Çocuk, Ergen existing core profiles preserved
  assert.deepEqual(DIFFICULTY_PROFILES.very_easy.spawnIntervalRange, [3.0, 4.0]);
  assert.deepEqual(DIFFICULTY_PROFILES.easy.spawnIntervalRange, [2.6, 3.6]);
  assert.deepEqual(DIFFICULTY_PROFILES.normal.spawnIntervalRange, [2.3, 3.2]);
  assert.equal(getLevelConfig(1, 'normal').maxConcurrent, 2);
  assert.equal(getLevelConfig(6, 'normal').maxConcurrent, 3);

  // Level 1 (with 2x L1–20 normal ghost spawn rate): Yetişkin noticeably brisker than Ergen, Usta clearly harder than Yetişkin
  const e1 = getLevelConfig(1, 'normal');
  const h1 = getLevelConfig(1, 'hard');
  const m1 = getLevelConfig(1, 'master');

  assert.ok(h1.spawnInterval < e1.spawnInterval - 0.25, `Yetişkin L1 spawn (${h1.spawnInterval}s) must feel brisker than Ergen (${e1.spawnInterval}s)`);
  assert.ok(h1.spawnInterval >= 0.75, 'Yetişkin L1 must not overwhelm player at start');
  assert.ok(m1.spawnInterval < h1.spawnInterval - 0.1, `Usta L1 spawn (${m1.spawnInterval}s) must be noticeably tighter than Yetişkin (${h1.spawnInterval}s)`);
  assert.ok(m1.spawnInterval >= 0.65, 'Usta L1 must remain controlled and fair');
  assert.equal(h1.maxConcurrent, 2);
  assert.equal(m1.maxConcurrent, 3);
  assert.ok(m1.baseHoverDuration < h1.baseHoverDuration && h1.baseHoverDuration < e1.baseHoverDuration);
  assert.ok(m1.approachHoldDuration < h1.approachHoldDuration && h1.approachHoldDuration < e1.approachHoldDuration);

  // Across L5, L6–9, L11–15, L16–19: Usta strictly harder than Yetişkin AND smooth monotonic progression
  for (const level of [5, 6, 7, 8, 9, 12, 15, 16, 18, 19] as const) {
    const hc = getLevelConfig(level, 'hard');
    const mc = getLevelConfig(level, 'master');
    assert.ok(mc.spawnInterval < hc.spawnInterval, `L${level}: Usta spawn (${mc.spawnInterval}) < Yetişkin (${hc.spawnInterval})`);
    assert.ok(mc.movementSpeedMultiplier > hc.movementSpeedMultiplier, `L${level}: Usta speed > Yetişkin`);
    assert.ok(mc.baseHoverDuration < hc.baseHoverDuration, `L${level}: Usta hover < Yetişkin`);
    assert.ok(mc.approachDuration < hc.approachDuration, `L${level}: Usta approachDuration < Yetişkin`);
    assert.ok(mc.approachHoldDuration < hc.approachHoldDuration, `L${level}: Usta holdDuration < Yetişkin`);
    assert.ok(mc.maxConcurrent >= hc.maxConcurrent, `L${level}: Usta maxConcurrent >= Yetişkin`);
  }

  // Peak L16–19 vs L6–9 vs L1 monotonic tightening + fair playability floors even at L50
  for (const diff of ['hard', 'master'] as const) {
    const l1 = getLevelConfig(1, diff);
    const l6 = getLevelConfig(6, diff);
    const l9 = getLevelConfig(9, diff);
    const l16 = getLevelConfig(16, diff);
    const l19 = getLevelConfig(19, diff);
    const l50 = getLevelConfig(50, diff);

    assert.ok(l6.spawnInterval < l1.spawnInterval);
    assert.ok(l9.spawnInterval < l6.spawnInterval);
    assert.ok(l16.spawnInterval < l9.spawnInterval);
    assert.ok(l19.spawnInterval <= l16.spawnInterval);

    // Safe human reaction & tappability floors even at Level 50
    assert.ok(l50.movementSpeedMultiplier <= 1.56, `${diff} L50 speed must remain fair`);
    assert.ok(l50.hoverDurationMin >= 0.84, `${diff} L50 hoverMin (${l50.hoverDurationMin}) must stay tappable`);
    assert.ok(l50.approachDuration >= 1.65, `${diff} L50 approachDuration (${l50.approachDuration}) must stay fair`);
    assert.ok(l50.approachHoldDuration >= 0.42, `${diff} L50 holdDuration (${l50.approachHoldDuration}) must stay fair`);
  }
});
