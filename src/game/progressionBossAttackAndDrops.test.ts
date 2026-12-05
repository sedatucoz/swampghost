import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOSS_ENGAGE_PROGRESS,
  getBossConfig,
} from './boss';
import {
  createDefaultDefeatedBossState,
  defaultCharacterManager,
  getCharacterDefinition,
  REGULAR_DEFEATED_BOSS_CONFIGS,
} from './characters';
import {
  DIFFICULTY_ORDER,
  DIFFICULTY_PROFILES,
  getBossAttackProfile,
  getMaxEscapedGhosts,
} from './difficulty';
import {
  advanceAdminBossToLowerBoundary,
  createInitialState,
  getHudSnapshot,
  setDefeatedBosses,
  setSeenGhostIntros,
  spawnAdminRegularGhost,
  handlePointerTap,
  startGame,
  stepGame,
} from './engine';
import { getLevelConfig, pickGhostKindForLevel } from './levels';
import {
  DEFEATED_BOSS_REGULAR_DROP_RATES,
  getEffectiveGoldDropRate,
  getGoldDropAmount,
  getLifeDropRate,
  GOLD_DROP_MAX_CAP,
  rollCaptureDrops,
  SPECIAL_RARE_BASE_POINTS,
  SPECIAL_RARE_BASE_XP,
  SPECIAL_RARE_DROP_RATES,
  SPECIAL_RARE_REQUIRED_HITS,
  SPECIAL_RARE_SPAWN_CHANCE,
  SPECIAL_RARE_UNLOCK_LEVEL,
} from './rewards';
import type { DefeatedBossState, GhostKind } from './types';

function makeDeterministicRng(seed = 123456): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function makeAllDefeatedBosses(): DefeatedBossState {
  return {
    rare: true,
    giant: true,
    angry_boss: true,
    poison_balloon: true,
    swamp_monster: true,
  };
}

test('1. Level 1-9 exact ghost unlock order & Long (2) / Fat (3) durability verification', () => {
  assert.equal(getCharacterDefinition('normal').unlockLevel, 1);
  assert.equal(getCharacterDefinition('normal').requiredHits, 1);

  assert.equal(getCharacterDefinition('small').unlockLevel, 2);
  assert.equal(getCharacterDefinition('small').requiredHits, 1);

  assert.equal(getCharacterDefinition('approacher').unlockLevel, 3);
  assert.equal(getCharacterDefinition('approacher').requiredHits, 1);

  assert.equal(getCharacterDefinition('tall').unlockLevel, 4);
  assert.equal(getCharacterDefinition('tall').requiredHits, 2);

  assert.equal(getCharacterDefinition('fat').unlockLevel, 5);
  assert.equal(getCharacterDefinition('fat').requiredHits, 3);

  const noDefeated = createDefaultDefeatedBossState();
  const expectedPools: Record<number, GhostKind[]> = {
    1: ['normal'],
    2: ['normal', 'small'],
    3: ['normal', 'small', 'approacher'],
    4: ['normal', 'small', 'approacher', 'tall'],
    5: ['normal', 'small', 'approacher', 'tall', 'fat'],
    6: ['normal', 'small', 'approacher', 'tall', 'fat'],
    9: ['normal', 'small', 'approacher', 'tall', 'fat'],
  };

  for (const [lvlStr, expected] of Object.entries(expectedPools)) {
    const lvl = Number(lvlStr);
    const eligible = defaultCharacterManager
      .getUnlockedCharacters(lvl, { defeatedBosses: noDefeated })
      .map((c) => c.kind)
      .sort();
    assert.deepEqual(eligible, [...expected].sort(), `Level ${lvl} pool mismatch`);
  }
});

test('2. Level 11-19 gradual second-group unlock order, first group preserved, Dev Ghost never spawns in L11-19', () => {
  assert.equal(getCharacterDefinition('scholar').unlockLevel, 11);
  assert.equal(getCharacterDefinition('scary').unlockLevel, 12);
  assert.equal(getCharacterDefinition('scary').requiredHits, 2);
  assert.equal(getCharacterDefinition('fiery').unlockLevel, 13);
  assert.equal(getCharacterDefinition('prankster').unlockLevel, 14);
  assert.equal(getCharacterDefinition('wealthy').unlockLevel, 15);

  const noDefeated = createDefaultDefeatedBossState();
  const firstFive: GhostKind[] = ['normal', 'small', 'approacher', 'tall', 'fat'];

  const expectedByLevel: Record<number, GhostKind[]> = {
    11: [...firstFive, 'scholar'],
    12: [...firstFive, 'scholar', 'scary'],
    13: [...firstFive, 'scholar', 'scary', 'fiery'],
    14: [...firstFive, 'scholar', 'scary', 'fiery', 'prankster'],
    15: [...firstFive, 'scholar', 'scary', 'fiery', 'prankster', 'wealthy'],
    16: [...firstFive, 'scholar', 'scary', 'fiery', 'prankster', 'wealthy'],
    19: [...firstFive, 'scholar', 'scary', 'fiery', 'prankster', 'wealthy'],
  };

  for (const [lvlStr, expected] of Object.entries(expectedByLevel)) {
    const lvl = Number(lvlStr);
    const eligible = defaultCharacterManager
      .getUnlockedCharacters(lvl, { defeatedBosses: noDefeated })
      .map((c) => c.kind)
      .sort();
    assert.deepEqual(eligible, [...expected].sort(), `Level ${lvl} eligible pool mismatch`);
    assert.ok(!eligible.includes('giant'), `Dev Ghost must never appear in Level ${lvl}`);

    // Sample 250 picks to verify actual weighted selection matches pool strictly
    const rng = makeDeterministicRng(900 + lvl);
    const seen = new Set<GhostKind>();
    const cfg = getLevelConfig(lvl, 'normal', defaultCharacterManager, {
      defeatedBosses: noDefeated,
    });
    for (let i = 0; i < 250; i++) {
      const picked = pickGhostKindForLevel(cfg, rng, defaultCharacterManager, undefined, {
        defeatedBosses: noDefeated,
      });
      assert.ok(expected.includes(picked), `Unexpected ghost ${picked} picked at Level ${lvl}`);
      seen.add(picked);
    }
    for (const kind of expected) {
      assert.ok(seen.has(kind), `Expected ${kind} to actually spawn in Level ${lvl} pool`);
    }
  }

  // Even if all Bosses were defeated in a prior run, Dev Ghost MUST NOT spawn in L11-19 (unlocks L25+)
  const allDefeated = makeAllDefeatedBosses();
  for (let lvl = 11; lvl <= 19; lvl++) {
    const eligible = defaultCharacterManager
      .getUnlockedCharacters(lvl, { defeatedBosses: allDefeated })
      .map((c) => c.kind);
    assert.ok(!eligible.includes('giant'), `Dev Ghost must stay locked before Level 25 (checked Lv.${lvl})`);
  }
});

test('3. Level 1-20 per-level notifications & non-repeating one-time unlock intros', () => {
  const state = createInitialState(1200, 800, 0, 'normal');
  const rng = makeDeterministicRng(42);

  // L1-5 individual unlock intros on first entry
  const earlyExpected: Array<[number, GhostKind, number]> = [
    [1, 'normal', 1],
    [2, 'small', 1],
    [3, 'approacher', 1],
    [4, 'tall', 2],
    [5, 'fat', 3],
  ];
  for (const [lvl, kind, hits] of earlyExpected) {
    startGame(state, rng, lvl, 'normal', false);
    assert.equal(state.levelIntroInfo?.variant, 'ghost_unlock', `Level ${lvl} should show ghost_unlock`);
    assert.equal(state.levelIntroInfo?.ghostKind, kind);
    assert.equal(state.levelIntroInfo?.requiredHits, hits);
  }

  // Starting a fresh run at Level 4 still shows its exact ghost_unlock intro (never blocked by prior run)
  startGame(state, rng, 4, 'normal', false);
  assert.equal(state.levelIntroInfo?.variant, 'ghost_unlock');
  assert.equal(state.levelIntroInfo?.noticeKey, 'level-4-long');

  // L6 shows one-time "Seviye 6 – Tüm Hayaletler" group_unlock, then L7-9 stay silent (no notifications)
  startGame(state, rng, 6, 'normal', false);
  assert.equal(state.levelIntroInfo?.variant, 'group_unlock', 'Level 6 should show All Ghosts intro');
  assert.equal(state.levelIntroInfo?.title, 'Seviye 6 – Tüm Hayaletler');
  assert.equal(state.levelIntroInfo?.level, 6);

  for (let lvl = 7; lvl <= 9; lvl++) {
    startGame(state, rng, lvl, 'normal', false);
    assert.equal(state.levelIntroInfo, null, `Level ${lvl} must stay silent with zero notifications`);
  }

  // L10 Boss Intro (50 HP)
  startGame(state, rng, 10, 'normal', false);
  assert.equal(state.levelIntroInfo?.variant, 'boss_intro');
  assert.equal(state.levelIntroInfo?.bossHp, 50);

  // L11-15 individual gradual unlocks (NOT all-at-once group_unlock!)
  const secondExpected: Array<[number, GhostKind, number]> = [
    [11, 'scholar', 1],
    [12, 'scary', 2],
    [13, 'fiery', 1],
    [14, 'prankster', 1],
    [15, 'wealthy', 1],
  ];
  for (const [lvl, kind, hits] of secondExpected) {
    startGame(state, rng, lvl, 'normal', false);
    assert.equal(
      state.levelIntroInfo?.variant,
      'ghost_unlock',
      `Level ${lvl} should show individual ghost_unlock`
    );
    assert.equal(state.levelIntroInfo?.ghostKind, kind);
    assert.equal(state.levelIntroInfo?.requiredHits, hits);
  }

  // Re-entering Level 11 after seeing scholar intro falls back to level_start
  startGame(state, rng, 11, 'normal', false);
  assert.equal(state.levelIntroInfo?.variant, 'level_start');

  // L16-19 level_start notices, with L19 Boss warning
  for (let lvl = 16; lvl <= 19; lvl++) {
    startGame(state, rng, lvl, 'normal', false);
    assert.equal(state.levelIntroInfo?.variant, 'level_start', `Level ${lvl} should show level_start`);
  }
  assert.ok(
    state.levelIntroInfo?.message.includes('Seviye 20') &&
      state.levelIntroInfo?.message.includes('Boss'),
    'Level 19 notice should warn of upcoming Level 20 Boss'
  );

  // L20 Boss Intro (100 HP)
  startGame(state, rng, 20, 'normal', false);
  assert.equal(state.levelIntroInfo?.variant, 'boss_intro');
  assert.equal(state.levelIntroInfo?.bossHp, 100);
});

test('4. Foreground Boss Attack System: Boss stays in foreground, attacks repeatedly, 1 attack = +1 missedCount, resets combo, 0 EXP, preserves HP', () => {
  for (const bossLevel of [10, 20, 30, 40, 50] as const) {
    const state = createInitialState(1200, 800, 0, 'normal');
    const rng = makeDeterministicRng(1000 + bossLevel);
    startGame(state, rng, bossLevel, 'normal', true);
    state.streak = 8;
    const initialXp = state.runXp;
    const expectedHp = getBossConfig(bossLevel).maxHp;

    // Step until Boss approaches foreground & completes 2 distinct attacks
    let attackEvents = 0;
    let maxApproachSeen = 0;
    let leftForegroundAfterEngage = false;
    let engaged = false;
    const phasesSeen = new Set<string>();

    for (let step = 0; step < 900 && attackEvents < 2; step++) {
      const ev = stepGame(state, 1 / 30, rng);
      const bossGhost = state.ghosts.find((g) => g.isBoss && g.boss);
      assert.ok(bossGhost && bossGhost.boss, `Boss must remain present on Level ${bossLevel}`);
      phasesSeen.add(bossGhost.boss.attackPhase);
      if (bossGhost.boss.approachProgress > maxApproachSeen) {
        maxApproachSeen = bossGhost.boss.approachProgress;
      }
      if (bossGhost.boss.attackPhase !== 'approach') {
        engaged = true;
      }
      if (engaged && bossGhost.boss.approachProgress < BOSS_ENGAGE_PROGRESS - 0.05) {
        leftForegroundAfterEngage = true;
      }
      assert.equal(
        bossGhost.boss.reemergeDelay,
        0,
        `Boss must never disappear/re-emerge on Level ${bossLevel}`
      );
      if (ev.bossAttacked) {
        attackEvents += 1;
      }
    }

    assert.equal(attackEvents, 2, `Boss on Level ${bossLevel} should perform 2 foreground attacks`);
    assert.equal(leftForegroundAfterEngage, false, `Boss on Level ${bossLevel} must remain in foreground`);
    assert.equal(state.missedCount, 2, `2 Boss attacks must increment missedCount by exactly 2`);
    assert.equal(state.streak, 0, `Boss attack must reset combo streak`);
    assert.equal(state.runXp, initialXp, `Boss attack must award 0 EXP`);

    const bossGhost = state.ghosts.find((g) => g.isBoss && g.boss)!;
    assert.equal(bossGhost.boss!.hp, expectedHp, `Boss attack must not damage Boss HP`);
    assert.equal(bossGhost.boss!.attackCount, 2);
    assert.ok(phasesSeen.has('windup') && phasesSeen.has('strike') && phasesSeen.has('recover'));
  }
});

test('5. Boss Attack Tempo scales strictly by difficulty and triggers Game Over when all 3 lives depleted', () => {
  // Verify Bebek (slowest) -> Çocuk -> Ergen -> Yetişkin -> Usta (fastest)
  const cooldowns = DIFFICULTY_ORDER.map((d) => getBossAttackProfile(d).cooldownSec);
  const windups = DIFFICULTY_ORDER.map((d) => getBossAttackProfile(d).windupSec);
  for (let i = 1; i < cooldowns.length; i++) {
    assert.ok(
      cooldowns[i] < cooldowns[i - 1],
      `Boss cooldown must decrease as difficulty rises (${DIFFICULTY_ORDER[i - 1]} -> ${DIFFICULTY_ORDER[i]})`
    );
    assert.ok(
      windups[i] < windups[i - 1],
      `Boss windup must tighten as difficulty rises (${DIFFICULTY_ORDER[i - 1]} -> ${DIFFICULTY_ORDER[i]})`
    );
  }

  // Verify Master difficulty quota (10) loses a life after 10 Boss attacks and ends game after 30 total attacks (3 lives)
  const state = createInitialState(1200, 800, 0, 'master');
  const rng = makeDeterministicRng(777);
  startGame(state, rng, 10, 'master', true);
  assert.equal(getMaxEscapedGhosts('master'), 10);
  assert.equal(state.lives, 3);

  let totalAttacks = 0;
  for (let i = 0; i < 30; i++) {
    if (state.phase !== 'playing') break;
    assert.equal(advanceAdminBossToLowerBoundary(state), true);
    for (let f = 0; f < 30 && state.phase === 'playing'; f++) {
      const ev = stepGame(state, 1 / 30, rng);
      if (ev.bossAttacked) {
        totalAttacks += 1;
        break;
      }
    }
    if (totalAttacks === 10) {
      assert.equal(state.lives, 2, '10th attack on Usta must cost 1st life');
      assert.equal(state.missedCount, 0, 'missedCount resets after life loss');
    } else if (totalAttacks === 20) {
      assert.equal(state.lives, 1, '20th attack on Usta must cost 2nd life');
    }
  }
  assert.equal(totalAttacks, 30, '30 Boss attacks on Usta (3 lives × 10 quota) should end the run');
  assert.equal(state.phase, 'gameover');
  assert.equal(state.lives, 0);
});

test('6. Spawn & speed balance: L1-4 preserved, L5+ scaling ramp, difficulty ordering & multi-tap cap', () => {
  // L1-4 on normal stays calm and ramps cleanly from L5 through L19
  const nL1 = getLevelConfig(1, 'normal');
  const nL4 = getLevelConfig(4, 'normal');
  const nL5 = getLevelConfig(5, 'normal');
  const nL9 = getLevelConfig(9, 'normal');
  const nL11 = getLevelConfig(11, 'normal');
  const nL15 = getLevelConfig(15, 'normal');
  const nL19 = getLevelConfig(19, 'normal');

  assert.equal(nL1.maxConcurrent, 1);
  assert.ok(nL4.spawnInterval >= 0.85, `L4 spawnInterval should stay calm (${nL4.spawnInterval})`);
  assert.ok(nL5.spawnInterval < nL4.spawnInterval, 'Level 5 begins faster spawn ramp');
  assert.ok(nL9.spawnInterval < nL5.spawnInterval, 'Level 9 faster than Level 5');
  assert.ok(nL15.spawnInterval < nL11.spawnInterval, 'Level 15 faster than Level 11');
  assert.ok(nL19.spawnInterval <= nL15.spawnInterval, 'Level 19 faster or at floor vs Level 15');
  assert.ok(
    nL19.movementSpeedMultiplier > nL5.movementSpeedMultiplier,
    'Movement speed rises L5 -> L19'
  );

  // Across difficulties at Level 15, harder difficulties spawn faster & allow more concurrency
  const dVeryEasy = getLevelConfig(15, 'very_easy');
  const dNormal = getLevelConfig(15, 'normal');
  const dHard = getLevelConfig(15, 'hard');
  const dMaster = getLevelConfig(15, 'master');

  assert.ok(dVeryEasy.spawnInterval > dNormal.spawnInterval);
  assert.ok(dNormal.spawnInterval > dHard.spawnInterval);
  assert.ok(dHard.spawnInterval > dMaster.spawnInterval);
  assert.ok(dMaster.maxConcurrent >= dHard.maxConcurrent);
  assert.ok(dHard.maxConcurrent >= dNormal.maxConcurrent);
  assert.ok(dNormal.maxConcurrent >= dVeryEasy.maxConcurrent);
  assert.ok(
    dMaster.spawnInterval >= DIFFICULTY_PROFILES.master.spawnIntervalFloor,
    'Master spawnInterval stays above playable floor'
  );
});

test('7. Post-defeat Boss regular returns (L15/25/35/45+) and L15+ 4-tap Special Rare Ghost rules & drop rates', () => {
  assert.equal(REGULAR_DEFEATED_BOSS_CONFIGS.rare.unlockLevel, 15);
  assert.equal(REGULAR_DEFEATED_BOSS_CONFIGS.giant.unlockLevel, 25);
  assert.equal(REGULAR_DEFEATED_BOSS_CONFIGS.angry_boss.unlockLevel, 35);
  assert.equal(REGULAR_DEFEATED_BOSS_CONFIGS.poison_balloon.unlockLevel, 45);
  assert.equal(REGULAR_DEFEATED_BOSS_CONFIGS.swamp_monster.enabled, false);

  const allDefeated = { defeatedBosses: makeAllDefeatedBosses() };
  const noneDefeatedOpts = { defeatedBosses: createDefaultDefeatedBossState() };
  const noneDefeated = createDefaultDefeatedBossState();

  // Never eligible before defeating that Boss
  assert.ok(!defaultCharacterManager.isEligibleRegularCharacter('rare', 15, noneDefeatedOpts));
  assert.ok(!defaultCharacterManager.isEligibleRegularCharacter('giant', 25, noneDefeatedOpts));
  assert.ok(!defaultCharacterManager.isEligibleRegularCharacter('angry_boss', 35, noneDefeatedOpts));
  assert.ok(!defaultCharacterManager.isEligibleRegularCharacter('poison_balloon', 45, noneDefeatedOpts));

  // Eligible at exact 5-level milestone after defeat, NOT 1 level earlier, and NEVER on Boss levels
  assert.ok(!defaultCharacterManager.isEligibleRegularCharacter('rare', 14, allDefeated));
  assert.ok(defaultCharacterManager.isEligibleRegularCharacter('rare', 15, allDefeated));
  assert.ok(!defaultCharacterManager.isEligibleRegularCharacter('rare', 20, allDefeated));

  assert.ok(!defaultCharacterManager.isEligibleRegularCharacter('giant', 24, allDefeated));
  assert.ok(defaultCharacterManager.isEligibleRegularCharacter('giant', 25, allDefeated));
  assert.ok(!defaultCharacterManager.isEligibleRegularCharacter('giant', 30, allDefeated));

  assert.ok(!defaultCharacterManager.isEligibleRegularCharacter('angry_boss', 34, allDefeated));
  assert.ok(defaultCharacterManager.isEligibleRegularCharacter('angry_boss', 35, allDefeated));
  assert.ok(!defaultCharacterManager.isEligibleRegularCharacter('angry_boss', 40, allDefeated));

  assert.ok(!defaultCharacterManager.isEligibleRegularCharacter('poison_balloon', 44, allDefeated));
  assert.ok(defaultCharacterManager.isEligibleRegularCharacter('poison_balloon', 45, allDefeated));
  assert.ok(!defaultCharacterManager.isEligibleRegularCharacter('poison_balloon', 50, allDefeated));
  assert.ok(!defaultCharacterManager.isEligibleRegularCharacter('swamp_monster', 49, allDefeated));

  // Drop rates: Special Rare & Post-Defeat Bosses strictly higher than standard Normal Ghost, never guaranteed
  const stdLife = getLifeDropRate('normal', 'standard');
  const stdGold = getEffectiveGoldDropRate('normal', 15, 'standard');
  const srLife = getLifeDropRate('rare', 'rare_special');
  const srGold = getEffectiveGoldDropRate('rare', 15, 'rare_special');
  assert.ok(srLife > stdLife && srLife < 1);
  assert.ok(srGold > stdGold && srGold <= GOLD_DROP_MAX_CAP && srGold < 1);
  assert.equal(getGoldDropAmount('rare', 'rare_special'), SPECIAL_RARE_DROP_RATES.goldAmount);

  for (const kind of ['rare', 'giant', 'angry_boss', 'poison_balloon'] as const) {
    const bLife = getLifeDropRate(kind, 'defeated_boss');
    const bGold = getEffectiveGoldDropRate(kind, 45, 'defeated_boss');
    assert.ok(bLife > stdLife && bLife < 1, `${kind} life drop should exceed standard`);
    assert.ok(bGold > stdGold && bGold <= GOLD_DROP_MAX_CAP && bGold < 1, `${kind} gold drop should exceed standard`);
    const dropCfg = DEFEATED_BOSS_REGULAR_DROP_RATES[kind];
    assert.ok(dropCfg, `${kind} should define post-Boss drop rates`);
    assert.equal(getGoldDropAmount(kind, 'defeated_boss'), dropCfg.goldAmount);
  }

  // Statistical sanity check over 4000 rolls: never guaranteed (both hits and misses occur)
  const rng = makeDeterministicRng(2026);
  let goldHits = 0;
  let lifeHits = 0;
  for (let i = 0; i < 4000; i++) {
    const res = rollCaptureDrops('rare', 20, rng, 'rare_special');
    if (res.spawnGold) goldHits++;
    if (res.spawnLife) lifeHits++;
  }
  assert.ok(goldHits > 700 && goldHits < 1200, `Special Rare gold hits (${goldHits}/4000) should be non-guaranteed ~24%`);
  assert.ok(lifeHits > 50 && lifeHits < 200, `Special Rare life hits (${lifeHits}/4000) should be non-guaranteed ~2.5%`);

  // Gameplay check: Level 15+ Special Rare Ghost requires exact 4 successful taps, no Boss HUD, single reward
  assert.equal(SPECIAL_RARE_UNLOCK_LEVEL, 15);
  assert.equal(SPECIAL_RARE_REQUIRED_HITS, 4);
  assert.ok(SPECIAL_RARE_SPAWN_CHANCE > 0 && SPECIAL_RARE_SPAWN_CHANCE <= 0.08);
  assert.ok(SPECIAL_RARE_BASE_POINTS > 0 && SPECIAL_RARE_BASE_XP > 0);

  const state = createInitialState(1200, 800, 0, 'normal');
  setDefeatedBosses(state, noneDefeated);
  setSeenGhostIntros(state, {
    normal: true, small: true, approacher: true, tall: true, fat: true,
    scholar: true, scary: true, fiery: true, prankster: true, wealthy: true, group11: true,
  });
  startGame(state, makeDeterministicRng(55), 15, 'normal', true);
  state.ghosts = [];
  const spawned = spawnAdminRegularGhost(state, 'rare', makeDeterministicRng(56), {
    nx: 0.5,
    encounterCategory: 'rare_special',
  });
  assert.ok(spawned, 'Special Rare Ghost should spawn');
  assert.equal(Boolean(spawned!.isBoss), false);
  assert.equal(spawned!.encounterCategory, 'rare_special');
  assert.equal(spawned!.hp, 4);
  assert.equal(spawned!.maxHp, 4);
  assert.equal(getHudSnapshot(state).boss, null, 'Special Rare Ghost must not trigger Boss HUD');

  // Fully emerge the Special Rare Ghost so taps hit reliably
  spawned!.lifecycle = 'hovering';
  spawned!.emergeProgress = 1;
  const sp = state.spawnPoints.find((s) => s.id === spawned!.spawnId)!;
  const tapX = sp.x;
  const tapY = sp.y - 45;

  // Taps 1..3 damage without killing or rewarding
  for (let hit = 1; hit <= 3; hit++) {
    const res = handlePointerTap(state, tapX, tapY, makeDeterministicRng(100 + hit));
    assert.equal(res.hit, true, `Tap ${hit} should hit Special Rare Ghost`);
    assert.equal(res.partialHit, true, `Tap ${hit} should damage, not kill`);
    assert.equal(spawned!.hp, 4 - hit);
    assert.equal(state.caughtCount, 0);
  }
  // Tap 4 defeats and rewards exactly once
  const finalTap = handlePointerTap(state, tapX, tapY, makeDeterministicRng(104));
  assert.equal(finalTap.hit, true);
  assert.equal(Boolean(finalTap.partialHit), false);
  assert.equal(state.caughtCount, 1);
  assert.equal(state.rewardedGhostIds.has(spawned!.id), true);
  assert.equal(state.dropRolledGhostIds.has(spawned!.id), true);
});
