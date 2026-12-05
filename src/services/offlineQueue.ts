import type { DifficultyId } from '../game/difficulty';
import {
  createEmptyNewGhostCounts,
  type NewGhostCatchCounts,
} from '../game/rewards';

export interface PendingScoreRecord {
  sessionId: string;
  sessionToken?: string;
  difficulty: DifficultyId;
  multiplier: number;
  score: number;
  levelReached: number;
  maxCombo: number;
  caughtCount: number;
  durationSec: number;
  earnedXp: number;
  earnedCoins: number;
  earnedLives: number;
  goldDropsCollected: number;
  goldDropCoins: number;
  newGhostCounts: NewGhostCatchCounts;
  createdAtMs: number;
  offlineQueued: boolean;
}

export interface UnmigratedGuestWallet {
  migrationId: string;
  xpDelta: number;
  coinsDelta: number;
  goldDropCoins: number;
  livesDelta: number;
  newGhostCounts: NewGhostCatchCounts;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export const PENDING_QUEUE_STORAGE_KEY = 'swamp_ghost_pending_scores_v1';
export const UNMIGRATED_GUEST_WALLET_KEY = 'swamp_ghost_unmigrated_wallet_v1';
const MAX_PENDING_ITEMS = 30;

function normalizeGhostCounts(raw: unknown): NewGhostCatchCounts {
  const base = createEmptyNewGhostCounts();
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Partial<NewGhostCatchCounts>;
  return {
    giant: Math.max(0, Math.floor(Number(src.giant) || 0)),
    scary: Math.max(0, Math.floor(Number(src.scary) || 0)),
    scholar: Math.max(0, Math.floor(Number(src.scholar) || 0)),
    fiery: Math.max(0, Math.floor(Number(src.fiery) || 0)),
    prankster: Math.max(0, Math.floor(Number(src.prankster) || 0)),
    wealthy: Math.max(0, Math.floor(Number(src.wealthy) || 0)),
  };
}

export function readPendingQueue(storage?: StorageLike | null): PendingScoreRecord[] {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return [];
  try {
    const raw = store.getItem(PENDING_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is Partial<PendingScoreRecord> =>
          Boolean(item) &&
          typeof item.sessionId === 'string' &&
          typeof item.difficulty === 'string' &&
          typeof item.score === 'number'
      )
      .map((item) => {
        const caughtCount = Math.max(0, Math.floor(Number(item.caughtCount) || 0));
        const newGhostCounts = normalizeGhostCounts(item.newGhostCounts);
        const fallbackXp =
          Math.max(0, caughtCount - newGhostCounts.scholar) * 5 +
          newGhostCounts.scholar * 30;
        return {
          sessionId: item.sessionId!,
          sessionToken: typeof item.sessionToken === 'string' ? item.sessionToken : undefined,
          difficulty: item.difficulty!,
          multiplier: Number(item.multiplier) || 1,
          score: Math.max(0, Math.floor(Number(item.score) || 0)),
          levelReached: Math.max(1, Math.floor(Number(item.levelReached) || 1)),
          maxCombo: Math.max(0, Math.floor(Number(item.maxCombo) || 0)),
          caughtCount,
          durationSec: Math.max(1, Math.floor(Number(item.durationSec) || 1)),
          earnedXp:
            typeof item.earnedXp === 'number' && Number.isFinite(item.earnedXp)
              ? Math.max(0, Math.floor(item.earnedXp))
              : fallbackXp,
          earnedCoins:
            typeof item.earnedCoins === 'number' && Number.isFinite(item.earnedCoins)
              ? Math.max(0, Math.floor(item.earnedCoins))
              : 0,
          earnedLives:
            typeof item.earnedLives === 'number' && Number.isFinite(item.earnedLives)
              ? Math.max(0, Math.floor(item.earnedLives))
              : 0,
          goldDropsCollected:
            typeof item.goldDropsCollected === 'number' && Number.isFinite(item.goldDropsCollected)
              ? Math.max(0, Math.floor(item.goldDropsCollected))
              : 0,
          goldDropCoins:
            typeof item.goldDropCoins === 'number' && Number.isFinite(item.goldDropCoins)
              ? Math.max(0, Math.floor(item.goldDropCoins))
              : 0,
          newGhostCounts,
          createdAtMs: Number(item.createdAtMs) || Date.now(),
          offlineQueued: Boolean(item.offlineQueued),
        };
      });
  } catch {
    return [];
  }
}

export function writePendingQueue(
  items: PendingScoreRecord[],
  storage?: StorageLike | null
): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return;
  try {
    store.setItem(PENDING_QUEUE_STORAGE_KEY, JSON.stringify(items.slice(-MAX_PENDING_ITEMS)));
  } catch {
    // Ignore private-mode or quota errors
  }
}

/**
 * Adds a run to the offline retry queue while deduplicating by sessionId.
 * If the queue overflows MAX_PENDING_ITEMS, any evicted run's XP/Coins/ghost counts
 * are folded into the unmigrated guest wallet so rewards are never lost.
 */
export function enqueuePendingScore(
  record: PendingScoreRecord,
  storage?: StorageLike | null
): PendingScoreRecord[] {
  const current = readPendingQueue(storage);
  if (current.some((item) => item.sessionId === record.sessionId)) {
    return current;
  }
  const combined = [...current, record];
  if (combined.length > MAX_PENDING_ITEMS) {
    const overflow = combined.slice(0, combined.length - MAX_PENDING_ITEMS);
    for (const dropped of overflow) {
      addToUnmigratedGuestWallet(
        dropped.earnedXp,
        dropped.earnedCoins,
        dropped.newGhostCounts,
        storage,
        dropped.goldDropCoins,
        dropped.earnedLives
      );
    }
  }
  const next = combined.slice(-MAX_PENDING_ITEMS);
  writePendingQueue(next, storage);
  return next;
}

export function removePendingScore(
  sessionId: string,
  storage?: StorageLike | null
): PendingScoreRecord[] {
  const current = readPendingQueue(storage);
  const next = current.filter((item) => item.sessionId !== sessionId);
  writePendingQueue(next, storage);
  return next;
}

export function readUnmigratedGuestWallet(
  storage?: StorageLike | null
): UnmigratedGuestWallet | null {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return null;
  try {
    const raw = store.getItem(UNMIGRATED_GUEST_WALLET_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UnmigratedGuestWallet>;
    if (!parsed || typeof parsed.migrationId !== 'string') return null;
    const xpDelta = Math.max(0, Math.floor(Number(parsed.xpDelta) || 0));
    const coinsDelta = Math.max(0, Math.floor(Number(parsed.coinsDelta) || 0));
    const goldDropCoins = Math.max(0, Math.floor(Number(parsed.goldDropCoins) || 0));
    const livesDelta = Math.max(0, Math.floor(Number(parsed.livesDelta) || 0));
    const newGhostCounts = normalizeGhostCounts(parsed.newGhostCounts);
    const hasAny =
      xpDelta > 0 ||
      coinsDelta > 0 ||
      livesDelta > 0 ||
      Object.values(newGhostCounts).some((v) => v > 0);
    if (!hasAny) return null;
    return {
      migrationId: parsed.migrationId,
      xpDelta,
      coinsDelta,
      goldDropCoins,
      livesDelta,
      newGhostCounts,
    };
  } catch {
    return null;
  }
}

export function addToUnmigratedGuestWallet(
  xpDelta: number,
  coinsDelta: number,
  counts: Partial<NewGhostCatchCounts>,
  storage?: StorageLike | null,
  goldDropCoins = 0,
  livesDelta = 0
): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return;
  const safeXp = Math.max(0, Math.floor(xpDelta));
  const safeCoins = Math.max(0, Math.floor(coinsDelta));
  const safeGoldDropCoins = Math.max(0, Math.floor(goldDropCoins));
  const safeLives = Math.max(0, Math.floor(livesDelta));
  const safeCounts = normalizeGhostCounts(counts);
  const hasAny =
    safeXp > 0 ||
    safeCoins > 0 ||
    safeLives > 0 ||
    Object.values(safeCounts).some((v) => v > 0);
  if (!hasAny) return;

  const existing = readUnmigratedGuestWallet(store);
  const next: UnmigratedGuestWallet = {
    migrationId:
      existing?.migrationId ||
      `mig_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    xpDelta: (existing?.xpDelta ?? 0) + safeXp,
    coinsDelta: (existing?.coinsDelta ?? 0) + safeCoins,
    goldDropCoins: (existing?.goldDropCoins ?? 0) + safeGoldDropCoins,
    livesDelta: (existing?.livesDelta ?? 0) + safeLives,
    newGhostCounts: {
      giant: (existing?.newGhostCounts.giant ?? 0) + safeCounts.giant,
      scary: (existing?.newGhostCounts.scary ?? 0) + safeCounts.scary,
      scholar: (existing?.newGhostCounts.scholar ?? 0) + safeCounts.scholar,
      fiery: (existing?.newGhostCounts.fiery ?? 0) + safeCounts.fiery,
      prankster: (existing?.newGhostCounts.prankster ?? 0) + safeCounts.prankster,
      wealthy: (existing?.newGhostCounts.wealthy ?? 0) + safeCounts.wealthy,
    },
  };
  try {
    store.setItem(UNMIGRATED_GUEST_WALLET_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function clearUnmigratedGuestWallet(storage?: StorageLike | null): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return;
  try {
    if (typeof store.removeItem === 'function') {
      store.removeItem(UNMIGRATED_GUEST_WALLET_KEY);
    } else {
      store.setItem(UNMIGRATED_GUEST_WALLET_KEY, '');
    }
  } catch {
    // Ignore storage errors
  }
}
