import React, { useEffect, useState } from 'react';
import { Crown, Map as MapIcon, Play, ShieldAlert, Sparkles } from 'lucide-react';
import { getDifficultyProfile, type DifficultyId } from '../game/difficulty';
import type { LevelGhostIntroEntry } from '../game/levelGhostIntros';
import { formatLevelContinuePrompt } from '../game/startConfirm';
import { SwampButton, SwampIconButton } from './SwampButton';

export interface StartConfirmModalProps {
  open: boolean;
  level: number;
  difficulty: DifficultyId;
  /** Optional single newly unlocked ghost/Boss for first encounter; null keeps the clean wooden signpost */
  ghostIntro?: LevelGhostIntroEntry | null;
  onContinue: () => void;
  onReturnHome?: () => void;
  onOpenMap: () => void;
  onSkipGhostIntro?: (introId: string) => void;
  onClose: () => void;
}

/** Smiling crowned mint-turquoise swamp ghost peeking over the top of the start popup */
function CrownedPeekingGhost() {
  return (
    <svg
      viewBox="0 0 160 92"
      className="w-[126px] h-[72px] sm:w-[144px] sm:h-[82px] drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)]"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="sc-ghost-glow" cx="50%" cy="62%" r="48%">
          <stop offset="0%" stopColor="#6EE7B7" stopOpacity="0.45" />
          <stop offset="65%" stopColor="#2DD4BF" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#0F766E" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sc-ghost-body" x1="80" y1="22" x2="80" y2="86" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A7F3D0" />
          <stop offset="55%" stopColor="#5EEAD4" />
          <stop offset="100%" stopColor="#2DB8A6" />
        </linearGradient>
        <linearGradient id="sc-crown-gold" x1="76" y1="4" x2="108" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF6AE" />
          <stop offset="52%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#C2780A" />
        </linearGradient>
      </defs>

      {/* Soft aqua aura behind ghost */}
      <circle cx="80" cy="56" r="50" fill="url(#sc-ghost-glow)" />

      {/* Celebratory golden sparkle rays on left & right */}
      <path d="M40 36 L52 46" stroke="#FDE047" strokeWidth="4.2" strokeLinecap="round" />
      <path d="M31 54 L46 56" stroke="#FEF08A" strokeWidth="3.8" strokeLinecap="round" />
      <path d="M120 36 L108 46" stroke="#FDE047" strokeWidth="4.2" strokeLinecap="round" />
      <path d="M129 54 L114 56" stroke="#FEF08A" strokeWidth="3.8" strokeLinecap="round" />
      <circle cx="24" cy="40" r="2.2" fill="#FEF08A" />
      <circle cx="136" cy="42" r="2.2" fill="#67E8F9" />

      {/* Ghost body & little cheering raised arms */}
      <path
        d="M54 78 C46 72, 41 64, 44 60 C47 56, 54 61, 57 65 L57 52 C57 34, 67 24, 80 24 C93 24, 103 34, 103 52 L103 65 C106 61, 113 56, 116 60 C119 64, 114 72, 106 78 L106 86 H54 Z"
        fill="url(#sc-ghost-body)"
        stroke="#163532"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Specular highlight on head */}
      <path d="M64 42 C65 34, 71 30, 77 30" stroke="#ECFDF5" strokeWidth="3" strokeLinecap="round" opacity="0.72" />

      {/* Cute face */}
      <ellipse cx="70" cy="54" rx="3.4" ry="5.2" fill="#131E29" />
      <ellipse cx="90" cy="54" rx="3.4" ry="5.2" fill="#131E29" />
      <circle cx="71.2" cy="52" r="1.2" fill="#FFFFFF" />
      <circle cx="91.2" cy="52" r="1.2" fill="#FFFFFF" />
      <ellipse cx="63" cy="61" rx="3.5" ry="2.1" fill="#FDA4AF" opacity="0.7" />
      <ellipse cx="97" cy="61" rx="3.5" ry="2.1" fill="#FDA4AF" opacity="0.7" />
      <path d="M74 62 Q80 71 86 62 Z" fill="#131E29" />
      <path d="M77 66 Q80 68.5 83 66" stroke="#FB7185" strokeWidth="2.2" strokeLinecap="round" />

      {/* Tilted golden crown perched on top-right of ghost head */}
      <g transform="translate(86, 6) rotate(22)">
        <path
          d="M2 18 L0 4 L9 10 L15 0 L21 10 L30 4 L28 18 Z"
          fill="url(#sc-crown-gold)"
          stroke="#4A2506"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <rect x="2" y="17" width="26" height="4.5" rx="2" fill="#EAB308" stroke="#4A2506" strokeWidth="2" />
      </g>
    </svg>
  );
}

/** Wooden Swamp Signpost with glowing turquoise lantern & marsh reeds displaying SEVİYE X */
function SwampLevelSignpost({ level }: { level: number }) {
  return (
    <div className="relative mx-auto w-full max-w-[300px] flex items-center justify-center pt-2.5 pb-1.5">
      {/* Background magic turquoise swirl & reeds SVG */}
      <svg
        viewBox="0 0 320 116"
        className="w-full overflow-visible h-[102px] sm:h-[110px]"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="sign-lantern-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#67E8F9" stopOpacity="0.82" />
            <stop offset="55%" stopColor="#2DD4BF" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#0F766E" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="sign-plank-wood" x1="160" y1="30" x2="160" y2="86" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8F572B" />
            <stop offset="50%" stopColor="#683B1C" />
            <stop offset="100%" stopColor="#46240F" />
          </linearGradient>
        </defs>

        {/* Swirling aqua swamp spirit trail behind board */}
        <path
          d="M78 72 C92 34, 152 16, 204 34 C236 45, 260 32, 252 18 C246 8, 224 12, 226 24"
          stroke="#5EEAD4"
          strokeWidth="9"
          strokeLinecap="round"
          opacity="0.24"
        />
        <path
          d="M84 68 C100 36, 154 22, 202 36 C230 44, 252 34, 247 22"
          stroke="#99F6E4"
          strokeWidth="3.2"
          strokeLinecap="round"
          opacity="0.52"
        />

        {/* Mossy marsh ground mound */}
        <ellipse cx="160" cy="96" rx="116" ry="12" fill="#183F32" opacity="0.82" />
        <ellipse cx="160" cy="94" rx="94" ry="8" fill="#2F6E48" opacity="0.88" />

        {/* Left cattails & reeds */}
        <path d="M52 94 Q42 66 34 46" stroke="#3D7A43" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="34" cy="46" rx="4.2" ry="10" transform="rotate(-22 34 46)" fill="#6C3F1E" stroke="#261308" strokeWidth="1.6" />
        <path d="M62 94 Q55 72 52 54" stroke="#4D8D4D" strokeWidth="2.8" strokeLinecap="round" />
        <ellipse cx="52" cy="54" rx="3.8" ry="8.5" transform="rotate(-10 52 54)" fill="#7A4822" stroke="#261308" strokeWidth="1.5" />
        <path d="M40 94 Q28 80 20 74 M60 95 Q46 78 38 72" stroke="#5EA652" strokeWidth="2.5" strokeLinecap="round" />

        {/* Right cattails & reeds + glowing tiny mushroom */}
        <path d="M268 94 Q278 66 286 46" stroke="#3D7A43" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="286" cy="46" rx="4.2" ry="10" transform="rotate(22 286 46)" fill="#6C3F1E" stroke="#261308" strokeWidth="1.6" />
        <path d="M258 94 Q264 74 268 58" stroke="#4D8D4D" strokeWidth="2.6" strokeLinecap="round" />
        <ellipse cx="268" cy="58" rx="3.6" ry="8" transform="rotate(12 268 58)" fill="#7A4822" stroke="#261308" strokeWidth="1.5" />
        <path d="M276 94 Q290 80 298 76 M258 95 Q272 80 280 76" stroke="#5EA652" strokeWidth="2.4" strokeLinecap="round" />
        <rect x="234" y="83" width="5" height="9" rx="2" fill="#A7F3D0" stroke="#134E4A" strokeWidth="1.4" />
        <path d="M225 84 C226 74, 247 74, 248 84 Z" fill="#2DD4BF" stroke="#134E4A" strokeWidth="1.6" />

        {/* Wooden signpost stakes */}
        <rect x="106" y="34" width="12" height="62" rx="3" fill="#5A3319" stroke="#241308" strokeWidth="2.4" />
        <rect x="206" y="30" width="12" height="66" rx="3" fill="#5A3319" stroke="#241308" strokeWidth="2.4" />

        {/* Main weathered carved wood plank */}
        <path
          d="M90 41 L234 38 L242 57 L232 82 L94 84 L86 63 Z"
          fill="url(#sign-plank-wood)"
          stroke="#241308"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path d="M100 50 H226 M106 74 H220" stroke="#3B1E0C" strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
        <circle cx="101" cy="52" r="2.2" fill="#C49257" stroke="#241308" strokeWidth="1.2" />
        <circle cx="225" cy="50" r="2.2" fill="#C49257" stroke="#241308" strokeWidth="1.2" />
        <path d="M150 38 C162 32, 182 32, 194 38 C184 42, 162 42, 150 38 Z" fill="#70B64B" stroke="#213F1B" strokeWidth="1.5" />

        {/* Hanging glowing cyan swamp lantern on left edge of plank */}
        <circle cx="80" cy="65" r="26" fill="url(#sign-lantern-glow)" />
        <path d="M90 48 Q79 44 79 50" stroke="#26180E" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M70 54 L80 48 L90 54 Z" fill="#463225" stroke="#1C1008" strokeWidth="2" strokeLinejoin="round" />
        <path d="M72 54 H88 L86 74 H74 Z" fill="#99F6E4" stroke="#1C1008" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M80 57 L82.5 63.5 L80 70 L77.5 63.5 Z" fill="#FFFFFF" />
        <rect x="70" y="73" width="20" height="5" rx="2" fill="#463225" stroke="#1C1008" strokeWidth="2" />
      </svg>

      {/* Bold golden SEVİYE X centered right on the wooden signpost plank */}
      <div
        data-testid="start-confirm-level-sign"
        className="pointer-events-none absolute inset-x-0 top-[51%] -translate-y-1/2 pl-6 flex items-center justify-center"
      >
        <span className="font-display font-black tracking-[0.04em] bg-gradient-to-b from-[#FFF9C4] via-[#FACC15] to-[#E08A13] bg-clip-text text-transparent drop-shadow-[0_2.5px_2px_rgba(32,12,4,0.95)] text-[22px] sm:text-[25px]">
          SEVİYE {level}
        </span>
      </div>
    </div>
  );
}

/**
 * Integrated Ghost & Boss showcase card rendered directly inside the OYUNA BAŞLA? panel.
 * Strictly separates Normal Ghost (`category === 'ghost'`) and Boss (`category === 'boss'`)
 * presentations while staying harmonized with the carved wood, royal purple & gold frame.
 */
function GhostOrBossShowcaseCard({
  entry,
  level,
  onSkip,
}: {
  entry: LevelGhostIntroEntry;
  level: number;
  onSkip: () => void;
}) {
  const isBoss = entry.category === 'boss';

  return (
    <section
      data-testid="start-confirm-ghost-intro"
      data-ghost-intro-id={entry.introId}
      data-ghost-kind={entry.kind}
      data-ghost-category={entry.category}
      className={`relative z-10 mt-2 mb-2.5 overflow-hidden rounded-[20px] border-2 p-2.5 sm:p-3 text-center ${
        isBoss
          ? 'border-[#F59E0B]/95 bg-gradient-to-b from-[#4B123A]/96 via-[#2E0B2B]/97 to-[#1B0920]/98 shadow-[0_10px_26px_rgba(127,29,29,0.52),inset_0_1px_0_rgba(254,240,138,0.45),inset_0_0_24px_rgba(220,38,38,0.22)]'
          : 'border-[#E5B55C]/85 bg-gradient-to-b from-[#341A5B]/95 via-[#221142]/96 to-[#141731]/97 shadow-[0_10px_22px_rgba(8,6,22,0.52),inset_0_1px_0_rgba(255,232,168,0.3)]'
      }`}
    >
      {/* Subtle inner golden corner hairlines */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-[3px] rounded-[16px] border ${
          isBoss ? 'border-[#FDE68A]/35' : 'border-[#E5B55C]/25'
        }`}
      />

      {/* Top Strip: Carved Level Chip · Category Badge · Skip Button */}
      <div className="relative z-10 flex items-center justify-between gap-1.5">
        <span
          data-testid="start-confirm-level-sign"
          className={`inline-flex items-center rounded-lg border px-2 py-0.5 font-display text-[10.5px] font-black tracking-[0.04em] shadow-sm ${
            isBoss
              ? 'border-[#F59E0B]/80 bg-gradient-to-b from-[#78350F] to-[#451A03] text-[#FEF08A]'
              : 'border-[#C49257]/80 bg-gradient-to-b from-[#6B3E1D] to-[#41210C] text-[#FDE68A]'
          }`}
        >
          SEVİYE {level}
        </span>

        <span
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.07em] shadow-sm ${
            isBoss
              ? 'border-[#FDE047]/90 bg-gradient-to-b from-[#B91C1C] via-[#991B1B] to-[#6B1016] text-[#FEF3C7] shadow-[0_0_12px_rgba(245,158,11,0.45)]'
              : 'border-[#5EEAD4]/75 bg-gradient-to-b from-[#115E59] to-[#0D3D3B] text-[#CCFBF1]'
          }`}
        >
          {isBoss ? (
            <Crown className="h-3 w-3 shrink-0 text-[#FDE047]" aria-hidden="true" />
          ) : (
            <Sparkles className="h-3 w-3 shrink-0 text-[#67E8F9]" aria-hidden="true" />
          )}
          <span>{entry.badgeLabel}</span>
        </span>

        <button
          type="button"
          data-testid="start-confirm-ghost-intro-skip"
          aria-label="Tanıtımı Atla"
          onClick={onSkip}
          className="rounded-lg border border-[#D8B4FE]/45 bg-[#2E1652]/90 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-[0.06em] text-[#EDE9FE] hover:border-[#FDE68A]/80 hover:text-[#FEF08A] cursor-pointer transition-colors"
        >
          ATLA
        </button>
      </div>

      {/* Prominent Character Portrait Stage (Boss stage is visibly larger & crowned) */}
      <div className="relative z-10 mt-2 flex justify-center">
        <div
          data-testid="start-confirm-ghost-intro-stage"
          className={`relative flex items-center justify-center rounded-2xl border-2 p-2 ${
            isBoss
              ? 'h-[136px] w-[136px] sm:h-[146px] sm:w-[146px] border-[#FBBF24]/90 bg-[radial-gradient(circle_at_50%_46%,rgba(251,191,36,0.34),rgba(185,28,28,0.32)_52%,rgba(26,7,28,0.94)_88%)] shadow-[0_0_26px_rgba(245,158,11,0.42),inset_0_0_18px_rgba(253,224,71,0.28)]'
              : 'h-[108px] w-[108px] sm:h-[116px] sm:w-[116px] border-[#5EEAD4]/60 bg-[radial-gradient(circle_at_50%_46%,rgba(45,212,191,0.34),rgba(59,20,104,0.45)_58%,rgba(14,17,38,0.92)_90%)] shadow-[0_0_20px_rgba(45,212,191,0.28),inset_0_0_14px_rgba(94,234,212,0.22)]'
          }`}
        >
          {isBoss && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 inline-flex items-center justify-center rounded-full border border-[#FEF08A] bg-gradient-to-b from-[#F59E0B] to-[#B45309] p-1 shadow-[0_3px_10px_rgba(0,0,0,0.65)]"
            >
              <Crown className="h-3.5 w-3.5 text-[#FFFBEB]" />
            </span>
          )}
          <img
            src={entry.spriteUrl}
            alt={entry.name}
            data-testid="start-confirm-ghost-intro-img"
            className="h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.72)]"
          />
        </div>
      </div>

      {/* Character Name & Concise Description */}
      <h3
        data-testid="start-confirm-ghost-intro-name"
        className={`relative z-10 mt-2 font-display font-black leading-tight tracking-[0.02em] ${
          isBoss
            ? 'text-[17.5px] sm:text-[19px] bg-gradient-to-b from-[#FFF9C4] via-[#FDE047] to-[#F59E0B] bg-clip-text text-transparent drop-shadow-[0_2px_2px_rgba(32,6,14,0.95)]'
            : 'text-[16px] sm:text-[17.5px] text-[#FEF08A] drop-shadow-[0_2px_3px_rgba(12,6,28,0.9)]'
        }`}
      >
        {entry.name}
      </h3>

      <p
        data-testid="start-confirm-ghost-intro-desc"
        className="relative z-10 mx-auto mt-1 max-w-[310px] text-[11.5px] sm:text-[12px] font-semibold text-[#F2EAFF] leading-snug"
      >
        {entry.description}
      </p>

      {/* Dedicated Special Behavior / Boss Mechanic Highlight */}
      <div
        data-testid="start-confirm-ghost-intro-ability"
        className={`relative z-10 mt-2 flex items-start gap-1.5 rounded-xl border px-2.5 py-1.5 text-left ${
          isBoss
            ? 'border-[#F59E0B]/65 bg-[#3B0D1D]/85 text-[#FEF3C7]'
            : 'border-[#5EEAD4]/40 bg-[#14253A]/85 text-[#CCFBF1]'
        }`}
      >
        {isBoss ? (
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FBBF24]" aria-hidden="true" />
        ) : (
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5EEAD4]" aria-hidden="true" />
        )}
        <p className="text-[11px] font-bold leading-snug">
          <span className={isBoss ? 'text-[#FDE047]' : 'text-[#67E8F9]'}>
            {isBoss ? 'Boss Özelliği: ' : 'Özel Özellik: '}
          </span>
          {entry.specialAbility}
        </p>
      </div>

      {/* Real Stat Line (Boss HP + Points or Ghost Points + Hits) */}
      <div
        data-testid="start-confirm-ghost-intro-stats"
        className={`relative z-10 mt-2 inline-flex items-center rounded-lg border px-2.5 py-0.5 font-mono-num text-[10px] font-black tracking-[0.04em] ${
          isBoss
            ? 'border-[#FBBF24]/80 bg-[#4A1221] text-[#FEF08A]'
            : 'border-[#D4A14E]/70 bg-[#2C1B47] text-[#FEF08A]'
        }`}
      >
        {entry.statLine}
      </div>
    </section>
  );
}

export function StartConfirmModal({
  open,
  level,
  difficulty,
  ghostIntro = null,
  onContinue,
  onReturnHome,
  onOpenMap,
  onSkipGhostIntro,
  onClose,
}: StartConfirmModalProps) {
  const [introSkippedLocally, setIntroSkippedLocally] = useState(false);

  useEffect(() => {
    setIntroSkippedLocally(false);
  }, [open, level, ghostIntro?.introId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const diffProfile = getDifficultyProfile(difficulty);
  const promptText = formatLevelContinuePrompt(level);
  const activeGhostIntro = ghostIntro && !introSkippedLocally ? ghostIntro : null;
  const handleCloseExit = onReturnHome ?? onClose;

  return (
    <div
      data-testid="start-confirm-modal"
      data-confirm-level={level}
      data-confirm-difficulty={difficulty}
      data-has-ghost-intro={activeGhostIntro ? 'true' : 'false'}
      data-intro-category={activeGhostIntro ? activeGhostIntro.category : 'none'}
      role="dialog"
      aria-modal="true"
      aria-labelledby="start-confirm-title"
      aria-describedby="start-confirm-prompt"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#061116]/76 backdrop-blur-[3px] px-3 py-3 select-none swamp-modal-backdrop pointer-events-auto overflow-y-auto"
    >
      <div className="relative my-auto w-full max-w-[min(94vw,402px)] pt-[68px] sm:pt-[72px] swamp-modal-enter">
        {/* Peeking crowned swamp ghost sitting prominently above the top banner */}
        <div className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 z-10 flex justify-center">
          <CrownedPeekingGhost />
        </div>

        {/* Main Carved Wood-Vine + Royal Purple Frame */}
        <div className="swamp-theme-wood-frame relative z-20 rounded-[26px] px-3.5 sm:px-5 pt-7 sm:pt-8 pb-4 text-center">
          {/* Decorative bronze inner rim */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-[5px] rounded-[20px] border border-[#e3b25a]/45 shadow-[inset_0_0_24px_rgba(10,4,22,0.75)]"
          />

          {/* Glowing purple corner/edge diamond crystals matching the reference */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 -left-[9px] -translate-y-1/2 w-4 h-4 rotate-45 rounded-[3px] border border-[#fde68a] bg-gradient-to-br from-[#f5d0fe] via-[#a855f7] to-[#581c87] shadow-[0_0_12px_rgba(192,132,252,0.9)]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 -right-[9px] -translate-y-1/2 w-4 h-4 rotate-45 rounded-[3px] border border-[#fde68a] bg-gradient-to-br from-[#f5d0fe] via-[#a855f7] to-[#581c87] shadow-[0_0_12px_rgba(192,132,252,0.9)]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-[9px] left-1/2 -translate-x-1/2 w-4 h-4 rotate-45 rounded-[3px] border border-[#fde68a] bg-gradient-to-br from-[#f5d0fe] via-[#a855f7] to-[#581c87] shadow-[0_0_12px_rgba(192,132,252,0.9)]"
          />

          {/* Tiny glowing purple swamp mushroom & moss vine on top-left corner */}
          <svg
            aria-hidden="true"
            viewBox="0 0 64 42"
            className="pointer-events-none absolute -top-5 left-2 w-14 h-9 z-20"
            fill="none"
          >
            <path d="M4 34 C12 18, 28 14, 54 16" stroke="#4D8B3A" strokeWidth="3.5" strokeLinecap="round" />
            <rect x="20" y="20" width="7" height="10" rx="2.5" fill="#E9D5FF" stroke="#3B0764" strokeWidth="1.6" />
            <path d="M10 22 C13 9, 34 9, 37 22 Z" fill="#C084FC" stroke="#3B0764" strokeWidth="2" />
            <circle cx="20" cy="15" r="2.2" fill="#FAF5FF" />
            <circle cx="29" cy="17" r="1.6" fill="#FAF5FF" />
          </svg>

          {/* Overlapping Purple-Gold Curved Title Plaque: OYUNA BAŞLA? */}
          <div className="absolute -top-6 left-1/2 -translate-x-1/2 z-30 w-[78%] max-w-[268px]">
            <div className="rounded-[18px] border-[2.5px] border-[#e8b85c] bg-gradient-to-b from-[#7B35C2] via-[#592196] to-[#3B1369] px-4 py-2 text-center shadow-[0_8px_18px_rgba(0,0,0,0.62),inset_0_2px_0_rgba(255,238,180,0.5),inset_0_-3px_6px_rgba(20,5,42,0.72)]">
              <h2
                id="start-confirm-title"
                className="font-display text-[19px] sm:text-[22px] font-black tracking-[0.04em] bg-gradient-to-b from-[#FFF9C4] via-[#FACC15] to-[#E59312] bg-clip-text text-transparent drop-shadow-[0_2px_2px_rgba(28,8,48,0.92)] leading-none whitespace-nowrap"
              >
                OYUNA BAŞLA?
              </h2>
            </div>
          </div>

          {/* Purple-Gold Circular X Close Button (Top-Right Overlapping Rim -> returns to Ana Menü) */}
          <div className="absolute -top-4 -right-3 z-40">
            <SwampIconButton
              variant="close"
              sizePx={42}
              data-testid="start-confirm-close-btn"
              onClick={handleCloseExit}
              aria-label="Ana Menüye Dön"
              title="Ana Menüye Dön"
            />
          </div>

          {/* Clear Readable Question Prompt */}
          <p
            id="start-confirm-prompt"
            data-testid="start-confirm-prompt"
            className="relative z-10 mx-auto max-w-[290px] font-sans text-[15px] sm:text-[17px] font-extrabold text-[#FFFDF7] leading-snug drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]"
          >
            {promptText}
          </p>
          <p
            data-testid="start-confirm-difficulty-label"
            className="relative z-10 mt-0.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#D7C4F4]"
          >
            Zorluk: {diffProfile.label}
          </p>

          {/* Centerpiece: Either Integrated New Ghost/Boss Showcase OR Original Wooden Swamp Signpost */}
          {activeGhostIntro ? (
            <GhostOrBossShowcaseCard
              entry={activeGhostIntro}
              level={level}
              onSkip={() => {
                setIntroSkippedLocally(true);
                onSkipGhostIntro?.(activeGhostIntro.introId);
              }}
            />
          ) : (
            <div className="relative z-10">
              <SwampLevelSignpost level={level} />
            </div>
          )}

          {/* Twin Reference Bottom Action Buttons: HARİTAYA DÖN (left) & DEVAM ET (right) */}
          <div className="relative z-10 mt-2 grid grid-cols-2 gap-2.5 sm:gap-3">
            <SwampButton
              variant="small"
              data-testid="start-confirm-map-btn"
              onClick={onOpenMap}
              className="w-full !min-w-0 !h-[50px]"
              textClassName="!px-2 !text-[12px] sm:!text-[13px]"
            >
              <MapIcon className="h-4 w-4 shrink-0 text-[#FDE68A]" aria-hidden="true" />
              <span>HARİTAYA DÖN</span>
            </SwampButton>

            <SwampButton
              variant="medium"
              data-testid="start-confirm-continue-btn"
              onClick={onContinue}
              className="w-full !min-w-0 !h-[50px]"
              textClassName="!px-2 !text-[13.5px] sm:!text-[15px]"
            >
              <Play className="h-4 w-4 shrink-0 fill-[#FEF08A] text-[#FEF08A]" aria-hidden="true" />
              <span>DEVAM ET</span>
            </SwampButton>
          </div>
        </div>
      </div>
    </div>
  );
}


