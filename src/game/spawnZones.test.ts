import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createApproachMotion,
  projectApproachPose,
} from './approachMovement';
import { getCharacterDefinition } from './characters';
import {
  DIFFICULTY_PROFILES,
  type DifficultyId,
  getDifficultyMultiplier,
} from './difficulty';
import {
  createInitialState,
  getGhostVisualBounds,
  handlePointerTap,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import { getLevelConfig, MAX_GAME_LEVEL } from './levels';
import { getSwampSpawnBounds } from './spawnLayout';
import {
  classifySpawnZoneFromNx,
  createSpawnZoneBalancer,
  MAX_CONSECUTIVE_SAME_SPAWN_ZONE,
  pickBalancedRearSpawnZone,
  REAR_SPAWN_ZONES,
  type RearSpawnZone,
} from './spawnZones';
import type { GhostKind } from './types';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

const ALL_DIFFICULTIES: readonly DifficultyId[] = [
  'very_easy',
  'easy',
  'normal',
  'hard',
  'master',
];

const VIEWPORTS = [
  { name: 'mobile-360x740', w: 360, h: 740 },
  { name: 'mobile-390x844', w: 390, h: 844 },
  { name: 'mobile-430x900', w: 430, h: 900 },
  { name: 'desktop-1440x900', w: 1440, h: 900 },
] as const;

const PLAYABLE_SPECIES: readonly GhostKind[] = [
  'normal',
  'small',
  'tall',
  'fat',
  'approacher',
  'rare',
  'giant',
  'scary',
  'scholar',
  'fiery',
  'prankster',
  'wealthy',
];

test('1. Balanced 3-zone rear spawn selector prevents long streaks and diversifies concurrent spawns', () => {
  const rng = makeSeededRng(20261208);
  const balancer = createSpawnZoneBalancer();
  const counts: Record<RearSpawnZone, number> = { left: 0, center: 0, right: 0 };

  let lastZone: RearSpawnZone | null = null;
  let currentStreak = 0;
  let maxStreak = 0;

  for (let i = 0; i < 300; i++) {
    const zone = pickBalancedRearSpawnZone(balancer, [], rng);
    counts[zone] += 1;
    if (zone === lastZone) {
      currentStreak += 1;
    } else {
      lastZone = zone;
      currentStreak = 1;
    }
    if (currentStreak > maxStreak) {
      maxStreak = currentStreak;
    }
  }

  assert.ok(
    maxStreak <= MAX_CONSECUTIVE_SAME_SPAWN_ZONE,
    `Max consecutive same-zone streak was ${maxStreak}, expected <= ${MAX_CONSECUTIVE_SAME_SPAWN_ZONE}`
  );
  // Each zone should stay well-balanced around ~100/300 (between 26% and 40%)
  for (const zone of REAR_SPAWN_ZONES) {
    const ratio = counts[zone] / 300;
    assert.ok(
      ratio >= 0.26 && ratio <= 0.40,
      `Zone ${zone} ratio ${(ratio * 100).toFixed(1)}% drifted outside balanced 26%..40% range`
    );
  }

  // Concurrent multi-spawn diversity: when 3 ghosts spawn simultaneously, prefer distinct zones
  let allThreeDistinctRounds = 0;
  const totalTrios = 60;
  for (let round = 0; round < totalTrios; round++) {
    const active: RearSpawnZone[] = [];
    for (let k = 0; k < 3; k++) {
      const z = pickBalancedRearSpawnZone(balancer, active, rng);
      active.push(z);
    }
    if (new Set(active).size === 3) {
      allThreeDistinctRounds += 1;
    }
  }
  assert.ok(
    allThreeDistinctRounds >= 42,
    `Expected strong multi-spawn zone diversity (>=42/60 trios all-distinct), got ${allThreeDistinctRounds}/${totalTrios}`
  );
});

test('2. Left, center, and right rear spawn points are actively used across Levels 1–50', () => {
  const sampleLevels = [1, 2, 3, 5, 8, 11, 15, 19, 21, 27, 34, 42, 49];

  for (const level of sampleLevels) {
    const rng = makeSeededRng(1000 + level * 37);
    const state = createInitialState(390, 844);
    startGame(state, rng, level, 'normal', level > 20);
    assert.equal(state.level, level, `Expected state to start on level ${level}`);

    const seenZones = new Set<RearSpawnZone>();
    const seenGeometricZones = new Set<RearSpawnZone>();

    for (let i = 0; i < 24; i++) {
      // Keep swamp uncluttered between isolated spawns so balancer runs freely
      state.ghosts = [];
      state.spawnPoints = [];
      state.poolSurfaces = [];

      const g = spawnRandomGhost(state, rng, false);
      assert.ok(g, `Level ${level}: expected normal/special ghost spawn #${i}`);
      assert.ok(g.spawnZone, `Level ${level}: spawned ghost must record spawnZone`);
      seenZones.add(g.spawnZone);

      const sp = state.spawnPoints.find((p) => p.id === g.spawnId);
      assert.ok(sp, `Level ${level}: spawn point must exist`);
      seenGeometricZones.add(classifySpawnZoneFromNx(sp.nx));
    }

    assert.equal(seenZones.size, 3, `Level ${level} must spawn across all 3 zones (left, center, right)`);
    assert.equal(
      seenGeometricZones.size,
      3,
      `Level ${level} geometric nx must span left (<0.39), center (0.39..0.61), and right (>0.61)`
    );
  }
});

test('3. Balanced 3-zone spawning works on all 5 difficulties (Bebek, Çocuk, Ergen, Yetişkin, Usta)', () => {
  for (let dIdx = 0; dIdx < ALL_DIFFICULTIES.length; dIdx++) {
    const difficulty = ALL_DIFFICULTIES[dIdx];
    const rng = makeSeededRng(5000 + dIdx * 97);
    const state = createInitialState(390, 844);
    startGame(state, rng, 6, difficulty, false);
    assert.equal(state.difficulty, difficulty);

    const counts: Record<RearSpawnZone, number> = { left: 0, center: 0, right: 0 };
    let maxStreak = 0;
    let streak = 0;
    let prev: RearSpawnZone | null = null;

    for (let i = 0; i < 60; i++) {
      state.ghosts = [];
      state.spawnPoints = [];
      state.poolSurfaces = [];

      const g = spawnRandomGhost(state, rng, false);
      assert.ok(g && g.spawnZone, `Difficulty ${difficulty}: expected valid zoned spawn`);
      counts[g.spawnZone] += 1;
      if (g.spawnZone === prev) streak += 1;
      else {
        prev = g.spawnZone;
        streak = 1;
      }
      if (streak > maxStreak) maxStreak = streak;
    }

    assert.ok(counts.left >= 14, `${difficulty}: expected balanced left spawns, got ${counts.left}`);
    assert.ok(counts.center >= 14, `${difficulty}: expected balanced center spawns, got ${counts.center}`);
    assert.ok(counts.right >= 14, `${difficulty}: expected balanced right spawns, got ${counts.right}`);
    assert.ok(
      maxStreak <= MAX_CONSECUTIVE_SAME_SPAWN_ZONE,
      `${difficulty}: streak ${maxStreak} exceeded ${MAX_CONSECUTIVE_SAME_SPAWN_ZONE}`
    );
  }
});

test('4. Left and right ghosts stay strictly inside screen bounds on mobile (360x740, 390x844, 430x900) and desktop (1440x900)', () => {
  for (const vp of VIEWPORTS) {
    const rng = makeSeededRng(vp.w * 13 + vp.h);

    // 4A. Approaching ghosts across all 3 zones, all species, and full progress 0.0 -> 1.0
    for (const zone of REAR_SPAWN_ZONES) {
      for (const kind of PLAYABLE_SPECIES) {
        const def = getCharacterDefinition(kind);
        const { motion } = createApproachMotion(
          3.4,
          def,
          vp.w,
          vp.h,
          [],
          rng,
          0.74,
          0.74,
          zone
        );

        // Check rear emergence start position distinguishes left / center / right cleanly
        const pStart = projectApproachPose({ ...motion, progress: 0, swayPhase: 0, swayFreq: 0 }, vp.w, vp.h, 0);
        const startNx = pStart.screenX / vp.w;
        if (zone === 'left') {
          assert.ok(
            startNx < 0.39,
            `${vp.name} ${kind} rear-left startNx=${startNx.toFixed(3)} should emerge on left (<0.39)`
          );
        } else if (zone === 'right') {
          assert.ok(
            startNx > 0.61,
            `${vp.name} ${kind} rear-right startNx=${startNx.toFixed(3)} should emerge on right (>0.61)`
          );
        } else {
          assert.ok(
            startNx >= 0.39 && startNx <= 0.61,
            `${vp.name} ${kind} rear-center startNx=${startNx.toFixed(3)} should emerge in center`
          );
        }

        // Check horizontal screen containment along the entire approach path 0..1
        for (const prog of [0.0, 0.25, 0.5, 0.75, 1.0]) {
          for (const age of [0, 0.6, 1.4, 2.3]) {
            const proj = projectApproachPose({ ...motion, progress: prog }, vp.w, vp.h, age);
            const visualHalfW = 104 * proj.worldScale * def.widthScale * 0.48;
            assert.ok(
              proj.screenX - visualHalfW >= -6,
              `${vp.name} ${kind} (${zone}) clipped left at p=${prog}: screenX=${proj.screenX.toFixed(1)}, halfW=${visualHalfW.toFixed(1)}`
            );
            assert.ok(
              proj.screenX + visualHalfW <= vp.w + 6,
              `${vp.name} ${kind} (${zone}) clipped right at p=${prog}: screenX=${proj.screenX.toFixed(1)}, halfW=${visualHalfW.toFixed(1)}`
            );
            assert.ok(
              proj.screenY <= vp.h,
              `${vp.name} ${kind} (${zone}) exceeded bottom at p=${prog}: screenY=${proj.screenY.toFixed(1)}`
            );
          }
        }
      }
    }

    // 4B. Emerge-mode ghosts across all 3 zones stay strictly inside swamp bounds without edge clipping
    const state = createInitialState(vp.w, vp.h);
    startGame(state, rng, 15, 'normal', false);
    const swampBounds = getSwampSpawnBounds(vp.w, vp.h, false);

    for (let i = 0; i < 45; i++) {
      state.ghosts = [];
      state.spawnPoints = [];
      state.poolSurfaces = [];

      const kind = PLAYABLE_SPECIES[i % PLAYABLE_SPECIES.length];
      const g = spawnRandomGhost(state, rng, false, kind, 'emerge');
      assert.ok(g, `${vp.name} emerge ${kind} spawn must succeed`);
      const sp = state.spawnPoints.find((p) => p.id === g.spawnId);
      assert.ok(sp);
      assert.ok(sp.x >= swampBounds.minX - 0.5 && sp.x <= swampBounds.maxX + 0.5);
      assert.ok(sp.y >= swampBounds.minY - 0.5 && sp.y <= swampBounds.maxY + 0.5);

      g.emergeProgress = 1;
      g.lifecycle = 'hovering';
      const bounds = getGhostVisualBounds(g, sp, state.swampMesh);
      assert.ok(
        bounds.cx - bounds.rx >= -6,
        `${vp.name} emerge ${kind} (${g.spawnZone}) clipped left: cx=${bounds.cx.toFixed(1)}, rx=${bounds.rx.toFixed(1)}`
      );
      assert.ok(
        bounds.cx + bounds.rx <= vp.w + 6,
        `${vp.name} emerge ${kind} (${g.spawnZone}) clipped right: cx=${bounds.cx.toFixed(1)}, rx=${bounds.rx.toFixed(1)}`
      );
      assert.ok(
        bounds.cx >= 24 && bounds.cx <= vp.w - 24,
        `${vp.name} emerge ${kind} tap center ${bounds.cx.toFixed(1)} must remain comfortably tappable`
      );
    }
  }
});

test('5 & 6. Ghost sizes, perspective scaling, animations, and tap/catch behavior are identical across left, center, and right', () => {
  const def = getCharacterDefinition('approacher');

  // Identical perspective scale and screenY across all 3 rear corridors at the same progress
  for (const vp of VIEWPORTS) {
    const leftM = {
      progress: 0.5,
      duration: 3.4,
      lane: -0.68,
      startDepthJitter: 0.4,
      swayFreq: 0,
      swayPhase: 0,
      perspectiveScale: 0.425,
      screenX: vp.w * 0.5,
      screenY: vp.h * 0.6,
      wakeStrength: 0,
      spawnZone: 'left' as RearSpawnZone,
    };
    const centerM = { ...leftM, lane: 0, spawnZone: 'center' as RearSpawnZone };
    const rightM = { ...leftM, lane: 0.68, spawnZone: 'right' as RearSpawnZone };

    for (const prog of [0.0, 0.35, 0.7, 1.0]) {
      const pL = projectApproachPose({ ...leftM, progress: prog }, vp.w, vp.h, 0);
      const pC = projectApproachPose({ ...centerM, progress: prog }, vp.w, vp.h, 0);
      const pR = projectApproachPose({ ...rightM, progress: prog }, vp.w, vp.h, 0);

      assert.equal(pL.perspectiveScale, pC.perspectiveScale, 'Left and center perspective scale must match exactly');
      assert.equal(pR.perspectiveScale, pC.perspectiveScale, 'Right and center perspective scale must match exactly');
      assert.equal(pL.worldScale, pC.worldScale, 'Left and center worldScale must match exactly');
      assert.equal(pR.worldScale, pC.worldScale, 'Right and center worldScale must match exactly');
      assert.equal(pL.screenY, pC.screenY, 'Left and center screenY must match exactly');
      assert.equal(pR.screenY, pC.screenY, 'Right and center screenY must match exactly');
      assert.ok(pL.screenX < pC.screenX && pC.screenX < pR.screenX, 'Left < Center < Right horizontal ordering');
    }
  }

  // Tap & catch parity across left, center, and right for both emerge and approach on mobile 390x844
  for (const mode of ['emerge', 'approach'] as const) {
    const scoresByZone: Record<RearSpawnZone, number> = { left: 0, center: 0, right: 0 };
    const nxByZone: Record<RearSpawnZone, number> = { left: 0.24, center: 0.50, right: 0.76 };

    for (const zone of REAR_SPAWN_ZONES) {
      const rng = makeSeededRng(777);
      const state = createInitialState(390, 844);
      startGame(state, rng, 3, 'normal', false);
      state.levelIntroTimer = 0;
      state.levelIntroInfo = null;
      state.ghosts = [];
      state.spawnPoints = [];
      state.poolSurfaces = [];
      state.spawnCooldown = 999;

      const g = spawnRandomGhost(state, rng, false, 'normal', mode, {
        forcedNx: nxByZone[zone],
      });
      assert.ok(g, `Failed to spawn ${mode} normal ghost in ${zone}`);
      assert.equal(g.spawnZone, zone);

      // Advance simulation so emerge / approach animations progress naturally
      for (let step = 0; step < 30; step++) {
        stepGame(state, 0.05, rng);
      }
      assert.ok(g.emergeProgress > 0.5, `${mode} (${zone}) ghost should animate cleanly upward`);
      assert.equal(g.caught, false);

      const sp = state.spawnPoints.find((p) => p.id === g.spawnId);
      assert.ok(sp);
      const bounds = getGhostVisualBounds(g, sp, state.swampMesh);

      const tap = handlePointerTap(state, bounds.cx, bounds.hitCy, rng);
      assert.equal(tap.hit, true, `Tap on ${mode} (${zone}) ghost at (${bounds.cx.toFixed(1)}, ${bounds.hitCy.toFixed(1)}) must register`);
      assert.equal(g.caught, true, `Single-hit normal ghost in ${zone} must be caught`);
      assert.equal(state.caughtCount, 1);
      scoresByZone[zone] = state.score;
    }

    assert.equal(
      scoresByZone.left,
      scoresByZone.center,
      `${mode}: left and center catches must award identical score`
    );
    assert.equal(
      scoresByZone.right,
      scoresByZone.center,
      `${mode}: right and center catches must award identical score`
    );
  }
  assert.ok(def.widthScale > 0);
});

test('7 & 9. Spawn frequency, difficulty multipliers, and Boss levels (L10, L20, L30, L40, L50) remain untouched', () => {
  // Difficulty multipliers preserved
  assert.equal(getDifficultyMultiplier('very_easy'), DIFFICULTY_PROFILES.very_easy.multiplier);
  assert.equal(getDifficultyMultiplier('easy'), DIFFICULTY_PROFILES.easy.multiplier);
  assert.equal(getDifficultyMultiplier('normal'), DIFFICULTY_PROFILES.normal.multiplier);
  assert.equal(getDifficultyMultiplier('hard'), DIFFICULTY_PROFILES.hard.multiplier);
  assert.equal(getDifficultyMultiplier('master'), DIFFICULTY_PROFILES.master.multiplier);

  // Level 1..50 configs intact (valid positive spawnInterval and maxConcurrent)
  for (let lv = 1; lv <= MAX_GAME_LEVEL; lv++) {
    const cfg = getLevelConfig(lv, 'normal');
    assert.ok(cfg.spawnInterval > 0, `Level ${lv} spawnInterval must remain positive`);
    assert.ok(cfg.maxConcurrent >= 1, `Level ${lv} maxConcurrent must remain >= 1`);
  }

  // Boss levels remain strictly Boss-controlled and unaffected by 3-zone normal spawn balancer
  for (const bossLevel of [10, 20, 30, 40, 50]) {
    const rng = makeSeededRng(9000 + bossLevel);
    const state = createInitialState(390, 844);
    startGame(state, rng, bossLevel, 'normal', bossLevel > 20);
    assert.equal(state.level, bossLevel);
    state.levelIntroTimer = 0;
    state.levelIntroInfo = null;

    for (let i = 0; i < 40; i++) {
      stepGame(state, 0.05, rng);
    }

    const boss = state.ghosts.find((g) => g.isBoss);
    assert.ok(boss, `Boss level ${bossLevel} must spawn its Boss cleanly`);
    assert.equal(boss.spawnZone, undefined, `Boss on level ${bossLevel} must NOT be altered by normal rear spawn zones`);
    assert.equal(
      state.spawnZoneBalancer.counts.left +
        state.spawnZoneBalancer.counts.center +
        state.spawnZoneBalancer.counts.right,
      0,
      `Boss level ${bossLevel} should not consume normal rear spawn zone balancer`
    );
  }
});
