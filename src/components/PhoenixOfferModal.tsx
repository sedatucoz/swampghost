import React, { useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldAlert, Star, X } from 'lucide-react';
import {
  GOOGLE_PLAY_PHOENIX_PACK,
  type GooglePlayPhoenixStoreProduct,
} from '../game/googlePlayBilling';
import {
  PHOENIX_BONUS_DIAMONDS_AMOUNT,
  PHOENIX_BONUS_EACH_ABILITY_COUNT,
  PHOENIX_BONUS_GOLD_AMOUNT,
} from '../game/helperCompanion';
import { PhoenixGhostArt } from './PhoenixGhostArt';
import { ShopGoldCoinIcon } from './ShopItemArt';

export interface PhoenixOfferModalProps {
  open: boolean;
  onClose: () => void;
  phoenixStoreProduct: GooglePlayPhoenixStoreProduct;
  isAndroidPlayRuntime: boolean;
  serverVerificationConfigured: boolean;
  billingBusy: boolean;
  statusMessage?: { readonly tone: 'info' | 'warn' | 'success'; readonly text: string } | null;
  onPurchase: () => void;
  onRestorePurchases: () => void;
  onEquipPhoenix?: () => void;
  isPhoenixEquipped?: boolean;
  adminSandboxFreeBuy?: boolean;
}

/**
 * Premium Legendary Phoenix Ghost purchase offer card shown on World Map entry.
 * Styled to match the user's ornate golden-ruby reference card:
 * - Top scrolled golden ribbon: "EFSANEVİ ANKA HAYALETİ"
 * - "EFSANEVİ" ribbon + 3 glowing stars
 * - Framed Phoenix Ghost artwork with ember glow
 * - Parchment strip: "Otomatik Dokunuş • 3 Saniyede Bir Dokunuş"
 * - Golden CTA button: localized Google Play price (or configurable ₺19,99 default) • SATIN AL
 * - "+250 Altın Hediye" badge
 *
 * Strictly enforces real Google Play Billing + server verification (zero fake purchases).
 */
export function PhoenixOfferModal({
  open,
  onClose,
  phoenixStoreProduct,
  isAndroidPlayRuntime,
  serverVerificationConfigured,
  billingBusy,
  statusMessage,
  onPurchase,
  onRestorePurchases,
  onEquipPhoenix,
  isPhoenixEquipped = false,
  adminSandboxFreeBuy = false,
}: PhoenixOfferModalProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!open) return null;

  const isOwned = phoenixStoreProduct.owned;
  const priceLabel = adminSandboxFreeBuy ? 'ÜCRETSİZ (ADMİN)' : phoenixStoreProduct.displayPrice;
  const isStoreReady =
    adminSandboxFreeBuy ||
    (isAndroidPlayRuntime &&
      serverVerificationConfigured &&
      phoenixStoreProduct.availableForPurchase);

  return (
    <div
      data-testid="phoenix-offer-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Efsanevi Anka Hayaleti Teklifi"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#070B12]/80 backdrop-blur-[3px] animate-fadeIn"
    >
      <div className="relative w-full max-w-[350px] mx-auto">
        {/* Close button */}
        <button
          type="button"
          data-testid="phoenix-offer-close-btn"
          aria-label="Anka Hayaleti Teklifini Kapat"
          onClick={onClose}
          className="absolute -top-2.5 -right-2 z-30 w-8 h-8 rounded-full bg-[#1C1412] border-2 border-[#E6B856] text-[#FDE68A] hover:bg-[#2F1D17] flex items-center justify-center shadow-[0_4px_12px_rgba(0,0,0,0.65)] cursor-pointer transition"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Top Ornate Scrolled Ribbon Header */}
        <div className="relative z-20 mx-auto w-[96%] -mb-3.5">
          <div className="relative rounded-xl border-2 border-[#F5C95B] bg-gradient-to-b from-[#6B3B1E] via-[#4C2412] to-[#34160A] px-3 py-2 text-center shadow-[0_6px_18px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,235,160,0.45)]">
            <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-5 h-5 rotate-45 rounded-[4px] border-2 border-[#FDE047] bg-gradient-to-br from-[#FF595E] to-[#991B1B] shadow-[0_0_10px_rgba(255,107,53,0.75)]" />
            <h2
              data-testid="phoenix-offer-title"
              className="font-display text-[17px] sm:text-[18px] font-black tracking-[0.04em] text-[#FFF3D1] drop-shadow-[0_2px_2px_rgba(32,12,4,0.95)] pt-0.5"
            >
              {GOOGLE_PLAY_PHOENIX_PACK.name}
            </h2>
          </div>
        </div>

        {/* Main Golden Ornate Card Frame */}
        <div className="relative rounded-[22px] p-[3px] bg-gradient-to-b from-[#FDE68A] via-[#D9912A] to-[#8A4614] shadow-[0_18px_48px_rgba(0,0,0,0.75),0_0_32px_rgba(255,138,30,0.28)]">
          <div className="relative rounded-[19px] bg-gradient-to-b from-[#2A150D] via-[#1C0F0B] to-[#120907] border border-[#F5C95B]/45 px-3.5 pt-6 pb-3.5 overflow-hidden">
            {/* Corner Ruby Diamonds */}
            <span className="pointer-events-none absolute top-2 left-2 w-2.5 h-2.5 rotate-45 bg-gradient-to-br from-[#FF6B6B] to-[#991B1B] border border-[#FDE68A]" />
            <span className="pointer-events-none absolute top-2 right-2 w-2.5 h-2.5 rotate-45 bg-gradient-to-br from-[#FF6B6B] to-[#991B1B] border border-[#FDE68A]" />
            <span className="pointer-events-none absolute bottom-2 left-2 w-2.5 h-2.5 rotate-45 bg-gradient-to-br from-[#FF6B6B] to-[#991B1B] border border-[#FDE68A]" />
            <span className="pointer-events-none absolute bottom-2 right-2 w-2.5 h-2.5 rotate-45 bg-gradient-to-br from-[#FF6B6B] to-[#991B1B] border border-[#FDE68A]" />

            {/* EFSANEVİ Badge + 3 Stars */}
            <div className="relative z-10 flex flex-col items-center">
              <div
                data-testid="phoenix-offer-badge"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#FFF3B0] bg-gradient-to-b from-[#F9D673] via-[#E5A435] to-[#B56E18] px-4 py-0.5 text-[11px] font-black tracking-[0.1em] text-[#2E1305] shadow-[0_3px_10px_rgba(255,158,44,0.45)]"
              >
                <span>✦</span>
                <span>{GOOGLE_PLAY_PHOENIX_PACK.badgeLabel}</span>
                <span>✦</span>
              </div>
              <div
                data-testid="phoenix-offer-stars"
                className="mt-1.5 flex items-center justify-center gap-1"
                aria-label="3 Yıldız Efsanevi"
              >
                {[0, 1, 2].map((idx) => (
                  <Star
                    key={idx}
                    className={`fill-[#FFD166] text-[#8A4614] drop-shadow-[0_0_6px_rgba(255,190,60,0.85)] ${
                      idx === 1 ? 'w-5 h-5 -mt-0.5' : 'w-4 h-4'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Framed Phoenix Ghost Portrait */}
            <div className="relative mt-2 mx-auto w-full max-w-[260px] aspect-[1.08/1] rounded-2xl border-2 border-[#E6AD49]/70 bg-[radial-gradient(circle_at_50%_45%,rgba(255,148,38,0.34),rgba(54,23,11,0.82)_62%,rgba(19,9,7,0.98)_100%)] overflow-hidden shadow-[inset_0_0_24px_rgba(255,120,20,0.28)] flex items-center justify-center">
              {!imgFailed ? (
                <img
                  src="/assets/aistudio/1797232854168_e80c9d57.jpg"
                  alt="Efsanevi Anka Hayaleti"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover object-[50%_51%] scale-[1.52] select-none pointer-events-none"
                />
              ) : (
                <PhoenixGhostArt className="w-44 h-44" />
              )}
              {/* Soft warm vignette blending edges seamlessly into the golden frame */}
              <div className="pointer-events-none absolute inset-0 rounded-2xl shadow-[inset_0_0_24px_10px_rgba(22,10,7,0.72)]" />
            </div>

            {/* Parchment Ability Tagline */}
            <div
              data-testid="phoenix-offer-tagline"
              className="relative z-10 mt-2.5 mx-auto rounded-lg border border-[#C9A66B] bg-gradient-to-b from-[#F7E7C6] to-[#DFC592] px-2.5 py-1.5 text-center shadow-[0_3px_10px_rgba(0,0,0,0.45)]"
            >
              <p className="text-[11px] sm:text-[11.5px] font-extrabold text-[#2B170A] tracking-tight leading-tight">
                {GOOGLE_PLAY_PHOENIX_PACK.tagline}
              </p>
            </div>

            <p
              data-testid="phoenix-offer-summary"
              className="relative z-10 mt-1.5 text-center text-[10.5px] font-semibold leading-snug text-[#F5DEC0] px-1"
            >
              Her 3 saniyede otomatik saldırır ve Bosslara da vurur. Günlük kullanım süresi dolunca ertesi gün yenilenir.
            </p>

            {/* Full Bundle Contents Summary (+250 Altın · +50 Elmas · 5 Sihirli Eşya x2) */}
            <div
              data-testid="phoenix-offer-bundle-contents"
              className="relative z-10 mt-2 grid grid-cols-3 gap-1.5 text-center"
            >
              <div className="rounded-lg border border-[#F5C95B]/45 bg-[#24130C]/90 px-1.5 py-1">
                <div className="text-[11px] font-black text-[#FDE68A] font-mono-num">
                  +{PHOENIX_BONUS_GOLD_AMOUNT}
                </div>
                <div className="text-[9px] font-bold text-[#E6CFA8]">Altın</div>
              </div>
              <div className="rounded-lg border border-[#38BDF8]/50 bg-[#0D1E2E]/90 px-1.5 py-1">
                <div className="text-[11px] font-black text-[#7DD3FC] font-mono-num">
                  +{PHOENIX_BONUS_DIAMONDS_AMOUNT}
                </div>
                <div className="text-[9px] font-bold text-[#BAE6FD]">Kristal</div>
              </div>
              <div className="rounded-lg border border-[#4ADE80]/45 bg-[#0D251C]/90 px-1.5 py-1">
                <div className="text-[11px] font-black text-[#86EFAC] font-mono-num">
                  5×{PHOENIX_BONUS_EACH_ABILITY_COUNT}
                </div>
                <div className="text-[9px] font-bold text-[#BBF7D0]">Sihirli Eşya</div>
              </div>
            </div>

            {/* CTA Purchase / Owned Action Box */}
            <div className="relative z-10 mt-2.5">
              {isOwned ? (
                <div className="rounded-xl border-2 border-[#4ADE80]/70 bg-gradient-to-b from-[#123A2D] to-[#0B231C] p-2.5 text-center">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#A7F3D0]">
                    <CheckCircle2 className="w-4 h-4 text-[#4ADE80]" />
                    <span>Kalıcı Olarak Sahipsin</span>
                  </div>
                  {onEquipPhoenix && (
                    <button
                      type="button"
                      data-testid="phoenix-offer-equip-btn"
                      onClick={onEquipPhoenix}
                      className="mt-2 w-full py-2 rounded-lg bg-gradient-to-b from-[#FDE68A] to-[#D9912A] text-[#241005] text-xs font-black tracking-wide shadow cursor-pointer"
                    >
                      {isPhoenixEquipped ? 'Aktif Yardımcı ✓' : 'Aktif Yardımcı Yap'}
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="phoenix-offer-buy-btn"
                  disabled={billingBusy}
                  onClick={onPurchase}
                  className="w-full rounded-xl border-2 border-[#FFF3B0] bg-gradient-to-b from-[#FDE28A] via-[#E5A330] to-[#B86814] px-3 py-2 text-center shadow-[0_6px_18px_rgba(245,158,11,0.4),inset_0_1px_0_rgba(255,255,255,0.65)] hover:brightness-105 active:scale-[0.98] disabled:opacity-60 transition cursor-pointer"
                >
                  <div className="font-display text-[15px] sm:text-[16px] font-black tracking-wide text-[#2A1104] drop-shadow-[0_1px_0_rgba(255,244,194,0.75)]">
                    {billingBusy ? 'DOĞRULANIYOR...' : `${priceLabel} • SATIN AL`}
                  </div>
                  <div
                    data-testid="phoenix-offer-bonus-gold"
                    className="mt-0.5 inline-flex items-center justify-center gap-1 text-[10.5px] font-extrabold text-[#3B1806]"
                  >
                    <ShopGoldCoinIcon className="w-3.5 h-3.5" />
                    <span>
                      +{PHOENIX_BONUS_GOLD_AMOUNT} Altın · +{PHOENIX_BONUS_DIAMONDS_AMOUNT} Kristal · 5 Eşya ×{PHOENIX_BONUS_EACH_ABILITY_COUNT}
                    </span>
                  </div>
                </button>
              )}
            </div>

            {/* Honest Store Verification Status / Error Feedback */}
            {statusMessage && (
              <div
                data-testid="phoenix-offer-status"
                className={`mt-2 rounded-lg border px-2.5 py-1.5 text-[10.5px] font-semibold leading-snug ${
                  statusMessage.tone === 'success'
                    ? 'border-[#34D399]/60 bg-[#0A2E23] text-[#A7F3D0]'
                    : statusMessage.tone === 'warn'
                    ? 'border-[#F59E0B]/60 bg-[#2C1A0B] text-[#FDE68A]'
                    : 'border-[#60A5FA]/50 bg-[#0F2136] text-[#BFDBFE]'
                }`}
              >
                {statusMessage.text}
              </div>
            )}

            {!isOwned && !isStoreReady && !statusMessage && (
              <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-[#E6AD49]/30 bg-[#1B120E] px-2.5 py-1.5 text-[10px] text-[#E6CFA8] leading-snug">
                <ShieldAlert className="w-3.5 h-3.5 text-[#FBBF24] shrink-0 mt-0.5" />
                <span>
                  {!isAndroidPlayRuntime
                    ? 'Satın alma yalnızca Android Google Play sürümünde aktiftir.'
                    : !serverVerificationConfigured
                    ? 'Google Play doğrulaması hazır olduğunda aktifleşir.'
                    : 'Tek seferlik kalıcı sahiplik · Güvenli Google Play ödemesi.'}
                </span>
              </div>
            )}

            {/* Footer micro-actions: Restore & Continue */}
            <div className="mt-2 px-3 pb-1 flex items-center justify-between gap-2 text-[10px]">
              <button
                type="button"
                data-testid="phoenix-offer-restore-btn"
                disabled={billingBusy}
                onClick={onRestorePurchases}
                className="inline-flex items-center gap-1 font-bold text-[#D9BE94] hover:text-[#FFF3D1] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${billingBusy ? 'animate-spin' : ''}`} />
                <span>Satın Alımları Geri Yükle</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="font-bold text-[#B89B78] hover:text-[#FFF3D1] cursor-pointer"
              >
                Daha Sonra
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
