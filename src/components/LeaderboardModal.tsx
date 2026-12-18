import React, { useCallback, useEffect, useState } from 'react';
import { Crown, RefreshCw, WifiOff, X } from 'lucide-react';
import {
  DIFFICULTY_ORDER,
  DIFFICULTY_PROFILES,
  type DifficultyId,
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

/** Cute Swamp Ghost holding a golden trophy on a stone pedestal (empty leaderboard state matching reference) */
function EmptyLeaderboardGhostTrophy() {
  return (
    <div className="relative flex flex-col items-center justify-center" aria-hidden="true">
      <svg
        viewBox="0 0 180 156"
        className="w-32 h-28 sm:w-36 sm:h-32 drop-shadow-[0_10px_22px_rgba(0,0,0,0.62)]"
      >
        <defs>
          <radialGradient id="lb-empty-aura" cx="50%" cy="48%" r="48%">
            <stop offset="0%" stopColor="#A855F7" stopOpacity="0.34" />
            <stop offset="65%" stopColor="#6B21A8" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#1B1228" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="lb-ghost-body" x1="55" y1="30" x2="108" y2="118" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E6F4EE" />
            <stop offset="55%" stopColor="#B9D8CC" />
            <stop offset="100%" stopColor="#7EA496" />
          </linearGradient>
          <linearGradient id="lb-cap-grad" x1="56" y1="24" x2="96" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#9E89B4" />
            <stop offset="100%" stopColor="#5D4B72" />
          </linearGradient>
          <linearGradient id="lb-cup-gold" x1="100" y1="48" x2="148" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFF7BE" />
            <stop offset="48%" stopColor="#FACC15" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id="lb-stone-top" x1="48" y1="112" x2="132" y2="136" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8A8AA0" />
            <stop offset="100%" stopColor="#4A4A5E" />
          </linearGradient>
        </defs>

        {/* Ambient mystic halo */}
        <circle cx="90" cy="76" r="68" fill="url(#lb-empty-aura)" />

        {/* Sparkle stars */}
        <path d="M104 20L106.5 26.5L113 29L106.5 31.5L104 38L101.5 31.5L95 29L101.5 26.5Z" fill="#FEF08A" />
        <path d="M36 74L38 78.5L42.5 80.5L38 82.5L36 87L34 82.5L29.5 80.5L34 78.5Z" fill="#FDE68A" />
        <path d="M148 56L149.8 60L153.8 61.8L149.8 63.6L148 67.6L146.2 63.6L142.2 61.8L146.2 60Z" fill="#FEF08A" />

        {/* Stone Pedestal */}
        <ellipse cx="90" cy="134" rx="46" ry="12" fill="#140D20" opacity="0.65" />
        <path
          d="M46 122L56 114H124L134 122L129 134H51L46 122Z"
          fill="url(#lb-stone-top)"
          stroke="#27243A"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path d="M51 122H129" stroke="#B6B6CC" strokeWidth="1.5" opacity="0.55" />

        {/* Cute Swamp Ghost */}
        <path
          d="M55 68C55 44 70 33 84 34C98 35 109 47 109 68C109 86 112 104 107 115C102 120 96 114 91 117C85 120 79 114 73 117C66 120 57 116 51 112C54 102 55 86 55 68Z"
          fill="url(#lb-ghost-body)"
          stroke="#23303B"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        {/* Little nightcap/hood */}
        <path
          d="M56 54C56 36 72 28 88 32C99 35 105 43 106 49C95 45 73 45 56 54Z"
          fill="url(#lb-cap-grad)"
          stroke="#23303B"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        {/* Cute eyes & happy smile */}
        <ellipse cx="75" cy="64" rx="4.2" ry="6" fill="#1D2230" />
        <ellipse cx="92" cy="63" rx="4.2" ry="6" fill="#1D2230" />
        <circle cx="76.5" cy="61.5" r="1.4" fill="#FFFFFF" />
        <circle cx="93.5" cy="60.5" r="1.4" fill="#FFFFFF" />
        <path d="M79 75C82 79 88 79 91 75" fill="none" stroke="#1D2230" strokeWidth="2.4" strokeLinecap="round" />

        {/* Golden Trophy held proudly on the right */}
        <g transform="translate(94, 48) rotate(8)">
          <path
            d="M11 10C4 10 3 18 7 23C10 26 14 25 16 23"
            fill="none"
            stroke="url(#lb-cup-gold)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M39 10C46 10 47 18 43 23C40 26 36 25 34 23"
            fill="none"
            stroke="url(#lb-cup-gold)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M11 6H39V16C39 25 33 32 25 32C17 32 11 25 11 16V6Z"
            fill="url(#lb-cup-gold)"
            stroke="#451A03"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path d="M17 10V18C17 21 19 24 21 26" fill="none" stroke="#FEF9C3" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="21" y="31" width="8" height="9" rx="1.8" fill="url(#lb-cup-gold)" stroke="#451A03" strokeWidth="2" />
          <path
            d="M13 40H37L40 48H10L13 40Z"
            fill="#9A5316"
            stroke="#451A03"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </g>

        {/* Ghost little arm hugging trophy */}
        <path
          d="M99 80C106 79 112 83 111 89C109 94 101 93 96 90"
          fill="url(#lb-ghost-body)"
          stroke="#23303B"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

function GoogleMulticolorLogo() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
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
  const [activeTab, setActiveTab] = useState<DifficultyId>(initialDifficulty);
  const [loading, setLoading] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [result, setResult] = useState<LeaderboardResult | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialDifficulty);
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
      maxWidthClass="max-w-[min(96vw,480px)]"
      ribbonTopSpacingClass="pt-12"
      onBackdropClick={onClose}
      topLeftControls={<GoldenTrophyEmblem className="w-11 h-11 sm:w-12 sm:h-12" />}
      topRightControls={
        <>
          <button
            type="button"
            data-testid="leaderboard-refresh-btn"
            onClick={() => void loadTab(activeTab)}
            aria-label="Sıralamayı Yenile"
            title="Yenile"
            disabled={loading}
            className="w-9 h-9 rounded-full border-2 border-[#e5b55c] bg-gradient-to-b from-[#7a35be] via-[#592194] to-[#3a1368] text-[#fde68a] shadow-[0_3px_10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,232,163,0.42)] flex items-center justify-center cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid="leaderboard-close-btn"
            onClick={onClose}
            aria-label="Sıralamayı Kapat"
            title="Kapat"
            className="w-9 h-9 rounded-full border-2 border-[#e5b55c] bg-gradient-to-b from-[#7a35be] via-[#592194] to-[#3a1368] text-[#fff6d6] shadow-[0_3px_10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,232,163,0.42)] flex items-center justify-center cursor-pointer"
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
          className="w-full rounded-xl border-[1.5px] border-[#c8964c]/85 bg-gradient-to-b from-[#39244f]/95 via-[#2a1a3d]/96 to-[#1d122c]/98 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px] sm:text-xs shadow-[inset_0_1px_0_rgba(255,228,168,0.2)]"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-bold uppercase tracking-wide text-[#e2d4f7] truncate">
              SENİN DURUMUN ({activeUpperLabel}):
            </span>
            <span
              data-testid="leaderboard-player-rank"
              className="font-mono-num font-black text-[#fff6d6] whitespace-nowrap"
            >
              {result?.playerRank
                ? `#${result.playerRank}${playerInTop100 ? '' : ' (İlk 100 dışı)'}`
                : isSignedIn
                ? 'Henüz skor yok'
                : 'Misafir'}
            </span>
          </div>
          <div className="font-mono-num text-[#e2d4f7] whitespace-nowrap">
            En İyi:{' '}
            <span data-testid="leaderboard-player-best" className="font-black text-[#fde047]">
              {formatScore(effectiveBestScore)}
            </span>
          </div>
        </div>
      }
    >
      {/* 5 Difficulty Category Selector Cards (NO score multipliers) */}
      <div
        role="tablist"
        aria-label="Zorluk sıralaması sekmeleri"
        className="grid grid-cols-5 gap-1 pt-1"
      >
        {DIFFICULTY_ORDER.map((diffId) => {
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
              className={`relative min-h-[46px] sm:min-h-[50px] rounded-xl px-0.5 py-1.5 flex flex-col items-center justify-center text-center cursor-pointer border-2 ${
                selected
                  ? 'border-[#fde68a] bg-gradient-to-b from-[#fcd34d] via-[#d99316] to-[#9a5c09] text-[#281302] shadow-[0_0_14px_rgba(250,204,21,0.5),inset_0_1px_0_rgba(255,253,230,0.7)]'
                  : 'border-[#c8964c]/80 bg-gradient-to-b from-[#3d2858] via-[#2c1d44] to-[#1f1433] text-[#f5ecff] shadow-[inset_0_1px_0_rgba(255,228,168,0.18)]'
              }`}
            >
              {selected && (
                <Crown
                  className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-4 h-4 text-[#fde047] fill-[#facc15] drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
                  aria-hidden="true"
                />
              )}
              <span className="text-[9.5px] min-[385px]:text-[10px] sm:text-[11.5px] font-black tracking-[-0.03em] leading-tight uppercase whitespace-nowrap">
                {prof.label.toLocaleUpperCase('tr-TR')}
              </span>
            </button>
          );
        })}
      </div>

      {/* Google Sign-In Prompt Card (when guest / signed out) */}
      {!isSignedIn && (
        <SwampOrnateCard testId="leaderboard-signin-card" className="px-3.5 py-3 text-center">
          <p className="text-[12px] sm:text-[12.5px] font-semibold text-[#efe6ff] leading-snug">
            Skorlarının online sıralamada görünmesi için Google hesabınla giriş yap.
          </p>
          <div className="mt-2.5 flex justify-center">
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
              className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-xl border-2 border-[#e5b55c] bg-gradient-to-b from-[#6a2ca8] via-[#4f1d86] to-[#36115f] px-4 py-1.5 text-[12.5px] font-extrabold text-[#fff6d6] shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,232,163,0.35)] cursor-pointer disabled:opacity-60"
            >
              <GoogleMulticolorLogo />
              <span>{signingIn ? 'Bağlanıyor...' : 'Google ile Giriş Yap'}</span>
            </button>
          </div>
        </SwampOrnateCard>
      )}

      {/* Main Results Panel (Scrollable when scores exist; Ghost+Trophy illustration when empty) */}
      <SwampOrnateCard
        testId="leaderboard-results-panel"
        className="px-3 py-3 min-h-[220px] sm:min-h-[250px] flex flex-col justify-center"
      >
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
            className="py-6 sm:py-8 px-2 text-center flex flex-col items-center"
          >
            <EmptyLeaderboardGhostTrophy />
            <p className="mt-2 font-display text-[17px] sm:text-[19px] font-black text-[#fff6d6] drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)]">
              Henüz Kayıtlı Skor Yok
            </p>
            <p className="mt-1 text-[12px] sm:text-[13px] font-semibold text-[#d7c8ef] max-w-xs leading-snug">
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
