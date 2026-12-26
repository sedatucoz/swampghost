import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HUD_MAX_VISIBLE_HEARTS,
  computeHudHeartsDisplay,
  computeMaxLifeCapacity,
  resolveStartingLivesForLevel,
  createInitialActiveLivesState,
  recordCurrentLivesForDifficulty,
} from './crystalAndShopSystem';
import { DIFFICULTY_ORDER, type DifficultyId } from './difficulty';
import {
  createInitialState,
  getGhostVisualBounds,
  handlePointerTap,
  spawnBossForLevel,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import { createInitialGoldWallet, applyLevelCompletionGold } from './goldEconomy';
import { createLevelCompleteDelayController } from './levelItemGifts';
import { MAX_GAME_LEVEL, MAX_PLAYABLE_RELEASE_LEVEL } from './levels';
import {
  calculateLevelStarsFromEscapes,
  createInitialDifficultyMapStore,
  getDifficultyMapProgress,
  recordLevelCompletionForDifficulty,
  resolveLevelCompletionFlow,
  resolvePostLevelContinueAction,
} from './mapProgress';

function makeSeededRng(seed = 2026): () => number {
  let s = seed % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function playLevelToCompletion(
  state: ReturnType<typeof createInitialState>,
  level: number,
  difficulty: DifficultyId,
  rng: () => number,
  isAdminTest = false
): { completionId: string; completedLevel: number; score: number; xp: number; isBoss: boolean } {
  startGame(state, rng, level, difficulty, isAdminTest);

  if (level % 10 === 0) {
    if (!state.ghosts.some((g) => g.isBoss && !g.caught)) {
      spawnBossForLevel(state, rng);
    }
    let defeated = false;
    for (let safety = 0; safety < 240 && !defeated; safety++) {
      for (let f = 0; f < 4; f++) {
        stepGame(state, 0.05, rng);
      }
      const boss = state.ghosts.find((g) => g.isBoss && !g.caught);
      if (boss) {
        const sp = state.spawnPoints.find((s) => s.id === boss.spawnId)!;
        const b = getGhostVisualBounds(boss, sp, state.swampMesh);
        const res = handlePointerTap(state, b.cx, b.hitCy, rng);
        if (res.bossDefeated) {
          defeated = true;
        }
      }
    }
    assert.equal(defeated, true, `Boss level ${level} must complete via taps`);
    const snap = state.lastCompletedLevelStats;
    assert.ok(snap, `Boss level ${level} must snapshot lastCompletedLevelStats`);
    return {
      completionId: snap.completionId,
      completedLevel: snap.level,
      score: snap.score,
      xp: snap.xp,
      isBoss: true,
    };
  }

  let completed = false;
  for (let safety = 0; safety < 120 && !completed; safety++) {
    if (state.ghosts.filter((g) => !g.caught && !g.ambient).length === 0) {
      spawnRandomGhost(state, rng);
    }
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
  assert.equal(completed, true, `Regular level ${level} must complete via taps`);
  const snap = state.lastCompletedLevelStats;
  assert.ok(snap, `Regular level ${level} must snapshot lastCompletedLevelStats`);
  return {
    completionId: snap.completionId,
    completedLevel: snap.level,
    score: snap.score,
    xp: snap.xp,
    isBoss: false,
  };
}

test('1. resolveLevelCompletionFlow separates modal display from progression persistence across first-time, replay, Boss, and Admin flows', () => {
  // First-time regular level
  const firstClear = resolveLevelCompletionFlow({
    completionId: 'c_first_1',
    completedLevel: 1,
    isBoss: false,
    isAdminTest: false,
    alreadyCompletedBefore: false,
    alreadyProcessedCompletionId: false,
  });
  assert.equal(firstClear.shouldShowModal, true);
  assert.equal(firstClear.shouldPersistProgress, true);
  assert.equal(firstClear.isReplay, false);

  // Replay of already-completed regular level MUST open modal
  const replayClear = resolveLevelCompletionFlow({
    completionId: 'c_replay_1',
    completedLevel: 1,
    isBoss: false,
    isAdminTest: false,
    alreadyCompletedBefore: true,
    alreadyProcessedCompletionId: false,
  });
  assert.equal(replayClear.shouldShowModal, true);
  assert.equal(replayClear.shouldPersistProgress, true);
  assert.equal(replayClear.isReplay, true);

  // Replay of Boss Level 10 and Boss Level 20 MUST open modal
  for (const bossLvl of [10, 20]) {
    const bossReplay = resolveLevelCompletionFlow({
      completionId: `c_boss_${bossLvl}`,
      completedLevel: bossLvl,
      isBoss: true,
      isAdminTest: false,
      alreadyCompletedBefore: true,
      alreadyProcessedCompletionId: false,
    });
    assert.equal(bossReplay.shouldShowModal, true);
    assert.equal(bossReplay.shouldPersistProgress, true);
  }

  // Isolated Admin replay MUST open modal WITHOUT persisting player progression
  const adminReplay = resolveLevelCompletionFlow({
    completionId: 'c_admin_1',
    completedLevel: 1,
    isBoss: false,
    isAdminTest: true,
    alreadyCompletedBefore: true,
    alreadyProcessedCompletionId: false,
  });
  assert.equal(adminReplay.shouldShowModal, true);
  assert.equal(adminReplay.shouldPersistProgress, false);

  // Duplicate completionId for the SAME completion MUST be blocked (no double modal!)
  const dup = resolveLevelCompletionFlow({
    completionId: 'c_replay_1',
    completedLevel: 1,
    isBoss: false,
    isAdminTest: false,
    alreadyCompletedBefore: true,
    alreadyProcessedCompletionId: true,
  });
  assert.equal(dup.duplicateCompletion, true);
  assert.equal(dup.shouldShowModal, false);
  assert.equal(dup.shouldPersistProgress, false);

  // Regular player cannot exceed MAX_PLAYABLE_RELEASE_LEVEL, admin can reach MAX_GAME_LEVEL
  const regularOverCap = resolveLevelCompletionFlow({
    completionId: 'c_over_21',
    completedLevel: MAX_PLAYABLE_RELEASE_LEVEL + 1,
    isBoss: false,
    isAdminTest: false,
    alreadyCompletedBefore: false,
    alreadyProcessedCompletionId: false,
  });
  assert.equal(regularOverCap.shouldShowModal, false);

  const adminHigh = resolveLevelCompletionFlow({
    completionId: 'c_admin_25',
    completedLevel: MAX_GAME_LEVEL,
    isBoss: true,
    isAdminTest: true,
    alreadyCompletedBefore: false,
    alreadyProcessedCompletionId: false,
  });
  assert.equal(adminHigh.shouldShowModal, true);
  assert.equal(adminHigh.shouldPersistProgress, false);
});

test('2. Replaying an already-completed level produces unique completionIds, opens modal strictly once, preserves previous higher stars & highest unlocked level, and grants gold cleanly', () => {
  const rng = makeSeededRng(7777);
  const state = createInitialState(430, 900, 0, 'normal');
  const processedIds = new Set<string>();
  const modalOpens: Array<{ completionId: string; level: number; stars: number }> = [];
  const delayCtrl = createLevelCompleteDelayController<{
    completionId: string;
    level: number;
    stars: number;
  }>(0, {
    setTimeout: (fn) => {
      fn();
      return 1;
    },
    clearTimeout: () => {},
  });

  let mapStore = createInitialDifficultyMapStore();
  let wallet = createInitialGoldWallet(0);

  // Seed progression: Level 1 already cleared with 3★ (bestScore 2800), Level 2 & 3 unlocked/cleared up to Level 4
  const seed1 = recordLevelCompletionForDifficulty(mapStore, 'normal', 1, 2800, 3, {
    escapedCount: 0,
    earnedXp: 400,
  });
  mapStore = seed1.nextStore;
  const seed2 = recordLevelCompletionForDifficulty(mapStore, 'normal', 2, 3100, 3, {
    escapedCount: 1,
    earnedXp: 600,
  });
  mapStore = seed2.nextStore;
  const seed3 = recordLevelCompletionForDifficulty(mapStore, 'normal', 3, 3500, 3, {
    escapedCount: 1,
    earnedXp: 800,
  });
  mapStore = seed3.nextStore;

  assert.equal(getDifficultyMapProgress(mapStore, 'normal').highestUnlockedLevel, 4);
  assert.equal(getDifficultyMapProgress(mapStore, 'normal').completedLevels[1]?.stars, 3);
  assert.equal(getDifficultyMapProgress(mapStore, 'normal').completedLevels[1]?.bestScore, 2800);

  // Now replay Level 1 with worse performance (1★ via escapes) -> modal MUST open once, prior 3★ & Level 4 unlock MUST NOT downgrade
  const replayRun1 = playLevelToCompletion(state, 1, 'normal', rng, false);
  const flow1 = resolveLevelCompletionFlow({
    completionId: replayRun1.completionId,
    completedLevel: replayRun1.completedLevel,
    isBoss: false,
    isAdminTest: false,
    alreadyCompletedBefore: true,
    alreadyProcessedCompletionId: processedIds.has(replayRun1.completionId),
  });
  assert.equal(flow1.shouldShowModal, true);
  assert.equal(flow1.shouldPersistProgress, true);
  processedIds.add(replayRun1.completionId);

  const worseEscapes = 15; // 1 star on normal
  const replayRes = recordLevelCompletionForDifficulty(
    mapStore,
    'normal',
    1,
    500,
    2,
    { escapedCount: worseEscapes, earnedXp: replayRun1.xp }
  );
  mapStore = replayRes.nextStore;
  assert.equal(replayRes.starsEarned, 1);
  // Previously earned 3★, bestScore 2800, and highestUnlockedLevel 4 must NEVER downgrade
  assert.equal(getDifficultyMapProgress(mapStore, 'normal').completedLevels[1]?.stars, 3);
  assert.equal(getDifficultyMapProgress(mapStore, 'normal').completedLevels[1]?.bestScore, 2800);
  assert.equal(getDifficultyMapProgress(mapStore, 'normal').highestUnlockedLevel, 4);

  const gold1 = applyLevelCompletionGold(wallet, {
    completionId: replayRun1.completionId,
    difficulty: 'normal',
    level: 1,
    starsEarned: replayRes.starsEarned,
    gameplayCoins: 12,
    isBoss: false,
  });
  wallet = gold1.wallet;
  assert.ok(gold1.totalAdded > 0, 'Replay completion must compute gold rewards cleanly');

  delayCtrl.schedule(
    replayRun1.completionId,
    { completionId: replayRun1.completionId, level: 1, stars: replayRes.starsEarned },
    (p) => modalOpens.push(p)
  );
  // Attempting to schedule the exact same completionId a second time MUST NOT open modal twice
  const dupSchedule = delayCtrl.schedule(
    replayRun1.completionId,
    { completionId: replayRun1.completionId, level: 1, stars: replayRes.starsEarned },
    (p) => modalOpens.push(p)
  );
  assert.equal(dupSchedule, null);
  assert.equal(modalOpens.length, 1);

  // Replaying Level 1 a SECOND time produces a fresh unique completionId and opens the modal cleanly again
  const replayRun2 = playLevelToCompletion(state, 1, 'normal', rng, false);
  assert.notEqual(replayRun2.completionId, replayRun1.completionId);
  const flow2 = resolveLevelCompletionFlow({
    completionId: replayRun2.completionId,
    completedLevel: replayRun2.completedLevel,
    isBoss: false,
    isAdminTest: false,
    alreadyCompletedBefore: true,
    alreadyProcessedCompletionId: processedIds.has(replayRun2.completionId),
  });
  assert.equal(flow2.shouldShowModal, true);
  processedIds.add(replayRun2.completionId);
  delayCtrl.schedule(
    replayRun2.completionId,
    { completionId: replayRun2.completionId, level: 1, stars: 3 },
    (p) => modalOpens.push(p)
  );
  assert.equal(modalOpens.length, 2);
});

test('3. Boss Level 10 and Level 20 replays still emit unique Boss completion stats and preserve post-level continue transitions', () => {
  const rng = makeSeededRng(9090);
  const state = createInitialState(430, 900, 0, 'easy');

  const boss10First = playLevelToCompletion(state, 10, 'easy', rng, false);
  const boss10Replay = playLevelToCompletion(state, 10, 'easy', rng, false);
  assert.equal(boss10First.isBoss, true);
  assert.equal(boss10Replay.isBoss, true);
  assert.notEqual(boss10First.completionId, boss10Replay.completionId);
  assert.deepEqual(resolvePostLevelContinueAction(10, false), {
    action: 'start_next_level',
    nextLevel: 11,
    zoneId: 'map2_village',
  });

  const boss20Replay = playLevelToCompletion(state, 20, 'easy', rng, false);
  assert.equal(boss20Replay.isBoss, true);
  assert.equal(boss20Replay.completedLevel, 20);
  assert.deepEqual(resolvePostLevelContinueAction(20, false), {
    action: 'open_map',
    zoneId: 'map2_village',
    firstReleaseComplete: true,
  });
});

test('4. HUD Heart display ALWAYS caps visible heart icons at 3 and formats extra lives as +N without altering underlying life logic', () => {
  assert.equal(HUD_MAX_VISIBLE_HEARTS, 3);

  const cases: readonly {
    current: number;
    max: number;
    filled: 0 | 1 | 2 | 3;
    empty: 0 | 1 | 2 | 3;
    overflow: number;
    label: string | null;
  }[] = [
    { current: 0, max: 3, filled: 0, empty: 3, overflow: 0, label: null },
    { current: 1, max: 3, filled: 1, empty: 2, overflow: 0, label: null },
    { current: 2, max: 3, filled: 2, empty: 1, overflow: 0, label: null },
    { current: 3, max: 3, filled: 3, empty: 0, overflow: 0, label: null },
    { current: 4, max: 4, filled: 3, empty: 0, overflow: 1, label: '+1' },
    { current: 5, max: 5, filled: 3, empty: 0, overflow: 2, label: '+2' },
    { current: 7, max: 7, filled: 3, empty: 0, overflow: 4, label: '+4' },
    { current: 8, max: 8, filled: 3, empty: 0, overflow: 5, label: '+5' },
    // Player with 7 max lives who has lost 4 lives (currently at 3 lives): 3 filled hearts, NO +N badge
    { current: 3, max: 7, filled: 3, empty: 0, overflow: 0, label: null },
    // Player with 7 max lives who has lost 5 lives (currently at 2 lives): 2 filled + 1 empty, NO +N badge
    { current: 2, max: 7, filled: 2, empty: 1, overflow: 0, label: null },
  ];

  for (const c of cases) {
    const res = computeHudHeartsDisplay(c.current, c.max);
    assert.equal(res.visibleHeartSlots, 3, 'HUD must NEVER render more than 3 heart icons');
    assert.equal(res.filledHearts, c.filled);
    assert.equal(res.emptyHearts, c.empty);
    assert.equal(res.extraLivesOverflow, c.overflow);
    assert.equal(res.extraLivesLabel, c.label);
  }

  // Verify underlying life capacity & consumption math remain 100% untouched
  assert.equal(computeMaxLifeCapacity(4), 7);
  let livesStore = createInitialActiveLivesState();
  livesStore = recordCurrentLivesForDifficulty(livesStore, 'normal', 6, 7, false);
  assert.equal(
    resolveStartingLivesForLevel(livesStore, 'normal', 7, 'continue_progression'),
    6
  );

  // Verify star/score calculation in background remains untouched across all 5 difficulties
  for (const diff of DIFFICULTY_ORDER) {
    assert.equal(calculateLevelStarsFromEscapes(0, diff), 3);
  }
});
