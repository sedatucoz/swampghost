import type { GhostKind } from './types';

export type CoreReferenceGhostKind =
  | 'normal'
  | 'small'
  | 'tall'
  | 'fat'
  | 'approacher'
  | 'rare'
  | 'giant'
  | 'scary'
  | 'scholar'
  | 'fiery'
  | 'prankster'
  | 'wealthy'
  | 'angry_boss'
  | 'poison_balloon'
  | 'swamp_monster';

/**
 * Exact green-grey body tones sampled directly from the user's original reference ghost artwork
 * (`/public/assets/aistudio/Screenshot_2026-12-01-15-52-24-24_680d03679600f7af0b4c700c6b270fe7_0c65edbe.jpg`):
 * - Main lit body median across all 5 green ghosts: #677F64 (rgb 103, 127, 100)
 * - Natural subtle highlight tone:                  #728B6F (rgb 114, 139, 111)
 * - Natural dark fold/depth shadow tone:            #4F624E (rgb  79,  98,  78)
 */
export const SAMPLED_REFERENCE_SWAMP_COLOR = '#677F64';
export const SAMPLED_REFERENCE_SWAMP_HIGHLIGHT = '#728B6F';
export const SAMPLED_REFERENCE_SWAMP_SHADOW = '#4F624E';

export interface ReferenceGhostSpriteSpec {
  readonly kind: CoreReferenceGhostKind;
  readonly url: string;
  /** Exact extracted transparent PNG natural width in pixels */
  readonly naturalWidth: number;
  /** Exact extracted transparent PNG natural height in pixels */
  readonly naturalHeight: number;
  /** Uniform height multiplier relative to the game's canonical fullH (preserves exact aspect ratio!) */
  readonly heightMultiplier: number;
  /** Fraction of sprite height naturally submerged below the wavy swamp waterline at full emergence */
  readonly submergeRatio: number;
  /** Horizontal center alignment fine-tuning (in sprite-width units) so visual mass centers on spawn X */
  readonly centerBiasX: number;
  /** Waterline immersion wisp half-width factor relative to drawn sprite width */
  readonly waterlineWidthRatio: number;
}

/**
 * Exact transparent PNG sprites extracted directly from the original reference panels
 * (zero redrawing, zero recoloring, zero stylization, zero panel borders or text labels).
 */
export const REFERENCE_GHOST_SPRITES: Record<
  CoreReferenceGhostKind,
  ReferenceGhostSpriteSpec
> = {
  normal: {
    kind: 'normal',
    url: '/assets/ghosts/normal.png',
    naturalWidth: 272,
    naturalHeight: 414,
    heightMultiplier: 1.0,
    submergeRatio: 0.13,
    centerBiasX: 0.0,
    waterlineWidthRatio: 0.43,
  },
  small: {
    kind: 'small',
    url: '/assets/ghosts/small.png',
    naturalWidth: 215,
    naturalHeight: 275,
    heightMultiplier: 1.12,
    submergeRatio: 0.12,
    centerBiasX: 0.0,
    waterlineWidthRatio: 0.44,
  },
  tall: {
    kind: 'tall',
    url: '/assets/ghosts/tall.png',
    naturalWidth: 240,
    naturalHeight: 501,
    heightMultiplier: 1.0,
    submergeRatio: 0.10,
    centerBiasX: 0.0,
    waterlineWidthRatio: 0.38,
  },
  fat: {
    kind: 'fat',
    url: '/assets/ghosts/fat.png',
    naturalWidth: 296,
    naturalHeight: 391,
    heightMultiplier: 1.08,
    submergeRatio: 0.12,
    centerBiasX: 0.0,
    waterlineWidthRatio: 0.46,
  },
  approacher: {
    kind: 'approacher',
    url: '/assets/ghosts/approacher.png',
    naturalWidth: 293,
    naturalHeight: 308,
    heightMultiplier: 0.98,
    submergeRatio: 0.11,
    centerBiasX: -0.04,
    waterlineWidthRatio: 0.42,
  },
  rare: {
    kind: 'rare',
    url: '/assets/ghosts/rare.png',
    naturalWidth: 290,
    naturalHeight: 432,
    heightMultiplier: 1.04,
    submergeRatio: 0.08,
    centerBiasX: 0.0,
    waterlineWidthRatio: 0.45,
  },
  giant: {
    kind: 'giant',
    url: '/assets/ghosts/giant.png',
    naturalWidth: 330,
    naturalHeight: 424,
    heightMultiplier: 0.96,
    submergeRatio: 0.11,
    centerBiasX: 0.0,
    waterlineWidthRatio: 0.44,
  },
  scary: {
    kind: 'scary',
    url: '/assets/ghosts/scary.png',
    naturalWidth: 314,
    naturalHeight: 374,
    heightMultiplier: 0.98,
    submergeRatio: 0.12,
    centerBiasX: 0.0,
    waterlineWidthRatio: 0.42,
  },
  scholar: {
    kind: 'scholar',
    url: '/assets/ghosts/scholar.png',
    naturalWidth: 320,
    naturalHeight: 413,
    heightMultiplier: 1.02,
    submergeRatio: 0.10,
    centerBiasX: -0.02,
    waterlineWidthRatio: 0.40,
  },
  fiery: {
    kind: 'fiery',
    url: '/assets/ghosts/fiery.png',
    naturalWidth: 311,
    naturalHeight: 429,
    heightMultiplier: 1.04,
    submergeRatio: 0.11,
    centerBiasX: 0.0,
    waterlineWidthRatio: 0.38,
  },
  prankster: {
    kind: 'prankster',
    url: '/assets/ghosts/prankster.png',
    naturalWidth: 307,
    naturalHeight: 379,
    heightMultiplier: 1.04,
    submergeRatio: 0.12,
    centerBiasX: 0.0,
    waterlineWidthRatio: 0.42,
  },
  wealthy: {
    kind: 'wealthy',
    url: '/assets/ghosts/wealthy.png',
    naturalWidth: 320,
    naturalHeight: 428,
    heightMultiplier: 1.04,
    submergeRatio: 0.09,
    centerBiasX: 0.02,
    waterlineWidthRatio: 0.41,
  },
  angry_boss: {
    kind: 'angry_boss',
    url: '/assets/ghosts/angry_boss.png',
    naturalWidth: 288,
    naturalHeight: 532,
    heightMultiplier: 1.02,
    submergeRatio: 0.035,
    centerBiasX: 0.0,
    waterlineWidthRatio: 0.42,
  },
  poison_balloon: {
    kind: 'poison_balloon',
    url: '/assets/ghosts/poison_balloon.png',
    naturalWidth: 286,
    naturalHeight: 502,
    heightMultiplier: 1.0,
    submergeRatio: 0.03,
    centerBiasX: 0.0,
    waterlineWidthRatio: 0.36,
  },
  swamp_monster: {
    kind: 'swamp_monster',
    url: '/assets/ghosts/swamp_monster.png',
    naturalWidth: 337,
    naturalHeight: 510,
    heightMultiplier: 1.02,
    submergeRatio: 0.028,
    centerBiasX: 0.0,
    waterlineWidthRatio: 0.46,
  },
};

export const LEVEL_1_10_REFERENCE_GHOST_KINDS: readonly CoreReferenceGhostKind[] = [
  'normal',
  'small',
  'tall',
  'fat',
  'approacher',
  'rare',
];

export const LEVEL_11_20_REFERENCE_GHOST_KINDS: readonly CoreReferenceGhostKind[] = [
  'giant',
  'scary',
  'scholar',
  'fiery',
  'prankster',
  'wealthy',
];

export const BOSS_30_50_REFERENCE_GHOST_KINDS: readonly CoreReferenceGhostKind[] = [
  'angry_boss',
  'poison_balloon',
  'swamp_monster',
];

export const CORE_REFERENCE_GHOST_KINDS: readonly CoreReferenceGhostKind[] = [
  ...LEVEL_1_10_REFERENCE_GHOST_KINDS,
  ...LEVEL_11_20_REFERENCE_GHOST_KINDS,
  ...BOSS_30_50_REFERENCE_GHOST_KINDS,
];

export function isCoreReferenceGhostKind(
  kind: GhostKind
): kind is CoreReferenceGhostKind {
  return Object.prototype.hasOwnProperty.call(REFERENCE_GHOST_SPRITES, kind);
}

export function getReferenceGhostSpriteSpec(
  kind: GhostKind
): ReferenceGhostSpriteSpec | null {
  if (!isCoreReferenceGhostKind(kind)) return null;
  return REFERENCE_GHOST_SPRITES[kind];
}

export interface ReferenceSpriteDrawRect {
  x: number;
  y: number;
  width: number;
  height: number;
  waterlineHalfW: number;
  submergedHeight: number;
  visibleHeight: number;
}

/**
 * Computes exact, strictly proportional (aspect-preserving) world-space placement for a
 * reference ghost PNG so the lower `submergeRatio` sits naturally beneath `immersionY`
 * inside the swamp while the character's original proportions remain 100% undistorted.
 */
export function computeReferenceSpriteDrawRect(
  spec: ReferenceGhostSpriteSpec,
  baseX: number,
  immersionY: number,
  fullH: number,
  uniformScale = 1,
  naturalWidth = spec.naturalWidth,
  naturalHeight = spec.naturalHeight,
  mirrored = false
): ReferenceSpriteDrawRect {
  const safeNatW = naturalWidth > 0 ? naturalWidth : spec.naturalWidth;
  const safeNatH = naturalHeight > 0 ? naturalHeight : spec.naturalHeight;
  const aspect = safeNatW / safeNatH;

  const height = Math.max(12, fullH * spec.heightMultiplier * uniformScale);
  const width = height * aspect;
  const submergedHeight = height * spec.submergeRatio;
  const visibleHeight = height - submergedHeight;

  const effectiveCenterBiasX = mirrored ? -spec.centerBiasX : spec.centerBiasX;
  const x = baseX - width * 0.5 + width * effectiveCenterBiasX;
  const y = immersionY - visibleHeight;
  const waterlineHalfW = width * spec.waterlineWidthRatio;

  return {
    x,
    y,
    width,
    height,
    waterlineHalfW,
    submergedHeight,
    visibleHeight,
  };
}

interface CachedSpriteEntry {
  image: HTMLImageElement;
  /** Lazily generated once-per-species offscreen horizontally mirrored bitmap (zero per-frame allocations) */
  mirroredCanvas: HTMLCanvasElement | null;
  loaded: boolean;
  failed: boolean;
  retries: number;
}

const spriteCache = new Map<CoreReferenceGhostKind, CachedSpriteEntry>();

function buildMirroredSpriteCanvas(image: HTMLImageElement): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const w = image.naturalWidth;
  const h = image.naturalHeight;
  if (w <= 0 || h <= 0) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(image, 0, 0, w, h);
    return canvas;
  } catch {
    return null;
  }
}

function loadImageIntoEntry(
  spec: ReferenceGhostSpriteSpec,
  entry: CachedSpriteEntry,
  bustCache = false
): void {
  const img = new Image();
  img.decoding = 'async';
  entry.image = img;
  entry.mirroredCanvas = null;
  entry.loaded = false;
  entry.failed = false;
  img.onload = () => {
    entry.loaded = img.naturalWidth > 0 && img.naturalHeight > 0;
    entry.failed = !entry.loaded;
    entry.mirroredCanvas = null;
  };
  img.onerror = () => {
    entry.failed = true;
  };
  img.src = bustCache ? `${spec.url}?retry=${entry.retries}` : spec.url;
  if (img.complete && img.naturalWidth > 0) {
    entry.loaded = true;
    entry.failed = false;
  }
}

function ensureCachedSprite(kind: CoreReferenceGhostKind): CachedSpriteEntry | null {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return null;
  }
  const existing = spriteCache.get(kind);
  if (existing) {
    if (existing.failed && existing.retries < 2) {
      existing.retries += 1;
      loadImageIntoEntry(REFERENCE_GHOST_SPRITES[kind], existing, true);
    }
    return existing;
  }

  const spec = REFERENCE_GHOST_SPRITES[kind];
  const entry: CachedSpriteEntry = {
    image: new Image(),
    mirroredCanvas: null,
    loaded: false,
    failed: false,
    retries: 0,
  };
  loadImageIntoEntry(spec, entry, false);
  spriteCache.set(kind, entry);
  return entry;
}

/**
 * Eagerly preloads all transparent reference ghost PNG sprites so they render
 * instantaneously on the very first frame of gameplay and UI previews.
 */
export function preloadReferenceGhostSprites(): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  for (let i = 0; i < CORE_REFERENCE_GHOST_KINDS.length; i++) {
    ensureCachedSprite(CORE_REFERENCE_GHOST_KINDS[i]);
  }
}

export interface LoadedReferenceGhostSprite {
  image: HTMLImageElement;
  /** Exact source to pass to ctx.drawImage (pre-cached mirrored offscreen canvas when mirrored=true) */
  drawSource: CanvasImageSource;
  /** True when drawSource is already horizontally flipped (no runtime ctx.scale(-1, 1) needed) */
  isPreMirrored: boolean;
  spec: ReferenceGhostSpriteSpec;
}

/**
 * Returns the loaded sprite source for a core reference ghost species (normal or cached horizontal mirror),
 * or null if the species is still loading.
 */
export function getLoadedReferenceGhostImage(
  kind: GhostKind,
  mirrored = false
): LoadedReferenceGhostSprite | null {
  if (!isCoreReferenceGhostKind(kind)) return null;
  const entry = ensureCachedSprite(kind);
  if (!entry || entry.failed) return null;
  if (!entry.loaded && entry.image.complete && entry.image.naturalWidth > 0) {
    entry.loaded = true;
  }
  if (!entry.loaded) return null;

  if (mirrored) {
    if (!entry.mirroredCanvas) {
      entry.mirroredCanvas = buildMirroredSpriteCanvas(entry.image);
    }
    if (entry.mirroredCanvas) {
      return {
        image: entry.image,
        drawSource: entry.mirroredCanvas,
        isPreMirrored: true,
        spec: REFERENCE_GHOST_SPRITES[kind],
      };
    }
  }

  return {
    image: entry.image,
    drawSource: entry.image,
    isPreMirrored: false,
    spec: REFERENCE_GHOST_SPRITES[kind],
  };
}
