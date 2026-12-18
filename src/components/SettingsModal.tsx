import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Ghost,
  Music,
  RotateCcw,
  Settings,
  Smartphone,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  GAME_RESET_CONFIRM_MESSAGE,
  GAME_RESET_CONFIRM_TITLE,
} from '../game/gameReset';
import {
  type PlayerSettingsState,
  VISUAL_EFFECT_INTENSITY_META,
  type VisualEffectIntensity,
} from '../game/playerSystems';

export interface SettingsModalProps {
  open: boolean;
  settings: PlayerSettingsState;
  tutorialTipsEnabled: boolean;
  onUpdateSettings: (patch: Partial<PlayerSettingsState>) => void;
  onToggleTutorialTips: () => void;
  onTestSfx: () => void;
  onOpenTutorialGuide: () => void;
  onResetGame: () => void | Promise<void>;
  onClose: () => void;
}

const INTENSITY_ORDER: readonly VisualEffectIntensity[] = ['off', 'low', 'normal', 'high'];

export function SettingsModal({
  open,
  settings,
  tutorialTipsEnabled,
  onUpdateSettings,
  onToggleTutorialTips,
  onTestSfx,
  onOpenTutorialGuide,
  onResetGame,
  onClose,
}: SettingsModalProps) {
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const resetGuardRef = useRef(false);

  useEffect(() => {
    if (!open) {
      setResetConfirmOpen(false);
      setResetting(false);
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C120E]/82 p-1.5 sm:p-4 pointer-events-auto"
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
        className="flex w-full max-w-[min(100vw-0.75rem,520px)] max-h-[calc(100dvh-1rem)] flex-col overflow-hidden rounded-[26px] border-[3px] border-[#26180E] bg-[#F3E5C5] shadow-[0_14px_34px_rgba(0,0,0,0.68)]"
      >
        {/* Header */}
        <header className="shrink-0 border-b-[3px] border-[#26180E] bg-gradient-to-b from-[#6B4828] via-[#51341B] to-[#3B2411] px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#26180E] bg-[#7A5430] text-[#FDE08E]">
                <Settings className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2
                  id="settings-modal-title"
                  className="font-display text-lg sm:text-xl font-black text-[#FDE08E] truncate"
                >
                  OYUNCU AYARLARI
                </h2>
                <p className="text-[10px] sm:text-[11px] font-bold text-[#E6D4B2]">
                  Tüm tercihler cihazında kalıcı olarak kaydedilir
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="settings-close-btn"
              disabled={resetting}
              onClick={onClose}
              aria-label="Ayarları kapat"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#26180E] bg-[#7A5430] text-[#FFF7E2] hover:bg-[#8E643A] cursor-pointer disabled:opacity-50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Scrollable Settings Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3.5">
          {/* 1. Audio Section (Preserves existing game sounds & music untouched) */}
          <section className="rounded-2xl border-2 border-[#7C5A34] bg-[#FFF8E7] p-3.5 space-y-3.5">
            <h3 className="text-[11px] font-black uppercase tracking-[0.14em] text-[#6E5334]">
              Ses ve Atmosfer
            </h3>

            {/* Music Volume */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="setting-music-volume"
                  className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#26180E]"
                >
                  <Music className="h-4 w-4 text-[#1F5E3B]" aria-hidden="true" />
                  <span>Müzik Sesi</span>
                </label>
                <span
                  data-testid="setting-music-value"
                  className="font-mono-num text-xs font-black text-[#1F5E3B]"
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
                className="w-full accent-[#1F5E3B] cursor-pointer"
              />
            </div>

            {/* SFX Volume */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="setting-sfx-volume"
                  className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#26180E]"
                >
                  <Volume2 className="h-4 w-4 text-[#B45309]" aria-hidden="true" />
                  <span>Efekt Sesi</span>
                </label>
                <div className="flex items-center gap-2">
                  <span
                    data-testid="setting-sfx-value"
                    className="font-mono-num text-xs font-black text-[#B45309]"
                  >
                    %{settings.sfxVolume}
                  </span>
                  <button
                    type="button"
                    onClick={onTestSfx}
                    className="rounded-lg border border-[#7C5A34] bg-[#E8D5AE] px-2 py-0.5 text-[10px] font-extrabold text-[#26180E] hover:bg-[#FDE68A] cursor-pointer"
                  >
                    Test Et
                  </button>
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
                className="w-full accent-[#B45309] cursor-pointer"
              />
            </div>
          </section>

          {/* 2. Tactile & Display Settings */}
          <section className="rounded-2xl border-2 border-[#7C5A34] bg-[#FFF8E7] p-3.5 space-y-3">
            <h3 className="text-[11px] font-black uppercase tracking-[0.14em] text-[#6E5334]">
              Oynanış ve Görünüm
            </h3>

            {/* Vibration Toggle */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Smartphone className="h-4 w-4 text-[#5A4229] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold text-[#26180E]">
                    Titreşim
                  </div>
                  <p className="text-[11px] font-medium text-[#6E5334]">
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
                className={`min-w-[68px] min-h-[34px] shrink-0 rounded-xl border-2 px-2.5 text-xs font-black cursor-pointer transition-colors ${
                  settings.vibrationEnabled
                    ? 'border-[#14532D] bg-[#1F5E3B] text-white'
                    : 'border-[#7C5A34] bg-[#E8D5AE] text-[#5A4229]'
                }`}
              >
                {settings.vibrationEnabled ? 'Açık' : 'Kapalı'}
              </button>
            </div>

            {/* Helper Companion Display Toggle */}
            <div className="flex items-center justify-between gap-3 border-t border-[#E5D3B3] pt-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Ghost className="h-4 w-4 text-[#5A4229] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold text-[#26180E]">
                    Yardımcı Hayalet Gösterimi
                  </div>
                  <p className="text-[11px] font-medium text-[#6E5334]">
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
                className={`min-w-[68px] min-h-[34px] shrink-0 rounded-xl border-2 px-2.5 text-xs font-black cursor-pointer transition-colors ${
                  settings.showHelperCompanion
                    ? 'border-[#14532D] bg-[#1F5E3B] text-white'
                    : 'border-[#7C5A34] bg-[#E8D5AE] text-[#5A4229]'
                }`}
              >
                {settings.showHelperCompanion ? 'Açık' : 'Gizli'}
              </button>
            </div>

            {/* Visual Effect Intensity */}
            <div className="border-t border-[#E5D3B3] pt-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#26180E]">
                  <Sparkles className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                  <span>Görsel Efekt Yoğunluğu</span>
                </div>
                <span
                  data-testid="setting-intensity-label"
                  className="text-[11px] font-black text-[#B45309]"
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
                      className={`min-h-[36px] rounded-xl border-2 px-1.5 py-1 text-[11px] font-extrabold cursor-pointer transition-colors ${
                        active
                          ? 'border-[#26180E] bg-[#FACC15] text-[#26180E] shadow-[0_2px_0_#26180E]'
                          : 'border-[#C7AE82] bg-[#EFE1C0] text-[#5A4229] hover:bg-[#E8D5AE]'
                      }`}
                    >
                      {VISUAL_EFFECT_INTENSITY_META[level].label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] font-medium text-[#6E5334]">
                {intensityInfo.description}
              </p>
            </div>
          </section>

          {/* 3. Smart Tutorial Section */}
          <section className="rounded-2xl border-2 border-[#7C5A34] bg-[#FFF8E7] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] font-black uppercase tracking-[0.14em] text-[#6E5334]">
                Akıllı Öğretici
              </h3>
              <button
                type="button"
                role="switch"
                aria-checked={tutorialTipsEnabled}
                aria-label="İlk karşılaşma ipuçları"
                data-testid="setting-tutorial-tips-toggle"
                onClick={onToggleTutorialTips}
                className={`min-w-[68px] min-h-[30px] rounded-lg border-2 px-2 text-[11px] font-black cursor-pointer ${
                  tutorialTipsEnabled
                    ? 'border-[#14532D] bg-[#1F5E3B] text-white'
                    : 'border-[#7C5A34] bg-[#E8D5AE] text-[#5A4229]'
                }`}
              >
                {tutorialTipsEnabled ? 'Açık' : 'Kapalı'}
              </button>
            </div>
            <p className="text-[11px] font-medium text-[#6E5334] leading-snug">
              Yeni hayalet veya Boss ilk kez açıldığında dokunma alanlarını kapatmayan kısa bir ipucu gösterilir.
            </p>
            <button
              type="button"
              data-testid="settings-open-tutorial-guide-btn"
              onClick={onOpenTutorialGuide}
              className="w-full min-h-[42px] rounded-xl border-2 border-[#26180E] bg-[#E8D5AE] px-3.5 py-2 text-xs font-black text-[#26180E] hover:bg-[#FDE68A] cursor-pointer flex items-center justify-center gap-2"
            >
              <BookOpen className="h-4 w-4 text-[#1F5E3B]" aria-hidden="true" />
              <span>Hayalet Rehberini Aç (Tekrar Görüntüle)</span>
            </button>
          </section>

          {/* 4. Visually Separated Game Reset Section (Bottom of Settings) */}
          <div className="pt-2 border-t-2 border-dashed border-[#B89B70]">
            <section
              data-testid="settings-reset-section"
              className="rounded-2xl border-2 border-[#B91C1C]/65 bg-[#FEF2F2] p-3.5 space-y-2.5"
            >
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#991B1B]">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Oyun İlerlemesini Sıfırla</span>
              </div>
              <p className="text-[11px] font-semibold text-[#7F1D1D] leading-snug">
                Oyuna en baştan başlamak istersen tüm kayıtlı ilerlemeni temizleyebilirsin. Bu işlem geri alınamaz.
              </p>
              <button
                type="button"
                data-testid="settings-reset-game-btn"
                disabled={resetting}
                onClick={() => setResetConfirmOpen(true)}
                className="w-full min-h-[44px] rounded-xl border-2 border-[#7F1D1D] bg-[#DC2626] px-4 py-2 text-xs sm:text-sm font-black text-white shadow-[0_3px_0_#7F1D1D] hover:bg-[#B91C1C] active:translate-y-0.5 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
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
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/78 p-4 backdrop-blur-[2px]"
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
          <div className="w-full max-w-[420px] rounded-[24px] border-[3px] border-[#450A0A] bg-[#FFF8E7] p-5 shadow-[0_18px_40px_rgba(0,0,0,0.75)] space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[#7F1D1D] bg-[#FEE2E2] text-[#B91C1C]">
                <AlertTriangle className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3
                  id="reset-game-confirm-title"
                  className="font-display text-base sm:text-lg font-black text-[#7F1D1D] leading-snug"
                >
                  {GAME_RESET_CONFIRM_TITLE}
                </h3>
              </div>
            </div>

            <p
              id="reset-game-confirm-desc"
              data-testid="reset-game-confirm-message"
              className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 text-xs sm:text-[13px] font-semibold text-[#450A0A] leading-relaxed"
            >
              {GAME_RESET_CONFIRM_MESSAGE}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                data-testid="reset-game-cancel-btn"
                disabled={resetting}
                onClick={() => setResetConfirmOpen(false)}
                className="min-h-[44px] rounded-xl border-2 border-[#26180E] bg-[#E8D5AE] px-4 py-2 text-xs sm:text-sm font-black text-[#26180E] shadow-[0_3px_0_#5A4229] hover:bg-[#FDE68A] cursor-pointer disabled:opacity-50"
              >
                Vazgeç
              </button>
              <button
                type="button"
                data-testid="reset-game-confirm-btn"
                disabled={resetting}
                onClick={handleConfirmReset}
                className="min-h-[44px] rounded-xl border-2 border-[#450A0A] bg-[#DC2626] px-4 py-2 text-xs sm:text-sm font-black text-white shadow-[0_3px_0_#7F1D1D] hover:bg-[#B91C1C] cursor-pointer disabled:opacity-50"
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

