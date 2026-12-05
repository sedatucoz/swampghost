/**
 * Living-swamp palette synchronized 1:1 with :root in src/index.css.
 * Swamp base color (#677F64) is sampled directly from the main green-grey body color
 * of the user's reference ghost artwork, with harmonious highlight (#728B6F) and shadow (#4F624E) tones:
 *   #5A4E4E (flat matte warm taupe background),
 *   #677F64 (reference-sampled swamp surface & ghost body base),
 *   #31364C (crisp slate-navy ink contour, shadows & flat HUD surface),
 *   #CED0DC (luminous eye core & primary UI text),
 *   #F4DBC5 (warm cream eye rim & UI accents).
 */
export const PALETTE = {
  background: '#5A4E4E',
  dark: '#31364C',
  swamp: '#677F64',
  light: '#CED0DC',
  cream: '#F4DBC5',
  /** Semantic aliases mapped onto the unified palette */
  accent: '#F4DBC5',
  secondary: '#5A4E4E',
  muted: '#B2B5C4',
  /** Reference-sampled swamp surface & ghost body color family with crisp #31364C ink contour */
  swampSurface: '#677F64',
  ghostBody: '#677F64',
  ghostBodyHighlight: '#728B6F',
  ghostBodyShadow: '#4F624E',
  ghostEdge: '#31364C',
  ghostEyeLight: '#CED0DC',
  ghostEyeCream: '#F4DBC5',
} as const;

export type PaletteColors = {
  background: string;
  dark: string;
  swamp: string;
  light: string;
  cream: string;
  accent: string;
  secondary: string;
  muted: string;
  swampSurface: string;
  ghostBody: string;
  ghostBodyHighlight: string;
  ghostBodyShadow: string;
  ghostEdge: string;
  ghostEyeLight: string;
  ghostEyeCream: string;
};

export const CSS_COLOR_VARS = {
  background: 'var(--color-background)',
  dark: 'var(--color-dark)',
  swamp: 'var(--color-swamp)',
  light: 'var(--color-light)',
  cream: 'var(--color-cream)',
  accent: 'var(--color-accent)',
  secondary: 'var(--color-secondary)',
  muted: 'var(--color-muted)',
  swampSurface: 'var(--color-swamp-surface)',
  ghostBody: 'var(--color-ghost-body)',
  ghostBodyHighlight: 'var(--color-ghost-body-highlight)',
  ghostBodyShadow: 'var(--color-ghost-body-shadow)',
  ghostEdge: 'var(--color-ghost-edge)',
  ghostEyeLight: 'var(--color-ghost-eye-light)',
  ghostEyeCream: 'var(--color-ghost-eye-cream)',
} as const;

/**
 * Reads live color values from the centralized :root CSS variables so Canvas2D
 * stays strictly synchronized with the single source of truth in src/index.css.
 */
export function readCssPalette(): PaletteColors {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { ...PALETTE };
  }
  const styles = window.getComputedStyle(document.documentElement);
  const read = (varName: string, fallback: string): string => {
    const val = styles.getPropertyValue(varName).trim();
    return val || fallback;
  };
  const swampSurface = read('--color-swamp-surface', PALETTE.swampSurface);
  return {
    background: read('--color-background', PALETTE.background),
    dark: read('--color-dark', PALETTE.dark),
    swamp: read('--color-swamp', PALETTE.swamp),
    light: read('--color-light', PALETTE.light),
    cream: read('--color-cream', PALETTE.cream),
    accent: read('--color-accent', PALETTE.accent),
    secondary: read('--color-secondary', PALETTE.secondary),
    muted: read('--color-muted', PALETTE.muted),
    swampSurface,
    ghostBody: read('--color-ghost-body', PALETTE.ghostBody),
    ghostBodyHighlight: read('--color-ghost-body-highlight', PALETTE.ghostBodyHighlight),
    ghostBodyShadow: read('--color-ghost-body-shadow', PALETTE.ghostBodyShadow),
    ghostEdge: read('--color-ghost-edge', PALETTE.ghostEdge),
    ghostEyeLight: read('--color-ghost-eye-light', PALETTE.ghostEyeLight),
    ghostEyeCream: read('--color-ghost-eye-cream', PALETTE.ghostEyeCream),
  };
}
