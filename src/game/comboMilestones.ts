/**
 * Pure visual feedback & milestone tracker for gameplay Combo streaks.
 * Strictly visual/audio feedback only — NEVER modifies score math, economy, or rewards.
 *
 * Milestones:
 * - 5x:  Small light flash
 * - 10x: Screen-edge energy wave
 * - 20x: Magical particle burst
 * - 30x: Stronger energy effect + combo badge scale/shake animation
 * - 50x: Grand special combo celebration
 */

export const COMBO_VISUAL_MILESTONES = [5, 10, 20, 30, 50] as const;
export type ComboMilestoneValue = (typeof COMBO_VISUAL_MILESTONES)[number];

export interface ComboVisualTrackerState {
  readonly lastStreak: number;
  readonly reachedMilestones: readonly ComboMilestoneValue[];
}

export interface ComboVisualTransition {
  readonly nextState: ComboVisualTrackerState;
  /** True only when a brand-new combo begins (0 -> >= 1) */
  readonly comboStarted: boolean;
  /** True when an active combo breaks back to 0 */
  readonly comboBroken: boolean;
  /** Newly crossed milestone (fires at most once per streak; resets on break) */
  readonly triggeredMilestone: ComboMilestoneValue | null;
  /** Continuous subtle edge-glow tier as combo rises (0 = none, 1..3 = rising glow) */
  readonly edgeGlowTier: 0 | 1 | 2 | 3;
}

export interface ComboMilestoneVisualMeta {
  readonly milestone: ComboMilestoneValue;
  readonly label: string;
  readonly kind: 'small_flash' | 'edge_wave' | 'particle_burst' | 'strong_energy_shake' | 'grand_celebration';
  readonly durationMs: number;
  readonly shakesComboBadge: boolean;
}

export const COMBO_MILESTONE_META: Readonly<
  Record<ComboMilestoneValue, ComboMilestoneVisualMeta>
> = Object.freeze({
  5: Object.freeze({
    milestone: 5,
    label: '5x KOMBO!',
    kind: 'small_flash',
    durationMs: 650,
    shakesComboBadge: false,
  }),
  10: Object.freeze({
    milestone: 10,
    label: '10x ENERJİ!',
    kind: 'edge_wave',
    durationMs: 950,
    shakesComboBadge: false,
  }),
  20: Object.freeze({
    milestone: 20,
    label: '20x BÜYÜLÜ KOMBO!',
    kind: 'particle_burst',
    durationMs: 1100,
    shakesComboBadge: false,
  }),
  30: Object.freeze({
    milestone: 30,
    label: '30x GÜÇ PATLAMASI!',
    kind: 'strong_energy_shake',
    durationMs: 1200,
    shakesComboBadge: true,
  }),
  50: Object.freeze({
    milestone: 50,
    label: '50x EFSANE KOMBO!',
    kind: 'grand_celebration',
    durationMs: 1500,
    shakesComboBadge: true,
  }),
});

export function createInitialComboVisualTrackerState(): ComboVisualTrackerState {
  return {
    lastStreak: 0,
    reachedMilestones: [],
  };
}

export function getComboEdgeGlowTier(streak: number): 0 | 1 | 2 | 3 {
  const s = Math.max(0, Math.floor(streak));
  if (s >= 20) return 3;
  if (s >= 10) return 2;
  if (s >= 3) return 1;
  return 0;
}

export function evaluateComboVisualTransition(
  prev: ComboVisualTrackerState,
  currentStreak: number
): ComboVisualTransition {
  const s = Math.max(0, Math.floor(Number.isFinite(currentStreak) ? currentStreak : 0));

  // Combo broken or reset: clear reached milestones so re-reaching them triggers cleanly again
  if (s === 0) {
    return {
      nextState: createInitialComboVisualTrackerState(),
      comboStarted: false,
      comboBroken: prev.lastStreak > 0,
      triggeredMilestone: null,
      edgeGlowTier: 0,
    };
  }

  const comboStarted = prev.lastStreak === 0 && s >= 1;
  const reachedSet = new Set<ComboMilestoneValue>(prev.reachedMilestones);
  let triggeredMilestone: ComboMilestoneValue | null = null;

  for (const milestone of COMBO_VISUAL_MILESTONES) {
    if (s >= milestone && !reachedSet.has(milestone)) {
      reachedSet.add(milestone);
      triggeredMilestone = milestone;
    }
  }

  return {
    nextState: {
      lastStreak: s,
      reachedMilestones: Array.from(reachedSet).sort((a, b) => a - b),
    },
    comboStarted,
    comboBroken: false,
    triggeredMilestone,
    edgeGlowTier: getComboEdgeGlowTier(s),
  };
}
