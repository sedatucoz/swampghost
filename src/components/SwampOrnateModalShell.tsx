import React from 'react';

interface SwampOrnateModalShellProps {
  /** Accessible dialog label ID */
  ariaLabelledBy: string;
  /** Test ID for the dialog root */
  testId?: string;
  /** Z-index Tailwind class (default z-50) */
  zIndexClass?: string;
  /** Optional top-left floating crest/emblem inside the frame (e.g. golden Trophy on Leaderboard) */
  topLeftControls?: React.ReactNode;
  /** Top-right floating action controls inside the frame (e.g. close X, Sound & Settings, Refresh & X) */
  topRightControls?: React.ReactNode;
  /** Optional floating crest/badge overlapping the top of the purple ribbon (e.g. crowned ghost or coin stack) */
  ribbonTopOverlay?: React.ReactNode;
  /** Purple-gold curved banner ribbon title */
  ribbonTitle: string;
  /** Optional subtitle bar immediately beneath the curved ribbon */
  ribbonSubtitle?: string;
  /** Optional extra header element immediately beneath ribbon/subtitle (e.g. difficulty crest or 3 stars) */
  belowRibbon?: React.ReactNode;
  /** Optional bottom CTA bar overlapping/docked to the bottom border of the ornate panel */
  bottomFooter?: React.ReactNode;
  /** Max container width class on larger phones/desktops */
  maxWidthClass?: string;
  /** Optional override for top spacing above ribbon header (e.g. pt-11 when two top-right controls sit above the ribbon) */
  ribbonTopSpacingClass?: string;
  /** Main body content inside the ornate dark purple-slate panel */
  children: React.ReactNode;
  /** Clicking outer swamp backdrop closes or dismisses if provided */
  onBackdropClick?: () => void;
}

/**
 * Shared Swamp Forest Ornate Modal Shell matching the reference Pause & Shared Gold Wallet
 * artwork: edge-to-edge misty swamp forest with hanging lanterns, crescent moon, wisps,
 * and glowing mushrooms surrounding a rich wooden-vine frame with purple crystal corner gems
 * and a curved purple-gold banner ribbon.
 */
export const SwampOrnateModalShell: React.FC<SwampOrnateModalShellProps> = ({
  ariaLabelledBy,
  testId,
  zIndexClass = 'z-50',
  topLeftControls,
  topRightControls,
  ribbonTopOverlay,
  ribbonTitle,
  ribbonSubtitle,
  belowRibbon,
  bottomFooter,
  maxWidthClass = 'max-w-[min(95vw,448px)]',
  ribbonTopSpacingClass = 'pt-7',
  children,
  onBackdropClick,
}) => {
  return (
    <div
      data-testid={testId}
      role="dialog"
      aria-modal="true"
      aria-labelledby={ariaLabelledBy}
      onClick={(e) => {
        if (onBackdropClick && e.target === e.currentTarget) {
          onBackdropClick();
        }
      }}
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center overflow-hidden select-none swamp-modal-backdrop bg-[#06181f]`}
    >
      {/* Full-viewport ambient pre-blurred swamp backdrop for wide/desktop viewports (zero black bars) */}
      <img
        src="/assets/swamp_modal_ambient_bg.jpg"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-95 scale-105"
      />

      {/* Full-height crisp swamp forest frame artwork (hanging lanterns, crescent moon, wisps, mushrooms) */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
        <img
          src="/assets/swamp_modal_forest_bg.jpg"
          alt=""
          aria-hidden="true"
          draggable={false}
          className="w-full h-full object-cover object-center sm:w-auto sm:min-w-[min(100vw,560px)] sm:max-w-[680px] opacity-95"
        />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(8,24,34,0.12)_28%,rgba(3,12,18,0.52)_100%)]" />
      </div>

      {/* Main proportional scaling container — fits phone heights cleanly with zero horizontal overflow */}
      <div
        className={`relative z-10 w-full ${maxWidthClass} max-h-[96dvh] px-2.5 sm:px-3 py-2 flex flex-col items-center justify-center swamp-modal-enter`}
      >
        {/* Outer wooden-vine & golden-trimmed ornate frame */}
        <div
          className="relative w-full max-h-[92dvh] flex flex-col rounded-[26px] border-[3px] border-[#8b5c34] bg-gradient-to-b from-[#2c1e3e]/96 via-[#231833]/97 to-[#1b1228]/98 shadow-[0_22px_54px_rgba(0,0,0,0.78),0_0_0_2px_rgba(40,22,12,0.92),inset_0_0_0_2px_rgba(218,167,82,0.42),inset_0_18px_36px_rgba(92,55,142,0.22)]"
        >
          {/* Decorative moss-vine inner rim accent */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-[4px] rounded-[21px] border border-[#d8a556]/40 shadow-[inset_0_0_24px_rgba(12,6,24,0.72)]"
          />

          {/* Top center ornate golden crest with glowing purple crystal gem */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-[15px] left-1/2 -translate-x-1/2 z-20 flex items-center justify-center"
          >
            <svg width="114" height="30" viewBox="0 0 114 30" fill="none">
              <path
                d="M12 24C24 14 39 10 57 3C75 10 90 14 102 24L90 27C77 20 67 22 57 25C47 22 37 20 24 27L12 24Z"
                fill="url(#crestGold)"
                stroke="#4a2b14"
                strokeWidth="2"
              />
              <polygon
                points="57,4 66,15 57,25 48,15"
                fill="url(#crestGem)"
                stroke="#fde68a"
                strokeWidth="1.6"
              />
              <polygon points="57,7 62,15 57,19 52,15" fill="#f3d4ff" opacity="0.6" />
              <defs>
                <linearGradient id="crestGold" x1="12" y1="4" x2="102" y2="27" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#c58b43" />
                  <stop offset="0.5" stopColor="#f5d07a" />
                  <stop offset="1" stopColor="#a76d2f" />
                </linearGradient>
                <linearGradient id="crestGem" x1="48" y1="4" x2="66" y2="25" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#f0abfc" />
                  <stop offset="0.45" stopColor="#a855f7" />
                  <stop offset="1" stopColor="#581c87" />
                </linearGradient>
              </defs>
            </svg>
          </div>

          {/* Four purple crystal corner gems */}
          {[
            'top-[-5px] left-[-5px] rotate-[-45deg]',
            'top-[-5px] right-[-5px] rotate-[45deg]',
            'bottom-[-5px] left-[-5px] rotate-[45deg]',
            'bottom-[-5px] right-[-5px] rotate-[-45deg]',
          ].map((pos, idx) => (
            <span
              key={idx}
              aria-hidden="true"
              className={`pointer-events-none absolute ${pos} z-20 w-4 h-4 rounded-[4px] border border-[#f5d07a] bg-gradient-to-br from-[#f0abfc] via-[#9333ea] to-[#4c1d95] shadow-[0_0_10px_rgba(192,132,252,0.75)]`}
            />
          ))}

          {/* Optional top-left decorative emblem (e.g. golden Trophy on Leaderboard) */}
          {topLeftControls && (
            <div className="pointer-events-none absolute -top-2 left-3 z-30 flex items-center">
              {topLeftControls}
            </div>
          )}

          {/* Top-right floating controls (Sound/Settings, Refresh/Close, or Close X) */}
          {topRightControls && (
            <div className="absolute top-1.5 right-2 z-30 flex items-center gap-1.5">
              {topRightControls}
            </div>
          )}

          {/* Optional decorative overlay sitting right above the ribbon (crowned ghost or gold coins) */}
          {ribbonTopOverlay && (
            <div className="relative z-20 flex justify-center -mt-3 pt-2 pointer-events-none">
              {ribbonTopOverlay}
            </div>
          )}

          {/* Curved purple-gold banner ribbon header */}
          <div className={`relative z-20 px-3 ${ribbonTopOverlay ? 'pt-0.5' : ribbonTopSpacingClass} pb-0.5 flex flex-col items-center`}>
            <div className="relative w-[calc(100%+18px)] -mx-[9px] flex items-center justify-center">
              {/* Left & right ribbon tails */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-0 top-1/2 -translate-y-[38%] w-5 h-7 rounded-l-md border border-[#d8a556] bg-gradient-to-r from-[#4b1d78] to-[#6d28a8] shadow-md -skew-y-6"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-0 top-1/2 -translate-y-[38%] w-5 h-7 rounded-r-md border border-[#d8a556] bg-gradient-to-l from-[#4b1d78] to-[#6d28a8] shadow-md skew-y-6"
              />
              {/* Main curved purple-gold banner */}
              <div className="relative z-10 w-[94%] rounded-[18px] border-2 border-[#e5b55c] bg-gradient-to-b from-[#7a35be] via-[#5e239d] to-[#3f166f] px-4 py-1.5 text-center shadow-[0_7px_18px_rgba(0,0,0,0.58),inset_0_2px_0_rgba(255,232,163,0.48),inset_0_-3px_6px_rgba(22,6,46,0.68)]">
                <h2
                  id={ariaLabelledBy}
                  className="font-display text-[17px] sm:text-[20px] font-black tracking-[0.04em] text-[#fff6d6] drop-shadow-[0_2px_3px_rgba(18,4,36,0.92)] leading-tight"
                >
                  {ribbonTitle}
                </h2>
              </div>
            </div>

            {ribbonSubtitle && (
              <div className="mt-1 rounded-lg border border-[#c79348]/55 bg-[#201430]/92 px-3 py-0.5 text-center shadow-[inset_0_1px_0_rgba(255,228,168,0.18)]">
                <p className="text-[11px] sm:text-[12px] font-semibold text-[#ede2ff] leading-snug">
                  {ribbonSubtitle}
                </p>
              </div>
            )}

            {belowRibbon && <div className="mt-1.5 w-full flex flex-col items-center">{belowRibbon}</div>}
          </div>

          {/* Scrollable interior body when viewport is short, crisp centered layout otherwise */}
          <div className="relative z-10 flex-1 min-h-0 overflow-y-auto px-3 sm:px-3.5 pt-1.5 pb-2.5 space-y-2">
            {children}
          </div>

          {/* Bottom ornate action footer (docked right on bottom border like Ref 1 & Ref 3) */}
          {bottomFooter && (
            <div className="relative z-20 shrink-0 px-3.5 pb-2.5 pt-0.5 flex justify-center">
              {bottomFooter}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/** Ornate inner purple-slate card with golden corner flourishes matching Ref 1 & Ref 3 */
export const SwampOrnateCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  testId?: string;
}> = ({ children, className = '', testId }) => (
  <div
    data-testid={testId}
    className={`relative rounded-[15px] border-[1.5px] border-[#c8964c]/85 bg-gradient-to-b from-[#33244a]/94 via-[#281b3c]/95 to-[#1f1531]/96 shadow-[0_6px_16px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,224,150,0.22),inset_0_-2px_8px_rgba(12,5,24,0.65)] ${className}`}
  >
    {/* Tiny purple crystal corner sparkles */}
    <span
      aria-hidden="true"
      className="pointer-events-none absolute -top-[3px] -left-[3px] w-2 h-2 rotate-45 rounded-[1px] border border-[#f5d07a]/90 bg-[#a855f7]"
    />
    <span
      aria-hidden="true"
      className="pointer-events-none absolute -top-[3px] -right-[3px] w-2 h-2 rotate-45 rounded-[1px] border border-[#f5d07a]/90 bg-[#a855f7]"
    />
    <span
      aria-hidden="true"
      className="pointer-events-none absolute -bottom-[3px] -left-[3px] w-2 h-2 rotate-45 rounded-[1px] border border-[#f5d07a]/90 bg-[#a855f7]"
    />
    <span
      aria-hidden="true"
      className="pointer-events-none absolute -bottom-[3px] -right-[3px] w-2 h-2 rotate-45 rounded-[1px] border border-[#f5d07a]/90 bg-[#a855f7]"
    />
    {children}
  </div>
);
