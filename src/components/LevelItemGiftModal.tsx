import React, { useEffect, useRef } from 'react';
import { Gift, Sparkles } from 'lucide-react';
import type { AbilityId } from '../game/abilities';
import {
  ITEM_INTRO_AUTO_DISMISS_MS,
  type LevelItemGiftDefinition,
} from '../game/levelItemGifts';
import { ShopItemArt } from './ShopItemArt';

interface LevelItemGiftModalProps {
  gift: LevelItemGiftDefinition;
  currentStock: number;
  /** Called automatically after ~2.8s (or when dismissed) to resume gameplay right where it paused */
  onAutoContinue?: () => void;
  onUse?: () => void;
  onSkip?: () => void;
}

interface ItemVisualAccent {
  readonly testKey: string;
  readonly ringBorder: string;
  readonly auraBg: string;
  readonly glowShadow: string;
  readonly badgeBg: string;
  readonly progressGradient: string;
  readonly effectSvg: React.ReactNode;
}

function getItemVisualAccent(abilityId: AbilityId): ItemVisualAccent {
  switch (abilityId) {
    case 'ability_magic_lantern':
      return {
        testKey: 'frost_aura',
        ringBorder: 'border-[#67E8F9]',
        auraBg: 'bg-[radial-gradient(circle_at_50%_45%,rgba(103,232,249,0.42),rgba(14,42,58,0.92)_72%)]',
        glowShadow: 'shadow-[0_0_26px_rgba(56,189,248,0.55),inset_0_0_16px_rgba(165,243,252,0.35)]',
        badgeBg: 'from-[#0E7490] to-[#164E63]',
        progressGradient: 'from-[#67E8F9] via-[#38BDF8] to-[#FDE047]',
        effectSvg: (
          <svg
            viewBox="0 0 96 96"
            className="pointer-events-none absolute -inset-2.5 h-[calc(100%+20px)] w-[calc(100%+20px)] animate-pulse"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="48" cy="48" r="42" stroke="#67E8F9" strokeWidth="1.8" strokeDasharray="5 5" opacity="0.7" />
            <path d="M16 26 L20 22 M76 24 L80 28 M20 74 L16 70 M78 72 L74 76" stroke="#CFFAFE" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="48" cy="6" r="2.6" fill="#A5F3FC" />
            <circle cx="90" cy="48" r="2.2" fill="#67E8F9" />
            <circle cx="6" cy="48" r="2.2" fill="#67E8F9" />
          </svg>
        ),
      };
    case 'ability_hourglass':
      return {
        testKey: 'time_ripple',
        ringBorder: 'border-[#5EEAD4]',
        auraBg: 'bg-[radial-gradient(circle_at_50%_45%,rgba(45,212,191,0.38),rgba(24,33,56,0.94)_72%)]',
        glowShadow: 'shadow-[0_0_26px_rgba(45,212,191,0.5),inset_0_0_16px_rgba(253,230,138,0.28)]',
        badgeBg: 'from-[#0F766E] to-[#134E4A]',
        progressGradient: 'from-[#2DD4BF] via-[#FDE047] to-[#F59E0B]',
        effectSvg: (
          <svg
            viewBox="0 0 96 96"
            className="pointer-events-none absolute -inset-2.5 h-[calc(100%+20px)] w-[calc(100%+20px)] animate-pulse"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="48" cy="48" r="41" stroke="#5EEAD4" strokeWidth="2" strokeDasharray="12 6" opacity="0.75" />
            <circle cx="48" cy="48" r="35" stroke="#FDE68A" strokeWidth="1.2" strokeDasharray="4 8" opacity="0.65" />
            <circle cx="24" cy="14" r="2.2" fill="#FDE047" />
            <circle cx="74" cy="82" r="2.2" fill="#5EEAD4" />
          </svg>
        ),
      };
    case 'ability_magic_net':
      return {
        testKey: 'emerald_net',
        ringBorder: 'border-[#34D399]',
        auraBg: 'bg-[radial-gradient(circle_at_50%_45%,rgba(52,211,153,0.4),rgba(13,38,34,0.94)_72%)]',
        glowShadow: 'shadow-[0_0_26px_rgba(16,185,129,0.52),inset_0_0_16px_rgba(167,243,208,0.3)]',
        badgeBg: 'from-[#047857] to-[#064E3B]',
        progressGradient: 'from-[#34D399] via-[#5EEAD4] to-[#FDE047]',
        effectSvg: (
          <svg
            viewBox="0 0 96 96"
            className="pointer-events-none absolute -inset-2.5 h-[calc(100%+20px)] w-[calc(100%+20px)] animate-pulse"
            fill="none"
            aria-hidden="true"
          >
            <path d="M18 18 L78 78 M78 18 L18 78" stroke="#6EE7B7" strokeWidth="1.1" opacity="0.45" />
            <rect x="12" y="12" width="72" height="72" rx="22" stroke="#34D399" strokeWidth="2" strokeDasharray="6 4" opacity="0.78" />
            <circle cx="14" cy="48" r="2.3" fill="#A7F3D0" />
            <circle cx="82" cy="48" r="2.3" fill="#A7F3D0" />
          </svg>
        ),
      };
    case 'ability_swamp_shield':
      return {
        testKey: 'shield_barrier',
        ringBorder: 'border-[#2DD4BF]',
        auraBg: 'bg-[radial-gradient(circle_at_50%_45%,rgba(45,212,191,0.42),rgba(15,34,54,0.94)_72%)]',
        glowShadow: 'shadow-[0_0_28px_rgba(20,184,166,0.55),inset_0_0_16px_rgba(153,246,228,0.34)]',
        badgeBg: 'from-[#0D9488] to-[#115E59]',
        progressGradient: 'from-[#2DD4BF] via-[#60A5FA] to-[#FDE047]',
        effectSvg: (
          <svg
            viewBox="0 0 96 96"
            className="pointer-events-none absolute -inset-2.5 h-[calc(100%+20px)] w-[calc(100%+20px)] animate-pulse"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="48" cy="48" r="43" stroke="#2DD4BF" strokeWidth="2.4" opacity="0.82" />
            <circle cx="48" cy="48" r="37" stroke="#99F6E4" strokeWidth="1.2" opacity="0.55" />
          </svg>
        ),
      };
    case 'ability_gold_magnet':
    default:
      return {
        testKey: 'gold_magnet_pulse',
        ringBorder: 'border-[#FACC15]',
        auraBg: 'bg-[radial-gradient(circle_at_50%_45%,rgba(250,204,21,0.42),rgba(48,26,12,0.94)_72%)]',
        glowShadow: 'shadow-[0_0_28px_rgba(250,204,21,0.58),inset_0_0_16px_rgba(254,240,138,0.35)]',
        badgeBg: 'from-[#B45309] to-[#78350F]',
        progressGradient: 'from-[#FDE047] via-[#F59E0B] to-[#34D399]',
        effectSvg: (
          <svg
            viewBox="0 0 96 96"
            className="pointer-events-none absolute -inset-2.5 h-[calc(100%+20px)] w-[calc(100%+20px)] animate-pulse"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="48" cy="48" r="42" stroke="#FACC15" strokeWidth="2" strokeDasharray="8 5" opacity="0.82" />
            <circle cx="16" cy="24" r="2.6" fill="#FEF08A" />
            <circle cx="80" cy="24" r="2.2" fill="#FDE047" />
            <circle cx="80" cy="74" r="2.6" fill="#FEF08A" />
            <circle cx="16" cy="74" r="2.2" fill="#FDE047" />
          </svg>
        ),
      };
  }
}

export function LevelItemGiftModal({
  gift,
  currentStock,
  onAutoContinue,
  onUse,
  onSkip,
}: LevelItemGiftModalProps) {
  const completedRef = useRef(false);
  const accent = getItemVisualAccent(gift.abilityId);

  useEffect(() => {
    completedRef.current = false;
    const timer = window.setTimeout(() => {
      if (completedRef.current) return;
      completedRef.current = true;
      if (onAutoContinue) {
        onAutoContinue();
      } else if (onUse) {
        onUse();
      } else {
        onSkip?.();
      }
    }, ITEM_INTRO_AUTO_DISMISS_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [gift.level, onAutoContinue, onUse, onSkip]);

  return (
    <div
      data-testid="level-item-gift-modal"
      data-gift-level={gift.level}
      data-gift-ability={gift.abilityId}
      data-gift-effect={accent.testKey}
      data-auto-continue-ms={ITEM_INTRO_AUTO_DISMISS_MS}
      data-non-blocking="true"
      role="status"
      aria-live="polite"
      aria-labelledby="level-item-gift-heading"
      className="pointer-events-none fixed inset-x-0 bottom-[106px] sm:bottom-[124px] z-40 flex justify-center px-3 select-none"
    >
      <div className="swamp-modal-enter relative w-[min(92vw,344px)] rounded-[18px] border-2 border-[#E4B355] bg-gradient-to-b from-[#2F1C50]/95 via-[#22143D]/95 to-[#150C2A]/96 px-3.5 py-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.78),0_0_0_1.5px_rgba(24,12,8,0.88),inset_0_1px_0_rgba(255,232,170,0.36)]">
        <div className="flex items-center gap-3">
          {/* Compact Item Showcase Icon */}
          <div
            data-testid="gift-modal-item-showcase"
            className={`relative flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-xl border-2 ${accent.ringBorder} ${accent.auraBg} ${accent.glowShadow} p-1.5`}
          >
            {accent.effectSvg}
            <ShopItemArt
              itemId={gift.abilityId}
              className="relative z-10 h-10 w-10 drop-shadow-[0_3px_6px_rgba(0,0,0,0.65)]"
            />
          </div>

          {/* Item Tutorial Copy */}
          <div className="min-w-0 flex-1 text-left">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                id="level-item-gift-heading"
                data-testid="gift-modal-heading"
                className="inline-flex items-center gap-1 rounded-md border border-[#FDE68A]/75 bg-gradient-to-b from-[#6C2CB2] to-[#411673] px-2 py-0.5 text-[9.5px] font-black tracking-[0.05em] uppercase text-[#FDE68A] leading-none"
              >
                <Sparkles className="w-3 h-3 shrink-0 text-[#FDE047]" aria-hidden="true" />
                <span>YENİ EŞYA KEŞFEDİLDİ!</span>
              </span>
              <span
                data-testid="gift-modal-stock"
                className="inline-flex items-center rounded-md border border-[#5B2F04] bg-gradient-to-b from-[#FDE047] to-[#D9910F] px-1.5 py-0.5 font-mono-num text-[9.5px] font-black text-[#261404] leading-none"
              >
                Stok: {currentStock}
              </span>
            </div>

            <div className="mt-1 flex items-center gap-1.5">
              <h2
                data-testid="gift-modal-item-name"
                className="font-display text-[14px] font-black text-[#FFF7E2] leading-tight truncate"
              >
                {gift.displayName}
              </h2>
              <span
                className={`inline-flex items-center gap-0.5 rounded border border-[#FDE68A]/45 bg-gradient-to-b ${accent.badgeBg} px-1.5 py-0.5 text-[8.5px] font-extrabold uppercase text-[#FFF6D6] leading-none shrink-0`}
              >
                <Gift className="w-2.5 h-2.5 shrink-0 text-[#FDE047]" aria-hidden="true" />
                <span>{gift.badge}</span>
              </span>
            </div>

            <p
              data-testid="gift-modal-description"
              className="mt-1 text-[11px] font-semibold text-[#F4ECFF] leading-[1.3] break-words"
            >
              {gift.whatItDoes}
            </p>
          </div>
        </div>

        {/* Auto-dismiss progress bar + direct visual cue to highlighted bottom slot */}
        <div className="mt-2 flex items-center gap-2">
          <div
            data-testid="gift-intro-auto-continue-bar"
            aria-hidden="true"
            className="h-1 flex-1 overflow-hidden rounded-full bg-[#170F27] border border-[#C8964C]/55"
          >
            <div
              className={`h-full rounded-full bg-gradient-to-r ${accent.progressGradient}`}
              style={{
                animation: `swampGiftLockProgress ${ITEM_INTRO_AUTO_DISMISS_MS}ms linear forwards`,
              }}
            />
          </div>
          <p
            data-testid="gift-modal-auto-resume-hint"
            className="text-[9.5px] font-extrabold text-[#FDE68A] whitespace-nowrap"
          >
            Parlayan eşyaya dokun ↓
          </p>
        </div>
      </div>
    </div>
  );
}
