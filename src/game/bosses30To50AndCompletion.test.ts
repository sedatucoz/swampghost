import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOSS_DEFEAT_BANNER_DURATION,
  BOSS_ENGAGE_PROGRESS,
  getBossConfig,
  getBossMaxHp,
  getBossTier,
  isBossLevel,
} from './boss';
import { defaultCharacterManager, getCharacterDefinition } from './characters';
import {
  createInitialState,
  getActiveBoss,
  getGhostVisualBounds,
  getHudSnapshot,
  handlePointerTap,
  isBossEncounterActive,
  isGhostTappable,
  reviveFromGameOver,
  setAdminBossHp,
  startGame,
  stepGame,
} from './engine';
import { MAX_GAME_LEVEL, getLevelConfig } from './levels';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('1. Complete 5-Boss roster, MAX_GAME_LEVEL=50, and Boss-only isolation across regular Levels 1-49', () => {
  assert.equal(MAX_GAME_LEVEL, 50);

  const expectedBosses = [
    { level: 10, tier: 1, kind: 'rare', name: 'RARE GHOST BOSS', maxHp: 50 },
    { level: 20, tier: 2, kind: 'giant', name: 'DEV GHOST BOSS', maxHp: 100 },
    { level: 30, tier: 3, kind: 'angry_boss', name: 'ANGRY GHOST BOSS', maxHp: 150 },
    { level: 40, tier: 4, kind: 'poison_balloon', name: 'POISON BALLOON BOSS', maxHp: 200 },
    { level: 50, tier: 5, kind: 'swamp_monster', name: 'SWAMP MONSTER BOSS', maxHp: 250 },
  ] as const;

  for (const exp of expectedBosses) {
    assert.equal(isBossLevel(exp.level), true);
    assert.equal(getBossTier(exp.level), exp.tier);
    assert.equal(getBossMaxHp(exp.level), exp.maxHp);
    const cfg = getBossConfig(exp.level);
    assert.equal(cfg.kind, exp.kind);
    assert.equal(cfg.name, exp.name);
    assert.equal(cfg.maxHp, exp.maxHp);
    assert.ok(cfg.sizeScale >= 1.15, `Level ${exp.level} Boss must have boss-scale presence`);
  }

  const swampMonsterDef = getCharacterDefinition('swamp_monster');
  assert.equal(swampMonsterDef.bossOnly, true, 'swamp_monster must remain strictly bossOnly');
  assert.equal(swampMonsterDef.baseWeight, 0);
  assert.equal(swampMonsterDef.maxWeight, 0);

  // Before any Boss is defeated, NONE of the defeated-Boss ghosts (rare, giant, angry_boss, poison_balloon, swamp_monster) may spawn on regular Levels 1-49
  const rng = makeSeededRng(304050);
  const bossOnlySet = new Set(['rare', 'giant', 'angry_boss', 'poison_balloon', 'swamp_monster']);
  for (let level = 1; level <= 49; level++) {
    if (isBossLevel(level)) continue;
    const cfg = getLevelConfig(level);
    assert.equal(cfg.characterWeights.rare, 0, `L${level} rare weight must be 0 before L10 Boss defeat`);
    assert.equal(cfg.characterWeights.giant, 0, `L${level} giant weight must be 0 before L20 Boss defeat`);
    assert.equal(cfg.characterWeights.angry_boss, 0, `L${level} angry_boss weight must be 0 before L30 Boss defeat`);
    assert.equal(cfg.characterWeights.poison_balloon, 0, `L${level} poison_balloon weight must be 0 before L40 Boss defeat`);
    assert.equal(cfg.characterWeights.swamp_monster, 0, `L${level} swamp_monster weight must always be 0`);
    for (let sample = 0; sample < 25; sample++) {
      const picked = defaultCharacterManager.pickCharacterForLevel(level, rng);
      assert.equal(
        bossOnlySet.has(picked),
        false,
        `Regular level ${level} must never spawn undefeated Boss character "${picked}"`
      );
    }
  }
});

test('2. Level 30 ANGRY GHOST BOSS (150 HP) & Level 40 POISON BALLOON BOSS (200 HP) exact tap count, miss immunity, and progression', () => {
  const cases = [
    { level: 30, kind: 'angry_boss', name: 'ANGRY GHOST BOSS', maxHp: 150, nextLevel: 31 },
    { level: 40, kind: 'poison_balloon', name: 'POISON BALLOON BOSS', maxHp: 200, nextLevel: 41 },
  ] as const;

  for (const c of cases) {
    const rng = makeSeededRng(c.level * 997);
    const state = createInitialState(1440, 900);
    startGame(state, rng, c.level);

    assert.equal(state.level, c.level);
    assert.equal(isBossEncounterActive(state), true);

    const bossGhost = getActiveBoss(state);
    assert.ok(bossGhost && bossGhost.boss, `Level ${c.level} must spawn ${c.name}`);
    assert.equal(bossGhost.kind, c.kind);
    assert.equal(bossGhost.boss.name, c.name);
    assert.equal(bossGhost.boss.hp, c.maxHp);
    assert.equal(bossGhost.boss.maxHp, c.maxHp);
    assert.equal(state.ghosts.filter((g) => !g.isBoss).length, 0);

    // Gradually emerge until prominently visible and tappable
    for (let i = 0; i < 160; i++) stepGame(state, 0.025, rng);
    assert.equal(isGhostTappable(bossGhost), true);
    assert.ok(bossGhost.boss.approachProgress <= BOSS_ENGAGE_PROGRESS);

    // Missed taps must deal 0 damage
    for (const [mx, my] of [[12, 12], [1428, 12], [12, 888], [1428, 888]] as const) {
      const miss = handlePointerTap(state, mx, my, rng);
      assert.equal(miss.hit, false);
    }
    assert.equal(bossGhost.boss.hp, c.maxHp);

    const bossSpawn = state.spawnPoints.find((sp) => sp.id === bossGhost.spawnId)!;
    // maxHp - 1 taps must leave exactly 1 HP
    for (let hitIdx = 1; hitIdx < c.maxHp; hitIdx++) {
      const bounds = getGhostVisualBounds(bossGhost, bossSpawn, state.swampMesh);
      const res = handlePointerTap(state, bounds.cx, bounds.hitCy, rng);
      assert.equal(res.hit, true, `L${c.level} tap ${hitIdx} must register`);
      assert.equal(res.bossHit, true);
      assert.equal(res.bossDefeated, false);
      assert.equal(res.bossHp, c.maxHp - hitIdx);
      stepGame(state, 0.025, rng);
    }
    assert.equal(bossGhost.boss.hp, 1);
    assert.equal(bossGhost.caught, false);

    // Final tap defeats Boss
    const finalBounds = getGhostVisualBounds(bossGhost, bossSpawn, state.swampMesh);
    const killRes = handlePointerTap(state, finalBounds.cx, finalBounds.hitCy, rng);
    assert.equal(killRes.hit, true);
    assert.equal(killRes.bossDefeated, true);
    assert.equal(killRes.bossHp, 0);
    assert.ok(killRes.pointsAwarded > 0);
    assert.equal(getHudSnapshot(state).bossDefeat?.level, c.level);
    assert.equal(getHudSnapshot(state).bossDefeat?.nextLevel, c.nextLevel);

    // Duplicate tap during defeat animation must never double-reward
    const scoreAfterKill = state.score;
    const dup = handlePointerTap(state, finalBounds.cx, finalBounds.hitCy, rng);
    assert.equal(dup.hit, false);
    assert.equal(state.score, scoreAfterKill);

    // Stepping past defeat banner transitions cleanly to nextLevel
    const totalSteps = Math.ceil((BOSS_DEFEAT_BANNER_DURATION + 2.4) / 0.025);
    let sawNextLevel = false;
    for (let i = 0; i < totalSteps; i++) {
      const ev = stepGame(state, 0.025, rng);
      if (ev.leveledUpTo === c.nextLevel) sawNextLevel = true;
    }
    assert.equal(sawNextLevel, true, `Must advance to Level ${c.nextLevel}`);
    assert.equal(state.level, c.nextLevel);
    assert.equal(state.phase, 'playing');
  }
});

test('3. Level 50 SWAMP MONSTER BOSS (250 HP) completes the entire game cleanly without advancing to Level 51', () => {
  const rng = makeSeededRng(505099);
  const state = createInitialState(1440, 900);
  startGame(state, rng, 50, undefined, false);

  assert.equal(state.level, 50);
  assert.equal(state.isAdminTest, false);
  const bossGhost = getActiveBoss(state);
  assert.ok(bossGhost && bossGhost.boss);
  assert.equal(bossGhost.kind, 'swamp_monster');
  assert.equal(bossGhost.boss.name, 'SWAMP MONSTER BOSS');
  assert.equal(bossGhost.boss.hp, 250);
  assert.equal(bossGhost.boss.maxHp, 250);

  for (let i = 0; i < 160; i++) stepGame(state, 0.025, rng);
  const bossSpawn = state.spawnPoints.find((sp) => sp.id === bossGhost.spawnId)!;

  // 249 taps -> 1 HP remaining
  for (let hitIdx = 1; hitIdx <= 249; hitIdx++) {
    const bounds = getGhostVisualBounds(bossGhost, bossSpawn, state.swampMesh);
    const res = handlePointerTap(state, bounds.cx, bounds.hitCy, rng);
    assert.equal(res.hit, true);
    assert.equal(res.bossDefeated, false);
    assert.equal(res.bossHp, 250 - hitIdx);
    stepGame(state, 0.025, rng);
  }
  assert.equal(bossGhost.boss.hp, 1);

  // 250th tap defeats Level 50 Boss
  const finalBounds = getGhostVisualBounds(bossGhost, bossSpawn, state.swampMesh);
  const killRes = handlePointerTap(state, finalBounds.cx, finalBounds.hitCy, rng);
  assert.equal(killRes.bossDefeated, true);
  assert.equal(killRes.bossHp, 0);
  assert.equal(getHudSnapshot(state).bossDefeat?.level, 50);
  assert.equal(getHudSnapshot(state).bossDefeat?.nextLevel, null, 'Level 50 defeat must NOT point to Level 51');

  const scoreAfterKill = state.score;
  // Duplicate tap immune
  assert.equal(handlePointerTap(state, finalBounds.cx, finalBounds.hitCy, rng).hit, false);
  assert.equal(state.score, scoreAfterKill);

  // Step through Boss defeat banner -> triggers clean Game Completion ('completed'), never Level 51
  let sawEndedRound = false;
  let sawLevel51 = false;
  const totalSteps = Math.ceil((BOSS_DEFEAT_BANNER_DURATION + 1.5) / 0.025);
  for (let i = 0; i < totalSteps; i++) {
    const ev = stepGame(state, 0.025, rng);
    if (ev.leveledUpTo === 51) sawLevel51 = true;
    if (ev.endedRound) sawEndedRound = true;
  }

  assert.equal(sawLevel51, false, 'Must NEVER advance to Level 51');
  assert.equal(sawEndedRound, true, 'Must emit endedRound on Level 50 Boss defeat completion');
  assert.equal(state.level, 50, 'Final level must remain 50');
  assert.equal(state.phase, 'gameover');
  assert.equal(state.gameOverReason, 'completed');
  const completedSummary = state.summary;
  assert.ok(completedSummary, 'Must produce completion RunSummary');
  assert.equal(completedSummary.gameOverReason, 'completed');
  assert.equal(completedSummary.levelReached, 50);
  assert.equal(completedSummary.score, scoreAfterKill);
  assert.equal(completedSummary.isAdminTest, false);
  assert.ok(completedSummary.earnedXp >= 0);
  assert.ok(completedSummary.earnedCoins >= 0);

  // Revive must be disallowed on a completed Level 50 run
  assert.equal(reviveFromGameOver(state, 'ad'), false);
  assert.equal(reviveFromGameOver(state, 'extra_life'), false);
});

test('4. Boss Timer Expiration Rule: reaching 0s during any Boss encounter NEVER auto-defeats Boss, reduces HP, or triggers Game Over', () => {
  for (const bossLevel of [10, 20, 30, 40, 50]) {
    const rng = makeSeededRng(bossLevel * 1234);
    const state = createInitialState(1280, 720);
    startGame(state, rng, bossLevel);

    const boss = getActiveBoss(state);
    assert.ok(boss && boss.boss);
    const maxHp = boss.boss.maxHp;

    // Force timer near 0 and step well past 0 (12 full seconds)
    state.timeRemaining = 0.25;
    for (let i = 0; i < 480; i++) {
      const ev = stepGame(state, 0.025, rng);
      assert.equal(ev.endedRound, false, `L${bossLevel} Boss timer hitting 0 must NEVER end the run`);
    }

    assert.equal(state.timeRemaining, 0);
    assert.equal(state.phase, 'playing', `L${bossLevel} must remain in playing phase after timer reaches 0`);
    assert.equal(state.gameOverReason, null);
    assert.equal(boss.caught, false, `L${bossLevel} Boss must NEVER auto-defeat on timer expiry`);
    assert.equal(boss.boss.hp, maxHp, `L${bossLevel} Boss HP must remain untouched (${maxHp}) on timer expiry`);
  }
});

test('5. Viewport clamping & hitbox alignment for Level 30/40/50 Bosses on Desktop (1440x900) and Mobile (390x844)', () => {
  const viewports = [
    { width: 1440, height: 900, label: 'desktop' },
    { width: 390, height: 844, label: 'mobile' },
  ];

  for (const vp of viewports) {
    for (const bossLevel of [30, 40, 50]) {
      const rng = makeSeededRng(vp.width + bossLevel);
      const state = createInitialState(vp.width, vp.height);
      startGame(state, rng, bossLevel);
      for (let i = 0; i < 200; i++) stepGame(state, 0.025, rng);

      const boss = getActiveBoss(state)!;
      const spawn = state.spawnPoints.find((sp) => sp.id === boss.spawnId)!;
      const bounds = getGhostVisualBounds(boss, spawn, state.swampMesh);

      assert.ok(bounds.cx - bounds.width * 0.5 >= 0, `L${bossLevel} ${vp.label} left edge clipped`);
      assert.ok(bounds.cx + bounds.width * 0.5 <= vp.width, `L${bossLevel} ${vp.label} right edge clipped`);
      assert.ok(bounds.cy - bounds.ry >= 0, `L${bossLevel} ${vp.label} top edge clipped`);
      assert.ok(bounds.waterlineY <= vp.height, `L${bossLevel} ${vp.label} waterline below viewport`);
      assert.ok(
        handlePointerTap(state, bounds.cx, bounds.hitCy, rng).bossHit,
        `L${bossLevel} ${vp.label} center hitbox must register tap`
      );
    }
  }
});

test('6. Admin Test Mode: clamps level <= 50, supports setAdminBossHp, keeps bestScore untouched, and flags RunSummary.isAdminTest=true', () => {
  const rng = makeSeededRng(777);
  const state = createInitialState(1280, 720, 420);

  // Attempting to start above MAX_GAME_LEVEL (e.g. 99) strictly clamps to 50
  startGame(state, rng, 99, undefined, true);
  assert.equal(state.level, 50);
  assert.equal(state.isAdminTest, true);
  assert.equal(getHudSnapshot(state).isAdminTest, true);

  for (let i = 0; i < 120; i++) stepGame(state, 0.025, rng);
  assert.equal(setAdminBossHp(state, 3), true);

  const boss = getActiveBoss(state)!;
  assert.equal(boss.boss!.hp, 3);
  assert.equal(boss.hp, 3);

  const spawn = state.spawnPoints.find((sp) => sp.id === boss.spawnId)!;
  for (let i = 0; i < 3; i++) {
    const b = getGhostVisualBounds(boss, spawn, state.swampMesh);
    handlePointerTap(state, b.cx, b.hitCy, rng);
    stepGame(state, 0.025, rng);
  }

  let ended = false;
  for (let i = 0; i < Math.ceil((BOSS_DEFEAT_BANNER_DURATION + 1.0) / 0.025); i++) {
    const ev = stepGame(state, 0.025, rng);
    if (ev.endedRound) ended = true;
  }

  assert.equal(ended, true, 'Admin Level 50 completion must end round');
  const finished = state.summary;
  assert.ok(finished, 'Admin Level 50 completion must emit RunSummary');
  assert.equal(finished.gameOverReason, 'completed');
  assert.equal(finished.isAdminTest, true, 'Admin Test Mode RunSummary must be flagged for strict persistence isolation');
  assert.equal(state.bestScore, 420, 'Admin Test Mode must NEVER overwrite real bestScore');
  assert.equal(finished.isNewBest, false, 'Admin Test Mode must NEVER trigger isNewBest');
});
