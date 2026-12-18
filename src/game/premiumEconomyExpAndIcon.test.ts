import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  BOSS_FIRST_VICTORY_CRYSTALS,
  SPECIAL_ACHIEVEMENT_CRYSTAL_BONUS,
  WEEKLY_CRYSTAL_QUESTS,
  createInitialSwampCrystalWallet,
  getDailyDealsSnapshot,
} from './crystalAndShopSystem';
import {
  DRAGON_SINGLE_UPGRADES,
  DRAGON_STARTER_PACK_CONFIG,
  PHOENIX_BUNDLE_CONFIG,
  getDragonFullEvolutionOffer,
} from './economyConfig';
import {
  ACHIEVEMENT_GOLD_REWARDS,
  BOSS_FIRST_CLEAR_BASE_GOLD,
  BOSS_REPEAT_CLEAR_BASE_GOLD,
  DAILY_LOGIN_GOLD_SCHEDULE,
  DAILY_QUEST_GOLD_REWARDS,
  GAMEPLAY_GOLD_REWARD_SCALE,
  LEVEL_MILESTONE_BASE_GOLD,
  TREASURE_CHEST_GOLD_RANGES,
  calculateBossDefeatGold,
  calculateLevelClearGold,
  calculateLevelMilestoneGold,
} from './goldEconomy';
import {
  PHOENIX_DAILY_QUOTA_SECONDS,
  createInitialPhoenixDailyQuotaState,
  getPhoenixQuotaRemainingSeconds,
  getTurkeyDateKey,
  syncPhoenixDailyQuotaTime,
  tickPhoenixDailyQuota,
} from './phoenixDailyQuota';
import { DAILY_LOGIN_DAY7_DUPLICATE_GOLD_BONUS } from './playerSystems';
import { ACHIEVEMENT_CATALOG, CHEST_DEFINITIONS, DAILY_QUEST_TEMPLATES } from './progressionSystem';
import {
  DEFEATED_BOSS_REGULAR_DROP_RATES,
  GOLD_DROP_BASE_RATES,
  GOLD_DROP_MAX_CAP,
  SPECIAL_RARE_DROP_RATES,
  WEALTHY_GHOST_COIN_MAX,
  WEALTHY_GHOST_COIN_MIN,
  WEALTHY_GHOST_COIN_WEIGHTS,
  getGhostBaseXp,
} from './rewards';
import { HELPER_GHOST_PRICES } from './shopCatalog';

function readPngDimensions(filePath: string): { width: number; height: number } {
  const buf = fs.readFileSync(filePath);
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  assert.equal(buf[0], 0x89, `${filePath} must start with PNG magic byte`);
  assert.equal(buf.toString('ascii', 1, 4), 'PNG', `${filePath} must be valid PNG`);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height };
}

test('Part A: Anka & Ejderha premium packs, pricing, rewards, dynamic bundle, and 2h Turkey-midnight quota', () => {
  // 1) Efsanevi Anka (49,99 TL, +250 Gold, +50 Crystal, 5x2 magic items)
  assert.equal(PHOENIX_BUNDLE_CONFIG.defaultTargetPriceTry, '49,99 TL');
  assert.equal(PHOENIX_BUNDLE_CONFIG.bonusGold, 250);
  assert.equal(PHOENIX_BUNDLE_CONFIG.bonusDiamonds, 50);
  assert.equal(PHOENIX_BUNDLE_CONFIG.bonusEachAbilityQty, 2);
  assert.equal(PHOENIX_BUNDLE_CONFIG.bonusAbilityIds.length, 5);
  assert.equal(PHOENIX_BUNDLE_CONFIG.autoAttackIntervalSec, 3.0);

  // Foreground-only ticking & Turkey midnight reset (UTC+3)
  assert.equal(PHOENIX_DAILY_QUOTA_SECONDS, 7200);
  const beforeMidnightTr = Date.UTC(2026, 5, 10, 20, 59, 50); // 23:59:50 UTC+3
  const afterMidnightTr = Date.UTC(2026, 5, 10, 21, 0, 10); // 00:00:10 UTC+3 next day
  assert.notEqual(getTurkeyDateKey(beforeMidnightTr), getTurkeyDateKey(afterMidnightTr));

  let quota = createInitialPhoenixDailyQuotaState(beforeMidnightTr, true);
  // Background / inactive does NOT decrement
  const paused = tickPhoenixDailyQuota(quota, 5, {
    isPhoenixOwned: true,
    isPhoenixActive: true,
    isHelperEnabled: true,
    isPlaying: true,
    isForeground: false,
    nowMs: beforeMidnightTr + 5000,
    isServerVerifiedTime: true,
  });
  assert.equal(getPhoenixQuotaRemainingSeconds(paused), 7200);

  // Active foreground decrements strictly by elapsed seconds
  quota = tickPhoenixDailyQuota(quota, 5, {
    isPhoenixOwned: true,
    isPhoenixActive: true,
    isHelperEnabled: true,
    isPlaying: true,
    isForeground: true,
    nowMs: beforeMidnightTr + 5000,
    isServerVerifiedTime: true,
  });
  assert.equal(getPhoenixQuotaRemainingSeconds(quota), 7195);

  // Exhausted state resets cleanly to full 7200s at Turkey midnight (server-verified time)
  const exhausted = { ...quota, usedSeconds: 7200 };
  assert.equal(getPhoenixQuotaRemainingSeconds(exhausted), 0);
  const resetQuota = syncPhoenixDailyQuotaTime(exhausted, afterMidnightTr, {
    isServerVerifiedTime: true,
  });
  assert.equal(getPhoenixQuotaRemainingSeconds(resetQuota), 7200);

  // 2) Ejderha Premium Pack (249,99 TL, +5.000 Gold, +250 Crystal, 5x2 magic items)
  assert.equal(DRAGON_STARTER_PACK_CONFIG.defaultTargetPriceTry, '249,99 TL');
  assert.equal(DRAGON_STARTER_PACK_CONFIG.bonusGold, 5000);
  assert.equal(DRAGON_STARTER_PACK_CONFIG.bonusDiamonds, 250);
  assert.equal(DRAGON_STARTER_PACK_CONFIG.bonusEachAbilityQty, 2);
  assert.equal(DRAGON_STARTER_PACK_CONFIG.bonusAbilityIds.length, 5);

  // 4 individual stage upgrades: 99,99 / 139,99 / 179,99 / 239,99 TL
  assert.deepEqual(
    DRAGON_SINGLE_UPGRADES.map((s) => s.defaultTargetPriceTry),
    ['99,99 TL', '139,99 TL', '179,99 TL', '239,99 TL']
  );

  // Full completion bundle: 529,99 TL (~20% off 659,96 TL)
  const fullLv1 = getDragonFullEvolutionOffer(1);
  assert.ok(fullLv1);
  assert.equal(fullLv1.defaultTargetPriceTry, '529,99 TL');
  assert.equal(fullLv1.originalSumTry, '659,96 TL');
  assert.equal(fullLv1.discountPercent, 20);

  // Dynamic bundle decreases when player already unlocked Lv 2 / Lv 3 and hides at Lv 4/5
  const fullLv2 = getDragonFullEvolutionOffer(2);
  const fullLv3 = getDragonFullEvolutionOffer(3);
  const fullLv4 = getDragonFullEvolutionOffer(4);
  const fullLv5 = getDragonFullEvolutionOffer(5);
  assert.equal(fullLv2?.defaultTargetPriceTry, '449,99 TL');
  assert.equal(fullLv3?.defaultTargetPriceTry, '339,99 TL');
  assert.equal(fullLv4, null);
  assert.equal(fullLv5, null);
});

test('Part B: Gameplay Gold reduced to 50% and Gameplay Crystal reduced to 25% (single-pass, XP & prices untouched)', () => {
  // Single-pass Gold scale
  assert.equal(GAMEPLAY_GOLD_REWARD_SCALE, 0.5);

  // Level clear gold (50% single pass, minimum 1)
  assert.equal(calculateLevelClearGold(1, 1, 'very_easy'), 1);
  assert.equal(calculateLevelClearGold(1, 3, 'very_easy'), 1);
  assert.equal(calculateLevelClearGold(11, 3, 'very_easy'), 2);
  assert.equal(calculateLevelClearGold(1, 3, 'master'), 3);

  // Boss first & repeat clear gold (50%)
  assert.deepEqual(BOSS_FIRST_CLEAR_BASE_GOLD, { 10: 8, 20: 14, 30: 20, 40: 28, 50: 36 });
  assert.deepEqual(BOSS_REPEAT_CLEAR_BASE_GOLD, { 10: 1, 20: 2, 30: 3, 40: 4, 50: 5 });
  assert.equal(calculateBossDefeatGold(10, 'very_easy', true), 8);
  assert.equal(calculateBossDefeatGold(20, 'very_easy', true), 14);

  // Milestones (50%)
  assert.deepEqual(LEVEL_MILESTONE_BASE_GOLD, { 5: 3, 10: 5, 15: 7, 20: 11 });
  assert.equal(calculateLevelMilestoneGold(5, 'very_easy'), 3);

  // Daily Login (50%: [3, 3, 4, 5, 6, 8, 11], duplicate fallback 8)
  assert.deepEqual([...DAILY_LOGIN_GOLD_SCHEDULE], [3, 3, 4, 5, 6, 8, 11]);
  assert.equal(DAILY_LOGIN_DAY7_DUPLICATE_GOLD_BONUS, 8);

  // Daily Quests & Achievements (50%)
  assert.deepEqual(DAILY_QUEST_GOLD_REWARDS, { easy: 3, medium: 4, hard: 7 });
  assert.deepEqual(ACHIEVEMENT_GOLD_REWARDS, { bronze: 6, silver: 9, gold: 15, master: 23 });
  assert.equal(DAILY_QUEST_TEMPLATES.find((q) => q.id === 'dq_complete_level')?.rewardGold, 4);
  assert.equal(ACHIEVEMENT_CATALOG.find((a) => a.id === 'ach_first_boss')?.rewardGold, 10);

  // Chests (50%)
  assert.deepEqual(TREASURE_CHEST_GOLD_RANGES, {
    bronze: { min: 1, max: 3 },
    silver: { min: 2, max: 3 },
    gold: { min: 8, max: 13 },
  });
  assert.deepEqual(CHEST_DEFINITIONS.normal.goldRange, [1, 3]);
  assert.deepEqual(CHEST_DEFINITIONS.gold.goldRange, [2, 3]);
  assert.deepEqual(CHEST_DEFINITIONS.special.goldRange, [8, 13]);

  // Ghost gold drop rates & Wealthy Ghost EV (50%, never double-reduced)
  assert.equal(GOLD_DROP_MAX_CAP, 0.125);
  assert.equal(GOLD_DROP_BASE_RATES.normal, 0.004);
  assert.equal(SPECIAL_RARE_DROP_RATES.goldBaseChance, 0.05);
  assert.equal(DEFEATED_BOSS_REGULAR_DROP_RATES.rare?.goldBaseChance, 0.035);
  assert.equal(WEALTHY_GHOST_COIN_MIN, 0);
  assert.equal(WEALTHY_GHOST_COIN_MAX, 2);
  const wealthyEv = WEALTHY_GHOST_COIN_WEIGHTS.reduce((s, e) => s + e.coins * e.probability, 0);
  assert.ok(Math.abs(wealthyEv - 0.6) < 0.01, `Wealthy EV should be ~0.60, got ${wealthyEv}`);

  // Daily free gift gold (15 -> 8)
  const cw = createInitialSwampCrystalWallet(Date.UTC(2026, 5, 1, 12, 0, 0));
  let foundGoldFreeGift = false;
  for (let dayOffset = 0; dayOffset < 10; dayOffset++) {
    const snap = getDailyDealsSnapshot(cw, Date.UTC(2026, 5, 1 + dayOffset, 12, 0, 0));
    if (snap.freeGift.rewardKind === 'gold') {
      assert.equal(snap.freeGift.goldAmount, 8);
      foundGoldFreeGift = true;
      break;
    }
  }
  assert.equal(foundGoldFreeGift, true, 'Expected at least one gold daily free gift day in 10 days');

  // Gameplay Crystals reduced to 25% (75% reduction, always >= 1)
  assert.deepEqual(BOSS_FIRST_VICTORY_CRYSTALS, { 10: 1, 20: 2, 30: 3, 40: 3, 50: 4 });
  assert.deepEqual(SPECIAL_ACHIEVEMENT_CRYSTAL_BONUS, {
    ach_boss_10: 1,
    ach_boss_20: 2,
    ach_three_star_5: 1,
    ach_chests_10: 1,
    ach_combo_x5: 1,
    ach_catches_500: 1,
  });
  assert.deepEqual(
    WEEKLY_CRYSTAL_QUESTS.map((q) => q.crystalReward),
    [2, 2, 3]
  );

  // Untouched systems: XP values & shop prices
  assert.equal(getGhostBaseXp('normal'), 10);
  assert.equal(getGhostBaseXp('tall'), 25);
  assert.equal(getGhostBaseXp('fat'), 35);
  assert.equal(HELPER_GHOST_PRICES.helper_basic, 100);
  assert.equal(HELPER_GHOST_PRICES.helper_cosmic, 4000);
});

test('Part C: Zero user-visible EXP strings remain in UI components or index.html (replaced with Puan)', () => {
  const root = process.cwd();
  const filesToScan = [
    path.join(root, 'index.html'),
    ...fs
      .readdirSync(path.join(root, 'src/components'))
      .filter((f) => f.endsWith('.tsx') || f.endsWith('.ts'))
      .map((f) => path.join(root, 'src/components', f)),
  ];

  const violations: string[] = [];
  for (const file of filesToScan) {
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      // Ignore pure code comments
      if (
        trimmed.startsWith('//') ||
        trimmed.startsWith('*') ||
        trimmed.startsWith('/*') ||
        trimmed.startsWith('{/*')
      ) {
        return;
      }
      if (/\b(?:EXP|XP)\b/.test(line)) {
        violations.push(`${path.relative(root, file)}:${idx + 1}: ${trimmed}`);
      }
    });
  }

  assert.deepEqual(violations, [], `Found remaining user-visible EXP text:\n${violations.join('\n')}`);
});

test('Part D: New Swamp Ghost app icon assets exist across all Android mipmap densities and Web/PWA targets', () => {
  const root = process.cwd();

  const expectedAndroidIcons: ReadonlyArray<[string, number, number]> = [
    ['android/app/src/main/res/mipmap-mdpi/ic_launcher.png', 48, 48],
    ['android/app/src/main/res/mipmap-mdpi/ic_launcher_round.png', 48, 48],
    ['android/app/src/main/res/mipmap-mdpi/ic_launcher_foreground.png', 108, 108],
    ['android/app/src/main/res/mipmap-hdpi/ic_launcher.png', 72, 72],
    ['android/app/src/main/res/mipmap-hdpi/ic_launcher_round.png', 72, 72],
    ['android/app/src/main/res/mipmap-hdpi/ic_launcher_foreground.png', 162, 162],
    ['android/app/src/main/res/mipmap-xhdpi/ic_launcher.png', 96, 96],
    ['android/app/src/main/res/mipmap-xhdpi/ic_launcher_round.png', 96, 96],
    ['android/app/src/main/res/mipmap-xhdpi/ic_launcher_foreground.png', 216, 216],
    ['android/app/src/main/res/mipmap-xxhdpi/ic_launcher.png', 144, 144],
    ['android/app/src/main/res/mipmap-xxhdpi/ic_launcher_round.png', 144, 144],
    ['android/app/src/main/res/mipmap-xxhdpi/ic_launcher_foreground.png', 324, 324],
    ['android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png', 192, 192],
    ['android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_round.png', 192, 192],
    ['android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png', 432, 432],
  ];

  const expectedWebIcons: ReadonlyArray<[string, number, number]> = [
    ['public/favicon-32x32.png', 32, 32],
    ['public/apple-touch-icon.png', 180, 180],
    ['public/pwa-192x192.png', 192, 192],
    ['public/pwa-512x512.png', 512, 512],
    ['public/pwa-maskable-512x512.png', 512, 512],
  ];

  for (const [relPath, w, h] of [...expectedAndroidIcons, ...expectedWebIcons]) {
    const abs = path.join(root, relPath);
    assert.equal(fs.existsSync(abs), true, `Missing icon file: ${relPath}`);
    const dims = readPngDimensions(abs);
    assert.deepEqual(dims, { width: w, height: h }, `Unexpected PNG size for ${relPath}`);
  }

  // Manifest completeness & index.html links
  const manifestRaw = fs.readFileSync(path.join(root, 'public/manifest.webmanifest'), 'utf8');
  const manifest = JSON.parse(manifestRaw) as {
    id: string;
    name: string;
    short_name: string;
    start_url: string;
    scope: string;
    display: string;
    icons: Array<{ src: string; sizes: string; purpose: string }>;
  };
  assert.equal(manifest.name, 'Swamp Ghost');
  assert.ok(manifest.short_name.length <= 12);
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.icons.some((i) => i.sizes === '192x192' && i.purpose === 'any'), true);
  assert.equal(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any'), true);
  assert.equal(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'), true);

  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('href="/favicon-32x32.png"'));
  assert.ok(indexHtml.includes('href="/apple-touch-icon.png"'));
  assert.ok(indexHtml.includes('href="/manifest.webmanifest"'));
});
