// ============================================================================
// Shared Android-WebView-Safe Cinematic Media Helpers
// ============================================================================
// Shared utilities used by both OpeningCinematicPlayer and DifficultyIntroPlayer
// for consistent volume sync, media event diagnostics, autoplay vs media error
// classification, bounded retry control, keyboard lock, and hardware decoder cleanup.
//
// IMPORTANT: Completion persistence keys, first-play conditions, and screen
// transitions remain 100% independent inside `introCinematic.ts` and
// `difficultyIntroCinematic.ts`.

export const MAX_CINEMATIC_AUTO_RETRIES = 2;
export const CINEMATIC_LOAD_TIMEOUT_MS = 12000;
export const CINEMATIC_RETRY_DELAYS_MS: readonly number[] = [500, 1100];

/**
 * Resolves a relative path under `public/` (e.g. `assets/ui/buttons/button_primary_large.png`)
 * safely across Vite root dev server, subpath previews, and Capacitor Android WebView builds.
 */
export function resolvePublicAssetUrl(
  relativePath: string,
  baseUrlOverride?: string
): string {
  const cleaned = relativePath.replace(/^\/+/, '');
  const rawBase =
    baseUrlOverride !== undefined
      ? baseUrlOverride
      : (import.meta as unknown as { env?: { BASE_URL?: string } })?.env?.BASE_URL ?? '/';
  const normalizedBase =
    typeof rawBase === 'string' && rawBase.length > 0
      ? rawBase.endsWith('/')
        ? rawBase
        : `${rawBase}/`
      : '/';
  return `${normalizedBase}${cleaned}`;
}

export type VideoFailureKind =
  | 'autoplay_blocked'
  | 'media_error'
  | 'load_timeout'
  | 'play_failed'
  | 'aborted';

export type VideoSourceProbeIssue =
  | 'ok'
  | 'http_404'
  | 'http_403'
  | 'http_500'
  | 'http_error'
  | 'invalid_mime'
  | 'empty_file'
  | 'network_error';

export interface VideoSourceProbeResult {
  readonly url: string;
  readonly ok: boolean;
  readonly methodUsed: 'HEAD' | 'GET';
  readonly httpStatus: number | null;
  readonly contentType: string | null;
  readonly contentLength: number | null;
  readonly issue: VideoSourceProbeIssue;
  readonly reasonTr: string;
}

export interface VideoDiagnosticSnapshot {
  readonly context: string;
  readonly kind: VideoFailureKind;
  readonly errorCode: number | null;
  readonly errorMessage: string;
  readonly currentSrc: string;
  readonly networkState: number;
  readonly readyState: number;
  readonly paused: boolean;
  readonly duration: number | null;
  readonly environment: string;
  readonly timestampIso: string;
  readonly retryAttempt: number;
  readonly httpStatus?: number | null;
  readonly contentType?: string | null;
  readonly probeIssue?: VideoSourceProbeIssue | null;
  readonly probeReason?: string | null;
  readonly probedUrl?: string | null;
}

export interface VideoElementLike {
  readonly error: { readonly code: number; readonly message?: string } | null;
  readonly currentSrc: string;
  readonly networkState: number;
  readonly readyState: number;
  readonly paused: boolean;
  readonly ended: boolean;
  readonly duration: number;
  volume: number;
  muted: boolean;
  currentTime: number;
  play: () => Promise<void>;
  pause: () => void;
  load: () => void;
  removeAttribute?: (name: string) => void;
}

export interface CinematicRetryState {
  readonly autoAttempts: number;
  readonly manualAttempts: number;
  readonly maxAutoRetries: number;
  readonly fatalError: VideoDiagnosticSnapshot | null;
}

export function createInitialCinematicRetryState(
  maxAutoRetries: number = MAX_CINEMATIC_AUTO_RETRIES
): CinematicRetryState {
  return {
    autoAttempts: 0,
    manualAttempts: 0,
    maxAutoRetries: Math.max(0, Math.floor(maxAutoRetries)),
    fatalError: null,
  };
}

/**
 * Decides whether a technical media failure should trigger a bounded automatic
 * reload retry or transition into the explicit user-facing retry error screen.
 * Guarantees no infinite retry loop can ever occur.
 */
export function evaluateCinematicFailure(
  state: CinematicRetryState,
  diagnostic: VideoDiagnosticSnapshot
): {
  readonly action: 'auto_retry' | 'show_error';
  readonly delayMs: number;
  readonly nextState: CinematicRetryState;
} {
  if (state.autoAttempts < state.maxAutoRetries) {
    const delayMs =
      CINEMATIC_RETRY_DELAYS_MS[
        Math.min(state.autoAttempts, CINEMATIC_RETRY_DELAYS_MS.length - 1)
      ] ?? 800;
    return {
      action: 'auto_retry',
      delayMs,
      nextState: {
        ...state,
        autoAttempts: state.autoAttempts + 1,
        fatalError: null,
      },
    };
  }

  return {
    action: 'show_error',
    delayMs: 0,
    nextState: {
      ...state,
      fatalError: diagnostic,
    },
  };
}

/**
 * Resets auto-retry budget when the player explicitly taps "Tekrar Dene".
 */
export function beginManualCinematicRetry(
  state: CinematicRetryState
): CinematicRetryState {
  return {
    ...state,
    autoAttempts: 0,
    manualAttempts: state.manualAttempts + 1,
    fatalError: null,
  };
}

export function describeMediaErrorCode(code: number | null): string {
  switch (code) {
    case 1:
      return 'MEDIA_ERR_ABORTED (oynatma iptal edildi)';
    case 2:
      return 'MEDIA_ERR_NETWORK (medya okuma/ağ hatası)';
    case 3:
      return 'MEDIA_ERR_DECODE (video çözücü/kodek hatası)';
    case 4:
      return 'MEDIA_ERR_SRC_NOT_SUPPORTED (video kaynağı bulunamadı veya desteklenmiyor)';
    default:
      return 'Bilinmeyen medya hatası';
  }
}

export function detectWebViewEnvironment(
  userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''
): string {
  const ua = userAgent || 'unknown';
  const isCapacitor =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { Capacitor?: unknown }).Capacitor);
  const isAndroid = /Android/i.test(ua);
  const isWebView = /; wv\)|Version\/[\d.]+.*Chrome\//i.test(ua);
  const chromeMatch = ua.match(/Chrome\/([\d.]+)/i);
  const androidMatch = ua.match(/Android\s([\d.]+)/i);

  const parts: string[] = [];
  if (isCapacitor) parts.push('Capacitor');
  if (isAndroid) parts.push(`Android/${androidMatch?.[1] ?? '?'}`);
  if (isWebView) parts.push('AndroidWebView');
  if (chromeMatch) parts.push(`Chrome/${chromeMatch[1]}`);
  if (parts.length === 0) {
    parts.push(ua.slice(0, 80));
  }
  return parts.join(' ');
}

/**
 * Classifies a `video.play()` rejection so browser/WebView autoplay restrictions
 * (`NotAllowedError`) are strictly separated from real media/codec/source errors.
 */
export function classifyPlayFailure(
  err: unknown,
  video: Pick<VideoElementLike, 'error' | 'networkState'>
): VideoFailureKind {
  if (video.error || video.networkState === 3) {
    return 'media_error';
  }
  const name =
    err && typeof err === 'object' && 'name' in err
      ? String((err as { name?: unknown }).name ?? '')
      : '';
  const msg =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message ?? '')
      : String(err ?? '');

  if (name === 'AbortError') {
    return 'aborted';
  }
  if (
    name === 'NotAllowedError' ||
    /notallowed|autoplay|user gesture|interact/i.test(msg)
  ) {
    return 'autoplay_blocked';
  }
  if (
    name === 'NotSupportedError' ||
    /no supported source|decode|format|src/i.test(msg)
  ) {
    return 'media_error';
  }
  return 'play_failed';
}

/**
 * Verifies that a video actually loaded real playable media before allowing
 * `ended` to mark a cinematic as completed.
 */
export function isValidCinematicCompletion(
  video: Pick<VideoElementLike, 'error' | 'readyState' | 'duration' | 'currentSrc'>,
  hasLoadedMedia: boolean
): boolean {
  if (!hasLoadedMedia) return false;
  if (video.error !== null) return false;
  if (video.readyState < 1) return false;
  if (!Number.isFinite(video.duration) || video.duration <= 0) return false;
  return true;
}

export interface VideoProbeDiagnosticsOverride {
  readonly httpStatus?: number | null;
  readonly contentType?: string | null;
  readonly probeIssue?: VideoSourceProbeIssue | null;
  readonly probeReason?: string | null;
  readonly probedUrl?: string | null;
}

export function collectVideoDiagnostics(
  context: string,
  kind: VideoFailureKind,
  video: Pick<
    VideoElementLike,
    'error' | 'currentSrc' | 'networkState' | 'readyState' | 'paused' | 'duration'
  >,
  retryAttempt: number,
  extraMessage?: string,
  nowIso: string = new Date().toISOString(),
  probe?: VideoProbeDiagnosticsOverride | null
): VideoDiagnosticSnapshot {
  const code = video.error?.code ?? null;
  const rawMessage =
    video.error?.message?.trim() || probe?.probeReason?.trim() || extraMessage?.trim() || '';
  const errorMessage = rawMessage || describeMediaErrorCode(code);

  return {
    context,
    kind,
    errorCode: code,
    errorMessage,
    currentSrc: video.currentSrc || probe?.probedUrl || '',
    networkState: video.networkState,
    readyState: video.readyState,
    paused: video.paused,
    duration: Number.isFinite(video.duration) ? Number(video.duration.toFixed(2)) : null,
    environment: detectWebViewEnvironment(),
    timestampIso: nowIso,
    retryAttempt,
    ...(probe
      ? {
          httpStatus: probe.httpStatus ?? null,
          contentType: probe.contentType ?? null,
          probeIssue: probe.probeIssue ?? null,
          probeReason: probe.probeReason ?? null,
          probedUrl: probe.probedUrl ?? null,
        }
      : {}),
  };
}

export type ProbeFetchLike = (
  input: string,
  init?: RequestInit
) => Promise<{
  readonly status: number;
  readonly ok: boolean;
  readonly headers: { get: (name: string) => string | null };
  readonly body?: { cancel?: () => Promise<void> | void } | null;
}>;

function isAcceptableVideoMime(contentType: string | null): boolean {
  if (!contentType) return true; // Local WebView/file responses may omit Content-Type
  const normalized = contentType.split(';')[0].trim().toLowerCase();
  if (!normalized) return true;
  if (normalized.startsWith('video/')) return true;
  if (normalized === 'application/octet-stream') return true;
  return false;
}

function parseContentLengthHeader(
  contentLengthHeader: string | null,
  contentRangeHeader: string | null
): number | null {
  if (contentRangeHeader) {
    // e.g. "bytes 0-1/11184639"
    const match = contentRangeHeader.match(/\/(\d+)\s*$/);
    if (match) {
      const total = Number(match[1]);
      if (Number.isFinite(total)) return total;
    }
  }
  if (contentLengthHeader) {
    const len = Number(contentLengthHeader);
    if (Number.isFinite(len)) return len;
  }
  return null;
}

function classifyHttpProbeResponse(
  url: string,
  methodUsed: 'HEAD' | 'GET',
  status: number,
  contentType: string | null,
  contentLength: number | null
): VideoSourceProbeResult {
  if (status === 404) {
    return {
      url,
      ok: false,
      methodUsed,
      httpStatus: 404,
      contentType,
      contentLength,
      issue: 'http_404',
      reasonTr: `Video dosyası sunucuda bulunamadı (HTTP 404): ${url}`,
    };
  }
  if (status === 403) {
    return {
      url,
      ok: false,
      methodUsed,
      httpStatus: 403,
      contentType,
      contentLength,
      issue: 'http_403',
      reasonTr: `Video dosyasına erişim reddedildi (HTTP 403): ${url}`,
    };
  }
  if (status >= 500) {
    return {
      url,
      ok: false,
      methodUsed,
      httpStatus: status,
      contentType,
      contentLength,
      issue: 'http_500',
      reasonTr: `Sunucu video isteğinde hata döndürdü (HTTP ${status}): ${url}`,
    };
  }
  if (status < 200 || status >= 300) {
    return {
      url,
      ok: false,
      methodUsed,
      httpStatus: status,
      contentType,
      contentLength,
      issue: 'http_error',
      reasonTr: `Video isteği başarısız oldu (HTTP ${status}): ${url}`,
    };
  }
  if (!isAcceptableVideoMime(contentType)) {
    const cleanMime = contentType ? contentType.split(';')[0].trim() : 'bilinmiyor';
    return {
      url,
      ok: false,
      methodUsed,
      httpStatus: status,
      contentType,
      contentLength,
      issue: 'invalid_mime',
      reasonTr: `Sunucu video yerine geçersiz içerik döndürdü (MIME: ${cleanMime}, HTTP ${status}): ${url}`,
    };
  }
  if (contentLength !== null && contentLength <= 0) {
    return {
      url,
      ok: false,
      methodUsed,
      httpStatus: status,
      contentType,
      contentLength: 0,
      issue: 'empty_file',
      reasonTr: `Video dosyası boş görünüyor (0 bayt): ${url}`,
    };
  }
  return {
    url,
    ok: true,
    methodUsed,
    httpStatus: status,
    contentType,
    contentLength,
    issue: 'ok',
    reasonTr: 'Video kaynağı doğrulandı.',
  };
}

/**
 * Probes a video asset URL using HTTP HEAD, automatically falling back to a 2-byte
 * ranged GET request (`Range: bytes=0-1`) if the server does not support HEAD (405/501).
 * Accurately separates HTTP 404/403/500, SPA HTML fallback (`text/html`), empty files,
 * and transport/network failures before playback begins.
 */
export async function probeVideoSourceAvailability(
  url: string,
  fetchImpl: ProbeFetchLike | null = typeof fetch === 'function'
    ? (fetch.bind(globalThis) as ProbeFetchLike)
    : null
): Promise<VideoSourceProbeResult> {
  if (!fetchImpl) {
    return {
      url,
      ok: true,
      methodUsed: 'HEAD',
      httpStatus: null,
      contentType: null,
      contentLength: null,
      issue: 'ok',
      reasonTr: 'HTTP ön kontrolü bu ortamda desteklenmiyor; oynatıcı doğrudan denenecek.',
    };
  }

  let methodUsed: 'HEAD' | 'GET' = 'HEAD';
  let res: Awaited<ReturnType<ProbeFetchLike>> | null = null;

  try {
    res = await fetchImpl(url, { method: 'HEAD', cache: 'no-store' });
    if (res.status === 400 || res.status === 405 || res.status === 501) {
      methodUsed = 'GET';
      res = await fetchImpl(url, {
        method: 'GET',
        cache: 'no-store',
        headers: { Range: 'bytes=0-1' },
      });
    }
  } catch {
    // Some previews/proxies reject HEAD at transport layer — retry once with ranged GET
    try {
      methodUsed = 'GET';
      res = await fetchImpl(url, {
        method: 'GET',
        cache: 'no-store',
        headers: { Range: 'bytes=0-1' },
      });
    } catch (getErr) {
      const detail = getErr instanceof Error ? getErr.message : String(getErr ?? '');
      return {
        url,
        ok: false,
        methodUsed: 'GET',
        httpStatus: null,
        contentType: null,
        contentLength: null,
        issue: 'network_error',
        reasonTr: `Video dosyasına ağ üzerinden ulaşılamadı (${detail || 'bağlantı hatası'}): ${url}`,
      };
    }
  }

  // Release stream immediately when GET fallback was used
  try {
    await res.body?.cancel?.();
  } catch {
    // Ignore stream cancellation errors
  }

  const contentType = res.headers.get('content-type');
  const contentLength = parseContentLengthHeader(
    res.headers.get('content-length'),
    res.headers.get('content-range')
  );

  return classifyHttpProbeResponse(url, methodUsed, res.status, contentType, contentLength);
}

/**
 * Probes candidate video URLs in priority order and returns the first valid playable URL,
 * or the primary failure report when no candidate asset is reachable.
 */
export async function resolveFirstPlayableVideoSource(
  candidateUrls: readonly string[],
  fetchImpl?: ProbeFetchLike | null
): Promise<{
  readonly playableUrl: string | null;
  readonly primaryFailure: VideoSourceProbeResult | null;
  readonly results: readonly VideoSourceProbeResult[];
}> {
  const results: VideoSourceProbeResult[] = [];
  for (const url of candidateUrls) {
    const result = await probeVideoSourceAvailability(url, fetchImpl);
    results.push(result);
    if (result.ok) {
      return {
        playableUrl: result.url,
        primaryFailure: null,
        results,
      };
    }
  }
  return {
    playableUrl: null,
    primaryFailure: results[0] ?? null,
    results,
  };
}

export function logVideoDiagnostic(snapshot: VideoDiagnosticSnapshot): void {
  try {
    console.info('[SwampGhost:Video]', snapshot);
  } catch {
    // Ignore console failures in restricted environments
  }
}

export interface AttemptPlayResult {
  readonly started: boolean;
  readonly mutedFallback: boolean;
  readonly failureKind: VideoFailureKind | null;
  readonly errorMessage: string | null;
}

/**
 * Standard Android-WebView-compatible play flow:
 * 1. Attempt normal playback respecting sound settings.
 * 2. If blocked by autoplay policy (`NotAllowedError`), immediately attempt muted playback.
 * 3. If muted playback also fails or a media error exists, return classified failure info.
 */
export async function attemptCinematicPlayback(
  video: VideoElementLike,
  userMuted: boolean,
  targetVolume: number
): Promise<AttemptPlayResult> {
  const safeVol = Math.max(0, Math.min(1, targetVolume));
  video.volume = safeVol;
  video.muted = userMuted || safeVol <= 0;

  try {
    await video.play();
    return {
      started: true,
      mutedFallback: false,
      failureKind: null,
      errorMessage: null,
    };
  } catch (firstErr) {
    const firstKind = classifyPlayFailure(firstErr, video);
    if (firstKind === 'aborted') {
      return {
        started: false,
        mutedFallback: false,
        failureKind: 'aborted',
        errorMessage: null,
      };
    }
    if (firstKind === 'media_error') {
      return {
        started: false,
        mutedFallback: false,
        failureKind: 'media_error',
        errorMessage:
          firstErr instanceof Error ? firstErr.message : String(firstErr ?? ''),
      };
    }

    // Step 2: Muted autoplay fallback if unmuted autoplay was blocked
    if (!video.muted) {
      try {
        video.muted = true;
        await video.play();
        return {
          started: true,
          mutedFallback: true,
          failureKind: null,
          errorMessage: null,
        };
      } catch (mutedErr) {
        const mutedKind = classifyPlayFailure(mutedErr, video);
        return {
          started: false,
          mutedFallback: true,
          failureKind: mutedKind,
          errorMessage:
            mutedErr instanceof Error ? mutedErr.message : String(mutedErr ?? ''),
        };
      }
    }

    return {
      started: false,
      mutedFallback: false,
      failureKind: firstKind,
      errorMessage:
        firstErr instanceof Error ? firstErr.message : String(firstErr ?? ''),
    };
  }
}

/**
 * Blocks keyboard shortcuts that could pause, seek, or skip an unskippable cinematic.
 */
export function swallowCinematicKeyEvent(e: KeyboardEvent): void {
  if (
    e.key === 'Escape' ||
    e.key === ' ' ||
    e.key === 'Enter' ||
    e.key === 'ArrowRight' ||
    e.key === 'ArrowLeft' ||
    e.key === 'k' ||
    e.key === 'K'
  ) {
    e.preventDefault();
    e.stopPropagation();
  }
}

/**
 * Releases HTMLVideoElement buffers and Android WebView hardware decoder surfaces
 * cleanly when the cinematic player unmounts.
 */
export function releaseVideoElement(video: HTMLVideoElement | null): void {
  if (!video) return;
  try {
    video.pause();
    video.removeAttribute('src');
    const sources = video.querySelectorAll('source');
    sources.forEach((srcEl) => {
      srcEl.removeAttribute('src');
    });
    video.load();
  } catch {
    // Best-effort cleanup on unmount
  }
}
