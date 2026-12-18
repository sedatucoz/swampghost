import assert from 'node:assert/strict';
import test from 'node:test';
import { ABILITY_DEFINITIONS, ABILITY_IDS, ABILITY_MAX_CHARGES } from './abilities';
import { DIFFICULTY_ORDER, DIFFICULTY_PROFILES, getDifficultyMultiplier } from './difficulty';
import {
  hasCompletedDifficultyIntro,
  markDifficultyIntroCompleted,
} from './difficultyIntroCinematic';
import {
  createInitialState,
  handlePointerTap,
  spawnDropItem,
  startGame,
  stepGame,
} from './engine';
import {
  executeSafePlayerProgressReset,
  GAME_RESET_CONFIRM_MESSAGE,
  GAME_RESET_CONFIRM_TITLE,
  PLAYER_RESET_STORAGE_KEYS,
  PRESERVED_TECHNICAL_STORAGE_KEYS,
} from './gameReset';
import {
  calculateBossDefeatGold,
  calculateLevelClearGold,
  calculateLevelMilestoneGold,
  createInitialGoldWallet,
  DAILY_LOGIN_GOLD_SCHEDULE,
  GOLD_WALLET_STORAGE_KEY,
  loadGoldWallet,
  saveGoldWallet,
  simulateAllDifficultiesEconomyL1To20,
} from './goldEconomy';
import {
  loadIntroCinematicRecord,
  markIntroCinematicCompleted,
  shouldPlayOpeningCinematic,
} from './introCinematic';
import { getLevelConfig, getLevelRequiredXp } from './levels';
import {
  createInitialDifficultyMapStore,
  getDifficultyMapProgress,
  loadDifficultyMapStore,
  recordLevelCompletionForDifficulty,
  saveDifficultyMapStore,
} from './mapProgress';
import {
  DEFAULT_PLAYER_SETTINGS,
  loadPlayerSettings,
  PLAYER_SETTINGS_STORAGE_KEY,
  savePlayerSettings,
} from './playerSystems';
import {
  ACHIEVEMENT_CATALOG,
  applyGameplayProgressionEvent,
  BOSS_SPECIAL_CHEST_LEVELS,
  CHEST_DEFINITIONS,
  COLLECTION_CATALOG,
  createInitialProgressionState,
  DAILY_QUEST_TEMPLATES,
  getReachedLevelForDifficulty,
  getUnlockedCollectionCount,
  isCollectionEntryDiscovered,
  loadProgressionState,
  openTreasureChest,
  saveProgressionState,
  syncCollectionFromMapStore,
} from './progressionSystem';
import {
  getSwampDropLifetimeSec,
  SWAMP_DROP_LIFETIME_BY_DIFFICULTY,
} from './rewards';
import { getShopCatalogItem, HELPER_GHOST_PRICES } from './shopCatalog';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

// ============================================================================
// 1. Safe Game Reset Tests
// ============================================================================

test('1. Game Reset clears only allowlisted player keys, resets all 5 difficulties + videos, and preserves technical settings', () => {
  const storage = createMemoryStorage();

  // Exact Turkish confirmation copy check
  assert.equal(GAME_RESET_CONFIRM_TITLE, 'Oyunu Sıfırlamak İstiyor musunuz?');
  assert.equal(
    GAME_RESET_CONFIRM_MESSAGE,
    'Tüm oyun ilerlemeniz, seviyeleriniz, altınlarınız, XP puanlarınız, yardımcı hayaletleriniz, satın aldığınız oyun içi eşyalarınız, koleksiyonunuz, görev ilerlemeleriniz ve kayıtlı ödülleriniz silinecek. Oyuna en baştan başlayacaksınız. Bu işlem geri alınamaz. Emin misiniz?'
  );

  // Seed player progression across all systems & difficulties
  markIntroCinematicCompleted(storage);
  for (const diff of DIFFICULTY_ORDER) {
    markDifficultyIntroCompleted(diff, storage);
  }
  const wallet = createInitialGoldWallet(750);
  saveGoldWallet(wallet, storage);

  let mapStore = createInitialDifficultyMapStore();
  for (const diff of DIFFICULTY_ORDER) {
    mapStore = recordLevelCompletionForDifficulty(mapStore, diff, 1, 1200, 3).nextStore;
    mapStore = recordLevelCompletionForDifficulty(mapStore, diff, 2, 2400, 3).nextStore;
  }
  saveDifficultyMapStore(mapStore, storage);

  let prog = createInitialProgressionState();
  prog = applyGameplayProgressionEvent(prog, {
    type: 'level_completed',
    completionId: 'r1',
    level: 10,
    difficulty: 'normal',
    starsEarned: 3,
    isBoss: true,
  }).state;
  saveProgressionState(prog, storage);

  // Seed preserved technical/audio/receipt keys
  savePlayerSettings(
    {
      ...DEFAULT_PLAYER_SETTINGS,
      musicVolume: 33,
      sfxVolume: 44,
      vibrationEnabled: false,
      visualEffectIntensity: 'low',
    },
    storage
  );
  storage.setItem('swamp_ghost_visual_settings_v1', JSON.stringify({ effectsEnabled: false }));
  storage.setItem('swamp_ghost_gp_purchase_ledger_v1', JSON.stringify({ version: 1, records: [] }));
  storage.setItem('unrelated_app_key', 'keep_me');

  // Verify allowlist never contains preserved technical keys
  for (const preserved of PRESERVED_TECHNICAL_STORAGE_KEYS) {
    assert.equal(
      PLAYER_RESET_STORAGE_KEYS.includes(preserved),
      false,
      `Preserved key ${preserved} must NEVER be in reset allowlist`
    );
  }

  // Execute safe reset
  const res = executeSafePlayerProgressReset(storage);
  assert.equal(res.ok, true);
  assert.equal(res.skippedAlreadyInProgress, false);
  assert.ok(res.removedKeys.includes(GOLD_WALLET_STORAGE_KEY));

  // Verify ALL player progress + opening & 5 difficulty videos are cleanly reset
  assert.equal(loadIntroCinematicRecord(storage).completed, false);
  assert.equal(shouldPlayOpeningCinematic(storage), true);
  for (const diff of DIFFICULTY_ORDER) {
    assert.equal(hasCompletedDifficultyIntro(diff, storage), false);
  }

  const freshWallet = loadGoldWallet(0, storage);
  assert.equal(freshWallet.balance, 0);
  assert.equal(freshWallet.ownedItemIds.length, 0);

  const freshMap = loadDifficultyMapStore(storage, 'normal');
  for (const diff of DIFFICULTY_ORDER) {
    const dp = getDifficultyMapProgress(freshMap, diff);
    assert.equal(dp.highestUnlockedLevel, 1);
    assert.equal(Object.keys(dp.completedLevels).length, 0);
  }

  const freshProg = loadProgressionState(storage);
  assert.equal(freshProg.chests.normal, 0);
  assert.equal(freshProg.chests.gold, 0);
  assert.equal(freshProg.chests.special, 0);
  assert.equal(getUnlockedCollectionCount(freshProg), 0);

  // Verify audio/visual settings, Play ledger, and unrelated keys survived untouched
  const settingsAfter = loadPlayerSettings(storage);
  assert.equal(settingsAfter.musicVolume, 33);
  assert.equal(settingsAfter.sfxVolume, 44);
  assert.equal(settingsAfter.vibrationEnabled, false);
  assert.equal(settingsAfter.visualEffectIntensity, 'low');
  assert.ok(storage.getItem('swamp_ghost_gp_purchase_ledger_v1'));
  assert.equal(storage.getItem('unrelated_app_key'), 'keep_me');
});

// ============================================================================
// 2. Swamp Drop Lifetimes Across All 5 Difficulties
// ============================================================================

test('2. Swamp drop lifetimes strictly match 15s / 12s / 10s / 8s / 5s and expired drops never award or double-collect', () => {
  assert.deepEqual(SWAMP_DROP_LIFETIME_BY_DIFFICULTY, {
    very_easy: 15,
    easy: 12,
    normal: 10,
    hard: 8,
    master: 5,
  });

  const expectedByDiff: Record<(typeof DIFFICULTY_ORDER)[number], number> = {
    very_easy: 15,
    easy: 12,
    normal: 10,
    hard: 8,
    master: 5,
  };

  for (const diff of DIFFICULTY_ORDER) {
    assert.equal(getSwampDropLifetimeSec(diff), expectedByDiff[diff]);

    const rng = makeSeededRng(100 + expectedByDiff[diff]);
    const state = createInitialState(430, 900, 0, diff);
    startGame(state, rng, 1, diff, true);
    state.ghosts = [];
    state.drops = [];

    const drop = spawnDropItem(state, 'gold', 215, 650, 3);
    assert.equal(drop.maxLife, expectedByDiff[diff]);

    // Step smoothly in 0.05s frames (stepGame clamps single-frame dt to 0.05s)
    const ticksBeforeExpiry = Math.round((expectedByDiff[diff] - 0.2) / 0.05);
    for (let t = 0; t < ticksBeforeExpiry; t++) {
      stepGame(state, 0.05, rng);
    }
    assert.equal(state.drops.length, 1);

    // Expire cleanly past maxLife
    for (let t = 0; t < 8; t++) {
      stepGame(state, 0.05, rng);
    }
    assert.equal(state.drops.length, 0, `Drop on ${diff} must expire after ${expectedByDiff[diff]}s`);
    assert.equal(state.runCoins, 0, 'Expired drop must NEVER award gold');
    assert.ok(
      state.collectedDropIds.has(drop.id),
      'Expired drop ID must be retired so it can never reactivate'
    );

    // Tapping where the expired drop was grants nothing
    const tapAfterExpiry = handlePointerTap(state, drop.x, drop.y, rng);
    assert.equal(tapAfterExpiry.collectedDrop ?? null, null);
    assert.equal(state.runCoins, 0);
  }

  // Collecting a valid drop before expiry works once and NEVER double-collects
  const rng = makeSeededRng(999);
  const state = createInitialState(430, 900, 0, 'master');
  startGame(state, rng, 1, 'master', true);
  state.ghosts = [];
  state.drops = [];
  const goldDrop = spawnDropItem(state, 'gold', 215, 660, 2);
  stepGame(state, 0.05, rng);
  const tap1 = handlePointerTap(state, goldDrop.x, goldDrop.y, rng);
  assert.equal(tap1.collectedDrop?.kind, 'gold');
  assert.equal(tap1.collectedDrop?.amount, 2);
  assert.equal(state.runCoins, 2);
  const tap2 = handlePointerTap(state, goldDrop.x, goldDrop.y, rng);
  assert.equal(tap2.collectedDrop ?? null, null);
  assert.equal(state.runCoins, 2);
});

// ============================================================================
// 3. Rebalanced Treasure Chest System Tests
// ============================================================================

test('3. Treasure Chests obey exact rebalanced pools: Normal (1-5 gold only), Altın (3-6 gold + rare ability), Özel (+2 ability + very rare 15-25 gold)', () => {
  const rng = makeSeededRng(20261208);

  // 3A. Normal Sandık: 1,000 openings -> 100% gold in [1, 5], ZERO abilities/effects/collection/other chests
  let normalWallet = createInitialGoldWallet(0);
  let normalState = {
    ...createInitialProgressionState(),
    chests: { normal: 1000, gold: 0, special: 0 },
  };
  let normalMin = Infinity;
  let normalMax = -Infinity;
  for (let i = 0; i < 1000; i++) {
    const out = openTreasureChest(normalState, normalWallet, 'normal', { rng, timestampMs: i + 1 });
    assert.equal(out.ok, true);
    assert.equal(out.rewardKind, 'gold', 'Normal Sandık must ONLY award gold');
    assert.equal(out.itemAwarded, null);
    assert.ok(out.goldAwarded >= 1 && out.goldAwarded <= 5, `Normal gold out of 1..5: ${out.goldAwarded}`);
    normalMin = Math.min(normalMin, out.goldAwarded);
    normalMax = Math.max(normalMax, out.goldAwarded);
    normalState = out.nextState;
    normalWallet = out.nextWallet;
  }
  assert.equal(normalMin, 1);
  assert.equal(normalMax, 5);
  assert.equal(normalState.chests.normal, 0);
  // Cannot open when 0 left
  const emptyNormal = openTreasureChest(normalState, normalWallet, 'normal', { rng });
  assert.equal(emptyNormal.ok, false);

  // 3B. Altın Sandık: 500 openings -> mostly 3..6 gold (~88%), low-chance +1 ability (~12%)
  let goldChestGoldCount = 0;
  let goldChestAbilityCount = 0;
  for (let i = 0; i < 500; i++) {
    const freshW = createInitialGoldWallet(0);
    const freshS = {
      ...createInitialProgressionState(),
      chests: { normal: 0, gold: 1, special: 0 },
    };
    const out = openTreasureChest(freshS, freshW, 'gold', { rng, timestampMs: i + 1 });
    assert.equal(out.ok, true);
    if (out.rewardKind === 'gold') {
      goldChestGoldCount++;
      assert.ok(out.goldAwarded >= 3 && out.goldAwarded <= 6, `Altın Sandık gold out of 3..6: ${out.goldAwarded}`);
    } else if (out.rewardKind === 'ability') {
      goldChestAbilityCount++;
      assert.ok(out.itemAwarded && out.itemAwarded.category === 'ability');
    } else {
      assert.fail(`Unexpected Altın Sandık rewardKind: ${out.rewardKind}`);
    }
  }
  assert.ok(goldChestGoldCount > goldChestAbilityCount * 4, 'Altın Sandık must mostly grant gold');
  assert.ok(goldChestAbilityCount >= 30 && goldChestAbilityCount <= 95, `Expected ~12% ability rate, got ${goldChestAbilityCount}/500`);

  // 3C. Özel Sandık: 500 openings -> mostly +2 ability (~90%), very rare 15..25 gold (~10%)
  let specialAbilityCount = 0;
  let specialGoldCount = 0;
  for (let i = 0; i < 500; i++) {
    const freshW = createInitialGoldWallet(0);
    const freshS = {
      ...createInitialProgressionState(),
      chests: { normal: 0, gold: 0, special: 1 },
    };
    const out = openTreasureChest(freshS, freshW, 'special', { rng, timestampMs: i + 1 });
    assert.equal(out.ok, true);
    if (out.rewardKind === 'ability') {
      specialAbilityCount++;
      const totalCharges = ABILITY_IDS.reduce((s, id) => s + (out.nextWallet.abilityCharges[id] ?? 0), 0);
      assert.equal(totalCharges, 2, 'Özel Sandık ability roll must grant +2 charges');
    } else if (out.rewardKind === 'gold') {
      specialGoldCount++;
      assert.ok(out.goldAwarded >= 15 && out.goldAwarded <= 25, `Özel Sandık rare gold out of 15..25: ${out.goldAwarded}`);
    } else {
      assert.fail(`Unexpected Özel Sandık rewardKind: ${out.rewardKind}`);
    }
  }
  assert.ok(specialAbilityCount >= 415 && specialAbilityCount <= 485, `Expected ~90% ability rate, got ${specialAbilityCount}/500`);
  assert.ok(specialGoldCount >= 20 && specialGoldCount <= 85, `Expected ~10% rare gold rate, got ${specialGoldCount}/500`);

  // 3D. Özel Sandık spill-over when picked ability has only 1 space left (total +2 charges never lost!)
  const almostFullWallet = {
    ...createInitialGoldWallet(0),
    abilityCharges: {
      ability_magic_lantern: ABILITY_MAX_CHARGES - 1,
      ability_hourglass: ABILITY_MAX_CHARGES - 1,
      ability_magic_net: ABILITY_MAX_CHARGES,
      ability_swamp_shield: ABILITY_MAX_CHARGES,
      ability_gold_magnet: ABILITY_MAX_CHARGES,
    },
  };
  const spillState = {
    ...createInitialProgressionState(),
    chests: { normal: 0, gold: 0, special: 1 },
  };
  const spillOut = openTreasureChest(spillState, almostFullWallet, 'special', { rng: () => 0.1 });
  assert.equal(spillOut.ok, true);
  assert.equal(spillOut.rewardKind, 'ability');
  assert.equal(spillOut.nextWallet.abilityCharges.ability_magic_lantern, ABILITY_MAX_CHARGES);
  assert.equal(spillOut.nextWallet.abilityCharges.ability_hourglass, ABILITY_MAX_CHARGES);
});

// ============================================================================
// 4. Progress-Gated Collection Book Tests
// ============================================================================

test('4. Collection Book unlocks strictly by reached level (without needing capture), never unlocks future levels early, and tracks 5 difficulties independently', () => {
  let state = createInitialProgressionState();

  // Brand-new save: all 12 entries are locked silhouettes
  assert.equal(getUnlockedCollectionCount(state, 'all'), 0);

  // Reach Level 1 on Bebek (no ghost caught yet) -> Normal Ghost (L1) unlocks immediately; L2+ stay silhouettes
  state = applyGameplayProgressionEvent(state, {
    type: 'level_started',
    level: 1,
    difficulty: 'very_easy',
  }).state;
  assert.equal(getReachedLevelForDifficulty(state, 'very_easy'), 1);
  assert.equal(getReachedLevelForDifficulty(state, 'master'), 0);
  assert.equal(getUnlockedCollectionCount(state, 'very_easy'), 1);
  assert.equal(getUnlockedCollectionCount(state, 'master'), 0);

  const normalEntry = COLLECTION_CATALOG.find((e) => e.id === 'ghost_normal')!;
  const scholarEntry = COLLECTION_CATALOG.find((e) => e.id === 'ghost_scholar')!;
  const boss20Entry = COLLECTION_CATALOG.find((e) => e.id === 'boss_giant')!;
  assert.equal(isCollectionEntryDiscovered(state, normalEntry, 'very_easy'), true);
  assert.equal(isCollectionEntryDiscovered(state, scholarEntry, 'all'), false);
  assert.equal(isCollectionEntryDiscovered(state, boss20Entry, 'all'), false);

  // Premature ghost_emerged for Scholar (L11) at Level 5 must NEVER unlock Level 11 early
  state = applyGameplayProgressionEvent(state, {
    type: 'ghost_emerged',
    ghostId: 99,
    kind: 'scholar',
    isBoss: false,
    level: 5,
    difficulty: 'very_easy',
  }).state;
  assert.equal(isCollectionEntryDiscovered(state, scholarEntry, 'all'), false);

  // Reach Level 10 on Ergen -> Level 1-5 + Level 10 Boss unlock (6 entries), Level 11+ stay silhouettes!
  state = applyGameplayProgressionEvent(state, {
    type: 'level_started',
    level: 10,
    difficulty: 'normal',
  }).state;
  assert.equal(getUnlockedCollectionCount(state, 'normal'), 6);
  assert.equal(isCollectionEntryDiscovered(state, scholarEntry, 'all'), false);

  // Reach Level 11 on Ergen -> Level 11 Bilgin Hayalet unlocks automatically (0 catches required!), L12+ still locked
  state = applyGameplayProgressionEvent(state, {
    type: 'level_started',
    level: 11,
    difficulty: 'normal',
  }).state;
  assert.equal(isCollectionEntryDiscovered(state, scholarEntry, 'normal'), true);
  assert.equal(isCollectionEntryDiscovered(state, scholarEntry, 'all'), true);
  assert.equal(isCollectionEntryDiscovered(state, scholarEntry, 'very_easy'), false);
  assert.equal(state.collection.ghost_scholar.caughtCount, 0);
  const scaryEntry = COLLECTION_CATALOG.find((e) => e.id === 'ghost_scary')!;
  assert.equal(isCollectionEntryDiscovered(state, scaryEntry, 'all'), false);

  // Syncing from mapStore unlocks levels reached on another difficulty cleanly
  let mapStore = createInitialDifficultyMapStore();
  mapStore = recordLevelCompletionForDifficulty(mapStore, 'hard', 19, 9000, 3).nextStore;
  state = syncCollectionFromMapStore(state, mapStore);
  assert.equal(getReachedLevelForDifficulty(state, 'hard'), 20);
  assert.equal(isCollectionEntryDiscovered(state, boss20Entry, 'hard'), true);
  assert.equal(getUnlockedCollectionCount(state, 'all'), 12);
});

// ============================================================================
// 5 & 6. Every-Level 3-Star Normal Chest (L1–50) + Every-10th Boss Special Chest
// ============================================================================

test('5 & 6. Every Level 1–50 awards 1 Normal Chest on first 3-star clear and Boss Levels 10/20/30/40/50 award 1 Special Chest once per difficulty', () => {
  const storage = createMemoryStorage();
  let state = createInitialProgressionState();

  assert.deepEqual(BOSS_SPECIAL_CHEST_LEVELS, [10, 20, 30, 40, 50]);

  // 1★ & 2★ on Level 4 -> 0 Normal Chest
  const l4TwoStar = applyGameplayProgressionEvent(state, {
    type: 'level_completed',
    completionId: 'l4_2star',
    level: 4,
    difficulty: 'normal',
    starsEarned: 2,
    isBoss: false,
  });
  assert.equal(l4TwoStar.normalChestAwarded, false);
  assert.equal(l4TwoStar.specialChestAwarded, false);
  assert.equal(l4TwoStar.state.chests.normal, 0);
  state = l4TwoStar.state;

  // Later upgrading Level 4 to 3★ -> awards 1 Normal Chest!
  const l4ThreeStar = applyGameplayProgressionEvent(state, {
    type: 'level_completed',
    completionId: 'l4_3star',
    level: 4,
    difficulty: 'normal',
    starsEarned: 3,
    isBoss: false,
  });
  assert.equal(l4ThreeStar.normalChestAwarded, true);
  assert.equal(l4ThreeStar.specialChestAwarded, false);
  assert.equal(l4ThreeStar.state.chests.normal, 1);
  state = l4ThreeStar.state;

  // Replaying Level 4 with 3★ -> NEVER awards again
  const l4Replay = applyGameplayProgressionEvent(state, {
    type: 'level_completed',
    completionId: 'l4_3star_replay',
    level: 4,
    difficulty: 'normal',
    starsEarned: 3,
    isBoss: false,
  });
  assert.equal(l4Replay.normalChestAwarded, false);
  assert.equal(l4Replay.state.chests.normal, 1);
  state = l4Replay.state;

  // Completing Level 4 with 3★ on a DIFFERENT difficulty (Usta) -> awards independently!
  const l4Master = applyGameplayProgressionEvent(state, {
    type: 'level_completed',
    completionId: 'l4_master_3star',
    level: 4,
    difficulty: 'master',
    starsEarned: 3,
    isBoss: false,
  });
  assert.equal(l4Master.normalChestAwarded, true);
  assert.equal(l4Master.state.chests.normal, 2);
  state = l4Master.state;

  // Completing Level 10 Boss with 3★ -> awards BOTH Normal Chest AND Special Chest separately!
  const boss10ThreeStar = applyGameplayProgressionEvent(state, {
    type: 'level_completed',
    completionId: 'boss10_3star',
    level: 10,
    difficulty: 'normal',
    starsEarned: 3,
    isBoss: true,
  });
  assert.equal(boss10ThreeStar.normalChestAwarded, true);
  assert.equal(boss10ThreeStar.specialChestAwarded, true);
  assert.equal(boss10ThreeStar.state.chests.normal, 3);
  assert.equal(boss10ThreeStar.state.chests.special, 1);
  state = boss10ThreeStar.state;

  // Replaying Level 10 Boss with 3★ -> awards NEITHER again
  const boss10Replay = applyGameplayProgressionEvent(state, {
    type: 'level_completed',
    completionId: 'boss10_replay',
    level: 10,
    difficulty: 'normal',
    starsEarned: 3,
    isBoss: true,
  });
  assert.equal(boss10Replay.normalChestAwarded, false);
  assert.equal(boss10Replay.specialChestAwarded, false);
  assert.equal(boss10Replay.state.chests.special, 1);
  state = boss10Replay.state;

  // Boss Levels 20, 30, 40, 50 (even with 1★) each award 1 Special Chest once per difficulty
  for (const bossLv of [20, 30, 40, 50]) {
    const r = applyGameplayProgressionEvent(state, {
      type: 'level_completed',
      completionId: `boss_${bossLv}_1star`,
      level: bossLv,
      difficulty: 'normal',
      starsEarned: 1,
      isBoss: true,
    });
    assert.equal(r.specialChestAwarded, true, `Level ${bossLv} Boss must award 1 Special Chest`);
    assert.equal(r.normalChestAwarded, false, `1★ Level ${bossLv} Boss must not award Normal Chest`);
    state = r.state;
  }
  assert.equal(state.chests.special, 5);

  // Persistence check across reload
  saveProgressionState(state, storage);
  const reloaded = loadProgressionState(storage);
  assert.equal(reloaded.chests.normal, 3);
  assert.equal(reloaded.chests.special, 5);
  assert.equal(reloaded.awardedBossSpecialChestKeys.length, 5);
  assert.equal(reloaded.awardedThreeStarChestKeys.length, 3);
});

// ============================================================================
// 8 & 9. Reduced Quests/Achievements + 5-Difficulty Gold Economy & Untouched EXP
// ============================================================================

test('8 & 9. Rebalanced 5-difficulty gold economy stays monotonic within 20-30% spread, keeps 6 Helper base prices, reduces quests, and leaves EXP untouched', () => {
  // 1) Exact 6 Helper base prices preserved untouched
  assert.equal(HELPER_GHOST_PRICES.helper_basic, 100);
  assert.equal(HELPER_GHOST_PRICES.helper_explorer, 250);
  assert.equal(HELPER_GHOST_PRICES.helper_mage, 500);
  assert.equal(HELPER_GHOST_PRICES.helper_royal, 1000);
  assert.equal(HELPER_GHOST_PRICES.helper_nature, 2000);
  assert.equal(HELPER_GHOST_PRICES.helper_cosmic, 4000);
  assert.equal(getShopCatalogItem('helper_basic')?.price, 100);
  assert.equal(getShopCatalogItem('helper_cosmic')?.price, 4000);

  // 2) Non-ghost Magic Item Gold prices updated reasonably (helpers & crystals untouched)
  assert.equal(ABILITY_DEFINITIONS.ability_magic_net.price, 75);
  assert.equal(ABILITY_DEFINITIONS.ability_swamp_shield.price, 95);
  assert.equal(ABILITY_DEFINITIONS.ability_gold_magnet.price, 115);
  assert.equal(ABILITY_DEFINITIONS.ability_hourglass.price, 125);
  assert.equal(ABILITY_DEFINITIONS.ability_magic_lantern.price, 150);

  // 3) Daily quest & achievement gold rewards lowered while keeping targets intact
  const totalDailyTemplatesGold = DAILY_QUEST_TEMPLATES.reduce((s, q) => s + q.rewardGold, 0);
  assert.ok(totalDailyTemplatesGold <= 55, `Expected reduced quest pool <= 55, got ${totalDailyTemplatesGold}`);
  const totalAchievementGold = ACHIEVEMENT_CATALOG.reduce((s, a) => s + a.rewardGold, 0);
  assert.ok(totalAchievementGold <= 160, `Expected reduced achievement total <= 160, got ${totalAchievementGold}`);
  const weeklyLoginGold = DAILY_LOGIN_GOLD_SCHEDULE.reduce((s, v) => s + v, 0);
  assert.equal(weeklyLoginGold, 78);

  // 4) 5-Difficulty L1-20 economy simulation: monotonic & 20-30% Bebek -> Usta spread
  for (const avgStars of [2, 3] as const) {
    const sims = simulateAllDifficultiesEconomyL1To20(avgStars);
    for (let i = 1; i < sims.length; i++) {
      assert.ok(
        sims[i].totalGoldL1To20 > sims[i - 1].totalGoldL1To20,
        `${avgStars}★: ${sims[i].label} (${sims[i].totalGoldL1To20}) must exceed ${sims[i - 1].label} (${sims[i - 1].totalGoldL1To20})`
      );
    }
    const bebek = sims[0].totalGoldL1To20;
    const usta = sims[sims.length - 1].totalGoldL1To20;
    const spreadPct = ((usta - bebek) / bebek) * 100;
    assert.ok(
      spreadPct >= 20 && spreadPct <= 30,
      `${avgStars}★ Bebek->Usta spread must be within 20-30%, got ${spreadPct.toFixed(1)}% (${bebek} -> ${usta})`
    );
    // Ghost catching remains primary steady gold source across all difficulties
    for (const s of sims) {
      assert.ok(
        s.ghostAndDropGold > s.levelClearGold && s.ghostAndDropGold > s.bossGold,
        `${s.label}: ghost catching (${s.ghostAndDropGold}) must remain primary gold source`
      );
    }
  }

  // 5) EXP multipliers and Level-up targets completely untouched
  assert.equal(getDifficultyMultiplier('very_easy'), 1);
  assert.equal(getDifficultyMultiplier('easy'), 1.25);
  assert.equal(getDifficultyMultiplier('normal'), 1.5);
  assert.equal(getDifficultyMultiplier('hard'), 2);
  assert.equal(getDifficultyMultiplier('master'), 3);
  assert.equal(getLevelConfig(1, 'normal').requiredXp, getLevelRequiredXp(1, 'normal'));
  assert.equal(getLevelConfig(1, 'normal').requiredXp, 384);
  assert.equal(getLevelConfig(10, 'normal').requiredXp, getLevelRequiredXp(10, 'normal'));
  assert.equal(getLevelConfig(19, 'normal').requiredXp, getLevelRequiredXp(19, 'normal'));

  // Verify structured rewards scale cleanly across all 5 difficulties
  for (let i = 1; i < DIFFICULTY_ORDER.length; i++) {
    const prev = DIFFICULTY_ORDER[i - 1];
    const curr = DIFFICULTY_ORDER[i];
    assert.ok(calculateBossDefeatGold(10, curr, true) > calculateBossDefeatGold(10, prev, true));
    assert.ok(calculateLevelMilestoneGold(20, curr) > calculateLevelMilestoneGold(20, prev));
    assert.ok(
      calculateLevelClearGold(15, 3, curr, 0) >= calculateLevelClearGold(15, 3, prev, 0)
    );
  }
  assert.equal(Object.keys(DIFFICULTY_PROFILES).length, 5);
  assert.equal(CHEST_DEFINITIONS.normal.goldRange[0], 1);
  assert.equal(CHEST_DEFINITIONS.normal.goldRange[1], 5);
});
