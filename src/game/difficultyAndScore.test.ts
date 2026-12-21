import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateBossDefeatReward } from './boss';
import { CHARACTER_REGISTRY } from './characters';
import {
  calculateFinalGhostScore,
  DEFAULT_DIFFICULTY,
  DIFFICULTY_ORDER,
  DIFFICULTY_PROFILES,
  type DifficultyId,
  getDifficultyMultiplier,
  getDifficultyProfile,
} from './difficulty';
import {
  createInitialState,
  finishRound,
  getGhostVisualBounds,
  getHudSnapshot,
  handlePointerTap,
  pauseGame,
  resumeGame,
  setGameDifficulty,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import { getLevelConfig, LEVEL_TRANSITION_DURATION } from './levels';
import { normalizeUsernameKey, validateUsername } from './username';
import { ScoreSessionRegistry } from '../server/scoreValidator';
import {
  enqueuePendingScore,
  readPendingQueue,
  removePendingScore,
  type StorageLike,
} from '../services/offlineQueue';

test('default difficulty is NORMAL (normal) with x1.5, 3-tier display names, preserved DB collections, and distinct curves', () => {
  assert.equal(DEFAULT_DIFFICULTY, 'normal');
  assert.deepEqual([...DIFFICULTY_ORDER], ['very_easy', 'easy', 'normal', 'hard', 'master']);

  // Verify 3-tier display names & preserved internal collection names for existing online records
  assert.equal(DIFFICULTY_PROFILES.very_easy.label, 'KOLAY');
  assert.equal(DIFFICULTY_PROFILES.easy.label, 'KOLAY');
  assert.equal(DIFFICULTY_PROFILES.normal.label, 'NORMAL');
  assert.equal(DIFFICULTY_PROFILES.hard.label, 'NORMAL');
  assert.equal(DIFFICULTY_PROFILES.master.label, 'USTA');

  assert.equal(DIFFICULTY_PROFILES.very_easy.leaderboardTitle, 'Kolay Sıralaması');
  assert.equal(DIFFICULTY_PROFILES.easy.leaderboardTitle, 'Kolay Sıralaması');
  assert.equal(DIFFICULTY_PROFILES.normal.leaderboardTitle, 'Normal Sıralaması');
  assert.equal(DIFFICULTY_PROFILES.hard.leaderboardTitle, 'Normal Sıralaması');
  assert.equal(DIFFICULTY_PROFILES.master.leaderboardTitle, 'Usta Sıralaması');

  assert.equal(DIFFICULTY_PROFILES.very_easy.collectionName, 'scores_very_easy');
  assert.equal(DIFFICULTY_PROFILES.easy.collectionName, 'scores_easy');
  assert.equal(DIFFICULTY_PROFILES.normal.collectionName, 'scores_normal');
  assert.equal(DIFFICULTY_PROFILES.hard.collectionName, 'scores_hard');
  assert.equal(DIFFICULTY_PROFILES.master.collectionName, 'scores_master');

  assert.equal(getDifficultyMultiplier('very_easy'), 1.0);
  assert.equal(getDifficultyMultiplier('easy'), 1.25);
  assert.equal(getDifficultyMultiplier('normal'), 1.5);
  assert.equal(getDifficultyMultiplier('hard'), 2.0);
  assert.equal(getDifficultyMultiplier('master'), 3.0);

  // Verify strictly tightening spawn intervals, hover durations, ramp rates, and rising concurrency across the 5 difficulties
  for (let i = 0; i < DIFFICULTY_ORDER.length - 1; i++) {
    const easier = DIFFICULTY_PROFILES[DIFFICULTY_ORDER[i]];
    const harder = DIFFICULTY_PROFILES[DIFFICULTY_ORDER[i + 1]];
    assert.ok(easier.spawnIntervalRange[0] > harder.spawnIntervalRange[0]);
    assert.ok(easier.hoverDurationRange[0] > harder.hoverDurationRange[0]);
    assert.ok(easier.concurrentRange[1] < harder.concurrentRange[1]);
    assert.ok(easier.levelRampRate < harder.levelRampRate);
    assert.ok(easier.multiplier < harder.multiplier);
    assert.ok(easier.description.length > 10);
  }
});

test('base ghost points and centralized integer-rounded difficulty + combo multiplier scoring', () => {
  assert.equal(CHARACTER_REGISTRY.normal.points, 10);
  assert.equal(CHARACTER_REGISTRY.small.points, 15);
  assert.equal(CHARACTER_REGISTRY.approacher.points, 20);
  assert.equal(CHARACTER_REGISTRY.tall.points, 25);
  assert.equal(CHARACTER_REGISTRY.fat.points, 40);
  assert.equal(CHARACTER_REGISTRY.rare.points, 100);

  // Prompt reference table: Normal Ghost (10 base, 1x combo)
  assert.equal(calculateFinalGhostScore(10, 'very_easy', 1), 10);
  assert.equal(calculateFinalGhostScore(10, 'easy', 1), 13); // 12.5 -> 13 integer rounded
  assert.equal(calculateFinalGhostScore(10, 'normal', 1), 15);
  assert.equal(calculateFinalGhostScore(10, 'hard', 1), 20);
  assert.equal(calculateFinalGhostScore(10, 'master', 1), 30);

  // Prompt reference table: Fat Ghost (40 base, 1x combo)
  assert.equal(calculateFinalGhostScore(40, 'very_easy', 1), 40);
  assert.equal(calculateFinalGhostScore(40, 'easy', 1), 50);
  assert.equal(calculateFinalGhostScore(40, 'normal', 1), 60);
  assert.equal(calculateFinalGhostScore(40, 'hard', 1), 80);
  assert.equal(calculateFinalGhostScore(40, 'master', 1), 120);

  // Combo stacking: 0-4 -> x1, 5-9 -> x2, 10-14 -> x3, 15-19 -> x4, 20+ -> x5 (always integer)
  assert.equal(calculateFinalGhostScore(25, 'easy', 4), Math.round(25 * 1.25 * 1)); // 31
  assert.equal(calculateFinalGhostScore(25, 'easy', 5), Math.round(25 * 1.25 * 2)); // 63
  assert.equal(calculateFinalGhostScore(15, 'easy', 10), Math.round(15 * 1.25 * 3)); // 56
  assert.equal(calculateFinalGhostScore(20, 'normal', 15), Math.round(20 * 1.5 * 4)); // 120
  assert.equal(calculateFinalGhostScore(40, 'master', 20), 600);

  // Boss reward uses the same centralized multiplier math
  assert.equal(calculateBossDefeatReward(10, 1, 'very_easy'), 100);
  assert.equal(calculateBossDefeatReward(10, 1, 'easy'), 125);
  assert.equal(calculateBossDefeatReward(10, 1, 'master'), 300);

  // Zero fractional scores across all ghost types, difficulties, and streaks
  const baseScores = [10, 15, 20, 25, 30, 35, 40, 60, 100];
  for (const diff of DIFFICULTY_ORDER) {
    for (const base of baseScores) {
      for (const streak of [0, 4, 5, 10, 15, 20]) {
        const result = calculateFinalGhostScore(base, diff, streak);
        assert.equal(Number.isInteger(result), true);
      }
    }
  }
});

test('multi-tap ghosts award points ONLY on the final tap and never double-award', () => {
  const state = createInitialState(1280, 720, 0, 'hard');
  startGame(state, () => 0.5, 1, 'hard');
  // Clear initial scheduled spawns and manually spawn a 3-hit Fat Ghost
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  state.spawnCooldown = 999;
  const fat = spawnRandomGhost(state, () => 0.5, false, 'fat', 'emerge');
  assert.ok(fat);
  assert.equal(fat.maxHp, 3);

  // Advance until hovering so it is cleanly tappable
  fat.lifecycle = 'hovering';
  fat.emergeProgress = 1;
  fat.phaseTime = 0.2;

  const spawn = state.spawnPoints.find((s) => s.id === fat.spawnId);
  assert.ok(spawn);
  const bounds = getGhostVisualBounds(fat, spawn, state.swampMesh);

  // Tap 1: damaged (hp 3 -> 2), 0 points
  const r1 = handlePointerTap(state, bounds.cx, bounds.hitCy);
  assert.equal(r1.hit, true);
  assert.equal(fat.hp, 2);
  assert.equal(fat.caught, false);
  assert.equal(state.score, 0);

  // Tap 2: damaged (hp 2 -> 1), still 0 points
  const r2 = handlePointerTap(state, bounds.cx, bounds.hitCy);
  assert.equal(r2.hit, true);
  assert.equal(fat.hp, 1);
  assert.equal(fat.caught, false);
  assert.equal(state.score, 0);

  // Tap 3 (final): caught, awards 40 * 2.0 (hard) * 1 (streak 1) = 80
  const r3 = handlePointerTap(state, bounds.cx, bounds.hitCy);
  assert.equal(r3.hit, true);
  assert.equal(fat.caught, true);
  assert.equal(state.score, 80);
  assert.equal(state.caughtCount, 1);

  // Tap 4 immediately while dying: must NOT award points again
  const r4 = handlePointerTap(state, bounds.cx, bounds.hitCy);
  assert.equal(r4.hit, false);
  assert.equal(state.score, 80);
  assert.equal(state.caughtCount, 1);
});

test('difficulty is locked during playing and paused states, editable on title and gameover', () => {
  const state = createInitialState(1280, 720);
  assert.equal(state.difficulty, 'easy');

  // Editable on title
  assert.equal(setGameDifficulty(state, 'master'), true);
  assert.equal(state.difficulty, 'master');
  assert.equal(getHudSnapshot(state).difficultyMultiplier, 3.0);

  // Locked while playing
  startGame(state, () => 0.4, 1);
  assert.equal(setGameDifficulty(state, 'very_easy'), false);
  assert.equal(state.difficulty, 'master');

  // Locked while paused
  pauseGame(state);
  assert.equal(setGameDifficulty(state, 'normal'), false);
  assert.equal(state.difficulty, 'master');

  resumeGame(state);
  stepGame(state, 0.05, () => 0.4);
  finishRound(state);
  assert.equal(state.phase, 'gameover');
  assert.equal(state.summary?.difficulty, 'master');
  assert.equal(state.summary?.difficultyMultiplier, 3.0);

  // Editable again on gameover
  assert.equal(setGameDifficulty(state, 'normal'), true);
  assert.equal(state.difficulty, 'normal');
});

test('All 5 difficulties start slow at Level 1 and noticeably ramp every level through L25+ with zero cliff at L7 and short transition', () => {
  assert.ok(
    LEVEL_TRANSITION_DURATION >= 0.8 && LEVEL_TRANSITION_DURATION <= 1.2,
    `LEVEL_TRANSITION_DURATION (${LEVEL_TRANSITION_DURATION}s) must be within 0.8-1.2s`
  );

  for (const difficulty of DIFFICULTY_ORDER) {
    const profile = getDifficultyProfile(difficulty);
    const l1 = getLevelConfig(1, difficulty);
    const l2 = getLevelConfig(2, difficulty);
    const l3 = getLevelConfig(3, difficulty);
    const l5 = getLevelConfig(5, difficulty);
    const l6 = getLevelConfig(6, difficulty);
    const l7 = getLevelConfig(7, difficulty);
    const l8 = getLevelConfig(8, difficulty);
    const l15 = getLevelConfig(15, difficulty);
    const l20 = getLevelConfig(20, difficulty);
    const l25 = getLevelConfig(25, difficulty);

    // Every difficulty starts genuinely slow & approachable at Level 1
    assert.ok(l1.spawnInterval >= 2.0, `${difficulty} L1 spawnInterval=${l1.spawnInterval} should start slow`);
    assert.ok(l1.baseHoverDuration >= 2.5, `${difficulty} L1 hover=${l1.baseHoverDuration} should start generous`);
    assert.ok(l1.maxConcurrent <= 2, `${difficulty} L1 maxConcurrent=${l1.maxConcurrent} should stay sparse`);

    // Noticeable monotonic progression every single level from L1 -> L2 -> L3 -> ... -> L20 -> L25
    const seq = [l1, l2, l3, l5, l6, l7, l8, l15, l20, l25];
    for (let i = 0; i < seq.length - 1; i++) {
      const curr = seq[i];
      const next = seq[i + 1];
      assert.ok(
        next.spawnInterval < curr.spawnInterval,
        `${difficulty}: L${next.level} spawnInterval (${next.spawnInterval}) must be faster than L${curr.level} (${curr.spawnInterval})`
      );
      assert.ok(
        next.baseHoverDuration < curr.baseHoverDuration,
        `${difficulty}: L${next.level} hover must tighten vs L${curr.level}`
      );
      assert.ok(
        next.movementSpeedMultiplier > curr.movementSpeedMultiplier,
        `${difficulty}: L${next.level} speed must increase vs L${curr.level}`
      );
      assert.ok(
        next.approachDuration < curr.approachDuration,
        `${difficulty}: L${next.level} approachDuration must accelerate vs L${curr.level}`
      );
      assert.ok(
        next.riseDuration < curr.riseDuration,
        `${difficulty}: L${next.level} riseDuration must accelerate vs L${curr.level}`
      );
      assert.ok(
        next.maxConcurrent >= curr.maxConcurrent,
        `${difficulty}: L${next.level} maxConcurrent must never decrease`
      );
    }

    // Playable safe floors preserved even at deep levels (L25+)
    assert.ok(l25.spawnInterval >= profile.spawnIntervalFloor);
    assert.ok(l25.baseHoverDuration >= profile.hoverDurationFloor);
    assert.ok(l25.approachDuration >= profile.approachDurationFloor);
    assert.ok(l25.movementSpeedMultiplier <= profile.movementSpeedMax);
    assert.ok(l25.maxConcurrent <= profile.concurrentRange[1]);

    // Step L6->L7 must NOT jump faster than step L5->L6 (zero sudden cliff!)
    const spawnDrop56 = l5.spawnInterval - l6.spawnInterval;
    const spawnDrop67 = l6.spawnInterval - l7.spawnInterval;
    assert.ok(
      spawnDrop67 <= spawnDrop56 * 1.05,
      `${difficulty}: L6->L7 spawn drop (${spawnDrop67}) exceeded L5->L6 (${spawnDrop56})`
    );

    const hoverDrop56 = l5.baseHoverDuration - l6.baseHoverDuration;
    const hoverDrop67 = l6.baseHoverDuration - l7.baseHoverDuration;
    assert.ok(
      hoverDrop67 <= hoverDrop56 * 1.05,
      `${difficulty}: L6->L7 hover drop (${hoverDrop67}) exceeded L5->L6 (${hoverDrop56})`
    );

    const speedStep56 = l6.movementSpeedMultiplier - l5.movementSpeedMultiplier;
    const speedStep67 = l7.movementSpeedMultiplier - l6.movementSpeedMultiplier;
    assert.ok(
      speedStep67 <= speedStep56 * 1.05,
      `${difficulty}: L6->L7 speed jump (${speedStep67}) exceeded L5->L6 (${speedStep56})`
    );

    // Concurrent count never spikes by more than +1 between adjacent levels
    assert.ok(l7.maxConcurrent - l6.maxConcurrent <= 1);
    // Required points growth from L6->L7 is smooth (< 1.4x)
    assert.ok(l7.requiredPoints / l6.requiredPoints < 1.4);
  }
});

test('ScoreSessionRegistry enforces HMAC signature, difficulty match, anti-duplicate, and anti-cheat bounds', () => {
  const registry = new ScoreSessionRegistry('test_secret_key_for_swamp_ghost_12345');
  const t0 = 1_700_000_000_000;

  const started = registry.startSession('hard', t0);
  assert.equal(started.ok, true);
  if (!started.ok) return;

  const { sessionId, sessionToken } = started.session;

  // 1. Tampered token rejected (403)
  const badSig = registry.validateSubmission(
    {
      sessionId,
      sessionToken: '0'.repeat(64),
      difficulty: 'hard',
      score: 200,
      levelReached: 2,
      maxCombo: 4,
      caughtCount: 8,
      durationSec: 20,
    },
    t0 + 25_000
  );
  assert.equal(badSig.ok, false);
  assert.equal(badSig.status, 403);
  assert.equal(badSig.code, 'INVALID_SIGNATURE');

  // 2. Wrong difficulty rejected (400)
  const wrongDiff = registry.validateSubmission(
    {
      sessionId,
      sessionToken,
      difficulty: 'master',
      score: 200,
      levelReached: 2,
      maxCombo: 4,
      caughtCount: 8,
      durationSec: 20,
    },
    t0 + 25_000
  );
  assert.equal(wrongDiff.ok, false);
  assert.equal(wrongDiff.code, 'DIFFICULTY_MISMATCH');

  // 3. Impossible score rejected (400)
  const impossibleScore = registry.validateSubmission(
    {
      sessionId,
      sessionToken,
      difficulty: 'hard',
      score: 999_999,
      levelReached: 2,
      maxCombo: 4,
      caughtCount: 5,
      durationSec: 20,
    },
    t0 + 25_000
  );
  assert.equal(impossibleScore.ok, false);
  assert.equal(impossibleScore.code, 'UNREALISTIC_SCORE');

  // 4. Legitimate submission succeeds with signed receipt
  const valid = registry.validateSubmission(
    {
      sessionId,
      sessionToken,
      difficulty: 'hard',
      score: 640,
      levelReached: 3,
      maxCombo: 6,
      caughtCount: 16,
      durationSec: 24,
    },
    t0 + 26_000
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.status, 200);
  assert.ok(valid.validated?.serverReceipt && valid.validated.serverReceipt.length === 64);

  // 5. Duplicate replay of same sessionId is rejected (409)
  const duplicate = registry.validateSubmission(
    {
      sessionId,
      sessionToken,
      difficulty: 'hard',
      score: 640,
      levelReached: 3,
      maxCombo: 6,
      caughtCount: 16,
      durationSec: 24,
    },
    t0 + 27_000
  );
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.code, 'DUPLICATE_SESSION');

  // 6. Offline-queued valid session succeeds once and blocks duplicate replay
  const offlineId = 'offline_17000001_abcd1234';
  const offOk = registry.validateSubmission(
    {
      sessionId: offlineId,
      difficulty: 'normal',
      score: 300,
      levelReached: 2,
      maxCombo: 5,
      caughtCount: 10,
      durationSec: 30,
      offlineQueued: true,
    },
    t0 + 60_000
  );
  assert.equal(offOk.ok, true);
  const offDup = registry.validateSubmission(
    {
      sessionId: offlineId,
      difficulty: 'normal',
      score: 300,
      levelReached: 2,
      maxCombo: 5,
      caughtCount: 10,
      durationSec: 30,
      offlineQueued: true,
    },
    t0 + 65_000
  );
  assert.equal(offDup.ok, false);
  assert.equal(offDup.status, 409);
});

test('username validation supports Turkish names, normalizes lookalikes, and blocks profanity', () => {
  const okTr = validateUsername('Gölge Avcısı');
  assert.equal(okTr.valid, true);
  assert.equal(okTr.normalizedKey, 'golge_avcisi');
  assert.equal(normalizeUsernameKey('Gölge Avcısı'), normalizeUsernameKey('golge avcisi'));

  assert.equal(validateUsername('ab').valid, false);
  assert.equal(validateUsername('a'.repeat(21)).valid, false);
  assert.equal(validateUsername('Avci!@#').valid, false);
  assert.equal(validateUsername('siktir123').valid, false);
  assert.equal(validateUsername('5iktir').valid, false);
  assert.equal(validateUsername('f4ck_you').valid, false);
  assert.equal(validateUsername('amk_pro').valid, false);
  // Benign words containing partial substrings of exact-only words should remain allowed
  assert.equal(validateUsername('Kemal_99').valid, true);
});

test('offline queue deduplicates by sessionId and removes cleanly', () => {
  const map = new Map<string, string>();
  const store: StorageLike = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };

  const sample = (sessionId: string, difficulty: DifficultyId, score: number) => ({
    sessionId,
    difficulty,
    multiplier: getDifficultyMultiplier(difficulty),
    score,
    levelReached: 2,
    maxCombo: 4,
    caughtCount: 12,
    durationSec: 30,
    earnedXp: 60,
    earnedCoins: 0,
    earnedLives: 0,
    goldDropsCollected: 0,
    goldDropCoins: 0,
    newGhostCounts: {
      giant: 0,
      scary: 0,
      scholar: 0,
      fiery: 0,
      prankster: 0,
      wealthy: 0,
    },
    createdAtMs: Date.now(),
    offlineQueued: true,
  });

  enqueuePendingScore(sample('offline_0001_aaaa', 'easy', 250), store);
  enqueuePendingScore(sample('offline_0001_aaaa', 'easy', 250), store); // duplicate ignored
  enqueuePendingScore(sample('offline_0002_bbbb', 'hard', 600), store);

  assert.equal(readPendingQueue(store).length, 2);

  removePendingScore('offline_0001_aaaa', store);
  const remaining = readPendingQueue(store);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].sessionId, 'offline_0002_bbbb');
});
