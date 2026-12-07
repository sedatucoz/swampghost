import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EFFECT_IDS,
  getOrderedEquippedAccessoryIds,
  loadVisualSettings,
  normalizeEquippedAccessories,
  saveVisualSettings,
  VISUAL_SETTINGS_STORAGE_KEY,
} from './cosmetics';
import {
  countActiveCosmeticEffects,
  createCosmeticEffectsRuntime,
  recordCosmeticTrailPoint,
  spawnCosmeticCatchBurst,
  stepCosmeticEffects,
} from './cosmeticEffects';
import {
  createInitialState,
  getGhostVisualBounds,
  handlePointerTap,
  setGameCosmetics,
  setPointerPosition,
  spawnBossForLevel,
  startGame,
  stepGame,
} from './engine';
import {
  createInitialGoldWallet,
  loadGoldWallet,
  purchaseCatalogItem,
  saveGoldWallet,
  toggleEquipShopItem,
} from './goldEconomy';
import { getShopCatalogByCategory, SHOP_CATALOG } from './shopCatalog';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

test('Catalog has exact 5 Effects, 0 wearable accessories, and safely neutralizes legacy equippedAccessories data', () => {
  const effects = getShopCatalogByCategory('effect');
  assert.equal(effects.length, 5);
  assert.equal(EFFECT_IDS.length, 5);

  // Zero wearable accessories remain in the catalog
  assert.equal(
    SHOP_CATALOG.some((item) => item.id.startsWith('acc_')),
    false
  );

  // Every catalog price is strictly positive & centralized
  for (const item of SHOP_CATALOG) {
    assert.ok(item.price > 0, `Expected positive price for ${item.id}`);
  }

  // Legacy accessory normalization safely returns empty object
  const normalized = normalizeEquippedAccessories({
    hat: 'acc_wizard_hat',
    crown: 'acc_royal_crown',
    glasses: 'acc_monocle',
    special_head: 'acc_angel_halo',
  });
  assert.deepEqual(normalized, {});
  assert.deepEqual(getOrderedEquippedAccessoryIds(normalized), []);
});

test('Gold wallet effect purchase, duplicate prevention, single active equip, persistence, and Admin isolation work atomically', () => {
  const storage = createMemoryStorage();
  let wallet = createInitialGoldWallet(2000);

  // Admin test mode blocks purchases
  const adminBuy = purchaseCatalogItem(wallet, 'fx_golden_sparkle', { isAdminTest: true });
  assert.equal(adminBuy.ok, false);
  assert.equal(wallet.balance, 2000);

  // Buy 2 effects
  const buy1 = purchaseCatalogItem(wallet, 'fx_golden_sparkle');
  assert.equal(buy1.ok, true);
  assert.equal(buy1.wallet.equippedEffectId, 'fx_golden_sparkle');
  wallet = buy1.wallet;

  // Duplicate purchase rejected
  const dupBuy = purchaseCatalogItem(wallet, 'fx_golden_sparkle');
  assert.equal(dupBuy.ok, false);
  assert.equal(dupBuy.wallet.balance, wallet.balance);

  const buy2 = purchaseCatalogItem(wallet, 'fx_rainbow_trail');
  assert.equal(buy2.ok, true);
  wallet = buy2.wallet;

  // Only 1 effect active at a time
  const equipFx2 = toggleEquipShopItem(wallet, 'fx_rainbow_trail');
  assert.equal(equipFx2.ok, true);
  assert.equal(equipFx2.wallet.equippedEffectId, 'fx_rainbow_trail');
  wallet = equipFx2.wallet;

  // Persist & reload from storage
  saveGoldWallet(wallet, storage);
  const reloaded = loadGoldWallet(0, storage);
  assert.equal(reloaded.balance, wallet.balance);
  assert.equal(reloaded.equippedEffectId, 'fx_rainbow_trail');
  assert.deepEqual(reloaded.equippedAccessories, {});
});

test('Visual Settings effects toggle persists and immediately clears active effects when disabled', () => {
  const storage = createMemoryStorage();
  const initial = loadVisualSettings(storage);
  assert.equal(initial.effectsEnabled, true);

  saveVisualSettings({ effectsEnabled: false }, storage);
  assert.ok(storage.getItem(VISUAL_SETTINGS_STORAGE_KEY));
  const reloaded = loadVisualSettings(storage);
  assert.equal(reloaded.effectsEnabled, false);

  const runtime = createCosmeticEffectsRuntime();
  spawnCosmeticCatchBurst(runtime, 200, 300, 'fx_blue_magic', 1.0);
  recordCosmeticTrailPoint(runtime, 200, 300, 'fx_blue_magic');
  recordCosmeticTrailPoint(runtime, 240, 320, 'fx_blue_magic');
  const activeCounts = countActiveCosmeticEffects(runtime);
  assert.equal(activeCounts.bursts, 1);
  assert.ok(activeCounts.trails >= 2);

  // Stepping with effectsEnabled = false clears everything immediately
  stepCosmeticEffects(runtime, 0.016, false);
  const clearedCounts = countActiveCosmeticEffects(runtime);
  assert.equal(clearedCounts.bursts, 0);
  assert.equal(clearedCounts.trails, 0);
});

test('Cosmetic effects spawn only on non-Boss catches and zero gameplay mechanics are altered', () => {
  const fixedRng = () => 0.42;

  const baseState = createInitialState(430, 900, 0, 'easy');
  const styledState = createInitialState(430, 900, 0, 'easy');

  setGameCosmetics(styledState, {
    equippedEffectId: 'fx_purple_star',
    effectsEnabled: true,
  });

  startGame(baseState, fixedRng, 1, 'easy', false);
  startGame(styledState, fixedRng, 1, 'easy', false);

  // Advance until first ghost is hovering & tappable
  for (let i = 0; i < 120; i++) {
    stepGame(baseState, 0.02, fixedRng);
    stepGame(styledState, 0.02, fixedRng);
  }

  assert.equal(baseState.ghosts.length, styledState.ghosts.length);
  const gBase = baseState.ghosts[0];
  const gStyled = styledState.ghosts[0];
  const spBase = baseState.spawnPoints.find((s) => s.id === gBase.spawnId)!;
  const spStyled = styledState.spawnPoints.find((s) => s.id === gStyled.spawnId)!;
  const bBase = getGhostVisualBounds(gBase, spBase, baseState.swampMesh);
  const bStyled = getGhostVisualBounds(gStyled, spStyled, styledState.swampMesh);

  // Hitboxes and positions are 100% identical
  assert.equal(bBase.cx, bStyled.cx);
  assert.equal(bBase.hitCy, bStyled.hitCy);
  assert.equal(bBase.rx, bStyled.rx);
  assert.equal(bBase.ry, bStyled.ry);

  // Pointer motion produces trail ONLY on styledState
  setPointerPosition(styledState, 100, 400, true);
  setPointerPosition(styledState, 140, 420, true);
  assert.ok(countActiveCosmeticEffects(styledState.cosmeticEffects).trails >= 1);
  assert.equal(countActiveCosmeticEffects(baseState.cosmeticEffects).trails, 0);

  // Catch the ghost identically in both states
  const tapBase = handlePointerTap(baseState, bBase.cx, bBase.hitCy, fixedRng);
  const tapStyled = handlePointerTap(styledState, bStyled.cx, bStyled.hitCy, fixedRng);

  assert.equal(tapBase.hit, true);
  assert.equal(tapStyled.hit, true);
  assert.equal(tapBase.pointsAwarded, tapStyled.pointsAwarded);
  assert.equal(tapBase.xpAwarded, tapStyled.xpAwarded);
  assert.equal(tapBase.coinsAwarded, tapStyled.coinsAwarded);
  assert.equal(baseState.score, styledState.score);
  assert.equal(baseState.levelXp, styledState.levelXp);
  assert.equal(baseState.runCoins, styledState.runCoins);
  assert.equal(baseState.streak, styledState.streak);
  assert.equal(baseState.lives, styledState.lives);
  assert.equal(baseState.missedCount, styledState.missedCount);

  // Cosmetic catch burst spawned on styledState
  assert.ok(styledState.cosmeticEffects.bursts.some((b) => b.active));

  // Disabling effectsEnabled clears active bursts/trails immediately
  setGameCosmetics(styledState, { effectsEnabled: false });
  const afterDisable = countActiveCosmeticEffects(styledState.cosmeticEffects);
  assert.equal(afterDisable.bursts, 0);
  assert.equal(afterDisable.trails, 0);

  // Boss encounters never spawn cosmetic bursts
  const bossState = createInitialState(430, 900, 0, 'easy');
  setGameCosmetics(bossState, {
    equippedEffectId: 'fx_golden_sparkle',
    effectsEnabled: true,
  });
  startGame(bossState, fixedRng, 10, 'easy', false);
  if (!bossState.ghosts.some((g) => g.isBoss)) {
    spawnBossForLevel(bossState, fixedRng);
  }
  for (let i = 0; i < 160; i++) {
    stepGame(bossState, 0.02, fixedRng);
  }
  const boss = bossState.ghosts.find((g) => g.isBoss && g.boss);
  assert.ok(boss && boss.boss);
  const bossSpawn = bossState.spawnPoints.find((s) => s.id === boss.spawnId)!;
  const bossBounds = getGhostVisualBounds(boss, bossSpawn, bossState.swampMesh);
  const bossTap = handlePointerTap(bossState, bossBounds.cx, bossBounds.hitCy, fixedRng);
  assert.equal(bossTap.hit, true);
  assert.equal(boss.boss.hp, boss.boss.maxHp - 1);
  assert.equal(bossState.cosmeticEffects.bursts.some((b) => b.active), false);
});
