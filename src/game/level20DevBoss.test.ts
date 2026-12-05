import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOSS_DEFEAT_BANNER_DURATION,
  BOSS_ENGAGE_PROGRESS,
  getBossConfig,
  getBossMaxHp,
  getBossTier,
  isBossLevel,
  projectBossApproachPose,
} from './boss';
import { defaultCharacterManager } from './characters';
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
import {
  LEVEL_11_20_REFERENCE_GHOST_KINDS,
  getReferenceGhostSpriteSpec,
} from './referenceGhostSprites';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('Levels 11-19 spawn strictly from the 5 non-Boss Level 11-19 ghosts (zero Level 1-9 ghosts, zero Rare Boss, zero Dev Ghost)', () => {
  const regular11To19Kinds = ['scary', 'scholar', 'fiery', 'prankster', 'wealthy'] as const;
  const allowed11To19 = new Set<string>(regular11To19Kinds);
  const rng = makeSeededRng(20261119);

  for (let level = 11; level <= 19; level++) {
    assert.equal(isBossLevel(level), false, `Level ${level} must not be a Boss level`);
    const weights = defaultCharacterManager.getWeightsForLevel(level, { devBossDefeated: true });
    for (const forbiddenKind of ['normal', 'small', 'approacher', 'tall', 'fat', 'rare', 'giant'] as const) {
      assert.equal(
        weights[forbiddenKind],
        0,
        `Level ${level} must not spawn '${forbiddenKind}'`
      );
    }
    for (let i = 0; i < 60; i++) {
      const picked = defaultCharacterManager.pickCharacterForLevel(level, rng, undefined, {
        devBossDefeated: true,
      });
      assert.ok(
        allowed11To19.has(picked),
        `Level ${level} spawned unexpected ghost '${picked}' outside non-Boss Level 11-19 roster`
      );
    }
  }

  // By Level 16-19, all 5 regular Level 11-19 ghost types are actively weighted & spawnable (never giant)
  const seen18 = new Set<string>();
  for (let i = 0; i < 300; i++) {
    seen18.add(defaultCharacterManager.pickCharacterForLevel(18, rng, undefined, { devBossDefeated: true }));
  }
  for (const kind of regular11To19Kinds) {
    assert.ok(seen18.has(kind), `Level 18 must spawn '${kind}'`);
  }
  assert.equal(seen18.has('giant'), false, 'Level 18 must never spawn Dev Ghost');
});

test('Level 20 DEV GHOST BOSS: 100 HP, giant artwork, missed-tap immune, 1 HP per valid tap, defeated on 100th tap, advances cleanly to Level 21', () => {
  assert.equal(isBossLevel(20), true);
  assert.equal(getBossTier(20), 2);
  assert.equal(getBossMaxHp(20), 100);

  const cfg20 = getBossConfig(20);
  assert.equal(cfg20.kind, 'giant');
  assert.equal(cfg20.name, 'DEV GHOST BOSS');
  assert.equal(cfg20.maxHp, 100);
  assert.ok(cfg20.timeLimitSeconds >= 90, 'Level 20 100-HP Boss must have a fair achievable time limit');
  assert.ok(cfg20.swayFreq < 1.15, 'Level 20 Dev Ghost Boss sway must be calm & readable for 100 taps');

  // Preserve Level 10 Rare Ghost Boss intact
  const cfg10 = getBossConfig(10);
  assert.equal(cfg10.kind, 'rare');
  assert.equal(cfg10.name, 'RARE GHOST BOSS');
  assert.equal(cfg10.maxHp, 50);

  const rng = makeSeededRng(2020100);
  const state = createInitialState(1280, 720);
  startGame(state, rng, 20);

  assert.equal(state.level, 20);
  assert.equal(isBossEncounterActive(state), true);

  const bossGhost = getActiveBoss(state);
  assert.ok(bossGhost && bossGhost.boss, 'Level 20 must spawn DEV GHOST BOSS');
  assert.equal(bossGhost.kind, 'giant');
  assert.equal(bossGhost.isBoss, true);
  assert.equal(bossGhost.boss.name, 'DEV GHOST BOSS');
  assert.equal(bossGhost.boss.hp, 100);
  assert.equal(bossGhost.boss.maxHp, 100);
  assert.equal(bossGhost.hp, 100);
  assert.equal(bossGhost.maxHp, 100);
  assert.equal(state.ghosts.filter((g) => !g.isBoss).length, 0, 'Ordinary ghosts paused during Level 20 Boss');

  // Verify slow continuous emergence from beneath swamp
  assert.equal(bossGhost.emergeProgress, 0);
  for (let i = 0; i < 40; i++) stepGame(state, 0.025, rng);
  assert.ok(bossGhost.emergeProgress > 0.45 && bossGhost.emergeProgress < 0.99);
  assert.equal(isGhostTappable(bossGhost), true);

  // Advance until Boss is prominently engaged in the swamp
  for (let i = 0; i < 120; i++) stepGame(state, 0.025, rng);
  assert.ok(bossGhost.boss.approachProgress <= BOSS_ENGAGE_PROGRESS);
  assert.equal(bossGhost.boss.hp, 100, 'Animations and time must never reduce Boss HP');

  // Missed taps strictly outside Boss bounds must NOT reduce HP
  for (const [mx, my] of [[10, 10], [1270, 10], [10, 710], [1270, 710]] as const) {
    const miss = handlePointerTap(state, mx, my, rng);
    assert.equal(miss.hit, false);
  }
  assert.equal(bossGhost.boss.hp, 100);
  assert.equal(getHudSnapshot(state).boss?.hp, 100);
  assert.equal(getHudSnapshot(state).boss?.maxHp, 100);
  assert.equal(getHudSnapshot(state).boss?.name, 'DEV GHOST BOSS');

  // 99 valid taps reduce HP strictly 100 -> 99 -> ... -> 1 without defeating Boss
  const bossSpawn = state.spawnPoints.find((sp) => sp.id === bossGhost.spawnId)!;
  for (let hitIdx = 1; hitIdx <= 99; hitIdx++) {
    const bounds = getGhostVisualBounds(bossGhost, bossSpawn, state.swampMesh);
    const res = handlePointerTap(state, bounds.cx, bounds.hitCy, rng);
    assert.equal(res.hit, true, `Valid tap ${hitIdx}/100 must hit Dev Ghost Boss`);
    assert.equal(res.bossHit, true);
    assert.equal(res.bossDefeated, false, `Boss must NOT be defeated on tap ${hitIdx}/100`);
    assert.equal(res.bossHp, 100 - hitIdx);
    assert.equal(res.bossMaxHp, 100);
    assert.equal(bossGhost.boss.hp, 100 - hitIdx);
    assert.equal(bossGhost.hp, 100 - hitIdx);
    assert.equal(bossGhost.caught, false);
    assert.equal(getHudSnapshot(state).boss?.hp, 100 - hitIdx);

    // Step briefly between taps
    stepGame(state, 0.025, rng);
  }

  assert.equal(bossGhost.boss.hp, 1, 'After 99 valid taps Dev Boss must have exactly 1 HP left');
  assert.equal(bossGhost.caught, false);
  assert.equal(state.score, 0);

  // 100th valid tap defeats the Dev Ghost Boss!
  const finalBounds = getGhostVisualBounds(bossGhost, bossSpawn, state.swampMesh);
  const killRes = handlePointerTap(state, finalBounds.cx, finalBounds.hitCy, rng);
  assert.equal(killRes.hit, true);
  assert.equal(killRes.bossHit, true);
  assert.equal(killRes.bossDefeated, true);
  assert.equal(killRes.bossHp, 0);
  assert.equal(killRes.bossMaxHp, 100);
  assert.ok(killRes.pointsAwarded > 0, 'Level 20 Boss defeat must award score');
  assert.equal(bossGhost.caught, true);
  assert.equal(bossGhost.lifecycle, 'dying');
  assert.ok(state.bossDefeatTimer > 0);
  assert.equal(getHudSnapshot(state).bossDefeat?.level, 20);
  assert.equal(getHudSnapshot(state).bossDefeat?.nextLevel, null);

  const scoreAfterBoss = state.score;
  const xpAfterBoss = state.runXp;
  // Duplicate tap during Boss defeat must never double-score or double-award XP
  const dupTap = handlePointerTap(state, finalBounds.cx, finalBounds.hitCy, rng);
  assert.equal(dupTap.hit, false);
  assert.equal(state.score, scoreAfterBoss);
  assert.equal(state.runXp, xpAfterBoss);

  // Regular Level 1–20 release completes cleanly after Level 20 Dev Ghost Boss defeat
  const totalSteps = Math.ceil((BOSS_DEFEAT_BANNER_DURATION + 2.4) / 0.025);
  let sawEnded = false;
  for (let i = 0; i < totalSteps; i++) {
    const ev = stepGame(state, 0.025, rng);
    if (ev.endedRound) sawEnded = true;
  }

  assert.equal(sawEnded, true, 'Regular Level 20 Boss defeat must complete the Level 1–20 release');
  assert.equal(state.phase, 'gameover');
  assert.equal(state.gameOverReason, 'completed');
  assert.equal(state.level, 20);
  assert.equal(state.score, scoreAfterBoss, 'Score must be preserved on completion');
  assert.equal(state.runXp, xpAfterBoss, 'XP must be preserved on completion');
  assert.equal(isBossEncounterActive(state), false);
});

test('Level 20 DEV GHOST BOSS remains strictly inside playable swamp bounds on both desktop (1440x900) and mobile (390x844)', () => {
  const giantSpec = getReferenceGhostSpriteSpec('giant');
  assert.ok(giantSpec);

  for (const [vw, vh] of [[1440, 900], [390, 844]] as const) {
    const state = createInitialState(vw, vh);
    const rng = makeSeededRng(4242);
    startGame(state, rng, 20);
    const bossGhost = getActiveBoss(state)!;
    assert.ok(bossGhost && bossGhost.boss);
    bossGhost.boss.approachProgress = BOSS_ENGAGE_PROGRESS;

    for (let t = 0; t < 12; t += 0.25) {
      const proj = projectBossApproachPose(bossGhost.boss, vw, vh, t);
      const halfSpriteW =
        (150 * proj.worldScale * 1.36 * 1.06 * giantSpec.heightMultiplier * (giantSpec.naturalWidth / giantSpec.naturalHeight)) *
        0.5;
      assert.ok(
        proj.screenX - halfSpriteW >= -2,
        `${vw}x${vh} Dev Boss clipped left edge at t=${t}: left=${(proj.screenX - halfSpriteW).toFixed(1)}`
      );
      assert.ok(
        proj.screenX + halfSpriteW <= vw + 2,
        `${vw}x${vh} Dev Boss clipped right edge at t=${t}: right=${(proj.screenX + halfSpriteW).toFixed(1)} vs ${vw}`
      );
      assert.ok(proj.screenY > vh * state.swampHorizonRatio, `${vw}x${vh} Dev Boss must stay inside swamp`);
      assert.ok(proj.screenY <= vh, `${vw}x${vh} Dev Boss must stay above viewport bottom`);
    }
  }
});
