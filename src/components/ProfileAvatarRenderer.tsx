import React from 'react';
import { getHelperSpritePath, PHOENIX_HELPER_ID } from '../game/helperCompanion';
import type { ProfileAvatarOption } from '../game/profileAvatar';
import { PhoenixGhostArt } from './PhoenixGhostArt';
import { SwampGhostSprite } from './SwampGhostSprite';

interface ProfileAvatarRendererProps {
  avatar: ProfileAvatarOption;
  className?: string;
}

/**
 * Renders the player's currently selected Profile Ghost Avatar cleanly inside
 * any circular crest or collection card.
 *
 * - Default first-launch avatar renders the classic Normal Ghost (`kind="normal"`).
 * - Discovered collection ghosts render their authentic `SwampGhostSprite`.
 * - Owned helper ghosts render their authentic evolution-stage sprite (or Phoenix art).
 */
export function ProfileAvatarRenderer({
  avatar,
  className = 'w-10 h-10',
}: ProfileAvatarRendererProps) {
  if (avatar.source === 'helper' && avatar.helperId) {
    if (avatar.helperId === PHOENIX_HELPER_ID) {
      return <PhoenixGhostArt className={className} />;
    }
    const src = avatar.spritePath ?? getHelperSpritePath(avatar.helperId, avatar.helperLevel ?? 1);
    return (
      <img
        src={src}
        alt={avatar.name}
        draggable={false}
        decoding="async"
        className={`${className} object-contain select-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.55)]`}
      />
    );
  }

  return (
    <SwampGhostSprite
      kind={avatar.ghostKind ?? 'normal'}
      className={className}
      ariaLabel={avatar.name}
    />
  );
}
