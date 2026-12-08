import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AdminTestPanel } from './components/AdminTestPanel';
import { DailyLoginModal } from './components/DailyLoginModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameHud } from './components/GameHud';
import { GhostShopModal } from './components/GhostShopModal';
import { GoldOptionsModal, REWARDED_AD_GOLD_BONUS } from './components/GoldOptionsModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import {
  LevelCompleteModal,
  type LevelCompleteModalData,
} from './components/LevelCompleteModal';
import { DifficultyIntroPlayer } from './components/DifficultyIntroPlayer';
import { OpeningCinematicPlayer } from './components/OpeningCinematicPlayer';
import {
  ParentalGateModal,
  type ParentalGateMode,
} from './components/ParentalGateModal';
import { ProfileModal } from './components/ProfileModal';
import {
  ProgressionHubModal,
  type ProgressionHubTab,
} from './components/ProgressionHubModal';
import { SettingsModal } from './components/SettingsModal';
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
import { swampAudio } from './game/audio';
import {
  isEffectId,
  loadVisualSettings,
  saveVisualSettings,
  type VisualSettingsState,
} from './game/cosmetics';
import {
  type DifficultyId,
  getDifficultyMultiplier,
  getMaxEscapedGhosts,
  resolveDifficultyId,
} from './game/difficulty';
import {
  applyLevelCompletionGold,
  consumeAbilityCharge,
  createInitialGoldWallet,
  creditGoldToWallet,
  type EquipShopItemResult,
  formatLocalDateKey,
  getDailyLoginStatus,
  type GoldWalletState,
  type HelperUpgradeResult,
  loadGoldWallet,
  purchaseCatalogItem,
  type PurchaseResult,
  reconcileWalletWithExternalBalance,
  saveGoldWallet,
  toggleEquipShopItem,
  upgradeOwnedHelper,
} from './game/goldEconomy';
import { executeSafePlayerProgressReset } from './game/gameReset';
import {
  createHttpBillingServerClient,
  executeGooglePlayPurchaseFlow,
  getNativeGooglePlayBridge,
  GOOGLE_PLAY_PRODUCT_IDS,
  type GooglePlayGoldPackId,
  type GooglePlayPurchaseLedgerState,
  type GooglePlayStoreProduct,
  isGooglePlayAndroidRuntime,
  loadGooglePlayPurchaseLedger,
  mergeCatalogWithStoreProducts,
  reconcileAndRestoreGooglePlayPurchases,
  saveGooglePlayPurchaseLedger,
  type ServerBillingStatusResponse,
} from './game/googlePlayBilling';
import {
  markDifficultyIntroCompleted,
  resolveDifficultyStartAction,
} from './game/difficultyIntroCinematic';
import {
  markIntroCinematicCompleted,
  shouldPlayOpeningCinematic,
} from './game/introCinematic';
import type { ShopItemCategory } from './game/shopCatalog';
import { getLevelConfig, MAX_GAME_LEVEL, MAX_PLAYABLE_RELEASE_LEVEL } from './game/levels';
import {
  canStartLevel,
  createAdminPreviewMapProgress,
  createInitialDifficultyMapStore,
  getAutomaticMapZone,
  getDifficultyMapProgress,
  loadDifficultyMapStore,
  type MapZoneId,
  recordLevelCompletionForDifficulty,
  resolvePostLevelContinueAction,
  saveDifficultyMapStore,
  type WorldMapProgressStore,
} from './game/mapProgress';
import {
  applyGameplayProgressionEvent,
  type ChestOpenOutcome,
  claimAchievementReward,
  claimDailyQuestReward,
  claimLevelMilestoneReward,
  countClaimableProgressionBadges,
  createInitialProgressionState,
  type GameplayProgressionEvent,
  loadProgressionState,
  type MilestoneLevel,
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
  createInitialSmartTutorialState,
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
  getExplicitStoredDifficulty,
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
  const handleIntroComplete = useCallback(() => {
    markIntroCinematicCompleted();
    setIntroPlaying(false);
  }, []);

  const [titleSelectedDifficulty, setTitleSelectedDifficulty] = useState<DifficultyId | null>(
    () => queryDifficulty ?? (autostart ? getStoredDifficulty() : getExplicitStoredDifficulty())
  );
  const titleSelectedDifficultyRef = useRef<DifficultyId | null>(titleSelectedDifficulty);
  titleSelectedDifficultyRef.current = titleSelectedDifficulty;

  const [titleSelectionWarning, setTitleSelectionWarning] = useState<string | null>(null);
  const [activeDifficultyIntro, setActiveDifficultyIntro] = useState<DifficultyId | null>(null);

  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyId>(
    () => queryDifficulty ?? getStoredDifficulty()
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
    const wallet = loadGoldWallet(local.totalCoins);
    return local.totalCoins === wallet.balance
      ? local
      : { ...local, totalCoins: wallet.balance };
  });
  const profileRef = useRef<PlayerProfileData>(profile);
  profileRef.current = profile;

  const [goldWallet, setGoldWallet] = useState<GoldWalletState>(() =>
    loadGoldWallet(profileRef.current.totalCoins)
  );
  const goldWalletRef = useRef<GoldWalletState>(goldWallet);
  goldWalletRef.current = goldWallet;
  const creditedRunCoinsRef = useRef<number>(0);

  const commitGoldWalletUpdate = useCallback((nextWallet: GoldWalletState) => {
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
  const [worldMapOpen, setWorldMapOpen] = useState(false);
  const [worldMapZone, setWorldMapZone] = useState<MapZoneId>('map1_swamp');
  const [worldMapAdminPreview, setWorldMapAdminPreview] = useState(false);
  const [map1CeremonyOpen, setMap1CeremonyOpen] = useState(false);
  const [map1CeremonyReward, setMap1CeremonyReward] = useState(0);
  const [levelCompleteData, setLevelCompleteData] = useState<LevelCompleteModalData | null>(null);
  const processedCompletionIdsRef = useRef<Set<string>>(new Set());
  const bossModalTimerRef = useRef<number | null>(null);

  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [leaderboardDiff, setLeaderboardDiff] = useState<DifficultyId>(selectedDifficulty);
  const [profileOpen, setProfileOpen] = useState(false);
  const [goldOptionsOpen, setGoldOptionsOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [shopInitialTab, setShopInitialTab] = useState<ShopItemCategory>('helper');
  const [abilityNotice, setAbilityNotice] = useState<string | null>(null);
  const abilityNoticeTimerRef = useRef<number | null>(null);
  const [progressionOpen, setProgressionOpen] = useState(false);
  const [progressionInitialTab, setProgressionInitialTab] =
    useState<ProgressionHubTab>('collection');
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
    actionTitle: string;
    actionDescription: string;
    onVerified?: () => void;
  }>({
    open: false,
    mode: 'verify_action',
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
  const [googlePlayProducts, setGooglePlayProducts] = useState<readonly GooglePlayStoreProduct[]>(
    () => mergeCatalogWithStoreProducts([], false)
  );
  const [googlePlayServerStatus, setGooglePlayServerStatus] =
    useState<ServerBillingStatusResponse | null>(null);
  const [googlePlayBillingBusy, setGooglePlayBillingBusy] = useState(false);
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
      setGooglePlayProducts(mergeCatalogWithStoreProducts([], false));
      return;
    }
    const bridge = getNativeGooglePlayBridge();
    if (!bridge) {
      setGooglePlayProducts(mergeCatalogWithStoreProducts([], false));
      return;
    }
    try {
      const avail = await bridge.getBillingAvailability();
      if (!avail.available) {
        setGooglePlayProducts(mergeCatalogWithStoreProducts([], false));
        return;
      }
      const queried = await bridge.queryProducts({ productIds: GOOGLE_PLAY_PRODUCT_IDS });
      setGooglePlayProducts(mergeCatalogWithStoreProducts(queried.products, true));
    } catch {
      setGooglePlayProducts(mergeCatalogWithStoreProducts([], false));
    }
  }, [billingServerClient, isAndroidGooglePlay]);

  const handleRestoreGooglePlayPurchases = useCallback(
    async (silent = false) => {
      if (!isAndroidGooglePlay) {
        if (!silent) {
          setGooglePlayBillingNotice({
            tone: 'info',
            text: 'Satın alma geri yükleme yalnızca Google Play Android sürümünde etkindir.',
          });
        }
        return;
      }
      if (adminTestActiveRef.current) {
        if (!silent) {
          setGooglePlayBillingNotice({
            tone: 'warning',
            text: 'Admin Test Modu aktifken satın alma geri yükleme çalıştırılmaz.',
          });
        }
        return;
      }
      setGooglePlayBillingBusy(true);
      try {
        const authToken = authUserRef.current ? await authUserRef.current.getIdToken() : undefined;
        const result = await reconcileAndRestoreGooglePlayPurchases({
          isAndroidRuntime: isAndroidGooglePlay,
          bridge: getNativeGooglePlayBridge(),
          serverClient: billingServerClient,
          wallet: goldWalletRef.current,
          ledger: googlePlayLedgerRef.current,
          isAdminTest: adminTestActiveRef.current,
          playerUid: profileRef.current.uid,
          authToken,
        });
        commitGooglePlayLedger(result.ledger);
        if (result.wallet !== goldWalletRef.current) {
          commitGoldWalletUpdate(result.wallet);
        }
        if (!silent || result.totalGoldAdded > 0) {
          setGooglePlayBillingNotice({
            tone: result.totalGoldAdded > 0 ? 'success' : result.pendingCount > 0 ? 'warning' : 'info',
            text: result.message,
          });
        }
      } finally {
        setGooglePlayBillingBusy(false);
      }
    },
    [billingServerClient, commitGoldWalletUpdate, commitGooglePlayLedger, isAndroidGooglePlay]
  );

  const handlePurchaseGooglePlayPack = useCallback(
    async (productId: GooglePlayGoldPackId) => {
      setGooglePlayBillingBusy(true);
      setGooglePlayBillingNotice(null);
      try {
        const storeProduct =
          googlePlayProducts.find((p) => p.productId === productId) ?? null;
        const authToken = authUserRef.current ? await authUserRef.current.getIdToken() : undefined;
        const outcome = await executeGooglePlayPurchaseFlow({
          productId,
          storeProduct,
          isAndroidRuntime: isAndroidGooglePlay,
          bridge: getNativeGooglePlayBridge(),
          serverClient: billingServerClient,
          wallet: goldWalletRef.current,
          ledger: googlePlayLedgerRef.current,
          isAdminTest: adminTestActiveRef.current,
          playerUid: profileRef.current.uid,
          authToken,
        });
        commitGooglePlayLedger(outcome.ledger);
        if (outcome.wallet !== goldWalletRef.current) {
          commitGoldWalletUpdate(outcome.wallet);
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
      } finally {
        setGooglePlayBillingBusy(false);
      }
    },
    [
      billingServerClient,
      commitGoldWalletUpdate,
      commitGooglePlayLedger,
      googlePlayProducts,
      isAndroidGooglePlay,
    ]
  );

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
  const adminTokenRef = useRef<string | null>(null);
  const [canAccessAdmin, setCanAccessAdmin] = useState(false);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [adminPasscodeConfigured, setAdminPasscodeConfigured] = useState(false);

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

      try {
        const res = await fetch('/api/admin/authorize', {
          method: 'POST',
          headers,
          body: JSON.stringify({ devModeQuery: adminQueryEnabled }),
        });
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
          adminTokenRef.current = null;
          setCanAccessAdmin(false);
          setAdminEmail(null);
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
    maxLives: 3,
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

  // Sync persisted Music & SFX master volumes into swampAudio without touching sound synthesis
  useEffect(() => {
    swampAudio.setMusicVolume(playerSettings.musicVolume / 100);
    swampAudio.setSfxVolume(playerSettings.sfxVolume / 100);
  }, [playerSettings.musicVolume, playerSettings.sfxVolume]);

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

  const handleBestScoreChange = useCallback((bestScore: number) => {
    if (adminTestActiveRef.current) return;
    writeStoredBestScore(bestScore);
  }, []);

  const openAutomaticWorldMap = useCallback(
    (difficultyOverride?: DifficultyId, forcedZone?: MapZoneId) => {
      const targetDiff = resolveDifficultyId(difficultyOverride ?? selectedDifficultyRef.current);
      const diffProgress = getDifficultyMapProgress(mapProgressStoreRef.current, targetDiff);
      const targetZone = forcedZone ?? getAutomaticMapZone(diffProgress);
      setWorldMapAdminPreview(false);
      setMap1CeremonyOpen(false);
      setWorldMapZone(targetZone);
      setWorldMapOpen(true);
    },
    []
  );

  // Strictly selects the difficulty on the Title Screen without starting gameplay, video, or map
  const handleSelectDifficulty = useCallback((difficulty: DifficultyId) => {
    const safe = resolveDifficultyId(difficulty);
    setTitleSelectedDifficulty(safe);
    titleSelectedDifficultyRef.current = safe;
    setTitleSelectionWarning(null);
    setSelectedDifficulty(safe);
    selectedDifficultyRef.current = safe;
    setStoredDifficulty(safe);
    canvasHandleRef.current?.setDifficulty(safe);
  }, []);

  const handleDifficultyIntroComplete = useCallback(
    (difficulty: DifficultyId) => {
      const safe = resolveDifficultyId(difficulty);
      markDifficultyIntroCompleted(safe);
      setActiveDifficultyIntro(null);
      openAutomaticWorldMap(safe, 'map1_swamp');
    },
    [openAutomaticWorldMap]
  );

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

  const handleStart = useCallback(() => {
    adminTestActiveRef.current = false;
    const decision = resolveDifficultyStartAction(titleSelectedDifficultyRef.current);
    if (decision.action === 'require_selection') {
      setTitleSelectionWarning('Lütfen önce bir zorluk seviyesi seç!');
      return;
    }
    setTitleSelectionWarning(null);
    setSelectedDifficulty(decision.difficulty);
    selectedDifficultyRef.current = decision.difficulty;
    setStoredDifficulty(decision.difficulty);
    canvasHandleRef.current?.setDifficulty(decision.difficulty);

    if (decision.action === 'play_intro') {
      setActiveDifficultyIntro(decision.difficulty);
      return;
    }
    // Returning difficulty: skip intro video and open that difficulty's saved Map progress directly
    openAutomaticWorldMap(decision.difficulty);
  }, [openAutomaticWorldMap]);

  const handleRestart = useCallback(() => {
    adminTestActiveRef.current = false;
    const diff = selectedDifficultyRef.current;
    // Commit any uncommitted Game Over run first so permanent XP, Coins & Extra Lives are never lost
    if (pendingSummaryRef.current) {
      void commitPendingSummaryOnce().finally(() => {
        beginSignedRun(diff);
        canvasHandleRef.current?.restart(diff);
      });
      return;
    }
    beginSignedRun(diff);
    canvasHandleRef.current?.restart(diff);
  }, [beginSignedRun, commitPendingSummaryOnce]);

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
      if (worldMapAdminPreview && canAccessAdmin) {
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
      setWorldMapOpen(false);
      setMap1CeremonyOpen(false);
      setWorldMapAdminPreview(false);
      adminTestActiveRef.current = false;
      const reachedRes = applyGameplayProgressionEvent(progressionRef.current, {
        type: 'level_started',
        level,
        difficulty: diff,
        isAdminTest: false,
      });
      if (reachedRes.changed) {
        progressionRef.current = reachedRes.state;
        setProgression(reachedRes.state);
        saveProgressionState(reachedRes.state);
      }
      beginSignedRun(diff);
      canvasHandleRef.current?.startLevel(level, diff);
    },
    [beginSignedRun, canAccessAdmin, markIsolatedAdminSession, worldMapAdminPreview]
  );

  useEffect(() => {
    return () => {
      if (bossModalTimerRef.current !== null) {
        window.clearTimeout(bossModalTimerRef.current);
      }
    };
  }, []);

  const handleLevelCompleted = useCallback((event: LevelCompletedEvent) => {
    // Strictly isolate Admin Test Mode from real persisted Map progression & Level Complete screen
    if (event.isAdminTest || adminTestActiveRef.current) {
      return;
    }
    if (event.completedLevel < 1 || event.completedLevel > MAX_PLAYABLE_RELEASE_LEVEL) {
      return;
    }
    // Idempotency guard: guarantees level/Boss rewards and saves NEVER apply twice for the same completion
    if (processedCompletionIdsRef.current.has(event.completionId)) {
      return;
    }
    processedCompletionIdsRef.current.add(event.completionId);

    const targetDiff = resolveDifficultyId(event.difficulty ?? selectedDifficultyRef.current);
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
      isAdminTest: event.isAdminTest || adminTestActiveRef.current,
    });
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
      isAdminTest: event.isAdminTest || adminTestActiveRef.current,
    });
    if (progRes.changed) {
      progressionRef.current = progRes.state;
      setProgression(progRes.state);
      saveProgressionState(progRes.state);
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

    const modalPayload: LevelCompleteModalData = {
      completionId: event.completionId,
      difficulty: targetDiff,
      level: event.completedLevel,
      starsEarned: res.starsEarned,
      score: Math.max(0, Math.round(event.score)),
      coins: goldBreakdown.totalAdded,
      xp: Math.max(0, Math.round(event.xp)),
      escapedCount: Math.max(0, Math.floor(event.escapedCount)),
      escapeLimit: Math.max(1, Math.floor(event.escapeLimit)),
      isBoss: event.isBoss,
      rewardPoints: event.rewardPoints,
      newlyUnlockedMap2: res.newlyUnlockedMap2,
      isFirstReleaseComplete: event.completedLevel === MAX_PLAYABLE_RELEASE_LEVEL && event.isBoss,
      normalChestAwarded: progRes.normalChestAwarded,
      specialChestAwarded: progRes.specialChestAwarded,
    };

    if (bossModalTimerRef.current !== null) {
      window.clearTimeout(bossModalTimerRef.current);
      bossModalTimerRef.current = null;
    }

    if (event.isBoss) {
      // Allow brief Boss explosion celebration before pausing & presenting Level Complete screen
      bossModalTimerRef.current = window.setTimeout(() => {
        bossModalTimerRef.current = null;
        canvasHandleRef.current?.pause();
        setLevelCompleteData(modalPayload);
      }, 850);
    } else {
      // Regular Levels 1–9 & 11–19: immediately pause & show Level Complete screen
      canvasHandleRef.current?.pause();
      setLevelCompleteData(modalPayload);
    }
  }, []);

  const handleReplayCompletedLevel = useCallback(() => {
    const data = levelCompleteData;
    if (!data) return;
    if (bossModalTimerRef.current !== null) {
      window.clearTimeout(bossModalTimerRef.current);
      bossModalTimerRef.current = null;
    }
    setLevelCompleteData(null);
    adminTestActiveRef.current = false;
    setSelectedDifficulty(data.difficulty);
    selectedDifficultyRef.current = data.difficulty;
    setStoredDifficulty(data.difficulty);
    beginSignedRun(data.difficulty);
    canvasHandleRef.current?.startLevel(data.level, data.difficulty);
  }, [beginSignedRun, levelCompleteData]);

  const handleContinueAfterLevelComplete = useCallback(() => {
    const data = levelCompleteData;
    if (!data) return;
    if (bossModalTimerRef.current !== null) {
      window.clearTimeout(bossModalTimerRef.current);
      bossModalTimerRef.current = null;
    }
    setLevelCompleteData(null);

    const decision = resolvePostLevelContinueAction(data.level, false);
    if (decision.action === 'start_next_level') {
      // Stage 2 rule: clicking DEVAM on Levels 1–19 (including Level 10 Boss -> Level 11)
      // automatically launches the next level on the same difficulty without extra clicks.
      adminTestActiveRef.current = false;
      setWorldMapOpen(false);
      setWorldMapAdminPreview(false);
      setMap1CeremonyOpen(false);
      setSelectedDifficulty(data.difficulty);
      selectedDifficultyRef.current = data.difficulty;
      setStoredDifficulty(data.difficulty);
      const reachedRes = applyGameplayProgressionEvent(progressionRef.current, {
        type: 'level_started',
        level: decision.nextLevel,
        difficulty: data.difficulty,
        isAdminTest: false,
      });
      if (reachedRes.changed) {
        progressionRef.current = reachedRes.state;
        setProgression(reachedRes.state);
        saveProgressionState(reachedRes.state);
      }
      beginSignedRun(data.difficulty);
      canvasHandleRef.current?.startLevel(decision.nextLevel, data.difficulty);
      return;
    }

    // Level 20 Boss (First Release Complete): stop run cleanly & show completed Map 2 (never Level 21)
    canvasHandleRef.current?.returnToTitle();
    setWorldMapAdminPreview(false);
    setMap1CeremonyOpen(false);
    setWorldMapZone(decision.zoneId);
    setWorldMapOpen(true);
  }, [beginSignedRun, levelCompleteData]);

  const handleReturnToMapFromLevelComplete = useCallback(() => {
    const targetDiff = levelCompleteData?.difficulty ?? selectedDifficultyRef.current;
    if (bossModalTimerRef.current !== null) {
      window.clearTimeout(bossModalTimerRef.current);
      bossModalTimerRef.current = null;
    }
    setLevelCompleteData(null);
    adminTestActiveRef.current = false;
    setSubmitFeedback(INITIAL_SUBMIT_FEEDBACK);
    setReviveNotice(null);
    canvasHandleRef.current?.returnToTitle();
    openAutomaticWorldMap(targetDiff);
  }, [levelCompleteData, openAutomaticWorldMap]);

  const handleReturnToMapFromPause = useCallback(() => {
    adminTestActiveRef.current = false;
    setLevelCompleteData(null);
    setSubmitFeedback(INITIAL_SUBMIT_FEEDBACK);
    setReviveNotice(null);
    canvasHandleRef.current?.returnToTitle();
    openAutomaticWorldMap(selectedDifficultyRef.current);
  }, [openAutomaticWorldMap]);

  const handlePause = useCallback(() => {
    canvasHandleRef.current?.pause();
  }, []);

  const handleResume = useCallback(() => {
    canvasHandleRef.current?.resume();
  }, []);

  const handleReturnToTitle = useCallback(() => {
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
    (initialTab: ShopItemCategory = 'helper') => {
      const currentlyPlaying = hud.phase === 'playing';
      wasPlayingBeforeShopRef.current = currentlyPlaying;
      if (currentlyPlaying) {
        canvasHandleRef.current?.pause();
      }
      setShopInitialTab(initialTab);
      setShopOpen(true);
    },
    [hud.phase]
  );

  const handleCloseShop = useCallback(() => {
    setShopOpen(false);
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

  const handleToggleTutorialTips = useCallback(() => {
    setSmartTutorial((prev) => {
      const next: SmartTutorialState = {
        ...prev,
        tipsEnabled: !prev.tipsEnabled,
      };
      smartTutorialRef.current = next;
      saveSmartTutorialState(next);
      if (!next.tipsEnabled) {
        setActiveSmartTutorial(null);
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

  const maybeTriggerSmartTutorial = useCallback((tutorialId: SmartTutorialId | null) => {
    if (!tutorialId || adminTestActiveRef.current) return;
    const res = triggerSmartTutorialIfUnseen(smartTutorialRef.current, tutorialId, {
      isAdminTest: adminTestActiveRef.current,
    });
    if (res.entry && res.newlySeen) {
      smartTutorialRef.current = res.nextState;
      setSmartTutorial(res.nextState);
      saveSmartTutorialState(res.nextState);
      setActiveSmartTutorial(res.entry);
    }
  }, []);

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

  // Clear active Smart Tutorial toast if leaving gameplay
  useEffect(() => {
    if (hud.phase === 'title' || hud.phase === 'gameover') {
      setActiveSmartTutorial(null);
    }
  }, [hud.phase]);

  // Trigger first-unlock Smart Tutorial tip when entering Levels 2-5, 10, 11-15, or 20 in real play
  useEffect(() => {
    if (hud.phase !== 'playing' || hud.isAdminTest || adminTestActiveRef.current) return;
    const tutId = resolveSmartTutorialIdForLevel(hud.level);
    if (tutId) {
      maybeTriggerSmartTutorial(tutId);
    }
  }, [hud.phase, hud.level, hud.isAdminTest, maybeTriggerSmartTutorial]);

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

      if (bossModalTimerRef.current !== null) {
        window.clearTimeout(bossModalTimerRef.current);
        bossModalTimerRef.current = null;
      }
      if (smartTutorialTimerRef.current !== null) {
        window.clearTimeout(smartTutorialTimerRef.current);
        smartTutorialTimerRef.current = null;
      }

      adminTestActiveRef.current = false;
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

      const freshWallet = createInitialGoldWallet(0);
      goldWalletRef.current = freshWallet;
      setGoldWallet(freshWallet);

      const freshMapStore = createInitialDifficultyMapStore();
      mapProgressStoreRef.current = freshMapStore;
      setMapProgressStore(freshMapStore);

      const freshProgression = createInitialProgressionState();
      progressionRef.current = freshProgression;
      setProgression(freshProgression);

      const freshTutorial = createInitialSmartTutorialState();
      smartTutorialRef.current = freshTutorial;
      setSmartTutorial(freshTutorial);
      setActiveSmartTutorial(null);

      const freshGuestProfile = readLocalGuestProfile();
      const resetProfile: PlayerProfileData = {
        ...freshGuestProfile,
        totalCoins: 0,
        totalXp: 0,
        bestScore: 0,
      };
      profileRef.current = resetProfile;
      setProfile(resetProfile);

      setTitleSelectedDifficulty(null);
      titleSelectedDifficultyRef.current = null;
      setTitleSelectionWarning(null);
      setSelectedDifficulty('normal');
      selectedDifficultyRef.current = 'normal';
      setActiveDifficultyIntro(null);
      setLevelCompleteData(null);
      setWorldMapOpen(false);
      setWorldMapZone('map1_swamp');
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
      onVerified?: () => void
    ) => {
      setGooglePlayBillingNotice(null);
      setParentalGate({
        open: true,
        mode,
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
      const res = purchaseCatalogItem(goldWalletRef.current, itemId, {
        isAdminTest: adminTestActiveRef.current,
      });
      if (res.ok) {
        commitGoldWalletUpdate(res.wallet);
      }
      return res;
    },
    [commitGoldWalletUpdate]
  );

  const handleShopUpgradeHelper = useCallback(
    (helperId: string): HelperUpgradeResult => {
      const res = upgradeOwnedHelper(goldWalletRef.current, helperId, {
        isAdminTest: adminTestActiveRef.current,
      });
      if (res.ok) {
        commitGoldWalletUpdate(res.wallet);
      }
      return res;
    },
    [commitGoldWalletUpdate]
  );

  const handleShopToggleEquip = useCallback(
    (itemId: string): EquipShopItemResult => {
      const res = toggleEquipShopItem(goldWalletRef.current, itemId, {
        isAdminTest: adminTestActiveRef.current,
      });
      if (res.ok) {
        commitGoldWalletUpdate(res.wallet);
      }
      return res;
    },
    [commitGoldWalletUpdate]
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
        const consumeRes = consumeAbilityCharge(goldWalletRef.current, abilityId, {
          isAdminTest,
        });
        if (consumeRes.ok && !isAdminTest) {
          commitGoldWalletUpdate(consumeRes.wallet);
        }
        flashAbilityNotice(`${def.name} aktif! (${def.durationSec} sn)`);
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
    [commitGoldWalletUpdate, flashAbilityNotice]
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

  const dailyLoginStatus = useMemo(
    () => getDailyLoginStatus(goldWallet, formatLocalDateKey()),
    [goldWallet]
  );

  const handleClaimDailyLogin = useCallback((): ClaimEnhancedDailyLoginResult => {
    const res = claimEnhancedDailyLoginReward(
      goldWalletRef.current,
      formatLocalDateKey(),
      { isAdminTest: adminTestActiveRef.current }
    );
    if (res.blockedByAdmin) {
      setGoldAdNotice(res.subtext);
    } else if (res.ok) {
      commitGoldWalletUpdate(res.wallet);
      swampAudio.unlock();
      swampAudio.playCollectGold();
      triggerHapticFeedback(playerSettingsRef.current, [15, 25, 20]);
    }
    return res;
  }, [commitGoldWalletUpdate]);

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

  const handleGameplayEvent = useCallback(
    (event: GameplayProgressionEvent) => {
      if (adminTestActiveRef.current || event.isAdminTest) return;
      const res = applyGameplayProgressionEvent(progressionRef.current, event);
      if (res.changed) {
        progressionRef.current = res.state;
        setProgression(res.state);
        saveProgressionState(res.state);
      }
      if (event.type === 'ghost_emerged') {
        const tutId = resolveSmartTutorialIdForGhost(event.kind, event.isBoss, event.level);
        if (tutId) {
          maybeTriggerSmartTutorial(tutId);
        }
      }
    },
    [maybeTriggerSmartTutorial]
  );

  const handleOpenProgression = useCallback(
    (tab: ProgressionHubTab = 'collection') => {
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
      setProgressionInitialTab(tab);
      setProgressionOpen(true);
    },
    [hud.phase]
  );

  const handleCloseProgression = useCallback(() => {
    setProgressionOpen(false);
    if (wasPlayingBeforeProgressionRef.current) {
      wasPlayingBeforeProgressionRef.current = false;
      canvasHandleRef.current?.resume();
    }
  }, []);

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
      }
      return { ok: res.ok, error: res.error };
    },
    [commitGoldWalletUpdate]
  );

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
      const outcome = openTreasureChest(
        progressionRef.current,
        goldWalletRef.current,
        chestType,
        { isAdminTest: adminTestActiveRef.current }
      );
      if (outcome.ok) {
        progressionRef.current = outcome.nextState;
        setProgression(outcome.nextState);
        saveProgressionState(outcome.nextState);
        commitGoldWalletUpdate(outcome.nextWallet);
      }
      return outcome;
    },
    [commitGoldWalletUpdate]
  );

  const progressionBadges = useMemo(
    () => countClaimableProgressionBadges(progression, selectedDifficulty),
    [progression, selectedDifficulty]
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
        Boolean(levelCompleteData)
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
    introPlaying,
    activeDifficultyIntro,
    levelCompleteData,
    handleOpenAdminPanel,
    handleCloseAdminPanel,
    handlePause,
    handleRestart,
    handleResume,
    handleStart,
    handleToggleMute,
  ]);

  const activeEquippedEffectId =
    goldWallet.equippedEffectId && isEffectId(goldWallet.equippedEffectId)
      ? goldWallet.equippedEffectId
      : null;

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
    <main className="relative w-screen h-dvh overflow-hidden bg-[var(--color-background)]">
      <SwampCanvas
        ref={canvasHandleRef}
        initialBestScore={initialBestScore}
        initialDifficulty={selectedDifficulty}
        autostart={autostart}
        initialLevel={initialLevel}
        activeHelper={{
          helperId: goldWallet.equippedHelperId,
          level: goldWallet.equippedHelperId
            ? goldWallet.helperLevels[goldWallet.equippedHelperId] ?? 1
            : 0,
        }}
        equippedEffectId={activeEquippedEffectId}
        effectsEnabled={
          VISUAL_EFFECT_INTENSITY_META[playerSettings.visualEffectIntensity].enabled
        }
        effectIntensity={playerSettings.visualEffectIntensity}
        vibrationEnabled={playerSettings.vibrationEnabled}
        onHudChange={setHud}
        onBestScoreChange={handleBestScoreChange}
        onRunFinished={handleRunFinished}
        onLevelCompleted={handleLevelCompleted}
        onGameplayEvent={handleGameplayEvent}
      />
      <GameHud
        hud={hud}
        muted={muted}
        effectsEnabled={
          VISUAL_EFFECT_INTENSITY_META[playerSettings.visualEffectIntensity].enabled
        }
        showHelperCompanion={playerSettings.showHelperCompanion}
        activeSmartTutorial={activeSmartTutorial}
        selectedDifficulty={selectedDifficulty}
        titleSelectedDifficulty={titleSelectedDifficulty}
        difficultySelectionWarning={titleSelectionWarning}
        profile={profile}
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
        progressionBadgeCount={progressionBadges.total}
        dailyLoginOpen={dailyLoginOpen}
        dailyLoginAvailable={dailyLoginStatus.canClaimToday}
        settingsOpen={settingsOpen}
        tutorialGuideOpen={tutorialGuideOpen}
        parentalGateOpen={parentalGate.open}
        levelCompleteOpen={Boolean(levelCompleteData)}
        canAccessAdmin={canAccessAdmin}
        abilityCharges={goldWallet.abilityCharges}
        abilityNotice={abilityNotice}
        onActivateAbility={handleActivateAbility}
        onSelectDifficulty={handleSelectDifficulty}
        onOpenLeaderboard={handleOpenLeaderboard}
        onOpenProfile={() => setProfileOpen(true)}
        onOpenGoldOptions={handleOpenGoldOptions}
        onOpenShop={() => handleOpenShop('helper')}
        onOpenProgression={() => handleOpenProgression('collection')}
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
      />
      {levelCompleteData && (
        <LevelCompleteModal
          data={levelCompleteData}
          onReplay={handleReplayCompletedLevel}
          onContinue={handleContinueAfterLevelComplete}
          onReturnToMap={handleReturnToMapFromLevelComplete}
        />
      )}
      {worldMapOpen && (
        <WorldMapView
          key={worldMapAdminPreview ? 'admin-preview' : selectedDifficulty}
          progress={worldMapAdminPreview ? createAdminPreviewMapProgress() : activeMapProgress}
          initialZoneId={worldMapZone}
          difficulty={selectedDifficulty}
          goldBalance={goldWallet.balance}
          isAdminPreview={worldMapAdminPreview}
          showMap1CompletionCeremony={map1CeremonyOpen}
          map1RewardPoints={map1CeremonyReward}
          onDismissCeremony={() => setMap1CeremonyOpen(false)}
          onStartLevel={handleStartLevelFromMap}
          onOpenShop={() => handleOpenShop('helper')}
          onOpenProgression={() => handleOpenProgression('collection')}
          progressionBadgeCount={progressionBadges.total}
          dailyLoginAvailable={dailyLoginStatus.canClaimToday}
          onOpenDailyLogin={handleOpenDailyLogin}
          onOpenSettings={handleOpenSettings}
          onBackToTitle={handleCloseWorldMap}
        />
      )}
      <GhostShopModal
        open={shopOpen}
        goldWallet={goldWallet}
        displayGold={goldWallet.balance}
        selectedDifficulty={selectedDifficulty}
        initialTab={shopInitialTab}
        effectsEnabled={
          VISUAL_EFFECT_INTENSITY_META[playerSettings.visualEffectIntensity].enabled
        }
        isAdminTest={adminTestActiveRef.current}
        pausedFromGameplay={wasPlayingBeforeShopRef.current}
        onPurchaseItem={handleShopPurchase}
        onUpgradeHelper={handleShopUpgradeHelper}
        onToggleEquipItem={handleShopToggleEquip}
        onToggleEffectsEnabled={handleToggleEffectsEnabled}
        onClose={handleCloseShop}
      />
      <ProgressionHubModal
        open={progressionOpen}
        initialTab={progressionInitialTab}
        progression={progression}
        goldBalance={goldWallet.balance}
        selectedDifficulty={selectedDifficulty}
        isAdminTest={adminTestActiveRef.current}
        onClaimDailyQuest={handleClaimDailyQuest}
        onClaimAchievement={handleClaimAchievement}
        onClaimMilestone={handleClaimMilestone}
        onOpenChest={handleOpenChest}
        onClose={handleCloseProgression}
      />
      <DailyLoginModal
        open={dailyLoginOpen}
        goldWallet={goldWallet}
        isAdminTest={adminTestActiveRef.current}
        onClaimDailyLogin={handleClaimDailyLogin}
        onClose={handleCloseDailyLogin}
      />
      <SettingsModal
        open={settingsOpen}
        settings={playerSettings}
        tutorialTipsEnabled={smartTutorial.tipsEnabled}
        onUpdateSettings={handleUpdatePlayerSettings}
        onToggleTutorialTips={handleToggleTutorialTips}
        onTestSfx={handleTestSfx}
        onOpenTutorialGuide={handleOpenTutorialGuide}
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
        actionTitle={parentalGate.actionTitle}
        actionDescription={parentalGate.actionDescription}
        onVerified={parentalGate.onVerified}
        onClose={handleCloseParentalGate}
        isAndroidGooglePlay={isAndroidGooglePlay}
        isAdminTest={adminTestActiveRef.current}
        storeProducts={googlePlayProducts}
        serverBillingStatus={googlePlayServerStatus}
        purchaseRecords={googlePlayLedger.records}
        billingBusy={googlePlayBillingBusy}
        billingNotice={googlePlayBillingNotice}
        onPurchaseGooglePlayPack={handlePurchaseGooglePlayPack}
        onRestoreGooglePlayPurchases={() => handleRestoreGooglePlayPurchases(false)}
      />
      <GoldOptionsModal
        open={goldOptionsOpen}
        totalCoins={
          goldWallet.balance +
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
        goldWallet={goldWallet}
        mapProgressStore={mapProgressStore}
        progression={progression}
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
