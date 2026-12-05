import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import { getBossConfig } from './boss';
import {
  getCharacterDefinition,
  REGULAR_DEFEATED_BOSS_KINDS,
} from './characters';
import { DIFFICULTY_ORDER, getMaxEscapedGhosts } from './difficulty';
import {
  adminAddExp,
  adminForceGhostEscape,
  adminSetComboStreak,
  adminSetDifficulty,
  adminSetLevelExp,
  adminTriggerLevelIntro,
  advanceAdminBossToLowerBoundary,
  createInitialState,
  finishRound,
  getComboMultiplier,
  getHudSnapshot,
  returnToTitle,
  setAdminBossHp,
  setAdminSpeedMultiplier,
  spawnAdminGhostBatch,
  spawnAdminRegularGhost,
  startGame,
} from './engine';
import { getLevelRequiredXp, MAX_GAME_LEVEL } from './levels';
import type { GhostKind } from './types';
import { AdminAuthService } from '../server/adminAuth';

function base64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function signTestRs256Jwt(
  privateKeyPem: string,
  kid: string,
  payload: Record<string, unknown>
): string {
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid }));
  const body = base64Url(JSON.stringify(payload));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${body}`);
  signer.end();
  const sig = base64Url(signer.sign(privateKeyPem));
  return `${header}.${body}.${sig}`;
}

describe('Admin Server Authorization Security (RS256 Firebase ID Token + Passcode + Production Guard)', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const testKid = 'test-key-1';
  const testProjectId = 'swamp-ghost-test-project';
  const nowSec = Math.floor(Date.now() / 1000);

  const createService = (overrides: { isProduction?: boolean; adminPasscode?: string } = {}) =>
    new AdminAuthService({
      adminEmails: 'sedatucoz@gmail.com',
      adminPasscode: overrides.adminPasscode ?? '',
      sessionSecret: 'super-secret-test-signing-key-1234',
      isProduction: overrides.isProduction ?? true,
      projectId: testProjectId,
      fetchCerts: async () => ({ [testKid]: publicKey }),
    });

  it('authorizes verified RS256 Firebase ID token for allowlisted admin email and issues verifiable adminToken', async () => {
    const svc = createService({ isProduction: true });
    const idToken = signTestRs256Jwt(privateKey, testKid, {
      aud: testProjectId,
      iss: `https://securetoken.google.com/${testProjectId}`,
      sub: 'admin-uid-1',
      email: 'sedatucoz@gmail.com',
      email_verified: true,
      iat: nowSec - 60,
      exp: nowSec + 3600,
    });

    const res = await svc.authorize({ firebaseIdToken: idToken }, nowSec);
    assert.equal(res.authorized, true);
    assert.equal(res.method, 'firebase_token');
    assert.equal(res.adminEmail, 'sedatucoz@gmail.com');
    assert.ok(res.adminToken);

    const tokenCheck = svc.verifyAdminToken(res.adminToken, nowSec * 1000);
    assert.equal(tokenCheck.valid, true);
    assert.equal(tokenCheck.subject, 'sedatucoz@gmail.com');

    // Tampered token must fail verification
    const tampered = `${res.adminToken}tampered`;
    assert.equal(svc.verifyAdminToken(tampered, nowSec * 1000).valid, false);
  });

  it('rejects non-admin email, unverified email, expired token, and tampered RS256 signature', async () => {
    const svc = createService({ isProduction: true });

    const nonAdminToken = signTestRs256Jwt(privateKey, testKid, {
      aud: testProjectId,
      iss: `https://securetoken.google.com/${testProjectId}`,
      sub: 'player-uid-2',
      email: 'normal.player@gmail.com',
      email_verified: true,
      iat: nowSec - 30,
      exp: nowSec + 3600,
    });
    assert.equal((await svc.authorize({ firebaseIdToken: nonAdminToken }, nowSec)).authorized, false);

    const unverifiedAdminToken = signTestRs256Jwt(privateKey, testKid, {
      aud: testProjectId,
      iss: `https://securetoken.google.com/${testProjectId}`,
      sub: 'admin-uid-unverified',
      email: 'sedatucoz@gmail.com',
      email_verified: false,
      iat: nowSec - 30,
      exp: nowSec + 3600,
    });
    assert.equal(
      (await svc.authorize({ firebaseIdToken: unverifiedAdminToken }, nowSec)).authorized,
      false
    );

    const expiredToken = signTestRs256Jwt(privateKey, testKid, {
      aud: testProjectId,
      iss: `https://securetoken.google.com/${testProjectId}`,
      sub: 'admin-uid-expired',
      email: 'sedatucoz@gmail.com',
      email_verified: true,
      iat: nowSec - 7200,
      exp: nowSec - 10,
    });
    assert.equal((await svc.authorize({ firebaseIdToken: expiredToken }, nowSec)).authorized, false);

    // Tamper payload of a signed token
    const validToken = signTestRs256Jwt(privateKey, testKid, {
      aud: testProjectId,
      iss: `https://securetoken.google.com/${testProjectId}`,
      sub: 'player-uid-3',
      email: 'hacker@example.com',
      email_verified: true,
      iat: nowSec - 30,
      exp: nowSec + 3600,
    });
    const [hdr, , sig] = validToken.split('.');
    const forgedPayload = base64Url(
      JSON.stringify({
        aud: testProjectId,
        iss: `https://securetoken.google.com/${testProjectId}`,
        sub: 'admin-uid-forged',
        email: 'sedatucoz@gmail.com',
        email_verified: true,
        iat: nowSec - 30,
        exp: nowSec + 3600,
      })
    );
    assert.equal(
      (await svc.authorize({ firebaseIdToken: `${hdr}.${forgedPayload}.${sig}` }, nowSec)).authorized,
      false
    );
  });

  it('strictly blocks devModeQuery in production and supports constant-time ADMIN_PASSCODE only when configured', async () => {
    const prodSvc = createService({ isProduction: true, adminPasscode: 'SwampAdmin#2026' });
    assert.equal(prodSvc.isPasscodeConfigured(), true);
    assert.equal((await prodSvc.authorize({ devModeQuery: true }, nowSec)).authorized, false);
    assert.equal((await prodSvc.authorize({ passcode: 'wrong-passcode' }, nowSec)).authorized, false);

    const passOk = await prodSvc.authorize({ passcode: 'SwampAdmin#2026' }, nowSec);
    assert.equal(passOk.authorized, true);
    assert.equal(passOk.method, 'passcode');

    const devSvc = createService({ isProduction: false });
    assert.equal(devSvc.isPasscodeConfigured(), false);
    const devPreview = await devSvc.authorize({ devModeQuery: true }, nowSec);
    assert.equal(devPreview.authorized, true);
    assert.equal(devPreview.method, 'dev_preview');
  });
});

describe('Admin Panel Engine Helpers — Strict Isolation & Full Functionality', () => {
  const fixedRng = () => 0.42;

  it('refuses ALL admin helpers during normal non-admin gameplay (isAdminTest === false)', () => {
    const state = createInitialState(900, 640, 0, 'normal');
    startGame(state, fixedRng, 1, 'normal', false);
    assert.equal(state.isAdminTest, false);

    assert.equal(setAdminSpeedMultiplier(state, 2.0), false);
    assert.equal(state.adminSpeedMultiplier, 1);
    assert.equal(spawnAdminRegularGhost(state, 'scholar', fixedRng), null);
    assert.deepEqual(spawnAdminGhostBatch(state, 'normal', { count: 3 }, fixedRng), []);
    assert.equal(adminAddExp(state, 500), null);
    assert.equal(state.levelXp, 0);
    assert.equal(adminSetLevelExp(state, 50), null);
    assert.equal(adminSetComboStreak(state, 20), false);
    assert.equal(state.streak, 0);
    assert.equal(adminSetDifficulty(state, 'master'), false);
    assert.equal(state.difficulty, 'normal');
    assert.equal(adminTriggerLevelIntro(state, { variant: 'group_unlock' }), null);
    assert.equal(adminForceGhostEscape(state, fixedRng), null);

    // Boss helpers also blocked on real Boss run
    startGame(state, fixedRng, 10, 'normal', false);
    assert.equal(setAdminBossHp(state, 3), false);
    assert.equal(advanceAdminBossToLowerBoundary(state), false);
  });

  it('supports Level 1–50 clamping, EXP add/set, and EXP overflow stopping at Boss milestones and Level 50', () => {
    const state = createInitialState(900, 640, 0, 'normal');
    startGame(state, fixedRng, 99, 'normal', true);
    assert.equal(state.level, MAX_GAME_LEVEL);
    assert.equal(state.isAdminTest, true);

    startGame(state, fixedRng, 1, 'normal', true);
    const req1 = getLevelRequiredXp(1, 'normal');
    const addRes = adminAddExp(state, req1 + 25);
    assert.ok(addRes);
    assert.equal(addRes.leveledUpTo, 2);
    assert.equal(state.level, 2);
    assert.equal(state.levelXp, 25);

    // Huge EXP injection from Level 8 must stop at Boss Level 10 (never skipping Boss)
    startGame(state, fixedRng, 8, 'normal', true);
    const bigRes = adminAddExp(state, 50000);
    assert.ok(bigRes);
    assert.equal(state.level, 10);

    // Direct set level EXP near cap without leveling up
    startGame(state, fixedRng, 4, 'normal', true);
    const req4 = getLevelRequiredXp(4, 'normal');
    const nearRes = adminSetLevelExp(state, req4 - 10);
    assert.ok(nearRes);
    assert.equal(nearRes.leveledUpTo, null);
    assert.equal(state.level, 4);
    assert.equal(state.levelXp, req4 - 10);
  });

  it('supports all 5 Bosses (L10/20/30/40/50) launch, HP modification, and escape boundary test', () => {
    const bossLevels = [10, 20, 30, 40, 50] as const;
    const expectedHp = [50, 100, 150, 200, 250];
    const state = createInitialState(900, 640, 0, 'normal');

    bossLevels.forEach((lvl, idx) => {
      startGame(state, fixedRng, lvl, 'normal', true);
      const cfg = getBossConfig(lvl);
      assert.equal(cfg.maxHp, expectedHp[idx]);
      const bossGhost = state.ghosts.find((g) => g.isBoss);
      assert.ok(bossGhost && bossGhost.boss);
      assert.equal(bossGhost.boss.maxHp, expectedHp[idx]);

      assert.equal(setAdminBossHp(state, 3), true);
      assert.equal(bossGhost.boss.hp, 3);
      assert.equal(setAdminBossHp(state, 1), true);
      assert.equal(bossGhost.boss.hp, 1);

      assert.equal(advanceAdminBossToLowerBoundary(state), true);
      assert.ok(bossGhost.boss.approachProgress >= 0.9);
      assert.equal(bossGhost.boss.attackPhase, 'windup');
      // Triggering foreground Boss attack test never damages Boss HP
      assert.equal(bossGhost.boss.hp, 1);
    });
  });

  it('spawns all 10 normal + 4 rare regular ghosts with custom position/speed/count without mutating registry, and blocks swamp_monster', () => {
    const state = createInitialState(1000, 680, 0, 'normal');
    startGame(state, fixedRng, 11, 'normal', true);

    const normalKinds: GhostKind[] = [
      'normal',
      'small',
      'approacher',
      'tall',
      'fat',
      'scary',
      'scholar',
      'fiery',
      'prankster',
      'wealthy',
    ];
    const allAllowed: GhostKind[] = [...normalKinds, ...REGULAR_DEFEATED_BOSS_KINDS];

    for (const kind of allAllowed) {
      const defBefore = { ...getCharacterDefinition(kind) };
      state.ghosts = [];
      state.spawnPoints = [];
      const spawned = spawnAdminRegularGhost(state, kind, fixedRng, {
        nx: 0.8,
        speedMultiplier: 1.5,
      });
      assert.ok(spawned, `Expected ${kind} to spawn in Admin Test mode`);
      assert.equal(spawned.kind, kind);
      assert.notEqual(spawned.isBoss, true);
      assert.equal(spawned.maxHp, defBefore.requiredHits);

      // Registry definition must NEVER be mutated
      const defAfter = getCharacterDefinition(kind);
      assert.equal(defAfter.requiredHits, defBefore.requiredHits);
      assert.equal(defAfter.points, defBefore.points);
    }

    // Batch spawn 3 ghosts centered at nx=0.5 with 2x test speed
    state.ghosts = [];
    state.spawnPoints = [];
    const batch = spawnAdminGhostBatch(
      state,
      'fiery',
      { nx: 0.5, speedMultiplier: 2, count: 3 },
      fixedRng
    );
    assert.equal(batch.length, 3);
    assert.ok(batch.every((g) => g.kind === 'fiery' && g.speedMultiplier >= 1.9));

    // Level 50 Swamp Monster remains strictly Boss-exclusive
    assert.equal(spawnAdminRegularGhost(state, 'swamp_monster', fixedRng), null);
    assert.deepEqual(spawnAdminGhostBatch(state, 'swamp_monster', { count: 2 }, fixedRng), []);
  });

  it('supports Combo x1..x5 presets, isolated difficulty switching, all notification triggers without mutating seenGhostIntros, and escape simulation', () => {
    const state = createInitialState(900, 640, 0, 'normal');
    startGame(state, fixedRng, 5, 'normal', true);

    // Combo presets
    assert.equal(adminSetComboStreak(state, 20), true);
    assert.equal(getComboMultiplier(state.streak), 5);
    assert.ok(state.comboLevelUpTimer > 0);
    assert.equal(adminSetComboStreak(state, 0), true);
    assert.equal(getComboMultiplier(state.streak), 1);
    assert.ok(state.comboBreakTimer > 0);

    // Difficulty switching across all 5 difficulties
    for (const diffId of DIFFICULTY_ORDER) {
      assert.equal(adminSetDifficulty(state, diffId), true);
      assert.equal(state.difficulty, diffId);
      assert.equal(state.maxEscapedGhosts, getMaxEscapedGhosts(diffId));
    }

    // Notifications read live durability & Boss HP and NEVER flip persisted seenGhostIntros
    state.seenGhostIntros = {
      normal: false,
      small: false,
      approacher: false,
      tall: false,
      fat: false,
      level6: false,
      scholar: false,
      scary: false,
      fiery: false,
      prankster: false,
      wealthy: false,
      group11: false,
    };

    const l5Intro = adminTriggerLevelIntro(state, { variant: 'ghost_unlock', level: 5 });
    assert.ok(l5Intro);
    assert.equal(l5Intro.requiredHits, getCharacterDefinition('fat').requiredHits);
    assert.equal(state.seenGhostIntros.fat, false);

    const l11Intro = adminTriggerLevelIntro(state, { variant: 'ghost_unlock', level: 11 });
    assert.ok(l11Intro);
    assert.equal(l11Intro.ghostKind, 'scholar');
    assert.equal(state.seenGhostIntros.scholar, false);

    const group11 = adminTriggerLevelIntro(state, { variant: 'group_unlock' });
    assert.ok(group11 && group11.groupGhosts?.length === 5);
    assert.equal(state.seenGhostIntros.group11, false);

    const boss50 = adminTriggerLevelIntro(state, { variant: 'boss_intro', level: 50 });
    assert.ok(boss50);
    assert.equal(boss50.bossHp, getBossConfig(50).maxHp);

    // Escape simulation increments missedCount & breaks active combo
    adminSetComboStreak(state, 10);
    const esc = adminForceGhostEscape(state, fixedRng);
    assert.ok(esc && esc.escaped);
    assert.equal(state.missedCount, 1);
    assert.equal(state.streak, 0);

    // Round finish preserves isAdminTest isolation flag; returnToTitle cleans up
    finishRound(state, 'time');
    assert.equal(state.summary?.isAdminTest, true);
    const snap = getHudSnapshot(state);
    assert.equal(snap.isAdminTest, true);

    returnToTitle(state);
    assert.equal(state.isAdminTest, false);
    assert.equal(state.adminSpeedMultiplier, 1);
  });
});
