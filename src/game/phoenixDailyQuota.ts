/**
 * Efsanevi Anka Hayaleti — Daily 2-Hour Usage Quota System
 *
 * Enforces a strict 2-hour (7,200 seconds) daily active-usage limit for Efsanevi Anka Hayaleti:
 * - Decrements ONLY when Phoenix is owned, equipped (active), enabled (ON), in active gameplay
 *   ('playing', not paused/menu/map), AND the app is in the foreground.
 * - Pauses immediately on OFF, helper switch, pause, backgrounding, or close.
 * - Unused time NEVER carries over to the next day.
 * - Resets strictly at 00:00 Turkey Time (Europe/Istanbul, permanent UTC+3).
 * - When exhausted, permanent ownership is untouched, but auto-attack stops until next Turkey 00:00.
 * - Protected against device clock tampering via monotonic high-water timestamp + server time sync.
 * - Intentionally contains NO diamond/gold time-extension mechanism.
 */

export const PHOENIX_DAILY_QUOTA_STORAGE_KEY = 'swamp-ghost-phoenix-daily-quota-v1';
export const PHOENIX_DAILY_QUOTA_SECONDS = 7200; // 2 hours = 120 minutes = 7200 seconds
export const TURKEY_UTC_OFFSET_MS = 3 * 60 * 60 * 1000; // TRT (Europe/Istanbul) permanent UTC+3
const CLOCK_TAMPER_TOLERANCE_MS = 60_000; // 60s drift allowance for monotonic check

export interface PhoenixDailyQuotaState {
  readonly version: 1;
  /** Active Turkey calendar date key (YYYY-MM-DD in UTC+3) */
  readonly dateKey: string;
  /** Seconds actively consumed today (0..7200) */
  readonly usedSeconds: number;
  /** Highest trusted UTC timestamp (ms) observed — prevents backward clock manipulation */
  readonly highWaterTrustedMs: number;
  /** Last server-verified UTC timestamp (ms), or 0 if not yet synced */
  readonly lastServerTimeMs: number;
  /** True when a suspicious untrusted clock manipulation attempt was detected */
  readonly clockTamperBlocked: boolean;
}

export interface PhoenixDailyQuotaSnapshot {
  readonly dateKey: string;
  readonly usedSeconds: number;
  readonly remainingSeconds: number;
  readonly maxSeconds: number;
  readonly exhausted: boolean;
  readonly nextTurkeyResetMs: number;
  readonly compactLabel: string;
  readonly clockTamperBlocked: boolean;
}

export interface PhoenixQuotaTickContext {
  readonly isPhoenixOwned: boolean;
  readonly isPhoenixActive: boolean;
  readonly isHelperEnabled: boolean;
  readonly isPlaying: boolean;
  readonly isForeground: boolean;
  readonly nowMs: number;
  readonly isServerVerifiedTime?: boolean;
  /** Optional monotonic delta (ms) elapsed in this runtime session since previous tick */
  readonly monotonicElapsedMs?: number;
  readonly previousWallMs?: number;
}

function clampUsedSeconds(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(PHOENIX_DAILY_QUOTA_SECONDS, Math.floor(value));
}

function isValidDateKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/**
 * Computes the calendar date key (YYYY-MM-DD) in Turkey Time (UTC+3, permanent TRT).
 */
export function getTurkeyDateKey(utcMs: number): string {
  const safeMs = Number.isFinite(utcMs) ? utcMs : Date.now();
  const trDate = new Date(safeMs + TURKEY_UTC_OFFSET_MS);
  const year = trDate.getUTCFullYear();
  const month = String(trDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(trDate.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Computes the exact UTC epoch ms of the next 00:00:00.000 in Turkey Time (UTC+3).
 */
export function getNextTurkeyMidnightMs(utcMs: number): number {
  const safeMs = Number.isFinite(utcMs) ? utcMs : Date.now();
  const trDate = new Date(safeMs + TURKEY_UTC_OFFSET_MS);
  const nextMidnightTrAsUtc = Date.UTC(
    trDate.getUTCFullYear(),
    trDate.getUTCMonth(),
    trDate.getUTCDate() + 1,
    0,
    0,
    0,
    0
  );
  return nextMidnightTrAsUtc - TURKEY_UTC_OFFSET_MS;
}

export function createInitialPhoenixDailyQuotaState(
  nowMs = Date.now(),
  isServerVerifiedTime = false
): PhoenixDailyQuotaState {
  const safeNow = Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now();
  return {
    version: 1,
    dateKey: getTurkeyDateKey(safeNow),
    usedSeconds: 0,
    highWaterTrustedMs: safeNow,
    lastServerTimeMs: isServerVerifiedTime ? safeNow : 0,
    clockTamperBlocked: false,
  };
}

export function sanitizePhoenixDailyQuotaState(
  raw: unknown,
  fallbackNowMs = Date.now()
): PhoenixDailyQuotaState {
  const base = createInitialPhoenixDailyQuotaState(fallbackNowMs, false);
  if (!raw || typeof raw !== 'object') {
    return base;
  }
  const obj = raw as Partial<PhoenixDailyQuotaState>;
  const highWater =
    typeof obj.highWaterTrustedMs === 'number' &&
    Number.isFinite(obj.highWaterTrustedMs) &&
    obj.highWaterTrustedMs > 0
      ? Math.floor(obj.highWaterTrustedMs)
      : base.highWaterTrustedMs;
  const lastServer =
    typeof obj.lastServerTimeMs === 'number' &&
    Number.isFinite(obj.lastServerTimeMs) &&
    obj.lastServerTimeMs > 0
      ? Math.floor(obj.lastServerTimeMs)
      : 0;
  const dateKey = isValidDateKey(obj.dateKey) ? obj.dateKey : getTurkeyDateKey(highWater);

  return {
    version: 1,
    dateKey,
    usedSeconds: clampUsedSeconds(typeof obj.usedSeconds === 'number' ? obj.usedSeconds : 0),
    highWaterTrustedMs: highWater,
    lastServerTimeMs: lastServer,
    clockTamperBlocked: Boolean(obj.clockTamperBlocked),
  };
}

/**
 * Synchronizes Phoenix daily quota with a timestamp.
 *
 * Security / anti-tamper rules:
 * 1. Backward clock roll (`nowMs < state.highWaterTrustedMs`): NEVER resets quota and flags tamper.
 * 2. Forward date rollover to a newer Turkey date (`incomingDateKey > state.dateKey`):
 *    - When `isServerVerifiedTime === true`: trusts the server clock and resets `usedSeconds = 0`
 *      (strictly NO carryover of unused time from previous day).
 *    - When `isServerVerifiedTime === false`: if any quota was already used today (`usedSeconds > 0`),
 *      refuses an untrusted local device-clock forward reset (waits for `/api/time` server confirmation)
 *      to prevent setting the phone date forward to bypass the 2-hour daily limit.
 */
export function syncPhoenixDailyQuotaTime(
  state: PhoenixDailyQuotaState,
  nowMs: number,
  options?: {
    readonly isServerVerifiedTime?: boolean;
    readonly monotonicElapsedMs?: number;
    readonly previousWallMs?: number;
  }
): PhoenixDailyQuotaState {
  if (!Number.isFinite(nowMs) || nowMs <= 0) {
    return state;
  }
  const safeNow = Math.floor(nowMs);
  const isServer = Boolean(options?.isServerVerifiedTime);

  // 1. Detect backward device clock manipulation
  if (safeNow + CLOCK_TAMPER_TOLERANCE_MS < state.highWaterTrustedMs) {
    if (isServer) {
      // Even if server clock is slightly behind an inflated local high-water (e.g. player previously set device clock forward),
      // trust server time for the active date ONLY if server date is strictly newer than recorded dateKey.
      const serverDateKey = getTurkeyDateKey(safeNow);
      if (serverDateKey > state.dateKey) {
        return {
          version: 1,
          dateKey: serverDateKey,
          usedSeconds: 0,
          highWaterTrustedMs: safeNow,
          lastServerTimeMs: safeNow,
          clockTamperBlocked: false,
        };
      }
      return {
        ...state,
        lastServerTimeMs: safeNow,
        clockTamperBlocked: true,
      };
    }
    return {
      ...state,
      clockTamperBlocked: true,
    };
  }

  // 2. Detect sudden in-session forward wall-clock jump when untrusted
  if (
    !isServer &&
    typeof options?.monotonicElapsedMs === 'number' &&
    typeof options?.previousWallMs === 'number' &&
    Number.isFinite(options.monotonicElapsedMs) &&
    Number.isFinite(options.previousWallMs)
  ) {
    const wallDelta = safeNow - options.previousWallMs;
    if (wallDelta > options.monotonicElapsedMs + CLOCK_TAMPER_TOLERANCE_MS) {
      return {
        ...state,
        clockTamperBlocked: true,
      };
    }
  }

  const incomingDateKey = getTurkeyDateKey(safeNow);

  // 3. Calendar day advanced in Turkey Time (UTC+3)
  if (incomingDateKey > state.dateKey) {
    if (!isServer && state.usedSeconds > 0) {
      // Do NOT reset a used/exhausted quota solely from an untrusted device clock jump;
      // keep quota locked until /api/time confirms the Turkey date rollover.
      return {
        ...state,
        clockTamperBlocked: true,
      };
    }
    // Verified Turkey midnight rollover -> clean fresh 2-hour quota (zero carryover)
    return {
      version: 1,
      dateKey: incomingDateKey,
      usedSeconds: 0,
      highWaterTrustedMs: Math.max(state.highWaterTrustedMs, safeNow),
      lastServerTimeMs: isServer ? safeNow : state.lastServerTimeMs,
      clockTamperBlocked: false,
    };
  }

  // 4. Same day (or earlier dateKey due to minor clock drift) — advance high-water monotonically
  const nextHighWater = Math.max(state.highWaterTrustedMs, safeNow);
  const nextServerMs = isServer ? safeNow : state.lastServerTimeMs;
  if (
    nextHighWater === state.highWaterTrustedMs &&
    nextServerMs === state.lastServerTimeMs &&
    (!isServer || !state.clockTamperBlocked)
  ) {
    return state;
  }

  return {
    ...state,
    highWaterTrustedMs: nextHighWater,
    lastServerTimeMs: nextServerMs,
    clockTamperBlocked: isServer ? false : state.clockTamperBlocked,
  };
}

/**
 * Checks whether Phoenix daily usage quota should actively decrement right now.
 * Strictly requires: owned + active + enabled + actively playing + foreground.
 */
export function shouldDecrementPhoenixQuota(ctx: PhoenixQuotaTickContext): boolean {
  return (
    ctx.isPhoenixOwned &&
    ctx.isPhoenixActive &&
    ctx.isHelperEnabled &&
    ctx.isPlaying &&
    ctx.isForeground
  );
}

/**
 * Steps the Phoenix daily 2-hour quota by `elapsedSec` (clamped safely to avoid burst jumps).
 * Syncs Turkey-time rollover/tamper checks first, then decrements ONLY when actively playing in foreground.
 */
export function tickPhoenixDailyQuota(
  state: PhoenixDailyQuotaState,
  elapsedSec: number,
  ctx: PhoenixQuotaTickContext
): PhoenixDailyQuotaState {
  const synced = syncPhoenixDailyQuotaTime(state, ctx.nowMs, {
    isServerVerifiedTime: ctx.isServerVerifiedTime,
    monotonicElapsedMs: ctx.monotonicElapsedMs,
    previousWallMs: ctx.previousWallMs,
  });

  if (!shouldDecrementPhoenixQuota(ctx)) {
    return synced;
  }

  if (!Number.isFinite(elapsedSec) || elapsedSec <= 0) {
    return synced;
  }

  const safeStep = Math.max(0, Math.min(5, Math.floor(elapsedSec)));
  if (safeStep <= 0) {
    return synced;
  }

  const nextUsed = clampUsedSeconds(synced.usedSeconds + safeStep);
  if (nextUsed === synced.usedSeconds) {
    return synced;
  }

  return {
    ...synced,
    usedSeconds: nextUsed,
  };
}

export function getPhoenixQuotaRemainingSeconds(state: PhoenixDailyQuotaState): number {
  return Math.max(0, PHOENIX_DAILY_QUOTA_SECONDS - clampUsedSeconds(state.usedSeconds));
}

export function isPhoenixQuotaExhausted(state: PhoenixDailyQuotaState): boolean {
  return getPhoenixQuotaRemainingSeconds(state) <= 0;
}

/**
 * Formats remaining daily Phoenix time in a compact Turkish label for the gameplay HUD.
 * Examples: "2sa 00dk", "1sa 42dk", "35dk", "4dk 18sn", "45sn", "Süre Doldu"
 */
export function formatPhoenixQuotaCompact(remainingSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(remainingSeconds) ? remainingSeconds : 0));
  if (safe <= 0) return 'Süre Doldu';
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}sa ${String(mins).padStart(2, '0')}dk`;
  }
  if (mins >= 5) {
    return `${mins}dk`;
  }
  if (mins > 0) {
    return `${mins}dk ${String(secs).padStart(2, '0')}sn`;
  }
  return `${secs}sn`;
}

export function buildPhoenixDailyQuotaSnapshot(
  state: PhoenixDailyQuotaState,
  nowMs = state.highWaterTrustedMs
): PhoenixDailyQuotaSnapshot {
  const remainingSeconds = getPhoenixQuotaRemainingSeconds(state);
  return {
    dateKey: state.dateKey,
    usedSeconds: clampUsedSeconds(state.usedSeconds),
    remainingSeconds,
    maxSeconds: PHOENIX_DAILY_QUOTA_SECONDS,
    exhausted: remainingSeconds <= 0,
    nextTurkeyResetMs: getNextTurkeyMidnightMs(Math.max(nowMs, state.highWaterTrustedMs)),
    compactLabel: formatPhoenixQuotaCompact(remainingSeconds),
    clockTamperBlocked: state.clockTamperBlocked,
  };
}

export function loadPhoenixDailyQuotaState(
  nowMs = Date.now(),
  storage?: Pick<Storage, 'getItem'> | null
): PhoenixDailyQuotaState {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) {
    return createInitialPhoenixDailyQuotaState(nowMs, false);
  }
  try {
    const raw = target.getItem(PHOENIX_DAILY_QUOTA_STORAGE_KEY);
    if (!raw) {
      return createInitialPhoenixDailyQuotaState(nowMs, false);
    }
    const parsed = JSON.parse(raw) as unknown;
    return sanitizePhoenixDailyQuotaState(parsed, nowMs);
  } catch {
    return createInitialPhoenixDailyQuotaState(nowMs, false);
  }
}

export function savePhoenixDailyQuotaState(
  state: PhoenixDailyQuotaState,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return;
  try {
    target.setItem(PHOENIX_DAILY_QUOTA_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / private mode errors safely
  }
}
