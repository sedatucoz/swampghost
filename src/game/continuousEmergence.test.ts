import assert from 'node:assert/strict';
import test from 'node:test';
import { CHARACTER_KINDS, getCharacterDefinition } from './characters';
import { DIFFICULTY_ORDER } from './difficulty';
import {
  computeContinuousEmergeDuration,
  createInitialState,
  easeOutSwampHeavy,
  spawnBossForLevel,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import { getLevelConfig } from './levels';
import { buildSwampAttractors } from './swampFlow';
import { computeSwampMorphPose } from './swampMorph';

test('easeOutSwampHeavy is strictly monotonic, smooth ease-out, with zero overshoot or sudden snap', () => {
  assert.equal(easeOutSwampHeavy(0), 0);
  assert.equal(easeOutSwampHeavy(1), 1);

  const steps = 20;
  let prev = 0;
  let prevDelta = Infinity;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const val = easeOutSwampHeavy(t);
    const delta = val - prev;
    assert.ok(val > prev, `t=${t}: curve must strictly increase (${val} > ${prev})`);
    assert.ok(val <= 1.0, `t=${t}: curve must never overshoot 1.0 (got ${val})`);
    assert.ok(
      delta <= prevDelta + 0.002,
      `t=${t}: curve must be smooth ease-out without sudden acceleration (delta=${delta.toFixed(4)} vs prev=${prevDelta.toFixed(4)})`
    );
    prev = val;
    prevDelta = delta;
  }
});

test('Level 1 ghost starts rising immediately with simultaneous swamp ripples (zero motionless wait) and takes 1.5-2.0s', () => {
  const state = createInitialState(1440, 900, 0, 'easy');
  startGame(state, () => 0.5, 1, 'easy');

  assert.equal(state.ghosts.length, 1);
  const ghost = state.ghosts[0];
  assert.equal(ghost.lifecycle, 'rising', 'First ghost must begin rising immediately with no bubbling wait');
  assert.equal(ghost.emergeProgress, 0);
  assert.ok(
    ghost.phaseDuration >= 1.5 && ghost.phaseDuration <= 2.0,
    `Complete emergence duration (${ghost.phaseDuration}s) must be within 1.5-2.0s`
  );

  // Initial swamp ripple forms simultaneously at spawn
  const activeRipplesAtStart = state.ripples.filter((r) => r.active).length;
  assert.ok(activeRipplesAtStart >= 1, 'Swamp ripples must begin immediately as the ghost starts rising');

  // Step frame-by-frame at ~30fps until hovering: verify continuous slow rise, zero wait, zero jump, progressive reveal
  const dt = 0.033;
  let elapsed = 0;
  let prevEmerge = 0;
  let sawPartialEarly = false;
  let sawHeadBeforeEyes = false;
  let sawSwampWaveDuringRise = false;

  const horizonY = state.height * state.swampHorizonRatio;
  while (ghost.lifecycle === 'rising' && elapsed < 3.0) {
    stepGame(state, dt, () => 0.5);
    elapsed += dt;

    if (ghost.lifecycle === 'rising') {
      const delta = ghost.emergeProgress - prevEmerge;
      assert.ok(delta > 0, `t=${elapsed.toFixed(2)}s: ghost must keep rising continuously`);
      assert.ok(
        delta < 0.06,
        `t=${elapsed.toFixed(2)}s: rise step (${delta.toFixed(4)}) must be gradual with no sudden pop`
      );
      assert.ok(ghost.emergeProgress <= 1.0, 'emergeProgress must never overshoot 1.0');

      const pose = computeSwampMorphPose(ghost);
      if (elapsed > 0.2 && elapsed < 0.6 && pose.bodyMorph > 0.1 && pose.bodyMorph < 0.55) {
        sawPartialEarly = true;
      }
      if (pose.headFormation > 0.4 && pose.eyeReveal < 0.25) {
        sawHeadBeforeEyes = true;
      }

      const spawnById = new Map(state.spawnPoints.map((s) => [s.id, s]));
      const surfaceById = new Map(state.poolSurfaces.map((s) => [s.spawnId, s]));
      const attractors = buildSwampAttractors(
        state.ghosts,
        spawnById,
        surfaceById,
        state.height,
        horizonY,
        state.width
      );
      const firstAttractor = attractors[0];
      if (firstAttractor && (firstAttractor.waveAmp ?? 0) > 0.25 && (firstAttractor.moundStrength ?? 0) > 0.05) {
        sawSwampWaveDuringRise = true;
      }

      prevEmerge = ghost.emergeProgress;
    }
  }

  assert.equal(ghost.lifecycle, 'hovering', 'Ghost must finish rising into hovering stance');
  assert.equal(ghost.emergeProgress, 1);
  assert.ok(
    elapsed >= 1.5 && elapsed <= 2.05,
    `Total Level 1 emergence took ${elapsed.toFixed(2)}s (must be ~1.5-2.0s)`
  );
  assert.ok(sawPartialEarly, 'Ghost must be only partially emerged during early rise (not revealed all at once)');
  assert.ok(sawHeadBeforeEyes, 'Upper head must emerge progressively before eyes and lower body');
  assert.ok(sawSwampWaveDuringRise, 'Swamp waves and local swell must animate together with the rising ghost');
});

test('Every ghost type (all 12 kinds + Boss) across difficulties and levels emerges continuously in 1.5-2.0s', () => {
  for (const difficulty of DIFFICULTY_ORDER) {
    for (const level of [1, 10, 20]) {
      const cfg = getLevelConfig(level, difficulty);
      for (const kind of CHARACTER_KINDS) {
        const def = getCharacterDefinition(kind);
        const dur = computeContinuousEmergeDuration(cfg, def, cfg.movementSpeedMultiplier, false);
        assert.ok(
          dur >= 1.5 && dur <= 2.0,
          `${difficulty} L${level} ${kind}: duration ${dur}s must be strictly within 1.5-2.0s`
        );
      }
    }
  }

  // Verify live spawn behavior for larger, rare, approaching, and Boss ghosts
  const state = createInitialState(1440, 900, 0, 'normal');
  startGame(state, () => 0.5, 16, 'normal');
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  state.spawnCooldown = 999;

  let seed = 101;
  const nextRng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  for (const kind of ['normal', 'small', 'tall', 'fat', 'approacher', 'rare', 'giant'] as const) {
    state.ghosts = [];
    state.spawnPoints = [];
    state.poolSurfaces = [];
    const g = spawnRandomGhost(state, nextRng, false, kind)!;
    assert.ok(g, `${kind} must spawn cleanly`);
    assert.equal(g.lifecycle, 'rising', `${kind} must start rising immediately`);
    assert.equal(g.emergeProgress, 0, `${kind} must start submerged at 0`);
    assert.ok(g.phaseDuration >= 1.5 && g.phaseDuration <= 2.0, `${kind} duration=${g.phaseDuration}`);

    // Step 0.05s and verify gentle continuous lift from 0 without any sudden jump
    stepGame(state, 0.05, nextRng);
    assert.ok(
      g.emergeProgress > 0.01 && g.emergeProgress < 0.12,
      `${g.kind} at t=0.05s should rise gently from 0 (got ${g.emergeProgress.toFixed(4)})`
    );
  }

  // Verify Boss continuous emergence from 0 (no instant 0.28 jump!)
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  state.level = 10;
  const boss = spawnBossForLevel(state, () => 0.5);
  assert.equal(boss.lifecycle, 'rising');
  assert.equal(boss.emergeProgress, 0);
  stepGame(state, 0.05, () => 0.5);
  assert.ok(
    boss.emergeProgress > 0.01 && boss.emergeProgress < 0.12,
    `Boss at t=0.05s must emerge smoothly from 0 without jumping (got ${boss.emergeProgress.toFixed(4)})`
  );
});
