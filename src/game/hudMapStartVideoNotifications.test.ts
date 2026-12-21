import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IN_GAME_GHOST_NOTIFICATIONS_CONFIG,
  shouldRenderInGameGhostNotifications,
} from './ghostNotificationVisibility';
import {
  buildUnifiedWorldMapLayout,
  computeMinNodeDistance,
  generateWindingNodesForZone,
  resolveNextPlayableLevel,
} from './worldMapPath';
import {
  createInitialMapProgress,
  MAP_ZONES,
  type MapZoneDefinition,
  recordLevelCompletion,
} from './mapProgress';
import {
  createInitialState,
  getHudSnapshot,
  startGame,
} from './engine';
import {
  resolvePublicAssetUrl,
  shouldPlayDifficultyIntro,
} from './difficultyIntroCinematic';
import { MAX_PLAYABLE_RELEASE_LEVEL } from './levels';

test('unified world map stacks Map 2 seamlessly above Map 1 with continuous winding S-curve path', () => {
  const layout = buildUnifiedWorldMapLayout(MAP_ZONES);

  assert.equal(layout.zonesTopToBottom.length, 2);
  assert.equal(layout.zonesTopToBottom[0].zone.id, 'map2_village');
  assert.equal(layout.zonesTopToBottom[1].zone.id, 'map1_swamp');
  assert.equal(layout.nodesByLevel.length, 20);
  assert.equal(layout.segments.length, 19);
  assert.equal(layout.seams.length, 1);

  // Every subsequent level climbs visually upward (globalY strictly decreases from Level 1 to 20)
  for (let i = 1; i < layout.nodesByLevel.length; i++) {
    assert.ok(
      layout.nodesByLevel[i].globalY < layout.nodesByLevel[i - 1].globalY,
      `Level ${layout.nodesByLevel[i].level} should be positioned above Level ${layout.nodesByLevel[i - 1].level}`
    );
  }

  // Genuine winding S-curves (not a straight vertical line) in both zones
  for (const slice of layout.zonesBottomToTop) {
    const xs = slice.nodes.map((n) => n.xPct);
    const spread = Math.max(...xs) - Math.min(...xs);
    assert.ok(
      spread >= 35,
      `Zone ${slice.zone.id} should have bold left-right S-curve spread (>=35%), got ${spread}`
    );
  }

  // Zero overlap / comfortable minimum spacing between ALL 20 nodes
  const minDist = computeMinNodeDistance(layout);
  assert.ok(
    minDist >= 16,
    `Expected generous minimum distance >= 16 virtual units between all nodes, got ${minDist.toFixed(2)}`
  );

  // Cross-map seam bridge smoothly connects Level 10 -> Level 11 with wooden boardwalk planks
  const crossSegment = layout.segments.find((s) => s.isCrossZoneBridge);
  assert.ok(crossSegment, 'Cross-zone bridge segment must exist between Map 1 and Map 2');
  assert.equal(crossSegment.fromLevel, 10);
  assert.equal(crossSegment.toLevel, 11);

  const bridgeStones = layout.steppingStones.filter((s) => s.isBridgeStone);
  assert.ok(bridgeStones.length >= 4, 'Cross-map seam should have boardwalk bridge planks');
  assert.ok(layout.fullPathD.startsWith('M '), 'Full SVG winding path must be valid');
});

test('unified world map layout auto-extends smoothly when future Map 3+ zones are added', () => {
  const futureMap3: MapZoneDefinition = {
    id: 'map2_village',
    index: 2,
    title: 'Harita 3 · Gölge Kalesi',
    shortTitle: 'Gölge Kalesi',
    subtitle: 'Seviye 21 – 30',
    levelStart: 21,
    levelEnd: 30,
    bossLevel: 30,
    bossName: 'Gölge Kralı',
    accentColor: '#A855F7',
    nodes: [],
  };
  const autoNodes = generateWindingNodesForZone(2, 21, 30);
  assert.equal(autoNodes.length, 10);
  assert.equal(autoNodes[9].isBoss, true);

  const layout = buildUnifiedWorldMapLayout([...MAP_ZONES, futureMap3]);
  assert.equal(layout.nodesByLevel.length, 30);
  assert.equal(layout.seams.length, 2);
  assert.ok(computeMinNodeDistance(layout) >= 15);
});

test('resolveNextPlayableLevel directly selects the exact next unlocked playable level for Home Start', () => {
  const fresh = createInitialMapProgress();
  assert.equal(resolveNextPlayableLevel(fresh), 1);

  // Simulate completing Levels 1..11 -> next playable level must be 12
  let prog = fresh;
  for (let lvl = 1; lvl <= 11; lvl++) {
    prog = recordLevelCompletion(prog, lvl, 500, 3, { escapedCount: 0, difficulty: 'normal' }).next;
  }
  assert.equal(resolveNextPlayableLevel(prog), 12);

  // Clamping boundaries
  assert.equal(resolveNextPlayableLevel({ ...fresh, highestUnlockedLevel: 0 }), 1);
  assert.equal(
    resolveNextPlayableLevel({ ...fresh, highestUnlockedLevel: 50 }),
    MAX_PLAYABLE_RELEASE_LEVEL
  );
});

test('in-gameplay ghost notifications are hidden via centralized reversible flag without deleting engine triggers', () => {
  assert.equal(IN_GAME_GHOST_NOTIFICATIONS_CONFIG.visible, false);
  assert.equal(shouldRenderInGameGhostNotifications(), false);
  assert.equal(shouldRenderInGameGhostNotifications(true), true);
  assert.equal(shouldRenderInGameGhostNotifications(false), false);

  // Underlying engine still builds levelIntro notification metadata cleanly (not deleted!)
  const state = createInitialState(390, 844, 0, 'normal');
  startGame(state, Math.random, 1, 'normal');
  const snap = getHudSnapshot(state);
  assert.ok(
    snap.levelIntro !== null && snap.levelIntro.level === 1,
    'Engine levelIntro trigger logic must stay intact even while UI visibility flag is false'
  );
});

test('difficulty intro trigger condition and base-aware asset URL resolution remain intact', () => {
  const mem = new Map<string, string>();
  const storage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };
  assert.equal(shouldPlayDifficultyIntro('normal', storage), true);
  assert.equal(
    resolvePublicAssetUrl('/assets/videos/swamp_ghost_intro.mp4', '/'),
    '/assets/videos/swamp_ghost_intro.mp4'
  );
  assert.equal(
    resolvePublicAssetUrl('/assets/videos/swamp_ghost_intro.mp4', './'),
    './assets/videos/swamp_ghost_intro.mp4'
  );
});
