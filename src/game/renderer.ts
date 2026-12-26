import { getCharacterDefinition } from './characters';
import { renderCosmeticEffects } from './cosmeticEffects';
import { HELPER_VISUAL_THEMES, PHOENIX_HELPER_ID } from './helperCompanion';
import {
  PERFORMANCE_PROFILES,
  type PerformanceProfileSpec,
} from './performanceProfile';
import {
  drawSharedLevelBackgroundScenery,
  resolveSharedLevelScenery,
} from './sharedLevelScenery';
import { readCssPalette, type PaletteColors } from './palette';
import {
  sampleSwampMesh,
  sampleSwampMeshHorizonY,
  type SwampDeformationMesh,
} from './swampDeformationMesh';
import { resolveLiveGhostBaseY } from './swampFlow';
import { drawMorphingSwampGhost, evaluateMorphContour } from './swampMorph';
import {
  evaluateFleckPose2D,
  evaluateInteriorWaveRibbon,
  SWAMP_INTERIOR_WAVES,
  SWAMP_WAVE_SEGMENTS,
  type SwampWaveSpec,
} from './swampWaves';
import type {
  GameState,
  GhostEntity,
  PoolSurfaceState,
  SpawnPoint,
  SwampBubble,
  SwampSurfaceFleck,
} from './types';

/**
 * Flat-vector, matte, minimalist Canvas2D swamp renderer strictly constrained to the
 * 5 core art-direction colors:
 *   #5A4E4E (background), #768872 (swamp & ghost body), #31364C (balanced ink contour),
 *   #CED0DC (eye core & light), #F4DBC5 (eye rim & cream).
 *
 * ZERO background clutter (no moon, stars, trees, hills, or reeds), ZERO gradients,
 * ZERO blurs, ZERO neon glows, and ZERO fixed spawn holes or oval platforms.
 */
export class SwampSceneRenderer {
  private lastWidth = 0;
  private lastHeight = 0;
  private colors: PaletteColors;
  private readonly spawnById = new Map<number, SpawnPoint>();
  private readonly surfaceById = new Map<number, PoolSurfaceState>();
  private sceneryCacheCanvas: HTMLCanvasElement | null = null;
  private sceneryCacheCtx: CanvasRenderingContext2D | null = null;
  private sceneryCacheKey = '';

  constructor() {
    this.colors = readCssPalette();
  }

  public refreshPalette(): PaletteColors {
    this.colors = readCssPalette();
    return this.colors;
  }

  /**
   * Renders the clean flat-matte #5A4E4E background, unified #768872 living swamp mass
   * with its balanced #31364C flat-vector outer contour, organic tapered 2D interior liquid
   * waves, quiet bubbles, and depth-sorted morphing #768872 ghosts.
   */
  public renderBackground(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    nowSeconds: number,
    shakeX: number,
    shakeY: number,
    perfProfile: PerformanceProfileSpec = PERFORMANCE_PROFILES.high
  ): void {
    const { width, height, swampHorizonRatio } = state;
    // Refresh CSS variables only when canvas dimensions change (zero per-frame getComputedStyle thrashing)
    const c =
      this.lastWidth !== width || this.lastHeight !== height
        ? ((this.lastWidth = width), (this.lastHeight = height), this.refreshPalette())
        : this.colors;
    const horizonY = height * swampHorizonRatio;

    ctx.save();
    // 1. Original pure flat matte #5A4E4E background (zero sky clutter, zero moon/trees/mist/lantern)
    ctx.fillStyle = c.background;
    ctx.fillRect(0, 0, width, height);

    if (shakeX !== 0 || shakeY !== 0) {
      ctx.translate(shakeX, shakeY);
    }

    // Populate reusable zero-GC lookup maps once per frame
    const spawnById = this.spawnById;
    spawnById.clear();
    for (let i = 0; i < state.spawnPoints.length; i++) {
      spawnById.set(state.spawnPoints[i].id, state.spawnPoints[i]);
    }
    const surfaceById = this.surfaceById;
    surfaceById.clear();
    for (let i = 0; i < state.poolSurfaces.length; i++) {
      surfaceById.set(state.poolSurfaces[i].spawnId, state.poolSurfaces[i]);
    }
    const mesh = state.swampMesh;

    // Compute the C1-smooth dynamic top swamp edge ONCE per frame into reusable zero-GC buffers
    const topEdgeCount = computeDeformedSwampTopEdge(mesh, horizonY, width);

    // 1b. Centralized shared level scenery (Levels 1–10, 11–20, and Levels 21+) strictly BEHIND the living swamp.
    // On 'eco' / 'balanced' profiles, cache procedural scenery to an offscreen canvas and refresh at sceneryCacheFps
    // to eliminate heavy per-frame sky/forest/ruins Canvas2D redraw cost on older Android devices.
    this.drawLevelSceneryCached(ctx, state.level, width, height, horizonY, nowSeconds, perfProfile);

    // 2. Reference-matched green-grey (#677F64) living swamp basin with subtle depth shading & crisp #31364C top contour
    drawLivingSwampBasin(ctx, c, topEdgeCount, width, height, horizonY);

    // 3. Organic 2D interior water currents, subtle flecks, quiet ambient bubbles & depth-sorted ghosts
    drawDepthSortedSwampContents(
      ctx,
      state,
      horizonY,
      nowSeconds,
      c,
      spawnById,
      surfaceById,
      mesh,
      topEdgeCount,
      perfProfile
    );

    ctx.restore();
  }

  private drawLevelSceneryCached(
    ctx: CanvasRenderingContext2D,
    level: number,
    width: number,
    height: number,
    horizonY: number,
    nowSeconds: number,
    perfProfile: PerformanceProfileSpec
  ): void {
    const cacheFps = perfProfile.sceneryCacheFps;
    if (cacheFps <= 0 || typeof document === 'undefined' || width <= 0 || height <= 0) {
      drawSharedLevelBackgroundScenery(ctx, level, width, height, horizonY, nowSeconds);
      return;
    }

    const cacheW = Math.max(1, Math.round(width));
    const cacheH = Math.max(1, Math.round(height));
    if (!this.sceneryCacheCanvas) {
      this.sceneryCacheCanvas = document.createElement('canvas');
      this.sceneryCacheCtx = this.sceneryCacheCanvas.getContext('2d');
    }
    const cacheCanvas = this.sceneryCacheCanvas;
    const cacheCtx = this.sceneryCacheCtx;
    if (!cacheCanvas || !cacheCtx) {
      drawSharedLevelBackgroundScenery(ctx, level, width, height, horizonY, nowSeconds);
      return;
    }

    if (cacheCanvas.width !== cacheW || cacheCanvas.height !== cacheH) {
      cacheCanvas.width = cacheW;
      cacheCanvas.height = cacheH;
      this.sceneryCacheKey = '';
    }

    const resolvedTheme = resolveSharedLevelScenery(level).themeId;
    const bucket = Math.floor(nowSeconds * cacheFps);
    const nextKey = `${resolvedTheme}:${cacheW}x${cacheH}:${Math.round(horizonY)}:${bucket}`;
    if (this.sceneryCacheKey !== nextKey) {
      this.sceneryCacheKey = nextKey;
      cacheCtx.setTransform(1, 0, 0, 1, 0, 0);
      cacheCtx.clearRect(0, 0, cacheW, cacheH);
      drawSharedLevelBackgroundScenery(
        cacheCtx,
        level,
        cacheW,
        cacheH,
        horizonY,
        bucket / cacheFps
      );
    }

    ctx.drawImage(cacheCanvas, 0, 0, width, height);
  }

  /**
   * Renders the crisp flat-matte foreground layer ABOVE the SVG ghosts:
   * - Horizontal two-sided parting swamp wave crests & receding V-wakes
   * - Flat matte water splashes, burst particles, floating score popups, and dark-navy reeds.
   */
  public renderForegroundVfx(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    nowSeconds: number,
    shakeX: number,
    shakeY: number,
    effectIntensityAlpha = 1,
    perfProfile: PerformanceProfileSpec = PERFORMANCE_PROFILES.high
  ): void {
    const c = this.colors;
    const { width, height } = state;
    ctx.clearRect(0, 0, width, height);

    ctx.save();
    if (shakeX !== 0 || shakeY !== 0) {
      ctx.translate(shakeX, shakeY);
    }

    // 1. Seamless #31364C liquid splash plumes on catch/sink (zero hard waterline seam arcs)
    const spawnById = this.spawnById;
    const surfaceById = this.surfaceById;
    spawnById.clear();
    for (let i = 0; i < state.spawnPoints.length; i++) {
      spawnById.set(state.spawnPoints[i].id, state.spawnPoints[i]);
    }
    surfaceById.clear();
    for (let i = 0; i < state.poolSurfaces.length; i++) {
      surfaceById.set(state.poolSurfaces[i].spawnId, state.poolSurfaces[i]);
    }
    if (state.spawnPoints.length > 0 && state.poolSurfaces.length > 0) {
      orderedSpawnsScratch.length = 0;
      for (let i = 0; i < state.spawnPoints.length; i++) {
        const sp = state.spawnPoints[i];
        const surface = surfaceById.get(sp.id);
        if (surface && surface.splashImpulse > 0.02) {
          orderedSpawnsScratch.push(sp);
        }
      }
      if (orderedSpawnsScratch.length > 1) {
        orderedSpawnsScratch.sort(compareSpawnByY);
      }
      for (let i = 0; i < orderedSpawnsScratch.length; i++) {
        const spawn = orderedSpawnsScratch[i];
        const surface = surfaceById.get(spawn.id);
        if (surface) {
          drawSurfaceKillSplash(ctx, spawn, surface, c, state.swampMesh);
        }
      }
    }

    // 2. Crisp flat-matte particles (adaptive visual thinning only; never alters simulation)
    const particleStride =
      perfProfile.particleScale >= 0.9
        ? 1
        : perfProfile.particleScale >= 0.55
        ? 2
        : 3;
    ctx.save();
    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      if (!p.active) continue;
      if (particleStride > 1 && p.kind !== 'coin' && i % particleStride !== 0) {
        continue;
      }
      const t = p.life / p.maxLife;
      const remain = Math.max(0, 1 - t);
      if (remain <= 0.06) continue;

      if (p.kind === 'bubble') {
        const rad = Math.max(1.2, p.radius * (0.75 + Math.sin(t * Math.PI) * 0.45));
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.fillStyle = c.swampSurface;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.42;
        ctx.strokeStyle = c.ghostEdge;
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.restore();
      } else if (p.kind === 'page') {
        const w = Math.max(4, p.radius * 1.65 * Math.min(1, remain * 1.5));
        const h = w * 1.25;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation ?? 0);
        ctx.globalAlpha = Math.min(1, remain * 1.4);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = c.dark;
        ctx.lineWidth = 1.4;
        ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
        ctx.strokeRect(-w * 0.5, -h * 0.5, w, h);
        ctx.beginPath();
        ctx.moveTo(-w * 0.3, -h * 0.16);
        ctx.lineTo(w * 0.3, -h * 0.16);
        ctx.moveTo(-w * 0.3, h * 0.12);
        ctx.lineTo(w * 0.22, h * 0.12);
        ctx.stroke();
        ctx.restore();
      } else if (p.kind === 'flame') {
        const rad = Math.max(1.4, p.radius * remain);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -rad * 1.5);
        ctx.quadraticCurveTo(rad, 0, 0, rad * 0.9);
        ctx.quadraticCurveTo(-rad, 0, 0, -rad * 1.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'coin') {
        const rad = Math.max(3.2, p.radius * (0.65 + 0.35 * Math.min(1, remain * 2)));
        const spinW = Math.max(0.35, Math.abs(Math.cos(p.rotation ?? 0)));
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = '#FACC15';
        ctx.strokeStyle = c.dark;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, rad * spinW, rad, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (spinW > 0.45) {
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.ellipse(-rad * 0.18, -rad * 0.18, rad * 0.25, rad * 0.34, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (p.kind === 'burst' || p.kind === 'splash') {
        const radius = Math.max(1.0, p.radius * remain);
        ctx.fillStyle = p.color === c.cream || p.color === c.light || p.color === c.muted ? c.dark : p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const radius = Math.max(0.9, p.radius * remain);
        ctx.fillStyle = p.color === c.cream || p.color === c.light || p.color === c.muted ? c.dark : p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // 2b. Crisp flat-vector circular shockwave rings & Korkunç Hayalet claw-swipe slashes
    if (perfProfile.enableSecondaryRipples) {
      ctx.save();
      for (let i = 0; i < state.ripples.length; i++) {
        const r = state.ripples[i];
        if (!r.active || r.shape !== 'pop') continue;
        const t = r.life / Math.max(0.01, r.maxLife);
        const remain = Math.max(0, 1 - t);
        if (remain <= 0.05) continue;
        ctx.globalAlpha = remain * 0.9;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(1.8, 5.2 * remain);
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radiusX, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawScaryClawSwipeVfx(ctx, state, c);
    drawHelperAttackBeams(ctx, state);
    renderCosmeticEffects(
      ctx,
      state.cosmeticEffects,
      state.effectsEnabled && perfProfile.enableHeavyGlow,
      effectIntensityAlpha * perfProfile.particleScale
    );
    drawBossAttackTelegraphAndFlash(ctx, state, nowSeconds, c);
    drawActiveAbilityOverlayVfx(ctx, state, nowSeconds);

    // 3. In-world flat-matte Boss Health Bar, multi-hit pips & rare tap-to-collect Life/Gold drops
    drawInWorldBossHealthBar(ctx, state, nowSeconds, c, spawnById, surfaceById);
    drawMultiHitGhostPips(ctx, state, nowSeconds, c, spawnById, surfaceById);
    drawSwampDrops(ctx, state, nowSeconds, c);

    // 4. Crisp flat floating score popups in cream/lavender with bold dark-navy stroke (scale out cleanly)
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < state.floatingTexts.length; i++) {
      const ft = state.floatingTexts[i];
      if (!ft.active) continue;
      const t = ft.life / ft.maxLife;
      const popScale = t < 0.16 ? 0.72 + (t / 0.16) * 0.36 : t > 0.72 ? Math.max(0, 1 - (t - 0.72) / 0.28) : 1;
      if (popScale <= 0.08) continue;

      ctx.save();
      ctx.translate(ft.x, ft.y);
      ctx.scale(popScale, popScale);
      ctx.font = '700 23px "JetBrains Mono", ui-monospace, monospace';
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = c.dark;
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();

    ctx.restore();
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/**
 * Draws the in-world Boss Health Bar directly above the Swamp King Boss (clamped cleanly
 * below the top HUD and inside viewport bounds), strictly within the 5-color matte palette:
 *   #31364C frame, #5A4E4E track, #F4DBC5 fill (#CED0DC brief hit flash), #CED0DC crisp text.
 */
function drawInWorldBossHealthBar(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  nowSeconds: number,
  c: PaletteColors,
  spawnById: ReadonlyMap<number, SpawnPoint>,
  surfaceById: ReadonlyMap<number, PoolSurfaceState>
): void {
  let bossGhost: GhostEntity | undefined;
  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (g.isBoss && g.boss && g.lifecycle !== 'bubbling' && g.lifecycle !== 'dying') {
      bossGhost = g;
      break;
    }
  }
  if (!bossGhost || !bossGhost.boss) return;

  const spawn = spawnById.get(bossGhost.spawnId);
  if (!spawn) return;

  const surface = surfaceById.get(bossGhost.spawnId);
  const evalData = evaluateMorphContour(bossGhost, spawn, surface, nowSeconds, state.swampMesh);
  const boss = bossGhost.boss;
  const emergeFrac = Math.max(0, Math.min(1, bossGhost.emergeProgress));
  if (emergeFrac < 0.16) return;
  const barAlpha = Math.max(0, Math.min(1, (emergeFrac - 0.16) / 0.24));

  const isMobile = state.width < 560;
  const barW = Math.round(
    Math.min(state.width - 28, Math.max(isMobile ? 196 : 232, 206 + boss.depthProminence * 52))
  );
  const barH = isMobile ? 12 : 14;
  const padX = 10;
  const padY = 7;
  const panelW = barW + padX * 2;
  const headerH = isMobile ? 16 : 18;
  const panelH = padY + headerH + 4 + barH + padY;

  // Track live emerged head/crown apex cleanly so the health bar sits safely ABOVE the Boss's centered tap counter
  let contourMinY = evalData.baseY - evalData.fullH * Math.max(0.24, emergeFrac);
  let contourMinX = evalData.baseX - evalData.halfW;
  let contourMaxX = evalData.baseX + evalData.halfW;
  let contourMaxY = evalData.baseY;
  for (let k = 0; k < evalData.contour.length; k++) {
    const pt = evalData.contour[k];
    if (pt.x < contourMinX) contourMinX = pt.x;
    if (pt.x > contourMaxX) contourMaxX = pt.x;
    if (pt.y < contourMinY) contourMinY = pt.y;
    if (pt.y > contourMaxY) contourMaxY = pt.y;
  }

  const hitJoltX =
    boss.hitBarFlash > 0 ? Math.sin(boss.hitBarFlash * 72) * 3.5 * (boss.hitBarFlash / 0.22) : 0;
  const bossBadge = computeMultiHitBadgePlacement({
    minX: contourMinX,
    maxX: contourMaxX,
    minY: contourMinY,
    maxY: contourMaxY,
    hp: boss.hp,
    viewportWidth: state.width,
    viewportHeight: state.height,
    recoilJoltX: hitJoltX,
    isBoss: true,
  });
  const minTopY = isMobile ? 102 : 96;
  const maxTopY = Math.max(minTopY, state.height - panelH - 16);
  const desiredY = bossBadge.cy - bossBadge.radius - panelH - (isMobile ? 8 : 10);
  const panelY = Math.max(minTopY, Math.min(maxTopY, desiredY));
  const panelX = Math.max(
    12,
    Math.min(state.width - panelW - 12, (contourMinX + contourMaxX) * 0.5 - panelW * 0.5 + hitJoltX)
  );

  const hpRatio = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));
  const isFlashing = boss.hitBarFlash > 0.04;

  ctx.save();
  ctx.globalAlpha = barAlpha;

  // Solid matte offset shadow & #31364C panel backing
  drawRoundedRectPath(ctx, panelX, panelY + 3, panelW, panelH, 10);
  ctx.fillStyle = c.dark;
  ctx.fill();

  drawRoundedRectPath(ctx, panelX, panelY, panelW, panelH, 10);
  ctx.fillStyle = c.dark;
  ctx.fill();
  ctx.strokeStyle = isFlashing ? c.light : c.cream;
  ctx.lineWidth = isFlashing ? 2.6 : 2.0;
  ctx.stroke();

  // Header row: Boss Name (left) + Exact HP readout "10/10" (right)
  const textY = panelY + padY + headerH * 0.5;
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${isMobile ? 11 : 12}px "Space Grotesk", sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillStyle = c.cream;
  ctx.fillText(boss.name.toUpperCase(), panelX + padX, textY);

  ctx.font = `700 ${isMobile ? 11 : 12}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.textAlign = 'right';
  ctx.fillStyle = c.light;
  ctx.fillText(`${boss.hp}/${boss.maxHp}`, panelX + panelW - padX, textY);

  // Health bar track (#5A4E4E) & solid matte fill (#F4DBC5, flashing #CED0DC on hit)
  const trackX = panelX + padX;
  const trackY = panelY + padY + headerH + 4;
  drawRoundedRectPath(ctx, trackX, trackY, barW, barH, 6);
  ctx.fillStyle = c.background;
  ctx.fill();

  const fillW = Math.round(barW * hpRatio);
  if (fillW > 2) {
    drawRoundedRectPath(ctx, trackX, trackY, fillW, barH, 6);
    ctx.fillStyle = isFlashing ? c.light : c.cream;
    ctx.fill();
  }

  // Subtle segment ticks (every 1 HP if <= 25, every 5 HP for 50-HP Boss, 10 clean segments for 100+ HP Boss)
  const tickStep =
    boss.maxHp <= 25
      ? 1
      : boss.maxHp <= 60
      ? 5
      : boss.maxHp <= 100
      ? 10
      : Math.max(10, Math.round(boss.maxHp / 10));
  if (boss.maxHp > tickStep) {
    ctx.strokeStyle = c.dark;
    ctx.lineWidth = 1.4;
    for (let seg = tickStep; seg < boss.maxHp; seg += tickStep) {
      const sx = trackX + (barW * seg) / boss.maxHp;
      ctx.beginPath();
      ctx.moveTo(sx, trackY + 1);
      ctx.lineTo(sx, trackY + barH - 1);
      ctx.stroke();
    }
  }

  // Crisp track inner border
  drawRoundedRectPath(ctx, trackX, trackY, barW, barH, 6);
  ctx.strokeStyle = c.swampSurface;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.restore();
}

export interface MultiHitBadgePlacement {
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  readonly label: string;
  readonly side: 'top';
}

/**
 * Pure placement calculator for the compact gold-framed remaining-tap badge shared
 * across multi-hit regular ghosts AND Bosses.
 * ALWAYS centers horizontally on the entity's live bounding box (`(minX + maxX) / 2`)
 * and floats cleanly directly ABOVE `minY` so it moves synchronously with horizontal/vertical
 * motion, scaling, animations, and every screen resolution without covering the ghost or Boss.
 */
export function computeMultiHitBadgePlacement(params: {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly hp: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly recoilJoltX?: number;
  readonly isBoss?: boolean;
}): MultiHitBadgePlacement {
  const isMobile = params.viewportWidth < 560;
  const safeHp = Math.max(1, Math.floor(params.hp));
  const digits = String(safeHp).length;
  const baseRadius = isMobile ? 12.5 : 14;
  const radius =
    params.isBoss || digits >= 3
      ? baseRadius + (digits >= 3 ? 4 : 2.5)
      : digits >= 2
      ? baseRadius + 1.5
      : baseRadius;

  const marginX = 8;
  const minTopY = isMobile ? (params.isBoss ? 156 : 96) : params.isBoss ? 148 : 110;
  const maxBottomY = Math.max(minTopY + radius * 2, params.viewportHeight - 96);
  const verticalGap = params.isBoss ? (isMobile ? 10 : 12) : isMobile ? 7 : 9;
  const jolt = params.recoilJoltX ?? 0;

  const centerX = (params.minX + params.maxX) * 0.5 + jolt;
  const cx = Math.max(
    marginX + radius,
    Math.min(params.viewportWidth - marginX - radius, centerX)
  );

  const rawCy = params.minY - radius - verticalGap;
  const cy = Math.max(minTopY + radius, Math.min(maxBottomY - radius, rawCy));

  return {
    cx,
    cy,
    radius,
    label: String(safeHp),
    side: 'top',
  };
}

/**
 * Renders the compact gold-framed numeric remaining-tap medallion centered directly
 * ABOVE both multi-hit regular ghosts AND active Bosses (numeric count ONLY, zero extra words).
 * Disappears immediately when caught/defeated.
 */
function drawMultiHitGhostPips(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  nowSeconds: number,
  _c: PaletteColors,
  spawnById: ReadonlyMap<number, SpawnPoint>,
  surfaceById: ReadonlyMap<number, PoolSurfaceState>
): void {
  if (state.phase !== 'playing') return;

  for (let i = 0; i < state.ghosts.length; i++) {
    const ghost = state.ghosts[i];
    const isBossEntity = Boolean(ghost.isBoss && ghost.boss);
    const liveHp = isBossEntity && ghost.boss ? ghost.boss.hp : ghost.hp;
    const maxHp = isBossEntity && ghost.boss ? ghost.boss.maxHp : ghost.maxHp;
    const minEmerge = isBossEntity ? 0.16 : 0.28;

    if (
      ghost.ambient ||
      ghost.caught ||
      maxHp <= 1 ||
      liveHp <= 0 ||
      ghost.lifecycle === 'bubbling' ||
      ghost.lifecycle === 'dying' ||
      ghost.emergeProgress < minEmerge
    ) {
      continue;
    }

    const spawn = spawnById.get(ghost.spawnId);
    if (!spawn) continue;
    const surface = surfaceById.get(ghost.spawnId);
    const evalData = evaluateMorphContour(ghost, spawn, surface, nowSeconds, state.swampMesh);

    let minX = evalData.baseX - evalData.halfW;
    let maxX = evalData.baseX + evalData.halfW;
    let minY = evalData.baseY - evalData.fullH * Math.max(0.24, ghost.emergeProgress);
    let maxY = evalData.baseY;
    for (let k = 0; k < evalData.contour.length; k++) {
      const pt = evalData.contour[k];
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }

    const hitTimer = isBossEntity && ghost.boss ? ghost.boss.hitBarFlash : ghost.hitRecoilTimer;
    const recoilJoltX =
      hitTimer > 0
        ? Math.sin(hitTimer * 82) * 3.0 * (hitTimer / 0.22)
        : 0;

    const badge = computeMultiHitBadgePlacement({
      minX,
      maxX,
      minY,
      maxY,
      hp: liveHp,
      viewportWidth: state.width,
      viewportHeight: state.height,
      recoilJoltX,
      isBoss: isBossEntity,
    });

    const isFlashing = hitTimer > 0.04;
    const pulseScale = isFlashing ? 1.14 : 1.0;
    const fadeAlpha =
      ghost.lifecycle === 'sinking'
        ? clamp01(ghost.emergeProgress * 1.45)
        : clamp01((ghost.emergeProgress - minEmerge) / 0.28);

    ctx.save();
    ctx.globalAlpha = fadeAlpha;
    ctx.translate(badge.cx, badge.cy);
    ctx.scale(pulseScale, pulseScale);

    const r = badge.radius;

    // Soft grounding drop shadow
    ctx.beginPath();
    ctx.arc(0, 1.8, r + 1.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(12, 6, 24, 0.58)';
    ctx.fill();

    // Outer metallic gold ring
    const goldGrad = ctx.createLinearGradient(0, -r, 0, r);
    goldGrad.addColorStop(0, '#FFF6BE');
    goldGrad.addColorStop(0.45, '#F5B82E');
    goldGrad.addColorStop(1, '#9E5E0B');
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = goldGrad;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#2B1306';
    ctx.stroke();

    // Inner dark royal purple medallion (flashes warm gold-violet briefly on hit)
    const innerR = r - 2.6;
    const innerGrad = ctx.createRadialGradient(0, -innerR * 0.35, 1, 0, 0, innerR);
    if (isFlashing) {
      innerGrad.addColorStop(0, '#8B5CF6');
      innerGrad.addColorStop(1, '#3B1668');
    } else {
      innerGrad.addColorStop(0, '#442074');
      innerGrad.addColorStop(1, '#1B0D33');
    }
    ctx.beginPath();
    ctx.arc(0, 0, innerR, 0, Math.PI * 2);
    ctx.fillStyle = innerGrad;
    ctx.fill();
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = 'rgba(255, 242, 184, 0.52)';
    ctx.stroke();

    // Crisp centered remaining tap count ONLY (zero extra words)
    const digitScale = badge.label.length >= 3 ? 0.86 : badge.label.length === 2 ? 1.0 : 1.18;
    const fontSize = Math.round(r * digitScale);
    ctx.font = `900 ${fontSize}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#1E0A04';
    ctx.lineJoin = 'round';
    ctx.strokeText(badge.label, 0, 0.8);
    ctx.fillStyle = isFlashing ? '#FFFFFF' : '#FFF4C2';
    ctx.fillText(badge.label, 0, 0.8);

    ctx.restore();
  }
}

/**
 * Renders foreground Boss attack telegraph (pulsing ring around Boss during windup/strike)
 * and a crisp crimson edge impact flash when a Boss attack lands (never altering Boss sprite pixels).
 */
function drawBossAttackTelegraphAndFlash(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  nowSeconds: number,
  c: PaletteColors
): void {
  if (state.phase === 'playing') {
    for (let i = 0; i < state.ghosts.length; i++) {
      const g = state.ghosts[i];
      if (!g.isBoss || !g.boss || g.caught || g.lifecycle === 'dying') continue;
      const boss = g.boss;
      if (boss.attackWindup <= 0.02 && boss.attackLunge <= 0.02) continue;

      const cx = boss.screenX;
      const cy = boss.screenY - 56 * Math.max(0.75, boss.perspectiveScale * 0.72);
      const pulse = 0.5 + 0.5 * Math.sin(nowSeconds * 26);

      ctx.save();
      if (boss.attackWindup > 0.02) {
        const radius = (74 - boss.attackWindup * 22) * Math.max(0.8, boss.perspectiveScale * 0.78);
        ctx.globalAlpha = (0.28 + boss.attackWindup * 0.52) * (0.78 + pulse * 0.22);
        ctx.strokeStyle = '#FCA5A5';
        ctx.lineWidth = 3.2 + boss.attackWindup * 2.4;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(28, radius), 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (boss.attackLunge > 0.02) {
        const blastR = (54 + (1 - boss.attackLunge) * 68) * Math.max(0.85, boss.perspectiveScale * 0.8);
        ctx.globalAlpha = boss.attackLunge * 0.72;
        ctx.strokeStyle = c.cream;
        ctx.lineWidth = 4.6 * boss.attackLunge;
        ctx.beginPath();
        ctx.arc(cx, cy, blastR, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  const flash = state.bossAttackFlash ?? 0;
  if (flash > 0.01) {
    const t = clamp01(flash / 0.42);
    const { width, height } = state;
    const band = Math.max(14, Math.min(34, Math.min(width, height) * 0.042));
    ctx.save();
    ctx.globalAlpha = t * 0.42;
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = band * 2;
    ctx.strokeRect(0, 0, width, height);
    ctx.globalAlpha = t * 0.26;
    ctx.strokeStyle = '#FCA5A5';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, Math.max(0, width - 8), Math.max(0, height - 8));
    ctx.restore();
  }
}

function drawScaryClawSwipeVfx(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  c: PaletteColors
): void {
  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (g.kind !== 'scary' || !g.attackTimer || g.attackTimer <= 0.01) continue;
    const tx = g.attackTargetX ?? state.width * 0.5;
    const ty = g.attackTargetY ?? state.height * 0.5;
    const t = 1 - clamp01(g.attackTimer / 0.36); // 0 -> 1
    const alpha = Math.sin(clamp01(t) * Math.PI);
    const len = 46 + t * 28;

    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(-0.62);
    ctx.lineCap = 'round';
    ctx.globalAlpha = alpha * 0.95;

    for (let s = -1; s <= 1; s++) {
      const yOff = s * 13;
      const startX = -len * 0.55;
      const endX = -len * 0.55 + len * Math.min(1, t * 1.65);

      ctx.strokeStyle = c.dark;
      ctx.lineWidth = (s === 0 ? 7.5 : 5.5) * (1 - t * 0.35);
      ctx.beginPath();
      ctx.moveTo(startX, yOff);
      ctx.quadraticCurveTo(0, yOff - 9, endX, yOff + 4);
      ctx.stroke();

      ctx.strokeStyle = s === 0 ? c.cream : c.light;
      ctx.lineWidth = (s === 0 ? 3.5 : 2.4) * (1 - t * 0.35);
      ctx.beginPath();
      ctx.moveTo(startX + 4, yOff);
      ctx.quadraticCurveTo(0, yOff - 9, endX - 2, yOff + 4);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// Reusable zero-GC scratch buffers for the closed deformed swamp perimeter spline
let cachedPerimCap = 0;
let perimPtsX = new Float32Array(0);
let perimPtsY = new Float32Array(0);

function ensurePerimeterScratch(n: number): void {
  if (n <= cachedPerimCap) return;
  cachedPerimCap = n;
  perimPtsX = new Float32Array(n);
  perimPtsY = new Float32Array(n);
}

/**
 * Computes the dynamic top surface edge of the living swamp basin once per frame into zero-GC buffers:
 * - TOP EDGE (c = 0..cols-1): full dynamic wavy liquid curve stretching & dipping organically toward active ghosts,
 *   extending cleanly edge-to-edge across the viewport so ONLY the top surface carries a single unbroken contour line.
 * - LEFT, RIGHT & BOTTOM EDGES: flush to the viewport with ZERO visible contour lines and ZERO bottom frame.
 */
function computeDeformedSwampTopEdge(
  mesh: SwampDeformationMesh,
  horizonY: number,
  width: number
): number {
  const cols = mesh.cols;
  if (cols < 2) return 0;
  ensurePerimeterScratch(cols);

  const invColsM1 = 1 / (cols - 1);

  for (let c = 0; c < cols; c++) {
    if (c === 0) {
      perimPtsX[c] = 0;
      perimPtsY[c] = horizonY + mesh.dispY[0];
    } else if (c === cols - 1) {
      perimPtsX[c] = width;
      perimPtsY[c] = horizonY + mesh.dispY[cols - 1];
    } else {
      perimPtsX[c] = c * invColsM1 * width + mesh.dispX[c];
      perimPtsY[c] = horizonY + mesh.dispY[c];
    }
  }

  return cols;
}

/**
 * Traces ONLY the single continuous C1-smooth top surface curve of the swamp (open path from left edge to right edge).
 * Matches sampleSwampMeshHorizonY pixel-for-pixel across [0..width], with horizontal bleed strictly outside viewport.
 */
function traceCachedSwampTopLine(ctx: CanvasRenderingContext2D, topCount: number): void {
  if (topCount < 2) return;
  const bleed = 4;
  ctx.beginPath();
  ctx.moveTo(perimPtsX[0] - bleed, perimPtsY[0]);
  ctx.lineTo(perimPtsX[0], perimPtsY[0]);
  if (topCount === 2) {
    ctx.lineTo(perimPtsX[1], perimPtsY[1]);
    ctx.lineTo(perimPtsX[1] + bleed, perimPtsY[1]);
    return;
  }
  const firstMx = (perimPtsX[0] + perimPtsX[1]) * 0.5;
  const firstMy = (perimPtsY[0] + perimPtsY[1]) * 0.5;
  ctx.lineTo(firstMx, firstMy);
  for (let i = 1; i < topCount - 1; i++) {
    const mx = (perimPtsX[i] + perimPtsX[i + 1]) * 0.5;
    const my = (perimPtsY[i] + perimPtsY[i + 1]) * 0.5;
    ctx.quadraticCurveTo(perimPtsX[i], perimPtsY[i], mx, my);
  }
  ctx.lineTo(perimPtsX[topCount - 1], perimPtsY[topCount - 1]);
  ctx.lineTo(perimPtsX[topCount - 1] + bleed, perimPtsY[topCount - 1]);
}

/**
 * Traces the flush edge-to-edge closed swamp fill & clip region:
 * exact same top surface curve dropping cleanly past the right, bottom, and left viewport edges.
 */
function traceCachedSwampFillPerimeter(
  ctx: CanvasRenderingContext2D,
  topCount: number,
  width: number,
  height: number
): void {
  if (topCount < 2) return;
  const bleed = 4;
  traceCachedSwampTopLine(ctx, topCount);
  ctx.lineTo(width + bleed, height + bleed);
  ctx.lineTo(-bleed, height + bleed);
  ctx.closePath();
}

/**
 * Draws the continuous living swamp basin matched directly to the green-grey body color (#677F64)
 * sampled from the user's reference ghosts, with subtle depth shading in the same color family
 * (#6E866B near horizon -> #677F64 main surface -> #556A53 deeper foreground) and a crisp
 * unbroken #31364C top surface contour line.
 */
// Reusable zero-GC caches for swamp basin gradient & depth-sorting buffers
let cachedSwampGradCtx: CanvasRenderingContext2D | null = null;
let cachedSwampGradKey = '';
let cachedSwampGrad: CanvasGradient | null = null;

interface DepthSortedGhostItem {
  sortY: number;
  ghost: GhostEntity;
  spawn: SpawnPoint;
  surface?: PoolSurfaceState;
}
const orderedSpawnsScratch: SpawnPoint[] = [];
const ghostItemsPool: DepthSortedGhostItem[] = [];
const ghostItemsActive: DepthSortedGhostItem[] = [];

function compareSpawnByY(a: SpawnPoint, b: SpawnPoint): number {
  return a.y - b.y;
}

function compareGhostItemBySortY(a: DepthSortedGhostItem, b: DepthSortedGhostItem): number {
  return a.sortY - b.sortY;
}

function drawLivingSwampBasin(
  ctx: CanvasRenderingContext2D,
  c: PaletteColors,
  topEdgeCount: number,
  width: number,
  height: number,
  horizonY: number
): void {
  ctx.save();
  ctx.globalAlpha = 1;

  // Pass 1: Reference-matched green-grey (#677F64) living swamp mass with subtle natural depth shading
  traceCachedSwampFillPerimeter(ctx, topEdgeCount, width, height);
  const gradTop = Math.max(0, Math.round(horizonY - 40));
  const gradBot = Math.max(gradTop + 120, Math.round(height));
  const highlightColor = c.ghostBodyHighlight || '#728B6F';
  const gradKey = `${gradTop}:${gradBot}:${highlightColor}:${c.swampSurface}`;
  if (!cachedSwampGrad || cachedSwampGradCtx !== ctx || cachedSwampGradKey !== gradKey) {
    const g = ctx.createLinearGradient(0, gradTop, 0, gradBot);
    g.addColorStop(0.0, highlightColor);
    g.addColorStop(0.24, c.swampSurface);
    g.addColorStop(0.72, c.swampSurface);
    g.addColorStop(1.0, '#556A53');
    cachedSwampGrad = g;
    cachedSwampGradCtx = ctx;
    cachedSwampGradKey = gradKey;
  }
  ctx.fillStyle = cachedSwampGrad;
  ctx.fill();

  // Pass 1b: Subtle light surface rim highlight tucked right inside the deformed top edge
  // (y + 4.5 with 3.2px stroke sits strictly inside the filled swamp beneath the 4.6px top contour,
  // avoiding a redundant 64-segment quadratic clip path every frame!)
  ctx.save();
  ctx.translate(0, 4.5);
  traceCachedSwampTopLine(ctx, topEdgeCount);
  ctx.strokeStyle = highlightColor;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  // Pass 2: Crisp single flat-vector #31364C top surface contour line
  traceCachedSwampTopLine(ctx, topEdgeCount);
  ctx.strokeStyle = c.ghostEdge;
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.restore();
}

// Pre-allocated zero-GC scratch buffers for 2D interior tapered flat-vector wave ribbons
const WAVE_PTS_X = new Float32Array(SWAMP_WAVE_SEGMENTS + 2);
const WAVE_PTS_Y = new Float32Array(SWAMP_WAVE_SEGMENTS + 2);
const WAVE_TOP_X = new Float32Array(SWAMP_WAVE_SEGMENTS + 2);
const WAVE_TOP_Y = new Float32Array(SWAMP_WAVE_SEGMENTS + 2);
const WAVE_BOT_X = new Float32Array(SWAMP_WAVE_SEGMENTS + 2);
const WAVE_BOT_Y = new Float32Array(SWAMP_WAVE_SEGMENTS + 2);

/**
 * Renders all living-swamp surface details and morphing ghosts cleanly:
 * 1. 2D omnidirectional interior tapered flat-vector waves, subtle flecks & ambient bubbles paint
 *    strictly BEHIND ghost silhouettes so NO line or speck ever cuts across a ghost's base or eyes.
 * 2. All morphing #594E4D living-swamp ghosts render back-to-front by waterline depth with crisp
 *    flat-vector contour, preserved eyes/shadows/highlights/accessories, and continuous rooted attachment.
 */
function drawDepthSortedSwampContents(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  horizonY: number,
  time: number,
  c: PaletteColors,
  spawnById: ReadonlyMap<number, SpawnPoint>,
  surfaceById: ReadonlyMap<number, PoolSurfaceState>,
  mesh: SwampDeformationMesh,
  topEdgeCount: number,
  perfProfile: PerformanceProfileSpec = PERFORMANCE_PROFILES.high
): void {
  const { width, height } = state;
  const ambientScale = perfProfile.ambientEffectScale;
  const waveStride = ambientScale <= 0.45 ? 2 : 1;
  const bubbleStride = ambientScale <= 0.45 ? 3 : ambientScale <= 0.75 ? 2 : 1;

  // Clip interior swamp wave currents, flecks & ambient bubbles strictly inside the live
  // deformed #594E4D swamp mass so nothing ever floats into the exposed #30364D background.
  ctx.save();
  traceCachedSwampFillPerimeter(ctx, topEdgeCount, width, height);
  ctx.clip();

  // 1. 2D omnidirectional interior flat-vector tapered liquid waves converging toward active spawns
  for (let i = 0; i < SWAMP_INTERIOR_WAVES.length; i += waveStride) {
    drawDeflectedSwampCurrent(ctx, SWAMP_INTERIOR_WAVES[i], width, height, horizonY, time, mesh, c);
  }

  // 1b. Subtle perspective-converging liquid V-wakes trailing behind approaching ghosts
  if (perfProfile.enableSecondaryRipples) {
    drawApproachingSwampWakes(ctx, state.ghosts, spawnById, mesh, time, c);
  }

  // 2. Minimalist surface flecks drifting smoothly across the entire swamp via the 2D velocity field
  if (ambientScale > 0.45) {
    drawDriftingSurfaceFlecks(ctx, state.surfaceFlecks, mesh, time, c);
  }

  // 3. Ambient swamp bubbles (always behind ghost silhouettes & strictly inside the swamp mass)
  for (let i = 0; i < state.ambientBubbles.length; i += bubbleStride) {
    const b = state.ambientBubbles[i];
    if (!b.active || b.popped || b.radius < 1.1) continue;
    drawSingleAmbientBubble(ctx, b, c);
  }

  ctx.restore();

  // 4. Depth-sorted living-swamp morphing ghosts (strictly #768872 body + #31364C flat-vector contour)
  ghostItemsActive.length = 0;
  let activeItemCount = 0;

  for (let i = 0; i < state.ghosts.length; i++) {
    const ghost = state.ghosts[i];
    const spawn = spawnById.get(ghost.spawnId);
    if (!spawn) continue;
    const surface = surfaceById.get(ghost.spawnId);
    const def = getCharacterDefinition(ghost.kind);
    const fullH =
      172 * spawn.scale * def.heightScale * Math.min(1.14, Math.max(0.98, def.riseHeightFactor));
    const waterlineY = resolveLiveGhostBaseY(
      spawn,
      ghost.movementMode,
      mesh,
      Boolean(ghost.isBoss),
      fullH,
      ghost.dodgeOffsetX ?? 0
    );
    let slot = ghostItemsPool[activeItemCount];
    if (!slot) {
      slot = { sortY: waterlineY, ghost, spawn, surface };
      ghostItemsPool.push(slot);
    } else {
      slot.sortY = waterlineY;
      slot.ghost = ghost;
      slot.spawn = spawn;
      slot.surface = surface;
    }
    ghostItemsActive.push(slot);
    activeItemCount += 1;
  }

  if (ghostItemsActive.length > 1) {
    ghostItemsActive.sort(compareGhostItemBySortY);
  }

  for (let i = 0; i < ghostItemsActive.length; i++) {
    const item = ghostItemsActive[i];
    if (
      item.ghost.encounterCategory === 'rare_special' &&
      !item.ghost.isBoss &&
      item.ghost.emergeProgress > 0.22 &&
      item.ghost.lifecycle !== 'dying'
    ) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 5.2 + item.ghost.wobbleSeed);
      const haloR = Math.max(26, 48 * item.spawn.scale) * (0.94 + pulse * 0.1);
      const hx = item.spawn.x + (item.ghost.dodgeOffsetX ?? 0);
      const hy = item.sortY - Math.max(28, 52 * item.spawn.scale);
      ctx.save();
      ctx.globalAlpha = (0.24 + pulse * 0.16) * clamp01(item.ghost.emergeProgress);
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(hx, hy, haloR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = (0.12 + pulse * 0.08) * clamp01(item.ghost.emergeProgress);
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(hx, hy, haloR * 0.74, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Light Magic Net aura strictly behind the single netted normal ghost (never obscures ghost face/hitbox)
    if (
      state.abilities.netRemaining > 0 &&
      state.abilities.nettedGhostId === item.ghost.id &&
      !item.ghost.isBoss &&
      item.ghost.lifecycle !== 'dying'
    ) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 7.5);
      const netR = Math.max(28, 44 * item.spawn.scale);
      const nx = item.spawn.x + (item.ghost.dodgeOffsetX ?? 0);
      const ny = item.sortY - Math.max(26, 46 * item.spawn.scale);
      ctx.save();
      ctx.globalAlpha = 0.42 + pulse * 0.16;
      ctx.strokeStyle = '#86EFAC';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(nx, ny, netR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = '#4ADE80';
      ctx.beginPath();
      ctx.arc(nx, ny, netR * 0.84, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    drawMorphingSwampGhost(
      ctx,
      item.ghost,
      item.spawn,
      item.surface,
      time,
      c,
      mesh
    );
  }
}

/**
 * Draws a single 2D interior swamp wave as a smooth, organic flat-vector tapered ribbon
 * (softly fuller through its belly and tapering cleanly to needle-sharp organic tips at both ends)
 * using subtle matte #31364C over the #768872 swamp — matching the flat-vector reference waves.
 */
function drawDeflectedSwampCurrent(
  ctx: CanvasRenderingContext2D,
  cur: SwampWaveSpec,
  width: number,
  height: number,
  horizonY: number,
  time: number,
  mesh: SwampDeformationMesh,
  c: PaletteColors
): void {
  const wave = evaluateInteriorWaveRibbon(
    cur,
    width,
    height,
    horizonY,
    time,
    mesh,
    WAVE_PTS_X,
    WAVE_PTS_Y
  );
  const count = wave.count;
  if (count < 3) return;

  // Flat-vector tapered organic liquid fold thickness (fuller in center, pointed at both ends)
  const maxHalfW = (cur.tone === 'light' ? 1.75 : 2.35) + cur.ny * 0.75;
  const invLast = 1 / (count - 1);

  for (let i = 0; i < count; i++) {
    const prev = i > 0 ? i - 1 : 0;
    const next = i < count - 1 ? i + 1 : count - 1;
    const dx = WAVE_PTS_X[next] - WAVE_PTS_X[prev];
    const dy = WAVE_PTS_Y[next] - WAVE_PTS_Y[prev];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    const u = i * invLast;
    const taper = Math.pow(Math.sin(u * Math.PI), 1.25);
    const halfW = maxHalfW * taper;

    WAVE_TOP_X[i] = WAVE_PTS_X[i] + nx * halfW;
    WAVE_TOP_Y[i] = WAVE_PTS_Y[i] + ny * halfW;
    WAVE_BOT_X[i] = WAVE_PTS_X[i] - nx * halfW;
    WAVE_BOT_Y[i] = WAVE_PTS_Y[i] - ny * halfW;
  }

  ctx.save();
  ctx.fillStyle = c.dark;
  ctx.globalAlpha = (cur.tone === 'light' ? 0.14 : 0.21) + wave.alignStrength * 0.03;

  ctx.beginPath();
  ctx.moveTo(WAVE_PTS_X[0], WAVE_PTS_Y[0]);
  for (let i = 1; i < count - 1; i++) {
    const mx = (WAVE_TOP_X[i] + WAVE_TOP_X[i + 1]) * 0.5;
    const my = (WAVE_TOP_Y[i] + WAVE_TOP_Y[i + 1]) * 0.5;
    ctx.quadraticCurveTo(WAVE_TOP_X[i], WAVE_TOP_Y[i], mx, my);
  }
  ctx.lineTo(WAVE_PTS_X[count - 1], WAVE_PTS_Y[count - 1]);
  for (let i = count - 2; i >= 1; i--) {
    const mx = (WAVE_BOT_X[i] + WAVE_BOT_X[i - 1]) * 0.5;
    const my = (WAVE_BOT_Y[i] + WAVE_BOT_Y[i - 1]) * 0.5;
    ctx.quadraticCurveTo(WAVE_BOT_X[i], WAVE_BOT_Y[i], mx, my);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws smooth, perspective-converging liquid V-wake arcs strictly on the #768872 swamp surface
 * (clipped to the deformed swamp perimeter, rendered BEHIND ghost silhouettes) trailing from each
 * advancing approaching ghost back toward its distant emergence origin (originX, originY).
 * Strictly uses subtle #31364C liquid strokes — ZERO circular holes, ZERO oval platforms.
 */
function drawApproachingSwampWakes(
  ctx: CanvasRenderingContext2D,
  ghosts: readonly GhostEntity[],
  spawnById: ReadonlyMap<number, SpawnPoint>,
  mesh: SwampDeformationMesh,
  time: number,
  c: PaletteColors
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < ghosts.length; i++) {
    const g = ghosts[i];
    if (
      g.movementMode !== 'approach' ||
      !g.approach ||
      g.lifecycle === 'bubbling' ||
      g.lifecycle === 'dying' ||
      g.lifecycle === 'sinking'
    ) {
      continue;
    }

    const sp = spawnById.get(g.spawnId);
    if (!sp) continue;

    const motion = g.approach;
    const wakeStrength = clamp01(motion.wakeStrength);
    const depthCurve = clamp01(
      motion.depthCurve !== undefined
        ? motion.depthCurve
        : (motion.perspectiveScale - 0.425) / 1.15
    );
    if (wakeStrength < 0.08 || depthCurve < 0.05) continue;

    const curX = sp.x + (g.dodgeOffsetX ?? 0);
    const curY = resolveLiveGhostBaseY(
      sp,
      g.movementMode,
      mesh,
      Boolean(g.isBoss),
      undefined,
      g.dodgeOffsetX ?? 0
    );

    const origX = motion.originX ?? sp.x - motion.lane * 80;
    const origY = motion.originY ?? sp.y - (32 + depthCurve * 140);
    const trailDx = origX - curX;
    const trailDy = Math.min(-18, origY - curY);
    const trailDist = Math.hypot(trailDx, trailDy);
    if (trailDist < 16) continue;

    // Limit wake length cleanly to a sleek trailing liquid ribbon behind the advancing ghost
    const maxLen = Math.min(trailDist * 0.78, (54 + depthCurve * 140) * Math.max(0.75, sp.scale * 0.85));
    const dirX = trailDx / trailDist;
    const dirY = trailDy / trailDist;

    const baseHalfW = Math.max(22, 46 * sp.scale);
    const prominence = motion.depthProminence ?? depthCurve;
    const alphaBase = (0.28 + prominence * 0.30) * wakeStrength;
    const waveRipple = Math.sin(time * 4.2 + g.wobbleSeed) * 2.5 * sp.scale;

    // Two paired tapered solid #31364C wake ribbons per side (strictly from --color-ghost-edge, zero gradients)
    for (let ring = 0; ring < 2; ring++) {
      const lenFrac = ring === 0 ? 1.0 : 0.72;
      const spreadMul = ring === 0 ? 1.04 : 1.44;
      const ringAlpha = ring === 0 ? alphaBase : alphaBase * 0.68;
      const segLen = maxLen * lenFrac;
      const startW = (ring === 0 ? 2.1 : 1.5) + prominence * (ring === 0 ? 1.35 : 0.85);

      ctx.fillStyle = c.ghostEdge;
      ctx.globalAlpha = ringAlpha;

      for (const side of [-1, 1] as const) {
        const startX = curX + side * baseHalfW * (0.76 + ring * 0.24);
        const startY = curY + (ring === 0 ? 1.5 : 4.0) * sp.scale;

        // Perspective-converging tail narrows back toward the distant emergence lane
        const midX =
          curX +
          dirX * segLen * 0.46 +
          side * baseHalfW * (0.64 * spreadMul) +
          side * waveRipple * 0.45;
        const midY = curY + dirY * segLen * 0.46;

        const endX = curX + dirX * segLen + side * baseHalfW * (0.22 * spreadMul);
        const endY = curY + dirY * segLen;

        const wakeSteps = 7;
        const lx: number[] = [];
        const ly: number[] = [];
        const rx: number[] = [];
        const ry: number[] = [];
        for (let st = 0; st <= wakeSteps; st++) {
          const t = st / wakeSteps;
          const omt = 1 - t;
          const px = omt * omt * startX + 2 * omt * t * midX + t * t * endX;
          const py = omt * omt * startY + 2 * omt * t * midY + t * t * endY;
          const dx = 2 * omt * (midX - startX) + 2 * t * (endX - midX);
          const dy = 2 * omt * (midY - startY) + 2 * t * (endY - midY);
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;
          const halfW = startW * (1 - t) * (1 - t * 0.35) * 0.5;
          lx.push(px + nx * halfW);
          ly.push(py + ny * halfW);
          rx.push(px - nx * halfW);
          ry.push(py - ny * halfW);
        }

        ctx.beginPath();
        ctx.moveTo(lx[0], ly[0]);
        for (let st = 1; st <= wakeSteps; st++) {
          ctx.lineTo(lx[st], ly[st]);
        }
        for (let st = wakeSteps; st >= 0; st--) {
          ctx.lineTo(rx[st], ry[st]);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

function drawDriftingSurfaceFlecks(
  ctx: CanvasRenderingContext2D,
  flecks: readonly SwampSurfaceFleck[],
  mesh: SwampDeformationMesh,
  time: number,
  c: PaletteColors
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.5;

  for (let i = 0; i < flecks.length; i++) {
    const f = flecks[i];
    const sample = sampleSwampMesh(mesh, f.x, f.y);
    const pose = evaluateFleckPose2D(sample.flowVx, sample.flowVy);
    const len = f.halfLen * pose.stretch;
    const normX = -pose.dirY;
    const normY = pose.dirX;
    const arch = Math.sin(time * 1.7 + f.phase) * 0.9;

    ctx.strokeStyle = c.dark;
    ctx.globalAlpha = f.tone === 'light' ? 0.13 : 0.18;
    ctx.beginPath();
    ctx.moveTo(f.x - pose.dirX * len, f.y - pose.dirY * len);
    ctx.quadraticCurveTo(
      f.x + normX * arch,
      f.y + normY * arch,
      f.x + pose.dirX * len,
      f.y + pose.dirY * len
    );
    ctx.stroke();
  }

  ctx.restore();
}

function drawSingleAmbientBubble(
  ctx: CanvasRenderingContext2D,
  b: SwampBubble,
  c: PaletteColors
): void {
  const r = b.radius;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = c.swampSurface;
  ctx.beginPath();
  ctx.arc(b.x, b.y - r * 0.25, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.44;
  ctx.strokeStyle = c.ghostEdge;
  ctx.lineWidth = 1.65;
  ctx.stroke();
  ctx.restore();
}

/**
 * Unified #768872 liquid splash plumes with balanced #31364C outer crest contour rising
 * from the swamp when a caught ghost merges back in (open base -> zero hard waterline cut).
 */
function drawSurfaceKillSplash(
  ctx: CanvasRenderingContext2D,
  spawn: SpawnPoint,
  surface: PoolSurfaceState,
  c: PaletteColors,
  mesh?: SwampDeformationMesh
): void {
  const { x, poolRadiusX: rx, scale } = spawn;
  const liveTopY = mesh ? sampleSwampMeshHorizonY(mesh, x) : spawn.y;
  const y = Math.max(liveTopY + 14 * scale, spawn.y);
  const imp = surface.splashImpulse;
  const archProgress = Math.min(1, surface.splashAge / 0.38);
  const spread = (0.34 + archProgress * 0.72) * rx;
  const height =
    Math.sin(Math.min(1, archProgress * 1.15) * Math.PI) *
    21 *
    scale *
    (0.45 + imp * 0.55);

  if (height <= 2.0) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const dir of [-1, 1] as const) {
    const baseInner = x + dir * spread * 0.28;
    const baseOuter = x + dir * spread * 0.92;
    const tipX = x + dir * spread * 1.02;
    const tipY = y - height;

    // Open outer #31364C contour arch fading softly as splash merges back into #768872 swamp
    ctx.beginPath();
    ctx.moveTo(baseInner, y + 3 * scale);
    ctx.quadraticCurveTo(x + dir * spread * 0.55, y - height * 0.65, tipX, tipY);
    ctx.quadraticCurveTo(baseOuter + dir * 4 * scale, y - height * 0.2, baseOuter, y + 4 * scale);
    ctx.save();
    ctx.globalAlpha = Math.max(0.14, 1 - archProgress * 0.76);
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(2.8, 3.6 * scale);
    ctx.stroke();
    ctx.restore();

    // Unified #768872 inner liquid fill
    ctx.closePath();
    ctx.fillStyle = c.swampSurface;
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Renders visible tap-to-collect rare Life (glowing heart) and Gold (gleaming coin) collectibles
 * bobbing gently on the swamp surface with urgency blink near expiry and pop-out animation on tap.
 */
function drawSwampDrops(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  nowSeconds: number,
  c: PaletteColors
): void {
  if (state.drops.length === 0) return;

  ctx.save();
  for (let i = 0; i < state.drops.length; i++) {
    const drop = state.drops[i];
    const remain = Math.max(0, drop.maxLife - drop.age);
    const intro = Math.min(1, drop.age / 0.28);
    const bob = Math.sin(drop.age * 3.8 + drop.bobPhase) * 4;
    const pulse = 1 + Math.sin(nowSeconds * 6.2 + drop.bobPhase) * 0.08;

    let alpha = 1;
    let scale = (0.45 + intro * 0.55) * pulse;
    let liftY = bob;

    if (drop.collected) {
      const t = Math.min(1, drop.collectAnim);
      scale = 1 + t * 0.65;
      liftY -= t * 28;
      alpha = Math.max(0, 1 - t);
    } else if (remain <= 0.55) {
      // Natural shrink & fade-out right as the difficulty-scaled lifetime expires
      const fadeT = Math.max(0, Math.min(1, remain / 0.55));
      alpha = fadeT;
      scale *= 0.55 + fadeT * 0.45;
      liftY += (1 - fadeT) * 6;
    } else if (remain < 2.0) {
      // Gentle blink warning before disappearing
      alpha = 0.42 + Math.abs(Math.sin(nowSeconds * 14)) * 0.58;
    }

    if (alpha <= 0.04) continue;

    const cx = drop.x;
    const cy = drop.y + liftY;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    if (drop.kind === 'life') {
      // Outer radiant halo ring for the ultra-rare +1 Life Heart
      ctx.fillStyle = 'rgba(251, 113, 133, 0.26)';
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#FDA4AF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, Math.PI * 2);
      ctx.stroke();

      // Bold flat-vector Heart emblem
      ctx.fillStyle = '#F43F5E';
      ctx.strokeStyle = c.dark;
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 11);
      ctx.bezierCurveTo(-15, 2, -16, -11, -7.5, -13);
      ctx.bezierCurveTo(-2.5, -14.2, 0, -9.2, 0, -7.2);
      ctx.bezierCurveTo(0, -9.2, 2.5, -14.2, 7.5, -13);
      ctx.bezierCurveTo(16, -11, 15, 2, 0, 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crisp specular highlight dot on upper-left lobe
      ctx.fillStyle = '#FFE4E6';
      ctx.beginPath();
      ctx.ellipse(-5.5, -6.5, 2.6, 1.7, -0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Soft golden aura halo for tap-to-collect Gold Drop
      ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();

      // Gleaming rotating coin disk
      const spinX = 0.72 + Math.abs(Math.cos(nowSeconds * 3.2 + drop.bobPhase)) * 0.28;
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = c.dark;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 15 * spinX, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner coin rim
      ctx.strokeStyle = '#CA8A04';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 10.5 * spinX, 10.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Crisp highlight glint
      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      ctx.ellipse(-3.5 * spinX, -4.5, 3 * spinX, 2.2, -0.4, 0, Math.PI * 2);
      ctx.fill();

      // Tiny 4-point sparkle accent near top-right rim
      const spark = 0.75 + Math.sin(nowSeconds * 8 + drop.bobPhase) * 0.25;
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.moveTo(12, -14 - 4 * spark);
      ctx.lineTo(13.4, -14);
      ctx.lineTo(12, -14 + 4 * spark);
      ctx.lineTo(10.6, -14);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }
  ctx.restore();
}

/**
 * Light, non-obscuring perimeter & indicator VFX for active gameplay abilities.
 * Strictly keeps the center playfield and ghost silhouettes 100% crisp and unobstructed.
 */
function drawActiveAbilityOverlayVfx(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  nowSeconds: number
): void {
  if (state.phase !== 'playing') return;
  const { width, height, abilities } = state;

  // 1. Sihirli Fener (3s Freeze): subtle frosty-blue perimeter frame + tiny corner sparkle motes
  if (abilities.lanternRemaining > 0) {
    const fade = Math.min(1, abilities.lanternRemaining / 0.35);
    const pulse = 0.72 + Math.sin(nowSeconds * 5.4) * 0.28;
    ctx.save();
    ctx.strokeStyle = `rgba(125, 211, 252, ${(0.38 * fade * pulse).toFixed(3)})`;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, width - 6, height - 6);
    ctx.strokeStyle = `rgba(224, 242, 254, ${(0.22 * fade).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(9, 9, width - 18, height - 18);
    ctx.restore();
  }

  // 2. Zaman Kum Saati (4s Slow): soft translucent cyan side rails
  if (abilities.hourglassRemaining > 0 && abilities.lanternRemaining <= 0) {
    const fade = Math.min(1, abilities.hourglassRemaining / 0.4);
    const pulse = 0.76 + Math.sin(nowSeconds * 4.2) * 0.24;
    ctx.save();
    ctx.strokeStyle = `rgba(103, 232, 249, ${(0.3 * fade * pulse).toFixed(3)})`;
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 8]);
    ctx.strokeRect(4, 4, width - 8, height - 8);
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 3. Bataklık Kalkanı (5s · tüm kaçışları engeller): light emerald protective arc along lower swamp rim
  if (abilities.shieldRemaining > 0) {
    const fade = Math.min(1, abilities.shieldRemaining / 0.45);
    const pulse = 0.78 + Math.sin(nowSeconds * 6.0) * 0.22;
    ctx.save();
    ctx.strokeStyle = `rgba(74, 222, 128, ${(0.44 * fade * pulse).toFixed(3)})`;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(16, height - 10);
    ctx.quadraticCurveTo(width * 0.5, height - 30, width - 16, height - 10);
    ctx.stroke();
    ctx.restore();
  }
  if (abilities.shieldBlockFlashTimer > 0) {
    const t = Math.min(1, abilities.shieldBlockFlashTimer / 0.6);
    ctx.save();
    ctx.strokeStyle = `rgba(134, 239, 172, ${(0.45 * t).toFixed(3)})`;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, width - 8, height - 8);
    ctx.restore();
  }

  // 4. Altın Mıknatısı (8s Pull): subtle golden shimmer arcs near top-center focal point
  if (abilities.magnetRemaining > 0) {
    const fade = Math.min(1, abilities.magnetRemaining / 0.45);
    const mx = width * 0.5;
    const my = Math.max(72, height * 0.14);
    const wave = (nowSeconds * 1.8) % 1;
    ctx.save();
    ctx.strokeStyle = `rgba(250, 204, 21, ${(0.36 * fade * (1 - wave)).toFixed(3)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(mx, my, 18 + (1 - wave) * 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 5. Helper status rings on individually frozen (Buzul), slowed (Buzul), or stunned (Elektrik) active ghosts
  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (g.caught || g.lifecycle === 'dying') continue;
    const freezeT = g.helperFreezeTimer ?? 0;
    const slowT = g.helperSlowTimer ?? 0;
    const stunT = g.helperStunTimer ?? 0;
    if (freezeT <= 0 && slowT <= 0 && stunT <= 0) continue;
    const sp = state.spawnPoints.find((s) => s.id === g.spawnId);
    if (!sp) continue;
    const fx = sp.x + (g.dodgeOffsetX ?? 0);
    const fy = sp.y - 34 * sp.scale;
    const ringR = Math.max(24, 34 * sp.scale);

    if (freezeT > 0) {
      const fade = Math.min(1, freezeT / 0.35);
      ctx.save();
      ctx.strokeStyle = `rgba(103, 232, 249, ${(0.72 * fade).toFixed(3)})`;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(fx, fy, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else if (slowT > 0) {
      const fade = Math.min(1, slowT / 0.45);
      ctx.save();
      ctx.strokeStyle = `rgba(186, 230, 253, ${(0.45 * fade).toFixed(3)})`;
      ctx.lineWidth = 1.9;
      ctx.setLineDash([3, 6]);
      ctx.beginPath();
      ctx.arc(fx, fy, ringR * 0.92, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    if (stunT > 0) {
      const fade = Math.min(1, stunT / 0.35);
      const jitter = state.elapsedTime * 14 + g.id;
      ctx.save();
      ctx.strokeStyle = `rgba(250, 204, 21, ${(0.82 * fade).toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let s = 0; s < 3; s++) {
        const a0 = jitter + (s * Math.PI * 2) / 3;
        const a1 = a0 + 0.55;
        const rIn = ringR * 0.85;
        const rOut = ringR * 1.16;
        ctx.moveTo(fx + Math.cos(a0) * rIn, fy + Math.sin(a0) * rIn);
        ctx.lineTo(fx + Math.cos((a0 + a1) * 0.5) * rOut, fy + Math.sin((a0 + a1) * 0.5) * rOut);
        ctx.lineTo(fx + Math.cos(a1) * rIn, fy + Math.sin(a1) * rIn);
      }
      ctx.stroke();
      ctx.restore();
    }
  }
}

/**
 * Draws active helper attack beams launched from the bottom-left helper dock to the targeted ghost.
 * Each helper ghost uses its own distinct visual palette and projectile style; Efsanevi Anka Hayaleti
 * fires a blazing golden-orange flame arc with ember sparks and a radiant impact flare.
 */
function drawHelperAttackBeams(ctx: CanvasRenderingContext2D, state: GameState): void {
  const beams = state.helperCompanion.activeAttackFx;
  if (!beams || beams.length === 0) return;

  for (let i = 0; i < beams.length; i++) {
    const fx = beams[i];
    const progress = Math.max(0, Math.min(1, fx.age / Math.max(0.05, fx.duration)));
    const fade = Math.max(0, 1 - progress);
    const theme = HELPER_VISUAL_THEMES[fx.helperId];
    const style = theme.particleStyle;
    const isPhoenix = fx.helperId === PHOENIX_HELPER_ID;

    // Gentle upward curve from bottom-right helper dock toward target ghost
    const curveBias = fx.fromX >= fx.toX ? 18 : -18;
    const midX = (fx.fromX + fx.toX) * 0.5 + (style === 'detective_scan' ? 0 : curveBias);
    const midY =
      style === 'detective_scan'
        ? (fx.fromY + fx.toY) * 0.5
        : Math.min(fx.fromY, fx.toY) - (isPhoenix ? 68 : 42);

    const headT = Math.min(1, progress * 2.15);
    const invT = 1 - headT;
    const headX =
      invT * invT * fx.fromX + 2 * invT * headT * midX + headT * headT * fx.toX;
    const headY =
      invT * invT * fx.fromY + 2 * invT * headT * midY + headT * headT * fx.toY;
    const tangentX = 2 * invT * (midX - fx.fromX) + 2 * headT * (fx.toX - midX);
    const tangentY = 2 * invT * (midY - fx.fromY) + 2 * headT * (fx.toY - midY);
    const travelAngle = Math.atan2(tangentY, tangentX);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (style === 'spores') {
      // Mantar Hayalet: drifting red-capped mushroom spore trail + floating spore puff cloud
      ctx.globalAlpha = fade * 0.34;
      ctx.strokeStyle = '#FCA5A5';
      ctx.lineWidth = 4.5 * (0.5 + fade * 0.5);
      ctx.setLineDash([4, 7]);
      ctx.beginPath();
      ctx.moveTo(fx.fromX, fx.fromY);
      ctx.quadraticCurveTo(midX, midY, headX, headY);
      ctx.stroke();
      ctx.setLineDash([]);

      for (let s = 0; s < 5; s++) {
        const st = Math.max(0, headT - s * 0.11);
        const si = 1 - st;
        const sx =
          si * si * fx.fromX + 2 * si * st * midX + st * st * fx.toX + Math.sin(s * 2.3 + progress * 12) * 7;
        const sy =
          si * si * fx.fromY + 2 * si * st * midY + st * st * fx.toY + Math.cos(s * 1.9 + progress * 10) * 6;
        const sr = (s === 0 ? 7.5 : 4.6 - s * 0.45) * (0.7 + fade * 0.4);
        ctx.globalAlpha = fade * (s === 0 ? 0.95 : 0.72);
        ctx.fillStyle = s % 2 === 0 ? '#EF4444' : '#FEF3C7';
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(1.8, sr), 0, Math.PI * 2);
        ctx.fill();
        if (s === 0) {
          ctx.fillStyle = '#FEF2F2';
          ctx.beginPath();
          ctx.arc(sx - 2, sy - 2, 1.8, 0, Math.PI * 2);
          ctx.arc(sx + 2.2, sy - 0.8, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (headT >= 0.85) {
        const impactT = Math.min(1, (progress - 0.35) / 0.65);
        const impactAlpha = Math.max(0, 1 - impactT);
        for (let p = 0; p < 7; p++) {
          const ang = (p / 7) * Math.PI * 2 + impactT * 1.4;
          const dist = 8 + impactT * 28;
          ctx.globalAlpha = impactAlpha * 0.9;
          ctx.fillStyle = p % 2 === 0 ? '#EF4444' : '#FDE68A';
          ctx.beginPath();
          ctx.arc(fx.toX + Math.cos(ang) * dist, fx.toY + Math.sin(ang) * dist, 3.2 * (1 - impactT * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (style === 'candle_flame') {
      // Mum Hayalet: warm flickering candle flame bolt + rising amber embers
      ctx.globalAlpha = fade * 0.48;
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 7 * (0.55 + fade * 0.5);
      ctx.beginPath();
      ctx.moveTo(fx.fromX, fx.fromY);
      ctx.quadraticCurveTo(midX, midY, headX, headY);
      ctx.stroke();

      ctx.save();
      ctx.translate(headX, headY);
      ctx.rotate(travelAngle + Math.PI * 0.5);
      ctx.globalAlpha = Math.min(1, fade * 1.15);
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.bezierCurveTo(8, -2, 7, 8, 0, 10);
      ctx.bezierCurveTo(-7, 8, -8, -2, 0, -12);
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.bezierCurveTo(4.5, -1, 4, 5, 0, 6.5);
      ctx.bezierCurveTo(-4, 5, -4.5, -1, 0, -7);
      ctx.fill();
      ctx.restore();

      if (headT >= 0.85) {
        const impactT = Math.min(1, (progress - 0.35) / 0.65);
        const impactAlpha = Math.max(0, 1 - impactT);
        ctx.globalAlpha = impactAlpha * 0.88;
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(fx.toX, fx.toY, 12 + impactT * 26, 0, Math.PI * 2);
        ctx.stroke();
        for (let e = 0; e < 5; e++) {
          const ex = fx.toX + Math.cos(e * 1.4) * (10 + impactT * 18);
          const ey = fx.toY - impactT * (22 + e * 4);
          ctx.fillStyle = e % 2 === 0 ? '#FEF08A' : '#FB923C';
          ctx.beginPath();
          ctx.arc(ex, ey, 2.4 * impactAlpha, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (style === 'pirate_blade') {
      // Korsan Hayalet: spinning steel dagger/cutlass projectile + metallic X-slash flash
      ctx.globalAlpha = fade * 0.42;
      ctx.strokeStyle = '#93C5FD';
      ctx.lineWidth = 5 * (0.5 + fade * 0.5);
      ctx.beginPath();
      ctx.moveTo(fx.fromX, fx.fromY);
      ctx.quadraticCurveTo(midX, midY, headX, headY);
      ctx.stroke();

      ctx.save();
      ctx.translate(headX, headY);
      ctx.rotate(travelAngle + progress * Math.PI * 5);
      ctx.globalAlpha = Math.min(1, fade * 1.2);
      // Steel dagger blade
      ctx.fillStyle = '#E2E8F0';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(-4, -4.5);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Golden hilt crossguard
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-4, -5.5);
      ctx.lineTo(-4, 5.5);
      ctx.moveTo(-4, 0);
      ctx.lineTo(-9, 0);
      ctx.stroke();
      ctx.restore();

      if (headT >= 0.85) {
        const impactT = Math.min(1, (progress - 0.35) / 0.65);
        const impactAlpha = Math.max(0, 1 - impactT);
        const slashLen = 14 + impactT * 18;
        ctx.globalAlpha = impactAlpha * 0.95;
        ctx.strokeStyle = '#F8FAFC';
        ctx.lineWidth = 3.2 * (1 - impactT * 0.45);
        ctx.beginPath();
        ctx.moveTo(fx.toX - slashLen, fx.toY - slashLen * 0.75);
        ctx.lineTo(fx.toX + slashLen, fx.toY + slashLen * 0.75);
        ctx.moveTo(fx.toX + slashLen * 0.85, fx.toY - slashLen * 0.85);
        ctx.lineTo(fx.toX - slashLen * 0.85, fx.toY + slashLen * 0.85);
        ctx.stroke();
      }
    } else if (style === 'sticky_slime') {
      // Balçık Hayalet: glossy green slime glob + sticky splatter droplets
      ctx.globalAlpha = fade * 0.44;
      ctx.strokeStyle = '#22C55E';
      ctx.lineWidth = 7.5 * (0.5 + fade * 0.5);
      ctx.beginPath();
      ctx.moveTo(fx.fromX, fx.fromY);
      ctx.quadraticCurveTo(midX, midY, headX, headY);
      ctx.stroke();

      // Main glossy slime glob + trailing beads
      for (let b = 0; b < 3; b++) {
        const bt = Math.max(0, headT - b * 0.09);
        const bi = 1 - bt;
        const bx = bi * bi * fx.fromX + 2 * bi * bt * midX + bt * bt * fx.toX;
        const by = bi * bi * fx.fromY + 2 * bi * bt * midY + bt * bt * fx.toY;
        const br = b === 0 ? 8.5 : 4.8 - b;
        ctx.globalAlpha = fade * (b === 0 ? 0.95 : 0.72);
        ctx.fillStyle = '#4ADE80';
        ctx.beginPath();
        ctx.ellipse(bx, by, br * 1.15, br * 0.88, travelAngle, 0, Math.PI * 2);
        ctx.fill();
        if (b === 0) {
          ctx.fillStyle = '#DCFCE7';
          ctx.beginPath();
          ctx.arc(bx - 2.5, by - 2.5, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (headT >= 0.85) {
        const impactT = Math.min(1, (progress - 0.35) / 0.65);
        const impactAlpha = Math.max(0, 1 - impactT);
        for (let d = 0; d < 6; d++) {
          const ang = (d / 6) * Math.PI * 2 + 0.3;
          const dist = 10 + impactT * 24;
          const dr = 4.2 * (1 - impactT * 0.35);
          ctx.globalAlpha = impactAlpha * 0.9;
          ctx.fillStyle = d % 2 === 0 ? '#22C55E' : '#86EFAC';
          ctx.beginPath();
          ctx.ellipse(
            fx.toX + Math.cos(ang) * dist,
            fx.toY + Math.sin(ang) * dist,
            dr * 1.25,
            dr * 0.8,
            ang,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }
    } else if (style === 'detective_scan') {
      // Dedektif Hayalet: precision golden scanner energy beam + magnifying target-lock reticle
      ctx.globalAlpha = fade * 0.55;
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 6 * (0.5 + fade * 0.5);
      ctx.beginPath();
      ctx.moveTo(fx.fromX, fx.fromY);
      ctx.lineTo(headX, headY);
      ctx.stroke();

      ctx.globalAlpha = fade * 0.96;
      ctx.strokeStyle = '#FEF9C3';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(fx.fromX, fx.fromY);
      ctx.lineTo(headX, headY);
      ctx.stroke();

      // Target-lock reticle centered on the ghost
      const reticleR = 24 - Math.min(1, progress * 1.4) * 8;
      const rot = progress * 2.2;
      ctx.globalAlpha = fade * 0.95;
      ctx.strokeStyle = '#FCD34D';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(fx.toX, fx.toY, Math.max(11, reticleR), 0, Math.PI * 2);
      ctx.stroke();
      for (let t = 0; t < 4; t++) {
        const a = rot + (t * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(fx.toX + Math.cos(a) * (reticleR - 5), fx.toY + Math.sin(a) * (reticleR - 5));
        ctx.lineTo(fx.toX + Math.cos(a) * (reticleR + 6), fx.toY + Math.sin(a) * (reticleR + 6));
        ctx.stroke();
      }
    } else if (style === 'pumpkin_seeds') {
      // Kabak Hayalet: 3 glowing pumpkin seeds fanning along arc + autumn energy burst
      for (let k = -1; k <= 1; k++) {
        const spreadX = k * 14 * Math.sin(headT * Math.PI);
        const spreadY = k * 8 * Math.sin(headT * Math.PI);
        const sx = headX + spreadX;
        const sy = headY + spreadY;

        ctx.globalAlpha = fade * 0.35;
        ctx.strokeStyle = '#FB923C';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(fx.fromX, fx.fromY);
        ctx.quadraticCurveTo(midX + k * 20, midY + k * 10, sx, sy);
        ctx.stroke();

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(travelAngle + k * 0.25);
        ctx.globalAlpha = Math.min(1, fade * 1.15);
        ctx.fillStyle = '#F97316';
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 6.2, 3.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      if (headT >= 0.85) {
        const impactT = Math.min(1, (progress - 0.35) / 0.65);
        const impactAlpha = Math.max(0, 1 - impactT);
        ctx.globalAlpha = impactAlpha * 0.9;
        ctx.strokeStyle = '#FDBA74';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(fx.toX, fx.toY, 12 + impactT * 24, 0, Math.PI * 2);
        ctx.stroke();
        for (let s = 0; s < 5; s++) {
          const ang = (s / 5) * Math.PI * 2 + impactT * 1.6;
          const dist = 10 + impactT * 22;
          ctx.fillStyle = s % 2 === 0 ? '#F97316' : '#FDE047';
          ctx.beginPath();
          ctx.ellipse(
            fx.toX + Math.cos(ang) * dist,
            fx.toY + Math.sin(ang) * dist,
            3.6 * (1 - impactT * 0.4),
            2.1 * (1 - impactT * 0.4),
            ang,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }
    } else if (style === 'spark_chain') {
      // Kıvılcım Hayalet: fast jagged electric-blue/cyan/purple/white chained lightning arcs
      const segs = 6;
      const dx = fx.toX - fx.fromX;
      const dy = fx.toY - fx.fromY;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      const buildZigzag = (amp: number, phaseOffset: number) => {
        ctx.beginPath();
        ctx.moveTo(fx.fromX, fx.fromY);
        for (let s = 1; s < segs; s++) {
          const t = s / segs;
          if (t > headT) break;
          const jag = Math.sin(s * 3.7 + fx.id * 2.1 + progress * 24 + phaseOffset) * amp;
          ctx.lineTo(fx.fromX + dx * t + nx * jag, fx.fromY + dy * t + ny * jag);
        }
        ctx.lineTo(fx.fromX + dx * headT, fx.fromY + dy * headT);
        ctx.stroke();
      };
      ctx.globalAlpha = fade * 0.52;
      ctx.strokeStyle = '#A855F7';
      ctx.lineWidth = (fx.variant === 'chain' ? 8.5 : 7) * (0.55 + fade * 0.5);
      buildZigzag(13, 0.7);
      ctx.globalAlpha = fade * 0.85;
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 4.2 * (0.5 + fade * 0.5);
      buildZigzag(9.5, 0);
      ctx.globalAlpha = fade * 0.98;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.9;
      buildZigzag(5.5, 1.3);

      if (headT >= 0.82) {
        const impactT = Math.min(1, (progress - 0.3) / 0.7);
        const impactAlpha = Math.max(0, 1 - impactT);
        ctx.globalAlpha = impactAlpha * 0.92;
        ctx.strokeStyle = '#7DD3FC';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(fx.toX, fx.toY, 10 + impactT * 26, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (style === 'machinist_drone') {
      // Makinist Hayalet: bronze mechanical piston beam + floating mini brass drone with spinning gear
      const isDrone = fx.variant === 'drone';
      ctx.globalAlpha = fade * 0.45;
      ctx.strokeStyle = isDrone ? '#F59E0B' : '#B45309';
      ctx.lineWidth = (isDrone ? 4.5 : 6.5) * (0.5 + fade * 0.5);
      ctx.setLineDash(isDrone ? [5, 5] : []);
      ctx.beginPath();
      ctx.moveTo(fx.fromX, fx.fromY);
      ctx.quadraticCurveTo(midX, midY, headX, headY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw mini brass drone / gear projectile
      ctx.save();
      ctx.translate(headX, headY);
      ctx.rotate(progress * Math.PI * 6);
      ctx.globalAlpha = Math.min(1, fade * 1.15);
      ctx.fillStyle = '#D97706';
      ctx.strokeStyle = '#FEF3C7';
      ctx.lineWidth = 1.6;
      const r = isDrone ? 8.2 : 6.8;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (let g = 0; g < 6; g++) {
        const ga = (g / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ga) * r, Math.sin(ga) * r);
        ctx.lineTo(Math.cos(ga) * (r + 3.2), Math.sin(ga) * (r + 3.2));
        ctx.stroke();
      }
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(0, 0, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (headT >= 0.85) {
        const impactT = Math.min(1, (progress - 0.35) / 0.65);
        const impactAlpha = Math.max(0, 1 - impactT);
        ctx.globalAlpha = impactAlpha * 0.9;
        ctx.strokeStyle = '#FCD34D';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(fx.toX, fx.toY, 12 + impactT * 24, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (style === 'frost') {
      // Buzul Hayalet: sharp ice shard projectile + expanding ice wave/storm ring
      if (fx.variant === 'field') {
        const maxR = fx.fieldRadiusPx ?? 190;
        const curR = 24 + Math.pow(progress, 0.72) * (maxR - 24);
        ctx.globalAlpha = fade * 0.22;
        ctx.fillStyle = '#67E8F9';
        ctx.beginPath();
        ctx.arc(fx.toX, fx.toY, curR, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = fade * 0.88;
        ctx.strokeStyle = '#E0F2FE';
        ctx.lineWidth = 3.2;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.arc(fx.toX, fx.toY, curR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        // Orbiting frost crystals inside ice storm
        for (let c = 0; c < 6; c++) {
          const ang = (c / 6) * Math.PI * 2 + progress * 3.2;
          const cx = fx.toX + Math.cos(ang) * curR * 0.78;
          const cy = fx.toY + Math.sin(ang) * curR * 0.78;
          ctx.fillStyle = c % 2 === 0 ? '#FFFFFF' : '#38BDF8';
          ctx.beginPath();
          ctx.moveTo(cx, cy - 5);
          ctx.lineTo(cx + 3.5, cy);
          ctx.lineTo(cx, cy + 5);
          ctx.lineTo(cx - 3.5, cy);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        ctx.globalAlpha = fade * 0.48;
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 6 * (0.5 + fade * 0.5);
        ctx.beginPath();
        ctx.moveTo(fx.fromX, fx.fromY);
        ctx.quadraticCurveTo(midX, midY, headX, headY);
        ctx.stroke();

        ctx.save();
        ctx.translate(headX, headY);
        ctx.rotate(travelAngle);
        ctx.globalAlpha = Math.min(1, fade * 1.2);
        ctx.fillStyle = '#E0F2FE';
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(-4, -5.5);
        ctx.lineTo(-9, 0);
        ctx.lineTo(-4, 5.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    } else if (style === 'shadow') {
      // Gölge Hayalet: dark violet teleport blink trail + triple shadow claw slash + shadow zone
      if (fx.variant === 'field') {
        const maxR = fx.fieldRadiusPx ?? 145;
        const curR = 20 + Math.pow(progress, 0.75) * (maxR - 20);
        ctx.globalAlpha = fade * 0.25;
        ctx.fillStyle = '#3B0764';
        ctx.beginPath();
        ctx.arc(fx.toX, fx.toY, curR, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = fade * 0.78;
        ctx.strokeStyle = '#C084FC';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(fx.toX, fx.toY, curR, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.globalAlpha = fade * 0.55;
        ctx.strokeStyle = '#6B21A8';
        ctx.lineWidth = 9 * (0.5 + fade * 0.5);
        ctx.beginPath();
        ctx.moveTo(fx.fromX, fx.fromY);
        ctx.lineTo(headX, headY);
        ctx.stroke();
        ctx.globalAlpha = fade * 0.92;
        ctx.strokeStyle = '#E9D5FF';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(fx.fromX, fx.fromY);
        ctx.lineTo(headX, headY);
        ctx.stroke();
        ctx.setLineDash([]);

        if (headT >= 0.75) {
          const impactT = Math.min(1, (progress - 0.25) / 0.75);
          const impactAlpha = Math.max(0, 1 - impactT);
          const clawLen = 18 + impactT * 18;
          ctx.globalAlpha = impactAlpha * 0.95;
          ctx.strokeStyle = '#D8B4FE';
          ctx.lineWidth = 3.0 * (1 - impactT * 0.4);
          for (let c = -1; c <= 1; c++) {
            const off = c * 7.5;
            ctx.beginPath();
            ctx.moveTo(fx.toX - clawLen + off, fx.toY - clawLen * 0.65 - off * 0.4);
            ctx.lineTo(fx.toX + clawLen + off, fx.toY + clawLen * 0.65 - off * 0.4);
            ctx.stroke();
          }
        }
      }
    } else if (style === 'electric_field') {
      // Elektrik Hayalet: wide pulsing AoE electric energy dome + ground discharge arcs (distinct from Kıvılcım)
      if (fx.variant === 'field') {
        const maxR = fx.fieldRadiusPx ?? 220;
        const curR = 26 + Math.pow(progress, 0.65) * (maxR - 26);
        const grad = ctx.createRadialGradient(fx.toX, fx.toY, curR * 0.15, fx.toX, fx.toY, curR);
        grad.addColorStop(0, `rgba(250, 204, 21, ${(0.24 * fade).toFixed(3)})`);
        grad.addColorStop(0.65, `rgba(56, 189, 248, ${(0.18 * fade).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(fx.toX, fx.toY, curR, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = fade * 0.92;
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.arc(fx.toX, fx.toY, curR, 0, Math.PI * 2);
        ctx.stroke();

        // Crackling electric spokes inside the AoE field
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 2.0;
        for (let r = 0; r < 8; r++) {
          const a = (r / 8) * Math.PI * 2 + progress * 2.4;
          const rMid = curR * 0.55;
          const aMid = a + (r % 2 === 0 ? 0.16 : -0.16);
          ctx.beginPath();
          ctx.moveTo(fx.toX + Math.cos(a) * curR * 0.2, fx.toY + Math.sin(a) * curR * 0.2);
          ctx.lineTo(fx.toX + Math.cos(aMid) * rMid, fx.toY + Math.sin(aMid) * rMid);
          ctx.lineTo(fx.toX + Math.cos(a) * curR * 0.95, fx.toY + Math.sin(a) * curR * 0.95);
          ctx.stroke();
        }
      } else {
        ctx.globalAlpha = fade * 0.55;
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 7.5 * (0.55 + fade * 0.5);
        ctx.beginPath();
        ctx.moveTo(fx.fromX, fx.fromY);
        ctx.lineTo(headX, headY);
        ctx.stroke();
        ctx.globalAlpha = fade * 0.96;
        ctx.strokeStyle = '#FEF9C3';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(fx.fromX, fx.fromY);
        ctx.lineTo(headX, headY);
        ctx.stroke();
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(headX, headY, 8 * (0.65 + fade * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (style === 'dragon') {
      const dragonLv = Math.max(1, Math.min(5, state.helperCompanion.level || 1));
      if (fx.variant === 'field') {
        // Stage 4 (Geniş Ateş Dalgası) & Stage 5 (Efsanevi Ejderha Ateşi) expanding flame wave dome
        const maxR = fx.fieldRadiusPx ?? (dragonLv >= 5 ? 260 : 210);
        const curR = 24 + Math.pow(progress, 0.62) * (maxR - 24);
        const grad = ctx.createRadialGradient(fx.toX, fx.toY, curR * 0.12, fx.toX, fx.toY, curR);
        if (dragonLv >= 5) {
          grad.addColorStop(0, `rgba(254, 240, 138, ${(0.32 * fade).toFixed(3)})`);
          grad.addColorStop(0.48, `rgba(239, 68, 68, ${(0.28 * fade).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
        } else {
          grad.addColorStop(0, `rgba(251, 191, 36, ${(0.24 * fade).toFixed(3)})`);
          grad.addColorStop(0.55, `rgba(249, 115, 22, ${(0.22 * fade).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(fx.toX, fx.toY, curR, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = fade * 0.92;
        ctx.strokeStyle = dragonLv >= 5 ? '#FDE047' : '#F97316';
        ctx.lineWidth = dragonLv >= 5 ? 4.2 : 3.2;
        ctx.beginPath();
        ctx.arc(fx.toX, fx.toY, curR, 0, Math.PI * 2);
        ctx.stroke();

        // Swirling flame tongues along the ring
        const tongueCount = dragonLv >= 5 ? 10 : 7;
        for (let t = 0; t < tongueCount; t++) {
          const a = (t / tongueCount) * Math.PI * 2 + progress * (dragonLv >= 5 ? 3.2 : 2.2);
          ctx.strokeStyle = t % 2 === 0 ? '#FEF08A' : '#EF4444';
          ctx.lineWidth = dragonLv >= 5 ? 3.0 : 2.2;
          ctx.beginPath();
          ctx.arc(fx.toX, fx.toY, curR * 0.88, a, a + 0.34);
          ctx.stroke();
        }
      } else {
        // Stage 1-2: emerald-gold fireball(s); Stage 3: amber-orange dragon breath; Stage 4-5: crimson-gold inferno
        const outerColor =
          dragonLv >= 5 ? '#DC2626' : dragonLv >= 4 ? '#EF4444' : dragonLv >= 3 ? '#F97316' : '#F59E0B';
        const innerColor =
          dragonLv >= 4 ? '#FDE047' : dragonLv >= 3 ? '#FDBA74' : '#34D399';
        const beamWidth = (8.5 + dragonLv * 1.8) * (0.55 + fade * 0.5);

        ctx.globalAlpha = fade * (dragonLv >= 3 ? 0.56 : 0.44);
        ctx.strokeStyle = outerColor;
        ctx.lineWidth = beamWidth;
        ctx.beginPath();
        ctx.moveTo(fx.fromX, fx.fromY);
        ctx.quadraticCurveTo(midX, midY, headX, headY);
        ctx.stroke();

        ctx.globalAlpha = fade * 0.88;
        ctx.strokeStyle = innerColor;
        ctx.lineWidth = (3.4 + dragonLv * 0.65) * (0.5 + fade * 0.5);
        ctx.beginPath();
        ctx.moveTo(fx.fromX, fx.fromY);
        ctx.quadraticCurveTo(midX, midY, headX, headY);
        ctx.stroke();

        const orbRadius = (8.5 + dragonLv * 1.4) * (0.65 + fade * 0.5);
        ctx.globalAlpha = Math.min(1, fade * 1.2);
        ctx.fillStyle = outerColor;
        ctx.beginPath();
        ctx.arc(headX, headY, orbRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(headX, headY, orbRadius * 0.52, 0, Math.PI * 2);
        ctx.fill();

        if (headT >= 0.82) {
          const impactT = Math.min(1, (progress - 0.3) / 0.7);
          const impactAlpha = Math.max(0, 1 - impactT);
          const ringR = 14 + impactT * (28 + dragonLv * 6);
          ctx.globalAlpha = impactAlpha * 0.9;
          ctx.strokeStyle = innerColor;
          ctx.lineWidth = 2.6 + dragonLv * 0.35;
          ctx.beginPath();
          ctx.arc(fx.toX, fx.toY, ringR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = outerColor;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(fx.toX, fx.toY, ringR * 0.72, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    } else {
      // Phoenix & other helpers (untouched signature golden/colored beam + impact sunburst)
      ctx.globalAlpha = fade * (isPhoenix ? 0.55 : 0.4);
      ctx.strokeStyle = theme.primaryColor;
      ctx.lineWidth = (isPhoenix ? 10 : 6.5) * (0.55 + fade * 0.6);
      ctx.beginPath();
      ctx.moveTo(fx.fromX, fx.fromY);
      ctx.quadraticCurveTo(midX, midY, headX, headY);
      ctx.stroke();

      ctx.globalAlpha = fade * 0.92;
      ctx.strokeStyle = theme.coreColor;
      ctx.lineWidth = (isPhoenix ? 3.8 : 2.4) * (0.5 + fade * 0.5);
      ctx.beginPath();
      ctx.moveTo(fx.fromX, fx.fromY);
      ctx.quadraticCurveTo(midX, midY, headX, headY);
      ctx.stroke();

      const orbR = (isPhoenix ? 10.5 : 6.8) * (0.65 + fade * 0.5);
      ctx.globalAlpha = Math.min(1, fade * 1.2);
      ctx.fillStyle = theme.secondaryColor;
      ctx.beginPath();
      ctx.arc(headX, headY, orbR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.coreColor;
      ctx.beginPath();
      ctx.arc(headX, headY, orbR * 0.5, 0, Math.PI * 2);
      ctx.fill();

      if (headT >= 0.85) {
        const impactT = Math.min(1, (progress - 0.35) / 0.65);
        const impactAlpha = Math.max(0, 1 - impactT);
        const ringR = 14 + impactT * (isPhoenix ? 38 : 24);
        ctx.globalAlpha = impactAlpha * 0.88;
        ctx.strokeStyle = theme.secondaryColor;
        ctx.lineWidth = isPhoenix ? 3.2 : 2.2;
        ctx.beginPath();
        ctx.arc(fx.toX, fx.toY, ringR, 0, Math.PI * 2);
        ctx.stroke();

        if (isPhoenix) {
          ctx.strokeStyle = theme.primaryColor;
          ctx.lineWidth = 2.4;
          for (let r = 0; r < 6; r++) {
            const ang = (r / 6) * Math.PI * 2 + impactT * 0.9;
            const r0 = ringR * 0.45;
            const r1 = ringR * 1.22;
            ctx.beginPath();
            ctx.moveTo(fx.toX + Math.cos(ang) * r0, fx.toY + Math.sin(ang) * r0);
            ctx.lineTo(fx.toX + Math.cos(ang) * r1, fx.toY + Math.sin(ang) * r1);
            ctx.stroke();
          }
        }
      }
    }

    ctx.restore();
  }
}



