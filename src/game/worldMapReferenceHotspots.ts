import type { MapZoneId } from './mapProgress';

export interface PercentageRect {
  readonly leftPct: number;
  readonly topPct: number;
  readonly widthPct: number;
  readonly heightPct: number;
}

export interface FullMapLanternHotspot extends PercentageRect {
  readonly level: number;
  readonly zoneId: MapZoneId;
  readonly isBoss: boolean;
  /** Exact percentage rect covering the painted dark 3-star oval directly beneath this lantern */
  readonly starPillRect: PercentageRect;
}

export interface ReferencePlaqueHotspot extends PercentageRect {
  readonly zoneId: MapZoneId;
  readonly label: string;
  readonly levelStart: number;
  readonly levelEnd: number;
}

/**
 * Exact natural dimensions of the full seamless scrollable 1–20 map mural
 * (`src/assets/images/world_map_full_1_20.jpg`, 768x3148).
 */
export const WORLD_MAP_FULL_DIMENSIONS = {
  width: 768,
  height: 3148,
  aspectRatio: 768 / 3148,
  /** Vertical percentage of the wooden bridge dividing Gizemli Köy (top, <44%) and Bataklık (bottom, >=44%) */
  bridgeSplitPct: 44.0,
  totalLevels: 20,
} as const;

/**
 * Minimum pointer movement (in CSS pixels) or scroll offset delta that classifies a gesture
 * as scrolling rather than a level-launch tap. Prevents accidental level starts while scrolling.
 */
export const DRAG_SCROLL_THRESHOLD_PX = 10;

/**
 * Exact percentage hitboxes and star-pill slots measured directly on `world_map_full_1_20.jpg`
 * for ALL 20 playable levels (Levels 1–20 only).
 * Top-to-bottom order: 20 BOSS -> 19 -> 18 -> 17 -> 16 -> 15 -> 14 -> 13 -> 12 -> 11 ->
 * [Wooden Bridge] -> 10 BOSS -> 9 -> 8 -> 7 -> 6 -> 5 -> 4 -> 3 -> 2 -> 1.
 */
export const FULL_MAP_LANTERN_HOTSPOTS: readonly FullMapLanternHotspot[] = [
  {
    level: 20,
    zoneId: 'map2_village',
    isBoss: true,
    leftPct: 45.2,
    topPct: 2.4,
    widthPct: 14.6,
    heightPct: 5.1,
    starPillRect: { leftPct: 46.7, topPct: 6.52, widthPct: 11.8, heightPct: 1.04 },
  },
  {
    level: 19,
    zoneId: 'map2_village',
    isBoss: false,
    leftPct: 23.6,
    topPct: 5.7,
    widthPct: 11.6,
    heightPct: 4.3,
    starPillRect: { leftPct: 23.5, topPct: 9.08, widthPct: 11.8, heightPct: 1.04 },
  },
  {
    level: 18,
    zoneId: 'map2_village',
    isBoss: false,
    leftPct: 64.5,
    topPct: 11.1,
    widthPct: 11.4,
    heightPct: 4.6,
    starPillRect: { leftPct: 64.4, topPct: 14.78, widthPct: 11.8, heightPct: 1.04 },
  },
  {
    level: 17,
    zoneId: 'map2_village',
    isBoss: false,
    leftPct: 39.2,
    topPct: 18.2,
    widthPct: 11.4,
    heightPct: 3.9,
    starPillRect: { leftPct: 39.3, topPct: 21.12, widthPct: 11.4, heightPct: 1.02 },
  },
  {
    level: 16,
    zoneId: 'map2_village',
    isBoss: false,
    leftPct: 44.5,
    topPct: 22.4,
    widthPct: 11.8,
    heightPct: 4.1,
    starPillRect: { leftPct: 44.9, topPct: 25.54, widthPct: 11.4, heightPct: 1.02 },
  },
  {
    level: 15,
    zoneId: 'map2_village',
    isBoss: false,
    leftPct: 23.8,
    topPct: 26.8,
    widthPct: 11.2,
    heightPct: 4.1,
    starPillRect: { leftPct: 23.6, topPct: 29.92, widthPct: 11.6, heightPct: 1.02 },
  },
  {
    level: 14,
    zoneId: 'map2_village',
    isBoss: false,
    leftPct: 39.6,
    topPct: 29.5,
    widthPct: 11.2,
    heightPct: 4.2,
    starPillRect: { leftPct: 39.3, topPct: 32.88, widthPct: 11.6, heightPct: 1.02 },
  },
  {
    level: 13,
    zoneId: 'map2_village',
    isBoss: false,
    leftPct: 64.4,
    topPct: 32.5,
    widthPct: 11.2,
    heightPct: 3.6,
    starPillRect: { leftPct: 64.3, topPct: 35.96, widthPct: 11.8, heightPct: 1.04 },
  },
  {
    level: 12,
    zoneId: 'map2_village',
    isBoss: false,
    leftPct: 59.3,
    topPct: 36.2,
    widthPct: 11.2,
    heightPct: 3.9,
    starPillRect: { leftPct: 59.2, topPct: 39.3, widthPct: 11.8, heightPct: 1.04 },
  },
  {
    level: 11,
    zoneId: 'map2_village',
    isBoss: false,
    leftPct: 39.6,
    topPct: 38.6,
    widthPct: 11.2,
    heightPct: 4.4,
    starPillRect: { leftPct: 39.4, topPct: 42.22, widthPct: 11.8, heightPct: 1.04 },
  },
  {
    level: 10,
    zoneId: 'map1_swamp',
    isBoss: true,
    leftPct: 47.0,
    topPct: 44.8,
    widthPct: 13.0,
    heightPct: 4.8,
    starPillRect: { leftPct: 47.5, topPct: 49.3, widthPct: 12.0, heightPct: 1.06 },
  },
  {
    level: 9,
    zoneId: 'map1_swamp',
    isBoss: false,
    leftPct: 38.6,
    topPct: 49.7,
    widthPct: 10.8,
    heightPct: 3.5,
    starPillRect: { leftPct: 38.5, topPct: 52.22, widthPct: 11.4, heightPct: 1.02 },
  },
  {
    level: 8,
    zoneId: 'map1_swamp',
    isBoss: false,
    leftPct: 27.6,
    topPct: 52.3,
    widthPct: 10.8,
    heightPct: 3.9,
    starPillRect: { leftPct: 27.5, topPct: 55.12, widthPct: 11.6, heightPct: 1.02 },
  },
  {
    level: 7,
    zoneId: 'map1_swamp',
    isBoss: false,
    leftPct: 47.2,
    topPct: 54.8,
    widthPct: 11.2,
    heightPct: 4.0,
    starPillRect: { leftPct: 47.2, topPct: 57.88, widthPct: 11.4, heightPct: 0.94 },
  },
  {
    level: 6,
    zoneId: 'map1_swamp',
    isBoss: false,
    leftPct: 51.0,
    topPct: 61.1,
    widthPct: 11.2,
    heightPct: 4.0,
    starPillRect: { leftPct: 51.0, topPct: 64.14, widthPct: 11.4, heightPct: 0.94 },
  },
  {
    level: 5,
    zoneId: 'map1_swamp',
    isBoss: false,
    leftPct: 27.6,
    topPct: 64.2,
    widthPct: 11.2,
    heightPct: 4.0,
    starPillRect: { leftPct: 27.6, topPct: 67.28, widthPct: 11.4, heightPct: 0.94 },
  },
  {
    level: 4,
    zoneId: 'map1_swamp',
    isBoss: false,
    leftPct: 64.6,
    topPct: 68.0,
    widthPct: 11.2,
    heightPct: 4.0,
    starPillRect: { leftPct: 64.6, topPct: 71.1, widthPct: 11.4, heightPct: 0.94 },
  },
  {
    level: 3,
    zoneId: 'map1_swamp',
    isBoss: false,
    leftPct: 39.4,
    topPct: 74.2,
    widthPct: 11.2,
    heightPct: 4.0,
    starPillRect: { leftPct: 39.4, topPct: 77.34, widthPct: 11.4, heightPct: 0.94 },
  },
  {
    level: 2,
    zoneId: 'map1_swamp',
    isBoss: false,
    leftPct: 61.2,
    topPct: 80.4,
    widthPct: 11.2,
    heightPct: 4.0,
    starPillRect: { leftPct: 61.2, topPct: 83.58, widthPct: 11.4, heightPct: 0.94 },
  },
  {
    level: 1,
    zoneId: 'map1_swamp',
    isBoss: false,
    leftPct: 47.0,
    topPct: 90.1,
    widthPct: 11.2,
    heightPct: 4.0,
    starPillRect: { leftPct: 47.0, topPct: 93.22, widthPct: 11.4, heightPct: 0.94 },
  },
];

/**
 * Painted wooden zone plaque positions on `world_map_full_1_20.jpg`.
 */
export const FULL_MAP_PLAQUE_HOTSPOTS: readonly ReferencePlaqueHotspot[] = [
  {
    zoneId: 'map1_swamp',
    label: 'LVL 1 - 9 BATAKLIK',
    levelStart: 1,
    levelEnd: 10,
    leftPct: 4.2,
    topPct: 45.2,
    widthPct: 34.2,
    heightPct: 2.9,
  },
  {
    zoneId: 'map2_village',
    label: 'LVL 11 - 19 GİZEMLİ KÖY',
    levelStart: 11,
    levelEnd: 20,
    leftPct: 58.2,
    topPct: 40.9,
    widthPct: 37.8,
    heightPct: 2.8,
  },
];

export function getLanternHotspotByLevel(level: number): FullMapLanternHotspot | undefined {
  return FULL_MAP_LANTERN_HOTSPOTS.find((spot) => spot.level === level);
}

/**
 * Returns true if the pointer moved or the container scrolled beyond the tap threshold,
 * meaning the interaction was a scroll/drag and MUST NOT trigger a level launch.
 */
export function isScrollDragGesture(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  scrollDeltaPx = 0,
  thresholdPx: number = DRAG_SCROLL_THRESHOLD_PX
): boolean {
  const dx = Math.abs(endX - startX);
  const dy = Math.abs(endY - startY);
  return Math.hypot(dx, dy) > thresholdPx || Math.abs(scrollDeltaPx) > thresholdPx;
}

/**
 * Computes the vertical scrollTop needed to center a given level lantern in the scroll viewport,
 * clamped cleanly to [0, maxScrollTop].
 */
export function computeCenteredScrollTopForLevel(
  level: number,
  contentHeightPx: number,
  viewportHeightPx: number
): number {
  const maxScroll = Math.max(0, contentHeightPx - viewportHeightPx);
  if (maxScroll <= 0) return 0;
  const spot = getLanternHotspotByLevel(level);
  if (!spot) return maxScroll;
  const centerYPct = spot.topPct + spot.heightPct * 0.5;
  const targetY = (centerYPct / 100) * contentHeightPx - viewportHeightPx * 0.5;
  return Math.max(0, Math.min(maxScroll, Math.round(targetY)));
}

/**
 * Determines which map zone (`map1_swamp` or `map2_village`) is currently centered in the viewport.
 */
export function resolveActiveZoneFromScroll(
  scrollTop: number,
  viewportHeightPx: number,
  contentHeightPx: number
): MapZoneId {
  if (contentHeightPx <= 0) return 'map1_swamp';
  const viewportCenterPct = ((scrollTop + viewportHeightPx * 0.5) / contentHeightPx) * 100;
  return viewportCenterPct < WORLD_MAP_FULL_DIMENSIONS.bridgeSplitPct
    ? 'map2_village'
    : 'map1_swamp';
}

export function doPercentageRectsOverlap(a: PercentageRect, b: PercentageRect): boolean {
  const aRight = a.leftPct + a.widthPct;
  const aBottom = a.topPct + a.heightPct;
  const bRight = b.leftPct + b.widthPct;
  const bBottom = b.topPct + b.heightPct;
  return a.leftPct < bRight && aRight > b.leftPct && a.topPct < bBottom && aBottom > b.topPct;
}

export function findOverlappingHotspots(
  rects: readonly { id: string; rect: PercentageRect }[]
): Array<[string, string]> {
  const overlaps: Array<[string, string]> = [];
  for (let i = 0; i < rects.length; i += 1) {
    for (let j = i + 1; j < rects.length; j += 1) {
      if (doPercentageRectsOverlap(rects[i].rect, rects[j].rect)) {
        overlaps.push([rects[i].id, rects[j].id]);
      }
    }
  }
  return overlaps;
}

// ============================================================================
// Progress-Driven Lantern Lighting (Unplayed/Locked = Unlit, Played/Completed = Lit)
// ============================================================================

export const PLAYED_LEVELS_STORAGE_KEY = 'swamp_ghost_played_levels_v1';

export type PlayedLevelsByDifficultyStore = Readonly<Record<string, readonly number[]>>;

export interface SimpleStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export function createInitialPlayedLevelsStore(): PlayedLevelsByDifficultyStore {
  return {};
}

export function loadPlayedLevelsStore(
  storage?: SimpleStorageLike | null
): PlayedLevelsByDifficultyStore {
  try {
    const store =
      storage ??
      (typeof window !== 'undefined' && window.localStorage ? window.localStorage : null);
    if (!store) return {};
    const raw = store.getItem(PLAYED_LEVELS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const cleaned: Record<string, readonly number[]> = {};
    for (const [diffKey, list] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(list)) continue;
      const valid = Array.from(
        new Set(
          list
            .map((n) => (typeof n === 'number' ? Math.floor(n) : Number.NaN))
            .filter((n) => Number.isFinite(n) && n >= 1 && n <= WORLD_MAP_FULL_DIMENSIONS.totalLevels)
        )
      ).sort((a, b) => a - b);
      if (valid.length > 0) {
        cleaned[diffKey] = valid;
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

export function savePlayedLevelsStore(
  data: PlayedLevelsByDifficultyStore,
  storage?: SimpleStorageLike | null
): void {
  try {
    const store =
      storage ??
      (typeof window !== 'undefined' && window.localStorage ? window.localStorage : null);
    if (!store) return;
    store.setItem(PLAYED_LEVELS_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function getPlayedLevelsForDifficulty(
  store: PlayedLevelsByDifficultyStore,
  difficulty: string
): readonly number[] {
  return store[difficulty] ?? [];
}

export function markDifficultyLevelPlayed(
  store: PlayedLevelsByDifficultyStore,
  difficulty: string,
  level: number
): PlayedLevelsByDifficultyStore {
  const safeLevel = Math.floor(level);
  if (
    !Number.isFinite(safeLevel) ||
    safeLevel < 1 ||
    safeLevel > WORLD_MAP_FULL_DIMENSIONS.totalLevels
  ) {
    return store;
  }
  const existing = store[difficulty] ?? [];
  if (existing.includes(safeLevel)) return store;
  const nextList = [...existing, safeLevel].sort((a, b) => a - b);
  return {
    ...store,
    [difficulty]: nextList,
  };
}

/**
 * Determines whether a level lantern on the 1–20 World Map should radiate light.
 * Consistent single source of truth across Map 1 (1–10) and Map 2 (11–20):
 * - Completed levels (saved `completed === true`) are ALWAYS lit (with stars preserved).
 * - Unlocked but not yet completed levels stay UNLIT.
 * - Locked levels stay UNLIT.
 */
export function isLevelLanternLit(
  progress: {
    readonly highestUnlockedLevel: number;
    readonly map2Unlocked: boolean;
    readonly completedLevels: Readonly<
      Record<number | string, { readonly completed?: boolean } | undefined>
    >;
  },
  level: number,
  _playedLevels: readonly number[] = []
): boolean {
  const safeLevel = Math.floor(level);
  if (
    !Number.isFinite(safeLevel) ||
    safeLevel < 1 ||
    safeLevel > WORLD_MAP_FULL_DIMENSIONS.totalLevels
  ) {
    return false;
  }
  const completedMap = progress.completedLevels as Readonly<
    Record<string | number, { readonly completed?: boolean } | undefined>
  >;
  const record = completedMap[safeLevel] ?? completedMap[String(safeLevel)];
  return record?.completed === true;
}

/**
 * Direct transparent RGBA asset derived from the user's dark unlit lantern artwork (`360×555`).
 * Rendered over unplayed/locked levels (1–20) with a separate centered silver-white number layer.
 */
export const DARK_LANTERN_UNLIT_ASSET_PATH = '/assets/map/dark_lantern_unlit.png';
export const DARK_LANTERN_ASPECT_RATIO = 360 / 555;

/**
 * Computes exact aspect-preserving percentage bounds on the 768×3148 map mural so the dark
 * lantern sits centered directly above each level's star/lock capsule at natural proportions.
 */
export function computeDarkLanternOverlayRect(spot: FullMapLanternHotspot): PercentageRect {
  const bodyH = Math.max(1.2, spot.starPillRect.topPct - spot.topPct);
  const heightPct = spot.isBoss
    ? Math.max(4.15, Math.min(4.45, bodyH + 0.08))
    : Math.max(3.22, Math.min(3.78, bodyH + 0.52));
  const widthPct =
    heightPct *
    (WORLD_MAP_FULL_DIMENSIONS.height / WORLD_MAP_FULL_DIMENSIONS.width) *
    DARK_LANTERN_ASPECT_RATIO;
  const centerXPct = spot.starPillRect.leftPct + spot.starPillRect.widthPct * 0.5;
  const leftPct = centerXPct - widthPct * 0.5;
  const topPct = spot.starPillRect.topPct + 0.16 - heightPct;
  return { leftPct, topPct, widthPct, heightPct };
}

// ============================================================================
// Exact 12 Regional Map Ghost Placements (Strictly Partitioned Across 1–20)
// ============================================================================

export type MapRegionalGhostId =
  | 'normal'
  | 'small'
  | 'fast'
  | 'tall'
  | 'fat'
  | 'rare'
  | 'scholar'
  | 'scary'
  | 'fiery'
  | 'prankster'
  | 'wealthy'
  | 'giant';

export type MapGhostRegionBucket =
  | 'bataklik_1_9'
  | 'bataklik_boss_10'
  | 'gizemli_koy_11_19'
  | 'gizemli_koy_boss_20';

export interface MapRegionalGhostSpec extends PercentageRect {
  readonly id: MapRegionalGhostId;
  readonly labelTr: string;
  readonly spritePath: string;
  readonly zoneId: MapZoneId;
  readonly regionBucket: MapGhostRegionBucket;
  readonly isBoss: boolean;
  readonly bossLevel?: 10 | 20;
  readonly bossBadgeText?: 'LVL 10 BOSS' | 'LVL 20 BOSS';
  readonly flipX?: boolean;
  readonly floatDelaySec: number;
  readonly floatDurationSec: number;
}

/**
 * Strictly the 12 official reference ghosts placed naturally in open scenery on `world_map_full_1_20.jpg`:
 * - Bataklık (LVL 1–9): ONLY Normal, Küçük, Hızlı (with goggles), Uzun, Şişman
 * - LVL 10 Boss: ONLY Nadir Hayalet (`LVL 10 BOSS`)
 * - Gizemli Köy (LVL 11–19): ONLY Bilgin, Korkunç, Ateşli, Şakacı, Zengin
 * - LVL 20 Boss: ONLY Dev Hayalet (`LVL 20 BOSS`)
 */
export const MAP_REGIONAL_GHOSTS: readonly MapRegionalGhostSpec[] = [
  // ---- LVL 20 BOSS (Gizemli Köy Bossu) ----
  {
    id: 'giant',
    labelTr: 'Dev Hayalet',
    spritePath: '/assets/ghosts/giant.png',
    zoneId: 'map2_village',
    regionBucket: 'gizemli_koy_boss_20',
    isBoss: true,
    bossLevel: 20,
    bossBadgeText: 'LVL 20 BOSS',
    leftPct: 62.5,
    topPct: 1.6,
    widthPct: 24.5,
    heightPct: 6.2,
    floatDelaySec: 0.2,
    floatDurationSec: 4.4,
  },

  // ---- GİZEMLİ KÖY (LVL 11–19, 5 Özel Hayalet) ----
  {
    id: 'fiery',
    labelTr: 'Ateşli Hayalet',
    spritePath: '/assets/ghosts/fiery.png',
    zoneId: 'map2_village',
    regionBucket: 'gizemli_koy_11_19',
    isBoss: false,
    leftPct: 7.0,
    topPct: 11.4,
    widthPct: 15.8,
    heightPct: 4.3,
    floatDelaySec: 0.4,
    floatDurationSec: 3.6,
  },
  {
    id: 'scholar',
    labelTr: 'Bilgin Hayalet',
    spritePath: '/assets/ghosts/scholar.png',
    zoneId: 'map2_village',
    regionBucket: 'gizemli_koy_11_19',
    isBoss: false,
    leftPct: 72.5,
    topPct: 17.5,
    widthPct: 15.5,
    heightPct: 4.3,
    floatDelaySec: 1.1,
    floatDurationSec: 4.2,
  },
  {
    id: 'wealthy',
    labelTr: 'Zengin Hayalet',
    spritePath: '/assets/ghosts/wealthy.png',
    zoneId: 'map2_village',
    regionBucket: 'gizemli_koy_11_19',
    isBoss: false,
    leftPct: 5.5,
    topPct: 22.0,
    widthPct: 15.5,
    heightPct: 4.4,
    floatDelaySec: 0.7,
    floatDurationSec: 3.9,
  },
  {
    id: 'scary',
    labelTr: 'Korkunç Hayalet',
    spritePath: '/assets/ghosts/scary.png',
    zoneId: 'map2_village',
    regionBucket: 'gizemli_koy_11_19',
    isBoss: false,
    leftPct: 62.5,
    topPct: 27.6,
    widthPct: 15.0,
    heightPct: 4.1,
    floatDelaySec: 1.5,
    floatDurationSec: 3.7,
  },
  {
    id: 'prankster',
    labelTr: 'Şakacı Hayalet',
    spritePath: '/assets/ghosts/prankster.png',
    zoneId: 'map2_village',
    regionBucket: 'gizemli_koy_11_19',
    isBoss: false,
    leftPct: 16.5,
    topPct: 36.4,
    widthPct: 14.8,
    heightPct: 4.1,
    floatDelaySec: 0.9,
    floatDurationSec: 3.5,
  },

  // ---- LVL 10 BOSS (Bataklık Bossu) ----
  {
    id: 'rare',
    labelTr: 'Nadir Hayalet',
    spritePath: '/assets/ghosts/rare.png',
    zoneId: 'map1_swamp',
    regionBucket: 'bataklik_boss_10',
    isBoss: true,
    bossLevel: 10,
    bossBadgeText: 'LVL 10 BOSS',
    leftPct: 64.8,
    topPct: 45.0,
    widthPct: 23.0,
    heightPct: 6.0,
    floatDelaySec: 0.3,
    floatDurationSec: 4.3,
  },

  // ---- BATAKLIK (LVL 1–9, 5 Normal Hayalet) ----
  {
    id: 'normal',
    labelTr: 'Normal Hayalet',
    spritePath: '/assets/ghosts/normal.png',
    zoneId: 'map1_swamp',
    regionBucket: 'bataklik_1_9',
    isBoss: false,
    leftPct: 72.0,
    topPct: 55.2,
    widthPct: 15.2,
    heightPct: 4.3,
    floatDelaySec: 0.2,
    floatDurationSec: 4.0,
  },
  {
    id: 'small',
    labelTr: 'Küçük Hayalet',
    spritePath: '/assets/ghosts/small.png',
    zoneId: 'map1_swamp',
    regionBucket: 'bataklik_1_9',
    isBoss: false,
    leftPct: 16.5,
    topPct: 58.6,
    widthPct: 12.2,
    heightPct: 3.4,
    floatDelaySec: 0.8,
    floatDurationSec: 3.4,
  },
  {
    id: 'fast',
    labelTr: 'Hızlı Hayalet',
    spritePath: '/assets/ghosts/map_fast_goggles.png',
    zoneId: 'map1_swamp',
    regionBucket: 'bataklik_1_9',
    isBoss: false,
    flipX: true,
    leftPct: 74.5,
    topPct: 62.6,
    widthPct: 15.8,
    heightPct: 4.1,
    floatDelaySec: 0.5,
    floatDurationSec: 3.2,
  },
  {
    id: 'tall',
    labelTr: 'Uzun Hayalet',
    spritePath: '/assets/ghosts/tall.png',
    zoneId: 'map1_swamp',
    regionBucket: 'bataklik_1_9',
    isBoss: false,
    leftPct: 15.0,
    topPct: 70.0,
    widthPct: 12.4,
    heightPct: 5.0,
    floatDelaySec: 1.3,
    floatDurationSec: 4.1,
  },
  {
    id: 'fat',
    labelTr: 'Şişman Hayalet',
    spritePath: '/assets/ghosts/fat.png',
    zoneId: 'map1_swamp',
    regionBucket: 'bataklik_1_9',
    isBoss: false,
    leftPct: 71.0,
    topPct: 74.6,
    widthPct: 16.0,
    heightPct: 4.5,
    floatDelaySec: 0.6,
    floatDurationSec: 4.4,
  },
];

