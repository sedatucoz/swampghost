import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_ORDER,
  type DifficultyId,
  getDifficultyMultiplier,
  getDifficultyProfile,
  normalizeActiveDifficultyId,
  resolveDifficultyId,
} from '../game/difficulty';
import {
  createEmptyNewGhostCounts,
  type NewGhostCatchCounts,
} from '../game/rewards';
import type { RunSummary } from '../game/types';
import {
  buildDefaultUsername,
  normalizeUsernameKey,
  validateUsername,
} from '../game/username';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  clearUnmigratedGuestWallet,
  enqueuePendingScore,
  type PendingScoreRecord,
  readPendingQueue,
  readUnmigratedGuestWallet,
  removePendingScore,
} from './offlineQueue';

const SELECTED_DIFFICULTY_KEY = 'swamp_ghost_selected_difficulty_v1';
const LOCAL_PROFILE_KEY = 'swamp_ghost_local_profile_v1';

export interface PlayerProfileData {
  uid: string;
  username: string;
  usernameLower: string;
  totalGames: number;
  bestScore: number;
  bestLevel: number;
  bestCombo: number;
  bestVeryEasy: number;
  bestEasy: number;
  bestNormal: number;
  bestHard: number;
  bestMaster: number;
  totalXp: number;
  totalCoins: number;
  extraLives: number;
  totalLivesCollected: number;
  caughtGiant: number;
  caughtScary: number;
  caughtScholar: number;
  caughtFiery: number;
  caughtPrankster: number;
  caughtWealthy: number;
  walletMigrated: boolean;
  isGuest: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  sessionId: string;
  uid: string;
  username: string;
  difficulty: DifficultyId;
  multiplier: number;
  score: number;
  levelReached: number;
  maxCombo: number;
  caughtCount: number;
  durationSec: number;
  createdAtIso: string;
}

export interface LeaderboardResult {
  difficulty: DifficultyId;
  entries: LeaderboardEntry[];
  playerRank: number | null;
  playerBestScore: number;
  totalEntries: number;
  offline: boolean;
  error?: string;
}

export interface ActiveRunSession {
  sessionId: string;
  difficulty: DifficultyId;
  multiplier: number;
  sessionToken?: string;
  offlineQueued: boolean;
}

export type ScoreSubmitStatus =
  | 'idle'
  | 'submitting'
  | 'saved'
  | 'offline_queued'
  | 'guest_local'
  | 'rejected'
  | 'error';

export interface ScoreSubmitFeedback {
  status: ScoreSubmitStatus;
  message: string;
  rank: number | null;
  sessionId?: string;
  pendingCount: number;
}

export function getExplicitStoredDifficulty(): DifficultyId | null {
  try {
    const raw = window.localStorage.getItem(SELECTED_DIFFICULTY_KEY);
    if (!raw) return null;
    return normalizeActiveDifficultyId(raw);
  } catch {
    return null;
  }
}

export function getStoredDifficulty(): DifficultyId {
  return getExplicitStoredDifficulty() ?? DEFAULT_DIFFICULTY;
}

export function setStoredDifficulty(difficulty: DifficultyId): void {
  try {
    window.localStorage.setItem(SELECTED_DIFFICULTY_KEY, normalizeActiveDifficultyId(difficulty));
  } catch {
    // Ignore storage errors
  }
}

export function createEmptyProfile(
  uid: string,
  username: string,
  isGuest: boolean
): PlayerProfileData {
  const safeName = username.trim().slice(0, 20) || buildDefaultUsername();
  return {
    uid,
    username: safeName,
    usernameLower: normalizeUsernameKey(safeName) || 'avci_001',
    totalGames: 0,
    bestScore: 0,
    bestLevel: 0,
    bestCombo: 0,
    bestVeryEasy: 0,
    bestEasy: 0,
    bestNormal: 0,
    bestHard: 0,
    bestMaster: 0,
    totalXp: 0,
    totalCoins: 0,
    extraLives: 0,
    totalLivesCollected: 0,
    caughtGiant: 0,
    caughtScary: 0,
    caughtScholar: 0,
    caughtFiery: 0,
    caughtPrankster: 0,
    caughtWealthy: 0,
    walletMigrated: false,
    isGuest,
  };
}

export function readLocalGuestProfile(): PlayerProfileData {
  try {
    const raw = window.localStorage.getItem(LOCAL_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerProfileData>;
      if (parsed && typeof parsed.username === 'string' && parsed.username.length >= 3) {
        return {
          uid: typeof parsed.uid === 'string' ? parsed.uid : 'local_guest',
          username: parsed.username,
          usernameLower: normalizeUsernameKey(parsed.username),
          totalGames: Math.max(0, Math.floor(Number(parsed.totalGames) || 0)),
          bestScore: Math.max(0, Math.floor(Number(parsed.bestScore) || 0)),
          bestLevel: Math.max(0, Math.floor(Number(parsed.bestLevel) || 0)),
          bestCombo: Math.max(0, Math.floor(Number(parsed.bestCombo) || 0)),
          bestVeryEasy: Math.max(0, Math.floor(Number(parsed.bestVeryEasy) || 0)),
          bestEasy: Math.max(0, Math.floor(Number(parsed.bestEasy) || 0)),
          bestNormal: Math.max(0, Math.floor(Number(parsed.bestNormal) || 0)),
          bestHard: Math.max(0, Math.floor(Number(parsed.bestHard) || 0)),
          bestMaster: Math.max(0, Math.floor(Number(parsed.bestMaster) || 0)),
          totalXp: Math.max(0, Math.floor(Number(parsed.totalXp) || 0)),
          totalCoins: Math.max(0, Math.floor(Number(parsed.totalCoins) || 0)),
          extraLives: Math.max(0, Math.floor(Number(parsed.extraLives) || 0)),
          totalLivesCollected: Math.max(0, Math.floor(Number(parsed.totalLivesCollected) || 0)),
          caughtGiant: Math.max(0, Math.floor(Number(parsed.caughtGiant) || 0)),
          caughtScary: Math.max(0, Math.floor(Number(parsed.caughtScary) || 0)),
          caughtScholar: Math.max(0, Math.floor(Number(parsed.caughtScholar) || 0)),
          caughtFiery: Math.max(0, Math.floor(Number(parsed.caughtFiery) || 0)),
          caughtPrankster: Math.max(0, Math.floor(Number(parsed.caughtPrankster) || 0)),
          caughtWealthy: Math.max(0, Math.floor(Number(parsed.caughtWealthy) || 0)),
          walletMigrated: Boolean(parsed.walletMigrated),
          isGuest: true,
        };
      }
    }
  } catch {
    // Fallback to fresh local guest profile
  }
  const fresh = createEmptyProfile('local_guest', buildDefaultUsername(), true);
  writeLocalGuestProfile(fresh);
  return fresh;
}

export function writeLocalGuestProfile(profile: PlayerProfileData): void {
  try {
    window.localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify({ ...profile, isGuest: true }));
  } catch {
    // Ignore storage quota errors
  }
}

export function getBestScoreForDifficulty(
  profile: PlayerProfileData,
  difficulty: DifficultyId
): number {
  const field = getDifficultyProfile(difficulty).profileBestField;
  return profile[field] ?? 0;
}

export function applyRunToProfile(
  profile: PlayerProfileData,
  summary: Pick<
    RunSummary,
    'difficulty' | 'score' | 'levelReached' | 'maxCombo'
  > & {
    earnedXp?: number;
    earnedCoins?: number;
    earnedLives?: number;
    newGhostCounts?: Partial<NewGhostCatchCounts>;
  }
): PlayerProfileData {
  const field = getDifficultyProfile(summary.difficulty).profileBestField;
  const counts = summary.newGhostCounts ?? createEmptyNewGhostCounts();
  const gainedLives = Math.max(0, Math.floor(summary.earnedLives ?? 0));
  const next: PlayerProfileData = {
    ...profile,
    totalGames: profile.totalGames + 1,
    bestScore: Math.max(profile.bestScore, summary.score),
    bestLevel: Math.max(profile.bestLevel, summary.levelReached),
    bestCombo: Math.max(profile.bestCombo, summary.maxCombo),
    [field]: Math.max(profile[field], summary.score),
    totalXp: profile.totalXp + Math.max(0, Math.floor(summary.earnedXp ?? 0)),
    totalCoins: profile.totalCoins + Math.max(0, Math.floor(summary.earnedCoins ?? 0)),
    extraLives: profile.extraLives + gainedLives,
    totalLivesCollected: profile.totalLivesCollected + gainedLives,
    caughtGiant: profile.caughtGiant + Math.max(0, Math.floor(counts.giant ?? 0)),
    caughtScary: profile.caughtScary + Math.max(0, Math.floor(counts.scary ?? 0)),
    caughtScholar: profile.caughtScholar + Math.max(0, Math.floor(counts.scholar ?? 0)),
    caughtFiery: profile.caughtFiery + Math.max(0, Math.floor(counts.fiery ?? 0)),
    caughtPrankster: profile.caughtPrankster + Math.max(0, Math.floor(counts.prankster ?? 0)),
    caughtWealthy: profile.caughtWealthy + Math.max(0, Math.floor(counts.wealthy ?? 0)),
  };
  return next;
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutPlayer(): Promise<void> {
  await signOut(auth);
}

/**
 * Fetches or atomically registers the authenticated player's Firestore profile
 * along with a guaranteed-unique username lock under /usernames/{usernameLower}.
 */
export async function ensureOnlinePlayerProfile(
  user: User,
  guestFallback?: PlayerProfileData
): Promise<PlayerProfileData> {
  const playerRef = doc(db, 'players', user.uid);
  let snap;
  try {
    snap = await getDoc(playerRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `players/${user.uid}`);
  }

  if (snap.exists()) {
    const data = snap.data();
    return {
      uid: user.uid,
      username: String(data.username || buildDefaultUsername(user.displayName, user.uid)),
      usernameLower: String(data.usernameLower || ''),
      totalGames: Math.max(0, Math.floor(Number(data.totalGames) || 0)),
      bestScore: Math.max(0, Math.floor(Number(data.bestScore) || 0)),
      bestLevel: Math.max(0, Math.floor(Number(data.bestLevel) || 0)),
      bestCombo: Math.max(0, Math.floor(Number(data.bestCombo) || 0)),
      bestVeryEasy: Math.max(0, Math.floor(Number(data.bestVeryEasy) || 0)),
      bestEasy: Math.max(0, Math.floor(Number(data.bestEasy) || 0)),
      bestNormal: Math.max(0, Math.floor(Number(data.bestNormal) || 0)),
      bestHard: Math.max(0, Math.floor(Number(data.bestHard) || 0)),
      bestMaster: Math.max(0, Math.floor(Number(data.bestMaster) || 0)),
      totalXp: Math.max(0, Math.floor(Number(data.totalXp) || 0)),
      totalCoins: Math.max(0, Math.floor(Number(data.totalCoins) || 0)),
      extraLives: Math.max(0, Math.floor(Number(data.extraLives) || 0)),
      totalLivesCollected: Math.max(0, Math.floor(Number(data.totalLivesCollected) || 0)),
      caughtGiant: Math.max(0, Math.floor(Number(data.caughtGiant) || 0)),
      caughtScary: Math.max(0, Math.floor(Number(data.caughtScary) || 0)),
      caughtScholar: Math.max(0, Math.floor(Number(data.caughtScholar) || 0)),
      caughtFiery: Math.max(0, Math.floor(Number(data.caughtFiery) || 0)),
      caughtPrankster: Math.max(0, Math.floor(Number(data.caughtPrankster) || 0)),
      caughtWealthy: Math.max(0, Math.floor(Number(data.caughtWealthy) || 0)),
      walletMigrated: Boolean(data.walletMigrated),
      isGuest: false,
    };
  }

  // Pick an available unique username
  const candidates = [
    guestFallback?.username,
    user.displayName ? buildDefaultUsername(user.displayName, user.uid.slice(0, 4)) : null,
    buildDefaultUsername('Avci', user.uid.slice(0, 4)),
    buildDefaultUsername('Avci', Math.random().toString(36).slice(2, 6)),
  ].filter((c): c is string => Boolean(c));

  let chosenName = buildDefaultUsername('Avci', Math.random().toString(36).slice(2, 6));
  let chosenKey = normalizeUsernameKey(chosenName);

  for (const cand of candidates) {
    const check = validateUsername(cand);
    if (!check.valid) continue;
    try {
      const unameSnap = await getDoc(doc(db, 'usernames', check.normalizedKey));
      if (!unameSnap.exists()) {
        chosenName = check.displayName;
        chosenKey = check.normalizedKey;
        break;
      }
    } catch {
      // Try next candidate
    }
  }

  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(doc(db, 'usernames', chosenKey), {
    uid: user.uid,
    username: chosenName,
    createdAt: now,
  });

  batch.set(playerRef, {
    uid: user.uid,
    username: chosenName,
    usernameLower: chosenKey,
    totalGames: 0,
    bestScore: 0,
    bestLevel: 0,
    bestCombo: 0,
    bestVeryEasy: 0,
    bestEasy: 0,
    bestNormal: 0,
    bestHard: 0,
    bestMaster: 0,
    totalXp: 0,
    totalCoins: 0,
    extraLives: 0,
    totalLivesCollected: 0,
    caughtGiant: 0,
    caughtScary: 0,
    caughtScholar: 0,
    caughtFiery: 0,
    caughtPrankster: 0,
    caughtWealthy: 0,
    walletMigrated: false,
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `players/${user.uid}`);
  }

  return createEmptyProfile(user.uid, chosenName, false);
}

/**
 * Controlled one-time guest->Google wallet migration for any overflow/unqueued
 * local guest rewards. Validated via /api/rewards/validate-migration and guarded
 * by Firestore's terminal walletMigrated lock so XP & Coins can never duplicate.
 */
export async function migrateGuestWalletIfNeeded(
  user: User | null,
  profile: PlayerProfileData
): Promise<PlayerProfileData> {
  if (!user || profile.isGuest || profile.walletMigrated) {
    return profile;
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return profile;
  }

  const unmigrated = readUnmigratedGuestWallet();
  if (!unmigrated) {
    return profile;
  }

  try {
    const res = await fetch('/api/rewards/validate-migration', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(unmigrated),
    });
    const data = await res.json();
    if (!res.ok || !data.ok || !data.validated) {
      if (res.status === 409) {
        clearUnmigratedGuestWallet();
      }
      return profile;
    }

    const v = data.validated as {
      xpDelta: number;
      coinsDelta: number;
      livesDelta?: number;
      newGhostCounts: NewGhostCatchCounts;
    };
    const safeLivesDelta = Math.max(0, Math.floor(v.livesDelta ?? 0));

    const nextProfile: PlayerProfileData = {
      ...profile,
      totalXp: profile.totalXp + v.xpDelta,
      totalCoins: profile.totalCoins + v.coinsDelta,
      extraLives: profile.extraLives + safeLivesDelta,
      totalLivesCollected: profile.totalLivesCollected + safeLivesDelta,
      caughtGiant: profile.caughtGiant + v.newGhostCounts.giant,
      caughtScary: profile.caughtScary + v.newGhostCounts.scary,
      caughtScholar: profile.caughtScholar + v.newGhostCounts.scholar,
      caughtFiery: profile.caughtFiery + v.newGhostCounts.fiery,
      caughtPrankster: profile.caughtPrankster + v.newGhostCounts.prankster,
      caughtWealthy: profile.caughtWealthy + v.newGhostCounts.wealthy,
      walletMigrated: true,
    };

    const batch = writeBatch(db);
    batch.update(doc(db, 'players', user.uid), {
      totalXp: nextProfile.totalXp,
      totalCoins: nextProfile.totalCoins,
      extraLives: nextProfile.extraLives,
      totalLivesCollected: nextProfile.totalLivesCollected,
      caughtGiant: nextProfile.caughtGiant,
      caughtScary: nextProfile.caughtScary,
      caughtScholar: nextProfile.caughtScholar,
      caughtFiery: nextProfile.caughtFiery,
      caughtPrankster: nextProfile.caughtPrankster,
      caughtWealthy: nextProfile.caughtWealthy,
      walletMigrated: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    clearUnmigratedGuestWallet();
    return nextProfile;
  } catch {
    return profile;
  }
}

/**
 * Validates a completed rewarded ad revive with the backend (/api/session/revive)
 * to guarantee max 1 rewarded revive per active session and zero rewards on incomplete ads.
 */
export async function requestServerReviveApproval(
  session: ActiveRunSession | null,
  reviveAttemptId: string,
  adCompleted: boolean
): Promise<{ ok: boolean; error?: string }> {
  if (!adCompleted) {
    return { ok: false, error: 'Reklam tamamlanmadığı için ekstra can verilmedi.' };
  }
  if (!session || session.offlineQueued || !session.sessionToken) {
    // Offline session cannot contact /api/session/revive; client enforces max-1 per session
    return { ok: true };
  }
  try {
    const res = await fetch('/api/session/revive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: session.sessionId,
        sessionToken: session.sessionToken,
        reviveAttemptId,
        adCompleted: true,
        provider: 'adsense_h5',
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Canlandırma doğrulaması başarısız.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Sunucuya ulaşılamadı. Ekstra can doğrulanamadı.' };
  }
}

/**
 * Spends 1 permanently collected extra life from the player's profile (local guest or Firestore).
 */
export async function spendPermanentExtraLife(
  user: User | null,
  profile: PlayerProfileData
): Promise<{ ok: boolean; updatedProfile: PlayerProfileData; error?: string }> {
  if (profile.extraLives <= 0) {
    return { ok: false, updatedProfile: profile, error: 'Kullanılabilir ekstra canın yok.' };
  }
  const updatedProfile: PlayerProfileData = {
    ...profile,
    extraLives: Math.max(0, profile.extraLives - 1),
  };
  if (!user || profile.isGuest) {
    writeLocalGuestProfile(updatedProfile);
    return { ok: true, updatedProfile };
  }
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'players', user.uid), {
      extraLives: updatedProfile.extraLives,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { ok: true, updatedProfile };
  } catch {
    return {
      ok: false,
      updatedProfile: profile,
      error: 'Ekstra can güncellenirken bağlantı hatası oluştu.',
    };
  }
}

/**
 * Updates username with profanity/charset validation, global uniqueness check,
 * atomic reservation swap, and historical score username synchronization across all 5 leaderboards.
 */
export async function updatePlayerUsername(
  user: User | null,
  currentProfile: PlayerProfileData,
  rawName: string
): Promise<{ ok: boolean; profile?: PlayerProfileData; error?: string }> {
  const check = validateUsername(rawName);
  if (!check.valid) {
    return { ok: false, error: check.error || 'Geçersiz kullanıcı adı.' };
  }

  if (!user || currentProfile.isGuest) {
    const updated: PlayerProfileData = {
      ...currentProfile,
      username: check.displayName,
      usernameLower: check.normalizedKey,
    };
    writeLocalGuestProfile(updated);
    return { ok: true, profile: updated };
  }

  if (
    check.displayName === currentProfile.username &&
    check.normalizedKey === currentProfile.usernameLower
  ) {
    return { ok: true, profile: currentProfile };
  }

  const keyChanged = check.normalizedKey !== currentProfile.usernameLower;
  if (keyChanged) {
    try {
      const existingClaim = await getDoc(doc(db, 'usernames', check.normalizedKey));
      if (existingClaim.exists() && existingClaim.data().uid !== user.uid) {
        return { ok: false, error: 'Bu kullanıcı adı başka bir oyuncu tarafından alınmış.' };
      }
    } catch {
      return { ok: false, error: 'Kullanıcı adı kontrol edilirken bağlantı hatası oluştu.' };
    }
  }

  const batch = writeBatch(db);
  const now = serverTimestamp();

  if (keyChanged) {
    batch.set(doc(db, 'usernames', check.normalizedKey), {
      uid: user.uid,
      username: check.displayName,
      createdAt: now,
    });
    if (currentProfile.usernameLower) {
      batch.delete(doc(db, 'usernames', currentProfile.usernameLower));
    }
  }

  batch.update(doc(db, 'players', user.uid), {
    username: check.displayName,
    usernameLower: check.normalizedKey,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (msg.includes('permission') || msg.includes('already')) {
      return { ok: false, error: 'Bu kullanıcı adı kullanılamıyor veya alınmış.' };
    }
    return { ok: false, error: 'Kullanıcı adı güncellenemedi. Lütfen tekrar dene.' };
  }

  // Synchronize player's historical score records across all 5 difficulty leaderboards
  for (const diff of DIFFICULTY_ORDER) {
    const colName = getDifficultyProfile(diff).collectionName;
    try {
      const q = query(collection(db, colName), where('uid', '==', user.uid));
      const snap = await getDocs(q);
      if (snap.empty) continue;

      const syncBatch = writeBatch(db);
      let count = 0;
      snap.forEach((docSnap) => {
        if (count < 400) {
          syncBatch.update(docSnap.ref, {
            username: check.displayName,
            updatedAt: serverTimestamp(),
          });
          count++;
        }
      });
      if (count > 0) {
        await syncBatch.commit();
      }
    } catch {
      // Non-blocking best-effort historical sync
    }
  }

  return {
    ok: true,
    profile: {
      ...currentProfile,
      username: check.displayName,
      usernameLower: check.normalizedKey,
    },
  };
}

/**
 * Initiates a signed server-side game session on /api/session/start.
 * Falls back cleanly to a local offline session ID if offline.
 */
export async function startRunSession(difficulty: DifficultyId): Promise<ActiveRunSession> {
  const safeDiff = resolveDifficultyId(difficulty);
  const multiplier = getDifficultyMultiplier(safeDiff);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      sessionId: `offline_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      difficulty: safeDiff,
      multiplier,
      offlineQueued: true,
    };
  }

  try {
    const res = await fetch('/api/session/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ difficulty: safeDiff }),
    });
    if (!res.ok) {
      throw new Error(`Session start HTTP ${res.status}`);
    }
    const data = await res.json();
    if (data.ok && typeof data.sessionId === 'string') {
      return {
        sessionId: data.sessionId,
        difficulty: safeDiff,
        multiplier,
        sessionToken: data.sessionToken,
        offlineQueued: false,
      };
    }
  } catch {
    // Graceful offline fallback
  }

  return {
    sessionId: `offline_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    difficulty: safeDiff,
    multiplier,
    offlineQueued: true,
  };
}

async function computePlayerRankForScore(
  difficulty: DifficultyId,
  score: number
): Promise<number | null> {
  try {
    const colName = getDifficultyProfile(difficulty).collectionName;
    const higherQuery = query(collection(db, colName), where('score', '>', Math.max(0, score)));
    const countSnap = await getCountFromServer(higherQuery);
    return countSnap.data().count + 1;
  } catch {
    return null;
  }
}

async function validateAndCommitOnlineScore(
  record: PendingScoreRecord,
  user: User,
  profile: PlayerProfileData
): Promise<
  | { ok: true; rank: number | null; updatedProfile: PlayerProfileData }
  | { ok: false; retryable: boolean; error: string }
> {
  let validateData: {
    ok: boolean;
    code?: string;
    error?: string;
    validated?: {
      sessionId: string;
      difficulty: DifficultyId;
      multiplier: number;
      score: number;
      levelReached: number;
      maxCombo: number;
      caughtCount: number;
      durationSec: number;
      earnedXp: number;
      earnedCoins: number;
      earnedLives?: number;
      goldDropsCollected?: number;
      goldDropCoins?: number;
      newGhostCounts: NewGhostCatchCounts;
      serverReceipt: string;
    };
  };

  try {
    const res = await fetch('/api/session/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: record.sessionId,
        sessionToken: record.sessionToken,
        difficulty: record.difficulty,
        score: record.score,
        levelReached: record.levelReached,
        maxCombo: record.maxCombo,
        caughtCount: record.caughtCount,
        durationSec: record.durationSec,
        earnedXp: record.earnedXp,
        earnedCoins: record.earnedCoins,
        earnedLives: record.earnedLives,
        goldDropsCollected: record.goldDropsCollected,
        goldDropCoins: record.goldDropCoins,
        newGhostCounts: record.newGhostCounts,
        offlineQueued: record.offlineQueued,
      }),
    });
    validateData = await res.json();
    if (!res.ok || !validateData.ok || !validateData.validated) {
      return {
        ok: false,
        retryable: res.status >= 500,
        error: validateData.error || 'Skor doğrulaması reddedildi.',
      };
    }
  } catch {
    return {
      ok: false,
      retryable: true,
      error: 'Doğrulama sunucusuna ulaşılamadı.',
    };
  }

  const v = validateData.validated;
  const diffProfile = getDifficultyProfile(v.difficulty);
  const updatedProfile = applyRunToProfile(profile, {
    difficulty: v.difficulty,
    score: v.score,
    levelReached: v.levelReached,
    maxCombo: v.maxCombo,
    earnedXp: v.earnedXp,
    earnedCoins: v.earnedCoins,
    earnedLives: v.earnedLives ?? 0,
    newGhostCounts: v.newGhostCounts,
  });

  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(doc(db, diffProfile.collectionName, v.sessionId), {
    sessionId: v.sessionId,
    uid: user.uid,
    username: profile.username,
    difficulty: v.difficulty,
    multiplier: v.multiplier,
    score: v.score,
    levelReached: v.levelReached,
    maxCombo: v.maxCombo,
    caughtCount: v.caughtCount,
    durationSec: v.durationSec,
    serverReceipt: v.serverReceipt,
    createdAt: now,
    updatedAt: now,
  });

  batch.update(doc(db, 'players', user.uid), {
    totalGames: updatedProfile.totalGames,
    bestScore: updatedProfile.bestScore,
    bestLevel: updatedProfile.bestLevel,
    bestCombo: updatedProfile.bestCombo,
    bestVeryEasy: updatedProfile.bestVeryEasy,
    bestEasy: updatedProfile.bestEasy,
    bestNormal: updatedProfile.bestNormal,
    bestHard: updatedProfile.bestHard,
    bestMaster: updatedProfile.bestMaster,
    totalXp: updatedProfile.totalXp,
    totalCoins: updatedProfile.totalCoins,
    extraLives: updatedProfile.extraLives,
    totalLivesCollected: updatedProfile.totalLivesCollected,
    caughtGiant: updatedProfile.caughtGiant,
    caughtScary: updatedProfile.caughtScary,
    caughtScholar: updatedProfile.caughtScholar,
    caughtFiery: updatedProfile.caughtFiery,
    caughtPrankster: updatedProfile.caughtPrankster,
    caughtWealthy: updatedProfile.caughtWealthy,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    const isOfflineErr =
      msg.includes('offline') ||
      msg.includes('unavailable') ||
      (typeof navigator !== 'undefined' && !navigator.onLine);
    return {
      ok: false,
      retryable: isOfflineErr,
      error: isOfflineErr
        ? 'Bağlantı kesildi. Skor yerel kuyruğa alındı.'
        : 'Skor veritabanına yazılamadı.',
    };
  }

  const rank = await computePlayerRankForScore(v.difficulty, v.score);
  return { ok: true, rank, updatedProfile };
}

/**
 * Validates and submits a completed run (score + independent XP, Coins & special ghost counts)
 * to the online leaderboard and player profile.
 */
export async function submitCompletedRun(
  summary: RunSummary,
  session: ActiveRunSession | null,
  user: User | null,
  profile: PlayerProfileData
): Promise<{ feedback: ScoreSubmitFeedback; updatedProfile: PlayerProfileData }> {
  const sessionId =
    session?.sessionId || `offline_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const safeNewGhostCounts: NewGhostCatchCounts = {
    giant: Math.max(0, Math.floor(summary.newGhostCounts?.giant ?? 0)),
    scary: Math.max(0, Math.floor(summary.newGhostCounts?.scary ?? 0)),
    scholar: Math.max(0, Math.floor(summary.newGhostCounts?.scholar ?? 0)),
    fiery: Math.max(0, Math.floor(summary.newGhostCounts?.fiery ?? 0)),
    prankster: Math.max(0, Math.floor(summary.newGhostCounts?.prankster ?? 0)),
    wealthy: Math.max(0, Math.floor(summary.newGhostCounts?.wealthy ?? 0)),
  };

  const record: PendingScoreRecord = {
    sessionId,
    sessionToken: session?.sessionToken,
    difficulty: summary.difficulty,
    multiplier: summary.difficultyMultiplier,
    score: Math.max(0, Math.round(summary.score)),
    levelReached: Math.max(1, Math.floor(summary.levelReached)),
    maxCombo: Math.max(0, Math.floor(summary.maxCombo)),
    caughtCount: Math.max(0, Math.floor(summary.caughtCount)),
    durationSec: Math.max(1, Math.floor(summary.durationSec)),
    earnedXp: Math.max(0, Math.floor(summary.earnedXp ?? 0)),
    earnedCoins: Math.max(0, Math.floor(summary.earnedCoins ?? 0)),
    earnedLives: Math.max(0, Math.floor(summary.earnedLives ?? 0)),
    goldDropsCollected: Math.max(0, Math.floor(summary.goldDropsCollected ?? 0)),
    goldDropCoins: Math.max(0, Math.floor(summary.goldDropCoins ?? 0)),
    newGhostCounts: safeNewGhostCounts,
    createdAtMs: Date.now(),
    offlineQueued: Boolean(session?.offlineQueued),
  };

  // Guest mode: persist local profile (including XP, Coins, Lives & collection) and queue run once by sessionId
  if (!user || profile.isGuest) {
    const updatedGuest = applyRunToProfile(profile, {
      difficulty: summary.difficulty,
      score: record.score,
      levelReached: record.levelReached,
      maxCombo: record.maxCombo,
      earnedXp: record.earnedXp,
      earnedCoins: record.earnedCoins,
      earnedLives: record.earnedLives,
      newGhostCounts: safeNewGhostCounts,
    });
    writeLocalGuestProfile(updatedGuest);
    const pending =
      record.score > 0 ||
      record.earnedXp > 0 ||
      record.earnedCoins > 0 ||
      record.earnedLives > 0
        ? enqueuePendingScore({ ...record, offlineQueued: true })
        : readPendingQueue();
    return {
      updatedProfile: updatedGuest,
      feedback: {
        status: 'guest_local',
        message:
          'Skorun, XP, Coin ve Canların yerel olarak kaydedildi. Online sıralamaya göndermek için Google ile giriş yap.',
        rank: null,
        sessionId,
        pendingCount: pending.length,
      },
    };
  }

  // Offline handling: explicit notice + safe local queue
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const pending = enqueuePendingScore({ ...record, offlineQueued: true });
    return {
      updatedProfile: applyRunToProfile(profile, {
        difficulty: summary.difficulty,
        score: record.score,
        levelReached: record.levelReached,
        maxCombo: record.maxCombo,
        earnedXp: record.earnedXp,
        earnedCoins: record.earnedCoins,
        earnedLives: record.earnedLives,
        newGhostCounts: safeNewGhostCounts,
      }),
      feedback: {
        status: 'offline_queued',
        message:
          'İnternet bağlantısı yok. Skor ve ödüllerin yerel olarak saklandı, bağlantı kurulduğunda otomatik gönderilecek.',
        rank: null,
        sessionId,
        pendingCount: pending.length,
      },
    };
  }

  const result = await validateAndCommitOnlineScore(record, user, profile);
  if (result.ok) {
    const remaining = removePendingScore(record.sessionId);
    return {
      updatedProfile: result.updatedProfile,
      feedback: {
        status: 'saved',
        message: 'Skor, XP ve Coinlerin doğrulandı ve kalıcı olarak kaydedildi.',
        rank: result.rank,
        sessionId: record.sessionId,
        pendingCount: remaining.length,
      },
    };
  }

  if (result.retryable) {
    const pending = enqueuePendingScore({ ...record, offlineQueued: true });
    return {
      updatedProfile: applyRunToProfile(profile, {
        difficulty: summary.difficulty,
        score: record.score,
        levelReached: record.levelReached,
        maxCombo: record.maxCombo,
        earnedXp: record.earnedXp,
        earnedCoins: record.earnedCoins,
        earnedLives: record.earnedLives,
        newGhostCounts: safeNewGhostCounts,
      }),
      feedback: {
        status: 'offline_queued',
        message:
          'Sunucuya ulaşılamadı. Skor ve ödüllerin yerel olarak saklandı, bağlantı geldiğinde gönderilecek.',
        rank: null,
        sessionId: record.sessionId,
        pendingCount: pending.length,
      },
    };
  }

  return {
    updatedProfile: profile,
    feedback: {
      status: 'rejected',
      message: result.error,
      rank: null,
      sessionId: record.sessionId,
      pendingCount: readPendingQueue().length,
    },
  };
}

/**
 * Attempts to flush any locally queued offline scores once the player is signed in and online.
 */
export async function flushPendingOfflineScores(
  user: User | null,
  profile: PlayerProfileData
): Promise<{ flushed: number; remaining: number; updatedProfile: PlayerProfileData }> {
  if (!user || profile.isGuest) {
    return { flushed: 0, remaining: readPendingQueue().length, updatedProfile: profile };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { flushed: 0, remaining: readPendingQueue().length, updatedProfile: profile };
  }

  const queue = readPendingQueue();
  if (queue.length === 0) {
    return { flushed: 0, remaining: 0, updatedProfile: profile };
  }

  let currentProfile = profile;
  let flushed = 0;

  for (const item of queue) {
    const res = await validateAndCommitOnlineScore(
      { ...item, offlineQueued: true },
      user,
      currentProfile
    );
    if (res.ok) {
      currentProfile = res.updatedProfile;
      removePendingScore(item.sessionId);
      flushed += 1;
    } else if (!res.retryable) {
      removePendingScore(item.sessionId);
    } else {
      break;
    }
  }

  return {
    flushed,
    remaining: readPendingQueue().length,
    updatedProfile: currentProfile,
  };
}

function formatDocDateIso(raw: unknown): string {
  if (raw instanceof Timestamp) {
    return raw.toDate().toISOString();
  }
  if (raw && typeof (raw as { toDate?: () => Date }).toDate === 'function') {
    return (raw as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

/**
 * Queries real Cloud Firestore leaderboard records strictly for the selected difficulty
 * (Top 100 ordered by score descending, ZERO mock/fake data) plus exact player rank even outside Top 100.
 */
export async function fetchDifficultyLeaderboard(
  difficulty: DifficultyId,
  currentUid: string | null,
  playerBestScoreForDifficulty: number
): Promise<LeaderboardResult> {
  const safeDiff = resolveDifficultyId(difficulty);
  const diffProfile = getDifficultyProfile(safeDiff);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      difficulty: safeDiff,
      entries: [],
      playerRank: null,
      playerBestScore: playerBestScoreForDifficulty,
      totalEntries: 0,
      offline: true,
      error: 'İnternet bağlantısı yok. Online sıralama yüklenemedi.',
    };
  }

  const colRef = collection(db, diffProfile.collectionName);
  try {
    const topQuery = query(
      colRef,
      where('score', '>=', 0),
      orderBy('score', 'desc'),
      limit(100)
    );
    const snap = await getDocs(topQuery);
    const entries: LeaderboardEntry[] = [];
    let rankCounter = 1;
    let playerRank: number | null = null;
    let bestObservedForPlayer = playerBestScoreForDifficulty;

    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const entry: LeaderboardEntry = {
        rank: rankCounter,
        sessionId: String(d.sessionId || docSnap.id),
        uid: String(d.uid || ''),
        username: String(d.username || 'Oyuncu'),
        difficulty: safeDiff,
        multiplier: Number(d.multiplier) || diffProfile.multiplier,
        score: Number(d.score) || 0,
        levelReached: Number(d.levelReached) || 1,
        maxCombo: Number(d.maxCombo) || 0,
        caughtCount: Number(d.caughtCount) || 0,
        durationSec: Number(d.durationSec) || 1,
        createdAtIso: formatDocDateIso(d.createdAt),
      };
      if (currentUid && entry.uid === currentUid && playerRank === null) {
        playerRank = rankCounter;
        bestObservedForPlayer = Math.max(bestObservedForPlayer, entry.score);
      }
      entries.push(entry);
      rankCounter += 1;
    });

    if (currentUid && playerRank === null && bestObservedForPlayer > 0) {
      playerRank = await computePlayerRankForScore(safeDiff, bestObservedForPlayer);
    }

    let totalEntries = entries.length;
    if (entries.length >= 100) {
      try {
        const totalSnap = await getCountFromServer(query(colRef, where('score', '>=', 0)));
        totalEntries = totalSnap.data().count;
      } catch {
        totalEntries = entries.length;
      }
    }

    return {
      difficulty: safeDiff,
      entries,
      playerRank,
      playerBestScore: bestObservedForPlayer,
      totalEntries,
      offline: false,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const isOffline = msg.includes('offline') || msg.includes('unavailable');
    return {
      difficulty: safeDiff,
      entries: [],
      playerRank: null,
      playerBestScore: playerBestScoreForDifficulty,
      totalEntries: 0,
      offline: isOffline,
      error: isOffline
        ? 'İnternet bağlantısı yok. Online sıralama yüklenemedi.'
        : 'Sıralama verileri alınırken bir hata oluştu.',
    };
  }
}
