import assert from 'node:assert/strict';
import test from 'node:test';
import { BOSS_ENGAGE_PROGRESS } from './boss';
import { DIFFICULTY_ORDER, DIFFICULTY_PROFILES, getBossAttackProfile } from './difficulty';
import {
  adminSetLives,
  adminSpawnLifeDrop,
  createInitialState,
  getGhostVisualBounds,
  handlePointerTap,
  spawnBossForLevel,
  spawnDropItem,
  startGame,
  stepGame,
} from './engine';
import { MAX_GAME_LEVEL, MAX_PLAYABLE_RELEASE_LEVEL } from './levels';
import {
  LEGACY_DEFEATED_BOSSES_STORAGE_KEY,
  MAP_PROGRESS_STORAGE_KEY,
  MAP_ZONES,
  calculateLevelStars,
  canStartLevel,
  createInitialDifficultyMapStore,
  createInitialMapProgress,
  getAutomaticMapZone,
  getDifficultyMapProgress,
  isMapZoneUnlocked,
  loadDefeatedBossesForDifficulty,
  loadDifficultyMapStore,
  loadMapProgress,
  recordLevelCompletion,
  recordLevelCompletionForDifficulty,
  saveDefeatedBossesForDifficulty,
  saveDifficultyMapStore,
  saveMapProgress,
  type MapStorageLike,
} from './mapProgress';

function makeDeterministicRng(seed = 0.42): () => number {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function createMemoryStorage(): MapStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

test('Map 1–20 definitions: strictly two maps (Bataklık 1–10 and Gizemli Köy 11–20) with Level 21–50 preserved in engine', () => {
  assert.equal(MAP_ZONES.length, 2);
  assert.equal(MAP_ZONES[0].id, 'map1_swamp');
  assert.equal(MAP_ZONES[0].shortTitle, 'Bataklık');
  assert.equal(MAP_ZONES[0].levelStart, 1);
  assert.equal(MAP_ZONES[0].levelEnd, 10);
  assert.equal(MAP_ZONES[0].bossLevel, 10);
  assert.equal(MAP_ZONES[0].nodes.length, 10);
  assert.equal(MAP_ZONES[1].id, 'map2_village');
  assert.equal(MAP_ZONES[1].shortTitle, 'Gizemli Köy');
  assert.equal(MAP_ZONES[1].levelStart, 11);
  assert.equal(MAP_ZONES[1].levelEnd, 20);
  assert.equal(MAP_ZONES[1].bossLevel, 20);
  assert.equal(MAP_ZONES[1].nodes.length, 10);
  assert.equal(MAX_PLAYABLE_RELEASE_LEVEL, 20);
  assert.equal(MAX_GAME_LEVEL, 50);
});

test('Map 1 progression (1–10), Level 10 Boss unlocks Map 2 strictly once, and locked levels cannot start', () => {
  let progress = createInitialMapProgress();
  assert.equal(canStartLevel(progress, 1, false), true);
  assert.equal(canStartLevel(progress, 2, false), false);
  assert.equal(canStartLevel(progress, 11, false), false);
  assert.equal(isMapZoneUnlocked(progress, 'map1_swamp'), true);
  assert.equal(isMapZoneUnlocked(progress, 'map2_village'), false);

  // Clear Levels 1..9
  for (let lvl = 1; lvl <= 9; lvl++) {
    assert.equal(canStartLevel(progress, lvl, false), true);
    const res = recordLevelCompletion(progress, lvl, lvl * 200, 3);
    progress = res.next;
    assert.equal(res.newlyCompletedMap1, false);
    assert.equal(res.newlyUnlockedMap2, false);
    assert.equal(progress.completedLevels[lvl]?.completed, true);
    assert.equal(progress.completedLevels[lvl]?.stars, 3);
    assert.equal(progress.highestUnlockedLevel, lvl + 1);
  }
  assert.equal(progress.map1Completed, false);
  assert.equal(progress.map2Unlocked, false);
  assert.equal(getAutomaticMapZone(progress), 'map1_swamp');
  assert.equal(canStartLevel(progress, 10, false), true);
  assert.equal(canStartLevel(progress, 11, false), false);

  // Defeat Level 10 Rare Ghost Boss for the first time
  const boss10First = recordLevelCompletion(progress, 10, 4500, 2);
  progress = boss10First.next;
  assert.equal(boss10First.newlyCompletedMap1, true);
  assert.equal(boss10First.newlyUnlockedMap2, true);
  assert.equal(boss10First.bossMapRewardFirstTime, true);
  assert.equal(progress.map1Completed, true);
  assert.equal(progress.map2Unlocked, true);
  assert.equal(getAutomaticMapZone(progress), 'map2_village');
  assert.equal(progress.highestUnlockedLevel, 11);
  assert.equal(isMapZoneUnlocked(progress, 'map2_village'), true);
  assert.equal(canStartLevel(progress, 11, false), true);
  assert.equal(canStartLevel(progress, 12, false), false);

  // Replaying Level 10 Boss MUST NOT double-grant Boss map-completion reward
  const boss10Replay = recordLevelCompletion(progress, 10, 6200, 3);
  progress = boss10Replay.next;
  assert.equal(boss10Replay.newlyCompletedMap1, false);
  assert.equal(boss10Replay.newlyUnlockedMap2, false);
  assert.equal(boss10Replay.bossMapRewardFirstTime, false);
  assert.equal(progress.completedLevels[10]?.stars, 3);
  assert.equal(progress.completedLevels[10]?.bestScore, 6200);
});

test('Map 2 progression (11–20), Level 20 Boss marks Map 2 completed without unlocking Level 21 for regular players, and persists across restarts', () => {
  const storage = createMemoryStorage();
  let progress = createInitialMapProgress();
  for (let lvl = 1; lvl <= 19; lvl++) {
    progress = recordLevelCompletion(progress, lvl, lvl * 300, 3).next;
  }
  assert.equal(canStartLevel(progress, 20, false), true);
  assert.equal(canStartLevel(progress, 21, false), false);
  assert.equal(canStartLevel(progress, 21, true), true); // Admin still accesses Level 21-50

  const boss20 = recordLevelCompletion(progress, 20, 12000, 3);
  progress = boss20.next;
  assert.equal(boss20.newlyCompletedMap2, true);
  assert.equal(boss20.bossMapRewardFirstTime, true);
  assert.equal(progress.map2Completed, true);
  assert.equal(progress.highestUnlockedLevel, 20);
  assert.equal(canStartLevel(progress, 21, false), false);

  // Save & reload persistence check
  assert.equal(saveMapProgress(progress, storage), true);
  const reloaded = loadMapProgress(storage);
  assert.equal(reloaded.map1Completed, true);
  assert.equal(reloaded.map2Unlocked, true);
  assert.equal(reloaded.map2Completed, true);
  assert.equal(getAutomaticMapZone(reloaded), 'map2_village');
  assert.equal(reloaded.highestUnlockedLevel, 20);
  assert.equal(reloaded.completedLevels[20]?.stars, 3);
  assert.equal(reloaded.claimedBossMapRewards[10], true);
  assert.equal(reloaded.claimedBossMapRewards[20], true);

  // Stars mapping check
  assert.equal(calculateLevelStars(3), 3);
  assert.equal(calculateLevelStars(2), 2);
  assert.equal(calculateLevelStars(1), 1);
});

test('Boss rapid tapping NEVER pauses, freezes, knocks back, or slows Boss approach across Levels 10, 20, 30, 40, and 50', () => {
  const bossLevels = [10, 20, 30, 40, 50] as const;

  for (const level of bossLevels) {
    // Compare uninterrupted Boss approach vs. rapidly tapped Boss approach over identical simulation time
    const rngUntapped = makeDeterministicRng(0.31);
    const stateUntapped = createInitialState(430, 900, 0, 'normal');
    startGame(stateUntapped, rngUntapped, level, 'normal', level > 20);
    if (!stateUntapped.ghosts.some((g) => g.isBoss)) {
      spawnBossForLevel(stateUntapped, rngUntapped);
    }

    const rngTapped = makeDeterministicRng(0.31);
    const stateTapped = createInitialState(430, 900, 0, 'normal');
    startGame(stateTapped, rngTapped, level, 'normal', level > 20);
    if (!stateTapped.ghosts.some((g) => g.isBoss)) {
      spawnBossForLevel(stateTapped, rngTapped);
    }

    // Advance slightly so Boss finishes bubbling & starts approaching
    for (let i = 0; i < 30; i++) {
      stepGame(stateUntapped, 0.05, rngUntapped);
      stepGame(stateTapped, 0.05, rngTapped);
    }

    const bossUntapped = stateUntapped.ghosts.find((g) => g.isBoss && g.boss)!;
    const bossTapped = stateTapped.ghosts.find((g) => g.isBoss && g.boss)!;
    assert.ok(bossUntapped?.boss && bossTapped?.boss, `Boss must exist at level ${level}`);

    const initialHp = bossTapped.boss.hp;
    const startProgress = bossTapped.boss.approachProgress;
    let validHits = 0;

    // Rapidly tap Boss every 0.08s (12.5 taps/sec!) while stepping simulation for 2.0s
    for (let step = 0; step < 25; step++) {
      const sp = stateTapped.spawnPoints.find((s) => s.id === bossTapped.spawnId)!;
      const bounds = getGhostVisualBounds(bossTapped, sp, stateTapped.swampMesh);
      const tapRes = handlePointerTap(stateTapped, bounds.cx, bounds.hitCy, rngTapped);
      if (tapRes.hit && tapRes.bossHit) {
        validHits += 1;
        // Partial hits MUST NOT freeze simulation via hitstopTimer!
        if (!tapRes.bossDefeated) {
          assert.equal(stateTapped.hitstopTimer, 0, `Level ${level} partial Boss tap must not trigger hitstop`);
        }
      }

      stepGame(stateUntapped, 0.08, rngUntapped);
      stepGame(stateTapped, 0.08, rngTapped);
    }

    assert.ok(validHits >= 20, `Expected rapid valid Boss hits at level ${level}, got ${validHits}`);
    assert.equal(
      bossTapped.boss.hp,
      initialHp - validHits,
      `Level ${level} Boss HP must drop strictly by 1 per valid tap`
    );
    assert.ok(
      bossTapped.boss.approachProgress > startProgress + 0.08,
      `Level ${level} Boss must keep advancing continuously under rapid tapping (${startProgress} -> ${bossTapped.boss.approachProgress})`
    );
    // Approach progress under rapid tapping must equal untouched approach progress (zero slowdown/knockback!)
    assert.ok(
      Math.abs(bossTapped.boss.approachProgress - bossUntapped.boss.approachProgress) < 0.002,
      `Level ${level} tapped Boss approach (${bossTapped.boss.approachProgress}) must match untouched Boss (${bossUntapped.boss.approachProgress})`
    );
  }
});

test('Boss approachSpeedScale is increased and strictly ordered across all 5 difficulties (Bebek < Çocuk < Ergen < Yetişkin < Usta)', () => {
  const scales = DIFFICULTY_ORDER.map((diff) => getBossAttackProfile(diff).approachSpeedScale);
  assert.deepEqual(scales, [0.95, 1.12, 1.32, 1.56, 1.82]);

  for (let i = 1; i < scales.length; i++) {
    assert.ok(
      scales[i] > scales[i - 1],
      `Difficulty ${DIFFICULTY_ORDER[i]} (${scales[i]}) must have higher Boss approachSpeedScale than ${DIFFICULTY_ORDER[i - 1]} (${scales[i - 1]})`
    );
  }

  // Verify live Level 10 Boss advances faster on Usta than Bebek over the exact same elapsed time
  const measureProgressAfter = (difficulty: (typeof DIFFICULTY_ORDER)[number]) => {
    const rng = makeDeterministicRng(0.5);
    const st = createInitialState(430, 900, 0, difficulty);
    startGame(st, rng, 10, difficulty, false);
    if (!st.ghosts.some((g) => g.isBoss)) spawnBossForLevel(st, rng);
    for (let i = 0; i < 60; i++) {
      stepGame(st, 0.05, rng);
    }
    const boss = st.ghosts.find((g) => g.isBoss && g.boss)!;
    return boss.boss!.approachProgress;
  };

  const bebekProg = measureProgressAfter('very_easy');
  const ergenProg = measureProgressAfter('normal');
  const ustaProg = measureProgressAfter('master');
  assert.ok(ergenProg > bebekProg, `Ergen (${ergenProg}) must approach faster than Bebek (${bebekProg})`);
  assert.ok(ustaProg > ergenProg, `Usta (${ustaProg}) must approach faster than Ergen (${ergenProg})`);
  assert.ok(ustaProg <= BOSS_ENGAGE_PROGRESS);

  // Confirm normal ghost speeds remain untouched
  assert.equal(DIFFICULTY_PROFILES.very_easy.movementSpeedBase, 0.78);
  assert.equal(DIFFICULTY_PROFILES.normal.movementSpeedBase, 0.9);
  assert.equal(DIFFICULTY_PROFILES.master.movementSpeedBase, 1.08);
});

test('Strict 3-heart life pickup rule: 3/3 silent no-op, 2/3 -> 3/3 restore, 1/3 -> 2/3 restore, never >3', () => {
  const rng = makeDeterministicRng(0.27);
  const state = createInitialState(430, 900, 0, 'normal');
  startGame(state, rng, 2, 'normal', false);
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];

  // Case 1: Player is at 3/3 hearts -> collecting a heart drop does NOTHING (no +1, no tick, no VFX, no overflow)
  assert.equal(state.lives, 3);
  const fullDrop = spawnDropItem(state, 'life', 210, 620, 1, 101);
  const tickBeforeFull = state.lifeGainTick;
  const resFull = handlePointerTap(state, fullDrop.x, fullDrop.y, rng);
  assert.equal(resFull.collectedDrop?.kind, 'life');
  assert.equal(resFull.collectedDrop?.lifeRestored, false);
  assert.equal(state.lives, 3);
  assert.equal(state.runLivesCollected, 0);
  assert.equal(state.lifeGainTick, tickBeforeFull);
  assert.equal(
    state.floatingTexts.some((ft) => ft.active && ft.text.includes('CAN')),
    false,
    'Collecting heart at 3/3 must NOT emit +1 CAN! floating text'
  );

  // Case 2: Player is at 2/3 hearts -> collecting a heart drop restores 2/3 -> 3/3
  state.lives = 2;
  const twoDrop = spawnDropItem(state, 'life', 220, 620, 1, 102);
  const resTwo = handlePointerTap(state, twoDrop.x, twoDrop.y, rng);
  assert.equal(resTwo.collectedDrop?.kind, 'life');
  assert.equal(resTwo.collectedDrop?.lifeRestored, true);
  assert.equal(state.lives, 3);
  assert.equal(state.runLivesCollected, 0);
  assert.equal(state.lifeGainTick, tickBeforeFull + 1);
  assert.equal(
    state.floatingTexts.some((ft) => ft.active && ft.text.includes('+1 CAN')),
    true
  );

  // Case 3: Player is at 1/3 heart -> collecting a heart drop restores 1/3 -> 2/3
  state.lives = 1;
  const oneDrop = spawnDropItem(state, 'life', 230, 620, 1, 103);
  const resOne = handlePointerTap(state, oneDrop.x, oneDrop.y, rng);
  assert.equal(resOne.collectedDrop?.kind, 'life');
  assert.equal(resOne.collectedDrop?.lifeRestored, true);
  assert.equal(state.lives, 2);
  assert.equal(state.runLivesCollected, 0);

  // Case 4: Even multiple consecutive heart drops NEVER exceed 3/3
  const dA = spawnDropItem(state, 'life', 180, 620, 1, 104);
  const dB = spawnDropItem(state, 'life', 260, 620, 1, 105);
  handlePointerTap(state, dA.x, dA.y, rng);
  const resOverflow = handlePointerTap(state, dB.x, dB.y, rng);
  assert.equal(state.lives, 3);
  assert.equal(resOverflow.collectedDrop?.lifeRestored, false);
  assert.equal(state.runLivesCollected, 0);
});

test('Admin 3-heart test helpers only operate in isolated Admin Test Mode', () => {
  const rng = makeDeterministicRng(0.6);
  const regularState = createInitialState(430, 900, 0, 'normal');
  startGame(regularState, rng, 1, 'normal', false);
  assert.equal(adminSetLives(regularState, 1), false);
  assert.equal(adminSpawnLifeDrop(regularState, rng), null);
  assert.equal(regularState.lives, 3);

  const adminState = createInitialState(430, 900, 0, 'normal');
  startGame(adminState, rng, 1, 'normal', true);
  assert.equal(adminSetLives(adminState, 1), true);
  assert.equal(adminState.lives, 1);
  const spawnedDrop = adminSpawnLifeDrop(adminState, rng);
  assert.ok(spawnedDrop && spawnedDrop.kind === 'life');
  const tap = handlePointerTap(adminState, spawnedDrop.x, spawnedDrop.y, rng);
  assert.equal(tap.collectedDrop?.lifeRestored, true);
  assert.equal(adminState.lives, 2);
});

test('Difficulty-based progression (Tests 1–7): all 5 difficulties have completely isolated levels, stars, map unlocks, Boss states, and reload persistence', () => {
  const storage = createMemoryStorage();

  // TEST 1: All 5 difficulties start at Level 1 & Map 1 (Bataklık) when first selected
  let store = loadDifficultyMapStore(storage, 'easy');
  for (const diff of DIFFICULTY_ORDER) {
    const p = getDifficultyMapProgress(store, diff);
    assert.equal(p.highestUnlockedLevel, 1, `${diff} must start at Level 1`);
    assert.equal(getAutomaticMapZone(p), 'map1_swamp', `${diff} must open Map 1 Bataklık`);
    assert.equal(p.map1Completed, false);
    assert.equal(p.map2Unlocked, false);
    assert.equal(p.map2Completed, false);
    assert.equal(canStartLevel(p, 1, false), true);
    assert.equal(canStartLevel(p, 2, false), false);
    assert.equal(canStartLevel(p, 11, false), false);
  }

  // TEST 2 & TEST 5: Advancing Bebek (very_easy) through Level 10 Boss to Level 14 (Map 2)
  // MUST NOT affect Çocuk (easy), Ergen (normal), Yetişkin (hard), or Usta (master)
  for (let lvl = 1; lvl <= 13; lvl++) {
    const res = recordLevelCompletionForDifficulty(store, 'very_easy', lvl, lvl * 250, 3);
    store = res.nextStore;
  }
  saveDefeatedBossesForDifficulty(
    'very_easy',
    { rare: true, giant: false, angry_boss: false, poison_balloon: false, swamp_monster: false },
    storage,
    'very_easy'
  );

  const bebekAfter14 = getDifficultyMapProgress(store, 'very_easy');
  assert.equal(bebekAfter14.highestUnlockedLevel, 14);
  assert.equal(bebekAfter14.map1Completed, true);
  assert.equal(bebekAfter14.map2Unlocked, true);
  assert.equal(getAutomaticMapZone(bebekAfter14), 'map2_village');
  assert.equal(canStartLevel(bebekAfter14, 14, false), true);
  assert.equal(canStartLevel(bebekAfter14, 15, false), false);

  for (const otherDiff of ['easy', 'normal', 'hard', 'master'] as const) {
    const other = getDifficultyMapProgress(store, otherDiff);
    assert.equal(other.highestUnlockedLevel, 1, `${otherDiff} must remain at Level 1`);
    assert.equal(other.map1Completed, false, `${otherDiff} Map 1 must remain incomplete`);
    assert.equal(other.map2Unlocked, false, `${otherDiff} Map 2 must remain locked`);
    assert.equal(getAutomaticMapZone(other), 'map1_swamp', `${otherDiff} must stay on Map 1`);
    assert.equal(canStartLevel(other, 11, false), false, `${otherDiff} cannot start Level 11`);
    assert.equal(
      loadDefeatedBossesForDifficulty(otherDiff, storage, otherDiff).rare,
      false,
      `${otherDiff} Boss defeat flag must remain false`
    );
  }

  // TEST 3: Advancing Çocuk (easy) to Level 7 (completing Levels 1..6) MUST NOT affect Bebek or Ergen
  for (let lvl = 1; lvl <= 6; lvl++) {
    store = recordLevelCompletionForDifficulty(store, 'easy', lvl, lvl * 310, 2).nextStore;
  }
  assert.equal(getDifficultyMapProgress(store, 'easy').highestUnlockedLevel, 7);
  assert.equal(getDifficultyMapProgress(store, 'easy').completedLevels[5]?.stars, 2);
  assert.equal(getDifficultyMapProgress(store, 'very_easy').highestUnlockedLevel, 14);
  assert.equal(getDifficultyMapProgress(store, 'very_easy').completedLevels[5]?.stars, 3);
  assert.equal(getDifficultyMapProgress(store, 'normal').highestUnlockedLevel, 1);

  // Advancing Ergen (normal) to Level 5 leaves Bebek at 14 and Çocuk at 7
  for (let lvl = 1; lvl <= 4; lvl++) {
    store = recordLevelCompletionForDifficulty(store, 'normal', lvl, lvl * 400, 3).nextStore;
  }

  // TEST 4 & TEST 6: Persist to storage, reload fresh, and verify all 5 difficulties + automatic maps
  assert.equal(saveDifficultyMapStore(store, storage), true);
  const reloaded = loadDifficultyMapStore(storage, 'easy');

  // TEST 7: Repeated switching across all 5 difficulties always returns each difficulty's exact level & map
  const switchSequence: Array<{
    diff: (typeof DIFFICULTY_ORDER)[number];
    expectedLevel: number;
    expectedMap: 'map1_swamp' | 'map2_village';
    expectedMap2Unlocked: boolean;
  }> = [
    { diff: 'very_easy', expectedLevel: 14, expectedMap: 'map2_village', expectedMap2Unlocked: true },
    { diff: 'easy', expectedLevel: 7, expectedMap: 'map1_swamp', expectedMap2Unlocked: false },
    { diff: 'normal', expectedLevel: 5, expectedMap: 'map1_swamp', expectedMap2Unlocked: false },
    { diff: 'hard', expectedLevel: 1, expectedMap: 'map1_swamp', expectedMap2Unlocked: false },
    { diff: 'master', expectedLevel: 1, expectedMap: 'map1_swamp', expectedMap2Unlocked: false },
    { diff: 'very_easy', expectedLevel: 14, expectedMap: 'map2_village', expectedMap2Unlocked: true },
    { diff: 'easy', expectedLevel: 7, expectedMap: 'map1_swamp', expectedMap2Unlocked: false },
  ];

  for (const step of switchSequence) {
    const p = getDifficultyMapProgress(reloaded, step.diff);
    assert.equal(p.highestUnlockedLevel, step.expectedLevel);
    assert.equal(getAutomaticMapZone(p), step.expectedMap);
    assert.equal(p.map2Unlocked, step.expectedMap2Unlocked);
    assert.equal(canStartLevel(p, step.expectedLevel, false), true);
    assert.equal(canStartLevel(p, step.expectedLevel + 1, false), false);
  }
  assert.equal(loadDefeatedBossesForDifficulty('very_easy', storage).rare, true);
  assert.equal(loadDefeatedBossesForDifficulty('easy', storage).rare, false);
});

test('Safe non-destructive legacy v1 -> v2 migration preserves existing player saves in their active difficulty without polluting other difficulties', () => {
  const storage = createMemoryStorage();

  // Seed legacy single-profile v1 map save (Level 12, Map 2 unlocked) & legacy defeated boss save
  let legacy = createInitialMapProgress();
  for (let lvl = 1; lvl <= 11; lvl++) {
    legacy = recordLevelCompletion(legacy, lvl, lvl * 300, 3).next;
  }
  assert.equal(saveMapProgress(legacy, storage), true);
  storage.setItem(
    LEGACY_DEFEATED_BOSSES_STORAGE_KEY,
    JSON.stringify({ rare: true, giant: false, angry_boss: false, poison_balloon: false, swamp_monster: false })
  );

  // Player's stored difficulty was 'easy' (Çocuk)
  const migrated = loadDifficultyMapStore(storage, 'easy');
  const easyProg = getDifficultyMapProgress(migrated, 'easy');
  assert.equal(easyProg.highestUnlockedLevel, 12);
  assert.equal(easyProg.map1Completed, true);
  assert.equal(easyProg.map2Unlocked, true);
  assert.equal(getAutomaticMapZone(easyProg), 'map2_village');

  // Legacy key must remain intact (never wiped/deleted)
  assert.ok(storage.getItem(MAP_PROGRESS_STORAGE_KEY));

  // All 4 other difficulties start cleanly at Level 1 / Map 1 (Bataklık)
  for (const other of ['very_easy', 'normal', 'hard', 'master'] as const) {
    const p = getDifficultyMapProgress(migrated, other);
    assert.equal(p.highestUnlockedLevel, 1);
    assert.equal(p.map2Unlocked, false);
    assert.equal(getAutomaticMapZone(p), 'map1_swamp');
    assert.equal(loadDefeatedBossesForDifficulty(other, storage, 'easy').rare, false);
  }
  assert.equal(loadDefeatedBossesForDifficulty('easy', storage, 'easy').rare, true);

  // Sanity check for clean initial store helper
  const fresh = createInitialDifficultyMapStore();
  assert.equal(Object.keys(fresh.byDifficulty).length, 5);
});
