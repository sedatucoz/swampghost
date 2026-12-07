import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  BookOpen,
  Check,
  Coins,
  Crown,
  Flame,
  Ghost,
  Heart,
  History,
  LogIn,
  LogOut,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  UploadCloud,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  createInitialGoldWallet,
  GOLD_SOURCE_LABELS,
  type GoldWalletState,
} from '../game/goldEconomy';
import {
  createInitialDifficultyMapStore,
  type WorldMapProgressStore,
} from '../game/mapProgress';
import { buildPlayerProfileOverview } from '../game/playerSystems';
import {
  COLLECTION_CATALOG,
  createInitialProgressionState,
  type ProgressionState,
} from '../game/progressionSystem';
import { validateUsername } from '../game/username';
import type { PlayerProfileData } from '../services/leaderboardService';
import { ShopItemArt } from './ShopItemArt';
import { SwampGhostSprite } from './SwampGhostSprite';

interface ProfileModalProps {
  open: boolean;
  profile: PlayerProfileData;
  goldWallet?: GoldWalletState;
  mapProgressStore?: WorldMapProgressStore;
  progression?: ProgressionState;
  isSignedIn: boolean;
  pendingCount: number;
  canAccessAdmin?: boolean;
  adminPasscodeConfigured?: boolean;
  onClose: () => void;
  onOpenAdminPanel?: () => void;
  onVerifyAdminPasscode?: (passcode: string) => Promise<{ ok: boolean; error?: string }>;
  onSaveUsername: (newName: string) => Promise<{ ok: boolean; error?: string }>;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onFlushPending: () => Promise<void>;
}

function formatScore(value: number): string {
  return Math.max(0, Math.floor(value)).toLocaleString('tr-TR');
}

function formatTxTime(timestampMs: number): string {
  try {
    return new Date(timestampMs).toLocaleString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function ProfileModal({
  open,
  profile,
  goldWallet,
  mapProgressStore,
  progression,
  isSignedIn,
  pendingCount,
  canAccessAdmin = false,
  adminPasscodeConfigured = false,
  onClose,
  onOpenAdminPanel,
  onVerifyAdminPasscode,
  onSaveUsername,
  onSignIn,
  onSignOut,
  onFlushPending,
}: ProfileModalProps) {
  const [nameInput, setNameInput] = useState(profile.username);
  const [saving, setSaving] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);
  const [showPasscodeForm, setShowPasscodeForm] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [passcodeBusy, setPasscodeBusy] = useState(false);
  const [passcodeError, setPasscodeError] = useState<string | null>(null);

  const effectiveWallet = useMemo(
    () => goldWallet ?? createInitialGoldWallet(profile.totalCoins),
    [goldWallet, profile.totalCoins]
  );
  const effectiveMapProgress = useMemo(
    () => mapProgressStore ?? createInitialDifficultyMapStore(),
    [mapProgressStore]
  );
  const effectiveProgression = useMemo(
    () => progression ?? createInitialProgressionState(),
    [progression]
  );

  const overview = useMemo(
    () =>
      buildPlayerProfileOverview({
        profile,
        goldWallet: effectiveWallet,
        mapProgressStore: effectiveMapProgress,
        progression: effectiveProgression,
      }),
    [profile, effectiveWallet, effectiveMapProgress, effectiveProgression]
  );

  useEffect(() => {
    if (open) {
      setNameInput(profile.username);
      setFeedback(null);
      setShowPasscodeForm(false);
      setPasscodeInput('');
      setPasscodeError(null);
    }
  }, [open, profile.username]);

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

  const liveCheck = validateUsername(nameInput);
  const recentTransactions = effectiveWallet.history.slice(0, 10);

  const handleSubmitName = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateUsername(nameInput);
    if (!check.valid) {
      setFeedback({ kind: 'error', text: check.error || 'Geçersiz kullanıcı adı.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const res = await onSaveUsername(check.displayName);
      if (res.ok) {
        setFeedback({
          kind: 'ok',
          text: isSignedIn
            ? 'Kullanıcı adın güncellendi ve geçmiş skorlarınla eşleştirildi.'
            : 'Yerel kullanıcı adın güncellendi.',
        });
      } else {
        setFeedback({ kind: 'error', text: res.error || 'Güncellenemedi.' });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-5 bg-[var(--color-dark)]/85 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div
        data-testid="profile-modal"
        className="swamp-panel w-full max-w-xl max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b-2 border-[var(--color-swamp)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] flex items-center justify-center shrink-0">
              <UserIcon className="w-5 h-5 text-[var(--color-cream)]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="profile-modal-title"
                className="font-display text-xl sm:text-2xl font-bold text-[var(--color-light)] leading-tight truncate"
              >
                Oyuncu Profili
              </h2>
              <div className="flex items-center gap-2 text-[11px] font-semibold text-[var(--color-cream)]">
                <span data-testid="profile-player-level" className="font-mono-num font-bold">
                  Seviye {overview.playerLevel}
                </span>
                <span>·</span>
                <span>{overview.playerTitle}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Profili Kapat"
            className="swamp-icon-btn w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-5">
          {/* Account Mode & Google Sign-In */}
          <div className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-[0.14em] text-[var(--color-cream)] font-bold">
                {isSignedIn ? 'Online Hesap Bağlı' : 'Tek Oyuncu Hesabı · Yerel Kayıt'}
              </div>
              <div className="text-xs text-[var(--color-light)] mt-0.5">
                {isSignedIn
                  ? 'Skorların, ortak altınların, yardımcılar ve yeteneklerin hesabında saklanır.'
                  : 'Ortak altın, yardımcılar ve yeteneklerin bu hesapta güvenle tutulur. Online sıralama için giriş yapabilirsin.'}
              </div>
            </div>
            {isSignedIn ? (
              <button
                type="button"
                disabled={authBusy}
                onClick={async () => {
                  setAuthBusy(true);
                  try {
                    await onSignOut();
                  } finally {
                    setAuthBusy(false);
                  }
                }}
                className="swamp-btn-secondary px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Çıkış Yap</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={async () => {
                  setAuthBusy(true);
                  try {
                    await onSignIn();
                  } finally {
                    setAuthBusy(false);
                  }
                }}
                className="swamp-btn-primary px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{authBusy ? 'Bağlanıyor...' : 'Google ile Giriş Yap'}</span>
              </button>
            )}
          </div>

          {canAccessAdmin && onOpenAdminPanel && (
            <button
              type="button"
              data-testid="profile-open-admin-btn"
              onClick={() => {
                onClose();
                onOpenAdminPanel();
              }}
              className="swamp-btn-secondary w-full px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[var(--color-cream)]" aria-hidden="true" />
              <span>Admin Test Panelini Aç (Seviye 1–50 &amp; Bosslar)</span>
            </button>
          )}

          {!canAccessAdmin && adminPasscodeConfigured && onVerifyAdminPasscode && (
            <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] p-3">
              {!showPasscodeForm ? (
                <button
                  type="button"
                  data-testid="profile-admin-passcode-toggle"
                  onClick={() => setShowPasscodeForm(true)}
                  className="text-[11px] font-semibold text-[var(--color-muted)] hover:text-[var(--color-cream)] transition-colors cursor-pointer"
                >
                  Yönetici Erişimi Doğrula
                </button>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!passcodeInput.trim() || passcodeBusy) return;
                    setPasscodeBusy(true);
                    setPasscodeError(null);
                    try {
                      const res = await onVerifyAdminPasscode(passcodeInput.trim());
                      if (res.ok) {
                        setPasscodeInput('');
                        setShowPasscodeForm(false);
                        onClose();
                        onOpenAdminPanel?.();
                      } else {
                        setPasscodeError(res.error || 'Yönetici kodu doğrulanamadı.');
                      }
                    } finally {
                      setPasscodeBusy(false);
                    }
                  }}
                  className="space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      data-testid="profile-admin-passcode-input"
                      value={passcodeInput}
                      onChange={(e) => {
                        setPasscodeInput(e.target.value);
                        setPasscodeError(null);
                      }}
                      placeholder="Yönetici doğrulama kodu"
                      autoComplete="off"
                      className="flex-1 min-w-0 rounded-lg bg-[var(--color-dark)] border border-[var(--color-swamp)] focus:border-[var(--color-cream)] focus:outline-none px-3 py-1.5 text-xs font-semibold text-[var(--color-light)]"
                    />
                    <button
                      type="submit"
                      disabled={passcodeBusy || passcodeInput.trim().length < 6}
                      className="swamp-btn-secondary px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {passcodeBusy ? '...' : 'Doğrula'}
                    </button>
                  </div>
                  {passcodeError && (
                    <p className="text-[11px] text-[var(--color-cream)]" role="alert">
                      {passcodeError}
                    </p>
                  )}
                </form>
              )}
            </div>
          )}

          {/* Unique Username Editor */}
          <form onSubmit={handleSubmitName} className="space-y-2">
            <label
              htmlFor="swamp-username-input"
              className="block text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)]"
            >
              Kullanıcı Adı (Benzersiz, 3-20 karakter)
            </label>
            <div className="flex gap-2">
              <input
                id="swamp-username-input"
                type="text"
                value={nameInput}
                onChange={(e) => {
                  setNameInput(e.target.value);
                  setFeedback(null);
                }}
                maxLength={20}
                placeholder="Örn: Bataklik_Avcisi"
                className="flex-1 min-w-0 rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] focus:border-[var(--color-cream)] focus:outline-none px-3.5 py-2.5 text-sm font-semibold text-[var(--color-light)] select-text"
              />
              <button
                type="submit"
                disabled={saving || !liveCheck.valid}
                className="swamp-btn-primary px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Check className="w-4 h-4" />
                <span>{saving ? 'Kaydediliyor' : 'Kaydet'}</span>
              </button>
            </div>
            {!liveCheck.valid && nameInput.length > 0 && !feedback && (
              <p className="text-xs text-[var(--color-cream)]" role="alert">
                {liveCheck.error}
              </p>
            )}
            {feedback && (
              <p
                data-testid="username-feedback"
                role={feedback.kind === 'error' ? 'alert' : 'status'}
                className={`text-xs font-semibold ${
                  feedback.kind === 'ok'
                    ? 'text-[var(--color-light)]'
                    : 'text-[var(--color-cream)]'
                }`}
              >
                {feedback.text}
              </p>
            )}
          </form>

          {/* Pending Offline Queue Banner */}
          {pendingCount > 0 && (
            <div className="rounded-xl bg-[var(--color-swamp)]/50 border-2 border-[var(--color-cream)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
              <span className="text-[var(--color-light)]">
                Gönderilmeyi bekleyen{' '}
                <strong className="font-mono-num text-[var(--color-cream)]">
                  {pendingCount}
                </strong>{' '}
                skor var.
              </span>
              {isSignedIn && (
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={async () => {
                    setSyncBusy(true);
                    try {
                      await onFlushPending();
                    } finally {
                      setSyncBusy(false);
                    }
                  }}
                  className="swamp-btn-secondary px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>{syncBusy ? 'Gönderiliyor...' : 'Şimdi Gönder'}</span>
                </button>
              )}
            </div>
          )}

          {/* Stage 10A: Complete Core Player Account Summary */}
          <div data-testid="profile-overview-grid">
            <h3 className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)] mb-2.5">
              Hesap Özeti (Tüm Zorluklar)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-num">
              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-2.5 py-2.5 text-center">
                <div className="inline-flex items-center justify-center gap-1 text-[10px] uppercase tracking-wider text-[var(--color-light)]/80">
                  <Award className="w-3 h-3 text-[var(--color-cream)]" aria-hidden="true" />
                  <span>Seviye</span>
                </div>
                <div className="text-base sm:text-lg font-bold text-[var(--color-cream)] mt-0.5">
                  Sv. {overview.playerLevel}
                </div>
              </div>

              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-2.5 py-2.5 text-center">
                <div className="inline-flex items-center justify-center gap-1 text-[10px] uppercase tracking-wider text-[var(--color-light)]/80">
                  <Sparkles className="w-3 h-3 text-[var(--color-cream)]" aria-hidden="true" />
                  <span>Toplam EXP</span>
                </div>
                <div
                  data-testid="profile-total-xp"
                  className="text-base sm:text-lg font-bold text-[var(--color-light)] mt-0.5"
                >
                  {formatScore(overview.totalXp)}
                </div>
              </div>

              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-2.5 py-2.5 text-center">
                <div className="inline-flex items-center justify-center gap-1 text-[10px] uppercase tracking-wider text-[var(--color-light)]/80">
                  <Coins className="w-3 h-3 text-[#FACC15]" aria-hidden="true" />
                  <span>Mevcut Altın</span>
                </div>
                <div
                  data-testid="profile-total-coins"
                  className="text-base sm:text-lg font-bold text-[#FACC15] mt-0.5"
                >
                  {formatScore(overview.currentGold)}
                </div>
              </div>

              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-2.5 py-2.5 text-center">
                <div className="inline-flex items-center justify-center gap-1 text-[10px] uppercase tracking-wider text-[var(--color-light)]/80">
                  <Ghost className="w-3 h-3 text-[#86EFAC]" aria-hidden="true" />
                  <span>Yakalanan</span>
                </div>
                <div
                  data-testid="profile-total-caught"
                  className="text-base sm:text-lg font-bold text-[#86EFAC] mt-0.5"
                >
                  {formatScore(overview.totalGhostsCaught)}
                </div>
              </div>

              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-2.5 py-2.5 text-center">
                <div className="text-[10px] uppercase tracking-wider text-[var(--color-light)]/80">
                  Bölümler
                </div>
                <div
                  data-testid="profile-completed-levels"
                  className="text-base sm:text-lg font-bold text-[var(--color-light)] mt-0.5"
                >
                  {overview.totalCompletedLevels}/{overview.maxTotalCompletedLevels}
                </div>
              </div>

              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-2.5 py-2.5 text-center">
                <div className="inline-flex items-center justify-center gap-1 text-[10px] uppercase tracking-wider text-[var(--color-light)]/80">
                  <Star className="w-3 h-3 text-[#FACC15] fill-[#FACC15]" aria-hidden="true" />
                  <span>Yıldızlar</span>
                </div>
                <div
                  data-testid="profile-total-stars"
                  className="text-base sm:text-lg font-bold text-[#FACC15] mt-0.5"
                >
                  {overview.totalStars}/{overview.maxTotalStars}
                </div>
              </div>

              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-2.5 py-2.5 text-center">
                <div className="inline-flex items-center justify-center gap-1 text-[10px] uppercase tracking-wider text-[var(--color-light)]/80">
                  <Flame className="w-3 h-3 text-[#FB923C]" aria-hidden="true" />
                  <span>En İyi Combo</span>
                </div>
                <div
                  data-testid="profile-best-combo"
                  className="text-base sm:text-lg font-bold text-[var(--color-cream)] mt-0.5"
                >
                  {overview.highestComboStreak}{' '}
                  <span className="text-xs text-[#FACC15]">(x{overview.highestComboMultiplier})</span>
                </div>
              </div>

              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-2.5 py-2.5 text-center">
                <div className="inline-flex items-center justify-center gap-1 text-[10px] uppercase tracking-wider text-[var(--color-light)]/80">
                  <Crown className="w-3 h-3 text-[#FDE047]" aria-hidden="true" />
                  <span>Yenilen Boss</span>
                </div>
                <div
                  data-testid="profile-bosses-defeated"
                  className="text-base sm:text-lg font-bold text-[#FDE047] mt-0.5"
                >
                  {formatScore(overview.totalBossesDefeated)}
                </div>
              </div>
            </div>

            {/* Boss Defeat Status + Extra Lives Bar */}
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[var(--color-light)]">Boss Zaferleri:</span>
                <div className="flex items-center gap-1.5 font-mono-num">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold border ${
                      overview.level10BossDefeatedAny
                        ? 'bg-[#14532D]/70 border-[#4ADE80]/60 text-[#86EFAC]'
                        : 'bg-[var(--color-dark)]/50 border-[var(--color-swamp)] text-[var(--color-muted)]'
                    }`}
                  >
                    Sv.10 {overview.level10BossDefeatedAny ? '✓' : '—'}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold border ${
                      overview.level20BossDefeatedAny
                        ? 'bg-[#14532D]/70 border-[#4ADE80]/60 text-[#86EFAC]'
                        : 'bg-[var(--color-dark)]/50 border-[var(--color-swamp)] text-[var(--color-muted)]'
                    }`}
                  >
                    Sv.20 {overview.level20BossDefeatedAny ? '✓' : '—'}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <div className="inline-flex items-center gap-1.5 font-bold text-[var(--color-light)]">
                  <Heart className="w-3.5 h-3.5 text-[#FB7185] fill-[#FB7185]" aria-hidden="true" />
                  <span>Ekstra Can</span>
                </div>
                <span
                  data-testid="profile-extra-lives"
                  className="font-mono-num text-sm font-bold text-[#FDA4AF]"
                >
                  {formatScore(profile.extraLives)}
                </span>
              </div>
            </div>
          </div>

          {/* Stage 10A: Separate Progression Across All 5 Difficulties */}
          <div data-testid="profile-difficulty-progress">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)]">
                5 Zorluk İlerlemesi (Ayrı Kayıtlar)
              </h3>
              <span className="text-[10px] font-semibold text-[var(--color-muted)]">
                Seviye 1–20 İlk Sürüm
              </span>
            </div>
            <div className="space-y-2">
              {overview.perDifficulty.map((row) => (
                <div
                  key={row.difficulty}
                  data-testid={`profile-diff-row-${row.difficulty}`}
                  className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-3.5 py-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-[var(--color-light)]">
                        {row.label}
                      </span>
                      <span className="rounded-md bg-[var(--color-swamp)]/50 px-1.5 py-0.5 text-[10px] font-bold text-[var(--color-cream)]">
                        {row.shortTag}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 font-mono-num text-xs">
                      <span className="text-[var(--color-light)] font-bold">
                        Bölüm {row.completedLevelsCount}/{row.maxPlayableLevels}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[#FACC15] font-bold">
                        <Star className="w-3 h-3 fill-[#FACC15]" aria-hidden="true" />
                        {row.earnedStars}/{row.maxStars}
                      </span>
                    </div>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--color-muted)] font-mono-num">
                    <span>
                      Açık: Sv.{row.highestUnlockedLevel} · EXP: {formatScore(row.totalXp)} · En İyi Skor: {formatScore(row.bestScore)}
                    </span>
                    <div className="flex items-center gap-1">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          row.level10BossDefeated
                            ? 'bg-[#14532D]/70 text-[#86EFAC]'
                            : 'bg-[var(--color-dark)]/40 text-[var(--color-muted)]'
                        }`}
                      >
                        Boss 10 {row.level10BossDefeated ? '✓' : '·'}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          row.level20BossDefeated
                            ? 'bg-[#14532D]/70 text-[#86EFAC]'
                            : 'bg-[var(--color-dark)]/40 text-[var(--color-muted)]'
                        }`}
                      >
                        Boss 20 {row.level20BossDefeated ? '✓' : '·'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Shared Purchased Helpers, Active Abilities & Effects (Single Account) */}
          <div data-testid="profile-shared-cosmetics">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)] inline-flex items-center gap-1.5">
                <ShoppingBag className="w-3.5 h-3.5 text-[#FACC15]" aria-hidden="true" />
                <span>Yardımcılar, Yetenekler &amp; Efektler</span>
              </h3>
              <span className="text-[10px] font-semibold text-[var(--color-muted)]">
                Ortak Hesap Envanteri
              </span>
            </div>

            <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] p-3 space-y-3">
              {/* Helpers */}
              <div>
                <div className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-muted)] mb-1.5">
                  Yardımcı Hayaletler ({overview.ownedHelpers.length}/6)
                </div>
                {overview.ownedHelpers.length === 0 ? (
                  <p className="text-xs text-[var(--color-muted)]">
                    Henüz yardımcı hayalet satın alınmadı. Hayalet Dükkânı&apos;ndan açabilirsin.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {overview.ownedHelpers.map((helper) => (
                      <div
                        key={helper.id}
                        className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 ${
                          helper.isEquipped
                            ? 'bg-[#14532D]/45 border-[#4ADE80]/70'
                            : 'bg-[var(--color-dark)]/45 border-[var(--color-swamp)]'
                        }`}
                      >
                        <ShopItemArt itemId={helper.id} className="w-7 h-7 shrink-0" />
                        <div className="leading-tight">
                          <div className="text-xs font-bold text-[var(--color-light)]">
                            {helper.name}
                          </div>
                          <div className="text-[10px] font-mono-num text-[var(--color-cream)]">
                            Sv.{helper.level}/{helper.maxLevel}
                            {helper.isEquipped ? ' · Aktif' : ''}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Active Abilities & Effects */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--color-swamp)]/60">
                <div>
                  <div className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-muted)] mb-1.5">
                    Yetenek Stoğu ({overview.ownedAbilities.reduce((sum, a) => sum + a.charges, 0)})
                  </div>
                  {overview.ownedAbilities.length === 0 ? (
                    <p className="text-xs text-[var(--color-muted)]">Henüz yetenek eşyası yok.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {overview.ownedAbilities.map((ab) => (
                        <span
                          key={ab.id}
                          className="inline-flex items-center gap-1 rounded-lg border bg-[var(--color-dark)]/45 border-[var(--color-swamp)] text-[var(--color-light)] px-2 py-1 text-[11px] font-semibold"
                        >
                          <ShopItemArt itemId={ab.id} className="w-4 h-4 shrink-0" />
                          <span>{ab.name}</span>
                          <span className="font-mono-num text-[10px] font-extrabold text-[var(--color-cream)]">
                            ×{ab.charges}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-muted)] mb-1.5">
                    Efektler ({overview.ownedEffects.length})
                  </div>
                  {overview.ownedEffects.length === 0 ? (
                    <p className="text-xs text-[var(--color-muted)]">Henüz efekt yok.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {overview.ownedEffects.map((fx) => (
                        <span
                          key={fx.id}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                            fx.isEquipped
                              ? 'bg-[#14532D]/45 border-[#4ADE80]/70 text-[#86EFAC]'
                              : 'bg-[var(--color-dark)]/45 border-[var(--color-swamp)] text-[var(--color-light)]'
                          }`}
                        >
                          <span>{fx.name}</span>
                          {fx.isEquipped && <span>✓</span>}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Stage 10A: Opened Collection Characters (Level 1–20, Original Art + Shadow Locked) */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)] inline-flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[var(--color-cream)]" aria-hidden="true" />
                <span>Açılmış Koleksiyon Karakterleri</span>
              </h3>
              <span
                data-testid="profile-collection-count"
                className="font-mono-num text-xs font-bold text-[var(--color-cream)]"
              >
                {overview.collectionUnlockedCount}/{overview.collectionTotalCount}
              </span>
            </div>
            <div
              data-testid="profile-ghost-collection"
              className="grid grid-cols-3 sm:grid-cols-4 gap-2"
            >
              {COLLECTION_CATALOG.map((entry) => {
                const rec = effectiveProgression.collection[entry.id];
                const unlocked = Boolean(rec && (rec.encountered || rec.caughtCount > 0));
                const caught = rec?.caughtCount ?? 0;
                return (
                  <div
                    key={entry.id}
                    data-testid={`collection-card-${entry.id}`}
                    className={`rounded-xl border p-2 flex flex-col items-center text-center ${
                      unlocked
                        ? 'bg-[var(--color-background)] border-[var(--color-swamp)]'
                        : 'bg-[var(--color-dark)]/60 border-[var(--color-swamp)]/50'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between text-[9px] font-mono-num text-[var(--color-muted)]">
                      <span>{entry.isBoss ? `Boss ${entry.unlockLevel}` : `Sv.${entry.unlockLevel}`}</span>
                      <span className="font-bold text-[var(--color-cream)]">
                        {unlocked ? formatScore(caught) : '🔒'}
                      </span>
                    </div>
                    <div
                      className={`my-1 ${unlocked ? '' : 'brightness-0 opacity-45 contrast-125'}`}
                      aria-hidden="true"
                    >
                      <SwampGhostSprite kind={entry.kind} className="w-10 h-10" />
                    </div>
                    <div className="text-[11px] font-bold text-[var(--color-light)] leading-tight truncate w-full">
                      {unlocked ? entry.name : 'Kilitli'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Stage 5G: Shared Gold Wallet & Transaction History */}
          <div data-testid="profile-gold-history-section">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)] inline-flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-[#FACC15]" aria-hidden="true" />
                <span>Ortak Altın Cüzdanı &amp; Geçmişi</span>
              </h3>
              <span className="text-[10px] font-semibold text-[var(--color-muted)]">
                Tüm Zorluklarda Ortak
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 font-mono-num">
              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-2.5 py-2.5 text-center">
                <div className="text-[10px] uppercase tracking-wider text-[var(--color-light)]/80">
                  Mevcut Altın
                </div>
                <div
                  data-testid="profile-gold-current"
                  className="text-base sm:text-lg font-bold text-[#FACC15] mt-0.5"
                >
                  {formatScore(overview.currentGold)}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-2.5 py-2.5 text-center">
                <div className="text-[10px] uppercase tracking-wider text-[var(--color-light)]/80">
                  Kazanılan
                </div>
                <div
                  data-testid="profile-gold-earned"
                  className="text-base sm:text-lg font-bold text-[#86EFAC] mt-0.5"
                >
                  +{formatScore(overview.totalGoldEarned)}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-2.5 py-2.5 text-center">
                <div className="text-[10px] uppercase tracking-wider text-[var(--color-light)]/80">
                  Harcanan
                </div>
                <div
                  data-testid="profile-gold-spent"
                  className="text-base sm:text-lg font-bold text-[#FDA4AF] mt-0.5"
                >
                  -{formatScore(overview.totalGoldSpent)}
                </div>
              </div>
            </div>

            <div
              data-testid="profile-gold-transactions"
              className="mt-2.5 rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] overflow-hidden"
            >
              <div className="px-3 py-2 border-b border-[var(--color-swamp)]/70 flex items-center justify-between text-[10px] uppercase tracking-wider font-bold text-[var(--color-muted)]">
                <span>Son Altın İşlemleri</span>
                <span>{recentTransactions.length} Kayıt</span>
              </div>
              {recentTransactions.length === 0 ? (
                <div className="px-3 py-3 text-xs text-[var(--color-muted)] text-center">
                  Henüz altın işlemi yok. Bölüm tamamlayarak, Boss yenerek veya günlük girişle altın kazanabilirsin.
                </div>
              ) : (
                <ul className="max-h-40 overflow-y-auto divide-y divide-[var(--color-swamp)]/50">
                  {recentTransactions.map((tx) => {
                    const isEarn = tx.type === 'earn';
                    return (
                      <li
                        key={tx.id}
                        data-testid="profile-gold-tx-row"
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span
                            className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                              isEarn
                                ? 'bg-[#14532D]/60 text-[#86EFAC]'
                                : 'bg-[#4C0519]/60 text-[#FDA4AF]'
                            }`}
                          >
                            {isEarn ? (
                              <ArrowDownLeft className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-[var(--color-light)] truncate">
                              {tx.label}
                            </div>
                            <div className="text-[10px] text-[var(--color-muted)] flex items-center gap-1.5">
                              <span>{GOLD_SOURCE_LABELS[tx.source]}</span>
                              <span>·</span>
                              <span>{formatTxTime(tx.timestampMs)}</span>
                            </div>
                          </div>
                        </div>
                        <div className="text-right font-mono-num shrink-0">
                          <div
                            className={`font-bold ${
                              isEarn ? 'text-[#FACC15]' : 'text-[#FDA4AF]'
                            }`}
                          >
                            {isEarn ? '+' : '-'}
                            {formatScore(tx.amount)}
                          </div>
                          <div className="text-[10px] text-[var(--color-muted)]">
                            Bakiye: {formatScore(tx.balanceAfter)}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
