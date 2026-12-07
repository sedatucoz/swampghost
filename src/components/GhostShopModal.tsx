import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpCircle, Check, ChevronLeft, Clock, Lock, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import {
  ABILITY_DEFINITIONS,
  ABILITY_MAX_CHARGES,
  getAbilityCooldownSec,
  getAbilityMaxUsesPerLevel,
  isAbilityId,
} from '../game/abilities';
import {
  type EquipShopItemResult,
  type GoldWalletState,
  type HelperUpgradeResult,
  isShopItemEquipped,
  type PurchaseResult,
} from '../game/goldEconomy';
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_PROFILES,
  type DifficultyId,
} from '../game/difficulty';
import { getHelperDifficultySupportPercent } from '../game/helperCompanion';
import {
  formatHelperTapRange,
  getHelperLevelSpec,
  getHelperShopEffectiveInterval,
  getHelperUpgradeCost,
  getShopCatalogByCategory,
  getShopCatalogItem,
  HELPER_MAX_LEVEL,
  type ShopCatalogItem,
  type ShopItemCategory,
  SHOP_RARITY_META,
} from '../game/shopCatalog';
import { ShopGoldCoinIcon, ShopItemArt } from './ShopItemArt';

export interface GhostShopModalProps {
  open: boolean;
  goldWallet: GoldWalletState;
  displayGold: number;
  selectedDifficulty?: DifficultyId;
  initialTab?: ShopItemCategory;
  effectsEnabled?: boolean;
  isAdminTest?: boolean;
  pausedFromGameplay?: boolean;
  parentalPurchaseProtection?: boolean;
  onRequireParentalGate?: (
    title: string,
    description: string,
    onVerified: () => void
  ) => void;
  onPurchaseItem: (itemId: string) => PurchaseResult;
  onUpgradeHelper: (helperId: string) => HelperUpgradeResult;
  onToggleEquipItem: (itemId: string) => EquipShopItemResult;
  onToggleEffectsEnabled?: () => void;
  onClose: () => void;
}

interface PendingShopConfirm {
  readonly kind: 'buy' | 'upgrade';
  readonly item: ShopCatalogItem;
  readonly price: number;
  readonly currentLevel?: number;
  readonly nextLevel?: number;
}

interface ShopToastState {
  readonly tone: 'success' | 'info' | 'warn';
  readonly message: string;
}

/** Exactly 3 shop categories — Yardımcı Hayaletler, Yetenekler, Efektler */
const SHOP_TABS: readonly { id: ShopItemCategory; label: string }[] = [
  { id: 'helper', label: 'YARDIMCILAR' },
  { id: 'ability', label: 'YETENEKLER' },
  { id: 'effect', label: 'EFEKTLER' },
];

function formatGold(amount: number): string {
  return Math.max(0, Math.floor(amount)).toLocaleString('tr-TR');
}

/** Subtle wooden/parchment tier styling for helper progression (never modifies helper sprites) */
function getHelperProgressionFrameClass(level: number, isOwned: boolean): string {
  if (!isOwned) return 'border-[#9A815D] bg-[#C8AF88]/75';
  if (level >= 5) return 'border-[#D4941A] bg-[#DFC389]/85 ring-2 ring-[#F6C844]/65';
  if (level >= 4) return 'border-[#C58A28] bg-[#D8BC87]/80 ring-1 ring-[#F4C44E]/50';
  if (level >= 3) return 'border-[#A87932] bg-[#D2B686]/80';
  if (level >= 2) return 'border-[#9B7742] bg-[#CCB286]/80';
  return 'border-[#9A815D] bg-[#C8AF88]/75';
}

export function GhostShopModal({
  open,
  goldWallet,
  displayGold,
  selectedDifficulty = DEFAULT_DIFFICULTY,
  initialTab = 'helper',
  effectsEnabled = true,
  isAdminTest = false,
  pausedFromGameplay = false,
  parentalPurchaseProtection = false,
  onRequireParentalGate,
  onPurchaseItem,
  onUpgradeHelper,
  onToggleEquipItem,
  onToggleEffectsEnabled,
  onClose,
}: GhostShopModalProps) {
  const [activeTab, setActiveTab] = useState<ShopItemCategory>(initialTab);
  const [toast, setToast] = useState<ShopToastState | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingShopConfirm | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const helpers = useMemo(() => getShopCatalogByCategory('helper'), []);
  const abilities = useMemo(() => getShopCatalogByCategory('ability'), []);
  const effects = useMemo(() => getShopCatalogByCategory('effect'), []);

  const showToast = (tone: ShopToastState['tone'], message: string) => {
    setToast({ tone, message });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2800);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) {
      setToast(null);
      setPendingConfirm(null);
      return;
    }
    setActiveTab(initialTab);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (pendingConfirm) {
          setPendingConfirm(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, initialTab, onClose, pendingConfirm]);

  if (!open) return null;

  const ownedSet = new Set(goldWallet.ownedItemIds);
  const spendableBalance = goldWallet.balance;
  const diffProfile = DIFFICULTY_PROFILES[selectedDifficulty];

  const executeBuy = (item: ShopCatalogItem) => {
    const res = onPurchaseItem(item.id);
    if (res.ok) {
      const stockSuffix =
        item.category === 'ability' && isAbilityId(item.id)
          ? ` (Stok: ${res.wallet.abilityCharges[item.id]}/${ABILITY_MAX_CHARGES})`
          : '';
      showToast(
        'success',
        `${item.name} satın alındı!${stockSuffix} (-${formatGold(res.spentGold)} altın)`
      );
    } else {
      showToast('warn', res.error || 'Satın alma tamamlanamadı.');
    }
  };

  const executeUpgrade = (item: ShopCatalogItem) => {
    const res = onUpgradeHelper(item.id);
    if (res.ok) {
      showToast(
        'success',
        `${item.name} Seviye ${res.newLevel}/${HELPER_MAX_LEVEL} oldu! (-${formatGold(res.spentGold)} altın)`
      );
    } else {
      showToast('warn', res.error || 'Geliştirme yapılamadı.');
    }
  };

  const handleBuyClick = (item: ShopCatalogItem) => {
    if (isAdminTest) {
      executeBuy(item);
      return;
    }
    if (item.category === 'ability' && isAbilityId(item.id)) {
      const currentStock = goldWallet.abilityCharges[item.id] ?? 0;
      if (currentStock >= ABILITY_MAX_CHARGES) {
        showToast(
          'info',
          `${item.name} stoğu dolu (${ABILITY_MAX_CHARGES}/${ABILITY_MAX_CHARGES}).`
        );
        return;
      }
    }
    if (spendableBalance < item.price) {
      showToast(
        'warn',
        `Yetersiz altın! ${item.name} için ${formatGold(item.price)} altın gerekiyor.`
      );
      return;
    }
    setPendingConfirm({
      kind: 'buy',
      item,
      price: item.price,
    });
  };

  const handleUpgradeClick = (item: ShopCatalogItem) => {
    const currentLevel = goldWallet.helperLevels[item.id] ?? 1;
    const upgradeCost = getHelperUpgradeCost(item.id, currentLevel);
    if (isAdminTest || upgradeCost === null) {
      executeUpgrade(item);
      return;
    }
    if (spendableBalance < upgradeCost) {
      showToast(
        'warn',
        `Yetersiz altın! Seviye ${currentLevel + 1} için ${formatGold(upgradeCost)} altın gerekiyor.`
      );
      return;
    }
    setPendingConfirm({
      kind: 'upgrade',
      item,
      price: upgradeCost,
      currentLevel,
      nextLevel: currentLevel + 1,
    });
  };

  const handleConfirmPendingAction = () => {
    if (!pendingConfirm) return;
    const current = pendingConfirm;
    setPendingConfirm(null);

    const finalize = () => {
      if (current.kind === 'buy') {
        executeBuy(current.item);
      } else {
        executeUpgrade(current.item);
      }
    };

    if (parentalPurchaseProtection && onRequireParentalGate) {
      const actionTitle =
        current.kind === 'buy'
          ? `Ebeveyn Onayı · ${current.item.name}`
          : `Ebeveyn Onayı · ${current.item.name} Geliştirme`;
      const actionDescription = `Fiyat: ${formatGold(current.price)} Altın (Oyun içi cüzdan bakiyesinden düşülür). Devam etmek için yetişkin doğrulamasını tamamlayın.`;
      onRequireParentalGate(actionTitle, actionDescription, finalize);
      return;
    }

    finalize();
  };

  const handleEquipClick = (item: ShopCatalogItem) => {
    const res = onToggleEquipItem(item.id);
    if (res.ok) {
      if (res.equipped && res.replacedItemIds && res.replacedItemIds.length > 0) {
        const replacedNames = res.replacedItemIds
          .map((id) => getShopCatalogItem(id)?.name ?? id)
          .join(', ');
        showToast('info', `${item.name} seçildi (${replacedNames} çıkarıldı).`);
      } else {
        showToast(
          'info',
          res.equipped
            ? `${item.name} aktif olarak seçildi.`
            : `${item.name} seçimi kaldırıldı.`
        );
      }
    } else {
      showToast('warn', res.error || 'Seçim güncellenemedi.');
    }
  };

  const renderHelperCard = (item: ShopCatalogItem) => {
    const isOwned = ownedSet.has(item.id);
    const isEquipped = isOwned && isShopItemEquipped(goldWallet, item.id);
    const currentLevel = isOwned ? goldWallet.helperLevels[item.id] ?? 1 : 0;
    const isMaxLevel = isOwned && currentLevel >= HELPER_MAX_LEVEL;
    const upgradeCost = isOwned ? getHelperUpgradeCost(item.id, currentLevel) : null;
    const canAffordBuy = !isOwned && spendableBalance >= item.price;
    const canAffordUpgrade =
      isOwned && upgradeCost !== null && spendableBalance >= upgradeCost;
    const levelSpec = getHelperLevelSpec(item.id, Math.max(1, currentLevel));
    const tapRangeLabel = levelSpec ? formatHelperTapRange(levelSpec) : 'Her 15 dokunuşta 1';
    const effectiveInterval = getHelperShopEffectiveInterval(
      item.id,
      Math.max(1, currentLevel),
      selectedDifficulty
    );
    const supportPercent = getHelperDifficultySupportPercent(selectedDifficulty);

    return (
      <article
        key={item.id}
        data-testid={`shop-card-${item.id}`}
        data-owned={isOwned ? 'true' : 'false'}
        data-equipped={isEquipped ? 'true' : 'false'}
        data-helper-level={currentLevel}
        className={`relative flex flex-col justify-between rounded-2xl border-[2.5px] border-[#26180E] p-2.5 sm:p-3 shadow-[0_4px_0_#192723,inset_0_2px_0_rgba(255,250,235,0.6)] transition-colors ${
          isOwned || canAffordBuy
            ? 'bg-gradient-to-b from-[#F5E7CB] to-[#DFC59B]'
            : 'bg-gradient-to-b from-[#DCD2BF] to-[#C2B69E]'
        }`}
      >
        {/* Top Wooden Level Plaque for Owned Helpers (subtle gold tier shimmer at Lv 4-5) */}
        {isOwned && (
          <div
            className={`pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-md border-2 border-[#26180E] px-2.5 py-0.5 text-[10px] font-black tracking-wider whitespace-nowrap shadow-[0_2px_0_#1D140D] ${
              currentLevel >= 5
                ? 'bg-gradient-to-b from-[#E5A92A] to-[#B07114] text-[#26180E]'
                : currentLevel >= 3
                ? 'bg-gradient-to-b from-[#7C5B38] to-[#523920] text-[#FDE68A]'
                : 'bg-gradient-to-b from-[#5A4634] to-[#3B2C1F] text-[#F9ECCB]'
            }`}
          >
            SEVİYE {currentLevel}
            {currentLevel >= 5 ? ' ★' : ''}
          </div>
        )}

        <div className={isOwned ? 'pt-1.5' : ''}>
          {/* Helper Name */}
          <h3 className="text-center font-['Fredoka',sans-serif] text-[15px] sm:text-base font-extrabold leading-tight text-[#26180E] truncate">
            {item.name}
          </h3>

          {/* Inner Parchment Illustration Frame (Original Untouched Helper Sprites) */}
          <div
            className={`relative mt-1.5 flex items-center justify-center rounded-xl border-[1.5px] p-1.5 aspect-[1.15/1] transition-colors ${getHelperProgressionFrameClass(
              currentLevel,
              isOwned
            )}`}
          >
            <ShopItemArt
              itemId={item.id}
              dimmed={!isOwned && !canAffordBuy}
              className="w-[92%] h-[92%] max-w-[132px]"
            />
          </div>

          {/* Upgrade Level & 5-Dot Ladder */}
          <div className="mt-2 flex items-center justify-between gap-1 px-0.5">
            <span
              data-testid={`shop-level-label-${item.id}`}
              className="font-mono-num text-[11px] font-black text-[#26180E]"
            >
              SV. {currentLevel}/{HELPER_MAX_LEVEL}
            </span>
            <div className="flex items-center gap-1" aria-label={`Seviye ${currentLevel} / ${HELPER_MAX_LEVEL}`}>
              {[1, 2, 3, 4, 5].map((dot) => {
                const filled = dot <= currentLevel;
                return (
                  <span
                    key={dot}
                    className={`h-2.5 w-2.5 rounded-full border-[1.5px] border-[#26180E] ${
                      filled ? 'bg-[#F4BE3B]' : 'bg-[#9E8F77]/65'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Base & Difficulty-Adjusted Auto-Catch Tap Cadence */}
          <div
            data-testid={`shop-tap-range-${item.id}`}
            className="mt-1 rounded-lg bg-[#26180E]/8 px-2 py-1 text-center text-[10px] sm:text-[11px] font-bold text-[#422D1C] leading-tight"
          >
            <div>
              Temel: <span className="font-extrabold text-[#26180E]">{tapRangeLabel}</span>
            </div>
            {effectiveInterval !== null && (
              <div className="mt-0.5 text-[9.5px] sm:text-[10px] font-bold text-[#5A3F26]">
                {diffProfile.label} (%{supportPercent}):{' '}
                <span className="font-extrabold text-[#26180E]">{effectiveInterval} dokunuş</span>
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-2.5 flex flex-col gap-1.5">
          {!isOwned ? (
            canAffordBuy ? (
              <button
                type="button"
                data-testid={`shop-buy-${item.id}`}
                onClick={() => handleBuyClick(item)}
                className="flex min-h-[40px] w-full flex-col items-center justify-center rounded-xl border-2 border-[#26180E] bg-gradient-to-b from-[#FCE06C] to-[#E6AF35] px-2 py-1.5 text-[#26180E] shadow-[0_3px_0_#26180E] transition active:translate-y-[2px] active:shadow-[0_1px_0_#26180E] hover:brightness-105 cursor-pointer"
              >
                <span className="text-[11px] font-black tracking-wide leading-none">
                  SATIN AL
                </span>
                <span className="mt-0.5 inline-flex items-center gap-1 font-mono-num text-xs font-extrabold leading-none">
                  {formatGold(item.price)}
                  <ShopGoldCoinIcon className="w-3.5 h-3.5" />
                </span>
              </button>
            ) : (
              <button
                type="button"
                data-testid={`shop-insufficient-${item.id}`}
                onClick={() => handleBuyClick(item)}
                className="flex min-h-[40px] w-full flex-col items-center justify-center rounded-xl border-2 border-[#26180E]/85 bg-gradient-to-b from-[#B9B3A7] to-[#969085] px-2 py-1.5 text-[#2B241E] shadow-[0_3px_0_#26180E] transition active:translate-y-[1px] cursor-pointer"
              >
                <span className="inline-flex items-center gap-1 text-[10px] font-black tracking-wide leading-none">
                  <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                  YETERSİZ ALTIN
                </span>
                <span className="mt-0.5 inline-flex items-center gap-1 font-mono-num text-[11px] font-extrabold leading-none">
                  {formatGold(item.price)}
                  <ShopGoldCoinIcon className="w-3.5 h-3.5" />
                </span>
              </button>
            )
          ) : (
            <>
              <button
                type="button"
                data-testid={`shop-equip-${item.id}`}
                onClick={() => handleEquipClick(item)}
                className={`flex min-h-[36px] w-full items-center justify-center gap-1 rounded-xl border-2 border-[#26180E] px-2 py-1 text-[11px] font-black tracking-wide shadow-[0_3px_0_#26180E] transition active:translate-y-[2px] active:shadow-[0_1px_0_#26180E] hover:brightness-105 cursor-pointer ${
                  isEquipped
                    ? 'bg-gradient-to-b from-[#81CE83] to-[#4E9F58] text-[#172B17]'
                    : 'bg-gradient-to-b from-[#82A2B7] to-[#5E7E93] text-[#142029]'
                }`}
              >
                {isEquipped ? (
                  <>
                    <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
                    <span>SEÇİLİ</span>
                  </>
                ) : (
                  <span>SAHİP OLUNDU</span>
                )}
              </button>

              {isMaxLevel || upgradeCost === null ? (
                <div
                  data-testid={`shop-max-${item.id}`}
                  className="flex min-h-[34px] w-full items-center justify-center gap-1 rounded-xl border-2 border-[#26180E] bg-gradient-to-b from-[#D5C39F] to-[#B7A17A] px-2 py-1 text-[10px] font-black tracking-wide text-[#3B2B1A]"
                >
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>MAKS. SEVİYE</span>
                </div>
              ) : canAffordUpgrade ? (
                <button
                  type="button"
                  data-testid={`shop-upgrade-${item.id}`}
                  onClick={() => handleUpgradeClick(item)}
                  className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[#26180E] bg-gradient-to-b from-[#F7A84A] to-[#DA7A22] px-2 py-1 text-[#26180E] shadow-[0_3px_0_#26180E] transition active:translate-y-[2px] active:shadow-[0_1px_0_#26180E] hover:brightness-105 cursor-pointer"
                >
                  <ArrowUpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="text-[11px] font-black leading-none">GELİŞTİR</span>
                  <span className="inline-flex items-center gap-0.5 font-mono-num text-[11px] font-black leading-none">
                    {formatGold(upgradeCost)}
                    <ShopGoldCoinIcon className="w-3.5 h-3.5" />
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid={`shop-upgrade-insufficient-${item.id}`}
                  onClick={() => handleUpgradeClick(item)}
                  className="flex min-h-[38px] w-full flex-col items-center justify-center rounded-xl border-2 border-[#26180E]/80 bg-gradient-to-b from-[#B9B3A7] to-[#969085] px-2 py-1 text-[#2B241E] shadow-[0_2px_0_#26180E] transition cursor-pointer"
                >
                  <span className="text-[9px] font-black leading-none">
                    GELİŞTİR · YETERSİZ ALTIN
                  </span>
                  <span className="mt-0.5 inline-flex items-center gap-0.5 font-mono-num text-[11px] font-extrabold leading-none">
                    {formatGold(upgradeCost)}
                    <ShopGoldCoinIcon className="w-3 h-3" />
                  </span>
                </button>
              )}
            </>
          )}
        </div>
      </article>
    );
  };

  /** Parchment card for the 5 Active Gameplay Abilities (Yetenekler) */
  const renderAbilityCard = (item: ShopCatalogItem) => {
    if (!isAbilityId(item.id)) return null;
    const def = ABILITY_DEFINITIONS[item.id];
    const currentStock = goldWallet.abilityCharges[item.id] ?? 0;
    const isFull = currentStock >= ABILITY_MAX_CHARGES;
    const canAfford = !isFull && spendableBalance >= item.price;
    const cooldownSec = getAbilityCooldownSec(item.id, selectedDifficulty);
    const maxUsesPerLevel = getAbilityMaxUsesPerLevel(item.id, selectedDifficulty);

    return (
      <article
        key={item.id}
        data-testid={`shop-card-${item.id}`}
        data-stock={currentStock}
        className={`relative flex flex-col justify-between rounded-2xl border-[2.5px] border-[#26180E] p-2.5 sm:p-3 shadow-[0_4px_0_#192723,inset_0_2px_0_rgba(255,250,235,0.6)] transition-colors ${
          currentStock > 0 || canAfford
            ? 'bg-gradient-to-b from-[#F5E7CB] to-[#DFC59B]'
            : 'bg-gradient-to-b from-[#DCD2BF] to-[#C2B69E]'
        }`}
      >
        <div>
          {/* Name + Duration Pill */}
          <div className="flex items-start justify-between gap-1.5">
            <h4 className="font-['Fredoka',sans-serif] text-[14px] sm:text-[15px] font-extrabold leading-tight text-[#26180E] text-left">
              {item.name}
            </h4>
            <span className="shrink-0 inline-flex items-center gap-0.5 rounded-md border border-[#26180E]/40 bg-[#26180E]/10 px-1.5 py-0.5 font-mono-num text-[10px] font-black text-[#3B2616]">
              <Clock className="w-2.5 h-2.5" aria-hidden="true" />
              {def.durationSec} sn
            </span>
          </div>

          {/* Icon + Stock Overlay */}
          <div className="relative mt-1.5 flex items-center justify-center rounded-xl border-[1.5px] border-[#9A815D] bg-[#C8AF88]/75 p-2 aspect-[1.28/1]">
            <ShopItemArt
              itemId={item.id}
              dimmed={currentStock === 0 && !canAfford}
              className="w-[82%] h-[82%] max-w-[104px]"
            />
            <span
              data-testid={`shop-ability-stock-${item.id}`}
              className={`absolute right-1.5 top-1.5 rounded-md border-[1.5px] border-[#26180E] px-1.5 py-0.5 font-mono-num text-[10px] font-black shadow-[0_1.5px_0_#26180E] ${
                currentStock > 0
                  ? 'bg-[#73C175] text-[#112412]'
                  : 'bg-[#E8DAC0] text-[#4A3520]'
              }`}
            >
              Stok: {currentStock}/{ABILITY_MAX_CHARGES}
            </span>
          </div>

          {/* Clear Gameplay Effect Summary */}
          <p className="mt-2 text-[11px] font-bold leading-snug text-[#3B2616]">
            {item.description}
          </p>

          {/* Difficulty Balance Info (Cooldown & Per-Level Cap) */}
          <div className="mt-1.5 rounded-lg bg-[#26180E]/8 px-2 py-1 flex flex-wrap items-center justify-between gap-1 text-[9.5px] font-bold text-[#5A3F26]">
            <span>Bekleme: {cooldownSec} sn</span>
            <span>
              {diffProfile.label}: maks {maxUsesPerLevel}/bölüm
            </span>
          </div>
        </div>

        {/* Buy / Stock Full / Insufficient Gold Button */}
        <div className="mt-2.5">
          {isFull ? (
            <div
              data-testid={`shop-full-${item.id}`}
              className="flex min-h-[38px] w-full items-center justify-center gap-1 rounded-xl border-2 border-[#26180E] bg-gradient-to-b from-[#81CE83] to-[#4E9F58] px-2.5 py-1.5 text-[11px] font-black tracking-wide text-[#172B17]"
            >
              <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
              <span>STOK DOLU ({ABILITY_MAX_CHARGES}/{ABILITY_MAX_CHARGES})</span>
            </div>
          ) : canAfford ? (
            <button
              type="button"
              data-testid={`shop-buy-${item.id}`}
              onClick={() => handleBuyClick(item)}
              className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[#26180E] bg-gradient-to-b from-[#FCE06C] to-[#E6AF35] px-2.5 py-1.5 text-[#26180E] shadow-[0_3px_0_#26180E] transition active:translate-y-[2px] active:shadow-[0_1px_0_#26180E] hover:brightness-105 cursor-pointer"
            >
              <span className="text-[11px] font-black tracking-wide leading-none">
                {currentStock > 0 ? '+1 AL' : 'SATIN AL'}
              </span>
              <span className="inline-flex items-center gap-1 font-mono-num text-xs font-extrabold leading-none">
                {formatGold(item.price)}
                <ShopGoldCoinIcon className="w-3.5 h-3.5" />
              </span>
            </button>
          ) : (
            <button
              type="button"
              data-testid={`shop-insufficient-${item.id}`}
              onClick={() => handleBuyClick(item)}
              className="flex min-h-[38px] w-full flex-col items-center justify-center rounded-xl border-2 border-[#26180E]/85 bg-gradient-to-b from-[#B9B3A7] to-[#969085] px-2 py-1 text-[#2B241E] shadow-[0_3px_0_#26180E] transition cursor-pointer"
            >
              <span className="inline-flex items-center gap-1 text-[10px] font-black leading-none">
                <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                YETERSİZ ALTIN
              </span>
              <span className="mt-0.5 inline-flex items-center gap-1 font-mono-num text-[11px] font-extrabold leading-none">
                {formatGold(item.price)}
                <ShopGoldCoinIcon className="w-3 h-3" />
              </span>
            </button>
          )}
        </div>
      </article>
    );
  };

  const renderEffectCard = (item: ShopCatalogItem) => {
    const isOwned = ownedSet.has(item.id);
    const isEquipped = isOwned && isShopItemEquipped(goldWallet, item.id);
    const canAfford = !isOwned && spendableBalance >= item.price;
    const rarityMeta = SHOP_RARITY_META[item.rarity];

    return (
      <article
        key={item.id}
        data-testid={`shop-card-${item.id}`}
        data-owned={isOwned ? 'true' : 'false'}
        data-equipped={isEquipped ? 'true' : 'false'}
        className={`flex flex-col justify-between rounded-2xl border-[2.5px] border-[#26180E] p-2.5 sm:p-3 shadow-[0_4px_0_#192723,inset_0_2px_0_rgba(255,250,235,0.6)] transition-colors ${
          isOwned || canAfford
            ? 'bg-gradient-to-b from-[#F5E7CB] to-[#DFC59B]'
            : 'bg-gradient-to-b from-[#DCD2BF] to-[#C2B69E]'
        }`}
      >
        <div>
          <div className="flex items-start justify-between gap-1.5">
            <h4 className="font-['Fredoka',sans-serif] text-[14px] sm:text-[15px] font-extrabold leading-tight text-[#26180E] text-left">
              {item.name}
            </h4>
            <span className="shrink-0 rounded-md border border-[#26180E]/35 bg-[#26180E]/10 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-[#422D1C]">
              {rarityMeta.label}
            </span>
          </div>

          <div className="mt-2 w-full aspect-[3.55/1]">
            <ShopItemArt
              itemId={item.id}
              dimmed={!isOwned && !canAfford}
              className="w-full h-full"
            />
          </div>

          <p className="mt-1.5 text-[11px] font-semibold leading-snug text-[#46311F]">
            {item.description}
          </p>
        </div>

        <div className="mt-2.5">
          {!isOwned ? (
            canAfford ? (
              <button
                type="button"
                data-testid={`shop-buy-${item.id}`}
                onClick={() => handleBuyClick(item)}
                className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[#26180E] bg-gradient-to-b from-[#FCE06C] to-[#E6AF35] px-2.5 py-1.5 text-[#26180E] shadow-[0_3px_0_#26180E] transition active:translate-y-[2px] active:shadow-[0_1px_0_#26180E] hover:brightness-105 cursor-pointer"
              >
                <span className="text-[11px] font-black tracking-wide leading-none">
                  SATIN AL
                </span>
                <span className="inline-flex items-center gap-1 font-mono-num text-xs font-extrabold leading-none">
                  {formatGold(item.price)}
                  <ShopGoldCoinIcon className="w-3.5 h-3.5" />
                </span>
              </button>
            ) : (
              <button
                type="button"
                data-testid={`shop-insufficient-${item.id}`}
                onClick={() => handleBuyClick(item)}
                className="flex min-h-[38px] w-full flex-col items-center justify-center rounded-xl border-2 border-[#26180E]/85 bg-gradient-to-b from-[#B9B3A7] to-[#969085] px-2 py-1 text-[#2B241E] shadow-[0_3px_0_#26180E] transition cursor-pointer"
              >
                <span className="inline-flex items-center gap-1 text-[10px] font-black leading-none">
                  <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                  YETERSİZ ALTIN
                </span>
                <span className="mt-0.5 inline-flex items-center gap-1 font-mono-num text-[11px] font-extrabold leading-none">
                  {formatGold(item.price)}
                  <ShopGoldCoinIcon className="w-3 h-3" />
                </span>
              </button>
            )
          ) : (
            <button
              type="button"
              data-testid={`shop-equip-${item.id}`}
              onClick={() => handleEquipClick(item)}
              className={`flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[#26180E] px-2.5 py-1.5 text-[11px] font-black tracking-wide shadow-[0_3px_0_#26180E] transition active:translate-y-[2px] active:shadow-[0_1px_0_#26180E] hover:brightness-105 cursor-pointer ${
                isEquipped
                  ? 'bg-gradient-to-b from-[#81CE83] to-[#4E9F58] text-[#172B17]'
                  : 'bg-gradient-to-b from-[#82A2B7] to-[#5E7E93] text-[#142029]'
              }`}
            >
              {isEquipped ? (
                <>
                  <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
                  <span>SEÇİLİ</span>
                </>
              ) : (
                <span>SAHİP OLUNDU</span>
              )}
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <div
      data-testid="ghost-shop-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ghost-shop-title"
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-gradient-to-b from-[#233733] via-[#2B433B] to-[#1A2B26] text-[#26180E]"
    >
      {/* Subtle misty swamp silhouettes behind shop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden opacity-25" aria-hidden="true">
        <div className="absolute -bottom-12 -left-16 h-56 w-72 rounded-full bg-[#101E1A] blur-2xl" />
        <div className="absolute -bottom-14 -right-12 h-60 w-80 rounded-full bg-[#101E1A] blur-2xl" />
        <div className="absolute top-16 left-1/4 h-40 w-40 rounded-full bg-[#87B892]/20 blur-3xl" />
      </div>

      {/* TOP BAR: Carved-Wood Back Button, Wooden Vine Ribbon Title, Gold Balance */}
      <header className="relative z-10 shrink-0 border-b-2 border-[#162520] bg-[#1E312D]/90 px-2.5 pt-[max(0.65rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-[760px] items-center justify-between gap-2">
          <button
            type="button"
            data-testid="shop-back-btn"
            onClick={onClose}
            aria-label="Dükkândan Çık"
            title={pausedFromGameplay ? 'Oyuna Dön' : 'Geri Dön'}
            className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full border-[2.5px] border-[#26180E] bg-gradient-to-b from-[#B3885B] to-[#7D5734] text-[#FCE076] shadow-[0_3px_0_#1A1109] transition hover:brightness-110 active:translate-y-[2px] cursor-pointer"
          >
            <ChevronLeft className="h-6 w-6 stroke-[3]" aria-hidden="true" />
          </button>

          <div className="relative min-w-0 flex-1 flex justify-center">
            <div className="relative inline-flex items-center justify-center rounded-xl border-[2.5px] border-[#26180E] bg-gradient-to-b from-[#A97E51] via-[#8E653D] to-[#6E4B2B] px-3.5 py-1.5 sm:px-6 sm:py-2 shadow-[0_4px_0_#1A1109]">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 20"
                className="pointer-events-none absolute -left-2.5 -top-2 w-6 h-5"
                fill="none"
              >
                <path d="M4 16 C6 9 12 6 20 5" stroke="#26180E" strokeWidth="2.4" strokeLinecap="round" />
                <ellipse cx="9" cy="8" rx="4.2" ry="2.5" transform="rotate(-30 9 8)" fill="#629452" stroke="#26180E" strokeWidth="1.6" />
                <ellipse cx="16" cy="5.5" rx="3.8" ry="2.2" transform="rotate(15 16 5.5)" fill="#76AA61" stroke="#26180E" strokeWidth="1.5" />
              </svg>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 20"
                className="pointer-events-none absolute -right-2.5 -bottom-2 w-6 h-5 rotate-180"
                fill="none"
              >
                <path d="M4 16 C6 9 12 6 20 5" stroke="#26180E" strokeWidth="2.4" strokeLinecap="round" />
                <ellipse cx="9" cy="8" rx="4.2" ry="2.5" transform="rotate(-30 9 8)" fill="#629452" stroke="#26180E" strokeWidth="1.6" />
                <ellipse cx="16" cy="5.5" rx="3.8" ry="2.2" transform="rotate(15 16 5.5)" fill="#76AA61" stroke="#26180E" strokeWidth="1.5" />
              </svg>
              <h1
                id="ghost-shop-title"
                className="font-['Fredoka',sans-serif] text-base sm:text-xl font-extrabold tracking-wide text-[#FBE178] drop-shadow-[0_2px_0_#26180E] whitespace-nowrap"
              >
                HAYALET DÜKKÂNI
              </h1>
            </div>
          </div>

          <div
            data-testid="shop-gold-balance"
            title="Ortak Altın Cüzdanı"
            className="flex h-10 sm:h-11 shrink-0 items-center gap-1.5 rounded-xl border-[2.5px] border-[#26180E] bg-gradient-to-b from-[#A47C51] to-[#755333] px-2.5 sm:px-3 shadow-[0_3px_0_#1A1109]"
          >
            <ShopGoldCoinIcon className="w-5 h-5 shrink-0" />
            <span className="font-mono-num text-xs sm:text-sm font-black text-[#FFF5D4] tabular-nums whitespace-nowrap">
              {formatGold(displayGold)}
            </span>
          </div>
        </div>

        {/* EXACTLY 3 CARVED-WOOD CATEGORY TABS */}
        <nav
          aria-label="Dükkân sekmeleri"
          className="mx-auto mt-2.5 grid w-full max-w-[760px] grid-cols-3 gap-1.5 sm:gap-2.5"
        >
          {SHOP_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`shop-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[40px] rounded-xl border-[2.5px] border-[#26180E] px-2 py-1.5 font-['Fredoka',sans-serif] text-[11px] sm:text-sm font-extrabold tracking-wide shadow-[0_3px_0_#192723] transition cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-b from-[#ECC068] to-[#C88F37] text-[#26180E] -translate-y-[1px]'
                    : 'bg-gradient-to-b from-[#9F7E5C] to-[#775A3E] text-[#F5E7CB] hover:brightness-105'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Admin Isolation Notice / Live Feedback Toast */}
      {(isAdminTest || toast) && (
        <div className="relative z-20 mx-auto w-full max-w-[760px] px-3 pt-2">
          {isAdminTest && (
            <div className="mb-1.5 rounded-xl border-2 border-[#26180E] bg-[#5E4731] px-3 py-1.5 text-center text-[11px] font-bold text-[#FDE68A]">
              Admin Test Modu aktif — gerçek altın bakiyesi ve satın alımlar korunur.
            </div>
          )}
          {toast && (
            <div
              role="status"
              data-testid="shop-feedback-toast"
              className={`rounded-xl border-2 border-[#26180E] px-3 py-1.5 text-center text-xs font-extrabold shadow-[0_3px_0_#182521] ${
                toast.tone === 'success'
                  ? 'bg-[#73C175] text-[#142615]'
                  : toast.tone === 'info'
                  ? 'bg-[#82A7BF] text-[#112029]'
                  : 'bg-[#F1C46B] text-[#2B1B0D]'
              }`}
            >
              {toast.message}
            </div>
          )}
        </div>
      )}

      {/* SCROLLABLE SHOP CONTENT */}
      <div className="relative z-10 flex-1 overflow-y-auto overscroll-contain px-2.5 sm:px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto w-full max-w-[760px]">
          {/* TAB 1: YARDIMCI HAYALETLER (6 Helpers) */}
          {activeTab === 'helper' && (
            <section aria-label="Yardımcı Hayaletler" data-testid="shop-panel-helper">
              <div className="mb-3 flex items-center justify-center">
                <div className="rounded-xl border-2 border-[#26180E] bg-gradient-to-b from-[#A98259] to-[#7D5B3B] px-4 py-1 text-xs font-black tracking-widest text-[#FBEFD1] shadow-[0_3px_0_#192723]">
                  YARDIMCI HAYALETLER ({helpers.length})
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3.5 pt-1.5">
                {helpers.map(renderHelperCard)}
              </div>
            </section>
          )}

          {/* TAB 2: YETENEKLER (5 Active Gameplay Abilities) */}
          {activeTab === 'ability' && (
            <section
              aria-label="Aktif Yetenek Eşyaları"
              data-testid="shop-panel-ability"
              className="flex flex-col gap-3"
            >
              <div className="flex flex-col items-center gap-2">
                <div className="rounded-xl border-2 border-[#26180E] bg-gradient-to-b from-[#A98259] to-[#7D5B3B] px-4 py-1 text-xs font-black tracking-widest text-[#FBEFD1] shadow-[0_3px_0_#192723]">
                  AKTİF YETENEKLER ({abilities.length})
                </div>
                <div className="flex w-full items-center gap-2 rounded-2xl border-2 border-[#26180E] bg-[#F5E7CB]/95 px-3 py-2 text-xs font-bold text-[#3B2616] shadow-[0_3px_0_#192723]">
                  <Zap className="h-4 w-4 shrink-0 text-[#C27803]" aria-hidden="true" />
                  <span>
                    Satın aldığın yetenekler oyun sırasında alt çubukta görünür. Aktif etmek için dokunman yeterli!
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3.5">
                {abilities.map(renderAbilityCard)}
              </div>
            </section>
          )}

          {/* TAB 3: EFEKTLER (5 Catch & Motion Effects) */}
          {activeTab === 'effect' && (
            <section aria-label="Efekt Koleksiyonu" data-testid="shop-panel-effect">
              <div className="mb-3 flex flex-col items-center gap-2">
                <div className="rounded-xl border-2 border-[#26180E] bg-gradient-to-b from-[#A98259] to-[#7D5B3B] px-4 py-1 text-xs font-black tracking-widest text-[#FBEFD1] shadow-[0_3px_0_#192723]">
                  YAKALAMA VE HAREKET EFEKTLERİ
                </div>
                {onToggleEffectsEnabled && (
                  <div className="flex w-full items-center justify-between gap-2 rounded-2xl border-2 border-[#26180E] bg-[#F5E7CB]/95 px-3 py-2 shadow-[0_3px_0_#192723]">
                    <span className="text-xs font-extrabold text-[#26180E]">
                      Görsel yakalama ve hareket efektleri
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={effectsEnabled}
                      data-testid="shop-effects-toggle"
                      onClick={onToggleEffectsEnabled}
                      className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-xl border-2 border-[#26180E] px-3 py-1 text-xs font-black shadow-[0_2px_0_#26180E] cursor-pointer whitespace-nowrap ${
                        effectsEnabled
                          ? 'bg-gradient-to-b from-[#81C97F] to-[#5AA65A] text-[#112412]'
                          : 'bg-gradient-to-b from-[#BDB3A2] to-[#988E7D] text-[#2A2218]'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{effectsEnabled ? 'Efektler: Açık' : 'Efektler: Kapalı'}</span>
                    </button>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {effects.map(renderEffectCard)}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Child-Friendly Clear Price & Accidental-Purchase Confirmation Overlay */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shop-confirm-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPendingConfirm(null);
            }
          }}
        >
          <div
            data-testid="shop-purchase-confirm-modal"
            className="w-full max-w-[360px] rounded-2xl border-[3px] border-[#26180E] bg-gradient-to-b from-[#F5E7CB] to-[#DFC59B] p-4 sm:p-5 text-[#26180E] shadow-[0_8px_0_#192723]"
          >
            <div className="flex items-center justify-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#5A3F26]">
              <ShieldCheck className="w-4 h-4 text-[#2F7D3E]" aria-hidden="true" />
              <span>
                {pendingConfirm.kind === 'buy'
                  ? 'Açık Fiyat · Satın Alma Onayı'
                  : 'Açık Fiyat · Geliştirme Onayı'}
              </span>
            </div>

            <div className="mt-3 flex flex-col items-center text-center">
              <div className="w-24 h-20 rounded-xl border-2 border-[#9A815D] bg-[#C8AF88]/75 flex items-center justify-center p-2">
                <ShopItemArt itemId={pendingConfirm.item.id} className="w-full h-full" />
              </div>
              <h3
                id="shop-confirm-title"
                className="mt-2.5 font-['Fredoka',sans-serif] text-lg font-extrabold text-[#26180E]"
              >
                {pendingConfirm.item.name}
              </h3>
              {pendingConfirm.kind === 'upgrade' && pendingConfirm.nextLevel && (
                <p className="text-xs font-bold text-[#5A3F26]">
                  Seviye {pendingConfirm.currentLevel} → Seviye {pendingConfirm.nextLevel}
                </p>
              )}
            </div>

            <div className="mt-3 rounded-xl border-2 border-[#9A815D] bg-[#FFF7E6]/85 p-3 space-y-1.5 font-mono-num text-xs">
              <div className="flex items-center justify-between">
                <span className="font-sans font-bold text-[#5A3F26]">Net Fiyat:</span>
                <span
                  data-testid="shop-confirm-price"
                  className="inline-flex items-center gap-1 text-sm font-black text-[#26180E]"
                >
                  {formatGold(pendingConfirm.price)} Altın
                  <ShopGoldCoinIcon className="w-4 h-4" />
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#5A3F26]">
                <span className="font-sans font-semibold">Mevcut Bakiye:</span>
                <span className="font-bold">{formatGold(spendableBalance)} Altın</span>
              </div>
              <div className="flex items-center justify-between text-[11px] border-t border-[#9A815D]/50 pt-1.5 text-[#26180E]">
                <span className="font-sans font-bold">İşlem Sonrası:</span>
                <span className="font-black text-[#1E6A30]">
                  {formatGold(Math.max(0, spendableBalance - pendingConfirm.price))} Altın
                </span>
              </div>
            </div>

            {parentalPurchaseProtection && (
              <p className="mt-2 text-center text-[11px] font-bold text-[#422D1C]">
                Ebeveyn kilidi açık: Onaydan sonra yetişkin doğrulaması istenecek.
              </p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="shop-confirm-cancel"
                onClick={() => setPendingConfirm(null)}
                className="min-h-[42px] rounded-xl border-2 border-[#26180E] bg-gradient-to-b from-[#CFC4B0] to-[#B0A28B] px-3 py-2 text-xs font-black text-[#26180E] shadow-[0_3px_0_#26180E] cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                data-testid="shop-confirm-submit"
                onClick={handleConfirmPendingAction}
                className="min-h-[42px] rounded-xl border-2 border-[#26180E] bg-gradient-to-b from-[#81CE83] to-[#4E9F58] px-3 py-2 text-xs font-black text-[#122614] shadow-[0_3px_0_#26180E] cursor-pointer"
              >
                {pendingConfirm.kind === 'buy' ? 'Onayla ve Al' : 'Onayla ve Geliştir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
