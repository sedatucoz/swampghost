import assert from 'node:assert/strict';
import test from 'node:test';
import {
  attemptCinematicPlayback,
  beginManualCinematicRetry,
  classifyPlayFailure,
  collectVideoDiagnostics,
  createInitialCinematicRetryState,
  evaluateCinematicFailure,
  isValidCinematicCompletion,
  MAX_CINEMATIC_AUTO_RETRIES,
  type VideoElementLike,
} from './cinematicMedia';
import { DIFFICULTY_ORDER } from './difficulty';
import {
  DIFFICULTY_INTRO_STORAGE_KEY,
  hasCompletedDifficultyIntro,
  loadDifficultyIntroStore,
  markDifficultyIntroCompleted,
  markDifficultyIntroStarted,
  resolveDifficultyStartAction,
  shouldPlayDifficultyIntro,
} from './difficultyIntroCinematic';
import {
  createInitialState,
  getGhostVisualBounds,
  handlePointerTap,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import {
  applyLevelCompletionGold,
  creditGoldToWallet,
  GOLD_WALLET_STORAGE_KEY,
  loadGoldWallet,
  normalizeGoldWallet,
  saveGoldWallet,
} from './goldEconomy';
import {
  INTRO_CINEMATIC_STORAGE_KEY,
  loadIntroCinematicRecord,
  markIntroCinematicCompleted,
  markIntroCinematicStarted,
  shouldPlayOpeningCinematic,
  type IntroStorageLike,
} from './introCinematic';
import {
  getDifficultyMapProgress,
  loadDifficultyMapStore,
  MAP_PROGRESS_BY_DIFFICULTY_STORAGE_KEY,
  recordLevelCompletionForDifficulty,
  saveDifficultyMapStore,
} from './mapProgress';
import {
  normalizePlayerSettings,
  normalizeSmartTutorialState,
} from './playerSystems';
import { normalizeProgressionState } from './progressionSystem';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

class MemoryStorage implements IntroStorageLike {
  private readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.has(key) ? (this.data.get(key) ?? null) : null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

function makeMockVideo(overrides: Partial<VideoElementLike> = {}): VideoElementLike {
  return {
    error: null,
    currentSrc: '/assets/aistudio/casting_8a25877d.mp4',
    networkState: 1,
    readyState: 4,
    paused: true,
    ended: false,
    duration: 18.5,
    volume: 1,
    muted: false,
    currentTime: 0,
    play: async () => {},
    pause: () => {},
    load: () => {},
    ...overrides,
  };
}

// ============================================================================
// 1. VIDEO SYSTEMS TESTS
// ============================================================================

test('Video: opening cinematic plays once, 5 difficulties stay independent, and records never interfere', () => {
  const storage = new MemoryStorage();

  // First launch -> opening plays once
  assert.equal(shouldPlayOpeningCinematic(storage), true);
  markIntroCinematicStarted(storage, 1000);
  // Closing mid-video keeps opening cinematic pending
  assert.equal(shouldPlayOpeningCinematic(storage), true);
  markIntroCinematicCompleted(storage, 46000);
  assert.equal(shouldPlayOpeningCinematic(storage), false);

  // Completing opening cinematic never touches any difficulty intro
  for (const diff of DIFFICULTY_ORDER) {
    assert.equal(hasCompletedDifficultyIntro(diff, storage), false);
    assert.deepEqual(resolveDifficultyStartAction(diff, storage), {
      action: 'play_intro',
      difficulty: diff,
    });
  }

  // No difficulty selected -> Start requires explicit selection (never plays video or opens map)
  assert.deepEqual(resolveDifficultyStartAction(null, storage), {
    action: 'require_selection',
  });

  // Complete only 'easy' (Çocuk) -> only 'easy' opens map, other 4 still play intro
  markDifficultyIntroStarted('easy', storage, 50000);
  assert.equal(shouldPlayDifficultyIntro('easy', storage), true); // not complete before natural ended
  markDifficultyIntroCompleted('easy', storage, 68000);

  assert.deepEqual(resolveDifficultyStartAction('easy', storage), {
    action: 'open_map',
    difficulty: 'easy',
  });
  for (const other of ['very_easy', 'normal', 'hard', 'master'] as const) {
    assert.deepEqual(resolveDifficultyStartAction(other, storage), {
      action: 'play_intro',
      difficulty: other,
    });
  }

  // Opening cinematic remains completed and untouched
  assert.equal(loadIntroCinematicRecord(storage).completed, true);
  assert.notEqual(INTRO_CINEMATIC_STORAGE_KEY, DIFFICULTY_INTRO_STORAGE_KEY);
});

test('Video: playback separates autoplay block from media error, retries boundedly without infinite loop, and blocks premature completion', async () => {
  // 1) Autoplay blocked -> tries unmuted first, succeeds on muted fallback
  let playCalls = 0;
  const autoplayBlockedVideo = makeMockVideo({
    play: async () => {
      playCalls += 1;
      if (playCalls === 1) {
        const err = new Error('play() failed because the user did not interact');
        err.name = 'NotAllowedError';
        throw err;
      }
    },
  });
  const autoplayRes = await attemptCinematicPlayback(autoplayBlockedVideo, false, 0.8);
  assert.equal(autoplayRes.started, true);
  assert.equal(autoplayRes.mutedFallback, true);
  assert.equal(autoplayBlockedVideo.muted, true);
  assert.equal(playCalls, 2);

  // 2) Media error (code 4) is classified strictly as media_error (never autoplay_blocked)
  const brokenVideo = makeMockVideo({
    error: { code: 4, message: 'DEMUXER_ERROR_COULD_NOT_OPEN' },
    networkState: 3,
    readyState: 0,
    duration: Number.NaN,
    play: async () => {
      const err = new Error('The element has no supported sources.');
      err.name = 'NotSupportedError';
      throw err;
    },
  });
  assert.equal(classifyPlayFailure(new Error('not supported'), brokenVideo), 'media_error');
  const brokenRes = await attemptCinematicPlayback(brokenVideo, false, 0.8);
  assert.equal(brokenRes.started, false);
  assert.equal(brokenRes.failureKind, 'media_error');

  // 3) Premature/unloaded ended is rejected so map NEVER opens without real playback
  assert.equal(isValidCinematicCompletion(brokenVideo, false), false);
  assert.equal(isValidCinematicCompletion(brokenVideo, true), false);
  assert.equal(
    isValidCinematicCompletion(makeMockVideo({ duration: 0, readyState: 0 }), false),
    false
  );
  assert.equal(isValidCinematicCompletion(makeMockVideo(), true), true);

  // 4) Diagnostics contain all required Android WebView troubleshooting fields
  const diag = collectVideoDiagnostics(
    'difficulty_intro:normal',
    'media_error',
    brokenVideo,
    1,
    undefined,
    '2026-12-08T08:30:00.000Z'
  );
  assert.equal(diag.errorCode, 4);
  assert.equal(diag.errorMessage, 'DEMUXER_ERROR_COULD_NOT_OPEN');
  assert.equal(diag.currentSrc, '/assets/aistudio/casting_8a25877d.mp4');
  assert.equal(diag.networkState, 3);
  assert.equal(diag.readyState, 0);
  assert.equal(diag.paused, true);
  assert.equal(diag.duration, null);
  assert.ok(diag.environment.length > 0);
  assert.equal(diag.timestampIso, '2026-12-08T08:30:00.000Z');

  // 5) Bounded auto-retry state machine NEVER enters an infinite retry loop and manual retry resets cleanly
  let retryState = createInitialCinematicRetryState();
  for (let i = 0; i < MAX_CINEMATIC_AUTO_RETRIES; i++) {
    const step = evaluateCinematicFailure(retryState, diag);
    assert.equal(step.action, 'auto_retry');
    assert.ok(step.delayMs > 0);
    retryState = step.nextState;
  }
  const finalStep = evaluateCinematicFailure(retryState, diag);
  assert.equal(finalStep.action, 'show_error');
  assert.ok(finalStep.nextState.fatalError);

  const afterManualRetry = beginManualCinematicRetry(finalStep.nextState);
  assert.equal(afterManualRetry.autoAttempts, 0);
  assert.equal(afterManualRetry.manualAttempts, 1);
  assert.equal(afterManualRetry.fatalError, null);
});

// ============================================================================
// 2. GAMEPLAY INTEGRITY & ANTI-DUPLICATE TESTS
// ============================================================================

test('Gameplay: ghost never caught twice, EXP never doubled, combo never increases on miss or non-lethal hit', () => {
  const rng = makeSeededRng(4242);
  const state = createInitialState(390, 844);
  startGame(state, rng, 4, 'normal', false);
  state.levelIntroTimer = 0;
  state.levelIntroInfo = null;
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  state.spawnCooldown = 999;

  // Multi-tap ghost (tall = 2 hits): hit 1 must NOT increment combo, caughtCount, or EXP
  const tall = spawnRandomGhost(state, rng, false, 'tall', 'emerge', { forcedNx: 0.5 })!;
  assert.ok(tall);
  for (let i = 0; i < 30; i++) stepGame(state, 0.05, rng);
  const tallSp = state.spawnPoints.find((s) => s.id === tall.spawnId)!;
  const tallBounds = getGhostVisualBounds(tall, tallSp, state.swampMesh);

  // Missed tap far from ghost -> combo stays 0
  const missTap = handlePointerTap(state, 10, 10, rng);
  assert.equal(missTap.hit, false);
  assert.equal(state.streak, 0);
  assert.equal(state.runXp, 0);

  // Hit 1 of 2 on tall ghost -> damages HP (2 -> 1), does NOT award catch/EXP/combo
  const hit1 = handlePointerTap(state, tallBounds.cx, tallBounds.hitCy, rng);
  assert.equal(hit1.hit, true);
  assert.equal(tall.hp, 1);
  assert.equal(tall.caught, false);
  assert.equal(state.caughtCount, 0);
  assert.equal(state.runXp, 0);
  assert.equal(state.streak, 0);

  // Hit 2 of 2 -> catches ghost, awards EXP & score once
  const hit2 = handlePointerTap(state, tallBounds.cx, tallBounds.hitCy, rng);
  assert.equal(hit2.hit, true);
  assert.equal(tall.caught, true);
  assert.equal(state.caughtCount, 1);
  const xpAfterCatch = state.runXp;
  const scoreAfterCatch = state.score;
  assert.ok(xpAfterCatch > 0);
  assert.ok(scoreAfterCatch > 0);

  // Immediate duplicate tap on the already-caught dying ghost -> ZERO extra catch/EXP/score
  const dupTap = handlePointerTap(state, tallBounds.cx, tallBounds.hitCy, rng);
  assert.equal(dupTap.hit, false);
  assert.equal(state.caughtCount, 1);
  assert.equal(state.runXp, xpAfterCatch);
  assert.equal(state.score, scoreAfterCatch);
});

test('Gameplay: Boss HP never drops on miss, Boss attack adds +1 escape strictly once, and gold never credits twice', () => {
  const rng = makeSeededRng(10101);
  const state = createInitialState(390, 844);
  startGame(state, rng, 10, 'normal', false);
  state.levelIntroTimer = 0;
  state.levelIntroInfo = null;

  for (let i = 0; i < 40; i++) stepGame(state, 0.05, rng);
  const boss = state.ghosts.find((g) => g.isBoss)!;
  assert.ok(boss, 'Level 10 Boss must be active');
  const startHp = boss.hp;

  // Tapping empty sky corner must NEVER reduce Boss HP
  const missBoss = handlePointerTap(state, 5, 5, rng);
  assert.equal(missBoss.hit, false);
  assert.equal(boss.hp, startHp);

  // Let Boss advance through its first foreground attack cycle without tapping
  const missedBefore = state.missedCount;
  let attackEvents = 0;
  for (let i = 0; i < 360 && attackEvents === 0; i++) {
    const ev = stepGame(state, 0.05, rng);
    if (ev.bossAttacked) {
      attackEvents += 1;
    }
  }
  assert.equal(attackEvents, 1, 'Boss should execute its foreground attack');
  assert.equal(
    state.missedCount - missedBefore,
    1,
    'A single Boss foreground attack must increment escaped counter strictly by +1 (never +2)'
  );

  // Gold idempotency: same idempotencyKey / completionId NEVER credits gold twice
  let wallet = normalizeGoldWallet(null);
  const firstCredit = creditGoldToWallet(wallet, {
    amount: 25,
    source: 'level_clear',
    label: 'Seviye 1 Tamamlama',
    idempotencyKey: 'level_done:normal:1:seq1',
    difficulty: 'normal',
  });
  assert.equal(firstCredit.ok, true);
  assert.equal(firstCredit.wallet.balance, 25);
  wallet = firstCredit.wallet;

  const duplicateCredit = creditGoldToWallet(wallet, {
    amount: 25,
    source: 'level_clear',
    label: 'Seviye 1 Tamamlama',
    idempotencyKey: 'level_done:normal:1:seq1',
    difficulty: 'normal',
  });
  assert.equal(duplicateCredit.duplicate, true);
  assert.equal(duplicateCredit.wallet.balance, 25);

  const lvlRes1 = applyLevelCompletionGold(wallet, {
    completionId: 'run1:L2:1',
    level: 2,
    starsEarned: 3,
    gameplayCoins: 10,
    isBoss: false,
    difficulty: 'normal',
  });
  const lvlRes2 = applyLevelCompletionGold(lvlRes1.wallet, {
    completionId: 'run1:L2:1',
    level: 2,
    starsEarned: 3,
    gameplayCoins: 10,
    isBoss: false,
    difficulty: 'normal',
  });
  assert.equal(lvlRes2.totalAdded, 0);
  assert.equal(lvlRes2.wallet.balance, lvlRes1.wallet.balance);
});

test('Gameplay: per-difficulty map progression stays isolated and helper companion preserves normal catching', () => {
  // 1) Map progression isolation across difficulties
  let store = loadDifficultyMapStore(new MemoryStorage());
  const rec = recordLevelCompletionForDifficulty(store, 'hard', 1, 500, 3, {
    escapedCount: 0,
    earnedXp: 200,
  });
  store = rec.nextStore;
  assert.equal(getDifficultyMapProgress(store, 'hard').highestUnlockedLevel, 2);
  for (const other of ['very_easy', 'easy', 'normal', 'master'] as const) {
    assert.equal(
      getDifficultyMapProgress(store, other).highestUnlockedLevel,
      1,
      `Completing Level 1 on hard must never alter ${other} progress`
    );
  }

  // 2) Helper companion never breaks normal manual tapping
  const rng = makeSeededRng(8888);
  const state = createInitialState(390, 844);
  startGame(state, rng, 3, 'normal', false);
  state.levelIntroTimer = 0;
  state.levelIntroInfo = null;
  state.helperCompanion.helperId = 'helper_basic';
  state.helperCompanion.level = 2;
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  state.spawnCooldown = 999;

  const g = spawnRandomGhost(state, rng, false, 'normal', 'emerge', { forcedNx: 0.5 })!;
  for (let i = 0; i < 25; i++) stepGame(state, 0.05, rng);
  const sp = state.spawnPoints.find((p) => p.id === g.spawnId)!;
  const bounds = getGhostVisualBounds(g, sp, state.swampMesh);

  const tap = handlePointerTap(state, bounds.cx, bounds.hitCy, rng);
  assert.equal(tap.hit, true);
  assert.equal(g.caught, true);
  assert.equal(state.caughtCount, 1);
});

// ============================================================================
// 3. PERSISTENCE, UPGRADE PROTECTION & CORRUPTED SAVE RESILIENCE TESTS
// ============================================================================

test('Saves: reopening preserves all player data and corrupted/partial saves never crash', () => {
  const storage = new MemoryStorage();

  // Save gold, owned helper, equipped effect, map progress, and video completions
  const credited = creditGoldToWallet(normalizeGoldWallet(null), {
    amount: 350,
    source: 'level_clear',
    label: 'Test Kayıt',
    idempotencyKey: 'save_test_1',
    difficulty: 'normal',
  }).wallet;
  const walletWithInventory = {
    ...credited,
    ownedItemIds: ['helper_basic', 'fx_golden_sparkle'],
    helperLevels: { ...credited.helperLevels, helper_basic: 3 },
    equippedHelperId: 'helper_basic',
    equippedEffectId: 'fx_golden_sparkle',
  };
  saveGoldWallet(walletWithInventory, storage);

  const mapStore = recordLevelCompletionForDifficulty(
    loadDifficultyMapStore(storage),
    'normal',
    1,
    400,
    3
  ).nextStore;
  saveDifficultyMapStore(mapStore, storage);

  markIntroCinematicCompleted(storage, 45000);
  markDifficultyIntroCompleted('normal', storage, 62000);

  // Simulate app reload / APK update: all records reload intact
  const reloadedWallet = loadGoldWallet(0, storage);
  assert.equal(reloadedWallet.balance, 350);
  assert.equal(reloadedWallet.equippedHelperId, 'helper_basic');
  assert.equal(reloadedWallet.helperLevels.helper_basic, 3);
  assert.equal(reloadedWallet.equippedEffectId, 'fx_golden_sparkle');

  const reloadedMap = loadDifficultyMapStore(storage);
  assert.equal(getDifficultyMapProgress(reloadedMap, 'normal').highestUnlockedLevel, 2);
  assert.equal(shouldPlayOpeningCinematic(storage), false);
  assert.equal(hasCompletedDifficultyIntro('normal', storage), true);
  assert.equal(hasCompletedDifficultyIntro('master', storage), false);

  // Corrupted / truncated JSON in EVERY storage key recovers gracefully without throwing
  const corruptStorage = new MemoryStorage();
  corruptStorage.setItem(INTRO_CINEMATIC_STORAGE_KEY, '{corrupt');
  corruptStorage.setItem(DIFFICULTY_INTRO_STORAGE_KEY, 'null');
  corruptStorage.setItem(GOLD_WALLET_STORAGE_KEY, '{"balance": "NaN", "ownedHelpers": 123}');
  corruptStorage.setItem(MAP_PROGRESS_BY_DIFFICULTY_STORAGE_KEY, 'not-json');

  assert.equal(loadIntroCinematicRecord(corruptStorage).completed, false);
  assert.equal(loadDifficultyIntroStore(corruptStorage).entries.normal.completed, false);
  assert.equal(loadGoldWallet(0, corruptStorage).balance, 0);
  assert.equal(
    getDifficultyMapProgress(loadDifficultyMapStore(corruptStorage), 'normal').highestUnlockedLevel,
    1
  );
  assert.ok(normalizeProgressionState('{broken' as unknown).collection);
  assert.equal(normalizePlayerSettings({ musicVolume: -999, sfxVolume: 999 }).musicVolume, 0);
  assert.equal(normalizePlayerSettings({ musicVolume: -999, sfxVolume: 999 }).sfxVolume, 100);
  assert.equal(normalizeSmartTutorialState(undefined).tipsEnabled, true);
});
