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
  startGame,
  stepGame,
} from './engine';
import { getLevelConfig } from './levels';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('Levels 1-9 spawn strictly the 5 regular ghost types and NEVER Rare Ghost', () => {
  const regularSet = new Set(['normal', 'small', 'approacher', 'tall', 'fat']);
  const rareDef = getCharacterDefinition('rare');
  assert.equal(rareDef.unlockLevel, 11);

  const rng = makeSeededRng(10092026);
  for (let level = 1; level <= 9; level++) {
    assert.equal(isBossLevel(level), false, `Level ${level} must not be a Boss level`);
    const cfg = getLevelConfig(level, 'normal', undefined, { defeatedBosses: { rare: true } });
    assert.equal(cfg.characterWeights.rare, 0, `Level ${level} Rare weight must be 0`);

    for (let sample = 0; sample < 60; sample++) {
      const picked = defaultCharacterManager.pickCharacterForLevel(level, rng);
      assert.ok(
        regularSet.has(picked),
        `Level ${level} spawned unexpected ghost "${picked}" (expected one of normal/small/approacher/tall/fat)`
      );
    }
  }
});

test('Level 10 RARE GHOST BOSS: 50 HP, missed-tap immune, 1 HP per valid tap, defeated on 50th tap, resumes cleanly on Level 11', () => {
  assert.equal(isBossLevel(10), true);
  assert.equal(getBossTier(10), 1);
  assert.equal(getBossMaxHp(10), 50);
  assert.equal(getBossMaxHp(20), 100);
  assert.equal(getBossMaxHp(30), 150);
  assert.equal(getBossMaxHp(40), 200);
  assert.equal(getBossMaxHp(50), 250);

  const cfg10 = getBossConfig(10);
  assert.equal(cfg10.kind, 'rare');
  assert.equal(cfg10.name, 'RARE GHOST BOSS');
  assert.equal(cfg10.maxHp, 50);
  assert.ok(cfg10.sizeScale >= 1.4, 'Level 10 Boss must be visually larger than ordinary ghosts');

  const rng = makeSeededRng(505050);
  const state = createInitialState(1280, 720);
  startGame(state, rng, 10);

  assert.equal(state.level, 10);
  assert.equal(isBossEncounterActive(state), true);

  const bossGhost = getActiveBoss(state);
  assert.ok(bossGhost && bossGhost.boss, 'Level 10 must spawn RARE GHOST BOSS');
  assert.equal(bossGhost.kind, 'rare');
  assert.equal(bossGhost.isBoss, true);
  assert.equal(bossGhost.boss.name, 'RARE GHOST BOSS');
  assert.equal(bossGhost.boss.hp, 50);
  assert.equal(bossGhost.boss.maxHp, 50);
  assert.equal(bossGhost.hp, 50);
  assert.equal(bossGhost.maxHp, 50);
  assert.equal(state.ghosts.filter((g) => !g.isBoss).length, 0, 'Ordinary ghosts paused during Boss');

  // Verify slow continuous emergence from swamp without instant pop
  assert.equal(bossGhost.emergeProgress, 0);
  for (let i = 0; i < 40; i++) stepGame(state, 0.025, rng);
  assert.ok(bossGhost.emergeProgress > 0.45 && bossGhost.emergeProgress < 0.99, 'Boss must emerge gradually');
  assert.equal(isGhostTappable(bossGhost), true);

  // Advance until Boss is prominently visible in the swamp
  for (let i = 0; i < 120; i++) stepGame(state, 0.025, rng);
  assert.ok(bossGhost.boss.approachProgress <= BOSS_ENGAGE_PROGRESS);
  assert.equal(bossGhost.boss.hp, 50, 'Time passing & animations must never reduce Boss HP');

  // Empty-space / missed taps must NEVER reduce Boss HP
  for (const [mx, my] of [[10, 10], [1270, 10], [10, 710], [1270, 710]] as const) {
    const miss = handlePointerTap(state, mx, my, rng);
    assert.equal(miss.hit, false);
  }
  assert.equal(bossGhost.boss.hp, 50, 'Missed taps must never reduce Boss HP');
  assert.equal(getHudSnapshot(state).boss?.hp, 50);
  assert.equal(getHudSnapshot(state).boss?.maxHp, 50);
  assert.equal(getHudSnapshot(state).boss?.name, 'RARE GHOST BOSS');

  // 49 valid taps reduce HP strictly 50 -> 49 -> ... -> 1 without defeating Boss
  const bossSpawn = state.spawnPoints.find((sp) => sp.id === bossGhost.spawnId)!;
  for (let hitIdx = 1; hitIdx <= 49; hitIdx++) {
    const bounds = getGhostVisualBounds(bossGhost, bossSpawn, state.swampMesh);
    const res = handlePointerTap(state, bounds.cx, bounds.hitCy, rng);
    assert.equal(res.hit, true, `Valid tap ${hitIdx} must hit Boss`);
    assert.equal(res.bossHit, true);
    assert.equal(res.bossDefeated, false, `Boss must NOT be defeated on tap ${hitIdx}/50`);
    assert.equal(res.bossHp, 50 - hitIdx);
    assert.equal(res.bossMaxHp, 50);
    assert.equal(bossGhost.boss.hp, 50 - hitIdx);
    assert.equal(bossGhost.hp, 50 - hitIdx);
    assert.equal(bossGhost.caught, false);
    assert.equal(getHudSnapshot(state).boss?.hp, 50 - hitIdx);

    // Step briefly between taps so hitstop/recoil settle smoothly
    for (let s = 0; s < 2; s++) stepGame(state, 0.025, rng);
  }

  assert.equal(bossGhost.boss.hp, 1, 'After 49 valid taps Boss must have exactly 1 HP remaining');
  assert.equal(bossGhost.caught, false);
  assert.equal(state.score, 0);

  // 50th valid tap defeats the Boss!
  const finalBounds = getGhostVisualBounds(bossGhost, bossSpawn, state.swampMesh);
  const killRes = handlePointerTap(state, finalBounds.cx, finalBounds.hitCy, rng);
  assert.equal(killRes.hit, true);
  assert.equal(killRes.bossHit, true);
  assert.equal(killRes.bossDefeated, true);
  assert.equal(killRes.bossHp, 0);
  assert.equal(killRes.bossMaxHp, 50);
  assert.ok(killRes.pointsAwarded > 0, 'Boss defeat must award score');
  assert.equal(bossGhost.caught, true);
  assert.equal(bossGhost.lifecycle, 'dying');
  assert.ok(state.bossDefeatTimer > 0);
  assert.equal(getHudSnapshot(state).bossDefeat?.level, 10);
  assert.equal(getHudSnapshot(state).bossDefeat?.nextLevel, 11);

  const scoreAfterBoss = state.score;
  // Extra taps during Boss defeat animation must never double-score or crash
  const duplicateTap = handlePointerTap(state, finalBounds.cx, finalBounds.hitCy, rng);
  assert.equal(duplicateTap.hit, false);
  assert.equal(state.score, scoreAfterBoss);

  // Finish Boss defeat banner + transition -> Level 11 starts cleanly & normal gameplay resumes
  const totalSteps = Math.ceil((BOSS_DEFEAT_BANNER_DURATION + 2.4) / 0.025);
  let sawLevel11 = false;
  for (let i = 0; i < totalSteps; i++) {
    const ev = stepGame(state, 0.025, rng);
    if (ev.leveledUpTo === 11) sawLevel11 = true;
  }

  assert.equal(sawLevel11, true, 'Must advance to Level 11 after Boss defeat');
  assert.equal(state.level, 11);
  assert.equal(state.score, scoreAfterBoss, 'Total score preserved after Boss defeat');
  assert.equal(isBossEncounterActive(state), false);

  for (let i = 0; i < 40; i++) stepGame(state, 0.025, rng);
  assert.ok(
    state.ghosts.some((g) => !g.isBoss),
    'Normal gameplay ghosts must resume cleanly on Level 11'
  );
});
