import crypto from 'node:crypto';
import firebaseConfig from '../../firebase-applet-config.json';

const GOOGLE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const ADMIN_TOKEN_TTL_MS = 1000 * 60 * 60 * 4; // 4 hours in-memory session token
const DEFAULT_ADMIN_EMAIL = 'sedatucoz@gmail.com';

export interface VerifiedFirebaseClaims {
  sub: string;
  email: string;
  emailVerified: boolean;
  aud: string;
  iss: string;
  exp: number;
  iat: number;
}

export interface AdminAuthorizeRequest {
  firebaseIdToken?: string;
  passcode?: string;
  devModeQuery?: boolean;
}

export interface AdminAuthorizeResult {
  authorized: boolean;
  method: 'firebase_token' | 'passcode' | 'dev_preview' | 'none';
  adminEmail?: string;
  adminToken?: string;
  passcodeConfigured: boolean;
  reason?: string;
}

export interface AdminAuthOptions {
  adminEmails?: string;
  adminPasscode?: string;
  sessionSecret?: string;
  isProduction?: boolean;
  projectId?: string;
  fetchCerts?: () => Promise<Record<string, string>>;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAtMs: number;
}

function base64UrlDecodeToBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

function base64UrlEncode(data: Buffer | string): string {
  const buf = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Pure cryptographic RS256 Firebase ID token verifier (audience, issuer, expiration,
 * signature against Google's securetoken x509 certificates, and verified email).
 */
export function verifyFirebaseIdTokenWithCerts(
  idToken: string,
  certs: Record<string, string>,
  projectId: string,
  nowSec: number = Math.floor(Date.now() / 1000)
): VerifiedFirebaseClaims | null {
  if (typeof idToken !== 'string' || idToken.length < 20 || idToken.length > 8192) {
    return null;
  }
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  let header: { alg?: unknown; kid?: unknown };
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(base64UrlDecodeToBuffer(headerB64).toString('utf8'));
    payload = JSON.parse(base64UrlDecodeToBuffer(payloadB64).toString('utf8'));
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }
  const pem = certs[header.kid];
  if (!pem || typeof pem !== 'string') {
    return null;
  }

  let signatureValid = false;
  try {
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    signatureValid = verifier.verify(pem, base64UrlDecodeToBuffer(sigB64));
  } catch {
    return null;
  }
  if (!signatureValid) return null;

  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  const aud = typeof payload.aud === 'string' ? payload.aud : '';
  const iss = typeof payload.iss === 'string' ? payload.iss : '';
  const sub = typeof payload.sub === 'string' ? payload.sub : '';
  const exp = typeof payload.exp === 'number' ? payload.exp : 0;
  const iat = typeof payload.iat === 'number' ? payload.iat : 0;
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const emailVerified = payload.email_verified === true;

  if (aud !== projectId || iss !== expectedIssuer || !sub) return null;
  if (exp <= nowSec || iat > nowSec + 300) return null;
  if (!email || !email.includes('@')) return null;

  return {
    sub,
    email,
    emailVerified,
    aud,
    iss,
    exp,
    iat,
  };
}

export class AdminAuthService {
  private readonly adminEmailSet: Set<string>;
  private readonly adminPasscode: string;
  private readonly signingSecret: Buffer;
  private readonly isProduction: boolean;
  private readonly projectId: string;
  private readonly customFetchCerts?: () => Promise<Record<string, string>>;
  private certCache: CertCache | null = null;

  constructor(options: AdminAuthOptions = {}) {
    const rawEmails = options.adminEmails ?? process.env.ADMIN_EMAILS ?? DEFAULT_ADMIN_EMAIL;
    const parsedEmails = rawEmails
      .split(',')
      .map((entry) => entry.trim().toLowerCase())
      .filter((entry) => entry.length > 0 && entry.includes('@'));
    this.adminEmailSet = new Set(parsedEmails.length > 0 ? parsedEmails : [DEFAULT_ADMIN_EMAIL]);
    this.adminPasscode = (options.adminPasscode ?? process.env.ADMIN_PASSCODE ?? '').trim();
    const rawSecret = options.sessionSecret ?? process.env.SESSION_SECRET;
    this.signingSecret =
      rawSecret && rawSecret.trim().length >= 16
        ? crypto.createHash('sha256').update(`admin:${rawSecret.trim()}`).digest()
        : crypto.randomBytes(32);
    this.isProduction = options.isProduction ?? process.env.NODE_ENV === 'production';
    this.projectId = options.projectId ?? firebaseConfig.projectId;
    this.customFetchCerts = options.fetchCerts;
  }

  public isPasscodeConfigured(): boolean {
    return this.adminPasscode.length >= 6;
  }

  private async getPublicCerts(forceRefresh = false): Promise<Record<string, string>> {
    const nowMs = Date.now();
    if (!forceRefresh && this.certCache && nowMs < this.certCache.expiresAtMs) {
      return this.certCache.certs;
    }

    if (this.customFetchCerts) {
      const certs = await this.customFetchCerts();
      this.certCache = { certs, expiresAtMs: nowMs + 1000 * 60 * 30 };
      return certs;
    }

    const res = await fetch(GOOGLE_SECURETOKEN_CERTS_URL);
    if (!res.ok) {
      throw new Error(`Failed to fetch Firebase public keys (${res.status})`);
    }
    const cacheControl = res.headers.get('cache-control') || '';
    const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
    const maxAgeSec = maxAgeMatch ? Math.max(60, Math.min(86400, Number(maxAgeMatch[1]))) : 1800;
    const certs = (await res.json()) as Record<string, string>;
    this.certCache = { certs, expiresAtMs: nowMs + maxAgeSec * 1000 };
    return certs;
  }

  public issueAdminToken(subject: string, nowMs: number = Date.now()): string {
    const payload = {
      sub: subject,
      role: 'admin',
      iat: Math.floor(nowMs / 1000),
      exp: Math.floor((nowMs + ADMIN_TOKEN_TTL_MS) / 1000),
      jti: crypto.randomBytes(8).toString('hex'),
    };
    const encodedPayload = base64UrlEncode(JSON.stringify(payload));
    const sig = base64UrlEncode(
      crypto.createHmac('sha256', this.signingSecret).update(encodedPayload).digest()
    );
    return `${encodedPayload}.${sig}`;
  }

  public verifyAdminToken(
    token: string | undefined | null,
    nowMs: number = Date.now()
  ): { valid: boolean; subject?: string } {
    if (typeof token !== 'string' || !token.includes('.')) {
      return { valid: false };
    }
    const parts = token.split('.');
    if (parts.length !== 2) return { valid: false };
    const [encodedPayload, sig] = parts;
    const expectedSig = base64UrlEncode(
      crypto.createHmac('sha256', this.signingSecret).update(encodedPayload).digest()
    );
    if (!constantTimeStringEqual(sig, expectedSig)) {
      return { valid: false };
    }
    try {
      const parsed = JSON.parse(base64UrlDecodeToBuffer(encodedPayload).toString('utf8')) as {
        sub?: unknown;
        role?: unknown;
        exp?: unknown;
      };
      if (
        parsed.role !== 'admin' ||
        typeof parsed.sub !== 'string' ||
        typeof parsed.exp !== 'number'
      ) {
        return { valid: false };
      }
      if (parsed.exp <= Math.floor(nowMs / 1000)) {
        return { valid: false };
      }
      return { valid: true, subject: parsed.sub };
    } catch {
      return { valid: false };
    }
  }

  public async authorize(
    req: AdminAuthorizeRequest,
    nowSec: number = Math.floor(Date.now() / 1000)
  ): Promise<AdminAuthorizeResult> {
    const passcodeConfigured = this.isPasscodeConfigured();

    // 1. Primary path: cryptographically verified Firebase Auth ID token + verified allowlisted admin email
    if (typeof req.firebaseIdToken === 'string' && req.firebaseIdToken.trim().length > 0) {
      const token = req.firebaseIdToken.trim();
      try {
        let certs = await this.getPublicCerts(false);
        let claims = verifyFirebaseIdTokenWithCerts(token, certs, this.projectId, nowSec);
        if (!claims) {
          // Retry once with refreshed certificates in case Google rotated keys
          certs = await this.getPublicCerts(true);
          claims = verifyFirebaseIdTokenWithCerts(token, certs, this.projectId, nowSec);
        }
        if (claims && claims.emailVerified && this.adminEmailSet.has(claims.email)) {
          return {
            authorized: true,
            method: 'firebase_token',
            adminEmail: claims.email,
            adminToken: this.issueAdminToken(claims.email, nowSec * 1000),
            passcodeConfigured,
          };
        }
        return {
          authorized: false,
          method: 'none',
          passcodeConfigured,
          reason: claims ? 'NOT_ADMIN_ACCOUNT' : 'INVALID_FIREBASE_TOKEN',
        };
      } catch {
        return {
          authorized: false,
          method: 'none',
          passcodeConfigured,
          reason: 'TOKEN_VERIFICATION_UNAVAILABLE',
        };
      }
    }

    // 2. Optional server-configured ADMIN_PASSCODE (never hardcoded; constant-time verification)
    if (
      passcodeConfigured &&
      typeof req.passcode === 'string' &&
      req.passcode.trim().length > 0
    ) {
      if (constantTimeStringEqual(req.passcode.trim(), this.adminPasscode)) {
        return {
          authorized: true,
          method: 'passcode',
          adminToken: this.issueAdminToken('env-admin-passcode', nowSec * 1000),
          passcodeConfigured,
        };
      }
      return {
        authorized: false,
        method: 'none',
        passcodeConfigured,
        reason: 'INVALID_PASSCODE',
      };
    }

    // 3. Non-production local/dev preview query (?admin=1) — strictly disabled in production
    if (!this.isProduction && req.devModeQuery === true) {
      return {
        authorized: true,
        method: 'dev_preview',
        adminToken: this.issueAdminToken('dev-preview-admin', nowSec * 1000),
        passcodeConfigured,
      };
    }

    return {
      authorized: false,
      method: 'none',
      passcodeConfigured,
      reason: 'UNAUTHORIZED',
    };
  }
}
