import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState,
  getGhostVisualBounds,
  handlePointerTap,
  spawnBossForLevel,
  spawnDropItem,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import {
  computeMeshHorizonMaxCurvature,
  sampleSwampMeshHorizonY,
} from './globalSwampDeformation';
import { PALETTE } from './palette';
import { computeGlobalDescentDepthPx } from './persistentSurfaceState';
import { getSwampHorizonRatio, getSwampSpawnBounds } from './spawnLayout';
import { buildSwampAttractors, resolveLiveGhostBaseY } from './swampFlow';
import { computeGhostImmersionLayout, evaluateMorphContour } from './swampMorph';
import { RewardedAdController } from '../services/rewardedAds';
import type { GhostKind } from './types';

test('1. CRITICAL: All ghost modes (emerge, approach, boss) strictly embed INSIDE live deformed swamp surface', () => {
  const viewports = [
    { label: 'desktop', w: 1440, h: 900 },
    { label: 'mobile', w: 390, h: 844 },
  ];

  for (const vp of viewports) {
    const state = createInitialState(vp.w, vp.h);
    startGame(state, () => 0.5, 5);
    state.ghosts = [];
    state.spawnPoints = [];
    state.poolSurfaces = [];
    state.spawnCooldown = 999;

    const gEmerge = spawnRandomGhost(state, () => 0.2, false, 'normal', 'emerge')!;
    const gApproach = spawnRandomGhost(state, () => 0.5, false, 'approacher', 'approach')!;
    gEmerge.lifecycle = 'rising';
    gEmerge.emergeProgress = 0.25;
    gApproach.lifecycle = 'rising';
    gApproach.emergeProgress = 0.25;

    // Step enough frames so global descent lowers the live swamp surface
    for (let i = 0; i < 30; i++) {
      stepGame(state, 0.025, () => 0.5);
    }

    for (const g of [gEmerge, gApproach]) {
      const sp = state.spawnPoints.find((s) => s.id === g.spawnId)!;
      const liveTopY = sampleSwampMeshHorizonY(state.swampMesh, sp.x + (g.dodgeOffsetX ?? 0));
      const bounds = getGhostVisualBounds(g, sp, state.swampMesh);
      const evalData = evaluateMorphContour(g, sp, undefined, 0.75, state.swampMesh);
      const layout = computeGhostImmersionLayout(
        g.kind,
        evalData.baseX,
        evalData.baseY,
        evalData.fullH,
        sp.scale,
        g.emergeProgress,
        true,
        state.swampMesh
      );

      assert.ok(
        bounds.waterlineY > liveTopY + 14,
        `${vp.label} ${g.movementMode} ghost baseY (${bounds.waterlineY.toFixed(1)}) must sit inside live swamp below liveTopY (${liveTopY.toFixed(1)})`
      );
      assert.ok(
        layout.immersionY >= liveTopY + 2,
        `${vp.label} ${g.movementMode} immersionY (${layout.immersionY.toFixed(1)}) must never float above liveTopY (${liveTopY.toFixed(1)})`
      );
    }

    // Level 10 Boss must also strictly embed inside live deformed swamp
    startGame(state, () => 0.5, 10);
    const boss = spawnBossForLevel(state, () => 0.5)!;
    for (let i = 0; i < 30; i++) {
      stepGame(state, 0.025, () => 0.5);
    }
    const bossSpawn = state.spawnPoints.find((s) => s.id === boss.spawnId)!;
    const bossTopY = sampleSwampMeshHorizonY(state.swampMesh, bossSpawn.x);
    const bossBounds = getGhostVisualBounds(boss, bossSpawn, state.swampMesh);
    assert.ok(
      bossBounds.waterlineY > bossTopY + 14,
      `${vp.label} boss baseY (${bossBounds.waterlineY.toFixed(1)}) must sit strictly inside live swamp below liveTopY (${bossTopY.toFixed(1)})`
    );
  }
});

test('2. No excessive swamp mountains: global descent <= 44px and proportional shallow swells (small < normal < fat/boss)', () => {
  assert.ok(computeGlobalDescentDepthPx(450) <= 44);
  assert.ok(computeGlobalDescentDepthPx(320) >= 24 && computeGlobalDescentDepthPx(320) <= 44);

  const width = 1440;
  const height = 900;
  const horizonY = height * getSwampHorizonRatio(width, height);
  const state = createInitialState(width, height);
  startGame(state, () => 0.5, 5);
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  state.spawnCooldown = 999;

  const kinds: GhostKind[] = ['small', 'normal', 'fat'];
  const lifts: Record<string, number> = {};
  for (const kind of kinds) {
    state.ghosts = [];
    state.spawnPoints = [];
    state.poolSurfaces = [];
    const g = spawnRandomGhost(state, () => 0.5, false, kind, 'emerge')!;
    g.lifecycle = 'hovering';
    g.emergeProgress = 1;
    const sp = state.spawnPoints.find((s) => s.id === g.spawnId)!;
    sp.x = width * 0.5;
    sp.y = getSwampSpawnBounds(width, height, false).minY;
    sp.scale = 0.85;
    const attrs = buildSwampAttractors(
      state.ghosts,
      new Map([[sp.id, sp]]),
      new Map(),
      height,
      horizonY,
      width
    );
    lifts[kind] = attrs[0].moundLiftPx ?? 0;
  }

  assert.ok(lifts.small < lifts.normal, `Small swell (${lifts.small.toFixed(1)}) < Normal (${lifts.normal.toFixed(1)})`);
  assert.ok(lifts.normal < lifts.fat, `Normal swell (${lifts.normal.toFixed(1)}) < Fat (${lifts.fat.toFixed(1)})`);
  assert.ok(lifts.fat <= 34, `Fat swell (${lifts.fat.toFixed(1)}) must stay shallow (<= 34px, no mountains!)`);

  // Multi-ghost smoothness check
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  spawnRandomGhost(state, () => 0.2, false, 'normal', 'emerge');
  spawnRandomGhost(state, () => 0.5, false, 'fat', 'emerge');
  spawnRandomGhost(state, () => 0.8, false, 'tall', 'emerge');
  for (let i = 0; i < 45; i++) {
    stepGame(state, 0.025, () => 0.5);
  }
  assert.ok(
    computeMeshHorizonMaxCurvature(state.swampMesh) < 12,
    'Multi-ghost swamp surface must remain smooth without sharp mountain peaks'
  );
});

test('3. Emergence visibility: at emerge = 0 literally zero pixels peek above live waterline across all 6 core species', () => {
  const state = createInitialState(1280, 720);
  startGame(state, () => 0.5, 5);
  const coreKinds: GhostKind[] = ['normal', 'small', 'tall', 'fat', 'approacher', 'rare'];

  for (const kind of coreKinds) {
    state.ghosts = [];
    state.spawnPoints = [];
    state.poolSurfaces = [];
    const g = spawnRandomGhost(state, () => 0.5, false, kind, kind === 'approacher' ? 'approach' : 'emerge')!;
    g.lifecycle = 'rising';
    g.emergeProgress = 0;
    const sp = state.spawnPoints.find((s) => s.id === g.spawnId)!;
    const fullHover: typeof g = { ...g, lifecycle: 'hovering', emergeProgress: 1 };
    const evalData = evaluateMorphContour(fullHover, sp, undefined, 0, state.swampMesh);
    const layout = computeGhostImmersionLayout(
      kind,
      evalData.baseX,
      evalData.baseY,
      evalData.fullH,
      sp.scale,
      0,
      true,
      state.swampMesh
    );

    let minContourY = Infinity;
    for (const pt of evalData.contour) {
      if (pt.y < minContourY) minContourY = pt.y;
    }
    const shiftedApexY = minContourY + layout.submergeShiftY;
    assert.ok(
      shiftedApexY >= layout.immersionY - 1,
      `${kind} at emerge=0 must stay completely below waterline (shiftedApexY=${shiftedApexY.toFixed(1)}, immersionY=${layout.immersionY.toFixed(1)})`
    );
  }
});

test('4. Unified palette consistency across PALETTE tokens (reference-sampled #677F64 green-grey swamp family)', () => {
  assert.equal(PALETTE.background.toUpperCase(), '#5A4E4E');
  assert.equal(PALETTE.swamp.toUpperCase(), '#677F64');
  assert.equal(PALETTE.swampSurface.toUpperCase(), '#677F64');
  assert.equal(PALETTE.ghostBody.toUpperCase(), '#677F64');
  assert.equal(PALETTE.ghostBodyHighlight.toUpperCase(), '#728B6F');
  assert.equal(PALETTE.ghostBodyShadow.toUpperCase(), '#4F624E');
  assert.equal(PALETTE.dark.toUpperCase(), '#31364C');
  assert.equal(PALETTE.ghostEdge.toUpperCase(), '#31364C');
  assert.equal(PALETTE.light.toUpperCase(), '#CED0DC');
  assert.equal(PALETTE.cream.toUpperCase(), '#F4DBC5');
});

test('5. Drops stay inside live deformed swamp and floating score popups stay safely below mobile/desktop HUD without overlap', () => {
  const mobile = createInitialState(390, 844);
  startGame(mobile, () => 0.5, 5);
  for (let i = 0; i < 30; i++) {
    stepGame(mobile, 0.025, () => 0.5);
  }
  const liveTopY = sampleSwampMeshHorizonY(mobile.swampMesh, 195);
  const drop = spawnDropItem(mobile, 'gold', 195, liveTopY - 80, 3, 1);
  assert.ok(
    drop.y >= liveTopY + 20,
    `Drop Y (${drop.y.toFixed(1)}) must clamp strictly inside live swamp below liveTopY (${liveTopY.toFixed(1)})`
  );

  // Trigger capture floating text and verify XP-only popup stays safely below mobile HUD while coins credit internally
  mobile.ghosts = [];
  mobile.spawnPoints = [];
  mobile.poolSurfaces = [];
  const wealthy = spawnRandomGhost(mobile, () => 0.5, false, 'wealthy', 'emerge')!;
  wealthy.lifecycle = 'hovering';
  wealthy.emergeProgress = 1;
  const sp = mobile.spawnPoints.find((s) => s.id === wealthy.spawnId)!;
  sp.y = getSwampSpawnBounds(390, 844, false).minY;
  const bounds = getGhostVisualBounds(wealthy, sp, mobile.swampMesh);
  const res = handlePointerTap(mobile, bounds.cx, bounds.hitCy);
  assert.equal(res.hit, true);
  const coinsAwarded = res.coinsAwarded ?? 0;
  assert.ok(coinsAwarded >= 5 && coinsAwarded <= 10, 'Wealthy catch still awards 5-10 coins internally');
  assert.equal(mobile.runCoins, coinsAwarded);

  const activeTexts = mobile.floatingTexts.filter((ft) => ft.active);
  assert.equal(activeTexts.length, 1, 'Capture emits strictly one XP-only floating popup');
  assert.equal(activeTexts[0].text, '+5 XP', 'Floating capture popup must show ONLY +XP');
  assert.ok(
    activeTexts[0].y >= 136,
    `Mobile floating text "${activeTexts[0].text}" Y (${activeTexts[0].y}) must stay below top HUD (>= 136px)`
  );
});

test('6. RewardedAdController requestRewardedAd honestly rejects when unconfigured (zero fake rewards)', async () => {
  const unconfigured = new RewardedAdController({
    isConfigured: () => false,
    isReady: () => false,
    preload: async () => false,
    showRewarded: async () => ({
      completed: true,
      status: 'completed',
      provider: 'none',
    }),
  });
  const outcome = await unconfigured.requestRewardedAd('swamp_ghost_gold_bonus');
  assert.equal(outcome.completed, false);
  assert.equal(outcome.status, 'unavailable');

  // Verify resolveLiveGhostBaseY respects dodgeOffsetX without throwing
  const state = createInitialState(1280, 720);
  const sp = { x: 640, y: 420, poolRadiusY: 22, scale: 0.9 };
  const baseY = resolveLiveGhostBaseY(sp, 'emerge', state.swampMesh, false, 150, 48);
  assert.ok(baseY > sampleSwampMeshHorizonY(state.swampMesh, 688));
});
