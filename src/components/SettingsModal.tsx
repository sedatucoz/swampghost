import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Gauge,
  Ghost,
  Music,
  RotateCcw,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { SwampButton, SwampIconButton } from './SwampButton';
import {
  ACTIVE_DIFFICULTY_ORDER,
  DIFFICULTY_PROFILES,
  type DifficultyId,
  normalizeActiveDifficultyId,
} from '../game/difficulty';
import {
  GAME_RESET_CONFIRM_MESSAGE,
  GAME_RESET_CONFIRM_TITLE,
} from '../game/gameReset';
import {
  PERFORMANCE_MODE_META,
  PERFORMANCE_MODE_ORDER,
  resolvePerformanceProfile,
} from '../game/performanceProfile';
import {
  type PlayerSettingsState,
  VISUAL_EFFECT_INTENSITY_META,
  type VisualEffectIntensity,
} from '../game/playerSystems';

export interface SettingsModalProps {
  open: boolean;
  settings: PlayerSettingsState;
  selectedDifficulty?: DifficultyId;
  inActiveLevel?: boolean;
  onSelectDifficulty?: (difficulty: DifficultyId) => void;
  isSignedIn?: boolean;
  accountDisplayName?: string;
  accountEmail?: string | null;
  authBusy?: boolean;
  onGoogleSignIn?: () => void | Promise<void>;
  canAccessAdmin?: boolean;
  adminPasscodeConfigured?: boolean;
  onOpenAdminPanel?: () => void;
  onVerifyAdminPasscode?: (passcode: string) => Promise<{ ok: boolean; error?: string }>;
  onUpdateSettings: (patch: Partial<PlayerSettingsState>) => void;
  onTestSfx: () => void;
  onResetGame: () => void | Promise<void>;
  onClose: () => void;
}

const INTENSITY_ORDER: readonly VisualEffectIntensity[] = ['off', 'low', 'normal', 'high'];

export function SettingsModal({
  open,
  settings,
  selectedDifficulty = 'normal',
  inActiveLevel = false,
  onSelectDifficulty,
  isSignedIn = false,
  accountDisplayName,
  accountEmail,
  authBusy = false,
  onGoogleSignIn,
  canAccessAdmin = false,
  adminPasscodeConfigured = false,
  onOpenAdminPanel,
  onVerifyAdminPasscode,
  onUpdateSettings,
  onTestSfx,
  onResetGame,
  onClose,
}: SettingsModalProps) {
  const activeDifficulty = normalizeActiveDifficultyId(selectedDifficulty);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [showAdminPasscodeForm, setShowAdminPasscodeForm] = useState(false);
  const [adminPasscodeInput, setAdminPasscodeInput] = useState('');
  const [adminPasscodeError, setAdminPasscodeError] = useState<string | null>(null);
  const [adminPasscodeBusy, setAdminPasscodeBusy] = useState(false);
  const resetGuardRef = useRef(false);

  useEffect(() => {
    if (!open) {
      setResetConfirmOpen(false);
      setResetting(false);
      setShowAdminPasscodeForm(false);
      setAdminPasscodeInput('');
      setAdminPasscodeError(null);
      setAdminPasscodeBusy(false);
      resetGuardRef.current = false;
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (resetGuardRef.current) return;
        if (resetConfirmOpen) {
          setResetConfirmOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, resetConfirmOpen, onClose]);

  if (!open) return null;

  const intensityInfo = VISUAL_EFFECT_INTENSITY_META[settings.visualEffectIntensity];
  const perfModeInfo = PERFORMANCE_MODE_META[settings.performanceMode];
  const resolvedPerfSpec = resolvePerformanceProfile(settings.performanceMode);

  const handleConfirmReset = async () => {
    if (resetGuardRef.current || resetting) return;
    resetGuardRef.current = true;
    setResetting(true);
    try {
      await onResetGame();
      setResetConfirmOpen(false);
    } finally {
      resetGuardRef.current = false;
      setResetting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060913]/84 backdrop-blur-[3px] p-2 sm:p-4 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !resetConfirmOpen && !resetting) {
          onClose();
        }
      }}
    >
      <div
        data-testid="settings-modal"
        className="swamp-theme-wood-frame relative flex w-full max-w-[min(100vw-1rem,500px)] max-h-[calc(100dvh-1.25rem)] flex-col overflow-hidden rounded-[26px] text-[#F5ECFF]"
      >
        {/* Header */}
        <header className="shrink-0 border-b-[2px] border-[#C8964C]/65 bg-gradient-to-b from-[#4F267D] via-[#37195A] to-[#24113D] px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,232,174,0.28)]">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#E5B55C] bg-gradient-to-b from-[#6B33A8] to-[#3B1766] text-[#FDE68A] shadow-[0_3px_10px_rgba(0,0,0,0.45)]">
                <Settings className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2
                  id="settings-modal-title"
                  className="font-display text-lg sm:text-xl font-black text-[#FDE68A] drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] truncate"
                >
                  OYUNCU AYARLARI
                </h2>
                <p className="text-[10.5px] sm:text-[11px] font-bold text-[#D9C7F5] truncate">
                  Tüm tercihler cihazında kalıcı olarak kaydedilir
                </p>
              </div>
            </div>
            <SwampIconButton
              variant="close"
              sizePx={38}
              data-testid="settings-close-btn"
              disabled={resetting}
              onClick={onClose}
              aria-label="Ayarları kapat"
            />
          </div>
        </header>

        {/* Scrollable Settings Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-4 space-y-3">
          {/* 0. Difficulty Selector (KOLAY / NORMAL / USTA) */}
          {onSelectDifficulty && (
            <section
              data-testid="settings-difficulty-section"
              className="rounded-2xl border-[1.5px] border-[#C8964C]/70 bg-gradient-to-b from-[#2B1B46]/94 to-[#1E1334]/98 p-3.5 space-y-2.5 shadow-[inset_0_1px_0_rgba(255,228,168,0.16)]"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-black uppercase tracking-[0.14em] text-[#FDE68A]">
                  Zorluk Seviyesi
                </h3>
                <span
                  data-testid="settings-active-difficulty-label"
                  className="text-[11px] font-black text-[#5EEAD4]"
                >
                  {DIFFICULTY_PROFILES[activeDifficulty].label}
                </span>
              </div>
              <div
                role="radiogroup"
                aria-label="Zorluk seviyesi"
                className="grid grid-cols-3 gap-2"
              >
                {ACTIVE_DIFFICULTY_ORDER.map((diffId) => {
                  const prof = DIFFICULTY_PROFILES[diffId];
                  const active = activeDifficulty === diffId;
                  return (
                    <button
                      key={diffId}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      data-testid={`settings-difficulty-${diffId}`}
                      onClick={() => onSelectDifficulty(diffId)}
                      className={`min-h-[40px] rounded-xl border-2 px-2 py-1.5 text-xs font-black tracking-wide cursor-pointer transition-all ${
                        active
                          ? 'border-[#FEF08A] bg-gradient-to-b from-[#FCD34D] via-[#DC9719] to-[#A4600A] text-[#281302] shadow-[0_0_12px_rgba(250,204,21,0.4)]'
                          : 'border-[#7E63A6]/65 bg-[#1B122C] text-[#D8CAEE] hover:bg-[#2A1C43]'
                      }`}
                    >
                      {prof.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] font-medium text-[#C8B9E6] leading-snug">
                {DIFFICULTY_PROFILES[activeDifficulty].description}
              </p>
              {inActiveLevel && (
                <p
                  data-testid="settings-difficulty-next-level-note"
                  className="rounded-lg border border-[#F59E0B]/45 bg-[#2A1A0B]/70 px-2.5 py-1.5 text-[10.5px] font-bold text-[#FDE68A]"
                >
                  Bölüm ortasında zorluk değişmez; seçtiğin zorluk bir sonraki bölümde aktif olur.
                </p>
              )}
            </section>
          )}

          {/* 1. Audio Section (Preserves existing game sounds & music untouched) */}
          <section className="rounded-2xl border-[1.5px] border-[#C8964C]/70 bg-gradient-to-b from-[#2B1B46]/94 to-[#1E1334]/98 p-3.5 space-y-3.5 shadow-[inset_0_1px_0_rgba(255,228,168,0.16)]">
            <h3 className="text-[11px] font-black uppercase tracking-[0.14em] text-[#FDE68A]">
              Ses ve Atmosfer
            </h3>

            {/* Music Volume */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="setting-music-volume"
                  className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#F8F3FF]"
                >
                  <Music className="h-4 w-4 text-[#5EEAD4]" aria-hidden="true" />
                  <span>Müzik Sesi</span>
                </label>
                <span
                  data-testid="setting-music-value"
                  className="font-mono-num text-xs font-black text-[#5EEAD4]"
                >
                  %{settings.musicVolume}
                </span>
              </div>
              <input
                id="setting-music-volume"
                data-testid="setting-music-slider"
                type="range"
                min={0}
                max={100}
                step={5}
                value={settings.musicVolume}
                onChange={(e) =>
                  onUpdateSettings({ musicVolume: Number(e.target.value) })
                }
                className="w-full accent-[#2DD4BF] cursor-pointer"
              />
            </div>

            {/* SFX Volume */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="setting-sfx-volume"
                  className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#F8F3FF]"
                >
                  <Volume2 className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
                  <span>Efekt Sesi</span>
                </label>
                <div className="flex items-center gap-2">
                  <span
                    data-testid="setting-sfx-value"
                    className="font-mono-num text-xs font-black text-[#FDE047]"
                  >
                    %{settings.sfxVolume}
                  </span>
                  <SwampButton
                    variant="mini"
                    onClick={onTestSfx}
                    className="!h-[28px] !min-w-[68px]"
                    textClassName="!px-2.5 !text-[10px]"
                  >
                    Test Et
                  </SwampButton>
                </div>
              </div>
              <input
                id="setting-sfx-volume"
                data-testid="setting-sfx-slider"
                type="range"
                min={0}
                max={100}
                step={5}
                value={settings.sfxVolume}
                onChange={(e) =>
                  onUpdateSettings({ sfxVolume: Number(e.target.value) })
                }
                className="w-full accent-[#F59E0B] cursor-pointer"
              />
            </div>
          </section>

          {/* 2. Tactile & Display Settings */}
          <section className="rounded-2xl border-[1.5px] border-[#C8964C]/70 bg-gradient-to-b from-[#2B1B46]/94 to-[#1E1334]/98 p-3.5 space-y-3 shadow-[inset_0_1px_0_rgba(255,228,168,0.16)]">
            <h3 className="text-[11px] font-black uppercase tracking-[0.14em] text-[#FDE68A]">
              Oynanış ve Görünüm
            </h3>

            {/* Vibration Toggle */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Smartphone className="h-4 w-4 text-[#C4B5FD] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold text-[#F8F3FF]">
                    Titreşim
                  </div>
                  <p className="text-[11px] font-medium text-[#C8B9E6]">
                    Hayalet yakalamada hafif dokunsal geri bildirim
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.vibrationEnabled}
                aria-label="Titreşim"
                data-testid="setting-vibration-toggle"
                onClick={() =>
                  onUpdateSettings({ vibrationEnabled: !settings.vibrationEnabled })
                }
                className={`min-w-[68px] min-h-[34px] shrink-0 rounded-xl border-2 px-2.5 text-xs font-black cursor-pointer transition-all ${
                  settings.vibrationEnabled
                    ? 'border-[#5EEAD4] bg-gradient-to-b from-[#14B8A6] to-[#0F766E] text-[#052623] shadow-[0_0_12px_rgba(45,212,191,0.35)]'
                    : 'border-[#7E63A6]/70 bg-[#1B122C] text-[#B9A7D6]'
                }`}
              >
                {settings.vibrationEnabled ? 'Açık' : 'Kapalı'}
              </button>
            </div>

            {/* Helper Companion Display Toggle */}
            <div className="flex items-center justify-between gap-3 border-t border-[#7C5AA8]/35 pt-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Ghost className="h-4 w-4 text-[#C4B5FD] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold text-[#F8F3FF]">
                    Yardımcı Hayalet Gösterimi
                  </div>
                  <p className="text-[11px] font-medium text-[#C8B9E6]">
                    Oyun ekranında aktif yardımcı kartını göster
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.showHelperCompanion}
                aria-label="Yardımcı Hayalet Gösterimi"
                data-testid="setting-helper-display-toggle"
                onClick={() =>
                  onUpdateSettings({
                    showHelperCompanion: !settings.showHelperCompanion,
                  })
                }
                className={`min-w-[68px] min-h-[34px] shrink-0 rounded-xl border-2 px-2.5 text-xs font-black cursor-pointer transition-all ${
                  settings.showHelperCompanion
                    ? 'border-[#5EEAD4] bg-gradient-to-b from-[#14B8A6] to-[#0F766E] text-[#052623] shadow-[0_0_12px_rgba(45,212,191,0.35)]'
                    : 'border-[#7E63A6]/70 bg-[#1B122C] text-[#B9A7D6]'
                }`}
              >
                {settings.showHelperCompanion ? 'Açık' : 'Gizli'}
              </button>
            </div>

            {/* Visual Effect Intensity */}
            <div className="border-t border-[#7C5AA8]/35 pt-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#F8F3FF]">
                  <Sparkles className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
                  <span>Görsel Efekt Yoğunluğu</span>
                </div>
                <span
                  data-testid="setting-intensity-label"
                  className="text-[11px] font-black text-[#FDE047]"
                >
                  {intensityInfo.label}
                </span>
              </div>
              <div
                role="radiogroup"
                aria-label="Görsel efekt yoğunluğu"
                className="grid grid-cols-4 gap-1.5"
              >
                {INTENSITY_ORDER.map((level) => {
                  const active = settings.visualEffectIntensity === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      data-testid={`setting-intensity-${level}`}
                      onClick={() =>
                        onUpdateSettings({ visualEffectIntensity: level })
                      }
                      className={`min-h-[36px] rounded-xl border-2 px-1.5 py-1 text-[11px] font-extrabold cursor-pointer transition-all ${
                        active
                          ? 'border-[#FEF08A] bg-gradient-to-b from-[#FCD34D] via-[#DC9719] to-[#A4600A] text-[#281302] shadow-[0_0_12px_rgba(250,204,21,0.4)]'
                          : 'border-[#7E63A6]/65 bg-[#1B122C] text-[#D8CAEE] hover:bg-[#2A1C43]'
                      }`}
                    >
                      {VISUAL_EFFECT_INTENSITY_META[level].label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] font-medium text-[#C8B9E6]">
                {intensityInfo.description}
              </p>
            </div>

            {/* Performance Profile Selector (Otomatik / Yüksek Performans / Dengeli / Tasarruflu) */}
            <div
              data-testid="settings-performance-section"
              className="border-t border-[#7C5AA8]/35 pt-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#F8F3FF]">
                  <Gauge className="h-4 w-4 text-[#5EEAD4]" aria-hidden="true" />
                  <span>Performans Profili</span>
                </div>
                <span
                  data-testid="setting-performance-label"
                  className="text-[11px] font-black text-[#5EEAD4]"
                >
                  {settings.performanceMode === 'auto'
                    ? `${perfModeInfo.label} (${resolvedPerfSpec.label})`
                    : perfModeInfo.label}
                </span>
              </div>
              <div
                role="radiogroup"
                aria-label="Performans profili"
                className="grid grid-cols-2 gap-1.5"
              >
                {PERFORMANCE_MODE_ORDER.map((mode) => {
                  const active = settings.performanceMode === mode;
                  const meta = PERFORMANCE_MODE_META[mode];
                  return (
                    <button
                      key={mode}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      data-testid={`setting-performance-${mode}`}
                      onClick={() => onUpdateSettings({ performanceMode: mode })}
                      className={`min-h-[38px] rounded-xl border-2 px-2 py-1 text-[11px] font-extrabold cursor-pointer transition-all ${
                        active
                          ? 'border-[#FEF08A] bg-gradient-to-b from-[#FCD34D] via-[#DC9719] to-[#A4600A] text-[#281302] shadow-[0_0_12px_rgba(250,204,21,0.4)]'
                          : 'border-[#7E63A6]/65 bg-[#1B122C] text-[#D8CAEE] hover:bg-[#2A1C43]'
                      }`}
                    >
                      {meta.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] font-medium text-[#C8B9E6]">
                {perfModeInfo.description.replace(/\.$/, '')}. Değişiklik anında uygulanır; oynanış hızı, skor ve zorluk dengesi değişmez.
              </p>
            </div>
          </section>

          {/* 3. Google Account Connection Section */}
          <section
            data-testid="settings-google-connect-section"
            className="rounded-2xl border-[1.5px] border-[#C8964C]/70 bg-gradient-to-b from-[#2B1B46]/94 to-[#1E1334]/98 p-3.5 space-y-2.5 shadow-[inset_0_1px_0_rgba(255,228,168,0.16)]"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] font-black uppercase tracking-[0.14em] text-[#FDE68A]">
                Google ile Bağlan
              </h3>
              <span
                data-testid="settings-google-status"
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-black ${
                  isSignedIn
                    ? 'border-[#5EEAD4]/60 bg-[#0D332D] text-[#5EEAD4]'
                    : 'border-[#C8964C]/50 bg-[#1B122C] text-[#D9C7F5]'
                }`}
              >
                {isSignedIn ? (
                  <>
                    <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Bağlı</span>
                  </>
                ) : (
                  'Misafir'
                )}
              </span>
            </div>

            {isSignedIn ? (
              <div className="rounded-xl border border-[#5EEAD4]/35 bg-[#10262A]/85 px-3 py-2.5 space-y-0.5">
                <div className="text-xs font-extrabold text-[#ECFDF5] truncate">
                  {accountDisplayName || 'Google Hesabı'}
                </div>
                {accountEmail && (
                  <div className="text-[11px] font-medium text-[#99F6E4]/85 truncate">
                    {accountEmail}
                  </div>
                )}
                <p className="pt-1 text-[10.5px] font-medium text-[#CBE7E2] leading-snug">
                  Hesabın bağlı. Skorların ve liderlik tablosu kayıtların senkronize edilir.
                </p>
              </div>
            ) : (
              <>
                <p className="text-[11px] font-medium text-[#C8B9E6] leading-snug">
                  Google hesabınla bağlanarak skorlarını, liderlik tablosunu ve oyuncu kaydını güvenceye al.
                </p>
                <SwampButton
                  variant="medium"
                  data-testid="settings-google-signin-btn"
                  disabled={authBusy || !onGoogleSignIn}
                  onClick={() => {
                    void onGoogleSignIn?.();
                  }}
                  className="w-full !h-[46px]"
                  textClassName="!text-[12.5px] !normal-case"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  <span>{authBusy ? 'Bağlanıyor...' : 'Google ile Bağlan'}</span>
                </SwampButton>
              </>
            )}
          </section>

          {/* Authorized-Only Admin Test Panel Access (Completely invisible to normal players) */}
          {canAccessAdmin && onOpenAdminPanel && (
            <section
              data-testid="settings-admin-section"
              className="rounded-2xl border-[1.5px] border-[#F59E0B]/75 bg-gradient-to-b from-[#3A1E4E]/95 to-[#221036]/98 p-3.5 space-y-2 shadow-[inset_0_1px_0_rgba(254,240,138,0.2)]"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.14em] text-[#FDE68A]">
                  <ShieldCheck className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
                  <span>Yetkili Yönetici Paneli</span>
                </h3>
                <span className="rounded-md border border-[#F59E0B]/50 bg-[#2C1408]/80 px-1.5 py-0.5 text-[9.5px] font-black text-[#FDE68A]">
                  İZOLE TEST
                </span>
              </div>
              <p className="text-[11px] font-medium text-[#D8C7F4] leading-snug">
                Oyuncu kayıtlarına, altına veya zorluk ilerlemesine dokunmadan izole test araçlarını aç.
              </p>
              <button
                type="button"
                data-testid="settings-open-admin-panel-btn"
                onClick={() => {
                  onClose();
                  onOpenAdminPanel();
                }}
                className="w-full min-h-[42px] rounded-xl border-2 border-[#FEF08A]/75 bg-gradient-to-b from-[#F59E0B] via-[#D97706] to-[#92400E] px-4 py-2 text-xs sm:text-sm font-black text-[#261103] shadow-[0_3px_0_#451A03] hover:brightness-110 active:translate-y-0.5 cursor-pointer flex items-center justify-center gap-2"
              >
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Admin Test Panelini Aç</span>
              </button>
            </section>
          )}

          {!canAccessAdmin && adminPasscodeConfigured && onVerifyAdminPasscode && (
            <section className="rounded-2xl border border-[#7E63A6]/45 bg-[#1A102D]/80 p-3 space-y-2">
              {!showAdminPasscodeForm ? (
                <button
                  type="button"
                  data-testid="settings-admin-passcode-toggle"
                  onClick={() => setShowAdminPasscodeForm(true)}
                  className="text-[11px] font-bold text-[#B9A7D6] hover:text-[#FDE68A] underline-offset-2 hover:underline cursor-pointer"
                >
                  Yönetici Erişimi Doğrula
                </button>
              ) : (
                <form
                  className="flex flex-col gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!adminPasscodeInput.trim() || adminPasscodeBusy) return;
                    setAdminPasscodeBusy(true);
                    setAdminPasscodeError(null);
                    try {
                      const res = await onVerifyAdminPasscode(adminPasscodeInput.trim());
                      if (res.ok) {
                        setShowAdminPasscodeForm(false);
                        setAdminPasscodeInput('');
                        onClose();
                        onOpenAdminPanel?.();
                      } else {
                        setAdminPasscodeError(res.error ?? 'Geçersiz yönetici kodu.');
                      }
                    } finally {
                      setAdminPasscodeBusy(false);
                    }
                  }}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      value={adminPasscodeInput}
                      onChange={(e) => setAdminPasscodeInput(e.target.value)}
                      placeholder="Yönetici kodu"
                      aria-label="Yönetici kodu"
                      className="flex-1 min-w-0 rounded-lg border border-[#C8964C]/60 bg-[#120A22] px-2.5 py-1.5 text-xs font-bold text-[#F5ECFF] outline-none focus:border-[#FDE047]"
                    />
                    <button
                      type="submit"
                      disabled={adminPasscodeBusy}
                      className="rounded-lg border border-[#FDE047]/70 bg-[#5B21B6] px-3 py-1.5 text-xs font-black text-[#FEF08A] cursor-pointer disabled:opacity-50"
                    >
                      {adminPasscodeBusy ? '...' : 'Doğrula'}
                    </button>
                  </div>
                  {adminPasscodeError && (
                    <p className="text-[10.5px] font-bold text-[#FCA5A5]">{adminPasscodeError}</p>
                  )}
                </form>
              )}
            </section>
          )}

          {/* 4. Visually Separated Game Reset Section (Bottom of Settings) */}
          <div className="pt-2 border-t border-dashed border-[#C8964C]/40">
            <section
              data-testid="settings-reset-section"
              className="rounded-2xl border-2 border-[#EF4444]/65 bg-gradient-to-b from-[#3A141C]/95 to-[#240B11]/98 p-3.5 space-y-2.5"
            >
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#FCA5A5]">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Oyun İlerlemesini Sıfırla</span>
              </div>
              <p className="text-[11px] font-semibold text-[#FECACA]/90 leading-snug">
                Oyuna en baştan başlamak istersen tüm kayıtlı ilerlemeni temizleyebilirsin. Bu işlem geri alınamaz.
              </p>
              <button
                type="button"
                data-testid="settings-reset-game-btn"
                disabled={resetting}
                onClick={() => setResetConfirmOpen(true)}
                className="w-full min-h-[44px] rounded-xl border-2 border-[#FCA5A5]/65 bg-gradient-to-b from-[#EF4444] via-[#DC2626] to-[#991B1B] px-4 py-2 text-xs sm:text-sm font-black text-white shadow-[0_4px_0_#5B0F0F] hover:brightness-110 active:translate-y-0.5 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Oyunu Sıfırla</span>
              </button>
            </section>
          </div>
        </div>
      </div>

      {/* Mandatory Reset Confirmation Modal */}
      {resetConfirmOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/82 p-4 backdrop-blur-[3px]"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="reset-game-confirm-title"
          aria-describedby="reset-game-confirm-desc"
          data-testid="reset-game-confirm-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget && !resetting) {
              setResetConfirmOpen(false);
            }
          }}
        >
          <div className="swamp-theme-wood-frame w-full max-w-[420px] rounded-[24px] p-5 space-y-4 text-[#F8F3FF]">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[#FCA5A5]/70 bg-[#5B131E] text-[#FCA5A5]">
                <AlertTriangle className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3
                  id="reset-game-confirm-title"
                  className="font-display text-base sm:text-lg font-black text-[#FDE68A] leading-snug"
                >
                  {GAME_RESET_CONFIRM_TITLE}
                </h3>
              </div>
            </div>

            <p
              id="reset-game-confirm-desc"
              data-testid="reset-game-confirm-message"
              className="rounded-xl border border-[#EF4444]/55 bg-[#2F1018]/92 p-3 text-xs sm:text-[13px] font-semibold text-[#FECACA] leading-relaxed"
            >
              {GAME_RESET_CONFIRM_MESSAGE}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <SwampButton
                variant="cancel"
                data-testid="reset-game-cancel-btn"
                disabled={resetting}
                onClick={() => setResetConfirmOpen(false)}
                className="w-full !min-w-0 !h-[46px]"
                textClassName="!text-[12.5px] sm:!text-[13.5px]"
              >
                Vazgeç
              </SwampButton>
              <button
                type="button"
                data-testid="reset-game-confirm-btn"
                disabled={resetting}
                onClick={handleConfirmReset}
                className="min-h-[44px] rounded-xl border-2 border-[#FCA5A5]/70 bg-gradient-to-b from-[#EF4444] via-[#DC2626] to-[#991B1B] px-4 py-2 text-xs sm:text-sm font-black text-white shadow-[0_3px_0_#5B0F0F] hover:brightness-110 cursor-pointer disabled:opacity-50"
              >
                {resetting ? 'Sıfırlanıyor...' : 'Evet, Oyunu Sıfırla'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

