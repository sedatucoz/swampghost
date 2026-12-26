import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Clock,
  Coins,
  Crown,
  Gift,
  Heart,
  HelpCircle,
  Home,
  Map as MapIcon,
  Play,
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
  COMBO_HUD_MASCOT_SPRITE_SRC,
  getComboVisualTierSpec,
} from '../game/comboVisualTiers';
import { computeHudHeartsDisplay } from '../game/crystalAndShopSystem';
import {
  DIFFICULTY_PROFILES,
  type DifficultyId,
} from '../game/difficulty';
import { formatComboMultiplier, getComboVisualTier } from '../game/engine';
import {
  formatHelperLiveCounter,
  getHelperSpritePath,
  groupAndSortOwnedHelpersForPanel,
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
import { SwampButton, SwampIconButton } from './SwampButton';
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
  lowPerformanceMode?: boolean;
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
  worldMapOpen?: boolean;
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

function GameHudInner({
  hud,
  muted,
  effectsEnabled = true,
  lowPerformanceMode = false,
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
  worldMapOpen = false,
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
  onSelectActiveHelper,
}: GameHudProps) {
  const [helperMenuOpen, setHelperMenuOpen] = useState(false);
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
  const comboVisualSpec =
    hud.phase === 'playing' && hud.streak >= 2
      ? getComboVisualTierSpec(hud.streak)
      : getComboVisualTierSpec(0);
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
  const hudHeartsDisplay = computeHudHeartsDisplay(currentRunLives, maxLifeCapacity);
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
            className="w-full max-w-[540px] mx-auto px-1.5 sm:px-3 pt-[max(0.45rem,env(safe-area-inset-top))] flex flex-col gap-1.5"
            aria-label="Oyun bilgileri"
          >
            {/* ROW 1: Top-Left (1. LEVEL Shield -> 2. Countdown Timer -> 3. Max 3 Hearts + +N Overflow), Top-Right (Gold Pouch + Plus, Pause, Sound) */}
            <div className="w-full flex items-center justify-between gap-1 sm:gap-1.5">
              {/* TOP LEFT TO CENTER: LEVEL -> Timer -> Hearts (Max 3 Hearts + Optional +N Overflow) */}
              <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 shrink">
                {/* 1. Stone LVL Shield + 2. Mossy Wooden Countdown Timer Plaque */}
                <div className="relative flex items-center shrink-0">
                  <HudLevelShield level={hud.level} />
                  <div className="swamp-ref-wood-plaque relative flex items-center gap-1 rounded-xl pl-3 pr-2 sm:pl-3.5 sm:pr-2.5 h-[32px] sm:h-[36px] shrink-0">
                    {/* Delicate swamp vine sprout & turquoise firefly accents */}
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 28 10"
                      className="pointer-events-none absolute -top-1.5 left-3 h-2.5 w-7"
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
                      className="pointer-events-none absolute -top-1 right-2 h-1.5 w-1.5 rounded-full bg-[#6BF6EB] shadow-[0_0_6px_#6BF6EB]"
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

                {/* 3. Mossy Twig Nest with STRICTLY max 3 Hearts + optional +N Extra Lives counter */}
                <div
                  data-testid="hud-lives"
                  data-lives-count={hudHeartsDisplay.currentLives}
                  data-max-lives={hudHeartsDisplay.maxLives}
                  data-visible-hearts={hudHeartsDisplay.visibleHeartSlots}
                  data-extra-lives-overflow={hudHeartsDisplay.extraLivesOverflow}
                  data-life-loss-pulse={lifeLossPulseActive ? '1' : '0'}
                  aria-label={
                    hudHeartsDisplay.extraLivesLabel
                      ? `Canlar: ${hudHeartsDisplay.currentLives} / ${hudHeartsDisplay.maxLives} (3 Kalp ${hudHeartsDisplay.extraLivesLabel})`
                      : `Canlar: ${hudHeartsDisplay.currentLives} / ${hudHeartsDisplay.maxLives}`
                  }
                  title={
                    hudHeartsDisplay.extraLivesLabel
                      ? `Mevcut Can: ${hudHeartsDisplay.currentLives} / ${hudHeartsDisplay.maxLives} (3 Kalp ${hudHeartsDisplay.extraLivesLabel})`
                      : `Mevcut Can: ${hudHeartsDisplay.currentLives} / ${hudHeartsDisplay.maxLives}`
                  }
                  className={`${
                    lifeLossPulseActive
                      ? 'swamp-heart-loss-pulse'
                      : hud.lifeGainTick > 0
                      ? 'swamp-coin-pop'
                      : ''
                  } swamp-ref-twig-nest relative h-[32px] sm:h-[36px] px-1.5 sm:px-2.5 rounded-full flex items-center justify-center gap-0.5 sm:gap-1 shrink-0 max-w-full`}
                >
                  <HudMiniMushroom className="absolute -top-2.5 -left-1.5 w-3.5 h-3.5 sm:w-4 sm:h-4 -rotate-12" />
                  <HudMiniMushroom flip className="absolute -top-2.5 -right-1.5 w-3.5 h-3.5 sm:w-4 sm:h-4 rotate-12" />
                  {Array.from({ length: hudHeartsDisplay.visibleHeartSlots }, (_, slotIdx) => {
                    const isFull = slotIdx < hudHeartsDisplay.filledHearts;
                    return (
                      <HudHeartIcon
                        key={slotIdx}
                        full={isFull}
                        className="w-[15px] h-[14px] sm:w-[19px] sm:h-[18px] shrink-0"
                      />
                    );
                  })}
                  {hudHeartsDisplay.extraLivesLabel && (
                    <span
                      data-testid="hud-extra-life-cap"
                      className="ml-0.5 px-1 sm:px-1.5 py-0.5 rounded-full text-[9.5px] sm:text-[10.5px] font-mono-num font-black leading-none whitespace-nowrap shrink-0 bg-[#EF4444]/35 border border-[#FCA5A5]/85 text-[#FFE4E6] drop-shadow-[0_1px_1px_rgba(0,0,0,0.75)]"
                    >
                      {hudHeartsDisplay.extraLivesLabel}
                    </span>
                  )}
                </div>
              </div>

              {/* TOP RIGHT: Gold Pouch + Balance + Green (+), Circular Purple Pause & Sound */}
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 pointer-events-auto">
                <div
                  data-testid="hud-coins"
                  title="Toplam Altın"
                  className="swamp-ref-gold-pill relative h-[32px] sm:h-[36px] pl-1 pr-1 rounded-full flex items-center gap-1 shrink-0"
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
              {/* SECOND ROW LEFT: Original Küçük Hayalet Mascot + Escaped Ghost Counter */}
              <div
                data-testid="hud-missed"
                className="relative flex items-center shrink-0 pl-4 sm:pl-5"
              >
                <img
                  src={COMBO_HUD_MASCOT_SPRITE_SRC}
                  alt=""
                  aria-hidden="true"
                  data-testid="hud-missed-small-ghost"
                  draggable={false}
                  decoding="async"
                  className="pointer-events-none absolute -left-0.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 sm:w-9 sm:h-9 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)] select-none"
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

                {/* Unified Animated Wrapper: Original Küçük Hayalet Mascot (6 Excited Tiers) & 6-Tier Combo Card */}
                <div
                  key={`combo-wrap-${hud.comboMultiplier}-${hud.comboLevelUpActive ? 1 : 0}-${comboMilestoneShakeKey}`}
                  data-testid="hud-combo-synced-wrapper"
                  data-combo-visual-tier={comboVisualSpec.tier}
                  className={`relative origin-bottom-left pt-[22px] sm:pt-[28px] ${comboMotionClass} ${
                    comboMilestoneShakeKey > 0 && activeComboMilestone && COMBO_MILESTONE_META[activeComboMilestone.milestone].shakesComboBadge
                      ? 'swamp-combo-badge-milestone-shake'
                      : ''
                  }`}
                >
                  {/* Expanding Ring Behind Combo Card (Tier 4+: 20+) */}
                  {comboVisualSpec.hasExpandingRing && effectsEnabled && !lowPerformanceMode && (
                    <span
                      aria-hidden="true"
                      data-testid="hud-combo-expand-ring"
                      className={`swamp-combo-expand-ring pointer-events-none absolute inset-x-[-4px] bottom-[-2px] top-[20px] sm:top-[26px] rounded-xl border-2 ${
                        comboVisualSpec.isMaxCelebration
                          ? 'border-[#FFFBEB]/85'
                          : 'border-[#FDE047]/70'
                      }`}
                    />
                  )}

                  {/* Original Küçük Hayalet Mascot (6 Excited Animation Tiers on Combo Panel ONLY; resets to idle on combo break) */}
                  <div
                    data-testid="hud-combo-mascot"
                    data-mascot-tier={comboVisualSpec.tier}
                    className={`pointer-events-none absolute top-0 left-1/2 z-10 w-[34px] h-[34px] sm:w-[42px] sm:h-[42px] ${
                      effectsEnabled ? comboVisualSpec.mascotClass : 'swamp-combo-mascot-idle'
                    }`}
                  >
                    <img
                      src={COMBO_HUD_MASCOT_SPRITE_SRC}
                      alt=""
                      aria-hidden="true"
                      data-testid="hud-combo-small-ghost"
                      draggable={false}
                      decoding="async"
                      className="h-full w-full object-contain select-none"
                      style={{
                        filter:
                          comboVisualSpec.tier >= 6
                            ? 'drop-shadow(0 0 8px rgba(254,240,138,0.95)) drop-shadow(0 2px 4px rgba(0,0,0,0.85))'
                            : comboVisualSpec.tier >= 4
                            ? 'drop-shadow(0 0 6px rgba(250,204,21,0.8)) drop-shadow(0 2px 4px rgba(0,0,0,0.85))'
                            : comboVisualSpec.tier >= 3
                            ? 'drop-shadow(0 0 4px rgba(192,132,252,0.75)) drop-shadow(0 2px 3px rgba(0,0,0,0.85))'
                            : 'drop-shadow(0 2px 3px rgba(0,0,0,0.8))',
                      }}
                    />
                    {/* Brief mascot sparkles for Tier 3+ and golden celebratory sparkles for Tier 5-6 */}
                    {comboVisualSpec.tier >= 3 && effectsEnabled && !lowPerformanceMode && (
                      <>
                        <span
                          aria-hidden="true"
                          className={`swamp-combo-gold-sparkle absolute -top-1 -left-1 h-1.5 w-1.5 rounded-full ${
                            comboVisualSpec.hasGoldenSparkles
                              ? 'bg-[#FEF08A] shadow-[0_0_6px_#FACC15]'
                              : 'bg-[#E9D5FF] shadow-[0_0_5px_#C084FC]'
                          }`}
                        />
                        <span
                          aria-hidden="true"
                          style={{ animationDelay: '280ms' }}
                          className={`swamp-combo-gold-sparkle absolute -top-0.5 -right-1 h-1.5 w-1.5 rounded-full ${
                            comboVisualSpec.hasGoldenSparkles
                              ? 'bg-[#FDE047] shadow-[0_0_6px_#F59E0B]'
                              : 'bg-[#FEF08A] shadow-[0_0_5px_#FDE047]'
                          }`}
                        />
                        {comboVisualSpec.isMaxCelebration && (
                          <span
                            aria-hidden="true"
                            style={{ animationDelay: '140ms' }}
                            className="swamp-combo-gold-sparkle absolute -top-2.5 left-1/2 -translate-x-1/2 h-2 w-2 rounded-full bg-[#FFFBEB] shadow-[0_0_8px_#FDE047]"
                          />
                        )}
                      </>
                    )}
                  </div>

                  <div
                    data-testid="hud-combo"
                    data-combo-tier={comboTier}
                    data-combo-visual-tier={comboVisualSpec.tier}
                    data-combo-mult={hud.comboMultiplier}
                    aria-live="polite"
                    className={`swamp-ref-combo-card ${comboTierClass} ${
                      effectsEnabled ? comboVisualSpec.cardClass : ''
                    } relative overflow-hidden rounded-lg px-1.5 py-1.5 sm:px-2.5 sm:py-1.5 flex items-center gap-1 sm:gap-2`}
                  >
                    {/* Light Sweep Overlay (Tier 2+: 5+) */}
                    {comboVisualSpec.hasLightSweep && effectsEnabled && !lowPerformanceMode && (
                      <span
                        aria-hidden="true"
                        data-testid="hud-combo-light-sweep"
                        className="swamp-combo-sweep-bar pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-transparent via-[#FEF08A]/45 to-transparent"
                      />
                    )}
                    {/* Tiny glowing corner fireflies */}
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute -top-1 -left-0.5 h-1.5 w-1.5 rounded-full ${
                        comboVisualSpec.hasGoldenSparkles
                          ? 'bg-[#FEF08A] shadow-[0_0_6px_#FACC15]'
                          : 'bg-[#9FFFB2] shadow-[0_0_5px_#9FFFB2]'
                      }`}
                    />
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute -top-1 -right-0.5 h-1.5 w-1.5 rounded-full ${
                        comboVisualSpec.hasGoldenSparkles
                          ? 'bg-[#FEF08A] shadow-[0_0_6px_#FACC15]'
                          : 'bg-[#9FFFB2] shadow-[0_0_5px_#9FFFB2]'
                      }`}
                    />
                    <div
                      className={`relative z-10 flex items-baseline gap-0.5 whitespace-nowrap ${
                        effectsEnabled ? comboVisualSpec.textClass : ''
                      }`}
                    >
                      <span
                        data-testid="hud-combo-label"
                        className={`text-[8px] sm:text-[9.5px] font-black tracking-[0.03em] uppercase leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${
                          comboVisualSpec.tier >= 4 || hud.comboMultiplier >= 4
                            ? 'text-[#FEF08A]'
                            : comboVisualSpec.tier >= 2
                            ? 'text-[#FDE68A]'
                            : 'text-[#F4EEFF]'
                        }`}
                      >
                        COMBO
                      </span>
                      <span
                        data-testid="hud-combo-value"
                        className={`font-mono-num text-[10px] sm:text-[12px] font-black leading-none tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${
                          comboVisualSpec.tier >= 5 || hud.comboMultiplier >= 4
                            ? 'text-[#FFF7B2]'
                            : comboVisualSpec.tier >= 2 || hud.comboMultiplier >= 2
                            ? 'text-[#FFE699]'
                            : 'text-[#FFFFFF]'
                        }`}
                      >
                        X{formatComboMultiplier(hud.streak)}
                      </span>
                    </div>

                    <div className="relative z-10 flex flex-col items-end gap-0.5 min-w-[26px] sm:min-w-[36px]">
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
                      const anotherAbilityGuided = Boolean(guidedAbilityId) && !isGuided;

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
                          className={`swamp-ref-ability-slot relative flex h-[38px] w-[38px] min-[400px]:h-[42px] min-[400px]:w-[42px] sm:h-[50px] sm:w-[50px] shrink-0 items-center justify-center rounded-xl p-[2.5px] sm:p-[3px] transition-all duration-200 cursor-pointer select-none ${
                            isTargeting
                              ? 'swamp-ability-guided-pulse z-20 !border-[#4ADE80] ring-2 ring-[#86EFAC]/85 scale-105'
                              : isActive
                              ? '!border-[#FDE047] ring-2 ring-[#FDE047]/70 scale-105'
                              : isGuided
                              ? 'swamp-ability-guided-pulse z-20 !border-[#FEF08A] ring-[3px] ring-[#FDE047]/95 scale-[1.13] shadow-[0_0_24px_rgba(253,224,71,0.95),0_0_40px_rgba(250,204,21,0.55)]'
                              : anotherAbilityGuided
                              ? 'opacity-50 scale-[0.95]'
                              : canTrigger
                              ? 'hover:brightness-110 active:scale-95'
                              : 'opacity-80'
                          }`}
                        >
                          {/* Prominent expanding golden spotlight aura ONLY for the active tutorial item */}
                          {isGuided && (
                            <span
                              aria-hidden="true"
                              data-testid="guided-ability-halo"
                              className="pointer-events-none absolute -inset-2 rounded-2xl border-2 border-[#FEF08A]/90 bg-[#FDE047]/20 animate-ping"
                              style={{ animationDuration: '1.35s' }}
                            />
                          )}

                          {/* Purple crystal glint on top-right corner */}
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -top-1 -right-1 h-2 w-2 sm:h-2.5 sm:w-2.5 rotate-45 rounded-[2px] border border-[#240F38] bg-gradient-to-br from-[#E2B5FF] to-[#8C3CE8] shadow-[0_0_5px_rgba(176,92,255,0.65)]"
                          />

                          {/* Recessed Dark Inner Icon Well */}
                          <div
                            className={`swamp-ref-ability-slot-well relative z-10 flex h-full w-full items-center justify-center rounded-lg overflow-hidden ${
                              isGuided
                                ? 'bg-[radial-gradient(circle_at_50%_45%,rgba(254,240,138,0.42),rgba(42,20,76,0.9)_75%)]'
                                : ''
                            }`}
                          >
                            <ShopItemArt
                              itemId={abilityId}
                              dimmed={!hasStock || capReached}
                              className="h-6 w-6 min-[400px]:h-7 min-[400px]:w-7 sm:h-8 sm:w-8 drop-shadow-[0_1.5px_2px_rgba(0,0,0,0.75)]"
                            />
                          </div>

                          {/* Circular Stock Badge (Bottom-Right, Matching Reference) */}
                          <span
                            className={`pointer-events-none absolute -bottom-1.5 -right-1.5 z-20 flex h-[17px] min-w-[17px] sm:h-[20px] sm:min-w-[20px] items-center justify-center rounded-full border-[1.6px] border-[#1A100A] px-1 font-mono-num text-[9px] sm:text-[10.5px] font-black leading-none shadow-[0_2px_3px_rgba(0,0,0,0.7)] ${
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
                              className="pointer-events-none absolute -top-2.5 left-1/2 z-30 -translate-x-1/2 rounded bg-[#4ADE80] border border-[#143324] px-1 py-0.5 font-mono-num text-[8px] font-black uppercase leading-none text-[#0F291D] whitespace-nowrap shadow"
                            >
                              HEDEF
                            </span>
                          ) : isActive ? (
                            <span className="pointer-events-none absolute -top-2 left-1/2 z-30 -translate-x-1/2 rounded bg-[#FDE047] border border-[#26180E] px-1 font-mono-num text-[9px] font-black leading-tight text-[#26180E] whitespace-nowrap shadow">
                              {activeSec.toFixed(1)}s
                            </span>
                          ) : isGuided ? (
                            <span
                              data-testid="guided-ability-tag"
                              className="pointer-events-none absolute -top-5 left-1/2 z-30 -translate-x-1/2 animate-bounce rounded-md bg-gradient-to-b from-[#FEF08A] to-[#F59E0B] border border-[#26180E] px-1.5 py-0.5 font-mono-num text-[8.5px] font-black uppercase leading-none text-[#26180E] whitespace-nowrap shadow-[0_2px_10px_rgba(253,224,71,0.9)]"
                            >
                              KULLAN ▼
                            </span>
                          ) : onCooldown ? (
                            <span className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-[10px] bg-[#0B1612]/76 font-mono-num text-xs font-black text-[#FDE68A]">
                              {Math.ceil(cooldownSec)}s
                            </span>
                          ) : capReached ? (
                            <span className="pointer-events-none absolute -top-2 left-1/2 z-30 -translate-x-1/2 rounded bg-[#374151] border border-[#111827] px-1 font-mono-num text-[8px] font-extrabold leading-tight text-[#D1D5DB] whitespace-nowrap">
                              LİMİT
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}

              {/* BOTTOM RIGHT: Distinct Helper Companion Slot + Real-Time Live Counter & Helper Switcher */}
              <div
                data-testid="hud-helper-right-slot"
                className="relative flex shrink-0 flex-col items-end justify-end pb-0.5"
              >
                {/* Helper Ghost Switcher Panel: Strictly Owned Only · 2 Stacked Groups (Tap + Timed) · Power Descending */}
                {helperMenuOpen && showHelperCompanion && hud.helperCompanion && (() => {
                  const ownedList: HelperId[] =
                    ownedHelperIds.length > 0
                      ? [...ownedHelperIds]
                      : [hud.helperCompanion.helperId];
                  const groupedHelpers = groupAndSortOwnedHelpersForPanel(
                    ownedList,
                    helperLevels,
                    dragonEvolutionLevel
                  );
                  const renderHelperOptionCard = (hid: HelperId, levelVal: number) => {
                    const selected = hud.helperCompanion?.helperId === hid;
                    return (
                      <button
                        key={hid}
                        type="button"
                        data-testid={`hud-helper-switch-${hid}`}
                        data-helper-level={levelVal}
                        aria-pressed={selected}
                        onClick={() => {
                          if (!selected) {
                            onSelectActiveHelper?.(hid);
                          }
                          setHelperMenuOpen(false);
                        }}
                        title={HELPER_DISPLAY_NAMES[hid]}
                        className={`relative flex items-center gap-1.5 rounded-xl border px-2 py-1.5 text-left transition cursor-pointer ${
                          selected
                            ? 'border-[#FACC15] bg-gradient-to-b from-[#452472] to-[#261242] shadow-[0_0_10px_rgba(250,204,21,0.35)]'
                            : 'border-[#4A3670] bg-[#191230]/90 hover:border-[#5EEAD4]'
                        }`}
                      >
                        <div className="w-8 h-8 shrink-0 flex items-center justify-center">
                          {hid === PHOENIX_HELPER_ID ? (
                            <PhoenixGhostArt className="w-7 h-7" />
                          ) : (
                            <img
                              src={getHelperSpritePath(hid, levelVal)}
                              alt={HELPER_DISPLAY_NAMES[hid]}
                              draggable={false}
                              className="w-7 h-7 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)] select-none"
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] font-extrabold text-[#FFF6D6] truncate leading-tight">
                            {HELPER_SHORT_NAMES[hid]}
                          </div>
                          <div className="text-[8.5px] font-bold text-[#9FC2B6] leading-tight">
                            Sv.{levelVal}
                          </div>
                        </div>
                        {selected && (
                          <span
                            aria-hidden="true"
                            className="shrink-0 flex h-4 w-4 items-center justify-center rounded-full bg-[#FACC15] text-[#281104]"
                          >
                            <Check className="h-2.5 w-2.5 stroke-[3.5]" />
                          </span>
                        )}
                      </button>
                    );
                  };

                  return (
                    <div
                      data-testid="hud-helper-switcher"
                      onClick={(e) => e.stopPropagation()}
                      className="pointer-events-auto absolute bottom-full right-0 mb-7 z-40 w-[264px] max-w-[calc(100vw-24px)] rounded-2xl border-2 border-[#E6B856]/85 bg-gradient-to-b from-[#231644]/97 to-[#120A26]/98 p-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.8)] backdrop-blur-sm"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#4B3476]/70">
                        <div className="min-w-0">
                          <div className="font-display text-[12px] font-black tracking-[0.02em] text-[#FEF08A] truncate">
                            Yardımcı Hayalet Değiştir
                          </div>
                          <div className="text-[9.5px] font-semibold text-[#C4B5FD] truncate">
                            Aktif: {hud.helperCompanion.name}
                          </div>
                        </div>
                        <SwampIconButton
                          variant="close"
                          sizePx={30}
                          data-testid="hud-helper-switcher-close"
                          aria-label="Yardımcı seçimini kapat"
                          onClick={() => setHelperMenuOpen(false)}
                        />
                      </div>

                      <div className="mt-2 max-h-[min(52dvh,290px)] overflow-y-auto pr-0.5 space-y-2.5">
                        {groupedHelpers.tapHelpers.length > 0 && (
                          <section data-testid="hud-helper-group-tap" aria-label="Dokunuş Yardımcıları">
                            <div className="mb-1.5 flex items-center justify-between px-0.5">
                              <span className="font-display text-[9.5px] font-black uppercase tracking-[0.08em] text-[#6EE7B7]">
                                DOKUNUŞ YARDIMCILARI
                              </span>
                              <span className="font-mono-num text-[9px] font-bold text-[#9FC2B6]">
                                {groupedHelpers.tapHelpers.length}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              {groupedHelpers.tapHelpers.map((entry) =>
                                renderHelperOptionCard(entry.helperId, entry.level)
                              )}
                            </div>
                          </section>
                        )}

                        {groupedHelpers.tapHelpers.length > 0 &&
                          groupedHelpers.timedHelpers.length > 0 && (
                            <div
                              aria-hidden="true"
                              className="h-px w-full bg-gradient-to-r from-transparent via-[#6D4CA8]/80 to-transparent"
                            />
                          )}

                        {groupedHelpers.timedHelpers.length > 0 && (
                          <section data-testid="hud-helper-group-timed" aria-label="Süre Yardımcıları">
                            <div className="mb-1.5 flex items-center justify-between px-0.5">
                              <span className="font-display text-[9.5px] font-black uppercase tracking-[0.08em] text-[#FDE047]">
                                SÜRE YARDIMCILARI
                              </span>
                              <span className="font-mono-num text-[9px] font-bold text-[#D6C7F0]">
                                {groupedHelpers.timedHelpers.length}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              {groupedHelpers.timedHelpers.map((entry) =>
                                renderHelperOptionCard(entry.helperId, entry.level)
                              )}
                            </div>
                          </section>
                        )}
                      </div>

                      {hud.helperCompanion.helperId === PHOENIX_HELPER_ID && (
                        <div
                          data-testid="hud-phoenix-quota-popover"
                          className={`mt-2 rounded-lg border px-2 py-1 text-[9px] leading-snug ${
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
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Active Helper Companion + Real-Time Countdown Anchored Directly Above Helper Logo */}
                {showHelperCompanion && hud.helperCompanion && (() => {
                  const helperLiveCounter = formatHelperLiveCounter(hud.helperCompanion);
                  return (
                    <div className="relative flex items-end justify-end">
                      {helperLiveCounter.visible && (
                        <span
                          data-testid="hud-helper-live-counter"
                          data-counter-kind={helperLiveCounter.kind}
                          data-counter-value={helperLiveCounter.value}
                          aria-live="off"
                          className={
                            helperLiveCounter.kind === 'taps'
                              ? 'pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1 z-20 inline-flex min-w-[20px] h-[20px] items-center justify-center rounded-full border-[1.5px] border-[#FACC15]/95 bg-gradient-to-b from-[#33195C]/95 to-[#180C32]/95 px-1.5 font-mono-num text-[11px] font-black leading-none text-[#FEF08A] shadow-[0_3px_10px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,235,175,0.45)] tabular-nums'
                              : 'pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1 z-20 rounded-full border-[1.5px] border-[#FACC15]/90 bg-gradient-to-b from-[#33195C]/95 to-[#180C32]/95 px-2 py-0.5 font-mono-num text-[9.5px] sm:text-[10.5px] font-black leading-tight text-[#FEF08A] whitespace-nowrap shadow-[0_3px_10px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,235,175,0.4)] tabular-nums'
                          }
                        >
                          {helperLiveCounter.text}
                        </span>
                      )}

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
                        aria-label={`${hud.helperCompanion.name} · Yardımcı hayalet değiştirmek için dokun`}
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
                            dimmed={hud.helperCompanion.phoenixQuotaExhausted}
                            attacking={hud.helperCompanion.flashActive}
                          />
                        ) : (
                          <img
                            src={hud.helperCompanion.spritePath}
                            alt={hud.helperCompanion.name}
                            draggable={false}
                            className="w-9 h-9 sm:w-11 sm:h-11 object-contain select-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]"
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
                      </button>
                    </div>
                  );
                })()}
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
          animationsActive={!worldMapOpen && !shopOpen && !progressionOpen && !settingsOpen && !dailyLoginOpen && !tutorialGuideOpen && !parentalGateOpen && !goldOptionsOpen}
          lowPerformanceMode={lowPerformanceMode}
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
        <div
          data-testid="pause-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-title"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#070B18]/78 backdrop-blur-[3px] select-none pointer-events-auto"
        >
          {/* Compact, balanced mobile Pause popup (never stretches fullscreen) */}
          <div
            data-testid="pause-popup-card"
            className="relative w-full max-w-[326px] rounded-[24px] border-[2.5px] border-[#E4B355] bg-gradient-to-b from-[#2F1C50] via-[#22143D] to-[#150C2A] px-4 pt-4 pb-4 shadow-[0_22px_54px_rgba(0,0,0,0.82),0_0_0_2px_rgba(24,12,8,0.92),inset_0_1px_0_rgba(255,232,170,0.38)] swamp-modal-enter"
          >
            {/* Crisp inner gold hairline rim */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[5px] rounded-[18px] border border-[#E4B355]/30"
            />

            {/* Proportional purple-gold diamond corner ornaments */}
            {[
              '-top-[5px] -left-[5px]',
              '-top-[5px] -right-[5px]',
              '-bottom-[5px] -left-[5px]',
              '-bottom-[5px] -right-[5px]',
            ].map((corner, idx) => (
              <span
                key={idx}
                aria-hidden="true"
                className={`pointer-events-none absolute ${corner} z-20 h-3 w-3 rotate-45 rounded-[2px] border border-[#FDE68A] bg-gradient-to-br from-[#F5D0FE] via-[#9333EA] to-[#4C1D95] shadow-[0_0_8px_rgba(192,132,252,0.75)]`}
              />
            ))}

            {/* Top-right compact audio & settings icons */}
            <div className="relative z-20 flex items-center justify-end gap-1.5 -mt-1 mb-1">
              <SwampIconButton
                variant="round"
                sizePx={34}
                data-testid="pause-sound-toggle"
                aria-label={muted ? 'Sesi Aç' : 'Sesi Kapat'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
              >
                {muted ? (
                  <VolumeX className="w-4 h-4 text-[#FCA5A5]" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-4 h-4 text-[#FDE68A]" aria-hidden="true" />
                )}
              </SwampIconButton>
              {onOpenSettings && (
                <SwampIconButton
                  variant="round"
                  sizePx={34}
                  data-testid="pause-open-settings-btn"
                  aria-label="Ayarlar"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenSettings();
                  }}
                >
                  <Settings className="w-4 h-4 text-[#FDE68A]" aria-hidden="true" />
                </SwampIconButton>
              )}
            </div>

            {/* Balanced Purple-Gold Title Header + Difficulty Crest */}
            <div className="relative z-10 flex flex-col items-center text-center">
              <div className="inline-flex items-center justify-center rounded-full border-[1.5px] border-[#F4C45B] bg-gradient-to-b from-[#7B35BF] via-[#5E239E] to-[#3E166E] px-5 py-1.5 shadow-[0_5px_14px_rgba(0,0,0,0.48),inset_0_1.5px_0_rgba(255,232,168,0.45)]">
                <h2
                  id="pause-title"
                  className="font-display text-[15px] sm:text-[16px] font-black uppercase tracking-[0.05em] text-[#FFF7DA] drop-shadow-[0_1.5px_2px_rgba(18,4,36,0.9)] whitespace-nowrap"
                >
                  OYUN DURAKLATILDI
                </h2>
              </div>

              <div
                data-testid="pause-difficulty-badge"
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#E5B55C]/75 bg-[#2A1748]/95 px-3 py-0.5 shadow-sm"
              >
                <Crown
                  className="w-3.5 h-3.5 text-[#FBBF24] fill-[#FBBF24]/30 shrink-0"
                  aria-hidden="true"
                />
                <span className="font-display text-[11.5px] font-black tracking-[0.08em] uppercase text-[#FFF5D2]">
                  {activeDiffProfile.label}
                </span>
              </div>
            </div>

            {/* Compact, Balanced Stats Block */}
            <div className="relative z-10 mt-3 space-y-2">
              <div className="grid grid-cols-2 gap-2 text-center">
                <div
                  data-testid="pause-level-card"
                  className="rounded-xl border border-[#C8964C]/70 bg-gradient-to-b from-[#332250]/95 to-[#211538]/95 px-2.5 py-2 shadow-[inset_0_1px_0_rgba(255,228,162,0.18)]"
                >
                  <div className="flex h-4 items-center justify-center text-[9.5px] font-black uppercase tracking-[0.11em] text-[#D8C4F4]">
                    SEVİYE
                  </div>
                  <div className="mt-1 font-display text-[21px] font-black leading-none text-[#FFF7DC] tabular-nums">
                    {hud.level}
                  </div>
                </div>

                <div
                  data-testid="pause-timer-card"
                  className="rounded-xl border border-[#C8964C]/70 bg-gradient-to-b from-[#332250]/95 to-[#211538]/95 px-2.5 py-2 shadow-[inset_0_1px_0_rgba(255,228,162,0.18)]"
                >
                  <div className="flex h-4 items-center justify-center gap-1 text-[9.5px] font-black uppercase tracking-[0.1em] text-[#D8C4F4]">
                    <Clock className="w-3 h-3 text-[#FDE68A] shrink-0" aria-hidden="true" />
                    <span>KALAN SÜRE</span>
                  </div>
                  <div
                    data-testid="pause-time-remaining"
                    className="mt-1 font-display text-[21px] font-black leading-none text-[#FFF7DC] tabular-nums"
                  >
                    {hud.timeRemaining}s
                  </div>
                </div>
              </div>

              <div
                data-testid="pause-xp-card"
                className="rounded-xl border border-[#C8964C]/70 bg-gradient-to-b from-[#332250]/95 to-[#211538]/95 px-3 py-2 text-center shadow-[inset_0_1px_0_rgba(255,228,162,0.18)]"
              >
                <div className="inline-flex items-center justify-center gap-1 text-[9.5px] font-black uppercase tracking-[0.11em] text-[#E5D5FB]">
                  <Star className="w-3 h-3 text-[#FACC15] fill-[#FACC15] shrink-0" aria-hidden="true" />
                  <span>SEVİYE PUANI</span>
                </div>
                <div className="mt-0.5 font-display text-[18px] font-black leading-tight text-[#FFF7DC] tabular-nums">
                  {hud.isMaxLevel
                    ? 'SON SEVİYE'
                    : `${formatScore(hud.levelXp)} / ${formatScore(hud.levelRequiredXp)}`}
                </div>
              </div>
            </div>

            {/* Uniform-Width Aligned Purple-Gold Action Buttons (Zero Horizontal Stretching) */}
            <div className="relative z-10 mt-3.5 flex flex-col items-center gap-2">
              <SwampButton
                variant="large"
                data-testid="pause-resume-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onResume();
                }}
                className="w-[228px] !min-w-0 !h-[48px]"
                textClassName="!text-[14.5px] !px-4"
              >
                <Play className="w-4 h-4 text-[#FEF08A] fill-[#FEF08A] shrink-0" aria-hidden="true" />
                <span>DEVAM ET</span>
              </SwampButton>

              <SwampButton
                variant="medium"
                data-testid="pause-restart-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                className="w-[228px] !min-w-0 !h-[44px]"
                textClassName="!text-[13.5px] !px-4"
              >
                <RotateCcw className="w-4 h-4 text-[#FDE68A] stroke-[2.5] shrink-0" aria-hidden="true" />
                <span>YENİDEN BAŞLAT</span>
              </SwampButton>

              {onReturnToMap && !hud.isAdminTest && (
                <SwampButton
                  variant="medium"
                  data-testid="pause-return-map-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onReturnToMap();
                  }}
                  className="w-[228px] !min-w-0 !h-[44px]"
                  textClassName="!text-[13.5px] !px-4"
                >
                  <MapIcon className="w-4 h-4 text-[#FDE68A] shrink-0" aria-hidden="true" />
                  <span>HARİTAYA DÖN</span>
                </SwampButton>
              )}

              <SwampButton
                variant="medium"
                data-testid="pause-return-title-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onReturnToTitle();
                }}
                className="w-[228px] !min-w-0 !h-[44px]"
                textClassName="!text-[13.5px] !px-4"
              >
                <Home className="w-4 h-4 text-[#FDE68A] shrink-0" aria-hidden="true" />
                <span>ANA EKRAN</span>
              </SwampButton>

              {canAccessAdmin && onOpenAdminPanel && (
                <button
                  type="button"
                  data-testid="pause-open-admin-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenAdminPanel();
                  }}
                  className="w-[228px] min-h-[36px] rounded-xl border border-[#C8964C]/70 bg-[#2B1942]/92 px-3 py-1.5 text-[11.5px] font-bold text-[#FDE68A] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Admin Test Paneli</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER & COMPLETION MODAL — Compact ornate purple-gold card matching Pause screen design */}
      {hud.phase === 'gameover' && hud.summary && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-3.5 sm:p-4 bg-[#070B18]/78 backdrop-blur-[3px] select-none pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gameover-title"
        >
          <div
            data-testid={isCompletedSummary ? 'game-completed-modal' : 'gameover-modal'}
            className="relative w-full max-w-[346px] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-[24px] border-[2.5px] border-[#E4B355] bg-gradient-to-b from-[#2F1C50] via-[#22143D] to-[#150C2A] px-4 py-4 shadow-[0_22px_54px_rgba(0,0,0,0.82),0_0_0_2px_rgba(24,12,8,0.92),inset_0_1px_0_rgba(255,232,170,0.38)] swamp-modal-enter text-center"
          >
            {/* Crisp inner gold hairline rim (matching Pause modal) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[5px] rounded-[18px] border border-[#E4B355]/30"
            />

            {/* Proportional purple-gold diamond corner ornaments (matching Pause modal) */}
            {[
              '-top-[5px] -left-[5px]',
              '-top-[5px] -right-[5px]',
              '-bottom-[5px] -left-[5px]',
              '-bottom-[5px] -right-[5px]',
            ].map((corner, idx) => (
              <span
                key={idx}
                aria-hidden="true"
                className={`pointer-events-none absolute ${corner} z-20 h-3 w-3 rotate-45 rounded-[2px] border border-[#FDE68A] bg-gradient-to-br from-[#F5D0FE] via-[#9333EA] to-[#4C1D95] shadow-[0_0_8px_rgba(192,132,252,0.75)]`}
              />
            ))}

            {/* Balanced Purple-Gold Pill Header + Difficulty Crown Crest (matching Pause modal) */}
            <div className="relative z-10 flex flex-col items-center text-center">
              {isCompletedSummary && (
                <div className="mb-1.5 inline-flex items-center gap-1 rounded-full border border-[#FDE68A]/80 bg-gradient-to-b from-[#F59E0B] to-[#B45309] px-2.5 py-0.5 font-mono-num text-[9.5px] font-black uppercase tracking-[0.1em] text-[#FFFBEB] shadow-sm">
                  <Crown className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>
                    {hud.summary.levelReached <= MAX_PLAYABLE_RELEASE_LEVEL
                      ? `LEVEL ${MAX_PLAYABLE_RELEASE_LEVEL} TAMAMLANDI`
                      : 'LEVEL 50 TAMAMLANDI'}
                  </span>
                </div>
              )}

              <div className="inline-flex items-center justify-center rounded-full border-[1.5px] border-[#F4C45B] bg-gradient-to-b from-[#7B35BF] via-[#5E239E] to-[#3E166E] px-5 py-1.5 shadow-[0_5px_14px_rgba(0,0,0,0.48),inset_0_1.5px_0_rgba(255,232,168,0.45)]">
                <h2
                  id="gameover-title"
                  className="font-display text-[15px] sm:text-[16px] font-black uppercase tracking-[0.05em] text-[#FFF7DA] drop-shadow-[0_1.5px_2px_rgba(18,4,36,0.9)] whitespace-nowrap"
                >
                  {isCompletedSummary ? 'OYUN TAMAMLANDI!' : 'OYUN BİTTİ'}
                </h2>
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5B55C]/75 bg-[#2A1748]/95 px-2.5 py-0.5 shadow-sm">
                  <Crown
                    className="w-3 h-3 text-[#FBBF24] fill-[#FBBF24]/30 shrink-0"
                    aria-hidden="true"
                  />
                  <span
                    data-testid="summary-difficulty"
                    className="font-display text-[11px] font-black tracking-[0.08em] uppercase text-[#FFF5D2]"
                  >
                    {DIFFICULTY_PROFILES[hud.summary.difficulty].label}
                  </span>
                </div>

                {hud.summary.isNewBest && !hud.summary.isAdminTest && (
                  <span
                    data-testid="summary-new-best"
                    className="inline-flex items-center rounded-lg border border-[#FDE047]/80 bg-[#5B21B6]/80 px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.08em] text-[#FEF08A]"
                  >
                    Yeni En İyi
                  </span>
                )}
              </div>

              <p
                data-testid="summary-reason"
                className={`mt-1.5 text-[11px] font-bold leading-snug ${
                  isCompletedSummary ? 'text-[#FDE68A]' : 'text-[#FCA5A5]'
                }`}
              >
                {isCompletedSummary
                  ? hud.summary.levelReached <= MAX_PLAYABLE_RELEASE_LEVEL
                    ? 'Dev Hayalet Boss Yenildi · İlk 20 Seviye Tamamlandı!'
                    : 'Bataklık Canavarı Yenildi · Tüm 50 Seviye Tamamlandı!'
                  : hud.summary.gameOverReason === 'escaped_limit'
                  ? `Kaçan Hayalet Limiti Doldu (${hud.summary.missedCount} / ${hud.summary.maxEscapedGhosts})`
                  : 'Seviye Süresi Doldu'}
              </p>

              {hud.summary.isAdminTest && (
                <p
                  data-testid="summary-admin-isolation"
                  className="mt-1 rounded-lg border border-[#E5B55C]/60 bg-[#23143D] px-2.5 py-0.5 text-[10px] font-mono-num font-bold text-[#FDE68A]"
                >
                  Admin Test Modu · Oyuncu verileri değiştirilmedi
                </p>
              )}
            </div>

            {/* Compact Score Hero Card (Pause modal purple-gold tile palette) */}
            <div className="relative z-10 mt-2.5 rounded-xl border border-[#C8964C]/75 bg-gradient-to-b from-[#352254]/95 to-[#211538]/95 px-3 py-2 shadow-[inset_0_1px_0_rgba(255,228,162,0.2)]">
              <div className="text-[9.5px] font-black uppercase tracking-[0.14em] text-[#D8C4F4]">
                TOPLAM SKOR
              </div>
              <div
                data-testid="summary-score"
                className="mt-0.5 font-mono-num text-[32px] font-black leading-none text-[#FEF08A] tabular-nums drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]"
              >
                {formatScore(hud.summary.score)}
              </div>
              <div className="mt-1 font-mono-num text-[10.5px] font-bold text-[#CAB7E8]">
                En İyi: {formatScore(hud.summary.bestScore)}
              </div>
            </div>

            {/* Compact 2x2 Stat Breakdown matching Pause modal stat cells */}
            <div className="relative z-10 mt-2 grid grid-cols-2 gap-1.5 font-mono-num">
              <div className="rounded-xl border border-[#C8964C]/65 bg-gradient-to-b from-[#332250]/95 to-[#211538]/95 px-2.5 py-1.5 shadow-[inset_0_1px_0_rgba(255,228,162,0.16)]">
                <div className="text-[9px] font-black uppercase tracking-[0.1em] text-[#D8C4F4]">
                  ULAŞILAN LEVEL
                </div>
                <div
                  data-testid="summary-level"
                  className="mt-0.5 font-display text-[18px] font-black leading-none text-[#FFF7DC] tabular-nums"
                >
                  {hud.summary.levelReached}
                </div>
              </div>

              <div className="rounded-xl border border-[#C8964C]/65 bg-gradient-to-b from-[#332250]/95 to-[#211538]/95 px-2.5 py-1.5 shadow-[inset_0_1px_0_rgba(255,228,162,0.16)]">
                <div className="text-[9px] font-black uppercase tracking-[0.1em] text-[#D8C4F4]">
                  EN YÜKSEK COMBO
                </div>
                <div
                  data-testid="summary-max-combo"
                  className="mt-0.5 font-display text-[18px] font-black leading-none text-[#FDE68A] tabular-nums"
                >
                  {hud.summary.maxCombo > 0
                    ? `${formatComboMultiplier(hud.summary.maxCombo)}x`
                    : '0x'}
                  {hud.summary.maxCombo > 0 && (
                    <span className="ml-1 text-[10.5px] font-bold text-[#CAB7E8]">
                      ({hud.summary.maxCombo})
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-[#C8964C]/65 bg-gradient-to-b from-[#332250]/95 to-[#211538]/95 px-2.5 py-1.5 shadow-[inset_0_1px_0_rgba(255,228,162,0.16)]">
                <div className="text-[9px] font-black uppercase tracking-[0.1em] text-[#D8C4F4]">
                  YAKALANAN
                </div>
                <div
                  data-testid="summary-caught"
                  className="mt-0.5 font-display text-[18px] font-black leading-none text-[#FFF7DC] tabular-nums"
                >
                  {hud.summary.caughtCount}
                </div>
              </div>

              <div className="rounded-xl border border-[#C8964C]/65 bg-gradient-to-b from-[#332250]/95 to-[#211538]/95 px-2.5 py-1.5 shadow-[inset_0_1px_0_rgba(255,228,162,0.16)]">
                <div className="text-[9px] font-black uppercase tracking-[0.1em] text-[#D8C4F4]">
                  KAÇAN HAYALET
                </div>
                <div
                  data-testid="summary-missed"
                  className="mt-0.5 font-display text-[18px] font-black leading-none text-[#FCA5A5] tabular-nums"
                >
                  {hud.summary.missedCount}{' '}
                  <span className="text-[11px] font-bold text-[#CAB7E8]">
                    / {hud.summary.maxEscapedGhosts}
                  </span>
                </div>
              </div>
            </div>

            {/* Compact Reward Strip (XP, Coin & Rare Life) */}
            <div
              className={`relative z-10 mt-1.5 grid ${
                hud.summary.earnedLives > 0 ? 'grid-cols-3' : 'grid-cols-2'
              } gap-1.5 font-mono-num`}
            >
              <div className="rounded-lg border border-[#C8964C]/55 bg-[#24153E]/95 px-2.5 py-1.5 flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider text-[#D8C4F4]">
                  <Sparkles className="w-3 h-3 text-[#FDE68A] shrink-0" aria-hidden="true" />
                  Puan
                </span>
                <span data-testid="summary-xp" className="text-[12.5px] font-black text-[#FFF7DC]">
                  +{formatScore(hud.summary.earnedXp)}
                </span>
              </div>
              <div className="rounded-lg border border-[#C8964C]/55 bg-[#24153E]/95 px-2.5 py-1.5 flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider text-[#D8C4F4]">
                  <Coins className="w-3 h-3 text-[#FACC15] shrink-0" aria-hidden="true" />
                  Coin
                </span>
                <span data-testid="summary-coins" className="text-[12.5px] font-black text-[#FACC15]">
                  +{formatScore(hud.summary.earnedCoins)}
                </span>
              </div>
              {hud.summary.earnedLives > 0 && (
                <div className="rounded-lg border border-[#C8964C]/55 bg-[#24153E]/95 px-2.5 py-1.5 flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider text-[#D8C4F4]">
                    <Heart className="w-3 h-3 text-[#FB7185] fill-[#FB7185] shrink-0" aria-hidden="true" />
                    Can
                  </span>
                  <span data-testid="summary-lives" className="text-[12.5px] font-black text-[#FDA4AF]">
                    +{formatScore(hud.summary.earnedLives)}
                  </span>
                </div>
              )}
            </div>

            {/* Streamlined Compact Online Rank Bar */}
            <div
              data-testid="summary-online-status"
              className="relative z-10 mt-1.5 rounded-lg border border-[#C8964C]/45 bg-[#1D1033]/92 px-2.5 py-1.5 text-left"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[9.5px] font-black uppercase tracking-[0.12em] text-[#FDE68A]">
                  Online Sıralama
                </span>
                {submitFeedback.rank !== null && (
                  <span
                    data-testid="summary-online-rank"
                    className="font-mono-num text-[11px] font-black px-1.5 py-0.5 rounded bg-[#FDE047] text-[#241305]"
                  >
                    #{submitFeedback.rank}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] text-[#E9DDFB] leading-snug">
                {submitFeedback.status === 'submitting'
                  ? 'Skorun doğrulanıyor ve sıralamaya kaydediliyor...'
                  : submitFeedback.message || 'Oyun özeti hazır.'}
              </p>

              {submitFeedback.status === 'guest_local' && (
                <button
                  type="button"
                  onClick={() => void onSignIn()}
                  className="mt-1.5 w-full rounded-lg border border-[#E4B355]/75 bg-[#3B1E66] py-1 px-2.5 text-[11px] font-bold text-[#FFF4CC] hover:brightness-110 cursor-pointer"
                >
                  Google ile Giriş Yap ve Sıralamaya Katıl
                </button>
              )}

              {submitFeedback.status === 'offline_queued' && isOnline && isSignedIn && (
                <button
                  type="button"
                  onClick={() => void onRetryPending()}
                  className="mt-1.5 w-full rounded-lg border border-[#E4B355]/75 bg-[#3B1E66] py-1 px-2.5 text-[11px] font-bold text-[#FFF4CC] hover:brightness-110 cursor-pointer"
                >
                  Skoru Şimdi Gönder
                </button>
              )}
            </div>

            {/* Clean Purple-Gold Action Buttons matching Pause modal */}
            <div className="relative z-10 mt-3 flex flex-col gap-2">
              {!isCompletedSummary && (
                <>
                  {(!hud.summary.reviveUsedInSession && rewardedAdAvailable) ||
                  liveExtraLives > 0 ? (
                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        data-testid="revive-ad-btn"
                        disabled={reviveBusy || hud.summary.reviveUsedInSession || !rewardedAdAvailable}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          void onReviveWithAd();
                        }}
                        className="w-full min-h-[40px] rounded-xl border border-[#F4C45B]/85 bg-gradient-to-b from-[#6C2CB2] to-[#3F1670] px-4 py-1.5 font-display text-[12.5px] font-black uppercase tracking-[0.04em] text-[#FFF7DA] shadow-md flex items-center justify-center gap-1.5 hover:brightness-110 cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <Tv className="w-3.5 h-3.5 text-[#FEF08A] shrink-0" aria-hidden="true" />
                        <span>{reviveBusy ? 'REKLAM YÜKLENİYOR...' : 'REKLAM İZLE +1 CAN'}</span>
                      </button>

                      {liveExtraLives > 0 && (
                        <button
                          type="button"
                          data-testid="revive-life-btn"
                          disabled={reviveBusy}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            void onReviveWithExtraLife();
                          }}
                          className="w-full min-h-[38px] rounded-xl border border-[#E4B355]/75 bg-[#2A184A] px-4 py-1.5 font-display text-[12px] font-black uppercase tracking-[0.04em] text-[#FFF4CC] flex items-center justify-center gap-1.5 hover:brightness-110 cursor-pointer whitespace-nowrap disabled:opacity-50"
                        >
                          <Heart className="w-3.5 h-3.5 text-[#FB7185] fill-[#FB7185] shrink-0" aria-hidden="true" />
                          <span>EKSTRA CAN KULLAN ({formatScore(liveExtraLives)})</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      data-testid="revive-ad-btn"
                      disabled={true}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        void onReviveWithAd();
                      }}
                      className="hidden"
                      aria-hidden="true"
                    >
                      REKLAM İZLE +1 CAN
                    </button>
                  )}

                  {reviveNotice && (
                    <p
                      data-testid="revive-notice"
                      role="alert"
                      className="text-[11px] font-semibold text-[#FDA4AF]"
                    >
                      {reviveNotice}
                    </p>
                  )}
                </>
              )}

              <div
                data-testid="gameover-primary-actions"
                className="grid grid-cols-[minmax(0,0.86fr)_minmax(0,1.42fr)_minmax(0,0.86fr)] gap-1.5 sm:gap-2"
              >
                <SwampButton
                  variant="small"
                  data-testid="gameover-next-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (onReturnToMap) {
                      onReturnToMap();
                    } else {
                      onReturnToTitle();
                    }
                  }}
                  className="w-full !h-[46px] !min-w-0"
                  textClassName="!px-1 !gap-1 !text-[10px] sm:!text-[11.5px] whitespace-nowrap"
                >
                  <PlayIcon />
                  <span>İleri</span>
                </SwampButton>

                <SwampButton
                  variant="small"
                  data-start="true"
                  data-testid="play-again-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onRestart();
                  }}
                  className="w-full !h-[46px] !min-w-0"
                  textClassName="!px-1 !gap-1 !text-[9.5px] sm:!text-[11px] whitespace-nowrap"
                >
                  <RestartIcon />
                  <span>Tekrar Oyna</span>
                </SwampButton>

                <SwampButton
                  variant="small"
                  data-testid="gameover-map-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (onReturnToMap) {
                      onReturnToMap();
                    } else {
                      onReturnToTitle();
                    }
                  }}
                  className="w-full !h-[46px] !min-w-0"
                  textClassName="!px-1 !gap-1 !text-[10px] sm:!text-[11.5px] whitespace-nowrap"
                >
                  <MapIcon className="w-3.5 h-3.5 text-[#FEF08A] shrink-0" aria-hidden="true" />
                  <span>Harita</span>
                </SwampButton>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <SwampButton
                  variant="mini"
                  data-testid="gameover-leaderboard-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenLeaderboard(hud.summary?.difficulty);
                  }}
                  className="w-full !h-[36px]"
                  textClassName="!text-[10.5px]"
                >
                  <Trophy className="w-3 h-3 text-[#FEF08A] shrink-0" aria-hidden="true" />
                  <span>Sıralama</span>
                </SwampButton>

                <SwampButton
                  variant="mini"
                  data-testid="gameover-home-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onReturnToTitle();
                  }}
                  className="w-full !h-[36px]"
                  textClassName="!text-[10.5px]"
                >
                  <Home className="w-3 h-3 text-[#FEF08A] shrink-0" aria-hidden="true" />
                  <span>Ana Ekran</span>
                </SwampButton>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export const GameHud = React.memo(GameHudInner);

