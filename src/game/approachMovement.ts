import type { CharacterDefinition } from './characters';
import { getSwampHorizonRatio, getSwampSpawnBounds } from './spawnLayout';
import {
  getApproachZoneLaneRange,
  getApproachZoneSpreadFactor,
  type RearSpawnZone,
} from './spawnZones';
import { sampleSwampMesh, type SwampDeformationMesh } from './swampDeformationMesh';
import { resolveLiveGhostBaseY } from './swampFlow';
import { computeSwampMorphPose } from './swampMorph';
import type {
  ApproachMotion,
  GhostEntity,
  GhostVisualBounds,
  SpawnPoint,
} from './types';

/** Progress value where the approaching ghost reaches the front foreground edge */
export const APPROACH_REACH_PROGRESS = 1.0;
/** Progress value where the uncaught approaching ghost finishes passing past the screen */
export const APPROACH_EXIT_PROGRESS = 1.22;

const CAMERA_Z_FAR = 2.52;
const CAMERA_Z_SPAN = 1.66;
const PERSP_FOCAL = 1.07;
const MAX_PERSPECTIVE_SCALE = 1.38;
const APPROACH_STRIKE_DURATION_SEC = 0.26;

export interface ApproachProjection {
  /** Projected screen X of the ghost's waterline center */
  screenX: number;
  /** Projected screen Y of the ghost's waterline base */
  screenY: number;
  /** Perspective scale factor relative to a standard mid-swamp ghost (~0.425 far -> ~1.244 near) */
  perspectiveScale: number;
  /** Viewport-responsive final scale combining base viewport sizing and perspective depth */
  worldScale: number;
  /** Normalized 1/Z depth progression (0 = distant horizon, 1 = front foreground, >1 = passing camera) */
  depthCurve: number;
  /** Smooth 0..1 visual prominence driving contour clarity, cloak-fold contrast & eye boldness */
  depthProminence: number;
  /** Analytical 1/Z^2 normalized apparent screen velocity (0 = slow distant emergence, 1 = rapid foreground loom) */
  apparentSpeed: number;
  /** Natural horizontal sway angle in radians */
  swayTilt: number;
  /** Subtle organic vertical bob in px (grows with proximity) */
  bobOffsetY: number;
  /** Opacity multiplier (solid living swamp while approaching, fades out passing front edge) */
  edgeOpacity: number;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep01(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

function rawCameraZ(progress: number): number {
  const clamped = Math.max(0, Math.min(APPROACH_EXIT_PROGRESS + 0.08, progress));
  return Math.max(0.76, CAMERA_Z_FAR - clamped * CAMERA_Z_SPAN);
}

function rawPerspectiveFactor(progress: number): number {
  return Math.min(MAX_PERSPECTIVE_SCALE, PERSP_FOCAL / rawCameraZ(progress));
}

const PERSP_AT_0 = rawPerspectiveFactor(0);
const PERSP_AT_1 = rawPerspectiveFactor(1);
const INV_Z2_AT_0 = 1 / (CAMERA_Z_FAR * CAMERA_Z_FAR);
const INV_Z2_AT_1 = 1 / ((CAMERA_Z_FAR - CAMERA_Z_SPAN) * (CAMERA_Z_FAR - CAMERA_Z_SPAN));

/**
 * Pure 1/Z perspective projection for an approaching ghost:
 * - Starts small (~42.5% of normal size) in the distant swamp near the horizon.
 * - Simultaneously grows in size (~3.7x expansion), accelerates analytically in apparent screen
 *   velocity (~1/Z^2), fans outward in perspective, and increases visual prominence (contour,
 *   drapery detail, silhouette looming, and eye boldness) as it glides toward the player.
 */
export function projectApproachPose(
  motion: ApproachMotion,
  width: number,
  height: number,
  age: number
): ApproachProjection {
  const safeW = Math.max(320, width);
  const safeH = Math.max(300, height);
  const isPortrait = safeH > safeW * 1.05;
  const isShortLandscape = !isPortrait && safeH < 520;
  const bounds = getSwampSpawnBounds(safeW, safeH, false);
  const horizonY = getSwampHorizonRatio(safeW, safeH) * safeH;
  const swampDepth = Math.max(80, safeH - horizonY);

  const p = Math.max(0, Math.min(APPROACH_EXIT_PROGRESS + 0.05, motion.progress));
  const cameraZ = rawCameraZ(p);
  const perspectiveScale = Math.min(MAX_PERSPECTIVE_SCALE, PERSP_FOCAL / cameraZ);
  const depthCurve =
    (perspectiveScale - PERSP_AT_0) / Math.max(0.001, PERSP_AT_1 - PERSP_AT_0);
  // Perceptual gamma-lifted prominence (0.04 far -> ~0.34 mid -> 1.0 near) so visual clarity evolves smoothly across the entire swamp
  const depthProminence = smoothstep01(Math.pow(clamp01(depthCurve), 0.62));

  // Analytical 1/Z^2 apparent screen velocity normalized to [0..1] along approach [0..1]
  const invZ2 = 1 / (cameraZ * cameraZ);
  const apparentSpeed = clamp01(
    (invZ2 - INV_Z2_AT_0) / Math.max(0.0001, INV_Z2_AT_1 - INV_Z2_AT_0)
  );

  // Distant starting line right inside the far swamp near the horizon
  const startY =
    horizonY +
    (isPortrait ? 14 : isShortLandscape ? 12 : 16) +
    motion.startDepthJitter * swampDepth * 0.08;
  // Foreground arrival line near the bottom of the screen
  const foregroundY = safeH - (isPortrait ? 18 : isShortLandscape ? 14 : 22);

  let screenY: number;
  if (p <= APPROACH_REACH_PROGRESS) {
    screenY = startY + depthCurve * (foregroundY - startY);
  } else {
    const passT = (p - APPROACH_REACH_PROGRESS) / (APPROACH_EXIT_PROGRESS - APPROACH_REACH_PROGRESS);
    screenY = foregroundY + passT * passT * (isPortrait ? 150 : 135);
  }

  const worldScale = bounds.responsiveBase * perspectiveScale;

  // Perspective horizontal fan-out from rear-left, rear-center, or rear-right corridor
  const centerX = safeW * 0.5;
  const isSideZone = motion.spawnZone === 'left' || motion.spawnZone === 'right';
  const maxHalfSpread = safeW * (isPortrait ? (isSideZone ? 0.41 : 0.37) : 0.42);
  const spreadFactor = getApproachZoneSpreadFactor(motion.spawnZone, depthCurve);
  const swayAmp = (4.2 + Math.min(1.6, perspectiveScale) * 15.8) * bounds.responsiveBase;
  const swaySin = Math.sin(age * motion.swayFreq + motion.swayPhase);
  const swayCos = Math.cos(age * motion.swayFreq + motion.swayPhase);

  const rawX = centerX + motion.lane * maxHalfSpread * spreadFactor + swaySin * swayAmp;
  // Scale horizontal containment with live perspective worldScale & species widthScale so foreground approachers never clip narrow phone edges
  const effectiveWidthScale = Math.max(1.18, motion.widthScale ?? 1.24);
  const halfVisualWidth = 52 * worldScale * effectiveWidthScale;
  const safeMarginX = Math.min(
    safeW * 0.44,
    Math.max(isPortrait ? 44 : 64, halfVisualWidth + 6)
  );
  const screenX =
    p <= APPROACH_REACH_PROGRESS
      ? Math.max(safeMarginX, Math.min(safeW - safeMarginX, rawX))
      : rawX;

  const swayTilt = swayCos * (0.042 + Math.min(1.2, depthCurve) * 0.082);
  const bobOffsetY =
    -Math.abs(Math.sin(age * (motion.swayFreq * 1.15) + motion.swayPhase)) *
    (2.8 + Math.min(1.5, perspectiveScale) * 9.5) *
    bounds.responsiveBase;

  // Solid living-swamp emergence from distant surface (never fades in like a translucent sprite);
  // fades smoothly only when passing off the very bottom foreground edge
  let edgeOpacity = 1;
  if (p > APPROACH_REACH_PROGRESS) {
    const passT = (p - APPROACH_REACH_PROGRESS) / (APPROACH_EXIT_PROGRESS - APPROACH_REACH_PROGRESS);
    edgeOpacity = Math.max(0, 1 - passT * 1.15);
  }

  return {
    screenX,
    screenY,
    perspectiveScale,
    worldScale,
    depthCurve,
    depthProminence,
    apparentSpeed,
    swayTilt,
    bobOffsetY,
    edgeOpacity,
  };
}

/**
 * Creates a fresh ApproachMotion configuration with fair level- and character-scaled duration
 * and a randomized perspective lane across the distant swamp.
 */
export function createApproachMotion(
  baseApproachDuration: number,
  def: CharacterDefinition,
  width: number,
  height: number,
  existingApproachLanes: readonly number[],
  rng: () => number = Math.random,
  holdDuration = 0.74,
  retreatDuration = 0.74,
  preferredZone?: RearSpawnZone
): { motion: ApproachMotion; initialProjection: ApproachProjection } {
  const laneRange = preferredZone
    ? getApproachZoneLaneRange(preferredZone)
    : { min: -0.82, max: 0.82 };
  const laneSpan = Math.max(0.05, laneRange.max - laneRange.min);
  const desiredGap = preferredZone ? 0.24 : 0.42;

  // Choose a perspective lane within the assigned rear corridor while separating from active approachers
  let chosenLane = laneRange.min + rng() * laneSpan;
  let bestLaneScore = -1;
  for (let i = 0; i < 16; i++) {
    const candidate = laneRange.min + rng() * laneSpan;
    let minGap = Infinity;
    for (let j = 0; j < existingApproachLanes.length; j++) {
      minGap = Math.min(minGap, Math.abs(candidate - existingApproachLanes[j]));
    }
    if (minGap >= desiredGap) {
      chosenLane = candidate;
      break;
    }
    if (minGap > bestLaneScore) {
      bestLaneScore = minGap;
      chosenLane = candidate;
    }
  }

  // Character speed personality scales approach pace fairly
  const speciesPace =
    def.kind === 'fiery'
      ? 0.80
      : def.kind === 'small'
      ? 0.86
      : def.kind === 'prankster'
      ? 0.88
      : def.kind === 'rare'
      ? 0.90
      : def.kind === 'approacher'
      ? 0.92
      : def.kind === 'scary'
      ? 0.94
      : def.kind === 'wealthy'
      ? 1.02
      : def.kind === 'scholar'
      ? 1.04
      : def.kind === 'tall'
      ? 1.06
      : def.kind === 'fat'
      ? 1.16
      : def.kind === 'giant'
      ? 1.24
      : 1.0;

  const duration = Math.max(1.55, baseApproachDuration * speciesPace);

  const motion: ApproachMotion = {
    progress: 0,
    duration,
    lane: chosenLane,
    startDepthJitter: rng(),
    swayFreq: def.kind === 'approacher' ? 2.6 + rng() * 1.4 : 2.1 + rng() * 1.35,
    swayPhase: rng() * Math.PI * 2,
    perspectiveScale: PERSP_AT_0,
    screenX: width * 0.5,
    screenY: height * getSwampHorizonRatio(width, height) + 24,
    wakeStrength: 0,
    depthCurve: 0,
    depthProminence: 0,
    apparentSpeed: 0,
    originX: width * 0.5,
    originY: height * getSwampHorizonRatio(width, height) + 24,
    approachStage: 'approaching',
    holdTimer: 0,
    holdDuration: Math.max(0.38, holdDuration),
    strikeTimer: 0,
    strikeDuration: APPROACH_STRIKE_DURATION_SEC,
    strikeLanded: false,
    retreatTimer: 0,
    retreatDuration: Math.max(0.48, retreatDuration),
    spawnZone: preferredZone,
    widthScale: def.widthScale,
  };

  const initialProjection = projectApproachPose(motion, width, height, 0);
  motion.perspectiveScale = initialProjection.perspectiveScale;
  motion.screenX = initialProjection.screenX;
  motion.screenY = initialProjection.screenY;
  motion.depthCurve = initialProjection.depthCurve;
  motion.depthProminence = initialProjection.depthProminence;
  motion.apparentSpeed = initialProjection.apparentSpeed;
  motion.originX = initialProjection.screenX;
  motion.originY = initialProjection.screenY;

  return { motion, initialProjection };
}

/**
 * Advances an approaching ghost through its natural 4-stage lifecycle:
 * 1. 'approaching': glides forward from distant swamp horizon (progress 0 -> 1.0), scaling smoothly ~2.9x
 * 2. 'holding': pauses briefly at foreground max size & position for a fair catch window
 * 3. 'striking': executes a brief forward attack lunge at the player (emits `strikeLanded: true` ONCE)
 * 4. 'retreating': smoothly sinks straight downward into the swamp while shrinking and fading out
 *    (visual-only exit; NEVER counts as a second escape)
 */
export function stepApproachGhost(
  ghost: GhostEntity,
  spawn: SpawnPoint | undefined,
  width: number,
  height: number,
  dt: number
): {
  passedPlayer: boolean;
  enteredStrike?: boolean;
  strikeLanded?: boolean;
  enteredRetreat?: boolean;
  retreatPulse?: boolean;
} {
  const motion = ghost.approach;
  if (!motion) {
    return { passedPlayer: false };
  }

  const paceBoost = Math.max(0.75, Math.min(1.4, ghost.speedMultiplier || 1));
  const stage = motion.approachStage ?? 'approaching';

  if (stage === 'retreating') {
    ghost.lifecycle = 'sinking';
    const retreatDur = Math.max(0.48, motion.retreatDuration ?? 0.74);
    const prevTimer = motion.retreatTimer ?? 0;
    const nextTimer = prevTimer + dt;
    motion.retreatTimer = nextTimer;

    const prevRt = clamp01(prevTimer / retreatDur);
    const rt = clamp01(nextTimer / retreatDur);
    const eased = rt * rt * (3 - 2 * rt);

    // Sink smoothly downward into the foreground swamp while gently tapering scale & opacity
    // (never floating upward toward the horizon and never vanishing in 1 frame)
    motion.progress = APPROACH_REACH_PROGRESS;
    const proj = projectApproachPose(motion, width, height, ghost.age * paceBoost);
    const sinkDropPx = eased * 28 * Math.max(0.65, proj.worldScale);

    motion.perspectiveScale = proj.perspectiveScale * (1 - eased * 0.24);
    motion.screenX = proj.screenX;
    motion.screenY = Math.min(height - 4, proj.screenY + sinkDropPx);
    motion.depthCurve = proj.depthCurve;
    motion.depthProminence = proj.depthProminence * (1 - eased * 0.45);
    motion.apparentSpeed = 0;
    motion.wakeStrength = Math.max(0, (1 - rt) * 0.44);

    if (spawn) {
      spawn.x = motion.screenX;
      spawn.y = motion.screenY;
      spawn.nx = motion.screenX / Math.max(1, width);
      spawn.ny = motion.screenY / Math.max(1, height);
      spawn.scale = proj.worldScale * (1 - eased * 0.24);
      spawn.poolRadiusX = Math.round(58 * spawn.scale);
      spawn.poolRadiusY = Math.round(18 * spawn.scale);
      spawn.row = 2;
    }

    // Smooth downward submergence below waterline & gradual fade out
    ghost.emergeProgress = Math.max(0.02, 1 - Math.pow(rt, 1.12) * 0.96);
    ghost.opacity = Math.max(0, Math.pow(1 - rt, 1.32));
    ghost.tilt = proj.swayTilt * (1 - rt) * 0.55;
    ghost.offsetX = 0;
    ghost.offsetY =
      (proj.bobOffsetY / Math.max(0.25, proj.worldScale)) * (1 - rt) + eased * 18;
    ghost.scaleX = 1 - eased * 0.14;
    ghost.scaleY = 1 - eased * 0.18;

    return {
      passedPlayer: rt >= 1,
      retreatPulse: prevRt < 0.45 && rt >= 0.45,
    };
  }

  if (stage === 'striking') {
    const strikeDur = Math.max(0.18, motion.strikeDuration ?? APPROACH_STRIKE_DURATION_SEC);
    const prevTimer = motion.strikeTimer ?? 0;
    const nextTimer = prevTimer + dt;
    motion.strikeTimer = nextTimer;
    motion.progress = APPROACH_REACH_PROGRESS;

    const st = clamp01(nextTimer / strikeDur);
    // Smooth forward lunge peak around st = 0.55 then crisp recoil into swamp sink
    const lungeWave = st <= 0.55 ? Math.sin((st / 0.55) * (Math.PI * 0.5)) : Math.cos(((st - 0.55) / 0.45) * (Math.PI * 0.5));
    const proj = projectApproachPose(motion, width, height, ghost.age * paceBoost);

    motion.perspectiveScale = Math.min(MAX_PERSPECTIVE_SCALE, proj.perspectiveScale * (1 + lungeWave * 0.08));
    motion.screenX = proj.screenX;
    motion.screenY = proj.screenY;
    motion.depthCurve = proj.depthCurve;
    motion.depthProminence = 1;
    motion.apparentSpeed = proj.apparentSpeed;
    motion.wakeStrength = 0.92;

    if (spawn) {
      spawn.x = proj.screenX;
      spawn.y = proj.screenY;
      spawn.nx = proj.screenX / Math.max(1, width);
      spawn.ny = proj.screenY / Math.max(1, height);
      spawn.scale = proj.worldScale * (1 + lungeWave * 0.08);
      spawn.poolRadiusX = Math.round(58 * spawn.scale);
      spawn.poolRadiusY = Math.round(18 * spawn.scale);
      spawn.row = 2;
    }

    ghost.lifecycle = 'hovering';
    ghost.emergeProgress = 1;
    ghost.opacity = 1;
    ghost.tilt = proj.swayTilt * 0.4 + lungeWave * (motion.lane >= 0 ? -0.14 : 0.14);
    ghost.offsetX = 0;
    ghost.offsetY = (proj.bobOffsetY / Math.max(0.25, proj.worldScale)) - lungeWave * 14;
    ghost.scaleX = 1 + lungeWave * 0.11;
    ghost.scaleY = 1 + lungeWave * 0.13;

    let strikeLanded = false;
    if (!motion.strikeLanded && st >= 0.55) {
      motion.strikeLanded = true;
      strikeLanded = true;
    }

    if (st >= 1) {
      motion.approachStage = 'retreating';
      motion.retreatTimer = 0;
      ghost.lifecycle = 'sinking';
      return { passedPlayer: false, strikeLanded, enteredRetreat: true };
    }
    return { passedPlayer: false, strikeLanded };
  }

  if (stage === 'holding') {
    const holdDur = Math.max(0.38, motion.holdDuration ?? 0.74);
    motion.progress = APPROACH_REACH_PROGRESS;
    motion.holdTimer = (motion.holdTimer ?? 0) + dt;

    const proj = projectApproachPose(motion, width, height, ghost.age * paceBoost);
    motion.perspectiveScale = proj.perspectiveScale;
    motion.screenX = proj.screenX;
    motion.screenY = proj.screenY;
    motion.depthCurve = proj.depthCurve;
    motion.depthProminence = proj.depthProminence;
    motion.apparentSpeed = proj.apparentSpeed;
    motion.wakeStrength = 0.78;

    if (spawn) {
      spawn.x = proj.screenX;
      spawn.y = proj.screenY;
      spawn.nx = proj.screenX / Math.max(1, width);
      spawn.ny = proj.screenY / Math.max(1, height);
      spawn.scale = proj.worldScale;
      spawn.poolRadiusX = Math.round(58 * proj.worldScale);
      spawn.poolRadiusY = Math.round(18 * proj.worldScale);
      spawn.row = 2;
    }

    ghost.lifecycle = 'hovering';
    ghost.emergeProgress = 1;
    ghost.opacity = 1;
    ghost.tilt = proj.swayTilt * (ghost.kind === 'approacher' ? 1.05 : 0.88);
    ghost.offsetX = 0;
    ghost.offsetY = proj.bobOffsetY / Math.max(0.25, proj.worldScale);

    const pulseAmp = (ghost.kind === 'approacher' ? 0.056 : 0.044) * 1.08;
    const pulseFreq = ghost.kind === 'approacher' ? 5.6 : 4.2;
    const breathe = Math.sin(ghost.age * pulseFreq * paceBoost + ghost.wobbleSeed) * pulseAmp;
    ghost.scaleX = 1 + breathe;
    ghost.scaleY = 1 - breathe * 0.85;

    if (motion.holdTimer >= holdDur) {
      motion.approachStage = 'striking';
      motion.strikeTimer = 0;
      motion.strikeLanded = false;
      return { passedPlayer: false, enteredStrike: true };
    }
    return { passedPlayer: false };
  }

  // Stage 1: 'approaching' — smooth back-to-front 1/Z travel
  motion.progress += (dt * paceBoost) / Math.max(0.4, motion.duration);
  if (motion.progress >= APPROACH_REACH_PROGRESS) {
    motion.progress = APPROACH_REACH_PROGRESS;
    motion.approachStage = 'holding';
    motion.holdTimer = 0;
  }

  const proj = projectApproachPose(motion, width, height, ghost.age * paceBoost);

  motion.perspectiveScale = proj.perspectiveScale;
  motion.screenX = proj.screenX;
  motion.screenY = proj.screenY;
  motion.depthCurve = proj.depthCurve;
  motion.depthProminence = proj.depthProminence;
  motion.apparentSpeed = proj.apparentSpeed;
  const emergeDur = Math.max(1.5, Math.min(2.0, ghost.phaseDuration || 1.7));
  const emergeT = clamp01(ghost.age / emergeDur);
  const smoothStart = emergeT * emergeT * (3 - 2 * emergeT);
  const easeOut = 1 - Math.pow(1 - emergeT, 2.2);
  const continuousEmerge =
    motion.approachStage === 'holding' ? 1 : smoothStart * 0.32 + easeOut * 0.68;

  motion.wakeStrength = Math.min(1, (0.30 + proj.depthCurve * 0.70) * Math.min(1, emergeT * 2.0));

  // Sync ephemeral SpawnPoint so depth sorting, renderer wakes, and splashdown match live position
  if (spawn) {
    spawn.x = proj.screenX;
    spawn.y = proj.screenY;
    spawn.nx = proj.screenX / Math.max(1, width);
    spawn.ny = proj.screenY / Math.max(1, height);
    spawn.scale = proj.worldScale;
    spawn.poolRadiusX = Math.round(58 * proj.worldScale);
    spawn.poolRadiusY = Math.round(18 * proj.worldScale);
    spawn.row = proj.depthCurve < 0.33 ? 0 : proj.depthCurve < 0.67 ? 1 : 2;
  }

  // Slow, heavy, continuous ease-out emergence over ~1.5-2.0s (no instant pop!)
  ghost.emergeProgress = continuousEmerge;
  ghost.opacity = 1;
  ghost.tilt = proj.swayTilt * (ghost.kind === 'approacher' ? 1.25 : 1.0) * Math.min(1, emergeT * 1.4);
  ghost.offsetX = 0;
  ghost.offsetY = (proj.bobOffsetY / Math.max(0.25, proj.worldScale)) * continuousEmerge;

  // Forward-lunging organic surge pulse synchronized with proximity & apparent speed
  const pulseAmp =
    (ghost.kind === 'approacher' ? 0.068 : 0.048) * (0.72 + proj.depthProminence * 0.42) * continuousEmerge;
  const pulseFreq = ghost.kind === 'approacher' ? 6.2 : 4.6;
  const breathe = Math.sin(ghost.age * pulseFreq * paceBoost + ghost.wobbleSeed) * pulseAmp;
  ghost.scaleX = 1 + breathe;
  ghost.scaleY = 1 - breathe * 0.85;

  // Transition lifecycle cleanly once slow emergence completes (or upon reaching foreground hold)
  if ((emergeT >= 1 || motion.approachStage === 'holding') && ghost.lifecycle === 'rising') {
    ghost.lifecycle = 'hovering';
  }

  return { passedPlayer: false };
}

/**
 * Computes exact live visual & invisible touch-hitbox bounds for an approaching ghost
 * based on its current projected perspective position and size.
 */
export function getApproachGhostVisualBounds(
  ghost: GhostEntity,
  def: CharacterDefinition,
  spawn: SpawnPoint,
  mesh?: SwampDeformationMesh
): GhostVisualBounds {
  const s = spawn.scale;
  const width = 104 * s * def.widthScale;
  const height = 172 * s * def.heightScale;
  const rx = width * 0.48;
  const ry = height * 0.46;

  const cappedRiseFactor = Math.min(1.14, Math.max(0.98, def.riseHeightFactor));
  const fullRiseHeight = height * cappedRiseFactor;
  const waterlineY = resolveLiveGhostBaseY(
    spawn,
    ghost.movementMode,
    mesh,
    Boolean(ghost.isBoss),
    fullRiseHeight,
    ghost.dodgeOffsetX ?? 0
  );
  const pose = computeSwampMorphPose(ghost);
  const morphSpan = Math.max(0.32, Math.min(1.15, pose.bodyMorph));

  const forwardBiasX = ghost.kind === 'approacher' ? width * 0.04 : 0;
  const cx = spawn.x + ghost.offsetX * s + (ghost.dodgeOffsetX ?? 0) + forwardBiasX;
  const visibleTop = waterlineY - fullRiseHeight * morphSpan + ghost.offsetY * s * 0.72;
  const visibleBottom = waterlineY + 18 * s;
  const visibleHeight = Math.max(36, visibleBottom - visibleTop);
  const cy = visibleTop + visibleHeight * 0.5;
  const hitCy = cy;
  // Touch hitbox closely aligned with live rendered perspective bounds (with comfortable mobile floor)
  const hitRx = Math.max(38, rx * 1.28);
  const hitRy = Math.max(42, visibleHeight * 0.58);

  return {
    cx,
    cy,
    rx,
    ry,
    width,
    height,
    waterlineY,
    hitCy,
    hitRx,
    hitRy,
  };
}
