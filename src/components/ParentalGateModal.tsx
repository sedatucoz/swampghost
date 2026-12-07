import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  X,
} from 'lucide-react';
import {
  type ClientPurchaseRecord,
  type GooglePlayGoldPackId,
  type GooglePlayStoreProduct,
  mergeCatalogWithStoreProducts,
  type ServerBillingStatusResponse,
} from '../game/googlePlayBilling';
import {
  generateParentalGateChallenge,
  type ParentalGateChallenge,
  verifyParentalGateAnswer,
} from '../game/playerSystems';
import { ShopGoldCoinIcon } from './ShopItemArt';

export type ParentalGateMode = 'verify_action' | 'real_money_store';

export interface ParentalGateModalProps {
  open: boolean;
  mode: ParentalGateMode;
  actionTitle?: string;
  actionDescription?: string;
  onVerified?: () => void;
  onClose: () => void;
  /** Stage 11 Google Play Billing props (Android-only live pricing & server-verified purchase) */
  isAndroidGooglePlay?: boolean;
  isAdminTest?: boolean;
  storeProducts?: readonly GooglePlayStoreProduct[];
  serverBillingStatus?: ServerBillingStatusResponse | null;
  purchaseRecords?: readonly ClientPurchaseRecord[];
  billingBusy?: boolean;
  billingNotice?: { readonly tone: 'success' | 'info' | 'warning' | 'error'; readonly text: string } | null;
  onPurchaseGooglePlayPack?: (productId: GooglePlayGoldPackId) => Promise<void>;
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
  actionTitle = 'Ebeveyn Doğrulaması',
  actionDescription = 'Devam etmek için bir yetişkinin aşağıdaki soruyu yanıtlaması gerekir.',
  onVerified,
  onClose,
  isAndroidGooglePlay = false,
  isAdminTest = false,
  storeProducts,
  serverBillingStatus = null,
  purchaseRecords = [],
  billingBusy = false,
  billingNotice = null,
  onPurchaseGooglePlayPack,
  onRestoreGooglePlayPurchases,
}: ParentalGateModalProps) {
  const [challenge, setChallenge] = useState<ParentalGateChallenge>(() =>
    generateParentalGateChallenge()
  );
  const [answerInput, setAnswerInput] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [gatePassed, setGatePassed] = useState(false);
  const [selectedPkg, setSelectedPkg] = useState<GooglePlayStoreProduct | null>(null);

  const effectiveProducts =
    storeProducts && storeProducts.length > 0
      ? storeProducts
      : mergeCatalogWithStoreProducts([], false);

  useEffect(() => {
    if (!open) return;
    setChallenge(generateParentalGateChallenge());
    setAnswerInput('');
    setAttempts(0);
    setErrorMsg(null);
    setGatePassed(false);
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

  if (!open) return null;

  const handleRefreshChallenge = () => {
    setChallenge(generateParentalGateChallenge());
    setAnswerInput('');
    setErrorMsg(null);
  };

  const handleSubmitGate = (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyParentalGateAnswer(challenge, answerInput)) {
      setErrorMsg(null);
      if (mode === 'verify_action') {
        onVerified?.();
        onClose();
      } else {
        setGatePassed(true);
      }
      return;
    }

    const nextAttempts = attempts + 1;
    if (nextAttempts >= 3) {
      setChallenge(generateParentalGateChallenge());
      setAttempts(0);
      setAnswerInput('');
      setErrorMsg('Yanlış cevap — güvenlik için yeni bir ebeveyn sorusu oluşturuldu.');
    } else {
      setAttempts(nextAttempts);
      setErrorMsg('Cevap doğru değil. Lütfen tekrar dene.');
    }
  };

  const canCompleteRealPurchase =
    isAndroidGooglePlay &&
    !isAdminTest &&
    Boolean(selectedPkg?.availableForPurchase && selectedPkg?.formattedPrice) &&
    Boolean(serverBillingStatus?.verificationConfigured);

  const handleConfirmRealMoney = async () => {
    if (!selectedPkg || !onPurchaseGooglePlayPack || !canCompleteRealPurchase || billingBusy) {
      return;
    }
    await onPurchaseGooglePlayPack(selectedPkg.productId);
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
        data-testid="parental-gate-modal"
        className="w-full max-w-[460px] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-[24px] border-[3px] border-[#26180E] bg-[#F3E5C5] shadow-[0_14px_34px_rgba(0,0,0,0.7)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b-[3px] border-[#26180E] bg-gradient-to-b from-[#355A4A] to-[#213B30] px-4 py-3.5 text-[#FFF7E2]">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="h-5 w-5 text-[#86EFAC] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="parental-gate-title"
                className="font-display text-base sm:text-lg font-black truncate"
              >
                {gatePassed ? 'Google Play Altın Paketleri' : actionTitle}
              </h2>
              <p className="text-[10px] font-semibold text-[#C6E4D2]">
                Google Play Aile Politikası &amp; Sunucu Doğrulamalı Alım
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={billingBusy}
            data-testid="parental-gate-close-btn"
            onClick={onClose}
            aria-label="Ebeveyn onay ekranını kapat"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-[#162720] bg-[#436D5A] text-white hover:bg-[#52826C] cursor-pointer disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-3.5">
          {!gatePassed ? (
            <>
              <div className="rounded-xl border-2 border-[#7C5A34] bg-[#E8D5AE] p-3 text-xs font-semibold text-[#3B2613] leading-relaxed">
                {actionDescription}
              </div>

              <form onSubmit={handleSubmitGate} className="space-y-3">
                <div className="rounded-2xl border-2 border-[#26180E] bg-[#FFF8E7] p-4 text-center">
                  <div className="inline-flex items-center gap-1 rounded-md bg-[#26180E] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#FDE08E]">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    <span>{challenge.hintText}</span>
                  </div>
                  <p
                    data-testid="parental-gate-question"
                    data-expected={challenge.expectedAnswer}
                    className="mt-2.5 font-display text-xl font-black text-[#26180E]"
                  >
                    {challenge.promptText}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="parental-gate-answer-input"
                    className="block text-[11px] font-extrabold uppercase tracking-wider text-[#5A4229] mb-1"
                  >
                    Sayısal Cevap
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="parental-gate-answer-input"
                      data-testid="parental-gate-input"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      value={answerInput}
                      onChange={(e) => {
                        setAnswerInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 4));
                        setErrorMsg(null);
                      }}
                      placeholder="Cevabı yazın..."
                      className="flex-1 min-w-0 rounded-xl border-2 border-[#7C5A34] bg-[#FFFDF6] px-3.5 py-2.5 font-mono-num text-base font-black text-[#26180E] focus:border-[#1F5E3B] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleRefreshChallenge}
                      aria-label="Yeni soru üret"
                      title="Yeni soru üret"
                      className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl border-2 border-[#7C5A34] bg-[#E8D5AE] text-[#3B2613] hover:bg-[#DFC694] cursor-pointer"
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <p
                    data-testid="parental-gate-error"
                    role="alert"
                    className="rounded-xl border border-[#B91C1C]/40 bg-[#FEE2E2] px-3 py-2 text-xs font-bold text-[#991B1B]"
                  >
                    {errorMsg}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[44px] rounded-xl border-2 border-[#7C5A34] bg-[#E8D5AE] px-4 py-2 text-xs sm:text-sm font-extrabold text-[#3B2613] hover:bg-[#DFC694] cursor-pointer"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    data-testid="parental-gate-submit-btn"
                    disabled={answerInput.trim().length === 0}
                    className="min-h-[44px] rounded-xl border-2 border-[#26180E] bg-[#1F5E3B] px-4 py-2 text-xs sm:text-sm font-black text-white hover:bg-[#164A2E] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    Doğrula
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div data-testid="parental-real-money-disclosure" className="space-y-3.5">
              {/* Honest Platform & Verification Gate Banner */}
              {!isAndroidGooglePlay ? (
                <div
                  data-testid="gp-web-disabled-banner"
                  className="rounded-xl border-2 border-[#7C5A34] bg-[#EFE1C0] px-3.5 py-2.5 text-xs font-bold text-[#3B2613] flex items-start gap-2.5"
                >
                  <Smartphone className="h-4 w-4 shrink-0 mt-0.5 text-[#5A4229]" aria-hidden="true" />
                  <div className="space-y-1 leading-snug">
                    <div>
                      Gerçek para ile altın satın alma yalnızca{' '}
                      <strong>Google Play Android</strong> sürümünde etkindir.
                    </div>
                    <p className="text-[11px] font-semibold text-[#5A4229]">
                      Ülke ve para birimine göre güncel fiyatlar uygulama içine sabitlenmez; yalnızca Android cihazda Google Play Store üzerinden anlık alınır.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border-2 border-[#1F5E3B] bg-[#DCFCE7] px-3.5 py-2.5 text-xs font-bold text-[#14532D] flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Ebeveyn doğrulaması tamamlandı. Fiyatlar Google Play&apos;den yerel para biriminizle alınır ve her işlem sunucu doğrulamasından sonra hesabınıza eklenir.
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
                  {/* 4 Official Gold Packages (Zero Hardcoded Prices) */}
                  <div data-testid="gp-packages-list" className="space-y-2.5">
                    {effectiveProducts.map((pkg) => {
                      const canSelect = isAndroidGooglePlay && pkg.availableForPurchase && !isAdminTest;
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
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-display text-sm sm:text-base font-black text-[#26180E]">
                                  {pkg.name}
                                </span>
                                <span
                                  data-testid={`gp-gold-amount-${pkg.productId}`}
                                  className="rounded-md bg-[#26180E] px-1.5 py-0.5 font-mono-num text-[11px] font-black text-[#FDE08E]"
                                >
                                  {pkg.goldAmount.toLocaleString('tr-TR')} Altın
                                </span>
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
                                onClick={() => setSelectedPkg(pkg)}
                                className="min-h-[42px] rounded-xl border-2 border-[#26180E] bg-[#FACC15] px-3 py-1.5 font-mono-num text-sm font-black text-[#26180E] shadow-[0_3px_0_#26180E] hover:bg-[#FDE047] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {pkg.formattedPrice}
                              </button>
                            ) : (
                              <div
                                data-testid={`gp-price-placeholder-${pkg.productId}`}
                                className="rounded-xl border border-[#A78B63] bg-[#EFE1C0] px-2.5 py-1.5 text-[10px] font-extrabold text-[#5A4229] leading-tight text-center max-w-[104px]"
                              >
                                {isAndroidGooglePlay
                                  ? 'Google Play fiyatı bekleniyor'
                                  : 'Yalnızca Android Google Play'}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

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
                          return (
                            <div
                              key={rec.id}
                              data-testid={`gp-record-${rec.id}`}
                              className="rounded-xl border border-[#A78B63] bg-[#FFF8E7] px-2.5 py-2 text-[11px]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-[#26180E]">
                                  {rec.packName} ({rec.goldAmount.toLocaleString('tr-TR')} Altın)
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
                      <span>{selectedPkg.name}</span>
                    </div>
                    <div className="flex justify-between font-bold text-[#26180E]">
                      <span>Altın Miktarı:</span>
                      <span className="font-mono-num">
                        {selectedPkg.goldAmount.toLocaleString('tr-TR')} Altın (Sabit)
                      </span>
                    </div>
                    <div className="flex justify-between font-black text-sm text-[#B45309] border-t border-[#E5D3B3] pt-1.5">
                      <span>Google Play Fiyatı:</span>
                      <span data-testid="real-money-confirm-price" className="font-mono-num">
                        {selectedPkg.formattedPrice ?? 'Google Play’den alınır'}
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] font-semibold text-[#5A4229] leading-snug">
                    Bu işlem gerçek para gerektirir ve yalnızca Google Play ödeme penceresinde ebeveyn onayıyla tamamlanır. Altın, Google Play ve sunucu doğrulaması tamamlandıktan sonra hesabınıza eklenir.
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
          )}
        </div>
      </div>
    </div>
  );
}
