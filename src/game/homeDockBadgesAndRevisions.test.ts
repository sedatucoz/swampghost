import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  WEEKLY_CRYSTAL_QUESTS,
  claimDailyFreeGiftDeal,
  createInitialSwampCrystalWallet,
} from './crystalAndShopSystem';
import { createInitialGoldWallet } from './goldEconomy';
import { computeHomeDockBadges } from './homeDockBadges';
import {
  claimDailyQuestReward,
  createInitialProgressionState,
  getDailyQuestsView,
  openTreasureChest,
} from './progressionSystem';
import { TOUCH_FEEDBACK_CONFIG } from './touchFeedback';

const ROOT = process.cwd();

function readSrc(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

test('Requirement 1: Home dock notification badges are strictly isolated per section, never mix sources, and return 0 when empty', () => {
  const nowMs = Date.UTC(2026, 11, 18, 12, 0, 0);
  const baseProg = createInitialProgressionState(new Date(nowMs));
  const baseWallet = createInitialSwampCrystalWallet(nowMs);
  let goldWallet = createInitialGoldWallet(0);

  // Fresh state: 0 quests done, 0 chests, 0 weekly crystal quests, 1 unclaimed daily free gift in Fırsatlar, 0 guide
  const fresh = computeHomeDockBadges({
    progression: baseProg,
    selectedDifficulty: 'normal',
    crystalWallet: baseWallet,
    trustedNowMs: nowMs,
  });
  assert.equal(fresh.quests, 0);
  assert.equal(fresh.chests, 0);
  assert.equal(fresh.shop, 0);
  assert.equal(fresh.deals, 1);
  assert.equal(fresh.guide, 0);

  // Unlocking achievements (high totalCatches/levels) AND adding unopened chests MUST NOT inflate quests badge!
  const withOtherUnclaimed = {
    ...baseProg,
    stats: {
      ...baseProg.stats,
      totalCatches: 500,
      totalLevelsCompleted: 10,
    },
    chests: { normal: 2, gold: 1, special: 0 },
  };
  const isolatedCheck = computeHomeDockBadges({
    progression: withOtherUnclaimed,
    selectedDifficulty: 'normal',
    crystalWallet: baseWallet,
    trustedNowMs: nowMs,
  });
  assert.equal(
    isolatedCheck.quests,
    0,
    'Unclaimed achievements and chests must NEVER be added to the Book/Quests badge count'
  );
  assert.equal(isolatedCheck.chests, 3, 'Chest badge must equal exact unopened chest count');
  assert.equal(isolatedCheck.shop, 0);
  assert.equal(isolatedCheck.deals, 1);
  assert.equal(isolatedCheck.guide, 0);

  // Completing 2 daily quests increments ONLY quests badge (and claiming one decrements ONLY quests badge)
  const dailyViews = getDailyQuestsView(withOtherUnclaimed, 'normal');
  assert.ok(dailyViews.length >= 2);
  const nextDailyProgress = { ...withOtherUnclaimed.dailyProgress };
  nextDailyProgress[dailyViews[0].metric] = Math.max(
    nextDailyProgress[dailyViews[0].metric] ?? 0,
    dailyViews[0].target
  );
  nextDailyProgress[dailyViews[1].metric] = Math.max(
    nextDailyProgress[dailyViews[1].metric] ?? 0,
    dailyViews[1].target
  );
  const withTwoQuestsDone = {
    ...withOtherUnclaimed,
    dailyProgress: nextDailyProgress,
  };
  const afterTwoQuests = computeHomeDockBadges({
    progression: withTwoQuestsDone,
    selectedDifficulty: 'normal',
    crystalWallet: baseWallet,
    trustedNowMs: nowMs,
  });
  assert.equal(afterTwoQuests.quests, 2);
  assert.equal(afterTwoQuests.chests, 3);

  const claimedOne = claimDailyQuestReward(
    withTwoQuestsDone,
    goldWallet,
    dailyViews[0].id,
    'normal',
    { timestampMs: nowMs }
  );
  assert.equal(claimedOne.ok, true);
  goldWallet = claimedOne.nextWallet;
  const afterClaimOneQuest = computeHomeDockBadges({
    progression: claimedOne.nextState,
    selectedDifficulty: 'normal',
    crystalWallet: baseWallet,
    trustedNowMs: nowMs,
  });
  assert.equal(afterClaimOneQuest.quests, 1);

  // Opening a chest decrements ONLY chests badge
  const chestsBeforeOpen = afterClaimOneQuest.chests;
  const openedChest = openTreasureChest(claimedOne.nextState, goldWallet, 'normal', {
    rng: () => 0.4,
    timestampMs: nowMs,
  });
  assert.equal(openedChest.ok, true);
  goldWallet = openedChest.nextWallet;
  const afterOpenChest = computeHomeDockBadges({
    progression: openedChest.nextState,
    selectedDifficulty: 'normal',
    crystalWallet: baseWallet,
    trustedNowMs: nowMs,
  });
  assert.equal(afterOpenChest.chests, chestsBeforeOpen - 1);
  assert.equal(afterOpenChest.quests, 1);

  // Claiming daily free gift zeroes ONLY deals badge
  const giftRes = claimDailyFreeGiftDeal(baseWallet, goldWallet, { trustedNowMs: nowMs });
  assert.equal(giftRes.ok, true);
  const afterFreeGift = computeHomeDockBadges({
    progression: openedChest.nextState,
    selectedDifficulty: 'normal',
    crystalWallet: giftRes.nextCrystalWallet,
    trustedNowMs: nowMs,
  });
  assert.equal(afterFreeGift.deals, 0);
  assert.equal(afterFreeGift.shop, 0);

  // Completing 1 weekly crystal quest increments ONLY shop badge
  const firstWeekly = WEEKLY_CRYSTAL_QUESTS[0];
  const walletWithWeeklyDone = {
    ...giftRes.nextCrystalWallet,
    weeklyQuests: {
      ...giftRes.nextCrystalWallet.weeklyQuests,
      [firstWeekly.metric]: firstWeekly.target,
    },
  };
  const afterWeeklyDone = computeHomeDockBadges({
    progression: openedChest.nextState,
    selectedDifficulty: 'normal',
    crystalWallet: walletWithWeeklyDone,
    trustedNowMs: nowMs,
  });
  assert.equal(afterWeeklyDone.shop, 1);
  assert.equal(afterWeeklyDone.quests, 1);
  assert.equal(afterWeeklyDone.deals, 0);
  assert.equal(afterWeeklyDone.guide, 0);
});

test('Requirement 2: Home difficulty panel uses compact full-width frame artwork without sidebars', () => {
  const compactPath = path.join(ROOT, 'public/assets/home_lower_frame_compact.png');
  assert.ok(fs.existsSync(compactPath), 'Compact home lower frame artwork must exist');
  assert.ok(fs.statSync(compactPath).size > 20_000, 'Compact home lower frame artwork must be valid');

  const homeSrc = readSrc('src/components/TitleHomeScreen.tsx');
  assert.ok(
    homeSrc.includes('/assets/home_lower_frame_compact.png'),
    'TitleHomeScreen must render the compact lower difficulty frame'
  );
  // Question mark button never renders a notification badge
  const guideBtnIdx = homeSrc.indexOf('data-testid="open-tutorial-guide-title-btn"');
  assert.ok(guideBtnIdx > 0);
  const guideBtnSlice = homeSrc.slice(guideBtnIdx, guideBtnIdx + 360);
  assert.equal(
    guideBtnSlice.includes('-badge'),
    false,
    'Guide (?) dock button must NEVER render a notification badge'
  );

  const cssSrc = readSrc('src/index.css');
  assert.ok(cssSrc.includes('aspect-ratio: 1344 / 790'), 'Compact difficulty panel must use 1344/790 aspect ratio');
  assert.ok(cssSrc.includes('width: min(100vw, calc(100dvh * 0.62))'), 'Home panel must fill phone width edge-to-edge');
});

test('Requirement 3: Button press feedback keeps ~0.4s navigation transition and uses gentle color tint only', () => {
  assert.equal(TOUCH_FEEDBACK_CONFIG.navigationTransitionMs, 400);
  const cssSrc = readSrc('src/index.css');
  const start = cssSrc.indexOf('SIMPLE SUBTLE COLOR-TINT TOUCH FEEDBACK SYSTEM');
  const end = cssSrc.indexOf('@media (prefers-reduced-motion: reduce)', start);
  const block = cssSrc.slice(start, end).replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(block.includes('brightness(1.11)'));
  assert.ok(!block.includes('transform'));
  assert.ok(!block.includes('box-shadow'));
  assert.ok(!block.includes('border'));
});

test('Requirement 4: LeaderboardModal matches Reference 2 swamp ornate style with zero score multiplier labels and honest empty state', () => {
  const lbSrc = readSrc('src/components/LeaderboardModal.tsx');
  assert.ok(lbSrc.includes('SwampOrnateModalShell'), 'Leaderboard must use SwampOrnateModalShell');
  assert.ok(lbSrc.includes('GoldenTrophyEmblem'), 'Leaderboard must display top-left golden Trophy emblem');
  assert.ok(lbSrc.includes('leaderboard-refresh-btn'), 'Leaderboard must include top-right Refresh button');
  assert.ok(lbSrc.includes('leaderboard-close-btn'), 'Leaderboard must include top-right Close button');
  assert.ok(lbSrc.includes('leaderboard-google-signin-btn'), 'Leaderboard must include Google Sign-In CTA');
  assert.ok(lbSrc.includes('Henüz Kayıtlı Skor Yok'), 'Leaderboard must show honest empty state');
  assert.ok(lbSrc.includes('leaderboard-player-status-bar'), 'Leaderboard must include bottom player status bar');
  assert.ok(lbSrc.includes('SENİN DURUMUN'), 'Bottom status bar must display player status label');
  assert.equal(lbSrc.includes('formatDifficultyMultiplier'), false, 'Leaderboard must NEVER show score multipliers');
  assert.equal(lbSrc.includes('Zorluk Çarpanı'), false, 'Leaderboard must NEVER show Zorluk Çarpanı text');
  assert.equal(lbSrc.includes('shortTag'), false, 'Leaderboard must NEVER show x1/x1.25/x1.5/x2/x3 shortTag');
});

test('Requirement 5: Single-view story-driven OYNANIŞ REHBERİ removes all tabs and covers all 8 gameplay topics with real sprites', () => {
  const guideSrc = readSrc('src/components/SmartTutorialGuideModal.tsx');
  assert.equal(guideSrc.includes('role="tablist"'), false, 'Guide must have zero tabs');
  assert.equal(guideSrc.includes('GUIDE_SECTIONS'), false, 'Guide must not have tab arrays');
  assert.equal(guideSrc.includes('formatDifficultyMultiplier'), false, 'Guide must not show score multipliers');
  assert.ok(guideSrc.includes('OYNANIŞ REHBERİ'));
  assert.ok(guideSrc.includes('Bataklığın derinliklerinde yaşayan hayaletler'));
  assert.ok(guideSrc.includes('SwampGhostSprite'));
  assert.ok(guideSrc.includes('PhoenixGhostArt'));
  assert.ok(guideSrc.includes('ShopItemArt'));
  assert.ok(guideSrc.includes('ShopChestArt'));
  assert.ok(guideSrc.includes('getHelperSpritePath'));
});
