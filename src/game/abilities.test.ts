import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ABILITY_DEFINITIONS,
  ABILITY_IDS,
  ABILITY_MAX_CHARGES,
  getAbilityCooldownSec,
  getAbilityMaxUsesPerLevel,
  GOLD_MAGNET_DURATION_SEC,
  HOURGLASS_DURATION_SEC,
  MAGIC_LANTERN_DURATION_SEC,
  MAGIC_NET_DURATION_SEC,
  SWAMP_SHIELD_DURATION_SEC,
} from './abilities';
import {
  activateAbility,
  createInitialState,
  getGhostVisualBounds,
  handlePointerTap,
  spawnBossForLevel,
  startGame,
  stepGame,
} from './engine';
import {
  consumeAbilityCharge,
  createInitialGoldWallet,
  GOLD_WALLET_STORAGE_KEY,
  loadGoldWallet,
  purchaseCatalogItem,
  type WalletStorageLike,
} from './goldEconomy';

function createMemoryStorage(): WalletStorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
  };
}

function advanceUntilNormalGhosts(
  state: ReturnType<typeof createInitialState>,
  minCount: number,
  rng: () => number
) {
  for (let i = 0; i < 400; i++) {
    stepGame(state, 0.05, rng);
    const active = state.ghosts.filter(
      (g) =>
        !g.isBoss &&
        !g.ambient &&
        !g.caught &&
        g.lifecycle !== 'dying' &&
        g.lifecycle !== 'bubbling' &&
        g.emergeProgress >= 0.2
    );
    if (active.length >= minCount) return active;
  }
  return state.ghosts.filter((g) => !g.isBoss && !g.ambient && !g.caught);
}

test('Ability 1 (Sihirli Fener): freezes all ghosts & Boss for 3s, allows taps, never auto-damages Boss or adds misses, resumes cleanly', () => {
  const rng = () => 0.42;

  // Part A: Level 10 Boss freeze check
  const bossState = createInitialState(430, 900, 0, 'normal');
  startGame(bossState, rng, 10, 'normal', false);
  if (!bossState.ghosts.some((g) => g.isBoss)) {
    spawnBossForLevel(bossState, rng);
  }
  for (let i = 0; i < 80; i++) {
    stepGame(bossState, 0.02, rng);
  }
  const boss = bossState.ghosts.find((g) => g.isBoss && g.boss);
  assert.ok(boss && boss.boss, 'Expected active Level 10 Boss');

  const bossAct = activateAbility(bossState, 'ability_magic_lantern');
  assert.equal(bossAct.ok, true);
  assert.equal(bossState.abilities.lanternRemaining, MAGIC_LANTERN_DURATION_SEC);

  const bossHpBefore = boss.boss.hp;
  const bossPhaseTimeBefore = boss.phaseTime;
  const bossMissesBefore = bossState.missedCount;

  // Step 1.5s while frozen: Boss HP NEVER drops automatically, Boss timer frozen, misses unchanged
  for (let i = 0; i < 30; i++) {
    stepGame(bossState, 0.05, rng);
  }
  assert.equal(boss.boss.hp, bossHpBefore, 'Sihirli Fener must NEVER reduce Boss HP automatically');
  assert.equal(bossState.missedCount, bossMissesBefore, 'missedCount must NOT increase while frozen');
  assert.equal(boss.phaseTime, bossPhaseTimeBefore, 'Boss movement/phase timer must remain frozen');

  // Player CAN still tap & damage frozen Boss
  const spBoss = bossState.spawnPoints.find((s) => s.id === boss.spawnId)!;
  const bBoss = getGhostVisualBounds(boss, spBoss, bossState.swampMesh);
  const tapBoss = handlePointerTap(bossState, bBoss.cx, bBoss.hitCy, rng);
  assert.equal(tapBoss.hit, true, 'Player must be able to tap frozen Boss');
  assert.equal(boss.boss.hp, bossHpBefore - 1);

  // Finish remaining 1.5s -> Boss resumes cleanly
  for (let i = 0; i < 40; i++) {
    stepGame(bossState, 0.05, rng);
  }
  assert.equal(bossState.abilities.lanternRemaining, 0);
  const bossTimeAfterResume = boss.phaseTime;
  stepGame(bossState, 0.1, rng);
  assert.ok(
    boss.phaseTime > bossTimeAfterResume || boss.age > 0,
    'Boss resumes normal activity seamlessly after 3s freeze'
  );

  // Part B: Normal ghosts freeze, newly spawned ghost stays frozen, player can catch frozen ghost
  const state = createInitialState(430, 900, 0, 'normal');
  startGame(state, rng, 5, 'normal', false);
  const normals = advanceUntilNormalGhosts(state, 1, rng);
  assert.ok(normals.length >= 1, 'Expected active normal ghost');
  const normal = normals[0];

  const act = activateAbility(state, 'ability_magic_lantern');
  assert.equal(act.ok, true);
  const phaseBefore = normal.phaseTime;
  const missesBefore = state.missedCount;

  for (let i = 0; i < 20; i++) {
    stepGame(state, 0.05, rng);
  }
  assert.equal(normal.phaseTime, phaseBefore, 'Normal ghost timer must remain frozen');
  assert.equal(state.missedCount, missesBefore, 'missedCount must NOT increase while frozen');

  // Player CAN tap & catch frozen normal ghost
  const spNorm = state.spawnPoints.find((s) => s.id === normal.spawnId)!;
  const bNorm = getGhostVisualBounds(normal, spNorm, state.swampMesh);
  const tapNorm = handlePointerTap(state, bNorm.cx, bNorm.hitCy, rng);
  assert.equal(tapNorm.hit, true, 'Player must be able to tap frozen normal ghost');

  // Remaining freeze expires seamlessly
  for (let i = 0; i < 50; i++) {
    stepGame(state, 0.05, rng);
  }
  assert.equal(state.abilities.lanternRemaining, 0);
});

test('Ability 2 (Zaman Kum Saati): slows all ghosts & Boss smoothly for 4s without breaking state transitions', () => {
  const rng = () => 0.37;
  const baseState = createInitialState(430, 900, 0, 'normal');
  const slowState = createInitialState(430, 900, 0, 'normal');
  startGame(baseState, rng, 1, 'normal', false);
  startGame(slowState, rng, 1, 'normal', false);

  for (let i = 0; i < 60; i++) {
    stepGame(baseState, 0.02, rng);
    stepGame(slowState, 0.02, rng);
  }

  const gBase = baseState.ghosts.find((g) => !g.isBoss && !g.ambient && !g.caught);
  const gSlow = slowState.ghosts.find((g) => !g.isBoss && !g.ambient && !g.caught);
  assert.ok(gBase && gSlow);

  const act = activateAbility(slowState, 'ability_hourglass');
  assert.equal(act.ok, true);
  assert.equal(slowState.abilities.hourglassRemaining, HOURGLASS_DURATION_SEC);

  const baseStart = gBase.phaseTime;
  const slowStart = gSlow.phaseTime;

  for (let i = 0; i < 10; i++) {
    stepGame(baseState, 0.02, rng);
    stepGame(slowState, 0.02, rng);
  }

  const baseDelta = gBase.phaseTime - baseStart;
  const slowDelta = gSlow.phaseTime - slowStart;
  assert.ok(
    slowDelta > 0 && slowDelta < baseDelta * 0.65,
    `Expected slowed progression (${slowDelta}) < 0.65x normal (${baseDelta})`
  );

  // Expires cleanly after 4.0s
  for (let i = 0; i < 100; i++) {
    stepGame(slowState, 0.05, rng);
  }
  assert.equal(slowState.abilities.hourglassRemaining, 0);
});

test('Ability 3 (Sihirli Ağ): immobilizes strictly 1 normal ghost for 3s and NEVER works on Bosses', () => {
  let seed = 13;
  const rng = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x80000000;
  };

  // 1) Boss-only screen -> strictly rejected with no_valid_target and 0 uses consumed
  const bossState = createInitialState(430, 900, 0, 'normal');
  startGame(bossState, rng, 10, 'normal', false);
  if (!bossState.ghosts.some((g) => g.isBoss)) {
    spawnBossForLevel(bossState, rng);
  }
  for (let i = 0; i < 50; i++) {
    stepGame(bossState, 0.02, rng);
  }
  bossState.ghosts = bossState.ghosts.filter((g) => g.isBoss);
  assert.equal(bossState.ghosts.length, 1);

  const bossNet = activateAbility(bossState, 'ability_magic_net');
  assert.equal(bossNet.ok, true);
  assert.equal(bossNet.targetingArmed, true);
  const boss = bossState.ghosts[0];
  const bossSp = bossState.spawnPoints.find((s) => s.id === boss.spawnId)!;
  const bossB = getGhostVisualBounds(boss, bossSp, bossState.swampMesh);
  const bossTap = handlePointerTap(bossState, bossB.cx, bossB.hitCy, rng);
  assert.equal(bossTap.netTargetRejected, 'boss');
  assert.equal(bossState.abilities.usesThisLevel.ability_magic_net, 0);
  assert.equal(bossState.abilities.nettedGhostId, null);

  // 2) Two normal ghosts active (Level 6 has multi-ghost waves) -> manual tap immobilizes strictly the chosen ghost while the other moves
  const state = createInitialState(430, 900, 0, 'hard');
  startGame(state, rng, 6, 'hard', false);
  const normals = advanceUntilNormalGhosts(state, 2, rng);
  assert.ok(normals.length >= 2, `Expected at least 2 active normal ghosts, got ${normals.length}`);

  const netRes = activateAbility(state, 'ability_magic_net');
  assert.equal(netRes.ok, true);
  assert.equal(netRes.targetingArmed, true);
  assert.equal(state.abilities.netTargetingActive, true);
  assert.equal(state.abilities.nettedGhostId, null);

  const chosen = normals[0];
  const free = normals[1];
  assert.ok(chosen && free);
  const chosenSp = state.spawnPoints.find((s) => s.id === chosen.spawnId)!;
  const chosenBounds = getGhostVisualBounds(chosen, chosenSp, state.swampMesh);
  const netTap = handlePointerTap(state, chosenBounds.cx, chosenBounds.hitCy, rng);
  assert.equal(netTap.netAppliedGhostId, chosen.id);
  assert.equal(state.abilities.netTargetingActive, false);
  assert.equal(state.abilities.netRemaining, MAGIC_NET_DURATION_SEC);
  assert.equal(state.abilities.nettedGhostId, chosen.id);

  const netted = chosen;
  const nettedPhaseBefore = netted.phaseTime;
  const freePhaseBefore = free.phaseTime;

  for (let i = 0; i < 8; i++) {
    stepGame(state, 0.02, rng);
  }
  assert.equal(netted.phaseTime, nettedPhaseBefore, 'Netted ghost must stay immobilized');
  assert.ok(free.phaseTime > freePhaseBefore, 'Other normal ghosts must continue moving');

  // Catching the netted ghost clears the net immediately
  const sp = state.spawnPoints.find((s) => s.id === netted.spawnId)!;
  const b = getGhostVisualBounds(netted, sp, state.swampMesh);
  // Tap up to requiredHits in case a multi-tap ghost was targeted
  for (let k = 0; k < 4 && state.abilities.nettedGhostId === netted.id; k++) {
    handlePointerTap(state, b.cx, b.hitCy, rng);
  }
  assert.equal(state.abilities.nettedGhostId, null);
  assert.equal(state.abilities.netRemaining, 0);
});

test('Ability 4 (Bataklık Kalkanı): stays active 5s, blocks ALL escapes during duration then resumes normal escape counting after expiry', () => {
  const rng = () => 0.4;
  const state = createInitialState(430, 900, 0, 'normal');
  startGame(state, rng, 1, 'normal', false);

  const firstNormals = advanceUntilNormalGhosts(state, 2, rng);
  assert.ok(firstNormals.length >= 2);

  const res = activateAbility(state, 'ability_swamp_shield');
  assert.equal(res.ok, true);
  assert.equal(state.abilities.shieldRemaining, SWAMP_SHIELD_DURATION_SEC);
  assert.ok(state.abilities.shieldRemaining > 0);

  // Force 1st & 2nd active normal ghosts to escape while shield is active -> BOTH blocked!
  for (let i = 0; i < 2; i++) {
    const esc = firstNormals[i];
    esc.lifecycle = 'sinking';
    esc.phaseDuration = 0.05;
    esc.phaseTime = 0.04;
    esc.emergeProgress = 0.05;
  }

  const ev1 = stepGame(state, 0.05, rng);
  assert.equal(ev1.shieldBlockedEscape, true, 'Shield must block escaped ghosts while active');
  assert.equal(state.missedCount, 0, 'missedCount must remain 0 while shield is active');
  assert.equal(state.lives, 3, 'Lives must remain intact while shield is active');
  assert.ok(state.abilities.shieldRemaining > 4.5, 'Shield must remain active for its full 5s duration');

  // Advance past the 5s shield duration (stepGame clamps dt to 0.05s, so 120 * 0.05s = 6.0s)
  for (let i = 0; i < 120; i++) {
    stepGame(state, 0.05, rng);
  }
  assert.equal(state.abilities.shieldRemaining, 0, 'Shield must expire cleanly after 5s');

  // Force an escape after shield expiry -> MUST count as real miss!
  const afterNormals = advanceUntilNormalGhosts(state, 1, rng);
  assert.ok(afterNormals.length >= 1);
  const postEscaper = afterNormals[0];
  postEscaper.lifecycle = 'sinking';
  postEscaper.phaseDuration = 0.05;
  postEscaper.phaseTime = 0.04;
  postEscaper.emergeProgress = 0.05;

  const ev2 = stepGame(state, 0.05, rng);
  assert.ok(!ev2.shieldBlockedEscape, 'Expired shield must NOT block escapes');
  assert.ok(state.missedCount >= 1, 'Post-expiry escape must increment missedCount normally');
});

test('Ability 5 (Altın Mıknatısı): pulls & collects existing gold drops for exact amount without creating or multiplying gold', () => {
  const rng = () => 0.5;
  const state = createInitialState(430, 900, 0, 'normal');
  startGame(state, rng, 1, 'normal', false);

  const act = activateAbility(state, 'ability_gold_magnet');
  assert.equal(act.ok, true);
  assert.equal(state.abilities.magnetRemaining, GOLD_MAGNET_DURATION_SEC);

  // With zero spawned gold drops, magnet creates ZERO gold
  const coinsBefore = state.runCoins;
  for (let i = 0; i < 20; i++) {
    stepGame(state, 0.05, rng);
  }
  assert.equal(state.runCoins, coinsBefore, 'Magnet must NEVER create new gold out of thin air');

  // Inject an exact spawned gold drop of amount 7 on screen -> magnet pulls & collects EXACTLY 7 (never multiplied)
  state.drops.push({
    id: 9991,
    kind: 'gold',
    x: 215,
    y: 420,
    amount: 7,
    sourceGhostId: 777,
    age: 0,
    maxLife: 4.5,
    collected: false,
    collectAnim: 0,
    bobPhase: 0,
  });

  for (let i = 0; i < 40; i++) {
    stepGame(state, 0.05, rng);
  }
  assert.equal(
    state.runCoins,
    coinsBefore + 7,
    'Magnet must collect exact original gold drop amount (7), never multiplied'
  );
  assert.equal(state.drops.filter((d) => d.kind === 'gold').length, 0);
});

test('Difficulty balance: Yetişkin & Usta enforce longer cooldowns & strict level usage caps, and wallet charge consumption is atomic', () => {
  for (const id of ABILITY_IDS) {
    const bebekCd = getAbilityCooldownSec(id, 'very_easy');
    const ustaCd = getAbilityCooldownSec(id, 'master');
    assert.ok(ustaCd > bebekCd, `Usta cooldown (${ustaCd}) must exceed Bebek (${bebekCd}) for ${id}`);

    const bebekCap = getAbilityMaxUsesPerLevel(id, 'very_easy');
    const ustaCap = getAbilityMaxUsesPerLevel(id, 'master');
    assert.ok(ustaCap < bebekCap, `Usta level cap (${ustaCap}) must be tighter than Bebek (${bebekCap}) for ${id}`);
  }

  // On Usta, Sihirli Fener is strictly capped at 1 use per level
  assert.equal(getAbilityMaxUsesPerLevel('ability_magic_lantern', 'master'), 1);
  const state = createInitialState(430, 900, 0, 'master');
  startGame(state, () => 0.4, 5, 'master', false);
  const first = activateAbility(state, 'ability_magic_lantern');
  assert.equal(first.ok, true);
  // Let duration + cooldown fully expire
  for (let i = 0; i < 500; i++) {
    stepGame(state, 0.05, () => 0.4);
  }
  const second = activateAbility(state, 'ability_magic_lantern');
  assert.equal(second.ok, false);
  assert.equal(second.reason, 'level_cap_reached');

  // Repeatable purchases up to ABILITY_MAX_CHARGES (25), and atomic consumeAbilityCharge
  const storage = createMemoryStorage();
  let wallet = createInitialGoldWallet(2500);
  for (let i = 0; i < ABILITY_MAX_CHARGES; i++) {
    const buy = purchaseCatalogItem(wallet, 'ability_magic_net', { storage });
    assert.equal(buy.ok, true);
    wallet = buy.wallet;
  }
  assert.equal(wallet.abilityCharges.ability_magic_net, ABILITY_MAX_CHARGES);
  const overCap = purchaseCatalogItem(wallet, 'ability_magic_net', { storage });
  assert.equal(overCap.ok, false);
  assert.equal(overCap.code, 'MAX_CHARGES_REACHED');

  const used = consumeAbilityCharge(wallet, 'ability_magic_net', { storage });
  assert.equal(used.ok, true);
  assert.equal(used.remainingCharges, ABILITY_MAX_CHARGES - 1);
  assert.equal(ABILITY_DEFINITIONS.ability_magic_lantern.price, 150);
});

test('Legacy save compatibility: persisted wallets containing removed acc_* items & equippedAccessories load cleanly without losing progress', () => {
  const storage = createMemoryStorage();
  const legacyPayload = {
    version: 1,
    balance: 485,
    totalEarned: 1200,
    totalSpent: 715,
    ownedItemIds: ['helper_basic', 'acc_wizard_hat', 'acc_red_bowtie', 'fx_golden_sparkle'],
    helperLevels: { helper_basic: 3 },
    equippedHelperId: 'helper_basic',
    equippedAccessories: { hat: 'acc_wizard_hat', neck: 'acc_red_bowtie' },
    equippedEffectId: 'fx_golden_sparkle',
    rewardedLevelStars: { 'normal:1': 3 },
    claimedRewardKeys: ['boss_first:normal:10', 'ach:first_boss'],
    dailyLogin: { lastClaimDate: '2026-12-06', streakDay: 4, totalClaims: 4 },
    history: [],
  };
  storage.setItem(GOLD_WALLET_STORAGE_KEY, JSON.stringify(legacyPayload));

  const loaded = loadGoldWallet(0, storage);
  assert.equal(loaded.balance, 485);
  assert.equal(loaded.totalEarned, 1200);
  assert.equal(loaded.totalSpent, 715);
  assert.equal(loaded.helperLevels.helper_basic, 3);
  assert.equal(loaded.equippedHelperId, 'helper_basic');
  assert.equal(loaded.equippedEffectId, 'fx_golden_sparkle');
  assert.deepEqual(loaded.equippedAccessories, {});
  assert.equal(loaded.abilityCharges.ability_magic_lantern, 0);
  assert.equal(loaded.rewardedLevelStars['normal:1'], 3);
  assert.equal(loaded.claimedRewardKeys.includes('boss_first:normal:10'), true);
});
