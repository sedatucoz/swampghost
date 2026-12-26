import React, { useEffect, useRef } from 'react';
import {
  ArrowUpCircle,
  Check,
  Clock,
  Crown,
  Flame,
  Lock,
  RefreshCw,
  Sparkles,
  Target,
  X,
  Zap,
} from 'lucide-react';
import type { CatalogHelperId, ShopPurchaseLockResult } from '../game/economyConfig';
import { DIFFICULTY_PROFILES } from '../game/difficulty';
import type {
  GooglePlayDragonFullEvolutionStoreProduct,
  GooglePlayDragonSingleUpgradeStoreProduct,
  GooglePlayDragonStoreCatalog,
  GooglePlayProductId,
} from '../game/googlePlayBilling';
import {
  buildHelperFiveStageProfile,
  type HelperStageDetailEntry,
} from '../game/helperStageDetails';
import { ShopGoldCoinIcon, SwampCrystalIcon } from './ShopItemArt';

export interface HelperEvolutionDetailModalProps {
  readonly open: boolean;
  readonly helperId: CatalogHelperId | null;
  readonly owned: boolean;
  readonly equipped: boolean;
  readonly currentLevel: number;
  readonly goldBalance: number;
  readonly crystalBalance: number;
  readonly purchaseLock: ShopPurchaseLockResult | null;
  readonly dragonCatalog?: GooglePlayDragonStoreCatalog;
  readonly billingBusyProductId?: GooglePlayProductId | null;
  readonly onBuyCatalogHelper?: (helperId: CatalogHelperId) => void;
  readonly onUpgradeCatalogHelper?: (helperId: CatalogHelperId) => void;
  readonly onToggleEquipHelper?: (helperId: CatalogHelperId) => void;
  readonly onBuyDragonStarter?: () => void;
  readonly onBuyDragonSingleUpgrade?: (
    offer: GooglePlayDragonSingleUpgradeStoreProduct
  ) => void;
  readonly onBuyDragonFullEvolution?: (
    offer: GooglePlayDragonFullEvolutionStoreProduct
  ) => void;
  readonly billingRestoring?: boolean;
  readonly onRestorePurchases?: () => void;
  readonly adminSandboxFreeBuy?: boolean;
  readonly onClose: () => void;
}

function formatNumber(n: number): string {
  return Math.max(0, Math.floor(n)).toLocaleString('tr-TR');
}

export function HelperEvolutionDetailModal({
  open,
  helperId,
  owned,
  equipped,
  currentLevel,
  goldBalance,
  crystalBalance,
  purchaseLock,
  dragonCatalog,
  billingBusyProductId = null,
  onBuyCatalogHelper,
  onUpgradeCatalogHelper,
  onToggleEquipHelper,
  onBuyDragonStarter,
  onBuyDragonSingleUpgrade,
  onBuyDragonFullEvolution,
  billingRestoring = false,
  onRestorePurchases,
  adminSandboxFreeBuy = false,
  onClose,
}: HelperEvolutionDetailModalProps) {
  const actionLockRef = useRef(false);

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

  if (!open || !helperId) return null;

  const profile = buildHelperFiveStageProfile(helperId, {
    owned,
    equipped,
    currentLevel,
  });

  const def = profile.definition;
  const isGoldCurrency = def.currency === 'gold';
  const canAffordBuy =
    adminSandboxFreeBuy || (isGoldCurrency ? goldBalance >= def.price : crystalBalance >= def.price);
  const isPurchaseLocked = !adminSandboxFreeBuy && Boolean(purchaseLock && !purchaseLock.allowed);

  const nextCost = profile.nextUpgradeCost;
  const canAffordUpgrade =
    adminSandboxFreeBuy ||
    (nextCost !== null &&
      goldBalance >= nextCost.gold &&
      (nextCost.crystal <= 0 || crystalBalance >= nextCost.crystal));

  const dragonNextSingle = profile.isDragon ? dragonCatalog?.nextSingleUpgrade ?? null : null;
  const dragonFullPack = profile.isDragon ? dragonCatalog?.fullEvolutionPack ?? null : null;
  const dragonStarter = profile.isDragon ? dragonCatalog?.starterPack ?? null : null;

  const runGuardedAction = (fn: () => void) => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    try {
      fn();
    } finally {
      window.setTimeout(() => {
        actionLockRef.current = false;
      }, 260);
    }
  };

  const renderStageStatusBadge = (stage: HelperStageDetailEntry) => {
    switch (stage.status) {
      case 'current':
        return (
          <span
            data-testid={`helper-stage-status-${stage.level}`}
            className="inline-flex items-center gap-1 rounded-md border border-[#FCD34D]/80 bg-[#3B2608] px-1.5 py-0.5 text-[9.5px] font-black text-[#FEF08A] shrink-0"
          >
            <Sparkles className="w-2.5 h-2.5" />
            {stage.statusLabel}
          </span>
        );
      case 'completed':
        return (
          <span
            data-testid={`helper-stage-status-${stage.level}`}
            className="inline-flex items-center gap-1 rounded-md border border-[#34D399]/60 bg-[#0A2E24] px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#A7F3D0] shrink-0"
          >
            <Check className="w-2.5 h-2.5" />
            {stage.statusLabel}
          </span>
        );
      case 'next':
        return (
          <span
            data-testid={`helper-stage-status-${stage.level}`}
            className="inline-flex items-center gap-1 rounded-md border border-[#38BDF8]/65 bg-[#0C2636] px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#BAE6FD] shrink-0"
          >
            <ArrowUpCircle className="w-2.5 h-2.5" />
            {stage.statusLabel}
          </span>
        );
      default:
        return (
          <span
            data-testid={`helper-stage-status-${stage.level}`}
            className="inline-flex items-center gap-1 rounded-md border border-[#334E56] bg-[#0B181E] px-1.5 py-0.5 text-[9.5px] font-bold text-[#8FA8A2] shrink-0"
          >
            <Lock className="w-2.5 h-2.5" />
            {stage.statusLabel}
          </span>
        );
    }
  };

  return (
    <div
      data-testid="helper-evolution-detail-modal"
      data-helper-id={helperId}
      role="dialog"
      aria-modal="true"
      aria-label={`${def.name} 5 Aşamalı Gelişim ve Saldırı Bilgisi`}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#030A0D]/86 backdrop-blur-[5px] p-2 sm:p-4 pointer-events-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="relative w-full max-w-[680px] max-h-[92dvh] flex flex-col rounded-[22px] p-[2px] bg-gradient-to-b from-[#EED081] via-[#B48A3E] to-[#6B5022] shadow-[0_24px_64px_rgba(0,0,0,0.85)]">
        <div className="relative flex-1 min-h-0 flex flex-col rounded-[20px] bg-gradient-to-b from-[#0E2028] via-[#0B191F] to-[#081317] text-[#F2F6F3] overflow-hidden">
          {/* HEADER: Active Ghost Preview + Name + Level Badge + Close */}
          <header className="shrink-0 px-3.5 sm:px-5 pt-3 pb-3 border-b border-[#D6AE5A]/25 bg-[#09151B]/95">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="relative w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-2xl border-2 bg-gradient-to-b from-[#132933] to-[#09151B] flex items-center justify-center shrink-0 overflow-hidden"
                  style={{ borderColor: `${def.accentColor}99` }}
                >
                  <img
                    src={profile.activeStage.spritePath}
                    alt={`${def.name} ${profile.activeStage.stageLabel}`}
                    data-testid="helper-detail-hero-sprite"
                    className="w-14 h-14 sm:w-16 sm:h-16 object-contain p-0.5 select-none"
                  />
                  <span
                    data-testid="helper-detail-level-pill"
                    className="absolute bottom-0.5 right-0.5 rounded bg-[#071318]/95 border border-[#E5BE67]/65 px-1.5 py-[1px] text-[8.5px] font-black text-[#FDE68A] leading-none"
                  >
                    {owned ? `Sv.${profile.currentLevel}/5` : '5 Aşama'}
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h2
                      data-testid="helper-detail-title"
                      className="text-sm sm:text-base font-extrabold text-[#F8E7B9] leading-tight"
                    >
                      {def.name}
                    </h2>
                    <span className="inline-flex items-center gap-0.5 rounded-md border border-[#E5BE67]/45 bg-[#1B1F16] px-1.5 py-0.5 text-[9px] font-extrabold text-[#FDE68A]">
                      {profile.isDragon ? (
                        <>
                          <Flame className="w-2.5 h-2.5 text-[#FB923C]" />
                          Efsanevi Premium
                        </>
                      ) : def.tier === 'basic' ? (
                        'Temel Yardımcı'
                      ) : (
                        <>
                          <Crown className="w-2.5 h-2.5 text-[#38BDF8]" />
                          Gelişmiş Yardımcı
                        </>
                      )}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] font-bold text-[#6EE7B7] leading-snug">
                    {profile.activeStage.attackTitle} · {profile.activeStage.cadenceLabel}
                  </p>
                  <p className="mt-0.5 text-[10px] text-[#9BBAB0] leading-snug line-clamp-2">
                    {def.description}
                  </p>
                </div>
              </div>

              <button
                type="button"
                data-testid="helper-detail-close-btn"
                onClick={onClose}
                aria-label="Yardımcı detayını kapat"
                className="w-9 h-9 rounded-xl border border-[#D6AE5A]/45 bg-[#12262F] hover:bg-[#193440] active:scale-95 text-[#F6E2A9] flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 5-Stage Visual Strip Overview (All 5 Sprites Together At A Glance) */}
            <div
              data-testid="helper-detail-stage-strip"
              className="mt-2.5 grid grid-cols-5 gap-1.5"
            >
              {profile.stages.map((stage) => {
                const isCurrent = stage.status === 'current';
                const isCompleted = stage.status === 'completed';
                const isNext = stage.status === 'next';
                return (
                  <div
                    key={stage.level}
                    data-testid={`helper-strip-stage-${stage.level}`}
                    className={`rounded-xl border p-1 flex flex-col items-center text-center ${
                      isCurrent
                        ? 'border-[#FCD34D] bg-[#2D1E0B]/90 shadow-[0_0_12px_rgba(251,191,36,0.26)]'
                        : isCompleted
                        ? 'border-[#34D399]/60 bg-[#0C2620]/90'
                        : isNext
                        ? 'border-[#38BDF8]/55 bg-[#0C202E]/90'
                        : 'border-[#273E46] bg-[#09151B]/85 opacity-85'
                    }`}
                  >
                    <img
                      src={stage.spritePath}
                      alt={`${def.name} ${stage.stageLabel}`}
                      className="w-9 h-9 sm:w-11 sm:h-11 object-contain select-none"
                    />
                    <span
                      className={`mt-0.5 text-[8.5px] font-black leading-none ${
                        isCurrent
                          ? 'text-[#FEF08A]'
                          : isCompleted
                          ? 'text-[#A7F3D0]'
                          : isNext
                          ? 'text-[#BAE6FD]'
                          : 'text-[#8DA8A1]'
                      }`}
                    >
                      Sv.{stage.level}
                    </span>
                  </div>
                );
              })}
            </div>
            {/* Real Dragon Level 5 Price Info Bar (sourced directly from economyConfig / Play catalog) */}
            {profile.isDragon && (
              <div
                data-testid="helper-detail-dragon-level5-price"
                className="mt-2 rounded-xl border border-[#F59E0B]/55 bg-gradient-to-r from-[#2A1609]/95 via-[#1F120C]/95 to-[#2A1609]/95 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px]"
              >
                <span className="font-extrabold text-[#FDE68A] inline-flex items-center gap-1">
                  <Flame className="w-3 h-3 text-[#FB923C]" />
                  Seviye 5 Fiyatı:
                </span>
                <span className="font-mono-num font-black text-[#FFF7D6]">
                  Sv.4→5:{' '}
                  {dragonCatalog?.nextSingleUpgrade?.toLevel === 5
                    ? dragonCatalog.nextSingleUpgrade.displayPrice
                    : '239,99 TL'}{' '}
                  · Tam Gelişim (Sv.5):{' '}
                  {dragonCatalog?.fullEvolutionPack?.displayPrice ?? '529,99 TL'}
                </span>
              </div>
            )}
          </header>

          {/* SCROLLABLE 5-STAGE FULL EVOLUTION CARDS (Sprite + Stage Name + Attack Shape + Ability/Area Info) */}
          <div
            data-testid="helper-detail-stages-list"
            className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-3 space-y-2.5"
          >
            {profile.stages.map((stage) => {
              const isCurrent = stage.status === 'current';
              const isCompleted = stage.status === 'completed';
              const isNext = stage.status === 'next';

              return (
                <article
                  key={stage.level}
                  data-testid={`helper-detail-stage-${stage.level}`}
                  data-stage-status={stage.status}
                  className={`rounded-2xl border p-2.5 sm:p-3 transition ${
                    isCurrent
                      ? 'border-[#FCD34D]/85 bg-gradient-to-r from-[#271C0D]/95 via-[#15242A]/95 to-[#0D1E25]/95 shadow-[0_6px_20px_rgba(251,191,36,0.16)]'
                      : isCompleted
                      ? 'border-[#34D399]/50 bg-gradient-to-r from-[#0C2722]/95 to-[#0B1C22]/95'
                      : isNext
                      ? 'border-[#38BDF8]/55 bg-gradient-to-r from-[#0D2331]/95 to-[#0B1A23]/95'
                      : 'border-[#253B43] bg-[#0A171D]/90'
                  }`}
                >
                  <div className="flex items-start gap-2.5 sm:gap-3">
                    {/* Authentic Level Sprite */}
                    <div
                      className={`relative w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-xl border flex items-center justify-center shrink-0 overflow-hidden ${
                        isCurrent
                          ? 'border-[#FCD34D]/80 bg-[#1B160B]'
                          : isCompleted
                          ? 'border-[#34D399]/55 bg-[#091F1B]'
                          : isNext
                          ? 'border-[#38BDF8]/55 bg-[#0A1C27]'
                          : 'border-[#2B434B] bg-[#081319]'
                      }`}
                    >
                      <img
                        src={stage.spritePath}
                        alt={`${def.name} ${stage.stageLabel} - ${stage.stageName}`}
                        data-testid={`helper-stage-img-${stage.level}`}
                        loading="lazy"
                        className={`w-14 h-14 sm:w-16 sm:h-16 object-contain p-0.5 select-none ${
                          stage.status === 'locked' ? 'opacity-90' : ''
                        }`}
                      />
                    </div>

                    {/* Stage Name, Attack Shape & Real Combat Details */}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center justify-between gap-1.5 flex-wrap">
                        <div className="min-w-0">
                          <span className="text-[10px] font-black uppercase tracking-wider text-[#E5BE67]">
                            {stage.stageLabel}
                          </span>
                          <h3 className="text-xs sm:text-[13.5px] font-extrabold text-[#F9EBC3] leading-tight">
                            {stage.stageName}
                          </h3>
                        </div>
                        {renderStageStatusBadge(stage)}
                      </div>

                      {/* Attack Shape Highlight */}
                      <div className="rounded-lg border border-[#2C4B55]/80 bg-[#08151B]/90 px-2 py-1">
                        <p className="text-[10.5px] sm:text-[11.5px] font-extrabold text-[#FDE68A] leading-snug">
                          Saldırı Şekli: {stage.attackTitle}
                        </p>
                      </div>

                      {/* Real Cadence, Target & Area-of-Effect Pills */}
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-[#CBE0D9]">
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#11262E] border border-[#26444E] px-1.5 py-0.5">
                          <Clock className="w-3 h-3 text-[#6EE7B7] shrink-0" />
                          {stage.cadenceLabel}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#11262E] border border-[#26444E] px-1.5 py-0.5">
                          <Target className="w-3 h-3 text-[#38BDF8] shrink-0" />
                          {stage.targetSummary}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#11262E] border border-[#26444E] px-1.5 py-0.5">
                          <Zap className="w-3 h-3 text-[#FBBF24] shrink-0" />
                          {stage.areaEffectLabel}
                        </span>
                      </div>

                      {/* Special Abilities List */}
                      <div className="space-y-0.5">
                        {stage.specialEffects.map((effect, idx) => (
                          <p
                            key={`${stage.level}-${idx}`}
                            className="text-[10.5px] leading-snug text-[#A7C5BC]"
                          >
                            • {effect}
                          </p>
                        ))}
                      </div>

                      {/* Stage Cost Info (when stage > 1 and not yet completed/current) */}
                      {stage.level > 1 && (stage.status === 'next' || stage.status === 'locked') && (
                        <div className="pt-0.5 flex items-center flex-wrap gap-1.5 text-[9.5px] font-extrabold">
                          {profile.isDragon && stage.dragonPriceToReachLabel ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-[#F59E0B]/45 bg-[#2A180A] px-1.5 py-0.5 text-[#FDE68A]">
                              Google Play Gelişim · {stage.dragonPriceToReachLabel}
                            </span>
                          ) : stage.costToReachFromPrevious ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-[#D6AE5A]/35 bg-[#16211B] px-1.5 py-0.5 text-[#EED081]">
                              <span>Geliştirme Bedeli:</span>
                              <ShopGoldCoinIcon className="w-3 h-3" />
                              <span className="font-mono-num">
                                {formatNumber(stage.costToReachFromPrevious.gold)}
                              </span>
                              {stage.costToReachFromPrevious.crystal > 0 && (
                                <>
                                  <span>+</span>
                                  <SwampCrystalIcon className="w-3 h-3" />
                                  <span className="font-mono-num text-[#6EE7B7]">
                                    {formatNumber(stage.costToReachFromPrevious.crystal)}
                                  </span>
                                </>
                              )}
                            </span>
                          ) : null}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* STICKY FOOTER: Real Manual Purchase / Equip / Upgrade Controls */}
          <footer className="shrink-0 px-3.5 sm:px-5 py-2.5 border-t border-[#D6AE5A]/25 bg-[#09151B]/95 flex flex-wrap items-center gap-2">
            {!owned ? (
              profile.isDragon ? (
                <div className="flex-1 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="helper-detail-buy-dragon-btn"
                    disabled={
                      !onBuyDragonStarter ||
                      (dragonStarter !== null && billingBusyProductId === dragonStarter.productId)
                    }
                    onClick={() => runGuardedAction(() => onBuyDragonStarter?.())}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-b from-[#FDE68A] via-[#F59E0B] to-[#C2410C] text-[#220E04] text-xs font-black shadow hover:brightness-105 active:scale-95 transition cursor-pointer disabled:opacity-60"
                  >
                    {dragonStarter && billingBusyProductId === dragonStarter.productId
                      ? 'Doğrulanıyor...'
                      : `Efsanevi Ejderha Paketi · ${dragonStarter?.displayPrice ?? '249,99 TL'}`}
                  </button>
                  {onRestorePurchases && (
                    <button
                      type="button"
                      data-testid="shop-dragon-restore-btn"
                      disabled={billingRestoring}
                      onClick={onRestorePurchases}
                      className="py-2.5 px-3 rounded-xl bg-[#13262E] border border-[#36545D] text-[#C8DFD8] text-[11px] font-bold hover:bg-[#19333D] transition cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-1"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${billingRestoring ? 'animate-spin' : ''}`} />
                      Geri Yükle
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="helper-detail-buy-btn"
                  disabled={isPurchaseLocked || !onBuyCatalogHelper}
                  onClick={() => runGuardedAction(() => onBuyCatalogHelper?.(helperId))}
                  className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    isPurchaseLocked
                      ? 'bg-[#122026] border border-[#2C424B] text-[#7D9793] cursor-not-allowed'
                      : canAffordBuy
                      ? isGoldCurrency
                        ? 'bg-gradient-to-b from-[#EED081] to-[#C29336] text-[#1A1308] hover:brightness-105 active:scale-95'
                        : 'bg-gradient-to-b from-[#10B981] to-[#047857] text-[#ECFDF5] hover:brightness-110 active:scale-95'
                      : 'bg-[#18252B] border border-[#3E4F55] text-[#B7C7C3]'
                  }`}
                >
                  {isPurchaseLocked ? (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>
                        {purchaseLock?.reason ??
                          `Seviye ${def.unlockLevel} · ${DIFFICULTY_PROFILES[def.requiredDifficulty].label} gerekli`}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>Satın Al</span>
                      {isGoldCurrency ? (
                        <ShopGoldCoinIcon className="w-4 h-4" />
                      ) : (
                        <SwampCrystalIcon className="w-4 h-4" />
                      )}
                      <span className="font-mono-num">{formatNumber(def.price)}</span>
                    </>
                  )}
                </button>
              )
            ) : (
              <>
                {onToggleEquipHelper && (
                  <button
                    type="button"
                    data-testid="helper-detail-equip-btn"
                    onClick={() => runGuardedAction(() => onToggleEquipHelper(helperId))}
                    className={`py-2 px-3 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                      equipped
                        ? 'bg-[#0C362C] border border-[#34D399]/70 text-[#A7F3D0]'
                        : 'bg-[#152B33] border border-[#34D399]/40 text-[#D4E7E0] hover:bg-[#1B3842]'
                    }`}
                  >
                    {equipped ? 'Aktif Yardımcı ✓' : 'Aktif Yap'}
                  </button>
                )}

                {profile.isMaxLevel ? (
                  <div
                    data-testid="helper-detail-max-badge"
                    className="flex-1 py-2 px-3 rounded-xl border border-[#34D399]/50 bg-[#0A2B23] text-center text-xs font-extrabold text-[#A7F3D0]"
                  >
                    Maksimum Seviye (5/5) ✓
                  </div>
                ) : profile.isDragon ? (
                  <div className="flex-1 flex flex-wrap items-center gap-1.5">
                    {dragonNextSingle && onBuyDragonSingleUpgrade && (
                      <button
                        type="button"
                        data-testid="helper-detail-dragon-upgrade-btn"
                        disabled={billingBusyProductId === dragonNextSingle.productId}
                        onClick={() =>
                          runGuardedAction(() => onBuyDragonSingleUpgrade(dragonNextSingle))
                        }
                        className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-b from-[#FDE68A] to-[#D97706] text-[#241005] text-xs font-black hover:brightness-105 active:scale-95 transition cursor-pointer disabled:opacity-60"
                      >
                        {billingBusyProductId === dragonNextSingle.productId
                          ? 'Doğrulanıyor...'
                          : `Sv.${dragonNextSingle.fromLevel} → Sv.${dragonNextSingle.toLevel} · ${dragonNextSingle.displayPrice}`}
                      </button>
                    )}
                    {dragonFullPack && onBuyDragonFullEvolution && (
                      <button
                        type="button"
                        data-testid="helper-detail-dragon-full-btn"
                        disabled={billingBusyProductId === dragonFullPack.productId}
                        onClick={() =>
                          runGuardedAction(() => onBuyDragonFullEvolution(dragonFullPack))
                        }
                        className="py-2 px-2.5 rounded-xl bg-gradient-to-b from-[#10B981] to-[#047857] text-[#ECFDF5] text-[11px] font-black hover:brightness-110 active:scale-95 transition cursor-pointer disabled:opacity-60"
                      >
                        {billingBusyProductId === dragonFullPack.productId
                          ? '...'
                          : `Tam Gelişim · ${dragonFullPack.displayPrice}`}
                      </button>
                    )}
                  </div>
                ) : nextCost ? (
                  <button
                    type="button"
                    data-testid="helper-detail-upgrade-btn"
                    onClick={() => runGuardedAction(() => onUpgradeCatalogHelper?.(helperId))}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      profile.upgradePricingApproved && canAffordUpgrade
                        ? 'bg-gradient-to-b from-[#34D399] to-[#059669] text-[#04241B] hover:brightness-105 active:scale-95'
                        : 'bg-[#16272E] border border-[#E5BE67]/40 text-[#EED081] hover:bg-[#1D323B]'
                    }`}
                  >
                    <ArrowUpCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {adminSandboxFreeBuy
                        ? `Sv.${nextCost.fromLevel} → Sv.${nextCost.toLevel} Ücretsiz Geliştir (Admin)`
                        : profile.upgradePricingApproved
                        ? `Sv.${nextCost.fromLevel} → Sv.${nextCost.toLevel} Geliştir`
                        : `Sv.${nextCost.fromLevel} → Sv.${nextCost.toLevel} (Onay Bekliyor)`}
                    </span>
                    <ShopGoldCoinIcon className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-mono-num">{formatNumber(nextCost.gold)}</span>
                    {nextCost.crystal > 0 && (
                      <>
                        <span>+</span>
                        <SwampCrystalIcon className="w-3.5 h-3.5 shrink-0" />
                        <span className="font-mono-num text-[#6EE7B7]">
                          {formatNumber(nextCost.crystal)}
                        </span>
                      </>
                    )}
                  </button>
                ) : null}
              </>
            )}
          </footer>
        </div>
      </div>
    </div>
  );
}
