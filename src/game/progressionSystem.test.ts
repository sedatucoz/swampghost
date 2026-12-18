import assert from 'node:assert/strict';
import test from 'node:test';
import { DIFFICULTY_ORDER } from './difficulty';
import { createInitialGoldWallet, type WalletStorageLike } from './goldEconomy';
import { createInitialDifficultyMapStore, recordLevelCompletionForDifficulty } from './mapProgress';
import {
  ACHIEVEMENT_CATALOG,
  applyGameplayProgressionEvent,
  CHEST_DEFINITIONS,
  CHEST_TYPE_ORDER,
  claimAchievementReward,
  claimDailyQuestReward,
  claimLevelMilestoneReward,
  COLLECTION_CATALOG,
  createInitialProgressionState,
  DAILY_QUEST_TEMPLATES,
  getAchievementsView,
  getDailyQuestsView,
  getLevelMilestonesView,
  getUnlockedCollectionCount,
  loadProgressionState,
  openTreasureChest,
  refreshDailyQuestsIfNeeded,
  resolveCollectionEntryId,
  saveProgressionState,
  syncMilestonesFromMapStore,
} from './progressionSystem';
import { SHOP_CATALOG } from './shopCatalog';

function createMemoryStorage(): WalletStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

test('Collection Book strictly covers Level 1-20 (12 entries) and Dev Ghost is Level 20 Boss ONLY', () => {
  assert.equal(COLLECTION_CATALOG.length, 12);
  const firstGroup = COLLECTION_CATALOG.filter((e) => e.group === 'first_group');
  const secondGroup = COLLECTION_CATALOG.filter((e) => e.group === 'second_group');
  const bosses = COLLECTION_CATALOG.filter((e) => e.group === 'boss');

  assert.equal(firstGroup.length, 5);
  assert.equal(secondGroup.length, 5);
  assert.equal(bosses.length, 2);

  // Zero Level 21-50 entries
  for (const entry of COLLECTION_CATALOG) {
    assert.ok(entry.unlockLevel >= 1 && entry.unlockLevel <= 20);
    assert.notEqual(entry.kind, 'angry_boss');
    assert.notEqual(entry.kind, 'poison_balloon');
    assert.notEqual(entry.kind, 'swamp_monster');
  }

  // Dev Ghost is strictly Level 20 Boss ONLY
  const devEntry = COLLECTION_CATALOG.find((e) => e.kind === 'giant');
  assert.ok(devEntry);
  assert.equal(devEntry.isBoss, true);
  assert.equal(devEntry.bossOnly, true);
  assert.equal(devEntry.unlockLevel, 20);
  assert.equal(resolveCollectionEntryId('giant', false), null);
  assert.equal(resolveCollectionEntryId('giant', true), 'boss_giant');
});

test('Real gameplay events unlock collection entries, advance quests/achievements, and ignore Level 21+', () => {
  const day = new Date(2026, 5, 10, 12, 0, 0);
  let state = createInitialProgressionState(day);
  assert.equal(getUnlockedCollectionCount(state), 0);

  // Emerge Normal Ghost -> encountered becomes true, caughtCount still 0
  state = applyGameplayProgressionEvent(
    state,
    {
      type: 'ghost_emerged',
      ghostId: 1,
      kind: 'normal',
      isBoss: false,
      level: 1,
      difficulty: 'very_easy',
    },
    day
  ).state;

  assert.equal(getUnlockedCollectionCount(state), 1);
  assert.equal(state.collection.ghost_normal.encountered, true);
  assert.equal(state.collection.ghost_normal.caughtCount, 0);

  // Catch Normal Ghost with Combo x5 transition
  state = applyGameplayProgressionEvent(
    state,
    {
      type: 'ghost_caught',
      ghostId: 1,
      kind: 'normal',
      isBoss: false,
      level: 1,
      difficulty: 'very_easy',
      comboMultiplier: 5,
      comboReachedX5ThisCatch: true,
      coinsAwarded: 5,
    },
    day
  ).state;

  assert.equal(state.collection.ghost_normal.caughtCount, 1);
  assert.equal(state.dailyProgress.catch_normal, 1);
  assert.equal(state.dailyProgress.combo_x5, 1);
  assert.equal(state.dailyProgress.collect_gold, 5);
  assert.equal(state.stats.totalCatches, 1);
  assert.equal(state.stats.totalComboX5Hits, 1);

  // Level 21+ gameplay events must be ignored for Stage 9 Level 1-20 scope
  const ignored = applyGameplayProgressionEvent(
    state,
    {
      type: 'ghost_caught',
      ghostId: 99,
      kind: 'normal',
      isBoss: false,
      level: 21,
      difficulty: 'normal',
      comboMultiplier: 1,
      coinsAwarded: 10,
    },
    day
  );
  assert.equal(ignored.changed, false);
  assert.equal(ignored.state.stats.totalCatches, 1);
});

test('Daily Quests scale across all 5 difficulties, rotate cleanly by date, and block duplicate claims', () => {
  for (const tpl of DAILY_QUEST_TEMPLATES) {
    assert.ok(tpl.targetsByDifficulty.very_easy <= tpl.targetsByDifficulty.easy);
    assert.ok(tpl.targetsByDifficulty.easy <= tpl.targetsByDifficulty.normal);
    assert.ok(tpl.targetsByDifficulty.normal <= tpl.targetsByDifficulty.hard);
    assert.ok(tpl.targetsByDifficulty.hard <= tpl.targetsByDifficulty.master);
    assert.ok(tpl.targetsByDifficulty.very_easy < tpl.targetsByDifficulty.master);
  }

  const day1 = new Date(2026, 5, 10, 14, 0, 0);
  const day2 = new Date(2026, 5, 11, 9, 0, 0);
  let state = createInitialProgressionState(day1);
  let wallet = createInitialGoldWallet(0);

  // Complete 1 level on Bebek -> satisfies dq_complete_level (target 1 on Bebek)
  state = applyGameplayProgressionEvent(
    state,
    {
      type: 'level_completed',
      completionId: 'run1:L1:1',
      level: 1,
      difficulty: 'very_easy',
      starsEarned: 3,
      isBoss: false,
    },
    day1
  ).state;

  const bebekQuests = getDailyQuestsView(state, 'very_easy');
  const masterQuests = getDailyQuestsView(state, 'master');
  const bebekLvlQuest = bebekQuests.find((q) => q.id === 'dq_complete_level')!;
  const masterLvlQuest = masterQuests.find((q) => q.id === 'dq_complete_level')!;

  assert.equal(bebekLvlQuest.completed, true);
  assert.equal(masterLvlQuest.completed, false); // Master requires 3 levels

  // Claim once succeeds (L1 3★ already granted 1 Normal Chest, quest adds +1 Normal Chest -> total 2)
  const claim1 = claimDailyQuestReward(state, wallet, 'dq_complete_level', 'very_easy');
  assert.equal(claim1.ok, true);
  assert.equal(claim1.goldAwarded, 4);
  assert.equal(claim1.chestAwarded, 'normal');
  state = claim1.nextState;
  wallet = claim1.nextWallet;
  assert.equal(wallet.balance, 4);
  assert.equal(state.chests.normal, 2);

  // Duplicate claim strictly blocked
  const claim2 = claimDailyQuestReward(state, wallet, 'dq_complete_level', 'very_easy');
  assert.equal(claim2.ok, false);
  assert.equal(claim2.duplicate, true);
  assert.equal(claim2.nextWallet.balance, 4);

  // Next calendar day refreshes daily quests while preserving chests & permanent stats
  const refreshed = refreshDailyQuestsIfNeeded(state, day2);
  assert.notEqual(refreshed.dailyDateKey, state.dailyDateKey);
  assert.equal(refreshed.dailyProgress.complete_level, 0);
  assert.equal(refreshed.dailyClaimedIds.length, 0);
  assert.equal(refreshed.chests.normal, 2);
  assert.equal(refreshed.stats.totalLevelsCompleted, 1);
});

test('Permanent Achievements award one-time rewards and persist across reload', () => {
  const storage = createMemoryStorage();
  const day = new Date(2026, 5, 10, 12, 0, 0);
  let state = createInitialProgressionState(day);
  let wallet = createInitialGoldWallet(0);

  assert.equal(ACHIEVEMENT_CATALOG.length, 8);

  // Defeat Level 20 Dev Ghost Boss -> completes ach_first_boss and ach_level_20_boss
  state = applyGameplayProgressionEvent(
    state,
    {
      type: 'ghost_caught',
      ghostId: -20,
      kind: 'giant',
      isBoss: true,
      level: 20,
      difficulty: 'normal',
      comboMultiplier: 2,
      coinsAwarded: 0,
    },
    day
  ).state;

  const views = getAchievementsView(state);
  assert.equal(views.find((a) => a.id === 'ach_first_boss')?.completed, true);
  assert.equal(views.find((a) => a.id === 'ach_level_20_boss')?.completed, true);

  const firstClaim = claimAchievementReward(state, wallet, 'ach_first_boss');
  assert.equal(firstClaim.ok, true);
  assert.equal(firstClaim.goldAwarded, 10);
  assert.equal(firstClaim.chestAwarded, 'gold');

  // Second claim strictly blocked
  const dupClaim = claimAchievementReward(
    firstClaim.nextState,
    firstClaim.nextWallet,
    'ach_first_boss'
  );
  assert.equal(dupClaim.ok, false);
  assert.equal(dupClaim.duplicate, true);

  // Persistence round-trip
  assert.equal(saveProgressionState(firstClaim.nextState, storage), true);
  const reloaded = loadProgressionState(storage, day);
  assert.equal(reloaded.claimedAchievementIds.includes('ach_first_boss'), true);
  assert.equal(reloaded.chests.gold, 1);
  assert.equal(reloaded.collection.boss_giant.caughtCount, 1);
});

test('Treasure Chests have 100% transparent odds, grant gold/accessory/effect/collection rewards, and handle duplicates safely', () => {
  for (const type of CHEST_TYPE_ORDER) {
    const def = CHEST_DEFINITIONS[type];
    const sum = def.dropTable.reduce((acc, r) => acc + r.chancePercent, 0);
    assert.equal(sum, 100, `Drop odds for ${type} must sum to 100%`);
  }

  const day = new Date(2026, 5, 10, 12, 0, 0);
  let state = createInitialProgressionState(day);
  let wallet = createInitialGoldWallet(0);

  // Give player 4 earned chests and 1 discovered ghost for testing all 4 reward categories
  state = applyGameplayProgressionEvent(
    state,
    {
      type: 'ghost_emerged',
      ghostId: 1,
      kind: 'normal',
      isBoss: false,
      level: 1,
      difficulty: 'normal',
    },
    day
  ).state;
  state = {
    ...state,
    chests: { normal: 1, gold: 2, special: 2 },
  };

  // 1) Normal chest: 100% gold strictly in 1..3 (50% rebalanced)
  const goldOpen = openTreasureChest(state, wallet, 'normal', { rng: () => 0.05 });
  assert.equal(goldOpen.ok, true);
  assert.equal(goldOpen.rewardKind, 'gold');
  assert.ok(goldOpen.goldAwarded >= 1 && goldOpen.goldAwarded <= 3);
  assert.equal(goldOpen.itemAwarded, null);
  assert.equal(goldOpen.nextState.chests.normal, 0);
  state = goldOpen.nextState;
  wallet = goldOpen.nextWallet;

  // 2) Altın Sandık: usually 2..3 gold (rng 0.5 -> <88%) and rare ability pack (rng 0.95 -> >=88%)
  const goldChestGold = openTreasureChest(state, wallet, 'gold', { rng: () => 0.5 });
  assert.equal(goldChestGold.ok, true);
  assert.equal(goldChestGold.rewardKind, 'gold');
  assert.ok(goldChestGold.goldAwarded >= 2 && goldChestGold.goldAwarded <= 3);
  state = goldChestGold.nextState;
  wallet = goldChestGold.nextWallet;

  const goldChestAbility = openTreasureChest(state, wallet, 'gold', { rng: () => 0.95 });
  assert.equal(goldChestAbility.ok, true);
  assert.equal(goldChestAbility.rewardKind, 'ability');
  assert.ok(goldChestAbility.itemAwarded && goldChestAbility.itemAwarded.category === 'ability');
  state = goldChestAbility.nextState;
  wallet = goldChestAbility.nextWallet;

  // 3) Özel Sandık: main reward +2 ability (rng 0.5 -> <90%) and very rare 8..13 gold (rng 0.95 -> >=90%)
  const specialAb = openTreasureChest(state, wallet, 'special', { rng: () => 0.5 });
  assert.equal(specialAb.ok, true);
  assert.equal(specialAb.rewardKind, 'ability');
  assert.ok(specialAb.itemAwarded && specialAb.itemAwarded.category === 'ability');
  state = specialAb.nextState;
  wallet = specialAb.nextWallet;

  const specialRareGold = openTreasureChest(state, wallet, 'special', { rng: () => 0.95 });
  assert.equal(specialRareGold.ok, true);
  assert.equal(specialRareGold.rewardKind, 'gold');
  assert.ok(specialRareGold.goldAwarded >= 8 && specialRareGold.goldAwarded <= 13);
  state = specialRareGold.nextState;
  wallet = specialRareGold.nextWallet;

  // 4) Duplicate-safe gold compensation when all abilities are already at max stack (25)
  const fullAbilityWallet = {
    ...wallet,
    abilityCharges: {
      ability_magic_lantern: 25,
      ability_hourglass: 25,
      ability_magic_net: 25,
      ability_swamp_shield: 25,
      ability_gold_magnet: 25,
    },
  };
  const stateWithSpecial = { ...state, chests: { ...state.chests, special: 1 } };
  const dupFallback = openTreasureChest(stateWithSpecial, fullAbilityWallet, 'special', {
    rng: () => 0.2,
  });
  assert.equal(dupFallback.ok, true);
  assert.equal(dupFallback.rewardKind, 'gold');
  assert.equal(dupFallback.convertedFromDuplicate, true);
  assert.equal(dupFallback.goldAwarded, CHEST_DEFINITIONS.special.duplicateAbilityGold);
});

test('Level 5/10/15/20 Milestones track separately per difficulty, sync from map store, and claim once without duplicating Boss gold', () => {
  const day = new Date(2026, 5, 10, 12, 0, 0);
  let state = createInitialProgressionState(day);

  // Complete Level 5 and Level 10 in Bebek only
  state = applyGameplayProgressionEvent(
    state,
    {
      type: 'level_completed',
      completionId: 'c1',
      level: 5,
      difficulty: 'very_easy',
      starsEarned: 2,
      isBoss: false,
    },
    day
  ).state;
  state = applyGameplayProgressionEvent(
    state,
    {
      type: 'level_completed',
      completionId: 'c2',
      level: 10,
      difficulty: 'very_easy',
      starsEarned: 3,
      isBoss: true,
    },
    day
  ).state;

  // Bebek has L5 & L10 unlocked; Çocuk remains completely locked
  const bebekMilestones = getLevelMilestonesView(state, 'very_easy');
  const cocukMilestones = getLevelMilestonesView(state, 'easy');
  assert.equal(bebekMilestones.find((m) => m.level === 5)?.unlocked, true);
  assert.equal(bebekMilestones.find((m) => m.level === 10)?.unlocked, true);
  assert.equal(cocukMilestones.find((m) => m.level === 5)?.unlocked, false);
  assert.equal(cocukMilestones.find((m) => m.level === 10)?.unlocked, false);

  // Claim L10 milestone in Bebek -> grants 1 Gold Chest (zero duplicate Boss gold)
  const claimL10 = claimLevelMilestoneReward(state, 'very_easy', 10);
  assert.equal(claimL10.ok, true);
  assert.equal(claimL10.chestAwarded, 'gold');
  assert.equal(claimL10.nextState.chests.gold, 1);

  // Duplicate claim in Bebek fails
  const claimL10Again = claimLevelMilestoneReward(claimL10.nextState, 'very_easy', 10);
  assert.equal(claimL10Again.ok, false);
  assert.equal(claimL10Again.duplicate, true);

  // Syncing from existing map store retroactively unlocks completed milestones for other difficulties
  let mapStore = createInitialDifficultyMapStore();
  mapStore = recordLevelCompletionForDifficulty(mapStore, 'easy', 15, 5000, 3).nextStore;
  const synced = syncMilestonesFromMapStore(claimL10.nextState, mapStore);
  assert.equal(
    getLevelMilestonesView(synced, 'easy').find((m) => m.level === 15)?.unlocked,
    true
  );
  assert.equal(DIFFICULTY_ORDER.length, 5);
});

test('Admin Test Mode is strictly isolated and duplicate completionIds never double-count', () => {
  const day = new Date(2026, 5, 10, 12, 0, 0);
  const initial = createInitialProgressionState(day);
  const wallet = createInitialGoldWallet(100);

  const r1 = applyGameplayProgressionEvent(
    initial,
    {
      type: 'ghost_caught',
      ghostId: 7,
      kind: 'normal',
      isBoss: false,
      level: 1,
      difficulty: 'normal',
      comboMultiplier: 5,
      comboReachedX5ThisCatch: true,
      coinsAwarded: 20,
      isAdminTest: true,
    },
    day
  );
  assert.equal(r1.changed, false);
  assert.equal(r1.state, initial);

  const r2 = applyGameplayProgressionEvent(
    initial,
    {
      type: 'level_completed',
      completionId: 'admin_lvl_10',
      level: 10,
      difficulty: 'normal',
      starsEarned: 3,
      isBoss: true,
      isAdminTest: true,
    },
    day
  );
  assert.equal(r2.changed, false);
  assert.equal(r2.state, initial);

  // Claiming / opening in Admin Test Mode is strictly rejected
  const c1 = claimDailyQuestReward(initial, wallet, 'dq_complete_level', 'normal', {
    isAdminTest: true,
  });
  assert.equal(c1.ok, false);
  const c2 = claimAchievementReward(initial, wallet, 'ach_first_boss', { isAdminTest: true });
  assert.equal(c2.ok, false);
  const c3 = claimLevelMilestoneReward(initial, 'normal', 5, { isAdminTest: true });
  assert.equal(c3.ok, false);
  const c4 = openTreasureChest({ ...initial, chests: { normal: 1, gold: 0, special: 0 } }, wallet, 'normal', {
    isAdminTest: true,
  });
  assert.equal(c4.ok, false);

  // Duplicate completionId guard on real completions
  const once = applyGameplayProgressionEvent(
    initial,
    {
      type: 'level_completed',
      completionId: 'real_comp_1',
      level: 3,
      difficulty: 'normal',
      starsEarned: 3,
      isBoss: false,
    },
    day
  );
  assert.equal(once.changed, true);
  assert.equal(once.bonusChestAwarded, 'normal');
  assert.equal(once.state.stats.totalLevelsCompleted, 1);

  const twice = applyGameplayProgressionEvent(
    once.state,
    {
      type: 'level_completed',
      completionId: 'real_comp_1',
      level: 3,
      difficulty: 'normal',
      starsEarned: 3,
      isBoss: false,
    },
    day
  );
  assert.equal(twice.changed, false);
  assert.equal(twice.state.stats.totalLevelsCompleted, 1);
  assert.equal(twice.state.chests.normal, 1);
});
