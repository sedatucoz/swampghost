import React, { useEffect, useState } from 'react';
import { Check, Coins, Heart, LogIn, LogOut, ShieldCheck, Sparkles, UploadCloud, User as UserIcon, X } from 'lucide-react';
import { getCharacterDefinition } from '../game/characters';
import {
  DIFFICULTY_ORDER,
  DIFFICULTY_PROFILES,
} from '../game/difficulty';
import {
  NEW_GHOST_KINDS,
  NEW_GHOST_UNLOCK_LEVELS,
  type NewGhostKind,
} from '../game/rewards';
import { validateUsername } from '../game/username';
import {
  getBestScoreForDifficulty,
  type PlayerProfileData,
} from '../services/leaderboardService';
import { SwampGhostSprite } from './SwampGhostSprite';

interface ProfileModalProps {
  open: boolean;
  profile: PlayerProfileData;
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

export function ProfileModal({
  open,
  profile,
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
        className="swamp-panel w-full max-w-lg max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b-2 border-[var(--color-swamp)]">
          <div className="flex items-center gap-2.5">
            <UserIcon className="w-5 h-5 text-[var(--color-cream)]" aria-hidden="true" />
            <h2
              id="profile-modal-title"
              className="font-display text-xl sm:text-2xl font-bold text-[var(--color-light)]"
            >
              Oyuncu Profili
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Profili Kapat"
            className="swamp-icon-btn w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Account Mode & Google Sign-In */}
          <div className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-[0.14em] text-[var(--color-cream)] font-bold">
                {isSignedIn ? 'Online Hesap Bağlı' : 'Misafir Modu'}
              </div>
              <div className="text-xs text-[var(--color-light)] mt-0.5">
                {isSignedIn
                  ? 'Skorların tüm cihazlarda kalıcı olarak saklanır ve sıralamaya işlenir.'
                  : 'Online sıralamaya katılmak ve profilini korumak için Google ile giriş yap.'}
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

          {/* Core Lifetime Stats including independent XP & Coins */}
          <div>
            <h3 className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)] mb-2.5">
              Genel İstatistikler
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 font-mono-num">
              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-3 py-2.5 text-center">
                <div className="text-[10px] uppercase tracking-wider text-[var(--color-light)]/80">
                  Toplam Oyun
                </div>
                <div className="text-lg font-bold text-[var(--color-light)] mt-0.5">
                  {profile.totalGames}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-3 py-2.5 text-center">
                <div className="text-[10px] uppercase tracking-wider text-[var(--color-light)]/80">
                  En İyi Skor
                </div>
                <div className="text-lg font-bold text-[var(--color-cream)] mt-0.5">
                  {formatScore(profile.bestScore)}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-3 py-2.5 text-center">
                <div className="text-[10px] uppercase tracking-wider text-[var(--color-light)]/80">
                  En İyi Level
                </div>
                <div className="text-lg font-bold text-[var(--color-light)] mt-0.5">
                  {profile.bestLevel}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-3 py-2.5 text-center">
                <div className="text-[10px] uppercase tracking-wider text-[var(--color-light)]/80">
                  En İyi Combo
                </div>
                <div className="text-lg font-bold text-[var(--color-cream)] mt-0.5">
                  {profile.bestCombo}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-3 py-2.5 text-center">
                <div className="inline-flex items-center justify-center gap-1 text-[10px] uppercase tracking-wider text-[var(--color-light)]/80">
                  <Sparkles className="w-3 h-3 text-[var(--color-cream)]" aria-hidden="true" />
                  <span>Toplam XP</span>
                </div>
                <div
                  data-testid="profile-total-xp"
                  className="text-lg font-bold text-[var(--color-light)] mt-0.5"
                >
                  {formatScore(profile.totalXp)}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-3 py-2.5 text-center">
                <div className="inline-flex items-center justify-center gap-1 text-[10px] uppercase tracking-wider text-[var(--color-light)]/80">
                  <Coins className="w-3 h-3 text-[#FACC15]" aria-hidden="true" />
                  <span>Toplam Coin</span>
                </div>
                <div
                  data-testid="profile-total-coins"
                  className="text-lg font-bold text-[#FACC15] mt-0.5"
                >
                  {formatScore(profile.totalCoins)}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-3 rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-3.5 py-2.5 flex items-center justify-between">
                <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[var(--color-light)]/85">
                  <Heart className="w-3.5 h-3.5 text-[#FB7185] fill-[#FB7185]" aria-hidden="true" />
                  <span>Ekstra Can</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span
                    data-testid="profile-extra-lives"
                    className="text-lg font-bold text-[#FDA4AF]"
                  >
                    {formatScore(profile.extraLives)}
                  </span>
                  {profile.totalLivesCollected > 0 && (
                    <span className="text-[11px] text-[var(--color-muted)]">
                      (Toplanan: {formatScore(profile.totalLivesCollected)})
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 6-Card Special Ghost Collection (Levels 11–16) */}
          <div>
            <h3 className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)] mb-2.5">
              Özel Hayalet Koleksiyonu (Seviye 11–21)
            </h3>
            <div
              data-testid="profile-ghost-collection"
              className="grid grid-cols-2 sm:grid-cols-3 gap-2.5"
            >
              {NEW_GHOST_KINDS.map((kind: NewGhostKind) => {
                const def = getCharacterDefinition(kind);
                const unlockLevel = NEW_GHOST_UNLOCK_LEVELS[kind];
                const caughtMap: Record<NewGhostKind, number> = {
                  giant: profile.caughtGiant,
                  scary: profile.caughtScary,
                  scholar: profile.caughtScholar,
                  fiery: profile.caughtFiery,
                  prankster: profile.caughtPrankster,
                  wealthy: profile.caughtWealthy,
                };
                const caught = caughtMap[kind];
                return (
                  <div
                    key={kind}
                    data-testid={`collection-card-${kind}`}
                    className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] p-2.5 flex flex-col items-center text-center"
                  >
                    <div className="w-full flex items-center justify-between text-[10px] font-mono-num text-[var(--color-muted)]">
                      <span>Sv. {unlockLevel}</span>
                      <span className="font-bold text-[var(--color-cream)]">
                        {formatScore(caught)}
                      </span>
                    </div>
                    <SwampGhostSprite kind={kind} className="w-12 h-12 my-1" />
                    <div className="text-xs font-bold text-[var(--color-light)] leading-tight">
                      {def.name}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Per-Difficulty High Scores */}
          <div>
            <h3 className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)] mb-2.5">
              Zorluğa Göre En Yüksek Skorlar
            </h3>
            <div className="space-y-1.5 font-mono-num text-xs sm:text-sm">
              {DIFFICULTY_ORDER.map((diffId) => {
                const prof = DIFFICULTY_PROFILES[diffId];
                const best = getBestScoreForDifficulty(profile, diffId);
                return (
                  <div
                    key={diffId}
                    className="flex items-center justify-between rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-3.5 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-sans font-bold text-[var(--color-light)]">
                        {prof.label}
                      </span>
                      <span className="text-[11px] text-[var(--color-cream)]">
                        {prof.shortTag}
                      </span>
                    </div>
                    <span className="font-bold text-[var(--color-cream)]">
                      {formatScore(best)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
