import { getCharacterDefinition } from './characters';
import type { EquippedAccessoriesMap } from './cosmetics';
import type { PaletteColors } from './palette';
import {
  sampleSwampMesh,
  sampleSwampMeshHorizonY,
  type SwampDeformationMesh,
} from './swampDeformationMesh';
import { resolveLiveGhostBaseY, resolveGhostEmergenceCoord } from './swampFlow';
import {
  computeReferenceSpriteDrawRect,
  getLoadedReferenceGhostImage,
  isCoreReferenceGhostKind,
} from './referenceGhostSprites';
import type { GhostEntity, GhostKind, PoolSurfaceState, SpawnPoint } from './types';

export interface MorphPoint {
  x: number;
  y: number;
}

export interface SwampMorphPose {
  /**
   * Unified 7-stage upward liquid-to-ghost transformation progress:
   * 1. Early Bubbling (0.00)     : whole swamp gathers inward toward emergence point
   * 2. Mid Bubbling (0.02..0.28) : gathered swamp mass swells upward into an organic liquid mound
   * 3. Head Forms First          : large rounded ghost head sculpts upward out of the rising mound
   * 4. Broad Body Emerges Next   : broad flowing cloak body widens & rises smoothly beneath the head
   * 5. Melting Tendrils Form Last: irregular pointed melting lower extensions & cloak folds sculpt into the swamp
   * 6. Eyes Become Visible       : bright #CED0DC/#F4DBC5 vertical oval eyes appear cleanly on the head
   * 7. Full Hover Sway           : full ghost sways naturally while remaining seamlessly fused to the swamp
   */
  bodyMorph: number;
  /** 0 = pure organic liquid dome, 1 = full sculpted character silhouette */
  silhouetteBlend: number;
  /** Stage 3 (0..1): head forms FIRST out of the rising swamp mound */
  headFormation: number;
  /** Stage 4 (0..1): broad flowing cloak body emerges NEXT beneath the head */
  bodyFormation: number;
  /** Stage 5 (0..1): irregular pointed melting lower tendrils & cloak folds form LAST */
  tendrilFormation: number;
  /**
   * Vertical eye progression relative to the swamp surface (baseY):
   * - < 0  : tucked / submerging below the swamp surface (clipped cleanly at baseY)
   * - 0..1 : smoothly rides upward with the newly sculpted ghost head to full hover height
   */
  eyeEmergence: number;
  /** Stage 6 (0..1): 0 = eyes hidden/vanished, 1 = eyes fully visible */
  eyeReveal: number;
  /** Horizontal scale of eyes for smooth emerge & short catch-vanish animation */
  eyeScaleX: number;
  /** Vertical openness of eyes (0 = closed/vanished, 1 = full oval) */
  eyeOpenY: number;
  /** Additional base flare width multiplier while morphing/squashing into the swamp */
  baseFlare: number;
  /** Vertical height multiplier applied to the morphed contour */
  heightScale: number;
  /** Visibility/intensity of the #31364C dark outer silhouette contour (0..1; fades smoothly in & out) */
  contourAlpha: number;
  /**
   * 3D depth prominence (0 = subtle distant swamp silhouette, 1 = crisp bold foreground ghost).
   * Always 1.0 for classic emerge ghosts; evolves smoothly with 1/Z depth for approaching ghosts
   * so proximity increases visual prominence, detail, contour clarity & eye presence (not just scale).
   */
  depthProminence: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

function easeInCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * x;
}

/**
 * Subtle, natural cute-spooky blink multiplier while hovering (zero allocations, deterministic per ghost).
 */
function computeIdleBlink(age: number, seed: number): number {
  const period = 2.8 + (seed % 1.1);
  const localT = (age + seed * 0.7) % period;
  const blinkDur = 0.13;
  if (localT > blinkDur) return 1;
  const phase = localT / blinkDur; // 0..1
  const closeAmt = Math.sin(phase * Math.PI);
  return 1 - closeAmt * 0.84;
}

/**
 * Computes the continuous, seam-free 7-stage living-swamp emergence & reabsorption pose:
 * 1. Early Bubbling : whole swamp gathers toward emergence coordinate first (no silhouette, no eyes).
 * 2. Late Bubbling  : gathered swamp mass rises into an organic liquid mound (contour fades in softly).
 * 3. Early Rising   : rising mound sculpts into the ghost's distinct head & body silhouette.
 * 4. Mid-Late Rising: oval eyes (#CED0DC + #F4DBC5 surround) appear onto the newly formed head.
 * 5. Hovering       : full ghost sways gently with natural blinks, lower body fused seamlessly to swamp.
 * 6. Sinking        : body, eyes & dark contour descend and dissolve smoothly back into the swamp.
 * 7. Dying (Caught) : brief eye reaction -> eyes vanish -> raised mass & dark contour merge seamlessly flat.
 */
export function computeSwampMorphPose(
  ghost: GhostEntity,
  surface?: PoolSurfaceState
): SwampMorphPose {
  const p = clamp(ghost.phaseTime / Math.max(0.001, ghost.phaseDuration), 0, 1);
  const handoffMorph = 0.34;
  const depthProminence =
    ghost.isBoss && ghost.boss
      ? clamp(ghost.boss.depthProminence, 0, 1)
      : ghost.movementMode === 'approach' && ghost.approach
      ? ghost.approach.depthProminence !== undefined
        ? clamp(ghost.approach.depthProminence, 0, 1)
        : smoothstep(0.42, 1.57, ghost.approach.perspectiveScale)
      : 1.0;

  if (ghost.lifecycle === 'bubbling') {
    // Stage 2 (early bubbling): ENTIRE interior top border (c = 1..39) descends simultaneously — ZERO ghost silhouette!
    // Stage 3 (mid-late bubbling): full top border stays lowered while 2D interior waves flow toward emergence point.
    // Ghost silhouette, head, and eyes remain strictly invisible (bodyMorph === 0) until global descent finishes!
    return {
      bodyMorph: 0,
      silhouetteBlend: 0,
      headFormation: 0,
      bodyFormation: 0,
      tendrilFormation: 0,
      eyeEmergence: -0.18,
      eyeReveal: 0,
      eyeScaleX: 0.85,
      eyeOpenY: 0.25,
      baseFlare: 1.85,
      heightScale: 1,
      contourAlpha: 0,
      depthProminence,
    };
  }

  if (ghost.lifecycle === 'rising') {
    // Continuous, heavy progressive bottom-to-top emergence across the full 1.5-2.0s ease-out curve:
    // - Early rise (0.00..0.34): upper crown & forehead break smoothly through the rippling swamp
    // - Mid rise   (0.30..0.72): head, eyes & face rise smoothly above the curved waterline
    // - Late rise  (0.50..1.00): torso, arms/accessories & lower cloak folds emerge while lower edge stays submerged
    const emerge = clamp(ghost.emergeProgress, 0, 1.0);
    const bodyMorph = emerge;

    const headFormation = smoothstep(0.06, 0.42, emerge);
    const bodyFormation = smoothstep(0.14, 0.68, emerge);
    const tendrilFormation = smoothstep(0.36, 0.90, emerge);
    const silhouetteBlend = clamp(headFormation * 0.45 + bodyFormation * 0.55, 0, 1);

    const eyeReveal = smoothstep(0.34, 0.62, emerge);
    const eyeOpenY = lerp(0.52, 1.0, smoothstep(0.34, 0.72, emerge));
    const eyeScaleX = lerp(0.92, 1.0, smoothstep(0.34, 0.70, emerge));
    const eyeEmergence = clamp(emerge, 0, 1.0);
    const contourAlpha = smoothstep(0.02, 0.22, emerge);

    return {
      bodyMorph,
      silhouetteBlend,
      headFormation,
      bodyFormation,
      tendrilFormation,
      eyeEmergence,
      eyeReveal,
      eyeScaleX,
      eyeOpenY,
      baseFlare: lerp(1.12, 1.0, clamp(emerge, 0, 1)),
      heightScale: 1,
      contourAlpha,
      depthProminence,
    };
  }

  if (ghost.lifecycle === 'hovering') {
    // Stage 7: full ghost sways naturally while remaining continuously fused to the swamp
    const emerge = clamp(ghost.emergeProgress, 0, 1.12);
    const isApproach = ghost.movementMode === 'approach';
    const bodyMorph = isApproach
      ? handoffMorph + emerge * (1 - handoffMorph)
      : 1.0;

    const headFormation = isApproach ? smoothstep(0.28, 0.56, bodyMorph) : 1.0;
    const bodyFormation = isApproach ? smoothstep(0.48, 0.78, bodyMorph) : 1.0;
    const tendrilFormation = isApproach ? smoothstep(0.66, 0.92, bodyMorph) : 1.0;
    const silhouetteBlend = isApproach
      ? clamp(headFormation * 0.45 + bodyFormation * 0.55, 0, 1)
      : 1.0;
    const eyeReveal = isApproach ? smoothstep(0.46, 0.78, emerge) : 1.0;
    const eyeEmergence = isApproach
      ? 0.32 + clamp(emerge, 0, 1.08) * 0.68
      : 1.0;
    const blink = computeIdleBlink(ghost.age, ghost.wobbleSeed);
    const openBase = isApproach ? lerp(0.32, 1.0, smoothstep(0.46, 0.82, emerge)) : 1.0;

    const approachRootFlare =
      isApproach && ghost.approach
        ? 1.0 + Math.min(0.14, ghost.approach.wakeStrength * 0.14)
        : 1.0;

    return {
      bodyMorph,
      silhouetteBlend,
      headFormation,
      bodyFormation,
      tendrilFormation,
      eyeEmergence,
      eyeReveal,
      eyeScaleX: 1 + (1 - blink) * 0.08,
      eyeOpenY: openBase * blink,
      baseFlare: approachRootFlare,
      heightScale: 1,
      contourAlpha: isApproach ? lerp(0.68, 1.0, smoothstep(0.0, 0.40, emerge)) : 1.0,
      depthProminence,
    };
  }

  if (ghost.lifecycle === 'sinking') {
    // Missed ghost plays the SAME seamless swamp reabsorption sequence as a caught ghost
    // (smooth downward body collapse, base melt flare, tendril dissolve, gradual #31364C contour fade,
    // and clean eye submerge/close — without the startled catch-tap eye pop).
    const emerge = clamp(ghost.emergeProgress, 0, 1);
    const collapseP = 1 - emerge; // 0 = full ghost, 1 = completely merged back into flat swamp
    const bodyMorph = Math.max(0, Math.pow(emerge, 0.94));
    const headFormation = smoothstep(0.18, 0.56, bodyMorph);
    const bodyFormation = smoothstep(0.42, 0.78, bodyMorph);
    const tendrilFormation =
      smoothstep(0.58, 0.90, bodyMorph) * (1 - smoothstep(0.14, 0.58, collapseP));
    const silhouetteBlend = clamp(headFormation * 0.45 + bodyFormation * 0.55, 0, 1);

    // Eyes descend smoothly with the collapsing head and slip cleanly beneath the swamp waterline clip
    const eyeEmergence = lerp(-0.26, 1.0, emerge);
    const eyeReveal = emerge > 0.01 ? 1 : 0;
    const eyeScaleX = lerp(0.90, 1.0, emerge);
    const eyeOpenY = lerp(0.84, 1.0, smoothstep(0.0, 0.25, emerge));

    // Step 4: Dark #31364C outer contour fades out progressively ahead of final flat merge
    const contourAlpha =
      smoothstep(0.06, 0.52, bodyMorph) * (1 - smoothstep(0.36, 0.90, collapseP));

    return {
      bodyMorph,
      silhouetteBlend,
      headFormation,
      bodyFormation,
      tendrilFormation,
      eyeEmergence,
      eyeReveal,
      eyeScaleX,
      eyeOpenY,
      baseFlare: lerp(1.0, 1.60, smoothstep(0.0, 0.92, collapseP)),
      heightScale: 1,
      contourAlpha,
      depthProminence,
    };
  }

  // lifecycle === 'dying' (caught! — unified 8-step catch & swamp reabsorption choreography)
  // Step 2 (p = 0.00..0.18): Brief, expressive startled eye reaction (wide pop -> crisp squeeze)
  // Step 3 (p = 0.14..0.96): Ghost body slumps & collapses smoothly downward into the swamp
  // Step 4 (p = 0.22..0.88): #31364C outer contour & cloak folds fade away gradually
  // Steps 5-8: Raised swamp mound lowers and gathered mass spreads outward across the basin
  const startEmerge = clamp(ghost.deathStartEmerge, 0.12, 1.12);
  const startMorph = clamp(
    handoffMorph + startEmerge * (1 - handoffMorph),
    0.2,
    1.08
  );
  const startEye = clamp(0.32 + startEmerge * 0.68, 0.22, 1.08);

  const reactionEnd = 0.16;
  const vanishEnd = 0.44;
  let eyeReveal: number;
  let eyeScaleX: number;
  let eyeOpenY: number;

  if (p < reactionEnd) {
    // Expressive startled wide-squash eye reaction immediately upon single-tap catch
    const rt = easeOutCubic(p / reactionEnd);
    eyeReveal = 1;
    eyeScaleX = lerp(1.0, 1.28, rt);
    eyeOpenY = lerp(1.0, 0.62, rt);
  } else if (p < vanishEnd) {
    const vt = (p - reactionEnd) / (vanishEnd - reactionEnd);
    const smoothVt = easeInCubic(vt);
    eyeReveal = Math.max(0, 1 - smoothVt);
    eyeScaleX = lerp(1.28, 0.22, smoothVt);
    eyeOpenY = Math.max(0, lerp(0.62, 0, easeOutCubic(vt)));
  } else {
    eyeReveal = 0;
    eyeScaleX = 0.2;
    eyeOpenY = 0;
  }

  // Step 3: Hold brief impact recoil during eye reaction, then smoothly collapse downward & melt wide
  // Boss plays a slightly longer dramatic tremor-hold before majestically sinking back into the swamp
  const recoilEnd = ghost.isBoss ? 0.28 : 0.18;
  let bodyMorph: number;
  let baseFlare: number;
  if (p < recoilEnd) {
    const st = easeOutCubic(p / recoilEnd);
    const bossPulse = ghost.isBoss ? Math.sin(p * 42) * 0.04 : 0;
    bodyMorph = lerp(startMorph, startMorph * 0.90, st) + bossPulse;
    baseFlare = lerp(1.0, ghost.isBoss ? 1.32 : 1.24, st);
  } else {
    const meltT = (p - recoilEnd) / (1 - recoilEnd);
    const smoothCollapse = meltT * meltT * (2.2 - 1.2 * meltT);
    bodyMorph = Math.max(0, lerp(startMorph * 0.90, 0, clamp(smoothCollapse, 0, 1)));
    baseFlare = lerp(ghost.isBoss ? 1.32 : 1.24, 1.66, smoothstep(0.0, 0.95, meltT));
  }

  const headFormation = smoothstep(0.18, 0.56, bodyMorph);
  const bodyFormation = smoothstep(0.42, 0.78, bodyMorph);
  const tendrilFormation =
    smoothstep(0.58, 0.90, bodyMorph) * (1 - smoothstep(0.16, 0.54, p));
  const eyeEmergence = lerp(startEye, startEye * 0.58, clamp(p / vanishEnd, 0, 1));
  const silhouetteBlend = clamp(headFormation * 0.45 + bodyFormation * 0.55, 0, 1);

  // Step 4: Smooth, gradual #31364C outer contour fade as the body melts back into #768872 swamp
  const contourAlpha =
    smoothstep(0.05, 0.46, bodyMorph) * (1 - smoothstep(0.24, 0.88, p));

  return {
    bodyMorph,
    silhouetteBlend,
    headFormation,
    bodyFormation,
    tendrilFormation,
    eyeEmergence,
    eyeReveal,
    eyeScaleX,
    eyeOpenY,
    baseFlare,
    heightScale: 1,
    contourAlpha,
    depthProminence,
  };
}

/**
 * 21-point normalized contour profiles running continuously from far-left swamp root (index 0)
 * over the crown apex (index 10) to far-right swamp root (index 20).
 *
 * Coordinate space:
 * - x: half-width units (-1.0 .. +1.0 nominal body width, roots flare smoothly to +/-1.24..1.48)
 * - y: height units (0.0 = swamp surface root, -1.0 = full crown apex)
 *
 * Indices 0 and 20 ALWAYS sit strictly at y = 0.0 with horizontal tangents, guaranteeing
 * zero gap, zero floating bottom edge, and zero sharp junction line with the swamp.
 */
type Profile21 = readonly (readonly [number, number])[];

const DOME_PROFILE: Profile21 = [
  [-1.92, 0.0],
  [-1.58, -0.010],
  [-1.26, -0.036],
  [-0.98, -0.078],
  [-0.76, -0.128],
  [-0.58, -0.176],
  [-0.44, -0.214],
  [-0.32, -0.244],
  [-0.21, -0.264],
  [-0.10, -0.276],
  [0.0, -0.280],
  [0.10, -0.276],
  [0.21, -0.264],
  [0.32, -0.244],
  [0.44, -0.214],
  [0.58, -0.176],
  [0.76, -0.128],
  [0.98, -0.078],
  [1.26, -0.036],
  [1.58, -0.010],
  [1.92, 0.0],
];

/**
 * Stage 3 intermediate profile: the large, smooth rounded ghost HEAD rises and takes shape
 * FIRST out of the gathered liquid swamp mound before the broad flowing cloak body unfurls!
 */
const HEAD_PROFILE: Profile21 = [
  [-1.60, 0.0],
  [-1.28, -0.018],
  [-0.98, -0.085],
  [-0.78, -0.19],
  [-0.73, -0.32],
  [-0.74, -0.46],
  [-0.74, -0.60],
  [-0.67, -0.74],
  [-0.52, -0.84],
  [-0.28, -0.885],
  [0.0, -0.90],
  [0.28, -0.885],
  [0.52, -0.84],
  [0.67, -0.74],
  [0.74, -0.60],
  [0.74, -0.46],
  [0.73, -0.32],
  [0.78, -0.19],
  [0.98, -0.085],
  [1.28, -0.018],
  [1.60, 0.0],
];

const CHARACTER_PROFILES: Record<GhostKind, Profile21> = {
  // 1. Normal Hayalet (Top-Left reference): flowing sheet-like armless ghost draping into pointed fabric folds
  normal: [
    [-1.12, 0.0],
    [-1.08, -0.07],
    [-1.02, -0.19],
    [-0.95, -0.34],
    [-0.86, -0.50],
    [-0.76, -0.66],
    [-0.68, -0.80],
    [-0.56, -0.90],
    [-0.38, -0.968],
    [-0.18, -0.996],
    [0.02, -1.0],
    [0.22, -0.994],
    [0.42, -0.960],
    [0.59, -0.888],
    [0.70, -0.77],
    [0.76, -0.61],
    [0.83, -0.45],
    [0.91, -0.29],
    [0.99, -0.15],
    [1.04, -0.06],
    [1.08, 0.0],
  ],

  // 2. Küçük Hayalet (Top-Middle reference): short, compact, plump rounded dome/bell silhouette
  small: [
    [-0.98, 0.0],
    [-0.96, -0.06],
    [-0.92, -0.17],
    [-0.89, -0.32],
    [-0.86, -0.48],
    [-0.82, -0.63],
    [-0.75, -0.78],
    [-0.61, -0.89],
    [-0.42, -0.962],
    [-0.21, -0.995],
    [0.0, -1.0],
    [0.21, -0.995],
    [0.42, -0.962],
    [0.61, -0.89],
    [0.75, -0.78],
    [0.82, -0.63],
    [0.86, -0.48],
    [0.89, -0.32],
    [0.92, -0.17],
    [0.96, -0.06],
    [0.98, 0.0],
  ],

  // 3. Uzun Hayalet (Top-Right reference): tall, narrow, elongated vertical sheet silhouette flaring into pleated folds at the bottom
  tall: [
    [-0.98, 0.0],
    [-0.94, -0.06],
    [-0.82, -0.15],
    [-0.68, -0.27],
    [-0.61, -0.42],
    [-0.60, -0.58],
    [-0.61, -0.74],
    [-0.56, -0.87],
    [-0.42, -0.955],
    [-0.22, -0.994],
    [0.0, -1.0],
    [0.22, -0.994],
    [0.42, -0.955],
    [0.56, -0.87],
    [0.61, -0.74],
    [0.60, -0.58],
    [0.61, -0.42],
    [0.68, -0.27],
    [0.82, -0.15],
    [0.94, -0.06],
    [0.98, 0.0],
  ],

  // 4. Şişman Hayalet (Bottom-Left reference): wide, heavy, smooth armless bulbous pear silhouette
  //    with distinctly narrower rounded head curving smoothly into a wide plump round belly
  fat: [
    [-1.08, 0.0],
    [-1.18, -0.08],
    [-1.25, -0.20],
    [-1.25, -0.35],
    [-1.10, -0.50],
    [-0.82, -0.63],
    [-0.65, -0.76],
    [-0.54, -0.88],
    [-0.38, -0.962],
    [-0.19, -0.996],
    [0.0, -1.0],
    [0.19, -0.996],
    [0.38, -0.962],
    [0.54, -0.88],
    [0.65, -0.76],
    [0.82, -0.63],
    [1.10, -0.50],
    [1.25, -0.35],
    [1.25, -0.20],
    [1.18, -0.08],
    [1.08, 0.0],
  ],

  // 5. Hızlı Hayalet (Bottom-Middle reference): dynamic diagonal forward-flying aerodynamic
  //    swooping silhouette flowing sharply backward to the left
  approacher: [
    [-1.34, 0.0],
    [-1.36, -0.08],
    [-1.34, -0.20],
    [-1.22, -0.33],
    [-0.96, -0.48],
    [-0.66, -0.63],
    [-0.38, -0.78],
    [-0.14, -0.89],
    [0.08, -0.962],
    [0.28, -0.996],
    [0.48, -1.0],
    [0.68, -0.96],
    [0.84, -0.86],
    [0.92, -0.71],
    [0.93, -0.55],
    [0.86, -0.39],
    [0.75, -0.25],
    [0.68, -0.14],
    [0.72, -0.06],
    [0.82, -0.02],
    [0.94, 0.0],
  ],

  // 6. Nadir Hayalet (Bottom-Right reference — Swamp Ghost King): broad tattered-cloak shoulders +
  //    smooth royal crown base (crisp 5-prong Swamp Crown sculpted in drawCharacterBackAccents)
  rare: [
    [-1.08, 0.0],
    [-1.06, -0.07],
    [-1.04, -0.18],
    [-1.02, -0.35],
    [-0.98, -0.53],
    [-0.74, -0.66],
    [-0.58, -0.78],
    [-0.58, -0.90],
    [-0.36, -0.91],
    [-0.18, -0.92],
    [0.0, -0.92],
    [0.18, -0.92],
    [0.36, -0.91],
    [0.58, -0.90],
    [0.58, -0.78],
    [0.74, -0.66],
    [0.98, -0.53],
    [1.02, -0.35],
    [1.04, -0.18],
    [1.06, -0.07],
    [1.08, 0.0],
  ],

  // 7. Dev Hayalet (Level 11): compact rounded head perched atop huge muscular shoulders
  giant: [
    [-1.56, 0.0],
    [-1.26, -0.024],
    [-1.08, -0.15],
    [-1.12, -0.32],
    [-1.24, -0.50],
    [-1.18, -0.68],
    [-0.92, -0.78],
    [-0.56, -0.84],
    [-0.44, -0.94],
    [-0.24, -0.992],
    [0.0, -1.0],
    [0.24, -0.992],
    [0.44, -0.94],
    [0.56, -0.84],
    [0.92, -0.78],
    [1.18, -0.68],
    [1.24, -0.50],
    [1.12, -0.32],
    [1.08, -0.15],
    [1.26, -0.024],
    [1.56, 0.0],
  ],

  // 8. Korkunç Hayalet (Level 12): hunched spooky predator with iconic curled top-left head wisp
  scary: [
    [-1.44, 0.0],
    [-1.16, -0.024],
    [-1.00, -0.15],
    [-0.90, -0.31],
    [-0.86, -0.49],
    [-0.84, -0.66],
    [-0.80, -0.80],
    [-0.98, -0.88],
    [-0.68, -0.95],
    [-0.32, -0.992],
    [0.02, -1.0],
    [0.32, -0.98],
    [0.58, -0.92],
    [0.76, -0.80],
    [0.86, -0.64],
    [0.90, -0.48],
    [0.91, -0.34],
    [0.94, -0.22],
    [1.02, -0.14],
    [1.16, -0.024],
    [1.44, 0.0],
  ],

  // 9. Bilgin Hayalet (Level 13): smooth gentle robed ghost with rounded head for mortarboard & glasses
  scholar: [
    [-1.42, 0.0],
    [-1.16, -0.022],
    [-1.00, -0.14],
    [-0.92, -0.30],
    [-0.86, -0.47],
    [-0.80, -0.64],
    [-0.74, -0.79],
    [-0.62, -0.90],
    [-0.42, -0.96],
    [-0.20, -0.99],
    [0.02, -0.995],
    [0.24, -0.988],
    [0.46, -0.95],
    [0.66, -0.88],
    [0.76, -0.75],
    [0.82, -0.60],
    [0.88, -0.45],
    [0.94, -0.29],
    [1.02, -0.14],
    [1.16, -0.022],
    [1.42, 0.0],
  ],

  // 10. Ateşli Hayalet (Level 14): dynamic agile silhouette wrapped in flickering flame aura
  fiery: [
    [-1.42, 0.0],
    [-1.14, -0.022],
    [-0.96, -0.14],
    [-0.88, -0.30],
    [-0.82, -0.47],
    [-0.78, -0.63],
    [-0.74, -0.78],
    [-0.60, -0.90],
    [-0.40, -0.96],
    [-0.20, -0.99],
    [0.0, -1.0],
    [0.20, -0.99],
    [0.40, -0.96],
    [0.60, -0.90],
    [0.74, -0.78],
    [0.78, -0.63],
    [0.82, -0.47],
    [0.88, -0.30],
    [0.96, -0.14],
    [1.14, -0.022],
    [1.42, 0.0],
  ],

  // 11. Şakacı Hayalet (Level 15): plump smooth playful ghost with mischievous face
  prankster: [
    [-1.42, 0.0],
    [-1.14, -0.022],
    [-0.98, -0.14],
    [-0.92, -0.30],
    [-0.88, -0.47],
    [-0.84, -0.64],
    [-0.76, -0.80],
    [-0.60, -0.91],
    [-0.38, -0.97],
    [-0.18, -0.995],
    [0.0, -1.0],
    [0.18, -0.995],
    [0.38, -0.97],
    [0.60, -0.91],
    [0.76, -0.80],
    [0.84, -0.64],
    [0.88, -0.47],
    [0.92, -0.30],
    [0.98, -0.14],
    [1.14, -0.022],
    [1.42, 0.0],
  ],

  // 12. Zengin Hayalet (Level 16): smooth plump happy ghost carrying crown, gold beads & money sack
  wealthy: [
    [-1.48, 0.0],
    [-1.22, -0.022],
    [-1.08, -0.15],
    [-1.02, -0.31],
    [-0.94, -0.48],
    [-0.86, -0.64],
    [-0.76, -0.79],
    [-0.60, -0.90],
    [-0.40, -0.96],
    [-0.20, -0.99],
    [0.0, -1.0],
    [0.20, -0.99],
    [0.40, -0.96],
    [0.60, -0.90],
    [0.76, -0.79],
    [0.86, -0.64],
    [0.94, -0.48],
    [1.02, -0.31],
    [1.08, -0.15],
    [1.22, -0.022],
    [1.48, 0.0],
  ],
  angry_boss: [
    [-1.42, 0.0],
    [-1.16, -0.025],
    [-0.98, -0.16],
    [-0.94, -0.34],
    [-0.86, -0.52],
    [-0.78, -0.68],
    [-0.66, -0.82],
    [-0.50, -0.92],
    [-0.32, -0.98],
    [-0.16, -1.01],
    [0.0, -1.02],
    [0.16, -1.01],
    [0.32, -0.98],
    [0.50, -0.92],
    [0.66, -0.82],
    [0.78, -0.68],
    [0.86, -0.52],
    [0.94, -0.34],
    [0.98, -0.16],
    [1.16, -0.025],
    [1.42, 0.0],
  ],
  poison_balloon: [
    [-1.48, 0.0],
    [-1.22, -0.024],
    [-1.02, -0.18],
    [-1.06, -0.36],
    [-1.08, -0.54],
    [-1.02, -0.70],
    [-0.88, -0.84],
    [-0.66, -0.94],
    [-0.42, -0.99],
    [-0.20, -1.01],
    [0.0, -1.02],
    [0.20, -1.01],
    [0.42, -0.99],
    [0.66, -0.94],
    [0.88, -0.84],
    [1.02, -0.70],
    [1.08, -0.54],
    [1.06, -0.36],
    [1.02, -0.18],
    [1.22, -0.024],
    [1.48, 0.0],
  ],
  swamp_monster: [
    [-1.62, 0.0],
    [-1.36, -0.03],
    [-1.18, -0.16],
    [-1.08, -0.32],
    [-0.96, -0.48],
    [-0.86, -0.64],
    [-0.74, -0.79],
    [-0.56, -0.91],
    [-0.36, -0.98],
    [-0.18, -1.01],
    [0.0, -1.02],
    [0.18, -1.01],
    [0.36, -0.98],
    [0.56, -0.91],
    [0.74, -0.79],
    [0.86, -0.64],
    [0.96, -0.48],
    [1.08, -0.32],
    [1.18, -0.16],
    [1.36, -0.03],
    [1.62, 0.0],
  ],
};

interface OvalEyeSpec {
  /** Horizontal center offset for asymmetrical/leaning silhouettes (0 for centered species) */
  centerNx: number;
  /** Horizontal half-spacing from face center in half-width units */
  spacingNx: number;
  /** Target full-height Y position above swamp surface (negative normalized height) */
  anchorNy: number;
  /** Horizontal radius multiplier */
  rxScale: number;
  /** Vertical radius multiplier */
  ryScale: number;
  /** Expressive symmetrical oval tilt in radians */
  tiltRad: number;
}

/**
 * Species-tuned face anchor & eye proportions.
 */
const OVAL_EYE_SPECS: Record<GhostKind, OvalEyeSpec> = {
  normal: { centerNx: 0.06, spacingNx: 0.28, anchorNy: -0.73, rxScale: 9.2, ryScale: 11.4, tiltRad: 0.04 },
  small: { centerNx: 0.02, spacingNx: 0.30, anchorNy: -0.71, rxScale: 11.4, ryScale: 12.6, tiltRad: 0.04 },
  tall: { centerNx: 0.0, spacingNx: 0.27, anchorNy: -0.81, rxScale: 9.0, ryScale: 7.4, tiltRad: 0.0 },
  fat: { centerNx: 0.0, spacingNx: 0.21, anchorNy: -0.79, rxScale: 7.4, ryScale: 8.6, tiltRad: 0.05 },
  approacher: { centerNx: 0.42, spacingNx: 0.23, anchorNy: -0.59, rxScale: 8.4, ryScale: 9.4, tiltRad: 0.05 },
  rare: { centerNx: 0.0, spacingNx: 0.23, anchorNy: -0.71, rxScale: 10.6, ryScale: 11.6, tiltRad: 0.0 },
  giant: { centerNx: 0.0, spacingNx: 0.15, anchorNy: -0.86, rxScale: 5.2, ryScale: 7.4, tiltRad: 0.0 },
  scary: { centerNx: 0.08, spacingNx: 0.28, anchorNy: -0.74, rxScale: 10.4, ryScale: 11.4, tiltRad: 0.12 },
  scholar: { centerNx: 0.04, spacingNx: 0.26, anchorNy: -0.73, rxScale: 9.6, ryScale: 9.6, tiltRad: 0.0 },
  fiery: { centerNx: 0.0, spacingNx: 0.24, anchorNy: -0.71, rxScale: 9.4, ryScale: 8.6, tiltRad: 0.14 },
  prankster: { centerNx: 0.0, spacingNx: 0.26, anchorNy: -0.73, rxScale: 9.8, ryScale: 8.2, tiltRad: 0.0 },
  wealthy: { centerNx: 0.0, spacingNx: 0.22, anchorNy: -0.73, rxScale: 6.4, ryScale: 8.8, tiltRad: 0.0 },
  angry_boss: { centerNx: 0.0, spacingNx: 0.24, anchorNy: -0.76, rxScale: 10.2, ryScale: 10.8, tiltRad: 0.14 },
  poison_balloon: { centerNx: 0.0, spacingNx: 0.26, anchorNy: -0.64, rxScale: 10.4, ryScale: 9.6, tiltRad: 0.12 },
  swamp_monster: { centerNx: 0.0, spacingNx: 0.22, anchorNy: -0.72, rxScale: 9.8, ryScale: 10.2, tiltRad: 0.16 },
};

export interface HorizonMeniscusBridge {
  leftOuter: MorphPoint;
  leftCtrl1: MorphPoint;
  leftCtrl2: MorphPoint;
  leftAttach: MorphPoint;
  leftUpperStartIdx: number;
  rightUpperEndIdx: number;
  rightAttach: MorphPoint;
  rightCtrl1: MorphPoint;
  rightCtrl2: MorphPoint;
  rightOuter: MorphPoint;
}

export interface EvaluatedSwampGhost {
  pose: SwampMorphPose;
  baseX: number;
  baseY: number;
  halfW: number;
  fullH: number;
  contour: MorphPoint[];
  /** Computed live world-space center of the left & right oval eyes */
  eyeCenters: readonly [MorphPoint, MorphPoint];
  /** Live transformed head anchor for accurate silhouette & scepter placement */
  transformPoint: (nx: number, ny: number) => MorphPoint;
  /** Optional C1 tangent-matched liquid meniscus connecting the ghost directly to the deformed swamp horizon */
  meniscus: HorizonMeniscusBridge | null;
}

/**
 * Evaluates the exact world-space contour points and live oval-eye centers of a living-swamp
 * morphing ghost, optionally coupled directly to the live 2D SwampDeformationMesh so the
 * swamp surface itself physically rises and transforms into the ghost silhouette.
 */
export function evaluateMorphContour(
  ghost: GhostEntity,
  spawn: SpawnPoint,
  surface?: PoolSurfaceState,
  nowSeconds = 0,
  mesh?: SwampDeformationMesh
): EvaluatedSwampGhost {
  const def = getCharacterDefinition(ghost.kind);
  const pose = computeSwampMorphPose(ghost, surface);
  const s = spawn.scale;

  const width = 104 * s * def.widthScale;
  const height = 172 * s * def.heightScale;
  const halfW = width * 0.5;
  const cappedRiseFactor = Math.min(1.14, Math.max(0.98, def.riseHeightFactor));
  const fullH = height * cappedRiseFactor;

  // Lock BOTH horizontal baseX and vertical baseY to the exact canonical shared emergence
  // coordinates so the swamp top-edge U-channel reaches (baseX, baseY) with zero circular drift!
  const liveSpawnX = spawn.x + (ghost.dodgeOffsetX ?? 0);
  let meshCenterDispY = 0;
  if (mesh) {
    const sample = sampleSwampMesh(mesh, liveSpawnX, spawn.y);
    meshCenterDispY = sample.dispY;
  }

  const baseX = mesh
    ? resolveGhostEmergenceCoord(liveSpawnX, 0, mesh.width).centerX
    : liveSpawnX;
  const baseY = resolveLiveGhostBaseY(
    spawn,
    ghost.movementMode,
    mesh,
    Boolean(ghost.isBoss),
    fullH,
    ghost.dodgeOffsetX ?? 0
  );

  const charProfile = CHARACTER_PROFILES[ghost.kind];
  const m = clamp(pose.bodyMorph, 0, 1.18);
  const hf = pose.headFormation;
  const bf = pose.bodyFormation;

  const domeHeightRatio = clamp(m / 0.34, 0, 1);
  const headHeightRatio = clamp((m - 0.08) / 0.72, 0, 1.0);
  const charHeightRatio = clamp((m - 0.12) / 0.88, 0, 1.15);

  const safeScaleX = clamp(ghost.scaleX || 1, 0.58, 1.48);
  const safeScaleY = clamp(ghost.scaleY || 1, 0.54, 1.52);
  const leanRad = clamp(ghost.tilt || 0, -0.35, 0.35);
  const swayOffsetX = (ghost.offsetX || 0) * s;
  const bobOffsetY = (ghost.offsetY || 0) * s;

  const liquidPhase = nowSeconds * 3.2 + ghost.wobbleSeed;

  // Perspective silhouette looming for approaching ghosts:
  // Distant ghosts hold a slightly sleeker narrow profile; foreground approachers broaden subtly
  // through the upper cloak & shoulders so proximity changes visual form, not just uniform scale.
  const upperLoomX =
    ghost.movementMode === 'approach'
      ? lerp(0.92, 1.08, pose.depthProminence)
      : 1.0;

  const transformPoint = (nx: number, ny: number): MorphPoint => {
    const hNorm = clamp(-ny, 0, 1.15);
    // Rooted bend weight: strictly 0 at hNorm = 0 so the base NEVER detaches from the swamp!
    const flex = Math.pow(hNorm, 1.32);

    const loomFactor = lerp(1.0, upperLoomX, smoothstep(0.18, 0.78, hNorm));
    const baseWidthMix =
      lerp(pose.baseFlare, safeScaleX, smoothstep(0.0, 0.35, hNorm)) * loomFactor;
    let px = nx * halfW * baseWidthMix;
    let py = ny * fullH * lerp(1.0, safeScaleY, smoothstep(0.0, 0.25, hNorm));

    if (flex > 0.001) {
      const bendAngle = leanRad * flex;
      const cosA = Math.cos(bendAngle);
      const sinA = Math.sin(bendAngle);
      const rx = px * cosA - py * sinA;
      const ry = px * sinA + py * cosA;
      px = rx + swayOffsetX * flex;
      py = Math.min(0, ry + bobOffsetY * flex * 0.72);

      const shimmer = Math.sin(liquidPhase + hNorm * 4.2) * 1.4 * s * flex * (1 - flex * 0.45);
      px += shimmer;

      // Uzun Hayalet: gentle tall fabric sway (keeps elongated straight sheet silhouette)
      if (ghost.kind === 'tall' && pose.bodyFormation > 0.08) {
        const sWave =
          Math.sin(hNorm * Math.PI * 1.4 - nowSeconds * 2.4 + ghost.wobbleSeed) *
          1.4 *
          s *
          flex *
          (1 - flex * 0.3) *
          pose.bodyFormation;
        px += sWave;
      }

      // Brief snappy recoil tremor on non-lethal hits for multi-hit ghosts (Uzun / Şişman)
      if (!ghost.isBoss && ghost.hitRecoilTimer > 0.01) {
        const dmgFrac = clamp(ghost.hitRecoilTimer / 0.22, 0, 1);
        px += Math.sin(nowSeconds * 76) * 3.8 * s * flex * dmgFrac;
      }
    }

    return {
      x: baseX + px,
      y: baseY + py,
    };
  };

  // Sequential 3-profile morphing:
  // Stage 2 -> pure liquid DOME_PROFILE
  // Stage 3 -> head sculpts FIRST into HEAD_PROFILE (large rounded dome)
  // Stage 4 -> broad flowing cloak body unfurls NEXT into CHARACTER_PROFILES[kind]
  const contour: MorphPoint[] = new Array(DOME_PROFILE.length);
  for (let i = 0; i < DOME_PROFILE.length; i++) {
    const [dx, dy] = DOME_PROFILE[i];
    const [hx, hy] = HEAD_PROFILE[i];
    const [cx, cy] = charProfile[i];

    const nxHead = lerp(dx, hx, hf);
    const nx = lerp(nxHead, cx, bf);

    const domeY = dy * domeHeightRatio;
    const headY = hy * headHeightRatio;
    const charY = cy * charHeightRatio;
    const nyHead = lerp(domeY, headY, hf);
    const ny = i === 0 || i === DOME_PROFILE.length - 1 ? 0 : lerp(nyHead, charY, bf);

    if (i === 0 || i === DOME_PROFILE.length - 1) {
      contour[i] = {
        x: baseX + nx * halfW * pose.baseFlare,
        y: baseY,
      };
    } else {
      const pt = transformPoint(nx, ny);
      if (mesh && (i <= 2 || i >= DOME_PROFILE.length - 3)) {
        const edgeSample = sampleSwampMesh(mesh, pt.x, spawn.y);
        const weight = i === 1 || i === DOME_PROFILE.length - 2 ? 0.36 : 0.20;
        pt.y += clamp((edgeSample.dispY - meshCenterDispY) * weight, -5 * s, 5 * s);
      }
      contour[i] = pt;
    }
  }

  // Compute live world-space positions for the two oval eyes:
  // - Below/at waterline (eyeEmergence <= 0): smoothly rising out from under or sinking below baseY
  // - Above waterline (eyeEmergence > 0): smoothly riding upward along the living ghost column
  const eyeSpec = OVAL_EYE_SPECS[ghost.kind];
  const unit = Math.min(halfW * 0.021, fullH * 0.0115);
  const eyeRy = eyeSpec.ryScale * unit;
  // Subtle horizontal gaze lead synchronized with gentle left-right sway
  const gazeLeadPx = Math.sin(nowSeconds * 2.1 + ghost.wobbleSeed) * 1.8 * s * clamp(pose.eyeEmergence, 0, 1);

  const computeEyeCenter = (side: -1 | 1): MorphPoint => {
    const faceOffset = eyeSpec.centerNx * pose.bodyFormation;
    const nx = faceOffset + side * eyeSpec.spacingNx;
    if (pose.eyeEmergence <= 0) {
      // Smooth sub-surface vertical travel: 0 sits just peeking at waterline, -0.26 sits fully under surface
      const subT = clamp(-pose.eyeEmergence / 0.26, 0, 1);
      return {
        x: baseX + nx * halfW * 0.92,
        y: baseY + lerp(-eyeRy * 0.12, eyeRy * 1.45, subT),
      };
    }
    const targetNy = eyeSpec.anchorNy * clamp(pose.eyeEmergence, 0, 1.12);
    const pt = transformPoint(nx, targetNy);
    // Ensure early peeking eyes stay gently lifted above waterline even before body reaches full height
    const minPeekY = baseY - eyeRy * 0.22;
    return {
      x: pt.x + gazeLeadPx,
      y: Math.min(minPeekY, pt.y),
    };
  };

  const eyeCenters: readonly [MorphPoint, MorphPoint] = [
    computeEyeCenter(-1),
    computeEyeCenter(1),
  ];

  const eyeMidY = (eyeCenters[0].y + eyeCenters[1].y) * 0.5;
  const isMidOrNearApproach =
    ghost.movementMode === 'approach' &&
    (ghost.approach?.depthCurve ?? 0) > 0.16;
  const meniscus =
    mesh && !isMidOrNearApproach
      ? computeHorizonMeniscusBridge(contour, baseX, baseY, halfW, pose, s, mesh, eyeMidY)
      : null;

  return {
    pose,
    baseX,
    baseY,
    halfW,
    fullH,
    contour,
    eyeCenters,
    transformPoint,
    meniscus,
  };
}

interface FlankHorizonAttachment {
  point: MorphPoint;
  upperIdx: number;
}

/**
 * Finds the exact point along an ordered flank slice of the contour where the rising silhouette
 * reaches `targetLiftPx` above the live deformed swamp horizon, along with the adjacent upper
 * contour vertex index for seamless outer-contour continuity.
 */
function findFlankHorizonAttachment(
  contour: readonly MorphPoint[],
  indices: readonly number[],
  mesh: SwampDeformationMesh,
  targetLiftPx: number
): FlankHorizonAttachment | null {
  for (let k = 0; k < indices.length - 1; k++) {
    const idxA = indices[k];
    const idxB = indices[k + 1];
    const a = contour[idxA];
    const b = contour[idxB];
    const hA = sampleSwampMeshHorizonY(mesh, a.x) - targetLiftPx;
    const hB = sampleSwampMeshHorizonY(mesh, b.x) - targetLiftPx;
    const dA = a.y - hA; // > 0 below target line, <= 0 above target line
    const dB = b.y - hB;
    if (dA >= 0 && dB <= 0) {
      const span = dA - dB;
      const t = span > 0.001 ? clamp(dA / span, 0, 1) : 0.5;
      return {
        point: {
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
        },
        upperIdx: idxB,
      };
    }
    if (dA <= 0) {
      return {
        point: a,
        upperIdx: idxA,
      };
    }
  }
  return null;
}

/**
 * Computes C1 tangent-continuous liquid meniscus shoulders fusing the rising ghost's lower trunk
 * directly into the live 2D deformed swamp horizon curve so the swamp itself seamlessly transforms
 * upward into the ghost silhouette with zero pinched corners or separation seams.
 */
function computeHorizonMeniscusBridge(
  contour: readonly MorphPoint[],
  baseX: number,
  baseY: number,
  halfW: number,
  pose: SwampMorphPose,
  scale: number,
  mesh: SwampDeformationMesh,
  eyeMidY: number
): HorizonMeniscusBridge | null {
  if (pose.bodyMorph <= 0.02 || contour.length < 21) return null;

  const centerHorizonY = sampleSwampMeshHorizonY(mesh, baseX);

  // Engage C1 horizon meniscus bridges whenever the ghost's silhouette rises through the
  // top-border mound (top & upper-mid spawns fuse directly into the continuous contour curve!);
  // deeper interior ghosts keep their full reference silhouette rooted directly inside the swamp.
  let minY = Infinity;
  for (let i = 0; i < contour.length; i++) {
    if (contour[i].y < minY) minY = contour[i].y;
  }

  const riseAboveHorizon = centerHorizonY - minY;
  // Engage seamless C1 horizon meniscus fillets the moment the rising mound/silhouette crosses the horizon
  if (riseAboveHorizon <= 1.2 * scale) return null;

  const depthBelowLiveHorizon = baseY - centerHorizonY;
  // Fuse ghosts whose lower torso actually intersects the deformed top edge; deeper mid/front
  // foreground ghosts emerge organically inside the swamp interior via drawSwampImmersionBase.
  const maxMeniscusDepth =
    riseAboveHorizon > 12 * scale ? Math.max(96 * scale, 88) : Math.max(72 * scale, 66);
  if (depthBelowLiveHorizon > maxMeniscusDepth) return null;

  // Keep attachment strictly low-profile right at the natural waterline so the swamp NEVER
  // climbs up the ghost's sides like a pointed tent or volcano mountain.
  const eyesAboveHorizon = eyeMidY < centerHorizonY - 3 * scale;
  const maxLiftBelowEyes = eyesAboveHorizon
    ? Math.max(1.5 * scale, centerHorizonY - (eyeMidY + 3 * scale))
    : 6 * scale;
  const attachLift = Math.min(11 * scale, riseAboveHorizon * 0.14, maxLiftBelowEyes);
  const leftIndices = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const rightIndices = [20, 19, 18, 17, 16, 15, 14, 13, 12, 11];

  const leftHit = findFlankHorizonAttachment(contour, leftIndices, mesh, attachLift);
  const rightHit = findFlankHorizonAttachment(contour, rightIndices, mesh, attachLift);
  if (!leftHit || !rightHit || leftHit.upperIdx > rightHit.upperIdx) return null;

  const leftAttach = leftHit.point;
  const rightAttach = rightHit.point;

  const morphWeight = 0.72 + 0.28 * clamp(pose.bodyMorph, 0, 1);
  // Subtle, tight organic surface-tension fillet hugging the ghost's true contour (NO volcano skirt!)
  const baseSkirtSpan = halfW * (0.44 + 0.16 * clamp(pose.baseFlare - 1, 0, 0.5)) * morphWeight;
  const minSkirtSpan = Math.max(12 * scale, halfW * 0.28);

  const liveMinX = Math.max(0, mesh.dispX[0] + 4);
  const liveMaxX = Math.min(mesh.width, mesh.width + mesh.dispX[mesh.cols - 1] - 4);

  // Adapt each flank's outer meniscus span cleanly to deep U-channel walls so the fillet
  // hugs the lower channel curve without climbing across the open channel above the ghost!
  const findWallSpan = (attachX: number, attachY: number, dir: -1 | 1): number => {
    let span = baseSkirtSpan;
    const maxWallAboveAttach = 10 * scale;
    for (let iter = 0; iter < 4; iter++) {
      const testX = clamp(attachX + dir * span, liveMinX, liveMaxX);
      const testY = sampleSwampMeshHorizonY(mesh, testX);
      if (testY >= attachY - maxWallAboveAttach) break;
      span = Math.max(minSkirtSpan, span * 0.72);
    }
    return span;
  };

  const leftSpan = findWallSpan(leftAttach.x, leftAttach.y, -1);
  const rightSpan = findWallSpan(rightAttach.x, rightAttach.y, 1);
  const leftOuterX = clamp(leftAttach.x - leftSpan, liveMinX, liveMaxX);
  const rightOuterX = clamp(rightAttach.x + rightSpan, liveMinX, liveMaxX);
  const leftOuterY = sampleSwampMeshHorizonY(mesh, leftOuterX);
  const rightOuterY = sampleSwampMeshHorizonY(mesh, rightOuterX);

  // Finite-difference horizon tangent slopes (dy/dx) for exact C1 continuity with the curved swamp wave
  const eps = 6;
  const slopeL =
    (sampleSwampMeshHorizonY(mesh, Math.min(liveMaxX, leftOuterX + eps)) -
      sampleSwampMeshHorizonY(mesh, Math.max(liveMinX, leftOuterX - eps))) /
    (2 * eps);
  const slopeR =
    (sampleSwampMeshHorizonY(mesh, Math.min(liveMaxX, rightOuterX + eps)) -
      sampleSwampMeshHorizonY(mesh, Math.max(liveMinX, rightOuterX - eps))) /
    (2 * eps);

  const actualSpanL = Math.max(12, leftAttach.x - leftOuterX);
  const actualSpanR = Math.max(12, rightOuterX - rightAttach.x);

  // Compute exact ghost-flank downward tangents at leftAttach & rightAttach so the rising liquid
  // sweeps seamlessly UP into the ghost silhouette with zero shoulder elbow or double-contour gap!
  const leftNext = contour[Math.min(10, leftHit.upperIdx + 1)];
  const ldx = leftNext.x - leftAttach.x;
  const ldy = leftNext.y - leftAttach.y;
  const lLen = Math.hypot(ldx, ldy) || 1;
  const lHandle = Math.min(actualSpanL * 0.56, Math.max(14 * scale, attachLift * 0.74));

  const rightPrev = contour[Math.max(10, rightHit.upperIdx - 1)];
  const rdx = rightPrev.x - rightAttach.x;
  const rdy = rightPrev.y - rightAttach.y;
  const rLen = Math.hypot(rdx, rdy) || 1;
  const rHandle = Math.min(actualSpanR * 0.56, Math.max(14 * scale, attachLift * 0.74));

  // Keep control handles cleanly aligned with both upward mound slopes and deep foreground surfaces
  // so the meniscus fillet hugs the swamp curve with exact C1 continuity and zero double-line seam.
  const leftFloorCeilingY = Math.max(centerHorizonY, baseY, leftOuterY) + 4.0;
  const rightFloorCeilingY = Math.max(centerHorizonY, baseY, rightOuterY) + 4.0;

  return {
    leftOuter: { x: leftOuterX, y: leftOuterY },
    leftCtrl1: {
      x: leftOuterX + actualSpanL * 0.48,
      y: Math.min(leftFloorCeilingY, leftOuterY + slopeL * actualSpanL * 0.48),
    },
    leftCtrl2: {
      x: Math.min(leftAttach.x, leftAttach.x - (ldx / lLen) * lHandle),
      y: Math.min(leftFloorCeilingY, Math.max(leftAttach.y + 3, leftAttach.y - (ldy / lLen) * lHandle)),
    },
    leftAttach,
    leftUpperStartIdx: leftHit.upperIdx,
    rightUpperEndIdx: rightHit.upperIdx,
    rightAttach,
    rightCtrl1: {
      x: Math.max(rightAttach.x, rightAttach.x - (rdx / rLen) * rHandle),
      y: Math.min(rightFloorCeilingY, Math.max(rightAttach.y + 3, rightAttach.y - (rdy / rLen) * rHandle)),
    },
    rightCtrl2: {
      x: rightOuterX - actualSpanR * 0.48,
      y: Math.min(rightFloorCeilingY, rightOuterY - slopeR * actualSpanR * 0.48),
    },
    rightOuter: { x: rightOuterX, y: rightOuterY },
  };
}

/**
 * Computes the smooth upward swamp-horizon lift at any screen X caused by nearby rising ghosts,
 * so the swamp horizon itself visibly swells and connects organically with emerging silhouettes.
 */
export function computeHorizonSwell(
  screenX: number,
  horizonY: number,
  ghosts: readonly GhostEntity[],
  spawnById: ReadonlyMap<number, SpawnPoint>,
  surfaceById: ReadonlyMap<number, PoolSurfaceState>
): number {
  let totalLift = 0;

  for (let i = 0; i < ghosts.length; i++) {
    const g = ghosts[i];
    const sp = spawnById.get(g.spawnId);
    if (!sp) continue;

    const distBelowHorizon = sp.y - horizonY;
    const influenceDepth = 185 * sp.scale;
    if (distBelowHorizon > influenceDepth) continue;

    const pose = computeSwampMorphPose(g, surfaceById.get(g.spawnId));
    if (pose.bodyMorph <= 0.02) continue;

    const depthWeight = Math.max(0, 1 - Math.max(0, distBelowHorizon) / influenceDepth);
    const sigma = Math.max(46, 78 * sp.scale);
    const dx = screenX - sp.x;
    const bell = Math.exp(-(dx * dx) / (2 * sigma * sigma));
    const lift = bell * depthWeight * depthWeight * (8 + pose.bodyMorph * 16) * sp.scale;
    totalLift += lift;
  }

  return Math.min(34, totalLift);
}

/**
 * Appends Catmull-Rom cubic Bézier segments between contour indices [startIdx .. endIdx]
 * onto the active path (assumes the pen is already at or smoothly arriving into pts[startIdx]).
 */
function appendContourSplineRange(
  ctx: CanvasRenderingContext2D,
  pts: readonly MorphPoint[],
  startIdx: number,
  endIdx: number,
  tension = 0.22
): void {
  const n = pts.length;
  for (let i = startIdx; i < endIdx; i++) {
    const p0 = i === 0 ? pts[0] : pts[i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = i + 2 < n ? pts[i + 2] : pts[n - 1];

    const t1x = (p2.x - p0.x) * tension;
    const t1y = i === 0 ? 0 : (p2.y - p0.y) * tension;
    const t2x = (p3.x - p1.x) * tension;
    const t2y = i === n - 2 ? 0 : (p3.y - p1.y) * tension;

    ctx.bezierCurveTo(
      p1.x + t1x,
      p1.y + t1y,
      p2.x - t2x,
      p2.y - t2y,
      p2.x,
      p2.y
    );
  }
}

/**
 * Traces a silky-smooth Catmull-Rom cubic Bézier spline through the open 21-point contour,
 * clamping start and end tangents strictly horizontal so the silhouette merges into the
 * #768872 swamp surface with a 0-degree liquid meniscus (zero corner, zero seam).
 * When `closeRoot` is false, leaves the bottom base completely open for crisp outer-contour stroking.
 */
function traceLiquidContourPath(
  ctx: CanvasRenderingContext2D,
  pts: readonly MorphPoint[],
  baseY: number,
  rootDepthPx: number,
  tension = 0.22,
  closeRoot = true
): void {
  const n = pts.length;
  if (n < 3) return;

  ctx.beginPath();
  if (closeRoot) {
    ctx.moveTo(pts[0].x, baseY + rootDepthPx);
    ctx.lineTo(pts[0].x, pts[0].y);
  } else {
    ctx.moveTo(pts[0].x, pts[0].y);
  }

  appendContourSplineRange(ctx, pts, 0, n - 1, tension);

  if (closeRoot) {
    ctx.lineTo(pts[n - 1].x, baseY + rootDepthPx);
    ctx.closePath();
  }
}

/**
 * Traces ONE single unbroken outer silhouette curve fusing the deformed swamp horizon,
 * concave left meniscus, upper ghost silhouette, and concave right meniscus back onto the horizon.
 * Used identically for the #31364C outer contour stroke (open) and the #768872 liquid fill (closed)
 * so the swamp horizon and rising ghost share ONE continuous seam-free emergence outline.
 */
function traceUnifiedMeniscusSilhouette(
  ctx: CanvasRenderingContext2D,
  pts: readonly MorphPoint[],
  meniscus: HorizonMeniscusBridge,
  tension: number,
  skirtBottomY: number | null
): void {
  ctx.beginPath();
  if (skirtBottomY !== null) {
    ctx.moveTo(meniscus.leftOuter.x, skirtBottomY);
    ctx.lineTo(meniscus.leftOuter.x, meniscus.leftOuter.y);
  } else {
    ctx.moveTo(meniscus.leftOuter.x, meniscus.leftOuter.y);
  }

  ctx.bezierCurveTo(
    meniscus.leftCtrl1.x,
    meniscus.leftCtrl1.y,
    meniscus.leftCtrl2.x,
    meniscus.leftCtrl2.y,
    meniscus.leftAttach.x,
    meniscus.leftAttach.y
  );

  const startIdx = meniscus.leftUpperStartIdx;
  const endIdx = meniscus.rightUpperEndIdx;
  const firstUpper = pts[startIdx];
  if (
    Math.abs(firstUpper.x - meniscus.leftAttach.x) > 0.25 ||
    Math.abs(firstUpper.y - meniscus.leftAttach.y) > 0.25
  ) {
    ctx.lineTo(firstUpper.x, firstUpper.y);
  }

  appendContourSplineRange(ctx, pts, startIdx, endIdx, tension);

  const lastUpper = pts[endIdx];
  if (
    Math.abs(meniscus.rightAttach.x - lastUpper.x) > 0.25 ||
    Math.abs(meniscus.rightAttach.y - lastUpper.y) > 0.25
  ) {
    ctx.lineTo(meniscus.rightAttach.x, meniscus.rightAttach.y);
  }

  ctx.bezierCurveTo(
    meniscus.rightCtrl1.x,
    meniscus.rightCtrl1.y,
    meniscus.rightCtrl2.x,
    meniscus.rightCtrl2.y,
    meniscus.rightOuter.x,
    meniscus.rightOuter.y
  );

  if (skirtBottomY !== null) {
    ctx.lineTo(meniscus.rightOuter.x, skirtBottomY);
    ctx.closePath();
  }
}

/**
 * Samples the exact Catmull-Rom cubic Bézier spline of `pts` into densely-spaced points and renders
 * a sleek, variable-width #31364C emergence contour strictly outside the ghost's true silhouette:
 * - Refined thickness (~2.0-2.3px) around the head & upper body so it never feels overly thick or sticker-like.
 * - Progressively thins AND fades in opacity down the lower flanks so the ghost blends naturally
 *   into the #768872 swamp with ZERO blunt horizontal feet, ZERO round hole, and ZERO oval platform.
 */
let taperedBufCap = 0;
let taperedSx = new Float32Array(0);
let taperedSy = new Float32Array(0);
let taperedOuterX = new Float32Array(0);
let taperedOuterY = new Float32Array(0);
let taperedInnerX = new Float32Array(0);
let taperedInnerY = new Float32Array(0);

function ensureTaperedScratch(count: number): void {
  if (count <= taperedBufCap) return;
  taperedBufCap = count;
  taperedSx = new Float32Array(count);
  taperedSy = new Float32Array(count);
  taperedOuterX = new Float32Array(count);
  taperedOuterY = new Float32Array(count);
  taperedInnerX = new Float32Array(count);
  taperedInnerY = new Float32Array(count);
}

function drawTaperedEmergenceContour(
  ctx: CanvasRenderingContext2D,
  pts: readonly MorphPoint[],
  baseY: number,
  maxOuterPx: number,
  contourAlpha: number,
  tension: number,
  c: PaletteColors
): void {
  const n = pts.length;
  if (n < 3 || maxOuterPx <= 0.25 || contourAlpha <= 0.015) return;

  const subSteps = 3;
  const totalSamples = (n - 1) * subSteps + 1;
  ensureTaperedScratch(totalSamples);
  const sx = taperedSx;
  const sy = taperedSy;

  let minY = baseY;
  let outIdx = 0;

  for (let i = 0; i < n - 1; i++) {
    const p0 = i === 0 ? pts[0] : pts[i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = i + 2 < n ? pts[i + 2] : pts[n - 1];

    const t1x = (p2.x - p0.x) * tension;
    const t1y = i === 0 ? 0 : (p2.y - p0.y) * tension;
    const t2x = (p3.x - p1.x) * tension;
    const t2y = i === n - 2 ? 0 : (p3.y - p1.y) * tension;

    const c1x = p1.x + t1x;
    const c1y = p1.y + t1y;
    const c2x = p2.x - t2x;
    const c2y = p2.y - t2y;

    const steps = i === n - 2 ? subSteps : subSteps - 1;
    for (let st = 0; st <= steps; st++) {
      const t = st / subSteps;
      const omt = 1 - t;
      const omt2 = omt * omt;
      const t2 = t * t;
      const x =
        omt2 * omt * p1.x +
        3 * omt2 * t * c1x +
        3 * omt * t2 * c2x +
        t2 * t * p2.x;
      const y =
        omt2 * omt * p1.y +
        3 * omt2 * t * c1y +
        3 * omt * t2 * c2y +
        t2 * t * p2.y;
      sx[outIdx] = x;
      sy[outIdx] = y;
      if (y < minY) minY = y;
      outIdx++;
    }
  }

  const peakHeight = Math.max(14, baseY - minY);
  const outerX = taperedOuterX;
  const outerY = taperedOuterY;
  const innerX = taperedInnerX;
  const innerY = taperedInnerY;

  for (let k = 0; k < outIdx; k++) {
    const prev = k > 0 ? k - 1 : 0;
    const next = k < outIdx - 1 ? k + 1 : outIdx - 1;
    const tx = sx[next] - sx[prev];
    const ty = sy[next] - sy[prev];
    const len = Math.hypot(tx, ty) || 1;
    // Outward normal for clockwise left-to-right arch over the crown
    const nx = ty / len;
    const ny = -tx / len;

    // Preserve a crisp, unbroken outer contour ALL THE WAY down to the swamp immersion waterline
    // (never vanishing prematurely into the swamp color above the waterline!), tapering away cleanly
    // only below the submerged waterline overlap so there is zero duplicate outline or abrupt cut.
    const hNorm = clamp((baseY - sy[k]) / peakHeight, 0, 1);
    const widthTaper = smoothstep(0.03, 0.14, hNorm);
    const outW = maxOuterPx * widthTaper;
    const inW = widthTaper > 0.02 ? 1.4 * widthTaper : 0;

    outerX[k] = sx[k] + nx * outW;
    outerY[k] = sy[k] + ny * outW;
    innerX[k] = sx[k] - nx * inW;
    innerY[k] = sy[k] - ny * inW;
  }

  // Strictly solid #31364C from centralized CSS variable (--color-ghost-edge); zero gradients, zero hardcoded rgba
  ctx.save();
  ctx.globalAlpha = clamp(contourAlpha, 0, 1);
  ctx.fillStyle = c.ghostEdge;
  ctx.beginPath();
  ctx.moveTo(outerX[0], outerY[0]);
  for (let k = 1; k < outIdx; k++) {
    ctx.lineTo(outerX[k], outerY[k]);
  }
  for (let k = outIdx - 1; k >= 0; k--) {
    ctx.lineTo(innerX[k], innerY[k]);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws a crisp, flat-matte tapered quadratic ribbon using solid `c.ghostEdge` (#31364C):
 * starts at width `wStart` and smoothly widens/narrows to `wEnd` (zero gradients, zero hardcoded rgba).
 */
function drawSolidTaperedQuadRibbon(
  ctx: CanvasRenderingContext2D,
  p0: MorphPoint,
  ctrl: MorphPoint,
  p1: MorphPoint,
  wStart: number,
  wEnd: number,
  steps = 8
): void {
  const leftX: number[] = [];
  const leftY: number[] = [];
  const rightX: number[] = [];
  const rightY: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const omt = 1 - t;
    const x = omt * omt * p0.x + 2 * omt * t * ctrl.x + t * t * p1.x;
    const y = omt * omt * p0.y + 2 * omt * t * ctrl.y + t * t * p1.y;
    const dx = 2 * omt * (ctrl.x - p0.x) + 2 * t * (p1.x - ctrl.x);
    const dy = 2 * omt * (ctrl.y - p0.y) + 2 * t * (p1.y - ctrl.y);
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const halfW = lerp(wStart, wEnd, smoothstep(0, 1, t)) * 0.5;
    leftX.push(x + nx * halfW);
    leftY.push(y + ny * halfW);
    rightX.push(x - nx * halfW);
    rightY.push(y - ny * halfW);
  }

  ctx.beginPath();
  ctx.moveTo(leftX[0], leftY[0]);
  for (let i = 1; i <= steps; i++) {
    ctx.lineTo(leftX[i], leftY[i]);
  }
  for (let i = steps; i >= 0; i--) {
    ctx.lineTo(rightX[i], rightY[i]);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * Stage 6 Reference Sculptural Cloak Drapery, Under-Cloak Hollow Shadows & Asymmetric Melting Drips:
 * Faithfully reproduces Panel 6 & the original green ghost reference in crisp flat-vector style:
 * - Clean, bold, cohesive #31364C under-cloak shadow clefts (left under-sleeve, curved central fold,
 *   and sweeping diagonal right-flank drape) with ZERO noisy sawtooth zigzag comb lines!
 * - Smooth billowing #768872 cloak skirt panels arching cleanly over the dark under-hem.
 * - 3 varied, organic, asymmetric melting drip-tongues fusing seamlessly into the #768872 swamp.
 * Strictly flat-matte 5-color palette (ZERO gradients, ZERO hardcoded rgba, ZERO bottom gap).
 */
function drawLowerMeltingTendrils(
  ctx: CanvasRenderingContext2D,
  ghost: GhostEntity,
  evalData: EvaluatedSwampGhost,
  nowSeconds: number,
  c: PaletteColors,
  strokePx: number
): void {
  // Normal Hayalet & Nadir Hayalet carry sculptural dark #31364C under-cloak shadows & melting drips
  if (ghost.kind !== 'normal' && ghost.kind !== 'rare') return;

  const { pose, transformPoint } = evalData;
  const tf = clamp(pose.tendrilFormation, 0, 1);
  const detailClarity =
    ghost.movementMode === 'approach' ? lerp(0.45, 1.0, pose.depthProminence) : 1.0;
  const alpha = clamp(pose.contourAlpha * tf * detailClarity, 0, 1);
  if (alpha <= 0.02) return;

  const hScale = clamp((pose.bodyMorph - 0.12) / 0.88, 0.25, 1.15);
  const phase = nowSeconds * 1.9 + ghost.wobbleSeed;
  const widthBias = 0.98;
  const drapeRise = lerp(0.18, 1.0, tf);

  const tp = (nx: number, ny: number): MorphPoint =>
    transformPoint(nx * widthBias, ny * hScale);

  const sway1 = Math.sin(phase) * 0.014 * tf;
  const sway2 = Math.cos(phase * 0.84 + 1.4) * 0.014 * tf;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Sculptural dark under-cloak shadow wedges for the Swamp King's tattered royal cape
  type ShadowWedgeSpec = readonly [
    apexNx: number,
    apexNy: number,
    leftCtrlNx: number,
    leftCtrlNy: number,
    leftFootNx: number,
    leftFootNy: number,
    midArchNx: number,
    midArchNy: number,
    rightFootNx: number,
    rightFootNy: number,
    rightCtrlNx: number,
    rightCtrlNy: number,
  ];

  const shadowWedges: readonly ShadowWedgeSpec[] = [
    [-0.64, -0.46, -0.78, -0.32, -0.92, -0.19, -0.82, -0.23, -0.70, -0.21, -0.66, -0.33],
    [-0.12, -0.38, -0.16, -0.27, -0.20, -0.18, -0.06, -0.22, 0.06, -0.19, 0.02, -0.29],
    [0.54, -0.52, 0.72, -0.36, 0.84, -0.20, 0.94, -0.22, 1.02, -0.18, 0.88, -0.34],
  ];

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = c.ghostEdge;
  for (let i = 0; i < shadowWedges.length; i++) {
    const [ax, ay, lcx, lcy, lfx, lfy, max, may, rfx, rfy, rcx, rcy] = shadowWedges[i];
    const apex = tp(ax, lerp(lfy, ay, tf) * drapeRise);
    const lCtrl = tp(lcx, lerp(lfy, lcy, tf) * drapeRise);
    const lFoot = tp(lfx + sway1, lfy * drapeRise);
    const midArch = tp(max, may * drapeRise);
    const rFoot = tp(rfx + sway2, rfy * drapeRise);
    const rCtrl = tp(rcx, lerp(rfy, rcy, tf) * drapeRise);

    ctx.beginPath();
    ctx.moveTo(apex.x, apex.y);
    ctx.quadraticCurveTo(lCtrl.x, lCtrl.y, lFoot.x, lFoot.y);
    ctx.quadraticCurveTo(midArch.x, midArch.y, rFoot.x, rFoot.y);
    ctx.quadraticCurveTo(rCtrl.x, rCtrl.y, apex.x, apex.y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const archStrokeW = Math.max(2.0, strokePx * 0.82);

  const lcStart = tp(-0.74, -0.22 * drapeRise);
  const lcDipCtrl = tp(-0.54 + sway1, -0.15 * drapeRise);
  const lcTip = tp(-0.38 + sway1, -0.12 * drapeRise);
  const lcReturnCtrl = tp(-0.26, -0.15 * drapeRise);
  const lcEnd = tp(-0.14, -0.21 * drapeRise);

  const rcStart = tp(0.24, -0.21 * drapeRise);
  const rcMid = tp(0.54 + sway2, -0.16 * drapeRise);
  const rcEnd = tp(0.86, -0.22 * drapeRise);

  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = c.ghostBody;

  ctx.beginPath();
  ctx.moveTo(lcStart.x, lcStart.y);
  ctx.quadraticCurveTo(lcDipCtrl.x, lcDipCtrl.y, lcTip.x, lcTip.y);
  ctx.quadraticCurveTo(lcReturnCtrl.x, lcReturnCtrl.y, lcEnd.x, lcEnd.y);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(rcStart.x, rcStart.y);
  ctx.quadraticCurveTo(rcMid.x, rcMid.y, rcEnd.x, rcEnd.y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = alpha * 0.62;
  ctx.fillStyle = c.ghostEdge;

  drawSolidTaperedQuadRibbon(ctx, lcStart, lcDipCtrl, lcTip, archStrokeW * 0.78, 0.35, 7);
  drawSolidTaperedQuadRibbon(ctx, lcTip, lcReturnCtrl, lcEnd, 0.35, archStrokeW * 0.78, 7);
  drawSolidTaperedQuadRibbon(ctx, rcStart, rcMid, rcEnd, archStrokeW * 0.72, archStrokeW * 0.64, 8);
  ctx.restore();

  ctx.restore();
}

/**
 * Draws species-specific flat-vector silhouette extensions BEFORE the unified #768872 fill pass
 * (outlined in #31364C first, then filled seamlessly in #768872 so limbs/crowns fuse organically
 * with zero internal seam):
 * - Normal Hayalet: cute raised waving right arm silhouette
 * - Hızlı Hayalet: horizontal speed lines & flat-vector dash puffs trailing behind
 * - Nadir Hayalet: ornate crown pearl tips & diagonal royal scepter outline + #F4DBC5 4-point sparkles
 */
function drawCharacterBackAccents(
  ctx: CanvasRenderingContext2D,
  ghost: GhostEntity,
  evalData: EvaluatedSwampGhost,
  scale: number,
  nowSeconds: number,
  c: PaletteColors,
  outerContourHalfPx: number,
  contourAlpha: number
): void {
  const { pose, transformPoint } = evalData;
  if (pose.bodyFormation <= 0.30 || contourAlpha <= 0.02) return;

  const grow = smoothstep(0.30, 0.86, pose.bodyFormation);
  const hScale = clamp((pose.bodyMorph - 0.12) / 0.88, 0, 1.15);
  const strokeW = Math.max(2.2, outerContourHalfPx * 1.08);
  const tp = (nx: number, ny: number): MorphPoint => transformPoint(nx, ny * hScale);

  // 1. Normal Hayalet (Top-Left reference): cute small curled hood tip poking out on upper-left head (NO arms)
  if (ghost.kind === 'normal') {
    const tipBaseTop = tp(-0.54, -0.89);
    const tipApex = tp(lerp(-0.62, -0.82, grow), -0.86);
    const tipCurl = tp(lerp(-0.66, -0.86, grow), -0.80);
    const tipBaseBot = tp(-0.66, -0.79);

    ctx.save();
    ctx.globalAlpha = clamp(contourAlpha * grow, 0, 1);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = strokeW * 1.7;
    ctx.fillStyle = c.ghostBody;

    ctx.beginPath();
    ctx.moveTo(tipBaseTop.x, tipBaseTop.y);
    ctx.quadraticCurveTo(tipApex.x, tipApex.y, tipCurl.x, tipCurl.y);
    ctx.quadraticCurveTo(tp(-0.74, -0.78).x, tp(-0.74, -0.78).y, tipBaseBot.x, tipBaseBot.y);
    ctx.closePath();
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fill();
    ctx.restore();
    return;
  }

  // 1b. Uzun Hayalet (Top-Right reference): compact cute rounded swirl curl perched cleanly atop head
  if (ghost.kind === 'tall') {
    const swL = tp(-0.14, -0.985);
    const swArcL = tp(-0.08, lerp(-1.00, -1.045, grow));
    const swPeak = tp(0.06, lerp(-1.00, -1.058, grow));
    const swDip = tp(0.06, lerp(-1.00, -1.028, grow));
    const swCurl = tp(0.24, lerp(-0.995, -1.032, grow));
    const swR = tp(0.22, -0.98);

    ctx.save();
    ctx.globalAlpha = clamp(contourAlpha * grow, 0, 1);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = strokeW * 1.55;
    ctx.fillStyle = c.ghostBody;

    ctx.beginPath();
    ctx.moveTo(swL.x, swL.y);
    ctx.quadraticCurveTo(swArcL.x, swArcL.y, swPeak.x, swPeak.y);
    ctx.quadraticCurveTo(swDip.x, swDip.y, swCurl.x, swCurl.y);
    ctx.quadraticCurveTo(tp(0.30, -0.995).x, tp(0.30, -0.995).y, swR.x, swR.y);
    ctx.closePath();
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fill();
    ctx.restore();
    return;
  }

  // 2. Hızlı Hayalet (Bottom-Middle reference): two flowing red headband ribbon tails streaming backward to the left
  if (ghost.kind === 'approacher') {
    const ribbonAlpha = clamp(contourAlpha * grow * lerp(0.55, 1.0, pose.depthProminence), 0, 1);
    if (ribbonAlpha <= 0.03) return;
    const flutter1 = Math.sin(nowSeconds * 11 + ghost.wobbleSeed) * 0.032;
    const flutter2 = Math.cos(nowSeconds * 9.5 + ghost.wobbleSeed + 1.1) * 0.036;

    ctx.save();
    ctx.globalAlpha = ribbonAlpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.fillStyle = '#B83B3B';
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(1.9, strokeW * 0.92);

    // Upper flowing red headband ribbon tail
    const r1BaseT = tp(-0.20, -0.84);
    const r1MidT = tp(-0.76, -0.84 + flutter1);
    const r1Tip = tp(-1.26, -0.95 + flutter1 * 1.4);
    const r1MidB = tp(-0.78, -0.74 + flutter1);
    const r1BaseB = tp(-0.26, -0.76);
    ctx.beginPath();
    ctx.moveTo(r1BaseT.x, r1BaseT.y);
    ctx.quadraticCurveTo(r1MidT.x, r1MidT.y, r1Tip.x, r1Tip.y);
    ctx.quadraticCurveTo(r1MidB.x, r1MidB.y, r1BaseB.x, r1BaseB.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Lower flowing red headband ribbon tail
    const r2BaseT = tp(-0.28, -0.77);
    const r2MidT = tp(-0.72, -0.68 + flutter2);
    const r2Tip = tp(-1.14, -0.64 + flutter2 * 1.3);
    const r2MidB = tp(-0.74, -0.58 + flutter2);
    const r2BaseB = tp(-0.34, -0.70);
    ctx.beginPath();
    ctx.moveTo(r2BaseT.x, r2BaseT.y);
    ctx.quadraticCurveTo(r2MidT.x, r2MidT.y, r2Tip.x, r2Tip.y);
    ctx.quadraticCurveTo(r2MidB.x, r2MidB.y, r2BaseB.x, r2BaseB.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
    return;
  }

  // 3. Nadir Hayalet & Level 10 Rare Ghost Boss (Bottom-Right reference): crisp 5-prong dripping Swamp Crown
  //    with 5 distinct ball finials & diagonal dark scepter silhouette
  if (ghost.kind === 'rare') {
    const isBoss = Boolean(ghost.isBoss);
    const bossClarity = isBoss ? lerp(0.36, 1.0, pose.depthProminence) : 1.0;
    const accentEdge = outerContourHalfPx * (isBoss ? 1.02 : 0.92) * grow;
    const crownTips: ReadonlyArray<readonly [number, number, number]> = [
      [-0.68, -1.02, 4.1],
      [-0.36, -1.06, 4.3],
      [0.0, -1.13, 4.9],
      [0.36, -1.06, 4.3],
      [0.68, -1.02, 4.1],
    ];
    const staffStart = tp(-0.34, -0.14);
    const staffEnd = tp(lerp(0.12, 0.96, grow), lerp(-0.42, -0.75, grow));

    ctx.save();
    ctx.globalAlpha = clamp(contourAlpha * bossClarity, 0, 1);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Crisp 5-prong Swamp Crown body
    const crPts: ReadonlyArray<readonly [number, number]> = [
      [-0.58, -0.84],
      [-0.68, -1.01],
      [-0.49, -0.92],
      [-0.36, -1.05],
      [-0.17, -0.93],
      [0.0, -1.12],
      [0.17, -0.93],
      [0.36, -1.05],
      [0.49, -0.92],
      [0.68, -1.01],
      [0.58, -0.84],
    ];
    ctx.beginPath();
    for (let i = 0; i < crPts.length; i++) {
      const pt = tp(crPts[i][0], crPts[i][1]);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.closePath();
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = accentEdge * 2.1;
    ctx.stroke();
    ctx.fillStyle = c.ghostBody;
    ctx.globalAlpha = 1;
    ctx.fill();
    ctx.globalAlpha = clamp(contourAlpha * bossClarity, 0, 1);

    // 5-point crown ball finial outlines
    ctx.fillStyle = c.ghostEdge;
    for (let i = 0; i < crownTips.length; i++) {
      const [tx, ty, tr] = crownTips[i];
      const pt = tp(tx, ty);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, tr * scale * grow + accentEdge, 0, Math.PI * 2);
      ctx.fill();
    }

    // Diagonal dark scepter silhouette outline behind shoulder
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = (isBoss ? 7.8 : 7.0) * scale * grow + accentEdge * 1.8;
    ctx.beginPath();
    ctx.moveTo(staffStart.x, staffStart.y);
    ctx.lineTo(staffEnd.x, staffEnd.y);
    ctx.stroke();

    // Glazed donut scepter finial outer silhouette
    const donutR = (isBoss ? 16.6 : 15.0) * scale * grow;
    ctx.beginPath();
    ctx.arc(staffEnd.x, staffEnd.y, donutR + accentEdge * 0.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    return;
  }

  // 4. Dev Hayalet (Level 11): huge hulking muscular arms & clenched fists hanging on both sides
  if (ghost.kind === 'giant') {
    const flexWave = Math.sin(nowSeconds * 2.4 + ghost.wobbleSeed) * 0.03 * grow;
    ctx.save();
    ctx.globalAlpha = clamp(contourAlpha * grow, 0, 1);
    ctx.fillStyle = c.ghostBody;
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = strokeW * 1.85;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (const side of [-1, 1] as const) {
      const shTop = tp(side * 0.86, -0.74);
      const shoulder = tp(side * lerp(1.06, 1.46, grow), -0.70 + flexWave);
      const forearm = tp(side * lerp(1.10, 1.56, grow), -0.44 + flexWave * 0.6);
      const fistOut = tp(side * lerp(1.02, 1.42, grow), -0.22);
      const fistIn = tp(side * lerp(0.84, 1.06, grow), -0.22);
      const armPit = tp(side * 0.88, -0.46);
      ctx.beginPath();
      ctx.moveTo(shTop.x, shTop.y);
      ctx.quadraticCurveTo(shoulder.x, shoulder.y, forearm.x, forearm.y);
      ctx.quadraticCurveTo(
        tp(side * lerp(1.14, 1.54, grow), -0.28).x,
        tp(side * lerp(1.14, 1.54, grow), -0.28).y,
        fistOut.x,
        fistOut.y
      );
      ctx.quadraticCurveTo(
        tp(side * lerp(0.92, 1.24, grow), -0.14).x,
        tp(side * lerp(0.92, 1.24, grow), -0.14).y,
        fistIn.x,
        fistIn.y
      );
      ctx.quadraticCurveTo(
        tp(side * lerp(0.94, 1.12, grow), -0.34).x,
        tp(side * lerp(0.94, 1.12, grow), -0.34).y,
        armPit.x,
        armPit.y
      );
      ctx.closePath();
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fill();
      ctx.globalAlpha = clamp(contourAlpha * grow, 0, 1);

      // Muscle bicep crease + clenched fist knuckle lines
      ctx.lineWidth = Math.max(1.8, strokeW * 0.82);
      const biA = tp(side * lerp(0.98, 1.22, grow), -0.58 + flexWave);
      const biB = tp(side * lerp(1.04, 1.36, grow), -0.46);
      ctx.beginPath();
      ctx.moveTo(biA.x, biA.y);
      ctx.quadraticCurveTo(tp(side * lerp(1.08, 1.38, grow), -0.54).x, tp(side * lerp(1.08, 1.38, grow), -0.54).y, biB.x, biB.y);
      ctx.stroke();

      const knA = tp(side * lerp(0.92, 1.18, grow), -0.26);
      const knB = tp(side * lerp(0.98, 1.30, grow), -0.20);
      ctx.beginPath();
      ctx.moveTo(knA.x, knA.y);
      ctx.lineTo(knB.x, knB.y);
      ctx.stroke();
      ctx.lineWidth = strokeW * 1.85;
    }
    ctx.restore();
    return;
  }

  // 5. Korkunç Hayalet (Level 12): hunched gnarled arms ending in 3 curved spooky claw fingers
  if (ghost.kind === 'scary') {
    const attackPulse = ghost.attackTimer && ghost.attackTimer > 0
      ? Math.sin(clamp(ghost.attackTimer / 0.36, 0, 1) * Math.PI)
      : 0;
    const reach = lerp(0.98, 1.38 + attackPulse * 0.24, grow);
    ctx.save();
    ctx.globalAlpha = clamp(contourAlpha * grow, 0, 1);
    ctx.fillStyle = c.ghostBody;
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = strokeW * 1.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (const side of [-1, 1] as const) {
      const shT = tp(side * 0.72, -0.50);
      const elbow = tp(side * (reach - 0.08), -0.56 - attackPulse * 0.06);
      const f1 = tp(side * (reach + 0.14 + attackPulse * 0.08), -0.42);
      const v1 = tp(side * (reach - 0.02), -0.44);
      const f2 = tp(side * (reach + 0.06 + attackPulse * 0.06), -0.34);
      const v2 = tp(side * (reach - 0.10), -0.40);
      const f3 = tp(side * (reach - 0.10), -0.32);
      const shB = tp(side * 0.72, -0.38);

      ctx.beginPath();
      ctx.moveTo(shT.x, shT.y);
      ctx.quadraticCurveTo(elbow.x, elbow.y, f1.x, f1.y);
      ctx.quadraticCurveTo(tp(side * (reach + 0.04), -0.46).x, tp(side * (reach + 0.04), -0.46).y, v1.x, v1.y);
      ctx.lineTo(f2.x, f2.y);
      ctx.lineTo(v2.x, v2.y);
      ctx.lineTo(f3.x, f3.y);
      ctx.quadraticCurveTo(tp(side * (reach - 0.22), -0.40).x, tp(side * (reach - 0.22), -0.40).y, shB.x, shB.y);
      ctx.closePath();
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fill();
      ctx.globalAlpha = clamp(contourAlpha * grow, 0, 1);
    }
    ctx.restore();
    return;
  }

  // 6. Ateşli Hayalet (Level 14): full enveloping crown + shoulder/flank flames & flared stubby arms
  if (ghost.kind === 'fiery') {
    const flare = ghost.caught ? 1.34 : 1.0;
    const flick1 = Math.sin(nowSeconds * 14 + ghost.wobbleSeed) * 0.07;
    const flick2 = Math.cos(nowSeconds * 11.5 + ghost.wobbleSeed * 1.7) * 0.08;
    ctx.save();
    ctx.globalAlpha = clamp(contourAlpha * grow, 0, 1);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const drawAuraFlame = (
      xSpread: number,
      hBoost: number,
      fill: string,
      withOutline: boolean
    ) => {
      const fBotL = tp(-0.96 * xSpread, -0.44);
      const fSideL = tp(-1.12 * xSpread + flick1 * 0.6, -0.68);
      const fShL = tp(-0.88 * xSpread, -0.82);
      const t1 = tp(-0.62 * xSpread + flick1, -1.16 * hBoost);
      const v1 = tp(-0.28 * xSpread, -1.00);
      const t2 = tp(0.02 + flick2, -1.30 * hBoost);
      const v2 = tp(0.30 * xSpread, -1.00);
      const t3 = tp(0.64 * xSpread - flick1, -1.15 * hBoost);
      const fShR = tp(0.88 * xSpread, -0.82);
      const fSideR = tp(1.12 * xSpread - flick2 * 0.6, -0.66);
      const fBotR = tp(0.96 * xSpread, -0.44);

      ctx.beginPath();
      ctx.moveTo(fBotL.x, fBotL.y);
      ctx.quadraticCurveTo(tp(-1.18 * xSpread, -0.54).x, tp(-1.18 * xSpread, -0.54).y, fSideL.x, fSideL.y);
      ctx.quadraticCurveTo(tp(-1.00 * xSpread, -0.78).x, tp(-1.00 * xSpread, -0.78).y, fShL.x, fShL.y);
      ctx.quadraticCurveTo(tp(-0.82 * xSpread, -1.04).x, tp(-0.82 * xSpread, -1.04).y, t1.x, t1.y);
      ctx.quadraticCurveTo(tp(-0.40 * xSpread, -1.08).x, tp(-0.40 * xSpread, -1.08).y, v1.x, v1.y);
      ctx.quadraticCurveTo(tp(-0.14 * xSpread + flick2, -1.20 * hBoost).x, tp(-0.14 * xSpread + flick2, -1.20 * hBoost).y, t2.x, t2.y);
      ctx.quadraticCurveTo(tp(0.18 * xSpread, -1.16 * hBoost).x, tp(0.18 * xSpread, -1.16 * hBoost).y, v2.x, v2.y);
      ctx.quadraticCurveTo(tp(0.46 * xSpread, -1.08).x, tp(0.46 * xSpread, -1.08).y, t3.x, t3.y);
      ctx.quadraticCurveTo(tp(0.84 * xSpread, -1.02).x, tp(0.84 * xSpread, -1.02).y, fShR.x, fShR.y);
      ctx.quadraticCurveTo(tp(1.04 * xSpread, -0.78).x, tp(1.04 * xSpread, -0.78).y, fSideR.x, fSideR.y);
      ctx.quadraticCurveTo(tp(1.16 * xSpread, -0.54).x, tp(1.16 * xSpread, -0.54).y, fBotR.x, fBotR.y);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (withOutline) {
        ctx.strokeStyle = c.ghostEdge;
        ctx.lineWidth = Math.max(1.8, strokeW * 0.85);
        ctx.stroke();
      }
    };

    drawAuraFlame(1.06, 1.0 * flare, '#F97316', false);
    drawAuraFlame(0.84, 0.94 * flare, '#FB923C', false);
    drawAuraFlame(0.58, 0.88 * flare, '#FEF08A', false);

    // Flared stubby determined arms reaching out on both flanks (matching reference)
    ctx.fillStyle = c.ghostBody;
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = strokeW * 1.55;
    for (const side of [-1, 1] as const) {
      const aTop = tp(side * 0.72, -0.60);
      const aMid = tp(side * lerp(1.00, 1.28, grow), -0.56);
      const aTip = tp(side * lerp(1.02, 1.26, grow), -0.40);
      const aBot = tp(side * 0.74, -0.45);
      ctx.beginPath();
      ctx.moveTo(aTop.x, aTop.y);
      ctx.quadraticCurveTo(aMid.x, aMid.y, aTip.x, aTip.y);
      ctx.quadraticCurveTo(tp(side * lerp(0.88, 1.06, grow), -0.38).x, tp(side * lerp(0.88, 1.06, grow), -0.38).y, aBot.x, aBot.y);
      ctx.closePath();
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fill();
      ctx.globalAlpha = clamp(contourAlpha * grow, 0, 1);
    }

    ctx.restore();
    return;
  }

  // 7. Zengin Hayalet (Level 16): tilted golden 3-point crown + twinkling 4-point sparkles + orbiting coins
  if (ghost.kind === 'wealthy') {
    ctx.save();
    ctx.globalAlpha = clamp(contourAlpha * grow, 0, 1);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Jaunty tilted golden 3-point crown perched slightly to the right atop head
    const crL = tp(-0.24, -0.94);
    const crP1 = tp(-0.22, -1.16);
    const crV1 = tp(0.02, -1.04);
    const crP2 = tp(0.20, -1.24);
    const crV2 = tp(0.32, -1.03);
    const crP3 = tp(0.60, -1.14);
    const crR = tp(0.46, -0.90);
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(2.0, strokeW * 1.0);
    ctx.beginPath();
    ctx.moveTo(crL.x, crL.y);
    ctx.lineTo(crP1.x, crP1.y);
    ctx.lineTo(crV1.x, crV1.y);
    ctx.lineTo(crP2.x, crP2.y);
    ctx.lineTo(crV2.x, crV2.y);
    ctx.lineTo(crP3.x, crP3.y);
    ctx.lineTo(crR.x, crR.y);
    ctx.quadraticCurveTo(tp(0.12, -0.90).x, tp(0.12, -0.90).y, crL.x, crL.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crown finial pearls on the 3 golden points
    ctx.fillStyle = '#FEF08A';
    for (const [cx, cy] of [[-0.22, -1.16], [0.20, -1.24], [0.60, -1.14]] as const) {
      const jp = tp(cx, cy);
      ctx.beginPath();
      ctx.arc(jp.x, jp.y, Math.max(2.6, 3.5 * scale * grow), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 4-point gleaming golden/cream star sparkles around Zengin Hayalet
    const sparkPulse = 0.85 + Math.sin(nowSeconds * 5.2 + ghost.wobbleSeed) * 0.2;
    const drawStarSparkle = (nx: number, ny: number, r: number) => {
      const pt = tp(nx, ny);
      const rr = Math.max(3.5, r * scale * grow * sparkPulse);
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - rr);
      ctx.quadraticCurveTo(pt.x + rr * 0.14, pt.y - rr * 0.14, pt.x + rr, pt.y);
      ctx.quadraticCurveTo(pt.x + rr * 0.14, pt.y + rr * 0.14, pt.x, pt.y + rr);
      ctx.quadraticCurveTo(pt.x - rr * 0.14, pt.y + rr * 0.14, pt.x - rr, pt.y);
      ctx.quadraticCurveTo(pt.x - rr * 0.14, pt.y - rr * 0.14, pt.x, pt.y - rr);
      ctx.closePath();
      ctx.fill();
    };
    drawStarSparkle(-1.02, -0.82, 8.5);
    drawStarSparkle(0.96, -0.94, 9.2);
    drawStarSparkle(-1.08, -0.34, 6.2);

    // 2 gleaming gold coins orbiting cleanly around Zengin Hayalet
    const phase = ghost.coinOrbitPhase ?? nowSeconds * 2.6;
    const coinR = Math.max(4.0, 5.6 * scale * grow);
    for (let k = 0; k < 2; k++) {
      const ang = phase + k * Math.PI;
      const ox = Math.cos(ang) * 1.24;
      const oy = -0.64 + Math.sin(ang) * 0.22;
      const cpt = tp(ox, oy);
      const spinWidth = Math.max(0.32, Math.abs(Math.cos(ang * 1.4)));
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = c.ghostEdge;
      ctx.lineWidth = Math.max(1.4, 1.8 * scale);
      ctx.beginPath();
      ctx.ellipse(cpt.x, cpt.y, coinR * spinWidth, coinR, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

/**
 * Draws species-specific flat-vector foreground details ON TOP of the unified #768872 body fill
 * (strictly using #768872, #31364C, #CED0DC, #F4DBC5 — zero gradients, zero rgba):
 * - Normal Hayalet: cute tucked left arm + subtle tiny paw claw-dots on both paws
 * - Küçük Hayalet: soft 3-lobe scalloped lower hem accent + shy folded w-paws under chin
 * - Uzun Hayalet: delicate organic #31364C swamp-vine lines & tiny leaf curls wrapping the S-body
 * - Şişman Hayalet: two cute short chubby rounded #768872 arms folded cozily across its belly
 * - Hızlı Hayalet: forward-tucked stubby arm + swept trailing tail curl accent
 * - Nadir Hayalet: crown pearl fills, dripping crown band, high collar lapels & ringed royal scepter
 */
function drawCharacterFrontDetails(
  ctx: CanvasRenderingContext2D,
  ghost: GhostEntity,
  evalData: EvaluatedSwampGhost,
  scale: number,
  nowSeconds: number,
  c: PaletteColors,
  outerContourHalfPx: number,
  contourAlpha: number
): void {
  const { pose, transformPoint } = evalData;
  if (pose.bodyFormation <= 0.28 || contourAlpha <= 0.02) return;

  const grow = smoothstep(0.28, 0.86, pose.bodyFormation);
  const hScale = clamp((pose.bodyMorph - 0.12) / 0.88, 0, 1.15);
  const lineW = Math.max(2.0, outerContourHalfPx * 0.96);
  const tp = (nx: number, ny: number): MorphPoint => transformPoint(nx, ny * hScale);

  ctx.save();
  ctx.globalAlpha = clamp(contourAlpha * grow, 0, 1);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (ghost.kind === 'normal') {
    // Top-Left reference Normal Hayalet: flowing sheet drapery folds draping down into pointed irregular pleats (armless!)
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(1.6, lineW * 0.78);
    ctx.globalAlpha = clamp(contourAlpha * grow * 0.76, 0, 1);

    const sheetFolds: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
      [-0.64, -0.58, -0.76, -0.40, -0.88, -0.22],
      [-0.24, -0.46, -0.34, -0.32, -0.46, -0.18],
      [0.24, -0.48, 0.34, -0.33, 0.44, -0.19],
      [0.64, -0.54, 0.76, -0.38, 0.86, -0.22],
    ];
    for (const [x0, y0, cx, cy, x1, y1] of sheetFolds) {
      const p0 = tp(x0, y0);
      const pc = tp(cx, cy);
      const p1 = tp(x1, y1);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.quadraticCurveTo(pc.x, pc.y, p1.x, p1.y);
      ctx.stroke();
    }
  } else if (ghost.kind === 'small') {
    // Top-Middle reference Küçük Hayalet: TWO SMALL CURVED ARMS extending from the left & right upper-body flanks
    // and bending inward & downward toward the front chest (unmistakably ARMS, NEVER a moustache!)
    ctx.fillStyle = c.ghostBody;
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(2.0, lineW * 0.96);

    // Subtle soft shadow tucked underneath both cupped forearms on the chest
    ctx.save();
    ctx.globalAlpha = clamp(contourAlpha * grow * 0.24, 0, 1);
    ctx.fillStyle = c.ghostEdge;
    const shPt = tp(0.02, -0.32);
    ctx.beginPath();
    ctx.ellipse(shPt.x, shPt.y, Math.max(8, 17 * scale * grow), Math.max(3, 5.2 * scale * grow), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    for (const side of [-1, 1] as const) {
      const shTop = tp(side * 0.85, -0.51);
      const elbow = tp(side * 0.56, -0.52);
      const wristTop = tp(side * 0.16, -0.47);
      const handTip = tp(side * 0.04, -0.39);
      const handBot = tp(side * 0.16, -0.31);
      const underArm = tp(side * 0.54, -0.33);
      const shBot = tp(side * 0.87, -0.39);

      ctx.save();
      ctx.globalAlpha = 1;
      ctx.fillStyle = c.ghostBody;
      ctx.beginPath();
      ctx.moveTo(shTop.x, shTop.y);
      ctx.quadraticCurveTo(elbow.x, elbow.y, wristTop.x, wristTop.y);
      ctx.quadraticCurveTo(handTip.x, handTip.y, handBot.x, handBot.y);
      ctx.quadraticCurveTo(underArm.x, underArm.y, shBot.x, shBot.y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = c.ghostEdge;
      ctx.beginPath();
      ctx.moveTo(shTop.x, shTop.y);
      ctx.quadraticCurveTo(elbow.x, elbow.y, wristTop.x, wristTop.y);
      ctx.quadraticCurveTo(handTip.x, handTip.y, handBot.x, handBot.y);
      ctx.quadraticCurveTo(underArm.x, underArm.y, shBot.x, shBot.y);
      ctx.stroke();
    }

    if (pose.tendrilFormation > 0.05) {
      const tf = pose.tendrilFormation;
      ctx.globalAlpha = clamp(contourAlpha * tf * 0.62, 0, 1);
      ctx.strokeStyle = c.ghostEdge;
      ctx.lineWidth = Math.max(1.6, lineW * 0.72);
      const w0 = tp(-0.74, -0.22);
      const w1 = tp(-0.42, -0.15);
      const w2 = tp(-0.06, -0.22);
      const w3 = tp(0.32, -0.15);
      const w4 = tp(0.72, -0.21);
      ctx.beginPath();
      ctx.moveTo(w0.x, w0.y);
      ctx.quadraticCurveTo(w1.x, w1.y, w2.x, w2.y);
      ctx.quadraticCurveTo(w3.x, w3.y, w4.x, w4.y);
      ctx.stroke();
    }
  } else if (ghost.kind === 'tall') {
    // Top-Right reference Uzun Hayalet: long vertical flowing fabric drapery folds flaring at the lower hem
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(1.5, lineW * 0.74);
    ctx.globalAlpha = clamp(contourAlpha * grow * 0.72, 0, 1);

    const verticalFolds: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
      [-0.36, -0.58, -0.44, -0.36, -0.66, -0.14],
      [-0.14, -0.52, -0.18, -0.32, -0.28, -0.13],
      [0.14, -0.52, 0.18, -0.32, 0.28, -0.13],
      [0.36, -0.58, 0.44, -0.36, 0.66, -0.14],
    ];
    for (const [x0, y0, cx, cy, x1, y1] of verticalFolds) {
      const p0 = tp(x0, y0);
      const pc = tp(cx, cy);
      const p1 = tp(x1, y1);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.quadraticCurveTo(pc.x, pc.y, p1.x, p1.y);
      ctx.stroke();
    }

    // Soft pleated wavy lower skirt edge highlight just above the swamp waterline
    if (pose.tendrilFormation > 0.05) {
      ctx.globalAlpha = clamp(contourAlpha * pose.tendrilFormation * 0.58, 0, 1);
      const h0 = tp(-0.76, -0.14);
      const h1 = tp(-0.48, -0.09);
      const h2 = tp(-0.18, -0.15);
      const h3 = tp(0.08, -0.09);
      const h4 = tp(0.40, -0.15);
      const h5 = tp(0.76, -0.13);
      ctx.beginPath();
      ctx.moveTo(h0.x, h0.y);
      ctx.quadraticCurveTo(h1.x, h1.y, h2.x, h2.y);
      ctx.quadraticCurveTo(h3.x, h3.y, h4.x, h4.y);
      ctx.quadraticCurveTo(tp(0.58, -0.09).x, tp(0.58, -0.09).y, h5.x, h5.y);
      ctx.stroke();
    }
  } else if (ghost.kind === 'fat') {
    // Bottom-Left reference Şişman Hayalet: smooth, heavy, ARMLESS bulbous pear silhouette!
    // Subtle soft lower-belly contour shading line only (zero arms!)
    ctx.strokeStyle = c.ghostEdge;
    ctx.globalAlpha = clamp(contourAlpha * grow * 0.22, 0, 1);
    ctx.lineWidth = Math.max(1.4, lineW * 0.65);
    const b0 = tp(-0.78, -0.22);
    const b1 = tp(0.0, -0.12);
    const b2 = tp(0.78, -0.22);
    ctx.beginPath();
    ctx.moveTo(b0.x, b0.y);
    ctx.quadraticCurveTo(b1.x, b1.y, b2.x, b2.y);
    ctx.stroke();
  } else if (ghost.kind === 'approacher') {
    // Bottom-Middle reference Hızlı Hayalet: red headband wrapped across forehead + aviator goggles perched on top
    // + diagonal trailing sheet drapery lines (armless!)
    const clarity = lerp(0.58, 1.0, pose.depthProminence);
    ctx.globalAlpha = clamp(contourAlpha * grow * clarity, 0, 1);

    // 1. Diagonal flowing sheet drapery fold lines streaming behind toward lower-left
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(1.5, lineW * 0.72);
    ctx.globalAlpha = clamp(contourAlpha * grow * clarity * 0.64, 0, 1);
    const tailFolds: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
      [-0.86, -0.26, -0.44, -0.28, -0.06, -0.42],
      [-0.44, -0.18, -0.06, -0.22, 0.28, -0.38],
      [0.08, -0.17, 0.36, -0.22, 0.56, -0.36],
    ];
    for (const [x0, y0, cx, cy, x1, y1] of tailFolds) {
      const p0 = tp(x0, y0);
      const pc = tp(cx, cy);
      const p1 = tp(x1, y1);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.quadraticCurveTo(pc.x, pc.y, p1.x, p1.y);
      ctx.stroke();
    }

    // 2. Bold crimson-red headband wrapping cleanly across the upper forehead (generous clearance above V-brows)
    ctx.globalAlpha = clamp(contourAlpha * grow * clarity, 0, 1);
    const hbTL = tp(-0.18, -0.87);
    const hbTM = tp(0.36, -0.96);
    const hbTR = tp(0.86, -0.85);
    const hbBR = tp(0.90, -0.77);
    const hbBM = tp(0.38, -0.87);
    const hbBL = tp(-0.26, -0.78);

    ctx.fillStyle = '#B83B3B';
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(2.0, lineW * 0.92);
    ctx.beginPath();
    ctx.moveTo(hbTL.x, hbTL.y);
    ctx.quadraticCurveTo(hbTM.x, hbTM.y, hbTR.x, hbTR.y);
    ctx.lineTo(hbBR.x, hbBR.y);
    ctx.quadraticCurveTo(hbBM.x, hbBM.y, hbBL.x, hbBL.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 3. Aviator goggles perched cleanly atop the red headband/forehead
    const gLeft = tp(0.40, -0.94);
    const gRight = tp(0.76, -0.90);
    const gSpan = Math.max(8, Math.hypot(gRight.x - gLeft.x, gRight.y - gLeft.y));
    const gAng = Math.atan2(gRight.y - gLeft.y, gRight.x - gLeft.x);
    const lensRx = Math.max(4.6, gSpan * 0.42);
    const lensRy = Math.max(3.6, gSpan * 0.30);

    // Nose bridge connecting the two goggle frames
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(2.4, lineW * 1.15);
    ctx.beginPath();
    ctx.moveTo(gLeft.x, gLeft.y);
    ctx.lineTo(gRight.x, gRight.y);
    ctx.stroke();

    for (const [gx, gy, rxMul] of [[gLeft.x, gLeft.y, 1.05], [gRight.x, gRight.y, 0.92]] as const) {
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(gAng);

      // Outer dark goggle frame rim
      ctx.fillStyle = c.ghostEdge;
      ctx.beginPath();
      ctx.ellipse(0, 0, lensRx * rxMul * 1.18, lensRy * 1.24, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pale sky-silver aviator lens
      ctx.fillStyle = '#CFD8E3';
      ctx.beginPath();
      ctx.ellipse(0, 0, lensRx * rxMul * 0.86, lensRy * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();

      // Crisp white diagonal highlight reflection inside lens
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(-lensRx * 0.24 * rxMul, -lensRy * 0.24, lensRx * 0.34 * rxMul, lensRy * 0.18, -0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (ghost.kind === 'rare') {
    // Bottom-Right reference — Swamp Ghost King:
    // 5-point dripping swamp crown + warm cream-peach muscular face, chest & buff folded arms
    // gripping the diagonal dark sprinkled dripping donut scepter + tattered swamp cape with crimson emblem!
    const isBoss = Boolean(ghost.isBoss);
    const bossClarity = isBoss ? lerp(0.42, 1.0, pose.depthProminence) : 1.0;
    ctx.globalAlpha = clamp(contourAlpha * grow * bossClarity, 0, 1);

    const skinLight = c.ghostEyeCream; // #F4DBC5 harmonious warm cream highlight
    const skinMid = '#E7C4A8';         // warm muted peach-cream midtone
    const skinShade = '#CCA182';       // warm muscle shadow tone

    // 1. Ornate 5-point crown ball finial fills (#594E4D swamp crown matching reference!)
    const crownTips: ReadonlyArray<readonly [number, number, number]> = [
      [-0.68, -1.02, 4.1],
      [-0.36, -1.06, 4.3],
      [0.0, -1.13, 4.9],
      [0.36, -1.06, 4.3],
      [0.68, -1.02, 4.1],
    ];
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = c.ghostBody;
    for (let i = 0; i < crownTips.length; i++) {
      const [tx, ty, tr] = crownTips[i];
      const pt = tp(tx, ty);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, tr * scale * grow, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 2. Warm muscular head & broad muscular torso (chest, pecs, shoulders, right muscular arm)
    const headL = tp(-0.50, -0.82);
    const headBL = tp(-0.52, -0.64);
    const chinL = tp(-0.32, -0.57);
    const chinR = tp(0.32, -0.57);
    const headBR = tp(0.52, -0.64);
    const headR = tp(0.50, -0.82);

    // Muscular upper torso / chest behind folded arms
    const chTL = tp(-0.62, -0.60);
    const chBL = tp(-0.46, -0.28);
    const chBot = tp(0.06, -0.24);
    const chBR = tp(0.52, -0.34);
    const chTR = tp(0.62, -0.60);

    ctx.fillStyle = skinMid;
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(2.0, lineW * 0.94);
    ctx.beginPath();
    ctx.moveTo(chTL.x, chTL.y);
    ctx.quadraticCurveTo(tp(-0.64, -0.44).x, tp(-0.64, -0.44).y, chBL.x, chBL.y);
    ctx.quadraticCurveTo(tp(-0.20, -0.24).x, tp(-0.20, -0.24).y, chBot.x, chBot.y);
    ctx.quadraticCurveTo(tp(0.36, -0.26).x, tp(0.36, -0.26).y, chBR.x, chBR.y);
    ctx.quadraticCurveTo(tp(0.64, -0.48).x, tp(0.64, -0.48).y, chTR.x, chTR.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sculpted muscular pectorals + subtle warm chest highlights
    ctx.fillStyle = skinLight;
    const pecL = tp(-0.22, -0.50);
    const pecR = tp(0.22, -0.50);
    ctx.beginPath();
    ctx.ellipse(pecL.x, pecL.y, Math.max(6, 10.5 * scale * grow), Math.max(4.5, 7.2 * scale * grow), 0.1, 0, Math.PI * 2);
    ctx.ellipse(pecR.x, pecR.y, Math.max(6, 10.5 * scale * grow), Math.max(4.5, 7.2 * scale * grow), -0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(1.6, lineW * 0.78);
    const pLineL = tp(-0.44, -0.46);
    const pLineMid = tp(0.0, -0.44);
    const pLineR = tp(0.44, -0.46);
    ctx.beginPath();
    ctx.moveTo(pLineL.x, pLineL.y);
    ctx.quadraticCurveTo(tp(-0.20, -0.41).x, tp(-0.20, -0.41).y, pLineMid.x, pLineMid.y);
    ctx.quadraticCurveTo(tp(0.20, -0.41).x, tp(0.20, -0.41).y, pLineR.x, pLineR.y);
    ctx.moveTo(pLineMid.x, pLineMid.y);
    ctx.lineTo(tp(0.0, -0.54).x, tp(0.0, -0.54).y);
    ctx.stroke();

    // Broad square-jawed confident king head
    ctx.fillStyle = skinLight;
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(2.0, lineW * 0.94);
    ctx.beginPath();
    ctx.moveTo(headL.x, headL.y);
    ctx.quadraticCurveTo(tp(-0.56, -0.72).x, tp(-0.56, -0.72).y, headBL.x, headBL.y);
    ctx.quadraticCurveTo(chinL.x, chinL.y, tp(0.0, -0.55).x, tp(0.0, -0.55).y);
    ctx.quadraticCurveTo(chinR.x, chinR.y, headBR.x, headBR.y);
    ctx.quadraticCurveTo(tp(0.56, -0.72).x, tp(0.56, -0.72).y, headR.x, headR.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Warm lower-jaw shading on face
    ctx.fillStyle = skinShade;
    ctx.save();
    ctx.globalAlpha = clamp(contourAlpha * grow * bossClarity * 0.45, 0, 1);
    ctx.beginPath();
    ctx.ellipse(tp(0.0, -0.59).x, tp(0.0, -0.59).y, Math.max(9, 15 * scale * grow), Math.max(3, 4.8 * scale * grow), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 3. Organic dripping swamp crown brow overhanging the king's forehead (3 slime drips!)
    const cbL = tp(-0.56, -0.82);
    const cbDrop1 = tp(-0.34, -0.77);
    const cbDrop2 = tp(-0.04, -0.74);
    const cbDrop3 = tp(0.32, -0.77);
    const cbR = tp(0.56, -0.82);
    ctx.fillStyle = c.ghostBody;
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(1.9, lineW * 0.88);
    ctx.beginPath();
    ctx.moveTo(cbL.x, cbL.y);
    ctx.lineTo(tp(-0.58, -0.92).x, tp(-0.58, -0.92).y);
    ctx.lineTo(tp(0.58, -0.92).x, tp(0.58, -0.92).y);
    ctx.lineTo(cbR.x, cbR.y);
    ctx.quadraticCurveTo(tp(0.42, -0.81).x, tp(0.42, -0.81).y, cbDrop3.x, cbDrop3.y);
    ctx.quadraticCurveTo(tp(0.24, -0.81).x, tp(0.24, -0.81).y, tp(0.12, -0.81).x, tp(0.12, -0.81).y);
    ctx.quadraticCurveTo(tp(0.02, -0.80).x, tp(0.02, -0.80).y, cbDrop2.x, cbDrop2.y);
    ctx.quadraticCurveTo(tp(-0.10, -0.80).x, tp(-0.10, -0.80).y, tp(-0.22, -0.81).x, tp(-0.22, -0.81).y);
    ctx.quadraticCurveTo(tp(-0.30, -0.81).x, tp(-0.30, -0.81).y, cbDrop1.x, cbDrop1.y);
    ctx.quadraticCurveTo(tp(-0.42, -0.82).x, tp(-0.42, -0.82).y, cbL.x, cbL.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4. Right muscular shoulder + buff bent arm (on viewer's right) behind scepter shaft
    ctx.fillStyle = skinMid;
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(1.9, lineW * 0.90);
    const rSh = tp(0.62, -0.57);
    const rBicep = tp(0.84, -0.49);
    const rElbow = tp(0.76, -0.37);
    const rWrist = tp(0.46, -0.41);
    const rArmIn = tp(0.50, -0.52);
    ctx.beginPath();
    ctx.moveTo(rSh.x, rSh.y);
    ctx.quadraticCurveTo(rBicep.x, rBicep.y, rElbow.x, rElbow.y);
    ctx.quadraticCurveTo(tp(0.62, -0.34).x, tp(0.62, -0.34).y, rWrist.x, rWrist.y);
    ctx.lineTo(rArmIn.x, rArmIn.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 5. Diagonal dark scepter shaft + glossy dark glazed dripping donut topped with bright sprinkles!
    const staffStart = tp(-0.34, -0.14);
    const staffEnd = tp(lerp(0.12, 0.96, grow), lerp(-0.42, -0.75, grow));
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(5.5, (isBoss ? 8.8 : 7.8) * scale * grow);
    ctx.beginPath();
    ctx.moveTo(staffStart.x, staffStart.y);
    ctx.lineTo(staffEnd.x, staffEnd.y);
    ctx.stroke();

    // Subtle dark highlight glint down scepter shaft
    ctx.strokeStyle = '#3B3F54';
    ctx.lineWidth = Math.max(1.6, 2.2 * scale * grow);
    ctx.beginPath();
    ctx.moveTo(staffStart.x - 1.2 * scale, staffStart.y - 1.2 * scale);
    ctx.lineTo(staffEnd.x - 1.2 * scale, staffEnd.y - 1.2 * scale);
    ctx.stroke();

    // Dripping dark chocolate-glazed donut orb at top of scepter
    const donutR = (isBoss ? 16.4 : 14.8) * scale * grow;
    ctx.fillStyle = '#232436';
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(2.0, 2.5 * scale * grow);
    ctx.beginPath();
    ctx.arc(staffEnd.x, staffEnd.y, donutR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Thick glaze drips hanging beneath the donut ring
    ctx.fillStyle = '#1D2130';
    for (const [dx, dLen, dW] of [[-0.48, 0.85, 0.26], [0.04, 1.15, 0.28], [0.52, 0.78, 0.24]] as const) {
      const dripX = staffEnd.x + dx * donutR;
      const dripTopY = staffEnd.y + donutR * 0.68;
      ctx.beginPath();
      ctx.moveTo(dripX - donutR * dW, dripTopY);
      ctx.quadraticCurveTo(dripX, dripTopY + donutR * dLen, dripX + donutR * dW, dripTopY);
      ctx.closePath();
      ctx.fill();
    }

    // Donut center hole (revealing background / crown depth)
    ctx.fillStyle = c.background;
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(1.4, 1.8 * scale * grow);
    ctx.beginPath();
    ctx.arc(staffEnd.x, staffEnd.y, donutR * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tiny bright pastel sprinkles scattered on the glazed donut!
    const spR = Math.max(1.2, 1.65 * scale * grow);
    const sprinkles: ReadonlyArray<readonly [number, number, string]> = [
      [-0.56, -0.34, '#F472B6'],
      [-0.20, -0.62, '#FACC15'],
      [0.34, -0.56, '#60A5FA'],
      [0.62, -0.14, '#F4DBC5'],
      [0.44, 0.44, '#F472B6'],
      [-0.46, 0.42, '#60A5FA'],
      [-0.64, 0.08, '#FACC15'],
    ];
    for (let i = 0; i < sprinkles.length; i++) {
      const [sx, sy, col] = sprinkles[i];
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(staffEnd.x + sx * donutR, staffEnd.y + sy * donutR, spR, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Left muscular shoulder, huge flexed bicep & clenched fist gripping across the scepter!
    ctx.fillStyle = skinLight;
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(1.9, lineW * 0.92);
    const lSh = tp(-0.62, -0.58);
    const lBicep = tp(-0.88, -0.46);
    const lElbow = tp(-0.82, -0.34);
    const lFistB = tp(-0.14, -0.31);
    const lFistT = tp(-0.04, -0.41);
    const lForeT = tp(-0.52, -0.43);
    ctx.beginPath();
    ctx.moveTo(lSh.x, lSh.y);
    ctx.quadraticCurveTo(lBicep.x, lBicep.y, lElbow.x, lElbow.y);
    ctx.quadraticCurveTo(tp(-0.56, -0.29).x, tp(-0.56, -0.29).y, lFistB.x, lFistB.y);
    ctx.quadraticCurveTo(tp(0.06, -0.34).x, tp(0.06, -0.34).y, lFistT.x, lFistT.y);
    ctx.quadraticCurveTo(tp(-0.28, -0.44).x, tp(-0.28, -0.44).y, lForeT.x, lForeT.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Knuckle/finger crease lines on the gripping fist
    ctx.lineWidth = Math.max(1.3, lineW * 0.65);
    for (const fy of [-0.38, -0.35]) {
      const f0 = tp(-0.18, fy);
      const f1 = tp(-0.04, fy - 0.01);
      ctx.beginPath();
      ctx.moveTo(f0.x, f0.y);
      ctx.lineTo(f1.x, f1.y);
      ctx.stroke();
    }

    // 7. Tattered swamp-cloak cape draped over shoulders & flowing down with bold CRIMSON-RED circular patch!
    ctx.fillStyle = c.ghostBody;
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(1.9, lineW * 0.90);

    // Left shoulder cloak collar drape
    const colL0 = tp(-0.54, -0.62);
    const colL1 = tp(-0.88, -0.58);
    const colL2 = tp(-0.98, -0.42);
    const colL3 = tp(-0.72, -0.51);
    ctx.beginPath();
    ctx.moveTo(colL0.x, colL0.y);
    ctx.quadraticCurveTo(colL1.x, colL1.y, colL2.x, colL2.y);
    ctx.quadraticCurveTo(colL3.x, colL3.y, tp(-0.50, -0.56).x, tp(-0.50, -0.56).y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Right shoulder tattered cloak drape covering lower-right hip (carries the iconic crimson emblem!)
    const colR0 = tp(0.54, -0.62);
    const colR1 = tp(0.92, -0.54);
    const colR2 = tp(1.00, -0.22);
    const colR3 = tp(0.32, -0.22);
    const colR4 = tp(0.46, -0.44);
    ctx.beginPath();
    ctx.moveTo(colR0.x, colR0.y);
    ctx.quadraticCurveTo(colR1.x, colR1.y, colR2.x, colR2.y);
    ctx.lineTo(colR3.x, colR3.y);
    ctx.quadraticCurveTo(colR4.x, colR4.y, colR0.x, colR0.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Iconic bold crimson-red circular emblem patch on the lower-right cloak drape (clearly above swamp waterline!)
    const emblemPt = tp(0.64, -0.35);
    const emblemR = Math.max(6.4, (isBoss ? 11.4 : 10.2) * scale * grow);
    ctx.fillStyle = '#C83232';
    ctx.beginPath();
    ctx.arc(emblemPt.x, emblemPt.y, emblemR, 0, Math.PI * 2);
    ctx.fill();
    // Subtle dark drapery fold crease slicing across the red cloak patch (exact reference detail!)
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(1.5, lineW * 0.72);
    ctx.beginPath();
    ctx.moveTo(emblemPt.x + emblemR * 0.16, emblemPt.y - emblemR * 1.15);
    ctx.quadraticCurveTo(emblemPt.x + emblemR * 0.28, emblemPt.y, emblemPt.x + emblemR * 0.10, emblemPt.y + emblemR * 1.18);
    ctx.stroke();

    // Crisp flat-vector radial damage impact ticks when Boss takes a hit
    if (isBoss && ghost.boss && ghost.boss.damageRecoilTimer > 0.01) {
      const dmgT = clamp(ghost.boss.damageRecoilTimer / 0.24, 0, 1);
      const center = tp(0, -0.58);
      const innerR = 44 * scale * (1.05 - dmgT * 0.15);
      const outerR = innerR + 18 * scale * dmgT;
      ctx.save();
      ctx.globalAlpha = clamp(dmgT * 1.15, 0, 1);
      ctx.lineCap = 'round';
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2 + 0.35;
        ctx.strokeStyle = k % 2 === 0 ? c.ghostEyeCream : c.ghostEyeLight;
        ctx.lineWidth = Math.max(2.4, 3.2 * scale);
        ctx.beginPath();
        ctx.moveTo(center.x + Math.cos(ang) * innerR, center.y + Math.sin(ang) * innerR);
        ctx.lineTo(center.x + Math.cos(ang) * outerR, center.y + Math.sin(ang) * outerR);
        ctx.stroke();
      }
      ctx.restore();
    }
  } else if (ghost.kind === 'giant') {
    // Broad muscular pectoral shelf contour + shoulder crease lines + rugged ground rubble rocks
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(2.2, lineW * 1.05);
    const pL = tp(-0.66, -0.58);
    const pMid = tp(0.0, -0.55);
    const pR = tp(0.66, -0.58);
    ctx.beginPath();
    ctx.moveTo(pL.x, pL.y);
    ctx.quadraticCurveTo(tp(-0.34, -0.49).x, tp(-0.34, -0.49).y, pMid.x, pMid.y);
    ctx.quadraticCurveTo(tp(0.34, -0.49).x, tp(0.34, -0.49).y, pR.x, pR.y);
    ctx.stroke();

    // Inner bicep/chest separation folds
    ctx.lineWidth = Math.max(1.8, lineW * 0.85);
    for (const side of [-1, 1] as const) {
      const fTop = tp(side * 0.72, -0.66);
      const fBot = tp(side * 0.66, -0.42);
      ctx.beginPath();
      ctx.moveTo(fTop.x, fTop.y);
      ctx.quadraticCurveTo(tp(side * 0.76, -0.54).x, tp(side * 0.76, -0.54).y, fBot.x, fBot.y);
      ctx.stroke();
    }

    // Rugged swamp rubble chunks popping up around the colossus base
    ctx.fillStyle = c.ghostEyeLight;
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(1.5, 1.8 * scale);
    for (const [rxN, ryN, rw, rh] of [
      [-1.08, -0.06, 9, 5],
      [-0.64, -0.04, 11, 6],
      [0.68, -0.05, 10, 5.5],
      [1.12, -0.08, 7.5, 4.5],
    ] as const) {
      const rp = tp(rxN, ryN);
      const rwS = rw * scale * grow;
      const rhS = rh * scale * grow;
      ctx.beginPath();
      ctx.moveTo(rp.x - rwS, rp.y + rhS * 0.4);
      ctx.lineTo(rp.x - rwS * 0.35, rp.y - rhS);
      ctx.lineTo(rp.x + rwS * 0.45, rp.y - rhS * 0.7);
      ctx.lineTo(rp.x + rwS, rp.y + rhS * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (ghost.kind === 'scary') {
    // Hunched foreground spooky claw arm crease on left torso (matching reference)
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(1.8, lineW * 0.88);
    const armL0 = tp(-0.48, -0.48);
    const armL1 = tp(-0.18, -0.46);
    const armL2 = tp(-0.10, -0.34);
    ctx.beginPath();
    ctx.moveTo(armL0.x, armL0.y);
    ctx.quadraticCurveTo(armL1.x, armL1.y, armL2.x, armL2.y);
    ctx.stroke();
  } else if (ghost.kind === 'scholar') {
    // Graduation mortarboard dome + wide dark diamond board + hanging right tassel
    const domeL = tp(-0.36, -0.95);
    const domeT = tp(0.02, -1.03);
    const domeR = tp(0.40, -0.95);
    ctx.fillStyle = c.ghostBody;
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(1.8, lineW * 0.88);
    ctx.beginPath();
    ctx.moveTo(domeL.x, domeL.y);
    ctx.quadraticCurveTo(domeT.x, domeT.y, domeR.x, domeR.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const capL = tp(-0.78, -1.03);
    const capT = tp(0.04, -1.16);
    const capR = tp(0.84, -1.01);
    const capB = tp(0.04, -0.92);
    ctx.fillStyle = c.ghostEdge;
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(1.8, lineW * 0.88);
    ctx.beginPath();
    ctx.moveTo(capL.x, capL.y);
    ctx.lineTo(capT.x, capT.y);
    ctx.lineTo(capR.x, capR.y);
    ctx.lineTo(capB.x, capB.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle crisp bevel rim highlight along mortarboard diamond
    ctx.strokeStyle = c.ghostEyeLight;
    ctx.lineWidth = Math.max(1.2, 1.5 * scale);
    ctx.beginPath();
    ctx.moveTo(capL.x + 2, capL.y);
    ctx.lineTo(capT.x, capT.y + 1.5);
    ctx.lineTo(capR.x - 2, capR.y);
    ctx.stroke();

    // Swaying tassel hanging from right corner of mortarboard
    const tSway = Math.sin(nowSeconds * 3.4 + ghost.wobbleSeed) * 0.04;
    const tCorner = tp(0.76, -1.00);
    const tEnd = tp(0.78 + tSway, -0.82);
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(2.0, 2.5 * scale);
    ctx.beginPath();
    ctx.moveTo(tCorner.x, tCorner.y);
    ctx.lineTo(tEnd.x, tEnd.y);
    ctx.stroke();
    ctx.fillStyle = '#EAB308';
    ctx.beginPath();
    ctx.arc(tEnd.x, tEnd.y, Math.max(2.6, 3.2 * scale), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cute gesturing right arm tucked thoughtfully across chest
    ctx.fillStyle = c.ghostBody;
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(2.0, lineW * 0.92);
    const gArm0 = tp(0.70, -0.52);
    const gArm1 = tp(0.24, -0.50);
    const gArm2 = tp(0.32, -0.38);
    const gArm3 = tp(0.72, -0.36);
    ctx.beginPath();
    ctx.moveTo(gArm0.x, gArm0.y);
    ctx.quadraticCurveTo(tp(0.38, -0.54).x, tp(0.38, -0.54).y, gArm1.x, gArm1.y);
    ctx.quadraticCurveTo(tp(0.18, -0.44).x, tp(0.18, -0.44).y, gArm2.x, gArm2.y);
    ctx.quadraticCurveTo(tp(0.52, -0.38).x, tp(0.52, -0.38).y, gArm3.x, gArm3.y);
    ctx.fill();
    ctx.stroke();

    // Angled open antique brown-leather hardcover book held on the left side!
    const peekLift = (ghost.scholarPeek ?? 0) * 0.04;
    const spTop = tp(-0.62, -0.51 - peekLift);
    const spBot = tp(-0.46, -0.25 - peekLift);
    const covRTop = tp(-0.18, -0.57 - peekLift);
    const covRBot = tp(-0.04, -0.32 - peekLift);
    const covLTop = tp(-1.04, -0.58 - peekLift);
    const covLBot = tp(-0.84, -0.30 - peekLift);

    // Rich antique brown leather front cover + dark spine
    ctx.fillStyle = '#855E42';
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(2.0, lineW * 0.95);
    ctx.beginPath();
    ctx.moveTo(spTop.x, spTop.y);
    ctx.lineTo(covRTop.x, covRTop.y);
    ctx.lineTo(covRBot.x, covRBot.y);
    ctx.lineTo(spBot.x, spBot.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Left dark brown back cover
    ctx.fillStyle = '#6B4932';
    ctx.beginPath();
    ctx.moveTo(spTop.x, spTop.y);
    ctx.lineTo(covLTop.x, covLTop.y);
    ctx.lineTo(covLBot.x, covLBot.y);
    ctx.lineTo(spBot.x, spBot.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Thick fanned open cream pages popping up from top of book
    const pgL = tp(-1.00, -0.63 - peekLift);
    const pgMid = tp(-0.60, -0.54 - peekLift);
    const pgR = tp(-0.24, -0.64 - peekLift);
    ctx.fillStyle = c.ghostEyeCream;
    ctx.beginPath();
    ctx.moveTo(spTop.x, spTop.y);
    ctx.quadraticCurveTo(tp(-0.82, -0.64 - peekLift).x, tp(-0.82, -0.64 - peekLift).y, pgL.x, pgL.y);
    ctx.lineTo(covLTop.x, covLTop.y);
    ctx.lineTo(spTop.x, spTop.y);
    ctx.moveTo(spTop.x, spTop.y);
    ctx.quadraticCurveTo(tp(-0.42, -0.64 - peekLift).x, tp(-0.42, -0.64 - peekLift).y, pgR.x, pgR.y);
    ctx.lineTo(covRTop.x, covRTop.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle brass spine bands on the antique leather book
    ctx.strokeStyle = '#D4A574';
    ctx.lineWidth = Math.max(1.2, 1.5 * scale);
    ctx.beginPath();
    ctx.moveTo(pgMid.x, pgMid.y + 4 * scale);
    ctx.lineTo(spBot.x - 1, spBot.y - 3 * scale);
    ctx.stroke();
  } else if (ghost.kind === 'fiery') {
    // Rising fiery amber/yellow sparks around the burning silhouette
    const eWave = Math.sin(nowSeconds * 11 + ghost.wobbleSeed) * 0.05;
    for (const [ex, ey, er, col] of [
      [-1.08, -0.82 + eWave, 3.2, '#F97316'],
      [1.06, -0.86 - eWave, 3.0, '#FACC15'],
      [-0.78, -1.24 - eWave * 0.8, 2.8, '#FB923C'],
      [0.72, -1.20 + eWave * 0.9, 2.6, '#FEF08A'],
    ] as const) {
      const pt = tp(ex, ey);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(1.8, er * scale * grow), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (ghost.kind === 'prankster') {
    // Cute bent playful little hands held up at chest level with curled 3-finger paws (matching reference!)
    const wave = Math.sin(nowSeconds * 7.5 + ghost.wobbleSeed) * 0.04;
    ctx.fillStyle = c.ghostBody;
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(2.0, lineW * 0.92);

    // Left bent playful paw
    const lSh = tp(-0.74, -0.44);
    const lArch = tp(-1.02, -0.54 + wave);
    const lTip1 = tp(-1.12, -0.40 + wave);
    const lTip2 = tp(-0.98, -0.36 + wave);
    const lTip3 = tp(-0.84, -0.38 + wave);
    ctx.beginPath();
    ctx.moveTo(lSh.x, lSh.y);
    ctx.quadraticCurveTo(lArch.x, lArch.y, lTip1.x, lTip1.y);
    ctx.quadraticCurveTo(tp(-1.04, -0.32 + wave).x, tp(-1.04, -0.32 + wave).y, lTip2.x, lTip2.y);
    ctx.quadraticCurveTo(tp(-0.90, -0.32 + wave).x, tp(-0.90, -0.32 + wave).y, lTip3.x, lTip3.y);
    ctx.lineTo(tp(-0.74, -0.34).x, tp(-0.74, -0.34).y);
    ctx.fill();
    ctx.stroke();

    // Right bent playful paw tucked playfully in front of chest
    const rSh = tp(0.68, -0.44);
    const rArch = tp(0.40, -0.52 - wave);
    const rTip1 = tp(0.28, -0.38 - wave);
    const rTip2 = tp(0.42, -0.34 - wave);
    const rTip3 = tp(0.56, -0.36 - wave);
    ctx.beginPath();
    ctx.moveTo(rSh.x, rSh.y);
    ctx.quadraticCurveTo(rArch.x, rArch.y, rTip1.x, rTip1.y);
    ctx.quadraticCurveTo(tp(0.36, -0.30 - wave).x, tp(0.36, -0.30 - wave).y, rTip2.x, rTip2.y);
    ctx.quadraticCurveTo(tp(0.50, -0.30 - wave).x, tp(0.50, -0.30 - wave).y, rTip3.x, rTip3.y);
    ctx.lineTo(tp(0.68, -0.34).x, tp(0.68, -0.34).y);
    ctx.fill();
    ctx.stroke();
  } else if (ghost.kind === 'wealthy') {
    // Two cute stubby arms raised joyfully in front of chest clutching thick beaded golden chains + tied '$' money sack!
    ctx.fillStyle = c.ghostBody;
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(2.0, lineW * 0.92);

    // Left & right cute raised stubby arms
    for (const side of [-1, 1] as const) {
      const a0 = tp(side * 0.72, -0.52);
      const a1 = tp(side * 0.42, -0.50);
      const a2 = tp(side * 0.20, -0.40);
      const a3 = tp(side * 0.54, -0.34);
      const a4 = tp(side * 0.74, -0.38);
      ctx.beginPath();
      ctx.moveTo(a0.x, a0.y);
      ctx.quadraticCurveTo(a1.x, a1.y, a2.x, a2.y);
      ctx.quadraticCurveTo(a3.x, a3.y, a4.x, a4.y);
      ctx.fill();
      ctx.stroke();
    }

    // Beaded golden pearl/gold-ball necklace draped across neck & looping over both hands
    const beadR = Math.max(2.6, 3.6 * scale * grow);
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(1.3, 1.6 * scale);
    const drawBeadArc = (pts: ReadonlyArray<readonly [number, number]>) => {
      for (const [bx, by] of pts) {
        const bp = tp(bx, by);
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(bp.x, bp.y, beadR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    };
    // Main neck chain beads
    drawBeadArc([
      [-0.64, -0.55], [-0.52, -0.51], [-0.38, -0.48], [-0.24, -0.46], [-0.12, -0.45],
      [0.12, -0.45], [0.24, -0.46], [0.38, -0.48], [0.52, -0.51], [0.64, -0.55],
    ]);
    // Hanging beaded loops draped over left & right hands
    drawBeadArc([
      [-0.58, -0.44], [-0.62, -0.36], [-0.54, -0.30], [-0.42, -0.31], [-0.36, -0.38],
      [0.36, -0.38], [0.42, -0.31], [0.54, -0.30], [0.62, -0.36], [0.58, -0.44],
    ]);

    // Central gleaming golden medallion ring
    const med = tp(0.0, -0.45);
    ctx.fillStyle = '#FEF08A';
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(1.8, 2.2 * scale);
    ctx.beginPath();
    ctx.arc(med.x, med.y, Math.max(4.8, 6.4 * scale * grow), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#EAB308';
    ctx.beginPath();
    ctx.arc(med.x, med.y, Math.max(2.4, 3.2 * scale * grow), 0, Math.PI * 2);
    ctx.fill();

    // Plump tied golden-tan money sack sitting beside right hip with crisp '$' sign!
    const bagCenter = tp(0.92, -0.26);
    const bagRx = Math.max(10, 14.5 * scale * grow);
    const bagRy = Math.max(11, 15.5 * scale * grow);
    ctx.fillStyle = '#E8C56B';
    ctx.strokeStyle = c.ghostEdge;
    ctx.lineWidth = Math.max(2.0, lineW * 0.9);
    ctx.beginPath();
    ctx.ellipse(bagCenter.x, bagCenter.y, bagRx, bagRy, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tied sack ruffled top + ribbon band
    const bagTop = tp(0.92, -0.41);
    ctx.fillStyle = '#E8C56B';
    ctx.beginPath();
    ctx.moveTo(bagTop.x - bagRx * 0.45, bagTop.y + bagRy * 0.12);
    ctx.lineTo(bagTop.x - bagRx * 0.60, bagTop.y - bagRy * 0.30);
    ctx.lineTo(bagTop.x, bagTop.y - bagRy * 0.16);
    ctx.lineTo(bagTop.x + bagRx * 0.60, bagTop.y - bagRy * 0.30);
    ctx.lineTo(bagTop.x + bagRx * 0.45, bagTop.y + bagRy * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.ellipse(bagTop.x, bagTop.y + bagRy * 0.10, bagRx * 0.46, bagRy * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crisp '$' sign printed on the money sack
    ctx.fillStyle = c.ghostEdge;
    ctx.font = `900 ${Math.max(10, Math.round(14 * scale * grow))}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', bagCenter.x, bagCenter.y + bagRy * 0.08);
  }

  // Crisp radial flat-vector damage recoil ticks on non-lethal hits for multi-hit regular ghosts
  if (!ghost.isBoss && ghost.maxHp > 1 && ghost.hitRecoilTimer > 0.02) {
    const dmgT = clamp(ghost.hitRecoilTimer / 0.22, 0, 1);
    const center = tp(0, ghost.kind === 'tall' ? -0.68 : -0.58);
    const innerR = (ghost.kind === 'fat' ? 38 : 26) * scale * (1.04 - dmgT * 0.14);
    const outerR = innerR + 14 * scale * dmgT;
    ctx.save();
    ctx.globalAlpha = clamp(dmgT * 1.15, 0, 1);
    ctx.lineCap = 'round';
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2 - 0.55;
      ctx.strokeStyle = k % 2 === 0 ? c.ghostEyeCream : c.ghostEyeLight;
      ctx.lineWidth = Math.max(2.2, 2.8 * scale);
      ctx.beginPath();
      ctx.moveTo(center.x + Math.cos(ang) * innerR, center.y + Math.sin(ang) * innerR);
      ctx.lineTo(center.x + Math.cos(ang) * outerR, center.y + Math.sin(ang) * outerR);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

export interface GhostImmersionLayout {
  centerTopY: number;
  immersionY: number;
  submergeShiftY: number;
  waveAmp: number;
}

/**
 * Pure, single-source-of-truth waterline clip & submerge travel calculation shared identically by
 * `drawMorphingSwampGhost` and `drawSwampImmersionBase`:
 * - Guarantees `immersionY >= centerTopY + 3 * scale` so the clip NEVER floats above the live swamp.
 * - Guarantees `submergeShiftY` covers the full character apex (including crowns/tufts/caps) so at
 *   `emergeProgress = 0` literally ZERO pixels peek above the waterline.
 */
export function computeGhostImmersionLayout(
  kind: GhostKind,
  baseX: number,
  baseY: number,
  fullH: number,
  scale: number,
  emergeProgress: number,
  isContinuousRising: boolean,
  mesh?: SwampDeformationMesh
): GhostImmersionLayout {
  const immersionDepthRatio = kind === 'rare' ? 0.105 : 0.135;
  const centerTopY = mesh ? sampleSwampMeshHorizonY(mesh, baseX) : baseY - 24 * scale;
  const preferredImmersionY = baseY - fullH * immersionDepthRatio;
  const minImmersionY = centerTopY + 3 * scale;
  const maxImmersionY = Math.max(minImmersionY, baseY - 3 * scale);
  const immersionY = clamp(
    Math.max(minImmersionY, preferredImmersionY),
    minImmersionY,
    maxImmersionY
  );
  const waveAmp = Math.max(3.2, 5.2 * scale);
  const emerge = clamp(emergeProgress, 0, 1);
  const apexCoverageFactor =
    kind === 'rare' || kind === 'tall' || kind === 'fiery' || kind === 'scholar' || kind === 'wealthy'
      ? 1.18
      : 1.04;
  const maxSubmergeTravel = Math.max(
    fullH * apexCoverageFactor,
    baseY - immersionY + fullH * 0.96
  );
  const submergeShiftY = isContinuousRising ? (1 - emerge) * maxSubmergeTravel : 0;
  return { centerTopY, immersionY, submergeShiftY, waveAmp };
}

/**
 * Renders a single flat-vector living-swamp ghost (`#768872`) with a crisp unbroken `#31364C` outer contour
 * emerging continuously from beneath the live wavy swamp waterline:
 * - Uses `computeGhostImmersionLayout` so the waterline clip is ALWAYS inside the live deformed swamp.
 * - At `emergeProgress = 0`, 0 pixels peek above the waterline and eyes NEVER float ahead of the body.
 * - All 6 core reference characters (plus bonus archetypes) preserve their distinctive silhouettes,
 *   proportions, eyes, expressions, folds, and accessories.
 */
export function drawMorphingSwampGhost(
  ctx: CanvasRenderingContext2D,
  ghost: GhostEntity,
  spawn: SpawnPoint,
  surface: PoolSurfaceState | undefined,
  nowSeconds: number,
  c: PaletteColors,
  mesh?: SwampDeformationMesh,
  equippedAccessories?: EquippedAccessoriesMap
): void {
  if (ghost.opacity <= 0.04) return;
  if (ghost.lifecycle === 'bubbling') return;

  const isContinuousRising = ghost.lifecycle === 'rising' && ghost.emergeProgress < 0.998;
  // During the slow 1.5-2.0s rising phase, evaluate the ghost at its true undistorted silhouette
  // and progressively translate it UPWARD out from beneath the live swamp waterline so the upper
  // crown, head, eyes, and body emerge continuously without dome-morphing or sudden popping!
  const renderGhost: GhostEntity = isContinuousRising
    ? {
        ...ghost,
        lifecycle: 'hovering',
        emergeProgress: 1.0,
      }
    : ghost;

  const evalData = evaluateMorphContour(renderGhost, spawn, surface, nowSeconds, mesh);
  const livePose = isContinuousRising ? computeSwampMorphPose(ghost, surface) : evalData.pose;
  const { pose, baseX, baseY, halfW, fullH, contour } = evalData;

  const emerge = clamp(ghost.emergeProgress, 0, 1);
  if (isContinuousRising && emerge <= 0.012) return;
  if (!isContinuousRising && livePose.bodyMorph <= 0.012) return;

  const s = spawn.scale;
  const tension =
    ghost.kind === 'rare' ? 0.14 : ghost.kind === 'approacher' ? 0.18 : 0.22;
  const layout = computeGhostImmersionLayout(
    ghost.kind,
    baseX,
    baseY,
    fullH,
    s,
    emerge,
    isContinuousRising,
    mesh
  );
  const { immersionY, submergeShiftY, waveAmp } = layout;
  const waveShift = Math.sin(nowSeconds * 2.1 + ghost.wobbleSeed) * 2.2 * s;

  ctx.save();
  const lifeOpacity =
    ghost.lifecycle === 'dying' || ghost.lifecycle === 'sinking'
      ? clamp(ghost.opacity, 0, 1)
      : 1;

  // Clip EVERY ghost cleanly above a gentle, organic wavy swamp waterline strictly INSIDE the live
  // deformed swamp surface (ZERO circular rings, ZERO round platforms, ZERO flat hard cut line)
  const clipHalfW = Math.max(halfW * 2.9, 190 * s);
  const clipTopY = Math.min(-40, baseY - fullH * 2.45);
  ctx.save();
  ctx.globalAlpha = lifeOpacity;
  ctx.beginPath();
  ctx.moveTo(baseX - clipHalfW, clipTopY);
  ctx.lineTo(baseX + clipHalfW, clipTopY);
  ctx.lineTo(baseX + clipHalfW, immersionY + waveAmp * 0.25);
  ctx.bezierCurveTo(
    baseX + halfW * 0.72,
    immersionY + waveAmp * 1.15 - waveShift * 0.3,
    baseX + halfW * 0.28,
    immersionY + waveAmp * 0.35 + waveShift * 0.25,
    baseX,
    immersionY + waveAmp * 0.85
  );
  ctx.bezierCurveTo(
    baseX - halfW * 0.30,
    immersionY + waveAmp * 1.25 - waveShift * 0.25,
    baseX - halfW * 0.72,
    immersionY + waveAmp * 0.45 + waveShift * 0.3,
    baseX - clipHalfW,
    immersionY + waveAmp * 0.25
  );
  ctx.closePath();
  ctx.clip();

  const isMirrored = Boolean(ghost.mirrored);
  const isReferenceCore = isCoreReferenceGhostKind(ghost.kind);
  const loaded = isReferenceCore
    ? getLoadedReferenceGhostImage(ghost.kind, isMirrored)
    : null;
  if (loaded) {
    const { image, drawSource, isPreMirrored, spec } = loaded;
    const isApproach = ghost.movementMode === 'approach';
    // Keep resting proportions strictly 100% uniform (zero distortion);
    // apply brief restrained species-specific hit reaction ONLY during active Boss hit recoil
    const hitPulse =
      ghost.hitRecoilTimer > 0.01
        ? 1 + Math.sin(clamp(ghost.hitRecoilTimer / 0.22, 0, 1) * Math.PI) * 0.035
        : 1.0;
    const bossRecoilNorm =
      ghost.isBoss && ghost.boss && ghost.boss.damageRecoilTimer > 0.01
        ? clamp(ghost.boss.damageRecoilTimer / 0.22, 0, 1)
        : 0;
    const bossRecoilWave = bossRecoilNorm > 0 ? Math.sin(bossRecoilNorm * Math.PI) : 0;

    const isAngryBoss = ghost.kind === 'angry_boss';
    const isPoisonBalloon = ghost.kind === 'poison_balloon';
    const isSwampMonster = ghost.kind === 'swamp_monster';

    const bossRecoilScale =
      bossRecoilWave > 0 && !isPoisonBalloon
        ? 1 + bossRecoilWave * (isSwampMonster ? 0.025 : 0.04)
        : 1.0;
    const uniformScale = hitPulse * bossRecoilScale;

    const rect = computeReferenceSpriteDrawRect(
      spec,
      baseX,
      immersionY,
      fullH,
      uniformScale,
      image.naturalWidth,
      image.naturalHeight,
      isMirrored
    );

    // Full vertical travel needed to keep 100% of the sprite strictly below the wavy waterline at emerge === 0
    const fullSubmergeDist = Math.max(
      rect.visibleHeight + waveAmp * 2.2 + 8 * s,
      fullH * 1.06
    );
    let verticalShiftY = 0;
    if (isContinuousRising) {
      verticalShiftY = (1 - emerge) * fullSubmergeDist;
    } else if (ghost.lifecycle === 'sinking' || ghost.lifecycle === 'dying') {
      const m = clamp(livePose.bodyMorph, 0, 1);
      verticalShiftY = (1 - m) * fullSubmergeDist;
    }

    // Gentle living hover sway & species-tailored hit feedback around waterline center
    const swayX = (ghost.offsetX || 0) * s * 0.65;
    const bobY = (ghost.offsetY || 0) * s * 0.45;
    const recoilShakeX =
      ghost.hitRecoilTimer > 0.01
        ? Math.sin(nowSeconds * 72) * 3.2 * s * clamp(ghost.hitRecoilTimer / 0.22, 0, 1)
        : bossRecoilNorm > 0
        ? isAngryBoss
          ? Math.sin(nowSeconds * 116) * 4.8 * s * bossRecoilNorm
          : isSwampMonster
          ? Math.sin(nowSeconds * 40) * 2.6 * s * bossRecoilNorm
          : isPoisonBalloon
          ? Math.sin(nowSeconds * 64) * 2.2 * s * bossRecoilNorm
          : Math.sin(nowSeconds * 84) * 3.8 * s * bossRecoilNorm
        : 0;
    const heavyShiftY =
      bossRecoilWave > 0 && isSwampMonster ? bossRecoilWave * 3.5 * s : 0;
    const pivotTilt = clamp((ghost.tilt || 0) * 0.55, -0.14, 0.14);

    // Subtle distance fade for distant approaching ghosts without recoloring the sprite
    const approachAlpha = isApproach ? lerp(0.84, 1.0, pose.depthProminence) : 1.0;

    ctx.save();
    ctx.globalAlpha = clamp(lifeOpacity * approachAlpha, 0, 1);
    ctx.imageSmoothingEnabled = true;

    const pivotX = baseX + swayX + recoilShakeX;
    const pivotY = immersionY + verticalShiftY + bobY + heavyShiftY;
    ctx.translate(pivotX, pivotY);
    if (Math.abs(pivotTilt) > 0.001) {
      ctx.rotate(pivotTilt);
    }

    // Poison Balloon: soft elastic squash/stretch pulse ONLY during active hit compression
    if (isPoisonBalloon && bossRecoilWave > 0.005) {
      const elasticSquash = bossRecoilWave * 0.065;
      ctx.scale(1 + elasticSquash, 1 - elasticSquash * 0.85);
    }

    // Angry Ghost: subtle crisp pale-white / crimson impact ring behind sprite on hit (never recolors artwork)
    if (isAngryBoss && bossRecoilWave > 0.04) {
      ctx.save();
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.45)';
      ctx.lineWidth = Math.max(2, 3 * s);
      ctx.beginPath();
      ctx.ellipse(
        0,
        -rect.visibleHeight * 0.52,
        rect.width * (0.44 + (1 - bossRecoilNorm) * 0.14),
        rect.height * (0.42 + (1 - bossRecoilNorm) * 0.1),
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
      ctx.restore();
    }

    const atlasCanvas = loaded.atlasCanvas;
    const atlasRect = loaded.atlasRect;
    if (isMirrored && !isPreMirrored) {
      // Fallback horizontal mirror when offscreen canvas caching is unavailable
      ctx.scale(-1, 1);
      const drawX = -(rect.x - baseX) - rect.width;
      const drawY = rect.y - immersionY;
      if (atlasCanvas && atlasRect) {
        ctx.drawImage(
          atlasCanvas,
          atlasRect.sx,
          atlasRect.sy,
          atlasRect.sw,
          atlasRect.sh,
          drawX,
          drawY,
          rect.width,
          rect.height
        );
      } else {
        ctx.drawImage(drawSource, drawX, drawY, rect.width, rect.height);
      }
    } else {
      const drawX = rect.x - baseX;
      const drawY = rect.y - immersionY;
      if (atlasCanvas && atlasRect && !isPreMirrored) {
        ctx.drawImage(
          atlasCanvas,
          atlasRect.sx,
          atlasRect.sy,
          atlasRect.sw,
          atlasRect.sh,
          drawX,
          drawY,
          rect.width,
          rect.height
        );
      } else {
        ctx.drawImage(drawSource, drawX, drawY, rect.width, rect.height);
      }
    }
    ctx.restore();

    // Release organic swamp waterline clip
    ctx.restore();

    // Subtle natural non-circular surface integration wisps hugged cleanly to the sprite's waterline width
    if (livePose.bodyMorph > 0.02 && lifeOpacity > 0.06) {
      const prevHalfW = evalData.halfW;
      evalData.halfW = rect.waterlineHalfW;
      drawSwampImmersionBase(
        ctx,
        ghost,
        evalData,
        layout,
        s,
        nowSeconds,
        c,
        isContinuousRising
      );
      evalData.halfW = prevHalfW;
    }

    ctx.restore();
    return;
  }

  if (isContinuousRising) {
    ctx.translate(0, submergeShiftY);
  }
  if (isMirrored) {
    ctx.translate(baseX, 0);
    ctx.scale(-1, 1);
    ctx.translate(-baseX, 0);
  }

  // 1. Unified cartoon ghost body + crisp unbroken dark ink silhouette contour (Level 11-16 bonus ghosts)
  if (pose.bodyMorph > 0.01) {
    const isApproach = ghost.movementMode === 'approach';
    const depthAlphaFactor = isApproach ? lerp(0.78, 1.0, pose.depthProminence) : 1.0;
    const contourAlpha = clamp(
      (isContinuousRising ? smoothstep(0.015, 0.14, emerge) : pose.contourAlpha) *
        depthAlphaFactor *
        lifeOpacity,
      0,
      1
    );
    const outerContourHalfPx = isApproach
      ? lerp(2.0, 3.4, pose.depthProminence)
      : Math.max(2.45, 3.15 * clamp(s, 0.78, 1.12));

    // 1a. Crisp unbroken dark outer silhouette contour all the way down into the submerged waterline
    if (contourAlpha > 0.015) {
      drawTaperedEmergenceContour(
        ctx,
        contour,
        baseY,
        outerContourHalfPx,
        contourAlpha,
        tension,
        c
      );
    }

    // Species-specific silhouette extensions behind body fill
    drawCharacterBackAccents(
      ctx,
      renderGhost,
      evalData,
      s,
      nowSeconds,
      c,
      outerContourHalfPx,
      contourAlpha
    );

    // 1b. Pure flat matte living-swamp body fill
    ctx.globalAlpha = lifeOpacity;
    ctx.fillStyle = c.ghostBody;
    traceLiquidContourPath(ctx, contour, baseY, 18 * s, tension, true);
    ctx.fill();

    // 1c. Sculptural dark under-cloak folds & flowing cloth drapery
    if (pose.tendrilFormation > 0.02) {
      drawLowerMeltingTendrils(ctx, renderGhost, evalData, nowSeconds, c, outerContourHalfPx);
    }

    // 1d. Species-specific foreground details
    drawCharacterFrontDetails(
      ctx,
      renderGhost,
      evalData,
      s,
      nowSeconds,
      c,
      outerContourHalfPx,
      contourAlpha
    );

    // 1e. Expressive species-specific faces & eyes (strictly gated so eyes NEVER float before body emerges!)
    const faceReveal = isContinuousRising ? smoothstep(0.14, 0.36, emerge) : livePose.eyeReveal;
    const faceOpenY = isContinuousRising
      ? lerp(0.78, 1.0, smoothstep(0.16, 0.44, emerge))
      : livePose.eyeOpenY;
    if (livePose.bodyMorph > 0.06 && faceReveal > 0.02 && faceOpenY > 0.02) {
      const faceEvalData: EvaluatedSwampGhost = isContinuousRising
        ? {
            ...evalData,
            pose: {
              ...evalData.pose,
              eyeReveal: faceReveal,
              eyeOpenY: faceOpenY,
            },
          }
        : evalData;
      drawCharacterFaceAndEyes(ctx, renderGhost, faceEvalData, c);
    }
  }

  // Release organic swamp waterline clip
  ctx.restore();

  // 2. Subtle natural non-circular surface integration wisps where the ghost breaks the swamp water
  if (livePose.bodyMorph > 0.02 && lifeOpacity > 0.06) {
    drawSwampImmersionBase(ctx, ghost, evalData, layout, s, nowSeconds, c, isContinuousRising);
  }

  ctx.restore();
}

/**
 * Renders ultra-subtle, broken, irregular organic water-surface sheen wisps directly where a ghost
 * emerges from the swamp — strictly NO circular rings, NO concentric ripple halos, NO round puddles,
 * and NO artificial second contour line across the ghost body.
 */
function drawSwampImmersionBase(
  ctx: CanvasRenderingContext2D,
  ghost: GhostEntity,
  evalData: EvaluatedSwampGhost,
  layout: GhostImmersionLayout,
  scale: number,
  nowSeconds: number,
  c: PaletteColors,
  isContinuousRising = false
): void {
  const { pose, baseX, baseY, halfW } = evalData;
  const m = isContinuousRising ? clamp(ghost.emergeProgress, 0, 1) : clamp(pose.bodyMorph, 0, 1);
  if (m <= 0.04) return;

  const { immersionY, waveAmp } = layout;
  if (immersionY >= baseY - 1) return;

  const drift = Math.sin(nowSeconds * 1.9 + ghost.wobbleSeed) * 2.4 * scale;
  const lifeFade =
    ghost.lifecycle === 'dying' || ghost.lifecycle === 'sinking'
      ? clamp(ghost.opacity, 0, 1)
      : 1;
  const alpha =
    (isContinuousRising
      ? smoothstep(0.03, 0.25, m) * 0.52
      : clamp(pose.contourAlpha * 0.44, 0, 0.46)) * lifeFade;
  if (alpha <= 0.02) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft dark water meniscus shadow right beneath the wavy submerged contact line
  ctx.globalAlpha = alpha * 0.52;
  ctx.fillStyle = c.dark;
  ctx.beginPath();
  ctx.moveTo(baseX - halfW * 1.06, immersionY + waveAmp * 0.65);
  ctx.bezierCurveTo(
    baseX - halfW * 0.46,
    immersionY + waveAmp * 1.55,
    baseX + halfW * 0.46,
    immersionY + waveAmp * 1.55,
    baseX + halfW * 1.06,
    immersionY + waveAmp * 0.65
  );
  ctx.bezierCurveTo(
    baseX + halfW * 0.48,
    immersionY + waveAmp * 1.02,
    baseX - halfW * 0.48,
    immersionY + waveAmp * 1.02,
    baseX - halfW * 1.06,
    immersionY + waveAmp * 0.65
  );
  ctx.closePath();
  ctx.fill();

  // Subtle flat-matte #31364C organic waterline wisps where the ghost merges into the #768872 swamp
  ctx.strokeStyle = c.ghostEdge;
  ctx.lineWidth = Math.max(1.4, 2.0 * scale);
  ctx.globalAlpha = alpha * 0.55;

  // Left wavy water fold
  ctx.beginPath();
  ctx.moveTo(baseX - halfW * 1.08 + drift * 0.35, immersionY + waveAmp * 0.55);
  ctx.quadraticCurveTo(
    baseX - halfW * 0.62,
    immersionY + waveAmp * 1.15,
    baseX - halfW * 0.18 + drift * 0.25,
    immersionY + waveAmp * 0.80
  );
  ctx.stroke();

  // Right wavy water fold
  ctx.beginPath();
  ctx.moveTo(baseX + halfW * 0.16 - drift * 0.25, immersionY + waveAmp * 0.85);
  ctx.quadraticCurveTo(
    baseX + halfW * 0.64,
    immersionY + waveAmp * 1.20,
    baseX + halfW * 1.08 - drift * 0.35,
    immersionY + waveAmp * 0.58
  );
  ctx.stroke();

  // Subtle staggered secondary foreground wave wisp
  ctx.lineWidth = Math.max(1.1, 1.45 * scale);
  ctx.globalAlpha = alpha * 0.36;
  ctx.beginPath();
  ctx.moveTo(baseX - halfW * 0.64 - drift * 0.25, immersionY + waveAmp * 1.62);
  ctx.quadraticCurveTo(
    baseX - halfW * 0.08,
    immersionY + waveAmp * 1.98,
    baseX + halfW * 0.50 - drift * 0.25,
    immersionY + waveAmp * 1.56
  );
  ctx.stroke();

  ctx.restore();
}

/**
 * Renders each of the 6 redesigned ghost species' distinctive reference facial expressions
 * strictly within the 5-color matte flat-vector palette (#CED0DC, #F4DBC5, #31364C — zero gradients/rgba):
 * - normal: Large glowing vertical oval eyes (#F4DBC5 rim + #CED0DC core)
 * - small: Big glossy adorable eyes (#F4DBC5 rim + #31364C iris + #CED0DC/#F4DBC5 catchlights) + cream cheeks
 * - tall: Gentle happy crescent-squint glowing eyes + tiny raised brows + sweet smile
 * - fat: Cheerful glossy round eyes + tiny brows + warm cream cheeks + happy smile
 * - approacher: Fierce angled V-brows over glowing oval eyes + excited open mouth + cream cheek
 * - rare: Bold confident angled glowing eyes + furrowed brow + confident royal smirk
 */
function drawCharacterFaceAndEyes(
  ctx: CanvasRenderingContext2D,
  ghost: GhostEntity,
  evalData: EvaluatedSwampGhost,
  c: PaletteColors
): void {
  const { pose, baseX, baseY, halfW, fullH, eyeCenters } = evalData;
  const spec = OVAL_EYE_SPECS[ghost.kind];
  const unit = Math.min(halfW * 0.021, fullH * 0.0115);

  const eyeProminenceScale =
    ghost.isBoss
      ? lerp(0.76, 1.12, pose.depthProminence)
      : ghost.movementMode === 'approach'
      ? lerp(0.84, 1.08, pose.depthProminence)
      : 1.0;
  const eyeProminenceAlpha =
    ghost.isBoss
      ? lerp(0.42, 1.0, pose.depthProminence)
      : ghost.movementMode === 'approach'
      ? lerp(0.76, 1.0, pose.depthProminence)
      : 1.0;
  const rx = spec.rxScale * unit * eyeProminenceScale;
  const ry = spec.ryScale * unit * eyeProminenceScale;
  const bossHitFlinch = Boolean(ghost.isBoss && ghost.boss && ghost.boss.damageRecoilTimer > 0.04);
  const multiHitFlinch = Boolean(!ghost.isBoss && ghost.maxHp > 1 && ghost.hitRecoilTimer > 0.08);
  const hitBoost = ghost.hitFlash > 0 ? (ghost.isBoss ? 1.16 : 1.09) : 1.0;
  const flinchScaleX = multiHitFlinch ? 1.12 : 1.0;
  const flinchScaleY = multiHitFlinch ? 0.64 : 1.0;
  const bodyTilt = clamp(ghost.tilt || 0, -0.32, 0.32) * 0.78 * clamp(pose.eyeEmergence, 0, 1);

  const leftEye = eyeCenters[0];
  const rightEye = eyeCenters[1];
  const faceCx = (leftEye.x + rightEye.x) * 0.5;
  const faceCy = (leftEye.y + rightEye.y) * 0.5;
  const eyeSpan = Math.max(8, Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y));
  const detailStroke = Math.max(1.8, eyeSpan * 0.088);

  ctx.save();
  ctx.globalAlpha = clamp(pose.eyeReveal * eyeProminenceAlpha, 0, 1);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Waterline clip (y <= baseY): face & eyes smoothly rise out of the swamp and submerge cleanly
  ctx.beginPath();
  ctx.rect(baseX - halfW * 3.2, baseY - fullH * 2.4, halfW * 6.4, fullH * 2.4);
  ctx.clip();

  // Warm cream blush ovals for cute/expressive species (matching reference sheet)
  if (
    ghost.kind === 'normal' ||
    ghost.kind === 'small' ||
    ghost.kind === 'tall' ||
    ghost.kind === 'fat' ||
    ghost.kind === 'giant' ||
    ghost.kind === 'scholar' ||
    ghost.kind === 'prankster' ||
    ghost.kind === 'wealthy'
  ) {
    const cheekRx = rx * (ghost.kind === 'giant' || ghost.kind === 'wealthy' ? 0.72 : 0.58);
    const cheekRy = rx * (ghost.kind === 'giant' || ghost.kind === 'wealthy' ? 0.36 : 0.28);
    const cheekOffY = ry * (ghost.kind === 'scholar' ? 1.48 : ghost.kind === 'tall' ? 0.92 : 1.15);
    const cheekOutX = rx * (ghost.kind === 'giant' || ghost.kind === 'wealthy' ? 0.72 : 0.48);
    ctx.fillStyle = c.ghostEyeCream;
    ctx.beginPath();
    ctx.ellipse(leftEye.x - cheekOutX, leftEye.y + cheekOffY, cheekRx, cheekRy, 0, 0, Math.PI * 2);
    ctx.ellipse(rightEye.x + cheekOutX, rightEye.y + cheekOffY, cheekRx, cheekRy, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (ghost.kind === 'approacher') {
    ctx.fillStyle = c.ghostEyeCream;
    ctx.beginPath();
    ctx.ellipse(leftEye.x - rx * 0.46, leftEye.y + ry * 1.06, rx * 0.54, rx * 0.27, 0, 0, Math.PI * 2);
    ctx.ellipse(rightEye.x + rx * 0.54, rightEye.y + ry * 1.00, rx * 0.42, rx * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Render eyes per species
  for (let idx = 0; idx < 2; idx++) {
    const side: -1 | 1 = idx === 0 ? -1 : 1;
    const pt = eyeCenters[idx];

    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(bodyTilt - side * spec.tiltRad);
    ctx.scale(pose.eyeScaleX * hitBoost * flinchScaleX, pose.eyeOpenY * hitBoost * flinchScaleY);

    if (ghost.kind === 'small') {
      // Top-Middle reference: HUGE starry adorable glossy eyes with twin bright catchlights
      ctx.fillStyle = '#FFFDF5';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 1.08, ry * 1.08, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = c.ghostEdge;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.94, ry * 0.94, 0, 0, Math.PI * 2);
      ctx.fill();

      if (pose.eyeOpenY > 0.22) {
        // Large bright upper-left starry catchlight
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(-rx * 0.24, -ry * 0.24, rx * 0.42, 0, Math.PI * 2);
        ctx.fill();

        // Crisp secondary lower-right crescent/dot sparkle
        ctx.fillStyle = c.ghostEyeLight;
        ctx.beginPath();
        ctx.arc(rx * 0.32, ry * 0.32, rx * 0.20, 0, Math.PI * 2);
        ctx.fill();

        // Tiny bonus upper-right pinpoint sparkle
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(rx * 0.32, -ry * 0.26, rx * 0.11, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (ghost.kind === 'tall') {
      // Top-Right reference Uzun Hayalet: joyful closed crescent eyes (^ ^) with tiny outer eyelash flicks & curved brows
      ctx.strokeStyle = c.ghostEdge;
      ctx.lineWidth = Math.max(2.3, detailStroke * 1.18);
      ctx.beginPath();
      ctx.moveTo(-rx * 0.88, ry * 0.26);
      ctx.quadraticCurveTo(0, -ry * 0.82, rx * 0.88, ry * 0.26);
      ctx.stroke();

      // Cute tiny outer eyelash flick
      ctx.lineWidth = Math.max(1.7, detailStroke * 0.85);
      ctx.beginPath();
      ctx.moveTo(rx * 0.78 * side, ry * 0.04);
      ctx.lineTo(rx * 1.18 * side, -ry * 0.22);
      ctx.stroke();

      // Tiny raised curved happy eyebrow floating cleanly above each eye
      ctx.lineWidth = Math.max(1.7, detailStroke * 0.86);
      ctx.beginPath();
      ctx.moveTo(-rx * 0.42, -ry * 1.04);
      ctx.quadraticCurveTo(0, -ry * 1.38, rx * 0.42, -ry * 1.04);
      ctx.stroke();
    } else if (ghost.kind === 'fat') {
      // Bottom-Left reference: cute cozy glossy dark eyes with bright catchlights
      ctx.fillStyle = c.ghostEyeCream;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 1.06, ry * 1.06, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = c.ghostEdge;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.90, ry * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();

      if (pose.eyeOpenY > 0.22) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(-rx * 0.24, -ry * 0.26, rx * 0.36, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = c.ghostEyeLight;
        ctx.beginPath();
        ctx.arc(rx * 0.24, ry * 0.24, rx * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (ghost.kind === 'rare') {
      // Bottom-Right reference: fierce large luminous pale-white/silver inward-angled eyes (\ /)
      const w = rx * 1.18;
      const h = ry * 0.92;
      ctx.fillStyle = '#CBD5E1';
      ctx.strokeStyle = c.ghostEdge;
      ctx.lineWidth = Math.max(1.8, detailStroke * 0.88);
      ctx.beginPath();
      ctx.moveTo(w * side, -h * 0.66);
      ctx.quadraticCurveTo(0, -h * 0.34, -w * side, h * 0.30);
      ctx.quadraticCurveTo(w * 0.16 * side, h * 0.94, w * side, -h * 0.66);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (pose.eyeOpenY > 0.18) {
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath();
        ctx.moveTo(w * 0.76 * side, -h * 0.42);
        ctx.quadraticCurveTo(0, -h * 0.20, -w * 0.68 * side, h * 0.22);
        ctx.quadraticCurveTo(w * 0.12 * side, h * 0.64, w * 0.76 * side, -h * 0.42);
        ctx.closePath();
        ctx.fill();
      }

      // Heavy angled upper brow furrow ridge
      ctx.strokeStyle = c.ghostEdge;
      ctx.lineWidth = Math.max(2.2, detailStroke * 1.12);
      ctx.beginPath();
      ctx.moveTo(w * 1.08 * side, -h * 0.72);
      ctx.lineTo(-w * 1.02 * side, h * 0.24);
      ctx.stroke();
    } else if (ghost.kind === 'scary') {
      // Deep dark shadowed hollowed sockets with furrowed brows + intense glowing white-cream oval eyes!
      ctx.fillStyle = c.ghostEdge;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 1.24, ry * 1.14, 0, 0, Math.PI * 2);
      ctx.fill();

      if (pose.eyeOpenY > 0.2) {
        ctx.fillStyle = 'rgba(255, 252, 232, 0.35)';
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * 0.72, ry * 0.76, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FFFDF5';
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * 0.44, ry * 0.54, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Furrowed angry brow line pressing downward toward nose bridge
      ctx.strokeStyle = c.ghostEdge;
      ctx.lineWidth = Math.max(2.6, detailStroke * 1.32);
      ctx.beginPath();
      ctx.moveTo(rx * 1.30 * side, -ry * 1.05);
      ctx.quadraticCurveTo(rx * 0.2 * side, -ry * 1.12, -rx * 1.05 * side, -ry * 0.16);
      ctx.stroke();
    } else if (ghost.kind === 'scholar') {
      // Crisp large round eyeglasses with glossy pale-white lenses + subtle diagonal reflection (matching reference!)
      const peekShiftY = -(ghost.scholarPeek ?? 0) * ry * 0.14;
      ctx.fillStyle = '#F1F5F9';
      ctx.beginPath();
      ctx.arc(0, peekShiftY, rx * 1.24, 0, Math.PI * 2);
      ctx.fill();

      // Subtle glossy white reflection crescent on upper-left of each lens
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(-rx * 0.34, peekShiftY - rx * 0.36, rx * 0.36, rx * 0.18, -0.55, 0, Math.PI * 2);
      ctx.fill();

      // Round dark spectacle rim
      ctx.strokeStyle = c.ghostEdge;
      ctx.lineWidth = Math.max(2.4, detailStroke * 1.12);
      ctx.beginPath();
      ctx.arc(0, peekShiftY, rx * 1.28, 0, Math.PI * 2);
      ctx.stroke();
    } else if (ghost.kind === 'fiery') {
      // Fierce angry half-moon glowing orange/yellow eyes clipped under sharp angled V-brows!
      ctx.fillStyle = '#F97316';
      ctx.strokeStyle = c.ghostEdge;
      ctx.lineWidth = Math.max(2.2, detailStroke * 1.08);
      ctx.beginPath();
      ctx.moveTo(rx * 1.15 * side, -ry * 0.65);
      ctx.lineTo(-rx * 1.05 * side, ry * 0.10);
      ctx.quadraticCurveTo(-rx * 0.55 * side, ry * 1.05, rx * 0.35 * side, ry * 0.88);
      ctx.quadraticCurveTo(rx * 1.12 * side, ry * 0.62, rx * 1.15 * side, -ry * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Bright yellow-amber inner glow crescent
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.ellipse(rx * 0.10 * side, ry * 0.25, rx * 0.48, ry * 0.34, -0.22 * side, 0, Math.PI * 2);
      ctx.fill();

      // Heavy angry furrowed V-brow
      ctx.strokeStyle = c.ghostEdge;
      ctx.lineWidth = Math.max(2.8, detailStroke * 1.38);
      ctx.beginPath();
      ctx.moveTo(rx * 1.36 * side, -ry * 0.92);
      ctx.lineTo(-rx * 1.16 * side, ry * 0.10);
      ctx.stroke();
    } else if (ghost.kind === 'prankster') {
      // Mischievous curved arched squinting eyes with white sclera & playful glancing dark pupils + raised arched brow!
      ctx.fillStyle = '#FFFDF5';
      ctx.strokeStyle = c.ghostEdge;
      ctx.lineWidth = Math.max(2.2, detailStroke * 1.08);
      ctx.beginPath();
      ctx.moveTo(-rx * 1.02, ry * 0.18);
      ctx.quadraticCurveTo(0, -ry * 1.10, rx * 1.02, ry * 0.18);
      ctx.quadraticCurveTo(0, -ry * 0.10, -rx * 1.02, ry * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Playful dark mischievous pupil glancing inward/upward
      ctx.fillStyle = c.ghostEdge;
      ctx.beginPath();
      ctx.arc(-rx * 0.16 * side, -ry * 0.12, Math.max(2.6, rx * 0.36), 0, Math.PI * 2);
      ctx.fill();

      // Raised cheeky arched eyebrow above each eye
      ctx.strokeStyle = c.ghostEdge;
      ctx.lineWidth = Math.max(2.1, detailStroke * 1.05);
      ctx.beginPath();
      ctx.moveTo(-rx * 0.62, -ry * 1.06);
      ctx.quadraticCurveTo(0, -ry * 1.52, rx * 0.62, -ry * 1.06);
      ctx.stroke();
    } else if (ghost.kind === 'giant') {
      // Iconic gentle glowing pale-white/cream oval eyes (contrasting with the huge hulking muscular body!)
      ctx.fillStyle = 'rgba(244, 219, 197, 0.38)';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 1.36, ry * 1.28, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFDF5';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.92, ry * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (ghost.kind === 'wealthy') {
      // Radiant joyful glowing pale-white/cream oval eyes with warm halo (matching reference!)
      ctx.fillStyle = 'rgba(254, 240, 138, 0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 1.38, ry * 1.30, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFDF5';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.92, ry * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Top-Left Normal Hayalet & Bottom-Middle Hızlı Hayalet: expressive glossy dark oval eyes with crisp white catchlights
      ctx.fillStyle = '#FFFDF5';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 1.06, ry * 1.06, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = c.ghostEdge;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.92, ry * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();

      if (pose.eyeOpenY > 0.22) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(-rx * 0.24, -ry * 0.24, rx * 0.38, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = c.ghostEyeLight;
        ctx.beginPath();
        ctx.arc(rx * 0.26, ry * 0.26, rx * 0.18, 0, Math.PI * 2);
        ctx.fill();
      }

      if (ghost.kind === 'approacher') {
        // Fierce determined V-brows pressing cleanly over the surging ghost's glossy eyes
        ctx.strokeStyle = c.ghostEdge;
        ctx.lineWidth = Math.max(2.5, detailStroke * 1.24);
        ctx.beginPath();
        ctx.moveTo(rx * 1.24 * side, -ry * 1.04);
        ctx.lineTo(-rx * 1.02 * side, -ry * 0.18);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  // Render species-specific mouths, glasses bridge & brows cleanly anchored to face center
  if (pose.eyeOpenY > 0.25) {
    ctx.save();
    ctx.translate(faceCx, faceCy);
    ctx.rotate(bodyTilt);
    ctx.strokeStyle = c.ghostEdge;
    ctx.fillStyle = c.ghostEdge;

    if (ghost.kind === 'normal') {
      // Top-Left reference Normal Hayalet: small friendly curved smile centered cleanly between the glossy eyes
      ctx.lineWidth = Math.max(2.0, detailStroke * 0.98);
      ctx.beginPath();
      ctx.moveTo(-eyeSpan * 0.24, ry * 0.88);
      ctx.quadraticCurveTo(0, ry * 1.48, eyeSpan * 0.24, ry * 0.88);
      ctx.stroke();
    } else if (ghost.kind === 'small') {
      // Tiny subtle shy mouth dot centered cleanly between cheeks above the curved arms
      ctx.fillStyle = c.ghostEdge;
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.92, Math.max(1.4, eyeSpan * 0.065), Math.max(0.9, ry * 0.09), 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (ghost.kind === 'tall') {
      // Top-Right reference Uzun Hayalet: happy open D-shaped smile with coral-pink inner tongue!
      const mw = eyeSpan * 0.34;
      const mh = ry * 1.15;
      const my = ry * 0.68;
      ctx.fillStyle = c.ghostEdge;
      ctx.beginPath();
      ctx.moveTo(-mw, my);
      ctx.quadraticCurveTo(0, my + ry * 0.16, mw, my);
      ctx.quadraticCurveTo(mw * 0.88, my + mh * 1.18, 0, my + mh * 1.12);
      ctx.quadraticCurveTo(-mw * 0.88, my + mh * 1.18, -mw, my);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#E87A7A';
      ctx.beginPath();
      ctx.ellipse(0, my + mh * 0.72, mw * 0.56, mh * 0.30, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (ghost.kind === 'fat') {
      // Bottom-Left reference Şişman Hayalet: tiny curved brows, friendly smile & subtle curved double-chin crease
      ctx.lineWidth = Math.max(1.8, detailStroke * 0.86);
      ctx.beginPath();
      ctx.moveTo(-eyeSpan * 0.68, -ry * 1.38);
      ctx.quadraticCurveTo(-eyeSpan * 0.50, -ry * 1.72, -eyeSpan * 0.30, -ry * 1.38);
      ctx.moveTo(eyeSpan * 0.30, -ry * 1.38);
      ctx.quadraticCurveTo(eyeSpan * 0.50, -ry * 1.72, eyeSpan * 0.68, -ry * 1.38);
      ctx.stroke();

      ctx.lineWidth = Math.max(2.0, detailStroke * 0.98);
      ctx.beginPath();
      ctx.moveTo(-eyeSpan * 0.28, ry * 1.06);
      ctx.quadraticCurveTo(0, ry * 1.66, eyeSpan * 0.28, ry * 1.06);
      ctx.stroke();

      // Subtle plump double-chin / neck fold crease beneath smile
      ctx.lineWidth = Math.max(1.5, detailStroke * 0.72);
      ctx.beginPath();
      ctx.moveTo(-eyeSpan * 0.30, ry * 2.02);
      ctx.quadraticCurveTo(0, ry * 2.42, eyeSpan * 0.30, ry * 2.02);
      ctx.stroke();
    } else if (ghost.kind === 'approacher') {
      // Bottom-Middle reference Hızlı Hayalet: confident determined closed smirk!
      ctx.lineWidth = Math.max(2.1, detailStroke * 1.02);
      ctx.beginPath();
      ctx.moveTo(-eyeSpan * 0.24, ry * 0.98);
      ctx.quadraticCurveTo(eyeSpan * 0.04, ry * 1.48, eyeSpan * 0.30, ry * 0.84);
      ctx.stroke();
    } else if (ghost.kind === 'rare') {
      // Bottom-Right reference: center brow furrow crease + wide confident smug king smirk!
      ctx.lineWidth = Math.max(1.6, detailStroke * 0.78);
      ctx.beginPath();
      ctx.moveTo(0, -ry * 0.42);
      ctx.lineTo(0, -ry * 0.02);
      ctx.stroke();

      ctx.lineWidth = Math.max(2.2, detailStroke * 1.06);
      ctx.beginPath();
      if (bossHitFlinch) {
        ctx.moveTo(-eyeSpan * 0.48, ry * 1.36);
        ctx.quadraticCurveTo(0, ry * 0.92, eyeSpan * 0.48, ry * 1.36);
      } else {
        ctx.moveTo(-eyeSpan * 0.52, ry * 1.12);
        ctx.quadraticCurveTo(eyeSpan * 0.08, ry * 1.68, eyeSpan * 0.62, ry * 0.66);
      }
      ctx.stroke();
    } else if (ghost.kind === 'giant') {
      // Small sweet gentle smile contrasting with its giant muscular physique!
      ctx.lineWidth = Math.max(2.0, detailStroke * 1.0);
      ctx.beginPath();
      ctx.moveTo(-eyeSpan * 0.24, ry * 1.06);
      ctx.quadraticCurveTo(0, ry * 1.62, eyeSpan * 0.24, ry * 1.06);
      ctx.stroke();
    } else if (ghost.kind === 'scary') {
      // Wide maniacal upward-curving dark grin packed with BOTH upper & lower interlocking sharp white fangs!
      const mw = eyeSpan * 0.68;
      const mh = ry * 1.32;
      const my = ry * 0.78;
      ctx.fillStyle = c.ghostEdge;
      ctx.beginPath();
      ctx.moveTo(-mw, my - mh * 0.12);
      ctx.quadraticCurveTo(0, my + mh * 0.44, mw, my - mh * 0.12);
      ctx.quadraticCurveTo(mw * 0.78, my + mh * 1.24, 0, my + mh * 1.18);
      ctx.quadraticCurveTo(-mw * 0.78, my + mh * 1.24, -mw, my - mh * 0.12);
      ctx.closePath();
      ctx.fill();

      // Upper row of sharp triangular white/cream fangs
      ctx.fillStyle = '#FFFDF5';
      const upperFangs = [-0.70, -0.35, 0.0, 0.35, 0.70];
      for (let f = 0; f < upperFangs.length; f++) {
        const fx = mw * upperFangs[f];
        const curveY = my + (1 - Math.abs(upperFangs[f])) * mh * 0.20;
        const fLen = (f === 0 || f === 4 ? 0.38 : 0.44) * mh;
        ctx.beginPath();
        ctx.moveTo(fx - mw * 0.12, curveY - 1);
        ctx.lineTo(fx, curveY + fLen);
        ctx.lineTo(fx + mw * 0.12, curveY - 1);
        ctx.closePath();
        ctx.fill();
      }

      // Lower row of interlocking sharp triangular fangs
      const lowerFangs = [-0.52, -0.18, 0.18, 0.52];
      for (let f = 0; f < lowerFangs.length; f++) {
        const fx = mw * lowerFangs[f];
        const baseY = my + mh * (1.12 - Math.abs(lowerFangs[f]) * 0.32);
        const fLen = 0.36 * mh;
        ctx.beginPath();
        ctx.moveTo(fx - mw * 0.11, baseY + 1);
        ctx.lineTo(fx, baseY - fLen);
        ctx.lineTo(fx + mw * 0.11, baseY + 1);
        ctx.closePath();
        ctx.fill();
      }
    } else if (ghost.kind === 'scholar') {
      // Spectacle bridge connecting both round lenses + calm wise smile
      const peekShiftY = -(ghost.scholarPeek ?? 0) * ry * 0.14;
      ctx.lineWidth = Math.max(2.2, detailStroke * 1.05);
      ctx.beginPath();
      ctx.moveTo(-eyeSpan * 0.12, peekShiftY);
      ctx.quadraticCurveTo(0, peekShiftY - ry * 0.18, eyeSpan * 0.12, peekShiftY);
      ctx.stroke();

      // Side temple arm extending neatly to the right ear edge
      ctx.lineWidth = Math.max(1.8, detailStroke * 0.85);
      ctx.beginPath();
      ctx.moveTo(eyeSpan * 0.5 + rx * 1.24, peekShiftY - ry * 0.15);
      ctx.lineTo(eyeSpan * 0.5 + rx * 1.85, peekShiftY - ry * 0.42);
      ctx.stroke();

      ctx.lineWidth = Math.max(1.8, detailStroke * 0.9);
      ctx.beginPath();
      ctx.moveTo(-eyeSpan * 0.16, ry * 1.38);
      ctx.quadraticCurveTo(0, ry * 1.72, eyeSpan * 0.16, ry * 1.38);
      ctx.stroke();
    } else if (ghost.kind === 'fiery') {
      // Iconic clenched gritting white-toothed downward angry frown (matching reference!)
      const mw = eyeSpan * 0.46;
      const mh = ry * 0.88;
      const my = ry * 1.18;
      ctx.fillStyle = '#FFFDF5';
      ctx.strokeStyle = c.ghostEdge;
      ctx.lineWidth = Math.max(2.2, detailStroke * 1.1);
      ctx.beginPath();
      ctx.moveTo(-mw, my + mh * 0.48);
      ctx.quadraticCurveTo(0, my - mh * 0.34, mw, my + mh * 0.48);
      ctx.quadraticCurveTo(mw * 0.72, my + mh * 0.98, 0, my + mh * 0.62);
      ctx.quadraticCurveTo(-mw * 0.72, my + mh * 0.98, -mw, my + mh * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tiny vertical teeth dividers inside the gritting mouth
      ctx.lineWidth = Math.max(1.3, detailStroke * 0.62);
      for (const tx of [-0.36, 0.0, 0.36]) {
        const xPos = mw * tx;
        ctx.beginPath();
        ctx.moveTo(xPos, my + mh * (0.14 + Math.abs(tx) * 0.28));
        ctx.lineTo(xPos, my + mh * (0.64 + Math.abs(tx) * 0.18));
        ctx.stroke();
      }
    } else if (ghost.kind === 'prankster') {
      // Big wide open dark laughing mouth + plump playful coral-pink tongue sticking out!
      const mw = eyeSpan * 0.56;
      const mh = ry * 1.48;
      const my = ry * 0.72;
      ctx.fillStyle = c.ghostEdge;
      ctx.beginPath();
      ctx.moveTo(-mw, my);
      ctx.quadraticCurveTo(0, my + ry * 0.24, mw, my);
      ctx.quadraticCurveTo(mw * 0.78, my + mh * 1.16, 0, my + mh * 1.08);
      ctx.quadraticCurveTo(-mw * 0.78, my + mh * 1.16, -mw, my);
      ctx.closePath();
      ctx.fill();

      // Plump coral-pink sticking-out tongue with subtle center crease
      const tW = mw * 0.58;
      const tH = ry * 1.45;
      ctx.fillStyle = '#EB7A7A';
      ctx.strokeStyle = c.ghostEdge;
      ctx.lineWidth = Math.max(2.0, detailStroke * 0.95);
      ctx.beginPath();
      ctx.moveTo(-tW * 0.62, my + ry * 0.34);
      ctx.quadraticCurveTo(-tW * 0.82, my + tH * 1.24, tW * 0.04, my + tH * 1.26);
      ctx.quadraticCurveTo(tW * 0.92, my + tH * 1.18, tW * 0.72, my + ry * 0.34);
      ctx.quadraticCurveTo(0, my + ry * 0.18, -tW * 0.62, my + ry * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(tW * 0.02, my + ry * 0.42);
      ctx.lineTo(tW * 0.04, my + tH * 0.92);
      ctx.stroke();
    } else if (ghost.kind === 'wealthy') {
      // Sweet happy gentle smile matching the friendly glowing-eyed reference!
      ctx.lineWidth = Math.max(2.1, detailStroke * 1.02);
      ctx.beginPath();
      ctx.moveTo(-eyeSpan * 0.26, ry * 1.10);
      ctx.quadraticCurveTo(0, ry * 1.66, eyeSpan * 0.26, ry * 1.10);
      ctx.stroke();
    }

    ctx.restore();
  }

  ctx.restore();
}
