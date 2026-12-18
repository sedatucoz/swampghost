/**
 * Level 1–10 Background Scenery Renderer (STRICTLY BEHIND the existing swamp layer).
 *
 * Recreates the peaceful twilight/night atmosphere from the supplied reference image:
 *  - Calm warm dark twilight sky gradient
 *  - Soft pale-cream crescent moon in the upper-left sky
 *  - Subtle, scattered small stars
 *  - Two layered distant dark hill silhouettes
 *  - Natural earthy shoreline bank behind the swamp edge
 *  - Faceted shoreline stones, hand-drawn sage-green grass tufts, two cattails,
 *    and a tilted weathered wooden sign on the right shore
 *
 * IMPORTANT:
 *  - Drawn strictly BEFORE `drawLivingSwampBasin` so the existing swamp water,
 *    deformation, ripples, waves, ghosts, and HUD remain 100% untouched.
 *  - Uses proportional scaling (`propScale`) so artwork never stretches on mobile or desktop.
 */

export interface SceneryStar {
  nx: number;
  ny: number;
  radius: number;
  alpha: number;
  phase: number;
}

export interface LevelSceneryLayout {
  propScale: number;
  moonX: number;
  moonY: number;
  moonRadius: number;
  shoreBaseY: number;
  signX: number;
  signBaseY: number;
  cattailX: number;
  cattailBaseY: number;
}

const SCENERY_STARS: readonly SceneryStar[] = [
  { nx: 0.105, ny: 0.19, radius: 1.45, alpha: 0.62, phase: 0.4 },
  { nx: 0.065, ny: 0.41, radius: 2.05, alpha: 0.86, phase: 1.2 },
  { nx: 0.175, ny: 0.62, radius: 1.5, alpha: 0.68, phase: 2.1 },
  { nx: 0.24, ny: 0.48, radius: 1.2, alpha: 0.48, phase: 0.9 },
  { nx: 0.365, ny: 0.68, radius: 1.35, alpha: 0.56, phase: 3.0 },
  { nx: 0.41, ny: 0.49, radius: 1.7, alpha: 0.72, phase: 1.7 },
  { nx: 0.445, ny: 0.63, radius: 1.25, alpha: 0.46, phase: 4.1 },
  { nx: 0.515, ny: 0.46, radius: 1.3, alpha: 0.52, phase: 2.6 },
  { nx: 0.59, ny: 0.44, radius: 1.35, alpha: 0.55, phase: 0.2 },
  { nx: 0.64, ny: 0.21, radius: 1.65, alpha: 0.78, phase: 3.6 },
  { nx: 0.742, ny: 0.43, radius: 2.1, alpha: 0.88, phase: 1.5 },
  { nx: 0.79, ny: 0.27, radius: 1.25, alpha: 0.52, phase: 5.0 },
  { nx: 0.875, ny: 0.51, radius: 1.45, alpha: 0.64, phase: 2.3 },
  { nx: 0.92, ny: 0.31, radius: 1.55, alpha: 0.7, phase: 4.5 },
  { nx: 0.31, ny: 0.29, radius: 1.15, alpha: 0.42, phase: 3.3 },
  { nx: 0.535, ny: 0.25, radius: 1.2, alpha: 0.46, phase: 5.4 },
];

const INK = '#262B35';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Evaluates the shoreline bank ridge Y coordinate for any horizontal x across the viewport.
 * Sits naturally behind the existing swamp horizon line (slightly rising toward the right shore
 * under the wooden sign, matching the supplied reference image).
 */
export function sampleShoreRidgeY(x: number, width: number, horizonY: number, propScale: number): number {
  const t = clamp(x / Math.max(1, width), 0, 1);
  // Gentle natural bank slope: modest left mound, soft center dip, rising softly on right under sign
  const baseHeight = 20 * propScale;
  const leftSlope = Math.exp(-Math.pow((t - 0.14) / 0.22, 2)) * 9 * propScale;
  const rightRise = Math.pow(Math.max(0, (t - 0.48) / 0.52), 1.35) * 28 * propScale;
  const subtleWave = Math.sin(t * Math.PI * 2.2) * 2.5 * propScale;
  return horizonY - baseHeight - leftSlope - rightRise + subtleWave;
}

/**
 * Computes deterministic, proportionally scaled positions for the key Level 1–10 background landmarks.
 * Keeps the moon safely below the top HUD and anchors shore elements naturally behind the swamp.
 */
export function getLevel1To10SceneryLayout(
  width: number,
  height: number,
  horizonY: number
): LevelSceneryLayout {
  const safeW = Math.max(320, width);
  const safeH = Math.max(300, height);
  const skyH = Math.max(120, horizonY);
  const isPortrait = safeH > safeW * 1.05;

  // Proportional scaling: preserves exact hand-drawn aspect ratio across mobile & desktop
  const propScale = clamp(Math.min(safeW / 440, skyH / 410), 0.72, 1.16);

  // Moon positioned in upper-left sky, guaranteed clear of top-left HUD bar
  const moonRadius = Math.round(23 * propScale);
  const moonX = clamp(safeW * (isPortrait ? 0.265 : 0.24), 96, safeW * 0.34);
  const minSafeMoonY = isPortrait ? 132 : 112;
  const maxSafeMoonY = Math.max(minSafeMoonY, skyH * 0.44);
  const moonY = clamp(skyH * 0.34, minSafeMoonY, maxSafeMoonY);

  const cattailX = safeW * (isPortrait ? 0.585 : 0.575);
  const cattailBaseY = sampleShoreRidgeY(cattailX, safeW, horizonY, propScale) + 10 * propScale;

  const signX = safeW * (isPortrait ? 0.835 : 0.82);
  const signBaseY = sampleShoreRidgeY(signX, safeW, horizonY, propScale) + 22 * propScale;

  return {
    propScale,
    moonX,
    moonY,
    moonRadius,
    shoreBaseY: horizonY,
    signX,
    signBaseY,
    cattailX,
    cattailBaseY,
  };
}

/**
 * Draws the complete Level 1–10 twilight swamp scenery strictly behind the existing swamp layer.
 */
export function drawLevel1To10TwilightScenery(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  horizonY: number,
  nowSeconds: number
): void {
  const layout = getLevel1To10SceneryLayout(width, height, horizonY);
  const s = layout.propScale;

  ctx.save();

  // 1. Calm warm dark twilight night sky gradient (extends past horizonY so swamp dips never show seams)
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 48);
  skyGrad.addColorStop(0, '#504749');
  skyGrad.addColorStop(0.48, '#5C5151');
  skyGrad.addColorStop(0.84, '#665957');
  skyGrad.addColorStop(1, '#685B58');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-16, -16, width + 32, horizonY + 80);

  // 2. Subtle scattered stars across upper/mid sky (safely above distant hills & clear of moon)
  drawSkyStars(ctx, width, horizonY, nowSeconds, layout);

  // 3. Soft pale-cream crescent moon (upper-left sky)
  drawCrescentMoon(ctx, layout.moonX, layout.moonY, layout.moonRadius);

  // 4. Distant dark rolling hills & landscape silhouettes (2 soft layers)
  drawDistantHills(ctx, width, horizonY, s);

  // 5. Natural earthy shoreline bank tucked cleanly behind the existing swamp edge
  drawShorelineBank(ctx, width, horizonY, s);

  // 6. Shoreline rocks, grass tufts, cattails, and simple wooden sign (anchored ON the shore)
  drawShorelineDetails(ctx, width, horizonY, layout);

  ctx.restore();
}

function drawSkyStars(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  nowSeconds: number,
  layout: LevelSceneryLayout
): void {
  const s = layout.propScale;
  const starBandTop = Math.max(68, horizonY * 0.14);
  const starBandBottom = horizonY * 0.68;
  const spanY = Math.max(40, starBandBottom - starBandTop);
  const moonClearSq = Math.pow(layout.moonRadius * 2.6, 2);

  ctx.save();
  ctx.fillStyle = '#E6DCB3';
  for (let i = 0; i < SCENERY_STARS.length; i++) {
    const star = SCENERY_STARS[i];
    const sx = star.nx * width;
    const sy = starBandTop + star.ny * spanY;
    const dx = sx - layout.moonX;
    const dy = sy - layout.moonY;
    if (dx * dx + dy * dy < moonClearSq) continue;
    const twinkle = 0.84 + 0.16 * Math.sin(nowSeconds * 0.85 + star.phase);
    ctx.globalAlpha = clamp(star.alpha * twinkle, 0.25, 0.92);
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(0.95, star.radius * (0.78 + 0.22 * s)), 0, Math.PI * 2);
    ctx.fill();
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

  // Subtle calm moonlight glow (very soft, matching the peaceful matte cartoon look)
  const halo = ctx.createRadialGradient(-r * 0.15, r * 0.1, r * 0.25, 0, 0, r * 2.3);
  halo.addColorStop(0, 'rgba(224, 214, 166, 0.11)');
  halo.addColorStop(0.65, 'rgba(224, 214, 166, 0.03)');
  halo.addColorStop(1, 'rgba(224, 214, 166, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2.3, 0, Math.PI * 2);
  ctx.fill();

  // Sleek slender crescent moon matching the reference image (open toward upper-right, graceful tips)
  ctx.rotate(-0.46);
  const startA = 0.44;
  const endA = Math.PI * 2 - 0.44;
  const tipX = Math.cos(startA) * r;
  const tipY = Math.sin(startA) * r;

  ctx.fillStyle = '#E2D8A8';
  ctx.beginPath();
  // Outer lunar limb
  ctx.arc(0, 0, r, startA, endA, false);
  // Deep smooth inner concave curve forming a delicate thin crescent
  ctx.bezierCurveTo(
    -r * 0.22,
    -r * 0.48,
    -r * 0.22,
    r * 0.48,
    tipX,
    tipY
  );
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawDistantHills(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  s: number
): void {
  const skyH = Math.max(140, horizonY);
  const farHillH = clamp(skyH * 0.3, 64 * s, 148 * s);
  const nearHillH = clamp(skyH * 0.21, 44 * s, 108 * s);

  // Layer 1: Far soft dark hills silhouette
  ctx.save();
  ctx.fillStyle = '#4A4549';
  ctx.beginPath();
  ctx.moveTo(-16, horizonY + 40);
  ctx.lineTo(-16, horizonY - farHillH * 0.88);
  ctx.bezierCurveTo(
    width * 0.14,
    horizonY - farHillH * 1.12,
    width * 0.33,
    horizonY - farHillH * 0.56,
    width * 0.48,
    horizonY - farHillH * 0.5
  );
  ctx.bezierCurveTo(
    width * 0.66,
    horizonY - farHillH * 0.44,
    width * 0.82,
    horizonY - farHillH * 1.02,
    width + 16,
    horizonY - farHillH * 0.94
  );
  ctx.lineTo(width + 16, horizonY + 40);
  ctx.closePath();
  ctx.fill();

  // Layer 2: Closer dark rolling hills silhouette
  ctx.fillStyle = '#403C42';
  ctx.beginPath();
  ctx.moveTo(-16, horizonY + 40);
  ctx.lineTo(-16, horizonY - nearHillH * 0.84);
  ctx.bezierCurveTo(
    width * 0.2,
    horizonY - nearHillH * 1.02,
    width * 0.4,
    horizonY - nearHillH * 0.42,
    width * 0.56,
    horizonY - nearHillH * 0.44
  );
  ctx.bezierCurveTo(
    width * 0.74,
    horizonY - nearHillH * 0.46,
    width * 0.88,
    horizonY - nearHillH * 0.92,
    width + 16,
    horizonY - nearHillH * 0.86
  );
  ctx.lineTo(width + 16, horizonY + 40);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawShorelineBank(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  s: number
): void {
  const steps = 28;
  ctx.save();

  // Earthy shoreline body extending well below horizonY so the untouched swamp sits cleanly on top
  const bankGrad = ctx.createLinearGradient(0, horizonY - 52 * s, 0, horizonY + 34);
  bankGrad.addColorStop(0, '#6A5A57');
  bankGrad.addColorStop(0.55, '#5E4F4E');
  bankGrad.addColorStop(1, '#554747');

  ctx.beginPath();
  ctx.moveTo(-16, horizonY + 64);
  for (let i = 0; i <= steps; i++) {
    const x = -16 + ((width + 32) * i) / steps;
    const y = sampleShoreRidgeY(x, width, horizonY, s);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(width + 16, horizonY + 64);
  ctx.closePath();
  ctx.fillStyle = bankGrad;
  ctx.fill();

  // Crisp hand-drawn cartoon outline along the top shoreline ridge (matches reference ink weight)
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const x = -16 + ((width + 32) * i) / steps;
    const y = sampleShoreRidgeY(x, width, horizonY, s);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = clamp(2.6 * s, 2.0, 3.2);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.restore();
}

function drawShorelineDetails(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  layout: LevelSceneryLayout
): void {
  const s = layout.propScale;
  const inkW = clamp(2.3 * s, 1.8, 2.9);

  // Left shore rock + grass tuft + small pebble
  const leftRockX = width * 0.085;
  const leftRockY = sampleShoreRidgeY(leftRockX, width, horizonY, s) + 2 * s;
  drawFacetedRock(ctx, leftRockX, leftRockY, 21 * s, 13 * s, inkW, -0.05);
  drawSmallPebble(ctx, width * 0.145, leftRockY + 6 * s, 5.5 * s, 3.4 * s, inkW * 0.85);
  drawGrassTuft(ctx, width * 0.048, leftRockY + 4 * s, 0.96 * s, inkW, 4);

  // Mid-left grass tuft & subtle stone on wide desktop screens
  const midLeftX = width * 0.395;
  const midLeftY = sampleShoreRidgeY(midLeftX, width, horizonY, s) + 2 * s;
  drawGrassTuft(ctx, midLeftX, midLeftY, 0.72 * s, inkW * 0.92, 3);
  if (width >= 760) {
    const extraLeftX = width * 0.255;
    const extraLeftY = sampleShoreRidgeY(extraLeftX, width, horizonY, s) + 3 * s;
    drawSmallPebble(ctx, extraLeftX, extraLeftY, 7.2 * s, 4.2 * s, inkW * 0.88);
  }

  // Center-right cattails + reed cluster (behind the shore edge)
  drawCattailCluster(ctx, layout.cattailX, layout.cattailBaseY, s, inkW);

  // Center-shore faceted rock + tiny pebbles (matching reference)
  const centerRockX = width * 0.505;
  const centerRockY = sampleShoreRidgeY(centerRockX, width, horizonY, s) + 12 * s;
  drawFacetedRock(ctx, centerRockX, centerRockY, 17 * s, 9.5 * s, inkW * 0.92, 0.04);
  drawSmallPebble(ctx, width * 0.565, centerRockY + 4 * s, 4.6 * s, 2.8 * s, inkW * 0.82);
  drawSmallPebble(ctx, width * 0.652, centerRockY + 10 * s, 4.4 * s, 2.6 * s, inkW * 0.82);

  // Small grass sprig between cattails and sign
  const midRightX = width * 0.755;
  const midRightY = sampleShoreRidgeY(midRightX, width, horizonY, s) + 12 * s;
  drawGrassTuft(ctx, midRightX, midRightY, 0.52 * s, inkW * 0.85, 3);

  // Charming tilted weathered wooden sign on the right shore + base grass + pebble
  drawWoodenSign(ctx, layout.signX, layout.signBaseY, s, inkW);
  drawGrassTuft(ctx, layout.signX - 1 * s, layout.signBaseY + 3 * s, 0.58 * s, inkW * 0.86, 4);

  // Far-right shoreline pebble & grass tuft
  const farRightX = width * 0.945;
  const farRightY = sampleShoreRidgeY(farRightX, width, horizonY, s) + 16 * s;
  drawSmallPebble(ctx, width * 0.898, farRightY + 5 * s, 10.5 * s, 5.4 * s, inkW * 0.88);
  drawGrassTuft(ctx, farRightX, farRightY + 1 * s, 0.84 * s, inkW * 0.94, 4);
}

function drawFacetedRock(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  rx: number,
  ry: number,
  inkW: number,
  tilt = 0
): void {
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.rotate(tilt);

  // Main polygonal stone silhouette
  ctx.beginPath();
  ctx.moveTo(-rx, 0);
  ctx.lineTo(-rx * 0.68, -ry * 0.82);
  ctx.lineTo(-rx * 0.08, -ry * 1.02);
  ctx.lineTo(rx * 0.64, -ry * 0.76);
  ctx.lineTo(rx, 0.5);
  ctx.lineTo(rx * 0.32, ry * 0.2);
  ctx.lineTo(-rx * 0.42, ry * 0.16);
  ctx.closePath();

  ctx.fillStyle = '#7E7676';
  ctx.fill();

  // Shaded lower-right facet for hand-drawn storybook depth
  ctx.beginPath();
  ctx.moveTo(-rx * 0.08, -ry * 1.02);
  ctx.lineTo(rx * 0.16, -ry * 0.18);
  ctx.lineTo(rx * 0.32, ry * 0.2);
  ctx.lineTo(rx, 0.5);
  ctx.lineTo(rx * 0.64, -ry * 0.76);
  ctx.closePath();
  ctx.fillStyle = '#605A5D';
  ctx.fill();

  // Outer cartoon ink outline
  ctx.beginPath();
  ctx.moveTo(-rx, 0);
  ctx.lineTo(-rx * 0.68, -ry * 0.82);
  ctx.lineTo(-rx * 0.08, -ry * 1.02);
  ctx.lineTo(rx * 0.64, -ry * 0.76);
  ctx.lineTo(rx, 0.5);
  ctx.lineTo(rx * 0.32, ry * 0.2);
  ctx.lineTo(-rx * 0.42, ry * 0.16);
  ctx.closePath();
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Subtle internal facet crease line
  ctx.beginPath();
  ctx.moveTo(-rx * 0.12, -ry * 0.72);
  ctx.lineTo(rx * 0.14, -ry * 0.14);
  ctx.lineTo(rx * 0.48, -ry * 0.2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW * 0.55;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.restore();
}

function drawSmallPebble(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  inkW: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(-rx, 0);
  ctx.lineTo(-rx * 0.52, -ry);
  ctx.lineTo(rx * 0.48, -ry * 0.82);
  ctx.lineTo(rx, 0.4);
  ctx.lineTo(rx * 0.24, ry * 0.35);
  ctx.lineTo(-rx * 0.58, ry * 0.28);
  ctx.closePath();
  ctx.fillStyle = '#797172';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawGrassTuft(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  scale: number,
  inkW: number,
  bladeCount: number
): void {
  ctx.save();
  ctx.translate(x, baseY);

  const specs =
    bladeCount === 3
      ? [
          { dx: -11, h: 17, lean: -11, w: 4.5, shade: '#5A6F55' },
          { dx: 0, h: 22, lean: -1, w: 5.2, shade: '#6A8163' },
          { dx: 10, h: 16, lean: 11, w: 4.5, shade: '#60765B' },
        ]
      : [
          { dx: -14, h: 16, lean: -15, w: 4.4, shade: '#596E54' },
          { dx: -5, h: 26, lean: -8, w: 5.4, shade: '#698063' },
          { dx: 4, h: 23, lean: 5, w: 5.0, shade: '#637A5E' },
          { dx: 13, h: 16, lean: 14, w: 4.4, shade: '#596E54' },
        ];

  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.5, inkW * 0.88);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  for (let i = 0; i < specs.length; i++) {
    const b = specs[i];
    const bx = b.dx * scale * 0.45;
    const tipX = (b.dx + b.lean) * scale;
    const tipY = -b.h * scale;
    const hw = b.w * scale * 0.55;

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

function drawCattailCluster(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  s: number,
  inkW: number
): void {
  ctx.save();
  ctx.translate(x, baseY);

  // Two signature cattail stems (left leaning softly left, right leaning slightly right)
  const stems = [
    { startX: -5 * s, ctrlX: -14 * s, topX: -23 * s, topY: -86 * s, tilt: -0.24 },
    { startX: 6 * s, ctrlX: 16 * s, topX: 29 * s, topY: -90 * s, tilt: 0.34 },
  ];

  // Draw slender stems + dark brown velvety cattail heads
  for (let i = 0; i < stems.length; i++) {
    const st = stems[i];
    ctx.beginPath();
    ctx.moveTo(st.startX, 2 * s);
    ctx.quadraticCurveTo(st.ctrlX, st.topY * 0.52, st.topX, st.topY);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(2.0, 2.8 * s);
    ctx.lineCap = 'round';
    ctx.stroke();

    // Inner stem green stroke
    ctx.strokeStyle = '#62785C';
    ctx.lineWidth = Math.max(1.0, 1.2 * s);
    ctx.stroke();

    // Velvety cattail seed head positioned near upper tip
    const headX = st.startX * 0.12 + st.ctrlX * 0.24 + st.topX * 0.64;
    const headY = st.topY * 0.8;
    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate(st.tilt);
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.4 * s, 13.5 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#5B4B47';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.7, inkW * 0.88);
    ctx.stroke();

    // Thin pointed cattail spire sticking slightly above the seed head
    ctx.beginPath();
    ctx.moveTo(0, -13.5 * s);
    ctx.lineTo(0, -21.5 * s);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.4, 1.8 * s);
    ctx.stroke();
    ctx.restore();
  }

  // Fan of tall slender sage-green reed blades emerging from the same shoreline base
  const blades = [
    { bx: -9, tipX: -27, tipY: -44, w: 4.0, color: '#586E53' },
    { bx: -5, tipX: -14, tipY: -54, w: 4.5, color: '#657C5F' },
    { bx: -1, tipX: -2, tipY: -60, w: 4.8, color: '#6B8265' },
    { bx: 3, tipX: 11, tipY: -52, w: 4.5, color: '#637A5D' },
    { bx: 7, tipX: 25, tipY: -42, w: 4.1, color: '#596F54' },
  ];

  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.6, inkW * 0.85);
  ctx.lineJoin = 'round';
  for (let i = 0; i < blades.length; i++) {
    const b = blades[i];
    ctx.beginPath();
    ctx.moveTo((b.bx - b.w * 0.5) * s, 3 * s);
    ctx.quadraticCurveTo((b.bx + b.tipX) * 0.45 * s, b.tipY * 0.55 * s, b.tipX * s, b.tipY * s);
    ctx.quadraticCurveTo((b.bx + b.tipX) * 0.52 * s, b.tipY * 0.52 * s, (b.bx + b.w * 0.5) * s, 3 * s);
    ctx.closePath();
    ctx.fillStyle = b.color;
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

export interface WoodenSignLogoRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

// Original SwampTitleEmblem tight artwork bounds inside its canonical 540x168 viewBox
const ORIGINAL_LOGO_CROP_X = 90;
const ORIGINAL_LOGO_CROP_Y = 0;
const ORIGINAL_LOGO_CROP_W = 360;
const ORIGINAL_LOGO_CROP_H = 162;
const ORIGINAL_LOGO_ASPECT = ORIGINAL_LOGO_CROP_W / ORIGINAL_LOGO_CROP_H;

/**
 * Computes centered, aspect-ratio-preserving bounds for placing the original
 * SWAMP GHOST emblem naturally inside the Level 1–10 wooden signboard.
 */
export function computeWoodenSignLogoRect(bw: number, bh: number): WoodenSignLogoRect {
  const maxW = bw * 1.78;
  const maxH = bh * 1.72;
  let width = maxW;
  let height = width / ORIGINAL_LOGO_ASPECT;
  if (height > maxH) {
    height = maxH;
    width = height * ORIGINAL_LOGO_ASPECT;
  }
  return {
    x: -width * 0.5,
    y: -height * 0.5,
    width,
    height,
  };
}

let cachedSignLogoCanvas: HTMLCanvasElement | null = null;
let cachedSignLogoFontReady = false;
let signLogoFontHooked = false;

/**
 * Draws the exact original `SwampTitleEmblem` (flourishes, Swamp Ghost crest,
 * glossy eyes, and stacked Fraunces serif "SWAMP" + "GHOST" lockup with original
 * palette colors) into a high-DPI offscreen canvas for crisp, zero-GC rendering
 * on the Level 1–10 wooden signs.
 */
function getOriginalSwampGhostLogoCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;

  if (!signLogoFontHooked && document.fonts?.ready) {
    signLogoFontHooked = true;
    void document.fonts.ready.then(() => {
      if (!cachedSignLogoFontReady) {
        cachedSignLogoFontReady = true;
        cachedSignLogoCanvas = null; // Re-rasterize once Fraunces font finishes loading
      }
    });
  }

  if (cachedSignLogoCanvas) return cachedSignLogoCanvas;

  const scale = 2.5;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(ORIGINAL_LOGO_CROP_W * scale);
  canvas.height = Math.round(ORIGINAL_LOGO_CROP_H * scale);
  const g = canvas.getContext('2d');
  if (!g) return null;

  const rootStyle =
    typeof window !== 'undefined' ? window.getComputedStyle(document.documentElement) : null;
  const readVar = (name: string, fallback: string): string =>
    rootStyle?.getPropertyValue(name).trim() || fallback;

  const cCream = readVar('--color-cream', '#F4DBC5');
  const cMuted = readVar('--color-muted', '#B2B5C4');
  const cGhostBody = readVar('--color-ghost-body', '#677F64');
  const cGhostEdge = readVar('--color-ghost-edge', '#31364C');
  const cDark = readVar('--color-dark', '#31364C');
  const cLight = readVar('--color-light', '#CED0DC');

  g.save();
  g.scale(scale, scale);
  g.translate(-ORIGINAL_LOGO_CROP_X, -ORIGINAL_LOGO_CROP_Y);

  // 1. Original flat matte swamp flourishes (exact coordinates from SwampTitleEmblem)
  g.strokeStyle = cCream;
  g.lineWidth = 2.4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(102, 36);
  g.quadraticCurveTo(180, 20, 240, 26);
  g.moveTo(438, 36);
  g.quadraticCurveTo(360, 20, 300, 26);
  g.stroke();

  g.strokeStyle = cMuted;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(142, 152);
  g.quadraticCurveTo(270, 162, 398, 152);
  g.stroke();

  // 2. Iconic flat-vector Swamp Ghost crest at (270, 26) (exact paths from SwampTitleEmblem)
  g.save();
  g.translate(270, 26);

  const ghostSilhouette = new Path2D(
    'M -11 -16 C -11 -27, 11 -27, 12 -14 C 14 -4, 19 4, 23 11 L 16 14 L 18 20 L 11 15 L 4 19 L 1 14 L -4 25 L -9 15 L -15 21 L -14 12 L -20 13 C -16 4, -12 -6, -11 -16 Z'
  );
  g.fillStyle = cGhostBody;
  g.fill(ghostSilhouette);
  g.strokeStyle = cGhostEdge;
  g.lineWidth = 2.8;
  g.lineJoin = 'round';
  g.stroke(ghostSilhouette);

  // Inner cloak shadow wedges
  g.fillStyle = cGhostEdge;
  g.fill(new Path2D('M -8 -2 L -14 12 L -9 13 Z'));
  g.fill(new Path2D('M 0 -1 L -1 14 L 5 14 Z'));
  g.fill(new Path2D('M 8 -4 L 14 13 L 20 11 Z'));

  // Glossy oval eyes (cream rim + dark iris + light catchlight)
  const drawCrestEye = (
    cx: number,
    cy: number,
    rotDeg: number,
    rxOuter: number,
    ryOuter: number,
    rxInner: number,
    ryInner: number,
    dotX: number,
    dotY: number
  ) => {
    const rad = (rotDeg * Math.PI) / 180;
    g.save();
    g.translate(cx, cy);
    g.rotate(rad);
    g.beginPath();
    g.ellipse(0, 0, rxOuter, ryOuter, 0, 0, Math.PI * 2);
    g.fillStyle = cCream;
    g.fill();
    g.beginPath();
    g.ellipse(0, 0, rxInner, ryInner, 0, 0, Math.PI * 2);
    g.fillStyle = cGhostEdge;
    g.fill();
    g.restore();

    g.beginPath();
    g.arc(dotX, dotY, 1.1, 0, Math.PI * 2);
    g.fillStyle = cLight;
    g.fill();
  };

  drawCrestEye(-4.2, -11, 10, 3.1, 4.5, 2.4, 3.7, -5.0, -12.2);
  drawCrestEye(4.0, -10.8, -9, 3.2, 4.6, 2.5, 3.8, 3.2, -12.0);
  g.restore();

  // 3. Original stacked editorial lockup ("SWAMP" + "GHOST") with exact Fraunces typography & dark offset
  const drawSpacedText = (
    text: string,
    centerX: number,
    baselineY: number,
    letterSpacing: number,
    fillColor: string,
    strokeColor: string,
    strokeWidth: number
  ) => {
    const chars = Array.from(text);
    const widths = chars.map((ch) => g.measureText(ch).width);
    const totalW =
      widths.reduce((acc, w) => acc + w, 0) + Math.max(0, chars.length - 1) * letterSpacing;
    let cursorX = centerX - totalW * 0.5;

    g.lineJoin = 'round';
    g.miterLimit = 2;
    g.lineWidth = strokeWidth;
    g.strokeStyle = strokeColor;
    g.fillStyle = fillColor;
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';

    for (let i = 0; i < chars.length; i++) {
      g.strokeText(chars[i], cursorX, baselineY);
      g.fillText(chars[i], cursorX, baselineY);
      cursorX += widths[i] + letterSpacing;
    }
  };

  g.font = '700 60px Fraunces, Georgia, serif';
  drawSpacedText('SWAMP', 270, 102, 3, cDark, cDark, 9);
  drawSpacedText('SWAMP', 270, 97, 3, cLight, cDark, 9);

  g.font = '700 44px Fraunces, Georgia, serif';
  drawSpacedText('GHOST', 270, 144, 9, cDark, cDark, 8);
  drawSpacedText('GHOST', 270, 139, 9, cCream, cDark, 8);

  g.restore();

  cachedSignLogoCanvas = canvas;
  return cachedSignLogoCanvas;
}

function traceWoodenPlankPath(ctx: CanvasRenderingContext2D, bw: number, bh: number): void {
  ctx.beginPath();
  ctx.moveTo(-bw, -bh);
  ctx.lineTo(bw * 0.92, -bh * 0.96);
  ctx.lineTo(bw, -bh * 0.35);
  ctx.lineTo(bw * 0.92, -bh * 0.1);
  ctx.lineTo(bw * 1.02, bh * 0.25);
  ctx.lineTo(bw * 0.94, bh);
  ctx.lineTo(-bw * 0.95, bh * 0.96);
  ctx.lineTo(-bw * 0.9, bh * 0.28);
  ctx.lineTo(-bw * 1.02, -bh * 0.02);
  ctx.lineTo(-bw * 0.94, -bh * 0.58);
  ctx.closePath();
}

export const SWAMP_GHOST_SIGN_TEXT = 'SWAMP GHOST' as const;

export function drawSwampGhostWoodenSign(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  s: number,
  inkW: number
): void {
  drawWoodenSign(ctx, x, baseY, s, inkW);
}

function drawWoodenSign(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  s: number,
  inkW: number
): void {
  ctx.save();
  ctx.translate(x, baseY);

  // 1. Gently curved wooden post extending upward from the shoreline soil
  ctx.beginPath();
  ctx.moveTo(-6.5 * s, 3 * s);
  ctx.quadraticCurveTo(-8.5 * s, -44 * s, -2.5 * s, -94 * s);
  ctx.lineTo(6.5 * s, -93 * s);
  ctx.lineTo(9.5 * s, -110 * s);
  ctx.lineTo(18.5 * s, -108 * s);
  ctx.lineTo(15.5 * s, -91 * s);
  ctx.quadraticCurveTo(4.5 * s, -44 * s, 7.5 * s, 3 * s);
  ctx.closePath();
  ctx.fillStyle = '#7E6E61';
  ctx.fill();

  // Right-side wood post shading
  ctx.beginPath();
  ctx.moveTo(0.5 * s, 3 * s);
  ctx.quadraticCurveTo(-1 * s, -44 * s, 4.5 * s, -93 * s);
  ctx.lineTo(12 * s, -92 * s);
  ctx.quadraticCurveTo(4.5 * s, -44 * s, 7.5 * s, 3 * s);
  ctx.closePath();
  ctx.fillStyle = '#65574D';
  ctx.fill();

  // Post outline
  ctx.beginPath();
  ctx.moveTo(-6.5 * s, 3 * s);
  ctx.quadraticCurveTo(-8.5 * s, -44 * s, -2.5 * s, -94 * s);
  ctx.lineTo(6.5 * s, -93 * s);
  ctx.lineTo(9.5 * s, -110 * s);
  ctx.lineTo(18.5 * s, -108 * s);
  ctx.lineTo(15.5 * s, -91 * s);
  ctx.quadraticCurveTo(4.5 * s, -44 * s, 7.5 * s, 3 * s);
  ctx.closePath();
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Subtle wood grain line on post
  ctx.beginPath();
  ctx.moveTo(-1.5 * s, -8 * s);
  ctx.quadraticCurveTo(-2.5 * s, -34 * s, 1 * s, -62 * s);
  ctx.strokeStyle = 'rgba(38, 43, 53, 0.45)';
  ctx.lineWidth = Math.max(1.0, 1.3 * s);
  ctx.lineCap = 'round';
  ctx.stroke();

  // 2. Slightly tilted weathered wooden signboard with original SWAMP GHOST logo painted onto wood
  ctx.save();
  ctx.translate(6 * s, -77 * s);
  ctx.rotate(0.085);

  const bw = 46 * s;
  const bh = 21 * s;

  // Hand-drawn slightly notched rectangular plank silhouette (exact original shape & size)
  traceWoodenPlankPath(ctx, bw, bh);

  // Warm weathered wood fill with subtle lower plank shading
  const plankGrad = ctx.createLinearGradient(0, -bh, 0, bh);
  plankGrad.addColorStop(0, '#8C7A69');
  plankGrad.addColorStop(0.58, '#817060');
  plankGrad.addColorStop(1, '#716154');
  ctx.fillStyle = plankGrad;
  ctx.fill();

  // Subtle weathered plank grain & horizontal seam accents behind painted logo
  ctx.strokeStyle = 'rgba(38, 43, 53, 0.34)';
  ctx.lineWidth = Math.max(1.0, 1.3 * s);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-bw * 0.86, bh * 0.14);
  ctx.lineTo(bw * 0.14, bh * 0.18);
  ctx.moveTo(bw * 0.38, bh * 0.2);
  ctx.lineTo(bw * 0.84, bh * 0.16);
  ctx.moveTo(-bw * 0.72, -bh * 0.44);
  ctx.lineTo(-bw * 0.22, -bh * 0.42);
  ctx.moveTo(bw * 0.28, -bh * 0.46);
  ctx.lineTo(bw * 0.78, -bh * 0.42);
  ctx.stroke();

  // Original SWAMP GHOST emblem centered & subtly perspective-matched on the plank surface
  const logoCanvas = getOriginalSwampGhostLogoCanvas();
  if (logoCanvas) {
    const rect = computeWoodenSignLogoRect(bw, bh);
    ctx.save();
    traceWoodenPlankPath(ctx, bw * 0.96, bh * 0.94);
    ctx.clip();
    // Subtle perspective shear matching the angled rustic plank
    ctx.transform(1, 0, -0.035, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Subtle carved/recessed shadow on wood surface
    ctx.globalAlpha = 0.28;
    ctx.drawImage(
      logoCanvas,
      rect.x + 0.6 * s,
      rect.y + 0.9 * s,
      rect.width,
      rect.height
    );

    // Primary painted original SWAMP GHOST logo preserving exact colors, shapes & typography
    ctx.globalAlpha = 0.94;
    ctx.drawImage(logoCanvas, rect.x, rect.y, rect.width, rect.height);

    // Faint weathered wood-grain pass over the paint so it blends organically into the wood
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(54, 43, 35, 0.18)';
    ctx.lineWidth = Math.max(0.75, 0.95 * s);
    ctx.beginPath();
    ctx.moveTo(-bw * 0.82, -bh * 0.18);
    ctx.lineTo(bw * 0.76, -bh * 0.14);
    ctx.moveTo(-bw * 0.74, bh * 0.34);
    ctx.lineTo(bw * 0.68, bh * 0.38);
    ctx.stroke();

    ctx.restore();
  }

  // Dark cartoon outer outline of the wooden plank (kept crisp over edges)
  traceWoodenPlankPath(ctx, bw, bh);
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Small nail dot subtly anchored near top-center plank rim (clear of logo crest)
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(3 * s, -bh * 0.84, Math.max(1.3, 1.7 * s), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

