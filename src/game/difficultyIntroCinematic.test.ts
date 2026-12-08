import test from 'node:test';
import assert from 'node:assert/strict';
import { DIFFICULTY_ORDER } from './difficulty';
import {
  DIFFICULTY_INTRO_STORAGE_KEY,
  DIFFICULTY_INTRO_VIDEO_SRC,
  getDifficultyIntroVideoSources,
  hasCompletedDifficultyIntro,
  loadDifficultyIntroStore,
  markDifficultyIntroCompleted,
  markDifficultyIntroStarted,
  resolveDifficultyStartAction,
  resolvePublicAssetUrl,
  shouldPlayDifficultyIntro,
} from './difficultyIntroCinematic';
import {
  probeVideoSourceAvailability,
  resolveFirstPlayableVideoSource,
  type ProbeFetchLike,
} from './cinematicMedia';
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

test('BASE_URL asset URL resolution works for root, AI Studio sub-paths, relative builds, and Capacitor Android', () => {
  assert.equal(
    resolvePublicAssetUrl('assets/aistudio/casting_8a25877d.mp4', '/'),
    '/assets/aistudio/casting_8a25877d.mp4'
  );
  assert.equal(
    resolvePublicAssetUrl('/assets/aistudio/casting_8a25877d.mp4', '/preview/app-123/'),
    '/preview/app-123/assets/aistudio/casting_8a25877d.mp4'
  );
  assert.equal(
    resolvePublicAssetUrl('assets/aistudio/casting_8a25877d.mp4', '/preview/app-123'),
    '/preview/app-123/assets/aistudio/casting_8a25877d.mp4'
  );
  assert.equal(
    resolvePublicAssetUrl('assets/aistudio/casting_8a25877d.mp4', './'),
    './assets/aistudio/casting_8a25877d.mp4'
  );
  assert.deepEqual(getDifficultyIntroVideoSources('/sub/'), [
    '/sub/assets/aistudio/casting_8a25877d.mp4',
    '/sub/assets/intro/difficulty_intro.mp4',
  ]);
});

test('Pre-playback HTTP probe classifies 404, 403, 500, SPA text/html, empty file, and HEAD->GET Range fallback accurately', async () => {
  const makeResp = (status: number, headers: Record<string, string>) => ({
    status,
    ok: status >= 200 && status < 300,
    headers: {
      get: (name: string) => headers[name.toLowerCase()] ?? null,
    },
    body: { cancel: () => {} },
  });

  // 1) HTTP 404 Not Found
  const r404 = await probeVideoSourceAvailability('/assets/aistudio/casting_8a25877d.mp4', async () =>
    makeResp(404, { 'content-type': 'application/json' })
  );
  assert.equal(r404.ok, false);
  assert.equal(r404.issue, 'http_404');
  assert.equal(r404.httpStatus, 404);

  // 2) HTTP 200 text/html (SPA index.html fallback trap!)
  const rHtml = await probeVideoSourceAvailability('/assets/aistudio/casting_8a25877d.mp4', async () =>
    makeResp(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': '1400' })
  );
  assert.equal(rHtml.ok, false);
  assert.equal(rHtml.issue, 'invalid_mime');
  assert.equal(rHtml.httpStatus, 200);
  assert.match(rHtml.reasonTr, /text\/html/i);

  // 3) HTTP 403 & 500
  const r403 = await probeVideoSourceAvailability('/assets/aistudio/casting_8a25877d.mp4', async () =>
    makeResp(403, {})
  );
  assert.equal(r403.issue, 'http_403');
  const r500 = await probeVideoSourceAvailability('/assets/aistudio/casting_8a25877d.mp4', async () =>
    makeResp(500, {})
  );
  assert.equal(r500.issue, 'http_500');

  // 4) Empty 0-byte video file
  const rEmpty = await probeVideoSourceAvailability('/assets/aistudio/casting_8a25877d.mp4', async () =>
    makeResp(200, { 'content-type': 'video/mp4', 'content-length': '0' })
  );
  assert.equal(rEmpty.ok, false);
  assert.equal(rEmpty.issue, 'empty_file');

  // 5) HEAD 405 -> falls back automatically to ranged GET 206 video/mp4
  const seenMethods: string[] = [];
  const head405ThenGet206: ProbeFetchLike = async (_url, init) => {
    seenMethods.push(init?.method ?? 'GET');
    if (init?.method === 'HEAD') {
      return makeResp(405, {});
    }
    return makeResp(206, {
      'content-type': 'video/mp4',
      'content-range': 'bytes 0-1/5400000',
    });
  };
  const rFallback = await probeVideoSourceAvailability(
    '/assets/aistudio/casting_8a25877d.mp4',
    head405ThenGet206
  );
  assert.deepEqual(seenMethods, ['HEAD', 'GET']);
  assert.equal(rFallback.ok, true);
  assert.equal(rFallback.methodUsed, 'GET');
  assert.equal(rFallback.httpStatus, 206);
  assert.equal(rFallback.contentLength, 5400000);

  // 6) Multi-candidate resolution picks fallback when primary is 404
  const resolved = await resolveFirstPlayableVideoSource(
    ['/assets/aistudio/casting_8a25877d.mp4', '/assets/intro/difficulty_intro.mp4'],
    async (url) =>
      url.includes('casting')
        ? makeResp(404, { 'content-type': 'application/json' })
        : makeResp(200, { 'content-type': 'video/mp4', 'content-length': '2048000' })
  );
  assert.equal(resolved.playableUrl, '/assets/intro/difficulty_intro.mp4');
  assert.equal(resolved.primaryFailure, null);
});

test('Real bundled MP4 assets exist on disk, are non-empty, and stay completely distinct', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const openingPath = path.resolve(process.cwd(), 'public/assets/intro/opening_cinematic.mp4');
  const difficultyPath = path.resolve(process.cwd(), 'public/assets/aistudio/casting_8a25877d.mp4');

  assert.equal(fs.existsSync(openingPath), true, 'opening_cinematic.mp4 must exist');
  assert.equal(fs.existsSync(difficultyPath), true, 'casting_8a25877d.mp4 must exist');

  const openingSize = fs.statSync(openingPath).size;
  const difficultySize = fs.statSync(difficultyPath).size;
  assert.ok(openingSize > 1_000_000, 'opening_cinematic.mp4 must be non-empty');
  assert.ok(difficultySize > 1_000_000, 'casting_8a25877d.mp4 must be non-empty');
  assert.notEqual(openingSize, difficultySize, 'opening and difficulty videos must be distinct files');
});
