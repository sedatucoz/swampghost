import { getCharacterDefinition } from './characters';
import { renderCosmeticEffects } from './cosmeticEffects';
import { drawLevel1To10TwilightScenery } from './levelScenery';
import { drawLevel11To20RuinsScenery } from './level11To20Scenery';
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
    shakeY: number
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

    // 1b. Level 1–10 twilight scenery & Level 11–20 ancient stone arch ruins drawn strictly BEHIND the untouched swamp layer
    if (state.level >= 1 && state.level <= 10) {
      drawLevel1To10TwilightScenery(ctx, width, height, horizonY, nowSeconds);
    } else if (state.level >= 11 && state.level <= 20) {
      drawLevel11To20RuinsScenery(ctx, width, height, horizonY, nowSeconds);
    }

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
      topEdgeCount
    );

    ctx.restore();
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
    effectIntensityAlpha = 1
  ): void {
    const c = this.colors;
    const { width, height } = state;
    ctx.clearRect(0, 0, width, height);

    ctx.save();
    if (shakeX !== 0 || shakeY !== 0) {
      ctx.translate(shakeX, shakeY);
    }

    // 1. Seamless #31364C liquid splash plumes on catch/sink (zero hard waterline seam arcs)
    if (state.spawnPoints.length > 0 && state.poolSurfaces.length > 0) {
      const surfaceById = this.surfaceById;
      surfaceById.clear();
      for (let i = 0; i < state.poolSurfaces.length; i++) {
        surfaceById.set(state.poolSurfaces[i].spawnId, state.poolSurfaces[i]);
      }
      const orderedSpawns =
        state.spawnPoints.length > 1
          ? [...state.spawnPoints].sort((a, b) => a.y - b.y)
          : state.spawnPoints;
      for (let i = 0; i < orderedSpawns.length; i++) {
        const spawn = orderedSpawns[i];
        const surface = surfaceById.get(spawn.id);
        if (!surface) continue;
        if (surface.splashImpulse > 0.02) {
          drawSurfaceKillSplash(ctx, spawn, surface, c, state.swampMesh);
        }
      }
    }

    // 2. Crisp flat-matte particles (strictly shrinking cleanly to 0 — zero opacity color blending)
    ctx.save();
    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      if (!p.active) continue;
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

    drawScaryClawSwipeVfx(ctx, state, c);
    renderCosmeticEffects(
      ctx,
      state.cosmeticEffects,
      state.effectsEnabled,
      effectIntensityAlpha
    );
    drawBossAttackTelegraphAndFlash(ctx, state, nowSeconds, c);
    drawActiveAbilityOverlayVfx(ctx, state, nowSeconds);

    // 3. In-world flat-matte Boss Health Bar, multi-hit pips & rare tap-to-collect Life/Gold drops
    drawInWorldBossHealthBar(ctx, state, nowSeconds, c);
    drawMultiHitGhostPips(ctx, state, nowSeconds, c);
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
  c: PaletteColors
): void {
  const bossGhost = state.ghosts.find(
    (g) => g.isBoss && g.boss && g.lifecycle !== 'bubbling' && g.lifecycle !== 'dying'
  );
  if (!bossGhost || !bossGhost.boss) return;

  const spawn = state.spawnPoints.find((sp) => sp.id === bossGhost.spawnId);
  if (!spawn) return;

  const surface = state.poolSurfaces.find((ps) => ps.spawnId === bossGhost.spawnId);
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

  // Track live emerged head/crown apex cleanly so the health bar rides upward with the Boss
  const liveVisibleH = evalData.fullH * Math.max(0.24, emergeFrac);
  const topY = evalData.baseY - liveVisibleH;

  const hitJoltX =
    boss.hitBarFlash > 0 ? Math.sin(boss.hitBarFlash * 72) * 3.5 * (boss.hitBarFlash / 0.22) : 0;
  const minTopY = isMobile ? 136 : 116;
  const maxTopY = Math.max(minTopY, state.height - panelH - 16);
  const desiredY = topY - panelH - (isMobile ? 14 : 20);
  const panelY = Math.max(minTopY, Math.min(maxTopY, desiredY));
  const panelX = Math.max(
    12,
    Math.min(state.width - panelW - 12, evalData.baseX - panelW * 0.5 + hitJoltX)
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

/**
 * Draws compact, clean flat-matte hit pips (2 segments for Uzun Hayalet, 3 segments for Şişman Hayalet)
 * directly above multi-hit regular ghosts strictly within the 5-color palette:
 *   #31364C frame, #5A4E4E depleted pips, #F4DBC5 remaining pips (#CED0DC brief hit flash).
 */
function drawMultiHitGhostPips(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  nowSeconds: number,
  c: PaletteColors
): void {
  if (state.phase !== 'playing') return;

  const isMobile = state.width < 560;
  const minTopY = isMobile ? 96 : 112;

  for (let i = 0; i < state.ghosts.length; i++) {
    const ghost = state.ghosts[i];
    if (
      ghost.isBoss ||
      ghost.ambient ||
      ghost.caught ||
      ghost.maxHp <= 1 ||
      ghost.lifecycle === 'bubbling' ||
      ghost.lifecycle === 'dying' ||
      ghost.emergeProgress < 0.32
    ) {
      continue;
    }

    const spawn = state.spawnPoints.find((sp) => sp.id === ghost.spawnId);
    if (!spawn) continue;
    const surface = state.poolSurfaces.find((ps) => ps.spawnId === ghost.spawnId);
    const evalData = evaluateMorphContour(ghost, spawn, surface, nowSeconds, state.swampMesh);

    let topY = evalData.baseY - evalData.fullH;
    let apexX = evalData.baseX;
    for (let k = 0; k < evalData.contour.length; k++) {
      if (evalData.contour[k].y < topY) {
        topY = evalData.contour[k].y;
        apexX = evalData.contour[k].x;
      }
    }

    const pipCount = ghost.maxHp;
    const pipW = pipCount >= 4 ? (isMobile ? 10 : 12) : isMobile ? 12 : 14;
    const pipH = isMobile ? 6 : 7;
    const gap = 3;
    const padX = 5;
    const padY = 4;
    const totalW = padX * 2 + pipCount * pipW + (pipCount - 1) * gap;
    const totalH = padY * 2 + pipH;

    const recoilJoltX =
      ghost.hitRecoilTimer > 0
        ? Math.sin(ghost.hitRecoilTimer * 82) * 3.0 * (ghost.hitRecoilTimer / 0.22)
        : 0;
    const anchorX = evalData.baseX * 0.22 + apexX * 0.78;
    const panelX = Math.max(
      10,
      Math.min(state.width - totalW - 10, anchorX - totalW * 0.5 + recoilJoltX)
    );
    const panelY = Math.max(minTopY, topY - totalH - 12);
    const isFlashing = ghost.hitRecoilTimer > 0.04;
    const fadeAlpha =
      ghost.lifecycle === 'sinking'
        ? clamp01(ghost.emergeProgress * 1.4)
        : clamp01((ghost.emergeProgress - 0.32) / 0.35);

    ctx.save();
    ctx.globalAlpha = fadeAlpha;

    const isSpecialRare = ghost.encounterCategory === 'rare_special';
    drawRoundedRectPath(ctx, panelX, panelY, totalW, totalH, 6);
    ctx.fillStyle = c.dark;
    ctx.fill();
    ctx.strokeStyle = isFlashing ? c.light : isSpecialRare ? '#FACC15' : c.cream;
    ctx.lineWidth = isFlashing ? 1.8 : isSpecialRare ? 1.7 : 1.3;
    ctx.stroke();

    for (let p = 0; p < pipCount; p++) {
      const px = panelX + padX + p * (pipW + gap);
      const py = panelY + padY;
      drawRoundedRectPath(ctx, px, py, pipW, pipH, 3);
      ctx.fillStyle =
        p < ghost.hp
          ? isFlashing
            ? c.light
            : isSpecialRare
            ? '#FACC15'
            : c.cream
          : c.background;
      ctx.fill();
    }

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
  const gradTop = Math.max(0, horizonY - 40);
  const gradBot = Math.max(gradTop + 120, height);
  const swampGrad = ctx.createLinearGradient(0, gradTop, 0, gradBot);
  swampGrad.addColorStop(0.0, c.ghostBodyHighlight || '#728B6F');
  swampGrad.addColorStop(0.24, c.swampSurface);
  swampGrad.addColorStop(0.72, c.swampSurface);
  swampGrad.addColorStop(1.0, '#556A53');
  ctx.fillStyle = swampGrad;
  ctx.fill();

  // Pass 1b: Subtle light surface rim highlight tucked right inside the deformed top edge
  ctx.save();
  traceCachedSwampFillPerimeter(ctx, topEdgeCount, width, height);
  ctx.clip();
  ctx.translate(0, 4.5);
  traceCachedSwampTopLine(ctx, topEdgeCount);
  ctx.strokeStyle = c.ghostBodyHighlight || '#728B6F';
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
  topEdgeCount: number
): void {
  const { width, height } = state;

  // Clip interior swamp wave currents, flecks & ambient bubbles strictly inside the live
  // deformed #594E4D swamp mass so nothing ever floats into the exposed #30364D background.
  ctx.save();
  traceCachedSwampFillPerimeter(ctx, topEdgeCount, width, height);
  ctx.clip();

  // 1. 2D omnidirectional interior flat-vector tapered liquid waves converging toward active spawns
  for (let i = 0; i < SWAMP_INTERIOR_WAVES.length; i++) {
    drawDeflectedSwampCurrent(ctx, SWAMP_INTERIOR_WAVES[i], width, height, horizonY, time, mesh, c);
  }

  // 1b. Subtle perspective-converging liquid V-wakes trailing behind approaching ghosts
  drawApproachingSwampWakes(ctx, state.ghosts, spawnById, mesh, time, c);

  // 2. Minimalist surface flecks drifting smoothly across the entire swamp via the 2D velocity field
  drawDriftingSurfaceFlecks(ctx, state.surfaceFlecks, mesh, time, c);

  // 3. Ambient swamp bubbles (always behind ghost silhouettes & strictly inside the swamp mass)
  for (let i = 0; i < state.ambientBubbles.length; i++) {
    const b = state.ambientBubbles[i];
    if (!b.active || b.popped || b.radius < 1.1) continue;
    drawSingleAmbientBubble(ctx, b, c);
  }

  ctx.restore();

  // 4. Depth-sorted living-swamp morphing ghosts (strictly #768872 body + #31364C flat-vector contour)
  const ghostItems: Array<{
    sortY: number;
    ghost: GhostEntity;
    spawn: SpawnPoint;
    surface?: PoolSurfaceState;
  }> = [];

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
    ghostItems.push({ sortY: waterlineY, ghost, spawn, surface });
  }

  ghostItems.sort((a, b) => a.sortY - b.sortY);

  for (let i = 0; i < ghostItems.length; i++) {
    const item = ghostItems[i];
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

  // 3. Bataklık Kalkanı (5s · 1 escape block): light emerald protective arc along lower swamp rim
  if (abilities.shieldRemaining > 0 && abilities.shieldBlocksRemaining > 0) {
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
  } else if (abilities.shieldBlockFlashTimer > 0) {
    const t = Math.min(1, abilities.shieldBlockFlashTimer / 0.6);
    ctx.save();
    ctx.strokeStyle = `rgba(134, 239, 172, ${(0.55 * t).toFixed(3)})`;
    ctx.lineWidth = 7;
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
}


