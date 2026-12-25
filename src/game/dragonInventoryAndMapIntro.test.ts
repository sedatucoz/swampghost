import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CATALOG_HELPER_DEFINITIONS,
  DRAGON_EVOLUTION_STAGES,
  DRAGON_HELPER_ID,
} from './economyConfig';
import {
  buildHelperFiveStageProfile,
  DRAGON_INFO_PROFILE,
  formatHelperStageCadence,
} from './helperStageDetails';
import {
  createHelperCompanionState,
  isContinuousAttackHelper,
  PHOENIX_HELPER_ID,
} from './helperCompanion';
import {
  consumeAbilityCharge,
  createInitialGoldWallet,
  creditGoldToWallet,
  getAbilityChargeBreakdown,
  grantAbilityChargeToWallet,
  grantPurchasedCatalogHelperToWallet,
  grantVerifiedDragonEvolution,
  grantVerifiedDragonStarterPack,
  loadGoldWallet,
  normalizeGoldWallet,
  purchaseAbilityPack,
  purchaseCatalogHelperWithGold,
  purchaseCatalogItem,
  saveGoldWallet,
  selectActiveHelper,
  setWalletHelperEnabled,
  switchGoldWalletDifficulty,
  syncWalletCatalogHelperUnlocks,
  type WalletStorageLike,
} from './goldEconomy';
import {
  createInitialSwampCrystalWallet,
  creditCrystalsToWallet,
  upgradeCatalogHelperStage,
} from './crystalAndShopSystem';
import {
  createInitialDragonMapIntroState,
  isDragonMapIntroEligibleZone,
  loadDragonMapIntroState,
  markDragonMapIntroShown,
  shouldShowDragonMapIntro,
} from './dragonMapIntro';
import {
  createInitialState,
  getHudSnapshot,
  setActiveHelperCompanion,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import { DIFFICULTY_ORDER } from './difficulty';

function createMemoryStorage(): WalletStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

// ============================================================================
// 1. Dragon Continuous Attack & Detailed Info Profile
// ============================================================================

test('Dragon detailed info profile contains exact continuous-attack narrative, pricing, savings and quote without unproven damage percentages', () => {
  assert.equal(
    DRAGON_INFO_PROFILE.heading,
    'Ejderha Hayaleti – Efsanevi Sürekli Saldırı Gücü'
  );
  assert.match(DRAGON_INFO_PROFILE.intro, /sürekli saldırı/i);
  assert.equal(DRAGON_INFO_PROFILE.features.length, 5);
  assert.equal(DRAGON_INFO_PROFILE.features[0].title, 'Sürekli saldırı');
  assert.equal(DRAGON_INFO_PROFILE.starterPackPriceTry, '249,99 TL');
  assert.equal(DRAGON_INFO_PROFILE.singleUpgradesTotalTry, '659,96 TL');
  assert.equal(DRAGON_INFO_PROFILE.fullPackPriceTry, '529,99 TL');
  assert.equal(DRAGON_INFO_PROFILE.fullPackSavingsTry, '129,97 TL');
  assert.deepEqual(
    DRAGON_INFO_PROFILE.singleUpgradePrices.map((u) => u.priceTry),
    ['99,99 TL', '139,99 TL', '179,99 TL', '239,99 TL']
  );
  assert.equal(
    DRAGON_INFO_PROFILE.playerQuote,
    '“Ejderha sıradan bir yardımcı hayalet değildir. Efsanevi sürekli saldırı özelliği sayesinde saldırmak için beklemez; bataklıktaki mücadelen boyunca kesintisiz destek sağlar. Beş geliştirme seviyesiyle Ejderhanı ilerletebilir, istersen tüm seviyeleri tek seferde açarak en gelişmiş hâliyle kullanabilirsin. Daha güçlü ve sürekli bir yardımcı arıyorsan Ejderha senin için özel olarak tasarlandı.”'
  );

  // Zero unproven damage/power percentages in any Dragon text
  const allCopy = [
    DRAGON_INFO_PROFILE.heading,
    DRAGON_INFO_PROFILE.intro,
    ...DRAGON_INFO_PROFILE.features.map((f) => `${f.title} ${f.description}`),
    DRAGON_INFO_PROFILE.playerQuote,
    CATALOG_HELPER_DEFINITIONS[DRAGON_HELPER_ID].description,
    ...Object.values(DRAGON_EVOLUTION_STAGES).map((s) => `${s.name} ${s.attackTitle} ${s.tagline}`),
  ].join(' ');
  assert.equal(/%\d+|\d+%/.test(allCopy), false, 'Dragon copy must not contain unproven percentages');
});

test('Dragon uses true continuous attack intervals (0.95s down to 0.55s) and fires continuously in engine', () => {
  assert.equal(isContinuousAttackHelper(DRAGON_HELPER_ID), true);
  assert.equal(isContinuousAttackHelper('helper_candle'), false);
  assert.equal(formatHelperStageCadence(0.95, DRAGON_HELPER_ID), 'Sürekli Saldırı');

  const profile = buildHelperFiveStageProfile(DRAGON_HELPER_ID, {
    owned: true,
    equipped: true,
    currentLevel: 1,
  });
  assert.equal(profile.isDragon, true);
  assert.equal(profile.stages.length, 5);
  assert.deepEqual(
    [1, 2, 3, 4, 5].map((lvl) => DRAGON_EVOLUTION_STAGES[lvl as 1 | 2 | 3 | 4 | 5].attackIntervalSec),
    [0.95, 0.85, 0.75, 0.65, 0.55]
  );
  for (const stage of profile.stages) {
    assert.equal(stage.cadenceLabel, 'Sürekli Saldırı');
  }

  const companion = createHelperCompanionState(DRAGON_HELPER_ID, 5, 'normal');
  assert.equal(companion.autoAttackIntervalSec, 0.55);

  // Verify real engine fires Dragon continuously across multiple cycles within 3.2 seconds
  let seed = 4242;
  const rng = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  const state = createInitialState(400, 720, 0, 'normal');
  startGame(state, rng, 1, 'normal', false);
  for (let i = 0; i < 6; i++) spawnRandomGhost(state, rng);
  for (let i = 0; i < 12; i++) stepGame(state, 0.04, rng);
  setActiveHelperCompanion(state, DRAGON_HELPER_ID, 1, true);

  let strikesObserved = 0;
  let lastCaught = state.caughtCount;
  for (let i = 0; i < 80; i++) {
    if (state.ghosts.filter((g) => !g.caught && g.lifecycle !== 'dying').length < 3) {
      spawnRandomGhost(state, rng);
    }
    stepGame(state, 0.04, rng); // 3.2 seconds total -> Stage 1 Dragon (0.95s) fires >= 2 cycles!
    if (state.caughtCount > lastCaught) {
      strikesObserved++;
      lastCaught = state.caughtCount;
    }
  }
  const finalHud = getHudSnapshot(state);
  assert.equal(finalHud.helperCompanion?.isContinuousAttack, true);
  assert.equal(finalHud.helperCompanion?.autoAttackIntervalSec, 0.95);
  assert.ok(
    strikesObserved >= 2,
    `Expected Dragon continuous attack to fire multiple cycles within 3.2s, observed ${strikesObserved}`
  );
});

// ============================================================================
// 2. Helper Level Sprite Transparency Verification (60 PNGs)
// ============================================================================

test('All 60 helper level 1..5 PNG sprites exist and are valid RGBA PNGs', () => {
  const helpersDir = path.resolve(process.cwd(), 'public/assets/helpers');
  const slugs = [
    'balcik',
    'buzul',
    'dedektif',
    'ejderha',
    'elektrik',
    'golge',
    'kabak',
    'kivilcim',
    'korsan',
    'makinist',
    'mantar',
    'mum',
  ];
  let checked = 0;
  for (const slug of slugs) {
    for (let lvl = 1; lvl <= 5; lvl++) {
      const filePath = path.join(helpersDir, `${slug}_level_${lvl}.png`);
      assert.equal(fs.existsSync(filePath), true, `Missing helper sprite: ${filePath}`);
      const buf = fs.readFileSync(filePath);
      // PNG magic header
      assert.deepEqual(
        Array.from(buf.subarray(0, 8)),
        [137, 80, 78, 71, 13, 10, 26, 10],
        `Invalid PNG signature for ${filePath}`
      );
      // Color type byte in IHDR (offset 25): 6 = RGBA (truecolor with alpha)
      const colorType = buf[25];
      assert.equal(colorType, 6, `Expected RGBA (colorType=6) for ${filePath}, got ${colorType}`);
      checked++;
    }
  }
  assert.equal(checked, 60);
});

// ============================================================================
// 3. Per-Difficulty Inventory & Helper Isolation
// ============================================================================

test('Inventories, helpers, helper levels, equipped helper, and silhouette unlocks are strictly isolated per difficulty', () => {
  const storage = createMemoryStorage();
  let wallet = createInitialGoldWallet(10000, 'very_easy');

  // Grant ability items, unlock silhouettes, buy & upgrade helpers on Bebek (very_easy)
  wallet = grantAbilityChargeToWallet(wallet, 'ability_hourglass', 3).wallet;
  wallet = purchaseAbilityPack(wallet, 'ability_magic_lantern', 2, 10, {
    idempotencyKey: 'test_buy_lantern_bebek',
    storage,
  }).wallet;
  wallet = syncWalletCatalogHelperUnlocks(wallet, 12, { persist: true, storage });

  const buyCandleBebek = purchaseCatalogHelperWithGold(
    wallet,
    'helper_candle',
    { playerMaxLevel: 12, unlockedDifficulties: [...DIFFICULTY_ORDER] },
    { persist: true, storage }
  );
  assert.equal(buyCandleBebek.ok, true);
  wallet = buyCandleBebek.wallet;

  // Also grant Dragon & upgrade it to level 3 on Bebek
  wallet = grantVerifiedDragonStarterPack(wallet, {
    transactionKey: 'test_dragon_bebek',
    persist: true,
    storage,
  }).wallet;
  wallet = grantVerifiedDragonEvolution(wallet, {
    transactionKey: 'test_dragon_up3_bebek',
    targetLevel: 3,
    stages: [2, 3],
    allowGoldBonuses: false,
    persist: true,
    storage,
  }).wallet;

  // Equip helper_candle and toggle helperEnabled=false on Bebek
  wallet = selectActiveHelper(wallet, 'helper_candle', { persist: true, storage }).wallet;
  wallet = setWalletHelperEnabled(wallet, false, { persist: true, storage }).wallet;

  // 3 + 2 Dragon starter bonus = 5 hourglass, 2 + 2 Dragon starter bonus = 4 magic lantern
  assert.equal(wallet.abilityCharges.ability_hourglass, 5);
  assert.equal(wallet.abilityCharges.ability_magic_lantern, 4);
  assert.equal(wallet.ownedItemIds.includes('helper_candle'), true);
  assert.equal(wallet.ownedItemIds.includes(DRAGON_HELPER_ID), true);
  assert.equal(wallet.helperLevels[DRAGON_HELPER_ID], 3);
  assert.equal(wallet.equippedHelperId, 'helper_candle');
  assert.equal(wallet.helperEnabled, false);

  // Switch to Usta (master): earned items & helpers MUST stay isolated on Bebek,
  // while Gold-purchased ability charges (2 magic_lantern bought for 10 Gold) remain shared!
  wallet = switchGoldWalletDifficulty(wallet, 'master', { persist: true, storage });
  assert.equal(wallet.activeDifficulty, 'master');
  assert.equal(wallet.abilityCharges.ability_hourglass, 0);
  assert.equal(wallet.abilityCharges.ability_magic_lantern, 2);
  assert.deepEqual(getAbilityChargeBreakdown(wallet, 'ability_magic_lantern'), {
    total: 2,
    difficultyEarned: 0,
    sharedPurchased: 2,
  });
  assert.equal(wallet.ownedItemIds.includes('helper_candle'), false);
  assert.equal(wallet.ownedItemIds.includes(DRAGON_HELPER_ID), false);
  assert.equal(wallet.helperLevels['helper_candle'], undefined);
  assert.equal(wallet.helperLevels[DRAGON_HELPER_ID], undefined);
  assert.equal(wallet.equippedHelperId, null);
  assert.equal(wallet.helperEnabled, true);
  assert.deepEqual(wallet.unlockedCatalogHelperIds ?? [], []);

  // Shared gold balance stays intact across difficulties
  assert.ok(wallet.balance > 0);

  // Buying the SAME helper ('helper_candle') on Usta MUST succeed (not blocked by Bebek idempotency key)
  const buyCandleMaster = purchaseCatalogHelperWithGold(
    wallet,
    'helper_candle',
    { playerMaxLevel: 5, unlockedDifficulties: [...DIFFICULTY_ORDER] },
    { persist: true, storage }
  );
  assert.equal(buyCandleMaster.ok, true);
  wallet = buyCandleMaster.wallet;

  // Upgrading helper_candle on Usta must not affect Bebek's helper_candle level
  let crystals = creditCrystalsToWallet(createInitialSwampCrystalWallet(), {
    amount: 500,
    source: 'boss_victory',
    label: 'Test crystals',
    idempotencyKey: 'test_crystals_1',
  }).wallet;
  const evoMaster = upgradeCatalogHelperStage(wallet, crystals, 'helper_candle', {
    allowUnapprovedForTesting: true,
    persist: true,
    storage,
  });
  assert.equal(evoMaster.ok, true);
  wallet = evoMaster.nextGoldWallet;
  crystals = evoMaster.nextCrystalWallet;
  assert.equal(wallet.helperLevels['helper_candle'], 2);

  // Switch back to Bebek (very_easy): ALL Bebek items, Dragon Lv.3, helper_candle Lv.1, equipped & disabled state intact!
  wallet = switchGoldWalletDifficulty(wallet, 'very_easy', { persist: true, storage });
  assert.equal(wallet.abilityCharges.ability_hourglass, 5);
  assert.equal(wallet.abilityCharges.ability_magic_lantern, 4);
  assert.equal(wallet.ownedItemIds.includes('helper_candle'), true);
  assert.equal(wallet.ownedItemIds.includes(DRAGON_HELPER_ID), true);
  assert.equal(wallet.helperLevels['helper_candle'], 1);
  assert.equal(wallet.helperLevels[DRAGON_HELPER_ID], 3);
  assert.equal(wallet.equippedHelperId, 'helper_candle');
  assert.equal(wallet.helperEnabled, false);

  // Reload from storage into Usta and confirm persistence
  const reloadedMaster = loadGoldWallet(0, storage, 'master');
  assert.equal(reloadedMaster.activeDifficulty, 'master');
  assert.equal(reloadedMaster.helperLevels['helper_candle'], 2);
  assert.equal(reloadedMaster.abilityCharges.ability_hourglass, 0);
  assert.equal(reloadedMaster.ownedItemIds.includes(DRAGON_HELPER_ID), false);
});

test('Legacy flat wallet save migrates cleanly into preferredDifficulty without losing items or helpers', () => {
  const legacyRaw = {
    version: 1,
    balance: 450,
    totalEarned: 600,
    totalSpent: 150,
    ownedItemIds: ['helper_candle', PHOENIX_HELPER_ID],
    abilityCharges: {
      ability_hourglass: 4,
      ability_magic_net: 2,
      ability_magic_lantern: 1,
      ability_gold_magnet: 0,
      ability_swamp_shield: 3,
    },
    helperLevels: { helper_candle: 3, [PHOENIX_HELPER_ID]: 1 },
    equippedHelperId: 'helper_candle',
    helperEnabled: true,
    equippedAccessories: {},
    equippedEffectId: null,
    history: [],
    claimedRewardKeys: [],
    rewardedLevelStars: {},
    unlockedCatalogHelperIds: ['helper_candle', 'helper_slime'],
    dailyLogin: { lastClaimDate: null, streakDay: 0, totalClaims: 0 },
  };

  const migrated = normalizeGoldWallet(legacyRaw, 'hard');
  assert.equal(migrated.activeDifficulty, 'hard');
  assert.equal(migrated.balance, 450);
  assert.equal(migrated.abilityCharges.ability_hourglass, 4);
  assert.equal(migrated.abilityCharges.ability_magic_net, 2);
  assert.equal(migrated.helperLevels['helper_candle'], 3);
  assert.equal(migrated.ownedItemIds.includes(PHOENIX_HELPER_ID), true);

  // Other difficulties start clean
  for (const diff of DIFFICULTY_ORDER) {
    if (diff === 'hard') continue;
    const other = switchGoldWalletDifficulty(migrated, diff);
    assert.equal(other.abilityCharges.ability_hourglass, 0);
    assert.equal(other.ownedItemIds.includes('helper_candle'), false);
    assert.equal(other.ownedItemIds.includes(PHOENIX_HELPER_ID), false);
  }

  // Round-trip save & load preserves migrated data
  const storage = createMemoryStorage();
  saveGoldWallet(migrated, storage);
  const reloadedHard = loadGoldWallet(0, storage, 'hard');
  assert.equal(reloadedHard.abilityCharges.ability_hourglass, 4);
  assert.equal(reloadedHard.helperLevels['helper_candle'], 3);
});

test('Crystal helper purchase via grantPurchasedCatalogHelperToWallet stays isolated per difficulty', () => {
  let wallet = createInitialGoldWallet(0, 'normal');
  wallet = grantPurchasedCatalogHelperToWallet(wallet, 'helper_electric').wallet;
  assert.equal(wallet.ownedItemIds.includes('helper_electric'), true);

  const easyWallet = switchGoldWalletDifficulty(wallet, 'easy');
  assert.equal(easyWallet.ownedItemIds.includes('helper_electric'), false);

  const normalAgain = switchGoldWalletDifficulty(easyWallet, 'normal');
  assert.equal(normalAgain.ownedItemIds.includes('helper_electric'), true);
  assert.equal(
    creditGoldToWallet(normalAgain, {
      amount: 25,
      source: 'level_clear',
      label: 'Test',
      idempotencyKey: 'k1',
    }).wallet.ownedItemIds.includes('helper_electric'),
    true
  );
});

test('Gameplay-earned items stay strictly per difficulty while Gold-purchased items are shared across Kolay/Normal/Usta and consumed earned-first', () => {
  const storage = createMemoryStorage();
  let wallet = createInitialGoldWallet(2000, 'easy');

  // 1) Earn 2 Hourglass on Kolay (level gift / chest) -> strictly Kolay-only
  wallet = grantAbilityChargeToWallet(wallet, 'ability_hourglass', 2, {
    sourceLabel: 'Seviye 2 Hediyesi',
  }).wallet;
  assert.deepEqual(getAbilityChargeBreakdown(wallet, 'ability_hourglass'), {
    total: 2,
    difficultyEarned: 2,
    sharedPurchased: 0,
  });

  // 2) Buy 1 Hourglass via Gold in Shop (purchaseCatalogItem) + 2 Magic Net pack via Gold (purchaseAbilityPack)
  const singleBuy = purchaseCatalogItem(wallet, 'ability_hourglass', {
    storage,
    persist: true,
  });
  assert.equal(singleBuy.ok, true);
  wallet = singleBuy.wallet;

  const packBuy = purchaseAbilityPack(wallet, 'ability_magic_net', 2, 120, {
    storage,
    idempotencyKey: 'sec18_gold_pack_net',
  });
  assert.equal(packBuy.ok, true);
  wallet = packBuy.wallet;

  // On Kolay: Hourglass = 2 earned + 1 shared = 3; Magic Net = 0 earned + 2 shared = 2
  assert.deepEqual(getAbilityChargeBreakdown(wallet, 'ability_hourglass'), {
    total: 3,
    difficultyEarned: 2,
    sharedPurchased: 1,
  });
  assert.deepEqual(getAbilityChargeBreakdown(wallet, 'ability_magic_net'), {
    total: 2,
    difficultyEarned: 0,
    sharedPurchased: 2,
  });

  // 3) Switch to Normal -> Kolay's earned Hourglass is NOT available, ONLY Gold-purchased shared charges are!
  wallet = switchGoldWalletDifficulty(wallet, 'normal', { persist: true, storage });
  assert.deepEqual(getAbilityChargeBreakdown(wallet, 'ability_hourglass'), {
    total: 1,
    difficultyEarned: 0,
    sharedPurchased: 1,
  });
  assert.deepEqual(getAbilityChargeBreakdown(wallet, 'ability_magic_net'), {
    total: 2,
    difficultyEarned: 0,
    sharedPurchased: 2,
  });

  // 4) Earn 1 Magic Net on Normal -> Normal has 1 earned + 2 shared = 3
  wallet = grantAbilityChargeToWallet(wallet, 'ability_magic_net', 1, {
    sourceLabel: 'Normal Sandık',
  }).wallet;
  assert.deepEqual(getAbilityChargeBreakdown(wallet, 'ability_magic_net'), {
    total: 3,
    difficultyEarned: 1,
    sharedPurchased: 2,
  });

  // 5) Use 1 Magic Net on Normal -> consumes Normal's difficulty-earned charge FIRST, preserving 2 shared!
  const use1 = consumeAbilityCharge(wallet, 'ability_magic_net', { persist: true, storage });
  assert.equal(use1.ok, true);
  wallet = use1.wallet;
  assert.deepEqual(getAbilityChargeBreakdown(wallet, 'ability_magic_net'), {
    total: 2,
    difficultyEarned: 0,
    sharedPurchased: 2,
  });

  // 6) Use 1 more Magic Net on Normal -> now consumes 1 shared charge -> 1 shared left globally
  const use2 = consumeAbilityCharge(wallet, 'ability_magic_net', { persist: true, storage });
  assert.equal(use2.ok, true);
  wallet = use2.wallet;
  assert.deepEqual(getAbilityChargeBreakdown(wallet, 'ability_magic_net'), {
    total: 1,
    difficultyEarned: 0,
    sharedPurchased: 1,
  });

  // 7) Switch to Usta -> sees 1 shared Hourglass & 1 shared Magic Net, 0 earned
  wallet = switchGoldWalletDifficulty(wallet, 'master', { persist: true, storage });
  assert.deepEqual(getAbilityChargeBreakdown(wallet, 'ability_hourglass'), {
    total: 1,
    difficultyEarned: 0,
    sharedPurchased: 1,
  });
  assert.deepEqual(getAbilityChargeBreakdown(wallet, 'ability_magic_net'), {
    total: 1,
    difficultyEarned: 0,
    sharedPurchased: 1,
  });

  // 8) Reload from storage back into Kolay -> Kolay STILL has its 2 earned Hourglass + 1 shared = 3!
  const reloadedEasy = loadGoldWallet(0, storage, 'easy');
  assert.deepEqual(getAbilityChargeBreakdown(reloadedEasy, 'ability_hourglass'), {
    total: 3,
    difficultyEarned: 2,
    sharedPurchased: 1,
  });
  assert.deepEqual(getAbilityChargeBreakdown(reloadedEasy, 'ability_magic_net'), {
    total: 1,
    difficultyEarned: 0,
    sharedPurchased: 1,
  });
});

// ============================================================================
// 4. Dragon World Map Introduction Rules (Level 11+ & Future Maps)
// ============================================================================

test('Dragon map intro never triggers before Level 11, triggers once on Map 2 and once on each future new map, never repeats, and respects Dragon ownership per difficulty', () => {
  const storage = createMemoryStorage();
  let intro = createInitialDragonMapIntroState();

  // Blocked on Map 1 (Levels 1..10)
  assert.equal(isDragonMapIntroEligibleZone('map1_swamp', 10), false);
  assert.equal(isDragonMapIntroEligibleZone('map1_swamp', 15), false);
  assert.equal(
    shouldShowDragonMapIntro({
      state: intro,
      difficulty: 'normal',
      zoneId: 'map1_swamp',
      highestUnlockedLevel: 10,
      isDragonOwned: false,
    }),
    false
  );

  // Blocked on Map 2 if highestUnlockedLevel < 11
  assert.equal(
    shouldShowDragonMapIntro({
      state: intro,
      difficulty: 'normal',
      zoneId: 'map2_village',
      highestUnlockedLevel: 10,
      isDragonOwned: false,
    }),
    false
  );

  // Suppressed while Phoenix modal or Map 1 ceremony is open (never overlaps Phoenix!)
  assert.equal(
    shouldShowDragonMapIntro({
      state: intro,
      difficulty: 'normal',
      zoneId: 'map2_village',
      highestUnlockedLevel: 11,
      isDragonOwned: false,
      phoenixOfferOpen: true,
    }),
    false
  );
  assert.equal(
    shouldShowDragonMapIntro({
      state: intro,
      difficulty: 'normal',
      zoneId: 'map2_village',
      highestUnlockedLevel: 11,
      isDragonOwned: false,
      map1CeremonyOpen: true,
    }),
    false
  );

  // Triggers on first entry to Map 2 at Level 11+
  assert.equal(
    shouldShowDragonMapIntro({
      state: intro,
      difficulty: 'normal',
      zoneId: 'map2_village',
      highestUnlockedLevel: 11,
      isDragonOwned: false,
    }),
    true
  );

  // Mark shown for Map 2 on normal -> must NOT repeat on Map 2
  intro = markDragonMapIntroShown(intro, 'normal', 'map2_village', {
    persist: true,
    storage,
  });
  assert.equal(
    shouldShowDragonMapIntro({
      state: intro,
      difficulty: 'normal',
      zoneId: 'map2_village',
      highestUnlockedLevel: 12,
      isDragonOwned: false,
    }),
    false
  );

  // Reload from storage -> still suppressed for Map 2 on normal
  const reloadedIntro = loadDragonMapIntroState(storage);
  assert.equal(
    shouldShowDragonMapIntro({
      state: reloadedIntro,
      difficulty: 'normal',
      zoneId: 'map2_village',
      highestUnlockedLevel: 15,
      isDragonOwned: false,
    }),
    false
  );

  // Triggers ONCE again when entering a future Map 3 zone!
  assert.equal(
    shouldShowDragonMapIntro({
      state: reloadedIntro,
      difficulty: 'normal',
      zoneId: 'map3_citadel',
      highestUnlockedLevel: 21,
      isDragonOwned: false,
    }),
    true
  );

  // Still triggers on a DIFFERENT difficulty ('hard') when reaching Level 11 for the first time
  assert.equal(
    shouldShowDragonMapIntro({
      state: reloadedIntro,
      difficulty: 'hard',
      zoneId: 'map2_village',
      highestUnlockedLevel: 11,
      isDragonOwned: false,
    }),
    true
  );

  // Never triggers if player ALREADY owns Dragon on that difficulty
  assert.equal(
    shouldShowDragonMapIntro({
      state: reloadedIntro,
      difficulty: 'hard',
      zoneId: 'map2_village',
      highestUnlockedLevel: 11,
      isDragonOwned: true,
    }),
    false
  );
  assert.equal(
    shouldShowDragonMapIntro({
      state: reloadedIntro,
      difficulty: 'normal',
      zoneId: 'map3_citadel',
      highestUnlockedLevel: 21,
      isDragonOwned: true,
    }),
    false
  );
});
