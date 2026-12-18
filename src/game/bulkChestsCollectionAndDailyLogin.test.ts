import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BULK_CHEST_MIN_COUNT,
  CHEST_DEFINITIONS,
  COLLECTION_CATALOG,
  createInitialProgressionState,
  getTotalOwnedChests,
  openAllTreasureChests,
  type ProgressionState,
} from './progressionSystem';
import { GHOST_LEVEL_INTRO_DESCRIPTIONS } from './ghostIntroCatalog';
import {
  createInitialGoldWallet,
  DAILY_LOGIN_GOLD_SCHEDULE,
  normalizeGoldWallet,
} from './goldEconomy';
import {
  claimEnhancedDailyLoginReward,
  getDailyLoginOverview,
} from './playerSystems';

test('Collection catalog uses exact real in-game level intro descriptions and unlock levels', () => {
  assert.equal(COLLECTION_CATALOG.length, 12);

  const byId = new Map(COLLECTION_CATALOG.map((e) => [e.id, e]));
  assert.equal(byId.get('ghost_normal')?.unlockLevel, 1);
  assert.equal(byId.get('ghost_normal')?.description, GHOST_LEVEL_INTRO_DESCRIPTIONS.normal);

  assert.equal(byId.get('ghost_small')?.unlockLevel, 2);
  assert.equal(byId.get('ghost_small')?.description, GHOST_LEVEL_INTRO_DESCRIPTIONS.small);

  assert.equal(byId.get('ghost_approacher')?.unlockLevel, 3);
  assert.equal(byId.get('ghost_approacher')?.description, GHOST_LEVEL_INTRO_DESCRIPTIONS.approacher);

  assert.equal(byId.get('ghost_tall')?.unlockLevel, 4);
  assert.equal(byId.get('ghost_tall')?.description, GHOST_LEVEL_INTRO_DESCRIPTIONS.tall);

  assert.equal(byId.get('ghost_fat')?.unlockLevel, 5);
  assert.equal(byId.get('ghost_fat')?.description, GHOST_LEVEL_INTRO_DESCRIPTIONS.fat);

  assert.equal(byId.get('boss_rare')?.unlockLevel, 10);
  assert.equal(byId.get('boss_rare')?.description, GHOST_LEVEL_INTRO_DESCRIPTIONS.boss_rare);

  assert.equal(byId.get('ghost_scholar')?.unlockLevel, 11);
  assert.equal(byId.get('ghost_scholar')?.description, GHOST_LEVEL_INTRO_DESCRIPTIONS.scholar);

  assert.equal(byId.get('ghost_scary')?.unlockLevel, 12);
  assert.equal(byId.get('ghost_scary')?.description, GHOST_LEVEL_INTRO_DESCRIPTIONS.scary);

  assert.equal(byId.get('ghost_fiery')?.unlockLevel, 13);
  assert.equal(byId.get('ghost_fiery')?.description, GHOST_LEVEL_INTRO_DESCRIPTIONS.fiery);

  assert.equal(byId.get('ghost_prankster')?.unlockLevel, 14);
  assert.equal(byId.get('ghost_prankster')?.description, GHOST_LEVEL_INTRO_DESCRIPTIONS.prankster);

  assert.equal(byId.get('ghost_wealthy')?.unlockLevel, 15);
  assert.equal(byId.get('ghost_wealthy')?.description, GHOST_LEVEL_INTRO_DESCRIPTIONS.wealthy);

  assert.equal(byId.get('boss_giant')?.unlockLevel, 20);
  assert.equal(byId.get('boss_giant')?.description, GHOST_LEVEL_INTRO_DESCRIPTIONS.boss_giant);
});

test('Bulk chest threshold is > 3 (4+) and chest drop tables remain unchanged at 100%', () => {
  assert.equal(BULK_CHEST_MIN_COUNT, 4);
  for (const type of ['normal', 'gold', 'special'] as const) {
    const sum = CHEST_DEFINITIONS[type].dropTable.reduce((acc, row) => acc + row.chancePercent, 0);
    assert.equal(sum, 100, `Drop table sum for ${type} chest must remain 100%`);
  }
});

test('openAllTreasureChests opens all chests individually, sums rewards accurately, and blocks double-open', () => {
  const baseState = createInitialProgressionState(new Date('2026-12-13T10:00:00Z'));
  const stateWithChests: ProgressionState = {
    ...baseState,
    chests: {
      normal: 5,
      gold: 2,
      special: 1,
    },
  };
  const wallet = createInitialGoldWallet(100);

  assert.equal(getTotalOwnedChests(stateWithChests), 8);

  // Deterministic sequence mixing gold rolls (0.10) and ability rolls (0.72)
  const rolls = [0.1, 0.25, 0.72, 0.15, 0.05, 0.3, 0.65, 0.2, 0.1, 0.5, 0.2, 0.4];
  let idx = 0;
  const rng = () => rolls[idx++ % rolls.length];

  // Open only normal chests (5 chests)
  const normalBulk = openAllTreasureChests(stateWithChests, wallet, {
    chestType: 'normal',
    rng,
    timestampMs: 1_700_000_000_000,
  });

  assert.equal(normalBulk.ok, true);
  assert.equal(normalBulk.openedCount, 5);
  assert.equal(normalBulk.openedByType.normal, 5);
  assert.equal(normalBulk.openedByType.gold, 0);
  assert.equal(normalBulk.nextState.chests.normal, 0);
  assert.equal(normalBulk.nextState.chests.gold, 2);
  assert.equal(normalBulk.nextState.chests.special, 1);
  assert.equal(normalBulk.nextState.stats.totalChestsOpened, 5);
  assert.equal(
    normalBulk.nextWallet.balance,
    wallet.balance + normalBulk.totalGoldAwarded
  );

  // Repeating the call immediately MUST fail and award 0 gold (zero double-open!)
  const duplicateAttempt = openAllTreasureChests(normalBulk.nextState, normalBulk.nextWallet, {
    chestType: 'normal',
    rng,
    timestampMs: 1_700_000_000_500,
  });
  assert.equal(duplicateAttempt.ok, false);
  assert.equal(duplicateAttempt.openedCount, 0);
  assert.equal(duplicateAttempt.totalGoldAwarded, 0);
  assert.equal(duplicateAttempt.nextWallet.balance, normalBulk.nextWallet.balance);

  // Open remaining chests across all types (2 gold + 1 special = 3)
  const remainingBulk = openAllTreasureChests(normalBulk.nextState, normalBulk.nextWallet, {
    rng,
    timestampMs: 1_700_000_001_000,
  });
  assert.equal(remainingBulk.ok, true);
  assert.equal(remainingBulk.openedCount, 3);
  assert.equal(remainingBulk.openedByType.gold, 2);
  assert.equal(remainingBulk.openedByType.special, 1);
  assert.equal(getTotalOwnedChests(remainingBulk.nextState), 0);
  assert.equal(remainingBulk.nextState.stats.totalChestsOpened, 8);
  assert.equal(
    remainingBulk.nextWallet.balance,
    normalBulk.nextWallet.balance + remainingBulk.totalGoldAwarded
  );

  // Admin isolation blocks bulk opening without touching chests
  const adminBlocked = openAllTreasureChests(stateWithChests, wallet, {
    isAdminTest: true,
    rng,
  });
  assert.equal(adminBlocked.ok, false);
  assert.equal(adminBlocked.nextState.chests.normal, 5);
});

test('Daily login reward grants strictly once per calendar day across reloads and advances on next day', () => {
  const wallet0 = createInitialGoldWallet(20);
  const ovBefore = getDailyLoginOverview(wallet0, '2026-12-13');
  assert.equal(ovBefore.canClaimToday, true);
  assert.equal(ovBefore.nextStreakDay, 1);
  assert.equal(ovBefore.nextRewardGold, DAILY_LOGIN_GOLD_SCHEDULE[0]);

  const claim1 = claimEnhancedDailyLoginReward(wallet0, '2026-12-13');
  assert.equal(claim1.ok, true);
  assert.equal(claim1.goldAwarded, DAILY_LOGIN_GOLD_SCHEDULE[0]);
  assert.equal(claim1.wallet.balance, 20 + DAILY_LOGIN_GOLD_SCHEDULE[0]);

  // Simulate full JSON save & reload from localStorage
  const reloadedWallet = normalizeGoldWallet(JSON.parse(JSON.stringify(claim1.wallet)));
  const ovAfterReload = getDailyLoginOverview(reloadedWallet, '2026-12-13');
  assert.equal(ovAfterReload.canClaimToday, false);
  assert.equal(ovAfterReload.currentStreakDay, 1);

  // Second claim on the same day MUST be rejected
  const duplicateClaim = claimEnhancedDailyLoginReward(reloadedWallet, '2026-12-13');
  assert.equal(duplicateClaim.ok, false);
  assert.equal(duplicateClaim.alreadyClaimed, true);
  assert.equal(duplicateClaim.goldAwarded, 0);
  assert.equal(duplicateClaim.wallet.balance, claim1.wallet.balance);

  // Next calendar day unlocks Day 2
  const day2Overview = getDailyLoginOverview(reloadedWallet, '2026-12-14');
  assert.equal(day2Overview.canClaimToday, true);
  assert.equal(day2Overview.nextStreakDay, 2);
  assert.equal(day2Overview.nextRewardGold, DAILY_LOGIN_GOLD_SCHEDULE[1]);

  const claim2 = claimEnhancedDailyLoginReward(reloadedWallet, '2026-12-14');
  assert.equal(claim2.ok, true);
  assert.equal(claim2.goldAwarded, DAILY_LOGIN_GOLD_SCHEDULE[1]);
  assert.equal(
    claim2.wallet.balance,
    20 + DAILY_LOGIN_GOLD_SCHEDULE[0] + DAILY_LOGIN_GOLD_SCHEDULE[1]
  );
});
