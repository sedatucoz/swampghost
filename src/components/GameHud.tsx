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
import {
  DIFFICULTY_ORDER,
  DIFFICULTY_PROFILES,
  type DifficultyId,
  formatDifficultyMultiplier,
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
import {
  isSeparateTipSuppressedForLevel,
  type SmartTutorialEntry,
} from '../game/playerSystems';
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
  activeSmartTutorial = null,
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
  onDismissNewGhostUnlock,
  onDismissSmartTutorial,
  ownedHelperIds = [],
  helperLevels,
  dragonEvolutionLevel = 1,
  onToggleHelperEnabled,
  onSelectActiveHelper,
}: GameHudProps) {
  const [helperMenuOpen, setHelperMenuOpen] = useState(false);
  const [confirmRestartOpen, setConfirmRestartOpen] = useState(false);
  const [lifeLossPulseActive, setLifeLossPulseActive] = useState(false);
  const prevLifeLossTickRef = useRef<number>(hud.lifeLossTick ?? 0);

  useEffect(() => {
    if (hud.phase !== 'paused') {
      setConfirmRestartOpen(false);
    }
  }, [hud.phase]);

  useEffect(() => {
    const currentTick = hud.lifeLossTick ?? 0;
    if (currentTick > prevLifeLossTickRef.current) {
      prevLifeLossTickRef.current = currentTick;
      setLifeLossPulseActive(true);
      const timer = window.setTimeout(() => {
        setLifeLossPulseActive(false);
      }, 460);
      return () => window.clearTimeout(timer);
    }
    prevLifeLossTickRef.current = currentTick;
  }, [hud.lifeLossTick]);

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
        (hud.phase === 'paused' && (goldOptionsOpen || levelGiftModalOpen))) && (
        <>
          {/* ~1-SECOND SPECIAL PRE-ITEM-INTRO TRANSITION EFFECT (5.0s -> 6.0s, non-blocking) */}
          {hud.phase === 'playing' &&
            hud.itemIntroSurgeActive &&
            !levelGiftModalOpen &&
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

          {/* TOP HUD BAR */}
          <div
            className="w-full max-w-[1440px] mx-auto px-2.5 sm:px-5 pt-[max(0.5rem,env(safe-area-inset-top))] flex flex-col gap-1.5"
            aria-label="Oyun bilgileri"
          >
            <div className="w-full flex items-start justify-between gap-2">
              {/* TOP LEFT: Compact Level, Score, Time & Target Readout */}
              <div className="flex flex-col items-start gap-1 min-w-0">
                <div className="swamp-hud-box rounded-xl px-2.5 py-1.5 sm:px-3.5 sm:py-2 flex items-center gap-2 sm:gap-3.5">
                  <div className="flex items-baseline gap-1 whitespace-nowrap">
                    <span className="text-[10px] sm:text-[11px] font-bold tracking-[0.12em] uppercase text-[var(--color-muted)]">
                      LVL
                    </span>
                    <span
                      data-testid="hud-level"
                      className="font-mono-num text-sm sm:text-lg font-extrabold text-[var(--color-cream)] leading-none"
                    >
                      {hud.level}
                    </span>
                  </div>

                  <span className="w-[1px] h-4 bg-[var(--color-swamp)]/50 shrink-0" aria-hidden="true" />

                  <div className="flex items-baseline gap-1 whitespace-nowrap">
                    <span className="hidden sm:inline text-[10px] font-bold tracking-[0.12em] uppercase text-[var(--color-muted)]">
                      SKOR
                    </span>
                    <span
                      data-testid="hud-score"
                      className="font-mono-num text-sm sm:text-lg font-extrabold text-[var(--color-light)] leading-none"
                    >
                      {formatScore(hud.score)}
                    </span>
                  </div>

                  <span className="w-[1px] h-4 bg-[var(--color-swamp)]/50 shrink-0" aria-hidden="true" />

                  <div className="flex items-baseline gap-1 whitespace-nowrap">
                    <span
                      data-testid="hud-time"
                      className={`font-mono-num text-sm sm:text-lg font-extrabold leading-none ${
                        isUrgentTime ? 'text-[#FCA5A5]' : 'text-[var(--color-light)]'
                      }`}
                    >
                      {hud.boss && hud.timeRemaining <= 0 ? 'BOSS' : `${hud.timeRemaining}s`}
                    </span>
                  </div>
                </div>

                {/* Secondary subtle level target, difficulty & escaped progress strip */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <div
                    data-testid="hud-missed"
                    className="swamp-hud-box rounded-lg px-2 py-1 flex items-center gap-2"
                  >
                    <span className="font-mono-num text-[10px] sm:text-xs font-bold text-[var(--color-light)] whitespace-nowrap leading-none">
                      Kaçan:{' '}
                      <span className={isUrgentEscapes ? 'text-[#FCA5A5]' : 'text-[var(--color-cream)]'}>
                        {hud.missedCount}
                      </span>
                      /{hud.maxEscapedGhosts}
                    </span>
                    <div
                      className="w-12 sm:w-16 h-1.5 rounded-full bg-[var(--color-background)] overflow-hidden"
                      role="progressbar"
                      aria-label="Kaçan hayalet sayacı"
                      aria-valuenow={hud.missedCount}
                      aria-valuemin={0}
                      aria-valuemax={hud.maxEscapedGhosts}
                    >
                      <div
                        className={`h-full transition-[width] duration-200 ${
                          isUrgentEscapes ? 'bg-[#FCA5A5]' : 'bg-[var(--color-cream)]'
                        }`}
                        style={{ width: `${Math.round(escapedRatio * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="hidden sm:flex items-center gap-2 swamp-hud-box rounded-lg px-2.5 py-1 font-mono-num text-[11px] font-bold text-[var(--color-muted)] leading-none">
                    <span data-testid="hud-difficulty-badge" className="text-[var(--color-cream)] whitespace-nowrap">
                      {activeDiffProfile.label} ({activeDiffProfile.shortTag})
                    </span>
                  </div>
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
                </div>
              </div>

              {/* TOP RIGHT: Simple Lives, Gold (+), XP & Utility Controls */}
              <div className="flex flex-col items-end gap-1.5 shrink-0 pointer-events-auto">
                <div className="flex items-center gap-1.5">
                  {/* Lives Counter — 3..5 Swamp Ghost Hearts + Compact +N Permanent Extra Capacity Counter */}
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
                    } swamp-hud-box h-8 sm:h-9 px-1.5 sm:px-2.5 rounded-lg flex items-center gap-0.5 sm:gap-1 shrink-0`}
                  >
                    {Array.from({ length: heartSlotsCount }, (_, slotIdx) => {
                      const isFull = slotIdx < filledHearts;
                      return (
                        <Heart
                          key={slotIdx}
                          className={`${
                            heartSlotsCount >= 5 ? 'w-3 h-3 sm:w-3.5 sm:h-3.5' : 'w-3.5 h-3.5 sm:w-4 sm:h-4'
                          } shrink-0 ${
                            isFull
                              ? 'text-[#FCA5A5] fill-[#EF4444]'
                              : 'text-[var(--color-muted)]/45'
                          }`}
                          aria-hidden="true"
                        />
                      );
                    })}
                    {extraLifeCapCounter > 0 && (
                      <span
                        data-testid="hud-extra-life-cap"
                        className={`ml-0.5 px-1 py-0.5 rounded text-[10px] sm:text-[11px] font-mono-num font-extrabold leading-none border ${
                          hasActiveExtraLives
                            ? 'bg-[#EF4444]/25 border-[#FCA5A5]/65 text-[#FFE4E6]'
                            : 'bg-[#1D2F3A]/85 border-[#FCA5A5]/35 text-[#FDA4AF]/90'
                        }`}
                      >
                        +{extraLifeCapCounter}
                      </span>
                    )}
                  </div>

                  {/* Utility Icon Buttons */}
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
                    className="swamp-icon-btn w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-cream)]"
                  >
                    <PauseIcon />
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
                    className="swamp-icon-btn w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-cream)]"
                  >
                    <SoundIcon muted={muted} />
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onRestart();
                    }}
                    aria-label="Yeniden Başlat"
                    title="Yeniden Başlat (R)"
                    className="swamp-icon-btn hidden sm:flex w-9 h-9 rounded-lg items-center justify-center shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-cream)]"
                  >
                    <RestartIcon />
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
                      className="swamp-icon-btn w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center shrink-0 cursor-pointer border border-[var(--color-cream)]/70 focus-visible:outline-2 focus-visible:outline-[var(--color-cream)]"
                    >
                      <ShieldCheck className="w-4 h-4 text-[var(--color-cream)]" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {/* Compact Coins (+ button) & XP strip */}
                <div className="flex items-center gap-1.5">
                  <div
                    key={`hud-coin-${hud.coinGainTick}`}
                    data-testid="hud-coins"
                    title="Toplam Altın"
                    className={`${
                      hud.coinGainTick > 0 ? 'swamp-coin-pop' : ''
                    } swamp-hud-box h-7 sm:h-8 pl-2 pr-1 rounded-lg flex items-center gap-1.5 shrink-0`}
                  >
                    <Coins className="w-3.5 h-3.5 text-[var(--color-cream)] shrink-0" aria-hidden="true" />
                    <span className="font-mono-num text-[11px] sm:text-xs font-extrabold text-[var(--color-cream)] leading-none tabular-nums">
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
                      className="w-5 h-5 rounded-md bg-[var(--color-swamp)] text-[var(--color-dark)] border border-[var(--color-dark)] flex items-center justify-center font-extrabold text-xs leading-none cursor-pointer shrink-0 hover:bg-[var(--color-cream)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--color-cream)]"
                    >
                      +
                    </button>
                  </div>

                  <div
                    data-testid="hud-xp"
                    title="Toplam Puan"
                    className="swamp-hud-box h-7 sm:h-8 px-2 rounded-lg flex items-center gap-1 shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[var(--color-light)] shrink-0" aria-hidden="true" />
                    <span className="font-mono-num text-[11px] sm:text-xs font-extrabold text-[var(--color-light)] leading-none tabular-nums">
                      {formatScore(liveTotalXp)} Puan
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* CONTINUOUS SLIM HORIZONTAL LEVEL & EXP PROGRESS BAND (non-blocking) */}
            <div
              data-testid="hud-exp-bar"
              className="mx-auto w-full max-w-[440px] swamp-hud-box !border-[1.5px] !border-[var(--color-swamp)] rounded-xl px-2.5 py-1 flex flex-col gap-[3px] pointer-events-none shadow-[0_3px_10px_rgba(14,18,28,0.45)]"
            >
              <div className="flex items-center justify-between gap-2 font-mono-num leading-none">
                <div
                  data-testid="hud-exp-levels"
                  className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-extrabold whitespace-nowrap"
                >
                  <span className="text-[var(--color-cream)]">SEVİYE {hud.level}</span>
                  {hud.isMaxLevel ? (
                    <span className="rounded bg-[var(--color-cream)] text-[var(--color-dark)] px-1.5 py-[1px] text-[8.5px] sm:text-[9.5px] font-extrabold tracking-wide">
                      SON SEVİYE
                    </span>
                  ) : (
                    <>
                      <span className="text-[var(--color-muted)]" aria-hidden="true">
                        →
                      </span>
                      <span className="text-[var(--color-light)]">SEVİYE {hud.level + 1}</span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-extrabold whitespace-nowrap tabular-nums">
                  {hud.isMaxLevel ? (
                    <span data-testid="hud-exp-values" className="text-[var(--color-cream)]">
                      MAX · %100
                    </span>
                  ) : hud.boss ? (
                    <span data-testid="hud-exp-values" className="text-[var(--color-cream)]">
                      BOSS AŞAMASI
                    </span>
                  ) : (
                    <>
                      <span data-testid="hud-exp-values" className="text-[var(--color-light)]">
                        {formatScore(hud.levelXp)} / {formatScore(hud.levelRequiredXp)} Puan
                      </span>
                      <span
                        data-testid="hud-exp-percent"
                        className="rounded bg-[var(--color-background)] border border-[var(--color-swamp)]/85 px-1.5 py-[1px] text-[8.5px] sm:text-[9.5px] text-[var(--color-cream)]"
                      >
                        %{hud.levelXpPercent}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div
                className="w-full h-1.5 rounded-full bg-[var(--color-background)] overflow-hidden"
                role="progressbar"
                aria-label="Seviye Puan ilerlemesi"
                aria-valuenow={hud.isMaxLevel ? hud.levelRequiredXp : hud.levelXp}
                aria-valuemin={0}
                aria-valuemax={Math.max(1, hud.levelRequiredXp)}
              >
                <div
                  data-testid="hud-exp-fill"
                  className="h-full rounded-full bg-[var(--color-cream)] transition-[width] duration-300 ease-out"
                  style={{ width: `${hud.isMaxLevel ? 100 : hud.levelXpPercent}%` }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-[9.5px] sm:text-[10.5px] font-semibold leading-none">
                <span
                  data-testid="hud-exp-remaining"
                  className="text-[var(--color-muted)] truncate"
                >
                  {hud.isMaxLevel
                    ? hud.level <= MAX_PLAYABLE_RELEASE_LEVEL
                      ? 'Son seviye — Dev Hayalet’i yenerek ilk 20 seviyeyi tamamla!'
                      : 'Son seviye — Bataklık Canavarı’nı yenerek oyunu tamamla!'
                    : hud.boss
                    ? `Boss'u yenerek Seviye ${hud.level + 1}'e geç!`
                    : `Sonraki seviyeye ${formatScore(hud.levelXpRemaining)} Puan kaldı`}
                </span>
                <span className="font-mono-num text-[9px] sm:text-[9.5px] font-extrabold text-[var(--color-cream)] whitespace-nowrap shrink-0">
                  {activeDiffProfile.label} {activeDiffProfile.shortTag}
                </span>
              </div>
            </div>

            {/* Active Admin Test Mode Indicator Strip (ONLY visible in Admin Test Mode) */}
            {hud.isAdminTest && canAccessAdmin && onOpenAdminPanel && (
              <div className="mx-auto pointer-events-auto flex items-center gap-2 rounded-lg bg-[var(--color-dark)] border border-[var(--color-cream)] px-2.5 py-1 text-[10px] sm:text-xs font-mono-num font-bold text-[var(--color-cream)]">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span data-testid="hud-admin-badge">ADMIN TEST MODU · KAYIT DIŞI</span>
                <button
                  type="button"
                  data-testid="hud-open-admin-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenAdminPanel();
                  }}
                  className="ml-1 rounded bg-[var(--color-cream)] text-[var(--color-dark)] px-2 py-0.5 text-[10px] font-extrabold cursor-pointer hover:opacity-90"
                >
                  Panel
                </button>
              </div>
            )}

            {/* Compact Boss HP Strip during Boss Encounters */}
            {hud.boss && !hud.boss.defeated && (
              <div className="mx-auto max-w-[calc(100vw-1.25rem)] swamp-hud-box rounded-xl px-2.5 sm:px-3 py-1.5 flex items-center gap-2 sm:gap-2.5">
                <span
                  data-testid="hud-boss-label"
                  className="font-mono-num text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-[var(--color-cream)] whitespace-nowrap"
                >
                  {hud.boss.name}
                </span>
                <div
                  className="w-24 sm:w-44 h-2 rounded-full bg-[var(--color-background)] overflow-hidden shrink-0"
                  role="progressbar"
                  aria-label={`${hud.boss.name} canı`}
                  aria-valuenow={hud.boss.hp}
                  aria-valuemin={0}
                  aria-valuemax={hud.boss.maxHp}
                >
                  <div
                    className="h-full bg-[var(--color-cream)] transition-[width] duration-150 ease-out"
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
                  className="font-mono-num text-[10px] sm:text-xs font-extrabold text-[var(--color-light)] whitespace-nowrap tabular-nums"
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
            {/* UNIFIED COMPACT TOP-POSITIONED LEVEL START / NEW GHOST / GROUP / BOSS INTRO CARD */}
            {hud.levelIntro && !hud.bossDefeat && !levelCompleteCelebrating && !levelCompleteOpen && !levelGiftModalOpen && (
              <div className="relative w-full h-0 overflow-visible pointer-events-none z-30">
                <div
                  key={`level-intro-${hud.levelIntro.id}`}
                  data-testid={
                    hud.levelIntro.variant === 'ghost_unlock'
                      ? 'new-ghost-unlock-banner'
                      : hud.levelIntro.variant === 'group_unlock'
                      ? hud.levelIntro.level === 6
                        ? 'level6-all-ghosts-banner'
                        : 'second-group-intro-banner'
                      : hud.levelIntro.variant === 'boss_intro'
                      ? 'boss-intro-banner'
                      : 'level-transition-banner'
                  }
                  data-intro-variant={hud.levelIntro.variant}
                  data-notice-key={hud.levelIntro.noticeKey}
                  data-notice-level={hud.levelIntro.level}
                  aria-live="polite"
                  className="absolute top-[2px] inset-x-0 flex items-start justify-center pointer-events-none"
                >
                  {/* Variant 1: Short Normal Level Start Notice */}
                  {hud.levelIntro.variant === 'level_start' && (
                    <SwampNoticeCard
                      animationClassName="swamp-unlock-banner-short"
                      badge={hud.levelIntro.badge}
                      badgeTestId="level-transition-completed"
                      title={hud.levelIntro.title}
                      titleTestId="level-transition-next"
                      message={hud.levelIntro.message}
                      messageTestId="level-transition-target"
                      onDismiss={onDismissNewGhostUnlock}
                      dismissTestId="dismiss-ghost-intro-btn"
                    />
                  )}

                  {/* Variant 2: Single Ghost Welcome / Unlock Intro (Levels 1–5 & 11–15) */}
                  {hud.levelIntro.variant === 'ghost_unlock' && hud.levelIntro.ghostKind && (
                    <SwampNoticeCard
                      animationClassName={
                        (hud.levelIntro.durationSec ?? 3.0) > 3.05
                          ? 'swamp-unlock-banner-medium'
                          : 'swamp-unlock-banner'
                      }
                      badge={hud.levelIntro.badge}
                      ghostKind={hud.levelIntro.ghostKind}
                      title={hud.levelIntro.title}
                      titleTestId="unlock-ghost-name"
                      pills={
                        hud.levelIntro.requiredHits !== undefined
                          ? [
                              {
                                label: `${hud.levelIntro.requiredHits} Dokunuş`,
                                testId: 'unlock-ghost-hits',
                                variant: 'cream',
                              },
                            ]
                          : undefined
                      }
                      message={hud.levelIntro.message}
                      messageTestId="unlock-ghost-message"
                      tipText={hud.levelIntro.tipText}
                      tipTestId="unlock-ghost-tip"
                      footnote={hud.levelIntro.poolNote}
                      onDismiss={() => onDismissNewGhostUnlock?.()}
                      dismissTestId="dismiss-ghost-intro-btn"
                    />
                  )}

                  {/* Variant 3: Level 6 All Ghosts & Group Intro Card */}
                  {hud.levelIntro.variant === 'group_unlock' && hud.levelIntro.groupGhosts && (
                    <SwampNoticeCard
                      animationClassName={
                        (hud.levelIntro.durationSec ?? 3.2) >= 3.8
                          ? 'swamp-unlock-banner-boss'
                          : 'swamp-unlock-banner-medium'
                      }
                      badge={hud.levelIntro.badge}
                      ghostKind={hud.levelIntro.groupGhosts[0]?.kind ?? 'normal'}
                      title={hud.levelIntro.title}
                      titleTestId="group-intro-title"
                      pills={[
                        {
                          label: `${hud.levelIntro.groupGhosts.length} Tür`,
                          variant: 'cream',
                        },
                      ]}
                      message={hud.levelIntro.message}
                      messageTestId="group-intro-message"
                      tipText={hud.levelIntro.tipText}
                      tipTestId="group-intro-tip"
                      onDismiss={() => onDismissNewGhostUnlock?.()}
                      dismissTestId="dismiss-ghost-intro-btn"
                    />
                  )}

                  {/* Variant 4: Special Boss Encounter Intro (Levels 10, 20, 30, 40, 50) */}
                  {hud.levelIntro.variant === 'boss_intro' && hud.levelIntro.ghostKind && (
                    <SwampNoticeCard
                      animationClassName="swamp-unlock-banner-boss"
                      tone="boss"
                      badge={hud.levelIntro.badge}
                      ghostKind={hud.levelIntro.ghostKind}
                      title={hud.levelIntro.title}
                      titleTestId="boss-intro-name"
                      pillsGroupTestId="boss-intro-hp"
                      pills={
                        hud.levelIntro.bossHp !== undefined
                          ? [
                              { label: `${hud.levelIntro.bossHp} HP`, variant: 'cream' },
                              {
                                label: `${hud.levelIntro.requiredHits} Dokunuş`,
                                variant: 'outline',
                              },
                            ]
                          : undefined
                      }
                      message={hud.levelIntro.message}
                      messageTestId="boss-intro-message"
                      warningText={hud.levelIntro.bossAttackWarning}
                      warningTestId="boss-intro-attack-warning"
                      tipText={hud.levelIntro.tipText}
                      tipTestId="boss-intro-tip"
                      onDismiss={() => onDismissNewGhostUnlock?.()}
                      dismissTestId="dismiss-ghost-intro-btn"
                    />
                  )}
                </div>
              </div>
            )}

            {/* STAGE 10C: UNIFIED COMPACT NON-BLOCKING SMART TUTORIAL CARD (Suppressed on L1-6, L11-16, Boss) */}
            {activeSmartTutorial &&
              !isSeparateTipSuppressedForLevel(hud.level) &&
              !hud.levelIntro &&
              !hud.bossDefeat &&
              !levelCompleteCelebrating &&
              !levelCompleteOpen &&
              !levelGiftModalOpen && (
              <div className="relative w-full h-0 overflow-visible pointer-events-none z-25">
                <div
                  key={`smart-tip-${activeSmartTutorial.id}`}
                  data-testid="smart-tutorial-pill"
                  data-tutorial-id={activeSmartTutorial.id}
                  aria-live="polite"
                  className="absolute top-[2px] inset-x-0 flex justify-center pointer-events-none"
                >
                  <SwampNoticeCard
                    tone="tip"
                    badge="İPUCU"
                    ghostKind={activeSmartTutorial.kind}
                    title={activeSmartTutorial.title}
                    pills={[
                      {
                        label: `${activeSmartTutorial.requiredHits} Dokunuş`,
                        testId: 'smart-tutorial-hits',
                        variant: 'cream',
                      },
                    ]}
                    message={activeSmartTutorial.shortTip}
                    onDismiss={onDismissSmartTutorial}
                    dismissTestId="dismiss-smart-tutorial-btn"
                    dismissAriaLabel="İpucunu Kapat"
                  />
                </div>
              </div>
            )}
          </div>

          {/* BOTTOM HUD BAR: Compact Horizontal Combo above Bottom-Left Helper Dock + Ability Bar */}
          <div className="w-full max-w-[440px] sm:max-w-[560px] mx-auto px-2 sm:px-4 pb-[max(0.45rem,env(safe-area-inset-bottom))] flex flex-col gap-1">
            {/* Row 1: Compact Horizontal Combo Pill (Left, above Helper Dock) & Mobile Restart (Right) */}
            <div
              className={`relative w-full flex items-end justify-between gap-2 ${
                showHelperCompanion && hud.helperCompanion?.helperId === PHOENIX_HELPER_ID
                  ? 'mb-2.5'
                  : ''
              }`}
            >
              <div className="flex flex-col items-start">
                {/* Non-blocking Helper Control Popover (ON/OFF + Single-Active Helper Switcher) */}
                {helperMenuOpen && showHelperCompanion && hud.helperCompanion && (
                  <div
                    data-testid="hud-helper-popover"
                    onClick={(e) => e.stopPropagation()}
                    className="pointer-events-auto mb-1.5 w-60 rounded-xl border border-[#E6B856]/70 bg-[#0F1B26]/95 p-2 shadow-2xl backdrop-blur-sm"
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
                      <div className="mt-2 pt-1.5 border-t border-[#26414D]">
                        <div className="text-[9px] font-bold uppercase tracking-wider text-[#8FB1A6] mb-1">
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
                                    : 'border-[#274650] bg-[#10232B] hover:border-[#5D958B]'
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

                {hud.comboBreakActive && hud.streak === 0 && (
                  <div
                    key={`combo-break-${hud.missedCount}`}
                    data-testid="hud-combo-break"
                    aria-live="polite"
                    className="mb-0.5 px-1.5 py-0.5 rounded-md bg-[var(--color-dark)] border border-[#FCA5A5]/70 font-mono-num text-[9px] font-bold text-[#FCA5A5] whitespace-nowrap"
                  >
                    COMBO KIRILDI · x1
                  </div>
                )}

                {/* Compact Horizontal Combo Pill matching Gameplay Reference */}
                <div
                  key={`combo-${hud.comboMultiplier}-${hud.comboLevelUpActive ? 1 : 0}`}
                  data-testid="hud-combo"
                  data-combo-tier={comboTier}
                  data-combo-mult={hud.comboMultiplier}
                  aria-live="polite"
                  className={`swamp-hud-box ${comboTierClass} ${comboMotionClass} !border-[1.5px] !border-[var(--color-light)]/85 rounded-lg px-2 py-1 flex items-center gap-2 shadow-[0_3px_10px_rgba(12,16,26,0.55)]`}
                >
                  <div className="flex items-baseline gap-1 whitespace-nowrap">
                    <span
                      className={`text-[8.5px] sm:text-[9.5px] font-extrabold tracking-[0.08em] uppercase leading-none ${
                        hud.comboMultiplier >= 4 ? 'text-[var(--color-dark)]/85' : 'text-[var(--color-muted)]'
                      }`}
                    >
                      COMBO
                    </span>
                    <span
                      className={`font-mono-num text-[12px] sm:text-[13px] font-black leading-none tabular-nums ${
                        hud.comboMultiplier >= 4
                          ? 'text-[var(--color-dark)]'
                          : hud.comboMultiplier >= 2
                          ? 'text-[var(--color-cream)]'
                          : 'text-[var(--color-light)]'
                      }`}
                    >
                      x{formatComboMultiplier(hud.streak)}
                    </span>
                  </div>

                  <div className="flex flex-col items-end min-w-[46px] sm:min-w-[54px] gap-0.5">
                    <span
                      data-testid="hud-combo-progress"
                      className={`font-mono-num text-[8.5px] sm:text-[9.5px] font-extrabold leading-none whitespace-nowrap tabular-nums ${
                        hud.comboMultiplier >= 4 ? 'text-[var(--color-dark)]' : 'text-[var(--color-light)]'
                      }`}
                    >
                      {hud.comboNextThreshold !== null
                        ? `${hud.streak} / ${hud.comboNextThreshold}`
                        : `${hud.streak} · MAX`}
                    </span>

                    <div className="h-1 w-full grid grid-cols-5 gap-0.5" aria-hidden="true">
                      {Array.from({ length: hud.comboStepSize }).map((_, idx) => {
                        const active = hud.comboMultiplier >= 5 || idx < hud.comboProgressInTier;
                        return (
                          <span
                            key={idx}
                            className={`h-full rounded-full transition-colors duration-150 ${
                              active
                                ? hud.comboMultiplier >= 4
                                  ? 'bg-[var(--color-dark)]'
                                  : 'bg-[var(--color-cream)]'
                                : 'bg-[var(--color-background)]'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Mobile-only compact restart button on bottom-right */}
              <div className="sm:hidden pointer-events-auto">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onRestart();
                  }}
                  aria-label="Yeniden Başlat"
                  title="Yeniden Başlat (R)"
                  className="swamp-icon-btn w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-cream)]"
                >
                  <RestartIcon />
                </button>
              </div>
            </div>

            {/* Row 2: Unified Bottom-Left Helper Ghost Dock + Existing 5-Slot Ability Bar */}
            <div className="w-full flex flex-col items-center gap-1 pointer-events-none">
              {(abilityNotice ||
                hud.abilities?.netTargetingActive ||
                (guidedAbilityId && guidedAbilityPrompt)) && (
                <div
                  role="status"
                  data-testid={
                    abilityNotice
                      ? 'hud-ability-notice'
                      : hud.abilities?.netTargetingActive
                      ? 'hud-net-targeting-prompt'
                      : 'hud-guided-ability-prompt'
                  }
                  className={`max-w-[min(78vw,320px)] rounded-lg border px-2.5 py-0.5 text-center text-[11px] sm:text-[12px] font-bold leading-snug break-words shadow ${
                    hud.abilities?.netTargetingActive && !abilityNotice
                      ? 'bg-[#123326]/95 border-[#4ADE80] text-[#BBF7D0]'
                      : abilityNotice
                      ? 'bg-[var(--color-dark)]/92 border-[var(--color-cream)]/80 text-[var(--color-cream)]'
                      : 'bg-[#1D2F27]/95 border-[#FDE047] text-[#FEF08A]'
                  }`}
                >
                  {abilityNotice ??
                    (hud.abilities?.netTargetingActive
                      ? 'Sihirli Ağ hazır: Sabitlemek istediğin hayalete dokun!'
                      : guidedAbilityPrompt)}
                </div>
              )}

              <div
                className={`w-full flex flex-nowrap items-end gap-2 sm:gap-3 ${
                  showHelperCompanion && hud.helperCompanion
                    ? 'justify-start sm:justify-center'
                    : 'justify-center'
                }`}
              >
                {/* Bottom-Left Unified Active Helper Ghost Dock (All helpers share this exact slot) */}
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
                    className={`pointer-events-auto relative shrink-0 w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center rounded-2xl transition-transform duration-150 cursor-pointer select-none ${
                      hud.helperCompanion.flashActive
                        ? 'scale-110'
                        : 'hover:scale-105 active:scale-95'
                    }`}
                  >
                    {/* Active Character Artwork floating seamlessly over the swamp corner */}
                    {hud.helperCompanion.helperId === PHOENIX_HELPER_ID ? (
                      <PhoenixGhostArt
                        className="w-14 h-14 sm:w-16 sm:h-16 drop-shadow-lg"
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
                        className={`w-12 h-12 sm:w-14 sm:h-14 object-contain rounded-xl select-none drop-shadow-md transition-all ${
                          !hud.helperCompanion.enabled ? 'opacity-40 grayscale' : ''
                        }`}
                      />
                    )}

                    {/* Compact daily 2-hour remaining quota micro-badge strictly for Efsanevi Anka */}
                    {hud.helperCompanion.helperId === PHOENIX_HELPER_ID && (
                      <span
                        data-testid="hud-phoenix-quota"
                        data-quota-remaining={hud.helperCompanion.phoenixQuotaRemainingSec}
                        data-quota-exhausted={
                          hud.helperCompanion.phoenixQuotaExhausted ? 'true' : 'false'
                        }
                        className={`pointer-events-none absolute -top-1.5 left-1/2 -translate-x-1/2 rounded-full border px-1.5 py-[1px] font-mono-num text-[7.5px] font-black leading-none whitespace-nowrap shadow ${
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

                    {/* Compact bottom status pill (timed attack countdown / tap progress / KAPALI / SÜRE DOLDU) */}
                    <span
                      data-testid="hud-helper-progress-text"
                      className={`pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full border px-1.5 py-[1px] font-mono-num text-[8px] font-black leading-none whitespace-nowrap shadow ${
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
                        : hud.helperCompanion.attackMode === 'timed_real_attack'
                        ? `${Math.max(
                            0.1,
                            hud.helperCompanion.autoAttackIntervalSec -
                              hud.helperCompanion.autoAttackTimerSec
                          ).toFixed(1)}s`
                        : `${hud.helperCompanion.validTapCount}/${hud.helperCompanion.effectiveTapInterval}`}
                    </span>

                    {/* Catch counter micro-badge top-right */}
                    {hud.helperCompanion.autoCatchCount > 0 && (
                      <span
                        data-testid="hud-helper-catch-count"
                        className="pointer-events-none absolute -top-0.5 -right-0.5 rounded-full bg-[#F59E0B] border border-[#26180E] px-1 py-[1px] font-mono-num text-[8px] font-black leading-none text-[#1C1005] shadow"
                      >
                        +{hud.helperCompanion.autoCatchCount}
                      </span>
                    )}
                  </button>
                )}

                {/* Existing 5-Slot In-Game Ability Bar directly beside the Helper Ghost */}
                {(hud.phase === 'playing' || (hud.phase === 'paused' && levelGiftModalOpen)) &&
                  onActivateAbility && (
                    <div
                      data-testid="hud-ability-bar"
                      role="toolbar"
                      aria-label="Aktif yetenek çubuğu"
                      className="pointer-events-auto inline-flex items-center justify-center gap-1 sm:gap-2 rounded-2xl border-2 border-[#26180E] bg-[#162722]/92 px-1.5 sm:px-2 py-1 shadow-[0_3px_0_rgba(12,20,17,0.75)]"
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
                            className={`relative flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 flex-col items-center justify-center rounded-xl border-2 transition-transform cursor-pointer select-none ${
                              isTargeting
                                ? 'swamp-ability-guided-pulse border-[#4ADE80] bg-gradient-to-b from-[#2A6F4E] to-[#17422E] ring-2 ring-[#86EFAC]/80 scale-105'
                                : isActive
                                ? 'border-[#FDE047] bg-gradient-to-b from-[#356354] to-[#1E4036] ring-2 ring-[#FDE047]/65 scale-105'
                                : isGuided
                                ? 'swamp-ability-guided-pulse border-[#FDE047] bg-gradient-to-b from-[#FEF08A] to-[#E5B84B]'
                                : canTrigger
                                ? 'border-[#26180E] bg-gradient-to-b from-[#EBD5AB] to-[#CCA974] hover:brightness-105 active:scale-95 shadow-[0_2px_0_#26180E]'
                                : 'border-[#26180E]/75 bg-[#2A3D36]/80 opacity-65'
                            }`}
                          >
                            <ShopItemArt
                              itemId={abilityId}
                              dimmed={!hasStock || capReached}
                              className="h-7 w-7 sm:h-9 sm:w-9"
                            />

                            {/* Stock count badge (bottom-right) */}
                            <span
                              className={`pointer-events-none absolute -bottom-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-md border border-[#26180E] px-1 font-mono-num text-[9px] font-black leading-none ${
                                hasStock
                                  ? 'bg-[#F6C844] text-[#26180E]'
                                  : 'bg-[#4B5563] text-[#E5E7EB]'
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
                              <span className="pointer-events-none absolute -top-1.5 left-1/2 -translate-x-1/2 rounded bg-[#FDE047] border border-[#26180E] px-1 font-mono-num text-[9px] font-black leading-tight text-[#26180E] whitespace-nowrap">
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
                              <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-[10px] bg-[#0B1612]/72 font-mono-num text-xs font-black text-[#FDE68A]">
                                {Math.ceil(cooldownSec)}s
                              </span>
                            ) : capReached ? (
                              <span className="pointer-events-none absolute -top-1.5 left-1/2 -translate-x-1/2 rounded bg-[#374151] border border-[#111827] px-1 font-mono-num text-[8px] font-extrabold leading-tight text-[#D1D5DB] whitespace-nowrap">
                                LİMİT
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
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
        !shopOpen &&
        !progressionOpen &&
        !dailyLoginOpen &&
        !settingsOpen &&
        !tutorialGuideOpen &&
        !parentalGateOpen && (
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

            {/* Selected Difficulty & Multiplier Pill */}
            <div className="mt-2 inline-flex items-center gap-2 rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-3 py-1 font-mono-num text-xs font-bold">
              <span data-testid="summary-difficulty" className="text-[var(--color-light)]">
                {DIFFICULTY_PROFILES[hud.summary.difficulty].label}
              </span>
              <span className="text-[var(--color-swamp)]" aria-hidden="true">
                ·
              </span>
              <span data-testid="summary-multiplier" className="text-[var(--color-cream)]">
                {formatDifficultyMultiplier(hud.summary.difficulty)} Çarpan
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
