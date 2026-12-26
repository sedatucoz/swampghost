import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AdminTestPanel } from './components/AdminTestPanel';
import { DailyLoginModal } from './components/DailyLoginModal';
import { DragonOfferModal } from './components/DragonOfferModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameHud } from './components/GameHud';
import {
  GhostShopModal,
  type PremiumShopTabId,
  type ShopActionOutcome,
  type ShopChestRevealItem,
} from './components/GhostShopModal';
import { GoldOptionsModal, REWARDED_AD_GOLD_BONUS } from './components/GoldOptionsModal';
import { HelperEvolutionDetailModal } from './components/HelperEvolutionDetailModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { LevelCompleteCelebration } from './components/LevelCompleteCelebration';
import {
  LevelCompleteModal,
  type LevelCompleteModalData,
} from './components/LevelCompleteModal';
import { LevelItemGiftModal } from './components/LevelItemGiftModal';
import { InGameGhostIntroNotice } from './components/InGameGhostIntroNotice';
import { InteractiveTutorialOverlay } from './components/InteractiveTutorialOverlay';
import { StartConfirmModal } from './components/StartConfirmModal';
import { DifficultyIntroPlayer } from './components/DifficultyIntroPlayer';
import { OpeningCinematicPlayer } from './components/OpeningCinematicPlayer';
import {
  ParentalGateModal,
  type ParentalGateMode,
} from './components/ParentalGateModal';
import { PhoenixOfferModal } from './components/PhoenixOfferModal';
import { ProfileModal } from './components/ProfileModal';
import {
  ProgressionHubModal,
  type ProgressionHubTab,
} from './components/ProgressionHubModal';
import { SettingsModal } from './components/SettingsModal';
import { SwampCrystalIcon } from './components/ShopItemArt';
import { SmartTutorialGuideModal } from './components/SmartTutorialGuideModal';
import {
  type LevelCompletedEvent,
  SwampCanvas,
  type SwampCanvasHandle,
} from './components/SwampCanvas';
import { WorldMapView } from './components/WorldMapView';
import {
  ABILITY_DEFINITIONS,
  type AbilityId,
  buildAbilityHudSnapshot,
  createInitialAbilityRuntimeState,
} from './game/abilities';
import { resolveActiveMusicState, swampAudio } from './game/audio';
import { computeHomeDockBadges } from './game/homeDockBadges';
import { resolvePerformanceProfile } from './game/performanceProfile';
import {
  createPendingArenaLaunch,
  type PendingArenaLaunch,
  resolveMainMenuStartAction,
  resolveMapLevelSelectAction,
  resolvePostDifficultyIntroAction,
  resolvePostOpeningIntroAction,
  shouldShowStartConfirmBetweenLevels,
} from './game/startFlow';
import {
  isEffectId,
  loadVisualSettings,
  saveVisualSettings,
  type VisualSettingsState,
} from './game/cosmetics';
import {
  type ActiveLivesByDifficultyState,
  type AnyShopChestType,
  claimDailyFreeGiftDeal,
  claimWeeklyCrystalQuest,
  computeMaxLifeCapacity,
  createInitialActiveLivesState,
  createInitialSwampCrystalWallet,
  creditCrystalsToWallet,
  type DailyDealActionResult,
  type DailyMixedDealOffer,
  getBossVictoryCrystalReward,
  getMagicItemPackOptions,
  getSpecialOffersCatalog,
  loadActiveLivesByDifficulty,
  loadPermanentExtraLifeState,
  loadSwampCrystalWallet,
  type MagicItemPackQuantity,
  openAllPremiumShopChestsOfType,
  openPremiumShopChest,
  type PermanentExtraLifeState,
  type PremiumShopChestType,
  purchaseDailyCrystalDeal,
  purchaseDailyDiscountDeal,
  purchaseDailyMixedDeal,
  type PurchaseDailyMixedDealResult,
  purchaseShopChestMultiBuy,
  purchaseSpecialOffer,
  recordCurrentLivesForDifficulty,
  recordWeeklyQuestGameplayProgress,
  resolveStartingLivesForLevel,
  saveActiveLivesByDifficulty,
  savePermanentExtraLifeState,
  saveSwampCrystalWallet,
  SHOP_CHEST_OFFERS,
  SPECIAL_ACHIEVEMENT_CRYSTAL_BONUS,
  type SpecialOfferActionResult,
  spendCrystalsFromWallet,
  type SwampCrystalWalletState,
  syncCrystalWalletWithTrustedTime,
  upgradeCatalogHelperStage,
  type WeeklyCrystalQuestDefinition,
} from './game/crystalAndShopSystem';
import {
  DIFFICULTY_ORDER,
  type DifficultyId,
  getDifficultyMultiplier,
  getMaxEscapedGhosts,
  normalizeActiveDifficultyId,
  resolveDifficultyId,
} from './game/difficulty';
import {
  type AdminFreePurchaseRequest,
  type AdminFreePurchaseResult,
  type AdminSandboxBundle,
  adminSandboxGrantFreePurchase,
  adminSandboxSelectHelper,
  adminSandboxSetHelperEnabled,
  adminSandboxSetHelperLevel,
  createAdminSandboxBundle,
  switchAdminSandboxDifficulty,
  unlockAllAdminSandboxContent,
} from './game/adminSandbox';
import {
  type CatalogHelperId,
  type DailyDealQuantity,
  DRAGON_HELPER_ID,
  evaluateShopPurchaseLock,
  getCatalogHelperDefinition,
  getUnlockedDifficultiesFromMapStore,
  GOLD_SHOP_DUAL_LOCKS,
  isCatalogHelperPremiumPackOnly,
} from './game/economyConfig';
import {
  createInitialDragonMapIntroState,
  type DragonMapIntroState,
  loadDragonMapIntroState,
  markDragonMapIntroShown,
  shouldShowDragonMapIntro,
} from './game/dragonMapIntro';
import {
  getPhoenixQuotaRemainingSeconds,
  isPhoenixQuotaExhausted,
  loadPhoenixDailyQuotaState,
  PHOENIX_DAILY_QUOTA_SECONDS,
  type PhoenixDailyQuotaState,
  savePhoenixDailyQuotaState,
  syncPhoenixDailyQuotaTime,
  tickPhoenixDailyQuota,
} from './game/phoenixDailyQuota';
import {
  applyLevelCompletionGold,
  consumeAbilityCharge,
  createInitialDailyLoginPromptRecord,
  createInitialGoldWallet,
  creditGoldToWallet,
  type DailyLoginPromptRecord,
  type EquipShopItemResult,
  getDailyLoginStatus,
  getDragonEvolutionLevel,
  getOwnedHelperIds,
  type GoldWalletState,
  grantPurchasedCatalogHelperToWallet,
  type HelperUpgradeResult,
  isDragonHelperOwned,
  isPhoenixHelperOwned,
  isWalletHelperEnabled,
  loadDailyLoginPromptRecord,
  loadGoldWallet,
  markDailyLoginModalPrompted,
  purchaseAbilityPack,
  purchaseCatalogHelperWithGold,
  purchaseCatalogItem,
  type PurchaseResult,
  reconcileWalletWithExternalBalance,
  resolveMonotonicDailyDateKey,
  saveDailyLoginPromptRecord,
  saveGoldWallet,
  selectActiveHelper,
  setWalletHelperEnabled,
  shouldAutoShowDailyLoginModal,
  spendGoldFromWallet,
  switchGoldWalletDifficulty,
  syncWalletCatalogHelperUnlocks,
  toggleEquipShopItem,
  upgradeOwnedHelper,
} from './game/goldEconomy';
import { executeSafePlayerProgressReset } from './game/gameReset';
import {
  createHttpBillingServerClient,
  executeGooglePlayPurchaseFlow,
  getNativeGooglePlayBridge,
  getNextExtraLifeStoreProduct,
  GOOGLE_PLAY_ALL_PRODUCT_IDS,
  GOOGLE_PLAY_DRAGON_STARTER_PRODUCT_ID,
  GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
  type GooglePlayDragonFullEvolutionStoreProduct,
  type GooglePlayDragonPriceOffer,
  type GooglePlayDragonSingleUpgradeStoreProduct,
  type GooglePlayGoldPackId,
  type GooglePlayProductId,
  type GooglePlayPurchaseLedgerState,
  isGooglePlayAndroidRuntime,
  loadGooglePlayPurchaseLedger,
  mergeCatalogWithStoreProducts,
  mergeCrystalStoreProducts,
  mergeDragonStoreProducts,
  mergePhoenixStoreProduct,
  type NativeProductDetailsItem,
  reconcileAndRestoreGooglePlayPurchases,
  saveGooglePlayPurchaseLedger,
  type ServerBillingStatusResponse,
} from './game/googlePlayBilling';
import { type HelperId, isHelperId, PHOENIX_HELPER_ID } from './game/helperCompanion';
import {
  markDifficultyIntroCompleted,
  shouldPlayDifficultyIntro,
} from './game/difficultyIntroCinematic';
import { resolveNextPlayableLevel } from './game/worldMapPath';
import {
  createInitialPlayedLevelsStore,
  getPlayedLevelsForDifficulty,
  loadPlayedLevelsStore,
  markDifficultyLevelPlayed,
  type PlayedLevelsByDifficultyStore,
  savePlayedLevelsStore,
} from './game/worldMapReferenceHotspots';
import {
  markIntroCinematicCompleted,
  shouldPlayOpeningCinematic,
} from './game/introCinematic';
import {
  claimLevelItemGiftForLevel,
  createInitialLevelItemGiftState,
  createLevelCompleteDelayController,
  isLevelItemGiftIntroEligible,
  LEVEL_COMPLETE_CELEBRATION_DURATION_MS,
  type LevelItemGiftDefinition,
  type LevelItemGiftState,
  loadLevelItemGiftState,
  resolveLevelItemGiftIntro,
  saveLevelItemGiftState,
} from './game/levelItemGifts';
import type { ShopItemCategory } from './game/shopCatalog';
import { getLevelConfig, MAX_GAME_LEVEL, MAX_PLAYABLE_RELEASE_LEVEL } from './game/levels';
import {
  calculateLevelStarsFromEscapes,
  canStartLevel,
  createAdminPreviewMapProgress,
  createInitialDifficultyMapStore,
  getAutomaticMapZone,
  getDifficultyMapProgress,
  getHighestCompletedLevelFromMapStore,
  getMapZoneById,
  getMapZoneForLevel,
  loadDifficultyMapStore,
  type MapZoneId,
  recordLevelCompletionForDifficulty,
  resolveLevelCompletionFlow,
  resolvePostLevelContinueAction,
  saveDifficultyMapStore,
  type WorldMapProgressStore,
} from './game/mapProgress';
import {
  getPendingLevelGhostIntro,
  type LevelGhostIntroEntry,
  loadSeenLevelGhostIntroIds,
  markLevelGhostIntroSeen,
  resolveGhostIntroDisplayChannel,
} from './game/levelGhostIntros';
import {
  acquireNotificationPauseLock,
  createNotificationPauseGuardState,
  type NotificationPauseGuardState,
  type NotificationPauseLockId,
  releaseNotificationPauseLock,
  resetNotificationPauseGuard,
} from './game/notificationPauseGuard';
import {
  createInitialOnboardingTutorialState,
  dismissLevel6CompletionBanner,
  hasInterruptedOnboardingTutorial,
  loadOnboardingTutorialState,
  markTutorialLevelCompleted,
  markTutorialStarted,
  type OnboardingTutorialState,
  resolveActiveOnboardingTutorialStep,
  saveOnboardingTutorialState,
  shouldAutoCompleteTutorialLevel,
  skipOnboardingTutorial,
} from './game/onboardingTutorial';
import {
  applyGameplayProgressionEvent,
  type BulkChestOpenOutcome,
  type ChestOpenOutcome,
  claimAchievementReward,
  claimAllCompletedAchievements,
  claimAllCompletedDailyQuests,
  claimDailyQuestReward,
  claimLevelMilestoneReward,
  countClaimableProgressionBadges,
  createInitialProgressionState,
  type GameplayProgressionEvent,
  getTotalOwnedChests,
  loadProgressionState,
  type MilestoneLevel,
  openAllTreasureChests,
  openTreasureChest,
  type ProgressionState,
  refreshDailyQuestsIfNeeded,
  saveProgressionState,
  syncCollectionFromMapStore,
  syncMilestonesFromMapStore,
  type TreasureChestType,
} from './game/progressionSystem';
import {
  claimEnhancedDailyLoginReward,
  type ClaimEnhancedDailyLoginResult,
  computePlayerAccountLevel,
  createInitialSmartTutorialState,
  isSeparateTipSuppressedForLevel,
  loadPlayerSettings,
  loadSmartTutorialState,
  type PlayerSettingsState,
  resetSmartTutorialSeen,
  resolveSmartTutorialIdForGhost,
  resolveSmartTutorialIdForLevel,
  savePlayerSettings,
  saveSmartTutorialState,
  type SmartTutorialEntry,
  type SmartTutorialId,
  type SmartTutorialState,
  triggerHapticFeedback,
  triggerSmartTutorialIfUnseen,
  VISUAL_EFFECT_INTENSITY_META,
} from './game/playerSystems';
import {
  DEFAULT_PROFILE_AVATAR_ID,
  loadProfileAvatarId,
  type ProfileAvatarId,
  resolveEffectiveProfileAvatar,
  selectProfileAvatar,
} from './game/profileAvatar';
import type {
  AdminGhostSpawnOptions,
  AdminIntroTriggerRequest,
  GhostKind,
  HudSnapshot,
  RunSummary,
} from './game/types';
import { testFirestoreConnection } from './services/firebase';
import {
  type ActiveRunSession,
  ensureOnlinePlayerProfile,
  flushPendingOfflineScores,
  getStoredDifficulty,
  migrateGuestWalletIfNeeded,
  type PlayerProfileData,
  readLocalGuestProfile,
  requestServerReviveApproval,
  type ScoreSubmitFeedback,
  setStoredDifficulty,
  signInWithGoogle,
  signOutPlayer,
  spendPermanentExtraLife,
  startRunSession,
  submitCompletedRun,
  subscribeAuth,
  updatePlayerUsername,
  writeLocalGuestProfile,
} from './services/leaderboardService';
import { readPendingQueue } from './services/offlineQueue';
import { rewardedAds } from './services/rewardedAds';

const BEST_SCORE_STORAGE_KEY = 'swamp_ghost_best_score_v1';

function readStoredBestScore(): number {
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeStoredBestScore(score: number): void {
  try {
    window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(Math.max(0, Math.floor(score))));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

const INITIAL_SUBMIT_FEEDBACK: ScoreSubmitFeedback = {
  status: 'idle',
  message: '',
  rank: null,
  pendingCount: 0,
};

function SwampGhostApp() {
  const initialBestScore = useMemo(() => readStoredBestScore(), []);
  const { autostart, initialLevel, queryDifficulty, adminQueryEnabled, forceReplayIntro } =
    useMemo(() => {
      try {
        const params = new URLSearchParams(window.location.search);
        const parsedLevel = Number.parseInt(params.get('level') || '1', 10);
        const rawDiff = params.get('difficulty');
        const adminQuery = params.get('admin') === '1';
        const maxQueryLevel = adminQuery ? MAX_GAME_LEVEL : MAX_PLAYABLE_RELEASE_LEVEL;
        const clampedLevel =
          Number.isFinite(parsedLevel) && parsedLevel >= 1
            ? Math.min(maxQueryLevel, parsedLevel)
            : 1;
        return {
          autostart: params.get('autostart') === '1',
          initialLevel: clampedLevel,
          queryDifficulty: rawDiff ? resolveDifficultyId(rawDiff) : null,
          adminQueryEnabled: adminQuery,
          forceReplayIntro: params.get('replayIntro') === '1',
        };
      } catch {
        return {
          autostart: false,
          initialLevel: 1,
          queryDifficulty: null,
          adminQueryEnabled: false,
          forceReplayIntro: false,
        };
      }
    }, []);

  // First-launch opening cinematic gate: plays once before Main Menu & game engine ever mount
  const [introPlaying, setIntroPlaying] = useState<boolean>(() =>
    shouldPlayOpeningCinematic(undefined, {
      autostart,
      forceReplay: forceReplayIntro,
    })
  );
  const introCompletedHandledRef = useRef(false);
  const difficultyIntroHandledRef = useRef(false);
  const startButtonBusyRef = useRef(false);
  const handleIntroComplete = useCallback(() => {
    if (introCompletedHandledRef.current) return;
    introCompletedHandledRef.current = true;
    markIntroCinematicCompleted();
    setIntroPlaying(false);

    // Defensively clear any lingering transition guards or stale launch states so
    // the player can immediately select any difficulty and press BAŞLAT cleanly.
    startButtonBusyRef.current = false;
    difficultyIntroHandledRef.current = false;
    startConfirmContinueBusyRef.current = false;
    setPendingArenaLaunch(null);
    setStartConfirmState(null);
    setWorldMapOpen(false);
    setTitleSelectionWarning(null);

    // Video 1 ALWAYS finishes directly to the Main Screen (never auto-plays Video 2).
    // Video 2 is exclusively triggered by clicking the BAŞLAT button on the Main Screen.
    const postOpening = resolvePostOpeningIntroAction({ autostart });
    if (postOpening.action === 'enter_main_menu') {
      setActiveDifficultyIntro(null);
    }
  }, [autostart]);

  const [titleSelectedDifficulty, setTitleSelectedDifficulty] = useState<DifficultyId | null>(
    () => normalizeActiveDifficultyId(queryDifficulty ?? getStoredDifficulty())
  );
  const titleSelectedDifficultyRef = useRef<DifficultyId | null>(titleSelectedDifficulty);
  titleSelectedDifficultyRef.current = titleSelectedDifficulty;

  const [titleSelectionWarning, setTitleSelectionWarning] = useState<string | null>(null);
  const [activeDifficultyIntro, setActiveDifficultyIntro] = useState<DifficultyId | null>(null);

  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyId>(
    () => normalizeActiveDifficultyId(queryDifficulty ?? getStoredDifficulty())
  );
  const selectedDifficultyRef = useRef<DifficultyId>(selectedDifficulty);
  selectedDifficultyRef.current = selectedDifficulty;

  const initialCfg = useMemo(
    () => getLevelConfig(initialLevel, selectedDifficulty),
    [initialLevel, selectedDifficulty]
  );

  const canvasHandleRef = useRef<SwampCanvasHandle | null>(null);
  const activeSessionRef = useRef<ActiveRunSession | null>(null);
  const pendingSummaryRef = useRef<RunSummary | null>(null);
  const committedRunKeyRef = useRef<string | null>(null);
  const [muted, setMuted] = useState(() => swampAudio.isMuted());

  // Auth, Profile & Online Connectivity state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const authUserRef = useRef<User | null>(null);
  authUserRef.current = authUser;

  const [profile, setProfile] = useState<PlayerProfileData>(() => {
    const local = readLocalGuestProfile();
    const wallet = loadGoldWallet(local.totalCoins, undefined, selectedDifficulty);
    return local.totalCoins === wallet.balance
      ? local
      : { ...local, totalCoins: wallet.balance };
  });
  const profileRef = useRef<PlayerProfileData>(profile);
  profileRef.current = profile;

  // Verified Admin authorization & isolated in-memory Full-Privilege Admin Sandbox state.
  // Sandbox mutations NEVER write to localStorage, Firestore, or normal player state.
  const adminTokenRef = useRef<string | null>(null);
  const [canAccessAdmin, setCanAccessAdmin] = useState(false);
  const canAccessAdminRef = useRef<boolean>(false);
  canAccessAdminRef.current = canAccessAdmin;
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [adminPasscodeConfigured, setAdminPasscodeConfigured] = useState(false);

  const [adminSandboxBundle, setAdminSandboxBundle] = useState<AdminSandboxBundle | null>(null);
  const adminSandboxBundleRef = useRef<AdminSandboxBundle | null>(null);
  adminSandboxBundleRef.current = adminSandboxBundle;
  const isAdminSandboxActive = canAccessAdmin && adminSandboxBundle !== null;
  const isAdminSandboxActiveRef = useRef<boolean>(false);
  isAdminSandboxActiveRef.current = isAdminSandboxActive;

  const [goldWallet, setGoldWallet] = useState<GoldWalletState>(() =>
    loadGoldWallet(profileRef.current.totalCoins, undefined, selectedDifficulty)
  );
  const goldWalletRef = useRef<GoldWalletState>(goldWallet);
  goldWalletRef.current = goldWallet;
  const creditedRunCoinsRef = useRef<number>(0);

  const commitGoldWalletUpdate = useCallback((nextWallet: GoldWalletState) => {
    if (isAdminSandboxActiveRef.current && adminSandboxBundleRef.current) {
      const nextBundle: AdminSandboxBundle = {
        ...adminSandboxBundleRef.current,
        goldWallet: nextWallet,
      };
      adminSandboxBundleRef.current = nextBundle;
      setAdminSandboxBundle(nextBundle);
      return;
    }
    goldWalletRef.current = nextWallet;
    setGoldWallet(nextWallet);
    saveGoldWallet(nextWallet);
    const prev = profileRef.current;
    if (prev.totalCoins !== nextWallet.balance) {
      const synced: PlayerProfileData = { ...prev, totalCoins: nextWallet.balance };
      profileRef.current = synced;
      setProfile(synced);
      if (!authUserRef.current) {
        writeLocalGuestProfile(synced);
      }
    }
  }, []);

  // Bataklık Kristali separate currency & Permanent +1 Can real-money entitlements
  const [crystalWallet, setCrystalWallet] = useState<SwampCrystalWalletState>(() =>
    loadSwampCrystalWallet()
  );
  const crystalWalletRef = useRef<SwampCrystalWalletState>(crystalWallet);
  crystalWalletRef.current = crystalWallet;

  const [permanentExtraLife, setPermanentExtraLife] = useState<PermanentExtraLifeState>(() =>
    loadPermanentExtraLifeState()
  );
  const permanentExtraLifeRef = useRef<PermanentExtraLifeState>(permanentExtraLife);
  permanentExtraLifeRef.current = permanentExtraLife;

  const effectiveGoldWallet =
    isAdminSandboxActive && adminSandboxBundle ? adminSandboxBundle.goldWallet : goldWallet;
  const effectiveGoldWalletRef = useRef<GoldWalletState>(effectiveGoldWallet);
  effectiveGoldWalletRef.current = effectiveGoldWallet;

  const effectiveCrystalWallet =
    isAdminSandboxActive && adminSandboxBundle ? adminSandboxBundle.crystalWallet : crystalWallet;
  const effectiveCrystalWalletRef = useRef<SwampCrystalWalletState>(effectiveCrystalWallet);
  effectiveCrystalWalletRef.current = effectiveCrystalWallet;

  const effectivePermanentExtraLife =
    isAdminSandboxActive && adminSandboxBundle
      ? adminSandboxBundle.permanentExtraLife
      : permanentExtraLife;
  const effectivePermanentExtraLifeRef = useRef<PermanentExtraLifeState>(
    effectivePermanentExtraLife
  );
  effectivePermanentExtraLifeRef.current = effectivePermanentExtraLife;

  const permanentMaxLives = useMemo(
    () => computeMaxLifeCapacity(effectivePermanentExtraLife.purchasedPackCount),
    [effectivePermanentExtraLife.purchasedPackCount]
  );

  useEffect(() => {
    canvasHandleRef.current?.setPermanentMaxLives(permanentMaxLives);
  }, [permanentMaxLives]);

  // Persistent per-difficulty active lives store: preserves lost lives across level transitions
  const [activeLivesStore, setActiveLivesStore] = useState<ActiveLivesByDifficultyState>(() =>
    loadActiveLivesByDifficulty()
  );
  const activeLivesStoreRef = useRef<ActiveLivesByDifficultyState>(activeLivesStore);
  activeLivesStoreRef.current = activeLivesStore;

  const commitActiveLivesUpdate = useCallback((nextStore: ActiveLivesByDifficultyState) => {
    if (nextStore === activeLivesStoreRef.current) return;
    activeLivesStoreRef.current = nextStore;
    setActiveLivesStore(nextStore);
    saveActiveLivesByDifficulty(nextStore);
  }, []);

  // Persistent tamper-resistant once-per-day Daily Login auto-popup tracker
  const [dailyLoginPromptRecord, setDailyLoginPromptRecord] = useState<DailyLoginPromptRecord>(() =>
    loadDailyLoginPromptRecord()
  );
  const dailyLoginPromptRef = useRef<DailyLoginPromptRecord>(dailyLoginPromptRecord);
  dailyLoginPromptRef.current = dailyLoginPromptRecord;

  const commitDailyLoginPromptUpdate = useCallback((nextRecord: DailyLoginPromptRecord) => {
    if (nextRecord === dailyLoginPromptRef.current) return;
    dailyLoginPromptRef.current = nextRecord;
    setDailyLoginPromptRecord(nextRecord);
    saveDailyLoginPromptRecord(nextRecord);
  }, []);

  const [trustedNowMs, setTrustedNowMs] = useState<number>(() =>
    Math.max(
      Date.now(),
      crystalWalletRef.current.dailyDeals.lastTrustedTimeMs,
      dailyLoginPromptRef.current.highWaterTimestampMs
    )
  );
  const trustedNowMsRef = useRef<number>(trustedNowMs);
  trustedNowMsRef.current = trustedNowMs;
  const [serverTimeReady, setServerTimeReady] = useState(false);

  const [crystalToast, setCrystalToast] = useState<{
    readonly id: number;
    readonly amount: number;
    readonly label: string;
  } | null>(null);
  const crystalToastTimerRef = useRef<number | null>(null);

  const showCrystalEarnToast = useCallback((amount: number, label: string) => {
    if (amount <= 0) return;
    setCrystalToast({ id: Date.now(), amount, label });
    if (crystalToastTimerRef.current !== null) {
      window.clearTimeout(crystalToastTimerRef.current);
    }
    crystalToastTimerRef.current = window.setTimeout(() => {
      setCrystalToast(null);
      crystalToastTimerRef.current = null;
    }, 3400);
  }, []);

  useEffect(() => {
    return () => {
      if (crystalToastTimerRef.current !== null) {
        window.clearTimeout(crystalToastTimerRef.current);
      }
    };
  }, []);

  const commitCrystalWalletUpdate = useCallback((nextWallet: SwampCrystalWalletState) => {
    if (isAdminSandboxActiveRef.current && adminSandboxBundleRef.current) {
      const nextBundle: AdminSandboxBundle = {
        ...adminSandboxBundleRef.current,
        crystalWallet: nextWallet,
      };
      adminSandboxBundleRef.current = nextBundle;
      setAdminSandboxBundle(nextBundle);
      return;
    }
    crystalWalletRef.current = nextWallet;
    setCrystalWallet(nextWallet);
    saveSwampCrystalWallet(nextWallet);
  }, []);

  const commitPermanentExtraLifeUpdate = useCallback((nextState: PermanentExtraLifeState) => {
    if (isAdminSandboxActiveRef.current && adminSandboxBundleRef.current) {
      const nextBundle: AdminSandboxBundle = {
        ...adminSandboxBundleRef.current,
        permanentExtraLife: nextState,
      };
      adminSandboxBundleRef.current = nextBundle;
      setAdminSandboxBundle(nextBundle);
      canvasHandleRef.current?.setPermanentMaxLives(
        computeMaxLifeCapacity(nextState.purchasedPackCount)
      );
      return;
    }
    permanentExtraLifeRef.current = nextState;
    setPermanentExtraLife(nextState);
    savePermanentExtraLifeState(nextState);
    canvasHandleRef.current?.setPermanentMaxLives(
      computeMaxLifeCapacity(nextState.purchasedPackCount)
    );
  }, []);

  const [phoenixDailyQuota, setPhoenixDailyQuota] = useState<PhoenixDailyQuotaState>(() =>
    loadPhoenixDailyQuotaState(Date.now())
  );
  const phoenixDailyQuotaRef = useRef<PhoenixDailyQuotaState>(phoenixDailyQuota);
  phoenixDailyQuotaRef.current = phoenixDailyQuota;

  const commitPhoenixDailyQuotaUpdate = useCallback((nextQuota: PhoenixDailyQuotaState) => {
    phoenixDailyQuotaRef.current = nextQuota;
    setPhoenixDailyQuota(nextQuota);
    savePhoenixDailyQuotaState(nextQuota);
  }, []);

  const syncTrustedServerTime = useCallback(async () => {
    try {
      const res = await fetch('/api/time', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { serverTimeMs?: number };
      if (typeof data?.serverTimeMs === 'number' && Number.isFinite(data.serverTimeMs)) {
        const syncedWallet = syncCrystalWalletWithTrustedTime(
          crystalWalletRef.current,
          data.serverTimeMs
        );
        if (syncedWallet !== crystalWalletRef.current) {
          commitCrystalWalletUpdate(syncedWallet);
        }
        const syncedPhoenixQuota = syncPhoenixDailyQuotaTime(
          phoenixDailyQuotaRef.current,
          data.serverTimeMs,
          { isServerVerifiedTime: true }
        );
        if (syncedPhoenixQuota !== phoenixDailyQuotaRef.current) {
          commitPhoenixDailyQuotaUpdate(syncedPhoenixQuota);
        }
        const effectiveNow = Math.max(
          data.serverTimeMs,
          syncedWallet.dailyDeals.lastTrustedTimeMs,
          dailyLoginPromptRef.current.highWaterTimestampMs
        );
        trustedNowMsRef.current = effectiveNow;
        setTrustedNowMs(effectiveNow);
      }
    } catch {
      const fallbackNow = Math.max(
        Date.now(),
        crystalWalletRef.current.dailyDeals.lastTrustedTimeMs,
        dailyLoginPromptRef.current.highWaterTimestampMs
      );
      trustedNowMsRef.current = fallbackNow;
      setTrustedNowMs(fallbackNow);
    } finally {
      setServerTimeReady(true);
    }
  }, [commitCrystalWalletUpdate, commitPhoenixDailyQuotaUpdate]);

  useEffect(() => {
    const fallbackTimer = window.setTimeout(() => {
      setServerTimeReady(true);
    }, 350);
    void syncTrustedServerTime();
    const tickId = window.setInterval(() => {
      const nextNow = Math.max(trustedNowMsRef.current, Date.now());
      if (nextNow > trustedNowMsRef.current) {
        trustedNowMsRef.current = nextNow;
        setTrustedNowMs(nextNow);
      }
    }, 30000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncTrustedServerTime();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(fallbackTimer);
      window.clearInterval(tickId);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [syncTrustedServerTime]);

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingCount, setPendingCount] = useState(() => readPendingQueue().length);
  const [submitFeedback, setSubmitFeedback] = useState<ScoreSubmitFeedback>(
    INITIAL_SUBMIT_FEEDBACK
  );
  const [summaryCommitted, setSummaryCommitted] = useState(false);
  const [reviveBusy, setReviveBusy] = useState(false);
  const [reviveNotice, setReviveNotice] = useState<string | null>(null);
  const [rewardedAdAvailable, setRewardedAdAvailable] = useState(() =>
    rewardedAds.isConfigured()
  );

  // Modals & World Map (Level 1-20, independently persisted per difficulty)
  const [mapProgressStore, setMapProgressStore] = useState<WorldMapProgressStore>(() =>
    loadDifficultyMapStore(undefined, selectedDifficulty)
  );
  const mapProgressStoreRef = useRef<WorldMapProgressStore>(mapProgressStore);
  mapProgressStoreRef.current = mapProgressStore;
  const activeMapProgress = useMemo(
    () => getDifficultyMapProgress(mapProgressStore, selectedDifficulty),
    [mapProgressStore, selectedDifficulty]
  );
  const [playedLevelsStore, setPlayedLevelsStore] = useState<PlayedLevelsByDifficultyStore>(() =>
    loadPlayedLevelsStore()
  );
  const playedLevelsStoreRef = useRef<PlayedLevelsByDifficultyStore>(playedLevelsStore);
  playedLevelsStoreRef.current = playedLevelsStore;
  const activePlayedLevels = useMemo(
    () => getPlayedLevelsForDifficulty(playedLevelsStore, selectedDifficulty),
    [playedLevelsStore, selectedDifficulty]
  );
  const recordLevelStartedOnMap = useCallback((diff: DifficultyId, level: number) => {
    const next = markDifficultyLevelPlayed(playedLevelsStoreRef.current, diff, level);
    if (next !== playedLevelsStoreRef.current) {
      playedLevelsStoreRef.current = next;
      setPlayedLevelsStore(next);
      savePlayedLevelsStore(next);
    }
  }, []);
  const [worldMapOpen, setWorldMapOpen] = useState(false);
  const [startConfirmState, setStartConfirmState] = useState<{
    readonly difficulty: DifficultyId;
    readonly level: number;
  } | null>(null);
  const [pendingArenaLaunch, setPendingArenaLaunch] = useState<PendingArenaLaunch | null>(null);
  const pendingArenaLaunchNonceRef = useRef(0);
  const startConfirmContinueBusyRef = useRef(false);
  const [seenLevelGhostIntros, setSeenLevelGhostIntros] = useState<readonly string[]>(() =>
    loadSeenLevelGhostIntroIds()
  );
  const seenLevelGhostIntrosRef = useRef<readonly string[]>(seenLevelGhostIntros);
  seenLevelGhostIntrosRef.current = seenLevelGhostIntros;
  const [activeInGameGhostIntro, setActiveInGameGhostIntro] =
    useState<LevelGhostIntroEntry | null>(null);
  const notificationPauseGuardRef = useRef<NotificationPauseGuardState>(
    createNotificationPauseGuardState()
  );
  const [onboardingTutorial, setOnboardingTutorial] = useState<OnboardingTutorialState>(() =>
    loadOnboardingTutorialState()
  );
  const onboardingTutorialRef = useRef<OnboardingTutorialState>(onboardingTutorial);
  onboardingTutorialRef.current = onboardingTutorial;
  const [tutorialResumeDismissed, setTutorialResumeDismissed] = useState(false);
  const initialTutorialInterruptedRef = useRef<boolean>(
    hasInterruptedOnboardingTutorial(onboardingTutorial)
  );
  const [worldMapZone, setWorldMapZone] = useState<MapZoneId>('map1_swamp');
  const [worldMapFocusLevel, setWorldMapFocusLevel] = useState<number | null>(null);
  const [worldMapAdminPreview, setWorldMapAdminPreview] = useState(false);
  const [map1CeremonyOpen, setMap1CeremonyOpen] = useState(false);
  const [map1CeremonyReward, setMap1CeremonyReward] = useState(0);
  const [levelCompleteData, setLevelCompleteData] = useState<LevelCompleteModalData | null>(null);
  const [levelCompleteCelebration, setLevelCompleteCelebration] = useState<{
    readonly completionId: string;
    readonly level: number;
    readonly starsEarned: 1 | 2 | 3;
    readonly isBoss: boolean;
  } | null>(null);
  const processedCompletionIdsRef = useRef<Set<string>>(new Set());
  const levelCompleteDelayRef = useRef(
    createLevelCompleteDelayController<LevelCompleteModalData>(
      LEVEL_COMPLETE_CELEBRATION_DURATION_MS,
      {
        setTimeout: (fn, ms) => window.setTimeout(fn, ms),
        clearTimeout: (handle) => window.clearTimeout(handle as number),
      }
    )
  );

  const [levelItemGifts, setLevelItemGifts] = useState<LevelItemGiftState>(() =>
    loadLevelItemGiftState()
  );
  const levelItemGiftsRef = useRef<LevelItemGiftState>(levelItemGifts);
  levelItemGiftsRef.current = levelItemGifts;
  const [activeLevelGiftModal, setActiveLevelGiftModal] =
    useState<LevelItemGiftDefinition | null>(null);
  const [guidedAbility, setGuidedAbility] = useState<LevelItemGiftDefinition | null>(null);

  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [leaderboardDiff, setLeaderboardDiff] = useState<DifficultyId>(selectedDifficulty);
  const [profileOpen, setProfileOpen] = useState(false);
  const [goldOptionsOpen, setGoldOptionsOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [shopInitialTab, setShopInitialTab] = useState<ShopItemCategory | PremiumShopTabId>(
    'special_offers'
  );
  const [shopSingleTabOnly, setShopSingleTabOnly] = useState(false);
  const [abilityNotice, setAbilityNotice] = useState<string | null>(null);
  const abilityNoticeTimerRef = useRef<number | null>(null);
  const [progressionOpen, setProgressionOpen] = useState(false);
  const [progressionInitialTab, setProgressionInitialTab] =
    useState<ProgressionHubTab>('collection');
  const [progressionSingleSection, setProgressionSingleSection] =
    useState<ProgressionHubTab | null>(null);
  const [progressionAvatarPickerMode, setProgressionAvatarPickerMode] = useState(false);
  const [selectedProfileAvatarId, setSelectedProfileAvatarId] = useState<ProfileAvatarId>(() =>
    loadProfileAvatarId()
  );
  const [rewardChestAudioState, setRewardChestAudioState] = useState<{
    readonly active: boolean;
    readonly triggerKey: string | null;
  }>({ active: false, triggerKey: null });
  const handleChestScreenAudioChange = useCallback(
    (next: { active: boolean; triggerKey: string | null }) => {
      setRewardChestAudioState((prev) =>
        prev.active === next.active && prev.triggerKey === next.triggerKey ? prev : next
      );
    },
    []
  );
  const [progression, setProgression] = useState<ProgressionState>(() => {
    const loaded = loadProgressionState();
    const withMilestones = syncMilestonesFromMapStore(loaded, mapProgressStore);
    const synced = syncCollectionFromMapStore(withMilestones, mapProgressStore);
    if (synced !== loaded) {
      saveProgressionState(synced);
    }
    return synced;
  });
  const progressionRef = useRef<ProgressionState>(progression);
  progressionRef.current = progression;

  const effectiveProgression =
    isAdminSandboxActive && adminSandboxBundle ? adminSandboxBundle.progression : progression;
  const effectiveProgressionRef = useRef<ProgressionState>(effectiveProgression);
  effectiveProgressionRef.current = effectiveProgression;

  const commitEffectiveProgressionUpdate = useCallback((nextState: ProgressionState) => {
    if (isAdminSandboxActiveRef.current && adminSandboxBundleRef.current) {
      const nextBundle: AdminSandboxBundle = {
        ...adminSandboxBundleRef.current,
        progression: nextState,
      };
      adminSandboxBundleRef.current = nextBundle;
      setAdminSandboxBundle(nextBundle);
      return;
    }
    progressionRef.current = nextState;
    setProgression(nextState);
    saveProgressionState(nextState);
  }, []);

  // Automatically drop isolated admin sandbox if admin authorization is revoked
  useEffect(() => {
    if (!canAccessAdmin && adminSandboxBundleRef.current !== null) {
      adminSandboxBundleRef.current = null;
      setAdminSandboxBundle(null);
    }
  }, [canAccessAdmin]);

  const applyAdminFreePurchase = useCallback(
    (request: AdminFreePurchaseRequest): AdminFreePurchaseResult => {
      if (!canAccessAdminRef.current || !isAdminSandboxActiveRef.current || !adminSandboxBundleRef.current) {
        return {
          ok: false,
          bundle:
            adminSandboxBundleRef.current ??
            createAdminSandboxBundle({
              goldWallet: goldWalletRef.current,
              crystalWallet: crystalWalletRef.current,
              permanentExtraLife: permanentExtraLifeRef.current,
              progression: progressionRef.current,
            }),
          message: 'Yalnızca yetkili yönetici test modunda kullanılabilir.',
          error: 'Yalnızca yetkili yönetici test modunda kullanılabilir.',
        };
      }
      const res = adminSandboxGrantFreePurchase(
        adminSandboxBundleRef.current,
        request,
        canAccessAdminRef.current
      );
      if (res.ok) {
        adminSandboxBundleRef.current = res.bundle;
        setAdminSandboxBundle(res.bundle);
        swampAudio.unlock();
        swampAudio.playCollectGold();
      }
      return res;
    },
    []
  );
  const [playerSettings, setPlayerSettings] = useState<PlayerSettingsState>(() =>
    loadPlayerSettings(undefined, loadVisualSettings().effectsEnabled)
  );
  const playerSettingsRef = useRef<PlayerSettingsState>(playerSettings);
  playerSettingsRef.current = playerSettings;

  const [smartTutorial, setSmartTutorial] = useState<SmartTutorialState>(() =>
    loadSmartTutorialState()
  );
  const smartTutorialRef = useRef<SmartTutorialState>(smartTutorial);
  smartTutorialRef.current = smartTutorial;
  const [activeSmartTutorial, setActiveSmartTutorial] = useState<SmartTutorialEntry | null>(null);
  const smartTutorialTimerRef = useRef<number | null>(null);

  const [dailyLoginOpen, setDailyLoginOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tutorialGuideOpen, setTutorialGuideOpen] = useState(false);
  const [parentalGate, setParentalGate] = useState<{
    open: boolean;
    mode: ParentalGateMode;
    initialSection: 'gold' | 'crystal';
    actionTitle: string;
    actionDescription: string;
    onVerified?: () => void;
  }>({
    open: false,
    mode: 'verify_action',
    initialSection: 'gold',
    actionTitle: 'Ebeveyn Doğrulaması',
    actionDescription: 'Devam etmek için bir yetişkinin soruyu yanıtlaması gerekir.',
  });

  // Stage 11: Google Play Billing (Strictly active only on Android Google Play builds)
  const isAndroidGooglePlay = useMemo(() => isGooglePlayAndroidRuntime(), []);
  const billingServerClient = useMemo(() => createHttpBillingServerClient(), []);
  const [googlePlayLedger, setGooglePlayLedger] = useState<GooglePlayPurchaseLedgerState>(() =>
    loadGooglePlayPurchaseLedger()
  );
  const googlePlayLedgerRef = useRef<GooglePlayPurchaseLedgerState>(googlePlayLedger);
  googlePlayLedgerRef.current = googlePlayLedger;
  const [nativePlayProducts, setNativePlayProducts] = useState<
    readonly NativeProductDetailsItem[]
  >([]);
  const [nativePlayAvailable, setNativePlayAvailable] = useState(false);
  const googlePlayProducts = useMemo(
    () => mergeCatalogWithStoreProducts(nativePlayProducts, nativePlayAvailable),
    [nativePlayProducts, nativePlayAvailable]
  );
  const crystalStoreProducts = useMemo(
    () => mergeCrystalStoreProducts(nativePlayProducts, nativePlayAvailable),
    [nativePlayProducts, nativePlayAvailable]
  );
  const extraLifeStoreProduct = useMemo(
    () =>
      getNextExtraLifeStoreProduct(
        effectivePermanentExtraLife,
        nativePlayProducts,
        nativePlayAvailable
      ),
    [effectivePermanentExtraLife, nativePlayProducts, nativePlayAvailable]
  );
  const phoenixOwned = useMemo(
    () => isPhoenixHelperOwned(effectiveGoldWallet),
    [effectiveGoldWallet]
  );
  const dragonOwned = useMemo(
    () => isDragonHelperOwned(effectiveGoldWallet),
    [effectiveGoldWallet]
  );
  const dragonEvolutionLevel = useMemo(
    () => getDragonEvolutionLevel(effectiveGoldWallet),
    [effectiveGoldWallet]
  );
  const helperEnabled = useMemo(
    () => isWalletHelperEnabled(effectiveGoldWallet),
    [effectiveGoldWallet]
  );
  const ownedHelperIds = useMemo(
    () => getOwnedHelperIds(effectiveGoldWallet),
    [effectiveGoldWallet]
  );
  const highestCompletedLevel = useMemo(
    () => getHighestCompletedLevelFromMapStore(mapProgressStore),
    [mapProgressStore]
  );
  const activeDifficultyMaxLevel = useMemo(
    () =>
      isAdminSandboxActive
        ? Math.max(20, activeMapProgress.highestUnlockedLevel)
        : Math.max(1, activeMapProgress.highestUnlockedLevel),
    [activeMapProgress.highestUnlockedLevel, isAdminSandboxActive]
  );
  const playerAccountLevel = useMemo(
    () => computePlayerAccountLevel(profile.totalXp, highestCompletedLevel).level,
    [profile.totalXp, highestCompletedLevel]
  );
  const effectiveProfileAvatar = useMemo(
    () =>
      resolveEffectiveProfileAvatar(
        selectedProfileAvatarId,
        effectiveProgression,
        ownedHelperIds,
        effectiveGoldWallet.helperLevels,
        dragonEvolutionLevel || 1
      ),
    [
      selectedProfileAvatarId,
      effectiveProgression,
      ownedHelperIds,
      effectiveGoldWallet.helperLevels,
      dragonEvolutionLevel,
    ]
  );
  const totalOwnedChestCount = useMemo(
    () =>
      getTotalOwnedChests(effectiveProgression) +
      (effectiveCrystalWallet.premiumChests?.rare_item ?? 0) +
      (effectiveCrystalWallet.premiumChests?.weekly_special ?? 0),
    [effectiveProgression, effectiveCrystalWallet.premiumChests]
  );
  const unlockedDifficulties = useMemo(
    () =>
      isAdminSandboxActive
        ? DIFFICULTY_ORDER
        : getUnlockedDifficultiesFromMapStore(mapProgressStore),
    [isAdminSandboxActive, mapProgressStore]
  );
  const phoenixStoreProduct = useMemo(
    () => mergePhoenixStoreProduct(nativePlayProducts, nativePlayAvailable, phoenixOwned),
    [nativePlayProducts, nativePlayAvailable, phoenixOwned]
  );
  const dragonStoreCatalog = useMemo(
    () =>
      mergeDragonStoreProducts(
        nativePlayProducts,
        nativePlayAvailable,
        dragonOwned,
        dragonEvolutionLevel
      ),
    [nativePlayProducts, nativePlayAvailable, dragonOwned, dragonEvolutionLevel]
  );
  const [phoenixOfferOpen, setPhoenixOfferOpen] = useState(false);
  const [phoenixOfferStatus, setPhoenixOfferStatus] = useState<{
    readonly tone: 'info' | 'warn' | 'success';
    readonly text: string;
  } | null>(null);
  const phoenixOfferAutoShownRef = useRef(false);
  const [dragonMapIntroState, setDragonMapIntroState] = useState<DragonMapIntroState>(() =>
    loadDragonMapIntroState()
  );
  const dragonMapIntroRef = useRef<DragonMapIntroState>(dragonMapIntroState);
  dragonMapIntroRef.current = dragonMapIntroState;
  const [dragonIntroModalOpen, setDragonIntroModalOpen] = useState(false);
  const [worldMapDragonDetailOpen, setWorldMapDragonDetailOpen] = useState(false);
  const [worldMapActiveZone, setWorldMapActiveZone] = useState<MapZoneId>('map1_swamp');
  const [googlePlayServerStatus, setGooglePlayServerStatus] =
    useState<ServerBillingStatusResponse | null>(null);
  const [googlePlayBillingBusy, setGooglePlayBillingBusy] = useState(false);
  const [billingBusyProductId, setBillingBusyProductId] = useState<GooglePlayProductId | null>(
    null
  );
  const [googlePlayBillingNotice, setGooglePlayBillingNotice] = useState<{
    readonly tone: 'success' | 'info' | 'warning' | 'error';
    readonly text: string;
  } | null>(null);

  const commitGooglePlayLedger = useCallback((next: GooglePlayPurchaseLedgerState) => {
    googlePlayLedgerRef.current = next;
    setGooglePlayLedger(next);
    saveGooglePlayPurchaseLedger(next);
  }, []);

  const refreshGooglePlayStoreCatalog = useCallback(async () => {
    const status = await billingServerClient.getStatus();
    setGooglePlayServerStatus(status);
    if (!isAndroidGooglePlay) {
      setNativePlayAvailable(false);
      setNativePlayProducts([]);
      return;
    }
    const bridge = getNativeGooglePlayBridge();
    if (!bridge) {
      setNativePlayAvailable(false);
      setNativePlayProducts([]);
      return;
    }
    try {
      const avail = await bridge.getBillingAvailability();
      if (!avail.available) {
        setNativePlayAvailable(false);
        setNativePlayProducts([]);
        return;
      }
      const queried = await bridge.queryProducts({ productIds: GOOGLE_PLAY_ALL_PRODUCT_IDS });
      setNativePlayAvailable(true);
      setNativePlayProducts(queried.products);
    } catch {
      setNativePlayAvailable(false);
      setNativePlayProducts([]);
    }
  }, [billingServerClient, isAndroidGooglePlay]);

  const handleRestoreGooglePlayPurchases = useCallback(
    async (silent = false): Promise<ShopActionOutcome> => {
      if (!isAndroidGooglePlay) {
        const msg = 'Satın alma geri yükleme yalnızca Google Play Android sürümünde etkindir.';
        if (!silent) {
          setGooglePlayBillingNotice({ tone: 'info', text: msg });
        }
        return { ok: false, message: msg };
      }
      if (adminTestActiveRef.current) {
        const msg = 'Admin Test Modu aktifken satın alma geri yükleme çalıştırılmaz.';
        if (!silent) {
          setGooglePlayBillingNotice({ tone: 'warning', text: msg });
        }
        return { ok: false, message: msg };
      }
      setGooglePlayBillingBusy(true);
      try {
        const authToken = authUserRef.current ? await authUserRef.current.getIdToken() : undefined;
        const result = await reconcileAndRestoreGooglePlayPurchases({
          isAndroidRuntime: isAndroidGooglePlay,
          bridge: getNativeGooglePlayBridge(),
          serverClient: billingServerClient,
          wallet: goldWalletRef.current,
          crystalWallet: crystalWalletRef.current,
          permanentExtraLife: permanentExtraLifeRef.current,
          ledger: googlePlayLedgerRef.current,
          isAdminTest: adminTestActiveRef.current,
          playerUid: profileRef.current.uid,
          authToken,
        });
        commitGooglePlayLedger(result.ledger);
        if (result.wallet !== goldWalletRef.current) {
          commitGoldWalletUpdate(result.wallet);
        }
        if (result.crystalWallet && result.crystalWallet !== crystalWalletRef.current) {
          commitCrystalWalletUpdate(result.crystalWallet);
        }
        if (
          result.permanentExtraLife &&
          result.permanentExtraLife !== permanentExtraLifeRef.current
        ) {
          commitPermanentExtraLifeUpdate(result.permanentExtraLife);
        }
        const totalCrystals = result.totalCrystalsAdded ?? 0;
        const totalLives = result.totalExtraLivesAdded ?? 0;
        if (totalCrystals > 0) {
          showCrystalEarnToast(totalCrystals, 'Google Play Geri Yükleme');
        }
        const restoredAnything =
          result.totalGoldAdded > 0 ||
          totalCrystals > 0 ||
          totalLives > 0 ||
          Boolean(result.phoenixHelperRestored) ||
          Boolean(result.dragonHelperRestored);
        if (!silent || restoredAnything) {
          setGooglePlayBillingNotice({
            tone: restoredAnything ? 'success' : result.pendingCount > 0 ? 'warning' : 'info',
            text: result.message,
          });
        }
        return { ok: result.ok, message: result.message };
      } finally {
        setGooglePlayBillingBusy(false);
      }
    },
    [
      billingServerClient,
      commitCrystalWalletUpdate,
      commitGoldWalletUpdate,
      commitGooglePlayLedger,
      commitPermanentExtraLifeUpdate,
      isAndroidGooglePlay,
      showCrystalEarnToast,
    ]
  );

  const executePlayProductPurchase = useCallback(
    async (
      productId: GooglePlayProductId,
      storeProduct:
        | (typeof googlePlayProducts)[number]
        | (typeof crystalStoreProducts)[number]
        | typeof extraLifeStoreProduct
        | typeof phoenixStoreProduct
        | GooglePlayDragonPriceOffer
        | null
    ): Promise<ShopActionOutcome> => {
      setGooglePlayBillingBusy(true);
      setBillingBusyProductId(productId);
      setGooglePlayBillingNotice(null);
      try {
        const authToken = authUserRef.current ? await authUserRef.current.getIdToken() : undefined;
        const outcome = await executeGooglePlayPurchaseFlow({
          productId,
          storeProduct,
          isAndroidRuntime: isAndroidGooglePlay,
          bridge: getNativeGooglePlayBridge(),
          serverClient: billingServerClient,
          wallet: goldWalletRef.current,
          crystalWallet: crystalWalletRef.current,
          permanentExtraLife: permanentExtraLifeRef.current,
          ledger: googlePlayLedgerRef.current,
          isAdminTest: adminTestActiveRef.current,
          playerUid: profileRef.current.uid,
          authToken,
        });
        commitGooglePlayLedger(outcome.ledger);
        if (outcome.wallet !== goldWalletRef.current) {
          commitGoldWalletUpdate(outcome.wallet);
        }
        if (outcome.crystalWallet && outcome.crystalWallet !== crystalWalletRef.current) {
          commitCrystalWalletUpdate(outcome.crystalWallet);
        }
        if (
          outcome.permanentExtraLife &&
          outcome.permanentExtraLife !== permanentExtraLifeRef.current
        ) {
          commitPermanentExtraLifeUpdate(outcome.permanentExtraLife);
        }
        if ((outcome.crystalsAdded ?? 0) > 0) {
          showCrystalEarnToast(outcome.crystalsAdded ?? 0, 'Bataklık Kristali Satın Alımı');
        }
        setGooglePlayBillingNotice({
          tone:
            outcome.status === 'credited'
              ? 'success'
              : outcome.status === 'pending' || outcome.status === 'server_unconfigured'
              ? 'warning'
              : outcome.status === 'canceled' || outcome.status === 'already_credited'
              ? 'info'
              : 'error',
          text: outcome.message,
        });
        return {
          ok: outcome.ok,
          message: outcome.message,
        };
      } finally {
        setGooglePlayBillingBusy(false);
        setBillingBusyProductId(null);
      }
    },
    [
      billingServerClient,
      commitCrystalWalletUpdate,
      commitGoldWalletUpdate,
      commitGooglePlayLedger,
      commitPermanentExtraLifeUpdate,
      isAndroidGooglePlay,
      showCrystalEarnToast,
    ]
  );

  const handlePurchaseGooglePlayPack = useCallback(
    async (productId: GooglePlayGoldPackId) => {
      const storeProduct = googlePlayProducts.find((p) => p.productId === productId) ?? null;
      if (isAdminSandboxActiveRef.current) {
        const res = applyAdminFreePurchase({
          kind: 'google_play_gold_pack',
          goldAmount: storeProduct?.goldAmount ?? 1000,
          packName: storeProduct?.name ?? 'Altın Paketi',
        });
        setGooglePlayBillingNotice({
          tone: res.ok ? 'success' : 'error',
          text: res.message,
        });
        return;
      }
      await executePlayProductPurchase(productId, storeProduct);
    },
    [applyAdminFreePurchase, executePlayProductPurchase, googlePlayProducts]
  );

  const handlePurchaseGooglePlayGoldPack = useCallback(
    async (productId: GooglePlayProductId): Promise<ShopActionOutcome> => {
      const storeProduct = googlePlayProducts.find((p) => p.productId === productId) ?? null;
      if (isAdminSandboxActiveRef.current) {
        const res = applyAdminFreePurchase({
          kind: 'google_play_gold_pack',
          goldAmount: storeProduct?.goldAmount ?? 1000,
          packName: storeProduct?.name ?? 'Altın Paketi',
        });
        return { ok: res.ok, message: res.message };
      }
      return executePlayProductPurchase(productId, storeProduct);
    },
    [applyAdminFreePurchase, executePlayProductPurchase, googlePlayProducts]
  );

  const handlePurchaseGooglePlayCrystalPack = useCallback(
    async (productId: GooglePlayProductId): Promise<ShopActionOutcome> => {
      const storeProduct = crystalStoreProducts.find((p) => p.productId === productId) ?? null;
      if (isAdminSandboxActiveRef.current) {
        const res = applyAdminFreePurchase({
          kind: 'google_play_crystal_pack',
          crystalAmount: storeProduct?.crystalAmount ?? 100,
          packName: storeProduct?.name ?? 'Bataklık Kristali Paketi',
        });
        if (res.ok && storeProduct?.crystalAmount) {
          showCrystalEarnToast(storeProduct.crystalAmount, 'Admin Test Paketi');
        }
        return { ok: res.ok, message: res.message };
      }
      return executePlayProductPurchase(productId, storeProduct);
    },
    [applyAdminFreePurchase, crystalStoreProducts, executePlayProductPurchase, showCrystalEarnToast]
  );

  const handlePurchasePermanentExtraLife = useCallback(async (): Promise<ShopActionOutcome> => {
    if (isAdminSandboxActiveRef.current) {
      const res = applyAdminFreePurchase({ kind: 'permanent_extra_life' });
      return { ok: res.ok, message: res.message };
    }
    if (extraLifeStoreProduct.isMaxed) {
      return { ok: false, message: 'Maksimum kalıcı can kapasitesine zaten ulaştın.' };
    }
    return executePlayProductPurchase(extraLifeStoreProduct.productId, extraLifeStoreProduct);
  }, [applyAdminFreePurchase, executePlayProductPurchase, extraLifeStoreProduct]);

  const handleOpenPhoenixOffer = useCallback(() => {
    setPhoenixOfferStatus(null);
    setPhoenixOfferOpen(true);
  }, []);

  const handlePurchasePhoenixGhost = useCallback(async () => {
    if (isAdminSandboxActiveRef.current) {
      const res = applyAdminFreePurchase({ kind: 'phoenix_pack' });
      setPhoenixOfferStatus({
        tone: res.ok ? 'success' : 'info',
        text: res.message,
      });
      return;
    }
    if (phoenixOwned) {
      setPhoenixOfferStatus({
        tone: 'info',
        text: 'Efsanevi Anka Hayaleti hesabında kalıcı olarak aktif.',
      });
      return;
    }
    const outcome = await executePlayProductPurchase(
      GOOGLE_PLAY_PHOENIX_PRODUCT_ID,
      phoenixStoreProduct
    );
    setPhoenixOfferStatus({
      tone: outcome.ok ? 'success' : 'warn',
      text: outcome.message,
    });
  }, [applyAdminFreePurchase, executePlayProductPurchase, phoenixOwned, phoenixStoreProduct]);

  const handleRestorePhoenixPurchases = useCallback(async () => {
    const outcome = await handleRestoreGooglePlayPurchases(false);
    setPhoenixOfferStatus({
      tone: outcome.ok ? 'success' : 'info',
      text: outcome.message,
    });
  }, [handleRestoreGooglePlayPurchases]);

  const handlePurchaseDragonStarterPack = useCallback(async (): Promise<ShopActionOutcome> => {
    if (isAdminSandboxActiveRef.current) {
      const res = applyAdminFreePurchase({ kind: 'dragon_starter' });
      return { ok: res.ok, message: res.message };
    }
    if (dragonOwned) {
      return { ok: false, message: 'Efsanevi Ejderha zaten hesabında kalıcı olarak açık.' };
    }
    return executePlayProductPurchase(
      GOOGLE_PLAY_DRAGON_STARTER_PRODUCT_ID,
      dragonStoreCatalog.starterPack
    );
  }, [applyAdminFreePurchase, dragonOwned, dragonStoreCatalog.starterPack, executePlayProductPurchase]);

  const handlePurchaseDragonSingleUpgrade = useCallback(
    async (offer: GooglePlayDragonSingleUpgradeStoreProduct): Promise<ShopActionOutcome> => {
      if (isAdminSandboxActiveRef.current) {
        const res = applyAdminFreePurchase({
          kind: 'dragon_single_upgrade',
          toLevel: offer.toLevel,
        });
        return { ok: res.ok, message: res.message };
      }
      if (!dragonOwned) {
        return { ok: false, message: 'Önce Efsanevi Ejderha Paketini satın almalısın.' };
      }
      return executePlayProductPurchase(offer.productId, offer);
    },
    [applyAdminFreePurchase, dragonOwned, executePlayProductPurchase]
  );

  const handlePurchaseDragonFullEvolution = useCallback(
    async (offer: GooglePlayDragonFullEvolutionStoreProduct): Promise<ShopActionOutcome> => {
      if (isAdminSandboxActiveRef.current) {
        const res = applyAdminFreePurchase({ kind: 'dragon_full_evolution' });
        return { ok: res.ok, message: res.message };
      }
      if (!dragonOwned) {
        return { ok: false, message: 'Önce Efsanevi Ejderha Paketini satın almalısın.' };
      }
      if (dragonEvolutionLevel >= 5) {
        return { ok: false, message: 'Efsanevi Ejderha zaten maksimum 5. seviyede.' };
      }
      return executePlayProductPurchase(offer.productId, offer);
    },
    [applyAdminFreePurchase, dragonEvolutionLevel, dragonOwned, executePlayProductPurchase]
  );

  // Keep active difficulty's isolated inventory & helper projection synchronized whenever difficulty changes
  useEffect(() => {
    const safeDiff = resolveDifficultyId(selectedDifficulty);
    if (isAdminSandboxActiveRef.current && adminSandboxBundleRef.current) {
      const switchedSandbox = switchAdminSandboxDifficulty(
        adminSandboxBundleRef.current,
        safeDiff
      );
      if (switchedSandbox !== adminSandboxBundleRef.current) {
        adminSandboxBundleRef.current = switchedSandbox;
        setAdminSandboxBundle(switchedSandbox);
      }
      return;
    }
    if (goldWalletRef.current.activeDifficulty === safeDiff) return;
    const switched = switchGoldWalletDifficulty(goldWalletRef.current, safeDiff, {
      persist: true,
    });
    if (switched !== goldWalletRef.current) {
      goldWalletRef.current = switched;
      setGoldWallet(switched);
    }
  }, [selectedDifficulty]);

  // Sync permanent silhouette unlocks for the 12 catalog helpers strictly for the active difficulty
  useEffect(() => {
    if (adminTestActiveRef.current || isAdminSandboxActive || isAdminSandboxActiveRef.current) return;
    const synced = syncWalletCatalogHelperUnlocks(
      goldWalletRef.current,
      activeDifficultyMaxLevel,
      {
        isAdminTest: false,
        persist: true,
      }
    );
    if (synced !== goldWalletRef.current) {
      goldWalletRef.current = synced;
      setGoldWallet(synced);
    }
  }, [activeDifficultyMaxLevel, isAdminSandboxActive, selectedDifficulty]);

  // Auto-display Efsanevi Anka Hayaleti offer card when player enters World Map (once per session if not owned)
  useEffect(() => {
    if (!worldMapOpen) return;
    if (worldMapAdminPreview || map1CeremonyOpen) return;
    if (phoenixOwned) return;
    if (phoenixOfferAutoShownRef.current) return;
    phoenixOfferAutoShownRef.current = true;
    setPhoenixOfferStatus(null);
    setPhoenixOfferOpen(true);
  }, [worldMapOpen, worldMapAdminPreview, map1CeremonyOpen, phoenixOwned]);

  // Auto-display Efsanevi Ejderha Hayaleti intro once on first entry to Level 11+ (Map 2) and each new map zone
  useEffect(() => {
    if (!worldMapOpen) return;
    if (dragonIntroModalOpen || worldMapDragonDetailOpen || phoenixOfferOpen || map1CeremonyOpen) {
      return;
    }
    const timer = window.setTimeout(() => {
      const shouldShow = shouldShowDragonMapIntro({
        state: dragonMapIntroRef.current,
        difficulty: selectedDifficulty,
        zoneId: worldMapActiveZone,
        highestUnlockedLevel: activeMapProgress.highestUnlockedLevel,
        isDragonOwned: dragonOwned,
        isAdminPreview: worldMapAdminPreview,
        map1CeremonyOpen,
        phoenixOfferOpen,
      });
      if (!shouldShow) return;
      const nextIntro = markDragonMapIntroShown(
        dragonMapIntroRef.current,
        selectedDifficulty,
        worldMapActiveZone,
        { persist: true }
      );
      dragonMapIntroRef.current = nextIntro;
      setDragonMapIntroState(nextIntro);
      setDragonIntroModalOpen(true);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [
    worldMapOpen,
    worldMapActiveZone,
    selectedDifficulty,
    activeMapProgress.highestUnlockedLevel,
    dragonOwned,
    worldMapAdminPreview,
    map1CeremonyOpen,
    phoenixOfferOpen,
    dragonIntroModalOpen,
    worldMapDragonDetailOpen,
  ]);

  // On Android launch & foreground resume, automatically reconcile any pending or unconsumed Play purchases
  useEffect(() => {
    if (!isAndroidGooglePlay) return;
    void refreshGooglePlayStoreCatalog();
    void handleRestoreGooglePlayPurchases(true);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void handleRestoreGooglePlayPurchases(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [handleRestoreGooglePlayPurchases, isAndroidGooglePlay, refreshGooglePlayStoreCatalog]);

  const [adminPanelOpen, setAdminPanelOpen] = useState(false);
  const [goldAdBusy, setGoldAdBusy] = useState(false);
  const [goldAdNotice, setGoldAdNotice] = useState<string | null>(null);
  const wasPlayingBeforeGoldRef = useRef(false);
  const wasPlayingBeforeShopRef = useRef(false);
  const wasPlayingBeforeProgressionRef = useRef(false);
  const wasPlayingBeforeDailyLoginRef = useRef(false);
  const wasPlayingBeforeSettingsRef = useRef(false);
  const wasPlayingBeforeGuideRef = useRef(false);
  const wasPlayingBeforeAdminRef = useRef(false);
  const adminTestActiveRef = useRef(false);

  // Query server whether an optional ADMIN_PASSCODE fallback is enabled (no secret ever leaves the server)
  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/status')
      .then((res) => (res.ok ? res.json() : { passcodeConfigured: false }))
      .then((data: { passcodeConfigured?: boolean }) => {
        if (!cancelled) {
          setAdminPasscodeConfigured(Boolean(data?.passcodeConfigured));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAdminPasscodeConfigured(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Cryptographic server-side administrator authorization check:
  // Sends the signed-in Firebase Auth ID token via Authorization: Bearer <token>
  // (never trusts spoofable client email strings).
  useEffect(() => {
    let cancelled = false;

    const verifyAdmin = async () => {
      if (!authUser && !adminQueryEnabled) {
        if (!adminTokenRef.current) {
          setCanAccessAdmin(false);
          setAdminEmail(null);
        }
        return;
      }

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authUser) {
        try {
          const idToken = await authUser.getIdToken();
          if (idToken) {
            headers.Authorization = `Bearer ${idToken}`;
          }
        } catch {
          // Proceed to devModeQuery check if available; server will fail closed otherwise
        }
      }

      const verifiedNativeAdminEmail =
        authUser?.emailVerified === true &&
        authUser.email?.trim().toLowerCase() === 'sedatucoz@gmail.com'
          ? authUser.email.trim().toLowerCase()
          : null;

      try {
        const res = await fetch('/api/admin/authorize', {
          method: 'POST',
          headers,
          body: JSON.stringify({ devModeQuery: adminQueryEnabled }),
        });
        if (!res.ok && res.status === 404 && verifiedNativeAdminEmail) {
          // Static Capacitor Android WebView has no local Express /api server; allow verified Firebase admin account
          if (!cancelled) {
            setCanAccessAdmin(true);
            setAdminEmail(verifiedNativeAdminEmail);
          }
          return;
        }
        const data = (res.ok ? await res.json() : { authorized: false }) as {
          authorized?: boolean;
          adminToken?: string;
          email?: string | null;
        };
        if (!cancelled) {
          if (data?.authorized) {
            adminTokenRef.current = data.adminToken ?? null;
            setCanAccessAdmin(true);
            setAdminEmail(data.email ?? authUser?.email ?? null);
          } else {
            adminTokenRef.current = null;
            setCanAccessAdmin(false);
            setAdminEmail(null);
            setAdminPanelOpen(false);
          }
        }
      } catch {
        if (!cancelled) {
          if (verifiedNativeAdminEmail) {
            setCanAccessAdmin(true);
            setAdminEmail(verifiedNativeAdminEmail);
          } else {
            adminTokenRef.current = null;
            setCanAccessAdmin(false);
            setAdminEmail(null);
          }
        }
      }
    };

    void verifyAdmin();
    return () => {
      cancelled = true;
    };
  }, [authUser, adminQueryEnabled]);

  const handleVerifyAdminPasscode = useCallback(
    async (passcode: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/admin/authorize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passcode }),
        });
        const data = (await res.json()) as {
          authorized?: boolean;
          adminToken?: string;
          email?: string | null;
          error?: string;
        };
        if (res.ok && data?.authorized) {
          adminTokenRef.current = data.adminToken ?? null;
          setCanAccessAdmin(true);
          setAdminEmail(data.email ?? 'Admin Passcode');
          return { ok: true };
        }
        return { ok: false, error: data?.error || 'Yönetici kodu doğrulanamadı.' };
      } catch {
        return { ok: false, error: 'Sunucu doğrulamasına ulaşılamadı.' };
      }
    },
    []
  );

  const [hud, setHud] = useState<HudSnapshot>({
    phase: autostart ? 'playing' : 'title',
    difficulty: selectedDifficulty,
    difficultyMultiplier: getDifficultyMultiplier(selectedDifficulty),
    level: initialCfg.level,
    levelCaught: 0,
    levelXp: 0,
    levelRequiredXp: initialCfg.requiredXp,
    levelXpPercent: initialCfg.level >= MAX_PLAYABLE_RELEASE_LEVEL ? 100 : 0,
    levelXpRemaining: initialCfg.level >= MAX_PLAYABLE_RELEASE_LEVEL ? 0 : initialCfg.requiredXp,
    isMaxLevel: initialCfg.level >= MAX_PLAYABLE_RELEASE_LEVEL,
    lifeLossTick: 0,
    lastExpGain: null,
    levelIntro: null,
    levelScore: 0,
    levelStartScore: 0,
    levelRequiredPoints: initialCfg.requiredPoints,
    levelTarget: initialCfg.requiredPoints,
    levelRemaining: initialCfg.requiredPoints,
    levelTransition: null,
    score: 0,
    bestScore: initialBestScore,
    timeRemaining: initialCfg.timeLimitSeconds,
    caughtCount: 0,
    missedCount: 0,
    maxEscapedGhosts: getMaxEscapedGhosts(selectedDifficulty),
    gameOverReason: null,
    reviveUsedInSession: false,
    lives: 3,
    maxLives: computeMaxLifeCapacity(permanentExtraLifeRef.current.purchasedPackCount),
    runLivesCollected: 0,
    lifeGainTick: 0,
    streak: 0,
    maxCombo: 0,
    comboMultiplier: 1,
    comboNextMultiplier: 2,
    comboNextThreshold: 5,
    comboProgressInTier: 0,
    comboStepSize: 5,
    comboBreakActive: false,
    comboBreakPrevMultiplier: 1,
    comboLevelUpActive: false,
    runXp: 0,
    runCoins: 0,
    coinGainTick: 0,
    lastCoinGain: 0,
    newGhostUnlock: null,
    boss: null,
    bossDefeat: null,
    isAdminTest: false,
    adminSpeedMultiplier: 1,
    helperCompanion: null,
    abilities: buildAbilityHudSnapshot(createInitialAbilityRuntimeState(), selectedDifficulty),
    summary: null,
  });
  const hudPhaseRef = useRef(hud.phase);
  hudPhaseRef.current = hud.phase;

  // Efsanevi Anka Hayaleti daily 2-hour usage quota ticker:
  // Decrements strictly while owned + equipped + ON + actively playing ('playing') + foreground visible.
  // Pauses immediately on pause, menu, map, helper switch, OFF toggle, backgrounding, or close.
  const phoenixQuotaTickActive =
    !isAdminSandboxActive &&
    phoenixOwned &&
    effectiveGoldWallet.equippedHelperId === PHOENIX_HELPER_ID &&
    helperEnabled &&
    hud.phase === 'playing' &&
    !worldMapOpen &&
    !shopOpen &&
    !settingsOpen &&
    !progressionOpen &&
    !dailyLoginOpen &&
    !goldOptionsOpen &&
    !tutorialGuideOpen &&
    !levelCompleteData &&
    !levelCompleteCelebration;

  useEffect(() => {
    if (!phoenixQuotaTickActive) return;
    let lastPerfMs = performance.now();
    let lastWallMs = Date.now();
    let isForeground =
      typeof document === 'undefined' ? true : document.visibilityState === 'visible';

    const onVisibilityOrBlur = () => {
      isForeground =
        typeof document === 'undefined' ? true : document.visibilityState === 'visible';
      lastPerfMs = performance.now();
      lastWallMs = Date.now();
    };
    document.addEventListener('visibilitychange', onVisibilityOrBlur);
    window.addEventListener('pagehide', onVisibilityOrBlur);

    const timerId = window.setInterval(() => {
      const nowPerf = performance.now();
      const nowWall = Date.now();
      const monotonicElapsedMs = Math.max(0, nowPerf - lastPerfMs);
      lastPerfMs = nowPerf;
      const prevWall = lastWallMs;
      lastWallMs = nowWall;

      const visibleNow =
        isForeground &&
        (typeof document === 'undefined' || document.visibilityState === 'visible');
      if (!visibleNow) return;

      const elapsedSec = Math.max(1, Math.min(2, Math.round(monotonicElapsedMs / 1000)));
      const nextQuota = tickPhoenixDailyQuota(phoenixDailyQuotaRef.current, elapsedSec, {
        isPhoenixOwned: true,
        isPhoenixActive: true,
        isHelperEnabled: true,
        isPlaying: true,
        isForeground: true,
        nowMs: Math.max(nowWall, trustedNowMsRef.current),
        isServerVerifiedTime: false,
        monotonicElapsedMs,
        previousWallMs: prevWall,
      });
      if (nextQuota !== phoenixDailyQuotaRef.current) {
        commitPhoenixDailyQuotaUpdate(nextQuota);
      }
    }, 1000);

    return () => {
      window.clearInterval(timerId);
      document.removeEventListener('visibilitychange', onVisibilityOrBlur);
      window.removeEventListener('pagehide', onVisibilityOrBlur);
    };
  }, [phoenixQuotaTickActive, commitPhoenixDailyQuotaUpdate]);

  // Persist live gameplay life changes per difficulty so missing lives carry across levels
  // (never auto-refilled on level transition; cleared cleanly when lives reach 0 on Game Over).
  useEffect(() => {
    if (hud.isAdminTest || adminTestActiveRef.current) return;
    if (hud.phase !== 'playing' && hud.phase !== 'paused' && hud.phase !== 'gameover') {
      return;
    }
    const diff = selectedDifficultyRef.current;
    const nextStore = recordCurrentLivesForDifficulty(
      activeLivesStoreRef.current,
      diff,
      hud.lives,
      permanentMaxLives,
      false
    );
    commitActiveLivesUpdate(nextStore);
  }, [hud.phase, hud.lives, hud.isAdminTest, permanentMaxLives, commitActiveLivesUpdate]);

  // Sync persisted Music & SFX master volumes into swampAudio without touching sound synthesis
  useEffect(() => {
    swampAudio.setMusicVolume(playerSettings.musicVolume / 100);
    swampAudio.setSfxVolume(playerSettings.sfxVolume / 100);
  }, [playerSettings.musicVolume, playerSettings.sfxVolume]);

  // Preload ghost tap WAV early and stop all managed tracks cleanly on unmount
  useEffect(() => {
    swampAudio.preloadGhostTapSound();
    if (typeof window !== 'undefined') {
      (window as unknown as { __SWAMP_AUDIO_STATE__?: () => ReturnType<typeof swampAudio.getDiagnostics> }).__SWAMP_AUDIO_STATE__ =
        () => swampAudio.getDiagnostics();
    }
    return () => {
      swampAudio.syncMusicState({ track: 'none', triggerKey: null, loop: false });
    };
  }, []);

  // Unified mutually exclusive priority audio coordinator:
  // 1. Videos -> none  2. Reward Chest -> reward_chest  3. Level Complete (celebration + modal) -> level_complete
  // 4. Main Menu / World Map -> menu_map (seamless loop)  5. Active Gameplay -> gameplay (seamless loop)
  const activeLevelCompleteAudioKey =
    levelCompleteCelebration?.completionId ?? levelCompleteData?.completionId ?? null;

  const activeMusicDecision = useMemo(
    () =>
      resolveActiveMusicState({
        introPlaying,
        activeDifficultyIntro,
        hudPhase: hud.phase,
        worldMapOpen,
        levelCompleteKey: activeLevelCompleteAudioKey,
        levelCompleteVideoPlaying: false,
        rewardChestOpen: rewardChestAudioState.active,
        rewardChestKey: rewardChestAudioState.triggerKey,
      }),
    [
      introPlaying,
      activeDifficultyIntro,
      hud.phase,
      worldMapOpen,
      activeLevelCompleteAudioKey,
      levelCompleteData,
      rewardChestAudioState,
    ]
  );

  const isEcoPerformanceMode = useMemo(
    () => resolvePerformanceProfile(playerSettings.performanceMode).id === 'eco',
    [playerSettings.performanceMode]
  );

  const flushPendingGameplayPersistenceRef = useRef<() => void>(() => {});
  const scheduleGameplayPersistenceFlushRef = useRef<() => void>(() => {});

  useEffect(() => {
    document.documentElement.dataset.perfProfile = resolvePerformanceProfile(
      playerSettings.performanceMode
    ).id;
  }, [playerSettings.performanceMode]);

  useEffect(() => {
    swampAudio.syncMusicState(activeMusicDecision);
  }, [activeMusicDecision]);

  // Verify Firestore server reachability & preload real rewarded ad SDK only if configured
  useEffect(() => {
    void testFirestoreConnection();
    if (rewardedAds.isConfigured()) {
      void rewardedAds.preload().then((ready) => {
        setRewardedAdAvailable(ready || rewardedAds.isConfigured());
      });
    }
  }, []);

  // If autostart=1, initialize a server session right away
  useEffect(() => {
    if (autostart) {
      void startRunSession(selectedDifficultyRef.current).then((sess) => {
        activeSessionRef.current = sess;
      });
    }
  }, [autostart]);

  // Subscribe to Firebase Auth changes & auto-sync pending offline scores
  useEffect(() => {
    const unsubscribe = subscribeAuth(async (user) => {
      setAuthUser(user);
      authUserRef.current = user;
      if (user) {
        try {
          const onlineProfile = await ensureOnlinePlayerProfile(user, profileRef.current);
          setProfile(onlineProfile);
          profileRef.current = onlineProfile;

          const flushed = await flushPendingOfflineScores(user, onlineProfile);
          const migratedProfile = await migrateGuestWalletIfNeeded(user, flushed.updatedProfile);
          setProfile(migratedProfile);
          const reconciledWallet = reconcileWalletWithExternalBalance(
            goldWalletRef.current,
            migratedProfile.totalCoins
          );
          goldWalletRef.current = reconciledWallet;
          setGoldWallet(reconciledWallet);
          saveGoldWallet(reconciledWallet);
          const syncedProfile: PlayerProfileData = {
            ...migratedProfile,
            totalCoins: reconciledWallet.balance,
          };
          setProfile(syncedProfile);
          profileRef.current = syncedProfile;
          setPendingCount(flushed.remaining);
          if (flushed.flushed > 0) {
            setSubmitFeedback((prev) =>
              prev.status === 'guest_local' || prev.status === 'offline_queued'
                ? {
                    ...prev,
                    status: 'saved',
                    message: 'Skorun doğrulandı ve online sıralamaya kaydedildi.',
                    pendingCount: flushed.remaining,
                  }
                : prev
            );
          }
        } catch {
          // Keep current local profile if offline during auth boot
        }
      } else {
        const guest = readLocalGuestProfile();
        const syncedGuest: PlayerProfileData = {
          ...guest,
          totalCoins: goldWalletRef.current.balance,
        };
        setProfile(syncedGuest);
        profileRef.current = syncedGuest;
      }
    });
    return () => unsubscribe();
  }, []);

  // Track browser online/offline transitions and auto-flush pending scores on reconnect
  useEffect(() => {
    const handleOnline = async () => {
      setIsOnline(true);
      if (authUserRef.current && !profileRef.current.isGuest) {
        const res = await flushPendingOfflineScores(
          authUserRef.current,
          profileRef.current
        );
        setProfile(res.updatedProfile);
        profileRef.current = res.updatedProfile;
        setPendingCount(res.remaining);
        if (res.flushed > 0) {
          setSubmitFeedback((prev) =>
            prev.status === 'offline_queued'
              ? {
                  ...prev,
                  status: 'saved',
                  message: 'Bağlantı sağlandı! Bekleyen skorun online sıralamaya gönderildi.',
                  pendingCount: res.remaining,
                }
              : prev
          );
        }
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const pendingBestScoreRef = useRef<number | null>(null);
  const handleBestScoreChange = useCallback((bestScore: number) => {
    if (adminTestActiveRef.current) return;
    if (pendingBestScoreRef.current === null || bestScore > pendingBestScoreRef.current) {
      pendingBestScoreRef.current = bestScore;
      scheduleGameplayPersistenceFlushRef.current();
    }
  }, []);

  const openAutomaticWorldMap = useCallback(
    (
      difficultyOverride?: DifficultyId,
      forcedZone?: MapZoneId,
      options?: { skipIntroCheck?: boolean; focusLevel?: number | null }
    ) => {
      const targetDiff = resolveDifficultyId(difficultyOverride ?? selectedDifficultyRef.current);
      if (selectedDifficultyRef.current !== targetDiff) {
        setSelectedDifficulty(targetDiff);
        selectedDifficultyRef.current = targetDiff;
        setStoredDifficulty(targetDiff);
      }
      const diffProgress = getDifficultyMapProgress(mapProgressStoreRef.current, targetDiff);
      const explicitFocus = options?.focusLevel ?? null;
      const targetZone =
        forcedZone ??
        (explicitFocus !== null
          ? getMapZoneForLevel(explicitFocus).id
          : getAutomaticMapZone(diffProgress));

      // World Map opens cleanly without auto-playing the 2nd intro video
      // (the 2nd intro video is strictly triggered on first BAŞLAT press).
      setWorldMapAdminPreview(false);
      setMap1CeremonyOpen(false);
      setWorldMapFocusLevel(explicitFocus);
      setWorldMapZone(targetZone);
      setWorldMapActiveZone(targetZone);
      setWorldMapOpen(true);
    },
    []
  );

  // Selects difficulty on the Title Screen or Settings without interrupting an active level
  const handleSelectDifficulty = useCallback((difficulty: DifficultyId) => {
    const safe = normalizeActiveDifficultyId(difficulty);
    setTitleSelectedDifficulty(safe);
    titleSelectedDifficultyRef.current = safe;
    setTitleSelectionWarning(null);
    setSelectedDifficulty(safe);
    selectedDifficultyRef.current = safe;
    setStoredDifficulty(safe);
    const switchedWallet = switchGoldWalletDifficulty(goldWalletRef.current, safe, {
      persist: true,
    });
    if (switchedWallet !== goldWalletRef.current) {
      goldWalletRef.current = switchedWallet;
      setGoldWallet(switchedWallet);
    }
    // Mid-level changes take effect on the next level without mutating the running round
    if (hudPhaseRef.current !== 'playing' && hudPhaseRef.current !== 'paused') {
      canvasHandleRef.current?.setDifficulty(safe);
    }
  }, []);

  const handleDifficultyIntroDiagnosticError = useCallback(() => {
    // Keep activeDifficultyIntro mounted so the player never gets kicked back to Main Menu;
    // DifficultyIntroPlayer handles bounded auto-retries and explicit manual retry without
    // marking this difficulty completed or opening the map.
  }, []);

  const commitPendingSummaryOnce = useCallback(async (overrideSummary?: RunSummary) => {
    const summary = overrideSummary ?? pendingSummaryRef.current;
    if (!summary || summary.isAdminTest) return;

    const session = activeSessionRef.current;
    const commitKey = `${session?.sessionId ?? 'local'}:${summary.runId}`;
    if (committedRunKeyRef.current === commitKey) {
      return;
    }
    committedRunKeyRef.current = commitKey;
    pendingSummaryRef.current = null;
    activeSessionRef.current = null;
    setSummaryCommitted(true);

    setSubmitFeedback({
      status: 'submitting',
      message: 'Skorun doğrulanıyor ve kaydediliyor...',
      rank: null,
      pendingCount: readPendingQueue().length,
    });

    const { feedback, updatedProfile } = await submitCompletedRun(
      summary,
      session,
      authUserRef.current,
      profileRef.current
    );

    // Credit only gameplay coins not already banked by a prior completed level in this same run
    const unbankedGameplayCoins = Math.max(
      0,
      Math.floor((summary.earnedCoins ?? 0) - creditedRunCoinsRef.current)
    );
    let finalWallet = goldWalletRef.current;
    if (unbankedGameplayCoins > 0) {
      const creditRes = creditGoldToWallet(finalWallet, {
        amount: unbankedGameplayCoins,
        source: 'normal_ghost',
        label: `Av Altınları (Seviye ${summary.levelReached})`,
        idempotencyKey: `run_unbanked:${commitKey}`,
        difficulty: summary.difficulty,
        isAdminTest: summary.isAdminTest,
      });
      if (creditRes.ok) {
        finalWallet = creditRes.wallet;
        goldWalletRef.current = finalWallet;
        setGoldWallet(finalWallet);
        saveGoldWallet(finalWallet);
        creditedRunCoinsRef.current += creditRes.appliedAmount;
      }
    }

    const syncedProfile: PlayerProfileData = {
      ...updatedProfile,
      totalCoins: finalWallet.balance,
    };
    setProfile(syncedProfile);
    profileRef.current = syncedProfile;
    if (!authUserRef.current) {
      writeLocalGuestProfile(syncedProfile);
    }
    setPendingCount(feedback.pendingCount);
    setSubmitFeedback(feedback);
    if (syncedProfile.bestScore > readStoredBestScore()) {
      writeStoredBestScore(syncedProfile.bestScore);
    }
  }, []);

  const beginSignedRun = useCallback((difficulty: DifficultyId) => {
    setSubmitFeedback(INITIAL_SUBMIT_FEEDBACK);
    setSummaryCommitted(false);
    setReviveNotice(null);
    pendingSummaryRef.current = null;
    committedRunKeyRef.current = null;
    activeSessionRef.current = null;
    creditedRunCoinsRef.current = 0;
    void startRunSession(difficulty).then((sess) => {
      activeSessionRef.current = sess;
    });
  }, []);

  const launchArenaLevelDirect = useCallback(
    (targetDiff: DifficultyId, nextLevel: number) => {
      adminTestActiveRef.current = false;
      startConfirmContinueBusyRef.current = false;
      setTitleSelectionWarning(null);
      setStartConfirmState(null);
      setSelectedDifficulty(targetDiff);
      selectedDifficultyRef.current = targetDiff;
      setStoredDifficulty(targetDiff);
      const switchedWallet = switchGoldWalletDifficulty(goldWalletRef.current, targetDiff, {
        persist: true,
      });
      if (switchedWallet !== goldWalletRef.current) {
        goldWalletRef.current = switchedWallet;
        setGoldWallet(switchedWallet);
      }
      setWorldMapOpen(false);
      setMap1CeremonyOpen(false);
      setWorldMapAdminPreview(false);

      const reachedRes = applyGameplayProgressionEvent(progressionRef.current, {
        type: 'level_started',
        level: nextLevel,
        difficulty: targetDiff,
        isAdminTest: false,
      });
      if (reachedRes.changed) {
        progressionRef.current = reachedRes.state;
        setProgression(reachedRes.state);
        saveProgressionState(reachedRes.state);
      }
      recordLevelStartedOnMap(targetDiff, nextLevel);
      beginSignedRun(targetDiff);
      const startingLives = resolveStartingLivesForLevel(
        activeLivesStoreRef.current,
        targetDiff,
        permanentMaxLives,
        'continue_progression'
      );
      canvasHandleRef.current?.setDifficulty(targetDiff);
      canvasHandleRef.current?.startLevel(nextLevel, targetDiff, startingLives);
    },
    [beginSignedRun, permanentMaxLives, recordLevelStartedOnMap]
  );

  const prepareArenaWithStartConfirm = useCallback(
    (targetDiff: DifficultyId, nextLevel: number) => {
      adminTestActiveRef.current = false;
      startConfirmContinueBusyRef.current = false;
      setTitleSelectionWarning(null);
      setSelectedDifficulty(targetDiff);
      selectedDifficultyRef.current = targetDiff;
      setStoredDifficulty(targetDiff);
      const switchedWallet = switchGoldWalletDifficulty(goldWalletRef.current, targetDiff, {
        persist: true,
      });
      if (switchedWallet !== goldWalletRef.current) {
        goldWalletRef.current = switchedWallet;
        setGoldWallet(switchedWallet);
      }

      setWorldMapOpen(false);
      setMap1CeremonyOpen(false);
      setWorldMapAdminPreview(false);

      // If SwampCanvas is currently unmounted (e.g. during a fullscreen video), defer safely until mounted.
      if (!canvasHandleRef.current) {
        pendingArenaLaunchNonceRef.current += 1;
        setPendingArenaLaunch(
          createPendingArenaLaunch(
            targetDiff,
            nextLevel,
            'start_confirm',
            pendingArenaLaunchNonceRef.current
          )
        );
        return;
      }

      canvasHandleRef.current.setDifficulty(targetDiff);
      const startingLives = resolveStartingLivesForLevel(
        activeLivesStoreRef.current,
        targetDiff,
        permanentMaxLives,
        'continue_progression'
      );
      // Load the next playable level's gameplay arena directly in a frozen pre-start hold
      // (zero ghosts spawned, zero timer drain, zero penalties) with OYUNA BAŞLA? on top.
      canvasHandleRef.current.prepareLevelForStartConfirm(
        nextLevel,
        targetDiff,
        startingLives
      );
      setStartConfirmState({ difficulty: targetDiff, level: nextLevel });
    },
    [permanentMaxLives]
  );

  // Execute any queued post-video arena launch immediately once SwampCanvas mounts
  useEffect(() => {
    if (!pendingArenaLaunch || introPlaying || activeDifficultyIntro) return;
    if (!canvasHandleRef.current) return;
    const launch = pendingArenaLaunch;
    setPendingArenaLaunch(null);
    if (launch.mode === 'direct_play') {
      launchArenaLevelDirect(launch.difficulty, launch.level);
    } else {
      prepareArenaWithStartConfirm(launch.difficulty, launch.level);
    }
  }, [
    pendingArenaLaunch,
    introPlaying,
    activeDifficultyIntro,
    launchArenaLevelDirect,
    prepareArenaWithStartConfirm,
  ]);

  const handleDifficultyIntroComplete = useCallback(
    (difficulty: DifficultyId) => {
      // Prevent duplicate video-end / skip callbacks from double-triggering
      if (difficultyIntroHandledRef.current) return;
      difficultyIntroHandledRef.current = true;
      startButtonBusyRef.current = false;

      const safe = resolveDifficultyId(difficulty);
      markDifficultyIntroCompleted(safe);
      const diffProgress = getDifficultyMapProgress(mapProgressStoreRef.current, safe);
      const nextLevel = resolveNextPlayableLevel(diffProgress);
      const decision = resolvePostDifficultyIntroAction({
        difficulty: safe,
        nextPlayableLevel: nextLevel,
      });

      // Video 2 transitions directly into the target playable level (Level 1 on first install,
      // or next playable level for returning players) without redirecting to World Map.
      setStartConfirmState(null);
      setWorldMapOpen(false);
      setWorldMapAdminPreview(false);
      setMap1CeremonyOpen(false);
      setActiveDifficultyIntro(null);
      if (canvasHandleRef.current) {
        setPendingArenaLaunch(null);
        launchArenaLevelDirect(decision.difficulty, decision.level);
      } else {
        pendingArenaLaunchNonceRef.current += 1;
        setPendingArenaLaunch(
          createPendingArenaLaunch(
            decision.difficulty,
            decision.level,
            'direct_play',
            pendingArenaLaunchNonceRef.current
          )
        );
      }
    },
    [launchArenaLevelDirect]
  );

  const handleStart = useCallback(() => {
    // Guard against duplicate clicks / double events while a transition, video, or map is active
    if (
      startButtonBusyRef.current ||
      activeDifficultyIntro ||
      pendingArenaLaunch ||
      startConfirmState ||
      worldMapOpen ||
      hudPhaseRef.current === 'playing'
    ) {
      return;
    }
    adminTestActiveRef.current = false;
    const selected = titleSelectedDifficultyRef.current;
    if (!selected) {
      setTitleSelectionWarning('Lütfen önce bir zorluk seviyesi seç!');
      return;
    }
    startButtonBusyRef.current = true;
    window.setTimeout(() => {
      startButtonBusyRef.current = false;
    }, 450);

    const targetDiff = resolveDifficultyId(selected);
    setTitleSelectionWarning(null);
    setSelectedDifficulty(targetDiff);
    selectedDifficultyRef.current = targetDiff;
    setStoredDifficulty(targetDiff);
    const switchedWallet = switchGoldWalletDifficulty(goldWalletRef.current, targetDiff, {
      persist: true,
    });
    if (switchedWallet !== goldWalletRef.current) {
      goldWalletRef.current = switchedWallet;
      setGoldWallet(switchedWallet);
    }
    canvasHandleRef.current?.setDifficulty(targetDiff);

    const diffProgress = getDifficultyMapProgress(mapProgressStoreRef.current, targetDiff);
    const nextLevel = resolveNextPlayableLevel(diffProgress);
    const decision = resolveMainMenuStartAction({
      difficulty: targetDiff,
      nextPlayableLevel: nextLevel,
      shouldPlayIntroVideo: shouldPlayDifficultyIntro(targetDiff),
    });

    if (decision.action === 'play_difficulty_intro') {
      difficultyIntroHandledRef.current = false;
      setWorldMapOpen(false);
      setWorldMapAdminPreview(false);
      setMap1CeremonyOpen(false);
      setStartConfirmState(null);
      setActiveDifficultyIntro(decision.difficulty);
      return;
    }

    // Direct level start: Level 1 on first install, or next playable level for saved players
    // without auto-opening World Map or showing an unnecessary confirmation modal.
    if (canvasHandleRef.current) {
      launchArenaLevelDirect(decision.difficulty, decision.level);
    } else {
      pendingArenaLaunchNonceRef.current += 1;
      setPendingArenaLaunch(
        createPendingArenaLaunch(
          decision.difficulty,
          decision.level,
          'direct_play',
          pendingArenaLaunchNonceRef.current
        )
      );
    }
  }, [
    activeDifficultyIntro,
    pendingArenaLaunch,
    startConfirmState,
    worldMapOpen,
    launchArenaLevelDirect,
  ]);

  const handleConfirmStartContinue = useCallback(() => {
    if (!startConfirmState || startConfirmContinueBusyRef.current) return;
    startConfirmContinueBusyRef.current = true;
    window.setTimeout(() => {
      startConfirmContinueBusyRef.current = false;
    }, 450);
    const { difficulty, level } = startConfirmState;
    const pendingIntro = getPendingLevelGhostIntro(level, seenLevelGhostIntrosRef.current);
    if (pendingIntro) {
      const updatedSeen = markLevelGhostIntroSeen(pendingIntro.introId);
      seenLevelGhostIntrosRef.current = updatedSeen;
      setSeenLevelGhostIntros(updatedSeen);
    }
    setStartConfirmState(null);

    const reachedRes = applyGameplayProgressionEvent(progressionRef.current, {
      type: 'level_started',
      level,
      difficulty,
      isAdminTest: false,
    });
    if (reachedRes.changed) {
      progressionRef.current = reachedRes.state;
      setProgression(reachedRes.state);
      saveProgressionState(reachedRes.state);
    }
    recordLevelStartedOnMap(difficulty, level);
    beginSignedRun(difficulty);
    const confirmed = canvasHandleRef.current?.confirmArenaStart() ?? false;
    if (!confirmed) {
      // Defensive fallback: if the arena was not in pre-start confirm hold, start the level directly
      // rather than dumping the player back to the Main Menu.
      const startingLives = resolveStartingLivesForLevel(
        activeLivesStoreRef.current,
        difficulty,
        permanentMaxLives,
        'continue_progression'
      );
      canvasHandleRef.current?.startLevel(level, difficulty, startingLives);
    }
  }, [startConfirmState, beginSignedRun, permanentMaxLives, recordLevelStartedOnMap]);

  const handleConfirmStartReturnHome = useCallback(() => {
    startConfirmContinueBusyRef.current = false;
    setStartConfirmState(null);
    canvasHandleRef.current?.returnToTitle();
  }, []);

  const handleConfirmStartOpenMap = useCallback(() => {
    if (!startConfirmState) return;
    startConfirmContinueBusyRef.current = false;
    const { difficulty } = startConfirmState;
    setStartConfirmState(null);
    canvasHandleRef.current?.returnToTitle();
    openAutomaticWorldMap(difficulty, undefined, { skipIntroCheck: true });
  }, [startConfirmState, openAutomaticWorldMap]);

  const handleSkipStartConfirmGhostIntro = useCallback((introId: string) => {
    const updatedSeen = markLevelGhostIntroSeen(introId);
    seenLevelGhostIntrosRef.current = updatedSeen;
    setSeenLevelGhostIntros(updatedSeen);
  }, []);

  const handleRestart = useCallback(() => {
    levelCompleteDelayRef.current.cancelPending();
    setLevelCompleteCelebration(null);
    setLevelCompleteData(null);
    adminTestActiveRef.current = false;
    setActiveInGameGhostIntro(null);
    notificationPauseGuardRef.current = resetNotificationPauseGuard();
    const diff = selectedDifficultyRef.current;
    const isFreshAfterGameOver = hud.phase === 'gameover' || hud.lives <= 0;
    const launchRestart = () => {
      beginSignedRun(diff);
      if (isFreshAfterGameOver) {
        // Brand-new run after Game Over starts cleanly at full maxLives
        const cleared = recordCurrentLivesForDifficulty(
          activeLivesStoreRef.current,
          diff,
          0,
          permanentMaxLives,
          false
        );
        commitActiveLivesUpdate(cleared);
        canvasHandleRef.current?.restart(diff);
      } else {
        // Mid-run quick restart preserves any missing lives (never auto-refills)
        const preservedLives = resolveStartingLivesForLevel(
          activeLivesStoreRef.current,
          diff,
          permanentMaxLives,
          'continue_progression'
        );
        canvasHandleRef.current?.startLevel(hud.level, diff, preservedLives);
      }
    };
    // Commit any uncommitted Game Over run first so permanent XP, Coins & Extra Lives are never lost
    if (pendingSummaryRef.current) {
      void commitPendingSummaryOnce().finally(launchRestart);
      return;
    }
    launchRestart();
  }, [
    beginSignedRun,
    commitActiveLivesUpdate,
    commitPendingSummaryOnce,
    hud.level,
    hud.lives,
    hud.phase,
    permanentMaxLives,
  ]);

  const markIsolatedAdminSession = useCallback(() => {
    adminTestActiveRef.current = true;
    pendingSummaryRef.current = null;
    committedRunKeyRef.current = null;
    activeSessionRef.current = null;
    setSummaryCommitted(true);
    setReviveNotice(null);
    setSubmitFeedback(INITIAL_SUBMIT_FEEDBACK);
  }, []);

  const handleOpenAdminPanel = useCallback(() => {
    if (!canAccessAdmin) return;
    const currentlyPlaying = hud.phase === 'playing';
    wasPlayingBeforeAdminRef.current = currentlyPlaying;
    if (currentlyPlaying) {
      canvasHandleRef.current?.pause();
    }
    setAdminPanelOpen(true);
  }, [canAccessAdmin, hud.phase]);

  const handleCloseAdminPanel = useCallback(() => {
    setAdminPanelOpen(false);
    if (wasPlayingBeforeAdminRef.current) {
      wasPlayingBeforeAdminRef.current = false;
      canvasHandleRef.current?.resume();
    }
  }, []);

  const ensureAdminSandboxBundle = useCallback((): AdminSandboxBundle | null => {
    if (!canAccessAdminRef.current) return null;
    if (adminSandboxBundleRef.current) return adminSandboxBundleRef.current;
    const created = createAdminSandboxBundle({
      goldWallet: goldWalletRef.current,
      crystalWallet: crystalWalletRef.current,
      permanentExtraLife: permanentExtraLifeRef.current,
      progression: progressionRef.current,
    });
    adminSandboxBundleRef.current = created;
    setAdminSandboxBundle(created);
    return created;
  }, []);

  const handleToggleAdminSandbox = useCallback(
    (active: boolean) => {
      if (!canAccessAdminRef.current) return;
      if (active) {
        ensureAdminSandboxBundle();
      } else {
        adminSandboxBundleRef.current = null;
        setAdminSandboxBundle(null);
      }
    },
    [ensureAdminSandboxBundle]
  );

  const handleUnlockAllAdminContent = useCallback(
    (helperLevel = 5) => {
      const base = ensureAdminSandboxBundle();
      if (!base) return;
      const unlocked = unlockAllAdminSandboxContent(base, canAccessAdminRef.current, helperLevel);
      adminSandboxBundleRef.current = unlocked;
      setAdminSandboxBundle(unlocked);
      swampAudio.unlock();
      swampAudio.playCollectGold();
    },
    [ensureAdminSandboxBundle]
  );

  const handleAdminSelectHelper = useCallback(
    (helperId: HelperId, level?: number) => {
      const base = ensureAdminSandboxBundle();
      if (!base) return;
      const updated = adminSandboxSelectHelper(base, helperId, canAccessAdminRef.current, level);
      adminSandboxBundleRef.current = updated;
      setAdminSandboxBundle(updated);
      swampAudio.unlock();
      swampAudio.playCollectGold();
    },
    [ensureAdminSandboxBundle]
  );

  const handleAdminSetHelperLevel = useCallback(
    (helperId: HelperId, level: number) => {
      const base = ensureAdminSandboxBundle();
      if (!base) return;
      const updated = adminSandboxSetHelperLevel(base, helperId, level, canAccessAdminRef.current);
      adminSandboxBundleRef.current = updated;
      setAdminSandboxBundle(updated);
    },
    [ensureAdminSandboxBundle]
  );

  const handleAdminToggleHelperEnabled = useCallback(
    (enabled: boolean) => {
      const base = ensureAdminSandboxBundle();
      if (!base) return;
      const updated = adminSandboxSetHelperEnabled(base, enabled, canAccessAdminRef.current);
      adminSandboxBundleRef.current = updated;
      setAdminSandboxBundle(updated);
    },
    [ensureAdminSandboxBundle]
  );

  const handleOpenAdminFreeShop = useCallback(() => {
    if (!canAccessAdminRef.current) return;
    ensureAdminSandboxBundle();
    setAdminPanelOpen(false);
    setShopInitialTab('helper');
    setShopSingleTabOnly(false);
    setShopOpen(true);
  }, [ensureAdminSandboxBundle]);

  const handleLaunchAdminLevel = useCallback(
    (level: number) => {
      if (!canAccessAdmin) return;
      const safeLevel = Math.min(MAX_GAME_LEVEL, Math.max(1, Math.floor(level)));
      markIsolatedAdminSession();
      wasPlayingBeforeAdminRef.current = false;
      canvasHandleRef.current?.startAdminLevel(safeLevel, selectedDifficultyRef.current);
    },
    [canAccessAdmin, markIsolatedAdminSession]
  );

  const handleSetAdminBossHp = useCallback(
    (hp: number) => {
      if (!canAccessAdmin) return;
      markIsolatedAdminSession();
      canvasHandleRef.current?.setAdminBossHp(hp);
    },
    [canAccessAdmin, markIsolatedAdminSession]
  );

  const handleSpawnAdminGhost = useCallback(
    (kind: GhostKind, options?: AdminGhostSpawnOptions) => {
      if (!canAccessAdmin) return;
      markIsolatedAdminSession();
      wasPlayingBeforeAdminRef.current = false;
      const count = options?.count ?? 1;
      if (count > 1) {
        canvasHandleRef.current?.spawnAdminGhostBatch(kind, options);
      } else {
        canvasHandleRef.current?.spawnAdminRegularGhost(kind, options);
      }
      canvasHandleRef.current?.resume();
    },
    [canAccessAdmin, markIsolatedAdminSession]
  );

  const handleSetAdminSpeedMultiplier = useCallback(
    (multiplier: number) => {
      if (!canAccessAdmin) return;
      markIsolatedAdminSession();
      canvasHandleRef.current?.setAdminSpeedMultiplier(multiplier);
    },
    [canAccessAdmin, markIsolatedAdminSession]
  );

  const handleTriggerAdminBossEscape = useCallback(() => {
    if (!canAccessAdmin) return;
    markIsolatedAdminSession();
    canvasHandleRef.current?.advanceAdminBossToLowerBoundary();
    wasPlayingBeforeAdminRef.current = false;
    canvasHandleRef.current?.resume();
  }, [canAccessAdmin, markIsolatedAdminSession]);

  const handleAddAdminExp = useCallback(
    (amount: number) => {
      if (!canAccessAdmin) return;
      markIsolatedAdminSession();
      canvasHandleRef.current?.adminAddExp(amount);
    },
    [canAccessAdmin, markIsolatedAdminSession]
  );

  const handleSetAdminLevelExp = useCallback(
    (targetLevelXp: number) => {
      if (!canAccessAdmin) return;
      markIsolatedAdminSession();
      canvasHandleRef.current?.adminSetLevelExp(targetLevelXp);
    },
    [canAccessAdmin, markIsolatedAdminSession]
  );

  const handleSetAdminComboStreak = useCallback(
    (streak: number) => {
      if (!canAccessAdmin) return;
      markIsolatedAdminSession();
      canvasHandleRef.current?.adminSetComboStreak(streak);
    },
    [canAccessAdmin, markIsolatedAdminSession]
  );

  const handleSetAdminDifficulty = useCallback(
    (difficulty: DifficultyId) => {
      if (!canAccessAdmin) return;
      markIsolatedAdminSession();
      canvasHandleRef.current?.adminSetDifficulty(difficulty);
    },
    [canAccessAdmin, markIsolatedAdminSession]
  );

  const handleTriggerAdminIntro = useCallback(
    (req: AdminIntroTriggerRequest) => {
      if (!canAccessAdmin) return;
      markIsolatedAdminSession();
      wasPlayingBeforeAdminRef.current = false;
      canvasHandleRef.current?.adminTriggerLevelIntro(req);
      canvasHandleRef.current?.resume();
    },
    [canAccessAdmin, markIsolatedAdminSession]
  );

  const handleForceAdminGhostEscape = useCallback(() => {
    if (!canAccessAdmin) return;
    markIsolatedAdminSession();
    canvasHandleRef.current?.adminForceGhostEscape();
  }, [canAccessAdmin, markIsolatedAdminSession]);

  const handleOpenAdminMapPreview = useCallback(
    (zoneId: MapZoneId, showCeremony = false) => {
      if (!canAccessAdmin) return;
      wasPlayingBeforeAdminRef.current = false;
      setWorldMapAdminPreview(true);
      setWorldMapZone(zoneId);
      setMap1CeremonyReward(showCeremony ? 2500 : 0);
      setMap1CeremonyOpen(showCeremony);
      setWorldMapOpen(true);
    },
    [canAccessAdmin]
  );

  const handleAdminSetLives = useCallback(
    (lives: number) => {
      if (!canAccessAdmin) return;
      markIsolatedAdminSession();
      canvasHandleRef.current?.adminSetLives(lives);
    },
    [canAccessAdmin, markIsolatedAdminSession]
  );

  const handleAdminSpawnLifeDrop = useCallback(() => {
    if (!canAccessAdmin) return;
    markIsolatedAdminSession();
    wasPlayingBeforeAdminRef.current = false;
    canvasHandleRef.current?.adminSpawnLifeDrop();
  }, [canAccessAdmin, markIsolatedAdminSession]);

  const handleCloseWorldMap = useCallback(() => {
    setWorldMapOpen(false);
    setMap1CeremonyOpen(false);
    setWorldMapAdminPreview(false);
    if (hud.phase !== 'title') {
      canvasHandleRef.current?.returnToTitle();
    }
  }, [hud.phase]);

  const handleStartLevelFromMap = useCallback(
    (level: number) => {
      const diff = selectedDifficultyRef.current;
      if ((worldMapAdminPreview || isAdminSandboxActiveRef.current) && canAccessAdmin) {
        setWorldMapOpen(false);
        setMap1CeremonyOpen(false);
        setWorldMapAdminPreview(false);
        markIsolatedAdminSession();
        canvasHandleRef.current?.startAdminLevel(level, diff);
        return;
      }
      const diffProgress = getDifficultyMapProgress(mapProgressStoreRef.current, diff);
      if (!canStartLevel(diffProgress, level, false)) {
        return;
      }
      const mapDecision = resolveMapLevelSelectAction({
        difficulty: diff,
        level,
      });
      prepareArenaWithStartConfirm(mapDecision.difficulty, mapDecision.level);
    },
    [
      canAccessAdmin,
      markIsolatedAdminSession,
      prepareArenaWithStartConfirm,
      worldMapAdminPreview,
    ]
  );

  useEffect(() => {
    const controller = levelCompleteDelayRef.current;
    return () => {
      controller.cancelPending();
    };
  }, []);

  const handleLevelCompleted = useCallback((event: LevelCompletedEvent) => {
    flushPendingGameplayPersistenceRef.current();
    const isAdminIsolated = Boolean(event.isAdminTest || adminTestActiveRef.current);
    const targetDiff = resolveDifficultyId(event.difficulty ?? selectedDifficultyRef.current);
    const prevMapProgress = getDifficultyMapProgress(mapProgressStoreRef.current, targetDiff);
    const prevLevelRec = prevMapProgress.completedLevels[event.completedLevel];
    const alreadyCompletedBefore = Boolean(prevLevelRec?.completed);

    // Strictly separate modal-display eligibility from progression persistence:
    // replayed levels ALWAYS open LevelCompleteModal, while duplicate completionIds are blocked.
    const flow = resolveLevelCompletionFlow({
      completionId: event.completionId,
      completedLevel: event.completedLevel,
      isBoss: event.isBoss,
      isAdminTest: isAdminIsolated,
      alreadyCompletedBefore,
      alreadyProcessedCompletionId: processedCompletionIdsRef.current.has(event.completionId),
    });
    if (!flow.shouldShowModal) {
      return;
    }
    processedCompletionIdsRef.current.add(event.completionId);

    const isFirstClearOfLevel = !alreadyCompletedBefore;
    const prevLevelBest = prevLevelRec?.bestScore ?? 0;
    const roundedLevelScore = Math.max(0, Math.round(event.score));
    const isNewHighScore = roundedLevelScore > 0 && roundedLevelScore > prevLevelBest;
    const prevCompletedMax = Object.entries(prevMapProgress.completedLevels).reduce(
      (maxLvl, [lvlStr, rec]) => (rec?.completed ? Math.max(maxLvl, Number(lvlStr) || 0) : maxLvl),
      0
    );
    const highestReachedLevel = Math.max(event.completedLevel, prevCompletedMax);

    let starsEarned: 1 | 2 | 3 = calculateLevelStarsFromEscapes(event.escapedCount, targetDiff);
    let modalCoins = Math.max(0, Math.round(event.coins));
    let newlyUnlockedMap2 = false;
    let normalChestAwarded = false;
    let specialChestAwarded = false;

    if (flow.shouldPersistProgress) {
      // Persist exact remaining lives at level completion so next level NEVER auto-refills missing lives
      const nextLivesStore = recordCurrentLivesForDifficulty(
        activeLivesStoreRef.current,
        targetDiff,
        event.livesRemaining,
        permanentMaxLives,
        false
      );
      commitActiveLivesUpdate(nextLivesStore);

      const res = recordLevelCompletionForDifficulty(
        mapProgressStoreRef.current,
        targetDiff,
        event.completedLevel,
        event.score,
        event.livesRemaining,
        {
          escapedCount: event.escapedCount,
          earnedXp: event.xp,
        }
      );
      starsEarned = res.starsEarned;
      newlyUnlockedMap2 = res.newlyUnlockedMap2;
      mapProgressStoreRef.current = res.nextStore;
      setMapProgressStore(res.nextStore);
      saveDifficultyMapStore(res.nextStore);

      // Apply shared Gold Economy rewards atomically & idempotently (gameplay + level clear OR Boss + milestone)
      const goldBreakdown = applyLevelCompletionGold(goldWalletRef.current, {
        completionId: event.completionId,
        difficulty: targetDiff,
        level: event.completedLevel,
        starsEarned: res.starsEarned,
        gameplayCoins: Math.max(0, Math.round(event.coins)),
        isBoss: event.isBoss,
        isAdminTest: false,
      });
      modalCoins = goldBreakdown.totalAdded;
      if (goldBreakdown.totalAdded > 0 || goldBreakdown.wallet !== goldWalletRef.current) {
        creditedRunCoinsRef.current += goldBreakdown.gameplayCoins;
        goldWalletRef.current = goldBreakdown.wallet;
        setGoldWallet(goldBreakdown.wallet);
        saveGoldWallet(goldBreakdown.wallet);
      }

      // Apply Stage 9 Level 1-20 progression events (daily quests, achievements, per-difficulty L5/10/15/20 milestones)
      const progRes = applyGameplayProgressionEvent(progressionRef.current, {
        type: 'level_completed',
        completionId: event.completionId,
        level: event.completedLevel,
        difficulty: targetDiff,
        starsEarned: res.starsEarned,
        isBoss: event.isBoss,
        isAdminTest: false,
      });
      normalChestAwarded = progRes.normalChestAwarded;
      specialChestAwarded = progRes.specialChestAwarded;
      if (progRes.changed) {
        progressionRef.current = progRes.state;
        setProgression(progRes.state);
        saveProgressionState(progRes.state);
      }

      // Bataklık Kristali: update weekly quest progress + award first-time Boss victory crystals idempotently
      let nextCrystalWallet = recordWeeklyQuestGameplayProgress(
        crystalWalletRef.current,
        {
          levelsCompleted: 1,
          bossesDefeated: event.isBoss ? 1 : 0,
        },
        false
      );
      if (event.isBoss) {
        const bossCrystal = getBossVictoryCrystalReward(
          event.completedLevel,
          targetDiff,
          nextCrystalWallet.claimedRewardKeys
        );
        if (bossCrystal) {
          const cr = creditCrystalsToWallet(nextCrystalWallet, {
            amount: bossCrystal.amount,
            source: 'boss_victory',
            label: bossCrystal.label,
            idempotencyKey: bossCrystal.idempotencyKey,
            isAdminTest: false,
            timestampMs: trustedNowMsRef.current,
          });
          if (cr.ok) {
            nextCrystalWallet = cr.wallet;
            showCrystalEarnToast(bossCrystal.amount, `Seviye ${event.completedLevel} Boss Zaferi`);
          }
        }
      }
      if (nextCrystalWallet !== crystalWalletRef.current) {
        commitCrystalWalletUpdate(nextCrystalWallet);
      }

      // Keep player profile synced with shared wallet balance & EXP/bestScore
      const prev = profileRef.current;
      const nextProfile: PlayerProfileData = {
        ...prev,
        totalCoins: goldWalletRef.current.balance,
        totalXp: !authUserRef.current
          ? prev.totalXp + Math.max(0, Math.round(event.xp))
          : prev.totalXp,
        bestScore: Math.max(prev.bestScore, Math.round(event.score)),
      };
      setProfile(nextProfile);
      profileRef.current = nextProfile;
      if (!authUserRef.current) {
        writeLocalGuestProfile(nextProfile);
      }
      if (nextProfile.bestScore > readStoredBestScore()) {
        writeStoredBestScore(nextProfile.bestScore);
      }
    }

    const modalPayload: LevelCompleteModalData = {
      completionId: event.completionId,
      difficulty: targetDiff,
      level: event.completedLevel,
      starsEarned,
      score: roundedLevelScore,
      coins: modalCoins,
      xp: Math.max(0, Math.round(event.xp)),
      escapedCount: Math.max(0, Math.floor(event.escapedCount)),
      escapeLimit: Math.max(1, Math.floor(event.escapeLimit)),
      isBoss: event.isBoss,
      rewardPoints: event.rewardPoints,
      newlyUnlockedMap2,
      isFirstReleaseComplete:
        !isAdminIsolated && event.completedLevel === MAX_PLAYABLE_RELEASE_LEVEL && event.isBoss,
      normalChestAwarded,
      specialChestAwarded,
      isNewHighScore: flow.shouldPersistProgress ? isNewHighScore : false,
      highestReachedLevel,
      isFirstClearOfLevel: flow.shouldPersistProgress ? isFirstClearOfLevel : false,
      isAdminTest: isAdminIsolated,
    };

    // Smooth 2s level-end ghost retreat: lock inputs & spawns, sink remaining ghosts back into the swamp, then pause as modal opens
    canvasHandleRef.current?.cancelItemIntroDemo();
    canvasHandleRef.current?.beginLevelCompleteRetreat(
      LEVEL_COMPLETE_CELEBRATION_DURATION_MS / 1000
    );
    setActiveLevelGiftModal(null);
    setActiveInGameGhostIntro(null);
    notificationPauseGuardRef.current = resetNotificationPauseGuard();
    setGuidedAbility(null);
    setLevelCompleteCelebration({
      completionId: event.completionId,
      level: event.completedLevel,
      starsEarned,
      isBoss: event.isBoss,
    });

    levelCompleteDelayRef.current.schedule(event.completionId, modalPayload, (payload) => {
      canvasHandleRef.current?.pause();
      setLevelCompleteCelebration(null);
      setLevelCompleteData(payload);
    });
  }, [commitActiveLivesUpdate, commitCrystalWalletUpdate, permanentMaxLives, showCrystalEarnToast]);

  const handleReplayCompletedLevel = useCallback(() => {
    const data = levelCompleteData;
    if (!data) return;
    levelCompleteDelayRef.current.cancelPending();
    setLevelCompleteCelebration(null);
    setLevelCompleteData(null);
    setGuidedAbility(null);
    if (data.isAdminTest && canAccessAdmin) {
      markIsolatedAdminSession();
      canvasHandleRef.current?.startAdminLevel(data.level, data.difficulty);
      return;
    }
    adminTestActiveRef.current = false;
    setSelectedDifficulty(data.difficulty);
    selectedDifficultyRef.current = data.difficulty;
    setStoredDifficulty(data.difficulty);
    beginSignedRun(data.difficulty);
    const preservedLives = resolveStartingLivesForLevel(
      activeLivesStoreRef.current,
      data.difficulty,
      permanentMaxLives,
      'continue_progression'
    );
    canvasHandleRef.current?.startLevel(data.level, data.difficulty, preservedLives);
  }, [beginSignedRun, canAccessAdmin, levelCompleteData, markIsolatedAdminSession, permanentMaxLives]);

  const handleContinueAfterLevelComplete = useCallback(() => {
    const data = levelCompleteData;
    if (!data) return;
    levelCompleteDelayRef.current.cancelPending();
    setLevelCompleteCelebration(null);
    setLevelCompleteData(null);
    setGuidedAbility(null);

    const nextDifficulty = normalizeActiveDifficultyId(
      selectedDifficultyRef.current ?? data.difficulty
    );
    const isAdminSession = Boolean(data.isAdminTest && canAccessAdmin);
    const decision = resolvePostLevelContinueAction(data.level, isAdminSession);
    if (decision.action === 'start_next_level') {
      if (isAdminSession) {
        markIsolatedAdminSession();
        setStartConfirmState(null);
        setWorldMapOpen(false);
        setWorldMapAdminPreview(false);
        setMap1CeremonyOpen(false);
        canvasHandleRef.current?.startAdminLevel(decision.nextLevel, nextDifficulty);
        return;
      }

      // OYUNA BAŞLA? is strictly a Main Menu session-entry confirmation and never repeats between levels.
      if (shouldShowStartConfirmBetweenLevels()) {
        prepareArenaWithStartConfirm(nextDifficulty, decision.nextLevel);
        return;
      }

      // Clicking DEVAM ET on Levels 1–19 (including Level 10 Boss -> Level 11)
      // directly launches the next level (with its 1.75s preparation window) while applying any
      // deferred Settings difficulty change and preserving lives.
      adminTestActiveRef.current = false;
      setStartConfirmState(null);
      setWorldMapOpen(false);
      setWorldMapAdminPreview(false);
      setMap1CeremonyOpen(false);
      setSelectedDifficulty(nextDifficulty);
      selectedDifficultyRef.current = nextDifficulty;
      setStoredDifficulty(nextDifficulty);
      const reachedRes = applyGameplayProgressionEvent(progressionRef.current, {
        type: 'level_started',
        level: decision.nextLevel,
        difficulty: nextDifficulty,
        isAdminTest: false,
      });
      if (reachedRes.changed) {
        progressionRef.current = reachedRes.state;
        setProgression(reachedRes.state);
        saveProgressionState(reachedRes.state);
      }
      recordLevelStartedOnMap(nextDifficulty, decision.nextLevel);
      beginSignedRun(nextDifficulty);
      const preservedLives = resolveStartingLivesForLevel(
        activeLivesStoreRef.current,
        nextDifficulty,
        permanentMaxLives,
        'continue_progression'
      );
      canvasHandleRef.current?.startLevel(decision.nextLevel, nextDifficulty, preservedLives);
      return;
    }

    // Level 20 Boss (First Release Complete): stop run cleanly & show completed Map 2 (never Level 21)
    canvasHandleRef.current?.returnToTitle();
    setWorldMapAdminPreview(isAdminSession && !isAdminSandboxActiveRef.current);
    setMap1CeremonyOpen(false);
    setWorldMapZone(decision.zoneId);
    setWorldMapOpen(true);
  }, [
    beginSignedRun,
    canAccessAdmin,
    levelCompleteData,
    markIsolatedAdminSession,
    permanentMaxLives,
    prepareArenaWithStartConfirm,
    recordLevelStartedOnMap,
  ]);

  const handleReturnToMapFromLevelComplete = useCallback(() => {
    const targetDiff = levelCompleteData?.difficulty ?? selectedDifficultyRef.current;
    const completedLevel = levelCompleteData?.level ?? null;
    const wasAdminTest = Boolean(levelCompleteData?.isAdminTest && canAccessAdmin);
    const targetZone =
      completedLevel !== null ? getMapZoneForLevel(completedLevel).id : undefined;
    levelCompleteDelayRef.current.cancelPending();
    setLevelCompleteCelebration(null);
    setLevelCompleteData(null);
    setGuidedAbility(null);
    adminTestActiveRef.current = false;
    setSubmitFeedback(INITIAL_SUBMIT_FEEDBACK);
    setReviveNotice(null);
    canvasHandleRef.current?.returnToTitle();
    if (wasAdminTest && !isAdminSandboxActiveRef.current) {
      setWorldMapAdminPreview(true);
    }
    openAutomaticWorldMap(targetDiff, targetZone, { focusLevel: completedLevel });
  }, [canAccessAdmin, levelCompleteData, openAutomaticWorldMap]);

  const handleReturnToHomeFromLevelComplete = useCallback(() => {
    levelCompleteDelayRef.current.cancelPending();
    setLevelCompleteCelebration(null);
    setLevelCompleteData(null);
    setGuidedAbility(null);
    setWorldMapOpen(false);
    adminTestActiveRef.current = false;
    setSubmitFeedback(INITIAL_SUBMIT_FEEDBACK);
    setReviveNotice(null);
    canvasHandleRef.current?.returnToTitle();
  }, []);

  const handleReturnToMapFromPause = useCallback(() => {
    levelCompleteDelayRef.current.cancelPending();
    setLevelCompleteCelebration(null);
    setActiveLevelGiftModal(null);
    setActiveInGameGhostIntro(null);
    notificationPauseGuardRef.current = resetNotificationPauseGuard();
    setGuidedAbility(null);
    adminTestActiveRef.current = false;
    setLevelCompleteData(null);
    setSubmitFeedback(INITIAL_SUBMIT_FEEDBACK);
    setReviveNotice(null);
    canvasHandleRef.current?.returnToTitle();
    openAutomaticWorldMap(selectedDifficultyRef.current);
  }, [openAutomaticWorldMap]);

  const handlePause = useCallback(() => {
    flushPendingGameplayPersistenceRef.current();
    canvasHandleRef.current?.pause();
  }, []);

  const handleResume = useCallback(() => {
    canvasHandleRef.current?.resume();
  }, []);

  const handleReturnToTitle = useCallback(() => {
    flushPendingGameplayPersistenceRef.current();
    levelCompleteDelayRef.current.cancelPending();
    setLevelCompleteCelebration(null);
    setActiveLevelGiftModal(null);
    setActiveInGameGhostIntro(null);
    notificationPauseGuardRef.current = resetNotificationPauseGuard();
    setGuidedAbility(null);
    adminTestActiveRef.current = false;
    if (pendingSummaryRef.current) {
      void commitPendingSummaryOnce().finally(() => {
        setSubmitFeedback(INITIAL_SUBMIT_FEEDBACK);
        setReviveNotice(null);
        canvasHandleRef.current?.returnToTitle();
      });
      return;
    }
    setSubmitFeedback(INITIAL_SUBMIT_FEEDBACK);
    setReviveNotice(null);
    canvasHandleRef.current?.returnToTitle();
  }, [commitPendingSummaryOnce]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = swampAudio.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleDismissNewGhostUnlock = useCallback(() => {
    canvasHandleRef.current?.dismissNewGhostUnlock();
  }, []);

  const handleRunFinished = useCallback(
    async (summary: RunSummary) => {
      flushPendingGameplayPersistenceRef.current();
      // Strictly isolate Admin Test Panel runs: NEVER persist scores, XP, coins, lives, or leaderboard entries
      if (summary.isAdminTest || adminTestActiveRef.current) {
        pendingSummaryRef.current = null;
        setSummaryCommitted(true);
        setReviveNotice(null);
        setSubmitFeedback({
          status: 'idle',
          message: 'Admin Test Modu — Oyuncu profili, skor, XP, coin ve sıralama değiştirilmedi.',
          rank: null,
          pendingCount: readPendingQueue().length,
        });
        return;
      }

      pendingSummaryRef.current = summary;
      setSummaryCommitted(false);
      setReviveNotice(null);

      // Level 50 completion commits player rewards & score immediately (no revive prompts on victory)
      if (summary.gameOverReason === 'completed') {
        await commitPendingSummaryOnce(summary);
        return;
      }

      const canAdRevive = !summary.reviveUsedInSession && rewardedAds.isConfigured();
      const canExtraLifeRevive = profileRef.current.extraLives + summary.earnedLives > 0;

      // If a revive option is available right now, keep the active server session open
      // until the player either revives (continuing the same run) or restarts/exits.
      if (canAdRevive || canExtraLifeRevive) {
        setSubmitFeedback({
          status: 'idle',
          message:
            'Devam etmek için ekstra can kullanabilir veya Yeniden Başla ile skorunu kaydedebilirsin.',
          rank: null,
          pendingCount: readPendingQueue().length,
        });
        return;
      }

      await commitPendingSummaryOnce(summary);
    },
    [commitPendingSummaryOnce]
  );

  const handleReviveWithAd = useCallback(async () => {
    const summary = pendingSummaryRef.current;
    if (reviveBusy || !summary || summary.reviveUsedInSession) {
      return;
    }
    if (!rewardedAds.isConfigured()) {
      setReviveNotice('Ödüllü reklam bu ortamda aktif değil.');
      return;
    }

    setReviveBusy(true);
    setReviveNotice(null);
    try {
      const outcome = await rewardedAds.requestReviveAd('swamp_ghost_revive_life');
      if (!outcome.completed || outcome.status !== 'completed') {
        setReviveNotice(
          outcome.reason || 'Reklam tamamlanmadığı için ekstra can verilmedi.'
        );
        return;
      }

      const attemptId = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const approval = await requestServerReviveApproval(
        activeSessionRef.current,
        attemptId,
        true
      );
      if (!approval.ok) {
        setReviveNotice(approval.error || 'Canlandırma sunucu tarafından onaylanmadı.');
        return;
      }

      const revived = canvasHandleRef.current?.revive('ad', false);
      if (revived) {
        pendingSummaryRef.current = null;
        committedRunKeyRef.current = null;
        setSummaryCommitted(false);
        setReviveNotice(null);
        setSubmitFeedback(INITIAL_SUBMIT_FEEDBACK);
      }
    } finally {
      setReviveBusy(false);
    }
  }, [reviveBusy]);

  const handleReviveWithExtraLife = useCallback(async () => {
    const summary = pendingSummaryRef.current;
    if (reviveBusy || !summary) {
      return;
    }

    setReviveBusy(true);
    setReviveNotice(null);
    try {
      // Prefer spending a stored permanent life; otherwise spend 1 life collected during this run
      if (profileRef.current.extraLives > 0) {
        const spent = await spendPermanentExtraLife(authUserRef.current, profileRef.current);
        if (!spent.ok) {
          setReviveNotice(spent.error || 'Ekstra can kullanılamadı.');
          return;
        }
        setProfile(spent.updatedProfile);
        profileRef.current = spent.updatedProfile;
        const revived = canvasHandleRef.current?.revive('extra_life', false);
        if (revived) {
          pendingSummaryRef.current = null;
          committedRunKeyRef.current = null;
          setSummaryCommitted(false);
          setSubmitFeedback(INITIAL_SUBMIT_FEEDBACK);
        }
      } else if (summary.earnedLives > 0) {
        const revived = canvasHandleRef.current?.revive('extra_life', true);
        if (revived) {
          pendingSummaryRef.current = null;
          committedRunKeyRef.current = null;
          setSummaryCommitted(false);
          setSubmitFeedback(INITIAL_SUBMIT_FEEDBACK);
        }
      } else {
        setReviveNotice('Kullanılabilir ekstra canın yok.');
      }
    } finally {
      setReviveBusy(false);
    }
  }, [reviveBusy]);

  const handleSignIn = useCallback(async () => {
    try {
      await signInWithGoogle();
    } catch {
      // User closed popup or popup blocked — stay gracefully in guest mode
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      adminTokenRef.current = null;
      setCanAccessAdmin(false);
      setAdminEmail(null);
      setAdminPanelOpen(false);
      await signOutPlayer();
    } catch {
      // Ignore transient sign-out error
    }
  }, []);

  const handleSaveUsername = useCallback(async (newName: string) => {
    const res = await updatePlayerUsername(authUserRef.current, profileRef.current, newName);
    if (res.ok && res.profile) {
      setProfile(res.profile);
      profileRef.current = res.profile;
      return { ok: true };
    }
    return { ok: false, error: res.error };
  }, []);

  const handleFlushPending = useCallback(async () => {
    const res = await flushPendingOfflineScores(authUserRef.current, profileRef.current);
    setProfile(res.updatedProfile);
    profileRef.current = res.updatedProfile;
    setPendingCount(res.remaining);
    if (res.flushed > 0) {
      setSubmitFeedback((prev) => ({
        ...prev,
        status: 'saved',
        message: 'Bekleyen skorlar online sıralamaya gönderildi.',
        pendingCount: res.remaining,
      }));
    }
  }, []);

  const handleOpenLeaderboard = useCallback(
    (difficulty?: DifficultyId) => {
      if (pendingSummaryRef.current) {
        void commitPendingSummaryOnce();
      }
      setLeaderboardDiff(difficulty ?? selectedDifficultyRef.current);
      setLeaderboardOpen(true);
    },
    [commitPendingSummaryOnce]
  );

  const handleOpenGoldOptions = useCallback(() => {
    const currentlyPlaying = hud.phase === 'playing';
    wasPlayingBeforeGoldRef.current = currentlyPlaying;
    if (currentlyPlaying) {
      canvasHandleRef.current?.pause();
    }
    setGoldAdNotice(null);
    setGoldOptionsOpen(true);
  }, [hud.phase]);

  const handleCloseGoldOptions = useCallback(() => {
    if (goldAdBusy) return;
    setGoldOptionsOpen(false);
    setGoldAdNotice(null);
    if (wasPlayingBeforeGoldRef.current) {
      wasPlayingBeforeGoldRef.current = false;
      canvasHandleRef.current?.resume();
    }
  }, [goldAdBusy]);

  const handleOpenShop = useCallback(
    (
      initialTab: ShopItemCategory | PremiumShopTabId = 'special_offers',
      options?: { singleTabOnly?: boolean }
    ) => {
      const currentlyPlaying = hud.phase === 'playing';
      wasPlayingBeforeShopRef.current = currentlyPlaying;
      if (currentlyPlaying) {
        canvasHandleRef.current?.pause();
      }
      setShopInitialTab(initialTab);
      setShopSingleTabOnly(Boolean(options?.singleTabOnly));
      setShopOpen(true);
      void syncTrustedServerTime();
      void refreshGooglePlayStoreCatalog();
    },
    [hud.phase, refreshGooglePlayStoreCatalog, syncTrustedServerTime]
  );

  const handleCloseShop = useCallback(() => {
    setShopOpen(false);
    setShopSingleTabOnly(false);
    if (wasPlayingBeforeShopRef.current) {
      wasPlayingBeforeShopRef.current = false;
      canvasHandleRef.current?.resume();
    }
  }, []);

  const handleToggleEffectsEnabled = useCallback(() => {
    setPlayerSettings((prev) => {
      const nextIntensity = prev.visualEffectIntensity === 'off' ? 'normal' : 'off';
      const next: PlayerSettingsState = {
        ...prev,
        visualEffectIntensity: nextIntensity,
      };
      playerSettingsRef.current = next;
      savePlayerSettings(next);
      const nextVisual: VisualSettingsState = {
        effectsEnabled: VISUAL_EFFECT_INTENSITY_META[nextIntensity].enabled,
      };
      saveVisualSettings(nextVisual);
      return next;
    });
  }, []);

  const handleUpdatePlayerSettings = useCallback((patch: Partial<PlayerSettingsState>) => {
    setPlayerSettings((prev) => {
      const next: PlayerSettingsState = {
        ...prev,
        ...patch,
      };
      playerSettingsRef.current = next;
      savePlayerSettings(next);
      if (patch.visualEffectIntensity !== undefined) {
        const nextVisual: VisualSettingsState = {
          effectsEnabled: VISUAL_EFFECT_INTENSITY_META[patch.visualEffectIntensity].enabled,
        };
        saveVisualSettings(nextVisual);
      }
      return next;
    });
  }, []);

  const handleResetSmartTutorialTips = useCallback(() => {
    const next = resetSmartTutorialSeen(smartTutorialRef.current);
    smartTutorialRef.current = next;
    setSmartTutorial(next);
    saveSmartTutorialState(next);
  }, []);

  const maybeTriggerSmartTutorial = useCallback(
    (tutorialId: SmartTutorialId | null, levelContext?: number) => {
      if (!tutorialId || adminTestActiveRef.current) return;
      const res = triggerSmartTutorialIfUnseen(smartTutorialRef.current, tutorialId, {
        isAdminTest: adminTestActiveRef.current,
      });
      if (res.entry && res.newlySeen) {
        smartTutorialRef.current = res.nextState;
        setSmartTutorial(res.nextState);
        saveSmartTutorialState(res.nextState);
        // Levels 1–6, 11–16, and ALL Boss levels embed their tips directly inside
        // the ghost/Boss notification card — never show a separate popup pill there.
        if (levelContext === undefined || !isSeparateTipSuppressedForLevel(levelContext)) {
          setActiveSmartTutorial(res.entry);
        }
      }
    },
    []
  );

  // Auto-dismiss Smart Tutorial pill after 4.6s once it is actually visible (never counts down while levelIntro is on screen)
  useEffect(() => {
    if (smartTutorialTimerRef.current !== null) {
      window.clearTimeout(smartTutorialTimerRef.current);
      smartTutorialTimerRef.current = null;
    }
    if (!activeSmartTutorial || hud.phase !== 'playing' || hud.levelIntro || hud.bossDefeat) {
      return;
    }
    smartTutorialTimerRef.current = window.setTimeout(() => {
      setActiveSmartTutorial(null);
      smartTutorialTimerRef.current = null;
    }, 4600);
    return () => {
      if (smartTutorialTimerRef.current !== null) {
        window.clearTimeout(smartTutorialTimerRef.current);
        smartTutorialTimerRef.current = null;
      }
    };
  }, [activeSmartTutorial, hud.phase, hud.levelIntro, hud.bossDefeat]);

  // Clear active Smart Tutorial toast if leaving gameplay or entering a tip-consolidated level
  useEffect(() => {
    if (
      hud.phase === 'title' ||
      hud.phase === 'gameover' ||
      isSeparateTipSuppressedForLevel(hud.level)
    ) {
      setActiveSmartTutorial(null);
    }
  }, [hud.phase, hud.level]);

  // Mark seen Smart Tutorial on level entry (suppressing separate popup on Levels 1–6, 11–16, and Boss levels)
  useEffect(() => {
    if (hud.phase !== 'playing' || hud.isAdminTest || adminTestActiveRef.current) return;
    const tutId = resolveSmartTutorialIdForLevel(hud.level);
    if (tutId) {
      maybeTriggerSmartTutorial(tutId, hud.level);
    }
  }, [hud.phase, hud.level, hud.isAdminTest, maybeTriggerSmartTutorial]);

  // Declarative eligibility for the engine-driven exact 5.0-second real-gameplay item intro.
  // Never runs in Admin Test Mode or after the level's item intro has been used/skipped.
  const pendingItemIntroLevel = useMemo(() => {
    if (
      hud.phase === 'title' ||
      hud.phase === 'gameover' ||
      hud.isAdminTest ||
      levelCompleteData ||
      levelCompleteCelebration ||
      activeLevelGiftModal ||
      activeInGameGhostIntro
    ) {
      return null;
    }
    return isLevelItemGiftIntroEligible(levelItemGifts, hud.level, {
      isAdminTest: hud.isAdminTest,
    })
      ? hud.level
      : null;
  }, [
    hud.phase,
    hud.level,
    hud.isAdminTest,
    levelCompleteData,
    levelCompleteCelebration,
    activeLevelGiftModal,
    activeInGameGhostIntro,
    levelItemGifts,
  ]);

  const acquireNotificationPause = useCallback(
    (
      lockId: NotificationPauseLockId,
      phaseBefore: 'title' | 'playing' | 'paused' | 'gameover',
      options?: { readonly alreadyPausedByTrigger?: boolean }
    ) => {
      const res = acquireNotificationPauseLock(
        notificationPauseGuardRef.current,
        lockId,
        phaseBefore,
        options
      );
      notificationPauseGuardRef.current = res.nextState;
      if (res.action === 'pause') {
        canvasHandleRef.current?.pause();
      }
    },
    []
  );

  const releaseNotificationPause = useCallback((lockId: NotificationPauseLockId) => {
    const res = releaseNotificationPauseLock(notificationPauseGuardRef.current, lockId);
    notificationPauseGuardRef.current = res.nextState;
    if (res.action === 'resume') {
      canvasHandleRef.current?.resume();
    }
  }, []);

  // Invoked by SwampCanvas at exact 5.0s real gameplay (after 3.8s-5.0s temporary ghost surge).
  // CRITICAL: NEVER pauses gameplay — grants +1 item, highlights the exact matching bottom slot immediately,
  // and displays a compact non-blocking tutorial callout while gameplay continues uninterrupted.
  const handleItemIntroReady = useCallback(
    (targetLevel: number) => {
      if (adminTestActiveRef.current) {
        canvasHandleRef.current?.stopItemIntroSurge();
        return;
      }
      const res = claimLevelItemGiftForLevel(
        levelItemGiftsRef.current,
        goldWalletRef.current,
        targetLevel,
        { isAdminTest: adminTestActiveRef.current }
      );
      if (res.nextGiftState !== levelItemGiftsRef.current) {
        levelItemGiftsRef.current = res.nextGiftState;
        setLevelItemGifts(res.nextGiftState);
        saveLevelItemGiftState(res.nextGiftState);
      }
      if (res.nextWallet !== goldWalletRef.current) {
        commitGoldWalletUpdate(res.nextWallet);
      }
      const giftConfirmedGranted =
        Boolean(res.gift) && res.nextGiftState.grantedLevels.includes(targetLevel);
      if (res.shouldShowIntro && res.gift && giftConfirmedGranted) {
        // Highlight ONLY the exact tutorial item for this level immediately without pausing the game
        setGuidedAbility(res.gift);
        setActiveLevelGiftModal(res.gift);
        canvasHandleRef.current?.commitItemIntroUse();
      } else {
        canvasHandleRef.current?.stopItemIntroSurge();
      }
    },
    [commitGoldWalletUpdate]
  );

  // Clear guided ability highlight and any pending item intro / ghost intro notice when leaving gameplay or changing levels
  useEffect(() => {
    if (hud.phase === 'title' || hud.phase === 'gameover') {
      canvasHandleRef.current?.cancelItemIntroDemo();
      setGuidedAbility(null);
      setActiveLevelGiftModal(null);
      setActiveInGameGhostIntro(null);
      notificationPauseGuardRef.current = resetNotificationPauseGuard();
      return;
    }
    setGuidedAbility((prev) => (prev && prev.level !== hud.level ? null : prev));
    setActiveLevelGiftModal((prev) => (prev && prev.level !== hud.level ? null : prev));
  }, [hud.phase, hud.level]);

  const handleUseLevelGift = useCallback(() => {
    const gift = activeLevelGiftModal;
    if (!gift) return;
    const nextGifts = resolveLevelItemGiftIntro(levelItemGiftsRef.current, gift.level, 'used');
    levelItemGiftsRef.current = nextGifts;
    setLevelItemGifts(nextGifts);
    saveLevelItemGiftState(nextGifts);
    setActiveLevelGiftModal(null);
    setGuidedAbility(gift);
    canvasHandleRef.current?.commitItemIntroUse();
  }, [activeLevelGiftModal]);

  const handleSkipLevelGift = useCallback(() => {
    const gift = activeLevelGiftModal;
    if (!gift) return;
    const nextGifts = resolveLevelItemGiftIntro(levelItemGiftsRef.current, gift.level, 'skipped');
    levelItemGiftsRef.current = nextGifts;
    setLevelItemGifts(nextGifts);
    saveLevelItemGiftState(nextGifts);
    setActiveLevelGiftModal(null);
    setGuidedAbility(null);
    canvasHandleRef.current?.cancelItemIntroDemo();
  }, [activeLevelGiftModal]);

  const handleAutoContinueLevelGift = useCallback(() => {
    const gift = activeLevelGiftModal;
    if (!gift) return;
    const nextGifts = resolveLevelItemGiftIntro(levelItemGiftsRef.current, gift.level, 'used');
    levelItemGiftsRef.current = nextGifts;
    setLevelItemGifts(nextGifts);
    saveLevelItemGiftState(nextGifts);
    setActiveLevelGiftModal(null);
    // Keep the exact tutorial item highlighted in the bottom bar until the player uses it or finishes the level
    setGuidedAbility((prev) => prev ?? gift);
  }, [activeLevelGiftModal]);

  // CASE B: When a new-ghost unlock level starts directly WITHOUT StartConfirmModal
  // (e.g. Level 1 -> Level 2 direct progression), show a compact pause-safe in-game notice once.
  useEffect(() => {
    if (
      hud.phase !== 'playing' ||
      hud.isAdminTest ||
      Boolean(startConfirmState) ||
      Boolean(levelCompleteData) ||
      Boolean(levelCompleteCelebration) ||
      Boolean(activeLevelGiftModal) ||
      Boolean(activeInGameGhostIntro) ||
      worldMapOpen ||
      shopOpen ||
      progressionOpen ||
      settingsOpen ||
      dailyLoginOpen ||
      leaderboardOpen ||
      profileOpen ||
      goldOptionsOpen ||
      tutorialGuideOpen ||
      parentalGate.open ||
      adminPanelOpen
    ) {
      return;
    }

    const resolution = resolveGhostIntroDisplayChannel({
      level: hud.level,
      seenIds: seenLevelGhostIntrosRef.current,
      startConfirmOpen: false,
      isAdminTest: hud.isAdminTest,
    });

    if (resolution.channel === 'in_game_notice' && resolution.entry) {
      acquireNotificationPause('ghost_intro', hud.phase);
      setActiveInGameGhostIntro(resolution.entry);
    }
  }, [
    hud.phase,
    hud.level,
    hud.isAdminTest,
    seenLevelGhostIntros,
    startConfirmState,
    levelCompleteData,
    levelCompleteCelebration,
    activeLevelGiftModal,
    activeInGameGhostIntro,
    worldMapOpen,
    shopOpen,
    progressionOpen,
    settingsOpen,
    dailyLoginOpen,
    leaderboardOpen,
    profileOpen,
    goldOptionsOpen,
    tutorialGuideOpen,
    parentalGate.open,
    adminPanelOpen,
    acquireNotificationPause,
  ]);

  const handleDismissInGameGhostIntro = useCallback(
    (introId: string) => {
      const updatedSeen = markLevelGhostIntroSeen(introId);
      seenLevelGhostIntrosRef.current = updatedSeen;
      setSeenLevelGhostIntros(updatedSeen);
      setActiveInGameGhostIntro(null);
      releaseNotificationPause('ghost_intro');
    },
    [releaseNotificationPause]
  );

  const handleOpenDailyLogin = useCallback(() => {
    const currentlyPlaying = hud.phase === 'playing';
    wasPlayingBeforeDailyLoginRef.current = currentlyPlaying;
    if (currentlyPlaying) {
      canvasHandleRef.current?.pause();
    }
    setGoldOptionsOpen(false);
    setDailyLoginOpen(true);
  }, [hud.phase]);

  const handleCloseDailyLogin = useCallback(() => {
    setDailyLoginOpen(false);
    if (wasPlayingBeforeDailyLoginRef.current) {
      wasPlayingBeforeDailyLoginRef.current = false;
      canvasHandleRef.current?.resume();
    }
  }, []);

  const handleOpenSettings = useCallback(() => {
    const currentlyPlaying = hud.phase === 'playing';
    wasPlayingBeforeSettingsRef.current = currentlyPlaying;
    if (currentlyPlaying) {
      canvasHandleRef.current?.pause();
    }
    setSettingsOpen(true);
  }, [hud.phase]);

  const handleCloseSettings = useCallback(() => {
    setSettingsOpen(false);
    if (wasPlayingBeforeSettingsRef.current) {
      wasPlayingBeforeSettingsRef.current = false;
      canvasHandleRef.current?.resume();
    }
  }, []);

  const gameResetInFlightRef = useRef(false);
  const handleResetGame = useCallback(() => {
    if (gameResetInFlightRef.current) return;
    gameResetInFlightRef.current = true;
    try {
      const outcome = executeSafePlayerProgressReset();
      if (!outcome.ok) return;

      levelCompleteDelayRef.current.reset();
      canvasHandleRef.current?.cancelItemIntroDemo();
      if (smartTutorialTimerRef.current !== null) {
        window.clearTimeout(smartTutorialTimerRef.current);
        smartTutorialTimerRef.current = null;
      }

      adminTestActiveRef.current = false;
      adminSandboxBundleRef.current = null;
      setAdminSandboxBundle(null);
      activeSessionRef.current = null;
      pendingSummaryRef.current = null;
      committedRunKeyRef.current = null;
      creditedRunCoinsRef.current = 0;
      processedCompletionIdsRef.current.clear();

      wasPlayingBeforeGoldRef.current = false;
      wasPlayingBeforeShopRef.current = false;
      wasPlayingBeforeProgressionRef.current = false;
      wasPlayingBeforeDailyLoginRef.current = false;
      wasPlayingBeforeSettingsRef.current = false;
      wasPlayingBeforeGuideRef.current = false;
      wasPlayingBeforeAdminRef.current = false;

      const freshWallet = createInitialGoldWallet(0, 'normal');
      goldWalletRef.current = freshWallet;
      setGoldWallet(freshWallet);

      const freshDragonIntro = createInitialDragonMapIntroState();
      dragonMapIntroRef.current = freshDragonIntro;
      setDragonMapIntroState(freshDragonIntro);
      setDragonIntroModalOpen(false);
      setWorldMapDragonDetailOpen(false);

      // Reset Bataklık Kristali wallet cleanly while preserving verified real-money Permanent +1 Can entitlements
      const freshCrystals = createInitialSwampCrystalWallet(trustedNowMsRef.current);
      crystalWalletRef.current = freshCrystals;
      setCrystalWallet(freshCrystals);
      setCrystalToast(null);
      const freshLives = createInitialActiveLivesState();
      activeLivesStoreRef.current = freshLives;
      setActiveLivesStore(freshLives);
      const freshDailyPrompt = createInitialDailyLoginPromptRecord();
      dailyLoginPromptRef.current = freshDailyPrompt;
      setDailyLoginPromptRecord(freshDailyPrompt);
      canvasHandleRef.current?.setPermanentMaxLives(
        computeMaxLifeCapacity(permanentExtraLifeRef.current.purchasedPackCount)
      );

      const freshMapStore = createInitialDifficultyMapStore();
      mapProgressStoreRef.current = freshMapStore;
      setMapProgressStore(freshMapStore);
      const freshPlayedLevels = createInitialPlayedLevelsStore();
      playedLevelsStoreRef.current = freshPlayedLevels;
      setPlayedLevelsStore(freshPlayedLevels);
      setSelectedProfileAvatarId(DEFAULT_PROFILE_AVATAR_ID);

      const freshProgression = createInitialProgressionState();
      progressionRef.current = freshProgression;
      setProgression(freshProgression);

      const freshTutorial = createInitialSmartTutorialState();
      smartTutorialRef.current = freshTutorial;
      setSmartTutorial(freshTutorial);
      setActiveSmartTutorial(null);

      setStartConfirmState(null);
      seenLevelGhostIntrosRef.current = [];
      setSeenLevelGhostIntros([]);
      setActiveInGameGhostIntro(null);
      notificationPauseGuardRef.current = resetNotificationPauseGuard();
      const freshOnboarding = createInitialOnboardingTutorialState();
      onboardingTutorialRef.current = freshOnboarding;
      setOnboardingTutorial(freshOnboarding);
      initialTutorialInterruptedRef.current = false;
      setTutorialResumeDismissed(false);

      const freshGifts = createInitialLevelItemGiftState();
      levelItemGiftsRef.current = freshGifts;
      setLevelItemGifts(freshGifts);
      setActiveLevelGiftModal(null);
      setGuidedAbility(null);
      setLevelCompleteCelebration(null);

      const freshGuestProfile = readLocalGuestProfile();
      const resetProfile: PlayerProfileData = {
        ...freshGuestProfile,
        totalCoins: 0,
        totalXp: 0,
        bestScore: 0,
      };
      profileRef.current = resetProfile;
      setProfile(resetProfile);

      setTitleSelectedDifficulty('normal');
      titleSelectedDifficultyRef.current = 'normal';
      setTitleSelectionWarning(null);
      setSelectedDifficulty('normal');
      selectedDifficultyRef.current = 'normal';
      setActiveDifficultyIntro(null);
      setLevelCompleteData(null);
      setWorldMapOpen(false);
      setWorldMapZone('map1_swamp');
      setWorldMapActiveZone('map1_swamp');
      setWorldMapAdminPreview(false);
      setMap1CeremonyOpen(false);
      setShopOpen(false);
      setProgressionOpen(false);
      setDailyLoginOpen(false);
      setSettingsOpen(false);
      setTutorialGuideOpen(false);
      setProfileOpen(false);
      setLeaderboardOpen(false);
      setGoldOptionsOpen(false);
      setParentalGate((prev) => ({ ...prev, open: false, onVerified: undefined }));
      setPendingCount(0);
      setSubmitFeedback(INITIAL_SUBMIT_FEEDBACK);
      setSummaryCommitted(false);
      setReviveNotice(null);

      canvasHandleRef.current?.returnToTitle();
      introCompletedHandledRef.current = false;
      setIntroPlaying(true);
    } finally {
      gameResetInFlightRef.current = false;
    }
  }, []);

  const handleOpenTutorialGuide = useCallback(() => {
    const currentlyPlaying = hud.phase === 'playing';
    if (settingsOpen) {
      wasPlayingBeforeGuideRef.current = wasPlayingBeforeSettingsRef.current;
      wasPlayingBeforeSettingsRef.current = false;
      setSettingsOpen(false);
    } else {
      wasPlayingBeforeGuideRef.current = currentlyPlaying;
      if (currentlyPlaying) {
        canvasHandleRef.current?.pause();
      }
    }
    setTutorialGuideOpen(true);
  }, [hud.phase, settingsOpen]);

  const handleCloseTutorialGuide = useCallback(() => {
    setTutorialGuideOpen(false);
    if (wasPlayingBeforeGuideRef.current) {
      wasPlayingBeforeGuideRef.current = false;
      canvasHandleRef.current?.resume();
    }
  }, []);

  const handleOpenParentalGate = useCallback(
    (
      mode: ParentalGateMode,
      actionTitle: string,
      actionDescription: string,
      onVerified?: () => void,
      options?: { initialSection?: 'gold' | 'crystal' }
    ) => {
      setGooglePlayBillingNotice(null);
      setParentalGate({
        open: true,
        mode,
        initialSection: options?.initialSection ?? 'gold',
        actionTitle,
        actionDescription,
        onVerified,
      });
      if (mode === 'real_money_store') {
        void refreshGooglePlayStoreCatalog();
      }
    },
    [refreshGooglePlayStoreCatalog]
  );

  const handleCloseParentalGate = useCallback(() => {
    setParentalGate((prev) => ({ ...prev, open: false, onVerified: undefined }));
  }, []);

  const handleTestSfx = useCallback(() => {
    swampAudio.unlock();
    swampAudio.playGhostCatch('normal', 1);
  }, []);

  const handleShopPurchase = useCallback(
    (itemId: string): PurchaseResult => {
      if (isAdminSandboxActiveRef.current) {
        const res = applyAdminFreePurchase({ kind: 'catalog_item', itemId });
        return {
          ok: res.ok,
          spentGold: 0,
          wallet: res.bundle.goldWallet,
          error: res.ok ? undefined : res.error,
        };
      }
      const res = purchaseCatalogItem(goldWalletRef.current, itemId, {
        isAdminTest: adminTestActiveRef.current,
      });
      if (res.ok) {
        commitGoldWalletUpdate(res.wallet);
      }
      return res;
    },
    [applyAdminFreePurchase, commitGoldWalletUpdate]
  );

  const handleShopUpgradeHelper = useCallback(
    (helperId: string): HelperUpgradeResult => {
      if (isAdminSandboxActiveRef.current && isHelperId(helperId)) {
        const res = applyAdminFreePurchase({ kind: 'upgrade_helper', helperId });
        return {
          ok: res.ok,
          wallet: res.bundle.goldWallet,
          newLevel: res.bundle.goldWallet.helperLevels[helperId] ?? 1,
          spentGold: 0,
          error: res.ok ? undefined : res.error,
        };
      }
      const res = upgradeOwnedHelper(goldWalletRef.current, helperId, {
        isAdminTest: adminTestActiveRef.current,
      });
      if (res.ok) {
        commitGoldWalletUpdate(res.wallet);
      }
      return res;
    },
    [applyAdminFreePurchase, commitGoldWalletUpdate]
  );

  const handleShopToggleEquip = useCallback(
    (itemId: string): EquipShopItemResult => {
      const res = toggleEquipShopItem(effectiveGoldWalletRef.current, itemId, {
        isAdminTest: isAdminSandboxActiveRef.current ? false : adminTestActiveRef.current,
      });
      if (res.ok) {
        commitGoldWalletUpdate(res.wallet);
      }
      return res;
    },
    [commitGoldWalletUpdate]
  );

  const handleToggleHelperEnabled = useCallback(() => {
    const current = isWalletHelperEnabled(effectiveGoldWalletRef.current);
    const res = setWalletHelperEnabled(effectiveGoldWalletRef.current, !current, {
      isAdminTest: isAdminSandboxActiveRef.current ? false : adminTestActiveRef.current,
    });
    if (res.ok) {
      commitGoldWalletUpdate(res.wallet);
    }
  }, [commitGoldWalletUpdate]);

  const handleSelectActiveHelper = useCallback(
    (helperId: HelperId) => {
      if (isAdminSandboxActiveRef.current) {
        handleAdminSelectHelper(helperId);
        return;
      }
      const res = selectActiveHelper(goldWalletRef.current, helperId, {
        isAdminTest: adminTestActiveRef.current,
      });
      if (res.ok) {
        let nextWallet = res.wallet;
        if (!isWalletHelperEnabled(nextWallet)) {
          const enabledRes = setWalletHelperEnabled(nextWallet, true, {
            isAdminTest: adminTestActiveRef.current,
          });
          if (enabledRes.ok) {
            nextWallet = enabledRes.wallet;
          }
        }
        commitGoldWalletUpdate(nextWallet);
      }
    },
    [commitGoldWalletUpdate, handleAdminSelectHelper]
  );

  // Purchase one of the 12 Catalog Helper Ghosts (Gold dual-lock OR Elmas atomic purchase)
  const handlePurchaseCatalogHelper = useCallback(
    (helperId: CatalogHelperId): ShopActionOutcome => {
      if (isAdminSandboxActiveRef.current) {
        const res = applyAdminFreePurchase({ kind: 'catalog_helper', helperId });
        return { ok: res.ok, message: res.message };
      }
      const def = getCatalogHelperDefinition(helperId);
      if (!def) {
        return { ok: false, message: 'Yardımcı hayalet bulunamadı.' };
      }
      if (isCatalogHelperPremiumPackOnly(def.id)) {
        return {
          ok: false,
          message: `${def.name} ayrı Efsanevi Premium Paket olarak sunulacaktır ve normal kristal mağazasından alınamaz.`,
        };
      }
      if (adminTestActiveRef.current) {
        return { ok: false, message: 'Admin Test Modunda yardımcı hayalet satın alınamaz.' };
      }
      if (goldWalletRef.current.ownedItemIds.includes(def.id)) {
        return { ok: false, message: `${def.name} zaten hesabında mevcut.` };
      }

      if (def.currency === 'gold') {
        const res = purchaseCatalogHelperWithGold(
          goldWalletRef.current,
          def.id,
          {
            playerMaxLevel: activeDifficultyMaxLevel,
            unlockedDifficulties,
          },
          {
            isAdminTest: adminTestActiveRef.current,
            timestampMs: trustedNowMsRef.current,
          }
        );
        if (!res.ok) {
          return { ok: false, message: res.error || 'Yardımcı hayalet satın alınamadı.' };
        }
        commitGoldWalletUpdate(res.wallet);
        swampAudio.unlock();
        swampAudio.playCollectGold();
        return { ok: true, message: `${def.name} satın alındı ve kullanıma hazır!` };
      }

      // Elmas / Crystal catalog helper — verify permanent level unlock & atomic debit/grant
      const permanentlyUnlocked = (goldWalletRef.current.unlockedCatalogHelperIds ?? []).includes(
        def.id
      );
      const lockEval = evaluateShopPurchaseLock({
        paymentCurrency: 'crystal',
        requiredLevel: def.unlockLevel,
        requiredDifficulty: def.requiredDifficulty,
        playerMaxLevel: activeDifficultyMaxLevel,
        unlockedDifficulties,
        permanentlyUnlocked,
      });
      if (!lockEval.allowed) {
        return {
          ok: false,
          message: lockEval.reason || `Seviye ${def.unlockLevel} ile açılır.`,
        };
      }

      const spend = spendCrystalsFromWallet(crystalWalletRef.current, {
        amount: def.price,
        label: `Yardımcı Hayalet: ${def.name}`,
        itemId: def.id,
        idempotencyKey: `catalog_helper_buy:${selectedDifficultyRef.current}:${def.id}`,
        isAdminTest: adminTestActiveRef.current,
        timestampMs: trustedNowMsRef.current,
      });
      if (!spend.ok) {
        return { ok: false, message: spend.error || 'Yetersiz Kristal.' };
      }

      const grant = grantPurchasedCatalogHelperToWallet(goldWalletRef.current, def.id, {
        isAdminTest: adminTestActiveRef.current,
      });
      if (!grant.ok) {
        return { ok: false, message: 'Satın alma kaydedilemedi; Kristal bakiyen korundu.' };
      }

      commitCrystalWalletUpdate(spend.wallet);
      commitGoldWalletUpdate(grant.wallet);
      swampAudio.unlock();
      swampAudio.playCollectGold();
      return { ok: true, message: `${def.name} açıldı ve envanterine eklendi!` };
    },
    [
      activeDifficultyMaxLevel,
      applyAdminFreePurchase,
      commitCrystalWalletUpdate,
      commitGoldWalletUpdate,
      unlockedDifficulties,
    ]
  );

  // Manual 5-stage evolution upgrade for the 11 Gold/Crystal catalog helper ghosts
  const handleUpgradeCatalogHelper = useCallback(
    (helperId: CatalogHelperId): ShopActionOutcome => {
      if (isAdminSandboxActiveRef.current) {
        const res = applyAdminFreePurchase({ kind: 'upgrade_helper', helperId });
        return { ok: res.ok, message: res.message };
      }
      const res = upgradeCatalogHelperStage(
        goldWalletRef.current,
        crystalWalletRef.current,
        helperId,
        {
          isAdminTest: adminTestActiveRef.current,
          persist: true,
          timestampMs: trustedNowMsRef.current,
        }
      );
      if (!res.ok) {
        return { ok: false, message: res.message };
      }
      if (res.nextCrystalWallet !== crystalWalletRef.current) {
        commitCrystalWalletUpdate(res.nextCrystalWallet);
      }
      commitGoldWalletUpdate(res.nextGoldWallet);
      swampAudio.unlock();
      swampAudio.playCollectGold();
      return { ok: true, message: res.message };
    },
    [applyAdminFreePurchase, commitCrystalWalletUpdate, commitGoldWalletUpdate]
  );

  // Premium Shop Handlers: 1x/2x/3x Multi-Buy Magic Items (0%/2%/4%), Chests, Daily Deals, Weekly Quests, Special Offers
  const shopActionGuardRef = useRef<{ key: string; atMs: number } | null>(null);

  const handlePurchaseMagicItemPack = useCallback(
    (abilityId: AbilityId, quantity: MagicItemPackQuantity): ShopActionOutcome => {
      if (isAdminSandboxActiveRef.current) {
        const res = applyAdminFreePurchase({ kind: 'magic_item_pack', abilityId, quantity });
        return { ok: res.ok, message: res.message };
      }
      const nowMs = Date.now();
      const actionKey = `magic_pack:${abilityId}:${quantity}`;
      const prevGuard = shopActionGuardRef.current;
      if (prevGuard && prevGuard.key === actionKey && nowMs - prevGuard.atMs < 350) {
        return { ok: false, message: 'İşlem zaten tamamlanıyor...' };
      }
      shopActionGuardRef.current = { key: actionKey, atMs: nowMs };

      const pack = getMagicItemPackOptions(abilityId).find((p) => p.packSize === quantity);
      if (!pack) {
        return { ok: false, message: 'Geçersiz eşya paketi.' };
      }
      const lockRule = GOLD_SHOP_DUAL_LOCKS[`${abilityId}_${quantity}x`];
      if (lockRule) {
        const lockEval = evaluateShopPurchaseLock({
          paymentCurrency: 'gold',
          requiredLevel: lockRule.requiredLevel,
          requiredDifficulty: lockRule.requiredDifficulty,
          playerMaxLevel: activeDifficultyMaxLevel,
          unlockedDifficulties,
        });
        if (!lockEval.allowed) {
          return {
            ok: false,
            message: lockEval.reason || 'Bu paket için seviye ve zorluk kilidi henüz açılmadı.',
          };
        }
      }
      const def = ABILITY_DEFINITIONS[abilityId];
      const res = purchaseAbilityPack(
        goldWalletRef.current,
        abilityId,
        1,
        pack.goldPrice,
        {
          label: def.name,
          idempotencyKey: `magic_pack:${abilityId}:1:${nowMs}`,
          isAdminTest: adminTestActiveRef.current,
          timestampMs: trustedNowMsRef.current,
        }
      );
      if (!res.ok) {
        return { ok: false, message: res.error || 'Sihirli eşya satın alınamadı.' };
      }
      commitGoldWalletUpdate(res.wallet);
      swampAudio.unlock();
      swampAudio.playCollectGold();
      return {
        ok: true,
        message: `${def.name} envanterine eklendi!`,
      };
    },
    [activeDifficultyMaxLevel, applyAdminFreePurchase, commitGoldWalletUpdate, unlockedDifficulties]
  );

  const handlePurchaseShopChest = useCallback(
    (chestType: AnyShopChestType): ShopActionOutcome => {
      if (isAdminSandboxActiveRef.current) {
        const res = applyAdminFreePurchase({ kind: 'shop_chest', chestType, quantity: 1 });
        return { ok: res.ok, message: res.message };
      }
      const nowMs = Date.now();
      const actionKey = `shop_chest:${chestType}:1`;
      const prevGuard = shopActionGuardRef.current;
      if (prevGuard && prevGuard.key === actionKey && nowMs - prevGuard.atMs < 350) {
        return { ok: false, message: 'İşlem zaten tamamlanıyor...' };
      }
      shopActionGuardRef.current = { key: actionKey, atMs: nowMs };

      const res = purchaseShopChestMultiBuy(
        goldWalletRef.current,
        crystalWalletRef.current,
        chestType,
        1,
        {
          playerMaxLevel: activeDifficultyMaxLevel,
          unlockedDifficulties,
          idempotencyKey: `shop_chest:${chestType}:1:${nowMs}`,
          isAdminTest: adminTestActiveRef.current,
          timestampMs: trustedNowMsRef.current,
        }
      );
      if (!res.ok) {
        return { ok: false, message: res.error || res.message || 'Sandık satın alınamadı.' };
      }
      if (res.nextGoldWallet !== goldWalletRef.current) {
        commitGoldWalletUpdate(res.nextGoldWallet);
      }
      if (res.nextCrystalWallet !== crystalWalletRef.current) {
        commitCrystalWalletUpdate(res.nextCrystalWallet);
      }
      if (
        res.addedStandardChestCount > 0 &&
        (chestType === 'normal' || chestType === 'gold' || chestType === 'special')
      ) {
        const prev = progressionRef.current;
        const nextProg: ProgressionState = {
          ...prev,
          chests: {
            ...prev.chests,
            [chestType]: (prev.chests[chestType] ?? 0) + res.addedStandardChestCount,
          },
        };
        progressionRef.current = nextProg;
        setProgression(nextProg);
        saveProgressionState(nextProg);
      }
      swampAudio.unlock();
      swampAudio.playCollectGold();
      return {
        ok: true,
        message: `${res.message} Hemen açabilirsin.`,
      };
    },
    [
      activeDifficultyMaxLevel,
      applyAdminFreePurchase,
      commitCrystalWalletUpdate,
      commitGoldWalletUpdate,
      unlockedDifficulties,
    ]
  );

  const handleClaimDailyFreeGift = useCallback((): DailyDealActionResult => {
    if (isAdminSandboxActiveRef.current) {
      const res = applyAdminFreePurchase({ kind: 'daily_free_gift', nowMs: trustedNowMsRef.current });
      return {
        ok: res.ok,
        message: res.message,
        error: res.ok ? undefined : res.error,
        nextCrystalWallet: res.bundle.crystalWallet,
        nextGoldWallet: res.bundle.goldWallet,
      };
    }
    const res = claimDailyFreeGiftDeal(crystalWalletRef.current, goldWalletRef.current, {
      trustedNowMs: trustedNowMsRef.current,
      isAdminTest: adminTestActiveRef.current,
    });
    if (res.ok) {
      commitCrystalWalletUpdate(res.nextCrystalWallet);
      commitGoldWalletUpdate(res.nextGoldWallet);
      swampAudio.unlock();
      swampAudio.playCollectGold();
    }
    return res;
  }, [applyAdminFreePurchase, commitCrystalWalletUpdate, commitGoldWalletUpdate]);

  const handlePurchaseDailyDiscount = useCallback((): DailyDealActionResult => {
    if (isAdminSandboxActiveRef.current) {
      const res = applyAdminFreePurchase({ kind: 'daily_discount', nowMs: trustedNowMsRef.current });
      return {
        ok: res.ok,
        message: res.message,
        error: res.ok ? undefined : res.error,
        nextCrystalWallet: res.bundle.crystalWallet,
        nextGoldWallet: res.bundle.goldWallet,
      };
    }
    const res = purchaseDailyDiscountDeal(crystalWalletRef.current, goldWalletRef.current, {
      trustedNowMs: trustedNowMsRef.current,
      isAdminTest: adminTestActiveRef.current,
    });
    if (res.ok) {
      commitCrystalWalletUpdate(res.nextCrystalWallet);
      commitGoldWalletUpdate(res.nextGoldWallet);
      swampAudio.unlock();
      swampAudio.playCollectGold();
    }
    return res;
  }, [applyAdminFreePurchase, commitCrystalWalletUpdate, commitGoldWalletUpdate]);

  const handlePurchaseDailyCrystalDeal = useCallback((): DailyDealActionResult => {
    if (isAdminSandboxActiveRef.current) {
      const res = applyAdminFreePurchase({
        kind: 'daily_crystal_deal',
        nowMs: trustedNowMsRef.current,
      });
      return {
        ok: res.ok,
        message: res.message,
        error: res.ok ? undefined : res.error,
        nextCrystalWallet: res.bundle.crystalWallet,
        nextGoldWallet: res.bundle.goldWallet,
      };
    }
    const res = purchaseDailyCrystalDeal(crystalWalletRef.current, goldWalletRef.current, {
      trustedNowMs: trustedNowMsRef.current,
      isAdminTest: adminTestActiveRef.current,
    });
    if (res.ok) {
      commitCrystalWalletUpdate(res.nextCrystalWallet);
      commitGoldWalletUpdate(res.nextGoldWallet);
      swampAudio.unlock();
      swampAudio.playCollectGold();
    }
    return res;
  }, [applyAdminFreePurchase, commitCrystalWalletUpdate, commitGoldWalletUpdate]);

  const handlePurchaseDailyMixedDeal = useCallback(
    (
      offerId: DailyMixedDealOffer['id'],
      quantity: DailyDealQuantity
    ): PurchaseDailyMixedDealResult => {
      if (isAdminSandboxActiveRef.current) {
        const res = applyAdminFreePurchase({
          kind: 'daily_mixed_deal',
          offerId,
          quantity,
          nowMs: trustedNowMsRef.current,
        });
        return {
          ok: res.ok,
          message: res.message,
          error: res.ok ? undefined : res.error,
          purchasedQty: res.ok ? quantity : 0,
          spentAmount: 0,
          currency: null,
          effectiveDiscountPercent: 100,
          nextCrystalWallet: res.bundle.crystalWallet,
          nextGoldWallet: res.bundle.goldWallet,
        };
      }
      const res = purchaseDailyMixedDeal(
        crystalWalletRef.current,
        goldWalletRef.current,
        offerId,
        quantity,
        {
          trustedNowMs: trustedNowMsRef.current,
          isAdminTest: adminTestActiveRef.current,
        }
      );
      if (res.ok) {
        commitCrystalWalletUpdate(res.nextCrystalWallet);
        commitGoldWalletUpdate(res.nextGoldWallet);
        swampAudio.unlock();
        swampAudio.playCollectGold();
      }
      return res;
    },
    [applyAdminFreePurchase, commitCrystalWalletUpdate, commitGoldWalletUpdate]
  );

  const handlePurchaseSpecialOffer = useCallback(
    (offerId: string): SpecialOfferActionResult => {
      if (isAdminSandboxActiveRef.current) {
        const res = applyAdminFreePurchase({
          kind: 'special_offer',
          offerId,
          nowMs: trustedNowMsRef.current,
        });
        return {
          ok: res.ok,
          message: res.message,
          error: res.ok ? undefined : res.error,
          nextCrystalWallet: res.bundle.crystalWallet,
          nextGoldWallet: res.bundle.goldWallet,
        };
      }
      const offer = getSpecialOffersCatalog(trustedNowMsRef.current).find((o) => o.id === offerId);
      if (!offer) {
        return {
          ok: false,
          error: 'Bu özel teklif bulunamadı veya süresi doldu.',
          message: 'Bu özel teklif bulunamadı veya süresi doldu.',
          nextCrystalWallet: crystalWalletRef.current,
          nextGoldWallet: goldWalletRef.current,
        };
      }
      const res = purchaseSpecialOffer(crystalWalletRef.current, goldWalletRef.current, offer, {
        trustedNowMs: trustedNowMsRef.current,
        isAdminTest: adminTestActiveRef.current,
      });
      if (res.ok) {
        commitCrystalWalletUpdate(res.nextCrystalWallet);
        commitGoldWalletUpdate(res.nextGoldWallet);
        swampAudio.unlock();
        swampAudio.playCollectGold();
      }
      return res;
    },
    [applyAdminFreePurchase, commitCrystalWalletUpdate, commitGoldWalletUpdate]
  );

  const handleClaimWeeklyCrystalQuest = useCallback(
    (questId: string): ShopActionOutcome => {
      const res = claimWeeklyCrystalQuest(
        crystalWalletRef.current,
        questId as WeeklyCrystalQuestDefinition['id'],
        {
          isAdminTest: adminTestActiveRef.current,
          timestampMs: trustedNowMsRef.current,
        }
      );
      if (!res.ok) {
        return { ok: false, message: res.error || 'Haftalık görev ödülü alınamadı.' };
      }
      commitCrystalWalletUpdate(res.wallet);
      showCrystalEarnToast(res.delta, 'Haftalık Kristal Görevi');
      swampAudio.unlock();
      swampAudio.playCollectGold();
      return {
        ok: true,
        message: `+${res.delta} Bataklık Kristali hesabına eklendi!`,
      };
    },
    [commitCrystalWalletUpdate, showCrystalEarnToast]
  );

  const flashAbilityNotice = useCallback((msg: string) => {
    setAbilityNotice(msg);
    if (abilityNoticeTimerRef.current !== null) {
      window.clearTimeout(abilityNoticeTimerRef.current);
    }
    abilityNoticeTimerRef.current = window.setTimeout(() => {
      setAbilityNotice(null);
      abilityNoticeTimerRef.current = null;
    }, 2000);
  }, []);

  useEffect(() => {
    return () => {
      if (abilityNoticeTimerRef.current !== null) {
        window.clearTimeout(abilityNoticeTimerRef.current);
      }
    };
  }, []);

  const handleActivateAbility = useCallback(
    (abilityId: AbilityId) => {
      const isAdminTest = adminTestActiveRef.current;
      const availableCharges = goldWalletRef.current.abilityCharges[abilityId] ?? 0;
      const def = ABILITY_DEFINITIONS[abilityId];

      if (!isAdminTest && availableCharges <= 0) {
        flashAbilityNotice(`${def.name} stoğu yok — Hayalet Dükkânı'ndan alabilirsin.`);
        return;
      }

      const res = canvasHandleRef.current?.activateAbility(abilityId);
      if (!res) return;

      if (res.ok) {
        if (res.targetingArmed) {
          if (activeLevelGiftModal?.abilityId === abilityId) {
            const resolved = resolveLevelItemGiftIntro(
              levelItemGiftsRef.current,
              activeLevelGiftModal.level,
              'used'
            );
            levelItemGiftsRef.current = resolved;
            setLevelItemGifts(resolved);
            saveLevelItemGiftState(resolved);
            setActiveLevelGiftModal(null);
          }
          flashAbilityNotice('Sihirli Ağ hazır: Sabitlemek istediğin hayalete dokun!');
          return;
        }
        const consumeRes = consumeAbilityCharge(goldWalletRef.current, abilityId, {
          isAdminTest,
        });
        if (consumeRes.ok && !isAdminTest) {
          commitGoldWalletUpdate(consumeRes.wallet);
        }
        if (activeLevelGiftModal?.abilityId === abilityId) {
          const resolved = resolveLevelItemGiftIntro(
            levelItemGiftsRef.current,
            activeLevelGiftModal.level,
            'used'
          );
          levelItemGiftsRef.current = resolved;
          setLevelItemGifts(resolved);
          saveLevelItemGiftState(resolved);
          setActiveLevelGiftModal(null);
        }
        setGuidedAbility((prev) => (prev?.abilityId === abilityId ? null : prev));
        flashAbilityNotice(`${def.name} aktif! (${def.durationSec} sn)`);
      } else if (res.reason === 'targeting_cancelled') {
        flashAbilityNotice('Sihirli Ağ hedefleme iptal edildi.');
      } else if (res.reason === 'no_valid_target') {
        flashAbilityNotice('Sihirli Ağ yalnızca normal hayaletlerde çalışır (Boss hariç)!');
      } else if (res.reason === 'on_cooldown') {
        flashAbilityNotice(`${def.name} bekleme süresinde.`);
      } else if (res.reason === 'level_cap_reached') {
        flashAbilityNotice(`${def.name} için bu bölüm kullanım limiti doldu.`);
      } else if (res.reason === 'already_active') {
        flashAbilityNotice(`${def.name} zaten aktif!`);
      }
    },
    [commitGoldWalletUpdate, flashAbilityNotice, activeLevelGiftModal]
  );

  const handleManualAbilityApplied = useCallback(
    (abilityId: AbilityId) => {
      const isAdminTest = adminTestActiveRef.current;
      const def = ABILITY_DEFINITIONS[abilityId];
      const consumeRes = consumeAbilityCharge(goldWalletRef.current, abilityId, {
        isAdminTest,
      });
      if (consumeRes.ok && !isAdminTest) {
        commitGoldWalletUpdate(consumeRes.wallet);
      }
      if (activeLevelGiftModal?.abilityId === abilityId) {
        const resolved = resolveLevelItemGiftIntro(
          levelItemGiftsRef.current,
          activeLevelGiftModal.level,
          'used'
        );
        levelItemGiftsRef.current = resolved;
        setLevelItemGifts(resolved);
        saveLevelItemGiftState(resolved);
        setActiveLevelGiftModal(null);
      }
      setGuidedAbility((prev) => (prev?.abilityId === abilityId ? null : prev));
      flashAbilityNotice(`${def.name} uygulandı! (${def.durationSec} sn)`);
    },
    [commitGoldWalletUpdate, flashAbilityNotice, activeLevelGiftModal]
  );

  const handleManualAbilityRejected = useCallback(
    (_abilityId: AbilityId, reason: 'empty' | 'boss') => {
      if (reason === 'boss') {
        flashAbilityNotice('Sihirli Ağ Boss üzerinde çalışmaz — normal hayalet seç!');
      } else {
        flashAbilityNotice('Sabitlemek istediğin hayalete dokun!');
      }
    },
    [flashAbilityNotice]
  );

  const handleWatchAdForGold = useCallback(async () => {
    if (goldAdBusy) return;
    if (!rewardedAds.isConfigured()) {
      setGoldAdNotice('Ödüllü reklam bu ortamda aktif değil.');
      return;
    }
    setGoldAdBusy(true);
    setGoldAdNotice('Ödüllü reklam yükleniyor...');
    try {
      const outcome = await rewardedAds.requestRewardedAd('swamp_ghost_gold_bonus');
      if (!outcome.completed || outcome.status !== 'completed') {
        setGoldAdNotice(
          outcome.reason || 'Reklam tamamlanmadığı için altın eklenmedi.'
        );
        return;
      }
      const creditRes = creditGoldToWallet(goldWalletRef.current, {
        amount: REWARDED_AD_GOLD_BONUS,
        source: 'rewarded_ad',
        label: 'Ödüllü Reklam Bonusu',
        isAdminTest: adminTestActiveRef.current,
      });
      if (creditRes.ok) {
        commitGoldWalletUpdate(creditRes.wallet);
        setGoldAdNotice(`+${REWARDED_AD_GOLD_BONUS} Altın hesabına eklendi!`);
      } else {
        setGoldAdNotice('Admin test modunda gerçek altın bakiyesi değiştirilemez.');
      }
    } finally {
      setGoldAdBusy(false);
    }
  }, [commitGoldWalletUpdate, goldAdBusy]);

  const effectiveDailyDateKey = useMemo(
    () => resolveMonotonicDailyDateKey(dailyLoginPromptRecord, trustedNowMs).dateKey,
    [dailyLoginPromptRecord, trustedNowMs]
  );

  const dailyLoginStatus = useMemo(
    () => getDailyLoginStatus(effectiveGoldWallet, effectiveDailyDateKey),
    [effectiveGoldWallet, effectiveDailyDateKey]
  );

  // Automatically present Daily Login Rewards STRICTLY ONCE per trusted calendar day on first entry.
  // Strictly separated from claim state: dismissing without claiming NEVER re-opens on same day,
  // while manual Gift button still lets the player claim today's reward anytime.
  useEffect(() => {
    if (!serverTimeReady) return;
    if (autostart) return;
    if (introPlaying || activeDifficultyIntro) return;
    if (hud.phase !== 'title') return;
    if (
      dailyLoginOpen ||
      worldMapOpen ||
      shopOpen ||
      progressionOpen ||
      profileOpen ||
      leaderboardOpen ||
      settingsOpen ||
      goldOptionsOpen ||
      adminPanelOpen ||
      tutorialGuideOpen ||
      parentalGate.open
    ) {
      return;
    }
    const shouldShow = shouldAutoShowDailyLoginModal(
      dailyLoginPromptRef.current,
      trustedNowMs
    );
    if (!shouldShow) return;
    const marked = markDailyLoginModalPrompted(dailyLoginPromptRef.current, trustedNowMs);
    commitDailyLoginPromptUpdate(marked);
    setDailyLoginOpen(true);
  }, [
    serverTimeReady,
    trustedNowMs,
    autostart,
    introPlaying,
    activeDifficultyIntro,
    hud.phase,
    dailyLoginOpen,
    worldMapOpen,
    shopOpen,
    progressionOpen,
    profileOpen,
    leaderboardOpen,
    settingsOpen,
    goldOptionsOpen,
    adminPanelOpen,
    tutorialGuideOpen,
    parentalGate.open,
    commitDailyLoginPromptUpdate,
  ]);

  const handleClaimDailyLogin = useCallback((): ClaimEnhancedDailyLoginResult => {
    const trustedDateKey = resolveMonotonicDailyDateKey(
      dailyLoginPromptRef.current,
      trustedNowMsRef.current
    ).dateKey;
    const res = claimEnhancedDailyLoginReward(
      goldWalletRef.current,
      trustedDateKey,
      { isAdminTest: adminTestActiveRef.current }
    );
    if (res.blockedByAdmin) {
      setGoldAdNotice(res.subtext);
    } else if (res.ok) {
      commitGoldWalletUpdate(res.wallet);
      // Persist monotonic date watermark on claim too so backward clock shifts cannot re-claim
      const marked = markDailyLoginModalPrompted(
        dailyLoginPromptRef.current,
        trustedNowMsRef.current
      );
      commitDailyLoginPromptUpdate(marked);
      swampAudio.unlock();
      swampAudio.playCollectGold();
      triggerHapticFeedback(playerSettingsRef.current, [15, 25, 20]);
    }
    return res;
  }, [commitDailyLoginPromptUpdate, commitGoldWalletUpdate]);

  // Keep daily quests refreshed automatically when the local calendar date rolls over
  useEffect(() => {
    const checkDateRollover = () => {
      const next = refreshDailyQuestsIfNeeded(progressionRef.current);
      if (next !== progressionRef.current) {
        progressionRef.current = next;
        setProgression(next);
        saveProgressionState(next);
      }
    };
    const onVisChange = () => {
      if (document.visibilityState === 'visible') {
        checkDateRollover();
      }
    };
    window.addEventListener('focus', checkDateRollover);
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      window.removeEventListener('focus', checkDateRollover);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, []);

  const gameplayPersistTimerRef = useRef<number | null>(null);
  const progressionPersistDirtyRef = useRef(false);
  const crystalPersistDirtyRef = useRef(false);

  const flushPendingGameplayPersistence = useCallback(() => {
    if (gameplayPersistTimerRef.current !== null) {
      window.clearTimeout(gameplayPersistTimerRef.current);
      gameplayPersistTimerRef.current = null;
    }
    if (pendingBestScoreRef.current !== null) {
      const scoreToWrite = pendingBestScoreRef.current;
      pendingBestScoreRef.current = null;
      writeStoredBestScore(scoreToWrite);
    }
    if (progressionPersistDirtyRef.current) {
      progressionPersistDirtyRef.current = false;
      const latestProg = progressionRef.current;
      setProgression(latestProg);
      saveProgressionState(latestProg);
    }
    if (crystalPersistDirtyRef.current) {
      crystalPersistDirtyRef.current = false;
      commitCrystalWalletUpdate(crystalWalletRef.current);
    }
  }, [commitCrystalWalletUpdate]);

  flushPendingGameplayPersistenceRef.current = flushPendingGameplayPersistence;

  const scheduleGameplayPersistenceFlush = useCallback(() => {
    if (gameplayPersistTimerRef.current !== null) {
      window.clearTimeout(gameplayPersistTimerRef.current);
    }
    gameplayPersistTimerRef.current = window.setTimeout(() => {
      gameplayPersistTimerRef.current = null;
      flushPendingGameplayPersistence();
    }, 450);
  }, [flushPendingGameplayPersistence]);
  scheduleGameplayPersistenceFlushRef.current = scheduleGameplayPersistenceFlush;

  useEffect(() => {
    const onPageHide = () => flushPendingGameplayPersistence();
    const onVisChangeFlush = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingGameplayPersistence();
      }
    };
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisChangeFlush);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisChangeFlush);
      flushPendingGameplayPersistence();
    };
  }, [flushPendingGameplayPersistence]);

  const handleGameplayEvent = useCallback(
    (event: GameplayProgressionEvent) => {
      if (adminTestActiveRef.current || event.isAdminTest) return;
      let needsFlush = false;
      const res = applyGameplayProgressionEvent(progressionRef.current, event);
      if (res.changed) {
        progressionRef.current = res.state;
        progressionPersistDirtyRef.current = true;
        needsFlush = true;
      }
      if (event.type === 'ghost_caught') {
        const nextCrystal = recordWeeklyQuestGameplayProgress(
          crystalWalletRef.current,
          { catches: 1 },
          false
        );
        if (nextCrystal !== crystalWalletRef.current) {
          crystalWalletRef.current = nextCrystal;
          crystalPersistDirtyRef.current = true;
          needsFlush = true;
        }
      }
      if (needsFlush) {
        scheduleGameplayPersistenceFlush();
      }
      if (event.type === 'ghost_emerged') {
        const tutId = resolveSmartTutorialIdForGhost(event.kind, event.isBoss, event.level);
        if (tutId) {
          maybeTriggerSmartTutorial(tutId, event.level);
        }
      }
    },
    [maybeTriggerSmartTutorial, scheduleGameplayPersistenceFlush]
  );

  const handleOpenProgression = useCallback(
    (
      tab: ProgressionHubTab = 'collection',
      options?: { avatarPickerMode?: boolean; singleSectionMode?: ProgressionHubTab | null }
    ) => {
      flushPendingGameplayPersistence();
      const refreshed = refreshDailyQuestsIfNeeded(progressionRef.current);
      const withMilestones = syncMilestonesFromMapStore(refreshed, mapProgressStoreRef.current);
      const synced = syncCollectionFromMapStore(withMilestones, mapProgressStoreRef.current);
      if (synced !== progressionRef.current) {
        progressionRef.current = synced;
        setProgression(synced);
        saveProgressionState(synced);
      }
      const currentlyPlaying = hud.phase === 'playing';
      wasPlayingBeforeProgressionRef.current = currentlyPlaying;
      if (currentlyPlaying) {
        canvasHandleRef.current?.pause();
      }
      setProgressionAvatarPickerMode(Boolean(options?.avatarPickerMode));
      setProgressionSingleSection(
        options?.singleSectionMode !== undefined
          ? options.singleSectionMode
          : options?.avatarPickerMode
          ? 'collection'
          : null
      );
      setProgressionInitialTab(tab);
      setProgressionOpen(true);
    },
    [hud.phase]
  );

  const handleCloseProgression = useCallback(() => {
    setProgressionOpen(false);
    setProgressionAvatarPickerMode(false);
    setProgressionSingleSection(null);
    if (wasPlayingBeforeProgressionRef.current) {
      wasPlayingBeforeProgressionRef.current = false;
      canvasHandleRef.current?.resume();
    }
  }, []);

  const handleSelectProfileAvatar = useCallback(
    (avatarId: ProfileAvatarId) => {
      if (isAdminSandboxActiveRef.current) {
        setSelectedProfileAvatarId(avatarId);
        return { ok: true as const, avatarId };
      }
      const res = selectProfileAvatar(avatarId, effectiveProgressionRef.current, ownedHelperIds);
      if (res.ok) {
        setSelectedProfileAvatarId(res.avatarId);
      }
      return res;
    },
    [ownedHelperIds]
  );

  const handleClaimDailyQuest = useCallback(
    (questId: string) => {
      const res = claimDailyQuestReward(
        progressionRef.current,
        goldWalletRef.current,
        questId,
        selectedDifficultyRef.current,
        { isAdminTest: adminTestActiveRef.current }
      );
      if (res.ok) {
        progressionRef.current = res.nextState;
        setProgression(res.nextState);
        saveProgressionState(res.nextState);
        commitGoldWalletUpdate(res.nextWallet);
      }
      return { ok: res.ok, error: res.error };
    },
    [commitGoldWalletUpdate]
  );

  const handleClaimAllDailyQuests = useCallback(() => {
    const res = claimAllCompletedDailyQuests(
      progressionRef.current,
      goldWalletRef.current,
      selectedDifficultyRef.current,
      { isAdminTest: adminTestActiveRef.current }
    );
    if (res.ok) {
      progressionRef.current = res.nextState;
      setProgression(res.nextState);
      saveProgressionState(res.nextState);
      commitGoldWalletUpdate(res.nextWallet);
    }
    const totalChestsAwarded =
      res.chestsAwarded.normal + res.chestsAwarded.gold + res.chestsAwarded.special;
    return {
      ok: res.ok,
      error: res.error,
      claimedCount: res.claimedCount,
      totalGoldAwarded: res.totalGoldAwarded,
      totalChestsAwarded,
    };
  }, [commitGoldWalletUpdate]);

  const handleClaimAchievement = useCallback(
    (achievementId: string) => {
      const res = claimAchievementReward(
        progressionRef.current,
        goldWalletRef.current,
        achievementId,
        { isAdminTest: adminTestActiveRef.current }
      );
      if (res.ok) {
        progressionRef.current = res.nextState;
        setProgression(res.nextState);
        saveProgressionState(res.nextState);
        commitGoldWalletUpdate(res.nextWallet);

        // Award balanced Bataklık Kristali bonus for Special Achievements (strictly idempotent)
        const crystalBonus = SPECIAL_ACHIEVEMENT_CRYSTAL_BONUS[achievementId] ?? 0;
        if (crystalBonus > 0) {
          const cr = creditCrystalsToWallet(crystalWalletRef.current, {
            amount: crystalBonus,
            source: 'special_achievement',
            label: `Özel Başarım Ödülü (+${crystalBonus} Kristal)`,
            idempotencyKey: `special_ach_crystal:${achievementId}`,
            isAdminTest: adminTestActiveRef.current,
            timestampMs: trustedNowMsRef.current,
          });
          if (cr.ok) {
            commitCrystalWalletUpdate(cr.wallet);
            showCrystalEarnToast(crystalBonus, 'Özel Başarım Bonusu');
          }
        }
      }
      return { ok: res.ok, error: res.error };
    },
    [commitCrystalWalletUpdate, commitGoldWalletUpdate, showCrystalEarnToast]
  );

  const handleClaimAllAchievements = useCallback(() => {
    const res = claimAllCompletedAchievements(
      progressionRef.current,
      goldWalletRef.current,
      { isAdminTest: adminTestActiveRef.current }
    );
    if (res.ok) {
      progressionRef.current = res.nextState;
      setProgression(res.nextState);
      saveProgressionState(res.nextState);
      commitGoldWalletUpdate(res.nextWallet);

      let totalCrystalBonus = 0;
      let nextCrystalWallet = crystalWalletRef.current;
      for (const claimedId of res.claimedIds) {
        const crystalBonus = SPECIAL_ACHIEVEMENT_CRYSTAL_BONUS[claimedId] ?? 0;
        if (crystalBonus > 0) {
          const cr = creditCrystalsToWallet(nextCrystalWallet, {
            amount: crystalBonus,
            source: 'special_achievement',
            label: `Özel Başarım Ödülü (+${crystalBonus} Kristal)`,
            idempotencyKey: `special_ach_crystal:${claimedId}`,
            isAdminTest: adminTestActiveRef.current,
            timestampMs: trustedNowMsRef.current,
          });
          if (cr.ok) {
            nextCrystalWallet = cr.wallet;
            totalCrystalBonus += crystalBonus;
          }
        }
      }
      if (totalCrystalBonus > 0) {
        commitCrystalWalletUpdate(nextCrystalWallet);
        showCrystalEarnToast(totalCrystalBonus, 'Özel Başarım Bonusu');
      }
    }
    const totalChestsAwarded =
      res.chestsAwarded.normal + res.chestsAwarded.gold + res.chestsAwarded.special;
    return {
      ok: res.ok,
      error: res.error,
      claimedCount: res.claimedCount,
      totalGoldAwarded: res.totalGoldAwarded,
      totalChestsAwarded,
    };
  }, [commitCrystalWalletUpdate, commitGoldWalletUpdate, showCrystalEarnToast]);

  // Interactive First-5-Levels Tutorial + Level 6 Completion Banner
  useEffect(() => {
    if (
      hud.phase !== 'playing' ||
      hud.isAdminTest ||
      adminTestActiveRef.current ||
      startConfirmState
    ) {
      return;
    }
    const curState = onboardingTutorialRef.current;
    if (!curState.enabled || curState.skipped) return;
    if (hud.level >= 1 && hud.level <= 5 && !curState.completedLevels.includes(hud.level)) {
      if (
        shouldAutoCompleteTutorialLevel(hud.level, {
          level: hud.level,
          levelCaught: hud.levelCaught,
          streak: hud.streak,
        })
      ) {
        const next = markTutorialLevelCompleted(curState, hud.level);
        if (next !== curState) {
          onboardingTutorialRef.current = next;
          setOnboardingTutorial(next);
          saveOnboardingTutorialState(next);
        }
      }
    }
  }, [hud.phase, hud.isAdminTest, hud.level, hud.levelCaught, hud.streak, startConfirmState]);

  const activeOnboardingTutorialStep = useMemo(() => {
    if (
      hud.phase !== 'playing' ||
      hud.isAdminTest ||
      Boolean(startConfirmState) ||
      Boolean(levelCompleteData) ||
      Boolean(levelCompleteCelebration) ||
      Boolean(activeLevelGiftModal) ||
      Boolean(activeInGameGhostIntro) ||
      worldMapOpen ||
      shopOpen ||
      progressionOpen ||
      settingsOpen ||
      dailyLoginOpen
    ) {
      return null;
    }
    return resolveActiveOnboardingTutorialStep(onboardingTutorial, {
      level: hud.level,
      levelCaught: hud.levelCaught,
      streak: hud.streak,
    });
  }, [
    hud.phase,
    hud.isAdminTest,
    hud.level,
    hud.levelCaught,
    hud.streak,
    startConfirmState,
    levelCompleteData,
    levelCompleteCelebration,
    activeLevelGiftModal,
    activeInGameGhostIntro,
    worldMapOpen,
    shopOpen,
    progressionOpen,
    settingsOpen,
    dailyLoginOpen,
    onboardingTutorial,
  ]);

  const showTutorialResumePrompt = useMemo(() => {
    if (
      !initialTutorialInterruptedRef.current ||
      tutorialResumeDismissed ||
      !hasInterruptedOnboardingTutorial(onboardingTutorial)
    ) {
      return false;
    }
    return (
      hud.phase === 'playing' &&
      !hud.isAdminTest &&
      !startConfirmState &&
      !levelCompleteData &&
      !levelCompleteCelebration &&
      !activeLevelGiftModal &&
      !activeInGameGhostIntro &&
      !worldMapOpen &&
      !shopOpen &&
      !progressionOpen &&
      !settingsOpen &&
      !dailyLoginOpen
    );
  }, [
    tutorialResumeDismissed,
    onboardingTutorial,
    hud.phase,
    hud.isAdminTest,
    startConfirmState,
    levelCompleteData,
    levelCompleteCelebration,
    activeLevelGiftModal,
    activeInGameGhostIntro,
    worldMapOpen,
    shopOpen,
    progressionOpen,
    settingsOpen,
    dailyLoginOpen,
  ]);

  // Persist tutorial started marker once a level 1-5 tutorial card is shown
  useEffect(() => {
    if (
      !activeOnboardingTutorialStep ||
      activeOnboardingTutorialStep.isCompletionBanner ||
      showTutorialResumePrompt
    ) {
      return;
    }
    const cur = onboardingTutorialRef.current;
    const next = markTutorialStarted(cur, activeOnboardingTutorialStep.level);
    if (next !== cur) {
      onboardingTutorialRef.current = next;
      setOnboardingTutorial(next);
      saveOnboardingTutorialState(next);
    }
  }, [activeOnboardingTutorialStep, showTutorialResumePrompt]);

  const handleResumeOnboardingTutorial = useCallback(() => {
    initialTutorialInterruptedRef.current = false;
    setTutorialResumeDismissed(true);
  }, []);

  const handleAcknowledgeOnboardingStep = useCallback(() => {
    const step = activeOnboardingTutorialStep;
    if (!step) return;
    const next = step.isCompletionBanner
      ? dismissLevel6CompletionBanner(onboardingTutorialRef.current)
      : markTutorialLevelCompleted(onboardingTutorialRef.current, step.level);
    onboardingTutorialRef.current = next;
    setOnboardingTutorial(next);
    saveOnboardingTutorialState(next);
  }, [activeOnboardingTutorialStep]);

  const handleSkipOnboardingTutorial = useCallback(() => {
    const next = skipOnboardingTutorial(onboardingTutorialRef.current);
    onboardingTutorialRef.current = next;
    setOnboardingTutorial(next);
    saveOnboardingTutorialState(next);
    initialTutorialInterruptedRef.current = false;
    setTutorialResumeDismissed(true);
  }, []);

  const activeStartConfirmGhostIntro = useMemo(() => {
    if (!startConfirmState) return null;
    return getPendingLevelGhostIntro(startConfirmState.level, seenLevelGhostIntros);
  }, [startConfirmState, seenLevelGhostIntros]);

  const handleClaimMilestone = useCallback(
    (difficulty: DifficultyId, level: MilestoneLevel) => {
      const res = claimLevelMilestoneReward(progressionRef.current, difficulty, level, {
        isAdminTest: adminTestActiveRef.current,
      });
      if (res.ok) {
        progressionRef.current = res.nextState;
        setProgression(res.nextState);
        saveProgressionState(res.nextState);
      }
      return { ok: res.ok, error: res.error };
    },
    []
  );

  const handleOpenChest = useCallback(
    (chestType: TreasureChestType): ChestOpenOutcome => {
      const isSandbox = isAdminSandboxActiveRef.current;
      const outcome = openTreasureChest(
        effectiveProgressionRef.current,
        effectiveGoldWalletRef.current,
        chestType,
        { isAdminTest: isSandbox ? false : adminTestActiveRef.current }
      );
      if (outcome.ok) {
        commitEffectiveProgressionUpdate(outcome.nextState);
        commitGoldWalletUpdate(outcome.nextWallet);
      }
      return outcome;
    },
    [commitEffectiveProgressionUpdate, commitGoldWalletUpdate]
  );

  const bulkChestOpenInFlightRef = useRef(false);
  const handleOpenAllChests = useCallback(
    (chestType?: TreasureChestType): BulkChestOpenOutcome => {
      if (bulkChestOpenInFlightRef.current) {
        return {
          ok: false,
          error: 'Sandıklar zaten açılıyor.',
          chestType: chestType ?? 'all',
          openedCount: 0,
          openedByType: { normal: 0, gold: 0, special: 0 },
          totalGoldAwarded: 0,
          itemsAwarded: [],
          collectionCrestsAwarded: [],
          outcomes: [],
          headline: 'Sandıklar Açılıyor',
          subtext: 'Lütfen mevcut açılışın tamamlanmasını bekle.',
          nextState: effectiveProgressionRef.current,
          nextWallet: effectiveGoldWalletRef.current,
        };
      }
      bulkChestOpenInFlightRef.current = true;
      try {
        const isSandbox = isAdminSandboxActiveRef.current;
        const outcome = openAllTreasureChests(
          effectiveProgressionRef.current,
          effectiveGoldWalletRef.current,
          {
            chestType,
            isAdminTest: isSandbox ? false : adminTestActiveRef.current,
          }
        );
        if (outcome.ok) {
          commitEffectiveProgressionUpdate(outcome.nextState);
          commitGoldWalletUpdate(outcome.nextWallet);
          triggerHapticFeedback(playerSettingsRef.current, [18, 28, 22]);
        }
        return outcome;
      } finally {
        bulkChestOpenInFlightRef.current = false;
      }
    },
    [commitEffectiveProgressionUpdate, commitGoldWalletUpdate]
  );

  // Shop Chest opening bridge: preserves existing normal/gold/special chest odds & adds rare_item/weekly_special
  const handleOpenShopChest = useCallback(
    (chestType: AnyShopChestType): ShopActionOutcome => {
      if (chestType === 'normal' || chestType === 'gold' || chestType === 'special') {
        const outcome = handleOpenChest(chestType);
        if (!outcome.ok) {
          return { ok: false, message: outcome.error || 'Sandık açılamadı.' };
        }
        swampAudio.unlock();
        swampAudio.playCollectGold();
        const itemsWon: { name: string; count: number }[] = [];
        if (outcome.itemAwarded) {
          itemsWon.push({
            name: outcome.itemAwarded.name,
            count: chestType === 'special' && outcome.rewardKind === 'ability' ? 2 : 1,
          });
        }
        const reveal: ShopChestRevealItem = {
          chestLabel:
            chestType === 'special'
              ? 'Özel Ödül Sandığı'
              : chestType === 'gold'
              ? 'Altın Sandık'
              : 'Normal Sandık',
          summary: outcome.subtext || outcome.headline,
          goldWon: outcome.goldAwarded,
          crystalsWon: 0,
          itemsWon,
        };
        return { ok: true, message: outcome.headline, reveal };
      }

      const isSandbox = isAdminSandboxActiveRef.current;
      const prem = openPremiumShopChest(
        effectiveCrystalWalletRef.current,
        effectiveGoldWalletRef.current,
        chestType as PremiumShopChestType,
        {
          isAdminTest: isSandbox ? false : adminTestActiveRef.current,
          timestampMs: trustedNowMsRef.current,
        }
      );
      if (!prem.ok) {
        return { ok: false, message: prem.error || 'Sandık açılamadı.' };
      }
      commitCrystalWalletUpdate(prem.nextCrystalWallet);
      commitGoldWalletUpdate(prem.nextGoldWallet);
      swampAudio.unlock();
      swampAudio.playCollectGold();
      const reveal: ShopChestRevealItem = {
        chestLabel:
          chestType === 'weekly_special' ? 'Haftalık Özel Sandık' : 'Nadir Eşya Sandığı',
        summary: prem.subtext,
        goldWon: prem.goldAwarded,
        crystalsWon: 0,
        itemsWon: prem.awardedAbilities.map((a) => ({
          name: ABILITY_DEFINITIONS[a.abilityId].name,
          count: a.count,
        })),
      };
      return { ok: true, message: prem.headline, reveal };
    },
    [commitCrystalWalletUpdate, commitGoldWalletUpdate, handleOpenChest]
  );

  // Per-chest-type "Tümünü Aç": opens ONLY the selected chest type independently using untouched drop tables
  const handleOpenAllShopChestsOfType = useCallback(
    (chestType: AnyShopChestType): ShopActionOutcome => {
      if (bulkChestOpenInFlightRef.current) {
        return { ok: false, message: 'Sandıklar zaten açılıyor.' };
      }
      const isSandbox = isAdminSandboxActiveRef.current;
      if (adminTestActiveRef.current && !isSandbox) {
        return { ok: false, message: 'Admin Test Modunda toplu sandık açılamaz.' };
      }

      bulkChestOpenInFlightRef.current = true;
      try {
        if (chestType === 'normal' || chestType === 'gold' || chestType === 'special') {
          const stdRes = openAllTreasureChests(
            effectiveProgressionRef.current,
            effectiveGoldWalletRef.current,
            {
              chestType,
              isAdminTest: false,
            }
          );
          if (!stdRes.ok) {
            return { ok: false, message: stdRes.error || 'Sandıklar açılamadı.' };
          }
          commitEffectiveProgressionUpdate(stdRes.nextState);
          commitGoldWalletUpdate(stdRes.nextWallet);
          swampAudio.unlock();
          swampAudio.playCollectGold();
          triggerHapticFeedback(playerSettingsRef.current, [18, 28, 22]);

          const typeLabel =
            chestType === 'special'
              ? 'Özel Ödül Sandığı'
              : chestType === 'gold'
              ? 'Altın Sandık'
              : 'Normal Sandık';
          const reveal: ShopChestRevealItem = {
            chestLabel: `${stdRes.openedCount} ${typeLabel}`,
            summary: stdRes.subtext || stdRes.headline,
            goldWon: stdRes.totalGoldAwarded,
            crystalsWon: 0,
            itemsWon: stdRes.itemsAwarded.map((it) => ({
              name: it.item.name,
              count: it.count,
            })),
          };
          return {
            ok: true,
            message: `${stdRes.openedCount} ${typeLabel} açıldı!`,
            reveal,
          };
        }

        const premBulk = openAllPremiumShopChestsOfType(
          effectiveCrystalWalletRef.current,
          effectiveGoldWalletRef.current,
          chestType as PremiumShopChestType,
          {
            isAdminTest: false,
            timestampMs: trustedNowMsRef.current,
          }
        );
        if (!premBulk.ok) {
          return { ok: false, message: premBulk.error || 'Sandıklar açılamadı.' };
        }
        commitCrystalWalletUpdate(premBulk.nextCrystalWallet);
        commitGoldWalletUpdate(premBulk.nextGoldWallet);
        swampAudio.unlock();
        swampAudio.playCollectGold();
        triggerHapticFeedback(playerSettingsRef.current, [18, 28, 22]);

        const premLabel =
          chestType === 'weekly_special' ? 'Haftalık Özel Sandık' : 'Nadir Eşya Sandığı';
        const reveal: ShopChestRevealItem = {
          chestLabel: `${premBulk.openedCount} ${premLabel}`,
          summary: premBulk.subtext,
          goldWon: premBulk.totalGoldAwarded,
          crystalsWon: 0,
          itemsWon: premBulk.abilitiesAwarded.map((a) => ({
            name: ABILITY_DEFINITIONS[a.abilityId].name,
            count: a.count,
          })),
        };
        return {
          ok: true,
          message: `${premBulk.openedCount} ${premLabel} açıldı!`,
          reveal,
        };
      } finally {
        bulkChestOpenInFlightRef.current = false;
      }
    },
    [commitCrystalWalletUpdate, commitEffectiveProgressionUpdate, commitGoldWalletUpdate]
  );

  const handleOpenAllShopChests = useCallback((): ShopActionOutcome => {
    if (bulkChestOpenInFlightRef.current) {
      return { ok: false, message: 'Sandıklar zaten açılıyor.' };
    }
    const ownedStd =
      (effectiveProgressionRef.current.chests.normal ?? 0) +
      (effectiveProgressionRef.current.chests.gold ?? 0) +
      (effectiveProgressionRef.current.chests.special ?? 0);
    const ownedPrem =
      (effectiveCrystalWalletRef.current.premiumChests.rare_item ?? 0) +
      (effectiveCrystalWalletRef.current.premiumChests.weekly_special ?? 0);
    if (ownedStd + ownedPrem <= 0) {
      return { ok: false, message: 'Açılacak sandığın yok.' };
    }
    const isSandbox = isAdminSandboxActiveRef.current;
    if (adminTestActiveRef.current && !isSandbox) {
      return { ok: false, message: 'Admin Test Modunda toplu sandık açılamaz.' };
    }

    bulkChestOpenInFlightRef.current = true;
    try {
      let totalOpened = 0;
      let totalGold = 0;
      const itemCounts = new Map<string, number>();

      if (ownedStd > 0) {
        const stdRes = openAllTreasureChests(
          effectiveProgressionRef.current,
          effectiveGoldWalletRef.current,
          {
            isAdminTest: false,
          }
        );
        if (stdRes.ok) {
          commitEffectiveProgressionUpdate(stdRes.nextState);
          commitGoldWalletUpdate(stdRes.nextWallet);
          totalOpened += stdRes.openedCount;
          totalGold += stdRes.totalGoldAwarded;
          for (const item of stdRes.itemsAwarded) {
            itemCounts.set(item.item.name, (itemCounts.get(item.item.name) ?? 0) + item.count);
          }
        }
      }

      let curCrystal = effectiveCrystalWalletRef.current;
      let curGold = effectiveGoldWalletRef.current;
      const premTypes: readonly PremiumShopChestType[] = ['rare_item', 'weekly_special'];
      for (const pType of premTypes) {
        let safety = curCrystal.premiumChests[pType] ?? 0;
        while (safety > 0) {
          safety -= 1;
          const res = openPremiumShopChest(curCrystal, curGold, pType, {
            isAdminTest: false,
            timestampMs: trustedNowMsRef.current + totalOpened,
          });
          if (!res.ok) break;
          curCrystal = res.nextCrystalWallet;
          curGold = res.nextGoldWallet;
          totalOpened += 1;
          totalGold += res.goldAwarded;
          for (const ab of res.awardedAbilities) {
            const label = ABILITY_DEFINITIONS[ab.abilityId].name;
            itemCounts.set(label, (itemCounts.get(label) ?? 0) + ab.count);
          }
        }
      }
      if (curCrystal !== effectiveCrystalWalletRef.current) {
        commitCrystalWalletUpdate(curCrystal);
      }
      if (curGold !== effectiveGoldWalletRef.current) {
        commitGoldWalletUpdate(curGold);
      }

      if (totalOpened <= 0) {
        return { ok: false, message: 'Açılacak sandık bulunamadı.' };
      }

      swampAudio.unlock();
      swampAudio.playCollectGold();
      triggerHapticFeedback(playerSettingsRef.current, [18, 28, 22]);

      const itemsWon = Array.from(itemCounts.entries()).map(([name, count]) => ({ name, count }));
      const reveal: ShopChestRevealItem = {
        chestLabel: `${totalOpened} Sandık Birden Açıldı!`,
        summary: `Toplam ${totalOpened} sandıktan tüm ödüllerin cüzdan ve envanterine eklendi.`,
        goldWon: totalGold,
        crystalsWon: 0,
        itemsWon,
      };
      return {
        ok: true,
        message: `${totalOpened} sandık başarıyla açıldı!`,
        reveal,
      };
    } finally {
      bulkChestOpenInFlightRef.current = false;
    }
  }, [commitCrystalWalletUpdate, commitEffectiveProgressionUpdate, commitGoldWalletUpdate]);

  const progressionBadges = useMemo(
    () => countClaimableProgressionBadges(effectiveProgression, selectedDifficulty),
    [effectiveProgression, selectedDifficulty]
  );

  const homeDockBadges = useMemo(
    () =>
      computeHomeDockBadges({
        progression: effectiveProgression,
        selectedDifficulty,
        crystalWallet: effectiveCrystalWallet,
        trustedNowMs,
      }),
    [effectiveProgression, selectedDifficulty, effectiveCrystalWallet, trustedNowMs]
  );

  // Keyboard shortcuts wired to live game state transitions (disabled while intro, modals, or inputs are active)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (introPlaying || activeDifficultyIntro) return;
      if (e.repeat) return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

      // Authorized administrator shortcut (Ctrl+Shift+A) — strictly gated by server authorization
      if (canAccessAdmin && e.ctrlKey && e.shiftKey && (e.key === 'A' || e.key === 'a')) {
        e.preventDefault();
        if (adminPanelOpen) {
          handleCloseAdminPanel();
        } else if (
          !leaderboardOpen &&
          !profileOpen &&
          !goldOptionsOpen &&
          !shopOpen &&
          !progressionOpen &&
          !dailyLoginOpen &&
          !settingsOpen &&
          !tutorialGuideOpen &&
          !parentalGate.open
        ) {
          handleOpenAdminPanel();
        }
        return;
      }

      if (
        leaderboardOpen ||
        profileOpen ||
        goldOptionsOpen ||
        shopOpen ||
        progressionOpen ||
        dailyLoginOpen ||
        settingsOpen ||
        tutorialGuideOpen ||
        parentalGate.open ||
        adminPanelOpen ||
        worldMapOpen ||
        Boolean(startConfirmState) ||
        Boolean(levelCompleteData) ||
        Boolean(levelCompleteCelebration) ||
        Boolean(activeLevelGiftModal) ||
        Boolean(activeInGameGhostIntro)
      ) {
        return;
      }

      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        handleToggleMute();
        return;
      }

      if (hud.phase === 'title') {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleStart();
        }
        return;
      }

      if (hud.phase === 'playing') {
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
          e.preventDefault();
          handlePause();
        } else if (e.key === 'r' || e.key === 'R') {
          e.preventDefault();
          handleRestart();
        }
        return;
      }

      if (hud.phase === 'paused') {
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
          e.preventDefault();
          handleResume();
        } else if (e.key === 'r' || e.key === 'R') {
          e.preventDefault();
          handleRestart();
        }
        return;
      }

      if (hud.phase === 'gameover') {
        if (e.key === 'r' || e.key === 'R') {
          e.preventDefault();
          handleRestart();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    hud.phase,
    canAccessAdmin,
    leaderboardOpen,
    profileOpen,
    goldOptionsOpen,
    shopOpen,
    progressionOpen,
    dailyLoginOpen,
    settingsOpen,
    tutorialGuideOpen,
    parentalGate.open,
    adminPanelOpen,
    worldMapOpen,
    startConfirmState,
    introPlaying,
    activeDifficultyIntro,
    levelCompleteData,
    levelCompleteCelebration,
    activeLevelGiftModal,
    activeInGameGhostIntro,
    handleOpenAdminPanel,
    handleCloseAdminPanel,
    handlePause,
    handleRestart,
    handleResume,
    handleStart,
    handleToggleMute,
  ]);

  const activeEquippedEffectId =
    effectiveGoldWallet.equippedEffectId && isEffectId(effectiveGoldWallet.equippedEffectId)
      ? effectiveGoldWallet.equippedEffectId
      : null;

  const equippedHelperLevel = effectiveGoldWallet.equippedHelperId
    ? effectiveGoldWallet.helperLevels[effectiveGoldWallet.equippedHelperId] ?? 1
    : 0;
  const phoenixQuotaExhausted = isAdminSandboxActive
    ? false
    : isPhoenixQuotaExhausted(phoenixDailyQuota);
  const phoenixQuotaRemainingSec = isAdminSandboxActive
    ? PHOENIX_DAILY_QUOTA_SECONDS
    : getPhoenixQuotaRemainingSeconds(phoenixDailyQuota);
  const activeHelperConfig = useMemo(
    () => ({
      helperId: effectiveGoldWallet.equippedHelperId,
      level: equippedHelperLevel,
      enabled: helperEnabled,
      phoenixQuotaExhausted,
      phoenixQuotaRemainingSec,
    }),
    [
      effectiveGoldWallet.equippedHelperId,
      equippedHelperLevel,
      helperEnabled,
      phoenixQuotaExhausted,
      phoenixQuotaRemainingSec,
    ]
  );

  // Strictly block Main Menu, HUD, and SwampCanvas engine mount while first-launch cinematic plays
  if (introPlaying) {
    return (
      <main
        data-testid="intro-cinematic-stage"
        className="relative w-screen h-dvh overflow-hidden bg-black"
      >
        <OpeningCinematicPlayer
          muted={muted}
          musicVolume={playerSettings.musicVolume}
          sfxVolume={playerSettings.sfxVolume}
          onComplete={handleIntroComplete}
        />
      </main>
    );
  }

  // Strictly block Main Menu, World Map, and SwampCanvas while per-difficulty first-entry intro plays
  if (activeDifficultyIntro) {
    return (
      <main
        data-testid="difficulty-intro-stage"
        data-difficulty={activeDifficultyIntro}
        className="relative w-screen h-dvh overflow-hidden bg-black"
      >
        <DifficultyIntroPlayer
          difficulty={activeDifficultyIntro}
          muted={muted}
          musicVolume={playerSettings.musicVolume}
          sfxVolume={playerSettings.sfxVolume}
          onComplete={handleDifficultyIntroComplete}
          onDiagnosticError={handleDifficultyIntroDiagnosticError}
        />
      </main>
    );
  }

  return (
    <main className="relative w-screen h-dvh overflow-hidden bg-black">
      <SwampCanvas
        ref={canvasHandleRef}
        initialBestScore={initialBestScore}
        initialDifficulty={selectedDifficulty}
        autostart={autostart}
        initialLevel={initialLevel}
        permanentMaxLives={permanentMaxLives}
        activeHelper={activeHelperConfig}
        equippedEffectId={activeEquippedEffectId}
        effectsEnabled={
          VISUAL_EFFECT_INTENSITY_META[playerSettings.visualEffectIntensity].enabled
        }
        effectIntensity={playerSettings.visualEffectIntensity}
        performanceMode={playerSettings.performanceMode}
        vibrationEnabled={playerSettings.vibrationEnabled}
        onHudChange={setHud}
        onBestScoreChange={handleBestScoreChange}
        onRunFinished={handleRunFinished}
        onLevelCompleted={handleLevelCompleted}
        onGameplayEvent={handleGameplayEvent}
        pendingItemIntroLevel={pendingItemIntroLevel}
        onItemIntroReady={handleItemIntroReady}
        onManualAbilityApplied={handleManualAbilityApplied}
        onManualAbilityRejected={handleManualAbilityRejected}
      />
      <GameHud
        hud={hud}
        muted={muted}
        effectsEnabled={
          VISUAL_EFFECT_INTENSITY_META[playerSettings.visualEffectIntensity].enabled
        }
        lowPerformanceMode={isEcoPerformanceMode}
        showHelperCompanion={playerSettings.showHelperCompanion}
        activeSmartTutorial={activeSmartTutorial}
        selectedDifficulty={selectedDifficulty}
        titleSelectedDifficulty={titleSelectedDifficulty}
        difficultySelectionWarning={titleSelectionWarning}
        profile={
          isAdminSandboxActive
            ? { ...profile, totalCoins: effectiveGoldWallet.balance }
            : profile
        }
        isSignedIn={Boolean(authUser)}
        isOnline={isOnline}
        pendingCount={pendingCount}
        submitFeedback={submitFeedback}
        summaryCommitted={summaryCommitted}
        rewardedAdAvailable={rewardedAdAvailable}
        reviveBusy={reviveBusy}
        reviveNotice={reviveNotice}
        goldOptionsOpen={goldOptionsOpen}
        shopOpen={shopOpen}
        progressionOpen={progressionOpen}
        progressionBadgeCount={homeDockBadges.quests}
        ownedChestCount={homeDockBadges.chests}
        dealsBadgeCount={homeDockBadges.deals}
        shopBadgeCount={homeDockBadges.shop}
        playerLevel={playerAccountLevel}
        profileAvatar={effectiveProfileAvatar}
        dailyLoginOpen={dailyLoginOpen}
        dailyLoginAvailable={dailyLoginStatus.canClaimToday}
        settingsOpen={settingsOpen}
        tutorialGuideOpen={tutorialGuideOpen}
        parentalGateOpen={parentalGate.open}
        levelCompleteOpen={Boolean(levelCompleteData)}
        levelCompleteCelebrating={Boolean(levelCompleteCelebration)}
        levelGiftModalOpen={Boolean(activeLevelGiftModal)}
        ghostIntroNoticeOpen={Boolean(activeInGameGhostIntro)}
        startConfirmOpen={Boolean(startConfirmState)}
        worldMapOpen={worldMapOpen}
        canAccessAdmin={canAccessAdmin}
        abilityCharges={effectiveGoldWallet.abilityCharges}
        abilityNotice={abilityNotice}
        guidedAbilityId={guidedAbility?.abilityId ?? null}
        guidedAbilityPrompt={guidedAbility?.guidedPrompt ?? null}
        onActivateAbility={handleActivateAbility}
        onSelectDifficulty={handleSelectDifficulty}
        onOpenLeaderboard={handleOpenLeaderboard}
        onOpenAvatarCollection={() =>
          handleOpenProgression('collection', {
            avatarPickerMode: true,
            singleSectionMode: 'collection',
          })
        }
        onOpenProfile={() =>
          handleOpenProgression('collection', {
            avatarPickerMode: true,
            singleSectionMode: 'collection',
          })
        }
        onOpenGoldOptions={handleOpenGoldOptions}
        crystalBalance={effectiveCrystalWallet.balance}
        onOpenHomeGoldPackages={() => {
          if (isAdminSandboxActive) {
            handleOpenShop('crystals', { singleTabOnly: false });
            return;
          }
          handleOpenParentalGate(
            'real_money_store',
            'Google Play Altın & Kristal Paketleri',
            'Sabit ve şeffaf içerikli altın ve kristal paketleri yalnızca Android Google Play sürümünde satın alınabilir.',
            undefined,
            { initialSection: 'gold' }
          );
        }}
        onOpenHomeCrystalPackages={() => {
          if (isAdminSandboxActive) {
            handleOpenShop('crystals', { singleTabOnly: false });
            return;
          }
          handleOpenParentalGate(
            'real_money_store',
            'Google Play Altın & Kristal Paketleri',
            'Sabit ve şeffaf içerikli altın ve kristal paketleri yalnızca Android Google Play sürümünde satın alınabilir.',
            undefined,
            { initialSection: 'crystal' }
          );
        }}
        onOpenShop={() => handleOpenShop('special_offers', { singleTabOnly: false })}
        onOpenDeals={() => handleOpenShop('daily_deals', { singleTabOnly: true })}
        onOpenProgression={() => handleOpenProgression('collection', { singleSectionMode: null })}
        onOpenQuests={() => handleOpenProgression('quests', { singleSectionMode: 'quests' })}
        onOpenChests={() => handleOpenProgression('chests', { singleSectionMode: 'chests' })}
        onOpenDailyLogin={handleOpenDailyLogin}
        onOpenSettings={handleOpenSettings}
        onOpenTutorialGuide={handleOpenTutorialGuide}
        onOpenAdminPanel={handleOpenAdminPanel}
        onSignIn={handleSignIn}
        onRetryPending={handleFlushPending}
        onReviveWithAd={handleReviveWithAd}
        onReviveWithExtraLife={handleReviveWithExtraLife}
        onStart={handleStart}
        onRestart={handleRestart}
        onPause={handlePause}
        onResume={handleResume}
        onReturnToMap={handleReturnToMapFromPause}
        onReturnToTitle={handleReturnToTitle}
        onToggleMute={handleToggleMute}
        onToggleEffectsEnabled={handleToggleEffectsEnabled}
        onDismissNewGhostUnlock={handleDismissNewGhostUnlock}
        onDismissSmartTutorial={() => setActiveSmartTutorial(null)}
        ownedHelperIds={ownedHelperIds}
        helperLevels={effectiveGoldWallet.helperLevels}
        dragonEvolutionLevel={dragonEvolutionLevel || 1}
        onToggleHelperEnabled={handleToggleHelperEnabled}
        onSelectActiveHelper={handleSelectActiveHelper}
      />
      {crystalToast && (
        <div
          key={crystalToast.id}
          data-testid="crystal-earn-toast"
          role="status"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-[65] pointer-events-none px-3.5 py-2 rounded-2xl border border-[#34D399]/70 bg-[#072620]/95 shadow-[0_10px_30px_rgba(16,185,129,0.35)] flex items-center gap-2 text-[#ECFDF5]"
        >
          <SwampCrystalIcon className="w-5 h-5 shrink-0" />
          <div className="leading-tight">
            <div className="text-xs font-extrabold text-[#6EE7B7]">
              +{crystalToast.amount} Bataklık Kristali!
            </div>
            <div className="text-[10px] font-semibold text-[#C5E8DD]">{crystalToast.label}</div>
          </div>
        </div>
      )}
      {levelCompleteCelebration && !levelCompleteData && (
        <LevelCompleteCelebration
          key={levelCompleteCelebration.completionId}
          level={levelCompleteCelebration.level}
          starsEarned={levelCompleteCelebration.starsEarned}
          isBoss={levelCompleteCelebration.isBoss}
        />
      )}
      {activeLevelGiftModal && !levelCompleteCelebration && !levelCompleteData && (
        <LevelItemGiftModal
          gift={activeLevelGiftModal}
          currentStock={goldWallet.abilityCharges[activeLevelGiftModal.abilityId] ?? 0}
          onAutoContinue={handleAutoContinueLevelGift}
          onUse={handleUseLevelGift}
          onSkip={handleSkipLevelGift}
        />
      )}
      {activeInGameGhostIntro &&
        !startConfirmState &&
        !levelCompleteCelebration &&
        !levelCompleteData &&
        !activeLevelGiftModal && (
          <InGameGhostIntroNotice
            entry={activeInGameGhostIntro}
            onDismiss={handleDismissInGameGhostIntro}
          />
        )}
      <InteractiveTutorialOverlay
        step={activeOnboardingTutorialStep}
        resumePromptVisible={showTutorialResumePrompt}
        onResumeTutorial={handleResumeOnboardingTutorial}
        onAcknowledgeStep={handleAcknowledgeOnboardingStep}
        onSkipTutorial={handleSkipOnboardingTutorial}
      />
      {startConfirmState && (
        <StartConfirmModal
          open={true}
          level={startConfirmState.level}
          difficulty={startConfirmState.difficulty}
          ghostIntro={activeStartConfirmGhostIntro}
          onContinue={handleConfirmStartContinue}
          onReturnHome={handleConfirmStartReturnHome}
          onOpenMap={handleConfirmStartOpenMap}
          onSkipGhostIntro={handleSkipStartConfirmGhostIntro}
          onClose={handleConfirmStartReturnHome}
        />
      )}
      {levelCompleteData && (
        <LevelCompleteModal
          data={levelCompleteData}
          abilityCharges={effectiveGoldWallet.abilityCharges}
          onReplay={handleReplayCompletedLevel}
          onContinue={handleContinueAfterLevelComplete}
          onReturnToMap={handleReturnToMapFromLevelComplete}
          onReturnToHome={handleReturnToHomeFromLevelComplete}
        />
      )}
      {worldMapOpen && (
        <WorldMapView
          key={worldMapAdminPreview || isAdminSandboxActive ? 'admin-preview' : selectedDifficulty}
          progress={
            worldMapAdminPreview || isAdminSandboxActive
              ? createAdminPreviewMapProgress(activeMapProgress)
              : activeMapProgress
          }
          playedLevels={worldMapAdminPreview || isAdminSandboxActive ? [] : activePlayedLevels}
          initialZoneId={worldMapZone}
          initialFocusLevel={worldMapFocusLevel}
          difficulty={selectedDifficulty}
          isAdminPreview={worldMapAdminPreview || isAdminSandboxActive}
          showMap1CompletionCeremony={map1CeremonyOpen}
          map1RewardPoints={map1CeremonyReward}
          onDismissCeremony={() => setMap1CeremonyOpen(false)}
          onStartLevel={handleStartLevelFromMap}
          onOpenProgression={() => handleOpenProgression('collection')}
          progressionBadgeCount={progressionBadges.total}
          dailyLoginAvailable={dailyLoginStatus.canClaimToday}
          onOpenDailyLogin={handleOpenDailyLogin}
          onOpenSettings={handleOpenSettings}
          isPhoenixOwned={phoenixOwned}
          phoenixDisplayPrice={phoenixStoreProduct.displayPrice}
          onOpenPhoenixOffer={handleOpenPhoenixOffer}
          isDragonOwned={dragonOwned}
          dragonEvolutionLevel={dragonEvolutionLevel || 1}
          dragonDisplayPrice={dragonStoreCatalog.starterPack.displayPrice}
          onOpenDragonInfo={() => {
            setDragonIntroModalOpen(false);
            setWorldMapDragonDetailOpen(true);
          }}
          onActiveZoneChange={setWorldMapActiveZone}
          onBackToTitle={() => {
            setDragonIntroModalOpen(false);
            setWorldMapDragonDetailOpen(false);
            handleCloseWorldMap();
          }}
        />
      )}
      <PhoenixOfferModal
        open={phoenixOfferOpen}
        onClose={() => setPhoenixOfferOpen(false)}
        phoenixStoreProduct={phoenixStoreProduct}
        isAndroidPlayRuntime={isAndroidGooglePlay}
        serverVerificationConfigured={Boolean(googlePlayServerStatus?.verificationConfigured)}
        billingBusy={googlePlayBillingBusy}
        adminSandboxFreeBuy={isAdminSandboxActive}
        statusMessage={phoenixOfferStatus}
        onPurchase={() => {
          void handlePurchasePhoenixGhost();
        }}
        onRestorePurchases={() => {
          void handleRestorePhoenixPurchases();
        }}
        onEquipPhoenix={() => {
          handleSelectActiveHelper(PHOENIX_HELPER_ID);
          setPhoenixOfferStatus({
            tone: 'success',
            text: 'Efsanevi Anka Hayaleti aktif yardımcı olarak seçildi!',
          });
        }}
        isPhoenixEquipped={effectiveGoldWallet.equippedHelperId === PHOENIX_HELPER_ID}
      />
      <DragonOfferModal
        open={dragonIntroModalOpen}
        displayPrice={dragonStoreCatalog.starterPack.displayPrice}
        level5UpgradePrice={
          dragonStoreCatalog.nextSingleUpgrade?.toLevel === 5
            ? dragonStoreCatalog.nextSingleUpgrade.displayPrice
            : undefined
        }
        fullEvolutionLevel5Price={dragonStoreCatalog.fullEvolutionPack?.displayPrice}
        mapZoneTitle={getMapZoneById(worldMapActiveZone).title}
        onOpenDragonDetails={() => {
          setDragonIntroModalOpen(false);
          setWorldMapDragonDetailOpen(true);
        }}
        onClose={() => setDragonIntroModalOpen(false)}
      />
      <HelperEvolutionDetailModal
        open={worldMapDragonDetailOpen}
        helperId={DRAGON_HELPER_ID}
        owned={dragonOwned}
        equipped={effectiveGoldWallet.equippedHelperId === DRAGON_HELPER_ID}
        currentLevel={dragonOwned ? dragonEvolutionLevel || 1 : 0}
        goldBalance={effectiveGoldWallet.balance}
        crystalBalance={effectiveCrystalWallet.balance}
        purchaseLock={null}
        dragonCatalog={dragonStoreCatalog}
        billingBusyProductId={billingBusyProductId}
        adminSandboxFreeBuy={isAdminSandboxActive}
        onToggleEquipHelper={(helperId) => {
          handleShopToggleEquip(helperId);
        }}
        onBuyDragonStarter={() => {
          void handlePurchaseDragonStarterPack();
        }}
        onBuyDragonSingleUpgrade={(offer) => {
          void handlePurchaseDragonSingleUpgrade(offer);
        }}
        onBuyDragonFullEvolution={(offer) => {
          void handlePurchaseDragonFullEvolution(offer);
        }}
        onClose={() => setWorldMapDragonDetailOpen(false)}
      />
      <GhostShopModal
        open={shopOpen}
        goldWallet={effectiveGoldWallet}
        displayGold={effectiveGoldWallet.balance}
        crystalWallet={effectiveCrystalWallet}
        permanentExtraLife={effectivePermanentExtraLife}
        progression={effectiveProgression}
        trustedNowMs={trustedNowMs}
        selectedDifficulty={selectedDifficulty}
        initialTab={shopInitialTab}
        singleTabOnly={shopSingleTabOnly}
        effectsEnabled={
          VISUAL_EFFECT_INTENSITY_META[playerSettings.visualEffectIntensity].enabled
        }
        isAdminTest={adminTestActiveRef.current}
        adminSandboxFreeBuy={isAdminSandboxActive}
        pausedFromGameplay={wasPlayingBeforeShopRef.current}
        isAndroidPlayRuntime={isAndroidGooglePlay}
        billingStatus={googlePlayServerStatus}
        billingBusyProductId={billingBusyProductId}
        billingRestoring={googlePlayBillingBusy && billingBusyProductId === null}
        crystalStoreProducts={crystalStoreProducts}
        goldStoreProducts={googlePlayProducts}
        extraLifeStoreProduct={extraLifeStoreProduct}
        phoenixStoreProduct={phoenixStoreProduct}
        phoenixQuotaRemainingSec={phoenixQuotaRemainingSec}
        phoenixQuotaExhausted={phoenixQuotaExhausted}
        dragonStoreCatalog={dragonStoreCatalog}
        playerMaxLevel={activeDifficultyMaxLevel}
        unlockedDifficulties={unlockedDifficulties}
        helperEnabled={helperEnabled}
        onOpenPhoenixOffer={handleOpenPhoenixOffer}
        onToggleHelperEnabled={handleToggleHelperEnabled}
        onSelectActiveHelper={handleSelectActiveHelper}
        onPurchaseCatalogHelper={handlePurchaseCatalogHelper}
        onUpgradeCatalogHelper={handleUpgradeCatalogHelper}
        onPurchaseDailyMixedDeal={handlePurchaseDailyMixedDeal}
        onRequireParentalGate={(title, description, onVerified) =>
          handleOpenParentalGate('verify_action', title, description, onVerified)
        }
        onPurchaseItem={handleShopPurchase}
        onPurchaseMagicItemPack={handlePurchaseMagicItemPack}
        onPurchaseChest={handlePurchaseShopChest}
        onOpenChest={handleOpenShopChest}
        onOpenAllChestsOfType={handleOpenAllShopChestsOfType}
        onOpenAllChests={handleOpenAllShopChests}
        onClaimDailyFreeGift={handleClaimDailyFreeGift}
        onPurchaseDailyDiscount={handlePurchaseDailyDiscount}
        onPurchaseDailyCrystalDeal={handlePurchaseDailyCrystalDeal}
        onPurchaseSpecialOffer={handlePurchaseSpecialOffer}
        onClaimWeeklyCrystalQuest={handleClaimWeeklyCrystalQuest}
        onPurchaseGooglePlayCrystalPack={handlePurchaseGooglePlayCrystalPack}
        onPurchaseGooglePlayGoldPack={handlePurchaseGooglePlayGoldPack}
        onPurchasePermanentExtraLife={handlePurchasePermanentExtraLife}
        onPurchaseDragonStarterPack={handlePurchaseDragonStarterPack}
        onPurchaseDragonSingleUpgrade={handlePurchaseDragonSingleUpgrade}
        onPurchaseDragonFullEvolution={handlePurchaseDragonFullEvolution}
        onRestoreGooglePlayPurchases={() => handleRestoreGooglePlayPurchases(false)}
        onUpgradeHelper={handleShopUpgradeHelper}
        onToggleEquipItem={handleShopToggleEquip}
        onToggleEffectsEnabled={handleToggleEffectsEnabled}
        onClose={handleCloseShop}
      />
      <ProgressionHubModal
        open={progressionOpen}
        initialTab={progressionInitialTab}
        singleSectionMode={progressionSingleSection}
        progression={effectiveProgression}
        goldBalance={effectiveGoldWallet.balance}
        selectedDifficulty={selectedDifficulty}
        isAdminTest={adminTestActiveRef.current}
        adminSandboxFreeBuy={isAdminSandboxActive}
        crystalWallet={effectiveCrystalWallet}
        onClaimDailyQuest={handleClaimDailyQuest}
        onClaimAllDailyQuests={handleClaimAllDailyQuests}
        onClaimAchievement={handleClaimAchievement}
        onClaimAllAchievements={handleClaimAllAchievements}
        onClaimMilestone={handleClaimMilestone}
        onOpenChest={handleOpenChest}
        onOpenAllChests={handleOpenAllChests}
        onOpenPremiumChest={handleOpenShopChest}
        onOpenAllPremiumChestsOfType={handleOpenAllShopChestsOfType}
        selectedProfileAvatarId={selectedProfileAvatarId}
        ownedHelperIds={ownedHelperIds}
        helperLevels={effectiveGoldWallet.helperLevels}
        dragonEvolutionLevel={dragonEvolutionLevel || 1}
        avatarSelectionMode={progressionAvatarPickerMode}
        onSelectProfileAvatar={handleSelectProfileAvatar}
        onChestScreenAudioChange={handleChestScreenAudioChange}
        playerProfile={profile}
        playerLevel={playerAccountLevel}
        isSignedIn={Boolean(authUser)}
        pendingScoreCount={pendingCount}
        canAccessAdmin={canAccessAdmin}
        adminPasscodeConfigured={adminPasscodeConfigured}
        onSaveUsername={handleSaveUsername}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onFlushPendingScores={handleFlushPending}
        onOpenAdminPanel={handleOpenAdminPanel}
        onVerifyAdminPasscode={handleVerifyAdminPasscode}
        onClose={handleCloseProgression}
      />
      <DailyLoginModal
        open={dailyLoginOpen}
        goldWallet={effectiveGoldWallet}
        todayDateKey={effectiveDailyDateKey}
        isAdminTest={adminTestActiveRef.current}
        onClaimDailyLogin={handleClaimDailyLogin}
        onClose={handleCloseDailyLogin}
      />
      <SettingsModal
        open={settingsOpen}
        settings={playerSettings}
        selectedDifficulty={selectedDifficulty}
        inActiveLevel={hud.phase === 'playing' || hud.phase === 'paused'}
        onSelectDifficulty={handleSelectDifficulty}
        isSignedIn={Boolean(authUser)}
        accountDisplayName={authUser?.displayName || profile.username}
        accountEmail={authUser?.email ?? null}
        onGoogleSignIn={handleSignIn}
        canAccessAdmin={canAccessAdmin}
        adminPasscodeConfigured={adminPasscodeConfigured}
        onOpenAdminPanel={handleOpenAdminPanel}
        onVerifyAdminPasscode={handleVerifyAdminPasscode}
        onUpdateSettings={handleUpdatePlayerSettings}
        onTestSfx={handleTestSfx}
        onResetGame={handleResetGame}
        onClose={handleCloseSettings}
      />
      <SmartTutorialGuideModal
        open={tutorialGuideOpen}
        seenIds={smartTutorial.seenIds}
        onResetFirstEncounterTips={handleResetSmartTutorialTips}
        onClose={handleCloseTutorialGuide}
      />
      <ParentalGateModal
        open={parentalGate.open}
        mode={parentalGate.mode}
        initialSection={parentalGate.initialSection}
        actionTitle={parentalGate.actionTitle}
        actionDescription={parentalGate.actionDescription}
        onVerified={parentalGate.onVerified}
        onClose={handleCloseParentalGate}
        isAndroidGooglePlay={isAndroidGooglePlay}
        isAdminTest={adminTestActiveRef.current}
        storeProducts={googlePlayProducts}
        crystalStoreProducts={crystalStoreProducts}
        serverBillingStatus={googlePlayServerStatus}
        purchaseRecords={googlePlayLedger.records}
        billingBusy={googlePlayBillingBusy}
        billingNotice={googlePlayBillingNotice}
        onPurchaseGooglePlayPack={handlePurchaseGooglePlayPack}
        onPurchaseGooglePlayCrystalPack={async (productId) => {
          await handlePurchaseGooglePlayCrystalPack(productId);
        }}
        onRestoreGooglePlayPurchases={async () => {
          await handleRestoreGooglePlayPurchases(false);
        }}
      />
      <GoldOptionsModal
        open={goldOptionsOpen}
        totalCoins={
          effectiveGoldWallet.balance +
          (hud.phase === 'playing' || hud.phase === 'paused'
            ? Math.max(0, hud.runCoins - creditedRunCoinsRef.current)
            : 0)
        }
        runCoins={hud.phase === 'playing' || hud.phase === 'paused' ? hud.runCoins : 0}
        pausedFromGameplay={wasPlayingBeforeGoldRef.current}
        rewardedAdAvailable={rewardedAdAvailable}
        adBusy={goldAdBusy}
        adNotice={goldAdNotice}
        dailyLoginStatus={dailyLoginStatus}
        onClaimDailyLogin={() => {
          handleClaimDailyLogin();
        }}
        onOpenDailyLoginCalendar={handleOpenDailyLogin}
        onOpenParentalStore={() => {
          setGoldOptionsOpen(false);
          if (isAdminSandboxActive) {
            handleOpenShop('crystals', { singleTabOnly: false });
            return;
          }
          handleOpenParentalGate(
            'real_money_store',
            'Google Play Altın Paketleri',
            'Sabit ve şeffaf içerikli altın paketleri yalnızca Android Google Play sürümünde satın alınabilir.'
          );
        }}
        onWatchAdForGold={handleWatchAdForGold}
        onClose={handleCloseGoldOptions}
      />
      <LeaderboardModal
        open={leaderboardOpen}
        initialDifficulty={leaderboardDiff}
        profile={profile}
        isSignedIn={Boolean(authUser)}
        onClose={() => setLeaderboardOpen(false)}
        onSignIn={handleSignIn}
      />
      <ProfileModal
        open={profileOpen}
        profile={profile}
        goldWallet={effectiveGoldWallet}
        mapProgressStore={mapProgressStore}
        progression={effectiveProgression}
        isSignedIn={Boolean(authUser)}
        pendingCount={pendingCount}
        canAccessAdmin={canAccessAdmin}
        adminPasscodeConfigured={adminPasscodeConfigured}
        onClose={() => setProfileOpen(false)}
        onOpenAdminPanel={handleOpenAdminPanel}
        onVerifyAdminPasscode={handleVerifyAdminPasscode}
        onSaveUsername={handleSaveUsername}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onFlushPending={handleFlushPending}
      />
      {canAccessAdmin && (
        <AdminTestPanel
          open={adminPanelOpen}
          hud={hud}
          selectedDifficulty={selectedDifficulty}
          profile={profile}
          isSignedIn={Boolean(authUser)}
          adminEmail={adminEmail}
          onLaunchLevel={handleLaunchAdminLevel}
          onSpawnGhost={handleSpawnAdminGhost}
          onSetAdminSpeedMultiplier={handleSetAdminSpeedMultiplier}
          onSetAdminBossHp={handleSetAdminBossHp}
          onTriggerAdminBossEscape={handleTriggerAdminBossEscape}
          onAddAdminExp={handleAddAdminExp}
          onSetAdminLevelExp={handleSetAdminLevelExp}
          onSetAdminComboStreak={handleSetAdminComboStreak}
          onSetAdminDifficulty={handleSetAdminDifficulty}
          onTriggerAdminIntro={handleTriggerAdminIntro}
          onForceAdminGhostEscape={handleForceAdminGhostEscape}
          onOpenAdminMapPreview={handleOpenAdminMapPreview}
          onAdminSetLives={handleAdminSetLives}
          onAdminSpawnLifeDrop={handleAdminSpawnLifeDrop}
          adminSandboxActive={isAdminSandboxActive}
          sandboxOwnedHelperIds={ownedHelperIds}
          sandboxEquippedHelperId={effectiveGoldWallet.equippedHelperId}
          sandboxHelperEnabled={helperEnabled}
          sandboxHelperLevels={effectiveGoldWallet.helperLevels}
          onToggleAdminSandbox={handleToggleAdminSandbox}
          onUnlockAllAdminContent={handleUnlockAllAdminContent}
          onAdminSelectHelper={handleAdminSelectHelper}
          onAdminSetHelperLevel={handleAdminSetHelperLevel}
          onAdminToggleHelperEnabled={handleAdminToggleHelperEnabled}
          onOpenAdminFreeShop={handleOpenAdminFreeShop}
          onClose={handleCloseAdminPanel}
        />
      )}
    </main>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SwampGhostApp />
    </ErrorBoundary>
  );
}
