import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MENU_MAP_MUSIC_VOLUME_SCALE,
  computeManagedTrackEffectiveVolume,
} from './audio';
import {
  createInitialState,
  startGame,
  stepGame,
  handlePointerTap,
  activateAbility,
  grantCurrentLives,
  startItemIntroSurge,
  commitItemIntroUse,
  cancelItemIntroDemo,
  isGhostTappable,
  getGhostVisualBounds,
} from './engine';
import {
  createInitialActiveLivesState,
  resolveStartingLivesForLevel,
  recordCurrentLivesForDifficulty,
  grantExtraCurrentLifeInStore,
  createInitialSwampCrystalWallet,
  createInitialPermanentExtraLifeState,
  applyVerifiedPermanentExtraLife,
  computeMaxLifeCapacity,
  openAllPremiumShopChestsOfType,
  PREMIUM_CHEST_DROP_TABLES,
} from './crystalAndShopSystem';
import {
  createInitialGoldWallet,
  getDailyLoginStatus,
  claimDailyLoginReward,
  formatTrustedCalendarDateKey,
  resolveMonotonicDailyDateKey,
  shouldAutoShowDailyLoginModal,
  markDailyLoginModalPrompted,
  type DailyLoginPromptRecord,
} from './goldEconomy';
import {
  createInitialProgressionState,
  openAllTreasureChests,
  CHEST_DEFINITIONS,
} from './progressionSystem';
import type { AbilityId } from './abilities';

function makeDeterministicRng(seed = 0.37) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

// ============================================================================
// 1. AUDIO: MENU & MAP BACKGROUND MUSIC VOLUME -30% ONLY
// ============================================================================
test('Req 1: Main & Map background music is lowered by 30% without altering gameplay/level_complete/reward_chest', () => {
  assert.equal(MENU_MAP_MUSIC_VOLUME_SCALE, 0.7);

  const opts = { muted: false, musicVolume: 0.8, sfxVolume: 0.9 };
  const menuVol = computeManagedTrackEffectiveVolume('menu_map', opts);
  const gameplayVol = computeManagedTrackEffectiveVolume('gameplay', opts);
  const levelCompleteVol = computeManagedTrackEffectiveVolume('level_complete', opts);
  const chestVol = computeManagedTrackEffectiveVolume('reward_chest', opts);

  assert.ok(
    Math.abs(menuVol - gameplayVol * 0.7) < 0.0001,
    `menu_map (${menuVol}) must be exactly 70% of gameplay (${gameplayVol})`
  );
  assert.ok(Math.abs(gameplayVol - 0.8) < 0.0001);
  assert.ok(Math.abs(levelCompleteVol - 0.8) < 0.0001);
  assert.ok(Math.abs(chestVol - 0.9) < 0.0001);

  // Respects mute and custom music slider
  assert.equal(computeManagedTrackEffectiveVolume('menu_map', { ...opts, muted: true }), 0);

  const halfOpts = { muted: false, musicVolume: 0.5, sfxVolume: 1 };
  assert.ok(
    Math.abs(computeManagedTrackEffectiveVolume('menu_map', halfOpts) - 0.5 * 0.7) < 0.0001
  );
});

// ============================================================================
// 2. PRESERVE LOST LIVES ACROSS LEVEL TRANSITIONS (NO AUTO-REFILL)
// ============================================================================
test('Req 2: Lost lives carry over across levels and map starts; only chest/ghost_drop/shop increase lives; fresh post-Game-Over starts full', () => {
  const rng = makeDeterministicRng(0.41);
  let livesStore = createInitialActiveLivesState();

  // Base max lives is 3
  assert.equal(resolveStartingLivesForLevel(livesStore, 'normal', 3, 'continue_progression'), 3);

  // Player finishes Level 1 with 1 life remaining (lost 2 lives after escaped quota)
  livesStore = recordCurrentLivesForDifficulty(livesStore, 'normal', 1, 3);
  assert.equal(livesStore.livesByDifficulty.normal, 1);

  // Advancing to Level 2 MUST keep 1 life (no auto-refill)
  const l2StartLives = resolveStartingLivesForLevel(livesStore, 'normal', 3, 'continue_progression');
  assert.equal(l2StartLives, 1);

  const engineState = createInitialState(390, 844, 0, 'normal');
  startGame(engineState, rng, 2, 'normal', false, l2StartLives);
  assert.equal(engineState.lives, 1, 'Level 2 must start with carried-over 1 life');
  assert.equal(engineState.maxLives, 3);

  // Advancing again to Level 3 still preserves 1 life
  const l3StartLives = resolveStartingLivesForLevel(livesStore, 'normal', 3, 'continue_progression');
  startGame(engineState, rng, 3, 'normal', false, l3StartLives);
  assert.equal(engineState.lives, 1, 'Level 3 must still preserve 1 life');

  // Permanent +1 Can increases maxLives to 4 WITHOUT auto-refilling current lives
  let permState = createInitialPermanentExtraLifeState();
  const permRes = applyVerifiedPermanentExtraLife(permState, {
    productId: 'swamp_perm_extra_life_1',
    transactionKey: 'tx_life_1',
    timestampMs: Date.now(),
  });
  assert.equal(permRes.ok, true);
  permState = permRes.state;
  assert.equal(computeMaxLifeCapacity(permState.purchasedPackCount), 4);
  assert.equal(
    resolveStartingLivesForLevel(livesStore, 'normal', 4, 'continue_progression'),
    1,
    'Permanent +1 Can raises max capacity without auto-refilling missing lives'
  );

  // Allowed life gains: chest, ghost_drop, shop_purchase
  const chestAdded = grantCurrentLives(engineState, 1, 'chest');
  assert.equal(chestAdded, 1);
  assert.equal(engineState.lives, 2);

  const dropAdded = grantCurrentLives(engineState, 1, 'ghost_drop');
  assert.equal(dropAdded, 1);
  assert.equal(engineState.lives, 3);

  // Store-level life grant (e.g., opening a chest from Map/Shop) respects maxLives cap
  const storeGain = grantExtraCurrentLifeInStore(livesStore, 'normal', 1, 4, 'chest');
  assert.equal(storeGain.added, 1);
  livesStore = storeGain.state;
  assert.equal(livesStore.livesByDifficulty.normal, 2);

  // Post-Game-Over fresh session starts full at maxLives
  livesStore = recordCurrentLivesForDifficulty(livesStore, 'normal', 0, 4);
  assert.equal(
    resolveStartingLivesForLevel(livesStore, 'normal', 4, 'fresh_session'),
    4,
    'Fresh run after Game Over starts at full maxLives'
  );
  // Continuing progression when stored lives reached 0 (Game Over) also safely resets to full maxLives
  assert.equal(
    resolveStartingLivesForLevel(livesStore, 'normal', 4, 'continue_progression'),
    4
  );

  // Other difficulties stay isolated
  assert.equal(resolveStartingLivesForLevel(livesStore, 'hard', 4, 'continue_progression'), 4);
});

// ============================================================================
// 6. PER-CHEST-TYPE "TÜMÜNÜ AÇ" FOR ALL CHEST TYPES (OWNED > 3, STRICT ISOLATION)
// ============================================================================
test('Req 6: Per-chest-type bulk open works for normal/gold/special AND rare_item/weekly_special without mixing types or altering drop tables', () => {
  // Verify drop table probabilities sum to 100% (untouched)
  for (const def of Object.values(CHEST_DEFINITIONS)) {
    const sum = def.dropTable.reduce((acc, o) => acc + o.chancePercent, 0);
    assert.equal(sum, 100, `Chest ${def.type} drop table must sum to 100%`);
  }
  for (const [id, table] of Object.entries(PREMIUM_CHEST_DROP_TABLES)) {
    const sum = table.reduce((acc, o) => acc + o.chancePercent, 0);
    assert.equal(sum, 100, `Premium chest ${id} odds must sum to 100%`);
  }

  // Standard chests: 5 normal, 4 gold, 6 special
  const baseProg = createInitialProgressionState();
  const prog = {
    ...baseProg,
    chests: {
      normal: 5,
      gold: 4,
      special: 6,
    },
  };
  const wallet = createInitialGoldWallet();
  const rng = makeDeterministicRng(0.23);

  // Open ONLY gold chests (4)
  const goldBulk = openAllTreasureChests(prog, wallet, { chestType: 'gold', rng });
  assert.equal(goldBulk.ok, true, 'Bulk opening gold chests must succeed');
  assert.equal(goldBulk.openedCount, 4);
  assert.equal(goldBulk.chestType, 'gold');
  assert.equal(goldBulk.outcomes.length, 4);
  assert.equal(goldBulk.nextState.chests.gold, 0, 'Gold chests must drop to 0');
  assert.equal(goldBulk.nextState.chests.normal, 5, 'Normal chests must remain untouched (5)');
  assert.equal(goldBulk.nextState.chests.special, 6, 'Special chests must remain untouched (6)');

  // Second bulk call on empty gold chests returns ok: false (zero double-open / zero double-reward)
  const secondGoldBulk = openAllTreasureChests(goldBulk.nextState, goldBulk.nextWallet, {
    chestType: 'gold',
    rng,
  });
  assert.equal(secondGoldBulk.ok, false);
  assert.equal(secondGoldBulk.openedCount, 0);

  // Open ONLY special chests (6)
  const specialBulk = openAllTreasureChests(goldBulk.nextState, goldBulk.nextWallet, {
    chestType: 'special',
    rng,
  });
  assert.equal(specialBulk.ok, true);
  assert.equal(specialBulk.openedCount, 6);
  assert.equal(specialBulk.nextState.chests.special, 0);
  assert.equal(specialBulk.nextState.chests.normal, 5, 'Normal chests still untouched');

  // Open ONLY normal chests (5)
  const normalBulk = openAllTreasureChests(specialBulk.nextState, specialBulk.nextWallet, {
    chestType: 'normal',
    rng,
  });
  assert.equal(normalBulk.ok, true);
  assert.equal(normalBulk.openedCount, 5);
  assert.equal(normalBulk.nextState.chests.normal, 0);

  // Premium chests: 5 rare_item + 4 weekly_special
  const baseCWallet = createInitialSwampCrystalWallet();
  const cWallet = {
    ...baseCWallet,
    premiumChests: {
      rare_item: 5,
      weekly_special: 4,
    },
  };

  const rareBulk = openAllPremiumShopChestsOfType(cWallet, normalBulk.nextWallet, 'rare_item', {
    rng,
  });
  assert.equal(rareBulk.ok, true, 'Bulk opening rare_item chests must succeed');
  assert.equal(rareBulk.openedCount, 5);
  assert.equal(rareBulk.nextCrystalWallet.premiumChests.rare_item, 0);
  assert.equal(
    rareBulk.nextCrystalWallet.premiumChests.weekly_special,
    4,
    'weekly_special chests must remain untouched when opening rare_item'
  );

  // Double-open guard on rare_item
  const secondRareBulk = openAllPremiumShopChestsOfType(
    rareBulk.nextCrystalWallet,
    rareBulk.nextGoldWallet,
    'rare_item',
    { rng }
  );
  assert.equal(secondRareBulk.ok, false);
  assert.equal(secondRareBulk.openedCount, 0);

  // Now open weekly_special (4)
  const weeklyBulk = openAllPremiumShopChestsOfType(
    rareBulk.nextCrystalWallet,
    rareBulk.nextGoldWallet,
    'weekly_special',
    { rng }
  );
  assert.equal(weeklyBulk.ok, true);
  assert.equal(weeklyBulk.openedCount, 4);
  assert.equal(weeklyBulk.nextCrystalWallet.premiumChests.weekly_special, 0);
});

// ============================================================================
// 7. DAILY LOGIN NOTIFICATION AUTO-SHOWS ONLY ONCE PER TRUSTED CALENDAR DAY
// ============================================================================
test('Req 7: Daily login modal auto-shows once per day, stays hidden on reload even if unclaimed, allows manual claim, resets on next day, resists backward clock tamper', () => {
  const day1Ms = new Date(2026, 6, 10, 9, 30, 0).getTime();
  const day1Key = formatTrustedCalendarDateKey(day1Ms);
  assert.equal(day1Key, '2026-07-10');

  let promptRecord: DailyLoginPromptRecord = {
    version: 1,
    lastPromptedDateKey: null,
    highWaterTimestampMs: 0,
  };
  let wallet = createInitialGoldWallet();

  // First entry of Day 1 -> auto-show MUST be true
  const statusDay1 = getDailyLoginStatus(wallet, day1Key);
  assert.equal(statusDay1.canClaimToday, true);
  assert.equal(shouldAutoShowDailyLoginModal(promptRecord, day1Ms), true);

  // Modal auto-opens -> mark prompted immediately
  promptRecord = markDailyLoginModalPrompted(promptRecord, day1Ms);
  assert.equal(promptRecord.lastPromptedDateKey, '2026-07-10');

  // Player closes modal WITHOUT claiming, then reloads or returns to title/map on SAME DAY
  const statusStillUnclaimed = getDailyLoginStatus(wallet, day1Key);
  assert.equal(statusStillUnclaimed.canClaimToday, true, 'Unclaimed reward must remain manually claimable');
  assert.equal(
    shouldAutoShowDailyLoginModal(promptRecord, day1Ms + 60_000),
    false,
    'Auto-show must NOT re-open on same day even if unclaimed'
  );

  // Player opens Gift button manually and claims today's reward
  const claimRes = claimDailyLoginReward(wallet, day1Key);
  assert.equal(claimRes.ok, true);
  wallet = claimRes.wallet;
  assert.equal(getDailyLoginStatus(wallet, day1Key).canClaimToday, false);

  // Backward device clock tamper attempt (set back to July 9)
  const tamperedBackMs = new Date(2026, 6, 9, 10, 0, 0).getTime();
  const monotonic = resolveMonotonicDailyDateKey(promptRecord, tamperedBackMs);
  assert.equal(monotonic.dateKey, '2026-07-10', 'Monotonic date resolver blocks backward clock tamper');
  assert.equal(
    shouldAutoShowDailyLoginModal(promptRecord, tamperedBackMs),
    false,
    'Backward clock tamper cannot re-trigger daily login modal'
  );
  assert.equal(
    getDailyLoginStatus(wallet, '2026-07-09').canClaimToday,
    false,
    'Backward clock tamper cannot unlock duplicate daily claim'
  );

  // Next real calendar day (July 11) -> auto-show becomes true again!
  const day2Ms = new Date(2026, 6, 11, 0, 5, 0).getTime();
  const day2Mono = resolveMonotonicDailyDateKey(promptRecord, day2Ms);
  assert.equal(day2Mono.dateKey, '2026-07-11');
  const statusDay2 = getDailyLoginStatus(wallet, day2Mono.dateKey);
  assert.equal(statusDay2.canClaimToday, true);
  assert.equal(shouldAutoShowDailyLoginModal(promptRecord, day2Ms), true);
});

// ============================================================================
// 9. LEVEL 2-6 ITEM INTRO GHOST CLICK & DESTROY BUG FIX
// ============================================================================
test('Req 9: Level 2-6 item intro ghosts are genuinely tappable & destroyable with real rewards, never auto-deleted, and zero double-reward', () => {
  const levelItems: Array<{ level: number; abilityId: AbilityId }> = [
    { level: 2, abilityId: 'ability_magic_lantern' },
    { level: 3, abilityId: 'ability_hourglass' },
    { level: 4, abilityId: 'ability_magic_net' },
    { level: 5, abilityId: 'ability_swamp_shield' },
    { level: 6, abilityId: 'ability_gold_magnet' },
  ];

  for (const { level, abilityId } of levelItems) {
    const rng = makeDeterministicRng(0.29 + level * 0.05);
    const state = createInitialState(390, 844, 0, 'normal');
    startGame(state, rng, level, 'normal', false);

    // Stage pre-intro surge and commit item intro use (mirrors live Level 2-6 modal flow)
    assert.equal(startItemIntroSurge(state, rng), true, `Level ${level}: surge starts`);
    for (let i = 0; i < 16; i++) stepGame(state, 0.05, rng);

    const committed = commitItemIntroUse(state, rng);
    assert.equal(committed, true, `Level ${level}: commitItemIntroUse succeeds`);
    for (let i = 0; i < 16; i++) stepGame(state, 0.05, rng);

    const liveBeforeUse = state.ghosts.filter((g) => !g.ambient && !g.caught);
    assert.ok(liveBeforeUse.length >= 2, `Level ${level}: live ghosts stay visible before item use`);

    const coinsBeforeMagnet = state.levelEarnedCoins;

    // Activate the level's item
    const act = activateAbility(state, abilityId);
    assert.equal(act.ok, true, `Level ${level}: activating ${abilityId} succeeds`);

    if (abilityId === 'ability_magic_net' && act.targetingArmed) {
      const target = state.ghosts.find((g) => !g.ambient && !g.caught && !g.isBoss && isGhostTappable(g));
      assert.ok(target, 'Level 4: tappable target exists for manual Magic Net');
      const tSp = state.spawnPoints.find((s) => s.id === target.spawnId)!;
      const tBounds = getGhostVisualBounds(target, tSp);
      const netTap = handlePointerTap(state, tBounds.cx, tBounds.hitCy, rng);
      assert.equal(netTap.netAppliedGhostId, target.id, 'Level 4: manual tap nets chosen ghost');
    }

    // Step through real item effect window (1.2s) — live ghosts MUST NOT be auto-deleted!
    for (let i = 0; i < 24; i++) {
      stepGame(state, 0.05, rng);
    }

    if (abilityId === 'ability_magic_lantern') {
      assert.ok(state.abilities.lanternRemaining > 0, 'Level 2: Lantern freeze active');
    } else if (abilityId === 'ability_hourglass') {
      assert.ok(state.abilities.hourglassRemaining > 0, 'Level 3: Hourglass slow active');
    } else if (abilityId === 'ability_magic_net') {
      assert.ok(state.abilities.netRemaining > 0, 'Level 4: Magic Net active');
    } else if (abilityId === 'ability_swamp_shield') {
      assert.ok(state.abilities.shieldRemaining > 0, 'Level 5: Swamp Shield active');
    } else if (abilityId === 'ability_gold_magnet') {
      assert.ok(state.abilities.magnetRemaining > 0, 'Level 6: Gold Magnet active');
      for (let i = 0; i < 40; i++) {
        stepGame(state, 0.05, rng);
      }
      assert.equal(
        state.levelEarnedCoins - coinsBeforeMagnet,
        9,
        'Level 6: Gold Magnet pulls all 9 coins cleanly'
      );
    }

    // Find a live tappable ghost after item activation
    const initialTarget = state.ghosts.find((g) => !g.ambient && !g.caught && isGhostTappable(g));
    assert.ok(initialTarget, `Level ${level} (${abilityId}): live ghost MUST remain tappable after item use`);

    const initialSp = state.spawnPoints.find((s) => s.id === initialTarget.spawnId)!;
    const initialBounds = getGhostVisualBounds(initialTarget, initialSp);

    const scoreBefore = state.score;
    const xpBefore = state.levelXp;
    const caughtBefore = state.caughtCount;

    // First tap resolves whichever front-most live ghost is at those coordinates
    const firstTap = handlePointerTap(state, initialBounds.cx, initialBounds.hitCy, rng);
    assert.equal(firstTap.hit, true, `Level ${level} (${abilityId}): first tap must hit a live ghost`);
    const target = state.ghosts.find((g) => g.id === firstTap.ghostId)!;
    assert.ok(target, `Level ${level}: tapped ghost must exist in state`);
    const sp = state.spawnPoints.find((s) => s.id === target.spawnId)!;

    // Finish multi-hit ghosts (Uzun=2, Korkunç=2, Ateşli=2, Şişman=3) cleanly
    let safety = 0;
    while (!target.caught && safety < 5) {
      safety += 1;
      if ((target.fieryDodgeTimer ?? 0) > 0) {
        for (let k = 0; k < 8; k++) stepGame(state, 0.05, rng);
      }
      const currentBounds = getGhostVisualBounds(target, sp);
      const nextTap = handlePointerTap(state, currentBounds.cx, currentBounds.hitCy, rng);
      assert.equal(nextTap.hit, true, `Level ${level} (${abilityId}): follow-up tap must hit`);
    }

    assert.equal(target.caught, true, `Level ${level} (${abilityId}): ghost must be destroyed on tap`);
    assert.equal(target.lifecycle, 'dying');
    assert.ok(state.score > scoreBefore, `Level ${level}: real score must increase`);
    assert.ok(state.levelXp > xpBefore, `Level ${level}: real XP must increase`);
    assert.equal(state.caughtCount, caughtBefore + 1, `Level ${level}: caughtCount must increment by 1`);

    // Zero double-reward when tapping the destroyed ghost again
    const finalBounds = getGhostVisualBounds(target, sp);
    const duplicateTap = handlePointerTap(state, finalBounds.cx, finalBounds.hitCy, rng);
    assert.notEqual(
      duplicateTap.ghostId,
      target.id,
      `Level ${level}: destroyed ghost cannot be tapped or rewarded twice`
    );
  }

  // Skipping tutorial via ATLA (cancelItemIntroDemo) must NOT delete live ghosts and leaves them tappable
  const skipRng = makeDeterministicRng(0.61);
  const skipState = createInitialState(390, 844, 0, 'normal');
  startGame(skipState, skipRng, 2, 'normal', false);
  startItemIntroSurge(skipState, skipRng);
  for (let i = 0; i < 16; i++) stepGame(skipState, 0.05, skipRng);
  const liveCountBeforeSkip = skipState.ghosts.filter((g) => !g.ambient && !g.caught).length;
  assert.ok(liveCountBeforeSkip >= 2);

  cancelItemIntroDemo(skipState);
  const liveAfterSkip = skipState.ghosts.filter((g) => !g.ambient && !g.caught);
  assert.equal(
    liveAfterSkip.length,
    liveCountBeforeSkip,
    'Skipping intro (ATLA) must preserve live ghosts instead of deleting them'
  );
  const skipTarget = liveAfterSkip.find((g) => isGhostTappable(g));
  assert.ok(skipTarget, 'Ghost preserved after ATLA must be tappable');
  const skipSp = skipState.spawnPoints.find((s) => s.id === skipTarget.spawnId)!;
  const skipBounds = getGhostVisualBounds(skipTarget, skipSp);
  const skipTap = handlePointerTap(skipState, skipBounds.cx, skipBounds.hitCy, skipRng);
  assert.equal(skipTap.hit, true, 'Ghost preserved after ATLA must respond to real taps');
});
