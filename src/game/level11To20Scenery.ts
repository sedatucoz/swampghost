/**
 * Level 11–20 Background Scenery Renderer (STRICTLY BEHIND the existing swamp layer).
 *
 * Recreates ONLY the atmospheric environment from the supplied Level 11–20 reference image:
 *  - Calm warm twilight/night sky with pale-cream crescent moon & subtle twinkling stars
 *  - Soft drifting clouds & misty atmospheric layers
 *  - Layered distant dark mountain & rolling hill silhouettes
 *  - Gnarled leafless dry trees & rounded dark-sage bushes
 *  - Weathered stepped ruined stone walls on the left & center shore
 *  - Grand ancient mossy stone archway with winding receding dirt path & trailing vines
 *  - Cattails, shoreline grass tufts, faceted stones & earthy shoreline bank
 *  - Glowing warm metal lantern at the right arch pillar + 3 softly drifting fireflies
 *
 * STRICT RULES:
 *  - Drawn strictly BEFORE `drawLivingSwampBasin` so ghosts, swamp physics, waves, and HUD
 *    always render cleanly in front without any interference.
 *  - NEVER draws any ghost character or HUD element into the background.
 *  - Uses a single offscreen static canvas cache per viewport size (zero per-frame allocations)
 *    with lightweight 60 FPS animations for twinkling stars, fireflies, and lantern candlelight.
 *  - Active ONLY for Levels 11–20; Level 1–10 (`levelScenery.ts`) remains 100% untouched.
 */

import { drawSwampGhostWoodenSign } from './levelScenery';

export interface Level11To20SceneryLayout {
  propScale: number;
  moonX: number;
  moonY: number;
  moonRadius: number;
  horizonY: number;
  archCenterX: number;
  archBaseY: number;
  archOuterRadius: number;
  archInnerRadius: number;
  archPillarHeight: number;
  lanternX: number;
  lanternBaseY: number;
  signX: number;
  signBaseY: number;
}

interface SceneryStar {
  nx: number;
  ny: number;
  radius: number;
  alpha: number;
  phase: number;
}

interface FireflySpec {
  nx: number;
  nyOffset: number;
  phase: number;
  driftX: number;
  driftY: number;
  size: number;
}

const INK = '#262B35';

const SCENERY_STARS: readonly SceneryStar[] = [
  { nx: 0.095, ny: 0.19, radius: 1.4, alpha: 0.62, phase: 0.3 },
  { nx: 0.165, ny: 0.34, radius: 1.25, alpha: 0.54, phase: 1.4 },
  { nx: 0.39, ny: 0.25, radius: 1.35, alpha: 0.6, phase: 2.2 },
  { nx: 0.415, ny: 0.48, radius: 1.65, alpha: 0.72, phase: 0.8 },
  { nx: 0.465, ny: 0.58, radius: 1.2, alpha: 0.48, phase: 3.1 },
  { nx: 0.545, ny: 0.49, radius: 1.35, alpha: 0.56, phase: 1.9 },
  { nx: 0.65, ny: 0.22, radius: 1.55, alpha: 0.74, phase: 4.0 },
  { nx: 0.74, ny: 0.43, radius: 1.95, alpha: 0.82, phase: 2.6 },
  { nx: 0.805, ny: 0.29, radius: 1.25, alpha: 0.52, phase: 5.1 },
  { nx: 0.905, ny: 0.32, radius: 1.5, alpha: 0.68, phase: 3.7 },
  { nx: 0.33, ny: 0.59, radius: 1.15, alpha: 0.44, phase: 4.8 },
];

const FIREFLIES: readonly FireflySpec[] = [
  { nx: 0.068, nyOffset: -134, phase: 0.4, driftX: 4.5, driftY: 3.2, size: 1.0 },
  { nx: 0.325, nyOffset: -118, phase: 2.1, driftX: 5.5, driftY: 3.8, size: 0.95 },
  { nx: 0.372, nyOffset: -84, phase: 4.2, driftX: 4.2, driftY: 3.0, size: 0.9 },
];

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Evaluates the muddy shoreline ridge Y for Level 11–20 (tucked cleanly behind the existing swamp edge).
 */
export function sampleLevel11To20ShoreY(
  x: number,
  width: number,
  horizonY: number,
  propScale: number
): number {
  const t = clamp(x / Math.max(1, width), 0, 1);
  const baseLift = 16 * propScale;
  const leftMound = Math.exp(-Math.pow((t - 0.16) / 0.24, 2)) * 12 * propScale;
  const rightBank = Math.pow(Math.max(0, (t - 0.42) / 0.58), 1.2) * 18 * propScale;
  const wave = Math.sin(t * Math.PI * 2.5) * 2.0 * propScale;
  return horizonY - baseLift - leftMound - rightBank + wave;
}

/**
 * Deterministic, proportionally scaled layout for Level 11–20 landmarks across portrait mobile & desktop.
 * Keeps the crescent moon below the top HUD and keeps the ancient stone arch & glowing lantern
 * prominently visible without stretching.
 */
export function getLevel11To20SceneryLayout(
  width: number,
  height: number,
  horizonY: number
): Level11To20SceneryLayout {
  const safeW = Math.max(320, width);
  const safeH = Math.max(300, height);
  const skyH = Math.max(120, horizonY);
  const isPortrait = safeH > safeW * 1.05;

  const propScale = clamp(Math.min(safeW / 430, skyH / 420), 0.72, 1.18);

  const moonRadius = Math.round(18.5 * propScale);
  const moonX = clamp(safeW * (isPortrait ? 0.27 : 0.235), 92, safeW * 0.34);
  const minSafeMoonY = isPortrait ? 174 : 132;
  const maxSafeMoonY = Math.max(minSafeMoonY, skyH * 0.45);
  const moonY = clamp(skyH * 0.38, minSafeMoonY, maxSafeMoonY);

  const archOuterRadius = 86 * propScale;
  const archInnerRadius = 56 * propScale;
  const archPillarHeight = 114 * propScale;
  const archCenterX = clamp(
    safeW * (isPortrait ? 0.78 : 0.735),
    safeW * 0.56,
    safeW - archOuterRadius * 0.9
  );
  const archBaseY = sampleLevel11To20ShoreY(archCenterX, safeW, horizonY, propScale) + 12 * propScale;

  const lanternX = clamp(archCenterX + archInnerRadius * 0.82, safeW * 0.5, safeW - 26 * propScale);
  const lanternBaseY = archBaseY + 3 * propScale;

  // Weathered SWAMP GHOST shoreline sign placed naturally on the left-center bank, clear of archway & moon
  const maxSafeSignX = Math.max(58 * propScale, archCenterX - archOuterRadius - 42 * propScale);
  const signX = clamp(safeW * (isPortrait ? 0.21 : 0.205), 52 * propScale, maxSafeSignX);
  const signBaseY = sampleLevel11To20ShoreY(signX, safeW, horizonY, propScale) + 18 * propScale;

  return {
    propScale,
    moonX,
    moonY,
    moonRadius,
    horizonY,
    archCenterX,
    archBaseY,
    archOuterRadius,
    archInnerRadius,
    archPillarHeight,
    lanternX,
    lanternBaseY,
    signX,
    signBaseY,
  };
}

interface StaticSceneryCache {
  key: string;
  canvas: HTMLCanvasElement;
  dpr: number;
}

let cachedRuinsLayer: StaticSceneryCache | null = null;

function getOrBuildStaticRuinsCanvas(
  width: number,
  height: number,
  horizonY: number,
  layout: Level11To20SceneryLayout
): StaticSceneryCache | null {
  if (typeof document === 'undefined') return null;
  const dpr =
    typeof window !== 'undefined' && window.devicePixelRatio
      ? Math.min(2, Math.max(1, window.devicePixelRatio))
      : 1;
  const cacheW = Math.ceil(width + 32);
  const cacheH = Math.ceil(horizonY + 96);
  const key = `${cacheW}x${cacheH}x${Math.round(horizonY)}x${dpr.toFixed(2)}`;

  if (cachedRuinsLayer && cachedRuinsLayer.key === key) {
    return cachedRuinsLayer;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(cacheW * dpr));
  canvas.height = Math.max(1, Math.round(cacheH * dpr));
  const offCtx = canvas.getContext('2d');
  if (!offCtx) return null;

  offCtx.save();
  offCtx.scale(dpr, dpr);
  offCtx.translate(16, 16);
  renderStaticRuinsScenery(offCtx, width, height, horizonY, layout);
  offCtx.restore();

  cachedRuinsLayer = { key, canvas, dpr };
  return cachedRuinsLayer;
}

/**
 * Releases the cached Level 11–20 offscreen scenery buffer (useful on cleanup or tests).
 */
export function clearLevel11To20SceneryCache(): void {
  cachedRuinsLayer = null;
}

/**
 * Draws the complete Level 11–20 ruined stone arch & misty night swamp scenery
 * strictly BEHIND the existing swamp water layer.
 */
export function drawLevel11To20RuinsScenery(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  horizonY: number,
  nowSeconds: number
): void {
  const layout = getLevel11To20SceneryLayout(width, height, horizonY);

  ctx.save();

  // 1. Static environment (cached once per viewport size for silky 60 FPS on mobile)
  const cached = getOrBuildStaticRuinsCanvas(width, height, horizonY, layout);
  if (cached) {
    ctx.drawImage(
      cached.canvas,
      0,
      0,
      cached.canvas.width,
      cached.canvas.height,
      -16,
      -16,
      cached.canvas.width / cached.dpr,
      cached.canvas.height / cached.dpr
    );
  } else {
    renderStaticRuinsScenery(ctx, width, height, horizonY, layout);
  }

  // 2. Subtle animated twinkling stars
  drawTwinklingStars(ctx, width, horizonY, nowSeconds, layout);

  // 3. Soft drifting mist wisp over the ruins
  drawAnimatedMistDrift(ctx, width, horizonY, nowSeconds, layout.propScale);

  // 4. Warm flickering lantern candlelight glow
  drawLanternCandleGlow(ctx, layout.lanternX, layout.lanternBaseY, layout.propScale, nowSeconds);

  // 5. Three tiny glowing fireflies drifting near the ruined wall & cattails
  drawAnimatedFireflies(ctx, width, horizonY, layout.propScale, nowSeconds);

  ctx.restore();
}

function renderStaticRuinsScenery(
  ctx: CanvasRenderingContext2D,
  width: number,
  _height: number,
  horizonY: number,
  layout: Level11To20SceneryLayout
): void {
  const s = layout.propScale;
  const inkW = clamp(2.2 * s, 1.75, 2.8);

  // 1. Calm warm twilight night sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 54);
  skyGrad.addColorStop(0, '#4E4648');
  skyGrad.addColorStop(0.42, '#5C5151');
  skyGrad.addColorStop(0.76, '#6B5E5B');
  skyGrad.addColorStop(1, '#6C605C');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-16, -16, width + 32, horizonY + 80);

  // 2. Soft cloudy & misty sky bands (matching the foggy dusk horizon of the reference)
  drawSkyCloudsAndMist(ctx, width, horizonY, s);

  // 3. Soft pale-cream crescent moon (upper-left sky)
  drawCrescentMoon(ctx, layout.moonX, layout.moonY, layout.moonRadius);

  // 4. Distant mountains & rolling dark hills
  drawDistantMountains(ctx, width, horizonY, s);

  // 5. Midground dark-sage tree/bush mounds & gnarled leafless dry trees
  drawDryGnarledTrees(ctx, width, horizonY, layout, inkW);
  drawMidgroundBushes(ctx, width, horizonY, layout, inkW);

  // 6. Natural earthy shoreline bank behind the existing living swamp
  drawShorelineBank(ctx, width, horizonY, s, inkW);

  // 7. Winding dirt path receding through the ancient stone archway
  drawArchwayDirtPath(ctx, layout, inkW);

  // 8. Left-to-center stepped ruined stone walls + cattails + lush foreground bushes
  drawRuinedStoneWalls(ctx, width, horizonY, layout, inkW);

  // 9. Centerpiece ancient mossy stone archway + climbing vines
  drawAncientStoneArchway(ctx, layout, inkW);

  // 9b. Shared weathered SWAMP GHOST shoreline sign blended into the ruins bank
  drawSwampGhostWoodenSign(ctx, layout.signX, layout.signBaseY, s * 0.88, inkW);

  // 10. Shoreline rocks, pebbles, grass tufts, and detailed weathered lantern frame
  drawForegroundShoreDetails(ctx, width, horizonY, layout, inkW);
  drawLanternFrame(ctx, layout.lanternX, layout.lanternBaseY, s, inkW);
}

function drawSkyCloudsAndMist(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  s: number
): void {
  ctx.save();

  // Layered soft warm-grey twilight cloud wisps sweeping behind mountains and arch
  const clouds = [
    { cx: width * 0.16, cy: horizonY * 0.56, rx: width * 0.28, ry: 34 * s, a: 0.24 },
    { cx: width * 0.58, cy: horizonY * 0.5, rx: width * 0.34, ry: 40 * s, a: 0.26 },
    { cx: width * 0.84, cy: horizonY * 0.44, rx: width * 0.26, ry: 32 * s, a: 0.22 },
    { cx: width * 0.46, cy: horizonY * 0.64, rx: width * 0.46, ry: 44 * s, a: 0.32 },
  ];

  for (let i = 0; i < clouds.length; i++) {
    const c = clouds[i];
    const g = ctx.createRadialGradient(c.cx, c.cy, c.ry * 0.15, c.cx, c.cy, Math.max(c.rx, c.ry));
    g.addColorStop(0, `rgba(148, 134, 128, ${c.a})`);
    g.addColorStop(0.6, `rgba(128, 115, 112, ${c.a * 0.45})`);
    g.addColorStop(1, 'rgba(128, 115, 112, 0)');
    ctx.fillStyle = g;
    ctx.save();
    ctx.translate(c.cx, c.cy);
    ctx.scale(c.rx / Math.max(1, c.ry), 1);
    ctx.beginPath();
    ctx.arc(0, 0, c.ry, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawCrescentMoon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number
): void {
  ctx.save();
  ctx.translate(cx, cy);

  const halo = ctx.createRadialGradient(-r * 0.15, r * 0.1, r * 0.25, 0, 0, r * 2.4);
  halo.addColorStop(0, 'rgba(226, 216, 168, 0.14)');
  halo.addColorStop(0.6, 'rgba(226, 216, 168, 0.04)');
  halo.addColorStop(1, 'rgba(226, 216, 168, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(-0.46);
  const startA = 0.44;
  const endA = Math.PI * 2 - 0.44;
  const tipX = Math.cos(startA) * r;
  const tipY = Math.sin(startA) * r;

  ctx.fillStyle = '#E5DBA9';
  ctx.beginPath();
  ctx.arc(0, 0, r, startA, endA, false);
  ctx.bezierCurveTo(-r * 0.22, -r * 0.48, -r * 0.22, r * 0.48, tipX, tipY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawDistantMountains(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  s: number
): void {
  const skyH = Math.max(150, horizonY);
  const leftPeakH = clamp(skyH * 0.46, 108 * s, 215 * s);
  const midValleyH = clamp(skyH * 0.25, 56 * s, 120 * s);

  ctx.save();

  // Far misty mountain ridge (prominent soft left mountain sloping right behind the stone arch)
  ctx.fillStyle = '#534D51';
  ctx.beginPath();
  ctx.moveTo(-16, horizonY + 36);
  ctx.lineTo(-16, horizonY - leftPeakH * 0.92);
  ctx.bezierCurveTo(
    width * 0.12,
    horizonY - leftPeakH * 1.06,
    width * 0.26,
    horizonY - leftPeakH * 0.88,
    width * 0.44,
    horizonY - midValleyH * 1.16
  );
  ctx.bezierCurveTo(
    width * 0.6,
    horizonY - midValleyH * 0.88,
    width * 0.78,
    horizonY - midValleyH * 1.24,
    width + 16,
    horizonY - midValleyH * 1.18
  );
  ctx.lineTo(width + 16, horizonY + 36);
  ctx.closePath();
  ctx.fill();

  // Closer dark rolling hill ridge
  ctx.fillStyle = '#47464A';
  ctx.beginPath();
  ctx.moveTo(-16, horizonY + 36);
  ctx.lineTo(-16, horizonY - leftPeakH * 0.68);
  ctx.bezierCurveTo(
    width * 0.15,
    horizonY - leftPeakH * 0.72,
    width * 0.34,
    horizonY - midValleyH * 0.92,
    width * 0.56,
    horizonY - midValleyH * 0.82
  );
  ctx.bezierCurveTo(
    width * 0.76,
    horizonY - midValleyH * 0.72,
    width * 0.9,
    horizonY - midValleyH * 1.08,
    width + 16,
    horizonY - midValleyH * 1.0
  );
  ctx.lineTo(width + 16, horizonY + 36);
  ctx.closePath();
  ctx.fill();

  // Soft low mist band separating distant mountains from nearer bushes/ruins
  const mistGrad = ctx.createLinearGradient(0, horizonY - midValleyH * 1.15, 0, horizonY - 12 * s);
  mistGrad.addColorStop(0, 'rgba(130, 120, 118, 0)');
  mistGrad.addColorStop(0.55, 'rgba(130, 120, 118, 0.22)');
  mistGrad.addColorStop(1, 'rgba(130, 120, 118, 0)');
  ctx.fillStyle = mistGrad;
  ctx.fillRect(-16, horizonY - midValleyH * 1.2, width + 32, midValleyH * 1.15);

  ctx.restore();
}

function drawDryGnarledTrees(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  layout: Level11To20SceneryLayout,
  inkW: number
): void {
  const s = layout.propScale;
  const archSpringY = layout.archBaseY - layout.archPillarHeight;

  // 1. Mid-left smaller gnarled dry tree peeking prominently above the bushes left of the stone arch
  const midTreeX = layout.archCenterX - layout.archOuterRadius * 1.18;
  const midTreeBaseY = horizonY - 72 * s;
  drawGnarledTreeSilhouette(ctx, midTreeX, midTreeBaseY, 0.72 * s, inkW, -1);

  // 2. Large dramatic dry gnarled tree rising above and behind the upper-right of the stone arch
  const rightTreeX = Math.min(width - 12 * s, layout.archCenterX + layout.archOuterRadius * 0.86);
  const rightTreeBaseY = archSpringY - 6 * s;
  drawGnarledTreeSilhouette(ctx, rightTreeX, rightTreeBaseY, 1.08 * s, inkW, -1);
}

function drawGnarledTreeSilhouette(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  scale: number,
  inkW: number,
  leanDir: -1 | 1
): void {
  ctx.save();
  ctx.translate(baseX, baseY);
  ctx.strokeStyle = INK;
  ctx.fillStyle = '#4A4346';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Tapered crooked main trunk
  ctx.beginPath();
  ctx.moveTo(-6.5 * scale, 22 * scale);
  ctx.quadraticCurveTo(-3 * scale * leanDir, -20 * scale, 5 * scale * leanDir, -58 * scale);
  ctx.lineTo(11 * scale * leanDir, -56 * scale);
  ctx.quadraticCurveTo(5 * scale * leanDir, -18 * scale, 6.5 * scale, 22 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = Math.max(1.4, inkW * 0.82);
  ctx.stroke();

  // Crooked leafless branches reaching into the foggy twilight sky
  const branches: readonly [number, number, number, number, number, number, number][] = [
    [4 * leanDir, -44, 24 * leanDir, -60, 48 * leanDir, -78, 4.0],
    [26 * leanDir, -62, 34 * leanDir, -78, 28 * leanDir, -94, 2.3],
    [32 * leanDir, -68, 50 * leanDir, -72, 64 * leanDir, -66, 2.1],
    [7 * leanDir, -56, -10 * leanDir, -78, -22 * leanDir, -104, 3.6],
    [-6 * leanDir, -74, 4 * leanDir, -92, 12 * leanDir, -106, 2.2],
    [-14 * leanDir, -84, -30 * leanDir, -90, -44 * leanDir, -84, 2.0],
    [1 * leanDir, -26, 20 * leanDir, -38, 34 * leanDir, -48, 2.6],
  ];

  for (let i = 0; i < branches.length; i++) {
    const [x0, y0, cx, cy, x1, y1, w] = branches[i];
    ctx.beginPath();
    ctx.moveTo(x0 * scale, y0 * scale);
    ctx.quadraticCurveTo(cx * scale, cy * scale, x1 * scale, y1 * scale);
    ctx.lineWidth = Math.max(1.3, w * scale);
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  ctx.restore();
}

function drawMidgroundBushes(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  layout: Level11To20SceneryLayout,
  inkW: number
): void {
  const s = layout.propScale;

  ctx.save();
  // Clean single-contour organic bush treeline behind the left ruined wall (zero inner intersecting strokes)
  ctx.fillStyle = '#4B5B4A';
  ctx.beginPath();
  ctx.moveTo(-16, horizonY + 20);
  ctx.lineTo(-16, horizonY - 76 * s);
  ctx.quadraticCurveTo(width * 0.05, horizonY - 94 * s, width * 0.12, horizonY - 82 * s);
  ctx.quadraticCurveTo(width * 0.2, horizonY - 112 * s, width * 0.29, horizonY - 94 * s);
  ctx.quadraticCurveTo(width * 0.37, horizonY - 102 * s, width * 0.44, horizonY - 86 * s);
  ctx.quadraticCurveTo(width * 0.51, horizonY - 90 * s, width * 0.57, horizonY - 72 * s);
  ctx.quadraticCurveTo(width * 0.65, horizonY - 64 * s, width * 0.74, horizonY - 70 * s);
  ctx.quadraticCurveTo(width * 0.86, horizonY - 86 * s, width + 16, horizonY - 76 * s);
  ctx.lineTo(width + 16, horizonY + 20);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.6, inkW * 0.9);
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawShorelineBank(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  s: number,
  inkW: number
): void {
  const steps = 28;
  ctx.save();

  const bankGrad = ctx.createLinearGradient(0, horizonY - 46 * s, 0, horizonY + 38);
  bankGrad.addColorStop(0, '#6B5C58');
  bankGrad.addColorStop(0.55, '#5F514F');
  bankGrad.addColorStop(1, '#554747');

  ctx.beginPath();
  ctx.moveTo(-16, horizonY + 64);
  for (let i = 0; i <= steps; i++) {
    const x = -16 + ((width + 32) * i) / steps;
    const y = sampleLevel11To20ShoreY(x, width, horizonY, s);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(width + 16, horizonY + 64);
  ctx.closePath();
  ctx.fillStyle = bankGrad;
  ctx.fill();

  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const x = -16 + ((width + 32) * i) / steps;
    const y = sampleLevel11To20ShoreY(x, width, horizonY, s);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = clamp(inkW * 1.05, 1.9, 3.0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.restore();
}

function drawArchwayDirtPath(
  ctx: CanvasRenderingContext2D,
  layout: Level11To20SceneryLayout,
  inkW: number
): void {
  const s = layout.propScale;
  const cx = layout.archCenterX;
  const baseY = layout.archBaseY + 6 * s;
  const innerR = layout.archInnerRadius;

  ctx.save();
  // Clip to the interior opening of the ancient stone arch
  ctx.beginPath();
  ctx.arc(cx, baseY - layout.archPillarHeight + 12 * s, innerR + 4 * s, Math.PI, 0, false);
  ctx.lineTo(cx + innerR + 4 * s, baseY + 6 * s);
  ctx.lineTo(cx - innerR - 4 * s, baseY + 6 * s);
  ctx.closePath();
  ctx.clip();

  // Warm shoreline earth blending seamlessly across the arch base (zero green seam!)
  ctx.fillStyle = '#685954';
  ctx.fillRect(cx - innerR - 10, baseY - 40 * s, (innerR + 10) * 2, 52 * s);

  // Soft distant grassy knolls receding behind the dirt trail
  ctx.fillStyle = '#536250';
  ctx.beginPath();
  ctx.moveTo(cx - innerR - 10, baseY - 26 * s);
  ctx.quadraticCurveTo(cx - innerR * 0.4, baseY - 58 * s, cx - innerR * 0.08, baseY - 54 * s);
  ctx.quadraticCurveTo(cx + innerR * 0.45, baseY - 68 * s, cx + innerR + 10, baseY - 52 * s);
  ctx.lineTo(cx + innerR + 10, baseY - 14 * s);
  ctx.quadraticCurveTo(cx + innerR * 0.25, baseY - 26 * s, cx - innerR - 10, baseY - 16 * s);
  ctx.closePath();
  ctx.fill();

  // Winding dirt path leading from the shoreline smoothly through the arch into the distant knolls
  ctx.fillStyle = '#6E5E57';
  ctx.beginPath();
  ctx.moveTo(cx - innerR * 0.96, baseY + 10 * s);
  ctx.bezierCurveTo(
    cx - innerR * 0.62,
    baseY - 18 * s,
    cx + innerR * 0.08,
    baseY - 34 * s,
    cx - innerR * 0.34,
    baseY - 58 * s
  );
  ctx.lineTo(cx - innerR * 0.02, baseY - 58 * s);
  ctx.bezierCurveTo(
    cx + innerR * 0.46,
    baseY - 36 * s,
    cx + innerR * 0.34,
    baseY - 14 * s,
    cx + innerR * 0.98,
    baseY + 10 * s
  );
  ctx.closePath();
  ctx.fill();

  // Subtle curved trail edge ink lines (open at bottom so path flows seamlessly onto shore)
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.2, inkW * 0.64);
  ctx.beginPath();
  ctx.moveTo(cx - innerR * 0.72, baseY - 4 * s);
  ctx.bezierCurveTo(
    cx - innerR * 0.48,
    baseY - 20 * s,
    cx + innerR * 0.04,
    baseY - 34 * s,
    cx - innerR * 0.34,
    baseY - 58 * s
  );
  ctx.moveTo(cx - innerR * 0.02, baseY - 58 * s);
  ctx.bezierCurveTo(
    cx + innerR * 0.44,
    baseY - 36 * s,
    cx + innerR * 0.32,
    baseY - 16 * s,
    cx + innerR * 0.68,
    baseY - 4 * s
  );
  ctx.stroke();

  // Tiny scattered path pebbles & grass flicks
  ctx.fillStyle = '#5B4E4A';
  ctx.beginPath();
  ctx.ellipse(cx - 10 * s, baseY - 16 * s, 3.2 * s, 1.5 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 12 * s, baseY - 24 * s, 2.6 * s, 1.3 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(cx - 2 * s, baseY - 36 * s, 2.2 * s, 1.1 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawStoneBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  shade: string,
  inkW: number,
  mossyTop = false
): void {
  const cut = Math.min(w, h) * 0.14;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + w - cut, y);
  ctx.lineTo(x + w, y + cut);
  ctx.lineTo(x + w, y + h - cut);
  ctx.lineTo(x + w - cut, y + h);
  ctx.lineTo(x + cut, y + h);
  ctx.lineTo(x, y + h - cut);
  ctx.lineTo(x, y + cut);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();

  // Lower-right storybook shading bevel
  ctx.beginPath();
  ctx.moveTo(x + w * 0.2, y + h);
  ctx.lineTo(x + w - cut, y + h);
  ctx.lineTo(x + w, y + h - cut);
  ctx.lineTo(x + w, y + cut);
  ctx.lineTo(x + w * 0.78, y + h * 0.72);
  ctx.closePath();
  ctx.fillStyle = shade;
  ctx.fill();

  if (mossyTop) {
    ctx.beginPath();
    ctx.moveTo(x + cut, y);
    ctx.lineTo(x + w * 0.68, y);
    ctx.quadraticCurveTo(x + w * 0.56, y + h * 0.42, x + w * 0.34, y + h * 0.28);
    ctx.quadraticCurveTo(x + w * 0.16, y + h * 0.4, x, y + cut);
    ctx.closePath();
    ctx.fillStyle = '#5D7455';
    ctx.fill();
  }

  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + w - cut, y);
  ctx.lineTo(x + w, y + cut);
  ctx.lineTo(x + w, y + h - cut);
  ctx.lineTo(x + w - cut, y + h);
  ctx.lineTo(x + cut, y + h);
  ctx.lineTo(x, y + h - cut);
  ctx.lineTo(x, y + cut);
  ctx.closePath();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.5, inkW * 0.85);
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawRuinedStoneWalls(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  layout: Level11To20SceneryLayout,
  inkW: number
): void {
  const s = layout.propScale;
  const bh = 15 * s;
  const leftArchEdge = layout.archCenterX - layout.archOuterRadius;

  // 1. Left stepped ruined stone wall descending toward center shoreline
  const leftEndX = Math.max(width * 0.34, leftArchEdge - 92 * s);
  const leftRows = [
    { startX: -12, endX: leftEndX, yOff: 0, bw: 32 * s },
    { startX: -12, endX: leftEndX - 18 * s, yOff: -bh, bw: 30 * s },
    { startX: -12, endX: leftEndX - 46 * s, yOff: -bh * 2, bw: 28 * s },
    { startX: -12, endX: leftEndX - 78 * s, yOff: -bh * 3, bw: 28 * s },
    { startX: -12, endX: leftEndX - 108 * s, yOff: -bh * 4, bw: 26 * s },
  ];

  const tones = ['#857A71', '#7A7068', '#8D8278', '#756C65'];
  for (let r = 0; r < leftRows.length; r++) {
    const row = leftRows[r];
    if (row.endX <= row.startX + 12 * s) continue;
    let x = row.startX - (r % 2) * (row.bw * 0.42);
    let idx = 0;
    while (x < row.endX) {
      const w = Math.min(row.bw, row.endX - x);
      if (w > 11 * s) {
        const shoreY = sampleLevel11To20ShoreY(x + w * 0.5, width, horizonY, s);
        const y = shoreY - 10 * s + row.yOff;
        const fill = tones[(r + idx) % tones.length];
        drawStoneBlock(ctx, x, y, w, bh + 1, fill, '#655D58', inkW, r >= leftRows.length - 2 && idx % 2 === 0);
      }
      x += row.bw;
      idx++;
    }
  }

  // 2. Cattail & tall reed cluster nestled in the break of the ruined stone wall
  const gapX = leftEndX + 16 * s;
  const gapY = sampleLevel11To20ShoreY(gapX, width, horizonY, s) - 6 * s;
  drawCattailGroup(ctx, gapX, gapY, 0.88 * s, inkW);

  // 3. Center-right stepped wall rising into the left pillar of the stone arch
  const rightWallStart = Math.max(gapX + 18 * s, leftArchEdge - 72 * s);
  const rightWallEnd = leftArchEdge + 8 * s;
  if (rightWallEnd > rightWallStart + 18 * s) {
    const rightRows = [
      { x0: rightWallStart, x1: rightWallEnd, yOff: 0 },
      { x0: rightWallStart + 12 * s, x1: rightWallEnd, yOff: -bh },
      { x0: rightWallStart + 26 * s, x1: rightWallEnd, yOff: -bh * 2 },
      { x0: rightWallStart + 42 * s, x1: rightWallEnd, yOff: -bh * 3 },
    ];
    for (let r = 0; r < rightRows.length; r++) {
      const row = rightRows[r];
      let x = row.x0;
      let idx = 0;
      const bw = 27 * s;
      while (x < row.x1) {
        const w = Math.min(bw, row.x1 - x);
        if (w > 10 * s) {
          const shoreY = sampleLevel11To20ShoreY(x + w * 0.5, width, horizonY, s);
          const y = shoreY - 8 * s + row.yOff;
          drawStoneBlock(
            ctx,
            x,
            y,
            w,
            bh + 1,
            tones[(r + idx + 1) % tones.length],
            '#655D58',
            inkW,
            r === rightRows.length - 1
          );
        }
        x += bw;
        idx++;
      }
    }
  }

  // 4. Foreground left leafy bush hugging the base of the left stone wall
  const leftBushBaseY = sampleLevel11To20ShoreY(width * 0.1, width, horizonY, s) + 2 * s;
  drawLushBushCluster(ctx, width * 0.09, leftBushBaseY, 1.02 * s, inkW);

  // Second smaller cattail & reed tuft near the base of the left arch pillar
  const archReedX = leftArchEdge - 6 * s;
  const archReedY = sampleLevel11To20ShoreY(archReedX, width, horizonY, s) + 5 * s;
  drawCattailGroup(ctx, archReedX, archReedY, 0.72 * s, inkW);
}

function drawAncientStoneArchway(
  ctx: CanvasRenderingContext2D,
  layout: Level11To20SceneryLayout,
  inkW: number
): void {
  const s = layout.propScale;
  const cx = layout.archCenterX;
  const baseY = layout.archBaseY;
  const outerR = layout.archOuterRadius;
  const innerR = layout.archInnerRadius;
  const pillarW = outerR - innerR;
  const pillarH = layout.archPillarHeight;
  const archSpringY = baseY - pillarH;

  ctx.save();

  // 1. Left & Right Stacked Stone Pillars
  const pillarBlocks = 5;
  const blockH = pillarH / pillarBlocks;
  const pillarTones = ['#877C73', '#7A7068', '#8F847A', '#746B64', '#82776F'];

  for (const side of [-1, 1] as const) {
    const px = side === -1 ? cx - outerR : cx + innerR;
    for (let i = 0; i < pillarBlocks; i++) {
      const by = baseY - (i + 1) * blockH;
      drawStoneBlock(
        ctx,
        px,
        by,
        pillarW,
        blockH + 1,
        pillarTones[(i + (side === 1 ? 2 : 0)) % pillarTones.length],
        '#645C57',
        inkW,
        i === pillarBlocks - 1
      );
    }

    // Capital stone ledge crowning each pillar
    const capPad = 5 * s;
    drawStoneBlock(
      ctx,
      px - capPad,
      archSpringY - 12 * s,
      pillarW + capPad * 2,
      14 * s,
      '#8E8379',
      '#675E58',
      inkW,
      true
    );
  }

  // 2. Semicircular Stone Arch Ring (11 hand-drawn faceted voussoir blocks + keystone)
  const archCenterY = archSpringY - 8 * s;
  const blockCount = 11;
  for (let i = 0; i < blockCount; i++) {
    const a0 = Math.PI + (i / blockCount) * Math.PI;
    const a1 = Math.PI + ((i + 1) / blockCount) * Math.PI;
    const isKeystone = i === Math.floor(blockCount / 2);
    const rOut = outerR + (isKeystone ? 4 * s : 0);
    const rIn = innerR - (isKeystone ? 2 * s : 0);

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a0) * rIn, archCenterY + Math.sin(a0) * rIn);
    ctx.lineTo(cx + Math.cos(a0) * rOut, archCenterY + Math.sin(a0) * rOut);
    ctx.arc(cx, archCenterY, rOut, a0, a1, false);
    ctx.lineTo(cx + Math.cos(a1) * rIn, archCenterY + Math.sin(a1) * rIn);
    ctx.arc(cx, archCenterY, rIn, a1, a0, true);
    ctx.closePath();

    ctx.fillStyle = isKeystone ? '#91867C' : i % 2 === 0 ? '#857A71' : '#786E66';
    ctx.fill();

    // Inner-ring shadow along underside of each voussoir
    const midR = rIn + (rOut - rIn) * 0.28;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a0) * rIn, archCenterY + Math.sin(a0) * rIn);
    ctx.lineTo(cx + Math.cos(a0) * midR, archCenterY + Math.sin(a0) * midR);
    ctx.arc(cx, archCenterY, midR, a0, a1, false);
    ctx.lineTo(cx + Math.cos(a1) * rIn, archCenterY + Math.sin(a1) * rIn);
    ctx.arc(cx, archCenterY, rIn, a1, a0, true);
    ctx.closePath();
    ctx.fillStyle = '#5F5753';
    ctx.fill();

    // Crisp cartoon stone outline
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a0) * rIn, archCenterY + Math.sin(a0) * rIn);
    ctx.lineTo(cx + Math.cos(a0) * rOut, archCenterY + Math.sin(a0) * rOut);
    ctx.arc(cx, archCenterY, rOut, a0, a1, false);
    ctx.lineTo(cx + Math.cos(a1) * rIn, archCenterY + Math.sin(a1) * rIn);
    ctx.arc(cx, archCenterY, rIn, a1, a0, true);
    ctx.closePath();
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.6, inkW * 0.9);
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  // 3. Moss patches & winding vines across the arch crown & pillars
  drawArchMossAndVines(ctx, cx, archCenterY, baseY, outerR, innerR, s, inkW);

  ctx.restore();
}

function drawArchMossAndVines(
  ctx: CanvasRenderingContext2D,
  cx: number,
  archCenterY: number,
  baseY: number,
  outerR: number,
  innerR: number,
  s: number,
  inkW: number
): void {
  ctx.save();

  // Moss pads clinging to upper arch stones
  const mossAngles = [Math.PI * 1.18, Math.PI * 1.46, Math.PI * 1.72];
  for (let i = 0; i < mossAngles.length; i++) {
    const a = mossAngles[i];
    const mx = cx + Math.cos(a) * (outerR - 4 * s);
    const my = archCenterY + Math.sin(a) * (outerR - 4 * s);
    ctx.beginPath();
    ctx.ellipse(mx, my, 15 * s, 6.5 * s, a + Math.PI * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? '#5D7455' : '#6A8361';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.3, inkW * 0.72);
    ctx.stroke();
  }

  // Curving vines across the top, dangling down inside the arch, and wrapping both pillars
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2.0, 2.7 * s);
  ctx.lineCap = 'round';
  ctx.fillStyle = '#5B7453';

  const drawVineCurve = (pts: readonly [number, number][]) => {
    if (pts.length < 3) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i += 2) {
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(2.1, 2.8 * s);
    ctx.stroke();
    ctx.strokeStyle = '#5A7352';
    ctx.lineWidth = Math.max(1.0, 1.3 * s);
    ctx.stroke();

    // Small hand-drawn leaves along the vine
    for (let i = 1; i < pts.length; i++) {
      const [lx, ly] = pts[i];
      const angle = i % 2 === 0 ? -0.6 : 0.7;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.ellipse(4 * s, 0, 5.2 * s, 2.6 * s, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#5F7957';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.1, inkW * 0.6);
      ctx.stroke();
      ctx.restore();
    }
  };

  // Crown vine draping into arch opening
  drawVineCurve([
    [cx - outerR * 0.62, archCenterY - outerR * 0.74],
    [cx - outerR * 0.25, archCenterY - outerR * 0.96],
    [cx + outerR * 0.12, archCenterY - innerR * 0.88],
    [cx + outerR * 0.04, archCenterY - innerR * 0.42],
    [cx - outerR * 0.1, archCenterY - innerR * 0.12],
  ]);

  // Left pillar creeping vine
  drawVineCurve([
    [cx - outerR + 6 * s, baseY - 12 * s],
    [cx - innerR + 4 * s, baseY - 46 * s],
    [cx - outerR + 10 * s, baseY - 78 * s],
    [cx - innerR - 4 * s, archCenterY + 6 * s],
    [cx - outerR * 0.72, archCenterY - outerR * 0.56],
  ]);

  // Right pillar creeping vine looping toward lantern
  drawVineCurve([
    [cx + outerR - 4 * s, baseY - 8 * s],
    [cx + innerR - 4 * s, baseY - 38 * s],
    [cx + outerR - 8 * s, baseY - 72 * s],
  ]);

  ctx.restore();
}

function drawLushBushCluster(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  scale: number,
  inkW: number
): void {
  ctx.save();
  ctx.translate(cx, baseY);

  // Smooth single-contour leafy foreground bush (zero inner intersecting arc chords)
  ctx.beginPath();
  ctx.moveTo(-66 * scale, 4 * scale);
  ctx.quadraticCurveTo(-64 * scale, -26 * scale, -40 * scale, -32 * scale);
  ctx.quadraticCurveTo(-24 * scale, -56 * scale, 2 * scale, -46 * scale);
  ctx.quadraticCurveTo(28 * scale, -50 * scale, 42 * scale, -26 * scale);
  ctx.quadraticCurveTo(60 * scale, -22 * scale, 62 * scale, 4 * scale);
  ctx.closePath();

  ctx.fillStyle = '#536A50';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.7, inkW * 0.95);
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Subtle hand-drawn internal scalloped leaf strokes matching the reference art
  ctx.beginPath();
  ctx.moveTo(-30 * scale, -18 * scale);
  ctx.quadraticCurveTo(-24 * scale, -25 * scale, -17 * scale, -18 * scale);
  ctx.moveTo(4 * scale, -24 * scale);
  ctx.quadraticCurveTo(10 * scale, -31 * scale, 16 * scale, -24 * scale);
  ctx.moveTo(22 * scale, -11 * scale);
  ctx.quadraticCurveTo(28 * scale, -17 * scale, 34 * scale, -11 * scale);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.2, inkW * 0.62);
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.restore();
}

function drawCattailGroup(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  s: number,
  inkW: number
): void {
  ctx.save();
  ctx.translate(x, baseY);

  const stems = [
    { startX: -6 * s, ctrlX: -12 * s, topX: -18 * s, topY: -76 * s, tilt: -0.18 },
    { startX: 4 * s, ctrlX: 10 * s, topX: 18 * s, topY: -82 * s, tilt: 0.22 },
  ];

  for (let i = 0; i < stems.length; i++) {
    const st = stems[i];
    ctx.beginPath();
    ctx.moveTo(st.startX, 2 * s);
    ctx.quadraticCurveTo(st.ctrlX, st.topY * 0.55, st.topX, st.topY);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.8, 2.5 * s);
    ctx.lineCap = 'round';
    ctx.stroke();

    const hx = st.startX * 0.14 + st.ctrlX * 0.24 + st.topX * 0.62;
    const hy = st.topY * 0.78;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(st.tilt);
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.0 * s, 12.2 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#5C4B46';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.5, inkW * 0.8);
    ctx.stroke();
    ctx.restore();
  }

  const blades = [
    { bx: -9, tipX: -24, tipY: -40, w: 3.8, color: '#566C52' },
    { bx: -4, tipX: -11, tipY: -50, w: 4.3, color: '#647C5E' },
    { bx: 1, tipX: 2, tipY: -54, w: 4.5, color: '#6A8264' },
    { bx: 6, tipX: 20, tipY: -42, w: 4.0, color: '#586F54' },
  ];

  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.4, inkW * 0.8);
  ctx.lineJoin = 'round';
  for (let i = 0; i < blades.length; i++) {
    const b = blades[i];
    ctx.beginPath();
    ctx.moveTo((b.bx - b.w * 0.5) * s, 3 * s);
    ctx.quadraticCurveTo((b.bx + b.tipX) * 0.46 * s, b.tipY * 0.54 * s, b.tipX * s, b.tipY * s);
    ctx.quadraticCurveTo((b.bx + b.tipX) * 0.54 * s, b.tipY * 0.52 * s, (b.bx + b.w * 0.5) * s, 3 * s);
    ctx.closePath();
    ctx.fillStyle = b.color;
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawForegroundShoreDetails(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  layout: Level11To20SceneryLayout,
  inkW: number
): void {
  const s = layout.propScale;

  // Left shoreline faceted stone & grass tufts
  const rx1 = width * 0.085;
  const ry1 = sampleLevel11To20ShoreY(rx1, width, horizonY, s) + 3 * s;
  drawFacetedRock(ctx, rx1, ry1, 16 * s, 9.5 * s, inkW);
  drawGrassTuft(ctx, width * 0.036, ry1 + 2 * s, 0.82 * s, inkW);

  // Center shoreline rocks & pebbles
  const rx2 = width * 0.51;
  const ry2 = sampleLevel11To20ShoreY(rx2, width, horizonY, s) + 9 * s;
  drawFacetedRock(ctx, rx2, ry2, 15 * s, 8.5 * s, inkW * 0.92);
  drawFacetedRock(ctx, width * 0.585, ry2 + 4 * s, 6.5 * s, 4.0 * s, inkW * 0.82);

  // Grass sprigs flanking arch base and lantern
  const gx1 = width * 0.39;
  drawGrassTuft(ctx, gx1, sampleLevel11To20ShoreY(gx1, width, horizonY, s) + 2 * s, 0.72 * s, inkW);
  drawGrassTuft(ctx, layout.lanternX - 24 * s, layout.lanternBaseY + 3 * s, 0.68 * s, inkW);
  drawGrassTuft(ctx, Math.min(width - 14 * s, layout.lanternX + 26 * s), layout.lanternBaseY + 2 * s, 0.76 * s, inkW);
}

function drawFacetedRock(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  rx: number,
  ry: number,
  inkW: number
): void {
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.beginPath();
  ctx.moveTo(-rx, 0);
  ctx.lineTo(-rx * 0.64, -ry * 0.85);
  ctx.lineTo(-rx * 0.05, -ry);
  ctx.lineTo(rx * 0.62, -ry * 0.74);
  ctx.lineTo(rx, 0.5);
  ctx.lineTo(rx * 0.3, ry * 0.22);
  ctx.lineTo(-rx * 0.42, ry * 0.16);
  ctx.closePath();
  ctx.fillStyle = '#7E7676';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.5, inkW * 0.9);
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawGrassTuft(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  scale: number,
  inkW: number
): void {
  ctx.save();
  ctx.translate(x, baseY);
  const blades = [
    { dx: -11, h: 16, lean: -12, w: 4.2, shade: '#5A7055' },
    { dx: -3, h: 23, lean: -4, w: 5.0, shade: '#6A8263' },
    { dx: 5, h: 21, lean: 6, w: 4.8, shade: '#61785C' },
    { dx: 12, h: 15, lean: 13, w: 4.2, shade: '#586E53' },
  ];
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.4, inkW * 0.82);
  ctx.lineJoin = 'round';
  for (let i = 0; i < blades.length; i++) {
    const b = blades[i];
    const bx = b.dx * scale * 0.44;
    const tipX = (b.dx + b.lean) * scale;
    const tipY = -b.h * scale;
    const hw = b.w * scale * 0.52;
    ctx.beginPath();
    ctx.moveTo(bx - hw, 2 * scale);
    ctx.quadraticCurveTo(bx + b.lean * 0.35 * scale - hw * 0.4, tipY * 0.55, tipX, tipY);
    ctx.quadraticCurveTo(bx + b.lean * 0.35 * scale + hw * 0.55, tipY * 0.55, bx + hw, 2 * scale);
    ctx.closePath();
    ctx.fillStyle = b.shade;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawLanternFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  s: number,
  inkW: number
): void {
  ctx.save();
  ctx.translate(x, baseY);
  ctx.rotate(0.06);

  const w = 13 * s;
  const h = 23 * s;

  // Lantern base pedestal
  ctx.fillStyle = '#4B4547';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.5, inkW * 0.82);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.rect(-w * 0.65, -4 * s, w * 1.3, 4.5 * s);
  ctx.fill();
  ctx.stroke();

  // Warm illuminated glass chamber
  ctx.beginPath();
  ctx.moveTo(-w * 0.55, -4 * s);
  ctx.lineTo(-w * 0.68, -h);
  ctx.lineTo(w * 0.68, -h);
  ctx.lineTo(w * 0.55, -4 * s);
  ctx.closePath();
  ctx.fillStyle = '#E8CC84';
  ctx.fill();
  ctx.stroke();

  // Little candle stub inside
  ctx.fillStyle = '#F7E7B8';
  ctx.beginPath();
  ctx.rect(-2.4 * s, -12 * s, 4.8 * s, 7.5 * s);
  ctx.fill();
  ctx.stroke();

  // Center lantern mullion bar
  ctx.beginPath();
  ctx.moveTo(0, -4 * s);
  ctx.lineTo(0, -h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.2, 1.5 * s);
  ctx.stroke();

  // Peaked roof cap + top carrying ring
  ctx.fillStyle = '#4B4547';
  ctx.beginPath();
  ctx.moveTo(-w * 0.86, -h);
  ctx.lineTo(0, -h - 8.5 * s);
  ctx.lineTo(w * 0.86, -h);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, -h - 11.5 * s, 3.2 * s, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function drawTwinklingStars(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  nowSeconds: number,
  layout: Level11To20SceneryLayout
): void {
  const s = layout.propScale;
  const topY = Math.max(66, horizonY * 0.14);
  const spanY = Math.max(40, horizonY * 0.54 - topY);
  const moonClearSq = Math.pow(layout.moonRadius * 2.5, 2);

  ctx.save();
  ctx.fillStyle = '#E8DFB8';
  for (let i = 0; i < SCENERY_STARS.length; i++) {
    const st = SCENERY_STARS[i];
    const sx = st.nx * width;
    const sy = topY + st.ny * spanY;
    const dx = sx - layout.moonX;
    const dy = sy - layout.moonY;
    if (dx * dx + dy * dy < moonClearSq) continue;
    const twinkle = 0.8 + 0.2 * Math.sin(nowSeconds * 0.95 + st.phase);
    ctx.globalAlpha = clamp(st.alpha * twinkle, 0.25, 0.92);
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(0.95, st.radius * (0.78 + 0.22 * s)), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawAnimatedMistDrift(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  nowSeconds: number,
  s: number
): void {
  ctx.save();
  const drift = Math.sin(nowSeconds * 0.18) * 18 * s;
  const cx = width * 0.52 + drift;
  const cy = horizonY - 46 * s;
  const rx = width * 0.36;
  const ry = 22 * s;
  const g = ctx.createRadialGradient(cx, cy, 4 * s, cx, cy, rx);
  g.addColorStop(0, 'rgba(166, 156, 148, 0.1)');
  g.addColorStop(1, 'rgba(166, 156, 148, 0)');
  ctx.fillStyle = g;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / Math.max(1, rx));
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawLanternCandleGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  s: number,
  nowSeconds: number
): void {
  const flicker = 0.92 + 0.08 * Math.sin(nowSeconds * 6.4) + 0.04 * Math.sin(nowSeconds * 13.7);
  const gy = baseY - 14 * s;
  const glowR = 54 * s * flicker;

  ctx.save();
  const halo = ctx.createRadialGradient(x, gy, 2 * s, x, gy, glowR);
  halo.addColorStop(0, 'rgba(255, 232, 152, 0.44)');
  halo.addColorStop(0.45, 'rgba(236, 195, 108, 0.16)');
  halo.addColorStop(1, 'rgba(236, 195, 108, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, gy, glowR, 0, Math.PI * 2);
  ctx.fill();

  // Bright flickering teardrop candle flame inside lantern glass
  ctx.fillStyle = '#FFF3C4';
  ctx.beginPath();
  ctx.ellipse(x + 0.8 * s, gy - 1.5 * s, 2.2 * s * flicker, 3.6 * s * flicker, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAnimatedFireflies(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  s: number,
  nowSeconds: number
): void {
  ctx.save();
  for (let i = 0; i < FIREFLIES.length; i++) {
    const f = FIREFLIES[i];
    const fx = f.nx * width + Math.sin(nowSeconds * 0.9 + f.phase) * f.driftX * s;
    const fy = horizonY + f.nyOffset * s + Math.cos(nowSeconds * 1.25 + f.phase) * f.driftY * s;
    const pulse = 0.72 + 0.28 * Math.sin(nowSeconds * 3.1 + f.phase * 1.7);
    const r = 13 * s * f.size * pulse;

    const halo = ctx.createRadialGradient(fx, fy, 1 * s, fx, fy, r);
    halo.addColorStop(0, 'rgba(255, 234, 156, 0.52)');
    halo.addColorStop(0.5, 'rgba(244, 210, 120, 0.16)');
    halo.addColorStop(1, 'rgba(244, 210, 120, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(fx, fy, r, 0, Math.PI * 2);
    ctx.fill();

    // Cute tiny winged firefly matching the storybook reference illustration
    const wingBeat = Math.sin(nowSeconds * 16 + f.phase * 2) * 0.25;
    const fs = s * f.size;

    ctx.save();
    ctx.translate(fx, fy);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(0.95, 1.15 * fs);

    // Left & right delicate fluttering wings
    ctx.fillStyle = 'rgba(218, 224, 214, 0.72)';
    ctx.save();
    ctx.rotate(-0.55 + wingBeat);
    ctx.beginPath();
    ctx.ellipse(-2.8 * fs, -2.5 * fs, 3.0 * fs, 1.55 * fs, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(0.55 - wingBeat);
    ctx.beginPath();
    ctx.ellipse(2.8 * fs, -2.5 * fs, 3.0 * fs, 1.55 * fs, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Glowing firefly abdomen
    ctx.fillStyle = '#FCE69B';
    ctx.beginPath();
    ctx.ellipse(0, 1.1 * fs, 2.5 * fs, 3.1 * fs, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
