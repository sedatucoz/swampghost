import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeIntroVideoVolume,
  INTRO_CINEMATIC_FALLBACK_SRC,
  INTRO_CINEMATIC_PRIMARY_SRC,
  INTRO_CINEMATIC_STORAGE_KEY,
  loadIntroCinematicRecord,
  markIntroCinematicCompleted,
  markIntroCinematicStarted,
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

test('intro video volume syncs with sound settings and clamps safely', () => {
  assert.equal(computeIntroVideoVolume(true, 100, 100), 0);
  assert.equal(computeIntroVideoVolume(false, 70, 90), 0.9);
  assert.equal(computeIntroVideoVolume(false, 65, 30), 0.65);
  assert.equal(computeIntroVideoVolume(false, 250, -10), 1);
  assert.equal(computeIntroVideoVolume(false, 0, 0), 0);
});

test('intro cinematic media paths point to universal H.264 primary and original fallback', () => {
  assert.equal(INTRO_CINEMATIC_PRIMARY_SRC, '/assets/intro/opening_cinematic.mp4');
  assert.ok(INTRO_CINEMATIC_FALLBACK_SRC.startsWith('/assets/aistudio/'));
  assert.ok(INTRO_CINEMATIC_FALLBACK_SRC.endsWith('.mp4'));
});
