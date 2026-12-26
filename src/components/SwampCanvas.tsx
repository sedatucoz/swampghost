import React, { memo, useEffect, useImperativeHandle, useRef } from 'react';
import { projectApproachPose } from '../game/approachMovement';
import { GhostTapSoundTracker, swampAudio } from '../game/audio';
import {
  activateAbility,
  adminAddExp,
  adminForceGhostEscape,
  adminSetComboStreak,
  adminSetDifficulty,
  adminSetLevelExp,
  adminSetLives,
  adminSpawnLifeDrop,
  adminTriggerLevelIntro,
  advanceAdminBossToLowerBoundary,
  cancelItemIntroDemo,
  commitItemIntroUse,
  confirmArenaStart,
  createDefaultSeenGhostIntros,
  createInitialState,
  dismissNewGhostUnlock,
  enterLevelCompleteRetreat,
  finishRound,
  getGhostVisualBounds,
  getHudSnapshot,
  handlePointerTap,
  isGhostTappable,
  LEVEL_PREPARATION_DURATION_SEC,
  pauseGame,
  resizeWorld,
  resumeGame,
  returnToTitle,
  reviveFromGameOver,
  setActiveHelperCompanion,
  setAdminBossHp,
  setAdminSpeedMultiplier,
  setDefeatedBosses,
  setGameCosmetics,
  setGameDifficulty,
  setPermanentMaxLives,
  grantCurrentLives,
  setPointerPosition,
  setSeenGhostIntros,
  spawnAdminGhostBatch,
  spawnAdminRegularGhost,
  spawnBossForLevel,
  spawnDropItem,
  spawnRandomGhost,
  startGame,
  startItemIntroSurge,
  stepGame,
  stopItemIntroSurge,
  type ActivateAbilityResult,
} from '../game/engine';
import {
  type AbilityHudSnapshot,
  type AbilityId,
  buildAbilityHudSnapshot,
} from '../game/abilities';
import { countActiveCosmeticEffects } from '../game/cosmeticEffects';
import { type EffectId } from '../game/cosmetics';
import type { HelperCompanionConfig } from '../game/helperCompanion';
import { isBossLevel } from '../game/boss';
import { MAX_GAME_LEVEL, MAX_PLAYABLE_RELEASE_LEVEL } from '../game/levels';
import { evaluateLevelItemIntroPhase } from '../game/levelItemGifts';
import { getCharacterDefinition } from '../game/characters';
import {
  createEmptyStepEvents,
  FixedTimestepAccumulator,
  hasActiveForegroundVfx,
  mergeGameStepEvents,
} from '../game/fixedTimestep';
import {
  DEFAULT_DIFFICULTY,
  type DifficultyId,
  getComboMultiplierForStreak,
  getMaxEscapedGhosts,
  resolveDifficultyId,
} from '../game/difficulty';
import type { GameplayProgressionEvent } from '../game/progressionSystem';
import {
  triggerHapticFeedback,
  VISUAL_EFFECT_INTENSITY_META,
  type VisualEffectIntensity,
} from '../game/playerSystems';
import {
  analyzeDeviceHardware,
  collectDeviceHardwareProbe,
  DEFAULT_PERFORMANCE_MODE,
  DynamicPerformanceMonitor,
  getPerformanceProfileSpec,
  type PerformanceProfileId,
  type PerformanceProfileMode,
  resolveCanvasDprForProfile,
  resolveEffectivePerformanceProfile,
  shouldRenderFrameForProfile,
} from '../game/performanceProfile';
import {
  loadDefeatedBossesForDifficulty,
  saveDefeatedBossesForDifficulty,
} from '../game/mapProgress';
import {
  getReferenceGhostSpriteLoadSummary,
  preloadReferenceGhostSprites,
} from '../game/referenceGhostSprites';
import { SwampSceneRenderer } from '../game/renderer';
import { computeDepthScale, getSwampSpawnBounds } from '../game/spawnLayout';
import {
  resetSwampDeformationMesh,
  sampleSwampMeshHorizonY,
  stepSwampDeformationMesh,
  triggerGlobalSwampDescent,
} from '../game/swampDeformationMesh';
import { buildSwampAttractors, resolveLiveGhostBaseY } from '../game/swampFlow';
import type {
  AdminGhostSpawnOptions,
  AdminIntroTriggerRequest,
  DefeatedBossState,
  GameState,
  GhostKind,
  HudSnapshot,
  PoolSurfaceState,
  RunSummary,
  SeenGhostIntrosState,
  SpawnPoint,
} from '../game/types';

const SEEN_GHOST_INTROS_STORAGE_KEY = 'swamp-ghost-seen-intros-v1';

function readPersistedSeenGhostIntros(): SeenGhostIntrosState {
  const base = createDefaultSeenGhostIntros();
  try {
    const raw = window.localStorage.getItem(SEEN_GHOST_INTROS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SeenGhostIntrosState> | null;
      if (parsed && typeof parsed === 'object') {
        base.normal = Boolean(parsed.normal);
        base.small = Boolean(parsed.small);
        base.approacher = Boolean(parsed.approacher);
        base.tall = Boolean(parsed.tall);
        base.fat = Boolean(parsed.fat);
        base.scholar = Boolean(parsed.scholar);
        base.scary = Boolean(parsed.scary);
        base.fiery = Boolean(parsed.fiery);
        base.prankster = Boolean(parsed.prankster);
        base.wealthy = Boolean(parsed.wealthy);
        base.level6 = Boolean(parsed.level6);
        base.group11 = Boolean(parsed.group11);
      }
    }
  } catch {
    // Ignore storage restrictions
  }
  return base;
}

function writePersistedSeenGhostIntros(seen: SeenGhostIntrosState): void {
  try {
    window.localStorage.setItem(SEEN_GHOST_INTROS_STORAGE_KEY, JSON.stringify(seen));
  } catch {
    // Ignore storage restrictions
  }
}

export interface LevelCompletedEvent {
  completionId: string;
  difficulty: DifficultyId;
  completedLevel: number;
  score: number;
  coins: number;
  xp: number;
  escapedCount: number;
  escapeLimit: number;
  livesRemaining: number;
  isBoss: boolean;
  rewardPoints: number;
  isAdminTest: boolean;
}

export interface SwampCanvasHandle {
  start: (difficulty?: DifficultyId) => void;
  startLevel: (level: number, difficulty?: DifficultyId, initialLives?: number) => void;
  prepareLevelForStartConfirm: (level: number, difficulty?: DifficultyId, initialLives?: number) => void;
  confirmArenaStart: () => boolean;
  restart: (difficulty?: DifficultyId) => void;
  startAdminLevel: (level: number, difficulty?: DifficultyId) => void;
  spawnAdminRegularGhost: (kind: GhostKind, options?: AdminGhostSpawnOptions) => boolean;
  spawnAdminGhostBatch: (kind: GhostKind, options?: AdminGhostSpawnOptions) => number;
  setAdminSpeedMultiplier: (multiplier: number) => boolean;
  setAdminBossHp: (hp: number) => boolean;
  advanceAdminBossToLowerBoundary: () => boolean;
  adminAddExp: (amount: number) => boolean;
  adminSetLevelExp: (targetLevelXp: number) => boolean;
  adminSetComboStreak: (streak: number) => boolean;
  adminSetDifficulty: (difficulty: DifficultyId) => boolean;
  adminTriggerLevelIntro: (req: AdminIntroTriggerRequest) => boolean;
  adminForceGhostEscape: () => boolean;
  adminSetLives: (lives: number) => boolean;
  adminSpawnLifeDrop: () => boolean;
  dismissNewGhostUnlock: () => void;
  revive: (mode: 'ad' | 'extra_life', consumeRunLife?: boolean) => boolean;
  setDifficulty: (difficulty: DifficultyId) => void;
  pause: () => void;
  resume: () => void;
  returnToTitle: () => void;
  activateAbility: (abilityId: AbilityId) => ActivateAbilityResult;
  startItemIntroSurge: () => boolean;
  stopItemIntroSurge: () => void;
  commitItemIntroUse: () => boolean;
  cancelItemIntroDemo: () => void;
  setPermanentMaxLives: (maxLives: number) => void;
  grantCurrentLives: (amount: number, source: 'chest' | 'ghost_drop' | 'shop_purchase') => number;
  beginLevelCompleteRetreat: (durationSec?: number) => void;
}

interface SwampCanvasProps {
  initialBestScore: number;
  initialDifficulty?: DifficultyId;
  autostart: boolean;
  initialLevel?: number;
  /** Authoritative permanent max-life capacity (3 + purchased +1 Can packs) */
  permanentMaxLives?: number;
  activeHelper?: HelperCompanionConfig;
  equippedEffectId?: EffectId | null;
  effectsEnabled?: boolean;
  effectIntensity?: VisualEffectIntensity;
  performanceMode?: PerformanceProfileMode;
  vibrationEnabled?: boolean;
  onHudChange: (snapshot: HudSnapshot) => void;
  onBestScoreChange: (bestScore: number) => void;
  onRunFinished?: (summary: RunSummary) => void;
  onLevelCompleted?: (event: LevelCompletedEvent) => void;
  onGameplayEvent?: (event: GameplayProgressionEvent) => void;
  /** Gifted level (2-6) eligible for delayed 5s real-gameplay item intro, or null */
  pendingItemIntroLevel?: number | null;
  /** Called once after exact 5s normal play + brief ghost surge buildup to open item intro */
  onItemIntroReady?: (level: number) => void;
  /** Called when a manual-target ability (Sihirli Ağ) is applied to a valid tapped ghost */
  onManualAbilityApplied?: (abilityId: AbilityId) => void;
  /** Called when a manual-target ability tap misses or hits an invalid target (e.g., Boss) */
  onManualAbilityRejected?: (abilityId: AbilityId, reason: 'empty' | 'boss') => void;
  ref?: React.Ref<SwampCanvasHandle>;
}

declare global {
  interface Window {
    __SWAMP_GET_TARGETS__?: () => Array<{
      x: number;
      y: number;
      kind: string;
      mode: string;
      scale: number;
      isBoss?: boolean;
      hp?: number;
      maxHp?: number;
    }>;
    __SWAMP_SPAWN_CAST__?: () => number;
    __SWAMP_SPAWN_MORPH_STAGES__?: () => number;
    __SWAMP_SPAWN_CONVERGENCE_DEMO__?: (
      nx?: number,
      lifecycle?: 'bubbling' | 'rising' | 'hovering' | 'sinking',
      phaseFrac?: number,
      emergeProgress?: number,
      depthFrac?: number
    ) => number;
    __SWAMP_SPAWN_MULTI_RETURN_DEMO__?: () => number;
    __SWAMP_SPAWN_APPROACH_DEMO__?: (mode?: 'progression' | 'distant-gather') => number;
    __SWAMP_SPAWN_MULTI_CROWD_DEMO__?: (
      mode?: 'far-pair' | 'close-pair' | 'crowd-6' | 'align-20-75' | 'depth-pair' | 'staggered-depth'
    ) => number;
    __SWAMP_SPAWN_BOSS__?: (level?: number, advanceSec?: number) => number;
    __SWAMP_PERSISTENT_DEMO__?: {
      resetAndDescend: () => number;
      addGhost: (
        nx: number,
        kind?: GhostKind,
        depthT?: number
      ) => { id: number; x: number; y: number; scale: number } | null;
      addApproacher: (
        nx?: number,
        progress?: number
      ) => { id: number; x: number; y: number; scale: number } | null;
      clearAutoSpawn: () => void;
    };
    __SWAMP_GET_TOP_SURFACE__?: () => {
      cols: number;
      rows: number;
      width: number;
      height: number;
      horizonY: number;
      dispY: number[];
      dispX: number[];
      leftAnchorY: number;
      rightAnchorY: number;
      bottomMaxDisp: number;
      persistentPhase: string;
      globalDescentProgress: number;
      globalDescentPx: number;
      currentGlobalDropPx: number;
      activeDeformationIds: number[];
      ghosts: Array<{
        id: number;
        spawnX: number;
        spawnY: number;
        baseY: number;
        sampledHorizonY: number;
        errY: number;
        scale: number;
        kind: string;
        lifecycle: string;
      }>;
    };
    __SWAMP_END_ROUND__?: () => void;
    __SWAMP_START_LEVEL__?: (level: number, difficulty?: DifficultyId) => number;
    __SWAMP_SPAWN_NEW_CAST__?: () => number;
    __SWAMP_SPAWN_KIND__?: (kind: GhostKind, nx?: number) => { id: number; x: number; y: number } | null;
    __SWAMP_SPAWN_TEST_DROPS__?: () => Array<{
      id: number;
      kind: 'life' | 'gold';
      x: number;
      y: number;
      amount: number;
    }>;
    __SWAMP_FORCE_ESCAPE_LIMIT__?: () => {
      missedCount: number;
      maxEscapedGhosts: number;
      phase: string;
    };
    __SWAMP_GET_FLOATING_TEXTS__?: () => Array<{
      text: string;
      x: number;
      y: number;
      life: number;
    }>;
    __SWAMP_GET_STATE_SUMMARY__?: () => {
      phase: string;
      level: number;
      levelXp: number;
      levelRequiredXp: number;
      score: number;
      runXp: number;
      runCoins: number;
      missedCount: number;
      maxEscapedGhosts: number;
      lives: number;
      maxLives: number;
      streak: number;
      isAdminTest: boolean;
      defeatedBosses: DefeatedBossState;
      seenGhostIntros: SeenGhostIntrosState;
      shownLevelNoticesInRun: Record<number, boolean>;
      newGhostUnlock: unknown;
      levelIntro: unknown;
      lastExpGain: unknown;
      pendingGuaranteedIntro: { level: number; kind: string } | null;
      guaranteedIntroSpawnedLevels: Record<number, boolean>;
      boss: {
        kind: string;
        name: string;
        hp: number;
        maxHp: number;
        approachProgress: number;
        escapeTriggered: boolean;
        escapeCount: number;
        attackPhase: string;
        attackCount: number;
        attackWindup: number;
        attackLunge: number;
        reemergeDelay: number;
        screenX: number;
        screenY: number;
        emergeProgress: number;
      } | null;
      ghosts: Array<{
        id: number;
        kind: string;
        isBoss: boolean;
        encounterCategory?: string;
        hp: number;
        maxHp: number;
        lifecycle: string;
        emergeProgress: number;
        mirrored: boolean;
      }>;
      equippedEffectId: string | null;
      effectsEnabled: boolean;
      cosmeticEffectsCount: { bursts: number; trails: number };
      abilities: AbilityHudSnapshot;
      levelPlayElapsedSec: number;
      itemIntroSurgeActive: boolean;
      surgeGhostCount: number;
      spriteLoadSummary: ReturnType<typeof getReferenceGhostSpriteLoadSummary>;
    };
    __SWAMP_ADVANCE_BOSS_TO_ESCAPE__?: () => boolean;
  }
}

export const SwampCanvas = memo(function SwampCanvas({
  initialBestScore,
  initialDifficulty = DEFAULT_DIFFICULTY,
  autostart,
  initialLevel = 1,
  activeHelper,
  equippedEffectId = null,
  effectsEnabled = true,
  effectIntensity = 'normal',
  performanceMode = DEFAULT_PERFORMANCE_MODE,
  vibrationEnabled = true,
  onHudChange,
  onBestScoreChange,
  onRunFinished,
  onLevelCompleted,
  onGameplayEvent,
  permanentMaxLives = 3,
  pendingItemIntroLevel = null,
  onItemIntroReady,
  onManualAbilityApplied,
  onManualAbilityRejected,
  ref,
}: SwampCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<GameState | null>(null);
  const lastReportedRunIdRef = useRef<number>(0);
  const lastTriggeredItemIntroKeyRef = useRef<string>('');

  const permanentMaxLivesRef = useRef<number>(permanentMaxLives);
  permanentMaxLivesRef.current = permanentMaxLives;

  const activeHelperRef = useRef<HelperCompanionConfig | undefined>(activeHelper);
  activeHelperRef.current = activeHelper;

  const equippedEffectIdRef = useRef<EffectId | null>(equippedEffectId);
  equippedEffectIdRef.current = equippedEffectId;

  const effectsEnabledRef = useRef<boolean>(effectsEnabled);
  effectsEnabledRef.current = effectsEnabled;

  const effectIntensityRef = useRef<VisualEffectIntensity>(effectIntensity);
  effectIntensityRef.current = effectIntensity;

  const performanceModeRef = useRef<PerformanceProfileMode>(performanceMode);
  performanceModeRef.current = performanceMode;

  const vibrationEnabledRef = useRef<boolean>(vibrationEnabled);
  vibrationEnabledRef.current = vibrationEnabled;

  const onHudChangeRef = useRef(onHudChange);
  const onBestScoreChangeRef = useRef(onBestScoreChange);
  const onRunFinishedRef = useRef(onRunFinished);
  const onLevelCompletedRef = useRef(onLevelCompleted);
  const onGameplayEventRef = useRef(onGameplayEvent);
  const pendingItemIntroLevelRef = useRef<number | null>(pendingItemIntroLevel);
  const onItemIntroReadyRef = useRef(onItemIntroReady);
  const onManualAbilityAppliedRef = useRef(onManualAbilityApplied);
  const onManualAbilityRejectedRef = useRef(onManualAbilityRejected);
  onHudChangeRef.current = onHudChange;
  onBestScoreChangeRef.current = onBestScoreChange;
  onRunFinishedRef.current = onRunFinished;
  onLevelCompletedRef.current = onLevelCompleted;
  onGameplayEventRef.current = onGameplayEvent;
  pendingItemIntroLevelRef.current = pendingItemIntroLevel;
  onItemIntroReadyRef.current = onItemIntroReady;
  onManualAbilityAppliedRef.current = onManualAbilityApplied;
  onManualAbilityRejectedRef.current = onManualAbilityRejected;

  const syncHudRef = useRef<() => void>(() => {});

  useEffect(() => {
    const st = stateRef.current;
    if (!st) return;
    setPermanentMaxLives(st, permanentMaxLives, {
      syncCurrentLives: st.phase === 'title',
    });
    syncHudRef.current();
  }, [permanentMaxLives]);

  useEffect(() => {
    const st = stateRef.current;
    if (!st) return;
    if (
      setActiveHelperCompanion(
        st,
        activeHelper?.helperId ?? null,
        activeHelper?.level ?? 1,
        activeHelper?.enabled,
        {
          phoenixQuotaExhausted: activeHelper?.phoenixQuotaExhausted,
          phoenixQuotaRemainingSec: activeHelper?.phoenixQuotaRemainingSec,
        }
      )
    ) {
      syncHudRef.current();
    }
  }, [
    activeHelper?.helperId,
    activeHelper?.level,
    activeHelper?.enabled,
    activeHelper?.phoenixQuotaExhausted,
    activeHelper?.phoenixQuotaRemainingSec,
  ]);

  useEffect(() => {
    const st = stateRef.current;
    if (!st) return;
    setGameCosmetics(st, {
      equippedAccessories: {},
      equippedEffectId: equippedEffectId ?? null,
      effectsEnabled,
    });
  }, [equippedEffectId, effectsEnabled]);

  useImperativeHandle(
    ref,
    () => ({
      start(difficulty?: DifficultyId) {
        const st = stateRef.current;
        if (!st) return;
        const resolvedDiff = resolveDifficultyId(difficulty ?? st.difficulty);
        lastTriggeredItemIntroKeyRef.current = '';
        swampAudio.unlock();
        setDefeatedBosses(st, loadDefeatedBossesForDifficulty(resolvedDiff, undefined, resolvedDiff));
        setSeenGhostIntros(st, readPersistedSeenGhostIntros());
        startGame(st, Math.random, 1, resolvedDiff, false, undefined, {
          preparationDurationSec: LEVEL_PREPARATION_DURATION_SEC,
        });
        swampAudio.playStart();
        document.body.dataset.state = st.phase;
        bgCanvasRef.current?.focus();
        syncHudRef.current();
      },
      startLevel(level: number, difficulty?: DifficultyId, initialLives?: number) {
        const st = stateRef.current;
        if (!st) return;
        const resolvedDiff = resolveDifficultyId(difficulty ?? st.difficulty);
        const safeLevel = Math.min(MAX_PLAYABLE_RELEASE_LEVEL, Math.max(1, Math.floor(level)));
        lastTriggeredItemIntroKeyRef.current = '';
        swampAudio.unlock();
        setDefeatedBosses(st, loadDefeatedBossesForDifficulty(resolvedDiff, undefined, resolvedDiff));
        setSeenGhostIntros(st, readPersistedSeenGhostIntros());
        startGame(st, Math.random, safeLevel, resolvedDiff, false, initialLives, {
          preparationDurationSec: LEVEL_PREPARATION_DURATION_SEC,
        });
        swampAudio.playStart();
        document.body.dataset.state = st.phase;
        bgCanvasRef.current?.focus();
        syncHudRef.current();
      },
      prepareLevelForStartConfirm(level: number, difficulty?: DifficultyId, initialLives?: number) {
        const st = stateRef.current;
        if (!st) return;
        const resolvedDiff = resolveDifficultyId(difficulty ?? st.difficulty);
        const safeLevel = Math.min(MAX_PLAYABLE_RELEASE_LEVEL, Math.max(1, Math.floor(level)));
        lastTriggeredItemIntroKeyRef.current = '';
        setDefeatedBosses(st, loadDefeatedBossesForDifficulty(resolvedDiff, undefined, resolvedDiff));
        setSeenGhostIntros(st, readPersistedSeenGhostIntros());
        startGame(st, Math.random, safeLevel, resolvedDiff, false, initialLives, {
          startPausedAwaitingConfirm: true,
        });
        document.body.dataset.state = 'start_confirm';
        syncHudRef.current();
      },
      confirmArenaStart(): boolean {
        const st = stateRef.current;
        if (!st) return false;
        swampAudio.unlock();
        const ok = confirmArenaStart(st, Math.random, LEVEL_PREPARATION_DURATION_SEC);
        if (ok) {
          swampAudio.playStart();
          document.body.dataset.state = st.phase;
          bgCanvasRef.current?.focus();
          syncHudRef.current();
        }
        return ok;
      },
      restart(difficulty?: DifficultyId) {
        const st = stateRef.current;
        if (!st) return;
        const resolvedDiff = resolveDifficultyId(difficulty ?? st.difficulty);
        lastTriggeredItemIntroKeyRef.current = '';
        swampAudio.unlock();
        setDefeatedBosses(st, loadDefeatedBossesForDifficulty(resolvedDiff, undefined, resolvedDiff));
        setSeenGhostIntros(st, readPersistedSeenGhostIntros());
        startGame(st, Math.random, 1, resolvedDiff, false, undefined, {
          preparationDurationSec: LEVEL_PREPARATION_DURATION_SEC,
        });
        swampAudio.playStart();
        document.body.dataset.state = st.phase;
        bgCanvasRef.current?.focus();
        syncHudRef.current();
      },
      startAdminLevel(level: number, difficulty?: DifficultyId) {
        const st = stateRef.current;
        if (!st) return;
        const safeLevel = Math.min(MAX_GAME_LEVEL, Math.max(1, Math.floor(level)));
        swampAudio.unlock();
        lastReportedRunIdRef.current = 0;
        // Allow Admin Test Mode to inspect Level 1–5 & Level 11 intro cards without touching persisted player flags
        setSeenGhostIntros(st, createDefaultSeenGhostIntros());
        startGame(st, Math.random, safeLevel, difficulty, true);
        swampAudio.playStart();
        document.body.dataset.state = st.phase;
        bgCanvasRef.current?.focus();
        syncHudRef.current();
      },
      spawnAdminRegularGhost(kind: GhostKind, options?: AdminGhostSpawnOptions): boolean {
        const st = stateRef.current;
        if (!st) return false;
        if (!st.isAdminTest || (st.phase !== 'playing' && st.phase !== 'paused')) {
          const fallbackLevel =
            kind === 'rare'
              ? 15
              : kind === 'giant'
              ? 25
              : kind === 'angry_boss'
              ? 35
              : kind === 'poison_balloon'
              ? 45
              : 15;
          lastReportedRunIdRef.current = 0;
          setSeenGhostIntros(st, createDefaultSeenGhostIntros());
          startGame(st, Math.random, fallbackLevel, st.difficulty, true);
        }
        if (st.phase === 'paused') {
          resumeGame(st);
        }
        const spawned = spawnAdminRegularGhost(st, kind, Math.random, options);
        if (spawned) {
          document.body.dataset.state = st.phase;
          bgCanvasRef.current?.focus();
          syncHudRef.current();
          return true;
        }
        return false;
      },
      spawnAdminGhostBatch(kind: GhostKind, options?: AdminGhostSpawnOptions): number {
        const st = stateRef.current;
        if (!st) return 0;
        if (!st.isAdminTest || (st.phase !== 'playing' && st.phase !== 'paused')) {
          const fallbackLevel =
            kind === 'rare'
              ? 15
              : kind === 'giant'
              ? 25
              : kind === 'angry_boss'
              ? 35
              : kind === 'poison_balloon'
              ? 45
              : 15;
          lastReportedRunIdRef.current = 0;
          setSeenGhostIntros(st, createDefaultSeenGhostIntros());
          startGame(st, Math.random, fallbackLevel, st.difficulty, true);
        }
        if (st.phase === 'paused') {
          resumeGame(st);
        }
        const spawned = spawnAdminGhostBatch(st, kind, options, Math.random);
        if (spawned.length > 0) {
          document.body.dataset.state = st.phase;
          bgCanvasRef.current?.focus();
          syncHudRef.current();
        }
        return spawned.length;
      },
      setAdminSpeedMultiplier(multiplier: number): boolean {
        const st = stateRef.current;
        if (!st) return false;
        if (!st.isAdminTest || (st.phase !== 'playing' && st.phase !== 'paused')) {
          lastReportedRunIdRef.current = 0;
          setSeenGhostIntros(st, createDefaultSeenGhostIntros());
          startGame(st, Math.random, st.level || 1, st.difficulty, true);
        }
        const ok = setAdminSpeedMultiplier(st, multiplier);
        if (ok) {
          syncHudRef.current();
        }
        return ok;
      },
      setAdminBossHp(hp: number): boolean {
        const st = stateRef.current;
        if (!st) return false;
        const ok = setAdminBossHp(st, hp);
        if (ok) {
          syncHudRef.current();
        }
        return ok;
      },
      advanceAdminBossToLowerBoundary(): boolean {
        const st = stateRef.current;
        if (!st) return false;
        const ok = advanceAdminBossToLowerBoundary(st);
        if (ok) {
          syncHudRef.current();
        }
        return ok;
      },
      adminAddExp(amount: number): boolean {
        const st = stateRef.current;
        if (!st) return false;
        if (!st.isAdminTest || (st.phase !== 'playing' && st.phase !== 'paused')) {
          lastReportedRunIdRef.current = 0;
          setSeenGhostIntros(st, createDefaultSeenGhostIntros());
          startGame(st, Math.random, st.level || 1, st.difficulty, true);
        }
        const res = adminAddExp(st, amount);
        if (res) {
          if (res.leveledUpTo) {
            swampAudio.playLevelUp();
          }
          document.body.dataset.state = st.phase;
          syncHudRef.current();
          return true;
        }
        return false;
      },
      adminSetLevelExp(targetLevelXp: number): boolean {
        const st = stateRef.current;
        if (!st) return false;
        if (!st.isAdminTest || (st.phase !== 'playing' && st.phase !== 'paused')) {
          lastReportedRunIdRef.current = 0;
          setSeenGhostIntros(st, createDefaultSeenGhostIntros());
          startGame(st, Math.random, st.level || 1, st.difficulty, true);
        }
        const res = adminSetLevelExp(st, targetLevelXp);
        if (res) {
          if (res.leveledUpTo) {
            swampAudio.playLevelUp();
          }
          document.body.dataset.state = st.phase;
          syncHudRef.current();
          return true;
        }
        return false;
      },
      adminSetComboStreak(streak: number): boolean {
        const st = stateRef.current;
        if (!st) return false;
        if (!st.isAdminTest || (st.phase !== 'playing' && st.phase !== 'paused')) {
          lastReportedRunIdRef.current = 0;
          setSeenGhostIntros(st, createDefaultSeenGhostIntros());
          startGame(st, Math.random, st.level || 1, st.difficulty, true);
        }
        const ok = adminSetComboStreak(st, streak);
        if (ok) {
          syncHudRef.current();
        }
        return ok;
      },
      adminSetDifficulty(difficulty: DifficultyId): boolean {
        const st = stateRef.current;
        if (!st) return false;
        if (!st.isAdminTest || (st.phase !== 'playing' && st.phase !== 'paused')) {
          lastReportedRunIdRef.current = 0;
          setSeenGhostIntros(st, createDefaultSeenGhostIntros());
          startGame(st, Math.random, st.level || 1, difficulty, true);
          syncHudRef.current();
          return true;
        }
        const ok = adminSetDifficulty(st, difficulty);
        if (ok) {
          syncHudRef.current();
        }
        return ok;
      },
      adminTriggerLevelIntro(req: AdminIntroTriggerRequest): boolean {
        const st = stateRef.current;
        if (!st) return false;
        if (!st.isAdminTest || (st.phase !== 'playing' && st.phase !== 'paused')) {
          const startLvl =
            req.variant === 'group_unlock'
              ? 11
              : req.variant === 'boss_intro' || req.variant === 'ghost_unlock' || req.variant === 'level_start'
              ? req.level
              : 1;
          lastReportedRunIdRef.current = 0;
          setSeenGhostIntros(st, createDefaultSeenGhostIntros());
          startGame(st, Math.random, startLvl, st.difficulty, true);
        }
        if (st.phase === 'paused') {
          resumeGame(st);
        }
        const notice = adminTriggerLevelIntro(st, req);
        if (notice) {
          document.body.dataset.state = st.phase;
          syncHudRef.current();
          return true;
        }
        return false;
      },
      adminForceGhostEscape(): boolean {
        const st = stateRef.current;
        if (!st) return false;
        if (!st.isAdminTest || (st.phase !== 'playing' && st.phase !== 'paused')) {
          lastReportedRunIdRef.current = 0;
          setSeenGhostIntros(st, createDefaultSeenGhostIntros());
          startGame(st, Math.random, st.level || 1, st.difficulty, true);
        }
        if (st.phase === 'paused') {
          resumeGame(st);
        }
        const res = adminForceGhostEscape(st, Math.random);
        if (res) {
          document.body.dataset.state = st.phase;
          syncHudRef.current();
          return res.escaped;
        }
        return false;
      },
      adminSetLives(lives: number): boolean {
        const st = stateRef.current;
        if (!st) return false;
        if (!st.isAdminTest || (st.phase !== 'playing' && st.phase !== 'paused')) {
          lastReportedRunIdRef.current = 0;
          setSeenGhostIntros(st, createDefaultSeenGhostIntros());
          startGame(st, Math.random, st.level || 1, st.difficulty, true);
        }
        const ok = adminSetLives(st, lives);
        if (ok) {
          syncHudRef.current();
        }
        return ok;
      },
      adminSpawnLifeDrop(): boolean {
        const st = stateRef.current;
        if (!st) return false;
        if (!st.isAdminTest || (st.phase !== 'playing' && st.phase !== 'paused')) {
          lastReportedRunIdRef.current = 0;
          setSeenGhostIntros(st, createDefaultSeenGhostIntros());
          startGame(st, Math.random, st.level || 1, st.difficulty, true);
        }
        if (st.phase === 'paused') {
          resumeGame(st);
        }
        const drop = adminSpawnLifeDrop(st, Math.random);
        if (drop) {
          document.body.dataset.state = st.phase;
          bgCanvasRef.current?.focus();
          syncHudRef.current();
          return true;
        }
        return false;
      },
      dismissNewGhostUnlock() {
        const st = stateRef.current;
        if (!st) return;
        dismissNewGhostUnlock(st);
        syncHudRef.current();
      },
      revive(mode: 'ad' | 'extra_life', consumeRunLife = false): boolean {
        const st = stateRef.current;
        if (!st) return false;
        const ok = reviveFromGameOver(st, mode, consumeRunLife);
        if (!ok) return false;
        // Allow subsequent final Game Over in the revived run to notify App.tsx once
        lastReportedRunIdRef.current = 0;
        swampAudio.unlock();
        swampAudio.playRevive();
        document.body.dataset.state = st.phase;
        bgCanvasRef.current?.focus();
        syncHudRef.current();
        return true;
      },
      setDifficulty(difficulty: DifficultyId) {
        const st = stateRef.current;
        if (!st) return;
        if (setGameDifficulty(st, difficulty)) {
          const resolvedDiff = resolveDifficultyId(difficulty);
          setDefeatedBosses(st, loadDefeatedBossesForDifficulty(resolvedDiff, undefined, resolvedDiff));
          syncHudRef.current();
        }
      },
      pause() {
        const st = stateRef.current;
        if (!st) return;
        pauseGame(st);
        document.body.dataset.state = st.phase;
        syncHudRef.current();
      },
      resume() {
        const st = stateRef.current;
        if (!st) return;
        resumeGame(st);
        document.body.dataset.state = st.phase;
        bgCanvasRef.current?.focus();
        syncHudRef.current();
      },
      returnToTitle() {
        const st = stateRef.current;
        if (!st) return;
        lastTriggeredItemIntroKeyRef.current = '';
        returnToTitle(st);
        document.body.dataset.state = st.phase;
        syncHudRef.current();
      },
      activateAbility(abilityId: AbilityId): ActivateAbilityResult {
        const st = stateRef.current;
        if (!st) {
          return { ok: false, abilityId, reason: 'not_playing' };
        }
        const res = activateAbility(st, abilityId);
        if (res.ok) {
          swampAudio.unlock();
          swampAudio.playBubble();
          triggerHapticFeedback({ vibrationEnabled: vibrationEnabledRef.current }, 18);
          bgCanvasRef.current?.focus();
          syncHudRef.current();
        }
        return res;
      },
      startItemIntroSurge(): boolean {
        const st = stateRef.current;
        if (!st) return false;
        const ok = startItemIntroSurge(st, Math.random);
        if (ok) {
          syncHudRef.current();
        }
        return ok;
      },
      stopItemIntroSurge() {
        const st = stateRef.current;
        if (!st) return;
        stopItemIntroSurge(st, Math.random);
        syncHudRef.current();
      },
      commitItemIntroUse(): boolean {
        const st = stateRef.current;
        if (!st) return false;
        const ok = commitItemIntroUse(st, Math.random);
        syncHudRef.current();
        return ok;
      },
      cancelItemIntroDemo() {
        const st = stateRef.current;
        if (!st) return;
        cancelItemIntroDemo(st, Math.random);
        syncHudRef.current();
      },
      setPermanentMaxLives(maxLives: number) {
        const st = stateRef.current;
        if (!st) return;
        setPermanentMaxLives(st, maxLives, { syncCurrentLives: st.phase === 'title' });
        syncHudRef.current();
      },
      grantCurrentLives(amount: number, source: 'chest' | 'ghost_drop' | 'shop_purchase') {
        const st = stateRef.current;
        if (!st) return 0;
        const added = grantCurrentLives(st, amount, source);
        if (added > 0) {
          syncHudRef.current();
        }
        return added;
      },
      beginLevelCompleteRetreat(durationSec = 2.0) {
        const st = stateRef.current;
        if (!st) return;
        enterLevelCompleteRetreat(st, durationSec);
        syncHudRef.current();
      },
    }),
    []
  );

  useEffect(() => {
    const container = containerRef.current;
    const bgCanvas = bgCanvasRef.current;
    const fxCanvas = fxCanvasRef.current;
    if (!container || !bgCanvas || !fxCanvas) return;

    const bgCtx = bgCanvas.getContext('2d', { alpha: false });
    const fxCtx = fxCanvas.getContext('2d', { alpha: true });
    if (!bgCtx || !fxCtx) return;

    const renderer = new SwampSceneRenderer();
    const initialRect = container.getBoundingClientRect();
    const initW = Math.max(320, Math.round(initialRect.width || window.innerWidth));
    const initH = Math.max(300, Math.round(initialRect.height || window.innerHeight));

    const gameState = createInitialState(initW, initH, initialBestScore, initialDifficulty);
    preloadReferenceGhostSprites(gameState.level);
    setPermanentMaxLives(gameState, permanentMaxLivesRef.current, { syncCurrentLives: true });
    setDefeatedBosses(
      gameState,
      loadDefeatedBossesForDifficulty(initialDifficulty, undefined, initialDifficulty)
    );
    setSeenGhostIntros(gameState, readPersistedSeenGhostIntros());
    setActiveHelperCompanion(
      gameState,
      activeHelperRef.current?.helperId ?? null,
      activeHelperRef.current?.level ?? 1,
      activeHelperRef.current?.enabled,
      {
        phoenixQuotaExhausted: activeHelperRef.current?.phoenixQuotaExhausted,
        phoenixQuotaRemainingSec: activeHelperRef.current?.phoenixQuotaRemainingSec,
      }
    );
    setGameCosmetics(gameState, {
      equippedAccessories: {},
      equippedEffectId: equippedEffectIdRef.current ?? null,
      effectsEnabled: effectsEnabledRef.current,
    });
    stateRef.current = gameState;

    if (autostart) {
      startGame(gameState, Math.random, initialLevel, initialDifficulty);
      if (!gameState.isAdminTest) {
        writePersistedSeenGhostIntros(gameState.seenGhostIntros);
      }
    }

    document.body.dataset.state = gameState.phase;
    document.body.dataset.level = String(gameState.level);
    document.body.dataset.difficulty = gameState.difficulty;

    window.__SWAMP_GET_TARGETS__ = () => {
      const results: Array<{
        x: number;
        y: number;
        kind: string;
        mode: string;
        scale: number;
        isBoss?: boolean;
        hp?: number;
        maxHp?: number;
      }> = [];
      for (let i = 0; i < gameState.ghosts.length; i++) {
        const g = gameState.ghosts[i];
        if (!isGhostTappable(g)) continue;
        const sp = gameState.spawnPoints.find((s) => s.id === g.spawnId);
        if (!sp) continue;
        const b = getGhostVisualBounds(g, sp, gameState.swampMesh);
        results.push({
          x: Math.round(b.cx),
          y: Math.round(b.hitCy),
          kind: g.kind,
          mode: g.movementMode,
          scale: Number(sp.scale.toFixed(2)),
          ...(g.isBoss && g.boss
            ? { isBoss: true, hp: g.boss.hp, maxHp: g.boss.maxHp }
            : g.maxHp > 1
              ? { hp: g.hp, maxHp: g.maxHp }
              : {}),
        });
      }
      return results;
    };

    window.__SWAMP_SPAWN_CAST__ = () => {
      gameState.ghosts = [];
      gameState.spawnPoints = [];
      gameState.poolSurfaces = [];
      gameState.spawnCooldown = 99;
      const horizonY = gameState.height * gameState.swampHorizonRatio;
      const isNarrow = gameState.width < 560;
      // Showcase all 6 core swamp ghosts cleanly separated on both desktop and mobile portrait
      const cast: Array<{ kind: GhostKind; nx: number; dy: number; lane?: number }> = isNarrow
        ? [
            { kind: 'normal', nx: 0.18, dy: 44 },
            { kind: 'small', nx: 0.50, dy: 38 },
            { kind: 'tall', nx: 0.82, dy: 56 },
            { kind: 'fat', nx: 0.20, dy: 218 },
            { kind: 'approacher', nx: 0.52, dy: 222, lane: 0.18 },
            { kind: 'rare', nx: 0.82, dy: 220 },
          ]
        : [
            { kind: 'normal', nx: 0.10, dy: 58 },
            { kind: 'small', nx: 0.25, dy: 48 },
            { kind: 'tall', nx: 0.41, dy: 72 },
            { kind: 'fat', nx: 0.58, dy: 64 },
            { kind: 'approacher', nx: 0.74, dy: 62, lane: 0.72 },
            { kind: 'rare', nx: 0.90, dy: 68 },
          ];
      for (const item of cast) {
        const mode = item.kind === 'approacher' ? 'approach' : 'emerge';
        const g = spawnRandomGhost(gameState, Math.random, false, item.kind, mode);
        if (g) {
          g.lifecycle = 'hovering';
          g.phaseTime = 0;
          g.phaseDuration = 12;
          g.emergeProgress = 1;
          g.scaleX = 1;
          g.scaleY = 1;
          g.opacity = 1;
          const sp = gameState.spawnPoints.find((s) => s.id === g.spawnId);
          if (sp) {
            sp.x = gameState.width * item.nx;
            sp.y = horizonY + item.dy;
            sp.nx = item.nx;
            sp.ny = sp.y / Math.max(1, gameState.height);
            sp.scale = isNarrow ? 0.68 : 0.94;
            sp.poolRadiusX = Math.round(58 * sp.scale);
            sp.poolRadiusY = Math.round(18 * sp.scale);
          }
          if (g.movementMode === 'approach' && g.approach && sp) {
            g.approach.lane = item.lane ?? 0.9;
            g.approach.progress = isNarrow ? 0.68 : 0.46;
            g.approach.duration = 99;
            g.approach.screenX = sp.x;
            g.approach.screenY = sp.y;
            g.approach.perspectiveScale = isNarrow ? 0.78 : 0.94;
            g.approach.wakeStrength = 0.72;
          }
          const surface = gameState.poolSurfaces.find((ps) => ps.spawnId === g.spawnId);
          if (surface) {
            surface.isApproaching = g.movementMode === 'approach';
            surface.parting = 0.9;
            surface.emergeProgress = 1;
          }
        }
      }
      return gameState.ghosts.length;
    };

    window.__SWAMP_SPAWN_MORPH_STAGES__ = () => {
      gameState.ghosts = [];
      gameState.spawnPoints = [];
      gameState.poolSurfaces = [];
      gameState.spawnCooldown = 99;
      const horizonY = gameState.height * gameState.swampHorizonRatio;
      const stages: Array<{
        nx: number;
        lifecycle: 'bubbling' | 'rising' | 'hovering' | 'sinking';
        phaseFrac: number;
        emergeProgress: number;
      }> = [
        // 1. Early bubbling: two oval eyes peek up FIRST out of gentle surface rise
        { nx: 0.14, lifecycle: 'bubbling', phaseFrac: 0.24, emergeProgress: 0 },
        // 2. Late bubbling: eyes rise smoothly upward with swelling #31364C mound
        { nx: 0.32, lifecycle: 'bubbling', phaseFrac: 0.88, emergeProgress: 0 },
        // 3. Mid rising: silhouette sculpts smoothly around rising oval eyes
        { nx: 0.50, lifecycle: 'rising', phaseFrac: 0.18, emergeProgress: 0.42 },
        // 4. Full hovering: complete swaying living-swamp ghost rooted in bog
        { nx: 0.68, lifecycle: 'hovering', phaseFrac: 0.20, emergeProgress: 1.0 },
        // 5. Sinking: eyes stay open and slip smoothly DOWN beneath the swamp waterline (y <= baseY)
        { nx: 0.86, lifecycle: 'sinking', phaseFrac: 0.82, emergeProgress: 0.16 },
      ];
      for (const st of stages) {
        const g = spawnRandomGhost(gameState, Math.random, false, 'normal', 'emerge');
        if (g) {
          g.lifecycle = st.lifecycle;
          g.phaseDuration = 99;
          g.phaseTime = 99 * st.phaseFrac;
          g.emergeProgress = st.emergeProgress;
          g.scaleX = 1;
          g.scaleY = 1;
          g.opacity = 1;
          const sp = gameState.spawnPoints.find((s) => s.id === g.spawnId);
          if (sp) {
            sp.x = gameState.width * st.nx;
            sp.y = horizonY + 36;
            sp.nx = st.nx;
            sp.ny = sp.y / Math.max(1, gameState.height);
            sp.scale = gameState.width < 520 ? 0.68 : 0.95;
            sp.poolRadiusX = Math.round(58 * sp.scale);
            sp.poolRadiusY = Math.round(18 * sp.scale);
          }
        }
      }
      return gameState.ghosts.length;
    };

    window.__SWAMP_SPAWN_CONVERGENCE_DEMO__ = (
      nx = 0.22,
      lifecycle = 'rising',
      phaseFrac = 0.55,
      emergeProgress = 0.55,
      depthFrac?: number
    ) => {
      gameState.ghosts = [];
      gameState.spawnPoints = [];
      gameState.poolSurfaces = [];
      gameState.spawnCooldown = 99;
      const horizonY = gameState.height * gameState.swampHorizonRatio;
      const swampSpan = Math.max(60, gameState.height - horizonY - 46);
      const g = spawnRandomGhost(gameState, Math.random, false, 'normal', 'emerge');
      if (g) {
        g.lifecycle = lifecycle;
        g.phaseDuration = 99;
        g.phaseTime = 99 * phaseFrac;
        g.emergeProgress = emergeProgress;
        g.scaleX = 1;
        g.scaleY = 1;
        g.opacity = 1;
        const sp = gameState.spawnPoints.find((s) => s.id === g.spawnId);
        if (sp) {
          sp.x = gameState.width * nx;
          sp.y =
            depthFrac !== undefined
              ? depthFrac > 1
                ? Math.min(gameState.height - 32, horizonY + depthFrac)
                : horizonY + Math.max(34, swampSpan * Math.max(0, Math.min(1, depthFrac)))
              : horizonY + 34;
          sp.nx = nx;
          sp.ny = sp.y / Math.max(1, gameState.height);
          sp.scale = gameState.width < 520 ? 0.84 : 0.98;
          sp.poolRadiusX = Math.round(58 * sp.scale);
          sp.poolRadiusY = Math.round(18 * sp.scale);
        }
      }
      // Settle the 2D deformation mesh cleanly into the requested convergence stage
      resetSwampDeformationMesh(
        gameState.swampMesh,
        gameState.width,
        gameState.height,
        horizonY
      );
      const spawnMap = new Map<number, SpawnPoint>(
        gameState.spawnPoints.map((s) => [s.id, s])
      );
      const surfMap = new Map<number, PoolSurfaceState>(
        gameState.poolSurfaces.map((s) => [s.spawnId, s])
      );
      const attractors = buildSwampAttractors(
        gameState.ghosts,
        spawnMap,
        surfMap,
        gameState.height,
        horizonY,
        gameState.width
      );
      for (let step = 0; step < 24; step++) {
        stepSwampDeformationMesh(
          gameState.swampMesh,
          gameState.width,
          gameState.height,
          horizonY,
          step * 0.025,
          0.025,
          attractors
        );
      }
      gameState.timeRemaining = Math.max(gameState.timeRemaining, 25);
      return gameState.ghosts.length;
    };

    window.__SWAMP_SPAWN_MULTI_RETURN_DEMO__ = () => {
      gameState.ghosts = [];
      gameState.spawnPoints = [];
      gameState.poolSurfaces = [];
      gameState.spawnCooldown = 99;
      gameState.timeRemaining = Math.max(gameState.timeRemaining, 25);
      const horizonY = gameState.height * gameState.swampHorizonRatio;

      const left = spawnRandomGhost(gameState, Math.random, false, 'normal', 'emerge');
      if (left) {
        left.lifecycle = 'hovering';
        left.phaseDuration = 12;
        left.phaseTime = 0.2;
        left.emergeProgress = 1.0;
        const spL = gameState.spawnPoints.find((s) => s.id === left.spawnId);
        if (spL) {
          spL.x = gameState.width * 0.26;
          spL.y = horizonY + 34;
          spL.nx = 0.26;
          spL.ny = spL.y / Math.max(1, gameState.height);
          spL.scale = gameState.width < 520 ? 0.78 : 0.96;
          spL.poolRadiusX = Math.round(58 * spL.scale);
          spL.poolRadiusY = Math.round(18 * spL.scale);
        }
      }

      const right = spawnRandomGhost(gameState, Math.random, false, 'tall', 'emerge');
      if (right) {
        right.lifecycle = 'rising';
        right.phaseDuration = 4.5;
        right.phaseTime = 2.4;
        right.emergeProgress = 0.62;
        const spR = gameState.spawnPoints.find((s) => s.id === right.spawnId);
        if (spR) {
          spR.x = gameState.width * 0.75;
          spR.y = horizonY + 36;
          spR.nx = 0.75;
          spR.ny = spR.y / Math.max(1, gameState.height);
          spR.scale = gameState.width < 520 ? 0.78 : 0.96;
          spR.poolRadiusX = Math.round(58 * spR.scale);
          spR.poolRadiusY = Math.round(18 * spR.scale);
        }
      }

      resetSwampDeformationMesh(gameState.swampMesh, gameState.width, gameState.height, horizonY);
      const spawnMap = new Map<number, SpawnPoint>(gameState.spawnPoints.map((s) => [s.id, s]));
      const surfMap = new Map<number, PoolSurfaceState>(gameState.poolSurfaces.map((s) => [s.spawnId, s]));
      const attractors = buildSwampAttractors(gameState.ghosts, spawnMap, surfMap, gameState.height, horizonY, gameState.width);
      for (let step = 0; step < 24; step++) {
        stepSwampDeformationMesh(gameState.swampMesh, gameState.width, gameState.height, horizonY, step * 0.025, 0.025, attractors);
      }
      return gameState.ghosts.length;
    };

    window.__SWAMP_SPAWN_APPROACH_DEMO__ = (mode = 'progression') => {
      gameState.ghosts = [];
      gameState.spawnPoints = [];
      gameState.poolSurfaces = [];
      gameState.spawnCooldown = 99;

      if (mode === 'distant-gather') {
        const g = spawnRandomGhost(gameState, Math.random, false, 'approacher', 'approach');
        if (g && g.approach) {
          g.lifecycle = 'rising';
          g.emergeProgress = 0.85;
          g.approach.lane = -0.24;
          g.approach.startDepthJitter = 0.15;
          g.approach.progress = 0.04;
          g.approach.duration = 12;
          const originProj = projectApproachPose(
            { ...g.approach, progress: 0 },
            gameState.width,
            gameState.height,
            0
          );
          const proj = projectApproachPose(g.approach, gameState.width, gameState.height, g.age);
          g.approach.originX = originProj.screenX;
          g.approach.originY = originProj.screenY;
          g.approach.screenX = proj.screenX;
          g.approach.screenY = proj.screenY;
          g.approach.perspectiveScale = proj.perspectiveScale;
          g.approach.depthCurve = proj.depthCurve;
          g.approach.depthProminence = proj.depthProminence;
          g.approach.apparentSpeed = proj.apparentSpeed;
          g.approach.wakeStrength = 0.34;
          g.opacity = proj.edgeOpacity;
          const sp = gameState.spawnPoints.find((s) => s.id === g.spawnId);
          if (sp) {
            sp.x = proj.screenX;
            sp.y = proj.screenY;
            sp.scale = proj.worldScale;
            sp.poolRadiusX = Math.round(58 * proj.worldScale);
            sp.poolRadiusY = Math.round(18 * proj.worldScale);
          }
          const surface = gameState.poolSurfaces.find((ps) => ps.spawnId === g.spawnId);
          if (surface) {
            surface.isApproaching = true;
            surface.parting = 0.52;
            surface.emergeProgress = 0.85;
          }
        }
      } else {
        const approachSpecs: Array<{ kind: GhostKind; progress: number; lane: number }> = [
          { kind: 'normal', progress: 0.06, lane: -0.46 },
          { kind: 'tall', progress: 0.54, lane: 0.38 },
          { kind: 'approacher', progress: 0.90, lane: -0.22 },
        ];
        for (const spec of approachSpecs) {
          const g = spawnRandomGhost(gameState, Math.random, false, spec.kind, 'approach');
          if (g && g.approach) {
            g.lifecycle = 'hovering';
            g.emergeProgress = 1;
            g.approach.progress = spec.progress;
            g.approach.lane = spec.lane;
            g.approach.startDepthJitter = 0.2;
            g.approach.duration = 9;
            const originProj = projectApproachPose(
              { ...g.approach, progress: 0 },
              gameState.width,
              gameState.height,
              0
            );
            const proj = projectApproachPose(g.approach, gameState.width, gameState.height, g.age);
            g.approach.originX = originProj.screenX;
            g.approach.originY = originProj.screenY;
            g.approach.screenX = proj.screenX;
            g.approach.screenY = proj.screenY;
            g.approach.perspectiveScale = proj.perspectiveScale;
            g.approach.depthCurve = proj.depthCurve;
            g.approach.depthProminence = proj.depthProminence;
            g.approach.apparentSpeed = proj.apparentSpeed;
            g.approach.wakeStrength = Math.min(1, 0.30 + proj.depthCurve * 0.70);
            g.opacity = proj.edgeOpacity;
            const sp = gameState.spawnPoints.find((s) => s.id === g.spawnId);
            if (sp) {
              sp.x = proj.screenX;
              sp.y = proj.screenY;
              sp.scale = proj.worldScale;
              sp.poolRadiusX = Math.round(58 * proj.worldScale);
              sp.poolRadiusY = Math.round(18 * proj.worldScale);
            }
            const surface = gameState.poolSurfaces.find((ps) => ps.spawnId === g.spawnId);
            if (surface) {
              surface.isApproaching = true;
              surface.parting = g.approach.wakeStrength;
              surface.emergeProgress = 1;
            }
          }
        }

        const emergeKinds: GhostKind[] = ['fat', 'rare'];
        for (const kind of emergeKinds) {
          const g = spawnRandomGhost(gameState, Math.random, false, kind, 'emerge');
          if (g) {
            g.lifecycle = 'hovering';
            g.phaseTime = 0;
            g.phaseDuration = 12;
            g.emergeProgress = 1;
            const sp = gameState.spawnPoints.find((s) => s.id === g.spawnId);
            if (sp) {
              const horizonY = gameState.height * gameState.swampHorizonRatio;
              sp.x = gameState.width * (kind === 'fat' ? 0.16 : 0.82);
              sp.y = horizonY + 40;
              sp.scale = gameState.width < 520 ? 0.76 : 0.94;
              sp.poolRadiusX = Math.round(58 * sp.scale);
              sp.poolRadiusY = Math.round(18 * sp.scale);
            }
            const surface = gameState.poolSurfaces.find((ps) => ps.spawnId === g.spawnId);
            if (surface) {
              surface.parting = 0.92;
              surface.emergeProgress = 1;
            }
          }
        }
      }

      gameState.timeRemaining = Math.max(gameState.timeRemaining, 25);
      const horizonY = gameState.height * gameState.swampHorizonRatio;
      resetSwampDeformationMesh(gameState.swampMesh, gameState.width, gameState.height, horizonY);
      const spawnMap = new Map<number, SpawnPoint>(gameState.spawnPoints.map((s) => [s.id, s]));
      const surfMap = new Map<number, PoolSurfaceState>(gameState.poolSurfaces.map((s) => [s.spawnId, s]));
      const attractors = buildSwampAttractors(gameState.ghosts, spawnMap, surfMap, gameState.height, horizonY, gameState.width);
      for (let step = 0; step < 26; step++) {
        stepSwampDeformationMesh(
          gameState.swampMesh,
          gameState.width,
          gameState.height,
          horizonY,
          step * 0.025,
          0.025,
          attractors
        );
      }
      return gameState.ghosts.length;
    };

    window.__SWAMP_SPAWN_MULTI_CROWD_DEMO__ = (mode = 'far-pair') => {
      gameState.ghosts = [];
      gameState.spawnPoints = [];
      gameState.poolSurfaces = [];
      gameState.spawnCooldown = 99;
      gameState.timeRemaining = Math.max(gameState.timeRemaining, 25);
      const horizonY = gameState.height * gameState.swampHorizonRatio;
      const mobileScale = gameState.width < 520 ? 0.68 : 0.94;

      const specs: Array<{
        kind: GhostKind;
        nx: number;
        dy: number;
        lifecycle: 'bubbling' | 'rising' | 'hovering';
        emerge: number;
        phaseFrac?: number;
      }> =
        mode === 'close-pair'
          ? [
              { kind: 'normal', nx: 0.43, dy: 34, lifecycle: 'hovering', emerge: 1.0 },
              { kind: 'tall', nx: 0.56, dy: 38, lifecycle: 'hovering', emerge: 1.0 },
            ]
          : mode === 'crowd-6'
            ? [
                { kind: 'rare', nx: 0.14, dy: 32, lifecycle: 'rising', emerge: 0.72 },
                { kind: 'normal', nx: 0.28, dy: 36, lifecycle: 'hovering', emerge: 1.0 },
                { kind: 'small', nx: 0.41, dy: 28, lifecycle: 'hovering', emerge: 1.0 },
                { kind: 'fat', nx: 0.56, dy: 44, lifecycle: 'hovering', emerge: 1.0 },
                { kind: 'tall', nx: 0.72, dy: 38, lifecycle: 'rising', emerge: 0.85 },
                { kind: 'normal', nx: 0.86, dy: 34, lifecycle: 'hovering', emerge: 1.0 },
              ]
          : mode === 'align-20-75'
            ? [
                { kind: 'normal', nx: 0.20, dy: 34, lifecycle: 'hovering', emerge: 1.0 },
                { kind: 'tall', nx: 0.75, dy: 34, lifecycle: 'hovering', emerge: 1.0 },
              ]
          : mode === 'depth-pair'
            ? [
                { kind: 'normal', nx: 0.22, dy: 110, lifecycle: 'hovering', emerge: 1.0 },
                { kind: 'tall', nx: 0.76, dy: 280, lifecycle: 'hovering', emerge: 1.0 },
              ]
          : mode === 'staggered-depth'
            ? [
                { kind: 'normal', nx: 0.26, dy: 170, lifecycle: 'rising', emerge: 0.72 },
                { kind: 'fat', nx: 0.76, dy: 260, lifecycle: 'bubbling', emerge: 0.0, phaseFrac: 0.72 },
              ]
          : [
              { kind: 'tall', nx: 0.21, dy: 36, lifecycle: 'hovering', emerge: 1.0 },
              { kind: 'fat', nx: 0.79, dy: 40, lifecycle: 'hovering', emerge: 1.0 },
            ];

      for (const item of specs) {
        const g = spawnRandomGhost(gameState, Math.random, false, item.kind, 'emerge');
        if (g) {
          g.lifecycle = item.lifecycle;
          g.phaseDuration = 12;
          g.phaseTime =
            item.phaseFrac !== undefined
              ? 12 * item.phaseFrac
              : item.lifecycle === 'rising'
                ? 12 * item.emerge
                : 0.2;
          g.emergeProgress = item.emerge;
          g.scaleX = 1;
          g.scaleY = 1;
          g.opacity = 1;
          const sp = gameState.spawnPoints.find((s) => s.id === g.spawnId);
          if (sp) {
            sp.x = gameState.width * item.nx;
            sp.y = Math.min(gameState.height - 32, horizonY + item.dy);
            sp.nx = item.nx;
            sp.ny = sp.y / Math.max(1, gameState.height);
            sp.scale = mode === 'crowd-6' && gameState.width < 520 ? 0.56 : mobileScale;
            sp.poolRadiusX = Math.round(58 * sp.scale);
            sp.poolRadiusY = Math.round(18 * sp.scale);
          }
          const surface = gameState.poolSurfaces.find((ps) => ps.spawnId === g.spawnId);
          if (surface) {
            surface.parting = 0.9;
            surface.emergeProgress = item.emerge;
          }
        }
      }

      resetSwampDeformationMesh(gameState.swampMesh, gameState.width, gameState.height, horizonY);
      const spawnMap = new Map<number, SpawnPoint>(gameState.spawnPoints.map((s) => [s.id, s]));
      const surfMap = new Map<number, PoolSurfaceState>(
        gameState.poolSurfaces.map((s) => [s.spawnId, s])
      );
      const attractors = buildSwampAttractors(
        gameState.ghosts,
        spawnMap,
        surfMap,
        gameState.height,
        horizonY,
        gameState.width
      );
      for (let step = 0; step < 26; step++) {
        stepSwampDeformationMesh(
          gameState.swampMesh,
          gameState.width,
          gameState.height,
          horizonY,
          step * 0.025,
          0.025,
          attractors
        );
      }
      return gameState.ghosts.length;
    };

    window.__SWAMP_SPAWN_BOSS__ = (level = 10, advanceSec = 0) => {
      startGame(gameState, Math.random, level);
      if (!gameState.ghosts.some((g) => g.isBoss)) {
        spawnBossForLevel(gameState, Math.random);
      }
      if (advanceSec > 0) {
        const steps = Math.min(400, Math.ceil(advanceSec / 0.04));
        for (let i = 0; i < steps; i++) {
          stepGame(gameState, 0.04, Math.random);
        }
      }
      syncHud(true);
      return gameState.ghosts.length;
    };

    window.__SWAMP_PERSISTENT_DEMO__ = {
      resetAndDescend() {
        gameState.phase = 'playing';
        gameState.ghosts = [];
        gameState.spawnPoints = [];
        gameState.poolSurfaces = [];
        gameState.spawnCooldown = 999;
        gameState.timeRemaining = Math.max(gameState.timeRemaining, 45);
        const horizonY = gameState.height * gameState.swampHorizonRatio;
        resetSwampDeformationMesh(gameState.swampMesh, gameState.width, gameState.height, horizonY);
        triggerGlobalSwampDescent(gameState.swampMesh);
        return gameState.swampMesh.persistentSurface.globalDescentProgress;
      },
      addGhost(nx: number, kind: GhostKind = 'normal', depthT = 0.25) {
        gameState.spawnCooldown = 999;
        gameState.timeRemaining = Math.max(gameState.timeRemaining, 60);
        const g = spawnRandomGhost(gameState, Math.random, false, kind, 'emerge');
        if (!g) return null;
        g.lifecycle = 'hovering';
        g.phaseTime = 0;
        g.phaseDuration = 60;
        g.emergeProgress = 1;
        g.scaleX = 1;
        g.scaleY = 1;
        g.opacity = 1;
        const sp = gameState.spawnPoints.find((s) => s.id === g.spawnId);
        if (sp) {
          const bounds = getSwampSpawnBounds(gameState.width, gameState.height, false);
          const dt = Math.max(0, Math.min(1, depthT));
          sp.x = gameState.width * nx;
          sp.y = bounds.minY + dt * (bounds.maxY - bounds.minY);
          sp.nx = nx;
          sp.ny = sp.y / Math.max(1, gameState.height);
          sp.row = dt < 0.33 ? 0 : dt < 0.67 ? 1 : 2;
          sp.scale = bounds.responsiveBase * computeDepthScale(dt);
          sp.poolRadiusX = Math.round(58 * sp.scale);
          sp.poolRadiusY = Math.round(18 * sp.scale);
        }
        return sp ? { id: g.id, x: sp.x, y: sp.y, scale: sp.scale } : null;
      },
      addApproacher(nx = 0.5, progress = 0.35) {
        gameState.spawnCooldown = 999;
        gameState.timeRemaining = Math.max(gameState.timeRemaining, 60);
        const g = spawnRandomGhost(gameState, Math.random, false, 'approacher', 'approach');
        if (!g || !g.approach) return null;
        g.lifecycle = 'hovering';
        g.phaseTime = 0;
        g.phaseDuration = 20;
        g.emergeProgress = 1;
        g.opacity = 1;
        g.approach.lane = Math.max(-0.85, Math.min(0.85, (nx - 0.5) * 1.9));
        g.approach.progress = Math.max(0.05, Math.min(0.95, progress));
        const sp = gameState.spawnPoints.find((s) => s.id === g.spawnId);
        if (sp) {
          const proj = projectApproachPose(
            g.approach,
            gameState.width,
            gameState.height,
            0.5
          );
          sp.x = proj.screenX;
          sp.y = proj.screenY;
          sp.nx = proj.screenX / Math.max(1, gameState.width);
          sp.ny = proj.screenY / Math.max(1, gameState.height);
          sp.scale = proj.worldScale;
          sp.poolRadiusX = Math.round(58 * proj.worldScale);
          sp.poolRadiusY = Math.round(18 * proj.worldScale);
          g.approach.perspectiveScale = proj.perspectiveScale;
          g.approach.depthCurve = proj.depthCurve;
          g.approach.depthProminence = proj.depthProminence;
        }
        return sp ? { id: g.id, x: sp.x, y: sp.y, scale: sp.scale } : null;
      },
      clearAutoSpawn() {
        gameState.spawnCooldown = 999;
      },
    };

    window.__SWAMP_GET_TOP_SURFACE__ = () => {
      const m = gameState.swampMesh;
      const ps = m.persistentSurface;
      const dispY: number[] = [];
      const dispX: number[] = [];
      for (let c = 0; c < m.cols; c++) {
        dispY.push(Number(m.dispY[c].toFixed(2)));
        dispX.push(Number(m.dispX[c].toFixed(2)));
      }
      let bottomMaxDisp = 0;
      const botOff = (m.rows - 1) * m.cols;
      for (let c = 0; c < m.cols; c++) {
        bottomMaxDisp = Math.max(
          bottomMaxDisp,
          Math.abs(m.dispX[botOff + c]),
          Math.abs(m.dispY[botOff + c])
        );
      }
      const ghosts: Array<{
        id: number;
        spawnX: number;
        spawnY: number;
        baseY: number;
        sampledHorizonY: number;
        errY: number;
        scale: number;
        kind: string;
        lifecycle: string;
      }> = [];
      for (const g of gameState.ghosts) {
        const sp = gameState.spawnPoints.find((s) => s.id === g.spawnId);
        if (sp) {
          const def = getCharacterDefinition(g.kind);
          const fullH =
            172 * sp.scale * def.heightScale * Math.min(1.14, Math.max(0.98, def.riseHeightFactor));
          const baseY = resolveLiveGhostBaseY(sp, g.movementMode, m, Boolean(g.isBoss), fullH);
          const sampledHorizonY = sampleSwampMeshHorizonY(m, sp.x);
          ghosts.push({
            id: g.id,
            spawnX: Number(sp.x.toFixed(2)),
            spawnY: Number(sp.y.toFixed(2)),
            baseY: Number(baseY.toFixed(2)),
            sampledHorizonY: Number(sampledHorizonY.toFixed(2)),
            errY: Number((sampledHorizonY - baseY).toFixed(2)),
            scale: Number(sp.scale.toFixed(3)),
            kind: g.kind,
            lifecycle: g.lifecycle,
          });
        }
      }
      return {
        cols: m.cols,
        rows: m.rows,
        width: m.width,
        height: m.height,
        horizonY: m.horizonY,
        dispY,
        dispX,
        leftAnchorY: m.dispY[0],
        rightAnchorY: m.dispY[m.cols - 1],
        bottomMaxDisp,
        persistentPhase: ps.phase,
        globalDescentProgress: Number(ps.globalDescentProgress.toFixed(3)),
        globalDescentPx: Number(ps.globalDescentPx.toFixed(2)),
        currentGlobalDropPx: Number(ps.currentGlobalDropPx.toFixed(2)),
        activeDeformationIds: Array.from(ps.deformations.keys()),
        ghosts,
      };
    };

    const notifyRunFinishedOnce = () => {
      const summary = gameState.summary;
      if (summary && summary.runId !== lastReportedRunIdRef.current) {
        lastReportedRunIdRef.current = summary.runId;
        onRunFinishedRef.current?.(summary);
      }
    };

    window.__SWAMP_END_ROUND__ = () => {
      finishRound(gameState);
      syncHud(true);
      notifyRunFinishedOnce();
    };

    window.__SWAMP_START_LEVEL__ = (level: number, difficulty?: DifficultyId) => {
      startGame(gameState, Math.random, Math.max(1, Math.floor(level)), difficulty);
      document.body.dataset.state = gameState.phase;
      syncHud(true);
      return gameState.level;
    };

    window.__SWAMP_SPAWN_NEW_CAST__ = () => {
      gameState.phase = 'playing';
      gameState.ghosts = [];
      gameState.spawnPoints = [];
      gameState.poolSurfaces = [];
      gameState.spawnCooldown = 99;
      gameState.timeRemaining = Math.max(gameState.timeRemaining, 45);
      const horizonY = gameState.height * gameState.swampHorizonRatio;
      const isNarrow = gameState.width < 560;
      const cast: Array<{ kind: GhostKind; nx: number; dy: number }> = isNarrow
        ? [
            { kind: 'giant', nx: 0.2, dy: 52 },
            { kind: 'scary', nx: 0.5, dy: 46 },
            { kind: 'scholar', nx: 0.8, dy: 48 },
            { kind: 'fiery', nx: 0.22, dy: 210 },
            { kind: 'prankster', nx: 0.5, dy: 205 },
            { kind: 'wealthy', nx: 0.78, dy: 212 },
          ]
        : [
            { kind: 'giant', nx: 0.1, dy: 56 },
            { kind: 'scary', nx: 0.26, dy: 48 },
            { kind: 'scholar', nx: 0.42, dy: 44 },
            { kind: 'fiery', nx: 0.58, dy: 46 },
            { kind: 'prankster', nx: 0.74, dy: 44 },
            { kind: 'wealthy', nx: 0.9, dy: 52 },
          ];
      for (const item of cast) {
        const g = spawnRandomGhost(gameState, Math.random, false, item.kind, 'emerge');
        if (g) {
          g.lifecycle = 'hovering';
          g.phaseTime = 0;
          g.phaseDuration = 20;
          g.emergeProgress = 1;
          g.scaleX = 1;
          g.scaleY = 1;
          g.opacity = 1;
          if (item.kind === 'prankster') {
            g.prankStage = 'real';
          }
          const sp = gameState.spawnPoints.find((s) => s.id === g.spawnId);
          if (sp) {
            sp.x = gameState.width * item.nx;
            sp.y = horizonY + item.dy;
            sp.nx = item.nx;
            sp.ny = sp.y / Math.max(1, gameState.height);
            sp.scale = isNarrow ? 0.62 : 0.86;
            sp.poolRadiusX = Math.round(58 * sp.scale);
            sp.poolRadiusY = Math.round(18 * sp.scale);
          }
          const surface = gameState.poolSurfaces.find((ps) => ps.spawnId === g.spawnId);
          if (surface) {
            surface.parting = 0.9;
            surface.emergeProgress = 1;
          }
        }
      }
      syncHud(true);
      return gameState.ghosts.length;
    };

    window.__SWAMP_SPAWN_KIND__ = (kind: GhostKind, nx = 0.5) => {
      gameState.phase = 'playing';
      gameState.spawnCooldown = 99;
      gameState.timeRemaining = Math.max(gameState.timeRemaining, 45);
      const horizonY = gameState.height * gameState.swampHorizonRatio;
      const g = spawnRandomGhost(gameState, Math.random, false, kind, 'emerge');
      if (!g) return null;
      g.lifecycle = 'hovering';
      g.phaseTime = 0;
      g.phaseDuration = 20;
      g.emergeProgress = 1;
      g.scaleX = 1;
      g.scaleY = 1;
      g.opacity = 1;
      const sp = gameState.spawnPoints.find((s) => s.id === g.spawnId);
      if (sp) {
        sp.x = gameState.width * nx;
        sp.y = horizonY + 52;
        sp.nx = nx;
        sp.ny = sp.y / Math.max(1, gameState.height);
        sp.scale = gameState.width < 560 ? 0.72 : 0.92;
        sp.poolRadiusX = Math.round(58 * sp.scale);
        sp.poolRadiusY = Math.round(18 * sp.scale);
      }
      syncHud(true);
      return sp ? { id: g.id, x: Math.round(sp.x), y: Math.round(sp.y) } : null;
    };

    window.__SWAMP_SPAWN_TEST_DROPS__ = () => {
      if (gameState.phase !== 'playing') {
        startGame(gameState, Math.random, gameState.level, gameState.difficulty);
      }
      gameState.ghosts = [];
      gameState.spawnPoints = [];
      gameState.poolSurfaces = [];
      gameState.spawnCooldown = 99;
      const horizonY = gameState.height * gameState.swampHorizonRatio;
      const dropY = Math.min(gameState.height - 90, horizonY + 130);
      const lifeDrop = spawnDropItem(gameState, 'life', gameState.width * 0.36, dropY, 1, 90001);
      const goldDrop = spawnDropItem(gameState, 'gold', gameState.width * 0.64, dropY, 3, 90002);
      syncHud(true);
      return [
        {
          id: lifeDrop.id,
          kind: lifeDrop.kind,
          x: Math.round(lifeDrop.x),
          y: Math.round(lifeDrop.y),
          amount: lifeDrop.amount,
        },
        {
          id: goldDrop.id,
          kind: goldDrop.kind,
          x: Math.round(goldDrop.x),
          y: Math.round(goldDrop.y),
          amount: goldDrop.amount,
        },
      ];
    };

    window.__SWAMP_FORCE_ESCAPE_LIMIT__ = () => {
      const limit = getMaxEscapedGhosts(gameState.difficulty);
      gameState.lives = 0;
      gameState.missedCount = limit;
      finishRound(gameState, 'escaped_limit');
      gameState.missedCount = 0;
      syncHud(true);
      notifyRunFinishedOnce();
      return {
        missedCount: gameState.missedCount,
        maxEscapedGhosts: limit,
        phase: gameState.phase,
      };
    };

    window.__SWAMP_GET_FLOATING_TEXTS__ = () =>
      gameState.floatingTexts
        .filter((ft) => ft.active)
        .map((ft) => ({
          text: ft.text,
          x: Math.round(ft.x),
          y: Math.round(ft.y),
          life: Number(ft.life.toFixed(3)),
        }));

    window.__SWAMP_GET_STATE_SUMMARY__ = () => {
      const activeBoss = gameState.ghosts.find((g) => g.isBoss && g.boss);
      return {
        phase: gameState.phase,
        level: gameState.level,
        levelXp: gameState.levelXp,
        levelRequiredXp: gameState.levelRequiredXp,
        score: gameState.score,
        runXp: gameState.runXp,
        runCoins: gameState.runCoins,
        missedCount: gameState.missedCount,
        maxEscapedGhosts: gameState.maxEscapedGhosts,
        lives: gameState.lives,
        maxLives: gameState.maxLives,
        streak: gameState.streak,
        isAdminTest: gameState.isAdminTest,
        defeatedBosses: { ...gameState.defeatedBosses },
        seenGhostIntros: { ...gameState.seenGhostIntros },
        shownLevelNoticesInRun: { ...gameState.shownLevelNoticesInRun },
        newGhostUnlock: gameState.newGhostUnlockInfo,
        levelIntro: gameState.levelIntroInfo,
        lastExpGain: gameState.lastExpGain,
        pendingGuaranteedIntro: gameState.pendingGuaranteedIntro
          ? { ...gameState.pendingGuaranteedIntro }
          : null,
        guaranteedIntroSpawnedLevels: { ...gameState.guaranteedIntroSpawnedLevels },
        boss:
          activeBoss && activeBoss.boss
            ? {
                kind: activeBoss.kind,
                name: activeBoss.boss.name,
                hp: activeBoss.boss.hp,
                maxHp: activeBoss.boss.maxHp,
                approachProgress: Number(activeBoss.boss.approachProgress.toFixed(3)),
                escapeTriggered: activeBoss.boss.escapeTriggered,
                escapeCount: activeBoss.boss.escapeCount,
                attackPhase: activeBoss.boss.attackPhase,
                attackCount: activeBoss.boss.attackCount,
                attackWindup: Number(activeBoss.boss.attackWindup.toFixed(3)),
                attackLunge: Number(activeBoss.boss.attackLunge.toFixed(3)),
                reemergeDelay: Number(activeBoss.boss.reemergeDelay.toFixed(3)),
                screenX: Math.round(activeBoss.boss.screenX),
                screenY: Math.round(activeBoss.boss.screenY),
                emergeProgress: Number(activeBoss.emergeProgress.toFixed(3)),
              }
            : null,
        ghosts: gameState.ghosts.map((g) => ({
          id: g.id,
          kind: g.kind,
          isBoss: Boolean(g.isBoss),
          encounterCategory: g.encounterCategory,
          hp: g.hp,
          maxHp: g.maxHp,
          lifecycle: g.lifecycle,
          emergeProgress: Number(g.emergeProgress.toFixed(3)),
          mirrored: Boolean(g.mirrored),
        })),
        equippedEffectId: gameState.equippedEffectId,
        effectsEnabled: gameState.effectsEnabled,
        cosmeticEffectsCount: countActiveCosmeticEffects(gameState.cosmeticEffects),
        abilities: buildAbilityHudSnapshot(gameState.abilities, gameState.difficulty),
        levelPlayElapsedSec: Number(gameState.levelPlayElapsedSec.toFixed(3)),
        itemIntroSurgeActive: gameState.itemIntroSurgeActive,
        surgeGhostCount: gameState.ghosts.filter((g) => Boolean(g.isIntroSurgeGhost)).length,
        spriteLoadSummary: getReferenceGhostSpriteLoadSummary(),
      };
    };

    window.__SWAMP_ADVANCE_BOSS_TO_ESCAPE__ = () => {
      const ok = advanceAdminBossToLowerBoundary(gameState);
      if (ok) {
        syncHud(true);
      }
      return ok;
    };

    let lastPhase = '';
    let lastDifficulty = '';
    let lastLevel = -1;
    let lastLevelCaught = -1;
    let lastLevelScore = -1;
    let lastLevelStartScore = -1;
    let lastLevelRequiredPoints = -1;
    let lastLevelTarget = -1;
    let lastLevelRemaining = -1;
    let lastTransitionLevel = -1;
    let lastScore = -1;
    let lastBest = -1;
    let lastTime = -1;
    let lastCaught = -1;
    let lastMissed = -1;
    let lastMaxEscaped = -1;
    let lastLives = -1;
    let lastGameOverReason = '';
    let lastReviveUsed = false;
    let lastRunLives = -1;
    let lastLifeGainTick = -1;
    let lastLifeLossTick = -1;
    let lastStreak = -1;
    let lastMaxCombo = -1;
    let lastComboMult = -1;
    let lastComboProgress = -1;
    let lastComboBreak = false;
    let lastComboLevelUp = false;
    let lastRunXp = -1;
    let lastLevelXp = -1;
    let lastLevelRequiredXp = -1;
    let lastExpGainId = 0;
    let lastLevelIntroSig = '';
    let lastRunCoins = -1;
    let lastCoinGainTick = -1;
    let lastUnlockSig = '';
    let lastBossSig = '';
    let lastBossDefeatSig = '';
    let lastAdminTest = false;
    let lastHelperSig = '';
    let lastAbilitiesSig = '';
    let lastItemIntroSurge = false;

    const setDatasetIfChanged = (el: HTMLElement, key: string, value: string) => {
      if (el.dataset[key] !== value) {
        el.dataset[key] = value;
      }
    };

    let lastHudCommitMs = 0;
    const syncHud = (force = false) => {
      // Zero-allocation primitive pre-check: skip getHudSnapshot() completely on steady 60Hz frames
      if (!force) {
        const abState = gameState.abilities;
        const abilitiesActive =
          abState.lanternRemaining > 0 ||
          abState.hourglassRemaining > 0 ||
          abState.netRemaining > 0 ||
          abState.netTargetingActive ||
          abState.shieldRemaining > 0 ||
          abState.magnetRemaining > 0 ||
          abState.cooldowns.ability_magic_lantern > 0 ||
          abState.cooldowns.ability_hourglass > 0 ||
          abState.cooldowns.ability_magic_net > 0 ||
          abState.cooldowns.ability_swamp_shield > 0 ||
          abState.cooldowns.ability_gold_magnet > 0;
        let hasLiveBoss = false;
        for (let i = 0; i < gameState.ghosts.length; i++) {
          if (gameState.ghosts[i].isBoss) {
            hasLiveBoss = true;
            break;
          }
        }
        const roundedTime = Math.ceil(Math.max(0, gameState.timeRemaining));
        const expIdNow = gameState.lastExpGain ? gameState.lastExpGain.id : 0;
        const steady =
          gameState.phase === lastPhase &&
          gameState.difficulty === lastDifficulty &&
          gameState.level === lastLevel &&
          gameState.levelCaught === lastLevelCaught &&
          gameState.levelScore === lastLevelScore &&
          gameState.levelXp === lastLevelXp &&
          gameState.score === lastScore &&
          gameState.bestScore === lastBest &&
          roundedTime === lastTime &&
          gameState.caughtCount === lastCaught &&
          gameState.missedCount === lastMissed &&
          gameState.lives === lastLives &&
          gameState.runLivesCollected === lastRunLives &&
          gameState.lifeGainTick === lastLifeGainTick &&
          gameState.lifeLossTick === lastLifeLossTick &&
          gameState.streak === lastStreak &&
          gameState.maxCombo === lastMaxCombo &&
          gameState.runXp === lastRunXp &&
          gameState.runCoins === lastRunCoins &&
          gameState.coinGainTick === lastCoinGainTick &&
          expIdNow === lastExpGainId &&
          (gameState.comboBreakTimer > 0) === lastComboBreak &&
          (gameState.comboLevelUpTimer > 0) === lastComboLevelUp &&
          Boolean(gameState.itemIntroSurgeActive) === lastItemIntroSurge &&
          Boolean(gameState.isAdminTest) === lastAdminTest &&
          gameState.levelTransitionTimer <= 0 &&
          lastTransitionLevel === 0 &&
          gameState.newGhostUnlockTimer <= 0 &&
          lastUnlockSig === '' &&
          gameState.levelIntroTimer <= 0 &&
          lastLevelIntroSig === '' &&
          gameState.bossDefeatTimer <= 0 &&
          lastBossDefeatSig === '' &&
          !hasLiveBoss &&
          lastBossSig === '' &&
          !gameState.helperCompanion.enabled &&
          lastHelperSig === '' &&
          !abilitiesActive;
        if (steady) {
          return;
        }
      }

      const snap = getHudSnapshot(gameState);
      const transLevel = snap.levelTransition ? snap.levelTransition.level : 0;
      const unlockSig = snap.newGhostUnlock
        ? `${snap.newGhostUnlock.kind}:${snap.newGhostUnlock.unlockLevel}`
        : '';
      const levelIntroSig = snap.levelIntro
        ? `${snap.levelIntro.id}:${snap.levelIntro.noticeKey}:${snap.levelIntro.variant}:${snap.levelIntro.level}`
        : '';
      const expGainId = snap.lastExpGain ? snap.lastExpGain.id : 0;
      const bossSig = snap.boss
        ? `${snap.boss.tier}:${snap.boss.hp}/${snap.boss.maxHp}:${snap.boss.approaching ? 1 : 0}:${snap.boss.defeated ? 1 : 0}:${snap.boss.attackPhase ?? ''}:${snap.boss.attackCount ?? 0}`
        : '';
      const bossDefeatSig = snap.bossDefeat
        ? `${snap.bossDefeat.level}:${snap.bossDefeat.rewardPoints}`
        : '';
      const helperSig = snap.helperCompanion
        ? `${snap.helperCompanion.helperId}:L${snap.helperCompanion.level}:E${snap.helperCompanion.enabled ? 1 : 0}:T${Math.floor(snap.helperCompanion.autoAttackTimerSec * 4)}:${snap.helperCompanion.validTapCount}/${snap.helperCompanion.effectiveTapInterval}:C${snap.helperCompanion.autoCatchCount}:F${snap.helperCompanion.flashActive ? 1 : 0}`
        : '';
      const ab = snap.abilities;
      const abSlots = ab.slots;
      const abilitiesSig = `${ab.lanternActive ? 1 : 0}${ab.hourglassActive ? 1 : 0}${ab.netTargetingActive ? 1 : 0}${ab.netActive ? 1 : 0}${ab.shieldActive ? 1 : 0}${ab.magnetActive ? 1 : 0}|${Math.ceil(abSlots.ability_magic_lantern.activeRemaining * 10)}:${Math.ceil(abSlots.ability_hourglass.activeRemaining * 10)}:${Math.ceil(abSlots.ability_magic_net.activeRemaining * 10)}:${Math.ceil(abSlots.ability_swamp_shield.activeRemaining * 10)}:${Math.ceil(abSlots.ability_gold_magnet.activeRemaining * 10)}|${Math.ceil(abSlots.ability_magic_lantern.cooldownRemaining * 5)}:${Math.ceil(abSlots.ability_hourglass.cooldownRemaining * 5)}:${Math.ceil(abSlots.ability_magic_net.cooldownRemaining * 5)}:${Math.ceil(abSlots.ability_swamp_shield.cooldownRemaining * 5)}:${Math.ceil(abSlots.ability_gold_magnet.cooldownRemaining * 5)}|${abSlots.ability_magic_lantern.usesThisLevel}:${abSlots.ability_hourglass.usesThisLevel}:${abSlots.ability_magic_net.usesThisLevel}:${abSlots.ability_swamp_shield.usesThisLevel}:${abSlots.ability_gold_magnet.usesThisLevel}`;
      const isAdminTestNow = Boolean(snap.isAdminTest);
      if (
        force ||
        snap.phase !== lastPhase ||
        snap.difficulty !== lastDifficulty ||
        snap.level !== lastLevel ||
        snap.levelCaught !== lastLevelCaught ||
        snap.levelScore !== lastLevelScore ||
        snap.levelStartScore !== lastLevelStartScore ||
        snap.levelRequiredPoints !== lastLevelRequiredPoints ||
        snap.levelTarget !== lastLevelTarget ||
        snap.levelRemaining !== lastLevelRemaining ||
        snap.levelXp !== lastLevelXp ||
        snap.levelRequiredXp !== lastLevelRequiredXp ||
        expGainId !== lastExpGainId ||
        levelIntroSig !== lastLevelIntroSig ||
        transLevel !== lastTransitionLevel ||
        snap.score !== lastScore ||
        snap.bestScore !== lastBest ||
        snap.timeRemaining !== lastTime ||
        snap.caughtCount !== lastCaught ||
        snap.missedCount !== lastMissed ||
        snap.maxEscapedGhosts !== lastMaxEscaped ||
        snap.lives !== lastLives ||
        (snap.gameOverReason ?? '') !== lastGameOverReason ||
        snap.reviveUsedInSession !== lastReviveUsed ||
        snap.runLivesCollected !== lastRunLives ||
        snap.lifeGainTick !== lastLifeGainTick ||
        snap.lifeLossTick !== lastLifeLossTick ||
        snap.streak !== lastStreak ||
        snap.maxCombo !== lastMaxCombo ||
        snap.comboMultiplier !== lastComboMult ||
        snap.comboProgressInTier !== lastComboProgress ||
        snap.comboBreakActive !== lastComboBreak ||
        snap.comboLevelUpActive !== lastComboLevelUp ||
        snap.runXp !== lastRunXp ||
        snap.runCoins !== lastRunCoins ||
        snap.coinGainTick !== lastCoinGainTick ||
        unlockSig !== lastUnlockSig ||
        bossSig !== lastBossSig ||
        bossDefeatSig !== lastBossDefeatSig ||
        helperSig !== lastHelperSig ||
        abilitiesSig !== lastAbilitiesSig ||
        Boolean(snap.itemIntroSurgeActive) !== lastItemIntroSurge ||
        isAdminTestNow !== lastAdminTest
      ) {
        const isCriticalChange =
          force ||
          snap.phase !== lastPhase ||
          snap.difficulty !== lastDifficulty ||
          snap.level !== lastLevel ||
          snap.lives !== lastLives ||
          (snap.gameOverReason ?? '') !== lastGameOverReason ||
          snap.reviveUsedInSession !== lastReviveUsed ||
          transLevel !== lastTransitionLevel ||
          unlockSig !== lastUnlockSig ||
          levelIntroSig !== lastLevelIntroSig ||
          bossSig !== lastBossSig ||
          bossDefeatSig !== lastBossDefeatSig ||
          abilitiesSig !== lastAbilitiesSig ||
          Boolean(snap.itemIntroSurgeActive) !== lastItemIntroSurge ||
          isAdminTestNow !== lastAdminTest;
        const nowCommitMs = performance.now();
        if (!isCriticalChange && nowCommitMs - lastHudCommitMs < 110) {
          return;
        }
        lastHudCommitMs = nowCommitMs;
        if (snap.bestScore > lastBest && lastBest !== -1 && !isAdminTestNow) {
          onBestScoreChangeRef.current(snap.bestScore);
        }
        const isPersistedIntroTrigger =
          levelIntroSig !== lastLevelIntroSig &&
          snap.levelIntro !== null &&
          (snap.levelIntro.variant === 'ghost_unlock' ||
            snap.levelIntro.variant === 'group_unlock');
        if (
          ((unlockSig !== lastUnlockSig && unlockSig !== '') || isPersistedIntroTrigger) &&
          !isAdminTestNow
        ) {
          writePersistedSeenGhostIntros(gameState.seenGhostIntros);
        }
        lastAdminTest = isAdminTestNow;
        lastHelperSig = helperSig;
        lastAbilitiesSig = abilitiesSig;
        lastItemIntroSurge = Boolean(snap.itemIntroSurgeActive);
        lastPhase = snap.phase;
        lastDifficulty = snap.difficulty;
        lastLevel = snap.level;
        lastLevelCaught = snap.levelCaught;
        lastLevelScore = snap.levelScore;
        lastLevelStartScore = snap.levelStartScore;
        lastLevelRequiredPoints = snap.levelRequiredPoints;
        lastLevelTarget = snap.levelTarget;
        lastLevelRemaining = snap.levelRemaining;
        lastLevelXp = snap.levelXp;
        lastLevelRequiredXp = snap.levelRequiredXp;
        lastExpGainId = expGainId;
        lastLevelIntroSig = levelIntroSig;
        lastTransitionLevel = transLevel;
        lastScore = snap.score;
        lastBest = snap.bestScore;
        lastTime = snap.timeRemaining;
        lastCaught = snap.caughtCount;
        lastMissed = snap.missedCount;
        lastMaxEscaped = snap.maxEscapedGhosts;
        lastLives = snap.lives;
        lastGameOverReason = snap.gameOverReason ?? '';
        lastReviveUsed = snap.reviveUsedInSession;
        lastRunLives = snap.runLivesCollected;
        lastLifeGainTick = snap.lifeGainTick;
        lastLifeLossTick = snap.lifeLossTick;
        lastStreak = snap.streak;
        lastMaxCombo = snap.maxCombo;
        lastComboMult = snap.comboMultiplier;
        lastComboProgress = snap.comboProgressInTier;
        lastComboBreak = snap.comboBreakActive;
        lastComboLevelUp = snap.comboLevelUpActive;
        lastRunXp = snap.runXp;
        lastRunCoins = snap.runCoins;
        lastCoinGainTick = snap.coinGainTick;
        lastUnlockSig = unlockSig;
        lastBossSig = bossSig;
        lastBossDefeatSig = bossDefeatSig;

        const body = document.body;
        const multStr = String(snap.difficultyMultiplier);
        const levelStr = String(snap.level);
        const levelXpStr = String(snap.levelXp);
        const levelReqXpStr = String(snap.levelRequiredXp);
        const scoreStr = String(snap.score);
        const levelScoreStr = String(snap.levelScore);
        const remainingStr = String(snap.levelXpRemaining);
        const caughtStr = String(snap.caughtCount);
        const missedStr = String(snap.missedCount);
        const maxEscStr = String(snap.maxEscapedGhosts);
        const runLivesStr = String(snap.runLivesCollected);
        const streakStr = String(snap.streak);
        const comboMultStr = String(snap.comboMultiplier);
        const runXpStr = String(snap.runXp);
        const runCoinsStr = String(snap.runCoins);
        const bossActiveStr = snap.boss ? '1' : '0';
        const bossHpStr = snap.boss ? String(snap.boss.hp) : '0';
        const bossMaxHpStr = snap.boss ? String(snap.boss.maxHp) : '0';

        setDatasetIfChanged(body, 'state', snap.phase);
        setDatasetIfChanged(body, 'difficulty', snap.difficulty);
        setDatasetIfChanged(body, 'multiplier', multStr);
        setDatasetIfChanged(body, 'level', levelStr);
        setDatasetIfChanged(body, 'levelXp', levelXpStr);
        setDatasetIfChanged(body, 'levelRequiredXp', levelReqXpStr);
        setDatasetIfChanged(body, 'levelXpPercent', String(snap.levelXpPercent));
        setDatasetIfChanged(body, 'score', scoreStr);
        setDatasetIfChanged(body, 'levelScore', levelScoreStr);
        setDatasetIfChanged(body, 'target', levelReqXpStr);
        setDatasetIfChanged(body, 'required', levelReqXpStr);
        setDatasetIfChanged(body, 'remaining', remainingStr);
        setDatasetIfChanged(body, 'caught', caughtStr);
        setDatasetIfChanged(body, 'missed', missedStr);
        setDatasetIfChanged(body, 'maxEscaped', maxEscStr);
        setDatasetIfChanged(body, 'lives', String(snap.lives));
        setDatasetIfChanged(body, 'runLives', runLivesStr);
        setDatasetIfChanged(body, 'combo', streakStr);
        setDatasetIfChanged(body, 'comboMult', comboMultStr);
        setDatasetIfChanged(body, 'runXp', runXpStr);
        setDatasetIfChanged(body, 'runCoins', runCoinsStr);
        setDatasetIfChanged(body, 'bossActive', bossActiveStr);
        setDatasetIfChanged(body, 'adminTest', isAdminTestNow ? '1' : '0');
        setDatasetIfChanged(body, 'bossHp', bossHpStr);
        setDatasetIfChanged(body, 'bossMaxHp', bossMaxHpStr);
        setDatasetIfChanged(body, 'bossTier', snap.boss ? String(snap.boss.tier) : '0');

        setDatasetIfChanged(container, 'difficulty', snap.difficulty);
        setDatasetIfChanged(container, 'multiplier', multStr);
        setDatasetIfChanged(container, 'level', levelStr);
        setDatasetIfChanged(container, 'levelXp', levelXpStr);
        setDatasetIfChanged(container, 'levelRequiredXp', levelReqXpStr);
        setDatasetIfChanged(container, 'score', scoreStr);
        setDatasetIfChanged(container, 'levelScore', levelScoreStr);
        setDatasetIfChanged(container, 'target', levelReqXpStr);
        setDatasetIfChanged(container, 'required', levelReqXpStr);
        setDatasetIfChanged(container, 'remaining', remainingStr);
        setDatasetIfChanged(container, 'caught', caughtStr);
        setDatasetIfChanged(container, 'missed', missedStr);
        setDatasetIfChanged(container, 'maxEscaped', maxEscStr);
        setDatasetIfChanged(container, 'runLives', runLivesStr);
        setDatasetIfChanged(container, 'combo', streakStr);
        setDatasetIfChanged(container, 'comboMult', comboMultStr);
        setDatasetIfChanged(container, 'runXp', runXpStr);
        setDatasetIfChanged(container, 'runCoins', runCoinsStr);
        setDatasetIfChanged(container, 'time', String(snap.timeRemaining));
        setDatasetIfChanged(container, 'bossActive', bossActiveStr);
        setDatasetIfChanged(container, 'bossHp', bossHpStr);
        setDatasetIfChanged(container, 'bossMaxHp', bossMaxHpStr);
        onHudChangeRef.current(snap);
      }
    };
    syncHudRef.current = () => syncHud(true);
    syncHud(true);

    const initialAutoProfile: PerformanceProfileId = analyzeDeviceHardware(
      collectDeviceHardwareProbe()
    );
    const perfMonitor = new DynamicPerformanceMonitor({
      initialProfile: initialAutoProfile,
    });
    let activeAutoProfile: PerformanceProfileId = initialAutoProfile;
    let activePerfProfileId: PerformanceProfileId = resolveEffectivePerformanceProfile(
      performanceModeRef.current,
      activeAutoProfile
    );
    let activePerfSpec = getPerformanceProfileSpec(activePerfProfileId);
    let lastObservedPerfMode: PerformanceProfileMode = performanceModeRef.current;
    document.documentElement.dataset.perfProfile = activePerfProfileId;

    let dpr = resolveCanvasDprForProfile(window.devicePixelRatio || 1, activePerfSpec);
    const applyResize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(320, Math.round(rect.width || window.innerWidth));
      const h = Math.max(300, Math.round(rect.height || window.innerHeight));
      dpr = resolveCanvasDprForProfile(window.devicePixelRatio || 1, activePerfSpec);

      for (const c of [bgCanvas, fxCanvas]) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
        c.style.width = `${w}px`;
        c.style.height = `${h}px`;
      }
      resizeWorld(gameState, w, h);
      // Paint immediately after canvas clear so resize / mount never flashes a black frame
      const nowSec = performance.now() / 1000;
      bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderer.renderBackground(bgCtx, gameState, nowSec, 0, 0, activePerfSpec);
      fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderer.renderForegroundVfx(
        fxCtx,
        gameState,
        nowSec,
        0,
        0,
        VISUAL_EFFECT_INTENSITY_META[effectIntensityRef.current].alphaMultiplier,
        activePerfSpec
      );
    };
    applyResize();

    const resizeObserver = new ResizeObserver(() => {
      applyResize();
    });
    resizeObserver.observe(container);

    const screenToWorld = (clientX: number, clientY: number) => {
      const rect = bgCanvas.getBoundingClientRect();
      return {
        x: clientX - rect.left,
        y: clientY - rect.top,
      };
    };

    const activePointerIds = new Set<number>();
    const reportedEmergedGhostKeys = new Set<string>();
    const reportedCaughtGhostKeys = new Set<string>();
    const ghostTapSoundTracker = new GhostTapSoundTracker();

    const handlePointerDown = (e: PointerEvent) => {
      if (gameState.phase !== 'playing') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      // Guarantee each physical press/touch is counted strictly ONCE
      if (activePointerIds.has(e.pointerId)) return;
      activePointerIds.add(e.pointerId);

      e.preventDefault();
      swampAudio.unlock();

      const prevComboMult = getComboMultiplierForStreak(gameState.streak);
      const tapLevel = gameState.level;
      const { x, y } = screenToWorld(e.clientX, e.clientY);
      setPointerPosition(gameState, x, y, true);
      const result = handlePointerTap(gameState, x, y);
      if (result.netAppliedGhostId !== undefined) {
        swampAudio.playGhostTapSound();
        triggerHapticFeedback({ vibrationEnabled: vibrationEnabledRef.current }, [12]);
        onManualAbilityAppliedRef.current?.('ability_magic_net');
        syncHud(true);
        return;
      }
      if (result.netTargetRejected) {
        onManualAbilityRejectedRef.current?.('ability_magic_net', result.netTargetRejected);
        syncHud(true);
        return;
      }
      const nextComboMult = getComboMultiplierForStreak(gameState.streak);
      const comboReachedX5ThisCatch = prevComboMult < 5 && nextComboMult >= 5;

      if (result.collectedDrop) {
        if (result.collectedDrop.kind === 'life') {
          if (result.collectedDrop.lifeRestored) {
            swampAudio.playCollectLife();
          }
        } else {
          swampAudio.playCollectGold();
          if (!gameState.isAdminTest && result.collectedDrop.amount > 0) {
            onGameplayEventRef.current?.({
              type: 'gold_collected',
              amount: result.collectedDrop.amount,
              level: tapLevel,
              difficulty: gameState.difficulty,
              isAdminTest: false,
            });
          }
        }
      } else if (result.hit && result.bossHit) {
        if (!gameState.isAdminTest) {
          onGameplayEventRef.current?.({
            type: 'valid_tap',
            level: tapLevel,
            difficulty: gameState.difficulty,
            isAdminTest: false,
          });
        }
        if (result.bossDefeated) {
          const bossKillKey = `boss:${gameState.level}:${gameState.levelCompletionSeq}`;
          if (ghostTapSoundTracker.claim(gameState.runCounter, bossKillKey)) {
            swampAudio.playGhostTapSound();
          }
          swampAudio.playBossDefeat();
          triggerHapticFeedback(
            { vibrationEnabled: vibrationEnabledRef.current },
            [20, 30, 35]
          );
          if (!gameState.isAdminTest) {
            onBestScoreChangeRef.current(gameState.bestScore);
            saveDefeatedBossesForDifficulty(
              gameState.difficulty,
              gameState.defeatedBosses,
              undefined,
              gameState.difficulty
            );
          }
          const stats = gameState.lastCompletedLevelStats;
          const defeatedLevel = stats?.level ?? gameState.bossDefeatInfo?.level ?? tapLevel;
          const bossRewardPoints = stats?.rewardPoints ?? gameState.bossDefeatInfo?.rewardPoints ?? 0;
          if (!gameState.isAdminTest) {
            const bossKind: GhostKind =
              result.ghostKind ?? (defeatedLevel === 20 ? 'giant' : 'rare');
            const bossCatchKey = `${gameState.runCounter}:boss:${defeatedLevel}:${gameState.levelCompletionSeq}`;
            if (!reportedCaughtGhostKeys.has(bossCatchKey)) {
              reportedCaughtGhostKeys.add(bossCatchKey);
              onGameplayEventRef.current?.({
                type: 'ghost_caught',
                ghostId: result.ghostId ?? -defeatedLevel,
                kind: bossKind,
                isBoss: true,
                level: defeatedLevel,
                difficulty: stats?.difficulty ?? gameState.difficulty,
                comboMultiplier: nextComboMult,
                comboReachedX5ThisCatch,
                coinsAwarded: 0,
                isAdminTest: false,
              });
            }
          }
          onLevelCompletedRef.current?.({
            completionId:
              stats?.completionId ??
              `${gameState.runCounter}:B${defeatedLevel}:${gameState.levelCompletionSeq}`,
            difficulty: stats?.difficulty ?? gameState.difficulty,
            completedLevel: defeatedLevel,
            score: stats?.score ?? gameState.levelScore,
            coins: stats?.coins ?? gameState.levelEarnedCoins,
            xp: stats?.xp ?? gameState.levelEarnedXp,
            escapedCount: stats?.escapedCount ?? gameState.levelEscapedCount,
            escapeLimit: stats?.escapeLimit ?? getMaxEscapedGhosts(gameState.difficulty),
            livesRemaining: stats?.livesRemaining ?? gameState.lives,
            isBoss: true,
            rewardPoints: bossRewardPoints,
            isAdminTest: gameState.isAdminTest,
          });
        } else {
          swampAudio.playBossHit(result.bossHp ?? 1, result.bossMaxHp ?? 50);
          triggerHapticFeedback({ vibrationEnabled: vibrationEnabledRef.current }, 16);
        }
      } else if (result.prankFakeout) {
        swampAudio.playBubble();
      } else if (result.hit && result.partialHit) {
        swampAudio.playBossHit(result.ghostHp ?? 1, result.ghostMaxHp ?? 2);
        triggerHapticFeedback({ vibrationEnabled: vibrationEnabledRef.current }, 14);
        if (!gameState.isAdminTest) {
          onGameplayEventRef.current?.({
            type: 'valid_tap',
            level: tapLevel,
            difficulty: gameState.difficulty,
            isAdminTest: false,
          });
        }
      } else if (result.hit && result.ghostKind) {
        const tapSoundGhostKey =
          result.ghostId !== undefined ? `g:${result.ghostId}` : `t:${gameState.caughtCount}`;
        if (ghostTapSoundTracker.claim(gameState.runCounter, tapSoundGhostKey)) {
          swampAudio.playGhostTapSound();
        }
        triggerHapticFeedback({ vibrationEnabled: vibrationEnabledRef.current }, 12);
        if (!gameState.isAdminTest) {
          onGameplayEventRef.current?.({
            type: 'valid_tap',
            level: tapLevel,
            difficulty: gameState.difficulty,
            isAdminTest: false,
          });
          const catchKey =
            result.ghostId !== undefined
              ? `${gameState.runCounter}:g:${result.ghostId}`
              : `${gameState.runCounter}:t:${gameState.caughtCount}`;
          if (!reportedCaughtGhostKeys.has(catchKey)) {
            reportedCaughtGhostKeys.add(catchKey);
            onGameplayEventRef.current?.({
              type: 'ghost_caught',
              ghostId: result.ghostId ?? gameState.caughtCount,
              kind: result.ghostKind,
              isBoss: false,
              level: tapLevel,
              difficulty: gameState.difficulty,
              comboMultiplier: nextComboMult,
              comboReachedX5ThisCatch,
              coinsAwarded: Math.max(0, Math.floor(result.coinsAwarded ?? 0)),
              isAdminTest: false,
            });
          }
        }
        if (!gameState.isAdminTest) {
          onBestScoreChangeRef.current(gameState.bestScore);
        }
      } else {
        swampAudio.playWaterMiss();
      }

      // Unified level-completion dispatch across ALL tap outcomes (regular catch, multi-tap partial hit + helper_machinist catch, etc.)
      if (result.leveledUpTo) {
        swampAudio.playLevelUp();
        const stats = gameState.lastCompletedLevelStats;
        const completedLvl = stats?.level ?? Math.max(1, result.leveledUpTo - 1);
        onLevelCompletedRef.current?.({
          completionId:
            stats?.completionId ??
            `I${gameState.engineInstanceId ?? 0}:R${gameState.runCounter}:L${completedLvl}:${gameState.levelCompletionSeq}`,
          difficulty: stats?.difficulty ?? gameState.difficulty,
          completedLevel: completedLvl,
          score: stats?.score ?? gameState.levelScore,
          coins: stats?.coins ?? gameState.levelEarnedCoins,
          xp: stats?.xp ?? gameState.levelEarnedXp,
          escapedCount: stats?.escapedCount ?? gameState.levelEscapedCount,
          escapeLimit: stats?.escapeLimit ?? getMaxEscapedGhosts(gameState.difficulty),
          livesRemaining: stats?.livesRemaining ?? gameState.lives,
          isBoss: false,
          rewardPoints: 0,
          isAdminTest: gameState.isAdminTest,
        });
      } else if (result.bossDefeated && !result.bossHit) {
        // Boss defeated via helper_machinist bonus strike during a non-Boss tap
        swampAudio.playBossDefeat();
        if (!gameState.isAdminTest) {
          onBestScoreChangeRef.current(gameState.bestScore);
          saveDefeatedBossesForDifficulty(
            gameState.difficulty,
            gameState.defeatedBosses,
            undefined,
            gameState.difficulty
          );
        }
        const stats = gameState.lastCompletedLevelStats;
        if (stats) {
          onLevelCompletedRef.current?.({
            completionId: stats.completionId,
            difficulty: stats.difficulty,
            completedLevel: stats.level,
            score: stats.score,
            coins: stats.coins,
            xp: stats.xp,
            escapedCount: stats.escapedCount,
            escapeLimit: stats.escapeLimit,
            livesRemaining: stats.livesRemaining,
            isBoss: true,
            rewardPoints: stats.rewardPoints,
            isAdminTest: gameState.isAdminTest,
          });
        }
      }

      if (result.leveledUpTo || result.bossDefeated || result.collectedDrop?.kind === 'life') {
        syncHud(false);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (gameState.phase !== 'playing') return;
      const { x, y } = screenToWorld(e.clientX, e.clientY);
      setPointerPosition(gameState, x, y, true);
    };

    const handlePointerLeave = () => {
      setPointerPosition(gameState, 0, 0, false);
    };

    const handlePointerRelease = (e: PointerEvent) => {
      activePointerIds.delete(e.pointerId);
    };

    const handleResetActivePointers = () => {
      activePointerIds.clear();
      setPointerPosition(gameState, 0, 0, false);
    };

    bgCanvas.addEventListener('pointerdown', handlePointerDown, { passive: false });
    bgCanvas.addEventListener('pointermove', handlePointerMove, { passive: true });
    bgCanvas.addEventListener('pointerleave', handlePointerLeave);
    window.addEventListener('pointerup', handlePointerRelease);
    window.addEventListener('pointercancel', handlePointerRelease);
    window.addEventListener('blur', handleResetActivePointers);

    let rafId = 0;
    let idleTimerId = 0;
    let unmounted = false;
    let lastTrackedRunCounter = gameState.runCounter;
    let lastTrackedLevel = gameState.level;
    let lastPausedRenderKey = '';
    let lastTimestamp = performance.now();
    let lastRenderTimestamp = -Infinity;
    let fxCanvasHasContent = true;
    const fixedAccumulator = new FixedTimestepAccumulator();

    const syncPerformanceProfile = (nowMs: number, frameDurationMs: number) => {
      const mode = performanceModeRef.current;
      if (mode !== lastObservedPerfMode) {
        lastObservedPerfMode = mode;
        if (mode === 'auto') {
          perfMonitor.reset(activeAutoProfile, nowMs);
        }
      }
      if (mode === 'auto' && gameState.phase === 'playing') {
        const adapted = perfMonitor.recordFrame(frameDurationMs, nowMs);
        if (adapted) {
          activeAutoProfile = adapted;
        }
      }
      const nextProfileId = resolveEffectivePerformanceProfile(mode, activeAutoProfile);
      if (nextProfileId !== activePerfProfileId) {
        activePerfProfileId = nextProfileId;
        activePerfSpec = getPerformanceProfileSpec(nextProfileId);
        document.documentElement.dataset.perfProfile = nextProfileId;
        const nextDpr = resolveCanvasDprForProfile(window.devicePixelRatio || 1, activePerfSpec);
        if (Math.abs(nextDpr - dpr) > 0.01) {
          applyResize();
        }
      }
    };

    const frame = (now: number) => {
      if (unmounted) return;
      const frameDurationMs = now - lastTimestamp;
      const rawDt = frameDurationMs / 1000;
      lastTimestamp = now;
      const nowSec = now / 1000;
      syncPerformanceProfile(now, frameDurationMs);

      if (gameState.runCounter !== lastTrackedRunCounter) {
        lastTrackedRunCounter = gameState.runCounter;
        reportedEmergedGhostKeys.clear();
        reportedCaughtGhostKeys.clear();
        ghostTapSoundTracker.clear();
        fixedAccumulator.reset();
        lastTriggeredItemIntroKeyRef.current = '';
        preloadReferenceGhostSprites(gameState.level);
      }

      if (gameState.level !== lastTrackedLevel) {
        lastTrackedLevel = gameState.level;
        lastTriggeredItemIntroKeyRef.current = '';
        preloadReferenceGhostSprites(gameState.level);
      }

      // Full-screen opaque Hero Title Screen covers the canvas completely in title phase;
      // pause heavy 60fps canvas simulation/redraws until the player enters gameplay.
      if (gameState.phase === 'title') {
        lastPausedRenderKey = '';
        lastTriggeredItemIntroKeyRef.current = '';
        fixedAccumulator.reset();
        syncHud(false);
        idleTimerId = window.setTimeout(() => {
          if (unmounted) return;
          rafId = window.requestAnimationFrame(frame);
        }, 120);
        return;
      }

      // While paused (e.g. item intro modal or pause sheet), paint one crisp frozen frame
      // and idle-poll instead of re-rendering the entire 2D scene at 60fps.
      if (gameState.phase === 'paused') {
        fixedAccumulator.reset();
        const spriteSummary = getReferenceGhostSpriteLoadSummary();
        let loadedSpritesCount = 0;
        for (const key in spriteSummary) {
          if (spriteSummary[key as keyof typeof spriteSummary].loaded) {
            loadedSpritesCount += 1;
          }
        }
        const pausedRenderKey = `${gameState.level}:${gameState.width}x${gameState.height}:${gameState.ghosts.length}:${gameState.itemIntroSurgeActive ? 1 : 0}:${loadedSpritesCount}:${gameState.levelPlayElapsedSec.toFixed(2)}:${activePerfProfileId}`;
        if (pausedRenderKey !== lastPausedRenderKey) {
          lastPausedRenderKey = pausedRenderKey;
          bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          renderer.renderBackground(bgCtx, gameState, nowSec, 0, 0, activePerfSpec);
          fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          renderer.renderForegroundVfx(
            fxCtx,
            gameState,
            nowSec,
            0,
            0,
            VISUAL_EFFECT_INTENSITY_META[effectIntensityRef.current].alphaMultiplier,
            activePerfSpec
          );
          fxCanvasHasContent = true;
        }
        syncHud(false);
        idleTimerId = window.setTimeout(() => {
          if (unmounted) return;
          rafId = window.requestAnimationFrame(frame);
        }, 120);
        return;
      }

      lastPausedRenderKey = '';
      const stepEvents = createEmptyStepEvents();
      fixedAccumulator.advance(rawDt, (fixedDt) => {
        const sub = stepGame(gameState, fixedDt);
        mergeGameStepEvents(stepEvents, sub);
        return sub.endedRound || gameState.phase !== 'playing';
      });

      if (gameState.phase === 'playing') {
        if (gameState.levelPlayElapsedSec < 0.25) {
          lastTriggeredItemIntroKeyRef.current = '';
        }

        // Exact 5.0-second real-gameplay timer for Level 2-6 item intro + temporary ghost surge.
        // Surge builds briefly from 3.8s -> 5.0s, and the modal opens at exact 5.0s.
        // Strictly excludes loading screens, videos, pauses, and transitions across ALL difficulties.
        const eligibleLevel = pendingItemIntroLevelRef.current;
        const isEligibleNow =
          !gameState.isAdminTest &&
          eligibleLevel !== null &&
          eligibleLevel === gameState.level &&
          gameState.levelTransitionTimer <= 0 &&
          gameState.bossDefeatTimer <= 0 &&
          stepEvents.leveledUpTo === null &&
          !stepEvents.endedRound;
        const introPhase = evaluateLevelItemIntroPhase(
          gameState.levelPlayElapsedSec,
          isEligibleNow
        );
        if (introPhase === 'surge_buildup' && !gameState.itemIntroSurgeActive) {
          startItemIntroSurge(gameState, Math.random);
          syncHud(true);
        } else if (introPhase === 'open_modal') {
          const introKey = `${gameState.runCounter}:L${gameState.level}`;
          if (lastTriggeredItemIntroKeyRef.current !== introKey) {
            lastTriggeredItemIntroKeyRef.current = introKey;
            if (!gameState.itemIntroSurgeActive) {
              startItemIntroSurge(gameState, Math.random);
            }
            document.body.dataset.state = gameState.phase;
            syncHud(true);
            onItemIntroReadyRef.current?.(gameState.level);
          }
        } else if (
          introPhase === 'inactive' &&
          gameState.itemIntroSurgeActive &&
          !gameState.activeItemDemo
        ) {
          stopItemIntroSurge(gameState, Math.random);
        }

        if (stepEvents.spawnedBubbles > 0) {
          swampAudio.playBubble();
        }
        if (stepEvents.poppedAmbientBubbles > 0) {
          swampAudio.playAmbientBubblePop();
        }
        if (stepEvents.bossEmerged) {
          swampAudio.playBossEmerge();
        }
        if (stepEvents.bossAttacked) {
          swampAudio.playBossEmerge();
        }
        for (let i = 0; i < stepEvents.emergedKinds.length; i++) {
          swampAudio.playGhostEmerge(stepEvents.emergedKinds[i]);
        }
        if (!gameState.isAdminTest && onGameplayEventRef.current) {
          for (let i = 0; i < gameState.ghosts.length; i++) {
            const g = gameState.ghosts[i];
            if (g.caught || g.lifecycle === 'bubbling' || g.emergeProgress <= 0.08) continue;
            const emergeKey = `${gameState.runCounter}:emerge:${g.id}`;
            if (!reportedEmergedGhostKeys.has(emergeKey)) {
              reportedEmergedGhostKeys.add(emergeKey);
              onGameplayEventRef.current({
                type: 'ghost_emerged',
                ghostId: g.id,
                kind: g.kind,
                isBoss: Boolean(g.isBoss),
                level: gameState.level,
                difficulty: gameState.difficulty,
                isAdminTest: false,
              });
            }
          }
        }
        if (stepEvents.burstGhosts > 0) {
          swampAudio.playGhostBurst();
        }
        for (let i = 0; i < stepEvents.splashdownKinds.length; i++) {
          swampAudio.playGhostSplashdown(stepEvents.splashdownKinds[i]);
        }
        if (stepEvents.sankGhosts > 0) {
          swampAudio.playGhostSink();
        }
        if (stepEvents.shieldBlockedEscape) {
          swampAudio.playBubble();
          triggerHapticFeedback({ vibrationEnabled: vibrationEnabledRef.current }, [15, 25]);
        }
        if (stepEvents.phoenixAutoAttack && stepEvents.phoenixAutoAttack.hit) {
          const px = stepEvents.phoenixAutoAttack;
          const attackLevel = gameState.level;
          if (px.bossHit) {
            if (px.bossDefeated) {
              const bossKillKey = `boss:${gameState.level}:${gameState.levelCompletionSeq}`;
              if (ghostTapSoundTracker.claim(gameState.runCounter, bossKillKey)) {
                swampAudio.playGhostTapSound();
              }
              swampAudio.playBossDefeat();
              if (!gameState.isAdminTest) {
                onBestScoreChangeRef.current(gameState.bestScore);
                saveDefeatedBossesForDifficulty(
                  gameState.difficulty,
                  gameState.defeatedBosses,
                  undefined,
                  gameState.difficulty
                );
              }
              const stats = gameState.lastCompletedLevelStats;
              if (stats) {
                onLevelCompletedRef.current?.({
                  completionId: stats.completionId,
                  difficulty: stats.difficulty,
                  completedLevel: stats.level,
                  score: stats.score,
                  coins: stats.coins,
                  xp: stats.xp,
                  escapedCount: stats.escapedCount,
                  escapeLimit: stats.escapeLimit,
                  livesRemaining: stats.livesRemaining,
                  isBoss: true,
                  rewardPoints: stats.rewardPoints,
                  isAdminTest: gameState.isAdminTest,
                });
              }
            } else {
              swampAudio.playBossHit(px.bossHp ?? 1, px.bossMaxHp ?? 1);
            }
          } else if (px.partialHit) {
            swampAudio.playBossHit(px.ghostHp ?? 1, px.ghostMaxHp ?? 2);
          } else {
            const killKey =
              px.ghostId !== undefined
                ? `ghost:${px.ghostId}`
                : `phoenix:${gameState.caughtCount}`;
            if (ghostTapSoundTracker.claim(gameState.runCounter, killKey)) {
              swampAudio.playGhostTapSound();
            }
            if (!gameState.isAdminTest && px.ghostKind && px.ghostId !== undefined) {
              const catchKey = `${gameState.runCounter}:g:${px.ghostId}`;
              if (!reportedCaughtGhostKeys.has(catchKey)) {
                reportedCaughtGhostKeys.add(catchKey);
                const nextComboMult = getComboMultiplierForStreak(gameState.streak);
                onGameplayEventRef.current?.({
                  type: 'ghost_caught',
                  ghostId: px.ghostId,
                  kind: px.ghostKind,
                  isBoss: false,
                  level: attackLevel,
                  difficulty: gameState.difficulty,
                  comboMultiplier: nextComboMult,
                  comboReachedX5ThisCatch: Boolean(px.comboLeveledUp && nextComboMult >= 5),
                  coinsAwarded: Math.max(0, Math.floor(px.coinsAwarded ?? 0)),
                  isAdminTest: false,
                });
              }
            }
          }
        }
        if (stepEvents.leveledUpTo !== null) {
          swampAudio.playLevelUp();
          const stats = gameState.lastCompletedLevelStats;
          const completedLvl =
            stats && !stats.isBoss ? stats.level : Math.max(1, stepEvents.leveledUpTo - 1);
          if (!isBossLevel(completedLvl)) {
            onLevelCompletedRef.current?.({
              completionId:
                stats?.completionId ??
                `I${gameState.engineInstanceId ?? 0}:R${gameState.runCounter}:L${completedLvl}:${gameState.levelCompletionSeq}`,
              difficulty: stats?.difficulty ?? gameState.difficulty,
              completedLevel: completedLvl,
              score: stats?.score ?? gameState.levelScore,
              coins: stats?.coins ?? gameState.levelEarnedCoins,
              xp: stats?.xp ?? gameState.levelEarnedXp,
              escapedCount: stats?.escapedCount ?? gameState.levelEscapedCount,
              escapeLimit: stats?.escapeLimit ?? getMaxEscapedGhosts(gameState.difficulty),
              livesRemaining: stats?.livesRemaining ?? gameState.lives,
              isBoss: false,
              rewardPoints: 0,
              isAdminTest: gameState.isAdminTest,
            });
          }
        }
      }
      if (stepEvents.endedRound) {
        swampAudio.playRoundEnd();
        if (!gameState.isAdminTest) {
          onBestScoreChangeRef.current(gameState.bestScore);
        }
        notifyRunFinishedOnce();
      }

      syncHud(false);

      let shakeX = 0;
      let shakeY = 0;
      if (gameState.shakeTrauma > 0.005) {
        const shakeMag = gameState.shakeTrauma * gameState.shakeTrauma * 8;
        shakeX = Math.sin(nowSec * 58) * shakeMag;
        shakeY = Math.cos(nowSec * 67) * shakeMag;
      }

      if (shouldRenderFrameForProfile(now - lastRenderTimestamp, activePerfSpec)) {
        lastRenderTimestamp = now;
        bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderer.renderBackground(bgCtx, gameState, nowSec, shakeX, shakeY, activePerfSpec);

        if (hasActiveForegroundVfx(gameState)) {
          fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          renderer.renderForegroundVfx(
            fxCtx,
            gameState,
            nowSec,
            shakeX,
            shakeY,
            VISUAL_EFFECT_INTENSITY_META[effectIntensityRef.current].alphaMultiplier,
            activePerfSpec
          );
          fxCanvasHasContent = true;
        } else if (fxCanvasHasContent) {
          fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          fxCtx.clearRect(0, 0, gameState.width, gameState.height);
          fxCanvasHasContent = false;
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      unmounted = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(idleTimerId);
      resizeObserver.disconnect();
      bgCanvas.removeEventListener('pointerdown', handlePointerDown);
      bgCanvas.removeEventListener('pointermove', handlePointerMove);
      bgCanvas.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('pointerup', handlePointerRelease);
      window.removeEventListener('pointercancel', handlePointerRelease);
      window.removeEventListener('blur', handleResetActivePointers);
      activePointerIds.clear();
      reportedEmergedGhostKeys.clear();
      reportedCaughtGhostKeys.clear();
      ghostTapSoundTracker.clear();
      delete window.__SWAMP_GET_TARGETS__;
      delete window.__SWAMP_SPAWN_CAST__;
      delete window.__SWAMP_SPAWN_MORPH_STAGES__;
      delete window.__SWAMP_SPAWN_CONVERGENCE_DEMO__;
      delete window.__SWAMP_SPAWN_MULTI_RETURN_DEMO__;
      delete window.__SWAMP_SPAWN_APPROACH_DEMO__;
      delete window.__SWAMP_SPAWN_MULTI_CROWD_DEMO__;
      delete window.__SWAMP_SPAWN_BOSS__;
      delete window.__SWAMP_GET_TOP_SURFACE__;
      delete window.__SWAMP_END_ROUND__;
      delete window.__SWAMP_START_LEVEL__;
      delete window.__SWAMP_SPAWN_NEW_CAST__;
      delete window.__SWAMP_SPAWN_KIND__;
      delete window.__SWAMP_SPAWN_TEST_DROPS__;
      delete window.__SWAMP_FORCE_ESCAPE_LIMIT__;
      delete window.__SWAMP_GET_FLOATING_TEXTS__;
      delete window.__SWAMP_GET_STATE_SUMMARY__;
      delete window.__SWAMP_ADVANCE_BOSS_TO_ESCAPE__;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={containerRef}
      data-testid="swamp-arena"
      className="fixed inset-0 w-full h-full overflow-hidden bg-[var(--color-background)]"
    >
      <canvas
        ref={bgCanvasRef}
        tabIndex={0}
        aria-label="Swamp Ghost oyun alanı"
        className="block absolute inset-0 z-0 w-full h-full touch-none select-none outline-none cursor-crosshair"
      />

      <canvas
        ref={fxCanvasRef}
        aria-hidden="true"
        className="block absolute inset-0 z-[15] w-full h-full pointer-events-none select-none"
      />
    </div>
  );
});
