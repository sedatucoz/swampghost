import {
  MAP_ZONES,
  type MapLevelNode,
  type MapZoneDefinition,
  type MapZoneId,
  type WorldMapProgress,
} from './mapProgress';
import { MAX_PLAYABLE_RELEASE_LEVEL } from './levels';

/**
 * Virtual coordinate system for the unified continuous vertical World Map.
 * Width is 100 units (matching 0..100% horizontally).
 * Each 9:16 map panel is 177.78 virtual units tall so SVG path math,
 * distances, and curves stay geometrically accurate to the rendered aspect ratio.
 */
export const WORLD_MAP_VIRTUAL_WIDTH = 100;
export const WORLD_MAP_ZONE_VIRTUAL_HEIGHT = 177.78;

export interface UnifiedMapNodePoint {
  level: number;
  zoneId: MapZoneId;
  zoneIndex: number;
  /** Horizontal percent (0..100) */
  xPct: number;
  /** Vertical percent within its own zone image (0..100) */
  localYPct: number;
  /** Global Y in unified virtual SVG units (0 at top of highest zone) */
  globalY: number;
  /** Global vertical percent (0..100) across the entire stacked multi-map canvas */
  globalYPct: number;
  isBoss: boolean;
  bossLabel?: string;
}

export interface UnifiedMapZoneSlice {
  zone: MapZoneDefinition;
  zoneIndex: number;
  /** Top offset in virtual SVG units */
  topY: number;
  /** Bottom offset in virtual SVG units */
  bottomY: number;
  /** Top percent of full stacked canvas */
  topPct: number;
  /** Height percent of full stacked canvas */
  heightPct: number;
  nodes: UnifiedMapNodePoint[];
}

export interface UnifiedMapSeam {
  id: string;
  lowerZoneId: MapZoneId;
  upperZoneId: MapZoneId;
  lowerZoneTitle: string;
  upperZoneTitle: string;
  /** Seam Y position in virtual SVG units */
  seamY: number;
  /** Seam Y percent in full stacked canvas */
  seamYPct: number;
  /** Horizontal percent where the winding path crosses the seam */
  bridgeXPct: number;
  lowerExitLevel: number;
  upperEntryLevel: number;
}

export interface UnifiedMapSegment {
  fromLevel: number;
  toLevel: number;
  d: string;
  isCrossZoneBridge: boolean;
}

export interface SteppingStonePoint {
  x: number;
  y: number;
  angleDeg: number;
  afterLevel: number;
  isBridgeStone: boolean;
}

export interface UnifiedWorldMapLayout {
  zonesBottomToTop: UnifiedMapZoneSlice[];
  zonesTopToBottom: UnifiedMapZoneSlice[];
  nodesByLevel: UnifiedMapNodePoint[];
  seams: UnifiedMapSeam[];
  segments: UnifiedMapSegment[];
  fullPathD: string;
  steppingStones: SteppingStonePoint[];
  totalVirtualWidth: number;
  totalVirtualHeight: number;
}

/**
 * Procedural S-curve winding node generator for future Map 3+ zones
 * when a zone does not define hand-tuned artwork coordinates.
 */
export function generateWindingNodesForZone(
  zoneIndex: number,
  levelStart: number,
  levelEnd: number
): MapLevelNode[] {
  const count = Math.max(1, levelEnd - levelStart + 1);
  const nodes: MapLevelNode[] = [];
  const phaseOffset = zoneIndex % 2 === 0 ? 0.35 : Math.PI + 0.35;

  for (let i = 0; i < count; i++) {
    const level = levelStart + i;
    const t = count === 1 ? 0.5 : i / (count - 1);
    const yPct = Number((91.5 - t * 77.0).toFixed(2));
    const edgeTaper = i === count - 1 ? 0.15 : 1;
    const rawX = 50 + Math.sin(t * Math.PI * 2.6 + phaseOffset) * 22 * edgeTaper;
    const xPct = Number(Math.max(25, Math.min(75, rawX)).toFixed(2));
    const isBoss = level === levelEnd;
    nodes.push({
      level,
      xPct,
      yPct,
      isBoss,
      bossLabel: isBoss ? 'BOSS' : undefined,
    });
  }
  return nodes;
}

function resolveZoneNodes(zone: MapZoneDefinition, zoneIndex: number): readonly MapLevelNode[] {
  if (zone.nodes && zone.nodes.length > 0) {
    return zone.nodes;
  }
  return generateWindingNodesForZone(zoneIndex, zone.levelStart, zone.levelEnd);
}

interface Vec2 {
  x: number;
  y: number;
}

/**
 * Converts an ordered polyline of points into a smooth cubic Bezier SVG path
 * using Catmull-Rom tangents so every bend feels organic and winding.
 */
export function buildCatmullRomSegmentPath(
  p0: Vec2,
  p1: Vec2,
  p2: Vec2,
  p3: Vec2,
  tension = 0.45
): { d: string; cp1: Vec2; cp2: Vec2 } {
  const factor = tension / 3;
  const cp1: Vec2 = {
    x: p1.x + (p2.x - p0.x) * factor,
    y: p1.y + (p2.y - p0.y) * factor,
  };
  const cp2: Vec2 = {
    x: p2.x - (p3.x - p1.x) * factor,
    y: p2.y - (p3.y - p1.y) * factor,
  };
  const fmt = (n: number) => n.toFixed(2);
  const d = `M ${fmt(p1.x)} ${fmt(p1.y)} C ${fmt(cp1.x)} ${fmt(cp1.y)}, ${fmt(cp2.x)} ${fmt(
    cp2.y
  )}, ${fmt(p2.x)} ${fmt(p2.y)}`;
  return { d, cp1, cp2 };
}

function evalCubicBezier(p0: Vec2, cp1: Vec2, cp2: Vec2, p3: Vec2, t: number): Vec2 {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * cp1.x + 3 * u * tt * cp2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * cp1.y + 3 * u * tt * cp2.y + ttt * p3.y,
  };
}

function evalCubicBezierTangent(p0: Vec2, cp1: Vec2, cp2: Vec2, p3: Vec2, t: number): Vec2 {
  const u = 1 - t;
  return {
    x: 3 * u * u * (cp1.x - p0.x) + 6 * u * t * (cp2.x - cp1.x) + 3 * t * t * (p3.x - cp2.x),
    y: 3 * u * u * (cp1.y - p0.y) + 6 * u * t * (cp2.y - cp1.y) + 3 * t * t * (p3.y - cp2.y),
  };
}

/**
 * Builds the complete unified continuous vertical world map layout from all zones
 * (bottom = Map 1 Level 1, ascending continuously upward to highest Map N).
 */
export function buildUnifiedWorldMapLayout(
  zones: readonly MapZoneDefinition[] = MAP_ZONES
): UnifiedWorldMapLayout {
  const safeZones = zones.length > 0 ? zones : MAP_ZONES;
  const totalZones = safeZones.length;
  const totalVirtualHeight = totalZones * WORLD_MAP_ZONE_VIRTUAL_HEIGHT;

  const zonesBottomToTop: UnifiedMapZoneSlice[] = [];
  const allNodes: UnifiedMapNodePoint[] = [];

  for (let zoneIndex = 0; zoneIndex < totalZones; zoneIndex++) {
    const zone = safeZones[zoneIndex];
    const stackRowFromTop = totalZones - 1 - zoneIndex;
    const topY = stackRowFromTop * WORLD_MAP_ZONE_VIRTUAL_HEIGHT;
    const bottomY = topY + WORLD_MAP_ZONE_VIRTUAL_HEIGHT;
    const topPct = (topY / totalVirtualHeight) * 100;
    const heightPct = (WORLD_MAP_ZONE_VIRTUAL_HEIGHT / totalVirtualHeight) * 100;

    const rawNodes = resolveZoneNodes(zone, zoneIndex);
    const sliceNodes: UnifiedMapNodePoint[] = rawNodes.map((n) => {
      const globalY = topY + (n.yPct / 100) * WORLD_MAP_ZONE_VIRTUAL_HEIGHT;
      const globalYPct = (globalY / totalVirtualHeight) * 100;
      return {
        level: n.level,
        zoneId: zone.id,
        zoneIndex,
        xPct: n.xPct,
        localYPct: n.yPct,
        globalY,
        globalYPct,
        isBoss: Boolean(n.isBoss),
        bossLabel: n.bossLabel,
      };
    });

    zonesBottomToTop.push({
      zone,
      zoneIndex,
      topY,
      bottomY,
      topPct,
      heightPct,
      nodes: sliceNodes,
    });
    allNodes.push(...sliceNodes);
  }

  allNodes.sort((a, b) => a.level - b.level);

  const pts: Vec2[] = allNodes.map((n) => ({ x: n.xPct, y: n.globalY }));
  const segments: UnifiedMapSegment[] = [];
  const steppingStones: SteppingStonePoint[] = [];
  const fullCommands: string[] = [];

  if (pts.length > 0) {
    fullCommands.push(`M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`);
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const fromNode = allNodes[i];
    const toNode = allNodes[i + 1];
    const isCrossZoneBridge = fromNode.zoneId !== toNode.zoneId;

    const { d, cp1, cp2 } = buildCatmullRomSegmentPath(
      p0,
      p1,
      p2,
      p3,
      isCrossZoneBridge ? 0.42 : 0.48
    );
    segments.push({
      fromLevel: fromNode.level,
      toLevel: toNode.level,
      d,
      isCrossZoneBridge,
    });
    fullCommands.push(
      `C ${cp1.x.toFixed(2)} ${cp1.y.toFixed(2)}, ${cp2.x.toFixed(2)} ${cp2.y.toFixed(
        2
      )}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`
    );

    const stoneSteps = isCrossZoneBridge ? [0.22, 0.36, 0.5, 0.64, 0.78] : [0.34, 0.66];
    for (const t of stoneSteps) {
      const pos = evalCubicBezier(p1, cp1, cp2, p2, t);
      const tan = evalCubicBezierTangent(p1, cp1, cp2, p2, t);
      const angleDeg = (Math.atan2(tan.y, tan.x) * 180) / Math.PI;
      steppingStones.push({
        x: pos.x,
        y: pos.y,
        angleDeg,
        afterLevel: fromNode.level,
        isBridgeStone: isCrossZoneBridge,
      });
    }
  }

  const seams: UnifiedMapSeam[] = [];
  for (let idx = 0; idx < zonesBottomToTop.length - 1; idx++) {
    const lower = zonesBottomToTop[idx];
    const upper = zonesBottomToTop[idx + 1];
    const lowerLast = lower.nodes[lower.nodes.length - 1];
    const upperFirst = upper.nodes[0];
    const seamY = lower.topY;
    const seamYPct = (seamY / totalVirtualHeight) * 100;
    const bridgeXPct =
      lowerLast && upperFirst ? (lowerLast.xPct + upperFirst.xPct) / 2 : 50;

    seams.push({
      id: `${lower.zone.id}__to__${upper.zone.id}`,
      lowerZoneId: lower.zone.id,
      upperZoneId: upper.zone.id,
      lowerZoneTitle: lower.zone.shortTitle,
      upperZoneTitle: upper.zone.shortTitle,
      seamY,
      seamYPct,
      bridgeXPct,
      lowerExitLevel: lowerLast?.level ?? lower.zone.levelEnd,
      upperEntryLevel: upperFirst?.level ?? upper.zone.levelStart,
    });
  }

  return {
    zonesBottomToTop,
    zonesTopToBottom: [...zonesBottomToTop].reverse(),
    nodesByLevel: allNodes,
    seams,
    segments,
    fullPathD: fullCommands.join(' '),
    steppingStones,
    totalVirtualWidth: WORLD_MAP_VIRTUAL_WIDTH,
    totalVirtualHeight,
  };
}

/**
 * Computes minimum Euclidean distance (in virtual units, where width=100)
 * between any two nodes in the unified layout to verify zero overlap/crowding.
 */
export function computeMinNodeDistance(layout: UnifiedWorldMapLayout): number {
  const nodes = layout.nodesByLevel;
  let minDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const dx = nodes[i].xPct - nodes[j].xPct;
      const dy = nodes[i].globalY - nodes[j].globalY;
      const dist = Math.hypot(dx, dy);
      if (dist < minDist) {
        minDist = dist;
      }
    }
  }
  return minDist;
}

/**
 * Resolves the exact next playable level that Home Screen "BAŞLAT" launches directly.
 * Uses the active difficulty's persisted map progress (1..MAX_PLAYABLE_RELEASE_LEVEL):
 * - Fresh difficulty -> Level 1
 * - Completed Levels 1..11 -> Level 12
 * - Completed all 20 levels -> Level 20 (highest unlocked playable level)
 */
export function resolveNextPlayableLevel(progress: WorldMapProgress): number {
  const raw = Math.floor(progress.highestUnlockedLevel || 1);
  return Math.max(1, Math.min(MAX_PLAYABLE_RELEASE_LEVEL, raw));
}
