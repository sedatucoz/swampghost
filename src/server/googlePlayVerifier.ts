import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  getGooglePlayProduct,
  GOOGLE_PLAY_ANDROID_PACKAGE_NAME,
  type GooglePlayProductId,
  type ServerBillingStatusResponse,
  type ServerVerifyPurchaseResponse,
} from '../game/googlePlayBilling.ts';

// ============================================================================
// Stage 11: Server-Side Google Play Purchase Verifier & Idempotent Ledger
// ============================================================================
// Security guarantees:
// 1. Authoritative gold amounts come strictly from the server catalog — NEVER
//    from client request payloads.
// 2. Real-money purchases are verified against Google Play Developer API v3
//    (`androidpublisher.googleapis.com`) using OAuth2 Service Account JWT from
//    server-side `process.env` secrets.
// 3. When Google Play Service Account credentials are NOT configured, the
//    verifier honestly refuses with `status: 'unconfigured'` and 0 gold.
// 4. Every purchaseToken is SHA-256 hashed before persisting to the atomic
//    server ledger (`data/google-play-billing-ledger.json`), preventing both
//    double-crediting across restarts and raw token leakage.
// 5. Pending (purchaseState === 2), Canceled (purchaseState === 1), Refunded,
//    Voided, and Invalid purchases strictly yield 0 gold.
// ============================================================================

const GOOGLE_OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_PLAY_PUBLISHER_ORIGIN = 'https://androidpublisher.googleapis.com';
const GOOGLE_PLAY_SCOPE = 'https://www.googleapis.com/auth/androidpublisher';

const SAFE_TOKEN_REGEX = /^[A-Za-z0-9._:-]{12,512}$/;
const SAFE_ORDER_ID_REGEX = /^[A-Za-z0-9._-]{4,128}$/;

export interface GooglePlayApiProductPurchase {
  /** 0 = Purchased, 1 = Canceled, 2 = Pending */
  readonly purchaseState: 0 | 1 | 2;
  /** 0 = Yet to be consumed, 1 = Consumed */
  readonly consumptionState?: 0 | 1;
  /** 0 = Yet to be acknowledged, 1 = Acknowledged */
  readonly acknowledgementState?: 0 | 1;
  /** 0 = Test purchase (Play License Tester), 1 = Promo, undefined = Production */
  readonly purchaseType?: 0 | 1 | 2;
  readonly orderId?: string;
  readonly purchaseTimeMillis?: string;
  readonly regionCode?: string;
  /** Custom flag set when voided/refunded purchase detected */
  readonly voided?: boolean;
  readonly refunded?: boolean;
}

export type ExternalGooglePlayLookupResult =
  | {
      readonly ok: true;
      readonly purchase: GooglePlayApiProductPurchase;
      readonly source: 'google_play_developer_api' | 'google_play_test_verifier';
    }
  | {
      readonly ok: false;
      readonly reason: 'not_found' | 'invalid_token' | 'api_error' | 'unconfigured';
      readonly message: string;
    };

export type GooglePlayLookupFn = (params: {
  readonly packageName: string;
  readonly productId: GooglePlayProductId;
  readonly purchaseToken: string;
}) => Promise<ExternalGooglePlayLookupResult>;

export interface ServerLedgerEntry {
  readonly tokenHash: string;
  readonly transactionKey: string;
  readonly productId: GooglePlayProductId;
  readonly orderId: string | null;
  readonly playerUid: string | null;
  readonly goldGranted: number;
  readonly crystalsGranted?: number;
  readonly permanentExtraLivesGranted?: number;
  readonly phoenixHelperUnlocked?: boolean;
  readonly dragonHelperUnlocked?: boolean;
  readonly dragonTargetLevel?: number;
  readonly status: 'verified' | 'pending' | 'canceled' | 'refunded' | 'voided' | 'invalid';
  readonly isTestPurchase: boolean;
  readonly createdAtMs: number;
  readonly updatedAtMs: number;
  readonly verifiedAtMs: number | null;
}

interface PersistedServerLedgerFile {
  readonly version: 1;
  readonly entries: Record<string, ServerLedgerEntry>;
}

interface GoogleServiceAccountCredentials {
  readonly clientEmail: string;
  readonly privateKey: string;
}

export interface GooglePlayVerifierOptions {
  readonly packageName?: string;
  readonly serviceAccountJson?: string;
  readonly serviceAccountEmail?: string;
  readonly serviceAccountPrivateKey?: string;
  readonly ledgerDir?: string;
  readonly ledgerFilename?: string;
  readonly persistToDisk?: boolean;
  /** Optional injectable lookup used strictly by unit/integration test suites */
  readonly customLookup?: GooglePlayLookupFn;
  readonly fetchImpl?: typeof fetch;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input, 'utf8');
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function parseServiceAccountCredentials(
  options: GooglePlayVerifierOptions
): GoogleServiceAccountCredentials | null {
  const rawJson = options.serviceAccountJson?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as {
        client_email?: unknown;
        private_key?: unknown;
      };
      if (
        typeof parsed.client_email === 'string' &&
        parsed.client_email.includes('@') &&
        typeof parsed.private_key === 'string' &&
        parsed.private_key.includes('BEGIN')
      ) {
        return {
          clientEmail: parsed.client_email.trim(),
          privateKey: parsed.private_key.replace(/\\n/g, '\n'),
        };
      }
    } catch {
      return null;
    }
  }

  const email = options.serviceAccountEmail?.trim();
  const key = options.serviceAccountPrivateKey?.trim();
  if (email && email.includes('@') && key && key.includes('BEGIN')) {
    return {
      clientEmail: email,
      privateKey: key.replace(/\\n/g, '\n'),
    };
  }
  return null;
}

export function hashPurchaseToken(purchaseToken: string): string {
  return crypto.createHash('sha256').update(purchaseToken.trim(), 'utf8').digest('hex');
}

export class GooglePlayPurchaseVerifier {
  private readonly packageName: string;
  private readonly credentials: GoogleServiceAccountCredentials | null;
  private readonly customLookup?: GooglePlayLookupFn;
  private readonly fetchImpl: typeof fetch;
  private readonly persistToDisk: boolean;
  private readonly ledgerFilePath: string | null;
  private entries = new Map<string, ServerLedgerEntry>();
  private cachedAccessToken: { token: string; expiresAtMs: number } | null = null;

  constructor(options: GooglePlayVerifierOptions = {}) {
    const pkg = options.packageName?.trim() || GOOGLE_PLAY_ANDROID_PACKAGE_NAME;
    this.packageName = /^[a-zA-Z0-9._]{3,120}$/.test(pkg)
      ? pkg
      : GOOGLE_PLAY_ANDROID_PACKAGE_NAME;
    this.credentials = parseServiceAccountCredentials(options);
    this.customLookup = options.customLookup;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.persistToDisk = options.persistToDisk ?? true;

    if (this.persistToDisk) {
      const baseDir = path.resolve(options.ledgerDir || path.resolve(process.cwd(), 'data'));
      const safeName = path.basename(options.ledgerFilename || 'google-play-billing-ledger.json');
      const resolved = path.resolve(baseDir, safeName);
      if (!resolved.startsWith(baseDir + path.sep)) {
        throw new Error('Invalid billing ledger path confinement');
      }
      this.ledgerFilePath = resolved;
      this.loadLedgerFromDisk();
    } else {
      this.ledgerFilePath = null;
    }
  }

  isConfigured(): boolean {
    return Boolean(this.credentials || this.customLookup);
  }

  getStatus(): ServerBillingStatusResponse {
    const configured = this.isConfigured();
    return {
      ok: true,
      verificationConfigured: configured,
      packageName: this.packageName,
      mode: configured ? 'google_play_developer_api' : 'unconfigured',
      message: configured
        ? 'Google Play sunucu doğrulama servisi aktif.'
        : 'Google Play Developer API hizmet hesabı henüz sunucuda tanımlı değil. Gerçek satın alma doğrulaması için GOOGLE_PLAY_SERVICE_ACCOUNT_JSON (veya e-posta + gizli anahtar) tanımlanmalıdır.',
    };
  }

  getLedgerSnapshot(): readonly ServerLedgerEntry[] {
    return Array.from(this.entries.values());
  }

  private loadLedgerFromDisk(): void {
    if (!this.ledgerFilePath) return;
    try {
      if (!fs.existsSync(this.ledgerFilePath)) return;
      const raw = fs.readFileSync(this.ledgerFilePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedServerLedgerFile>;
      if (parsed && parsed.entries && typeof parsed.entries === 'object') {
        for (const [key, entry] of Object.entries(parsed.entries)) {
          if (entry && typeof entry.tokenHash === 'string' && typeof entry.productId === 'string') {
            this.entries.set(key, entry);
          }
        }
      }
    } catch {
      // Corrupt or unreadable ledger starts fresh cleanly without crashing server startup
    }
  }

  private saveLedgerToDisk(): void {
    if (!this.ledgerFilePath) return;
    try {
      const dir = path.dirname(this.ledgerFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const payload: PersistedServerLedgerFile = {
        version: 1,
        entries: Object.fromEntries(this.entries.entries()),
      };
      const tmpPath = `${this.ledgerFilePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
      fs.renameSync(tmpPath, this.ledgerFilePath);
    } catch {
      // Disk persistence errors never expose secrets or crash active server
    }
  }

  private async getGoogleAccessToken(): Promise<string | null> {
    if (!this.credentials) return null;
    const nowMs = Date.now();
    if (this.cachedAccessToken && this.cachedAccessToken.expiresAtMs - 60_000 > nowMs) {
      return this.cachedAccessToken.token;
    }

    const iat = Math.floor(nowMs / 1000);
    const exp = iat + 3600;
    const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claimSet = base64UrlEncode(
      JSON.stringify({
        iss: this.credentials.clientEmail,
        scope: GOOGLE_PLAY_SCOPE,
        aud: GOOGLE_OAUTH_TOKEN_URL,
        iat,
        exp,
      })
    );
    const unsignedJwt = `${header}.${claimSet}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(unsignedJwt);
    signer.end();
    const signature = base64UrlEncode(signer.sign(this.credentials.privateKey));
    const assertion = `${unsignedJwt}.${signature}`;

    const body = new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    });

    const response = await this.fetchImpl(GOOGLE_OAUTH_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!response.ok) return null;

    const data = (await response.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!data.access_token) return null;

    this.cachedAccessToken = {
      token: data.access_token,
      expiresAtMs: nowMs + Math.max(300, Number(data.expires_in) || 3600) * 1000,
    };
    return this.cachedAccessToken.token;
  }

  private async lookupWithGooglePlayApi(params: {
    readonly packageName: string;
    readonly productId: GooglePlayProductId;
    readonly purchaseToken: string;
  }): Promise<ExternalGooglePlayLookupResult> {
    if (this.customLookup) {
      return this.customLookup(params);
    }

    if (!this.credentials) {
      return {
        ok: false,
        reason: 'unconfigured',
        message:
          'Google Play sunucu doğrulama anahtarı yapılandırılmamış. Sunucu doğrulaması olmadan altın eklenmez.',
      };
    }

    try {
      const accessToken = await this.getGoogleAccessToken();
      if (!accessToken) {
        return {
          ok: false,
          reason: 'api_error',
          message: 'Google Play Developer API kimlik doğrulaması başarısız oldu.',
        };
      }

      const encodedPkg = encodeURIComponent(params.packageName);
      const encodedProduct = encodeURIComponent(params.productId);
      const encodedToken = encodeURIComponent(params.purchaseToken);
      const endpoint = `${GOOGLE_PLAY_PUBLISHER_ORIGIN}/androidpublisher/v3/applications/${encodedPkg}/purchases/products/${encodedProduct}/tokens/${encodedToken}`;

      const res = await this.fetchImpl(endpoint, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
      });

      if (res.status === 404 || res.status === 410) {
        return {
          ok: false,
          reason: 'not_found',
          message: 'Satın alma kaydı Google Play üzerinde bulunamadı veya süresi doldu.',
        };
      }
      if (res.status === 400) {
        return {
          ok: false,
          reason: 'invalid_token',
          message: 'Geçersiz Google Play satın alma belirteci.',
        };
      }
      if (!res.ok) {
        return {
          ok: false,
          reason: 'api_error',
          message: `Google Play doğrulama yanıtı başarısız (HTTP ${res.status}).`,
        };
      }

      const payload = (await res.json()) as Partial<GooglePlayApiProductPurchase>;
      const rawState = payload.purchaseState;
      const purchaseState: 0 | 1 | 2 = rawState === 0 || rawState === 1 || rawState === 2 ? rawState : 1;

      return {
        ok: true,
        source: 'google_play_developer_api',
        purchase: {
          purchaseState,
          consumptionState: payload.consumptionState,
          acknowledgementState: payload.acknowledgementState,
          purchaseType: payload.purchaseType,
          orderId: typeof payload.orderId === 'string' ? payload.orderId : undefined,
          purchaseTimeMillis: payload.purchaseTimeMillis,
          regionCode: payload.regionCode,
          voided: Boolean(payload.voided),
          refunded: Boolean(payload.refunded),
        },
      };
    } catch {
      return {
        ok: false,
        reason: 'api_error',
        message: 'Google Play Developer API bağlantı hatası oluştu.',
      };
    }
  }

  /**
   * Authoritatively verifies a Google Play one-time gold pack purchase.
   * Never trusts client-supplied gold amounts or client-side success flags.
   */
  async verifyPurchase(rawBody: unknown): Promise<{
    readonly httpStatus: number;
    readonly body: ServerVerifyPurchaseResponse;
  }> {
    const input = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<
      string,
      unknown
    >;

    const productId = typeof input.productId === 'string' ? input.productId.trim() : '';
    const purchaseToken =
      typeof input.purchaseToken === 'string' ? input.purchaseToken.trim() : '';
    const clientOrderId =
      typeof input.orderId === 'string' && SAFE_ORDER_ID_REGEX.test(input.orderId.trim())
        ? input.orderId.trim()
        : null;
    const requestedPkg =
      typeof input.packageName === 'string' ? input.packageName.trim() : this.packageName;
    const playerUid =
      typeof input.playerUid === 'string' && input.playerUid.trim().length <= 128
        ? input.playerUid.trim()
        : null;

    // 1. Validate allowlisted SKU (Gold, Crystal, or Permanent +1 Can) & token format & package name
    const pack = getGooglePlayProduct(productId);
    if (!pack) {
      return {
        httpStatus: 400,
        body: {
          ok: false,
          status: 'invalid',
          code: 'UNKNOWN_PRODUCT_ID',
          message: 'Geçersiz Google Play ürün kimliği.',
          goldGranted: 0,
          alreadyGranted: false,
          shouldConsume: false,
        },
      };
    }

    if (!SAFE_TOKEN_REGEX.test(purchaseToken)) {
      return {
        httpStatus: 400,
        body: {
          ok: false,
          status: 'invalid',
          code: 'INVALID_PURCHASE_TOKEN',
          message: 'Geçersiz satın alma belirteci biçimi.',
          productId: pack.productId,
          goldGranted: 0,
          alreadyGranted: false,
          shouldConsume: false,
        },
      };
    }

    if (requestedPkg !== this.packageName) {
      return {
        httpStatus: 400,
        body: {
          ok: false,
          status: 'invalid',
          code: 'PACKAGE_NAME_MISMATCH',
          message: 'Uygulama paket kimliği eşleşmiyor.',
          productId: pack.productId,
          goldGranted: 0,
          alreadyGranted: false,
          shouldConsume: false,
        },
      };
    }

    const nowMs = Date.now();
    const tokenHash = hashPurchaseToken(purchaseToken);
    const transactionKey = `gp_purchase:${tokenHash.slice(0, 24)}`;
    const existing = this.entries.get(tokenHash);

    // 2. If server credentials are not configured, refuse honestly (never fake verification)
    if (!this.isConfigured()) {
      return {
        httpStatus: 503,
        body: {
          ok: false,
          status: 'unconfigured',
          code: 'GOOGLE_PLAY_SERVER_NOT_CONFIGURED',
          message:
            'Google Play sunucu doğrulaması henüz yapılandırılmamış. İstemci onayı tek başına kabul edilmez ve altın eklenmez.',
          productId: pack.productId,
          orderId: clientOrderId ?? undefined,
          goldGranted: 0,
          alreadyGranted: false,
          shouldConsume: false,
        },
      };
    }

    // 3. Re-query Google Play API (even for existing entries we check refund/voided status!)
    const lookup = await this.lookupWithGooglePlayApi({
      packageName: this.packageName,
      productId: pack.productId,
      purchaseToken,
    });

    if (!lookup.ok) {
      if (lookup.reason === 'unconfigured') {
        return {
          httpStatus: 503,
          body: {
            ok: false,
            status: 'unconfigured',
            code: 'GOOGLE_PLAY_SERVER_NOT_CONFIGURED',
            message: lookup.message,
            productId: pack.productId,
            goldGranted: 0,
            alreadyGranted: false,
            shouldConsume: false,
          },
        };
      }
      if (lookup.reason === 'api_error') {
        return {
          httpStatus: 502,
          body: {
            ok: false,
            status: 'unconfigured',
            code: 'GOOGLE_PLAY_API_UNAVAILABLE',
            message: lookup.message,
            productId: pack.productId,
            goldGranted: 0,
            alreadyGranted: false,
            shouldConsume: false,
          },
        };
      }
      const invalidEntry: ServerLedgerEntry = {
        tokenHash,
        transactionKey,
        productId: pack.productId,
        orderId: clientOrderId,
        playerUid,
        goldGranted: 0,
        status: 'invalid',
        isTestPurchase: false,
        createdAtMs: existing?.createdAtMs ?? nowMs,
        updatedAtMs: nowMs,
        verifiedAtMs: null,
      };
      this.entries.set(tokenHash, invalidEntry);
      this.saveLedgerToDisk();
      return {
        httpStatus: 400,
        body: {
          ok: false,
          status: 'invalid',
          code: 'PLAY_RECEIPT_INVALID',
          message: lookup.message,
          productId: pack.productId,
          transactionKey,
          goldGranted: 0,
          alreadyGranted: false,
          shouldConsume: false,
        },
      };
    }

    const playPurchase = lookup.purchase;
    const resolvedOrderId = playPurchase.orderId ?? clientOrderId ?? existing?.orderId ?? null;
    const isTestPurchase = playPurchase.purchaseType === 0;

    // 4. Refunded or Voided check
    if (playPurchase.refunded || playPurchase.voided) {
      const status = playPurchase.refunded ? 'refunded' : 'voided';
      const voidedEntry: ServerLedgerEntry = {
        tokenHash,
        transactionKey,
        productId: pack.productId,
        orderId: resolvedOrderId,
        playerUid,
        goldGranted: 0,
        status,
        isTestPurchase,
        createdAtMs: existing?.createdAtMs ?? nowMs,
        updatedAtMs: nowMs,
        verifiedAtMs: null,
      };
      this.entries.set(tokenHash, voidedEntry);
      this.saveLedgerToDisk();
      return {
        httpStatus: 200,
        body: {
          ok: false,
          status,
          code: status === 'refunded' ? 'PURCHASE_REFUNDED' : 'PURCHASE_VOIDED',
          message:
            status === 'refunded'
              ? 'Bu satın alma iade edildiği için altın tanımlanmaz.'
              : 'Bu satın alma Google Play tarafından geçersiz kılındı.',
          productId: pack.productId,
          orderId: resolvedOrderId ?? undefined,
          transactionKey,
          goldGranted: 0,
          alreadyGranted: false,
          shouldConsume: false,
          verificationSource: lookup.source,
        },
      };
    }

    // 5. Pending check (purchaseState === 2) -> NEVER grant gold yet!
    if (playPurchase.purchaseState === 2) {
      const pendingEntry: ServerLedgerEntry = {
        tokenHash,
        transactionKey,
        productId: pack.productId,
        orderId: resolvedOrderId,
        playerUid,
        goldGranted: 0,
        status: 'pending',
        isTestPurchase,
        createdAtMs: existing?.createdAtMs ?? nowMs,
        updatedAtMs: nowMs,
        verifiedAtMs: null,
      };
      this.entries.set(tokenHash, pendingEntry);
      this.saveLedgerToDisk();
      return {
        httpStatus: 200,
        body: {
          ok: false,
          status: 'pending',
          code: 'PURCHASE_PENDING',
          message:
            'Satın alma Google Play onayını bekliyor. Ödeme tamamlanmadan altın eklenmez.',
          productId: pack.productId,
          orderId: resolvedOrderId ?? undefined,
          transactionKey,
          goldGranted: 0,
          alreadyGranted: false,
          shouldConsume: false,
          verificationSource: lookup.source,
        },
      };
    }

    // 6. Canceled check (purchaseState === 1) -> NEVER grant gold!
    if (playPurchase.purchaseState === 1) {
      const canceledEntry: ServerLedgerEntry = {
        tokenHash,
        transactionKey,
        productId: pack.productId,
        orderId: resolvedOrderId,
        playerUid,
        goldGranted: 0,
        status: 'canceled',
        isTestPurchase,
        createdAtMs: existing?.createdAtMs ?? nowMs,
        updatedAtMs: nowMs,
        verifiedAtMs: null,
      };
      this.entries.set(tokenHash, canceledEntry);
      this.saveLedgerToDisk();
      return {
        httpStatus: 200,
        body: {
          ok: false,
          status: 'canceled',
          code: 'PURCHASE_CANCELED',
          message: 'Satın alma iptal edildiği için altın eklenmedi.',
          productId: pack.productId,
          orderId: resolvedOrderId ?? undefined,
          transactionKey,
          goldGranted: 0,
          alreadyGranted: false,
          shouldConsume: false,
          verificationSource: lookup.source,
        },
      };
    }

    // 7. Strict idempotency: already verified & granted in server ledger!
    // - Consumables (Gold/Crystal): return 0 so retries never double-credit.
    // - Non-consumables (Permanent +1 Can / Phoenix / Dragon Starter & Evolutions): confirm
    //   permanent ownership/level on restore while returning 0 bonuses so rewards are NEVER granted twice!
    if (existing && existing.status === 'verified') {
      const isPhoenix = pack.kind === 'legendary_phoenix_helper';
      const isDragon =
        pack.kind === 'legendary_dragon_pack' ||
        pack.kind === 'dragon_evolution' ||
        pack.kind === 'dragon_full_evolution';
      return {
        httpStatus: 200,
        body: {
          ok: true,
          status: 'already_granted',
          code: 'DUPLICATE_PURCHASE_TOKEN',
          message: isPhoenix
            ? 'Efsanevi Anka Hayaleti kalıcı sahipliği Google Play üzerinde doğrulandı.'
            : isDragon
            ? `Efsanevi Ejderha${pack.targetDragonLevel && pack.targetDragonLevel > 1 ? ` (Sv. ${pack.targetDragonLevel})` : ''} kalıcı sahipliği Google Play üzerinde doğrulandı.`
            : pack.kind === 'permanent_extra_life'
            ? 'Kalıcı +1 Can sahipliği Google Play üzerinde doğrulandı.'
            : 'Bu işlem daha önce doğrulanıp ödüllendirildi; aynı işlem iki kez eklenmez.',
          productId: pack.productId,
          orderId: resolvedOrderId ?? undefined,
          transactionKey: existing.transactionKey,
          goldGranted: 0,
          crystalsGranted: 0,
          permanentExtraLivesGranted:
            pack.kind === 'permanent_extra_life' ? pack.extraLifeAmount : 0,
          phoenixHelperUnlocked: isPhoenix,
          dragonHelperUnlocked: isDragon,
          dragonTargetLevel: isDragon ? pack.targetDragonLevel : undefined,
          dragonStagesGranted: [],
          alreadyGranted: true,
          shouldConsume: pack.consumable,
          shouldAcknowledge: !pack.consumable,
          verifiedAtMs: existing.verifiedAtMs ?? nowMs,
          verificationSource: lookup.source,
        },
      };
    }

    // 8. Valid purchased state (purchaseState === 0) & first-time grant -> record atomically & return authoritative grant!
    const isPhoenix = pack.kind === 'legendary_phoenix_helper';
    const isDragon =
      pack.kind === 'legendary_dragon_pack' ||
      pack.kind === 'dragon_evolution' ||
      pack.kind === 'dragon_full_evolution';
    const verifiedEntry: ServerLedgerEntry = {
      tokenHash,
      transactionKey,
      productId: pack.productId,
      orderId: resolvedOrderId,
      playerUid,
      goldGranted: pack.goldAmount,
      crystalsGranted: pack.crystalAmount,
      permanentExtraLivesGranted: pack.extraLifeAmount,
      phoenixHelperUnlocked: isPhoenix,
      dragonHelperUnlocked: isDragon,
      dragonTargetLevel: isDragon ? pack.targetDragonLevel : undefined,
      status: 'verified',
      isTestPurchase,
      createdAtMs: existing?.createdAtMs ?? nowMs,
      updatedAtMs: nowMs,
      verifiedAtMs: nowMs,
    };
    this.entries.set(tokenHash, verifiedEntry);
    this.saveLedgerToDisk();

    const grantMessage = isPhoenix
      ? `${pack.name} Google Play tarafından doğrulandı! Kalıcı sahiplik, +${pack.goldAmount.toLocaleString('tr-TR')} Altın, +${pack.crystalAmount} Kristal ve tüm sihirli eşyalardan ×2 hediye tanımlandı.`
      : pack.kind === 'legendary_dragon_pack'
      ? `${pack.name} Google Play tarafından doğrulandı! Efsanevi Ejderha (Sv. 1), +${pack.goldAmount.toLocaleString('tr-TR')} Altın, +${pack.crystalAmount} Kristal ve tüm 5 sihirli eşyadan ×2 tanımlandı.`
      : pack.kind === 'dragon_evolution' || pack.kind === 'dragon_full_evolution'
      ? `${pack.name} Google Play tarafından doğrulandı! Efsanevi Ejderha Sv. ${pack.targetDragonLevel ?? 5} oldu (+${pack.goldAmount.toLocaleString('tr-TR')} Altın + ${pack.crystalAmount} Kristal).`
      : pack.kind === 'crystal_pack'
      ? `${pack.name} Google Play tarafından doğrulandı (+${pack.crystalAmount.toLocaleString('tr-TR')} Kristal).`
      : pack.kind === 'permanent_extra_life'
      ? `${pack.name} Google Play tarafından doğrulandı (+1 Kalıcı Can Kapasitesi).`
      : `${pack.name} Google Play tarafından doğrulandı (+${pack.goldAmount.toLocaleString('tr-TR')} Altın).`;

    return {
      httpStatus: 200,
      body: {
        ok: true,
        status: 'verified',
        message: grantMessage,
        productId: pack.productId,
        orderId: resolvedOrderId ?? undefined,
        transactionKey,
        goldGranted: pack.goldAmount,
        crystalsGranted: pack.crystalAmount,
        abilityGrants: pack.abilityGrants,
        permanentExtraLivesGranted: pack.extraLifeAmount,
        phoenixHelperUnlocked: isPhoenix,
        dragonHelperUnlocked: isDragon,
        dragonTargetLevel: isDragon ? pack.targetDragonLevel : undefined,
        dragonStagesGranted: isDragon ? pack.dragonStages : undefined,
        alreadyGranted: false,
        shouldConsume: pack.consumable,
        shouldAcknowledge: !pack.consumable,
        verifiedAtMs: nowMs,
        verificationSource: lookup.source,
      },
    };
  }

  /**
   * Batch restore & reconciliation endpoint for app relaunch or manual restore.
   */
  async restorePurchases(rawBody: unknown): Promise<{
    readonly httpStatus: number;
    readonly body: {
      readonly ok: boolean;
      readonly results: readonly ServerVerifyPurchaseResponse[];
      readonly totalGoldGranted: number;
      readonly message: string;
    };
  }> {
    const input = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<
      string,
      unknown
    >;
    const rawList = Array.isArray(input.purchases) ? input.purchases.slice(0, 20) : [];
    const playerUid = typeof input.playerUid === 'string' ? input.playerUid : undefined;

    if (!this.isConfigured()) {
      return {
        httpStatus: 503,
        body: {
          ok: false,
          results: [],
          totalGoldGranted: 0,
          message:
            'Google Play sunucu doğrulaması yapılandırılmadığı için satın alma geri yükleme doğrulaması yapılamıyor.',
        },
      };
    }

    const results: ServerVerifyPurchaseResponse[] = [];
    let totalGoldGranted = 0;

    for (const item of rawList) {
      if (!item || typeof item !== 'object') continue;
      const itemObj = item as Record<string, unknown>;
      const res = await this.verifyPurchase({
        ...itemObj,
        playerUid: itemObj.playerUid ?? playerUid,
      });
      results.push(res.body);
      totalGoldGranted += res.body.goldGranted;
    }

    return {
      httpStatus: 200,
      body: {
        ok: true,
        results,
        totalGoldGranted,
        message:
          totalGoldGranted > 0
            ? `Doğrulanan satın almalardan toplam +${totalGoldGranted.toLocaleString('tr-TR')} Altın geri yüklendi.`
            : 'Tüm satın alma kayıtları doğrulandı ve güncel.',
      },
    };
  }
}
