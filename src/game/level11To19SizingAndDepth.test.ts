import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARACTER_REGISTRY,
  SECOND_GROUP_GHOST_KINDS,
  defaultCharacterManager,
} from './characters';
import {
  createInitialState,
  getGhostVisualBounds,
  handlePointerTap,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import { getLevelConfig } from './levels';
import {
  REFERENCE_GHOST_SPRITES,
  computeReferenceSpriteDrawRect,
} from './referenceGhostSprites';
import type { GhostKind } from './types';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('1. Level 11–19 ghost sizes are individually calibrated to Level 1–9 proportions with identical normal/mirror dimensions', () => {
  // Confirm Level 1–9 reference dimensions are 100% untouched
  assert.equal(CHARACTER_REGISTRY.normal.widthScale, 1.08);
  assert.equal(CHARACTER_REGISTRY.normal.heightScale, 1.0);
  assert.equal(CHARACTER_REGISTRY.small.widthScale, 0.72);
  assert.equal(CHARACTER_REGISTRY.small.heightScale, 0.56);
  assert.equal(CHARACTER_REGISTRY.approacher.widthScale, 1.24);
  assert.equal(CHARACTER_REGISTRY.approacher.heightScale, 0.96);
  assert.equal(CHARACTER_REGISTRY.tall.widthScale, 0.76);
  assert.equal(CHARACTER_REGISTRY.tall.heightScale, 1.46);
  assert.equal(CHARACTER_REGISTRY.fat.widthScale, 1.5);
  assert.equal(CHARACTER_REGISTRY.fat.heightScale, 0.94);

  // Measure rendered mid-swamp bounding boxes on mobile portrait (430x900, scale = 1.02 * 0.875)
  const midScale = 1.02 * 0.875;
  const measure = (kind: GhostKind, mirrored = false) => {
    const def = CHARACTER_REGISTRY[kind];
    const spec = REFERENCE_GHOST_SPRITES[kind as keyof typeof REFERENCE_GHOST_SPRITES];
    const fullH =
      172 * midScale * def.heightScale * Math.min(1.14, Math.max(0.98, def.riseHeightFactor));
    return computeReferenceSpriteDrawRect(spec, 215, 650, fullH, 1.0, spec.naturalWidth, spec.naturalHeight, mirrored);
  };

  const smallRect = measure('small');
  const fatRect = measure('fat');

  const uniqueDimensions = new Set<string>();
  for (const kind of SECOND_GROUP_GHOST_KINDS) {
    const rectNormal = measure(kind, false);
    const rectMirror = measure(kind, true);

    // Identical width & height between normal and mirrored sprites
    assert.equal(rectNormal.width, rectMirror.width, `${kind} normal vs mirror width mismatch`);
    assert.equal(rectNormal.height, rectMirror.height, `${kind} normal vs mirror height mismatch`);

    // Strictly preserves original PNG natural aspect ratio
    const spec = REFERENCE_GHOST_SPRITES[kind as keyof typeof REFERENCE_GHOST_SPRITES];
    const expectedAspect = spec.naturalWidth / spec.naturalHeight;
    assert.ok(
      Math.abs(rectNormal.width / rectNormal.height - expectedAspect) < 0.001,
      `${kind} aspect ratio distorted`
    );

    // Balanced cleanly within Level 1–9 range (larger than Small, never wider/taller than oversized ceiling)
    assert.ok(
      rectNormal.width >= smallRect.width * 1.1 && rectNormal.width <= fatRect.width * 1.04,
      `${kind} mid-swamp width ${rectNormal.width.toFixed(1)} outside balanced L1-9 range [${(smallRect.width * 1.1).toFixed(1)}, ${(fatRect.width * 1.04).toFixed(1)}]`
    );
    assert.ok(
      rectNormal.height >= smallRect.height * 1.15 && rectNormal.height <= fatRect.height * 1.02,
      `${kind} mid-swamp height ${rectNormal.height.toFixed(1)} outside balanced L1-9 range [${(smallRect.height * 1.15).toFixed(1)}, ${(fatRect.height * 1.02).toFixed(1)}]`
    );

    uniqueDimensions.add(`${Math.round(rectNormal.width)}x${Math.round(rectNormal.height)}`);
  }

  // Not forced to identical uniform dimensions across all 5 species
  assert.ok(uniqueDimensions.size >= 4, 'Each Level 11–19 ghost should keep its individual proportion');
});

test('2. Level 11–19 ghosts actually use back-to-front 1/Z depth approach, start small at horizon, grow smoothly, and never leak Fast Ghost', () => {
  // Confirm Level 9 config remains intact
  const l9Cfg = getLevelConfig(9, 'normal');
  assert.equal(l9Cfg.maxConcurrentApproachers, 2);
  assert.ok(l9Cfg.approachChance > 0.3);

  // Confirm Level 11–19 have active approach parameters
  for (let lvl = 11; lvl <= 19; lvl++) {
    const cfg = getLevelConfig(lvl, 'normal');
    assert.ok(cfg.maxConcurrentApproachers >= 1, `Level ${lvl} must allow concurrent approachers`);
    assert.ok(cfg.approachChance >= 0.35 && cfg.approachChance <= 0.58, `Level ${lvl} approachChance=${cfg.approachChance} out of balanced range`);
  }

  // Simulate Level 16 spawns on mobile portrait (430x900) and verify back-to-front approach mix & diversity
  const rng = makeSeededRng(16016);
  const state = createInitialState(430, 900);
  startGame(state, rng, 16, 'normal');
  state.levelIntroInfo = null;
  state.levelIntroTimer = 0;

  let approachCount = 0;
  let emergeCount = 0;
  const approachKinds = new Set<GhostKind>();
  const approachLanes: number[] = [];
  const emergeRows = new Set<number>();

  for (let i = 0; i < 120; i++) {
    state.ghosts = [];
    state.spawnPoints = [];
    state.poolSurfaces = [];
    const g = spawnRandomGhost(state, rng, false);
    assert.ok(g, 'spawnRandomGhost should produce a ghost');
    assert.ok(
      SECOND_GROUP_GHOST_KINDS.includes(g.kind),
      `Level 16 leaked non-second-group kind: ${g.kind}`
    );
    const sp = state.spawnPoints.find((p) => p.id === g.spawnId);
    assert.ok(sp);
    if (g.movementMode === 'approach') {
      approachCount++;
      approachKinds.add(g.kind);
      assert.notEqual(g.kind, 'prankster', 'Prankster must stay in emerge mode to preserve Stage-1 prank fakeout');
      assert.ok(g.approach);
      approachLanes.push(g.approach.lane);
      // Starts small near the distant horizon
      assert.ok(g.approach.perspectiveScale < 0.5, `Approacher should start small (got ${g.approach.perspectiveScale})`);
      assert.ok(sp.y < 520, `Approacher should start near back horizon (got y=${sp.y})`);
    } else {
      emergeCount++;
      emergeRows.add(sp.row);
    }
  }

  // Balanced back-to-front mix (both approaching AND organic depth-varied emerging ghosts!)
  assert.ok(approachCount >= 25 && approachCount <= 75, `Expected balanced approach share, got ${approachCount}/120`);
  assert.ok(emergeCount >= 40, `Expected varied emerge spawns too, got ${emergeCount}/120`);
  assert.ok(approachKinds.has('scholar') && approachKinds.has('scary') && approachKinds.has('fiery') && approachKinds.has('wealthy'),
    `All 4 non-prankster L11-19 ghosts should approach from back (got ${[...approachKinds].join(', ')})`
  );

  // Approach lanes & emerge depth rows are spread across the swamp (not stuck at one point)
  const laneSpan = Math.max(...approachLanes) - Math.min(...approachLanes);
  assert.ok(laneSpan > 1.1, `Approach lanes should span left-to-right (span=${laneSpan.toFixed(2)})`);
  assert.equal(emergeRows.size, 3, 'Emerge spawns should cover back (0), mid (1), and front (2) depth rows');
});

test('3. Approaching Level 11–19 ghost scales smoothly and monotonically with Y while keeping hitbox synced', () => {
  const rng = makeSeededRng(2026);
  const state = createInitialState(430, 900);
  startGame(state, rng, 15, 'normal');
  state.levelIntroInfo = null;
  state.levelIntroTimer = 0;
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  state.spawnCooldown = 99;

  const g = spawnRandomGhost(state, rng, false, 'scholar', 'approach');
  assert.ok(g && g.approach);

  let prevY = -Infinity;
  let prevScale = -Infinity;
  let maxScaleJump = 0;

  for (let step = 0; step < 35; step++) {
    stepGame(state, 0.05, rng);
    const sp = state.spawnPoints.find((p) => p.id === g.spawnId);
    assert.ok(sp, `Ghost disappeared prematurely at step ${step}`);
    const bounds = getGhostVisualBounds(g, sp, state.swampMesh);

    if (prevScale > 0) {
      assert.ok(sp.y >= prevY - 0.5, `Approaching Y must progress monotonically forward (${prevY} -> ${sp.y})`);
      assert.ok(sp.scale >= prevScale - 0.001, `Approaching scale must grow smoothly (${prevScale} -> ${sp.scale})`);
      maxScaleJump = Math.max(maxScaleJump, sp.scale - prevScale);
    }
    // Hitbox stays tightly synchronized to live projected position
    assert.ok(Math.abs(bounds.cx - sp.x) < 12, `Hitbox cx ${bounds.cx} drifted from live sp.x ${sp.x}`);
    assert.ok(Math.abs(bounds.waterlineY - sp.y) < 28, `Hitbox waterlineY drifted from sp.y`);

    prevY = sp.y;
    prevScale = sp.scale;
  }

  assert.ok(prevScale > 0.72, `Ghost should grow noticeably as it approaches (reached scale=${prevScale.toFixed(2)})`);
  assert.ok(maxScaleJump < 0.08, `Scale transition must be smooth with no abrupt jump (maxJump=${maxScaleJump.toFixed(3)})`);

  // Tapping live hitbox mid-approach catches scholar cleanly and awards high EXP
  const sp = state.spawnPoints.find((p) => p.id === g.spawnId)!;
  const bounds = getGhostVisualBounds(g, sp, state.swampMesh);
  const res = handlePointerTap(state, bounds.cx, bounds.hitCy, rng);
  assert.equal(res.hit, true);
  assert.equal(res.ghostKind, 'scholar');
  assert.ok((res.xpAwarded ?? 0) >= 60, `Bilgin Hayalet must preserve high EXP (got ${res.xpAwarded})`);
});

test('4. Level 11–19 spawn distribution is genuinely balanced with strong debuts and zero consecutive repeats on L12–19', () => {
  // Check theoretical weights on debut levels L12–15 and full pool L16–19
  const w12 = defaultCharacterManager.getWeightsForLevel(12);
  assert.ok(w12.scary > w12.scholar, `Level 12 debut ghost scary (${w12.scary}) should appear generously`);

  const w15 = defaultCharacterManager.getWeightsForLevel(15);
  assert.ok(w15.wealthy >= 0.20, `Level 15 debut ghost wealthy (${w15.wealthy}) should be clearly present`);

  const w16 = defaultCharacterManager.getWeightsForLevel(16);
  for (const k of SECOND_GROUP_GHOST_KINDS) {
    assert.ok(w16[k] >= 0.16 && w16[k] <= 0.25, `Level 16 weight for ${k} (${w16[k]}) should stay balanced`);
  }

  // Run 500 simulated real spawns on Level 16 and verify actual frequencies & zero back-to-back repeats
  const rng = makeSeededRng(77716);
  const state = createInitialState(430, 900);
  startGame(state, rng, 16, 'normal');
  state.levelIntroInfo = null;
  state.levelIntroTimer = 0;

  const counts: Record<string, number> = {
    scholar: 0,
    scary: 0,
    fiery: 0,
    prankster: 0,
    wealthy: 0,
  };
  let prevKind: GhostKind | null = null;
  let consecutiveRepeats = 0;

  for (let i = 0; i < 500; i++) {
    state.ghosts = [];
    state.spawnPoints = [];
    state.poolSurfaces = [];
    const g = spawnRandomGhost(state, rng, false);
    assert.ok(g);
    assert.ok(SECOND_GROUP_GHOST_KINDS.includes(g.kind), `Unexpected kind ${g.kind} on L16`);
    counts[g.kind]++;
    if (prevKind === g.kind) {
      consecutiveRepeats++;
    }
    prevKind = g.kind;
  }

  assert.equal(consecutiveRepeats, 0, 'Level 16 must never repeat the same ghost consecutively');
  for (const k of SECOND_GROUP_GHOST_KINDS) {
    const share = counts[k] / 500;
    assert.ok(
      share >= 0.14 && share <= 0.26,
      `Level 16 real spawn share for ${k} = ${(share * 100).toFixed(1)}% outside balanced [14%, 26%]`
    );
  }
});

test('5. Approaching Fiery (tap-1 dodge + tap-2 catch) and Scary (tap-1 claw attack + tap-2 catch) work seamlessly while approaching', () => {
  // A) Approaching Fiery Hayalet
  const rngF = makeSeededRng(3131);
  const stateF = createInitialState(430, 900);
  startGame(stateF, rngF, 13, 'normal');
  stateF.levelIntroInfo = null;
  stateF.levelIntroTimer = 0;
  stateF.ghosts = [];
  stateF.spawnPoints = [];
  stateF.poolSurfaces = [];
  stateF.spawnCooldown = 99;

  const fiery = spawnRandomGhost(stateF, rngF, false, 'fiery', 'approach')!;
  for (let i = 0; i < 16; i++) stepGame(stateF, 0.05, rngF);
  const spF = stateF.spawnPoints.find((p) => p.id === fiery.spawnId)!;
  const bF1 = getGhostVisualBounds(fiery, spF, stateF.swampMesh);

  const tap1 = handlePointerTap(stateF, bF1.cx, bF1.hitCy, rngF);
  assert.equal(tap1.hit, true);
  assert.equal(tap1.fieryDodge, true);
  assert.equal(fiery.hp, 1);
  assert.equal(tap1.xpAwarded, 0);

  // Step through dash so Fiery slides sideways smoothly while approaching
  for (let i = 0; i < 8; i++) stepGame(stateF, 0.05, rngF);
  assert.ok(Math.abs(fiery.dodgeOffsetX ?? 0) >= 30, `Approaching Fiery must dodge laterally (offset=${fiery.dodgeOffsetX})`);
  assert.equal(fiery.fieryDodgeTimer, 0);

  // Tap 2 at updated live hitbox catches cleanly
  const bF2 = getGhostVisualBounds(fiery, spF, stateF.swampMesh);
  const tap2 = handlePointerTap(stateF, bF2.cx, bF2.hitCy, rngF);
  assert.equal(tap2.hit, true);
  assert.equal(fiery.caught, true);
  assert.ok((tap2.xpAwarded ?? 0) > 0);

  // B) Approaching Scary Hayalet
  const rngS = makeSeededRng(4242);
  const stateS = createInitialState(430, 900);
  startGame(stateS, rngS, 12, 'normal');
  stateS.levelIntroInfo = null;
  stateS.levelIntroTimer = 0;
  stateS.ghosts = [];
  stateS.spawnPoints = [];
  stateS.poolSurfaces = [];
  stateS.spawnCooldown = 99;

  const scary = spawnRandomGhost(stateS, rngS, false, 'scary', 'approach')!;
  for (let i = 0; i < 16; i++) stepGame(stateS, 0.05, rngS);
  const spS = stateS.spawnPoints.find((p) => p.id === scary.spawnId)!;
  const bS1 = getGhostVisualBounds(scary, spS, stateS.swampMesh);

  const sTap1 = handlePointerTap(stateS, bS1.cx, bS1.hitCy, rngS);
  assert.equal(sTap1.hit, true);
  assert.equal(sTap1.scaryAttack, true);
  assert.equal(scary.hp, 1);
  assert.equal(stateS.missedCount, 0);

  for (let i = 0; i < 6; i++) stepGame(stateS, 0.05, rngS);
  const bS2 = getGhostVisualBounds(scary, spS, stateS.swampMesh);
  const sTap2 = handlePointerTap(stateS, bS2.cx, bS2.hitCy, rngS);
  assert.equal(sTap2.hit, true);
  assert.equal(scary.caught, true);
});
