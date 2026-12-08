import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  swallowCinematicKeyEvent,
  type VideoDiagnosticSnapshot,
  type VideoFailureKind,
} from '../game/cinematicMedia';
import {
  computeIntroVideoVolume,
  INTRO_CINEMATIC_FALLBACK_SRC,
  INTRO_CINEMATIC_PRIMARY_SRC,
  markIntroCinematicStarted,
} from '../game/introCinematic';

interface OpeningCinematicPlayerProps {
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
  onComplete: () => void;
}

const OPENING_CINEMATIC_SOURCES: readonly string[] = [
  INTRO_CINEMATIC_PRIMARY_SRC,
  INTRO_CINEMATIC_FALLBACK_SRC,
];

/**
 * Full-screen unskippable first-launch opening cinematic player (Android WebView hardened).
 * - Strictly isolated from per-difficulty intro records and world map transitions.
 * - No Skip/Atla/Geç button, no seek bar, no native controls, no keyboard bypass.
 * - Preserves exact 9:16 video aspect ratio without cropping or distortion.
 * - Verifies media actually loaded before accepting natural `ended`, retries boundedly on
 *   technical failure, and releases hardware decoder buffers cleanly on unmount.
 */
export const OpeningCinematicPlayer: React.FC<OpeningCinematicPlayerProps> = ({
  muted,
  musicVolume,
  sfxVolume,
  onComplete,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const completedOnceRef = useRef(false);
  const hasLoadedMediaRef = useRef(false);
  const isPlayingRef = useRef(false);
  const startedLoggedRef = useRef(false);
  const retryStateRef = useRef(createInitialCinematicRetryState());
  const retryTimerRef = useRef<number | null>(null);
  const loadTimeoutRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);
  const mutedRef = useRef(muted);
  const targetVolumeRef = useRef(computeIntroVideoVolume(muted, musicVolume, sfxVolume));

  const [exiting, setExiting] = useState(false);
  const [autoplayMutedFallback, setAutoplayMutedFallback] = useState(false);
  const [needsGesturePlay, setNeedsGesturePlay] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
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
    if (completedOnceRef.current) return;
    const video = videoRef.current;
    if (!video || !isValidCinematicCompletion(video, hasLoadedMediaRef.current)) {
      return;
    }
    completedOnceRef.current = true;
    clearScheduledTimers();
    setExiting(true);
    finishTimerRef.current = window.setTimeout(() => {
      onComplete();
    }, 320);
  }, [clearScheduledTimers, onComplete]);

  const handleTechnicalFailure = useCallback(
    (kind: VideoFailureKind, extraMessage?: string) => {
      if (completedOnceRef.current) return;
      const video = videoRef.current;
      if (!video) return;

      clearScheduledTimers();
      const attemptNum =
        retryStateRef.current.autoAttempts + retryStateRef.current.manualAttempts;
      const diagnostic = collectVideoDiagnostics(
        'opening_cinematic',
        kind,
        video,
        attemptNum,
        extraMessage
      );
      logVideoDiagnostic(diagnostic);

      const decision = evaluateCinematicFailure(retryStateRef.current, diagnostic);
      retryStateRef.current = decision.nextState;

      if (decision.action === 'auto_retry') {
        retryTimerRef.current = window.setTimeout(() => {
          retryTimerRef.current = null;
          if (completedOnceRef.current) return;
          hasLoadedMediaRef.current = false;
          isPlayingRef.current = false;
          setReloadNonce((n) => n + 1);
        }, decision.delayMs);
      } else {
        setNeedsGesturePlay(false);
        setErrorSnapshot(diagnostic);
      }
    },
    [clearScheduledTimers]
  );

  const handleManualRetry = useCallback(() => {
    if (completedOnceRef.current) return;
    clearScheduledTimers();
    retryStateRef.current = beginManualCinematicRetry(retryStateRef.current);
    hasLoadedMediaRef.current = false;
    isPlayingRef.current = false;
    setErrorSnapshot(null);
    setNeedsGesturePlay(false);
    setAutoplayMutedFallback(false);
    setReloadNonce((n) => n + 1);
  }, [clearScheduledTimers]);

  // Block any keyboard shortcut from interfering with or bypassing the opening cinematic
  useEffect(() => {
    window.addEventListener('keydown', swallowCinematicKeyEvent, { capture: true });
    return () =>
      window.removeEventListener('keydown', swallowCinematicKeyEvent, { capture: true });
  }, []);

  // Keep live video volume synced with app audio settings without restarting playback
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

  // Clean up timers & release hardware video decoders on unmount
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

  // Automatic playback start on first mount & controlled retries
  useEffect(() => {
    const video = videoRef.current;
    if (!video || errorSnapshot) return;

    if (!startedLoggedRef.current) {
      startedLoggedRef.current = true;
      markIntroCinematicStarted();
    }

    let cancelled = false;
    let playAttemptInFlight = false;

    const armLoadWatchdog = () => {
      if (loadTimeoutRef.current !== null) {
        window.clearTimeout(loadTimeoutRef.current);
      }
      loadTimeoutRef.current = window.setTimeout(() => {
        if (cancelled || completedOnceRef.current || isPlayingRef.current) return;
        if (!hasLoadedMediaRef.current || video.readyState < 2) {
          handleTechnicalFailure(
            'load_timeout',
            'Açılış videosu zaman aşımına uğradı.'
          );
        }
      }, CINEMATIC_LOAD_TIMEOUT_MS);
    };

    const runPlayAttempt = async () => {
      if (cancelled || completedOnceRef.current || playAttemptInFlight) return;
      playAttemptInFlight = true;
      try {
        const res = await attemptCinematicPlayback(
          video,
          mutedRef.current,
          targetVolumeRef.current
        );
        if (cancelled || completedOnceRef.current) return;

        if (res.started) {
          setNeedsGesturePlay(false);
          if (res.mutedFallback && !mutedRef.current && targetVolumeRef.current > 0) {
            setAutoplayMutedFallback(true);
          }
          return;
        }
        if (res.failureKind === 'aborted') return;
        if (res.failureKind === 'autoplay_blocked') {
          if (loadTimeoutRef.current !== null) {
            window.clearTimeout(loadTimeoutRef.current);
            loadTimeoutRef.current = null;
          }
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
      if (video.paused && !video.ended && !completedOnceRef.current) {
        void runPlayAttempt();
      }
    };

    const onCanPlay = () => {
      if (cancelled) return;
      hasLoadedMediaRef.current = true;
      if (video.paused && !video.ended && !completedOnceRef.current) {
        void runPlayAttempt();
      }
    };

    const onPlaying = () => {
      if (cancelled) return;
      hasLoadedMediaRef.current = true;
      isPlayingRef.current = true;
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
      if (cancelled || completedOnceRef.current) return;
      isPlayingRef.current = false;
      handleTechnicalFailure('media_error');
    };

    const onStalled = () => {
      if (cancelled || completedOnceRef.current) return;
      if (!isPlayingRef.current) armLoadWatchdog();
    };

    const onWaiting = () => {
      if (cancelled || completedOnceRef.current) return;
      if (!isPlayingRef.current) armLoadWatchdog();
    };

    const onPause = () => {
      if (cancelled || completedOnceRef.current || video.ended) return;
      if (document.visibilityState === 'visible' && hasLoadedMediaRef.current) {
        void runPlayAttempt();
      }
    };

    const onVisibilityChange = () => {
      if (
        !cancelled &&
        !completedOnceRef.current &&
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

    if (reloadNonce > 0) {
      try {
        video.currentTime = 0;
        video.load();
      } catch {
        // Ignore seek/load exceptions on uninitialized element
      }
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
  }, [errorSnapshot, finishNaturally, handleTechnicalFailure, reloadNonce]);

  // Tapping during muted-autoplay fallback unlocks audio seamlessly WITHOUT skipping or pausing
  const handleSurfaceInteraction = useCallback(() => {
    const video = videoRef.current;
    if (!video || completedOnceRef.current || errorSnapshot) return;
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
  }, [autoplayMutedFallback, errorSnapshot, handleTechnicalFailure]);

  const lastSourceIndex = OPENING_CINEMATIC_SOURCES.length - 1;

  return (
    <div
      data-testid="opening-cinematic-overlay"
      data-exiting={exiting ? 'true' : 'false'}
      data-error={errorSnapshot ? 'true' : 'false'}
      onClick={handleSurfaceInteraction}
      onContextMenu={(e) => e.preventDefault()}
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-black overflow-hidden select-none transition-opacity duration-300 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <video
        key={`opening-${reloadNonce}`}
        ref={videoRef}
        data-testid="opening-cinematic-video"
        playsInline
        autoPlay
        preload="auto"
        disablePictureInPicture
        controls={false}
        controlsList="nodownload noplaybackrate nofullscreen"
        onContextMenu={(e) => e.preventDefault()}
        className={`w-full h-full object-contain bg-black pointer-events-none ${
          errorSnapshot ? 'opacity-20' : 'opacity-100'
        }`}
      >
        {OPENING_CINEMATIC_SOURCES.map((src, idx) => (
          <source
            key={src}
            src={src}
            type="video/mp4"
            onError={
              idx === lastSourceIndex
                ? () => {
                    handleTechnicalFailure(
                      'media_error',
                      `Açılış videosu kaynağı yüklenemedi: ${src}`
                    );
                  }
                : undefined
            }
          />
        ))}
      </video>

      {needsGesturePlay && !errorSnapshot && (
        <div
          data-testid="opening-cinematic-gesture-prompt"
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
            Açılış Videosunu Başlat
          </button>
        </div>
      )}

      {errorSnapshot && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="opening-cinematic-error-title"
          data-testid="opening-cinematic-error"
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-0 flex items-center justify-center bg-[#0D1310]/90 px-5"
        >
          <div className="w-full max-w-sm rounded-2xl border-2 border-[#B9873E] bg-[#231912] p-5 text-center shadow-2xl">
            <h2
              id="opening-cinematic-error-title"
              className="text-lg font-extrabold text-[#FDF5DF]"
            >
              Açılış Videosu Başlatılamadı
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#DDD0B6]">
              Açılış videosu şu anda oynatılamadı. Tekrar yüklemek için dokun.
            </p>
            <button
              type="button"
              data-testid="opening-cinematic-retry-btn"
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
