import React from 'react';
import {
  BookOpen,
  Coins,
  Crown,
  Gift,
  Heart,
  HelpCircle,
  Map as MapIcon,
  Settings,
  ShieldCheck,
  Sparkles,
  Store,
  Trophy,
  Tv,
  User as UserIcon,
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
import { MAX_PLAYABLE_RELEASE_LEVEL } from '../game/levels';
import type { SmartTutorialEntry } from '../game/playerSystems';
import type { HudSnapshot } from '../game/types';
import type {
  PlayerProfileData,
  ScoreSubmitFeedback,
} from '../services/leaderboardService';
import swampHeroMenuBg from '../assets/images/swamp_hero_menu_bg_1796644885865.jpg';
import { ShopItemArt } from './ShopItemArt';
import { SwampGhostSprite } from './SwampGhostSprite';
import {
  PauseIcon,
  PlayIcon,
  RestartIcon,
  SoundIcon,
  SwampTitleEmblem,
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
  dailyLoginOpen?: boolean;
  dailyLoginAvailable?: boolean;
  settingsOpen?: boolean;
  tutorialGuideOpen?: boolean;
  parentalGateOpen?: boolean;
  levelCompleteOpen?: boolean;
  canAccessAdmin?: boolean;
  abilityCharges?: AbilityChargesMap;
  abilityNotice?: string | null;
  onActivateAbility?: (abilityId: AbilityId) => void;
  onSelectDifficulty: (difficulty: DifficultyId) => void;
  onOpenLeaderboard: (difficulty?: DifficultyId) => void;
  onOpenProfile: () => void;
  onOpenGoldOptions: () => void;
  onOpenShop?: () => void;
  onOpenProgression?: () => void;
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
}

function formatScore(value: number): string {
  return Math.max(0, Math.floor(value)).toLocaleString('tr-TR');
}

function formatMultiplierTag(mult: number): string {
  return Number.isInteger(mult) ? `x${mult}` : `x${mult}`;
}

function formatExpBreakdownFormula(gain: NonNullable<HudSnapshot['lastExpGain']>): string | null {
  const hasDiff = gain.difficultyMultiplier > 1;
  const hasCombo = gain.comboMultiplier > 1;
  if (!hasDiff && !hasCombo) return null;
  const parts: string[] = [`${formatScore(gain.baseXp)} EXP`];
  if (hasDiff) {
    parts.push(`${gain.difficultyLabel} ${formatMultiplierTag(gain.difficultyMultiplier)}`);
  }
  if (hasCombo) {
    parts.push(`Combo ${formatMultiplierTag(gain.comboMultiplier)}`);
  }
  return `${parts.join(' × ')} = +${formatScore(gain.earnedXp)} EXP`;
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
  dailyLoginOpen = false,
  dailyLoginAvailable = false,
  settingsOpen = false,
  tutorialGuideOpen = false,
  parentalGateOpen = false,
  levelCompleteOpen = false,
  canAccessAdmin = false,
  abilityCharges,
  abilityNotice = null,
  onActivateAbility,
  onSelectDifficulty,
  onOpenLeaderboard,
  onOpenProfile,
  onOpenGoldOptions,
  onOpenShop,
  onOpenProgression,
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
}: GameHudProps) {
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
  const filledHearts = Math.min(3, currentRunLives);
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
      {(hud.phase === 'playing' || (hud.phase === 'paused' && goldOptionsOpen)) && (
        <>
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
                    {formatScore(hud.levelXp)} / {formatScore(hud.levelRequiredXp)} EXP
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
                  {/* Lives Counter — Strictly 3 Hearts Maximum (never renders +N overflow) */}
                  <div
                    key={`hud-life-${hud.lifeGainTick}`}
                    data-testid="hud-lives"
                    data-lives-count={filledHearts}
                    aria-label={`Canlar: ${filledHearts} / 3`}
                    title={`Mevcut Can: ${filledHearts} / 3`}
                    className={`${
                      hud.lifeGainTick > 0 ? 'swamp-coin-pop' : ''
                    } swamp-hud-box h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg flex items-center gap-1 shrink-0`}
                  >
                    {[0, 1, 2].map((slotIdx) => {
                      const isFull = slotIdx < filledHearts;
                      return (
                        <Heart
                          key={slotIdx}
                          className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                            isFull
                              ? 'text-[#FCA5A5] fill-[#EF4444]'
                              : 'text-[var(--color-muted)]/45'
                          }`}
                          aria-hidden="true"
                        />
                      );
                    })}
                  </div>

                  {/* Utility Icon Buttons */}
                  <button
                    type="button"
                    tabIndex={-1}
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
                    title="Toplam XP"
                    className="swamp-hud-box h-7 sm:h-8 px-2 rounded-lg flex items-center gap-1 shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[var(--color-light)] shrink-0" aria-hidden="true" />
                    <span className="font-mono-num text-[11px] sm:text-xs font-extrabold text-[var(--color-light)] leading-none tabular-nums">
                      {formatScore(liveTotalXp)} XP
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* CONTINUOUS LEVEL EXP PROGRESS BAR (always visible during gameplay, non-blocking) */}
            <div
              data-testid="hud-exp-bar"
              className="mx-auto w-full max-w-[366px] sm:max-w-[460px] swamp-hud-box rounded-xl px-2.5 py-1.5 sm:px-3.5 sm:py-2 flex flex-col gap-1 pointer-events-none"
            >
              <div className="flex items-center justify-between gap-2 font-mono-num leading-none">
                <div
                  data-testid="hud-exp-levels"
                  className="flex items-center gap-1.5 text-[10px] sm:text-xs font-extrabold whitespace-nowrap"
                >
                  <span className="text-[var(--color-cream)]">SEVİYE {hud.level}</span>
                  {hud.isMaxLevel ? (
                    <span className="rounded bg-[var(--color-cream)] text-[var(--color-dark)] px-1.5 py-0.5 text-[9px] sm:text-[10px] font-extrabold tracking-wide">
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

                <div className="flex items-center gap-1.5 text-[10px] sm:text-xs font-extrabold whitespace-nowrap tabular-nums">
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
                        {formatScore(hud.levelXp)} / {formatScore(hud.levelRequiredXp)} EXP
                      </span>
                      <span
                        data-testid="hud-exp-percent"
                        className="rounded bg-[var(--color-background)] border border-[var(--color-swamp)] px-1.5 py-0.5 text-[9px] sm:text-[10px] text-[var(--color-cream)]"
                      >
                        %{hud.levelXpPercent}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div
                className="w-full h-2 rounded-full bg-[var(--color-background)] overflow-hidden"
                role="progressbar"
                aria-label="Seviye EXP ilerlemesi"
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

              <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-semibold leading-none">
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
                    : `Sonraki seviyeye ${formatScore(hud.levelXpRemaining)} EXP kaldı`}
                </span>
                <span className="sm:hidden font-mono-num text-[9px] font-extrabold text-[var(--color-cream)] whitespace-nowrap shrink-0">
                  {activeDiffProfile.label} {activeDiffProfile.shortTag}
                </span>
              </div>
            </div>

            {/* SHORT NON-BLOCKING EXP GAIN + MULTIPLIER BREAKDOWN NOTIFICATION */}
            {hud.lastExpGain && (
              <div
                key={`exp-toast-${hud.lastExpGain.id}`}
                data-testid="hud-exp-gain-toast"
                aria-live="polite"
                className="swamp-exp-toast mx-auto max-w-[calc(100vw-1.25rem)] rounded-lg bg-[var(--color-dark)] border-2 border-[var(--color-cream)] px-2.5 py-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 pointer-events-none"
              >
                <span
                  data-testid="hud-exp-gain-amount"
                  className="font-mono-num text-xs sm:text-sm font-extrabold text-[var(--color-cream)] whitespace-nowrap"
                >
                  +{formatScore(hud.lastExpGain.earnedXp)} EXP
                </span>
                {formatExpBreakdownFormula(hud.lastExpGain) && (
                  <span
                    data-testid="hud-exp-gain-formula"
                    className="font-mono-num text-[10px] sm:text-[11px] font-bold text-[var(--color-light)] whitespace-nowrap"
                  >
                    ({formatExpBreakdownFormula(hud.lastExpGain)})
                  </span>
                )}
              </div>
            )}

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
            {/* UNIFIED NON-BLOCKING LEVEL START / NEW GHOST / LEVEL 6 ALL GHOSTS / BOSS INTRO CARD */}
            {hud.levelIntro && !hud.bossDefeat && (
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
                  className="absolute top-1.5 inset-x-0 flex items-start justify-center px-2 sm:px-3 pointer-events-none"
                >
                  {/* Variant 1: Short Normal Level Start Notice */}
                  {hud.levelIntro.variant === 'level_start' && (
                    <div className="swamp-unlock-banner-short swamp-panel relative rounded-2xl px-4 py-2.5 sm:px-7 sm:py-3 text-center max-w-[min(320px,calc(100vw-20px))] sm:max-w-[350px] w-full">
                      <p
                        data-testid="level-transition-completed"
                        className="font-mono-num text-[10px] sm:text-[11px] font-extrabold tracking-[0.16em] uppercase text-[var(--color-cream)]"
                      >
                        {hud.levelIntro.badge}
                      </p>
                      <div
                        data-testid="level-transition-next"
                        className="mt-0.5 font-display text-lg sm:text-2xl font-bold tracking-wide text-[var(--color-light)] leading-tight"
                      >
                        {hud.levelIntro.title}
                      </div>
                      <p
                        data-testid="level-transition-target"
                        className="mt-1 font-mono-num text-[11px] font-semibold text-[var(--color-cream)] break-words"
                      >
                        {hud.levelIntro.message}
                      </p>
                    </div>
                  )}

                  {/* Variant 2: Single Ghost Welcome / Unlock Intro (Levels 1–5 & 11–15) */}
                  {hud.levelIntro.variant === 'ghost_unlock' && hud.levelIntro.ghostKind && (
                    <div
                      className={`${
                        (hud.levelIntro.durationSec ?? 3.0) > 3.05
                          ? 'swamp-unlock-banner-medium'
                          : 'swamp-unlock-banner'
                      } swamp-panel relative rounded-2xl px-3.5 py-2.5 sm:px-5 sm:py-3.5 text-center max-w-[min(360px,calc(100vw-20px))] sm:max-w-[430px] w-full`}
                    >
                      <button
                        type="button"
                        data-testid="dismiss-ghost-intro-btn"
                        aria-label="Bildirimi Kapat"
                        onClick={() => onDismissNewGhostUnlock?.()}
                        className="pointer-events-auto absolute top-2 right-2 w-7 h-7 rounded-lg bg-[var(--color-background)] border border-[var(--color-swamp)] text-[var(--color-cream)] hover:text-[var(--color-light)] hover:border-[var(--color-light)] flex items-center justify-center text-xs font-extrabold transition-colors cursor-pointer"
                      >
                        ✕
                      </button>
                      <div className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-background)] border border-[var(--color-swamp)] px-2.5 py-0.5 text-[10px] font-extrabold tracking-[0.14em] uppercase text-[var(--color-cream)]">
                        <span>{hud.levelIntro.badge}</span>
                      </div>

                      <div className="mt-2 flex items-center gap-2.5 sm:gap-3 text-left pr-6">
                        <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] flex items-center justify-center shrink-0 p-1.5">
                          <SwampGhostSprite
                            kind={hud.levelIntro.ghostKind}
                            className="w-full h-full"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              data-testid="unlock-ghost-name"
                              className="font-display text-base sm:text-xl font-bold text-[var(--color-light)] leading-tight break-words"
                            >
                              {hud.levelIntro.title}
                            </span>
                            {hud.levelIntro.requiredHits !== undefined && (
                              <span
                                data-testid="unlock-ghost-hits"
                                className="rounded-md bg-[var(--color-cream)] text-[var(--color-dark)] px-1.5 py-0.5 font-mono-num text-[10px] sm:text-[11px] font-extrabold leading-none whitespace-nowrap"
                              >
                                {hud.levelIntro.requiredHits} Dokunuş
                              </span>
                            )}
                          </div>
                          <p
                            data-testid="unlock-ghost-message"
                            className="mt-1 text-[11px] sm:text-xs font-medium text-[var(--color-cream)] leading-snug break-words"
                          >
                            {hud.levelIntro.message}
                          </p>
                          {hud.levelIntro.poolNote && (
                            <p className="mt-0.5 text-[10px] font-semibold text-[var(--color-muted)] leading-snug break-words">
                              {hud.levelIntro.poolNote}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Variant 3: Level 6 All Ghosts (5 original sprites) & Group Intro Card */}
                  {hud.levelIntro.variant === 'group_unlock' && hud.levelIntro.groupGhosts && (
                    <div
                      className={`${
                        (hud.levelIntro.durationSec ?? 3.2) >= 3.8
                          ? 'swamp-unlock-banner-boss'
                          : 'swamp-unlock-banner-medium'
                      } swamp-panel relative rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3.5 text-center max-w-[min(372px,calc(100vw-20px))] sm:max-w-[520px] w-full`}
                    >
                      <button
                        type="button"
                        data-testid="dismiss-ghost-intro-btn"
                        aria-label="Bildirimi Kapat"
                        onClick={() => onDismissNewGhostUnlock?.()}
                        className="pointer-events-auto absolute top-2 right-2 w-7 h-7 rounded-lg bg-[var(--color-background)] border border-[var(--color-swamp)] text-[var(--color-cream)] hover:text-[var(--color-light)] hover:border-[var(--color-light)] flex items-center justify-center text-xs font-extrabold transition-colors cursor-pointer"
                      >
                        ✕
                      </button>
                      <div className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-background)] border border-[var(--color-swamp)] px-2.5 py-0.5 text-[10px] font-extrabold tracking-[0.14em] uppercase text-[var(--color-cream)]">
                        <span>{hud.levelIntro.badge}</span>
                      </div>
                      <div
                        data-testid="group-intro-title"
                        className="mt-1 font-display text-base sm:text-2xl font-bold text-[var(--color-light)] leading-tight pr-6 pl-6 break-words"
                      >
                        {hud.levelIntro.title}
                      </div>
                      <p
                        data-testid="group-intro-message"
                        className="mt-0.5 text-[11px] sm:text-xs font-medium text-[var(--color-cream)] leading-snug break-words"
                      >
                        {hud.levelIntro.message}
                      </p>

                      <div
                        className={`mt-2.5 grid gap-1.5 sm:gap-2 ${
                          hud.levelIntro.groupGhosts.length === 5
                            ? 'grid-cols-5'
                            : 'grid-cols-3'
                        }`}
                      >
                        {hud.levelIntro.groupGhosts.map((g) => (
                          <div
                            key={g.kind}
                            data-testid={`group-ghost-${g.kind}`}
                            className="rounded-xl bg-[var(--color-background)] border border-[var(--color-swamp)] px-1 py-1.5 flex flex-col items-center text-center min-w-0"
                          >
                            <div className="w-9 h-9 sm:w-12 sm:h-12 flex items-center justify-center">
                              <SwampGhostSprite kind={g.kind} className="w-full h-full" />
                            </div>
                            <div className="mt-1 text-[9px] sm:text-[10px] font-bold text-[var(--color-light)] leading-tight truncate w-full">
                              {g.name.replace(' Hayalet', '')}
                            </div>
                            <div className="mt-0.5 rounded bg-[var(--color-dark)] border border-[var(--color-swamp)] px-1 py-0.5 font-mono-num text-[9px] font-extrabold text-[var(--color-cream)] leading-none whitespace-nowrap">
                              {g.requiredHits}x
                            </div>
                            {g.note && (
                              <div className="mt-0.5 text-[9px] font-semibold text-[var(--color-muted)] leading-tight w-full truncate">
                                {g.note}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      {hud.levelIntro.poolNote && (
                        <p className="mt-1.5 text-[10px] font-semibold text-[var(--color-muted)] leading-snug break-words">
                          {hud.levelIntro.poolNote}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Variant 4: Special Boss Encounter Intro (Levels 10, 20, 30, 40, 50) */}
                  {hud.levelIntro.variant === 'boss_intro' && hud.levelIntro.ghostKind && (
                    <div className="swamp-unlock-banner-boss swamp-panel border-2 border-[var(--color-cream)] ring-2 ring-[#F87171]/45 relative rounded-2xl px-3.5 py-2.5 sm:px-5 sm:py-3.5 text-center max-w-[min(372px,calc(100vw-20px))] sm:max-w-[460px] w-full">
                      <button
                        type="button"
                        data-testid="dismiss-ghost-intro-btn"
                        aria-label="Bildirimi Kapat"
                        onClick={() => onDismissNewGhostUnlock?.()}
                        className="pointer-events-auto absolute top-2 right-2 w-7 h-7 rounded-lg bg-[var(--color-background)] border border-[var(--color-cream)] text-[var(--color-cream)] hover:text-[var(--color-light)] flex items-center justify-center text-xs font-extrabold transition-colors cursor-pointer"
                      >
                        ✕
                      </button>
                      <div className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-cream)] text-[var(--color-dark)] px-2.5 py-0.5 text-[10px] font-extrabold tracking-[0.14em] uppercase">
                        <Crown className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{hud.levelIntro.badge}</span>
                      </div>

                      <div className="mt-2 flex items-center gap-2.5 sm:gap-3.5 text-left pr-6">
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-cream)] flex items-center justify-center shrink-0 p-1.5">
                          <SwampGhostSprite
                            kind={hud.levelIntro.ghostKind}
                            className="w-full h-full"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div
                            data-testid="boss-intro-name"
                            className="font-display text-base sm:text-2xl font-bold text-[var(--color-light)] leading-tight break-words"
                          >
                            {hud.levelIntro.title}
                          </div>
                          {hud.levelIntro.bossHp !== undefined && (
                            <div
                              data-testid="boss-intro-hp"
                              className="mt-1 flex flex-wrap items-center gap-1.5"
                            >
                              <span className="inline-flex items-center gap-1 rounded-md bg-[var(--color-cream)] text-[var(--color-dark)] px-2 py-0.5 font-mono-num text-[10px] sm:text-xs font-extrabold leading-none">
                                {hud.levelIntro.bossHp} HP
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-md bg-[var(--color-background)] border border-[var(--color-cream)] px-2 py-0.5 font-mono-num text-[10px] sm:text-xs font-extrabold text-[var(--color-cream)] leading-none">
                                {hud.levelIntro.requiredHits} Başarılı Dokunuş
                              </span>
                            </div>
                          )}
                          <p
                            data-testid="boss-intro-message"
                            className="mt-1.5 text-[11px] sm:text-xs font-medium text-[var(--color-light)] leading-snug break-words"
                          >
                            {hud.levelIntro.message}
                          </p>
                          {hud.levelIntro.bossAttackWarning && (
                            <div
                              data-testid="boss-intro-attack-warning"
                              className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-[#7F1D1D]/55 border border-[#F87171]/70 px-2 py-0.5 text-[10px] sm:text-[11px] font-bold text-[#FECACA] leading-tight"
                            >
                              <span>{hud.levelIntro.bossAttackWarning}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STAGE 10C: COMPACT NON-BLOCKING SMART TUTORIAL PILL (Never obscures ghosts or touch hitboxes) */}
            {activeSmartTutorial && !hud.levelIntro && !hud.bossDefeat && (
              <div className="relative w-full h-0 overflow-visible pointer-events-none z-25">
                <div
                  key={`smart-tip-${activeSmartTutorial.id}`}
                  data-testid="smart-tutorial-pill"
                  data-tutorial-id={activeSmartTutorial.id}
                  aria-live="polite"
                  className="absolute top-1 inset-x-0 flex justify-center px-2 pointer-events-none"
                >
                  <div className="swamp-panel rounded-xl px-2.5 py-1.5 sm:px-3.5 sm:py-2 max-w-[min(360px,calc(100vw-20px))] w-full flex items-center gap-2.5 border-2 border-[var(--color-cream)]/85 shadow-lg">
                    <div className="w-10 h-10 rounded-lg bg-[var(--color-background)] border border-[var(--color-swamp)] flex items-center justify-center shrink-0 p-1">
                      <SwampGhostSprite
                        kind={activeSmartTutorial.kind}
                        className="w-full h-full"
                      />
                    </div>
                    <div className="min-w-0 flex-1 text-left">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] sm:text-xs font-extrabold text-[var(--color-light)] leading-none">
                          {activeSmartTutorial.title}
                        </span>
                        <span
                          data-testid="smart-tutorial-hits"
                          className="rounded bg-[var(--color-cream)] text-[var(--color-dark)] px-1.5 py-0.5 font-mono-num text-[9.5px] font-black leading-none whitespace-nowrap"
                        >
                          {activeSmartTutorial.requiredHits} Dokunuş
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10.5px] sm:text-[11px] font-medium text-[var(--color-cream)] leading-snug">
                        {activeSmartTutorial.shortTip}
                      </p>
                    </div>
                    {onDismissSmartTutorial && (
                      <button
                        type="button"
                        data-testid="dismiss-smart-tutorial-btn"
                        aria-label="İpucunu Kapat"
                        onClick={onDismissSmartTutorial}
                        className="pointer-events-auto w-6 h-6 rounded-md bg-[var(--color-background)] border border-[var(--color-swamp)] text-[var(--color-cream)] flex items-center justify-center text-[11px] font-bold shrink-0 cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* BOTTOM HUD BAR: Combo Indicator, Helper Companion, and Compact Non-Blocking In-Game Ability Bar */}
          <div className="w-full max-w-[1440px] mx-auto px-2.5 sm:px-5 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex flex-col gap-1.5">
            {/* Row 1: Combo (Left) & Active Helper Companion + Mobile Restart (Right) */}
            <div className="w-full flex items-end justify-between gap-2">
              <div className="flex flex-col items-start">
                {hud.comboBreakActive && hud.streak === 0 && (
                  <div
                    key={`combo-break-${hud.missedCount}`}
                    data-testid="hud-combo-break"
                    aria-live="polite"
                    className="mb-1 px-2 py-0.5 rounded-md bg-[var(--color-dark)] border border-[#FCA5A5]/70 font-mono-num text-[10px] sm:text-xs font-bold text-[#FCA5A5] whitespace-nowrap"
                  >
                    COMBO KIRILDI · x1
                  </div>
                )}

                <div
                  key={`combo-${hud.comboMultiplier}-${hud.comboLevelUpActive ? 1 : 0}`}
                  data-testid="hud-combo"
                  data-combo-tier={comboTier}
                  data-combo-mult={hud.comboMultiplier}
                  aria-live="polite"
                  className={`swamp-hud-box ${comboTierClass} ${comboMotionClass} rounded-xl px-2.5 py-1.5 sm:px-3.5 sm:py-2 flex items-center gap-2.5`}
                >
                  <div className="flex items-baseline gap-1 whitespace-nowrap">
                    <span
                      className={`text-[10px] sm:text-xs font-bold tracking-[0.12em] uppercase leading-none ${
                        hud.comboMultiplier >= 4 ? 'text-[var(--color-dark)]/80' : 'text-[var(--color-muted)]'
                      }`}
                    >
                      COMBO
                    </span>
                    <span
                      className={`font-mono-num text-base sm:text-xl font-extrabold leading-none tabular-nums ${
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

                  <span
                    className={`w-[1px] h-5 shrink-0 ${
                      hud.comboMultiplier >= 4 ? 'bg-[var(--color-dark)]/30' : 'bg-[var(--color-swamp)]/50'
                    }`}
                    aria-hidden="true"
                  />

                  <div className="flex flex-col items-center min-w-[66px] sm:min-w-[84px] gap-1">
                    <span
                      data-testid="hud-combo-progress"
                      className={`font-mono-num text-[10px] sm:text-xs font-bold leading-none whitespace-nowrap tabular-nums ${
                        hud.comboMultiplier >= 4 ? 'text-[var(--color-dark)]' : 'text-[var(--color-light)]'
                      }`}
                    >
                      {hud.comboNextThreshold !== null
                        ? `${hud.streak} / ${hud.comboNextThreshold}`
                        : `${hud.streak} · MAX!`}
                    </span>

                    <div className="h-1.5 w-full grid grid-cols-5 gap-1" aria-hidden="true">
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

              {/* Bottom-right HUD strip: Active Helper Companion + Mobile Restart */}
              <div className="flex items-end gap-1.5 sm:gap-2">
                {showHelperCompanion && hud.helperCompanion && (
                  <div
                    key={`helper-companion-${hud.helperCompanion.helperId}-${hud.helperCompanion.lastAutoCatchTick}`}
                    data-testid="hud-helper-companion"
                    data-helper-id={hud.helperCompanion.helperId}
                    data-helper-level={hud.helperCompanion.level}
                    data-helper-taps={hud.helperCompanion.validTapCount}
                    data-helper-interval={hud.helperCompanion.effectiveTapInterval}
                    data-helper-catches={hud.helperCompanion.autoCatchCount}
                    aria-label={`${hud.helperCompanion.name} Seviye ${hud.helperCompanion.level} (${hud.helperCompanion.validTapCount}/${hud.helperCompanion.effectiveTapInterval})`}
                    className={`pointer-events-none swamp-hud-box rounded-xl px-2 py-1 sm:px-2.5 sm:py-1.5 flex items-center gap-2 transition-transform duration-150 ${
                      hud.helperCompanion.flashActive
                        ? 'ring-2 ring-[var(--color-cream)] scale-[1.03]'
                        : hud.helperCompanion.level >= 5
                        ? 'ring-1 ring-[#F6C844]/75'
                        : ''
                    }`}
                  >
                    <div
                      className={`relative w-8 h-8 sm:w-10 sm:h-10 shrink-0 rounded-lg bg-[var(--color-background)]/85 border p-0.5 flex items-center justify-center ${
                        hud.helperCompanion.level >= 4
                          ? 'border-[#F6C844]/85'
                          : 'border-[var(--color-swamp)]/80'
                      }`}
                    >
                      <img
                        src={hud.helperCompanion.spritePath}
                        alt={hud.helperCompanion.name}
                        draggable={false}
                        className="w-full h-full object-contain select-none"
                      />
                    </div>
                    <div className="flex flex-col items-start min-w-[66px] sm:min-w-[82px] gap-0.5">
                      <div className="w-full flex items-center justify-between gap-1.5 leading-none">
                        <span className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-[var(--color-cream)] truncate max-w-[68px] sm:max-w-[92px]">
                          {hud.helperCompanion.name.replace(' Hayaleti', '').replace(' Hayalet', '')}
                        </span>
                        <span
                          className={`rounded border px-1 py-0.5 font-mono-num text-[8.5px] sm:text-[9px] font-extrabold whitespace-nowrap ${
                            hud.helperCompanion.level >= 5
                              ? 'bg-[#F6C844] border-[#26180E] text-[#26180E]'
                              : 'bg-[var(--color-background)] border-[var(--color-swamp)] text-[var(--color-light)]'
                          }`}
                        >
                          Sv.{hud.helperCompanion.level}
                        </span>
                      </div>
                      <div className="w-full flex items-center justify-between gap-1.5 font-mono-num text-[9.5px] sm:text-[10.5px] font-extrabold leading-none tabular-nums">
                        <span
                          data-testid="hud-helper-progress-text"
                          className="text-[var(--color-light)] whitespace-nowrap"
                        >
                          {hud.helperCompanion.validTapCount}/{hud.helperCompanion.effectiveTapInterval}
                        </span>
                        {hud.helperCompanion.autoCatchCount > 0 && (
                          <span
                            data-testid="hud-helper-catch-count"
                            className="text-[var(--color-cream)] whitespace-nowrap"
                          >
                            +{hud.helperCompanion.autoCatchCount}
                          </span>
                        )}
                      </div>
                      <div
                        className="w-full h-1.5 rounded-full bg-[var(--color-background)] overflow-hidden"
                        role="progressbar"
                        aria-label="Yardımcı hayalet dokunuş sayacı"
                        aria-valuenow={hud.helperCompanion.validTapCount}
                        aria-valuemin={0}
                        aria-valuemax={Math.max(1, hud.helperCompanion.effectiveTapInterval)}
                      >
                        <div
                          className="h-full rounded-full bg-[var(--color-cream)] transition-[width] duration-150"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(
                                (hud.helperCompanion.validTapCount /
                                  Math.max(1, hud.helperCompanion.effectiveTapInterval)) *
                                  100
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                )}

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
            </div>

            {/* Row 2: COMPACT NON-BLOCKING IN-GAME ABILITY BAR (Strictly visible ONLY when phase === 'playing') */}
            {hud.phase === 'playing' && onActivateAbility && (
              <div className="w-full flex flex-col items-center gap-1 pointer-events-none">
                {abilityNotice && (
                  <div
                    role="status"
                    data-testid="hud-ability-notice"
                    className="rounded-lg bg-[var(--color-dark)]/92 border border-[var(--color-cream)]/80 px-2.5 py-0.5 text-[10px] sm:text-[11px] font-bold text-[var(--color-cream)] shadow"
                  >
                    {abilityNotice}
                  </div>
                )}
                <div
                  data-testid="hud-ability-bar"
                  role="toolbar"
                  aria-label="Aktif yetenek çubuğu"
                  className="pointer-events-auto inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-2xl border-2 border-[#26180E] bg-[#162722]/88 px-2 py-1 shadow-[0_3px_0_rgba(12,20,17,0.75)] backdrop-blur-[2px]"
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
                    const onCooldown = cooldownSec > 0.05;
                    const hasStock = hud.isAdminTest || charges > 0;
                    const canTrigger = hasStock && !isActive && !onCooldown && !capReached;

                    return (
                      <button
                        key={abilityId}
                        type="button"
                        tabIndex={-1}
                        data-testid={`ability-btn-${abilityId}`}
                        data-charges={charges}
                        data-active={isActive ? 'true' : 'false'}
                        data-cooldown={Math.ceil(cooldownSec)}
                        data-used={used}
                        data-max-uses={maxUses}
                        onClick={(e) => {
                          e.stopPropagation();
                          e.currentTarget.blur();
                          onActivateAbility(abilityId);
                        }}
                        title={`${def.name} (${def.durationSec} sn) · Stok: ${charges}`}
                        aria-label={`${def.name}, stok ${charges}`}
                        className={`relative flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 flex-col items-center justify-center rounded-xl border-2 transition-transform cursor-pointer select-none ${
                          isActive
                            ? 'border-[#FDE047] bg-gradient-to-b from-[#356354] to-[#1E4036] ring-2 ring-[#FDE047]/65 scale-105'
                            : canTrigger
                            ? 'border-[#26180E] bg-gradient-to-b from-[#EBD5AB] to-[#CCA974] hover:brightness-105 active:scale-95 shadow-[0_2px_0_#26180E]'
                            : 'border-[#26180E]/75 bg-[#2A3D36]/80 opacity-65'
                        }`}
                      >
                        <ShopItemArt
                          itemId={abilityId}
                          dimmed={!hasStock || capReached}
                          className="h-8 w-8 sm:h-9 sm:w-9"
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

                        {/* Active duration or cooldown countdown pill */}
                        {isActive ? (
                          <span className="pointer-events-none absolute -top-1.5 left-1/2 -translate-x-1/2 rounded bg-[#FDE047] border border-[#26180E] px-1 font-mono-num text-[9px] font-black leading-tight text-[#26180E] whitespace-nowrap">
                            {activeSec.toFixed(1)}s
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
              </div>
            )}
          </div>

          {/* SHORT FLAT MATTE BOSS DEFEATED CELEBRATION BANNER */}
          {hud.bossDefeat && (
            <div
              key={`boss-defeat-${hud.bossDefeat.level}`}
              data-testid="boss-defeated-banner"
              aria-live="polite"
              className="fixed inset-0 flex items-start justify-center pt-[19vh] sm:pt-[21vh] px-5 pointer-events-none"
            >
              <div className="swamp-level-banner swamp-panel relative rounded-2xl px-7 py-4 sm:px-10 sm:py-5 text-center max-w-xs sm:max-w-sm">
                <p className="text-[11px] font-bold tracking-[0.22em] uppercase text-[var(--color-cream)]">
                  {hud.bossDefeat.name}
                </p>
                <div className="mt-1 font-display text-3xl sm:text-4xl font-bold text-[var(--color-light)] leading-tight">
                  BOSS YENİLDİ
                </div>
                <div className="swamp-level-divider mx-auto my-2 h-[3px] w-20 rounded-full bg-[var(--color-cream)]" />
                <p
                  data-testid="boss-defeated-reward"
                  className="font-mono-num text-base sm:text-lg font-extrabold text-[var(--color-cream)]"
                >
                  +{formatScore(hud.bossDefeat.rewardPoints)} Puan
                </p>
                <p className="mt-1 font-mono-num text-xs font-semibold text-[var(--color-light)]">
                  {hud.bossDefeat.nextLevel !== null
                    ? `Level ${hud.bossDefeat.nextLevel} Başlıyor`
                    : hud.bossDefeat.level <= MAX_PLAYABLE_RELEASE_LEVEL
                    ? `Level ${hud.bossDefeat.level} Tamamlandı · İlk Bölüm Bitti!`
                    : 'Level 50 Tamamlandı · Oyun Bitti!'}
                </p>
              </div>
            </div>
          )}

        </>
      )}

      {/* TITLE SCREEN OVERLAY */}
      {hud.phase === 'title' && (
        <div
          data-testid="title-screen-overlay"
          className="fixed inset-0 z-20 flex flex-col items-center justify-between overflow-hidden bg-[#071217] pointer-events-auto"
        >
          {/* Full-screen Armored Hero Night Swamp Key Art Backdrop */}
          <div
            data-testid="title-hero-backdrop"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden bg-[#071217]"
          >
            {/* Ambient side fill on wider tablet/desktop viewports so portrait hero is never cropped */}
            <img
              src={swampHeroMenuBg}
              alt=""
              referrerPolicy="no-referrer"
              className="hidden sm:block absolute inset-0 h-full w-full object-cover scale-110 blur-2xl opacity-45"
            />
            {/* Primary crisp hero artwork centered cleanly across mobile & desktop */}
            <img
              data-testid="title-hero-backdrop-img"
              src={swampHeroMenuBg}
              alt="Swamp Ghost Zırhlı Kahraman ve Bataklık Hayaletleri"
              referrerPolicy="no-referrer"
              className="relative mx-auto h-full w-full object-cover object-[50%_28%] sm:max-w-[540px] sm:object-contain sm:object-center drop-shadow-[0_0_48px_rgba(0,0,0,0.85)]"
            />
            {/* Smooth multi-stop top sky scrim blending seamlessly into the upper swamp canopy */}
            <div className="absolute inset-x-0 top-0 h-[28%] bg-gradient-to-b from-[#071319] via-[#091A22]/88 via-45% to-transparent" />
            {/* Bottom scrim over the misty swamp water for difficulty panel & CTA contrast */}
            <div className="absolute inset-x-0 bottom-0 h-[44%] bg-gradient-to-t from-[#050E13]/95 via-[#061218]/65 to-transparent" />
          </div>

          {/* Foreground Interactive Menu Column (Mobile-First Portrait Frame) */}
          <div className="relative z-10 flex h-full w-full max-w-[500px] flex-col items-center justify-between px-2.5 pt-2.5 pb-2.5 sm:px-4 sm:pt-4 sm:pb-4">
            {/* TOP BAR: Sol üst Profil + Sıralama | Sağ üst Altın + XP + Ses */}
            <header
              data-testid="title-top-bar"
              className="w-full flex items-center justify-between gap-1.5"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  data-testid="open-profile-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenProfile();
                  }}
                  aria-label="Oyuncu Profili"
                  className="h-9 sm:h-10 px-1.5 sm:px-3 rounded-xl border border-[#72B5A8]/45 bg-[#11242B]/88 backdrop-blur-xs shadow-[0_2px_0_rgba(5,12,16,0.85)] flex items-center gap-1 sm:gap-1.5 cursor-pointer max-w-[94px] sm:max-w-[165px] hover:border-[#EFE2C4] active:scale-95 transition-all"
                >
                  <UserIcon className="w-3.5 h-3.5 text-[#EFE2C4] shrink-0" aria-hidden="true" />
                  <span className="text-[11px] sm:text-xs font-bold text-[#F3F8F5] truncate">
                    {profile.username}
                  </span>
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isSignedIn ? 'bg-[#6EE7B7]' : 'bg-[#94A3B8]'
                    }`}
                    title={isSignedIn ? 'Online Hesap' : 'Misafir'}
                  />
                </button>

                <button
                  type="button"
                  data-testid="open-leaderboard-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenLeaderboard(selectedDifficulty);
                  }}
                  aria-label="Online Sıralama"
                  className="h-9 sm:h-10 px-1.5 sm:px-3 rounded-xl border border-[#72B5A8]/45 bg-[#11242B]/88 backdrop-blur-xs shadow-[0_2px_0_rgba(5,12,16,0.85)] flex items-center gap-1 cursor-pointer whitespace-nowrap hover:border-[#EFE2C4] active:scale-95 transition-all"
                >
                  <Trophy className="w-3.5 h-3.5 text-[#FACC15] shrink-0" aria-hidden="true" />
                  <span className="text-[11px] sm:text-xs font-bold text-[#F3F8F5]">
                    Sıralama
                  </span>
                </button>

                {canAccessAdmin && onOpenAdminPanel && (
                  <button
                    type="button"
                    data-testid="open-admin-panel-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onOpenAdminPanel();
                    }}
                    aria-label="Admin Test Paneli"
                    className="h-9 sm:h-10 px-2 rounded-xl border border-[#FACC15]/50 bg-[#1B2B2E]/90 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#FACC15] shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline text-[11px] font-bold text-[#FDE68A]">
                      Admin
                    </span>
                  </button>
                )}

                {!isOnline && (
                  <span
                    title="Çevrimdışı"
                    className="h-9 px-2 rounded-xl bg-[#11242B]/90 border border-[#FACC15]/60 text-[#FDE68A] flex items-center"
                  >
                    <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div
                  data-testid="title-wallet-summary"
                  className="h-9 sm:h-10 px-2 sm:px-2.5 rounded-xl border border-[#72B5A8]/45 bg-[#11242B]/88 backdrop-blur-xs shadow-[0_2px_0_rgba(5,12,16,0.85)] flex items-center gap-1.5 sm:gap-2 font-mono-num text-[11px] sm:text-xs font-extrabold whitespace-nowrap"
                >
                  <button
                    type="button"
                    data-testid="title-add-coins-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onOpenGoldOptions();
                    }}
                    title="Ortak Altın Cüzdanı"
                    aria-label="Ortak Altın Cüzdanını Aç"
                    className="inline-flex items-center gap-1 text-[#FDE68A] hover:text-[#FACC15] transition-colors cursor-pointer"
                  >
                    <Coins className="w-3.5 h-3.5 text-[#FACC15] shrink-0" aria-hidden="true" />
                    <span data-testid="title-coins">{formatScore(profile.totalCoins)}</span>
                  </button>
                  <span className="text-[#5E8C84]" aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#E6F4F1]" title="Mevcut XP">
                    <Sparkles className="w-3 h-3 text-[#67E8F9] shrink-0" aria-hidden="true" />
                    <span data-testid="title-xp">{formatScore(profile.totalXp)} XP</span>
                  </span>
                </div>

                <button
                  type="button"
                  data-testid="title-mute-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleMute();
                  }}
                  aria-label={muted ? 'Sesi Aç' : 'Sesi Kapat'}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-[#72B5A8]/45 bg-[#11242B]/88 backdrop-blur-xs shadow-[0_2px_0_rgba(5,12,16,0.85)] flex items-center justify-center cursor-pointer shrink-0 hover:border-[#EFE2C4] active:scale-95 transition-all"
                >
                  <SoundIcon muted={muted} />
                </button>
              </div>
            </header>

            {/* UPPER-MIDDLE: SWAMP GHOST Logo sits cleanly in starry sky above hero hood */}
            <div className="mt-1 sm:mt-1.5 flex flex-col items-center pointer-events-none select-none">
              <SwampTitleEmblem className="w-[186px] sm:w-[248px] h-auto drop-shadow-[0_4px_14px_rgba(0,0,0,0.85)]" />
            </div>

            {/* OPEN HERO SHOWCASE SPACER: Keeps armored hero, staff, lantern & ghosts unobstructed */}
            <div
              data-testid="title-hero-clear-zone"
              aria-hidden="true"
              className="flex-1 min-h-[150px] sm:min-h-[210px] w-full pointer-events-none"
            />

            {/* BOTTOM SECTION: ZORLUK SEVİYESİ + Başlat + Hayalet Dükkânı (NO Gardırop) */}
            <div
              data-testid="title-bottom-controls"
              className="w-full flex flex-col items-center gap-2 sm:gap-2.5"
            >
              {/* 5-Difficulty Selector Panel */}
              <section
                aria-label="Zorluk seviyesi seçimi"
                className={`w-full rounded-2xl border bg-[#0B1A22]/84 backdrop-blur-[4px] p-2.5 sm:p-3 text-left transition-all ${
                  difficultySelectionWarning
                    ? 'border-[#FACC15] shadow-[0_0_24px_rgba(250,204,21,0.32),0_6px_22px_rgba(0,0,0,0.55)]'
                    : 'border-[#72B5A8]/40 shadow-[0_6px_22px_rgba(0,0,0,0.55)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#DCEBE5]">
                    ZORLUK SEVİYESİ
                  </span>
                  <span
                    data-testid="selected-difficulty-multiplier"
                    className="font-mono-num text-[11px] sm:text-xs font-extrabold text-[#FDE68A]"
                  >
                    {selectedDiffProfile
                      ? `Skor Çarpanı: ${selectedDiffProfile.shortTag}`
                      : 'Zorluk Seçilmedi'}
                  </span>
                </div>

                <div
                  role="radiogroup"
                  aria-label="Zorluk seviyeleri"
                  className="grid grid-cols-5 gap-1 sm:gap-1.5"
                >
                  {DIFFICULTY_ORDER.map((diffId) => {
                    const prof = DIFFICULTY_PROFILES[diffId];
                    const isSelected = activeTitleDifficulty === diffId;
                    return (
                      <button
                        key={diffId}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        data-testid={`difficulty-btn-${diffId}`}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onSelectDifficulty(diffId);
                        }}
                        className={`min-h-[44px] rounded-xl px-0.5 py-1.5 sm:px-1.5 sm:py-2 text-center transition-all cursor-pointer border-2 focus-visible:outline-2 focus-visible:outline-[#FDE68A] ${
                          isSelected
                            ? 'bg-gradient-to-b from-[#F5E9CE] to-[#E2CCA1] text-[#142322] border-[#FACC15] shadow-[0_0_12px_rgba(250,204,21,0.38),0_2px_0_#142322] -translate-y-0.5'
                            : 'bg-[#142831]/85 text-[#D8EAE4] border-[#3F6B66]/65 hover:border-[#94D3C6]'
                        }`}
                      >
                        <div className="text-[9px] sm:text-[11px] font-black leading-tight tracking-tight">
                          {prof.label}
                        </div>
                        <div
                          className={`font-mono-num text-[9px] sm:text-[11px] font-extrabold mt-0.5 ${
                            isSelected ? 'text-[#142322]' : 'text-[#FDE68A]'
                          }`}
                        >
                          {prof.shortTag}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {difficultySelectionWarning ? (
                  <p
                    role="alert"
                    data-testid="difficulty-required-warning"
                    className="mt-2 rounded-lg bg-[#3A270B]/92 border border-[#FACC15]/80 px-2.5 py-1.5 text-[11px] sm:text-xs font-extrabold text-[#FEF08A] leading-snug text-center"
                  >
                    {difficultySelectionWarning}
                  </p>
                ) : selectedDiffProfile ? (
                  <p
                    data-testid="selected-difficulty-description"
                    className="mt-2 rounded-lg bg-[#081319]/75 border border-[#3F6B66]/45 px-2.5 py-1.5 text-[10.5px] sm:text-xs text-[#D8EAE4] leading-snug line-clamp-2"
                  >
                    <strong className="text-[#FDE68A] mr-1">
                      {selectedDiffProfile.label}:
                    </strong>
                    {selectedDiffProfile.description}
                  </p>
                ) : (
                  <p
                    data-testid="selected-difficulty-description"
                    className="mt-2 rounded-lg bg-[#081319]/75 border border-[#3F6B66]/45 px-2.5 py-1.5 text-[10.5px] sm:text-xs text-[#C8DFD7] leading-snug text-center"
                  >
                    Başlamak için yukarıdan bir zorluk seviyesi seç.
                  </p>
                )}
              </section>

              {/* Prominent Primary Start CTA */}
              <button
                type="button"
                data-start="true"
                data-testid="start-game-btn"
                data-ready={selectedDiffProfile ? 'true' : 'false'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onStart();
                }}
                className={`w-full max-w-[300px] min-h-[48px] sm:min-h-[52px] px-6 py-2.5 rounded-2xl border-2 border-[#172826] font-black text-base sm:text-lg tracking-wide flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FDE68A] ${
                  selectedDiffProfile
                    ? 'bg-gradient-to-b from-[#F7EBD1] to-[#E1C899] text-[#142423] shadow-[0_4px_0_#0D1B1C,0_0_20px_rgba(103,232,249,0.22)] hover:brightness-105 active:translate-y-0.5'
                    : 'bg-gradient-to-b from-[#B9C5BE] to-[#8F9E96] text-[#1C2C2A] opacity-90 shadow-[0_3px_0_#0D1B1C]'
                }`}
              >
                <PlayIcon />
                <span>
                  {selectedDiffProfile
                    ? `Başlat (${selectedDiffProfile.label})`
                    : 'Başlat'}
                </span>
              </button>

              {/* Bottom Utility Bar: Hayalet Dükkânı + Existing Systems (NO Gardırop) */}
              <div className="w-full flex items-center justify-center gap-1.5 sm:gap-2">
                {onOpenShop && (
                  <button
                    type="button"
                    data-testid="open-shop-title-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onOpenShop();
                    }}
                    className="h-11 flex-1 max-w-[186px] px-3 rounded-xl border border-[#84C7B9]/55 bg-[#12272F]/90 hover:bg-[#19353F] text-[#F4F8F5] shadow-[0_2px_0_#071115] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-all active:scale-95"
                  >
                    <Store className="w-4 h-4 text-[#FACC15] shrink-0" aria-hidden="true" />
                    <span>Hayalet Dükkânı</span>
                  </button>
                )}

                {onOpenProgression && (
                  <button
                    type="button"
                    data-testid="open-progression-title-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onOpenProgression();
                    }}
                    title="Koleksiyon, Görevler ve Sandıklar"
                    aria-label="Koleksiyon"
                    className="relative h-11 px-2.5 sm:px-3 rounded-xl border border-[#72B5A8]/45 bg-[#12272F]/88 hover:bg-[#19353F] text-[#E6F4F1] shadow-[0_2px_0_#071115] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-all active:scale-95"
                  >
                    <BookOpen className="w-4 h-4 text-[#67E8F9] shrink-0" aria-hidden="true" />
                    <span className="hidden xs:inline sm:inline">Koleksiyon</span>
                    {progressionBadgeCount > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-[#071115] bg-[#EF4444] px-1 font-mono-num text-[9px] font-black text-white">
                        {progressionBadgeCount}
                      </span>
                    )}
                  </button>
                )}

                {onOpenDailyLogin && (
                  <button
                    type="button"
                    data-testid="open-daily-login-title-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onOpenDailyLogin();
                    }}
                    title="Günlük Giriş Ödülleri"
                    aria-label="Günlük Giriş Ödüllerini Aç"
                    className="relative w-11 h-11 rounded-xl border border-[#72B5A8]/45 bg-[#12272F]/88 hover:bg-[#19353F] shadow-[0_2px_0_#071115] flex items-center justify-center cursor-pointer shrink-0 transition-all active:scale-95"
                  >
                    <Gift className="w-4 h-4 text-[#FACC15]" aria-hidden="true" />
                    {dailyLoginAvailable && (
                      <span
                        data-testid="daily-login-badge-dot"
                        className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border border-[#071115] bg-[#EF4444]"
                      />
                    )}
                  </button>
                )}

                {onOpenSettings && (
                  <button
                    type="button"
                    data-testid="open-settings-title-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onOpenSettings();
                    }}
                    title="Ayarlar"
                    aria-label="Ayarları Aç"
                    className="w-11 h-11 rounded-xl border border-[#72B5A8]/45 bg-[#12272F]/88 hover:bg-[#19353F] shadow-[0_2px_0_#071115] flex items-center justify-center cursor-pointer shrink-0 transition-all active:scale-95"
                  >
                    <Settings className="w-4 h-4 text-[#DCEBE5]" aria-hidden="true" />
                  </button>
                )}

                {onOpenTutorialGuide && (
                  <button
                    type="button"
                    data-testid="open-tutorial-guide-title-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onOpenTutorialGuide();
                    }}
                    title="Rehber"
                    aria-label="Rehberi Aç"
                    className="w-11 h-11 rounded-xl border border-[#72B5A8]/45 bg-[#12272F]/88 hover:bg-[#19353F] shadow-[0_2px_0_#071115] flex items-center justify-center cursor-pointer shrink-0 transition-all active:scale-95"
                  >
                    <HelpCircle className="w-4 h-4 text-[#94D3C6]" aria-hidden="true" />
                  </button>
                )}
              </div>

              {pendingCount > 0 && (
                <p className="text-[10px] font-mono-num text-[#FDE68A] text-center">
                  Gönderilmeyi bekleyen {pendingCount} çevrimdışı skor var
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PAUSED MODAL — Hidden while any sub-modal is open */}
      {hud.phase === 'paused' &&
        !goldOptionsOpen &&
        !levelCompleteOpen &&
        !shopOpen &&
        !progressionOpen &&
        !dailyLoginOpen &&
        !settingsOpen &&
        !tutorialGuideOpen &&
        !parentalGateOpen && (
        <div
          className="fixed inset-0 flex items-center justify-center p-5 pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-title"
        >
          <div className="swamp-panel w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl p-6 sm:p-7 text-center">
            <h2
              id="pause-title"
              className="font-display text-2xl sm:text-3xl font-bold text-[var(--color-light)]"
            >
              Oyun Duraklatıldı
            </h2>
            <p className="mt-1 font-mono-num text-xs font-bold text-[var(--color-cream)]">
              {activeDiffProfile.label} · {activeDiffProfile.shortTag}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 text-sm text-[var(--color-muted)] font-mono-num">
              <div className="rounded-xl bg-[var(--color-background)] px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-[var(--color-muted)]">
                  Level
                </div>
                <div className="text-lg font-bold text-[var(--color-cream)] mt-0.5">{hud.level}</div>
              </div>
              <div className="rounded-xl bg-[var(--color-background)] px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-[var(--color-muted)]">
                  Kalan Süre
                </div>
                <div className="text-lg font-bold text-[var(--color-light)] mt-0.5">
                  {hud.timeRemaining}s
                </div>
              </div>
              <div className="rounded-xl bg-[var(--color-background)] px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-[var(--color-muted)]">
                  Toplam Skor
                </div>
                <div className="text-lg font-bold text-[var(--color-light)] mt-0.5">
                  {formatScore(hud.score)}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--color-background)] px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-[var(--color-muted)]">
                  Seviye EXP
                </div>
                <div className="text-base sm:text-lg font-bold text-[var(--color-cream)] mt-0.5">
                  {hud.isMaxLevel
                    ? 'SON SEVİYE'
                    : `${formatScore(hud.levelXp)} / ${formatScore(hud.levelRequiredXp)}`}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onResume();
                }}
                className="swamp-btn-primary w-full min-h-[48px] px-6 py-2.5 rounded-xl font-bold text-base cursor-pointer whitespace-nowrap"
              >
                Devam Et
              </button>
              {onOpenShop && (
                <button
                  type="button"
                  data-testid="pause-open-shop-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenShop();
                  }}
                  className="swamp-btn-secondary w-full min-h-[46px] px-3 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap border-[var(--color-cream)]/70"
                >
                  <Store className="w-4 h-4 text-[#FACC15] shrink-0" aria-hidden="true" />
                  <span>Hayalet Dükkânı</span>
                </button>
              )}
              {onOpenProgression && (
                <button
                  type="button"
                  data-testid="pause-open-progression-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenProgression();
                  }}
                  className="relative swamp-btn-secondary w-full min-h-[46px] px-3 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap border-[var(--color-cream)]/70"
                >
                  <BookOpen className="w-4 h-4 text-[#FACC15] shrink-0" aria-hidden="true" />
                  <span>Koleksiyon, Görevler ve Sandıklar</span>
                  {progressionBadgeCount > 0 && (
                    <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#EF4444] px-1.5 font-mono-num text-[10px] font-black text-white">
                      {progressionBadgeCount}
                    </span>
                  )}
                </button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="pause-sound-toggle"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleMute();
                  }}
                  className="swamp-btn-secondary w-full min-h-[46px] px-3 py-2.5 rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <SoundIcon muted={muted} />
                  <span>{muted ? 'Ses: Kapalı' : 'Ses: Açık'}</span>
                </button>
                {onToggleEffectsEnabled && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={effectsEnabled}
                    data-testid="pause-effects-toggle"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onToggleEffectsEnabled();
                    }}
                    className="swamp-btn-secondary w-full min-h-[46px] px-3 py-2.5 rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles
                      className={`w-4 h-4 shrink-0 ${effectsEnabled ? 'text-[#FACC15]' : 'opacity-50'}`}
                      aria-hidden="true"
                    />
                    <span>{effectsEnabled ? 'Efekt: Açık' : 'Efekt: Kapalı'}</span>
                  </button>
                )}
              </div>
              {(onOpenSettings || onOpenTutorialGuide) && (
                <div className="grid grid-cols-2 gap-2">
                  {onOpenSettings && (
                    <button
                      type="button"
                      data-testid="pause-open-settings-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onOpenSettings();
                      }}
                      className="swamp-btn-secondary w-full min-h-[44px] px-3 py-2 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Settings className="w-4 h-4 text-[var(--color-cream)] shrink-0" aria-hidden="true" />
                      <span>Ayarlar</span>
                    </button>
                  )}
                  {onOpenTutorialGuide && (
                    <button
                      type="button"
                      data-testid="pause-open-guide-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onOpenTutorialGuide();
                      }}
                      className="swamp-btn-secondary w-full min-h-[44px] px-3 py-2 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <HelpCircle className="w-4 h-4 text-[#FACC15] shrink-0" aria-hidden="true" />
                      <span>Rehber</span>
                    </button>
                  )}
                </div>
              )}
              {canAccessAdmin && onOpenAdminPanel && (
                <button
                  type="button"
                  data-testid="pause-open-admin-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenAdminPanel();
                  }}
                  className="swamp-btn-secondary w-full min-h-[46px] px-5 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap border-[var(--color-cream)]/70"
                >
                  <ShieldCheck className="w-4 h-4 text-[var(--color-cream)] shrink-0" aria-hidden="true" />
                  <span>Admin Test Paneli</span>
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                className="swamp-btn-secondary w-full min-h-[46px] px-6 py-2.5 rounded-xl font-semibold text-sm cursor-pointer whitespace-nowrap"
              >
                Yeniden Başlat
              </button>
              {onReturnToMap && !hud.isAdminTest && (
                <button
                  type="button"
                  data-testid="pause-return-map-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onReturnToMap();
                  }}
                  className="swamp-btn-secondary w-full min-h-[46px] px-5 py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <MapIcon className="w-4 h-4 text-[var(--color-cream)] shrink-0" aria-hidden="true" />
                  <span>Haritaya Dön</span>
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onReturnToTitle();
                }}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold text-[var(--color-cream)] hover:text-[var(--color-light)] transition-colors cursor-pointer whitespace-nowrap"
              >
                Ana Ekran
              </button>
            </div>
          </div>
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
                  XP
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
