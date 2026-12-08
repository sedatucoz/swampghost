import React from 'react';
import { Crown, Map as MapIcon, Play, RotateCcw } from 'lucide-react';
import { type DifficultyId, getDifficultyProfile } from '../game/difficulty';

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
}

interface LevelCompleteModalProps {
  data: LevelCompleteModalData;
  onReplay: () => void;
  onContinue: () => void;
  onReturnToMap: () => void;
}

function CartoonStar({ filled, size }: { filled: boolean; size: 'side' | 'center' }) {
  const dims = size === 'center' ? 'h-[78px] w-[78px]' : 'h-[60px] w-[60px]';
  return (
    <svg
      viewBox="0 0 64 64"
      className={`${dims} drop-shadow-[0_6px_12px_rgba(0,0,0,0.5)] transition-transform duration-300`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`star-gold-${size}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFF6A3" />
          <stop offset="42%" stopColor="#FFD33D" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
        <linearGradient id={`star-empty-${size}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#4B5268" />
          <stop offset="100%" stopColor="#282C3B" />
        </linearGradient>
      </defs>
      <path
        d="M32 4.5 L40.2 21.3 L58.8 24 L45.3 37.1 L48.5 55.6 L32 46.8 L15.5 55.6 L18.7 37.1 L5.2 24 L23.8 21.3 Z"
        fill={filled ? `url(#star-gold-${size})` : `url(#star-empty-${size})`}
        stroke="#24160E"
        strokeWidth="3.6"
        strokeLinejoin="round"
      />
      {filled && (
        <path
          d="M32 10.5 L37.3 21.8 L26.7 21.8 Z"
          fill="#FFFDF0"
          opacity="0.52"
        />
      )}
    </svg>
  );
}

function CartoonGoldCoinIcon() {
  return (
    <svg viewBox="0 0 36 36" className="h-7 w-7 shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.3)]" aria-hidden="true">
      <defs>
        <linearGradient id="lc-coin-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF08A" />
          <stop offset="50%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <circle cx="18" cy="18" r="14.5" fill="url(#lc-coin-grad)" stroke="#2A180D" strokeWidth="2.8" />
      <circle cx="18" cy="18" r="9.6" fill="none" stroke="#B45309" strokeWidth="2" opacity="0.7" />
      <path d="M13 13 Q18 9.5 23 13" fill="none" stroke="#FFFBEB" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
    </svg>
  );
}

function CartoonXpStarIcon() {
  return (
    <svg viewBox="0 0 42 42" className="h-8 w-8 shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.3)]" aria-hidden="true">
      <defs>
        <linearGradient id="lc-xp-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#BAE6FD" />
          <stop offset="55%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <path
        d="M21 3.2 L26.3 14.1 L38.3 15.8 L29.6 24.3 L31.7 36.2 L21 30.6 L10.3 36.2 L12.4 24.3 L3.7 15.8 L15.7 14.1 Z"
        fill="url(#lc-xp-grad)"
        stroke="#172554"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <text
        x="21"
        y="24.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="10.5"
        fontWeight="900"
        fontFamily="Fredoka, sans-serif"
        stroke="#1E3A8A"
        strokeWidth="0.6"
      >
        XP
      </text>
    </svg>
  );
}

function MiniRewardChestIcon({ variant }: { variant: 'normal' | 'special' }) {
  const isSpecial = variant === 'special';
  return (
    <svg
      viewBox="0 0 48 44"
      className="h-8 w-8 shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.3)]"
      aria-hidden="true"
    >
      <rect
        x="7"
        y="19"
        width="34"
        height="19"
        rx="4"
        fill={isSpecial ? '#2B6E58' : '#8A5A32'}
        stroke="#24150B"
        strokeWidth="2.6"
      />
      <path
        d="M6 19 C6 10, 12 6, 24 6 C36 6, 42 10, 42 19 Z"
        fill={isSpecial ? '#36876C' : '#A46D3D'}
        stroke="#24150B"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <rect
        x="12"
        y="7"
        width="4.5"
        height="31"
        fill={isSpecial ? '#FACC15' : '#D4AF6A'}
        stroke="#24150B"
        strokeWidth="1.6"
      />
      <rect
        x="31.5"
        y="7"
        width="4.5"
        height="31"
        fill={isSpecial ? '#FACC15' : '#D4AF6A'}
        stroke="#24150B"
        strokeWidth="1.6"
      />
      <rect
        x="20"
        y="16"
        width="8"
        height="9"
        rx="2"
        fill={isSpecial ? '#FDE047' : '#D4AF6A'}
        stroke="#24150B"
        strokeWidth="1.8"
      />
      <circle
        cx="24"
        cy="20.5"
        r="2"
        fill={isSpecial ? '#C084FC' : '#93C5FD'}
        stroke="#24150B"
        strokeWidth="1.2"
      />
    </svg>
  );
}

export function LevelCompleteModal({
  data,
  onReplay,
  onContinue,
  onReturnToMap,
}: LevelCompleteModalProps) {
  const diffProfile = getDifficultyProfile(data.difficulty);
  const levelLabel = data.isBoss
    ? data.level === 20
      ? 'SEVİYE 20 · DEV BOSS'
      : `SEVİYE ${data.level} · BOSS`
    : `SEVİYE ${data.level}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="level-complete-heading"
      data-testid="level-complete-modal"
      data-completed-level={data.level}
      data-completed-difficulty={data.difficulty}
      data-stars-earned={data.starsEarned}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0A1117]/82 px-3 py-4 backdrop-blur-[4px] overflow-y-auto"
    >
      <div className="relative mx-auto flex w-full max-w-[384px] flex-col items-center">
        {/* Festive Confetti & Firefly Accents Behind Mascot */}
        <div className="pointer-events-none relative flex flex-col items-center">
          <div className="relative flex h-[96px] w-[140px] items-end justify-center">
            <span className="absolute left-2 top-5 h-2.5 w-2.5 rounded-full bg-[#FEF08A] shadow-[0_0_10px_#FEF08A]" />
            <span className="absolute right-3 top-3 h-2.5 w-2.5 rounded-full bg-[#86EFAC] shadow-[0_0_10px_#86EFAC]" />
            <span className="absolute left-8 top-1 h-2 w-3.5 -rotate-25 rounded-sm bg-[#F472B6]" />
            <span className="absolute right-9 top-1 h-2 w-3.5 rotate-25 rounded-sm bg-[#38BDF8]" />
            <span className="absolute left-0 top-12 h-2 w-3 rotate-12 rounded-sm bg-[#FBBF24]" />
            <span className="absolute right-1 top-12 h-2 w-3 -rotate-18 rounded-sm bg-[#FB7185]" />

            {/* Cute Celebratory Ghost Mascot Wearing Mini Crown */}
            <div className="relative z-10 flex flex-col items-center">
              <Crown
                className="mb-[-10px] ml-8 h-7 w-7 rotate-16 fill-[#FACC15] text-[#2A180D] drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]"
                strokeWidth={2.4}
              />
              <img
                src="/assets/ghosts/normal.png"
                alt="Sevimli Bataklık Hayaleti"
                draggable={false}
                className="h-[88px] w-[88px] object-contain drop-shadow-[0_8px_14px_rgba(0,0,0,0.55)] select-none"
              />
            </div>
          </div>

          {/* Big Carved Wooden Ribbon Banner */}
          <div className="relative z-20 -mt-3 flex items-center justify-center">
            <div className="relative rounded-2xl border-[3.5px] border-[#26160D] bg-gradient-to-b from-[#C68F56] via-[#A66F3B] to-[#7D4F27] px-6 py-2.5 shadow-[0_6px_0_#3A2111,0_12px_24px_rgba(0,0,0,0.55)]">
              {/* Subtle wood grain lines */}
              <div className="pointer-events-none absolute inset-x-3 top-1.5 h-[2px] rounded-full bg-[#E6B882]/40" />
              <div className="pointer-events-none absolute inset-x-4 bottom-1.5 h-[2px] rounded-full bg-[#4E2F16]/45" />
              {/* Small swamp leaf vine accents on banner corners */}
              <span className="pointer-events-none absolute -left-2 -top-2 h-4 w-4 rounded-tl-full rounded-br-full border-2 border-[#1A2F1B] bg-[#4ADE80] -rotate-15" />
              <span className="pointer-events-none absolute -right-2 -top-2 h-4 w-4 rounded-tr-full rounded-bl-full border-2 border-[#1A2F1B] bg-[#4ADE80] rotate-15" />
              <h2
                id="level-complete-heading"
                className="font-['Fredoka',sans-serif] text-center text-[23px] sm:text-[26px] font-extrabold tracking-wide text-[#FFE26A] whitespace-nowrap"
                style={{
                  textShadow:
                    '0 2px 0 #2B170B, 0 -1px 0 #2B170B, 2px 0 0 #2B170B, -2px 0 0 #2B170B, 0 4px 8px rgba(0,0,0,0.45)',
                }}
              >
                BÖLÜM TAMAMLANDI!
              </h2>
            </div>
          </div>
        </div>

        {/* 3 Prominent Cartoon Stars Row */}
        <div
          data-testid="level-complete-stars"
          aria-label={`${data.starsEarned} / 3 Yıldız`}
          className="relative z-20 mt-2.5 mb-2 flex items-end justify-center gap-2.5"
        >
          <div className="-rotate-10 translate-y-2" data-star-filled={data.starsEarned >= 1 ? 'true' : 'false'}>
            <CartoonStar filled={data.starsEarned >= 1} size="side" />
          </div>
          <div className="-translate-y-1" data-star-filled={data.starsEarned >= 2 ? 'true' : 'false'}>
            <CartoonStar filled={data.starsEarned >= 2} size="center" />
          </div>
          <div className="rotate-10 translate-y-2" data-star-filled={data.starsEarned >= 3 ? 'true' : 'false'}>
            <CartoonStar filled={data.starsEarned >= 3} size="side" />
          </div>
        </div>

        {/* Parchment Scroll Card with Dark Level Header Plaque */}
        <div className="relative mt-3 w-full">
          {/* Overlapping Dark Plum Level Plate */}
          <div className="relative z-20 mx-auto -mb-5 flex w-fit max-w-[92%] items-center justify-center rounded-xl border-[3px] border-[#191224] bg-gradient-to-b from-[#3B2E54] to-[#261D38] px-5 py-1.5 shadow-[0_4px_0_#130D1C]">
            <span
              data-testid="level-complete-level-label"
              className="font-['Fredoka',sans-serif] text-lg font-extrabold tracking-wide text-[#FFF5E1] whitespace-nowrap"
            >
              {levelLabel}
            </span>
          </div>

          {/* Warm Aged Parchment Card */}
          <div className="relative z-10 rounded-[22px] border-[3.5px] border-[#26180E] bg-gradient-to-b from-[#F5E7CB] via-[#ECD7B2] to-[#DFC497] px-5 pb-5 pt-8 shadow-[0_14px_34px_rgba(0,0,0,0.58),inset_0_2px_0_rgba(255,255,255,0.65)]">
            {/* Subtle Difficulty Caption (Clean unboxed typography) */}
            <div className="text-center text-xs font-extrabold tracking-wider text-[#6E4927]/90 uppercase">
              {diffProfile.label} · {diffProfile.shortTag}
            </div>

            {/* Special Milestone Announcements for Level 10 & Level 20 Bosses */}
            {data.isFirstReleaseComplete && (
              <div
                data-testid="first-release-complete-banner"
                className="mt-2.5 rounded-xl border-2 border-[#78350F]/45 bg-[#FEF3C7]/90 px-3 py-2 text-center text-xs font-extrabold text-[#78350F]"
              >
                İLK SÜRÜM TAMAMLANDI! Seviye 1–20 macerasını bitirdin!
              </div>
            )}
            {data.level === 10 && data.isBoss && data.newlyUnlockedMap2 && (
              <div
                data-testid="map2-unlocked-banner"
                className="mt-2.5 rounded-xl border-2 border-[#065F46]/40 bg-[#D1FAE5]/90 px-3 py-2 text-center text-xs font-extrabold text-[#065F46]"
              >
                Harita 2 · Gizemli Köy kilidi açıldı!
              </div>
            )}

            {/* Real Level Stats: SKOR, ALTIN, EXP */}
            <div className="mt-3.5 space-y-2.5 text-center font-['Fredoka',sans-serif]">
              <div
                data-testid="level-complete-score"
                className="flex items-center justify-center gap-2 text-[26px] font-extrabold leading-tight text-[#4A2A12] tabular-nums"
              >
                <span>SKOR:</span>
                <span>{data.score.toLocaleString('tr-TR')}</span>
              </div>

              <div
                data-testid="level-complete-coins"
                className="flex items-center justify-center gap-2 text-[25px] font-extrabold leading-tight text-[#4A2A12] tabular-nums"
              >
                <span>ALTIN:</span>
                <span className="text-[#8C4A08]">+{data.coins.toLocaleString('tr-TR')}</span>
                <CartoonGoldCoinIcon />
              </div>

              <div
                data-testid="level-complete-xp"
                className="flex items-center justify-center gap-2 text-[25px] font-extrabold leading-tight text-[#4A2A12] tabular-nums"
              >
                <span>EXP:</span>
                <span className="text-[#1D4ED8]">+{data.xp.toLocaleString('tr-TR')}</span>
                <CartoonXpStarIcon />
              </div>
            </div>

            {/* Clean Unboxed Escape Evaluation Caption */}
            <div
              data-testid="level-complete-escapes"
              className="mt-2.5 text-center text-xs font-bold text-[#6A4728] tabular-nums"
            >
              Kaçan Hayalet: {data.escapedCount} / {data.escapeLimit} · {data.starsEarned}/3 Yıldız
            </div>

            {/* Earned Treasure Chest Rewards (Displayed Separately When Both Earned) */}
            {(data.normalChestAwarded || data.specialChestAwarded) && (
              <div
                data-testid="level-complete-chests"
                className="mt-3 space-y-2"
              >
                {data.normalChestAwarded && (
                  <div
                    data-testid="level-complete-normal-chest"
                    className="flex items-center justify-between gap-2 rounded-xl border-2 border-[#7C4F24] bg-[#FFF4D6] px-3 py-2 shadow-[0_2px_0_rgba(124,79,36,0.35)]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <MiniRewardChestIcon variant="normal" />
                      <div className="min-w-0 text-left">
                        <div className="text-xs font-extrabold text-[#4A2A12] leading-tight">
                          +1 Normal Sandık
                        </div>
                        <div className="text-[10.5px] font-bold text-[#7A5026] leading-tight">
                          3 Yıldız Tamamlama Ödülü
                        </div>
                      </div>
                    </div>
                    <span className="rounded-lg bg-[#7C4F24] px-2 py-0.5 text-[10px] font-black text-[#FFF5D6] shrink-0">
                      3★
                    </span>
                  </div>
                )}

                {data.specialChestAwarded && (
                  <div
                    data-testid="level-complete-special-chest"
                    className="flex items-center justify-between gap-2 rounded-xl border-2 border-[#1E5C45] bg-[#E2F7EC] px-3 py-2 shadow-[0_2px_0_rgba(30,92,69,0.35)]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <MiniRewardChestIcon variant="special" />
                      <div className="min-w-0 text-left">
                        <div className="text-xs font-extrabold text-[#123D2D] leading-tight">
                          +1 Özel Ödül Sandığı
                        </div>
                        <div className="text-[10.5px] font-bold text-[#1F5E46] leading-tight">
                          Seviye {data.level} Boss Ödülü
                        </div>
                      </div>
                    </div>
                    <span className="rounded-lg bg-[#1E5C45] px-2 py-0.5 text-[10px] font-black text-[#FDE68A] shrink-0">
                      BOSS
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Tactile Cartoon Action Buttons: TEKRAR (Orange) & DEVAM (Green) */}
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                data-testid="level-complete-replay-btn"
                onClick={onReplay}
                className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border-[3px] border-[#26160D] bg-gradient-to-b from-[#FFBE55] via-[#FA932B] to-[#E67312] px-3 py-2.5 font-['Fredoka',sans-serif] text-[17px] font-extrabold tracking-wide text-[#2A1406] shadow-[0_5px_0_#9A4309,inset_0_2px_0_rgba(255,255,255,0.45)] transition-transform duration-150 hover:brightness-105 active:translate-y-[3px] active:shadow-[0_2px_0_#9A4309] cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-5 w-5 shrink-0 stroke-[2.8]" />
                TEKRAR
              </button>

              <button
                type="button"
                data-testid="level-complete-continue-btn"
                onClick={onContinue}
                className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border-[3px] border-[#133219] bg-gradient-to-b from-[#74F57C] via-[#3AD95A] to-[#1DB33E] px-3 py-2.5 font-['Fredoka',sans-serif] text-[17px] font-extrabold tracking-wide text-[#082B10] shadow-[0_5px_0_#13752A,inset_0_2px_0_rgba(255,255,255,0.5)] transition-transform duration-150 hover:brightness-105 active:translate-y-[3px] active:shadow-[0_2px_0_#13752A] cursor-pointer whitespace-nowrap"
              >
                DEVAM
                <Play className="h-5 w-5 shrink-0 fill-current" />
              </button>
            </div>

            {/* ANA SAYFA button — navigates directly to the active World Map screen */}
            <button
              type="button"
              data-testid="level-complete-home-btn"
              onClick={onReturnToMap}
              className="mt-3 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-[#191224] bg-gradient-to-b from-[#514074] via-[#3B2E54] to-[#291F3D] px-4 py-2 font-['Fredoka',sans-serif] text-[15px] font-extrabold tracking-wide text-[#FFF5E1] shadow-[0_4px_0_#150E22,inset_0_2px_0_rgba(255,255,255,0.22)] transition-transform duration-150 hover:brightness-110 active:translate-y-[2px] active:shadow-[0_2px_0_#150E22] cursor-pointer whitespace-nowrap"
            >
              <MapIcon className="h-4.5 w-4.5 shrink-0 stroke-[2.6]" />
              ANA SAYFA
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
