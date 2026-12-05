/**
 * Pure, zero-GC two-way visual facing balancer for Swamp Ghost characters.
 *
 * Ensures ghosts spawn facing both normal (original) and horizontally mirrored
 * directions at an approximate 50% / 50% ratio while preventing long monotonous
 * streaks of identical facing directions.
 *
 * Strictly visual-only: never alters spawn positions, velocities, hitboxes, or timers.
 */

export const MAX_CONSECUTIVE_SAME_FACING = 3;

export interface GhostFacingBalancer {
  lastMirrored: boolean | null;
  consecutiveSame: number;
  normalCount: number;
  mirroredCount: number;
}

export function createGhostFacingBalancer(): GhostFacingBalancer {
  return {
    lastMirrored: null,
    consecutiveSame: 0,
    normalCount: 0,
    mirroredCount: 0,
  };
}

export function resetGhostFacingBalancer(balancer: GhostFacingBalancer): void {
  balancer.lastMirrored = null;
  balancer.consecutiveSame = 0;
  balancer.normalCount = 0;
  balancer.mirroredCount = 0;
}

/**
 * Selects `false` (normal original orientation) or `true` (horizontally mirrored)
 * with balanced ~50/50 distribution and a hard anti-streak guard (`<= 3` consecutive).
 */
export function pickBalancedGhostMirrored(
  balancer: GhostFacingBalancer,
  rng: () => number = Math.random
): boolean {
  let mirrored: boolean;

  if (
    balancer.lastMirrored !== null &&
    balancer.consecutiveSame >= MAX_CONSECUTIVE_SAME_FACING
  ) {
    // Hard variety guard: never allow >3 identical facings in a row
    mirrored = !balancer.lastMirrored;
  } else {
    // Self-correcting probability centered at 0.50 so short and long runs stay near 50/50
    const countDelta = balancer.normalCount - balancer.mirroredCount;
    let pMirror = 0.5 + countDelta * 0.06;

    // Gentle anti-repeat nudge when the last 2 ghosts faced the same direction
    if (balancer.lastMirrored !== null && balancer.consecutiveSame >= 2) {
      pMirror += balancer.lastMirrored ? -0.1 : 0.1;
    }

    if (pMirror < 0.28) pMirror = 0.28;
    else if (pMirror > 0.72) pMirror = 0.72;

    mirrored = rng() < pMirror;
  }

  if (balancer.lastMirrored === mirrored) {
    balancer.consecutiveSame += 1;
  } else {
    balancer.lastMirrored = mirrored;
    balancer.consecutiveSame = 1;
  }

  if (mirrored) {
    balancer.mirroredCount += 1;
  } else {
    balancer.normalCount += 1;
  }

  return mirrored;
}
