import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ABILITY_DEFINITIONS } from './abilities';
import { CHARACTER_REGISTRY } from './characters';
import { COMBO_STEP_SIZE, getComboMultiplierForStreak } from './difficulty';
import {
  buildLevelGhostIntroEntry,
  getPendingLevelGhostIntro,
  IN_GAME_GHOST_INTRO_AUTO_DISMISS_MS,
  listAllLevel1To20GhostIntros,
  loadSeenLevelGhostIntroIds,
  markLevelGhostIntroSeen,
  resolveGhostIntroDisplayChannel,
  type LevelGhostIntroStorageLike,
} from './levelGhostIntros';
import { LEVEL_ITEM_GIFTS } from './levelItemGifts';
import {
  acquireNotificationPauseLock,
  createNotificationPauseGuardState,
  hasActiveNotificationPauseLock,
  releaseNotificationPauseLock,
  resetNotificationPauseGuard,
} from './notificationPauseGuard';
import {
  createInitialOnboardingTutorialState,
  resolveActiveOnboardingTutorialStep,
  shouldAutoCompleteTutorialLevel,
} from './onboardingTutorial';
import {
  resolveMainMenuStartAction,
  shouldShowStartConfirmBetweenLevels,
} from './startFlow';

function readSource(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function createMemoryStorage(): LevelGhostIntroStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

test('1. Combo X2 active indicator sits above bottom-left Combo HUD, is non-blocking, and triggers on real Combo X2 threshold', () => {
  assert.equal(COMBO_STEP_SIZE, 5);
  assert.equal(getComboMultiplierForStreak(4), 1);
  assert.equal(getComboMultiplierForStreak(5), 2);

  const hudSrc = readSource('src/components/GameHud.tsx');
  assert.ok(
    hudSrc.includes('data-testid="hud-combo-x2-active-notice"'),
    'GameHud must render the Combo X2 active badge'
  );
  assert.ok(
    hudSrc.includes('COMBO X2 AKTİF!'),
    'Combo X2 badge must clearly tell the player Combo X2 is active'
  );
  assert.ok(
    hudSrc.includes('Kombo sistemi aktif'),
    'Combo X2 badge must clearly communicate that the combo system is active'
  );
  assert.ok(
    hudSrc.includes('pointer-events-none absolute bottom-full'),
    'Combo X2 badge must sit directly above the bottom-left Combo HUD and remain non-blocking'
  );

  // Level 3 tutorial aligns with real Combo X2 activation
  const tutorialState = createInitialOnboardingTutorialState();
  const l3Before = resolveActiveOnboardingTutorialStep(tutorialState, {
    level: 3,
    levelCaught: 4,
    streak: 4,
  });
  assert.ok(l3Before && l3Before.id === 'tutorial_l3_combo');
  assert.equal(shouldAutoCompleteTutorialLevel(3, { level: 3, levelCaught: 4, streak: 4 }), false);
  assert.equal(shouldAutoCompleteTutorialLevel(3, { level: 3, levelCaught: 5, streak: 5 }), true);
});

test('2. Level 2 introduces ONLY Küçük Hayalet and removes premature Uzun/Şişman preview', () => {
  const tutorialState = createInitialOnboardingTutorialState();
  const l2Step = resolveActiveOnboardingTutorialStep(tutorialState, {
    level: 2,
    levelCaught: 0,
    streak: 0,
  });
  assert.ok(l2Step, 'Level 2 onboarding step must exist');
  assert.ok(
    l2Step.title.includes('Küçük Hayalet') || l2Step.instruction.includes('Küçük Hayalet'),
    'Level 2 tutorial must focus on Küçük Hayalet'
  );
  const combinedText = `${l2Step.badge} ${l2Step.title} ${l2Step.instruction}`.toLocaleLowerCase('tr-TR');
  assert.ok(
    !combinedText.includes('uzun'),
    'Level 2 tutorial must NOT prematurely mention Uzun Hayalet'
  );
  assert.ok(
    !combinedText.includes('şişman'),
    'Level 2 tutorial must NOT prematurely mention Şişman Hayalet'
  );

  const l2Ghost = buildLevelGhostIntroEntry(2);
  assert.ok(l2Ghost);
  assert.equal(l2Ghost.kind, 'small');
  assert.equal(l2Ghost.name, CHARACTER_REGISTRY.small.name);
});

test('3. Dual-mode ghost intro (Case A vs Case B): never duplicates, never skips, and respects seen persistence', () => {
  const storage = createMemoryStorage();
  let seen = loadSeenLevelGhostIntroIds(storage);

  // Case A: Level 1 opens WITH StartConfirmModal -> shows ONLY inside start_confirm
  const l1CaseA = resolveGhostIntroDisplayChannel({
    level: 1,
    seenIds: seen,
    startConfirmOpen: true,
    isAdminTest: false,
  });
  assert.equal(l1CaseA.channel, 'start_confirm');
  assert.equal(l1CaseA.entry?.introId, 'L1:normal');

  // After StartConfirmModal marks L1:normal seen, Case B never fires on Level 1
  seen = markLevelGhostIntroSeen(l1CaseA.entry!.introId, storage);
  const l1AfterConfirm = resolveGhostIntroDisplayChannel({
    level: 1,
    seenIds: seen,
    startConfirmOpen: false,
    isAdminTest: false,
  });
  assert.equal(l1AfterConfirm.channel, 'none');
  assert.equal(l1AfterConfirm.entry, null);

  // Case B: Direct transition Level 1 -> Level 2 WITHOUT StartConfirmModal -> shows compact in_game_notice
  assert.equal(shouldShowStartConfirmBetweenLevels(), false);
  const l2CaseB = resolveGhostIntroDisplayChannel({
    level: 2,
    seenIds: seen,
    startConfirmOpen: false,
    isAdminTest: false,
  });
  assert.equal(l2CaseB.channel, 'in_game_notice');
  assert.equal(l2CaseB.entry?.introId, 'L2:small');

  // Once dismissed and marked seen, never appears again
  seen = markLevelGhostIntroSeen(l2CaseB.entry!.introId, storage);
  assert.equal(getPendingLevelGhostIntro(2, seen), null);
  assert.equal(
    resolveGhostIntroDisplayChannel({
      level: 2,
      seenIds: seen,
      startConfirmOpen: false,
    }).channel,
    'none'
  );

  // Admin test mode never shows intros
  assert.equal(
    resolveGhostIntroDisplayChannel({
      level: 3,
      seenIds: seen,
      startConfirmOpen: false,
      isAdminTest: true,
    }).channel,
    'none'
  );

  // Every unlock entry strictly matches real unlock levels in characters.ts
  const allEntries = listAllLevel1To20GhostIntros();
  for (const entry of allEntries) {
    if (!entry.isBoss) {
      assert.equal(
        CHARACTER_REGISTRY[entry.kind].unlockLevel,
        entry.level,
        `Ghost ${entry.kind} must only be introduced on its exact unlock level`
      );
    }
  }
  assert.ok(IN_GAME_GHOST_INTRO_AUTO_DISMISS_MS >= 3000 && IN_GAME_GHOST_INTRO_AUTO_DISMISS_MS <= 5000);
});

test('4. Item tutorials remove Nasıl Kullanılır completely and show concise accurate descriptions matching abilities.ts', () => {
  const modalSrc = readSource('src/components/LevelItemGiftModal.tsx');
  const giftsSrc = readSource('src/game/levelItemGifts.ts');

  assert.ok(!modalSrc.includes('Nasıl Kullanılır'), 'LevelItemGiftModal must not contain Nasıl Kullanılır');
  assert.ok(!modalSrc.includes('gift-modal-how-to-use'), 'How-to-use block must be removed');
  assert.ok(!giftsSrc.includes('howToUse'), 'levelItemGifts must not keep obsolete howToUse text');
  assert.ok(modalSrc.includes('<ShopItemArt'), 'LevelItemGiftModal must display item icon');
  assert.ok(modalSrc.includes('data-testid="gift-modal-description"'), 'LevelItemGiftModal must display short description below icon');

  assert.equal(LEVEL_ITEM_GIFTS.length, 5);
  for (const gift of LEVEL_ITEM_GIFTS) {
    const def = ABILITY_DEFINITIONS[gift.abilityId];
    assert.ok(
      gift.whatItDoes.includes(`${def.durationSec} saniye`),
      `${gift.displayName} description must accurately reflect ${def.durationSec}s real duration`
    );
    assert.ok(
      gift.whatItDoes.length <= 100,
      `${gift.displayName} description must stay short and clean`
    );
  }
});

test('5. Pause-safe notification guard pauses during notices, resumes cleanly, preserves pre-existing manual pause, and handles stacked locks', () => {
  // Single notice while playing -> pauses on open, resumes on close
  let state = createNotificationPauseGuardState();
  let t = acquireNotificationPauseLock(state, 'ghost_intro', 'playing');
  state = t.nextState;
  assert.equal(t.action, 'pause');
  assert.equal(hasActiveNotificationPauseLock(state), true);

  t = releaseNotificationPauseLock(state, 'ghost_intro');
  state = t.nextState;
  assert.equal(t.action, 'resume');
  assert.equal(hasActiveNotificationPauseLock(state), false);

  // Pre-existing manual pause -> MUST NOT auto-resume when notification closes
  t = acquireNotificationPauseLock(state, 'ghost_intro', 'paused');
  state = t.nextState;
  assert.equal(t.action, 'none');
  assert.equal(state.shouldResumeWhenUnlocked, false);

  t = releaseNotificationPauseLock(state, 'ghost_intro');
  state = t.nextState;
  assert.equal(t.action, 'none', 'Closing a notice must never auto-resume an already paused game');

  // Stacked notifications (ghost_intro + item_gift) -> must remain paused until BOTH close
  t = acquireNotificationPauseLock(state, 'ghost_intro', 'playing');
  state = t.nextState;
  assert.equal(t.action, 'pause');

  t = acquireNotificationPauseLock(state, 'item_gift', 'paused', { alreadyPausedByTrigger: true });
  state = t.nextState;
  assert.equal(t.action, 'none');

  t = releaseNotificationPauseLock(state, 'ghost_intro');
  state = t.nextState;
  assert.equal(t.action, 'none', 'Must stay paused while item_gift lock is still held');
  assert.equal(hasActiveNotificationPauseLock(state), true);

  t = releaseNotificationPauseLock(state, 'item_gift');
  state = t.nextState;
  assert.equal(t.action, 'resume', 'Must resume cleanly once final lock releases');
  assert.equal(hasActiveNotificationPauseLock(state), false);

  // Trigger that already called pauseGame (SwampCanvas onItemIntroReady)
  t = acquireNotificationPauseLock(state, 'item_gift', 'playing', { alreadyPausedByTrigger: true });
  state = t.nextState;
  assert.equal(t.action, 'none');
  t = releaseNotificationPauseLock(state, 'item_gift');
  state = t.nextState;
  assert.equal(t.action, 'resume');

  // Reset clears everything cleanly
  state = acquireNotificationPauseLock(state, 'ghost_intro', 'playing').nextState;
  state = resetNotificationPauseGuard();
  assert.equal(hasActiveNotificationPauseLock(state), false);
});

test('6. Existing StartConfirmModal opening conditions remain completely untouched', () => {
  assert.equal(shouldShowStartConfirmBetweenLevels(), false);
  const startNoVideo = resolveMainMenuStartAction({
    difficulty: 'normal',
    nextPlayableLevel: 1,
    shouldPlayIntroVideo: false,
  });
  assert.equal(startNoVideo.action, 'open_start_confirm');
  assert.equal(startNoVideo.level, 1);

  const startWithVideo = resolveMainMenuStartAction({
    difficulty: 'normal',
    nextPlayableLevel: 1,
    shouldPlayIntroVideo: true,
  });
  assert.equal(startWithVideo.action, 'play_difficulty_intro');

  // GameHud suppresses full pause modal when ghostIntroNoticeOpen is true
  const hudSrc = readSource('src/components/GameHud.tsx');
  assert.ok(hudSrc.includes('!ghostIntroNoticeOpen'), 'GameHud must suppress Pause Menu during in-game ghost intro notice');
});
