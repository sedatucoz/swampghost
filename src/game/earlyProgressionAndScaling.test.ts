import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARACTER_KINDS,
  defaultCharacterManager,
  getCharacterDefinition,
} from './characters';
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_ORDER,
  DIFFICULTY_PROFILES,
  type DifficultyId,
  getDifficultyMultiplier,
} from './difficulty';
import { getBossConfig } from './boss';
import { getLevelConfig } from './levels';
import {
  createDefaultSeenGhostIntros,
  createInitialState,
  dismissNewGhostUnlock,
  EARLY_GHOST_INTRO_DURATION,
  EARLY_GHOST_INTROS,
  finishRound,
  getActiveBoss,
  getGhostVisualBounds,
  getHudSnapshot,
  handlePointerTap,
  LEVEL_GUARANTEED_INTRO_KIND,
  pauseGame,
  resumeGame,
  reviveFromGameOver,
  setSeenGhostIntros,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import type { GhostKind } from './types';

const ALL_GHOST_KINDS = CHARACTER_KINDS;

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function collectSpawnedKindsForLevel(
  level: number,
  difficulty: DifficultyId,
  samples = 220
): Set<GhostKind> {
  const rng = makeSeededRng(level * 997 + difficulty.length * 31);
  const state = createInitialState(1440, 900, 0, difficulty);
  startGame(state, rng, level, difficulty);
  const seen = new Set<GhostKind>();

  for (let i = 0; i < samples; i++) {
    state.ghosts = [];
    state.spawnPoints = [];
    state.poolSurfaces = [];
    const g = spawnRandomGhost(state, rng, false);
    assert.ok(g, `Expected spawnRandomGhost to succeed on Level ${level}`);
    seen.add(g.kind);
  }
  return seen;
}

test('1. Level 1 spawns ONLY Normal Ghost with zero introduction notification', () => {
  const weights1 = defaultCharacterManager.getWeightsForLevel(1);
  assert.ok(weights1.normal > 0, 'Normal Ghost must have positive weight on Level 1');
  for (const kind of ALL_GHOST_KINDS) {
    if (kind !== 'normal') {
      assert.equal(weights1[kind], 0, `Level 1 must not allow ghost '${kind}'`);
    }
  }

  for (const diff of DIFFICULTY_ORDER) {
    const spawned = collectSpawnedKindsForLevel(1, diff, 120);
    assert.deepEqual([...spawned], ['normal'], `Level 1 (${diff}) must spawn ONLY Normal Ghost`);
  }

  const rng = makeSeededRng(101);
  const state = createInitialState(1440, 900);
  startGame(state, rng, 1, DEFAULT_DIFFICULTY);
  assert.ok(state.newGhostUnlockInfo, 'Level 1 first entry shows Normal Ghost welcome intro');
  assert.equal(state.newGhostUnlockInfo.kind, 'normal');
  assert.equal(state.seenGhostIntros.normal, true);
  // Repeating Level 1 after seen does not repeat the welcome ghost unlock card
  startGame(state, rng, 1, DEFAULT_DIFFICULTY);
  assert.equal(state.newGhostUnlockInfo, null);
  assert.equal(getHudSnapshot(state).levelIntro?.variant, 'level_start');
});

test('2. Levels 2-5 unlock Small, Fast, Long, Fat Ghosts in exact order with cumulative pools', () => {
  const expectedByLevel: Array<{ level: number; allowed: GhostKind[] }> = [
    { level: 1, allowed: ['normal'] },
    { level: 2, allowed: ['normal', 'small'] },
    { level: 3, allowed: ['normal', 'small', 'approacher'] },
    { level: 4, allowed: ['normal', 'small', 'approacher', 'tall'] },
    { level: 5, allowed: ['normal', 'small', 'approacher', 'tall', 'fat'] },
  ];

  for (const { level, allowed } of expectedByLevel) {
    const allowedSet = new Set(allowed);
    const weights = defaultCharacterManager.getWeightsForLevel(level);
    for (const kind of ALL_GHOST_KINDS) {
      if (allowedSet.has(kind)) {
        assert.ok(weights[kind] > 0, `Level ${level} must include '${kind}' in pool`);
      } else {
        assert.equal(weights[kind], 0, `Level ${level} must exclude '${kind}'`);
      }
    }

    const spawned = collectSpawnedKindsForLevel(level, 'easy', 260);
    for (const kind of spawned) {
      assert.ok(allowedSet.has(kind), `Level ${level} spawned unexpected ghost '${kind}'`);
    }
    for (const kind of allowed) {
      assert.ok(spawned.has(kind), `Level ${level} should actually spawn unlocked ghost '${kind}'`);
    }
  }
});

test('3. Levels 6-9 keep the exact 5 original ghosts with no newer ghost types and no intro notifications', () => {
  const original5 = new Set<GhostKind>(['normal', 'small', 'approacher', 'tall', 'fat']);
  const state = createInitialState(1440, 900);

  for (let level = 6; level <= 9; level++) {
    const weights = defaultCharacterManager.getWeightsForLevel(level);
    for (const kind of ALL_GHOST_KINDS) {
      if (original5.has(kind)) {
        assert.ok(weights[kind] > 0, `Level ${level} must keep original ghost '${kind}'`);
      } else {
        assert.equal(weights[kind], 0, `Level ${level} must NOT introduce '${kind}'`);
      }
    }

    const rng = makeSeededRng(600 + level);
    startGame(state, rng, level, 'easy');
    assert.equal(state.newGhostUnlockInfo, null, `Level ${level} must NOT show any intro notification`);
    assert.equal(getHudSnapshot(state).newGhostUnlock, null);
  }
});

test('4. Levels 2-5 intro notifications fire once with exact Turkish messages, auto-dismiss, manually dismiss, and persist across restarts/reloads', () => {
  const rng = makeSeededRng(2025);
  const state = createInitialState(1440, 900);

  const expectedIntros: Array<{ level: 2 | 3 | 4 | 5; kind: 'small' | 'approacher' | 'tall' | 'fat'; requiredHits: number }> = [
    { level: 2, kind: 'small', requiredHits: 1 },
    { level: 3, kind: 'approacher', requiredHits: 1 },
    { level: 4, kind: 'tall', requiredHits: 2 },
    { level: 5, kind: 'fat', requiredHits: 3 },
  ];

  // First visit to each of Levels 2..5 shows its one-time notification with dynamic requiredHits
  for (const spec of expectedIntros) {
    assert.equal(EARLY_GHOST_INTROS[spec.level].kind, spec.kind);
    startGame(state, rng, spec.level, 'easy');
    assert.ok(state.newGhostUnlockInfo, `First entry to Level ${spec.level} must show intro notification`);
    assert.equal(state.newGhostUnlockInfo.kind, spec.kind);
    assert.equal(state.newGhostUnlockInfo.unlockLevel, spec.level);
    assert.equal(state.newGhostUnlockInfo.requiredHits, spec.requiredHits);
    if (spec.requiredHits === 1) {
      assert.ok(state.newGhostUnlockInfo.abilitySummary.includes('Tek dokunuş'));
    } else {
      assert.ok(state.newGhostUnlockInfo.abilitySummary.includes(`${spec.requiredHits} dokunuş`));
    }
    assert.equal(state.newGhostUnlockTimer, EARLY_GHOST_INTRO_DURATION);
    assert.equal(state.seenGhostIntros[spec.kind], true);

    if (spec.level === 2) {
      // Manual dismissal works immediately without affecting gameplay
      dismissNewGhostUnlock(state);
      assert.equal(state.newGhostUnlockInfo, null);
      assert.equal(state.newGhostUnlockTimer, 0);
      assert.equal(state.phase, 'playing');
    } else if (spec.level === 3) {
      // Auto-dismissal clears notification cleanly after EARLY_GHOST_INTRO_DURATION
      for (let i = 0; i < 80; i++) stepGame(state, 0.05, rng);
      assert.equal(state.newGhostUnlockInfo, null);
      assert.equal(state.newGhostUnlockTimer, 0);
    }
  }

  // Re-entering Levels 2..5 or restarting from Level 1 MUST NOT repeat any seen notification
  for (const spec of expectedIntros) {
    startGame(state, rng, spec.level, 'easy');
    assert.equal(
      state.newGhostUnlockInfo,
      null,
      `Level ${spec.level} intro must NOT repeat after already seen`
    );
  }

  // Simulated reload hydration preserves seenGhostIntros cleanly
  const persistedSnapshot = { ...state.seenGhostIntros };
  const reloadedState = createInitialState(1440, 900);
  setSeenGhostIntros(reloadedState, persistedSnapshot);
  for (const spec of expectedIntros) {
    startGame(reloadedState, rng, spec.level, 'easy');
    assert.equal(
      reloadedState.newGhostUnlockInfo,
      null,
      `Reloaded Level ${spec.level} must NOT repeat persisted intro`
    );
  }
});

test('5. Difficulty profiles preserve 3-tier Turkish names, multipliers, default Normal, and exact simultaneous ghost caps across L1-5, L6-10, and L11+', () => {
  assert.equal(DEFAULT_DIFFICULTY, 'normal');
  assert.equal(DIFFICULTY_PROFILES.very_easy.label, 'KOLAY');
  assert.equal(DIFFICULTY_PROFILES.easy.label, 'KOLAY');
  assert.equal(DIFFICULTY_PROFILES.normal.label, 'NORMAL');
  assert.equal(DIFFICULTY_PROFILES.hard.label, 'NORMAL');
  assert.equal(DIFFICULTY_PROFILES.master.label, 'USTA');

  assert.equal(getDifficultyMultiplier('very_easy'), 1);
  assert.equal(getDifficultyMultiplier('easy'), 1.25);
  assert.equal(getDifficultyMultiplier('normal'), 1.5);
  assert.equal(getDifficultyMultiplier('hard'), 2);
  assert.equal(getDifficultyMultiplier('master'), 3);

  const expectations: Record<
    DifficultyId,
    {
      l1: number;
      l2to5Min: number;
      l2to5Max: number;
      l6to10Min: number;
      l6to10Max: number;
      l11Cap: number;
    }
  > = {
    very_easy: { l1: 1, l2to5Min: 1, l2to5Max: 1, l6to10Min: 2, l6to10Max: 2, l11Cap: 2 },
    easy: { l1: 1, l2to5Min: 1, l2to5Max: 1, l6to10Min: 2, l6to10Max: 3, l11Cap: 3 },
    normal: { l1: 1, l2to5Min: 1, l2to5Max: 2, l6to10Min: 2, l6to10Max: 3, l11Cap: 4 },
    hard: { l1: 1, l2to5Min: 1, l2to5Max: 2, l6to10Min: 3, l6to10Max: 4, l11Cap: 5 },
    master: { l1: 1, l2to5Min: 1, l2to5Max: 2, l6to10Min: 3, l6to10Max: 4, l11Cap: 5 },
  };

  for (const diff of DIFFICULTY_ORDER) {
    const exp = expectations[diff];
    assert.equal(getLevelConfig(1, diff).maxConcurrent, exp.l1, `${diff} L1 must be 1`);

    for (let lvl = 2; lvl <= 5; lvl++) {
      const mc = getLevelConfig(lvl, diff).maxConcurrent;
      assert.ok(
        mc >= exp.l2to5Min && mc <= exp.l2to5Max,
        `${diff} L${lvl} maxConcurrent=${mc} outside [${exp.l2to5Min}, ${exp.l2to5Max}]`
      );
    }

    let prevMid = 0;
    for (let lvl = 6; lvl <= 9; lvl++) {
      const mc = getLevelConfig(lvl, diff).maxConcurrent;
      assert.ok(
        mc >= exp.l6to10Min && mc <= exp.l6to10Max,
        `${diff} L${lvl} maxConcurrent=${mc} outside [${exp.l6to10Min}, ${exp.l6to10Max}]`
      );
      assert.ok(mc >= prevMid, `${diff} maxConcurrent should never drop from L${lvl - 1} to L${lvl}`);
      prevMid = mc;
    }

    for (let lvl = 11; lvl <= 50; lvl++) {
      const mc = getLevelConfig(lvl, diff).maxConcurrent;
      assert.ok(mc <= exp.l11Cap, `${diff} L${lvl} maxConcurrent=${mc} exceeded cap ${exp.l11Cap}`);
      assert.ok(mc >= exp.l6to10Min, `${diff} L${lvl} maxConcurrent=${mc} dropped below mid floor`);
    }
  }
});

test('6. Level 6+ difficulty scaling increases spawn pace and movement speed smoothly within safe tappable limits (separate from score multipliers)', () => {
  for (const diff of DIFFICULTY_ORDER) {
    const l1 = getLevelConfig(1, diff);
    const l5 = getLevelConfig(5, diff);
    const l6 = getLevelConfig(6, diff);
    const l9 = getLevelConfig(9, diff);
    const l25 = getLevelConfig(25, diff);

    // Smooth monotonic speed increase without sudden jumps
    assert.ok(l5.movementSpeedMultiplier >= l1.movementSpeedMultiplier);
    assert.ok(l6.movementSpeedMultiplier >= l5.movementSpeedMultiplier);
    assert.ok(l9.movementSpeedMultiplier > l6.movementSpeedMultiplier);
    assert.ok(l25.movementSpeedMultiplier >= l9.movementSpeedMultiplier);

    // Spawn intervals tighten from L6 onward
    assert.ok(l9.spawnIntervalMax < l5.spawnIntervalMax);
    assert.ok(l25.spawnIntervalMin <= l9.spawnIntervalMin);

    // Safe tappable ceilings strictly enforced even at Level 50
    const l50 = getLevelConfig(50, diff);
    assert.ok(l50.movementSpeedMultiplier <= 1.56, `${diff} L50 speed ${l50.movementSpeedMultiplier} exceeds safe cap`);
    assert.ok(l50.hoverDurationMin >= 0.85, `${diff} L50 hoverMin ${l50.hoverDurationMin} too brief to tap`);
    assert.ok(l50.approachDuration >= 1.65, `${diff} L50 approachDuration ${l50.approachDuration} too fast`);
    // Speed MUST NOT be multiplied directly by score multiplier (e.g. master x3 != 3.0x speed!)
    assert.ok(
      l50.movementSpeedMultiplier < getDifficultyMultiplier('master') * 0.6,
      'Movement speed must stay decoupled from score multiplier'
    );
  }

  // Across difficulties at Level 8, higher difficulty is monotonically faster and tighter
  for (let i = 0; i < DIFFICULTY_ORDER.length - 1; i++) {
    const low = getLevelConfig(8, DIFFICULTY_ORDER[i]);
    const high = getLevelConfig(8, DIFFICULTY_ORDER[i + 1]);
    assert.ok(
      high.movementSpeedMultiplier >= low.movementSpeedMultiplier,
      `${DIFFICULTY_ORDER[i + 1]} should move at least as fast as ${DIFFICULTY_ORDER[i]} at L8`
    );
    assert.ok(
      high.spawnIntervalMin <= low.spawnIntervalMin,
      `${DIFFICULTY_ORDER[i + 1]} should spawn at least as fast as ${DIFFICULTY_ORDER[i]} at L8`
    );
  }
});

test('7. Fast Ghost preserves baseline speed behavior and avoids simultaneous multi-Fast-Ghost floods', () => {
  const rng = makeSeededRng(3030);
  const state = createInitialState(1440, 900);
  startGame(state, rng, 3, 'easy');

  const fastL3 = spawnRandomGhost(state, rng, false, 'approacher');
  assert.ok(fastL3);
  assert.equal(fastL3.kind, 'approacher');
  assert.equal(fastL3.movementMode, 'approach');
  assert.ok(fastL3.speedMultiplier <= 1.0, `Fast Ghost on Level 3 should not exceed 1.0x speed multiplier (got ${fastL3.speedMultiplier})`);
  assert.equal(fastL3.hp, 1, 'Fast Ghost tap requirement must remain 1');
  assert.equal(fastL3.points, 20, 'Fast Ghost base points must remain 20');

  // Verify Fast Ghost never spawns multiple simultaneously during Levels 3-8
  for (const level of [3, 6, 8]) {
    const simRng = makeSeededRng(7700 + level);
    const simState = createInitialState(1440, 900);
    startGame(simState, simRng, level, 'hard');
    for (let step = 0; step < 360; step++) {
      stepGame(simState, 0.05, simRng);
      const activeFast = simState.ghosts.filter(
        (g) => g.kind === 'approacher' && g.lifecycle !== 'dying'
      ).length;
      assert.ok(
        activeFast <= 1,
        `Level ${level} had ${activeFast} simultaneous Fast Ghosts (expected <= 1)`
      );
    }
  }
});

test('8. Anti-simultaneous emergence stagger prevents exact-frame double spawns while allowing multi-ghost play at Level 6+', () => {
  const rng = makeSeededRng(8808);
  const state = createInitialState(1440, 900);
  startGame(state, rng, 8, 'hard');

  let maxSimultaneousSeen = 0;
  for (let step = 0; step < 240; step++) {
    const ev = stepGame(state, 0.05, rng);
    assert.ok(ev.emergedGhosts <= 1, 'At most one ghost may emerge on a single frame');
    const living = state.ghosts.filter((g) => g.lifecycle !== 'dying');
    if (living.length > maxSimultaneousSeen) {
      maxSimultaneousSeen = living.length;
    }
    // Check that no two freshly spawned ghosts have identical near-zero age (< 0.25s apart)
    const fresh = living.filter((g) => g.age < 0.25);
    assert.ok(
      fresh.length <= 1,
      `Detected ${fresh.length} ghosts emerging simultaneously within 0.25s`
    );
  }

  assert.ok(
    maxSimultaneousSeen >= 2,
    `Level 8 (Yetişkin) should smoothly reach multi-ghost concurrency (saw max ${maxSimultaneousSeen})`
  );
});

test('9. Original ghost stats and Level 10 Rare Ghost Boss remain completely unchanged', () => {
  const expectedStats: Array<{ kind: GhostKind; hits: number; points: number }> = [
    { kind: 'normal', hits: 1, points: 10 },
    { kind: 'small', hits: 1, points: 15 },
    { kind: 'approacher', hits: 1, points: 20 },
    { kind: 'tall', hits: 2, points: 25 },
    { kind: 'fat', hits: 3, points: 40 },
  ];
  for (const s of expectedStats) {
    const def = getCharacterDefinition(s.kind);
    assert.equal(def.requiredHits, s.hits, `${s.kind} requiredHits must remain ${s.hits}`);
    assert.equal(def.points, s.points, `${s.kind} points must remain ${s.points}`);
  }

  // Verify Level 10 Rare Ghost Boss intact (50 HP, 150 base pts, 50 taps)
  const boss10 = getBossConfig(10);
  assert.equal(boss10.kind, 'rare');
  assert.equal(boss10.name, 'RARE GHOST BOSS');
  assert.equal(boss10.maxHp, 50);
  assert.equal(boss10.baseRewardPoints, 150);

  const rng = makeSeededRng(1010);
  const state = createInitialState(1440, 900);
  startGame(state, rng, 10, 'easy');
  for (let i = 0; i < 60; i++) stepGame(state, 0.025, rng);
  const boss = getActiveBoss(state);
  assert.ok(boss && boss.boss);
  assert.equal(boss.boss.hp, 50);
  const sp = state.spawnPoints.find((p) => p.id === boss.spawnId)!;
  const b = getGhostVisualBounds(boss, sp, state.swampMesh);
  const hit = handlePointerTap(state, b.cx, b.hitCy, rng);
  assert.equal(hit.bossHit, true);
  assert.equal(hit.bossHp, 49);
});

test('10. Guaranteed first appearance fires on Levels 1-5 on direct start AND real level-up even under worst-case RNG (0.0)', () => {
  // Worst-case RNG always returns 0.0 -> pure weighted selection would ALWAYS pick Normal Ghost!
  const zeroRng = () => 0.0;

  const expectedByLevel: Array<{ level: 1 | 2 | 3 | 4 | 5; kind: GhostKind }> = [
    { level: 1, kind: 'normal' },
    { level: 2, kind: 'small' },
    { level: 3, kind: 'approacher' },
    { level: 4, kind: 'tall' },
    { level: 5, kind: 'fat' },
  ];

  // A) Direct startGame at each of Levels 1..5 immediately guarantees that level's introduced ghost
  for (const { level, kind } of expectedByLevel) {
    assert.equal(LEVEL_GUARANTEED_INTRO_KIND[level], kind);
    const state = createInitialState(1440, 900);
    startGame(state, zeroRng, level, 'easy');
    assert.equal(state.ghosts.length, 1, `Level ${level} startGame must spawn initial ghost`);
    assert.equal(
      state.ghosts[0].kind,
      kind,
      `Level ${level} startGame must guarantee first ghost '${kind}' even when RNG=0.0`
    );
    assert.equal(state.pendingGuaranteedIntro, null, `Level ${level} guaranteed intro must clear once spawned`);
    assert.equal(state.guaranteedIntroSpawnedLevels[level], true);
  }

  // B) Real level-up progression L1 -> L2 -> L3 -> L4 -> L5 via actual gameplay taps
  const runState = createInitialState(1440, 900);
  startGame(runState, zeroRng, 1, 'easy');
  assert.equal(runState.ghosts[0].kind, 'normal');

  for (const targetLevel of [2, 3, 4, 5] as const) {
    const expectedKind = LEVEL_GUARANTEED_INTRO_KIND[targetLevel];
    // Push level EXP right to the brink of EXP-based level completion and capture an emerging ghost
    runState.levelXp = Math.max(0, runState.levelRequiredXp - 5);
    if (runState.ghosts.length === 0) {
      spawnRandomGhost(runState, zeroRng, false, 'normal');
    }
    const g = runState.ghosts[0];
    g.lifecycle = 'hovering';
    g.emergeProgress = 1;
    g.hp = 1;
    const sp = runState.spawnPoints.find((p) => p.id === g.spawnId)!;
    const bounds = getGhostVisualBounds(g, sp, runState.swampMesh);
    const tap = handlePointerTap(runState, bounds.cx, bounds.hitCy, zeroRng);
    assert.equal(tap.hit, true, `Expected capture hit to advance from L${targetLevel - 1} to L${targetLevel}`);
    assert.equal(g.caught, true, `Expected ghost to be caught to advance from L${targetLevel - 1} to L${targetLevel}`);
    assert.equal(runState.level, targetLevel, `Expected level to advance to ${targetLevel}`);

    // Synchronized notification + pending guaranteed intro must both be active right on level entry
    assert.ok(runState.newGhostUnlockInfo, `Level ${targetLevel} must show intro notification on level-up`);
    assert.equal(runState.newGhostUnlockInfo.kind, expectedKind);
    assert.deepEqual(runState.pendingGuaranteedIntro, { level: targetLevel, kind: expectedKind });

    // Advance simulation past transition banner until the very first Level N ghost emerges
    const emergedOnLevel: GhostKind[] = [];
    for (let step = 0; step < 120 && emergedOnLevel.length === 0; step++) {
      const ev = stepGame(runState, 0.05, zeroRng);
      if (ev.emergedKinds.length > 0) {
        emergedOnLevel.push(...ev.emergedKinds);
      }
    }

    assert.equal(
      emergedOnLevel[0],
      expectedKind,
      `Level ${targetLevel} first emerged ghost after level-up must be '${expectedKind}' even with RNG=0.0`
    );
    assert.equal(runState.pendingGuaranteedIntro, null);
    assert.equal(runState.guaranteedIntroSpawnedLevels[targetLevel], true);
  }
});

test('11. Guaranteed appearance executes strictly once per level session and immediately resumes normal weighted spawning without weight distortion', () => {
  const zeroRng = () => 0.0;
  const weightsBefore = defaultCharacterManager.getWeightsForLevel(2);

  const state = createInitialState(1440, 900);
  startGame(state, zeroRng, 2, 'easy');
  // First ghost is guaranteed Small Ghost
  assert.equal(state.ghosts[0].kind, 'small');
  assert.equal(state.guaranteedIntroSpawnedLevels[2], true);
  assert.equal(state.pendingGuaranteedIntro, null);

  // Clear ghost and step until next spawn with RNG=0.0 -> normal weighted selection resumes and picks Normal Ghost!
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  state.spawnCooldown = 0.01;
  const evNext = stepGame(state, 0.05, zeroRng);
  assert.deepEqual(
    evNext.emergedKinds,
    ['normal'],
    'Immediately after guaranteed Small Ghost, normal weighted selection must resume (producing Normal Ghost on RNG=0.0)'
  );

  // Pause & resume must NEVER duplicate the guaranteed appearance or notification
  dismissNewGhostUnlock(state);
  pauseGame(state);
  resumeGame(state);
  assert.equal(state.pendingGuaranteedIntro, null);
  assert.equal(state.newGhostUnlockInfo, null);

  // Revive from Game Over on Level 2 must NEVER duplicate the guaranteed appearance or notification
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  finishRound(state, 'escaped_limit');
  assert.equal(reviveFromGameOver(state, 'ad'), true);
  assert.equal(state.pendingGuaranteedIntro, null);
  assert.equal(state.guaranteedIntroSpawnedLevels[2], true);
  assert.equal(state.newGhostUnlockInfo, null);
  state.spawnCooldown = 0.01;
  const evAfterRevive = stepGame(state, 0.05, zeroRng);
  assert.deepEqual(
    evAfterRevive.emergedKinds,
    ['normal'],
    'Revive on Level 2 must NOT re-trigger guaranteed Small Ghost'
  );

  // Confirm weights were never permanently altered
  const weightsAfter = defaultCharacterManager.getWeightsForLevel(2);
  assert.deepEqual(weightsAfter, weightsBefore);
});

test('12. Guaranteed spawn strictly respects maxConcurrent, pause, Game Over, and Boss encounters', () => {
  const zeroRng = () => 0.0;

  // A) Pause and Game Over block pending guaranteed spawn cleanly
  const state = createInitialState(1440, 900);
  startGame(state, zeroRng, 2, 'easy');
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  state.guaranteedIntroSpawnedLevels = {};
  state.pendingGuaranteedIntro = { level: 2, kind: 'small' };
  state.spawnCooldown = 0;

  pauseGame(state);
  const pausedEv = stepGame(state, 0.05, zeroRng);
  assert.equal(pausedEv.emergedGhosts, 0, 'Paused game must never spawn guaranteed ghost');
  assert.equal(state.ghosts.length, 0);

  finishRound(state, 'time');
  const overEv = stepGame(state, 0.05, zeroRng);
  assert.equal(overEv.emergedGhosts, 0, 'Game Over must never spawn guaranteed ghost');
  assert.equal(state.ghosts.length, 0);

  // B) maxConcurrent strictly respected: when at cap (1 on easy L2), pending guaranteed spawn waits until slot frees
  const capState = createInitialState(1440, 900);
  startGame(capState, zeroRng, 2, 'easy');
  capState.guaranteedIntroSpawnedLevels = {};
  capState.pendingGuaranteedIntro = { level: 2, kind: 'small' };
  capState.spawnCooldown = 0;
  // 1 active ghost already fills easy L2 maxConcurrent === 1
  const cappedEv = stepGame(capState, 0.05, zeroRng);
  assert.equal(cappedEv.emergedGhosts, 0, 'Guaranteed spawn must not exceed maxConcurrent');
  assert.equal(capState.ghosts.length, 1);
  assert.deepEqual(capState.pendingGuaranteedIntro, { level: 2, kind: 'small' });

  // C) Boss encounters (L10/20/30/40/50) never queue or fire regular guaranteed intro spawns
  for (const bossLevel of [10, 20, 30, 40, 50]) {
    const bossState = createInitialState(1440, 900);
    startGame(bossState, zeroRng, bossLevel, 'easy');
    assert.equal(bossState.pendingGuaranteedIntro, null);
    assert.equal(bossState.newGhostUnlockInfo, null);
    assert.ok(getActiveBoss(bossState), `Level ${bossLevel} must spawn its Boss`);
  }
});

test('13. Exact tap requirements via real handlePointerTap: Normal=1, Small=1, Fast=1, Long=2, Fat=3', () => {
  const rng = makeSeededRng(4242);

  const tapSpecs: Array<{ level: number; kind: GhostKind; expectedTaps: number }> = [
    { level: 1, kind: 'normal', expectedTaps: 1 },
    { level: 2, kind: 'small', expectedTaps: 1 },
    { level: 3, kind: 'approacher', expectedTaps: 1 },
    { level: 4, kind: 'tall', expectedTaps: 2 },
    { level: 5, kind: 'fat', expectedTaps: 3 },
  ];

  for (const spec of tapSpecs) {
    const state = createInitialState(1440, 900);
    startGame(state, rng, spec.level, 'easy');
    const ghost = state.ghosts[0];
    assert.ok(ghost, `Expected guaranteed ${spec.kind} on Level ${spec.level}`);
    assert.equal(ghost.kind, spec.kind);
    assert.equal(ghost.hp, spec.expectedTaps);
    assert.equal(ghost.maxHp, spec.expectedTaps);

    // Position ghost in tappable hovering/approaching state inside swamp
    ghost.lifecycle = 'hovering';
    ghost.emergeProgress = 1;
    if (ghost.movementMode === 'approach' && ghost.approach) {
      ghost.approach.progress = 0.45;
    }
    const sp = state.spawnPoints.find((p) => p.id === ghost.spawnId)!;
    const bounds = getGhostVisualBounds(ghost, sp, state.swampMesh);

    const scoreBefore = state.score;
    const xpBefore = state.runXp;

    for (let tapIndex = 1; tapIndex <= spec.expectedTaps; tapIndex++) {
      const res = handlePointerTap(state, bounds.cx, bounds.hitCy, rng);
      assert.equal(res.hit, true, `${spec.kind} tap ${tapIndex} must register hit`);
      if (tapIndex < spec.expectedTaps) {
        assert.equal(
          Boolean(res.partialHit),
          true,
          `${spec.kind} tap ${tapIndex}/${spec.expectedTaps} must be a non-lethal partial hit`
        );
        assert.equal(
          ghost.caught,
          false,
          `${spec.kind} must NOT be captured on tap ${tapIndex}/${spec.expectedTaps}`
        );
        assert.equal(
          ghost.hp,
          spec.expectedTaps - tapIndex,
          `${spec.kind} HP should decrement to ${spec.expectedTaps - tapIndex} after tap ${tapIndex}`
        );
        assert.equal(state.score, scoreBefore, `${spec.kind} must not award capture score before final tap`);
      } else {
        assert.equal(
          Boolean(res.partialHit),
          false,
          `${spec.kind} final tap ${tapIndex}/${spec.expectedTaps} must not be partial`
        );
        assert.equal(
          ghost.caught,
          true,
          `${spec.kind} MUST be captured on tap ${tapIndex}/${spec.expectedTaps}`
        );
        assert.equal(ghost.hp, 0);
        assert.ok(state.score > scoreBefore, `${spec.kind} capture must award score`);
        assert.ok(state.runXp > xpBefore, `${spec.kind} capture must award XP`);
      }
    }
  }
});

test('14. No newer Level 11+ ghost or Boss spawns during Levels 1-9 across full simulations', () => {
  const original5 = new Set<GhostKind>(['normal', 'small', 'approacher', 'tall', 'fat']);
  for (let level = 1; level <= 9; level++) {
    const rng = makeSeededRng(9100 + level);
    const state = createInitialState(1440, 900);
    // Even if all Bosses were defeated in profile, Levels 1-9 must NEVER spawn Bosses or L11+ ghosts
    state.defeatedBosses = {
      rare: true,
      giant: true,
      angry_boss: true,
      poison_balloon: true,
      swamp_monster: true,
    };
    state.devBossDefeated = true;
    startGame(state, rng, level, 'hard');
    for (let step = 0; step < 260; step++) {
      stepGame(state, 0.05, rng);
      for (const g of state.ghosts) {
        assert.equal(Boolean(g.isBoss), false, `Level ${level} must never spawn a Boss`);
        assert.ok(
          original5.has(g.kind),
          `Level ${level} spawned disallowed ghost '${g.kind}'`
        );
      }
    }
  }
});

