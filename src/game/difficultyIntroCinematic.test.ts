import test from 'node:test';
import assert from 'node:assert/strict';
import { DIFFICULTY_ORDER } from './difficulty';
import {
  DIFFICULTY_INTRO_STORAGE_KEY,
  DIFFICULTY_INTRO_VIDEO_SRC,
  hasCompletedDifficultyIntro,
  loadDifficultyIntroStore,
  markDifficultyIntroCompleted,
  markDifficultyIntroStarted,
  resolveDifficultyStartAction,
  shouldPlayDifficultyIntro,
} from './difficultyIntroCinematic';
import {
  INTRO_CINEMATIC_STORAGE_KEY,
  markIntroCinematicCompleted,
  shouldPlayOpeningCinematic,
  type IntroStorageLike,
} from './introCinematic';

class MemoryStorage implements IntroStorageLike {
  private readonly map = new Map<string, string>();

  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) ?? null) : null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

test('Start without selected difficulty requires explicit selection and never starts video or map', () => {
  const storage = new MemoryStorage();
  assert.deepEqual(resolveDifficultyStartAction(null, storage), {
    action: 'require_selection',
  });
});

test('All 5 difficulties start uncompleted and trigger play_intro on first Start', () => {
  const storage = new MemoryStorage();
  for (const diff of DIFFICULTY_ORDER) {
    assert.equal(hasCompletedDifficultyIntro(diff, storage), false);
    assert.equal(shouldPlayDifficultyIntro(diff, storage), true);
    assert.deepEqual(resolveDifficultyStartAction(diff, storage), {
      action: 'play_intro',
      difficulty: diff,
    });
  }
});

test('Completing Usta (master) video does NOT affect Bebek, Çocuk, Ergen, or Yetişkin', () => {
  const storage = new MemoryStorage();

  markDifficultyIntroStarted('master', storage, 1000);
  markDifficultyIntroCompleted('master', storage, 16000);

  // Master is completed -> opens map directly without video
  assert.equal(hasCompletedDifficultyIntro('master', storage), true);
  assert.deepEqual(resolveDifficultyStartAction('master', storage), {
    action: 'open_map',
    difficulty: 'master',
  });

  // Bebek and all other 3 difficulties remain pending -> still play intro on first Start
  for (const other of ['very_easy', 'easy', 'normal', 'hard'] as const) {
    assert.equal(hasCompletedDifficultyIntro(other, storage), false);
    assert.deepEqual(resolveDifficultyStartAction(other, storage), {
      action: 'play_intro',
      difficulty: other,
    });
  }

  // Now complete Bebek too -> Bebek opens map, Çocuk/Ergen/Yetişkin still play intro
  markDifficultyIntroCompleted('very_easy', storage, 32000);
  assert.deepEqual(resolveDifficultyStartAction('very_easy', storage), {
    action: 'open_map',
    difficulty: 'very_easy',
  });
  for (const remaining of ['easy', 'normal', 'hard'] as const) {
    assert.deepEqual(resolveDifficultyStartAction(remaining, storage), {
      action: 'play_intro',
      difficulty: remaining,
    });
  }
});

test('Interrupted playback (app close or playback error before natural end) replays video on next Start', () => {
  const storage = new MemoryStorage();

  markDifficultyIntroStarted('normal', storage, 5000);
  assert.equal(hasCompletedDifficultyIntro('normal', storage), false);
  assert.deepEqual(resolveDifficultyStartAction('normal', storage), {
    action: 'play_intro',
    difficulty: 'normal',
  });

  // Second interrupted start still stays uncompleted
  const storeAfterSecond = markDifficultyIntroStarted('normal', storage, 10000);
  assert.equal(storeAfterSecond.entries.normal.startedCount, 2);
  assert.equal(storeAfterSecond.entries.normal.completed, false);
  assert.equal(shouldPlayDifficultyIntro('normal', storage), true);
});

test('Main app opening cinematic and per-difficulty intro records are 100% isolated', () => {
  const storage = new MemoryStorage();
  storage.setItem('swamp_ghost_gold_wallet_v1', JSON.stringify({ balance: 420 }));
  storage.setItem('swamp_ghost_world_map_v1', JSON.stringify({ master: { highestUnlockedLevel: 12 } }));

  // Completing main 45s opening video does NOT complete any difficulty intro
  markIntroCinematicCompleted(storage, 45000);
  assert.equal(shouldPlayOpeningCinematic(storage), false);
  for (const diff of DIFFICULTY_ORDER) {
    assert.equal(shouldPlayDifficultyIntro(diff, storage), true);
  }

  // Completing all 5 difficulty intros does NOT alter main opening video, gold wallet, or map saves
  for (const diff of DIFFICULTY_ORDER) {
    markDifficultyIntroCompleted(diff, storage, 60000);
  }
  assert.notEqual(DIFFICULTY_INTRO_STORAGE_KEY, INTRO_CINEMATIC_STORAGE_KEY);
  assert.equal(shouldPlayOpeningCinematic(storage), false);
  assert.equal(
    storage.getItem('swamp_ghost_gold_wallet_v1'),
    JSON.stringify({ balance: 420 }),
  );
  assert.equal(
    storage.getItem('swamp_ghost_world_map_v1'),
    JSON.stringify({ master: { highestUnlockedLevel: 12 } }),
  );
});

test('Corrupted difficulty intro JSON recovers safely and video path matches uploaded asset', () => {
  const storage = new MemoryStorage();
  storage.setItem(DIFFICULTY_INTRO_STORAGE_KEY, '{broken');

  const store = loadDifficultyIntroStore(storage);
  for (const diff of DIFFICULTY_ORDER) {
    assert.equal(store.entries[diff].completed, false);
  }
  assert.equal(DIFFICULTY_INTRO_VIDEO_SRC, '/assets/aistudio/casting_8a25877d.mp4');
});
