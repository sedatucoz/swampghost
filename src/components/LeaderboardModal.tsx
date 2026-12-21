import React, { useCallback, useEffect, useState } from 'react';
import { Crown, RefreshCw, WifiOff, X } from 'lucide-react';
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

/** Multi-ghost Swamp Ghost champion trophy celebration illustration matching reference (100% local SVG, zero external images) */
function EmptyLeaderboardGhostTrophy() {
  return (
    <div className="relative flex flex-col items-center justify-center" aria-hidden="true">
      <svg
        viewBox="0 0 280 185"
        className="w-[232px] h-[154px] sm:w-[258px] sm:h-[172px] drop-shadow-[0_10px_20px_rgba(0,0,0,0.65)]"
      >
        <defs>
          <radialGradient id="lb-empty-aura" cx="50%" cy="46%" r="48%">
            <stop offset="0%" stopColor="#A855F7" stopOpacity="0.34" />
            <stop offset="55%" stopColor="#6D28D9" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#1B1228" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="lb-green-ghost" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8DE2A8" />
            <stop offset="58%" stopColor="#58AE7E" />
            <stop offset="100%" stopColor="#3B7D5A" />
          </linearGradient>
          <linearGradient id="lb-champ-skin" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFE1B8" />
            <stop offset="100%" stopColor="#DFA472" />
          </linearGradient>
          <linearGradient id="lb-cup-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFF7BE" />
            <stop offset="46%" stopColor="#FACC15" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id="lb-stone-top" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9A9AB2" />
            <stop offset="100%" stopColor="#4A4A60" />
          </linearGradient>
        </defs>

        {/* Ambient mystic halo */}
        <ellipse cx="140" cy="92" rx="108" ry="74" fill="url(#lb-empty-aura)" />

        {/* Sparkle stars around the trophy & ghosts */}
        <path d="M126 16L129 24L137 27L129 30L126 38L123 30L115 27L123 24Z" fill="#FEF08A" />
        <path d="M168 24L170.5 30.5L177 33L170.5 35.5L168 42L165.5 35.5L159 33L165.5 30.5Z" fill="#FDE047" />
        <path d="M62 48L64.5 54L70.5 56.5L64.5 59L62 65L59.5 59L53.5 56.5L59.5 54Z" fill="#FEF08A" />
        <path d="M222 54L224.8 61L232 63.8L224.8 66.5L222 73.5L219.2 66.5L212 63.8L219.2 61Z" fill="#FDE047" />
        <circle cx="88" cy="34" r="2.2" fill="#FEF08A" />
        <circle cx="242" cy="86" r="2.2" fill="#FDE047" />
        <circle cx="38" cy="96" r="2.4" fill="#FEF08A" />

        {/* Ground shadow */}
        <ellipse cx="140" cy="166" rx="104" ry="13" fill="#0F091B" opacity="0.65" />

        {/* Tall Cheering Swamp Ghost (Back-Right) */}
        <g transform="translate(174, 38)">
          <path
            d="M22 10C14 14 10 26 10 42L4 30C1 26 -3 29 -1 34L10 56L10 92C16 97 26 97 36 92L38 56L48 36C51 31 46 27 42 32L36 42C36 25 32 13 24 6C23 2 21 6 22 10Z"
            fill="url(#lb-green-ghost)"
            stroke="#162922"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M18 32Q20 28 22 32M27 32Q29 28 31 32" stroke="#15241E" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <path d="M19 39Q24.5 46 30 39Z" fill="#15241E" />
          <ellipse cx="14" cy="37" rx="2.6" ry="1.6" fill="#FDA4AF" opacity="0.7" />
          <ellipse cx="34" cy="37" rx="2.6" ry="1.6" fill="#FDA4AF" opacity="0.7" />
        </g>

        {/* Left Cheering Swamp Ghost */}
        <g transform="translate(44, 68)">
          <path
            d="M28 8C16 10 10 22 10 38L1 27C-2 24 -6 28 -3 33L9 50C8 64 5 76 12 81C19 85 26 80 34 83C41 85 48 80 46 66L45 48L55 34C58 30 54 26 50 30L43 38C43 22 38 7 28 8Z"
            fill="url(#lb-green-ghost)"
            stroke="#162922"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle cx="22" cy="34" r="3" fill="#15241E" />
          <circle cx="34" cy="34" r="3" fill="#15241E" />
          <circle cx="23" cy="32.8" r="1" fill="#FFFFFF" />
          <circle cx="35" cy="32.8" r="1" fill="#FFFFFF" />
          <path d="M24 41Q28 47 33 41Z" fill="#15241E" />
        </g>

        {/* Stone Champion Pedestal (Center) */}
        <g transform="translate(106, 128)">
          <rect x="6" y="0" width="56" height="10" rx="2" fill="url(#lb-stone-top)" stroke="#232036" strokeWidth="2.4" />
          <rect x="10" y="10" width="48" height="14" fill="#6F7088" stroke="#232036" strokeWidth="2.4" />
          <rect x="2" y="24" width="64" height="12" rx="2" fill="url(#lb-stone-top)" stroke="#232036" strokeWidth="2.4" />
          <path d="M12 17H56M22 10V24M44 10V24" stroke="#36354C" strokeWidth="1.5" opacity="0.6" />
        </g>

        {/* Crowned Swamp Champion standing on pedestal holding golden trophy */}
        <g transform="translate(104, 24)">
          {/* Swamp leafy cloak behind */}
          <path
            d="M24 58L14 100L34 94L52 102L46 58Z"
            fill="#2E6B47"
            stroke="#14291E"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Muscular torso */}
          <path
            d="M24 52H48L44 82H28Z"
            fill="url(#lb-champ-skin)"
            stroke="#29170D"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Left raised arm holding golden trophy */}
          <path
            d="M24 56C14 54 10 46 10 38L18 36C19 42 22 46 27 48"
            fill="url(#lb-champ-skin)"
            stroke="#29170D"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Right arm holding swamp staff */}
          <path
            d="M48 56C56 58 60 66 56 74L48 72C50 67 49 63 45 62"
            fill="url(#lb-champ-skin)"
            stroke="#29170D"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Swamp Staff */}
          <path d="M58 46L34 102" stroke="#3B2314" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="60" cy="44" r="6" fill="#3B3A4E" stroke="#181524" strokeWidth="2" />
          <circle cx="60" cy="44" r="2.5" fill="#5EEAD4" />
          {/* Head & big triumphant grin */}
          <rect x="25" y="27" width="22" height="24" rx="8" fill="url(#lb-champ-skin)" stroke="#29170D" strokeWidth="2.4" />
          <path d="M29 36L34 38L29 39Z" fill="#FFFFFF" stroke="#29170D" strokeWidth="1.4" />
          <path d="M43 36L38 38L43 39Z" fill="#FFFFFF" stroke="#29170D" strokeWidth="1.4" />
          <path d="M30 43Q36 49 42 43Z" fill="#FFFFFF" stroke="#29170D" strokeWidth="1.6" />
          {/* Swamp King Crown */}
          <path
            d="M23 28L20 15L29 21L36 12L43 21L52 15L49 28Z"
            fill="#4B9A69"
            stroke="#162922"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <circle cx="36" cy="22" r="2.2" fill="#FDE047" />
          <circle cx="28" cy="24" r="1.6" fill="#67E8F9" />
          <circle cx="44" cy="24" r="1.6" fill="#67E8F9" />

          {/* gleaming Golden Trophy raised high on left */}
          <g transform="translate(-14, -4) rotate(-10)">
            <path d="M12 12C6 12 4 19 8 24C11 27 15 26 17 24" fill="none" stroke="url(#lb-cup-gold)" strokeWidth="3.6" strokeLinecap="round" />
            <path d="M38 12C44 12 46 19 42 24C39 27 35 26 33 24" fill="none" stroke="url(#lb-cup-gold)" strokeWidth="3.6" strokeLinecap="round" />
            <path d="M12 8H38V18C38 26 32 32 25 32C18 32 12 26 12 18V8Z" fill="url(#lb-cup-gold)" stroke="#451A03" strokeWidth="2.3" strokeLinejoin="round" />
            <path d="M17 12V19C17 22 19 25 21 26.5" fill="none" stroke="#FEF9C3" strokeWidth="2.2" strokeLinecap="round" />
            <rect x="21.5" y="31" width="7" height="8" rx="1.5" fill="url(#lb-cup-gold)" stroke="#451A03" strokeWidth="2" />
            <path d="M14 39H36L39 46H11L14 39Z" fill="#9A5316" stroke="#451A03" strokeWidth="2.2" strokeLinejoin="round" />
          </g>
        </g>

        {/* Cute Small Front-Left Swamp Ghost */}
        <g transform="translate(80, 108)">
          <path
            d="M24 4C11 4 4 14 4 28C4 39 7 48 16 49C22 50 28 49 34 48C42 47 44 38 44 28C44 14 37 4 24 4Z"
            fill="url(#lb-green-ghost)"
            stroke="#162922"
            strokeWidth="2.4"
          />
          <circle cx="18" cy="24" r="4.2" fill="#15241E" />
          <circle cx="31" cy="24" r="4.2" fill="#15241E" />
          <circle cx="19.5" cy="22.2" r="1.4" fill="#FFFFFF" />
          <circle cx="32.5" cy="22.2" r="1.4" fill="#FFFFFF" />
          <path d="M21 32Q24.5 36 28 32" stroke="#15241E" strokeWidth="2.1" strokeLinecap="round" fill="none" />
          <ellipse cx="12" cy="29" rx="2.5" ry="1.5" fill="#FDA4AF" opacity="0.7" />
          <ellipse cx="36" cy="29" rx="2.5" ry="1.5" fill="#FDA4AF" opacity="0.7" />
        </g>

        {/* Cute Chubby Front-Right Swamp Ghost */}
        <g transform="translate(158, 114)">
          <path
            d="M24 4C12 4 4 16 4 30C4 43 13 51 24 51C36 51 44 43 44 30C44 16 36 4 24 4Z"
            fill="url(#lb-green-ghost)"
            stroke="#162922"
            strokeWidth="2.4"
          />
          <path d="M16 22Q18 18 20 22M28 22Q30 18 32 22" stroke="#15241E" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <path d="M19 28Q24 34 29 28Z" fill="#15241E" />
        </g>

        {/* Speedy Goggled Swamp Ghost (Right) */}
        <g transform="translate(194, 88)">
          <path
            d="M26 10C13 10 6 20 6 35C6 48 12 56 26 56C40 56 46 48 46 35C46 20 39 10 26 10Z"
            fill="url(#lb-green-ghost)"
            stroke="#162922"
            strokeWidth="2.4"
          />
          {/* Red headband + aviator goggles */}
          <path d="M8 22Q26 15 44 22L54 18L50 26L44 25" fill="#DC2626" stroke="#450A0A" strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="19" cy="21" r="6" fill="#93C5FD" stroke="#292524" strokeWidth="2.2" />
          <circle cx="33" cy="21" r="6" fill="#93C5FD" stroke="#292524" strokeWidth="2.2" />
          <circle cx="18" cy="33" r="2.6" fill="#15241E" />
          <circle cx="31" cy="33" r="2.6" fill="#15241E" />
          <path d="M21 39Q25 43 29 39" stroke="#15241E" strokeWidth="2" strokeLinecap="round" fill="none" />
        </g>
      </svg>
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
          <button
            type="button"
            data-testid="leaderboard-refresh-btn"
            onClick={() => void loadTab(activeTab)}
            aria-label="Sıralamayı Yenile"
            title="Yenile"
            disabled={loading}
            className="w-9 h-9 rounded-full border-2 border-[#f1c46b] bg-gradient-to-b from-[#8b3fd4] via-[#5e229a] to-[#3a1266] text-[#fef08a] shadow-[0_3px_10px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,240,180,0.48)] hover:brightness-110 active:translate-y-[1px] flex items-center justify-center cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid="leaderboard-close-btn"
            onClick={onClose}
            aria-label="Sıralamayı Kapat"
            title="Kapat"
            className="w-9 h-9 rounded-full border-2 border-[#f1c46b] bg-gradient-to-b from-[#8b3fd4] via-[#5e229a] to-[#3a1266] text-[#fff6d6] shadow-[0_3px_10px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,240,180,0.48)] hover:brightness-110 active:translate-y-[1px] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4 stroke-[2.8]" aria-hidden="true" />
          </button>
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
            <button
              key={diffId}
              type="button"
              role="tab"
              aria-selected={selected}
              data-testid={`leaderboard-tab-${diffId}`}
              onClick={() => setActiveTab(diffId)}
              className={`relative min-h-[54px] sm:min-h-[60px] rounded-[14px] px-2 py-2 flex flex-col items-center justify-center text-center cursor-pointer border-2 transition-all ${
                selected
                  ? 'border-[#fff2a6] bg-gradient-to-b from-[#ffeb70] via-[#e8a315] to-[#a66008] text-[#261102] shadow-[0_0_20px_rgba(250,204,21,0.68),inset_0_2px_0_rgba(255,254,235,0.88)]'
                  : 'border-[#c8964c]/85 bg-gradient-to-b from-[#331f52] via-[#261640] to-[#1b0f30] text-[#f8f2ff] hover:brightness-115 shadow-[inset_0_1px_0_rgba(255,228,168,0.2)]'
              }`}
            >
              {selected && (
                <Crown
                  className="absolute -top-3 left-1/2 -translate-x-1/2 w-5 h-5 text-[#fde047] fill-[#facc15] drop-shadow-[0_2px_3px_rgba(0,0,0,0.9)]"
                  aria-hidden="true"
                />
              )}
              <span className="font-sans text-[13.5px] sm:text-[15px] font-black tracking-[0.04em] leading-none uppercase whitespace-nowrap">
                {prof.label.toLocaleUpperCase('tr-TR')}
              </span>
            </button>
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

