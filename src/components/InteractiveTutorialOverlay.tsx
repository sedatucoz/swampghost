import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowUpLeft, Check, Hand, Play, Sparkles } from 'lucide-react';
import {
  TUTORIAL_SKIP_CONFIRM_MESSAGE,
  type OnboardingTutorialStep,
} from '../game/onboardingTutorial';

export interface InteractiveTutorialOverlayProps {
  step: OnboardingTutorialStep | null;
  /** When true, offers a non-blocking Resume vs Skip prompt for players returning mid-tutorial */
  resumePromptVisible?: boolean;
  onResumeTutorial?: () => void;
  onAcknowledgeStep: () => void;
  onSkipTutorial: () => void;
}

/**
 * Non-blocking interactive tutorial overlay for Levels 1–5 + Level 6 completion message.
 * - Keeps the entire swamp play area tappable (pointer-events-none wrapper).
 * - Pressing "Eğitimi Atla" ALWAYS asks for confirmation ("Eğitimi atlamak istediğine emin misin?")
 *   with ATLA and DEVAM ET buttons before permanently skipping.
 * - Supports mid-tutorial Resume vs Skip when a player returns partway through Levels 1–5.
 */
export function InteractiveTutorialOverlay({
  step,
  resumePromptVisible = false,
  onResumeTutorial,
  onAcknowledgeStep,
  onSkipTutorial,
}: InteractiveTutorialOverlayProps) {
  const [skipConfirmOpen, setSkipConfirmOpen] = useState(false);

  useEffect(() => {
    if (!step) {
      setSkipConfirmOpen(false);
    }
  }, [step]);

  useEffect(() => {
    if (!skipConfirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setSkipConfirmOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [skipConfirmOpen]);

  if (!step) return null;

  const confirmDialog = skipConfirmOpen ? (
    <div
      data-testid="tutorial-skip-confirm-modal"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="tutorial-skip-confirm-heading"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#060913]/78 backdrop-blur-[2px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setSkipConfirmOpen(false);
        }
      }}
    >
      <div className="swamp-theme-wood-frame w-full max-w-[356px] rounded-[24px] p-5 text-center text-[#F8F3FF] space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#E5B55C]/80 bg-gradient-to-b from-[#5B2791] to-[#341459] text-[#FDE047] shadow-[0_4px_12px_rgba(0,0,0,0.45)]">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h3
            id="tutorial-skip-confirm-heading"
            data-testid="tutorial-skip-confirm-message"
            className="font-display text-[17px] sm:text-[19px] font-black text-[#FDE68A] leading-snug"
          >
            {TUTORIAL_SKIP_CONFIRM_MESSAGE}
          </h3>
          <p className="text-[11.5px] font-semibold text-[#D9C7F5] leading-snug">
            Eğitimi atlarsan adımlar kalıcı olarak kapatılır ve bir daha otomatik açılmaz.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            data-testid="tutorial-skip-confirm-cancel-btn"
            onClick={() => setSkipConfirmOpen(false)}
            className="swamp-theme-btn-gold min-h-[44px] rounded-xl px-3 py-2 font-display text-[13px] font-black uppercase tracking-[0.03em] cursor-pointer"
          >
            DEVAM ET
          </button>
          <button
            type="button"
            data-testid="tutorial-skip-confirm-accept-btn"
            onClick={() => {
              setSkipConfirmOpen(false);
              onSkipTutorial();
            }}
            className="swamp-theme-btn-purple min-h-[44px] rounded-xl px-3 py-2 font-display text-[13px] font-black uppercase tracking-[0.03em] text-[#FFF6D6] cursor-pointer"
          >
            ATLA
          </button>
        </div>
      </div>
    </div>
  ) : null;

  if (step.isCompletionBanner) {
    return (
      <div
        data-testid="tutorial-level6-complete-banner"
        className="pointer-events-none fixed inset-x-0 top-[118px] sm:top-[128px] z-30 flex justify-center px-3"
      >
        <div className="pointer-events-auto swamp-theme-wood-frame w-full max-w-[368px] rounded-[22px] px-4 py-3.5 text-center shadow-[0_14px_34px_rgba(0,0,0,0.7)]">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E5B55C]/70 bg-[#2E184F] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-[0.1em] text-[#5EEAD4]">
            <Sparkles className="h-3 w-3 text-[#FDE047]" aria-hidden="true" />
            <span>{step.badge}</span>
          </div>
          <h3
            data-testid="tutorial-level6-complete-title"
            className="mt-1.5 font-display text-[19px] sm:text-[21px] font-black text-[#FDE68A] drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]"
          >
            {step.title}
          </h3>
          <p
            data-testid="tutorial-level6-complete-message"
            className="mt-1 text-[12px] sm:text-[12.5px] font-bold text-[#EFE6FF] leading-snug"
          >
            {step.instruction}
          </p>
          <button
            type="button"
            data-testid="tutorial-level6-dismiss-btn"
            onClick={onAcknowledgeStep}
            className="swamp-theme-btn-gold mt-3 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-5 py-1.5 font-display text-[13px] font-black uppercase tracking-[0.04em] cursor-pointer"
          >
            <Check className="h-4 w-4 stroke-[3]" aria-hidden="true" />
            <span>ANLADIM!</span>
          </button>
        </div>
      </div>
    );
  }

  if (resumePromptVisible) {
    return (
      <>
        <div
          data-testid="tutorial-resume-prompt"
          className="pointer-events-none fixed inset-x-0 top-[116px] sm:top-[122px] z-30 flex flex-col items-center px-3"
        >
          <div className="pointer-events-auto relative w-full max-w-[374px] rounded-2xl border-[2px] border-[#E5B55C]/90 bg-gradient-to-b from-[#2B174A]/95 via-[#1C1133]/96 to-[#121D2D]/95 px-3.5 py-3 text-[#F6EEFF] shadow-[0_12px_30px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,232,174,0.3)] backdrop-blur-[2px]">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 rounded-lg border border-[#5EEAD4]/50 bg-[#0F2F2E]/90 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-[0.08em] text-[#99F6E4]">
                <Sparkles className="h-3 w-3 text-[#FDE047]" aria-hidden="true" />
                <span>{step.badge}</span>
              </span>
            </div>
            <h3 className="mt-1.5 font-display text-[15px] font-black text-[#FDE68A] leading-tight">
              Eğitime kaldığın yerden devam etmek ister misin?
            </h3>
            <p className="mt-0.5 text-[11.5px] font-semibold text-[#EAE0FA] leading-snug">
              Sıradaki adım: {step.title}
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="tutorial-resume-continue-btn"
                onClick={() => onResumeTutorial?.()}
                className="swamp-theme-btn-gold inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-black uppercase tracking-wide cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>DEVAM ET</span>
              </button>
              <button
                type="button"
                data-testid="tutorial-resume-skip-btn"
                onClick={() => setSkipConfirmOpen(true)}
                className="swamp-theme-btn-purple inline-flex min-h-[38px] items-center justify-center rounded-xl px-2.5 py-1.5 text-[11px] font-black uppercase tracking-wide text-[#FFF6D6] cursor-pointer"
              >
                EĞİTİMİ ATLA
              </button>
            </div>
          </div>
        </div>
        {confirmDialog}
      </>
    );
  }

  return (
    <>
      <div
        data-testid="interactive-tutorial-overlay"
        data-tutorial-step-id={step.id}
        data-tutorial-level={step.level}
        className="pointer-events-none fixed inset-x-0 top-[116px] sm:top-[122px] z-30 flex flex-col items-center px-3"
      >
        <div className="pointer-events-auto relative w-full max-w-[374px] rounded-2xl border-[2px] border-[#E5B55C]/85 bg-gradient-to-b from-[#2B174A]/94 via-[#1C1133]/96 to-[#121D2D]/95 px-3.5 py-2.5 text-[#F6EEFF] shadow-[0_10px_28px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,232,174,0.28)] backdrop-blur-[2px]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-lg border border-[#5EEAD4]/45 bg-[#0F2F2E]/90 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-[0.08em] text-[#99F6E4]">
              <Sparkles className="h-3 w-3 text-[#FDE047]" aria-hidden="true" />
              <span>{step.badge}</span>
            </span>
            <button
              type="button"
              data-testid="tutorial-skip-btn"
              onClick={() => setSkipConfirmOpen(true)}
              className="text-[10.5px] font-extrabold text-[#C4B5FD] hover:text-[#FDE68A] underline underline-offset-2 cursor-pointer px-1"
            >
              Eğitimi Atla
            </button>
          </div>

          <h3
            data-testid="tutorial-step-title"
            className="mt-1.5 font-display text-[14.5px] sm:text-[15.5px] font-black text-[#FDE68A] leading-tight"
          >
            {step.title}
          </h3>
          <p
            data-testid="tutorial-step-instruction"
            className="mt-0.5 text-[11.5px] font-semibold text-[#EAE0FA] leading-snug"
          >
            {step.instruction}
          </p>

          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-[10.5px] font-extrabold text-[#6EE7B7]">
              {step.cueZone === 'play_area' && (
                <Hand className="h-3.5 w-3.5 text-[#FDE047] animate-bounce" aria-hidden="true" />
              )}
              {step.cueZone === 'escape_counter' && (
                <ArrowUpLeft className="h-3.5 w-3.5 text-[#FCA5A5] animate-pulse" aria-hidden="true" />
              )}
              {(step.cueZone === 'ability_bar' || step.cueZone === 'combo_badge') && (
                <ArrowDown className="h-3.5 w-3.5 text-[#5EEAD4] animate-bounce" aria-hidden="true" />
              )}
              <span>{step.requiresActionLabel ?? 'Devam etmek için dokun'}</span>
            </div>

            <button
              type="button"
              data-testid="tutorial-ack-btn"
              onClick={onAcknowledgeStep}
              className="swamp-theme-btn-purple rounded-lg px-2.5 py-1 text-[10.5px] font-black text-[#FFF6D6] cursor-pointer whitespace-nowrap"
            >
              Anladım
            </button>
          </div>
        </div>
      </div>
      {confirmDialog}
    </>
  );
}
