import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ScoreSessionRegistry } from './src/server/scoreValidator.ts';
import { AdminAuthService } from './src/server/adminAuth.ts';
import { GooglePlayPurchaseVerifier } from './src/server/googlePlayVerifier.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const registry = new ScoreSessionRegistry(process.env.SESSION_SECRET);
const googlePlayVerifier = new GooglePlayPurchaseVerifier({
  packageName: process.env.GOOGLE_PLAY_PACKAGE_NAME,
  serviceAccountJson: process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON,
  serviceAccountEmail: process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_EMAIL,
  serviceAccountPrivateKey: process.env.GOOGLE_PLAY_PRIVATE_KEY,
  ledgerDir: path.resolve(__dirname, 'data'),
});

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  // Lightweight security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'swamp-ghost-api' });
  });

  app.get('/api/time', (_req, res) => {
    const serverTimeMs = Date.now();
    const d = new Date(serverTimeMs);
    const utcDateKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
      d.getUTCDate()
    ).padStart(2, '0')}`;
    const nextResetMs = Date.UTC(
      d.getUTCFullYear(),
      d.getUTCMonth(),
      d.getUTCDate() + 1,
      0,
      0,
      0,
      0
    );
    // Turkey Time (Europe/Istanbul, permanent UTC+3)
    const turkeyOffsetMs = 3 * 60 * 60 * 1000;
    const tr = new Date(serverTimeMs + turkeyOffsetMs);
    const turkeyDateKey = `${tr.getUTCFullYear()}-${String(tr.getUTCMonth() + 1).padStart(2, '0')}-${String(
      tr.getUTCDate()
    ).padStart(2, '0')}`;
    const nextTurkeyResetMs =
      Date.UTC(tr.getUTCFullYear(), tr.getUTCMonth(), tr.getUTCDate() + 1, 0, 0, 0, 0) -
      turkeyOffsetMs;
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      ok: true,
      serverTimeMs,
      utcDateKey,
      nextResetMs,
      turkeyDateKey,
      nextTurkeyResetMs,
    });
  });

  // Stage 11: Google Play Billing Server-Side Verification Endpoints
  app.get('/api/billing/google-play/status', (_req, res) => {
    res.status(200).json(googlePlayVerifier.getStatus());
  });

  app.post('/api/billing/google-play/verify', async (req, res) => {
    const result = await googlePlayVerifier.verifyPurchase(req.body);
    res.status(result.httpStatus).json(result.body);
  });

  app.post('/api/billing/google-play/restore', async (req, res) => {
    const result = await googlePlayVerifier.restorePurchases(req.body);
    res.status(result.httpStatus).json(result.body);
  });

  app.post('/api/session/start', (req, res) => {
    const difficulty = req.body?.difficulty;
    const result = registry.startSession(difficulty);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.status(200).json({ ok: true, ...result.session });
  });

  app.post('/api/session/validate', (req, res) => {
    const result = registry.validateSubmission(req.body);
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        code: result.code,
        error: result.error,
      });
      return;
    }
    res.status(200).json({ ok: true, validated: result.validated });
  });

  app.post('/api/session/revive', (req, res) => {
    const result = registry.validateRevive(req.body);
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        code: result.code,
        error: result.error,
      });
      return;
    }
    res.status(200).json({ ok: true, validated: result.validated });
  });

  app.post('/api/rewards/validate-migration', (req, res) => {
    const result = registry.validateWalletMigration(req.body);
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        code: result.code,
        error: result.error,
      });
      return;
    }
    res.status(200).json({ ok: true, validated: result.validated });
  });

  const adminAuth = new AdminAuthService({
    adminEmails: process.env.ADMIN_EMAILS,
    adminPasscode: process.env.ADMIN_PASSCODE,
    sessionSecret: process.env.SESSION_SECRET,
    isProduction,
  });

  app.get('/api/admin/status', (req, res) => {
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verified = adminAuth.verifyAdminToken(bearer);
    res.status(200).json({
      ok: true,
      authorized: verified.valid,
      passcodeConfigured: adminAuth.isPasscodeConfigured(),
    });
  });

  app.post('/api/admin/authorize', async (req, res) => {
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const firebaseIdToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : undefined;
    const devModeQuery = req.body?.devModeQuery === true;

    const result = await adminAuth.authorize({
      firebaseIdToken: firebaseIdToken || undefined,
      passcode,
      devModeQuery,
    });
    res.status(200).json({
      ok: true,
      authorized: result.authorized,
      method: result.method,
      adminToken: result.adminToken,
      passcodeConfigured: result.passcodeConfigured,
    });
  });

  // Guard static /assets/* requests so missing media files (e.g. .mp4 videos)
  // NEVER silently fall back to SPA index.html (HTTP 200 text/html), which causes
  // opaque MEDIA_ERR_SRC_NOT_SUPPORTED / NETWORK_NO_SOURCE failures in <video>.
  const assetsRootDir = isProduction
    ? path.resolve(__dirname, 'dist', 'assets')
    : path.resolve(__dirname, 'public', 'assets');
  app.use('/assets', (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    let decodedSubPath = '';
    try {
      decodedSubPath = decodeURIComponent(req.path || '');
    } catch {
      res.status(400).json({ ok: false, error: 'INVALID_ASSET_PATH' });
      return;
    }
    const candidatePath = path.resolve(assetsRootDir, `.${decodedSubPath}`);
    const insideRoot =
      candidatePath === assetsRootDir ||
      candidatePath.startsWith(`${assetsRootDir}${path.sep}`);
    if (!insideRoot) {
      res.status(403).json({ ok: false, error: 'FORBIDDEN_ASSET_PATH' });
      return;
    }
    if (!fs.existsSync(candidatePath) || !fs.statSync(candidatePath).isFile()) {
      // In dev mode, Vite also serves hashed/bundled assets or src/assets via its own pipeline
      // if they exist under src/assets; only return 404 when absent from both public/assets & src/assets.
      if (!isProduction) {
        const srcAssetAlt = path.resolve(__dirname, 'src', 'assets', `.${decodedSubPath}`);
        const insideSrcAlt =
          srcAssetAlt === path.resolve(__dirname, 'src', 'assets') ||
          srcAssetAlt.startsWith(`${path.resolve(__dirname, 'src', 'assets')}${path.sep}`);
        if (insideSrcAlt && fs.existsSync(srcAssetAlt) && fs.statSync(srcAssetAlt).isFile()) {
          next();
          return;
        }
      }
      res.status(404).json({
        ok: false,
        error: 'ASSET_NOT_FOUND',
        path: `/assets${decodedSubPath}`,
      });
      return;
    }
    res.sendFile(candidatePath);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Swamp Ghost server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Swamp Ghost server:', err);
  process.exit(1);
});
