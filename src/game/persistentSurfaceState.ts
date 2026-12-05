import { SWAMP_MESH_COLS } from './globalSwampDeformation';

export type GlobalSurfacePhase = 'idle' | 'descending' | 'active' | 'recovering';

export type LocalDeformationStatus = 'growing' | 'active' | 'releasing' | 'completed';

/**
 * Input snapshot describing an active ghost's contribution to the shared persistent swamp surface.
 */
export interface PersistentGhostInput {
  /** Unique ghost/spawn ID — guarantees the same deformation is never registered twice */
  id: number;
  /** Exact world X coordinate of the ghost's emergence point */
  x: number;
  /** Target upward swell height (px) above the lowered global baseline */
  targetLiftPx: number;
  /** Live rendered ghost body width (px) for organic mound width */
  ghostWidth: number;
  /** Visual scale factor */
  scale: number;
  /** Desired normalized upward swell strength (0..1) from the ghost's lifecycle */
  targetStrength: number;
  /** Horizontal shoulder expansion progress (0..1) as the ghost rises */
  expand: number;
  /** True when the ghost is currently caught/sinking and releasing its local swell */
  releasing: boolean;
}

/**
 * Persistent record of a single ghost's local upward deformation on the shared swamp surface.
 * Tracks full lifecycle (growing -> active -> releasing -> completed) independently of all other ghosts.
 */
export interface PersistentGhostDeformation {
  readonly id: number;
  x: number;
  nx: number;
  targetLiftPx: number;
  ghostWidth: number;
  scale: number;
  /** Current live upward swell strength (0..1) */
  strength: number;
  /** Desired strength (0..1) driven by ghost lifecycle */
  targetStrength: number;
  /** Current live horizontal shoulder expansion (0..1) */
  expand: number;
  status: LocalDeformationStatus;
  lastSeenFrame: number;
}

/**
 * Persistent Global Swamp Surface State:
 * Separates persistent surface geometry (global lowered baseline + additive per-ghost upward mounds)
 * strictly from transient ripples/waves so:
 *  1. Global descent happens ONCE at the start of activity, lowering ALL 41 columns simultaneously.
 *  2. Every ghost adds its own local upward swell onto the shared lowered baseline without resetting it.
 *  3. Distant regions between ghosts stay lowered; nearby ghosts blend smoothly together.
 *  4. Catching one ghost lowers ONLY that ghost's local swell while preserving all other deformations.
 *  5. Once ALL ghosts are caught and all local swells finish collapsing, the lowered surface returns
 *     smoothly and controlledly back to the resting initial horizon.
 */
export interface PersistentSwampSurfaceState {
  phase: GlobalSurfacePhase;
  /** 0 = resting initial horizonY, 1 = fully lowered baseline across all 41 columns */
  globalDescentProgress: number;
  /** Target global descent depth in px below resting horizonY */
  globalDescentPx: number;
  /** Current smoothed global descent depth in px (applied uniformly across c = 0..40) */
  currentGlobalDropPx: number;
  /** Brief settle delay after the last local mound finishes before smoothly returning to idle */
  idleRecoveryDelay: number;
  /** True once at least one ghost deformation has appeared since global descent began */
  hasEverHadDeformation: boolean;
  /** Persistent per-ghost local deformations keyed uniquely by ghost/spawn id */
  readonly deformations: Map<number, PersistentGhostDeformation>;
  /** Persistent lowered baseline displacement (positive Y = downward) for all 41 columns */
  readonly persistentBaseY: Float32Array;
  /** Persistent additive upward mound lift (positive = upward above lowered baseline) for all 41 cols */
  readonly persistentMoundLiftY: Float32Array;
  /** Strictly separated transient surface ripples/breathing (positive Y = downward) for all 41 cols */
  readonly transientWaveY: Float32Array;
  frameCounter: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function softPosCap(value: number, cap: number): number {
  if (value <= 0 || cap <= 0.0001) return 0;
  const t = value / cap;
  return value / Math.sqrt(1 + t * t);
}

/**
 * Computes a natural, controlled global top-edge descent depth (px) for the current basin height.
 * Keeps the swamp surface low and cohesive without plunging into cavernous walls or mountains.
 */
export function computeGlobalDescentDepthPx(swampH: number): number {
  const safeSwampH = Math.max(80, swampH);
  return clamp(safeSwampH * 0.11, 24, 44);
}

/**
 * Allocates a fresh persistent surface state at calm resting idle (0 descent, 0 local mounds).
 */
export function createPersistentSwampSurfaceState(
  cols = SWAMP_MESH_COLS
): PersistentSwampSurfaceState {
  return {
    phase: 'idle',
    globalDescentProgress: 0,
    globalDescentPx: 0,
    currentGlobalDropPx: 0,
    idleRecoveryDelay: 0,
    hasEverHadDeformation: false,
    deformations: new Map<number, PersistentGhostDeformation>(),
    persistentBaseY: new Float32Array(cols),
    persistentMoundLiftY: new Float32Array(cols),
    transientWaveY: new Float32Array(cols),
    frameCounter: 0,
  };
}

/**
 * Cleanly resets the persistent surface state back to initial calm rest (used on game start/restart/title).
 */
export function resetPersistentSwampSurfaceState(state: PersistentSwampSurfaceState): void {
  state.phase = 'idle';
  state.globalDescentProgress = 0;
  state.globalDescentPx = 0;
  state.currentGlobalDropPx = 0;
  state.idleRecoveryDelay = 0;
  state.hasEverHadDeformation = false;
  state.deformations.clear();
  state.persistentBaseY.fill(0);
  state.persistentMoundLiftY.fill(0);
  state.transientWaveY.fill(0);
  state.frameCounter = 0;
}

/**
 * Explicitly initiates the one-time global descent of the entire top surface (if currently idle/recovering).
 * If global descent is already active or completed, this is a no-op so existing deformations are NEVER reset!
 */
export function triggerPersistentGlobalDescent(state: PersistentSwampSurfaceState): void {
  if (state.phase === 'idle' || state.phase === 'recovering') {
    state.phase = 'descending';
    state.idleRecoveryDelay = 0;
  }
}

/**
 * Advances the persistent global surface state by `dt` seconds:
 * 1. Runs global descent ONCE when activity starts, keeping the lowered surface persistent while any
 *    ghost or local deformation remains active.
 * 2. Registers each new ghost deformation ONCE by unique id (no duplicate addition) and updates
 *    its strength independently (`growing -> active -> releasing -> completed`).
 * 3. Evaluates the persistent baseline (`persistentBaseY`) and additive local upward mounds
 *    (`persistentMoundLiftY`) across all 41 columns while preserving lowered valleys between distant
 *    ghosts and smoothly merging adjacent ghosts.
 * 4. Smoothly returns to calm idle ONLY after ALL ghosts and local mounds have finished releasing.
 */
export function stepPersistentSwampSurfaceState(
  state: PersistentSwampSurfaceState,
  width: number,
  swampH: number,
  dt: number,
  inputs: readonly PersistentGhostInput[],
  maxTopRisePx: number
): void {
  const safeW = Math.max(320, width);
  const safeDt = clamp(dt, 0.001, 0.05);
  const cols = state.persistentBaseY.length;
  const invColsM1 = 1 / Math.max(1, cols - 1);
  const cellW = safeW * invColsM1;

  state.frameCounter += 1;
  const frame = state.frameCounter;
  state.globalDescentPx = computeGlobalDescentDepthPx(swampH);

  // 1. Register / update per-ghost persistent deformations (strict deduplication by unique `id`)
  let hasActiveGhostInput = false;
  for (let i = 0; i < inputs.length; i++) {
    const inp = inputs[i];
    if (!inp.releasing) {
      hasActiveGhostInput = true;
    }

    const existing = state.deformations.get(inp.id);
    if (!existing) {
      // Never re-register an already-releasing ghost that has zero strength
      if (inp.releasing && inp.targetStrength <= 0.01) continue;
      state.deformations.set(inp.id, {
        id: inp.id,
        x: inp.x,
        nx: clamp(inp.x / safeW, 0, 1),
        targetLiftPx: Math.max(12, inp.targetLiftPx),
        ghostWidth: Math.max(44, inp.ghostWidth),
        scale: clamp(inp.scale, 0.4, 1.8),
        strength: 0,
        targetStrength: clamp(inp.targetStrength, 0, 1),
        expand: clamp(inp.expand, 0, 1),
        status: inp.releasing ? 'releasing' : 'growing',
        lastSeenFrame: frame,
      });
    } else {
      existing.x = inp.x;
      existing.nx = clamp(inp.x / safeW, 0, 1);
      existing.targetLiftPx = Math.max(12, inp.targetLiftPx);
      existing.ghostWidth = Math.max(44, inp.ghostWidth);
      existing.scale = clamp(inp.scale, 0.4, 1.8);
      existing.targetStrength = clamp(inp.targetStrength, 0, 1);
      existing.expand += (clamp(inp.expand, 0, 1) - existing.expand) * clamp(safeDt * 10, 0, 1);
      existing.lastSeenFrame = frame;

      if (inp.releasing) {
        existing.status = 'releasing';
      } else if (existing.status === 'releasing') {
        existing.status = 'growing';
      }
    }
  }

  // Any previously registered deformation whose ghost was removed/caught transitions cleanly to 'releasing'
  for (const def of state.deformations.values()) {
    if (def.lastSeenFrame !== frame) {
      def.status = 'releasing';
      def.targetStrength = 0;
    }
  }

  // 2. Advance Global Descent Phase Machine (descends ONCE; never resets while any ghost is active!)
  const hasAnyDeformation = state.deformations.size > 0;

  if (hasActiveGhostInput || hasAnyDeformation) {
    state.hasEverHadDeformation = true;
    state.idleRecoveryDelay = 0;
    if (state.phase === 'idle' || state.phase === 'recovering') {
      state.phase = 'descending';
    }
  }

  if (state.phase === 'descending') {
    // Full-width global descent completes smoothly in ~0.42s
    const descentRate = 2.38;
    state.globalDescentProgress = Math.min(1, state.globalDescentProgress + safeDt * descentRate);
    if (state.globalDescentProgress >= 1) {
      state.globalDescentProgress = 1;
      state.phase = 'active';
    }
  } else if (state.phase === 'active') {
    // Hold the lowered baseline rock-solid while waiting for first ghost OR while ANY ghost/mound exists!
    state.globalDescentProgress = 1;
    if (!hasActiveGhostInput && !hasAnyDeformation && state.hasEverHadDeformation) {
      state.idleRecoveryDelay += safeDt;
      // Short graceful settle beat after all local mounds flatten before smoothly returning to rest
      if (state.idleRecoveryDelay >= 0.35) {
        state.phase = 'recovering';
      }
    }
  } else if (state.phase === 'recovering') {
    // Smooth, controlled return to initial resting horizon once ALL ghosts are gone
    const recoveryRate = 1.55;
    state.globalDescentProgress = Math.max(0, state.globalDescentProgress - safeDt * recoveryRate);
    if (state.globalDescentProgress <= 0) {
      state.globalDescentProgress = 0;
      state.hasEverHadDeformation = false;
      state.phase = 'idle';
    }
  }

  const easedDescent = smoothstep(0, 1, state.globalDescentProgress);
  state.currentGlobalDropPx = state.globalDescentPx * easedDescent;

  // Local upward swells begin smoothly alongside the descending surface so emergence feels
  // continuous and organic (never waiting motionless underwater and then popping upward).
  const moundGate =
    state.phase === 'active'
      ? 1.0
      : state.phase === 'descending'
      ? smoothstep(0.18, 0.88, state.globalDescentProgress)
      : 0.0;

  // 3. Advance each individual persistent local deformation independently
  const completedIds: number[] = [];
  for (const def of state.deformations.values()) {
    const desired = def.status === 'releasing' ? 0 : def.targetStrength * moundGate;
    if (def.status === 'releasing') {
      // Smooth local downward collapse back to the lowered baseline (zero impact on other ghosts!)
      const decayAlpha = 1 - Math.exp(-safeDt * 7.2);
      def.strength += (0 - def.strength) * decayAlpha;
      if (def.strength < 0.008) {
        def.strength = 0;
        def.status = 'completed';
        completedIds.push(def.id);
      }
    } else {
      // Responsive, organic upward swell into the lowered surface
      const rate = desired >= def.strength ? 10.5 : 7.5;
      const alpha = 1 - Math.exp(-safeDt * rate);
      def.strength += (desired - def.strength) * alpha;
      if (def.strength >= 0.94 && desired >= 0.94) {
        def.status = 'active';
      } else {
        def.status = 'growing';
      }
    }
  }

  for (let i = 0; i < completedIds.length; i++) {
    state.deformations.delete(completedIds[i]);
  }

  // 4. Evaluate persistent surface profile across ALL 41 columns (including free corners c = 0 & c = 40!)
  //    persistentBaseY[c]      = currentGlobalDropPx (uniform lowered baseline)
  //    persistentMoundLiftY[c] = additive upward swells of all active persistent ghost deformations
  const baseArr = state.persistentBaseY;
  const liftArr = state.persistentMoundLiftY;
  const maxAllowedLift = state.globalDescentPx + maxTopRisePx * 0.72;
  const linearHeadroom = maxAllowedLift * 0.84;
  const softTailCap = maxAllowedLift * 0.28;

  for (let c = 0; c < cols; c++) {
    baseArr[c] = state.currentGlobalDropPx;
    liftArr[c] = 0;
  }

  if (state.deformations.size > 0) {
    const isNarrow = safeW < 560;
    for (let c = 0; c < cols; c++) {
      const colX = c * cellW;
      let rawAdditiveLift = 0;

      for (const def of state.deformations.values()) {
        if (def.strength <= 0.002) continue;

        const absDx = Math.abs(colX - def.x);
        const expandT = smoothstep(0, 1, def.expand);
        const ghostHalfW = Math.max(22, def.ghostWidth * 0.5);

        // Wide, rounded organic liquid crest strictly WIDER than the ghost body and proportional
        // to ghost width (small -> compact swell, normal -> generous swell, fat -> broad wide swell).
        const crestHalfW = Math.min(
          safeW * (isNarrow ? 0.115 : 0.11),
          Math.max(cellW * 1.12, ghostHalfW * (isNarrow ? 0.96 + 0.20 * expandT : 1.16 + 0.28 * expandT))
        );

        // Broad, smooth liquid shoulders (gentle 14-20deg organic swell, NEVER a narrow pointy peak),
        // sized proportionally to def.ghostWidth so nearby ghosts merge seamlessly while far ghosts
        // (left vs right) still preserve a clear lowered valley between them.
        const minSigma = isNarrow ? Math.max(30, safeW * 0.082) : Math.max(96, safeW * 0.082);
        const maxSigma = isNarrow ? safeW * 0.145 : safeW * 0.195;
        const shoulderSigma = clamp(
          def.ghostWidth * (isNarrow ? 0.72 + 0.18 * expandT : 1.28 + 0.30 * expandT),
          minSigma,
          maxSigma
        );

        let bell: number;
        if (absDx <= crestHalfW) {
          // Soft rounded liquid crown (1.0 at center -> 0.93 at crestHalfW) — smooth & never spiky
          const u = absDx / Math.max(1, crestHalfW);
          bell = 1.0 - 0.07 * u * u;
        } else {
          const over = absDx - crestHalfW;
          const arg = (over * over) / (2 * shoulderSigma * shoulderSigma);
          bell = arg < 9.5 ? 0.93 * Math.exp(-arg) : 0;
        }

        if (bell > 0) {
          rawAdditiveLift += def.targetLiftPx * def.strength * bell;
        }
      }

      // Strictly linear additive for all separated ghosts (zero cross-interference when catching one!),
      // with smooth C-infinity soft-saturation ONLY when adjacent ghosts overlap directly on top of each other.
      liftArr[c] =
        rawAdditiveLift <= linearHeadroom
          ? rawAdditiveLift
          : linearHeadroom + softPosCap(rawAdditiveLift - linearHeadroom, softTailCap);
    }
  }
}

/**
 * Evaluates the exact live persistent surface Y at any world X coordinate (ignoring transient ripples).
 */
export function samplePersistentSurfaceY(
  state: PersistentSwampSurfaceState,
  horizonY: number,
  width: number,
  x: number
): number {
  const cols = state.persistentBaseY.length;
  const safeW = Math.max(1, width);
  const u = clamp(x / safeW, 0, 1) * (cols - 1);
  const c0 = Math.floor(u);
  const c1 = Math.min(cols - 1, c0 + 1);
  const t = u - c0;
  const y0 = state.persistentBaseY[c0] - state.persistentMoundLiftY[c0];
  const y1 = state.persistentBaseY[c1] - state.persistentMoundLiftY[c1];
  return horizonY + y0 + (y1 - y0) * t;
}
