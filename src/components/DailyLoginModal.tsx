import React, { useEffect, useMemo, useState } from 'react';
import { CalendarCheck, Check, Clock, Gift, Lock, Sparkles, X } from 'lucide-react';
import type { GoldWalletState } from '../game/goldEconomy';
import {
  type ClaimEnhancedDailyLoginResult,
  getDailyLoginOverview,
} from '../game/playerSystems';
import { ShopGoldCoinIcon, ShopItemArt } from './ShopItemArt';

export interface DailyLoginModalProps {
  open: boolean;
  goldWallet: GoldWalletState;
  isAdminTest?: boolean;
  onClaimDailyLogin: () => ClaimEnhancedDailyLoginResult;
  onClose: () => void;
}

function formatCountdownToMidnight(): string {
  const now = new Date();
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0
  );
  const diffMs = Math.max(0, nextMidnight.getTime() - now.getTime());
  const totalMins = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${hours}sa ${String(mins).padStart(2, '0')}dk`;
}

export function DailyLoginModal({
  open,
  goldWallet,
  isAdminTest = false,
  onClaimDailyLogin,
  onClose,
}: DailyLoginModalProps) {
  const [claimFeedback, setClaimFeedback] = useState<ClaimEnhancedDailyLoginResult | null>(null);
  const [countdown, setCountdown] = useState(() => formatCountdownToMidnight());

  const overview = useMemo(() => getDailyLoginOverview(goldWallet), [goldWallet]);

  useEffect(() => {
    if (!open) {
      setClaimFeedback(null);
      return;
    }
    setCountdown(formatCountdownToMidnight());
    const intervalId = window.setInterval(() => {
      setCountdown(formatCountdownToMidnight());
    }, 30000);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const firstSixDays = overview.days.slice(0, 6);
  const daySeven = overview.days[6];

  const handleClaim = () => {
    const res = onClaimDailyLogin();
    setClaimFeedback(res);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C120E]/80 p-2.5 sm:p-4 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-login-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        data-testid="daily-login-modal"
        className="relative flex w-full max-w-[520px] max-h-[calc(100dvh-1.25rem)] flex-col overflow-hidden rounded-[26px] border-[3px] border-[#26180E] bg-[#F3E5C5] shadow-[0_14px_34px_rgba(0,0,0,0.65)]"
      >
        {/* Carved Wood Header */}
        <header className="shrink-0 border-b-[3px] border-[#26180E] bg-gradient-to-b from-[#6B4828] via-[#51341B] to-[#3B2411] px-3.5 py-3 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#26180E] bg-[#7A5430] text-[#FDE08E]">
                <CalendarCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2
                  id="daily-login-modal-title"
                  className="font-display text-lg sm:text-xl font-black tracking-wide text-[#FDE08E] truncate"
                >
                  GÜNLÜK GİRİŞ ÖDÜLLERİ
                </h2>
                <p className="text-[10px] sm:text-[11px] font-bold text-[#E6D4B2]">
                  Her gün giriş yap, dengeli altın ve 7. gün özel ödül kazan
                </p>
              </div>
            </div>

            <button
              type="button"
              data-testid="daily-login-close-btn"
              onClick={onClose}
              aria-label="Günlük giriş ekranını kapat"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#26180E] bg-[#7A5430] text-[#FFF7E2] hover:bg-[#8E643A] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3.5">
          {/* Streak & Reset Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#7C5A34] bg-[#E8D5AE] px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 font-bold text-[#2D1C0E]">
              <Sparkles className="h-4 w-4 text-[#B45309]" aria-hidden="true" />
              <span>
                Aktif Seri:{' '}
                <strong data-testid="daily-login-streak-label" className="font-mono-num text-[#1F5E3B]">
                  Gün {overview.canClaimToday ? overview.nextStreakDay : overview.currentStreakDay} / 7
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-1.5 font-mono-num text-[11px] font-bold text-[#5A4229]">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Yeni gün: {countdown}</span>
            </div>
          </div>

          {isAdminTest && (
            <div className="rounded-xl border-2 border-[#B45309] bg-[#FEF3C7] px-3 py-2 text-xs font-bold text-[#78350F]">
              Admin Test Modu aktif — gerçek günlük giriş ödülü alınamaz ve cüzdan etkilenmez.
            </div>
          )}

          {/* Claim Feedback Banner */}
          {claimFeedback && (
            <div
              data-testid="daily-login-feedback"
              role="status"
              className={`rounded-2xl border-2 px-3.5 py-3 flex items-center gap-3 ${
                claimFeedback.ok
                  ? 'border-[#1F5E3B] bg-[#DCFCE7] text-[#14532D]'
                  : 'border-[#B45309] bg-[#FEF3C7] text-[#78350F]'
              }`}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-current/25 bg-white/70">
                {claimFeedback.cosmeticAwarded ? (
                  <ShopItemArt itemId={claimFeedback.cosmeticAwarded.id} className="h-8 w-8" />
                ) : (
                  <Gift className="h-5 w-5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <div className="font-display text-sm sm:text-base font-black leading-tight">
                  {claimFeedback.headline}
                </div>
                <p className="mt-0.5 text-[11px] font-semibold opacity-90 leading-snug">
                  {claimFeedback.subtext}
                </p>
              </div>
            </div>
          )}

          {/* Days 1–6 Grid */}
          <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
            {firstSixDays.map((dayItem) => {
              const isToday = dayItem.status === 'available_today';
              const isClaimed = dayItem.status === 'claimed';
              return (
                <div
                  key={dayItem.day}
                  data-testid={`daily-login-day-${dayItem.day}`}
                  data-day-status={dayItem.status}
                  className={`relative rounded-2xl border-2 p-2.5 text-center transition-all ${
                    isToday
                      ? 'border-[#D97706] bg-[#FFFBEB] ring-2 ring-[#F59E0B]/40 shadow-[0_3px_0_#92400E]'
                      : isClaimed
                      ? 'border-[#1F5E3B]/70 bg-[#E6F4EA]'
                      : 'border-[#A78B63] bg-[#EFE1C0]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wide">
                    <span className={isToday ? 'text-[#B45309]' : 'text-[#5A4229]'}>
                      Gün {dayItem.day}
                    </span>
                    {isClaimed ? (
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#1F5E3B] text-white">
                        <Check className="h-2.5 w-2.5" aria-hidden="true" />
                      </span>
                    ) : !isToday ? (
                      <Lock className="h-3 w-3 text-[#8C7455]" aria-hidden="true" />
                    ) : null}
                  </div>

                  <div className="my-2 flex items-center justify-center">
                    <ShopGoldCoinIcon className="h-8 w-8" />
                  </div>

                  <div className="font-mono-num text-sm font-black text-[#26180E]">
                    +{dayItem.goldAmount}
                  </div>
                  <div className="text-[10px] font-bold text-[#6E5334]">Altın</div>
                </div>
              );
            })}
          </div>

          {/* Day 7 Weekly Special Card (Gold + Starter Cosmetic) */}
          {daySeven && (
            <div
              data-testid="daily-login-day-7"
              data-day-status={daySeven.status}
              className={`rounded-2xl border-2 p-3.5 flex items-center justify-between gap-3 ${
                daySeven.status === 'available_today'
                  ? 'border-[#D97706] bg-gradient-to-r from-[#FFFBEB] to-[#FEF3C7] ring-2 ring-[#F59E0B]/45 shadow-[0_4px_0_#92400E]'
                  : daySeven.status === 'claimed'
                  ? 'border-[#1F5E3B]/70 bg-[#E6F4EA]'
                  : 'border-[#7C5A34] bg-[#E8D5AE]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border-2 border-[#7C5A34] bg-[#FFF8E7] p-1">
                  {daySeven.cosmeticPreviewItem ? (
                    <ShopItemArt
                      itemId={daySeven.cosmeticPreviewItem.id}
                      className="h-full w-full"
                    />
                  ) : (
                    <ShopGoldCoinIcon className="h-10 w-10" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1 rounded-md bg-[#26180E] px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#FDE08E]">
                    <span>Gün 7 · Haftalık Büyük Ödül</span>
                  </div>
                  <div className="mt-1 font-display text-base font-black text-[#26180E] leading-tight">
                    +{daySeven.goldAmount} Altın{' '}
                    {daySeven.cosmeticBonusLabel && (
                      <span className="text-[#1F5E3B]">{daySeven.cosmeticBonusLabel}</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] font-semibold text-[#5A4229]">
                    Tüm zorluklarda ortak cüzdan ve envanterine kalıcı eklenir.
                  </p>
                </div>
              </div>

              {daySeven.status === 'claimed' && (
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1F5E3B] text-white">
                  <Check className="h-4 w-4" aria-hidden="true" />
                </span>
              )}
            </div>
          )}

          {/* Primary Claim / Status Button */}
          <div className="pt-1">
            {overview.canClaimToday ? (
              <button
                type="button"
                disabled={isAdminTest}
                data-testid="daily-login-claim-btn"
                onClick={handleClaim}
                className="w-full min-h-[48px] rounded-2xl border-[2.5px] border-[#26180E] bg-gradient-to-b from-[#FACC15] to-[#EAB308] px-5 py-2.5 font-display text-base font-black text-[#26180E] shadow-[0_4px_0_#26180E] transition active:translate-y-0.5 active:shadow-[0_2px_0_#26180E] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                <Gift className="h-5 w-5" aria-hidden="true" />
                <span>
                  Gün {overview.nextStreakDay} Ödülünü Al (+{overview.nextRewardGold} Altın
                  {overview.nextCosmeticReward ? ` + ${overview.nextCosmeticReward.name}` : ''})
                </span>
              </button>
            ) : (
              <div
                data-testid="daily-login-already-claimed"
                className="w-full rounded-2xl border-2 border-[#1F5E3B] bg-[#DCFCE7] px-4 py-3 text-center text-xs sm:text-sm font-extrabold text-[#14532D] flex items-center justify-center gap-2"
              >
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Bugünün giriş ödülü alındı · Yarın tekrar uğra!</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
