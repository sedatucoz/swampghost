import assert from 'node:assert/strict';
import test from 'node:test';
import { getCharacterDefinition } from './characters';
import {
  createInitialState,
  getGhostVisualBounds,
  handlePointerTap,
  spawnBossForLevel,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import {
  computeMeshHorizonMaxCurvature,
  createGlobalSwampDeformation,
  sampleSwampMeshHorizonY,
  stepGlobalSwampDeformation,
  triggerGlobalSwampDescent,
} from './globalSwampDeformation';
import { PALETTE } from './palette';
import {
  computeGlobalDescentDepthPx,
  createPersistentSwampSurfaceState,
  stepPersistentSwampSurfaceState,
  triggerPersistentGlobalDescent,
  type PersistentGhostInput,
} from './persistentSurfaceState';
import {
  computeDepthScale,
  DEPTH_SCALE_BACK,
  DEPTH_SCALE_FRONT,
  getSwampHorizonRatio,
  getSwampSpawnBounds,
  pickRandomSwampPoint,
} from './spawnLayout';
import { buildSwampAttractors, resolveLiveGhostBaseY } from './swampFlow';
import { evaluateMorphContour } from './swampMorph';
import type { GhostKind } from './types';

test('PersistentSwampSurfaceState: single global descent, deduplication, additive wide swells, isolated release & full recovery', () => {
  const width = 1440;
  const swampH = 396;
  const maxTopRise = 50;
  const expectedDrop = computeGlobalDescentDepthPx(swampH);
  const ps = createPersistentSwampSurfaceState(41);

  // 1. Trigger global descent ONCE -> all 41 columns lower together
  triggerPersistentGlobalDescent(ps);
  for (let i = 0; i < 25; i++) {
    stepPersistentSwampSurfaceState(ps, width, swampH, 0.025, [], maxTopRise);
  }
  assert.equal(ps.phase, 'active');
  assert.equal(ps.globalDescentProgress, 1);
  for (let c = 0; c < 41; c++) {
    assert.ok(
      Math.abs(ps.persistentBaseY[c] - expectedDrop) < 0.5,
      `col ${c} must descend uniformly to ${expectedDrop.toFixed(1)}`
    );
    assert.equal(ps.persistentMoundLiftY[c], 0);
  }

  // 2. Add Ghost 1 (Left 18%) — repeated frames must NOT duplicate or stack its lift!
  const g1: PersistentGhostInput = {
    id: 101,
    x: width * 0.18,
    targetLiftPx: 62,
    ghostWidth: 96,
    scale: 0.9,
    targetStrength: 1,
    expand: 1,
    releasing: false,
  };
  for (let i = 0; i < 35; i++) {
    stepPersistentSwampSurfaceState(ps, width, swampH, 0.025, [g1], maxTopRise);
  }
  assert.equal(ps.deformations.size, 1, 'Ghost 1 must be registered exactly ONCE');
  const leftLiftAfterG1 = ps.persistentMoundLiftY[7]; // ~17.5%
  const midLiftAfterG1 = ps.persistentMoundLiftY[20]; // 50%
  const rightLiftAfterG1 = ps.persistentMoundLiftY[33]; // ~82.5%
  assert.ok(leftLiftAfterG1 > 54 && leftLiftAfterG1 <= 65, `Left swell lift=${leftLiftAfterG1.toFixed(1)}`);
  assert.ok(midLiftAfterG1 < 12, `Center must remain predominantly lowered after G1 (lift=${midLiftAfterG1.toFixed(2)})`);
  assert.ok(rightLiftAfterG1 < 2, `Right must remain lowered after G1 (lift=${rightLiftAfterG1.toFixed(2)})`);

  // Calling triggerPersistentGlobalDescent again MUST be a no-op (never resets!)
  triggerPersistentGlobalDescent(ps);
  assert.equal(ps.phase, 'active');
  assert.equal(ps.globalDescentProgress, 1);

  // 3. Add Ghost 2 (Right 82%) while preserving Ghost 1 and lowered center!
  const g2: PersistentGhostInput = {
    id: 102,
    x: width * 0.82,
    targetLiftPx: 62,
    ghostWidth: 96,
    scale: 0.9,
    targetStrength: 1,
    expand: 1,
    releasing: false,
  };
  for (let i = 0; i < 35; i++) {
    stepPersistentSwampSurfaceState(ps, width, swampH, 0.025, [g1, g2], maxTopRise);
  }
  assert.equal(ps.deformations.size, 2);
  assert.ok(
    Math.abs(ps.persistentMoundLiftY[7] - leftLiftAfterG1) < 2.5,
    'Ghost 1 swell must remain preserved when Ghost 2 spawns'
  );
  assert.ok(ps.persistentMoundLiftY[33] > 54, 'Ghost 2 right swell must rise');
  assert.ok(ps.persistentMoundLiftY[20] < 18, 'Center valley between far G1 and G2 must stay clearly lowered');

  // 4. Add Ghost 3 (Center 50%) while preserving Ghost 1 & Ghost 2!
  const g3: PersistentGhostInput = {
    id: 103,
    x: width * 0.50,
    targetLiftPx: 60,
    ghostWidth: 90,
    scale: 0.88,
    targetStrength: 1,
    expand: 1,
    releasing: false,
  };
  for (let i = 0; i < 35; i++) {
    stepPersistentSwampSurfaceState(ps, width, swampH, 0.025, [g1, g2, g3], maxTopRise);
  }
  assert.equal(ps.deformations.size, 3);
  assert.ok(ps.persistentMoundLiftY[7] > 54, 'Left swell preserved with 3 ghosts');
  assert.ok(ps.persistentMoundLiftY[20] > 54, 'Center swell rises with 3 ghosts');
  assert.ok(ps.persistentMoundLiftY[33] > 54, 'Right swell preserved with 3 ghosts');

  const leftBeforeCatchG2 = ps.persistentMoundLiftY[7];

  // 5. Catch Ghost 2 (remove G2 from inputs) -> ONLY right swell lowers; G1 & G3 stay preserved!
  for (let i = 0; i < 45; i++) {
    stepPersistentSwampSurfaceState(ps, width, swampH, 0.025, [g1, g3], maxTopRise);
  }
  assert.equal(ps.deformations.size, 2, 'Caught Ghost 2 deformation must complete and clean up');
  assert.equal(ps.phase, 'active', 'Global surface must stay lowered while G1 & G3 remain active');
  assert.ok(ps.persistentMoundLiftY[33] < 10, `Right swell must lower back toward lowered baseline (got ${ps.persistentMoundLiftY[33].toFixed(2)})`);
  assert.ok(
    Math.abs(ps.persistentMoundLiftY[7] - leftBeforeCatchG2) < 3.5,
    'Left swell must remain preserved when G2 is caught'
  );
  assert.ok(ps.persistentMoundLiftY[20] > 54, 'Center swell must remain preserved when G2 is caught');

  // 6. Catch remaining ghosts (G1 & G3) -> all swells collapse, then surface smoothly recovers to calm idle!
  for (let i = 0; i < 120; i++) {
    stepPersistentSwampSurfaceState(ps, width, swampH, 0.025, [], maxTopRise);
  }
  assert.equal(ps.deformations.size, 0);
  assert.equal(ps.phase, 'idle');
  assert.equal(ps.globalDescentProgress, 0);
  assert.ok(ps.currentGlobalDropPx < 0.5);
});

test('Full 6-Scenario Persistent Surface Integration with Immersion & Real Tap Catches on Desktop & Mobile', () => {
  const viewports = [
    { label: 'desktop', w: 1440, h: 900 },
    { label: 'mobile', w: 390, h: 844 },
  ];

  for (const vp of viewports) {
    const state = createInitialState(vp.w, vp.h);
    startGame(state, () => 0.5, 1);
    const horizonY = vp.h * getSwampHorizonRatio(vp.w, vp.h);
    const bounds = getSwampSpawnBounds(vp.w, vp.h, false);
    const expectedDrop = computeGlobalDescentDepthPx(vp.h - horizonY);

    state.ghosts = [];
    state.spawnPoints = [];
    state.poolSurfaces = [];
    state.spawnCooldown = 999;

    // STEP 1: Global Descent — entire top line (c=0..40, including corners) descends together!
    triggerGlobalSwampDescent(state.swampMesh);
    for (let s = 0; s < 24; s++) {
      stepGame(state, 0.025, () => 0.5);
    }
    assert.equal(state.swampMesh.persistentSurface.phase, 'active');
    assert.ok(
      state.swampMesh.dispY[0] > expectedDrop * 0.85 &&
        state.swampMesh.dispY[20] > expectedDrop * 0.85 &&
        state.swampMesh.dispY[40] > expectedDrop * 0.85,
      `${vp.label} Step 1: full top edge incl corners must descend`
    );

    let seed = 42;
    const nextRng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };

    const placeGhost = (nx: number, kind: GhostKind, depthT = 0.08) => {
      const g = spawnRandomGhost(state, nextRng, false, kind, 'emerge')!;
      assert.ok(g);
      g.lifecycle = 'hovering';
      g.phaseDuration = 20;
      g.phaseTime = 0;
      g.emergeProgress = 1;
      const sp = state.spawnPoints.find((p) => p.id === g.spawnId)!;
      sp.x = vp.w * nx;
      sp.y = bounds.minY + depthT * (bounds.maxY - bounds.minY);
      sp.nx = nx;
      sp.ny = sp.y / vp.h;
      sp.row = depthT < 0.33 ? 0 : depthT < 0.67 ? 1 : 2;
      sp.scale = bounds.responsiveBase * computeDepthScale(depthT);
      return { g, sp };
    };

    // STEP 2: First ghost spawns LEFT (18%, back depth) -> swells organically & embeds lower body inside swamp!
    const g1 = placeGhost(0.18, 'normal', 0.0);
    for (let s = 0; s < 40; s++) {
      stepGame(state, 0.025, () => 0.5);
    }
    const yLeft1 = sampleSwampMeshHorizonY(state.swampMesh, vp.w * 0.18);
    const yRight1 = sampleSwampMeshHorizonY(state.swampMesh, vp.w * 0.82);
    const loweredY = horizonY + expectedDrop;

    assert.ok(
      loweredY - yLeft1 > 14 && loweredY - yLeft1 < 46,
      `${vp.label} Step 2: Left ghost must create a shallow organic upward swell (lowered=${loweredY.toFixed(1)}, left=${yLeft1.toFixed(1)})`
    );
    assert.ok(
      Math.abs(yRight1 - loweredY) < 12,
      `${vp.label} Step 2: Right side must stay lowered (right=${yRight1.toFixed(1)}, lowered=${loweredY.toFixed(1)})`
    );
    // Ghost 1 lower body MUST be physically embedded INSIDE the swamp (baseY > liveTopY + 16px) & C1 meniscus active!
    const ev1 = evaluateMorphContour(g1.g, g1.sp, undefined, 1.0, state.swampMesh);
    assert.ok(
      ev1.baseY > yLeft1 + 16,
      `${vp.label} Step 2: Ghost 1 lower body must embed inside swamp (baseY=${ev1.baseY.toFixed(1)}, topY=${yLeft1.toFixed(1)})`
    );
    assert.ok(ev1.meniscus !== null, `${vp.label} Step 2: Back-depth ghost must fuse seamlessly via C1 meniscus`);

    // STEP 3: Second ghost spawns RIGHT (82%, mid/front depth) -> Left stays preserved, Right rises!
    const g2 = placeGhost(0.82, 'normal', 0.55);
    for (let s = 0; s < 40; s++) {
      stepGame(state, 0.025, () => 0.5);
    }
    const yLeft2 = sampleSwampMeshHorizonY(state.swampMesh, vp.w * 0.18);
    const yMid2 = sampleSwampMeshHorizonY(state.swampMesh, vp.w * 0.50);
    const yRight2 = sampleSwampMeshHorizonY(state.swampMesh, vp.w * 0.82);

    assert.ok(Math.abs(yLeft2 - yLeft1) < 8, `${vp.label} Step 3: Left swell preserved`);
    assert.ok(loweredY - yRight2 > 14, `${vp.label} Step 3: Right swell rises`);
    assert.ok(
      yMid2 > Math.max(yLeft2, yRight2) + 5,
      `${vp.label} Step 3: Center valley between distant G1 & G2 stays clearly lower`
    );

    // STEP 4: Third ghost spawns CENTER (50%) -> all three coexist smoothly!
    const g3 = placeGhost(0.50, 'small', 0.12);
    for (let s = 0; s < 40; s++) {
      stepGame(state, 0.025, () => 0.5);
    }
    const yLeft3 = sampleSwampMeshHorizonY(state.swampMesh, vp.w * 0.18);
    const yMid3 = sampleSwampMeshHorizonY(state.swampMesh, vp.w * 0.50);
    const yRight3 = sampleSwampMeshHorizonY(state.swampMesh, vp.w * 0.82);

    assert.ok(loweredY - yLeft3 > 14, `${vp.label} Step 4: Left swell preserved`);
    assert.ok(loweredY - yMid3 > 11, `${vp.label} Step 4: Center swell rises`);
    assert.ok(loweredY - yRight3 > 14, `${vp.label} Step 4: Right swell preserved`);
    assert.ok(computeMeshHorizonMaxCurvature(state.swampMesh) < 14, `${vp.label} Step 4: gentle rounded curve`);

    // STEP 5: Catch Ghost 2 (Right) via REAL handlePointerTap -> ONLY Right lowers; Left & Center stay preserved!
    const b2 = getGhostVisualBounds(g2.g, g2.sp, state.swampMesh);
    const tap2 = handlePointerTap(state, b2.cx, b2.hitCy);
    assert.equal(tap2.hit, true, `${vp.label} Step 5: Real tap on Ghost 2 must hit`);
    assert.equal(g2.g.caught, true);

    for (let s = 0; s < 55; s++) {
      stepGame(state, 0.025, () => 0.5);
    }
    const yLeft4 = sampleSwampMeshHorizonY(state.swampMesh, vp.w * 0.18);
    const yMid4 = sampleSwampMeshHorizonY(state.swampMesh, vp.w * 0.50);
    const yRight4 = sampleSwampMeshHorizonY(state.swampMesh, vp.w * 0.82);

    assert.ok(
      Math.abs(yRight4 - loweredY) < 16,
      `${vp.label} Step 5: Caught Ghost 2 right swell lowers back toward lowered baseline`
    );
    assert.ok(Math.abs(yLeft4 - yLeft3) < 10, `${vp.label} Step 5: Ghost 1 left swell preserved`);
    assert.ok(loweredY - yMid4 > 10, `${vp.label} Step 5: Ghost 3 center swell preserved`);

    // STEP 6: Catch remaining Ghosts 1 & 3 -> Surface controlledly returns to initial calm horizonY!
    const b1 = getGhostVisualBounds(g1.g, g1.sp, state.swampMesh);
    const b3 = getGhostVisualBounds(g3.g, g3.sp, state.swampMesh);
    assert.equal(handlePointerTap(state, b1.cx, b1.hitCy).hit, true);
    assert.equal(handlePointerTap(state, b3.cx, b3.hitCy).hit, true);

    for (let s = 0; s < 130; s++) {
      stepGame(state, 0.025, () => 0.5);
    }
    assert.equal(state.ghosts.length, 0);
    assert.equal(state.swampMesh.persistentSurface.phase, 'idle');
    assert.ok(Math.abs(sampleSwampMeshHorizonY(state.swampMesh, vp.w * 0.50) - horizonY) < 6);
  }
});

test('Mandatory 6 Scenarios: Immersion, Back/Front Depth Perspective, Fat/Tall Wide Swells, Nearby Merge & Full Spawn Range', () => {
  const width = 1440;
  const height = 900;
  const horizonY = height * getSwampHorizonRatio(width, height);
  const bounds = getSwampSpawnBounds(width, height, false);

  // Depth scale calibration check (0.60 back -> 0.875 mid -> 1.15 front)
  assert.ok(Math.abs(computeDepthScale(0) - DEPTH_SCALE_BACK) < 0.001);
  assert.ok(Math.abs(computeDepthScale(0.5) - 0.875) < 0.001);
  assert.ok(Math.abs(computeDepthScale(1) - DEPTH_SCALE_FRONT) < 0.001);

  const state = createInitialState(width, height);
  startGame(state, () => 0.5, 5);
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  state.spawnCooldown = 999;

  const placeAt = (nx: number, kind: GhostKind, depthT: number) => {
    const g = spawnRandomGhost(state, () => 0.5, false, kind, 'emerge')!;
    g.lifecycle = 'hovering';
    g.emergeProgress = 1;
    g.phaseDuration = 30;
    const sp = state.spawnPoints.find((s) => s.id === g.spawnId)!;
    sp.x = width * nx;
    sp.y = bounds.minY + depthT * (bounds.maxY - bounds.minY);
    sp.nx = nx;
    sp.ny = sp.y / height;
    sp.row = depthT < 0.33 ? 0 : depthT < 0.67 ? 1 : 2;
    sp.scale = bounds.responsiveBase * computeDepthScale(depthT);
    return { g, sp };
  };

  // TEST 1, 2 & 3: Simultaneous Back Small Ghost + Front Large Normal Ghost
  const backSmall = placeAt(0.28, 'small', 0.0);
  const frontNormal = placeAt(0.68, 'normal', 1.0);
  for (let i = 0; i < 45; i++) stepGame(state, 0.025, () => 0.5);

  const evBack = evaluateMorphContour(backSmall.g, backSmall.sp, undefined, 1.0, state.swampMesh);
  const evFront = evaluateMorphContour(frontNormal.g, frontNormal.sp, undefined, 1.0, state.swampMesh);

  assert.ok(
    evFront.fullH / evBack.fullH > 2.0,
    `Front normal ghost must be dramatically larger than back small ghost (ratio=${(evFront.fullH / evBack.fullH).toFixed(2)})`
  );
  assert.ok(
    evFront.baseY > evBack.baseY + 130,
    `Front ghost must sit much deeper in foreground basin than back ghost (front=${evFront.baseY.toFixed(1)}, back=${evBack.baseY.toFixed(1)})`
  );
  assert.ok(evBack.meniscus !== null, 'Back ghost must fuse smoothly into the top swamp surface');
  assert.ok(
    evBack.baseY > sampleSwampMeshHorizonY(state.swampMesh, backSmall.sp.x) + 16,
    'Back ghost lower body must embed inside the swamp'
  );

  // TEST 4 & 5: Proportional Swell Width — Fat Ghost swell MUST be wider than Small Ghost swell and wider than Fat body!
  const measureHalfMaxWidthPx = (kind: GhostKind): { swellWidthPx: number; ghostWidthPx: number; peakLiftPx: number } => {
    const s = createInitialState(width, height);
    startGame(s, () => 0.5, 5);
    s.ghosts = [];
    s.spawnPoints = [];
    s.poolSurfaces = [];
    s.spawnCooldown = 999;
    const g = spawnRandomGhost(s, () => 0.5, false, kind, 'emerge')!;
    g.lifecycle = 'hovering';
    g.emergeProgress = 1;
    g.phaseDuration = 30;
    const sp = s.spawnPoints.find((p) => p.id === g.spawnId)!;
    sp.x = width * 0.5;
    sp.y = bounds.minY + 0.25 * (bounds.maxY - bounds.minY);
    sp.scale = bounds.responsiveBase * computeDepthScale(0.25);
    for (let i = 0; i < 45; i++) stepGame(s, 0.025, () => 0.5);
    const liftArr = s.swampMesh.persistentSurface.persistentMoundLiftY;
    const peakLiftPx = liftArr[20];
    let leftCol = 20;
    while (leftCol > 0 && liftArr[leftCol] >= peakLiftPx * 0.5) leftCol--;
    let rightCol = 20;
    while (rightCol < 40 && liftArr[rightCol] >= peakLiftPx * 0.5) rightCol++;
    const cellW = width / 40;
    const def = getCharacterDefinition(kind);
    return {
      swellWidthPx: (rightCol - leftCol) * cellW,
      ghostWidthPx: 104 * sp.scale * def.widthScale,
      peakLiftPx,
    };
  };

  const smallStats = measureHalfMaxWidthPx('small');
  const fatStats = measureHalfMaxWidthPx('fat');
  const tallStats = measureHalfMaxWidthPx('tall');

  assert.ok(
    fatStats.swellWidthPx > fatStats.ghostWidthPx * 1.4,
    `Fat swell (${fatStats.swellWidthPx.toFixed(0)}px) must be clearly wider than Fat body (${fatStats.ghostWidthPx.toFixed(0)}px)`
  );
  assert.ok(
    fatStats.swellWidthPx > smallStats.swellWidthPx,
    `Fat swell (${fatStats.swellWidthPx.toFixed(0)}px) must be wider than Small swell (${smallStats.swellWidthPx.toFixed(0)}px)`
  );
  assert.ok(
    tallStats.peakLiftPx > smallStats.peakLiftPx,
    `Tall ghost swell (${tallStats.peakLiftPx.toFixed(1)}px) must be gracefully higher than Small swell (${smallStats.peakLiftPx.toFixed(1)}px)`
  );

  // TEST 6: Two Nearby Ghosts Merge Seamlessly Into One Continuous Swell Without Gap/Crease
  const nearState = createInitialState(width, height);
  startGame(nearState, () => 0.5, 5);
  nearState.ghosts = [];
  nearState.spawnPoints = [];
  nearState.poolSurfaces = [];
  nearState.spawnCooldown = 999;

  for (const nx of [0.43, 0.57]) {
    const g = spawnRandomGhost(nearState, () => 0.5, false, 'normal', 'emerge')!;
    g.lifecycle = 'hovering';
    g.emergeProgress = 1;
    g.phaseDuration = 30;
    const sp = nearState.spawnPoints.find((p) => p.id === g.spawnId)!;
    sp.x = width * nx;
    sp.y = bounds.minY + 0.1 * (bounds.maxY - bounds.minY);
    sp.scale = bounds.responsiveBase * computeDepthScale(0.1);
  }
  for (let i = 0; i < 45; i++) stepGame(nearState, 0.025, () => 0.5);
  const liftNear = nearState.swampMesh.persistentSurface.persistentMoundLiftY;
  const peakA = liftNear[17]; // ~42.5%
  const midBridge = liftNear[20]; // 50%
  const peakB = liftNear[23]; // ~57.5%
  assert.ok(
    midBridge > Math.min(peakA, peakB) * 0.85,
    `Two nearby ghosts must merge smoothly into one continuous swell (peakA=${peakA.toFixed(1)}, mid=${midBridge.toFixed(1)}, peakB=${peakB.toFixed(1)})`
  );
  assert.ok(
    computeMeshHorizonMaxCurvature(nearState.swampMesh) < 18,
    'Merged nearby swell must stay silky-smooth with zero sharp crease'
  );

  // Full horizontal spawn range check (left, center, right) + vertical depth spread
  let rngState = 1337;
  const rng = () => {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 0x100000000;
  };
  let hasLeft = false;
  let hasCenter = false;
  let hasRight = false;
  let hasBack = false;
  let hasFront = false;
  for (let i = 0; i < 60; i++) {
    const pt = pickRandomSwampPoint(width, height, i + 1, [], rng);
    assert.ok(pt);
    if (pt.nx < 0.25) hasLeft = true;
    if (pt.nx >= 0.4 && pt.nx <= 0.6) hasCenter = true;
    if (pt.nx > 0.75) hasRight = true;
    if (pt.row === 0) hasBack = true;
    if (pt.row === 2) hasFront = true;
  }
  assert.ok(hasLeft && hasCenter && hasRight, 'Spawns must span left, center, and right across full width');
  assert.ok(hasBack && hasFront, 'Spawns must span both back and front swamp depths');
  assert.ok(horizonY > 0);
});

test('Reference-Sampled Living-Swamp Palette (#677F64, #677F64, #5A4E4E), Multi-Tap (Normal=1, Small=1, Tall=2, Fat=3), and Boss at Level 10', () => {
  assert.equal(PALETTE.swamp.toUpperCase(), '#677F64');
  assert.equal(PALETTE.ghostBody.toUpperCase(), '#677F64');
  assert.equal(PALETTE.background.toUpperCase(), '#5A4E4E');

  const state = createInitialState(1280, 720);
  startGame(state, () => 0.5, 1);

  const checkTaps = (kind: GhostKind, expectedTaps: number) => {
    state.ghosts = [];
    state.spawnPoints = [];
    state.poolSurfaces = [];
    state.spawnCooldown = 999;
    const g = spawnRandomGhost(state, () => 0.5, false, kind, 'emerge')!;
    g.lifecycle = 'hovering';
    g.emergeProgress = 1;
    const sp = state.spawnPoints.find((s) => s.id === g.spawnId)!;
    for (let s = 0; s < 20; s++) {
      stepGame(state, 0.025, () => 0.5);
    }
    const beforeScore = state.score;
    for (let t = 1; t <= expectedTaps; t++) {
      const b = getGhostVisualBounds(g, sp, state.swampMesh);
      const res = handlePointerTap(state, b.cx, b.hitCy);
      assert.equal(res.hit, true, `${kind} tap ${t}/${expectedTaps} must hit`);
      assert.equal(g.caught, t === expectedTaps);
    }
    assert.ok(state.score > beforeScore);
  };

  checkTaps('normal', 1);
  checkTaps('small', 1);
  checkTaps('tall', 2);
  checkTaps('fat', 3);

  startGame(state, () => 0.5, 10);
  const boss = spawnBossForLevel(state, () => 0.5);
  assert.ok(boss && boss.isBoss && boss.kind === 'rare');
  const mesh = createGlobalSwampDeformation(1280, 720, 403);
  const spMap = new Map(state.spawnPoints.map((s) => [s.id, s]));
  const attrs = buildSwampAttractors(state.ghosts, spMap, new Map(), 720, 403, 1280);
  stepGlobalSwampDeformation(mesh, 1280, 720, 403, 0.025, 0.025, attrs);
  assert.ok(resolveLiveGhostBaseY(state.spawnPoints[0], boss.movementMode, mesh, true) > 0);
});
