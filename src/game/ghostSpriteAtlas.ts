import type { CoreReferenceGhostKind } from './referenceGhostSprites';

export interface AtlasSpriteRect {
  readonly sx: number;
  readonly sy: number;
  readonly sw: number;
  readonly sh: number;
}

export interface PackedAtlasEntry {
  readonly canvas: HTMLCanvasElement;
  readonly rect: AtlasSpriteRect;
}

/**
 * Priority tiers for stage-aware lazy preloading so low-RAM Android devices decode
 * only active-stage ghost sprites upfront instead of all 15 PNGs (including Level 20-50 Bosses)
 * on the very first frame of Level 1.
 */
export const EARLY_STAGE_GHOST_KINDS: readonly CoreReferenceGhostKind[] = [
  'normal',
  'small',
  'tall',
  'fat',
  'approacher',
  'rare',
];

export const MID_STAGE_GHOST_KINDS: readonly CoreReferenceGhostKind[] = [
  'scary',
  'scholar',
  'fiery',
  'prankster',
  'wealthy',
  'giant',
];

export const LATE_BOSS_GHOST_KINDS: readonly CoreReferenceGhostKind[] = [
  'angry_boss',
  'poison_balloon',
  'swamp_monster',
];

export function getPrioritySpriteKindsForLevel(level: number): readonly CoreReferenceGhostKind[] {
  const safeLevel = Math.max(1, Math.floor(level || 1));
  if (safeLevel <= 9) {
    return EARLY_STAGE_GHOST_KINDS;
  }
  if (safeLevel <= 20) {
    return [...EARLY_STAGE_GHOST_KINDS, ...MID_STAGE_GHOST_KINDS];
  }
  return [...EARLY_STAGE_GHOST_KINDS, ...MID_STAGE_GHOST_KINDS, ...LATE_BOSS_GHOST_KINDS];
}

/**
 * Pure shelf-packing layout calculator for a lossless runtime Sprite Atlas.
 * Keeps exact 1:1 original pixel dimensions (ZERO scaling, ZERO cropping, ZERO compression)
 * with 2px transparent bleed padding between frames so Canvas2D linear filtering never bleeds.
 */
export class ShelfAtlasPacker {
  private cursorX: number;
  private cursorY: number;
  private rowHeight: number;
  private readonly maxWidth: number;
  private readonly maxHeight: number;
  private readonly padding: number;
  private readonly rects = new Map<string, AtlasSpriteRect>();

  constructor(maxWidth = 2048, maxHeight = 2048, padding = 2) {
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
    this.padding = padding;
    this.cursorX = padding;
    this.cursorY = padding;
    this.rowHeight = 0;
  }

  public getRect(key: string): AtlasSpriteRect | undefined {
    return this.rects.get(key);
  }

  public getCount(): number {
    return this.rects.size;
  }

  public allocate(key: string, width: number, height: number): AtlasSpriteRect | null {
    const existing = this.rects.get(key);
    if (existing) return existing;

    const w = Math.floor(width);
    const h = Math.floor(height);
    if (w <= 0 || h <= 0 || w + this.padding * 2 > this.maxWidth) {
      return null;
    }

    if (this.cursorX + w + this.padding > this.maxWidth) {
      this.cursorX = this.padding;
      this.cursorY += this.rowHeight + this.padding;
      this.rowHeight = 0;
    }

    if (this.cursorY + h + this.padding > this.maxHeight) {
      return null;
    }

    const rect: AtlasSpriteRect = {
      sx: this.cursorX,
      sy: this.cursorY,
      sw: w,
      sh: h,
    };

    this.cursorX += w + this.padding;
    if (h > this.rowHeight) {
      this.rowHeight = h;
    }
    this.rects.set(key, rect);
    return rect;
  }

  public reset(): void {
    this.cursorX = this.padding;
    this.cursorY = this.padding;
    this.rowHeight = 0;
    this.rects.clear();
  }
}

/**
 * Runtime GPU-friendly lossless Sprite Atlas for core gameplay ghost PNGs.
 * Packs decoded sprites at exact 1:1 original pixels into a single shared 2048x2048 offscreen
 * canvas so WebView/Chromium Canvas2D batches drawImage calls from a single texture binding.
 * Falls back transparently to individual HTMLImageElement if offscreen canvas is unavailable.
 */
class RuntimeGhostSpriteAtlas {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private readonly packer = new ShelfAtlasPacker(2048, 2048, 2);
  private readonly packed = new Map<CoreReferenceGhostKind, AtlasSpriteRect>();
  private disabled = false;

  private ensureSurface(): boolean {
    if (this.disabled) return false;
    if (this.canvas && this.ctx) return true;
    if (typeof document === 'undefined') {
      this.disabled = true;
      return false;
    }
    try {
      const c = document.createElement('canvas');
      c.width = 2048;
      c.height = 2048;
      const context = c.getContext('2d');
      if (!context) {
        this.disabled = true;
        return false;
      }
      context.imageSmoothingEnabled = false;
      this.canvas = c;
      this.ctx = context;
      return true;
    } catch {
      this.disabled = true;
      return false;
    }
  }

  public packSprite(kind: CoreReferenceGhostKind, img: HTMLImageElement): PackedAtlasEntry | null {
    const existing = this.packed.get(kind);
    if (existing && this.canvas) {
      return { canvas: this.canvas, rect: existing };
    }
    if (!img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
      return null;
    }
    if (!this.ensureSurface() || !this.canvas || !this.ctx) {
      return null;
    }

    const rect = this.packer.allocate(kind, img.naturalWidth, img.naturalHeight);
    if (!rect) return null;

    try {
      this.ctx.clearRect(rect.sx, rect.sy, rect.sw, rect.sh);
      this.ctx.drawImage(img, rect.sx, rect.sy, rect.sw, rect.sh);
      this.packed.set(kind, rect);
      return { canvas: this.canvas, rect };
    } catch {
      return null;
    }
  }

  public getPacked(kind: CoreReferenceGhostKind): PackedAtlasEntry | null {
    const rect = this.packed.get(kind);
    if (!rect || !this.canvas) return null;
    return { canvas: this.canvas, rect };
  }

  public getPackedCount(): number {
    return this.packed.size;
  }
}

export const runtimeGhostSpriteAtlas = new RuntimeGhostSpriteAtlas();
