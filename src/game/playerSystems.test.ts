import test from 'node:test';
import assert from 'node:assert/strict';
import { getBossConfig } from './boss';
import { getCharacterDefinition } from './characters';
import { DIFFICULTY_ORDER } from './difficulty';
import {
  createInitialGoldWallet,
  DAILY_LOGIN_GOLD_SCHEDULE,
  purchaseCatalogItem,
  toggleEquipShopItem,
  upgradeOwnedHelper,
} from './goldEconomy';
import {
  createInitialDifficultyMapStore,
  recordLevelCompletionForDifficulty,
} from './mapProgress';
import {
  buildPlayerProfileOverview,
  claimEnhancedDailyLoginReward,
  computePlayerAccountLevel,
  createInitialSmartTutorialState,
  DAILY_LOGIN_DAY7_COSMETIC_POOL,
  DAILY_LOGIN_DAY7_DUPLICATE_GOLD_BONUS,
  DEFAULT_PLAYER_SETTINGS,
  generateParentalGateChallenge,
  getDailyLoginOverview,
  getSmartTutorialEntry,
  GOOGLE_PLAY_TRANSPARENT_PACKAGES,
  loadPlayerSettings,
  loadSmartTutorialState,
  resetSmartTutorialSeen,
  resolveSmartTutorialIdForGhost,
  resolveSmartTutorialIdForLevel,
  savePlayerSettings,
  saveSmartTutorialState,
  SMART_TUTORIAL_CATALOG,
  triggerSmartTutorialIfUnseen,
  verifyParentalGateAnswer,
  VISUAL_EFFECT_INTENSITY_META,
  type StorageLike,
} from './playerSystems';
import {
  applyGameplayProgressionEvent,
  createInitialProgressionState,
} from './progressionSystem';
import type { PlayerProfileData } from '../services/leaderboardService';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

function createSampleProfile(overrides?: Partial<PlayerProfileData>): PlayerProfileData {
  return {
    uid: 'guest_test',
    username: 'TestAvci',
    usernameLower: 'testavci',
    isGuest: true,
    totalGames: 12,
    bestScore: 5400,
    bestLevel: 10,
    bestCombo: 22,
    totalXp: 3200,
    totalCoins: 420,
    extraLives: 2,
    totalLivesCollected: 4,
    caughtGiant: 1,
    caughtScary: 5,
    caughtScholar: 6,
    caughtFiery: 4,
    caughtPrankster: 3,
    caughtWealthy: 7,
    bestVeryEasy: 1800,
    bestEasy: 2600,
    bestNormal: 5400,
    bestHard: 900,
    bestMaster: 0,
    walletMigrated: true,
    ...overrides,
  };
}

test('A. Player Profile aggregates all 5 difficulties separately and keeps shared wallet & cosmetics unified', () => {
  let mapStore = createInitialDifficultyMapStore();
  // Complete Level 1 & 2 on very_easy (Bebek)
  mapStore = recordLevelCompletionForDifficulty(mapStore, 'very_easy', 1, 800, 3, {
    escapedCount: 0,
    earnedXp: 150,
  }).nextStore;
  mapStore = recordLevelCompletionForDifficulty(mapStore, 'very_easy', 2, 1100, 2, {
    escapedCount: 2,
    earnedXp: 210,
  }).nextStore;
  // Complete Level 1 & Level 10 Boss on normal (Ergen)
  mapStore = recordLevelCompletionForDifficulty(mapStore, 'normal', 1, 1400, 3, {
    escapedCount: 0,
    earnedXp: 300,
  }).nextStore;
  mapStore = recordLevelCompletionForDifficulty(mapStore, 'normal', 10, 4800, 3, {
    escapedCount: 1,
    earnedXp: 1200,
  }).nextStore;

  let wallet = createInitialGoldWallet(600);
  wallet = purchaseCatalogItem(wallet, 'helper_basic').wallet; // 100g (auto-equipped)
  wallet = upgradeOwnedHelper(wallet, 'helper_basic').wallet; // lv 2
  wallet = purchaseCatalogItem(wallet, 'ability_magic_lantern').wallet;
  wallet = purchaseCatalogItem(wallet, 'fx_golden_sparkle').wallet;
  if (wallet.equippedEffectId !== 'fx_golden_sparkle') {
    wallet = toggleEquipShopItem(wallet, 'fx_golden_sparkle').wallet;
  }

  let prog = createInitialProgressionState();
  prog = applyGameplayProgressionEvent(prog, {
    type: 'ghost_caught',
    ghostId: 1,
    kind: 'normal',
    isBoss: false,
    level: 1,
    difficulty: 'normal',
    comboMultiplier: 5,
    comboReachedX5ThisCatch: true,
    coinsAwarded: 0,
    isAdminTest: false,
  }).state;
  prog = applyGameplayProgressionEvent(prog, {
    type: 'ghost_caught',
    ghostId: 2,
    kind: 'rare',
    isBoss: true,
    level: 10,
    difficulty: 'normal',
    comboMultiplier: 2,
    comboReachedX5ThisCatch: false,
    coinsAwarded: 0,
    isAdminTest: false,
  }).state;

  const overview = buildPlayerProfileOverview({
    profile: createSampleProfile({ totalCoins: wallet.balance }),
    goldWallet: wallet,
    mapProgressStore: mapStore,
    progression: prog,
  });

  assert.equal(overview.perDifficulty.length, DIFFICULTY_ORDER.length);
  const babyRow = overview.perDifficulty.find((d) => d.difficulty === 'very_easy')!;
  const teenRow = overview.perDifficulty.find((d) => d.difficulty === 'normal')!;
  const masterRow = overview.perDifficulty.find((d) => d.difficulty === 'master')!;

  assert.equal(babyRow.completedLevelsCount, 2);
  assert.equal(babyRow.level10BossDefeated, false);
  assert.equal(teenRow.completedLevelsCount, 2);
  assert.equal(teenRow.level10BossDefeated, true);
  assert.equal(masterRow.completedLevelsCount, 0);

  // Shared single-account inventory & wallet
  assert.equal(overview.currentGold, wallet.balance);
  assert.equal(overview.ownedHelpers.length, 1);
  assert.equal(overview.ownedHelpers[0].level, 2);
  assert.equal(overview.ownedHelpers[0].isEquipped, true);
  assert.equal(overview.ownedAbilities.length, 1);
  assert.equal(overview.ownedAbilities[0].charges, 1);
  assert.equal(overview.ownedEffects.length, 1);
  assert.equal(overview.ownedEffects[0].isEquipped, true);

  assert.equal(overview.totalCompletedLevels, 4);
  assert.equal(overview.highestComboStreak, 22);
  assert.equal(overview.highestComboMultiplier, 5);
  assert.equal(overview.level10BossDefeatedAny, true);
  assert.equal(overview.collectionUnlockedCount >= 2, true);
  assert.equal(overview.playerLevel >= 3, true);
});

test('A2. computePlayerAccountLevel scales monotonically and caps cleanly at 50', () => {
  const start = computePlayerAccountLevel(0, 1);
  const mid = computePlayerAccountLevel(20000, 10);
  const max = computePlayerAccountLevel(9_999_999, 50);
  assert.equal(start.level, 1);
  assert.equal(mid.level >= 10, true);
  assert.equal(max.level, 50);
});

test('B. Enhanced Daily Login blocks double-claim same day, rolls over accurately, grants Day 7 cosmetic + duplicate fallback, and isolates Admin Test', () => {
  let wallet = createInitialGoldWallet(0);

  // Admin Test Mode strictly blocked
  const adminAttempt = claimEnhancedDailyLoginReward(wallet, '2026-06-01', {
    isAdminTest: true,
  });
  assert.equal(adminAttempt.ok, false);
  assert.equal(adminAttempt.blockedByAdmin, true);
  assert.equal(adminAttempt.wallet.balance, 0);

  // Day 1 real claim succeeds
  const day1 = claimEnhancedDailyLoginReward(wallet, '2026-06-01');
  assert.equal(day1.ok, true);
  assert.equal(day1.streakDay, 1);
  assert.equal(day1.goldAwarded, DAILY_LOGIN_GOLD_SCHEDULE[0]);
  assert.equal(day1.cosmeticAwarded, null);
  wallet = day1.wallet;

  // Same day second claim (e.g., after app close & reopen) MUST fail
  const sameDayAgain = claimEnhancedDailyLoginReward(wallet, '2026-06-01');
  assert.equal(sameDayAgain.ok, false);
  assert.equal(sameDayAgain.alreadyClaimed, true);
  assert.equal(sameDayAgain.goldAwarded, 0);
  assert.equal(sameDayAgain.wallet.balance, wallet.balance);

  // Days 2..6 consecutive claims
  const dates = [
    '2026-06-02',
    '2026-06-03',
    '2026-06-04',
    '2026-06-05',
    '2026-06-06',
  ];
  for (let i = 0; i < dates.length; i++) {
    const res = claimEnhancedDailyLoginReward(wallet, dates[i]);
    assert.equal(res.ok, true);
    assert.equal(res.streakDay, i + 2);
    assert.equal(res.goldAwarded, DAILY_LOGIN_GOLD_SCHEDULE[i + 1]);
    wallet = res.wallet;
  }

  // Day 7 grants Day 7 gold (40) + 1 unowned cosmetic from DAILY_LOGIN_DAY7_COSMETIC_POOL
  const overviewBeforeDay7 = getDailyLoginOverview(wallet, '2026-06-07');
  assert.equal(overviewBeforeDay7.canClaimToday, true);
  assert.equal(overviewBeforeDay7.nextStreakDay, 7);
  assert.equal(overviewBeforeDay7.nextCosmeticReward?.id, DAILY_LOGIN_DAY7_COSMETIC_POOL[0]);

  const day7 = claimEnhancedDailyLoginReward(wallet, '2026-06-07');
  assert.equal(day7.ok, true);
  assert.equal(day7.streakDay, 7);
  assert.equal(day7.goldAwarded, DAILY_LOGIN_GOLD_SCHEDULE[6]);
  assert.equal(day7.cosmeticAwarded?.id, DAILY_LOGIN_DAY7_COSMETIC_POOL[0]);
  assert.equal(day7.wallet.ownedItemIds.includes(DAILY_LOGIN_DAY7_COSMETIC_POOL[0]), true);

  // If all Day 7 pool effects are owned and pool abilities are maxed (9/9), Day 7 grants controlled +15 Altın fallback
  let allOwnedWallet = createInitialGoldWallet(500);
  allOwnedWallet = {
    ...allOwnedWallet,
    ownedItemIds: [...DAILY_LOGIN_DAY7_COSMETIC_POOL],
    abilityCharges: {
      ability_magic_lantern: 25,
      ability_hourglass: 25,
      ability_magic_net: 25,
      ability_swamp_shield: 25,
      ability_gold_magnet: 25,
    },
    dailyLogin: {
      lastClaimDate: '2026-06-06',
      streakDay: 6,
      totalClaims: 6,
    },
  };
  const day7Fallback = claimEnhancedDailyLoginReward(allOwnedWallet, '2026-06-07');
  assert.equal(day7Fallback.ok, true);
  assert.equal(day7Fallback.cosmeticAwarded, null);
  assert.equal(day7Fallback.duplicateFallbackGold, DAILY_LOGIN_DAY7_DUPLICATE_GOLD_BONUS);
  assert.equal(
    day7Fallback.goldAwarded,
    DAILY_LOGIN_GOLD_SCHEDULE[6] + DAILY_LOGIN_DAY7_DUPLICATE_GOLD_BONUS
  );
});

test('C. Smart Tutorial reads exact requiredHits directly from source characters.ts & boss.ts and persists seen tips safely', () => {
  assert.equal(SMART_TUTORIAL_CATALOG.length, 12);

  // Verify every single ghost & Boss entry matches exact source-code requiredHits / maxHp
  for (const entry of SMART_TUTORIAL_CATALOG) {
    if (entry.isBoss) {
      const bossCfg = getBossConfig(entry.unlockLevel);
      assert.equal(
        entry.requiredHits,
        bossCfg.maxHp,
        `Boss ${entry.id} must match boss.ts maxHp`
      );
    } else {
      const charDef = getCharacterDefinition(entry.kind);
      assert.equal(
        entry.requiredHits,
        charDef.requiredHits,
        `Ghost ${entry.id} must match characters.ts requiredHits`
      );
    }
  }

  // Spot-check key required Level 1-20 unlock targets
  assert.equal(resolveSmartTutorialIdForLevel(2), 'small');
  assert.equal(resolveSmartTutorialIdForLevel(3), 'approacher');
  assert.equal(resolveSmartTutorialIdForLevel(4), 'tall');
  assert.equal(resolveSmartTutorialIdForLevel(5), 'fat');
  assert.equal(resolveSmartTutorialIdForLevel(10), 'boss_10');
  assert.equal(resolveSmartTutorialIdForLevel(11), 'scholar');
  assert.equal(resolveSmartTutorialIdForLevel(12), 'scary');
  assert.equal(resolveSmartTutorialIdForLevel(13), 'fiery');
  assert.equal(resolveSmartTutorialIdForLevel(14), 'prankster');
  assert.equal(resolveSmartTutorialIdForLevel(15), 'wealthy');
  assert.equal(resolveSmartTutorialIdForLevel(20), 'boss_20');
  assert.equal(resolveSmartTutorialIdForGhost('giant', true, 20), 'boss_20');
  assert.equal(getSmartTutorialEntry('fat').requiredHits, 3);
  assert.equal(getSmartTutorialEntry('tall').requiredHits, 2);
  assert.equal(getSmartTutorialEntry('boss_10').requiredHits, 50);
  assert.equal(getSmartTutorialEntry('boss_20').requiredHits, 100);

  // First-time trigger, duplicate suppression, Admin isolation, persistence, and reset
  const store = createMemoryStorage();
  let state = createInitialSmartTutorialState();

  const adminTry = triggerSmartTutorialIfUnseen(state, 'tall', { isAdminTest: true });
  assert.equal(adminTry.entry, null);
  assert.equal(adminTry.newlySeen, false);

  const first = triggerSmartTutorialIfUnseen(state, 'tall', { isAdminTest: false });
  assert.equal(first.newlySeen, true);
  assert.equal(first.entry?.id, 'tall');
  state = first.nextState;

  const second = triggerSmartTutorialIfUnseen(state, 'tall', { isAdminTest: false });
  assert.equal(second.newlySeen, false);
  assert.equal(second.entry, null);

  saveSmartTutorialState(state, store);
  const reloaded = loadSmartTutorialState(store);
  assert.deepEqual(reloaded.seenIds, ['tall']);

  const reset = resetSmartTutorialSeen(reloaded);
  assert.deepEqual(reset.seenIds, []);
  assert.equal(reset.tipsEnabled, true);
});

test('D. Player Settings clamp volumes, persist cleanly, and expose valid visual effect intensity metadata', () => {
  const store = createMemoryStorage();
  const initial = loadPlayerSettings(store);
  assert.deepEqual(initial, DEFAULT_PLAYER_SETTINGS);

  savePlayerSettings(
    {
      version: 1,
      musicVolume: 140, // should clamp to 100
      sfxVolume: -15, // should clamp to 0
      vibrationEnabled: false,
      visualEffectIntensity: 'low',
      performanceMode: 'auto',
      showHelperCompanion: false,
      parentalPurchaseProtection: true,
    },
    store
  );

  const reloaded = loadPlayerSettings(store);
  assert.equal(reloaded.musicVolume, 100);
  assert.equal(reloaded.sfxVolume, 0);
  assert.equal(reloaded.vibrationEnabled, false);
  assert.equal(reloaded.visualEffectIntensity, 'low');
  assert.equal(reloaded.showHelperCompanion, false);
  assert.equal(reloaded.parentalPurchaseProtection, false);

  assert.equal(VISUAL_EFFECT_INTENSITY_META.off.enabled, false);
  assert.equal(VISUAL_EFFECT_INTENSITY_META.off.alphaMultiplier, 0);
  assert.equal(VISUAL_EFFECT_INTENSITY_META.low.alphaMultiplier < 1, true);
  assert.equal(VISUAL_EFFECT_INTENSITY_META.normal.alphaMultiplier, 1);
  assert.equal(VISUAL_EFFECT_INTENSITY_META.high.alphaMultiplier > 1, true);
});

test('E. Google Play Families Parental Gate verifies exact adult answer and discloses transparent fixed-price packages', () => {
  const challenge = generateParentalGateChallenge(() => 0.25);
  assert.equal(challenge.promptText.includes('çarpı'), true);
  assert.equal(verifyParentalGateAnswer(challenge, String(challenge.expectedAnswer)), true);
  assert.equal(verifyParentalGateAnswer(challenge, String(challenge.expectedAnswer + 1)), false);
  assert.equal(verifyParentalGateAnswer(challenge, 'abc'), false);
  assert.equal(verifyParentalGateAnswer(challenge, ''), false);

  assert.equal(GOOGLE_PLAY_TRANSPARENT_PACKAGES.length, 4);
  assert.deepEqual(
    GOOGLE_PLAY_TRANSPARENT_PACKAGES.map((p) => p.goldAmount),
    [100, 300, 700, 1500]
  );
  for (const pkg of GOOGLE_PLAY_TRANSPARENT_PACKAGES) {
    assert.equal(pkg.billingChannel, 'google_play');
    assert.equal(pkg.isAvailableInWebPreview, false);
    assert.equal(pkg.clearPriceDisplay, null);
    assert.equal(pkg.priceSource, 'google_play_console');
    assert.equal(pkg.goldAmount > 0, true);
  }
});
