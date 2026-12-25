import type { GameState, GameStepEvents } from './types';

/**
 * Canonical fixed simulation step (60 Hz = 16.6667 ms).
 * Decoupling game physics/timers/movement from visual render rate guarantees that
 * 30 FPS (eco), 50 FPS (balanced), and 60 FPS (high) produce identical ghost speeds,
 * distances, spawn timings, timers, and catch windows.
 */
export const FIXED_SIM_STEP_SEC = 1 / 60;

/** Cap accumulated wall-clock frame delta to prevent spiral-of-death after background/GC stalls. */
export const MAX_ACCUMULATED_DT_SEC = 0.1;

/** Maximum fixed simulation substeps executed in a single rAF callback (50ms max catch-up). */
export const MAX_FIXED_SUBSTEPS_PER_FRAME = 3;

export function createEmptyStepEvents(): GameStepEvents {
  return {
    spawnedBubbles: 0,
    poppedAmbientBubbles: 0,
    emergedGhosts: 0,
    emergedKinds: [],
    bossEmerged: false,
    bossAttacked: false,
    burstGhosts: 0,
    splashdownKinds: [],
    sankGhosts: 0,
    shieldBlockedEscape: false,
    phoenixAutoAttack: undefined,
    leveledUpTo: null,
    endedRound: false,
  };
}

/**
 * Merges a fixed-step `GameStepEvents` batch into an aggregate frame event object
 * so multi-substep frames (e.g. 30 FPS eco mode running 2 x 1/60s substeps) never
 * drop a single audio cue, level-up, phoenix catch, or round-end event.
 */
export function mergeGameStepEvents(target: GameStepEvents, next: GameStepEvents): void {
  target.spawnedBubbles += next.spawnedBubbles;
  target.poppedAmbientBubbles += next.poppedAmbientBubbles;
  target.emergedGhosts += next.emergedGhosts;
  if (next.emergedKinds.length > 0) {
    for (let i = 0; i < next.emergedKinds.length; i++) {
      target.emergedKinds.push(next.emergedKinds[i]);
    }
  }
  if (next.bossEmerged) target.bossEmerged = true;
  if (next.bossAttacked) target.bossAttacked = true;
  target.burstGhosts += next.burstGhosts;
  if (next.splashdownKinds.length > 0) {
    for (let i = 0; i < next.splashdownKinds.length; i++) {
      target.splashdownKinds.push(next.splashdownKinds[i]);
    }
  }
  target.sankGhosts += next.sankGhosts;
  if (next.shieldBlockedEscape) target.shieldBlockedEscape = true;
  if (next.phoenixAutoAttack) {
    target.phoenixAutoAttack = next.phoenixAutoAttack;
  }
  if (next.leveledUpTo !== null) {
    target.leveledUpTo = next.leveledUpTo;
  }
  if (next.endedRound) {
    target.endedRound = true;
  }
}

export class FixedTimestepAccumulator {
  private accumulatorSec = 0;
  private readonly fixedStepSec: number;
  private readonly maxAccumSec: number;
  private readonly maxSubsteps: number;

  constructor(options?: {
    fixedStepSec?: number;
    maxAccumSec?: number;
    maxSubsteps?: number;
  }) {
    this.fixedStepSec = options?.fixedStepSec ?? FIXED_SIM_STEP_SEC;
    this.maxAccumSec = options?.maxAccumSec ?? MAX_ACCUMULATED_DT_SEC;
    this.maxSubsteps = options?.maxSubsteps ?? MAX_FIXED_SUBSTEPS_PER_FRAME;
  }

  public reset(): void {
    this.accumulatorSec = 0;
  }

  public getRemainderSec(): number {
    return this.accumulatorSec;
  }

  /**
   * Feeds a raw wall-clock frame delta (in seconds) and invokes `stepFn(FIXED_SIM_STEP_SEC)`
   * as many deterministic substeps as elapsed. Stops early if `shouldStop()` returns true
   * (e.g. round ended or game paused mid-frame).
   */
  public advance(
    rawDtSec: number,
    stepFn: (fixedDtSec: number) => boolean | void
  ): number {
    if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) {
      return 0;
    }
    const clamped = Math.min(rawDtSec, this.maxAccumSec);
    this.accumulatorSec = Math.min(this.accumulatorSec + clamped, this.maxAccumSec);

    let steps = 0;
    while (this.accumulatorSec + 1e-7 >= this.fixedStepSec && steps < this.maxSubsteps) {
      this.accumulatorSec = Math.max(0, this.accumulatorSec - this.fixedStepSec);
      steps += 1;
      const shouldStop = stepFn(this.fixedStepSec);
      if (shouldStop === true) {
        this.accumulatorSec = 0;
        break;
      }
    }
    return steps;
  }
}

/**
 * Fast zero-allocation check indicating whether the foreground VFX overlay canvas (`fxCanvas`)
 * has any active visual element that needs painting this frame.
 * Note: `fxCanvas` also draws subtle swamp reeds/ability overlays, so we check those accurately
 * before skipping to guarantee 100% identical visuals.
 */
export function hasActiveForegroundVfx(state: GameState): boolean {
  if (
    state.bossAttackFlash > 0.005 ||
    state.abilities.lanternRemaining > 0 ||
    state.abilities.hourglassRemaining > 0 ||
    state.abilities.netRemaining > 0 ||
    state.abilities.netTargetingActive ||
    state.abilities.shieldRemaining > 0 ||
    state.abilities.magnetRemaining > 0 ||
    (state.helperCompanion.activeAttackFx && state.helperCompanion.activeAttackFx.length > 0) ||
    state.drops.length > 0
  ) {
    return true;
  }

  for (let i = 0; i < state.floatingTexts.length; i++) {
    if (state.floatingTexts[i].active) return true;
  }

  for (let i = 0; i < state.ripples.length; i++) {
    const r = state.ripples[i];
    if (r.active && r.shape === 'pop') return true;
  }

  for (let i = 0; i < state.particles.length; i++) {
    if (state.particles[i].active) return true;
  }

  for (let i = 0; i < state.poolSurfaces.length; i++) {
    if (state.poolSurfaces[i].splashImpulse > 0.02) return true;
  }

  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (
      g.isBoss ||
      (g.maxHp > 1 && g.lifecycle !== 'bubbling' && g.lifecycle !== 'dying') ||
      (g.attackTimer !== undefined && g.attackTimer > 0.01) ||
      (g.helperFreezeTimer !== undefined && g.helperFreezeTimer > 0.01) ||
      (g.helperSlowTimer !== undefined && g.helperSlowTimer > 0.01) ||
      (g.helperStunTimer !== undefined && g.helperStunTimer > 0.01)
    ) {
      return true;
    }
  }

  const bursts = state.cosmeticEffects.bursts;
  for (let i = 0; i < bursts.length; i++) {
    if (bursts[i].active) return true;
  }
  const trail = state.cosmeticEffects.trail;
  for (let i = 0; i < trail.length; i++) {
    if (trail[i].active) return true;
  }

  return false;
}
