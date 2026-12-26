import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { resolveActiveMusicState } from './audio';
import {
  formatHelperLiveCounter,
  PHOENIX_HELPER_ID,
} from './helperCompanion';
import { MAP_ZONES } from './mapProgress';
import { buildUnifiedWorldMapLayout, computeMinNodeDistance } from './worldMapPath';
import {
  computeCenteredScrollTopForLevel,
  computeDarkLanternOverlayRect,
  createInitialPlayedLevelsStore,
  DARK_LANTERN_ASPECT_RATIO,
  DARK_LANTERN_UNLIT_ASSET_PATH,
  DRAG_SCROLL_THRESHOLD_PX,
  findOverlappingHotspots,
  FULL_MAP_LANTERN_HOTSPOTS,
  FULL_MAP_PLAQUE_HOTSPOTS,
  getPlayedLevelsForDifficulty,
  isLevelLanternLit,
  isScrollDragGesture,
  loadPlayedLevelsStore,
  MAP_REGIONAL_GHOSTS,
  markDifficultyLevelPlayed,
  PLAYED_LEVELS_STORAGE_KEY,
  resolveActiveZoneFromScroll,
  savePlayedLevelsStore,
  WORLD_MAP_FULL_DIMENSIONS,
} from './worldMapReferenceHotspots';
import { createInitialMapProgress, recordLevelCompletion } from './mapProgress';
import { PLAYER_RESET_STORAGE_KEYS } from './gameReset';
import {
  getSwampButtonAssetUrl,
  resolveSwampCapsuleAssetId,
  resolveSwampIconAssetId,
  resolveSwampTabAssetId,
  SWAMP_BUTTON_ASSETS,
  SWAMP_BUTTON_ATLAS_RELATIVE_PATH,
  SWAMP_BUTTON_MANIFEST_RELATIVE_PATH,
  type SwampButtonAssetId,
} from './uiButtons';

const ROOT = process.cwd();

function readPngDimensions(filePath: string): { width: number; height: number; colorType: number } {
  const buf = fs.readFileSync(filePath);
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${filePath} must be valid PNG`);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const colorType = buf[25];
  return { width, height, colorType };
}

describe('SWAMP GHOST – Main Development Prompt (Sections 12–15)', () => {
  it('Section 12: Scrollable 1–20 World Map covers all 20 levels seamlessly with zero overlaps, drag-vs-tap guard, and real progress star pills', () => {
    assert.equal(MAP_ZONES.length, 2);
    const map1 = MAP_ZONES[0];
    const map2 = MAP_ZONES[1];

    assert.deepEqual(
      map1.nodes.map((n) => n.level),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    );
    assert.deepEqual(
      map2.nodes.map((n) => n.level),
      [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]
    );

    const layout = buildUnifiedWorldMapLayout();
    const minDist = computeMinNodeDistance(layout);
    assert.ok(minDist >= 15, `World map path data must stay valid (minDist=${minDist.toFixed(2)})`);

    // Verify bundled seamless full 1–20 map mural exists & dimensions match metadata
    const fullImgPath = path.join(ROOT, 'src/assets/images/world_map_full_1_20.jpg');
    assert.ok(fs.existsSync(fullImgPath), 'world_map_full_1_20.jpg must exist in src/assets/images/');
    assert.ok(fs.statSync(fullImgPath).size > 200_000, 'world_map_full_1_20.jpg must be high-res seamless mural');
    assert.equal(WORLD_MAP_FULL_DIMENSIONS.width, 768);
    assert.equal(WORLD_MAP_FULL_DIMENSIONS.height, 3148);
    assert.equal(WORLD_MAP_FULL_DIMENSIONS.totalLevels, 20);

    // Strictly Levels 1..20 ONLY (no 21–100 placeholders), ordered top-to-bottom 20 -> 1
    assert.equal(FULL_MAP_LANTERN_HOTSPOTS.length, 20);
    assert.deepEqual(
      FULL_MAP_LANTERN_HOTSPOTS.map((h) => h.level),
      [20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]
    );

    // Verify zone assignments & boss levels strictly at 10 & 20
    for (const h of FULL_MAP_LANTERN_HOTSPOTS) {
      assert.equal(h.zoneId, h.level >= 11 ? 'map2_village' : 'map1_swamp');
      assert.equal(h.isBoss, h.level === 10 || h.level === 20);
      assert.ok(h.leftPct >= 0 && h.leftPct + h.widthPct <= 100, `level ${h.level} x out of bounds`);
      assert.ok(h.topPct >= 0 && h.topPct + h.heightPct <= 100, `level ${h.level} y out of bounds`);
      assert.ok(
        h.starPillRect.leftPct >= 0 && h.starPillRect.leftPct + h.starPillRect.widthPct <= 100,
        `level ${h.level} starPill x out of bounds`
      );
      assert.ok(
        h.starPillRect.topPct >= 0 && h.starPillRect.topPct + h.starPillRect.heightPct <= 100,
        `level ${h.level} starPill y out of bounds`
      );
    }

    // Verify vertical ordering from Level 20 (top) strictly down to Level 1 (bottom)
    for (let i = 0; i < FULL_MAP_LANTERN_HOTSPOTS.length - 1; i += 1) {
      const upper = FULL_MAP_LANTERN_HOTSPOTS[i];
      const lower = FULL_MAP_LANTERN_HOTSPOTS[i + 1];
      assert.ok(
        upper.topPct < lower.topPct,
        `Level ${upper.level} (top=${upper.topPct}) must sit above Level ${lower.level} (top=${lower.topPct})`
      );
    }

    // Verify ZERO overlapping interactive lantern hitboxes
    const lanternRects = FULL_MAP_LANTERN_HOTSPOTS.map((h) => ({ id: `lantern-${h.level}`, rect: h }));
    const overlaps = findOverlappingHotspots(lanternRects);
    assert.deepEqual(overlaps, [], `Interactive lantern hitboxes must not overlap: ${JSON.stringify(overlaps)}`);
    assert.equal(FULL_MAP_PLAQUE_HOTSPOTS.length, 2);

    // Drag-vs-tap guard prevents accidental level clicks during scroll gestures
    assert.equal(isScrollDragGesture(100, 200, 103, 204, 0, DRAG_SCROLL_THRESHOLD_PX), false);
    assert.equal(isScrollDragGesture(100, 200, 100, 224, 0, DRAG_SCROLL_THRESHOLD_PX), true);
    assert.equal(isScrollDragGesture(100, 200, 101, 201, 25, DRAG_SCROLL_THRESHOLD_PX), true);

    // Centered scroll math & dynamic zone tracking across the bridge
    const contentH = 2000;
    const viewportH = 700;
    const lvl1Scroll = computeCenteredScrollTopForLevel(1, contentH, viewportH);
    const lvl20Scroll = computeCenteredScrollTopForLevel(20, contentH, viewportH);
    assert.equal(lvl1Scroll, contentH - viewportH, 'Level 1 centers cleanly at bottom boundary');
    assert.equal(lvl20Scroll, 0, 'Level 20 BOSS centers cleanly at top boundary');
    assert.equal(resolveActiveZoneFromScroll(lvl1Scroll, viewportH, contentH), 'map1_swamp');
    assert.equal(resolveActiveZoneFromScroll(lvl20Scroll, viewportH, contentH), 'map2_village');

    // Verify WorldMapView renders the seamless 1–20 scrollable mural with pinned header/footer,
    // single real-progress star capsules, and ZERO synthetic double lanterns
    const worldMapSrc = fs.readFileSync(path.join(ROOT, 'src/components/WorldMapView.tsx'), 'utf8');
    assert.ok(worldMapSrc.includes('world_map_full_1_20.jpg'));
    assert.ok(worldMapSrc.includes('data-testid="world-map-scroll-container"'));
    assert.ok(worldMapSrc.includes('overflow-y-auto'));
    assert.ok(worldMapSrc.includes('FULL_MAP_LANTERN_HOTSPOTS'));
    assert.ok(worldMapSrc.includes('data-testid={`map-node-stars-${spot.level}`}'));
    assert.ok(worldMapSrc.includes('data-testid="world-map-top-bar"'));
    assert.ok(worldMapSrc.includes('data-testid="world-map-bottom-bar"'));
    assert.ok(worldMapSrc.includes('data-testid="map-phoenix-offer-btn"'));
    assert.ok(worldMapSrc.includes('data-testid="map-dragon-widget-btn"'));
    assert.equal(worldMapSrc.includes('WorldMapLantern'), false);
    assert.equal(worldMapSrc.includes('world-map-wooden-bridge-'), false);
    assert.equal(worldMapSrc.includes('MAP_GHOST_LANDMARKS'), false);
    assert.equal(worldMapSrc.includes('map1_swamp_path_1796472864989'), false);
    assert.equal(worldMapSrc.includes('map2_village_path_1796472863363'), false);
  });

  it('Section 12B: Lantern lighting strictly follows real saved progress and exactly 12 regional reference ghosts sit cleanly without overlaps', () => {
    // 1. Both clean lit and unlit map murals must exist
    const unlitImgPath = path.join(ROOT, 'src/assets/images/world_map_unlit_1_20.jpg');
    assert.ok(fs.existsSync(unlitImgPath), 'world_map_unlit_1_20.jpg must exist');
    assert.ok(fs.statSync(unlitImgPath).size > 200_000, 'world_map_unlit_1_20.jpg must be full-res mural');

    // 2. Fresh player progress: ALL 20 lanterns (including unlocked Level 1!) MUST start UNLIT
    const freshProgress = createInitialMapProgress();
    for (let lvl = 1; lvl <= 20; lvl += 1) {
      assert.equal(
        isLevelLanternLit(freshProgress, lvl, []),
        false,
        `Level ${lvl} must be UNLIT before player plays or completes it`
      );
    }

    // 3. Only COMPLETED levels light up; unlocked-uncompleted and locked levels stay UNLIT
    assert.equal(isLevelLanternLit(freshProgress, 1, [1, 2, 10, 15]), false);
    assert.equal(isLevelLanternLit(freshProgress, 2, [1, 2, 10, 15]), false);
    assert.equal(isLevelLanternLit(freshProgress, 10, [1, 2, 10, 15]), false);
    assert.equal(isLevelLanternLit(freshProgress, 15, [1, 2, 10, 15]), false);

    // 4. Completing Levels 1–14 lights ONLY Levels 1–14; newly unlocked uncompleted Level 15 stays UNLIT!
    let prog = freshProgress;
    for (let lvl = 1; lvl <= 14; lvl += 1) {
      prog = recordLevelCompletion(prog, lvl, 3, 1200).next;
    }
    for (let lvl = 1; lvl <= 14; lvl += 1) {
      assert.equal(isLevelLanternLit(prog, lvl, []), true, `Completed Level ${lvl} must be LIT`);
    }
    assert.equal(isLevelLanternLit(prog, 15, []), false, 'Unlocked uncompleted Level 15 must stay UNLIT');
    assert.equal(isLevelLanternLit(prog, 15, [15]), false, 'Unlocked uncompleted Level 15 stays UNLIT until completed');
    assert.equal(isLevelLanternLit(prog, 16, [15, 16]), false, 'Locked Level 16 must stay UNLIT');

    // 5. Played levels persist cleanly across reload and are included in reset allowlist
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v);
      },
    };
    let playedStore = createInitialPlayedLevelsStore();
    playedStore = markDifficultyLevelPlayed(playedStore, 'normal', 1);
    playedStore = markDifficultyLevelPlayed(playedStore, 'normal', 6);
    playedStore = markDifficultyLevelPlayed(playedStore, 'normal', 6); // idempotent
    savePlayedLevelsStore(playedStore, storage);
    const reloaded = loadPlayedLevelsStore(storage);
    assert.deepEqual(getPlayedLevelsForDifficulty(reloaded, 'normal'), [1, 6]);
    assert.deepEqual(getPlayedLevelsForDifficulty(reloaded, 'hard'), []);
    assert.ok(PLAYER_RESET_STORAGE_KEYS.includes(PLAYED_LEVELS_STORAGE_KEY));

    // 6. Strictly 12 unique regional reference ghosts — exact region buckets, zero duplicates, zero mix-ups
    assert.equal(MAP_REGIONAL_GHOSTS.length, 12, 'Map must contain strictly 12 regional ghosts');
    const uniqueIds = new Set(MAP_REGIONAL_GHOSTS.map((g) => g.id));
    assert.equal(uniqueIds.size, 12, 'Every ghost must appear strictly once (zero duplicates)');

    const bataklikNormal = MAP_REGIONAL_GHOSTS.filter((g) => g.regionBucket === 'bataklik_1_9');
    const bataklikBoss = MAP_REGIONAL_GHOSTS.filter((g) => g.regionBucket === 'bataklik_boss_10');
    const villageSpecial = MAP_REGIONAL_GHOSTS.filter((g) => g.regionBucket === 'gizemli_koy_11_19');
    const villageBoss = MAP_REGIONAL_GHOSTS.filter((g) => g.regionBucket === 'gizemli_koy_boss_20');

    assert.deepEqual(
      bataklikNormal.map((g) => g.id).sort(),
      ['fast', 'fat', 'normal', 'small', 'tall']
    );
    assert.deepEqual(
      bataklikBoss.map((g) => ({ id: g.id, bossLevel: g.bossLevel, badge: g.bossBadgeText })),
      [{ id: 'rare', bossLevel: 10, badge: 'LVL 10 BOSS' }]
    );
    assert.deepEqual(
      villageSpecial.map((g) => g.id).sort(),
      ['fiery', 'prankster', 'scary', 'scholar', 'wealthy']
    );
    assert.deepEqual(
      villageBoss.map((g) => ({ id: g.id, bossLevel: g.bossLevel, badge: g.bossBadgeText })),
      [{ id: 'giant', bossLevel: 20, badge: 'LVL 20 BOSS' }]
    );

    // Every ghost must live in the vertical half of its own region (Gizemli Köy < 44%, Bataklık >= 44%)
    for (const g of MAP_REGIONAL_GHOSTS) {
      const spriteFullPath = path.join(ROOT, 'public', g.spritePath.replace(/^\//, ''));
      assert.ok(fs.existsSync(spriteFullPath), `Missing regional ghost sprite: ${g.spritePath}`);
      const dims = readPngDimensions(spriteFullPath);
      assert.equal(dims.colorType, 6, `${g.id} sprite must be transparent RGBA PNG`);
      assert.ok(g.leftPct >= 0 && g.leftPct + g.widthPct <= 100, `ghost ${g.id} x out of bounds`);
      assert.ok(g.topPct >= 0 && g.topPct + g.heightPct <= 100, `ghost ${g.id} y out of bounds`);

      if (g.zoneId === 'map2_village') {
        assert.ok(
          g.topPct + g.heightPct <= WORLD_MAP_FULL_DIMENSIONS.bridgeSplitPct,
          `Gizemli Köy ghost ${g.id} must stay strictly above wooden bridge (<44%)`
        );
      } else {
        assert.ok(
          g.topPct >= WORLD_MAP_FULL_DIMENSIONS.bridgeSplitPct,
          `Bataklık ghost ${g.id} must stay strictly below wooden bridge (>=44%)`
        );
      }
    }

    // Hızlı Hayalet must use the exact reference goggles sprite
    const fastGhost = MAP_REGIONAL_GHOSTS.find((g) => g.id === 'fast');
    assert.equal(fastGhost?.spritePath, '/assets/ghosts/map_fast_goggles.png');

    // 7. ZERO overlaps between any ghost and any lantern, star pill, wooden plaque, or another ghost!
    const allRects: Array<{ id: string; rect: { leftPct: number; topPct: number; widthPct: number; heightPct: number } }> = [
      ...MAP_REGIONAL_GHOSTS.map((g) => ({ id: `ghost-${g.id}`, rect: g })),
      ...FULL_MAP_LANTERN_HOTSPOTS.map((h) => ({ id: `lantern-${h.level}`, rect: h })),
      ...FULL_MAP_LANTERN_HOTSPOTS.map((h) => ({ id: `stars-${h.level}`, rect: h.starPillRect })),
      ...FULL_MAP_PLAQUE_HOTSPOTS.map((p) => ({ id: `plaque-${p.zoneId}`, rect: p })),
    ];
    const ghostOverlaps = findOverlappingHotspots(allRects).filter(
      ([a, b]) => a.startsWith('ghost-') || b.startsWith('ghost-')
    );
    assert.deepEqual(
      ghostOverlaps,
      [],
      `Regional ghosts must never overlap lanterns, star pills, plaques, or each other: ${JSON.stringify(ghostOverlaps)}`
    );

    // 8. WorldMapView uses unlit mural + progress-gated lit overlay + MAP_REGIONAL_GHOSTS
    const worldMapSrc = fs.readFileSync(path.join(ROOT, 'src/components/WorldMapView.tsx'), 'utf8');
    assert.ok(worldMapSrc.includes('world_map_unlit_1_20.jpg'));
    assert.ok(worldMapSrc.includes('world-map-lit-lanterns-layer'));
    assert.ok(worldMapSrc.includes('MAP_REGIONAL_GHOSTS'));
    assert.ok(worldMapSrc.includes('data-lantern-lit='));
  });

  it('Section 12C: Unplayed levels render user dark lantern RGBA asset with separate centered number layer and Boss crown identity on 10 & 20', () => {
    const darkAssetFullPath = path.join(
      ROOT,
      'public',
      DARK_LANTERN_UNLIT_ASSET_PATH.replace(/^\//, '')
    );
    assert.ok(fs.existsSync(darkAssetFullPath), 'dark_lantern_unlit.png must exist in public/assets/map/');
    const dims = readPngDimensions(darkAssetFullPath);
    assert.equal(dims.colorType, 6, 'dark_lantern_unlit.png must be transparent RGBA PNG (colorType 6)');
    assert.equal(dims.width, 360);
    assert.equal(dims.height, 555);
    assert.ok(
      Math.abs(dims.width / dims.height - DARK_LANTERN_ASPECT_RATIO) < 0.001,
      'DARK_LANTERN_ASPECT_RATIO must match natural dark lantern image ratio'
    );

    // Every level 1–20 computes a valid in-bounds natural-ratio rect seated directly above its star pill
    let maxNormalHeight = 0;
    let minBossHeight = Number.POSITIVE_INFINITY;
    for (const spot of FULL_MAP_LANTERN_HOTSPOTS) {
      const rect = computeDarkLanternOverlayRect(spot);
      assert.ok(rect.leftPct >= 0 && rect.leftPct + rect.widthPct <= 100, `dark lantern ${spot.level} x out of bounds`);
      assert.ok(rect.topPct >= 0 && rect.topPct + rect.heightPct <= 100, `dark lantern ${spot.level} y out of bounds`);
      const renderedPxW = (rect.widthPct / 100) * WORLD_MAP_FULL_DIMENSIONS.width;
      const renderedPxH = (rect.heightPct / 100) * WORLD_MAP_FULL_DIMENSIONS.height;
      assert.ok(
        Math.abs(renderedPxW / renderedPxH - DARK_LANTERN_ASPECT_RATIO) < 0.005,
        `dark lantern ${spot.level} must preserve natural aspect ratio without stretching`
      );
      if (spot.isBoss) {
        minBossHeight = Math.min(minBossHeight, rect.heightPct);
      } else {
        maxNormalHeight = Math.max(maxNormalHeight, rect.heightPct);
      }
    }
    assert.ok(
      minBossHeight > maxNormalHeight,
      `Boss dark lanterns (${minBossHeight.toFixed(2)}%) must remain larger than normal dark lanterns (${maxNormalHeight.toFixed(2)}%)`
    );

    // WorldMapView wires dark lantern image, separate number overlay, and Boss crown/label for unplayed levels
    const worldMapSrc = fs.readFileSync(path.join(ROOT, 'src/components/WorldMapView.tsx'), 'utf8');
    assert.ok(worldMapSrc.includes('DARK_LANTERN_UNLIT_ASSET_PATH'));
    assert.ok(worldMapSrc.includes('world-map-unlit-lanterns-layer'));
    assert.ok(worldMapSrc.includes('data-testid={`map-lantern-dark-${spot.level}`}'));
    assert.ok(worldMapSrc.includes('data-testid={`map-lantern-dark-num-${spot.level}`}'));
    assert.ok(worldMapSrc.includes('data-testid={`map-lantern-dark-boss-crown-${spot.level}`}'));
    assert.ok(worldMapSrc.includes('data-testid={`map-lantern-dark-boss-label-${spot.level}`}'));
  });

  it('Section 13: Level Complete renders a real interactive UI popup (ZERO video playback) and plays celebration audio cleanly', () => {
    const modalSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/LevelCompleteModal.tsx'),
      'utf8'
    );
    // Video must NEVER be rendered inside LevelCompleteModal
    assert.equal(modalSrc.includes('<video'), false, 'LevelCompleteModal must NEVER render a <video> element');
    assert.equal(modalSrc.includes('.mp4'), false, 'LevelCompleteModal must NOT play an MP4 video');
    assert.ok(modalSrc.includes('data-testid="level-complete-popup-card"'));
    assert.ok(modalSrc.includes('data-testid="level-complete-stars"'));
    assert.ok(modalSrc.includes('data-testid="level-complete-score"'));
    assert.ok(modalSrc.includes('data-testid="level-complete-ghost-crew"'));
    assert.ok(modalSrc.includes('data-testid="level-complete-continue-btn"'));
    assert.ok(modalSrc.includes('data-testid="level-complete-replay-btn"'));
    assert.ok(modalSrc.includes('data-testid="level-complete-map-btn"'));

    // With real interactive popup (levelCompleteVideoPlaying: false), celebration music plays
    const duringPopup = resolveActiveMusicState({
      introPlaying: false,
      activeDifficultyIntro: null,
      hudPhase: 'playing',
      worldMapOpen: false,
      levelCompleteKey: 'run_1_lvl_3',
      levelCompleteVideoPlaying: false,
      rewardChestOpen: false,
      rewardChestKey: null,
    });
    assert.equal(duringPopup.track, 'level_complete');

    // When popup closes and next level starts, gameplay music resumes smoothly
    const afterPopupToGameplay = resolveActiveMusicState({
      introPlaying: false,
      activeDifficultyIntro: null,
      hudPhase: 'playing',
      worldMapOpen: false,
      levelCompleteKey: null,
      levelCompleteVideoPlaying: false,
      rewardChestOpen: false,
      rewardChestKey: null,
    });
    assert.equal(afterPopupToGameplay.track, 'gameplay');

    // When returning to map/menu after popup, menu_map music resumes cleanly
    const afterPopupToMap = resolveActiveMusicState({
      introPlaying: false,
      activeDifficultyIntro: null,
      hudPhase: 'paused',
      worldMapOpen: true,
      levelCompleteKey: null,
      levelCompleteVideoPlaying: false,
      rewardChestOpen: false,
      rewardChestKey: null,
    });
    assert.equal(afterPopupToMap.track, 'menu_map');

    // Zero-stretch 3-slice border-image scaling in SwampButton
    const swampBtnSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/SwampButton.tsx'),
      'utf8'
    );
    assert.ok(swampBtnSrc.includes('borderImageSource'));
    assert.equal(swampBtnSrc.includes('object-fill'), false, 'SwampButton must never stretch PNG artwork with object-fill');
  });

  it('Section 14: Helper ghost switcher has zero Açık/Kapalı toggle and formats live remaining seconds/taps accurately', () => {
    // 1. Timed helper -> real remaining seconds
    const timedStart = formatHelperLiveCounter({
      helperId: 'helper_frost',
      enabled: true,
      isContinuousAttack: false,
      attackMode: 'timed_real_attack',
      autoAttackTimerSec: 0,
      autoAttackIntervalSec: 8,
      validTapCount: 0,
      effectiveTapInterval: 0,
      phoenixQuotaExhausted: false,
    });
    assert.deepEqual(timedStart, { visible: true, kind: 'seconds', value: 8, text: '8 sn' });

    const timedMid = formatHelperLiveCounter({
      helperId: 'helper_frost',
      enabled: true,
      isContinuousAttack: false,
      attackMode: 'timed_real_attack',
      autoAttackTimerSec: 2.3,
      autoAttackIntervalSec: 8,
      validTapCount: 0,
      effectiveTapInterval: 0,
      phoenixQuotaExhausted: false,
    });
    assert.deepEqual(timedMid, { visible: true, kind: 'seconds', value: 6, text: '6 sn' });

    // 2. Tap-assisted helper -> digit-only remaining taps (no text, hidden for 1-tap helpers)
    const tapStart = formatHelperLiveCounter({
      helperId: 'helper_basic',
      enabled: true,
      isContinuousAttack: false,
      attackMode: 'tap_assisted',
      autoAttackTimerSec: 0,
      autoAttackIntervalSec: 0,
      validTapCount: 3,
      effectiveTapInterval: 15,
      phoenixQuotaExhausted: false,
    });
    assert.deepEqual(tapStart, { visible: true, kind: 'taps', value: 12, text: '12' });

    // 3. Continuous helper (Dragon) -> no unnecessary counter
    const dragonCounter = formatHelperLiveCounter({
      helperId: 'helper_dragon',
      enabled: true,
      isContinuousAttack: true,
      attackMode: 'timed_real_attack',
      autoAttackTimerSec: 0.4,
      autoAttackIntervalSec: 1.5,
      validTapCount: 0,
      effectiveTapInterval: 0,
      phoenixQuotaExhausted: false,
    });
    assert.equal(dragonCounter.visible, false);

    // 4. Exhausted Phoenix -> hidden cleanly
    const phoenixExhausted = formatHelperLiveCounter({
      helperId: PHOENIX_HELPER_ID,
      enabled: true,
      isContinuousAttack: false,
      attackMode: 'timed_real_attack',
      autoAttackTimerSec: 1.0,
      autoAttackIntervalSec: 3.0,
      validTapCount: 0,
      effectiveTapInterval: 0,
      phoenixQuotaExhausted: true,
    });
    assert.equal(phoenixExhausted.visible, false);

    // 5. Verify GameHud & GhostShopModal contain ZERO old Açık/Kapalı toggle controls
    const gameHudSrc = fs.readFileSync(path.join(ROOT, 'src/components/GameHud.tsx'), 'utf8');
    assert.equal(gameHudSrc.includes('hud-helper-toggle-btn'), false);
    assert.ok(gameHudSrc.includes('data-testid="hud-helper-switcher"'));
    assert.ok(gameHudSrc.includes('data-testid="hud-helper-live-counter"'));

    const shopSrc = fs.readFileSync(path.join(ROOT, 'src/components/GhostShopModal.tsx'), 'utf8');
    assert.equal(shopSrc.includes('shop-helper-enabled-toggle-btn'), false);
  });

  it('Section 15: All 26 Purple-Gold transparent PNG buttons, atlas & manifest exist at exact target dimensions and state resolvers map cleanly', () => {
    const ids = Object.keys(SWAMP_BUTTON_ASSETS) as SwampButtonAssetId[];
    assert.equal(ids.length, 26, 'All 26 purple-gold button PNG assets must be registered');

    for (const id of ids) {
      const spec = SWAMP_BUTTON_ASSETS[id];
      const fullPath = path.join(ROOT, 'public', spec.relativePath);
      assert.ok(fs.existsSync(fullPath), `Missing button asset: ${spec.relativePath}`);
      const { width, height, colorType } = readPngDimensions(fullPath);
      assert.equal(width, spec.width, `${id} width must be ${spec.width}`);
      assert.equal(height, spec.height, `${id} height must be ${spec.height}`);
      // PNG colorType 6 = RGBA (Truecolor with alpha) or 4 = Grayscale+alpha
      assert.ok(colorType === 6 || colorType === 4, `${id} must preserve alpha transparency`);
      assert.ok(getSwampButtonAssetUrl(id, '/').endsWith(spec.relativePath));
    }

    const atlasPath = path.join(ROOT, 'public', SWAMP_BUTTON_ATLAS_RELATIVE_PATH);
    const manifestPath = path.join(ROOT, 'public', SWAMP_BUTTON_MANIFEST_RELATIVE_PATH);
    assert.ok(fs.existsSync(atlasPath), 'buttons_atlas.png must exist');
    assert.ok(fs.existsSync(manifestPath), 'buttons_atlas.json must exist');
    const atlasDims = readPngDimensions(atlasPath);
    assert.equal(atlasDims.colorType, 6, 'buttons_atlas.png must be RGBA transparent');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.equal(Object.keys(manifest.frames).length, 26);

    // State resolver checks
    assert.equal(resolveSwampCapsuleAssetId('large', { pressed: false }), 'button_primary_large');
    assert.equal(resolveSwampCapsuleAssetId('large', { pressed: true }), 'button_primary_large_pressed');
    assert.equal(resolveSwampCapsuleAssetId('medium', { locked: true }), 'button_state_locked');
    assert.equal(resolveSwampCapsuleAssetId('buy', { disabled: true }), 'button_state_disabled');
    assert.equal(resolveSwampCapsuleAssetId('reward', {}), 'button_action_reward');
    assert.equal(resolveSwampIconAssetId('back'), 'button_icon_back');
    assert.equal(resolveSwampIconAssetId('close'), 'button_icon_close');
    assert.equal(resolveSwampIconAssetId('round', true), 'button_icon_round_pressed');
    assert.equal(resolveSwampIconAssetId('square', true), 'button_icon_square_pressed');
    assert.equal(resolveSwampTabAssetId(true, 'normal'), 'button_tab_active');
    assert.equal(resolveSwampTabAssetId(false, 'normal'), 'button_tab_inactive');
    assert.equal(resolveSwampTabAssetId(true, 'small'), 'button_tab_small_active');
    assert.equal(resolveSwampTabAssetId(false, 'small'), 'button_tab_small_inactive');
  });
});
