import test from 'node:test';
import assert from 'node:assert/strict';
import { BOSS_DEFEAT_BANNER_DURATION, getBossConfig, isBossLevel } from './boss';
import { CHARACTER_REGISTRY, defaultCharacterManager } from './characters';
import {
  createInitialState,
  getActiveBoss,
  getGhostVisualBounds,
  getHudSnapshot,
  handlePointerTap,
  isBossEncounterActive,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import { isCoreReferenceGhostKind, REFERENCE_GHOST_SPRITES } from './referenceGhostSprites';
import { calculateGhostExpGain } from './rewards';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('1. Before Level 20 Boss is defeated, Dev Ghost NEVER spawns as a regular ghost at ANY level (1-49)', () => {
  const rng = makeSeededRng(20262101);

  for (let level = 1; level <= 49; level++) {
    if (isBossLevel(level)) continue;
    const weights = defaultCharacterManager.getWeightsForLevel(level, { devBossDefeated: false });
    assert.equal(weights.giant, 0, `Level ${level} must have giant weight=0 before L20 Boss defeat`);
  }

  // Even live engine spawning on Level 21, 25, 35, 45 with devBossDefeated=false produces ZERO Dev Ghosts
  for (const level of [11, 15, 19, 21, 25, 35, 45]) {
    const state = createInitialState(1280, 720);
    startGame(state, rng, level, 'normal');
    assert.equal(state.devBossDefeated, false);

    for (let i = 0; i < 200; i++) {
      state.ghosts = [];
      state.spawnPoints = [];
      state.poolSurfaces = [];
      const spawned = spawnRandomGhost(state, rng, false);
      assert.ok(spawned);
      assert.notEqual(
        spawned.kind,
        'giant',
        `Level ${level} spawned regular Dev Ghost before Level 20 Boss was defeated`
      );
    }
  }
});

test('2. Even AFTER Level 20 Boss is defeated, Dev Ghost NEVER spawns in regular encounters before Level 21', () => {
  const rng = makeSeededRng(20262102);

  for (let level = 1; level <= 19; level++) {
    if (isBossLevel(level)) continue;
    const weights = defaultCharacterManager.getWeightsForLevel(level, { devBossDefeated: true });
    assert.equal(
      weights.giant,
      0,
      `Level ${level} must have giant weight=0 even after L20 Boss defeat`
    );

    const state = createInitialState(1280, 720);
    state.devBossDefeated = true;
    startGame(state, rng, level, 'normal');
    for (let i = 0; i < 80; i++) {
      state.ghosts = [];
      state.spawnPoints = [];
      state.poolSurfaces = [];
      const spawned = spawnRandomGhost(state, rng, false);
      assert.ok(spawned);
      assert.notEqual(spawned.kind, 'giant', `Level ${level} must never spawn regular Dev Ghost`);
    }
  }
});

test('3. Defeating Level 20 DEV GHOST BOSS (exact 100 HP) unlocks extremely rare Level 21+ regular encounters', () => {
  const rng = makeSeededRng(20262103);
  const state = createInitialState(1440, 900);
  startGame(state, rng, 20, 'normal');

  assert.equal(state.devBossDefeated, false);
  const boss = getActiveBoss(state);
  assert.ok(boss && boss.boss);
  assert.equal(boss.kind, 'giant');
  assert.equal(boss.boss.maxHp, 100);
  assert.equal(getBossConfig(20).maxHp, 100);

  for (let i = 0; i < 160; i++) stepGame(state, 0.025, rng);
  const bossSpawn = state.spawnPoints.find((sp) => sp.id === boss.spawnId)!;

  // 99 hits -> Boss still alive, devBossDefeated still false
  for (let hit = 1; hit <= 99; hit++) {
    const b = getGhostVisualBounds(boss, bossSpawn, state.swampMesh);
    const res = handlePointerTap(state, b.cx, b.hitCy, rng);
    assert.equal(res.bossHit, true);
    assert.equal(res.bossDefeated, false);
    stepGame(state, 0.025, rng);
  }
  assert.equal(state.devBossDefeated, false, 'Dev Boss must not unlock before HP reaches 0');

  // 100th hit -> Defeats Level 20 Boss & unlocks Dev Ghost rare regular encounters
  const finalB = getGhostVisualBounds(boss, bossSpawn, state.swampMesh);
  const kill = handlePointerTap(state, finalB.cx, finalB.hitCy, rng);
  assert.equal(kill.bossDefeated, true);
  assert.equal(state.devBossDefeated, true, 'Defeating Level 20 Boss must unlock devBossDefeated');

  // Step through Boss defeat banner -> Level 21 starts cleanly
  for (let i = 0; i < Math.ceil((BOSS_DEFEAT_BANNER_DURATION + 2.4) / 0.025); i++) {
    stepGame(state, 0.025, rng);
  }
  assert.equal(state.level, 21);
  assert.equal(state.devBossDefeated, true);

  // Verify exact 5% independent rare probability at Level 21..49 after L20 Boss defeat
  for (const level of [21, 25, 35, 45]) {
    const weights = defaultCharacterManager.getWeightsForLevel(level, { devBossDefeated: true });
    const total = Object.values(weights).reduce((acc, v) => acc + v, 0);
    const giantProb = weights.giant / total;
    assert.ok(
      Math.abs(giantProb - 0.05) < 0.001,
      `L${level} giant probability ${giantProb} must equal exact 5% (0.05)`
    );
  }
});

test('4. Post-defeat Level 21+ regular spawning produces ~5% rare Dev Ghosts with ZERO consecutive appearances', () => {
  const rng = makeSeededRng(20262104);
  const state = createInitialState(1280, 720);
  state.devBossDefeated = true;
  state.defeatedBosses.giant = true;
  startGame(state, rng, 25, 'normal');

  let giantCount = 0;
  let lastWasGiant = false;
  let minGapBetweenGiants = Infinity;
  let spawnsSinceLastGiant = 999;

  const totalSamples = 2500;
  for (let i = 0; i < totalSamples; i++) {
    state.ghosts = [];
    state.spawnPoints = [];
    state.poolSurfaces = [];
    const g = spawnRandomGhost(state, rng, false);
    assert.ok(g);
    if (g.kind === 'giant') {
      assert.equal(lastWasGiant, false, 'Dev Ghost must NEVER spawn consecutively');
      if (giantCount > 0) {
        minGapBetweenGiants = Math.min(minGapBetweenGiants, spawnsSinceLastGiant);
      }
      giantCount += 1;
      lastWasGiant = true;
      spawnsSinceLastGiant = 0;
    } else {
      lastWasGiant = false;
      spawnsSinceLastGiant += 1;
    }
  }

  assert.ok(giantCount >= 50, `Expected ~5% rare Dev Ghost in ${totalSamples} L25 samples, got ${giantCount}`);
  assert.ok(
    giantCount / totalSamples <= 0.065,
    `Regular Dev Ghost rate ${(giantCount / totalSamples * 100).toFixed(2)}% must remain bounded around 5%`
  );
  assert.ok(
    minGapBetweenGiants >= 1,
    `Expected >= 1 non-Dev spawn between Dev Ghost appearances, got min gap ${minGapBetweenGiants}`
  );
});

test('5. Regular Dev Ghost uses original reference artwork, 4-tap regular HP (NOT 100 HP), and triggers ZERO Boss HUD/music/defeat logic', () => {
  assert.equal(isCoreReferenceGhostKind('giant'), true);
  assert.equal(REFERENCE_GHOST_SPRITES.giant.url, '/assets/ghosts/giant.png');
  assert.equal(CHARACTER_REGISTRY.giant.requiredHits, 4);

  const rng = makeSeededRng(20262105);
  const state = createInitialState(1280, 720);
  state.devBossDefeated = true;
  startGame(state, rng, 21, 'normal');
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];

  const regularGiant = spawnRandomGhost(state, rng, false, 'giant', 'emerge');
  assert.ok(regularGiant);
  assert.equal(regularGiant.kind, 'giant');
  assert.equal(regularGiant.isBoss, undefined);
  assert.equal(regularGiant.boss, undefined);
  assert.equal(regularGiant.hp, 4, 'Regular Dev Ghost must use balanced 4 HP, NOT 100 HP Boss health');
  assert.equal(regularGiant.maxHp, 4);
  assert.equal(getActiveBoss(state), null, 'Regular Dev Ghost must NOT register as active Boss');
  assert.equal(isBossEncounterActive(state), false, 'Regular Dev Ghost must NOT activate Boss encounter');
  assert.equal(getHudSnapshot(state).boss, null, 'Regular Dev Ghost must NOT trigger Boss health bar HUD');

  // Make it hover and tap 3 times -> survives with partial hits, zero Boss flags
  regularGiant.lifecycle = 'hovering';
  regularGiant.emergeProgress = 1;
  const sp = state.spawnPoints.find((s) => s.id === regularGiant.spawnId)!;

  for (let tap = 1; tap <= 3; tap++) {
    const b = getGhostVisualBounds(regularGiant, sp, state.swampMesh);
    const res = handlePointerTap(state, b.cx, b.hitCy, rng);
    assert.equal(res.hit, true);
    assert.equal(res.partialHit, true);
    assert.equal(res.bossHit, undefined, 'Regular Dev Ghost tap must NOT set bossHit');
    assert.equal(res.bossDefeated, undefined, 'Regular Dev Ghost tap must NOT set bossDefeated');
    assert.equal(regularGiant.hp, 4 - tap);
    assert.equal(regularGiant.caught, false);
    assert.equal(state.bossDefeatTimer, 0);
    assert.equal(state.bossDefeatInfo, null);
  }

  // 4th tap catches regular Dev Ghost cleanly as a normal ghost
  const b4 = getGhostVisualBounds(regularGiant, sp, state.swampMesh);
  const catchRes = handlePointerTap(state, b4.cx, b4.hitCy, rng);
  assert.equal(catchRes.hit, true);
  assert.equal(catchRes.bossHit, undefined);
  assert.equal(catchRes.bossDefeated, undefined);
  assert.equal(catchRes.ghostKind, 'giant');
  assert.equal(catchRes.basePoints, 60);
  assert.equal(catchRes.xpAwarded, calculateGhostExpGain('giant', 'normal', 1).earnedXp);
  assert.equal(regularGiant.caught, true);
  assert.equal(state.newGhostCounts.giant, 1);
  assert.equal(state.bossDefeatTimer, 0, 'Regular Dev Ghost catch must NEVER trigger Boss victory sequence');
  assert.equal(state.bossDefeatInfo, null, 'Regular Dev Ghost catch must NEVER trigger Boss defeat banner');
});
