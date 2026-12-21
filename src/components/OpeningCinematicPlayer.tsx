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
import { resolvePublicAssetUrl } from '../game/difficultyIntroCinematic';
import {
  canShowOpeningSkipControl,
  computeHoldSkipSnapshot,
  computeIntroVideoVolume,
  createInitialHoldSkipSnapshot,
  createSingleFireGuard,
  INTRO_CINEMATIC_FALLBACK_SRC,
  INTRO_CINEMATIC_PRIMARY_SRC,
  markIntroCinematicStarted,
  OPENING_SKIP_HELPER_TEXT,
  OPENING_SKIP_HOLD_DURATION_MS,
  type HoldSkipSnapshot,
} from '../game/introCinematic';

interface OpeningCinematicPlayerProps {
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
  onComplete: () => void;
}

const TRANSPARENT_POSTER_DATA_URI =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const OPENING_CINEMATIC_SOURCES: readonly string[] = [
  resolvePublicAssetUrl(INTRO_CINEMATIC_PRIMARY_SRC),
  resolvePublicAssetUrl(INTRO_CINEMATIC_FALLBACK_SRC),
];

const RING_RADIUS = 16;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const HOLD_POINTER_SLOP_PX = 28;

/**
 * Full-screen first-launch opening cinematic player (Android WebView hardened).
 * - Strictly isolated from per-difficulty intro records and world map transitions.
 * - Preserves exact 9:16 video aspect ratio without cropping or distortion.
 * - Includes an intentional 6-second continuous hold-to-skip ("ATLA") corner control
 *   that is active strictly while the opening video is playing, resets immediately on
 *   early release, and cleanly stops video + audio to open the main screen once.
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
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const singleFireCompleteRef = useRef(
    createSingleFireGuard(() => {
      onCompleteRef.current();
    })
  );

  // 6-second continuous hold-to-skip tracking refs
  const holdRafRef = useRef<number | null>(null);
  const holdStartPerfRef = useRef<number | null>(null);
  const activeHoldPointerIdRef = useRef<number | null>(null);

  const [exiting, setExiting] = useState(false);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [isVideoFrameReady, setIsVideoFrameReady] = useState(false);
  const [autoplayMutedFallback, setAutoplayMutedFallback] = useState(false);
  const [needsGesturePlay, setNeedsGesturePlay] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [errorSnapshot, setErrorSnapshot] = useState<VideoDiagnosticSnapshot | null>(null);
  const [holdSkip, setHoldSkip] = useState<HoldSkipSnapshot>(() =>
    createInitialHoldSkipSnapshot(OPENING_SKIP_HOLD_DURATION_MS)
  );

  const targetVolume = computeIntroVideoVolume(muted, musicVolume, sfxVolume);
  mutedRef.current = muted;
  targetVolumeRef.current = targetVolume;

  const cancelHoldSkip = useCallback(() => {
    if (holdRafRef.current !== null) {
      window.cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    holdStartPerfRef.current = null;
    activeHoldPointerIdRef.current = null;
    setHoldSkip((prev) =>
      prev.holding || prev.elapsedMs > 0 || prev.progress > 0
        ? createInitialHoldSkipSnapshot(OPENING_SKIP_HOLD_DURATION_MS)
        : prev
    );
  }, []);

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

  const finishBySkip = useCallback(() => {
    if (completedOnceRef.current) return;
    completedOnceRef.current = true;

    if (holdRafRef.current !== null) {
      window.cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    holdStartPerfRef.current = null;
    activeHoldPointerIdRef.current = null;

    clearScheduledTimers();
    if (finishTimerRef.current !== null) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }

    const video = videoRef.current;
    if (video) {
      try {
        video.muted = true;
        video.volume = 0;
        video.pause();
      } catch {
        // Ignore pause/mute exceptions during teardown
      }
      releaseVideoElement(video);
    }

    isPlayingRef.current = false;
    setIsVideoPlaying(false);
    setHoldSkip(computeHoldSkipSnapshot(OPENING_SKIP_HOLD_DURATION_MS, true));
    setExiting(true);
    singleFireCompleteRef.current.trigger();
  }, [clearScheduledTimers]);

  const finishNaturally = useCallback(() => {
    if (completedOnceRef.current) return;
    const video = videoRef.current;
    if (!video || !isValidCinematicCompletion(video, hasLoadedMediaRef.current)) {
      return;
    }
    completedOnceRef.current = true;
    cancelHoldSkip();
    clearScheduledTimers();
    isPlayingRef.current = false;
    setIsVideoPlaying(false);
    setExiting(true);
    finishTimerRef.current = window.setTimeout(() => {
      finishTimerRef.current = null;
      singleFireCompleteRef.current.trigger();
    }, 320);
  }, [cancelHoldSkip, clearScheduledTimers]);

  const handleTechnicalFailure = useCallback(
    (kind: VideoFailureKind, extraMessage?: string) => {
      if (completedOnceRef.current) return;
      const video = videoRef.current;
      if (!video) return;

      cancelHoldSkip();
      clearScheduledTimers();
      isPlayingRef.current = false;
      setIsVideoPlaying(false);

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
          setIsVideoPlaying(false);
          setIsVideoFrameReady(false);
          setReloadNonce((n) => n + 1);
        }, decision.delayMs);
      } else {
        setNeedsGesturePlay(false);
        setErrorSnapshot(diagnostic);
      }
    },
    [cancelHoldSkip, clearScheduledTimers]
  );

  const handleManualRetry = useCallback(() => {
    if (completedOnceRef.current) return;
    cancelHoldSkip();
    clearScheduledTimers();
    retryStateRef.current = beginManualCinematicRetry(retryStateRef.current);
    hasLoadedMediaRef.current = false;
    isPlayingRef.current = false;
    setIsVideoPlaying(false);
    setIsVideoFrameReady(false);
    setErrorSnapshot(null);
    setNeedsGesturePlay(false);
    setAutoplayMutedFallback(false);
    setReloadNonce((n) => n + 1);
  }, [cancelHoldSkip, clearScheduledTimers]);

  // Block any keyboard shortcut from interfering with or bypassing the opening cinematic
  useEffect(() => {
    window.addEventListener('keydown', swallowCinematicKeyEvent, { capture: true });
    return () =>
      window.removeEventListener('keydown', swallowCinematicKeyEvent, { capture: true });
  }, []);

  // Cancel any in-progress hold-to-skip if the window loses focus
  useEffect(() => {
    const onBlur = () => {
      cancelHoldSkip();
    };
    window.addEventListener('blur', onBlur);
    return () => window.removeEventListener('blur', onBlur);
  }, [cancelHoldSkip]);

  // Keep live video volume synced with app audio settings without restarting playback
  useEffect(() => {
    const video = videoRef.current;
    if (!video || completedOnceRef.current) return;
    video.volume = Math.max(0, Math.min(1, targetVolume));
    if (muted || targetVolume <= 0) {
      video.muted = true;
    } else if (!autoplayMutedFallback) {
      video.muted = false;
    }
  }, [muted, targetVolume, autoplayMutedFallback]);

  // Clean up timers, rAF & release hardware video decoders on unmount
  useEffect(() => {
    return () => {
      if (holdRafRef.current !== null) {
        window.cancelAnimationFrame(holdRafRef.current);
        holdRafRef.current = null;
      }
      holdStartPerfRef.current = null;
      activeHoldPointerIdRef.current = null;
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
          if (!video.paused && !video.ended) {
            isPlayingRef.current = true;
            setIsVideoPlaying(true);
          }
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
          isPlayingRef.current = false;
          setIsVideoPlaying(false);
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
      if (video.paused && !video.ended && !completedOnceRef.current) {
        void runPlayAttempt();
      }
    };

    const onCanPlay = () => {
      if (cancelled) return;
      hasLoadedMediaRef.current = true;
      if (video.readyState >= 2) {
        setIsVideoFrameReady(true);
      }
      if (video.paused && !video.ended && !completedOnceRef.current) {
        void runPlayAttempt();
      }
    };

    const onPlaying = () => {
      if (cancelled || completedOnceRef.current) return;
      hasLoadedMediaRef.current = true;
      isPlayingRef.current = true;
      setIsVideoPlaying(true);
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
      setIsVideoPlaying(false);
      finishNaturally();
    };

    const onMediaError = () => {
      if (cancelled || completedOnceRef.current) return;
      isPlayingRef.current = false;
      setIsVideoPlaying(false);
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
      if (document.visibilityState !== 'visible') {
        cancelHoldSkip();
        return;
      }
      if (
        !cancelled &&
        !completedOnceRef.current &&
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
  }, [cancelHoldSkip, errorSnapshot, finishNaturally, handleTechnicalFailure, reloadNonce]);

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
            if (!video.paused && !video.ended) {
              isPlayingRef.current = true;
              setIsVideoPlaying(true);
            }
          } else if (res.failureKind === 'media_error') {
            handleTechnicalFailure('media_error', res.errorMessage ?? undefined);
          }
        }
      );
    }
  }, [autoplayMutedFallback, errorSnapshot, handleTechnicalFailure]);

  const showSkipControl = canShowOpeningSkipControl({
    isVideoPlaying,
    exiting,
    hasError: Boolean(errorSnapshot),
    needsGesturePlay,
    completed: completedOnceRef.current,
  });

  const handleSkipPointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      e.preventDefault();

      if (!showSkipControl || completedOnceRef.current) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (activeHoldPointerIdRef.current !== null) return;

      activeHoldPointerIdRef.current = e.pointerId;
      holdStartPerfRef.current = performance.now();

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failures on older webviews
      }

      setHoldSkip(computeHoldSkipSnapshot(0, true, OPENING_SKIP_HOLD_DURATION_MS));

      const step = () => {
        if (
          completedOnceRef.current ||
          activeHoldPointerIdRef.current === null ||
          holdStartPerfRef.current === null
        ) {
          holdRafRef.current = null;
          return;
        }
        const elapsedMs = performance.now() - holdStartPerfRef.current;
        const snapshot = computeHoldSkipSnapshot(elapsedMs, true, OPENING_SKIP_HOLD_DURATION_MS);
        setHoldSkip(snapshot);

        if (snapshot.completed) {
          holdRafRef.current = null;
          finishBySkip();
          return;
        }
        holdRafRef.current = window.requestAnimationFrame(step);
      };

      holdRafRef.current = window.requestAnimationFrame(step);
    },
    [finishBySkip, showSkipControl]
  );

  const handleSkipPointerMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (activeHoldPointerIdRef.current !== e.pointerId) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const outside =
        e.clientX < rect.left - HOLD_POINTER_SLOP_PX ||
        e.clientX > rect.right + HOLD_POINTER_SLOP_PX ||
        e.clientY < rect.top - HOLD_POINTER_SLOP_PX ||
        e.clientY > rect.bottom + HOLD_POINTER_SLOP_PX;
      if (outside) {
        cancelHoldSkip();
      }
    },
    [cancelHoldSkip]
  );

  const handleSkipPointerEnd = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (activeHoldPointerIdRef.current !== e.pointerId) return;
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }
      if (!completedOnceRef.current) {
        cancelHoldSkip();
      }
    },
    [cancelHoldSkip]
  );

  const handleSkipPointerLeave = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (activeHoldPointerIdRef.current !== e.pointerId) return;
      if (!e.currentTarget.hasPointerCapture?.(e.pointerId) && !completedOnceRef.current) {
        cancelHoldSkip();
      }
    },
    [cancelHoldSkip]
  );

  const lastSourceIndex = OPENING_CINEMATIC_SOURCES.length - 1;
  const ringDashOffset = RING_CIRCUMFERENCE * (1 - holdSkip.progress);

  return (
    <div
      data-testid="opening-cinematic-overlay"
      data-exiting={exiting ? 'true' : 'false'}
      data-frame-ready={isVideoFrameReady ? 'true' : 'false'}
      data-error={errorSnapshot ? 'true' : 'false'}
      onClick={handleSurfaceInteraction}
      onContextMenu={(e) => e.preventDefault()}
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-black overflow-hidden select-none ${
        exiting ? 'pointer-events-none' : ''
      }`}
    >
      <video
        key={`opening-${reloadNonce}`}
        ref={videoRef}
        data-testid="opening-cinematic-video"
        poster={TRANSPARENT_POSTER_DATA_URI}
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

      {showSkipControl && (
        <div className="absolute top-[max(0.85rem,env(safe-area-inset-top))] right-[max(0.85rem,env(safe-area-inset-right))] z-20">
          <button
            type="button"
            data-testid="opening-skip-hold-btn"
            data-holding={holdSkip.holding ? 'true' : 'false'}
            data-remaining-sec={holdSkip.remainingSec}
            data-progress={holdSkip.progress.toFixed(3)}
            aria-label={`ATLA — ${OPENING_SKIP_HELPER_TEXT}`}
            onPointerDown={handleSkipPointerDown}
            onPointerMove={handleSkipPointerMove}
            onPointerUp={handleSkipPointerEnd}
            onPointerCancel={handleSkipPointerEnd}
            onLostPointerCapture={handleSkipPointerEnd}
            onPointerLeave={handleSkipPointerLeave}
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDragStart={(e) => e.preventDefault()}
            className={`relative overflow-hidden flex items-center gap-2 rounded-2xl border-2 px-2.5 py-1.5 backdrop-blur-sm touch-none select-none cursor-pointer transition-colors shadow-[0_6px_18px_rgba(0,0,0,0.6)] ${
              holdSkip.holding
                ? 'border-[#F2C864] bg-[#222B1E]/92'
                : 'border-[#D7A94B]/70 bg-[#141A13]/82 hover:border-[#F2C864]/90'
            }`}
          >
            {/* Horizontal fill sweep behind label for unmistakable feedback even under a thumb */}
            <svg
              aria-hidden="true"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              <defs>
                <linearGradient id="opening-skip-fill-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#D7A94B" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#F2C864" stopOpacity="0.46" />
                </linearGradient>
              </defs>
              <rect
                x="0"
                y="0"
                width={Number((holdSkip.progress * 100).toFixed(2))}
                height="100"
                fill="url(#opening-skip-fill-grad)"
              />
            </svg>

            {/* Circular countdown & ring progress indicator (6 -> 0) */}
            <span className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center">
              <svg
                viewBox="0 0 40 40"
                className="h-9 w-9 -rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx="20"
                  cy="20"
                  r={RING_RADIUS}
                  fill="rgba(16, 22, 16, 0.72)"
                  stroke="rgba(215, 169, 75, 0.28)"
                  strokeWidth="3.5"
                />
                <circle
                  cx="20"
                  cy="20"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="#F2C864"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={ringDashOffset}
                />
              </svg>
              <span
                data-testid="opening-skip-countdown"
                className={`absolute inset-0 flex items-center justify-center font-mono-num text-[14px] font-black leading-none transition-colors ${
                  holdSkip.holding ? 'text-[#FFF7D6]' : 'text-[#E6C57A]'
                }`}
              >
                {holdSkip.remainingSec}
              </span>
            </span>

            {/* ATLA label + helper instruction */}
            <span className="relative z-10 flex flex-col items-start text-left pr-0.5">
              <span className="text-[12px] font-extrabold tracking-[0.12em] uppercase text-[#FDF5DF] leading-none">
                ATLA
              </span>
              <span
                data-testid="opening-skip-helper"
                className="mt-0.5 text-[10px] font-semibold text-[#DDD0B6] leading-tight whitespace-nowrap"
              >
                {OPENING_SKIP_HELPER_TEXT}
              </span>
            </span>
          </button>
        </div>
      )}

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

