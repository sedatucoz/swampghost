import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DIFFICULTY_ORDER,
  getComboMultiplierForStreak,
  getDifficultyMultiplier,
  getDifficultyXpTargetMultiplier,
  getMaxEscapedGhosts,
} from './difficulty';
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
  BASE_LEVEL_REQUIRED_XP,
  LEVEL_1_TO_20_EXP_TARGET_MULTIPLIER,
  MAX_GAME_LEVEL,
  MAX_PLAYABLE_RELEASE_LEVEL,
  getBaseLevelRequiredXp,
  getLevelConfig,
  getLevelRequiredXp,
} from './levels';
import {
  calculateLevelStarsFromEscapes,
  canStartLevel,
  getAutomaticMapZone,
  getDifficultyMapProgress,
  getStarEscapeThresholds,
  loadDifficultyMapStore,
  recordLevelCompletionForDifficulty,
  resolvePostLevelContinueAction,
  saveDifficultyMapStore,
  type MapStorageLike,
} from './mapProgress';
import {
  GHOST_BASE_XP,
  calculateBossExpGain,
  calculateGhostExpGain,
} from './rewards';

function previousBaseRequiredXp(level: number): number {
  const n = level - 1;
  const legacyRaw = 80 + n * 55 + n * n * 14;
  const legacyBase =
    level <= 9
      ? Math.round(legacyRaw / 10) * 10
      : level <= 24
      ? Math.round(legacyRaw / 50) * 50
      : Math.round(legacyRaw / 100) * 100;
  return legacyBase * 2;
}

function makeSeededRng(seed = 1337): () => number {
  let s = seed % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function createMemoryStorage(): MapStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

test('1 & 2. All 5 difficulties: Level 1–20 EXP targets are strictly doubled ONCE, Level 21–50 untouched, EXP rewards unchanged', () => {
  assert.equal(LEVEL_1_TO_20_EXP_TARGET_MULTIPLIER, 2);
  assert.equal(BASE_LEVEL_REQUIRED_XP, 320);

  // Verify EVERY level 1..20 across ALL 5 difficulties is strictly 2x previous value (exact integer equality!)
  for (let lvl = 1; lvl <= MAX_PLAYABLE_RELEASE_LEVEL; lvl++) {
    const prevBase = previousBaseRequiredXp(lvl);
    assert.equal(
      getBaseLevelRequiredXp(lvl),
      prevBase * 2,
      `Level ${lvl} base EXP must be strictly 2x previous (${prevBase} -> ${prevBase * 2})`
    );
    for (const diff of DIFFICULTY_ORDER) {
      const mult = getDifficultyXpTargetMultiplier(diff);
      const prevForDiff = Math.round(prevBase * mult);
      const currForDiff = getLevelRequiredXp(lvl, diff);
      assert.equal(
        currForDiff,
        prevForDiff * 2,
        `${diff} Level ${lvl} EXP must be strictly 2x previous (${prevForDiff} -> ${prevForDiff * 2})`
      );
      assert.equal(getLevelConfig(lvl, diff).requiredXp, currForDiff);
    }
  }

  // Spot-check Level 1 exact targets across all 5 difficulties
  assert.equal(getLevelRequiredXp(1, 'very_easy'), 320);
  assert.equal(getLevelRequiredXp(1, 'easy'), 336);
  assert.equal(getLevelRequiredXp(1, 'normal'), 384);
  assert.equal(getLevelRequiredXp(1, 'hard'), 480);
  assert.equal(getLevelRequiredXp(1, 'master'), 640);

  // Verify Level 21–50 EXP targets are 100% UNTOUCHED across all 5 difficulties
  for (let lvl = 21; lvl <= MAX_GAME_LEVEL; lvl++) {
    const prevBase = previousBaseRequiredXp(lvl);
    assert.equal(
      getBaseLevelRequiredXp(lvl),
      prevBase,
      `Level ${lvl} base EXP must NOT change`
    );
    for (const diff of DIFFICULTY_ORDER) {
      const mult = getDifficultyXpTargetMultiplier(diff);
      assert.equal(getLevelRequiredXp(lvl, diff), Math.round(prevBase * mult));
    }
  }

  // Confirm EXP earning rewards, combo multipliers, and difficulty multipliers are 100% UNCHANGED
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
  assert.equal(calculateBossExpGain(10, 'normal', 0).baseXp, 100);
  assert.equal(calculateBossExpGain(20, 'normal', 0).baseXp, 200);
});

test('5 & 6. Escape-ratio 3-star thresholds match exact integer boundaries across all 5 difficulties', () => {
  const expectedBoundaries: Record<
    (typeof DIFFICULTY_ORDER)[number],
    { limit: number; s3Max: number; s2Max: number }
  > = {
    very_easy: { limit: 50, s3Max: 5, s2Max: 15 },
    easy: { limit: 40, s3Max: 4, s2Max: 12 },
    normal: { limit: 20, s3Max: 2, s2Max: 6 },
    hard: { limit: 20, s3Max: 2, s2Max: 6 },
    master: { limit: 10, s3Max: 1, s2Max: 3 },
  };

  for (const diff of DIFFICULTY_ORDER) {
    const exp = expectedBoundaries[diff];
    assert.equal(getMaxEscapedGhosts(diff), exp.limit);
    const t = getStarEscapeThresholds(diff);
    assert.equal(t.escapeLimit, exp.limit);
    assert.equal(t.threeStarMaxEscapes, exp.s3Max);
    assert.equal(t.twoStarMaxEscapes, exp.s2Max);

    // 3 stars: 0..s3Max
    for (let e = 0; e <= exp.s3Max; e++) {
      assert.equal(calculateLevelStarsFromEscapes(e, diff), 3, `${diff} ${e} escapes -> 3★`);
    }
    // 2 stars: (s3Max+1)..s2Max
    for (let e = exp.s3Max + 1; e <= exp.s2Max; e++) {
      assert.equal(calculateLevelStarsFromEscapes(e, diff), 2, `${diff} ${e} escapes -> 2★`);
    }
    // 1 star: (s2Max+1)..limit+10 (still completed level)
    for (let e = exp.s2Max + 1; e <= exp.limit + 5; e++) {
      assert.equal(calculateLevelStarsFromEscapes(e, diff), 1, `${diff} ${e} escapes -> 1★`);
    }
  }
});

test('3, 4 & 11. Engine snapshots real level score, gold, EXP, and escaped count on regular Level & Boss (L10 & L20) completions across all 5 difficulties', () => {
  for (const diff of DIFFICULTY_ORDER) {
    const rng = makeSeededRng(4242);
    const state = createInitialState(430, 900, 0, diff);
    startGame(state, rng, 1, diff, false);

    // Collect a real gold drop (+10 coins)
    const goldDrop = spawnDropItem(state, 'gold', 210, 620, 10, 501);
    const dropTap = handlePointerTap(state, goldDrop.x, goldDrop.y, rng);
    assert.equal(dropTap.collectedDrop?.kind, 'gold');
    assert.equal(state.levelEarnedCoins, 10);

    // Catch real ghosts until Level 1 completes
    let completed = false;
    for (let safety = 0; safety < 80 && !completed; safety++) {
      if (state.ghosts.filter((g) => !g.caught && !g.ambient).length === 0) {
        spawnRandomGhost(state, rng);
      }
      // Advance so ghosts emerge & become tappable
      for (let f = 0; f < 16; f++) {
        stepGame(state, 0.08, rng);
      }
      const target = state.ghosts.find((g) => !g.caught && !g.ambient && g.emergeProgress > 0.35);
      if (target) {
        const sp = state.spawnPoints.find((s) => s.id === target.spawnId)!;
        const b = getGhostVisualBounds(target, sp, state.swampMesh);
        const res = handlePointerTap(state, b.cx, b.hitCy, rng);
        if (res.leveledUpTo) {
          completed = true;
        }
      }
    }

    assert.equal(completed, true, `${diff} Level 1 must complete cleanly via real catches`);
    const snap = state.lastCompletedLevelStats;
    assert.ok(snap, `${diff} must snapshot lastCompletedLevelStats`);
    assert.equal(snap.difficulty, diff);
    assert.equal(snap.level, 1);
    assert.equal(snap.isBoss, false);
    assert.ok(snap.score > 0, `${diff} real score must be > 0`);
    assert.ok(snap.coins >= 10, `${diff} real coins must include collected gold`);
    assert.ok(
      snap.xp >= getLevelRequiredXp(1, diff),
      `${diff} real earned EXP (${snap.xp}) must reach doubled L1 target (${getLevelRequiredXp(1, diff)})`
    );
    assert.equal(snap.escapeLimit, getMaxEscapedGhosts(diff));
  }

  // Boss Level 10 & Level 20 completion snapshots
  for (const bossLvl of [10, 20] as const) {
    const rng = makeSeededRng(777);
    const state = createInitialState(430, 900, 0, 'normal');
    startGame(state, rng, bossLvl, 'normal', false);
    if (!state.ghosts.some((g) => g.isBoss)) {
      spawnBossForLevel(state, rng);
    }
    for (let f = 0; f < 30; f++) stepGame(state, 0.05, rng);

    const boss = state.ghosts.find((g) => g.isBoss && g.boss)!;
    assert.ok(boss?.boss);
    // Reduce Boss HP to 1 and deliver final lethal tap
    boss.boss.hp = 1;
    const sp = state.spawnPoints.find((s) => s.id === boss.spawnId)!;
    const b = getGhostVisualBounds(boss, sp, state.swampMesh);
    const kill = handlePointerTap(state, b.cx, b.hitCy, rng);
    assert.equal(kill.bossDefeated, true);

    const snap = state.lastCompletedLevelStats;
    assert.ok(snap, `Level ${bossLvl} Boss defeat must populate lastCompletedLevelStats`);
    assert.equal(snap.level, bossLvl);
    assert.equal(snap.isBoss, true);
    assert.ok(snap.score > 0 && snap.rewardPoints > 0);
    assert.ok(snap.xp > 0);
    assert.equal(snap.escapeLimit, 20);
  }
});

test('7, 9, 10, 11, 12 & 13. Per-difficulty stars, EXP, replay non-downgrade, idempotent Boss rewards, and reload persistence never leak between difficulties', () => {
  const storage = createMemoryStorage();
  let store = loadDifficultyMapStore(storage, 'normal');

  // Complete Level 1 on Ergen (limit 30) with 12 escapes -> 1 star
  const run1 = recordLevelCompletionForDifficulty(store, 'normal', 1, 500, 3, {
    escapedCount: 12,
    earnedXp: 390,
  });
  store = run1.nextStore;
  assert.equal(run1.starsEarned, 1);
  assert.equal(getDifficultyMapProgress(store, 'normal').completedLevels[1]?.stars, 1);
  assert.equal(getDifficultyMapProgress(store, 'normal').highestUnlockedLevel, 2);
  assert.equal(getDifficultyMapProgress(store, 'normal').totalXp, 390);

  // Replay Level 1 on Ergen with 2 escapes -> upgrades to 3 stars!
  const run2 = recordLevelCompletionForDifficulty(store, 'normal', 1, 900, 3, {
    escapedCount: 2,
    earnedXp: 400,
  });
  store = run2.nextStore;
  assert.equal(run2.starsEarned, 3);
  assert.equal(getDifficultyMapProgress(store, 'normal').completedLevels[1]?.stars, 3);
  assert.equal(getDifficultyMapProgress(store, 'normal').completedLevels[1]?.bestScore, 900);

  // Replay Level 1 again on Ergen with 15 escapes (1 star) -> MUST NOT lower saved 3 stars!
  const run3 = recordLevelCompletionForDifficulty(store, 'normal', 1, 400, 2, {
    escapedCount: 15,
    earnedXp: 384,
  });
  store = run3.nextStore;
  assert.equal(run3.starsEarned, 1);
  assert.equal(getDifficultyMapProgress(store, 'normal').completedLevels[1]?.stars, 3);
  assert.equal(getDifficultyMapProgress(store, 'normal').completedLevels[1]?.bestScore, 900);

  // Complete Levels 2..10 (including Boss 10) on Usta ONLY
  for (let lvl = 1; lvl <= 10; lvl++) {
    const r = recordLevelCompletionForDifficulty(store, 'master', lvl, lvl * 600, 3, {
      escapedCount: lvl === 10 ? 1 : 0, // 1/10 on Usta = 3★
      earnedXp: 700,
    });
    store = r.nextStore;
    if (lvl === 10) {
      assert.equal(r.starsEarned, 3);
      assert.equal(r.newlyUnlockedMap2, true);
      assert.equal(r.bossMapRewardFirstTime, true);
    }
  }
  // Replaying Level 10 Boss on Usta MUST NOT grant Boss map reward twice
  const boss10Replay = recordLevelCompletionForDifficulty(store, 'master', 10, 9999, 3, {
    escapedCount: 0,
    earnedXp: 700,
  });
  store = boss10Replay.nextStore;
  assert.equal(boss10Replay.newlyUnlockedMap2, false);
  assert.equal(boss10Replay.bossMapRewardFirstTime, false);

  // Complete Level 20 Boss on Usta -> completes First Release without unlocking Level 21
  for (let lvl = 11; lvl <= 20; lvl++) {
    const r = recordLevelCompletionForDifficulty(store, 'master', lvl, lvl * 800, 3, {
      escapedCount: 3, // 3/10 on Usta = 2★
      earnedXp: 1000,
    });
    store = r.nextStore;
    if (lvl === 20) {
      assert.equal(r.starsEarned, 2);
      assert.equal(r.newlyCompletedMap2, true);
      assert.equal(r.bossMapRewardFirstTime, true);
    }
  }
  const boss20Replay = recordLevelCompletionForDifficulty(store, 'master', 20, 18000, 3, {
    escapedCount: 1, // improves to 3★
    earnedXp: 1000,
  });
  store = boss20Replay.nextStore;
  assert.equal(boss20Replay.newlyCompletedMap2, false);
  assert.equal(boss20Replay.bossMapRewardFirstTime, false);
  assert.equal(getDifficultyMapProgress(store, 'master').completedLevels[20]?.stars, 3);
  assert.equal(canStartLevel(getDifficultyMapProgress(store, 'master'), 21, false), false);

  // Verify ZERO leakage to Bebek, Çocuk, Yetişkin, or Ergen
  for (const untouched of ['very_easy', 'easy', 'hard'] as const) {
    const p = getDifficultyMapProgress(store, untouched);
    assert.equal(p.highestUnlockedLevel, 1);
    assert.equal(p.totalXp, 0);
    assert.equal(p.map2Unlocked, false);
    assert.equal(Object.keys(p.completedLevels).length, 0);
    assert.equal(getAutomaticMapZone(p), 'map1_swamp');
  }
  const ergen = getDifficultyMapProgress(store, 'normal');
  assert.equal(ergen.highestUnlockedLevel, 2);
  assert.equal(ergen.map2Unlocked, false);
  assert.equal(ergen.completedLevels[1]?.stars, 3);

  // Save & reload persistence check across all 5 difficulties
  assert.equal(saveDifficultyMapStore(store, storage), true);
  const reloaded = loadDifficultyMapStore(storage, 'normal');
  assert.equal(getDifficultyMapProgress(reloaded, 'master').map2Completed, true);
  assert.equal(getDifficultyMapProgress(reloaded, 'master').completedLevels[20]?.stars, 3);
  assert.equal(getDifficultyMapProgress(reloaded, 'normal').completedLevels[1]?.stars, 3);
  assert.equal(getDifficultyMapProgress(reloaded, 'normal').totalXp, 390 + 400 + 384);
  assert.equal(getDifficultyMapProgress(reloaded, 'very_easy').highestUnlockedLevel, 1);
});

test('Stage 2 DEVAM transition: Levels 1–19 (including L10 Boss -> L11) auto-start next level; Level 20 Boss completes First Release and never starts Level 21 for regular players', () => {
  // Levels 1–9 -> auto-advance to 2–10 within Map 1
  for (let lvl = 1; lvl <= 9; lvl++) {
    const decision = resolvePostLevelContinueAction(lvl, false);
    assert.deepEqual(decision, {
      action: 'start_next_level',
      nextLevel: lvl + 1,
      zoneId: 'map1_swamp',
    });
  }

  // Level 10 Boss -> auto-advance straight to Level 11 (Map 2 · Gizemli Köy)
  assert.deepEqual(resolvePostLevelContinueAction(10, false), {
    action: 'start_next_level',
    nextLevel: 11,
    zoneId: 'map2_village',
  });

  // Levels 11–19 -> auto-advance to 12–20 within Map 2
  for (let lvl = 11; lvl <= 19; lvl++) {
    const decision = resolvePostLevelContinueAction(lvl, false);
    assert.deepEqual(decision, {
      action: 'start_next_level',
      nextLevel: lvl + 1,
      zoneId: 'map2_village',
    });
  }

  // Level 20 Boss -> First Release Complete; MUST NOT advance to Level 21
  assert.deepEqual(resolvePostLevelContinueAction(20, false), {
    action: 'open_map',
    zoneId: 'map2_village',
    firstReleaseComplete: true,
  });

  // Admin Test Mode retains full Level 21–50 reachability
  assert.deepEqual(resolvePostLevelContinueAction(20, true), {
    action: 'start_next_level',
    nextLevel: 21,
    zoneId: 'map2_village',
  });
  assert.deepEqual(resolvePostLevelContinueAction(50, true), {
    action: 'open_map',
    zoneId: 'map2_village',
    firstReleaseComplete: true,
  });
});

test('Stage 4B & 4D. Exact combo tiers (0-4:x1..20+:x5), kill-only increments, empty-tap & Trickster fakeout immunity, real escape reset, and Game Over awards 0 stars', () => {
  // Exact combo tier boundaries
  for (let s = 0; s <= 4; s++) assert.equal(getComboMultiplierForStreak(s), 1);
  for (let s = 5; s <= 9; s++) assert.equal(getComboMultiplierForStreak(s), 2);
  for (let s = 10; s <= 14; s++) assert.equal(getComboMultiplierForStreak(s), 3);
  for (let s = 15; s <= 19; s++) assert.equal(getComboMultiplierForStreak(s), 4);
  for (let s = 20; s <= 35; s++) assert.equal(getComboMultiplierForStreak(s), 5);

  const rng = makeSeededRng(8888);
  const state = createInitialState(430, 900, 0, 'normal');
  startGame(state, rng, 5, 'normal', false);
  state.ghosts = [];
  state.spawnPoints = [];
  state.streak = 6; // x2 active

  // 1) Empty-space tap MUST NOT break combo
  const emptyTap = handlePointerTap(state, 35, 820, rng);
  assert.equal(emptyTap.hit, false);
  assert.equal(state.streak, 6, 'Empty-space tap must NEVER reset combo');

  // 2) Multi-tap ghost (fat = 3 hits): partial taps 1 & 2 MUST NOT increment combo; tap 3 catches & increments +1
  const fat = spawnRandomGhost(state, rng, false, 'fat', 'emerge')!;
  fat.lifecycle = 'hovering';
  fat.emergeProgress = 1;
  fat.phaseTime = 0;
  fat.phaseDuration = 5;
  const fatSp = state.spawnPoints.find((sp) => sp.id === fat.spawnId)!;
  const fatBounds = getGhostVisualBounds(fat, fatSp, state.swampMesh);

  const h1 = handlePointerTap(state, fatBounds.cx, fatBounds.hitCy, rng);
  assert.equal(h1.partialHit, true);
  assert.equal(state.streak, 6, 'Partial hit 1/3 must NOT increment combo');

  const h2 = handlePointerTap(state, fatBounds.cx, fatBounds.hitCy, rng);
  assert.equal(h2.partialHit, true);
  assert.equal(state.streak, 6, 'Partial hit 2/3 must NOT increment combo');

  const h3 = handlePointerTap(state, fatBounds.cx, fatBounds.hitCy, rng);
  assert.equal(h3.hit, true);
  assert.equal(h3.partialHit, undefined);
  assert.equal(state.streak, 7, 'Final catch 3/3 must increment combo by +1');

  // 3) Trickster Ghost Stage-1 fakeout MUST NOT count as escape or break combo
  startGame(state, rng, 14, 'normal', false);
  state.ghosts = [];
  state.spawnPoints = [];
  state.streak = 10; // x3 active
  const prank = spawnRandomGhost(state, rng, false, 'prankster', 'emerge')!;
  prank.lifecycle = 'hovering';
  prank.prankStage = 'first_tease';
  prank.emergeProgress = 1;
  prank.phaseTime = 0;
  prank.phaseDuration = 2;
  const prankSp = state.spawnPoints.find((sp) => sp.id === prank.spawnId)!;
  const prankBounds = getGhostVisualBounds(prank, prankSp, state.swampMesh);
  const fakeTap = handlePointerTap(state, prankBounds.cx, prankBounds.hitCy, rng);
  assert.equal(fakeTap.prankFakeout, true);
  assert.equal(state.streak, 10, 'Trickster Stage-1 fakeout must NOT break combo');
  assert.equal(state.missedCount, 0, 'Trickster Stage-1 fakeout must NOT count as escape');

  // Step through fake_sink -> real emergence (must remain 0 misses & streak=10)
  for (let i = 0; i < 20; i++) stepGame(state, 0.04, rng);
  assert.equal(state.missedCount, 0, 'Trickster fake_sink must NOT count as escape');
  assert.equal(state.streak, 10, 'Trickster fake_sink must NOT break combo');

  // 4) Real ghost escape MUST break combo
  state.ghosts = [];
  state.spawnPoints = [];
  const normal = spawnRandomGhost(state, rng, false, 'scholar', 'emerge')!;
  normal.lifecycle = 'sinking';
  normal.phaseTime = 0.99;
  normal.phaseDuration = 1.0;
  stepGame(state, 0.05, rng);
  assert.equal(state.missedCount, 1, 'Real ghost sink must increment missedCount by 1');
  assert.equal(state.streak, 0, 'Real ghost escape must break combo');

  // 5) Game Over NEVER populates lastCompletedLevelStats or awards stars
  const goState = createInitialState(430, 900, 0, 'master');
  startGame(goState, rng, 1, 'master', false);
  goState.ghosts = [];
  goState.spawnPoints = [];
  goState.lives = 1;
  goState.missedCount = 9; // 10th escape on Usta ends last heart -> Game Over
  const dyingRunGhost = spawnRandomGhost(goState, rng, false, 'normal', 'emerge')!;
  dyingRunGhost.lifecycle = 'sinking';
  dyingRunGhost.phaseTime = 0.99;
  dyingRunGhost.phaseDuration = 1.0;
  stepGame(goState, 0.05, rng);
  assert.equal(goState.phase, 'gameover');
  assert.equal(goState.lastCompletedLevelStats, null, 'Game Over must NEVER record level completion or stars');
});

