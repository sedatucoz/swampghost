import React, { useEffect, useState } from 'react';
import { Gift, Sparkles } from 'lucide-react';
import {
  ITEM_INTRO_BUTTON_LOCK_MS,
  type LevelItemGiftDefinition,
} from '../game/levelItemGifts';
import { ShopItemArt } from './ShopItemArt';

interface LevelItemGiftModalProps {
  gift: LevelItemGiftDefinition;
  currentStock: number;
  onUse: () => void;
  onSkip: () => void;
}

export function LevelItemGiftModal({
  gift,
  currentStock,
  onUse,
  onSkip,
}: LevelItemGiftModalProps) {
  const [buttonsLocked, setButtonsLocked] = useState(true);

  useEffect(() => {
    setButtonsLocked(true);
    const timer = window.setTimeout(() => {
      setButtonsLocked(false);
    }, ITEM_INTRO_BUTTON_LOCK_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [gift.level]);

  const handleUseClick = () => {
    if (buttonsLocked) return;
    onUse();
  };

  const handleSkipClick = () => {
    if (buttonsLocked) return;
    onSkip();
  };

  return (
    <div
      data-testid="level-item-gift-modal"
      data-gift-level={gift.level}
      data-gift-ability={gift.abilityId}
      data-buttons-locked={buttonsLocked ? 'true' : 'false'}
      role="dialog"
      aria-modal="true"
      aria-labelledby="level-item-gift-title"
      className="swamp-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#0C1614]/76 px-3 py-3 pointer-events-auto"
    >
      <div className="swamp-modal-enter swamp-theme-wood-frame relative w-[min(78vw,272px)] max-w-[274px] sm:w-[280px] sm:max-w-[280px] rounded-[20px] px-3.5 py-3 text-center">
        {/* Compact Top Gift Badge */}
        <div className="flex justify-center">
          <div className="inline-flex items-center gap-1 rounded-lg border border-[#FDE68A]/70 bg-gradient-to-b from-[#6C2CB2] to-[#411673] px-2.5 py-0.5 text-[9.5px] font-black tracking-[0.07em] uppercase text-[#FFF6D6] leading-none shadow-sm">
            <Gift className="w-3 h-3 shrink-0 text-[#FDE047]" aria-hidden="true" />
            <span className="truncate">{gift.badge}</span>
          </div>
        </div>

        {/* Centered Item Icon + Name + Stock */}
        <div className="mt-2.5 flex flex-col items-center">
          <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#E2AD4D] bg-gradient-to-b from-[#17363E] to-[#0D1E26] p-2 shadow-[0_6px_16px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,244,200,0.3)]">
            <ShopItemArt itemId={gift.abilityId} className="h-11 w-11" />
          </div>

          <h2
            id="level-item-gift-title"
            data-testid="gift-modal-item-name"
            className="mt-2 font-display text-[15px] font-extrabold text-[#FFF7E2] leading-[1.15] break-words"
          >
            {gift.displayName}
          </h2>

          <span
            data-testid="gift-modal-stock"
            className="mt-1 inline-flex items-center rounded-md border border-[#5B2F04] bg-gradient-to-b from-[#FDE047] to-[#D9910F] px-2 py-0.5 font-mono-num text-[10px] font-black text-[#261404] leading-none shadow-sm"
          >
            Stok: {currentStock}
          </span>
        </div>

        {/* Short, Direct Description Directly Below the Icon */}
        <div className="mt-2.5 rounded-xl border border-[#C8964C]/55 bg-[#2A1A45]/90 px-3 py-2 text-center">
          <p
            data-testid="gift-modal-description"
            className="text-[11.5px] font-semibold text-[#F4ECFF] leading-[1.3] break-words"
          >
            {gift.whatItDoes}
          </p>
        </div>

        {/* Smooth 2-second button unlock indicator */}
        {buttonsLocked && (
          <div
            data-testid="gift-intro-lock-bar"
            aria-hidden="true"
            className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#170F27] border border-[#C8964C]/50"
          >
            <div className="swamp-gift-lock-progress h-full rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#FDE047]" />
          </div>
        )}

        {/* Actions: KULLAN (Primary) & ATLA (Secondary) — strictly locked for first 2 seconds */}
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="gift-intro-skip-btn"
            disabled={buttonsLocked}
            aria-disabled={buttonsLocked}
            onClick={handleSkipClick}
            className={`swamp-theme-btn-purple rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#FFF6D6] transition-opacity ${
              buttonsLocked
                ? 'opacity-45 cursor-not-allowed pointer-events-none'
                : 'cursor-pointer'
            }`}
          >
            ATLA
          </button>
          <button
            type="button"
            data-testid="gift-intro-use-btn"
            disabled={buttonsLocked}
            aria-disabled={buttonsLocked}
            onClick={handleUseClick}
            className={`swamp-theme-btn-gold flex items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-black uppercase tracking-wider text-[#261404] transition-opacity ${
              buttonsLocked
                ? 'opacity-45 cursor-not-allowed pointer-events-none'
                : 'cursor-pointer'
            }`}
          >
            <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>KULLAN</span>
          </button>
        </div>
      </div>
    </div>
  );
}
