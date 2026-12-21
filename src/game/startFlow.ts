import type { DifficultyId } from './difficulty';

export type StartFlowLaunchMode = 'direct_play' | 'start_confirm';

export interface PendingArenaLaunch {
  readonly difficulty: DifficultyId;
  readonly level: number;
  readonly mode: StartFlowLaunchMode;
  readonly nonce: number;
}

export type MainMenuStartDecision =
  | { readonly action: 'play_difficulty_intro'; readonly difficulty: DifficultyId }
  | { readonly action: 'open_start_confirm'; readonly difficulty: DifficultyId; readonly level: number };

export type PostDifficultyIntroDecision = {
  readonly action: 'launch_level_direct';
  readonly difficulty: DifficultyId;
  readonly level: number;
  readonly showStartConfirm: false;
  readonly returnToMainMenu: false;
};

export type PostLevelContinueFlowDecision =
  | {
      readonly action: 'start_next_level_direct';
      readonly difficulty: DifficultyId;
      readonly nextLevel: number;
      readonly showStartConfirm: false;
    }
  | {
      readonly action: 'open_world_map';
      readonly difficulty: DifficultyId;
      readonly showStartConfirm: false;
    };

/**
 * Resolves what happens when the player presses BAŞLA on the Main Menu.
 * - If the per-difficulty 2nd intro video must play, play it first.
 * - Otherwise open the single session-entry OYUNA BAŞLA? confirmation over the frozen arena.
 */
export function resolveMainMenuStartAction(params: {
  difficulty: DifficultyId;
  nextPlayableLevel: number;
  shouldPlayIntroVideo: boolean;
}): MainMenuStartDecision {
  const safeLevel = Math.max(1, Math.floor(params.nextPlayableLevel));
  if (params.shouldPlayIntroVideo) {
    return {
      action: 'play_difficulty_intro',
      difficulty: params.difficulty,
    };
  }
  return {
    action: 'open_start_confirm',
    difficulty: params.difficulty,
    level: safeLevel,
  };
}

/**
 * Resolves what happens immediately when the 2nd intro video (DifficultyIntroPlayer) ends.
 * Enters the next playable level directly without bouncing back to the Main Menu
 * and without requiring a second BAŞLA -> OYUNA BAŞLA? -> DEVAM ET cycle.
 */
export function resolvePostDifficultyIntroAction(params: {
  difficulty: DifficultyId;
  nextPlayableLevel: number;
}): PostDifficultyIntroDecision {
  const safeLevel = Math.max(1, Math.floor(params.nextPlayableLevel));
  return {
    action: 'launch_level_direct',
    difficulty: params.difficulty,
    level: safeLevel,
    showStartConfirm: false,
    returnToMainMenu: false,
  };
}

/**
 * Resolves whether OYUNA BAŞLA? should appear during level-to-level continuation.
 * Rule: OYUNA BAŞLA? is strictly a Main Menu session-entry confirmation and MUST NEVER
 * repeat between levels when pressing DEVAM ET on LevelCompleteModal or launching from the Map.
 */
export function shouldShowStartConfirmBetweenLevels(): false {
  return false;
}

/**
 * Creates a PendingArenaLaunch token so App.tsx can safely defer imperative SwampCanvas calls
 * until after DifficultyIntroPlayer unmounts and SwampCanvas is guaranteed to be mounted.
 */
export function createPendingArenaLaunch(
  difficulty: DifficultyId,
  level: number,
  mode: StartFlowLaunchMode,
  nonce: number
): PendingArenaLaunch {
  return {
    difficulty,
    level: Math.max(1, Math.floor(level)),
    mode,
    nonce,
  };
}
