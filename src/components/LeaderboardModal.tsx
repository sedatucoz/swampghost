import React, { useCallback, useEffect, useState } from 'react';
import { Crown, RefreshCw, WifiOff } from 'lucide-react';
import {
  ACTIVE_DIFFICULTY_ORDER,
  type ActiveDifficultyId,
  DIFFICULTY_PROFILES,
  type DifficultyId,
  normalizeActiveDifficultyId,
} from '../game/difficulty';
import {
  fetchDifficultyLeaderboard,
  getBestScoreForDifficulty,
  type LeaderboardResult,
  type PlayerProfileData,
} from '../services/leaderboardService';
import { SwampIconButton, SwampTabButton } from './SwampButton';
import { SwampOrnateCard, SwampOrnateModalShell } from './SwampOrnateModalShell';

interface LeaderboardModalProps {
  open: boolean;
  initialDifficulty: DifficultyId;
  profile: PlayerProfileData;
  isSignedIn: boolean;
  onClose: () => void;
  onSignIn: () => Promise<void>;
}

function formatScore(value: number): string {
  return Math.max(0, Math.floor(value)).toLocaleString('tr-TR');
}

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
    });
  } catch {
    return '-';
  }
}

/** Golden ornate trophy emblem placed at upper-left corner matching the Leaderboard reference */
function GoldenTrophyEmblem({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={`${className} drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="lb-trophy-gold" x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF7BE" />
          <stop offset="45%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id="lb-trophy-base" x1="18" y1="44" x2="46" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#78350F" />
        </linearGradient>
      </defs>
      {/* Handles */}
      <path
        d="M17 17C10 17 8 24 12 29C15 32 19 32 22 30"
        fill="none"
        stroke="url(#lb-trophy-gold)"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <path
        d="M47 17C54 17 56 24 52 29C49 32 45 32 42 30"
        fill="none"
        stroke="url(#lb-trophy-gold)"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      {/* Cup body */}
      <path
        d="M17 12H47V22C47 32 40 39 32 39C24 39 17 32 17 22V12Z"
        fill="url(#lb-trophy-gold)"
        stroke="#451A03"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Specular shine */}
      <path d="M23 16V24C23 28 25 31 28 33" fill="none" stroke="#FEF9C3" strokeWidth="2.4" strokeLinecap="round" opacity="0.85" />
      {/* Stem & pedestal */}
      <rect x="28" y="38" width="8" height="9" rx="2" fill="url(#lb-trophy-gold)" stroke="#451A03" strokeWidth="2" />
      <path
        d="M21 47H43L46 54H18L21 47Z"
        fill="url(#lb-trophy-base)"
        stroke="#451A03"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Sparkles */}
      <path d="M51 8L52.5 11.5L56 13L52.5 14.5L51 18L49.5 14.5L46 13L49.5 11.5Z" fill="#FEF08A" />
      <circle cx="11" cy="40" r="2" fill="#FDE047" />
    </svg>
  );
}

/** High-detail Swamp Ghost Champion & Golden Trophy celebration illustration using original Swamp Ghost artwork */
function EmptyLeaderboardGhostTrophy() {
  return (
    <div
      data-testid="leaderboard-hero-illustration"
      className="relative flex flex-col items-center justify-center w-[288px] h-[196px] sm:w-[320px] sm:h-[214px] select-none pointer-events-none"
      aria-hidden="true"
    >
      {/* Mystic purple-gold championship aura */}
      <div
        className="absolute inset-x-4 top-2 bottom-4 rounded-full"
        style={{
          background:
            'radial-gradient(ellipse at 50% 48%, rgba(250, 204, 21, 0.24) 0%, rgba(168, 85, 247, 0.26) 44%, rgba(27, 18, 40, 0) 76%)',
        }}
      />

      {/* Golden sparkle accents */}
      <svg
        viewBox="0 0 320 214"
        className="absolute inset-0 w-full h-full overflow-visible"
      >
        <defs>
          <linearGradient id="lb-pedestal-top" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#B8A9D9" />
            <stop offset="100%" stopColor="#58477B" />
          </linearGradient>
          <linearGradient id="lb-pedestal-body" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6B5992" />
            <stop offset="100%" stopColor="#2C2144" />
          </linearGradient>
          <linearGradient id="lb-trophy-gold-hi" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="35%" stopColor="#FDE047" />
            <stop offset="72%" stopColor="#EAB308" />
            <stop offset="100%" stopColor="#A16207" />
          </linearGradient>
        </defs>

        {/* Ground shadow */}
        <ellipse cx="160" cy="190" rx="126" ry="15" fill="#0B0715" opacity="0.72" />

        {/* Carved Champion Pedestal */}
        <g transform="translate(108, 152)">
          <rect x="8" y="0" width="88" height="11" rx="3" fill="url(#lb-pedestal-top)" stroke="#1E1433" strokeWidth="2.2" />
          <rect x="14" y="11" width="76" height="17" fill="url(#lb-pedestal-body)" stroke="#1E1433" strokeWidth="2.2" />
          <rect x="0" y="28" width="104" height="12" rx="3" fill="url(#lb-pedestal-top)" stroke="#1E1433" strokeWidth="2.2" />
          <path d="M52 14L54.2 18.8L59.5 19.5L55.6 23.1L56.6 28.2L52 25.6L47.4 28.2L48.4 23.1L44.5 19.5L49.8 18.8Z" fill="#FDE047" stroke="#713F12" strokeWidth="1" />
        </g>

        {/* Sparkle stars */}
        <path d="M114 16L117 24L125 27L117 30L114 38L111 30L103 27L111 24Z" fill="#FEF08A" />
        <path d="M206 14L209 21L216 24L209 27L206 34L203 27L196 24L203 21Z" fill="#FDE047" />
        <path d="M46 44L48.5 50.5L55 53L48.5 55.5L46 62L43.5 55.5L37 53L43.5 50.5Z" fill="#FEF08A" />
        <path d="M276 48L278.5 54.5L285 57L278.5 59.5L276 66L273.5 59.5L267 57L273.5 54.5Z" fill="#FDE047" />
        <circle cx="80" cy="30" r="2.4" fill="#FEF08A" />
        <circle cx="246" cy="36" r="2.4" fill="#FDE047" />
        <circle cx="28" cy="112" r="2.2" fill="#C4B5FD" />
        <circle cx="294" cy="110" r="2.2" fill="#C4B5FD" />
      </svg>

      {/* Back-Left Expressive Tall Ghost */}
      <img
        src="/assets/ghosts/tall.png"
        alt=""
        draggable={false}
        className="absolute left-[18px] sm:left-[24px] bottom-[34px] w-[72px] h-[98px] sm:w-[80px] sm:h-[108px] object-contain -rotate-6 drop-shadow-[0_8px_14px_rgba(0,0,0,0.68)] z-[4]"
      />

      {/* Back-Right Expressive Chubby Ghost */}
      <img
        src="/assets/ghosts/fat.png"
        alt=""
        draggable={false}
        className="absolute right-[18px] sm:right-[24px] bottom-[38px] w-[78px] h-[82px] sm:w-[86px] sm:h-[90px] object-contain rotate-6 drop-shadow-[0_8px_14px_rgba(0,0,0,0.68)] z-[4]"
      />

      {/* Center Crowned Swamp Champion (Rare Ghost Boss) standing tall on pedestal */}
      <img
        src="/assets/ghosts/rare.png"
        alt=""
        draggable={false}
        className="absolute left-1/2 -translate-x-1/2 bottom-[36px] w-[124px] h-[136px] sm:w-[138px] sm:h-[150px] object-contain drop-shadow-[0_12px_20px_rgba(0,0,0,0.78)] z-[10]"
      />

      {/* Gleaming Golden Championship Trophy raised beside the Champion */}
      <svg
        viewBox="0 0 64 72"
        className="absolute left-[80px] sm:left-[92px] top-[14px] sm:top-[16px] w-[54px] h-[60px] sm:w-[60px] sm:h-[66px] -rotate-12 drop-shadow-[0_6px_14px_rgba(250,204,21,0.55)] z-[14]"
      >
        <path
          d="M15 16C7 16 5 26 11 32C14 35 18 35 21 33"
          fill="none"
          stroke="url(#lb-trophy-gold-hi)"
          strokeWidth="4.6"
          strokeLinecap="round"
        />
        <path
          d="M49 16C57 16 59 26 53 32C50 35 46 35 43 33"
          fill="none"
          stroke="url(#lb-trophy-gold-hi)"
          strokeWidth="4.6"
          strokeLinecap="round"
        />
        <path
          d="M15 10H49V24C49 35 41.5 43 32 43C22.5 43 15 35 15 24V10Z"
          fill="url(#lb-trophy-gold-hi)"
          stroke="#451A03"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <path
          d="M21 15V25C21 29.5 23.5 33.5 26.5 35.5"
          fill="none"
          stroke="#FFFBEB"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M32 17L34.2 21.8L39.5 22.5L35.6 26.1L36.6 31.2L32 28.6L27.4 31.2L28.4 26.1L24.5 22.5L29.8 21.8Z"
          fill="#FFFBEB"
          opacity="0.92"
        />
        <rect x="27.5" y="42" width="9" height="11" rx="2" fill="url(#lb-trophy-gold-hi)" stroke="#451A03" strokeWidth="2.4" />
        <path d="M18 53H46L50 63H14L18 53Z" fill="#9A5316" stroke="#451A03" strokeWidth="2.6" strokeLinejoin="round" />
        <rect x="21" y="56.5" width="22" height="3.5" rx="1.5" fill="#FDE047" />
      </svg>

      {/* Mid-Left Classic Expressive Swamp Ghost */}
      <img
        src="/assets/ghosts/normal.png"
        alt=""
        draggable={false}
        className="absolute left-[4px] sm:left-[8px] bottom-[12px] w-[72px] h-[76px] sm:w-[80px] sm:h-[84px] object-contain -rotate-8 drop-shadow-[0_8px_14px_rgba(0,0,0,0.72)] z-[12]"
      />

      {/* Front-Left Cute Small Swamp Ghost */}
      <img
        src="/assets/ghosts/small.png"
        alt=""
        draggable={false}
        className="absolute left-[64px] sm:left-[76px] bottom-[8px] w-[58px] h-[60px] sm:w-[64px] sm:h-[66px] object-contain rotate-6 drop-shadow-[0_8px_14px_rgba(0,0,0,0.75)] z-[15]"
      />

      {/* Front-Right Speedy Goggled Swamp Ghost */}
      <img
        src="/assets/ghosts/fast.png"
        alt=""
        draggable={false}
        className="absolute right-[6px] sm:right-[10px] bottom-[10px] w-[82px] h-[82px] sm:w-[90px] sm:h-[90px] object-contain rotate-6 drop-shadow-[0_8px_14px_rgba(0,0,0,0.74)] z-[15]"
      />
    </div>
  );
}

function GoogleMulticolorLogo() {
  return (
    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#34A853"
        d="M12 23c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
    </svg>
  );
}

export function LeaderboardModal({
  open,
  initialDifficulty,
  profile,
  isSignedIn,
  onClose,
  onSignIn,
}: LeaderboardModalProps) {
  const [activeTab, setActiveTab] = useState<ActiveDifficultyId>(() =>
    normalizeActiveDifficultyId(initialDifficulty)
  );
  const [loading, setLoading] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [result, setResult] = useState<LeaderboardResult | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(normalizeActiveDifficultyId(initialDifficulty));
    }
  }, [open, initialDifficulty]);

  const loadTab = useCallback(
    async (difficulty: DifficultyId) => {
      setLoading(true);
      const bestForDiff = getBestScoreForDifficulty(profile, difficulty);
      const data = await fetchDifficultyLeaderboard(
        difficulty,
        isSignedIn ? profile.uid : null,
        bestForDiff
      );
      setResult(data);
      setLoading(false);
    },
    [isSignedIn, profile]
  );

  useEffect(() => {
    if (!open) return;
    void loadTab(activeTab);
  }, [open, activeTab, loadTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const activeProfile = DIFFICULTY_PROFILES[activeTab];
  const playerBestForTab = getBestScoreForDifficulty(profile, activeTab);
  const effectiveBestScore = Math.max(playerBestForTab, result?.playerBestScore || 0);
  const playerInTop100 = Boolean(
    isSignedIn && result?.entries.some((e) => e.uid === profile.uid)
  );
  const activeUpperLabel = activeProfile.label.toLocaleUpperCase('tr-TR');

  return (
    <SwampOrnateModalShell
      ariaLabelledBy="leaderboard-modal-title"
      testId="leaderboard-modal"
      zIndexClass="z-40"
      maxWidthClass="max-w-[min(95vw,440px)]"
      ribbonTopSpacingClass="pt-11"
      onBackdropClick={onClose}
      topLeftControls={<GoldenTrophyEmblem className="w-10 h-10 sm:w-11 sm:h-11" />}
      topRightControls={
        <>
          <SwampIconButton
            variant="round"
            sizePx={38}
            data-testid="leaderboard-refresh-btn"
            onClick={() => void loadTab(activeTab)}
            aria-label="Sıralamayı Yenile"
            title="Yenile"
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 text-[#fef08a] ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </SwampIconButton>
          <SwampIconButton
            variant="close"
            sizePx={38}
            data-testid="leaderboard-close-btn"
            onClick={onClose}
            aria-label="Sıralamayı Kapat"
            title="Kapat"
          />
        </>
      }
      ribbonTitle={activeProfile.leaderboardTitle.toLocaleUpperCase('tr-TR')}
      ribbonSubtitle="İlk 100 Oyuncu · Gerçek Oyun Puanı"
      bottomFooter={
        <div
          data-testid="leaderboard-player-status-bar"
          className="w-full rounded-[15px] border-[2px] border-[#c88c42] bg-gradient-to-b from-[#663e1e] via-[#482a13] to-[#2f1a0b] px-3.5 py-2.5 flex flex-col gap-1.5 text-[12px] sm:text-[13px] shadow-[0_6px_16px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,224,158,0.32)]"
        >
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-baseline gap-1.5 min-w-0">
              <span className="font-mono-num font-black uppercase tracking-wide text-[#f6deb2] truncate">
                SENİN DURUMUN ({activeUpperLabel}):
              </span>
              <span
                data-testid="leaderboard-player-rank"
                className="font-mono-num font-extrabold text-[#fff7dc] whitespace-nowrap"
              >
                {result?.playerRank
                  ? `#${result.playerRank}${playerInTop100 ? '' : ' (İlk 100 dışı)'}`
                  : isSignedIn
                  ? 'Henüz skor yok'
                  : 'Misafir'}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="font-mono-num text-[#f6deb2] whitespace-nowrap">
              En İyi:{' '}
              <span
                data-testid="leaderboard-player-best"
                className="font-black text-[#fde047] drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]"
              >
                {formatScore(effectiveBestScore)}
              </span>
            </div>

            {!isSignedIn && (
              <button
                type="button"
                data-testid="leaderboard-google-signin-btn"
                disabled={signingIn}
                onClick={async () => {
                  setSigningIn(true);
                  try {
                    await onSignIn();
                  } finally {
                    setSigningIn(false);
                  }
                }}
                className="inline-flex min-h-[28px] items-center justify-center gap-1.5 rounded-lg border border-[#e8b85c]/80 bg-gradient-to-b from-[#6e2eb6] to-[#3f166f] px-2.5 py-1 text-[10.5px] font-extrabold text-[#fff6d6] shadow hover:brightness-110 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <GoogleMulticolorLogo />
                <span>{signingIn ? 'Bağlanıyor...' : 'Google ile Giriş'}</span>
              </button>
            )}
          </div>
        </div>
      }
    >
      {/* 3 Large Side-by-Side Difficulty Tabs (KOLAY · NORMAL · USTA) */}
      <div
        role="tablist"
        aria-label="Zorluk sıralaması sekmeleri"
        className="grid grid-cols-3 gap-2.5 pt-2"
      >
        {ACTIVE_DIFFICULTY_ORDER.map((diffId) => {
          const prof = DIFFICULTY_PROFILES[diffId];
          const selected = activeTab === diffId;
          return (
            <SwampTabButton
              key={diffId}
              active={selected}
              size="normal"
              role="tab"
              aria-selected={selected}
              data-testid={`leaderboard-tab-${diffId}`}
              onClick={() => setActiveTab(diffId)}
              className="w-full !min-w-0 !h-[48px] sm:!h-[52px]"
              textClassName="!text-[13px] sm:!text-[14.5px] tracking-[0.04em] uppercase"
            >
              {selected && (
                <Crown
                  className="absolute -top-3 left-1/2 -translate-x-1/2 w-5 h-5 text-[#fde047] fill-[#facc15] drop-shadow-[0_2px_3px_rgba(0,0,0,0.9)]"
                  aria-hidden="true"
                />
              )}
              <span>{prof.label.toLocaleUpperCase('tr-TR')}</span>
            </SwampTabButton>
          );
        })}
      </div>

      {/* Main Ornate Dark Purple Center Box with Gold Frame & 4 Purple Corner Crystals */}
      <SwampOrnateCard
        testId="leaderboard-results-panel"
        className="relative px-3.5 py-4 min-h-[280px] sm:min-h-[320px] flex flex-col justify-center border-[#d6a352]"
      >
        {/* 4 Tiny Purple Corner Crystals matching the reference */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-1.5 -left-1.5 w-3 h-3 rotate-45 rounded-[2px] border border-[#fde68a]/85 bg-gradient-to-br from-[#f3d1ff] via-[#a855f7] to-[#581c87] shadow-[0_0_8px_rgba(192,132,252,0.85)]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-1.5 -right-1.5 w-3 h-3 rotate-45 rounded-[2px] border border-[#fde68a]/85 bg-gradient-to-br from-[#f3d1ff] via-[#a855f7] to-[#581c87] shadow-[0_0_8px_rgba(192,132,252,0.85)]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-1.5 -left-1.5 w-3 h-3 rotate-45 rounded-[2px] border border-[#fde68a]/85 bg-gradient-to-br from-[#f3d1ff] via-[#a855f7] to-[#581c87] shadow-[0_0_8px_rgba(192,132,252,0.85)]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-1.5 -right-1.5 w-3 h-3 rotate-45 rounded-[2px] border border-[#fde68a]/85 bg-gradient-to-br from-[#f3d1ff] via-[#a855f7] to-[#581c87] shadow-[0_0_8px_rgba(192,132,252,0.85)]"
        />

        {loading ? (
          <div className="py-12 text-center text-sm font-mono-num font-bold text-[#e5d8fa]">
            Sıralama yükleniyor...
          </div>
        ) : result?.offline ? (
          <div
            data-testid="leaderboard-offline"
            className="py-10 px-3 text-center flex flex-col items-center gap-2"
          >
            <WifiOff className="w-8 h-8 text-[#fde68a]" aria-hidden="true" />
            <p className="font-display text-base font-black text-[#fff6d6]">
              İnternet Bağlantısı Yok
            </p>
            <p className="text-xs text-[#dfd3f4] max-w-xs leading-relaxed">
              {result.error || 'Online sıralama şu anda yüklenemiyor. Bağlantı geldiğinde yenile.'}
            </p>
          </div>
        ) : result?.error ? (
          <div className="py-10 px-3 text-center">
            <p className="text-sm font-bold text-[#fde68a]">{result.error}</p>
          </div>
        ) : !result || result.entries.length === 0 ? (
          <div
            data-testid="leaderboard-empty"
            className="py-4 sm:py-6 px-2 text-center flex flex-col items-center"
          >
            <EmptyLeaderboardGhostTrophy />
            <p className="mt-2 font-display text-[20px] sm:text-[23px] font-black text-[#fff8e1] drop-shadow-[0_2px_5px_rgba(0,0,0,0.8)]">
              Henüz Kayıtlı Skor Yok
            </p>
            <p className="mt-1.5 text-[12.5px] sm:text-[13.5px] font-semibold text-[#dfd2f5] max-w-[290px] leading-snug">
              {activeUpperLabel} zorluğunda ilk online rekoru sen kaydet!
            </p>
          </div>
        ) : (
          <div className="max-h-[300px] sm:max-h-[340px] overflow-y-auto overscroll-contain pr-0.5">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#c8964c]/45 text-[10px] uppercase tracking-[0.1em] text-[#fde68a]">
                  <th className="py-1.5 pr-1.5 font-extrabold w-11">Sıra</th>
                  <th className="py-1.5 px-1.5 font-extrabold">Oyuncu</th>
                  <th className="py-1.5 px-1.5 font-extrabold text-right">Skor</th>
                  <th className="py-1.5 px-1.5 font-extrabold text-right">Lvl</th>
                  <th className="py-1.5 pl-1.5 font-extrabold text-right hidden sm:table-cell">Tarih</th>
                </tr>
              </thead>
              <tbody className="font-mono-num text-xs">
                {result.entries.map((entry) => {
                  const isMe = isSignedIn && entry.uid === profile.uid;
                  const rankBadge =
                    entry.rank === 1
                      ? 'border-[#fde68a] bg-gradient-to-b from-[#fcd34d] to-[#b45309] text-[#281302] font-black'
                      : entry.rank === 2
                      ? 'border-[#e2e8f0] bg-gradient-to-b from-[#e2e8f0] to-[#94a3b8] text-[#1e293b] font-black'
                      : entry.rank === 3
                      ? 'border-[#fdba74] bg-gradient-to-b from-[#f59e0b] to-[#9a3412] text-[#fffbeb] font-black'
                      : 'border-[#7c5aa8]/45 bg-[#221536] text-[#e6daf8] font-bold';

                  return (
                    <tr
                      key={entry.sessionId}
                      className={`border-b border-[#7c5aa8]/25 ${
                        isMe ? 'bg-[#5b21b6]/30 text-[#fff6d6]' : 'text-[#eae1fb]'
                      }`}
                    >
                      <td className="py-2 pr-1.5">
                        <span
                          className={`inline-flex items-center justify-center min-w-[28px] h-6 px-1.5 rounded-lg border text-[11px] ${rankBadge}`}
                        >
                          #{entry.rank}
                        </span>
                      </td>
                      <td className="py-2 px-1.5 font-sans font-bold max-w-[135px] sm:max-w-[180px] truncate">
                        <span>{entry.username}</span>
                        {isMe && (
                          <span className="ml-1.5 rounded bg-[#fde047] px-1.5 py-0.5 font-mono-num text-[9.5px] font-black uppercase text-[#281302]">
                            Sen
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-1.5 text-right font-black text-[#fde047]">
                        {formatScore(entry.score)}
                      </td>
                      <td className="py-2 px-1.5 text-right text-[#d4c4ee]">L{entry.levelReached}</td>
                      <td className="py-2 pl-1.5 text-right hidden sm:table-cell text-[10.5px] text-[#b9a7d6]">
                        {formatShortDate(entry.createdAtIso)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SwampOrnateCard>
    </SwampOrnateModalShell>
  );
}

