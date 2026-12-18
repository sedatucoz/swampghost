import React from 'react';
import { Crown, Home, Play, RotateCcw, Sparkles } from 'lucide-react';
import { type DifficultyId, getDifficultyProfile } from '../game/difficulty';
import { SwampGhostSprite } from './SwampGhostSprite';
import { SwampOrnateCard, SwampOrnateModalShell } from './SwampOrnateModalShell';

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
  onReturnToHome?: () => void;
}

function FacetedSwampStar({ filled, size }: { filled: boolean; size: 'side' | 'center' }) {
  const dims =
    size === 'center'
      ? 'h-[54px] w-[54px] sm:h-[60px] sm:w-[60px]'
      : 'h-[42px] w-[42px] sm:h-[48px] sm:w-[48px]';
  const idSuffix = `${size}-${filled ? 'on' : 'off'}`;
  return (
    <svg
      viewBox="0 0 64 64"
      className={`${dims} ${
        filled
          ? 'drop-shadow-[0_0_12px_rgba(250,204,21,0.58)]'
          : 'drop-shadow-[0_4px_8px_rgba(8,6,18,0.62)]'
      }`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`lc-star-gold-${idSuffix}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFF7B8" />
          <stop offset="46%" stopColor="#F5C445" />
          <stop offset="100%" stopColor="#C87E1A" />
        </linearGradient>
        <linearGradient id={`lc-star-shade-${idSuffix}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#3B2B54" />
          <stop offset="100%" stopColor="#1E142E" />
        </linearGradient>
      </defs>
      <path
        d="M32 5 L40 21.5 L58.2 24.2 L45 37 L48.2 55.2 L32 46.6 L15.8 55.2 L19 37 L5.8 24.2 L24 21.5 Z"
        fill={filled ? `url(#lc-star-gold-${idSuffix})` : `url(#lc-star-shade-${idSuffix})`}
        stroke={filled ? '#63370B' : '#533B74'}
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      {filled ? (
        <>
          <path d="M32 5 L32 34 L24 21.5 Z" fill="#FFFBE0" opacity="0.62" />
          <path d="M32 34 L58.2 24.2 L40 21.5 Z" fill="#FFE680" opacity="0.45" />
          <path d="M32 34 L48.2 55.2 L32 46.6 Z" fill="#9A590D" opacity="0.34" />
          <path d="M32 34 L15.8 55.2 L19 37 Z" fill="#B76D14" opacity="0.28" />
        </>
      ) : (
        <path d="M32 10 L36.5 22 L27.5 22 Z" fill="#A78BFA" opacity="0.18" />
      )}
    </svg>
  );
}

function OrnateGoldCoinIcon() {
  return (
    <svg
      viewBox="0 0 36 36"
      className="h-5 w-5 sm:h-6 sm:w-6 shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.4)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="lc-coin-swamp-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF2A6" />
          <stop offset="50%" stopColor="#F0BD3C" />
          <stop offset="100%" stopColor="#B86B14" />
        </linearGradient>
      </defs>
      <circle cx="18" cy="18" r="14.5" fill="url(#lc-coin-swamp-grad)" stroke="#52310E" strokeWidth="2.4" />
      <circle cx="18" cy="18" r="9.8" fill="none" stroke="#9A5610" strokeWidth="1.8" opacity="0.72" />
      <path d="M13 13 Q18 9.6 23 13" fill="none" stroke="#FFFBEB" strokeWidth="2" strokeLinecap="round" opacity="0.88" />
    </svg>
  );
}

function OrnateXpStarIcon() {
  return (
    <svg
      viewBox="0 0 42 42"
      className="h-6 w-6 shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.4)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="lc-xp-swamp-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#CCFBF1" />
          <stop offset="52%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0F766E" />
        </linearGradient>
      </defs>
      <path
        d="M21 3.5 L26.2 14.2 L38 15.9 L29.5 24.2 L31.5 36 L21 30.5 L10.5 36 L12.5 24.2 L4 15.9 L15.8 14.2 Z"
        fill="url(#lc-xp-swamp-grad)"
        stroke="#134E4A"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MiniRewardChestIcon({ variant }: { variant: 'normal' | 'special' | 'empty' }) {
  const isSpecial = variant === 'special';
  const isEmpty = variant === 'empty';
  return (
    <svg
      viewBox="0 0 48 44"
      className={`h-8 w-8 shrink-0 drop-shadow-[0_2px_5px_rgba(0,0,0,0.45)] ${isEmpty ? 'opacity-60 grayscale-[35%]' : ''}`}
      aria-hidden="true"
    >
      <rect
        x="7"
        y="19"
        width="34"
        height="19"
        rx="4"
        fill={isSpecial ? '#6D28D9' : isEmpty ? '#4A3A63' : '#8A5A32'}
        stroke="#24150B"
        strokeWidth="2.5"
      />
      <path
        d="M6 19 C6 10, 12 6, 24 6 C36 6, 42 10, 42 19 Z"
        fill={isSpecial ? '#9333EA' : isEmpty ? '#5D4A78' : '#A46D3D'}
        stroke="#24150B"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <rect
        x="12"
        y="7"
        width="4.5"
        height="31"
        fill={isSpecial ? '#FDE047' : isEmpty ? '#9C8AB8' : '#D4AF6A'}
        stroke="#24150B"
        strokeWidth="1.5"
      />
      <rect
        x="31.5"
        y="7"
        width="4.5"
        height="31"
        fill={isSpecial ? '#FDE047' : isEmpty ? '#9C8AB8' : '#D4AF6A'}
        stroke="#24150B"
        strokeWidth="1.5"
      />
      <rect
        x="20"
        y="16"
        width="8"
        height="9"
        rx="2"
        fill={isSpecial ? '#FDE047' : isEmpty ? '#B8A8CF' : '#F5C445'}
        stroke="#24150B"
        strokeWidth="1.7"
      />
      <circle
        cx="24"
        cy="20.5"
        r="2"
        fill={isSpecial ? '#F0ABFC' : isEmpty ? '#6B5A87' : '#5EEAD4'}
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
  onReturnToHome,
}: LevelCompleteModalProps) {
  const diffProfile = getDifficultyProfile(data.difficulty);
  const levelLabel = data.isBoss
    ? data.level === 20
      ? 'SEVİYE 20 · DEV BOSS'
      : `SEVİYE ${data.level} · BOSS`
    : `SEVİYE ${data.level}`;
  const hasAnyChest = Boolean(data.normalChestAwarded || data.specialChestAwarded);
  const handleHomeAction = onReturnToHome ?? onReturnToMap;

  return (
    <div
      data-completed-level={data.level}
      data-completed-difficulty={data.difficulty}
      data-stars-earned={data.starsEarned}
    >
      <SwampOrnateModalShell
        ariaLabelledBy="level-complete-heading"
        testId="level-complete-modal"
        zIndexClass="z-40"
        maxWidthClass="max-w-[min(95vw,440px)]"
        ribbonTopOverlay={
          <div className="relative flex h-[62px] w-[144px] items-end justify-center">
            <div className="absolute inset-x-4 bottom-0 h-10 rounded-full bg-[radial-gradient(circle,rgba(192,132,252,0.42)_0%,rgba(250,204,21,0.22)_54%,transparent_78%)]" />
            <span className="absolute left-3 top-4 h-2 w-2 rounded-full bg-[#FDE68A] shadow-[0_0_8px_#FDE68A]" />
            <span className="absolute right-3 top-2 h-2 w-2 rounded-full bg-[#6EE7B7] shadow-[0_0_8px_#6EE7B7]" />
            <div className="relative z-10 flex flex-col items-center">
              <Crown
                className="mb-[-9px] ml-6 h-5 w-5 rotate-14 fill-[#F5C445] text-[#4A2F11] drop-shadow-[0_2px_4px_rgba(0,0,0,0.55)]"
                strokeWidth={2.4}
              />
              <div className="h-[58px] w-[58px] flex items-center justify-center drop-shadow-[0_6px_12px_rgba(7,16,12,0.62)]">
                <SwampGhostSprite kind="normal" className="h-full w-full" />
              </div>
            </div>
          </div>
        }
        ribbonTitle="BÖLÜM TAMAMLANDI!"
        belowRibbon={
          <div className="flex flex-col items-center gap-1.5 w-full">
            {/* 3 Faceted Glowing Stars */}
            <div
              data-testid="level-complete-stars"
              aria-label={`${data.starsEarned} / 3 Yıldız`}
              className="flex items-end justify-center gap-2"
            >
              <div
                className="swamp-star-pop-1 -rotate-10 translate-y-1"
                data-star-filled={data.starsEarned >= 1 ? 'true' : 'false'}
              >
                <FacetedSwampStar filled={data.starsEarned >= 1} size="side" />
              </div>
              <div
                className="swamp-star-pop-2 -translate-y-0.5"
                data-star-filled={data.starsEarned >= 2 ? 'true' : 'false'}
              >
                <FacetedSwampStar filled={data.starsEarned >= 2} size="center" />
              </div>
              <div
                className="swamp-star-pop-3 rotate-10 translate-y-1"
                data-star-filled={data.starsEarned >= 3 ? 'true' : 'false'}
              >
                <FacetedSwampStar filled={data.starsEarned >= 3} size="side" />
              </div>
            </div>

            {/* Level & Difficulty Crest (NO score multiplier!) */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span
                data-testid="level-complete-level-label"
                className="rounded-lg border border-[#e3b25a] bg-gradient-to-b from-[#4f267c] to-[#2e144f] px-3.5 py-1 font-display text-[13px] sm:text-[14px] font-black tracking-wider text-[#fff5d2] shadow-[0_3px_8px_rgba(0,0,0,0.45)]"
              >
                {levelLabel}
              </span>
              <span
                data-testid="level-complete-difficulty-label"
                className="inline-flex items-center gap-1 rounded-lg border border-[#d8a556]/85 bg-[#231538]/95 px-3 py-1 text-[11px] sm:text-[12px] font-black tracking-[0.1em] uppercase text-[#fde68a]"
              >
                <Crown className="h-3 w-3 text-[#fbbf24]" aria-hidden="true" />
                {diffProfile.label}
              </span>
            </div>
          </div>
        }
        bottomFooter={
          <div className="w-full space-y-2">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="level-complete-replay-btn"
                onClick={onReplay}
                className="relative inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#d8a556] bg-gradient-to-b from-[#6e31ae] via-[#532189] to-[#391463] px-3 py-2 font-display text-[14.5px] sm:text-[15.5px] font-black tracking-wide text-[#fff7dc] shadow-[0_4px_12px_rgba(0,0,0,0.5),inset_0_1.5px_0_rgba(255,228,168,0.34)] cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4 shrink-0 text-[#fde68a] stroke-[2.6]" aria-hidden="true" />
                <span>Tekrar</span>
              </button>

              <button
                type="button"
                data-testid="level-complete-continue-btn"
                onClick={onContinue}
                className="relative inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#fde68a] bg-gradient-to-b from-[#fcd34d] via-[#eab308] to-[#b45309] px-3 py-2 font-display text-[14.5px] sm:text-[15.5px] font-black tracking-wide text-[#2c1303] shadow-[0_0_16px_rgba(250,204,21,0.38),0_4px_12px_rgba(0,0,0,0.48),inset_0_1.5px_0_rgba(255,253,230,0.72)] cursor-pointer whitespace-nowrap"
              >
                <span>Devam</span>
                <Play className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              data-testid="level-complete-home-btn"
              onClick={handleHomeAction}
              className="relative inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-[#c8964c]/90 bg-gradient-to-b from-[#492572] via-[#341a56] to-[#23103b] px-4 py-2 font-display text-[13.5px] sm:text-[14.5px] font-black tracking-wide text-[#fef3c7] shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,228,168,0.24)] cursor-pointer whitespace-nowrap"
            >
              <Home className="h-4 w-4 shrink-0 text-[#fde68a]" aria-hidden="true" />
              <span>Ana Sayfa</span>
            </button>
          </div>
        }
      >
        {/* Special Milestone Banners (Level 10 & Level 20) */}
        {data.isFirstReleaseComplete && (
          <div
            data-testid="first-release-complete-banner"
            className="rounded-xl border border-[#f5d07a]/75 bg-gradient-to-r from-[#582688]/90 via-[#6f30a8]/90 to-[#582688]/90 px-3 py-2 text-center text-[11.5px] font-extrabold text-[#fef08a] shadow-inner"
          >
            İLK SÜRÜM TAMAMLANDI! Seviye 1–20 macerasını bitirdin!
          </div>
        )}
        {data.level === 10 && data.isBoss && data.newlyUnlockedMap2 && (
          <div
            data-testid="map2-unlocked-banner"
            className="rounded-xl border border-[#34d399]/70 bg-[#0d3b31]/90 px-3 py-2 text-center text-[11.5px] font-extrabold text-[#a7f3d0]"
          >
            Harita 2 · Gizemli Köy kilidi açıldı!
          </div>
        )}

        {/* Primary Real Stats Card: SKOR, ALTIN, PUAN */}
        <SwampOrnateCard className="px-3.5 py-3">
          <div className="grid grid-cols-1 gap-2">
            <div
              data-testid="level-complete-score"
              className="flex items-center justify-between rounded-xl border border-[#c8964c]/45 bg-[#1b112c]/78 px-3 py-2"
            >
              <span className="text-[11px] font-black uppercase tracking-[0.12em] text-[#d8c4f4]">
                SKOR
              </span>
              <span className="font-mono-num text-[20px] sm:text-[22px] font-black text-[#fff7dc] tabular-nums">
                {data.score.toLocaleString('tr-TR')}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div
                data-testid="level-complete-coins"
                className="flex items-center justify-between gap-1.5 rounded-xl border border-[#c8964c]/45 bg-[#1b112c]/78 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-black uppercase tracking-wider text-[#d8c4f4]">
                    ALTIN
                  </div>
                  <div className="font-mono-num text-[17px] sm:text-[19px] font-black text-[#fde047] tabular-nums leading-tight">
                    +{data.coins.toLocaleString('tr-TR')}
                  </div>
                </div>
                <OrnateGoldCoinIcon />
              </div>

              <div
                data-testid="level-complete-xp"
                className="flex items-center justify-between gap-1.5 rounded-xl border border-[#c8964c]/45 bg-[#1b112c]/78 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-black uppercase tracking-wider text-[#d8c4f4]">
                    PUAN
                  </div>
                  <div className="font-mono-num text-[17px] sm:text-[19px] font-black text-[#67e8f9] tabular-nums leading-tight">
                    +{data.xp.toLocaleString('tr-TR')}
                  </div>
                </div>
                <OrnateXpStarIcon />
              </div>
            </div>
          </div>

          {/* Escape & Star Evaluation */}
          <div
            data-testid="level-complete-escapes"
            className="mt-2.5 flex items-center justify-center gap-2 rounded-lg border border-[#c8964c]/30 bg-[#150d24]/70 px-2.5 py-1.5 text-center text-[11.5px] font-bold text-[#e9ddff] tabular-nums"
          >
            <span>
              Kaçan Hayalet: <strong className="text-[#fde68a]">{data.escapedCount} / {data.escapeLimit}</strong>
            </span>
            <span className="text-[#c8964c]">•</span>
            <span>
              <strong className="text-[#fde047]">{data.starsEarned}/3</strong> Yıldız
            </span>
          </div>
        </SwampOrnateCard>

        {/* Sandık Ödülü Panel — ALWAYS cleanly rendered (honest zero state when no chest earned) */}
        <SwampOrnateCard testId="level-complete-chests" className="px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.1em] text-[#fde68a]">
              <Sparkles className="h-3.5 w-3.5 text-[#facc15]" aria-hidden="true" />
              <span>Sandık Ödülü</span>
            </span>
            <span className="text-[10px] font-bold text-[#d8c4f4]">
              {hasAnyChest ? 'Cüzdana Eklendi' : '0 Sandık'}
            </span>
          </div>

          {hasAnyChest ? (
            <div className="space-y-1.5">
              {data.normalChestAwarded && (
                <div
                  data-testid="level-complete-normal-chest"
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#d8a556]/70 bg-[#2a1a42]/92 px-2.5 py-1.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <MiniRewardChestIcon variant="normal" />
                    <div className="min-w-0 text-left">
                      <div className="text-[12px] font-extrabold text-[#fff6d6] leading-tight">
                        +1 Normal Sandık
                      </div>
                      <div className="text-[10px] font-semibold text-[#d4c2ee] leading-tight">
                        3 Yıldız Tamamlama Ödülü
                      </div>
                    </div>
                  </div>
                  <span className="rounded-md border border-[#fde047]/60 bg-[#6b3410] px-1.5 py-0.5 text-[10px] font-black text-[#fef08a] shrink-0">
                    3★
                  </span>
                </div>
              )}

              {data.specialChestAwarded && (
                <div
                  data-testid="level-complete-special-chest"
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#c084fc]/70 bg-[#2f164c]/92 px-2.5 py-1.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <MiniRewardChestIcon variant="special" />
                    <div className="min-w-0 text-left">
                      <div className="text-[12px] font-extrabold text-[#f5d0fe] leading-tight">
                        +1 Özel Ödül Sandığı
                      </div>
                      <div className="text-[10px] font-semibold text-[#ddd6fe] leading-tight">
                        Seviye {data.level} Boss Ödülü
                      </div>
                    </div>
                  </div>
                  <span className="rounded-md border border-[#e879f9]/60 bg-[#581c87] px-1.5 py-0.5 text-[10px] font-black text-[#fde68a] shrink-0">
                    BOSS
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div
              data-testid="level-complete-no-chest"
              className="flex items-center gap-2.5 rounded-xl border border-[#c8964c]/35 bg-[#1b112c]/75 px-2.5 py-2"
            >
              <MiniRewardChestIcon variant="empty" />
              <div className="min-w-0 text-left">
                <div className="text-[11.5px] font-bold text-[#e5d9fa] leading-tight">
                  Bu bölümde sandık kazanılmadı
                </div>
                <div className="text-[10px] font-medium text-[#b9a5d6] leading-snug">
                  3 yıldız tamamlama veya Boss zaferi ekstra sandık kazandırır.
                </div>
              </div>
            </div>
          )}
        </SwampOrnateCard>
      </SwampOrnateModalShell>
    </div>
  );
}
