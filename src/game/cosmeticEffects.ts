/**
 * Swamp Ghost Stage 8: Lightweight Pooled Catch & Motion Cosmetic Effects.
 *
 * Implements the exact 5 effects from "EFEKT KOLEKSİYONU":
 * 1. Altın Parıltı (`fx_golden_sparkle`)
 * 2. Mavi Büyü İzi (`fx_blue_magic`)
 * 3. Mor Yıldız İzi (`fx_purple_star`)
 * 4. Yeşil Doğa İzi (`fx_green_nature`)
 * 5. Gökkuşağı İzi (`fx_rainbow_trail`)
 *
 * Strictly performance-safe & non-intrusive:
 * - Fixed zero-allocation pools (max 12 catch bursts, max 14 motion trail points)
 * - Short-lived (~0.42s bursts, ~0.26s trails) and compact so they NEVER obscure
 *   ghost faces/bodies, touch hitboxes, spawn/movement speeds, or Boss mechanics
 * - Immediately bypassed & cleared when disabled in Settings (`effectsEnabled === false`)
 */

import type { EffectId } from './cosmetics';

export const MAX_COSMETIC_BURSTS = 12;
export const MAX_COSMETIC_TRAIL_POINTS = 14;

export interface CosmeticCatchBurst {
  active: boolean;
  effectId: EffectId;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  scale: number;
  seed: number;
}

export interface CosmeticTrailPoint {
  active: boolean;
  effectId: EffectId;
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

export interface CosmeticEffectsRuntime {
  readonly bursts: CosmeticCatchBurst[];
  readonly trail: CosmeticTrailPoint[];
  lastTrailX: number;
  lastTrailY: number;
  hasLastTrail: boolean;
  totalSpawnedBursts: number;
  totalSpawnedTrails: number;
}

export function createCosmeticEffectsRuntime(): CosmeticEffectsRuntime {
  const bursts: CosmeticCatchBurst[] = [];
  for (let i = 0; i < MAX_COSMETIC_BURSTS; i++) {
    bursts.push({
      active: false,
      effectId: 'fx_golden_sparkle',
      x: 0,
      y: 0,
      life: 0,
      maxLife: 0.42,
      scale: 1,
      seed: i * 1.7,
    });
  }

  const trail: CosmeticTrailPoint[] = [];
  for (let i = 0; i < MAX_COSMETIC_TRAIL_POINTS; i++) {
    trail.push({
      active: false,
      effectId: 'fx_golden_sparkle',
      x: 0,
      y: 0,
      life: 0,
      maxLife: 0.24,
    });
  }

  return {
    bursts,
    trail,
    lastTrailX: 0,
    lastTrailY: 0,
    hasLastTrail: false,
    totalSpawnedBursts: 0,
    totalSpawnedTrails: 0,
  };
}

export function clearCosmeticEffects(runtime: CosmeticEffectsRuntime): void {
  for (let i = 0; i < runtime.bursts.length; i++) {
    runtime.bursts[i].active = false;
  }
  for (let i = 0; i < runtime.trail.length; i++) {
    runtime.trail[i].active = false;
  }
  runtime.hasLastTrail = false;
}

/**
 * Spawns a compact, short-lived catch burst at `(x, y)` for the active cosmetic effect.
 * Caller guarantees `effectsEnabled === true` and `!ghost.isBoss`.
 */
export function spawnCosmeticCatchBurst(
  runtime: CosmeticEffectsRuntime,
  x: number,
  y: number,
  effectId: EffectId,
  scale = 1
): boolean {
  let slot: CosmeticCatchBurst | null = null;
  let oldestIdx = 0;
  let oldestProgress = -1;

  for (let i = 0; i < runtime.bursts.length; i++) {
    const b = runtime.bursts[i];
    if (!b.active) {
      slot = b;
      break;
    }
    const progress = b.life / Math.max(0.01, b.maxLife);
    if (progress > oldestProgress) {
      oldestProgress = progress;
      oldestIdx = i;
    }
  }
  if (!slot) {
    slot = runtime.bursts[oldestIdx];
  }

  slot.active = true;
  slot.effectId = effectId;
  slot.x = x;
  slot.y = y;
  slot.life = 0;
  slot.maxLife = 0.42;
  slot.scale = Math.max(0.75, Math.min(1.25, scale));
  slot.seed = (runtime.totalSpawnedBursts * 2.39996) % (Math.PI * 2);
  runtime.totalSpawnedBursts += 1;
  return true;
}

/**
 * Records a subtle pointer/motion trail point (throttled by >= 16px travel distance)
 * so pointer movement leaves a sleek, lightweight, non-intrusive ribbon.
 */
export function recordCosmeticTrailPoint(
  runtime: CosmeticEffectsRuntime,
  x: number,
  y: number,
  effectId: EffectId
): boolean {
  if (runtime.hasLastTrail) {
    const dx = x - runtime.lastTrailX;
    const dy = y - runtime.lastTrailY;
    if (dx * dx + dy * dy < 16 * 16) {
      return false;
    }
  }

  // Shift ring-like oldest slot cleanly
  let slot: CosmeticTrailPoint | null = null;
  let oldestIdx = 0;
  let oldestLife = -1;

  for (let i = 0; i < runtime.trail.length; i++) {
    const p = runtime.trail[i];
    if (!p.active) {
      slot = p;
      break;
    }
    if (p.life > oldestLife) {
      oldestLife = p.life;
      oldestIdx = i;
    }
  }
  if (!slot) {
    slot = runtime.trail[oldestIdx];
  }

  slot.active = true;
  slot.effectId = effectId;
  slot.x = x;
  slot.y = y;
  slot.life = 0;
  slot.maxLife = 0.24;
  runtime.lastTrailX = x;
  runtime.lastTrailY = y;
  runtime.hasLastTrail = true;
  runtime.totalSpawnedTrails += 1;
  return true;
}

export function stepCosmeticEffects(
  runtime: CosmeticEffectsRuntime,
  dt: number,
  effectsEnabled: boolean
): void {
  if (!effectsEnabled) {
    clearCosmeticEffects(runtime);
    return;
  }

  for (let i = 0; i < runtime.bursts.length; i++) {
    const b = runtime.bursts[i];
    if (!b.active) continue;
    b.life += dt;
    if (b.life >= b.maxLife) {
      b.active = false;
    }
  }

  for (let i = 0; i < runtime.trail.length; i++) {
    const p = runtime.trail[i];
    if (!p.active) continue;
    p.life += dt;
    if (p.life >= p.maxLife) {
      p.active = false;
    }
  }
}

export function countActiveCosmeticEffects(runtime: CosmeticEffectsRuntime): {
  readonly bursts: number;
  readonly trails: number;
} {
  let bursts = 0;
  let trails = 0;
  for (let i = 0; i < runtime.bursts.length; i++) {
    if (runtime.bursts[i].active) bursts++;
  }
  for (let i = 0; i < runtime.trail.length; i++) {
    if (runtime.trail[i].active) trails++;
  }
  return { bursts, trails };
}

// ============================================================================
// Canvas 2D Foreground Rendering (Small, Crisp, Cartoon-Styled & Lightweight)
// ============================================================================

const INK = '#26180E';
const RAINBOW_COLORS = ['#F87171', '#FBBF24', '#4ADE80', '#38BDF8', '#A78BFA'] as const;

function draw4PointSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number
): void {
  const ir = r * 0.34;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + ir, y - ir);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x + ir, y + ir);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - ir, y + ir);
  ctx.lineTo(x - r, y);
  ctx.lineTo(x - ir, y - ir);
  ctx.closePath();
}

function draw5PointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  rotation: number
): void {
  let angle = -Math.PI / 2 + rotation;
  const step = Math.PI / 5;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
  for (let i = 0; i < 5; i++) {
    ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
    angle += step;
    ctx.lineTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
    angle += step;
  }
  ctx.closePath();
}

function renderTrail(ctx: CanvasRenderingContext2D, runtime: CosmeticEffectsRuntime): void {
  // Collect active trail points sorted from oldest -> newest
  const activePts: CosmeticTrailPoint[] = [];
  for (let i = 0; i < runtime.trail.length; i++) {
    if (runtime.trail[i].active) {
      activePts.push(runtime.trail[i]);
    }
  }
  if (activePts.length < 2) return;

  activePts.sort((a, b) => b.life - a.life);
  const effectId = activePts[activePts.length - 1].effectId;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 1; i < activePts.length; i++) {
    const p0 = activePts[i - 1];
    const p1 = activePts[i];
    const remain = Math.max(0, 1 - p1.life / Math.max(0.01, p1.maxLife));
    if (remain <= 0.05) continue;

    if (effectId === 'fx_rainbow_trail') {
      const bands = 5;
      for (let b = 0; b < bands; b++) {
        const offset = (b - 2) * 2.0 * remain;
        ctx.globalAlpha = remain * 0.56;
        ctx.strokeStyle = RAINBOW_COLORS[b];
        ctx.lineWidth = Math.max(1.4, 2.6 * remain);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y + offset);
        ctx.lineTo(p1.x, p1.y + offset);
        ctx.stroke();
      }
    } else {
      const outerColor =
        effectId === 'fx_golden_sparkle'
          ? '#F7C948'
          : effectId === 'fx_blue_magic'
          ? '#3B82F6'
          : effectId === 'fx_purple_star'
          ? '#A855F7'
          : '#34D399';
      const coreColor =
        effectId === 'fx_golden_sparkle'
          ? '#FFF7D0'
          : effectId === 'fx_blue_magic'
          ? '#BAE6FD'
          : effectId === 'fx_purple_star'
          ? '#F5D0FE'
          : '#A7F3D0';

      ctx.globalAlpha = remain * 0.45;
      ctx.strokeStyle = outerColor;
      ctx.lineWidth = Math.max(2.0, 6.2 * remain);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();

      ctx.globalAlpha = remain * 0.72;
      ctx.strokeStyle = coreColor;
      ctx.lineWidth = Math.max(1.0, 2.4 * remain);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function renderCatchBurst(ctx: CanvasRenderingContext2D, b: CosmeticCatchBurst): void {
  const t = Math.max(0, Math.min(1, b.life / Math.max(0.01, b.maxLife)));
  const remain = 1 - t;
  if (remain <= 0.04) return;

  const easeOut = 1 - remain * remain;
  const radius = (16 + easeOut * 30) * b.scale;

  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (b.effectId) {
    case 'fx_golden_sparkle': {
      // Subtle warm golden ring + 6 twinkling 4-point sparkles + fading golden star
      ctx.globalAlpha = remain * 0.55;
      ctx.strokeStyle = '#F7C948';
      ctx.lineWidth = Math.max(1.5, 3.2 * remain);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.86, 0, Math.PI * 2);
      ctx.stroke();

      // Tiny central fading star (only in early pop phase, never blocks view)
      if (t < 0.65) {
        const starAlpha = (1 - t / 0.65) * 0.85;
        ctx.globalAlpha = starAlpha;
        ctx.fillStyle = '#FBE16C';
        ctx.strokeStyle = '#C98A1B';
        ctx.lineWidth = 1.6;
        draw5PointStar(ctx, 0, 0, 11 * b.scale * (0.6 + t * 0.6), 5 * b.scale, b.seed + t * 1.4);
        ctx.fill();
        ctx.stroke();
      }

      ctx.globalAlpha = remain * 0.9;
      for (let i = 0; i < 6; i++) {
        const a = b.seed + (i * Math.PI * 2) / 6;
        const dist = radius * (0.72 + (i % 2) * 0.28);
        ctx.fillStyle = i % 2 === 0 ? '#FFF7D0' : '#FDE047';
        draw4PointSparkle(ctx, Math.cos(a) * dist, Math.sin(a) * dist, Math.max(2.2, 6.2 * remain * b.scale));
        ctx.fill();
      }
      break;
    }

    case 'fx_blue_magic': {
      // Swirling dual broken arcane blue arcs + pale magic motes
      const spin = b.seed + t * 3.8;
      ctx.globalAlpha = remain * 0.82;
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = Math.max(1.8, 3.8 * remain);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.84, spin, spin + Math.PI * 0.72);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.84, spin + Math.PI, spin + Math.PI * 1.72);
      ctx.stroke();

      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = Math.max(1.0, 2.0 * remain);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.62, -spin, -spin + Math.PI * 0.62);
      ctx.stroke();

      for (let i = 0; i < 6; i++) {
        const a = spin * 0.6 + (i * Math.PI * 2) / 6;
        const dist = radius * (0.82 + (i % 2) * 0.22);
        ctx.fillStyle = i % 2 === 0 ? '#60C5FF' : '#E0F2FE';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist, Math.max(1.4, 3.4 * remain * b.scale), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'fx_purple_star': {
      // Violet stardust arc + 5 orbiting micro-stars
      ctx.globalAlpha = remain * 0.58;
      ctx.strokeStyle = '#C084FC';
      ctx.lineWidth = Math.max(1.5, 3.2 * remain);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.82, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = remain * 0.9;
      for (let i = 0; i < 5; i++) {
        const a = b.seed + (i * Math.PI * 2) / 5 + t * 1.1;
        const dist = radius * (0.78 + (i % 2) * 0.24);
        ctx.fillStyle = i % 2 === 0 ? '#D88CFF' : '#F5D0FE';
        ctx.strokeStyle = '#4C1D95';
        ctx.lineWidth = 1.2;
        draw5PointStar(
          ctx,
          Math.cos(a) * dist,
          Math.sin(a) * dist,
          Math.max(2.6, 6.8 * remain * b.scale),
          Math.max(1.2, 3.1 * remain * b.scale),
          a
        );
        ctx.fill();
        ctx.stroke();
      }
      break;
    }

    case 'fx_green_nature': {
      // Emerald wind ring + 6 small rotating cartoon leaves fluttering outward
      ctx.globalAlpha = remain * 0.48;
      ctx.strokeStyle = '#6EE7B7';
      ctx.lineWidth = Math.max(1.4, 2.8 * remain);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.78, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = remain * 0.92;
      for (let i = 0; i < 6; i++) {
        const a = b.seed + (i * Math.PI * 2) / 6;
        const dist = radius * (0.74 + (i % 2) * 0.26);
        const lx = Math.cos(a) * dist;
        const ly = Math.sin(a) * dist;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(a + t * 1.8);
        ctx.fillStyle = i % 2 === 0 ? '#4ADE80' : '#86EFAC';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(
          0,
          0,
          Math.max(2.4, 6.8 * remain * b.scale),
          Math.max(1.3, 3.5 * remain * b.scale),
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'fx_rainbow_trail': {
      // 5 colorful cartoon rainbow puffs expanding radially + crisp white sparkles
      ctx.globalAlpha = remain * 0.85;
      for (let i = 0; i < RAINBOW_COLORS.length; i++) {
        const a = b.seed + (i * Math.PI * 2) / RAINBOW_COLORS.length;
        const dist = radius * 0.82;
        ctx.fillStyle = RAINBOW_COLORS[i];
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(
          Math.cos(a) * dist,
          Math.sin(a) * dist,
          Math.max(2.2, 6.2 * remain * b.scale),
          0,
          Math.PI * 2
        );
        ctx.fill();
        ctx.stroke();
      }

      ctx.globalAlpha = remain * 0.9;
      ctx.fillStyle = '#FFFDF5';
      for (let i = 0; i < 4; i++) {
        const a = b.seed + 0.4 + (i * Math.PI) / 2;
        const dist = radius * 1.04;
        draw4PointSparkle(ctx, Math.cos(a) * dist, Math.sin(a) * dist, Math.max(1.8, 4.6 * remain * b.scale));
        ctx.fill();
      }
      break;
    }
  }

  ctx.restore();
}

export function renderCosmeticEffects(
  ctx: CanvasRenderingContext2D,
  runtime: CosmeticEffectsRuntime,
  effectsEnabled: boolean,
  intensityAlpha = 1
): void {
  if (!effectsEnabled || intensityAlpha <= 0.01) return;
  const clampedAlpha = Math.max(0.25, Math.min(1, intensityAlpha));
  ctx.save();
  if (clampedAlpha < 0.99) {
    ctx.globalAlpha = clampedAlpha;
  }
  renderTrail(ctx, runtime);
  for (let i = 0; i < runtime.bursts.length; i++) {
    const b = runtime.bursts[i];
    if (b.active) {
      renderCatchBurst(ctx, b);
    }
  }
  ctx.restore();
}
