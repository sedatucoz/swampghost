import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AdminTestPanel } from './components/AdminTestPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameHud } from './components/GameHud';
import { GoldOptionsModal, REWARDED_AD_GOLD_BONUS } from './components/GoldOptionsModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { ProfileModal } from './components/ProfileModal';
import { SwampCanvas, type SwampCanvasHandle } from './components/SwampCanvas';
import { swampAudio } from './game/audio';
import {
  type DifficultyId,
  getDifficultyMultiplier,
  getMaxEscapedGhosts,
  resolveDifficultyId,
} from './game/difficulty';
import { getLevelConfig, MAX_GAME_LEVEL, MAX_PLAYABLE_RELEASE_LEVEL } from './game/levels';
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
  const { autostart, initialLevel, queryDifficulty, adminQueryEnabled } = useMemo(() => {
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
      };
    } catch {
      return {
        autostart: false,
        initialLevel: 1,
        queryDifficulty: null,
        adminQueryEnabled: false,
      };
    }
  }, []);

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

  const [profile, setProfile] = useState<PlayerProfileData>(() => readLocalGuestProfile());
  const profileRef = useRef<PlayerProfileData>(profile);
  profileRef.current = profile;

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

  // Modals
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [leaderboardDiff, setLeaderboardDiff] = useState<DifficultyId>(selectedDifficulty);
  const [profileOpen, setProfileOpen] = useState(false);
  const [goldOptionsOpen, setGoldOptionsOpen] = useState(false);
  const [adminPanelOpen, setAdminPanelOpen] = useState(false);
  const [goldAdBusy, setGoldAdBusy] = useState(false);
  const [goldAdNotice, setGoldAdNotice] = useState<string | null>(null);
  const wasPlayingBeforeGoldRef = useRef(false);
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
    summary: null,
  });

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
          profileRef.current = migratedProfile;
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
        setProfile(guest);
        profileRef.current = guest;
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

  const handleSelectDifficulty = useCallback((difficulty: DifficultyId) => {
    const safe = resolveDifficultyId(difficulty);
    setSelectedDifficulty(safe);
    selectedDifficultyRef.current = safe;
    setStoredDifficulty(safe);
    canvasHandleRef.current?.setDifficulty(safe);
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
    setProfile(updatedProfile);
    profileRef.current = updatedProfile;
    setPendingCount(feedback.pendingCount);
    setSubmitFeedback(feedback);
    if (updatedProfile.bestScore > readStoredBestScore()) {
      writeStoredBestScore(updatedProfile.bestScore);
    }
  }, []);

  const beginSignedRun = useCallback((difficulty: DifficultyId) => {
    setSubmitFeedback(INITIAL_SUBMIT_FEEDBACK);
    setSummaryCommitted(false);
    setReviveNotice(null);
    pendingSummaryRef.current = null;
    committedRunKeyRef.current = null;
    activeSessionRef.current = null;
    void startRunSession(difficulty).then((sess) => {
      activeSessionRef.current = sess;
    });
  }, []);

  const handleStart = useCallback(() => {
    adminTestActiveRef.current = false;
    const diff = selectedDifficultyRef.current;
    beginSignedRun(diff);
    canvasHandleRef.current?.start(diff);
  }, [beginSignedRun]);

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
      const nextProfile: PlayerProfileData = {
        ...profileRef.current,
        totalCoins: profileRef.current.totalCoins + REWARDED_AD_GOLD_BONUS,
      };
      setProfile(nextProfile);
      profileRef.current = nextProfile;
      if (!authUserRef.current) {
        writeLocalGuestProfile(nextProfile);
      }
      setGoldAdNotice(`+${REWARDED_AD_GOLD_BONUS} Altın hesabına eklendi!`);
    } finally {
      setGoldAdBusy(false);
    }
  }, [goldAdBusy]);

  // Keyboard shortcuts wired to live game state transitions (disabled while modals or inputs are active)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

      // Authorized administrator shortcut (Ctrl+Shift+A) — strictly gated by server authorization
      if (canAccessAdmin && e.ctrlKey && e.shiftKey && (e.key === 'A' || e.key === 'a')) {
        e.preventDefault();
        if (adminPanelOpen) {
          handleCloseAdminPanel();
        } else if (!leaderboardOpen && !profileOpen && !goldOptionsOpen) {
          handleOpenAdminPanel();
        }
        return;
      }

      if (leaderboardOpen || profileOpen || goldOptionsOpen || adminPanelOpen) return;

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
    adminPanelOpen,
    handleOpenAdminPanel,
    handleCloseAdminPanel,
    handlePause,
    handleRestart,
    handleResume,
    handleStart,
    handleToggleMute,
  ]);

  return (
    <main className="relative w-screen h-dvh overflow-hidden bg-[var(--color-background)]">
      <SwampCanvas
        ref={canvasHandleRef}
        initialBestScore={initialBestScore}
        initialDifficulty={selectedDifficulty}
        autostart={autostart}
        initialLevel={initialLevel}
        onHudChange={setHud}
        onBestScoreChange={handleBestScoreChange}
        onRunFinished={handleRunFinished}
      />
      <GameHud
        hud={hud}
        muted={muted}
        selectedDifficulty={selectedDifficulty}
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
        canAccessAdmin={canAccessAdmin}
        onSelectDifficulty={handleSelectDifficulty}
        onOpenLeaderboard={handleOpenLeaderboard}
        onOpenProfile={() => setProfileOpen(true)}
        onOpenGoldOptions={handleOpenGoldOptions}
        onOpenAdminPanel={handleOpenAdminPanel}
        onSignIn={handleSignIn}
        onRetryPending={handleFlushPending}
        onReviveWithAd={handleReviveWithAd}
        onReviveWithExtraLife={handleReviveWithExtraLife}
        onStart={handleStart}
        onRestart={handleRestart}
        onPause={handlePause}
        onResume={handleResume}
        onReturnToTitle={handleReturnToTitle}
        onToggleMute={handleToggleMute}
        onDismissNewGhostUnlock={handleDismissNewGhostUnlock}
      />
      <GoldOptionsModal
        open={goldOptionsOpen}
        totalCoins={
          profile.totalCoins +
          (hud.phase === 'playing' || hud.phase === 'paused' ? hud.runCoins : 0)
        }
        runCoins={hud.phase === 'playing' || hud.phase === 'paused' ? hud.runCoins : 0}
        pausedFromGameplay={wasPlayingBeforeGoldRef.current}
        rewardedAdAvailable={rewardedAdAvailable}
        adBusy={goldAdBusy}
        adNotice={goldAdNotice}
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
