import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DIFFICULTY_PROFILES,
  type DifficultyId,
} from '../game/difficulty';
import {
  attemptCinematicPlayback,
  beginManualCinematicRetry,
  CINEMATIC_LOAD_TIMEOUT_MS,
  collectVideoDiagnostics,
  createInitialCinematicRetryState,
  evaluateCinematicFailure,
  isValidCinematicCompletion,
  logVideoDiagnostic,
  releaseVideoElement,
  resolveFirstPlayableVideoSource,
  swallowCinematicKeyEvent,
  type VideoDiagnosticSnapshot,
  type VideoFailureKind,
  type VideoProbeDiagnosticsOverride,
  type VideoSourceProbeResult,
} from '../game/cinematicMedia';
import {
  getDifficultyIntroVideoSources,
  markDifficultyIntroStarted,
} from '../game/difficultyIntroCinematic';
import { computeIntroVideoVolume } from '../game/introCinematic';

interface DifficultyIntroPlayerProps {
  difficulty: DifficultyId;
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
  onComplete: (difficulty: DifficultyId) => void;
  onDiagnosticError?: (diagnostic: VideoDiagnosticSnapshot) => void;
}

const TRANSPARENT_POSTER_DATA_URI =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/**
 * Full-screen unskippable per-difficulty first-entry intro video player
 * (AI Studio Preview, Vite Production & Android WebView hardened).
 * - Independent from the main 45s app opening cinematic.
 * - Resolves asset URLs via `import.meta.env.BASE_URL` (safe under root, subpath, and Capacitor).
 * - Probes video URL accessibility via HTTP HEAD (with GET Range fallback) to separate
 *   HTTP 404/403/500, SPA text/html fallback, and empty files from codec/decode failures.
 * - Never marks completed unless the media genuinely loaded and reached natural `ended`.
 * - On unrecoverable failure: NEVER auto-returns to Main Menu, NEVER marks completed,
 *   NEVER opens the map, shows the real root cause, and keeps manual Retry with ZERO Skip button.
 */
export const DifficultyIntroPlayer: React.FC<DifficultyIntroPlayerProps> = ({
  difficulty,
  muted,
  musicVolume,
  sfxVolume,
  onComplete,
  onDiagnosticError,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const finishedRef = useRef(false);
  const hasLoadedMediaRef = useRef(false);
  const isPlayingRef = useRef(false);
  const startedLoggedRef = useRef(false);
  const retryStateRef = useRef(createInitialCinematicRetryState());
  const retryTimerRef = useRef<number | null>(null);
  const loadTimeoutRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);
  const lastProbeRef = useRef<VideoSourceProbeResult | null>(null);
  const mutedRef = useRef(muted);
  const targetVolumeRef = useRef(computeIntroVideoVolume(muted, musicVolume, sfxVolume));

  const candidateSources = useMemo(() => getDifficultyIntroVideoSources(), []);

  const [exiting, setExiting] = useState(false);
  const [isVideoFrameReady, setIsVideoFrameReady] = useState(false);
  const [autoplayMutedFallback, setAutoplayMutedFallback] = useState(false);
  const [needsGesturePlay, setNeedsGesturePlay] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [activeSrc, setActiveSrc] = useState<string | null>(null);
  const [errorSnapshot, setErrorSnapshot] = useState<VideoDiagnosticSnapshot | null>(null);

  const targetVolume = computeIntroVideoVolume(muted, musicVolume, sfxVolume);
  mutedRef.current = muted;
  targetVolumeRef.current = targetVolume;

  const clearScheduledTimers = useCallback(() => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (loadTimeoutRef.current !== null) {
      window.clearTimeout(loadTimeoutRef.current);
      loadTimeoutRef.current = null;
    }
  }, []);

  const finishNaturally = useCallback(() => {
    if (finishedRef.current) return;
    const video = videoRef.current;
    if (!video || !isValidCinematicCompletion(video, hasLoadedMediaRef.current)) {
      return;
    }
    finishedRef.current = true;
    clearScheduledTimers();
    setExiting(true);
    finishTimerRef.current = window.setTimeout(() => {
      onComplete(difficulty);
    }, 280);
  }, [clearScheduledTimers, difficulty, onComplete]);

  const toProbeOverride = (
    probe: VideoSourceProbeResult | null
  ): VideoProbeDiagnosticsOverride | null => {
    if (!probe) return null;
    return {
      httpStatus: probe.httpStatus,
      contentType: probe.contentType,
      probeIssue: probe.issue,
      probeReason: probe.reasonTr,
      probedUrl: probe.url,
    };
  };

  const handleTechnicalFailure = useCallback(
    (
      kind: VideoFailureKind,
      extraMessage?: string,
      options?: {
        readonly skipAutoRetry?: boolean;
        readonly probeOverride?: VideoSourceProbeResult | null;
      }
    ) => {
      if (finishedRef.current) return;
      const video = videoRef.current;
      clearScheduledTimers();

      const attemptNum =
        retryStateRef.current.autoAttempts + retryStateRef.current.manualAttempts;
      const effectiveProbe = options?.probeOverride ?? lastProbeRef.current;
      const videoLike = video ?? {
        error: null,
        currentSrc: effectiveProbe?.url ?? '',
        networkState: 3,
        readyState: 0,
        paused: true,
        duration: Number.NaN,
      };

      const diagnostic = collectVideoDiagnostics(
        `difficulty_intro:${difficulty}`,
        kind,
        videoLike,
        attemptNum,
        extraMessage,
        new Date().toISOString(),
        toProbeOverride(effectiveProbe)
      );
      logVideoDiagnostic(diagnostic);
      onDiagnosticError?.(diagnostic);

      if (options?.skipAutoRetry) {
        retryStateRef.current = {
          ...retryStateRef.current,
          fatalError: diagnostic,
        };
        setNeedsGesturePlay(false);
        setErrorSnapshot(diagnostic);
        return;
      }

      const decision = evaluateCinematicFailure(retryStateRef.current, diagnostic);
      retryStateRef.current = decision.nextState;

      if (decision.action === 'auto_retry') {
        retryTimerRef.current = window.setTimeout(() => {
          retryTimerRef.current = null;
          if (finishedRef.current) return;
          hasLoadedMediaRef.current = false;
          isPlayingRef.current = false;
          setIsVideoFrameReady(false);
          setReloadNonce((n) => n + 1);
        }, decision.delayMs);
      } else {
        setNeedsGesturePlay(false);
        setErrorSnapshot(diagnostic);
      }
    },
    [clearScheduledTimers, difficulty, onDiagnosticError]
  );

  const handleManualRetry = useCallback(() => {
    if (finishedRef.current) return;
    clearScheduledTimers();
    retryStateRef.current = beginManualCinematicRetry(retryStateRef.current);
    lastProbeRef.current = null;
    hasLoadedMediaRef.current = false;
    isPlayingRef.current = false;
    setIsVideoFrameReady(false);
    setActiveSrc(null);
    setErrorSnapshot(null);
    setNeedsGesturePlay(false);
    setAutoplayMutedFallback(false);
    setReloadNonce((n) => n + 1);
  }, [clearScheduledTimers]);

  // Block keyboard shortcuts so player cannot skip or pause the difficulty intro
  useEffect(() => {
    window.addEventListener('keydown', swallowCinematicKeyEvent, { capture: true });
    return () =>
      window.removeEventListener('keydown', swallowCinematicKeyEvent, { capture: true });
  }, []);

  // Keep video audio synced with existing sound settings without restarting playback
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = Math.max(0, Math.min(1, targetVolume));
    if (muted || targetVolume <= 0) {
      video.muted = true;
    } else if (!autoplayMutedFallback) {
      video.muted = false;
    }
  }, [muted, targetVolume, autoplayMutedFallback]);

  // Clean up timers & release Android WebView MediaCodec buffers on unmount
  useEffect(() => {
    return () => {
      clearScheduledTimers();
      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
      releaseVideoElement(videoRef.current);
    };
  }, [clearScheduledTimers]);

  // Step 1: Pre-playback HTTP HEAD/GET source verification (detects 404/403/500/text/html cleanly)
  useEffect(() => {
    if (errorSnapshot || finishedRef.current) return;

    if (!startedLoggedRef.current) {
      startedLoggedRef.current = true;
      markDifficultyIntroStarted(difficulty);
    }

    let cancelled = false;
    setIsVideoFrameReady(false);
    setActiveSrc(null);

    void resolveFirstPlayableVideoSource(candidateSources).then((probeSummary) => {
      if (cancelled || finishedRef.current) return;

      if (probeSummary.playableUrl) {
        const matched =
          probeSummary.results.find((r) => r.url === probeSummary.playableUrl) ?? null;
        lastProbeRef.current = matched;
        setActiveSrc(probeSummary.playableUrl);
        return;
      }

      const failure = probeSummary.primaryFailure;
      lastProbeRef.current = failure;
      const isDefinitiveMissingOrBadAsset =
        failure?.issue === 'http_404' ||
        failure?.issue === 'http_403' ||
        failure?.issue === 'invalid_mime' ||
        failure?.issue === 'empty_file';

      handleTechnicalFailure(
        'media_error',
        failure?.reasonTr ?? `Video kaynağı doğrulanamadı: ${candidateSources.join(', ')}`,
        {
          skipAutoRetry: isDefinitiveMissingOrBadAsset,
          probeOverride: failure,
        }
      );
    });

    return () => {
      cancelled = true;
    };
  }, [candidateSources, difficulty, errorSnapshot, handleTechnicalFailure, reloadNonce]);

  // Step 2: Mount / controlled playback lifecycle once a valid video source is resolved
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeSrc || errorSnapshot) return;

    let cancelled = false;
    let playAttemptInFlight = false;

    const armLoadWatchdog = () => {
      if (loadTimeoutRef.current !== null) {
        window.clearTimeout(loadTimeoutRef.current);
      }
      loadTimeoutRef.current = window.setTimeout(() => {
        if (cancelled || finishedRef.current || isPlayingRef.current) return;
        if (!hasLoadedMediaRef.current || video.readyState < 2) {
          handleTechnicalFailure(
            'load_timeout',
            'Zorluk tanıtım videosu zaman aşımına uğradı (kaynak yüklenemedi).'
          );
        }
      }, CINEMATIC_LOAD_TIMEOUT_MS);
    };

    const runPlayAttempt = async () => {
      if (cancelled || finishedRef.current || playAttemptInFlight) return;
      playAttemptInFlight = true;
      try {
        const res = await attemptCinematicPlayback(
          video,
          mutedRef.current,
          targetVolumeRef.current
        );
        if (cancelled || finishedRef.current) return;

        if (res.started) {
          setNeedsGesturePlay(false);
          if (res.mutedFallback && !mutedRef.current && targetVolumeRef.current > 0) {
            setAutoplayMutedFallback(true);
          }
          return;
        }

        if (res.failureKind === 'aborted') {
          return;
        }
        if (res.failureKind === 'autoplay_blocked') {
          if (loadTimeoutRef.current !== null) {
            window.clearTimeout(loadTimeoutRef.current);
            loadTimeoutRef.current = null;
          }
          const diag = collectVideoDiagnostics(
            `difficulty_intro:${difficulty}`,
            'autoplay_blocked',
            video,
            retryStateRef.current.autoAttempts,
            res.errorMessage ?? 'Otomatik oynatma cihaz politikası nedeniyle engellendi.',
            new Date().toISOString(),
            toProbeOverride(lastProbeRef.current)
          );
          logVideoDiagnostic(diag);
          setNeedsGesturePlay(true);
          return;
        }
        handleTechnicalFailure(
          res.failureKind ?? 'play_failed',
          res.errorMessage ?? undefined
        );
      } finally {
        playAttemptInFlight = false;
      }
    };

    const onLoadedMetadata = () => {
      if (cancelled) return;
      if (Number.isFinite(video.duration) && video.duration > 0) {
        hasLoadedMediaRef.current = true;
      }
    };

    const onLoadedData = () => {
      if (cancelled) return;
      hasLoadedMediaRef.current = true;
      if (video.readyState >= 2) {
        setIsVideoFrameReady(true);
      }
      if (video.paused && !video.ended && !finishedRef.current) {
        void runPlayAttempt();
      }
    };

    const onCanPlay = () => {
      if (cancelled) return;
      hasLoadedMediaRef.current = true;
      if (video.readyState >= 2) {
        setIsVideoFrameReady(true);
      }
      if (video.paused && !video.ended && !finishedRef.current) {
        void runPlayAttempt();
      }
    };

    const onPlaying = () => {
      if (cancelled) return;
      hasLoadedMediaRef.current = true;
      isPlayingRef.current = true;
      setIsVideoFrameReady(true);
      setNeedsGesturePlay(false);
      setErrorSnapshot(null);
      if (loadTimeoutRef.current !== null) {
        window.clearTimeout(loadTimeoutRef.current);
        loadTimeoutRef.current = null;
      }
    };

    const onEnded = () => {
      if (cancelled) return;
      isPlayingRef.current = false;
      finishNaturally();
    };

    const onMediaError = () => {
      if (cancelled || finishedRef.current) return;
      isPlayingRef.current = false;
      handleTechnicalFailure('media_error');
    };

    const onStalled = () => {
      if (cancelled || finishedRef.current) return;
      if (!isPlayingRef.current) {
        armLoadWatchdog();
      }
    };

    const onWaiting = () => {
      if (cancelled || finishedRef.current) return;
      if (!isPlayingRef.current) {
        armLoadWatchdog();
      }
    };

    const onPause = () => {
      if (cancelled || finishedRef.current || video.ended) return;
      if (document.visibilityState === 'visible' && hasLoadedMediaRef.current) {
        void runPlayAttempt();
      }
    };

    const onVisibilityChange = () => {
      if (
        !cancelled &&
        !finishedRef.current &&
        document.visibilityState === 'visible' &&
        video.paused &&
        !video.ended &&
        hasLoadedMediaRef.current
      ) {
        void runPlayAttempt();
      }
    };

    video.addEventListener('loadedmetadata', onLoadedMetadata);
    video.addEventListener('loadeddata', onLoadedData);
    video.addEventListener('canplay', onCanPlay);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('ended', onEnded);
    video.addEventListener('error', onMediaError);
    video.addEventListener('stalled', onStalled);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('pause', onPause);
    document.addEventListener('visibilitychange', onVisibilityChange);

    try {
      video.currentTime = 0;
      video.load();
    } catch {
      // Ignore seek/load exceptions on uninitialized element
    }

    armLoadWatchdog();
    void runPlayAttempt();

    return () => {
      cancelled = true;
      if (loadTimeoutRef.current !== null) {
        window.clearTimeout(loadTimeoutRef.current);
        loadTimeoutRef.current = null;
      }
      video.removeEventListener('loadedmetadata', onLoadedMetadata);
      video.removeEventListener('loadeddata', onLoadedData);
      video.removeEventListener('canplay', onCanPlay);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('ended', onEnded);
      video.removeEventListener('error', onMediaError);
      video.removeEventListener('stalled', onStalled);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('pause', onPause);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [activeSrc, difficulty, errorSnapshot, finishNaturally, handleTechnicalFailure, reloadNonce]);

  // Surface tap unlocks audio or starts playback if autoplay was blocked — NEVER skips or pauses
  const handleSurfaceInteraction = useCallback(() => {
    const video = videoRef.current;
    if (!video || finishedRef.current || errorSnapshot || !activeSrc) return;
    if (autoplayMutedFallback && !mutedRef.current && targetVolumeRef.current > 0) {
      video.muted = false;
      video.volume = Math.max(0, Math.min(1, targetVolumeRef.current));
      setAutoplayMutedFallback(false);
    }
    if (video.paused && !video.ended) {
      void attemptCinematicPlayback(video, mutedRef.current, targetVolumeRef.current).then(
        (res) => {
          if (res.started) {
            setNeedsGesturePlay(false);
          } else if (res.failureKind === 'media_error') {
            handleTechnicalFailure('media_error', res.errorMessage ?? undefined);
          }
        }
      );
    }
  }, [activeSrc, autoplayMutedFallback, errorSnapshot, handleTechnicalFailure]);

  const diffProfile = DIFFICULTY_PROFILES[difficulty];

  return (
    <div
      data-testid="difficulty-intro-overlay"
      data-difficulty={difficulty}
      data-exiting={exiting ? 'true' : 'false'}
      data-frame-ready={isVideoFrameReady ? 'true' : 'false'}
      data-error={errorSnapshot ? 'true' : 'false'}
      onClick={handleSurfaceInteraction}
      onContextMenu={(e) => e.preventDefault()}
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-black overflow-hidden select-none ${
        exiting ? 'pointer-events-none' : ''
      }`}
    >
      {activeSrc && (
        <video
          key={`${difficulty}-${reloadNonce}-${activeSrc}`}
          ref={videoRef}
          src={activeSrc}
          poster={TRANSPARENT_POSTER_DATA_URI}
          data-testid="difficulty-intro-video"
          data-difficulty={difficulty}
          playsInline
          autoPlay
          preload="auto"
          disablePictureInPicture
          controls={false}
          controlsList="nodownload noplaybackrate nofullscreen"
          onContextMenu={(e) => e.preventDefault()}
          className={`w-full h-full object-contain bg-black pointer-events-none transition-opacity duration-200 ${
            errorSnapshot
              ? 'opacity-20'
              : exiting || !isVideoFrameReady
              ? 'opacity-0'
              : 'opacity-100'
          }`}
        />
      )}

      {needsGesturePlay && !errorSnapshot && (
        <div
          data-testid="difficulty-intro-gesture-prompt"
          className="absolute inset-0 flex flex-col items-center justify-center bg-black/65 px-6 text-center"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleSurfaceInteraction();
            }}
            className="rounded-2xl border-2 border-[#D7A94B] bg-[#2D1F14]/95 px-7 py-4 text-base font-extrabold text-[#FDF5DF] shadow-xl active:scale-95 transition-transform"
          >
            Tanıtım Videosunu Başlat
          </button>
          <p className="mt-3 max-w-xs text-xs text-[#DFD5BC]/90">
            {diffProfile.label} zorluğu giriş videosunu başlatmak için dokun.
          </p>
        </div>
      )}

      {errorSnapshot && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="difficulty-intro-error-title"
          data-testid="difficulty-intro-error"
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-0 flex items-center justify-center bg-[#0D1310]/90 px-5"
        >
          <div className="w-full max-w-sm rounded-2xl border-2 border-[#B9873E] bg-[#231912] p-5 text-center shadow-2xl">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#E5B85B]">
              {diffProfile.label} Zorluğu · Tanıtım Videosu
            </p>
            <h2
              id="difficulty-intro-error-title"
              className="mt-1.5 text-lg font-extrabold text-[#FDF5DF]"
            >
              Video Başlatılamadı
            </h2>
            <p
              data-testid="difficulty-intro-error-reason"
              className="mt-2 text-sm leading-relaxed text-[#F5DFB0]"
            >
              {errorSnapshot.probeReason || errorSnapshot.errorMessage}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#DDD0B6]/90">
              İlerlemen korunuyor; zorluk kaydı tamamlandı olarak işaretlenmedi.
            </p>
            <p
              data-testid="difficulty-intro-error-detail"
              className="mt-3 rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-[11px] font-mono text-[#C8B99B] break-words whitespace-pre-line text-left"
            >
              Kod: {errorSnapshot.errorCode ?? errorSnapshot.kind} · Ağ:
              {errorSnapshot.networkState} · Hazır:{errorSnapshot.readyState}
              {errorSnapshot.httpStatus != null ? ` · HTTP:${errorSnapshot.httpStatus}` : ''}
              {errorSnapshot.contentType ? ` · MIME:${errorSnapshot.contentType}` : ''}
              {errorSnapshot.currentSrc ? `\nKaynak: ${errorSnapshot.currentSrc}` : ''}
            </p>
            <button
              type="button"
              data-testid="difficulty-intro-retry-btn"
              onClick={handleManualRetry}
              className="mt-4 w-full rounded-xl border-2 border-[#E6B85C] bg-gradient-to-b from-[#6B8E4E] to-[#4A6833] px-5 py-3 text-sm font-extrabold tracking-wide text-[#FFF9E8] shadow-lg active:scale-[0.98] transition-transform"
            >
              Videoyu Tekrar Dene
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
