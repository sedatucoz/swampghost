import React, { useEffect, useMemo, useState } from 'react';
import { Map as MapIcon, RotateCcw } from 'lucide-react';
import type { AbilityChargesMap } from '../game/abilities';
import type { DifficultyId } from '../game/difficulty';
import { resolvePublicAssetUrl } from '../game/cinematicMedia';
import { SwampButton } from './SwampButton';

export interface LevelCompleteModalData {
  completionId: string;
  difficulty: DifficultyId;
  level: number;
  starsEarned: 1 | 2 | 3;
  score: number;
  coins: number;
  xp: number;
  escapedCount: number;
  escapeLimit: number;
  isBoss: boolean;
  rewardPoints: number;
  newlyUnlockedMap2: boolean;
  isFirstReleaseComplete: boolean;
  normalChestAwarded?: boolean;
  specialChestAwarded?: boolean;
  /** True when this completion beat the player's previous best score for this difficulty */
  isNewHighScore?: boolean;
  /** Highest level reached on this difficulty (for deciding silhouette vs unlocked ghosts) */
  highestReachedLevel?: number;
  /** True when this was the first time the player completed this level on this difficulty */
  isFirstClearOfLevel?: boolean;
  /** Optional explicit newly-unlocked ghost IDs on this run */
  newlyUnlockedGhostIds?: readonly string[];
  /** True when this completion originated from an isolated Admin test/replay session */
  isAdminTest?: boolean;
}

interface LevelCompleteModalProps {
  data: LevelCompleteModalData;
  abilityCharges?: Partial<AbilityChargesMap>;
  onReplay: () => void;
  onContinue: () => void;
  onReturnToMap: () => void;
  onReturnToHome?: () => void;
}

const CONFETTI_PIECES = [
  { left: '8%', top: '12%', color: '#FACC15', rot: -22, w: 9, h: 5 },
  { left: '16%', top: '26%', color: '#F43F5E', rot: 35, w: 8, h: 5 },
  { left: '24%', top: '8%', color: '#38BDF8', rot: 14, w: 7, h: 7 },
  { left: '34%', top: '18%', color: '#4ADE80', rot: -42, w: 9, h: 5 },
  { left: '68%', top: '10%', color: '#FB7185', rot: 26, w: 8, h: 5 },
  { left: '78%', top: '22%', color: '#FDE047', rot: -18, w: 9, h: 5 },
  { left: '88%', top: '14%', color: '#34D399', rot: 48, w: 7, h: 6 },
  { left: '91%', top: '34%', color: '#38BDF8', rot: -30, w: 8, h: 5 },
  { left: '10%', top: '48%', color: '#A78BFA', rot: 20, w: 7, h: 5 },
  { left: '89%', top: '54%', color: '#FACC15', rot: -28, w: 8, h: 5 },
  { left: '14%', top: '72%', color: '#FB7185', rot: 32, w: 8, h: 5 },
  { left: '84%', top: '76%', color: '#4ADE80', rot: -16, w: 8, h: 5 },
] as const;

/** Glossy 3D-beveled gold star matching the Level Complete visual reference */
function VictoryStarSvg({
  earned,
  revealed,
  sizeClass,
  uid,
}: {
  earned: boolean;
  revealed: boolean;
  sizeClass: string;
  uid: string;
}) {
  const isLit = earned && revealed;
  return (
    <svg
      viewBox="0 0 100 100"
      className={`${sizeClass} shrink-0 overflow-visible transition-all duration-300 ${
        isLit
          ? 'scale-100 opacity-100 drop-shadow-[0_6px_16px_rgba(250,204,21,0.68)]'
          : 'scale-95 opacity-95 drop-shadow-[0_4px_8px_rgba(0,0,0,0.65)]'
      }`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`star-gold-${uid}`} x1="50%" y1="4%" x2="50%" y2="96%">
          <stop offset="0%" stopColor="#FFFDE4" />
          <stop offset="28%" stopColor="#FDE047" />
          <stop offset="68%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id={`star-hi-${uid}`} x1="20%" y1="0%" x2="80%" y2="90%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
          <stop offset="55%" stopColor="#FEF08A" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`star-empty-${uid}`} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#353E5C" />
          <stop offset="55%" stopColor="#23293F" />
          <stop offset="100%" stopColor="#141828" />
        </linearGradient>
      </defs>

      {/* Outer dark sculpted outline */}
      <path
        d="M50 7 L62.8 32.8 L91.4 37 L70.7 57.1 L75.6 85.6 L50 72.1 L24.4 85.6 L29.3 57.1 L8.6 37 L37.2 32.8 Z"
        fill={isLit ? `url(#star-gold-${uid})` : `url(#star-empty-${uid})`}
        stroke={isLit ? '#4A2506' : '#0E1220'}
        strokeWidth="5.5"
        strokeLinejoin="round"
      />

      {/* Inner beveled highlight facets */}
      {isLit ? (
        <>
          <path
            d="M50 13 L60.2 34.4 L83.8 37.8 L66.6 54.4 L70.8 78 L50 66.8 L29.2 78 L33.4 54.4 L16.2 37.8 L39.8 34.4 Z"
            fill="none"
            stroke="#FFF9C4"
            strokeWidth="2.2"
            strokeOpacity="0.82"
            strokeLinejoin="round"
          />
          <path
            d="M50 11 L61 34 L50 51 L39 34 Z"
            fill={`url(#star-hi-${uid})`}
          />
          <path
            d="M14 38 L39 34 L50 51 L32 55 Z"
            fill="#FFF7C2"
            opacity="0.34"
          />
          <circle cx="24" cy="20" r="3.4" fill="#FFFDF0" opacity="0.95" />
          <circle cx="80" cy="22" r="2.6" fill="#FEF08A" opacity="0.88" />
        </>
      ) : (
        <path
          d="M50 15 L59.6 34.8 L81.4 38 L65.6 53.2 L69.4 75 L50 64.8 L30.6 75 L34.4 53.2 L18.6 38 L40.4 34.8 Z"
          fill="none"
          stroke="#47557A"
          strokeWidth="1.8"
          strokeOpacity="0.42"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

/** Small hanging swamp iron lantern dangling from a curved vine bracket outside the wooden scoreboard */
function HangingBoardLantern({ side }: { side: 'left' | 'right' }) {
  const isLeft = side === 'left';
  return (
    <svg
      viewBox="0 0 46 64"
      className={`pointer-events-none absolute top-2.5 z-20 w-[34px] h-[48px] sm:w-[38px] sm:h-[54px] drop-shadow-[0_4px_12px_rgba(251,191,36,0.58)] ${
        isLeft ? '-left-[26px] sm:-left-[28px]' : '-right-[26px] sm:-right-[28px]'
      }`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`hbl-${side}`} cx="50%" cy="45%" r="58%">
          <stop offset="0%" stopColor="#FFFDE7" />
          <stop offset="52%" stopColor="#FCD34D" />
          <stop offset="100%" stopColor="#D97706" />
        </radialGradient>
      </defs>
      {/* Curved vine & iron bracket attaching cleanly to the side of the wooden board */}
      {isLeft ? (
        <path
          d="M44 10 C32 4, 20 8, 18 17"
          fill="none"
          stroke="#4F7030"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M2 10 C14 4, 26 8, 28 17"
          fill="none"
          stroke="#4F7030"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      )}
      <g transform={isLeft ? 'translate(0, 8)' : 'translate(10, 8)'}>
        {/* Hook ring */}
        <path d="M18 4 V11" stroke="#2D1B10" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="18" cy="12" r="2.8" fill="none" stroke="#855830" strokeWidth="2" />
        {/* Roof */}
        <path d="M8 21 L14 14 H22 L28 21 Z" fill="#4E3524" stroke="#1E120A" strokeWidth="2" strokeLinejoin="round" />
        {/* Warm glow aura */}
        <circle cx="18" cy="32" r="15" fill="#FDE047" opacity="0.25" />
        {/* Lantern glass */}
        <path d="M10 21 H26 L23 42 H13 Z" fill={`url(#hbl-${side})`} stroke="#1E120A" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M14 23 L15.5 40 M22 23 L20.5 40" stroke="#78350F" strokeWidth="1.2" opacity="0.55" />
        {/* Base */}
        <path d="M11 42 H25 L23 47 H13 Z" fill="#4E3524" stroke="#1E120A" strokeWidth="2" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

/**
 * Real Interactive Level Complete Popup faithfully matching the visual language,
 * proportions, star arch, crimson ribbon, carved wooden lantern scoreboard,
 * celebrating Swamp Ghost crew, and purple-gold "İLERİ" CTA from the reference.
 * Renders 100% natively via React/SVG/PNG UI (never plays a video).
 */
export function LevelCompleteModal({
  data,
  onReplay,
  onContinue,
  onReturnToMap,
}: LevelCompleteModalProps) {
  const [revealedStars, setRevealedStars] = useState(0);
  const [displayScore, setDisplayScore] = useState(0);

  const safeScore = Math.max(0, Math.round(data.score));
  const safeCoins = Math.max(0, Math.round(data.coins));
  const safeXp = Math.max(0, Math.round(data.xp));

  // Sequential star pop-in + smooth score count-up matching the celebratory cadence
  useEffect(() => {
    setRevealedStars(0);
    setDisplayScore(0);

    const timers: number[] = [];
    for (let s = 1; s <= data.starsEarned; s++) {
      timers.push(window.setTimeout(() => setRevealedStars(s), 180 + (s - 1) * 230));
    }

    let rafId = 0;
    const durationMs = 760;
    const startMs = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startMs) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayScore(Math.round(safeScore * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      window.cancelAnimationFrame(rafId);
    };
  }, [data.completionId, data.starsEarned, safeScore]);

  // Escape key returns safely to World Map
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onReturnToMap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onReturnToMap]);

  const ribbonHeading = useMemo(() => {
    if (data.isNewHighScore) return 'EN YÜKSEK PUAN!';
    if (data.isBoss) return `BOSS ${data.level} YENİLDİ!`;
    return `SEVİYE ${data.level} TAMAMLANDI!`;
  }, [data.isBoss, data.isNewHighScore, data.level]);

  const cornerTagText = data.isBoss
    ? 'BOSS ZAFERİ'
    : `SEVİYE ${data.level}`;

  const rewardSummaryParts = useMemo(() => {
    const items: string[] = [];
    if (safeCoins > 0) items.push(`+${safeCoins} Altın`);
    if (safeXp > 0) items.push(`+${safeXp.toLocaleString('tr-TR')} XP`);
    if (data.specialChestAwarded) items.push('Özel Sandık');
    else if (data.normalChestAwarded) items.push('Sandık');
    if (data.newlyUnlockedMap2) items.push('Gizemli Köy Açıldı!');
    return items;
  }, [
    data.newlyUnlockedMap2,
    data.normalChestAwarded,
    data.specialChestAwarded,
    safeCoins,
    safeXp,
  ]);

  return (
    <div
      data-testid="level-complete-modal"
      data-completed-level={data.level}
      data-completed-difficulty={data.difficulty}
      data-stars-earned={data.starsEarned}
      role="dialog"
      aria-modal="true"
      aria-labelledby="level-complete-heading"
      className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto px-3 py-4 select-none pointer-events-auto bg-[#090F24]/88 backdrop-blur-[4px]"
    >
      {/* Balanced Mobile Victory Card — Midnight Indigo Starburst & Celebration Atmosphere */}
      <div
        data-testid="level-complete-popup-card"
        className="relative w-full max-w-[358px] rounded-[28px] border-[2.5px] border-[#D9A74A]/75 bg-[radial-gradient(circle_at_50%_24%,#29366E_0%,#172047_48%,#0D132E_100%)] px-4 pt-5 pb-5 shadow-[0_24px_64px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,236,179,0.35)] overflow-hidden swamp-modal-enter"
      >
        {/* Subtle Radial Golden-Indigo Light Rays Behind the 3-Star Arch */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-[380px] h-[380px] opacity-30"
          style={{
            background:
              'repeating-conic-gradient(from 0deg, rgba(254,240,138,0.34) 0deg 12deg, transparent 12deg 28deg)',
            maskImage: 'radial-gradient(circle, black 12%, transparent 70%)',
            WebkitMaskImage: 'radial-gradient(circle, black 12%, transparent 70%)',
          }}
        />

        {/* Crescent Moon & Night Sky Twinkles (top-right matching reference) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 80 60"
          className="pointer-events-none absolute top-3 right-3 w-[64px] h-[48px] opacity-85"
        >
          <path
            d="M54 10 C44 12, 39 22, 43 31 C47 39, 57 42, 65 37 C56 44, 42 42, 36 32 C30 22, 35 10, 46 8 C49 7.5, 52 8.5, 54 10 Z"
            fill="#FEF08A"
          />
          <circle cx="24" cy="18" r="2.2" fill="#FEF9C3" />
          <circle cx="68" cy="22" r="1.8" fill="#FDE047" />
          <circle cx="30" cy="40" r="1.6" fill="#BAE6FD" />
        </svg>

        {/* Celebratory Confetti Sprinkles */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {CONFETTI_PIECES.map((c, idx) => (
            <span
              key={idx}
              className="absolute rounded-[2px] opacity-85"
              style={{
                left: c.left,
                top: c.top,
                width: c.w,
                height: c.h,
                backgroundColor: c.color,
                transform: `rotate(${c.rot}deg)`,
              }}
            />
          ))}
        </div>

        {/* 1. TRIUMPH 3-STAR ARCH */}
        <div
          data-testid="level-complete-stars"
          className="relative z-10 flex items-end justify-center gap-1 pt-1 pb-1"
        >
          <div className="-rotate-[14deg] translate-y-2">
            <VictoryStarSvg
              earned={data.starsEarned >= 1}
              revealed={revealedStars >= 1}
              sizeClass="w-[68px] h-[68px] sm:w-[74px] sm:h-[74px]"
              uid="l"
            />
          </div>
          <div className="-mt-3 z-10">
            <VictoryStarSvg
              earned={data.starsEarned >= 2}
              revealed={revealedStars >= 2}
              sizeClass="w-[86px] h-[86px] sm:w-[92px] sm:h-[92px]"
              uid="c"
            />
          </div>
          <div className="rotate-[14deg] translate-y-2">
            <VictoryStarSvg
              earned={data.starsEarned >= 3}
              revealed={revealedStars >= 3}
              sizeClass="w-[68px] h-[68px] sm:w-[74px] sm:h-[74px]"
              uid="r"
            />
          </div>
        </div>

        {/* 2. CRIMSON-PLUM CELEBRATION RIBBON BANNER */}
        <div className="relative z-20 -mt-1.5 mb-2 flex justify-center">
          <div className="relative inline-flex items-center justify-center max-w-[94%]">
            {/* Left & Right Folded Ribbon Tails */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -left-3.5 top-1/2 -translate-y-[42%] w-5 h-7 rounded-l-md border border-[#F59E0B]/70 bg-gradient-to-r from-[#58143B] to-[#881D52] -skew-y-6 shadow-md"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-3.5 top-1/2 -translate-y-[42%] w-5 h-7 rounded-r-md border border-[#F59E0B]/70 bg-gradient-to-l from-[#58143B] to-[#881D52] skew-y-6 shadow-md"
            />
            <div className="relative z-10 rounded-full border-2 border-[#F6C861] bg-gradient-to-b from-[#B82564] via-[#8F1B52] to-[#5E1138] px-5 py-1.5 text-center shadow-[0_6px_16px_rgba(0,0,0,0.58),inset_0_1.5px_0_rgba(255,228,175,0.48)]">
              <h2
                id="level-complete-heading"
                data-testid="level-complete-title"
                className="font-display text-[15px] sm:text-[16.5px] font-black uppercase tracking-[0.04em] text-[#FFF8DC] drop-shadow-[0_2px_2px_rgba(26,4,16,0.9)] whitespace-nowrap"
              >
                {ribbonHeading}
              </h2>
            </div>
          </div>
        </div>

        {/* 3. ORNATE CARVED WOODEN & VINE SCOREBOARD WITH HANGING LANTERNS */}
        <div className="relative z-10 mx-auto mt-2.5 w-full max-w-[272px] sm:max-w-[280px]">
          <HangingBoardLantern side="left" />
          <HangingBoardLantern side="right" />

          {/* Tilted Upper-Left Level Tag cleanly perched on the wooden corner without overlapping the left lantern */}
          <div className="pointer-events-none absolute -top-3 left-3 z-30 -rotate-[7deg]">
            <span className="inline-block rounded-md border border-[#F5C55C] bg-gradient-to-b from-[#9D2257] to-[#63133A] px-2 py-0.5 font-display text-[9px] font-black uppercase tracking-[0.06em] text-[#FFF6D6] shadow-[0_3px_8px_rgba(0,0,0,0.55)]">
              {cornerTagText}
            </span>
          </div>

          {/* Outer Carved Timber Board Frame */}
          <div className="relative rounded-[20px] border-[4px] border-[#6B4223] bg-gradient-to-b from-[#8B5A33] via-[#663E20] to-[#4A2B14] p-1.5 shadow-[0_12px_26px_rgba(0,0,0,0.72),0_0_0_2px_rgba(28,14,6,0.94),inset_0_1.5px_0_rgba(246,204,132,0.42)]">
            {/* Inner Dark Chalkboard Score Cavity */}
            <div className="relative rounded-[13px] border-[2px] border-[#26140A] bg-gradient-to-b from-[#172329] via-[#121C22] to-[#0D151A] px-3 pt-2 pb-2.5 text-center shadow-[inset_0_6px_14px_rgba(0,0,0,0.78)]">
              <div className="font-display text-[12px] font-black uppercase tracking-[0.14em] text-[#FDE047] drop-shadow-[0_1.5px_2px_rgba(0,0,0,0.9)]">
                PUAN
              </div>
              <div
                data-testid="level-complete-score"
                className="mt-0.5 font-display text-[32px] sm:text-[36px] font-black leading-none tracking-[0.02em] tabular-nums bg-gradient-to-b from-[#D9F99D] via-[#4ADE80] to-[#16A34A] bg-clip-text text-transparent drop-shadow-[0_3px_0_rgba(8,28,16,0.95)]"
              >
                {displayScore.toLocaleString('tr-TR')}
              </div>

              {rewardSummaryParts.length > 0 && (
                <div
                  data-testid="level-complete-rewards-line"
                  className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[11px] font-bold text-[#FDE68A]/95"
                >
                  {rewardSummaryParts.map((part, idx) => (
                    <React.Fragment key={part}>
                      {idx > 0 && (
                        <span aria-hidden="true" className="text-[#94A3B8]/70">
                          ·
                        </span>
                      )}
                      <span>{part}</span>
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 4. CELEBRATING SWAMP GHOST CREW ON MOSSY PATCH (Level 1-10 vs Level 11-20 Lineup, Natural Aspect Ratios, Zero Clipping) */}
        <div
          data-testid="level-complete-ghost-crew"
          data-lineup={data.level >= 11 ? 'level-11-20' : 'level-1-10'}
          className="relative z-20 -mt-3 mx-auto flex w-full max-w-[318px] flex-col items-center"
        >
          {data.level >= 11 ? (
            <div className="relative z-10 flex items-end justify-center w-full px-1 gap-0.5">
              {[
                {
                  kind: 'scholar',
                  label: 'Bilgin Hayalet',
                  asset: 'assets/ghosts/scholar.png',
                  cls: 'h-[62px] w-[58px] z-10',
                },
                {
                  kind: 'scary',
                  label: 'Korkunç Hayalet',
                  asset: 'assets/ghosts/scary.png',
                  cls: 'h-[60px] w-[56px] -ml-1 z-10',
                },
                {
                  kind: 'fiery',
                  label: 'Ateşli Hayalet',
                  asset: 'assets/ghosts/fiery.png',
                  cls: 'h-[72px] w-[66px] -mx-1 z-20',
                },
                {
                  kind: 'prankster',
                  label: 'Şakacı Hayalet',
                  asset: 'assets/ghosts/prankster.png',
                  cls: 'h-[58px] w-[54px] -mr-1 z-10',
                },
                {
                  kind: 'wealthy',
                  label: 'Zengin Hayalet',
                  asset: 'assets/ghosts/wealthy.png',
                  cls: 'h-[64px] w-[60px] z-10',
                },
              ].map((ghost) => (
                <img
                  key={ghost.kind}
                  data-testid={`level-complete-ghost-${ghost.kind}`}
                  data-ghost-kind={ghost.kind}
                  src={resolvePublicAssetUrl(ghost.asset)}
                  alt={ghost.label}
                  draggable={false}
                  className={`${ghost.cls} object-contain shrink-0 drop-shadow-[0_5px_9px_rgba(0,0,0,0.66)]`}
                />
              ))}
            </div>
          ) : (
            <div className="relative z-10 flex items-end justify-center w-full px-1">
              <img
                data-testid="level-complete-ghost-normal"
                data-ghost-kind="normal"
                src={resolvePublicAssetUrl('assets/ghosts/normal.png')}
                alt="Normal Hayalet"
                draggable={false}
                className="h-[58px] w-[54px] object-contain -mr-2 drop-shadow-[0_5px_8px_rgba(0,0,0,0.62)]"
              />
              <img
                data-testid="level-complete-ghost-small"
                data-ghost-kind="small"
                src={resolvePublicAssetUrl('assets/ghosts/small.png')}
                alt="Küçük Hayalet"
                draggable={false}
                className="h-[46px] w-[44px] object-contain -mr-1.5 drop-shadow-[0_5px_8px_rgba(0,0,0,0.62)]"
              />
              <img
                data-testid="level-complete-ghost-tall"
                data-ghost-kind="tall"
                src={resolvePublicAssetUrl('assets/ghosts/tall.png')}
                alt="Uzun Hayalet"
                draggable={false}
                className="h-[80px] w-[62px] object-contain z-20 drop-shadow-[0_6px_10px_rgba(0,0,0,0.7)]"
              />
              <img
                data-testid="level-complete-ghost-approacher"
                data-ghost-kind="approacher"
                src={resolvePublicAssetUrl('assets/ghosts/approacher.png')}
                alt="Hızlı Hayalet"
                draggable={false}
                className="h-[56px] w-[54px] object-contain -ml-2 drop-shadow-[0_5px_8px_rgba(0,0,0,0.62)]"
              />
              <img
                data-testid="level-complete-ghost-fat"
                data-ghost-kind="fat"
                src={resolvePublicAssetUrl('assets/ghosts/fat.png')}
                alt="Şişman Hayalet"
                draggable={false}
                className="h-[62px] w-[60px] object-contain -ml-2 drop-shadow-[0_5px_8px_rgba(0,0,0,0.62)]"
              />
            </div>
          )}
          {/* Organic Illustrated Mossy Swamp Patch with Tiny Clover Blossoms */}
          <svg
            aria-hidden="true"
            viewBox="0 0 320 40"
            className="-mt-4 w-[98%] h-[34px] overflow-visible pointer-events-none"
          >
            <defs>
              <radialGradient id="lc-moss-main" cx="50%" cy="32%" r="58%">
                <stop offset="0%" stopColor="#4F9A74" />
                <stop offset="56%" stopColor="#2A614A" />
                <stop offset="100%" stopColor="#16352A" />
              </radialGradient>
            </defs>
            {/* Soft dark swamp drop shadow */}
            <ellipse cx="160" cy="28" rx="146" ry="11" fill="#071122" opacity="0.72" />
            {/* Irregular hand-painted mossy ground silhouette */}
            <path
              d="M24 24 C20 15, 52 10, 92 12 C126 8, 198 8, 232 12 C272 10, 300 15, 296 24 C293 32, 248 35, 160 35 C72 35, 27 32, 24 24 Z"
              fill="url(#lc-moss-main)"
              stroke="#122B22"
              strokeWidth="2.4"
            />
            {/* Soft moss highlight ridges */}
            <path
              d="M52 18 C92 13, 228 13, 268 18"
              fill="none"
              stroke="#79C89B"
              strokeWidth="2.2"
              strokeLinecap="round"
              opacity="0.34"
            />
            {/* Small grass tufts & tiny white swamp blossoms matching reference */}
            <path d="M36 20 L31 12 M39 20 L40 13" stroke="#53A87A" strokeWidth="2" strokeLinecap="round" />
            <path d="M282 20 L287 12 M279 20 L278 13" stroke="#53A87A" strokeWidth="2" strokeLinecap="round" />
            <g transform="translate(64, 24)">
              <circle cx="0" cy="0" r="3.4" fill="#F8FAFC" opacity="0.92" />
              <circle cx="4.5" cy="1.5" r="2.6" fill="#E2E8F0" opacity="0.88" />
              <circle cx="0" cy="0" r="1.2" fill="#FACC15" />
            </g>
            <g transform="translate(248, 25)">
              <circle cx="0" cy="0" r="2.8" fill="#F8FAFC" opacity="0.88" />
              <circle cx="0" cy="0" r="1" fill="#FACC15" />
            </g>
          </svg>
        </div>

        {/* 5. CONSISTENT PURPLE-GOLD CAPSULE BUTTONS: PRIMARY "İLERİ" + "TEKRAR OYNA" & "HARİTA" */}
        <div className="relative z-20 mt-4 flex w-full max-w-[308px] flex-col items-center gap-2.5">
          <SwampButton
            variant="large"
            data-testid="level-complete-continue-btn"
            onClick={onContinue}
            className="w-full !h-[52px]"
            textClassName="!text-[18px] tracking-[0.06em]"
          >
            İLERİ
          </SwampButton>

          <div className="grid w-full grid-cols-2 gap-2.5">
            <SwampButton
              variant="medium"
              data-testid="level-complete-replay-btn"
              onClick={onReplay}
              className="w-full !min-w-0 !h-[44px]"
              textClassName="!text-[11px] sm:!text-[12px] tracking-[0.02em] !px-1.5 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>YENİDEN BAŞLAT</span>
            </SwampButton>

            <SwampButton
              variant="medium"
              data-testid="level-complete-map-btn"
              onClick={onReturnToMap}
              className="w-full !min-w-0 !h-[44px]"
              textClassName="!text-[11px] sm:!text-[12px] tracking-[0.02em] !px-1.5 whitespace-nowrap"
            >
              <MapIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>HARİTAYA DÖN</span>
            </SwampButton>
          </div>
        </div>
      </div>
    </div>
  );
}
