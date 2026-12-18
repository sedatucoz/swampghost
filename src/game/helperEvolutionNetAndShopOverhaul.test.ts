import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ABILITY_DEFINITIONS, ABILITY_IDS } from './abilities';
import {
  CATALOG_HELPER_DEFINITIONS,
  CATALOG_HELPER_EVOLUTION_STAGES,
  CATALOG_HELPER_IDS,
  DRAGON_HELPER_ID,
  getCatalogHelperStage,
  getProposedHelperUpgradeCost,
  HELPER_EVOLUTION_FILE_KEYS,
  HELPER_UPGRADE_PRICING_APPROVED,
  isHelperUpgradePricingApproved,
  PROPOSED_HELPER_UPGRADE_COSTS,
} from './economyConfig';
import {
  createInitialGoldWallet,
  normalizeGoldWallet,
  type GoldWalletState,
} from './goldEconomy';
import {
  createInitialSwampCrystalWallet,
  getDailyDealsSnapshot,
  getMagicItemPackOptions,
  purchaseDailyMixedDeal,
  SHOP_CHEST_OFFERS,
  upgradeCatalogHelperStage,
  type SwampCrystalWalletState,
} from './crystalAndShopSystem';
import { getHelperSpritePath } from './helperCompanion';
import {
  activateAbility,
  createInitialState,
  getGhostVisualBounds,
  handlePointerTap,
  isGhostTappable,
  setActiveHelperCompanion,
  spawnBossForLevel,
  startGame,
  stepGame,
} from './engine';
import { MAGIC_NET_DURATION_SEC } from './abilities';

function makeDeterministicRng(seedInit = 42): () => number {
  let seed = seedInit;
  return () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x80000000;
  };
}

function advanceUntilNormalGhosts(
  state: ReturnType<typeof createInitialState>,
  minCount: number,
  rng: () => number
) {
  for (let i = 0; i < 600; i++) {
    stepGame(state, 0.05, rng);
    const active = state.ghosts.filter(
      (g) => !g.isBoss && !g.caught && g.lifecycle !== 'dying' && isGhostTappable(g)
    );
    if (active.length >= minCount) return active;
  }
  return state.ghosts.filter((g) => !g.isBoss && !g.caught && g.lifecycle !== 'dying');
}

test('All 60 helper stage PNG files (12 helpers x 5 levels) exist on disk with valid PNG headers', () => {
  assert.equal(CATALOG_HELPER_IDS.length, 12);
  let checkedCount = 0;

  for (const helperId of CATALOG_HELPER_IDS) {
    const fileKey = HELPER_EVOLUTION_FILE_KEYS[helperId];
    assert.ok(fileKey, `Missing fileKey for ${helperId}`);

    const seenPaths = new Set<string>();
    for (const level of [1, 2, 3, 4, 5] as const) {
      const spritePath = getHelperSpritePath(helperId, level);
      assert.equal(spritePath, `/assets/helpers/${fileKey}_level_${level}.png`);
      assert.equal(seenPaths.has(spritePath), false, `Duplicate sprite path for ${helperId} Lv.${level}`);
      seenPaths.add(spritePath);

      const stage = getCatalogHelperStage(helperId, level);
      assert.equal(stage.spritePath, spritePath);
      assert.equal(stage.level, level);

      const diskPath = path.resolve(process.cwd(), 'public', spritePath.replace(/^\//, ''));
      assert.equal(fs.existsSync(diskPath), true, `Missing sprite file on disk: ${diskPath}`);
      const buf = fs.readFileSync(diskPath);
      assert.ok(buf.length > 3000, `Sprite file unexpectedly small (${buf.length}B): ${diskPath}`);
      // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
      assert.deepEqual(
        Array.from(buf.subarray(0, 8)),
        [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
        `Invalid PNG header: ${diskPath}`
      );
      checkedCount += 1;
    }
  }

  assert.equal(checkedCount, 60);
});

test('Helper evolution pricing is gated (unapproved by default) and dual-currency engine follows 1->2 Gold, 2->3 Gold, 3->4 Gold+Crystal, 4->5 Gold+Crystal', () => {
  assert.equal(HELPER_UPGRADE_PRICING_APPROVED, false);
  for (const id of CATALOG_HELPER_IDS) {
    if (id === DRAGON_HELPER_ID) {
      assert.equal(isHelperUpgradePricingApproved(id), true);
    } else {
      assert.equal(isHelperUpgradePricingApproved(id), false);
    }
  }

  const baseGold: GoldWalletState = {
    ...createInitialGoldWallet(),
    balance: 100_000,
    ownedItemIds: ['helper_mushroom', 'helper_electric', DRAGON_HELPER_ID],
    helperLevels: {
      helper_mushroom: 1,
      helper_electric: 1,
      [DRAGON_HELPER_ID]: 1,
    },
  };
  const baseCrystal: SwampCrystalWalletState = {
    ...createInitialSwampCrystalWallet(),
    balance: 500,
  };

  // Default call MUST be blocked by unapproved pricing gate with zero balance deduction
  const blocked = upgradeCatalogHelperStage(baseGold, baseCrystal, 'helper_mushroom');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, 'PRICING_PENDING_APPROVAL');
  assert.equal(blocked.nextGoldWallet.balance, baseGold.balance);
  assert.equal(blocked.nextCrystalWallet.balance, baseCrystal.balance);
  assert.equal(blocked.nextGoldWallet.helperLevels.helper_mushroom, 1);

  // Dragon MUST stay real-money only even when testing gate is bypassed
  const dragonBlocked = upgradeCatalogHelperStage(baseGold, baseCrystal, DRAGON_HELPER_ID, {
    allowUnapprovedForTesting: true,
  });
  assert.equal(dragonBlocked.ok, false);
  assert.equal(dragonBlocked.code, 'DRAGON_REAL_MONEY_ONLY');

  // Verify full 1->2->3->4->5 progression with strict currency rules & independence
  let gw = baseGold;
  let cw = baseCrystal;

  for (const targetLevel of [2, 3, 4, 5] as const) {
    const prevLevel = (targetLevel - 1) as 1 | 2 | 3 | 4;
    const expectedCost = getProposedHelperUpgradeCost('helper_electric', prevLevel)!;
    assert.ok(expectedCost);
    if (targetLevel <= 3) {
      assert.ok(expectedCost.gold > 0);
      assert.equal(expectedCost.crystal, 0, `Stage ${prevLevel}->${targetLevel} must be Gold only`);
    } else {
      assert.ok(expectedCost.gold > 0);
      assert.ok(expectedCost.crystal > 0, `Stage ${prevLevel}->${targetLevel} must require Gold + Crystal`);
    }

    const beforeGold = gw.balance;
    const beforeCrystal = cw.balance;
    const res = upgradeCatalogHelperStage(gw, cw, 'helper_electric', {
      allowUnapprovedForTesting: true,
      timestampMs: 1_700_000_000_000 + targetLevel * 1000,
    });
    assert.equal(res.ok, true, res.error);
    assert.equal(res.newLevel, targetLevel);
    assert.equal(res.nextGoldWallet.balance, beforeGold - expectedCost.gold);
    assert.equal(res.nextCrystalWallet.balance, beforeCrystal - expectedCost.crystal);
    assert.equal(res.nextGoldWallet.helperLevels.helper_electric, targetLevel);
    // Independent check: mushroom MUST remain untouched at Level 1!
    assert.equal(res.nextGoldWallet.helperLevels.helper_mushroom, 1);
    gw = res.nextGoldWallet;
    cw = res.nextCrystalWallet;
  }

  // Max level check
  const overMax = upgradeCatalogHelperStage(gw, cw, 'helper_electric', {
    allowUnapprovedForTesting: true,
  });
  assert.equal(overMax.ok, false);
  assert.equal(overMax.code, 'MAX_LEVEL_REACHED');

  // Atomic rollback check when Gold is enough for 3->4 but Crystal is NOT enough
  const level3Gold: GoldWalletState = {
    ...createInitialGoldWallet(),
    balance: 10_000,
    ownedItemIds: ['helper_mushroom'],
    helperLevels: { helper_mushroom: 3 },
  };
  const lowCrystal: SwampCrystalWalletState = {
    ...createInitialSwampCrystalWallet(),
    balance: 1,
  };
  const atomicFail = upgradeCatalogHelperStage(level3Gold, lowCrystal, 'helper_mushroom', {
    allowUnapprovedForTesting: true,
  });
  assert.equal(atomicFail.ok, false);
  assert.equal(atomicFail.code, 'INSUFFICIENT_CRYSTAL');
  assert.equal(atomicFail.nextGoldWallet.balance, 10_000);
  assert.equal(atomicFail.nextCrystalWallet.balance, 1);
  assert.equal(atomicFail.nextGoldWallet.helperLevels.helper_mushroom, 3);
});

test('normalizeGoldWallet preserves independent 1..5 catalog helper levels and defaults legacy saves to 1', () => {
  const normalized = normalizeGoldWallet({
    version: 1,
    balance: 500,
    ownedItemIds: ['helper_mushroom', 'helper_frost', 'helper_dragon', 'helper_pumpkin'],
    helperLevels: {
      helper_mushroom: 4,
      helper_frost: 2,
      helper_dragon: 5,
      helper_pumpkin: 99, // clamped to 5
    },
  });
  assert.equal(normalized.helperLevels.helper_mushroom, 4);
  assert.equal(normalized.helperLevels.helper_frost, 2);
  assert.equal(normalized.helperLevels.helper_dragon, 5);
  assert.equal(normalized.helperLevels.helper_pumpkin, 5);
  assert.equal(normalized.helperLevels.helper_candle, undefined);
});

test('Gameplay helper scaling: Stage 5 basic & advanced helpers have faster cadence / stronger strikes than Stage 1', () => {
  for (const id of CATALOG_HELPER_IDS) {
    const s1 = CATALOG_HELPER_EVOLUTION_STAGES[id][1];
    const s5 = CATALOG_HELPER_EVOLUTION_STAGES[id][5];
    assert.ok(
      s5.attackIntervalSec < s1.attackIntervalSec,
      `${id} Lv.5 attackIntervalSec (${s5.attackIntervalSec}) should be faster than Lv.1 (${s1.attackIntervalSec})`
    );
  }

  // Verify live engine executes higher-stage multi-target strike for helper_electric Lv.5
  const rng = makeDeterministicRng(77);
  const state = createInitialState(430, 900, 0, 'hard');
  startGame(state, rng, 6, 'hard', false);
  setActiveHelperCompanion(state, 'helper_electric', 5, true);
  const normals = advanceUntilNormalGhosts(state, 3, rng);
  assert.ok(normals.length >= 2);
  for (const g of normals) {
    g.maxHp = 1;
    g.hp = 1;
  }

  const caughtBefore = state.caughtCount;
  state.helperCompanion.autoAttackTimerSec = state.helperCompanion.autoAttackIntervalSec - 0.02;
  stepGame(state, 0.05, rng);

  assert.ok(
    state.caughtCount > caughtBefore,
    'Stage 5 Electric helper should catch active ghosts in real gameplay'
  );
  assert.equal(state.scoredGhostIds.size, state.caughtCount, 'Zero double-reward invariant');

  // Switching active helper immediately stops previous timer
  setActiveHelperCompanion(state, 'helper_mushroom', 3, true);
  assert.equal(state.helperCompanion.helperId, 'helper_mushroom');
  assert.equal(state.helperCompanion.level, 3);
  assert.equal(state.helperCompanion.autoAttackTimerSec, 0);
});

test('Sihirli Ağ manual targeting: arms without auto-selecting or consuming uses, ignores empty/Boss taps, traps ONLY tapped ghost, and toggles off cleanly', () => {
  const rng = makeDeterministicRng(13);

  // 1) Boss-only screen: arming works or rejects cleanly, tapping Boss NEVER traps Boss or consumes a use
  const bossState = createInitialState(430, 900, 0, 'normal');
  startGame(bossState, rng, 10, 'normal', false);
  if (!bossState.ghosts.some((g) => g.isBoss)) {
    spawnBossForLevel(bossState, rng);
  }
  for (let i = 0; i < 50; i++) {
    stepGame(bossState, 0.02, rng);
  }
  bossState.ghosts = bossState.ghosts.filter((g) => g.isBoss);
  const boss = bossState.ghosts[0];
  assert.ok(boss && boss.isBoss);
  const bossSp = bossState.spawnPoints.find((s) => s.id === boss.spawnId)!;
  const bossBounds = getGhostVisualBounds(boss, bossSp, bossState.swampMesh);

  const armBoss = activateAbility(bossState, 'ability_magic_net');
  assert.equal(armBoss.ok, true);
  assert.equal(armBoss.targetingArmed, true);
  assert.equal(bossState.abilities.netTargetingActive, true);
  assert.equal(bossState.abilities.usesThisLevel.ability_magic_net, 0);

  const bossTap = handlePointerTap(bossState, bossBounds.cx, bossBounds.hitCy, rng);
  assert.equal(bossTap.netTargetRejected, 'boss');
  assert.equal(bossState.abilities.netTargetingActive, true);
  assert.equal(bossState.abilities.usesThisLevel.ability_magic_net, 0);
  assert.equal(bossState.abilities.nettedGhostId, null);

  // 2) Two normal ghosts active: arming selects NOTHING, tapping empty consumes 0, tapping Ghost B nets ONLY Ghost B
  const state = createInitialState(430, 900, 0, 'hard');
  startGame(state, rng, 6, 'hard', false);
  const normals = advanceUntilNormalGhosts(state, 2, rng);
  assert.ok(normals.length >= 2);
  const ghostA = normals[0];
  const ghostB = normals[1];

  const armRes = activateAbility(state, 'ability_magic_net');
  assert.equal(armRes.ok, true);
  assert.equal(armRes.targetingArmed, true);
  assert.equal(state.abilities.netTargetingActive, true);
  assert.equal(state.abilities.usesThisLevel.ability_magic_net, 0);
  assert.equal(state.abilities.nettedGhostId, null);

  // Tap empty top corner -> rejected cleanly, targeting stays armed, 0 uses consumed
  const emptyTap = handlePointerTap(state, 8, 8, rng);
  assert.equal(emptyTap.netTargetRejected, 'empty');
  assert.equal(state.abilities.netTargetingActive, true);
  assert.equal(state.abilities.usesThisLevel.ability_magic_net, 0);

  // Tap Ghost B -> traps ONLY Ghost B (not Ghost A), consumes strictly 1 use
  const spB = state.spawnPoints.find((s) => s.id === ghostB.spawnId)!;
  const boundsB = getGhostVisualBounds(ghostB, spB, state.swampMesh);
  const tapB = handlePointerTap(state, boundsB.cx, boundsB.hitCy, rng);
  assert.equal(tapB.netAppliedGhostId, ghostB.id);
  assert.equal(state.abilities.netTargetingActive, false);
  assert.equal(state.abilities.usesThisLevel.ability_magic_net, 1);
  assert.equal(state.abilities.nettedGhostId, ghostB.id);
  assert.equal(state.abilities.netRemaining, MAGIC_NET_DURATION_SEC);

  const phaseABefore = ghostA.phaseTime;
  const phaseBBefore = ghostB.phaseTime;
  for (let i = 0; i < 6; i++) {
    stepGame(state, 0.02, rng);
  }
  assert.equal(ghostB.phaseTime, phaseBBefore, 'Targeted Ghost B must stay immobilized');
  assert.ok(ghostA.phaseTime > phaseABefore, 'Non-targeted Ghost A must keep moving');

  // Re-arming and re-clicking cancels cleanly with 0 uses consumed
  state.abilities.cooldowns.ability_magic_net = 0;
  state.abilities.netRemaining = 0;
  state.abilities.nettedGhostId = null;
  const reArm = activateAbility(state, 'ability_magic_net');
  assert.equal(reArm.ok, true);
  assert.equal(reArm.targetingArmed, true);
  const cancelRes = activateAbility(state, 'ability_magic_net');
  assert.equal(cancelRes.ok, false);
  assert.equal(cancelRes.reason, 'targeting_cancelled');
  assert.equal(state.abilities.netTargetingActive, false);
  assert.equal(state.abilities.usesThisLevel.ability_magic_net, 1);
});

test('Shop overhaul: 4 merged tabs, single-unit-only Magic Items & Daily Deals, increased Gold prices, untouched Helper & Crystal prices', () => {
  // 1. Verify exact 4 shop tabs in GhostShopModal.tsx
  const shopModalSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/GhostShopModal.tsx'),
    'utf8'
  );
  const tabsMatch = shopModalSource.match(
    /export const PREMIUM_SHOP_TABS:[\s\S]*?=\s*\[([\s\S]*?)\];/
  );
  assert.ok(tabsMatch);
  const labels = Array.from(tabsMatch[1].matchAll(/label:\s*'([^']+)'/g)).map((m) => m[1]);
  assert.deepEqual(labels, [
    'Altın ve Kristal',
    'Özel Hayaletler',
    'Eşyalar ve Sandıklar',
    'Fırsatlar',
  ]);

  // 2. Verify updated Gold prices for non-ghost items ONLY
  assert.equal(ABILITY_DEFINITIONS.ability_magic_net.price, 75);
  assert.equal(ABILITY_DEFINITIONS.ability_swamp_shield.price, 95);
  assert.equal(ABILITY_DEFINITIONS.ability_gold_magnet.price, 115);
  assert.equal(ABILITY_DEFINITIONS.ability_hourglass.price, 125);
  assert.equal(ABILITY_DEFINITIONS.ability_magic_lantern.price, 150);

  const goldChest = SHOP_CHEST_OFFERS.find((o) => o.id === 'shop_chest_gold')!;
  const specialChest = SHOP_CHEST_OFFERS.find((o) => o.id === 'shop_chest_special')!;
  const rareChest = SHOP_CHEST_OFFERS.find((o) => o.id === 'shop_chest_rare_item')!;
  const weeklyChest = SHOP_CHEST_OFFERS.find((o) => o.id === 'shop_chest_weekly_special')!;
  assert.equal(goldChest.price, 90);
  // Crystal chest prices MUST be untouched
  assert.equal(specialChest.price, 18);
  assert.equal(rareChest.price, 25);
  assert.equal(weeklyChest.price, 40);

  // Helper purchase prices MUST be untouched
  assert.equal(CATALOG_HELPER_DEFINITIONS.helper_mushroom.price, 4000);
  assert.equal(CATALOG_HELPER_DEFINITIONS.helper_candle.price, 4000);
  assert.equal(CATALOG_HELPER_DEFINITIONS.helper_pirate.price, 4500);
  assert.equal(CATALOG_HELPER_DEFINITIONS.helper_slime.price, 4500);
  assert.equal(CATALOG_HELPER_DEFINITIONS.helper_detective.price, 5000);
  assert.equal(CATALOG_HELPER_DEFINITIONS.helper_pumpkin.price, 5000);
  assert.equal(CATALOG_HELPER_DEFINITIONS.helper_spark.price, 100);
  assert.equal(CATALOG_HELPER_DEFINITIONS.helper_machinist.price, 100);
  assert.equal(CATALOG_HELPER_DEFINITIONS.helper_frost.price, 150);
  assert.equal(CATALOG_HELPER_DEFINITIONS.helper_shadow.price, 150);
  assert.equal(CATALOG_HELPER_DEFINITIONS.helper_electric.price, 200);

  // 3. Single-unit ONLY for Magic Items (zero 2x/3x packs or quantity discounts)
  for (const id of ABILITY_IDS) {
    const opts = getMagicItemPackOptions(id);
    assert.equal(opts.length, 1);
    assert.equal(opts[0].packSize, 1);
    assert.equal(opts[0].goldPrice, ABILITY_DEFINITIONS[id].price);
    assert.equal(opts[0].savingsPercent, 0);
  }

  // 4. Single-unit ONLY for Daily Deals (discount, crystalDeal, mixedOffers)
  const cw: SwampCrystalWalletState = { ...createInitialSwampCrystalWallet(), balance: 100 };
  const gw: GoldWalletState = { ...createInitialGoldWallet(), balance: 1000 };
  const snap = getDailyDealsSnapshot(cw, Date.UTC(2026, 6, 15, 12, 0, 0));
  assert.equal(snap.discount.packSize, 1);
  if (snap.crystalDeal.rewardKind === 'ability_bundle') {
    assert.equal(snap.crystalDeal.abilityCount, 1);
  }
  for (const offer of snap.mixedOffers) {
    assert.equal(offer.maxQuantity, 1);
    assert.equal(offer.pricingByQty[1].multiBuyBonusPercent, 0);
  }

  // Attempting to buy qty=2 or qty=3 in mixed daily deals MUST fail
  const reject2 = purchaseDailyMixedDeal(cw, gw, snap.mixedOffers[0].id, 2, {
    trustedNowMs: Date.UTC(2026, 6, 15, 12, 0, 0),
  });
  assert.equal(reject2.ok, false);

  // Buying qty=1 succeeds once, then second purchase same day is blocked
  const buy1 = purchaseDailyMixedDeal(cw, gw, snap.mixedOffers[0].id, 1, {
    trustedNowMs: Date.UTC(2026, 6, 15, 12, 0, 0),
  });
  assert.equal(buy1.ok, true, buy1.error);
  assert.equal(buy1.purchasedQty, 1);
  const buyAgain = purchaseDailyMixedDeal(
    buy1.nextCrystalWallet,
    buy1.nextGoldWallet,
    snap.mixedOffers[0].id,
    1,
    { trustedNowMs: Date.UTC(2026, 6, 15, 12, 1, 0) }
  );
  assert.equal(buyAgain.ok, false);
});

test('Proposed upgrade cost table covers all 11 non-Dragon catalog helpers across stages 1->2, 2->3, 3->4, 4->5', () => {
  type ProposedKey = keyof typeof PROPOSED_HELPER_UPGRADE_COSTS;
  const nonDragonIds = CATALOG_HELPER_IDS.filter(
    (id): id is ProposedKey => id !== DRAGON_HELPER_ID
  );
  assert.equal(nonDragonIds.length, 11);
  for (const id of nonDragonIds) {
    const proposals = PROPOSED_HELPER_UPGRADE_COSTS[id];
    assert.ok(proposals, `Missing proposed upgrade costs for ${id}`);
    assert.equal(proposals[1].fromLevel, 1);
    assert.equal(proposals[1].toLevel, 2);
    assert.equal(proposals[1].crystal, 0);
    assert.equal(proposals[2].fromLevel, 2);
    assert.equal(proposals[2].toLevel, 3);
    assert.equal(proposals[2].crystal, 0);
    assert.equal(proposals[3].fromLevel, 3);
    assert.equal(proposals[3].toLevel, 4);
    assert.ok(proposals[3].crystal > 0);
    assert.equal(proposals[4].fromLevel, 4);
    assert.equal(proposals[4].toLevel, 5);
    assert.ok(proposals[4].crystal > proposals[3].crystal);
  }
});
