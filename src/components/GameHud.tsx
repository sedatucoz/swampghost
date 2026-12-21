import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Clock,
  Coins,
  Crown,
  Gift,
  Heart,
  HelpCircle,
  Home,
  Map as MapIcon,
  Play,
  Power,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Trophy,
  Tv,
  User as UserIcon,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import {
  ABILITY_DEFINITIONS,
  ABILITY_IDS,
  type AbilityChargesMap,
  type AbilityId,
} from '../game/abilities';
import { swampAudio } from '../game/audio';
import {
  COMBO_MILESTONE_META,
  type ComboMilestoneValue,
  createInitialComboVisualTrackerState,
  evaluateComboVisualTransition,
  getComboEdgeGlowTier,
} from '../game/comboMilestones';
import {
  DIFFICULTY_PROFILES,
  type DifficultyId,
} from '../game/difficulty';
import { formatComboMultiplier, getComboVisualTier } from '../game/engine';
import {
  getHelperSpritePath,
  HELPER_DISPLAY_NAMES,
  HELPER_SHORT_NAMES,
  type HelperId,
  PHOENIX_HELPER_ID,
} from '../game/helperCompanion';
import { MAX_PLAYABLE_RELEASE_LEVEL } from '../game/levels';
import { formatPhoenixQuotaCompact } from '../game/phoenixDailyQuota';
import type { SmartTutorialEntry } from '../game/playerSystems';
import type { HudSnapshot } from '../game/types';
import type {
  PlayerProfileData,
  ScoreSubmitFeedback,
} from '../services/leaderboardService';
import type { ProfileAvatarOption } from '../game/profileAvatar';
import { PhoenixGhostArt } from './PhoenixGhostArt';
import { ShopItemArt } from './ShopItemArt';
import { SwampGhostSprite } from './SwampGhostSprite';
import { SwampNoticeCard } from './SwampNoticeCard';
import { SwampOrnateCard, SwampOrnateModalShell } from './SwampOrnateModalShell';
import { TitleHomeScreen } from './TitleHomeScreen';
import {
  HudCuteSwampGhost,
  HudGoldPouchIcon,
  HudHeartIcon,
  HudHourglassIcon,
  HudLevelShield,
  HudMiniMushroom,
  HudPauseGlyph,
  HudSoundGlyph,
} from './SwampHudOrnaments';
import {
  PauseIcon,
  PlayIcon,
  RestartIcon,
  SoundIcon,
} from './SwampIcons';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  effectsEnabled?: boolean;
  showHelperCompanion?: boolean;
  activeSmartTutorial?: SmartTutorialEntry | null;
  selectedDifficulty: DifficultyId;
  titleSelectedDifficulty?: DifficultyId | null;
  difficultySelectionWarning?: string | null;
  profile: PlayerProfileData;
  isSignedIn: boolean;
  isOnline: boolean;
  pendingCount: number;
  submitFeedback: ScoreSubmitFeedback;
  summaryCommitted: boolean;
  rewardedAdAvailable: boolean;
  reviveBusy: boolean;
  reviveNotice: string | null;
  goldOptionsOpen: boolean;
  shopOpen?: boolean;
  progressionOpen?: boolean;
  progressionBadgeCount?: number;
  ownedChestCount?: number;
  dealsBadgeCount?: number;
  shopBadgeCount?: number;
  playerLevel?: number;
  profileAvatar?: ProfileAvatarOption;
  dailyLoginOpen?: boolean;
  dailyLoginAvailable?: boolean;
  settingsOpen?: boolean;
  tutorialGuideOpen?: boolean;
  parentalGateOpen?: boolean;
  levelCompleteOpen?: boolean;
  levelCompleteCelebrating?: boolean;
  levelGiftModalOpen?: boolean;
  ghostIntroNoticeOpen?: boolean;
  startConfirmOpen?: boolean;
  canAccessAdmin?: boolean;
  abilityCharges?: AbilityChargesMap;
  abilityNotice?: string | null;
  guidedAbilityId?: AbilityId | null;
  guidedAbilityPrompt?: string | null;
  onActivateAbility?: (abilityId: AbilityId) => void;
  onSelectDifficulty: (difficulty: DifficultyId) => void;
  onOpenLeaderboard: (difficulty?: DifficultyId) => void;
  onOpenAvatarCollection?: () => void;
  onOpenProfile: () => void;
  onOpenGoldOptions: () => void;
  crystalBalance?: number;
  onOpenHomeGoldPackages?: () => void;
  onOpenHomeCrystalPackages?: () => void;
  onOpenShop?: () => void;
  onOpenDeals?: () => void;
  onOpenProgression?: () => void;
  onOpenQuests?: () => void;
  onOpenChests?: () => void;
  onOpenDailyLogin?: () => void;
  onOpenSettings?: () => void;
  onOpenTutorialGuide?: () => void;
  onOpenAdminPanel?: () => void;
  onSignIn: () => Promise<void>;
  onRetryPending: () => Promise<void>;
  onReviveWithAd: () => Promise<void>;
  onReviveWithExtraLife: () => Promise<void>;
  onStart: () => void;
  onRestart: () => void;
  onPause: () => void;
  onResume: () => void;
  onReturnToMap?: () => void;
  onReturnToTitle: () => void;
  onToggleMute: () => void;
  onToggleEffectsEnabled?: () => void;
  onDismissNewGhostUnlock?: () => void;
  onDismissSmartTutorial?: () => void;
  ownedHelperIds?: readonly HelperId[];
  helperLevels?: Readonly<Record<string, number>>;
  dragonEvolutionLevel?: number;
  onToggleHelperEnabled?: () => void;
  onSelectActiveHelper?: (helperId: HelperId) => void;
}

function formatScore(value: number): string {
  return Math.max(0, Math.floor(value)).toLocaleString('tr-TR');
}

export function GameHud({
  hud,
  muted,
  effectsEnabled = true,
  showHelperCompanion = true,
  selectedDifficulty,
  titleSelectedDifficulty,
  difficultySelectionWarning = null,
  profile,
  isSignedIn,
  isOnline,
  pendingCount,
  submitFeedback,
  summaryCommitted,
  rewardedAdAvailable,
  reviveBusy,
  reviveNotice,
  goldOptionsOpen,
  shopOpen = false,
  progressionOpen = false,
  progressionBadgeCount = 0,
  ownedChestCount = 0,
  dealsBadgeCount = 0,
  shopBadgeCount = 0,
  playerLevel = 1,
  profileAvatar,
  dailyLoginOpen = false,
  dailyLoginAvailable = false,
  settingsOpen = false,
  tutorialGuideOpen = false,
  parentalGateOpen = false,
  levelCompleteOpen = false,
  levelCompleteCelebrating = false,
  levelGiftModalOpen = false,
  ghostIntroNoticeOpen = false,
  startConfirmOpen = false,
  canAccessAdmin = false,
  abilityCharges,
  abilityNotice = null,
  guidedAbilityId = null,
  guidedAbilityPrompt = null,
  onActivateAbility,
  onSelectDifficulty,
  onOpenLeaderboard,
  onOpenAvatarCollection,
  onOpenProfile,
  onOpenGoldOptions,
  crystalBalance = 0,
  onOpenHomeGoldPackages,
  onOpenHomeCrystalPackages,
  onOpenShop,
  onOpenDeals,
  onOpenProgression,
  onOpenQuests,
  onOpenChests,
  onOpenDailyLogin,
  onOpenSettings,
  onOpenTutorialGuide,
  onOpenAdminPanel,
  onSignIn,
  onRetryPending,
  onReviveWithAd,
  onReviveWithExtraLife,
  onStart,
  onRestart,
  onPause,
  onResume,
  onReturnToMap,
  onReturnToTitle,
  onToggleMute,
  onToggleEffectsEnabled,
  ownedHelperIds = [],
  helperLevels,
  dragonEvolutionLevel = 1,
  onToggleHelperEnabled,
  onSelectActiveHelper,
}: GameHudProps) {
  const [helperMenuOpen, setHelperMenuOpen] = useState(false);
  const [confirmRestartOpen, setConfirmRestartOpen] = useState(false);
  const [lifeLossPulseActive, setLifeLossPulseActive] = useState(false);
  const [centerLifeLossHeartKey, setCenterLifeLossHeartKey] = useState<number | null>(null);
  const prevLifeLossTickRef = useRef<number>(hud.lifeLossTick ?? 0);

  // Combo visual feedback & milestone tracker (5x / 10x / 20x / 30x / 50x)
  const comboTrackerRef = useRef(createInitialComboVisualTrackerState());
  const [comboStartFlashKey, setComboStartFlashKey] = useState<number | null>(null);
  const [activeComboMilestone, setActiveComboMilestone] = useState<{
    readonly milestone: ComboMilestoneValue;
    readonly key: number;
  } | null>(null);
  const [comboMilestoneShakeKey, setComboMilestoneShakeKey] = useState(0);
  const prevComboMultiplierRef = useRef<number>(hud.comboMultiplier);
  const [comboX2ActiveNoticeKey, setComboX2ActiveNoticeKey] = useState<number | null>(null);
  const comboX2TimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (comboX2TimerRef.current !== null) {
        window.clearTimeout(comboX2TimerRef.current);
        comboX2TimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (hud.phase !== 'paused') {
      setConfirmRestartOpen(false);
    }
    if (hud.phase !== 'playing') {
      comboTrackerRef.current = createInitialComboVisualTrackerState();
      setComboStartFlashKey(null);
      setActiveComboMilestone(null);
      if (hud.phase === 'title' || hud.phase === 'gameover') {
        prevComboMultiplierRef.current = 1;
        setComboX2ActiveNoticeKey(null);
        if (comboX2TimerRef.current !== null) {
          window.clearTimeout(comboX2TimerRef.current);
          comboX2TimerRef.current = null;
        }
      }
    }
  }, [hud.phase]);

  // Show a compact, non-blocking "COMBO X2 AKTİF!" badge right above the bottom-left Combo HUD
  // whenever Combo X2 activates (including during tutorial Combo X2 stage).
  useEffect(() => {
    if (hud.phase !== 'playing') {
      return;
    }
    const prevMult = prevComboMultiplierRef.current;
    prevComboMultiplierRef.current = hud.comboMultiplier;

    if (hud.comboMultiplier < 2 || hud.streak === 0) {
      if (comboX2TimerRef.current !== null) {
        window.clearTimeout(comboX2TimerRef.current);
        comboX2TimerRef.current = null;
      }
      setComboX2ActiveNoticeKey(null);
      return;
    }

    if (prevMult < 2 && hud.comboMultiplier >= 2) {
      if (comboX2TimerRef.current !== null) {
        window.clearTimeout(comboX2TimerRef.current);
      }
      const noticeKey = Date.now();
      setComboX2ActiveNoticeKey(noticeKey);
      comboX2TimerRef.current = window.setTimeout(() => {
        comboX2TimerRef.current = null;
        setComboX2ActiveNoticeKey((prev) => (prev === noticeKey ? null : prev));
      }, 3400);
    }
  }, [hud.phase, hud.comboMultiplier, hud.streak, hud.level]);

  useEffect(() => {
    const currentTick = hud.lifeLossTick ?? 0;
    if (currentTick > prevLifeLossTickRef.current) {
      prevLifeLossTickRef.current = currentTick;
      setLifeLossPulseActive(true);
      setCenterLifeLossHeartKey(currentTick);
      const pulseTimer = window.setTimeout(() => {
        setLifeLossPulseActive(false);
      }, 460);
      const centerTimer = window.setTimeout(() => {
        setCenterLifeLossHeartKey((prev) => (prev === currentTick ? null : prev));
      }, 620);
      return () => {
        window.clearTimeout(pulseTimer);
        window.clearTimeout(centerTimer);
      };
    }
    prevLifeLossTickRef.current = currentTick;
  }, [hud.lifeLossTick]);

  useEffect(() => {
    if (hud.phase !== 'playing') return;
    const transition = evaluateComboVisualTransition(comboTrackerRef.current, hud.streak);
    comboTrackerRef.current = transition.nextState;

    const timers: number[] = [];

    if (transition.comboBroken) {
      setActiveComboMilestone(null);
      setComboStartFlashKey(null);
    }

    if (transition.comboStarted) {
      const flashId = Date.now();
      setComboStartFlashKey(flashId);
      timers.push(
        window.setTimeout(() => {
          setComboStartFlashKey((prev) => (prev === flashId ? null : prev));
        }, 430)
      );
    }

    if (transition.triggeredMilestone !== null) {
      const m = transition.triggeredMilestone;
      const meta = COMBO_MILESTONE_META[m];
      const eventKey = Date.now() + m;
      setActiveComboMilestone({ milestone: m, key: eventKey });
      if (meta.shakesComboBadge) {
        setComboMilestoneShakeKey((k) => k + 1);
      }

      // Play existing matching game sound cue (respects mute & sfxVolume)
      if (m === 5) {
        swampAudio.playCollectGold();
      } else if (m === 10) {
        swampAudio.playCollectLife();
      } else if (m === 20) {
        swampAudio.playRevive();
      } else if (m === 30) {
        swampAudio.playLevelUp();
      } else if (m === 50) {
        swampAudio.playBossDefeat();
      }

      timers.push(
        window.setTimeout(() => {
          setActiveComboMilestone((prev) => (prev && prev.key === eventKey ? null : prev));
        }, meta.durationMs)
      );
    }

    return () => {
      for (const id of timers) {
        window.clearTimeout(id);
      }
    };
  }, [hud.phase, hud.streak]);

  const comboEdgeGlowTier = hud.phase === 'playing' ? getComboEdgeGlowTier(hud.streak) : 0;

  const isUrgentTime = hud.phase === 'playing' && !hud.boss && hud.timeRemaining <= 8;
  const isCompletedSummary =
    hud.phase === 'gameover' && hud.summary?.gameOverReason === 'completed';
  const isUrgentEscapes =
    hud.phase === 'playing' &&
    hud.missedCount >= Math.max(1, Math.ceil(hud.maxEscapedGhosts * 0.75));
  const comboTier = getComboVisualTier(hud.streak);
  const activeDiffProfile = DIFFICULTY_PROFILES[hud.difficulty];
  const activeTitleDifficulty =
    titleSelectedDifficulty === undefined ? selectedDifficulty : titleSelectedDifficulty;
  const selectedDiffProfile = activeTitleDifficulty
    ? DIFFICULTY_PROFILES[activeTitleDifficulty]
    : null;
  const includeRunWallet =
    !levelCompleteOpen &&
    (hud.phase === 'playing' ||
      hud.phase === 'paused' ||
      (hud.phase === 'gameover' && !summaryCommitted));
  const liveTotalCoins = profile.totalCoins + (includeRunWallet ? hud.runCoins : 0);
  const liveTotalXp = profile.totalXp + (includeRunWallet ? hud.runXp : 0);
  const liveExtraLives = profile.extraLives + (includeRunWallet ? hud.runLivesCollected : 0);
  const currentRunLives = hud.phase === 'gameover' ? 0 : Math.max(0, hud.lives);
  const maxLifeCapacity = Math.max(3, Math.floor(hud.maxLives || 3));
  const heartSlotsCount = Math.min(5, maxLifeCapacity);
  const extraLifeCapCounter = Math.max(0, maxLifeCapacity - 5);
  const filledHearts = Math.min(heartSlotsCount, currentRunLives);
  const hasActiveExtraLives = currentRunLives > heartSlotsCount;
  const escapedRatio =
    hud.maxEscapedGhosts > 0 ? Math.min(1, hud.missedCount / hud.maxEscapedGhosts) : 0;
  const comboTierClass =
    hud.comboMultiplier >= 4
      ? 'swamp-combo-max'
      : hud.comboMultiplier >= 2
      ? 'swamp-combo-high'
      : '';
  const comboMotionClass = hud.comboBreakActive && hud.streak === 0
    ? 'swamp-combo-break'
    : hud.comboLevelUpActive
    ? 'swamp-combo-levelup'
    : hud.streak > 0
    ? 'swamp-combo-pop'
    : '';

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between">
      {/* ACTIVE PLAYING HUD — Original Clean Minimal Flat-Matte Swamp Interface */}
      {(hud.phase === 'playing' ||
        (hud.phase === 'paused' &&
          (goldOptionsOpen || levelGiftModalOpen || ghostIntroNoticeOpen))) && (
        <>
          {/* ~1-SECOND SPECIAL PRE-ITEM-INTRO TRANSITION EFFECT (5.0s -> 6.0s, non-blocking) */}
          {hud.phase === 'playing' &&
            hud.itemIntroSurgeActive &&
            !levelGiftModalOpen &&
            !ghostIntroNoticeOpen &&
            !levelCompleteCelebrating &&
            !levelCompleteOpen && (
              <div
                data-testid="item-intro-transition-effect"
                aria-hidden="true"
                className="swamp-intro-surge-veil pointer-events-none fixed inset-0 z-10 overflow-hidden"
              >
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_58%,rgba(134,239,172,0.08)_0%,rgba(232,184,75,0.14)_56%,rgba(12,24,19,0.48)_100%)]" />
                <div className="absolute inset-x-0 bottom-0 h-[34%] bg-gradient-to-t from-[#E8B84B]/20 via-[#677F64]/12 to-transparent" />
                <span className="swamp-celebrate-spark-1 absolute bottom-[22%] left-[16%] h-2.5 w-2.5 rounded-full bg-[#FDE68A] shadow-[0_0_12px_#FDE68A]" />
                <span className="swamp-celebrate-spark-2 absolute bottom-[18%] left-[34%] h-2 w-2 rounded-full bg-[#A7F3D0] shadow-[0_0_10px_#A7F3D0]" />
                <span className="swamp-celebrate-spark-3 absolute bottom-[26%] left-[52%] h-2.5 w-2.5 rounded-full bg-[#FEF08A] shadow-[0_0_12px_#FEF08A]" />
                <span className="swamp-celebrate-spark-4 absolute bottom-[20%] left-[68%] h-2 w-2 rounded-full bg-[#86EFAC] shadow-[0_0_10px_#86EFAC]" />
                <span className="swamp-celebrate-spark-5 absolute bottom-[24%] left-[83%] h-2.5 w-2.5 rounded-full bg-[#FDE68A] shadow-[0_0_12px_#FDE68A]" />
              </div>
            )}

          {/* CONTINUOUS SUBTLE RISING COMBO EDGE GLOW (Fades smoothly out when combo breaks, 100% non-blocking) */}
          <div
            data-testid="hud-combo-edge-aura"
            data-edge-tier={comboEdgeGlowTier}
            aria-hidden="true"
            className={`pointer-events-none fixed inset-0 z-10 transition-opacity duration-500 ${
              comboEdgeGlowTier > 0 ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              boxShadow:
                comboEdgeGlowTier >= 3
                  ? 'inset 0 0 42px rgba(250, 204, 21, 0.34), inset 0 0 80px rgba(168, 85, 247, 0.24)'
                  : comboEdgeGlowTier === 2
                  ? 'inset 0 0 32px rgba(45, 212, 191, 0.3), inset 0 0 56px rgba(139, 92, 246, 0.18)'
                  : comboEdgeGlowTier === 1
                  ? 'inset 0 0 22px rgba(94, 234, 212, 0.2)'
                  : 'none',
            }}
          />

          {/* BRIEF COMBO START LIGHT FLASH (Non-blocking) */}
          {comboStartFlashKey !== null && (
            <div
              key={`combo-start-${comboStartFlashKey}`}
              data-testid="hud-combo-start-flash"
              aria-hidden="true"
              className="swamp-combo-start-flash pointer-events-none fixed inset-0 z-10"
              style={{
                background:
                  'radial-gradient(circle at 50% 50%, rgba(153, 246, 228, 0.16) 0%, rgba(45, 212, 191, 0.08) 45%, transparent 78%)',
              }}
            />
          )}

          {/* COMBO MILESTONE EFFECTS: 5x / 10x / 20x / 30x / 50x (Non-blocking, resets on combo break) */}
          {activeComboMilestone && (
            <div
              key={`combo-milestone-${activeComboMilestone.key}`}
              data-testid={`hud-combo-milestone-${activeComboMilestone.milestone}`}
              data-combo-milestone={activeComboMilestone.milestone}
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
            >
              {/* 5x: Small light flash */}
              {activeComboMilestone.milestone === 5 && (
                <div
                  className="swamp-combo-start-flash absolute inset-0"
                  style={{
                    background:
                      'radial-gradient(circle at 50% 50%, rgba(254, 240, 138, 0.22) 0%, rgba(94, 234, 212, 0.12) 48%, transparent 78%)',
                  }}
                />
              )}

              {/* 10x / 30x / 50x: Screen-edge energy wave */}
              {(activeComboMilestone.milestone === 10 ||
                activeComboMilestone.milestone === 30 ||
                activeComboMilestone.milestone === 50) && (
                <div
                  className="swamp-combo-edge-wave absolute inset-0 rounded-[8px]"
                  style={{
                    boxShadow:
                      activeComboMilestone.milestone === 50
                        ? 'inset 0 0 64px rgba(250, 204, 21, 0.62), inset 0 0 110px rgba(192, 132, 252, 0.45), inset 0 0 28px rgba(94, 234, 212, 0.55)'
                        : activeComboMilestone.milestone === 30
                        ? 'inset 0 0 54px rgba(251, 146, 60, 0.52), inset 0 0 92px rgba(168, 85, 247, 0.38)'
                        : 'inset 0 0 42px rgba(45, 212, 191, 0.52), inset 0 0 74px rgba(56, 189, 248, 0.28)',
                  }}
                />
              )}

              {/* 20x / 30x / 50x: Magical particle burst */}
              {(activeComboMilestone.milestone === 20 ||
                activeComboMilestone.milestone === 30 ||
                activeComboMilestone.milestone === 50) && (
                <div className="absolute left-1/2 top-[42%] h-0 w-0">
                  {[
                    { dx: '-72px', dy: '-54px', color: '#5EEAD4' },
                    { dx: '72px', dy: '-54px', color: '#FDE047' },
                    { dx: '-94px', dy: '10px', color: '#C084FC' },
                    { dx: '94px', dy: '10px', color: '#67E8F9' },
                    { dx: '-58px', dy: '58px', color: '#FDE047' },
                    { dx: '58px', dy: '58px', color: '#5EEAD4' },
                    { dx: '0px', dy: '-82px', color: '#FDE68A' },
                    { dx: '0px', dy: '72px', color: '#E879F9' },
                  ].map((p, idx) => (
                    <span
                      key={idx}
                      className="swamp-combo-particle absolute -left-1.5 -top-1.5 h-3 w-3 rounded-full"
                      style={
                        {
                          '--dx': p.dx,
                          '--dy': p.dy,
                          backgroundColor: p.color,
                          boxShadow: `0 0 12px ${p.color}`,
                        } as React.CSSProperties
                      }
                    />
                  ))}
                </div>
              )}

              {/* Subtle floating milestone callout badge (non-blocking, fades smoothly) */}
              <div className="swamp-combo-milestone-banner absolute left-1/2 top-[34%] flex flex-col items-center">
                <div
                  className={`rounded-full border-2 px-4 py-1 font-display font-black uppercase tracking-[0.06em] whitespace-nowrap shadow-[0_8px_24px_rgba(0,0,0,0.62)] ${
                    activeComboMilestone.milestone === 50
                      ? 'border-[#FEF08A] bg-gradient-to-r from-[#7E22CE] via-[#D97706] to-[#7E22CE] text-[18px] sm:text-[22px] text-[#FFFDF0]'
                      : activeComboMilestone.milestone === 30
                      ? 'border-[#FDBA74] bg-gradient-to-r from-[#581C87] via-[#B45309] to-[#581C87] text-[16px] sm:text-[19px] text-[#FEF3C7]'
                      : activeComboMilestone.milestone === 20
                      ? 'border-[#67E8F9] bg-gradient-to-r from-[#1E1B4B]/92 via-[#0F766E]/92 to-[#1E1B4B]/92 text-[15px] sm:text-[17px] text-[#ECFEFF]'
                      : 'border-[#5EEAD4]/85 bg-[#132B34]/90 text-[13px] sm:text-[15px] text-[#CCFBF1]'
                  }`}
                >
                  {COMBO_MILESTONE_META[activeComboMilestone.milestone].label}
                </div>
              </div>
            </div>
          )}

          {/* CENTER SEMI-TRANSPARENT LIFE-LOSS HEART INDICATOR (~0.62s flash + pulse, non-blocking) */}
          {centerLifeLossHeartKey !== null && (
            <div
              key={`center-heart-loss-${centerLifeLossHeartKey}`}
              data-testid="hud-center-life-loss-heart"
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center"
            >
              <div className="swamp-center-heart-loss flex items-center justify-center">
                <svg
                  viewBox="0 0 88 80"
                  className="h-24 w-24 sm:h-28 sm:w-28 drop-shadow-[0_0_26px_rgba(239,68,68,0.82)]"
                >
                  <defs>
                    <radialGradient id="hud-center-loss-heart-grad" cx="42%" cy="35%" r="65%">
                      <stop offset="0%" stopColor="#FCA5A5" stopOpacity="0.92" />
                      <stop offset="48%" stopColor="#EF4444" stopOpacity="0.82" />
                      <stop offset="100%" stopColor="#991B1B" stopOpacity="0.72" />
                    </radialGradient>
                  </defs>
                  <path
                    d="M44 72 C41 69 10 47 10 26 C10 14 20 6 31 6 C38 6 42 10 44 15 C46 10 50 6 57 6 C68 6 78 14 78 26 C78 47 47 69 44 72 Z"
                    fill="url(#hud-center-loss-heart-grad)"
                    stroke="#FECACA"
                    strokeWidth="3.2"
                    strokeLinejoin="round"
                  />
                  {/* Subtle crack accent showing life lost */}
                  <path
                    d="M44 18 L39 32 L48 41 L41 56"
                    fill="none"
                    stroke="#450A0A"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity="0.75"
                  />
                </svg>
              </div>
            </div>
          )}

          {/* TOP HUD BAR — Reference-Matched Cute Dark Swamp Fantasy HUD */}
          <div
            className="w-full max-w-[540px] mx-auto px-2 sm:px-3 pt-[max(0.45rem,env(safe-area-inset-top))] flex flex-col gap-1.5"
            aria-label="Oyun bilgileri"
          >
            {/* ROW 1: Top-Left (LVL Shield + Score | Hourglass Time), Top-Center (3-Heart Mossy Twig Nest), Top-Right (Gold Pouch + Plus, Pause, Sound) */}
            <div className="w-full flex items-center justify-between gap-1 sm:gap-1.5">
              {/* TOP LEFT: Stone LVL Shield + Mossy Wooden Score & Time Plaque */}
              <div className="relative flex items-center min-w-0 shrink">
                <HudLevelShield level={hud.level} />
                <div className="swamp-ref-wood-plaque relative flex items-center gap-1.5 sm:gap-2 rounded-xl pl-3.5 pr-2 sm:pl-4 sm:pr-2.5 h-[32px] sm:h-[36px] min-w-0">
                  {/* Delicate swamp vine sprout & turquoise firefly accents */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 28 10"
                    className="pointer-events-none absolute -top-1.5 left-3.5 h-2.5 w-7"
                  >
                    <path
                      d="M2 8 Q9 2 18 5 Q22 6 26 2"
                      fill="none"
                      stroke="#5DA147"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                    <ellipse cx="11" cy="3.2" rx="2.6" ry="1.3" transform="rotate(-18 11 3.2)" fill="#78C257" />
                    <ellipse cx="21" cy="3.8" rx="2.2" ry="1.1" transform="rotate(15 21 3.8)" fill="#5DA147" />
                  </svg>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-1 right-2.5 h-1.5 w-1.5 rounded-full bg-[#6BF6EB] shadow-[0_0_6px_#6BF6EB]"
                  />
                  <span
                    data-testid="hud-score"
                    className="font-mono-num text-[12px] sm:text-[14px] font-black text-[#FFF3DB] leading-none tabular-nums whitespace-nowrap drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.85)]"
                  >
                    {formatScore(hud.score)}
                  </span>
                  <span
                    className="w-[1.5px] h-4 bg-[#B68C5A]/45 shrink-0"
                    aria-hidden="true"
                  />
                  <div className="flex items-center gap-1 whitespace-nowrap">
                    <HudHourglassIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    <span
                      data-testid="hud-time"
                      className={`font-mono-num text-[12px] sm:text-[14px] font-black leading-none tabular-nums drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.85)] ${
                        isUrgentTime ? 'text-[#FCA5A5]' : 'text-[#FFF3DB]'
                      }`}
                    >
                      {hud.boss && hud.timeRemaining <= 0 ? 'BOSS' : `${hud.timeRemaining}s`}
                    </span>
                  </div>
                </div>
              </div>

              {/* TOP CENTER: Mossy Twig Nest with 3..5 Hearts & Tiny Purple Mushrooms */}
              <div
                key={`hud-life-${hud.lifeGainTick}-${hud.lifeLossTick ?? 0}`}
                data-testid="hud-lives"
                data-lives-count={currentRunLives}
                data-max-lives={maxLifeCapacity}
                data-life-loss-pulse={lifeLossPulseActive ? '1' : '0'}
                aria-label={
                  extraLifeCapCounter > 0
                    ? `Canlar: ${currentRunLives} / ${maxLifeCapacity} (5 Kalp + ${extraLifeCapCounter} Ek Can)`
                    : `Canlar: ${currentRunLives} / ${maxLifeCapacity}`
                }
                title={
                  extraLifeCapCounter > 0
                    ? `Mevcut Can: ${currentRunLives} / ${maxLifeCapacity} (5 Kalp + ${extraLifeCapCounter} Ek Can)`
                    : `Mevcut Can: ${currentRunLives} / ${maxLifeCapacity}`
                }
                className={`${
                  lifeLossPulseActive
                    ? 'swamp-heart-loss-pulse'
                    : hud.lifeGainTick > 0
                    ? 'swamp-coin-pop'
                    : ''
                } swamp-ref-twig-nest relative h-[32px] sm:h-[36px] px-2 sm:px-2.5 rounded-full flex items-center justify-center gap-0.5 sm:gap-1 shrink-0`}
              >
                <HudMiniMushroom className="absolute -top-2.5 -left-1.5 w-4 h-4 -rotate-12" />
                <HudMiniMushroom flip className="absolute -top-2.5 -right-1.5 w-4 h-4 rotate-12" />
                {Array.from({ length: heartSlotsCount }, (_, slotIdx) => {
                  const isFull = slotIdx < filledHearts;
                  return (
                    <HudHeartIcon
                      key={slotIdx}
                      full={isFull}
                      className={
                        heartSlotsCount >= 5
                          ? 'w-3.5 h-3.5 sm:w-4 sm:h-4'
                          : 'w-[17px] h-[16px] sm:w-[20px] sm:h-[19px]'
                      }
                    />
                  );
                })}
                {extraLifeCapCounter > 0 && (
                  <span
                    data-testid="hud-extra-life-cap"
                    className={`ml-0.5 px-1 py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono-num font-black leading-none border ${
                      hasActiveExtraLives
                        ? 'bg-[#EF4444]/35 border-[#FCA5A5]/80 text-[#FFE4E6]'
                        : 'bg-[#2B1B22]/90 border-[#FCA5A5]/45 text-[#FDA4AF]'
                    }`}
                  >
                    +{extraLifeCapCounter}
                  </span>
                )}
              </div>

              {/* TOP RIGHT: Gold Pouch + Balance + Green (+), Circular Purple Pause & Sound */}
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 pointer-events-auto">
                <div
                  key={`hud-coin-${hud.coinGainTick}`}
                  data-testid="hud-coins"
                  title="Toplam Altın"
                  className={`${
                    hud.coinGainTick > 0 ? 'swamp-coin-pop' : ''
                  } swamp-ref-gold-pill relative h-[32px] sm:h-[36px] pl-1 pr-1 rounded-full flex items-center gap-1 shrink-0`}
                >
                  <HudGoldPouchIcon className="w-6 h-6 sm:w-7 sm:h-7 -ml-1.5 -my-1" />
                  <span className="font-mono-num text-[12px] sm:text-[14px] font-black text-[#FFE9A3] leading-none tabular-nums drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.9)]">
                    {formatScore(liveTotalCoins)}
                  </span>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hud-add-coins-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onOpenGoldOptions();
                    }}
                    aria-label="Altın Seçenekleri"
                    title="Altın Seçenekleri"
                    className="swamp-ref-plus-btn w-[20px] h-[20px] sm:w-[22px] sm:h-[22px] rounded-full text-white flex items-center justify-center font-black text-[13px] leading-none cursor-pointer shrink-0 active:scale-95 transition-transform focus-visible:outline-2 focus-visible:outline-[#FFF3DB]"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-pause-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onPause();
                  }}
                  aria-label="Duraklat"
                  title="Duraklat (P)"
                  className="swamp-ref-purple-btn w-[32px] h-[32px] sm:w-[36px] sm:h-[36px] rounded-full flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform focus-visible:outline-2 focus-visible:outline-[#FFF3DB]"
                >
                  <HudPauseGlyph className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleMute();
                  }}
                  aria-label={muted ? 'Sesi Aç' : 'Sesi Kapat'}
                  title={muted ? 'Sesi Aç (M)' : 'Sesi Kapat (M)'}
                  className="swamp-ref-purple-btn w-[32px] h-[32px] sm:w-[36px] sm:h-[36px] rounded-full flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform focus-visible:outline-2 focus-visible:outline-[#FFF3DB]"
                >
                  <HudSoundGlyph muted={muted} className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                </button>

                {canAccessAdmin && onOpenAdminPanel && (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hud-utility-admin-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onOpenAdminPanel();
                    }}
                    aria-label="Admin Test Paneli"
                    title="Admin Test Paneli (Ctrl+Shift+A)"
                    className="swamp-ref-purple-btn w-[30px] h-[30px] sm:w-[34px] sm:h-[34px] rounded-full flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFF3DB]"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#FEF08A]" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* ROW 2: Left (Cute Ghost + Escaped Counter Pill) & Right (Ornate Glowing Turquoise Progress Bar + Next Level) */}
            <div className="w-full flex items-center gap-1.5 sm:gap-2 pointer-events-none">
              {/* SECOND ROW LEFT: Cute Swamp Ghost + Escaped Ghost Counter */}
              <div
                data-testid="hud-missed"
                className="relative flex items-center shrink-0 pl-4 sm:pl-5"
              >
                <HudCuteSwampGhost
                  variant="full"
                  className="absolute left-0 top-1/2 -translate-y-1/2 z-10 w-8 h-9 sm:w-9 sm:h-10"
                />
                <div className="swamp-ref-escaped-pill relative rounded-lg pl-4 pr-2 sm:pl-4.5 sm:pr-2.5 py-1 flex flex-col justify-center gap-0.5 min-w-[78px] sm:min-w-[92px]">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-[#6BF6EB] shadow-[0_0_5px_#6BF6EB]"
                  />
                  <span className="font-mono-num text-[10px] sm:text-[11px] font-extrabold text-[#E8E2F8] whitespace-nowrap leading-none">
                    Kaçan:{' '}
                    <span className={isUrgentEscapes ? 'text-[#FCA5A5]' : 'text-[#FFF4DE]'}>
                      {hud.missedCount}
                    </span>
                    /{hud.maxEscapedGhosts}
                  </span>
                  <div
                    className="w-full h-[4px] rounded-full bg-[#120E1F] overflow-hidden border border-white/10"
                    role="progressbar"
                    aria-label="Kaçan hayalet sayacı"
                    aria-valuenow={hud.missedCount}
                    aria-valuemin={0}
                    aria-valuemax={hud.maxEscapedGhosts}
                  >
                    <div
                      className={`h-full rounded-full transition-[width] duration-200 ${
                        isUrgentEscapes
                          ? 'bg-gradient-to-r from-[#F87171] to-[#EF4444]'
                          : 'bg-gradient-to-r from-[#8B75D6] to-[#B7A6F5]'
                      }`}
                      style={{ width: `${Math.round(escapedRatio * 100)}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* SECOND ROW RIGHT: Ornate Wood/Bronze Glowing Turquoise Progress Bar + Next Level */}
              <div
                data-testid="hud-exp-bar"
                className="swamp-ref-xp-frame relative flex-1 min-w-0 rounded-xl px-1.5 sm:px-2 py-1 flex items-center gap-1.5 sm:gap-2"
              >
                {/* Decorative corner rivets & tiny swamp sparkles */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-1 left-5 h-1.5 w-1.5 rounded-full bg-[#63F6E9] shadow-[0_0_6px_#63F6E9]"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-1 right-6 h-1.5 w-1.5 rounded-full bg-[#63F6E9] shadow-[0_0_6px_#63F6E9]"
                />

                {/* Glowing Turquoise Energy Bar Track */}
                <div
                  className="swamp-ref-xp-trough relative flex-1 min-w-0 h-[20px] sm:h-[22px] rounded-full overflow-hidden flex items-center justify-center"
                  role="progressbar"
                  aria-label="Seviye Puan ilerlemesi"
                  aria-valuenow={hud.isMaxLevel ? hud.levelRequiredXp : hud.levelXp}
                  aria-valuemin={0}
                  aria-valuemax={Math.max(1, hud.levelRequiredXp)}
                >
                  <div
                    data-testid="hud-exp-fill"
                    className="swamp-ref-xp-fill absolute inset-y-0 left-0 rounded-full transition-[width] duration-300 ease-out"
                    style={{
                      width: `${hud.isMaxLevel ? 100 : Math.max(hud.levelXpPercent > 0 ? 4 : 0, hud.levelXpPercent)}%`,
                    }}
                  />
                  {/* Subtle glowing cyan inner sheen */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-1 top-[2px] h-[4px] rounded-full bg-white/25"
                  />
                  {/* Centered Score & Percent Text */}
                  <div className="relative z-10 px-1.5 flex items-center justify-center gap-1 font-mono-num text-[9.5px] sm:text-[11px] font-black leading-none whitespace-nowrap tabular-nums text-[#F8FFFE] drop-shadow-[0_1px_2px_rgba(6,16,24,0.95)]">
                    {hud.isMaxLevel ? (
                      <span data-testid="hud-exp-values">MAX · %100</span>
                    ) : hud.boss ? (
                      <span data-testid="hud-exp-values">BOSS AŞAMASI</span>
                    ) : (
                      <>
                        <span data-testid="hud-exp-values">
                          {formatScore(hud.levelXp)} / {formatScore(hud.levelRequiredXp)} Puan
                        </span>
                        <span aria-hidden="true" className="opacity-80">
                          ·
                        </span>
                        <span data-testid="hud-exp-percent">%{hud.levelXpPercent}</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Next Level Callout */}
                <div
                  data-testid="hud-exp-levels"
                  className="shrink-0 flex items-center gap-0.5 font-mono-num text-[9.5px] sm:text-[11px] font-black tracking-[0.02em] text-[#FFE8B3] whitespace-nowrap leading-none drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.9)] pr-0.5"
                >
                  {hud.isMaxLevel ? (
                    <span>SON SEVİYE</span>
                  ) : (
                    <>
                      <span className="text-[#FFCC66]" aria-hidden="true">
                        →
                      </span>
                      <span>SEVİYE {hud.level + 1}</span>
                    </>
                  )}
                </div>

                {/* Screen-reader & automated test compatibility readouts (non-visual) */}
                <span className="sr-only" data-testid="hud-difficulty-badge">
                  {activeDiffProfile.label}
                </span>
                <span className="sr-only" data-testid="hud-level-progress">
                  {formatScore(hud.levelXp)} / {formatScore(hud.levelRequiredXp)} Puan
                </span>
                <span className="sr-only" data-testid="hud-level-score">
                  {formatScore(hud.levelScore)}
                </span>
                <span className="sr-only" data-testid="hud-target">
                  {formatScore(hud.levelRequiredXp)}
                </span>
                <span className="sr-only" data-testid="hud-remaining">
                  {formatScore(hud.levelXpRemaining)}
                </span>
                <span className="sr-only" data-testid="hud-exp-remaining">
                  {hud.isMaxLevel
                    ? hud.level <= MAX_PLAYABLE_RELEASE_LEVEL
                      ? 'Son seviye — Dev Hayalet’i yenerek ilk 20 seviyeyi tamamla!'
                      : 'Son seviye — Bataklık Canavarı’nı yenerek oyunu tamamla!'
                    : hud.boss
                    ? `Boss'u yenerek Seviye ${hud.level + 1}'e geç!`
                    : `Sonraki seviyeye ${formatScore(hud.levelXpRemaining)} Puan kaldı`}
                </span>
              </div>
            </div>

            {/* Active Admin Test Mode Indicator Strip (ONLY visible in Admin Test Mode) */}
            {hud.isAdminTest && canAccessAdmin && onOpenAdminPanel && (
              <div className="mx-auto pointer-events-auto flex items-center gap-2 rounded-lg bg-[#1A1328]/95 border border-[#F6C844]/80 px-2.5 py-1 text-[10px] sm:text-xs font-mono-num font-bold text-[#FDE68A]">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span data-testid="hud-admin-badge">ADMIN TEST MODU · KAYIT DIŞI</span>
                <button
                  type="button"
                  data-testid="hud-open-admin-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenAdminPanel();
                  }}
                  className="ml-1 rounded bg-[#F6C844] text-[#241509] px-2 py-0.5 text-[10px] font-extrabold cursor-pointer hover:opacity-90"
                >
                  Panel
                </button>
              </div>
            )}

            {/* Compact Boss HP Strip during Boss Encounters */}
            {hud.boss && !hud.boss.defeated && (
              <div className="mx-auto max-w-[calc(100vw-1.25rem)] swamp-ref-xp-frame rounded-xl px-2.5 sm:px-3 py-1.5 flex items-center gap-2 sm:gap-2.5">
                <span
                  data-testid="hud-boss-label"
                  className="font-mono-num text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-[#FFE8B3] whitespace-nowrap"
                >
                  {hud.boss.name}
                </span>
                <div
                  className="w-24 sm:w-44 h-2.5 rounded-full bg-[#19132B] border border-black/60 overflow-hidden shrink-0"
                  role="progressbar"
                  aria-label={`${hud.boss.name} canı`}
                  aria-valuenow={hud.boss.hp}
                  aria-valuemin={0}
                  aria-valuemax={hud.boss.maxHp}
                >
                  <div
                    className="h-full bg-gradient-to-r from-[#EF4444] via-[#F97316] to-[#FACC15] transition-[width] duration-150 ease-out"
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, Math.round((hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100))
                      )}%`,
                    }}
                  />
                </div>
                <span
                  data-testid="hud-boss-hp"
                  className="font-mono-num text-[10px] sm:text-xs font-extrabold text-[#FFF3DB] whitespace-nowrap tabular-nums"
                >
                  {hud.boss.hp}/{hud.boss.maxHp}
                </span>
                {(hud.boss.attackPhase === 'windup' || hud.boss.attackPhase === 'strike') && (
                  <span
                    data-testid="hud-boss-attack-alert"
                    className="rounded bg-[#EF4444] text-white px-1.5 py-0.5 font-mono-num text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap animate-pulse"
                  >
                    SALDIRI!
                  </span>
                )}
              </div>
            )}
          </div>

          {/* BOTTOM HUD BAR — Reference-Matched Bottom-Left Peeking Ghost Combo + Bottom-Center 5 Ornate Ability Slots */}
          <div className="w-full max-w-[540px] mx-auto px-2 sm:px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex flex-col gap-1">
            {/* Optional Non-Blocking Ability Targeting / Guided Prompt Centered Above Bottom Bar */}
            {(abilityNotice ||
              hud.abilities?.netTargetingActive ||
              (guidedAbilityId && guidedAbilityPrompt)) && (
              <div className="w-full flex justify-center pointer-events-none">
                <div
                  role="status"
                  data-testid={
                    abilityNotice
                      ? 'hud-ability-notice'
                      : hud.abilities?.netTargetingActive
                      ? 'hud-net-targeting-prompt'
                      : 'hud-guided-ability-prompt'
                  }
                  className={`max-w-[min(84vw,330px)] rounded-lg border px-2.5 py-0.5 text-center text-[11px] sm:text-[12px] font-bold leading-snug break-words shadow-lg ${
                    hud.abilities?.netTargetingActive && !abilityNotice
                      ? 'bg-[#123326]/95 border-[#4ADE80] text-[#BBF7D0]'
                      : abilityNotice
                      ? 'bg-[#1F1733]/95 border-[#FFE8B3]/80 text-[#FFE8B3]'
                      : 'bg-[#1D2F27]/95 border-[#FDE047] text-[#FEF08A]'
                  }`}
                >
                  {abilityNotice ??
                    (hud.abilities?.netTargetingActive
                      ? 'Sihirli Ağ hazır: Sabitlemek istediğin hayalete dokun!'
                      : guidedAbilityPrompt)}
                </div>
              </div>
            )}

            {/* Main Bottom Row: Left Lockstep Peeking-Ghost Combo, Center-Left Shifted 5 Ability Slots, Bottom-Right Distinct Helper Companion Frame */}
            <div className="relative w-full flex items-end justify-between gap-1 sm:gap-2">
              {/* BOTTOM LEFT: Peeking Swamp Ghost & Combo Card Moving in Exact Lockstep */}
              <div className="relative flex flex-col items-start shrink-0">
                {comboX2ActiveNoticeKey !== null &&
                  hud.phase === 'playing' &&
                  hud.comboMultiplier >= 2 &&
                  !hud.comboBreakActive && (
                    <div
                      key={`combo-x2-active-${comboX2ActiveNoticeKey}`}
                      data-testid="hud-combo-x2-active-notice"
                      role="status"
                      aria-live="polite"
                      className="swamp-modal-enter pointer-events-none absolute bottom-full left-0 mb-1.5 z-20 max-w-[164px] rounded-xl border border-[#FDE68A]/85 bg-gradient-to-b from-[#2A1748]/95 via-[#1C1235]/95 to-[#102527]/95 px-2.5 py-1 shadow-[0_6px_18px_rgba(4,10,14,0.75),0_0_14px_rgba(45,212,191,0.35)]"
                    >
                      <div className="flex items-center gap-1 whitespace-nowrap">
                        <Sparkles
                          className="w-3 h-3 shrink-0 text-[#FDE047]"
                          aria-hidden="true"
                        />
                        <span className="font-display text-[9.5px] sm:text-[10.5px] font-black tracking-[0.04em] uppercase text-[#FEF08A] leading-none">
                          COMBO X2 AKTİF!
                        </span>
                      </div>
                      <p className="mt-0.5 text-[8.5px] sm:text-[9px] font-bold text-[#99F6E4] leading-[1.15] whitespace-nowrap">
                        Kombo sistemi aktif · 2x puan
                      </p>
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -bottom-1.5 left-5 h-2.5 w-2.5 rotate-45 border-r border-b border-[#FDE68A]/80 bg-[#102527]"
                      />
                    </div>
                  )}

                {hud.comboBreakActive && hud.streak === 0 && (
                  <div
                    key={`combo-break-${hud.missedCount}`}
                    data-testid="hud-combo-break"
                    aria-live="polite"
                    className="mb-1 px-1.5 py-0.5 rounded-md bg-[#2A1424]/95 border border-[#FCA5A5]/70 font-mono-num text-[8.5px] font-bold text-[#FCA5A5] whitespace-nowrap"
                  >
                    COMBO KIRILDI · x1
                  </div>
                )}

                {/* Unified Animated Wrapper: Peeking Ghost & Combo Card Share Identical Motion */}
                <div
                  key={`combo-wrap-${hud.comboMultiplier}-${hud.comboLevelUpActive ? 1 : 0}-${comboMilestoneShakeKey}`}
                  data-testid="hud-combo-synced-wrapper"
                  className={`relative pt-[20px] sm:pt-[26px] ${comboMotionClass} ${
                    comboMilestoneShakeKey > 0 && activeComboMilestone && COMBO_MILESTONE_META[activeComboMilestone.milestone].shakesComboBadge
                      ? 'swamp-combo-badge-milestone-shake'
                      : ''
                  }`}
                >
                  <HudCuteSwampGhost
                    variant="peeking"
                    className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 z-10 w-[40px] h-[27px] sm:w-[52px] sm:h-[34px]"
                  />
                  <div
                    data-testid="hud-combo"
                    data-combo-tier={comboTier}
                    data-combo-mult={hud.comboMultiplier}
                    aria-live="polite"
                    className={`swamp-ref-combo-card ${comboTierClass} relative rounded-lg px-1.5 py-1.5 sm:px-2.5 sm:py-1.5 flex items-center gap-1 sm:gap-2`}
                  >
                    {/* Tiny glowing corner fireflies */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-1 -left-0.5 h-1.5 w-1.5 rounded-full bg-[#9FFFB2] shadow-[0_0_5px_#9FFFB2]"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-1 -right-0.5 h-1.5 w-1.5 rounded-full bg-[#9FFFB2] shadow-[0_0_5px_#9FFFB2]"
                    />
                    <div className="flex items-baseline gap-0.5 whitespace-nowrap">
                      <span
                        data-testid="hud-combo-label"
                        className={`text-[8px] sm:text-[9.5px] font-black tracking-[0.03em] uppercase leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${
                          hud.comboMultiplier >= 4 ? 'text-[#FEF08A]' : 'text-[#F4EEFF]'
                        }`}
                      >
                        COMBO
                      </span>
                      <span
                        data-testid="hud-combo-value"
                        className={`font-mono-num text-[10px] sm:text-[12px] font-black leading-none tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${
                          hud.comboMultiplier >= 4
                            ? 'text-[#FFF7B2]'
                            : hud.comboMultiplier >= 2
                            ? 'text-[#FFE699]'
                            : 'text-[#FFFFFF]'
                        }`}
                      >
                        X{formatComboMultiplier(hud.streak)}
                      </span>
                    </div>

                    <div className="flex flex-col items-end gap-0.5 min-w-[26px] sm:min-w-[36px]">
                      <span
                        data-testid="hud-combo-progress"
                        className={`font-mono-num text-[7.5px] sm:text-[9px] font-extrabold leading-none whitespace-nowrap tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${
                          hud.comboMultiplier >= 4 ? 'text-[#FFF8D6]' : 'text-[#E7E0FA]'
                        }`}
                      >
                        {hud.comboNextThreshold !== null
                          ? `${hud.streak}/${hud.comboNextThreshold}`
                          : 'MAX'}
                      </span>

                      <div className="flex items-center gap-[2px] sm:gap-[2.5px]" aria-hidden="true">
                        {Array.from({ length: hud.comboStepSize }).map((_, idx) => {
                          const active = hud.comboMultiplier >= 5 || idx < hud.comboProgressInTier;
                          return (
                            <span
                              key={idx}
                              className={`h-[3.5px] w-[3.5px] sm:h-[4.5px] sm:w-[4.5px] rounded-full transition-colors duration-150 ${
                                active
                                  ? hud.comboMultiplier >= 4
                                    ? 'bg-[#FDE047] shadow-[0_0_5px_#FACC15]'
                                    : 'bg-[#68F7E8] shadow-[0_0_4px_#68F7E8]'
                                  : 'bg-[#6C618E]'
                              }`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* BOTTOM CENTER-LEFT: 5 Evenly-Spaced Ornate Square Ability Slots (Always Shifted Left of Helper Slot) */}
              {(hud.phase === 'playing' ||
                (hud.phase === 'paused' && (levelGiftModalOpen || ghostIntroNoticeOpen))) &&
                onActivateAbility && (
                  <div
                    data-testid="hud-ability-bar"
                    role="toolbar"
                    aria-label="Aktif yetenek çubuğu"
                    className="pointer-events-auto flex-1 flex items-end justify-start pl-0.5 sm:pl-2 gap-1 min-[410px]:gap-1.5 sm:gap-2 pb-0.5"
                  >
                    {ABILITY_IDS.map((abilityId) => {
                      const def = ABILITY_DEFINITIONS[abilityId];
                      const charges = abilityCharges?.[abilityId] ?? 0;
                      const slot = hud.abilities?.slots?.[abilityId];
                      const activeSec = slot?.activeRemaining ?? 0;
                      const cooldownSec = slot?.cooldownRemaining ?? 0;
                      const used = slot?.usesThisLevel ?? 0;
                      const maxUses = slot?.maxUsesPerLevel ?? 1;
                      const capReached = used >= maxUses;
                      const isActive = activeSec > 0.05;
                      const isTargeting =
                        abilityId === 'ability_magic_net' &&
                        Boolean(hud.abilities?.netTargetingActive);
                      const onCooldown = cooldownSec > 0.05;
                      const hasStock = hud.isAdminTest || charges > 0;
                      const canTrigger = hasStock && !isActive && !onCooldown && !capReached;
                      const isGuided = guidedAbilityId === abilityId && canTrigger && !isTargeting;

                      return (
                        <button
                          key={abilityId}
                          type="button"
                          tabIndex={-1}
                          data-testid={`ability-btn-${abilityId}`}
                          data-charges={charges}
                          data-active={isActive ? 'true' : 'false'}
                          data-targeting={isTargeting ? 'true' : 'false'}
                          data-cooldown={Math.ceil(cooldownSec)}
                          data-used={used}
                          data-max-uses={maxUses}
                          data-guided-highlight={isGuided ? 'true' : 'false'}
                          onClick={(e) => {
                            e.stopPropagation();
                            e.currentTarget.blur();
                            onActivateAbility(abilityId);
                          }}
                          title={`${def.name} (${def.durationSec} sn) · Stok: ${charges}`}
                          aria-label={`${def.name}, stok ${charges}`}
                          className={`swamp-ref-ability-slot relative flex h-[38px] w-[38px] min-[400px]:h-[42px] min-[400px]:w-[42px] sm:h-[50px] sm:w-[50px] shrink-0 items-center justify-center rounded-xl p-[2.5px] sm:p-[3px] transition-transform cursor-pointer select-none ${
                            isTargeting
                              ? 'swamp-ability-guided-pulse !border-[#4ADE80] ring-2 ring-[#86EFAC]/85 scale-105'
                              : isActive
                              ? '!border-[#FDE047] ring-2 ring-[#FDE047]/70 scale-105'
                              : isGuided
                              ? 'swamp-ability-guided-pulse !border-[#FDE047]'
                              : canTrigger
                              ? 'hover:brightness-110 active:scale-95'
                              : 'opacity-80'
                          }`}
                        >
                          {/* Purple crystal glint on top-right corner */}
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -top-1 -right-1 h-2 w-2 sm:h-2.5 sm:w-2.5 rotate-45 rounded-[2px] border border-[#240F38] bg-gradient-to-br from-[#E2B5FF] to-[#8C3CE8] shadow-[0_0_5px_rgba(176,92,255,0.65)]"
                          />

                          {/* Recessed Dark Inner Icon Well */}
                          <div className="swamp-ref-ability-slot-well flex h-full w-full items-center justify-center rounded-lg overflow-hidden">
                            <ShopItemArt
                              itemId={abilityId}
                              dimmed={!hasStock || capReached}
                              className="h-6 w-6 min-[400px]:h-7 min-[400px]:w-7 sm:h-8 sm:w-8 drop-shadow-[0_1.5px_2px_rgba(0,0,0,0.75)]"
                            />
                          </div>

                          {/* Circular Stock Badge (Bottom-Right, Matching Reference) */}
                          <span
                            className={`pointer-events-none absolute -bottom-1.5 -right-1.5 flex h-[17px] min-w-[17px] sm:h-[20px] sm:min-w-[20px] items-center justify-center rounded-full border-[1.6px] border-[#1A100A] px-1 font-mono-num text-[9px] sm:text-[10.5px] font-black leading-none shadow-[0_2px_3px_rgba(0,0,0,0.7)] ${
                              hasStock
                                ? 'bg-gradient-to-b from-[#FFCE4B] to-[#E68A1E] text-[#221004]'
                                : 'bg-gradient-to-b from-[#454D61] to-[#282D3B] text-[#E5E7EB]'
                            }`}
                          >
                            {hud.isAdminTest ? '∞' : charges}
                          </span>

                          {/* Active duration, manual targeting tag, guided use cue, or cooldown countdown pill */}
                          {isTargeting ? (
                            <span
                              data-testid="net-targeting-tag"
                              className="pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 rounded bg-[#4ADE80] border border-[#143324] px-1 py-0.5 font-mono-num text-[8px] font-black uppercase leading-none text-[#0F291D] whitespace-nowrap shadow"
                            >
                              HEDEF
                            </span>
                          ) : isActive ? (
                            <span className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 rounded bg-[#FDE047] border border-[#26180E] px-1 font-mono-num text-[9px] font-black leading-tight text-[#26180E] whitespace-nowrap shadow">
                              {activeSec.toFixed(1)}s
                            </span>
                          ) : isGuided ? (
                            <span
                              data-testid="guided-ability-tag"
                              className="pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 rounded bg-[#FDE047] border border-[#26180E] px-1 py-0.5 font-mono-num text-[8px] font-black uppercase leading-none text-[#26180E] whitespace-nowrap shadow"
                            >
                              KULLAN
                            </span>
                          ) : onCooldown ? (
                            <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-[10px] bg-[#0B1612]/76 font-mono-num text-xs font-black text-[#FDE68A]">
                              {Math.ceil(cooldownSec)}s
                            </span>
                          ) : capReached ? (
                            <span className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 rounded bg-[#374151] border border-[#111827] px-1 font-mono-num text-[8px] font-extrabold leading-tight text-[#D1D5DB] whitespace-nowrap">
                              LİMİT
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}

              {/* BOTTOM RIGHT: Reserved Distinct Companion Pedestal Slot (Empty when no helper equipped) */}
              <div
                data-testid="hud-helper-right-slot"
                className="relative flex w-[48px] min-[400px]:w-[52px] sm:w-[60px] shrink-0 flex-col items-end justify-end pb-0.5"
              >
                {/* Non-blocking Helper Control Popover Anchored Above Bottom-Right Frame */}
                {helperMenuOpen && showHelperCompanion && hud.helperCompanion && (
                  <div
                    data-testid="hud-helper-popover"
                    onClick={(e) => e.stopPropagation()}
                    className="pointer-events-auto absolute bottom-full right-0 mb-2 z-40 w-60 rounded-xl border-2 border-[#E6B856]/80 bg-[#140F28]/96 p-2.5 shadow-2xl backdrop-blur-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-extrabold text-[#F8E7B9] truncate">
                          {hud.helperCompanion.name}
                        </div>
                        <div className="text-[9.5px] font-semibold text-[#9FC2B6] leading-tight">
                          {hud.helperCompanion.attackMode === 'timed_real_attack'
                            ? hud.helperCompanion.tagline
                            : `${hud.helperCompanion.validTapCount}/${hud.helperCompanion.effectiveTapInterval} dokunuş · Sv.${hud.helperCompanion.level}`}
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid="hud-helper-toggle-btn"
                        aria-pressed={hud.helperCompanion.enabled}
                        onClick={() => {
                          onToggleHelperEnabled?.();
                        }}
                        className={`shrink-0 inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-black transition cursor-pointer ${
                          hud.helperCompanion.enabled
                            ? 'border-[#34D399]/75 bg-[#0C362C] text-[#A7F3D0]'
                            : 'border-[#64748B]/70 bg-[#1E293B] text-[#CBD5E1]'
                        }`}
                      >
                        <Power className="w-3 h-3" />
                        <span>{hud.helperCompanion.enabled ? 'AÇIK' : 'KAPALI'}</span>
                      </button>
                    </div>

                    {hud.helperCompanion.helperId === PHOENIX_HELPER_ID && (
                      <div
                        data-testid="hud-phoenix-quota-popover"
                        className={`mt-1.5 rounded-lg border px-2 py-1 text-[9.5px] leading-snug ${
                          hud.helperCompanion.phoenixQuotaExhausted
                            ? 'border-[#FCA5A5]/60 bg-[#3B1219]/85 text-[#FECACA]'
                            : 'border-[#FBBF24]/50 bg-[#2A1909]/85 text-[#FDE68A]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-extrabold">
                          <span>Günlük Anka Süresi</span>
                          <span className="font-mono-num">
                            {formatPhoenixQuotaCompact(
                              hud.helperCompanion.phoenixQuotaRemainingSec
                            )}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[8.5px] font-semibold opacity-90">
                          {hud.helperCompanion.phoenixQuotaExhausted
                            ? 'Bugünkü 2 saatlik kullanım doldu. Sahipliğin kalıcıdır; 00:00 (TR) yenilenir.'
                            : 'Sadece aktif oynanışta azalır · 00:00 (TR) yenilenir.'}
                        </div>
                      </div>
                    )}

                    {ownedHelperIds.length > 1 && onSelectActiveHelper && (
                      <div className="mt-2 pt-1.5 border-t border-[#3B2A5A]">
                        <div className="text-[9px] font-bold uppercase tracking-wider text-[#C4B5FD] mb-1">
                          Yardımcı Değiştir (Tek Aktif)
                        </div>
                        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                          {ownedHelperIds.map((hid) => {
                            const selected = hud.helperCompanion?.helperId === hid;
                            return (
                              <button
                                key={hid}
                                type="button"
                                data-testid={`hud-helper-switch-${hid}`}
                                onClick={() => {
                                  onSelectActiveHelper(hid);
                                  setHelperMenuOpen(false);
                                }}
                                title={HELPER_DISPLAY_NAMES[hid]}
                                className={`shrink-0 flex flex-col items-center gap-0.5 rounded-lg border px-1.5 py-1 transition cursor-pointer ${
                                  selected
                                    ? 'border-[#FACC15] bg-[#2D2212]'
                                    : 'border-[#4A3670] bg-[#191230] hover:border-[#5EEAD4]'
                                }`}
                              >
                                <div className="w-7 h-7 flex items-center justify-center">
                                  {hid === PHOENIX_HELPER_ID ? (
                                    <PhoenixGhostArt className="w-7 h-7" />
                                  ) : (
                                    <img
                                      src={getHelperSpritePath(
                                        hid,
                                        helperLevels?.[hid] ??
                                          (hid === 'helper_dragon' ? dragonEvolutionLevel : 1)
                                      )}
                                      alt={HELPER_DISPLAY_NAMES[hid]}
                                      className="w-7 h-7 object-contain"
                                    />
                                  )}
                                </div>
                                <span className="text-[8.5px] font-extrabold text-[#F8E7B9] leading-none">
                                  {HELPER_SHORT_NAMES[hid]}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Active Helper Companion inside its own prominent ornate frame (distinct from the 5 item slots) */}
                {showHelperCompanion && hud.helperCompanion && (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hud-helper-companion"
                    data-helper-id={hud.helperCompanion.helperId}
                    data-helper-level={hud.helperCompanion.level}
                    data-helper-enabled={hud.helperCompanion.enabled ? 'true' : 'false'}
                    data-helper-mode={hud.helperCompanion.attackMode}
                    data-helper-taps={hud.helperCompanion.validTapCount}
                    data-helper-interval={hud.helperCompanion.effectiveTapInterval}
                    data-helper-catches={hud.helperCompanion.autoCatchCount}
                    aria-label={`${hud.helperCompanion.name} (${hud.helperCompanion.enabled ? 'Açık' : 'Kapalı'}) · Kontrol etmek için dokun`}
                    aria-expanded={helperMenuOpen}
                    onClick={(e) => {
                      e.stopPropagation();
                      e.currentTarget.blur();
                      setHelperMenuOpen((prev) => !prev);
                    }}
                    className={`pointer-events-auto relative shrink-0 h-[48px] w-[48px] min-[400px]:h-[52px] min-[400px]:w-[52px] sm:h-[58px] sm:w-[58px] flex items-center justify-center rounded-full border-[2.5px] border-[#FACC15] bg-[radial-gradient(circle_at_50%_36%,#4B247C_0%,#241242_62%,#120B24_100%)] shadow-[0_0_16px_rgba(192,132,252,0.5),0_4px_10px_rgba(0,0,0,0.7),inset_0_2px_4px_rgba(254,240,138,0.4)] transition-transform duration-150 cursor-pointer select-none ${
                      hud.helperCompanion.flashActive
                        ? 'scale-110 ring-2 ring-[#5EEAD4]'
                        : 'hover:scale-105 active:scale-95'
                    }`}
                  >
                    {hud.helperCompanion.helperId === PHOENIX_HELPER_ID ? (
                      <PhoenixGhostArt
                        className="w-10 h-10 sm:w-12 sm:h-12 drop-shadow-lg"
                        dimmed={
                          !hud.helperCompanion.enabled ||
                          hud.helperCompanion.phoenixQuotaExhausted
                        }
                        attacking={hud.helperCompanion.flashActive}
                      />
                    ) : (
                      <img
                        src={hud.helperCompanion.spritePath}
                        alt={hud.helperCompanion.name}
                        draggable={false}
                        className={`w-9 h-9 sm:w-11 sm:h-11 object-contain select-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)] transition-all ${
                          !hud.helperCompanion.enabled ? 'opacity-40 grayscale' : ''
                        }`}
                      />
                    )}

                    {hud.helperCompanion.helperId === PHOENIX_HELPER_ID && (
                      <span
                        data-testid="hud-phoenix-quota"
                        data-quota-remaining={hud.helperCompanion.phoenixQuotaRemainingSec}
                        data-quota-exhausted={
                          hud.helperCompanion.phoenixQuotaExhausted ? 'true' : 'false'
                        }
                        className={`pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 rounded-full border px-1.5 py-[1px] font-mono-num text-[7.5px] font-black leading-none whitespace-nowrap shadow ${
                          hud.helperCompanion.phoenixQuotaExhausted
                            ? 'bg-[#450A0A] border-[#F87171] text-[#FECACA]'
                            : 'bg-[#2E1405]/95 border-[#FBBF24] text-[#FEF08A]'
                        }`}
                      >
                        {formatPhoenixQuotaCompact(
                          hud.helperCompanion.phoenixQuotaRemainingSec
                        )}
                      </span>
                    )}

                    <span
                      data-testid="hud-helper-progress-text"
                      className={`pointer-events-none absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full border px-1.5 py-[1px] font-mono-num text-[7.5px] font-black leading-none whitespace-nowrap shadow ${
                        !hud.helperCompanion.enabled
                          ? 'bg-[#1E293B] border-[#64748B] text-[#CBD5E1]'
                          : hud.helperCompanion.helperId === PHOENIX_HELPER_ID &&
                            hud.helperCompanion.phoenixQuotaExhausted
                          ? 'bg-[#450A0A] border-[#F87171] text-[#FECACA]'
                          : hud.helperCompanion.isLegendary
                          ? 'bg-[#3B1707] border-[#FBBF24] text-[#FDE68A]'
                          : hud.helperCompanion.attackMode === 'timed_real_attack'
                          ? 'bg-[#102636] border-[#38BDF8] text-[#BAE6FD]'
                          : 'bg-[#10222A] border-[#52A894] text-[#D8F3EA]'
                      }`}
                    >
                      {!hud.helperCompanion.enabled
                        ? 'KAPALI'
                        : hud.helperCompanion.helperId === PHOENIX_HELPER_ID &&
                          hud.helperCompanion.phoenixQuotaExhausted
                        ? 'SÜRE DOLDU'
                        : hud.helperCompanion.isContinuousAttack
                        ? 'SÜREKLİ'
                        : hud.helperCompanion.attackMode === 'timed_real_attack'
                        ? `${Math.max(
                            0.1,
                            hud.helperCompanion.autoAttackIntervalSec -
                              hud.helperCompanion.autoAttackTimerSec
                          ).toFixed(1)}s`
                        : `${hud.helperCompanion.validTapCount}/${hud.helperCompanion.effectiveTapInterval}`}
                    </span>

                    {hud.helperCompanion.autoCatchCount > 0 && (
                      <span
                        data-testid="hud-helper-catch-count"
                        className="pointer-events-none absolute -top-0.5 -right-0.5 rounded-full bg-[#F59E0B] border border-[#26180E] px-1 py-[1px] font-mono-num text-[7.5px] font-black leading-none text-[#1C1005] shadow"
                      >
                        +{hud.helperCompanion.autoCatchCount}
                      </span>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* UNIFIED COMPACT BOSS DEFEATED CELEBRATION BANNER */}
          {hud.bossDefeat && !levelCompleteCelebrating && (
            <div
              key={`boss-defeat-${hud.bossDefeat.level}`}
              data-testid="boss-defeated-banner"
              aria-live="polite"
              className="fixed inset-x-0 top-[max(4.6rem,calc(env(safe-area-inset-top)+4.2rem))] z-30 flex items-start justify-center px-2.5 sm:px-5 pointer-events-none"
            >
              <SwampNoticeCard
                animationClassName="swamp-level-banner"
                tone="boss"
                badge={hud.bossDefeat.name}
                title="BOSS YENİLDİ"
                pills={[
                  {
                    label: `+${formatScore(hud.bossDefeat.rewardPoints)} Puan`,
                    testId: 'boss-defeated-reward',
                    variant: 'cream',
                  },
                ]}
                message={
                  hud.bossDefeat.nextLevel !== null
                    ? `Level ${hud.bossDefeat.nextLevel} Başlıyor`
                    : hud.bossDefeat.level <= MAX_PLAYABLE_RELEASE_LEVEL
                    ? `Level ${hud.bossDefeat.level} Tamamlandı · İlk Bölüm Bitti!`
                    : 'Level 50 Tamamlandı · Oyun Bitti!'
                }
              />
            </div>
          )}

        </>
      )}

      {/* TITLE SCREEN OVERLAY */}
      {hud.phase === 'title' && (
        <TitleHomeScreen
          profile={profile}
          crystalBalance={crystalBalance}
          playerLevel={playerLevel}
          profileAvatar={
            profileAvatar ?? {
              id: 'collection:ghost_normal',
              source: 'collection',
              name: 'Normal Hayalet',
              subtitle: 'Seviye 1',
              collectionEntryId: 'ghost_normal',
              ghostKind: 'normal',
              unlocked: true,
              isDefault: true,
            }
          }
          selectedDifficulty={selectedDifficulty}
          activeTitleDifficulty={activeTitleDifficulty}
          difficultySelectionWarning={difficultySelectionWarning}
          muted={muted}
          offline={!isOnline}
          pendingCount={pendingCount}
          canAccessAdmin={canAccessAdmin}
          progressionBadgeCount={progressionBadgeCount}
          ownedChestCount={ownedChestCount}
          dealsBadgeCount={dealsBadgeCount}
          shopBadgeCount={shopBadgeCount}
          dailyLoginAvailable={dailyLoginAvailable}
          onSelectDifficulty={onSelectDifficulty}
          onStart={onStart}
          onOpenAvatarCollection={() => {
            if (onOpenAvatarCollection) {
              onOpenAvatarCollection();
            } else {
              onOpenProgression?.();
            }
          }}
          onOpenProfile={onOpenProfile}
          onOpenLeaderboard={onOpenLeaderboard}
          onOpenGoldOptions={onOpenHomeGoldPackages ?? onOpenGoldOptions}
          onOpenCrystalOptions={onOpenHomeCrystalPackages ?? onOpenHomeGoldPackages ?? onOpenGoldOptions}
          onToggleMute={onToggleMute}
          onOpenSettings={() => onOpenSettings?.()}
          onOpenShop={() => onOpenShop?.()}
          onOpenQuests={() => {
            if (onOpenQuests) {
              onOpenQuests();
            } else {
              onOpenProgression?.();
            }
          }}
          onOpenChests={() => {
            if (onOpenChests) {
              onOpenChests();
            } else {
              onOpenProgression?.();
            }
          }}
          onOpenDeals={() => {
            if (onOpenDeals) {
              onOpenDeals();
            } else {
              onOpenShop?.();
            }
          }}
          onOpenDailyLogin={() => onOpenDailyLogin?.()}
          onOpenTutorialGuide={() => onOpenTutorialGuide?.()}
          onOpenAdminPanel={onOpenAdminPanel}
        />
      )}

      {/* PAUSED MODAL — Reference Swamp Forest Ornate Pause Screen */}
      {hud.phase === 'paused' &&
        !goldOptionsOpen &&
        !levelCompleteOpen &&
        !levelCompleteCelebrating &&
        !levelGiftModalOpen &&
        !ghostIntroNoticeOpen &&
        !shopOpen &&
        !progressionOpen &&
        !dailyLoginOpen &&
        !settingsOpen &&
        !tutorialGuideOpen &&
        !parentalGateOpen &&
        !startConfirmOpen && (
        <div className="pointer-events-auto">
          <SwampOrnateModalShell
            ariaLabelledBy="pause-title"
            testId="pause-modal"
            zIndexClass="z-40"
            maxWidthClass="max-w-[min(94vw,416px)]"
            ribbonTopSpacingClass="pt-12"
            topRightControls={
              <>
                <button
                  type="button"
                  data-testid="pause-sound-toggle"
                  aria-label={muted ? 'Sesi Aç' : 'Sesi Kapat'}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleMute();
                  }}
                  className="w-9 h-9 rounded-full border-2 border-[#e5b55c] bg-gradient-to-b from-[#7a35be] via-[#592194] to-[#3a1368] text-[#fde68a] shadow-[0_3px_10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,232,163,0.42)] flex items-center justify-center cursor-pointer"
                >
                  {muted ? (
                    <VolumeX className="w-4 h-4 text-[#fca5a5]" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-[#fde68a]" aria-hidden="true" />
                  )}
                </button>
                {onOpenSettings && (
                  <button
                    type="button"
                    data-testid="pause-open-settings-btn"
                    aria-label="Ayarlar"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onOpenSettings();
                    }}
                    className="w-9 h-9 rounded-full border-2 border-[#e5b55c] bg-gradient-to-b from-[#7a35be] via-[#592194] to-[#3a1368] text-[#fde68a] shadow-[0_3px_10px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,232,163,0.42)] flex items-center justify-center cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-[#fde68a]" aria-hidden="true" />
                  </button>
                )}
              </>
            }
            ribbonTitle="OYUN DURAKLATILDI"
            belowRibbon={
              <div
                data-testid="pause-difficulty-badge"
                className="relative inline-flex items-center gap-2 px-5 py-1.5 rounded-xl border-[1.5px] border-[#e5b55c] bg-gradient-to-b from-[#45246b] via-[#31194f] to-[#221039] shadow-[0_4px_12px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,228,168,0.28)]"
              >
                <Crown
                  className="w-4 h-4 text-[#fbbf24] fill-[#fbbf24]/30 shrink-0"
                  aria-hidden="true"
                />
                <span className="font-display text-[14px] sm:text-[15px] font-black tracking-[0.1em] uppercase text-[#fff5d2]">
                  {activeDiffProfile.label}
                </span>
              </div>
            }
            bottomFooter={
              <button
                type="button"
                data-testid="pause-return-title-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setConfirmRestartOpen(false);
                  onReturnToTitle();
                }}
                className="inline-flex min-h-[42px] min-w-[170px] items-center justify-center gap-2 rounded-full border-2 border-[#d8a556] bg-gradient-to-b from-[#6930a6] via-[#4c2080] to-[#34135c] px-6 py-1.5 font-display text-[14px] sm:text-[15px] font-black text-[#fff6d6] shadow-[0_5px_14px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,228,168,0.34)] cursor-pointer whitespace-nowrap"
              >
                <Home className="w-4 h-4 text-[#fde68a] shrink-0" aria-hidden="true" />
                <span>Ana Ekran</span>
              </button>
            }
          >
            {/* Row 1: LEVEL & KALAN SÜRE */}
            <div className="grid grid-cols-2 gap-2.5 text-center">
              <SwampOrnateCard testId="pause-level-card" className="px-3 py-2.5">
                <div className="text-[10.5px] font-black uppercase tracking-[0.12em] text-[#d8c4f4]">
                  LEVEL
                </div>
                <div className="mt-0.5 font-display text-[25px] sm:text-[28px] font-black leading-none text-[#fff7dc] tabular-nums">
                  {hud.level}
                </div>
              </SwampOrnateCard>

              <SwampOrnateCard testId="pause-timer-card" className="px-3 py-2.5">
                <div className="inline-flex items-center justify-center gap-1 text-[10.5px] font-black uppercase tracking-[0.1em] text-[#d8c4f4]">
                  <Clock className="w-3.5 h-3.5 text-[#fde68a] shrink-0" aria-hidden="true" />
                  <span>KALAN SÜRE</span>
                </div>
                <div
                  data-testid="pause-time-remaining"
                  className="mt-0.5 font-display text-[25px] sm:text-[28px] font-black leading-none text-[#fff7dc] tabular-nums"
                >
                  {hud.timeRemaining}s
                </div>
              </SwampOrnateCard>
            </div>

            {/* Row 2: SEVİYE PUANI */}
            <SwampOrnateCard testId="pause-xp-card" className="px-3.5 py-2.5 text-center">
              <div className="inline-flex items-center justify-center gap-1.5 text-[10.5px] font-black uppercase tracking-[0.12em] text-[#e5d5fb]">
                <Star className="w-3.5 h-3.5 text-[#facc15] fill-[#facc15] shrink-0" aria-hidden="true" />
                <span>SEVİYE PUANI</span>
              </div>
              <div className="mt-1 font-display text-[22px] sm:text-[25px] font-black leading-tight text-[#fff7dc] tabular-nums">
                {hud.isMaxLevel
                  ? 'SON SEVİYE'
                  : `${formatScore(hud.levelXp)} / ${formatScore(hud.levelRequiredXp)}`}
              </div>
            </SwampOrnateCard>

            {/* Primary Glowing Golden Action: Devam Et */}
            <div className="pt-1 flex flex-col gap-2.5">
              <button
                type="button"
                data-testid="pause-resume-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setConfirmRestartOpen(false);
                  onResume();
                }}
                className="relative w-full min-h-[56px] rounded-2xl border-2 border-[#fde68a] bg-gradient-to-b from-[#fcd34d] via-[#eab308] to-[#b45309] px-5 py-2.5 shadow-[0_0_22px_rgba(250,204,21,0.46),0_6px_16px_rgba(0,0,0,0.52),inset_0_2px_0_rgba(255,253,230,0.78)] flex items-center justify-center gap-3 cursor-pointer"
              >
                <span className="w-9 h-9 rounded-full border-2 border-[#fef08a] bg-gradient-to-b from-[#78350f] to-[#451a03] shadow-[0_0_12px_rgba(253,224,71,0.65)] flex items-center justify-center shrink-0">
                  <Play className="w-4 h-4 text-[#fef08a] fill-[#fef08a] ml-0.5" aria-hidden="true" />
                </span>
                <span className="font-display text-[20px] sm:text-[22px] font-black tracking-wide text-[#fffbe6] drop-shadow-[0_2px_3px_rgba(72,28,2,0.9)]">
                  Devam Et
                </span>
              </button>

              {/* Secondary Ornate Purple Action: Yeniden Başlat (with inline confirmation guard) */}
              {!confirmRestartOpen ? (
                <button
                  type="button"
                  data-testid="pause-restart-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setConfirmRestartOpen(true);
                  }}
                  className="w-full min-h-[48px] rounded-2xl border-2 border-[#d8a556] bg-gradient-to-b from-[#6d2fb0] via-[#511f89] to-[#371360] px-5 py-2.5 font-display text-[16.5px] sm:text-[17.5px] font-black text-[#fff7dc] shadow-[0_5px_14px_rgba(0,0,0,0.5),inset_0_1.5px_0_rgba(255,228,168,0.34)] flex items-center justify-center gap-2.5 cursor-pointer"
                >
                  <RotateCcw className="w-4.5 h-4.5 text-[#fde68a] stroke-[2.6] shrink-0" aria-hidden="true" />
                  <span>Yeniden Başlat</span>
                </button>
              ) : (
                <div
                  data-testid="pause-restart-confirm-box"
                  className="rounded-2xl border-2 border-[#f59e0b]/85 bg-[#2a153d]/96 px-3.5 py-2.5 text-center shadow-[0_6px_16px_rgba(0,0,0,0.5)]"
                >
                  <p className="text-[12px] font-bold text-[#fef3c7] leading-snug">
                    Bölümü baştan başlatmak istediğine emin misin?
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="pause-restart-cancel-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setConfirmRestartOpen(false);
                      }}
                      className="min-h-[38px] rounded-xl border border-[#c8964c]/75 bg-[#3b2357] px-3 py-1.5 text-[12px] font-bold text-[#ede2ff] cursor-pointer"
                    >
                      Vazgeç
                    </button>
                    <button
                      type="button"
                      data-testid="pause-restart-confirm-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setConfirmRestartOpen(false);
                        onRestart();
                      }}
                      className="min-h-[38px] rounded-xl border border-[#fde68a] bg-gradient-to-b from-[#f59e0b] to-[#b45309] px-3 py-1.5 text-[12px] font-black text-[#2c1303] cursor-pointer"
                    >
                      Evet, Başlat
                    </button>
                  </div>
                </div>
              )}

              {/* Secondary Ornate Purple Action: Haritaya Dön */}
              {onReturnToMap && !hud.isAdminTest && (
                <button
                  type="button"
                  data-testid="pause-return-map-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setConfirmRestartOpen(false);
                    onReturnToMap();
                  }}
                  className="w-full min-h-[48px] rounded-2xl border-2 border-[#d8a556] bg-gradient-to-b from-[#6d2fb0] via-[#511f89] to-[#371360] px-5 py-2.5 font-display text-[16.5px] sm:text-[17.5px] font-black text-[#fff7dc] shadow-[0_5px_14px_rgba(0,0,0,0.5),inset_0_1.5px_0_rgba(255,228,168,0.34)] flex items-center justify-center gap-2.5 cursor-pointer"
                >
                  <MapIcon className="w-4.5 h-4.5 text-[#fde68a] shrink-0" aria-hidden="true" />
                  <span>Haritaya Dön</span>
                </button>
              )}

              {canAccessAdmin && onOpenAdminPanel && (
                <button
                  type="button"
                  data-testid="pause-open-admin-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenAdminPanel();
                  }}
                  className="w-full min-h-[38px] rounded-xl border border-[#c8964c]/70 bg-[#2b1942]/92 px-4 py-1.5 text-[12px] font-bold text-[#fde68a] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Admin Test Paneli</span>
                </button>
              )}
            </div>
          </SwampOrnateModalShell>
        </div>
      )}

      {/* GAME OVER & LEVEL 50 COMPLETION MODAL — Minimalist, flat matte, strictly within the Swamp Ghost palette */}
      {hud.phase === 'gameover' && hud.summary && (
        <div
          className="fixed inset-0 flex items-center justify-center p-4 sm:p-5 pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gameover-title"
        >
          <div
            data-testid={isCompletedSummary ? 'game-completed-modal' : 'gameover-modal'}
            className="swamp-panel w-full max-w-[400px] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-2xl px-5 py-5 sm:px-7 sm:py-6 text-center"
          >
            {isCompletedSummary && (
              <div className="mx-auto mb-2 inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-cream)] text-[var(--color-dark)] px-3 py-1 font-mono-num text-[11px] font-extrabold uppercase tracking-[0.14em]">
                <Crown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {hud.summary.levelReached <= MAX_PLAYABLE_RELEASE_LEVEL
                    ? `LEVEL ${MAX_PLAYABLE_RELEASE_LEVEL} TAMAMLANDI`
                    : 'LEVEL 50 TAMAMLANDI'}
                </span>
              </div>
            )}

            <h2
              id="gameover-title"
              className="font-display text-2xl sm:text-3xl font-bold text-[var(--color-light)] tracking-tight"
            >
              {isCompletedSummary ? 'Oyun Tamamlandı!' : 'Oyun Bitti'}
            </h2>

            {/* Selected Difficulty Pill */}
            <div className="mt-2 inline-flex items-center gap-2 rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-3 py-1 font-mono-num text-xs font-bold">
              <span data-testid="summary-difficulty" className="text-[var(--color-light)]">
                {DIFFICULTY_PROFILES[hud.summary.difficulty].label}
              </span>
            </div>

            {/* Clear Game Over / Victory Reason */}
            <p
              data-testid="summary-reason"
              className={`mt-1.5 text-xs font-semibold ${
                isCompletedSummary ? 'text-[var(--color-cream)]' : 'text-[var(--color-accent)]'
              }`}
            >
              {isCompletedSummary
                ? hud.summary.levelReached <= MAX_PLAYABLE_RELEASE_LEVEL
                  ? 'Dev Hayalet Boss Yenildi · İlk 20 Seviye Tamamlandı! Yeni seviyeler çok yakında.'
                  : 'Bataklık Canavarı Yenildi · Tüm 50 Seviye Tamamlandı!'
                : hud.summary.gameOverReason === 'escaped_limit'
                ? `Kaçan Hayalet Limiti Doldu (${hud.summary.missedCount} / ${hud.summary.maxEscapedGhosts})`
                : 'Seviye Süresi Doldu'}
            </p>

            {hud.summary.isAdminTest && (
              <p
                data-testid="summary-admin-isolation"
                className="mt-1.5 rounded-lg bg-[var(--color-background)] border border-[var(--color-cream)]/60 px-2.5 py-1 text-[11px] font-mono-num font-bold text-[var(--color-cream)]"
              >
                Admin Test Modu · Oyuncu verileri değiştirilmedi
              </p>
            )}

            {hud.summary.isNewBest && !hud.summary.isAdminTest && (
              <p
                data-testid="summary-new-best"
                className="mt-1.5 text-[11px] font-bold tracking-[0.18em] uppercase text-[var(--color-cream)]"
              >
                Yeni En İyi Skor
              </p>
            )}

            {/* Hero Metric: Toplam Skor */}
            <div className="mt-3 pb-4 border-b-2 border-[var(--color-swamp)]">
              <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--color-muted)]">
                Toplam Skor
              </div>
              <div
                data-testid="summary-score"
                className="mt-1 font-mono-num text-5xl font-bold leading-none text-[var(--color-cream)]"
              >
                {formatScore(hud.summary.score)}
              </div>
              <div className="mt-1.5 text-xs font-mono-num text-[var(--color-muted)]">
                En İyi: {formatScore(hud.summary.bestScore)}
              </div>
            </div>

            {/* Minimalist 2x2 Stat Breakdown */}
            <div className="grid grid-cols-2 border-b-2 border-[var(--color-swamp)] font-mono-num">
              <div className="py-3 pr-3 border-r-2 border-b-2 border-[var(--color-swamp)]">
                <div className="text-[10px] uppercase tracking-[0.14em] text-[var(--color-muted)]">
                  Ulaşılan Level
                </div>
                <div
                  data-testid="summary-level"
                  className="mt-0.5 text-xl sm:text-2xl font-bold text-[var(--color-light)]"
                >
                  {hud.summary.levelReached}
                </div>
              </div>
              <div className="py-3 pl-3 border-b-2 border-[var(--color-swamp)]">
                <div className="text-[10px] uppercase tracking-[0.14em] text-[var(--color-muted)]">
                  En Yüksek Combo
                </div>
                <div
                  data-testid="summary-max-combo"
                  className="mt-0.5 text-xl sm:text-2xl font-bold text-[var(--color-cream)]"
                >
                  {hud.summary.maxCombo > 0
                    ? `${formatComboMultiplier(hud.summary.maxCombo)}x`
                    : '0x'}
                  {hud.summary.maxCombo > 0 && (
                    <span className="ml-1 text-xs font-medium text-[var(--color-muted)]">
                      ({hud.summary.maxCombo})
                    </span>
                  )}
                </div>
              </div>
              <div className="py-3 pr-3 border-r-2 border-[var(--color-swamp)]">
                <div className="text-[10px] uppercase tracking-[0.14em] text-[var(--color-muted)]">
                  Yakalanan
                </div>
                <div
                  data-testid="summary-caught"
                  className="mt-0.5 text-xl sm:text-2xl font-bold text-[var(--color-light)]"
                >
                  {hud.summary.caughtCount}
                </div>
              </div>
              <div className="py-3 pl-3">
                <div className="text-[10px] uppercase tracking-[0.14em] text-[var(--color-muted)]">
                  Kaçan Hayalet
                </div>
                <div
                  data-testid="summary-missed"
                  className="mt-0.5 text-xl sm:text-2xl font-bold text-[var(--color-accent)]"
                >
                  {hud.summary.missedCount}{' '}
                  <span className="text-xs font-semibold text-[var(--color-muted)]">
                    / {hud.summary.maxEscapedGhosts}
                  </span>
                </div>
              </div>
            </div>

            {/* Independent XP, Coin & Rare Life Rewards Earned (strictly separate from Score) */}
            <div
              className={`mt-3 grid ${
                hud.summary.earnedLives > 0 ? 'grid-cols-3' : 'grid-cols-2'
              } gap-2 font-mono-num`}
            >
              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-2.5 py-2 flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-[var(--color-muted)]">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--color-cream)] shrink-0" aria-hidden="true" />
                  Puan
                </span>
                <span data-testid="summary-xp" className="text-sm font-extrabold text-[var(--color-light)]">
                  +{formatScore(hud.summary.earnedXp)}
                </span>
              </div>
              <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-2.5 py-2 flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-[var(--color-muted)]">
                  <Coins className="w-3.5 h-3.5 text-[#FACC15] shrink-0" aria-hidden="true" />
                  Coin
                </span>
                <span data-testid="summary-coins" className="text-sm font-extrabold text-[#FACC15]">
                  +{formatScore(hud.summary.earnedCoins)}
                </span>
              </div>
              {hud.summary.earnedLives > 0 && (
                <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-2.5 py-2 flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-[var(--color-muted)]">
                    <Heart className="w-3.5 h-3.5 text-[#FB7185] fill-[#FB7185] shrink-0" aria-hidden="true" />
                    Can
                  </span>
                  <span data-testid="summary-lives" className="text-sm font-extrabold text-[#FDA4AF]">
                    +{formatScore(hud.summary.earnedLives)}
                  </span>
                </div>
              )}
            </div>

            {/* Online Leaderboard Status & Rank Readout */}
            <div
              data-testid="summary-online-status"
              className="mt-3 rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-3.5 py-2.5 text-left"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--color-cream)]">
                  Online Sıralama
                </span>
                {submitFeedback.rank !== null && (
                  <span
                    data-testid="summary-online-rank"
                    className="font-mono-num text-xs font-extrabold px-2 py-0.5 rounded bg-[var(--color-cream)] text-[var(--color-dark)]"
                  >
                    #{submitFeedback.rank}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-[var(--color-light)] leading-snug">
                {submitFeedback.status === 'submitting'
                  ? 'Skorun doğrulanıyor ve sıralamaya kaydediliyor...'
                  : submitFeedback.message || 'Oyun özeti hazır.'}
              </p>

              {submitFeedback.status === 'guest_local' && (
                <button
                  type="button"
                  onClick={() => void onSignIn()}
                  className="swamp-btn-secondary mt-2 w-full py-1.5 px-3 rounded-lg text-xs font-bold cursor-pointer"
                >
                  Google ile Giriş Yap ve Sıralamaya Katıl
                </button>
              )}

              {submitFeedback.status === 'offline_queued' && isOnline && isSignedIn && (
                <button
                  type="button"
                  onClick={() => void onRetryPending()}
                  className="swamp-btn-secondary mt-2 w-full py-1.5 px-3 rounded-lg text-xs font-bold cursor-pointer"
                >
                  Skoru Şimdi Gönder
                </button>
              )}
            </div>

            {/* Game Over / Completion Primary Actions */}
            <div className="mt-4 flex flex-col gap-2">
              {!isCompletedSummary && (
                <>
                  <button
                    type="button"
                    data-testid="revive-ad-btn"
                    disabled={reviveBusy || hud.summary.reviveUsedInSession || !rewardedAdAvailable}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      void onReviveWithAd();
                    }}
                    className="swamp-btn-primary w-full min-h-[48px] px-5 py-2.5 rounded-xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <Tv className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{reviveBusy ? 'REKLAM YÜKLENİYOR...' : 'REKLAM İZLE +1 CAN'}</span>
                  </button>

                  {hud.summary.reviveUsedInSession ? (
                    <p
                      data-testid="revive-ad-status"
                      className="text-[11px] font-medium text-[var(--color-muted)]"
                    >
                      Bu oyunda reklam ile devam hakkı zaten kullanıldı.
                    </p>
                  ) : !rewardedAdAvailable ? (
                    <p
                      data-testid="revive-ad-status"
                      className="text-[11px] font-medium text-[var(--color-muted)]"
                    >
                      Ödüllü reklam şu anda bu ortamda aktif değil.
                    </p>
                  ) : null}

                  {reviveNotice && (
                    <p
                      data-testid="revive-notice"
                      role="alert"
                      className="text-xs font-semibold text-[#FDA4AF]"
                    >
                      {reviveNotice}
                    </p>
                  )}

                  {liveExtraLives > 0 && (
                    <button
                      type="button"
                      data-testid="revive-life-btn"
                      disabled={reviveBusy}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        void onReviveWithExtraLife();
                      }}
                      className="swamp-btn-secondary w-full min-h-[46px] px-5 py-2 rounded-xl font-bold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      <Heart className="w-4 h-4 text-[#FB7185] fill-[#FB7185] shrink-0" aria-hidden="true" />
                      <span>EKSTRA CAN KULLAN ({formatScore(liveExtraLives)})</span>
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                data-start="true"
                data-testid="play-again-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                className={`${
                  !isCompletedSummary && !hud.summary.reviveUsedInSession && rewardedAdAvailable
                    ? 'swamp-btn-secondary'
                    : 'swamp-btn-primary'
                } w-full min-h-[48px] px-6 py-2.5 rounded-xl font-bold text-base flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap`}
              >
                <RestartIcon />
                <span>{isCompletedSummary ? 'YENİDEN OYNA' : 'YENİDEN BAŞLA'}</span>
              </button>

              <button
                type="button"
                data-testid="gameover-leaderboard-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenLeaderboard(hud.summary?.difficulty);
                }}
                className="swamp-btn-secondary w-full min-h-[44px] px-5 py-2 rounded-xl font-bold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Trophy className="w-4 h-4 text-[var(--color-cream)]" aria-hidden="true" />
                <span>Sıralamayı Gör</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onReturnToTitle();
                }}
                className="w-full min-h-[40px] px-4 py-1.5 rounded-xl text-sm font-semibold text-[var(--color-cream)] hover:text-[var(--color-light)] transition-colors cursor-pointer whitespace-nowrap"
              >
                Zorluk Değiştir / Ana Ekran
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
