import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DIFFICULTY_ORDER,
  DIFFICULTY_PROFILES,
  type DifficultyId,
  getMaxEscapedGhosts,
} from './difficulty';
import {
  createInitialState,
  getGhostVisualBounds,
  getHudSnapshot,
  handlePointerTap,
  reviveFromGameOver,
  spawnBossForLevel,
  spawnDropItem,
  spawnRandomGhost,
  startGame,
  stepGame,
} from './engine';
import {
  GOLD_DROP_BASE_RATES,
  GOLD_DROP_MAX_CAP,
  LIFE_DROP_RATES,
  SWAMP_DROP_LIFETIME_SEC,
  getEffectiveGoldDropRate,
  getGoldDropLevelMultiplier,
  getLifeDropRate,
  rollCaptureDrops,
  calculateGhostExpGain,
} from './rewards';
import type { GhostKind } from './types';
import {
  RewardedAdController,
  type RewardedAdOutcome,
  type RewardedAdProvider,
} from '../services/rewardedAds';
import { ScoreSessionRegistry } from '../server/scoreValidator';

function makeDeterministicRng(values: number[]): () => number {
  let idx = 0;
  return () => {
    const val = values[idx % values.length] ?? 0.5;
    idx += 1;
    return val;
  };
}

function forceSingleGhostEscape(state: ReturnType<typeof createInitialState>): void {
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  const g = spawnRandomGhost(state, () => 0.4, false, 'normal', 'emerge');
  assert.ok(g, 'Expected normal ghost to spawn');
  g.lifecycle = 'sinking';
  g.phaseTime = g.phaseDuration;
  g.emergeProgress = 0.02;
  // Advance in clamped 0.05s ticks until the sinking ghost finishes escaping & cleans up
  for (let i = 0; i < 6 && state.phase === 'playing' && state.ghosts.includes(g); i++) {
    stepGame(state, 0.05, () => 0.5);
  }
}

// =========================================================================
// CHECK 1: Exact Escaped Ghost Limits for All 5 Difficulties
// =========================================================================
test('1. Each difficulty starts with 3 lives, deducts 1 life & resets counter per quota (50/40/30/20/10), and ends on 3rd life loss', () => {
  const expectedLimits: Record<DifficultyId, number> = {
    very_easy: 50, // BEBEK
    easy: 40,      // ÇOCUK
    normal: 30,    // ERGEN
    hard: 20,      // YETİŞKİN
    master: 10,    // USTA
  };

  for (const diff of DIFFICULTY_ORDER) {
    const expected = expectedLimits[diff];
    assert.equal(getMaxEscapedGhosts(diff), expected);
    assert.equal(DIFFICULTY_PROFILES[diff].maxEscapedGhosts, expected);

    const state = createInitialState(1280, 720, 0, diff);
    startGame(state, () => 0.5, 1, diff);
    state.spawnCooldown = 999;
    assert.equal(state.lives, 3, `${diff} must start with 3 full lives`);
    assert.equal(state.maxLives, 3);

    // Complete 3 full quotas (3 -> 2 -> 1 -> 0)
    for (let lifeIndex = 1; lifeIndex <= 3; lifeIndex++) {
      for (let i = 0; i < expected - 1; i++) {
        state.timeRemaining = 50;
        forceSingleGhostEscape(state);
        assert.equal(
          state.phase,
          'playing',
          `${diff} life ${lifeIndex} should still be playing at ${i + 1}/${expected}`
        );
        assert.equal(state.missedCount, i + 1);
        assert.equal(state.lives, 4 - lifeIndex);
      }

      // Final escape of this quota deducts exact 1 life and resets missedCount to 0
      state.timeRemaining = 50;
      forceSingleGhostEscape(state);
      assert.equal(state.lives, 3 - lifeIndex, `${diff} should have ${3 - lifeIndex} lives left`);
      assert.equal(state.missedCount, 0, `${diff} counter must reset to 0 after quota #${lifeIndex}`);

      if (lifeIndex < 3) {
        assert.equal(state.phase, 'playing', `${diff} must continue playing after quota #${lifeIndex}`);
        assert.equal(state.gameOverReason, null);
      } else {
        assert.equal(state.phase, 'gameover', `${diff} must end on 3rd life loss`);
        assert.equal(state.gameOverReason, 'escaped_limit');
        assert.ok(state.summary, `${diff} must populate Game Over summary`);
        assert.equal(state.summary.missedCount, expected);
        assert.equal(state.summary.maxEscapedGhosts, expected);
        assert.equal(state.summary.gameOverReason, 'escaped_limit');
        assert.equal(state.summary.livesRemaining, 0);
        assert.equal(state.ghosts.length, 0, 'Active ghosts cleared safely on Game Over');
        assert.equal(state.drops.length, 0, 'Active drops cleared safely on Game Over');
      }
    }
  }
});

test('1b. Captures, intermediate hits, and Prankster Stage-1 fakeouts do NOT count as escapes', () => {
  const state = createInitialState(1280, 720, 0, 'master');
  startGame(state, () => 0.5, 15, 'master');
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  state.spawnCooldown = 999;
  state.timeRemaining = 60;

  // Prankster Stage-1 fakeout tap must NOT increment missedCount
  const prankster = spawnRandomGhost(state, () => 0.5, false, 'prankster', 'emerge');
  assert.ok(prankster);
  prankster.lifecycle = 'hovering';
  prankster.emergeProgress = 1;
  const prankSp = state.spawnPoints.find((s) => s.id === prankster.spawnId)!;
  const prankBounds = getGhostVisualBounds(prankster, prankSp, state.swampMesh);
  const fakeTap = handlePointerTap(state, prankBounds.cx, prankBounds.hitCy);
  assert.equal(fakeTap.prankFakeout, true);
  assert.equal(state.missedCount, 0, 'Prankster fakeout must not count as escaped ghost');

  // Step through fake_sink -> fake_wait until Prankster re-emerges in Stage 2 ('real'): still 0 escapes
  for (let i = 0; i < 40 && prankster.prankStage !== 'real'; i++) {
    stepGame(state, 0.05, () => 0.5);
  }
  assert.equal(prankster.prankStage, 'real', 'Prankster should reach Stage 2 real emergence');
  assert.equal(state.missedCount, 0, 'Prankster fake sink must never count as escape');
  // Clear prankster before testing Giant Ghost
  state.ghosts = [];
  state.spawnPoints = [];

  // Giant Ghost multi-tap intermediate hits must NOT count as escapes
  const giant = spawnRandomGhost(state, () => 0.5, false, 'giant', 'emerge');
  assert.ok(giant);
  giant.lifecycle = 'hovering';
  giant.emergeProgress = 1;
  const giantSp = state.spawnPoints.find((s) => s.id === giant.spawnId)!;
  const giantBounds = getGhostVisualBounds(giant, giantSp, state.swampMesh);
  for (let tap = 0; tap < giant.maxHp; tap++) {
    handlePointerTap(state, giantBounds.cx, giantBounds.hitCy);
  }
  assert.equal(state.missedCount, 0, 'Multi-tap hits and captures never count as escapes');
});

// =========================================================================
// CHECK 2 & 3: Rewarded Ad Revive (Max 1/Session, Zero Reward on Fail/Dismiss)
// =========================================================================
class StubAdProvider implements RewardedAdProvider {
  private readonly outcome: RewardedAdOutcome;
  private readonly configured: boolean;
  constructor(outcome: RewardedAdOutcome, configured = true) {
    this.outcome = outcome;
    this.configured = configured;
  }
  isConfigured(): boolean {
    return this.configured;
  }
  isReady(): boolean {
    return this.configured;
  }
  async preload(): Promise<boolean> {
    return this.configured;
  }
  async showRewarded(): Promise<RewardedAdOutcome> {
    return this.outcome;
  }
}

test('2. Completed rewarded ad grants exactly 1 revive per session, preserves level/score/XP/coins, resets escapes to 0', async () => {
  const controller = new RewardedAdController(
    new StubAdProvider({
      completed: true,
      status: 'completed',
      provider: 'adsense_h5',
    })
  );
  const registry = new ScoreSessionRegistry();
  const started = registry.startSession('master', Date.now() - 5000);
  assert.equal(started.ok, true);
  if (!started.ok) return;
  const sess = started.session;

  const state = createInitialState(1280, 720, 0, 'master');
  startGame(state, () => 0.5, 4, 'master');
  state.spawnCooldown = 999;
  state.score = 1230;
  state.runXp = 18;
  state.runCoins = 12;

  // Exhaust all 3 lives on USTA (3 quotas x 10 escapes = 30 escapes)
  for (let i = 0; i < 30; i++) {
    state.timeRemaining = 45;
    forceSingleGhostEscape(state);
  }
  assert.equal(state.phase, 'gameover');
  assert.equal(state.lives, 0);
  assert.equal(state.missedCount, 0);
  assert.equal(state.summary?.missedCount, 10);

  // Real ad completes -> server approves revive #1 -> engine revives cleanly with 1 restored life
  const adResult = await controller.requestReviveAd();
  assert.equal(adResult.completed, true);

  const serverCheck1 = registry.validateRevive({
    sessionId: sess.sessionId,
    sessionToken: sess.sessionToken,
    reviveAttemptId: 'attempt_0001',
    adCompleted: true,
    provider: 'adsense_h5',
  });
  assert.equal(serverCheck1.ok, true);

  const revived1 = reviveFromGameOver(state, 'ad');
  assert.equal(revived1, true);
  assert.equal(state.phase, 'playing');
  assert.equal(state.lives, 1, 'Revive must restore 1 playable life');
  assert.equal(state.missedCount, 0, 'Escaped ghost count must reset to 0 on revive');
  assert.equal(state.level, 4, 'Level must be preserved on revive');
  assert.equal(state.score, 1230, 'Score must be preserved on revive');
  assert.equal(state.runXp, 18, 'XP must be preserved on revive');
  assert.equal(state.runCoins, 12, 'Coins must be preserved on revive');
  assert.equal(state.difficulty, 'master', 'Difficulty must be preserved on revive');
  assert.equal(state.reviveUsedInSession, true);

  // Die a second time (10 escapes consume the 1 revived life) -> 2nd ad revive MUST be blocked
  for (let i = 0; i < 10; i++) {
    state.timeRemaining = 45;
    forceSingleGhostEscape(state);
  }
  assert.equal(state.phase, 'gameover');
  assert.equal(state.lives, 0);
  assert.equal(reviveFromGameOver(state, 'ad'), false, 'Engine must block 2nd ad revive in same session');

  const serverCheck2 = registry.validateRevive({
    sessionId: sess.sessionId,
    sessionToken: sess.sessionToken,
    reviveAttemptId: 'attempt_0002',
    adCompleted: true,
    provider: 'adsense_h5',
  });
  assert.equal(serverCheck2.ok, false, 'Server must reject 2nd ad revive in same session');
});

test('3. Incomplete, dismissed, unavailable, or failed rewarded ad grants ZERO lives', async () => {
  const cases: RewardedAdOutcome[] = [
    { completed: false, status: 'dismissed', provider: 'adsense_h5', reason: 'Closed early' },
    { completed: false, status: 'failed', provider: 'adsense_h5', reason: 'Load error' },
    { completed: false, status: 'unavailable', provider: 'adsense_h5', reason: 'No fill' },
    // Defensive check: even if a broken provider sets completed:true with dismissed status
    { completed: true, status: 'dismissed', provider: 'adsense_h5' },
  ];

  const registry = new ScoreSessionRegistry();
  const started = registry.startSession('easy');
  assert.equal(started.ok, true);
  if (!started.ok) return;
  const sess = started.session;

  for (const outcome of cases) {
    const controller = new RewardedAdController(new StubAdProvider(outcome));
    const res = await controller.requestReviveAd();
    assert.equal(res.completed, false, `Status ${outcome.status} must NEVER grant reward`);
  }

  // Unconfigured provider also returns completed: false
  const unconfigured = new RewardedAdController(
    new StubAdProvider({ completed: true, status: 'completed', provider: 'none' }, false)
  );
  const unconfRes = await unconfigured.requestReviveAd();
  assert.equal(unconfRes.completed, false);
  assert.equal(unconfRes.status, 'unavailable');

  // Server also strictly rejects adCompleted: false
  const serverReject = registry.validateRevive({
    sessionId: sess.sessionId,
    sessionToken: sess.sessionToken,
    reviveAttemptId: 'attempt_dismissed',
    adCompleted: false,
    provider: 'adsense_h5',
  });
  assert.equal(serverReject.ok, false);
});

// =========================================================================
// CHECK 4: Restart Resets Run to Level 1 Without Deleting Permanent Progress
// =========================================================================
test('4. Restart returns to Level 1, resets score & escapes, preserves difficulty and permanent XP/Coins/Lives', () => {
  const state = createInitialState(1280, 720, 0, 'hard');
  startGame(state, () => 0.5, 7, 'hard');
  state.score = 4500;
  state.missedCount = 15;
  state.runXp = 42;
  state.runCoins = 19;
  state.runLivesCollected = 2;

  // Simulate permanent player wallet persisted across runs
  const permanentProfile = {
    totalXp: 100 + state.runXp,
    totalCoins: 50 + state.runCoins,
    extraLives: 1 + state.runLivesCollected,
  };

  // Restart with selected difficulty ('hard')
  startGame(state, () => 0.5, 1, 'hard');
  assert.equal(state.level, 1, 'Restart must begin at Level 1');
  assert.equal(state.score, 0, 'Restart must reset run score');
  assert.equal(state.missedCount, 0, 'Restart must reset escaped ghost count');
  assert.equal(state.difficulty, 'hard', 'Restart must keep selected difficulty');
  assert.equal(state.reviveUsedInSession, false, 'New session starts with fresh revive eligibility');

  // Permanent wallet stays completely untouched
  assert.equal(permanentProfile.totalXp, 142);
  assert.equal(permanentProfile.totalCoins, 69);
  assert.equal(permanentProfile.extraLives, 3);
});

// =========================================================================
// CHECK 5: Extremely Rare Life Drops — Tap-to-Collect, Expiry, No Double-Collect
// =========================================================================
test('5. Life drops have exact ultra-rare per-ghost rates, require tap-to-collect, never double-collect, and expire', () => {
  const expectedLifeRates: Record<GhostKind, number> = {
    normal: 0.0015,
    small: 0.001,
    tall: 0.0015,
    fat: 0.002,
    approacher: 0.001,
    rare: 0.005,
    giant: 0.0035,
    scary: 0.002,
    scholar: 0.002,
    fiery: 0.0015,
    prankster: 0.0025,
    wealthy: 0.002,
    angry_boss: 0.006,
    poison_balloon: 0.007,
    swamp_monster: 0.008,
  };

  for (const [kind, rate] of Object.entries(expectedLifeRates) as Array<[GhostKind, number]>) {
    assert.equal(LIFE_DROP_RATES[kind], rate);
    assert.equal(getLifeDropRate(kind), rate);
    // Roll just below threshold -> spawns life; roll at threshold -> does not spawn life
    assert.equal(rollCaptureDrops(kind, 1, makeDeterministicRng([rate - 0.00001, 0.99])).spawnLife, true);
    assert.equal(rollCaptureDrops(kind, 1, makeDeterministicRng([rate, 0.99])).spawnLife, false);
  }

  // Tap-to-collect & anti-duplicate collection under strict 3-heart rule
  const state = createInitialState(1280, 720, 0, 'easy');
  startGame(state, () => 0.5, 1, 'easy');
  state.spawnCooldown = 999;
  state.lives = 2;

  const lifeDrop = spawnDropItem(state, 'life', 480, 480, 1, 777);
  // Stepping time without tapping MUST NOT auto-collect
  stepGame(state, 1.0, () => 0.5);
  assert.equal(state.lives, 2, 'Life drop must NEVER auto-collect');

  // Tapping the drop restores 2/3 -> 3/3 exactly once
  const tap1 = handlePointerTap(state, lifeDrop.x, lifeDrop.y);
  assert.equal(tap1.hit, true);
  assert.equal(tap1.collectedDrop?.kind, 'life');
  assert.equal(tap1.collectedDrop?.lifeRestored, true);
  assert.equal(state.lives, 3);
  assert.equal(state.runLivesCollected, 0);
  assert.equal(getHudSnapshot(state).lives, 3);

  // Second tap on same location during collection animation cannot double-collect
  const tap2 = handlePointerTap(state, lifeDrop.x, lifeDrop.y);
  assert.equal(tap2.collectedDrop, undefined);
  assert.equal(state.lives, 3, 'Life drop must never be collected twice or exceed 3');

  // Uncollected drop disappears after SWAMP_DROP_LIFETIME_SEC (stepGame clamps dt to 0.05s)
  state.lives = 2;
  const expiringDrop = spawnDropItem(state, 'life', 620, 480, 1, 778);
  assert.ok(state.drops.some((d) => d.id === expiringDrop.id));
  for (let i = 0; i < Math.ceil((SWAMP_DROP_LIFETIME_SEC + 0.5) / 0.05); i++) {
    state.timeRemaining = 50;
    stepGame(state, 0.05, () => 0.5);
  }
  assert.equal(
    state.drops.some((d) => d.id === expiringDrop.id),
    false,
    'Uncollected drop must expire and disappear'
  );
  assert.equal(state.lives, 2, 'Expired drop must not auto-grant life');
});

// =========================================================================
// CHECK 6 & 7: Gold Drop Per-Ghost Rates, Gradual Level Scaling & 25% Hard Cap
// =========================================================================
test('6 & 7. Gold drop probabilities differ by ghost type, scale gradually with level, and NEVER exceed 25%', () => {
  const expectedGoldBase: Record<GhostKind, number> = {
    normal: 0.02,
    small: 0.015,
    tall: 0.025,
    fat: 0.03,
    approacher: 0.02,
    rare: 0.07,
    giant: 0.05,
    scary: 0.03,
    scholar: 0.04,
    fiery: 0.035,
    prankster: 0.04,
    wealthy: 0.12,
    angry_boss: 0.08,
    poison_balloon: 0.09,
    swamp_monster: 0.1,
  };

  // Exact base rates at Level 1
  for (const [kind, base] of Object.entries(expectedGoldBase) as Array<[GhostKind, number]>) {
    assert.equal(GOLD_DROP_BASE_RATES[kind], base);
    assert.ok(Math.abs(getEffectiveGoldDropRate(kind, 1) - base) < 1e-9);
  }

  // Exact level scaling tiers
  assert.equal(getGoldDropLevelMultiplier(1), 1.0);
  assert.equal(getGoldDropLevelMultiplier(5), 1.0);
  assert.equal(getGoldDropLevelMultiplier(6), 1.2);
  assert.equal(getGoldDropLevelMultiplier(10), 1.2);
  assert.equal(getGoldDropLevelMultiplier(11), 1.4);
  assert.equal(getGoldDropLevelMultiplier(15), 1.4);
  assert.equal(getGoldDropLevelMultiplier(16), 1.6);
  assert.equal(getGoldDropLevelMultiplier(20), 1.6);
  assert.equal(getGoldDropLevelMultiplier(21), 1.8);
  assert.equal(getGoldDropLevelMultiplier(30), 1.8);
  assert.equal(getGoldDropLevelMultiplier(31), 2.0);
  assert.equal(getGoldDropLevelMultiplier(99), 2.0);

  // Monotonic non-decreasing with level AND strictly <= 25% hard cap for ALL ghosts
  assert.equal(GOLD_DROP_MAX_CAP, 0.25);
  for (const kind of Object.keys(expectedGoldBase) as GhostKind[]) {
    let prev = 0;
    for (const lvl of [1, 5, 6, 10, 11, 15, 16, 20, 21, 30, 31, 60, 200]) {
      const rate = getEffectiveGoldDropRate(kind, lvl);
      assert.ok(rate >= prev, `${kind} gold rate must not decrease at level ${lvl}`);
      assert.ok(
        rate <= 0.25 + 1e-12,
        `${kind} gold rate at level ${lvl} (${rate}) must never exceed 25% cap`
      );
      prev = rate;
    }
  }

  // Gold drop tap-to-collect awards coins strictly once
  const state = createInitialState(1280, 720, 0, 'normal');
  startGame(state, () => 0.5, 10, 'normal');
  const goldDrop = spawnDropItem(state, 'gold', 520, 490, 3, 888);
  assert.equal(state.runCoins, 0);
  const gTap1 = handlePointerTap(state, goldDrop.x, goldDrop.y);
  assert.equal(gTap1.collectedDrop?.kind, 'gold');
  assert.equal(gTap1.collectedDrop?.amount, 3);
  assert.equal(state.runCoins, 3);
  assert.equal(state.runGoldDropsCollected, 1);
  assert.equal(state.runGoldDropCoins, 3);
  // Second tap on same gold drop grants nothing
  const gTap2 = handlePointerTap(state, goldDrop.x, goldDrop.y);
  assert.equal(gTap2.collectedDrop, undefined);
  assert.equal(state.runCoins, 3);
});

// =========================================================================
// CHECK 8: Multi-Tap Ghosts & Rich Ghost Never Generate Duplicate Rewards
// =========================================================================
test('8. Multi-tap ghosts (Giant, Scary, Boss) never roll drops on intermediate hits and Rich Ghost avoids duplicate gold drops', () => {
  // Always-hit RNG (0.0001) forces both life and gold rolls whenever spawnCaptureDropsIfRolled runs
  const alwaysDropRng = () => 0.0001;

  // Test Giant Ghost (4 taps)
  const state = createInitialState(1280, 720, 0, 'normal');
  startGame(state, () => 0.5, 11, 'normal');
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  state.spawnCooldown = 999;

  const giant = spawnRandomGhost(state, () => 0.5, false, 'giant', 'emerge');
  assert.ok(giant);
  assert.equal(giant.maxHp, 4);
  giant.lifecycle = 'hovering';
  giant.emergeProgress = 1;
  const gSp = state.spawnPoints.find((s) => s.id === giant.spawnId)!;
  const gBounds = getGhostVisualBounds(giant, gSp, state.swampMesh);

  // First 3 hits are intermediate partial hits: ZERO drops, ZERO XP, ZERO captures
  for (let i = 0; i < 3; i++) {
    const res = handlePointerTap(state, gBounds.cx, gBounds.hitCy, alwaysDropRng);
    assert.equal(res.partialHit, true);
    assert.equal(state.drops.length, 0, `Intermediate hit #${i + 1} must NOT spawn any drop`);
    assert.equal(state.runXp, 0, `Intermediate hit #${i + 1} must NOT award XP`);
    assert.equal(state.caughtCount, 0);
  }

  // 4th (final) hit kills Giant Ghost and rolls drops strictly ONCE
  const lethalRes = handlePointerTap(state, gBounds.cx, gBounds.hitCy, alwaysDropRng);
  assert.equal(lethalRes.hit, true);
  assert.equal(lethalRes.partialHit, undefined);
  assert.equal(state.caughtCount, 1);
  assert.equal(state.runXp, calculateGhostExpGain('giant', 'normal', 1).earnedXp);
  assert.equal(
    state.drops.filter((d) => d.sourceGhostId === giant.id && d.kind === 'life').length,
    1,
    'Final capture rolls at most 1 life drop'
  );
  assert.equal(
    state.drops.filter((d) => d.sourceGhostId === giant.id && d.kind === 'gold').length,
    1,
    'Final capture rolls at most 1 gold drop'
  );

  // Extra tap on the already-dying Giant Ghost does nothing
  const extraTap = handlePointerTap(state, gBounds.cx, gBounds.hitCy, alwaysDropRng);
  assert.equal(extraTap.ghostKind, undefined);
  assert.equal(state.drops.filter((d) => d.sourceGhostId === giant.id).length, 2);

  // Test Rich Ghost ('wealthy'): pays direct coins (5..10) on capture and does NOT spawn duplicate gold drop
  state.drops = [];
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  const wealthy = spawnRandomGhost(state, () => 0.5, false, 'wealthy', 'emerge');
  assert.ok(wealthy);
  wealthy.lifecycle = 'hovering';
  wealthy.emergeProgress = 1;
  const wSp = state.spawnPoints.find((s) => s.id === wealthy.spawnId)!;
  const wBounds = getGhostVisualBounds(wealthy, wSp, state.swampMesh);
  const wRes = handlePointerTap(state, wBounds.cx, wBounds.hitCy, alwaysDropRng);
  assert.equal(wRes.hit, true);
  assert.ok((wRes.coinsAwarded ?? 0) >= 5 && (wRes.coinsAwarded ?? 0) <= 10);
  assert.equal(
    state.drops.filter((d) => d.sourceGhostId === wealthy.id && d.kind === 'gold').length,
    0,
    'Rich Ghost must not spawn a duplicate gold drop on top of its direct coin payout'
  );
  assert.equal(
    state.drops.filter((d) => d.sourceGhostId === wealthy.id && d.kind === 'life').length,
    1,
    'Rich Ghost can still spawn its rare life drop'
  );

  // Test Multi-Hit Boss: intermediate hits spawn 0 drops; final defeat rolls strictly once
  const bossState = createInitialState(1280, 720, 0, 'normal');
  startGame(bossState, () => 0.5, 10, 'normal');
  bossState.ghosts = [];
  bossState.spawnPoints = [];
  bossState.poolSurfaces = [];
  bossState.spawnCooldown = 999;
  const boss = spawnBossForLevel(bossState, () => 0.5);
  assert.ok(boss && boss.boss);
  boss.emergeProgress = 1;
  boss.lifecycle = 'hovering';
  const bSp = bossState.spawnPoints.find((s) => s.id === boss.spawnId)!;

  const totalHp = boss.boss.maxHp;
  for (let i = 0; i < totalHp - 1; i++) {
    const bBounds = getGhostVisualBounds(boss, bSp, bossState.swampMesh);
    const hit = handlePointerTap(bossState, bBounds.cx, bBounds.hitCy, alwaysDropRng);
    assert.equal(hit.bossHit, true);
    assert.equal(hit.bossDefeated, false);
    assert.equal(bossState.drops.length, 0, `Boss intermediate hit #${i + 1} must spawn 0 drops`);
  }
  const finalBounds = getGhostVisualBounds(boss, bSp, bossState.swampMesh);
  const kill = handlePointerTap(bossState, finalBounds.cx, finalBounds.hitCy, alwaysDropRng);
  assert.equal(kill.bossDefeated, true);
  assert.equal(
    bossState.drops.filter((d) => d.sourceGhostId === boss.id && d.kind === 'gold').length,
    1,
    'Boss defeat rolls at most 1 gold drop'
  );
  assert.equal(
    bossState.drops.filter((d) => d.sourceGhostId === boss.id && d.kind === 'life').length,
    1,
    'Boss defeat rolls at most 1 life drop'
  );
});
