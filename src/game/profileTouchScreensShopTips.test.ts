import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createInitialState, getHudSnapshot, startGame } from './engine';
import {
  getConsolidatedTipForNotice,
  isSeparateTipSuppressedForLevel,
  SMART_TUTORIAL_CATALOG,
} from './playerSystems';
import { TOUCH_FEEDBACK_CONFIG } from './touchFeedback';

const ROOT = process.cwd();

test('Unified Profile wiring: both username and avatar buttons open the same unified profile screen without old duplicate sections or extra tabs', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
  const avatarIdx = appSrc.indexOf('onOpenAvatarCollection={() =>');
  const profileIdx = appSrc.indexOf('onOpenProfile={() =>');
  assert.ok(avatarIdx > 0 && profileIdx > 0, 'Both profile entry callbacks must exist');
  const profileSlice = appSrc.slice(profileIdx, profileIdx + 240);
  assert.ok(
    profileSlice.includes("handleOpenProgression('collection'") &&
      profileSlice.includes("singleSectionMode: 'collection'") &&
      profileSlice.includes('avatarPickerMode: true'),
    'onOpenProfile must open the exact same unified profile screen as avatar click'
  );
  assert.ok(!profileSlice.includes('setProfileOpen(true)'), 'onOpenProfile must not open old separate ProfileModal');

  const profileModalSrc = fs.readFileSync(path.join(ROOT, 'src/components/ProfileModal.tsx'), 'utf8');
  assert.ok(!profileModalSrc.includes('Ortak Altın Cüzdanı'), 'Old wallet display must be removed from ProfileModal');
  assert.ok(!profileModalSrc.includes('Son Alım İşlemleri'), 'Old purchase list must be removed from ProfileModal');
  assert.ok(!profileModalSrc.includes('Altın Cüzdanı Geçmişi'), 'Old wallet history must be removed from ProfileModal');
  assert.ok(!profileModalSrc.includes('Açılmış Koleksiyon Karakterleri'), 'Old collection summary must be removed from ProfileModal');

  const hubSrc = fs.readFileSync(path.join(ROOT, 'src/components/ProgressionHubModal.tsx'), 'utf8');
  assert.ok(hubSrc.includes('unified-profile-player-card'), 'Unified Profile screen must render player account card');
});

test('Pause, Level Complete, and Shared Gold Wallet screens are independent, omit score multipliers, and ship swamp forest modal backdrop assets', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'public/assets/swamp_modal_forest_bg.jpg')));
  assert.ok(fs.existsSync(path.join(ROOT, 'public/assets/swamp_modal_ambient_bg.jpg')));

  const hudSrc = fs.readFileSync(path.join(ROOT, 'src/components/GameHud.tsx'), 'utf8');
  const pauseStart = hudSrc.indexOf('data-testid="pause-modal"');
  assert.ok(pauseStart > 0, 'Pause modal must exist');
  const pauseSlice = hudSrc.slice(pauseStart, pauseStart + 12000);
  assert.ok(pauseSlice.includes('OYUN DURAKLATILDI'));
  assert.ok(pauseSlice.includes('pause-popup-card'), 'Pause must render compact centered popup card');
  assert.ok(!pauseSlice.includes('pause-restart-confirm-box'), 'Pause Restart must trigger immediately without a confirmation dialog');
  assert.ok(pauseSlice.includes('pause-restart-btn'));
  assert.ok(pauseSlice.includes('pause-resume-btn'));
  assert.ok(pauseSlice.includes('pause-return-map-btn'));
  assert.ok(pauseSlice.includes('pause-return-title-btn'));
  assert.ok(!pauseSlice.includes('activeDiffProfile.shortTag'), 'Pause screen must NEVER display score multiplier shortTag');

  const lcSrc = fs.readFileSync(path.join(ROOT, 'src/components/LevelCompleteModal.tsx'), 'utf8');
  assert.ok(!lcSrc.includes('<video'), 'Level Complete must NEVER render a <video> element');
  assert.ok(lcSrc.includes('level-complete-popup-card'));
  assert.ok(lcSrc.includes('level-complete-continue-btn'));
  assert.ok(!lcSrc.includes('diffProfile.shortTag'), 'Level Complete must NEVER display score multiplier shortTag');

  const goldSrc = fs.readFileSync(path.join(ROOT, 'src/components/GoldOptionsModal.tsx'), 'utf8');
  assert.ok(goldSrc.includes('ORTAK ALTIN CÜZDANI'));
  const idxBalance = goldSrc.indexOf('MEVCUT ALTIN BAKİYESİ');
  const idxDaily = goldSrc.indexOf('GÜNLÜK GİRİŞ ÖDÜLÜ');
  const idxSources = goldSrc.indexOf('ALTIN KAZANMA KAYNAKLARI');
  const idxAd = goldSrc.indexOf('ÖDÜLLÜ REKLAM BONUSU');
  const idxPlay = goldSrc.indexOf('GOOGLE PLAY ALTIN PAKETLERİ');
  assert.ok(
    idxBalance > 0 && idxBalance < idxDaily && idxDaily < idxSources && idxSources < idxAd && idxAd < idxPlay,
    'Shared Gold Wallet sections must follow exact reference order'
  );
});

test('Özel Hayaletler shop tab lists products in exact requested order inside the 4x4 grid with zero duplicates', () => {
  const shopSrc = fs.readFileSync(path.join(ROOT, 'src/components/GhostShopModal.tsx'), 'utf8');
  const panelStart = shopSrc.indexOf('data-testid="shop-panel-special-offers"');
  assert.ok(panelStart > 0);
  const panelSlice = shopSrc.slice(panelStart, shopSrc.indexOf('CHEST REWARD REVEAL OVERLAY', panelStart));

  const idxExtraLife = panelSlice.indexOf('data-testid="permanent-extra-life-card"');
  const idxGrid = panelSlice.indexOf('data-testid="special-ghosts-4x4-grid"');
  const idxPhoenix = panelSlice.indexOf('data-testid="shop-helper-card-helper_phoenix"');
  const idxDragon = panelSlice.indexOf('setInspectedHelperId(DRAGON_HELPER_ID)');
  const idxCatalog = panelSlice.indexOf('data-testid={`helper-silhouette-lock-${def.id}`}');
  const idxClassic = panelSlice.indexOf('setInspectedClassicHelperId(item.id)');

  assert.ok(
    idxExtraLife > 0 &&
      idxExtraLife < idxGrid &&
      idxGrid < idxPhoenix &&
      idxPhoenix < idxDragon &&
      idxDragon < idxCatalog &&
      idxCatalog < idxClassic,
    `Expected exact Özel Hayaletler 4x4 grid order (ExtraLife < Grid < Phoenix < Dragon < Catalog < Classic), got [${idxExtraLife}, ${idxGrid}, ${idxPhoenix}, ${idxDragon}, ${idxCatalog}, ${idxClassic}]`
  );

  // Verify each grid group is rendered once with zero duplicate loops
  assert.equal((panelSlice.match(/shop-helper-card-helper_phoenix/g) ?? []).length, 1);
  assert.equal((panelSlice.match(/setInspectedHelperId\(DRAGON_HELPER_ID\)/g) ?? []).length, 1);
  assert.equal((panelSlice.match(/helper-silhouette-lock-\$\{def\.id\}/g) ?? []).length, 1);
  assert.equal((panelSlice.match(/setInspectedClassicHelperId\(item\.id\)/g) ?? []).length, 1);
});

test('Consolidated ghost and Boss tips: separate popups suppressed on L1-6, L11-16, and ALL Boss levels while every tip lives in the matching ghost/Boss notice', () => {
  // Suppressed levels: 1..6, 11..16, and Boss levels (10, 20, 30, 40, 50)
  for (const lvl of [1, 2, 3, 4, 5, 6, 10, 11, 12, 13, 14, 15, 16, 20, 30, 40, 50]) {
    assert.equal(
      isSeparateTipSuppressedForLevel(lvl),
      true,
      `Separate tip popup must be suppressed on Level ${lvl}`
    );
  }
  // Non-listed levels remain untouched
  for (const lvl of [7, 8, 9, 17, 18, 19, 21]) {
    assert.equal(
      isSeparateTipSuppressedForLevel(lvl),
      false,
      `Non-listed Level ${lvl} must not be forcibly suppressed`
    );
  }

  // Every ghost unlock (Levels 1-5, 11-15), Level 6, and Boss levels (10, 20) include their exact consolidated tipText in engine notices
  const state = createInitialState(900, 1600, 0, 'normal');
  const expectedTipsByLevel: ReadonlyArray<{ level: number; mustContain: string }> = [
    { level: 1, mustContain: SMART_TUTORIAL_CATALOG.find((e) => e.id === 'normal')!.shortTip },
    { level: 2, mustContain: SMART_TUTORIAL_CATALOG.find((e) => e.id === 'small')!.shortTip },
    { level: 3, mustContain: SMART_TUTORIAL_CATALOG.find((e) => e.id === 'approacher')!.shortTip },
    { level: 4, mustContain: SMART_TUTORIAL_CATALOG.find((e) => e.id === 'tall')!.shortTip },
    { level: 5, mustContain: SMART_TUTORIAL_CATALOG.find((e) => e.id === 'fat')!.shortTip },
    { level: 6, mustContain: 'Normal ve Minik' },
    { level: 10, mustContain: SMART_TUTORIAL_CATALOG.find((e) => e.id === 'boss_10')!.shortTip },
    { level: 11, mustContain: SMART_TUTORIAL_CATALOG.find((e) => e.id === 'scholar')!.shortTip },
    { level: 12, mustContain: SMART_TUTORIAL_CATALOG.find((e) => e.id === 'scary')!.shortTip },
    { level: 13, mustContain: SMART_TUTORIAL_CATALOG.find((e) => e.id === 'fiery')!.shortTip },
    { level: 14, mustContain: SMART_TUTORIAL_CATALOG.find((e) => e.id === 'prankster')!.shortTip },
    { level: 15, mustContain: SMART_TUTORIAL_CATALOG.find((e) => e.id === 'wealthy')!.shortTip },
    { level: 20, mustContain: SMART_TUTORIAL_CATALOG.find((e) => e.id === 'boss_20')!.shortTip },
  ];

  for (const { level, mustContain } of expectedTipsByLevel) {
    startGame(state, () => 0.5, level, 'normal');
    const snap = getHudSnapshot(state);
    assert.ok(snap.levelIntro, `Level ${level} must produce a levelIntro notice`);
    assert.ok(
      snap.levelIntro.tipText && snap.levelIntro.tipText.includes(mustContain),
      `Level ${level} notice tipText must include "${mustContain}", got "${snap.levelIntro.tipText}"`
    );
  }

  // Boss 30/40/50 also receive boss-specific tip text
  const boss30Tip = getConsolidatedTipForNotice({ level: 30, isBoss: true, bossMaxHp: 150 });
  assert.ok(boss30Tip && boss30Tip.includes('150 başarılı dokunuş'));

  // Button transition timing is strictly 400ms
  assert.equal(TOUCH_FEEDBACK_CONFIG.navigationTransitionMs, 400);
});
