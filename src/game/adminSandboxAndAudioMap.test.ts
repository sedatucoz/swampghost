import assert from 'node:assert/strict';
import test from 'node:test';
import { ABILITY_IDS } from './abilities';
import {
  adminSandboxGrantFreePurchase,
  adminSandboxSelectHelper,
  adminSandboxSetHelperEnabled,
  adminSandboxSetHelperLevel,
  createAdminSandboxBundle,
  switchAdminSandboxDifficulty,
  unlockAllAdminSandboxContent,
} from './adminSandbox';
import { evaluateChestOpenAudioAction, resolveActiveMusicState } from './audio';
import { getBossConfig } from './boss';
import { EFFECT_IDS } from './cosmetics';
import {
  createInitialPermanentExtraLifeState,
  createInitialSwampCrystalWallet,
  getSpecialOffersCatalog,
  MAX_PERMANENT_EXTRA_LIFE_PACKS,
} from './crystalAndShopSystem';
import { CATALOG_HELPER_IDS, DRAGON_HELPER_ID } from './economyConfig';
import { createInitialGoldWallet, isDragonHelperOwned, isPhoenixHelperOwned } from './goldEconomy';
import {
  getHelperAttackMode,
  getHelperAutoAttackIntervalSec,
  getHelperUpgradedBaseInterval,
  HELPER_IDS,
  PHOENIX_HELPER_ID,
  SHOP_HELPER_IDS,
} from './helperCompanion';
import { COLLECTION_CATALOG, createInitialProgressionState } from './progressionSystem';

function createFreshRealState() {
  return {
    goldWallet: createInitialGoldWallet(125, 'normal'),
    crystalWallet: createInitialSwampCrystalWallet(1_700_000_000_000),
    permanentExtraLife: createInitialPermanentExtraLifeState(),
    progression: createInitialProgressionState(),
  };
}

test('Admin Sandbox strictly blocks non-admin access across all operations', () => {
  const real = createFreshRealState();
  const sandbox = createAdminSandboxBundle(real);

  const deniedPurchase = adminSandboxGrantFreePurchase(
    sandbox,
    { kind: 'phoenix_pack' },
    false
  );
  assert.equal(deniedPurchase.ok, false);
  assert.equal(isPhoenixHelperOwned(deniedPurchase.bundle.goldWallet), false);

  const deniedUnlockAll = unlockAllAdminSandboxContent(sandbox, false, 5);
  assert.equal(deniedUnlockAll.goldWallet.ownedItemIds.length, sandbox.goldWallet.ownedItemIds.length);

  const deniedHelper = adminSandboxSelectHelper(sandbox, DRAGON_HELPER_ID, false, 5);
  assert.equal(isDragonHelperOwned(deniedHelper.goldWallet), false);
  assert.equal(deniedHelper.goldWallet.equippedHelperId, null);

  const deniedLevel = adminSandboxSetHelperLevel(sandbox, 'helper_basic', 5, false);
  assert.equal(deniedLevel.goldWallet.helperLevels.helper_basic, undefined);
});

test('Admin Sandbox grants all 17 product categories FREE without mutating normal player state', () => {
  const real = createFreshRealState();
  const realGoldBefore = JSON.stringify(real.goldWallet);
  const realCrystalBefore = JSON.stringify(real.crystalWallet);
  const realExtraLifeBefore = JSON.stringify(real.permanentExtraLife);
  const realProgBefore = JSON.stringify(real.progression);

  let sandbox = createAdminSandboxBundle(real);
  const nowMs = 1_700_000_000_000;

  // 1. Legacy shop item (effect)
  const r1 = adminSandboxGrantFreePurchase(
    sandbox,
    { kind: 'catalog_item', itemId: EFFECT_IDS[0] },
    true
  );
  assert.equal(r1.ok, true);
  assert.equal(r1.bundle.goldWallet.balance, 125); // 0 gold spent
  assert.ok(r1.bundle.goldWallet.ownedItemIds.includes(EFFECT_IDS[0]));
  sandbox = r1.bundle;

  // 2. Catalog helper (crystal-locked normally)
  const r2 = adminSandboxGrantFreePurchase(
    sandbox,
    { kind: 'catalog_helper', helperId: 'helper_electric' },
    true
  );
  assert.equal(r2.ok, true);
  assert.equal(r2.bundle.goldWallet.balance, 125);
  assert.equal(r2.bundle.crystalWallet.balance, 0);
  assert.ok(r2.bundle.goldWallet.ownedItemIds.includes('helper_electric'));
  sandbox = r2.bundle;

  // 3. Upgrade helper free
  const r3 = adminSandboxGrantFreePurchase(
    sandbox,
    { kind: 'upgrade_helper', helperId: 'helper_electric' },
    true
  );
  assert.equal(r3.ok, true);
  assert.equal(r3.bundle.goldWallet.helperLevels.helper_electric, 2);
  sandbox = r3.bundle;

  // 4. Magic item pack free
  const r4 = adminSandboxGrantFreePurchase(
    sandbox,
    { kind: 'magic_item_pack', abilityId: 'ability_hourglass', quantity: 3 },
    true
  );
  assert.equal(r4.ok, true);
  assert.equal(r4.bundle.goldWallet.abilityCharges.ability_hourglass, 3);
  sandbox = r4.bundle;

  // 5. Standard & Premium chests free
  const r5a = adminSandboxGrantFreePurchase(
    sandbox,
    { kind: 'shop_chest', chestType: 'special', quantity: 2 },
    true
  );
  assert.equal(r5a.ok, true);
  assert.equal(r5a.bundle.progression.chests.special, 2);
  sandbox = r5a.bundle;

  const r5b = adminSandboxGrantFreePurchase(
    sandbox,
    { kind: 'shop_chest', chestType: 'weekly_special', quantity: 1 },
    true
  );
  assert.equal(r5b.ok, true);
  assert.equal(r5b.bundle.crystalWallet.premiumChests.weekly_special, 1);
  sandbox = r5b.bundle;

  // 6–9. Daily deals (free gift, discount, crystal deal, mixed deal)
  const r6 = adminSandboxGrantFreePurchase(sandbox, { kind: 'daily_free_gift', nowMs }, true);
  assert.equal(r6.ok, true);
  sandbox = r6.bundle;

  const r7 = adminSandboxGrantFreePurchase(sandbox, { kind: 'daily_discount', nowMs }, true);
  assert.equal(r7.ok, true);
  sandbox = r7.bundle;

  const r8 = adminSandboxGrantFreePurchase(sandbox, { kind: 'daily_crystal_deal', nowMs }, true);
  assert.equal(r8.ok, true);
  sandbox = r8.bundle;

  const r9 = adminSandboxGrantFreePurchase(
    sandbox,
    { kind: 'daily_mixed_deal', offerId: 'mixed_deal_0', quantity: 2, nowMs },
    true
  );
  assert.equal(r9.ok, true);
  sandbox = r9.bundle;

  // 10. Special offer free
  const specialOffer = getSpecialOffersCatalog(nowMs)[0];
  assert.ok(specialOffer);
  const r10 = adminSandboxGrantFreePurchase(
    sandbox,
    { kind: 'special_offer', offerId: specialOffer.id, nowMs },
    true
  );
  assert.equal(r10.ok, true);
  sandbox = r10.bundle;

  // 11–12. Real-money Google Play Gold & Crystal packs free (zero billing)
  const goldBeforePack = sandbox.goldWallet.balance;
  const r11 = adminSandboxGrantFreePurchase(
    sandbox,
    { kind: 'google_play_gold_pack', goldAmount: 5000, packName: 'Test Altın' },
    true
  );
  assert.equal(r11.ok, true);
  assert.equal(r11.bundle.goldWallet.balance, goldBeforePack + 5000);
  sandbox = r11.bundle;

  const crystalBeforePack = sandbox.crystalWallet.balance;
  const r12 = adminSandboxGrantFreePurchase(
    sandbox,
    { kind: 'google_play_crystal_pack', crystalAmount: 250, packName: 'Test Kristal' },
    true
  );
  assert.equal(r12.ok, true);
  assert.equal(r12.bundle.crystalWallet.balance, crystalBeforePack + 250);
  sandbox = r12.bundle;

  // 13. Permanent +1 Can pack free (up to cap)
  const r13 = adminSandboxGrantFreePurchase(sandbox, { kind: 'permanent_extra_life' }, true);
  assert.equal(r13.ok, true);
  assert.equal(r13.bundle.permanentExtraLife.purchasedPackCount, 1);
  sandbox = r13.bundle;

  // 14. Legendary Phoenix pack free
  const r14 = adminSandboxGrantFreePurchase(sandbox, { kind: 'phoenix_pack' }, true);
  assert.equal(r14.ok, true);
  assert.equal(isPhoenixHelperOwned(r14.bundle.goldWallet), true);
  assert.equal(r14.bundle.goldWallet.equippedHelperId, PHOENIX_HELPER_ID);
  sandbox = r14.bundle;

  // 15–17. Legendary Dragon starter, single upgrade, and full Lv. 5 evolution free
  const r15 = adminSandboxGrantFreePurchase(sandbox, { kind: 'dragon_starter' }, true);
  assert.equal(r15.ok, true);
  assert.equal(isDragonHelperOwned(r15.bundle.goldWallet), true);
  assert.equal(r15.bundle.goldWallet.helperLevels[DRAGON_HELPER_ID], 1);
  sandbox = r15.bundle;

  const r16 = adminSandboxGrantFreePurchase(
    sandbox,
    { kind: 'dragon_single_upgrade', toLevel: 3 },
    true
  );
  assert.equal(r16.ok, true);
  assert.equal(r16.bundle.goldWallet.helperLevels[DRAGON_HELPER_ID], 3);
  sandbox = r16.bundle;

  const r17 = adminSandboxGrantFreePurchase(sandbox, { kind: 'dragon_full_evolution' }, true);
  assert.equal(r17.ok, true);
  assert.equal(r17.bundle.goldWallet.helperLevels[DRAGON_HELPER_ID], 5);

  // Real normal player state must remain 100% untouched byte-for-byte
  assert.equal(JSON.stringify(real.goldWallet), realGoldBefore);
  assert.equal(JSON.stringify(real.crystalWallet), realCrystalBefore);
  assert.equal(JSON.stringify(real.permanentExtraLife), realExtraLifeBefore);
  assert.equal(JSON.stringify(real.progression), realProgBefore);
});

test('Admin Sandbox exposes all 19 defined helpers individually with Lv 1–5 & ON/OFF while keeping stats untouched', () => {
  assert.equal(HELPER_IDS.length, 19);
  assert.equal(CATALOG_HELPER_IDS.length, 12);
  assert.equal(SHOP_HELPER_IDS.length, 6);

  const real = createFreshRealState();
  let sandbox = createAdminSandboxBundle(real);

  for (const helperId of HELPER_IDS) {
    sandbox = adminSandboxSelectHelper(sandbox, helperId, true, 1);
    assert.equal(sandbox.goldWallet.equippedHelperId, helperId);
    assert.equal(sandbox.goldWallet.helperEnabled, true);
    assert.ok(sandbox.goldWallet.ownedItemIds.includes(helperId));

    sandbox = adminSandboxSetHelperLevel(sandbox, helperId, 5, true);
    assert.equal(sandbox.goldWallet.helperLevels[helperId], 5);

    const mode = getHelperAttackMode(helperId);
    assert.ok(mode !== null, `Attack mode missing for ${helperId}`);
    if (mode === 'tap_assisted') {
      assert.ok(getHelperUpgradedBaseInterval(helperId, 5) >= 1);
    } else if (mode === 'timed_real_attack') {
      assert.ok(getHelperAutoAttackIntervalSec(helperId, 5) > 0);
    }
  }

  sandbox = adminSandboxSetHelperEnabled(sandbox, false, true);
  assert.equal(sandbox.goldWallet.helperEnabled, false);

  // Difficulty switch in sandbox keeps active projection cleanly updated
  const masterSandbox = switchAdminSandboxDifficulty(sandbox, 'master');
  assert.equal(masterSandbox.goldWallet.activeDifficulty, 'master');

  // Unlock-all grants every helper, effect, ability, collection entry, and max extra life packs
  const unlocked = unlockAllAdminSandboxContent(sandbox, true, 5);
  for (const helperId of HELPER_IDS) {
    assert.ok(unlocked.goldWallet.ownedItemIds.includes(helperId));
    assert.equal(unlocked.goldWallet.helperLevels[helperId], 5);
  }
  for (const effectId of EFFECT_IDS) {
    assert.ok(unlocked.goldWallet.ownedItemIds.includes(effectId));
  }
  for (const abilityId of ABILITY_IDS) {
    assert.ok((unlocked.goldWallet.abilityCharges[abilityId] ?? 0) > 0);
  }
  assert.equal(unlocked.permanentExtraLife.purchasedPackCount, MAX_PERMANENT_EXTRA_LIFE_PACKS);
  for (const entry of COLLECTION_CATALOG) {
    assert.equal(unlocked.progression.collection[entry.id]?.encountered, true);
  }
});

test('All 5 Boss definitions remain completely unchanged (HP 50/100/150/200/250)', () => {
  const expected: ReadonlyArray<{ level: number; kind: string; hp: number }> = [
    { level: 10, kind: 'rare', hp: 50 },
    { level: 20, kind: 'giant', hp: 100 },
    { level: 30, kind: 'angry_boss', hp: 150 },
    { level: 40, kind: 'poison_balloon', hp: 200 },
    { level: 50, kind: 'swamp_monster', hp: 250 },
  ];

  for (const item of expected) {
    const cfg = getBossConfig(item.level);
    assert.ok(cfg, `Boss config missing for level ${item.level}`);
    assert.equal(cfg.kind, item.kind);
    assert.equal(cfg.maxHp, item.hp);
  }
});

test('Chest and Home Screen music are strictly mutually exclusive with zero overlap or duplicate restarts', () => {
  // 1. Home screen plays menu_map
  const onHome = resolveActiveMusicState({
    introPlaying: false,
    activeDifficultyIntro: null,
    hudPhase: 'title',
    worldMapOpen: false,
    levelCompleteKey: null,
    rewardChestOpen: false,
    rewardChestKey: null,
  });
  assert.equal(onHome.track, 'menu_map');
  assert.equal(onHome.loop, true);

  // 2. Entering Chests overrides menu_map completely with reward_chest
  const inChests = resolveActiveMusicState({
    introPlaying: false,
    activeDifficultyIntro: null,
    hudPhase: 'title',
    worldMapOpen: false,
    levelCompleteKey: null,
    rewardChestOpen: true,
    rewardChestKey: 'chest-screen-visit-1',
  });
  assert.equal(inChests.track, 'reward_chest');
  assert.equal(inChests.triggerKey, 'chest-screen-visit-1');
  assert.equal(inChests.loop, false);

  // 3. Re-evaluating while chest music is already playing keeps playing without restart or stacking
  assert.equal(
    evaluateChestOpenAudioAction({
      isAudible: true,
      isCurrentlyPlaying: true,
      hasEnded: false,
    }),
    'keep_playing'
  );

  // 4. Exiting Chests cleanly restores menu_map
  const backHome = resolveActiveMusicState({
    introPlaying: false,
    activeDifficultyIntro: null,
    hudPhase: 'title',
    worldMapOpen: false,
    levelCompleteKey: null,
    rewardChestOpen: false,
    rewardChestKey: null,
  });
  assert.equal(backHome.track, 'menu_map');
  assert.equal(backHome.loop, true);

  // 5. Re-entering Chests after stopping starts fresh cleanly once
  assert.equal(
    evaluateChestOpenAudioAction({
      isAudible: true,
      isCurrentlyPlaying: false,
      hasEnded: false,
    }),
    'start_fresh'
  );
});
