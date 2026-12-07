import { Capacitor, registerPlugin } from '@capacitor/core';
import {
  creditGoldToWallet,
  type GoldWalletState,
  type WalletStorageLike,
} from './goldEconomy';

// ============================================================================
// Stage 11: Google Play Billing — Authoritative Gold Pack Catalog & Flow
// ============================================================================
// Rules enforced:
// 1. Active ONLY on native Android (Google Play) builds; strictly disabled on Web.
// 2. Real-money prices are NEVER hardcoded in app code — fetched dynamically
//    from Google Play Billing ProductDetails (country & currency localized).
// 3. Client-side purchase confirmation alone is NEVER trusted to grant gold;
//    every purchase must pass server-side verification before gold is credited
//    and before consumable purchase consumption occurs.
// 4. Strict idempotency prevents double-crediting across retries & restarts.
// 5. Pending, canceled, refunded, voided, and invalid purchases never grant gold.
// ============================================================================

export const GOOGLE_PLAY_ANDROID_PACKAGE_NAME = 'com.swampghost.game';
export const GOOGLE_PLAY_PURCHASE_LEDGER_KEY = 'swamp_ghost_gp_purchase_ledger_v1';
export const MAX_CLIENT_PURCHASE_RECORDS = 40;

export type GooglePlayGoldPackId =
  | 'swamp_gold_mini_100'
  | 'swamp_gold_medium_300'
  | 'swamp_gold_large_700'
  | 'swamp_gold_mega_1500';

export interface GooglePlayGoldPackDefinition {
  readonly productId: GooglePlayGoldPackId;
  readonly name: string;
  readonly goldAmount: number;
  readonly description: string;
  readonly productType: 'inapp';
  readonly consumable: true;
  /** Real-money price is managed solely in Google Play Console — never hardcoded */
  readonly priceSource: 'google_play_console';
}

export const GOOGLE_PLAY_GOLD_PACKS: readonly GooglePlayGoldPackDefinition[] = Object.freeze([
  Object.freeze({
    productId: 'swamp_gold_mini_100',
    name: 'Mini Paket',
    goldAmount: 100,
    description: 'Tam 100 Altın — Sabit ve açık içerik, rastgele çekiliş içermez.',
    productType: 'inapp',
    consumable: true,
    priceSource: 'google_play_console',
  }),
  Object.freeze({
    productId: 'swamp_gold_medium_300',
    name: 'Orta Paket',
    goldAmount: 300,
    description: 'Tam 300 Altın — Sabit ve açık içerik, rastgele çekiliş içermez.',
    productType: 'inapp',
    consumable: true,
    priceSource: 'google_play_console',
  }),
  Object.freeze({
    productId: 'swamp_gold_large_700',
    name: 'Büyük Paket',
    goldAmount: 700,
    description: 'Tam 700 Altın — Sabit ve açık içerik, rastgele çekiliş içermez.',
    productType: 'inapp',
    consumable: true,
    priceSource: 'google_play_console',
  }),
  Object.freeze({
    productId: 'swamp_gold_mega_1500',
    name: 'Mega Paket',
    goldAmount: 1500,
    description: 'Tam 1.500 Altın — Sabit ve açık içerik, rastgele çekiliş içermez.',
    productType: 'inapp',
    consumable: true,
    priceSource: 'google_play_console',
  }),
]);

export const GOOGLE_PLAY_PRODUCT_IDS: readonly GooglePlayGoldPackId[] = Object.freeze(
  GOOGLE_PLAY_GOLD_PACKS.map((p) => p.productId)
);

export function getGooglePlayGoldPack(
  productId: string
): GooglePlayGoldPackDefinition | undefined {
  return GOOGLE_PLAY_GOLD_PACKS.find((p) => p.productId === productId);
}

// ============================================================================
// Dynamic Store Product Details (Populated Exclusively by Google Play Billing)
// ============================================================================

export interface GooglePlayStoreProduct {
  readonly productId: GooglePlayGoldPackId;
  readonly name: string;
  readonly goldAmount: number;
  readonly description: string;
  /** Localized real-money price string returned by Google Play (null when unavailable) */
  readonly formattedPrice: string | null;
  /** ISO-4217 currency code returned by Google Play (e.g., TRY, USD, EUR) */
  readonly priceCurrencyCode: string | null;
  /** Price in micro-units returned by Google Play */
  readonly priceAmountMicros: number | null;
  /** True only when live Google Play Billing returned valid offer details on Android */
  readonly availableForPurchase: boolean;
}

export interface NativeProductDetailsItem {
  readonly productId: string;
  readonly title?: string;
  readonly description?: string;
  readonly formattedPrice?: string;
  readonly priceCurrencyCode?: string;
  readonly priceAmountMicros?: number;
}

export type NativePurchaseState = 'PURCHASED' | 'PENDING' | 'UNSPECIFIED';

export interface NativePlayPurchase {
  readonly productId: string;
  readonly purchaseToken: string;
  readonly orderId?: string;
  readonly purchaseTimeMs?: number;
  readonly purchaseState: NativePurchaseState;
  readonly acknowledged?: boolean;
  readonly packageName?: string;
}

export interface NativeLaunchPurchaseResult {
  readonly outcome: 'purchased' | 'pending' | 'canceled' | 'already_owned' | 'error';
  readonly responseCode: number;
  readonly debugMessage?: string;
  readonly purchase?: NativePlayPurchase;
}

export interface NativeBillingAvailabilityResult {
  readonly available: boolean;
  readonly billingLibraryVersion: string;
  readonly packageName: string;
  readonly reason?: string;
}

export interface GooglePlayBillingNativeBridge {
  getBillingAvailability(): Promise<NativeBillingAvailabilityResult>;
  queryProducts(options: {
    readonly productIds: readonly string[];
  }): Promise<{ readonly products: readonly NativeProductDetailsItem[] }>;
  launchPurchase(options: {
    readonly productId: string;
    readonly obfuscatedAccountId?: string;
  }): Promise<NativeLaunchPurchaseResult>;
  queryPurchases(): Promise<{ readonly purchases: readonly NativePlayPurchase[] }>;
  consumePurchase(options: {
    readonly purchaseToken: string;
  }): Promise<{ readonly consumed: boolean; readonly responseCode: number }>;
}

const NativeGooglePlayBillingPlugin = registerPlugin<GooglePlayBillingNativeBridge>(
  'GooglePlayBilling'
);

/**
 * Returns true ONLY inside the native Android Capacitor runtime distributed via Google Play.
 * Web previews and desktop browsers always return false.
 */
export function isGooglePlayAndroidRuntime(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function getNativeGooglePlayBridge(): GooglePlayBillingNativeBridge | null {
  if (!isGooglePlayAndroidRuntime()) return null;
  return NativeGooglePlayBillingPlugin;
}

export function mergeCatalogWithStoreProducts(
  nativeProducts: readonly NativeProductDetailsItem[],
  isAndroidPlayAvailable: boolean
): readonly GooglePlayStoreProduct[] {
  const byId = new Map<string, NativeProductDetailsItem>();
  for (const item of nativeProducts) {
    if (item && typeof item.productId === 'string') {
      byId.set(item.productId, item);
    }
  }

  return GOOGLE_PLAY_GOLD_PACKS.map((def) => {
    const storeItem = byId.get(def.productId);
    const formattedPrice =
      isAndroidPlayAvailable &&
      typeof storeItem?.formattedPrice === 'string' &&
      storeItem.formattedPrice.trim().length > 0
        ? storeItem.formattedPrice.trim()
        : null;
    const priceCurrencyCode =
      formattedPrice &&
      typeof storeItem?.priceCurrencyCode === 'string' &&
      storeItem.priceCurrencyCode.trim().length > 0
        ? storeItem.priceCurrencyCode.trim()
        : null;
    const priceAmountMicros =
      formattedPrice &&
      typeof storeItem?.priceAmountMicros === 'number' &&
      Number.isFinite(storeItem.priceAmountMicros)
        ? storeItem.priceAmountMicros
        : null;

    return {
      productId: def.productId,
      name: def.name,
      goldAmount: def.goldAmount,
      description: def.description,
      formattedPrice,
      priceCurrencyCode,
      priceAmountMicros,
      availableForPurchase: Boolean(isAndroidPlayAvailable && formattedPrice),
    };
  });
}

// ============================================================================
// Server Verification Contracts (Client Never Self-Grants Gold)
// ============================================================================

export type ServerVerificationStatus =
  | 'verified'
  | 'already_granted'
  | 'pending'
  | 'canceled'
  | 'refunded'
  | 'voided'
  | 'invalid'
  | 'unconfigured';

export interface ServerVerifyPurchaseRequest {
  readonly productId: string;
  readonly purchaseToken: string;
  readonly orderId?: string;
  readonly packageName: string;
  readonly playerUid?: string;
}

export interface ServerVerifyPurchaseResponse {
  readonly ok: boolean;
  readonly status: ServerVerificationStatus;
  readonly code?: string;
  readonly message: string;
  readonly productId?: GooglePlayGoldPackId;
  readonly orderId?: string;
  readonly transactionKey?: string;
  readonly goldGranted: number;
  readonly alreadyGranted: boolean;
  readonly shouldConsume: boolean;
  readonly verifiedAtMs?: number;
  readonly verificationSource?: 'google_play_developer_api' | 'google_play_test_verifier';
}

export interface ServerBillingStatusResponse {
  readonly ok: boolean;
  readonly verificationConfigured: boolean;
  readonly packageName: string;
  readonly mode: 'google_play_developer_api' | 'unconfigured';
  readonly message: string;
}

export interface BillingServerClient {
  getStatus(): Promise<ServerBillingStatusResponse>;
  verifyPurchase(
    payload: ServerVerifyPurchaseRequest,
    authToken?: string
  ): Promise<ServerVerifyPurchaseResponse>;
}

function resolveApiUrl(path: string): string {
  const configuredBase =
    typeof import.meta !== 'undefined' &&
    typeof (import.meta as { env?: Record<string, string | undefined> }).env
      ?.VITE_API_BASE_URL === 'string'
      ? (import.meta as { env?: Record<string, string | undefined> }).env!.VITE_API_BASE_URL!.trim()
      : '';
  if (!configuredBase) return path;
  return `${configuredBase.replace(/\/+$/, '')}${path}`;
}

export function createHttpBillingServerClient(
  fetchImpl: typeof fetch = fetch
): BillingServerClient {
  return {
    async getStatus(): Promise<ServerBillingStatusResponse> {
      try {
        const res = await fetchImpl(resolveApiUrl('/api/billing/google-play/status'), {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        const data = (await res.json()) as Partial<ServerBillingStatusResponse>;
        return {
          ok: Boolean(data.ok),
          verificationConfigured: Boolean(data.verificationConfigured),
          packageName:
            typeof data.packageName === 'string'
              ? data.packageName
              : GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
          mode:
            data.mode === 'google_play_developer_api'
              ? 'google_play_developer_api'
              : 'unconfigured',
          message:
            typeof data.message === 'string'
              ? data.message
              : 'Google Play doğrulama sunucusu durumu alınamadı.',
        };
      } catch {
        return {
          ok: false,
          verificationConfigured: false,
          packageName: GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
          mode: 'unconfigured',
          message: 'Sunucu doğrulama servisine ulaşılamadı.',
        };
      }
    },

    async verifyPurchase(
      payload: ServerVerifyPurchaseRequest,
      authToken?: string
    ): Promise<ServerVerifyPurchaseResponse> {
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        };
        if (authToken && authToken.trim().length > 0) {
          headers.Authorization = `Bearer ${authToken.trim()}`;
        }
        const res = await fetchImpl(resolveApiUrl('/api/billing/google-play/verify'), {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as Partial<ServerVerifyPurchaseResponse>;
        return {
          ok: Boolean(data.ok),
          status: data.status ?? 'invalid',
          code: data.code,
          message:
            typeof data.message === 'string'
              ? data.message
              : 'Satın alma sunucu tarafından doğrulanamadı.',
          productId: data.productId,
          orderId: data.orderId,
          transactionKey: data.transactionKey,
          goldGranted:
            typeof data.goldGranted === 'number' && Number.isFinite(data.goldGranted)
              ? Math.max(0, Math.floor(data.goldGranted))
              : 0,
          alreadyGranted: Boolean(data.alreadyGranted),
          shouldConsume: Boolean(data.shouldConsume),
          verifiedAtMs: data.verifiedAtMs,
          verificationSource: data.verificationSource,
        };
      } catch {
        return {
          ok: false,
          status: 'unconfigured',
          code: 'NETWORK_ERROR',
          message:
            'Doğrulama sunucusuna bağlanılamadı. İşleminiz kaybolmadı — bağlantı sağlandığında "Geri Yükle ve Doğrula" ile tamamlanabilir.',
          goldGranted: 0,
          alreadyGranted: false,
          shouldConsume: false,
        };
      }
    },
  };
}

// ============================================================================
// Persistent Client Purchase Records & Pending Reconciliation Queue
// ============================================================================

export type ClientPurchaseRecordStatus =
  | 'pending'
  | 'verified_credited'
  | 'canceled'
  | 'refunded'
  | 'voided'
  | 'invalid'
  | 'awaiting_server_verification';

export interface ClientPurchaseRecord {
  readonly id: string;
  readonly productId: GooglePlayGoldPackId;
  readonly packName: string;
  readonly goldAmount: number;
  readonly formattedPrice: string | null;
  readonly currencyCode: string | null;
  readonly orderId: string | null;
  readonly transactionKey: string | null;
  readonly status: ClientPurchaseRecordStatus;
  readonly consumed: boolean;
  readonly createdAtMs: number;
  readonly updatedAtMs: number;
  readonly verifiedAtMs: number | null;
  readonly message: string;
}

export interface PendingTokenEntry {
  readonly productId: GooglePlayGoldPackId;
  readonly purchaseToken: string;
  readonly orderId: string | null;
  readonly formattedPrice: string | null;
  readonly currencyCode: string | null;
  readonly recordedAtMs: number;
}

export interface GooglePlayPurchaseLedgerState {
  readonly version: 1;
  readonly records: readonly ClientPurchaseRecord[];
  /** Unfinalized tokens kept solely until server verifies & Play consumes them */
  readonly pendingTokens: readonly PendingTokenEntry[];
  readonly lastReconciledAtMs: number | null;
}

export function createInitialPurchaseLedgerState(): GooglePlayPurchaseLedgerState {
  return {
    version: 1,
    records: [],
    pendingTokens: [],
    lastReconciledAtMs: null,
  };
}

function getDefaultStorage(): WalletStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadGooglePlayPurchaseLedger(
  storage?: WalletStorageLike | null
): GooglePlayPurchaseLedgerState {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return createInitialPurchaseLedgerState();
  try {
    const raw = store.getItem(GOOGLE_PLAY_PURCHASE_LEDGER_KEY);
    if (!raw) return createInitialPurchaseLedgerState();
    const parsed = JSON.parse(raw) as Partial<GooglePlayPurchaseLedgerState>;
    if (!parsed || typeof parsed !== 'object') return createInitialPurchaseLedgerState();

    const records = Array.isArray(parsed.records)
      ? parsed.records
          .filter(
            (r): r is ClientPurchaseRecord =>
              Boolean(r) &&
              typeof r.id === 'string' &&
              typeof r.productId === 'string' &&
              Boolean(getGooglePlayGoldPack(r.productId))
          )
          .slice(0, MAX_CLIENT_PURCHASE_RECORDS)
      : [];

    const pendingTokens = Array.isArray(parsed.pendingTokens)
      ? parsed.pendingTokens
          .filter(
            (p): p is PendingTokenEntry =>
              Boolean(p) &&
              typeof p.purchaseToken === 'string' &&
              p.purchaseToken.trim().length > 0 &&
              typeof p.productId === 'string' &&
              Boolean(getGooglePlayGoldPack(p.productId))
          )
          .slice(0, 20)
      : [];

    return {
      version: 1,
      records,
      pendingTokens,
      lastReconciledAtMs:
        typeof parsed.lastReconciledAtMs === 'number' && Number.isFinite(parsed.lastReconciledAtMs)
          ? parsed.lastReconciledAtMs
          : null,
    };
  } catch {
    return createInitialPurchaseLedgerState();
  }
}

export function saveGooglePlayPurchaseLedger(
  state: GooglePlayPurchaseLedgerState,
  storage?: WalletStorageLike | null
): boolean {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return false;
  try {
    store.setItem(GOOGLE_PLAY_PURCHASE_LEDGER_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** Deterministic non-cryptographic short fingerprint for client display IDs only (server uses SHA-256) */
export function buildClientRecordId(productId: string, tokenOrOrder: string): string {
  let hash = 2166136261;
  const input = `${productId}:${tokenOrOrder}`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `gp_rec_${(hash >>> 0).toString(16)}`;
}

function upsertPurchaseRecord(
  ledger: GooglePlayPurchaseLedgerState,
  nextRecord: ClientPurchaseRecord,
  options?: {
    readonly keepPendingToken?: PendingTokenEntry | null;
    readonly removePendingToken?: string | null;
    readonly reconciledAtMs?: number;
  }
): GooglePlayPurchaseLedgerState {
  const existingIdx = ledger.records.findIndex(
    (r) =>
      r.id === nextRecord.id ||
      (nextRecord.transactionKey && r.transactionKey === nextRecord.transactionKey) ||
      (nextRecord.orderId && r.orderId === nextRecord.orderId)
  );

  let nextRecords: ClientPurchaseRecord[];
  if (existingIdx >= 0) {
    const existing = ledger.records[existingIdx];
    const merged: ClientPurchaseRecord = {
      ...existing,
      ...nextRecord,
      createdAtMs: existing.createdAtMs,
      verifiedAtMs: nextRecord.verifiedAtMs ?? existing.verifiedAtMs,
      consumed: existing.consumed || nextRecord.consumed,
    };
    nextRecords = [
      merged,
      ...ledger.records.filter((_, idx) => idx !== existingIdx),
    ].slice(0, MAX_CLIENT_PURCHASE_RECORDS);
  } else {
    nextRecords = [nextRecord, ...ledger.records].slice(0, MAX_CLIENT_PURCHASE_RECORDS);
  }

  let nextPending = [...ledger.pendingTokens];
  if (options?.removePendingToken) {
    nextPending = nextPending.filter((p) => p.purchaseToken !== options.removePendingToken);
  }
  if (options?.keepPendingToken) {
    const pt = options.keepPendingToken;
    const idx = nextPending.findIndex((p) => p.purchaseToken === pt.purchaseToken);
    if (idx >= 0) {
      nextPending[idx] = pt;
    } else {
      nextPending = [pt, ...nextPending].slice(0, 20);
    }
  }

  return {
    version: 1,
    records: nextRecords,
    pendingTokens: nextPending,
    lastReconciledAtMs: options?.reconciledAtMs ?? ledger.lastReconciledAtMs,
  };
}

// ============================================================================
// End-to-End Purchase & Restore Orchestration (Strict Server-Verified Grant)
// ============================================================================

export interface GooglePlayPurchaseExecutionOutcome {
  readonly ok: boolean;
  readonly status:
    | 'credited'
    | 'already_credited'
    | 'pending'
    | 'canceled'
    | 'refunded'
    | 'voided'
    | 'invalid'
    | 'blocked_non_android'
    | 'blocked_admin_test'
    | 'server_unconfigured'
    | 'error';
  readonly goldAdded: number;
  readonly message: string;
  readonly wallet: GoldWalletState;
  readonly ledger: GooglePlayPurchaseLedgerState;
}

export interface VerifySinglePurchaseDependencies {
  readonly bridge: GooglePlayBillingNativeBridge;
  readonly serverClient: BillingServerClient;
  readonly wallet: GoldWalletState;
  readonly ledger: GooglePlayPurchaseLedgerState;
  readonly isAdminTest?: boolean;
  readonly playerUid?: string;
  readonly authToken?: string;
  readonly nowMs?: number;
}

/**
 * Verifies a single native Google Play purchase strictly through the server
 * before crediting gold or consuming the token.
 */
export async function verifyAndSettleNativePurchase(
  purchase: NativePlayPurchase,
  priceMeta: { readonly formattedPrice: string | null; readonly currencyCode: string | null },
  deps: VerifySinglePurchaseDependencies
): Promise<GooglePlayPurchaseExecutionOutcome> {
  const nowMs = deps.nowMs ?? Date.now();
  if (deps.isAdminTest) {
    return {
      ok: false,
      status: 'blocked_admin_test',
      goldAdded: 0,
      message: 'Admin Test Modu aktifken gerçek para satın alma işlemi uygulanmaz.',
      wallet: deps.wallet,
      ledger: deps.ledger,
    };
  }

  const pack = getGooglePlayGoldPack(purchase.productId);
  if (!pack || !purchase.purchaseToken || purchase.purchaseToken.trim().length < 6) {
    return {
      ok: false,
      status: 'invalid',
      goldAdded: 0,
      message: 'Geçersiz ürün veya satın alma belirteci.',
      wallet: deps.wallet,
      ledger: deps.ledger,
    };
  }

  const recId = buildClientRecordId(pack.productId, purchase.purchaseToken);

  // Pending purchase reported directly by Google Play Billing -> NEVER grant gold yet!
  if (purchase.purchaseState === 'PENDING') {
    const pendingLedger = upsertPurchaseRecord(
      deps.ledger,
      {
        id: recId,
        productId: pack.productId,
        packName: pack.name,
        goldAmount: pack.goldAmount,
        formattedPrice: priceMeta.formattedPrice,
        currencyCode: priceMeta.currencyCode,
        orderId: purchase.orderId ?? null,
        transactionKey: null,
        status: 'pending',
        consumed: false,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        verifiedAtMs: null,
        message: 'Ödeme Google Play tarafından bekleniyor. Onaylandığında altın eklenecektir.',
      },
      {
        keepPendingToken: {
          productId: pack.productId,
          purchaseToken: purchase.purchaseToken,
          orderId: purchase.orderId ?? null,
          formattedPrice: priceMeta.formattedPrice,
          currencyCode: priceMeta.currencyCode,
          recordedAtMs: nowMs,
        },
      }
    );

    return {
      ok: false,
      status: 'pending',
      goldAdded: 0,
      message:
        'Satın alma beklemede. Ödeme tamamlanana kadar altın eklenmez; onaylandığında hesabınıza otomatik yansıtılır.',
      wallet: deps.wallet,
      ledger: pendingLedger,
    };
  }

  // Send token to server for authoritative Google Play Developer API verification
  const serverResult = await deps.serverClient.verifyPurchase(
    {
      productId: pack.productId,
      purchaseToken: purchase.purchaseToken,
      orderId: purchase.orderId,
      packageName: purchase.packageName || GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
      playerUid: deps.playerUid,
    },
    deps.authToken
  );

  // Pending reported by Google Play server API (purchaseState === 2)
  if (serverResult.status === 'pending') {
    const pendingLedger = upsertPurchaseRecord(
      deps.ledger,
      {
        id: recId,
        productId: pack.productId,
        packName: pack.name,
        goldAmount: pack.goldAmount,
        formattedPrice: priceMeta.formattedPrice,
        currencyCode: priceMeta.currencyCode,
        orderId: serverResult.orderId ?? purchase.orderId ?? null,
        transactionKey: serverResult.transactionKey ?? null,
        status: 'pending',
        consumed: false,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        verifiedAtMs: null,
        message: serverResult.message,
      },
      {
        keepPendingToken: {
          productId: pack.productId,
          purchaseToken: purchase.purchaseToken,
          orderId: serverResult.orderId ?? purchase.orderId ?? null,
          formattedPrice: priceMeta.formattedPrice,
          currencyCode: priceMeta.currencyCode,
          recordedAtMs: nowMs,
        },
      }
    );
    return {
      ok: false,
      status: 'pending',
      goldAdded: 0,
      message: serverResult.message,
      wallet: deps.wallet,
      ledger: pendingLedger,
    };
  }

  // Server unconfigured or temporarily unreachable -> keep pending token safely, NEVER self-grant gold!
  if (serverResult.status === 'unconfigured') {
    const waitingLedger = upsertPurchaseRecord(
      deps.ledger,
      {
        id: recId,
        productId: pack.productId,
        packName: pack.name,
        goldAmount: pack.goldAmount,
        formattedPrice: priceMeta.formattedPrice,
        currencyCode: priceMeta.currencyCode,
        orderId: purchase.orderId ?? null,
        transactionKey: null,
        status: 'awaiting_server_verification',
        consumed: false,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        verifiedAtMs: null,
        message: serverResult.message,
      },
      {
        keepPendingToken: {
          productId: pack.productId,
          purchaseToken: purchase.purchaseToken,
          orderId: purchase.orderId ?? null,
          formattedPrice: priceMeta.formattedPrice,
          currencyCode: priceMeta.currencyCode,
          recordedAtMs: nowMs,
        },
      }
    );
    return {
      ok: false,
      status: 'server_unconfigured',
      goldAdded: 0,
      message: serverResult.message,
      wallet: deps.wallet,
      ledger: waitingLedger,
    };
  }

  // Canceled, Refunded, Voided, or Invalid -> zero gold granted, remove from pending queue
  if (
    serverResult.status === 'canceled' ||
    serverResult.status === 'refunded' ||
    serverResult.status === 'voided' ||
    serverResult.status === 'invalid' ||
    !serverResult.ok
  ) {
    const finalStatus: ClientPurchaseRecordStatus =
      serverResult.status === 'canceled'
        ? 'canceled'
        : serverResult.status === 'refunded'
        ? 'refunded'
        : serverResult.status === 'voided'
        ? 'voided'
        : 'invalid';

    const rejectedLedger = upsertPurchaseRecord(
      deps.ledger,
      {
        id: recId,
        productId: pack.productId,
        packName: pack.name,
        goldAmount: pack.goldAmount,
        formattedPrice: priceMeta.formattedPrice,
        currencyCode: priceMeta.currencyCode,
        orderId: serverResult.orderId ?? purchase.orderId ?? null,
        transactionKey: serverResult.transactionKey ?? null,
        status: finalStatus,
        consumed: false,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        verifiedAtMs: null,
        message: serverResult.message,
      },
      { removePendingToken: purchase.purchaseToken }
    );

    return {
      ok: false,
      status: finalStatus,
      goldAdded: 0,
      message: serverResult.message,
      wallet: deps.wallet,
      ledger: rejectedLedger,
    };
  }

  // Verified OR Already Granted by Server!
  const txKey = serverResult.transactionKey || `gp_purchase:${recId}`;
  let nextWallet = deps.wallet;
  let goldAdded = 0;
  let wasAlreadyCredited = serverResult.alreadyGranted;

  if (!serverResult.alreadyGranted && serverResult.goldGranted > 0) {
    const creditRes = creditGoldToWallet(deps.wallet, {
      amount: serverResult.goldGranted,
      source: 'google_play_purchase',
      label: `Google Play: ${pack.name} (+${serverResult.goldGranted} Altın)`,
      idempotencyKey: txKey,
      isAdminTest: false,
      timestampMs: serverResult.verifiedAtMs ?? nowMs,
    });
    if (creditRes.duplicate) {
      wasAlreadyCredited = true;
    } else if (creditRes.ok) {
      nextWallet = creditRes.wallet;
      goldAdded = creditRes.appliedAmount;
    }
  } else if (serverResult.alreadyGranted && !deps.wallet.claimedRewardKeys.includes(txKey)) {
    // Recovery case: server verified & recorded grant earlier, but app closed before
    // local wallet persisted or user restored on a fresh install.
    // Server returns goldGranted = pack.goldAmount on restore when verified & unrefunded,
    // OR 0 on strict duplicate submission.
    if (serverResult.goldGranted > 0) {
      const creditRes = creditGoldToWallet(deps.wallet, {
        amount: serverResult.goldGranted,
        source: 'google_play_purchase',
        label: `Google Play Geri Yükleme: ${pack.name} (+${serverResult.goldGranted} Altın)`,
        idempotencyKey: txKey,
        isAdminTest: false,
        timestampMs: serverResult.verifiedAtMs ?? nowMs,
      });
      if (creditRes.ok) {
        nextWallet = creditRes.wallet;
        goldAdded = creditRes.appliedAmount;
        wasAlreadyCredited = false;
      }
    }
  }

  // Consume consumable purchase on Google Play ONLY after server verified it
  let consumed = false;
  if (serverResult.shouldConsume) {
    try {
      const consumeRes = await deps.bridge.consumePurchase({
        purchaseToken: purchase.purchaseToken,
      });
      consumed = Boolean(consumeRes.consumed);
    } catch {
      consumed = false;
    }
  }

  const nextLedger = upsertPurchaseRecord(
    deps.ledger,
    {
      id: recId,
      productId: pack.productId,
      packName: pack.name,
      goldAmount: pack.goldAmount,
      formattedPrice: priceMeta.formattedPrice,
      currencyCode: priceMeta.currencyCode,
      orderId: serverResult.orderId ?? purchase.orderId ?? null,
      transactionKey: txKey,
      status: 'verified_credited',
      consumed,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
      verifiedAtMs: serverResult.verifiedAtMs ?? nowMs,
      message:
        goldAdded > 0
          ? `${pack.name} doğrulandı! +${goldAdded.toLocaleString('tr-TR')} Altın ortak cüzdanına eklendi.`
          : 'Bu satın alma daha önce doğrulanıp cüzdanına işlendi (çift ekleme engellendi).',
    },
    {
      removePendingToken: consumed ? purchase.purchaseToken : null,
      keepPendingToken: consumed
        ? null
        : {
            productId: pack.productId,
            purchaseToken: purchase.purchaseToken,
            orderId: serverResult.orderId ?? purchase.orderId ?? null,
            formattedPrice: priceMeta.formattedPrice,
            currencyCode: priceMeta.currencyCode,
            recordedAtMs: nowMs,
          },
    }
  );

  return {
    ok: true,
    status: wasAlreadyCredited && goldAdded === 0 ? 'already_credited' : 'credited',
    goldAdded,
    message:
      goldAdded > 0
        ? `${pack.name} doğrulandı ve +${goldAdded.toLocaleString('tr-TR')} Altın hesabına eklendi.`
        : 'Bu işlem daha önce ödüllendirildi; aynı satın alma iki kez eklenmez.',
    wallet: nextWallet,
    ledger: nextLedger,
  };
}

/**
 * Initiates a Google Play purchase on Android, then verifies via server before crediting gold.
 */
export async function executeGooglePlayPurchaseFlow(params: {
  readonly productId: GooglePlayGoldPackId;
  readonly storeProduct?: GooglePlayStoreProduct | null;
  readonly isAndroidRuntime: boolean;
  readonly bridge: GooglePlayBillingNativeBridge | null;
  readonly serverClient: BillingServerClient;
  readonly wallet: GoldWalletState;
  readonly ledger: GooglePlayPurchaseLedgerState;
  readonly isAdminTest?: boolean;
  readonly playerUid?: string;
  readonly authToken?: string;
  readonly nowMs?: number;
}): Promise<GooglePlayPurchaseExecutionOutcome> {
  const nowMs = params.nowMs ?? Date.now();

  if (!params.isAndroidRuntime || !params.bridge) {
    return {
      ok: false,
      status: 'blocked_non_android',
      goldAdded: 0,
      message:
        'Gerçek para ile altın satın alma yalnızca Google Play üzerinden dağıtılan Android sürümünde aktiftir.',
      wallet: params.wallet,
      ledger: params.ledger,
    };
  }

  if (params.isAdminTest) {
    return {
      ok: false,
      status: 'blocked_admin_test',
      goldAdded: 0,
      message: 'Admin Test Modu aktifken gerçek para satın alma işlemi yapılamaz.',
      wallet: params.wallet,
      ledger: params.ledger,
    };
  }

  const pack = getGooglePlayGoldPack(params.productId);
  if (!pack) {
    return {
      ok: false,
      status: 'invalid',
      goldAdded: 0,
      message: 'Seçilen altın paketi geçersiz.',
      wallet: params.wallet,
      ledger: params.ledger,
    };
  }

  const launchRes = await params.bridge.launchPurchase({
    productId: pack.productId,
    obfuscatedAccountId: params.playerUid,
  });

  if (launchRes.outcome === 'canceled') {
    const cancelLedger = upsertPurchaseRecord(params.ledger, {
      id: buildClientRecordId(pack.productId, `cancel_${nowMs}`),
      productId: pack.productId,
      packName: pack.name,
      goldAmount: pack.goldAmount,
      formattedPrice: params.storeProduct?.formattedPrice ?? null,
      currencyCode: params.storeProduct?.priceCurrencyCode ?? null,
      orderId: null,
      transactionKey: null,
      status: 'canceled',
      consumed: false,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
      verifiedAtMs: null,
      message: 'Satın alma kullanıcı tarafından iptal edildi. Ücret alınmadı ve altın eklenmedi.',
    });
    return {
      ok: false,
      status: 'canceled',
      goldAdded: 0,
      message: 'Satın alma iptal edildi. Hesabınızdan ücret alınmadı.',
      wallet: params.wallet,
      ledger: cancelLedger,
    };
  }

  if (launchRes.outcome === 'error' || !launchRes.purchase) {
    return {
      ok: false,
      status: 'error',
      goldAdded: 0,
      message:
        launchRes.debugMessage ||
        'Google Play satın alma başlatılamadı. Lütfen Google Play bağlantınızı kontrol edin.',
      wallet: params.wallet,
      ledger: params.ledger,
    };
  }

  return verifyAndSettleNativePurchase(
    launchRes.purchase,
    {
      formattedPrice: params.storeProduct?.formattedPrice ?? null,
      currencyCode: params.storeProduct?.priceCurrencyCode ?? null,
    },
    {
      bridge: params.bridge,
      serverClient: params.serverClient,
      wallet: params.wallet,
      ledger: params.ledger,
      isAdminTest: params.isAdminTest,
      playerUid: params.playerUid,
      authToken: params.authToken,
      nowMs,
    }
  );
}

export interface ReconcileRestoreOutcome {
  readonly ok: boolean;
  readonly checkedCount: number;
  readonly creditedCount: number;
  readonly pendingCount: number;
  readonly rejectedCount: number;
  readonly totalGoldAdded: number;
  readonly message: string;
  readonly wallet: GoldWalletState;
  readonly ledger: GooglePlayPurchaseLedgerState;
}

/**
 * Queries Google Play for owned/pending purchases + merges locally remembered
 * unfinalized tokens, then verifies every single one with the server.
 * Safe to invoke on app launch, app resume, or manual "Geri Yükle ve Doğrula".
 */
export async function reconcileAndRestoreGooglePlayPurchases(params: {
  readonly isAndroidRuntime: boolean;
  readonly bridge: GooglePlayBillingNativeBridge | null;
  readonly serverClient: BillingServerClient;
  readonly wallet: GoldWalletState;
  readonly ledger: GooglePlayPurchaseLedgerState;
  readonly isAdminTest?: boolean;
  readonly playerUid?: string;
  readonly authToken?: string;
  readonly nowMs?: number;
}): Promise<ReconcileRestoreOutcome> {
  const nowMs = params.nowMs ?? Date.now();
  if (!params.isAndroidRuntime || !params.bridge) {
    return {
      ok: false,
      checkedCount: 0,
      creditedCount: 0,
      pendingCount: 0,
      rejectedCount: 0,
      totalGoldAdded: 0,
      message: 'Satın alma geri yükleme yalnızca Google Play Android sürümünde çalışır.',
      wallet: params.wallet,
      ledger: params.ledger,
    };
  }

  if (params.isAdminTest) {
    return {
      ok: false,
      checkedCount: 0,
      creditedCount: 0,
      pendingCount: 0,
      rejectedCount: 0,
      totalGoldAdded: 0,
      message: 'Admin Test Modu aktifken satın alma geri yükleme çalıştırılmaz.',
      wallet: params.wallet,
      ledger: params.ledger,
    };
  }

  const queried = await params.bridge.queryPurchases();
  const byToken = new Map<
    string,
    {
      purchase: NativePlayPurchase;
      formattedPrice: string | null;
      currencyCode: string | null;
    }
  >();

  for (const p of queried.purchases || []) {
    if (p && p.purchaseToken) {
      byToken.set(p.purchaseToken, {
        purchase: p,
        formattedPrice: null,
        currencyCode: null,
      });
    }
  }

  // Also include locally persisted pending/unverified tokens so server status
  // (e.g. pending -> completed or refunded/canceled) is reconciled across app restarts
  for (const pending of params.ledger.pendingTokens) {
    if (!byToken.has(pending.purchaseToken)) {
      byToken.set(pending.purchaseToken, {
        purchase: {
          productId: pending.productId,
          purchaseToken: pending.purchaseToken,
          orderId: pending.orderId ?? undefined,
          purchaseState: 'PURCHASED',
          packageName: GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
        },
        formattedPrice: pending.formattedPrice,
        currencyCode: pending.currencyCode,
      });
    } else {
      const existing = byToken.get(pending.purchaseToken)!;
      byToken.set(pending.purchaseToken, {
        ...existing,
        formattedPrice: existing.formattedPrice ?? pending.formattedPrice,
        currencyCode: existing.currencyCode ?? pending.currencyCode,
      });
    }
  }

  let currentWallet = params.wallet;
  let currentLedger: GooglePlayPurchaseLedgerState = {
    ...params.ledger,
    lastReconciledAtMs: nowMs,
  };
  let creditedCount = 0;
  let pendingCount = 0;
  let rejectedCount = 0;
  let totalGoldAdded = 0;

  for (const entry of byToken.values()) {
    const res = await verifyAndSettleNativePurchase(
      entry.purchase,
      {
        formattedPrice: entry.formattedPrice,
        currencyCode: entry.currencyCode,
      },
      {
        bridge: params.bridge,
        serverClient: params.serverClient,
        wallet: currentWallet,
        ledger: currentLedger,
        isAdminTest: params.isAdminTest,
        playerUid: params.playerUid,
        authToken: params.authToken,
        nowMs,
      }
    );
    currentWallet = res.wallet;
    currentLedger = { ...res.ledger, lastReconciledAtMs: nowMs };
    if (res.goldAdded > 0) {
      creditedCount += 1;
      totalGoldAdded += res.goldAdded;
    } else if (res.status === 'pending' || res.status === 'server_unconfigured') {
      pendingCount += 1;
    } else if (
      res.status === 'canceled' ||
      res.status === 'refunded' ||
      res.status === 'voided' ||
      res.status === 'invalid'
    ) {
      rejectedCount += 1;
    }
  }

  const checkedCount = byToken.size;
  let message = 'Tüm Google Play satın alma kayıtları güncel.';
  if (totalGoldAdded > 0) {
    message = `${creditedCount} doğrulanmış satın alma geri yüklendi (+${totalGoldAdded.toLocaleString('tr-TR')} Altın).`;
  } else if (pendingCount > 0) {
    message = `${pendingCount} satın alma Google Play onayını bekliyor. Onaylandığında altın eklenecektir.`;
  } else if (rejectedCount > 0) {
    message = `${rejectedCount} iptal/iade veya geçersiz işlem tespit edildi (altın eklenmedi).`;
  }

  return {
    ok: true,
    checkedCount,
    creditedCount,
    pendingCount,
    rejectedCount,
    totalGoldAdded,
    message,
    wallet: currentWallet,
    ledger: currentLedger,
  };
}
