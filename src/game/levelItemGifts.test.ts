import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGoldWallet, consumeAbilityCharge, purchaseCatalogItem } from './goldEconomy';
import { executeSafePlayerProgressReset, PLAYER_RESET_STORAGE_KEYS } from './gameReset';
import { DIFFICULTY_ORDER } from './difficulty';
import {
  createInitialState,
  getGhostVisualBounds,
  handlePointerTap,
  isGhostTappable,
  pauseGame,
  resumeGame,
  returnToTitle,
  startGame,
  startItemIntroSurge,
  stepGame,
  stopItemIntroSurge,
} from './engine';
import {
  claimLevelItemGiftForLevel,
  createInitialLevelItemGiftState,
  createLevelCompleteDelayController,
  evaluateLevelItemIntroPhase,
  getLevelItemGiftForLevel,
  isLevelItemGiftIntroEligible,
  ITEM_INTRO_BUTTON_LOCK_MS,
  ITEM_INTRO_MODAL_OPEN_MS,
  ITEM_INTRO_MODAL_OPEN_SEC,
  ITEM_INTRO_NORMAL_PLAY_DELAY_MS,
  ITEM_INTRO_NORMAL_PLAY_DELAY_SEC,
  ITEM_INTRO_SURGE_BUILDUP_MS,
  ITEM_INTRO_SURGE_BUILDUP_SEC,
  ITEM_INTRO_SURGE_START_SEC,
  LEVEL_COMPLETE_CELEBRATION_DURATION_MS,
  LEVEL_ITEM_GIFT_STORAGE_KEY,
  LEVEL_ITEM_GIFTS,
  loadLevelItemGiftState,
  resolveLevelItemGiftIntro,
  saveLevelItemGiftState,
} from './levelItemGifts';
import {
  getGhostSpriteCandidateUrls,
  getGhostSpriteUrl,
  LEVEL_1_10_REFERENCE_GHOST_KINDS,
} from './referenceGhostSprites';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    raw: map,
  };
}

test('Level 2-6 item gifts map to the exact 5 requested abilities', () => {
  assert.equal(LEVEL_ITEM_GIFTS.length, 5);
  assert.equal(getLevelItemGiftForLevel(1), null);
  assert.equal(getLevelItemGiftForLevel(2)?.abilityId, 'ability_magic_lantern');
  assert.equal(getLevelItemGiftForLevel(3)?.abilityId, 'ability_hourglass');
  assert.equal(getLevelItemGiftForLevel(4)?.abilityId, 'ability_magic_net');
  assert.equal(getLevelItemGiftForLevel(5)?.abilityId, 'ability_swamp_shield');
  assert.equal(getLevelItemGiftForLevel(6)?.abilityId, 'ability_gold_magnet');
  assert.equal(getLevelItemGiftForLevel(7), null);
});

test('First entry to Levels 2-6 grants +1 free item once and preserves existing purchased stock', () => {
  const storage = createMemoryStorage();
  // Existing player already has 1 purchased Sihirli Fener and 500 gold
  let wallet = createInitialGoldWallet(500);
  const buyRes = purchaseCatalogItem(wallet, 'ability_magic_lantern', {
    persist: false,
    timestampMs: 1000,
  });
  assert.equal(buyRes.ok, true);
  wallet = buyRes.wallet;
  assert.equal(wallet.abilityCharges.ability_magic_lantern, 1);

  let giftState = createInitialLevelItemGiftState();

  // First time reaching Level 2 -> +1 Sihirli Fener (now 2), intro should show
  const l2First = claimLevelItemGiftForLevel(giftState, wallet, 2, { timestampMs: 2000 });
  assert.equal(l2First.granted, true);
  assert.equal(l2First.shouldShowIntro, true);
  assert.equal(l2First.nextWallet.abilityCharges.ability_magic_lantern, 2);
  assert.equal(l2First.nextWallet.balance, wallet.balance);
  giftState = l2First.nextGiftState;
  wallet = l2First.nextWallet;

  // Player chooses KULLAN -> intro resolved as 'used', real ability activation consumes 1 stock (2 -> 1)
  giftState = resolveLevelItemGiftIntro(giftState, 2, 'used');
  saveLevelItemGiftState(giftState, storage);
  const consumeRes = consumeAbilityCharge(wallet, 'ability_magic_lantern', { persist: false });
  assert.equal(consumeRes.ok, true);
  assert.equal(consumeRes.remainingCharges, 1);
  wallet = consumeRes.wallet;

  // Reload & replay Level 2 -> NEVER grants again, NEVER re-opens intro
  const reloadedGiftState = loadLevelItemGiftState(storage);
  const l2Replay = claimLevelItemGiftForLevel(reloadedGiftState, wallet, 2, { timestampMs: 3000 });
  assert.equal(l2Replay.granted, false);
  assert.equal(l2Replay.shouldShowIntro, false);
  assert.equal(l2Replay.nextWallet.abilityCharges.ability_magic_lantern, 1);
});

test('Choosing ATLA closes intro without consuming gifted stock and never repeats', () => {
  const storage = createMemoryStorage();
  let wallet = createInitialGoldWallet(0);
  let giftState = createInitialLevelItemGiftState();

  const l3 = claimLevelItemGiftForLevel(giftState, wallet, 3, { timestampMs: 4000 });
  assert.equal(l3.granted, true);
  assert.equal(l3.shouldShowIntro, true);
  assert.equal(l3.nextWallet.abilityCharges.ability_hourglass, 1);
  wallet = l3.nextWallet;
  giftState = resolveLevelItemGiftIntro(l3.nextGiftState, 3, 'skipped');
  saveLevelItemGiftState(giftState, storage);

  // Stock remains untouched (+1 still in inventory)
  assert.equal(wallet.abilityCharges.ability_hourglass, 1);

  // Re-entering Level 3 after reload does not repeat intro or re-grant
  const reloaded = loadLevelItemGiftState(storage);
  const l3Again = claimLevelItemGiftForLevel(reloaded, wallet, 3, { timestampMs: 5000 });
  assert.equal(l3Again.granted, false);
  assert.equal(l3Again.shouldShowIntro, false);
  assert.equal(l3Again.nextWallet.abilityCharges.ability_hourglass, 1);
});

test('Admin Test Mode never grants gifts or mutates persisted state', () => {
  const wallet = createInitialGoldWallet(0);
  const giftState = createInitialLevelItemGiftState();

  const res = claimLevelItemGiftForLevel(giftState, wallet, 4, { isAdminTest: true });
  assert.equal(res.blockedByAdmin, true);
  assert.equal(res.granted, false);
  assert.equal(res.shouldShowIntro, false);
  assert.equal(res.nextWallet.abilityCharges.ability_magic_net, 0);
  assert.deepEqual(res.nextGiftState.grantedLevels, []);
});

test('Safe game reset clears level item gifts key cleanly', () => {
  assert.ok(PLAYER_RESET_STORAGE_KEYS.includes(LEVEL_ITEM_GIFT_STORAGE_KEY));
  const storage = createMemoryStorage();
  saveLevelItemGiftState(
    {
      version: 1,
      grantedLevels: [2, 3],
      introStatusByLevel: { '2': 'used', '3': 'skipped' },
    },
    storage
  );
  assert.ok(storage.getItem(LEVEL_ITEM_GIFT_STORAGE_KEY));
  const resetRes = executeSafePlayerProgressReset(storage);
  assert.equal(resetRes.ok, true);
  assert.equal(storage.getItem(LEVEL_ITEM_GIFT_STORAGE_KEY), null);
});

test('Level complete celebration controller enforces 2000ms delay, single-fire idempotency, and clean cancellation', () => {
  assert.equal(LEVEL_COMPLETE_CELEBRATION_DURATION_MS, 2000);

  let scheduledFn: (() => void) | null = null;
  let scheduledDelay = -1;
  let clearedCount = 0;

  const controller = createLevelCompleteDelayController<{ level: number }>(
    LEVEL_COMPLETE_CELEBRATION_DURATION_MS,
    {
      setTimeout: (fn, ms) => {
        scheduledFn = fn;
        scheduledDelay = ms;
        return 42;
      },
      clearTimeout: () => {
        clearedCount += 1;
        scheduledFn = null;
      },
    }
  );

  const revealed: Array<{ level: number }> = [];
  const handle = controller.schedule('run1:L2:1', { level: 2 }, (payload) => {
    revealed.push(payload);
  });

  assert.ok(handle);
  assert.equal(scheduledDelay, 2000);
  assert.equal(controller.isCelebrating(), true);
  assert.equal(revealed.length, 0);

  // Duplicate completionId must be rejected cleanly
  const dup = controller.schedule('run1:L2:1', { level: 2 }, (payload) => {
    revealed.push(payload);
  });
  assert.equal(dup, null);

  // Fire timer after 2000ms -> reveals modal strictly once
  const triggerTimer = scheduledFn as (() => void) | null;
  assert.ok(triggerTimer);
  triggerTimer();
  assert.equal(controller.isCelebrating(), false);
  assert.equal(revealed.length, 1);
  assert.equal(revealed[0].level, 2);

  // Schedule another level and cancel before timer completes -> never opens modal
  const h2 = controller.schedule('run1:L3:2', { level: 3 }, (payload) => {
    revealed.push(payload);
  });
  assert.ok(h2);
  assert.equal(controller.isCelebrating(), true);
  controller.cancelPending();
  assert.equal(controller.isCelebrating(), false);
  assert.equal(clearedCount, 1);
  assert.equal(revealed.length, 1);
});

test('Delayed item intro eligibility & exact 5s normal play -> 1s transition surge -> 6s modal open -> 2s button lock', () => {
  assert.equal(ITEM_INTRO_NORMAL_PLAY_DELAY_SEC, 5.0);
  assert.equal(ITEM_INTRO_NORMAL_PLAY_DELAY_MS, 5000);
  assert.equal(ITEM_INTRO_SURGE_BUILDUP_SEC, 1.0);
  assert.equal(ITEM_INTRO_SURGE_BUILDUP_MS, 1000);
  assert.equal(ITEM_INTRO_SURGE_START_SEC, 5.0);
  assert.equal(ITEM_INTRO_MODAL_OPEN_SEC, 6.0);
  assert.equal(ITEM_INTRO_MODAL_OPEN_MS, 6000);
  assert.equal(ITEM_INTRO_BUTTON_LOCK_MS, 2000);

  // Exact phase boundary checks: [0, 5.0) normal play, [5.0, 6.0) 1-second transition surge, [6.0, inf) modal opens
  assert.equal(evaluateLevelItemIntroPhase(0, false), 'inactive');
  assert.equal(evaluateLevelItemIntroPhase(6.5, false), 'inactive');
  assert.equal(evaluateLevelItemIntroPhase(0, true), 'waiting_normal_play');
  assert.equal(evaluateLevelItemIntroPhase(2.5, true), 'waiting_normal_play');
  assert.equal(evaluateLevelItemIntroPhase(4.99, true), 'waiting_normal_play');
  assert.equal(evaluateLevelItemIntroPhase(5.0, true), 'surge_buildup');
  assert.equal(evaluateLevelItemIntroPhase(5.99, true), 'surge_buildup');
  assert.equal(evaluateLevelItemIntroPhase(6.0, true), 'open_modal');
  assert.equal(evaluateLevelItemIntroPhase(6.8, true), 'open_modal');

  let giftState = createInitialLevelItemGiftState();
  assert.equal(isLevelItemGiftIntroEligible(giftState, 1), false);
  assert.equal(isLevelItemGiftIntroEligible(giftState, 2), true);
  assert.equal(isLevelItemGiftIntroEligible(giftState, 6), true);
  assert.equal(isLevelItemGiftIntroEligible(giftState, 7), false);
  assert.equal(isLevelItemGiftIntroEligible(giftState, 2, { isAdminTest: true }), false);

  // If a level was granted previously but introStatusByLevel is missing/unresolved, intro MUST still show without re-granting stock
  const partiallySavedState = {
    version: 1 as const,
    grantedLevels: [2],
    introStatusByLevel: {},
  };
  const wallet = createInitialGoldWallet(0);
  const recovered = claimLevelItemGiftForLevel(partiallySavedState, wallet, 2);
  assert.equal(recovered.granted, false);
  assert.equal(recovered.shouldShowIntro, true);
  assert.equal(recovered.nextWallet.abilityCharges.ability_magic_lantern, 0);

  // After resolving as 'used' or 'skipped', neither the intro nor the ghost surge may trigger again
  giftState = resolveLevelItemGiftIntro(giftState, 2, 'used');
  giftState = resolveLevelItemGiftIntro(giftState, 3, 'skipped');
  assert.equal(isLevelItemGiftIntroEligible(giftState, 2), false);
  assert.equal(isLevelItemGiftIntroEligible(giftState, 3), false);
  assert.equal(isLevelItemGiftIntroEligible(giftState, 4), true);
});

test('Real-gameplay timer levelPlayElapsedSec triggers item intro modal at exact 5.0s across ALL 5 difficulties and excludes title/pause time', () => {
  for (const difficulty of DIFFICULTY_ORDER) {
    let seed = 0.41;
    const rng = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };

    const state = createInitialState(390, 844, 0, difficulty);
    assert.equal(state.levelPlayElapsedSec, 0);

    // Stepping on title screen must NEVER advance real-gameplay timer
    for (let i = 0; i < 40; i++) {
      stepGame(state, 0.05, rng);
    }
    assert.equal(state.levelPlayElapsedSec, 0, `Title screen must not advance timer on ${difficulty}`);

    // Start Level 2 -> timer starts at 0
    startGame(state, rng, 2, difficulty, false);
    assert.equal(state.levelPlayElapsedSec, 0);

    // Play 3.0s of real gameplay
    for (let i = 0; i < 60; i++) {
      stepGame(state, 0.05, rng);
    }
    assert.ok(
      Math.abs(state.levelPlayElapsedSec - 3.0) < 0.001,
      `Expected ~3.0s elapsed on ${difficulty}, got ${state.levelPlayElapsedSec}`
    );
    assert.equal(evaluateLevelItemIntroPhase(state.levelPlayElapsedSec, true), 'waiting_normal_play');

    // Pause for 2.5s -> timer must stay frozen at 3.0s
    pauseGame(state);
    for (let i = 0; i < 50; i++) {
      stepGame(state, 0.05, rng);
    }
    assert.ok(
      Math.abs(state.levelPlayElapsedSec - 3.0) < 0.001,
      `Paused time must not advance real-gameplay timer on ${difficulty}`
    );

    // Resume and play 2.0s more (total 5.0s) -> enters 1-second special transition surge
    resumeGame(state);
    for (let i = 0; i < 40; i++) {
      stepGame(state, 0.05, rng);
    }
    assert.ok(
      Math.abs(state.levelPlayElapsedSec - 5.0) < 0.001,
      `Expected exact 5.0s elapsed on ${difficulty}, got ${state.levelPlayElapsedSec}`
    );
    assert.equal(
      evaluateLevelItemIntroPhase(state.levelPlayElapsedSec, true),
      'surge_buildup',
      `Must enter 1s surge_buildup at exact 5.0s on ${difficulty}`
    );

    // Advance 0.95s more (total 5.95s) -> still in surge_buildup, modal not open yet
    for (let i = 0; i < 19; i++) {
      stepGame(state, 0.05, rng);
    }
    assert.equal(
      evaluateLevelItemIntroPhase(state.levelPlayElapsedSec, true),
      'surge_buildup',
      `Must still be in surge_buildup at 5.95s on ${difficulty}`
    );

    // Advance 0.05s more -> exact 6.0s reached -> opens item intro modal on EVERY difficulty
    stepGame(state, 0.05, rng);
    assert.ok(
      Math.abs(state.levelPlayElapsedSec - 6.0) < 0.001,
      `Expected exact 6.0s elapsed on ${difficulty}, got ${state.levelPlayElapsedSec}`
    );
    assert.equal(
      evaluateLevelItemIntroPhase(state.levelPlayElapsedSec, true),
      'open_modal',
      `Must open item intro modal at exact 6.0s on ${difficulty}`
    );

    // Returning to title resets timer cleanly
    returnToTitle(state);
    assert.equal(state.levelPlayElapsedSec, 0);
  }
});

test('Level 1-6 ghost sprite URL resolver supports root, subpath previews, and relative Android WebView fallbacks', () => {
  for (const kind of LEVEL_1_10_REFERENCE_GHOST_KINDS) {
    assert.equal(getGhostSpriteUrl(kind, '/'), `/assets/ghosts/${kind}.png`);
    assert.equal(getGhostSpriteUrl(kind, '/preview/swamp/'), `/preview/swamp/assets/ghosts/${kind}.png`);
    assert.equal(getGhostSpriteUrl(kind, './'), `./assets/ghosts/${kind}.png`);

    const subpathCandidates = getGhostSpriteCandidateUrls(kind, '/preview/swamp/');
    assert.deepEqual(subpathCandidates, [
      `/preview/swamp/assets/ghosts/${kind}.png`,
      `./assets/ghosts/${kind}.png`,
      `/assets/ghosts/${kind}.png`,
    ]);
  }
});

test('Temporary pre-item-intro ghost surge boosts density briefly, causes zero score/miss impact, and cleans up fully', () => {
  let seed = 0.23;
  const deterministicRng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  const state = createInitialState(390, 844, 0, 'normal');
  // Cannot start surge on title screen
  assert.equal(startItemIntroSurge(state, deterministicRng), false);
  assert.equal(state.itemIntroSurgeActive, false);

  // Start Level 2 in normal play
  startGame(state, deterministicRng, 2, 'normal', false);
  assert.equal(state.itemIntroSurgeActive, false);
  assert.equal(
    state.ghosts.filter((g) => g.isIntroSurgeGhost).length,
    0,
    'No surge ghosts on normal level start'
  );

  // Trigger temporary pre-intro ghost emergence surge
  const started = startItemIntroSurge(state, deterministicRng);
  assert.equal(started, true);
  assert.equal(state.itemIntroSurgeActive, true);
  const initialSurgeGhosts = state.ghosts.filter((g) => g.isIntroSurgeGhost);
  assert.ok(initialSurgeGhosts.length >= 2, 'Surge should immediately spawn extra temporary ghosts');
  assert.ok(
    initialSurgeGhosts.every((g) => g.noMissPenalty === true),
    'Every temporary surge ghost must carry noMissPenalty'
  );

  // Advance gameplay briefly during surge so surge ghosts emerge cleanly
  for (let i = 0; i < 20; i++) {
    stepGame(state, 0.05, deterministicRng);
  }
  assert.equal(state.missedCount, 0);
  assert.equal(state.levelEscapedCount, 0);

  // Tapping an intro surge ghost uses real game destruction & reward mechanics (no fake 0-reward pop)
  const tappableSurge = state.ghosts.find(
    (g) => g.isIntroSurgeGhost && isGhostTappable(g)
  );
  assert.ok(tappableSurge, 'Emerged intro surge ghost must be tappable');
  const sp = state.spawnPoints.find((s) => s.id === tappableSurge.spawnId);
  assert.ok(sp);
  const bounds = getGhostVisualBounds(tappableSurge, sp);
  const scoreBefore = state.score;
  const xpBefore = state.levelXp;
  const caughtBefore = state.caughtCount;

  const tapRes = handlePointerTap(state, bounds.cx, bounds.hitCy, deterministicRng);
  assert.equal(tapRes.hit, true);
  assert.ok(tapRes.pointsAwarded > 0, 'Real tap on intro ghost must award real score');
  assert.ok((tapRes.xpAwarded ?? 0) > 0, 'Real tap on intro ghost must award real XP');
  assert.ok(state.score > scoreBefore);
  assert.ok(state.levelXp > xpBefore);
  assert.equal(state.caughtCount, caughtBefore + 1);

  // Tapping the same destroyed ghost again must NOT double-reward
  const secondTap = handlePointerTap(state, bounds.cx, bounds.hitCy, deterministicRng);
  assert.equal(secondTap.hit, false);
  assert.equal(state.caughtCount, caughtBefore + 1);

  // Ending the surge immediately removes remaining untouched temporary surge ghosts with zero miss penalty
  const removed = stopItemIntroSurge(state, deterministicRng);
  assert.ok(removed >= 1);
  assert.equal(state.itemIntroSurgeActive, false);
  assert.equal(
    state.ghosts.filter((g) => g.isIntroSurgeGhost).length,
    0,
    'All temporary surge ghosts must be removed after stopItemIntroSurge'
  );
  assert.equal(state.missedCount, 0);
  assert.equal(state.levelEscapedCount, 0);
  assert.equal(state.lives, 3);

  // Admin Test Mode must NEVER allow temporary item intro surge
  const adminState = createInitialState(390, 844, 0, 'normal');
  startGame(adminState, deterministicRng, 2, 'normal', true);
  assert.equal(startItemIntroSurge(adminState, deterministicRng), false);
  assert.equal(adminState.itemIntroSurgeActive, false);
});

