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
import { SwampOrnateCard, SwampOrnateModalShell } from './SwampOrnateModalShell';

export const REWARDED_AD_GOLD_BONUS = 8;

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

function GoldCoinsStackGraphic({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const cls = size === 'sm' ? 'w-11 h-8' : 'w-14 h-11';
  return (
    <svg viewBox="0 0 72 54" className={`${cls} shrink-0 drop-shadow-[0_4px_8px_rgba(0,0,0,0.5)]`} aria-hidden="true">
      <defs>
        <linearGradient id="gw-coin-face" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF7BE" />
          <stop offset="48%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id="gw-coin-edge" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#78350F" />
        </linearGradient>
      </defs>
      {/* Back stack */}
      <ellipse cx="40" cy="39" rx="14" ry="5.5" fill="url(#gw-coin-edge)" stroke="#451A03" strokeWidth="1.6" />
      <ellipse cx="40" cy="35" rx="14" ry="5.5" fill="url(#gw-coin-face)" stroke="#451A03" strokeWidth="1.6" />
      <ellipse cx="40" cy="31" rx="14" ry="5.5" fill="url(#gw-coin-edge)" stroke="#451A03" strokeWidth="1.6" />
      <ellipse cx="40" cy="27" rx="14" ry="5.5" fill="url(#gw-coin-face)" stroke="#451A03" strokeWidth="1.6" />
      <ellipse cx="40" cy="23" rx="14" ry="5.5" fill="url(#gw-coin-edge)" stroke="#451A03" strokeWidth="1.6" />
      <ellipse cx="40" cy="19" rx="14" ry="5.5" fill="url(#gw-coin-face)" stroke="#451A03" strokeWidth="1.6" />
      <ellipse cx="40" cy="15" rx="14" ry="5.5" fill="url(#gw-coin-face)" stroke="#451A03" strokeWidth="1.6" />
      {/* Left foreground stack */}
      <ellipse cx="22" cy="43" rx="13" ry="5" fill="url(#gw-coin-edge)" stroke="#451A03" strokeWidth="1.6" />
      <ellipse cx="22" cy="39" rx="13" ry="5" fill="url(#gw-coin-face)" stroke="#451A03" strokeWidth="1.6" />
      <ellipse cx="22" cy="35" rx="13" ry="5" fill="url(#gw-coin-edge)" stroke="#451A03" strokeWidth="1.6" />
      <ellipse cx="22" cy="31" rx="13" ry="5" fill="url(#gw-coin-face)" stroke="#451A03" strokeWidth="1.6" />
      {/* Front right coin */}
      <ellipse cx="52" cy="44" rx="11.5" ry="4.6" fill="url(#gw-coin-edge)" stroke="#451A03" strokeWidth="1.6" />
      <ellipse cx="52" cy="40.5" rx="11.5" ry="4.6" fill="url(#gw-coin-face)" stroke="#451A03" strokeWidth="1.6" />
      {/* Sparkles */}
      <circle cx="14" cy="17" r="2.2" fill="#FEF08A" />
      <circle cx="58" cy="15" r="1.8" fill="#FEF9C3" />
    </svg>
  );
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
    <SwampOrnateModalShell
      ariaLabelledBy="gold-options-title"
      testId="gold-options-modal"
      zIndexClass="z-40"
      maxWidthClass="max-w-[min(95vw,456px)]"
      onBackdropClick={!adBusy ? onClose : undefined}
      topRightControls={
        <button
          type="button"
          disabled={adBusy}
          data-testid="gold-options-close-x-btn"
          onClick={onClose}
          aria-label="Altın cüzdanını kapat"
          className="w-9 h-9 rounded-full border-2 border-[#e5b55c] bg-gradient-to-b from-[#7a35be] via-[#592194] to-[#3a1368] text-[#fff6d6] shadow-[0_3px_10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,232,163,0.42)] flex items-center justify-center cursor-pointer disabled:opacity-50"
        >
          <X className="w-4 h-4 stroke-[2.8]" aria-hidden="true" />
        </button>
      }
      ribbonTitle="ORTAK ALTIN CÜZDANI"
      ribbonSubtitle={
        pausedFromGameplay
          ? 'Oyun güvenle duraklatıldı · Tüm zorluklarda ortak bakiye'
          : 'Tüm zorluklarda geçerli ortak altın bakiyen'
      }
      bottomFooter={
        <button
          type="button"
          disabled={adBusy}
          data-testid="gold-options-close-btn"
          onClick={onClose}
          className="relative w-full max-w-[220px] min-h-[42px] rounded-xl border-2 border-[#fde68a] bg-gradient-to-b from-[#fcd34d] via-[#eab308] to-[#b45309] px-6 py-1.5 font-display text-[16px] font-black tracking-wide text-[#2c1303] shadow-[0_0_18px_rgba(250,204,21,0.42),0_4px_12px_rgba(0,0,0,0.5),inset_0_1.5px_0_rgba(255,253,230,0.75)] cursor-pointer disabled:opacity-50"
        >
          {pausedFromGameplay ? 'Oyuna Dön' : 'Kapat'}
        </button>
      }
    >
      {/* 1. MEVCUT ALTIN BAKİYESİ */}
      <SwampOrnateCard className="px-3 py-2">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <GoldCoinsStackGraphic size="sm" />
            <div className="min-w-0">
              <div className="text-[10px] font-black uppercase tracking-[0.09em] text-[#e6d7fb]">
                MEVCUT ALTIN BAKİYESİ
              </div>
              <div
                data-testid="gold-modal-balance"
                className="mt-0.5 font-display text-[22px] sm:text-[25px] font-black leading-none text-[#fde047] drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)] flex items-baseline gap-1.5 tabular-nums"
              >
                <span>{formatCoins(totalCoins)}</span>
                <span className="text-[14px] sm:text-[16px] tracking-wide text-[#fef08a]">
                  ALTIN
                </span>
              </div>
            </div>
          </div>

          {runCoins > 0 && (
            <div className="text-right font-mono-num shrink-0 rounded-lg border border-[#c8964c]/45 bg-[#1a102b]/80 px-2 py-0.5">
              <div className="text-[9px] uppercase tracking-wider text-[#d4c2ee]">
                Bu Turda
              </div>
              <div className="text-[12.5px] font-black text-[#fde047]">
                +{formatCoins(runCoins)}
              </div>
            </div>
          )}
        </div>
      </SwampOrnateCard>

      {/* 2. GÜNLÜK GİRİŞ ÖDÜLÜ */}
      {dailyLoginStatus && onClaimDailyLogin && (
        <SwampOrnateCard testId="daily-login-card" className="px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-[#fff6d6] flex items-center gap-1.5">
              <CalendarCheck className="w-3.5 h-3.5 text-[#facc15] shrink-0" aria-hidden="true" />
              <span>GÜNLÜK GİRİŞ ÖDÜLÜ</span>
            </span>
            <span className="font-mono-num text-[10.5px] font-extrabold text-[#fde047] whitespace-nowrap">
              Gün {dailyLoginStatus.nextStreakDay}/7 · +{dailyLoginStatus.nextRewardGold} Altın
            </span>
          </div>

          {dailyLoginStatus.canClaimToday ? (
            <button
              type="button"
              data-testid="claim-daily-login-btn"
              onClick={onClaimDailyLogin}
              className="mt-1.5 w-full min-h-[36px] rounded-xl border-2 border-[#fde68a] bg-gradient-to-b from-[#fcd34d] via-[#eab308] to-[#b45309] px-3 py-1.5 font-display text-[13px] font-black text-[#2c1303] shadow-[0_3px_10px_rgba(0,0,0,0.42)] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Gift className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>+{dailyLoginStatus.nextRewardGold} Altın Al</span>
            </button>
          ) : (
            <div
              data-testid="daily-login-claimed-badge"
              className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#86efac]"
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#4ade80]" aria-hidden="true" />
              <span>Bugünün günlük giriş ödülü cüzdanına eklendi.</span>
            </div>
          )}

          {onOpenDailyLoginCalendar && (
            <button
              type="button"
              data-testid="gold-open-daily-calendar-btn"
              onClick={onOpenDailyLoginCalendar}
              className="mt-1.5 w-full min-h-[34px] rounded-xl border border-[#c8964c]/85 bg-gradient-to-b from-[#453159] via-[#342347] to-[#261836] px-3 py-1 font-bold text-[11.5px] text-[#fff6d6] shadow-[inset_0_1px_0_rgba(255,228,168,0.22)] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <CalendarCheck className="w-3.5 h-3.5 text-[#facc15] shrink-0" aria-hidden="true" />
              <span>7 Günlük Ödül Takvimini Gör</span>
            </button>
          )}
        </SwampOrnateCard>
      )}

      {/* 3. ALTIN KAZANMA KAYNAKLARI */}
      <SwampOrnateCard className="px-3 py-2">
        <div className="text-[11px] font-black uppercase tracking-wider text-[#fff6d6] flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#facc15] shrink-0" aria-hidden="true" />
          <span>ALTIN KAZANMA KAYNAKLARI</span>
        </div>
        <ul className="mt-1.5 space-y-1.5 text-[10.8px] text-[#ebe2fb] leading-[1.35]">
          <li className="flex items-start gap-2">
            <Coins className="w-3.5 h-3.5 text-[#facc15] mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              <strong className="text-[#fff6d6]">Hayalet &amp; Bataklık Düşüşleri:</strong>{' '}
              Zengin Hayalet (<span className="font-mono-num font-extrabold text-[#fde047]">1–4 Altın</span>) ve su yüzeyindeki altın paralar.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <Trophy className="w-3.5 h-3.5 text-[#fde68a] mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              <strong className="text-[#fff6d6]">Bölüm, Boss &amp; Kilometre Taşları:</strong>{' '}
              İlk geçiş, yıldız gelişimi, Level 5/10/15/20 kilometre taşları ve Boss zaferleri zorluğa göre orantılı altın kazandırır.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <Gift className="w-3.5 h-3.5 text-[#fde68a] mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              <strong className="text-[#fff6d6]">Günlük Giriş, Görevler &amp; Sandıklar:</strong>{' '}
              Tüm altınlar beş zorluk arasında ortak cüzdanında birikir.
            </span>
          </li>
        </ul>
      </SwampOrnateCard>

      {/* 4. ÖDÜLLÜ REKLAM BONUSU */}
      <SwampOrnateCard className="px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-black uppercase tracking-wider text-[#fff6d6] flex items-center gap-1.5">
            <Tv className="w-3.5 h-3.5 text-[#facc15] shrink-0" aria-hidden="true" />
            <span>ÖDÜLLÜ REKLAM BONUSU</span>
          </span>
          <span className="font-mono-num text-[11px] font-extrabold text-[#fde047] whitespace-nowrap">
            +{REWARDED_AD_GOLD_BONUS} Altın
          </span>
        </div>

        {rewardedAdAvailable ? (
          <button
            type="button"
            disabled={adBusy}
            data-testid="gold-watch-ad-btn"
            onClick={() => void onWatchAdForGold()}
            className="mt-1.5 w-full min-h-[36px] rounded-xl border-2 border-[#fde68a] bg-gradient-to-b from-[#fcd34d] via-[#eab308] to-[#b45309] px-3 py-1.5 font-display text-[13px] font-black text-[#2c1303] shadow-[0_3px_10px_rgba(0,0,0,0.42)] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Tv className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {adBusy ? 'Reklam Yükleniyor...' : `Reklam İzle +${REWARDED_AD_GOLD_BONUS} Altın`}
            </span>
          </button>
        ) : (
          <p
            data-testid="gold-ad-unavailable-notice"
            className="mt-1 text-[10.8px] text-[#e5daf8] leading-[1.35]"
          >
            Ödüllü reklam bu ortamda şu an aktif değil. Altınları oyun içi bölüm, Boss,
            günlük giriş ve hayalet ödüllerinden kazanabilirsin.
          </p>
        )}

        {adNotice && (
          <p
            data-testid="gold-modal-notice"
            className="mt-1.5 text-[11px] font-bold text-[#fde047]"
          >
            {adNotice}
          </p>
        )}
      </SwampOrnateCard>

      {/* 5. GOOGLE PLAY ALTIN PAKETLERİ */}
      {onOpenParentalStore && (
        <SwampOrnateCard className="px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-[#fff6d6] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#86efac] shrink-0" aria-hidden="true" />
              <span>GOOGLE PLAY ALTIN PAKETLERİ</span>
            </span>
            <span className="text-[10px] font-extrabold text-[#86efac] whitespace-nowrap">
              Sabit Fiyatlı
            </span>
          </div>
          <p className="mt-1 text-[10.8px] text-[#e5daf8] leading-[1.35]">
            Sabit fiyatlı ve şeffaf Google Play altın paketlerini doğrudan görüntüleyebilirsin.
            Rastgele çekiliş yoktur.
          </p>
          <button
            type="button"
            data-testid="gold-open-parental-store-btn"
            onClick={onOpenParentalStore}
            className="mt-1.5 w-full min-h-[34px] rounded-xl border border-[#c8964c]/85 bg-gradient-to-b from-[#453159] via-[#342347] to-[#261836] px-3 py-1 font-bold text-[11.5px] text-[#fff6d6] shadow-[inset_0_1px_0_rgba(255,228,168,0.22)] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#86efac] shrink-0" aria-hidden="true" />
            <span>Google Play Altın Paketlerini Gör</span>
          </button>
        </SwampOrnateCard>
      )}
    </SwampOrnateModalShell>
  );
}
