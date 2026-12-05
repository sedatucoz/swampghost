import test from 'node:test';
import assert from 'node:assert/strict';
import { getBossConfig } from './boss';
import { CHARACTER_REGISTRY, getCharacterDefinition } from './characters';
import {
  advanceAdminBossToLowerBoundary,
  BOSS_INTRO_DURATION,
  createInitialState,
  dismissNewGhostUnlock,
  EARLY_GHOST_INTRO_DURATION,
  finishRound,
  getGhostVisualBounds,
  getHudSnapshot,
  handlePointerTap,
  LEVEL_6_ALL_GHOSTS_DURATION,
  reviveFromGameOver,
  setSeenGhostIntros,
  spawnAdminRegularGhost,
  startGame,
  stepGame,
} from './engine';
import { getLevelConfig, resolveUnlockNotice } from './levels';
import {
  createGhostFacingBalancer,
  MAX_CONSECUTIVE_SAME_FACING,
  pickBalancedGhostMirrored,
} from './ghostFacing';
import {
  computeReferenceSpriteDrawRect,
  CORE_REFERENCE_GHOST_KINDS,
  REFERENCE_GHOST_SPRITES,
} from './referenceGhostSprites';
import type { GhostKind } from './types';

function makeSeededRng(seed = 1234567): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function advanceUntilVisibleGhost(
  state: ReturnType<typeof createInitialState>,
  rng: () => number
) {
  for (let i = 0; i < 240; i++) {
    stepGame(state, 0.04, rng);
    const live = state.ghosts.find(
      (g) => !g.caught && !g.ambient && g.lifecycle !== 'bubbling' && g.emergeProgress >= 0.45
    );
    if (live) return live;
  }
  return null;
}

test('1. Levels 1–5 show exact titles, humorous Turkish notifications, original ghost kinds, and exact requiredHits durability match', () => {
  const rng = makeSeededRng(101);
  const expected: Array<{
    level: 1 | 2 | 3 | 4 | 5;
    kind: GhostKind;
    hits: number;
    title: string;
    message: string;
  }> = [
    {
      level: 1,
      kind: 'normal',
      hits: 1,
      title: 'Seviye 1 – Normal Hayalet',
      message:
        'Normal Hayalet sahnede! Tek dokunuşla yok olur. Korkulacak bir şey yok… Şimdilik!',
    },
    {
      level: 2,
      kind: 'small',
      hits: 1,
      title: 'Seviye 2 – Küçük Hayalet',
      message:
        'Küçük Hayalet geldi! Tek dokunuş yeterli. Boyuna bakıp hafife almayın, yakalanınca hemen kaçar!',
    },
    {
      level: 3,
      kind: 'approacher',
      hits: 1,
      title: 'Seviye 3 – Hızlı Hayalet',
      message:
        'Hızlı Hayalet sahnede! Tek dokunuşla yok olur ama çok hızlı hareket eder. Gözünüzü dört açın, bu hayalet yerinde durmayı sevmiyor!',
    },
    {
      level: 4,
      kind: 'tall',
      hits: 2,
      title: 'Seviye 4 – Uzun Hayalet',
      message:
        'Uzun Hayalet geldi! Yok etmek için 2 dokunuş gerekiyor. Çok uzun olduğu için onu kaçırmak biraz zor… ama yine de dikkatli olun!',
    },
    {
      level: 5,
      kind: 'fat',
      hits: 3,
      title: 'Seviye 5 – Şişman Hayalet',
      message:
        'Şişman Hayalet sahnede! 3 dokunuşla yok olur. Biraz dayanıklı, belli ki hayalet mutfağını seviyor!',
    },
  ];

  const state = createInitialState(1280, 720, 0, 'normal');

  for (const spec of expected) {
    // Verify real gameplay durability matches specification 1:1
    assert.equal(getCharacterDefinition(spec.kind).requiredHits, spec.hits);
    assert.equal(CHARACTER_REGISTRY[spec.kind].requiredHits, spec.hits);

    startGame(state, rng, spec.level, 'normal');
    const snap = getHudSnapshot(state);
    assert.ok(snap.levelIntro, `Level ${spec.level} must show notification on first entry`);
    assert.equal(snap.levelIntro.variant, 'ghost_unlock');
    assert.equal(snap.levelIntro.ghostKind, spec.kind);
    assert.equal(snap.levelIntro.requiredHits, spec.hits);
    assert.equal(snap.levelIntro.title, spec.title);
    assert.equal(snap.levelIntro.message, spec.message);
    assert.equal(state.levelIntroTimer, EARLY_GHOST_INTRO_DURATION);
    assert.ok(
      EARLY_GHOST_INTRO_DURATION >= 2.0 && EARLY_GHOST_INTRO_DURATION <= 3.5,
      'Normal level notification duration should stay around 2-3 seconds'
    );

    // Gameplay must NEVER pause while notification is visible
    assert.equal(state.phase, 'playing');

    // Restarting a fresh run (even after seenGhostIntros was already saved) STILL shows the exact level notification cleanly
    startGame(state, rng, spec.level, 'normal');
    assert.equal(getHudSnapshot(state).levelIntro?.variant, 'ghost_unlock');
    assert.equal(getHudSnapshot(state).levelIntro?.title, spec.title);
  }
});

test('2. Level 6 shows "Seviye 6 – Tüm Hayaletler" with all 5 early ghosts; Levels 7, 8, and 9 show ZERO notifications', () => {
  const rng = makeSeededRng(202);
  const state = createInitialState(1280, 720, 0, 'normal');

  // First entry to Level 6
  startGame(state, rng, 6, 'normal');
  const snap6 = getHudSnapshot(state);
  assert.ok(snap6.levelIntro, 'Level 6 must show All Ghosts notification on first entry');
  assert.equal(snap6.levelIntro.variant, 'group_unlock');
  assert.equal(snap6.levelIntro.noticeKey, 'level-6-all-ghosts');
  assert.equal(snap6.levelIntro.level, 6);
  assert.equal(snap6.levelIntro.title, 'Seviye 6 – Tüm Hayaletler');
  assert.equal(
    snap6.levelIntro.message,
    'Artık bütün hayaletler sahnede! Küçüğünden hızlısına, uzunundan şişmanına… Hepsi bir arada! Parmaklarınızı ısıtın, işler karışıyor!'
  );
  assert.equal(state.levelIntroTimer, LEVEL_6_ALL_GHOSTS_DURATION);
  assert.equal(state.seenGhostIntros.level6, true);

  const kinds = (snap6.levelIntro.groupGhosts ?? []).map((g) => g.kind);
  assert.deepEqual(kinds, ['normal', 'small', 'approacher', 'tall', 'fat']);
  for (const item of snap6.levelIntro.groupGhosts ?? []) {
    assert.equal(item.requiredHits, getCharacterDefinition(item.kind).requiredHits);
  }

  // Restarting a new run at Level 6 still displays the Level 6 All Ghosts card (never blocked by saved localStorage flags)
  startGame(state, rng, 6, 'normal');
  assert.equal(getHudSnapshot(state).levelIntro?.variant, 'group_unlock');
  assert.equal(getHudSnapshot(state).levelIntro?.noticeKey, 'level-6-all-ghosts');

  // Levels 7, 8, and 9 MUST show ZERO notifications (neither level_start nor ghost_unlock)
  for (const silentLevel of [7, 8, 9] as const) {
    startGame(state, rng, silentLevel, 'normal');
    const snap = getHudSnapshot(state);
    assert.equal(
      snap.levelIntro,
      null,
      `Level ${silentLevel} must NOT show any level or ghost intro notification`
    );
    assert.equal(snap.newGhostUnlock, null);
    assert.equal(state.levelIntroTimer, 0);
    assert.equal(state.phase, 'playing');
  }
});

test('3. Level 10 shows special "BOSS! – Nadir Hayalet" intro with original sprite, 50 HP, 50 taps, and +1 escaped ghost attack rule', () => {
  const rng = makeSeededRng(303);
  const state = createInitialState(1280, 720, 0, 'normal');

  startGame(state, rng, 10, 'normal');
  const snap10 = getHudSnapshot(state);
  const bossCfg = getBossConfig(10);

  assert.equal(bossCfg.kind, 'rare');
  assert.equal(bossCfg.maxHp, 50);

  assert.ok(snap10.levelIntro);
  assert.equal(snap10.levelIntro.variant, 'boss_intro');
  assert.equal(snap10.levelIntro.level, 10);
  assert.equal(snap10.levelIntro.ghostKind, 'rare');
  assert.equal(snap10.levelIntro.title, 'BOSS! – Nadir Hayalet');
  assert.equal(
    snap10.levelIntro.message,
    'Büyük karşılaşma başladı! Nadir Hayalet tam 50 dokunuşta yok olur. Her saldırısı 1 hayaletin kaçması kadar tehlikelidir. Saldırılarını durdurun, yoksa kaçan hayalet sayınız artar. Bu sefer şaka yapmıyor!'
  );
  assert.equal(snap10.levelIntro.bossHp, 50);
  assert.equal(snap10.levelIntro.requiredHits, 50);
  assert.ok(snap10.levelIntro.bossAttackWarning?.includes('+1'));
  assert.equal(state.levelIntroTimer, BOSS_INTRO_DURATION);

  // Dismissing notification never alters Boss combat state
  dismissNewGhostUnlock(state);
  assert.equal(getHudSnapshot(state).levelIntro, null);
  assert.equal(state.phase, 'playing');
  assert.equal(getHudSnapshot(state).boss?.hp, 50);
});

test('4. Balanced two-way ghost mirror selector keeps ~50% normal / ~50% mirrored and enforces max streak <= 3', () => {
  const balancer = createGhostFacingBalancer();
  const rng = makeSeededRng(987654);

  let maxStreak = 0;
  let currentStreak = 0;
  let prev: boolean | null = null;
  const total = 1000;

  for (let i = 0; i < total; i++) {
    const mirrored = pickBalancedGhostMirrored(balancer, rng);
    if (prev === mirrored) {
      currentStreak += 1;
    } else {
      prev = mirrored;
      currentStreak = 1;
    }
    if (currentStreak > maxStreak) maxStreak = currentStreak;
  }

  const mirrorRatio = balancer.mirroredCount / total;
  assert.ok(
    mirrorRatio >= 0.45 && mirrorRatio <= 0.55,
    `Mirror ratio should stay balanced around 50% (got ${(mirrorRatio * 100).toFixed(1)}%)`
  );
  assert.ok(
    maxStreak <= MAX_CONSECUTIVE_SAME_FACING,
    `Max identical facing streak (${maxStreak}) must never exceed ${MAX_CONSECUTIVE_SAME_FACING}`
  );
  assert.equal(balancer.normalCount + balancer.mirroredCount, total);

  // Even under a maximally biased RNG (always 0.0 or always 0.999), hard streak guard forces variety
  const biasedBalancer = createGhostFacingBalancer();
  let biasedMaxStreak = 0;
  let biasedCur = 0;
  let biasedPrev: boolean | null = null;
  for (let i = 0; i < 60; i++) {
    const m = pickBalancedGhostMirrored(biasedBalancer, () => 0.01);
    if (biasedPrev === m) biasedCur += 1;
    else {
      biasedPrev = m;
      biasedCur = 1;
    }
    if (biasedCur > biasedMaxStreak) biasedMaxStreak = biasedCur;
  }
  assert.ok(biasedMaxStreak <= MAX_CONSECUTIVE_SAME_FACING);
  assert.ok(biasedBalancer.normalCount > 0 && biasedBalancer.mirroredCount > 0);
});

test('5. All regular ghost kinds & newly unlocked ghosts spawn with both normal and mirrored orientations; sprite mirror preserves exact aspect ratio & symmetric centerBiasX', () => {
  const rng = makeSeededRng(4444);
  const state = createInitialState(1280, 720, 0, 'normal');
  startGame(state, rng, 15, 'normal', true);

  const testKinds: GhostKind[] = [
    'normal',
    'small',
    'approacher',
    'tall',
    'fat',
    'scholar',
    'scary',
    'fiery',
    'prankster',
    'wealthy',
  ];

  let totalNormal = 0;
  let totalMirrored = 0;

  for (const kind of testKinds) {
    let sawNormal = false;
    let sawMirrored = false;
    for (let i = 0; i < 16; i++) {
      state.ghosts = [];
      state.spawnPoints = [];
      state.poolSurfaces = [];
      const spawned = spawnAdminRegularGhost(state, kind, rng);
      assert.ok(spawned, `Expected ${kind} to spawn`);
      assert.equal(typeof spawned.mirrored, 'boolean');
      if (spawned.mirrored) {
        sawMirrored = true;
        totalMirrored += 1;
      } else {
        sawNormal = true;
        totalNormal += 1;
      }
    }
    assert.ok(sawNormal && sawMirrored, `Kind '${kind}' must appear in both normal and mirrored facings`);
  }

  const ratio = totalMirrored / (totalNormal + totalMirrored);
  assert.ok(ratio >= 0.4 && ratio <= 0.6, `Overall spawned mirror ratio balanced (got ${ratio.toFixed(2)})`);

  // Verify every reference sprite rect preserves exact aspect ratio & symmetric centerBiasX when mirrored
  for (const kind of CORE_REFERENCE_GHOST_KINDS) {
    const spec = REFERENCE_GHOST_SPRITES[kind];
    const normalRect = computeReferenceSpriteDrawRect(spec, 500, 420, 180, 1, spec.naturalWidth, spec.naturalHeight, false);
    const mirrorRect = computeReferenceSpriteDrawRect(spec, 500, 420, 180, 1, spec.naturalWidth, spec.naturalHeight, true);

    assert.equal(mirrorRect.width, normalRect.width, `${kind} mirrored width must match original`);
    assert.equal(mirrorRect.height, normalRect.height, `${kind} mirrored height must match original`);
    assert.equal(mirrorRect.y, normalRect.y, `${kind} mirrored Y must match original`);
    assert.equal(mirrorRect.waterlineHalfW, normalRect.waterlineHalfW);

    // Center bias reflects symmetrically across baseX = 500
    const normalCenter = normalRect.x + normalRect.width * 0.5;
    const mirrorCenter = mirrorRect.x + mirrorRect.width * 0.5;
    assert.ok(
      Math.abs(normalCenter - 500 + (mirrorCenter - 500)) < 1e-6,
      `${kind} mirrored centerBiasX must reflect symmetrically around baseX`
    );
  }
});

test('6. Mirror orientation NEVER changes tap hitbox, movement speed, durability, scoring, or EXP', () => {
  const rngA = makeSeededRng(777);
  const rngB = makeSeededRng(777);

  const stateNormal = createInitialState(1280, 720, 0, 'normal');
  const stateMirror = createInitialState(1280, 720, 0, 'normal');
  startGame(stateNormal, rngA, 4, 'normal');
  startGame(stateMirror, rngB, 4, 'normal');

  const gNormal = advanceUntilVisibleGhost(stateNormal, rngA);
  const gMirror = advanceUntilVisibleGhost(stateMirror, rngB);
  assert.ok(gNormal && gMirror);

  // Force opposite mirror flags on identical ghost twins
  gNormal.mirrored = false;
  gMirror.mirrored = true;

  // Step both forward identically and confirm position, emergeProgress, speed, and hitbox stay 100% identical
  for (let i = 0; i < 15; i++) {
    stepGame(stateNormal, 0.04, rngA);
    stepGame(stateMirror, 0.04, rngB);
  }

  const spawnN = stateNormal.spawnPoints.find((sp) => sp.id === gNormal.spawnId)!;
  const spawnM = stateMirror.spawnPoints.find((sp) => sp.id === gMirror.spawnId)!;
  const boundsN = getGhostVisualBounds(gNormal, spawnN, stateNormal.swampMesh);
  const boundsM = getGhostVisualBounds(gMirror, spawnM, stateMirror.swampMesh);

  assert.equal(gMirror.speedMultiplier, gNormal.speedMultiplier);
  assert.equal(gMirror.hp, gNormal.hp);
  assert.equal(gMirror.maxHp, gNormal.maxHp);
  assert.equal(boundsM.cx, boundsN.cx);
  assert.equal(boundsM.hitCy, boundsN.hitCy);
  assert.equal(boundsM.hitRx, boundsN.hitRx);
  assert.equal(boundsM.hitRy, boundsN.hitRy);

  // Tapping mirrored ghost at exact center catches it with identical hits, score, and EXP
  for (let hit = 0; hit < gMirror.maxHp; hit++) {
    const bN = getGhostVisualBounds(gNormal, spawnN, stateNormal.swampMesh);
    const bM = getGhostVisualBounds(gMirror, spawnM, stateMirror.swampMesh);
    const resN = handlePointerTap(stateNormal, bN.cx, bN.hitCy, rngA);
    const resM = handlePointerTap(stateMirror, bM.cx, bM.hitCy, rngB);
    stateNormal.hitstopTimer = 0;
    stateMirror.hitstopTimer = 0;
    assert.equal(resM.hit, resN.hit);
    assert.equal(resM.pointsAwarded, resN.pointsAwarded);
    assert.equal(resM.xpAwarded, resN.xpAwarded);
  }

  assert.equal(stateMirror.score, stateNormal.score);
  assert.equal(stateMirror.runXp, stateNormal.runXp);
  assert.equal(stateMirror.streak, stateNormal.streak);
});

test('7. Level 10 Boss: each attack increments shared missedCount by strictly +1, grants 0 EXP, resets combo, and uses existing Game Over', () => {
  const rng = makeSeededRng(1010);
  const state = createInitialState(1280, 720, 0, 'master');
  startGame(state, rng, 10, 'master', true);

  // Pre-seed streak and runXp to prove Boss attack resets combo and adds 0 EXP
  state.streak = 12;
  state.runXp = 500;
  const bossGhost = state.ghosts.find((g) => g.isBoss && g.boss);
  assert.ok(bossGhost && bossGhost.boss);
  assert.equal(bossGhost.boss.maxHp, 50);

  // Force Boss into windup and step fine 0.02s ticks through an ENTIRE strike + recover cycle
  assert.equal(advanceAdminBossToLowerBoundary(state), true);
  let attacksReported = 0;
  for (let step = 0; step < 90; step++) {
    const ev = stepGame(state, 0.02, rng);
    if (ev.bossAttacked) attacksReported += 1;
    if (bossGhost.boss.attackPhase === 'idle') break;
  }

  assert.equal(attacksReported, 1, 'Multi-frame strike animation must count strictly ONCE');
  assert.equal(state.missedCount, 1, 'Single Boss attack must increment shared missedCount by exact 1');
  assert.equal(state.streak, 0, 'Boss attack must reset combo streak');
  assert.equal(state.runXp, 500, 'Boss attack must grant 0 EXP');
  assert.equal(bossGhost.boss.hp, 50, 'Boss attack must NOT change Boss HP');

  // Verify reaching final life's escaped-ghost quota triggers existing Game Over cleanly
  state.lives = 1;
  state.missedCount = state.maxEscapedGhosts - 1; // 9 / 10 on Usta
  assert.equal(advanceAdminBossToLowerBoundary(state), true);
  for (let step = 0; step < 90; step++) {
    stepGame(state, 0.02, rng);
    if (state.phase === 'gameover') break;
  }
  assert.equal(state.phase, 'gameover');
  assert.equal(state.gameOverReason, 'escaped_limit');
});

test('8. Continuous real gameplay progression Level 1->2->3->4->5->6->7->8->9->10 triggers exact notifications even with pre-existing saved seenGhostIntros, handles revive/restart cleanly, and aligns resolveUnlockNotice', () => {
  const rng = makeSeededRng(2026);
  const state = createInitialState(1280, 720, 0, 'normal');

  // Simulate returning player whose localStorage ALREADY marked every intro as seen in a previous session
  setSeenGhostIntros(state, {
    normal: true,
    small: true,
    approacher: true,
    tall: true,
    fat: true,
    level6: true,
    scholar: true,
    scary: true,
    fiery: true,
    prankster: true,
    wealthy: true,
    group11: true,
  });

  // Verify resolveUnlockNotice & getLevelConfig().unlockNotice agree with the exact Level 1-10 rules
  assert.equal(resolveUnlockNotice(1), 'Seviye 1 – Normal Hayalet');
  assert.equal(getLevelConfig(2).unlockNotice, 'Seviye 2 – Küçük Hayalet');
  assert.equal(getLevelConfig(3).unlockNotice, 'Seviye 3 – Hızlı Hayalet');
  assert.equal(getLevelConfig(4).unlockNotice, 'Seviye 4 – Uzun Hayalet');
  assert.equal(getLevelConfig(5).unlockNotice, 'Seviye 5 – Şişman Hayalet');
  assert.equal(getLevelConfig(6).unlockNotice, 'Seviye 6 – Tüm Hayaletler');
  assert.equal(getLevelConfig(7).unlockNotice, null);
  assert.equal(getLevelConfig(8).unlockNotice, null);
  assert.equal(getLevelConfig(9).unlockNotice, null);
  assert.equal(getLevelConfig(10).unlockNotice, 'BOSS! – Nadir Hayalet');

  // Helper: advance one level via REAL ghost catch (handlePointerTap -> advanceToNextLevel)
  const advanceOneLevelByRealCatch = (expectedNextLevel: number) => {
    // Finish any active level transition window so tapping is enabled
    while (state.levelTransitionTimer > 0) {
      stepGame(state, 0.04, rng);
    }
    // Position levelXp 1 EXP below the exact threshold so the next genuine ghost catch levels up cleanly
    state.levelXp = Math.max(0, state.levelRequiredXp - 1);
    const live = advanceUntilVisibleGhost(state, rng);
    assert.ok(live, `Expected a tappable ghost to spawn before advancing to Level ${expectedNextLevel}`);
    const sp = state.spawnPoints.find((s) => s.id === live.spawnId)!;
    let tapRes = null;
    for (let hit = 0; hit < live.maxHp + 1; hit++) {
      const b = getGhostVisualBounds(live, sp, state.swampMesh);
      tapRes = handlePointerTap(state, b.cx, b.hitCy, rng);
      state.hitstopTimer = 0;
      if (tapRes.leveledUpTo === expectedNextLevel) break;
    }
    assert.equal(
      state.level,
      expectedNextLevel,
      `Real ghost catch must advance level to ${expectedNextLevel}`
    );
  };

  // Start real run at Level 1
  startGame(state, rng, 1, 'normal', false);
  const seenIds = new Set<number>();

  const assertNotice = (
    level: number,
    expectedKey: string | null,
    expectedVariant: string | null,
    expectedTitle?: string
  ) => {
    const snap = getHudSnapshot(state);
    assert.equal(snap.level, level);
    if (expectedKey === null) {
      assert.equal(snap.levelIntro, null, `Level ${level} must have ZERO notification`);
      assert.equal(state.levelIntroTimer, 0);
      return;
    }
    assert.ok(snap.levelIntro, `Level ${level} must trigger notification ${expectedKey}`);
    assert.equal(snap.levelIntro.noticeKey, expectedKey);
    assert.equal(snap.levelIntro.variant, expectedVariant);
    assert.equal(snap.levelIntro.level, level);
    if (expectedTitle) {
      assert.equal(snap.levelIntro.title, expectedTitle);
    }
    assert.ok(
      !seenIds.has(snap.levelIntro.id),
      `Level ${level} notification ID must be strictly unique`
    );
    seenIds.add(snap.levelIntro.id);
    assert.equal(state.shownLevelNoticesInRun[level], true);
  };

  // Level 1 -> Level 2 -> ... -> Level 10
  assertNotice(1, 'level-1-normal', 'ghost_unlock', 'Seviye 1 – Normal Hayalet');
  advanceOneLevelByRealCatch(2);
  assertNotice(2, 'level-2-small', 'ghost_unlock', 'Seviye 2 – Küçük Hayalet');
  advanceOneLevelByRealCatch(3);
  assertNotice(3, 'level-3-fast', 'ghost_unlock', 'Seviye 3 – Hızlı Hayalet');
  advanceOneLevelByRealCatch(4);
  assertNotice(4, 'level-4-long', 'ghost_unlock', 'Seviye 4 – Uzun Hayalet');

  // Verify Game Over + Revive on Level 4 clears active banner, does NOT repeat Level 4 banner, and still allows Level 5 banner!
  finishRound(state, 'escaped_limit');
  assert.equal(getHudSnapshot(state).levelIntro, null, 'Game Over must clear active levelIntro');
  assert.equal(reviveFromGameOver(state, 'ad', false), true);
  assert.equal(getHudSnapshot(state).levelIntro, null, 'Revive on Level 4 must NOT duplicate Level 4 banner');
  assert.equal(state.shownLevelNoticesInRun[4], true);

  advanceOneLevelByRealCatch(5);
  assertNotice(5, 'level-5-fat', 'ghost_unlock', 'Seviye 5 – Şişman Hayalet');
  advanceOneLevelByRealCatch(6);
  assertNotice(6, 'level-6-all-ghosts', 'group_unlock', 'Seviye 6 – Tüm Hayaletler');
  advanceOneLevelByRealCatch(7);
  assertNotice(7, null, null);
  advanceOneLevelByRealCatch(8);
  assertNotice(8, null, null);
  advanceOneLevelByRealCatch(9);
  assertNotice(9, null, null);
  advanceOneLevelByRealCatch(10);
  assertNotice(10, 'level-10-boss-rare', 'boss_intro', 'BOSS! – Nadir Hayalet');
  assert.equal(getHudSnapshot(state).levelIntro?.bossHp, 50);
  assert.equal(getHudSnapshot(state).levelIntro?.requiredHits, 50);

  // Let Level 10 transition finish & Boss spawn — Boss intro must NOT be overwritten
  for (let i = 0; i < 32; i++) {
    stepGame(state, 0.04, rng);
  }
  const duringBossSpawn = getHudSnapshot(state);
  assert.equal(duringBossSpawn.levelIntro?.noticeKey, 'level-10-boss-rare');
  assert.equal(duringBossSpawn.levelIntro?.variant, 'boss_intro');
  assert.ok(duringBossSpawn.boss, 'Level 10 Boss should be active while Boss intro is displayed');

  // Restarting a fresh game resets shownLevelNoticesInRun and cleanly displays Level 1 again
  startGame(state, rng, 1, 'normal', false);
  assertNotice(1, 'level-1-normal', 'ghost_unlock', 'Seviye 1 – Normal Hayalet');
});

