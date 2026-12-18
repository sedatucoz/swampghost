import React from 'react';
import { Crown } from 'lucide-react';
import type { GhostKind } from '../game/types';
import { SwampGhostSprite } from './SwampGhostSprite';

export type SwampNoticeTone = 'default' | 'boss' | 'tip';

/**
 * Single authoritative geometric standard derived directly from the Bebek Level 1
 * ghost info banner. Applied identically across ALL levels (1–20+) and ALL 5
 * difficulties (Bebek, Çocuk, Ergen, Yetişkin, Usta) so no level banner ever
 * grows taller or wider than Level 1.
 */
export const SWAMP_NOTICE_STANDARD_SPECS = Object.freeze({
  maxWidthPx: 440,
  heightPx: 74,
  spriteSizePx: 40,
  maxMessageLines: 2,
});

export interface SwampNoticeCardProps {
  /** Animation class applied by the caller (e.g., swamp-unlock-banner, swamp-level-banner) */
  animationClassName?: string;
  /** Visual accent tone matching Swamp Ghost's comic theme */
  tone?: SwampNoticeTone;
  /** Compact header badge label (e.g., "SEVİYE 2 · YENİ HAYALET") */
  badge?: string;
  /** Test ID for the header badge when required */
  badgeTestId?: string;
  /** Optional ghost sprite shown on the left side of the horizontal band */
  ghostKind?: GhostKind;
  /** Primary notification heading (kept crisp & readable) */
  title: string;
  titleTestId?: string;
  /** Optional compact inline stat pills beside the title (e.g., "1 Dokunuş", "50 HP") */
  pills?: ReadonlyArray<{
    readonly label: string;
    readonly testId?: string;
    readonly variant?: 'cream' | 'outline' | 'danger';
  }>;
  /** Optional wrapper testId for pills (e.g. boss-intro-hp) */
  pillsGroupTestId?: string;
  /** Short readable description placed horizontally beside the ghost sprite (clamped to 2 lines) */
  message?: string;
  messageTestId?: string;
  /** Kept in props for backwards compatibility; never expands card height beyond Level 1 */
  footnote?: string;
  /** Optional compact warning folded inline beside pills (never adds extra vertical height) */
  warningText?: string;
  warningTestId?: string;
  /** Consolidated gameplay tip displayed inside the same ghost or Boss notification card */
  tipText?: string;
  tipTestId?: string;
  /** Optional dismiss handler */
  onDismiss?: () => void;
  dismissTestId?: string;
  dismissAriaLabel?: string;
  /** Kept in props for backwards compatibility; never inflates banner beyond Level 1 height */
  children?: React.ReactNode;
}

/**
 * Unified slim horizontal Swamp Ghost notification band shared across EVERY level
 * (Levels 1 through final level) and ALL 5 difficulties.
 *
 * When `tipText` is omitted, stays locked to Bebek Level 1's exact 74px height.
 * When `tipText` is consolidated into a ghost/Boss notification (Levels 1–6, 11–15, Boss),
 * expands gently so the full tip text stays crisp, readable, and never clips or overflows.
 */
export function SwampNoticeCard({
  animationClassName = '',
  tone = 'default',
  badge,
  badgeTestId,
  ghostKind,
  title,
  titleTestId,
  pills,
  pillsGroupTestId,
  message,
  messageTestId,
  warningText,
  warningTestId,
  tipText,
  tipTestId,
  onDismiss,
  dismissTestId,
  dismissAriaLabel = 'Bildirimi Kapat',
}: SwampNoticeCardProps) {
  const isBoss = tone === 'boss';
  const isTip = tone === 'tip';
  const hasConsolidatedTip = Boolean(tipText && tipText.trim().length > 0);

  const frameBorderClass = isBoss
    ? '!border-[1.5px] !border-[var(--color-cream)] ring-1 ring-[#F87171]/40'
    : isTip
    ? '!border-[1.5px] !border-[var(--color-cream)]/80'
    : '!border-[1.5px] !border-[var(--color-swamp)]';

  return (
    <div
      data-swamp-notice-card="unified-horizontal"
      data-swamp-notice-standard="level1-ref"
      data-has-consolidated-tip={hasConsolidatedTip ? 'true' : 'false'}
      className={`${animationClassName} swamp-hud-box ${frameBorderClass} relative w-full max-w-[440px] ${
        hasConsolidatedTip
          ? 'min-h-[74px] h-auto max-h-[146px] py-2'
          : 'h-[74px] min-h-[74px] max-h-[74px] py-1.5'
      } rounded-xl px-2.5 text-left overflow-hidden flex items-center shadow-[0_4px_12px_rgba(14,18,28,0.52)]`}
    >
      <div className="flex items-start gap-2 min-w-0 w-full">
        {/* Left: Fixed-size Compact Ghost Sprite Thumbnail (40x40px on all levels) */}
        {ghostKind && (
          <div
            data-swamp-notice-sprite="40"
            className={`w-10 h-10 mt-0.5 rounded-lg bg-[var(--color-background)] border flex items-center justify-center shrink-0 p-[2px] ${
              isBoss ? 'border-[var(--color-cream)]' : 'border-[var(--color-swamp)]'
            }`}
          >
            <SwampGhostSprite kind={ghostKind} className="w-full h-full" />
          </div>
        )}

        {/* Middle: Standardized Compact Metadata + Title + Description + Optional Consolidated Tip */}
        <div className="min-w-0 flex-1 flex flex-col justify-center">
          {/* Top micro-row: badge + inline warning pill + right-aligned close button */}
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <div className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden">
              {badge && (
                <div
                  data-testid={badgeTestId}
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-[1px] text-[8.5px] font-extrabold tracking-[0.06em] uppercase leading-tight max-w-full truncate ${
                    isBoss
                      ? 'bg-[var(--color-cream)] text-[var(--color-dark)]'
                      : 'bg-[var(--color-background)] border border-[var(--color-swamp)]/80 text-[var(--color-cream)]'
                  }`}
                >
                  {isBoss && <Crown className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />}
                  <span className="truncate">{badge}</span>
                </div>
              )}

              {warningText && (
                <span
                  data-testid={warningTestId}
                  title={warningText}
                  className="inline-flex items-center rounded bg-[#7F1D1D]/75 border border-[#F87171]/75 px-1.5 py-[1px] text-[8px] font-extrabold text-[#FECACA] leading-tight whitespace-nowrap shrink-0"
                >
                  Saldırı +1
                </span>
              )}
            </div>

            {/* Right: Small Neat Close Button */}
            {onDismiss && (
              <button
                type="button"
                data-testid={dismissTestId}
                aria-label={dismissAriaLabel}
                onClick={onDismiss}
                className={`pointer-events-auto shrink-0 w-[18px] h-[18px] rounded bg-[var(--color-background)] border text-[var(--color-cream)] hover:text-[var(--color-light)] hover:border-[var(--color-light)] flex items-center justify-center text-[9px] font-extrabold leading-none transition-colors cursor-pointer ${
                  isBoss ? 'border-[var(--color-cream)]' : 'border-[var(--color-swamp)]'
                }`}
              >
                ✕
              </button>
            )}
          </div>

          {/* Title + Inline Tap/HP Pills (single clean row) */}
          <div className="mt-[2px] flex items-center gap-1.5 min-w-0 overflow-hidden">
            <span
              data-testid={titleTestId}
              className="font-display text-[12px] font-bold text-[var(--color-light)] leading-[1.15] truncate min-w-0"
            >
              {title}
            </span>

            {pills && pills.length > 0 && (
              <span
                data-testid={pillsGroupTestId}
                className="inline-flex items-center gap-1 shrink-0"
              >
                {pills.map((pill, idx) => (
                  <span
                    key={`${pill.label}-${idx}`}
                    data-testid={pill.testId}
                    className={
                      pill.variant === 'danger'
                        ? 'inline-flex items-center rounded bg-[#7F1D1D]/80 border border-[#F87171]/80 px-1.5 py-[1px] font-mono-num text-[9px] font-extrabold text-[#FECACA] leading-none whitespace-nowrap'
                        : pill.variant === 'outline'
                        ? 'inline-flex items-center rounded bg-[var(--color-background)] border border-[var(--color-cream)] px-1.5 py-[1px] font-mono-num text-[9px] font-extrabold text-[var(--color-cream)] leading-none whitespace-nowrap'
                        : 'inline-flex items-center rounded bg-[var(--color-cream)] text-[var(--color-dark)] px-1.5 py-[1px] font-mono-num text-[9px] font-extrabold leading-none whitespace-nowrap'
                    }
                  >
                    {pill.label}
                  </span>
                ))}
              </span>
            )}
          </div>

          {/* Concise Readable Description */}
          {message && (
            <p
              data-testid={messageTestId}
              className={`mt-[2px] text-[10.5px] font-medium leading-[1.2] ${
                hasConsolidatedTip ? 'line-clamp-2' : 'line-clamp-2'
              } overflow-hidden ${
                isBoss ? 'text-[var(--color-light)]' : 'text-[var(--color-cream)]'
              }`}
            >
              {message}
            </p>
          )}

          {/* Consolidated Tip Strip folded directly into the ghost/Boss card */}
          {hasConsolidatedTip && (
            <p
              data-testid={tipTestId ?? 'notice-consolidated-tip'}
              className="mt-1 pt-1 border-t border-[var(--color-swamp)]/55 text-[10px] font-semibold leading-[1.22] text-[#FDE68A] break-words"
            >
              <span className="inline-block mr-1 rounded bg-[#78350F]/85 border border-[#FACC15]/55 px-1 py-[0.5px] text-[8.5px] font-black uppercase tracking-wider text-[#FEF08A]">
                İpucu
              </span>
              {tipText}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
