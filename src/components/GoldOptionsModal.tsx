import React, { useEffect } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  Coins,
  Gift,
  ShieldCheck,
  Sparkles,
  Trophy,
  Tv,
  X,
} from 'lucide-react';
import type { DailyLoginStatus } from '../game/goldEconomy';

export const REWARDED_AD_GOLD_BONUS = 15;

interface GoldOptionsModalProps {
  open: boolean;
  totalCoins: number;
  runCoins: number;
  pausedFromGameplay: boolean;
  rewardedAdAvailable: boolean;
  adBusy: boolean;
  adNotice: string | null;
  dailyLoginStatus?: DailyLoginStatus;
  onClaimDailyLogin?: () => void;
  onOpenDailyLoginCalendar?: () => void;
  onOpenParentalStore?: () => void;
  onWatchAdForGold: () => Promise<void>;
  onClose: () => void;
}

function formatCoins(value: number): string {
  return Math.max(0, Math.floor(value)).toLocaleString('tr-TR');
}

export function GoldOptionsModal({
  open,
  totalCoins,
  runCoins,
  pausedFromGameplay,
  rewardedAdAvailable,
  adBusy,
  adNotice,
  dailyLoginStatus,
  onClaimDailyLogin,
  onOpenDailyLoginCalendar,
  onOpenParentalStore,
  onWatchAdForGold,
  onClose,
}: GoldOptionsModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !adBusy) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, adBusy, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4 sm:p-5 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gold-options-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !adBusy) {
          onClose();
        }
      }}
    >
      <div
        data-testid="gold-options-modal"
        className="swamp-panel w-full max-w-[420px] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl p-5 sm:p-6 text-left"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] flex items-center justify-center shrink-0">
              <Coins className="w-5 h-5 text-[#FACC15]" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="gold-options-title"
                className="font-display text-xl sm:text-2xl font-bold text-[var(--color-light)] leading-tight"
              >
                Ortak Altın Cüzdanı
              </h2>
              <p className="text-[11px] sm:text-xs text-[var(--color-muted)] font-medium">
                {pausedFromGameplay
                  ? 'Oyun güvenle duraklatıldı'
                  : 'Tüm zorluklarda geçerli ortak altın bakiyen'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={adBusy}
            onClick={onClose}
            aria-label="Altın seçeneklerini kapat"
            className="swamp-icon-btn w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Live Balance Card */}
        <div className="mt-4 rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] px-4 py-3 flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-muted)]">
              Mevcut Altın Bakiyesi
            </div>
            <div
              data-testid="gold-modal-balance"
              className="mt-0.5 font-mono-num text-2xl sm:text-3xl font-bold text-[#FACC15] flex items-center gap-2"
            >
              <span>{formatCoins(totalCoins)}</span>
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-cream)]">
                Altın
              </span>
            </div>
          </div>

          {runCoins > 0 && (
            <div className="text-right font-mono-num">
              <div className="text-[10px] uppercase tracking-wider text-[var(--color-muted)]">
                Bu Turda
              </div>
              <div className="text-sm font-extrabold text-[#FACC15]">
                +{formatCoins(runCoins)}
              </div>
            </div>
          )}
        </div>

        {/* Daily Login Gold Reward */}
        {dailyLoginStatus && onClaimDailyLogin && (
          <div
            data-testid="daily-login-card"
            className="mt-4 rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--color-cream)] flex items-center gap-1.5">
                <CalendarCheck className="w-3.5 h-3.5 text-[#FACC15]" aria-hidden="true" />
                <span>Günlük Giriş Ödülü</span>
              </span>
              <span className="font-mono-num text-[11px] font-bold text-[#FACC15]">
                Gün {dailyLoginStatus.nextStreakDay}/7 · +{dailyLoginStatus.nextRewardGold} Altın
              </span>
            </div>

            {dailyLoginStatus.canClaimToday ? (
              <button
                type="button"
                data-testid="claim-daily-login-btn"
                onClick={onClaimDailyLogin}
                className="mt-2.5 swamp-btn-primary w-full min-h-[42px] px-4 py-2 rounded-xl font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Gift className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>+{dailyLoginStatus.nextRewardGold} Altın Al</span>
              </button>
            ) : (
              <div
                data-testid="daily-login-claimed-badge"
                className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[#86EFAC]"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Bugünün günlük giriş ödülü cüzdanına eklendi.</span>
              </div>
            )}

            {onOpenDailyLoginCalendar && (
              <button
                type="button"
                data-testid="gold-open-daily-calendar-btn"
                onClick={onOpenDailyLoginCalendar}
                className="mt-2 swamp-btn-secondary w-full min-h-[36px] px-3 py-1.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CalendarCheck className="w-3.5 h-3.5 text-[#FACC15]" aria-hidden="true" />
                <span>7 Günlük Ödül Takvimini Gör</span>
              </button>
            )}
          </div>
        )}

        {/* Honest In-Game Earning Methods */}
        <div className="mt-4 rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] p-3.5">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--color-cream)] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" aria-hidden="true" />
            <span>Altın Kazanma Kaynakları</span>
          </div>
          <ul className="mt-2.5 space-y-2 text-xs text-[var(--color-light)] leading-snug">
            <li className="flex items-start gap-2">
              <Coins className="w-3.5 h-3.5 text-[#FACC15] mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                <strong className="text-[var(--color-cream)]">Hayalet &amp; Bataklık Düşüşleri:</strong>{' '}
                Zengin Hayalet (<span className="font-mono-num font-bold text-[#FACC15]">1–4 Altın</span>) ve su yüzeyindeki altın paralar.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Trophy className="w-3.5 h-3.5 text-[var(--color-cream)] mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                <strong className="text-[var(--color-cream)]">Bölüm, Boss &amp; Kilometre Taşları:</strong>{' '}
                İlk geçiş, yıldız gelişimi, Level 5/10/15/20 kilometre taşları ve Boss zaferleri zorluğa göre orantılı altın kazandırır.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Gift className="w-3.5 h-3.5 text-[var(--color-cream)] mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                <strong className="text-[var(--color-cream)]">Günlük Giriş, Görevler &amp; Sandıklar:</strong>{' '}
                Tüm altınlar beş zorluk arasında ortak cüzdanında birikir.
              </span>
            </li>
          </ul>
        </div>

        {/* Real Rewarded Ad Option (Strictly Honored Only When Real Ad Provider Is Configured) */}
        <div className="mt-4 rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--color-cream)] flex items-center gap-1.5">
              <Tv className="w-3.5 h-3.5 text-[#FACC15]" aria-hidden="true" />
              <span>Ödüllü Reklam Bonusu</span>
            </span>
            <span className="font-mono-num text-[11px] font-bold text-[#FACC15]">
              +{REWARDED_AD_GOLD_BONUS} Altın
            </span>
          </div>

          {rewardedAdAvailable ? (
            <button
              type="button"
              disabled={adBusy}
              data-testid="gold-watch-ad-btn"
              onClick={() => void onWatchAdForGold()}
              className="mt-2.5 swamp-btn-primary w-full min-h-[44px] px-4 py-2 rounded-xl font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Tv className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {adBusy
                  ? 'Reklam Yükleniyor...'
                  : `Reklam İzle +${REWARDED_AD_GOLD_BONUS} Altın`}
              </span>
            </button>
          ) : (
            <p
              data-testid="gold-ad-unavailable-notice"
              className="mt-2 text-[11px] sm:text-xs text-[var(--color-light)] leading-relaxed"
            >
              Ödüllü reklam bu ortamda şu an aktif değil. Altınları oyun içi bölüm, Boss,
              günlük giriş ve hayalet ödüllerinden kazanabilirsin.
            </p>
          )}

          {adNotice && (
            <p
              data-testid="gold-modal-notice"
              className="mt-2 text-xs font-semibold text-[#FACC15]"
            >
              {adNotice}
            </p>
          )}
        </div>

        {/* Google Play Families Parental Gate — Clear Price Real-Money Store Disclosure */}
        {onOpenParentalStore && (
          <div className="mt-4 rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--color-cream)] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#86EFAC]" aria-hidden="true" />
                <span>Ebeveyn Onaylı Paketler</span>
              </span>
              <span className="text-[10px] font-bold text-[#86EFAC]">
                Çocuk Güvenli
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-[var(--color-muted)] leading-snug">
              Sabit fiyatlı ve şeffaf Google Play altın paketleri yalnızca ebeveyn doğrulamasıyla görüntülenir. Rastgele çekiliş yoktur.
            </p>
            <button
              type="button"
              data-testid="gold-open-parental-store-btn"
              onClick={onOpenParentalStore}
              className="mt-2.5 swamp-btn-secondary w-full min-h-[38px] px-3 py-1.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#86EFAC]" aria-hidden="true" />
              <span>Ebeveyn Doğrulaması ile Paketleri Gör</span>
            </button>
          </div>
        )}

        {/* Footer Close Action */}
        <div className="mt-5">
          <button
            type="button"
            disabled={adBusy}
            data-testid="gold-options-close-btn"
            onClick={onClose}
            className="swamp-btn-primary w-full min-h-[46px] px-5 py-2.5 rounded-xl font-bold text-sm sm:text-base cursor-pointer disabled:opacity-50"
          >
            {pausedFromGameplay ? 'Oyuna Dön' : 'Kapat'}
          </button>
        </div>
      </div>
    </div>
  );
}
