import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canShowOpeningSkipControl,
  computeHoldSkipSnapshot,
  computeIntroVideoVolume,
  createInitialHoldSkipSnapshot,
  createSingleFireGuard,
  INTRO_CINEMATIC_FALLBACK_SRC,
  INTRO_CINEMATIC_PRIMARY_SRC,
  INTRO_CINEMATIC_STORAGE_KEY,
  loadIntroCinematicRecord,
  markIntroCinematicCompleted,
  markIntroCinematicStarted,
  OPENING_SKIP_HELPER_TEXT,
  OPENING_SKIP_HOLD_DURATION_MS,
  shouldPlayOpeningCinematic,
  type IntroStorageLike,
} from './introCinematic';

class MemoryStorage implements IntroStorageLike {
  private readonly store = new Map<string, string>();

  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) ?? null) : null;
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
}

test('first launch with empty storage plays opening cinematic', () => {
  const storage = new MemoryStorage();
  assert.equal(shouldPlayOpeningCinematic(storage), true);

  const initial = loadIntroCinematicRecord(storage);
  assert.equal(initial.completed, false);
  assert.equal(initial.startedCount, 0);
  assert.equal(initial.completedAtMs, null);
});

test('starting playback without natural finish keeps cinematic pending for next launch', () => {
  const storage = new MemoryStorage();

  const startedOnce = markIntroCinematicStarted(storage, 1_700_000_000_000);
  assert.equal(startedOnce.completed, false);
  assert.equal(startedOnce.startedCount, 1);
  assert.equal(startedOnce.completedAtMs, null);

  // Simulate app closed/refreshed mid-video: should replay on next launch
  assert.equal(shouldPlayOpeningCinematic(storage), true);

  const startedTwice = markIntroCinematicStarted(storage, 1_700_000_050_000);
  assert.equal(startedTwice.completed, false);
  assert.equal(startedTwice.startedCount, 2);
  assert.equal(shouldPlayOpeningCinematic(storage), true);
});

test('natural completion persists permanently and prevents future replays', () => {
  const storage = new MemoryStorage();
  storage.setItem('swamp_ghost_gold_wallet_v1', JSON.stringify({ gold: 250 }));

  markIntroCinematicStarted(storage, 1_700_000_000_000);
  const completed = markIntroCinematicCompleted(storage, 1_700_000_045_000);

  assert.equal(completed.completed, true);
  assert.equal(completed.completedAtMs, 1_700_000_045_000);
  assert.equal(completed.startedCount, 1);

  // Subsequent launches go directly to main menu
  assert.equal(shouldPlayOpeningCinematic(storage), false);

  // Never touches existing wallet/save keys
  assert.equal(
    storage.getItem('swamp_ghost_gold_wallet_v1'),
    JSON.stringify({ gold: 250 }),
  );
});

test('query overrides behave deterministically for autostart and replayIntro', () => {
  const freshStorage = new MemoryStorage();
  assert.equal(
    shouldPlayOpeningCinematic(freshStorage, { autostart: true }),
    false,
  );

  const completedStorage = new MemoryStorage();
  markIntroCinematicCompleted(completedStorage, 1_700_000_045_000);
  assert.equal(shouldPlayOpeningCinematic(completedStorage), false);
  assert.equal(
    shouldPlayOpeningCinematic(completedStorage, { forceReplay: true }),
    true,
  );
  // autostart still wins over forceReplay if both are passed
  assert.equal(
    shouldPlayOpeningCinematic(completedStorage, {
      autostart: true,
      forceReplay: true,
    }),
    false,
  );
});

test('corrupted storage record safely falls back to first-launch state', () => {
  const storage = new MemoryStorage();
  storage.setItem(INTRO_CINEMATIC_STORAGE_KEY, '{not-valid-json');

  const record = loadIntroCinematicRecord(storage);
  assert.equal(record.completed, false);
  assert.equal(record.startedCount, 0);
  assert.equal(shouldPlayOpeningCinematic(storage), true);
});

test('opening and map-transition intro videos always play at 100% volume when unmuted and 0 when muted', () => {
  assert.equal(computeIntroVideoVolume(true, 100, 100), 0);
  assert.equal(computeIntroVideoVolume(true, 50, 40), 0);
  assert.equal(computeIntroVideoVolume(false, 50, 40), 1);
  assert.equal(computeIntroVideoVolume(false, 65, 30), 1);
  assert.equal(computeIntroVideoVolume(false, 70, 90), 1);
  assert.equal(computeIntroVideoVolume(false, 250, -10), 1);
  assert.equal(computeIntroVideoVolume(false, 0, 0), 1);
});

test('intro cinematic media paths point to universal H.264 primary and original fallback', () => {
  assert.equal(INTRO_CINEMATIC_PRIMARY_SRC, '/assets/intro/opening_cinematic.mp4');
  assert.ok(INTRO_CINEMATIC_FALLBACK_SRC.startsWith('/assets/aistudio/'));
  assert.ok(INTRO_CINEMATIC_FALLBACK_SRC.endsWith('.mp4'));
});

test('6-second hold-to-skip counts down 6 -> 0 continuously and resets on early release', () => {
  assert.equal(OPENING_SKIP_HOLD_DURATION_MS, 6000);
  assert.equal(OPENING_SKIP_HELPER_TEXT, 'Videoyu atlamak için basılı tut');

  const initial = createInitialHoldSkipSnapshot();
  assert.deepEqual(initial, {
    holding: false,
    elapsedMs: 0,
    remainingSec: 6,
    progress: 0,
    completed: false,
  });

  // Countdown progression across 6000ms
  assert.equal(computeHoldSkipSnapshot(0, true).remainingSec, 6);
  assert.equal(computeHoldSkipSnapshot(500, true).remainingSec, 6);
  assert.equal(computeHoldSkipSnapshot(1001, true).remainingSec, 5);
  assert.equal(computeHoldSkipSnapshot(2500, true).remainingSec, 4);
  assert.equal(computeHoldSkipSnapshot(3000, true).progress, 0.5);
  assert.equal(computeHoldSkipSnapshot(3001, true).remainingSec, 3);
  assert.equal(computeHoldSkipSnapshot(4500, true).remainingSec, 2);
  assert.equal(computeHoldSkipSnapshot(5999, true).remainingSec, 1);
  assert.equal(computeHoldSkipSnapshot(5999, true).completed, false);

  // Early release cancels and resets cleanly back to 6 / 0%
  const releasedEarly = computeHoldSkipSnapshot(4800, false);
  assert.deepEqual(releasedEarly, initial);

  // Reaching 6000ms completes cleanly at 0 / 100%
  const done = computeHoldSkipSnapshot(6000, true);
  assert.deepEqual(done, {
    holding: false,
    elapsedMs: 6000,
    remainingSec: 0,
    progress: 1,
    completed: true,
  });
});

test('opening skip control is active ONLY while opening video is actively playing', () => {
  assert.equal(
    canShowOpeningSkipControl({
      isVideoPlaying: true,
      exiting: false,
      hasError: false,
      needsGesturePlay: false,
      completed: false,
    }),
    true
  );

  // Inactive when not yet playing, paused for gesture, errored, exiting, or completed
  assert.equal(
    canShowOpeningSkipControl({
      isVideoPlaying: false,
      exiting: false,
      hasError: false,
      needsGesturePlay: false,
      completed: false,
    }),
    false
  );
  assert.equal(
    canShowOpeningSkipControl({
      isVideoPlaying: true,
      exiting: false,
      hasError: false,
      needsGesturePlay: true,
      completed: false,
    }),
    false
  );
  assert.equal(
    canShowOpeningSkipControl({
      isVideoPlaying: true,
      exiting: false,
      hasError: true,
      needsGesturePlay: false,
      completed: false,
    }),
    false
  );
  assert.equal(
    canShowOpeningSkipControl({
      isVideoPlaying: true,
      exiting: true,
      hasError: false,
      needsGesturePlay: false,
      completed: false,
    }),
    false
  );
  assert.equal(
    canShowOpeningSkipControl({
      isVideoPlaying: true,
      exiting: false,
      hasError: false,
      needsGesturePlay: false,
      completed: true,
    }),
    false
  );
});

test('single-fire guard ensures main screen transition runs strictly once', () => {
  let calls = 0;
  const guard = createSingleFireGuard(() => {
    calls += 1;
  });

  assert.equal(guard.hasFired(), false);
  assert.equal(guard.trigger(), true);
  assert.equal(guard.hasFired(), true);
  assert.equal(guard.trigger(), false);
  assert.equal(guard.trigger(), false);
  assert.equal(calls, 1);
});

