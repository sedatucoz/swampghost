/**
 * Pure, zero-GC 3-zone rear spawn balancer for Swamp Ghost (Levels 1–50, all 5 difficulties).
 *
 * Diversifies normal and special ghost emergence across three balanced rear swamp regions:
 * - 'left'   (Arka Sol)
 * - 'center' (Arka Orta — preserves existing center emergence)
 * - 'right'  (Arka Sağ)
 *
 * Guarantees:
 * - Random yet balanced distribution across all three zones.
 * - Hard anti-streak guard (never more than MAX_CONSECUTIVE_SAME_SPAWN_ZONE in a row).
 * - Active-ghost diversity bias so simultaneous ghosts prefer distinct regions whenever possible.
 * - Strictly isolated from Boss spawning, difficulty balance, spawn intervals, and perspective sizes.
 */

export type RearSpawnZone = 'left' | 'center' | 'right';

export const REAR_SPAWN_ZONES: readonly RearSpawnZone[] = ['left', 'center', 'right'];

export const MAX_CONSECUTIVE_SAME_SPAWN_ZONE = 2;

export interface SpawnZoneBalancer {
  lastZone: RearSpawnZone | null;
  consecutiveSame: number;
  counts: Record<RearSpawnZone, number>;
}

export function createSpawnZoneBalancer(): SpawnZoneBalancer {
  return {
    lastZone: null,
    consecutiveSame: 0,
    counts: {
      left: 0,
      center: 0,
      right: 0,
    },
  };
}

export function resetSpawnZoneBalancer(balancer: SpawnZoneBalancer): void {
  balancer.lastZone = null;
  balancer.consecutiveSame = 0;
  balancer.counts.left = 0;
  balancer.counts.center = 0;
  balancer.counts.right = 0;
}

export function recordSpawnZone(balancer: SpawnZoneBalancer, zone: RearSpawnZone): void {
  if (balancer.lastZone === zone) {
    balancer.consecutiveSame += 1;
  } else {
    balancer.lastZone = zone;
    balancer.consecutiveSame = 1;
  }
  balancer.counts[zone] += 1;
}

/**
 * Classifies a normalized screen X coordinate (0..1) into one of the three horizontal zones.
 */
export function classifySpawnZoneFromNx(nx: number): RearSpawnZone {
  if (nx < 0.39) return 'left';
  if (nx > 0.61) return 'right';
  return 'center';
}

/**
 * Splits a safe horizontal swamp interval [minX, maxX] into three equal balanced sub-ranges
 * corresponding to rear-left, rear-center, and rear-right.
 */
export function getZoneXRange(
  zone: RearSpawnZone,
  minX: number,
  maxX: number
): { min: number; max: number } {
  const span = Math.max(1, maxX - minX);
  const third = span / 3;
  if (zone === 'left') {
    return { min: minX, max: minX + third };
  }
  if (zone === 'right') {
    return { min: minX + third * 2, max: maxX };
  }
  return { min: minX + third, max: minX + third * 2 };
}

/**
 * Returns the perspective approach lane range (-0.82..+0.82) for each rear spawn zone.
 * - 'center' preserves the classic center corridor.
 * - 'left' and 'right' anchor distinctly in the rear-left and rear-right swamp corridors.
 */
export function getApproachZoneLaneRange(zone: RearSpawnZone): { min: number; max: number } {
  if (zone === 'left') {
    return { min: -0.82, max: -0.62 };
  }
  if (zone === 'right') {
    return { min: 0.62, max: 0.82 };
  }
  return { min: -0.24, max: 0.24 };
}

/**
 * Computes the horizontal perspective spread factor for an approaching ghost.
 * - Unspecified (`undefined`) or `'center'` preserves the exact legacy center fan-out formula.
 * - `'left'` and `'right'` start visibly in rear-left / rear-right (0.52 spread at horizon)
 *   and smoothly widen outward to 1.0 (~1.92x fan-out) as the ghost approaches the foreground,
 *   preserving both rear-side emergence and true 1/Z perspective expansion.
 */
export function getApproachZoneSpreadFactor(
  zone: RearSpawnZone | undefined,
  depthCurve: number
): number {
  const clampedDepth = Math.min(1.18, depthCurve);
  if (zone === 'left' || zone === 'right') {
    return 0.52 + clampedDepth * 0.48;
  }
  return 0.36 + clampedDepth * 0.64;
}

/**
 * Picks the next rear spawn zone ('left' | 'center' | 'right') with:
 * 1. Random yet balanced long-run distribution across all 3 zones.
 * 2. Hard anti-streak guard (`consecutiveSame <= MAX_CONSECUTIVE_SAME_SPAWN_ZONE`).
 * 3. Strong active-ghost diversity bias so concurrent ghosts spread across distinct zones.
 */
export function pickBalancedRearSpawnZone(
  balancer: SpawnZoneBalancer,
  activeZones: readonly RearSpawnZone[],
  rng: () => number = Math.random
): RearSpawnZone {
  let activeLeft = 0;
  let activeCenter = 0;
  let activeRight = 0;
  for (let i = 0; i < activeZones.length; i++) {
    const z = activeZones[i];
    if (z === 'left') activeLeft += 1;
    else if (z === 'right') activeRight += 1;
    else activeCenter += 1;
  }

  const activeCounts: Record<RearSpawnZone, number> = {
    left: activeLeft,
    center: activeCenter,
    right: activeRight,
  };

  const minCount = Math.min(balancer.counts.left, balancer.counts.center, balancer.counts.right);

  // Check whether at least one non-streak-blocked zone currently has 0 active ghosts
  let hasEmptyAllowedZone = false;
  for (let i = 0; i < REAR_SPAWN_ZONES.length; i++) {
    const zone = REAR_SPAWN_ZONES[i];
    const blockedByStreak =
      balancer.lastZone === zone && balancer.consecutiveSame >= MAX_CONSECUTIVE_SAME_SPAWN_ZONE;
    if (!blockedByStreak && activeCounts[zone] === 0) {
      hasEmptyAllowedZone = true;
      break;
    }
  }

  let wLeft = 0;
  let wCenter = 0;
  let wRight = 0;

  for (let i = 0; i < REAR_SPAWN_ZONES.length; i++) {
    const zone = REAR_SPAWN_ZONES[i];
    const blockedByStreak =
      balancer.lastZone === zone && balancer.consecutiveSame >= MAX_CONSECUTIVE_SAME_SPAWN_ZONE;
    if (blockedByStreak) {
      continue;
    }

    let weight = 1.0;

    // Self-correcting count balance so left, center, and right stay evenly represented
    const excess = balancer.counts[zone] - minCount;
    if (excess === 0) {
      weight *= 1.45;
    } else {
      weight *= Math.pow(0.60, Math.min(4, excess));
    }

    // Gentle anti-repeat dampening after 1 occurrence (keeps randomness without long runs)
    if (balancer.lastZone === zone && balancer.consecutiveSame >= 1) {
      weight *= 0.42;
    }

    // Strongly prefer zones not currently occupied by another live ghost
    const occupied = activeCounts[zone];
    if (occupied > 0) {
      weight *= hasEmptyAllowedZone ? Math.pow(0.08, occupied) : Math.pow(0.45, occupied);
    }

    if (zone === 'left') wLeft = weight;
    else if (zone === 'center') wCenter = weight;
    else wRight = weight;
  }

  const totalWeight = wLeft + wCenter + wRight;
  let chosen: RearSpawnZone;

  if (totalWeight <= 0) {
    // Defensive fallback: pick the least-used zone that isn't lastZone
    chosen = balancer.lastZone === 'left' ? 'center' : 'left';
  } else {
    const roll = rng() * totalWeight;
    if (roll < wLeft) {
      chosen = 'left';
    } else if (roll < wLeft + wCenter) {
      chosen = 'center';
    } else {
      chosen = 'right';
    }
  }

  recordSpawnZone(balancer, chosen);
  return chosen;
}
