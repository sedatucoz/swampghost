import { getBossConfig, getBossMaxHp, isBossLevel } from './boss';
import { getCharacterDefinition } from './characters';
import { getGhostSpriteUrl } from './referenceGhostSprites';
import type { GhostKind } from './types';

export const LEVEL_GHOST_INTRO_STORAGE_KEY = 'swamp_ghost_level_intros_v1';

/** Covers all real ghost unlocks (Levels 1–5, 11–15) and all 5 real milestone Bosses (Levels 10, 20, 30, 40, 50). */
export const LEVEL_GHOST_INTRO_MAX_LEVEL = 50;

export type GhostIntroCategory = 'ghost' | 'boss';

export interface LevelGhostIntroStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export interface LevelGhostIntroEntry {
  readonly introId: string;
  readonly level: number;
  readonly kind: GhostKind;
  readonly category: GhostIntroCategory;
  readonly isBoss: boolean;
  readonly badgeLabel: string;
  readonly name: string;
  readonly description: string;
  /** Concise highlight of the character's real in-game behavior or Boss attack mechanic */
  readonly specialAbility: string;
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
  readonly specialAbility: string;
}

/**
 * Real-data catalog of newly unlocked ghosts and milestone Bosses mapped directly
 * to `CHARACTER_REGISTRY` (`characters.ts`) and `getBossConfig` (`boss.ts`).
 * - Maximum ONE intro per level.
 * - Normal ghosts and Bosses are strictly separated by `category: 'ghost' | 'boss'`.
 * - Non-unlock levels (6–9, 16–19, 21–29, 31–39, 41–49) have no entry so the intro slot stays empty.
 */
const ALL_LEVEL_INTRO_SEEDS: readonly LevelGhostIntroSeed[] = Object.freeze([
  // ---- Map 1: Bataklık Normal Hayaletleri (Levels 1–5) ----
  {
    level: 1,
    kind: 'normal',
    isBoss: false,
    description: 'Bataklıktan sakinçe yükselen klasik hayalet. İlk hedefin onu yakalamak!',
    specialAbility: 'Tek dokunuşla yakalanır; bataklıkta dengeli hızla yükselir.',
  },
  {
    level: 2,
    kind: 'small',
    isBoss: false,
    description: 'Ufak gövdeli, iri gözlü ve son derece çevik zıplayan küçük hayalet.',
    specialAbility: 'Ekranda çok kısa süre kalır; kaçmadan hızlıca tek dokunuşla yakala!',
  },
  {
    level: 3,
    kind: 'approacher',
    isBoss: false,
    description: 'Uzak bataklıktan öne eğilerek hızla üzerine doğru atılan çevik hayalet.',
    specialAbility: 'Derinlikten öne doğru hızla yaklaşır; sınırına ulaşmadan tek dokunuşla yakala!',
  },
  {
    level: 4,
    kind: 'tall',
    isBoss: false,
    description: 'İnce uzun gövdesiyle kıvrılarak yükselen dayanıklı bataklık hayaleti.',
    specialAbility: 'Tek dokunuş yetmez; yakalamak için art arda 2 başarılı dokunuş gerekir.',
  },
  {
    level: 5,
    kind: 'fat',
    isBoss: false,
    description: 'Geniş yuvarlak gövdeli, ağır hareket eden ama oldukça dayanıklı tombul hayalet.',
    specialAbility: 'Bataklığa geri dönmeden önce tam 3 başarılı dokunuşla yakalanır.',
  },

  // ---- Map 1 Boss (Level 10) ----
  {
    level: 10,
    kind: 'rare',
    isBoss: true,
    displayName: 'Nadir Hayalet Boss',
    description: 'Bataklığın taçlı kralı! İlk büyük Boss savaşında karşına çıkıyor.',
    specialAbility: 'Ön safta düzenli saldırı yapar; her saldırısı +1 kaçan hayalet sayılır. 50 dokunuşla yen!',
  },

  // ---- Map 2: Gizemli Köy Özel Hayaletleri (Levels 11–15) ----
  {
    level: 11,
    kind: 'scholar',
    isBoss: false,
    description: 'Gözlüklü, kepli ve elinde kitabıyla süzülen gizemli bilgin hayalet.',
    specialAbility: 'Tek dokunuşla yakalanır ve normal hayaletlerden daha yüksek puan kazandırır.',
  },
  {
    level: 12,
    kind: 'scary',
    isBoss: false,
    description: 'Sivri dişli ve saldırgan pençeli korkutucu köy hayaleti.',
    specialAbility: 'İlk dokunuşta pençe savurup geri çekilir; ikinci dokunuşta yakalanır!',
  },
  {
    level: 13,
    kind: 'fiery',
    isBoss: false,
    description: 'Alevli gözleriyle yerinde duramayan çok hareketli ateş hayaleti.',
    specialAbility: 'İlk dokunuşta hızla sağa veya sola kaçar; kaçışının ardından 2. dokunuşta yakalanır.',
  },
  {
    level: 14,
    kind: 'prankster',
    isBoss: false,
    description: 'Dil çıkaran muzip hayalet! Oyuncuyu şaşırtmayı çok sever.',
    specialAbility: 'İlk çıkışında şaka yapıp bataklığa dalar; tekrar ortaya çıktığında tek dokunuşla yakala!',
  },
  {
    level: 15,
    kind: 'wealthy',
    isBoss: false,
    description: 'Altın taçlı, kolyeli ve para kesesi taşıyan nadir hazine hayaleti.',
    specialAbility: 'Tek dokunuşla yakalanır ve ekstra 1–4 arası altın coin kazandırır!',
  },

  // ---- Map 2 Boss (Level 20) ----
  {
    level: 20,
    kind: 'giant',
    isBoss: true,
    displayName: 'Dev Hayalet Boss',
    description: 'Gizemli Köy’ün devasa koruyucusu! Ağır ve sarsıcı bir Boss mücadelesi.',
    specialAbility: 'Yüksek dayanıklılık ve güçlü ileri atılma saldırıları! 100 başarılı dokunuşla alt et.',
  },

  // ---- Extended Milestone Bosses (Levels 30, 40, 50 — Real Bosses from boss.ts) ----
  {
    level: 30,
    kind: 'angry_boss',
    isBoss: true,
    displayName: 'Kızgın Hayalet Boss',
    description: 'Öfkesiyle bataklığı sarsan yoğun tempolu 30. seviye Boss’u.',
    specialAbility: 'Sert salınım ve seri saldırılar yapar; temposunu bozmadan 150 dokunuşla yen!',
  },
  {
    level: 40,
    kind: 'poison_balloon',
    isBoss: true,
    displayName: 'Zehirli Balon Boss',
    description: 'Zehirli dumanlar saçarak süzülen şişkin 40. seviye Boss’u.',
    specialAbility: 'Ritmik süzülme ve tehlikeli saldırı dalgalarına karşı 200 başarılı dokunuş gerekir.',
  },
  {
    level: 50,
    kind: 'swamp_monster',
    isBoss: true,
    displayName: 'Bataklık Canavarı Boss',
    description: 'Çoklu parlayan gözleri ve dev çamurlu gövdesiyle bataklığın nihai Final Boss’u!',
    specialAbility: 'En yüksek cana sahip final canavarı; saldırılarına direnerek 250 dokunuşla alt et!',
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

  const seed = ALL_LEVEL_INTRO_SEEDS.find((item) => item.level === safeLevel);
  if (!seed) return null;

  const charDef = getCharacterDefinition(seed.kind);
  const bossFlag = seed.isBoss && isBossLevel(safeLevel);
  const category: GhostIntroCategory = bossFlag ? 'boss' : 'ghost';
  const bossCfg = bossFlag ? getBossConfig(safeLevel) : null;
  const points = bossCfg ? bossCfg.baseRewardPoints : charDef.points;
  const requiredHits = bossCfg ? getBossMaxHp(safeLevel) : charDef.requiredHits;
  const spriteUrl = getGhostSpriteUrl(seed.kind) ?? `/assets/ghosts/${seed.kind}.png`;
  const introId = `L${safeLevel}:${seed.kind}${bossFlag ? ':boss' : ''}`;

  return {
    introId,
    level: safeLevel,
    kind: seed.kind,
    category,
    isBoss: bossFlag,
    badgeLabel: bossFlag ? 'BOSS KARŞILAŞMASI' : 'YENİ HAYALET',
    name: seed.displayName ?? charDef.name,
    description: seed.description,
    specialAbility: seed.specialAbility,
    points,
    requiredHits,
    statLine: bossFlag
      ? `${requiredHits} HP (${requiredHits} DOKUNUŞ) · ${points} PUAN`
      : `${points} PUAN · ${requiredHits} DOKUNUŞ`,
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
 * Returns at most ONE newly unlocked ghost or Boss introduction for `level`
 * that the player has not yet seen. Returns null for levels without a new unlock
 * or already-introduced characters (leaving the intro area completely empty).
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

/** Preserved backwards-compatible helper returning the 12 core Level 1–20 intros (10 ghosts + 2 Bosses). */
export function listAllLevel1To20GhostIntros(): readonly LevelGhostIntroEntry[] {
  return ALL_LEVEL_INTRO_SEEDS.filter((seed) => seed.level <= 20).map(
    (seed) => buildLevelGhostIntroEntry(seed.level)!
  );
}

/** Returns ALL real ghost & Boss introductions across the project (10 ghosts + 5 milestone Bosses). */
export function listAllGhostAndBossIntros(): readonly LevelGhostIntroEntry[] {
  return ALL_LEVEL_INTRO_SEEDS.map((seed) => buildLevelGhostIntroEntry(seed.level)!);
}

export function listNormalGhostIntros(): readonly LevelGhostIntroEntry[] {
  return listAllGhostAndBossIntros().filter((entry) => entry.category === 'ghost');
}

export function listBossIntros(): readonly LevelGhostIntroEntry[] {
  return listAllGhostAndBossIntros().filter((entry) => entry.category === 'boss');
}

/** Auto-dismiss timeout for compact Case B in-game new-ghost notification (ms) */
export const IN_GAME_GHOST_INTRO_AUTO_DISMISS_MS = 3800;

export type GhostIntroDisplayChannel = 'start_confirm' | 'in_game_notice' | 'none';

export interface GhostIntroDisplayResolution {
  readonly channel: GhostIntroDisplayChannel;
  readonly entry: LevelGhostIntroEntry | null;
}

/**
 * Dual-mode resolver for newly unlocked ghost & Boss introductions:
 * - Case A: When `StartConfirmModal` ("Oyuna Başla") IS open, the intro renders ONLY inside that modal.
 * - Case B: When `StartConfirmModal` IS NOT open (e.g. direct Level 1 -> Level 2 transition),
 *   the intro renders via the compact pause-safe in-game notice.
 * - Never renders for already-seen ghosts/Bosses, levels without a new unlock, or admin test mode.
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
