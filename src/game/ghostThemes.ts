import { CHARACTER_REGISTRY, type GhostTheme } from './characters';
import type { GhostKind } from './types';

export type { GhostTheme };

export const SIGNATURE_SWAMP_THEME: GhostTheme = CHARACTER_REGISTRY.normal.theme;

export const GHOST_THEMES: Record<GhostKind, GhostTheme> = {
  normal: CHARACTER_REGISTRY.normal.theme,
  small: CHARACTER_REGISTRY.small.theme,
  tall: CHARACTER_REGISTRY.tall.theme,
  fat: CHARACTER_REGISTRY.fat.theme,
  approacher: CHARACTER_REGISTRY.approacher.theme,
  rare: CHARACTER_REGISTRY.rare.theme,
  giant: CHARACTER_REGISTRY.giant.theme,
  scary: CHARACTER_REGISTRY.scary.theme,
  scholar: CHARACTER_REGISTRY.scholar.theme,
  fiery: CHARACTER_REGISTRY.fiery.theme,
  prankster: CHARACTER_REGISTRY.prankster.theme,
  wealthy: CHARACTER_REGISTRY.wealthy.theme,
  angry_boss: CHARACTER_REGISTRY.angry_boss.theme,
  poison_balloon: CHARACTER_REGISTRY.poison_balloon.theme,
  swamp_monster: CHARACTER_REGISTRY.swamp_monster.theme,
};
