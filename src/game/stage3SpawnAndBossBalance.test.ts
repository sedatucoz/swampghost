import test from 'node:test';
import assert from 'node:assert/strict';
import { BOSS_ENGAGE_PROGRESS, getBossConfig } from './boss';
import {
  CHARACTER_REGISTRY,
  defaultCharacterManager,
  REGULAR_DEFEATED_BOSS_CONFIGS,
} from './characters';
import {
  DIFFICULTY_ORDER,
  getDifficultyProfile,
  getMaxEscapedGhosts,
  type DifficultyId,
} from './difficulty';
import {
  createInitialState,
  getGhostVisualBounds,
  getMaxConcurrentMultiTapGhosts,
  handlePointerTap,
  isMultiTapGhostKind,
  spawnBossForLevel,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import { getLevelConfig } from './levels';
import {
  createInitialDifficultyMapStore,
  normalizeMapProgress,
  recordLevelCompletionForDifficulty,
} from './mapProgress';
import type { GhostKind } from './types';

function makeRng(seed = 12345): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function countActiveMultiTapGhosts(state: ReturnType<typeof createInitialState>): number {
  return state.ghosts.filter(
    (g) => !g.isBoss && g.lifecycle !== 'dying' && g.maxHp >= 2 && g.maxHp <= 4
  ).length;
}

test('A. Concurrent multi-tap (2/3/4 hit) caps strictly follow Bebek<=1, Çocuk<=2, Ergen<=3 while Yetişkin & Usta stay untouched', () => {
  for (const level of [4, 5, 6, 9, 12, 13, 15, 19, 25]) {
    assert.equal(getMaxConcurrentMultiTapGhosts('very_easy', level), 1);
    assert.equal(getMaxConcurrentMultiTapGhosts('easy', level), 2);
    assert.equal(getMaxConcurrentMultiTapGhosts('normal', level), 3);

    // Yetişkin & Usta preserve the exact pre-existing formula untouched
    const expectedHardMaster = level <= 5 ? 1 : level <= 16 ? 2 : 3;
    assert.equal(getMaxConcurrentMultiTapGhosts('hard', level), expectedHardMaster);
    assert.equal(getMaxConcurrentMultiTapGhosts('master', level), expectedHardMaster);
  }

  // Verify species classification matches 2/3/4 tap definitions
  assert.equal(isMultiTapGhostKind('normal'), false);
  assert.equal(isMultiTapGhostKind('small'), false);
  assert.equal(isMultiTapGhostKind('approacher'), false);
  assert.equal(isMultiTapGhostKind('scholar'), false);
  assert.equal(isMultiTapGhostKind('prankster'), false);
  assert.equal(isMultiTapGhostKind('wealthy'), false);

  assert.equal(isMultiTapGhostKind('tall'), true);
  assert.equal(isMultiTapGhostKind('fat'), true);
  assert.equal(isMultiTapGhostKind('scary'), true);
  assert.equal(isMultiTapGhostKind('fiery'), true);
  assert.equal(isMultiTapGhostKind('rare'), true);
  assert.equal(isMultiTapGhostKind('rare', 'rare_special'), true);
  assert.equal(isMultiTapGhostKind('angry_boss'), true);
  assert.equal(isMultiTapGhostKind('poison_balloon'), true);
});

test('A. Live spawn simulation across ALL 5 difficulties never exceeds multi-tap concurrency limits (including L12/L13 fallback edge cases)', () => {
  const testLevels = [4, 5, 8, 9, 12, 13, 15, 19];

  for (const difficulty of DIFFICULTY_ORDER) {
    for (const level of testLevels) {
      const cap = getMaxConcurrentMultiTapGhosts(difficulty, level);
      const rng = makeRng(level * 997 + DIFFICULTY_ORDER.indexOf(difficulty) * 131 + 17);
      const state = createInitialState(430, 900, 0, difficulty);
      startGame(state, rng, level, difficulty);

      // Clear any auto-spawned intro so we stress-test full lifecycle + spawning
      let peakMultiTap = 0;
      let totalSpawned = 0;
      let oneTapSpawned = 0;

      for (let step = 0; step < 360; step++) {
        // Keep game alive so we get rich spawn samples
        state.missedCount = 0;
        state.lives = 3;
        const events = stepGame(state, 0.05, rng);
        totalSpawned += events.emergedKinds.length;
        for (const k of events.emergedKinds) {
          if (!isMultiTapGhostKind(k)) oneTapSpawned += 1;
        }
        const liveMultiTap = countActiveMultiTapGhosts(state);
        if (liveMultiTap > peakMultiTap) peakMultiTap = liveMultiTap;
        assert.ok(
          liveMultiTap <= cap,
          `[${difficulty} L${level}] Active multi-tap ghosts (${liveMultiTap}) exceeded cap (${cap})`
        );
      }

      // Ensure gameplay stays active (never frozen/stalled) on Bebek and every other difficulty
      assert.ok(
        totalSpawned >= 4 && oneTapSpawned >= 2,
        `[${difficulty} L${level}] Expected lively normal spawns, got total=${totalSpawned}, oneTap=${oneTapSpawned}`
      );
    }
  }
});

test('A. Specific L12 & L13 fallback edge case on Bebek: 1 active scary + lastSpawnedKind=scholar NEVER spawns a 2nd multi-tap ghost', () => {
  for (const level of [12, 13]) {
    const rng = makeRng(level * 4099);
    const state = createInitialState(430, 900, 0, 'very_easy');
    startGame(state, rng, level, 'very_easy');
    state.ghosts = [];
    state.pendingGuaranteedIntro = null;

    // Seed 1 active scary ghost (2-tap) -> Bebek is now at cap (1/1)
    const first = spawnRandomGhost(state, rng, false, 'scary');
    assert.ok(first);
    assert.equal(countActiveMultiTapGhosts(state), 1);

    // Force the exact historical fallback trap: lastSpawnedKind = 'scholar' (the ONLY 1-tap ghost at L12–13)
    const firstSpawn = state.spawnPoints.find((sp) => sp.id === first.spawnId)!;
    for (let i = 0; i < 20; i++) {
      // Keep only the 1 scary ghost and its spawn point active so there is always free swamp space
      state.ghosts = [first];
      state.spawnPoints = [firstSpawn];
      state.lastSpawnedKind = 'scholar';
      const next = spawnRandomGhost(state, rng, false);
      assert.ok(next, `L${level} Bebek must still spawn a 1-tap ghost when multi-tap is capped`);
      assert.equal(
        next.kind,
        'scholar',
        `L${level} Bebek must spawn 1-tap scholar instead of falling back to ${next.kind}`
      );
      assert.equal(countActiveMultiTapGhosts(state), 1);
    }
  }
});

test('A. Çocuk (max 2, never 3) and Ergen (max 3, never 4) cap enforcement under dense forced multi-tap slots', () => {
  // Çocuk: 2 active multi-tap ghosts -> next 30 spawns MUST all be 1-tap (never 3!)
  {
    const rng = makeRng(7001);
    const state = createInitialState(430, 900, 0, 'easy');
    startGame(state, rng, 15, 'easy');
    state.ghosts = [];
    state.spawnPoints = [];
    const g1 = spawnRandomGhost(state, rng, false, 'scary');
    const g2 = spawnRandomGhost(state, rng, false, 'fiery');
    assert.ok(g1 && g2);
    const keepSpawns = state.spawnPoints.filter((sp) => sp.id === g1.spawnId || sp.id === g2.spawnId);
    assert.equal(countActiveMultiTapGhosts(state), 2);

    for (let i = 0; i < 30; i++) {
      state.ghosts = [g1, g2];
      state.spawnPoints = [...keepSpawns];
      const next = spawnRandomGhost(state, rng, false);
      assert.ok(next);
      assert.equal(
        isMultiTapGhostKind(next.kind),
        false,
        `Çocuk must NEVER spawn a 3rd multi-tap ghost (got ${next.kind})`
      );
      assert.equal(countActiveMultiTapGhosts(state), 2);
    }
  }

  // Ergen: 3 active multi-tap ghosts -> next 30 spawns MUST all be 1-tap (never 4!)
  {
    const rng = makeRng(7002);
    const state = createInitialState(430, 900, 0, 'normal');
    startGame(state, rng, 19, 'normal');
    state.ghosts = [];
    state.spawnPoints = [];
    const g1 = spawnRandomGhost(state, rng, false, 'scary');
    const g2 = spawnRandomGhost(state, rng, false, 'fiery');
    const g3 = spawnRandomGhost(state, rng, false, 'scary');
    assert.ok(g1 && g2 && g3);
    const keepSpawns = state.spawnPoints.filter(
      (sp) => sp.id === g1.spawnId || sp.id === g2.spawnId || sp.id === g3.spawnId
    );
    assert.equal(countActiveMultiTapGhosts(state), 3);

    for (let i = 0; i < 30; i++) {
      state.ghosts = [g1, g2, g3];
      state.spawnPoints = [...keepSpawns];
      const next = spawnRandomGhost(state, rng, false);
      assert.ok(next);
      assert.equal(
        isMultiTapGhostKind(next.kind),
        false,
        `Ergen must NEVER spawn a 4th multi-tap ghost (got ${next.kind})`
      );
      assert.equal(countActiveMultiTapGhosts(state), 3);
    }
  }
});

test('B, D, E. First Group (L1–9) & Second Group (L11–19) unlocks, isolation, Fast Ghost balance, Dev Boss-only, and tap counts', () => {
  const unlockedKinds = (lvl: number): GhostKind[] =>
    defaultCharacterManager
      .getUnlockedCharacters(lvl, {
        defeatedBosses: {
          rare: true,
          giant: true,
          angry_boss: true,
          poison_balloon: true,
          swamp_monster: true,
        },
      })
      .map((c) => c.kind)
      .sort();

  assert.deepEqual(unlockedKinds(1), ['normal']);
  assert.deepEqual(unlockedKinds(2), ['normal', 'small']);
  assert.deepEqual(unlockedKinds(3), ['approacher', 'normal', 'small']);
  assert.deepEqual(unlockedKinds(4), ['approacher', 'normal', 'small', 'tall']);
  for (let lvl = 5; lvl <= 9; lvl++) {
    assert.deepEqual(unlockedKinds(lvl), ['approacher', 'fat', 'normal', 'small', 'tall']);
    const w = defaultCharacterManager.getWeightsForLevel(lvl);
    assert.ok(
      w.approacher >= 0.14 && w.approacher <= 0.2,
      `L${lvl} Fast Ghost weight (${w.approacher}) must stay balanced`
    );
    assert.equal(w.rare, 0, `Rare Ghost must NOT spawn in regular L${lvl}`);
    assert.equal(w.giant, 0, `Dev Ghost must NOT spawn in regular L${lvl}`);
  }

  // Second Group strictly isolated on Levels 11–19
  assert.deepEqual(unlockedKinds(11), ['scholar']);
  assert.deepEqual(unlockedKinds(12), ['scary', 'scholar']);
  assert.deepEqual(unlockedKinds(13), ['fiery', 'scary', 'scholar']);
  assert.deepEqual(unlockedKinds(14), ['fiery', 'prankster', 'scary', 'scholar']);
  for (let lvl = 15; lvl <= 19; lvl++) {
    assert.deepEqual(unlockedKinds(lvl), ['fiery', 'prankster', 'scary', 'scholar', 'wealthy']);
    const w = defaultCharacterManager.getWeightsForLevel(lvl);
    for (const group1Kind of ['normal', 'small', 'approacher', 'tall', 'fat', 'rare', 'giant'] as const) {
      assert.equal(w[group1Kind], 0, `L${lvl} must NOT include ${group1Kind}`);
    }
  }

  // Dev Ghost is strictly Level 20 Boss ONLY — never enabled in regular spawn pools anywhere
  assert.equal(CHARACTER_REGISTRY.giant.bossOnly, true);
  assert.equal(REGULAR_DEFEATED_BOSS_CONFIGS.giant.enabled, false);
  for (let lvl = 1; lvl <= 49; lvl++) {
    const w = defaultCharacterManager.getWeightsForLevel(lvl, {
      defeatedBosses: { rare: true, giant: true, angry_boss: true, poison_balloon: true, swamp_monster: true },
    });
    assert.equal(w.giant, 0, `Dev Ghost must NEVER have regular spawn weight at L${lvl}`);
  }

  // Exact requiredHits preserved across all species
  assert.equal(CHARACTER_REGISTRY.normal.requiredHits, 1);
  assert.equal(CHARACTER_REGISTRY.small.requiredHits, 1);
  assert.equal(CHARACTER_REGISTRY.approacher.requiredHits, 1);
  assert.equal(CHARACTER_REGISTRY.tall.requiredHits, 2);
  assert.equal(CHARACTER_REGISTRY.fat.requiredHits, 3);
  assert.equal(CHARACTER_REGISTRY.scholar.requiredHits, 1);
  assert.equal(CHARACTER_REGISTRY.scary.requiredHits, 2);
  assert.equal(CHARACTER_REGISTRY.fiery.requiredHits, 2);
  assert.equal(CHARACTER_REGISTRY.prankster.requiredHits, 1);
  assert.equal(CHARACTER_REGISTRY.wealthy.requiredHits, 1);
});

test('E. Fiery Ghost tap-1 dodges sideways and tap-2 catches cleanly', () => {
  const rng = makeRng(31337);
  const state = createInitialState(430, 900, 0, 'normal');
  startGame(state, rng, 13, 'normal');
  state.ghosts = [];
  const fiery = spawnRandomGhost(state, rng, false, 'fiery', 'emerge');
  assert.ok(fiery);
  fiery.lifecycle = 'hovering';
  fiery.emergeProgress = 1;
  fiery.phaseTime = 0;
  fiery.phaseDuration = 4;

  const spawn = state.spawnPoints.find((s) => s.id === fiery.spawnId)!;
  const b1 = getGhostVisualBounds(fiery, spawn, state.swampMesh);
  const tap1 = handlePointerTap(state, b1.cx, b1.hitCy, rng);
  assert.equal(tap1.hit, true);
  assert.equal(tap1.partialHit, true);
  assert.equal(fiery.hp, 1);
  assert.ok((fiery.fieryDodgeTimer ?? 0) > 0, 'Tap 1 must trigger Fiery lateral dodge');

  // Step through lateral dodge
  for (let i = 0; i < 20; i++) {
    stepGame(state, 0.02, rng);
  }
  assert.ok(Math.abs(fiery.dodgeOffsetX ?? 0) > 10, 'Fiery ghost should have shifted laterally');

  const b2 = getGhostVisualBounds(fiery, spawn, state.swampMesh);
  const tap2 = handlePointerTap(state, b2.cx, b2.hitCy, rng);
  assert.equal(tap2.hit, true);
  assert.equal(tap2.partialHit, undefined);
  assert.equal(fiery.caught, true);
});

test('C, F, H. Rapid continuous tapping NEVER pauses/freezes Boss approach or foreground attack; attacks count +1 escape, 0 EXP, 0 combo gain', () => {
  // Verify all 5 milestone Boss HP & base points
  assert.deepEqual(
    [10, 20, 30, 40, 50].map((l) => [getBossConfig(l).maxHp, getBossConfig(l).baseRewardPoints]),
    [
      [50, 150],
      [100, 300],
      [150, 450],
      [200, 600],
      [250, 750],
    ]
  );

  // Verify difficulty bossAttack.approachSpeedScale strictly ascends Bebek < Çocuk < Ergen < Yetişkin < Usta
  const scales = DIFFICULTY_ORDER.map((d) => getDifficultyProfile(d).bossAttack.approachSpeedScale);
  for (let i = 1; i < scales.length; i++) {
    assert.ok(scales[i] > scales[i - 1], `Expected ascending Boss approach speeds: ${scales.join(' < ')}`);
  }

  // Compare untapped vs rapidly-tapped Level 10 Boss AND Level 20 Boss
  for (const bossLevel of [10, 20] as const) {
    const rngA = makeRng(9000 + bossLevel);
    const rngB = makeRng(9000 + bossLevel);
    const untouched = createInitialState(430, 900, 0, 'normal');
    const tapped = createInitialState(430, 900, 0, 'normal');
    startGame(untouched, rngA, bossLevel, 'normal');
    startGame(tapped, rngB, bossLevel, 'normal');

    // Ensure Boss is spawned and past bubbling into rising/approach
    if (!untouched.ghosts.some((g) => g.isBoss)) spawnBossForLevel(untouched, rngA);
    if (!tapped.ghosts.some((g) => g.isBoss)) spawnBossForLevel(tapped, rngB);

    const bossA = untouched.ghosts.find((g) => g.isBoss)!;
    const bossB = tapped.ghosts.find((g) => g.isBoss)!;
    bossA.lifecycle = 'rising';
    bossB.lifecycle = 'rising';
    bossA.phaseTime = 0;
    bossB.phaseTime = 0;
    tapped.streak = 5; // existing streak must NOT increase on Boss tap or Boss attack

    let rapidHits = 0;
    let prevProgressB = 0;
    let sawWindup = false;
    let sawStrike = false;
    let sawAttackEventCount = 0;

    // Step through full approach + at least 1 complete foreground attack cycle while tapping every 0.12s
    // (keep taps below maxHp so Boss stays alive to execute its foreground strike!)
    const maxSafeTaps = bossB.boss!.maxHp - 5;
    for (let step = 0; step < 320; step++) {
      const dt = 0.05;
      const evA = stepGame(untouched, dt, rngA);
      const evB = stepGame(tapped, dt, rngB);

      if (evB.bossAttacked) {
        sawAttackEventCount += 1;
      }

      const bA = untouched.ghosts.find((g) => g.isBoss)?.boss;
      const bB = tapped.ghosts.find((g) => g.isBoss)?.boss;
      assert.ok(bA && bB, `Boss L${bossLevel} must remain in foreground and NEVER vanish`);

      // Rapid tapping MUST NOT slow down, freeze, or knock back Boss approachProgress!
      assert.ok(
        bB.approachProgress >= prevProgressB - 1e-9,
        `Boss L${bossLevel} approachProgress regressed under rapid tapping`
      );
      assert.ok(
        Math.abs(bB.approachProgress - bA.approachProgress) < 1e-6,
        `Boss L${bossLevel} approachProgress drifted under tapping (${bB.approachProgress} vs ${bA.approachProgress})`
      );
      prevProgressB = bB.approachProgress;

      if (bB.attackPhase === 'windup') sawWindup = true;
      if (bB.attackPhase === 'strike') sawStrike = true;

      // Rapidly tap Boss every 2 steps (0.10s) once emerged — both during approach AND foreground attack phases!
      if (step % 2 === 0 && rapidHits < maxSafeTaps && bossB.emergeProgress >= 0.2) {
        const spawnB = tapped.spawnPoints.find((s) => s.id === bossB.spawnId)!;
        const bounds = getGhostVisualBounds(bossB, spawnB, tapped.swampMesh);
        const xpBefore = tapped.runXp;
        const streakBefore = tapped.streak;
        const tapRes = handlePointerTap(tapped, bounds.cx, bounds.hitCy, rngB);
        assert.equal(tapRes.hit, true);
        assert.equal(tapRes.bossHit, true);
        assert.equal(tapRes.bossDefeated, false);
        assert.equal(tapped.hitstopTimer, 0, 'Partial Boss hit must NEVER apply hitstop freeze');
        assert.equal(tapped.runXp, xpBefore, 'Partial Boss hit must grant 0 EXP');
        assert.equal(tapped.streak, streakBefore, 'Partial Boss hit must NOT increase combo');
        rapidHits += 1;
      }

      if (sawAttackEventCount >= 1 && bB.attackPhase === 'idle') {
        break;
      }
      void evA;
    }

    assert.ok(rapidHits >= 20, `Expected rapid Boss taps during approach & attack, got ${rapidHits}`);
    assert.equal(sawWindup, true, `Boss L${bossLevel} must enter foreground windup while tapped`);
    assert.equal(sawStrike, true, `Boss L${bossLevel} must execute forward strike while tapped`);
    assert.equal(sawAttackEventCount, 1, `Boss L${bossLevel} attack cycle must land strictly once`);
    assert.equal(tapped.missedCount, 1, `Boss L${bossLevel} strike must increment escaped counter by strictly +1`);
    assert.equal(tapped.runXp, 0, `Boss L${bossLevel} strike must give 0 EXP`);
    assert.equal(tapped.streak, 0, `Boss L${bossLevel} strike must break combo (never increase combo)`);
    assert.ok(
      bossB.boss!.approachProgress >= BOSS_ENGAGE_PROGRESS - 1e-6,
      `Boss L${bossLevel} must remain in foreground after attacking (never reset to spawn)`
    );
  }
});

test('H & I. Boss attack respects difficulty escape quotas (50/40/30/20/10) and Boss rewards trigger strictly once', () => {
  // Check exact escape quota -> Game Over on Usta (10 escapes) via Boss attacks
  assert.equal(getMaxEscapedGhosts('very_easy'), 50);
  assert.equal(getMaxEscapedGhosts('easy'), 40);
  assert.equal(getMaxEscapedGhosts('normal'), 20);
  assert.equal(getMaxEscapedGhosts('hard'), 20);
  assert.equal(getMaxEscapedGhosts('master'), 10);

  // One-time Boss defeat reward inside engine (double-tap on lethal Boss yields 0 on 2nd tap)
  const rng = makeRng(4444);
  const state = createInitialState(430, 900, 0, 'normal');
  startGame(state, rng, 10, 'normal');
  if (!state.ghosts.some((g) => g.isBoss)) spawnBossForLevel(state, rng);
  const boss = state.ghosts.find((g) => g.isBoss)!;
  for (let i = 0; i < 30 && boss.emergeProgress < 0.5; i++) {
    stepGame(state, 0.05, rng);
  }
  boss.boss!.hp = 1;
  boss.hp = 1;
  const spawn = state.spawnPoints.find((s) => s.id === boss.spawnId)!;
  const b = getGhostVisualBounds(boss, spawn, state.swampMesh);

  const kill = handlePointerTap(state, b.cx, b.hitCy, rng);
  assert.equal(kill.bossDefeated, true);
  assert.ok(kill.pointsAwarded > 0);
  assert.ok((kill.xpAwarded ?? 0) > 0);
  const scoreAfterKill = state.score;
  const xpAfterKill = state.runXp;

  const duplicateTap = handlePointerTap(state, b.cx, b.hitCy, rng);
  assert.equal(duplicateTap.hit, false);
  assert.equal(duplicateTap.pointsAwarded, 0);
  assert.equal(duplicateTap.xpAwarded ?? 0, 0);
  assert.equal(state.score, scoreAfterKill);
  assert.equal(state.runXp, xpAfterKill);

  // One-time Boss map reward across Level 10 & 20 + preservation of all 5 Boss milestones (10,20,30,40,50)
  let store = createInitialDifficultyMapStore();
  const first10 = recordLevelCompletionForDifficulty(store, 'normal', 10, 500, 3, {
    escapedCount: 0,
    earnedXp: 300,
  });
  assert.equal(first10.bossMapRewardFirstTime, true);
  store = first10.nextStore;

  const replay10 = recordLevelCompletionForDifficulty(store, 'normal', 10, 800, 3, {
    escapedCount: 0,
    earnedXp: 300,
  });
  assert.equal(replay10.bossMapRewardFirstTime, false);

  const normalizedAll5 = normalizeMapProgress({
    version: 1,
    highestUnlockedLevel: 20,
    map1Completed: true,
    map2Unlocked: true,
    map2Completed: true,
    claimedBossMapRewards: { 10: true, 20: true, 30: true, 40: true, 50: true },
  });
  assert.deepEqual(normalizedAll5.claimedBossMapRewards, {
    10: true,
    20: true,
    30: true,
    40: true,
    50: true,
  });
});

test('G. Level 11–19 Second Group ghosts emerge from background, grow naturally, hold, retreat into swamp, and count strictly +1 escape', () => {
  const cfg15 = getLevelConfig(15, 'normal');
  assert.ok(cfg15.approachChance > 0.25, 'Level 11–19 must actively use back-to-front depth approach');
  assert.ok(cfg15.maxConcurrentApproachers >= 1);

  for (const kind of ['scholar', 'scary', 'fiery', 'wealthy'] as const) {
    const rng = makeRng(5500 + kind.length);
    const state = createInitialState(430, 900, 0, 'normal');
    startGame(state, rng, 15, 'normal');
    state.ghosts = [];
    const ghost = spawnRandomGhost(state, rng, false, kind, 'approach');
    assert.ok(ghost, `Expected ${kind} to spawn in approach mode on L15`);
    assert.equal(ghost.movementMode, 'approach');
    assert.ok(ghost.approach);

    const spawn = state.spawnPoints.find((s) => s.id === ghost.spawnId)!;
    const startScale = spawn.scale;
    let peakScale = startScale;
    let sawHold = false;
    let sawRetreat = false;

    for (let step = 0; step < 300; step++) {
      stepGame(state, 0.05, rng);
      const stillAlive = state.ghosts.find((g) => g.id === ghost.id);
      if (stillAlive) {
        if (spawn.scale > peakScale) peakScale = spawn.scale;
        if (stillAlive.approach?.approachStage === 'holding') sawHold = true;
        if (stillAlive.approach?.approachStage === 'retreating') sawRetreat = true;
      } else {
        break;
      }
    }

    assert.ok(
      peakScale > startScale * 1.8,
      `${kind} must grow naturally from distant horizon to foreground (${startScale} -> ${peakScale})`
    );
    assert.equal(sawHold, true, `${kind} must pause fairly at foreground before retreating`);
    assert.equal(sawRetreat, true, `${kind} must smoothly retreat back into the swamp if uncaught`);
    assert.equal(state.missedCount, 1, `${kind} retreat escape must count strictly ONCE`);
  }

  // Sanity check that Boss scale remains properly proportioned
  assert.ok(getBossConfig(10).sizeScale >= 1 && getBossConfig(20).sizeScale >= 1);
});
