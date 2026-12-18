import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_PROFILE_AVATAR_ID,
  isProfileAvatarSelectable,
  listHelperProfileAvatarOptions,
  loadProfileAvatarId,
  makeCollectionAvatarId,
  makeHelperAvatarId,
  PROFILE_AVATAR_STORAGE_KEY,
  resolveEffectiveProfileAvatar,
  selectProfileAvatar,
  type ProfileAvatarStorageLike,
} from './profileAvatar';
import {
  applyGameplayProgressionEvent,
  createInitialProgressionState,
} from './progressionSystem';
import { PHOENIX_HELPER_ID } from './helperCompanion';
import { DRAGON_HELPER_ID } from './economyConfig';
import { PLAYER_RESET_STORAGE_KEYS } from './gameReset';

function createMemoryStorage(): ProfileAvatarStorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key)! : null),
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

test('First launch defaults strictly to the normal ghost avatar — never a special or legendary ghost', () => {
  const storage = createMemoryStorage();
  const progression = createInitialProgressionState();

  const loadedId = loadProfileAvatarId(storage);
  assert.equal(loadedId, DEFAULT_PROFILE_AVATAR_ID);
  assert.equal(loadedId, 'collection:ghost_normal');

  const resolved = resolveEffectiveProfileAvatar(loadedId, progression, []);
  assert.equal(resolved.id, 'collection:ghost_normal');
  assert.equal(resolved.source, 'collection');
  assert.equal(resolved.ghostKind, 'normal');
  assert.equal(resolved.name, 'Normal Hayalet');
  assert.equal(resolved.isDefault, true);
  assert.equal(resolved.unlocked, true);
});

test('Locked or unowned collection and helper ghosts cannot be selected as profile avatar', () => {
  const storage = createMemoryStorage();
  const progression = createInitialProgressionState();

  // Un-discovered collection ghost (e.g. Level 11 Bilgin Hayalet or Level 20 Boss) must be rejected
  assert.equal(isProfileAvatarSelectable(makeCollectionAvatarId('ghost_scholar'), progression, []), false);
  assert.equal(isProfileAvatarSelectable(makeCollectionAvatarId('boss_dev_20'), progression, []), false);

  const lockedCollectionAttempt = selectProfileAvatar(
    makeCollectionAvatarId('ghost_scholar'),
    progression,
    [],
    storage
  );
  assert.equal(lockedCollectionAttempt.ok, false);
  assert.equal(lockedCollectionAttempt.avatarId, DEFAULT_PROFILE_AVATAR_ID);
  assert.equal(storage.getItem(PROFILE_AVATAR_STORAGE_KEY), null);

  // Unowned helpers (Phoenix, Dragon, Spark, Mushroom) must be strictly rejected
  for (const helperId of [PHOENIX_HELPER_ID, DRAGON_HELPER_ID, 'helper_spark', 'helper_mushroom'] as const) {
    assert.equal(isProfileAvatarSelectable(makeHelperAvatarId(helperId), progression, []), false);
    const attempt = selectProfileAvatar(makeHelperAvatarId(helperId), progression, [], storage);
    assert.equal(attempt.ok, false);
    assert.equal(attempt.avatarId, DEFAULT_PROFILE_AVATAR_ID);
  }
});

test('Discovered collection ghost can be selected, persists across reload, and remains valid', () => {
  const storage = createMemoryStorage();
  let progression = createInitialProgressionState();

  // Unlock Level 5 (Şişman Hayalet) via real reached-level progression event
  progression = applyGameplayProgressionEvent(
    progression,
    {
      type: 'level_started',
      difficulty: 'normal',
      level: 5,
    },
    new Date()
  ).state;

  const targetId = makeCollectionAvatarId('ghost_fat');
  assert.equal(isProfileAvatarSelectable(targetId, progression, []), true);

  const res = selectProfileAvatar(targetId, progression, [], storage);
  assert.equal(res.ok, true);
  assert.equal(res.avatarId, targetId);
  assert.equal(storage.getItem(PROFILE_AVATAR_STORAGE_KEY), targetId);

  // Simulate app reload
  const reloadedId = loadProfileAvatarId(storage);
  assert.equal(reloadedId, targetId);

  const resolved = resolveEffectiveProfileAvatar(reloadedId, progression, []);
  assert.equal(resolved.id, targetId);
  assert.equal(resolved.ghostKind, 'fat');
  assert.equal(resolved.name, 'Şişman Hayalet');
  assert.equal(resolved.isDefault, false);
});

test('Owned helper ghost (including evolved Dragon or Phoenix) can be selected and reflects evolution stage', () => {
  const storage = createMemoryStorage();
  const progression = createInitialProgressionState();
  const ownedHelpers = ['helper_spark', DRAGON_HELPER_ID, PHOENIX_HELPER_ID];
  const helperLevels = { helper_spark: 3, [DRAGON_HELPER_ID]: 4 };

  const dragonAvatarId = makeHelperAvatarId(DRAGON_HELPER_ID);
  const res = selectProfileAvatar(dragonAvatarId, progression, ownedHelpers, storage);
  assert.equal(res.ok, true);
  assert.equal(res.avatarId, dragonAvatarId);

  const resolvedDragon = resolveEffectiveProfileAvatar(
    loadProfileAvatarId(storage),
    progression,
    ownedHelpers,
    helperLevels,
    4
  );
  assert.equal(resolvedDragon.source, 'helper');
  assert.equal(resolvedDragon.helperId, DRAGON_HELPER_ID);
  assert.equal(resolvedDragon.helperLevel, 4);
  assert.ok(resolvedDragon.spritePath && resolvedDragon.spritePath.length > 0);

  // Also check helper listing marks owned as unlocked and unowned as locked
  const options = listHelperProfileAvatarOptions(ownedHelpers, helperLevels, 4);
  const ownedOption = options.find((o) => o.helperId === 'helper_spark');
  const lockedOption = options.find((o) => o.helperId === 'helper_frost');
  assert.ok(ownedOption && ownedOption.unlocked === true && ownedOption.helperLevel === 3);
  assert.ok(lockedOption && lockedOption.unlocked === false);
});

test('Corrupted storage or revoked ownership gracefully falls back to Normal Hayalet without crashing', () => {
  const storage = createMemoryStorage();
  const progression = createInitialProgressionState();

  storage.setItem(PROFILE_AVATAR_STORAGE_KEY, 'invalid::garbage_ghost');
  assert.equal(loadProfileAvatarId(storage), DEFAULT_PROFILE_AVATAR_ID);

  // Saved helper ID when player does not own it falls back to normal ghost
  storage.setItem(PROFILE_AVATAR_STORAGE_KEY, makeHelperAvatarId(PHOENIX_HELPER_ID));
  const resolved = resolveEffectiveProfileAvatar(loadProfileAvatarId(storage), progression, []);
  assert.equal(resolved.id, DEFAULT_PROFILE_AVATAR_ID);
  assert.equal(resolved.ghostKind, 'normal');

  // Reset allowlist includes profile avatar key
  assert.ok(PLAYER_RESET_STORAGE_KEYS.includes(PROFILE_AVATAR_STORAGE_KEY));
});

test('New TitleHomeScreen includes all required home sections without hardcoded mockup values', () => {
  const src = fs.readFileSync(
    path.join(process.cwd(), 'src/components/TitleHomeScreen.tsx'),
    'utf8'
  );
  // Must NEVER hardcode mockup username or mockup balance
  assert.ok(!src.includes('Avcı_5HTM'), 'Must never hardcode reference mockup username');
  // Must render real interactive elements for all required sections
  assert.ok(src.includes('ZORLUK SEVİYESİ'));
  assert.ok(src.includes('Hayalet Dükkânı'));
  assert.ok(src.includes('Görevler'));
  assert.ok(src.includes('Sandıklar'));
  assert.ok(src.includes('Fırsatlar'));
  assert.ok(src.includes('Yardım'));
  assert.ok(src.includes('open-avatar-collection-btn'));
  assert.ok(src.includes('title-player-level'));
  assert.ok(src.includes('SEÇİLDİ'));
});
