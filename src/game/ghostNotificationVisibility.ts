/**
 * Centralized visibility toggle for in-gameplay ghost notifications.
 *
 * Temporarily hides in-game ghost introduction, level-start, group-unlock,
 * boss-intro, and smart-tutorial notification cards from the active playing HUD
 * without removing or altering any underlying trigger logic, progression state,
 * or notification content.
 *
 * To re-enable all in-gameplay ghost notifications later, flip `visible` to `true`.
 */
export const IN_GAME_GHOST_NOTIFICATIONS_CONFIG = {
  visible: false,
} as const;

export function shouldRenderInGameGhostNotifications(
  overrideVisible?: boolean
): boolean {
  if (typeof overrideVisible === 'boolean') {
    return overrideVisible;
  }
  return IN_GAME_GHOST_NOTIFICATIONS_CONFIG.visible;
}
