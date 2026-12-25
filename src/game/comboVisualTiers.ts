/**
 * Pure 6-Tier Combo UI & Excited Küçük Hayalet Mascot State Resolver (Sec 19, 20, 21).
 *
 * Strictly scoped to the HUD Combo badge & Combo mascot visual presentation:
 * - Never alters gameplay mechanics, scoring, spawn rules, or in-game ghost rendering.
 * - Resets cleanly to Tier 0 (idle) whenever combo breaks (`streak < 2`).
 */

export type ComboVisualTier = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface ComboVisualTierSpec {
  readonly tier: ComboVisualTier;
  readonly id: 'idle' | 'tier1' | 'tier2' | 'tier3' | 'tier4' | 'tier5' | 'tier6';
  readonly minStreak: number;
  readonly maxStreak: number | null;
  /** CSS class applied to the Combo HUD card container */
  readonly cardClass: string;
  /** CSS class applied to the Combo value / label text */
  readonly textClass: string;
  /** CSS class applied to the Combo panel's Küçük Hayalet mascot ONLY */
  readonly mascotClass: string;
  /** Shows the brief light sweep across the Combo badge (Tier 2+) */
  readonly hasLightSweep: boolean;
  /** Shows animated energy circulation around the Combo frame (Tier 3+) */
  readonly hasEnergyFrame: boolean;
  /** Shows subtle expanding energy ring behind the Combo badge (Tier 4+) */
  readonly hasExpandingRing: boolean;
  /** Shows golden floating sparkles around the Combo badge & mascot (Tier 5+) */
  readonly hasGoldenSparkles: boolean;
  /** Shows short non-blocking screen accent / celebratory burst (Tier 5-6) */
  readonly hasScreenAccent: boolean;
  /** Celebratory Tier 6 burst + victory pose */
  readonly isMaxCelebration: boolean;
}

export const COMBO_HUD_MASCOT_SPRITE_SRC = '/assets/ghosts/small.png';

export const COMBO_VISUAL_TIER_SPECS: Readonly<Record<ComboVisualTier, ComboVisualTierSpec>> =
  Object.freeze({
    0: {
      tier: 0,
      id: 'idle',
      minStreak: 0,
      maxStreak: 1,
      cardClass: '',
      textClass: '',
      mascotClass: 'swamp-combo-mascot-idle',
      hasLightSweep: false,
      hasEnergyFrame: false,
      hasExpandingRing: false,
      hasGoldenSparkles: false,
      hasScreenAccent: false,
      isMaxCelebration: false,
    },
    1: {
      // 2-4 Combo: gentle text pulse; mascot gentle sway & cheerful mini-bob
      tier: 1,
      id: 'tier1',
      minStreak: 2,
      maxStreak: 4,
      cardClass: 'swamp-combo-ui-tier1',
      textClass: 'swamp-combo-text-tier1',
      mascotClass: 'swamp-combo-mascot-tier1',
      hasLightSweep: false,
      hasEnergyFrame: false,
      hasExpandingRing: false,
      hasGoldenSparkles: false,
      hasScreenAccent: false,
      isMaxCelebration: false,
    },
    2: {
      // 5-9 Combo: purple-gold glow + brief light sweep; mascot faster sway & light hop
      tier: 2,
      id: 'tier2',
      minStreak: 5,
      maxStreak: 9,
      cardClass: 'swamp-combo-ui-tier2',
      textClass: 'swamp-combo-text-tier2',
      mascotClass: 'swamp-combo-mascot-tier2',
      hasLightSweep: true,
      hasEnergyFrame: false,
      hasExpandingRing: false,
      hasGoldenSparkles: false,
      hasScreenAccent: false,
      isMaxCelebration: false,
    },
    3: {
      // 10-19 Combo: energy circulation around frame + subtle shake; mascot excited bounce + sparkle
      tier: 3,
      id: 'tier3',
      minStreak: 10,
      maxStreak: 19,
      cardClass: 'swamp-combo-ui-tier3',
      textClass: 'swamp-combo-text-tier3',
      mascotClass: 'swamp-combo-mascot-tier3',
      hasLightSweep: true,
      hasEnergyFrame: true,
      hasExpandingRing: false,
      hasGoldenSparkles: false,
      hasScreenAccent: false,
      isMaxCelebration: false,
    },
    4: {
      // 20-29 Combo: stronger light burst + expanding ring; mascot energetic motion + strong highlight
      tier: 4,
      id: 'tier4',
      minStreak: 20,
      maxStreak: 29,
      cardClass: 'swamp-combo-ui-tier4',
      textClass: 'swamp-combo-text-tier4',
      mascotClass: 'swamp-combo-mascot-tier4',
      hasLightSweep: true,
      hasEnergyFrame: true,
      hasExpandingRing: true,
      hasGoldenSparkles: false,
      hasScreenAccent: false,
      isMaxCelebration: false,
    },
    5: {
      // 30-49 Combo: golden sparkles + pronounced screen accent; mascot rapid excitement + golden sparkles
      tier: 5,
      id: 'tier5',
      minStreak: 30,
      maxStreak: 49,
      cardClass: 'swamp-combo-ui-tier5',
      textClass: 'swamp-combo-text-tier5',
      mascotClass: 'swamp-combo-mascot-tier5',
      hasLightSweep: true,
      hasEnergyFrame: true,
      hasExpandingRing: true,
      hasGoldenSparkles: true,
      hasScreenAccent: true,
      isMaxCelebration: false,
    },
    6: {
      // 50+ Combo: special Combo animation + intense brief energy burst; mascot celebratory victory pose
      tier: 6,
      id: 'tier6',
      minStreak: 50,
      maxStreak: null,
      cardClass: 'swamp-combo-ui-tier6',
      textClass: 'swamp-combo-text-tier6',
      mascotClass: 'swamp-combo-mascot-tier6',
      hasLightSweep: true,
      hasEnergyFrame: true,
      hasExpandingRing: true,
      hasGoldenSparkles: true,
      hasScreenAccent: true,
      isMaxCelebration: true,
    },
  });

export function resolveComboVisualTier(streak: number): ComboVisualTier {
  const safe = Number.isFinite(streak) ? Math.max(0, Math.floor(streak)) : 0;
  if (safe >= 50) return 6;
  if (safe >= 30) return 5;
  if (safe >= 20) return 4;
  if (safe >= 10) return 3;
  if (safe >= 5) return 2;
  if (safe >= 2) return 1;
  return 0;
}

export function getComboVisualTierSpec(streak: number): ComboVisualTierSpec {
  return COMBO_VISUAL_TIER_SPECS[resolveComboVisualTier(streak)];
}
