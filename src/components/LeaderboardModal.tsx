import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Trophy, WifiOff, X } from 'lucide-react';
import {
  DIFFICULTY_ORDER,
  DIFFICULTY_PROFILES,
  type DifficultyId,
  formatDifficultyMultiplier,
} from '../game/difficulty';
import {
  fetchDifficultyLeaderboard,
  getBestScoreForDifficulty,
  type LeaderboardResult,
  type PlayerProfileData,
} from '../services/leaderboardService';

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
  const playerInTop100 = Boolean(
    isSignedIn && result?.entries.some((e) => e.uid === profile.uid)
  );

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-5 bg-[var(--color-dark)]/85 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leaderboard-modal-title"
    >
      <div
        data-testid="leaderboard-modal"
        className="swamp-panel w-full max-w-2xl max-h-[calc(100dvh-1.5rem)] flex flex-col rounded-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 sm:px-6 sm:py-4 border-b-2 border-[var(--color-swamp)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Trophy className="w-5 h-5 text-[var(--color-cream)] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="leaderboard-modal-title"
                className="font-display text-xl sm:text-2xl font-bold text-[var(--color-light)] leading-tight truncate"
              >
                {activeProfile.leaderboardTitle}
              </h2>
              <p className="text-[11px] font-mono-num text-[var(--color-cream)] mt-0.5">
                Zorluk Çarpanı {formatDifficultyMultiplier(activeTab)} · İlk 100 Oyuncu
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadTab(activeTab)}
              aria-label="Sıralamayı Yenile"
              title="Yenile"
              disabled={loading}
              className="swamp-icon-btn w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Sıralamayı Kapat"
              className="swamp-icon-btn w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 5 Difficulty Category Tabs */}
        <div
          role="tablist"
          aria-label="Zorluk sıralaması sekmeleri"
          className="grid grid-cols-5 gap-1.5 px-3 py-2.5 sm:px-5 bg-[var(--color-background)] border-b-2 border-[var(--color-swamp)]"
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
                className={`rounded-xl px-1.5 py-2 text-center transition-colors cursor-pointer border-2 ${
                  selected
                    ? 'bg-[var(--color-cream)] text-[var(--color-dark)] border-[var(--color-dark)] font-extrabold'
                    : 'bg-[var(--color-dark)] text-[var(--color-light)] border-[var(--color-swamp)] hover:border-[var(--color-cream)] font-semibold'
                }`}
              >
                <div className="text-[10px] sm:text-xs leading-tight truncate">{prof.label}</div>
                <div
                  className={`font-mono-num text-[9px] sm:text-[10px] mt-0.5 ${
                    selected ? 'text-[var(--color-dark)]' : 'text-[var(--color-cream)]'
                  }`}
                >
                  {prof.shortTag}
                </div>
              </button>
            );
          })}
        </div>

        {/* Guest prompt bar */}
        {!isSignedIn && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6 bg-[var(--color-swamp)]/45 border-b-2 border-[var(--color-swamp)] text-xs">
            <span className="text-[var(--color-light)]">
              Skorlarının online sıralamada görünmesi için Google hesabınla giriş yap.
            </span>
            <button
              type="button"
              disabled={signingIn}
              onClick={async () => {
                setSigningIn(true);
                try {
                  await onSignIn();
                } finally {
                  setSigningIn(false);
                }
              }}
              className="swamp-btn-primary px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {signingIn ? 'Bağlanıyor...' : 'Google ile Giriş Yap'}
            </button>
          </div>
        )}

        {/* Table Body */}
        <div className="flex-1 min-h-[240px] overflow-y-auto px-3 py-3 sm:px-5">
          {loading ? (
            <div className="py-12 text-center text-sm text-[var(--color-light)] font-mono-num">
              Sıralama yükleniyor...
            </div>
          ) : result?.offline ? (
            <div
              data-testid="leaderboard-offline"
              className="py-12 px-4 text-center flex flex-col items-center gap-2"
            >
              <WifiOff className="w-7 h-7 text-[var(--color-cream)]" aria-hidden="true" />
              <p className="text-sm font-bold text-[var(--color-cream)]">
                İnternet Bağlantısı Yok
              </p>
              <p className="text-xs text-[var(--color-light)] max-w-sm">
                {result.error || 'Online sıralama şu anda yüklenemiyor. Bağlantı geldiğinde yenile.'}
              </p>
            </div>
          ) : result?.error ? (
            <div className="py-12 px-4 text-center">
              <p className="text-sm font-bold text-[var(--color-cream)]">{result.error}</p>
            </div>
          ) : !result || result.entries.length === 0 ? (
            <div data-testid="leaderboard-empty" className="py-12 px-4 text-center">
              <p className="text-base font-display font-bold text-[var(--color-cream)]">
                Henüz Kayıtlı Skor Yok
              </p>
              <p className="mt-1.5 text-xs sm:text-sm text-[var(--color-light)]">
                {activeProfile.label} zorluğunda ilk online rekoru sen kaydet!
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-[var(--color-swamp)] text-[10px] sm:text-[11px] uppercase tracking-[0.12em] text-[var(--color-cream)]">
                  <th className="py-2 pr-2 font-bold w-12">Sıra</th>
                  <th className="py-2 px-2 font-bold">Oyuncu</th>
                  <th className="py-2 px-2 font-bold text-right">Skor</th>
                  <th className="py-2 px-2 font-bold text-right">Lvl</th>
                  <th className="py-2 px-2 font-bold hidden sm:table-cell text-center">Zorluk</th>
                  <th className="py-2 pl-2 font-bold text-right hidden sm:table-cell">Tarih</th>
                </tr>
              </thead>
              <tbody className="font-mono-num text-xs sm:text-sm">
                {result.entries.map((entry) => {
                  const isMe = isSignedIn && entry.uid === profile.uid;
                  const isTop1 = entry.rank === 1;
                  const isTop2 = entry.rank === 2;
                  const isTop3 = entry.rank === 3;
                  const badgeClass = isTop1
                    ? 'bg-[var(--color-cream)] text-[var(--color-dark)] font-extrabold'
                    : isTop2
                    ? 'bg-[var(--color-light)] text-[var(--color-dark)] font-extrabold'
                    : isTop3
                    ? 'bg-[var(--color-swamp)] text-[var(--color-cream)] border border-[var(--color-cream)] font-extrabold'
                    : 'text-[var(--color-light)]';

                  return (
                    <tr
                      key={entry.sessionId}
                      className={`border-b border-[var(--color-swamp)]/60 ${
                        isMe
                          ? 'bg-[var(--color-background)] text-[var(--color-cream)]'
                          : 'text-[var(--color-light)]'
                      }`}
                    >
                      <td className="py-2.5 pr-2">
                        <span
                          className={`inline-flex items-center justify-center min-w-[28px] h-6 px-1.5 rounded-lg text-xs ${badgeClass}`}
                        >
                          #{entry.rank}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 font-sans font-semibold max-w-[140px] sm:max-w-[190px] truncate">
                        <span>{entry.username}</span>
                        {isMe && (
                          <span className="ml-1.5 text-[10px] font-mono-num uppercase px-1.5 py-0.5 rounded bg-[var(--color-cream)] text-[var(--color-dark)] font-bold">
                            Sen
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-right font-bold text-[var(--color-cream)]">
                        {formatScore(entry.score)}
                      </td>
                      <td className="py-2.5 px-2 text-right">L{entry.levelReached}</td>
                      <td className="py-2.5 px-2 text-center hidden sm:table-cell text-[11px] text-[var(--color-light)]">
                        {activeProfile.label}
                      </td>
                      <td className="py-2.5 pl-2 text-right hidden sm:table-cell text-[11px] text-[var(--color-light)]/80">
                        {formatShortDate(entry.createdAtIso)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer: Player's own rank readout (always visible, including outside Top 100) */}
        <div className="px-4 py-3 sm:px-6 bg-[var(--color-background)] border-t-2 border-[var(--color-swamp)] flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
          <div className="flex items-center gap-2">
            <span className="text-[var(--color-light)] uppercase tracking-wider text-[10px]">
              Senin Durumun ({activeProfile.label}):
            </span>
            <span className="font-bold text-[var(--color-cream)]">
              {result?.playerRank
                ? `#${result.playerRank}${playerInTop100 ? '' : ' (İlk 100 dışı)'}`
                : isSignedIn
                ? 'Henüz skor yok'
                : 'Misafir'}
            </span>
          </div>
          <div className="text-[var(--color-light)]">
            En İyi:{' '}
            <span className="font-bold text-[var(--color-cream)]">
              {formatScore(Math.max(playerBestForTab, result?.playerBestScore || 0))}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
