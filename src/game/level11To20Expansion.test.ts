import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHARACTER_REGISTRY,
  defaultCharacterManager,
  FIRST_GROUP_GHOST_KINDS,
  SECOND_GROUP_GHOST_KINDS,
} from './characters';
import {
  createInitialState,
  getGhostVisualBounds,
  handlePointerTap,
  setDefeatedBosses,
  setSeenGhostIntros,
  spawnBossForLevel,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import { getLevel11To20SceneryLayout } from './level11To20Scenery';
import { getLevel1To10SceneryLayout } from './levelScenery';
import { getLevelConfig, resolveUnlockNotice } from './levels';
import {
  calculateGhostCatchRewards,
  calculateGhostExpGain,
  GHOST_BASE_XP,
  rollWealthyGhostCoins,
  WEALTHY_GHOST_COIN_MAX,
  WEALTHY_GHOST_COIN_MIN,
} from './rewards';
import type { GhostKind } from './types';

function makeSeededRng(seedStart = 123456789): () => number {
  let s = seedStart >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function advanceFrames(
  state: ReturnType<typeof createInitialState>,
  seconds: number,
  rng: () => number = makeSeededRng(42)
): void {
  const step = 0.04;
  const count = Math.ceil(seconds / step);
  for (let i = 0; i < count; i++) {
    stepGame(state, step, rng);
  }
}

test('1-2. Level 1-9 spawn pools and Level 10 Boss remain 100% preserved', () => {
  const rng = makeSeededRng(101);
  const expectedByLevel: Record<number, GhostKind[]> = {
    1: ['normal'],
    2: ['normal', 'small'],
    3: ['normal', 'small', 'approacher'],
    4: ['normal', 'small', 'approacher', 'tall'],
    5: ['normal', 'small', 'approacher', 'tall', 'fat'],
    6: ['normal', 'small', 'approacher', 'tall', 'fat'],
    7: ['normal', 'small', 'approacher', 'tall', 'fat'],
    8: ['normal', 'small', 'approacher', 'tall', 'fat'],
    9: ['normal', 'small', 'approacher', 'tall', 'fat'],
  };

  for (let level = 1; level <= 9; level++) {
    const unlocked = defaultCharacterManager.getUnlockedCharacters(level).map((c) => c.kind);
    assert.deepEqual(
      [...unlocked].sort(),
      [...expectedByLevel[level]].sort(),
      `Level ${level} unlocked roster must match exact Level 1-9 rules`
    );

    const state = createInitialState(430, 900, 0, 'normal');
    startGame(state, rng, level, 'normal', true);
    const seen = new Set<GhostKind>();
    for (let i = 0; i < 80; i++) {
      state.ghosts = [];
      const g = spawnRandomGhost(state, rng, false);
      assert.ok(g, `Level ${level} should spawn a ghost`);
      seen.add(g.kind);
      assert.ok(
        FIRST_GROUP_GHOST_KINDS.includes(g.kind),
        `Level ${level} must never spawn non-first-group ghost ${g.kind}`
      );
      assert.ok(
        expectedByLevel[level].includes(g.kind),
        `Level ${level} spawned unexpected ghost ${g.kind}`
      );
    }
    if (level === 1) {
      assert.deepEqual([...seen], ['normal']);
    }
  }

  // Level 10 Rare Ghost Boss preserved
  const state10 = createInitialState(430, 900, 0, 'normal');
  startGame(state10, rng, 10, 'normal', true);
  assert.equal(state10.levelIntroInfo?.noticeKey, 'level-10-boss-rare');
  assert.equal(state10.levelIntroInfo?.bossHp, 50);
  const boss = spawnBossForLevel(state10, rng);
  assert.equal(boss.kind, 'rare');
  assert.equal(boss.boss?.maxHp, 50);
});

test('3-9. Level 11-19 strictly isolate Second Ghost Group and keep Dev Ghost Boss-only', () => {
  const rng = makeSeededRng(2026);
  const expectedPools: Record<number, GhostKind[]> = {
    11: ['scholar'],
    12: ['scholar', 'scary'],
    13: ['scholar', 'scary', 'fiery'],
    14: ['scholar', 'scary', 'fiery', 'prankster'],
    15: ['scholar', 'scary', 'fiery', 'prankster', 'wealthy'],
    16: ['scholar', 'scary', 'fiery', 'prankster', 'wealthy'],
    17: ['scholar', 'scary', 'fiery', 'prankster', 'wealthy'],
    18: ['scholar', 'scary', 'fiery', 'prankster', 'wealthy'],
    19: ['scholar', 'scary', 'fiery', 'prankster', 'wealthy'],
  };

  for (let level = 11; level <= 19; level++) {
    // Even if previous Bosses are marked defeated, Level 11-19 must ONLY spawn the isolated Second Group!
    const weightOpts = {
      devBossDefeated: true,
      defeatedBosses: { rare: true, giant: true, angry_boss: true, poison_balloon: true, swamp_monster: false },
    };
    const unlocked = defaultCharacterManager.getUnlockedCharacters(level, weightOpts).map((c) => c.kind);
    assert.deepEqual(
      [...unlocked].sort(),
      [...expectedPools[level]].sort(),
      `Level ${level} unlocked characters must be strictly isolated to Second Group`
    );

    const state = createInitialState(430, 900, 0, 'normal');
    setDefeatedBosses(state, weightOpts.defeatedBosses);
    startGame(state, rng, level, 'normal', true);

    const spawned = new Set<GhostKind>();
    const draws = level === 11 ? 150 : 350;
    for (let i = 0; i < draws; i++) {
      state.ghosts = [];
      const g = spawnRandomGhost(state, rng, false);
      assert.ok(g, `Level ${level} spawn #${i} must succeed`);
      spawned.add(g.kind);
      assert.ok(
        !FIRST_GROUP_GHOST_KINDS.includes(g.kind),
        `Level ${level} leaked first-group ghost "${g.kind}"`
      );
      assert.ok(
        expectedPools[level].includes(g.kind),
        `Level ${level} spawned unexpected ghost "${g.kind}" outside [${expectedPools[level].join(', ')}]`
      );
      assert.notEqual(g.kind, 'giant', `Dev Ghost must NEVER spawn normally on Level ${level}`);
      assert.notEqual(g.kind, 'rare', `Rare Ghost must NEVER spawn normally on Level ${level}`);
    }

    // Confirm EVERY unlocked ghost in the level's pool genuinely appears
    for (const kind of expectedPools[level]) {
      assert.ok(
        spawned.has(kind),
        `Level ${level} expected "${kind}" to appear in real spawns, saw [${[...spawned].join(', ')}]`
      );
    }
  }

  // Test #9: Dev Ghost is strictly Boss-only across ALL levels 1..50
  assert.equal(CHARACTER_REGISTRY.giant.bossOnly, true);
  for (let level = 1; level <= 50; level++) {
    const eligible = defaultCharacterManager.isEligibleRegularCharacter('giant', level, {
      devBossDefeated: true,
      defeatedBosses: { giant: true },
    });
    assert.equal(eligible, false, `Dev Ghost must never be regular-eligible on Level ${level}`);
  }
});

test('10-12. Level 11-15 intros, silent Level 16-19, and Level 20 Boss intro fire reliably even for returning players', () => {
  const rng = makeSeededRng(777);
  const state = createInitialState(430, 900, 0, 'normal');
  // Returning player: ALL persisted seenGhostIntros already true!
  setSeenGhostIntros(state, {
    normal: true,
    small: true,
    approacher: true,
    tall: true,
    fat: true,
    scholar: true,
    scary: true,
    fiery: true,
    prankster: true,
    wealthy: true,
    level6: true,
    group11: true,
  });

  const expectedIntros: Record<
    number,
    { noticeKey: string; title: string; messageSubstring: string; requiredHits: number }
  > = {
    11: {
      noticeKey: 'level-11-scholar',
      title: 'Seviye 11 – Bilgin Hayalet',
      messageSubstring: 'Bilgin Hayalet sahnede! Normal hayaletlerden daha fazla EXP kazandırır.',
      requiredHits: CHARACTER_REGISTRY.scholar.requiredHits,
    },
    12: {
      noticeKey: 'level-12-scary',
      title: 'Seviye 12 – Korkunç Hayalet',
      messageSubstring: 'Korkunç Hayalet ortaya çıktı! İki dokunuşta yok olur.',
      requiredHits: 2,
    },
    13: {
      noticeKey: 'level-13-fiery',
      title: 'Seviye 13 – Ateşli Hayalet',
      messageSubstring: 'Ateşli Hayalet geldi! İlk dokunuşta yakalanmaz; sağa veya sola kaçmaya çalışır.',
      requiredHits: 2,
    },
    14: {
      noticeKey: 'level-14-prankster',
      title: 'Seviye 14 – Şakacı Hayalet',
      messageSubstring: 'Şakacı Hayalet geldi! İlk ortaya çıktığında size küçük bir oyun oynar',
      requiredHits: 1,
    },
    15: {
      noticeKey: 'level-15-wealthy',
      title: 'Seviye 15 – Zengin Hayalet',
      messageSubstring: 'Zengin Hayalet sahnede! Yakalamayı başarırsanız size 1 ile 4 arasında coin bırakabilir.',
      requiredHits: 1,
    },
  };

  for (const lvl of [11, 12, 13, 14, 15] as const) {
    startGame(state, rng, lvl, 'normal', true);
    assert.ok(state.levelIntroInfo, `Level ${lvl} must show intro notice`);
    assert.equal(state.levelIntroInfo.noticeKey, expectedIntros[lvl].noticeKey);
    assert.equal(state.levelIntroInfo.title, expectedIntros[lvl].title);
    assert.ok(
      state.levelIntroInfo.message.includes(expectedIntros[lvl].messageSubstring),
      `Level ${lvl} message mismatch: ${state.levelIntroInfo.message}`
    );
    assert.equal(state.levelIntroInfo.requiredHits, expectedIntros[lvl].requiredHits);
    assert.equal(resolveUnlockNotice(lvl), expectedIntros[lvl].title);
  }

  // Levels 16–19: strictly ZERO notifications
  for (const lvl of [16, 17, 18, 19] as const) {
    startGame(state, rng, lvl, 'normal', true);
    assert.equal(state.levelIntroInfo, null, `Level ${lvl} must NOT show any notification`);
    assert.equal(resolveUnlockNotice(lvl), null, `resolveUnlockNotice(${lvl}) must be null`);
  }

  // Level 20: Dev Hayalet Boss intro with 100 HP & 100 taps
  startGame(state, rng, 20, 'normal', true);
  assert.ok(state.levelIntroInfo, 'Level 20 must show Boss intro');
  assert.equal(state.levelIntroInfo.noticeKey, 'level-20-boss-giant');
  assert.equal(state.levelIntroInfo.title, 'BOSS! – Dev Hayalet');
  assert.equal(state.levelIntroInfo.ghostKind, 'giant');
  assert.equal(state.levelIntroInfo.bossHp, 100);
  assert.equal(state.levelIntroInfo.requiredHits, 100);
  assert.ok(state.levelIntroInfo.bossAttackWarning?.includes('+1'));
  assert.equal(resolveUnlockNotice(20), 'BOSS! – Dev Hayalet');
});

test('13. Bilgin Hayalet grants strictly higher EXP once per catch with combo & difficulty multipliers', () => {
  assert.ok(
    GHOST_BASE_XP.scholar > GHOST_BASE_XP.normal,
    `Bilgin base XP (${GHOST_BASE_XP.scholar}) must exceed Normal (${GHOST_BASE_XP.normal})`
  );
  const normalExp = calculateGhostExpGain('normal', 'hard', 5);
  const scholarExp = calculateGhostExpGain('scholar', 'hard', 5);
  assert.ok(scholarExp.earnedXp > normalExp.earnedXp);

  const rng = makeSeededRng(333);
  const state = createInitialState(430, 900, 0, 'normal');
  startGame(state, rng, 11, 'normal', true);
  state.ghosts = [];
  const g = spawnRandomGhost(state, rng, false, 'scholar')!;
  advanceFrames(state, 2.1, rng);
  const sp = state.spawnPoints.find((s) => s.id === g.spawnId)!;
  const bounds = getGhostVisualBounds(g, sp, state.swampMesh);

  const tap1 = handlePointerTap(state, bounds.cx, bounds.hitCy, rng);
  assert.equal(tap1.hit, true);
  assert.equal(tap1.xpAwarded, calculateGhostExpGain('scholar', 'normal', 1).earnedXp);
  const xpAfterCatch = state.runXp;

  // Tapping again while dying must NEVER double-award EXP
  const tapAgain = handlePointerTap(state, bounds.cx, bounds.hitCy, rng);
  assert.equal(tapAgain.hit, false);
  assert.equal(state.runXp, xpAfterCatch);
});

test('14. Korkunç Hayalet requires 2 taps: tap 1 attacks without unfair penalty, tap 2 catches', () => {
  const rng = makeSeededRng(444);
  const state = createInitialState(430, 900, 0, 'normal');
  startGame(state, rng, 12, 'normal', true);
  state.streak = 6;
  state.ghosts = [];
  const g = spawnRandomGhost(state, rng, false, 'scary')!;
  assert.equal(g.maxHp, 2);
  advanceFrames(state, 2.1, rng);

  const sp = state.spawnPoints.find((s) => s.id === g.spawnId)!;
  const b1 = getGhostVisualBounds(g, sp, state.swampMesh);
  const missedBefore = state.missedCount;
  const livesBefore = state.lives;
  const xpBefore = state.runXp;

  // Tap 1: attacks, does NOT die, no unfair miss/life/combo penalty, no XP yet
  const t1 = handlePointerTap(state, b1.cx, b1.hitCy, rng);
  assert.equal(t1.hit, true);
  assert.equal(t1.partialHit, true);
  assert.equal(t1.scaryAttack, true);
  assert.equal(g.caught, false);
  assert.equal(g.hp, 1);
  assert.ok((g.attackTimer ?? 0) > 0, 'Attack animation timer must activate on Tap 1');
  assert.equal(state.missedCount, missedBefore);
  assert.equal(state.lives, livesBefore);
  assert.equal(state.streak, 6);
  assert.equal(state.runXp, xpBefore);

  // Tap 2: catches cleanly and awards EXP/score/combo once
  advanceFrames(state, 0.2, rng);
  const b2 = getGhostVisualBounds(g, sp, state.swampMesh);
  const t2 = handlePointerTap(state, b2.cx, b2.hitCy, rng);
  assert.equal(t2.hit, true);
  assert.equal(t2.partialHit, undefined);
  assert.equal(g.caught, true);
  assert.ok((t2.xpAwarded ?? 0) > 0);
  assert.equal(state.streak, 7);
});

test('15. Ateşli Hayalet dodges randomly left/right on Tap 1 inside screen bounds and catches on Tap 2 after escape', () => {
  const seenDirs = new Set<-1 | 1>();

  for (let trial = 0; trial < 20; trial++) {
    const rng = makeSeededRng(5000 + trial * 97);
    const state = createInitialState(430, 900, 0, 'normal');
    startGame(state, rng, 13, 'normal', true);
    state.ghosts = [];
    state.spawnCooldown = 99;
    const g = spawnRandomGhost(state, rng, false, 'fiery', undefined, { forcedNx: 0.5 })!;
    assert.equal(g.maxHp, 2);
    advanceFrames(state, 1.9, rng);

    const sp = state.spawnPoints.find((s) => s.id === g.spawnId)!;
    const b1 = getGhostVisualBounds(g, sp, state.swampMesh);
    const startX = b1.cx;

    // Tap 1: triggers lateral escape, does NOT die, awards 0 XP/score/combo
    const t1 = handlePointerTap(state, b1.cx, b1.hitCy, rng);
    assert.equal(t1.hit, true);
    assert.equal(t1.partialHit, true);
    assert.equal(t1.fieryDodge, true);
    assert.ok(t1.fieryDodgeDir === -1 || t1.fieryDodgeDir === 1);
    seenDirs.add(t1.fieryDodgeDir!);
    assert.equal(g.caught, false);
    assert.equal(g.hp, 1);
    assert.equal(t1.xpAwarded, 0);
    assert.equal(t1.pointsAwarded, 0);
    assert.equal(state.streak, 0);

    // Mid-dash tap must NOT prematurely kill before escape finishes
    advanceFrames(state, 0.08, rng);
    const bMid = getGhostVisualBounds(g, sp, state.swampMesh);
    const tMid = handlePointerTap(state, bMid.cx, bMid.hitCy, rng);
    assert.equal(tMid.hit, false);
    assert.equal(g.caught, false);

    // Complete dash animation (~0.26s) and verify live position moved in chosen direction & stayed in-bounds
    advanceFrames(state, 0.28, rng);
    const b2 = getGhostVisualBounds(g, sp, state.swampMesh);
    const movedDx = b2.cx - startX;
    assert.ok(
      Math.abs(movedDx) >= 40,
      `Ateşli Hayalet must visibly escape horizontally (moved ${movedDx.toFixed(1)}px)`
    );
    assert.equal(Math.sign(movedDx), t1.fieryDodgeDir);
    assert.ok(b2.cx >= 40 && b2.cx <= state.width - 40, `Must remain inside screen bounds (cx=${b2.cx})`);

    // Tap 2 at new live hitbox catches cleanly and awards EXP/score/combo strictly once
    const t2 = handlePointerTap(state, b2.cx, b2.hitCy, rng);
    assert.equal(t2.hit, true);
    assert.equal(g.caught, true);
    assert.ok((t2.xpAwarded ?? 0) > 0);
    assert.ok(t2.pointsAwarded > 0);
    assert.equal(state.streak, 1);
  }

  assert.ok(seenDirs.has(-1) && seenDirs.has(1), 'Random escape must choose both left (-1) and right (+1)');
});

test('16. Şakacı Hayalet preserves stage-1 prank fakeout without counting as miss or breaking combo', () => {
  const rng = makeSeededRng(666);
  const state = createInitialState(430, 900, 0, 'normal');
  startGame(state, rng, 14, 'normal', true);
  state.streak = 8;
  state.ghosts = [];
  state.spawnCooldown = 99;

  const g = spawnRandomGhost(state, rng, false, 'prankster')!;
  assert.equal(g.prankStage, 'first_rise');
  // Step into stage-1 tease before automatic fakeout finishes
  advanceFrames(state, 1.15, rng);
  assert.ok(
    g.prankStage === 'first_rise' || g.prankStage === 'first_tease',
    `Expected stage-1 prank, got ${g.prankStage}`
  );
  const sp = state.spawnPoints.find((s) => s.id === g.spawnId)!;
  const b1 = getGhostVisualBounds(g, sp, state.swampMesh);

  // Tap during stage-1 prank -> triggers fake_sink, zero miss penalty, combo preserved
  const t1 = handlePointerTap(state, b1.cx, b1.hitCy, rng);
  assert.equal(t1.prankFakeout, true);
  assert.equal(g.prankStage, 'fake_sink');
  assert.equal(state.missedCount, 0);
  assert.equal(state.streak, 8);

  // Let it finish fake_sink and re-emerge in stage-2 real form
  advanceFrames(state, 2.3, rng);
  assert.equal(g.prankStage, 'real');
  assert.equal(state.missedCount, 0);
  assert.equal(state.streak, 8);

  const b2 = getGhostVisualBounds(g, sp, state.swampMesh);
  const t2 = handlePointerTap(state, b2.cx, b2.hitCy, rng);
  assert.equal(t2.hit, true);
  assert.equal(g.caught, true);
  assert.equal(state.streak, 9);
});

test('17. Zengin Hayalet awards weighted 1-4 coins strictly decreasing in probability once per catch', () => {
  assert.equal(WEALTHY_GHOST_COIN_MIN, 1);
  assert.equal(WEALTHY_GHOST_COIN_MAX, 4);

  const rng = makeSeededRng(7777);
  const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const N = 20000;
  for (let i = 0; i < N; i++) {
    const c = rollWealthyGhostCoins(rng);
    assert.ok(c >= 1 && c <= 4 && Number.isInteger(c), `Coin reward out of 1..4: ${c}`);
    counts[c] += 1;
  }

  assert.ok(counts[1] > counts[2], `1 coin (${counts[1]}) must be more common than 2 (${counts[2]})`);
  assert.ok(counts[2] > counts[3], `2 coins (${counts[2]}) must be more common than 3 (${counts[3]})`);
  assert.ok(counts[3] > counts[4], `3 coins (${counts[3]}) must be more common than 4 (${counts[4]})`);
  assert.ok(counts[4] > 0, '4 coins must still be achievable');

  // Verify calculateGhostCatchRewards & real engine capture award coins strictly once
  const reward = calculateGhostCatchRewards('wealthy', () => 0.99, 'normal', 2);
  assert.equal(reward.coins, 4);

  const state = createInitialState(430, 900, 0, 'normal');
  startGame(state, rng, 15, 'normal', true);
  state.ghosts = [];
  const g = spawnRandomGhost(state, rng, false, 'wealthy')!;
  advanceFrames(state, 2.0, rng);
  const sp = state.spawnPoints.find((s) => s.id === g.spawnId)!;
  const b = getGhostVisualBounds(g, sp, state.swampMesh);
  const tap = handlePointerTap(state, b.cx, b.hitCy, () => 0.9);
  assert.equal(tap.hit, true);
  assert.equal(tap.coinsAwarded, 2);
  assert.equal(state.runCoins, 2);

  // Repeated tap on dying ghost must never double-award coins
  handlePointerTap(state, b.cx, b.hitCy, () => 0.9);
  assert.equal(state.runCoins, 2);
});

test('18. Level 20 Dev Hayalet Boss: exact 100 HP, 100 taps, no passive decay, +1 attack counter, 0 EXP on attack', () => {
  const rng = makeSeededRng(2020);
  const state = createInitialState(430, 900, 0, 'normal');
  startGame(state, rng, 20, 'normal', true);
  const boss =
    state.ghosts.find((g) => g.isBoss && g.boss) ?? spawnBossForLevel(state, rng);
  assert.equal(boss.kind, 'giant');
  assert.equal(boss.boss?.hp, 100);
  assert.equal(boss.boss?.maxHp, 100);

  // Passive time passage NEVER decreases Boss HP
  advanceFrames(state, 4.0, rng);
  assert.equal(boss.boss?.hp, 100);

  // Step until Boss completes exactly 1 foreground strike attack
  state.streak = 5;
  const xpBeforeAttack = state.runXp;
  let observedAttack = false;
  for (let i = 0; i < 600; i++) {
    const ev = stepGame(state, 0.04, rng);
    if (ev.bossAttacked) {
      observedAttack = true;
      break;
    }
  }
  assert.equal(observedAttack, true, 'Boss must execute foreground attack');
  assert.equal(state.missedCount, 1, 'One Boss attack must increment missedCount by exact 1');
  assert.equal(boss.boss?.attackCount, 1);
  assert.equal(state.runXp, xpBeforeAttack, 'Boss attack must NOT grant EXP');
  assert.equal(state.streak, 0, 'Boss attack must NOT grant combo');

  // Ensure remaining strike frames do not double-count the same attack
  advanceFrames(state, 0.5, rng);
  assert.equal(state.missedCount, 1, 'Multi-frame strike animation must never double-count');

  // Tap 99 times -> HP decreases by 1 per tap to 1, reward NOT granted yet
  const sp = state.spawnPoints.find((s) => s.id === boss.spawnId)!;
  for (let tapIdx = 1; tapIdx <= 99; tapIdx++) {
    const b = getGhostVisualBounds(boss, sp, state.swampMesh);
    const res = handlePointerTap(state, b.cx, b.hitCy, rng);
    assert.equal(res.bossHit, true);
    assert.equal(res.bossDefeated, false);
    assert.equal(boss.boss?.hp, 100 - tapIdx);
  }
  const scoreBeforeKill = state.score;

  // 100th tap defeats Dev Boss and grants reward strictly once
  const bFinal = getGhostVisualBounds(boss, sp, state.swampMesh);
  const killRes = handlePointerTap(state, bFinal.cx, bFinal.hitCy, rng);
  assert.equal(killRes.bossDefeated, true);
  assert.equal(boss.boss?.hp, 0);
  assert.ok(state.score > scoreBeforeKill);
  const scoreAfterKill = state.score;

  // Extra tap after defeat never double-awards
  handlePointerTap(state, bFinal.cx, bFinal.hitCy, rng);
  assert.equal(state.score, scoreAfterKill);
});

test('19-22. Level 16-19 gradual scaling, Level 11-20 scenery layout, and shared Mirror system', () => {
  // Gradual scaling across L16 -> L17 -> L18 -> L19 on every difficulty
  for (const diff of ['very_easy', 'easy', 'normal', 'hard', 'master'] as const) {
    const c16 = getLevelConfig(16, diff);
    const c17 = getLevelConfig(17, diff);
    const c18 = getLevelConfig(18, diff);
    const c19 = getLevelConfig(19, diff);

    assert.ok(c16.spawnInterval >= c17.spawnInterval && c17.spawnInterval >= c18.spawnInterval && c18.spawnInterval >= c19.spawnInterval);
    assert.ok(c16.movementSpeedMultiplier <= c17.movementSpeedMultiplier && c17.movementSpeedMultiplier <= c18.movementSpeedMultiplier && c18.movementSpeedMultiplier <= c19.movementSpeedMultiplier);
    assert.ok(c16.maxConcurrent <= c17.maxConcurrent && c17.maxConcurrent <= c18.maxConcurrent && c18.maxConcurrent <= c19.maxConcurrent);
    assert.ok(c19.hoverDurationMin >= 0.45, `Level 19 (${diff}) must still leave fair reaction time`);
  }

  // Scenery layout safety on portrait mobile & desktop (both L1-10 and L11-20)
  for (const [w, h] of [
    [390, 844],
    [1280, 720],
  ] as const) {
    const horizonY = h * 0.56;
    const l1Layout = getLevel1To10SceneryLayout(w, h, horizonY);
    const l11Layout = getLevel11To20SceneryLayout(w, h, horizonY);
    assert.ok(l1Layout.moonY >= 100);
    assert.ok(l11Layout.moonY >= 100);
    assert.ok(l11Layout.archCenterX > w * 0.5 && l11Layout.archCenterX < w);
    assert.ok(l11Layout.lanternX > 0 && l11Layout.lanternX < w);
  }

  // Shared Mirror orientation system applies balanced normal + mirrored facings to ALL 5 second-group ghosts
  const rng = makeSeededRng(9090);
  const state = createInitialState(430, 900, 0, 'normal');
  startGame(state, rng, 15, 'normal', true);

  for (const kind of SECOND_GROUP_GHOST_KINDS) {
    let normalCount = 0;
    let mirroredCount = 0;
    for (let i = 0; i < 40; i++) {
      state.ghosts = [];
      const g = spawnRandomGhost(state, rng, false, kind)!;
      if (g.mirrored) mirroredCount++;
      else normalCount++;
    }
    assert.ok(normalCount > 0 && mirroredCount > 0, `${kind} must spawn in both normal and mirrored orientations`);
  }
});
