import React, { useEffect, useMemo } from 'react';
import { X } from 'lucide-react';
import type { AbilityChargesMap } from '../game/abilities';
import type { DifficultyId } from '../game/difficulty';
import {
  resolveVictoryGhostLineup,
  type VictoryGhostMotionKind,
} from '../game/levelCompleteLineup';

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
}

interface LevelCompleteModalProps {
  data: LevelCompleteModalData;
  abilityCharges?: Partial<AbilityChargesMap>;
  onReplay: () => void;
  onContinue: () => void;
  onReturnToMap: () => void;
  onReturnToHome?: () => void;
}

const MOTION_CLASS_BY_KIND: Readonly<Record<VictoryGhostMotionKind, string>> = {
  normal: 'swamp-vc-ghost-normal',
  small: 'swamp-vc-ghost-small',
  tall: 'swamp-vc-ghost-tall',
  fat: 'swamp-vc-ghost-fat',
  fast: 'swamp-vc-ghost-fast',
};

/**
 * Wooden-rimmed 3D star perched atop the Level Complete board matching the GIF reference:
 * earned stars glow bright golden; unearned stars appear as carved dark walnut recesses.
 */
function BoardTopStar({
  filled,
  slot,
}: {
  filled: boolean;
  slot: 'left' | 'center' | 'right';
}) {
  const center = slot === 'center';
  const sizeClass = center
    ? 'h-[68px] w-[68px] sm:h-[76px] sm:w-[76px]'
    : 'h-[54px] w-[54px] sm:h-[60px] sm:w-[60px]';
  const idKey = `${slot}-${filled ? 'on' : 'off'}`;
  return (
    <svg
      viewBox="0 0 80 80"
      className={`${sizeClass} overflow-visible ${
        filled
          ? 'drop-shadow-[0_0_16px_rgba(250,204,21,0.72)]'
          : 'drop-shadow-[0_4px_8px_rgba(0,0,0,0.72)]'
      }`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`vc-bstar-gold-${idKey}`} x1="50%" y1="6%" x2="50%" y2="96%">
          <stop offset="0%" stopColor="#FFFDE0" />
          <stop offset="40%" stopColor="#FFD449" />
          <stop offset="78%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id={`vc-bstar-wood-${idKey}`} x1="50%" y1="8%" x2="50%" y2="95%">
          <stop offset="0%" stopColor="#4F2A0F" />
          <stop offset="55%" stopColor="#3B1D08" />
          <stop offset="100%" stopColor="#261104" />
        </linearGradient>
      </defs>
      {/* Golden carved outer bezel */}
      <path
        d="M40 4 L50.4 25.4 L74 28.8 L56.8 45.4 L60.8 68.8 L40 57.6 L19.2 68.8 L23.2 45.4 L6 28.8 L29.6 25.4 Z"
        fill={filled ? `url(#vc-bstar-gold-${idKey})` : `url(#vc-bstar-wood-${idKey})`}
        stroke="#F5A623"
        strokeWidth="4.2"
        strokeLinejoin="round"
      />
      <path
        d="M40 4 L50.4 25.4 L74 28.8 L56.8 45.4 L60.8 68.8 L40 57.6 L19.2 68.8 L23.2 45.4 L6 28.8 L29.6 25.4 Z"
        fill="none"
        stroke="#2E1405"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {filled && (
        <>
          <path d="M40 8 L40 40 L29.6 25.4 Z" fill="#FFFDF0" opacity="0.72" />
          <path d="M40 40 L70 29.8 L50.4 25.4 Z" fill="#FEF08A" opacity="0.45" />
        </>
      )}
    </svg>
  );
}

/** Moonlit Swamp Backdrop with hanging warm lantern top-left, full moon top-right, and reflective swamp water */
function MoonlitSwampBackdrop() {
  return (
    <div aria-hidden="true" className="swamp-vc-video-backdrop pointer-events-none absolute inset-0 overflow-hidden">
      {/* Twilight sky to dark teal swamp water gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, #071923 0%, #0C2C38 28%, #0E343D 52%, #0A2530 68%, #061822 100%)',
        }}
      />

      {/* Soft moonlight glow & pale full moon in top-right (positioned clearly left of the X button) */}
      <div
        className="absolute -top-4 right-11 h-36 w-36 rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(215,244,255,0.32) 0%, rgba(125,211,252,0.12) 45%, transparent 72%)',
        }}
      />
      <svg
        viewBox="0 0 110 110"
        className="absolute top-2.5 right-[62px] sm:top-3.5 sm:right-[70px] h-[64px] w-[64px] sm:h-[74px] sm:w-[74px] drop-shadow-[0_0_24px_rgba(186,230,253,0.55)]"
      >
        <defs>
          <radialGradient id="vc-moon-fill" cx="38%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#ECFEFF" />
            <stop offset="68%" stopColor="#BAE6FD" />
            <stop offset="100%" stopColor="#7DD3FC" />
          </radialGradient>
        </defs>
        <circle cx="55" cy="55" r="36" fill="url(#vc-moon-fill)" />
        <circle cx="43" cy="44" r="7" fill="#93C5FD" opacity="0.38" />
        <circle cx="67" cy="40" r="5" fill="#93C5FD" opacity="0.34" />
        <circle cx="61" cy="64" r="9" fill="#7DD3FC" opacity="0.34" />
        <circle cx="41" cy="66" r="4" fill="#93C5FD" opacity="0.32" />
      </svg>

      {/* Left swamp tree branch & glowing golden hanging lantern (matching GIF top-left) */}
      <svg
        viewBox="0 0 160 220"
        className="absolute top-0 left-0 h-[180px] w-[132px] sm:h-[210px] sm:w-[154px]"
        fill="none"
      >
        {/* Tree trunk & curved overhanging bough */}
        <path
          d="M0 0 H52 C38 22, 32 45, 28 84 V220 H0 Z"
          fill="#1B100A"
        />
        <path
          d="M18 44 C48 22, 86 14, 134 10 C112 24, 92 28, 72 34 C56 39, 44 48, 28 62 Z"
          fill="#24150C"
          stroke="#0E0805"
          strokeWidth="2"
        />
        {/* Warm golden lantern halo */}
        <circle cx="76" cy="94" r="46" fill="#F59E0B" opacity="0.24" />
        <circle cx="76" cy="94" r="24" fill="#FDE047" opacity="0.32" />
        {/* Hanging rope */}
        <line x1="76" y1="24" x2="76" y2="66" stroke="#3D2614" strokeWidth="3.2" />
        {/* Lantern body */}
        <path d="M62 72 L76 62 L90 72 Z" fill="#3B2312" stroke="#140A04" strokeWidth="2.2" />
        <rect x="64" y="72" width="24" height="34" rx="5" fill="#FDE047" stroke="#2B1608" strokeWidth="2.6" />
        <rect x="69" y="77" width="14" height="24" rx="3" fill="#FFFBEB" opacity="0.9" />
        <line x1="76" y1="72" x2="76" y2="106" stroke="#92400E" strokeWidth="1.6" opacity="0.65" />
        <path d="M60 106 H92 L87 113 H65 Z" fill="#3B2312" stroke="#140A04" strokeWidth="2.2" />
      </svg>

      {/* Reflective moonlit swamp water horizon, ripples & lily pads in lower half */}
      <div
        className="absolute inset-x-0 bottom-0 h-[44%]"
        style={{
          background:
            'linear-gradient(180deg, rgba(8,46,56,0.55) 0%, rgba(10,58,66,0.84) 36%, rgba(7,36,46,0.96) 100%)',
        }}
      />
      <svg
        viewBox="0 0 420 200"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 h-[44%] w-full opacity-85"
        fill="none"
      >
        {/* Soft horizontal water sheen lines */}
        <ellipse cx="210" cy="48" rx="165" ry="6" fill="#38BDF8" opacity="0.12" />
        <ellipse cx="95" cy="92" rx="74" ry="4.5" fill="#FDE047" opacity="0.14" />
        <ellipse cx="325" cy="86" rx="82" ry="4.5" fill="#67E8F9" opacity="0.14" />
        <ellipse cx="210" cy="138" rx="180" ry="6.5" fill="#2DD4BF" opacity="0.12" />
        {/* Floating dark green swamp lily pads */}
        <path d="M22 152 C22 142, 62 140, 74 150 L56 154 L72 160 C56 168, 22 164, 22 152 Z" fill="#2D6A3E" stroke="#13341F" strokeWidth="2" />
        <path d="M342 158 C342 148, 384 146, 398 156 L378 160 L394 166 C378 174, 342 170, 342 158 Z" fill="#2D6A3E" stroke="#13341F" strokeWidth="2" />
        <ellipse cx="58" cy="112" rx="22" ry="6.5" fill="#245B35" stroke="#112E1B" strokeWidth="1.8" />
        <ellipse cx="358" cy="108" rx="20" ry="6" fill="#245B35" stroke="#112E1B" strokeWidth="1.8" />
        {/* Subtle swamp firefly specks */}
        <circle cx="44" cy="36" r="2.2" fill="#FEF08A" opacity="0.8" />
        <circle cx="372" cy="44" r="2" fill="#67E8F9" opacity="0.75" />
        <circle cx="116" cy="182" r="2" fill="#A7F3D0" opacity="0.65" />
      </svg>
    </div>
  );
}

/** Red-and-Gold jagged starburst badge for YENİ YÜKSEK SKOR! (matching GIF right edge) */
function NewHighScoreStarburst() {
  return (
    <div
      data-testid="level-complete-new-highscore-badge"
      className="pointer-events-none absolute -right-3 sm:-right-5 bottom-3 sm:bottom-4 z-30 flex h-[86px] w-[86px] sm:h-[96px] sm:w-[96px] items-center justify-center rotate-[7deg] drop-shadow-[0_6px_14px_rgba(0,0,0,0.68)]"
    >
      <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <radialGradient id="vc-burst-red" cx="45%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#EF4444" />
            <stop offset="68%" stopColor="#DC2626" />
            <stop offset="100%" stopColor="#991B1B" />
          </radialGradient>
        </defs>
        <polygon
          points="60,4 70,19 88,12 89,30 108,32 100,49 116,60 100,71 108,88 89,90 88,108 70,101 60,116 50,101 32,108 31,90 12,88 20,71 4,60 20,49 12,32 31,30 32,12 50,19"
          fill="url(#vc-burst-red)"
          stroke="#FACC15"
          strokeWidth="5"
          strokeLinejoin="round"
        />
      </svg>
      <span className="relative z-10 px-2 text-center font-display text-[11px] sm:text-[12px] font-black uppercase leading-[1.05] tracking-[0.02em] text-[#FFFDF2] drop-shadow-[0_1.5px_2px_rgba(76,5,5,0.95)]">
        YENİ
        <br />
        YÜKSEK
        <br />
        SKOR!
      </span>
    </div>
  );
}

export function LevelCompleteModal({
  data,
  onContinue,
  onReturnToMap,
}: LevelCompleteModalProps) {
  const ghostLineup = useMemo(
    () =>
      resolveVictoryGhostLineup({
        completedLevel: data.level,
        highestReachedLevel: data.highestReachedLevel ?? data.level,
        isFirstClearOfLevel: data.isFirstClearOfLevel,
        newlyUnlockedGhostIds: data.newlyUnlockedGhostIds,
      }),
    [
      data.level,
      data.highestReachedLevel,
      data.isFirstClearOfLevel,
      data.newlyUnlockedGhostIds,
    ]
  );

  // Escape key returns to World Map preserving saved results and rewards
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

  const boardLevelLabel = data.isBoss
    ? data.level === 20
      ? 'BÖLÜM 20 · DEV BOSS'
      : `BÖLÜM ${data.level} · BOSS`
    : `BÖLÜM ${data.level}`;

  return (
    <div
      data-testid="level-complete-modal"
      data-completed-level={data.level}
      data-completed-difficulty={data.difficulty}
      data-stars-earned={data.starsEarned}
      role="dialog"
      aria-modal="true"
      aria-labelledby="level-complete-heading"
      className="fixed inset-0 z-40 flex items-center justify-center overflow-hidden select-none swamp-modal-backdrop bg-[#061822] pointer-events-auto"
    >
      {/* 9:16 Moonlit Swamp Stage (fills full viewport on phones, crisp framed portrait on desktop) */}
      <div className="relative flex h-dvh w-full max-w-[480px] flex-col items-center justify-between overflow-hidden px-4 pt-[max(env(safe-area-inset-top,0px),12px)] pb-[max(env(safe-area-inset-bottom,0px),20px)] shadow-[0_0_80px_rgba(0,0,0,0.85)]">
        <MoonlitSwampBackdrop />

        {/* Top-Right X Close Button -> Returns to World Map preserving saved results & rewards */}
        <button
          type="button"
          data-testid="level-complete-close-btn"
          onClick={onReturnToMap}
          aria-label="Haritaya dön"
          title="Haritaya dön"
          className="swamp-theme-close-orange absolute top-[max(env(safe-area-inset-top,0px),12px)] right-3.5 z-40 flex h-10 w-10 items-center justify-center rounded-full cursor-pointer"
        >
          <X className="h-5 w-5 stroke-[3.2]" aria-hidden="true" />
        </button>

        {/* CENTERED COMPOSITION: Carved Wooden Board + 5 Swamp Ghosts (balanced on tall 9:16 screens) */}
        <div className="relative z-20 flex w-full flex-1 flex-col items-center justify-evenly py-6">
          {/* UPPER SECTION: Carved Wooden Victory Board with 3 Stars, Purple Ribbon, BÖLÜM X & SKOR */}
          <div className="relative z-20 mt-4 w-full max-w-[366px] flex flex-col items-center">
            {/* 3 Stars perched along the top rim of the wooden board (all 3 always visible & symmetrical) */}
            <div
              data-testid="level-complete-stars"
              aria-label={`${data.starsEarned} / 3 Yıldız`}
              className="relative z-30 -mb-5 flex items-end justify-center gap-1.5"
            >
              <div
                className="swamp-vc-star swamp-vc-star-left -rotate-12 translate-y-2"
                data-star-filled={data.starsEarned >= 1 ? 'true' : 'false'}
              >
                <BoardTopStar filled={data.starsEarned >= 1} slot="left" />
              </div>
              <div
                className="swamp-vc-star swamp-vc-star-center -translate-y-1"
                data-star-filled={data.starsEarned >= 2 ? 'true' : 'false'}
              >
                <BoardTopStar filled={data.starsEarned >= 2} slot="center" />
              </div>
              <div
                className="swamp-vc-star swamp-vc-star-right rotate-12 translate-y-2"
                data-star-filled={data.starsEarned >= 3 ? 'true' : 'false'}
              >
                <BoardTopStar filled={data.starsEarned >= 3} slot="right" />
              </div>
            </div>

          {/* Carved Warm-Wood Board (completely fixed — never shakes) */}
          <div
            data-testid="level-complete-score-board"
            className="swamp-vc-board relative w-full rounded-[22px] border-[4px] border-[#4A250A] bg-gradient-to-b from-[#D27B29] via-[#B45E1A] to-[#8C4311] px-4 pt-6 pb-4 shadow-[0_18px_40px_rgba(0,0,0,0.72),inset_0_3px_0_rgba(255,222,148,0.52),inset_0_-6px_12px_rgba(58,22,4,0.7)]"
          >
            {/* Subtle horizontal wood-plank grain seams */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-2 top-[48%] h-[2px] bg-[#5C2B0C]/35"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-2 top-[76%] h-[2px] bg-[#5C2B0C]/35"
            />
            {/* Corner wooden rivets */}
            <span aria-hidden="true" className="pointer-events-none absolute bottom-2 left-2.5 h-2.5 w-2.5 rounded-full bg-[#4A250A] shadow-[inset_0_1px_1px_rgba(255,220,160,0.45)]" />
            <span aria-hidden="true" className="pointer-events-none absolute bottom-2 right-2.5 h-2.5 w-2.5 rounded-full bg-[#4A250A] shadow-[inset_0_1px_1px_rgba(255,220,160,0.45)]" />

            {/* Curved Purple Banner Ribbon: BÖLÜM TAMAMLANDI! */}
            <div className="swamp-vc-ribbon relative z-20 -mx-6 -mt-2 flex items-center justify-center">
              <div className="relative w-full rounded-[16px] border-[2.5px] border-[#3B0D4F] bg-gradient-to-b from-[#A832A6] via-[#7E1F82] to-[#56115B] px-3 py-1.5 text-center shadow-[0_6px_14px_rgba(0,0,0,0.58),inset_0_2px_0_rgba(248,200,255,0.48),inset_0_-3px_6px_rgba(40,6,48,0.72)]">
                <h2
                  id="level-complete-heading"
                  className="font-display text-[19px] sm:text-[22px] font-black uppercase tracking-[0.03em] text-white drop-shadow-[0_2px_2px_rgba(40,6,48,0.95)] leading-tight whitespace-nowrap"
                >
                  BÖLÜM TAMAMLANDI!
                </h2>
              </div>
            </div>

            {/* Tan Wooden Nameplate: BÖLÜM X */}
            <div className="relative z-10 mt-2.5 flex justify-center">
              <div
                data-testid="level-complete-level-label"
                className="rounded-xl border-[2.5px] border-[#5E3212] bg-gradient-to-b from-[#F4DCAC] via-[#E5C185] to-[#C89C5C] px-5 py-0.5 font-display text-[17px] sm:text-[19px] font-black uppercase tracking-[0.04em] text-[#5B2B0B] shadow-[0_3px_8px_rgba(0,0,0,0.45),inset_0_1.5px_0_rgba(255,250,235,0.75)]"
              >
                {boardLevelLabel}
              </div>
            </div>

            {/* Dark Recessed Wooden Score Plaque (SKOR + Big Golden Number) */}
            <div
              data-testid="level-complete-score"
              className="relative z-10 mt-2.5 mx-auto w-[90%] rounded-2xl border-[2.5px] border-[#421F09] bg-gradient-to-b from-[#552A0F] via-[#46210B] to-[#361808] px-4 py-2.5 text-center shadow-[inset_0_6px_14px_rgba(0,0,0,0.68),0_2px_0_rgba(255,214,138,0.28)]"
            >
              <div className="font-display text-[13px] sm:text-[14px] font-black uppercase tracking-[0.14em] text-[#FFF7E0] leading-none">
                SKOR
              </div>
              <div className="mt-1 font-mono-num text-[32px] sm:text-[38px] font-black leading-none tracking-[0.01em] bg-gradient-to-b from-[#FFF7B0] via-[#FACC15] to-[#D97706] bg-clip-text text-transparent drop-shadow-[0_3px_3px_rgba(0,0,0,0.88)] tabular-nums">
                {Math.max(0, Math.round(data.score)).toLocaleString('tr-TR')}
              </div>
            </div>

            {/* Fixed Jagged Red/Gold YENİ YÜKSEK SKOR! Starburst Badge (shown when beating record) */}
            {data.isNewHighScore && <NewHighScoreStarburst />}
          </div>

          {/* Compact Special Milestone Note (L10 Map 2 Unlock or L20 First Release Complete — NO item/currency icons) */}
          {data.isFirstReleaseComplete && (
            <div
              data-testid="first-release-complete-banner"
              className="mt-2 rounded-xl border border-[#F5D07A]/75 bg-[#2A1542]/92 px-3 py-1 text-center text-[11px] font-extrabold text-[#FEF08A] shadow"
            >
              İLK SÜRÜM TAMAMLANDI! Seviye 1–20 macerasını bitirdin!
            </div>
          )}
          {data.level === 10 && data.isBoss && data.newlyUnlockedMap2 && (
            <div
              data-testid="map2-unlocked-banner"
              className="mt-2 rounded-xl border border-[#34D399]/75 bg-[#0D3B31]/92 px-3 py-1 text-center text-[11px] font-extrabold text-[#A7F3D0] shadow"
            >
              Harita 2 · Gizemli Köy kilidi açıldı!
            </div>
          )}
        </div>

          {/* MIDDLE-LOWER SECTION: 5 Real Swamp Ghosts standing in moonlit swamp water */}
          <div
            data-testid="level-complete-ghost-lineup"
            aria-label="Bataklık hayaletleri"
            className="swamp-vc-lineup relative z-20 flex w-full items-end justify-center pt-4 pb-2"
          >
            <div className="relative flex w-full max-w-[390px] items-end justify-between px-0.5">
              {ghostLineup.map((ghost) => {
                const isLocked = ghost.state === 'locked';
                const isNewlyUnlocked = ghost.state === 'newly_unlocked';
                const motionClass = isLocked ? '' : MOTION_CLASS_BY_KIND[ghost.motionKind];

                return (
                  <div
                    key={ghost.id}
                    data-testid={`level-complete-ghost-${ghost.id}`}
                    data-ghost-state={ghost.state}
                    className="relative flex flex-1 flex-col items-center justify-end"
                  >
                    {/* Water reflection shadow ellipse beneath each ghost */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-1.5 h-3.5 w-[74%] rounded-full bg-[#04141D]/75 blur-[2px]"
                    />

                    {/* Subtle teal-gold halo ONLY when newly unlocked on this run */}
                    {isNewlyUnlocked && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-1 bottom-2 h-16 rounded-full bg-[radial-gradient(circle,rgba(94,234,212,0.48)_0%,rgba(250,204,21,0.18)_55%,transparent_75%)] blur-[3px]"
                      />
                    )}

                    <div className={`relative z-10 flex items-end justify-center ${motionClass}`}>
                      <img
                        src={ghost.spriteSrc}
                        alt={isLocked ? 'Kilitli hayalet silueti' : ghost.name}
                        draggable={false}
                        className={`${ghost.sizeClass} w-auto max-w-[84px] object-contain select-none ${
                          isLocked
                            ? 'brightness-0 opacity-75 drop-shadow-[0_4px_8px_rgba(0,0,0,0.85)]'
                            : isNewlyUnlocked
                            ? 'swamp-vc-ghost-reveal'
                            : 'drop-shadow-[0_6px_10px_rgba(0,0,0,0.68)]'
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* BOTTOM SECTION: Fixed Purple & Gold DEVAM ET ▶ Pill Button (matching GIF bottom) */}
        <div className="relative z-30 w-full max-w-[310px] pb-1">
          <button
            type="button"
            data-testid="level-complete-continue-btn"
            onClick={onContinue}
            className="swamp-vc-cta flex min-h-[56px] sm:min-h-[60px] w-full items-center justify-center gap-3 rounded-full border-[3.5px] border-[#FACC15] bg-gradient-to-b from-[#AE33B5] via-[#7A1E8A] to-[#4A0F5C] px-6 py-2.5 font-display text-[22px] sm:text-[25px] font-black uppercase tracking-[0.04em] text-white shadow-[0_8px_22px_rgba(0,0,0,0.72),0_0_0_2.5px_#4B2407,inset_0_3px_1px_rgba(255,220,255,0.5),inset_0_-4px_8px_rgba(32,4,46,0.82)] transition-[filter,transform] duration-100 hover:brightness-110 active:scale-[0.985] cursor-pointer"
          >
            <span className="drop-shadow-[0_2px_2px_rgba(32,4,46,0.95)]">DEVAM ET</span>
            <svg
              viewBox="0 0 24 24"
              className="h-6 w-6 shrink-0 drop-shadow-[0_2px_2px_rgba(32,4,46,0.95)]"
              aria-hidden="true"
            >
              <path
                d="M5 3.5 L20.5 12 L5 20.5 Z"
                fill="#FFFFFF"
                stroke="#FDE68A"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
