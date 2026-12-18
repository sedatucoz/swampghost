import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  X,
} from 'lucide-react';
import {
  type ClientPurchaseRecord,
  type GooglePlayCrystalPackId,
  type GooglePlayCrystalStoreProduct,
  type GooglePlayGoldPackId,
  type GooglePlayStoreProduct,
  mergeCatalogWithStoreProducts,
  mergeCrystalStoreProducts,
  type ServerBillingStatusResponse,
} from '../game/googlePlayBilling';
import { ShopGoldCoinIcon, SwampCrystalIcon } from './ShopItemArt';

export type ParentalGateMode = 'verify_action' | 'real_money_store';
export type GooglePlayPackagesSection = 'gold' | 'crystal';

type SelectedGooglePlayPack =
  | { readonly kind: 'gold'; readonly product: GooglePlayStoreProduct }
  | { readonly kind: 'crystal'; readonly product: GooglePlayCrystalStoreProduct };

export interface ParentalGateModalProps {
  open: boolean;
  mode: ParentalGateMode;
  initialSection?: GooglePlayPackagesSection;
  actionTitle?: string;
  actionDescription?: string;
  onVerified?: () => void;
  onClose: () => void;
  /** Stage 11 Google Play Billing props (Android-only live pricing & server-verified purchase) */
  isAndroidGooglePlay?: boolean;
  isAdminTest?: boolean;
  storeProducts?: readonly GooglePlayStoreProduct[];
  crystalStoreProducts?: readonly GooglePlayCrystalStoreProduct[];
  serverBillingStatus?: ServerBillingStatusResponse | null;
  purchaseRecords?: readonly ClientPurchaseRecord[];
  billingBusy?: boolean;
  billingNotice?: { readonly tone: 'success' | 'info' | 'warning' | 'error'; readonly text: string } | null;
  onPurchaseGooglePlayPack?: (productId: GooglePlayGoldPackId) => Promise<void>;
  onPurchaseGooglePlayCrystalPack?: (productId: GooglePlayCrystalPackId) => Promise<void>;
  onRestoreGooglePlayPurchases?: () => Promise<void>;
}

const STATUS_BADGE_MAP: Readonly<
  Record<ClientPurchaseRecord['status'], { readonly label: string; readonly cls: string }>
> = Object.freeze({
  verified_credited: {
    label: 'Doğrulandı',
    cls: 'bg-[#DCFCE7] border-[#1F5E3B]/50 text-[#14532D]',
  },
  pending: {
    label: 'Beklemede',
    cls: 'bg-[#FEF3C7] border-[#D97706]/50 text-[#92400E]',
  },
  awaiting_server_verification: {
    label: 'Doğrulama Bekliyor',
    cls: 'bg-[#FEF3C7] border-[#D97706]/50 text-[#92400E]',
  },
  canceled: {
    label: 'İptal Edildi',
    cls: 'bg-[#F3F4F6] border-[#9CA3AF]/60 text-[#374151]',
  },
  refunded: {
    label: 'İade Edildi',
    cls: 'bg-[#FEE2E2] border-[#B91C1C]/40 text-[#991B1B]',
  },
  voided: {
    label: 'Geçersiz',
    cls: 'bg-[#FEE2E2] border-[#B91C1C]/40 text-[#991B1B]',
  },
  invalid: {
    label: 'Reddedildi',
    cls: 'bg-[#FEE2E2] border-[#B91C1C]/40 text-[#991B1B]',
  },
});

export function ParentalGateModal({
  open,
  mode,
  initialSection = 'gold',
  actionTitle = 'Ebeveyn Doğrulaması',
  actionDescription = 'Devam etmek için bir yetişkinin aşağıdaki soruyu yanıtlaması gerekir.',
  onVerified,
  onClose,
  isAndroidGooglePlay = false,
  isAdminTest = false,
  storeProducts,
  crystalStoreProducts,
  serverBillingStatus = null,
  purchaseRecords = [],
  billingBusy = false,
  billingNotice = null,
  onPurchaseGooglePlayPack,
  onPurchaseGooglePlayCrystalPack,
  onRestoreGooglePlayPurchases,
}: ParentalGateModalProps) {
  const [selectedPkg, setSelectedPkg] = useState<SelectedGooglePlayPack | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLDivElement | null>(null);
  const goldSectionRef = useRef<HTMLElement | null>(null);
  const crystalSectionRef = useRef<HTMLElement | null>(null);

  const effectiveProducts =
    storeProducts && storeProducts.length > 0
      ? storeProducts
      : mergeCatalogWithStoreProducts([], false);

  const effectiveCrystalProducts =
    crystalStoreProducts && crystalStoreProducts.length > 0
      ? crystalStoreProducts
      : mergeCrystalStoreProducts([], false);

  useEffect(() => {
    if (!open) return;
    setSelectedPkg(null);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !billingBusy) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, billingBusy, onClose]);

  useEffect(() => {
    if (!open) return;

    const applyTargetScroll = () => {
      const container = scrollContainerRef.current;
      if (!container) return;

      if (initialSection === 'crystal' && crystalSectionRef.current) {
        const headerHeight = headerRef.current?.offsetHeight ?? 62;
        const containerRect = container.getBoundingClientRect();
        const sectionRect = crystalSectionRef.current.getBoundingClientRect();
        const targetTop = Math.max(
          0,
          container.scrollTop + (sectionRect.top - containerRect.top) - headerHeight - 10
        );
        container.scrollTop = targetTop;
      } else {
        container.scrollTop = 0;
      }
    };

    const rafId = window.requestAnimationFrame(() => {
      applyTargetScroll();
    });
    const timerId = window.setTimeout(applyTargetScroll, 60);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [open, initialSection]);

  if (!open) return null;

  const canCompleteRealPurchase =
    isAndroidGooglePlay &&
    !isAdminTest &&
    Boolean(selectedPkg?.product.availableForPurchase && selectedPkg?.product.formattedPrice) &&
    Boolean(serverBillingStatus?.verificationConfigured);

  const handleConfirmRealMoney = async () => {
    if (!selectedPkg || !canCompleteRealPurchase || billingBusy) {
      return;
    }
    if (selectedPkg.kind === 'gold') {
      if (!onPurchaseGooglePlayPack) return;
      await onPurchaseGooglePlayPack(selectedPkg.product.productId);
      return;
    }
    if (!onPurchaseGooglePlayCrystalPack) return;
    await onPurchaseGooglePlayCrystalPack(selectedPkg.product.productId);
  };

  const recentRecords = purchaseRecords.slice(0, 5);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0C120E]/85 p-3 sm:p-4 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="parental-gate-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !billingBusy) onClose();
      }}
    >
      <div
        ref={scrollContainerRef}
        data-testid="parental-gate-modal"
        data-initial-section={initialSection}
        className="w-full max-w-[460px] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-[24px] border-[3px] border-[#26180E] bg-[#F3E5C5] shadow-[0_14px_34px_rgba(0,0,0,0.7)]"
      >
        {/* Header */}
        <div
          ref={headerRef}
          className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b-[3px] border-[#26180E] bg-gradient-to-b from-[#355A4A] to-[#213B30] px-4 py-3.5 text-[#FFF7E2]"
        >
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="h-5 w-5 text-[#86EFAC] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="parental-gate-title"
                className="font-display text-base sm:text-lg font-black truncate"
              >
                Google Play Paketleri
              </h2>
              <p className="text-[10px] font-semibold text-[#C6E4D2]">
                Sunucu Doğrulamalı Altın &amp; Kristal Paketleri
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={billingBusy}
            data-testid="parental-gate-close-btn"
            onClick={onClose}
            aria-label="Google Play paketleri penceresini kapat"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-[#162720] bg-[#436D5A] text-white hover:bg-[#52826C] cursor-pointer disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          <div data-testid="parental-real-money-disclosure" className="space-y-4">
            {/* Honest Platform & Verification Gate Banner */}
            {!isAndroidGooglePlay ? (
              <div
                data-testid="gp-web-disabled-banner"
                className="rounded-xl border-2 border-[#7C5A34] bg-[#EFE1C0] px-3.5 py-2.5 text-xs font-bold text-[#3B2613] flex items-start gap-2.5"
              >
                <Smartphone className="h-4 w-4 shrink-0 mt-0.5 text-[#5A4229]" aria-hidden="true" />
                <div className="space-y-1 leading-snug">
                  <div>
                    Gerçek para ile altın ve kristal satın alma yalnızca{' '}
                    <strong>Google Play Android</strong> sürümünde etkindir.
                  </div>
                  <p className="text-[11px] font-semibold text-[#5A4229]">
                    Güncel yerel fiyatlar Android cihazda Google Play Store üzerinden anlık doğrulanır ve her satın alma sunucu doğrulamasından sonra hesabına eklenir.
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border-2 border-[#1F5E3B] bg-[#DCFCE7] px-3.5 py-2.5 text-xs font-bold text-[#14532D] flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Fiyatlar Google Play&apos;den yerel para biriminizle alınır ve her işlem sunucu doğrulamasından sonra hesabınıza eklenir.
                </span>
              </div>
            )}

            {isAdminTest && (
              <div className="rounded-xl border-2 border-[#B45309] bg-[#FEF3C7] px-3 py-2 text-xs font-bold text-[#78350F]">
                Admin Test Modu aktif — gerçek para satın alma ve cüzdan güncellemesi kapalıdır.
              </div>
            )}

            {isAndroidGooglePlay && serverBillingStatus && !serverBillingStatus.verificationConfigured && (
              <div
                data-testid="gp-server-unconfigured-banner"
                className="rounded-xl border-2 border-[#B45309] bg-[#FEF3C7] px-3.5 py-2.5 text-xs font-bold text-[#78350F] flex items-start gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{serverBillingStatus.message}</span>
              </div>
            )}

            {billingNotice && (
              <div
                data-testid="gp-billing-notice"
                role="status"
                className={`rounded-xl border-2 px-3.5 py-2.5 text-xs font-bold leading-snug ${
                  billingNotice.tone === 'success'
                    ? 'border-[#1F5E3B] bg-[#DCFCE7] text-[#14532D]'
                    : billingNotice.tone === 'warning'
                    ? 'border-[#B45309] bg-[#FEF3C7] text-[#78350F]'
                    : billingNotice.tone === 'error'
                    ? 'border-[#B91C1C]/60 bg-[#FEE2E2] text-[#991B1B]'
                    : 'border-[#7C5A34] bg-[#E8D5AE] text-[#3B2613]'
                }`}
              >
                {billingNotice.text}
              </div>
            )}

            {!selectedPkg ? (
              <>
                {/* SECTION 1: 4 Official Gold Packages */}
                <section
                  ref={goldSectionRef}
                  data-testid="gp-gold-packages-section"
                  aria-labelledby="gp-gold-section-heading"
                  className="space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 border-b-2 border-[#C7A977] pb-1.5">
                    <h3
                      id="gp-gold-section-heading"
                      className="inline-flex items-center gap-1.5 font-display text-sm sm:text-base font-black text-[#26180E]"
                    >
                      <ShopGoldCoinIcon className="h-4 w-4 shrink-0" />
                      <span>Altın Paketleri</span>
                    </h3>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#6E5334]">
                      Google Play
                    </span>
                  </div>

                  <div data-testid="gp-packages-list" className="space-y-2.5">
                    {effectiveProducts.map((pkg) => {
                      const canSelect = isAndroidGooglePlay && pkg.availableForPurchase && !isAdminTest;
                      const displayPrice = pkg.formattedPrice ?? pkg.defaultPriceLabel ?? null;
                      return (
                        <div
                          key={pkg.productId}
                          data-testid={`gp-package-${pkg.productId}`}
                          className="rounded-2xl border-2 border-[#7C5A34] bg-[#FFF8E7] p-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#C7A977] bg-[#FEF3C7]">
                              <ShopGoldCoinIcon className="h-7 w-7" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-display text-sm sm:text-base font-black text-[#26180E]">
                                  {pkg.name}
                                </span>
                                <span
                                  data-testid={`gp-gold-amount-${pkg.productId}`}
                                  className="rounded-md bg-[#26180E] px-1.5 py-0.5 font-mono-num text-[11px] font-black text-[#FDE08E]"
                                >
                                  {pkg.goldAmount.toLocaleString('tr-TR')} Altın
                                </span>
                                {pkg.badge && (
                                  <span className="rounded-md border border-[#D97706]/50 bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-extrabold text-[#92400E]">
                                    {pkg.badge}
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-[11px] font-semibold text-[#5A4229] leading-snug">
                                {pkg.description}
                              </p>
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            {pkg.formattedPrice ? (
                              <button
                                type="button"
                                disabled={!canSelect || billingBusy}
                                data-testid={`select-gp-pkg-${pkg.productId}`}
                                onClick={() => setSelectedPkg({ kind: 'gold', product: pkg })}
                                className="min-h-[42px] rounded-xl border-2 border-[#26180E] bg-[#FACC15] px-3 py-1.5 font-mono-num text-sm font-black text-[#26180E] shadow-[0_3px_0_#26180E] hover:bg-[#FDE047] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {pkg.formattedPrice}
                              </button>
                            ) : (
                              <div
                                data-testid={`gp-price-placeholder-${pkg.productId}`}
                                className="rounded-xl border-2 border-[#A78B63] bg-[#EFE1C0] px-2.5 py-1.5 text-center min-w-[84px]"
                              >
                                {displayPrice && (
                                  <div className="font-mono-num text-xs font-black text-[#26180E]">
                                    {displayPrice}
                                  </div>
                                )}
                                <div className="text-[9.5px] font-extrabold text-[#5A4229] leading-tight">
                                  {isAndroidGooglePlay ? 'Google Play' : 'Android Play'}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* SECTION 2: 4 Official Crystal Packages directly below Gold Packages */}
                <section
                  ref={crystalSectionRef}
                  data-testid="gp-crystal-packages-section"
                  aria-labelledby="gp-crystal-section-heading"
                  className="space-y-2.5 pt-2 border-t-2 border-[#C7A977]/80"
                >
                  <div className="flex items-center justify-between gap-2 border-b-2 border-[#5FA896]/60 pb-1.5">
                    <h3
                      id="gp-crystal-section-heading"
                      className="inline-flex items-center gap-1.5 font-display text-sm sm:text-base font-black text-[#123A33]"
                    >
                      <SwampCrystalIcon className="h-4 w-4 shrink-0" />
                      <span>Kristal Paketleri</span>
                    </h3>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#266055]">
                      Google Play
                    </span>
                  </div>

                  <div data-testid="gp-crystal-packages-list" className="space-y-2.5">
                    {effectiveCrystalProducts.map((pkg) => {
                      const canSelect = isAndroidGooglePlay && pkg.availableForPurchase && !isAdminTest;
                      const displayPrice = pkg.formattedPrice ?? pkg.defaultPriceLabel ?? null;
                      return (
                        <div
                          key={pkg.productId}
                          data-testid={`gp-package-${pkg.productId}`}
                          className="rounded-2xl border-2 border-[#2B6E60] bg-[#ECFDF5] p-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#34D399]/70 bg-[#D1FAE5]">
                              <SwampCrystalIcon className="h-7 w-7" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-display text-sm sm:text-base font-black text-[#123A33]">
                                  {pkg.name}
                                </span>
                                <span
                                  data-testid={`gp-crystal-amount-${pkg.productId}`}
                                  className="rounded-md bg-[#0F3D35] px-1.5 py-0.5 font-mono-num text-[11px] font-black text-[#6EE7B7]"
                                >
                                  {pkg.crystalAmount.toLocaleString('tr-TR')} Kristal
                                </span>
                                {pkg.badge && (
                                  <span className="rounded-md border border-[#10B981]/50 bg-[#D1FAE5] px-1.5 py-0.5 text-[10px] font-extrabold text-[#065F46]">
                                    {pkg.badge}
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-[11px] font-semibold text-[#1E564B] leading-snug">
                                {pkg.description}
                              </p>
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            {pkg.formattedPrice ? (
                              <button
                                type="button"
                                disabled={!canSelect || billingBusy}
                                data-testid={`select-gp-pkg-${pkg.productId}`}
                                onClick={() => setSelectedPkg({ kind: 'crystal', product: pkg })}
                                className="min-h-[42px] rounded-xl border-2 border-[#123A33] bg-[#34D399] px-3 py-1.5 font-mono-num text-sm font-black text-[#062E27] shadow-[0_3px_0_#123A33] hover:bg-[#6EE7B7] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {pkg.formattedPrice}
                              </button>
                            ) : (
                              <div
                                data-testid={`gp-price-placeholder-${pkg.productId}`}
                                className="rounded-xl border-2 border-[#3B8B7A]/70 bg-[#D1FAE5] px-2.5 py-1.5 text-center min-w-[84px]"
                              >
                                {displayPrice && (
                                  <div className="font-mono-num text-xs font-black text-[#0F3D35]">
                                    {displayPrice}
                                  </div>
                                )}
                                <div className="text-[9.5px] font-extrabold text-[#1E564B] leading-tight">
                                  {isAndroidGooglePlay ? 'Google Play' : 'Android Play'}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Restore & Re-Verify Purchases Action */}
                {onRestoreGooglePlayPurchases && (
                  <button
                    type="button"
                    disabled={!isAndroidGooglePlay || isAdminTest || billingBusy}
                    data-testid="gp-restore-purchases-btn"
                    onClick={() => void onRestoreGooglePlayPurchases()}
                    className="w-full min-h-[40px] rounded-xl border-2 border-[#7C5A34] bg-[#E8D5AE] px-3.5 py-2 text-xs font-extrabold text-[#3B2613] hover:bg-[#DFC694] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {billingBusy
                        ? 'İşlem Kontrol Ediliyor...'
                        : 'Satın Alımları Geri Yükle ve Doğrula'}
                    </span>
                  </button>
                )}

                {/* Recent Persistent Purchase Records */}
                {recentRecords.length > 0 && (
                  <div
                    data-testid="gp-purchase-history"
                    className="rounded-2xl border-2 border-[#7C5A34] bg-[#EFE1C0] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-[#5A4229]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Satın Alma Kayıtları</span>
                      </span>
                      <span className="font-mono-num">{purchaseRecords.length} kayıt</span>
                    </div>
                    <div className="space-y-1.5">
                      {recentRecords.map((rec) => {
                        const badge = STATUS_BADGE_MAP[rec.status];
                        const rewardSummary =
                          (rec.crystalAmount ?? 0) > 0 && rec.goldAmount === 0
                            ? `${(rec.crystalAmount ?? 0).toLocaleString('tr-TR')} Kristal`
                            : `${rec.goldAmount.toLocaleString('tr-TR')} Altın`;
                        return (
                          <div
                            key={rec.id}
                            data-testid={`gp-record-${rec.id}`}
                            className="rounded-xl border border-[#A78B63] bg-[#FFF8E7] px-2.5 py-2 text-[11px]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[#26180E]">
                                {rec.packName} ({rewardSummary})
                              </span>
                              <span
                                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold ${badge.cls}`}
                              >
                                {badge.label}
                              </span>
                            </div>
                            {rec.orderId && (
                              <div className="mt-0.5 font-mono-num text-[10px] text-[#6E5334]">
                                Sipariş: {rec.orderId}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            ) : (
              /* Step 2: Calm, Child-Friendly Clear Price & Accidental-Purchase Confirmation Screen */
              <div
                data-testid="real-money-confirm-step"
                className="rounded-2xl border-2 border-[#B45309] bg-[#FFFBEB] p-4 space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#92400E]">
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  <span>Satın Alma Öncesi Açık Fiyat Onayı</span>
                </div>

                <div className="rounded-xl border border-[#D97706]/50 bg-white p-3 space-y-1.5 text-xs">
                  <div className="flex justify-between font-bold text-[#26180E]">
                    <span>Paket:</span>
                    <span>{selectedPkg.product.name}</span>
                  </div>
                  <div className="flex justify-between font-bold text-[#26180E]">
                    <span>{selectedPkg.kind === 'crystal' ? 'Kristal Miktarı:' : 'Altın Miktarı:'}</span>
                    <span className="font-mono-num">
                      {selectedPkg.kind === 'crystal'
                        ? `${selectedPkg.product.crystalAmount.toLocaleString('tr-TR')} Kristal (Sabit)`
                        : `${selectedPkg.product.goldAmount.toLocaleString('tr-TR')} Altın (Sabit)`}
                    </span>
                  </div>
                  <div className="flex justify-between font-black text-sm text-[#B45309] border-t border-[#E5D3B3] pt-1.5">
                    <span>Google Play Fiyatı:</span>
                    <span data-testid="real-money-confirm-price" className="font-mono-num">
                      {selectedPkg.product.formattedPrice ??
                        selectedPkg.product.defaultPriceLabel ??
                        'Google Play’den alınır'}
                    </span>
                  </div>
                </div>

                <p className="text-[11px] font-semibold text-[#5A4229] leading-snug">
                  Bu işlem gerçek para gerektirir ve yalnızca Google Play ödeme penceresinde ebeveyn onayıyla tamamlanır.{' '}
                  {selectedPkg.kind === 'crystal' ? 'Kristaller' : 'Altın'}, Google Play ve sunucu doğrulaması tamamlandıktan sonra hesabınıza eklenir.
                </p>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={billingBusy}
                    onClick={() => setSelectedPkg(null)}
                    className="min-h-[42px] rounded-xl border-2 border-[#7C5A34] bg-[#E8D5AE] px-3 py-2 text-xs font-extrabold text-[#3B2613] cursor-pointer disabled:opacity-50"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="button"
                    disabled={!canCompleteRealPurchase || billingBusy}
                    data-testid="real-money-final-confirm-btn"
                    onClick={() => void handleConfirmRealMoney()}
                    className="min-h-[42px] rounded-xl border-2 border-[#26180E] bg-[#1F5E3B] px-3 py-2 text-xs font-black text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {billingBusy ? 'Doğrulanıyor...' : 'Google Play ile Satın Al'}
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={billingBusy}
              onClick={onClose}
              className="w-full min-h-[42px] rounded-xl border-2 border-[#7C5A34] bg-[#E8D5AE] px-4 py-2 text-xs font-extrabold text-[#3B2613] hover:bg-[#DFC694] cursor-pointer disabled:opacity-50"
            >
              Kapat
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

