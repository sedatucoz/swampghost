import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ACTIVE_DIFFICULTY_ORDER,
  DEFAULT_DIFFICULTY,
  DIFFICULTY_DISPLAY_NAMES,
  DIFFICULTY_PROFILES,
  normalizeActiveDifficultyId,
} from './difficulty';
import {
  resolveVictoryGhostLineup,
  VICTORY_GHOST_LINEUP_MAP1,
  VICTORY_GHOST_LINEUP_MAP2,
} from './levelCompleteLineup';
import {
  createInitialOnboardingTutorialState,
  getNextIncompleteTutorialLevel,
  hasInterruptedOnboardingTutorial,
  markTutorialLevelCompleted,
  markTutorialStarted,
  skipOnboardingTutorial,
  TUTORIAL_SKIP_CONFIRM_MESSAGE,
} from './onboardingTutorial';
import {
  COMBO_VISUAL_MILESTONES,
  createInitialComboVisualTrackerState,
  evaluateComboVisualTransition,
} from './comboMilestones';

test('1. 3-tier difficulty system: KOLAY, NORMAL (default), USTA with legacy migration and zero old labels', () => {
  assert.deepEqual([...ACTIVE_DIFFICULTY_ORDER], ['easy', 'normal', 'master']);
  assert.equal(DEFAULT_DIFFICULTY, 'normal');

  assert.equal(DIFFICULTY_PROFILES.easy.label, 'KOLAY');
  assert.equal(DIFFICULTY_PROFILES.normal.label, 'NORMAL');
  assert.equal(DIFFICULTY_PROFILES.master.label, 'USTA');

  assert.equal(normalizeActiveDifficultyId('very_easy'), 'easy');
  assert.equal(normalizeActiveDifficultyId('easy'), 'easy');
  assert.equal(normalizeActiveDifficultyId('normal'), 'normal');
  assert.equal(normalizeActiveDifficultyId('hard'), 'normal');
  assert.equal(normalizeActiveDifficultyId('master'), 'master');
  assert.equal(normalizeActiveDifficultyId(undefined), 'normal');
  assert.equal(normalizeActiveDifficultyId('unknown_value'), 'normal');

  const legacyForbidden = ['BEBEK', 'ÇOCUK', 'ERGEN', 'YETİŞKİN'];
  for (const profile of Object.values(DIFFICULTY_PROFILES)) {
    for (const oldLabel of legacyForbidden) {
      assert.ok(
        !profile.label.toUpperCase().includes(oldLabel),
        `Legacy label ${oldLabel} must not appear in DIFFICULTY_PROFILES.label`
      );
    }
  }
  for (const name of Object.values(DIFFICULTY_DISPLAY_NAMES)) {
    for (const oldLabel of legacyForbidden) {
      assert.ok(
        !name.toUpperCase().includes(oldLabel),
        `Legacy label ${oldLabel} must not appear in DIFFICULTY_DISPLAY_NAMES`
      );
    }
  }
});

test('2. Level Complete 5-ghost lineup: canonical Map 1 order, NO Rare ghost, silhouettes & first-clear reveal', () => {
  assert.deepEqual(
    VICTORY_GHOST_LINEUP_MAP1.map((g) => g.id),
    ['normal', 'small', 'tall', 'fat', 'fast']
  );
  assert.ok(
    !VICTORY_GHOST_LINEUP_MAP1.some((g) => (g.id as string) === 'rare'),
    'Rare ghost must never appear in Map 1 Level Complete lineup'
  );
  assert.deepEqual(
    VICTORY_GHOST_LINEUP_MAP2.map((g) => g.id),
    ['scholar', 'scary', 'fiery', 'prankster', 'wealthy']
  );

  // Level 1 first clear: Normal is newly_unlocked, all other 4 are locked silhouettes
  const l1 = resolveVictoryGhostLineup({
    completedLevel: 1,
    highestReachedLevel: 1,
    isFirstClearOfLevel: true,
  });
  assert.deepEqual(
    l1.map((g) => [g.id, g.state]),
    [
      ['normal', 'newly_unlocked'],
      ['small', 'locked'],
      ['tall', 'locked'],
      ['fat', 'locked'],
      ['fast', 'locked'],
    ]
  );

  // Level 2 first clear: Normal unlocked, Small newly_unlocked, Tall/Fat/Fast silhouettes
  const l2 = resolveVictoryGhostLineup({
    completedLevel: 2,
    highestReachedLevel: 2,
    isFirstClearOfLevel: true,
  });
  assert.deepEqual(
    l2.map((g) => [g.id, g.state]),
    [
      ['normal', 'unlocked'],
      ['small', 'newly_unlocked'],
      ['tall', 'locked'],
      ['fat', 'locked'],
      ['fast', 'locked'],
    ]
  );

  // Level 5 first clear: all 5 visible, Fat newly_unlocked
  const l5 = resolveVictoryGhostLineup({
    completedLevel: 5,
    highestReachedLevel: 5,
    isFirstClearOfLevel: true,
  });
  assert.deepEqual(
    l5.map((g) => [g.id, g.state]),
    [
      ['normal', 'unlocked'],
      ['small', 'unlocked'],
      ['tall', 'unlocked'],
      ['fat', 'newly_unlocked'],
      ['fast', 'unlocked'],
    ]
  );

  // Level 11 first clear: switches to Map 2 lineup with Bilge newly_unlocked
  const l11 = resolveVictoryGhostLineup({
    completedLevel: 11,
    highestReachedLevel: 11,
    isFirstClearOfLevel: true,
  });
  assert.deepEqual(
    l11.map((g) => [g.id, g.state]),
    [
      ['scholar', 'newly_unlocked'],
      ['scary', 'locked'],
      ['fiery', 'locked'],
      ['prankster', 'locked'],
      ['wealthy', 'locked'],
    ]
  );
});

test('3. Onboarding tutorial skip confirmation message, mid-tutorial resume detection, and permanent skip', () => {
  assert.equal(TUTORIAL_SKIP_CONFIRM_MESSAGE, 'Eğitimi atlamak istediğine emin misin?');

  const initial = createInitialOnboardingTutorialState();
  assert.equal(hasInterruptedOnboardingTutorial(initial), false);
  assert.equal(getNextIncompleteTutorialLevel(initial), 1);

  const startedL1 = markTutorialStarted(initial, 1);
  assert.equal(startedL1.hasStarted, true);
  assert.equal(startedL1.lastActiveLevel, 1);
  assert.equal(hasInterruptedOnboardingTutorial(startedL1), true);

  const afterL1Done = markTutorialLevelCompleted(startedL1, 1);
  assert.equal(getNextIncompleteTutorialLevel(afterL1Done), 2);
  assert.equal(hasInterruptedOnboardingTutorial(afterL1Done), true);

  // Skipping permanently clears interrupted state and disables future prompts
  const skipped = skipOnboardingTutorial(afterL1Done);
  assert.equal(skipped.skipped, true);
  assert.equal(skipped.enabled, false);
  assert.equal(hasInterruptedOnboardingTutorial(skipped), false);

  // Completing all 5 levels clears interrupted state
  let completedAll = startedL1;
  for (const lvl of [1, 2, 3, 4, 5]) {
    completedAll = markTutorialLevelCompleted(completedAll, lvl);
  }
  assert.equal(getNextIncompleteTutorialLevel(completedAll), null);
  assert.equal(hasInterruptedOnboardingTutorial(completedAll), false);
});

test('4. Combo milestone visual tracker: start flash, rising aura tiers, exact 5/10/20/30/50 triggers, and clean break reset', () => {
  assert.deepEqual([...COMBO_VISUAL_MILESTONES], [5, 10, 20, 30, 50]);

  let tracker = createInitialComboVisualTrackerState();

  // 0 -> 1 triggers comboStarted, no milestone
  let res = evaluateComboVisualTransition(tracker, 1);
  tracker = res.nextState;
  assert.equal(res.comboStarted, true);
  assert.equal(res.triggeredMilestone, null);
  assert.equal(res.edgeGlowTier, 0);

  // 1 -> 4 does not re-trigger start flash, raises edgeGlowTier to 1
  res = evaluateComboVisualTransition(tracker, 4);
  tracker = res.nextState;
  assert.equal(res.comboStarted, false);
  assert.equal(res.triggeredMilestone, null);
  assert.equal(res.edgeGlowTier, 1);

  // Exact milestone triggers once each
  for (const m of [5, 10, 20, 30, 50] as const) {
    res = evaluateComboVisualTransition(tracker, m);
    tracker = res.nextState;
    assert.equal(res.triggeredMilestone, m, `Must trigger milestone ${m}x`);
    // Same or intermediate combo must NOT re-trigger
    const repeat = evaluateComboVisualTransition(tracker, m + 1);
    tracker = repeat.nextState;
    assert.equal(repeat.triggeredMilestone, null, `Must not re-trigger after ${m}x`);
  }
  assert.equal(res.edgeGlowTier, 3);

  // Breaking combo resets state completely
  const broken = evaluateComboVisualTransition(tracker, 0);
  tracker = broken.nextState;
  assert.equal(broken.comboBroken, true);
  assert.equal(broken.edgeGlowTier, 0);
  assert.equal(tracker.reachedMilestones.length, 0);

  // Reaching 5x again in a new streak triggers cleanly
  const newStart = evaluateComboVisualTransition(tracker, 1);
  tracker = newStart.nextState;
  assert.equal(newStart.comboStarted, true);
  const again5 = evaluateComboVisualTransition(tracker, 5);
  assert.equal(again5.triggeredMilestone, 5);
});

test('5. Shop tabs order keeps Altın ve Kristal (crystals) strictly LAST and LevelCompleteModal has zero currency/item icons', () => {
  const shopSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/GhostShopModal.tsx'),
    'utf8'
  );
  const tabsMatch = shopSource.match(
    /export const PREMIUM_SHOP_TABS:[\s\S]*?=\s*\[([\s\S]*?)\];/
  );
  assert.ok(tabsMatch, 'PREMIUM_SHOP_TABS must exist in GhostShopModal.tsx');
  const tabIds = Array.from(tabsMatch[1].matchAll(/id:\s*'([^']+)'/g)).map((m) => m[1]);
  assert.deepEqual(tabIds, ['special_offers', 'magic_items', 'daily_deals', 'crystals']);
  assert.equal(tabIds[tabIds.length - 1], 'crystals');

  const levelCompleteSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/LevelCompleteModal.tsx'),
    'utf8'
  );
  assert.ok(
    !levelCompleteSource.includes('SwampCrystalIcon') &&
      !levelCompleteSource.includes('GoldCoinIcon') &&
      !levelCompleteSource.includes('getAbilityIcon'),
    'LevelCompleteModal must not render any gold, crystal, gem, or item/ability icons'
  );
});
