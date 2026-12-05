import {
  sampleSwampMesh,
  sampleSwampMeshHorizonY,
  type SwampDeformationMesh,
} from './globalSwampDeformation';

/** Number of streamline segments per 2D interior swamp wave ribbon (produces SEGMENTS + 1 points) */
export const SWAMP_WAVE_SEGMENTS = 14;

export interface SwampWaveSpec {
  readonly id: string;
  /** Normalized horizontal rest anchor (0..1 across swamp width) */
  readonly nx: number;
  /** Normalized vertical rest anchor (0..1 from horizonY to bottom of swamp) */
  readonly ny: number;
  /** Half-length of the ribbon as a fraction of viewport width */
  readonly halfSpan: number;
  /** Phase offset in radians for natural asynchronous liquid undulation */
  readonly phase: number;
  /** Calm ambient ripple frequency */
  readonly speed: number;
  /** Subtle matte flat-vector contrast weight */
  readonly tone: 'dark' | 'light';
}

export interface EvaluatedInteriorWave {
  /** Number of valid points written into outX/outY (SWAMP_WAVE_SEGMENTS + 1) */
  readonly count: number;
  /** Unit start-to-end X direction of the evaluated wave curve */
  readonly meanDirX: number;
  /** Unit start-to-end Y direction of the evaluated wave curve */
  readonly meanDirY: number;
  /** Normalized 0..1 flow-alignment strength (0 = calm horizontal idle, 1 = full directional stream) */
  readonly alignStrength: number;
}

export interface FleckPose2D {
  readonly dirX: number;
  readonly dirY: number;
  readonly stretch: number;
}

/**
 * 12 balanced, organic flat-vector interior swamp waves distributed across upper, middle,
 * left, right, and lower regions of the #768872 swamp mass.
 * - Calm idle: gentle horizontal liquid folds matching Storyboard Panel 1.
 * - Active emergence: smoothly reorient and stream 2D toward any emergence coordinate
 *   (upper -> downward, lower -> upward, left -> rightward, right -> leftward, diagonal -> angled)
 *   matching Storyboard Panels 3–6 without ever crossing the fixed left, right, or bottom borders.
 */
export const SWAMP_INTERIOR_WAVES: readonly SwampWaveSpec[] = [
  // Upper swamp region
  { id: 'upper-left', nx: 0.23, ny: 0.14, halfSpan: 0.135, phase: 0.4, speed: 0.72, tone: 'light' },
  { id: 'upper-center', nx: 0.52, ny: 0.14, halfSpan: 0.15, phase: 1.85, speed: 0.68, tone: 'dark' },
  { id: 'upper-right', nx: 0.80, ny: 0.15, halfSpan: 0.13, phase: 3.15, speed: 0.74, tone: 'light' },

  // Upper-mid swamp region
  { id: 'upper-mid-left', nx: 0.34, ny: 0.33, halfSpan: 0.155, phase: 2.25, speed: 0.66, tone: 'dark' },
  { id: 'upper-mid-right', nx: 0.69, ny: 0.35, halfSpan: 0.15, phase: 4.55, speed: 0.70, tone: 'dark' },

  // Middle swamp region (left, center, right)
  { id: 'mid-left', nx: 0.17, ny: 0.52, halfSpan: 0.125, phase: 0.95, speed: 0.64, tone: 'dark' },
  { id: 'mid-center', nx: 0.51, ny: 0.53, halfSpan: 0.16, phase: 3.7, speed: 0.62, tone: 'light' },
  { id: 'mid-right', nx: 0.83, ny: 0.52, halfSpan: 0.125, phase: 5.1, speed: 0.65, tone: 'dark' },

  // Lower-mid swamp region
  { id: 'lower-mid-left', nx: 0.31, ny: 0.72, halfSpan: 0.155, phase: 1.5, speed: 0.58, tone: 'light' },
  { id: 'lower-mid-right', nx: 0.69, ny: 0.73, halfSpan: 0.155, phase: 4.05, speed: 0.60, tone: 'dark' },

  // Lower swamp region (actively streams upward/inward while bottom border stays strictly fixed)
  { id: 'lower-left', nx: 0.25, ny: 0.87, halfSpan: 0.145, phase: 2.7, speed: 0.55, tone: 'dark' },
  { id: 'lower-right', nx: 0.67, ny: 0.87, halfSpan: 0.145, phase: 5.5, speed: 0.56, tone: 'light' },
] as const;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates a single 2D omnidirectional interior swamp wave ribbon into pre-allocated zero-GC
 * Float32Arrays `outX` and `outY`.
 *
 * - Idle state: calm horizontal gentle sinusoidal wave (|meanDirY| < 0.08).
 * - Active emergence: integrates smoothly along the live 2D mesh velocity field (flowVx, flowVy)
 *   so waves visibly curve downward, upward, leftward, rightward, or diagonally toward the active
 *   emergence coordinate(s), while staying strictly inside the live deformed swamp basin.
 */
export function evaluateInteriorWaveRibbon(
  spec: SwampWaveSpec,
  width: number,
  height: number,
  horizonY: number,
  time: number,
  mesh: SwampDeformationMesh,
  outX: Float32Array,
  outY: Float32Array
): EvaluatedInteriorWave {
  const safeW = Math.max(240, width);
  const safeH = Math.max(240, height);
  const swampH = Math.max(80, safeH - horizonY);
  const count = SWAMP_WAVE_SEGMENTS + 1;
  const halfSegs = SWAMP_WAVE_SEGMENTS >> 1;

  const minX = 12.0;
  const maxX = safeW - 12.0;
  const maxY = safeH - 14.0;

  // Base rest anchor advected subtly by local mesh deformation
  const restX = spec.nx * safeW;
  const restY = horizonY + spec.ny * swampH;
  const centerSample = sampleSwampMesh(mesh, restX, restY);

  const driftX = Math.sin(time * spec.speed * 0.55 + spec.phase) * 5.0;
  const anchorX = clamp(restX + centerSample.dispX * 0.34 + driftX, minX + 6, maxX - 6);
  const liveAnchorHorizon = sampleSwampMeshHorizonY(mesh, anchorX);
  const minAnchorY = Math.min(maxY - 4, liveAnchorHorizon + 11.0);
  const anchorY = clamp(restY + centerSample.dispY * 0.38, minAnchorY, maxY - 4);

  const flowSpeed = Math.hypot(centerSample.flowVx, centerSample.flowVy);
  const alignStrength = smoothstep(5.5, 42.0, flowSpeed);

  // Graceful medium-length liquid ribbons (matching Storyboard Panels 1-6 — never stiff full-height spokes!)
  const ribbonHalfLen = clamp(spec.halfSpan * safeW * 0.68, 34, Math.min(safeW * 0.135, swampH * 0.28));
  const stepLen = ribbonHalfLen / Math.max(1, halfSegs);

  // Compute blended tangent direction at any interior point (calm horizontal -> smooth organic 2D mesh flow)
  const sampleTangent = (px: number, py: number): { tx: number; ty: number } => {
    if (alignStrength <= 0.002) {
      return { tx: 1, ty: 0 };
    }
    const s = sampleSwampMesh(mesh, px, py);
    const sp = Math.hypot(s.flowVx, s.flowVy);
    if (sp <= 0.5) {
      return { tx: 1, ty: 0 };
    }
    const fx = s.flowVx / sp;
    const fy = s.flowVy / sp;
    // Smoothly orient along the 2D flow vector while retaining gentle liquid sweep
    const localAlign = clamp(alignStrength * smoothstep(2.0, 26.0, sp), 0, 1);
    const bx = (1 - localAlign) * 1.0 + localAlign * fx;
    const by = localAlign * fy;
    const bl = Math.hypot(bx, by);
    if (bl < 0.08) {
      return { tx: fx, ty: fy };
    }
    return { tx: bx / bl, ty: by / bl };
  };

  // Place midpoint at center index
  outX[halfSegs] = anchorX;
  outY[halfSegs] = anchorY;

  const rippleAmp = (3.0 + spec.ny * 1.5) * (1 + alignStrength * 0.25);
  const rippleFreq = 1.85;
  const phaseBase = time * spec.speed * 1.65 + spec.phase;

  // Integrate forward half (center -> tip, aligned with 2D flow direction)
  let cx = anchorX;
  let cy = anchorY;
  for (let k = 1; k <= halfSegs; k++) {
    const t1 = sampleTangent(cx, cy);
    const midX = clamp(cx + t1.tx * stepLen * 0.5, minX, maxX);
    const midY = clamp(cy + t1.ty * stepLen * 0.5, horizonY - 40, maxY);
    const t2 = sampleTangent(midX, midY);

    cx += t2.tx * stepLen;
    cy += t2.ty * stepLen;

    const uNorm = k / halfSegs;
    const waveOff = Math.sin(uNorm * Math.PI * rippleFreq - phaseBase) * rippleAmp * (1 - uNorm * 0.22);
    const nx = -t2.ty;
    const ny = t2.tx;

    const px = clamp(cx + nx * waveOff, minX, maxX);
    const minYAtX = Math.min(maxY, sampleSwampMeshHorizonY(mesh, px) + 8.0);
    const py = clamp(cy + ny * waveOff, minYAtX, maxY);

    outX[halfSegs + k] = px;
    outY[halfSegs + k] = py;
  }

  // Integrate backward half (center -> tail, opposite to 2D flow direction)
  cx = anchorX;
  cy = anchorY;
  for (let k = 1; k <= halfSegs; k++) {
    const t1 = sampleTangent(cx, cy);
    const midX = clamp(cx - t1.tx * stepLen * 0.5, minX, maxX);
    const midY = clamp(cy - t1.ty * stepLen * 0.5, horizonY - 40, maxY);
    const t2 = sampleTangent(midX, midY);

    cx -= t2.tx * stepLen;
    cy -= t2.ty * stepLen;

    const uNorm = -k / halfSegs;
    const waveOff = Math.sin(uNorm * Math.PI * rippleFreq - phaseBase) * rippleAmp * (1 - Math.abs(uNorm) * 0.22);
    const nx = -t2.ty;
    const ny = t2.tx;

    const px = clamp(cx + nx * waveOff, minX, maxX);
    const minYAtX = Math.min(maxY, sampleSwampMeshHorizonY(mesh, px) + 8.0);
    const py = clamp(cy + ny * waveOff, minYAtX, maxY);

    outX[halfSegs - k] = px;
    outY[halfSegs - k] = py;
  }

  // Compute exact geometric unit direction from tail (index 0) to head (index count - 1)
  const dx = outX[count - 1] - outX[0];
  const dy = outY[count - 1] - outY[0];
  const dist = Math.hypot(dx, dy);

  if (dist < 1e-4) {
    return {
      count,
      meanDirX: 1,
      meanDirY: 0,
      alignStrength,
    };
  }

  return {
    count,
    meanDirX: dx / dist,
    meanDirY: dy / dist,
    alignStrength,
  };
}

/**
 * Computes the 2D orientation and gentle liquid stretch for a drifting surface fleck
 * driven by the instantaneous 2D mesh flow velocity (flowVx, flowVy).
 */
export function evaluateFleckPose2D(flowVx: number, flowVy: number): FleckPose2D {
  const speed = Math.hypot(flowVx, flowVy);
  if (speed < 4) {
    return { dirX: 1, dirY: 0, stretch: 1 };
  }
  const align = smoothstep(4, 34, speed);
  const fx = flowVx / speed;
  const fy = flowVy / speed;
  const bx = (1 - align) * 1.0 + align * fx;
  const by = align * fy;
  const len = Math.hypot(bx, by);
  const dirX = len > 0.05 ? bx / len : fx;
  const dirY = len > 0.05 ? by / len : fy;
  const stretch = 1 + smoothstep(6, 120, speed) * 0.62;
  return { dirX, dirY, stretch };
}
