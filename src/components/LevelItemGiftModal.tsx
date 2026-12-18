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
      <div className="swamp-modal-enter swamp-panel relative w-[min(70vw,252px)] max-w-[254px] sm:w-[264px] sm:max-w-[264px] rounded-xl border-2 border-[var(--color-cream)] px-2.5 py-2.5 text-left shadow-[0_10px_28px_rgba(8,14,18,0.78)]">
        {/* Compact Top Gift Badge */}
        <div className="flex justify-center">
          <div className="inline-flex items-center gap-1 rounded-md bg-[var(--color-cream)] px-2 py-0.5 text-[9px] font-black tracking-[0.07em] uppercase text-[var(--color-dark)] leading-none">
            <Gift className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{gift.badge}</span>
          </div>
        </div>

        {/* Compact Horizontal Item Artwork + Name + Stock */}
        <div className="mt-2 flex items-center gap-2.5">
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[var(--color-cream)] bg-gradient-to-b from-[#2E483E] to-[#1A2D26] p-1.5 shadow-[0_3px_0_rgba(18,22,34,0.85)]">
            <ShopItemArt itemId={gift.abilityId} className="h-9 w-9" />
          </div>

          <div className="min-w-0 flex-1">
            <h2
              id="level-item-gift-title"
              data-testid="gift-modal-item-name"
              className="font-display text-[14px] font-extrabold text-[var(--color-light)] leading-[1.15] break-words"
            >
              {gift.displayName}
            </h2>
            <span
              data-testid="gift-modal-stock"
              className="mt-1 inline-flex items-center rounded border border-[#26180E] bg-[#F6C844] px-1.5 py-0.5 font-mono-num text-[10px] font-black text-[#26180E] leading-none"
            >
              Stok: {currentStock}
            </span>
          </div>
        </div>

        {/* Compact Readable Description + How To Use */}
        <div className="mt-2 space-y-1.5">
          <div className="rounded-lg border border-[var(--color-swamp)] bg-[var(--color-background)]/90 px-2 py-1.5">
            <p className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-[var(--color-cream)] leading-none">
              Ne İşe Yarar?
            </p>
            <p
              data-testid="gift-modal-description"
              className="mt-0.5 text-[11px] font-semibold text-[var(--color-light)] leading-[1.22] break-words"
            >
              {gift.whatItDoes}
            </p>
          </div>

          <div className="rounded-lg border border-[var(--color-swamp)]/85 bg-[#232A3B]/90 px-2 py-1.5">
            <p className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-[#A7F3D0] leading-none">
              Nasıl Kullanılır?
            </p>
            <p
              data-testid="gift-modal-how-to-use"
              className="mt-0.5 text-[11px] font-medium text-[var(--color-cream)] leading-[1.22] break-words"
            >
              {gift.howToUse}
            </p>
          </div>
        </div>

        {/* Smooth 2-second button unlock indicator */}
        {buttonsLocked && (
          <div
            data-testid="gift-intro-lock-bar"
            aria-hidden="true"
            className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[var(--color-background)]/90 border border-[var(--color-swamp)]/60"
          >
            <div className="swamp-gift-lock-progress h-full rounded-full bg-[var(--color-cream)]" />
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
            className={`swamp-btn-secondary rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wider transition-opacity ${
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
            className={`swamp-btn-primary flex items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-black uppercase tracking-wider transition-opacity ${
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
