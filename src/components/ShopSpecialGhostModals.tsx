import React, { useEffect } from 'react';
import {
  ArrowUpCircle,
  Clock,
  Lock,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { DIFFICULTY_PROFILES, type DifficultyId } from '../game/difficulty';
import type { CatalogHelperDefinition, ShopPurchaseLockResult } from '../game/economyConfig';
import { GOOGLE_PLAY_PHOENIX_PACK } from '../game/googlePlayBilling';
import {
  getHelperDifficultySupportPercent,
  getHelperSpritePath,
  PHOENIX_BONUS_DIAMONDS_AMOUNT,
  PHOENIX_BONUS_EACH_ABILITY_COUNT,
  PHOENIX_BONUS_GOLD_AMOUNT,
} from '../game/helperCompanion';
import { formatPhoenixQuotaCompact } from '../game/phoenixDailyQuota';
import {
  formatHelperTapRange,
  getHelperLevelSpec,
  getHelperShopEffectiveInterval,
  getHelperUpgradeCost,
  HELPER_MAX_LEVEL,
  SHOP_RARITY_META,
  type ShopCatalogItem,
} from '../game/shopCatalog';
import { PhoenixGhostArt } from './PhoenixGhostArt';
import { ShopGoldCoinIcon, ShopItemArt, SwampCrystalIcon } from './ShopItemArt';

function formatNumber(n: number): string {
  return Math.max(0, Math.floor(n)).toLocaleString('tr-TR');
}

export interface PhoenixDetailModalProps {
  readonly open: boolean;
  readonly owned: boolean;
  readonly equipped: boolean;
  readonly priceLabel: string;
  readonly quotaRemainingSec: number;
  readonly quotaExhausted: boolean;
  readonly onBuy: () => void;
  readonly onToggleEquip: () => void;
  readonly onClose: () => void;
}

export function PhoenixDetailModal({
  open,
  owned,
  equipped,
  priceLabel,
  quotaRemainingSec,
  quotaExhausted,
  onBuy,
  onToggleEquip,
  onClose,
}: PhoenixDetailModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      data-testid="phoenix-detail-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Efsanevi Anka Hayaleti Detayları"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#030A0D]/86 backdrop-blur-[5px] p-3 pointer-events-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-[440px] rounded-[22px] p-[2px] bg-gradient-to-b from-[#FDE68A] via-[#D97706] to-[#78350F] shadow-[0_24px_64px_rgba(0,0,0,0.85)]">
        <div className="rounded-[20px] bg-gradient-to-b from-[#2B140C] via-[#1B100D] to-[#0D141B] text-[#F8FAFC] p-4 space-y-3">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-16 h-16 rounded-2xl border-2 border-[#F5C95B]/80 bg-[#1B0E09] p-1 shrink-0 flex items-center justify-center shadow-[0_0_20px_rgba(251,146,60,0.35)]">
                <PhoenixGhostArt className="w-14 h-14" />
              </div>
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 rounded-md border border-[#FDE68A]/70 bg-gradient-to-r from-[#F59E0B] to-[#B45309] px-1.5 py-0.5 text-[9px] font-black text-[#261004]">
                  <Star className="w-2.5 h-2.5 fill-current" />
                  EFSANEVİ YARDIMCI
                </span>
                <h3 className="mt-1 text-base font-black text-[#FFF3D1] leading-tight">
                  Efsanevi Anka Hayaleti
                </h3>
                <p className="mt-0.5 text-[11px] font-bold text-[#FDE68A]">
                  {GOOGLE_PLAY_PHOENIX_PACK.tagline}
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="phoenix-detail-close-btn"
              onClick={onClose}
              aria-label="Anka detayını kapat"
              className="w-8 h-8 rounded-xl border border-[#D6AE5A]/45 bg-[#24130D] hover:bg-[#351B12] text-[#FDE68A] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-xl border border-[#F59E0B]/40 bg-[#140D0C]/90 p-3 space-y-2">
            <p className="text-xs text-[#E7D7C1] leading-relaxed">
              Bataklıkta yüksek hızda uçarak normal hayaletlere alev desteği sağlar ve dev başlangıç paketi ödülleriyle birlikte kalıcı olarak açılır.
            </p>
            <div className="flex flex-wrap gap-1.5 text-[10.5px] font-extrabold">
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#2B1D0B] border border-[#E5BE67]/45 px-2 py-0.5 text-[#FDE68A]">
                <ShopGoldCoinIcon className="w-3.5 h-3.5" />+{formatNumber(PHOENIX_BONUS_GOLD_AMOUNT)} Altın
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#0A2C24] border border-[#34D399]/45 px-2 py-0.5 text-[#6EE7B7]">
                <SwampCrystalIcon className="w-3.5 h-3.5" />+{formatNumber(PHOENIX_BONUS_DIAMONDS_AMOUNT)} Kristal
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#162736] border border-[#60A5FA]/45 px-2 py-0.5 text-[#BFDBFE]">
                5 Sihirli Eşya ×{PHOENIX_BONUS_EACH_ABILITY_COUNT}
              </span>
            </div>
            <p
              data-testid="shop-phoenix-daily-quota"
              className={`inline-flex items-center gap-1.5 text-[11px] font-bold ${
                owned && quotaExhausted ? 'text-[#FCA5A5]' : 'text-[#A7F3D0]'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              {owned
                ? quotaExhausted
                  ? 'Günlük Süre Doldu (0/2 sa) · TR 00:00 yenilenir'
                  : `Günlük Kalan Süre: ${formatPhoenixQuotaCompact(quotaRemainingSec)} / 2 sa · TR 00:00 yenilenir`
                : 'Günlük 2 saat ön planda kullanım · TR 00:00 yenilenir'}
            </p>
          </div>

          <div className="flex items-center gap-2 pt-1">
            {!owned ? (
              <button
                type="button"
                data-testid="shop-buy-helper-helper_phoenix"
                onClick={() => {
                  onClose();
                  onBuy();
                }}
                className="flex-1 py-2.5 px-3 rounded-xl swamp-theme-btn-gold text-xs font-black cursor-pointer"
              >
                {priceLabel} • Satın Al (Dev Paket)
              </button>
            ) : (
              <button
                type="button"
                data-testid="shop-equip-helper-helper_phoenix"
                onClick={onToggleEquip}
                className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black transition cursor-pointer ${
                  equipped
                    ? 'bg-[#0C362C] border border-[#34D399]/70 text-[#A7F3D0]'
                    : 'swamp-theme-btn-gold'
                }`}
              >
                {equipped ? 'Aktif Yardımcı ✓ (Çıkar)' : 'Aktif Yardımcı Yap'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export interface ClassicHelperDetailModalProps {
  readonly open: boolean;
  readonly item: ShopCatalogItem | null;
  readonly owned: boolean;
  readonly equipped: boolean;
  readonly level: number;
  readonly goldBalance: number;
  readonly selectedDifficulty: DifficultyId;
  readonly onBuy: (itemId: string) => void;
  readonly onToggleEquip: (itemId: string) => void;
  readonly onUpgrade: (itemId: string) => void;
  readonly onClose: () => void;
}

export function ClassicHelperDetailModal({
  open,
  item,
  owned,
  equipped,
  level,
  goldBalance,
  selectedDifficulty,
  onBuy,
  onToggleEquip,
  onUpgrade,
  onClose,
}: ClassicHelperDetailModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [open, onClose]);

  if (!open || !item) return null;

  const levelSpec = getHelperLevelSpec(item.id, level);
  const upgradeCost = owned ? getHelperUpgradeCost(item.id, level) : null;
  const effInterval = getHelperShopEffectiveInterval(item.id, level, selectedDifficulty);
  const rarityMeta = SHOP_RARITY_META[item.rarity];
  const supportPct = getHelperDifficultySupportPercent(selectedDifficulty);
  const canAffordBuy = goldBalance >= item.price;
  const canAffordUpgrade = upgradeCost !== null && goldBalance >= upgradeCost;

  return (
    <div
      data-testid="classic-helper-detail-modal"
      data-helper-id={item.id}
      role="dialog"
      aria-modal="true"
      aria-label={`${item.name} Detayları`}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#030A0D]/86 backdrop-blur-[5px] p-3 pointer-events-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-[440px] rounded-[22px] p-[2px] bg-gradient-to-b from-[#EED081] via-[#B48A3E] to-[#6B5022] shadow-[0_24px_64px_rgba(0,0,0,0.85)]">
        <div className="rounded-[20px] bg-gradient-to-b from-[#132632] via-[#0D1B25] to-[#08131A] text-[#F2F6F3] p-4 space-y-3">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative w-16 h-16 rounded-2xl border-2 border-[#E5BE67]/65 bg-[#0A1822] p-1.5 shrink-0 flex items-center justify-center">
                <ShopItemArt itemId={item.id} className="w-full h-full" />
                {owned && (
                  <span className="absolute bottom-0.5 right-0.5 rounded bg-[#08181D]/95 border border-[#34D399]/65 px-1 py-[1px] text-[8.5px] font-black text-[#A7F3D0] leading-none">
                    Sv.{level}/{HELPER_MAX_LEVEL}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <span
                  className="inline-flex items-center gap-1 rounded-md border border-[#E5BE67]/40 bg-[#1B1D16] px-1.5 py-0.5 text-[9.5px] font-extrabold"
                  style={{ color: rarityMeta.color }}
                >
                  <Sparkles className="w-2.5 h-2.5" />
                  Klasik · {rarityMeta.label}
                </span>
                <h3 className="mt-1 text-base font-extrabold text-[#F8E7B9] leading-tight">
                  {item.name}
                </h3>
                <p className="mt-0.5 text-[11px] font-bold text-[#6EE7B7]">
                  {levelSpec
                    ? `${formatHelperTapRange(levelSpec)} (${effInterval} dokunuş · %${supportPct})`
                    : item.description}
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="classic-helper-detail-close-btn"
              onClick={onClose}
              aria-label="Klasik yardımcı detayını kapat"
              className="w-8 h-8 rounded-xl border border-[#D6AE5A]/45 bg-[#12262F] hover:bg-[#193440] text-[#F6E2A9] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-xl border border-[#2C4E5A] bg-[#09161E]/95 p-3 space-y-2">
            <p className="text-xs text-[#C7DFD7] leading-relaxed">{item.description}</p>
            {owned && (
              <div className="flex items-center gap-1.5 pt-0.5">
                {([1, 2, 3, 4, 5] as const).map((lvl) => (
                  <span
                    key={lvl}
                    className={`h-2 flex-1 rounded-full ${
                      lvl <= level
                        ? 'bg-gradient-to-r from-[#34D399] to-[#10B981]'
                        : 'bg-[#1A3038]'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 pt-1">
            {!owned ? (
              <button
                type="button"
                data-testid={`shop-buy-helper-${item.id}`}
                onClick={() => onBuy(item.id)}
                className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  canAffordBuy
                    ? 'swamp-theme-btn-gold'
                    : 'bg-[#1D2428] border border-[#6E5632] text-[#D8C7A4]'
                }`}
              >
                <span>Satın Al</span>
                <ShopGoldCoinIcon className="w-4 h-4" />
                <span className="font-mono-num">{formatNumber(item.price)}</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  data-testid={`shop-equip-helper-${item.id}`}
                  onClick={() => onToggleEquip(item.id)}
                  className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                    equipped
                      ? 'bg-[#0C362C] border border-[#34D399]/70 text-[#A7F3D0]'
                      : 'swamp-theme-btn-teal'
                  }`}
                >
                  {equipped ? 'Kuşanıldı ✓ (Çıkar)' : 'Kuşan'}
                </button>
                {upgradeCost !== null && (
                  <button
                    type="button"
                    data-testid={`shop-upgrade-helper-${item.id}`}
                    onClick={() => onUpgrade(item.id)}
                    className={`py-2.5 px-3 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      canAffordUpgrade
                        ? 'swamp-theme-btn-gold'
                        : 'bg-[#2A2616] border border-[#E5BE67]/50 text-[#FDE68A]'
                    }`}
                  >
                    <ArrowUpCircle className="w-4 h-4" />
                    <ShopGoldCoinIcon className="w-3.5 h-3.5" />
                    <span className="font-mono-num">{formatNumber(upgradeCost)}</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export interface LockedHelperInfoModalProps {
  readonly open: boolean;
  readonly definition: CatalogHelperDefinition | null;
  readonly lockResult: ShopPurchaseLockResult | null;
  readonly onClose: () => void;
}

export function LockedHelperInfoModal({
  open,
  definition,
  lockResult,
  onClose,
}: LockedHelperInfoModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [open, onClose]);

  if (!open || !definition) return null;

  const isGold = definition.currency === 'gold';
  const diffLabel = DIFFICULTY_PROFILES[definition.requiredDifficulty].label;

  return (
    <div
      data-testid="locked-helper-info-modal"
      data-helper-id={definition.id}
      role="dialog"
      aria-modal="true"
      aria-label={`${definition.name} Kilit Koşulu`}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#030A0D]/86 backdrop-blur-[5px] p-3 pointer-events-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-[400px] rounded-[22px] p-[2px] bg-gradient-to-b from-[#94A3B8] via-[#475569] to-[#1E293B] shadow-[0_24px_64px_rgba(0,0,0,0.85)]">
        <div className="rounded-[20px] bg-gradient-to-b from-[#13222E] via-[#0B1720] to-[#071017] text-[#F1F5F9] p-4 space-y-3">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative w-16 h-16 rounded-2xl border-2 border-[#475569]/70 bg-[#081218] p-1 shrink-0 flex items-center justify-center overflow-hidden">
                <img
                  src={getHelperSpritePath(definition.id, 1)}
                  alt="Kilitli Yardımcı Hayalet"
                  className="w-14 h-14 object-contain grayscale brightness-[0.26] contrast-150 blur-[1.2px] opacity-80 select-none"
                />
                <span className="absolute bottom-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#09151B]/95 border border-[#E5BE67]/60 text-[#FDE68A]">
                  <Lock className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 rounded-md border border-[#F59E0B]/45 bg-[#2A1D12] px-1.5 py-0.5 text-[9.5px] font-black text-[#FDE68A]">
                  <Lock className="w-2.5 h-2.5" />
                  KİLİTLİ HAYALET
                </span>
                <h3 className="mt-1 text-base font-extrabold text-[#F8E7B9] leading-tight">
                  {definition.name}
                </h3>
                <p className="mt-0.5 text-[11px] font-bold text-[#6EE7B7]">
                  {definition.tagline}
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="locked-helper-close-btn"
              onClick={onClose}
              aria-label="Kilit bilgisini kapat"
              className="w-8 h-8 rounded-xl border border-[#475569]/60 bg-[#11202B] hover:bg-[#182E3D] text-[#CBD5E1] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-xl border border-[#F59E0B]/35 bg-[#1B1713]/90 p-3 space-y-1.5">
            <p className="text-xs font-extrabold text-[#FDE68A]">
              Açılış Koşulu: Seviye {definition.unlockLevel} · {diffLabel}
            </p>
            <p className="text-[11px] text-[#CBD5E1] leading-snug">
              {lockResult?.reason ??
                `Bu yardımcı hayaleti açmak için ${diffLabel} zorluğunda Seviye ${definition.unlockLevel} aşamasına ulaşmalısın.`}
            </p>
            <div className="pt-1 flex items-center gap-1.5 text-[11px] font-extrabold text-[#E2E8F0]">
              <span>Açıldığında Bedeli:</span>
              {isGold ? (
                <ShopGoldCoinIcon className="w-3.5 h-3.5" />
              ) : (
                <SwampCrystalIcon className="w-3.5 h-3.5" />
              )}
              <span className="font-mono-num text-[#FDE68A]">
                {formatNumber(definition.price)} {isGold ? 'Altın' : 'Kristal'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl swamp-theme-btn-purple text-xs font-extrabold cursor-pointer"
          >
            Tamam
          </button>
        </div>
      </div>
    </div>
  );
}
