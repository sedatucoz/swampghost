import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { DifficultyId } from '../game/difficulty';
import {
  DIFFICULTY_INTRO_VIDEO_SRC,
  markDifficultyIntroStarted,
} from '../game/difficultyIntroCinematic';
import { computeIntroVideoVolume } from '../game/introCinematic';

interface DifficultyIntroPlayerProps {
  difficulty: DifficultyId;
  muted: boolean;
  musicVolume: number;
  sfxVolume: number;
  onComplete: (difficulty: DifficultyId) => void;
  onPlaybackError: () => void;
}

/**
 * Full-screen unskippable per-difficulty first-entry intro video player.
 * - Independent from the main 45s app opening cinematic.
 * - Zero Skip/Atla/Geç/Close buttons, zero native controls, zero keyboard bypass.
 * - Preserves natural vertical video aspect ratio cleanly on all mobile & desktop screens.
 * - Syncs audio volume with the existing Swamp Ghost sound settings.
 * - Marks difficulty completed strictly on natural `ended`; technical playback
 *   errors abort back to menu WITHOUT marking completed so it replays next start.
 */
export const DifficultyIntroPlayer: React.FC<DifficultyIntroPlayerProps> = ({
  difficulty,
  muted,
  musicVolume,
  sfxVolume,
  onComplete,
  onPlaybackError,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const finishedRef = useRef(false);
  const startedLoggedRef = useRef(false);
  const [exiting, setExiting] = useState(false);
  const [autoplayMutedFallback, setAutoplayMutedFallback] = useState(false);

  const targetVolume = computeIntroVideoVolume(muted, musicVolume, sfxVolume);

  const finishNaturally = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setExiting(true);
    window.setTimeout(() => {
      onComplete(difficulty);
    }, 280);
  }, [difficulty, onComplete]);

  const handleMediaError = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    // Never mark completed on technical playback failure; return cleanly so next Start retries
    onPlaybackError();
  }, [onPlaybackError]);

  // Block keyboard shortcuts so player cannot skip or pause the difficulty intro
  useEffect(() => {
    const swallowKey = (e: KeyboardEvent) => {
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
    };
    window.addEventListener('keydown', swallowKey, { capture: true });
    return () => window.removeEventListener('keydown', swallowKey, { capture: true });
  }, []);

  // Keep video audio synced with existing sound settings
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

  // Start automatic playback immediately on mount (launched directly from Start click gesture)
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (!startedLoggedRef.current) {
      startedLoggedRef.current = true;
      markDifficultyIntroStarted(difficulty);
    }

    let cancelled = false;
    const startPlayback = async () => {
      video.volume = Math.max(0, Math.min(1, targetVolume));
      video.muted = muted || targetVolume <= 0;

      try {
        await video.play();
      } catch {
        if (cancelled) return;
        // Fallback to muted autoplay if browser restricted audio despite click gesture
        try {
          video.muted = true;
          if (!muted && targetVolume > 0) {
            setAutoplayMutedFallback(true);
          }
          await video.play();
        } catch {
          // Wait for natural recovery or user tap without prematurely completing
        }
      }
    };

    void startPlayback();

    const handlePause = () => {
      if (cancelled || finishedRef.current) return;
      if (video.ended) return;
      if (document.visibilityState === 'visible') {
        void video.play().catch(() => {});
      }
    };

    const handleVisibilityChange = () => {
      if (
        !cancelled &&
        !finishedRef.current &&
        document.visibilityState === 'visible' &&
        video.paused &&
        !video.ended
      ) {
        void video.play().catch(() => {});
      }
    };

    video.addEventListener('pause', handlePause);
    video.addEventListener('ended', finishNaturally);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      cancelled = true;
      video.removeEventListener('pause', handlePause);
      video.removeEventListener('ended', finishNaturally);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [difficulty, finishNaturally, muted, targetVolume]);

  // Surface tap unlocks audio if muted-fallback was needed, never skipping or pausing
  const handleSurfaceInteraction = useCallback(() => {
    const video = videoRef.current;
    if (!video || finishedRef.current) return;
    if (video.paused && !video.ended) {
      void video.play().catch(() => {});
    }
    if (autoplayMutedFallback && !muted && targetVolume > 0) {
      video.muted = false;
      video.volume = Math.max(0, Math.min(1, targetVolume));
      setAutoplayMutedFallback(false);
    }
  }, [autoplayMutedFallback, muted, targetVolume]);

  return (
    <div
      data-testid="difficulty-intro-overlay"
      data-difficulty={difficulty}
      data-exiting={exiting ? 'true' : 'false'}
      onClick={handleSurfaceInteraction}
      onContextMenu={(e) => e.preventDefault()}
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-black overflow-hidden select-none transition-opacity duration-300 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <video
        ref={videoRef}
        data-testid="difficulty-intro-video"
        data-difficulty={difficulty}
        playsInline
        autoPlay
        preload="auto"
        disablePictureInPicture
        controls={false}
        controlsList="nodownload noplaybackrate nofullscreen"
        onEnded={finishNaturally}
        onError={handleMediaError}
        onContextMenu={(e) => e.preventDefault()}
        className="w-full h-full object-contain bg-black pointer-events-none"
      >
        <source src={DIFFICULTY_INTRO_VIDEO_SRC} type="video/mp4" />
      </video>
    </div>
  );
};
