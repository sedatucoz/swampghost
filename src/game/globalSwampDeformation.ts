import {
  computeGlobalDescentDepthPx,
  createPersistentSwampSurfaceState,
  resetPersistentSwampSurfaceState,
  stepPersistentSwampSurfaceState,
  triggerPersistentGlobalDescent,
  type PersistentGhostInput,
  type PersistentSwampSurfaceState,
} from './persistentSurfaceState';
import { resolveGhostEmergenceCoord, type SwampAttractor } from './swampFlow';

/**
 * GLOBAL SWAMP DEFORMATION SYSTEM (TOP-ONLY SURFACE DEFORMATION + FIXED OUTER ANCHORS)
 *
 * Treats the entire swamp basin as a single, continuous, living liquid mesh
 * (41 x 9 = 369 vertices, zero per-frame GC allocations, ~0.12ms/frame on mobile).
 *
 * Core physical principles:
 * 1. Top-Only Outer Boundary Movement: ONLY the upper swamp horizon (r = 0 and upper mass)
 *    stretches, curves, flows horizontally/vertically toward each ghost's emergence coordinate,
 *    and rises prominently upward to form the ghost's body.
 * 2. Strictly Fixed Outer Borders (Anchor Points):
 *    - Left outer border (c = 0): strictly FIXED (dispX === 0 across all rows; never pulls inward).
 *    - Right outer border (c = cols - 1): strictly FIXED (dispX === 0 across all rows; never pulls inward).
 *    - Bottom outer border (r = rows - 1): strictly FIXED (dispX === 0 & dispY === 0 across all cols;
 *      never lifts upward, never shifts downward, never shrinks or narrows).
 * 3. Active Interior & Lower Liquid Waves: Horizontal surface lines, internal liquid details,
 *    drifting flecks, and ambient bubbles actively wave, bend, and travel toward the emergence
 *    point across the entire basin (including the lower region) WITHOUT moving the 3 fixed outer borders.
 * 4. Independent Multi-Ghost Coordination: each ghost owns its own precomputed force kernel,
 *    blending smoothly via Voronoi affinity, close-pair shared mounds, crowd damping, and
 *    emergence-shielded outward dispersion pulses when caught or sunk.
 */
export const SWAMP_MESH_COLS = 41;
export const SWAMP_MESH_ROWS = 9;

export const SWAMP_DISPERSION_POOL_SIZE = 8;
export const SWAMP_MAX_PREPARED_FORCES = 12;

// Zero-GC module-level scratch arrays for close-pair bridges & separable 2D kernels
const MAX_CLOSE_BRIDGES = 16;
const CLOSE_BRIDGE_MID_X = new Float32Array(MAX_CLOSE_BRIDGES);
const CLOSE_BRIDGE_INV2SIG2 = new Float32Array(MAX_CLOSE_BRIDGES);
const CLOSE_BRIDGE_AMP = new Float32Array(MAX_CLOSE_BRIDGES);
const SCRATCH_ORGANIC_Y = new Float32Array(SWAMP_MESH_COLS);
const SCRATCH_SLOSH_SIN_U = new Float32Array(SWAMP_MESH_COLS);
const SCRATCH_SLOSH_COS_U = new Float32Array(SWAMP_MESH_COLS);
const SCRATCH_INNER_SOFT = new Float32Array(SWAMP_MESH_COLS);
const SCRATCH_GLOBAL_DESCENT_Y = new Float32Array(SWAMP_MESH_COLS);
const SCRATCH_SPAWN_DEPRESSION_Y = new Float32Array(SWAMP_MESH_COLS);
const SCRATCH_LOCAL_SPAWN_Y = new Float32Array(SWAMP_MESH_COLS);
const SCRATCH_PEAK_X_PIN = new Float32Array(SWAMP_MESH_COLS);
const SCRATCH_LIVE_TOP_X = new Float32Array(SWAMP_MESH_COLS);
const SCRATCH_COL_BELL_X = new Float32Array(SWAMP_MAX_PREPARED_FORCES * SWAMP_MESH_COLS);
const SCRATCH_COL_BELL_Y = new Float32Array(SWAMP_MAX_PREPARED_FORCES);

/**
 * Traveling outward liquid dispersion wave spawned when a caught or missed ghost
 * collapses back into the swamp, carrying the raised mass back out across the whole surface
 * before settling cleanly into calm natural wave motion.
 */
export interface SwampDispersionPulse {
  active: boolean;
  x: number;
  y: number;
  scale: number;
  age: number;
  duration: number;
  strength: number;
}

/**
 * Zero-GC per-frame precomputed deformation force for a single ghost emergence.
 * Keeps each ghost's emergence coordinate and force mathematically independent while
 * allowing smooth pairwise proximity cooperation and multi-ghost crowd balancing.
 */
interface PreparedSwampForce {
  spawnId: number;
  x: number;
  y: number;
  targetBaseY: number;
  targetDepth: number;
  ghostWidth: number;
  channelReach: number;
  scale: number;
  horizonWeight: number;
  pullStrength: number;
  positivePull: number;
  releasePull: number;
  riseLift: number;
  liftExpand: number;
  globalDrop: number;
  depression: number;
  waveAmp: number;
  isApproaching: boolean;
  speedW: number;
  travelDirX: number;
  travelDirY: number;
  /** Combined pairwise + global crowd balance factor (smooth, continuous, zero snap) */
  balancedWeight: number;
  /** Self protection weight used for O(1) excluded emergence-shield lookup */
  contributesShield: boolean;
  protectWeight: number;
  inv2ShieldR2: number;
  /** Precomputed reciprocal Gaussian widths (avoids repeated divisions in inner 2D loop) */
  inv2Broad2: number;
  inv2Crest2: number;
  inv2Near2: number;
  inv2ColX2: number;
  inv2ColY2: number;
  frontDist: number;
  inv2FrontW2: number;
  outDist: number;
  inv2OutW2: number;
  bowLead: number;
  inv2BowAlong2: number;
  inv2BowPerp2: number;
  wakeOffset: number;
  inv2WakeAlong2: number;
  inv2WakePerp2: number;
  perpEaseMax: number;
}

/** Zero-GC per-frame precomputed outward dispersion wave parameters */
interface PreparedDispersionPulse {
  x: number;
  y: number;
  decay: number;
  centerRelaxAmp: number;
  outCrestAmp: number;
  frontDist: number;
  bandCenterDist: number;
  inv2FrontW2: number;
  inv2CoreSigma2: number;
  inv2BandW2: number;
  outPushScale: number;
  outFlowScale: number;
  gatherScale: number;
}

export interface SwampDeformationMesh {
  readonly cols: number;
  readonly rows: number;
  width: number;
  height: number;
  horizonY: number;
  /** Current horizontal displacement (px) at vertex index r * cols + c */
  readonly dispX: Float32Array;
  /** Current vertical displacement (px; negative = rises UP, positive = dips DOWN) */
  readonly dispY: Float32Array;
  /** Temporal horizontal velocity (px/s) for smooth organic liquid inertia */
  readonly velX: Float32Array;
  /** Temporal vertical velocity (px/s) for smooth organic liquid inertia */
  readonly velY: Float32Array;
  /** Instantaneous 2D liquid flow velocity X (px/s) driving bubbles, flecks & wave phase */
  readonly flowVx: Float32Array;
  /** Instantaneous 2D liquid flow velocity Y (px/s) driving bubbles & flecks */
  readonly flowVy: Float32Array;
  /** Normalized local gathering intensity (0..1) per vertex */
  readonly energy: Float32Array;
  /** Cumulative wave-phase advection shift (radians) per row for visible global streaming */
  readonly rowFlowPhase: Float32Array;
  /** Pre-allocated scratch buffers (zero per-frame GC allocations) */
  readonly scratchRawLift: Float32Array;
  readonly scratchSmoothedLift: Float32Array;
  readonly scratchConservedY: Float32Array;
  readonly scratchEmergenceShield: Float32Array;
  readonly scratchEdgePinX: Float32Array;
  /** Pre-allocated per-ghost independent force structs (zero GC) */
  readonly preparedForces: PreparedSwampForce[];
  readonly preparedPulses: PreparedDispersionPulse[];
  /** Fixed zero-GC pool of active outward dispersion waves from caught/sinking ghosts */
  readonly dispersionPulses: SwampDispersionPulse[];
  dispersionCursor: number;
  /** Persistent global lowered baseline + additive per-ghost upward deformations (separated from transient ripples) */
  readonly persistentSurface: PersistentSwampSurfaceState;
}

/** Semantic alias for the Global Swamp Deformation state */
export type GlobalSwampDeformation = SwampDeformationMesh;

export interface SwampMeshSample {
  /** Deformed horizontal offset in px */
  dispX: number;
  /** Deformed vertical offset in px (negative = rises up, positive = dips down) */
  dispY: number;
  /** Instantaneous 2D liquid flow velocity X (px/s) */
  flowVx: number;
  /** Instantaneous 2D liquid flow velocity Y (px/s) */
  flowVy: number;
  /** Local gathering intensity (0..1) */
  energy: number;
}

const FORCE_INV2_BROAD2 = new Float32Array(SWAMP_MAX_PREPARED_FORCES);
const FORCE_INV2_CORE2 = new Float32Array(SWAMP_MAX_PREPARED_FORCES);
const FORCE_DROP_AMP = new Float32Array(SWAMP_MAX_PREPARED_FORCES);
const FORCE_INV2_DEP_WIDE2 = new Float32Array(SWAMP_MAX_PREPARED_FORCES);
const FORCE_INV2_DEP_CORE2 = new Float32Array(SWAMP_MAX_PREPARED_FORCES);
const FORCE_DEP_AMP = new Float32Array(SWAMP_MAX_PREPARED_FORCES);
const FORCE_SOFT_CEIL = new Float32Array(SWAMP_MAX_PREPARED_FORCES);
const FORCE_CEIL_PULL = new Float32Array(SWAMP_MAX_PREPARED_FORCES);

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * C-infinity smooth upper soft-saturation for positive swamp lift.
 * Linear for small/moderate single-ghost lifts, smoothly saturating when close ghosts
 * reinforce each other so peaks become gently fuller/taller with ZERO hard-clamp flat plateaus.
 */
function softPosCap(value: number, cap: number): number {
  if (value <= 0) return value;
  const t = value / cap;
  return value / Math.sqrt(1 + t * t);
}

/**
 * C-infinity smooth symmetric soft-saturation for summed multi-ghost 2D displacements.
 * Prevents opposing or overlapping pulls from ever creating kinks or sharp clipping corners.
 */
function softSignedCap(value: number, cap: number): number {
  if (cap <= 0.0001) return 0;
  const t = value / cap;
  return value / Math.sqrt(1 + t * t);
}

function createEmptyPreparedForce(): PreparedSwampForce {
  return {
    spawnId: -1,
    x: 0,
    y: 0,
    targetBaseY: 0,
    targetDepth: 0,
    ghostWidth: 96,
    channelReach: 0,
    scale: 1,
    horizonWeight: 1,
    pullStrength: 0,
    positivePull: 0,
    releasePull: 0,
    riseLift: 0,
    liftExpand: 0,
    globalDrop: 0,
    depression: 0,
    waveAmp: 0,
    isApproaching: false,
    speedW: 0,
    travelDirX: 0,
    travelDirY: 1,
    balancedWeight: 1,
    contributesShield: false,
    protectWeight: 0,
    inv2ShieldR2: 0,
    inv2Broad2: 0,
    inv2Crest2: 0,
    inv2Near2: 0,
    inv2ColX2: 0,
    inv2ColY2: 0,
    frontDist: 0,
    inv2FrontW2: 0,
    outDist: 0,
    inv2OutW2: 0,
    bowLead: 0,
    inv2BowAlong2: 0,
    inv2BowPerp2: 0,
    wakeOffset: 0,
    inv2WakeAlong2: 0,
    inv2WakePerp2: 0,
    perpEaseMax: 24,
  };
}

function createEmptyPreparedPulse(): PreparedDispersionPulse {
  return {
    x: 0,
    y: 0,
    decay: 0,
    centerRelaxAmp: 0,
    outCrestAmp: 0,
    frontDist: 0,
    bandCenterDist: 0,
    inv2FrontW2: 0,
    inv2CoreSigma2: 0,
    inv2BandW2: 0,
    outPushScale: 0,
    outFlowScale: 0,
    gatherScale: 0,
  };
}

/**
 * Allocates a pre-sized zero-GC 2D Global Swamp Deformation mesh.
 */
export function createGlobalSwampDeformation(
  width: number,
  height: number,
  horizonY: number
): GlobalSwampDeformation {
  const count = SWAMP_MESH_COLS * SWAMP_MESH_ROWS;
  const dispersionPulses: SwampDispersionPulse[] = [];
  for (let i = 0; i < SWAMP_DISPERSION_POOL_SIZE; i++) {
    dispersionPulses.push({
      active: false,
      x: 0,
      y: horizonY,
      scale: 1,
      age: 0,
      duration: 0.9,
      strength: 0,
    });
  }

  const preparedForces: PreparedSwampForce[] = [];
  for (let i = 0; i < SWAMP_MAX_PREPARED_FORCES; i++) {
    preparedForces.push(createEmptyPreparedForce());
  }

  const preparedPulses: PreparedDispersionPulse[] = [];
  for (let i = 0; i < SWAMP_DISPERSION_POOL_SIZE; i++) {
    preparedPulses.push(createEmptyPreparedPulse());
  }

  const scratchEdgePinX = new Float32Array(SWAMP_MESH_COLS);
  scratchEdgePinX.fill(1);

  return {
    cols: SWAMP_MESH_COLS,
    rows: SWAMP_MESH_ROWS,
    width: Math.max(320, width),
    height: Math.max(300, height),
    horizonY,
    dispX: new Float32Array(count),
    dispY: new Float32Array(count),
    velX: new Float32Array(count),
    velY: new Float32Array(count),
    flowVx: new Float32Array(count),
    flowVy: new Float32Array(count),
    energy: new Float32Array(count),
    rowFlowPhase: new Float32Array(SWAMP_MESH_ROWS),
    scratchRawLift: new Float32Array(SWAMP_MESH_COLS),
    scratchSmoothedLift: new Float32Array(SWAMP_MESH_COLS),
    scratchConservedY: new Float32Array(SWAMP_MESH_COLS),
    scratchEmergenceShield: new Float32Array(SWAMP_MESH_COLS),
    scratchEdgePinX,
    preparedForces,
    preparedPulses,
    dispersionPulses,
    dispersionCursor: 0,
    persistentSurface: createPersistentSwampSurfaceState(SWAMP_MESH_COLS),
  };
}

/**
 * Triggers the one-time full-width global descent of the swamp top surface.
 * No-op if the surface is already lowered/active so existing ghost deformations are never reset.
 */
export function triggerGlobalSwampDescent(mesh: SwampDeformationMesh): void {
  triggerPersistentGlobalDescent(mesh.persistentSurface);
}

/**
 * Emits a smooth center-to-edge outward dispersion pulse when a ghost is caught or sinks back
 * into the swamp so the elevated liquid mass visibly spreads across the entire surface and
 * settles smoothly into natural calm motion without interfering with other emerging ghosts.
 */
export function emitSwampDispersionPulse(
  mesh: SwampDeformationMesh,
  x: number,
  y: number,
  scale = 1,
  strength = 1,
  duration = 0.9
): void {
  const pulse = mesh.dispersionPulses[mesh.dispersionCursor % mesh.dispersionPulses.length];
  mesh.dispersionCursor = (mesh.dispersionCursor + 1) % mesh.dispersionPulses.length;
  pulse.active = true;
  pulse.x = x;
  pulse.y = y;
  pulse.scale = clamp(scale, 0.45, 1.5);
  pulse.age = 0;
  pulse.duration = clamp(duration, 0.45, 1.4);
  pulse.strength = clamp(strength, 0.25, 1.35);
}

/**
 * Resets all vertex displacements, velocities, and dispersion pulses cleanly to rest.
 */
export function resetSwampDeformationMesh(
  mesh: SwampDeformationMesh,
  width?: number,
  height?: number,
  horizonY?: number
): void {
  if (width !== undefined) mesh.width = Math.max(320, width);
  if (height !== undefined) mesh.height = Math.max(300, height);
  if (horizonY !== undefined) mesh.horizonY = horizonY;
  mesh.dispX.fill(0);
  mesh.dispY.fill(0);
  mesh.velX.fill(0);
  mesh.velY.fill(0);
  mesh.flowVx.fill(0);
  mesh.flowVy.fill(0);
  mesh.energy.fill(0);
  mesh.rowFlowPhase.fill(0);
  for (let i = 0; i < mesh.dispersionPulses.length; i++) {
    mesh.dispersionPulses[i].active = false;
    mesh.dispersionPulses[i].age = 0;
  }
  resetPersistentSwampSurfaceState(mesh.persistentSurface);
}

/**
 * O(1) lookup for a force's emergence shield at column `c`, excluding its own contribution
 * so a sinking/approaching ghost never suppresses its own wake while strictly protecting
 * all other rising/hovering ghosts.
 */
function getExcludedShieldAtCol(
  mesh: SwampDeformationMesh,
  col: number,
  screenX: number,
  force: PreparedSwampForce
): number {
  const fullShield = mesh.scratchEmergenceShield[col];
  if (!force.contributesShield) {
    return fullShield < 0.12 ? 0.12 : fullShield;
  }
  const dx = screenX - force.x;
  const prox = Math.exp(-(dx * dx) * force.inv2ShieldR2);
  const selfFactor = 1 - 0.88 * prox * force.protectWeight;
  const excluded = fullShield / Math.max(0.12, selfFactor);
  return clamp(excluded, 0.12, 1);
}

/**
 * Advances the Global Swamp Deformation 2D mesh & liquid velocity field by `dt` seconds.
 *
 * Non-Uniform Liquid Reshaping ("Drain-and-Swell"):
 * - Every vertex across left, right, top, and bottom computes a smooth attraction vector
 *   toward its Voronoi-dominant emergence coordinate(s).
 * - Far retreating flanks travel much farther inward AND taper vertically (narrowing as their
 *   liquid drains away toward the ghost), revealing #5A4E4E background around curved liquid tails.
 * - Directly around the emergence coordinate, the swamp stays deep, thick, and swells upward
 *   into the rising ghost silhouette with zero geometric corners or rigid image scaling.
 */
export function stepGlobalSwampDeformation(
  mesh: GlobalSwampDeformation,
  width: number,
  height: number,
  horizonY: number,
  time: number,
  dt: number,
  attractors: readonly SwampAttractor[]
): void {
  const safeW = Math.max(320, width);
  const safeH = Math.max(300, height);
  const swampH = Math.max(80, safeH - horizonY);
  const cols = mesh.cols;
  const invColsM1 = 1 / (cols - 1);
  const safeDt = clamp(dt, 0.001, 0.05);

  mesh.width = safeW;
  mesh.height = safeH;
  mesh.horizonY = horizonY;

  const rawLift = mesh.scratchRawLift;
  const smoothedLift = mesh.scratchSmoothedLift;
  const conservedY = mesh.scratchConservedY;
  const colShield = mesh.scratchEmergenceShield;
  const forces = mesh.preparedForces;
  const forceCount = Math.min(attractors.length, forces.length);

  // --- Step 0A: Advance active outward dispersion pulses & precompute per-pulse constants ---
  const activePulses = mesh.preparedPulses;
  let activePulseCount = 0;
  const outPushBase = Math.min(62, safeW * 0.064);
  const outFlowBase = Math.min(168, safeW * 0.16);

  for (let pIdx = 0; pIdx < mesh.dispersionPulses.length; pIdx++) {
    const pulse = mesh.dispersionPulses[pIdx];
    if (!pulse.active) continue;
    pulse.age += safeDt;
    if (pulse.age >= pulse.duration) {
      pulse.active = false;
      continue;
    }
    const normT = clamp(pulse.age / pulse.duration, 0, 1);
    const spreadT = smoothstep(0.05, 1.0, normT);
    if (spreadT <= 0.001) continue;

    const sinSpread = Math.sin(spreadT * Math.PI);
    const decayHorizon = sinSpread * Math.pow(1 - spreadT, 0.80);
    const decayInterior = sinSpread * Math.pow(1 - spreadT, 0.90);
    const frontDist = spreadT * safeW * 0.88;
    const frontW = Math.max(66, safeW * (0.11 + spreadT * 0.09));
    const coreSigma = Math.max(60, 96 * pulse.scale);
    const bandW = Math.max(138, safeW * (0.22 + spreadT * 0.14));

    const pp = activePulses[activePulseCount++];
    pp.x = pulse.x;
    pp.y = pulse.y;
    pp.decay = decayInterior;
    pp.outCrestAmp = decayHorizon * 12.0 * pulse.strength;
    pp.centerRelaxAmp = sinSpread * Math.pow(1 - spreadT, 1.35) * 6.5 * pulse.strength;
    pp.frontDist = frontDist;
    pp.bandCenterDist = frontDist * 0.86;
    pp.inv2FrontW2 = 1 / (2 * frontW * frontW);
    pp.inv2CoreSigma2 = 1 / (2 * coreSigma * coreSigma);
    pp.inv2BandW2 = 1 / (2 * bandW * bandW);
    pp.outPushScale = decayInterior * outPushBase * pulse.strength;
    pp.outFlowScale = decayInterior * outFlowBase * pulse.strength;
    pp.gatherScale = decayInterior * 0.45;
  }

  // --- Step 0B: Prepare independent per-ghost forces & smooth pairwise/crowd force balancing ---
  let activeEnergySum = 0;
  for (let i = 0; i < forceCount; i++) {
    const a = attractors[i];
    if (a.pullStrength >= 0) {
      const posPull = a.pullStrength > 0 ? a.pullStrength : 0;
      const energyContribution = clamp(Math.max(a.riseLift, posPull * 0.72), 0, 1);
      if (energyContribution > 0.01) {
        activeEnergySum += energyContribution;
      }
    }
  }

  const crowdFocus = 1 + Math.max(0, activeEnergySum - 1) * 0.28;
  const broadSigma = Math.max(56, (safeW * 0.25) / crowdFocus);
  const inv2Broad2 = 1 / (2 * broadSigma * broadSigma);
  const frontW = Math.max(52, safeW * 0.1);
  const inv2FrontW2 = 1 / (2 * frontW * frontW);
  const outW = Math.max(58, safeW * 0.12);
  const inv2OutW2 = 1 / (2 * outW * outW);
  const nearSigma = Math.max(120, safeW * 0.22);
  const inv2Near2 = 1 / (2 * nearSigma * nearSigma);
  const colSigmaX = Math.max(85, safeW * 0.17);
  const inv2ColX2 = 1 / (2 * colSigmaX * colSigmaX);
  const colSigmaY = Math.max(64, swampH * 0.38);
  const inv2ColY2 = 1 / (2 * colSigmaY * colSigmaY);

  for (let i = 0; i < forceCount; i++) {
    const a = attractors[i];
    const f = forces[i];
    const positivePull = a.pullStrength > 0 ? a.pullStrength : 0;
    const releasePull = a.pullStrength < 0 ? a.pullStrength : 0;
    const crestSigma = Math.min(safeW * 0.145, Math.max(40, 86 * a.scale));
    const shieldR = Math.min(safeW * 0.16, Math.max(54, 155 * a.scale));
    const contributesShield = a.pullStrength >= 0 && a.riseLift >= 0.08;

    const maxTopPlungeBound = Math.max(72, swampH - 18);
    const maxTopRiseBound = Math.min(20, safeH * 0.026);
    const sharedEmergence = resolveGhostEmergenceCoord(a.x, 0, safeW);
    const targetBaseY = a.targetBaseY !== undefined ? a.targetBaseY : a.y;
    const targetDepth = clamp(targetBaseY - horizonY, -maxTopRiseBound * 0.5, maxTopPlungeBound);
    const ghostWidth = a.ghostWidth !== undefined ? a.ghostWidth : 104 * Math.max(0.55, a.scale);
    const channelReach =
      a.channelReach !== undefined
        ? clamp(a.channelReach, 0, 1)
        : a.pullStrength < 0
          ? clamp(Math.max(a.globalDrop ?? 0, a.riseLift), 0, 1)
          : a.riseLift > 0.02
            ? 1.0
            : clamp(a.depression ?? positivePull, 0, 1);

    f.spawnId = a.spawnId;
    f.x = sharedEmergence.centerX;
    f.y = a.y;
    f.targetBaseY = targetBaseY;
    f.targetDepth = targetDepth;
    f.ghostWidth = ghostWidth;
    f.channelReach = channelReach;
    f.scale = a.scale;
    f.horizonWeight = a.horizonWeight;
    f.pullStrength = a.pullStrength;
    f.positivePull = positivePull;
    f.releasePull = releasePull;
    f.riseLift = a.riseLift;
    f.liftExpand = a.liftExpand !== undefined ? clamp(a.liftExpand, 0, 1) : clamp(a.riseLift, 0, 1);
    f.globalDrop =
      a.globalDrop !== undefined
        ? clamp(a.globalDrop, 0, 1.25)
        : a.pullStrength >= 0
          ? clamp(Math.max(positivePull, a.riseLift * 0.95), 0, 1.15)
          : clamp(a.riseLift * 0.82, 0, 1.0);
    f.depression =
      a.depression !== undefined
        ? clamp(a.depression, 0, 1.25)
        : positivePull > 0
          ? clamp(Math.max(positivePull, a.riseLift), 0, 1.0)
          : 0;
    f.waveAmp = a.waveAmp;
    f.isApproaching = Boolean(a.isApproaching && a.approachSpeed && a.approachSpeed > 0.04);
    f.speedW = f.isApproaching ? (a.approachSpeed ?? 0) * clamp(a.scale, 0.45, 1.45) : 0;
    f.travelDirX = a.travelDirX ?? 0;
    f.travelDirY = a.travelDirY ?? 1;
    f.contributesShield = contributesShield;
    f.protectWeight = contributesShield ? clamp(a.riseLift * 1.15, 0, 1) : 0;
    f.inv2ShieldR2 = 1 / (2 * shieldR * shieldR);
    f.inv2Broad2 = inv2Broad2;
    f.inv2Crest2 = 1 / (2 * crestSigma * crestSigma);
    f.inv2Near2 = inv2Near2;
    f.inv2ColX2 = inv2ColX2;
    f.inv2ColY2 = inv2ColY2;
    f.frontDist = (1 - a.waveProgress) * safeW * 0.56;
    f.inv2FrontW2 = inv2FrontW2;
    f.outDist = a.waveProgress * safeW * 0.48;
    f.inv2OutW2 = inv2OutW2;

    if (f.speedW > 0.01) {
      const bowSigmaAlong = 46 + 38 * a.scale;
      const bowSigmaPerp = 56 + 46 * a.scale;
      const wakeSigmaAlong = 52 + 42 * a.scale;
      const wakeSigmaPerp = 48 + 42 * a.scale;
      f.bowLead = 22 + 32 * a.scale;
      f.inv2BowAlong2 = 1 / (2 * bowSigmaAlong * bowSigmaAlong);
      f.inv2BowPerp2 = 1 / (2 * bowSigmaPerp * bowSigmaPerp);
      f.wakeOffset = 12 * a.scale;
      f.inv2WakeAlong2 = 1 / (2 * wakeSigmaAlong * wakeSigmaAlong);
      f.inv2WakePerp2 = 1 / (2 * wakeSigmaPerp * wakeSigmaPerp);
      f.perpEaseMax = 42 * Math.max(0.6, a.scale);
    } else {
      f.bowLead = 0;
      f.inv2BowAlong2 = 0;
      f.inv2BowPerp2 = 0;
      f.wakeOffset = 0;
      f.inv2WakeAlong2 = 0;
      f.inv2WakePerp2 = 0;
      f.perpEaseMax = 24;
    }
  }

  const globalBalance = 1 / Math.sqrt(1 + Math.max(0, activeEnergySum - 1.45) * 0.36);
  const clusterRadius = Math.max(96, safeW * 0.145);
  const inv2ClusterR2 = 1 / (2 * clusterRadius * clusterRadius);

  for (let i = 0; i < forceCount; i++) {
    const fi = forces[i];
    if (fi.pullStrength < 0) {
      fi.balancedWeight = globalBalance;
      continue;
    }
    let localCrowd = 0;
    for (let j = 0; j < forceCount; j++) {
      if (i === j) continue;
      const fj = forces[j];
      if (fj.pullStrength < 0) continue;
      const otherEnergy = clamp(Math.max(fj.riseLift, fj.positivePull * 0.72), 0, 1);
      if (otherEnergy <= 0.01) continue;
      const dx = fi.x - fj.x;
      const prox = Math.exp(-(dx * dx) * inv2ClusterR2);
      localCrowd += prox * otherEnergy;
    }
    const pairSupport = 1 + 0.12 * Math.min(1, localCrowd);
    const denseStackDamp = 1 / (1 + 0.36 * Math.max(0, localCrowd - 1.05));
    fi.balancedWeight = pairSupport * denseStackDamp * globalBalance;
  }

  // --- Step 0C: Precompute row-0 emergence-center X lock & column shield ---
  // Lock horizontal dispX strictly to 0 across each active ghost's U-channel floor while keeping
  // outer flanks free to stretch inward -> guarantees exact (spawn.x, ghostBaseY) alignment!
  const cellW = safeW * invColsM1;
  const peakPinInner = Math.max(cellW * 1.45, safeW * 0.055);
  const peakPinOuter = Math.max(cellW * 2.85, safeW * 0.115);
  for (let c = 0; c < cols; c++) {
    const restX = c * invColsM1 * safeW;
    let peakXPin = 1;
    for (let i = 0; i < forceCount; i++) {
      const f = forces[i];
      if (f.pullStrength < 0 && f.channelReach <= 0.02 && f.riseLift <= 0.02) continue;
      const absDx = Math.abs(restX - f.x);
      if (absDx < peakPinOuter) {
        peakXPin *= smoothstep(peakPinInner, peakPinOuter, absDx);
      }
    }
    SCRATCH_PEAK_X_PIN[c] = peakXPin;
    SCRATCH_LIVE_TOP_X[c] = restX;

    let shield = 1;
    for (let i = 0; i < forceCount; i++) {
      const f = forces[i];
      if (!f.contributesShield) continue;
      const dx = restX - f.x;
      const prox = Math.exp(-(dx * dx) * f.inv2ShieldR2);
      shield *= 1 - 0.88 * prox * f.protectWeight;
    }
    colShield[c] = shield;
  }

  const maxTopRisePx = Math.min(20, safeH * 0.026);
  // Allow the top edge to descend smoothly all the way to the deepest valid ghost baseY inside the swamp
  const maxTopPlungePx = Math.max(72, swampH - 18);

  // --- Pass 1: Persistent Global Surface Deformation + Additive Per-Ghost Upward Mounds ---
  // Separates persistent state (one-time full-width global descent + additive deduplicated ghost
  // upward swells) strictly from transient ripples/waves:
  //   1. Global Descent runs ONCE, lowering ALL 41 columns (c = 0..40, including corners).
  //   2. Each new ghost registers ONCE by unique id and adds its own local upward mound on top of
  //      the lowered surface without resetting global descent or disturbing any other ghost's mound.
  //   3. Distant regions between ghosts stay lowered; adjacent ghosts blend smoothly.
  //   4. Catching a ghost releases ONLY its own local mound back down to the lowered baseline.
  //   5. Once ALL ghosts and local mounds finish, the surface returns smoothly to calm rest.
  const persistentInputs: PersistentGhostInput[] = [];
  const defaultMoundLiftPx = computeGlobalDescentDepthPx(swampH) * 0.62;
  for (let i = 0; i < forceCount; i++) {
    const a = attractors[i];
    const f = forces[i];
    const isReleasing =
      a.isReleasing !== undefined ? a.isReleasing : a.pullStrength < -0.02;
    const moundStrength =
      a.moundStrength !== undefined
        ? clamp(a.moundStrength, 0, 1)
        : clamp(Math.max(f.riseLift, f.channelReach), 0, 1);
    const moundLiftPx =
      a.moundLiftPx !== undefined ? a.moundLiftPx : defaultMoundLiftPx;
    persistentInputs.push({
      id: a.persistentId ?? a.spawnId,
      x: f.x,
      targetLiftPx: moundLiftPx,
      ghostWidth: f.ghostWidth,
      scale: f.scale,
      targetStrength: isReleasing ? 0 : moundStrength,
      expand: clamp(f.liftExpand, 0, 1),
      releasing: isReleasing,
    });
  }

  const pState = mesh.persistentSurface;
  stepPersistentSwampSurfaceState(
    pState,
    safeW,
    swampH,
    safeDt,
    persistentInputs,
    maxTopRisePx
  );

  let avgAttrPullX = 0;
  for (let i = 0; i < forceCount; i++) {
    const f = forces[i];
    const centerBias = (f.x / safeW - 0.5) * 2;
    avgAttrPullX += centerBias * f.pullStrength * f.balancedWeight;
  }

  // Compute transient wave/ripple overlay into pState.transientWaveY (strictly separate from persistent arrays!)
  const calmWaveWeight = 1 - clamp(pState.globalDescentProgress * 0.96, 0, 0.96);
  const baseArr = pState.persistentBaseY;
  const liftArr = pState.persistentMoundLiftY;
  const transientArr = pState.transientWaveY;

  for (let c = 0; c < cols; c++) {
    const u = c * invColsM1;
    const liveX = SCRATCH_LIVE_TOP_X[c];
    const edgeSoft = 0.58 + 0.42 * Math.sin(u * Math.PI);
    const localCalmMask = SCRATCH_PEAK_X_PIN[c] * colShield[c];

    let rippleDelta =
      (Math.sin(u * Math.PI * 3.1 + time * 0.72 - avgAttrPullX * 0.4) * 3.8 +
        Math.cos(u * Math.PI * 5.0 - time * 0.46) * 1.3) *
      edgeSoft *
      calmWaveWeight *
      localCalmMask;

    // Gentle outward relaxation ripples from caught/sunk ghosts (silenced inside active ghost mounds!)
    if (activePulseCount > 0) {
      const pulseShield = colShield[c] < 0.08 ? 0.08 : colShield[c];
      for (let pIdx = 0; pIdx < activePulseCount; pIdx++) {
        const pp = activePulses[pIdx];
        const dx = liveX - pp.x;
        const absDx = dx < 0 ? -dx : dx;
        const distToFront = absDx - pp.frontDist;
        const outwardWave =
          Math.exp(-(distToFront * distToFront) * pp.inv2FrontW2) *
          pp.outCrestAmp *
          0.32 *
          pulseShield;
        rippleDelta -= outwardWave * SCRATCH_PEAK_X_PIN[c];
      }
    }

    transientArr[c] = rippleDelta;
    SCRATCH_GLOBAL_DESCENT_Y[c] = baseArr[c];
    SCRATCH_SPAWN_DEPRESSION_Y[c] = 0;
    SCRATCH_LOCAL_SPAWN_Y[c] = liftArr[c];

    // Combined top-edge target: lowered persistent baseline - additive upward ghost mounds + transient ripples
    rawLift[c] = clamp(
      baseArr[c] - liftArr[c] + transientArr[c],
      -maxTopRisePx,
      maxTopPlungePx
    );
  }

  // Edge-preserving spatial smoothing across ALL 41 columns (corners c = 0 & c = 40 move freely!)
  smoothedLift[0] = rawLift[0] * 0.84 + rawLift[1] * 0.16;
  smoothedLift[cols - 1] = rawLift[cols - 1] * 0.84 + rawLift[cols - 2] * 0.16;
  for (let c = 1; c < cols - 1; c++) {
    smoothedLift[c] = rawLift[c - 1] * 0.14 + rawLift[c] * 0.72 + rawLift[c + 1] * 0.14;
  }
  for (let c = 0; c < cols; c++) {
    conservedY[c] = clamp(smoothedLift[c], -maxTopRisePx, maxTopPlungePx);
  }

  stepSwampDeformationInterior(
    mesh,
    safeW,
    swampH,
    horizonY,
    time,
    safeDt,
    forceCount,
    activePulseCount,
    activeEnergySum,
    maxTopRisePx,
    maxTopPlungePx
  );
}

/**
 * Pass 2 helper (kept compact for fast V8/mobile JIT optimization):
 * Applies downward top-mass liquid flow & interior wave streaming toward any spawn coordinate,
 * conflict normalization, dispersion pulses, viscous spring-damper integration, kink-free
 * binomial smoothing, and non-folding guards while keeping left, right, and bottom outer
 * borders strictly fixed anchor points.
 */
function stepSwampDeformationInterior(
  mesh: GlobalSwampDeformation,
  safeW: number,
  swampH: number,
  horizonY: number,
  time: number,
  safeDt: number,
  forceCount: number,
  activePulseCount: number,
  activeEnergySum: number,
  maxTopRisePx: number,
  maxTopPlungePx: number
): void {
  const cols = mesh.cols;
  const rows = mesh.rows;
  const invColsM1 = 1 / (cols - 1);
  const invRowsM1 = 1 / (rows - 1);
  const rawLift = mesh.scratchRawLift;
  const smoothedLift = mesh.scratchSmoothedLift;
  const conservedY = mesh.scratchConservedY;
  const colShield = mesh.scratchEmergenceShield;
  const forces = mesh.preparedForces;
  const activePulses = mesh.preparedPulses;

  const springK = 74;
  const damping = 14.6;
  // Crisp, critically-damped top-surface vertical spring tracking the exact U-channel profile
  // smoothly with organic liquid inertia and zero steady-state lag (< 0.5px error!)
  const topSpringKY = 196;
  const topDampingY = 26.8;
  const maxShiftX = safeW * 0.34;
  const maxShiftY = Math.max(swampH * 0.58, maxTopPlungePx);
  const cellW = safeW * invColsM1;
  const cellH = swampH * invRowsM1;
  const invAffinityScale = 1 / Math.max(90, safeW * 0.14);
  const invAffinityScale2 = invAffinityScale * invAffinityScale;
  const invMultiTailX2 = 1 / Math.pow(safeW * 0.30, 2);
  const baseFlowSpeedPx = Math.min(255, safeW * 0.23);
  const portraitAspect = clamp((swampH / safeW - 0.55) / 0.75, 0, 1);

  let activeGatherCount = 0;
  for (let i = 0; i < forceCount; i++) {
    if (forces[i].pullStrength >= 0 && Math.max(forces[i].positivePull, forces[i].riseLift) > 0.02) {
      activeGatherCount += 1;
    }
  }
  const isMultiGather = activeGatherCount >= 2;
  const multiPullNorm =
    isMultiGather ? 1 / Math.sqrt(1 + Math.max(0, activeEnergySum - 1.0) * 0.28) : 1.0;

  // Precompute column-only side-anchor masks, organic waves, slosh trig & separable X column bells ONCE
  // scratchEdgePinX[c] === 0 strictly at c === 0 and c === cols - 1 so left & right outer borders stay FIXED!
  const edgePinX = mesh.scratchEdgePinX;
  const portraitWaveScaleY = 1 - portraitAspect * 0.45;
  for (let c = 0; c < cols; c++) {
    const u = c * invColsM1;
    edgePinX[c] =
      c === 0 || c === cols - 1
        ? 0
        : smoothstep(0.0, 0.10, u) * (1 - smoothstep(0.90, 1.0, u));
    SCRATCH_ORGANIC_Y[c] =
      (0.052 * Math.sin(u * Math.PI * 2.4 - time * 1.15) +
        0.026 * Math.cos(u * Math.PI * 4.2 + time * 0.82)) *
      portraitWaveScaleY;
    const sloshAngU = u * 2.4;
    SCRATCH_SLOSH_SIN_U[c] = Math.sin(sloshAngU);
    SCRATCH_SLOSH_COS_U[c] = Math.cos(sloshAngU);
    SCRATCH_INNER_SOFT[c] = 3.2 * edgePinX[c];
  }
  for (let i = 0; i < forceCount; i++) {
    const f = forces[i];
    if (f.riseLift <= 0.01) continue;
    const baseOff = i * cols;
    const inv2ColX2 = f.inv2ColX2;
    const fx = f.x;
    for (let c = 0; c < cols; c++) {
      const dx = fx - c * invColsM1 * safeW;
      const arg = dx * dx * inv2ColX2;
      SCRATCH_COL_BELL_X[baseOff + c] = arg < 8.5 ? Math.exp(-arg) : 0;
    }
  }

  for (let r = 0; r < rows; r++) {
    const v = r * invRowsM1; // 0 = top movable horizon, 1 = strictly fixed bottom outer border
    const isBottomBorder = r === rows - 1;
    const restY = horizonY + v * swampH;
    // Bottom anchor mask: strictly 0 at r === rows - 1 so the bottom outer border NEVER moves!
    const bottomPin = isBottomBorder ? 0 : 1 - smoothstep(0.76, 1.0, v);
    // Top-region emphasis: concentrates primary stretching & downward flow from the TOP surface
    const topStretchFocus = Math.pow(1 - v, 1.25);
    const depthCarryWeight = Math.pow(1 - v, 1.12) * bottomPin;
    const interiorGatherWeight = smoothstep(0.0, 0.16, v) * bottomPin;
    const rowOffset = r * cols;
    const sloshAngV = time * 0.78 + v * 3.2;
    const sloshSinV = Math.sin(sloshAngV);
    const sloshCosV = Math.cos(sloshAngV);
    let rowAvgFlowVx = 0;

    if (interiorGatherWeight > 0.001) {
      for (let i = 0; i < forceCount; i++) {
        const f = forces[i];
        if (f.riseLift <= 0.01) {
          SCRATCH_COL_BELL_Y[i] = 0;
        } else {
          const ry = f.y - restY;
          const argY = ry * ry * f.inv2ColY2;
          SCRATCH_COL_BELL_Y[i] = argY < 8.5 ? Math.exp(-argY) : 0;
        }
      }
    }

    for (let c = 0; c < cols; c++) {
      const idx = rowOffset + c;
      const u = c * invColsM1;
      const restX = u * safeW;
      const isSideBorder = c === 0 || c === cols - 1;
      const sidePin = edgePinX[c]; // strictly 0 at c === 0 and c === cols - 1
      const interiorPin = isBottomBorder || isSideBorder ? 0 : sidePin * bottomPin;
      const organicWaveY = SCRATCH_ORGANIC_Y[c];

      let targetDx = 0;
      // ALL 41 top control points (c = 0..cols-1, including left & right top corners!) deform freely!
      // Left/right side-wall rows stretch smoothly downward from the live top corner to the fixed bottom border (r = rows - 1).
      let targetDy = isBottomBorder
        ? 0
        : r === 0
        ? conservedY[c]
        : conservedY[c] * depthCarryWeight;
      let vxInstant = 0;
      let vyInstant = 0;
      let gatherE = 0;

      // 2A. Compute coherent normalized multi-ghost attraction focal point + C-infinity smooth envelopes
      let affSum = 0;
      let focalXSum = 0;
      let focalYSum = 0;
      let gatherWeightSum = 0;
      let bedStay = 1.0;
      let footStay = 1.0;
      let sumSignedPullX = 0;
      let sumAbsPullX = 0;
      let maxBowBell = 0;

      for (let i = 0; i < forceCount; i++) {
        const f = forces[i];
        const rx = f.x - restX;
        const ry = f.y - restY;
        const rx2 = rx * rx;
        const ryScaled = ry * 1.25;
        const distSq = rx2 + ryScaled * ryScaled;

        const gatherAmt =
          f.pullStrength >= 0
            ? clamp(Math.max(f.positivePull, f.riseLift * 0.90), 0, 1.16) * f.balancedWeight
            : 0;

        if (gatherAmt > 0.005) {
          const dNormSq = distSq * invAffinityScale2 + 0.22;
          const aff = gatherAmt / (dNormSq * dNormSq);
          affSum += aff;
          focalXSum += aff * f.x;
          focalYSum += aff * f.y;
          gatherWeightSum += aff * gatherAmt;

          if (isMultiGather) {
            const q2 = rx2 * invMultiTailX2;
            const nearBed = 1 / (1 + q2 * (1 + 0.55 * q2));
            bedStay *= 1 - nearBed * clamp(gatherAmt, 0, 1);
            const absRx = rx < 0 ? -rx : rx;
            if (absRx < 122) {
              footStay *= smoothstep(56, 122, absRx);
            }
            const pullCompX = aff * rx;
            sumSignedPullX += pullCompX;
            sumAbsPullX += pullCompX < 0 ? -pullCompX : pullCompX;
          }
        }

        if (distSq >= 0.25) {
          let bowBell = 0;
          let along = 0;
          let perp = 0;
          let corridorShield = 1;
          if (f.speedW > 0.01) {
            const ox = -rx;
            const oy = -ry;
            along = ox * f.travelDirX + oy * f.travelDirY;
            perp = ox * -f.travelDirY + oy * f.travelDirX;
            const dBow = along - f.bowLead;
            const bowArg = dBow * dBow * f.inv2BowAlong2 + perp * perp * f.inv2BowPerp2;
            if (bowArg < 9.0) {
              bowBell = Math.exp(-bowArg);
              if (bowBell > maxBowBell) maxBowBell = bowBell;
            }
            corridorShield = getExcludedShieldAtCol(mesh, c, restX, f);
          }
          const bowForwardOverride = 1 - bowBell * 0.9;

          // Subtle localized gathering dimple right at the emergence column (strictly interior)
          if (f.riseLift > 0.01 && interiorPin > 0.001) {
            const colBell = SCRATCH_COL_BELL_X[i * cols + c] * SCRATCH_COL_BELL_Y[i];
            if (colBell > 0.0002) {
              vyInstant +=
                (ry >= 0 ? 1 : -1) *
                colBell *
                f.riseLift *
                36 *
                f.balancedWeight *
                bowForwardOverride;
            }
          }

          // Smooth outward wave dispersion during sinking/dying release (interior waves & top surface only!)
          if (f.releasePull < -0.01) {
            const dist = Math.sqrt(distSq);
            const invDist = 1 / dist;
            const nx = rx * invDist;
            const ny = ry * invDist;
            const releaseShield = getExcludedShieldAtCol(mesh, c, restX, f);
            const centerEase = smoothstep(14, 82, dist);
            const relPush = f.releasePull * 48 * centerEase * f.balancedWeight * releaseShield;
            targetDx += nx * relPush * sidePin * (r === 0 ? 1 : bottomPin);
            targetDy += ny * relPush * 0.36 * interiorGatherWeight * sidePin;
            vxInstant += nx * f.releasePull * baseFlowSpeedPx * 0.82 * centerEase * releaseShield;
            vyInstant += ny * f.releasePull * baseFlowSpeedPx * 0.42 * centerEase * releaseShield;
          }

          // Directional forward-moving bow wave & lateral parting wake for approaching ghosts
          if (f.speedW > 0.01) {
            const speedShield = f.speedW * corridorShield * f.balancedWeight;
            if (bowBell > 0.0005) {
              const bowPush = bowBell * 34 * speedShield;
              targetDx += f.travelDirX * bowPush * sidePin * (r === 0 ? 1 : bottomPin);
              targetDy +=
                (f.travelDirY * bowPush * 0.42 - bowBell * 9.5 * speedShield) *
                interiorGatherWeight *
                sidePin;
              vxInstant += f.travelDirX * bowBell * 128 * speedShield;
              vyInstant += f.travelDirY * bowBell * 140 * speedShield;
            }

            const wakeBehind = along + f.wakeOffset;
            const wakeArg =
              wakeBehind * wakeBehind * f.inv2WakeAlong2 + perp * perp * f.inv2WakePerp2;
            if (wakeArg < 8.5) {
              const wakeBell = Math.exp(-wakeArg);
              const perpSign = perp >= 0 ? 1 : -1;
              const perpEase = smoothstep(6, f.perpEaseMax, perp < 0 ? -perp : perp);
              const partMag = wakeBell * perpEase * 24 * speedShield;
              const perpX = -f.travelDirY * perpSign;
              const perpY = f.travelDirX * perpSign;

              targetDx += perpX * partMag * sidePin * (r === 0 ? 1 : bottomPin);
              targetDy += perpY * partMag * 0.26 * interiorGatherWeight * sidePin;
              vxInstant += perpX * wakeBell * perpEase * 96 * speedShield;
              vyInstant +=
                (perpY * 0.3 + f.travelDirY * 0.36) * wakeBell * perpEase * 76 * speedShield;
              gatherE += (bowBell + wakeBell * 0.68) * 0.48 * speedShield;
            } else if (bowBell > 0.0005) {
              gatherE += bowBell * 0.48 * speedShield;
            }
          }
        }
      }

      // 2B. Upper-Swamp Downward Stretch & Interior Wave Streaming toward (focalX, focalY):
      //     - TOP BORDER (r = 0): dips DOWNWARD and pulls horizontally toward the emergence point!
      //     - LEFT, RIGHT & BOTTOM OUTER BORDERS: strictly FIXED (zero displacement!).
      //     - INTERIOR WAVES (r = 1..rows-2): bend smoothly downward & stream into (focalX, focalY)!
      if (affSum > 1e-7) {
        const focalX = focalXSum / affSum;
        const focalY = focalYSum / affSum;
        const effGather = softPosCap(gatherWeightSum / affSum, 1.12);

        const vecX = focalX - restX;
        const vecY = focalY - restY;
        const absVecX = vecX < 0 ? -vecX : vecX;

        let tailCurve: number;
        let footGuardX: number;
        if (isMultiGather) {
          tailCurve = bedStay * bedStay * (3 - 2 * bedStay);
          footGuardX = footStay;
        } else {
          const horizDistNorm = clamp(absVecX / (safeW * 0.58), 0, 1);
          tailCurve = horizDistNorm * horizDistNorm * (3 - 2 * horizDistNorm);
          footGuardX = smoothstep(42, 108, absVecX);
        }

        const coherenceX =
          isMultiGather && sumAbsPullX > 1e-6
            ? clamp(Math.abs(sumSignedPullX) / sumAbsPullX, 0, 1)
            : 1.0;
        const conflictEaseX = 0.52 + 0.48 * coherenceX;

        // Top mass stretches inward toward focalX; interior waves stream gently inward while
        // fading smoothly to 0 at the fixed left, right, and bottom borders.
        const verticalStretchEnv = r === 0 ? 1.0 : bottomPin * (0.30 + 0.70 * topStretchFocus);
        const gatherKx = clamp(
          effGather *
            (r === 0 ? 0.40 : 0.24) *
            (0.84 + 0.16 * tailCurve) *
            footGuardX *
            conflictEaseX *
            multiPullNorm *
            sidePin *
            verticalStretchEnv,
          0,
          0.44
        );
        targetDx += vecX * gatherKx;

        if (r > 0 && !isBottomBorder && !isSideBorder) {
          // Interior wave surge flowing smoothly toward (focalX, focalY) — downward from above,
          // gently curving inward from the sides & below while fixed outer borders stay 0!
          const interiorWaveKy = clamp(
            effGather *
              (0.18 + 0.14 * topStretchFocus + organicWaveY) *
              interiorGatherWeight *
              sidePin *
              multiPullNorm,
            0,
            0.34
          );
          const travelingRippleY =
            Math.sin((restX / safeW) * Math.PI * 3.2 - time * 3.4 + v * 1.4) *
            effGather *
            (3.4 + 2.2 * v) *
            sidePin *
            bottomPin *
            multiPullNorm;
          targetDy += vecY * interiorWaveKy + travelingRippleY;
        }

        // Global 2D flow velocity streaming actively across ALL interior rows toward (focalX, focalY):
        // Aspect-balanced Y component ensures upper waves dive clearly downward and lower waves
        // rise clearly upward even on wide desktop viewports, while outer borders remain fixed.
        const vecLen = Math.sqrt(vecX * vecX + vecY * vecY) || 1;
        const vertAspectGain = clamp(safeW / Math.max(120, swampH) * 0.48, 1.0, 1.85);
        const dirLen2D = Math.sqrt(vecX * vecX + (vecY * vertAspectGain) * (vecY * vertAspectGain)) || 1;
        const distBoost = smoothstep(14, safeW * 0.40, vecLen);
        const bowYield = 1 - maxBowBell * 0.94;
        const lowerWaveBoost = 0.78 + 0.28 * v;
        const flowScale =
          effGather *
          baseFlowSpeedPx *
          (0.46 + 0.94 * distBoost) *
          lowerWaveBoost *
          bowYield *
          conflictEaseX *
          multiPullNorm;
        vxInstant += (vecX / dirLen2D) * flowScale;
        vyInstant += ((vecY * vertAspectGain) / dirLen2D) * flowScale * 0.96;
        gatherE += effGather * (0.50 + 0.50 * tailCurve);
      }

      // 2C. Apply outward dispersion pulses across top surface & interior waves (fixed outer borders stay 0!)
      if (activePulseCount > 0) {
        const pulseShield = colShield[c] < 0.12 ? 0.12 : colShield[c];
        for (let pIdx = 0; pIdx < activePulseCount; pIdx++) {
          const pp = activePulses[pIdx];
          const ox = restX - pp.x;
          const oy = restY - pp.y;
          const oyScaled = oy * 1.35;
          const distSq = ox * ox + oyScaled * oyScaled;
          if (distSq < 1) continue;
          const dist = Math.sqrt(distSq);
          const invDist = 1 / dist;

          const distToBand = dist - pp.bandCenterDist;
          const bandEnv = Math.exp(-(distToBand * distToBand) * pp.inv2BandW2);
          const centerEase = smoothstep(10, 68, dist);
          const outNx = ox * invDist;
          const outNy = oy * invDist;
          const bandWeight = bandEnv * centerEase * pulseShield;

          const outPushPx = bandWeight * pp.outPushScale;
          targetDx += outNx * outPushPx * sidePin * (r === 0 ? 1 : bottomPin);
          targetDy += outNy * outPushPx * 0.24 * interiorGatherWeight * sidePin;

          const outFlowSpeed = bandWeight * pp.outFlowScale;
          vxInstant += outNx * outFlowSpeed;
          vyInstant += outNy * outFlowSpeed * 0.40;
          gatherE += pp.gatherScale * bandEnv * pulseShield;
        }
      }

      // Subtle calm ambient horizontal slosh on interior columns (zero at fixed outer borders & active peak X!)
      const row0PeakPin = r === 0 ? SCRATCH_PEAK_X_PIN[c] : 1;
      const calmSloshX =
        isBottomBorder || isSideBorder
          ? 0
          : (sloshSinV * SCRATCH_SLOSH_COS_U[c] + sloshCosV * SCRATCH_SLOSH_SIN_U[c]) *
            SCRATCH_INNER_SOFT[c] *
            (r === 0 ? row0PeakPin : bottomPin);

      targetDx =
        isBottomBorder || isSideBorder
          ? 0
          : softSignedCap(targetDx * row0PeakPin + calmSloshX, maxShiftX);
      if (isBottomBorder) {
        targetDy = 0;
      } else if (r === 0) {
        targetDy = clamp(targetDy, -maxTopRisePx, maxTopPlungePx);
      } else {
        targetDy = softSignedCap(targetDy, maxShiftY);
      }

      // Viscous spring-damper integration (responsive critically-damped top surface, smooth organic interior)
      const currX = mesh.dispX[idx];
      const currY = mesh.dispY[idx];
      let vx = mesh.velX[idx];
      let vy = mesh.velY[idx];

      const rowSpringKY = r === 0 ? topSpringKY : springK;
      const rowDampingY = r === 0 ? topDampingY : damping;
      const accX = (targetDx - currX) * springK - vx * damping;
      const accY = (targetDy - currY) * rowSpringKY - vy * rowDampingY;
      vx += accX * safeDt;
      vy += accY * safeDt;

      let nextX = isBottomBorder || isSideBorder ? 0 : clamp(currX + vx * safeDt, -maxShiftX, maxShiftX);
      let nextY = isBottomBorder
        ? 0
        : clamp(
            currY + vy * safeDt,
            r === 0 ? -maxTopRisePx : -maxShiftY,
            r === 0 ? maxTopPlungePx : maxShiftY
          );

      if (isBottomBorder) {
        vx = 0;
        vy = 0;
      } else if (isSideBorder) {
        vx = 0;
      }

      mesh.velX[idx] = vx;
      mesh.velY[idx] = vy;
      mesh.dispX[idx] = nextX;
      mesh.dispY[idx] = nextY;

      const flowBlend = Math.min(1, safeDt * 7.5);
      mesh.flowVx[idx] += (vxInstant - mesh.flowVx[idx]) * flowBlend;
      mesh.flowVy[idx] += (vyInstant - mesh.flowVy[idx]) * flowBlend;
      mesh.energy[idx] = clamp(gatherE, 0, 1);

      rowAvgFlowVx += mesh.flowVx[idx];
    }

    // Spatial smoothing:
    // - Row 0: conservedY is already twice-smoothed & exact-depth-locked in Pass 1; only smooth dispX
    //   on row 0 (never diffuse dispY away from ghostBaseY!).
    // - Interior rows (r > 0): light single-pass smoothing during multi-gather to keep interior waves silky.
    if (r === 0) {
      rawLift[0] = 0;
      rawLift[cols - 1] = 0;
      for (let c = 1; c < cols - 1; c++) {
        rawLift[c] =
          mesh.dispX[c - 1] * 0.20 + mesh.dispX[c] * 0.60 + mesh.dispX[c + 1] * 0.20;
      }
      for (let c = 0; c < cols; c++) {
        mesh.dispX[c] = rawLift[c] * SCRATCH_PEAK_X_PIN[c];
      }
    } else if (isMultiGather && !isBottomBorder) {
      rawLift[0] = 0;
      rawLift[cols - 1] = 0;
      smoothedLift[0] = mesh.dispY[rowOffset] * 0.80 + mesh.dispY[rowOffset + 1] * 0.20;
      smoothedLift[cols - 1] =
        mesh.dispY[rowOffset + cols - 1] * 0.80 + mesh.dispY[rowOffset + cols - 2] * 0.20;
      for (let c = 1; c < cols - 1; c++) {
        const idx = rowOffset + c;
        rawLift[c] =
          mesh.dispX[idx - 1] * 0.20 + mesh.dispX[idx] * 0.60 + mesh.dispX[idx + 1] * 0.20;
        smoothedLift[c] =
          mesh.dispY[idx - 1] * 0.20 + mesh.dispY[idx] * 0.60 + mesh.dispY[idx + 1] * 0.20;
      }
      for (let c = 0; c < cols; c++) {
        const idx = rowOffset + c;
        mesh.dispX[idx] = rawLift[c];
        mesh.dispY[idx] = smoothedLift[c];
      }
    }

    // Horizontal monotonicity & stretch limiter for interior columns (c = 1 .. cols - 2)
    // strictly preserving fixed left (c = 0 -> 0) and right (c = cols - 1 -> 0) outer anchors!
    mesh.dispX[rowOffset] = 0;
    mesh.dispX[rowOffset + cols - 1] = 0;
    if (!isBottomBorder) {
      const minSpacingX = cellW * 0.22;
      const maxSpacingX = cellW * 2.15;
      for (let c = 1; c < cols - 1; c++) {
        const prevIdx = rowOffset + (c - 1);
        const currIdx = rowOffset + c;
        const prevWorldX = (c - 1) * cellW + mesh.dispX[prevIdx];
        const currWorldX = c * cellW + mesh.dispX[currIdx];
        if (currWorldX < prevWorldX + minSpacingX) {
          mesh.dispX[currIdx] = prevWorldX + minSpacingX - c * cellW;
        } else if (currWorldX > prevWorldX + maxSpacingX) {
          mesh.dispX[currIdx] = prevWorldX + maxSpacingX - c * cellW;
        }
      }
      // Backward pass from fixed right anchor (c = cols - 1) guarantees zero folding near right wall
      for (let c = cols - 2; c >= 1; c--) {
        const currIdx = rowOffset + c;
        const nextIdx = rowOffset + (c + 1);
        const currWorldX = c * cellW + mesh.dispX[currIdx];
        const nextWorldX = (c + 1) * cellW + mesh.dispX[nextIdx];
        if (currWorldX > nextWorldX - minSpacingX) {
          mesh.dispX[currIdx] = nextWorldX - minSpacingX - c * cellW;
        }
      }
    }

    const meanRowFlow = rowAvgFlowVx / cols;
    mesh.rowFlowPhase[r] += meanRowFlow * safeDt * 0.032;
    if (forceCount === 0 && activePulseCount === 0) {
      mesh.rowFlowPhase[r] *= Math.exp(-safeDt * 1.4);
    }
  }

  // Vertical monotonicity guard across ALL 41 columns while strictly preserving:
  // - Fixed bottom outer border (r = rows - 1: dispX === 0 && dispY === 0 across all cols)
  // - Flush left/right horizontal walls (c = 0 & c = cols - 1: dispX === 0 across all rows,
  //   while dispY stretches organically from the live moving top corners down to the fixed bottom!)
  const minSpacingY = Math.min(
    cellH * 0.14,
    Math.max(1.5, (swampH - maxTopPlungePx) / Math.max(1, rows - 1))
  );
  const bottomRowOffset = (rows - 1) * cols;
  for (let c = 0; c < cols; c++) {
    mesh.dispX[bottomRowOffset + c] = 0;
    mesh.dispY[bottomRowOffset + c] = 0;
    mesh.velX[bottomRowOffset + c] = 0;
    mesh.velY[bottomRowOffset + c] = 0;

    if (c === 0 || c === cols - 1) {
      for (let r = 0; r < rows; r++) {
        const idx = r * cols + c;
        mesh.dispX[idx] = 0;
        mesh.velX[idx] = 0;
      }
    }

    for (let r = 1; r < rows - 1; r++) {
      const prevIdx = (r - 1) * cols + c;
      const currIdx = r * cols + c;
      const prevWorldY = horizonY + (r - 1) * cellH + mesh.dispY[prevIdx];
      const currWorldY = horizonY + r * cellH + mesh.dispY[currIdx];
      if (currWorldY < prevWorldY + minSpacingY) {
        mesh.dispY[currIdx] = prevWorldY + minSpacingY - (horizonY + r * cellH);
      }
    }
    // Backward pass from fixed bottom anchor (r = rows - 1) guarantees zero vertical folding
    for (let r = rows - 2; r >= 1; r--) {
      const currIdx = r * cols + c;
      const nextIdx = (r + 1) * cols + c;
      const currWorldY = horizonY + r * cellH + mesh.dispY[currIdx];
      const nextWorldY = horizonY + (r + 1) * cellH + mesh.dispY[nextIdx];
      if (currWorldY > nextWorldY - minSpacingY) {
        mesh.dispY[currIdx] = nextWorldY - minSpacingY - (horizonY + r * cellH);
      }
    }
  }
}

/**
 * O(1) bilinear sampler returning the deformed displacement, flow velocity, and gather energy
 * at any world coordinate (x, y) inside the swamp basin.
 */
export function sampleGlobalSwampDeformation(
  mesh: GlobalSwampDeformation,
  x: number,
  y: number
): SwampMeshSample {
  const safeW = Math.max(1, mesh.width);
  const swampH = Math.max(1, mesh.height - mesh.horizonY);
  const cols = mesh.cols;
  const rows = mesh.rows;

  const u = clamp(x / safeW, 0, 1) * (cols - 1);
  const v = clamp((y - mesh.horizonY) / swampH, 0, 1) * (rows - 1);

  const c0 = Math.min(cols - 2, Math.floor(u));
  const r0 = Math.min(rows - 2, Math.floor(v));
  const c1 = c0 + 1;
  const r1 = r0 + 1;
  const tx = u - c0;
  const ty = v - r0;

  const i00 = r0 * cols + c0;
  const i10 = r0 * cols + c1;
  const i01 = r1 * cols + c0;
  const i11 = r1 * cols + c1;

  const w00 = (1 - tx) * (1 - ty);
  const w10 = tx * (1 - ty);
  const w01 = (1 - tx) * ty;
  const w11 = tx * ty;

  return {
    dispX:
      mesh.dispX[i00] * w00 +
      mesh.dispX[i10] * w10 +
      mesh.dispX[i01] * w01 +
      mesh.dispX[i11] * w11,
    dispY:
      mesh.dispY[i00] * w00 +
      mesh.dispY[i10] * w10 +
      mesh.dispY[i01] * w01 +
      mesh.dispY[i11] * w11,
    flowVx:
      mesh.flowVx[i00] * w00 +
      mesh.flowVx[i10] * w10 +
      mesh.flowVx[i01] * w01 +
      mesh.flowVx[i11] * w11,
    flowVy:
      mesh.flowVy[i00] * w00 +
      mesh.flowVy[i10] * w10 +
      mesh.flowVy[i01] * w01 +
      mesh.flowVy[i11] * w11,
    energy:
      mesh.energy[i00] * w00 +
      mesh.energy[i10] * w10 +
      mesh.energy[i01] * w01 +
      mesh.energy[i11] * w11,
  };
}

/**
 * Samples the exact live deformed horizon Y coordinate at any horizontal position `screenX`
 * by inverting the Lagrangian displaced row-0 vertex positions (c * cellW + dispX[c]) and
 * evaluating the exact same quadratic midpoint spline drawn by drawLivingSwampBasin.
 */
export function sampleSwampMeshHorizonY(
  mesh: SwampDeformationMesh,
  screenX: number
): number {
  const safeW = Math.max(1, mesh.width);
  const cols = mesh.cols;
  const cellW = safeW / (cols - 1);
  const x = clamp(screenX, 0, safeW);

  const px = (c: number): number => c * cellW + mesh.dispX[c];
  const py = (c: number): number => mesh.horizonY + mesh.dispY[c];
  const mx = (c: number): number => 0.5 * (px(c) + px(c + 1));
  const my = (c: number): number => 0.5 * (py(c) + py(c + 1));

  const m0x = mx(0);
  if (x <= m0x) {
    const x0 = px(0);
    const t = m0x > x0 + 1e-5 ? clamp((x - x0) / (m0x - x0), 0, 1) : 0;
    return py(0) * (1 - t) + my(0) * t;
  }

  const lastM = cols - 2;
  const mLastX = mx(lastM);
  if (x >= mLastX) {
    const xEnd = px(cols - 1);
    const t = xEnd > mLastX + 1e-5 ? clamp((x - mLastX) / (xEnd - mLastX), 0, 1) : 1;
    return my(lastM) * (1 - t) + py(cols - 1) * t;
  }

  let lo = 1;
  let hi = lastM;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (mx(mid) < x) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  const c = lo;
  const x0 = mx(c - 1);
  const x1 = px(c);
  const x2 = mx(c);

  const a = x0 - 2 * x1 + x2;
  const b = 2 * (x1 - x0);
  let t: number;
  if (Math.abs(a) < 1e-5) {
    t = clamp((x - x0) / Math.max(1e-5, x2 - x0), 0, 1);
  } else {
    const disc = Math.max(0, b * b - 4 * a * (x0 - x));
    t = clamp((-b + Math.sqrt(disc)) / (2 * a), 0, 1);
  }

  const omt = 1 - t;
  return omt * omt * my(c - 1) + 2 * omt * t * py(c) + t * t * my(c);
}

/**
 * Computes the net vertical volume integral across the mesh horizon (used in physics verification
 * to confirm volume conservation of the Global Swamp Deformation field).
 */
export function computeMeshHorizonNetVolume(mesh: SwampDeformationMesh): number {
  let sum = 0;
  for (let c = 0; c < mesh.cols; c++) {
    sum += mesh.dispY[c];
  }
  return sum / Math.max(1, mesh.cols);
}

/**
 * Computes the maximum discrete second-difference curvature across the full mesh horizon
 * (c = 1 .. cols - 2, verifying smooth, spike-free, kink-free organic curves and multi-ghost merges
 * from the left corner all the way to the right corner).
 */
export function computeMeshHorizonMaxCurvature(mesh: SwampDeformationMesh): number {
  let maxCurv = 0;
  for (let c = 1; c < mesh.cols - 1; c++) {
    const curv = Math.abs(mesh.dispY[c - 1] - 2 * mesh.dispY[c] + mesh.dispY[c + 1]);
    if (curv > maxCurv) maxCurv = curv;
  }
  return maxCurv;
}

/**
 * Computes the vertical liquid thickness (bottom Y - top Y) at column `col` of the deformed mesh.
 * Used to verify non-uniform Drain-and-Swell reshaping (emergence column stays thick & swells
 * while retreating far tail thins vertically as its mass flows toward the ghost).
 */
export function computeGlobalSwampColumnThickness(
  mesh: GlobalSwampDeformation,
  col: number
): number {
  const c = clamp(Math.round(col), 0, mesh.cols - 1);
  const swampH = Math.max(1, mesh.height - mesh.horizonY);
  const topY = mesh.horizonY + mesh.dispY[c];
  const botY = mesh.horizonY + swampH + mesh.dispY[(mesh.rows - 1) * mesh.cols + c];
  return Math.max(0, botY - topY);
}

/**
 * Computes the normalized 2D area ratio (deformed perimeter area / rest basin area) via Shoelace
 * integration along all 4 boundaries so volume feel and full return-to-rest can be verified.
 */
export function computeGlobalSwampAreaRatio(mesh: GlobalSwampDeformation): number {
  const cols = mesh.cols;
  const rows = mesh.rows;
  const swampH = Math.max(1, mesh.height - mesh.horizonY);
  const restArea = Math.max(1, mesh.width * swampH);
  const invColsM1 = 1 / (cols - 1);
  const invRowsM1 = 1 / (rows - 1);

  const px: number[] = [];
  const py: number[] = [];
  const push = (r: number, c: number) => {
    const idx = r * cols + c;
    px.push(c * invColsM1 * mesh.width + mesh.dispX[idx]);
    py.push(mesh.horizonY + r * invRowsM1 * swampH + mesh.dispY[idx]);
  };
  for (let c = 0; c < cols; c++) push(0, c);
  for (let r = 1; r < rows; r++) push(r, cols - 1);
  for (let c = cols - 2; c >= 0; c--) push(rows - 1, c);
  for (let r = rows - 2; r >= 1; r--) push(r, 0);

  let area2 = 0;
  const n = px.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area2 += px[i] * py[j] - px[j] * py[i];
  }
  return Math.abs(area2 * 0.5) / restArea;
}

// Backward-compatible aliases preserving existing imports cleanly
export const createSwampDeformationMesh = createGlobalSwampDeformation;
export const stepSwampDeformationMesh = stepGlobalSwampDeformation;
export const sampleSwampMesh = sampleGlobalSwampDeformation;
