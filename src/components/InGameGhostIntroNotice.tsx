import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import {
  IN_GAME_GHOST_INTRO_AUTO_DISMISS_MS,
  type LevelGhostIntroEntry,
} from '../game/levelGhostIntros';

export interface InGameGhostIntroNoticeProps {
  entry: LevelGhostIntroEntry;
  autoDismissMs?: number;
  onDismiss: (introId: string) => void;
}

/**
 * Compact, non-obstructive Case B in-game notification for newly unlocked ghosts.
 * Shown ONLY when StartConfirmModal ("Oyuna Başla") did NOT open on a new-ghost level
 * (e.g. direct Level 1 -> Level 2 progression). Gameplay stays cleanly paused while visible
 * and resumes seamlessly when auto-dismissed or acknowledged.
 */
export function InGameGhostIntroNotice({
  entry,
  autoDismissMs = IN_GAME_GHOST_INTRO_AUTO_DISMISS_MS,
  onDismiss,
}: InGameGhostIntroNoticeProps) {
  const dismissedRef = useRef(false);
  const [barRunning, setBarRunning] = useState(false);
  const [backdropReady, setBackdropReady] = useState(false);

  const triggerDismiss = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    onDismiss(entry.introId);
  }, [entry.introId, onDismiss]);

  useEffect(() => {
    dismissedRef.current = false;
    setBarRunning(false);
    setBackdropReady(false);

    const rafId = window.requestAnimationFrame(() => {
      setBarRunning(true);
    });
    const backdropTimer = window.setTimeout(() => {
      setBackdropReady(true);
    }, 600);
    const autoTimer = window.setTimeout(() => {
      triggerDismiss();
    }, autoDismissMs);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(backdropTimer);
      window.clearTimeout(autoTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [entry.introId, autoDismissMs, triggerDismiss]);

  return (
    <div
      data-testid="in-game-ghost-intro-notice"
      data-ghost-intro-id={entry.introId}
      data-ghost-kind={entry.kind}
      data-ghost-level={entry.level}
      role="dialog"
      aria-modal="false"
      aria-labelledby="in-game-ghost-intro-title"
      onClick={() => {
        if (backdropReady) {
          triggerDismiss();
        }
      }}
      className="fixed inset-0 z-[46] flex items-start justify-center px-3 pt-[94px] sm:pt-[106px] pointer-events-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`swamp-modal-enter swamp-theme-wood-frame relative w-[min(86vw,304px)] max-w-[304px] rounded-[20px] px-3 py-2.5 text-left shadow-[0_14px_34px_rgba(4,12,11,0.78),0_0_24px_rgba(45,212,191,0.22)] ${
          entry.isBoss ? 'ring-1 ring-[#F59E0B]/65' : 'ring-1 ring-[#2DD4BF]/50'
        }`}
      >
        {/* Top Header Badge + Level */}
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[9.5px] font-black uppercase tracking-[0.07em] leading-none shadow-sm ${
              entry.isBoss
                ? 'border-[#FDE68A]/75 bg-gradient-to-b from-[#9A3412] to-[#5C1A08] text-[#FEF3C7]'
                : 'border-[#5EEAD4]/60 bg-gradient-to-b from-[#6C2CB2] to-[#411673] text-[#FFF6D6]'
            }`}
          >
            <Sparkles className="w-2.5 h-2.5 shrink-0 text-[#FDE047]" aria-hidden="true" />
            <span>{entry.badgeLabel}</span>
          </span>
          <span className="font-mono-num text-[9.5px] font-extrabold uppercase tracking-[0.06em] text-[#99F6E4]">
            SEVİYE {entry.level}
          </span>
        </div>

        {/* Ghost Artwork + Name & Concise Description */}
        <div className="mt-2 flex items-center gap-2.5">
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border-2 border-[#E2AD4D] bg-gradient-to-b from-[#173940] to-[#0C1D24] p-1 shadow-[0_4px_12px_rgba(0,0,0,0.58),inset_0_1px_0_rgba(255,244,200,0.3)]">
            <img
              src={entry.spriteUrl}
              alt={entry.name}
              className="h-11 w-11 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.6)]"
            />
          </div>

          <div className="min-w-0 flex-1">
            <h2
              id="in-game-ghost-intro-title"
              data-testid="in-game-ghost-intro-name"
              className="font-display text-[14px] font-extrabold text-[#FFF7E2] leading-[1.15] break-words"
            >
              {entry.name}
            </h2>
            <p
              data-testid="in-game-ghost-intro-description"
              className="mt-0.5 text-[11px] font-semibold text-[#E5FAF6] leading-[1.26] break-words"
            >
              {entry.description}
            </p>
          </div>
        </div>

        {/* Bottom Compact Row: Auto-Dismiss Progress + Quick Dismiss Button */}
        <div className="mt-2 flex items-center gap-2">
          <div
            aria-hidden="true"
            className="h-1.5 flex-1 overflow-hidden rounded-full border border-[#C8964C]/45 bg-[#120C22]"
          >
            <div
              className={`h-full rounded-full bg-gradient-to-r from-[#2DD4BF] via-[#5EEAD4] to-[#FDE047] transition-[width] ease-linear duration-[3800ms] ${
                barRunning ? 'w-0' : 'w-full'
              }`}
            />
          </div>
          <button
            type="button"
            data-testid="in-game-ghost-intro-dismiss"
            onClick={triggerDismiss}
            className="swamp-theme-btn-gold shrink-0 rounded-lg px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-[#261404] cursor-pointer"
          >
            TAMAM
          </button>
        </div>
      </div>
    </div>
  );
}
