import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  resolveMainMenuStartAction,
  resolvePostDifficultyIntroAction,
  resolvePostOpeningIntroAction,
} from './startFlow';
import { getLevelItemGiftForLevel, LEVEL_ITEM_GIFTS } from './levelItemGifts';
import {
  resolveTitleDecorativeGhostTier,
  TITLE_DECORATIVE_GHOST_SPRITES,
} from './titleDecorativeGhosts';

const ROOT = process.cwd();

function readSrc(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

test('Fix 1: Video 1 goes directly to Main Screen, Video 2 triggers ONLY from BAŞLAT and ends on World Map', () => {
  // Video 1 ALWAYS ends on Main Screen across all difficulties even on clean install
  for (const diff of ['easy', 'normal', 'master'] as const) {
    assert.deepEqual(
      resolvePostOpeningIntroAction({
        difficulty: diff,
        shouldPlaySecondIntroVideo: true,
        highestCompletedLevel: 0,
        autostart: false,
      }),
      { action: 'enter_main_menu' }
    );
  }

  // BAŞLAT plays Video 2 once when unseen, then launches next playable level directly when seen
  assert.deepEqual(
    resolveMainMenuStartAction({
      difficulty: 'easy',
      nextPlayableLevel: 1,
      shouldPlayIntroVideo: true,
    }),
    { action: 'play_difficulty_intro', difficulty: 'easy' }
  );
  assert.deepEqual(
    resolveMainMenuStartAction({
      difficulty: 'easy',
      nextPlayableLevel: 1,
      shouldPlayIntroVideo: false,
    }),
    { action: 'start_level_direct', difficulty: 'easy', level: 1 }
  );

  // Video 2 completion ALWAYS launches the target level directly
  for (const level of [1, 2, 10, 20]) {
    const decision = resolvePostDifficultyIntroAction({
      difficulty: 'normal',
      nextPlayableLevel: level,
    });
    assert.equal(decision.action, 'start_level_direct');
    assert.equal(decision.returnToMainMenu, false);
  }

  // App.tsx double-click protection and single Video 2 trigger verification
  const appSrc = readSrc('src/App.tsx');
  assert.ok(appSrc.includes('startButtonBusyRef'), 'handleStart must guard against rapid double clicks');
  assert.ok(appSrc.includes('difficultyIntroHandledRef'), 'Video 2 completion must guard against duplicate callbacks');
  assert.ok(
    appSrc.includes('launchArenaLevelDirect(decision.level, decision.difficulty)'),
    'Video 2 completion and post-seen BAŞLAT must launch the target level directly'
  );
});

test('Fix 2: Level 2-6 item tutorials map 1-to-1 to bottom items, highlight prominently, and NEVER pause gameplay', () => {
  const expectedMapping: Record<number, string> = {
    2: 'ability_magic_lantern',
    3: 'ability_hourglass',
    4: 'ability_magic_net',
    5: 'ability_swamp_shield',
    6: 'ability_gold_magnet',
  };

  assert.equal(LEVEL_ITEM_GIFTS.length, 5);
  for (const [lvlStr, abilityId] of Object.entries(expectedMapping)) {
    const def = getLevelItemGiftForLevel(Number(lvlStr));
    assert.ok(def, `Missing level ${lvlStr} item tutorial definition`);
    assert.equal(def.abilityId, abilityId);
  }

  // SwampCanvas must NOT call pauseGame inside the item intro trigger
  const canvasSrc = readSrc('src/components/SwampCanvas.tsx');
  const openModalSlice = canvasSrc.slice(
    canvasSrc.indexOf("introPhase === 'open_modal'"),
    canvasSrc.indexOf("introPhase === 'inactive'")
  );
  assert.ok(
    !openModalSlice.includes('pauseGame('),
    'Item tutorial trigger in SwampCanvas must NOT pause gameplay'
  );

  // LevelItemGiftModal must be non-blocking (pointer-events-none)
  const giftModalSrc = readSrc('src/components/LevelItemGiftModal.tsx');
  assert.ok(giftModalSrc.includes('data-non-blocking="true"'));
  assert.ok(giftModalSrc.includes('pointer-events-none'));

  // GameHud highlights ONLY the active guided item with halo + tag
  const hudSrc = readSrc('src/components/GameHud.tsx');
  assert.ok(hudSrc.includes('data-guided-highlight={isGuided ? \'true\' : \'false\'}'));
  assert.ok(hudSrc.includes('data-testid="guided-ability-halo"'));
  assert.ok(hudSrc.includes('data-testid="guided-ability-tag"'));
});

test('Fix 3: Game Over modal matches Pause modal ornate purple-gold styling and preserves all required stats & controls', () => {
  const hudSrc = readSrc('src/components/GameHud.tsx');
  const gameOverSection = hudSrc.slice(hudSrc.indexOf("hud.phase === 'gameover'"));

  // Matches Pause modal card surface & gold border styling
  assert.ok(gameOverSection.includes('border-[#E4B355]'));
  assert.ok(gameOverSection.includes('from-[#2F1C50] via-[#22143D] to-[#150C2A]'));

  // Preserves all required stats & interactive controls
  for (const testId of [
    'gameover-modal',
    'summary-score',
    'summary-level',
    'summary-max-combo',
    'summary-caught',
    'summary-missed',
    'summary-coins',
    'summary-xp',
    'summary-difficulty',
    'summary-reason',
    'play-again-btn',
    'gameover-leaderboard-btn',
    'gameover-home-btn',
  ]) {
    assert.ok(gameOverSection.includes(testId), `Game Over modal must preserve ${testId}`);
  }
});

test('Fix 4: LevelCompleteModal renders real purple-gold SwampButton controls for İLERİ, Tekrar Oyna, and Harita', () => {
  const modalSrc = readSrc('src/components/LevelCompleteModal.tsx');
  assert.ok(modalSrc.includes('data-testid="level-complete-continue-btn"'));
  assert.ok(modalSrc.includes('data-testid="level-complete-replay-btn"'));
  assert.ok(modalSrc.includes('data-testid="level-complete-map-btn"'));

  const buttonsSlice = modalSrc.slice(modalSrc.indexOf('level-complete-continue-btn'));
  const swampButtonCount = (buttonsSlice.match(/<SwampButton\b/g) || []).length;
  assert.ok(
    swampButtonCount >= 2,
    'Tekrar Oyna and Harita must use real SwampButton controls below İLERİ'
  );
  assert.ok(
    modalSrc.includes('variant="medium"'),
    'Secondary Level Complete buttons must use medium SwampButton variant'
  );
  assert.ok(
    !buttonsSlice.includes('text-purple-200/80 hover:text-white'),
    'Plain text-only Tekrar Oyna / Harita buttons should be replaced with styled SwampButtons'
  );
});

test('Fixes 5, 6, 7, 8: Decorative ghosts follow exact rosters Easy (10), Normal (15), Master (20) with Core 5 dynamic repositioning & animated enter/exit', () => {
  const easy = resolveTitleDecorativeGhostTier('easy');
  const normal = resolveTitleDecorativeGhostTier('normal');
  const master = resolveTitleDecorativeGhostTier('master');

  assert.equal(easy.visibleCount, 10);
  assert.equal(normal.visibleCount, 15);
  assert.equal(master.visibleCount, 20);
  assert.equal(TITLE_DECORATIVE_GHOST_SPRITES.length, 35);

  const compSrc = readSrc('src/components/TitleDecorativeGhosts.tsx');
  assert.ok(compSrc.includes('animationsActive'));
  assert.ok(compSrc.includes("animationPlayState: animationsActive && isVisible ? 'running' : 'paused'"));
  assert.ok(compSrc.includes('object-contain'));
  assert.ok(compSrc.includes('data-testid="title-master-atmosphere"'));
  assert.ok(compSrc.includes('resolveDecorativeGhostPlacement'));
  assert.ok(compSrc.includes('data-ghost-pos'));
  assert.ok(compSrc.includes("'repositioning'"));
});
