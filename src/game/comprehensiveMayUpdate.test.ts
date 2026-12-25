import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  createInitialState,
  startGame,
  stepGame,
  handlePointerTap,
  enterLevelCompleteRetreat,
  getHudSnapshot,
  spawnRandomGhost,
  spawnBossForLevel,
  getGhostVisualBounds,
} from './engine';
import { DIFFICULTY_PROFILES, getMaxEscapedGhosts } from './difficulty';
import { computeMultiHitBadgePlacement } from './renderer';
import {
  getPendingLevelGhostIntro,
  markLevelGhostIntroSeen,
  loadSeenLevelGhostIntroIds,
} from './levelGhostIntros';
import { buildHelperFiveStageProfile } from './helperStageDetails';
import {
  createInitialSwampCrystalWallet,
  creditCrystalsToWallet,
  upgradeCatalogHelperStage,
} from './crystalAndShopSystem';
import {
  createInitialGoldWallet,
  creditGoldToWallet,
  grantPurchasedCatalogHelperToWallet,
} from './goldEconomy';
import { getLevelRequiredXp } from './levels';

const ROOT = process.cwd();

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

function readSource(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function forceRegularEscape(state: ReturnType<typeof createInitialState>): void {
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  const g = spawnRandomGhost(state, () => 0.42, false, 'normal', 'emerge');
  assert.ok(g);
  g.lifecycle = 'sinking';
  g.phaseTime = g.phaseDuration;
  g.emergeProgress = 0.02;
  for (let i = 0; i < 6 && state.phase === 'playing' && state.ghosts.includes(g); i++) {
    stepGame(state, 0.05, () => 0.5);
  }
}

test('Item 13: Levels 1-6 transition sequentially without stalling, emit unique completionIds across canvas remounts, and hold cleanly during celebration modal handoff', () => {
  const rng = makeSeededRng(20261301);
  const state = createInitialState(390, 844, 0, 'normal');
  startGame(state, rng, 1, 'normal', false);

  const seenCompletionIds = new Set<string>();

  for (let expectedLevel = 1; expectedLevel <= 6; expectedLevel++) {
    assert.equal(state.level, expectedLevel, `Must be on Level ${expectedLevel}`);
    assert.equal(state.awaitingLevelCompleteModal, false);

    // Clear preparation window cleanly
    for (let f = 0; f < 30; f++) {
      stepGame(state, 0.08, rng);
    }

    let completedThisLevel = false;
    for (let safety = 0; safety < 160 && !completedThisLevel; safety++) {
      if (state.ghosts.filter((g) => !g.caught && !g.ambient).length === 0) {
        spawnRandomGhost(state, rng);
      }
      for (let f = 0; f < 10; f++) {
        const stepEv = stepGame(state, 0.06, rng);
        if (stepEv.leveledUpTo) {
          completedThisLevel = true;
          break;
        }
      }
      if (completedThisLevel) break;
      const target = state.ghosts.find(
        (g) => !g.caught && !g.ambient && g.lifecycle !== 'sinking' && g.emergeProgress >= 0.35
      );
      if (target) {
        const sp = state.spawnPoints.find((s) => s.id === target.spawnId);
        if (sp) {
          const b = getGhostVisualBounds(target, sp, state.swampMesh);
          const tap = handlePointerTap(state, b.cx, b.hitCy, rng);
          if (tap.leveledUpTo || tap.helperAutoCaught?.leveledUpTo) {
            completedThisLevel = true;
          }
        }
      }
    }

    assert.equal(completedThisLevel, true, `Level ${expectedLevel} must complete cleanly`);
    const snap = state.lastCompletedLevelStats;
    assert.ok(snap, `Level ${expectedLevel} must produce lastCompletedLevelStats`);
    assert.equal(snap.level, expectedLevel);
    assert.ok(!seenCompletionIds.has(snap.completionId), `Duplicate completionId on Level ${expectedLevel}`);
    seenCompletionIds.add(snap.completionId);

    // Simulate SwampCanvas calling enterLevelCompleteRetreat during the 2s celebration hold
    enterLevelCompleteRetreat(state, 2.0);
    assert.equal(state.awaitingLevelCompleteModal, true, `Level ${expectedLevel} must hold for modal`);

    // Even past 2.5s (after levelCompleteRetreatTimer hits 0), timer stays frozen & taps stay locked
    const timerBeforeHold = state.timeRemaining;
    for (let h = 0; h < 25; h++) {
      stepGame(state, 0.1, rng);
    }
    assert.equal(state.timeRemaining, timerBeforeHold, 'Timer must stay frozen while awaiting level modal');
    const blockedTap = handlePointerTap(state, 195, 520, rng);
    assert.equal(blockedTap.hit, false, 'Taps must be locked while awaiting level modal');

    // Confirm modal -> advance cleanly to expectedLevel + 1 (exact App.tsx handleContinueAfterLevelComplete path)
    startGame(state, rng, expectedLevel + 1, 'normal', false);
    assert.equal(state.level, expectedLevel + 1);
    assert.equal(state.awaitingLevelCompleteModal, false);
  }

  // Separate engine instance (simulating SwampCanvas remount) MUST generate a distinct completionId
  const remounted = createInitialState(390, 844, 0, 'normal');
  assert.notEqual(remounted.engineInstanceId, state.engineInstanceId);
  startGame(remounted, makeSeededRng(20261302), 1, 'normal', false);
  remounted.levelXp = getLevelRequiredXp(1, 'normal');
  remounted.levelPrepTimer = 0;
  remounted.levelTransitionTimer = 0;
  const remountStep = stepGame(remounted, 0.05, makeSeededRng(20261303));
  assert.equal(remountStep.leveledUpTo, 2);
  assert.ok(remounted.lastCompletedLevelStats);
  assert.ok(
    !seenCompletionIds.has(remounted.lastCompletedLevelStats.completionId),
    'Remounted engine completionId must never collide with previous engine instance'
  );
});

test('Item 13: Boss Levels 10 & 20 defeat transitions cleanly and never stalls', () => {
  for (const bossLevel of [10, 20] as const) {
    const rng = makeSeededRng(bossLevel * 777);
    const state = createInitialState(390, 844, 0, 'normal');
    startGame(state, rng, bossLevel, 'normal', false);
    if (!state.ghosts.some((g) => g.isBoss)) {
      spawnBossForLevel(state, rng);
    }
    for (let i = 0; i < 40; i++) stepGame(state, 0.05, rng);

    const boss = state.ghosts.find((g) => g.isBoss && g.boss);
    assert.ok(boss && boss.boss);
    boss.boss.hp = 1;
    boss.hp = 1;
    const sp = state.spawnPoints.find((s) => s.id === boss.spawnId)!;
    const b = getGhostVisualBounds(boss, sp, state.swampMesh);
    const kill = handlePointerTap(state, b.cx, b.hitCy, rng);
    assert.equal(kill.bossDefeated, true);
    assert.ok(state.lastCompletedLevelStats);
    assert.equal(state.lastCompletedLevelStats.level, bossLevel);
    assert.equal(state.lastCompletedLevelStats.isBoss, true);
  }
});

test('Item 15: Normal difficulty escape quota is strictly 20, deducts 1 life on 20th escape, and preserves Easy=40 & Master=10', () => {
  assert.equal(DIFFICULTY_PROFILES.easy.maxEscapedGhosts, 40);
  assert.equal(DIFFICULTY_PROFILES.normal.maxEscapedGhosts, 20);
  assert.equal(DIFFICULTY_PROFILES.master.maxEscapedGhosts, 10);
  assert.equal(getMaxEscapedGhosts('normal'), 20);

  const rng = makeSeededRng(20261501);
  const state = createInitialState(390, 844, 0, 'normal');
  startGame(state, rng, 1, 'normal', false);
  state.spawnCooldown = 999;
  state.levelPrepTimer = 0;

  assert.equal(getHudSnapshot(state).maxEscapedGhosts, 20);
  assert.equal(state.lives, 3);

  for (let e = 1; e <= 20; e++) {
    state.timeRemaining = 55;
    forceRegularEscape(state);

    if (e < 20) {
      assert.equal(state.lives, 3, `Normal escape #${e} must not deduct a life early`);
      assert.equal(state.missedCount, e);
    } else {
      assert.equal(state.lives, 2, '20th escape on Normal must deduct strictly 1 life');
      assert.equal(state.missedCount, 0, 'Missed counter must reset cleanly after 20th escape');
    }
  }
});

test('Item 4: New ghost intros appear only inside OYUNA BAŞLA? on first unlock and separate in-game HUD banners/tips are removed', () => {
  const storage = createMemoryStorage();
  const seen = loadSeenLevelGhostIntroIds(storage);
  assert.equal(seen.length, 0);

  const l1 = getPendingLevelGhostIntro(1, seen);
  assert.ok(l1, 'Level 1 must provide Normal Ghost intro for OYUNA BAŞLA?');
  assert.equal(l1.introId, 'L1:normal');

  const afterSeen = markLevelGhostIntroSeen(l1.introId, storage);
  assert.equal(getPendingLevelGhostIntro(1, afterSeen), null, 'Seen intro must never repeat');

  // Non-unlock levels return null
  for (const lvl of [6, 7, 8, 9, 16, 17, 18, 19, 21]) {
    assert.equal(getPendingLevelGhostIntro(lvl, afterSeen), null, `Level ${lvl} has no new ghost intro`);
  }

  const hudSrc = readSource('src/components/GameHud.tsx');
  assert.ok(!hudSrc.includes('new-ghost-unlock-banner'), 'Separate in-game ghost unlock banner must be removed');
  assert.ok(!hudSrc.includes('smart-tutorial-pill'), 'Separate in-game ghost tip popup must be removed');

  const startModalSrc = readSource('src/components/StartConfirmModal.tsx');
  assert.ok(startModalSrc.includes('start-confirm-ghost-intro'), 'StartConfirmModal must host ghost intro');
  assert.ok(startModalSrc.includes('start-confirm-ghost-intro-skip'), 'StartConfirmModal must include ATLA skip button');
});

test('Item 12: Multi-tap badge centers directly above ghost silhouette and partial hits emit zero DOKUNUŞ KALDI text', () => {
  const centerPlacement = computeMultiHitBadgePlacement({
    minX: 155,
    maxX: 235,
    minY: 440,
    maxY: 540,
    hp: 3,
    viewportWidth: 390,
    viewportHeight: 844,
  });
  assert.equal(centerPlacement.side, 'top');
  assert.equal(centerPlacement.cx, 195, 'Badge must be horizontally centered above ghost');
  assert.ok(centerPlacement.cy + centerPlacement.radius < 440, 'Badge must sit cleanly above ghost head');

  const nearRightPlacement = computeMultiHitBadgePlacement({
    minX: 310,
    maxX: 380,
    minY: 440,
    maxY: 540,
    hp: 3,
    viewportWidth: 390,
    viewportHeight: 844,
  });
  assert.equal(nearRightPlacement.side, 'top', 'Badge stays centered above ghost near right edge');
  assert.equal(nearRightPlacement.cx, 345, 'Badge remains horizontally centered on near-edge ghost');
  assert.ok(nearRightPlacement.cy + nearRightPlacement.radius < 440, 'Badge stays cleanly above ghost head');

  // Verify partial tap on 2-tap Tall Ghost decrements HP cleanly without DOKUNUŞ KALDI text
  const rng = makeSeededRng(20261201);
  const state = createInitialState(390, 844, 0, 'normal');
  startGame(state, rng, 4, 'normal', false);
  state.levelPrepTimer = 0;
  state.ghosts = [];
  state.spawnPoints = [];
  let tall = null;
  for (let i = 0; i < 60 && !tall; i++) {
    const g = spawnRandomGhost(state, rng, false);
    if (g && g.kind === 'tall') {
      tall = g;
    } else {
      state.ghosts = [];
      state.spawnPoints = [];
    }
  }
  assert.ok(tall, 'Level 4 must be able to spawn Tall Ghost');
  tall.emergeProgress = 1;
  tall.maxHp = 2;
  tall.hp = 2;
  const sp = state.spawnPoints.find((s) => s.id === tall.spawnId)!;
  const b = getGhostVisualBounds(tall, sp, state.swampMesh);
  const partialTap = handlePointerTap(state, b.cx, b.hitCy, rng);
  assert.equal(partialTap.hit, true);
  assert.equal(partialTap.partialHit, true);
  assert.equal(tall.hp, 1);
  const hasVerboseTapText = state.floatingTexts.some((ft) =>
    ft.text.toUpperCase().includes('DOKUNUŞ')
  );
  assert.equal(hasVerboseTapText, false, 'Partial multi-tap must not emit DOKUNUŞ KALDI text');
});

test('Item 16: Dedektif Hayalet & Kıvılcım Hayalet Level 5 upgrades resolve exact sprites with clean transparent outer borders', () => {
  let gw = createInitialGoldWallet();
  gw = creditGoldToWallet(gw, {
    amount: 500_000,
    source: 'level_clear',
    label: 'Test Gold',
    idempotencyKey: 'item16_gold_seed',
    isAdminTest: false,
  }).wallet;
  let cw = createInitialSwampCrystalWallet();
  cw = creditCrystalsToWallet(cw, {
    amount: 5000,
    source: 'boss_victory',
    label: 'Test Crystals',
    idempotencyKey: 'item16_crystal_seed',
    isAdminTest: false,
  }).wallet;

  gw = grantPurchasedCatalogHelperToWallet(gw, 'helper_detective', { isAdminTest: false }).wallet;
  gw = grantPurchasedCatalogHelperToWallet(gw, 'helper_spark', { isAdminTest: false }).wallet;

  for (const helperId of ['helper_detective', 'helper_spark'] as const) {
    for (let targetLvl = 2; targetLvl <= 5; targetLvl++) {
      const res = upgradeCatalogHelperStage(gw, cw, helperId, {
        allowUnapprovedForTesting: true,
        persist: false,
      });
      assert.equal(res.ok, true, `${helperId} must upgrade cleanly to Level ${targetLvl}`);
      assert.equal(res.newLevel, targetLvl);
      gw = res.nextGoldWallet;
      cw = res.nextCrystalWallet;
    }
    const profile = buildHelperFiveStageProfile(helperId, {
      owned: true,
      equipped: true,
      currentLevel: gw.helperLevels[helperId],
    });
    assert.equal(profile.activeStage.level, 5);
    const expectedPath =
      helperId === 'helper_detective'
        ? '/assets/helpers/dedektif_level_5.png'
        : '/assets/helpers/kivilcim_level_5.png';
    assert.equal(profile.activeStage.spritePath, expectedPath);

    const fullPath = path.join(ROOT, 'public', expectedPath.replace(/^\//, ''));
    assert.ok(fs.existsSync(fullPath), `Missing ${fullPath}`);
    const buf = fs.readFileSync(fullPath);
    // PNG magic signature + colorType 6 (RGBA)
    assert.equal(buf[0], 0x89);
    assert.equal(buf[1], 0x50);
    assert.equal(buf[2], 0x4e);
    assert.equal(buf[3], 0x47);
    assert.equal(buf[25], 6, `${expectedPath} must be RGBA transparent PNG`);
  }
});

test('Items 9, 11 & 14: Compact home panel, simplified shop grids/tabs, and reference-matched leaderboard contract', () => {
  const homeSrc = readSource('src/components/TitleHomeScreen.tsx');
  assert.ok(homeSrc.includes('/assets/home_new_branded_base.jpg'));
  assert.ok(homeSrc.includes('SWAMP GHOST'));
  assert.ok(homeSrc.includes('title-difficulty-panel'));
  assert.ok(homeSrc.includes('BAŞLAT'));

  const shopSrc = readSource('src/components/GhostShopModal.tsx');
  assert.ok(shopSrc.includes('min-h-[30px] sm:min-h-[34px]'), 'Shop tabs must be compact');
  assert.ok(shopSrc.includes('shop-panel-magic-items'));
  assert.ok(shopSrc.includes('shop-panel-chests'));
  assert.ok(shopSrc.includes('shop-panel-daily-deals'));
  assert.ok(shopSrc.includes('opportunities-3x3-grid'), 'Opportunities must use unified 3x3 grid');
  assert.ok(shopSrc.includes('items-3x3-grid'), 'Items must use 3x3 grid');
  assert.ok(shopSrc.includes('chests-3x3-grid'), 'Chests must use 3x3 grid');
  assert.ok(shopSrc.includes('special-ghosts-4x4-grid'), 'Special Ghosts must use 4x4 grid');

  const lbSrc = readSource('src/components/LeaderboardModal.tsx');
  assert.ok(lbSrc.includes('activeProfile.leaderboardTitle'), 'Leaderboard must render dynamic difficulty heading');
  assert.ok(lbSrc.includes('EmptyLeaderboardGhostTrophy'));
  assert.ok(lbSrc.includes('SENİN DURUMUN'));
  assert.ok(lbSrc.includes('Henüz Kayıtlı Skor Yok'));
});
