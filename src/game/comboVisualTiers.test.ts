import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  COMBO_HUD_MASCOT_SPRITE_SRC,
  COMBO_VISUAL_TIER_SPECS,
  getComboVisualTierSpec,
  resolveComboVisualTier,
} from './comboVisualTiers';

const ROOT = process.cwd();

test('Sec 19: Combo & Missed HUD mascot uses the exact untouched Küçük Hayalet sprite asset on disk', () => {
  assert.equal(COMBO_HUD_MASCOT_SPRITE_SRC, '/assets/ghosts/small.png');
  const fullPath = path.join(ROOT, 'public', COMBO_HUD_MASCOT_SPRITE_SRC.replace(/^\/+/, ''));
  assert.equal(fs.existsSync(fullPath), true, `Missing untouched small ghost sprite at ${fullPath}`);
  assert.ok(fs.statSync(fullPath).size > 2_000);
});

test('Sec 20 & 21: Exact 6 Combo UI & Excited Mascot tiers map to 2–4, 5–9, 10–19, 20–29, 30–49, 50+ and reset cleanly on break', () => {
  // Idle / broken combo (0 or 1)
  assert.equal(resolveComboVisualTier(-5), 0);
  assert.equal(resolveComboVisualTier(0), 0);
  assert.equal(resolveComboVisualTier(1), 0);
  assert.equal(getComboVisualTierSpec(0).id, 'idle');
  assert.equal(getComboVisualTierSpec(1).mascotClass, 'swamp-combo-mascot-idle');

  // Tier 1: 2–4
  for (const s of [2, 3, 4]) {
    assert.equal(resolveComboVisualTier(s), 1);
  }
  assert.equal(COMBO_VISUAL_TIER_SPECS[1].hasLightSweep, false);

  // Tier 2: 5–9
  for (const s of [5, 7, 9]) {
    assert.equal(resolveComboVisualTier(s), 2);
  }
  assert.equal(COMBO_VISUAL_TIER_SPECS[2].hasLightSweep, true);
  assert.equal(COMBO_VISUAL_TIER_SPECS[2].hasEnergyFrame, false);

  // Tier 3: 10–19
  for (const s of [10, 14, 19]) {
    assert.equal(resolveComboVisualTier(s), 3);
  }
  assert.equal(COMBO_VISUAL_TIER_SPECS[3].hasEnergyFrame, true);
  assert.equal(COMBO_VISUAL_TIER_SPECS[3].hasExpandingRing, false);

  // Tier 4: 20–29
  for (const s of [20, 25, 29]) {
    assert.equal(resolveComboVisualTier(s), 4);
  }
  assert.equal(COMBO_VISUAL_TIER_SPECS[4].hasExpandingRing, true);
  assert.equal(COMBO_VISUAL_TIER_SPECS[4].hasGoldenSparkles, false);

  // Tier 5: 30–49
  for (const s of [30, 40, 49]) {
    assert.equal(resolveComboVisualTier(s), 5);
  }
  assert.equal(COMBO_VISUAL_TIER_SPECS[5].hasGoldenSparkles, true);
  assert.equal(COMBO_VISUAL_TIER_SPECS[5].hasScreenAccent, true);
  assert.equal(COMBO_VISUAL_TIER_SPECS[5].isMaxCelebration, false);

  // Tier 6: 50+
  for (const s of [50, 75, 120]) {
    assert.equal(resolveComboVisualTier(s), 6);
  }
  assert.equal(COMBO_VISUAL_TIER_SPECS[6].isMaxCelebration, true);

  // Every tier has a unique mascot excitement animation class
  const mascotClasses = new Set(Object.values(COMBO_VISUAL_TIER_SPECS).map((spec) => spec.mascotClass));
  assert.equal(mascotClasses.size, 7);

  // Combo break resets directly from Tier 6 back to Tier 0 idle
  assert.equal(getComboVisualTierSpec(60).tier, 6);
  assert.equal(getComboVisualTierSpec(0).tier, 0);
  assert.equal(getComboVisualTierSpec(0).hasGoldenSparkles, false);
  assert.equal(getComboVisualTierSpec(0).isMaxCelebration, false);
});
