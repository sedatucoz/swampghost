import {
  CATALOG_HELPER_DEFINITIONS,
  CATALOG_HELPER_IDS,
  DRAGON_HELPER_ID,
} from './economyConfig';
import {
  getHelperSpritePath,
  HELPER_DISPLAY_NAMES,
  HELPER_IDS,
  isHelperId,
  PHOENIX_HELPER_ID,
  type HelperId,
} from './helperCompanion';
import {
  COLLECTION_CATALOG,
  isCollectionEntryDiscovered,
  type GhostCollectionEntryDefinition,
  type ProgressionState,
} from './progressionSystem';
import type { GhostKind } from './types';

// ============================================================================
// Player Profile Ghost Avatar Selection & Persistence
// ============================================================================

export const PROFILE_AVATAR_STORAGE_KEY = 'swamp_ghost_profile_avatar_v1';
export const DEFAULT_COLLECTION_AVATAR_ENTRY_ID = 'ghost_normal';
export const DEFAULT_PROFILE_AVATAR_ID = `collection:${DEFAULT_COLLECTION_AVATAR_ENTRY_ID}` as const;

export type ProfileAvatarSource = 'collection' | 'helper';
export type ProfileAvatarId = string;

export interface ProfileAvatarStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}

export interface ProfileAvatarOption {
  readonly id: ProfileAvatarId;
  readonly source: ProfileAvatarSource;
  readonly name: string;
  readonly subtitle: string;
  readonly collectionEntryId?: string;
  readonly ghostKind?: GhostKind;
  readonly helperId?: HelperId;
  readonly helperLevel?: number;
  readonly spritePath?: string;
  readonly unlocked: boolean;
  readonly isDefault: boolean;
}

export interface SelectProfileAvatarResult {
  readonly ok: boolean;
  readonly avatarId: ProfileAvatarId;
  readonly error?: string;
}

const COLLECTION_BY_ID: ReadonlyMap<string, GhostCollectionEntryDefinition> = new Map(
  COLLECTION_CATALOG.map((entry) => [entry.id, entry])
);

function getDefaultStorage(): ProfileAvatarStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return null;
}

export function makeCollectionAvatarId(entryId: string): ProfileAvatarId {
  return `collection:${entryId}`;
}

export function makeHelperAvatarId(helperId: HelperId): ProfileAvatarId {
  return `helper:${helperId}`;
}

export function parseProfileAvatarId(
  avatarId: string | null | undefined
):
  | { readonly source: 'collection'; readonly entryId: string }
  | { readonly source: 'helper'; readonly helperId: HelperId }
  | null {
  if (typeof avatarId !== 'string') return null;
  const trimmed = avatarId.trim();
  if (trimmed.startsWith('collection:')) {
    const entryId = trimmed.slice('collection:'.length);
    if (COLLECTION_BY_ID.has(entryId)) {
      return { source: 'collection', entryId };
    }
    return null;
  }
  if (trimmed.startsWith('helper:')) {
    const rawHelperId = trimmed.slice('helper:'.length);
    if (isHelperId(rawHelperId)) {
      return { source: 'helper', helperId: rawHelperId };
    }
    return null;
  }
  return null;
}

function getEffectiveHelperLevel(
  helperId: HelperId,
  helperLevels?: Readonly<Record<string, number>>,
  dragonEvolutionLevel?: number
): number {
  if (helperId === DRAGON_HELPER_ID) {
    const lvl = dragonEvolutionLevel ?? helperLevels?.[DRAGON_HELPER_ID] ?? 1;
    return Math.max(1, Math.min(5, Math.floor(lvl)));
  }
  const raw = helperLevels?.[helperId] ?? 1;
  return Math.max(1, Math.min(5, Math.floor(raw)));
}

/**
 * Checks whether a given avatar ID is owned / unlocked and therefore allowed
 * to be chosen as the player's profile avatar.
 *
 * Strict rule:
 * - Default Normal Ghost (`collection:ghost_normal`) is ALWAYS unlocked so a
 *   fresh player immediately sees the normal ghost on first launch.
 * - All other collection ghosts require actual discovery in `progression`.
 * - Helper ghosts require ownership in `ownedHelperIds`.
 */
export function isProfileAvatarSelectable(
  avatarId: string | null | undefined,
  progression: ProgressionState,
  ownedHelperIds: readonly string[] = []
): boolean {
  const parsed = parseProfileAvatarId(avatarId);
  if (!parsed) return false;

  if (parsed.source === 'collection') {
    if (parsed.entryId === DEFAULT_COLLECTION_AVATAR_ENTRY_ID) {
      return true;
    }
    const entry = COLLECTION_BY_ID.get(parsed.entryId);
    if (!entry) return false;
    return isCollectionEntryDiscovered(progression, entry, 'all');
  }

  return ownedHelperIds.includes(parsed.helperId);
}

/**
 * Loads the persisted profile avatar ID from storage.
 * On first launch (or invalid/missing storage), strictly returns DEFAULT_PROFILE_AVATAR_ID
 * (Normal Hayalet) — never a special or legendary ghost.
 */
export function loadProfileAvatarId(
  storage?: ProfileAvatarStorageLike | null
): ProfileAvatarId {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return DEFAULT_PROFILE_AVATAR_ID;
  try {
    const raw = store.getItem(PROFILE_AVATAR_STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE_AVATAR_ID;
    const parsed = parseProfileAvatarId(raw);
    if (!parsed) return DEFAULT_PROFILE_AVATAR_ID;
    return raw.trim();
  } catch {
    return DEFAULT_PROFILE_AVATAR_ID;
  }
}

export function saveProfileAvatarId(
  avatarId: ProfileAvatarId,
  storage?: ProfileAvatarStorageLike | null
): void {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return;
  try {
    store.setItem(PROFILE_AVATAR_STORAGE_KEY, avatarId);
  } catch {
    // Ignore quota/privacy storage errors
  }
}

/**
 * Resolves the active profile avatar into rich display metadata, validating ownership
 * and automatically falling back to the default Normal Ghost (`collection:ghost_normal`)
 * if the saved avatar is invalid or no longer owned.
 */
export function resolveEffectiveProfileAvatar(
  savedAvatarId: string | null | undefined,
  progression: ProgressionState,
  ownedHelperIds: readonly string[] = [],
  helperLevels?: Readonly<Record<string, number>>,
  dragonEvolutionLevel?: number
): ProfileAvatarOption {
  const candidateId = isProfileAvatarSelectable(savedAvatarId, progression, ownedHelperIds)
    ? (savedAvatarId as ProfileAvatarId)
    : DEFAULT_PROFILE_AVATAR_ID;

  const parsed = parseProfileAvatarId(candidateId);
  if (parsed?.source === 'helper') {
    const level = getEffectiveHelperLevel(parsed.helperId, helperLevels, dragonEvolutionLevel);
    return {
      id: makeHelperAvatarId(parsed.helperId),
      source: 'helper',
      name: HELPER_DISPLAY_NAMES[parsed.helperId],
      subtitle:
        parsed.helperId === PHOENIX_HELPER_ID
          ? 'Efsanevi Yardımcı'
          : `Yardımcı Hayalet · Sv.${level}`,
      helperId: parsed.helperId,
      helperLevel: level,
      spritePath: getHelperSpritePath(parsed.helperId, level),
      unlocked: true,
      isDefault: false,
    };
  }

  const entryId = parsed?.source === 'collection' ? parsed.entryId : DEFAULT_COLLECTION_AVATAR_ENTRY_ID;
  const entry = COLLECTION_BY_ID.get(entryId) ?? COLLECTION_CATALOG[0];
  return {
    id: makeCollectionAvatarId(entry.id),
    source: 'collection',
    name: entry.name,
    subtitle: entry.isBoss ? `Seviye ${entry.unlockLevel} · Boss` : `Seviye ${entry.unlockLevel}`,
    collectionEntryId: entry.id,
    ghostKind: entry.kind,
    unlocked: true,
    isDefault: entry.id === DEFAULT_COLLECTION_AVATAR_ENTRY_ID,
  };
}

/**
 * Attempts to select and persist a new profile ghost avatar.
 * Rejects any locked/unowned ghost without modifying storage.
 */
export function selectProfileAvatar(
  nextAvatarId: ProfileAvatarId,
  progression: ProgressionState,
  ownedHelperIds: readonly string[] = [],
  storage?: ProfileAvatarStorageLike | null
): SelectProfileAvatarResult {
  if (!isProfileAvatarSelectable(nextAvatarId, progression, ownedHelperIds)) {
    const current = loadProfileAvatarId(storage);
    const safeCurrent = isProfileAvatarSelectable(current, progression, ownedHelperIds)
      ? current
      : DEFAULT_PROFILE_AVATAR_ID;
    return {
      ok: false,
      avatarId: safeCurrent,
      error: 'Bu hayalet henüz açık değil. Yalnızca sahip olduğun hayaletleri profil simgesi seçebilirsin.',
    };
  }

  saveProfileAvatarId(nextAvatarId, storage);
  return {
    ok: true,
    avatarId: nextAvatarId,
  };
}

/**
 * Lists helper ghost avatar options for the Ghost Collection picker:
 * - Always includes Phoenix + 12 Catalog Helpers (showing owned as selectable, unowned as locked)
 * - Also includes any legacy shop helpers that the player owns.
 */
export function listHelperProfileAvatarOptions(
  ownedHelperIds: readonly string[] = [],
  helperLevels?: Readonly<Record<string, number>>,
  dragonEvolutionLevel?: number
): readonly ProfileAvatarOption[] {
  const orderedIds: HelperId[] = [
    ...CATALOG_HELPER_IDS,
    PHOENIX_HELPER_ID,
    ...HELPER_IDS.filter(
      (id) =>
        id !== PHOENIX_HELPER_ID &&
        !(CATALOG_HELPER_IDS as readonly string[]).includes(id) &&
        ownedHelperIds.includes(id)
    ),
  ];

  return orderedIds.map((helperId) => {
    const owned = ownedHelperIds.includes(helperId);
    const level = getEffectiveHelperLevel(helperId, helperLevels, dragonEvolutionLevel);
    const catalogSpec =
      helperId in CATALOG_HELPER_DEFINITIONS
        ? CATALOG_HELPER_DEFINITIONS[helperId as keyof typeof CATALOG_HELPER_DEFINITIONS]
        : null;
    const subtitle =
      helperId === PHOENIX_HELPER_ID
        ? 'Efsanevi Özel Hayalet'
        : helperId === DRAGON_HELPER_ID
        ? owned
          ? `Efsanevi Ejderha · Sv.${level}`
          : 'Efsanevi Ejderha Paketi'
        : catalogSpec?.tier === 'advanced'
        ? owned
          ? `Gelişmiş Yardımcı · Sv.${level}`
          : 'Gelişmiş Yardımcı'
        : owned
        ? `Temel Yardımcı · Sv.${level}`
        : 'Temel Yardımcı';

    return {
      id: makeHelperAvatarId(helperId),
      source: 'helper',
      name: HELPER_DISPLAY_NAMES[helperId],
      subtitle,
      helperId,
      helperLevel: level,
      spritePath: getHelperSpritePath(helperId, level),
      unlocked: owned,
      isDefault: false,
    };
  });
}
