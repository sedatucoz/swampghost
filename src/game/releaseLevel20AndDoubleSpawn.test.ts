import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOSS_DEFEAT_BANNER_DURATION,
  BOSS_ENGAGE_PROGRESS,
  getBossConfig,
  isBossLevel,
} from './boss';
import {
  CHARACTER_KINDS,
  FIRST_GROUP_GHOST_KINDS,
  SECOND_GROUP_GHOST_KINDS,
  defaultCharacterManager,
} from './characters';
import {
  DIFFICULTY_ORDER,
  DIFFICULTY_PROFILES,
  type DifficultyId,
  getDifficultyXpTargetMultiplier,
} from './difficulty';
import {
  createInitialState,
  getActiveBoss,
  getGhostVisualBounds,
  getHudSnapshot,
  handlePointerTap,
  isBossEncounterActive,
  startGame,
  stepGame,
} from './engine';
import {
  BASE_LEVEL_REQUIRED_XP,
  getActiveMaxLevel,
  getBaseLevelRequiredXp,
  getLevelConfig,
  getLevelRequiredXp,
  LEVEL_1_TO_20_SPAWN_FREQUENCY_MULTIPLIER,
  MAX_GAME_LEVEL,
  MAX_PLAYABLE_RELEASE_LEVEL,
} from './levels';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function computePreDoubleBaseSpawnInterval(level: number, difficulty: DifficultyId): number {
  const profile = DIFFICULTY_PROFILES[difficulty];
  const n = level - 1;
  const earlyCeiling = difficulty === 'master' ? 0.18 : difficulty === 'hard' ? 0.14 : 0.08;
  let progress: number;
  if (level <= 4) {
    progress = (n / 3) * earlyCeiling;
  } else {
    const baseExp = 1 - Math.exp(-profile.levelRampRate * (level - 4));
    const midHighDiffBoost =
      difficulty === 'master' && level >= 6 && level <= 9
        ? (level - 5) * 0.022
        : difficulty === 'hard' && level >= 6 && level <= 9
        ? (level - 5) * 0.012
        : 0;
    const bandBoost =
      level >= 19
        ? 0.165
        : level === 18
        ? 0.13
        : level === 17
        ? 0.095
        : level === 16
        ? 0.068
        : level >= 14
        ? 0.055
        : level >= 11
        ? 0.025
        : midHighDiffBoost;
    progress = Math.min(
      1,
      earlyCeiling + (1 - earlyCeiling) * Math.min(1, baseExp + bandBoost * (1 - baseExp))
    );
  }
  const [baseSpawnMin, baseSpawnMax] = profile.spawnIntervalRange;
  const baseSpawnMid = (baseSpawnMin + baseSpawnMax) * 0.5;
  return Number((baseSpawnMid - (baseSpawnMid - profile.spawnIntervalFloor) * progress).toFixed(3));
}

test('1-4. Level 1–20 normal ghost spawn rate is doubled strictly ONCE across all 5 difficulties with balanced concurrency and Boss levels excluded', () => {
  assert.equal(LEVEL_1_TO_20_SPAWN_FREQUENCY_MULTIPLIER, 2);
  assert.equal(MAX_PLAYABLE_RELEASE_LEVEL, 20);
  assert.equal(MAX_GAME_LEVEL, 50);

  const expectedMaxCaps: Record<DifficultyId, number> = {
    very_easy: 3,
    easy: 4,
    normal: 5,
    hard: 6,
    master: 7,
  };

  for (let level = 1; level <= 20; level++) {
    const boss = isBossLevel(level);
    for (const diff of DIFFICULTY_ORDER) {
      const cfg = getLevelConfig(level, diff);
      const baseInterval = computePreDoubleBaseSpawnInterval(level, diff);

      if (boss) {
        // Level 10 and Level 20 Boss encounters must NEVER have spawnInterval modified
        assert.equal(cfg.spawnInterval, baseInterval, `Boss Level ${level} (${diff}) must keep base interval`);
      } else {
        // Strictly halved once (never 4x!), floored at safe 0.20s playable limit
        const expectedHalf = Number(Math.max(0.2, baseInterval * 0.5).toFixed(3));
        assert.equal(
          cfg.spawnInterval,
          expectedHalf,
          `Level ${level} (${diff}) spawnInterval must be strictly half of base (${baseInterval} -> ${expectedHalf})`
        );
        assert.ok(cfg.spawnInterval >= 0.2, `Level ${level} (${diff}) spawnInterval must stay playable (>= 0.20s)`);
        assert.ok(cfg.spawnIntervalMin >= 0.18, `Level ${level} (${diff}) spawnIntervalMin must stay playable (>= 0.18s)`);
        assert.ok(cfg.maxConcurrent >= 2, `Level ${level} (${diff}) maxConcurrent must be >= 2 so 2x spawn rate flows`);
        assert.ok(
          cfg.maxConcurrent <= expectedMaxCaps[diff],
          `Level ${level} (${diff}) maxConcurrent=${cfg.maxConcurrent} exceeded safe mobile cap ${expectedMaxCaps[diff]}`
        );
      }
    }

    // Strict difficulty ordering preserved across all 5 difficulties on every Level 1–19
    if (!boss) {
      const cBebek = getLevelConfig(level, 'very_easy');
      const cCocuk = getLevelConfig(level, 'easy');
      const cErgen = getLevelConfig(level, 'normal');
      const cYetiskin = getLevelConfig(level, 'hard');
      const cUsta = getLevelConfig(level, 'master');

      assert.ok(cBebek.spawnInterval > cCocuk.spawnInterval, `L${level}: Bebek > Çocuk spawnInterval`);
      assert.ok(cCocuk.spawnInterval > cErgen.spawnInterval, `L${level}: Çocuk > Ergen spawnInterval`);
      assert.ok(cErgen.spawnInterval > cYetiskin.spawnInterval, `L${level}: Ergen > Yetişkin spawnInterval`);
      assert.ok(cYetiskin.spawnInterval > cUsta.spawnInterval, `L${level}: Yetişkin > Usta spawnInterval`);

      assert.ok(cBebek.maxConcurrent <= cCocuk.maxConcurrent);
      assert.ok(cCocuk.maxConcurrent <= cErgen.maxConcurrent);
      assert.ok(cErgen.maxConcurrent <= cYetiskin.maxConcurrent);
      assert.ok(cYetiskin.maxConcurrent <= cUsta.maxConcurrent);
    }
  }

  // Real gameplay simulation over 25s proves real spawn density increases smoothly across difficulties
  const simulatedSpawns: Record<DifficultyId, number> = {
    very_easy: 0,
    easy: 0,
    normal: 0,
    hard: 0,
    master: 0,
  };
  for (const diff of DIFFICULTY_ORDER) {
    const rng = makeSeededRng(7700 + diff.length * 17);
    const state = createInitialState(430, 900, 0, diff);
    startGame(state, rng, 6, diff, false);
    state.levelIntroInfo = null;
    state.levelIntroTimer = 0;
    state.lives = 99;
    state.maxEscapedGhosts = 999;

    let totalSpawned = 1; // initial spawn in startGame
    for (let i = 0; i < 500; i++) {
      // Simulate active player clearing ghosts periodically so spawns keep flowing
      if (i % 12 === 0 && state.ghosts.length > 0) {
        const g = state.ghosts.find((gh) => !gh.caught && gh.lifecycle !== 'dying');
        if (g) {
          g.caught = true;
          g.lifecycle = 'dying';
          g.phaseTime = 0;
          g.phaseDuration = 0.2;
        }
      }
      const ev = stepGame(state, 0.05, rng);
      totalSpawned += ev.spawnedBubbles;
    }
    simulatedSpawns[diff] = totalSpawned;
  }
  assert.ok(simulatedSpawns.very_easy >= 12, `Bebek L6 25s spawns (${simulatedSpawns.very_easy}) must reflect 2x cadence`);
  assert.ok(simulatedSpawns.normal > simulatedSpawns.very_easy, 'Ergen spawns more than Bebek');
  assert.ok(simulatedSpawns.master > simulatedSpawns.normal, 'Usta spawns more than Ergen');
});

test('5-7. Ghost unlock order on L1–9 and L11–19, Bosses L10 & L20, and doubled L1–50 EXP targets remain intact', () => {
  const expectedPools: Record<number, readonly string[]> = {
    1: ['normal'],
    2: ['normal', 'small'],
    3: ['normal', 'small', 'approacher'],
    4: ['normal', 'small', 'approacher', 'tall'],
    5: FIRST_GROUP_GHOST_KINDS,
    9: FIRST_GROUP_GHOST_KINDS,
    11: ['scholar'],
    12: ['scholar', 'scary'],
    13: ['scholar', 'scary', 'fiery'],
    14: ['scholar', 'scary', 'fiery', 'prankster'],
    15: SECOND_GROUP_GHOST_KINDS,
    19: SECOND_GROUP_GHOST_KINDS,
  };

  for (const [lvlStr, expected] of Object.entries(expectedPools)) {
    const level = Number(lvlStr);
    const w = defaultCharacterManager.getWeightsForLevel(level);
    const allowed = new Set(expected);
    for (const kind of CHARACTER_KINDS) {
      if (allowed.has(kind)) {
        assert.ok(w[kind] > 0, `Level ${level} must allow '${kind}'`);
      } else {
        assert.equal(w[kind], 0, `Level ${level} must exclude '${kind}'`);
      }
    }
  }

  // Boss encounters L10 & L20 untouched
  assert.equal(getBossConfig(10).kind, 'rare');
  assert.equal(getBossConfig(10).maxHp, 50);
  assert.equal(getBossConfig(20).kind, 'giant');
  assert.equal(getBossConfig(20).maxHp, 100);

  // Level 1–20 EXP targets doubled cleanly across all difficulties (L1 base 320, Usta 640)
  assert.equal(BASE_LEVEL_REQUIRED_XP, 320);
  assert.equal(getBaseLevelRequiredXp(1), 320);
  assert.equal(getLevelRequiredXp(1, 'very_easy'), 320);
  assert.equal(getLevelRequiredXp(1, 'master'), 640);
  for (const diff of DIFFICULTY_ORDER) {
    assert.equal(
      getLevelRequiredXp(20, diff),
      Math.round(getBaseLevelRequiredXp(20) * getDifficultyXpTargetMultiplier(diff))
    );
    assert.equal(
      getLevelRequiredXp(50, diff),
      Math.round(getBaseLevelRequiredXp(50) * getDifficultyXpTargetMultiplier(diff))
    );
  }
});

test('8-10. Regular player is capped at Level 20 and defeating Level 20 Dev Boss finishes the Level 1–20 release cleanly', () => {
  assert.equal(getActiveMaxLevel(false), 20);
  assert.equal(getActiveMaxLevel(true), 50);

  // Regular player cannot start past Level 20
  const rng = makeSeededRng(202620);
  const clampState = createInitialState(430, 900, 0, 'normal');
  startGame(clampState, rng, 35, 'normal', false);
  assert.equal(clampState.level, 20, 'Non-admin startGame must clamp at Level 20');
  assert.equal(getHudSnapshot(clampState).isMaxLevel, true, 'Level 20 is max level for regular players');
  assert.ok(
    getHudSnapshot(clampState).levelIntro?.badge.includes('SON SEVİYE'),
    'Level 20 Boss intro badge should indicate final release level for regular players'
  );

  // Regular player defeating Level 20 Dev Hayalet Boss completes the release (never enters Level 21)
  const boss = getActiveBoss(clampState)!;
  assert.ok(boss && boss.boss);
  assert.equal(boss.kind, 'giant');
  assert.equal(boss.boss.maxHp, 100);

  for (let i = 0; i < 60; i++) stepGame(clampState, 0.05, rng);
  boss.boss.approachProgress = BOSS_ENGAGE_PROGRESS;
  const bossSpawn = clampState.spawnPoints.find((sp) => sp.id === boss.spawnId)!;

  for (let hit = 1; hit <= 99; hit++) {
    const b = getGhostVisualBounds(boss, bossSpawn, clampState.swampMesh);
    const res = handlePointerTap(clampState, b.cx, b.hitCy, rng);
    assert.equal(res.hit, true);
    assert.equal(res.bossDefeated, false);
  }
  const finalBounds = getGhostVisualBounds(boss, bossSpawn, clampState.swampMesh);
  const killRes = handlePointerTap(clampState, finalBounds.cx, finalBounds.hitCy, rng);
  assert.equal(killRes.bossDefeated, true);
  assert.equal(clampState.bossDefeatInfo?.level, 20);
  assert.equal(
    clampState.bossDefeatInfo?.nextLevel,
    null,
    'Regular Level 20 Boss defeat must set nextLevel to null (release completion)'
  );

  let ended = false;
  const steps = Math.ceil((BOSS_DEFEAT_BANNER_DURATION + 1.5) / 0.05);
  for (let i = 0; i < steps; i++) {
    const ev = stepGame(clampState, 0.05, rng);
    if (ev.endedRound) {
      ended = true;
      break;
    }
  }
  assert.equal(ended, true, 'Regular Level 20 Boss defeat must finish the round');
  assert.equal(clampState.phase, 'gameover');
  assert.equal(clampState.gameOverReason, 'completed');
  assert.equal(clampState.level, 20, 'Regular player must NEVER enter Level 21');
  assert.equal(clampState.summary?.levelReached, 20);
  assert.equal(clampState.summary?.gameOverReason, 'completed');
  assert.equal(clampState.summary?.isAdminTest, false);
});

test('11-12. Level 21–50 remain 100% preserved in code and testable via isolated Admin Test Mode', () => {
  const rng = makeSeededRng(505021);

  // Level 21–50 configs & Bosses L30 / L40 / L50 remain intact in code
  assert.equal(getBossConfig(30).kind, 'angry_boss');
  assert.equal(getBossConfig(40).kind, 'poison_balloon');
  assert.equal(getBossConfig(50).kind, 'swamp_monster');
  for (const level of [21, 30, 40, 50] as const) {
    const cfg = getLevelConfig(level, 'normal');
    assert.equal(cfg.level, level);
    assert.ok(cfg.requiredXp > 0);
  }

  // Admin Test Mode defeating Level 20 Dev Boss STILL advances to Level 21
  const adminState = createInitialState(430, 900, 1234, 'normal');
  startGame(adminState, rng, 20, 'normal', true);
  assert.equal(adminState.isAdminTest, true);
  assert.equal(getHudSnapshot(adminState).isMaxLevel, false, 'Admin Test Mode allows progression past Level 20 up to Level 50');

  const boss = getActiveBoss(adminState)!;
  assert.ok(boss && boss.boss);
  for (let i = 0; i < 60; i++) stepGame(adminState, 0.05, rng);
  boss.boss.approachProgress = BOSS_ENGAGE_PROGRESS;
  const bossSpawn = adminState.spawnPoints.find((sp) => sp.id === boss.spawnId)!;

  for (let hit = 1; hit <= 100; hit++) {
    const b = getGhostVisualBounds(boss, bossSpawn, adminState.swampMesh);
    handlePointerTap(adminState, b.cx, b.hitCy, rng);
  }
  assert.equal(adminState.bossDefeatInfo?.nextLevel, 21, 'Admin Test Mode must still allow Level 20 -> 21');
  const steps = Math.ceil((BOSS_DEFEAT_BANNER_DURATION + 1.5) / 0.05);
  for (let i = 0; i < steps; i++) stepGame(adminState, 0.05, rng);
  assert.equal(adminState.level, 21, 'Admin Test Mode advances cleanly into Level 21');
  assert.equal(adminState.bestScore, 1234, 'Admin Test Mode never mutates player bestScore');

  // Admin Test Mode can launch Level 50 Swamp Monster Boss directly
  startGame(adminState, rng, 50, 'master', true);
  assert.equal(adminState.level, 50);
  assert.equal(getHudSnapshot(adminState).isMaxLevel, true);
  assert.equal(isBossEncounterActive(adminState), true);
  assert.equal(getActiveBoss(adminState)?.kind, 'swamp_monster');
});
