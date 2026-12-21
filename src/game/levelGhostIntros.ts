import { getBossConfig, getBossMaxHp, isBossLevel } from './boss';
import { getCharacterDefinition } from './characters';
import { getGhostSpriteUrl } from './referenceGhostSprites';
import type { GhostKind } from './types';

export const LEVEL_GHOST_INTRO_STORAGE_KEY = 'swamp_ghost_level_intros_v1';

/** Strictly scoped to Levels 1–20 ONLY (Levels 21–30 are intentionally untouched) */
export const LEVEL_GHOST_INTRO_MAX_LEVEL = 20;

export interface LevelGhostIntroStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export interface LevelGhostIntroEntry {
  readonly introId: string;
  readonly level: number;
  readonly kind: GhostKind;
  readonly isBoss: boolean;
  readonly badgeLabel: string;
  readonly name: string;
  readonly description: string;
  readonly points: number;
  readonly requiredHits: number;
  readonly statLine: string;
  readonly spriteUrl: string;
}

interface LevelGhostIntroSeed {
  readonly level: number;
  readonly kind: GhostKind;
  readonly isBoss: boolean;
  readonly displayName?: string;
  readonly description: string;
}

/**
 * Real-data catalog of newly unlocked ghosts & Bosses strictly across Levels 1–20.
 * - Maximum ONE ghost per level.
 * - Levels without a new unlock (6–9, 16–19) have no entry so the intro slot stays empty.
 * - Levels 21+ are deliberately excluded from this catalog.
 */
const LEVEL_1_TO_20_INTRO_SEEDS: readonly LevelGhostIntroSeed[] = Object.freeze([
  {
    level: 1,
    kind: 'normal',
    isBoss: false,
    description: 'Bataklıktan sakinçe yükselir. Tek dokunuşla yakalanır!',
  },
  {
    level: 2,
    kind: 'small',
    isBoss: false,
    description: 'Çevik ve küçük! Ekranda kısa süre kalır, hızlıca yakala.',
  },
  {
    level: 3,
    kind: 'approacher',
    isBoss: false,
    description: 'Uzak bataklıktan hızla üzerine doğru yaklaşır. Kaçmadan yakala!',
  },
  {
    level: 4,
    kind: 'tall',
    isBoss: false,
    description: 'Dayanıklı ve uzun gövdeli! Yakalamak için art arda 2 kez dokun.',
  },
  {
    level: 5,
    kind: 'fat',
    isBoss: false,
    description: 'Tombul ve çok dayanıklı! Bataklığa dönmeden 3 dokunuşla yakala.',
  },
  {
    level: 10,
    kind: 'rare',
    isBoss: true,
    displayName: 'Nadir Hayalet Boss',
    description: 'Büyük Boss karşılaşması! Saldırılarını durdur ve 50 dokunuşla alt et.',
  },
  {
    level: 11,
    kind: 'scholar',
    isBoss: false,
    description: 'Kitap okuyan gizemli hayalet! Tek dokunuşta yüksek puan kazandırır.',
  },
  {
    level: 12,
    kind: 'scary',
    isBoss: false,
    description: 'İlk dokunuşta pençe savurur ve geri çekilir. İkinci dokunuşta yakala!',
  },
  {
    level: 13,
    kind: 'fiery',
    isBoss: false,
    description: 'İlk dokunuşta hızla yana kaçar. Kaçışının ardından ikinci dokunuşla yakala!',
  },
  {
    level: 14,
    kind: 'prankster',
    isBoss: false,
    description: 'İlk dokunuşta şaka yapıp bataklığa dalar. Tekrar çıktığında yakala!',
  },
  {
    level: 15,
    kind: 'wealthy',
    isBoss: false,
    description: 'Altın taçlı hazine hayaleti! Tek dokunuşta yakalanır ve ekstra altın düşürür.',
  },
  {
    level: 20,
    kind: 'giant',
    isBoss: true,
    displayName: 'Dev Hayalet Boss',
    description: '20. seviyenin dev Boss’u! Saldırılarına dikkat et ve 100 dokunuşla yen.',
  },
]);

function getDefaultStorage(): LevelGhostIntroStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage restrictions
  }
  return null;
}

export function buildLevelGhostIntroEntry(level: number): LevelGhostIntroEntry | null {
  const safeLevel = Math.floor(level);
  if (!Number.isFinite(safeLevel) || safeLevel < 1 || safeLevel > LEVEL_GHOST_INTRO_MAX_LEVEL) {
    return null;
  }

  const seed = LEVEL_1_TO_20_INTRO_SEEDS.find((item) => item.level === safeLevel);
  if (!seed) return null;

  const charDef = getCharacterDefinition(seed.kind);
  const bossFlag = seed.isBoss && isBossLevel(safeLevel);
  const bossCfg = bossFlag ? getBossConfig(safeLevel) : null;
  const points = bossCfg ? bossCfg.baseRewardPoints : charDef.points;
  const requiredHits = bossCfg ? getBossMaxHp(safeLevel) : charDef.requiredHits;
  const spriteUrl = getGhostSpriteUrl(seed.kind) ?? `/assets/ghosts/${seed.kind}.png`;
  const introId = `L${safeLevel}:${seed.kind}${bossFlag ? ':boss' : ''}`;

  return {
    introId,
    level: safeLevel,
    kind: seed.kind,
    isBoss: bossFlag,
    badgeLabel: bossFlag ? 'BOSS KARŞILAŞMASI' : 'YENİ HAYALET',
    name: seed.displayName ?? charDef.name,
    description: seed.description,
    points,
    requiredHits,
    statLine: `${points} PUAN · ${requiredHits} BAŞARILI DOKUNUŞ`,
    spriteUrl,
  };
}

export function loadSeenLevelGhostIntroIds(
  storage: LevelGhostIntroStorageLike | null = getDefaultStorage()
): readonly string[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(LEVEL_GHOST_INTRO_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0);
  } catch {
    return [];
  }
}

export function saveSeenLevelGhostIntroIds(
  ids: readonly string[],
  storage: LevelGhostIntroStorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    const unique = Array.from(new Set(ids.filter((id) => typeof id === 'string' && id.length > 0)));
    storage.setItem(LEVEL_GHOST_INTRO_STORAGE_KEY, JSON.stringify(unique));
  } catch {
    // Ignore storage restrictions
  }
}

export function markLevelGhostIntroSeen(
  introId: string,
  storage: LevelGhostIntroStorageLike | null = getDefaultStorage()
): readonly string[] {
  if (!introId) return loadSeenLevelGhostIntroIds(storage);
  const current = loadSeenLevelGhostIntroIds(storage);
  if (current.includes(introId)) return current;
  const next = [...current, introId];
  saveSeenLevelGhostIntroIds(next, storage);
  return next;
}

/**
 * Returns at most ONE newly unlocked ghost/Boss introduction for Levels 1–20
 * that the player has not yet seen. Returns null for levels without a new unlock,
 * already-introduced ghosts, or levels above 20 (leaving the intro area completely empty).
 */
export function getPendingLevelGhostIntro(
  level: number,
  seenIds: readonly string[]
): LevelGhostIntroEntry | null {
  const entry = buildLevelGhostIntroEntry(level);
  if (!entry) return null;
  if (seenIds.includes(entry.introId)) return null;
  return entry;
}

export function listAllLevel1To20GhostIntros(): readonly LevelGhostIntroEntry[] {
  return LEVEL_1_TO_20_INTRO_SEEDS.map((seed) => buildLevelGhostIntroEntry(seed.level)!);
}

/** Auto-dismiss timeout for compact Case B in-game new-ghost notification (ms) */
export const IN_GAME_GHOST_INTRO_AUTO_DISMISS_MS = 3800;

export type GhostIntroDisplayChannel = 'start_confirm' | 'in_game_notice' | 'none';

export interface GhostIntroDisplayResolution {
  readonly channel: GhostIntroDisplayChannel;
  readonly entry: LevelGhostIntroEntry | null;
}

/**
 * Dual-mode resolver for newly unlocked ghost introductions:
 * - Case A: When `StartConfirmModal` ("Oyuna Başla") IS open, the intro renders ONLY inside that modal.
 * - Case B: When `StartConfirmModal` IS NOT open (e.g. direct Level 1 -> Level 2 transition),
 *   the intro renders via the compact pause-safe in-game notice.
 * - Never renders for already-seen ghosts, levels without a new unlock, or admin test mode.
 */
export function resolveGhostIntroDisplayChannel(params: {
  readonly level: number;
  readonly seenIds: readonly string[];
  readonly startConfirmOpen: boolean;
  readonly isAdminTest?: boolean;
}): GhostIntroDisplayResolution {
  if (params.isAdminTest) {
    return { channel: 'none', entry: null };
  }
  const entry = getPendingLevelGhostIntro(params.level, params.seenIds);
  if (!entry) {
    return { channel: 'none', entry: null };
  }
  return {
    channel: params.startConfirmOpen ? 'start_confirm' : 'in_game_notice',
    entry,
  };
}
