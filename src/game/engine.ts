import {
  ABILITY_DEFINITIONS,
  ABILITY_IDS,
  type AbilityId,
  buildAbilityHudSnapshot,
  createInitialAbilityRuntimeState,
  getAbilityCooldownSec,
  getAbilityMaxUsesPerLevel,
  HOURGLASS_SPEED_MULTIPLIER,
} from './abilities';
import {
  APPROACH_REACH_PROGRESS,
  createApproachMotion,
  getApproachGhostVisualBounds,
  projectApproachPose,
  stepApproachGhost,
} from './approachMovement';
import {
  BOSS_DEFEAT_BANNER_DURATION,
  BOSS_DEFEAT_DURATION,
  BOSS_ENGAGE_PROGRESS,
  calculateBossDefeatReward,
  createBossMotionState,
  getBossConfig,
  getBossVisualBounds,
  isBossLevel,
  projectBossApproachPose,
  stepBossApproach,
} from './boss';
import {
  type CharacterDefinition,
  createDefaultDefeatedBossState,
  defaultCharacterManager,
  getCharacterDefinition,
  isDefeatedBossKind,
  isReturnableDefeatedBossKind,
  REGULAR_DEFEATED_BOSS_CONFIGS,
  REGULAR_DEFEATED_BOSS_KINDS,
} from './characters';
import {
  clearCosmeticEffects,
  createCosmeticEffectsRuntime,
  recordCosmeticTrailPoint,
  spawnCosmeticCatchBurst,
  stepCosmeticEffects,
} from './cosmeticEffects';
import {
  type EffectId,
  type EquippedAccessoriesMap,
  isEffectId,
  normalizeEquippedAccessories,
} from './cosmetics';
import {
  calculateFinalGhostScore,
  DEFAULT_DIFFICULTY,
  DIFFICULTY_PROFILES,
  type DifficultyId,
  getComboMultiplierForStreak,
  getComboProgress,
  getDifficultyMultiplier,
  getMaxEscapedGhosts,
  resolveDifficultyId,
} from './difficulty';
import {
  getCatalogHelperStage,
  getDragonEvolutionStage,
  isCatalogHelperId,
} from './economyConfig';
import {
  createGhostFacingBalancer,
  pickBalancedGhostMirrored,
  resetGhostFacingBalancer,
} from './ghostFacing';
import {
  classifySpawnZoneFromNx,
  createSpawnZoneBalancer,
  pickBalancedRearSpawnZone,
  type RearSpawnZone,
  resetSpawnZoneBalancer,
} from './spawnZones';
import { getLevelItemGiftForLevel } from './levelItemGifts';
import {
  advanceHelperValidTapCounter,
  advanceMachinistTapSupport,
  buildHelperCompanionHudInfo,
  computeHelperDockOrigin,
  consumeHelperAutoCatch,
  consumeMachinistTapSupport,
  consumeTimedHelperAttack,
  createHelperCompanionState,
  getHelperCatalogSpec,
  HELPER_VISUAL_THEMES,
  PHOENIX_HELPER_ID,
  pushHelperAttackBeamFx,
  resetHelperCompanionForLevel,
  stepHelperAttackFx,
  stepTimedHelperCooldown,
  syncHelperCompanionConfig,
} from './helperCompanion';
import {
  getActiveMaxLevel,
  getLevelConfig,
  getLevelRequiredXp,
  getNextLevelTargetScore,
  LEVEL_TRANSITION_DURATION,
  MAX_GAME_LEVEL,
  pickGhostKindForLevel,
} from './levels';
import {
  calculateBossExpGain,
  calculateExpWithMultipliers,
  calculateGhostCatchRewards,
  createEmptyNewGhostCounts,
  getSwampDropLifetimeSec,
  isNewGhostKind,
  rollCaptureDrops,
  SPECIAL_RARE_BASE_POINTS,
  SPECIAL_RARE_BASE_XP,
  SPECIAL_RARE_REQUIRED_HITS,
  SPECIAL_RARE_SPAWN_CHANCE,
  SPECIAL_RARE_UNLOCK_LEVEL,
} from './rewards';
import { PALETTE } from './palette';
import { getConsolidatedTipForNotice } from './playerSystems';
import {
  createSwampDeformationMesh,
  emitSwampDispersionPulse,
  resetSwampDeformationMesh,
  sampleSwampMesh,
  sampleSwampMeshHorizonY,
  stepSwampDeformationMesh,
  triggerGlobalSwampDescent,
  type SwampDeformationMesh,
} from './swampDeformationMesh';
import { buildSwampAttractors, resolveLiveGhostBaseY } from './swampFlow';
import { computeSwampMorphPose } from './swampMorph';
import {
  computeDepthScale,
  getSwampHorizonRatio,
  getSwampSpawnBounds,
  pickRandomSwampPoint,
  remapSwampPoint,
} from './spawnLayout';
import type {
  AdminGhostSpawnOptions,
  AdminIntroTriggerRequest,
  BossHudInfo,
  DefeatedBossState,
  EarlyIntroGhostKind,
  ExpGainNotice,
  FloatingText,
  GameOverReason,
  GameState,
  GameStepEvents,
  GhostEncounterCategory,
  GhostEntity,
  GhostKind,
  GhostMovementMode,
  GhostVisualBounds,
  HudSnapshot,
  LevelIntroGhostItem,
  LevelIntroNotice,
  MistMote,
  Particle,
  PoolSurfaceState,
  Ripple,
  RunSummary,
  SecondGroupIntroGhostKind,
  SeenGhostIntrosState,
  SpawnPoint,
  SwampBubble,
  SwampDropItem,
  SwampDropKind,
  SwampSurfaceFleck,
  TapResult,
} from './types';

export const INITIAL_LEVEL_DURATION_SECONDS = getLevelConfig(1, DEFAULT_DIFFICULTY).timeLimitSeconds;
export const STARTING_RUN_LIVES = 3;
const MAX_FRAME_DT = 0.05;
const PARTICLE_POOL_SIZE = 220;
const RIPPLE_POOL_SIZE = 48;
const FLOATING_TEXT_POOL_SIZE = 24;
const AMBIENT_BUBBLE_POOL_SIZE = 28;
const MIST_MOTE_COUNT = 20;
const SURFACE_FLECK_COUNT = 18;

/** Preparation pause (1.5–2.0s) at the start of every level before ghosts spawn or timer ticks */
export const LEVEL_PREPARATION_DURATION_SEC = 1.75;

/**
 * Controlled, milestone-stepped COMBO multiplier (capped at 5x):
 * - 0-4 kills  -> 1x
 * - 5-9 kills  -> 2x
 * - 10-14 kills -> 3x
 * - 15-19 kills -> 4x
 * - 20+ kills   -> 5x (maximum cap)
 */
export function getComboMultiplier(streak: number): number {
  return getComboMultiplierForStreak(streak);
}

/**
 * Heavy, viscous, strictly monotonic ease-out curve for swamp emergence:
 * - Begins moving gently right from t = 0 (no waiting underwater, no abrupt snap)
 * - Rises steadily and heavily through the middle
 * - Eases softly into final gameplay stance at 1.0 with ZERO overshoot or pop.
 */
export function easeOutSwampHeavy(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  const smoothStart = x * x * (3 - 2 * x);
  const easeOut = 1 - Math.pow(1 - x, 2.2);
  return smoothStart * 0.32 + easeOut * 0.68;
}

/**
 * Computes the complete continuous emergence duration (~1.5-2.0 seconds) consistently
 * from Level 1 onward across every ghost type (including larger and rare ghosts).
 */
export function computeContinuousEmergeDuration(
  cfg: ReturnType<typeof getLevelConfig>,
  def: CharacterDefinition,
  speedMultiplier = 1,
  ambient = false
): number {
  if (ambient) return 1.82;
  const clampedSpecies = Math.max(0.55, Math.min(1.45, def.riseMultiplier));
  const speciesFactor = 0.98 + (clampedSpecies - 1.0) * 0.22;
  const speedDamp = 1 - Math.max(-0.04, Math.min(0.08, (speedMultiplier - 1.0) * 0.12));
  const raw = cfg.riseDuration * speciesFactor * speedDamp;
  return Number(Math.max(1.5, Math.min(2.0, raw)).toFixed(3));
}

/**
 * Formats a combo multiplier cleanly for HUD and score popups ("1", "2", "3", "4", "5").
 */
export function formatComboMultiplier(streak: number): string {
  const mult = getComboMultiplier(streak);
  return String(mult);
}

export type ComboVisualTier = 'none' | 'active' | 'high' | 'max';

/**
 * Resolves the HUD combo emphasis tier so higher combos (2x, 3x/4x, 5x)
 * trigger distinct highlight & energy animations.
 */
export function getComboVisualTier(streak: number): ComboVisualTier {
  const mult = getComboMultiplier(streak);
  if (mult >= 5) return 'max';
  if (mult >= 3) return 'high';
  if (mult >= 2) return 'active';
  return 'none';
}

/**
 * Updates the live pointer coordinates for proximity-reactive ghosts (Ateşli & Şakacı).
 */
export function setPointerPosition(
  state: GameState,
  x: number,
  y: number,
  active = true
): void {
  state.pointerX = x;
  state.pointerY = y;
  state.pointerActive = active;
  if (active && state.phase === 'playing' && state.effectsEnabled && state.equippedEffectId) {
    recordCosmeticTrailPoint(state.cosmeticEffects, x, y, state.equippedEffectId);
  }
}

function resetComboOnMiss(state: GameState): void {
  if (state.streak > 0) {
    state.comboBreakPrevMultiplier = getComboMultiplier(state.streak);
    state.comboBreakTimer = 0.85;
  }
  state.streak = 0;
}

/**
 * Centralized, atomic escaped-ghost quota & three-life handler shared by both regular
 * ghosts and all five Boss encounters.
 *
 * Rules:
 * - Increments `state.missedCount` by exact 1 per genuine escape (capped at quota).
 * - Never resets `missedCount` on ordinary escapes below the quota.
 * - When `missedCount` reaches the active difficulty's quota (50/40/30/20/10):
 *   1. Deducts exact 1 life (`state.lives -= 1`).
 *   2. Resets `state.missedCount` to 0 so the next quota starts cleanly.
 *   3. Continues gameplay if `state.lives >= 1`; triggers Game Over ONCE when `state.lives === 0`.
 * - Strictly ignores any call once Game Over has already triggered (`phase !== 'playing' || lives <= 0`).
 */
function applyEscapedGhostAndQuota(
  state: GameState
): { lifeLost: boolean; triggeredGameOver: boolean } {
  if (state.phase !== 'playing' || state.lives <= 0) {
    return { lifeLost: false, triggeredGameOver: false };
  }

  const escapeLimit = getMaxEscapedGhosts(state.difficulty);
  state.maxEscapedGhosts = escapeLimit;
  state.levelEscapedCount += 1;
  state.missedCount = Math.min(escapeLimit, state.missedCount + 1);

  if (state.missedCount < escapeLimit) {
    return { lifeLost: false, triggeredGameOver: false };
  }

  // Quota completed: deduct exact 1 life and trigger subtle HUD heart pulse once
  state.lives = Math.max(0, state.lives - 1);
  state.lifeLossTick += 1;

  if (state.lives <= 0) {
    // 3rd life lost: trigger Game Over once (summary records the completed quota before resetting live counter)
    finishRound(state, 'escaped_limit');
    state.missedCount = 0;
    return { lifeLost: true, triggeredGameOver: true };
  }

  // Player still has >= 1 life remaining: reset counter to 0 and begin a new quota
  state.missedCount = 0;
  state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.35);
  return { lifeLost: true, triggeredGameOver: false };
}

/**
 * Single centralized real-MISS handler.
 * Combo breaks ONLY when a catchable ghost's screen time expires uncaught.
 * Guarantees each ghost can fire MISS at most once (`ghost.missHandled`) and
 * never triggers during ambient, level transition, pause, or Prankster Stage-1 fakeouts.
 * Deducts 1 life when the difficulty's escaped-ghost quota is reached and triggers
 * GAME OVER only when all 3 run lives have been exhausted.
 */
function registerGhostMiss(
  state: GameState,
  ghost: GhostEntity,
  inLevelTransition: boolean
): { missed: boolean; triggeredGameOver: boolean; shieldBlocked?: boolean } {
  if (
    ghost.missHandled ||
    ghost.caught ||
    ghost.ambient ||
    ghost.noMissPenalty ||
    state.phase !== 'playing' ||
    state.lives <= 0 ||
    inLevelTransition ||
    state.abilities.lanternRemaining > 0
  ) {
    return { missed: false, triggeredGameOver: false };
  }
  if (ghost.kind === 'prankster' && ghost.prankStage !== 'real') {
    return { missed: false, triggeredGameOver: false };
  }

  // Bataklık Kalkanı: while active (5s), blocks ALL escaped ghosts from incrementing escape quota
  if (state.abilities.shieldRemaining > 0) {
    ghost.missHandled = true;
    state.abilities.shieldBlockFlashTimer = 0.6;
    const sp = state.spawnPoints.find((s) => s.id === ghost.spawnId);
    const fxX = sp ? sp.x + (ghost.dodgeOffsetX ?? 0) : state.width * 0.5;
    const fxY = sp ? Math.max(96, sp.y - 44 * sp.scale) : state.height * 0.55;
    emitRipple(state, fxX, fxY, 16, 86, 0.48, '#4ADE80', 'pop');
    emitFloatingText(state, fxX, Math.max(82, fxY - 22), 'KALKAN ENGELLEDİ!', '#86EFAC');
    return { missed: false, triggeredGameOver: false, shieldBlocked: true };
  }

  ghost.missHandled = true;
  resetComboOnMiss(state);

  const quotaRes = applyEscapedGhostAndQuota(state);
  return { missed: true, triggeredGameOver: quotaRes.triggeredGameOver };
}

/**
 * Registers a foreground Boss attack when an active Boss executes its forward lunge toward the screen.
 * - 1 Boss Attack = 1 Escaped Ghost (increments shared `state.missedCount` by exact 1).
 * - Uses the exact same difficulty escape quota (50/40/30/20/10) & 3-life deduction.
 * - NEVER reduces Boss HP, NEVER awards Boss score/XP, NEVER counts as a combo catch,
 *   and NEVER resets the Boss back to the distant horizon.
 */
function registerBossAttack(
  state: GameState,
  ghost: GhostEntity,
  spawn: SpawnPoint | undefined,
  inLevelTransition: boolean
): { attacked: boolean; triggeredGameOver: boolean } {
  const boss = ghost.boss;
  if (
    !ghost.isBoss ||
    !boss ||
    ghost.caught ||
    ghost.lifecycle === 'dying' ||
    state.phase !== 'playing' ||
    state.lives <= 0 ||
    inLevelTransition ||
    state.abilities.lanternRemaining > 0
  ) {
    return { attacked: false, triggeredGameOver: false };
  }

  // Bataklık Kalkanı: while active, blocks Boss lunge attacks from incrementing escape quota or deducting lives
  if (state.abilities.shieldRemaining > 0) {
    state.abilities.shieldBlockFlashTimer = 0.6;
    if (spawn) {
      const fxX = spawn.x;
      const fxY = Math.max(96, spawn.y - 48 * spawn.scale);
      emitRipple(state, fxX, fxY, 16 * spawn.scale, 96 * spawn.scale, 0.48, '#4ADE80', 'pop');
      emitFloatingText(state, fxX, Math.max(82, fxY - 22), 'KALKAN ENGELLEDİ!', '#86EFAC');
    }
    return { attacked: false, triggeredGameOver: false };
  }

  resetComboOnMiss(state);
  boss.attackCount += 1;
  boss.escapeCount += 1;
  state.bossAttackFlash = 0.42;
  state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.62);

  if (spawn) {
    emitSwampDispersionPulse(state.swampMesh, spawn.x, spawn.y, spawn.scale * 1.25, 1.05, 1.0);
    emitRipple(
      state,
      spawn.x,
      Math.max(96, spawn.y - 48 * spawn.scale),
      18 * spawn.scale,
      118 * spawn.scale,
      0.44,
      '#EF4444',
      'pop'
    );
    emitWaterSplash(state, spawn.x, spawn.y, spawn.scale, 10, PALETTE.swampSurface, 'splash');
    emitFloatingText(
      state,
      spawn.x,
      Math.max(108, spawn.y - 78 * spawn.scale),
      'BOSS SALDIRISI! -1',
      '#FCA5A5'
    );
  }

  const quotaRes = applyEscapedGhostAndQuota(state);
  return { attacked: true, triggeredGameOver: quotaRes.triggeredGameOver };
}

function getWeightOptions(state: GameState) {
  const giantDefeated = Boolean(state.defeatedBosses.giant || state.devBossDefeated);
  return {
    devBossDefeated: giantDefeated,
    defeatedBosses: {
      ...state.defeatedBosses,
      giant: giantDefeated,
    },
  };
}

/**
 * Hydrates persisted defeated Boss flags cleanly into GameState while keeping legacy `devBossDefeated` synced.
 */
export function setDefeatedBosses(
  state: GameState,
  defeated: Partial<DefeatedBossState>
): void {
  state.defeatedBosses = {
    rare: Boolean(defeated.rare),
    giant: Boolean(defeated.giant),
    angry_boss: Boolean(defeated.angry_boss),
    poison_balloon: Boolean(defeated.poison_balloon),
    swamp_monster: Boolean(defeated.swamp_monster),
  };
  state.devBossDefeated = state.defeatedBosses.giant;
}

export const EARLY_GHOST_INTRO_DURATION = 3.0;
export const SECOND_GROUP_GHOST_INTRO_DURATION = 3.2;
export const LEVEL_6_ALL_GHOSTS_DURATION = 3.2;
export const GROUP_GHOST_INTRO_DURATION = 4.2;
export const BOSS_INTRO_DURATION = 4.2;
export const LEVEL_START_NOTICE_DURATION = 2.4;
export const EXP_GAIN_NOTICE_DURATION = 2.2;

export type UnlockIntroLevel = 1 | 2 | 3 | 4 | 5 | 11 | 12 | 13 | 14 | 15;
export type UnlockIntroGhostKind = EarlyIntroGhostKind | SecondGroupIntroGhostKind;

export const LEVEL_GUARANTEED_INTRO_KIND: Readonly<Record<UnlockIntroLevel, UnlockIntroGhostKind>> = {
  1: 'normal',
  2: 'small',
  3: 'approacher',
  4: 'tall',
  5: 'fat',
  11: 'scholar',
  12: 'scary',
  13: 'fiery',
  14: 'prankster',
  15: 'wealthy',
};

/**
 * Formats the exact tap requirement sentence dynamically from CHARACTER_REGISTRY[kind].requiredHits
 * so intro text NEVER drifts out of sync with real gameplay durability.
 */
export function formatDynamicGhostTapRequirement(kind: GhostKind): string {
  const hits = getCharacterDefinition(kind).requiredHits;
  return hits <= 1
    ? 'Yakalamak için 1 başarılı dokunuş yeterli!'
    : `Yakalamak için ${hits} başarılı dokunuş gerekiyor!`;
}

/**
 * Builds the exact Level 1–5 or Level 11–15 intro message guaranteed to match
 * the character's live `CHARACTER_REGISTRY[kind].requiredHits` durability.
 */
function buildGhostUnlockMessage(level: UnlockIntroLevel, kind: UnlockIntroGhostKind): string {
  const hits = getCharacterDefinition(kind).requiredHits;
  if (level === 1 && hits === 1) {
    return 'Normal Hayalet sahnede! Tek dokunuşla yok olur. Korkulacak bir şey yok… Şimdilik!';
  }
  if (level === 2 && hits === 1) {
    return 'Küçük Hayalet geldi! Tek dokunuş yeterli. Boyuna bakıp hafife almayın, yakalanınca hemen kaçar!';
  }
  if (level === 3 && hits === 1) {
    return 'Hızlı Hayalet sahnede! Tek dokunuşla yok olur ama çok hızlı hareket eder. Gözünüzü dört açın, bu hayalet yerinde durmayı sevmiyor!';
  }
  if (level === 4) {
    return `Uzun Hayalet geldi! Yok etmek için ${hits} dokunuş gerekiyor. Çok uzun olduğu için onu kaçırmak biraz zor… ama yine de dikkatli olun!`;
  }
  if (level === 5) {
    return `Şişman Hayalet sahnede! ${hits} dokunuşla yok olur. Biraz dayanıklı, belli ki hayalet mutfağını seviyor!`;
  }
  if (level === 11) {
    return 'Bilgin Hayalet sahnede! Normal hayaletlerden daha fazla Puan kazandırır. Onu yakalamak sadece puan değil, biraz da bilgi kazandırır!';
  }
  if (level === 12) {
    return 'Korkunç Hayalet ortaya çıktı! İki dokunuşta yok olur. İlk dokunuşta size saldırmaya çalışır, ikinci dokunuşta onu yakalayabilirsiniz. Korkutucu görünse de kontrol sizde!';
  }
  if (level === 13) {
    return 'Ateşli Hayalet geldi! İlk dokunuşta yakalanmaz; sağa veya sola kaçmaya çalışır. Kaçışından sonra ikinci dokunuşu doğru yaparsanız onu yakalayabilirsiniz. Bu hayalet biraz hareketli!';
  }
  if (level === 14) {
    return 'Şakacı Hayalet geldi! İlk ortaya çıktığında size küçük bir oyun oynar, sonra tekrar bataklığa dalar. Gözünüzü ayırmayın; ne zaman geri döneceğini kestirmek kolay değil!';
  }
  if (level === 15) {
    return 'Zengin Hayalet sahnede! Yakalamayı başarırsanız size 1 ile 4 arasında coin bırakabilir. Ama kesenin ağzı her zaman açık değil; büyük ödüller daha nadir!';
  }
  const meta = EARLY_GHOST_INTROS[level];
  return `${meta.flavor} ${formatDynamicGhostTapRequirement(kind)}`;
}

export const EARLY_GHOST_INTROS: Readonly<
  Record<
    UnlockIntroLevel,
    {
      kind: UnlockIntroGhostKind;
      badge: string;
      title?: string;
      flavor: string;
      poolNote?: string;
    }
  >
> = {
  1: {
    kind: 'normal',
    badge: 'SEVİYE 1 · YENİ HAYALET',
    title: 'Seviye 1 – Normal Hayalet',
    flavor: 'Normal Hayalet sahnede! Tek dokunuşla yok olur. Korkulacak bir şey yok… Şimdilik!',
  },
  2: {
    kind: 'small',
    badge: 'SEVİYE 2 · YENİ HAYALET',
    title: 'Seviye 2 – Küçük Hayalet',
    flavor: 'Küçük Hayalet geldi! Tek dokunuş yeterli. Boyuna bakıp hafife almayın, yakalanınca hemen kaçar!',
    poolNote: 'Normal Hayalet de bataklıkta görünmeye devam eder.',
  },
  3: {
    kind: 'approacher',
    badge: 'SEVİYE 3 · YENİ HAYALET',
    title: 'Seviye 3 – Hızlı Hayalet',
    flavor: 'Hızlı Hayalet sahnede! Tek dokunuşla yok olur ama çok hızlı hareket eder. Gözünüzü dört açın, bu hayalet yerinde durmayı sevmiyor!',
    poolNote: 'Önceki hayaletler de çıkmaya devam eder.',
  },
  4: {
    kind: 'tall',
    badge: 'SEVİYE 4 · YENİ HAYALET',
    title: 'Seviye 4 – Uzun Hayalet',
    flavor: 'Uzun Hayalet geldi! Yok etmek için 2 dokunuş gerekiyor. Çok uzun olduğu için onu kaçırmak biraz zor… ama yine de dikkatli olun!',
    poolNote: 'Önceki hayaletler de çıkmaya devam eder.',
  },
  5: {
    kind: 'fat',
    badge: 'SEVİYE 5 · YENİ HAYALET',
    title: 'Seviye 5 – Şişman Hayalet',
    flavor: 'Şişman Hayalet sahnede! 3 dokunuşla yok olur. Biraz dayanıklı, belli ki hayalet mutfağını seviyor!',
    poolNote: 'Önceki hayaletler de çıkmaya devam eder.',
  },
  11: {
    kind: 'scholar',
    badge: 'SEVİYE 11 · YENİ HAYALET',
    title: 'Seviye 11 – Bilgin Hayalet',
    flavor: 'Bilgin Hayalet sahnede! Normal hayaletlerden daha fazla Puan kazandırır. Onu yakalamak sadece puan değil, biraz da bilgi kazandırır!',
    poolNote: '2. Hayalet Grubu başladı! Seviye 11’de yalnızca Bilgin Hayalet ortaya çıkar.',
  },
  12: {
    kind: 'scary',
    badge: 'SEVİYE 12 · YENİ HAYALET',
    title: 'Seviye 12 – Korkunç Hayalet',
    flavor: 'Korkunç Hayalet ortaya çıktı! İki dokunuşta yok olur. İlk dokunuşta size saldırmaya çalışır, ikinci dokunuşta onu yakalayabilirsiniz. Korkutucu görünse de kontrol sizde!',
    poolNote: 'Bilgin Hayalet de bataklıkta görünmeye devam eder.',
  },
  13: {
    kind: 'fiery',
    badge: 'SEVİYE 13 · YENİ HAYALET',
    title: 'Seviye 13 – Ateşli Hayalet',
    flavor: 'Ateşli Hayalet geldi! İlk dokunuşta yakalanmaz; sağa veya sola kaçmaya çalışır. Kaçışından sonra ikinci dokunuşu doğru yaparsanız onu yakalayabilirsiniz. Bu hayalet biraz hareketli!',
    poolNote: 'Bilgin ve Korkunç Hayalet de çıkmaya devam eder.',
  },
  14: {
    kind: 'prankster',
    badge: 'SEVİYE 14 · YENİ HAYALET',
    title: 'Seviye 14 – Şakacı Hayalet',
    flavor: 'Şakacı Hayalet geldi! İlk ortaya çıktığında size küçük bir oyun oynar, sonra tekrar bataklığa dalar. Gözünüzü ayırmayın; ne zaman geri döneceğini kestirmek kolay değil!',
    poolNote: '2. gruptaki önceki hayaletler de çıkmaya devam eder.',
  },
  15: {
    kind: 'wealthy',
    badge: 'SEVİYE 15 · YENİ HAYALET',
    title: 'Seviye 15 – Zengin Hayalet',
    flavor: 'Zengin Hayalet sahnede! Yakalamayı başarırsanız size 1 ile 4 arasında coin bırakabilir. Ama kesenin ağzı her zaman açık değil; büyük ödüller daha nadir!',
    poolNote: '2. gruptaki 5 hayaletin tamamı artık bataklıkta!',
  },
};

export function createDefaultSeenGhostIntros(): SeenGhostIntrosState {
  return {
    normal: false,
    small: false,
    approacher: false,
    tall: false,
    fat: false,
    scholar: false,
    scary: false,
    fiery: false,
    prankster: false,
    wealthy: false,
    level6: false,
    group11: false,
  };
}

/**
 * Hydrates persisted one-time ghost introduction flags safely into GameState
 * (preserves legacy saves without wiping existing flags).
 */
export function setSeenGhostIntros(
  state: GameState,
  seen: Partial<SeenGhostIntrosState>
): void {
  state.seenGhostIntros = {
    normal: Boolean(seen.normal),
    small: Boolean(seen.small),
    approacher: Boolean(seen.approacher),
    tall: Boolean(seen.tall),
    fat: Boolean(seen.fat),
    scholar: Boolean(seen.scholar),
    scary: Boolean(seen.scary),
    fiery: Boolean(seen.fiery),
    prankster: Boolean(seen.prankster),
    wealthy: Boolean(seen.wealthy),
    level6: Boolean(seen.level6),
    group11: Boolean(seen.group11),
  };
}

/**
 * Immediately dismisses any currently displayed level / ghost / group / boss intro notification.
 */
export function dismissNewGhostUnlock(state: GameState): void {
  state.newGhostUnlockInfo = null;
  state.newGhostUnlockTimer = 0;
  state.levelIntroInfo = null;
  state.levelIntroTimer = 0;
}

/**
 * Spawns a single tap-to-collect Life or Gold collectible directly on the swamp surface.
 * Clamped safely inside the playable swamp bounds so it is always visible and tappable.
 */
export function spawnDropItem(
  state: GameState,
  kind: SwampDropKind,
  x: number,
  y: number,
  amount: number,
  sourceGhostId = 0
): SwampDropItem {
  const marginX = 44;
  const horizonY = state.height * state.swampHorizonRatio;
  const clampedX = Math.max(marginX, Math.min(state.width - marginX, x));
  const liveTopY = sampleSwampMeshHorizonY(state.swampMesh, clampedX);
  const minSwampY = Math.max(horizonY + 26, liveTopY + 22);
  const clampedY = Math.max(minSwampY, Math.min(state.height - 44, y));

  const drop: SwampDropItem = {
    id: state.nextDropId++,
    kind,
    x: clampedX,
    y: clampedY,
    amount: Math.max(1, Math.floor(amount)),
    sourceGhostId,
    age: 0,
    maxLife: getSwampDropLifetimeSec(state.difficulty),
    collected: false,
    collectAnim: 0,
    bobPhase: (state.nextDropId * 1.37) % (Math.PI * 2),
  };
  state.drops.push(drop);
  emitRipple(
    state,
    clampedX,
    clampedY + 8,
    10,
    kind === 'life' ? 46 : 38,
    0.58,
    kind === 'life' ? '#FB7185' : '#FACC15',
    'water'
  );
  return drop;
}

/**
 * Rolls and spawns rare tap-to-collect Life and Gold drops strictly ONCE per final lethal capture.
 * - Multi-tap intermediate hits NEVER call this function.
 * - `state.dropRolledGhostIds` guarantees the same ghost ID can never roll drops twice.
 * - Rich Ghost ('wealthy') already pays its special 5..10 coin capture reward directly, so
 *   we never spawn a duplicate gold drop on the same Rich Ghost capture.
 */
function spawnCaptureDropsIfRolled(
  state: GameState,
  ghost: GhostEntity,
  x: number,
  y: number,
  alreadyPaidDirectCoins: boolean,
  rng: () => number = Math.random
): void {
  if (state.dropRolledGhostIds.has(ghost.id)) {
    return;
  }
  state.dropRolledGhostIds.add(ghost.id);

  const rolled = rollCaptureDrops(
    ghost.kind,
    state.level,
    rng,
    ghost.encounterCategory ?? 'standard'
  );
  if (rolled.spawnLife) {
    spawnDropItem(state, 'life', x, y, 1, ghost.id);
  }
  if (rolled.spawnGold && !alreadyPaidDirectCoins) {
    // Slightly offset horizontally if both rare Life and Gold spawned on the same capture
    const offsetX = rolled.spawnLife ? (x > state.width * 0.5 ? -44 : 44) : 0;
    spawnDropItem(state, 'gold', x + offsetX, y, rolled.goldAmount, ghost.id);
  }
}

function applyComboIncrement(state: GameState): {
  combo: number;
  comboMult: number;
  leveledUpMultiplier: boolean;
} {
  const prevMult = getComboMultiplier(state.streak);
  state.streak += 1;
  if (state.streak > state.maxCombo) {
    state.maxCombo = state.streak;
  }
  const combo = state.streak;
  const comboMult = getComboMultiplier(combo);
  const leveledUpMultiplier = comboMult > prevMult;
  if (leveledUpMultiplier) {
    state.comboLevelUpTimer = 0.95;
    state.comboPulse = comboMult >= 5 ? 1.0 : 0.9;
    state.comboPulseTier = comboMult;
  } else if (comboMult >= 2) {
    state.comboPulse = Math.max(state.comboPulse, comboMult >= 5 ? 0.82 : 0.56);
    state.comboPulseTier = comboMult;
  }
  return { combo, comboMult, leveledUpMultiplier };
}

function isCharacterSpawnEligibleAtLevel(
  state: GameState,
  kind: GhostKind,
  level: number
): boolean {
  if (isBossLevel(level)) return false;
  const weightOptions = getWeightOptions(state);
  if (!defaultCharacterManager.isEligibleRegularCharacter(kind, level, weightOptions)) {
    return false;
  }
  const cfg = getLevelConfig(level, state.difficulty, undefined, weightOptions);
  return (cfg.characterWeights[kind] ?? 0) > 0;
}

const LEVEL_START_FLAVOR_MESSAGES: Readonly<Record<number, string>> = {
  6: 'Bataklık hızlanıyor! İlk 5 hayalet birlikte geliyor, temponu koru.',
  7: 'Sular kabarıyor! Combonu yükselt ve Puan barını hızla doldur.',
  8: 'Derin akıntı başladı! Çoklu hayaletlere karşı reflekslerini keskin tut.',
  9: 'Seviye 10 Boss kapıda! Rare Ghost Boss öncesi son hazırlık seviyesi.',
  16: 'Tüm 2. grup hayaletler aktif! Hızlı ol, altın ve can düşüşlerini kaçırma.',
  17: 'Sis yoğunlaşıyor! Dalgalar sıklaştı, yüksek combo ile öne geç.',
  18: 'Bataklık fokurduyor! Dayanıklı hayaletlerde ritmini bozma.',
  19: 'Seviye 20 Dev Ghost Boss yaklaşıyor! 100 dokunuşluk dev karşılaşma öncesi son adım.',
  29: 'Seviye 30 Kızgın Hayalet Boss yaklaşıyor! Hazır ol.',
  39: 'Seviye 40 Zehirli Balon Boss kapıda! Dikkatini topla.',
  49: 'Seviye 50 Final Boss yaklaşıyor! Bataklık Canavarı öncesi son seviye.',
};

function isUnlockIntroLevel(level: number): level is UnlockIntroLevel {
  return (
    level === 1 ||
    level === 2 ||
    level === 3 ||
    level === 4 ||
    level === 5 ||
    level === 11 ||
    level === 12 ||
    level === 13 ||
    level === 14 ||
    level === 15
  );
}

const LEVEL_UNLOCK_NOTICE_KEYS: Readonly<Record<UnlockIntroLevel, string>> = {
  1: 'level-1-normal',
  2: 'level-2-small',
  3: 'level-3-fast',
  4: 'level-4-long',
  5: 'level-5-fat',
  11: 'level-11-scholar',
  12: 'level-12-scary',
  13: 'level-13-fiery',
  14: 'level-14-prankster',
  15: 'level-15-wealthy',
};

function buildLevelStartNotice(
  state: GameState,
  level: number,
  completedLevel?: number | null
): LevelIntroNotice {
  const cfg = getLevelConfig(level, state.difficulty, undefined, getWeightOptions(state));
  const customFlavor = LEVEL_START_FLAVOR_MESSAGES[level];
  const isBossPrep = level === 9 || level === 19 || level === 29 || level === 39 || level === 49;
  return {
    id: ++state.levelIntroSeq,
    noticeKey: `level-${level}-start`,
    variant: 'level_start',
    level,
    completedLevel: completedLevel ?? null,
    badge: isBossPrep
      ? `BOSS HAZIRLIĞI · SEVİYE ${level}`
      : completedLevel
      ? `SEVİYE ${completedLevel} TAMAMLANDI`
      : 'SEVİYE BAŞLADI',
    title: `SEVİYE ${level}`,
    message: customFlavor
      ? `${customFlavor} · Hedef: ${cfg.requiredXp.toLocaleString('tr-TR')} Puan`
      : `${cfg.tierTitle} · Hedef: ${cfg.requiredXp.toLocaleString('tr-TR')} Puan`,
    requiredXp: cfg.requiredXp,
    durationSec: LEVEL_START_NOTICE_DURATION,
  };
}

function buildGhostUnlockNotice(
  state: GameState,
  level: UnlockIntroLevel,
  completedLevel?: number | null
): {
  notice: LevelIntroNotice;
  banner: NonNullable<GameState['newGhostUnlockInfo']>;
} {
  const introMeta = EARLY_GHOST_INTROS[level];
  const def = getCharacterDefinition(introMeta.kind);
  const fullMessage = buildGhostUnlockMessage(level, introMeta.kind);
  const displayTitle = introMeta.title ?? def.name;
  const durationSec = level >= 11 ? SECOND_GROUP_GHOST_INTRO_DURATION : EARLY_GHOST_INTRO_DURATION;
  const notice: LevelIntroNotice = {
    id: ++state.levelIntroSeq,
    noticeKey: LEVEL_UNLOCK_NOTICE_KEYS[level],
    variant: 'ghost_unlock',
    level,
    completedLevel: completedLevel ?? null,
    badge: introMeta.badge,
    title: displayTitle,
    message: fullMessage,
    ghostKind: introMeta.kind,
    requiredHits: def.requiredHits,
    poolNote: introMeta.poolNote,
    tipText:
      getConsolidatedTipForNotice({
        level,
        ghostKind: introMeta.kind,
        isBoss: false,
      }) ?? undefined,
    requiredXp: getLevelRequiredXp(level, state.difficulty),
    durationSec,
  };
  const banner: NonNullable<GameState['newGhostUnlockInfo']> = {
    kind: introMeta.kind,
    name: def.name,
    abilitySummary: fullMessage,
    unlockLevel: level,
    basePoints: def.points,
    requiredHits: def.requiredHits,
  };
  return { notice, banner };
}

function buildLevel6AllGhostsNotice(
  state: GameState,
  completedLevel?: number | null
): LevelIntroNotice {
  const earlyFiveKinds: GhostKind[] = ['normal', 'small', 'approacher', 'tall', 'fat'];
  const groupGhosts: LevelIntroGhostItem[] = earlyFiveKinds.map((kind) => {
    const def = getCharacterDefinition(kind);
    return {
      kind,
      name: def.name,
      requiredHits: def.requiredHits,
    };
  });
  return {
    id: ++state.levelIntroSeq,
    noticeKey: 'level-6-all-ghosts',
    variant: 'group_unlock',
    level: 6,
    completedLevel: completedLevel ?? null,
    badge: 'SEVİYE 6 · TAM KADRO',
    title: 'Seviye 6 – Tüm Hayaletler',
    message:
      'Artık bütün hayaletler sahnede! Küçüğünden hızlısına, uzunundan şişmanına… Hepsi bir arada! Parmaklarınızı ısıtın, işler karışıyor!',
    poolNote: 'İlk 5 hayaletin tamamı mevcut kurallara göre birlikte ortaya çıkabilir.',
    tipText: getConsolidatedTipForNotice({ level: 6, isBoss: false }) ?? undefined,
    groupGhosts,
    requiredXp: getLevelRequiredXp(6, state.difficulty),
    durationSec: LEVEL_6_ALL_GHOSTS_DURATION,
  };
}

function buildBossIntroNotice(
  state: GameState,
  level: number,
  completedLevel?: number | null
): LevelIntroNotice {
  const bossCfg = getBossConfig(level);
  const isFinal = level >= getActiveMaxLevel(state.isAdminTest);
  const isLevel10RareBoss = level === 10 && bossCfg.kind === 'rare';
  const isLevel20DevBoss = level === 20 && bossCfg.kind === 'giant';
  return {
    id: ++state.levelIntroSeq,
    noticeKey: `level-${level}-boss-${bossCfg.kind}`,
    variant: 'boss_intro',
    level,
    completedLevel: completedLevel ?? null,
    badge: isFinal
      ? `SON SEVİYE BOSS · SEVİYE ${level}`
      : isLevel10RareBoss
      ? 'ÖZEL BOSS KARŞILAŞMASI · SEVİYE 10'
      : isLevel20DevBoss
      ? 'ÖZEL BOSS KARŞILAŞMASI · SEVİYE 20'
      : `BOSS KARŞILAŞMASI · SEVİYE ${level}`,
    title: isLevel10RareBoss
      ? 'BOSS! – Nadir Hayalet'
      : isLevel20DevBoss
      ? 'BOSS! – Dev Hayalet'
      : bossCfg.name,
    message: isLevel10RareBoss
      ? `Büyük karşılaşma başladı! Nadir Hayalet tam ${bossCfg.maxHp} dokunuşta yok olur. Her saldırısı 1 hayaletin kaçması kadar tehlikelidir. Saldırılarını durdurun, yoksa kaçan hayalet sayınız artar. Bu sefer şaka yapmıyor!`
      : isLevel20DevBoss
      ? `Dev Hayalet bataklıktan yükseliyor! Tam ${bossCfg.maxHp} başarılı dokunuşta yenilir. Her saldırısı kaçan hayalet sayacını +1 artırır. Saldırılarına dikkat et ve temponu koru!`
      : isFinal
      ? `${bossCfg.name} ile son karşılaşma! Yenmek için ${bossCfg.maxHp} başarılı dokunuş gerekiyor.`
      : `${bossCfg.name} bataklıktan yükseliyor! Yenmek için ${bossCfg.maxHp} başarılı dokunuş gerekiyor.`,
    ghostKind: bossCfg.kind,
    bossHp: bossCfg.maxHp,
    requiredHits: bossCfg.maxHp,
    bossAttackWarning: 'Her saldırı kaçan hayalet sayacını +1 artırır!',
    tipText:
      getConsolidatedTipForNotice({
        level,
        ghostKind: bossCfg.kind,
        isBoss: true,
        bossMaxHp: bossCfg.maxHp,
      }) ?? undefined,
    durationSec: BOSS_INTRO_DURATION,
  };
}

function buildSecondGroupIntroNotice(
  state: GameState,
  level: number,
  completedLevel?: number | null
): LevelIntroNotice {
  const secondGroupOnly: GhostKind[] = ['scholar', 'scary', 'fiery', 'prankster', 'wealthy'];
  const groupGhosts: LevelIntroGhostItem[] = secondGroupOnly.map((kind) => {
    const def = getCharacterDefinition(kind);
    return {
      kind,
      name: def.name,
      requiredHits: def.requiredHits,
      note: `Seviye ${def.unlockLevel}`,
    };
  });
  return {
    id: ++state.levelIntroSeq,
    noticeKey: `level-${level}-group-2`,
    variant: 'group_unlock',
    level,
    completedLevel: completedLevel ?? null,
    badge: `2. HAYALET GRUBU · SEVİYE 11–15`,
    title: '2. Hayalet Grubu Kademeli Açılıyor!',
    message:
      'Seviye 11–15 boyunca her seviyede yeni bir hayalet açılır. İlk 5 hayalet havuzda kalır!',
    groupGhosts,
    requiredXp: getLevelRequiredXp(level, state.difficulty),
    durationSec: GROUP_GHOST_INTRO_DURATION,
  };
}

/**
 * Centralized level-start notification & guaranteed-spawn handler invoked on every
 * genuine level entry (`startGame` and `advanceToNextLevel`).
 *
 * Rules:
 * - Always clears any previous level's banner first so a prior notification NEVER blocks the next level.
 * - Uses per-run deduplication (`state.shownLevelNoticesInRun[level]`) so the same level transition
 *   never fires twice within a run, while starting/restarting a run always shows Levels 1–6 & 10 cleanly
 *   even if legacy `localStorage` `seenGhostIntros` flags are already set.
 * - Priority order:
 *   1. Boss levels (10, 20, 30, 40, 50): special Boss intro ONLY (never overwritten by normal notices).
 *   2. Levels 7, 8, 9: strictly ZERO notifications.
 *   3. Level 6: "Seviye 6 – Tüm Hayaletler" (all 5 early ghosts).
 *   4. Levels 1–5: exact defined ghost notification for each level (independent of localStorage flags).
 *   5. Levels 11–15: existing second-group gradual unlock notice (one-time per profile, fallback to level_start).
 *   6. Levels 16–49 (non-boss): short level_start notice.
 */
function scheduleLevelEntryIntro(
  state: GameState,
  level: number,
  completedLevel?: number | null
): void {
  // Always clear any prior level's intro banner or unconsumed guaranteed spawn
  state.pendingGuaranteedIntro = null;
  state.newGhostUnlockInfo = null;
  state.newGhostUnlockTimer = 0;
  state.levelIntroInfo = null;
  state.levelIntroTimer = 0;

  // Queue guaranteed first appearance for gradual-unlock levels (independent of notification state)
  if (isUnlockIntroLevel(level)) {
    const introKind = LEVEL_GUARANTEED_INTRO_KIND[level];
    if (
      isCharacterSpawnEligibleAtLevel(state, introKind, level) &&
      !state.guaranteedIntroSpawnedLevels[level]
    ) {
      state.pendingGuaranteedIntro = { level, kind: introKind };
    }
  }

  // Never fire the same level's notification twice within the same run
  if (state.shownLevelNoticesInRun[level]) {
    return;
  }
  state.shownLevelNoticesInRun[level] = true;

  // 1) Boss Levels (10, 20, 30, 40, 50) — highest priority; normal notices can never overwrite
  if (isBossLevel(level)) {
    state.levelIntroInfo = buildBossIntroNotice(state, level, completedLevel);
    state.levelIntroTimer = BOSS_INTRO_DURATION;
    return;
  }

  // 2) Levels 7, 8, and 9 — intentionally ZERO notifications
  if (level >= 7 && level <= 9) {
    return;
  }

  // 3) Level 6 — "Seviye 6 – Tüm Hayaletler" announcing all 5 early ghosts together
  if (level === 6) {
    state.seenGhostIntros.level6 = true;
    state.levelIntroInfo = buildLevel6AllGhostsNotice(state, completedLevel);
    state.levelIntroTimer = LEVEL_6_ALL_GHOSTS_DURATION;
    return;
  }

  // 4) Levels 1–5 — driven strictly by level entry (never blocked by persisted seenGhostIntros)
  if (level === 1 || level === 2 || level === 3 || level === 4 || level === 5) {
    const introKind = LEVEL_GUARANTEED_INTRO_KIND[level];
    state.seenGhostIntros[introKind] = true;
    const { notice, banner } = buildGhostUnlockNotice(state, level, completedLevel);
    state.newGhostUnlockInfo = banner;
    state.newGhostUnlockTimer = EARLY_GHOST_INTRO_DURATION;
    state.levelIntroInfo = notice;
    state.levelIntroTimer = EARLY_GHOST_INTRO_DURATION;
    return;
  }

  // 5) Levels 11–15 — driven strictly by level entry (never blocked by persisted seenGhostIntros)
  if (isUnlockIntroLevel(level)) {
    const introKind = LEVEL_GUARANTEED_INTRO_KIND[level];
    state.seenGhostIntros[introKind] = true;
    if (level === 11) {
      state.seenGhostIntros.group11 = true;
    }
    const { notice, banner } = buildGhostUnlockNotice(state, level, completedLevel);
    const introDuration = notice.durationSec ?? SECOND_GROUP_GHOST_INTRO_DURATION;
    state.newGhostUnlockInfo = banner;
    state.newGhostUnlockTimer = introDuration;
    state.levelIntroInfo = notice;
    state.levelIntroTimer = introDuration;
    return;
  }

  // 6) Levels 16–19 — gradual difficulty ramp with NO new ghost notifications
  if (level >= 16 && level <= 19) {
    return;
  }

  // 7) All other non-unlock regular levels (L21–49 non-boss) — short level start notice
  state.levelIntroInfo = buildLevelStartNotice(state, level, completedLevel);
  state.levelIntroTimer = LEVEL_START_NOTICE_DURATION;
}

function spawnNextScheduledGhost(
  state: GameState,
  rng: () => number,
  ambient = false
): GhostEntity | null {
  const pending = state.pendingGuaranteedIntro;
  if (
    !ambient &&
    state.phase === 'playing' &&
    !isBossLevel(state.level) &&
    !isBossEncounterActive(state) &&
    pending !== null &&
    pending.level === state.level &&
    !state.guaranteedIntroSpawnedLevels[state.level]
  ) {
    if (!isCharacterSpawnEligibleAtLevel(state, pending.kind, state.level)) {
      state.pendingGuaranteedIntro = null;
    } else {
      if (pending.kind === 'approacher') {
        const cfg = getLevelConfig(state.level, state.difficulty, undefined, getWeightOptions(state));
        const activeApproachers = state.ghosts.filter(
          (g) => g.movementMode === 'approach' && g.lifecycle !== 'dying'
        ).length;
        const activeFast = state.ghosts.filter(
          (g) => g.kind === 'approacher' && g.lifecycle !== 'dying'
        ).length;
        const maxActiveFast = state.level <= 8 ? 1 : Math.min(2, cfg.maxConcurrentApproachers);
        if (activeApproachers >= cfg.maxConcurrentApproachers || activeFast >= maxActiveFast) {
          return null;
        }
      }
      if (isMultiTapGhostKind(pending.kind)) {
        const activeMultiTap = state.ghosts.filter(
          (g) => !g.isBoss && g.lifecycle !== 'dying' && g.maxHp >= 2 && g.maxHp <= 4
        ).length;
        const maxMultiTap = getMaxConcurrentMultiTapGhosts(state.difficulty, state.level);
        if (activeMultiTap >= maxMultiTap) {
          // Defer multi-tap intro until a multi-tap slot opens while keeping 1-tap ghosts flowing
          return spawnRandomGhost(state, rng, false);
        }
      }
      const created = spawnRandomGhost(state, rng, false, pending.kind);
      if (created) {
        state.guaranteedIntroSpawnedLevels[state.level] = true;
        state.pendingGuaranteedIntro = null;
        return created;
      }
      // Keep pendingGuaranteedIntro queued if spawn slots were momentarily crowded
      return null;
    }
  }
  return spawnRandomGhost(state, rng, ambient);
}

/**
 * Centralized catch point calculation combining base character value,
 * selected difficulty multiplier, and combo multiplier (integer rounded).
 */
export function calculateCatchPoints(
  basePoints: number,
  streak: number,
  difficulty: DifficultyId = DEFAULT_DIFFICULTY
): number {
  return calculateFinalGhostScore(basePoints, difficulty, streak);
}



function createParticlePool(): Particle[] {
  return Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 3,
    life: 0,
    maxLife: 0.5,
    gravity: 0,
    color: PALETTE.swampSurface,
    kind: 'splash',
    rotation: 0,
    spin: 0,
    targetX: undefined,
    targetY: undefined,
  }));
}

function createRipplePool(): Ripple[] {
  return Array.from({ length: RIPPLE_POOL_SIZE }, () => ({
    active: false,
    x: 0,
    y: 0,
    radiusX: 10,
    radiusY: 4,
    maxRadiusX: 50,
    life: 0,
    maxLife: 0.6,
    color: PALETTE.light,
    shape: 'water',
  }));
}

function createFloatingTextPool(): FloatingText[] {
  return Array.from({ length: FLOATING_TEXT_POOL_SIZE }, () => ({
    active: false,
    x: 0,
    y: 0,
    vy: -42,
    text: '+10',
    life: 0,
    maxLife: 0.7,
    color: PALETTE.cream,
  }));
}

function createAmbientBubblePool(): SwampBubble[] {
  return Array.from({ length: AMBIENT_BUBBLE_POOL_SIZE }, () => ({
    active: false,
    x: 0,
    y: 0,
    radius: 1.5,
    maxRadius: 6,
    life: 0,
    maxLife: 1.4,
    popped: false,
  }));
}



function createMistMotes(): MistMote[] {
  const list: MistMote[] = [];
  for (let i = 0; i < MIST_MOTE_COUNT; i++) {
    const t = i * 1.6180339;
    list.push({
      nx: (t * 0.37) % 1,
      ny: 0.16 + ((t * 0.53) % 0.68),
      phase: i * 0.9,
      speedX: (i % 2 === 0 ? 1 : -1) * (0.005 + (i % 5) * 0.002),
      speedY: (i % 3 === 0 ? -1 : 1) * (0.003 + (i % 4) * 0.0015),
      radius: 1.6 + (i % 3) * 0.85,
    });
  }
  return list;
}

function createSurfaceFlecks(
  width: number,
  height: number,
  horizonY: number
): SwampSurfaceFleck[] {
  const swampH = Math.max(80, height - horizonY);
  const flecks: SwampSurfaceFleck[] = [];
  for (let i = 0; i < SURFACE_FLECK_COUNT; i++) {
    // Low-discrepancy golden-ratio spread across the ENTIRE swamp basin (left, center, right, near, far)
    const homeNx = 0.06 + ((i * 0.6180339887 + 0.11) % 0.88);
    const homeNy = 0.1 + ((i + 0.5) / SURFACE_FLECK_COUNT) * 0.82;
    flecks.push({
      x: homeNx * width,
      y: horizonY + homeNy * swampH,
      homeNx,
      homeNy,
      halfLen: 2.6 + (i % 4) * 1.15,
      phase: i * 1.37,
      tone: i % 3 === 0 ? 'light' : 'muted',
    });
  }
  return flecks;
}

function easeOutBack(t: number): number {
  const c1 = 1.65;
  const c3 = c1 + 1;
  const x = Math.max(0, Math.min(1, t));
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function easeInCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x;
}

function easeOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

let nextEngineInstanceId = 1;
const ENGINE_SESSION_NONCE = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

function buildUniqueCompletionId(
  state: GameState,
  tag: 'L' | 'B',
  completedLevel: number
): string {
  const instId = state.engineInstanceId ?? 0;
  return `S${ENGINE_SESSION_NONCE}:I${instId}:R${state.runCounter}:${tag}${completedLevel}:${++state.levelCompletionSeq}`;
}

export function createInitialState(
  width: number,
  height: number,
  bestScore = 0,
  initialDifficulty: DifficultyId = DEFAULT_DIFFICULTY
): GameState {
  const safeW = Math.max(320, width);
  const safeH = Math.max(300, height);
  const difficulty = resolveDifficultyId(initialDifficulty);
  const level1 = getLevelConfig(1, difficulty);
  const state: GameState = {
    phase: 'title',
    awaitingLevelCompleteModal: false,
    engineInstanceId: nextEngineInstanceId++,
    difficulty,
    runCounter: 0,
    scoredGhostIds: new Set<number>(),
    rewardedGhostIds: new Set<number>(),
    dropRolledGhostIds: new Set<number>(),
    collectedDropIds: new Set<number>(),
    drops: [],
    nextDropId: 1,
    width: safeW,
    height: safeH,
    swampHorizonRatio: getSwampHorizonRatio(safeW, safeH),
    elapsedTime: 0,
    levelPlayElapsedSec: 0,
    level: 1,
    levelCaught: 0,
    levelXp: 0,
    levelRequiredXp: level1.requiredXp,
    levelScore: 0,
    levelEarnedCoins: 0,
    levelEarnedXp: 0,
    levelEscapedCount: 0,
    levelCompletionSeq: 0,
    lastCompletedLevelStats: null,
    levelStartScore: 0,
    levelRequiredPoints: level1.requiredPoints,
    levelTarget: level1.requiredPoints,
    levelDuration: level1.timeLimitSeconds,
    timeRemaining: level1.timeLimitSeconds,
    levelPrepTimer: 0,
    levelTransitionTimer: 0,
    levelCompleteRetreatTimer: 0,
    levelTransitionInfo: null,
    newGhostUnlockTimer: 0,
    newGhostUnlockInfo: null,
    levelIntroSeq: 0,
    levelIntroTimer: 0,
    levelIntroInfo: null,
    expGainSeq: 0,
    expGainTimer: 0,
    lastExpGain: null,
    seenGhostIntros: createDefaultSeenGhostIntros(),
    shownLevelNoticesInRun: {},
    pendingGuaranteedIntro: null,
    guaranteedIntroSpawnedLevels: {},
    score: 0,
    bestScore: Math.max(0, Math.floor(bestScore)),
    runXp: 0,
    runCoins: 0,
    runLivesCollected: 0,
    runGoldDropsCollected: 0,
    runGoldDropCoins: 0,
    coinGainTick: 0,
    lastCoinGain: 0,
    lifeGainTick: 0,
    lifeLossTick: 0,
    lives: STARTING_RUN_LIVES,
    maxLives: STARTING_RUN_LIVES,
    maxEscapedGhosts: getMaxEscapedGhosts(difficulty),
    gameOverReason: null,
    reviveUsedInSession: false,
    reviveCount: 0,
    newGhostCounts: createEmptyNewGhostCounts(),
    caughtCount: 0,
    missedCount: 0,
    totalTaps: 0,
    streak: 0,
    maxCombo: 0,
    comboBreakTimer: 0,
    comboBreakPrevMultiplier: 1,
    comboLevelUpTimer: 0,
    spawnPoints: [],
    poolSurfaces: [],
    ghosts: [],
    nextGhostId: 1,
    nextSpawnId: 1,
    spawnCooldown: 0.35,
    ambientBubbleCooldown: 0.12,
    lastSpawnX: -1,
    lastSpawnY: -1,
    lastSpawnedKind: null,
    facingBalancer: createGhostFacingBalancer(),
    spawnZoneBalancer: createSpawnZoneBalancer(),
    pointerX: safeW * 0.5,
    pointerY: safeH * 0.5,
    pointerActive: false,
    hitstopTimer: 0,
    shakeTrauma: 0,
    comboPulse: 0,
    comboPulseTier: 0,
    ambientBubbles: createAmbientBubblePool(),
    ambientBubbleCursor: 0,
    particles: createParticlePool(),
    particleCursor: 0,
    ripples: createRipplePool(),
    rippleCursor: 0,
    floatingTexts: createFloatingTextPool(),
    floatingTextCursor: 0,
    mistMotes: createMistMotes(),
    swampMesh: createSwampDeformationMesh(
      safeW,
      safeH,
      safeH * getSwampHorizonRatio(safeW, safeH)
    ),
    surfaceFlecks: createSurfaceFlecks(
      safeW,
      safeH,
      safeH * getSwampHorizonRatio(safeW, safeH)
    ),
    bossDefeatTimer: 0,
    bossDefeatInfo: null,
    defeatedBosses: createDefaultDefeatedBossState(),
    devBossDefeated: false,
    lastRareBossKind: null,
    devGhostCooldownSpawns: 0,
    specialRareCooldownSpawns: 0,
    bossAttackFlash: 0,
    isAdminTest: false,
    adminSpeedMultiplier: 1,
    helperCompanion: createHelperCompanionState(null, 1, difficulty),
    abilities: createInitialAbilityRuntimeState(),
    equippedAccessories: {},
    equippedEffectId: null,
    effectsEnabled: true,
    cosmeticEffects: createCosmeticEffectsRuntime(),
    itemIntroSurgeActive: false,
    activeItemDemo: null,
    awaitingStartConfirm: false,
    summary: null,
  };

  // Seed a few initial ambient swamp bubbles across the lower bog surface so first paint feels alive
  for (let i = 0; i < 6; i++) {
    const b = spawnAmbientBubble(state, () => ((i * 0.29 + 0.13) % 0.88) + 0.06);
    if (b) {
      b.life = (i / 6) * b.maxLife * 0.65;
    }
  }

  return state;
}

export function resizeWorld(state: GameState, width: number, height: number): void {
  state.width = Math.max(320, width);
  state.height = Math.max(300, height);
  state.swampHorizonRatio = getSwampHorizonRatio(state.width, state.height);

  const ghostBySpawn = new Map<number, GhostEntity>();
  for (let i = 0; i < state.ghosts.length; i++) {
    ghostBySpawn.set(state.ghosts[i].spawnId, state.ghosts[i]);
  }

  state.spawnPoints = state.spawnPoints.map((sp) => {
    const g = ghostBySpawn.get(sp.id);
    if (g && g.isBoss && g.boss) {
      const originProj = projectBossApproachPose(
        { ...g.boss, approachProgress: 0 },
        state.width,
        state.height,
        0
      );
      const proj = projectBossApproachPose(g.boss, state.width, state.height, g.age);
      g.boss.screenX = proj.screenX;
      g.boss.screenY = proj.screenY;
      g.boss.perspectiveScale = proj.perspectiveScale;
      g.boss.depthCurve = proj.depthCurve;
      g.boss.depthProminence = proj.depthProminence;
      g.boss.originX = originProj.screenX;
      g.boss.originY = originProj.screenY;
      if (g.approach) {
        g.approach.screenX = proj.screenX;
        g.approach.screenY = proj.screenY;
        g.approach.perspectiveScale = proj.perspectiveScale;
        g.approach.depthCurve = proj.depthCurve;
        g.approach.depthProminence = proj.depthProminence;
        g.approach.originX = originProj.screenX;
        g.approach.originY = originProj.screenY;
      }
      return {
        ...sp,
        nx: proj.screenX / Math.max(1, state.width),
        ny: proj.screenY / Math.max(1, state.height),
        x: proj.screenX,
        y: proj.screenY,
        scale: proj.worldScale,
        poolRadiusX: Math.round(68 * proj.worldScale),
        poolRadiusY: Math.round(22 * proj.worldScale),
        row: proj.depthCurve < 0.33 ? 0 : proj.depthCurve < 0.67 ? 1 : 2,
      };
    }
    if (g && g.movementMode === 'approach' && g.approach) {
      const originProj = projectApproachPose(
        { ...g.approach, progress: 0 },
        state.width,
        state.height,
        0
      );
      const proj = projectApproachPose(g.approach, state.width, state.height, g.age);
      g.approach.screenX = proj.screenX;
      g.approach.screenY = proj.screenY;
      g.approach.perspectiveScale = proj.perspectiveScale;
      g.approach.depthCurve = proj.depthCurve;
      g.approach.depthProminence = proj.depthProminence;
      g.approach.apparentSpeed = proj.apparentSpeed;
      g.approach.originX = originProj.screenX;
      g.approach.originY = originProj.screenY;
      return {
        ...sp,
        nx: proj.screenX / Math.max(1, state.width),
        ny: proj.screenY / Math.max(1, state.height),
        x: proj.screenX,
        y: proj.screenY,
        scale: proj.worldScale,
        poolRadiusX: Math.round(58 * proj.worldScale),
        poolRadiusY: Math.round(18 * proj.worldScale),
        row: proj.depthCurve < 0.33 ? 0 : proj.depthCurve < 0.67 ? 1 : 2,
      };
    }
    return remapSwampPoint(sp, state.width, state.height);
  });
  // Ensure existing ambient bubbles never float above the new swamp horizon after rotation/resize
  const horizonY = state.height * state.swampHorizonRatio + 6;
  for (let i = 0; i < state.ambientBubbles.length; i++) {
    const b = state.ambientBubbles[i];
    if (!b.active) continue;
    if (b.y < horizonY || b.y > state.height || b.x < 0 || b.x > state.width) {
      b.active = false;
    }
  }
  const exactHorizonY = state.height * state.swampHorizonRatio;
  resetSwampDeformationMesh(state.swampMesh, state.width, state.height, exactHorizonY);
  const swampH = Math.max(80, state.height - exactHorizonY);
  for (let i = 0; i < state.surfaceFlecks.length; i++) {
    const f = state.surfaceFlecks[i];
    f.x = f.homeNx * state.width;
    f.y = exactHorizonY + f.homeNy * swampH;
  }
}

export function clearPools(state: GameState): void {
  for (let i = 0; i < state.particles.length; i++) {
    state.particles[i].active = false;
  }
  for (let i = 0; i < state.ripples.length; i++) {
    state.ripples[i].active = false;
  }
  for (let i = 0; i < state.floatingTexts.length; i++) {
    state.floatingTexts[i].active = false;
  }
  const horizonY = state.height * state.swampHorizonRatio;
  const swampH = Math.max(80, state.height - horizonY);
  for (let i = 0; i < state.surfaceFlecks.length; i++) {
    const f = state.surfaceFlecks[i];
    f.x = f.homeNx * state.width;
    f.y = horizonY + f.homeNy * swampH;
  }
  state.spawnPoints = [];
  state.poolSurfaces = [];
  clearCosmeticEffects(state.cosmeticEffects);
}

/**
 * Updates the active difficulty selection when the game is not currently in an active run.
 * Locked while playing or paused so difficulty cannot be changed mid-game.
 */
export function setGameDifficulty(state: GameState, difficulty: DifficultyId): boolean {
  if (state.phase === 'playing' || state.phase === 'paused') {
    return false;
  }
  const next = resolveDifficultyId(difficulty);
  state.difficulty = next;
  state.maxEscapedGhosts = getMaxEscapedGhosts(next);
  syncHelperCompanionConfig(
    state.helperCompanion,
    state.helperCompanion.helperId,
    state.helperCompanion.level,
    next
  );
  if (state.phase === 'title') {
    const level1 = getLevelConfig(1, next);
    state.levelRequiredXp = level1.requiredXp;
    state.levelRequiredPoints = level1.requiredPoints;
    state.levelTarget = level1.requiredPoints;
    state.levelDuration = level1.timeLimitSeconds;
    state.timeRemaining = level1.timeLimitSeconds;
  }
  return true;
}

/**
 * Syncs the player's equipped Helper Companion & upgrade level into the live game state.
 * Changing or upgrading the active helper resets the valid-tap counter cleanly so stale
 * taps never leak across helper swaps.
 */
export function setActiveHelperCompanion(
  state: GameState,
  helperId: string | null,
  level = 1,
  enabled?: boolean,
  quotaStatus?: {
    readonly phoenixQuotaExhausted?: boolean;
    readonly phoenixQuotaRemainingSec?: number;
  }
): boolean {
  return syncHelperCompanionConfig(
    state.helperCompanion,
    helperId,
    level,
    state.difficulty,
    enabled,
    quotaStatus
  );
}

/**
 * Syncs equipped cosmetic accessories, active visual effect, and the persistent
 * effects-enabled toggle into the live GameState. Strictly visual-only: never
 * touches hitboxes, spawn rates, Combo, EXP, gold, or Boss mechanics.
 */
export function setGameCosmetics(
  state: GameState,
  config: {
    equippedAccessories?: EquippedAccessoriesMap;
    equippedEffectId?: string | null;
    effectsEnabled?: boolean;
  }
): void {
  if (config.equippedAccessories !== undefined) {
    state.equippedAccessories = normalizeEquippedAccessories(config.equippedAccessories);
  }
  if (config.equippedEffectId !== undefined) {
    const nextEffect: EffectId | null =
      config.equippedEffectId && isEffectId(config.equippedEffectId)
        ? config.equippedEffectId
        : null;
    if (nextEffect !== state.equippedEffectId) {
      state.equippedEffectId = nextEffect;
      clearCosmeticEffects(state.cosmeticEffects);
    }
  }
  if (config.effectsEnabled !== undefined) {
    const nextEnabled = Boolean(config.effectsEnabled);
    state.effectsEnabled = nextEnabled;
    if (!nextEnabled) {
      clearCosmeticEffects(state.cosmeticEffects);
    }
  }
}

export function startGame(
  state: GameState,
  rng: () => number = Math.random,
  startLevel = 1,
  difficultyOverride?: DifficultyId,
  isAdminTest = false,
  initialLivesOverride?: number,
  options?: {
    readonly startPausedAwaitingConfirm?: boolean;
    readonly preparationDurationSec?: number;
  }
): void {
  if (difficultyOverride !== undefined) {
    state.difficulty = resolveDifficultyId(difficultyOverride);
  }
  const activeMaxLevel = getActiveMaxLevel(isAdminTest);
  const clampedStartLevel = Math.min(activeMaxLevel, Math.max(1, Math.floor(startLevel)));
  const cfg = getLevelConfig(clampedStartLevel, state.difficulty);
  const bossEncounter = isBossLevel(cfg.level);
  const levelDuration = bossEncounter
    ? getBossConfig(cfg.level).timeLimitSeconds
    : cfg.timeLimitSeconds;

  const startPaused = Boolean(options?.startPausedAwaitingConfirm);
  const prepSec =
    !startPaused &&
    options?.preparationDurationSec !== undefined &&
    Number.isFinite(options.preparationDurationSec)
      ? Math.max(0, options.preparationDurationSec)
      : 0;
  state.phase = startPaused ? 'paused' : 'playing';
  state.awaitingStartConfirm = startPaused;
  state.awaitingLevelCompleteModal = false;
  state.runCounter += 1;
  state.isAdminTest = Boolean(isAdminTest);
  if (!state.isAdminTest) {
    state.adminSpeedMultiplier = 1;
  } else {
    state.adminSpeedMultiplier = Math.max(0.4, Math.min(2.5, state.adminSpeedMultiplier || 1));
  }
  state.scoredGhostIds.clear();
  state.rewardedGhostIds.clear();
  state.dropRolledGhostIds.clear();
  state.collectedDropIds.clear();
  state.drops = [];
  state.maxEscapedGhosts = getMaxEscapedGhosts(state.difficulty);
  state.gameOverReason = null;
  state.reviveUsedInSession = false;
  state.reviveCount = 0;
  state.elapsedTime = 0;
  state.levelPlayElapsedSec = 0;
  state.level = cfg.level;
  state.levelCaught = 0;
  state.levelXp = 0;
  state.levelRequiredXp = cfg.requiredXp;
  state.levelScore = 0;
  state.levelEarnedCoins = 0;
  state.levelEarnedXp = 0;
  state.levelEscapedCount = 0;
  state.lastCompletedLevelStats = null;
  state.levelStartScore = 0;
  state.levelRequiredPoints = cfg.requiredPoints;
  state.levelTarget = cfg.requiredPoints;
  state.levelDuration = levelDuration;
  state.timeRemaining = levelDuration;
  state.levelPrepTimer = prepSec;
  state.levelTransitionTimer = 0;
  state.levelCompleteRetreatTimer = 0;
  state.levelTransitionInfo = null;
  state.newGhostUnlockTimer = 0;
  state.newGhostUnlockInfo = null;
  state.levelIntroTimer = 0;
  state.levelIntroInfo = null;
  state.expGainTimer = 0;
  state.lastExpGain = null;
  state.pendingGuaranteedIntro = null;
  state.guaranteedIntroSpawnedLevels = {};
  state.shownLevelNoticesInRun = {};
  state.bossDefeatTimer = 0;
  state.bossDefeatInfo = null;
  state.score = 0;
  state.runXp = 0;
  state.runCoins = 0;
  state.runLivesCollected = 0;
  state.runGoldDropsCollected = 0;
  state.runGoldDropCoins = 0;
  state.coinGainTick = 0;
  state.lastCoinGain = 0;
  state.lifeGainTick = 0;
  state.lifeLossTick = 0;
  const preservedMaxLives = Math.max(STARTING_RUN_LIVES, state.maxLives);
  const resolvedStartLives =
    initialLivesOverride !== undefined && Number.isFinite(initialLivesOverride)
      ? Math.max(1, Math.min(preservedMaxLives, Math.floor(initialLivesOverride)))
      : preservedMaxLives;
  state.lives = resolvedStartLives;
  state.maxLives = preservedMaxLives;
  state.newGhostCounts = createEmptyNewGhostCounts();
  state.caughtCount = 0;
  state.missedCount = 0;
  state.totalTaps = 0;
  state.streak = 0;
  state.maxCombo = 0;
  state.comboBreakTimer = 0;
  state.comboBreakPrevMultiplier = 1;
  state.comboLevelUpTimer = 0;
  state.ghosts = [];
  state.lastSpawnX = -1;
  state.lastSpawnY = -1;
  state.lastSpawnedKind = null;
  resetGhostFacingBalancer(state.facingBalancer);
  resetSpawnZoneBalancer(state.spawnZoneBalancer);
  state.lastRareBossKind = null;
  state.devGhostCooldownSpawns = 0;
  state.specialRareCooldownSpawns = 0;
  state.bossAttackFlash = 0;
  state.hitstopTimer = 0;
  state.shakeTrauma = 0;
  state.comboPulse = 0;
  state.comboPulseTier = 0;
  resetHelperCompanionForLevel(state.helperCompanion, state.difficulty);
  state.abilities = createInitialAbilityRuntimeState();
  state.itemIntroSurgeActive = false;
  state.activeItemDemo = null;
  state.summary = null;
  clearPools(state);
  resetSwampDeformationMesh(
    state.swampMesh,
    state.width,
    state.height,
    state.height * state.swampHorizonRatio
  );
  if (startPaused) {
    // Hold arena completely still (zero ghosts, zero timer tick, zero penalties) until DEVAM ET is pressed
    state.spawnCooldown = 99;
    return;
  }

  // Initiate the one-time full-width Global Descent at the start of gameplay
  triggerGlobalSwampDescent(state.swampMesh);
  scheduleLevelEntryIntro(state, cfg.level);

  if (prepSec > 0) {
    // Keep arena clear & timer paused during the 1.75s level preparation window;
    // the first ghost or Boss spawns smoothly the instant levelPrepTimer reaches 0.
    state.spawnCooldown = 0;
    return;
  }

  if (bossEncounter) {
    spawnBossForLevel(state, rng);
    state.spawnCooldown = 99;
  } else {
    spawnNextScheduledGhost(state, rng, false);
    state.spawnCooldown = computeNextSpawnDelay(cfg, rng);
  }
}

/**
 * Releases the pre-start arena confirmation hold when the player taps DEVAM ET inside OYUNA BAŞLA?:
 * activates gameplay and begins the clean 1.75s level preparation window before the first ghost
 * emerges and the timer starts counting down.
 */
export function confirmArenaStart(
  state: GameState,
  rng: () => number = Math.random,
  preparationDurationSec = LEVEL_PREPARATION_DURATION_SEC
): boolean {
  if (!state.awaitingStartConfirm || state.phase !== 'paused') {
    return false;
  }
  state.awaitingStartConfirm = false;
  state.phase = 'playing';
  const cfg = getLevelConfig(state.level, state.difficulty);
  const bossEncounter = isBossLevel(cfg.level);
  const prepSec = Number.isFinite(preparationDurationSec)
    ? Math.max(0, preparationDurationSec)
    : 0;
  state.levelPrepTimer = prepSec;
  triggerGlobalSwampDescent(state.swampMesh);
  if (prepSec > 0) {
    state.spawnCooldown = 0;
    return true;
  }
  if (bossEncounter) {
    spawnBossForLevel(state, rng);
    state.spawnCooldown = 99;
  } else {
    spawnNextScheduledGhost(state, rng, false);
    state.spawnCooldown = computeNextSpawnDelay(cfg, rng);
  }
  return true;
}

export function pauseGame(state: GameState): void {
  if (state.phase === 'playing') {
    state.phase = 'paused';
  }
}

export function resumeGame(state: GameState): void {
  if (state.phase === 'paused' && !state.awaitingStartConfirm) {
    state.awaitingLevelCompleteModal = false;
    state.phase = 'playing';
  }
}

export function returnToTitle(state: GameState): void {
  const level1 = getLevelConfig(1, state.difficulty);
  state.phase = 'title';
  state.awaitingStartConfirm = false;
  state.awaitingLevelCompleteModal = false;
  state.isAdminTest = false;
  state.adminSpeedMultiplier = 1;
  state.levelPlayElapsedSec = 0;
  state.level = 1;
  state.levelCaught = 0;
  state.levelXp = 0;
  state.levelRequiredXp = level1.requiredXp;
  state.levelScore = 0;
  state.levelEarnedCoins = 0;
  state.levelEarnedXp = 0;
  state.levelEscapedCount = 0;
  state.lastCompletedLevelStats = null;
  state.levelStartScore = 0;
  state.levelRequiredPoints = level1.requiredPoints;
  state.levelTarget = level1.requiredPoints;
  state.levelDuration = level1.timeLimitSeconds;
  state.timeRemaining = level1.timeLimitSeconds;
  state.levelPrepTimer = 0;
  state.levelTransitionTimer = 0;
  state.levelCompleteRetreatTimer = 0;
  state.levelTransitionInfo = null;
  state.newGhostUnlockTimer = 0;
  state.newGhostUnlockInfo = null;
  state.levelIntroTimer = 0;
  state.levelIntroInfo = null;
  state.expGainTimer = 0;
  state.lastExpGain = null;
  state.pendingGuaranteedIntro = null;
  state.guaranteedIntroSpawnedLevels = {};
  state.shownLevelNoticesInRun = {};
  state.bossDefeatTimer = 0;
  state.bossDefeatInfo = null;
  state.runXp = 0;
  state.runCoins = 0;
  state.runLivesCollected = 0;
  state.runGoldDropsCollected = 0;
  state.runGoldDropCoins = 0;
  state.coinGainTick = 0;
  state.lastCoinGain = 0;
  state.lifeGainTick = 0;
  state.lifeLossTick = 0;
  state.drops = [];
  state.gameOverReason = null;
  state.reviveUsedInSession = false;
  state.reviveCount = 0;
  const titleMaxLives = Math.max(STARTING_RUN_LIVES, state.maxLives);
  state.lives = titleMaxLives;
  state.maxLives = titleMaxLives;
  state.missedCount = 0;
  state.maxEscapedGhosts = getMaxEscapedGhosts(state.difficulty);
  state.newGhostCounts = createEmptyNewGhostCounts();
  state.comboBreakTimer = 0;
  state.comboBreakPrevMultiplier = 1;
  state.comboLevelUpTimer = 0;
  state.lastSpawnedKind = null;
  state.specialRareCooldownSpawns = 0;
  state.bossAttackFlash = 0;
  state.ghosts = [];
  state.hitstopTimer = 0;
  state.shakeTrauma = 0;
  state.comboPulse = 0;
  state.comboPulseTier = 0;
  resetHelperCompanionForLevel(state.helperCompanion, state.difficulty);
  state.itemIntroSurgeActive = false;
  state.activeItemDemo = null;
  state.summary = null;
  state.spawnCooldown = 0.25;
  clearPools(state);
  resetSwampDeformationMesh(
    state.swampMesh,
    state.width,
    state.height,
    state.height * state.swampHorizonRatio
  );
}

/**
 * Revives the active game session directly from GAME OVER after a confirmed
 * rewarded ad completion ('ad', strictly max 1 per game session) or by spending
 * a collected permanent extra life ('extra_life').
 * Resets the escaped ghost counter to 0 while preserving exact level, score,
 * earned XP, collected coins, difficulty, and active progression.
 */
export function setAdminBossHp(state: GameState, targetHp: number): boolean {
  if (!state.isAdminTest) return false;
  const activeBoss = getActiveBoss(state);
  if (!activeBoss || !activeBoss.boss || activeBoss.caught) return false;
  const clamped = Math.max(1, Math.min(activeBoss.boss.maxHp, Math.floor(targetHp)));
  activeBoss.boss.hp = clamped;
  activeBoss.hp = clamped;
  return true;
}

/**
 * Admin-only helper staging an immediate foreground Boss attack (windup -> strike lunge)
 * so Boss attack visuals, shared escape quota decrement (-1), HP preservation, and Game Over
 * triggers can be tested deterministically without waiting for approach or full cooldown.
 */
export function triggerAdminBossAttack(state: GameState): boolean {
  if (!state.isAdminTest || (state.phase !== 'playing' && state.phase !== 'paused')) return false;
  const activeBoss = getActiveBoss(state);
  if (!activeBoss || !activeBoss.boss || activeBoss.caught) return false;
  activeBoss.boss.reemergeDelay = 0;
  activeBoss.boss.approachProgress = BOSS_ENGAGE_PROGRESS;
  activeBoss.boss.attackPhase = 'windup';
  activeBoss.boss.attackTimer = 0.14;
  activeBoss.boss.attackImpactApplied = false;
  activeBoss.boss.escapeTriggered = false;
  activeBoss.boss.attackWindup = 0.72;
  activeBoss.boss.attackLunge = 0;
  activeBoss.emergeProgress = 1;
  activeBoss.lifecycle = 'hovering';
  return true;
}

/** Backwards-compatible alias forwarding to foreground Boss attack staging */
export function advanceAdminBossToLowerBoundary(state: GameState): boolean {
  return triggerAdminBossAttack(state);
}

/**
 * Admin-only helper configuring a test-only ghost speed multiplier (0.4x – 2.5x).
 * Strictly isolated to active Admin Test sessions and never mutates CHARACTER_REGISTRY.
 */
export function setAdminSpeedMultiplier(state: GameState, multiplier: number): boolean {
  if (!state.isAdminTest) return false;
  if (!Number.isFinite(multiplier)) return false;
  state.adminSpeedMultiplier = Number(Math.max(0.4, Math.min(2.5, multiplier)).toFixed(2));
  return true;
}

/**
 * Admin-only helper spawning a non-Boss regular version of any allowed ghost kind
 * (all 10 normal ghosts + 4 post-defeat rare bosses + L15+ 4-tap Special Rare Ghost;
 * strictly forbids swamp_monster).
 */
export function spawnAdminRegularGhost(
  state: GameState,
  kind: GhostKind,
  rng: () => number = Math.random,
  options?: AdminGhostSpawnOptions
): GhostEntity | null {
  if (!state.isAdminTest || (state.phase !== 'playing' && state.phase !== 'paused')) return null;
  // Level 50 Swamp Monster is strictly Boss-exclusive and can never spawn as a regular ghost
  if (kind === 'swamp_monster') return null;
  // Clear any active Boss or transition lock so the spawned regular ghost is immediately visible and testable
  state.levelTransitionTimer = 0;
  state.levelTransitionInfo = null;
  state.bossDefeatTimer = 0;
  state.bossDefeatInfo = null;
  state.ghosts = state.ghosts.filter((g) => !g.isBoss);
  const def = getCharacterDefinition(kind);
  const mode: GhostMovementMode =
    options?.movementMode ?? (kind === 'approacher' ? def.defaultMovementMode : 'emerge');
  return spawnRandomGhost(state, rng, false, kind, mode, {
    forcedNx: options?.nx,
    speedOverride: options?.speedMultiplier,
    encounterCategoryOverride: options?.encounterCategory,
  });
}

/**
 * Admin-only batch spawner spawning 1..5 test ghosts of any allowed kind with
 * optional horizontal position, speed multiplier, and movement mode overrides.
 */
export function spawnAdminGhostBatch(
  state: GameState,
  kind: GhostKind,
  options?: AdminGhostSpawnOptions,
  rng: () => number = Math.random
): GhostEntity[] {
  if (!state.isAdminTest || (state.phase !== 'playing' && state.phase !== 'paused')) return [];
  if (kind === 'swamp_monster') return [];
  const count = Math.max(1, Math.min(5, Math.floor(options?.count ?? 1)));
  const spawned: GhostEntity[] = [];
  for (let i = 0; i < count; i++) {
    let nx = options?.nx;
    if (nx !== undefined && count > 1) {
      const spreadOffset = (i - (count - 1) / 2) * 0.13;
      nx = Math.max(0.14, Math.min(0.86, nx + spreadOffset));
    }
    const ghost = spawnAdminRegularGhost(state, kind, rng, {
      ...options,
      nx,
    });
    if (ghost) {
      spawned.push(ghost);
    }
  }
  return spawned;
}

/**
 * Admin-only EXP injection helper for verifying EXP bars, multiplier display, and
 * real EXP overflow level-up progression (still respects Boss milestone stops and Level 50 cap).
 */
export function adminAddExp(
  state: GameState,
  amount: number
): { leveledUpTo: number | null; levelXp: number; levelRequiredXp: number } | null {
  if (!state.isAdminTest || (state.phase !== 'playing' && state.phase !== 'paused')) return null;
  const safeAmount = Math.max(1, Math.min(100000, Math.floor(amount)));
  state.runXp += safeAmount;
  state.levelEarnedXp += safeAmount;
  state.levelXp += safeAmount;

  const diffMult = getDifficultyMultiplier(state.difficulty);
  const comboMult = getComboMultiplier(state.streak);
  state.lastExpGain = {
    id: ++state.expGainSeq,
    ghostKind: 'normal',
    baseXp: Math.max(1, Math.round(safeAmount / Math.max(1, diffMult * comboMult))),
    difficulty: state.difficulty,
    difficultyLabel: DIFFICULTY_PROFILES[state.difficulty].label,
    difficultyMultiplier: diffMult,
    comboMultiplier: comboMult,
    earnedXp: safeAmount,
    isBoss: false,
  };
  state.expGainTimer = EXP_GAIN_NOTICE_DURATION;

  let leveledUpTo: number | null = null;
  if (
    !isBossLevel(state.level) &&
    state.level < getActiveMaxLevel(state.isAdminTest) &&
    state.levelXp >= state.levelRequiredXp
  ) {
    const carryXp = Math.max(0, state.levelXp - state.levelRequiredXp);
    leveledUpTo = advanceToNextLevel(state, carryXp);
  }
  return {
    leveledUpTo,
    levelXp: state.levelXp,
    levelRequiredXp: state.levelRequiredXp,
  };
}

/**
 * Admin-only helper setting current level EXP directly to any non-negative value
 * (including triggering real EXP overflow transitions when >= levelRequiredXp).
 */
export function adminSetLevelExp(
  state: GameState,
  targetLevelXp: number
): { leveledUpTo: number | null; levelXp: number; levelRequiredXp: number } | null {
  if (!state.isAdminTest || (state.phase !== 'playing' && state.phase !== 'paused')) return null;
  const safeTarget = Math.max(0, Math.min(100000, Math.floor(targetLevelXp)));
  state.levelXp = safeTarget;

  let leveledUpTo: number | null = null;
  if (
    !isBossLevel(state.level) &&
    state.level < getActiveMaxLevel(state.isAdminTest) &&
    state.levelXp >= state.levelRequiredXp
  ) {
    const carryXp = Math.max(0, state.levelXp - state.levelRequiredXp);
    leveledUpTo = advanceToNextLevel(state, carryXp);
  }
  return {
    leveledUpTo,
    levelXp: state.levelXp,
    levelRequiredXp: state.levelRequiredXp,
  };
}

/**
 * Admin-only helper setting the live Combo streak (0..99 -> x1..x5) to test combo
 * visual tiers, combo break animation, and EXP/Score multiplier interactions.
 */
export function adminSetComboStreak(state: GameState, targetStreak: number): boolean {
  if (!state.isAdminTest || (state.phase !== 'playing' && state.phase !== 'paused')) return false;
  const safeStreak = Math.max(0, Math.min(99, Math.floor(targetStreak)));
  const prevMult = getComboMultiplier(state.streak);
  const nextMult = getComboMultiplier(safeStreak);

  if (safeStreak === 0 && state.streak > 0) {
    state.comboBreakPrevMultiplier = prevMult;
    state.comboBreakTimer = 0.85;
    state.comboLevelUpTimer = 0;
  } else if (nextMult > prevMult) {
    state.comboLevelUpTimer = 0.95;
    state.comboBreakTimer = 0;
    state.comboPulse = nextMult >= 5 ? 1.0 : 0.88;
    state.comboPulseTier = nextMult;
  }

  state.streak = safeStreak;
  if (safeStreak > state.maxCombo) {
    state.maxCombo = safeStreak;
  }
  return true;
}

/**
 * Admin-only difficulty switcher for the isolated test session (never touches normal saved difficulty).
 */
export function adminSetDifficulty(state: GameState, difficulty: DifficultyId): boolean {
  if (!state.isAdminTest) return false;
  const next = resolveDifficultyId(difficulty);
  state.difficulty = next;
  state.maxEscapedGhosts = getMaxEscapedGhosts(next);
  const refreshedCfg = getLevelConfig(state.level, next);
  state.levelRequiredXp = refreshedCfg.requiredXp;
  state.levelRequiredPoints = refreshedCfg.requiredPoints;
  syncHelperCompanionConfig(
    state.helperCompanion,
    state.helperCompanion.helperId,
    state.helperCompanion.level,
    next
  );
  return true;
}

/**
 * Admin-only notification tester that renders authentic Level Start, Ghost Unlock (L1-5),
 * Level 11 Second Group, or Boss Encounter (L10-50) intro overlays using live durability/HP values
 * without modifying persisted `seenGhostIntros`.
 */
export function adminTriggerLevelIntro(
  state: GameState,
  req: AdminIntroTriggerRequest
): LevelIntroNotice | null {
  if (!state.isAdminTest) return null;
  state.newGhostUnlockInfo = null;
  state.newGhostUnlockTimer = 0;

  if (req.variant === 'level_start') {
    const safeLevel = Math.min(MAX_GAME_LEVEL, Math.max(1, Math.floor(req.level)));
    const notice =
      safeLevel === 6
        ? buildLevel6AllGhostsNotice(state, 5)
        : buildLevelStartNotice(state, safeLevel, safeLevel > 1 ? safeLevel - 1 : null);
    state.levelIntroInfo = notice;
    state.levelIntroTimer =
      (safeLevel === 6 ? LEVEL_6_ALL_GHOSTS_DURATION : LEVEL_START_NOTICE_DURATION) + 1.2;
    return notice;
  }

  if (req.variant === 'ghost_unlock') {
    const { notice, banner } = buildGhostUnlockNotice(
      state,
      req.level,
      req.level > 1 ? req.level - 1 : null
    );
    state.newGhostUnlockInfo = banner;
    state.newGhostUnlockTimer = EARLY_GHOST_INTRO_DURATION;
    state.levelIntroInfo = notice;
    state.levelIntroTimer = EARLY_GHOST_INTRO_DURATION + 1.0;
    return notice;
  }

  if (req.variant === 'group_unlock') {
    const notice = buildSecondGroupIntroNotice(state, 11, 10);
    state.levelIntroInfo = notice;
    state.levelIntroTimer = GROUP_GHOST_INTRO_DURATION + 1.0;
    return notice;
  }

  if (req.variant === 'boss_intro') {
    const notice = buildBossIntroNotice(state, req.level, req.level - 1);
    state.levelIntroInfo = notice;
    state.levelIntroTimer = BOSS_INTRO_DURATION + 1.0;
    return notice;
  }

  return null;
}

/**
 * Admin-only regular ghost escape simulation: triggers a genuine non-Boss ghost miss/escape
 * so escape counters, combo reset, 3-life deduction, and Game Over can be tested deterministically.
 */
export function adminForceGhostEscape(
  state: GameState,
  rng: () => number = Math.random
): { escaped: boolean; missedCount: number; lives: number; triggeredGameOver: boolean } | null {
  if (!state.isAdminTest || state.phase !== 'playing') return null;
  let target = state.ghosts.find(
    (g) => !g.isBoss && !g.caught && !g.ambient && !g.missHandled && g.lifecycle !== 'dying'
  );
  if (!target) {
    target = spawnAdminRegularGhost(state, 'normal', rng) ?? undefined;
  }
  if (!target) return null;
  if (target.kind === 'prankster') {
    target.prankStage = 'real';
  }
  target.noMissPenalty = false;
  target.lifecycle = 'sinking';
  target.phaseTime = 0;
  target.phaseDuration = 0.35;
  const res = registerGhostMiss(state, target, false);
  return {
    escaped: res.missed,
    missedCount: state.missedCount,
    lives: state.lives,
    triggeredGameOver: res.triggeredGameOver,
  };
}

/**
 * Applies the player's authoritative permanent max-life capacity (3 + purchased +1 Can packs).
 * NEVER auto-refills or resets current lives during an active run unless `syncCurrentLives` is explicitly true.
 */
export function setPermanentMaxLives(
  state: GameState,
  targetMaxLives: number,
  options?: { readonly syncCurrentLives?: boolean }
): number {
  const clampedMax = Math.max(
    STARTING_RUN_LIVES,
    Math.min(12, Math.floor(Number(targetMaxLives) || STARTING_RUN_LIVES))
  );
  state.maxLives = clampedMax;
  if (options?.syncCurrentLives || state.phase === 'title') {
    state.lives = clampedMax;
  } else if (state.lives > clampedMax) {
    state.lives = clampedMax;
  }
  return clampedMax;
}

/**
 * Grants current life points strictly from allowed sources (chest, ghost life drop,
 * or direct shop/revive life purchase). Respects `state.maxLives` and never overflows.
 */
export function grantCurrentLives(
  state: GameState,
  amount: number,
  _source: 'chest' | 'ghost_drop' | 'shop_purchase'
): number {
  const safeAdd = Math.max(0, Math.floor(Number(amount) || 0));
  if (safeAdd <= 0) return 0;
  const maxLivesCap = Math.max(STARTING_RUN_LIVES, state.maxLives);
  const before = Math.max(0, Math.min(maxLivesCap, Math.floor(state.lives)));
  const after = Math.min(maxLivesCap, before + safeAdd);
  const added = after - before;
  if (added > 0) {
    state.lives = after;
    state.lifeGainTick += 1;
  }
  return added;
}

export interface AutoCollectDropsSummary {
  readonly collectedGoldCoins: number;
  readonly collectedGoldDrops: number;
  readonly restoredLives: number;
  readonly clearedDrops: number;
}

/**
 * Automatically and idempotently collects all remaining active (uncollected & non-expired)
 * floor Gold & Life drops when a level (or Boss level) completes, then clears all floor drops
 * and cancels their timers cleanly. Strictly prevents duplicate grants via `state.collectedDropIds`.
 */
export function autoCollectRemainingDropsOnLevelComplete(
  state: GameState
): AutoCollectDropsSummary {
  if (!state.drops || state.drops.length === 0) {
    return {
      collectedGoldCoins: 0,
      collectedGoldDrops: 0,
      restoredLives: 0,
      clearedDrops: 0,
    };
  }

  let collectedGoldCoins = 0;
  let collectedGoldDrops = 0;
  let restoredLives = 0;
  const totalDrops = state.drops.length;
  const maxLivesCap = Math.max(STARTING_RUN_LIVES, state.maxLives);

  for (let i = 0; i < state.drops.length; i++) {
    const drop = state.drops[i];
    if (
      drop.collected ||
      drop.age >= drop.maxLife ||
      state.collectedDropIds.has(drop.id)
    ) {
      continue;
    }

    drop.collected = true;
    drop.collectAnim = 1;
    state.collectedDropIds.add(drop.id);

    if (drop.kind === 'gold') {
      collectGoldDropAtomically(state, drop, true);
      collectedGoldCoins += drop.amount;
      collectedGoldDrops += 1;
    } else if (drop.kind === 'life') {
      if (state.lives < maxLivesCap) {
        state.lives = Math.min(maxLivesCap, state.lives + 1);
        state.lifeGainTick += 1;
        restoredLives += 1;
        emitRipple(state, drop.x, drop.y, 12, 56, 0.44, '#FB7185', 'pop');
        emitFloatingText(state, drop.x, Math.max(76, drop.y - 24), '+1 CAN!', '#FDA4AF');
      }
    }
  }

  // Clear all floor drops & retire any remaining drop timers cleanly
  state.drops = [];

  return {
    collectedGoldCoins,
    collectedGoldDrops,
    restoredLives,
    clearedDrops: totalDrops,
  };
}

/**
 * Admin-only life state helper: sets active lives cleanly up to current `state.maxLives`.
 */
export function adminSetLives(state: GameState, targetLives: number): boolean {
  if (!state.isAdminTest) return false;
  const maxLivesCap = Math.max(STARTING_RUN_LIVES, state.maxLives);
  const clamped = Math.max(1, Math.min(maxLivesCap, Math.floor(targetLives)));
  state.lives = clamped;
  return true;
}

/**
 * Admin-only life drop spawner: drops a clickable heart item on the swamp surface
 * so the 3-heart pickup rule can be verified visually and interactively.
 */
export function adminSpawnLifeDrop(
  state: GameState,
  rng: () => number = Math.random
): SwampDropItem | null {
  if (!state.isAdminTest || state.phase !== 'playing') return null;
  const horizonY = state.height * state.swampHorizonRatio;
  const dropX = state.width * (0.38 + rng() * 0.24);
  const dropY = Math.min(state.height - 96, horizonY + (state.height - horizonY) * 0.42);
  return spawnDropItem(state, 'life', dropX, dropY, 1, 0);
}

export function reviveFromGameOver(
  state: GameState,
  mode: 'ad' | 'extra_life' = 'ad',
  consumeRunLife = false
): boolean {
  if (state.phase !== 'gameover' || state.gameOverReason === 'completed') {
    return false;
  }
  if (mode === 'ad' && state.reviveUsedInSession) {
    return false;
  }
  if (mode === 'extra_life' && consumeRunLife) {
    if (state.runLivesCollected <= 0) {
      return false;
    }
    state.runLivesCollected -= 1;
  }

  if (mode === 'ad') {
    state.reviveUsedInSession = true;
  }
  state.reviveCount += 1;
  state.lives = Math.max(1, Math.min(state.maxLives, state.lives > 0 ? state.lives : 1));
  state.missedCount = 0;
  state.gameOverReason = null;
  state.summary = null;
  state.awaitingLevelCompleteModal = false;
  state.phase = 'playing';

  // If the round ended on timer expiry, grant a fresh level timer window;
  // if it ended on escaped ghost limit, preserve remaining time (minimum 12s grace).
  const cfg = getLevelConfig(state.level, state.difficulty);
  const fullDuration = isBossLevel(state.level)
    ? getBossConfig(state.level).timeLimitSeconds
    : cfg.timeLimitSeconds;
  state.timeRemaining =
    state.timeRemaining > 0.5 ? Math.max(12, state.timeRemaining) : fullDuration;

  // Clear hazards safely and give a brief calm beat before spawning resumes
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  state.drops = [];
  state.spawnCooldown = 0.65;
  state.hitstopTimer = 0;
  state.shakeTrauma = 0;

  const horizonY = state.height * state.swampHorizonRatio;
  const centerX = state.width * 0.5;
  const surfaceY = Math.min(state.height - 60, horizonY + 80);
  emitRipple(state, centerX, surfaceY, 18, 120, 0.72, '#FB7185', 'water');
  emitFloatingText(state, centerX, Math.max(96, horizonY - 22), '+1 CAN · DEVAM!', '#FDA4AF');
  return true;
}

/**
 * Advances cleanly to the next endless level while preserving the player's score,
 * starting a brief non-punitive transition banner and letting remaining living ghosts sink away.
 */
function advanceToNextLevel(state: GameState, carryXp = 0): number {
  const completedLevel = state.level;
  // Auto-collect all remaining active floor gold & life drops strictly once BEFORE finalizing level stats
  autoCollectRemainingDropsOnLevelComplete(state);
  if (!isBossLevel(completedLevel)) {
    state.lastCompletedLevelStats = {
      completionId: buildUniqueCompletionId(state, 'L', completedLevel),
      difficulty: state.difficulty,
      level: completedLevel,
      score: state.levelScore,
      coins: state.levelEarnedCoins,
      xp: state.levelEarnedXp,
      escapedCount: state.levelEscapedCount,
      escapeLimit: getMaxEscapedGhosts(state.difficulty),
      livesRemaining: state.lives,
      isBoss: false,
      rewardPoints: 0,
    };
  }
  const activeMaxLevel = getActiveMaxLevel(state.isAdminTest);
  let targetLevel = Math.min(activeMaxLevel, completedLevel + 1);
  let remainingCarry = Math.max(0, Math.floor(carryXp));

  // Safely carry overflow EXP across consecutive regular levels while ALWAYS stopping
  // at Boss milestone levels (10, 20, 30, 40, 50) and the active level cap (20 regular / 50 admin).
  while (
    !isBossLevel(targetLevel) &&
    targetLevel < activeMaxLevel &&
    remainingCarry >= getLevelRequiredXp(targetLevel, state.difficulty)
  ) {
    remainingCarry -= getLevelRequiredXp(targetLevel, state.difficulty);
    targetLevel += 1;
  }

  const nextCfg = getLevelConfig(targetLevel, state.difficulty);
  const nextTargetScore = getNextLevelTargetScore(state.score, nextCfg.level, state.difficulty);
  const nextDuration = isBossLevel(nextCfg.level)
    ? getBossConfig(nextCfg.level).timeLimitSeconds
    : nextCfg.timeLimitSeconds;
  state.level = nextCfg.level;
  state.levelPlayElapsedSec = 0;
  state.levelCaught = 0;
  state.levelXp = remainingCarry;
  state.levelRequiredXp = nextCfg.requiredXp;
  state.levelScore = 0;
  state.levelEarnedCoins = 0;
  state.levelEarnedXp = 0;
  state.levelEscapedCount = 0;
  state.levelStartScore = state.score;
  state.levelRequiredPoints = nextCfg.requiredPoints;
  state.levelTarget = nextTargetScore;
  state.levelDuration = nextDuration;
  state.timeRemaining = nextDuration;
  state.bossDefeatTimer = 0;
  state.bossDefeatInfo = null;
  resetHelperCompanionForLevel(state.helperCompanion, state.difficulty);
  state.abilities = createInitialAbilityRuntimeState();
  state.itemIntroSurgeActive = false;
  state.activeItemDemo = null;
  state.levelCompleteRetreatTimer = 0;
  state.levelPrepTimer = 0;
  state.levelTransitionTimer = LEVEL_TRANSITION_DURATION;
  state.levelTransitionInfo = {
    completedLevel,
    level: nextCfg.level,
    targetScore: nextTargetScore,
    requiredPoints: nextCfg.requiredPoints,
    requiredXp: nextCfg.requiredXp,
    tierTitle: nextCfg.tierTitle,
    unlockNotice: nextCfg.unlockNotice,
  };
  scheduleLevelEntryIntro(state, nextCfg.level, completedLevel);
  state.spawnCooldown = 0.2;

  // Subtle short ripple wave across the swamp surface during the level transition
  const waveDepthY = Math.min(
    state.height - 28,
    state.height * state.swampHorizonRatio + Math.max(24, (state.height * (1 - state.swampHorizonRatio)) * 0.22)
  );
  const rippleAnchorX = [0.24, 0.5, 0.76];
  for (let r = 0; r < rippleAnchorX.length; r++) {
    const rx = state.width * rippleAnchorX[r];
    const liveHorizon = sampleSwampMeshHorizonY(state.swampMesh, rx);
    const ry = Math.max(waveDepthY, liveHorizon + 18);
    emitRipple(
      state,
      rx,
      ry,
      14,
      Math.min(115, state.width * 0.14),
      0.72 + r * 0.08,
      r === 1 ? PALETTE.cream : PALETTE.light,
      'water'
    );
  }
  emitSwampDispersionPulse(
    state.swampMesh,
    state.width * 0.5,
    waveDepthY,
    0.85,
    0.42,
    0.65
  );

  // Gracefully sink any other non-dying ghosts so the swamp resets cleanly for the new level
  // without ever firing a miss penalty or breaking active combo
  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (g.lifecycle === 'dying') continue;
    g.noMissPenalty = true;
    if (g.lifecycle === 'bubbling') {
      g.emergeProgress = 0;
      g.lifecycle = 'sinking';
      g.phaseTime = 0.24;
      g.phaseDuration = 0.25;
    } else if (g.lifecycle !== 'sinking') {
      g.lifecycle = 'sinking';
      g.phaseTime = 0;
      g.phaseDuration = 0.32;
    }
  }

  return nextCfg.level;
}

/**
 * Initiates the 2-second Level-End Ghost Retreat animation right before LevelCompleteModal opens.
 * - Locks gameplay inputs & stops all ghost spawns for `durationSec` (default 2.0s).
 * - Smoothly retreats/sinks every living ghost from its exact current position/emergeProgress.
 * - Retreating ghosts grant 0 XP/gold/rewards and NEVER increment missedCount.
 * - Clears any leftover ghosts cleanly when the retreat window completes.
 */
export function enterLevelCompleteRetreat(
  state: GameState,
  durationSec = 2.0
): void {
  const safeDuration = Math.max(0.25, durationSec);
  state.awaitingLevelCompleteModal = true;
  state.levelCompleteRetreatTimer = safeDuration;
  state.levelTransitionTimer = 0;
  state.levelTransitionInfo = null;
  state.itemIntroSurgeActive = false;
  state.activeItemDemo = null;

  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (g.lifecycle === 'dying') continue;
    g.noMissPenalty = true;
    g.helperFreezeTimer = 0;
    g.helperSlowTimer = 0;
    g.helperStunTimer = 0;
    if (g.movementMode === 'approach' && g.approach && !g.isBoss) {
      g.approach.approachStage = 'retreating';
      g.approach.retreatTimer = 0;
      g.approach.retreatDuration = Math.max(0.65, Math.min(1.45, safeDuration * 0.72));
      if (g.lifecycle === 'bubbling') {
        g.emergeProgress = 0.08;
      }
      g.lifecycle = 'rising';
    } else {
      g.retreatStartEmerge = Math.max(0.05, g.emergeProgress);
      g.lifecycle = 'sinking';
      g.phaseTime = 0;
      g.phaseDuration = Math.max(0.55, Math.min(1.35, safeDuration * 0.68));
    }
  }
}

function computeNextSpawnDelay(
  cfg: ReturnType<typeof getLevelConfig>,
  rng: () => number
): number {
  const span = Math.max(0.05, cfg.spawnIntervalMax - cfg.spawnIntervalMin);
  return cfg.spawnIntervalMin + rng() * span;
}

function emitParticle(
  state: GameState,
  x: number,
  y: number,
  vx: number,
  vy: number,
  radius: number,
  maxLife: number,
  gravity: number,
  color: string,
  kind: Particle['kind'],
  extra?: { rotation?: number; spin?: number; targetX?: number; targetY?: number }
): void {
  const p = state.particles[state.particleCursor];
  state.particleCursor = (state.particleCursor + 1) % state.particles.length;
  p.active = true;
  p.x = x;
  p.y = y;
  p.vx = vx;
  p.vy = vy;
  p.radius = radius;
  p.life = 0;
  p.maxLife = maxLife;
  p.gravity = gravity;
  p.color = color;
  p.kind = kind;
  p.rotation = extra?.rotation ?? 0;
  p.spin = extra?.spin ?? 0;
  p.targetX = extra?.targetX;
  p.targetY = extra?.targetY;
}

function emitScholarPageBurst(state: GameState, x: number, y: number, scale: number): void {
  const count = 8;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 - Math.PI * 0.5;
    const speed = (65 + (i % 3) * 28) * scale;
    emitParticle(
      state,
      x + Math.cos(angle) * 10 * scale,
      y - 8 * scale,
      Math.cos(angle) * speed,
      -55 - (i % 4) * 24 * scale,
      (6.5 + (i % 3) * 1.4) * scale,
      0.78 + (i % 3) * 0.14,
      78 * scale,
      i % 2 === 0 ? PALETTE.cream : PALETTE.light,
      'page',
      {
        rotation: (i * 0.8) % (Math.PI * 2),
        spin: (i % 2 === 0 ? 1 : -1) * (2.6 + (i % 3) * 1.1),
      }
    );
  }
}

function emitFieryFlameBurst(state: GameState, x: number, y: number, scale: number): void {
  const flameColors = ['#F97316', '#FB923C', '#FDE047'];
  const count = 12;
  for (let i = 0; i < count; i++) {
    const spread = ((i / (count - 1)) - 0.5) * 2.2;
    emitParticle(
      state,
      x + spread * 18 * scale,
      y - 16 * scale,
      spread * 74 * scale,
      (-110 - (i % 4) * 32) * scale,
      (5.0 + (i % 3) * 2.1) * scale,
      0.44 + (i % 3) * 0.09,
      -95 * scale,
      flameColors[i % flameColors.length],
      'flame',
      { rotation: spread * 0.4, spin: 0 }
    );
  }
}

function emitWealthyCoinShower(
  state: GameState,
  x: number,
  y: number,
  scale: number,
  coinCount: number
): void {
  const targetX = Math.max(80, state.width - 78);
  const targetY = 30;
  for (let i = 0; i < coinCount; i++) {
    const spread = (i / Math.max(1, coinCount - 1) - 0.5) * 2.1;
    emitParticle(
      state,
      x + spread * 14 * scale,
      y - 6 * scale,
      spread * 115 * scale,
      (-125 - (i % 3) * 34) * scale,
      Math.max(5.5, 6.8 * scale),
      0.86 + (i % 4) * 0.08,
      260 * scale,
      '#FACC15',
      'coin',
      {
        rotation: i * 0.6,
        spin: 8.5,
        targetX,
        targetY,
      }
    );
  }
}

function emitRipple(
  state: GameState,
  x: number,
  y: number,
  startRadiusX: number,
  maxRadiusX: number,
  maxLife: number,
  color: string,
  shape: Ripple['shape'] = 'water'
): void {
  const r = state.ripples[state.rippleCursor];
  state.rippleCursor = (state.rippleCursor + 1) % state.ripples.length;
  r.active = true;
  r.x = x;
  r.y = y;
  r.radiusX = startRadiusX;
  r.radiusY = shape === 'pop' ? startRadiusX : startRadiusX * 0.34;
  r.maxRadiusX = maxRadiusX;
  r.life = 0;
  r.maxLife = maxLife;
  r.color = color;
  r.shape = shape;
}

function emitFloatingText(
  state: GameState,
  x: number,
  y: number,
  text: string,
  color: string
): void {
  const ft = state.floatingTexts[state.floatingTextCursor];
  state.floatingTextCursor = (state.floatingTextCursor + 1) % state.floatingTexts.length;
  const safeMarginX = Math.min(68, state.width * 0.22);
  const minHudSafeY = state.height > state.width || state.width < 640 ? 136 : 116;
  const clampedX = Math.max(safeMarginX, Math.min(state.width - safeMarginX, x));
  let clampedY = Math.max(minHudSafeY, Math.min(state.height - 36, y));

  // Gently stagger simultaneous nearby floating popups vertically so they never collide/overlap
  for (let pass = 0; pass < 3; pass++) {
    let collided = false;
    for (let i = 0; i < state.floatingTexts.length; i++) {
      const other = state.floatingTexts[i];
      if (!other.active || other === ft || other.life > 0.36) continue;
      if (Math.abs(other.x - clampedX) < 76 && Math.abs(other.y - clampedY) < 26) {
        clampedY = Math.min(state.height - 36, Math.max(minHudSafeY, other.y + 28));
        collided = true;
      }
    }
    if (!collided) break;
  }

  ft.active = true;
  ft.x = clampedX;
  ft.y = clampedY;
  ft.vy = -56;
  ft.text = text;
  ft.life = 0;
  ft.maxLife = 0.76;
  ft.color = color;
}

function emitWaterSplash(
  state: GameState,
  x: number,
  y: number,
  scale: number,
  count: number,
  color: string,
  kind: Particle['kind']
): void {
  for (let i = 0; i < count; i++) {
    const spread = (i / Math.max(1, count - 1) - 0.5) * Math.PI * 0.96;
    const speed = (78 + (i % 4) * 38) * scale;
    const vx = Math.sin(spread) * speed * 1.22;
    const vy = -Math.cos(spread) * speed * 1.12 - 34 * scale;
    emitParticle(
      state,
      x + Math.sin(i * 2.1) * 16 * scale,
      y,
      vx,
      vy,
      (2.6 + (i % 3) * 1.45) * scale,
      0.38 + (i % 4) * 0.09,
      300 * scale,
      color,
      kind
    );
  }
}

/**
 * Spawns a small ambient swamp bubble at a random point across the lower swamp surface.
 */
export function spawnAmbientBubble(
  state: GameState,
  rng: () => number = Math.random
): SwampBubble | null {
  const horizonY = state.height * state.swampHorizonRatio;
  const swampDepth = Math.max(60, state.height - horizonY);
  const bx = state.width * (0.07 + rng() * 0.86);
  const by = horizonY + swampDepth * (0.1 + rng() * 0.82);

  const b = state.ambientBubbles[state.ambientBubbleCursor];
  state.ambientBubbleCursor =
    (state.ambientBubbleCursor + 1) % state.ambientBubbles.length;

  const depthFactor = 0.7 + ((by - horizonY) / swampDepth) * 0.65;
  b.active = true;
  b.x = bx;
  b.y = by;
  b.radius = 1.4 * depthFactor;
  b.maxRadius = (4.2 + rng() * 4.5) * depthFactor;
  b.life = 0;
  b.maxLife = 1.05 + rng() * 1.15;
  b.popped = false;
  return b;
}

/**
 * Radial pop explosion tailored to each character's unique death animation style,
 * strictly constrained to the 6 reference colors.
 */
function emitGhostBurstExplosion(
  state: GameState,
  x: number,
  y: number,
  scale: number,
  kind: GhostKind
): void {
  const def = getCharacterDefinition(kind);
  const theme = def.theme;
  // Keep burst mist calm and harmonious within the 8-color flat matte palette
  const mistColors = theme.burstColors.filter((c) => c !== PALETTE.accent);
  const colors = mistColors.length > 0 ? mistColors : [PALETTE.swampSurface, PALETTE.light, PALETTE.cream];

  const isFat = kind === 'fat';
  const isRare = kind === 'rare';
  const count = isRare ? 16 : isFat ? 15 : 12;

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.16;
    const speedBase = isRare ? 76 : isFat ? 68 : 62;
    const speed = (speedBase + (i % 4) * 26) * scale;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed * 0.85 - (isRare ? 24 : 16) * scale;
    const color = colors[i % colors.length];
    const sizeBoost = isFat ? 1.15 : isRare ? 1.08 : kind === 'small' ? 0.82 : 0.95;

    emitParticle(
      state,
      x + Math.cos(angle) * 5 * scale,
      y + Math.sin(angle) * 5 * scale,
      vx,
      vy,
      (2.4 + (i % 3) * 1.1) * scale * sizeBoost,
      0.34 + (i % 3) * 0.08,
      (isRare ? 130 : isFat ? 210 : 175) * scale,
      color,
      'burst'
    );
  }
}

export function getActiveBoss(state: GameState): GhostEntity | null {
  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (g.isBoss && g.boss) return g;
  }
  return null;
}

export function isBossEncounterActive(state: GameState): boolean {
  if (state.bossDefeatTimer > 0) return true;
  for (let i = 0; i < state.ghosts.length; i++) {
    if (state.ghosts[i].isBoss) return true;
  }
  return false;
}

/**
 * Spawns the Swamp King Boss (crowned Rare Ghost archetype) in a distant swamp pocket
 * so it emerges small near the horizon and approaches steadily toward the player.
 */
export function spawnBossForLevel(
  state: GameState,
  rng: () => number = Math.random
): GhostEntity {
  const bossLevel = isBossLevel(state.level) ? state.level : Math.max(10, state.level);
  const cfg = getBossConfig(bossLevel);
  const { boss, initialProjection } = createBossMotionState(
    bossLevel,
    state.width,
    state.height,
    rng,
    state.difficulty
  );

  const spawnId = state.nextSpawnId++;
  const bossSpawn: SpawnPoint = {
    id: spawnId,
    nx: initialProjection.screenX / Math.max(1, state.width),
    ny: initialProjection.screenY / Math.max(1, state.height),
    x: initialProjection.screenX,
    y: initialProjection.screenY,
    row: 0,
    scale: initialProjection.worldScale,
    poolRadiusX: Math.round(68 * initialProjection.worldScale),
    poolRadiusY: Math.round(22 * initialProjection.worldScale),
    decorSeed: rng() * 10,
  };

  state.spawnPoints.push(bossSpawn);
  state.poolSurfaces.push({
    spawnId,
    tremor: 0,
    parting: 0,
    emergeProgress: 0,
    splashImpulse: 0,
    splashAge: 0,
    isApproaching: true,
  });

  const ghost: GhostEntity = {
    id: state.nextGhostId++,
    spawnId,
    kind: cfg.kind,
    movementMode: 'approach',
    approach: {
      progress: 0,
      duration: cfg.approachDuration,
      lane: boss.lane,
      startDepthJitter: 0.1,
      swayFreq: boss.swayFreq,
      swayPhase: boss.swayPhase,
      perspectiveScale: initialProjection.perspectiveScale,
      screenX: initialProjection.screenX,
      screenY: initialProjection.screenY,
      wakeStrength: 0.36,
      depthCurve: initialProjection.depthCurve,
      depthProminence: initialProjection.depthProminence,
      apparentSpeed: 0.2,
      originX: initialProjection.screenX,
      originY: initialProjection.screenY,
    },
    isBoss: true,
    boss,
    lifecycle: 'rising',
    phaseTime: 0,
    phaseDuration: 2.02,
    age: 0,
    emergeProgress: 0,
    scaleX: 0.96,
    scaleY: 1.04,
    tilt: initialProjection.swayTilt * 0.2,
    offsetX: 0,
    offsetY: 0,
    opacity: 1,
    hitFlash: 0,
    caught: false,
    deathStartEmerge: 1,
    burstTriggered: false,
    splashdownTriggered: false,
    jellyAmp: 0,
    jellyPhase: 0,
    hp: cfg.maxHp,
    maxHp: cfg.maxHp,
    hitRecoilTimer: 0,
    points: cfg.baseRewardPoints,
    speedMultiplier: 1,
    wobbleSeed: rng() * Math.PI * 2,
    mirrored: pickBalancedGhostMirrored(state.facingBalancer, rng),
    ambient: false,
  };

  state.ghosts.push(ghost);
  // Dramatic Boss swamp entrance: twin expanding ripples, swamp surface dispersion pulse & subtle tremor
  state.shakeTrauma = Math.max(state.shakeTrauma, 0.24);
  emitSwampDispersionPulse(
    state.swampMesh,
    bossSpawn.x,
    bossSpawn.y,
    Math.max(0.85, bossSpawn.scale * 1.18),
    0.92,
    0.88
  );
  emitRipple(
    state,
    bossSpawn.x,
    bossSpawn.y,
    Math.max(10, 14 * bossSpawn.scale),
    Math.max(48, 76 * bossSpawn.scale),
    1.12,
    PALETTE.cream,
    'water'
  );
  emitRipple(
    state,
    bossSpawn.x,
    bossSpawn.y,
    Math.max(6, 9 * bossSpawn.scale),
    Math.max(32, 52 * bossSpawn.scale),
    0.86,
    PALETTE.light,
    'water'
  );
  return ghost;
}

/** All non-Boss ghost species requiring 2, 3, or 4 successful taps in regular gameplay. */
export const MULTI_TAP_GHOST_KINDS: readonly GhostKind[] = [
  'tall',
  'fat',
  'scary',
  'fiery',
  'rare',
  'giant',
  'angry_boss',
  'poison_balloon',
];

/**
 * Returns true if the given non-Boss ghost species (or special encounter) requires 2, 3, or 4 taps.
 */
export function isMultiTapGhostKind(
  kind: GhostKind,
  encounterCategory: GhostEncounterCategory = 'standard'
): boolean {
  if (encounterCategory === 'rare_special') return true;
  const def = getCharacterDefinition(kind);
  return def.requiredHits >= 2 && def.requiredHits <= 4;
}

/**
 * Returns the maximum number of simultaneous non-Boss multi-tap ghosts (2, 3, or 4 taps)
 * allowed on screen for the selected difficulty & level:
 * - Bebek (very_easy): strictly at most 1
 * - Çocuk (easy):      strictly at most 2 (never 3)
 * - Ergen (normal):    strictly at most 3 (never 4)
 * - Yetişkin (hard) & Usta (master): existing spawn balance strictly preserved untouched
 */
export function getMaxConcurrentMultiTapGhosts(
  difficulty: DifficultyId,
  level: number
): number {
  const safeDiff = resolveDifficultyId(difficulty);
  if (safeDiff === 'very_easy') return 1;
  if (safeDiff === 'easy') return 2;
  if (safeDiff === 'normal') return 3;
  return level <= 5 ? 1 : level <= 16 ? 2 : 3;
}

/**
 * Ensures that when multi-tap ghosts are capped, EVERY multi-tap species stays excluded
 * AND at least one unlocked 1-tap ghost remains eligible so `pickCharacterForLevel`
 * can never fall back to a multi-tap species (e.g., Level 12–13 where `scary` precedes `scholar`).
 */
function sanitizeExcludedForMultiTapCap(
  excluded: readonly GhostKind[],
  unlocked: readonly CharacterDefinition[],
  multiTapCapped: boolean,
  canSpawnApproacher: boolean
): GhostKind[] {
  if (!multiTapCapped) {
    return [...excluded];
  }
  const result = new Set<GhostKind>(excluded);
  for (const multiKind of MULTI_TAP_GHOST_KINDS) {
    result.add(multiKind);
  }
  const eligibleOneTap = unlocked.filter(
    (def) => !isMultiTapGhostKind(def.kind) && (canSpawnApproacher || def.kind !== 'approacher')
  );
  const fallbackOneTap =
    eligibleOneTap.length > 0
      ? eligibleOneTap
      : unlocked.filter((def) => !isMultiTapGhostKind(def.kind));

  const hasUnexcludedOneTap = fallbackOneTap.some((def) => !result.has(def.kind));
  if (!hasUnexcludedOneTap && fallbackOneTap.length > 0) {
    for (const def of fallbackOneTap) {
      result.delete(def.kind);
    }
  }
  return Array.from(result);
}

export function spawnRandomGhost(
  state: GameState,
  rng: () => number = Math.random,
  ambient = false,
  forcedKind?: GhostKind,
  forcedMode?: GhostMovementMode,
  spawnOptions?: {
    forcedNx?: number;
    speedOverride?: number;
    encounterCategoryOverride?: GhostEncounterCategory;
  }
): GhostEntity | null {
  // Swamp Monster is strictly exclusive to the Level 50 Final Boss encounter
  if (forcedKind === 'swamp_monster') {
    return null;
  }

  const weightOptions = getWeightOptions(state);
  const cfg = getLevelConfig(state.level, state.difficulty, undefined, weightOptions);

  const activeApproachers = state.ghosts.filter(
    (g) => g.movementMode === 'approach' && g.lifecycle !== 'dying'
  ).length;
  const activeFastGhosts = state.ghosts.filter(
    (g) => g.kind === 'approacher' && g.lifecycle !== 'dying'
  ).length;
  const hasRecentApproacher = state.ghosts.some(
    (g) => g.movementMode === 'approach' && g.lifecycle !== 'dying' && g.age < 0.85
  );
  const hasFastGhostInPool = cfg.characterWeights.approacher > 0;
  const isMidFirstGroupBand = state.level >= 5 && state.level <= 9;
  const isSecondGroupBand = state.level >= 11 && state.level <= 19;
  // Prevent multiple Fast Ghosts simultaneously in early/mid levels and stagger any approach pair
  const maxActiveFastGhosts = state.level <= 8 ? 1 : Math.min(2, cfg.maxConcurrentApproachers);
  const canSpawnApproacher =
    !ambient &&
    (hasFastGhostInPool || isSecondGroupBand) &&
    cfg.maxConcurrentApproachers > 0 &&
    activeApproachers < cfg.maxConcurrentApproachers &&
    (!hasFastGhostInPool || activeFastGhosts < maxActiveFastGhosts) &&
    !hasRecentApproacher;

  // Difficulty-aware cap: limit simultaneous multi-tap (2, 3, or 4 hit) ghosts on screen
  // (Bebek <= 1, Çocuk <= 2, Ergen <= 3; Yetişkin & Usta preserve existing spawn balance untouched)
  const activeMultiTapGhosts = state.ghosts.filter(
    (g) => !g.isBoss && g.lifecycle !== 'dying' && g.maxHp >= 2 && g.maxHp <= 4
  ).length;
  const maxConcurrentMultiTap = getMaxConcurrentMultiTapGhosts(state.difficulty, state.level);
  const multiTapCapped = !ambient && !forcedKind && activeMultiTapGhosts >= maxConcurrentMultiTap;

  let kind: GhostKind;
  let encounterCategory: GhostEncounterCategory =
    spawnOptions?.encounterCategoryOverride ?? 'standard';
  let forceApproachFromMix = false;
  const repeatExclude: GhostKind[] = [];
  const unlockedAtLevel = defaultCharacterManager.getUnlockedCharacters(
    state.level,
    weightOptions
  );
  const unlockedAtLevelCount = unlockedAtLevel.length;
  if (
    !ambient &&
    unlockedAtLevelCount >= 2 &&
    state.lastSpawnedKind &&
    ((state.level >= 11 && isNewGhostKind(state.lastSpawnedKind)) || isMidFirstGroupBand)
  ) {
    repeatExclude.push(state.lastSpawnedKind);
  }
  if (multiTapCapped) {
    for (const highDurabilityKind of MULTI_TAP_GHOST_KINDS) {
      if (!repeatExclude.includes(highDurabilityKind)) {
        repeatExclude.push(highDurabilityKind);
      }
    }
  }
  // Balanced mix guards for Level 5–9 (First Group full roster) and Level 11–19 (Second Group):
  // - Level 1–4 remains 100% untouched.
  // - Prevent any single species from crowding the screen with 2+ active copies when 3+ species are unlocked.
  if (!ambient && !forcedKind && (isMidFirstGroupBand || isSecondGroupBand) && unlockedAtLevelCount >= 2) {
    if (isSecondGroupBand) {
      const activePranksters = state.ghosts.filter(
        (g) => !g.isBoss && g.kind === 'prankster' && g.lifecycle !== 'dying'
      ).length;
      const maxActivePranksters = state.level <= 16 ? 1 : 2;
      if (activePranksters >= maxActivePranksters && !repeatExclude.includes('prankster')) {
        repeatExclude.push('prankster');
      }
    }
    if (unlockedAtLevelCount >= 3) {
      const liveCounts = new Map<GhostKind, number>();
      for (let i = 0; i < state.ghosts.length; i++) {
        const g = state.ghosts[i];
        if (!g.isBoss && g.lifecycle !== 'dying') {
          liveCounts.set(g.kind, (liveCounts.get(g.kind) ?? 0) + 1);
        }
      }
      for (const def of unlockedAtLevel) {
        if (
          (liveCounts.get(def.kind) ?? 0) >= 2 &&
          !repeatExclude.includes(def.kind) &&
          repeatExclude.length < unlockedAtLevelCount - 1
        ) {
          repeatExclude.push(def.kind);
        }
      }
    }
  }

  // Enforce strict 5-level milestone unlock, Boss-defeat, non-Boss-level, active-singleton,
  // and non-consecutive rules for returnable Boss ghosts (never inside isolated Level 11–19 pool)
  for (const rareKind of REGULAR_DEFEATED_BOSS_KINDS) {
    const rareCfg = REGULAR_DEFEATED_BOSS_CONFIGS[rareKind];
    const hasActiveSame = state.ghosts.some(
      (g) => !g.isBoss && g.kind === rareKind && g.lifecycle !== 'dying'
    );
    const unlockedAndDefeated =
      !ambient &&
      !(state.level >= 11 && state.level <= 19) &&
      !isBossLevel(state.level) &&
      rareCfg.enabled &&
      state.level >= rareCfg.unlockLevel &&
      Boolean(weightOptions.defeatedBosses[rareKind]);
    const blockedConsecutive =
      state.lastSpawnedKind === rareKind ||
      (rareKind === 'giant' && state.devGhostCooldownSpawns > 0) ||
      hasActiveSame ||
      multiTapCapped;
    if ((!unlockedAndDefeated || blockedConsecutive) && !repeatExclude.includes(rareKind)) {
      repeatExclude.push(rareKind);
    }
  }

  // Distinct Special 4-Tap Rare Ghost Encounter:
  // - Strictly excluded from Level 1–10 and isolated Level 11–19 Second Group pool (only L21+ non-Boss)
  const hasActiveSpecialRare = state.ghosts.some(
    (g) => !g.isBoss && g.encounterCategory === 'rare_special' && g.lifecycle !== 'dying'
  );
  const canRollSpecialRare =
    !forcedKind &&
    !ambient &&
    forcedMode !== 'approach' &&
    !isBossLevel(state.level) &&
    state.level >= Math.max(21, SPECIAL_RARE_UNLOCK_LEVEL) &&
    state.specialRareCooldownSpawns <= 0 &&
    !hasActiveSpecialRare &&
    !multiTapCapped;

  if (forcedKind) {
    kind = forcedKind;
    if (!spawnOptions?.encounterCategoryOverride) {
      encounterCategory =
        !ambient && isReturnableDefeatedBossKind(kind) ? 'defeated_boss' : 'standard';
    }
  } else if (ambient) {
    kind = 'normal';
    encounterCategory = 'standard';
  } else if (canRollSpecialRare && rng() < SPECIAL_RARE_SPAWN_CHANCE) {
    kind = 'rare';
    encounterCategory = 'rare_special';
  } else if (forcedMode === 'approach') {
    const excluded = sanitizeExcludedForMultiTapCap(
      ['approacher', 'prankster', ...repeatExclude],
      unlockedAtLevel,
      multiTapCapped,
      canSpawnApproacher
    );
    kind =
      hasFastGhostInPool && rng() < 0.62
        ? 'approacher'
        : pickGhostKindForLevel(cfg, rng, undefined, excluded, weightOptions);
    encounterCategory = isReturnableDefeatedBossKind(kind) ? 'defeated_boss' : 'standard';
  } else if (forcedMode === 'emerge') {
    const excluded = sanitizeExcludedForMultiTapCap(
      ['approacher', ...repeatExclude],
      unlockedAtLevel,
      multiTapCapped,
      false
    );
    kind = pickGhostKindForLevel(cfg, rng, undefined, excluded, weightOptions);
    encounterCategory = isReturnableDefeatedBossKind(kind) ? 'defeated_boss' : 'standard';
  } else if (isMidFirstGroupBand) {
    // Level 5–9: pick species first from balanced 5-ghost weights so Fast Ghost (approacher)
    // NEVER gets double-boosted above Normal/Small/Tall/Fat; then optionally allow non-approacher
    // species to use back-to-front depth motion without inflating approacher frequency.
    const rawExcluded: GhostKind[] = [...repeatExclude];
    if (!canSpawnApproacher && !rawExcluded.includes('approacher')) {
      rawExcluded.push('approacher');
    }
    const excluded = sanitizeExcludedForMultiTapCap(
      rawExcluded,
      unlockedAtLevel,
      multiTapCapped,
      canSpawnApproacher
    );
    kind = pickGhostKindForLevel(
      cfg,
      rng,
      undefined,
      excluded.length > 0 ? excluded : undefined,
      weightOptions
    );
    encounterCategory = 'standard';
    if (
      canSpawnApproacher &&
      kind !== 'approacher' &&
      rng() < cfg.approachChance * 0.45
    ) {
      forceApproachFromMix = true;
    }
  } else if (isSecondGroupBand) {
    // Level 11–19: pick species first from balanced Second Group weights (so Prankster is never starved),
    // then roll the shared back-to-front depth approach dynamic cleanly for eligible species
    const excluded = sanitizeExcludedForMultiTapCap(
      ['approacher', ...repeatExclude],
      unlockedAtLevel,
      multiTapCapped,
      false
    );
    kind = pickGhostKindForLevel(
      cfg,
      rng,
      undefined,
      excluded,
      weightOptions
    );
    encounterCategory = 'standard';
    if (canSpawnApproacher && kind !== 'prankster' && rng() < cfg.approachChance) {
      forceApproachFromMix = true;
    }
  } else if (
    canSpawnApproacher &&
    !(state.level === 1 && state.caughtCount === 0 && state.ghosts.length === 0) &&
    rng() < cfg.approachChance
  ) {
    // Level 3–10 & 21+: Mix signature Yaklaşan Hayalet (~60%) with other unlocked ghost species (~40%)
    forceApproachFromMix = true;
    const excluded = sanitizeExcludedForMultiTapCap(
      ['approacher', 'prankster', ...repeatExclude],
      unlockedAtLevel,
      multiTapCapped,
      canSpawnApproacher
    );
    kind =
      rng() < 0.6
        ? 'approacher'
        : pickGhostKindForLevel(cfg, rng, undefined, excluded, weightOptions);
    encounterCategory = isReturnableDefeatedBossKind(kind) ? 'defeated_boss' : 'standard';
  } else {
    const rawExcluded: GhostKind[] = [];
    if (!canSpawnApproacher) rawExcluded.push('approacher');
    if (repeatExclude.length > 0) rawExcluded.push(...repeatExclude);
    const excluded = sanitizeExcludedForMultiTapCap(
      rawExcluded,
      unlockedAtLevel,
      multiTapCapped,
      canSpawnApproacher
    );
    kind = pickGhostKindForLevel(
      cfg,
      rng,
      undefined,
      excluded.length > 0 ? excluded : undefined,
      weightOptions
    );
    encounterCategory = isReturnableDefeatedBossKind(kind) ? 'defeated_boss' : 'standard';
  }

  if (!ambient) {
    state.lastSpawnedKind = kind;
    if (encounterCategory === 'rare_special') {
      // Strictly prevent consecutive Special Rare Ghost spawns
      state.specialRareCooldownSpawns = 2;
    } else if (state.specialRareCooldownSpawns > 0) {
      state.specialRareCooldownSpawns = Math.max(0, state.specialRareCooldownSpawns - 1);
    }
    if (encounterCategory === 'defeated_boss' && isReturnableDefeatedBossKind(kind)) {
      state.lastRareBossKind = kind;
    }
    if (kind === 'giant') {
      // Strictly prevents consecutive regular Dev Ghost spawns without distorting the 5% probability
      state.devGhostCooldownSpawns = 1;
    } else if (state.devGhostCooldownSpawns > 0) {
      state.devGhostCooldownSpawns = Math.max(0, state.devGhostCooldownSpawns - 1);
    }
  }

  const def = getCharacterDefinition(kind);
  // Resolve exact durability & base points cleanly per encounter category:
  // - rare_special (L15+): exact 4 successful taps
  // - defeated_boss (L15/25/35/45+): dedicated regular Boss encounter durability (2/4/3/3)
  // - standard: CHARACTER_REGISTRY[kind].requiredHits (normal 1, small 1, approacher 1, tall 2, fat 3, etc.)
  const resolvedRequiredHits =
    encounterCategory === 'rare_special'
      ? SPECIAL_RARE_REQUIRED_HITS
      : encounterCategory === 'defeated_boss' && isDefeatedBossKind(kind)
      ? REGULAR_DEFEATED_BOSS_CONFIGS[kind].requiredHits
      : def.requiredHits;
  const resolvedBasePoints =
    encounterCategory === 'rare_special'
      ? SPECIAL_RARE_BASE_POINTS
      : encounterCategory === 'defeated_boss' && isDefeatedBossKind(kind)
      ? REGULAR_DEFEATED_BOSS_CONFIGS[kind].basePoints
      : def.points;

  // Yaklaşan Hayalet and rolled approaching variants surge forward in 3D perspective;
  // other ghosts (including all 5 Level 11-15 specialists, rare_special, and defeated_boss) emerge naturally from the swamp.
  let movementMode: GhostMovementMode;
  if (forcedMode) {
    movementMode = forcedMode;
  } else if (ambient) {
    movementMode = 'emerge';
  } else if (
    forceApproachFromMix &&
    kind !== 'prankster' &&
    encounterCategory === 'standard'
  ) {
    movementMode = 'approach';
  } else {
    movementMode = def.defaultMovementMode;
  }

  // Agile speed variation: from Level 5+, some non-Fast ghosts move slightly brisker.
  // Preserve Fast Ghost's existing configured speed behavior (never stack extra brisk boost onto it).
  const isBriskVariant =
    !ambient &&
    kind !== 'approacher' &&
    cfg.quickWindowChance > 0 &&
    rng() < cfg.quickWindowChance;
  const baseSpeedMultiplier = ambient
    ? 1
    : kind === 'approacher'
    ? Number(Math.min(cfg.movementSpeedMultiplier, state.level <= 4 ? 1.0 : 1.16).toFixed(3))
    : Number((cfg.movementSpeedMultiplier * (isBriskVariant ? 1.14 : 1.0)).toFixed(3));
  const adminSpeedFactor =
    !ambient && state.isAdminTest
      ? Math.max(0.4, Math.min(2.5, spawnOptions?.speedOverride ?? state.adminSpeedMultiplier ?? 1))
      : 1;
  const speedMultiplier = Number((baseSpeedMultiplier * adminSpeedFactor).toFixed(3));

  // Balanced 3-zone rear spawn selection (left / center / right) for all playable normal/special ghosts
  let chosenZone: RearSpawnZone | undefined;
  if (!ambient) {
    if (spawnOptions?.forcedNx !== undefined) {
      const clampedForcedNx = Math.max(0.14, Math.min(0.86, spawnOptions.forcedNx));
      chosenZone = classifySpawnZoneFromNx(clampedForcedNx);
    } else {
      const activeZones: RearSpawnZone[] = [];
      for (let i = 0; i < state.ghosts.length; i++) {
        const ag = state.ghosts[i];
        if (ag.isBoss || ag.ambient || ag.lifecycle === 'dying') continue;
        if (ag.spawnZone) {
          activeZones.push(ag.spawnZone);
        } else if (ag.approach?.spawnZone) {
          activeZones.push(ag.approach.spawnZone);
        } else {
          const sp = state.spawnPoints.find((p) => p.id === ag.spawnId);
          if (sp) {
            activeZones.push(sp.spawnZone ?? classifySpawnZoneFromNx(sp.nx));
          }
        }
      }
      chosenZone = pickBalancedRearSpawnZone(state.spawnZoneBalancer, activeZones, rng);
    }
  }

  if (movementMode === 'approach') {
    const activeApproachLanes: number[] = [];
    for (let i = 0; i < state.ghosts.length; i++) {
      const ag = state.ghosts[i];
      if (ag.movementMode === 'approach' && ag.approach && ag.lifecycle !== 'dying') {
        activeApproachLanes.push(ag.approach.lane);
      }
    }

    const effectiveApproachDuration =
      adminSpeedFactor !== 1
        ? Number(Math.max(1.2, cfg.approachDuration / adminSpeedFactor).toFixed(3))
        : cfg.approachDuration;
    const { motion, initialProjection: rawInitialProjection } = createApproachMotion(
      effectiveApproachDuration,
      def,
      state.width,
      state.height,
      activeApproachLanes,
      rng,
      cfg.approachHoldDuration,
      cfg.approachRetreatDuration,
      chosenZone
    );

    let initialProjection = rawInitialProjection;
    if (spawnOptions?.forcedNx !== undefined) {
      const clampedNx = Math.max(0.14, Math.min(0.86, spawnOptions.forcedNx));
      motion.lane = Math.max(-0.82, Math.min(0.82, (clampedNx - 0.5) * 1.9));
      motion.spawnZone = classifySpawnZoneFromNx(clampedNx);
      initialProjection = projectApproachPose(motion, state.width, state.height, 0);
      motion.screenX = initialProjection.screenX;
      motion.screenY = initialProjection.screenY;
      motion.originX = initialProjection.screenX;
      motion.originY = initialProjection.screenY;
      motion.perspectiveScale = initialProjection.perspectiveScale;
      motion.depthCurve = initialProjection.depthCurve;
      motion.depthProminence = initialProjection.depthProminence;
      motion.apparentSpeed = initialProjection.apparentSpeed;
    }

    const resolvedApproachZone =
      motion.spawnZone ?? chosenZone ?? classifySpawnZoneFromNx(initialProjection.screenX / Math.max(1, state.width));
    const spawnId = state.nextSpawnId++;
    const approachSpawn: SpawnPoint = {
      id: spawnId,
      nx: initialProjection.screenX / Math.max(1, state.width),
      ny: initialProjection.screenY / Math.max(1, state.height),
      x: initialProjection.screenX,
      y: initialProjection.screenY,
      row: 0,
      scale: initialProjection.worldScale,
      poolRadiusX: Math.round(58 * initialProjection.worldScale),
      poolRadiusY: Math.round(18 * initialProjection.worldScale),
      decorSeed: rng() * 10,
      spawnZone: resolvedApproachZone,
    };

    state.spawnPoints.push(approachSpawn);
    state.poolSurfaces.push({
      spawnId,
      tremor: 0,
      parting: 0,
      emergeProgress: 0,
      splashImpulse: 0,
      splashAge: 0,
      isApproaching: true,
    });

    const ghost: GhostEntity = {
      id: state.nextGhostId++,
      spawnId,
      kind,
      encounterCategory,
      movementMode: 'approach',
      approach: motion,
      spawnZone: resolvedApproachZone,
      lifecycle: 'rising',
      phaseTime: 0,
      phaseDuration: computeContinuousEmergeDuration(cfg, def, speedMultiplier, false),
      age: 0,
      emergeProgress: 0,
      scaleX: 0.96,
      scaleY: 1.04,
      tilt: initialProjection.swayTilt * 0.2,
      offsetX: 0,
      offsetY: 0,
      opacity: 1,
      hitFlash: 0,
      caught: false,
      deathStartEmerge: 1,
      burstTriggered: false,
      splashdownTriggered: false,
      jellyAmp: 0,
      jellyPhase: 0,
      hp: resolvedRequiredHits,
      maxHp: resolvedRequiredHits,
      hitRecoilTimer: 0,
      points: resolvedBasePoints,
      speedMultiplier,
      wobbleSeed: rng() * Math.PI * 2,
      mirrored: pickBalancedGhostMirrored(state.facingBalancer, rng),
      ambient: false,
    };

    state.ghosts.push(ghost);
    emitRipple(
      state,
      approachSpawn.x,
      approachSpawn.y,
      Math.max(6, 10 * approachSpawn.scale),
      Math.max(30, 50 * approachSpawn.scale),
      0.85,
      PALETTE.light,
      'water'
    );
    return ghost;
  }

  // Organic random swamp-surface emergence across the entire lower swamp (balanced rear-left/center/right)
  let chosenSpawn = pickRandomSwampPoint(
    state.width,
    state.height,
    state.nextSpawnId,
    state.spawnPoints,
    rng,
    {
      ambient,
      lastX: state.lastSpawnX,
      lastY: state.lastSpawnY,
      preferredZone: chosenZone,
      widthScale: def.widthScale,
    }
  );

  if (!chosenSpawn && state.isAdminTest) {
    const bounds = getSwampSpawnBounds(state.width, state.height, false);
    const fallbackNx =
      spawnOptions?.forcedNx !== undefined
        ? Math.max(0.14, Math.min(0.86, spawnOptions.forcedNx))
        : 0.18 + ((state.nextSpawnId * 0.23) % 0.64);
    const depthT = 0.22 + ((state.nextSpawnId * 0.27) % 0.62);
    const y = Math.round(bounds.minY + depthT * Math.max(20, bounds.maxY - bounds.minY));
    const scale = bounds.responsiveBase * computeDepthScale(depthT);
    chosenSpawn = {
      id: state.nextSpawnId,
      nx: fallbackNx,
      ny: y / Math.max(1, state.height),
      x: Math.round(state.width * fallbackNx),
      y,
      row: depthT < 0.33 ? 0 : depthT < 0.67 ? 1 : 2,
      scale,
      poolRadiusX: Math.round(58 * scale),
      poolRadiusY: Math.round(18 * scale),
      decorSeed: (state.nextSpawnId * 1.73) % 10,
    };
  }

  if (!chosenSpawn) {
    return null;
  }

  if (spawnOptions?.forcedNx !== undefined) {
    const clampedNx = Math.max(0.14, Math.min(0.86, spawnOptions.forcedNx));
    chosenSpawn.nx = clampedNx;
    chosenSpawn.x = Math.round(state.width * clampedNx);
    chosenSpawn.spawnZone = classifySpawnZoneFromNx(clampedNx);
  }

  const resolvedEmergeZone =
    chosenSpawn.spawnZone ?? chosenZone ?? classifySpawnZoneFromNx(chosenSpawn.nx);
  chosenSpawn.spawnZone = resolvedEmergeZone;

  state.nextSpawnId += 1;
  state.spawnPoints.push(chosenSpawn);
  state.poolSurfaces.push({
    spawnId: chosenSpawn.id,
    tremor: 0,
    parting: 0,
    emergeProgress: 0,
    splashImpulse: 0,
    splashAge: 0,
    isApproaching: false,
  });

  const isPrankster = kind === 'prankster' && !ambient;
  const baseEmergeDuration = computeContinuousEmergeDuration(cfg, def, speedMultiplier, ambient);
  const emergeDuration =
    adminSpeedFactor !== 1
      ? Number(Math.max(0.75, Math.min(3.2, baseEmergeDuration / Math.sqrt(adminSpeedFactor))).toFixed(3))
      : baseEmergeDuration;
  const ghost: GhostEntity = {
    id: state.nextGhostId++,
    spawnId: chosenSpawn.id,
    kind,
    encounterCategory,
    movementMode: 'emerge',
    spawnZone: ambient ? undefined : resolvedEmergeZone,
    lifecycle: 'rising',
    phaseTime: 0,
    phaseDuration: emergeDuration,
    age: 0,
    emergeProgress: 0,
    scaleX: 0.96,
    scaleY: 1.04,
    tilt: 0,
    offsetX: 0,
    offsetY: 0,
    opacity: 1,
    hitFlash: 0,
    caught: false,
    deathStartEmerge: 1,
    burstTriggered: false,
    splashdownTriggered: false,
    jellyAmp: 0,
    jellyPhase: 0,
    hp: resolvedRequiredHits,
    maxHp: resolvedRequiredHits,
    hitRecoilTimer: 0,
    points: resolvedBasePoints,
    speedMultiplier,
    wobbleSeed: rng() * Math.PI * 2,
    mirrored: pickBalancedGhostMirrored(state.facingBalancer, rng),
    ambient,
    attackTimer: 0,
    retreatTimer: 0,
    dodgeVelX: 0,
    dodgeOffsetX: 0,
    dodgeCooldown: 0,
    prankStage: isPrankster ? 'first_rise' : undefined,
    scholarPeek: 0,
    coinOrbitPhase: rng() * Math.PI * 2,
  };

  state.ghosts.push(ghost);
  state.lastSpawnX = chosenSpawn.x;
  state.lastSpawnY = chosenSpawn.y;
  emitRipple(
    state,
    chosenSpawn.x,
    chosenSpawn.y,
    Math.max(8, 11 * chosenSpawn.scale),
    Math.max(34, 54 * chosenSpawn.scale),
    0.9,
    kind === 'rare' || kind === 'wealthy' ? PALETTE.cream : PALETTE.light,
    'water'
  );

  return ghost;
}

export function getGhostVisualBounds(
  ghost: GhostEntity,
  spawn: SpawnPoint,
  mesh?: SwampDeformationMesh
): GhostVisualBounds {
  if (ghost.isBoss) {
    return getBossVisualBounds(ghost, spawn, mesh);
  }
  const def = getCharacterDefinition(ghost.kind);
  if (ghost.movementMode === 'approach') {
    return getApproachGhostVisualBounds(ghost, def, spawn, mesh);
  }
  const s = spawn.scale;

  const width = 104 * s * def.widthScale;
  const height = 172 * s * def.heightScale;
  const rx = width * 0.49;
  const ry = height * 0.46;
  const cappedRiseFactor = Math.min(1.14, Math.max(0.98, def.riseHeightFactor));
  const fullRiseHeight = height * cappedRiseFactor;
  const pose = computeSwampMorphPose(ghost);
  const morphSpan = Math.max(0.26, Math.min(1.15, pose.bodyMorph));

  const waterlineY = resolveLiveGhostBaseY(
    spawn,
    ghost.movementMode,
    mesh,
    Boolean(ghost.isBoss),
    fullRiseHeight,
    ghost.dodgeOffsetX ?? 0
  );
  const cx = spawn.x + ghost.offsetX * s + (ghost.dodgeOffsetX ?? 0);
  const visibleTop = waterlineY - fullRiseHeight * morphSpan + ghost.offsetY * s * 0.72;
  const visibleBottom = waterlineY + 6 * s;
  const visibleHeight = Math.max(36, visibleBottom - visibleTop);
  const cy = visibleTop + visibleHeight * 0.5;
  const hitCy = cy;
  // Küçük Hayalet uses a genuinely smaller tap hitbox than Normal Hayalet,
  // while keeping a fair 36px touch floor so mobile taps remain comfortable.
  const isSmall = ghost.kind === 'small';
  const hitRx = isSmall ? Math.max(36, rx * 1.24) : Math.max(46, rx * 1.44);
  const hitRy = isSmall ? Math.max(36, visibleHeight * 0.56) : Math.max(48, visibleHeight * 0.62);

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

export function isGhostTappable(ghost: GhostEntity): boolean {
  if (ghost.ambient || ghost.caught || ghost.missHandled) return false;
  // Retiring level-transition ghosts carry noMissPenalty without active intro/demo flags;
  // Level 2–6 intro/demo ghosts MUST always remain 100% tappable!
  if (ghost.noMissPenalty && !ghost.isIntroDemoGhost && !ghost.isIntroSurgeGhost) return false;
  if (ghost.lifecycle === 'bubbling' || ghost.lifecycle === 'dying') return false;
  if (ghost.kind === 'prankster') {
    if (ghost.prankStage === 'fake_sink' || ghost.prankStage === 'fake_wait') {
      return false;
    }
    if (ghost.prankStage === 'first_rise' || ghost.prankStage === 'first_tease') {
      return ghost.emergeProgress >= 0.24;
    }
  }
  if (ghost.isBoss) {
    if (ghost.boss && ghost.boss.reemergeDelay > 0) {
      return false;
    }
    return ghost.emergeProgress >= 0.2;
  }
  if (ghost.movementMode === 'approach') {
    const stage = ghost.approach?.approachStage ?? 'approaching';
    if (stage === 'retreating') {
      // Visual-only post-strike swamp sink: never tappable once strike has landed
      return false;
    }
    const p = ghost.approach?.progress ?? 0;
    return p <= APPROACH_REACH_PROGRESS + 0.04;
  }
  return ghost.emergeProgress >= 0.16;
}

/**
 * Dedicated multi-hit Boss combat handler kept strictly separate from single-tap normal ghosts.
 * Decrements Boss HP on each tap, triggers damage recoil + hit feedback, and triggers the
 * special Boss defeat sequence & high reward when HP hits 0.
 */
function handleBossTap(
  state: GameState,
  ghost: GhostEntity,
  spawn: SpawnPoint,
  bounds: GhostVisualBounds,
  tapX: number,
  tapY: number,
  rng: () => number = Math.random
): TapResult {
  const boss = ghost.boss!;
  if (ghost.caught || ghost.lifecycle === 'dying' || boss.hp <= 0) {
    return {
      hit: false,
      basePoints: 0,
      combo: state.streak,
      pointsAwarded: 0,
      xpAwarded: 0,
      coinsAwarded: 0,
      x: bounds.cx,
      y: bounds.cy,
    };
  }

  boss.hp = Math.max(0, boss.hp - 1);
  ghost.hp = boss.hp;

  // Short species-tailored damage recoil, knockback jolt, and restrained impact VFX on every valid Boss hit
  const pushDir = tapX < bounds.cx ? 1 : -1;
  const isHeavyTitan = ghost.kind === 'giant';
  const isAngryBoss = ghost.kind === 'angry_boss';
  const isPoisonBalloon = ghost.kind === 'poison_balloon';
  const isSwampMonster = ghost.kind === 'swamp_monster';

  boss.damageRecoilTimer = isAngryBoss
    ? 0.16
    : isHeavyTitan
    ? 0.18
    : isSwampMonster
    ? 0.2
    : isPoisonBalloon
    ? 0.22
    : 0.24;
  boss.hitBarFlash = 0.22;
  boss.knockbackX =
    pushDir *
    (isSwampMonster
      ? 5 + 2 * spawn.scale
      : isAngryBoss || isHeavyTitan
      ? 7 + 3 * spawn.scale
      : isPoisonBalloon
      ? 9 + 3.5 * spawn.scale
      : 14 + 6 * spawn.scale);
  boss.knockbackLift =
    (isSwampMonster
      ? 3.2
      : isHeavyTitan
      ? 5.5
      : isPoisonBalloon
      ? 8.5
      : isAngryBoss
      ? 6.0
      : 10) * spawn.scale;
  boss.recoilTilt =
    pushDir *
    (isSwampMonster
      ? 0.045
      : isHeavyTitan || isAngryBoss
      ? 0.08
      : isPoisonBalloon
      ? 0.1
      : 0.14);
  // Visual hit feedback ONLY — tapping a Boss MUST NEVER pause, freeze, knock back,
  // or slow its continuous approachProgress toward the player (Levels 10, 20, 30, 40, 50).
  ghost.hitFlash = 0.14;

  const surface = state.poolSurfaces.find((ps) => ps.spawnId === spawn.id);
  if (surface) {
    surface.splashImpulse = Math.max(surface.splashImpulse, isSwampMonster ? 0.96 : 0.78);
    surface.splashAge = 0;
  }

  if (isAngryBoss) {
    // Angry Ghost: crisp white/crimson energy ring + sparks
    emitRipple(state, tapX, tapY, 8 * spawn.scale, 54 * spawn.scale, 0.24, '#F8FAFC', 'pop');
    emitWaterSplash(state, tapX, tapY, spawn.scale * 0.62, 4, '#F87171', 'burst');
    emitWaterSplash(state, tapX, tapY, spawn.scale * 0.55, 3, '#F8FAFC', 'burst');
  } else if (isPoisonBalloon) {
    // Poison Balloon: rising violet/green poison bubble particles + soft pop ring
    emitRipple(state, tapX, tapY, 10 * spawn.scale, 46 * spawn.scale, 0.28, '#C084FC', 'pop');
    for (let bi = 0; bi < 4; bi++) {
      emitParticle(
        state,
        tapX + (rng() - 0.5) * 32 * spawn.scale,
        tapY + (rng() - 0.5) * 24 * spawn.scale,
        (rng() - 0.5) * 34,
        -38 - rng() * 34,
        (3.2 + rng() * 3.0) * spawn.scale,
        0.48 + rng() * 0.18,
        -16,
        bi % 2 === 0 ? '#C084FC' : '#A3E635',
        'bubble'
      );
    }
  } else if (isSwampMonster) {
    // Swamp Monster: dark muddy splash droplets + subtle swamp surface wave
    emitSwampDispersionPulse(
      state.swampMesh,
      bounds.cx,
      bounds.waterlineY,
      spawn.scale * 0.85,
      0.55,
      0.62
    );
    emitRipple(
      state,
      bounds.cx,
      bounds.waterlineY,
      14 * spawn.scale,
      64 * spawn.scale,
      0.34,
      '#858B52',
      'water'
    );
    emitWaterSplash(state, spawn.x, spawn.y, spawn.scale * 0.95, 7, '#5B4E38', 'splash');
    emitWaterSplash(state, tapX, tapY, spawn.scale * 0.6, 4, '#858B52', 'splash');
  } else {
    emitRipple(
      state,
      tapX,
      tapY,
      10 * spawn.scale,
      48 * spawn.scale,
      0.28,
      PALETTE.cream,
      'pop'
    );
    emitWaterSplash(
      state,
      spawn.x,
      spawn.y,
      spawn.scale * 0.88,
      6,
      PALETTE.swampSurface,
      'splash'
    );
    emitWaterSplash(
      state,
      tapX,
      tapY,
      spawn.scale * 0.65,
      5,
      PALETTE.cream,
      'burst'
    );
  }

  if (boss.hp > 0) {
    // Partial boss hits do NOT increment kill-only combo streak and MUST NOT set hitstopTimer,
    // ensuring rapid tapping never pauses or freezes Boss approach movement.
    // Remaining Boss tap count is shown cleanly by the centered numeric counter directly above the Boss.
    state.shakeTrauma = Math.min(0.42, state.shakeTrauma + 0.12);

    return {
      hit: true,
      partialHit: true,
      ghostId: ghost.id,
      ghostKind: ghost.kind,
      basePoints: 0,
      combo: state.streak,
      pointsAwarded: 0,
      xpAwarded: 0,
      coinsAwarded: 0,
      bossHit: true,
      bossDefeated: false,
      bossHp: boss.hp,
      bossMaxHp: boss.maxHp,
      x: bounds.cx,
      y: bounds.cy,
    };
  }

  // Final lethal hit — Boss Defeated! (Guarded against duplicate scoring & rewards)
  if (state.scoredGhostIds.has(ghost.id)) {
    return {
      hit: false,
      basePoints: 0,
      combo: state.streak,
      pointsAwarded: 0,
      xpAwarded: 0,
      coinsAwarded: 0,
      x: bounds.cx,
      y: bounds.cy,
    };
  }
  state.scoredGhostIds.add(ghost.id);
  // Boss hits (partial and final) do NOT count as combo catches — preserve existing streak unchanged
  const combo = state.streak;
  const comboMult = getComboMultiplier(combo);
  const leveledUpMultiplier = false;
  let xpAwarded = 0;
  if (!state.rewardedGhostIds.has(ghost.id)) {
    state.rewardedGhostIds.add(ghost.id);
    const bossExp = calculateBossExpGain(state.level, state.difficulty, combo);
    xpAwarded = bossExp.earnedXp;
    state.runXp += xpAwarded;
    state.levelEarnedXp += xpAwarded;
    state.lastExpGain = {
      id: ++state.expGainSeq,
      ghostKind: ghost.kind,
      baseXp: bossExp.baseXp,
      difficulty: bossExp.difficulty,
      difficultyLabel: bossExp.difficultyLabel,
      difficultyMultiplier: bossExp.difficultyMultiplier,
      comboMultiplier: bossExp.comboMultiplier,
      earnedXp: bossExp.earnedXp,
      isBoss: true,
    };
    state.expGainTimer = EXP_GAIN_NOTICE_DURATION;
  }

  ghost.caught = true;
  ghost.deathStartEmerge = Math.max(0.48, Math.min(1.15, ghost.emergeProgress));
  ghost.lifecycle = 'dying';
  ghost.phaseTime = 0;
  ghost.phaseDuration = BOSS_DEFEAT_DURATION;
  ghost.burstTriggered = false;
  ghost.splashdownTriggered = false;
  ghost.tilt = pushDir * 0.16;

  const cfg = getBossConfig(state.level);
  const rewardPoints = calculateBossDefeatReward(state.level, combo, state.difficulty);

  state.score += rewardPoints;
  state.levelScore += rewardPoints;
  state.caughtCount += 1;
  state.levelCaught += 1;
  if (!state.isAdminTest && state.score > state.bestScore) {
    state.bestScore = state.score;
  }

  if (isDefeatedBossKind(ghost.kind)) {
    // Unlock the defeated milestone Boss for 5% rare regular encounters from its post-Boss level onward
    state.defeatedBosses[ghost.kind] = true;
    if (ghost.kind === 'giant') {
      state.devBossDefeated = true;
    }
  }

  // Roll rare capture drops on Boss defeat, then auto-collect all remaining active floor drops
  // strictly once BEFORE freezing lastCompletedLevelStats for the Level Complete modal.
  spawnCaptureDropsIfRolled(state, ghost, bounds.cx, bounds.waterlineY, false, rng);
  autoCollectRemainingDropsOnLevelComplete(state);

  const isFinalGameLevel = state.level >= getActiveMaxLevel(state.isAdminTest);
  state.bossDefeatTimer = BOSS_DEFEAT_BANNER_DURATION;
  state.bossDefeatInfo = {
    tier: boss.tier,
    name: boss.name,
    level: state.level,
    nextLevel: isFinalGameLevel ? null : state.level + 1,
    rewardPoints,
  };
  state.lastCompletedLevelStats = {
    completionId: buildUniqueCompletionId(state, 'B', state.level),
    difficulty: state.difficulty,
    level: state.level,
    score: state.levelScore,
    coins: state.levelEarnedCoins,
    xp: state.levelEarnedXp,
    escapedCount: state.levelEscapedCount,
    escapeLimit: getMaxEscapedGhosts(state.difficulty),
    livesRemaining: state.lives,
    isBoss: true,
    rewardPoints,
  };

  state.hitstopTimer = 0.045;
  state.shakeTrauma = 0.55;

  // Heavy swamp dispersion + twin expanding pop shockwaves + species-matched burst explosion
  emitSwampDispersionPulse(
    state.swampMesh,
    bounds.cx,
    bounds.waterlineY,
    spawn.scale * 1.25,
    1.25,
    1.15
  );
  emitRipple(
    state,
    bounds.cx,
    bounds.cy,
    18 * spawn.scale,
    132 * spawn.scale,
    0.58,
    PALETTE.cream,
    'pop'
  );
  emitRipple(
    state,
    bounds.cx,
    bounds.cy,
    10 * spawn.scale,
    96 * spawn.scale,
    0.44,
    PALETTE.light,
    'pop'
  );
  emitGhostBurstExplosion(state, bounds.cx, bounds.cy, spawn.scale * 1.32, ghost.kind);
  emitWaterSplash(
    state,
    bounds.cx,
    bounds.waterlineY,
    spawn.scale * 1.24,
    14,
    PALETTE.swampSurface,
    'splash'
  );
  emitWaterSplash(
    state,
    bounds.cx,
    bounds.waterlineY,
    spawn.scale * 1.05,
    8,
    PALETTE.cream,
    'splash'
  );
  // EXP-only floating notification on Boss defeat (emitted strictly once when xpAwarded > 0)
  if (xpAwarded > 0) {
    emitFloatingText(
      state,
      bounds.cx,
      Math.max(82, bounds.hitCy - bounds.ry * 0.55),
      `+${xpAwarded} Puan`,
      PALETTE.light
    );
  }

  return {
    hit: true,
    ghostId: ghost.id,
    ghostKind: ghost.kind,
    basePoints: cfg.baseRewardPoints,
    combo,
    pointsAwarded: rewardPoints,
    xpAwarded,
    coinsAwarded: 0,
    comboLeveledUp: leveledUpMultiplier,
    bossHit: true,
    bossDefeated: true,
    bossHp: 0,
    bossMaxHp: boss.maxHp,
    x: bounds.cx,
    y: bounds.cy,
  };
}

/**
 * Stage 7 Helper Companion automatic catch processor.
 * Called EXCLUSIVELY after a valid player tap hits an active playfield target during 'playing'.
 *
 * Strict isolation guarantees:
 * - Never triggers on idle time, empty swamp taps, menus, pause, or level transitions.
 * - Targets ONLY 1 eligible active normal (non-Boss) ghost other than the player's current target.
 * - Marks scored/rewarded/dropRolled anti-duplicate guards so existing pipelines never double-process it.
 * - NEVER modifies Combo, EXP, Gold, Escape count, Lives, or Spawn system.
 * - Preserves ghost art, size, animation, visibility, and smooth dying burst lifecycle.
 */
function processHelperValidTap(
  state: GameState,
  excludeGhostId: number,
  rng: () => number = Math.random
): TapResult['helperAutoCaught'] | undefined {
  if (
    state.phase !== 'playing' ||
    state.levelTransitionTimer > 0 ||
    state.levelCompleteRetreatTimer > 0 ||
    state.bossDefeatTimer > 0 ||
    !state.helperCompanion.helperId ||
    !state.helperCompanion.enabled
  ) {
    return undefined;
  }

  // Makinist Hayalet: triggers a real bonus auto-attack every 8 valid player taps
  if (state.helperCompanion.helperId === 'helper_machinist') {
    const mechCheck = advanceMachinistTapSupport(state.helperCompanion);
    if (!mechCheck.readyToSupport) {
      return undefined;
    }
    const mechTargets = state.ghosts
      .filter(
        (g) =>
          g.id !== excludeGhostId &&
          !g.ambient &&
          !g.caught &&
          g.lifecycle !== 'dying' &&
          !state.scoredGhostIds.has(g.id) &&
          isGhostTappable(g)
      )
      .map((ghost) => {
        const sp = state.spawnPoints.find((s) => s.id === ghost.spawnId);
        if (!sp) return null;
        return { ghost, spawn: sp, bounds: getGhostVisualBounds(ghost, sp, state.swampMesh) };
      })
      .filter(
        (e): e is { ghost: GhostEntity; spawn: SpawnPoint; bounds: GhostVisualBounds } => e !== null
      )
      .sort((a, b) => b.bounds.waterlineY - a.bounds.waterlineY);

    if (mechTargets.length === 0) {
      return undefined;
    }

    const chosenMech = mechTargets[0];
    const mechResult = handlePointerTap(
      state,
      chosenMech.bounds.cx,
      chosenMech.bounds.hitCy,
      rng,
      { source: 'phoenix_helper', targetGhostId: chosenMech.ghost.id }
    );
    if (!mechResult.hit) {
      return undefined;
    }
    consumeMachinistTapSupport(state.helperCompanion);
    const { x: dockOriginX, y: dockOriginY } = computeHelperDockOrigin(state.width, state.height);
    pushHelperAttackBeamFx(
      state.helperCompanion,
      'helper_machinist',
      dockOriginX,
      dockOriginY,
      mechResult.x,
      mechResult.y,
      { variant: 'drone' }
    );
    emitRipple(state, mechResult.x, mechResult.y, 10, 56, 0.34, '#E09F5A', 'pop');
    return {
      ghostId: chosenMech.ghost.id,
      ghostKind: chosenMech.ghost.kind,
      helperId: 'helper_machinist',
      ...(mechResult.leveledUpTo !== undefined ? { leveledUpTo: mechResult.leveledUpTo } : {}),
      ...(mechResult.bossDefeated ? { bossDefeated: true } : {}),
    };
  }

  const tapCheck = advanceHelperValidTapCounter(state.helperCompanion, state.difficulty);
  if (!tapCheck.readyToCatch) {
    return undefined;
  }

  // Gather eligible active normal (non-Boss) ghosts currently visible & tappable on screen
  const eligible: Array<{
    ghost: GhostEntity;
    spawn: SpawnPoint;
    bounds: GhostVisualBounds;
    isSingleTap: boolean;
  }> = [];

  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (
      g.id === excludeGhostId ||
      g.isBoss ||
      g.ambient ||
      g.caught ||
      g.lifecycle === 'dying' ||
      state.scoredGhostIds.has(g.id) ||
      !isGhostTappable(g)
    ) {
      continue;
    }
    if (g.kind === 'prankster' && g.prankStage !== 'real') continue;
    if (g.kind === 'fiery' && (g.fieryDodgeTimer ?? 0) > 0) continue;

    const sp = state.spawnPoints.find((s) => s.id === g.spawnId);
    if (!sp) continue;
    const bounds = getGhostVisualBounds(g, sp, state.swampMesh);
    eligible.push({
      ghost: g,
      spawn: sp,
      bounds,
      isSingleTap: g.maxHp <= 1,
    });
  }

  if (eligible.length === 0) {
    return undefined;
  }

  // Prefer active 1-tap normal ghosts first (frontmost by waterline), then any other eligible non-Boss ghost
  eligible.sort((a, b) => {
    if (a.isSingleTap !== b.isSingleTap) return a.isSingleTap ? -1 : 1;
    return b.bounds.waterlineY - a.bounds.waterlineY;
  });

  const chosen = eligible[0];
  const target = chosen.ghost;
  const targetSpawn = chosen.spawn;
  const targetBounds = chosen.bounds;
  const helperId = state.helperCompanion.helperId;
  const def = getCharacterDefinition(target.kind);

  // Mark all anti-duplicate guards so this helper catch can NEVER be double-processed or drop rewards
  state.scoredGhostIds.add(target.id);
  state.rewardedGhostIds.add(target.id);
  state.dropRolledGhostIds.add(target.id);

  // Smooth standard dying transition — preserves full ghost visibility, size, art, and death burst
  target.hp = 0;
  target.caught = true;
  target.caughtByHelper = true;
  if (state.abilities.nettedGhostId === target.id) {
    state.abilities.nettedGhostId = null;
    state.abilities.netRemaining = 0;
  }
  target.opacity = 1;
  target.deathStartEmerge =
    target.movementMode === 'approach'
      ? Math.max(0.45, target.emergeProgress)
      : Math.max(0.28, target.emergeProgress);
  target.lifecycle = 'dying';
  target.phaseTime = 0;
  target.phaseDuration = Math.max(def.deathDuration, 0.56);
  target.hitFlash = 0.12;
  target.hitRecoilTimer = 0;
  target.burstTriggered = false;
  target.splashdownTriggered = false;

  const surface = state.poolSurfaces.find((ps) => ps.spawnId === targetSpawn.id);
  if (surface) {
    surface.splashImpulse = Math.max(surface.splashImpulse, 0.65);
    surface.splashAge = 0;
  }

  // Subtle visual confirmation ONLY — strictly ZERO EXP/Gold/Combo floating text or rewards
  emitSwampDispersionPulse(
    state.swampMesh,
    targetBounds.cx,
    targetBounds.waterlineY,
    targetSpawn.scale,
    0.72,
    0.76
  );
  emitRipple(
    state,
    targetBounds.cx,
    targetBounds.hitCy,
    10 * targetSpawn.scale,
    52 * targetSpawn.scale,
    0.34,
    PALETTE.cream,
    'pop'
  );

  const { x: dockOriginX, y: dockOriginY } = computeHelperDockOrigin(state.width, state.height);
  pushHelperAttackBeamFx(
    state.helperCompanion,
    helperId,
    dockOriginX,
    dockOriginY,
    targetBounds.cx,
    targetBounds.hitCy
  );

  consumeHelperAutoCatch(state.helperCompanion);

  return {
    ghostId: target.id,
    ghostKind: target.kind,
    helperId,
  };
}

export interface HandlePointerTapOptions {
  readonly source?: 'player' | 'phoenix_helper';
  readonly targetGhostId?: number;
}

const TAP_SPAWN_LOOKUP_MAP = new Map<number, SpawnPoint>();

export function handlePointerTap(
  state: GameState,
  x: number,
  y: number,
  rng: () => number = Math.random,
  options?: HandlePointerTapOptions
): TapResult {
  const isPhoenixAuto = options?.source === 'phoenix_helper';
  if (
    state.phase !== 'playing' ||
    state.levelTransitionTimer > 0 ||
    state.levelCompleteRetreatTimer > 0 ||
    state.awaitingLevelCompleteModal ||
    state.bossDefeatTimer > 0
  ) {
    return { hit: false, basePoints: 0, combo: state.streak, pointsAwarded: 0, x, y };
  }

  // Manual target selection for Sihirli Ağ (`ability_magic_net`):
  // Build zero-allocation spawn lookup map once for this tap
  TAP_SPAWN_LOOKUP_MAP.clear();
  for (let i = 0; i < state.spawnPoints.length; i++) {
    TAP_SPAWN_LOOKUP_MAP.set(state.spawnPoints[i].id, state.spawnPoints[i]);
  }

  // Player taps the exact normal ghost they want to immobilize; empty swamp or Boss taps
  // NEVER waste a charge, break combo, or exit targeting mode.
  if (!isPhoenixAuto && state.abilities.netTargetingActive) {
    const allowDemoNetTarget =
      state.activeItemDemo?.abilityId === 'ability_magic_net' &&
      (state.activeItemDemo.phase === 'awaiting_use' || state.activeItemDemo.phase === 'staging');
    const netCandidates: Array<{
      ghost: GhostEntity;
      spawn: SpawnPoint;
      bounds: GhostVisualBounds;
    }> = [];
    for (let i = 0; i < state.ghosts.length; i++) {
      const ghost = state.ghosts[i];
      if (ghost.caught || ghost.ambient || ghost.lifecycle === 'dying' || ghost.lifecycle === 'bubbling') {
        continue;
      }
      if (ghost.isIntroSurgeGhost && !(allowDemoNetTarget && Boolean(ghost.isIntroDemoGhost))) {
        continue;
      }
      if (!ghost.isBoss && ghost.emergeProgress < 0.12) {
        continue;
      }
      const spawn = TAP_SPAWN_LOOKUP_MAP.get(ghost.spawnId);
      if (!spawn) continue;
      const bounds = getGhostVisualBounds(ghost, spawn, state.swampMesh);
      const rx = bounds.hitRx * 1.12;
      const ry = bounds.hitRy * 1.12;
      // Fast AABB early-reject before sorting/ellipse test (mathematically identical to ellipse bounds)
      if (Math.abs(x - bounds.cx) > rx || Math.abs(y - bounds.hitCy) > ry) {
        continue;
      }
      netCandidates.push({ ghost, spawn, bounds });
    }
    if (netCandidates.length > 1) {
      netCandidates.sort((a, b) => b.bounds.waterlineY - a.bounds.waterlineY);
    }

    let hitBoss = false;
    for (let i = 0; i < netCandidates.length; i++) {
      const { ghost, spawn, bounds } = netCandidates[i];
      if (ghost.movementMode !== 'approach' && y > bounds.waterlineY + 26 * spawn.scale) {
        continue;
      }
      const dx = (x - bounds.cx) / (bounds.hitRx * 1.12);
      const dy = (y - bounds.hitCy) / (bounds.hitRy * 1.12);
      if (dx * dx + dy * dy <= 1.0) {
        if (ghost.isBoss) {
          hitBoss = true;
          continue;
        }
        const ab = state.abilities;
        const def = ABILITY_DEFINITIONS.ability_magic_net;
        ab.netTargetingActive = false;
        ab.nettedGhostId = ghost.id;
        ab.netRemaining = def.durationSec;
        ab.cooldowns.ability_magic_net = getAbilityCooldownSec('ability_magic_net', state.difficulty);
        ab.usesThisLevel.ability_magic_net = (ab.usesThisLevel.ability_magic_net ?? 0) + 1;
        if (
          state.activeItemDemo &&
          (state.activeItemDemo.phase === 'awaiting_use' || state.activeItemDemo.phase === 'staging') &&
          state.activeItemDemo.abilityId === 'ability_magic_net'
        ) {
          state.activeItemDemo.phase = 'effect_playing';
          state.activeItemDemo.effectElapsedSec = 0;
          for (let j = 0; j < state.ghosts.length; j++) {
            const g = state.ghosts[j];
            if (g.isIntroDemoGhost || g.isIntroSurgeGhost) {
              g.isIntroDemoGhost = false;
              g.isIntroSurgeGhost = false;
              g.noMissPenalty = false;
            }
          }
        }
        emitRipple(state, bounds.cx, bounds.hitCy, 12, 64, 0.42, '#86EFAC', 'pop');
        emitFloatingText(
          state,
          bounds.cx,
          Math.max(78, bounds.hitCy - 28),
          'SİHİRLİ AĞ!',
          '#BBF7D0'
        );
        return {
          hit: true,
          ghostId: ghost.id,
          ghostKind: ghost.kind,
          netAppliedGhostId: ghost.id,
          basePoints: 0,
          combo: state.streak,
          pointsAwarded: 0,
          x: bounds.cx,
          y: bounds.cy,
        };
      }
    }

    if (hitBoss) {
      emitFloatingText(state, x, Math.max(82, y - 22), 'BOSS’A UYGULANMAZ!', '#FCA5A5');
      return {
        hit: false,
        netTargetRejected: 'boss',
        basePoints: 0,
        combo: state.streak,
        pointsAwarded: 0,
        x,
        y,
      };
    }

    emitFloatingText(state, x, Math.max(82, y - 22), 'HAYALET SEÇ!', '#BBF7D0');
    return {
      hit: false,
      netTargetRejected: 'empty',
      basePoints: 0,
      combo: state.streak,
      pointsAwarded: 0,
      x,
      y,
    };
  }

  if (!isPhoenixAuto) {
    state.totalTaps += 1;
  }

  // Sort front-to-back by exact visual waterline depth so overlapping ghosts always hit the closest one
  const candidates: Array<{
    ghost: GhostEntity;
    spawn: SpawnPoint;
    bounds: GhostVisualBounds;
  }> = [];
  for (let i = 0; i < state.ghosts.length; i++) {
    const ghost = state.ghosts[i];
    if (options?.targetGhostId !== undefined && ghost.id !== options.targetGhostId) {
      continue;
    }
    if (!isGhostTappable(ghost)) continue;
    const spawn = TAP_SPAWN_LOOKUP_MAP.get(ghost.spawnId);
    if (!spawn) continue;
    const bounds = getGhostVisualBounds(ghost, spawn, state.swampMesh);
    // Fast AABB early-reject for player taps (mathematically exact superset of elliptical hitbox)
    if (
      !isPhoenixAuto &&
      (Math.abs(x - bounds.cx) > bounds.hitRx || Math.abs(y - bounds.hitCy) > bounds.hitRy)
    ) {
      continue;
    }
    candidates.push({ ghost, spawn, bounds });
  }
  if (candidates.length > 1) {
    candidates.sort((a, b) => b.bounds.waterlineY - a.bounds.waterlineY);
  }

  for (let i = 0; i < candidates.length; i++) {
    const { ghost, spawn, bounds } = candidates[i];
    if (ghost.caught || ghost.lifecycle === 'dying') continue;

    if (
      !isPhoenixAuto &&
      ghost.movementMode !== 'approach' &&
      y > bounds.waterlineY + 26 * spawn.scale
    ) {
      continue;
    }

    const dx = (x - bounds.cx) / bounds.hitRx;
    const dy = (y - bounds.hitCy) / bounds.hitRy;
    if (isPhoenixAuto || dx * dx + dy * dy <= 1.0) {
      if (isPhoenixAuto) {
        state.totalTaps += 1;
      }
      if (ghost.isBoss && ghost.boss) {
        const bossResult = handleBossTap(state, ghost, spawn, bounds, x, y, rng);
        if (isPhoenixAuto) {
          bossResult.phoenixAutoAttack = true;
        } else if (bossResult.hit && !bossResult.bossDefeated) {
          const helperAutoCaught = processHelperValidTap(state, ghost.id);
          if (helperAutoCaught) {
            bossResult.helperAutoCaught = helperAutoCaught;
            if (helperAutoCaught.bossDefeated) {
              bossResult.bossDefeated = true;
            }
            if (helperAutoCaught.leveledUpTo !== undefined) {
              bossResult.leveledUpTo = helperAutoCaught.leveledUpTo;
            }
          }
        }
        return bossResult;
      }

      // Şakacı Hayalet Stage 1 fakeout: ducks swiftly back into the swamp without counting as a miss
      // or breaking the player's combo, then emerges cleanly on Stage 2!
      if (
        ghost.kind === 'prankster' &&
        (ghost.prankStage === 'first_rise' || ghost.prankStage === 'first_tease')
      ) {
        ghost.prankStage = 'fake_sink';
        ghost.lifecycle = 'sinking';
        ghost.phaseTime = 0;
        ghost.phaseDuration = 0.24;
        ghost.hitFlash = 0.08;
        emitRipple(
          state,
          bounds.cx,
          bounds.waterlineY,
          10 * spawn.scale,
          44 * spawn.scale,
          0.3,
          PALETTE.light,
          'water'
        );
        emitFloatingText(
          state,
          bounds.cx,
          Math.max(72, bounds.hitCy - bounds.ry * 0.5),
          'HİHİ!',
          PALETTE.cream
        );
        const helperAutoCaught = processHelperValidTap(state, ghost.id);
        return {
          hit: true,
          prankFakeout: true,
          ghostId: ghost.id,
          ghostKind: ghost.kind,
          basePoints: 0,
          combo: state.streak,
          pointsAwarded: 0,
          xpAwarded: 0,
          coinsAwarded: 0,
          ...(helperAutoCaught ? { helperAutoCaught } : {}),
          x: bounds.cx,
          y: bounds.cy,
        };
      }

      // Ateşli Hayalet: while actively executing its tap-1 lateral escape dash, do not allow
      // lethal capture until the brief dash finishes (so tap 2 happens cleanly after the escape!)
      if (ghost.kind === 'fiery' && (ghost.fieryDodgeTimer ?? 0) > 0) {
        return {
          hit: false,
          ghostId: ghost.id,
          ghostKind: ghost.kind,
          basePoints: 0,
          combo: state.streak,
          pointsAwarded: 0,
          xpAwarded: 0,
          coinsAwarded: 0,
          x: bounds.cx,
          y: bounds.cy,
        };
      }

      const def = getCharacterDefinition(ghost.kind);

      // Clear any leftover intro/demo tags on tap so every ghost uses real hit/reward/progression logic
      if (ghost.isIntroSurgeGhost || ghost.isIntroDemoGhost) {
        ghost.isIntroSurgeGhost = false;
        ghost.isIntroDemoGhost = false;
        ghost.noMissPenalty = false;
      }

      const remainingBeforeTap = ghost.hp > 0 ? ghost.hp : def.requiredHits;
      const maxHits = ghost.maxHp > 0 ? ghost.maxHp : def.requiredHits;
      ghost.hp = Math.max(0, remainingBeforeTap - 1);
      ghost.maxHp = maxHits;

      // Multi-hit regular ghosts (Uzun = 2, Korkunç = 2, Ateşli = 2, Şişman = 3):
      // Partial taps NEVER increment kill-only combo streak or award score/XP/coins.
      if (ghost.hp > 0) {
        const pushDir = x < bounds.cx ? 1 : -1;
        const isScary = ghost.kind === 'scary';
        const isFiery = ghost.kind === 'fiery';
        const isGiant = ghost.kind === 'giant';
        ghost.hitFlash = isScary || isFiery ? 0.16 : 0.14;
        ghost.hitRecoilTimer = isGiant ? 0.28 : isScary ? 0.26 : 0.22;
        ghost.jellyAmp = isGiant ? 0.34 : ghost.kind === 'fat' ? 0.36 : 0.28;
        ghost.jellyPhase = 0;
        ghost.tilt = pushDir * (isScary ? 0.24 : isGiant || ghost.kind === 'fat' ? 0.14 : 0.20);

        // Korkunç Hayalet tap 1: rapid non-lethal claw-swipe counter-attack + brief retreat
        if (isScary) {
          ghost.attackTimer = 0.36;
          ghost.attackTargetX = x;
          ghost.attackTargetY = y;
          ghost.retreatTimer = 0.46;
        }

        // Ateşli Hayalet tap 1: random left or right lateral escape dash clamped safely inside screen
        let fieryDir: -1 | 1 | undefined;
        if (isFiery) {
          const margin = Math.max(62, 54 * spawn.scale);
          const currentOffset = ghost.dodgeOffsetX ?? 0;
          const currentWorldX = spawn.x + currentOffset;
          const availLeft = Math.max(0, currentWorldX - margin);
          const availRight = Math.max(0, state.width - margin - currentWorldX);
          let dir: -1 | 1 = rng() < 0.5 ? -1 : 1;
          if (dir === -1 && availLeft < 44 && availRight > availLeft) {
            dir = 1;
          } else if (dir === 1 && availRight < 44 && availLeft > availRight) {
            dir = -1;
          }
          const desiredDist = Math.max(66, Math.min(116, state.width * 0.22));
          const minOffset = margin - spawn.x;
          const maxOffset = state.width - margin - spawn.x;
          const targetOffset = Math.max(
            minOffset,
            Math.min(maxOffset, currentOffset + dir * desiredDist)
          );
          const dashDuration = 0.26;
          ghost.fieryDodgeDuration = dashDuration;
          ghost.fieryDodgeTimer = dashDuration;
          ghost.fieryDodgeStartOffsetX = currentOffset;
          ghost.fieryDodgeTargetOffsetX = targetOffset;
          ghost.fieryDodgeDir = dir;
          ghost.dodgeVelX = 0;
          ghost.tilt = dir * 0.28;
          fieryDir = dir;
        }

        const extraGrace = isFiery ? 1.25 : isGiant ? 0.72 : isScary ? 0.68 : 0.58;
        const maxGrace = isFiery ? 1.95 : isGiant ? 1.65 : 1.45;
        if (ghost.movementMode === 'approach' && ghost.approach) {
          // Ensure Tap 1 on an approaching multi-tap ghost always leaves fair time for Tap 2
          const stage = ghost.approach.approachStage ?? 'approaching';
          if (stage === 'holding' || stage === 'retreating') {
            ghost.approach.approachStage = 'holding';
            ghost.approach.holdTimer = 0;
            ghost.approach.retreatTimer = 0;
            ghost.approach.progress = APPROACH_REACH_PROGRESS;
            ghost.lifecycle = 'hovering';
            ghost.emergeProgress = 1;
            ghost.opacity = 1;
          } else if (ghost.approach.progress > 0.80) {
            ghost.approach.progress = Math.max(0.72, ghost.approach.progress - 0.12);
          }
        } else if (ghost.lifecycle === 'hovering') {
          ghost.phaseDuration = Math.min(ghost.phaseDuration + extraGrace, ghost.phaseTime + maxGrace);
        } else if (ghost.lifecycle === 'sinking') {
          ghost.lifecycle = 'hovering';
          ghost.phaseTime = 0;
          ghost.phaseDuration = isFiery ? 1.35 : isGiant ? 1.05 : 0.88;
          ghost.emergeProgress = 1;
        }

        state.hitstopTimer = isGiant || isScary ? 0.018 : 0.014;
        state.shakeTrauma = Math.min(
          0.42,
          state.shakeTrauma + (isGiant ? 0.13 : isScary ? 0.14 : 0.09)
        );

        const surface = state.poolSurfaces.find((ps) => ps.spawnId === spawn.id);
        if (surface) {
          surface.splashImpulse = Math.max(surface.splashImpulse, isGiant ? 0.76 : 0.54);
          surface.splashAge = 0;
        }

        emitRipple(
          state,
          x,
          y,
          8 * spawn.scale,
          (isScary || isFiery ? 48 : isGiant ? 44 : 36) * spawn.scale,
          0.24,
          isFiery ? '#FB923C' : PALETTE.cream,
          'pop'
        );
        emitWaterSplash(
          state,
          spawn.x + (ghost.dodgeOffsetX ?? 0),
          spawn.y,
          spawn.scale * (isGiant ? 0.92 : 0.72),
          isGiant ? 8 : ghost.kind === 'fat' ? 6 : 4,
          isFiery ? '#FB923C' : PALETTE.swampSurface,
          'splash'
        );
        if (isScary || isFiery) {
          emitFloatingText(
            state,
            bounds.cx,
            Math.max(76, bounds.hitCy - bounds.ry * 0.55),
            isScary ? 'PENÇE!' : 'KAÇTI!',
            isFiery ? '#FDE047' : PALETTE.cream
          );
        }

        const helperAutoCaught = processHelperValidTap(state, ghost.id);
        return {
          hit: true,
          partialHit: true,
          scaryAttack: isScary,
          fieryDodge: isFiery,
          fieryDodgeDir: fieryDir,
          ghostId: ghost.id,
          ghostKind: ghost.kind,
          ghostHp: ghost.hp,
          ghostMaxHp: ghost.maxHp,
          basePoints: 0,
          combo: state.streak,
          pointsAwarded: 0,
          xpAwarded: 0,
          coinsAwarded: 0,
          ...(helperAutoCaught?.leveledUpTo !== undefined
            ? { leveledUpTo: helperAutoCaught.leveledUpTo }
            : {}),
          ...(helperAutoCaught?.bossDefeated ? { bossDefeated: true } : {}),
          ...(helperAutoCaught ? { helperAutoCaught } : {}),
          x: bounds.cx,
          y: bounds.cy,
        };
      }

      // Anti-double-award guard: guarantee each ghost awards score, XP, and coins strictly once
      if (state.scoredGhostIds.has(ghost.id)) {
        continue;
      }
      state.scoredGhostIds.add(ghost.id);

      ghost.caught = true;
      if (state.abilities.nettedGhostId === ghost.id) {
        state.abilities.nettedGhostId = null;
        state.abilities.netRemaining = 0;
      }
      ghost.opacity = 1;
      ghost.deathStartEmerge = Math.max(0.18, Math.min(1.15, ghost.emergeProgress));
      ghost.lifecycle = 'dying';
      ghost.phaseTime = 0;
      ghost.phaseDuration = Math.max(def.deathDuration, 0.56);
      ghost.hitFlash = 0.1;
      ghost.burstTriggered = false;
      ghost.splashdownTriggered = false;
      ghost.tilt = x < bounds.cx ? 0.1 : -0.1;

      const isGiant = ghost.kind === 'giant';
      const isScholar = ghost.kind === 'scholar';
      const isFiery = ghost.kind === 'fiery';
      const isWealthy = ghost.kind === 'wealthy';

      // Launch outward swamp mass dispersion pulse so the raised mound spreads cleanly across the whole surface
      emitSwampDispersionPulse(
        state.swampMesh,
        spawn.x + (ghost.dodgeOffsetX ?? 0),
        spawn.y,
        spawn.scale * (isGiant ? 1.24 : 1.0),
        Math.max(0.72, ghost.deathStartEmerge) * (isGiant ? 1.18 : 1.0),
        isGiant ? 1.12 : 0.96
      );

      // Gentle, natural initial catch recoil tailored to each species
      if (def.deathStyle === 'inflate-burst') {
        ghost.scaleX = isGiant ? 1.24 : 1.15;
        ghost.scaleY = isGiant ? 0.82 : 0.88;
      } else if (def.deathStyle === 'streak-shatter') {
        ghost.scaleX = 1.24;
        ghost.scaleY = 0.74;
      } else {
        ghost.scaleX = 1.22;
        ghost.scaleY = 0.78;
      }

      const { combo, comboMult, leveledUpMultiplier } = applyComboIncrement(state);
      const basePoints = ghost.points;
      const pointsAwarded = calculateCatchPoints(basePoints, combo, state.difficulty);

      let xpAwarded = 0;
      let coinsAwarded = 0;
      if (!state.rewardedGhostIds.has(ghost.id)) {
        state.rewardedGhostIds.add(ghost.id);
        const rewards =
          ghost.encounterCategory === 'rare_special'
            ? {
                expBreakdown: calculateExpWithMultipliers(
                  SPECIAL_RARE_BASE_XP,
                  state.difficulty,
                  combo
                ),
                xp: calculateExpWithMultipliers(SPECIAL_RARE_BASE_XP, state.difficulty, combo)
                  .earnedXp,
                coins: 0,
              }
            : calculateGhostCatchRewards(ghost.kind, rng, state.difficulty, combo);
        xpAwarded = rewards.xp;
        coinsAwarded = rewards.coins;
        state.runXp += xpAwarded;
        state.levelEarnedXp += xpAwarded;
        state.levelXp += xpAwarded;
        state.lastExpGain = {
          id: ++state.expGainSeq,
          ghostKind: ghost.kind,
          baseXp: rewards.expBreakdown.baseXp,
          difficulty: rewards.expBreakdown.difficulty,
          difficultyLabel: rewards.expBreakdown.difficultyLabel,
          difficultyMultiplier: rewards.expBreakdown.difficultyMultiplier,
          comboMultiplier: rewards.expBreakdown.comboMultiplier,
          earnedXp: rewards.expBreakdown.earnedXp,
        };
        state.expGainTimer = EXP_GAIN_NOTICE_DURATION;
        if (coinsAwarded > 0) {
          state.runCoins += coinsAwarded;
          state.levelEarnedCoins += coinsAwarded;
          state.coinGainTick += 1;
          state.lastCoinGain = coinsAwarded;
        }
        if (isNewGhostKind(ghost.kind)) {
          state.newGhostCounts[ghost.kind] += 1;
        }
      }

      state.score += pointsAwarded;
      state.levelScore += pointsAwarded;
      state.caughtCount += 1;
      state.levelCaught += 1;
      if (!state.isAdminTest && state.score > state.bestScore) {
        state.bestScore = state.score;
      }

      state.hitstopTimer =
        isGiant || ghost.kind === 'rare' || ghost.kind === 'fat' ? 0.024 : 0.016;
      state.shakeTrauma = Math.min(
        0.52,
        state.shakeTrauma +
          (isGiant ? 0.24 : ghost.kind === 'fat' || ghost.kind === 'rare' ? 0.17 : 0.12)
      );

      // Subtle swamp surface ripple directly beneath the caught ghost
      const surface = state.poolSurfaces.find((ps) => ps.spawnId === spawn.id);
      if (surface) {
        surface.splashImpulse = isGiant ? 1.0 : 0.78;
        surface.splashAge = 0;
      }

      const splashCount = isGiant ? 14 : ghost.kind === 'fat' ? 10 : ghost.kind === 'rare' ? 9 : 7;
      const liveCaptureX = spawn.x + (ghost.dodgeOffsetX ?? 0);
      const liveCaptureY = bounds.waterlineY;
      emitWaterSplash(
        state,
        liveCaptureX,
        liveCaptureY,
        spawn.scale * (isGiant ? 1.15 : 0.9),
        splashCount,
        PALETTE.swampSurface,
        'splash'
      );
      emitWaterSplash(
        state,
        liveCaptureX,
        liveCaptureY,
        spawn.scale * (isGiant ? 0.92 : 0.75),
        ghost.kind === 'rare' || isGiant ? 6 : 3,
        PALETTE.cream,
        'splash'
      );

      // Species-specific visual burst particles (preserved intact)
      if (isScholar) {
        emitScholarPageBurst(state, bounds.cx, bounds.cy, spawn.scale);
      } else if (isFiery) {
        emitFieryFlameBurst(state, bounds.cx, bounds.cy, spawn.scale);
      } else if (isWealthy && coinsAwarded > 0) {
        emitWealthyCoinShower(state, bounds.cx, bounds.cy, spawn.scale, coinsAwarded);
      }

      // Stage 8 cosmetic catch burst (purely visual, lightweight, non-Boss only)
      if (!ghost.isBoss && state.effectsEnabled && state.equippedEffectId) {
        spawnCosmeticCatchBurst(
          state.cosmeticEffects,
          bounds.cx,
          bounds.hitCy,
          state.equippedEffectId,
          spawn.scale
        );
      }

      // EXP-only floating capture notification: strictly once per capture, only when xpAwarded > 0
      if (xpAwarded > 0) {
        emitFloatingText(
          state,
          bounds.cx,
          Math.max(76, bounds.hitCy - bounds.ry * 0.55),
          `+${xpAwarded} Puan`,
          isScholar ? PALETTE.light : PALETTE.cream
        );
      }

      // Roll rare tap-to-collect Life & Gold drops strictly once on final lethal capture
      spawnCaptureDropsIfRolled(
        state,
        ghost,
        liveCaptureX,
        liveCaptureY,
        coinsAwarded > 0,
        rng
      );

      let leveledUpTo: number | undefined;
      if (
        !isBossLevel(state.level) &&
        state.level < getActiveMaxLevel(state.isAdminTest) &&
        state.levelTransitionTimer <= 0 &&
        state.levelXp >= state.levelRequiredXp
      ) {
        const overflowXp = Math.max(0, state.levelXp - state.levelRequiredXp);
        leveledUpTo = advanceToNextLevel(state, overflowXp);
      }

      const helperAutoCaught =
        !isPhoenixAuto && leveledUpTo === undefined
          ? processHelperValidTap(state, ghost.id)
          : undefined;
      if (leveledUpTo === undefined && helperAutoCaught?.leveledUpTo !== undefined) {
        leveledUpTo = helperAutoCaught.leveledUpTo;
      }

      return {
        hit: true,
        ghostId: ghost.id,
        ghostKind: ghost.kind,
        ghostHp: 0,
        ghostMaxHp: ghost.maxHp,
        basePoints,
        combo,
        pointsAwarded,
        xpAwarded,
        coinsAwarded,
        comboLeveledUp: leveledUpMultiplier,
        leveledUpTo,
        ...(helperAutoCaught?.bossDefeated ? { bossDefeated: true } : {}),
        ...(helperAutoCaught ? { helperAutoCaught } : {}),
        ...(isPhoenixAuto ? { phoenixAutoAttack: true } : {}),
        x: bounds.cx,
        y: bounds.cy,
      };
    }
  }

  if (isPhoenixAuto) {
    return { hit: false, basePoints: 0, combo: state.streak, pointsAwarded: 0, x, y };
  }

  // Dedicated tap-to-collect hitbox check for rare Life & Gold drops on the swamp surface.
  // Evaluated ONLY when no living ghost was hit so ghost hitboxes are never interfered with.
  const dropHitRadius = 38;
  for (let i = state.drops.length - 1; i >= 0; i--) {
    const drop = state.drops[i];
    if (drop.collected || drop.age >= drop.maxLife || state.collectedDropIds.has(drop.id)) {
      continue;
    }
    const bobOffset = Math.sin(drop.age * 3.8 + drop.bobPhase) * 4;
    const dx = x - drop.x;
    const dy = y - (drop.y + bobOffset);
    if (dx * dx + dy * dy <= dropHitRadius * dropHitRadius) {
      drop.collected = true;
      drop.collectAnim = 0.001;
      state.collectedDropIds.add(drop.id);

      let lifeRestored: boolean | undefined;
      if (drop.kind === 'life') {
        const maxLivesCap = Math.max(STARTING_RUN_LIVES, state.maxLives);
        if (state.lives < maxLivesCap) {
          state.lives = Math.min(maxLivesCap, state.lives + 1);
          state.lifeGainTick += 1;
          lifeRestored = true;
          emitRipple(state, drop.x, drop.y, 12, 62, 0.48, '#FB7185', 'pop');
          emitFloatingText(state, drop.x, Math.max(76, drop.y - 24), '+1 CAN!', '#FDA4AF');
        } else {
          // Strict max-life cap: when already at maxLives/maxLives, consume heart drop silently.
          lifeRestored = false;
        }
      } else {
        collectGoldDropAtomically(state, drop, false);
      }

      return {
        hit: true,
        basePoints: 0,
        combo: state.streak,
        pointsAwarded: 0,
        xpAwarded: 0,
        coinsAwarded: drop.kind === 'gold' ? drop.amount : 0,
        collectedDrop: {
          id: drop.id,
          kind: drop.kind,
          amount: drop.amount,
          ...(drop.kind === 'life' ? { lifeRestored } : {}),
        },
        x: drop.x,
        y: drop.y,
      };
    }
  }

  // Empty-space taps MUST NEVER decrease combo, reset multiplier, reset streak, or penalize score.
  // Subtle organic water droplets only if player tapped the swamp water itself (zero target circles/rings).
  if (y >= state.height * state.swampHorizonRatio) {
    emitWaterSplash(state, x, y, 0.42, 3, PALETTE.muted, 'splash');
  }
  return { hit: false, basePoints: 0, combo: state.streak, pointsAwarded: 0, x, y };
}

export function finishRound(state: GameState, reason: GameOverReason = 'time'): void {
  // Strictly idempotent: prevent duplicate Game Over callbacks or post-Game-Over state mutations
  if (state.phase === 'gameover') {
    return;
  }
  state.runCounter += 1;
  const isNewBest = !state.isAdminTest && state.score > 0 && state.score >= state.bestScore;
  if (!state.isAdminTest && state.score > state.bestScore) {
    state.bestScore = state.score;
  }
  const accuracy =
    state.totalTaps > 0
      ? Math.round((state.caughtCount / state.totalTaps) * 100)
      : 0;
  const maxEscapedGhosts = getMaxEscapedGhosts(state.difficulty);
  state.maxEscapedGhosts = maxEscapedGhosts;
  state.gameOverReason = reason;

  const summary: RunSummary = {
    score: state.score,
    bestScore: state.bestScore,
    isNewBest,
    difficulty: state.difficulty,
    difficultyMultiplier: getDifficultyMultiplier(state.difficulty),
    levelReached: state.level,
    caughtCount: state.caughtCount,
    missedCount: state.missedCount,
    maxCombo: state.maxCombo,
    accuracy,
    durationSec: Math.max(1, Math.round(state.elapsedTime)),
    runId: state.runCounter,
    earnedXp: state.runXp,
    earnedCoins: state.runCoins,
    earnedLives: state.runLivesCollected,
    goldDropsCollected: state.runGoldDropsCollected,
    goldDropCoins: state.runGoldDropCoins,
    maxEscapedGhosts,
    gameOverReason: reason,
    reviveUsedInSession: state.reviveUsedInSession,
    newGhostCounts: { ...state.newGhostCounts },
    isAdminTest: state.isAdminTest,
    livesRemaining: state.lives,
  };

  // Gently release any remaining ghosts back into the swamp and free all ephemeral spawn/surface entries
  for (let i = 0; i < state.ghosts.length; i++) {
    const sp = state.spawnPoints.find((s) => s.id === state.ghosts[i].spawnId);
    if (sp) {
      emitSwampDispersionPulse(state.swampMesh, sp.x, sp.y, sp.scale, 0.7, 0.85);
    }
  }
  state.ghosts = [];
  state.spawnPoints = [];
  state.poolSurfaces = [];
  state.drops = [];

  state.summary = summary;
  state.phase = 'gameover';
  if (reason === 'time') {
    state.timeRemaining = 0;
  }
  state.levelTransitionTimer = 0;
  state.levelTransitionInfo = null;
  state.newGhostUnlockTimer = 0;
  state.newGhostUnlockInfo = null;
  state.levelIntroTimer = 0;
  state.levelIntroInfo = null;
  state.bossDefeatTimer = 0;
  state.bossDefeatInfo = null;
  state.itemIntroSurgeActive = false;
  state.activeItemDemo = null;
  state.levelPlayElapsedSec = 0;
}

const ITEM_INTRO_SURGE_MAX_EXTRA_GHOSTS = 3;
const ITEM_INTRO_SURGE_SPAWN_COOLDOWN_SEC = 0.32;
const LEVEL6_MAGNET_DEMO_COIN_COUNT = 9;

function spawnTemporaryItemIntroSurgeGhost(
  state: GameState,
  rng: () => number,
  markDemo = true,
  staggerIndex = 0
): GhostEntity | null {
  const created = spawnRandomGhost(state, rng, false);
  if (!created) return null;
  created.isIntroSurgeGhost = true;
  if (markDemo) {
    created.isIntroDemoGhost = true;
  }
  created.noMissPenalty = true;
  // Preserve natural swamp emergence from spawn points (emergeProgress starts at 0, staggered smoothly;
  // NEVER pop instantly at 100% visibility).
  if (created.lifecycle === 'bubbling') {
    created.phaseDuration = Math.min(0.65, 0.12 + staggerIndex * 0.24);
  }
  return created;
}

/**
 * Stages 9 spread-out, non-overlapping real gold drops across the swamp surface
 * specifically for the Level 6 Gold Magnet interactive tutorial scene.
 * Each coin uses real drop physics/collection with `amount: 1`, stays paused while
 * awaiting Magnet activation, and never duplicates or overlaps.
 */
function stageLevel6MagnetDemoCoins(
  state: GameState,
  rng: () => number = Math.random
): number[] {
  const existingDemoIds = state.drops
    .filter((d) => d.isIntroDemoDrop && !d.collected && !state.collectedDropIds.has(d.id))
    .map((d) => d.id);
  if (existingDemoIds.length >= 8) {
    return existingDemoIds;
  }

  const horizonY = state.height * state.swampHorizonRatio;
  const minX = Math.max(48, state.width * 0.15);
  const maxX = Math.min(state.width - 48, state.width * 0.85);
  const minY = Math.min(state.height - 175, horizonY + 38);
  const maxY = Math.max(minY + 90, state.height - 118);

  // 3x3 organic scatter grid guarantees 9 clearly separated, non-overlapping coin positions
  const slots: Array<{ nx: number; ny: number }> = [
    { nx: 0.08, ny: 0.12 },
    { nx: 0.50, ny: 0.08 },
    { nx: 0.90, ny: 0.15 },
    { nx: 0.22, ny: 0.50 },
    { nx: 0.54, ny: 0.48 },
    { nx: 0.82, ny: 0.52 },
    { nx: 0.12, ny: 0.86 },
    { nx: 0.48, ny: 0.90 },
    { nx: 0.86, ny: 0.84 },
  ];

  const createdIds: number[] = [...existingDemoIds];
  const needed = Math.max(0, LEVEL6_MAGNET_DEMO_COIN_COUNT - existingDemoIds.length);
  for (let i = 0; i < needed && i < slots.length; i++) {
    const slot = slots[i];
    const jitterX = (rng() - 0.5) * 16;
    const jitterY = (rng() - 0.5) * 12;
    const x = Math.max(minX, Math.min(maxX, minX + (maxX - minX) * slot.nx + jitterX));
    const y = Math.max(minY, Math.min(maxY, minY + (maxY - minY) * slot.ny + jitterY));
    const drop = spawnDropItem(state, 'gold', x, y, 1, 0);
    drop.isIntroDemoDrop = true;
    drop.bobPhase = i * 0.72;
    createdIds.push(drop.id);
    emitRipple(state, x, y, 6, 32, 0.42, '#FDE047', 'pop');
  }
  return createdIds;
}

/**
 * Starts the temporary pre-item-intro scene buildup right before presenting a first-time
 * Level 2–6 item intro popup:
 * - Levels 2–5: stages visible level-matched demo ghosts so the player immediately sees targets.
 * - Level 6: stages 9 spread-out, non-overlapping real gold coins on the swamp surface.
 * Demo objects stay alive on screen until the player uses the item or skips the intro!
 */
export function startItemIntroSurge(
  state: GameState,
  rng: () => number = Math.random
): boolean {
  if (
    state.phase !== 'playing' ||
    state.isAdminTest ||
    isBossLevel(state.level) ||
    isBossEncounterActive(state) ||
    state.levelTransitionTimer > 0 ||
    state.bossDefeatTimer > 0
  ) {
    return false;
  }

  const gift = getLevelItemGiftForLevel(state.level);
  if (state.itemIntroSurgeActive && state.activeItemDemo?.level === state.level) {
    return true;
  }

  state.itemIntroSurgeActive = true;

  if (gift?.level === 6 && gift.abilityId === 'ability_gold_magnet') {
    const stagedDropIds = stageLevel6MagnetDemoCoins(state, rng);
    state.activeItemDemo = {
      level: 6,
      abilityId: 'ability_gold_magnet',
      phase: 'staging',
      effectElapsedSec: 0,
      stagedDropIds,
      stagedGhostIds: [],
    };
    return true;
  }

  let activeSurge = state.ghosts.filter(
    (g) => g.isIntroSurgeGhost && g.lifecycle !== 'dying'
  ).length;
  const stagedGhostIds: number[] = state.ghosts
    .filter((g) => g.isIntroDemoGhost && g.lifecycle !== 'dying')
    .map((g) => g.id);

  for (let i = 0; i < 2 && activeSurge < ITEM_INTRO_SURGE_MAX_EXTRA_GHOSTS; i++) {
    const extra = spawnTemporaryItemIntroSurgeGhost(state, rng, Boolean(gift), i);
    if (extra) {
      activeSurge += 1;
      stagedGhostIds.push(extra.id);
    }
  }
  if (gift) {
    state.activeItemDemo = {
      level: gift.level,
      abilityId: gift.abilityId,
      phase: 'staging',
      effectElapsedSec: 0,
      stagedDropIds: [],
      stagedGhostIds,
    };
  }
  state.spawnCooldown = Math.min(state.spawnCooldown, ITEM_INTRO_SURGE_SPAWN_COOLDOWN_SEC);
  return true;
}

/**
 * Called when the player taps KULLAN on the Level 2–6 Item Intro Modal.
 * Preserves ALL staged demo ghosts (L2–L5) or 9 spread gold drops (L6) visibly on screen
 * until the player actually taps the highlighted ability icon!
 * Fixes the premature temporary ghost disappearance bug completely.
 */
export function commitItemIntroUse(
  state: GameState,
  rng: () => number = Math.random
): boolean {
  const gift = getLevelItemGiftForLevel(state.level);
  if (!gift) return false;

  // Stop spawning additional surge extras while KEEPING all staged demo ghosts & coins alive
  state.itemIntroSurgeActive = false;

  if (gift.level === 6 && gift.abilityId === 'ability_gold_magnet') {
    const stagedDropIds = stageLevel6MagnetDemoCoins(state, rng);
    state.activeItemDemo = {
      level: 6,
      abilityId: 'ability_gold_magnet',
      phase: 'awaiting_use',
      effectElapsedSec: 0,
      stagedDropIds,
      stagedGhostIds: [],
    };
    return true;
  }

  // Ensure at least 2 visible demo ghosts remain on screen for L2–L5 interaction
  const liveDemoGhosts = state.ghosts.filter(
    (g) => (g.isIntroDemoGhost || g.isIntroSurgeGhost) && !g.caught && g.lifecycle !== 'dying'
  );
  for (let i = 0; i < liveDemoGhosts.length; i++) {
    const g = liveDemoGhosts[i];
    g.isIntroDemoGhost = true;
    g.noMissPenalty = true;
    // Keep already-emerging ghosts rising naturally from the swamp; only prevent sinking away prematurely
    if (g.lifecycle === 'sinking') {
      g.lifecycle = 'rising';
      g.phaseTime = 0;
      g.phaseDuration = Math.max(0.65, g.phaseDuration);
      g.opacity = 1;
    } else if (g.lifecycle === 'hovering') {
      g.phaseTime = 0;
      g.phaseDuration = Math.max(2.8, g.phaseDuration);
    }
  }
  let extraStagger = 0;
  while (liveDemoGhosts.length < 2) {
    const extra = spawnTemporaryItemIntroSurgeGhost(state, rng, true, extraStagger);
    if (!extra) break;
    extraStagger += 1;
    liveDemoGhosts.push(extra);
  }

  state.activeItemDemo = {
    level: gift.level,
    abilityId: gift.abilityId,
    phase: 'awaiting_use',
    effectElapsedSec: 0,
    stagedDropIds: [],
    stagedGhostIds: liveDemoGhosts.map((g) => g.id),
  };
  return true;
}

/**
 * Cleanly cancels any active Level 2–6 item demo (e.g. when the player clicks ATLA,
 * exits to title, or switches levels).
 * IMPORTANT: Never deletes or auto-wipes live ghosts when the player skips or completes
 * the tutorial — instead releases their demo hold flags so they remain real, tappable ghosts!
 */
export function cancelItemIntroDemo(
  state: GameState,
  _rng: () => number = Math.random
): number {
  state.activeItemDemo = null;
  state.itemIntroSurgeActive = false;
  // Remove uncollected Level 6 demo drops cleanly without crediting them
  if (state.drops.length > 0) {
    state.drops = state.drops.filter((d) => !d.isIntroDemoDrop);
  }
  let releasedCount = 0;
  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (g.isIntroDemoGhost || g.isIntroSurgeGhost) {
      g.isIntroDemoGhost = false;
      g.isIntroSurgeGhost = false;
      g.noMissPenalty = false;
      releasedCount += 1;
    }
  }
  return releasedCount;
}

/**
 * Cleanly terminates the temporary pre-item-intro ghost density surge.
 * IMPORTANT: If the player clicked KULLAN (`activeItemDemo.phase === 'awaiting_use'` or `'effect_playing'`),
 * demo ghosts & coins are preserved intact so they NEVER disappear before the item is used!
 */
export function stopItemIntroSurge(
  state: GameState,
  rng: () => number = Math.random
): number {
  const wasActive = state.itemIntroSurgeActive;
  state.itemIntroSurgeActive = false;

  // Never wipe staged demo ghosts while awaiting the player's ability tap or playing its demo effect
  if (
    state.activeItemDemo &&
    (state.activeItemDemo.phase === 'awaiting_use' ||
      state.activeItemDemo.phase === 'effect_playing')
  ) {
    return 0;
  }

  const removedSpawnIds = new Set<number>();
  let removedCount = 0;
  const keptGhosts: GhostEntity[] = [];

  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (g.isIntroSurgeGhost || g.isIntroDemoGhost) {
      removedCount += 1;
      removedSpawnIds.add(g.spawnId);
      const sp = state.spawnPoints.find((s) => s.id === g.spawnId);
      if (sp) {
        emitRipple(state, sp.x, sp.y, 10 * sp.scale, 38 * sp.scale, 0.34, PALETTE.swampSurface, 'water');
      }
    } else {
      keptGhosts.push(g);
    }
  }

  if (removedCount > 0) {
    state.ghosts = keptGhosts;
    const stillUsedSpawnIds = new Set<number>(keptGhosts.map((g) => g.spawnId));
    state.spawnPoints = state.spawnPoints.filter(
      (sp) => !removedSpawnIds.has(sp.id) || stillUsedSpawnIds.has(sp.id)
    );
    state.poolSurfaces = state.poolSurfaces.filter(
      (ps) => !removedSpawnIds.has(ps.spawnId) || stillUsedSpawnIds.has(ps.spawnId)
    );
  }

  if (
    (wasActive || removedCount > 0) &&
    (state.phase === 'playing' || state.phase === 'paused') &&
    !isBossLevel(state.level)
  ) {
    const cfg = getLevelConfig(state.level, state.difficulty, undefined, getWeightOptions(state));
    state.spawnCooldown = Math.max(0.24, computeNextSpawnDelay(cfg, rng));
  }

  return removedCount;
}

function updatePoolsAndAmbientBubbles(
  state: GameState,
  dt: number,
  rng: () => number
): number {
  let poppedAmbientBubbles = 0;

  // 1) Continuous ambient random swamp bubbles across the lower bog surface
  state.ambientBubbleCooldown -= dt;
  if (state.ambientBubbleCooldown <= 0) {
    spawnAmbientBubble(state, rng);
    state.ambientBubbleCooldown = 0.22 + rng() * 0.34;
  }

  const horizonY = state.height * state.swampHorizonRatio;
  let attractors: ReturnType<typeof buildSwampAttractors> = [];
  if (state.ghosts.length > 0 && state.spawnPoints.length > 0) {
    const spawnById = new Map<number, SpawnPoint>();
    for (let i = 0; i < state.spawnPoints.length; i++) {
      spawnById.set(state.spawnPoints[i].id, state.spawnPoints[i]);
    }
    const surfaceById = new Map<number, PoolSurfaceState>();
    for (let i = 0; i < state.poolSurfaces.length; i++) {
      surfaceById.set(state.poolSurfaces[i].spawnId, state.poolSurfaces[i]);
    }
    attractors = buildSwampAttractors(
      state.ghosts,
      spawnById,
      surfaceById,
      state.height,
      horizonY,
      state.width
    );
  }

  // Advance the global 2D vertex deformation mesh & velocity field every frame (smooth inertia)
  const simTime =
    state.phase === 'playing'
      ? state.elapsedTime
      : state.mistMotes.length > 0
      ? state.mistMotes[0].phase / 1.4
      : state.elapsedTime;
  stepSwampDeformationMesh(
    state.swampMesh,
    state.width,
    state.height,
    horizonY,
    simTime,
    dt,
    attractors
  );

  // Advect minimalist surface flecks across the ENTIRE swamp basin in full 2D (up, down, left, right)
  const swampH = Math.max(80, state.height - horizonY);
  for (let i = 0; i < state.surfaceFlecks.length; i++) {
    const f = state.surfaceFlecks[i];
    const sample = sampleSwampMesh(state.swampMesh, f.x, f.y);
    const homeX = f.homeNx * state.width;
    const homeY = horizonY + f.homeNy * swampH;
    // Gentle spring return toward rest home when idle; overpowered cleanly by active 2D liquid flow
    const restPullX = (homeX - f.x) * 0.36;
    const restPullY = (homeY - f.y) * 0.40;
    const calmDriftX = Math.sin(simTime * 0.65 + f.phase) * 4.8;

    f.x += (sample.flowVx * 0.86 + restPullX + calmDriftX) * dt;
    f.y += (sample.flowVy * 0.94 + restPullY) * dt;

    // Recycle flecks softly back to their outer marsh home once drawn right into an active ghost core
    for (let a = 0; a < attractors.length; a++) {
      const attr = attractors[a];
      if (attr.pullStrength <= 0.15) continue;
      const ddx = f.x - attr.x;
      const ddy = f.y - attr.y;
      if (ddx * ddx + ddy * ddy < 22 * 22) {
        f.x = homeX;
        f.y = homeY;
        break;
      }
    }

    const liveHorizon = sampleSwampMeshHorizonY(state.swampMesh, f.x);
    f.x = Math.max(18, Math.min(state.width - 18, f.x));
    f.y = Math.max(liveHorizon + 12, Math.min(state.height - 14, f.y));
  }

  for (let i = 0; i < state.ambientBubbles.length; i++) {
    const b = state.ambientBubbles[i];
    if (!b.active) continue;
    b.life += dt;
    const t = b.life / b.maxLife;
    if (t >= 1) {
      b.active = false;
      continue;
    }
    if (t < 0.82) {
      const growT = easeOutCubic(t / 0.82);
      b.radius = lerp(1.2, b.maxRadius, growT);
      // Drift ambient bubbles organically across the entire swamp via the 2D mesh flow velocity
      // (covers both inward emergence gathering AND post-catch outward dispersion waves!)
      const sample = sampleSwampMesh(state.swampMesh, b.x, b.y);
      if (Math.abs(sample.flowVx) > 0.1 || Math.abs(sample.flowVy) > 0.1) {
        b.x = Math.max(16, Math.min(state.width - 16, b.x + sample.flowVx * dt * 0.88));
        const liveHorizon = sampleSwampMeshHorizonY(state.swampMesh, b.x);
        const minBubbleY = Math.max(horizonY + 14, liveHorizon + 12);
        b.y = Math.max(
          minBubbleY,
          Math.min(state.height - 14, b.y + sample.flowVy * dt * 0.62)
        );
      }
    } else if (!b.popped) {
      b.popped = true;
      poppedAmbientBubbles += 1;
      emitRipple(
        state,
        b.x,
        b.y,
        b.maxRadius * 0.8,
        b.maxRadius * 2.9,
        0.38,
        PALETTE.light,
        'water'
      );
      // Two tiny splash specks when an ambient swamp bubble pops
      for (const dir of [-1, 1]) {
        emitParticle(
          state,
          b.x + dir * b.maxRadius * 0.4,
          b.y - 1,
          dir * (14 + rng() * 14),
          -26 - rng() * 18,
          1.7,
          0.26,
          160,
          PALETTE.light,
          'splash'
        );
      }
    }
  }

  // 2) Particles
  for (let i = 0; i < state.particles.length; i++) {
    const p = state.particles[i];
    if (!p.active) continue;
    p.life += dt;
    if (p.life >= p.maxLife) {
      p.active = false;
      continue;
    }
    if (p.kind === 'coin' && p.targetX !== undefined && p.targetY !== undefined && p.life > 0.24) {
      // Smooth arc from swamp burst into the top-right HUD coin balance
      const pull = Math.min(1, dt * 8.5);
      p.x += (p.targetX - p.x) * pull;
      p.y += (p.targetY - p.y) * pull;
      p.rotation = (p.rotation ?? 0) + (p.spin ?? 8) * dt;
      continue;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'page') {
      p.x += Math.sin(p.life * 8.5 + p.radius) * 32 * dt;
      p.vx *= Math.pow(0.28, dt);
      p.rotation = (p.rotation ?? 0) + (p.spin ?? 2.5) * dt;
    } else if (p.kind === 'coin') {
      p.rotation = (p.rotation ?? 0) + (p.spin ?? 8) * dt;
    } else if (p.kind === 'burst') {
      const drag = Math.pow(0.18, dt);
      p.vx *= drag;
      p.vy *= drag;
    }
  }

  // 3) Water & pop ripples
  for (let i = 0; i < state.ripples.length; i++) {
    const r = state.ripples[i];
    if (!r.active) continue;
    r.life += dt;
    if (r.life >= r.maxLife) {
      r.active = false;
      continue;
    }
    const speed = r.shape === 'pop' ? 11 : 6.8;
    r.radiusX = r.radiusX + (r.maxRadiusX - r.radiusX) * Math.min(1, dt * speed);
    r.radiusY = r.shape === 'pop' ? r.radiusX : r.radiusX * 0.33;
  }

  // 4) Floating score texts
  for (let i = 0; i < state.floatingTexts.length; i++) {
    const ft = state.floatingTexts[i];
    if (!ft.active) continue;
    ft.life += dt;
    if (ft.life >= ft.maxLife) {
      ft.active = false;
      continue;
    }
    ft.y += ft.vy * dt;
    ft.vy *= Math.pow(0.25, dt);
  }

  // 5) Drifting pale-cream / off-white atmospheric swamp motes
  for (let i = 0; i < state.mistMotes.length; i++) {
    const m = state.mistMotes[i];
    m.phase += dt * 1.4;
    m.nx = (m.nx + m.speedX * dt + 1) % 1;
    m.ny += Math.sin(m.phase * 0.7) * m.speedY * dt;
    if (m.ny < 0.14) m.ny = 0.14;
    if (m.ny > 0.86) m.ny = 0.86;
  }

  return poppedAmbientBubbles;
}

/**
 * Updates ephemeral swamp surface deformations where ghosts are emerging, hovering, or closing:
 * - tremor: localized organic upward swell just before ghost emergence ('bubbling')
 * - parting: opens smoothly left & right as ghost rises, stays parted while hovering,
 *            and closes seamlessly back to flat swamp water once the ghost sinks or vanishes
 * - emergeProgress: mirrors ghost emergence for continuous liquid-substance base blending
 * Automatically prunes closed surfaces and their ephemeral coordinates so zero traces remain.
 */
function updatePoolSurfaces(state: GameState, dt: number): void {
  const ghostBySpawn = new Map<number, GhostEntity>();
  for (let i = 0; i < state.ghosts.length; i++) {
    ghostBySpawn.set(state.ghosts[i].spawnId, state.ghosts[i]);
  }

  const activeSurfaces: PoolSurfaceState[] = [];
  const keepSpawnIds = new Set<number>();

  for (let i = 0; i < state.poolSurfaces.length; i++) {
    const surface = state.poolSurfaces[i];
    const ghost = ghostBySpawn.get(surface.spawnId);

    let targetTremor = 0;
    let targetParting = 0;
    let targetEmerge = 0;

    if (ghost) {
      surface.isApproaching = ghost.movementMode === 'approach';
      if (ghost.lifecycle === 'bubbling') {
        const p = Math.min(1, ghost.phaseTime / Math.max(0.01, ghost.phaseDuration));
        // Localized organic upward mound right before ghost breaks the surface
        targetTremor = 0.28 + p * 0.72;
        targetParting = p > 0.76 ? ((p - 0.76) / 0.24) * 0.18 : 0;
        targetEmerge = 0;
      } else if (ghost.movementMode === 'approach' && ghost.lifecycle !== 'dying' && ghost.lifecycle !== 'sinking') {
        const emerge = Math.max(0, Math.min(1, ghost.emergeProgress));
        targetTremor = ghost.lifecycle === 'rising' ? Math.sin(emerge * Math.PI) * 0.45 : 0;
        targetParting = (ghost.approach?.wakeStrength ?? 0.6) * emerge;
        targetEmerge = emerge;
      } else if (ghost.lifecycle === 'rising') {
        const p = Math.min(1, ghost.phaseTime / Math.max(0.01, ghost.phaseDuration));
        const emerge = Math.max(0, Math.min(1, ghost.emergeProgress));
        // Subtle swelling tremor builds smoothly with initial ripples, then settles as ghost clears surface
        targetTremor = Math.sin(Math.min(1, p * 1.2) * Math.PI) * 0.56;
        // Surface parts smoothly from 0 -> 0.96 around the continuously rising ghost
        targetParting = Math.min(0.96, emerge * 0.96);
        targetEmerge = emerge;
      } else if (ghost.lifecycle === 'hovering') {
        targetTremor = 0;
        targetParting = 0.92;
        targetEmerge = 1;
      } else if (ghost.lifecycle === 'sinking') {
        // Surface glides smoothly back together as the ghost slips down into the swamp
        targetTremor = 0.12 * ghost.emergeProgress;
        targetParting = Math.max(0, ghost.emergeProgress * 0.94);
        targetEmerge = Math.max(0, ghost.emergeProgress);
      } else if (ghost.lifecycle === 'dying') {
        const p = Math.min(1, ghost.phaseTime / Math.max(0.01, ghost.phaseDuration));
        targetTremor = 0.22 * (1 - p);
        targetParting = Math.max(0, (1 - p) * 0.74);
        targetEmerge = Math.max(0, ghost.emergeProgress);
      }
    }

    const tremorRate = targetTremor > surface.tremor ? 12 : 7;
    const partRate = targetParting > surface.parting ? 11 : 6.5;
    const emergeRate = targetEmerge > surface.emergeProgress ? 14 : 9;

    surface.tremor += (targetTremor - surface.tremor) * Math.min(1, dt * tremorRate);
    surface.parting += (targetParting - surface.parting) * Math.min(1, dt * partRate);
    surface.emergeProgress +=
      (targetEmerge - surface.emergeProgress) * Math.min(1, dt * emergeRate);

    if (surface.tremor < 0.004 && targetTremor === 0) surface.tremor = 0;
    if (surface.parting < 0.004 && targetParting === 0) surface.parting = 0;
    if (surface.emergeProgress < 0.004 && targetEmerge === 0) surface.emergeProgress = 0;

    if (surface.splashImpulse > 0) {
      surface.splashAge += dt;
      surface.splashImpulse = Math.max(0, surface.splashImpulse - dt * 2.1);
    }

    const stillActive =
      Boolean(ghost) ||
      surface.tremor > 0.004 ||
      surface.parting > 0.004 ||
      surface.emergeProgress > 0.004 ||
      surface.splashImpulse > 0.004;

    if (stillActive) {
      activeSurfaces.push(surface);
      keepSpawnIds.add(surface.spawnId);
    }
  }

  state.poolSurfaces = activeSurfaces;
  if (state.spawnPoints.length !== keepSpawnIds.size) {
    state.spawnPoints = state.spawnPoints.filter((sp) => keepSpawnIds.has(sp.id));
  }
}

export function stepGame(
  state: GameState,
  rawDt: number,
  rng: () => number = Math.random
): GameStepEvents {
  const dt = Math.max(0, Math.min(rawDt, MAX_FRAME_DT));
  const events: GameStepEvents = {
    spawnedBubbles: 0,
    poppedAmbientBubbles: 0,
    emergedGhosts: 0,
    emergedKinds: [],
    bossEmerged: false,
    burstGhosts: 0,
    splashdownKinds: [],
    sankGhosts: 0,
    leveledUpTo: null,
    endedRound: false,
  };

  if (state.phase === 'paused') {
    return events;
  }

  state.shakeTrauma = Math.max(0, state.shakeTrauma - dt * 2.5);
  state.comboPulse = Math.max(0, state.comboPulse - dt * 2.2);
  if (state.bossAttackFlash > 0) {
    state.bossAttackFlash = Math.max(0, state.bossAttackFlash - dt);
  }
  if (state.comboBreakTimer > 0) {
    state.comboBreakTimer = Math.max(0, state.comboBreakTimer - dt);
  }
  if (state.comboLevelUpTimer > 0) {
    state.comboLevelUpTimer = Math.max(0, state.comboLevelUpTimer - dt);
  }
  if (state.newGhostUnlockTimer > 0) {
    state.newGhostUnlockTimer = Math.max(0, state.newGhostUnlockTimer - dt);
    if (state.newGhostUnlockTimer <= 0) {
      state.newGhostUnlockInfo = null;
    }
  }
  if (state.levelIntroTimer > 0) {
    state.levelIntroTimer = Math.max(0, state.levelIntroTimer - dt);
    if (state.levelIntroTimer <= 0) {
      state.levelIntroInfo = null;
    }
  }
  if (state.expGainTimer > 0) {
    state.expGainTimer = Math.max(0, state.expGainTimer - dt);
    if (state.expGainTimer <= 0) {
      state.lastExpGain = null;
    }
  }
  if (state.helperCompanion.lastAutoCatchFlashTimer > 0) {
    state.helperCompanion.lastAutoCatchFlashTimer = Math.max(
      0,
      state.helperCompanion.lastAutoCatchFlashTimer - dt
    );
  }
  stepHelperAttackFx(state.helperCompanion, dt);
  stepCosmeticEffects(state.cosmeticEffects, dt, state.effectsEnabled);
  for (let i = 0; i < state.ghosts.length; i++) {
    const g = state.ghosts[i];
    if (g.hitFlash > 0) {
      g.hitFlash = Math.max(0, g.hitFlash - dt);
    }
    if (g.hitRecoilTimer > 0) {
      g.hitRecoilTimer = Math.max(0, g.hitRecoilTimer - dt);
    }
    if ((g.attackTimer ?? 0) > 0) {
      g.attackTimer = Math.max(0, (g.attackTimer ?? 0) - dt);
    }
    if ((g.retreatTimer ?? 0) > 0) {
      g.retreatTimer = Math.max(0, (g.retreatTimer ?? 0) - dt);
    }
    if ((g.dodgeCooldown ?? 0) > 0) {
      g.dodgeCooldown = Math.max(0, (g.dodgeCooldown ?? 0) - dt);
    }
    if ((g.helperFreezeTimer ?? 0) > 0) {
      g.helperFreezeTimer = Math.max(0, (g.helperFreezeTimer ?? 0) - dt);
    }
    if ((g.helperSlowTimer ?? 0) > 0) {
      g.helperSlowTimer = Math.max(0, (g.helperSlowTimer ?? 0) - dt);
    }
    if ((g.helperStunTimer ?? 0) > 0) {
      g.helperStunTimer = Math.max(0, (g.helperStunTimer ?? 0) - dt);
    }
    if (g.kind === 'wealthy') {
      g.coinOrbitPhase = (g.coinOrbitPhase ?? 0) + dt * 2.7;
    }
    if (g.kind === 'scholar') {
      // Smooth periodic head lift peeking over the book at the player
      const peekWave = Math.sin(g.age * 2.1 + g.wobbleSeed);
      g.scholarPeek = Math.max(0, Math.min(1, (peekWave + 0.15) * 0.85));
    }
  }

  events.poppedAmbientBubbles = updatePoolsAndAmbientBubbles(state, dt, rng);
  updatePoolSurfaces(state, dt);

  if (state.phase === 'gameover') {
    return events;
  }

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return events;
  }

  const isTitle = state.phase === 'title';
  const inLevelPreparation = state.phase === 'playing' && state.levelPrepTimer > 0;
  const awaitingModalHold =
    state.phase === 'playing' && Boolean(state.awaitingLevelCompleteModal);
  const inLevelCompleteRetreat =
    state.phase === 'playing' && state.levelCompleteRetreatTimer > 0;
  const inLevelTransition =
    state.phase === 'playing' &&
    (state.levelTransitionTimer > 0 || inLevelCompleteRetreat || awaitingModalHold);
  let inBossDefeat = state.phase === 'playing' && state.bossDefeatTimer > 0;

  let finishedPreparationNow = false;
  if (state.phase === 'playing') {
    state.elapsedTime += dt;
    if (!inLevelPreparation && !inLevelTransition && !inBossDefeat) {
      state.levelPlayElapsedSec += dt;
    }
    if (inLevelPreparation) {
      state.levelPrepTimer = Math.max(0, state.levelPrepTimer - dt);
      if (state.levelPrepTimer <= 0) {
        finishedPreparationNow = true;
      }
    } else if (inLevelCompleteRetreat) {
      state.levelCompleteRetreatTimer = Math.max(0, state.levelCompleteRetreatTimer - dt);
    } else if (awaitingModalHold) {
      // Hold arena frozen (zero timer drain, zero spawns) until LevelCompleteModal opens & player advances
    } else if (inBossDefeat) {
      state.bossDefeatTimer = Math.max(0, state.bossDefeatTimer - dt);
      if (state.bossDefeatTimer <= 0) {
        state.bossDefeatInfo = null;
        inBossDefeat = false;
        if (state.level >= getActiveMaxLevel(state.isAdminTest)) {
          finishRound(state, 'completed');
          events.endedRound = true;
          return events;
        }
        events.leveledUpTo = advanceToNextLevel(state, state.levelXp);
      }
    } else if (inLevelTransition) {
      state.levelTransitionTimer = Math.max(0, state.levelTransitionTimer - dt);
      if (state.levelTransitionTimer <= 0) {
        state.levelTransitionInfo = null;
        if (isBossLevel(state.level) && !getActiveBoss(state)) {
          spawnBossForLevel(state, rng);
          events.spawnedBubbles += 1;
          state.spawnCooldown = 99;
        } else {
          state.spawnCooldown = 0.08;
        }
      }
    } else {
      state.timeRemaining = Math.max(0, state.timeRemaining - dt);
      // Boss pacing timer NEVER auto-defeats a Boss, NEVER reduces Boss HP, and NEVER causes premature Game Over.
      if (state.timeRemaining <= 0 && !isBossEncounterActive(state)) {
        finishRound(state, 'time');
        events.endedRound = true;
        return events;
      }
    }
  }

  // Step active ability timers & cooldowns (only while playing and not in pre-level preparation)
  if (state.phase === 'playing' && !inLevelPreparation) {
    const ab = state.abilities;
    if (ab.lanternRemaining > 0) {
      ab.lanternRemaining = Math.max(0, ab.lanternRemaining - dt);
    }
    if (ab.hourglassRemaining > 0) {
      ab.hourglassRemaining = Math.max(0, ab.hourglassRemaining - dt);
    }
    if (ab.netRemaining > 0) {
      ab.netRemaining = Math.max(0, ab.netRemaining - dt);
      if (ab.netRemaining <= 0) {
        ab.nettedGhostId = null;
      }
    }
    if (ab.shieldRemaining > 0) {
      ab.shieldRemaining = Math.max(0, ab.shieldRemaining - dt);
      if (ab.shieldRemaining <= 0) {
        ab.shieldBlocksRemaining = 0;
      }
    }
    if (ab.magnetRemaining > 0) {
      ab.magnetRemaining = Math.max(0, ab.magnetRemaining - dt);
    }
    if (ab.shieldBlockFlashTimer > 0) {
      ab.shieldBlockFlashTimer = Math.max(0, ab.shieldBlockFlashTimer - dt);
    }
    if (
      ab.netTargetingActive &&
      (state.levelCompleteRetreatTimer > 0 ||
        state.levelTransitionTimer > 0 ||
        state.bossDefeatTimer > 0 ||
        state.lives <= 0)
    ) {
      ab.netTargetingActive = false;
    }
    for (let i = 0; i < ABILITY_IDS.length; i++) {
      const id = ABILITY_IDS[i];
      if (ab.cooldowns[id] > 0) {
        ab.cooldowns[id] = Math.max(0, ab.cooldowns[id] - dt);
      }
    }
  } else if (state.abilities.netTargetingActive) {
    state.abilities.netTargetingActive = false;
  }

  // Advance active tap-to-collect rare Life & Gold drops (plus Gold Magnet pull without generating/multiplying gold)
  if (state.drops.length > 0) {
    const magnetActive = state.phase === 'playing' && state.abilities.magnetRemaining > 0;
    const magnetTargetX = state.width * 0.72;
    const magnetTargetY = Math.max(66, state.height * 0.11);
    const awaitingDemoUse = state.activeItemDemo?.phase === 'awaiting_use';
    const activeDrops: SwampDropItem[] = [];
    for (let i = 0; i < state.drops.length; i++) {
      const d = state.drops[i];
      if (d.collected) {
        d.collectAnim += dt * 3.4;
        if (d.collectAnim < 1) {
          activeDrops.push(d);
        }
      } else if (
        magnetActive &&
        d.kind === 'gold' &&
        d.age < d.maxLife &&
        !state.collectedDropIds.has(d.id)
      ) {
        if ((d.magnetDelaySec ?? 0) > 0) {
          d.magnetDelaySec = Math.max(0, (d.magnetDelaySec ?? 0) - dt);
          activeDrops.push(d);
          continue;
        }
        // Altın Mıknatısı: smoothly pulls existing active (non-expired) gold drops and collects exact original amount
        const dx = magnetTargetX - d.x;
        const dy = magnetTargetY - d.y;
        const dist = Math.hypot(dx, dy);
        const pullStep = 620 * dt;
        if (dist <= Math.max(34, pullStep)) {
          d.x = magnetTargetX;
          d.y = magnetTargetY;
          d.collected = true;
          d.collectAnim = 0.001;
          state.collectedDropIds.add(d.id);
          collectGoldDropAtomically(state, d, true);
          activeDrops.push(d);
        } else {
          d.x += (dx / dist) * pullStep;
          d.y += (dy / dist) * pullStep;
          activeDrops.push(d);
        }
      } else {
        // Pause expiry timer on staged Level 6 demo coins while awaiting the player's Magnet tap
        if (!(d.isIntroDemoDrop && (awaitingDemoUse || state.activeItemDemo?.phase === 'staging'))) {
          d.age += dt;
        }
        if (d.age < d.maxLife) {
          activeDrops.push(d);
        } else {
          // Permanently retire expired drops so they can never reactivate or grant rewards
          state.collectedDropIds.add(d.id);
        }
      }
    }
    state.drops = activeDrops;
  }

  // Advance Level 2–6 interactive demo tracking AFTER the player activated the item.
  // CRITICAL: Never auto-delete or auto-banish live ghosts! Let each item's real gameplay
  // effect run while every live ghost remains 100% tappable and destroyable by the player.
  if (state.phase === 'playing' && state.activeItemDemo?.phase === 'effect_playing') {
    const demo = state.activeItemDemo;
    demo.effectElapsedSec += dt;

    if (demo.abilityId === 'ability_magic_lantern') {
      if (state.abilities.lanternRemaining <= 0 || demo.effectElapsedSec >= 1.2) {
        state.activeItemDemo = null;
      }
    } else if (demo.abilityId === 'ability_hourglass') {
      if (state.abilities.hourglassRemaining <= 0 || demo.effectElapsedSec >= 1.5) {
        state.activeItemDemo = null;
      }
    } else if (demo.abilityId === 'ability_magic_net') {
      if (
        state.abilities.netRemaining <= 0 ||
        state.abilities.nettedGhostId === null ||
        demo.effectElapsedSec >= 1.5
      ) {
        state.activeItemDemo = null;
      }
    } else if (demo.abilityId === 'ability_swamp_shield') {
      if (state.abilities.shieldRemaining <= 0 || demo.effectElapsedSec >= 1.2) {
        state.activeItemDemo = null;
      }
    } else if (demo.abilityId === 'ability_gold_magnet') {
      const remainingDemoCoins = state.drops.some(
        (d) => d.isIntroDemoDrop && !d.collected && !state.collectedDropIds.has(d.id)
      );
      if (!remainingDemoCoins || demo.effectElapsedSec >= 3.2) {
        state.activeItemDemo = null;
      }
    }
  }

  const cfg = getLevelConfig(state.level, state.difficulty);
  const survivors: GhostEntity[] = [];
  const lanternFrozen = state.phase === 'playing' && state.abilities.lanternRemaining > 0;
  const hourglassActive = state.phase === 'playing' && state.abilities.hourglassRemaining > 0;
  const activeNetGhostId =
    state.phase === 'playing' && state.abilities.netRemaining > 0
      ? state.abilities.nettedGhostId
      : null;

  // Clear Magic Net if the netted ghost was caught or already removed
  if (activeNetGhostId !== null) {
    const netTarget = state.ghosts.find(
      (g) => g.id === activeNetGhostId && !g.caught && g.lifecycle !== 'dying'
    );
    if (!netTarget) {
      state.abilities.nettedGhostId = null;
      state.abilities.netRemaining = 0;
    }
  }

  for (let i = 0; i < state.ghosts.length; i++) {
    const ghost = state.ghosts[i];
    const spawn = state.spawnPoints.find((sp) => sp.id === ghost.spawnId);
    const def = getCharacterDefinition(ghost.kind);

    const isNettedSingleGhost =
      activeNetGhostId !== null &&
      ghost.id === activeNetGhostId &&
      !ghost.isBoss &&
      !ghost.caught &&
      ghost.lifecycle !== 'dying';
    const isHelperFrozen =
      !ghost.ambient &&
      !ghost.caught &&
      ghost.lifecycle !== 'dying' &&
      !inLevelCompleteRetreat &&
      (ghost.helperFreezeTimer ?? 0) > 0;
    const isHelperStunned =
      !ghost.ambient &&
      !ghost.caught &&
      ghost.lifecycle !== 'dying' &&
      !inLevelCompleteRetreat &&
      (ghost.helperStunTimer ?? 0) > 0;
    const isHelperSlowed =
      !ghost.ambient &&
      !ghost.caught &&
      ghost.lifecycle !== 'dying' &&
      !inLevelCompleteRetreat &&
      (ghost.helperSlowTimer ?? 0) > 0;
    const allowNaturalLanternEmerge =
      lanternFrozen &&
      Boolean(ghost.lanternAllowEmerge) &&
      !ghost.caught &&
      !ghost.ambient &&
      ghost.lifecycle !== 'dying' &&
      (ghost.movementMode === 'approach'
        ? ghost.emergeProgress < 0.96 && (ghost.approach?.progress ?? 0) < 0.22
        : ghost.lifecycle === 'bubbling' || ghost.lifecycle === 'rising');

    if (ghost.lanternAllowEmerge && (!lanternFrozen || !allowNaturalLanternEmerge)) {
      ghost.lanternAllowEmerge = false;
    }

    const isGhostFrozen =
      ghost.lifecycle !== 'dying' &&
      !ghost.ambient &&
      !inLevelCompleteRetreat &&
      ((lanternFrozen && !allowNaturalLanternEmerge) ||
        isNettedSingleGhost ||
        isHelperFrozen ||
        isHelperStunned);

    const ghostDt =
      ghost.lifecycle === 'dying'
        ? dt
        : isGhostFrozen
        ? 0
        : hourglassActive && !ghost.ambient
        ? dt * HOURGLASS_SPEED_MULTIPLIER * (isHelperSlowed ? 0.65 : 1)
        : isHelperSlowed
        ? dt * 0.5
        : dt;

    ghost.age += ghostDt;
    ghost.phaseTime += ghostDt;
    const progress = Math.min(1, ghost.phaseTime / Math.max(0.001, ghost.phaseDuration));

    if (isGhostFrozen) {
      survivors.push(ghost);
      continue;
    }

    if (ghost.lifecycle === 'bubbling') {
      ghost.emergeProgress = 0;
      ghost.offsetX = 0;
      ghost.offsetY = 0;
      ghost.opacity = 1;
      if (spawn && Math.floor((ghost.phaseTime - ghostDt) * 11) !== Math.floor(ghost.phaseTime * 11)) {
        const bubbleX = spawn.x + (rng() - 0.5) * spawn.poolRadiusX * 0.85;
        const liveTopY = sampleSwampMeshHorizonY(state.swampMesh, bubbleX);
        const bubbleY = Math.max(
          spawn.y + (rng() - 0.5) * spawn.poolRadiusY * 0.45,
          liveTopY + 4
        );
        emitParticle(
          state,
          bubbleX,
          bubbleY,
          (rng() - 0.5) * 14,
          -18 - rng() * 14,
          (2.6 + rng() * 2.8) * spawn.scale,
          0.32,
          -10,
          ghost.kind === 'rare' || ghost.kind === 'wealthy' ? PALETTE.cream : PALETTE.light,
          'bubble'
        );
      }
      if (progress >= 1) {
        ghost.lifecycle = 'rising';
        ghost.phaseTime = 0;
        if (ghost.kind === 'prankster' && ghost.prankStage === 'fake_wait') {
          ghost.prankStage = 'real';
        }
        if (ghost.isBoss && ghost.boss) {
          ghost.phaseDuration = ghost.boss.approachDuration;
          ghost.scaleX = 0.94;
          ghost.scaleY = 1.06;
          events.emergedGhosts += 1;
          events.bossEmerged = true;
          if (spawn) {
            emitWaterSplash(
              state,
              spawn.x,
              spawn.y,
              spawn.scale * 1.15,
              10,
              PALETTE.cream,
              'splash'
            );
          }
        } else {
          ghost.phaseDuration =
            ghost.movementMode === 'approach'
              ? computeContinuousEmergeDuration(cfg, def, ghost.speedMultiplier || 1, false)
              : computeContinuousEmergeDuration(cfg, def, ghost.speedMultiplier || 1, Boolean(ghost.ambient));
          ghost.scaleX = 0.96;
          ghost.scaleY = 1.04;
          events.emergedGhosts += 1;
          if (!ghost.ambient) {
            events.emergedKinds.push(ghost.kind);
          }
        }
      }
      survivors.push(ghost);
    } else if (
      ghost.isBoss &&
      ghost.boss &&
      ghost.lifecycle !== 'sinking' &&
      ghost.lifecycle !== 'dying'
    ) {
      const bossStep = stepBossApproach(ghost, spawn, state.width, state.height, ghostDt);
      if (bossStep.enteredWindup && spawn) {
        // Subtle telegraph ripple at Boss base so player clearly anticipates the forward attack
        emitRipple(
          state,
          spawn.x,
          spawn.y,
          Math.max(14, 18 * spawn.scale),
          Math.max(58, 86 * spawn.scale),
          0.55,
          '#FCA5A5',
          'water'
        );
      }
      if (bossStep.bossAttackLanded) {
        const attackRes = registerBossAttack(state, ghost, spawn, inLevelTransition);
        if (attackRes.attacked) {
          events.sankGhosts += 1;
          events.bossAttacked = true;
          events.bossEscaped = true;
        }
        if (attackRes.triggeredGameOver) {
          events.endedRound = true;
          return events;
        }
      }
      if (
        spawn &&
        ghost.lifecycle === 'rising' &&
        ghost.boss.reemergeDelay <= 0 &&
        Math.floor((ghost.age - dt) * 3.0) !== Math.floor(ghost.age * 3.0)
      ) {
        emitRipple(
          state,
          spawn.x,
          spawn.y,
          Math.max(8, 12 * spawn.scale),
          Math.max(36, 62 * spawn.scale),
          0.9,
          PALETTE.cream,
          'water'
        );
      }
      survivors.push(ghost);
    } else if (
      ghost.movementMode === 'approach' &&
      ghost.lifecycle !== 'dying' &&
      !(ghost.lifecycle === 'sinking' && ghost.approach?.approachStage !== 'retreating')
    ) {
      // Gently slow forward depth travel during active Tap-1 dodge or claw-attack animations so Tap 2 stays fair
      const inSpecialReaction =
        (ghost.kind === 'fiery' && (ghost.fieryDodgeTimer ?? 0) > 0) ||
        (ghost.kind === 'scary' && (ghost.attackTimer ?? 0) > 0);
      const effectiveApproachDt = inSpecialReaction ? ghostDt * 0.22 : ghostDt;
      const { passedPlayer, strikeLanded, enteredRetreat, retreatPulse } = stepApproachGhost(
        ghost,
        spawn,
        state.width,
        state.height,
        effectiveApproachDt
      );
      if (ghost.kind === 'fiery' && spawn) {
        stepFieryProximityDodge(state, ghost, spawn, ghostDt, rng);
      }
      if (ghost.kind === 'scary' && (ghost.retreatTimer ?? 0) > 0) {
        const retreatT = Math.min(1, (ghost.retreatTimer ?? 0) / 0.46);
        ghost.offsetY += Math.sin(retreatT * Math.PI) * 10;
      }

      // Foreground strike lunge impact: triggers strictly ONE escape event via existing registerGhostMiss.
      // The subsequent downward sink ('retreating') is visual-only and NEVER counts as a second escape.
      if (strikeLanded && !ghost.missHandled) {
        const strikeMiss = registerGhostMiss(state, ghost, inLevelTransition);
        if (strikeMiss.shieldBlocked) {
          events.shieldBlockedEscape = true;
        }
        if (strikeMiss.missed) {
          events.sankGhosts += 1;
          state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.34);
          state.bossAttackFlash = Math.max(state.bossAttackFlash, 0.24);
          if (spawn) {
            emitRipple(
              state,
              spawn.x + (ghost.dodgeOffsetX ?? 0),
              Math.max(96, spawn.y - 42 * spawn.scale),
              14 * spawn.scale,
              92 * spawn.scale,
              0.42,
              '#F87171',
              'pop'
            );
          }
        }
        if (strikeMiss.triggeredGameOver) {
          events.endedRound = true;
          return events;
        }
      }

      if (
        !passedPlayer &&
        spawn &&
        (enteredRetreat ||
          retreatPulse ||
          (ghost.lifecycle === 'rising' &&
            Math.floor((ghost.age - ghostDt) * 3.0) !== Math.floor(ghost.age * 3.0)))
      ) {
        emitRipple(
          state,
          spawn.x + (ghost.dodgeOffsetX ?? 0),
          spawn.y,
          Math.max(6, (enteredRetreat ? 12 : 10) * spawn.scale),
          Math.max(30, (enteredRetreat ? 58 : 50) * spawn.scale),
          enteredRetreat ? 0.95 : 0.85,
          ghost.kind === 'wealthy' ? PALETTE.cream : PALETTE.light,
          'water'
        );
      }
      // Prevent staged Level 2–5 interactive demo approaching ghosts from striking/escaping before item tap
      const holdDemoApproach =
        Boolean(ghost.isIntroDemoGhost) &&
        (state.activeItemDemo?.phase === 'awaiting_use' || state.activeItemDemo?.phase === 'staging');
      if (holdDemoApproach && ghost.approach && ghost.approach.progress > 0.68) {
        ghost.approach.progress = 0.68;
        ghost.approach.approachStage = 'holding';
        ghost.approach.holdTimer = 0;
        survivors.push(ghost);
      } else if (passedPlayer) {
        if (spawn) {
          emitSwampDispersionPulse(
            state.swampMesh,
            spawn.x + (ghost.dodgeOffsetX ?? 0),
            spawn.y,
            spawn.scale,
            0.85,
            0.88
          );
        }
        // Fallback safety only if strike somehow hadn't already fired; when missHandled is true this is a strict no-op
        if (!ghost.missHandled) {
          const missRes = registerGhostMiss(state, ghost, inLevelTransition);
          if (missRes.shieldBlocked) {
            events.shieldBlockedEscape = true;
          }
          if (missRes.missed) {
            events.sankGhosts += 1;
          }
          if (missRes.triggeredGameOver) {
            events.endedRound = true;
            return events;
          }
        }
      } else {
        survivors.push(ghost);
      }
    } else if (ghost.lifecycle === 'rising') {
      applyCharacterEmergeAnimation(ghost, def, progress);
      if (ghost.kind === 'fiery' && spawn) {
        stepFieryProximityDodge(state, ghost, spawn, ghostDt, rng);
      }

      // Natural expanding ripples & gentle rising bubbles happen TOGETHER with the slow ascent
      if (spawn && progress < 0.72) {
        const rippleFreq = 2.6;
        if (Math.floor((ghost.phaseTime - dt) * rippleFreq) !== Math.floor(ghost.phaseTime * rippleFreq)) {
          const strength = 0.65 + Math.sin(Math.min(1, progress / 0.72) * Math.PI) * 0.55;
          emitRipple(
            state,
            spawn.x + (ghost.dodgeOffsetX ?? 0),
            spawn.y,
            Math.max(8, 12 * spawn.scale * strength),
            Math.max(36, (52 + progress * 24) * spawn.scale * strength),
            0.95,
            ghost.kind === 'rare' || ghost.kind === 'wealthy' ? PALETTE.cream : PALETTE.light,
            'water'
          );
        }
        if (Math.floor((ghost.phaseTime - dt) * 6.5) !== Math.floor(ghost.phaseTime * 6.5)) {
          const bubbleX =
            spawn.x + (ghost.dodgeOffsetX ?? 0) + (rng() - 0.5) * spawn.poolRadiusX * 0.92;
          const liveTopY = sampleSwampMeshHorizonY(state.swampMesh, bubbleX);
          const bubbleY = Math.max(
            spawn.y + (rng() - 0.5) * spawn.poolRadiusY * 0.45,
            liveTopY + 4
          );
          emitParticle(
            state,
            bubbleX,
            bubbleY,
            (rng() - 0.5) * 10,
            -14 - rng() * 12,
            (2.2 + rng() * 2.4) * spawn.scale,
            0.36,
            -8,
            ghost.kind === 'rare' || ghost.kind === 'wealthy' ? PALETTE.cream : PALETTE.light,
            'bubble'
          );
        }
      }

      if (progress >= 1) {
        ghost.lifecycle = 'hovering';
        ghost.phaseTime = 0;
        const speedWindowFactor =
          ghost.speedMultiplier > 1.28 ? 0.86 : 1.0;
        const sampledHover =
          cfg.hoverDurationMin +
          rng() * Math.max(0.05, cfg.hoverDurationMax - cfg.hoverDurationMin);
        if (ghost.kind === 'prankster' && ghost.prankStage === 'first_rise') {
          // Stage 1 cheeky tease before ducking back into the swamp
          ghost.prankStage = 'first_tease';
          ghost.phaseDuration = 0.34;
        } else {
          ghost.phaseDuration = ghost.ambient
            ? 2.4
            : Math.max(0.55, sampledHover * def.hoverMultiplier * speedWindowFactor);
        }
        ghost.emergeProgress = 1;
        ghost.scaleX = 1;
        ghost.scaleY = 1;
        ghost.offsetX = 0;
        ghost.offsetY = 0;
        // Subtle gentle settle with zero abrupt pop or snap when reaching final stance
        ghost.jellyAmp = 0.03;
        ghost.jellyPhase = 0;
      }
      survivors.push(ghost);
    } else if (ghost.lifecycle === 'hovering') {
      ghost.emergeProgress = 1;
      ghost.opacity = 1;
      if (ghost.jellyAmp > 0.002) {
        ghost.jellyPhase += dt * (ghost.kind === 'fat' || ghost.kind === 'giant' ? 12.5 : 15.5);
        ghost.jellyAmp *= Math.exp(-dt * 4.0);
      } else {
        ghost.jellyAmp = 0;
      }
      applyCharacterHoverAnimation(ghost, def);

      // Ateşli Hayalet: smooth short-range sideways dodge when finger/pointer approaches
      if (ghost.kind === 'fiery' && spawn) {
        stepFieryProximityDodge(state, ghost, spawn, ghostDt, rng);
      }

      // Korkunç Hayalet: brief non-lethal retreat sway after its claw counter-attack
      if (ghost.kind === 'scary' && (ghost.retreatTimer ?? 0) > 0) {
        const retreatT = Math.min(1, (ghost.retreatTimer ?? 0) / 0.46);
        ghost.offsetY += Math.sin(retreatT * Math.PI) * 14;
      }

      // Şakacı Hayalet: duck back into the swamp if pointer nears during stage-1 tease OR timer expires
      let prankTriggerDive = false;
      if (ghost.kind === 'prankster' && ghost.prankStage === 'first_tease') {
        if (state.pointerActive && spawn) {
          const bounds = getGhostVisualBounds(ghost, spawn, state.swampMesh);
          const dist = Math.hypot(state.pointerX - bounds.cx, state.pointerY - bounds.hitCy);
          if (dist < 108) {
            prankTriggerDive = true;
          }
        }
      }

      // Hold Level 2–5 interactive demo ghosts visibly hovering until player taps the item
      const holdDemoHover =
        Boolean(ghost.isIntroDemoGhost) &&
        (state.activeItemDemo?.phase === 'awaiting_use' || state.activeItemDemo?.phase === 'staging');
      if (holdDemoHover) {
        ghost.phaseTime = Math.min(ghost.phaseTime, ghost.phaseDuration * 0.7);
      } else if (progress >= 1 || prankTriggerDive) {
        if (ghost.kind === 'prankster' && ghost.prankStage === 'first_tease') {
          ghost.prankStage = 'fake_sink';
          ghost.lifecycle = 'sinking';
          ghost.phaseTime = 0;
          ghost.phaseDuration = 0.24;
        } else {
          ghost.lifecycle = 'sinking';
          ghost.phaseTime = 0;
          ghost.phaseDuration = ghost.ambient
            ? 0.68
            : Math.max(0.46, (cfg.sinkDuration * def.sinkMultiplier) / Math.min(1.25, ghost.speedMultiplier || 1));
          if (spawn) {
            // Missed ghost triggers the same outward swamp dispersion across the whole surface (with zero points!)
            emitSwampDispersionPulse(
              state.swampMesh,
              spawn.x + (ghost.dodgeOffsetX ?? 0),
              spawn.y,
              spawn.scale,
              0.94,
              0.96
            );
          }
        }
      }
      survivors.push(ghost);
    } else if (ghost.lifecycle === 'sinking') {
      const startEmerge = ghost.retreatStartEmerge ?? 1;
      ghost.emergeProgress = Math.max(0, startEmerge * (1 - easeInCubic(progress)));
      if (def.kind === 'fat' || def.kind === 'giant') {
        // Heavy ghosts gently shrink inward and melt softly back into the swamp
        ghost.scaleX = lerp(1.0, 0.74, easeInCubic(progress));
        ghost.scaleY = lerp(1.0, 0.70, progress);
      } else {
        // Other ghosts spread softly outward as they dissolve back into the swamp surface
        ghost.scaleX = lerp(1.0, 1.16, progress);
        ghost.scaleY = lerp(1.0, 0.88, progress);
      }
      ghost.tilt *= 0.9;
      ghost.offsetX *= 0.88;
      ghost.offsetY *= 0.88;

      if (progress >= 1) {
        if (ghost.kind === 'prankster' && ghost.prankStage === 'fake_sink') {
          // Stage 1 fakeout completed: begin continuous Stage 2 emergence immediately (no motionless wait!)
          // NEVER increments missedCount or breaks combo!
          ghost.prankStage = 'real';
          ghost.lifecycle = 'rising';
          ghost.phaseTime = 0;
          ghost.phaseDuration = computeContinuousEmergeDuration(
            cfg,
            def,
            ghost.speedMultiplier || 1,
            false
          );
          ghost.emergeProgress = 0;
          ghost.scaleX = 0.96;
          ghost.scaleY = 1.04;
          survivors.push(ghost);
        } else {
          const missRes = registerGhostMiss(state, ghost, inLevelTransition);
          if (missRes.shieldBlocked) {
            events.shieldBlockedEscape = true;
          }
          if (missRes.missed) {
            events.sankGhosts += 1;
          }
          if (spawn) {
            const sinkX = spawn.x + (ghost.dodgeOffsetX ?? 0);
            const sinkY = resolveLiveGhostBaseY(
              spawn,
              ghost.movementMode,
              state.swampMesh,
              Boolean(ghost.isBoss),
              undefined,
              ghost.dodgeOffsetX ?? 0
            );
            emitWaterSplash(
              state,
              sinkX,
              sinkY,
              spawn.scale * 0.55,
              3,
              PALETTE.swampSurface,
              'splash'
            );
          }
          if (missRes.triggeredGameOver) {
            events.endedRound = true;
            return events;
          }
        }
      } else {
        survivors.push(ghost);
      }
    } else if (ghost.lifecycle === 'dying') {
      if (ghost.isBoss) {
        // Special dramatic multi-stage Swamp King Boss defeat choreography
        const startH = Math.max(0.45, ghost.deathStartEmerge);
        if (progress < 0.42) {
          const t = progress / 0.42;
          const tremor = Math.sin(progress * 68) * (1 - t * 0.35);
          ghost.emergeProgress = startH * (1 + Math.sin(t * Math.PI) * 0.06);
          ghost.scaleX = 1.06 + Math.abs(tremor) * 0.14;
          ghost.scaleY = 0.94 - Math.abs(tremor) * 0.1;
          ghost.offsetX = tremor * 12;
          ghost.tilt = tremor * 0.16;
          ghost.opacity = 1;
        } else {
          const fallT = (progress - 0.42) / 0.58;
          ghost.emergeProgress = Math.max(-0.1, lerp(startH, -0.1, easeInCubic(fallT)));
          ghost.scaleX = lerp(1.22, 1.38, fallT);
          ghost.scaleY = lerp(0.84, 0.52, fallT);
          ghost.offsetX *= 0.86;
          ghost.tilt *= 0.9;
          ghost.opacity = Math.max(0, 1 - Math.max(0, (fallT - 0.65) / 0.35));
        }

        if (!ghost.burstTriggered && progress >= 0.42) {
          ghost.burstTriggered = true;
          events.burstGhosts += 1;
          state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.42);
          if (spawn) {
            const bounds = getGhostVisualBounds(ghost, spawn, state.swampMesh);
            emitRipple(
              state,
              bounds.cx,
              bounds.cy,
              22 * spawn.scale,
              155 * spawn.scale,
              0.62,
              PALETTE.cream,
              'pop'
            );
            emitGhostBurstExplosion(state, bounds.cx, bounds.cy, spawn.scale * 1.4, ghost.kind);
          }
        }

        if (!ghost.splashdownTriggered && (ghost.emergeProgress <= 0.24 || progress >= 0.76)) {
          ghost.splashdownTriggered = true;
          events.splashdownKinds.push(ghost.kind);
          if (spawn) {
            const surface = state.poolSurfaces.find((ps) => ps.spawnId === spawn.id);
            if (surface) {
              surface.splashImpulse = 1.0;
              surface.splashAge = 0;
            }
            emitSwampDispersionPulse(
              state.swampMesh,
              spawn.x,
              spawn.y,
              spawn.scale * 1.3,
              1.15,
              1.1
            );
            emitWaterSplash(
              state,
              spawn.x,
              spawn.y,
              spawn.scale * 1.35,
              16,
              PALETTE.swampSurface,
              'splash'
            );
            emitWaterSplash(
              state,
              spawn.x,
              spawn.y,
              spawn.scale * 1.15,
              9,
              PALETTE.cream,
              'splash'
            );
          }
        }
      } else {
        const shouldBurst = applyCharacterDeathAnimation(ghost, def, progress, dt);
        if (shouldBurst && !ghost.burstTriggered) {
          ghost.burstTriggered = true;
          events.burstGhosts += 1;
          state.shakeTrauma = Math.min(
            1,
            state.shakeTrauma + (ghost.kind === 'fat' || ghost.kind === 'rare' ? 0.26 : 0.18)
          );
          if (spawn) {
            const bounds = getGhostVisualBounds(ghost, spawn, state.swampMesh);
            emitGhostBurstExplosion(state, bounds.cx, bounds.cy, spawn.scale, ghost.kind);
          }
        }

        // Trigger juicy swamp splashdown right as the squashed ghost falls back into the bog surface
        if (!ghost.splashdownTriggered && (ghost.emergeProgress <= 0.22 || progress >= 0.72)) {
          ghost.splashdownTriggered = true;
          events.splashdownKinds.push(ghost.kind);
          if (spawn) {
            const surface = state.poolSurfaces.find((ps) => ps.spawnId === spawn.id);
            if (surface) {
              surface.splashImpulse = Math.max(
                surface.splashImpulse,
                ghost.kind === 'fat' ? 1.0 : 0.88
              );
              surface.splashAge = 0;
            }
            const splashX = spawn.x + (ghost.dodgeOffsetX ?? 0);
            const splashY = resolveLiveGhostBaseY(
              spawn,
              ghost.movementMode,
              state.swampMesh,
              Boolean(ghost.isBoss),
              undefined,
              ghost.dodgeOffsetX ?? 0
            );
            emitWaterSplash(
              state,
              splashX,
              splashY,
              spawn.scale * (ghost.kind === 'fat' ? 1.24 : 1.0),
              ghost.kind === 'fat' ? 12 : 8,
              PALETTE.swampSurface,
              'splash'
            );
          }
        }
      }

      if (progress < 1) {
        survivors.push(ghost);
      }
    }
  }

  state.ghosts = survivors;

  // When the 2s level-complete retreat finishes (or while holding for modal), guarantee 0 lingering active ghosts
  if ((inLevelCompleteRetreat || awaitingModalHold) && state.levelCompleteRetreatTimer <= 0) {
    state.ghosts = [];
    state.spawnPoints = [];
    state.poolSurfaces = [];
  }

  const stillInPrep = inLevelPreparation && !finishedPreparationNow;
  const blockNormalSpawns =
    stillInPrep ||
    inLevelTransition ||
    inBossDefeat ||
    (!isTitle && (isBossEncounterActive(state) || isBossLevel(state.level)));

  if (
    !isTitle &&
    state.phase === 'playing' &&
    !stillInPrep &&
    !inLevelTransition &&
    !inBossDefeat &&
    isBossLevel(state.level) &&
    !isBossEncounterActive(state)
  ) {
    // Decrement Boss spawn cooldown (e.g., after revive on a Boss level) so Bosses always emerge reliably
    if (state.spawnCooldown > 1.5) {
      state.spawnCooldown = 0;
    } else if (state.spawnCooldown > 0) {
      state.spawnCooldown = Math.max(0, state.spawnCooldown - dt);
    }
    if (state.spawnCooldown <= 0) {
      spawnBossForLevel(state, rng);
      events.spawnedBubbles += 1;
      events.emergedGhosts += 1;
      events.bossEmerged = true;
      state.spawnCooldown = 99;
    }
  } else if (!blockNormalSpawns) {
    state.spawnCooldown -= dt;
    const surgeActive = !isTitle && state.itemIntroSurgeActive;
    const activeLiving = state.ghosts.filter((g) => g.lifecycle !== 'dying').length;
    const activeSurgeLiving = surgeActive
      ? state.ghosts.filter((g) => g.isIntroSurgeGhost && g.lifecycle !== 'dying').length
      : 0;
    const maxActive = isTitle
      ? 1
      : surgeActive
      ? cfg.maxConcurrent + ITEM_INTRO_SURGE_MAX_EXTRA_GHOSTS
      : cfg.maxConcurrent;
    const minStaggerGap = surgeActive
      ? 0.24
      : Math.max(0.14, Math.min(0.32, cfg.spawnIntervalMin * 0.42));
    const hasFreshEmerging = state.ghosts.some(
      (g) =>
        g.lifecycle !== 'dying' &&
        (g.age < minStaggerGap ||
          ((g.lifecycle === 'bubbling' || g.lifecycle === 'rising') &&
            g.phaseTime < Math.min(0.16, g.phaseDuration * 0.18)))
    );

    if (state.spawnCooldown <= 0 && activeLiving < maxActive && !hasFreshEmerging) {
      const spawnAsSurge =
        surgeActive && activeSurgeLiving < ITEM_INTRO_SURGE_MAX_EXTRA_GHOSTS;
      const created = spawnAsSurge
        ? spawnTemporaryItemIntroSurgeGhost(state, rng, Boolean(state.activeItemDemo), activeSurgeLiving)
        : activeLiving < cfg.maxConcurrent
        ? spawnNextScheduledGhost(state, rng, isTitle)
        : null;
      if (created) {
        if (lanternFrozen && !created.ambient) {
          // Newly spawned ghosts during Sihirli Fener emerge smoothly from their swamp spawn points
          // using normal rising animation, then freeze in place once emerged (never popping in at 100%).
          created.lanternAllowEmerge = true;
        }
        events.spawnedBubbles += 1;
        events.emergedGhosts += 1;
        if (!created.ambient) {
          events.emergedKinds.push(created.kind);
        }
      }
      const nextDelay = isTitle
        ? 2.2
        : surgeActive
        ? ITEM_INTRO_SURGE_SPAWN_COOLDOWN_SEC
        : computeNextSpawnDelay(cfg, rng);
      state.spawnCooldown = isTitle ? nextDelay : Math.max(0.14, nextDelay);
    }
  }

  // Unified timed helper auto-attack pipeline (Efsanevi Anka Hayaleti + all 12 Catalog Helper Ghosts)
  if (
    state.phase === 'playing' &&
    !stillInPrep &&
    !inLevelTransition &&
    !inLevelCompleteRetreat &&
    !inBossDefeat &&
    state.lives > 0 &&
    stepTimedHelperCooldown(state.helperCompanion, dt)
  ) {
    const activeHelperId = state.helperCompanion.helperId;
    const catalogSpec = activeHelperId ? getHelperCatalogSpec(activeHelperId) : null;
    const stageSpec =
      activeHelperId && isCatalogHelperId(activeHelperId)
        ? getCatalogHelperStage(activeHelperId, state.helperCompanion.level)
        : null;
    const effectKind =
      activeHelperId === PHOENIX_HELPER_ID
        ? 'single'
        : catalogSpec?.effectKind ?? 'single';

    const helperTargets = state.ghosts
      .filter(
        (g) =>
          isGhostTappable(g) &&
          !g.caught &&
          g.lifecycle !== 'dying' &&
          !state.scoredGhostIds.has(g.id)
      )
      .map((ghost) => {
        const spawn = state.spawnPoints.find((sp) => sp.id === ghost.spawnId);
        if (!spawn) return null;
        const bounds = getGhostVisualBounds(ghost, spawn, state.swampMesh);
        return { ghost, spawn, bounds };
      })
      .filter(
        (
          entry
        ): entry is { ghost: GhostEntity; spawn: SpawnPoint; bounds: GhostVisualBounds } =>
          entry !== null
      )
      .sort((a, b) => {
        if (Boolean(a.ghost.isBoss) !== Boolean(b.ghost.isBoss)) {
          return a.ghost.isBoss ? -1 : 1;
        }
        if (effectKind === 'shadow_strike' || effectKind === 'dragon_legendary') {
          if (b.ghost.hp !== a.ghost.hp) return b.ghost.hp - a.ghost.hp;
        }
        return b.bounds.waterlineY - a.bounds.waterlineY;
      });

    if (helperTargets.length > 0 && activeHelperId) {
      const { x: dockOriginX, y: dockOriginY } = computeHelperDockOrigin(state.width, state.height);
      const visualTheme = HELPER_VISUAL_THEMES[activeHelperId];
      const rippleColor = visualTheme?.primaryColor ?? '#FF9E2C';

      const primary = helperTargets[0];
      const firstResult = handlePointerTap(
        state,
        primary.bounds.cx,
        primary.bounds.hitCy,
        rng,
        {
          source: 'phoenix_helper',
          targetGhostId: primary.ghost.id,
        }
      );

      if (firstResult.hit) {
        consumeTimedHelperAttack(state.helperCompanion);
        const dragonStage =
          effectKind === 'dragon_legendary'
            ? getDragonEvolutionStage(state.helperCompanion.level)
            : null;
        const primaryVariant =
          effectKind === 'shadow_strike'
            ? 'claw'
            : effectKind === 'dragon_legendary'
            ? dragonStage && dragonStage.level >= 3
              ? 'breath'
              : 'primary'
            : 'primary';
        pushHelperAttackBeamFx(
          state.helperCompanion,
          activeHelperId,
          dockOriginX,
          dockOriginY,
          firstResult.x,
          firstResult.y,
          { variant: primaryVariant }
        );
        if (
          activeHelperId === PHOENIX_HELPER_ID ||
          activeHelperId === 'helper_dragon' ||
          activeHelperId === 'helper_candle'
        ) {
          emitFieryFlameBurst(
            state,
            firstResult.x,
            firstResult.y,
            activeHelperId === 'helper_candle'
              ? Math.max(0.55, primary.spawn.scale * 0.72)
              : Math.max(0.75, primary.spawn.scale)
          );
        } else if (activeHelperId === 'helper_spark') {
          // Kıvılcım Hayalet: blue/cyan/purple/white electric spark particles
          const sparkPalette = ['#38BDF8', '#A855F7', '#FFFFFF', '#7DD3FC'];
          for (let p = 0; p < 8; p++) {
            const ang = (p / 8) * Math.PI * 2 + rng() * 0.4;
            const spd = 64 + rng() * 88;
            emitParticle(
              state,
              firstResult.x,
              firstResult.y,
              Math.cos(ang) * spd,
              Math.sin(ang) * spd - 20,
              3.4,
              0.34,
              70,
              sparkPalette[p % sparkPalette.length],
              'burst'
            );
          }
        } else if (activeHelperId === 'helper_frost') {
          // Buzul Hayalet: ice shard crystal burst
          const frostPalette = ['#67E8F9', '#E0F2FE', '#38BDF8'];
          for (let p = 0; p < 8; p++) {
            const ang = (p / 8) * Math.PI * 2 + rng() * 0.35;
            const spd = 54 + rng() * 76;
            emitParticle(
              state,
              firstResult.x,
              firstResult.y,
              Math.cos(ang) * spd,
              Math.sin(ang) * spd - 16,
              3.6,
              0.44,
              40,
              frostPalette[p % frostPalette.length],
              'burst'
            );
          }
        } else if (activeHelperId === 'helper_machinist') {
          // Makinist Hayalet: brass gear sparks
          const mechPalette = ['#D97706', '#FDE68A', '#F59E0B'];
          for (let p = 0; p < 7; p++) {
            const ang = (p / 7) * Math.PI * 2 + rng() * 0.35;
            const spd = 56 + rng() * 72;
            emitParticle(
              state,
              firstResult.x,
              firstResult.y,
              Math.cos(ang) * spd,
              Math.sin(ang) * spd - 22,
              3.1,
              0.38,
              110,
              mechPalette[p % mechPalette.length],
              'burst'
            );
          }
        } else if (activeHelperId === 'helper_shadow') {
          // Gölge Hayalet: dark violet shadow wisp particles
          const shadowPalette = ['#A855F7', '#581C87', '#E9D5FF'];
          for (let p = 0; p < 8; p++) {
            const ang = (p / 8) * Math.PI * 2 + rng() * 0.4;
            const spd = 52 + rng() * 74;
            emitParticle(
              state,
              firstResult.x,
              firstResult.y,
              Math.cos(ang) * spd,
              Math.sin(ang) * spd - 14,
              3.8,
              0.42,
              -18,
              shadowPalette[p % shadowPalette.length],
              'burst'
            );
          }
        } else if (activeHelperId === 'helper_electric') {
          // Elektrik Hayalet: golden-yellow/cyan field discharge particles
          const elecPalette = ['#FACC15', '#38BDF8', '#FEF9C3'];
          for (let p = 0; p < 9; p++) {
            const ang = (p / 9) * Math.PI * 2 + rng() * 0.3;
            const spd = 68 + rng() * 92;
            emitParticle(
              state,
              firstResult.x,
              firstResult.y,
              Math.cos(ang) * spd,
              Math.sin(ang) * spd - 18,
              3.5,
              0.38,
              55,
              elecPalette[p % elecPalette.length],
              'burst'
            );
          }
        } else if (
          activeHelperId === 'helper_mushroom' ||
          activeHelperId === 'helper_pirate' ||
          activeHelperId === 'helper_slime' ||
          activeHelperId === 'helper_detective' ||
          activeHelperId === 'helper_pumpkin'
        ) {
          const burstColorA = visualTheme?.primaryColor ?? '#FDE68A';
          const burstColorB = visualTheme?.secondaryColor ?? '#FFFFFF';
          for (let p = 0; p < 6; p++) {
            const ang = (p / 6) * Math.PI * 2 + rng() * 0.45;
            const spd = 48 + rng() * 68;
            emitParticle(
              state,
              firstResult.x,
              firstResult.y,
              Math.cos(ang) * spd,
              Math.sin(ang) * spd - 24,
              activeHelperId === 'helper_slime' ? 4.2 : 3.2,
              0.42,
              activeHelperId === 'helper_mushroom' ? -22 : 120,
              p % 2 === 0 ? burstColorA : burstColorB,
              activeHelperId === 'helper_mushroom'
                ? 'bubble'
                : activeHelperId === 'helper_slime'
                ? 'splash'
                : 'burst'
            );
          }
        }
        emitRipple(state, firstResult.x, firstResult.y, 12, 62, 0.36, rippleColor, 'pop');

        let latestLevelUp = firstResult.leveledUpTo;
        let latestBossDefeatResult: TapResult | null =
          firstResult.bossHit && firstResult.bossDefeated ? firstResult : null;
        const recordFollowUpOutcome = (res: TapResult): void => {
          if (res.leveledUpTo !== undefined) {
            latestLevelUp = res.leveledUpTo;
          }
          if (res.bossHit && res.bossDefeated) {
            latestBossDefeatResult = res;
          }
        };
        const hitTargetIds = new Set<number>([primary.ghost.id]);

        // 0. Basic 6 Helpers (single_attack): 5-stage progressive scaling (hits, multi-target, slow/poison, AoE burst)
        if (
          effectKind === 'single_attack' &&
          stageSpec &&
          state.levelTransitionTimer <= 0 &&
          state.bossDefeatTimer <= 0
        ) {
          const basicPrimaryHits = Math.max(1, stageSpec.primaryHits);
          const basicMaxTargets = Math.max(1, stageSpec.maxTargets);
          const basicSlowSec = Math.max(
            stageSpec.poisonSlowSec ?? 0,
            stageSpec.slowDurationSec ?? 0
          );

          // Stage 3-5 AoE visual field burst if configured (Mantar/Mum/Korsan/Balçık/Dedektif/Kabak)
          if (stageSpec.fieldRadiusPx && stageSpec.fieldRadiusPx > 0) {
            pushHelperAttackBeamFx(
              state.helperCompanion,
              activeHelperId,
              firstResult.x,
              firstResult.y,
              firstResult.x,
              firstResult.y,
              { variant: 'field', fieldRadiusPx: stageSpec.fieldRadiusPx }
            );
          }

          // Extra hits on surviving tough primary (e.g. Dedektif weak-point, Mum/Kabak burn, Korsan blade)
          for (let h = 1; h < basicPrimaryHits; h++) {
            if (state.levelTransitionTimer > 0 || state.bossDefeatTimer > 0) break;
            if (
              primary.ghost.caught ||
              primary.ghost.lifecycle === 'dying' ||
              state.scoredGhostIds.has(primary.ghost.id)
            ) {
              break;
            }
            const extraHit = handlePointerTap(
              state,
              primary.bounds.cx,
              primary.bounds.hitCy,
              rng,
              {
                source: 'phoenix_helper',
                targetGhostId: primary.ghost.id,
              }
            );
            if (extraHit.hit) {
              emitRipple(state, extraHit.x, extraHit.y, 10, 52, 0.32, rippleColor, 'pop');
              recordFollowUpOutcome(extraHit);
            }
          }

          // Multi-target strikes for Stages 2-5 (up to basicMaxTargets)
          for (const extra of helperTargets) {
            if (hitTargetIds.size >= basicMaxTargets) break;
            if (hitTargetIds.has(extra.ghost.id)) continue;
            if (
              extra.ghost.caught ||
              extra.ghost.lifecycle === 'dying' ||
              state.scoredGhostIds.has(extra.ghost.id)
            ) {
              continue;
            }
            if (state.levelTransitionTimer > 0 || state.bossDefeatTimer > 0) break;
            hitTargetIds.add(extra.ghost.id);
            const multiRes = handlePointerTap(
              state,
              extra.bounds.cx,
              extra.bounds.hitCy,
              rng,
              {
                source: 'phoenix_helper',
                targetGhostId: extra.ghost.id,
              }
            );
            if (multiRes.hit) {
              pushHelperAttackBeamFx(
                state.helperCompanion,
                activeHelperId,
                dockOriginX,
                dockOriginY,
                multiRes.x,
                multiRes.y,
                { variant: 'primary' }
              );
              emitRipple(state, multiRes.x, multiRes.y, 9, 48, 0.32, rippleColor, 'pop');
              recordFollowUpOutcome(multiRes);
            }
          }

          // Apply spore/slime slow effect on surviving hit/nearby ghosts when stage supports it
          if (basicSlowSec > 0) {
            const slowRadius = stageSpec.fieldRadiusPx ?? 160;
            for (const candidate of helperTargets) {
              if (candidate.ghost.caught || candidate.ghost.lifecycle === 'dying') continue;
              const dist = Math.hypot(
                candidate.bounds.cx - firstResult.x,
                candidate.bounds.hitCy - firstResult.y
              );
              if (hitTargetIds.has(candidate.ghost.id) || dist <= slowRadius) {
                candidate.ghost.helperSlowTimer = Math.max(
                  candidate.ghost.helperSlowTimer ?? 0,
                  basicSlowSec
                );
              }
            }
          }
        }

        // 1. Kıvılcım Hayalet (spark_chain): 5-stage chained electric jumps + rapid multi-hits
        if (
          effectKind === 'spark_chain' &&
          state.levelTransitionTimer <= 0 &&
          state.bossDefeatTimer <= 0
        ) {
          const sparkPrimaryHits = stageSpec?.primaryHits ?? catalogSpec?.hitsPerTarget ?? 1;
          for (let h = 1; h < sparkPrimaryHits; h++) {
            if (state.levelTransitionTimer > 0 || state.bossDefeatTimer > 0) break;
            if (
              primary.ghost.caught ||
              primary.ghost.lifecycle === 'dying' ||
              state.scoredGhostIds.has(primary.ghost.id)
            ) {
              break;
            }
            const follow = handlePointerTap(state, primary.bounds.cx, primary.bounds.hitCy, rng, {
              source: 'phoenix_helper',
              targetGhostId: primary.ghost.id,
            });
            if (follow.hit) {
              emitRipple(state, follow.x, follow.y, 10, 52, 0.3, '#38BDF8', 'pop');
              recordFollowUpOutcome(follow);
            }
          }

          const maxTargets = stageSpec?.maxTargets ?? catalogSpec?.maxTargets ?? 3;
          const chainRadius = Math.max(
            stageSpec?.chainRadiusPx ?? catalogSpec?.chainRadiusPx ?? 260,
            state.width * 0.42
          );
          let prevX = firstResult.x;
          let prevY = firstResult.y;

          while (hitTargetIds.size < maxTargets) {
            if (state.levelTransitionTimer > 0 || state.bossDefeatTimer > 0) break;
            let nearest: (typeof helperTargets)[number] | null = null;
            let nearestDist = Infinity;
            for (const candidate of helperTargets) {
              if (hitTargetIds.has(candidate.ghost.id)) continue;
              if (
                candidate.ghost.caught ||
                candidate.ghost.lifecycle === 'dying' ||
                state.scoredGhostIds.has(candidate.ghost.id)
              ) {
                continue;
              }
              const d = Math.hypot(candidate.bounds.cx - prevX, candidate.bounds.hitCy - prevY);
              if (d <= chainRadius && d < nearestDist) {
                nearestDist = d;
                nearest = candidate;
              }
            }
            if (!nearest) break;

            hitTargetIds.add(nearest.ghost.id);
            const hopRes = handlePointerTap(
              state,
              nearest.bounds.cx,
              nearest.bounds.hitCy,
              rng,
              {
                source: 'phoenix_helper',
                targetGhostId: nearest.ghost.id,
              }
            );
            if (hopRes.hit) {
              pushHelperAttackBeamFx(
                state.helperCompanion,
                activeHelperId,
                prevX,
                prevY,
                hopRes.x,
                hopRes.y,
                { variant: 'chain' }
              );
              emitRipple(state, hopRes.x, hopRes.y, 10, 50, 0.32, '#38BDF8', 'pop');
              prevX = hopRes.x;
              prevY = hopRes.y;
              recordFollowUpOutcome(hopRes);
            }
          }
        }

        // 2. Makinist Hayalet (auto_tap_support): 5-stage mini helper drone multi-strike + tap-support scaling
        if (
          effectKind === 'auto_tap_support' &&
          state.levelTransitionTimer <= 0 &&
          state.bossDefeatTimer <= 0
        ) {
          const mechPrimaryHits = stageSpec?.primaryHits ?? 1;
          for (let h = 1; h < mechPrimaryHits; h++) {
            if (state.levelTransitionTimer > 0 || state.bossDefeatTimer > 0) break;
            if (
              primary.ghost.caught ||
              primary.ghost.lifecycle === 'dying' ||
              state.scoredGhostIds.has(primary.ghost.id)
            ) {
              break;
            }
            const follow = handlePointerTap(state, primary.bounds.cx, primary.bounds.hitCy, rng, {
              source: 'phoenix_helper',
              targetGhostId: primary.ghost.id,
            });
            if (follow.hit) {
              emitRipple(state, follow.x, follow.y, 9, 48, 0.3, '#F59E0B', 'pop');
              recordFollowUpOutcome(follow);
            }
          }

          const droneOriginX = Math.max(46, Math.min(state.width - 46, dockOriginX - 34));
          const droneOriginY = Math.max(84, dockOriginY - 36);
          const maxMechTargets = stageSpec?.maxTargets ?? catalogSpec?.maxTargets ?? 2;
          let droneStruckAny = false;

          for (const candidate of helperTargets) {
            if (hitTargetIds.size >= maxMechTargets) break;
            if (hitTargetIds.has(candidate.ghost.id)) continue;
            if (
              candidate.ghost.caught ||
              candidate.ghost.lifecycle === 'dying' ||
              state.scoredGhostIds.has(candidate.ghost.id)
            ) {
              continue;
            }
            if (state.levelTransitionTimer > 0 || state.bossDefeatTimer > 0) break;
            hitTargetIds.add(candidate.ghost.id);
            const droneRes = handlePointerTap(
              state,
              candidate.bounds.cx,
              candidate.bounds.hitCy,
              rng,
              {
                source: 'phoenix_helper',
                targetGhostId: candidate.ghost.id,
              }
            );
            if (droneRes.hit) {
              droneStruckAny = true;
              pushHelperAttackBeamFx(
                state.helperCompanion,
                activeHelperId,
                droneOriginX,
                droneOriginY,
                droneRes.x,
                droneRes.y,
                { variant: 'drone' }
              );
              emitRipple(state, droneRes.x, droneRes.y, 9, 48, 0.32, '#F59E0B', 'pop');
              recordFollowUpOutcome(droneRes);
            }
          }

          if (
            !droneStruckAny &&
            !primary.ghost.caught &&
            primary.ghost.lifecycle !== 'dying' &&
            !state.scoredGhostIds.has(primary.ghost.id)
          ) {
            const droneFollowUp = handlePointerTap(
              state,
              primary.bounds.cx,
              primary.bounds.hitCy,
              rng,
              {
                source: 'phoenix_helper',
                targetGhostId: primary.ghost.id,
              }
            );
            if (droneFollowUp.hit) {
              pushHelperAttackBeamFx(
                state.helperCompanion,
                activeHelperId,
                droneOriginX,
                droneOriginY,
                droneFollowUp.x,
                droneFollowUp.y,
                { variant: 'drone' }
              );
              emitRipple(state, droneFollowUp.x, droneFollowUp.y, 9, 48, 0.32, '#F59E0B', 'pop');
              recordFollowUpOutcome(droneFollowUp);
            }
          }
        }

        // 3. Buzul Hayalet (freeze_burst): 5-stage ice wave/storm freezes & slows targets + scales hits
        if (effectKind === 'freeze_burst') {
          const freezeDurationSec =
            stageSpec?.freezeDurationSec ?? catalogSpec?.freezeDurationSec ?? 1.6;
          const slowDurationSec =
            stageSpec?.slowDurationSec ?? catalogSpec?.slowDurationSec ?? 2.4;
          const maxFreezeCount = stageSpec?.maxTargets ?? catalogSpec?.maxTargets ?? 3;
          const frostPrimaryHits = stageSpec?.primaryHits ?? 1;
          const frostStormRadius = Math.max(
            stageSpec?.fieldRadiusPx ?? catalogSpec?.fieldRadiusPx ?? 190,
            state.width * 0.35
          );
          for (let h = 1; h < frostPrimaryHits; h++) {
            if (state.levelTransitionTimer > 0 || state.bossDefeatTimer > 0) break;
            if (
              primary.ghost.caught ||
              primary.ghost.lifecycle === 'dying' ||
              state.scoredGhostIds.has(primary.ghost.id)
            ) {
              break;
            }
            const follow = handlePointerTap(state, primary.bounds.cx, primary.bounds.hitCy, rng, {
              source: 'phoenix_helper',
              targetGhostId: primary.ghost.id,
            });
            if (follow.hit) {
              recordFollowUpOutcome(follow);
            }
          }
          pushHelperAttackBeamFx(
            state.helperCompanion,
            activeHelperId,
            firstResult.x,
            firstResult.y,
            firstResult.x,
            firstResult.y,
            { variant: 'field', fieldRadiusPx: frostStormRadius }
          );
          let frozenCount = 0;
          const seenIceIds = new Set<number>();
          for (const candidate of helperTargets) {
            if (seenIceIds.has(candidate.ghost.id)) continue;
            if (candidate.ghost.caught || candidate.ghost.lifecycle === 'dying') continue;
            seenIceIds.add(candidate.ghost.id);
            candidate.ghost.helperSlowTimer = Math.max(
              candidate.ghost.helperSlowTimer ?? 0,
              slowDurationSec
            );
            if (frozenCount < maxFreezeCount) {
              candidate.ghost.helperFreezeTimer = Math.max(
                candidate.ghost.helperFreezeTimer ?? 0,
                freezeDurationSec
              );
              emitRipple(
                state,
                candidate.bounds.cx,
                candidate.bounds.hitCy,
                10,
                54,
                0.42,
                '#67E8F9',
                'pop'
              );
              frozenCount += 1;
            }
          }
        }

        // 4. Gölge Hayalet (shadow_strike): 5-stage multi-hit claw + rapid teleport transit + shadow storm field
        if (
          effectKind === 'shadow_strike' &&
          state.levelTransitionTimer <= 0 &&
          state.bossDefeatTimer <= 0
        ) {
          const shadowPrimaryHits = stageSpec?.primaryHits ?? catalogSpec?.hitsPerTarget ?? 2;
          for (let h = 1; h < shadowPrimaryHits; h++) {
            if (state.levelTransitionTimer > 0 || state.bossDefeatTimer > 0) break;
            if (
              primary.ghost.caught ||
              primary.ghost.lifecycle === 'dying' ||
              state.scoredGhostIds.has(primary.ghost.id)
            ) {
              break;
            }
            const secondHit = handlePointerTap(
              state,
              primary.bounds.cx,
              primary.bounds.hitCy,
              rng,
              {
                source: 'phoenix_helper',
                targetGhostId: primary.ghost.id,
              }
            );
            if (secondHit.hit) {
              emitRipple(state, secondHit.x, secondHit.y, 10, 56, 0.32, '#A855F7', 'pop');
              recordFollowUpOutcome(secondHit);
            }
          }

          const maxShadowTargets = stageSpec?.maxTargets ?? catalogSpec?.maxTargets ?? 3;
          let prevX = firstResult.x;
          let prevY = firstResult.y;
          for (const extra of helperTargets) {
            if (hitTargetIds.size >= maxShadowTargets) break;
            if (hitTargetIds.has(extra.ghost.id)) continue;
            if (
              extra.ghost.caught ||
              extra.ghost.lifecycle === 'dying' ||
              state.scoredGhostIds.has(extra.ghost.id)
            ) {
              continue;
            }
            if (state.levelTransitionTimer > 0 || state.bossDefeatTimer > 0) break;
            hitTargetIds.add(extra.ghost.id);
            const blinkRes = handlePointerTap(
              state,
              extra.bounds.cx,
              extra.bounds.hitCy,
              rng,
              {
                source: 'phoenix_helper',
                targetGhostId: extra.ghost.id,
              }
            );
            if (blinkRes.hit) {
              pushHelperAttackBeamFx(
                state.helperCompanion,
                activeHelperId,
                prevX,
                prevY,
                blinkRes.x,
                blinkRes.y,
                { variant: 'claw' }
              );
              emitRipple(state, blinkRes.x, blinkRes.y, 10, 52, 0.34, '#A855F7', 'pop');
              prevX = blinkRes.x;
              prevY = blinkRes.y;
              recordFollowUpOutcome(blinkRes);
            }
          }
          pushHelperAttackBeamFx(
            state.helperCompanion,
            activeHelperId,
            prevX,
            prevY,
            prevX,
            prevY,
            { variant: 'field', fieldRadiusPx: stageSpec?.fieldRadiusPx ?? catalogSpec?.fieldRadiusPx ?? 145 }
          );
        }

        // 5. Elektrik Hayalet (electric_field): 5-stage AoE electric field + scaled hits + stun
        if (
          effectKind === 'electric_field' &&
          state.levelTransitionTimer <= 0 &&
          state.bossDefeatTimer <= 0
        ) {
          const elecPrimaryHits = stageSpec?.primaryHits ?? catalogSpec?.hitsPerTarget ?? 1;
          for (let h = 1; h < elecPrimaryHits; h++) {
            if (state.levelTransitionTimer > 0 || state.bossDefeatTimer > 0) break;
            if (
              primary.ghost.caught ||
              primary.ghost.lifecycle === 'dying' ||
              state.scoredGhostIds.has(primary.ghost.id)
            ) {
              break;
            }
            const follow = handlePointerTap(state, primary.bounds.cx, primary.bounds.hitCy, rng, {
              source: 'phoenix_helper',
              targetGhostId: primary.ghost.id,
            });
            if (follow.hit) {
              emitRipple(state, follow.x, follow.y, 11, 56, 0.34, '#FACC15', 'pop');
              recordFollowUpOutcome(follow);
            }
          }

          const fieldRadius = Math.max(
            stageSpec?.fieldRadiusPx ?? catalogSpec?.fieldRadiusPx ?? 220,
            state.width * 0.36
          );
          const maxFieldTargets = stageSpec?.maxTargets ?? catalogSpec?.maxTargets ?? 3;
          const stunDurationSec =
            stageSpec?.stunDurationSec ?? catalogSpec?.stunDurationSec ?? 1.4;
          const fieldCenterX = firstResult.x;
          const fieldCenterY = firstResult.y;

          pushHelperAttackBeamFx(
            state.helperCompanion,
            activeHelperId,
            fieldCenterX,
            fieldCenterY,
            fieldCenterX,
            fieldCenterY,
            { variant: 'field', fieldRadiusPx: fieldRadius }
          );

          const inFieldTargets = helperTargets
            .map((entry) => ({
              entry,
              dist: Math.hypot(entry.bounds.cx - fieldCenterX, entry.bounds.hitCy - fieldCenterY),
            }))
            .filter((item) => item.dist <= fieldRadius)
            .sort((a, b) => a.dist - b.dist);

          for (const { entry } of inFieldTargets) {
            if (hitTargetIds.size >= maxFieldTargets) break;
            if (hitTargetIds.has(entry.ghost.id)) continue;
            if (
              entry.ghost.caught ||
              entry.ghost.lifecycle === 'dying' ||
              state.scoredGhostIds.has(entry.ghost.id)
            ) {
              continue;
            }
            if (state.levelTransitionTimer > 0 || state.bossDefeatTimer > 0) break;
            hitTargetIds.add(entry.ghost.id);
            const fieldRes = handlePointerTap(
              state,
              entry.bounds.cx,
              entry.bounds.hitCy,
              rng,
              {
                source: 'phoenix_helper',
                targetGhostId: entry.ghost.id,
              }
            );
            if (fieldRes.hit) {
              pushHelperAttackBeamFx(
                state.helperCompanion,
                activeHelperId,
                fieldCenterX,
                fieldCenterY,
                fieldRes.x,
                fieldRes.y,
                { variant: 'primary' }
              );
              emitRipple(state, fieldRes.x, fieldRes.y, 12, 56, 0.36, '#FACC15', 'pop');
              recordFollowUpOutcome(fieldRes);
            }
          }

          for (const { entry } of inFieldTargets) {
            if (entry.ghost.caught || entry.ghost.lifecycle === 'dying') continue;
            entry.ghost.helperStunTimer = Math.max(
              entry.ghost.helperStunTimer ?? 0,
              stunDurationSec
            );
            emitRipple(
              state,
              entry.bounds.cx,
              entry.bounds.hitCy,
              9,
              46,
              0.38,
              '#FACC15',
              'pop'
            );
          }
        }

        // 6. Efsanevi Ejderha (dragon_legendary): 5-stage progressive real gameplay attacks
        //    Lv1: Küçük Ateş Topu (1 target, 1 hit)
        //    Lv2: Hızlı Ateş Topları (2 hits: extra hit on tough primary or 2nd target)
        //    Lv3: Ejderha Nefesi · Alev Püskürtme (up to 3 targets, primary up to 2 hits)
        //    Lv4: Kadim Ateş Ejderhası · Geniş Ateş Dalgası (up to 4 targets + 210px flame wave)
        //    Lv5: Efsanevi Ejderha Ateşi (up to 5 targets, primary up to 3 hits + 260px firestorm)
        if (
          effectKind === 'dragon_legendary' &&
          state.levelTransitionTimer <= 0 &&
          state.bossDefeatTimer <= 0
        ) {
          const dragonStage = getDragonEvolutionStage(state.helperCompanion.level);
          const stageColor = dragonStage.accentColor;

          // Emit wide flame wave / legendary firestorm field FX for Stage 4 & 5
          if (dragonStage.level >= 4 && dragonStage.waveRadiusPx > 0) {
            pushHelperAttackBeamFx(
              state.helperCompanion,
              activeHelperId,
              firstResult.x,
              firstResult.y,
              firstResult.x,
              firstResult.y,
              { variant: 'field', fieldRadiusPx: dragonStage.waveRadiusPx }
            );
            emitRipple(
              state,
              firstResult.x,
              firstResult.y,
              18,
              dragonStage.waveRadiusPx * 0.52,
              0.46,
              stageColor,
              'pop'
            );
          }

          // Additional primary hits for multi-HP / boss targets (Lv2-4: up to 2 hits, Lv5: up to 3 hits)
          const extraPrimaryHits = Math.max(0, dragonStage.primaryHits - 1);
          for (let h = 0; h < extraPrimaryHits; h++) {
            if (state.levelTransitionTimer > 0 || state.bossDefeatTimer > 0) break;
            if (
              primary.ghost.caught ||
              primary.ghost.lifecycle === 'dying' ||
              state.scoredGhostIds.has(primary.ghost.id)
            ) {
              break;
            }
            const followUp = handlePointerTap(
              state,
              primary.bounds.cx,
              primary.bounds.hitCy,
              rng,
              {
                source: 'phoenix_helper',
                targetGhostId: primary.ghost.id,
              }
            );
            if (followUp.hit) {
              if (dragonStage.level === 2) {
                pushHelperAttackBeamFx(
                  state.helperCompanion,
                  activeHelperId,
                  dockOriginX - 12,
                  dockOriginY - 10,
                  followUp.x,
                  followUp.y,
                  { variant: 'primary' }
                );
              }
              emitFieryFlameBurst(state, followUp.x, followUp.y, 0.78 + dragonStage.level * 0.06);
              emitRipple(state, followUp.x, followUp.y, 12, 56 + dragonStage.level * 6, 0.34, stageColor, 'pop');
              recordFollowUpOutcome(followUp);
            }
          }

          // Multi-target fireballs / dragon breath / flame wave / legendary firestorm
          const maxDragonTargets = dragonStage.maxTargets;
          const secondaryVariant = dragonStage.level >= 3 ? 'breath' : 'primary';
          for (const extra of helperTargets) {
            if (hitTargetIds.size >= maxDragonTargets) break;
            if (hitTargetIds.has(extra.ghost.id)) continue;
            if (
              extra.ghost.caught ||
              extra.ghost.lifecycle === 'dying' ||
              state.scoredGhostIds.has(extra.ghost.id)
            ) {
              continue;
            }
            if (state.levelTransitionTimer > 0 || state.bossDefeatTimer > 0) break;
            hitTargetIds.add(extra.ghost.id);
            const extraRes = handlePointerTap(
              state,
              extra.bounds.cx,
              extra.bounds.hitCy,
              rng,
              {
                source: 'phoenix_helper',
                targetGhostId: extra.ghost.id,
              }
            );
            if (extraRes.hit) {
              pushHelperAttackBeamFx(
                state.helperCompanion,
                activeHelperId,
                dockOriginX,
                dockOriginY,
                extraRes.x,
                extraRes.y,
                { variant: secondaryVariant }
              );
              emitFieryFlameBurst(state, extraRes.x, extraRes.y, 0.72 + dragonStage.level * 0.06);
              emitRipple(
                state,
                extraRes.x,
                extraRes.y,
                11,
                50 + dragonStage.level * 6,
                0.36,
                stageColor,
                'pop'
              );
              recordFollowUpOutcome(extraRes);
            }
          }
        }

        events.phoenixAutoAttack = latestBossDefeatResult ?? firstResult;
        if (latestLevelUp !== undefined) {
          events.leveledUpTo = latestLevelUp;
        }
      }
    }
  }

  // Failsafe level-completion trigger: if a regular level's EXP target is already met outside
  // prep/transitions/retreat/Boss, advance immediately so level completion can never stall.
  if (
    state.phase === 'playing' &&
    events.leveledUpTo === null &&
    !stillInPrep &&
    !inLevelTransition &&
    !inLevelCompleteRetreat &&
    !awaitingModalHold &&
    !inBossDefeat &&
    !isBossLevel(state.level) &&
    state.level < getActiveMaxLevel(state.isAdminTest) &&
    state.levelXp >= state.levelRequiredXp
  ) {
    const overflowXp = Math.max(0, state.levelXp - state.levelRequiredXp);
    events.leveledUpTo = advanceToNextLevel(state, overflowXp);
  }

  return events;
}

function collectGoldDropAtomically(
  state: GameState,
  drop: SwampDropItem,
  byMagnet: boolean
): void {
  state.runCoins += drop.amount;
  state.levelEarnedCoins += drop.amount;
  state.runGoldDropsCollected += 1;
  state.runGoldDropCoins += drop.amount;
  state.coinGainTick += 1;
  state.lastCoinGain = drop.amount;
  emitWealthyCoinShower(state, drop.x, drop.y, byMagnet ? 0.72 : 0.9, Math.min(6, drop.amount + 2));
  emitRipple(state, drop.x, drop.y, 10, 54, 0.42, '#FACC15', 'pop');
  emitFloatingText(
    state,
    drop.x,
    Math.max(76, drop.y - 24),
    `+${drop.amount} ALTIN`,
    '#FACC15'
  );
}

export type AbilityActivationFailureReason =
  | 'not_playing'
  | 'on_cooldown'
  | 'level_cap_reached'
  | 'already_active'
  | 'no_valid_target'
  | 'targeting_cancelled';

export interface ActivateAbilityResult {
  readonly ok: boolean;
  readonly abilityId: AbilityId;
  readonly reason?: AbilityActivationFailureReason;
  readonly affectedGhostId?: number;
  /** True when Sihirli Ağ entered manual ghost target selection mode (zero charge consumed yet) */
  readonly targetingArmed?: boolean;
}

/**
 * Activates one of the 5 active gameplay abilities on the live GameState.
 * Strictly validates gameplay phase, difficulty-scaled cooldowns & per-level caps,
 * and target eligibility (e.g. Sihirli Ağ strictly ignores Bosses and never wastes a charge).
 */
export function activateAbility(
  state: GameState,
  abilityId: AbilityId
): ActivateAbilityResult {
  if (
    state.phase !== 'playing' ||
    state.levelTransitionTimer > 0 ||
    state.levelCompleteRetreatTimer > 0 ||
    state.bossDefeatTimer > 0 ||
    state.lives <= 0
  ) {
    return { ok: false, abilityId, reason: 'not_playing' };
  }

  const ab = state.abilities;
  const def = ABILITY_DEFINITIONS[abilityId];
  const maxUses = getAbilityMaxUsesPerLevel(abilityId, state.difficulty);
  if ((ab.usesThisLevel[abilityId] ?? 0) >= maxUses) {
    return { ok: false, abilityId, reason: 'level_cap_reached' };
  }
  if ((ab.cooldowns[abilityId] ?? 0) > 0) {
    return { ok: false, abilityId, reason: 'on_cooldown' };
  }

  const cooldownSec = getAbilityCooldownSec(abilityId, state.difficulty);

  const triggerMatchingDemoEffect = (activatedId: AbilityId) => {
    if (
      state.activeItemDemo &&
      (state.activeItemDemo.phase === 'awaiting_use' || state.activeItemDemo.phase === 'staging') &&
      state.activeItemDemo.abilityId === activatedId
    ) {
      state.activeItemDemo.phase = 'effect_playing';
      state.activeItemDemo.effectElapsedSec = 0;
      // Release demo/surge flags on all live ghosts so they stay 100% real, clickable, and
      // reward-giving gameplay objects under the active ability's real effect!
      for (let i = 0; i < state.ghosts.length; i++) {
        const g = state.ghosts[i];
        if (g.isIntroDemoGhost || g.isIntroSurgeGhost) {
          g.isIntroDemoGhost = false;
          g.isIntroSurgeGhost = false;
          g.noMissPenalty = false;
        }
      }
      if (activatedId === 'ability_gold_magnet') {
        let staggerIdx = 0;
        for (let i = 0; i < state.drops.length; i++) {
          const d = state.drops[i];
          if (d.isIntroDemoDrop && !d.collected && !state.collectedDropIds.has(d.id)) {
            d.magnetDelaySec = staggerIdx * 0.055;
            staggerIdx += 1;
          }
        }
      }
    }
  };

  if (abilityId === 'ability_magic_lantern') {
    if (ab.lanternRemaining > 0) {
      return { ok: false, abilityId, reason: 'already_active' };
    }
    ab.lanternRemaining = def.durationSec;
    // Allow any completely submerged (not yet tappable) ghost to finish emerging naturally before freezing;
    // any already-visible ghost freezes in place immediately without teleporting emergeProgress.
    for (let i = 0; i < state.ghosts.length; i++) {
      const g = state.ghosts[i];
      if (!g.ambient && g.lifecycle !== 'dying' && !g.caught) {
        if (!g.isBoss && g.emergeProgress < 0.16) {
          g.lanternAllowEmerge = true;
        }
      }
    }
    ab.cooldowns[abilityId] = cooldownSec;
    ab.usesThisLevel[abilityId] = (ab.usesThisLevel[abilityId] ?? 0) + 1;
    triggerMatchingDemoEffect(abilityId);
    emitFloatingText(state, state.width * 0.5, Math.max(108, state.height * 0.24), 'SİHİRLİ FENER · 3sn DONMA!', '#BAE6FD');
    return { ok: true, abilityId };
  }

  if (abilityId === 'ability_hourglass') {
    if (ab.hourglassRemaining > 0) {
      return { ok: false, abilityId, reason: 'already_active' };
    }
    ab.hourglassRemaining = def.durationSec;
    ab.cooldowns[abilityId] = cooldownSec;
    ab.usesThisLevel[abilityId] = (ab.usesThisLevel[abilityId] ?? 0) + 1;
    triggerMatchingDemoEffect(abilityId);
    emitFloatingText(state, state.width * 0.5, Math.max(108, state.height * 0.24), 'ZAMAN YAVAŞLADI · 4sn', '#A5F3FC');
    return { ok: true, abilityId };
  }

  if (abilityId === 'ability_magic_net') {
    if (ab.netTargetingActive) {
      ab.netTargetingActive = false;
      return { ok: false, abilityId, reason: 'targeting_cancelled' };
    }
    if (ab.netRemaining > 0 && ab.nettedGhostId !== null) {
      return { ok: false, abilityId, reason: 'already_active' };
    }
    // Manual target selection: NEVER auto-select a random ghost and NEVER consume a charge yet.
    // Charge, cooldown, and level usage are applied strictly when the player taps a valid non-Boss ghost.
    ab.netTargetingActive = true;
    emitFloatingText(
      state,
      state.width * 0.5,
      Math.max(108, state.height * 0.24),
      'SİHİRLİ AĞ · HEDEF HAYALETE DOKUN!',
      '#BBF7D0'
    );
    return { ok: true, abilityId, targetingArmed: true };
  }

  if (abilityId === 'ability_swamp_shield') {
    if (ab.shieldRemaining > 0) {
      return { ok: false, abilityId, reason: 'already_active' };
    }
    ab.shieldRemaining = def.durationSec;
    ab.shieldBlocksRemaining = 999;
    ab.cooldowns[abilityId] = cooldownSec;
    ab.usesThisLevel[abilityId] = (ab.usesThisLevel[abilityId] ?? 0) + 1;
    triggerMatchingDemoEffect(abilityId);
    emitFloatingText(state, state.width * 0.5, Math.max(108, state.height * 0.24), 'BATAKLIK KALKANI · 5sn', '#86EFAC');
    return { ok: true, abilityId };
  }

  if (abilityId === 'ability_gold_magnet') {
    if (ab.magnetRemaining > 0) {
      return { ok: false, abilityId, reason: 'already_active' };
    }
    ab.magnetRemaining = def.durationSec;
    ab.cooldowns[abilityId] = cooldownSec;
    ab.usesThisLevel[abilityId] = (ab.usesThisLevel[abilityId] ?? 0) + 1;
    triggerMatchingDemoEffect(abilityId);
    emitFloatingText(state, state.width * 0.5, Math.max(108, state.height * 0.24), 'ALTIN MIKNATISI · 8sn', '#FDE047');
    return { ok: true, abilityId };
  }

  return { ok: false, abilityId, reason: 'not_playing' };
}

/**
 * Smooth, non-teleporting tap-1 lateral escape dash for Ateşli Hayalet.
 * Driven strictly by Tap 1 (`fieryDodgeTimer > 0`), clamped cleanly inside screen bounds,
 * so the hitbox and visual sprite stay 100% aligned throughout the dash and Tap 2 catches cleanly.
 */
function stepFieryProximityDodge(
  state: GameState,
  ghost: GhostEntity,
  spawn: SpawnPoint,
  dt: number,
  rng: () => number
): void {
  const margin = Math.max(62, 54 * spawn.scale);
  const minOffset = margin - spawn.x;
  const maxOffset = state.width - margin - spawn.x;

  if ((ghost.fieryDodgeTimer ?? 0) > 0) {
    const duration = Math.max(0.08, ghost.fieryDodgeDuration ?? 0.26);
    const nextTimer = Math.max(0, (ghost.fieryDodgeTimer ?? 0) - dt);
    ghost.fieryDodgeTimer = nextTimer;
    const t = Math.max(0, Math.min(1, 1 - nextTimer / duration));
    const eased = easeOutCubic(t);
    const startX = ghost.fieryDodgeStartOffsetX ?? ghost.dodgeOffsetX ?? 0;
    const targetX = Math.max(
      minOffset,
      Math.min(maxOffset, ghost.fieryDodgeTargetOffsetX ?? startX)
    );
    ghost.dodgeOffsetX = Math.max(minOffset, Math.min(maxOffset, lerp(startX, targetX, eased)));
    ghost.tilt = (ghost.fieryDodgeDir ?? 1) * 0.26 * (1 - eased);

    // Subtle trailing flame spark while dashing laterally
    if (rng() < 0.45) {
      emitParticle(
        state,
        spawn.x + ghost.dodgeOffsetX,
        spawn.y - 26 * spawn.scale,
        -(ghost.fieryDodgeDir ?? 1) * (28 + rng() * 32),
        -22 - rng() * 18,
        (2.4 + rng() * 2.0) * spawn.scale,
        0.24,
        -12,
        rng() < 0.5 ? '#F97316' : '#FDE047',
        'flame'
      );
    }

    if (nextTimer <= 0) {
      ghost.dodgeOffsetX = targetX;
      ghost.dodgeVelX = 0;
    }
    return;
  }

  // Keep resting offset clamped safely inside screen bounds on viewport resize
  const currentOffset = ghost.dodgeOffsetX ?? 0;
  ghost.dodgeOffsetX = Math.max(minOffset, Math.min(maxOffset, currentOffset));
  ghost.dodgeVelX = 0;
}

/**
 * Smooth, heavy, continuous ease-out emergence choreography while rising from beneath the swamp.
 * Applies a viscous, deliberate upward lift (0 -> 1) with ZERO overshoot, pop, or sudden snap
 * consistently across every ghost species while preserving subtle character personality.
 */
function applyCharacterEmergeAnimation(
  ghost: GhostEntity,
  def: CharacterDefinition,
  progress: number
): void {
  const dir = Math.sin(ghost.wobbleSeed) >= 0 ? 1 : -1;
  const heavyEase = easeOutSwampHeavy(progress);
  const gentleArc = Math.sin(progress * Math.PI);

  // Strictly monotonic smooth ease-out rise from 0.0 -> 1.0 (no bounce/overshoot/snap)
  ghost.emergeProgress = heavyEase;

  switch (def.emergeStyle) {
    case 'hop-pop': {
      // Small Ghost: soft gradual upward rise with gentle curious tilt
      ghost.scaleX = lerp(0.95, 1.0, heavyEase);
      ghost.scaleY = lerp(1.05, 1.0, heavyEase);
      ghost.tilt = dir * gentleArc * 0.05;
      ghost.offsetX = dir * gentleArc * 2.5;
      ghost.offsetY = 0;
      break;
    }
    case 'stretch-uncoil': {
      // Tall Ghost: slow graceful vertical column rise with subtle organic sway
      ghost.scaleX = lerp(0.93, 1.0, heavyEase);
      ghost.scaleY = lerp(1.07, 1.0, heavyEase);
      ghost.tilt = dir * gentleArc * 0.04;
      ghost.offsetX = Math.sin(progress * Math.PI * 1.2) * 2.5 * (1 - progress * 0.4);
      ghost.offsetY = 0;
      break;
    }
    case 'heavy-heave':
    case 'titan-rise': {
      // Fat & Giant Ghosts: broad, heavy viscous emergence from thick swamp mud
      ghost.scaleX = lerp(0.97, 1.0, heavyEase) + gentleArc * 0.025;
      ghost.scaleY = lerp(0.96, 1.0, heavyEase);
      ghost.tilt = Math.sin(progress * Math.PI) * 0.025;
      ghost.offsetX = 0;
      ghost.offsetY = 0;
      break;
    }
    case 'lunge-surge': {
      // Fast Ghost (when emerging): sleek gradual forward-leaning rise without sudden lunge pop
      ghost.scaleX = lerp(0.95, 1.0, heavyEase);
      ghost.scaleY = lerp(1.05, 1.0, heavyEase);
      ghost.tilt = dir * gentleArc * 0.06;
      ghost.offsetX = 0;
      ghost.offsetY = 0;
      break;
    }
    case 'radiant-float':
    case 'royal-gleam': {
      // Rare & Wealthy Ghosts: poised, heavy, majestic rise out of the swamp
      ghost.scaleX = lerp(0.96, 1.0, heavyEase);
      ghost.scaleY = lerp(1.04, 1.0, heavyEase);
      ghost.tilt = gentleArc * 0.03;
      ghost.offsetX = Math.sin(progress * Math.PI) * 2.0;
      ghost.offsetY = 0;
      break;
    }
    case 'billow':
    default: {
      // Normal & remaining Ghosts: steady, continuous viscous rise with subtle organic breadth
      ghost.scaleX = lerp(0.96, 1.0, heavyEase) + gentleArc * 0.02;
      ghost.scaleY = lerp(1.04, 1.0, heavyEase);
      ghost.tilt = dir * gentleArc * 0.03;
      ghost.offsetX = 0;
      ghost.offsetY = 0;
      break;
    }
  }
}

/**
 * Character-specific idle hover choreography while lingering above the swamp.
 * Scaled smoothly by ghost.speedMultiplier so higher levels & brisk variants visibly move faster.
 */
function applyCharacterHoverAnimation(
  ghost: GhostEntity,
  def: CharacterDefinition
): void {
  const speed = Math.max(0.8, Math.min(1.55, ghost.speedMultiplier || 1));
  const t = ghost.age * speed;
  const seed = ghost.wobbleSeed;

  // Volume-preserving damped jelly-spring oscillation layered seamlessly onto each species' idle dance
  const jelly = ghost.jellyAmp * Math.sin(ghost.jellyPhase);
  const jellyScaleX = 1 + jelly;
  const jellyScaleY = 1 / Math.max(0.72, 1 + jelly * 0.9);

  switch (def.hoverStyle) {
    case 'nimble-bob': {
      // Small Ghost: rapid energetic zig-zag hops & playful side darts
      ghost.offsetX = Math.sin(t * 7.2 + seed) * 18;
      ghost.offsetY = -Math.abs(Math.sin(t * 8.4 + seed)) * 13;
      ghost.tilt = Math.cos(t * 7.2 + seed) * 0.18;
      ghost.scaleX = (1 + Math.sin(t * 8.4 + seed) * 0.085) * jellyScaleX;
      ghost.scaleY = (1 - Math.sin(t * 8.4 + seed) * 0.08) * jellyScaleY;
      break;
    }
    case 'pendulum-loom': {
      // Tall Ghost: wide hypnotic serpentine pendulum sway & vertical elongation pulse
      ghost.offsetX = Math.sin(t * 1.85 + seed) * 16;
      ghost.offsetY = Math.sin(t * 2.4 + seed) * 5.5;
      ghost.tilt = Math.sin(t * 1.85 + seed) * 0.16;
      ghost.scaleX = (1 - Math.sin(t * 2.8 + seed) * 0.065) * jellyScaleX;
      ghost.scaleY = (1 + Math.sin(t * 2.8 + seed) * 0.075) * jellyScaleY;
      break;
    }
    case 'jelly-wobble': {
      // Fat Ghost: heavy slow low-center bounce with gentle left-right sway & wide belly jiggle
      ghost.offsetX = Math.sin(t * 1.6 + seed) * 6.5;
      ghost.offsetY = Math.sin(t * 3.1 + seed) * 5.2;
      ghost.tilt = Math.sin(t * 1.6 + seed) * 0.06;
      ghost.scaleX = (1 + Math.sin(t * 4.8 + seed) * 0.115) * jellyScaleX;
      ghost.scaleY = (1 - Math.sin(t * 4.8 + seed) * 0.1) * jellyScaleY;
      break;
    }
    case 'predator-surge': {
      // Yaklaşan Hayalet (fallback hover): fierce darting predatory bob
      ghost.offsetX = Math.sin(t * 8.6 + seed) * 14;
      ghost.offsetY = Math.cos(t * 7.2 + seed) * 5.5;
      ghost.tilt = Math.cos(t * 8.6 + seed) * 0.17;
      ghost.scaleX = (1 + Math.sin(t * 10 + seed) * 0.065) * jellyScaleX;
      ghost.scaleY = (1 - Math.sin(t * 10 + seed) * 0.055) * jellyScaleY;
      break;
    }
    case 'mystic-orbit': {
      // Rare Ghost: distinct figure-8 Lissajous levitation orbit
      ghost.offsetX = Math.sin(t * 3.2 + seed) * 15;
      ghost.offsetY = Math.sin(t * 6.4 + seed) * 8 - 5;
      ghost.tilt = Math.cos(t * 3.2 + seed) * 0.09;
      ghost.scaleX = (1 + Math.sin(t * 4.4 + seed) * 0.06) * jellyScaleX;
      ghost.scaleY = (1 - Math.sin(t * 4.4 + seed) * 0.05) * jellyScaleY;
      break;
    }
    case 'calm-sway':
    default: {
      // Normal Ghost: gentle left-right floating sway with subtle head tilt
      ghost.offsetX = Math.sin(t * 2.1 + seed) * 9.5;
      ghost.offsetY = Math.sin(t * 3.4 + seed) * 5.8;
      ghost.tilt = Math.sin(t * 2.1 + seed) * 0.085;
      ghost.scaleX = (1 + Math.sin(t * 3.4 + seed) * 0.052) * jellyScaleX;
      ghost.scaleY = (1 - Math.sin(t * 3.4 + seed) * 0.046) * jellyScaleY;
      break;
    }
  }
}

/**
 * Character-specific squash-on-catch + gravity fall-back-into-swamp death choreography.
 * Returns true once the mid-air pop burst moment is reached.
 */
function applyCharacterDeathAnimation(
  ghost: GhostEntity,
  def: CharacterDefinition,
  progress: number,
  dt: number
): boolean {
  const startH = Math.max(0.18, ghost.deathStartEmerge);
  const tiltDir = ghost.tilt >= 0 ? 1 : -1;

  switch (def.deathStyle) {
    case 'zip-pop': {
      // Small Ghost: playful gentle recoil bob then zips smoothly back beneath the swamp
      if (progress < 0.28) {
        const t = progress / 0.28;
        ghost.emergeProgress = startH;
        ghost.scaleX = lerp(1.2, 1.06, easeOutCubic(t));
        ghost.scaleY = lerp(0.8, 0.94, easeOutCubic(t));
        ghost.tilt = tiltDir * lerp(0.1, 0.28, t);
        ghost.opacity = 1;
        return false;
      }
      const fallT = (progress - 0.28) / 0.72;
      ghost.emergeProgress = Math.max(-0.08, lerp(startH, -0.08, easeInCubic(fallT)));
      ghost.scaleX = lerp(1.06, 0.92, fallT);
      ghost.scaleY = lerp(0.94, 1.02, fallT);
      ghost.tilt = tiltDir * lerp(0.24, 0.12, fallT);
      ghost.opacity = 1;
      return true;
    }
    case 'accordion-collapse': {
      // Tall Ghost: organic vertical slump then glides cleanly down into the bog
      const midH = startH * 0.80;
      if (progress < 0.30) {
        const t = progress / 0.30;
        ghost.scaleX = lerp(1.06, 1.24, easeOutCubic(t));
        ghost.scaleY = lerp(0.94, 0.64, easeOutCubic(t));
        ghost.emergeProgress = lerp(startH, midH, t);
        ghost.tilt = tiltDir * lerp(0.08, 0.14, t);
        ghost.opacity = 1;
        return false;
      }
      const fallT = (progress - 0.30) / 0.70;
      ghost.emergeProgress = Math.max(-0.08, lerp(midH, -0.08, easeInCubic(fallT)));
      ghost.scaleX = lerp(1.24, 1.04, fallT);
      ghost.scaleY = lerp(0.64, 0.84, fallT);
      ghost.opacity = 1;
      return true;
    }
    case 'inflate-burst': {
      // Fat Ghost: soft plump jelly wobble then heavy splashdown back into the swamp
      if (progress < 0.30) {
        const t = progress / 0.30;
        ghost.emergeProgress = startH;
        ghost.scaleX = lerp(1.15, 1.28, easeOutCubic(t));
        ghost.scaleY = lerp(0.88, 1.04, easeOutCubic(t));
        ghost.offsetX = Math.sin(progress * 32) * 3.5 * (1 - t * 0.4);
        ghost.opacity = 1;
        return false;
      }
      const fallT = (progress - 0.30) / 0.70;
      ghost.emergeProgress = Math.max(-0.08, lerp(startH, -0.08, easeInCubic(fallT)));
      ghost.scaleX = lerp(1.28, 1.08, fallT);
      ghost.scaleY = lerp(1.04, 0.86, fallT);
      ghost.offsetX *= 0.85;
      ghost.opacity = 1;
      return true;
    }
    case 'streak-shatter': {
      // Approaching Ghost: crisp recoil then melts directly back into the swamp surface
      if (progress < 0.26) {
        const t = progress / 0.26;
        ghost.emergeProgress = startH;
        ghost.scaleX = lerp(1.24, 1.34, easeOutCubic(t));
        ghost.scaleY = lerp(0.74, 0.68, easeOutCubic(t));
        ghost.offsetX += tiltDir * dt * 22;
        ghost.tilt = tiltDir * lerp(0.12, 0.20, t);
        ghost.opacity = 1;
        return false;
      }
      const fallT = (progress - 0.26) / 0.74;
      ghost.emergeProgress = Math.max(-0.08, lerp(startH, -0.08, easeInCubic(fallT)));
      ghost.scaleX = lerp(1.34, 1.02, fallT);
      ghost.scaleY = lerp(0.68, 0.92, fallT);
      ghost.offsetX *= 0.9;
      ghost.opacity = 1;
      return true;
    }
    case 'radiant-nova': {
      // Rare Ghost: graceful recoil then descends smoothly back into the swamp mass
      if (progress < 0.30) {
        const t = progress / 0.30;
        const breath = 1 + Math.sin(t * Math.PI) * 0.07;
        ghost.emergeProgress = startH;
        ghost.scaleX = lerp(1.18, 1.06, t) * breath;
        ghost.scaleY = lerp(0.84, 1.02, t) * breath;
        ghost.tilt = tiltDir * Math.sin(t * Math.PI) * 0.14;
        ghost.opacity = 1;
        return false;
      }
      const fallT = (progress - 0.30) / 0.70;
      ghost.emergeProgress = Math.max(-0.08, lerp(startH, -0.08, easeInCubic(fallT)));
      ghost.scaleX = lerp(1.06, 0.94, fallT);
      ghost.scaleY = lerp(1.02, 0.94, fallT);
      ghost.tilt = tiltDir * lerp(0.12, 0.06, fallT);
      ghost.opacity = 1;
      return true;
    }
    case 'squash-pop':
    default: {
      // Normal Ghost: brief impact recoil -> smooth downward collapse & liquid merge into swamp
      const squashH = startH * 0.90;
      if (progress < 0.24) {
        const squashT = progress / 0.24;
        ghost.scaleX = lerp(1.18, 1.24, easeOutCubic(squashT));
        ghost.scaleY = lerp(0.82, 0.74, easeOutCubic(squashT));
        ghost.emergeProgress = lerp(startH, squashH, squashT);
        ghost.tilt = tiltDir * lerp(0.08, 0.14, squashT);
        ghost.opacity = 1;
        return false;
      }
      const fallT = (progress - 0.24) / 0.76;
      ghost.emergeProgress = Math.max(-0.08, lerp(squashH, -0.08, easeInCubic(fallT)));
      ghost.scaleX = lerp(1.24, 1.06, fallT);
      ghost.scaleY = lerp(0.74, 0.92, fallT);
      ghost.tilt = tiltDir * lerp(0.14, 0.04, fallT);
      ghost.opacity = 1;
      return true;
    }
  }
}

export function getHudSnapshot(state: GameState): HudSnapshot {
  const activeBoss = getActiveBoss(state);
  const bossHud: BossHudInfo | null =
    activeBoss && activeBoss.boss
      ? {
          tier: activeBoss.boss.tier,
          name: activeBoss.boss.name,
          hp: activeBoss.boss.hp,
          maxHp: activeBoss.boss.maxHp,
          approaching: activeBoss.boss.attackPhase === 'approach',
          defeated: activeBoss.caught || activeBoss.boss.hp <= 0,
          attackPhase: activeBoss.boss.attackPhase,
          attackCount: activeBoss.boss.attackCount,
          attackCooldownRemaining: Number(activeBoss.boss.attackTimer.toFixed(1)),
        }
      : null;

  const comboProg = getComboProgress(state.streak);
  const isMaxLevel = state.level >= getActiveMaxLevel(state.isAdminTest);
  const safeRequiredXp = Math.max(1, state.levelRequiredXp);
  const levelXpPercent = isMaxLevel
    ? 100
    : Math.max(0, Math.min(100, Math.round((state.levelXp / safeRequiredXp) * 100)));
  const levelXpRemaining = isMaxLevel ? 0 : Math.max(0, safeRequiredXp - state.levelXp);

  return {
    phase: state.phase,
    difficulty: state.difficulty,
    difficultyMultiplier: getDifficultyMultiplier(state.difficulty),
    level: state.level,
    levelCaught: state.levelCaught,
    levelXp: state.levelXp,
    levelRequiredXp: state.levelRequiredXp,
    levelXpPercent,
    levelXpRemaining,
    isMaxLevel,
    lastExpGain: state.lastExpGain,
    levelIntro: state.levelIntroInfo,
    levelScore: state.levelScore,
    levelStartScore: state.levelStartScore,
    levelRequiredPoints: state.levelRequiredPoints,
    levelTarget: state.levelTarget,
    levelRemaining: Math.max(0, state.levelRequiredPoints - state.levelScore),
    levelTransition: state.levelTransitionInfo,
    newGhostUnlock: state.newGhostUnlockInfo,
    score: state.score,
    bestScore: state.bestScore,
    runXp: state.runXp,
    runCoins: state.runCoins,
    coinGainTick: state.coinGainTick,
    lastCoinGain: state.lastCoinGain,
    timeRemaining: Math.ceil(state.timeRemaining),
    caughtCount: state.caughtCount,
    missedCount: state.missedCount,
    maxEscapedGhosts: getMaxEscapedGhosts(state.difficulty),
    gameOverReason: state.gameOverReason,
    reviveUsedInSession: state.reviveUsedInSession,
    lives: state.lives,
    maxLives: state.maxLives,
    runLivesCollected: state.runLivesCollected,
    lifeGainTick: state.lifeGainTick,
    lifeLossTick: state.lifeLossTick,
    streak: state.streak,
    maxCombo: state.maxCombo,
    comboMultiplier: comboProg.multiplier,
    comboNextMultiplier: comboProg.nextMultiplier,
    comboNextThreshold: comboProg.nextThreshold,
    comboProgressInTier: comboProg.currentStep,
    comboStepSize: comboProg.stepTarget,
    comboBreakActive: state.comboBreakTimer > 0,
    comboBreakPrevMultiplier: state.comboBreakPrevMultiplier,
    comboLevelUpActive: state.comboLevelUpTimer > 0,
    boss: bossHud,
    bossDefeat: state.bossDefeatInfo,
    isAdminTest: state.isAdminTest,
    adminSpeedMultiplier: state.adminSpeedMultiplier,
    helperCompanion: buildHelperCompanionHudInfo(state.helperCompanion, state.difficulty),
    abilities: buildAbilityHudSnapshot(state.abilities, state.difficulty),
    itemIntroSurgeActive: state.itemIntroSurgeActive,
    activeItemDemoLevel: state.activeItemDemo?.level ?? null,
    activeItemDemoAbilityId: state.activeItemDemo?.abilityId ?? null,
    summary: state.summary,
  };
}
