import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  createPendingArenaLaunch,
  resolveMainMenuStartAction,
  resolvePostDifficultyIntroAction,
  shouldShowStartConfirmBetweenLevels,
} from './startFlow';
import {
  activateAbility,
  commitItemIntroUse,
  confirmArenaStart,
  createInitialState,
  isGhostTappable,
  LEVEL_PREPARATION_DURATION_SEC,
  spawnRandomGhost,
  startGame,
  startItemIntroSurge,
  stepGame,
} from './engine';
import { projectApproachPose } from './approachMovement';

const ROOT = process.cwd();

function makeDeterministicRng(seedStart = 0.27): () => number {
  let seed = seedStart;
  return () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
}

test('Req 1 & 3: Start flow triggers 2nd intro video only on BAŞLAT, opens World Map afterward, and never repeats OYUNA BAŞLA? between levels', () => {
  // First-time BAŞLAT on Main Menu -> plays 2nd intro video
  const firstStart = resolveMainMenuStartAction({
    difficulty: 'normal',
    nextPlayableLevel: 1,
    shouldPlayIntroVideo: true,
  });
  assert.deepEqual(firstStart, {
    action: 'play_difficulty_intro',
    difficulty: 'normal',
  });

  // When 2nd intro video finishes on Level 1 -> launches Level 1 directly (NO World Map bounce, NO Main Menu bounce)
  const postVideo = resolvePostDifficultyIntroAction({
    difficulty: 'normal',
    nextPlayableLevel: 1,
  });
  assert.equal(postVideo.action, 'start_level_direct');
  assert.equal(postVideo.level, 1);
  assert.equal(postVideo.returnToMainMenu, false);

  // When 2nd intro video finishes on higher level (>1) -> launches that level directly
  const postVideoLv3 = resolvePostDifficultyIntroAction({
    difficulty: 'normal',
    nextPlayableLevel: 3,
  });
  assert.equal(postVideoLv3.action, 'start_level_direct');
  assert.equal(postVideoLv3.level, 3);
  assert.equal(postVideoLv3.returnToMainMenu, false);

  // Deferred launch token preserves level, difficulty, and mode cleanly across SwampCanvas remount
  const token = createPendingArenaLaunch('normal', 3, 'direct_play', 1);
  assert.deepEqual(token, {
    difficulty: 'normal',
    level: 3,
    mode: 'direct_play',
    nonce: 1,
  });

  // Subsequent Main Menu BAŞLAT (no 2nd video) -> launches next playable level directly without replaying Video 2
  const repeatMainMenuStart = resolveMainMenuStartAction({
    difficulty: 'normal',
    nextPlayableLevel: 4,
    shouldPlayIntroVideo: false,
  });
  assert.deepEqual(repeatMainMenuStart, {
    action: 'start_level_direct',
    difficulty: 'normal',
    level: 4,
  });

  // Between levels (LevelCompleteModal DEVAM ET or Map launch) -> OYUNA BAŞLA? MUST NEVER repeat
  assert.equal(shouldShowStartConfirmBetweenLevels(), false);

  // Verify App.tsx wires pendingArenaLaunch + mount useEffect and no inter-level prepareArenaWithStartConfirm redirect
  const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /resolvePostDifficultyIntroAction/);
  assert.match(appSrc, /pendingArenaLaunch/);
  assert.match(appSrc, /shouldShowStartConfirmBetweenLevels/);
});

test('Req 2: Every level starts with 1.5-2.0s preparation window (0 ghosts, paused timer, 0 score change) then spawns normally', () => {
  assert.ok(
    LEVEL_PREPARATION_DURATION_SEC >= 1.5 && LEVEL_PREPARATION_DURATION_SEC <= 2.0,
    `LEVEL_PREPARATION_DURATION_SEC (${LEVEL_PREPARATION_DURATION_SEC}) must be within 1.5-2.0s`
  );

  // Case A: Direct level start (e.g. after 2nd video or LevelCompleteModal DEVAM ET to Level 2)
  const rngA = makeDeterministicRng(0.19);
  const stateA = createInitialState(390, 844, 0, 'normal');
  startGame(stateA, rngA, 2, 'normal', false, 3, {
    preparationDurationSec: LEVEL_PREPARATION_DURATION_SEC,
  });
  const initialTimeA = stateA.timeRemaining;
  assert.equal(stateA.phase, 'playing');
  assert.equal(stateA.ghosts.length, 0, 'Zero ghosts must spawn immediately on level entry');
  assert.equal(stateA.levelPrepTimer, LEVEL_PREPARATION_DURATION_SEC);

  // Step through 1.50s (still inside 1.75s preparation window)
  for (let i = 0; i < 30; i++) {
    stepGame(stateA, 0.05, rngA);
  }
  assert.ok(stateA.levelPrepTimer > 0, 'Still inside preparation window at 1.50s');
  assert.equal(stateA.ghosts.length, 0, 'No ghosts may spawn during preparation window');
  assert.equal(stateA.timeRemaining, initialTimeA, 'Timer must not count down during preparation window');
  assert.equal(stateA.score, 0, 'Score must not advance during preparation window');

  // Step past 1.75s -> first ghost spawns smoothly and timer starts ticking normally
  for (let i = 0; i < 10; i++) {
    stepGame(stateA, 0.05, rngA);
  }
  assert.equal(stateA.levelPrepTimer, 0);
  assert.ok(stateA.ghosts.length >= 1, 'First ghost must spawn once preparation completes');
  assert.ok(stateA.timeRemaining < initialTimeA, 'Timer must tick down normally after preparation');

  // Case B: confirmArenaStart after OYUNA BAŞLA? DEVAM ET also applies 1.75s preparation window
  const rngB = makeDeterministicRng(0.41);
  const stateB = createInitialState(390, 844, 0, 'normal');
  startGame(stateB, rngB, 1, 'normal', false, 3, { startPausedAwaitingConfirm: true });
  assert.equal(stateB.phase, 'paused');
  assert.equal(stateB.ghosts.length, 0);
  const initialTimeB = stateB.timeRemaining;

  assert.equal(confirmArenaStart(stateB, rngB), true);
  assert.equal(stateB.phase, 'playing');
  assert.equal(stateB.levelPrepTimer, LEVEL_PREPARATION_DURATION_SEC);
  assert.equal(stateB.ghosts.length, 0, 'Zero ghosts immediately after confirmArenaStart');

  for (let i = 0; i < 20; i++) {
    stepGame(stateB, 0.05, rngB);
  }
  assert.equal(stateB.ghosts.length, 0, 'Zero ghosts at 1.0s of prep');
  assert.equal(stateB.timeRemaining, initialTimeB, 'Timer paused during prep after confirmArenaStart');

  for (let i = 0; i < 20; i++) {
    stepGame(stateB, 0.05, rngB);
  }
  assert.equal(stateB.levelPrepTimer, 0);
  assert.ok(stateB.ghosts.length >= 1, 'First ghost spawns cleanly after prep completes');
  assert.ok(stateB.timeRemaining < initialTimeB);
});

test('Req 4: Magic Lantern & tutorial surge ghosts emerge smoothly from swamp spawn points (never instant emergeProgress=1 pop-in) then freeze', () => {
  const rng = makeDeterministicRng(0.31);
  const state = createInitialState(390, 844, 0, 'normal');
  startGame(state, rng, 2, 'normal', false);
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];

  // Part A: Level 2 Magic Lantern tutorial surge spawns ghosts naturally at emergeProgress = 0 (staggered)
  assert.equal(startItemIntroSurge(state, rng), true);
  const surgeGhosts = state.ghosts.filter((g) => g.isIntroSurgeGhost);
  assert.ok(surgeGhosts.length >= 2, 'Expected at least 2 tutorial surge ghosts');
  for (const g of surgeGhosts) {
    assert.ok(
      g.emergeProgress < 0.2,
      `Tutorial ghost must start emerging naturally from swamp (got emergeProgress=${g.emergeProgress})`
    );
  }
  // commitItemIntroUse must preserve natural emergence instead of snapping to emergeProgress=1
  assert.equal(commitItemIntroUse(state, rng), true);
  for (const g of surgeGhosts) {
    assert.ok(
      g.emergeProgress < 0.5,
      `commitItemIntroUse must not teleport emerging ghost to 100% (got ${g.emergeProgress})`
    );
  }

  // Part B: Newly spawned ghost while Magic Lantern is active emerges smoothly from swamp then freezes in place
  state.activeItemDemo = null;
  state.itemIntroSurgeActive = false;
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  const act = activateAbility(state, 'ability_magic_lantern');
  assert.equal(act.ok, true);
  state.spawnCooldown = 0;

  stepGame(state, 0.05, rng);
  assert.ok(state.ghosts.length >= 1, 'Expected ghost to spawn during active Magic Lantern');
  const newlySpawned = state.ghosts[0];
  assert.equal(newlySpawned.lanternAllowEmerge, true);
  assert.ok(
    newlySpawned.emergeProgress < 0.25,
    `Newly spawned ghost under Magic Lantern must emerge from swamp, not pop at 100% (got ${newlySpawned.emergeProgress})`
  );

  // Advance smoothly -> ghost rises monotonically out of the swamp, then freezes without escaping
  let prevEmerge = newlySpawned.emergeProgress;
  let roseSmoothly = false;
  for (let i = 0; i < 45; i++) {
    stepGame(state, 0.05, rng);
    if (newlySpawned.emergeProgress > prevEmerge + 0.01) {
      roseSmoothly = true;
    }
    prevEmerge = newlySpawned.emergeProgress;
  }
  assert.equal(roseSmoothly, true, 'Ghost spawned under Magic Lantern must rise smoothly from swamp');
  assert.equal(state.missedCount, 0, 'Frozen ghost under Magic Lantern must never escape');
});

test('Req 5 & 6: Approaching ghost scales cleanly without covering screen, lunges to strike for strictly 1 escape, then sinks smoothly downward as visual-only', () => {
  const rng = makeDeterministicRng(0.53);
  const state = createInitialState(390, 844, 0, 'normal');
  startGame(state, rng, 3, 'normal', false);
  state.levelIntroInfo = null;
  state.levelIntroTimer = 0;
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  state.spawnCooldown = 999;

  const ghost = spawnRandomGhost(state, rng, false, 'approacher', 'approach')!;
  assert.ok(ghost && ghost.approach);

  const farScale = projectApproachPose(ghost.approach, 390, 844, 0).perspectiveScale;
  let maxObservedPerspScale = farScale;
  let sawStriking = false;
  let strikeMissCountAtImpact = -1;
  let firstSinkY = -1;
  let lastSinkY = -1;
  let sinkFrames = 0;

  for (let i = 0; i < 280; i++) {
    stepGame(state, 0.05, rng);
    const live = state.ghosts.find((g) => g.id === ghost.id);
    if (!live || !live.approach) break;
    maxObservedPerspScale = Math.max(maxObservedPerspScale, live.approach.perspectiveScale);
    if (live.approach.approachStage === 'striking') {
      sawStriking = true;
      if (live.approach.strikeLanded && strikeMissCountAtImpact === -1) {
        strikeMissCountAtImpact = state.missedCount;
      }
    }
    if (live.approach.approachStage === 'retreating') {
      sinkFrames += 1;
      if (firstSinkY < 0) firstSinkY = live.approach.screenY;
      lastSinkY = live.approach.screenY;
      assert.equal(isGhostTappable(live), false, 'Post-strike sinking ghost must be visual-only');
    }
  }

  assert.ok(farScale < 0.5, `Distant scale should be small (~0.425), got ${farScale}`);
  assert.ok(
    maxObservedPerspScale >= 1.2 && maxObservedPerspScale <= 1.4,
    `Foreground scale must grow clearly without covering screen (expected 1.2..1.4, got ${maxObservedPerspScale})`
  );
  assert.equal(sawStriking, true, 'Ghost must execute foreground attack lunge stage');
  assert.equal(strikeMissCountAtImpact, 1, 'Foreground strike impact must register strictly 1 escape');
  assert.ok(sinkFrames >= 10, `Downward swamp sink must animate smoothly over multiple frames (got ${sinkFrames})`);
  assert.ok(lastSinkY >= firstSinkY, 'Sinking ghost must move downward into the swamp');
  assert.equal(state.ghosts.some((g) => g.id === ghost.id), false, 'Ghost removed after sink completes');
  assert.equal(state.missedCount, 1, 'Completing visual-only downward sink must NEVER add a second escape');
});

test('Req 7, 8, 9: Home title positioning, independent purple/gold difficulty panel, and high-contrast Combo HUD text contracts', () => {
  const titleSrc = fs.readFileSync(path.join(ROOT, 'src/components/TitleHomeScreen.tsx'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'src/index.css'), 'utf8');
  const hudSrc = fs.readFileSync(path.join(ROOT, 'src/components/GameHud.tsx'), 'utf8');

  // Req 7: Original hero art preserved & top-aligned cleanly below top bar (no object-[50%_14%] clip)
  assert.ok(titleSrc.includes('TITLE_SCREEN_HERO_CLOSEUP_SRC'));
  assert.ok(titleSrc.includes('object-[50%_0%]'));
  assert.ok(!titleSrc.includes('object-[50%_14%]'));
  assert.match(cssSrc, /\.swamp-home-art-canvas\s*\{[\s\S]*?top:\s*clamp\(/);

  // Req 8: Independent dark-purple gold-framed difficulty panel + separate BAŞLAT CTA + zero legacy labels
  assert.ok(titleSrc.includes('data-testid="title-difficulty-panel"'));
  assert.ok(titleSrc.includes('ZORLUK SEVİYESİ'));
  assert.ok(titleSrc.includes('data-testid="selected-difficulty-description"'));
  assert.ok(titleSrc.includes('data-testid="start-game-btn"'));
  for (const forbidden of ['BEBEK', 'ÇOCUK', 'ERGEN', 'YETİŞKİN']) {
    assert.ok(!titleSrc.includes(forbidden), `Legacy label ${forbidden} must not appear in TitleHomeScreen`);
  }

  // Req 9: Zero dark/black text classes on Combo HUD at >=4x tiers
  const comboStart = hudSrc.indexOf('data-testid="hud-combo"');
  assert.ok(comboStart > 0);
  const comboSnippet = hudSrc.slice(comboStart, comboStart + 2600);
  assert.ok(!comboSnippet.includes('text-[#2B170B]'), 'Combo label must never turn dark brown/black');
  assert.ok(!comboSnippet.includes('text-[#1F1006]'), 'Combo multiplier must never turn dark brown/black');
  assert.ok(!comboSnippet.includes('text-[#24130A]'), 'Combo progress text must never turn dark brown/black');
  assert.ok(!comboSnippet.includes('bg-[#24130A]'), 'Combo dots must never turn dark brown/black');
  assert.ok(comboSnippet.includes('text-[#FEF08A]') && comboSnippet.includes('text-[#FFF7B2]'));

  // CSS .swamp-combo-max must use light cream text (#fff9e6), NEVER var(--color-dark)
  const comboMaxBlock = cssSrc.slice(cssSrc.indexOf('.swamp-combo-max {'), cssSrc.indexOf('.swamp-combo-max {') + 500);
  assert.ok(!comboMaxBlock.includes('color: var(--color-dark)'), '.swamp-combo-max must not set dark text color');
  assert.ok(comboMaxBlock.includes('color: #fff9e6'), '.swamp-combo-max must set luminous light text color');
});
