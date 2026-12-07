import React, { useCallback, useEffect, useRef, useState } from 'react';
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

/**
 * Full-screen unskippable first-launch opening cinematic player.
 * - No Skip/Atla/Geç button, no seek bar, no native controls, no keyboard bypass.
 * - Preserves exact 9:16 video aspect ratio without cropping or distortion.
 * - Syncs sound with the existing Swamp Ghost audio settings, gracefully
 *   handling browser autoplay policies while allowing a silent tap to unmute
 *   audio (never pausing or skipping the video).
 * - Transitions smoothly into the Main Menu strictly on natural video end.
 */
export const OpeningCinematicPlayer: React.FC<OpeningCinematicPlayerProps> = ({
  muted,
  musicVolume,
  sfxVolume,
  onComplete,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const completedOnceRef = useRef(false);
  const startedLoggedRef = useRef(false);
  const [exiting, setExiting] = useState(false);
  const [autoplayMutedFallback, setAutoplayMutedFallback] = useState(false);

  const targetVolume = computeIntroVideoVolume(muted, musicVolume, sfxVolume);

  const finishNaturally = useCallback(() => {
    if (completedOnceRef.current) return;
    completedOnceRef.current = true;
    setExiting(true);
    window.setTimeout(() => {
      onComplete();
    }, 320);
  }, [onComplete]);

  // Block any keyboard shortcut from interfering with or bypassing the opening cinematic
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

  // Keep live video volume synced with app audio settings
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

  // Automatic playback start on first mount (with safe autoplay fallback if browser blocks unmuted autoplay)
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (!startedLoggedRef.current) {
      startedLoggedRef.current = true;
      markIntroCinematicStarted();
    }

    let cancelled = false;
    const startPlayback = async () => {
      video.volume = Math.max(0, Math.min(1, targetVolume));
      video.muted = muted || targetVolume <= 0;

      try {
        await video.play();
      } catch {
        if (cancelled) return;
        // Browser autoplay policy blocked unmuted autoplay before first gesture:
        // start muted immediately so playback begins automatically without blocking.
        try {
          video.muted = true;
          if (!muted && targetVolume > 0) {
            setAutoplayMutedFallback(true);
          }
          await video.play();
        } catch {
          // If media playback cannot start at all in a headless/restricted environment,
          // wait for canplay/interaction retry without skipping prematurely.
        }
      }
    };

    void startPlayback();

    // Prevent accidental pausing by OS media controls / focus shifts before completion
    const handlePause = () => {
      if (cancelled || completedOnceRef.current) return;
      if (video.ended) return;
      if (document.visibilityState === 'visible') {
        void video.play().catch(() => {});
      }
    };

    const handleVisibilityChange = () => {
      if (
        !cancelled &&
        !completedOnceRef.current &&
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
  }, [finishNaturally, muted, targetVolume]);

  // Tapping during muted-autoplay fallback unlocks audio seamlessly WITHOUT skipping or pausing
  const handleSurfaceInteraction = useCallback(() => {
    const video = videoRef.current;
    if (!video || completedOnceRef.current) return;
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
      data-testid="opening-cinematic-overlay"
      data-exiting={exiting ? 'true' : 'false'}
      onClick={handleSurfaceInteraction}
      onContextMenu={(e) => e.preventDefault()}
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-black overflow-hidden select-none transition-opacity duration-300 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <video
        ref={videoRef}
        data-testid="opening-cinematic-video"
        playsInline
        autoPlay
        preload="auto"
        disablePictureInPicture
        controls={false}
        controlsList="nodownload noplaybackrate nofullscreen"
        onEnded={finishNaturally}
        onContextMenu={(e) => e.preventDefault()}
        className="w-full h-full object-contain bg-black pointer-events-none"
      >
        <source src={INTRO_CINEMATIC_PRIMARY_SRC} type="video/mp4" />
        <source src={INTRO_CINEMATIC_FALLBACK_SRC} type="video/mp4" />
      </video>
    </div>
  );
};
