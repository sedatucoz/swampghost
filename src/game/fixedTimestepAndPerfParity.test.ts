import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createInitialState,
  handlePointerTap,
  spawnAdminRegularGhost,
  startGame,
  stepGame,
} from './engine';
import {
  createEmptyStepEvents,
  FIXED_SIM_STEP_SEC,
  FixedTimestepAccumulator,
  hasActiveForegroundVfx,
  mergeGameStepEvents,
} from './fixedTimestep';
import {
  EARLY_STAGE_GHOST_KINDS,
  getPrioritySpriteKindsForLevel,
  ShelfAtlasPacker,
} from './ghostSpriteAtlas';
import {
  CORE_REFERENCE_GHOST_KINDS,
  REFERENCE_GHOST_SPRITES,
} from './referenceGhostSprites';

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('FixedTimestepAccumulator produces identical simulation at 30 FPS vs 60 FPS', () => {
  const rng60 = createSeededRng(424242);
  const rng30 = createSeededRng(424242);

  const state60 = createInitialState(390, 844, 0, 'normal');
  const state30 = createInitialState(390, 844, 0, 'normal');

  startGame(state60, rng60, 1, 'normal');
  startGame(state30, rng30, 1, 'normal');
  // Dismiss level intro banner so both states run active gameplay timers immediately
  state60.levelIntroTimer = 0;
  state60.levelIntroInfo = null;
  state30.levelIntroTimer = 0;
  state30.levelIntroInfo = null;

  const acc60 = new FixedTimestepAccumulator();
  const acc30 = new FixedTimestepAccumulator();

  const ev60 = createEmptyStepEvents();
  const ev30 = createEmptyStepEvents();

  // Simulate exact 2.0 seconds: 120 frames @ 60 FPS vs 60 frames @ 30 FPS
  for (let i = 0; i < 120; i++) {
    acc60.advance(1 / 60, (dt) => {
      const sub = stepGame(state60, dt, rng60);
      mergeGameStepEvents(ev60, sub);
      return sub.endedRound || state60.phase !== 'playing';
    });
  }

  for (let i = 0; i < 60; i++) {
    acc30.advance(1 / 30, (dt) => {
      const sub = stepGame(state30, dt, rng30);
      mergeGameStepEvents(ev30, sub);
      return sub.endedRound || state30.phase !== 'playing';
    });
  }

  assert.equal(state60.elapsedTime.toFixed(6), state30.elapsedTime.toFixed(6));
  assert.equal(state60.timeRemaining.toFixed(6), state30.timeRemaining.toFixed(6));
  assert.equal(state60.ghosts.length, state30.ghosts.length);
  assert.equal(ev60.emergedGhosts, ev30.emergedGhosts);
  assert.equal(ev60.spawnedBubbles, ev30.spawnedBubbles);
  for (let i = 0; i < state60.ghosts.length; i++) {
    assert.equal(state60.ghosts[i].kind, state30.ghosts[i].kind);
    assert.equal(
      state60.ghosts[i].emergeProgress.toFixed(6),
      state30.ghosts[i].emergeProgress.toFixed(6)
    );
    assert.equal(
      (state60.ghosts[i].dodgeOffsetX ?? 0).toFixed(6),
      (state30.ghosts[i].dodgeOffsetX ?? 0).toFixed(6)
    );
  }
});

test('FixedTimestepAccumulator clamps huge lag spikes to prevent spiral-of-death', () => {
  const acc = new FixedTimestepAccumulator();
  let steps = 0;
  acc.advance(2.5, (dt) => {
    assert.equal(dt, FIXED_SIM_STEP_SEC);
    steps += 1;
  });
  assert.ok(steps >= 1 && steps <= 4, `Expected 1..4 clamped substeps, got ${steps}`);
});

test('ShelfAtlasPacker packs all 15 reference ghost sprites losslessly on 2048x2048 with zero overlap', () => {
  const packer = new ShelfAtlasPacker(2048, 2048, 2);
  const rects: Array<{ kind: string; sx: number; sy: number; sw: number; sh: number }> = [];

  for (const kind of CORE_REFERENCE_GHOST_KINDS) {
    const spec = REFERENCE_GHOST_SPRITES[kind];
    const rect = packer.allocate(kind, spec.naturalWidth, spec.naturalHeight);
    assert.ok(rect, `Expected ${kind} (${spec.naturalWidth}x${spec.naturalHeight}) to fit in atlas`);
    assert.equal(rect.sw, spec.naturalWidth, `${kind} width must stay exact 1:1`);
    assert.equal(rect.sh, spec.naturalHeight, `${kind} height must stay exact 1:1`);
    assert.ok(rect.sx + rect.sw <= 2048);
    assert.ok(rect.sy + rect.sh <= 2048);
    rects.push({ kind, ...rect });
  }

  assert.equal(packer.getCount(), CORE_REFERENCE_GHOST_KINDS.length);

  // Verify zero pairwise overlap including 2px bleed gutter
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i];
      const b = rects[j];
      const separated =
        a.sx + a.sw + 2 <= b.sx ||
        b.sx + b.sw + 2 <= a.sx ||
        a.sy + a.sh + 2 <= b.sy ||
        b.sy + b.sh + 2 <= a.sy;
      assert.ok(separated, `Atlas rects overlap between ${a.kind} and ${b.kind}`);
    }
  }
});

test('getPrioritySpriteKindsForLevel stages sprites by level progression', () => {
  const lvl1 = getPrioritySpriteKindsForLevel(1);
  const lvl12 = getPrioritySpriteKindsForLevel(12);
  const lvl25 = getPrioritySpriteKindsForLevel(25);

  assert.equal(lvl1.length, EARLY_STAGE_GHOST_KINDS.length);
  assert.ok(lvl12.length > lvl1.length);
  assert.equal(lvl25.length, CORE_REFERENCE_GHOST_KINDS.length);
});

test('hasActiveForegroundVfx detects active VFX accurately and returns false on empty arena', () => {
  const state = createInitialState(390, 844, 0, 'normal');
  state.phase = 'playing';
  state.levelIntroTimer = 0;
  state.levelTransitionTimer = 0;
  state.helperCompanion.enabled = false;
  state.ghosts = [];
  state.drops = [];
  for (const ps of state.poolSurfaces) {
    ps.splashImpulse = 0;
  }

  // Must return false even when pre-allocated particle/ripple/floatingText pools exist with active=false
  assert.ok(state.ripples.length > 0 && state.floatingTexts.length > 0);
  assert.equal(hasActiveForegroundVfx(state), false);

  state.abilities.lanternRemaining = 2.0;
  assert.equal(hasActiveForegroundVfx(state), true);
  state.abilities.lanternRemaining = 0;
  assert.equal(hasActiveForegroundVfx(state), false);
});

test('handlePointerTap fast AABB early-reject preserves exact elliptical catch hitboxes', () => {
  const rng = createSeededRng(777);
  const state = createInitialState(390, 844, 0, 'normal');
  startGame(state, rng, 1, 'normal', true);
  state.levelIntroTimer = 0;
  state.levelIntroInfo = null;
  state.ghosts = [];

  spawnAdminRegularGhost(state, 'normal', rng);
  assert.equal(state.ghosts.length, 1);
  const ghost = state.ghosts[0];
  ghost.lifecycle = 'hovering';
  ghost.emergeProgress = 1.0;

  const spawn = state.spawnPoints.find((sp) => sp.id === ghost.spawnId);
  assert.ok(spawn);

  // Tap far away should miss cleanly
  const miss = handlePointerTap(state, 5, 5, rng);
  assert.equal(miss.hit, false);

  // Tap directly on ghost body should catch cleanly
  const hit = handlePointerTap(state, spawn.x, spawn.y - 42 * spawn.scale, rng);
  assert.equal(hit.hit, true);
  assert.equal(hit.ghostKind, 'normal');
});
