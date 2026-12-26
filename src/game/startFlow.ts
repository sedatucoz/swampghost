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
  | {
      readonly action: 'start_level_direct';
      readonly difficulty: DifficultyId;
      readonly level: number;
    };

export type PostOpeningIntroDecision = { readonly action: 'enter_main_menu' };

export type PostDifficultyIntroDecision = {
  readonly action: 'start_level_direct';
  readonly difficulty: DifficultyId;
  readonly level: number;
  readonly returnToMainMenu: false;
};

export type MapLevelSelectDecision = {
  readonly action: 'open_start_confirm';
  readonly difficulty: DifficultyId;
  readonly level: number;
  readonly showStartConfirm: true;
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
 * Resolves what happens immediately when the 1st opening video finishes on first install.
 * Rule: Video 1 ALWAYS transitions directly to the Main Screen and NEVER auto-starts Video 2.
 * Video 2 is exclusively triggered when the player clicks the BAŞLAT button on the Main Screen.
 */
export function resolvePostOpeningIntroAction(_params?: {
  difficulty?: DifficultyId;
  shouldPlaySecondIntroVideo?: boolean;
  highestCompletedLevel?: number;
  autostart?: boolean;
}): PostOpeningIntroDecision {
  return { action: 'enter_main_menu' };
}

/**
 * Resolves what happens when the player presses BAŞLAT on the Main Menu.
 * - If the per-difficulty 2nd intro video has not been watched yet, play it once (sole trigger).
 * - Otherwise start the player's next playable level directly (Level 1 on first install,
 *   or current next playable level for returning players) without redirecting to World Map.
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
    action: 'start_level_direct',
    difficulty: params.difficulty,
    level: safeLevel,
  };
}

/**
 * Resolves what happens immediately AFTER the 2nd intro video (DifficultyIntroPlayer)
 * finishes completely:
 * Directly launches the player's target playable level (Level 1 on first install, or next
 * playable level for returning players) without redirecting to World Map or replaying.
 */
export function resolvePostDifficultyIntroAction(params: {
  difficulty: DifficultyId;
  nextPlayableLevel: number;
}): PostDifficultyIntroDecision {
  const safeLevel = Math.max(1, Math.floor(params.nextPlayableLevel));
  return {
    action: 'start_level_direct',
    difficulty: params.difficulty,
    level: safeLevel,
    returnToMainMenu: false,
  };
}

/**
 * Resolves entering any unlocked level from the World Map:
 * ALWAYS opens the existing OYUNA BAŞLA? confirmation modal for the chosen level
 * (displaying that level's newly unlocked ghost if unseen) without changing any other entry flows.
 */
export function resolveMapLevelSelectAction(params: {
  difficulty: DifficultyId;
  level: number;
}): MapLevelSelectDecision {
  return {
    action: 'open_start_confirm',
    difficulty: params.difficulty,
    level: Math.max(1, Math.floor(params.level)),
    showStartConfirm: true,
  };
}

/**
 * Resolves whether OYUNA BAŞLA? should appear during level-to-level continuation.
 * Rule: OYUNA BAŞLA? MUST NEVER repeat automatically between levels when pressing DEVAM ET
 * on LevelCompleteModal.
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
