import test from 'node:test';
import assert from 'node:assert/strict';
import { getBossConfig } from './boss';
import { CHARACTER_REGISTRY, getCharacterDefinition } from './characters';
import {
  DIFFICULTY_ORDER,
  DIFFICULTY_PROFILES,
  getComboMultiplierForStreak,
} from './difficulty';
import {
  createDefaultSeenGhostIntros,
  createInitialState,
  dismissNewGhostUnlock,
  formatDynamicGhostTapRequirement,
  getGhostVisualBounds,
  getHudSnapshot,
  handlePointerTap,
  setSeenGhostIntros,
  startGame,
  stepGame,
} from './engine';
import { getLevelConfig, getLevelRequiredXp, MAX_GAME_LEVEL } from './levels';
import {
  calculateBossExpGain,
  calculateGhostCatchRewards,
  calculateGhostExpGain,
  GHOST_BASE_XP,
  NEW_GHOST_KINDS,
} from './rewards';
import { ScoreSessionRegistry } from '../server/scoreValidator';

function makeDeterministicRng(seed = 0.42): () => number {
  let s = Math.floor(seed * 100000) || 12345;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function advanceUntilVisibleGhost(state: ReturnType<typeof createInitialState>, rng: () => number) {
  for (let i = 0; i < 240; i++) {
    stepGame(state, 0.04, rng);
    const live = state.ghosts.find(
      (g) => !g.caught && !g.ambient && g.lifecycle !== 'bubbling' && g.emergeProgress >= 0.4
    );
    if (live) return live;
  }
  return null;
}

function tapGhostUntilCaught(
  state: ReturnType<typeof createInitialState>,
  ghostId: number,
  rng: () => number
) {
  let lastResult = null;
  for (let i = 0; i < 300; i++) {
    const ghost = state.ghosts.find((g) => g.id === ghostId);
    if (!ghost || ghost.caught) break;
    const spawn = state.spawnPoints.find((sp) => sp.id === ghost.spawnId);
    assert.ok(spawn, 'Expected spawn point for active ghost');
    const bounds = getGhostVisualBounds(ghost, spawn, state.swampMesh);
    lastResult = handlePointerTap(state, bounds.cx, bounds.hitCy, rng);
    state.hitstopTimer = 0;
    if (ghost.caught || lastResult.bossDefeated) break;
  }
  return lastResult;
}

test('1-4. EXP multiplier formula across all 5 difficulties, combo x1..x5, exact 10*3*5=150 sample, and zero double-application', () => {
  // Exact 5 difficulty multipliers preserved
  assert.equal(DIFFICULTY_PROFILES.very_easy.multiplier, 1);
  assert.equal(DIFFICULTY_PROFILES.easy.multiplier, 1.25);
  assert.equal(DIFFICULTY_PROFILES.normal.multiplier, 1.5);
  assert.equal(DIFFICULTY_PROFILES.hard.multiplier, 2);
  assert.equal(DIFFICULTY_PROFILES.master.multiplier, 3);

  // Exact combo tiers: 0-4->x1, 5-9->x2, 10-14->x3, 15-19->x4, 20+->x5
  assert.equal(getComboMultiplierForStreak(0), 1);
  assert.equal(getComboMultiplierForStreak(4), 1);
  assert.equal(getComboMultiplierForStreak(5), 2);
  assert.equal(getComboMultiplierForStreak(9), 2);
  assert.equal(getComboMultiplierForStreak(10), 3);
  assert.equal(getComboMultiplierForStreak(14), 3);
  assert.equal(getComboMultiplierForStreak(15), 4);
  assert.equal(getComboMultiplierForStreak(19), 4);
  assert.equal(getComboMultiplierForStreak(20), 5);
  assert.equal(getComboMultiplierForStreak(50), 5);

  // Exact sample from spec: Base 10 * Usta (x3) * Combo (x5) = 150 EXP
  const masterMaxCombo = calculateGhostExpGain('normal', 'master', 20);
  assert.equal(masterMaxCombo.baseXp, 10);
  assert.equal(masterMaxCombo.difficultyMultiplier, 3);
  assert.equal(masterMaxCombo.comboMultiplier, 5);
  assert.equal(masterMaxCombo.earnedXp, 150);

  // Check every difficulty at combo x1 (streak 1) and combo x3 (streak 10) for Normal Ghost (base 10)
  assert.equal(calculateGhostExpGain('normal', 'very_easy', 1).earnedXp, 10);
  assert.equal(calculateGhostExpGain('normal', 'easy', 1).earnedXp, 13); // Math.round(12.5)
  assert.equal(calculateGhostExpGain('normal', 'normal', 1).earnedXp, 15);
  assert.equal(calculateGhostExpGain('normal', 'hard', 1).earnedXp, 20);
  assert.equal(calculateGhostExpGain('normal', 'master', 1).earnedXp, 30);

  assert.equal(calculateGhostExpGain('normal', 'easy', 10).earnedXp, 38); // Math.round(10 * 1.25 * 3)
  assert.equal(calculateGhostExpGain('scholar', 'master', 20).earnedXp, 900); // 60 * 3 * 5

  // Level EXP targets scale strictly once by each difficulty's xpTargetMultiplier
  for (const level of [1, 2, 5, 11, 25, 49, 50]) {
    for (const diff of DIFFICULTY_ORDER) {
      const expectedTarget = getLevelRequiredXp(level, diff);
      assert.equal(
        getLevelConfig(level, diff).requiredXp,
        expectedTarget,
        `Level ${level} requiredXp must match difficulty-scaled target on ${diff}`
      );
    }
  }

  // Curve is strictly increasing from Level 1 to Level 50 across all difficulties
  for (const diff of DIFFICULTY_ORDER) {
    for (let lvl = 1; lvl < MAX_GAME_LEVEL; lvl++) {
      assert.ok(
        getLevelRequiredXp(lvl + 1, diff) > getLevelRequiredXp(lvl, diff),
        `Level ${lvl + 1} EXP target must exceed Level ${lvl} on ${diff}`
      );
    }
  }
});

test('5. Combo break & escaped ghost NEVER erase earned EXP; empty taps never break combo; partial hits never increment combo', () => {
  const rng = makeDeterministicRng(0.21);
  const state = createInitialState(1280, 720, 0, 'master');
  startGame(state, rng, 4, 'master');

  // Catch 1st ghost (Long Ghost = tall, requiredHits = 2)
  const ghost = advanceUntilVisibleGhost(state, rng);
  assert.ok(ghost);
  assert.equal(ghost.kind, 'tall');
  assert.equal(ghost.maxHp, CHARACTER_REGISTRY.tall.requiredHits);

  const spawn = state.spawnPoints.find((sp) => sp.id === ghost.spawnId)!;
  const bounds = getGhostVisualBounds(ghost, spawn, state.swampMesh);

  // Partial hit 1: does NOT increment combo, does NOT award EXP
  const partial = handlePointerTap(state, bounds.cx, bounds.hitCy, rng);
  assert.equal(partial.partialHit, true);
  assert.equal(state.streak, 0);
  assert.equal(state.runXp, 0);
  assert.equal(state.levelXp, 0);

  // Final hit 2: increments combo to 1, awards exact EXP (25 * 3 * 1 = 75)
  state.hitstopTimer = 0;
  const kill = handlePointerTap(state, bounds.cx, bounds.hitCy, rng);
  assert.equal(kill.hit, true);
  assert.equal(state.streak, 1);
  assert.equal(state.runXp, 75);
  assert.equal(state.levelXp, 75);

  // Empty tap in empty sky: does NOT break combo, does NOT lose EXP
  const missTap = handlePointerTap(state, 10, 10, rng);
  assert.equal(missTap.hit, false);
  assert.equal(state.streak, 1);
  assert.equal(state.runXp, 75);

  // Force a living ghost to escape (sink fully): breaks combo to 0, NEVER erases earned EXP
  const expBeforeEscape = state.runXp;
  const levelXpBeforeEscape = state.levelXp;
  const nextGhost = advanceUntilVisibleGhost(state, rng);
  assert.ok(nextGhost);
  nextGhost.lifecycle = 'sinking';
  nextGhost.phaseTime = nextGhost.phaseDuration;
  stepGame(state, 0.04, rng);

  assert.equal(state.streak, 0, 'Escaped ghost resets combo streak to 0');
  assert.equal(state.runXp, expBeforeEscape, 'Run EXP must never decrease on escape');
  assert.equal(state.levelXp, levelXpBeforeEscape, 'Level EXP must never decrease on escape');
});

test('6-8. EXP-driven level-up with overflow carryover, Boss-level stop, and exact 1:1 HUD snapshot sync', () => {
  const rng = makeDeterministicRng(0.37);
  const state = createInitialState(1280, 720, 0, 'master');
  startGame(state, rng, 1, 'master');

  const l1Target = getLevelRequiredXp(1, 'master'); // 80 * 2 = 160 EXP
  assert.equal(l1Target, 160);

  // On Usta (EXP gain x3, EXP target x2):
  // Normal Ghost gives 10 * 3 * 1 = 30 EXP per catch for catches 1..4, then 10 * 3 * 2 = 60 EXP on 5th catch (combo x2).
  // Catches 1..4 -> 30, 60, 90, 120 / 160 EXP. 5th catch (+60) -> 180 EXP -> Level 2 with 20 EXP overflow!
  for (let catchIdx = 1; catchIdx <= 4; catchIdx++) {
    const g = advanceUntilVisibleGhost(state, rng);
    assert.ok(g);
    tapGhostUntilCaught(state, g.id, rng);
    const snap = getHudSnapshot(state);
    assert.equal(snap.level, 1);
    assert.equal(snap.levelXp, catchIdx * 30);
    assert.equal(snap.levelRequiredXp, 160);
    assert.equal(snap.levelXpRemaining, 160 - catchIdx * 30);
    assert.equal(snap.levelXpPercent, Math.round(((catchIdx * 30) / 160) * 100));
    assert.equal(snap.lastExpGain?.earnedXp, 30);
    assert.equal(snap.lastExpGain?.difficultyMultiplier, 3);
    assert.equal(snap.lastExpGain?.comboMultiplier, 1);
  }

  // 5th catch reaches streak 5 (combo x2 -> +60 EXP -> 180 total) and overflows 160 EXP by +20 EXP into Level 2!
  const fifth = advanceUntilVisibleGhost(state, rng);
  assert.ok(fifth);
  const res = tapGhostUntilCaught(state, fifth.id, rng);
  assert.equal(res?.leveledUpTo, 2);
  assert.equal(state.level, 2);
  assert.equal(state.levelXp, 20, 'Exact 20 EXP overflow must carry cleanly into Level 2');
  assert.equal(state.runXp, 180, 'Total run EXP preserved without loss');

  const hud2 = getHudSnapshot(state);
  assert.equal(hud2.level, 2);
  assert.equal(hud2.levelXp, 20);
  assert.equal(hud2.levelRequiredXp, getLevelRequiredXp(2, 'master'));
  assert.equal(hud2.levelXpRemaining, getLevelRequiredXp(2, 'master') - 20);

  // Verify Boss milestone stop: overflowing Level 9 must STOP at Level 10 Boss (never skip Boss!)
  const bossStopState = createInitialState(1280, 720, 0, 'master');
  startGame(bossStopState, rng, 9, 'master');
  bossStopState.levelXp = getLevelRequiredXp(9, 'master') - 5;
  bossStopState.streak = 20; // x5 combo -> huge EXP catch
  const l9Ghost = advanceUntilVisibleGhost(bossStopState, rng);
  assert.ok(l9Ghost);
  const l9Res = tapGhostUntilCaught(bossStopState, l9Ghost.id, rng);
  assert.equal(l9Res?.leveledUpTo, 10, 'Overflow from Level 9 must stop at Level 10 Boss');
  assert.equal(bossStopState.level, 10);
  assert.ok(bossStopState.levelXp > 0, 'Overflow EXP is preserved for post-Boss carry');
});

test('9-10. Levels 1-5 ghost intros fire once with dynamic requiredHits from CHARACTER_REGISTRY and never repeat once seen', () => {
  const rng = makeDeterministicRng(0.55);
  const expected: Array<{ level: 1 | 2 | 3 | 4 | 5; kind: 'normal' | 'small' | 'approacher' | 'tall' | 'fat' }> = [
    { level: 1, kind: 'normal' },
    { level: 2, kind: 'small' },
    { level: 3, kind: 'approacher' },
    { level: 4, kind: 'tall' },
    { level: 5, kind: 'fat' },
  ];

  for (const item of expected) {
    const state = createInitialState(1280, 720, 0, 'easy');
    startGame(state, rng, item.level, 'easy');
    const snap = getHudSnapshot(state);
    const liveHits = getCharacterDefinition(item.kind).requiredHits;

    assert.equal(snap.levelIntro?.variant, 'ghost_unlock');
    assert.equal(snap.levelIntro?.ghostKind, item.kind);
    assert.equal(snap.levelIntro?.requiredHits, liveHits);
    assert.ok(
      snap.levelIntro?.message.includes(formatDynamicGhostTapRequirement(item.kind)),
      `Level ${item.level} intro message must reflect dynamic requiredHits (${liveHits})`
    );
    assert.equal(state.seenGhostIntros[item.kind], true);

    // Dismiss works immediately
    dismissNewGhostUnlock(state);
    assert.equal(getHudSnapshot(state).levelIntro, null);

    // Re-entering same level once already seen shows short normal level_start notice, NOT repeated ghost_unlock!
    startGame(state, rng, item.level, 'easy');
    const repeatSnap = getHudSnapshot(state);
    assert.equal(repeatSnap.levelIntro?.variant, 'level_start');
    assert.equal(repeatSnap.newGhostUnlock, null);
  }
});

test('11-12. Boss Levels 10/20/30/40/50 show dynamic Boss intro HP/taps, -1 per tap, zero combo increment on Boss hits, and one-time Boss EXP', () => {
  const rng = makeDeterministicRng(0.61);
  const bossLevels = [10, 20, 30, 40, 50] as const;

  for (const lvl of bossLevels) {
    const state = createInitialState(1280, 720, 0, 'normal');
    startGame(state, rng, lvl, 'normal');
    const cfg = getBossConfig(lvl);
    const snap = getHudSnapshot(state);

    assert.equal(snap.levelIntro?.variant, 'boss_intro');
    assert.equal(snap.levelIntro?.ghostKind, cfg.kind);
    assert.equal(snap.levelIntro?.title, cfg.name);
    assert.equal(snap.levelIntro?.bossHp, cfg.maxHp);
    assert.equal(snap.levelIntro?.requiredHits, cfg.maxHp);

    // Level 50 explicitly flags max level (no Level 51)
    assert.equal(snap.isMaxLevel, lvl === 50);
  }

  // Test real Level 10 Boss combat: exact 50 taps, Boss hits do NOT increment combo streak
  const state10 = createInitialState(1280, 720, 0, 'hard');
  startGame(state10, rng, 10, 'hard');
  state10.streak = 6; // Bring existing x2 combo into Boss
  const boss = advanceUntilVisibleGhost(state10, rng);
  assert.ok(boss && boss.isBoss && boss.boss);
  assert.equal(boss.boss.maxHp, 50);

  const spawn = state10.spawnPoints.find((sp) => sp.id === boss.spawnId)!;
  let tapCount = 0;
  while (!boss.caught && tapCount < 60) {
    const b = getGhostVisualBounds(boss, spawn, state10.swampMesh);
    const res = handlePointerTap(state10, b.cx, b.hitCy, rng);
    state10.hitstopTimer = 0;
    assert.equal(res.bossHit, true);
    tapCount++;
    assert.equal(state10.streak, 6, 'Boss hits (partial or lethal) must NEVER increment combo streak');
  }
  assert.equal(tapCount, 50, 'Level 10 Boss requires exactly 50 successful taps');
  assert.equal(boss.caught, true);

  const expectedBossXp = calculateBossExpGain(10, 'hard', 6).earnedXp; // 100 * 2 * 2 = 400
  assert.equal(state10.runXp, expectedBossXp);
  assert.equal(getHudSnapshot(state10).lastExpGain?.earnedXp, expectedBossXp);
});

test('13-14. Level 11 Second Ghost Group intro shows all 6 original sprites once and never repeats on Levels 12-19; Levels 6-9 & 12-19 show level_start', () => {
  const rng = makeDeterministicRng(0.73);
  const state = createInitialState(1280, 720, 0, 'easy');

  // Levels 6-9 show short normal level_start notice
  for (const lvl of [6, 7, 8, 9]) {
    startGame(state, rng, lvl, 'easy');
    const snap = getHudSnapshot(state);
    assert.equal(snap.levelIntro?.variant, 'level_start');
    assert.equal(snap.levelIntro?.title, `YENİ SEVİYE: ${lvl}`);
  }

  // First entry to Level 11 shows Second Ghost Group intro with all 6 original kinds & dynamic requiredHits
  startGame(state, rng, 11, 'easy');
  const snap11 = getHudSnapshot(state);
  assert.equal(snap11.levelIntro?.variant, 'group_unlock');
  const groupGhosts = snap11.levelIntro?.groupGhosts ?? [];
  assert.equal(groupGhosts.length, 6);
  for (const kind of NEW_GHOST_KINDS) {
    const found = groupGhosts.find((g) => g.kind === kind);
    assert.ok(found, `Group intro must include ${kind}`);
    assert.equal(found.requiredHits, getCharacterDefinition(kind).requiredHits);
  }
  assert.equal(state.seenGhostIntros.group11, true);

  // Never repeats on Levels 12-19 (each shows normal level_start)
  for (let lvl = 12; lvl <= 19; lvl++) {
    startGame(state, rng, lvl, 'easy');
    const s = getHudSnapshot(state);
    assert.equal(s.levelIntro?.variant, 'level_start');
    assert.equal(s.levelIntro?.title, `YENİ SEVİYE: ${lvl}`);
  }

  // Re-entering Level 11 after seeing group11 shows normal level_start, never duplicates group_unlock
  startGame(state, rng, 11, 'easy');
  assert.equal(getHudSnapshot(state).levelIntro?.variant, 'level_start');
});

test('15. Legacy seenGhostIntros hydration preserves old flags; server ScoreValidator accepts multiplier-scaled EXP and rejects tampered EXP', () => {
  const state = createInitialState(1280, 720, 0, 'normal');
  // Simulate legacy save missing `normal` and `group11`
  setSeenGhostIntros(state, { small: true, approacher: true, tall: false, fat: false });
  assert.deepEqual(state.seenGhostIntros, {
    ...createDefaultSeenGhostIntros(),
    small: true,
    approacher: true,
  });

  // Server validator accepts valid multiplier-scaled EXP (e.g., 10 catches on Usta x3 with combo up to x3 -> 600 EXP)
  const validator = new ScoreSessionRegistry('test-secret-key');
  const started = validator.startSession('master', 1_000_000);
  assert.equal(started.ok, true);
  if (started.ok) {
    const validRun = validator.validateSubmission(
      {
        sessionId: started.session.sessionId,
        sessionToken: started.session.sessionToken,
        difficulty: 'master',
        score: 1200,
        levelReached: 4,
        maxCombo: 10,
        caughtCount: 10,
        durationSec: 25,
        earnedXp: 600,
        earnedCoins: 0,
        newGhostCounts: { giant: 0, scary: 0, scholar: 0, fiery: 0, prankster: 0, wealthy: 0 },
      },
      1_030_000
    );
    assert.equal(validRun.ok, true, 'Valid multiplier-scaled EXP run must pass server validation');
  }

  // Server validator rejects obviously cheated EXP
  const started2 = validator.startSession('very_easy', 2_000_000);
  assert.equal(started2.ok, true);
  if (started2.ok) {
    const cheated = validator.validateSubmission(
      {
        sessionId: started2.session.sessionId,
        sessionToken: started2.session.sessionToken,
        difficulty: 'very_easy',
        score: 100,
        levelReached: 1,
        maxCombo: 5,
        caughtCount: 5,
        durationSec: 15,
        earnedXp: 99999,
        earnedCoins: 0,
      },
      2_020_000
    );
    assert.equal(cheated.ok, false);
    if (!cheated.ok) {
      assert.equal(cheated.code, 'INVALID_XP');
    }
  }

  // Quick check: calculateGhostCatchRewards returns matching expBreakdown
  const rewardCheck = calculateGhostCatchRewards('normal', () => 0.5, 'master', 20);
  assert.equal(rewardCheck.xp, 150);
  assert.equal(rewardCheck.expBreakdown.earnedXp, 150);
  assert.equal(GHOST_BASE_XP.normal, 10);
});
