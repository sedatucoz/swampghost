import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DIAMOND_PACK_CONFIGS } from './economyConfig';
import { GOOGLE_PLAY_PHOENIX_PACK, GOOGLE_PLAY_DRAGON_STARTER_PACK } from './googlePlayBilling';

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('Shop categories follow the exact requested 4-tab order with Özel Hayaletler, merged Eşyalar ve Sandıklar, and Kristal naming', () => {
  const shopSource = readProjectFile('src/components/GhostShopModal.tsx');
  const tabsBlockMatch = shopSource.match(
    /export const PREMIUM_SHOP_TABS:[\s\S]*?=\s*\[([\s\S]*?)\];/
  );
  assert.ok(tabsBlockMatch, 'PREMIUM_SHOP_TABS array must be defined in GhostShopModal.tsx');

  const tabMatches = [
    ...tabsBlockMatch[1].matchAll(
      /\{\s*id:\s*'([^']+)',\s*label:\s*'([^']+)',\s*shortLabel:\s*'([^']+)'\s*\}/g
    ),
  ];

  assert.deepEqual(
    tabMatches.map((m) => ({ id: m[1], label: m[2], shortLabel: m[3] })),
    [
      { id: 'crystals', label: 'Altın ve Kristal', shortLabel: 'Altın ve Kristal' },
      { id: 'special_offers', label: 'Özel Hayaletler', shortLabel: 'Özel Hayaletler' },
      { id: 'magic_items', label: 'Eşyalar ve Sandıklar', shortLabel: 'Eşyalar ve Sandıklar' },
      { id: 'daily_deals', label: 'Fırsatlar', shortLabel: 'Fırsatlar' },
    ]
  );
});

test('Player-facing shop and billing UI strings use Kristal instead of Elmas while preserving internal diamond identifiers', () => {
  // Internal identifiers & pack configs stay intact
  assert.equal(DIAMOND_PACK_CONFIGS.length, 4);
  for (const pack of DIAMOND_PACK_CONFIGS) {
    assert.ok(pack.productId.startsWith('swamp_diamond_'), 'Internal productId must remain unchanged');
    assert.ok(pack.diamondAmount > 0, 'Internal diamondAmount property must remain unchanged');
    assert.match(pack.name, /Kristal/, `Pack name should use Kristal: ${pack.name}`);
    assert.doesNotMatch(pack.name, /elmas/i, `Pack name should not show Elmas: ${pack.name}`);
    assert.doesNotMatch(
      pack.description,
      /elmas/i,
      `Pack description should not show Elmas: ${pack.description}`
    );
  }

  assert.match(GOOGLE_PLAY_PHOENIX_PACK.description, /Kristal/);
  assert.doesNotMatch(GOOGLE_PLAY_PHOENIX_PACK.description, /elmas/i);
  assert.match(GOOGLE_PLAY_DRAGON_STARTER_PACK.description, /Kristal/);
  assert.doesNotMatch(GOOGLE_PLAY_DRAGON_STARTER_PACK.description, /elmas/i);

  const shopSource = readProjectFile('src/components/GhostShopModal.tsx');
  const phoenixModalSource = readProjectFile('src/components/PhoenixOfferModal.tsx');
  // Strip JSX comments before checking rendered player-facing text
  const shopWithoutComments = shopSource.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*/g, '');
  const phoenixWithoutComments = phoenixModalSource
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*/g, '');

  assert.doesNotMatch(shopWithoutComments, /elmas/i, 'GhostShopModal must not display Elmas to players');
  assert.doesNotMatch(
    phoenixWithoutComments,
    /elmas/i,
    'PhoenixOfferModal must not display Elmas to players'
  );
});

test('Swamp Ghost title screen artwork is present and wired cleanly through TitleHomeScreen without duplicate logo', () => {
  const assetPath = path.join(ROOT, 'public/assets/title_home_exact_base.jpg');
  assert.ok(fs.existsSync(assetPath), 'Exact 1:1 Title screen image must exist in public/assets/');
  const stat = fs.statSync(assetPath);
  assert.ok(stat.size > 100_000, 'Title screen image must be non-empty high-res artwork');

  const titleScreenSource = readProjectFile('src/components/TitleHomeScreen.tsx');
  const gameHudSource = readProjectFile('src/components/GameHud.tsx');
  assert.ok(
    titleScreenSource.includes("'/assets/title_home_exact_base.jpg'"),
    'TitleHomeScreen.tsx must reference the exact 1:1 Swamp Ghost home screen template'
  );
  assert.ok(
    gameHudSource.includes('<TitleHomeScreen'),
    'GameHud.tsx must render TitleHomeScreen on the title phase'
  );
  assert.ok(
    !gameHudSource.includes('<SwampTitleEmblem'),
    'Title screen must not render a duplicate SwampTitleEmblem on top of the artwork logo'
  );
  assert.ok(
    !gameHudSource.includes('swamp_hero_menu_bg_1796644885865.jpg'),
    'Old title screen hero image import should remain replaced'
  );
});
