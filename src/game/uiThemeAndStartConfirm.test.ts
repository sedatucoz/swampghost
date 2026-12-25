import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildVictoryShelfItems,
  formatLevelContinuePrompt,
  getTurkishLevelDativeSuffix,
} from './startConfirm';
import {
  buildLevelGhostIntroEntry,
  getPendingLevelGhostIntro,
  LEVEL_GHOST_INTRO_STORAGE_KEY,
  listAllGhostAndBossIntros,
  listAllLevel1To20GhostIntros,
  listBossIntros,
  listNormalGhostIntros,
  loadSeenLevelGhostIntroIds,
  markLevelGhostIntroSeen,
  resolveGhostIntroDisplayChannel,
  type LevelGhostIntroStorageLike,
} from './levelGhostIntros';

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Turkish level dative suffix & start confirmation prompt', () => {
  it('formats common levels 1..20 with proper Turkish vowel harmony and buffer consonant', () => {
    assert.equal(getTurkishLevelDativeSuffix(1), "'e");
    assert.equal(getTurkishLevelDativeSuffix(2), "'ye");
    assert.equal(getTurkishLevelDativeSuffix(3), "'e");
    assert.equal(getTurkishLevelDativeSuffix(4), "'e");
    assert.equal(getTurkishLevelDativeSuffix(5), "'e");
    assert.equal(getTurkishLevelDativeSuffix(6), "'ya");
    assert.equal(getTurkishLevelDativeSuffix(7), "'ye");
    assert.equal(getTurkishLevelDativeSuffix(8), "'e");
    assert.equal(getTurkishLevelDativeSuffix(9), "'a");
    assert.equal(getTurkishLevelDativeSuffix(10), "'a");
    assert.equal(getTurkishLevelDativeSuffix(12), "'ye");
    assert.equal(getTurkishLevelDativeSuffix(16), "'ya");
    assert.equal(getTurkishLevelDativeSuffix(20), "'ye");
  });

  it('produces the exact expected confirmation prompt for level 12 and level 1', () => {
    assert.equal(
      formatLevelContinuePrompt(12),
      "Seviye 12'ye devam etmek istiyor musun?"
    );
    assert.equal(
      formatLevelContinuePrompt(1),
      "Seviye 1'e devam etmek istiyor musun?"
    );
    assert.equal(
      formatLevelContinuePrompt(9),
      "Seviye 9'a devam etmek istiyor musun?"
    );
  });
});

describe('Victory hanging reward shelf items (no zero badges rule)', () => {
  it('returns all 5 standardized items in canonical order and shows badge ONLY when count > 0', () => {
    const shelf = buildVictoryShelfItems({
      ability_magic_lantern: 2,
      ability_hourglass: 1,
      ability_magic_net: 0,
      ability_swamp_shield: 3,
      ability_gold_magnet: 0,
    });

    assert.equal(shelf.length, 5);
    assert.deepEqual(
      shelf.map((s) => s.abilityId),
      [
        'ability_magic_lantern',
        'ability_hourglass',
        'ability_magic_net',
        'ability_swamp_shield',
        'ability_gold_magnet',
      ]
    );

    assert.equal(shelf[0].count, 2);
    assert.equal(shelf[0].showCountBadge, true);
    assert.equal(shelf[1].count, 1);
    assert.equal(shelf[1].showCountBadge, true);
    assert.equal(shelf[2].count, 0);
    assert.equal(shelf[2].showCountBadge, false);
    assert.equal(shelf[3].count, 3);
    assert.equal(shelf[3].showCountBadge, true);
    assert.equal(shelf[4].count, 0);
    assert.equal(shelf[4].showCountBadge, false);
  });

  it('handles missing or negative values safely without displaying 0 badges', () => {
    const shelf = buildVictoryShelfItems({
      ability_magic_lantern: -2,
    });
    assert.equal(shelf.length, 5);
    for (const item of shelf) {
      assert.equal(item.count, 0);
      assert.equal(item.showCountBadge, false);
    }
  });
});

describe('UI Overhaul & Theme Cohesion integration contracts', () => {
  it('wires StartConfirmModal cleanly into App.tsx handleStart flow', () => {
    const appSrc = readSrc('src/App.tsx');
    assert.match(appSrc, /import\s+\{\s*StartConfirmModal\s*\}\s+from\s+'\.\/components\/StartConfirmModal'/);
    assert.match(appSrc, /setStartConfirmState\(/);
    assert.match(appSrc, /<StartConfirmModal/);
    assert.match(appSrc, /onContinue=\{handleConfirmStartContinue\}/);
    assert.match(appSrc, /onOpenMap=\{handleConfirmStartOpenMap\}/);
  });

  it('renders a real interactive Level Complete popup (zero <video>) with İLERİ button, stars, scoreboard, ghost crew, and zero score multipliers', () => {
    const victorySrc = readSrc('src/components/LevelCompleteModal.tsx');
    assert.doesNotMatch(victorySrc, /<video/);
    assert.doesNotMatch(victorySrc, /\.mp4/);
    assert.match(victorySrc, /level-complete-popup-card/);
    assert.match(victorySrc, /level-complete-stars/);
    assert.match(victorySrc, /level-complete-score/);
    assert.match(victorySrc, /level-complete-ghost-crew/);
    assert.match(victorySrc, /level-complete-continue-btn/);
    assert.doesNotMatch(victorySrc, /diffProfile\.shortTag/);
  });

  it('distinguishes Crystal vs Gold deal cards inside GhostShopModal and omits Elmas terminology', () => {
    const shopSrc = readSrc('src/components/GhostShopModal.tsx');
    assert.match(shopSrc, /swamp-deal-card-crystal/);
    assert.match(shopSrc, /swamp-deal-card-gold/);
    assert.match(shopSrc, /KRİSTAL FIRSATI/);
    assert.match(shopSrc, /ALTIN FIRSATI/);
    assert.match(shopSrc, /Günün Bataklık Fırsatları/);
  });

  it('preserves StartConfirmModal reference controls, Turkish UI strings, and Ghost/Boss intro hooks', () => {
    const modalSrc = readSrc('src/components/StartConfirmModal.tsx');
    assert.match(modalSrc, /OYUNA BAŞLA\?/);
    assert.match(modalSrc, /HARİTAYA DÖN/);
    assert.match(modalSrc, /DEVAM ET/);
    assert.match(modalSrc, /start-confirm-modal/);
    assert.match(modalSrc, /start-confirm-map-btn/);
    assert.match(modalSrc, /start-confirm-continue-btn/);
    assert.match(modalSrc, /start-confirm-close-btn/);
    assert.match(modalSrc, /start-confirm-ghost-intro/);
    assert.match(modalSrc, /start-confirm-ghost-intro-ability/);
    assert.match(modalSrc, /data-ghost-category/);
  });
});

describe('Ghost & Boss introduction system inside StartConfirmModal', () => {
  it('separates all 10 normal ghosts and all 5 milestone Bosses using real sprites and stats', () => {
    const all = listAllGhostAndBossIntros();
    const ghosts = listNormalGhostIntros();
    const bosses = listBossIntros();
    const core1To20 = listAllLevel1To20GhostIntros();

    assert.equal(all.length, 15);
    assert.equal(ghosts.length, 10);
    assert.equal(bosses.length, 5);
    assert.equal(core1To20.length, 12);

    assert.deepEqual(
      ghosts.map((g) => g.level),
      [1, 2, 3, 4, 5, 11, 12, 13, 14, 15]
    );
    assert.deepEqual(
      bosses.map((b) => b.level),
      [10, 20, 30, 40, 50]
    );

    for (const ghost of ghosts) {
      assert.equal(ghost.category, 'ghost');
      assert.equal(ghost.isBoss, false);
      assert.equal(ghost.badgeLabel, 'YENİ HAYALET');
      assert.ok(ghost.specialAbility.length > 10, `Missing specialAbility for ${ghost.kind}`);
      const spriteDiskPath = path.join(ROOT, 'public', ghost.spriteUrl.replace(/^\/+/, ''));
      assert.ok(fs.existsSync(spriteDiskPath), `Ghost sprite missing on disk: ${spriteDiskPath}`);
    }

    const expectedBossSpecs = [
      { level: 10, kind: 'rare', hp: 50, points: 150, file: 'rare.png' },
      { level: 20, kind: 'giant', hp: 100, points: 300, file: 'giant.png' },
      { level: 30, kind: 'angry_boss', hp: 150, points: 450, file: 'angry_boss.png' },
      { level: 40, kind: 'poison_balloon', hp: 200, points: 600, file: 'poison_balloon.png' },
      { level: 50, kind: 'swamp_monster', hp: 250, points: 750, file: 'swamp_monster.png' },
    ];

    expectedBossSpecs.forEach((spec, idx) => {
      const boss = bosses[idx];
      assert.equal(boss.level, spec.level);
      assert.equal(boss.kind, spec.kind);
      assert.equal(boss.category, 'boss');
      assert.equal(boss.isBoss, true);
      assert.equal(boss.badgeLabel, 'BOSS KARŞILAŞMASI');
      assert.equal(boss.requiredHits, spec.hp);
      assert.equal(boss.points, spec.points);
      assert.ok(boss.spriteUrl.endsWith(`/${spec.file}`), `Boss L${spec.level} must use ${spec.file}, got ${boss.spriteUrl}`);
      assert.ok(!boss.spriteUrl.endsWith('/normal.png'), 'Boss must never use normal ghost sprite');
      assert.ok(boss.specialAbility.length > 15, `Missing specialAbility for boss L${spec.level}`);
      const spriteDiskPath = path.join(ROOT, 'public', boss.spriteUrl.replace(/^\/+/, ''));
      assert.ok(fs.existsSync(spriteDiskPath), `Boss sprite missing on disk: ${spriteDiskPath}`);
    });
  });

  it('returns null for non-unlock levels so the intro slot remains clean', () => {
    const nonUnlockLevels = [0, 6, 7, 8, 9, 16, 17, 18, 19, 21, 25, 29, 31, 39, 41, 49, 51];
    for (const lvl of nonUnlockLevels) {
      assert.equal(buildLevelGhostIntroEntry(lvl), null, `Level ${lvl} should not have a new intro`);
    }
  });

  it('tracks seen status independently per ghost and Boss without repeating or touching other saves', () => {
    const backing = new Map<string, string>();
    backing.set('swamp_ghost_map_progress_by_difficulty_v2', '{"preserved":true}');
    const storage: LevelGhostIntroStorageLike = {
      getItem: (k) => backing.get(k) ?? null,
      setItem: (k, v) => {
        backing.set(k, v);
      },
    };

    assert.deepEqual(loadSeenLevelGhostIntroIds(storage), []);

    const l1 = getPendingLevelGhostIntro(1, loadSeenLevelGhostIntroIds(storage));
    const l10 = getPendingLevelGhostIntro(10, loadSeenLevelGhostIntroIds(storage));
    assert.ok(l1 && l1.category === 'ghost');
    assert.ok(l10 && l10.category === 'boss');

    const afterL1 = markLevelGhostIntroSeen(l1.introId, storage);
    assert.equal(getPendingLevelGhostIntro(1, afterL1), null);
    assert.equal(getPendingLevelGhostIntro(10, afterL1)?.introId, l10.introId);

    const afterL10 = markLevelGhostIntroSeen(l10.introId, storage);
    assert.equal(getPendingLevelGhostIntro(10, afterL10), null);
    assert.equal(getPendingLevelGhostIntro(20, afterL10)?.kind, 'giant');

    const reloaded = loadSeenLevelGhostIntroIds(storage);
    assert.deepEqual(reloaded, [l1.introId, l10.introId]);
    assert.ok(backing.has(LEVEL_GHOST_INTRO_STORAGE_KEY));
    assert.equal(backing.get('swamp_ghost_map_progress_by_difficulty_v2'), '{"preserved":true}');

    const caseA = resolveGhostIntroDisplayChannel({
      level: 20,
      seenIds: reloaded,
      startConfirmOpen: true,
    });
    assert.equal(caseA.channel, 'start_confirm');
    assert.equal(caseA.entry?.category, 'boss');

    const caseB = resolveGhostIntroDisplayChannel({
      level: 20,
      seenIds: reloaded,
      startConfirmOpen: false,
    });
    assert.equal(caseB.channel, 'in_game_notice');
    assert.equal(caseB.entry?.category, 'boss');

    const alreadySeen = resolveGhostIntroDisplayChannel({
      level: 10,
      seenIds: reloaded,
      startConfirmOpen: true,
    });
    assert.equal(alreadySeen.channel, 'none');
    assert.equal(alreadySeen.entry, null);
  });
});
