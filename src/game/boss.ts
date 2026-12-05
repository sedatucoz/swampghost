import { getCharacterDefinition } from './characters';
import {
  calculateFinalGhostScore,
  DEFAULT_DIFFICULTY,
  type DifficultyId,
  getBossAttackProfile,
} from './difficulty';
import { getReferenceGhostSpriteSpec } from './referenceGhostSprites';
import { getSwampHorizonRatio, getSwampSpawnBounds } from './spawnLayout';
import { sampleSwampMesh, type SwampDeformationMesh } from './swampDeformationMesh';
import { resolveLiveGhostBaseY } from './swampFlow';
import { computeSwampMorphPose } from './swampMorph';
import type {
  BossConfig,
  BossMotionState,
  GhostEntity,
  GhostKind,
  GhostVisualBounds,
  SpawnPoint,
} from './types';

/** Boss encounters occur on every 10th level: 10, 20, 30, 40, ... */
export const BOSS_LEVEL_INTERVAL = 10;

/** Special Boss defeat animation duration in seconds */
export const BOSS_DEFEAT_DURATION = 1.45;

/** Short "BOSS YENİLDİ" celebration banner duration before advancing to next level */
export const BOSS_DEFEAT_BANNER_DURATION = 2.05;

/** Foreground progress anchor where the Boss finishes its initial loom before pushing to the lower swamp boundary */
export const BOSS_ENGAGE_PROGRESS = 0.92;

/** Progress threshold where the Boss reaches the actual lower boundary of the swamp and triggers an escape */
export const BOSS_ESCAPE_PROGRESS = 1.0;

/** Brief submerge pause (seconds) after a Boss escapes before re-emerging fresh from the distant swamp */
export const BOSS_REEMERGE_DELAY_SEC = 0.55;

const BOSS_CAMERA_Z_FAR = 2.95;
const BOSS_CAMERA_Z_SPAN = 2.28;
const BOSS_PERSP_FOCAL = 1.04;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function clamp01(v: number): number {
  return clamp(v, 0, 1);
}

function smoothstep01(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

function rawBossCameraZ(progress: number): number {
  const p = clamp(progress, 0, BOSS_ESCAPE_PROGRESS);
  return Math.max(0.58, BOSS_CAMERA_Z_FAR - p * BOSS_CAMERA_Z_SPAN);
}

function rawBossPerspectiveScale(progress: number): number {
  return Math.min(1.80, BOSS_PERSP_FOCAL / rawBossCameraZ(progress));
}

const BOSS_PERSP_AT_0 = rawBossPerspectiveScale(0);
const BOSS_PERSP_AT_ENGAGE = rawBossPerspectiveScale(BOSS_ENGAGE_PROGRESS);

/**
 * Returns true on every 10th level (Level 10, 20, 30, 40, ...).
 */
export function isBossLevel(rawLevel: number): boolean {
  const level = Math.floor(rawLevel);
  return level >= BOSS_LEVEL_INTERVAL && level % BOSS_LEVEL_INTERVAL === 0;
}

/**
 * Computes the 1-based Boss encounter tier:
 * Level 10 -> Tier 1, Level 20 -> Tier 2, Level 30 -> Tier 3, Level 40 -> Tier 4, ...
 */
export function getBossTier(rawLevel: number): number {
  const level = Math.max(BOSS_LEVEL_INTERVAL, Math.floor(rawLevel));
  return Math.max(1, Math.floor(level / BOSS_LEVEL_INTERVAL));
}

/**
 * Exact Boss HP scaling formula across all 5 milestone Bosses (and extensible for future levels):
 * - Level 10 Boss (Tier 1, Rare Ghost Boss):     50 HP
 * - Level 20 Boss (Tier 2, Dev Ghost Boss):     100 HP
 * - Level 30 Boss (Tier 3, Angry Ghost Boss):   150 HP
 * - Level 40 Boss (Tier 4, Poison Balloon Boss):200 HP
 * - Level 50 Boss (Tier 5, Swamp Monster Boss): 250 HP
 */
export function getBossMaxHp(rawLevel: number): number {
  const tier = getBossTier(rawLevel);
  return tier * 50;
}

/**
 * Balanced Boss configuration across all 5 milestone Boss encounters:
 * - Level 10 (Tier 1): RARE GHOST BOSS     —  50 HP — 150 Base Score (target ~30–45s)
 * - Level 20 (Tier 2): DEV GHOST BOSS      — 100 HP — 300 Base Score (target ~60–90s)
 * - Level 30 (Tier 3): ANGRY GHOST BOSS    — 150 HP — 450 Base Score (target ~90–120s)
 * - Level 40 (Tier 4): POISON BALLOON BOSS — 200 HP — 600 Base Score (target ~120–150s)
 * - Level 50 (Tier 5): SWAMP MONSTER BOSS  — 250 HP — 750 Base Score (target ~150–180s)
 *
 * Note: timeLimitSeconds is a pacing target reference ONLY — Bosses NEVER auto-die or auto-lose
 * when the timer expires.
 */
export function getBossConfig(rawLevel: number): BossConfig {
  const level = Math.max(BOSS_LEVEL_INTERVAL, Math.floor(rawLevel));
  const tier = getBossTier(level);
  const maxHp = getBossMaxHp(level);
  const baseRewardPoints = 150 * tier;

  if (tier === 1) {
    return {
      level,
      tier,
      kind: 'rare',
      name: 'RARE GHOST BOSS',
      maxHp,
      approachDuration: 11.5,
      swayFreq: 1.24,
      swayAmpScale: 0.96,
      knockbackStep: 0.022,
      baseRewardPoints,
      timeLimitSeconds: 45,
      sizeScale: 1.46,
    };
  }

  if (tier === 2) {
    // Level 20 DEV GHOST BOSS: 100 HP heavy titan with calm, readable movement and fair 100-tap pacing
    return {
      level,
      tier,
      kind: 'giant',
      name: 'DEV GHOST BOSS',
      maxHp,
      approachDuration: 12.5,
      swayFreq: 0.94,
      swayAmpScale: 0.84,
      knockbackStep: 0.015,
      baseRewardPoints,
      timeLimitSeconds: 90,
      sizeScale: 1.24,
    };
  }

  if (tier === 3) {
    // Level 30 ANGRY GHOST BOSS: 150 HP intense haunting specter, crisp readable sway for 150 taps
    return {
      level,
      tier,
      kind: 'angry_boss',
      name: 'ANGRY GHOST BOSS',
      maxHp,
      approachDuration: 13.0,
      swayFreq: 0.86,
      swayAmpScale: 0.78,
      knockbackStep: 0.012,
      baseRewardPoints,
      timeLimitSeconds: 120,
      sizeScale: 1.18,
    };
  }

  if (tier === 4) {
    // Level 40 POISON BALLOON BOSS: 200 HP buoyant toxic balloon, gentle rhythmic hover for 200 taps
    return {
      level,
      tier,
      kind: 'poison_balloon',
      name: 'POISON BALLOON BOSS',
      maxHp,
      approachDuration: 13.5,
      swayFreq: 0.76,
      swayAmpScale: 0.74,
      knockbackStep: 0.01,
      baseRewardPoints,
      timeLimitSeconds: 150,
      sizeScale: 1.2,
    };
  }

  if (tier === 5) {
    // Level 50 SWAMP MONSTER BOSS: 250 HP final swamp colossus, heavy commanding slow sway for 250 taps
    return {
      level,
      tier,
      kind: 'swamp_monster',
      name: 'SWAMP MONSTER BOSS',
      maxHp,
      approachDuration: 14.0,
      swayFreq: 0.64,
      swayAmpScale: 0.68,
      knockbackStep: 0.0085,
      baseRewardPoints,
      timeLimitSeconds: 180,
      sizeScale: 1.24,
    };
  }

  // Tier 6+ extensible Boss scaling for any future expansion beyond Level 50
  const bossPool: readonly GhostKind[] = ['rare', 'giant', 'angry_boss', 'poison_balloon', 'swamp_monster'];
  const kind = bossPool[(tier - 1) % bossPool.length];
  const name = `${getCharacterDefinition(kind).name.toUpperCase()} BOSS ${tier}`;
  return {
    level,
    tier,
    kind,
    name,
    maxHp,
    approachDuration: 14.0,
    swayFreq: 0.72,
    swayAmpScale: 0.74,
    knockbackStep: 0.0085,
    baseRewardPoints,
    timeLimitSeconds: Math.round(45 + maxHp * 0.55),
    sizeScale: 1.24,
  };
}

/**
 * Calculates the Boss defeat score reward through the single centralized scoring function:
 *   Math.round(baseRewardPoints * DifficultyMultiplier * ComboMultiplier)
 */
export function calculateBossDefeatReward(
  rawLevel: number,
  streak = 1,
  difficulty: DifficultyId = DEFAULT_DIFFICULTY
): number {
  const cfg = getBossConfig(rawLevel);
  return calculateFinalGhostScore(cfg.baseRewardPoints, difficulty, streak);
}

export interface BossApproachProjection {
  screenX: number;
  screenY: number;
  perspectiveScale: number;
  worldScale: number;
  depthCurve: number;
  depthProminence: number;
  swayTilt: number;
  bobOffsetY: number;
}

/**
 * Pure 1/Z distant-to-foreground perspective projection for the Swamp King Boss:
 * - Begins visibly small in the far swamp near the horizon (~0.35x perspective scale).
 * - Glides organically toward the player, growing substantially in size and sharpening
 *   crown, cloak, scepter, and fierce facial details (`depthProminence` 0 -> 1).
 * - Holds an imposing foreground battle stance once `progress >= BOSS_ENGAGE_PROGRESS`,
 *   weaving across the swamp with lively regal momentum until defeated or time expires.
 */
export function projectBossApproachPose(
  boss: BossMotionState,
  width: number,
  height: number,
  age: number
): BossApproachProjection {
  const safeW = Math.max(320, width);
  const safeH = Math.max(300, height);
  const isPortrait = safeH > safeW * 1.05;
  const isShortLandscape = !isPortrait && safeH < 520;
  const bounds = getSwampSpawnBounds(safeW, safeH, false);
  const horizonY = getSwampHorizonRatio(safeW, safeH) * safeH;
  const swampDepth = Math.max(80, safeH - horizonY);

  const p = clamp(boss.approachProgress, 0, BOSS_ESCAPE_PROGRESS);
  const pEngage = Math.min(p, BOSS_ENGAGE_PROGRESS);
  const perspectiveScale = rawBossPerspectiveScale(p);
  const depthCurve = clamp01(
    (rawBossPerspectiveScale(pEngage) - BOSS_PERSP_AT_0) /
      Math.max(0.001, BOSS_PERSP_AT_ENGAGE - BOSS_PERSP_AT_0)
  );
  // Smooth progressive clarity of crown & face details as the Boss draws near
  const depthProminence = smoothstep01(Math.pow(depthCurve, 0.72));

  // Apply imposing Boss size multiplier capped cleanly on narrow mobile screens
  // Subtle windup pullback (-5%) and unmistakable forward strike lunge (+22% scale)
  const windupT = clamp01(boss.attackWindup ?? 0);
  const lungeT = clamp01(boss.attackLunge ?? 0);
  const attackScaleFactor = 1 - windupT * 0.06 + lungeT * 0.22;
  const responsiveClamp = isPortrait ? 0.88 : isShortLandscape ? 0.86 : 1.0;
  const worldScale =
    bounds.responsiveBase *
    perspectiveScale *
    boss.sizeScale *
    responsiveClamp *
    attackScaleFactor;

  // Distant start deep near the horizon -> foreground battle stance -> forward lunge toward screen front
  const startY = horizonY + (isPortrait ? 14 : isShortLandscape ? 12 : 16);
  const engageY = safeH - (isPortrait ? 52 : isShortLandscape ? 28 : 42);
  const lungeForwardY = (isPortrait ? 34 : isShortLandscape ? 22 : 30) * lungeT;
  const windupPullbackY = -(isPortrait ? 18 : 14) * windupT;
  const baseEngageY = startY + depthCurve * (engageY - startY);
  const screenY = clamp(
    baseEngageY + windupPullbackY + lungeForwardY,
    startY,
    safeH - Math.max(10, 12 * bounds.responsiveBase)
  );

  // Organic lateral sway across the swamp that grows wider & more commanding as Boss nears
  const centerX = safeW * 0.5;
  const maxSwayX =
    safeW *
    (isPortrait ? 0.16 : 0.22) *
    (0.24 + depthCurve * 0.76) *
    boss.swayAmpScale *
    (1 - lungeT * 0.45);
  const swaySin = Math.sin(age * boss.swayFreq + boss.swayPhase);
  const swayCos = Math.cos(age * boss.swayFreq + boss.swayPhase);

  // Brief horizontal knockback / tremor shake on each player hit + tense windup shiver
  const recoilShakeX =
    boss.damageRecoilTimer > 0
      ? Math.sin(boss.damageRecoilTimer * 58) *
        8.5 *
        (boss.damageRecoilTimer / 0.24) *
        Math.max(0.6, worldScale)
      : 0;
  const windupTremorX =
    windupT > 0
      ? Math.sin(age * 46 + boss.swayPhase) * 4.5 * windupT * Math.max(0.6, worldScale)
      : 0;
  const rawX =
    centerX +
    boss.lane * safeW * 0.16 * (0.45 + depthCurve * 0.55) +
    swaySin * maxSwayX +
    boss.knockbackX +
    recoilShakeX +
    windupTremorX;

  const bossKind: GhostKind =
    boss.kind ??
    (boss.tier === 2
      ? 'giant'
      : boss.tier === 3
      ? 'angry_boss'
      : boss.tier === 4
      ? 'poison_balloon'
      : boss.tier === 5
      ? 'swamp_monster'
      : 'rare');
  const bossDef = getCharacterDefinition(bossKind);
  const bossSpec = getReferenceGhostSpriteSpec(bossKind);
  const approxSpriteH =
    150 *
    worldScale *
    bossDef.heightScale *
    bossDef.riseHeightFactor *
    (bossSpec ? bossSpec.heightMultiplier : 1.0);
  const approxSpriteW = bossSpec
    ? approxSpriteH * (bossSpec.naturalWidth / bossSpec.naturalHeight)
    : 136 * worldScale;
  const halfVisualW = Math.max(68 * worldScale, approxSpriteW * 0.5);
  const safeMarginX = Math.min(safeW * 0.44, Math.max(54, halfVisualW + 12));
  const screenX = clamp(rawX, safeMarginX, safeW - safeMarginX);

  // Subtle species-tailored breathing/float posture (calm, readable, never disorienting)
  const bobScale =
    bossKind === 'poison_balloon'
      ? 1.25
      : bossKind === 'swamp_monster'
      ? 0.55
      : 1.0;
  const swayTiltScale = bossKind === 'swamp_monster' ? 0.55 : 1.0;

  const lungeTilt = lungeT * 0.12 * (swaySin >= 0 ? 1 : -1);
  const swayTilt =
    swayCos * (0.045 + depthCurve * 0.065) * swayTiltScale +
    boss.recoilTilt +
    lungeTilt;
  const bobOffsetY =
    -Math.abs(Math.sin(age * (boss.swayFreq * 1.1) + boss.swayPhase)) *
      (3.5 + perspectiveScale * 7.5) *
      bounds.responsiveBase *
      bobScale *
      (1 - lungeT * 0.65) -
    boss.knockbackLift;

  return {
    screenX,
    screenY,
    perspectiveScale,
    worldScale,
    depthCurve,
    depthProminence,
    swayTilt,
    bobOffsetY,
  };
}

/**
 * Creates initial BossMotionState for a given Boss level and difficulty.
 */
export function createBossMotionState(
  level: number,
  width: number,
  height: number,
  rng: () => number = Math.random,
  difficulty: DifficultyId = DEFAULT_DIFFICULTY
): { boss: BossMotionState; initialProjection: BossApproachProjection } {
  const cfg = getBossConfig(level);
  const attackProfile = getBossAttackProfile(difficulty);
  const lane = (rng() * 2 - 1) * 0.28;

  const boss: BossMotionState = {
    tier: cfg.tier,
    kind: cfg.kind,
    name: cfg.name,
    hp: cfg.maxHp,
    maxHp: cfg.maxHp,
    approachProgress: 0,
    approachDuration: cfg.approachDuration,
    lane,
    swayFreq: cfg.swayFreq,
    swayAmpScale: cfg.swayAmpScale,
    swayPhase: rng() * Math.PI * 2,
    knockbackStep: cfg.knockbackStep,
    sizeScale: cfg.sizeScale,
    perspectiveScale: BOSS_PERSP_AT_0,
    depthCurve: 0,
    depthProminence: 0,
    damageRecoilTimer: 0,
    hitBarFlash: 0,
    knockbackX: 0,
    knockbackLift: 0,
    recoilTilt: 0,
    screenX: width * 0.5,
    screenY: height * getSwampHorizonRatio(width, height) + 16,
    originX: width * 0.5,
    originY: height * getSwampHorizonRatio(width, height) + 16,
    escapeTriggered: false,
    escapeCount: 0,
    reemergeDelay: 0,
    attackPhase: 'approach',
    attackTimer: attackProfile.cooldownSec,
    attackCooldown: attackProfile.cooldownSec,
    attackWindupDuration: attackProfile.windupSec,
    attackStrikeDuration: attackProfile.strikeSec,
    attackRecoverDuration: attackProfile.recoverSec,
    approachSpeedScale: attackProfile.approachSpeedScale,
    attackImpactApplied: false,
    attackCount: 0,
    attackWindup: 0,
    attackLunge: 0,
  };

  const initialProjection = projectBossApproachPose(boss, width, height, 0);
  boss.perspectiveScale = initialProjection.perspectiveScale;
  boss.depthCurve = initialProjection.depthCurve;
  boss.depthProminence = initialProjection.depthProminence;
  boss.screenX = initialProjection.screenX;
  boss.screenY = initialProjection.screenY;
  boss.originX = initialProjection.screenX;
  boss.originY = initialProjection.screenY;

  return { boss, initialProjection };
}

export interface BossStepResult {
  /** True strictly ONCE per Boss strike when the foreground lunge connects */
  bossAttackLanded: boolean;
  /** True on the frame the Boss enters its pre-attack telegraph windup */
  enteredWindup: boolean;
  /** Backwards-compatible alias mirroring bossAttackLanded */
  reachedLowerBoundary: boolean;
  /** Always false under foreground attack combat (Boss never resets to horizon) */
  reemerged: boolean;
}

/**
 * Steps the Boss's smooth distant-to-foreground approach, foreground battle stance,
 * telegraphed forward attack cycle (approach -> idle -> windup -> strike -> recover -> idle),
 * and damped damage recoil springs.
 *
 * CRITICAL: Once the Boss reaches the foreground attack position (BOSS_ENGAGE_PROGRESS),
 * it stays engaged in the foreground and attacks repeatedly on its difficulty-scaled cadence
 * WITHOUT ever vanishing or resetting back to the distant swamp horizon.
 */
export function stepBossApproach(
  ghost: GhostEntity,
  spawn: SpawnPoint | undefined,
  width: number,
  height: number,
  dt: number
): BossStepResult {
  const boss = ghost.boss;
  if (!boss) {
    return {
      bossAttackLanded: false,
      enteredWindup: false,
      reachedLowerBoundary: false,
      reemerged: false,
    };
  }

  // Smoothly decay damage recoil springs
  if (boss.damageRecoilTimer > 0) {
    boss.damageRecoilTimer = Math.max(0, boss.damageRecoilTimer - dt);
  }
  if (boss.hitBarFlash > 0) {
    boss.hitBarFlash = Math.max(0, boss.hitBarFlash - dt);
  }
  const decay = Math.exp(-dt * 11);
  boss.knockbackX *= decay;
  boss.knockbackLift *= decay;
  boss.recoilTilt *= decay;

  let bossAttackLanded = false;
  let enteredWindup = false;

  // Ensure reemergeDelay is never used to hide the Boss in foreground combat
  boss.reemergeDelay = 0;

  // Phase 1: Initial emergence & advance from distant swamp to foreground battle stance
  if (boss.attackPhase === 'approach') {
    boss.attackWindup = 0;
    boss.attackLunge = 0;
    boss.attackImpactApplied = false;
    const speedScale = Math.max(0.5, boss.approachSpeedScale || 1);
    boss.approachProgress = Math.min(
      BOSS_ENGAGE_PROGRESS,
      boss.approachProgress + (dt * speedScale) / Math.max(1.0, boss.approachDuration)
    );
    if (boss.approachProgress >= BOSS_ENGAGE_PROGRESS) {
      boss.approachProgress = BOSS_ENGAGE_PROGRESS;
      boss.attackPhase = 'idle';
      // Short fair grace beat once entering foreground before first windup
      boss.attackTimer = Math.max(0.75, boss.attackCooldown * 0.45);
    }
  } else {
    // Active foreground combat: keep Boss firmly in foreground (smoothly recover any slight hit knockback)
    if (boss.approachProgress < BOSS_ENGAGE_PROGRESS) {
      boss.approachProgress = Math.min(
        BOSS_ENGAGE_PROGRESS,
        boss.approachProgress + dt * 0.22
      );
    } else if (boss.approachProgress > BOSS_ENGAGE_PROGRESS) {
      boss.approachProgress = BOSS_ENGAGE_PROGRESS;
    }

    if (boss.attackPhase === 'idle') {
      boss.attackWindup = 0;
      boss.attackLunge = 0;
      boss.attackImpactApplied = false;
      boss.escapeTriggered = false;
      boss.attackTimer = Math.max(0, boss.attackTimer - dt);
      if (boss.attackTimer <= 0) {
        boss.attackPhase = 'windup';
        boss.attackTimer = Math.max(0.35, boss.attackWindupDuration);
        boss.attackImpactApplied = false;
        boss.escapeTriggered = false;
        enteredWindup = true;
      }
    } else if (boss.attackPhase === 'windup') {
      const windupDur = Math.max(0.35, boss.attackWindupDuration);
      boss.attackTimer = Math.max(0, boss.attackTimer - dt);
      boss.attackWindup = clamp01(1 - boss.attackTimer / windupDur);
      boss.attackLunge = 0;
      if (boss.attackTimer <= 0) {
        boss.attackPhase = 'strike';
        boss.attackTimer = Math.max(0.18, boss.attackStrikeDuration);
        boss.attackWindup = 0;
        boss.attackImpactApplied = false;
      }
    } else if (boss.attackPhase === 'strike') {
      const strikeDur = Math.max(0.18, boss.attackStrikeDuration);
      boss.attackTimer = Math.max(0, boss.attackTimer - dt);
      const strikeProgress = clamp01(1 - boss.attackTimer / strikeDur);
      // Fast forward thrust peaking near mid-strike then snapping smoothly into recovery
      boss.attackLunge = Math.sin(strikeProgress * Math.PI);
      boss.attackWindup = 0;

      // Atomic strictly-once-per-attack impact trigger
      if (strikeProgress >= 0.38 && !boss.attackImpactApplied) {
        boss.attackImpactApplied = true;
        boss.escapeTriggered = true;
        bossAttackLanded = true;
      }

      if (boss.attackTimer <= 0) {
        // Safety net if a huge dt jumped directly past strike duration
        if (!boss.attackImpactApplied) {
          boss.attackImpactApplied = true;
          boss.escapeTriggered = true;
          bossAttackLanded = true;
        }
        boss.attackPhase = 'recover';
        boss.attackTimer = Math.max(0.22, boss.attackRecoverDuration);
        boss.attackLunge = 0;
      }
    } else if (boss.attackPhase === 'recover') {
      const recoverDur = Math.max(0.22, boss.attackRecoverDuration);
      boss.attackTimer = Math.max(0, boss.attackTimer - dt);
      const recoverT = clamp01(boss.attackTimer / recoverDur);
      boss.attackLunge = recoverT * 0.14;
      boss.attackWindup = 0;
      if (boss.attackTimer <= 0) {
        boss.attackPhase = 'idle';
        boss.attackTimer = Math.max(0.8, boss.attackCooldown);
        boss.attackLunge = 0;
        boss.attackImpactApplied = false;
        boss.escapeTriggered = false;
      }
    }
  }

  const proj = projectBossApproachPose(boss, width, height, ghost.age);
  boss.perspectiveScale = proj.perspectiveScale;
  boss.depthCurve = proj.depthCurve;
  boss.depthProminence = proj.depthProminence;
  boss.screenX = proj.screenX;
  boss.screenY = proj.screenY;

  const bossEmergeDur = Math.max(1.5, Math.min(2.0, ghost.phaseDuration || 1.85));
  const emergeT = clamp01(ghost.age / bossEmergeDur);
  const smoothStart = emergeT * emergeT * (3 - 2 * emergeT);
  const easeOut = 1 - Math.pow(1 - emergeT, 2.2);
  const continuousEmerge = smoothStart * 0.32 + easeOut * 0.68;

  // Mirror projection fields onto ApproachMotion if attached so wake rendering works seamlessly
  if (ghost.approach) {
    ghost.approach.progress = boss.approachProgress;
    ghost.approach.perspectiveScale = proj.perspectiveScale;
    ghost.approach.screenX = proj.screenX;
    ghost.approach.screenY = proj.screenY;
    ghost.approach.depthCurve = proj.depthCurve;
    ghost.approach.depthProminence = proj.depthProminence;
    ghost.approach.apparentSpeed = proj.depthCurve;
    ghost.approach.wakeStrength = Math.min(
      1,
      (0.36 + proj.depthCurve * 0.64) * Math.min(1, emergeT * 2.0)
    );
  }

  if (spawn) {
    spawn.x = proj.screenX;
    spawn.y = proj.screenY;
    spawn.nx = proj.screenX / Math.max(1, width);
    spawn.ny = proj.screenY / Math.max(1, height);
    spawn.scale = proj.worldScale;
    spawn.poolRadiusX = Math.round(68 * proj.worldScale);
    spawn.poolRadiusY = Math.round(22 * proj.worldScale);
    spawn.row = proj.depthCurve < 0.33 ? 0 : proj.depthCurve < 0.67 ? 1 : 2;
  }

  // Slow, continuous regal emergence from beneath the swamp (zero instant jump)
  ghost.emergeProgress = continuousEmerge;
  ghost.opacity = 1;
  ghost.tilt = proj.swayTilt * Math.min(1, emergeT * 1.4);
  ghost.offsetX = 0;
  ghost.offsetY = (proj.bobOffsetY / Math.max(0.25, proj.worldScale)) * continuousEmerge;

  // Regal menacing breathing pulse blended with short damage squash recoil and attack squash/stretch
  const recoilT = clamp01(boss.damageRecoilTimer / 0.24);
  const recoilSquashX = recoilT * 0.2 * Math.sin(recoilT * Math.PI);
  const recoilSquashY = -recoilT * 0.16 * Math.sin(recoilT * Math.PI);
  const windupSquashX = boss.attackWindup * 0.1;
  const windupSquashY = -boss.attackWindup * 0.12;
  const lungeStretchX = boss.attackLunge * 0.12;
  const lungeStretchY = boss.attackLunge * 0.08;
  const breathe = Math.sin(ghost.age * 3.8 + ghost.wobbleSeed) * 0.042 * continuousEmerge;

  ghost.scaleX = 1 + breathe + recoilSquashX + windupSquashX + lungeStretchX;
  ghost.scaleY = 1 - breathe * 0.8 + recoilSquashY + windupSquashY + lungeStretchY;

  if (emergeT >= 1 && ghost.lifecycle === 'rising') {
    ghost.lifecycle = 'hovering';
  }

  return {
    bossAttackLanded,
    enteredWindup,
    reachedLowerBoundary: bossAttackLanded,
    reemerged: false,
  };
}

/**
 * Computes live visual & generous tap-hitbox bounds for any Boss archetype
 * (Level 10 Rare Ghost Boss, Level 20 Dev Ghost Boss, etc.) aligned tightly with the visible sprite.
 */
export function getBossVisualBounds(
  ghost: GhostEntity,
  spawn: SpawnPoint,
  mesh?: SwampDeformationMesh
): GhostVisualBounds {
  const s = spawn.scale;
  const def = getCharacterDefinition(ghost.kind);
  const spec = getReferenceGhostSpriteSpec(ghost.kind);

  const fullRiseHeight = 150 * s * def.heightScale * def.riseHeightFactor;
  const height = spec ? fullRiseHeight * spec.heightMultiplier : 172 * s * def.heightScale;
  const width = spec
    ? height * (spec.naturalWidth / spec.naturalHeight)
    : 104 * s * def.widthScale;
  const rx = width * 0.48;
  const ry = height * 0.48;

  const pose = computeSwampMorphPose(ghost);
  const morphSpan = clamp(pose.bodyMorph, 0.34, 1.16);
  const waterlineY = resolveLiveGhostBaseY(
    spawn,
    ghost.movementMode,
    mesh,
    true,
    fullRiseHeight,
    ghost.dodgeOffsetX ?? 0
  );

  const visibleRatio = spec ? 1 - spec.submergeRatio : 1.0;
  const cx = spawn.x + ghost.offsetX * s + (spec ? width * spec.centerBiasX : 0);
  const visibleTop =
    waterlineY - height * visibleRatio * morphSpan + ghost.offsetY * s * 0.55;
  const visibleBottom = waterlineY + 18 * s;
  const visibleHeight = Math.max(44, visibleBottom - visibleTop);
  const cy = visibleTop + visibleHeight * 0.5;
  const hitCy = cy;
  const hitRx = Math.max(48, rx * 1.18);
  const hitRy = Math.max(50, visibleHeight * 0.54);

  return {
    cx,
    cy,
    rx,
    ry,
    width,
    height,
    waterlineY,
    hitCy,
    hitRx,
    hitRy,
  };
}
