import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildVictoryShelfItems,
  formatLevelContinuePrompt,
  getTurkishLevelDativeSuffix,
} from './startConfirm';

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

  it('renders GIF-matched LevelCompleteModal with 5 swamp ghosts and zero currency/item icons or score multipliers', () => {
    const victorySrc = readSrc('src/components/LevelCompleteModal.tsx');
    assert.match(victorySrc, /resolveVictoryGhostLineup/);
    assert.match(victorySrc, /level-complete-ghost-lineup/);
    assert.match(victorySrc, /BÖLÜM TAMAMLANDI!/);
    assert.match(victorySrc, /DEVAM ET/);
    assert.match(victorySrc, /level-complete-close-btn/);
    assert.doesNotMatch(victorySrc, /SwampCrystalIcon|GoldCoinIcon|getAbilityIcon/);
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

  it('preserves StartConfirmModal expected controls and Turkish UI strings', () => {
    const modalSrc = readSrc('src/components/StartConfirmModal.tsx');
    assert.match(modalSrc, /OYUNA BAŞLA\?/);
    assert.match(modalSrc, /ANA MENÜ/);
    assert.match(modalSrc, /DEVAM ET/);
    assert.match(modalSrc, /Haritadan Seviye Seç/);
    assert.match(modalSrc, /start-confirm-modal/);
    assert.match(modalSrc, /start-confirm-home-btn/);
    assert.match(modalSrc, /start-confirm-continue-btn/);
    assert.match(modalSrc, /start-confirm-map-btn/);
    assert.match(modalSrc, /start-confirm-close-btn/);
  });
});
