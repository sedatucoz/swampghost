/**
 * Pure lineup & unlock-state resolver for the Level Complete screen's 5 swamp ghosts.
 * - Levels 1–10 strictly follow the canonical 5-ghost order:
 *   1. Normal, 2. Küçük, 3. Uzun, 4. Şişman, 5. Hızlı (NO Rare ghost).
 * - Levels 11–20 showcase the 5 Gizemli Köy ghosts (Bilge, Korkunç, Alevli, Şakacı, Zengin).
 * - Uses only real game sprites under /assets/ghosts/.
 */

export type VictoryGhostId =
  | 'normal'
  | 'small'
  | 'tall'
  | 'fat'
  | 'fast'
  | 'scholar'
  | 'scary'
  | 'fiery'
  | 'prankster'
  | 'wealthy';

export type VictoryGhostMotionKind = 'normal' | 'small' | 'tall' | 'fat' | 'fast';

export type VictoryGhostRevealState = 'locked' | 'unlocked' | 'newly_unlocked';

export interface VictoryGhostSpec {
  readonly id: VictoryGhostId;
  readonly name: string;
  readonly spriteSrc: string;
  readonly unlockLevel: number;
  readonly motionKind: VictoryGhostMotionKind;
  readonly sizeClass: string;
}

export interface ResolvedVictoryGhost extends VictoryGhostSpec {
  readonly state: VictoryGhostRevealState;
}

export const VICTORY_GHOST_LINEUP_MAP1: readonly VictoryGhostSpec[] = Object.freeze([
  Object.freeze({
    id: 'normal',
    name: 'Normal Hayalet',
    spriteSrc: '/assets/ghosts/normal.png',
    unlockLevel: 1,
    motionKind: 'normal',
    sizeClass: 'h-[86px] sm:h-[94px]',
  }),
  Object.freeze({
    id: 'small',
    name: 'Küçük Hayalet',
    spriteSrc: '/assets/ghosts/small.png',
    unlockLevel: 2,
    motionKind: 'small',
    sizeClass: 'h-[70px] sm:h-[78px]',
  }),
  Object.freeze({
    id: 'tall',
    name: 'Uzun Hayalet',
    spriteSrc: '/assets/ghosts/tall.png',
    unlockLevel: 4,
    motionKind: 'tall',
    sizeClass: 'h-[112px] sm:h-[122px]',
  }),
  Object.freeze({
    id: 'fat',
    name: 'Şişman Hayalet',
    spriteSrc: '/assets/ghosts/fat.png',
    unlockLevel: 5,
    motionKind: 'fat',
    sizeClass: 'h-[92px] sm:h-[100px]',
  }),
  Object.freeze({
    id: 'fast',
    name: 'Hızlı Hayalet',
    spriteSrc: '/assets/ghosts/fast.png',
    unlockLevel: 3,
    motionKind: 'fast',
    sizeClass: 'h-[82px] sm:h-[90px]',
  }),
]);

export const VICTORY_GHOST_LINEUP_MAP2: readonly VictoryGhostSpec[] = Object.freeze([
  Object.freeze({
    id: 'scholar',
    name: 'Bilge Hayalet',
    spriteSrc: '/assets/ghosts/scholar.png',
    unlockLevel: 11,
    motionKind: 'normal',
    sizeClass: 'h-[88px] sm:h-[96px]',
  }),
  Object.freeze({
    id: 'scary',
    name: 'Korkunç Hayalet',
    spriteSrc: '/assets/ghosts/scary.png',
    unlockLevel: 12,
    motionKind: 'small',
    sizeClass: 'h-[86px] sm:h-[94px]',
  }),
  Object.freeze({
    id: 'fiery',
    name: 'Alevli Hayalet',
    spriteSrc: '/assets/ghosts/fiery.png',
    unlockLevel: 13,
    motionKind: 'tall',
    sizeClass: 'h-[100px] sm:h-[108px]',
  }),
  Object.freeze({
    id: 'prankster',
    name: 'Şakacı Hayalet',
    spriteSrc: '/assets/ghosts/prankster.png',
    unlockLevel: 14,
    motionKind: 'fat',
    sizeClass: 'h-[86px] sm:h-[94px]',
  }),
  Object.freeze({
    id: 'wealthy',
    name: 'Zengin Hayalet',
    spriteSrc: '/assets/ghosts/wealthy.png',
    unlockLevel: 15,
    motionKind: 'fast',
    sizeClass: 'h-[88px] sm:h-[96px]',
  }),
]);

export interface ResolveVictoryGhostLineupInput {
  readonly completedLevel: number;
  readonly highestReachedLevel?: number;
  readonly isFirstClearOfLevel?: boolean;
  readonly newlyUnlockedGhostIds?: readonly string[];
}

export function resolveVictoryGhostLineup(
  input: ResolveVictoryGhostLineupInput
): readonly ResolvedVictoryGhost[] {
  const completedLevel = Math.max(1, Math.floor(input.completedLevel));
  const highestReached = Math.max(
    completedLevel,
    Math.floor(input.highestReachedLevel ?? completedLevel)
  );
  const lineup =
    completedLevel <= 10 ? VICTORY_GHOST_LINEUP_MAP1 : VICTORY_GHOST_LINEUP_MAP2;
  const explicitNew = new Set(input.newlyUnlockedGhostIds ?? []);

  return lineup.map((spec) => {
    const isUnlocked = highestReached >= spec.unlockLevel;
    if (!isUnlocked) {
      return { ...spec, state: 'locked' };
    }
    const isNewlyUnlocked =
      explicitNew.has(spec.id) ||
      (Boolean(input.isFirstClearOfLevel) && completedLevel === spec.unlockLevel);
    return {
      ...spec,
      state: isNewlyUnlocked ? 'newly_unlocked' : 'unlocked',
    };
  });
}
