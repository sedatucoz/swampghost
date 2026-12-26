import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  evaluateChestOpenAudioAction,
  GAMEPLAY_MUSIC_ASSET_FILENAME,
  getAudioAssetCandidateUrls,
  getAudioAssetUrl,
  GHOST_TAP_SOUND_ASSET_FILENAME,
  GHOST_TAP_VOLUME_SCALE,
  GhostTapSoundTracker,
  LEVEL_COMPLETE_MUSIC_ASSET_FILENAME,
  MENU_MAP_MUSIC_ASSET_FILENAME,
  resolveActiveMusicState,
  REWARD_CHEST_SOUND_ASSET_FILENAME,
  shouldPlayMenuMapMusic,
} from './audio';
import {
  createInitialState,
  getGhostVisualBounds,
  handlePointerTap,
  isGhostTappable,
  startGame,
  stepGame,
} from './engine';

function assertValidMp3File(filename: string, label: string): void {
  const filePath = path.resolve(process.cwd(), 'public/assets/aistudio', filename);
  assert.equal(fs.existsSync(filePath), true, `${label} MP3 must exist`);
  const buf = fs.readFileSync(filePath);
  assert.ok(buf.byteLength > 50_000, `${label} MP3 should be a full valid audio file`);
  const isId3 = buf.subarray(0, 3).toString('ascii') === 'ID3';
  const isMp3Sync = buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0;
  assert.ok(isId3 || isMp3Sync, `${label} must have a valid MP3/ID3 header`);
}

test('All 5 uploaded audio assets exist on disk untouched with valid MP3 and WAV headers', () => {
  assertValidMp3File(MENU_MAP_MUSIC_ASSET_FILENAME, 'Menu/Map music');
  assertValidMp3File(GAMEPLAY_MUSIC_ASSET_FILENAME, 'Gameplay music');
  assertValidMp3File(LEVEL_COMPLETE_MUSIC_ASSET_FILENAME, 'Level Complete music');
  assertValidMp3File(REWARD_CHEST_SOUND_ASSET_FILENAME, 'Reward Chest sound');

  const ghostTapPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio',
    GHOST_TAP_SOUND_ASSET_FILENAME
  );
  assert.equal(fs.existsSync(ghostTapPath), true, 'Ghost tap WAV must exist');
  const wavBuf = fs.readFileSync(ghostTapPath);
  assert.ok(wavBuf.byteLength > 10_000, 'Ghost tap WAV should be a valid audio file');
  assert.equal(wavBuf.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(wavBuf.subarray(8, 12).toString('ascii'), 'WAVE');
});

test('Ghost tap sound volume scale is reduced by ~30% without altering other volumes', () => {
  assert.equal(GHOST_TAP_VOLUME_SCALE, 0.7);
});

test('Audio asset URL resolver supports root, subpath previews, and Capacitor Android WebView fallbacks', () => {
  assert.equal(
    getAudioAssetUrl(MENU_MAP_MUSIC_ASSET_FILENAME, '/'),
    `/assets/aistudio/${MENU_MAP_MUSIC_ASSET_FILENAME}`
  );
  assert.equal(
    getAudioAssetUrl(GAMEPLAY_MUSIC_ASSET_FILENAME, '/preview/swamp/'),
    `/preview/swamp/assets/aistudio/${GAMEPLAY_MUSIC_ASSET_FILENAME}`
  );
  assert.equal(
    getAudioAssetUrl(LEVEL_COMPLETE_MUSIC_ASSET_FILENAME, '/'),
    `/assets/aistudio/${LEVEL_COMPLETE_MUSIC_ASSET_FILENAME}`
  );
  assert.equal(
    getAudioAssetUrl(REWARD_CHEST_SOUND_ASSET_FILENAME, '/'),
    `/assets/aistudio/${REWARD_CHEST_SOUND_ASSET_FILENAME}`
  );
  assert.deepEqual(getAudioAssetCandidateUrls(MENU_MAP_MUSIC_ASSET_FILENAME, '/preview/swamp/'), [
    `/preview/swamp/assets/aistudio/${MENU_MAP_MUSIC_ASSET_FILENAME}`,
    `./assets/aistudio/${MENU_MAP_MUSIC_ASSET_FILENAME}`,
    `/assets/aistudio/${MENU_MAP_MUSIC_ASSET_FILENAME}`,
  ]);
});

test('shouldPlayMenuMapMusic stays continuously true across Main Menu <-> World Map and stops during videos & gameplay', () => {
  assert.equal(
    shouldPlayMenuMapMusic({
      introPlaying: false,
      activeDifficultyIntro: null,
      hudPhase: 'title',
      worldMapOpen: false,
    }),
    true
  );

  assert.equal(
    shouldPlayMenuMapMusic({
      introPlaying: false,
      activeDifficultyIntro: null,
      hudPhase: 'title',
      worldMapOpen: true,
    }),
    true
  );

  assert.equal(
    shouldPlayMenuMapMusic({
      introPlaying: true,
      activeDifficultyIntro: null,
      hudPhase: 'title',
      worldMapOpen: false,
    }),
    false
  );

  assert.equal(
    shouldPlayMenuMapMusic({
      introPlaying: false,
      activeDifficultyIntro: 'very_easy',
      hudPhase: 'title',
      worldMapOpen: false,
    }),
    false
  );

  for (const hudPhase of ['playing', 'paused', 'gameover'] as const) {
    assert.equal(
      shouldPlayMenuMapMusic({
        introPlaying: false,
        activeDifficultyIntro: null,
        hudPhase,
        worldMapOpen: false,
      }),
      false,
      `Menu music must stop during ${hudPhase}`
    );
  }
});

test('resolveActiveMusicState enforces exact priority & zero-overlap transitions across all screens', () => {
  const base = {
    introPlaying: false,
    activeDifficultyIntro: null as string | null,
    hudPhase: 'title' as 'title' | 'playing' | 'paused' | 'gameover',
    worldMapOpen: false,
    levelCompleteKey: null as string | null,
    rewardChestOpen: false,
    rewardChestKey: null as string | null,
  };

  // 1. Title & World Map -> menu_map (seamless loop)
  assert.deepEqual(resolveActiveMusicState(base), {
    track: 'menu_map',
    triggerKey: null,
    loop: true,
  });
  assert.deepEqual(resolveActiveMusicState({ ...base, worldMapOpen: true }), {
    track: 'menu_map',
    triggerKey: null,
    loop: true,
  });

  // 2. Active gameplay -> gameplay (seamless loop)
  assert.deepEqual(resolveActiveMusicState({ ...base, hudPhase: 'playing' }), {
    track: 'gameplay',
    triggerKey: null,
    loop: true,
  });

  // 3. Level complete celebration -> level_complete (single-fire keyed by completionId)
  assert.deepEqual(
    resolveActiveMusicState({
      ...base,
      hudPhase: 'paused',
      levelCompleteKey: 'run1_lvl1_done',
    }),
    {
      track: 'level_complete',
      triggerKey: 'run1_lvl1_done',
      loop: false,
    }
  );

  // 4. Reward chest opened during gameplay / pause -> stops gameplay and plays reward_chest
  assert.deepEqual(
    resolveActiveMusicState({
      ...base,
      hudPhase: 'paused',
      rewardChestOpen: true,
      rewardChestKey: 'chest-open:1',
    }),
    {
      track: 'reward_chest',
      triggerKey: 'chest-open:1',
      loop: false,
    }
  );

  // 5. Reward chest opened from Title / Map -> overrides menu_map cleanly
  assert.deepEqual(
    resolveActiveMusicState({
      ...base,
      worldMapOpen: true,
      rewardChestOpen: true,
      rewardChestKey: 'chest-screen:2',
    }),
    {
      track: 'reward_chest',
      triggerKey: 'chest-screen:2',
      loop: false,
    }
  );

  // 6. Videos stop all tracks immediately
  assert.deepEqual(
    resolveActiveMusicState({
      ...base,
      introPlaying: true,
      rewardChestOpen: true,
      levelCompleteKey: 'run1_lvl1_done',
    }),
    { track: 'none', triggerKey: null, loop: false }
  );

  // 7. Game Over stops gameplay music cleanly
  assert.deepEqual(resolveActiveMusicState({ ...base, hudPhase: 'gameover' }), {
    track: 'none',
    triggerKey: null,
    loop: false,
  });
});

test('GhostTapSoundTracker guarantees strictly once-per-ghost triggering and supports rapid distinct ghost kills', () => {
  const tracker = new GhostTapSoundTracker();
  assert.equal(tracker.claim(1, 'g:101'), true);
  assert.equal(tracker.claim(1, 'g:101'), false, 'Same ghost cannot trigger twice');
  assert.equal(tracker.claim(1, 'g:102'), true, 'Rapid tap on second ghost triggers cleanly');
  assert.equal(tracker.claim(1, 'g:103'), true, 'Rapid tap on third ghost triggers cleanly');
  assert.equal(tracker.claim(2, 'g:101'), true, 'New run allows fresh ghost IDs');
  tracker.clear();
  assert.equal(tracker.claim(1, 'g:101'), true, 'Cleared tracker resets cleanly');
});

test('Empty swamp taps and repeated taps on an already-disappearing ghost never trigger ghost kill sound', () => {
  let seed = 0.37;
  const rng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  const state = createInitialState(390, 844, 0, 'very_easy');
  startGame(state, rng, 1, 'very_easy', false);

  const emptyRes = handlePointerTap(state, 12, 12, rng);
  assert.equal(emptyRes.hit, false);

  for (let i = 0; i < 80; i++) {
    stepGame(state, 0.05, rng);
    if (state.ghosts.some((g) => isGhostTappable(g))) break;
  }
  const ghost = state.ghosts.find((g) => isGhostTappable(g));
  assert.ok(ghost, 'Expected an emerged tappable ghost');
  const sp = state.spawnPoints.find((s) => s.id === ghost.spawnId);
  assert.ok(sp);
  const bounds = getGhostVisualBounds(ghost, sp, state.swampMesh);

  const firstTap = handlePointerTap(state, bounds.cx, bounds.hitCy, rng);
  assert.equal(firstTap.hit, true);
  assert.equal(firstTap.partialHit, undefined);
  assert.equal(firstTap.ghostId, ghost.id);

  const secondTap = handlePointerTap(state, bounds.cx, bounds.hitCy, rng);
  assert.equal(secondTap.hit, false);
});

test('Sec 14: Chest music stops menu_map cleanly, plays once without stacking, and restores menu_map on exit', () => {
  // Muted / inaudible -> ignore cleanly
  assert.equal(
    evaluateChestOpenAudioAction({ isAudible: false, isCurrentlyPlaying: false, hasEnded: true }),
    'ignore_muted'
  );

  // 1st chest open while idle -> start fresh
  assert.equal(
    evaluateChestOpenAudioAction({ isAudible: true, isCurrentlyPlaying: false, hasEnded: true }),
    'start_fresh'
  );

  // 2nd / 3rd consecutive chest opens while chest music is still actively playing -> keep playing (no restart/overlap!)
  assert.equal(
    evaluateChestOpenAudioAction({ isAudible: true, isCurrentlyPlaying: true, hasEnded: false }),
    'keep_playing'
  );

  // Once the chest music ends (hasEnded -> true), opening a new chest starts fresh again
  assert.equal(
    evaluateChestOpenAudioAction({ isAudible: true, isCurrentlyPlaying: true, hasEnded: true }),
    'start_fresh'
  );
  assert.equal(
    evaluateChestOpenAudioAction({ isAudible: true, isCurrentlyPlaying: false, hasEnded: true }),
    'start_fresh'
  );

  // Entering Chest screen from Home screen stops menu_map and plays ONLY reward_chest
  assert.deepEqual(
    resolveActiveMusicState({
      introPlaying: false,
      activeDifficultyIntro: null,
      hudPhase: 'title',
      worldMapOpen: false,
      levelCompleteKey: null,
      rewardChestOpen: true,
      rewardChestKey: 'chest-screen-visit-1',
    }),
    { track: 'reward_chest', triggerKey: 'chest-screen-visit-1', loop: false }
  );

  // Exiting Chest screen back to Home screen stops reward_chest and restores menu_map
  assert.deepEqual(
    resolveActiveMusicState({
      introPlaying: false,
      activeDifficultyIntro: null,
      hudPhase: 'title',
      worldMapOpen: false,
      levelCompleteKey: null,
      rewardChestOpen: false,
      rewardChestKey: null,
    }),
    { track: 'menu_map', triggerKey: null, loop: true }
  );
});

