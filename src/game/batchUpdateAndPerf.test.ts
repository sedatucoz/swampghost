import assert from 'node:assert/strict';
import test from 'node:test';
import {
  resolveMainMenuStartAction,
  resolveMapLevelSelectAction,
  resolvePostDifficultyIntroAction,
  resolvePostOpeningIntroAction,
  shouldShowStartConfirmBetweenLevels,
} from './startFlow';
import {
  getPendingLevelGhostIntro,
  resolveGhostIntroDisplayChannel,
} from './levelGhostIntros';
import {
  ITEM_INTRO_AUTO_DISMISS_MS,
  LEVEL_ITEM_GIFTS,
} from './levelItemGifts';
import { computeMultiHitBadgePlacement } from './renderer';
import { createInitialState, handlePointerTap, startGame } from './engine';
import {
  createInitialDifficultyMapStore,
  getHighestCompletedLevelFromMapStore,
  recordLevelCompletionForDifficulty,
} from './mapProgress';
import {
  buildPlayerProfileOverview,
  computePlayerAccountLevel,
  DEFAULT_PLAYER_SETTINGS,
  loadPlayerSettings,
  normalizePlayerSettings,
  savePlayerSettings,
} from './playerSystems';
import { createInitialGoldWallet } from './goldEconomy';
import { createInitialProgressionState } from './progressionSystem';
import {
  analyzeDeviceHardware,
  DEFAULT_PERFORMANCE_MODE,
  DynamicPerformanceMonitor,
  getPerformanceProfileSpec,
  PERFORMANCE_MODE_ORDER,
  PERFORMANCE_PROFILES,
  resolveCanvasDprForProfile,
  resolveEffectivePerformanceProfile,
  shouldRenderFrameForProfile,
} from './performanceProfile';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

// ----------------------------------------------------------------------------
// 1. World Map Entry -> Always Opens StartConfirmModal ("Oyuna Başla")
// ----------------------------------------------------------------------------
test('Item 1: Selecting any unlocked level from the World Map opens StartConfirmModal for that exact level', () => {
  for (const lv of [1, 2, 5, 10, 15, 20]) {
    const decision = resolveMapLevelSelectAction({ difficulty: 'normal', level: lv });
    assert.equal(decision.action, 'open_start_confirm');
    assert.equal(decision.showStartConfirm, true);
    assert.equal(decision.difficulty, 'normal');
    assert.equal(decision.level, lv);
  }
  // Between-level continuation remains direct without repeating StartConfirmModal
  assert.equal(shouldShowStartConfirmBetweenLevels(), false);
});

// ----------------------------------------------------------------------------
// 2. Newly Unlocked Ghost Intro Inside StartConfirmModal + Zero Duplicates
// ----------------------------------------------------------------------------
test('Item 2: Entering an unlock level via Map shows ONLY that level ghost inside StartConfirmModal and never duplicates in-game', () => {
  const lv2Intro = getPendingLevelGhostIntro(2, []);
  assert.ok(lv2Intro, 'Level 2 introduces Küçük Hayalet');
  assert.equal(lv2Intro.kind, 'small');

  // Inside StartConfirmModal, display channel is strictly start_confirm
  const modalDecision = resolveGhostIntroDisplayChannel({
    level: 2,
    seenIds: [],
    startConfirmOpen: true,
  });
  assert.equal(modalDecision.channel, 'start_confirm');
  assert.equal(modalDecision.entry?.kind, 'small');

  // Once marked seen on StartConfirmModal continue, neither modal nor in-game notice fires again
  const seenAfterConfirm = [lv2Intro.introId];
  assert.equal(getPendingLevelGhostIntro(2, seenAfterConfirm), null);
  const afterSeenDecision = resolveGhostIntroDisplayChannel({
    level: 2,
    seenIds: seenAfterConfirm,
    startConfirmOpen: false,
  });
  assert.equal(afterSeenDecision.channel, 'none');
  assert.equal(afterSeenDecision.entry, null);
});

// ----------------------------------------------------------------------------
// 3. First Install Flow: Video 1 -> Video 2 -> Level 1 StartConfirmModal (Normal Hayalet)
// ----------------------------------------------------------------------------
test('Item 3: First install plays Video 1 -> Main Screen, BAŞLAT triggers Video 2 -> World Map, and returning users skip videos directly to World Map', () => {
  // Clean first install: Video 1 finishes directly to Main Screen (NEVER auto-starts Video 2)
  const afterVideo1 = resolvePostOpeningIntroAction({
    difficulty: 'normal',
    shouldPlaySecondIntroVideo: true,
    highestCompletedLevel: 0,
    autostart: false,
  });
  assert.deepEqual(afterVideo1, { action: 'enter_main_menu' });

  // Clicking BAŞLAT on Main Menu is the sole trigger for Video 2 when unseen
  const firstMenuStart = resolveMainMenuStartAction({
    difficulty: 'normal',
    nextPlayableLevel: 1,
    shouldPlayIntroVideo: true,
  });
  assert.deepEqual(firstMenuStart, {
    action: 'play_difficulty_intro',
    difficulty: 'normal',
  });

  // Strictly after Video 2 finishes -> launches Level 1 directly (never bounces to World Map or Main Menu)
  const afterVideo2 = resolvePostDifficultyIntroAction({
    difficulty: 'normal',
    nextPlayableLevel: 1,
  });
  assert.equal(afterVideo2.action, 'start_level_direct');
  assert.equal(afterVideo2.level, 1);
  assert.equal(afterVideo2.returnToMainMenu, false);

  // Level 1 StartConfirmModal (opened when selecting Level 1 on World Map) shows Normal Hayalet
  const lv1Intro = getPendingLevelGhostIntro(1, []);
  assert.ok(lv1Intro);
  assert.equal(lv1Intro.kind, 'normal');
  assert.equal(lv1Intro.name, 'Normal Hayalet');

  // Returning player after Video 1 goes to Main Menu cleanly
  const returningAfterV1 = resolvePostOpeningIntroAction({
    difficulty: 'normal',
    shouldPlaySecondIntroVideo: false,
    highestCompletedLevel: 3,
    autostart: false,
  });
  assert.deepEqual(returningAfterV1, { action: 'enter_main_menu' });

  // Main Menu Start when Video 2 is already watched launches next playable level directly without replaying Video 2
  const menuStart = resolveMainMenuStartAction({
    difficulty: 'normal',
    nextPlayableLevel: 4,
    shouldPlayIntroVideo: false,
  });
  assert.deepEqual(menuStart, {
    action: 'start_level_direct',
    difficulty: 'normal',
    level: 4,
  });
});

// ----------------------------------------------------------------------------
// 5. Level 2-6 Item Tutorials: Auto-Continue (2-3s) & Clean Descriptions
// ----------------------------------------------------------------------------
test('Item 5: Level 2-6 item gifts auto-continue within 2-3s and have concise descriptions without "Nasıl Kullanılır?"', () => {
  assert.ok(
    ITEM_INTRO_AUTO_DISMISS_MS >= 2000 && ITEM_INTRO_AUTO_DISMISS_MS <= 3000,
    `Auto-dismiss duration ${ITEM_INTRO_AUTO_DISMISS_MS}ms must be within 2000-3000ms`
  );
  assert.equal(LEVEL_ITEM_GIFTS.length, 5);
  for (const gift of LEVEL_ITEM_GIFTS) {
    assert.ok(gift.whatItDoes.length > 10 && gift.whatItDoes.length <= 120);
    assert.ok(!gift.whatItDoes.toLowerCase().includes('nasıl kullanılır'));
  }
});

// ----------------------------------------------------------------------------
// 6 & 7. Centered-Above Multi-Hit Counter for Ghosts & Bosses + Zero "DOKUNUŞ KALDI" Text
// ----------------------------------------------------------------------------
test('Items 6 & 7: Remaining-tap badge centers directly ABOVE both multi-hit ghosts and Bosses across viewports', () => {
  const ghostBadge = computeMultiHitBadgePlacement({
    minX: 150,
    maxX: 250,
    minY: 320,
    maxY: 460,
    hp: 3,
    viewportWidth: 390,
    viewportHeight: 844,
  });
  assert.equal(ghostBadge.side, 'top');
  assert.equal(ghostBadge.label, '3');
  assert.equal(ghostBadge.cx, 200, 'Badge must be horizontally centered on ghost');
  assert.ok(
    ghostBadge.cy + ghostBadge.radius < 320,
    'Badge must sit strictly above ghost top edge minY'
  );

  // Horizontal movement tracking
  const movedBadge = computeMultiHitBadgePlacement({
    minX: 220,
    maxX: 320,
    minY: 280,
    maxY: 420,
    hp: 2,
    viewportWidth: 390,
    viewportHeight: 844,
  });
  assert.equal(movedBadge.cx, 270);
  assert.ok(movedBadge.cy < ghostBadge.cy, 'Moves upward synchronously with ghost');

  // Boss centered-above placement (desktop & mobile)
  const bossBadge = computeMultiHitBadgePlacement({
    minX: 520,
    maxX: 760,
    minY: 300,
    maxY: 560,
    hp: 50,
    viewportWidth: 1280,
    viewportHeight: 800,
    isBoss: true,
  });
  assert.equal(bossBadge.side, 'top');
  assert.equal(bossBadge.label, '50');
  assert.equal(bossBadge.cx, 640, 'Boss badge must be centered horizontally above Boss');
  assert.ok(
    bossBadge.cy + bossBadge.radius < 300,
    'Boss badge must sit directly above Boss top edge'
  );
});

test('Item 7: Partial Boss hits NEVER emit "DOKUNUŞ KALDI" floating text', () => {
  const state = createInitialState(390, 844, 0, 'normal');
  startGame(state, () => 0.5, 10, 'normal', false);
  state.levelPrepTimer = 0;

  // Ensure Boss is emerged and tappable
  const boss = state.ghosts.find((g) => g.isBoss && g.boss);
  assert.ok(boss && boss.boss, 'Level 10 spawns Rare Boss');
  boss.lifecycle = 'hovering';
  boss.emergeProgress = 1;
  boss.opacity = 1;
  boss.phaseTime = 0.5;
  boss.phaseDuration = 10;

  const sp = state.spawnPoints.find((s) => s.id === boss.spawnId);
  assert.ok(sp);
  const hpBefore = boss.boss.hp;
  const tapRes = handlePointerTap(state, sp.x, sp.y - 60);
  assert.equal(tapRes.bossHit, true);
  assert.equal(boss.boss.hp, hpBefore - 1);

  const activeTexts = state.floatingTexts.filter((ft) => ft.active).map((ft) => ft.text);
  for (const txt of activeTexts) {
    assert.ok(
      !txt.toLowerCase().includes('dokunuş'),
      `Boss hit must NOT emit "dokunuş kaldı" text, found: "${txt}"`
    );
  }
});

// ----------------------------------------------------------------------------
// 8. Player Level System = Highest Successfully Completed Level
// ----------------------------------------------------------------------------
test('Item 8: Player Level strictly equals highest successfully completed level (0 -> 1 -> 5 -> 20)', () => {
  let store = createInitialDifficultyMapStore();
  // Brand new account: Level 1 is unlocked, 0 levels completed -> Player Level = 0
  assert.equal(getHighestCompletedLevelFromMapStore(store), 0);
  assert.equal(computePlayerAccountLevel(99999, 0).level, 0);

  // Complete Level 1 -> Level 2 unlocks, Player Level MUST be 1 (not 2!)
  store = recordLevelCompletionForDifficulty(store, 'normal', 1, 1200, 3, {
    escapedCount: 0,
    earnedXp: 350,
  }).nextStore;
  assert.equal(store.byDifficulty.normal.highestUnlockedLevel, 2);
  assert.equal(getHighestCompletedLevelFromMapStore(store), 1);

  // Complete Levels 2..5 -> Level 6 unlocks, Player Level MUST be 5 (not 6!)
  for (let lv = 2; lv <= 5; lv++) {
    store = recordLevelCompletionForDifficulty(store, 'normal', lv, 1500, 3, {
      escapedCount: 0,
      earnedXp: 400,
    }).nextStore;
  }
  assert.equal(store.byDifficulty.normal.highestUnlockedLevel, 6);
  assert.equal(getHighestCompletedLevelFromMapStore(store), 5);

  // Build Profile Overview and verify playerLevel === 5 (ignores massive XP & unlocked Level 6)
  const overview = buildPlayerProfileOverview({
    profile: {
      uid: 'test',
      username: 'TestOyuncu',
      usernameLower: 'testoyuncu',
      isGuest: true,
      bestScore: 5000,
      totalGames: 12,
      bestLevel: 6,
      bestVeryEasy: 0,
      bestEasy: 0,
      bestNormal: 5000,
      bestHard: 0,
      bestMaster: 0,
      totalXp: 500000,
      totalCoins: 100,
      extraLives: 0,
      totalLivesCollected: 0,
      bestCombo: 10,
      caughtGiant: 0,
      caughtScary: 0,
      caughtScholar: 0,
      caughtFiery: 0,
      caughtPrankster: 0,
      caughtWealthy: 0,
      walletMigrated: true,
    },
    goldWallet: createInitialGoldWallet(100),
    mapProgressStore: store,
    progression: createInitialProgressionState(),
  });
  assert.equal(overview.playerLevel, 5);

  // Complete through Level 20 -> Player Level = 20
  for (let lv = 6; lv <= 20; lv++) {
    store = recordLevelCompletionForDifficulty(store, 'normal', lv, 2500, 3, {
      escapedCount: 0,
      earnedXp: 600,
    }).nextStore;
  }
  assert.equal(getHighestCompletedLevelFromMapStore(store), 20);
});

// ----------------------------------------------------------------------------
// 10. Automatic + Manual Device Performance Profile System
// ----------------------------------------------------------------------------
test('Item 10: Hardware classifier accurately picks eco / balanced / high profiles', () => {
  assert.equal(
    analyzeDeviceHardware({
      hardwareConcurrency: 2,
      deviceMemoryGb: 2,
      screenWidth: 360,
      screenHeight: 740,
      devicePixelRatio: 2,
      gpuRenderer: 'Mali-G31',
    }),
    'eco'
  );

  assert.equal(
    analyzeDeviceHardware({
      hardwareConcurrency: 4,
      deviceMemoryGb: 4,
      screenWidth: 390,
      screenHeight: 844,
      devicePixelRatio: 2,
      gpuRenderer: 'Adreno (TM) 640',
    }),
    'balanced'
  );

  assert.equal(
    analyzeDeviceHardware({
      hardwareConcurrency: 8,
      deviceMemoryGb: 8,
      screenWidth: 1280,
      screenHeight: 800,
      devicePixelRatio: 2,
      gpuRenderer: 'Apple M2 GPU',
    }),
    'high'
  );
});

test('Item 10: DynamicPerformanceMonitor downgrades smoothly under sustained lag without rapid flicker and respects manual lock', () => {
  const monitor = new DynamicPerformanceMonitor({
    initialProfile: 'high',
    windowSize: 20,
    downgradeCooldownMs: 4000,
    upgradeCooldownMs: 8000,
  });

  // Single brief lag window does NOT immediately switch (hysteresis)
  let t = 5000;
  let result: string | null = null;
  for (let i = 0; i < 20; i++) {
    t += 38;
    result = monitor.recordFrame(38, t);
  }
  assert.equal(result, null, '1st lag window should not trigger instant downgrade');
  assert.equal(monitor.getProfile(), 'high');

  // 2nd consecutive sustained lag window downgrades high -> balanced
  for (let i = 0; i < 20; i++) {
    t += 38;
    result = monitor.recordFrame(38, t);
  }
  assert.equal(result, 'balanced');
  assert.equal(monitor.getProfile(), 'balanced');

  // Immediately continuing lag during cooldown must NOT flicker straight to eco
  for (let i = 0; i < 40; i++) {
    t += 45;
    result = monitor.recordFrame(45, t);
  }
  assert.equal(result, null, 'Cooldown blocks rapid oscillation');
  assert.equal(monitor.getProfile(), 'balanced');

  // Manual profile ALWAYS overrides auto monitor; switching back to auto re-enables auto profile
  assert.equal(resolveEffectivePerformanceProfile('high', 'eco'), 'high');
  assert.equal(resolveEffectivePerformanceProfile('eco', 'high'), 'eco');
  assert.equal(resolveEffectivePerformanceProfile('balanced', 'high'), 'balanced');
  assert.equal(resolveEffectivePerformanceProfile('auto', 'balanced'), 'balanced');

  // DPR & frame pacing specs match the 3 tiers
  assert.equal(resolveCanvasDprForProfile(3, getPerformanceProfileSpec('high')), 2.0);
  assert.equal(resolveCanvasDprForProfile(3, getPerformanceProfileSpec('balanced')), 1.5);
  assert.equal(resolveCanvasDprForProfile(3, getPerformanceProfileSpec('eco')), 1.0);
  assert.equal(shouldRenderFrameForProfile(16, PERFORMANCE_PROFILES.high), true);
  assert.equal(shouldRenderFrameForProfile(16, PERFORMANCE_PROFILES.eco), false);
  assert.equal(shouldRenderFrameForProfile(33, PERFORMANCE_PROFILES.eco), true);
});

test('Item 10: Performance mode defaults to auto and persists cleanly in PlayerSettingsState', () => {
  const storage = createMemoryStorage();
  assert.equal(DEFAULT_PERFORMANCE_MODE, 'auto');
  assert.deepEqual(PERFORMANCE_MODE_ORDER, ['auto', 'high', 'balanced', 'eco']);
  assert.equal(DEFAULT_PLAYER_SETTINGS.performanceMode, 'auto');

  // Legacy saves without performanceMode safely default to 'auto'
  const legacyNormalized = normalizePlayerSettings({ musicVolume: 50, sfxVolume: 70 });
  assert.equal(legacyNormalized.performanceMode, 'auto');

  // Saving & reloading manual choice preserves exact selection
  savePlayerSettings({ ...DEFAULT_PLAYER_SETTINGS, performanceMode: 'eco' }, storage);
  const reloaded = loadPlayerSettings(storage);
  assert.equal(reloaded.performanceMode, 'eco');
});
