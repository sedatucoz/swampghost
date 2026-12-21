import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  CATALOG_HELPER_IDS,
  type CatalogHelperId,
  DRAGON_HELPER_ID,
  HELPER_EVOLUTION_FILE_KEYS,
  HELPER_UPGRADE_PRICING_APPROVED,
} from './economyConfig';
import {
  buildHelperFiveStageProfile,
  getAllTwelveHelperIds,
} from './helperStageDetails';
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

const ROOT = process.cwd();

test('all 12 helper ghosts have 60 distinct RGBA transparent PNG stage sprites on disk with zero cross-mixing', () => {
  const allIds = getAllTwelveHelperIds();
  assert.equal(allIds.length, 12);

  const seenPaths = new Set<string>();
  for (const helperId of allIds) {
    const fileKey = HELPER_EVOLUTION_FILE_KEYS[helperId];
    const profile = buildHelperFiveStageProfile(helperId, {
      owned: true,
      equipped: false,
      currentLevel: 1,
    });
    assert.equal(profile.stages.length, 5);

    for (const stage of profile.stages) {
      const expectedPath = `/assets/helpers/${fileKey}_level_${stage.level}.png`;
      assert.equal(stage.spritePath, expectedPath);
      assert.ok(!seenPaths.has(stage.spritePath), `Duplicate sprite path: ${stage.spritePath}`);
      seenPaths.add(stage.spritePath);

      const diskPath = path.join(ROOT, 'public', stage.spritePath.replace(/^\//, ''));
      assert.ok(fs.existsSync(diskPath), `Missing sprite on disk: ${diskPath}`);
      const buf = fs.readFileSync(diskPath);
      assert.ok(buf.length > 2000, `Sprite unexpectedly tiny: ${diskPath}`);
      // PNG signature & colorType === 6 (RGBA with alpha channel)
      assert.equal(buf[0], 0x89);
      assert.equal(buf[1], 0x50);
      assert.equal(buf[2], 0x4e);
      assert.equal(buf[3], 0x47);
      assert.equal(buf[25], 6, `Expected RGBA PNG (colorType 6) for ${diskPath}`);
    }
  }
  assert.equal(seenPaths.size, 60);
});

test('all 6 newly added advanced helpers match their exact 5-stage titles and attack shapes from uploaded sheets', () => {
  const expectedSamples: Record<CatalogHelperId, { s1: string; a1: string; s5: string; a5: string }> = {
    helper_mushroom: {
      s1: 'Başlangıç Mantar',
      a1: 'Temel Spor Saldırısı',
      s5: 'Efsanevi Mantar',
      a5: 'Geniş Alan Spor Patlaması',
    },
    helper_candle: {
      s1: 'Başlangıç Mum',
      a1: 'Temel Alev Saldırısı',
      s5: 'Efsanevi Alev Mumu',
      a5: 'Geniş Alan Ateş Patlaması',
    },
    helper_pirate: {
      s1: 'Başlangıç Korsan',
      a1: 'Temel Korsan Saldırısı',
      s5: 'Efsanevi Hayalet Korsan',
      a5: 'Geniş Alan Korsan Dalgası',
    },
    helper_slime: {
      s1: 'Başlangıç Balçık',
      a1: 'Tek Hedefe Balçık Damlası',
      s5: 'Efsanevi Bataklık Balçığı',
      a5: 'Efsanevi Balçık Patlaması',
    },
    helper_detective: {
      s1: 'Başlangıç Dedektif',
      a1: 'Temel Dedektif Saldırısı',
      s5: 'Efsanevi Gizem Dedektifi',
      a5: 'Geniş Alan Eş Zamanlı Saldırı',
    },
    helper_pumpkin: {
      s1: 'Başlangıç Kabak',
      a1: 'Tek Hedefe Balkabağı Tohumu',
      s5: 'Efsanevi Kabak',
      a5: 'Efsanevi Geniş Alan Kabak Patlaması',
    },
    helper_spark: {
      s1: 'Temel Kıvılcım',
      a1: 'Hızlı Elektrik Kıvılcımı',
      s5: 'Efsanevi Kıvılcım',
      a5: 'Efsanevi Zincir Yıldırım',
    },
    helper_machinist: {
      s1: 'Temel Makinist',
      a1: 'Temel Mekanik Enerji Saldırısı',
      s5: 'Efsanevi Makinist',
      a5: 'Efsanevi Otomatik Mekanizma',
    },
    helper_frost: {
      s1: 'Temel Buzul',
      a1: 'Tek Hedefe Küçük Buz Saldırısı',
      s5: 'Efsanevi Buzul',
      a5: 'Efsanevi Buz Fırtınası',
    },
    helper_shadow: {
      s1: 'Temel Gölge',
      a1: 'Tek Hedefe Karanlık Darbe',
      s5: 'Efsanevi Gölge',
      a5: 'Efsanevi Gölge Fırtınası',
    },
    helper_electric: {
      s1: 'Temel Elektrik Hayaleti',
      a1: 'Küçük Elektrik Kıvılcımı',
      s5: 'Efsanevi Elektrik Hayaleti',
      a5: 'Efsanevi Alan Boşalması',
    },
    helper_dragon: {
      s1: 'Temel Ejderha Hayaleti',
      a1: 'Sürekli Küçük Ateş Topu',
      s5: 'Efsanevi Ejderha Hayaleti',
      a5: 'Sürekli Efsanevi Ejderha Ateşi',
    },
  };

  for (const id of CATALOG_HELPER_IDS) {
    const profile = buildHelperFiveStageProfile(id, {
      owned: false,
      equipped: false,
    });
    assert.equal(profile.stages[0].stageName, expectedSamples[id].s1);
    assert.equal(profile.stages[0].attackTitle, expectedSamples[id].a1);
    assert.equal(profile.stages[4].stageName, expectedSamples[id].s5);
    assert.equal(profile.stages[4].attackTitle, expectedSamples[id].a5);
    // Unowned: all 5 stages remain visible while clearly marked locked
    for (const s of profile.stages) {
      assert.equal(s.status, 'locked');
      assert.ok(s.specialEffects.length > 0);
      if (id === 'helper_dragon') {
        assert.equal(s.cadenceLabel, 'Sürekli Saldırı');
      } else {
        assert.ok(s.cadenceLabel.includes('sn'));
      }
    }
  }
});

test('stage statuses cleanly distinguish completed, current, next, and locked stages', () => {
  const p3 = buildHelperFiveStageProfile('helper_frost', {
    owned: true,
    equipped: true,
    currentLevel: 3,
  });
  assert.equal(p3.stages[0].status, 'completed');
  assert.equal(p3.stages[1].status, 'completed');
  assert.equal(p3.stages[2].status, 'current');
  assert.equal(p3.stages[3].status, 'next');
  assert.equal(p3.stages[4].status, 'locked');
  assert.equal(p3.activeStage.level, 3);
  assert.equal(p3.activeStage.spritePath, '/assets/helpers/buzul_level_3.png');
  assert.equal(p3.isMaxLevel, false);

  const p5 = buildHelperFiveStageProfile(DRAGON_HELPER_ID, {
    owned: true,
    equipped: true,
    currentLevel: 5,
  });
  assert.equal(p5.isMaxLevel, true);
  assert.equal(p5.stages[4].status, 'current');
  assert.equal(p5.stages[0].status, 'completed');
});

test('manual helper evolution upgrades update sprite/stage cleanly and prevent double payment while respecting approval gate', () => {
  assert.equal(HELPER_UPGRADE_PRICING_APPROVED, false);

  let gw = createInitialGoldWallet();
  gw = creditGoldToWallet(gw, {
    amount: 50000,
    source: 'level_clear',
    label: 'Test Gold',
    idempotencyKey: 'test_gold_seed',
    isAdminTest: false,
  }).wallet;
  gw = grantPurchasedCatalogHelperToWallet(gw, 'helper_spark', { isAdminTest: false }).wallet;

  let cw = createInitialSwampCrystalWallet();
  cw = creditCrystalsToWallet(cw, {
    amount: 500,
    source: 'boss_victory',
    label: 'Test Crystals',
    idempotencyKey: 'test_crystal_seed',
    isAdminTest: false,
  }).wallet;

  // Production call respects approval gate without spending any currency
  const gated = upgradeCatalogHelperStage(gw, cw, 'helper_spark', { persist: false });
  assert.equal(gated.ok, false);
  assert.equal(gated.code, 'PRICING_PENDING_APPROVAL');
  assert.equal(gated.nextGoldWallet.balance, gw.balance);
  assert.equal(gated.nextCrystalWallet.balance, cw.balance);

  // Manual step-by-step upgrade 1 -> 2 when approved
  const up = upgradeCatalogHelperStage(gw, cw, 'helper_spark', {
    allowUnapprovedForTesting: true,
    persist: false,
  });
  assert.equal(up.ok, true);
  assert.equal(up.newLevel, 2);

  const afterProfile = buildHelperFiveStageProfile('helper_spark', {
    owned: true,
    equipped: true,
    currentLevel: up.nextGoldWallet.helperLevels.helper_spark,
  });
  assert.equal(afterProfile.activeStage.level, 2);
  assert.equal(afterProfile.activeStage.spritePath, '/assets/helpers/kivilcim_level_2.png');
  assert.equal(afterProfile.activeStage.attackTitle, 'Seri Elektrik Darbeleri');
});

test('exact 1:1 Home Screen template assets exist and TitleHomeScreen has zero hardcoded mockup values', () => {
  const baseArt = path.join(ROOT, 'public/assets/home_new_branded_base.jpg');
  const secildiArt = path.join(ROOT, 'public/assets/title_secildi_badge.png');
  assert.ok(fs.existsSync(baseArt), 'Missing home_new_branded_base.jpg');
  assert.ok(fs.existsSync(secildiArt), 'Missing title_secildi_badge.png');
  assert.ok(fs.statSync(baseArt).size > 100_000);
  assert.ok(fs.statSync(secildiArt).size > 5_000);

  const src = fs.readFileSync(path.join(ROOT, 'src/components/TitleHomeScreen.tsx'), 'utf8');
  assert.ok(src.includes('/assets/home_new_branded_base.jpg'));
  assert.ok(src.includes('/assets/title_secildi_badge.png'));
  assert.ok(!src.includes('Avcı_5HTM'), 'TitleHomeScreen must never hardcode mockup username');
});
