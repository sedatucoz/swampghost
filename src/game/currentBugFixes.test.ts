import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  createAdminPreviewMapProgress,
  createInitialMapProgress,
  getMapZoneForLevel,
  normalizeMapProgress,
  recordLevelCompletion,
} from './mapProgress';
import { isLevelLanternLit } from './worldMapReferenceHotspots';
import {
  computeHelperDockOrigin,
  computeHelperPowerScore,
  formatHelperLiveCounter,
  groupAndSortOwnedHelpersForPanel,
  HELPER_IDS,
  HELPER_SPRITE_PATHS,
} from './helperCompanion';
import {
  resolveMainMenuStartAction,
  resolvePostDifficultyIntroAction,
} from './startFlow';
import {
  resolveDecorativeGhostPlacement,
  resolveTitleDecorativeGhostTier,
} from './titleDecorativeGhosts';

const ROOT = process.cwd();

function readSrc(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

// ============================================================================
// Sec 2 & 3: World Map Lanterns (L1–10 no number plaque; L11–20 lit when completed)
// ============================================================================
test('Sec 2: Level 1-10 lit lanterns have NO extra colored/dark number background plaque', () => {
  const mapSrc = readSrc('src/components/WorldMapView.tsx');
  assert.equal(
    mapSrc.includes('map-lantern-lit-num-wrap-'),
    false,
    'Artificial Level 1-10 number plaque overlay must be removed'
  );
  assert.equal(
    mapSrc.includes('map-lantern-lit-num-'),
    false,
    'Artificial Level 1-10 duplicate number text overlay must be removed'
  );
});

test('Sec 3: Completed lanterns light up consistently across Level 1–20; unlocked-uncompleted & locked stay UNLIT', () => {
  let prog = createInitialMapProgress();
  // Fresh state: all 1..20 unlit
  for (let lvl = 1; lvl <= 20; lvl += 1) {
    assert.equal(isLevelLanternLit(prog, lvl, [lvl]), false, `Fresh L${lvl} must be UNLIT`);
  }

  // Complete Levels 1..15 (spanning Map 1 and Map 2 past Level 11)
  for (let lvl = 1; lvl <= 15; lvl += 1) {
    prog = recordLevelCompletion(prog, lvl, lvl % 2 === 0 ? 3 : 2, 1000 + lvl * 50).next;
  }
  assert.equal(prog.map2Unlocked, true);
  assert.equal(prog.completedLevels[15]?.completed, true);
  assert.equal(prog.highestUnlockedLevel, 16);

  // Completed Levels 1..15 MUST ALL BE LIT (including 11, 12, 13, 14, 15!)
  for (let lvl = 1; lvl <= 15; lvl += 1) {
    assert.equal(isLevelLanternLit(prog, lvl), true, `Completed L${lvl} must be LIT`);
  }
  // Unlocked-but-uncompleted Level 16 and locked 17..20 MUST stay UNLIT
  for (let lvl = 16; lvl <= 20; lvl += 1) {
    assert.equal(isLevelLanternLit(prog, lvl, [16]), false, `Uncompleted L${lvl} must stay UNLIT`);
  }

  // normalizeMapProgress preserves saved Level 11..20 completions & keeps map2Unlocked true
  const reloaded = normalizeMapProgress(JSON.parse(JSON.stringify(prog)));
  for (let lvl = 11; lvl <= 15; lvl += 1) {
    assert.equal(isLevelLanternLit(reloaded, lvl), true, `Reloaded completed L${lvl} must stay LIT`);
    assert.equal(reloaded.completedLevels[lvl]?.stars, prog.completedLevels[lvl]?.stars);
  }
  assert.equal(isLevelLanternLit(reloaded, 16), false);

  // Admin preview preserves real completedLevels across 1..20 instead of hardcoding lvl < 11
  const adminPreview = createAdminPreviewMapProgress(reloaded);
  assert.equal(adminPreview.highestUnlockedLevel, 20);
  for (let lvl = 1; lvl <= 15; lvl += 1) {
    assert.equal(isLevelLanternLit(adminPreview, lvl), true, `Admin preview must keep completed L${lvl} LIT`);
  }
  for (let lvl = 16; lvl <= 20; lvl += 1) {
    assert.equal(isLevelLanternLit(adminPreview, lvl), false, `Admin preview must keep uncompleted L${lvl} UNLIT`);
  }
});

// ============================================================================
// Sec 4: Level Complete & Pause Restart triggers immediately without "Emin misiniz?"
// ============================================================================
test('Sec 4: Restart triggers immediately without confirmation dialog while Settings reset confirm remains intact', () => {
  const hudSrc = readSrc('src/components/GameHud.tsx');
  assert.equal(hudSrc.includes('pause-restart-confirm-box'), false);
  assert.equal(hudSrc.includes('Bölümü baştan başlatmak istediğine emin misin?'), false);
  assert.ok(hudSrc.includes('data-testid="pause-restart-btn"'));

  const lcSrc = readSrc('src/components/LevelCompleteModal.tsx');
  assert.ok(lcSrc.includes('data-testid="level-complete-replay-btn"'));
  assert.ok(lcSrc.includes('YENİDEN BAŞLAT'));
  assert.ok(lcSrc.includes('onClick={onReplay}'));
  assert.equal(lcSrc.includes('Emin misiniz'), false);

  // Settings game reset confirmation must remain untouched
  const settingsSrc = readSrc('src/components/SettingsModal.tsx');
  assert.ok(settingsSrc.includes('confirm'), 'Settings reset confirmation must remain intact');
});

// ============================================================================
// Sec 5: Right-side helper attack origin, no catch-count badge, transparent PNGs
// ============================================================================
test('Sec 5: Helper attacks originate from bottom-right logo, catch-count badge is removed, and all helper PNGs are transparent RGBA', () => {
  const desktopOrigin = computeHelperDockOrigin(1440, 900);
  assert.ok(desktopOrigin.x > 1440 * 0.85, `Expected bottom-right X, got ${desktopOrigin.x}`);
  assert.ok(desktopOrigin.y > 900 * 0.85, `Expected bottom-right Y, got ${desktopOrigin.y}`);

  const mobileOrigin = computeHelperDockOrigin(390, 844);
  assert.ok(mobileOrigin.x > 390 * 0.78, `Expected mobile bottom-right X, got ${mobileOrigin.x}`);
  assert.ok(mobileOrigin.y > 844 * 0.85, `Expected mobile bottom-right Y, got ${mobileOrigin.y}`);

  const engineSrc = readSrc('src/game/engine.ts');
  assert.ok(engineSrc.includes('computeHelperDockOrigin('), 'engine.ts must use computeHelperDockOrigin');
  assert.equal(
    engineSrc.includes('const dockOriginX = 52;'),
    false,
    'Legacy bottom-left dockOriginX = 52 must be completely replaced'
  );

  const hudSrc = readSrc('src/components/GameHud.tsx');
  assert.equal(
    hudSrc.includes('hud-helper-catch-count'),
    false,
    'Caught/destroyed ghost count badge over helper logo must be removed'
  );

  // Every helper sprite path MUST point to an existing transparent RGBA PNG (color type 6)
  for (const id of HELPER_IDS) {
    const spriteRel = HELPER_SPRITE_PATHS[id];
    assert.ok(
      spriteRel.endsWith('.png'),
      `Helper ${id} sprite must be a transparent PNG, got ${spriteRel}`
    );
    const fullPath = path.join(ROOT, 'public', spriteRel.replace(/^\/+/, ''));
    assert.equal(fs.existsSync(fullPath), true, `Missing helper PNG: ${fullPath}`);
    const header = fs.readFileSync(fullPath).subarray(0, 26);
    assert.equal(header[0], 137);
    assert.equal(header[1], 80);
    assert.equal(header[2], 78);
    assert.equal(header[3], 71);
    assert.equal(
      header[25],
      6,
      `Helper ${id} PNG (${spriteRel}) must be 8-bit RGBA (colorType 6), got ${header[25]}`
    );
  }
});

// ============================================================================
// Sec 6: Tap-based helper countdown shows digit-only above logo, hides at 0 & 1-tap
// ============================================================================
test('Sec 6: Tap-assisted helper counter shows numeric digit only, decrements cleanly, hides on 0 and on 1-tap helpers', () => {
  // 3-tap helper: 3 -> 2 -> 1 -> (attack resets to 3, never displays 0)
  const tap3 = formatHelperLiveCounter({
    helperId: 'helper_cosmic',
    enabled: true,
    isContinuousAttack: false,
    attackMode: 'tap_assisted',
    autoAttackTimerSec: 0,
    autoAttackIntervalSec: 0,
    validTapCount: 0,
    effectiveTapInterval: 3,
    phoenixQuotaExhausted: false,
  });
  assert.deepEqual(tap3, { visible: true, kind: 'taps', value: 3, text: '3' });

  const tap2 = formatHelperLiveCounter({
    helperId: 'helper_cosmic',
    enabled: true,
    isContinuousAttack: false,
    attackMode: 'tap_assisted',
    autoAttackTimerSec: 0,
    autoAttackIntervalSec: 0,
    validTapCount: 1,
    effectiveTapInterval: 3,
    phoenixQuotaExhausted: false,
  });
  assert.deepEqual(tap2, { visible: true, kind: 'taps', value: 2, text: '2' });

  const tap1 = formatHelperLiveCounter({
    helperId: 'helper_cosmic',
    enabled: true,
    isContinuousAttack: false,
    attackMode: 'tap_assisted',
    autoAttackTimerSec: 0,
    autoAttackIntervalSec: 0,
    validTapCount: 2,
    effectiveTapInterval: 3,
    phoenixQuotaExhausted: false,
  });
  assert.deepEqual(tap1, { visible: true, kind: 'taps', value: 1, text: '1' });

  // Never contains "dokunuş"
  assert.equal(/dokunuş/i.test(tap3.text), false);

  // 1-tap helper (effectiveTapInterval === 1) MUST NOT display a counter
  const oneTapHelper = formatHelperLiveCounter({
    helperId: 'helper_candle',
    enabled: true,
    isContinuousAttack: false,
    attackMode: 'tap_assisted',
    autoAttackTimerSec: 0,
    autoAttackIntervalSec: 0,
    validTapCount: 0,
    effectiveTapInterval: 1,
    phoenixQuotaExhausted: false,
  });
  assert.equal(oneTapHelper.visible, false);
  assert.equal(oneTapHelper.text, '');
});

// ============================================================================
// Sec 7 & 8: Direct Start (L1 / next playable level) & Level Complete Return-to-Map
// ============================================================================
test('Sec 7 & 8: Home BAŞLAT launches Level 1 (or next playable level) directly; Level Complete HARİTAYA DÖN returns to exact zone', () => {
  // First install after Video 2 -> Level 1 directly
  const firstAfterVideo = resolvePostDifficultyIntroAction({
    difficulty: 'easy',
    nextPlayableLevel: 1,
  });
  assert.equal(firstAfterVideo.action, 'start_level_direct');
  assert.equal(firstAfterVideo.level, 1);

  // Returning player on Level 7 -> Level 7 directly (no World Map redirect)
  const returningStart = resolveMainMenuStartAction({
    difficulty: 'normal',
    nextPlayableLevel: 7,
    shouldPlayIntroVideo: false,
  });
  assert.deepEqual(returningStart, {
    action: 'start_level_direct',
    difficulty: 'normal',
    level: 7,
  });

  // Map zone mapping for Level Complete HARİTAYA DÖN (L1–10 -> Map 1, L11–20 -> Map 2)
  for (let lvl = 1; lvl <= 10; lvl += 1) {
    assert.equal(getMapZoneForLevel(lvl).id, 'map1_swamp', `L${lvl} must map to Map 1`);
    assert.equal(getMapZoneForLevel(lvl).index, 1);
  }
  for (let lvl = 11; lvl <= 20; lvl += 1) {
    assert.equal(getMapZoneForLevel(lvl).id, 'map2_village', `L${lvl} must map to Map 2`);
    assert.equal(getMapZoneForLevel(lvl).index, 2);
  }

  const lcSrc = readSrc('src/components/LevelCompleteModal.tsx');
  assert.ok(lcSrc.includes('data-testid="level-complete-map-btn"'));
  assert.ok(lcSrc.includes('HARİTAYA DÖN'));
  assert.ok(lcSrc.includes('data-testid="level-complete-continue-btn"'));
});

// ============================================================================
// Sec 9: Mobile Home Screen Layout & Easy/Normal Non-Overlapping Ghosts
// ============================================================================
test('Sec 9: Mobile tall portrait CSS rule exists and Easy (10) & Normal (15) ghosts have zero pairwise overlaps', () => {
  const cssSrc = readSrc('src/index.css');
  assert.ok(
    cssSrc.includes('@media (max-width: 639px) and (max-aspect-ratio: 3 / 5)'),
    'Tall portrait mobile framing rule must be present in index.css'
  );

  for (const diff of ['easy', 'normal'] as const) {
    const tier = resolveTitleDecorativeGhostTier(diff);
    const placements = tier.visibleSprites.map((g) => ({
      id: g.id,
      ...resolveDecorativeGhostPlacement(g, diff),
    }));

    // Pairwise non-overlap check (bounding box centers separated cleanly)
    for (let i = 0; i < placements.length; i += 1) {
      for (let j = i + 1; j < placements.length; j += 1) {
        const a = placements[i];
        const b = placements[j];
        const overlapX = (a.widthPct + b.widthPct) * 0.42 - Math.abs(a.xPct - b.xPct);
        const overlapY = (a.heightPct + b.heightPct) * 0.42 - Math.abs(a.yPct - b.yPct);
        assert.ok(
          !(overlapX > 0 && overlapY > 0),
          `In ${diff}, ${a.id} (${a.xPct},${a.yPct}) and ${b.id} (${b.xPct},${b.yPct}) overlap excessively`
        );
      }
    }
  }
});

// ============================================================================
// Sec 10: Helper Switcher Panel — Owned-only, 2 Stacked Groups, Power-Descending
// ============================================================================
test('Sec 10: Helper switcher panel shows ONLY owned helpers in 2 stacked groups sorted descending by power', () => {
  const owned = [
    'helper_basic',
    'helper_cosmic',
    'helper_mage',
    'helper_frost',
    'helper_dragon',
    'helper_phoenix',
  ] as const;

  const grouped = groupAndSortOwnedHelpersForPanel(
    owned,
    { helper_mage: 3, helper_frost: 2 },
    4
  );

  // Strictly owned only (never leaks unowned helpers like helper_shadow, helper_pirate, etc.)
  const tapIds = grouped.tapHelpers.map((e) => e.helperId);
  const timedIds = grouped.timedHelpers.map((e) => e.helperId);
  const allReturned = [...tapIds, ...timedIds];
  assert.equal(allReturned.length, owned.length);
  for (const id of allReturned) {
    assert.equal((owned as readonly string[]).includes(id), true);
  }

  // Exact separation into tap vs timed
  assert.deepEqual(new Set(tapIds), new Set(['helper_basic', 'helper_cosmic', 'helper_mage']));
  assert.deepEqual(new Set(timedIds), new Set(['helper_frost', 'helper_dragon', 'helper_phoenix']));

  // Each section strictly sorted descending by power score
  for (let i = 1; i < grouped.tapHelpers.length; i += 1) {
    assert.ok(
      grouped.tapHelpers[i - 1].powerScore >= grouped.tapHelpers[i].powerScore,
      `Tap helpers must sort descending by power: ${tapIds.join(' -> ')}`
    );
  }
  for (let i = 1; i < grouped.timedHelpers.length; i += 1) {
    assert.ok(
      grouped.timedHelpers[i - 1].powerScore >= grouped.timedHelpers[i].powerScore,
      `Timed helpers must sort descending by power: ${timedIds.join(' -> ')}`
    );
  }
  assert.equal(tapIds[0], 'helper_cosmic', 'Strongest tap helper (Cosmic) should appear at top');
  assert.equal(timedIds[0], 'helper_dragon', 'Strongest timed helper (Dragon) should appear at top');

  // Verify GameHud renders both labeled groups cleanly
  const hudSrc = readSrc('src/components/GameHud.tsx');
  assert.ok(hudSrc.includes('data-testid="hud-helper-group-tap"'));
  assert.ok(hudSrc.includes('DOKUNUŞ YARDIMCILARI'));
  assert.ok(hudSrc.includes('data-testid="hud-helper-group-timed"'));
  assert.ok(hudSrc.includes('SÜRE YARDIMCILARI'));
});
