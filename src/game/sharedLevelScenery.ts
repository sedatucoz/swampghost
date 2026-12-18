/**
 * Centralized Shared Level Scenery Dispatcher (Works automatically for Levels 1–20 AND future Levels 21+).
 *
 * - Levels 1–10 preserve the exact original Twilight Swamp scenery (with SWAMP GHOST wooden sign).
 * - Levels 11–20 preserve the exact Ancient Ruins scenery (with integrated SWAMP GHOST wooden sign).
 * - Any future level (> 20) automatically resolves a themed chapter scenery so every new level
 *   inherits full environmental rendering and the SWAMP GHOST sign without per-level duplication.
 */
import {
  drawLevel1To10TwilightScenery,
  SWAMP_GHOST_SIGN_TEXT,
} from './levelScenery';
import { drawLevel11To20RuinsScenery } from './level11To20Scenery';

export type SharedLevelSceneryThemeId = 'twilight_swamp' | 'ancient_ruins';

export interface SharedLevelSceneryResolution {
  readonly level: number;
  readonly chapterIndex: number;
  readonly themeId: SharedLevelSceneryThemeId;
  readonly signText: typeof SWAMP_GHOST_SIGN_TEXT;
}

/**
 * Resolves the atmospheric scenery theme and signboard metadata for ANY level number (1..N).
 * Guaranteed backward-compatible for Levels 1–20 and automatically extensible for Levels 21+.
 */
export function resolveSharedLevelScenery(level: number): SharedLevelSceneryResolution {
  const safeLevel = Math.max(1, Math.floor(Number.isFinite(level) ? level : 1));
  const chapterIndex = Math.floor((safeLevel - 1) / 10);
  const themeId: SharedLevelSceneryThemeId =
    chapterIndex % 2 === 0 ? 'twilight_swamp' : 'ancient_ruins';
  return {
    level: safeLevel,
    chapterIndex: chapterIndex + 1,
    themeId,
    signText: SWAMP_GHOST_SIGN_TEXT,
  };
}

/**
 * Draws the shared background scenery strictly behind the living swamp layer for ANY level (1..N).
 */
export function drawSharedLevelBackgroundScenery(
  ctx: CanvasRenderingContext2D,
  level: number,
  width: number,
  height: number,
  horizonY: number,
  nowSeconds: number
): SharedLevelSceneryResolution {
  const resolved = resolveSharedLevelScenery(level);
  if (resolved.themeId === 'twilight_swamp') {
    drawLevel1To10TwilightScenery(ctx, width, height, horizonY, nowSeconds);
  } else {
    drawLevel11To20RuinsScenery(ctx, width, height, horizonY, nowSeconds);
  }
  return resolved;
}
