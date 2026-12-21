// ============================================================================
// Swamp Ghost — Pause-Safe Notification Lock Coordinator
// ============================================================================
// Ensures in-game informational notices (e.g. Case B new-ghost intro notices,
// item gift tutorials) safely pause gameplay while visible and resume cleanly
// ONLY when:
//   1. All active notification pause locks have been released, AND
//   2. Gameplay was actually running ('playing') before the first lock opened.
//
// If the game was already manually paused beforehand, closing a notification
// will NEVER auto-resume gameplay.
// ============================================================================

import type { GamePhase } from './types';

export type NotificationPauseLockId = 'ghost_intro' | 'item_gift' | (string & {});

export type NotificationPauseAction = 'pause' | 'resume' | 'none';

export interface NotificationPauseGuardState {
  readonly activeLocks: readonly string[];
  readonly shouldResumeWhenUnlocked: boolean;
}

export interface NotificationPauseTransition {
  readonly nextState: NotificationPauseGuardState;
  readonly action: NotificationPauseAction;
}

export interface AcquireNotificationPauseOptions {
  /**
   * Set to true when the trigger site (e.g. SwampCanvas onItemIntroReady)
   * has already transitioned the simulation from 'playing' -> 'paused'
   * right before notifying React.
   */
  readonly alreadyPausedByTrigger?: boolean;
}

export function createNotificationPauseGuardState(): NotificationPauseGuardState {
  return Object.freeze({
    activeLocks: Object.freeze([]),
    shouldResumeWhenUnlocked: false,
  });
}

export function resetNotificationPauseGuard(): NotificationPauseGuardState {
  return createNotificationPauseGuardState();
}

export function hasActiveNotificationPauseLock(state: NotificationPauseGuardState): boolean {
  return state.activeLocks.length > 0;
}

export function acquireNotificationPauseLock(
  state: NotificationPauseGuardState,
  lockId: NotificationPauseLockId,
  phaseBeforeNotification: GamePhase,
  options?: AcquireNotificationPauseOptions
): NotificationPauseTransition {
  if (!lockId) {
    return { nextState: state, action: 'none' };
  }

  // Idempotent if this exact lock is already active
  if (state.activeLocks.includes(lockId)) {
    return { nextState: state, action: 'none' };
  }

  const nextLocks = Object.freeze([...state.activeLocks, lockId]);

  // First lock acquired: capture whether gameplay was actively running
  if (state.activeLocks.length === 0) {
    const wasPlaying = phaseBeforeNotification === 'playing';
    const nextState: NotificationPauseGuardState = Object.freeze({
      activeLocks: nextLocks,
      shouldResumeWhenUnlocked: wasPlaying,
    });

    if (wasPlaying && !options?.alreadyPausedByTrigger) {
      return { nextState, action: 'pause' };
    }

    return { nextState, action: 'none' };
  }

  // Additional overlapping/stacked lock: preserve original pre-lock pause status
  return {
    nextState: Object.freeze({
      activeLocks: nextLocks,
      shouldResumeWhenUnlocked: state.shouldResumeWhenUnlocked,
    }),
    action: 'none',
  };
}

export function releaseNotificationPauseLock(
  state: NotificationPauseGuardState,
  lockId: NotificationPauseLockId
): NotificationPauseTransition {
  if (!lockId || !state.activeLocks.includes(lockId)) {
    return { nextState: state, action: 'none' };
  }

  const remaining = Object.freeze(state.activeLocks.filter((id) => id !== lockId));

  // Another notification lock is still open — stay paused!
  if (remaining.length > 0) {
    return {
      nextState: Object.freeze({
        activeLocks: remaining,
        shouldResumeWhenUnlocked: state.shouldResumeWhenUnlocked,
      }),
      action: 'none',
    };
  }

  const shouldResume = state.shouldResumeWhenUnlocked;
  return {
    nextState: createNotificationPauseGuardState(),
    action: shouldResume ? 'resume' : 'none',
  };
}
