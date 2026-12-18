import crypto from 'node:crypto';
import {
  type DifficultyId,
  getDifficultyMultiplier,
  isValidDifficultyId,
} from '../game/difficulty.ts';
import {
  computeExpectedRunXp,
  computeRunXpBounds,
  createEmptyNewGhostCounts,
  NEW_GHOST_KINDS,
  NEW_GHOST_UNLOCK_LEVELS,
  type NewGhostCatchCounts,
  NORMAL_GHOST_XP,
  SCHOLAR_GHOST_XP,
  sumNewGhostCounts,
  WEALTHY_GHOST_COIN_MAX,
  WEALTHY_GHOST_COIN_MIN,
} from '../game/rewards.ts';

export interface ActiveScoreSession {
  sessionId: string;
  difficulty: DifficultyId;
  startedAtMs: number;
  used: boolean;
  reviveUsed: boolean;
  reviveAttemptIds: Set<string>;
}

export interface StartSessionResult {
  sessionId: string;
  difficulty: DifficultyId;
  multiplier: number;
  startedAtMs: number;
  sessionToken: string;
}

export interface ScoreSubmissionPayload {
  sessionId: string;
  sessionToken?: string;
  difficulty: DifficultyId;
  score: number;
  levelReached: number;
  maxCombo: number;
  caughtCount: number;
  missedCount?: number;
  durationSec: number;
  earnedXp?: number;
  earnedCoins?: number;
  earnedLives?: number;
  goldDropsCollected?: number;
  goldDropCoins?: number;
  newGhostCounts?: Partial<NewGhostCatchCounts>;
  offlineQueued?: boolean;
}

export interface ValidatedScorePayload {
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
  earnedLives: number;
  goldDropsCollected: number;
  goldDropCoins: number;
  newGhostCounts: NewGhostCatchCounts;
  serverReceipt: string;
}

export interface ValidationResult {
  ok: boolean;
  status: number;
  code?: string;
  error?: string;
  validated?: ValidatedScorePayload;
}

export interface ReviveRequestPayload {
  sessionId: string;
  sessionToken?: string;
  reviveAttemptId: string;
  adCompleted: boolean;
  provider?: string;
  offlineQueued?: boolean;
}

export interface ValidatedRevivePayload {
  sessionId: string;
  reviveAttemptId: string;
  livesGranted: 1;
  reviveReceipt: string;
}

export interface ReviveValidationResult {
  ok: boolean;
  status: number;
  code?: string;
  error?: string;
  validated?: ValidatedRevivePayload;
}

export interface WalletMigrationPayload {
  migrationId: string;
  xpDelta: number;
  coinsDelta: number;
  goldDropCoins?: number;
  livesDelta?: number;
  newGhostCounts: Partial<NewGhostCatchCounts>;
}

export interface ValidatedMigrationPayload {
  migrationId: string;
  xpDelta: number;
  coinsDelta: number;
  goldDropCoins: number;
  livesDelta: number;
  newGhostCounts: NewGhostCatchCounts;
  migrationReceipt: string;
}

export interface MigrationValidationResult {
  ok: boolean;
  status: number;
  code?: string;
  error?: string;
  validated?: ValidatedMigrationPayload;
}

const SESSION_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;
const MAX_SCORE = 5_000_000;
const MAX_LEVEL = 500;
const MAX_COMBO = 5_000;
const MAX_CAUGHT = 50_000;
const MAX_DURATION_SEC = 86_400;
const MAX_MIGRATION_XP = 10_000;
const MAX_MIGRATION_COINS = 2_500;
const MAX_MIGRATION_GHOST_KIND = 300;
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ACTIVE_SESSIONS = 10_000;

function parseNewGhostCounts(
  raw: unknown,
  maxPerKind: number
): { ok: true; counts: NewGhostCatchCounts } | { ok: false } {
  if (raw === undefined || raw === null) {
    return { ok: true, counts: createEmptyNewGhostCounts() };
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false };
  }
  const src = raw as Record<string, unknown>;
  const out = createEmptyNewGhostCounts();
  for (const kind of NEW_GHOST_KINDS) {
    const val = src[kind];
    if (val === undefined) {
      out[kind] = 0;
      continue;
    }
    const num = Number(val);
    if (!Number.isInteger(num) || num < 0 || num > maxPerKind) {
      return { ok: false };
    }
    out[kind] = num;
  }
  return { ok: true, counts: out };
}

/**
 * Pure server-side score, XP, coin & guest-wallet migration validation registry.
 * Verifies cryptographic HMAC session tokens, difficulty lock, unlock-level gating,
 * exact XP/coin formulas, realistic score/catch/duration bounds, and strict one-time
 * submission per sessionId or migrationId.
 */
export class ScoreSessionRegistry {
  private readonly secret: string;
  private readonly sessions = new Map<string, ActiveScoreSession>();
  private readonly submittedSessions = new Set<string>();
  private readonly usedMigrations = new Set<string>();

  constructor(secret?: string) {
    this.secret =
      secret && secret.length >= 16
        ? secret
        : crypto.randomBytes(32).toString('hex');
  }

  private sign(data: string): string {
    return crypto.createHmac('sha256', this.secret).update(data).digest('hex');
  }

  private verifySignature(data: string, providedHex: string): boolean {
    if (!/^[a-f0-9]{64}$/.test(providedHex)) return false;
    const expected = this.sign(data);
    try {
      return crypto.timingSafeEqual(
        Buffer.from(expected, 'hex'),
        Buffer.from(providedHex, 'hex')
      );
    } catch {
      return false;
    }
  }

  private pruneExpired(nowMs: number): void {
    if (this.sessions.size < 250) return;
    for (const [id, sess] of this.sessions) {
      if (nowMs - sess.startedAtMs > SESSION_TTL_MS) {
        this.sessions.delete(id);
      }
    }
    if (this.sessions.size > MAX_ACTIVE_SESSIONS) {
      const oldestKey = this.sessions.keys().next().value;
      if (oldestKey) this.sessions.delete(oldestKey);
    }
  }

  public startSession(
    rawDifficulty: unknown,
    nowMs = Date.now()
  ): { ok: true; session: StartSessionResult } | { ok: false; status: number; error: string } {
    if (!isValidDifficultyId(rawDifficulty)) {
      return { ok: false, status: 400, error: 'Geçersiz zorluk seviyesi.' };
    }
    this.pruneExpired(nowMs);

    const sessionId = `sg_${crypto.randomBytes(12).toString('hex')}`;
    const multiplier = getDifficultyMultiplier(rawDifficulty);
    const session: ActiveScoreSession = {
      sessionId,
      difficulty: rawDifficulty,
      startedAtMs: nowMs,
      used: false,
      reviveUsed: false,
      reviveAttemptIds: new Set<string>(),
    };
    this.sessions.set(sessionId, session);

    const tokenPayload = `${sessionId}|${rawDifficulty}|${nowMs}`;
    const sessionToken = this.sign(tokenPayload);

    return {
      ok: true,
      session: {
        sessionId,
        difficulty: rawDifficulty,
        multiplier,
        startedAtMs: nowMs,
        sessionToken,
      },
    };
  }

  /**
   * Validates a rewarded ad revive request for an active session.
   * Enforces:
   * - `adCompleted === true` (incomplete/dismissed/failed ads grant zero lives)
   * - Valid signed sessionToken for online sessions
   * - Strictly max 1 rewarded revive per game session (`session.reviveUsed`)
   * - Duplicate reviveAttemptId protection
   */
  public validateRevive(raw: unknown): ReviveValidationResult {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { ok: false, status: 400, code: 'INVALID_BODY', error: 'Geçersiz canlandırma isteği.' };
    }

    const input = raw as Partial<ReviveRequestPayload>;
    if (typeof input.sessionId !== 'string' || !SESSION_ID_REGEX.test(input.sessionId)) {
      return { ok: false, status: 400, code: 'INVALID_SESSION_ID', error: 'Geçersiz oturum kimliği.' };
    }
    if (
      typeof input.reviveAttemptId !== 'string' ||
      !SESSION_ID_REGEX.test(input.reviveAttemptId)
    ) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_REVIVE_ATTEMPT',
        error: 'Geçersiz reklam oturum kimliği.',
      };
    }
    if (input.adCompleted !== true) {
      return {
        ok: false,
        status: 400,
        code: 'AD_NOT_COMPLETED',
        error: 'Reklam tamamlanmadığı için ekstra can verilmedi.',
      };
    }

    if (this.submittedSessions.has(input.sessionId)) {
      return {
        ok: false,
        status: 409,
        code: 'SESSION_ALREADY_ENDED',
        error: 'Tamamlanmış bir oyun oturumu canlandırılamaz.',
      };
    }

    const storedSession = this.sessions.get(input.sessionId);
    if (!storedSession) {
      return {
        ok: false,
        status: 400,
        code: 'UNKNOWN_SESSION',
        error: 'Aktif oyun oturumu bulunamadı.',
      };
    }
    if (storedSession.used) {
      return {
        ok: false,
        status: 409,
        code: 'SESSION_ALREADY_ENDED',
        error: 'Bu oyun oturumu zaten sonlandırılmış.',
      };
    }
    const tokenPayload = `${storedSession.sessionId}|${storedSession.difficulty}|${storedSession.startedAtMs}`;
    if (
      typeof input.sessionToken !== 'string' ||
      !this.verifySignature(tokenPayload, input.sessionToken)
    ) {
      return {
        ok: false,
        status: 403,
        code: 'INVALID_SIGNATURE',
        error: 'Oturum imzası doğrulanamadı.',
      };
    }

    if (storedSession.reviveAttemptIds.has(input.reviveAttemptId)) {
      return {
        ok: false,
        status: 409,
        code: 'DUPLICATE_REVIVE_ATTEMPT',
        error: 'Bu reklam ödülü daha önce kullanılmış.',
      };
    }
    if (storedSession.reviveUsed) {
      return {
        ok: false,
        status: 409,
        code: 'REVIVE_ALREADY_USED',
        error: 'Her oyun oturumunda en fazla 1 ödüllü reklam hakkı kullanılabilir.',
      };
    }

    storedSession.reviveAttemptIds.add(input.reviveAttemptId);
    storedSession.reviveUsed = true;

    const reviveReceipt = this.sign(
      `revive|${storedSession.sessionId}|${input.reviveAttemptId}|1`
    );

    return {
      ok: true,
      status: 200,
      validated: {
        sessionId: storedSession.sessionId,
        reviveAttemptId: input.reviveAttemptId,
        livesGranted: 1,
        reviveReceipt,
      },
    };
  }

  public validateSubmission(
    raw: unknown,
    nowMs = Date.now()
  ): ValidationResult {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { ok: false, status: 400, code: 'INVALID_BODY', error: 'Geçersiz istek gövdesi.' };
    }

    const input = raw as Partial<ScoreSubmissionPayload>;

    if (typeof input.sessionId !== 'string' || !SESSION_ID_REGEX.test(input.sessionId)) {
      return { ok: false, status: 400, code: 'INVALID_SESSION_ID', error: 'Geçersiz oturum kimliği.' };
    }

    if (!isValidDifficultyId(input.difficulty)) {
      return { ok: false, status: 400, code: 'INVALID_DIFFICULTY', error: 'Geçersiz zorluk seviyesi.' };
    }

    // Anti-duplicate guard
    if (this.submittedSessions.has(input.sessionId)) {
      return {
        ok: false,
        status: 409,
        code: 'DUPLICATE_SESSION',
        error: 'Bu oyun oturumuna ait skor zaten gönderilmiş.',
      };
    }

    const score = Number(input.score);
    const levelReached = Number(input.levelReached);
    const maxCombo = Number(input.maxCombo);
    const caughtCount = Number(input.caughtCount);
    const durationSec = Number(input.durationSec);

    if (
      !Number.isInteger(score) ||
      score < 0 ||
      score > MAX_SCORE ||
      !Number.isInteger(levelReached) ||
      levelReached < 1 ||
      levelReached > MAX_LEVEL ||
      !Number.isInteger(maxCombo) ||
      maxCombo < 0 ||
      maxCombo > MAX_COMBO ||
      !Number.isInteger(caughtCount) ||
      caughtCount < 0 ||
      caughtCount > MAX_CAUGHT ||
      !Number.isInteger(durationSec) ||
      durationSec < 1 ||
      durationSec > MAX_DURATION_SEC
    ) {
      return {
        ok: false,
        status: 400,
        code: 'OUT_OF_RANGE',
        error: 'Skor, seviye veya süre değerleri geçersiz aralıkta.',
      };
    }

    const parsedCounts = parseNewGhostCounts(input.newGhostCounts, MAX_CAUGHT);
    if (!parsedCounts.ok) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_REWARDS',
        error: 'Hayalet koleksiyon sayıları geçersiz.',
      };
    }
    const newGhostCounts = parsedCounts.counts;

    // Unlock-level gating for the 6 new ghosts (Levels 11..16)
    for (const kind of NEW_GHOST_KINDS) {
      if (newGhostCounts[kind] > 0 && levelReached < NEW_GHOST_UNLOCK_LEVELS[kind]) {
        return {
          ok: false,
          status: 400,
          code: 'UNLOCK_LEVEL_MISMATCH',
          error: 'Henüz açılmamış hayalet türü gönderilemez.',
        };
      }
    }

    if (sumNewGhostCounts(newGhostCounts) > caughtCount) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_GHOST_COUNTS',
        error: 'Özel hayalet toplamı yakalanan toplam hayaletten büyük olamaz.',
      };
    }

    // Multiplier-aware EXP bounds validation (BaseEXP * DifficultyMultiplier * ComboMultiplier + Boss bonuses)
    const xpBounds = computeRunXpBounds(
      caughtCount,
      newGhostCounts.scholar,
      input.difficulty,
      levelReached
    );
    const defaultXp = computeExpectedRunXp(caughtCount, newGhostCounts.scholar);
    const earnedXp = input.earnedXp === undefined ? Math.max(xpBounds.minXp, defaultXp) : Number(input.earnedXp);
    if (
      !Number.isInteger(earnedXp) ||
      earnedXp < xpBounds.minXp ||
      earnedXp > xpBounds.maxXp
    ) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_XP',
        error: 'Puan miktarı yakalanan hayaletler ve çarpan sınırlarıyla uyuşmuyor.',
      };
    }

    // Rare tap-to-collect Gold Drop & Life Drop bounds (strictly bounded by actual captures)
    const nonWealthyCaught = Math.max(0, caughtCount - newGhostCounts.wealthy);
    const goldDropsCollected =
      input.goldDropsCollected === undefined ? 0 : Number(input.goldDropsCollected);
    const goldDropCoins =
      input.goldDropCoins === undefined ? 0 : Number(input.goldDropCoins);
    const earnedLives =
      input.earnedLives === undefined ? 0 : Number(input.earnedLives);

    if (
      !Number.isInteger(goldDropsCollected) ||
      goldDropsCollected < 0 ||
      goldDropsCollected > nonWealthyCaught ||
      !Number.isInteger(goldDropCoins) ||
      goldDropCoins < goldDropsCollected ||
      goldDropCoins > goldDropsCollected * 2
    ) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_GOLD_DROPS',
        error: 'Altın düşürme miktarı yakalanan hayalet sayısıyla tutarsız.',
      };
    }

    if (
      !Number.isInteger(earnedLives) ||
      earnedLives < 0 ||
      earnedLives > Math.min(10, caughtCount)
    ) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_LIVES',
        error: 'Toplanan ekstra can miktarı geçersiz.',
      };
    }

    // Coin validation: Wealthy Ghost direct catches (5..10 each, Level 16+) + tapped Gold Drops
    const minWealthyCoins = newGhostCounts.wealthy * WEALTHY_GHOST_COIN_MIN;
    const maxWealthyCoins = newGhostCounts.wealthy * WEALTHY_GHOST_COIN_MAX;
    const earnedCoins = input.earnedCoins === undefined ? 0 : Number(input.earnedCoins);
    const wealthyPortion = earnedCoins - goldDropCoins;
    if (
      !Number.isInteger(earnedCoins) ||
      earnedCoins < 0 ||
      wealthyPortion < minWealthyCoins ||
      wealthyPortion > maxWealthyCoins ||
      (levelReached < NEW_GHOST_UNLOCK_LEVELS.wealthy && wealthyPortion > 0)
    ) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_COINS',
        error: 'Coin miktarı yakalamalarla uyuşmuyor.',
      };
    }

    const difficulty = input.difficulty;
    const multiplier = getDifficultyMultiplier(difficulty);

    // Online session token verification
    const isOfflineSession =
      Boolean(input.offlineQueued) && input.sessionId.startsWith('offline_');

    const storedSession = this.sessions.get(input.sessionId);
    if (!isOfflineSession) {
      if (!storedSession) {
        return {
          ok: false,
          status: 400,
          code: 'UNKNOWN_SESSION',
          error: 'Oyun oturumu bulunamadı veya süresi doldu.',
        };
      }
      if (storedSession.used) {
        return {
          ok: false,
          status: 409,
          code: 'DUPLICATE_SESSION',
          error: 'Bu oyun oturumu daha önce doğrulanmış.',
        };
      }
      if (storedSession.difficulty !== difficulty) {
        return {
          ok: false,
          status: 400,
          code: 'DIFFICULTY_MISMATCH',
          error: 'Zorluk seviyesi oyun oturumuyla uyuşmuyor.',
        };
      }
      const tokenPayload = `${storedSession.sessionId}|${storedSession.difficulty}|${storedSession.startedAtMs}`;
      if (
        typeof input.sessionToken !== 'string' ||
        !this.verifySignature(tokenPayload, input.sessionToken)
      ) {
        return {
          ok: false,
          status: 403,
          code: 'INVALID_SIGNATURE',
          error: 'Oturum imzası doğrulanamadı.',
        };
      }

      // Wall-clock duration consistency check
      const wallElapsedSec = Math.max(1, Math.ceil((nowMs - storedSession.startedAtMs) / 1000));
      if (durationSec > wallElapsedSec + 10) {
        return {
          ok: false,
          status: 400,
          code: 'UNREALISTIC_DURATION',
          error: 'Oyun süresi gerçek oturum süresiyle tutarsız.',
        };
      }
    }

    // Gameplay consistency & anti-cheat mathematical bounds
    if (caughtCount === 0 && score > 0) {
      return {
        ok: false,
        status: 400,
        code: 'SCORE_WITHOUT_CATCHES',
        error: 'Hiç hayalet yakalanmadan puan kazanılamaz.',
      };
    }

    // Kill-only combo system: streak increments strictly once per completed catch or Boss defeat
    const bossTiersReached = Math.floor(levelReached / 10);
    const maxPossibleCombo = caughtCount + bossTiersReached;
    if (maxCombo > maxPossibleCombo) {
      return {
        ok: false,
        status: 400,
        code: 'UNREALISTIC_COMBO',
        error: 'Combo sayısı yakalanan hayalet sayısıyla tutarsız.',
      };
    }

    // Realistic catch cadence check (human + max spawn ceiling <= 8 catches/sec + small burst buffer)
    const maxRealisticCatches = Math.max(25, durationSec * 8 + 15);
    if (caughtCount > maxRealisticCatches) {
      return {
        ok: false,
        status: 400,
        code: 'UNREALISTIC_CATCH_RATE',
        error: 'Yakalama hızı gerçekçi oyun sınırlarını aşıyor.',
      };
    }

    // Realistic level consistency
    const maxRealisticLevel = 1 + Math.ceil(durationSec / 2) + Math.floor(caughtCount / 3);
    if (levelReached > maxRealisticLevel) {
      return {
        ok: false,
        status: 400,
        code: 'UNREALISTIC_LEVEL',
        error: 'Ulaşılan seviye oyun süresiyle tutarsız.',
      };
    }

    // Theoretical maximum score ceiling (max ghost base 60, generous 100 ceiling * difficultyMultiplier * 5x combo + Boss bonus)
    const bossBonusAllowance = bossTiersReached * (150 * (bossTiersReached + 1)) * multiplier * 5;
    const maxTheoreticalScore =
      Math.ceil(caughtCount * 100 * multiplier * 5 + bossBonusAllowance) + 100;
    if (score > maxTheoreticalScore) {
      return {
        ok: false,
        status: 400,
        code: 'UNREALISTIC_SCORE',
        error: 'Skor değeri oyun kurallarına göre tutarsız.',
      };
    }

    // Mark session used (strictly one-time submission)
    if (storedSession) {
      storedSession.used = true;
    }
    this.submittedSessions.add(input.sessionId);

    const receiptPayload = `${input.sessionId}|${difficulty}|${score}|${levelReached}|${caughtCount}|${durationSec}|${earnedXp}|${earnedCoins}|${earnedLives}`;
    const serverReceipt = this.sign(receiptPayload);

    return {
      ok: true,
      status: 200,
      validated: {
        sessionId: input.sessionId,
        difficulty,
        multiplier,
        score,
        levelReached,
        maxCombo,
        caughtCount,
        durationSec,
        earnedXp,
        earnedCoins,
        earnedLives,
        goldDropsCollected,
        goldDropCoins,
        newGhostCounts,
        serverReceipt,
      },
    };
  }

  /**
   * Validates a controlled one-time guest->Google wallet migration payload (XP, Coins, new ghost counts).
   * Prevents duplicate replay via migrationId and rejects mathematically impossible coin/XP ratios.
   */
  public validateWalletMigration(raw: unknown): MigrationValidationResult {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { ok: false, status: 400, code: 'INVALID_BODY', error: 'Geçersiz aktarım gövdesi.' };
    }

    const input = raw as Partial<WalletMigrationPayload>;
    if (typeof input.migrationId !== 'string' || !SESSION_ID_REGEX.test(input.migrationId)) {
      return { ok: false, status: 400, code: 'INVALID_MIGRATION_ID', error: 'Geçersiz aktarım kimliği.' };
    }

    if (this.usedMigrations.has(input.migrationId)) {
      return {
        ok: false,
        status: 409,
        code: 'DUPLICATE_MIGRATION',
        error: 'Bu misafir cüzdanı daha önce aktarılmış.',
      };
    }

    const xpDelta = Number(input.xpDelta ?? 0);
    const coinsDelta = Number(input.coinsDelta ?? 0);
    const goldDropCoins = Number(input.goldDropCoins ?? 0);
    const livesDelta = Number(input.livesDelta ?? 0);

    if (
      !Number.isInteger(xpDelta) ||
      xpDelta < 0 ||
      xpDelta > MAX_MIGRATION_XP ||
      !Number.isInteger(coinsDelta) ||
      coinsDelta < 0 ||
      coinsDelta > MAX_MIGRATION_COINS ||
      !Number.isInteger(goldDropCoins) ||
      goldDropCoins < 0 ||
      goldDropCoins > MAX_MIGRATION_COINS ||
      !Number.isInteger(livesDelta) ||
      livesDelta < 0 ||
      livesDelta > 20
    ) {
      return {
        ok: false,
        status: 400,
        code: 'MIGRATION_OUT_OF_RANGE',
        error: 'Aktarım XP, Coin veya Can miktarı geçersiz aralıkta.',
      };
    }

    const parsedCounts = parseNewGhostCounts(input.newGhostCounts, MAX_MIGRATION_GHOST_KIND);
    if (!parsedCounts.ok) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_GHOST_COUNTS',
        error: 'Aktarım hayalet sayıları geçersiz.',
      };
    }
    const newGhostCounts = parsedCounts.counts;
    const totalSpecial = sumNewGhostCounts(newGhostCounts);

    if (xpDelta === 0 && coinsDelta === 0 && livesDelta === 0 && totalSpecial === 0) {
      return {
        ok: false,
        status: 400,
        code: 'EMPTY_MIGRATION',
        error: 'Aktarılacak misafir ödülü bulunamadı.',
      };
    }

    // Minimum XP implied by special catches (safe for legacy 5-XP saves and non-integer x1.25 rounded EXP)
    const minImpliedXp =
      newGhostCounts.scholar * Math.min(30, SCHOLAR_GHOST_XP) +
      (totalSpecial - newGhostCounts.scholar) * Math.min(5, NORMAL_GHOST_XP);
    if (xpDelta < minImpliedXp) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_XP',
        error: 'Aktarım XP miktarı yakalanan hayaletlerle tutarsız.',
      };
    }

    // Gold drop coins cannot exceed maximum implied non-wealthy catches * 2 (legacy-safe divisor of 5)
    const maxImpliedCatches = Math.floor(xpDelta / 5);
    if (goldDropCoins > maxImpliedCatches * 2) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_COINS',
        error: 'Aktarım altın düşürme miktarı yakalama sayısıyla tutarsız.',
      };
    }

    // Coin consistency: Wealthy Ghost catches (5..10 each) + validated Gold Drops
    const minCoins = newGhostCounts.wealthy * WEALTHY_GHOST_COIN_MIN;
    const maxCoins = newGhostCounts.wealthy * WEALTHY_GHOST_COIN_MAX;
    const wealthyPortion = coinsDelta - goldDropCoins;
    if (wealthyPortion < minCoins || wealthyPortion > maxCoins) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_COINS',
        error: 'Aktarım coin miktarı yakalamalarla tutarsız.',
      };
    }

    if (this.usedMigrations.size > MAX_ACTIVE_SESSIONS) {
      const oldest = this.usedMigrations.values().next().value;
      if (oldest) this.usedMigrations.delete(oldest);
    }
    this.usedMigrations.add(input.migrationId);

    const migrationReceipt = this.sign(
      `mig|${input.migrationId}|${xpDelta}|${coinsDelta}|${livesDelta}|${totalSpecial}`
    );

    return {
      ok: true,
      status: 200,
      validated: {
        migrationId: input.migrationId,
        xpDelta,
        coinsDelta,
        goldDropCoins,
        livesDelta,
        newGhostCounts,
        migrationReceipt,
      },
    };
  }
}
