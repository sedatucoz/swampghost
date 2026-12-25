import React from 'react';
import { Flame, Sparkles, Star, X } from 'lucide-react';
import {
  DRAGON_EVOLUTION_STAGES,
  DRAGON_FULL_EVOLUTION_OFFERS,
} from '../game/economyConfig';

export interface DragonOfferModalProps {
  readonly open: boolean;
  readonly displayPrice?: string;
  readonly level5UpgradePrice?: string;
  readonly fullEvolutionLevel5Price?: string;
  readonly mapZoneTitle?: string;
  readonly onOpenDragonDetails: () => void;
  readonly onClose: () => void;
}

/**
 * Legendary Dragon Ghost introduction notification shown when entering Level 11+ (Map 2)
 * and upon first entry into each subsequent new map zone.
 * Visual language matches PhoenixOfferModal (ornate golden ribbon, legendary badge,
 * framed portrait, parchment tagline, golden CTA) while leaving PhoenixOfferModal untouched.
 */
const DEFAULT_DRAGON_LEVEL5_UPGRADE_PRICE =
  DRAGON_EVOLUTION_STAGES[5].upgradeFromPrevious?.defaultTargetPriceTry ?? '239,99 TL';
const DEFAULT_DRAGON_FULL_LEVEL5_PRICE =
  DRAGON_FULL_EVOLUTION_OFFERS[0]?.defaultTargetPriceTry ?? '529,99 TL';

export function DragonOfferModal({
  open,
  displayPrice = '249,99 TL',
  level5UpgradePrice = DEFAULT_DRAGON_LEVEL5_UPGRADE_PRICE,
  fullEvolutionLevel5Price = DEFAULT_DRAGON_FULL_LEVEL5_PRICE,
  mapZoneTitle,
  onOpenDragonDetails,
  onClose,
}: DragonOfferModalProps) {
  if (!open) return null;

  return (
    <div
      data-testid="dragon-offer-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Efsanevi Ejderha Hayaleti Tanıtımı"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#070B12]/80 backdrop-blur-[3px] animate-fadeIn"
    >
      <div className="relative w-full max-w-[350px] mx-auto">
        {/* Close button */}
        <button
          type="button"
          data-testid="dragon-offer-close-btn"
          aria-label="Ejderha Hayaleti Bilgilendirmesini Kapat"
          onClick={onClose}
          className="absolute -top-2.5 -right-2 z-30 w-8 h-8 rounded-full bg-[#1C1412] border-2 border-[#E6B856] text-[#FDE68A] hover:bg-[#2F1D17] flex items-center justify-center shadow-[0_4px_12px_rgba(0,0,0,0.65)] cursor-pointer transition"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Top Ornate Scrolled Ribbon Header */}
        <div className="relative z-20 mx-auto w-[96%] -mb-3.5">
          <div className="relative rounded-xl border-2 border-[#F5C95B] bg-gradient-to-b from-[#6B2A14] via-[#4C1A0C] to-[#321008] px-3 py-2 text-center shadow-[0_6px_18px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,235,160,0.45)]">
            <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-5 h-5 rotate-45 rounded-[4px] border-2 border-[#FDE047] bg-gradient-to-br from-[#F97316] to-[#B91C1C] shadow-[0_0_10px_rgba(249,115,22,0.8)]" />
            <h2
              data-testid="dragon-offer-title"
              className="font-display text-[17px] sm:text-[18px] font-black tracking-[0.04em] text-[#FFF3D1] drop-shadow-[0_2px_2px_rgba(32,12,4,0.95)] pt-0.5"
            >
              EFSANEVİ EJDERHA HAYALETİ
            </h2>
          </div>
        </div>

        {/* Main Golden Ornate Card Frame */}
        <div className="relative rounded-[22px] p-[3px] bg-gradient-to-b from-[#FDE68A] via-[#EA580C] to-[#7C2D12] shadow-[0_18px_48px_rgba(0,0,0,0.75),0_0_32px_rgba(249,115,22,0.3)]">
          <div className="relative rounded-[19px] bg-gradient-to-b from-[#2A140D] via-[#1C0D0A] to-[#120807] border border-[#F5C95B]/45 px-3.5 pt-6 pb-3.5 overflow-hidden">
            {/* Corner Ember Diamonds */}
            <span className="pointer-events-none absolute top-2 left-2 w-2.5 h-2.5 rotate-45 bg-gradient-to-br from-[#FB923C] to-[#991B1B] border border-[#FDE68A]" />
            <span className="pointer-events-none absolute top-2 right-2 w-2.5 h-2.5 rotate-45 bg-gradient-to-br from-[#FB923C] to-[#991B1B] border border-[#FDE68A]" />
            <span className="pointer-events-none absolute bottom-2 left-2 w-2.5 h-2.5 rotate-45 bg-gradient-to-br from-[#FB923C] to-[#991B1B] border border-[#FDE68A]" />
            <span className="pointer-events-none absolute bottom-2 right-2 w-2.5 h-2.5 rotate-45 bg-gradient-to-br from-[#FB923C] to-[#991B1B] border border-[#FDE68A]" />

            {/* EFSANEVİ Badge + 3 Stars */}
            <div className="relative z-10 flex flex-col items-center">
              <div
                data-testid="dragon-offer-badge"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#FFF3B0] bg-gradient-to-b from-[#F9D673] via-[#EA580C] to-[#9A3412] px-4 py-0.5 text-[11px] font-black tracking-[0.1em] text-[#FFF8E7] shadow-[0_3px_10px_rgba(249,115,22,0.5)]"
              >
                <Flame className="w-3 h-3 fill-[#FDE68A] text-[#FDE68A]" />
                <span>EFSANEVİ SÜREKLİ SALDIRI</span>
                <Flame className="w-3 h-3 fill-[#FDE68A] text-[#FDE68A]" />
              </div>
              <div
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
              {mapZoneTitle && (
                <div className="mt-1 text-[10px] font-extrabold tracking-wide text-[#FDBA74]">
                  Yeni Bölge: {mapZoneTitle}
                </div>
              )}
            </div>

            {/* Framed Dragon Ghost Portrait */}
            <div className="relative mt-2 mx-auto w-full max-w-[248px] aspect-[1.12/1] rounded-2xl border-2 border-[#E6AD49]/70 bg-[radial-gradient(circle_at_50%_48%,rgba(249,115,22,0.34),rgba(54,20,11,0.86)_62%,rgba(19,9,7,0.98)_100%)] overflow-hidden shadow-[inset_0_0_24px_rgba(249,115,22,0.3)] flex items-center justify-center p-3">
              <img
                src="/assets/helpers/ejderha_level_1.png"
                alt="Efsanevi Ejderha Hayaleti"
                className="w-full h-full object-contain drop-shadow-[0_10px_18px_rgba(249,115,22,0.55)] select-none pointer-events-none"
              />
              <div className="pointer-events-none absolute inset-0 rounded-2xl shadow-[inset_0_0_20px_8px_rgba(22,10,7,0.55)]" />
            </div>

            {/* Parchment Ability Tagline */}
            <div
              data-testid="dragon-offer-tagline"
              className="relative z-10 mt-2.5 mx-auto rounded-lg border border-[#C9A66B] bg-gradient-to-b from-[#F7E7C6] to-[#DFC592] px-2.5 py-1.5 text-center shadow-[0_3px_10px_rgba(0,0,0,0.45)]"
            >
              <p className="text-[11px] sm:text-[11.5px] font-extrabold text-[#2B170A] tracking-tight leading-tight">
                Beklemesiz sürekli saldırı • 5 gelişim aşaması
              </p>
            </div>

            {/* Concise Dragon Core Info */}
            <p
              data-testid="dragon-offer-summary"
              className="relative z-10 mt-2 text-center text-[11px] font-semibold leading-snug text-[#F5DEC0] px-1"
            >
              Hayaletlere kesintisiz alev saldırısı yapar. Geliştikçe çoklu hedef ve geniş ateş dalgası açar.
            </p>

            {/* Key Highlights */}
            <div className="relative z-10 mt-2 grid grid-cols-3 gap-1.5 text-center">
              <div className="rounded-lg border border-[#F5C95B]/45 bg-[#24130C]/90 px-1.5 py-1">
                <div className="text-[11px] font-black text-[#FDE68A]">Sürekli</div>
                <div className="text-[9px] font-bold text-[#E6CFA8]">Saldırı Gücü</div>
              </div>
              <div className="rounded-lg border border-[#FB923C]/50 bg-[#2B1209]/90 px-1.5 py-1">
                <div className="text-[11px] font-black text-[#FDBA74]">5 Seviye</div>
                <div className="text-[9px] font-bold text-[#FED7AA]">Özel Gelişim</div>
              </div>
              <div className="rounded-lg border border-[#4ADE80]/45 bg-[#0D251C]/90 px-1.5 py-1">
                <div className="text-[11px] font-black text-[#86EFAC] font-mono-num">
                  {displayPrice}
                </div>
                <div className="text-[9px] font-bold text-[#BBF7D0]">Başlangıç (Sv.1)</div>
              </div>
            </div>

            {/* Real Level 5 Economy Price Info (sourced directly from economyConfig / Play Store catalog) */}
            <div
              data-testid="dragon-offer-level5-price-info"
              className="relative z-10 mt-1.5 rounded-lg border border-[#F5C95B]/55 bg-[#26120B]/95 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10px]"
            >
              <span className="font-extrabold text-[#FDE68A] tracking-tight">
                Seviye 5 Fiyatı:
              </span>
              <span className="font-mono-num font-black text-[#FFF7D6] text-right leading-tight">
                Sv.4→5: {level5UpgradePrice} · Tam Sv.5: {fullEvolutionLevel5Price}
              </span>
            </div>

            {/* Primary CTA -> Opens Existing Dragon Detail & Purchase Screen */}
            <div className="relative z-10 mt-2.5">
              <button
                type="button"
                data-testid="dragon-offer-details-btn"
                onClick={onOpenDragonDetails}
                className="w-full rounded-xl border-2 border-[#FFF3B0] bg-gradient-to-b from-[#FDE28A] via-[#EA580C] to-[#9A3412] px-3 py-2.5 text-center shadow-[0_6px_18px_rgba(249,115,22,0.45),inset_0_1px_0_rgba(255,255,255,0.65)] hover:brightness-105 active:scale-[0.98] transition cursor-pointer"
              >
                <div className="inline-flex items-center justify-center gap-1.5 font-display text-[15px] font-black tracking-wide text-[#FFF9EB] drop-shadow-[0_1px_2px_rgba(42,17,4,0.85)]">
                  <Sparkles className="w-4 h-4 text-[#FDE68A]" />
                  <span>EJDERHA DETAYLARINI GÖR</span>
                </div>
                <div className="mt-0.5 text-[10px] font-extrabold text-[#FEF3C7]">
                  5 aşamayı ve paketleri incele
                </div>
              </button>
            </div>

            {/* Footer Dismiss Action */}
            <div className="mt-2 flex items-center justify-center">
              <button
                type="button"
                data-testid="dragon-offer-later-btn"
                onClick={onClose}
                className="text-[11px] font-bold text-[#C8AD8B] hover:text-[#FFF3D1] cursor-pointer px-3 py-1"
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
