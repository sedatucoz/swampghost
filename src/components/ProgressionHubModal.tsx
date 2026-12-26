import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Check,
  Clock,
  Crown,
  Gift,
  Lock,
  LogIn,
  LogOut,
  Pencil,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Trophy,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  ACTIVE_DIFFICULTY_ORDER,
  DIFFICULTY_PROFILES,
  type DifficultyId,
} from '../game/difficulty';
import { swampAudio } from '../game/audio';
import {
  BULK_CHEST_MIN_COUNT,
  type BulkChestOpenOutcome,
  CHEST_DEFINITIONS,
  CHEST_TYPE_ORDER,
  COLLECTION_CATALOG,
  COLLECTION_GROUP_LABELS,
  type ChestOpenOutcome,
  type CollectionGroupId,
  countClaimableProgressionBadges,
  getAchievementsView,
  getCompletedAchievementHistory,
  getCompletedDailyQuestHistory,
  getDailyQuestsView,
  getLevelMilestonesView,
  getTotalOwnedChests,
  getUnlockedCollectionCount,
  type GhostCollectionEntryDefinition,
  isCollectionEntryDiscovered,
  type MilestoneLevel,
  type ProgressionState,
  type TreasureChestType,
} from '../game/progressionSystem';
import {
  PREMIUM_CHEST_DROP_TABLES,
  SHOP_CHEST_OFFERS,
  type PremiumShopChestType,
  type SwampCrystalWalletState,
} from '../game/crystalAndShopSystem';
import {
  DEFAULT_COLLECTION_AVATAR_ENTRY_ID,
  DEFAULT_PROFILE_AVATAR_ID,
  listHelperProfileAvatarOptions,
  makeCollectionAvatarId,
  resolveEffectiveProfileAvatar,
  type ProfileAvatarId,
  type ProfileAvatarOption,
  type SelectProfileAvatarResult,
} from '../game/profileAvatar';
import { validateUsername } from '../game/username';
import type { PlayerProfileData } from '../services/leaderboardService';
import { ProfileAvatarRenderer } from './ProfileAvatarRenderer';
import { SwampButton, SwampIconButton, SwampTabButton } from './SwampButton';
import { ShopChestArt, ShopGoldCoinIcon, ShopItemArt, SwampCrystalIcon } from './ShopItemArt';
import { SwampGhostSprite } from './SwampGhostSprite';

export type ProgressionHubTab = 'collection' | 'quests' | 'achievements' | 'chests';

export interface ProgressionPremiumChestOutcome {
  readonly ok: boolean;
  readonly message: string;
  readonly reveal?: {
    readonly chestLabel: string;
    readonly summary: string;
    readonly goldWon: number;
    readonly crystalsWon: number;
    readonly itemsWon: readonly { readonly name: string; readonly count: number }[];
  } | null;
}

interface ProgressionHubModalProps {
  open: boolean;
  initialTab?: ProgressionHubTab;
  singleSectionMode?: ProgressionHubTab | null;
  progression: ProgressionState;
  goldBalance: number;
  selectedDifficulty: DifficultyId;
  isAdminTest?: boolean;
  adminSandboxFreeBuy?: boolean;
  crystalWallet?: SwampCrystalWalletState;
  onClaimDailyQuest: (questId: string) => { ok: boolean; error?: string };
  onClaimAllDailyQuests?: () => {
    ok: boolean;
    error?: string;
    claimedCount: number;
    totalGoldAwarded: number;
    totalChestsAwarded: number;
  };
  onClaimAchievement: (achievementId: string) => { ok: boolean; error?: string };
  onClaimAllAchievements?: () => {
    ok: boolean;
    error?: string;
    claimedCount: number;
    totalGoldAwarded: number;
    totalChestsAwarded: number;
  };
  onClaimMilestone: (
    difficulty: DifficultyId,
    level: MilestoneLevel
  ) => { ok: boolean; error?: string };
  onOpenChest: (chestType: TreasureChestType) => ChestOpenOutcome;
  onOpenAllChests?: (chestType?: TreasureChestType) => BulkChestOpenOutcome;
  onOpenPremiumChest?: (chestType: PremiumShopChestType) => ProgressionPremiumChestOutcome;
  onOpenAllPremiumChestsOfType?: (
    chestType: PremiumShopChestType
  ) => ProgressionPremiumChestOutcome;
  selectedProfileAvatarId?: ProfileAvatarId;
  ownedHelperIds?: readonly string[];
  helperLevels?: Readonly<Record<string, number>>;
  dragonEvolutionLevel?: number;
  avatarSelectionMode?: boolean;
  onSelectProfileAvatar?: (avatarId: ProfileAvatarId) => SelectProfileAvatarResult;
  onChestScreenAudioChange?: (state: { active: boolean; triggerKey: string | null }) => void;
  /** Unified Profile account info props (single source of truth when opened from avatar OR username) */
  playerProfile?: PlayerProfileData;
  playerLevel?: number;
  isSignedIn?: boolean;
  pendingScoreCount?: number;
  canAccessAdmin?: boolean;
  adminPasscodeConfigured?: boolean;
  onSaveUsername?: (newName: string) => Promise<{ ok: boolean; error?: string }>;
  onSignIn?: () => Promise<void>;
  onSignOut?: () => Promise<void>;
  onFlushPendingScores?: () => Promise<void>;
  onOpenAdminPanel?: () => void;
  onVerifyAdminPasscode?: (passcode: string) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}

const COLLECTION_GROUPS: readonly CollectionGroupId[] = [
  'first_group',
  'second_group',
  'boss',
];

function formatNumber(n: number): string {
  return Math.max(0, Math.floor(n)).toLocaleString('tr-TR');
}

function getCountdownToLocalMidnight(): string {
  const now = new Date();
  const midnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0
  );
  const diffMs = Math.max(0, midnight.getTime() - now.getTime());
  const totalMinutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}sa ${minutes}dk`;
}

/** Cartoon SVG Treasure Chest matching Swamp Ghost's hand-drawn wood & gold aesthetic */
function TreasureChestArt({
  type,
  opened = false,
  className = 'w-16 h-16',
}: {
  type: TreasureChestType;
  opened?: boolean;
  className?: string;
}) {
  const palette =
    type === 'normal'
      ? {
          wood: '#8A5A32',
          woodDark: '#643E1F',
          trim: '#C9A86A',
          lid: '#9E6A3D',
          gem: '#93C5FD',
          glow: '#FDE68A',
        }
      : type === 'gold'
      ? {
          wood: '#D99B1E',
          woodDark: '#A86E0D',
          trim: '#FDE047',
          lid: '#F3B82B',
          gem: '#F87171',
          glow: '#FEF08A',
        }
      : {
          wood: '#2B6E58',
          woodDark: '#1A4B3B',
          trim: '#FACC15',
          lid: '#36876C',
          gem: '#C084FC',
          glow: '#A7F3D0',
        };

  return (
    <svg viewBox="0 0 96 86" className={className} fill="none" aria-hidden="true">
      {/* Ground shadow */}
      <ellipse cx="48" cy="76" rx="34" ry="6.5" fill="#23140A" opacity="0.28" />
      {opened && (
        <ellipse cx="48" cy="36" rx="30" ry="18" fill={palette.glow} opacity="0.55" />
      )}
      {/* Chest base box */}
      <rect
        x="16"
        y="40"
        width="64"
        height="32"
        rx="6"
        fill={palette.wood}
        stroke="#24150B"
        strokeWidth="3"
      />
      <rect x="18" y="56" width="60" height="14" rx="4" fill={palette.woodDark} opacity="0.55" />
      {/* Vertical metal straps */}
      <rect x="24" y="40" width="7" height="32" fill={palette.trim} stroke="#24150B" strokeWidth="2" />
      <rect x="65" y="40" width="7" height="32" fill={palette.trim} stroke="#24150B" strokeWidth="2" />

      {/* Lid (closed or popped open) */}
      <g transform={opened ? 'translate(0,-14) rotate(-14 20 40)' : undefined}>
        <path
          d="M14 40 C14 23, 25 16, 48 16 C71 16, 82 23, 82 40 Z"
          fill={palette.lid}
          stroke="#24150B"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path d="M25 18 L25 40 M31 17 L31 40" stroke="#24150B" strokeWidth="2" />
        <rect x="24" y="18" width="7" height="22" fill={palette.trim} stroke="#24150B" strokeWidth="2" />
        <rect x="65" y="18" width="7" height="22" fill={palette.trim} stroke="#24150B" strokeWidth="2" />
        {/* Center emblem star on special chest */}
        {type === 'special' && (
          <path
            d="M48 20 L50.6 25.5 L56.5 26.3 L52.2 30.3 L53.2 36 L48 33.2 L42.8 36 L43.8 30.3 L39.5 26.3 L45.4 25.5 Z"
            fill="#FDE047"
            stroke="#24150B"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        )}
      </g>

      {/* Front lock clasp */}
      <rect
        x="41"
        y="35"
        width="14"
        height="16"
        rx="3.5"
        fill={palette.trim}
        stroke="#24150B"
        strokeWidth="2.4"
      />
      <circle cx="48" cy="43" r="3.4" fill={palette.gem} stroke="#24150B" strokeWidth="1.6" />
    </svg>
  );
}

export function ProgressionHubModal({
  open,
  initialTab = 'collection',
  singleSectionMode = null,
  progression,
  goldBalance,
  selectedDifficulty,
  isAdminTest = false,
  adminSandboxFreeBuy = false,
  crystalWallet,
  onClaimDailyQuest,
  onClaimAllDailyQuests,
  onClaimAchievement,
  onClaimAllAchievements,
  onClaimMilestone,
  onOpenChest,
  onOpenAllChests,
  onOpenPremiumChest,
  onOpenAllPremiumChestsOfType,
  selectedProfileAvatarId,
  ownedHelperIds = [],
  helperLevels,
  dragonEvolutionLevel = 1,
  avatarSelectionMode = false,
  onSelectProfileAvatar,
  onChestScreenAudioChange,
  playerProfile,
  playerLevel = 1,
  isSignedIn = false,
  pendingScoreCount = 0,
  canAccessAdmin = false,
  adminPasscodeConfigured = false,
  onSaveUsername,
  onSignIn,
  onSignOut,
  onFlushPendingScores,
  onOpenAdminPanel,
  onVerifyAdminPasscode,
  onClose,
}: ProgressionHubModalProps) {
  const effectiveSingleSection: ProgressionHubTab | null =
    singleSectionMode ?? (avatarSelectionMode ? 'collection' : null);
  const [activeTab, setActiveTab] = useState<ProgressionHubTab>(
    effectiveSingleSection ?? initialTab
  );
  const [milestoneDiff, setMilestoneDiff] = useState<DifficultyId>(selectedDifficulty);
  const [selectedCollectionEntry, setSelectedCollectionEntry] =
    useState<GhostCollectionEntryDefinition | null>(null);
  const [pendingAvatarConfirm, setPendingAvatarConfirm] = useState<{
    readonly avatarId: ProfileAvatarId;
    readonly name: string;
    readonly previewAvatar: ProfileAvatarOption;
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [chestAnimStage, setChestAnimStage] = useState<'idle' | 'shaking' | 'revealed'>('idle');
  const [openingChestType, setOpeningChestType] = useState<
    TreasureChestType | PremiumShopChestType | 'all' | null
  >(null);
  const [lastOutcome, setLastOutcome] = useState<ChestOpenOutcome | null>(null);
  const [lastBulkOutcome, setLastBulkOutcome] = useState<BulkChestOpenOutcome | null>(null);
  const [lastPremiumReveal, setLastPremiumReveal] = useState<
    NonNullable<ProgressionPremiumChestOutcome['reveal']> | null
  >(null);
  const [countdownText, setCountdownText] = useState<string>(() => getCountdownToLocalMidnight());
  const [editingUsername, setEditingUsername] = useState(false);
  const [usernameInput, setUsernameInput] = useState(playerProfile?.username ?? '');
  const [usernameSaving, setUsernameSaving] = useState(false);
  const [usernameFeedback, setUsernameFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [showPasscodeForm, setShowPasscodeForm] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [passcodeBusy, setPasscodeBusy] = useState(false);
  const [passcodeError, setPasscodeError] = useState<string | null>(null);

  const noticeTimerRef = useRef<number | null>(null);
  const chestTimerRef = useRef<number | null>(null);
  const chestOpenLockRef = useRef<boolean>(false);
  const prevChestScreenActiveRef = useRef<boolean>(false);
  const chestScreenVisitSeqRef = useRef<number>(0);
  const chestOpenAnimSeqRef = useRef<number>(0);

  useEffect(() => {
    if (open) {
      setActiveTab(effectiveSingleSection ?? initialTab);
      setMilestoneDiff(selectedDifficulty);
      setSelectedCollectionEntry(null);
      setPendingAvatarConfirm(null);
      setNotice(null);
      setCountdownText(getCountdownToLocalMidnight());
      setEditingUsername(false);
      setUsernameInput(playerProfile?.username ?? '');
      setUsernameFeedback(null);
      setShowPasscodeForm(false);
      setPasscodeInput('');
      setPasscodeError(null);
      chestOpenLockRef.current = false;
    } else {
      setSelectedCollectionEntry(null);
      setPendingAvatarConfirm(null);
      setChestAnimStage('idle');
      setOpeningChestType(null);
      setLastOutcome(null);
      setLastBulkOutcome(null);
      setLastPremiumReveal(null);
      chestOpenLockRef.current = false;
    }
  }, [open, initialTab, effectiveSingleSection, selectedDifficulty, playerProfile?.username]);

  useEffect(() => {
    if (!open || !pendingAvatarConfirm) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setPendingAvatarConfirm(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, pendingAvatarConfirm]);

  const chestScreenActive =
    open && ((effectiveSingleSection ?? activeTab) === 'chests' || chestAnimStage !== 'idle');

  useEffect(() => {
    const wasActive = prevChestScreenActiveRef.current;
    prevChestScreenActiveRef.current = chestScreenActive;
    if (chestScreenActive && !wasActive) {
      chestScreenVisitSeqRef.current += 1;
      const nextKey = `chest-screen-visit-${chestScreenVisitSeqRef.current}`;
      onChestScreenAudioChange?.({
        active: true,
        triggerKey: nextKey,
      });
    } else if (!chestScreenActive && wasActive) {
      swampAudio.stopChestOpenMusic();
      onChestScreenAudioChange?.({
        active: false,
        triggerKey: null,
      });
    }
  }, [chestScreenActive, onChestScreenAudioChange]);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => {
      setCountdownText(getCountdownToLocalMidnight());
    }, 30000);
    return () => window.clearInterval(id);
  }, [open]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
      if (chestTimerRef.current !== null) window.clearTimeout(chestTimerRef.current);
      swampAudio.stopChestOpenMusic();
      onChestScreenAudioChange?.({ active: false, triggerKey: null });
    };
  }, [onChestScreenAudioChange]);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 2600);
  };

  const activeProfileAvatar = useMemo(
    () =>
      resolveEffectiveProfileAvatar(
        selectedProfileAvatarId,
        progression,
        ownedHelperIds,
        helperLevels,
        dragonEvolutionLevel
      ),
    [selectedProfileAvatarId, progression, ownedHelperIds, helperLevels, dragonEvolutionLevel]
  );

  const helperAvatarOptions = useMemo(
    () => listHelperProfileAvatarOptions(ownedHelperIds, helperLevels, dragonEvolutionLevel),
    [ownedHelperIds, helperLevels, dragonEvolutionLevel]
  );

  const handleChooseProfileAvatar = (avatarId: ProfileAvatarId, label: string) => {
    if (!onSelectProfileAvatar) return;
    const res = onSelectProfileAvatar(avatarId);
    if (res.ok) {
      flashNotice(`Profil resmin güncellendi: ${label}`);
      setPendingAvatarConfirm(null);
      setSelectedCollectionEntry(null);
    } else if (res.error) {
      flashNotice(res.error);
      setPendingAvatarConfirm(null);
    }
  };

  const openAvatarConfirmForCollectionEntry = (entry: GhostCollectionEntryDefinition) => {
    if (!onSelectProfileAvatar) return;
    const avatarId = makeCollectionAvatarId(entry.id);
    setPendingAvatarConfirm({
      avatarId,
      name: entry.name,
      previewAvatar: {
        id: avatarId,
        source: 'collection',
        name: entry.name,
        subtitle: entry.isBoss
          ? `Seviye ${entry.unlockLevel} · Boss`
          : `Seviye ${entry.unlockLevel} Hayaleti`,
        collectionEntryId: entry.id,
        ghostKind: entry.kind,
        unlocked: true,
        isDefault: entry.id === DEFAULT_COLLECTION_AVATAR_ENTRY_ID,
      },
    });
  };

  const openAvatarConfirmForHelperOption = (option: ProfileAvatarOption) => {
    if (!onSelectProfileAvatar || !option.unlocked) return;
    setPendingAvatarConfirm({
      avatarId: option.id,
      name: option.name,
      previewAvatar: option,
    });
  };

  const openDefaultAvatarConfirm = () => {
    if (!onSelectProfileAvatar) return;
    const normalEntry = COLLECTION_CATALOG.find(
      (entry) => entry.id === DEFAULT_COLLECTION_AVATAR_ENTRY_ID
    );
    if (normalEntry) {
      openAvatarConfirmForCollectionEntry(normalEntry);
      return;
    }
    setPendingAvatarConfirm({
      avatarId: DEFAULT_PROFILE_AVATAR_ID,
      name: 'Normal Hayalet',
      previewAvatar: {
        id: DEFAULT_PROFILE_AVATAR_ID,
        source: 'collection',
        name: 'Normal Hayalet',
        subtitle: 'Varsayılan Profil Hayaleti',
        collectionEntryId: DEFAULT_COLLECTION_AVATAR_ENTRY_ID,
        ghostKind: 'normal',
        unlocked: true,
        isDefault: true,
      },
    });
  };

  const dailyQuests = useMemo(
    () => getDailyQuestsView(progression, selectedDifficulty),
    [progression, selectedDifficulty]
  );
  const completedDailyHistory = useMemo(
    () => getCompletedDailyQuestHistory(progression),
    [progression]
  );
  const achievements = useMemo(() => getAchievementsView(progression), [progression]);
  const completedAchievementHistory = useMemo(
    () => getCompletedAchievementHistory(progression),
    [progression]
  );
  const milestones = useMemo(
    () => getLevelMilestonesView(progression, milestoneDiff),
    [progression, milestoneDiff]
  );
  const badges = useMemo(
    () => countClaimableProgressionBadges(progression, selectedDifficulty),
    [progression, selectedDifficulty]
  );
  const unlockedCollectionCount = useMemo(
    () => getUnlockedCollectionCount(progression, 'all'),
    [progression]
  );

  if (!open) return null;

  const activeDiffProfile = DIFFICULTY_PROFILES[selectedDifficulty];

  const totalOwnedChests = getTotalOwnedChests(progression);
  const chestTypesWithInventory = CHEST_TYPE_ORDER.filter(
    (t) => (progression.chests[t] ?? 0) > 0
  ).length;

  const handleTriggerOpenChest = (chestType: TreasureChestType) => {
    if (chestOpenLockRef.current || chestAnimStage !== 'idle') return;
    chestOpenLockRef.current = true;
    const outcome = onOpenChest(chestType);
    if (!outcome.ok) {
      chestOpenLockRef.current = false;
      flashNotice(outcome.error ?? 'Sandık açılamadı.');
      return;
    }
    setLastBulkOutcome(null);
    setLastPremiumReveal(null);
    setOpeningChestType(chestType);
    setLastOutcome(outcome);
    setChestAnimStage('shaking');
    chestOpenAnimSeqRef.current += 1;
    const triggerKey = `chest-open:${chestOpenAnimSeqRef.current}`;
    swampAudio.triggerChestOpenMusic(triggerKey);
    if (chestTimerRef.current !== null) window.clearTimeout(chestTimerRef.current);
    chestTimerRef.current = window.setTimeout(() => {
      setChestAnimStage('revealed');
    }, 640);
  };

  const handleTriggerOpenAllChests = (chestType?: TreasureChestType) => {
    if (!onOpenAllChests || chestOpenLockRef.current || chestAnimStage !== 'idle') return;
    chestOpenLockRef.current = true;
    const bulkOutcome = onOpenAllChests(chestType);
    if (!bulkOutcome.ok) {
      chestOpenLockRef.current = false;
      flashNotice(bulkOutcome.error ?? 'Sandıklar açılamadı.');
      return;
    }
    setLastOutcome(null);
    setLastPremiumReveal(null);
    setLastBulkOutcome(bulkOutcome);
    setOpeningChestType(chestType ?? 'all');
    setChestAnimStage('shaking');
    chestOpenAnimSeqRef.current += 1;
    const triggerKey = `chest-open-bulk:${chestOpenAnimSeqRef.current}`;
    swampAudio.triggerChestOpenMusic(triggerKey);
    if (chestTimerRef.current !== null) window.clearTimeout(chestTimerRef.current);
    chestTimerRef.current = window.setTimeout(() => {
      setChestAnimStage('revealed');
    }, 640);
  };

  const handleTriggerOpenPremiumChest = (
    chestType: PremiumShopChestType,
    openAll: boolean
  ) => {
    const handler = openAll ? onOpenAllPremiumChestsOfType : onOpenPremiumChest;
    if (!handler || chestOpenLockRef.current || chestAnimStage !== 'idle') return;
    chestOpenLockRef.current = true;
    const outcome = handler(chestType);
    if (!outcome.ok || !outcome.reveal) {
      chestOpenLockRef.current = false;
      flashNotice(outcome.message || 'Sandık açılamadı.');
      return;
    }
    setLastOutcome(null);
    setLastBulkOutcome(null);
    setLastPremiumReveal(outcome.reveal);
    setOpeningChestType(chestType);
    setChestAnimStage('shaking');
    chestOpenAnimSeqRef.current += 1;
    const triggerKey = `chest-open-premium:${chestOpenAnimSeqRef.current}`;
    swampAudio.triggerChestOpenMusic(triggerKey);
    if (chestTimerRef.current !== null) window.clearTimeout(chestTimerRef.current);
    chestTimerRef.current = window.setTimeout(() => {
      setChestAnimStage('revealed');
    }, 640);
  };

  const handleCloseChestReveal = () => {
    if (chestAnimStage === 'shaking') return;
    chestOpenLockRef.current = false;
    setChestAnimStage('idle');
    setOpeningChestType(null);
    setLastOutcome(null);
    setLastBulkOutcome(null);
    setLastPremiumReveal(null);
  };

  return (
    <div
      data-testid="progression-hub-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Koleksiyon, Görevler, Başarımlar ve Hazine Sandıkları"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060913]/82 p-1.5 sm:p-4 backdrop-blur-[3px]"
    >
      <div className="swamp-theme-wood-frame relative flex h-[min(96dvh,840px)] w-full max-w-[min(100vw-0.75rem,560px)] flex-col overflow-hidden rounded-[24px] sm:rounded-[28px]">
        {/* Top Royal Purple & Gold-Trimmed Header Bar */}
        <header className="shrink-0 border-b-[2px] border-[#C8964C]/75 bg-gradient-to-b from-[#4F267D] via-[#37195A] to-[#23113C] px-3 py-2.5 sm:px-4 shadow-[inset_0_1px_0_rgba(255,232,174,0.3)]">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            <SwampIconButton
              variant="back"
              sizePx={40}
              data-testid="progression-close-btn"
              onClick={onClose}
              aria-label="Geri dön"
            />

            <div className="text-center min-w-0 flex-1">
              <h2 className="font-display text-[13.5px] sm:text-lg font-extrabold tracking-normal sm:tracking-wide text-[#FDE68A] drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] whitespace-nowrap">
                {effectiveSingleSection === 'collection'
                  ? 'PROFİL HAYALET KOLEKSİYONU'
                  : effectiveSingleSection === 'quests'
                  ? 'GÖREVLER'
                  : effectiveSingleSection === 'chests'
                  ? 'SANDIKLAR'
                  : effectiveSingleSection === 'achievements'
                  ? 'BAŞARIMLAR'
                  : 'KOLEKSİYON & ÖDÜLLER'}
              </h2>
              <p className="text-[10px] font-bold text-[#DBC8F7] truncate">
                {effectiveSingleSection === 'collection'
                  ? 'Açılan hayaletlerin ve profil simgesi seçimi'
                  : effectiveSingleSection === 'quests'
                  ? 'Günlük görevler ve seviye hedefleri'
                  : effectiveSingleSection === 'chests'
                  ? 'Kazandığın hazine ve kristal sandıkları'
                  : effectiveSingleSection === 'achievements'
                  ? 'Kalıcı oyun başarımları ve ödüller'
                  : 'Seviye 1–20 İlk Sürüm Kapsamı'}
              </p>
            </div>

            <div
              data-testid="progression-gold-balance"
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border-2 border-[#D49F47] bg-gradient-to-b from-[#3A2210] to-[#231308] px-2 sm:px-2.5 py-1 font-mono-num text-xs font-extrabold text-[#FDE047] shadow-[inset_0_1px_0_rgba(255,230,165,0.28)]"
            >
              <ShopGoldCoinIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
              <span>{formatNumber(goldBalance)}</span>
            </div>
          </div>

          {/* 4 Main Tabs (Hidden in Profile Collection & Direct Home Dock Single-Section Views) */}
          {!effectiveSingleSection && (
            <nav
              role="tablist"
              aria-label="İlerleme sekmeleri"
              className="mt-2.5 grid grid-cols-4 gap-1.5"
            >
              {(
                [
                  {
                    id: 'collection' as const,
                    label: 'Koleksiyon',
                    icon: BookOpen,
                    badge: 0,
                  },
                  {
                    id: 'quests' as const,
                    label: 'Görevler',
                    icon: ScrollText,
                    badge: badges.quests,
                  },
                  {
                    id: 'achievements' as const,
                    label: 'Başarımlar',
                    icon: Trophy,
                    badge: badges.achievements,
                  },
                  {
                    id: 'chests' as const,
                    label: 'Sandıklar',
                    icon: Gift,
                    badge: badges.chests + badges.milestones,
                  },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <SwampTabButton
                    key={tab.id}
                    active={isActive}
                    size="small"
                    role="tab"
                    aria-selected={isActive}
                    data-testid={`progression-tab-${tab.id}`}
                    onClick={() => setActiveTab(tab.id)}
                    className="w-full !min-w-0 !h-[42px]"
                    textClassName="flex-col !gap-0.5 !px-1 !text-[9.5px] sm:!text-[11px]"
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{tab.label}</span>
                    {tab.badge > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-[#26160C] bg-[#EF4444] px-1 font-mono-num text-[9px] font-black text-white">
                        {tab.badge}
                      </span>
                    )}
                  </SwampTabButton>
                );
              })}
            </nav>
          )}
        </header>

        {/* Admin Test Isolation Banner (only when Admin Test Mode is active) */}
        {isAdminTest && (
          <div className="shrink-0 border-b-2 border-[#26160C] bg-[#4A2F13] px-3 py-1.5 text-center text-[11px] font-bold text-[#FDE68A]">
            Admin Test Modu aktif — gerçek koleksiyon, görev, başarım ve sandık kayıtları korunur.
          </div>
        )}

        {/* Transient Feedback Toast */}
        {notice && (
          <div
            role="status"
            data-testid="progression-notice"
            className="mx-3 mt-2 shrink-0 rounded-xl border-2 border-[#26160C] bg-[#243B31] px-3 py-1.5 text-center text-xs font-extrabold text-[#ECFDF5] shadow"
          >
            {notice}
          </div>
        )}

        {/* Scrollable Parchment Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain bg-[#F3E2BC] px-3 py-3 text-[#2B1B10] sm:px-4">
          {/* =============================================================== */}
          {/* TAB 1: HAYALET KOLEKSİYON KİTABI (COMPACT & EXPANDABLE GRID)    */}
          {/* =============================================================== */}
          {activeTab === 'collection' && (
            <div data-testid="progression-panel-collection" className="space-y-2.5">
              {/* Unified Player Account Info (Shown in Profile screen — single source of truth for Avatar & Username clicks) */}
              {effectiveSingleSection === 'collection' && playerProfile && (
                <div
                  data-testid="unified-profile-player-card"
                  data-active-avatar-id={activeProfileAvatar.id}
                  data-active-avatar-name={activeProfileAvatar.name}
                  className="rounded-xl border-2 border-[#6D28D9] bg-gradient-to-br from-[#2B1746] via-[#221238] to-[#190D2B] p-3 text-[#FAF0D7] shadow-inner space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        data-testid="unified-profile-avatar-frame"
                        className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#E7BC5C] bg-[#162734] p-1 shadow-[0_2px_10px_rgba(0,0,0,0.5)]"
                      >
                        <ProfileAvatarRenderer avatar={activeProfileAvatar} className="h-10 w-10" />
                        <span
                          data-testid="unified-profile-level-badge"
                          className="font-mono-num absolute -bottom-1 -right-1 flex h-5 min-w-[20px] items-center justify-center rounded-full border border-[#26160C] bg-gradient-to-b from-[#FDE68A] to-[#D97706] px-1 text-[10px] font-black text-[#26160C] shadow"
                        >
                          {Math.max(0, Math.floor(playerLevel))}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            data-testid="unified-profile-username"
                            className="truncate font-display text-sm sm:text-base font-extrabold text-[#FFF7E2]"
                          >
                            {playerProfile.username}
                          </span>
                          {onSaveUsername && !editingUsername && (
                            <button
                              type="button"
                              data-testid="unified-profile-edit-name-btn"
                              onClick={() => {
                                setUsernameInput(playerProfile.username);
                                setUsernameFeedback(null);
                                setEditingUsername(true);
                              }}
                              aria-label="Kullanıcı adını düzenle"
                              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[#E7BC5C]/50 bg-[#3B1E5E] text-[#FDE68A] hover:bg-[#4C267A] cursor-pointer"
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold text-[#D8B4FE]">
                          <span className="font-mono-num text-[#FDE68A]">
                            Seviye {Math.max(0, Math.floor(playerLevel))}
                          </span>
                          <span>·</span>
                          <span>{isSignedIn ? 'Online Hesap' : 'Yerel Hesap'}</span>
                          {onSelectProfileAvatar &&
                            activeProfileAvatar.id !== DEFAULT_PROFILE_AVATAR_ID && (
                              <button
                                type="button"
                                data-testid="reset-default-avatar-btn"
                                onClick={openDefaultAvatarConfirm}
                                className="rounded-md border border-[#E7BC5C]/65 bg-[#3B1E5E] px-1.5 py-[1px] text-[9.5px] font-extrabold text-[#FDE68A] transition hover:bg-[#4C267A] cursor-pointer"
                              >
                                Varsayılan
                              </button>
                            )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isSignedIn && onSignOut ? (
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={async () => {
                            setAuthBusy(true);
                            try {
                              await onSignOut();
                            } finally {
                              setAuthBusy(false);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#A855F7]/60 bg-[#3B1E5E] px-2.5 py-1.5 text-[10.5px] font-bold text-[#F3E8FF] hover:bg-[#4C267A] cursor-pointer disabled:opacity-50"
                        >
                          <LogOut className="h-3 w-3" aria-hidden="true" />
                          <span>Çıkış</span>
                        </button>
                      ) : onSignIn ? (
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={async () => {
                            setAuthBusy(true);
                            try {
                              await onSignIn();
                            } finally {
                              setAuthBusy(false);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#F59E0B] bg-gradient-to-b from-[#FDE68A] to-[#D97706] px-2.5 py-1.5 text-[10.5px] font-black text-[#26160C] cursor-pointer disabled:opacity-50"
                        >
                          <LogIn className="h-3 w-3" aria-hidden="true" />
                          <span>{authBusy ? '...' : 'Google Giriş'}</span>
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Inline Username Editor */}
                  {editingUsername && onSaveUsername && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const check = validateUsername(usernameInput);
                        if (!check.valid) {
                          setUsernameFeedback({ kind: 'error', text: check.error || 'Geçersiz kullanıcı adı.' });
                          return;
                        }
                        setUsernameSaving(true);
                        setUsernameFeedback(null);
                        try {
                          const res = await onSaveUsername(check.displayName);
                          if (res.ok) {
                            setUsernameFeedback({ kind: 'ok', text: 'Kullanıcı adın güncellendi.' });
                            setEditingUsername(false);
                            flashNotice('Kullanıcı adın güncellendi.');
                          } else {
                            setUsernameFeedback({ kind: 'error', text: res.error || 'Güncellenemedi.' });
                          }
                        } finally {
                          setUsernameSaving(false);
                        }
                      }}
                      className="space-y-1.5 pt-1 border-t border-[#6D28D9]/50"
                    >
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          data-testid="unified-profile-username-input"
                          value={usernameInput}
                          onChange={(e) => {
                            setUsernameInput(e.target.value);
                            setUsernameFeedback(null);
                          }}
                          maxLength={20}
                          placeholder="Kullanıcı adı (3-20 karakter)"
                          className="min-w-0 flex-1 rounded-lg border border-[#A855F7]/70 bg-[#150A24] px-2.5 py-1.5 text-xs font-semibold text-[#FFF7E2] focus:border-[#FDE047] focus:outline-none select-text"
                        />
                        <button
                          type="submit"
                          disabled={usernameSaving || !validateUsername(usernameInput).valid}
                          className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-b from-[#FDE68A] to-[#D97706] px-2.5 py-1.5 text-[11px] font-black text-[#26160C] cursor-pointer disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Kaydet</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingUsername(false)}
                          className="rounded-lg border border-[#A855F7]/50 bg-[#2E1648] px-2 py-1.5 text-[11px] font-bold text-[#E9D5FF] cursor-pointer"
                        >
                          İptal
                        </button>
                      </div>
                      {usernameFeedback && (
                        <p className="text-[10.5px] font-semibold text-[#FDE68A]" role="status">
                          {usernameFeedback.text}
                        </p>
                      )}
                    </form>
                  )}

                  {/* Pending Offline Score Sync */}
                  {pendingScoreCount > 0 && isSignedIn && onFlushPendingScores && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E7BC5C]/45 bg-[#1C0E30] px-2.5 py-1.5 text-[11px]">
                      <span className="text-[#E9D5FF]">
                        Gönderilmeyi bekleyen <strong className="font-mono-num text-[#FDE68A]">{pendingScoreCount}</strong> skor
                      </span>
                      <button
                        type="button"
                        disabled={syncBusy}
                        onClick={async () => {
                          setSyncBusy(true);
                          try {
                            await onFlushPendingScores();
                          } finally {
                            setSyncBusy(false);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[#E7BC5C]/60 bg-[#3B1E5E] px-2 py-1 text-[10px] font-bold text-[#FDE68A] cursor-pointer"
                      >
                        <UploadCloud className="h-3 w-3" aria-hidden="true" />
                        <span>{syncBusy ? '...' : 'Gönder'}</span>
                      </button>
                    </div>
                  )}

                  {/* Admin Access (preserved cleanly when authorized) */}
                  {canAccessAdmin && onOpenAdminPanel && (
                    <button
                      type="button"
                      data-testid="profile-open-admin-btn"
                      onClick={() => {
                        onClose();
                        onOpenAdminPanel();
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E7BC5C]/55 bg-[#361A54] px-3 py-1.5 text-[11px] font-bold text-[#FDE68A] hover:bg-[#44226A] cursor-pointer"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Admin Test Panelini Aç</span>
                    </button>
                  )}

                  {!canAccessAdmin && adminPasscodeConfigured && onVerifyAdminPasscode && (
                    <div className="pt-1 border-t border-[#6D28D9]/40">
                      {!showPasscodeForm ? (
                        <button
                          type="button"
                          data-testid="profile-admin-passcode-toggle"
                          onClick={() => setShowPasscodeForm(true)}
                          className="text-[10px] font-semibold text-[#C4B5FD] hover:text-[#FDE68A] cursor-pointer"
                        >
                          Yönetici Erişimi Doğrula
                        </button>
                      ) : (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (!passcodeInput.trim() || passcodeBusy) return;
                            setPasscodeBusy(true);
                            setPasscodeError(null);
                            try {
                              const res = await onVerifyAdminPasscode(passcodeInput.trim());
                              if (res.ok) {
                                setPasscodeInput('');
                                setShowPasscodeForm(false);
                                onClose();
                                onOpenAdminPanel?.();
                              } else {
                                setPasscodeError(res.error || 'Yönetici kodu doğrulanamadı.');
                              }
                            } finally {
                              setPasscodeBusy(false);
                            }
                          }}
                          className="flex items-center gap-1.5"
                        >
                          <input
                            type="password"
                            data-testid="profile-admin-passcode-input"
                            value={passcodeInput}
                            onChange={(e) => {
                              setPasscodeInput(e.target.value);
                              setPasscodeError(null);
                            }}
                            placeholder="Yönetici kodu"
                            autoComplete="off"
                            className="min-w-0 flex-1 rounded-lg border border-[#A855F7]/60 bg-[#150A24] px-2.5 py-1 text-[11px] text-[#FFF7E2]"
                          />
                          <button
                            type="submit"
                            disabled={passcodeBusy || passcodeInput.trim().length < 6}
                            className="rounded-lg bg-[#4C267A] px-2.5 py-1 text-[10.5px] font-bold text-[#FDE68A] cursor-pointer disabled:opacity-50"
                          >
                            {passcodeBusy ? '...' : 'Doğrula'}
                          </button>
                          {passcodeError && (
                            <span className="text-[10px] text-[#FCA5A5]">{passcodeError}</span>
                          )}
                        </form>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-xl border-2 border-[#6B4423] bg-[#E8D09E] p-2.5 shadow-inner space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#2B1B10] leading-tight">
                      Hayalet Koleksiyonu
                    </h3>
                    <p className="text-[10px] font-semibold text-[#5C3D24] leading-snug">
                      {avatarSelectionMode
                        ? 'Profil resmi yapmak istediğin hayaletin görseline dokun.'
                        : 'Açılan hayaletlere dokunarak detayını incele veya profil simgesi seç.'}
                    </p>
                  </div>
                  <span
                    data-testid="collection-progress-count"
                    className="rounded-lg border-2 border-[#2B1B10] bg-[#2A4236] px-2 py-0.5 font-mono-num text-[11px] font-extrabold text-[#FDE68A] whitespace-nowrap shrink-0"
                  >
                    {unlockedCollectionCount} / {COLLECTION_CATALOG.length}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full border border-[#5C3D24] bg-[#D6BA82]">
                  <div
                    className="h-full bg-gradient-to-r from-[#4D8B68] to-[#2F6A4A] transition-[width] duration-300"
                    style={{
                      width: `${Math.round(
                        (unlockedCollectionCount / COLLECTION_CATALOG.length) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>

              {COLLECTION_GROUPS.map((groupId) => {
                const entries = COLLECTION_CATALOG.filter((e) => e.group === groupId);
                return (
                  <section key={groupId} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1 rounded-md border border-[#26160C] bg-[#6B4423] px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-[#FDF2D6]">
                        {groupId === 'boss' && (
                          <Crown className="h-3 w-3 text-[#FDE047]" aria-hidden="true" />
                        )}
                        <span>{COLLECTION_GROUP_LABELS[groupId]}</span>
                      </div>
                      <span className="font-mono-num text-[10px] font-bold text-[#6E4D2D]">
                        {
                          entries.filter((e) =>
                            isCollectionEntryDiscovered(progression, e, 'all')
                          ).length
                        }
                        /{entries.length}
                      </span>
                    </div>

                    {/* Scalable 3-column mobile / 4-column wider grid */}
                    <div
                      data-testid={`collection-grid-${groupId}`}
                      className="grid grid-cols-3 sm:grid-cols-4 gap-1.5"
                    >
                      {entries.map((entry) => {
                        const rec = progression.collection[entry.id];
                        const unlocked = isCollectionEntryDiscovered(
                          progression,
                          entry,
                          'all'
                        );
                        const hasGoldCrest = Boolean(rec?.goldCrestUnlocked);
                        const isSelected = unlocked && selectedCollectionEntry?.id === entry.id;

                        if (!unlocked) {
                          return (
                            <article
                              key={entry.id}
                              data-testid={`collection-card-${entry.id}`}
                              data-unlocked="0"
                              aria-label={`Kilitli hayalet · Seviye ${entry.unlockLevel}`}
                              className="relative flex flex-col justify-between rounded-xl border-[1.5px] border-[#8A6D48] bg-[#E2CFAA]/90 p-1.5 text-center select-none"
                            >
                              <div className="flex items-center justify-between gap-0.5">
                                <span className="rounded px-1 py-[1px] font-mono-num text-[8.5px] font-extrabold bg-[#6E5639] text-[#F5E7C8] leading-tight">
                                  {entry.isBoss ? `Sv.${entry.unlockLevel} Boss` : `Sv.${entry.unlockLevel}`}
                                </span>
                                <Lock
                                  className="h-3 w-3 text-[#6B5032] shrink-0"
                                  aria-hidden="true"
                                />
                              </div>

                              {/* Strictly hidden locked artwork — NEVER renders real ghost sprite */}
                              <div className="my-1.5 flex h-12 items-center justify-center rounded-lg border border-dashed border-[#A68B60] bg-[#CDB68B]/65">
                                <div className="flex flex-col items-center justify-center text-[#5E4528]">
                                  <Lock className="h-4 w-4 opacity-80" aria-hidden="true" />
                                  <span className="font-mono-num text-[9px] font-black leading-none mt-0.5">
                                    ?
                                  </span>
                                </div>
                              </div>

                              <h4 className="text-[10.5px] font-extrabold text-[#533A20] leading-tight truncate">
                                ???
                              </h4>
                              <p className="mt-0.5 text-[8.5px] font-semibold leading-tight text-[#705536] line-clamp-2">
                                {entry.bossOnly
                                  ? 'Seviye 20 Boss’ta açılır.'
                                  : `Seviye ${entry.unlockLevel}${
                                      [3, 4, 5, 13, 14, 15].includes(entry.unlockLevel)
                                        ? '’te'
                                        : [6, 9, 10, 16, 19].includes(entry.unlockLevel)
                                        ? '’da'
                                        : '’de'
                                    } açılır.`}
                              </p>
                            </article>
                          );
                        }

                        const collectionAvatarId = makeCollectionAvatarId(entry.id);
                        const isActiveProfileAvatar = activeProfileAvatar.id === collectionAvatarId;

                        return (
                          <button
                            key={entry.id}
                            type="button"
                            data-testid={`collection-card-${entry.id}`}
                            data-unlocked="1"
                            onClick={() => {
                              if (onSelectProfileAvatar && avatarSelectionMode) {
                                openAvatarConfirmForCollectionEntry(entry);
                              } else {
                                setSelectedCollectionEntry(entry);
                              }
                            }}
                            className={`relative flex flex-col justify-between rounded-xl border-[1.5px] p-1.5 text-left transition cursor-pointer active:scale-[0.98] ${
                              isActiveProfileAvatar
                                ? 'ring-2 ring-[#7C3AED] border-[#7C3AED] bg-[#F5EEFF]'
                                : isSelected
                                ? 'ring-2 ring-[#24593E] border-[#24593E] bg-[#FFF8E2]'
                                : entry.isBoss
                                ? 'border-[#8C5B15] bg-gradient-to-b from-[#FFF4D6] to-[#F3DC9E] shadow-[0_2px_0_#7A4D12] hover:brightness-[1.02]'
                                : 'border-[#754D28] bg-[#FAF0D7] shadow-[0_2px_0_#754D28] hover:bg-[#FFF7E4]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-0.5 w-full">
                              <span
                                data-testid={`collection-level-${entry.id}`}
                                className={`rounded px-1 py-[1px] font-mono-num text-[8.5px] font-extrabold leading-tight ${
                                  entry.isBoss
                                    ? 'bg-[#6F2D19] text-[#FDE68A]'
                                    : 'bg-[#364F43] text-[#ECFDF5]'
                                }`}
                              >
                                {entry.isBoss ? `Sv.${entry.unlockLevel} Boss` : `Seviye ${entry.unlockLevel}`}
                              </span>
                              <div className="flex items-center gap-0.5 shrink-0">
                                {isActiveProfileAvatar && (
                                  <span
                                    data-testid={`collection-active-badge-${entry.id}`}
                                    className="rounded bg-[#6D28D9] px-1 py-[1px] text-[8px] font-black text-[#FEF08A]"
                                  >
                                    Profil
                                  </span>
                                )}
                                {hasGoldCrest && (
                                  <Award
                                    className="h-3 w-3 text-[#B45309] shrink-0"
                                    aria-label="Altın Koleksiyon Rozeti"
                                  />
                                )}
                              </div>
                            </div>

                            {/* Crisp compact real ghost sprite */}
                            <div className="my-1 flex h-12 w-full items-center justify-center rounded-lg border border-[#C7AD7B] bg-[#DFC797]/60 p-0.5">
                              <SwampGhostSprite
                                kind={entry.kind}
                                className="h-11 w-11"
                                ariaLabel={entry.name}
                              />
                            </div>

                            <h4 className="w-full text-[10.5px] font-extrabold text-[#2B1B10] leading-tight truncate">
                              {entry.name}
                            </h4>
                            <p className="mt-0.5 w-full text-[9px] font-medium leading-snug text-[#4E3520] line-clamp-2">
                              {entry.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}

              {/* Owned & Locked Helper Ghosts Section for Profile Ghost Avatar Selection */}
              {onSelectProfileAvatar && (
                <section data-testid="collection-helper-avatars-section" className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1 rounded-md border border-[#26160C] bg-[#4C2574] px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-[#FEF08A]">
                      <Sparkles className="h-3 w-3 text-[#FDE047]" aria-hidden="true" />
                      <span>Yardımcı Hayaletler (Profil Simgesi)</span>
                    </div>
                    <span className="font-mono-num text-[10px] font-bold text-[#6E4D2D]">
                      {helperAvatarOptions.filter((h) => h.unlocked).length}/{helperAvatarOptions.length}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                    {helperAvatarOptions.map((option) => {
                      const isActive = activeProfileAvatar.id === option.id;
                      if (!option.unlocked) {
                        return (
                          <article
                            key={option.id}
                            data-testid={`helper-avatar-card-${option.helperId}`}
                            data-unlocked="0"
                            aria-label={`Kilitli yardımcı hayalet: ${option.name}`}
                            className="relative flex flex-col justify-between rounded-xl border-[1.5px] border-[#8A6D48] bg-[#E2CFAA]/90 p-1.5 text-center select-none opacity-85"
                          >
                            <div className="flex items-center justify-between gap-0.5">
                              <span className="rounded bg-[#6E5639] px-1 py-[1px] text-[8px] font-extrabold text-[#F5E7C8]">
                                Kilitli
                              </span>
                              <Lock className="h-3 w-3 text-[#6B5032] shrink-0" aria-hidden="true" />
                            </div>
                            <div className="my-1.5 flex h-12 items-center justify-center rounded-lg border border-dashed border-[#A68B60] bg-[#CDB68B]/65">
                              <Lock className="h-4 w-4 text-[#5E4528] opacity-80" aria-hidden="true" />
                            </div>
                            <h4 className="text-[10px] font-extrabold text-[#533A20] leading-tight truncate">
                              {option.name}
                            </h4>
                            <p className="mt-0.5 text-[8.5px] font-semibold text-[#705536] truncate">
                              Mağazadan açılır
                            </p>
                          </article>
                        );
                      }

                      return (
                        <button
                          key={option.id}
                          type="button"
                          data-testid={`helper-avatar-card-${option.helperId}`}
                          data-unlocked="1"
                          onClick={() => openAvatarConfirmForHelperOption(option)}
                          className={`relative flex flex-col justify-between rounded-xl border-[1.5px] p-1.5 text-left transition cursor-pointer active:scale-[0.98] ${
                            isActive
                              ? 'ring-2 ring-[#7C3AED] border-[#7C3AED] bg-[#F5EEFF]'
                              : 'border-[#754D28] bg-[#FAF0D7] shadow-[0_2px_0_#754D28] hover:bg-[#FFF7E4]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-0.5 w-full">
                            <span className="rounded bg-[#4C2574] px-1 py-[1px] text-[8px] font-extrabold text-[#FEF08A]">
                              Sv.{option.helperLevel ?? 1}
                            </span>
                            {isActive && (
                              <span
                                data-testid={`helper-avatar-active-badge-${option.helperId}`}
                                className="rounded bg-[#6D28D9] px-1 py-[1px] text-[8px] font-black text-[#FEF08A]"
                              >
                                Profil
                              </span>
                            )}
                          </div>
                          <div className="my-1 flex h-12 w-full items-center justify-center rounded-lg border border-[#C7AD7B] bg-[#DFC797]/60 p-0.5">
                            <ProfileAvatarRenderer avatar={option} className="h-11 w-11" />
                          </div>
                          <h4 className="w-full text-[10px] font-extrabold text-[#2B1B10] leading-tight truncate">
                            {option.name}
                          </h4>
                          <span
                            className={`mt-1 inline-flex w-full items-center justify-center rounded-md px-1 py-0.5 text-[8.5px] font-black ${
                              isActive
                                ? 'bg-[#3B7A54] text-white'
                                : 'bg-[#6D28D9] text-[#FEF08A]'
                            }`}
                          >
                            {isActive ? 'Aktif Simge' : 'Profil Yap'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 2: GÜNLÜK GÖREVLER (5 ZORLUK UYUMLU)                        */}
          {/* =============================================================== */}
          {activeTab === 'quests' && (
            <div data-testid="progression-panel-quests" className="space-y-3">
              <div className="rounded-2xl border-2 border-[#6B4423] bg-[#E8D09E] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#2B1B10]">Günlük Görevler</h3>
                    <p className="text-[11px] font-semibold text-[#5C3D24]">
                      Aktif Zorluk:{' '}
                      <span className="font-extrabold text-[#24593E]">
                        {activeDiffProfile.label}
                      </span>{' '}
                      (hedefler zorluğa göre uyarlanır)
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 rounded-xl border border-[#6B4423] bg-[#FAF0D7] px-2.5 py-1 font-mono-num text-[11px] font-extrabold text-[#4A2F16]">
                    <Clock className="h-3.5 w-3.5 text-[#8B5D36]" aria-hidden="true" />
                    <span>{countdownText}</span>
                  </div>
                </div>
                <p className="mt-1.5 text-[10px] font-bold text-[#6E4D2D]">
                  Tarih: {progression.dailyDateKey} · İlerleme yalnızca gerçek oyun olaylarıyla
                  artar.
                </p>
                {onClaimAllDailyQuests && (() => {
                  const claimableDailyCount = dailyQuests.filter(
                    (q) => q.completed && !q.claimed
                  ).length;
                  return (
                    <div className="mt-2.5 flex justify-end">
                      <button
                        type="button"
                        data-testid="claim-all-daily-quests-btn"
                        disabled={claimableDailyCount <= 0 || isAdminTest}
                        onClick={() => {
                          const res = onClaimAllDailyQuests();
                          if (res.ok) {
                            flashNotice(
                              `${res.claimedCount} görev ödülü alındı: +${formatNumber(
                                res.totalGoldAwarded
                              )} Altın${
                                res.totalChestsAwarded > 0
                                  ? ` + ${res.totalChestsAwarded} Sandık`
                                  : ''
                              }`
                            );
                          } else if (res.error) {
                            flashNotice(res.error);
                          }
                        }}
                        className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#26160C] px-3.5 text-xs font-black tracking-wide transition whitespace-nowrap ${
                          claimableDailyCount > 0 && !isAdminTest
                            ? 'bg-gradient-to-b from-[#FDE047] via-[#F5B928] to-[#D98B14] text-[#26160C] shadow-[0_2px_0_#26160C] hover:brightness-105 active:translate-y-[1px] cursor-pointer'
                            : 'bg-[#D5C29B] text-[#7A6345] opacity-70 cursor-not-allowed'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          TÜM ÖDÜLLERİ AL
                          {claimableDailyCount > 0 ? ` (${claimableDailyCount})` : ''}
                        </span>
                      </button>
                    </div>
                  );
                })()}
              </div>

              <div className="space-y-2.5">
                {dailyQuests.map((quest) => {
                  const pct = Math.min(100, Math.round((quest.progress / quest.target) * 100));
                  return (
                    <article
                      key={quest.id}
                      data-testid={`daily-quest-card-${quest.id}`}
                      className={`rounded-2xl border-2 p-3 transition ${
                        quest.claimed
                          ? 'border-[#4D7C5F] bg-[#E6F1E3]'
                          : quest.completed
                          ? 'border-[#B47A14] bg-[#FFF5D4] shadow-[0_3px_0_#9E680D]'
                          : 'border-[#7D5731] bg-[#FAF0D7]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="text-xs sm:text-sm font-extrabold text-[#2B1B10]">
                            {quest.title}
                          </h4>
                          <p className="mt-0.5 text-[11px] font-semibold text-[#5C3D24]">
                            {quest.description}
                          </p>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span className="inline-flex items-center gap-1 rounded-lg border border-[#8B5D36] bg-[#FFF8E2] px-2 py-0.5 font-mono-num text-[11px] font-extrabold text-[#7B4B06]">
                            <ShopGoldCoinIcon className="h-3.5 w-3.5" />+{quest.rewardGold}
                          </span>
                          {quest.rewardChest && (
                            <span className="rounded-md bg-[#2A4A3B] px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#FDE68A]">
                              +1 {CHEST_DEFINITIONS[quest.rewardChest].name}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-center gap-2.5">
                        <div className="flex-1">
                          <div className="mb-1 flex justify-between font-mono-num text-[10.5px] font-extrabold text-[#53381E]">
                            <span>İlerleme</span>
                            <span>
                              {quest.progress} / {quest.target}
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full border border-[#6E4C2B] bg-[#DFC896]">
                            <div
                              className={`h-full transition-[width] duration-300 ${
                                quest.completed ? 'bg-[#3C8D5E]' : 'bg-[#C48928]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        {quest.claimed ? (
                          <span
                            data-testid={`daily-quest-claimed-${quest.id}`}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border-2 border-[#2D5E40] bg-[#3B7A54] px-3 text-[11px] font-extrabold text-white"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Alındı
                          </span>
                        ) : quest.completed ? (
                          <button
                            type="button"
                            data-testid={`daily-quest-claim-${quest.id}`}
                            onClick={() => {
                              const res = onClaimDailyQuest(quest.id);
                              if (res.ok) {
                                flashNotice(
                                  `Görev ödülü alındı: +${quest.rewardGold} Altın${
                                    quest.rewardChest
                                      ? ` + 1 ${CHEST_DEFINITIONS[quest.rewardChest].name}`
                                      : ''
                                  }`
                                );
                              } else if (res.error) {
                                flashNotice(res.error);
                              }
                            }}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border-2 border-[#26160C] bg-[#F5B928] px-3 text-[11px] font-black text-[#26160C] shadow-[0_2px_0_#26160C] transition hover:bg-[#FACC15] active:translate-y-[1px] cursor-pointer whitespace-nowrap"
                          >
                            Ödülü Al
                          </button>
                        ) : (
                          <span className="inline-flex min-h-[36px] items-center rounded-xl border border-[#B09265] bg-[#E8D5AC] px-2.5 text-[10.5px] font-bold text-[#6E5234] whitespace-nowrap">
                            Devam Ediyor
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {completedDailyHistory.length > 0 && (
                <section
                  data-testid="daily-quest-history-section"
                  className="rounded-2xl border-2 border-[#6B4423]/80 bg-[#EAD6AC] p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-extrabold text-[#2B1B10]">
                      Tamamlanan Görev Geçmişi
                    </h4>
                    <span className="rounded-lg bg-[#2A4236] px-2 py-0.5 font-mono-num text-[10px] font-extrabold text-[#FDE68A]">
                      {completedDailyHistory.length}
                    </span>
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1 pr-0.5">
                    {completedDailyHistory.slice(0, 12).map((entry) => (
                      <div
                        key={`${entry.instanceId}_${entry.completedAtMs}`}
                        data-testid={`daily-quest-history-item-${entry.instanceId}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#8B6842]/55 bg-[#F6E9C8] px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Check className="h-3 w-3 shrink-0 text-[#2E6B47]" aria-hidden="true" />
                            <span className="text-[11px] font-extrabold text-[#2B1B10] truncate">
                              {entry.title}
                            </span>
                          </div>
                          <p className="text-[10px] font-semibold text-[#5C3D24] truncate">
                            {entry.description}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono-num text-[10.5px] font-black text-[#7B4B06]">
                          +{entry.rewardGold} Altın
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 3: KALICI BAŞARIMLAR (TEK SEFERLİK ÖDÜLLER)                 */}
          {/* =============================================================== */}
          {activeTab === 'achievements' && (
            <div data-testid="progression-panel-achievements" className="space-y-3">
              <div className="rounded-2xl border-2 border-[#6B4423] bg-[#E8D09E] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#2B1B10]">Kalıcı Başarımlar</h3>
                    <p className="text-[11px] font-semibold text-[#5C3D24]">
                      Ödül alınca yeni başarım otomatik eklenir · Geçmişin kalıcı saklanır.
                    </p>
                  </div>
                  <span className="rounded-xl border-2 border-[#2B1B10] bg-[#2A4236] px-2.5 py-1 font-mono-num text-xs font-extrabold text-[#FDE68A] whitespace-nowrap">
                    {completedAchievementHistory.length} Tamamlandı
                  </span>
                </div>
                {onClaimAllAchievements && (() => {
                  const claimableAchCount = achievements.filter(
                    (a) => a.completed && !a.claimed
                  ).length;
                  return (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        data-testid="claim-all-achievements-btn"
                        disabled={claimableAchCount <= 0 || isAdminTest}
                        onClick={() => {
                          const res = onClaimAllAchievements();
                          if (res.ok) {
                            flashNotice(
                              `${res.claimedCount} başarım ödülü alındı: +${formatNumber(
                                res.totalGoldAwarded
                              )} Altın${
                                res.totalChestsAwarded > 0
                                  ? ` + ${res.totalChestsAwarded} Sandık`
                                  : ''
                              }`
                            );
                          } else if (res.error) {
                            flashNotice(res.error);
                          }
                        }}
                        className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#26160C] px-3.5 text-xs font-black tracking-wide transition whitespace-nowrap ${
                          claimableAchCount > 0 && !isAdminTest
                            ? 'bg-gradient-to-b from-[#FDE047] via-[#F5B928] to-[#D98B14] text-[#26160C] shadow-[0_2px_0_#26160C] hover:brightness-105 active:translate-y-[1px] cursor-pointer'
                            : 'bg-[#D5C29B] text-[#7A6345] opacity-70 cursor-not-allowed'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          TÜM ÖDÜLLERİ AL
                          {claimableAchCount > 0 ? ` (${claimableAchCount})` : ''}
                        </span>
                      </button>
                    </div>
                  );
                })()}
              </div>

              <div className="space-y-2.5">
                {achievements.map((ach) => {
                  const pct = Math.min(100, Math.round((ach.progress / ach.target) * 100));
                  return (
                    <article
                      key={ach.id}
                      data-testid={`achievement-card-${ach.id}`}
                      className={`rounded-2xl border-2 p-3 transition ${
                        ach.claimed
                          ? 'border-[#4D7C5F] bg-[#E6F1E3]'
                          : ach.completed
                          ? 'border-[#B47A14] bg-[#FFF5D4] shadow-[0_3px_0_#9E680D]'
                          : 'border-[#7D5731] bg-[#FAF0D7]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <div
                            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#26160C] ${
                              ach.completed ? 'bg-[#F5B928] text-[#26160C]' : 'bg-[#D7BE8E] text-[#664A2B]'
                            }`}
                          >
                            <Trophy className="h-4 w-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-xs sm:text-sm font-extrabold text-[#2B1B10]">
                              {ach.title}
                            </h4>
                            <p className="mt-0.5 text-[11px] font-semibold text-[#5C3D24]">
                              {ach.description}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span className="inline-flex items-center gap-1 rounded-lg border border-[#8B5D36] bg-[#FFF8E2] px-2 py-0.5 font-mono-num text-[11px] font-extrabold text-[#7B4B06]">
                            <ShopGoldCoinIcon className="h-3.5 w-3.5" />+{ach.rewardGold}
                          </span>
                          <span className="rounded-md bg-[#2A4A3B] px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#FDE68A]">
                            +1 {CHEST_DEFINITIONS[ach.rewardChest].name}
                          </span>
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-center gap-2.5">
                        <div className="flex-1">
                          <div className="mb-1 flex justify-between font-mono-num text-[10.5px] font-extrabold text-[#53381E]">
                            <span>Durum</span>
                            <span>
                              {ach.progress} / {ach.target}
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full border border-[#6E4C2B] bg-[#DFC896]">
                            <div
                              className={`h-full transition-[width] duration-300 ${
                                ach.completed ? 'bg-[#3C8D5E]' : 'bg-[#8F6538]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        {ach.claimed ? (
                          <span
                            data-testid={`achievement-claimed-${ach.id}`}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border-2 border-[#2D5E40] bg-[#3B7A54] px-3 text-[11px] font-extrabold text-white"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Tamamlandı
                          </span>
                        ) : ach.completed ? (
                          <button
                            type="button"
                            data-testid={`achievement-claim-${ach.id}`}
                            onClick={() => {
                              const res = onClaimAchievement(ach.id);
                              if (res.ok) {
                                flashNotice(
                                  `Başarım ödülü alındı: +${ach.rewardGold} Altın + 1 ${CHEST_DEFINITIONS[ach.rewardChest].name}`
                                );
                              } else if (res.error) {
                                flashNotice(res.error);
                              }
                            }}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border-2 border-[#26160C] bg-[#F5B928] px-3 text-[11px] font-black text-[#26160C] shadow-[0_2px_0_#26160C] transition hover:bg-[#FACC15] active:translate-y-[1px] cursor-pointer whitespace-nowrap"
                          >
                            Ödülü Al
                          </button>
                        ) : (
                          <span className="inline-flex min-h-[36px] items-center rounded-xl border border-[#B09265] bg-[#E8D5AC] px-2.5 text-[10.5px] font-bold text-[#6E5234] whitespace-nowrap">
                            Kilitli
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {completedAchievementHistory.length > 0 && (
                <section
                  data-testid="achievement-history-section"
                  className="rounded-2xl border-2 border-[#6B4423]/80 bg-[#EAD6AC] p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-extrabold text-[#2B1B10]">
                      Tamamlanan Başarım Geçmişi
                    </h4>
                    <span className="rounded-lg bg-[#2A4236] px-2 py-0.5 font-mono-num text-[10px] font-extrabold text-[#FDE68A]">
                      {completedAchievementHistory.length}
                    </span>
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1 pr-0.5">
                    {completedAchievementHistory.slice(0, 15).map((entry) => (
                      <div
                        key={`${entry.id}_${entry.completedAtMs}`}
                        data-testid={`achievement-history-item-${entry.id}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#8B6842]/55 bg-[#F6E9C8] px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Trophy className="h-3 w-3 shrink-0 text-[#9E680D]" aria-hidden="true" />
                            <span className="text-[11px] font-extrabold text-[#2B1B10] truncate">
                              {entry.title}
                            </span>
                          </div>
                          <p className="text-[10px] font-semibold text-[#5C3D24] truncate">
                            {entry.description}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono-num text-[10.5px] font-black text-[#7B4B06]">
                          +{entry.rewardGold} Altın
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 4: HAZİNE SANDIKLARI & SEVİYE 5/10/15/20 KİLOMETRE TAŞLARI  */}
          {/* =============================================================== */}
          {activeTab === 'chests' && (
            <div data-testid="progression-panel-chests" className="space-y-4">
              {/* Earned-only child-safe transparency banner */}
              <div className="flex items-center gap-2 rounded-2xl border-2 border-[#2E5E44] bg-[#DFEFE2] px-3 py-2 text-[11px] font-extrabold text-[#1E4731]">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#266745]" aria-hidden="true" />
                <span>
                  Sandıklar gerçek parayla veya rastgele satın alınamaz — yalnızca oynayarak
                  kazanılır ve tüm olasılıklar şeffaftır.
                </span>
              </div>

              {/* 3 Treasure Chest Cards */}
              <div className="space-y-2.5">
                {CHEST_TYPE_ORDER.map((chestType) => {
                  const def = CHEST_DEFINITIONS[chestType];
                  const owned = progression.chests[chestType] ?? 0;

                  return (
                    <article
                      key={chestType}
                      data-testid={`chest-card-${chestType}`}
                      className="rounded-2xl border-2 border-[#754D28] bg-[#FAF0D7] p-3 shadow-[0_3px_0_#754D28]"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-[#C7AD7B] bg-[#EAD4A5]">
                          <TreasureChestArt type={chestType} className="h-14 w-14" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-sm font-extrabold text-[#2B1B10]">{def.name}</h4>
                            <span
                              data-testid={`chest-count-${chestType}`}
                              className="rounded-lg border border-[#26160C] bg-[#364F43] px-2 py-0.5 font-mono-num text-[11px] font-extrabold text-[#FDE68A]"
                            >
                              Eldeki: {owned}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] font-semibold text-[#5C3D24]">
                            {def.subtitle}
                          </p>
                          <div className="mt-2 flex items-start justify-between gap-2">
                            <span className="text-[10px] font-bold text-[#6F5334] pt-1">
                              {def.earnSourcesText}
                            </span>
                            <div className="flex flex-col items-end gap-1.5 shrink-0">
                              <button
                                type="button"
                                data-testid={`open-chest-btn-${chestType}`}
                                disabled={owned <= 0 || (isAdminTest && !adminSandboxFreeBuy) || chestAnimStage !== 'idle'}
                                onClick={() => handleTriggerOpenChest(chestType)}
                                className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border-2 border-[#26160C] px-3.5 text-xs font-black transition whitespace-nowrap ${
                                  owned > 0 && (!isAdminTest || adminSandboxFreeBuy) && chestAnimStage === 'idle'
                                    ? 'bg-[#F5B928] text-[#26160C] shadow-[0_2px_0_#26160C] hover:bg-[#FACC15] active:translate-y-[1px] cursor-pointer'
                                    : 'bg-[#D5C29B] text-[#7A6345] opacity-70 cursor-not-allowed'
                                }`}
                              >
                                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Sandığı Aç</span>
                              </button>
                              {onOpenAllChests && (
                                <button
                                  type="button"
                                  data-testid={`open-all-chest-btn-${chestType}`}
                                  disabled={owned <= 0 || (isAdminTest && !adminSandboxFreeBuy) || chestAnimStage !== 'idle'}
                                  onClick={() => handleTriggerOpenAllChests(chestType)}
                                  className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-xl border-2 border-[#26160C] px-3 text-[11px] font-black transition whitespace-nowrap ${
                                    owned > 0 && (!isAdminTest || adminSandboxFreeBuy) && chestAnimStage === 'idle'
                                      ? 'bg-[#2F6A4A] text-[#FEF3C7] shadow-[0_2px_0_#1A3D2A] hover:bg-[#3A7D58] active:translate-y-[1px] cursor-pointer'
                                      : 'bg-[#D5C29B] text-[#7A6345] opacity-70 cursor-not-allowed'
                                  }`}
                                >
                                  <Gift className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  <span>TÜMÜNÜ AÇ{owned > 0 ? ` (${owned})` : ''}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Transparent Drop Probabilities Table */}
                      <div className="mt-2.5 rounded-xl border border-[#D4BC8B] bg-[#EFE0BC] px-2.5 py-2">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#624324]">
                          Şeffaf Ödül Olasılıkları (%100)
                        </div>
                        <div className="mt-1 space-y-1 text-[10.5px]">
                          {def.dropTable.map((row) => (
                            <div
                              key={row.category}
                              className="flex items-baseline justify-between gap-2 border-b border-[#DCC598]/70 pb-0.5"
                            >
                              <span className="font-bold text-[#3D2816]">
                                {row.label}
                              </span>
                              <span className="font-mono-num font-black text-[#265D3F] shrink-0">
                                %{row.chancePercent}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </article>
                  );
                })}

                {/* Owned Premium Shop Chest Cards (Nadir Eşya & Haftalık Özel Sandık) */}
                {crystalWallet &&
                  (['rare_item', 'weekly_special'] as const).map((premiumType) => {
                    const owned = crystalWallet.premiumChests[premiumType] ?? 0;
                    if (owned <= 0) return null;
                    const offer = SHOP_CHEST_OFFERS.find((o) => o.chestType === premiumType);
                    const dropTable = PREMIUM_CHEST_DROP_TABLES[premiumType];
                    return (
                      <article
                        key={premiumType}
                        data-testid={`chest-card-${premiumType}`}
                        className="rounded-2xl border-2 border-[#265D3F] bg-[#FAF0D7] p-3 shadow-[0_3px_0_#265D3F]"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-[#34D399]/60 bg-[#0F2924] p-1">
                            <ShopChestArt chestType={premiumType} className="h-14 w-14" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-sm font-extrabold text-[#2B1B10]">
                                {offer?.name ?? (premiumType === 'rare_item' ? 'Nadir Eşya Sandığı' : 'Haftalık Özel Sandık')}
                              </h4>
                              <span
                                data-testid={`chest-count-${premiumType}`}
                                className="rounded-lg border border-[#26160C] bg-[#24593E] px-2 py-0.5 font-mono-num text-[11px] font-extrabold text-[#FDE68A]"
                              >
                                Eldeki: {owned}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] font-semibold text-[#5C3D24]">
                              {offer?.subtitle ?? 'Yüksek değerli sihirli eşya ve ödüller içerir.'}
                            </p>
                            <div className="mt-2 flex items-start justify-end gap-2">
                              <div className="flex flex-col items-end gap-1.5 shrink-0">
                                {onOpenPremiumChest && (
                                  <button
                                    type="button"
                                    data-testid={`open-chest-btn-${premiumType}`}
                                    disabled={owned <= 0 || (isAdminTest && !adminSandboxFreeBuy) || chestAnimStage !== 'idle'}
                                    onClick={() => handleTriggerOpenPremiumChest(premiumType, false)}
                                    className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border-2 border-[#26160C] px-3.5 text-xs font-black transition whitespace-nowrap ${
                                      owned > 0 && (!isAdminTest || adminSandboxFreeBuy) && chestAnimStage === 'idle'
                                        ? 'bg-[#F5B928] text-[#26160C] shadow-[0_2px_0_#26160C] hover:bg-[#FACC15] active:translate-y-[1px] cursor-pointer'
                                        : 'bg-[#D5C29B] text-[#7A6345] opacity-70 cursor-not-allowed'
                                    }`}
                                  >
                                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Sandığı Aç</span>
                                  </button>
                                )}
                                {onOpenAllPremiumChestsOfType && (
                                  <button
                                    type="button"
                                    data-testid={`open-all-chest-btn-${premiumType}`}
                                    disabled={owned <= 0 || (isAdminTest && !adminSandboxFreeBuy) || chestAnimStage !== 'idle'}
                                    onClick={() => handleTriggerOpenPremiumChest(premiumType, true)}
                                    className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-xl border-2 border-[#26160C] px-3 text-[11px] font-black transition whitespace-nowrap ${
                                      owned > 0 && (!isAdminTest || adminSandboxFreeBuy) && chestAnimStage === 'idle'
                                        ? 'bg-[#2F6A4A] text-[#FEF3C7] shadow-[0_2px_0_#1A3D2A] hover:bg-[#3A7D58] active:translate-y-[1px] cursor-pointer'
                                        : 'bg-[#D5C29B] text-[#7A6345] opacity-70 cursor-not-allowed'
                                    }`}
                                  >
                                    <Gift className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    <span>TÜMÜNÜ AÇ{owned > 0 ? ` (${owned})` : ''}</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="mt-2.5 rounded-xl border border-[#D4BC8B] bg-[#EFE0BC] px-2.5 py-2">
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#624324]">
                            Şeffaf Ödül Olasılıkları (%100)
                          </div>
                          <div className="mt-1 space-y-1 text-[10.5px]">
                            {dropTable.map((row) => (
                              <div
                                key={row.label}
                                className="flex items-baseline justify-between gap-2 border-b border-[#DCC598]/70 pb-0.5"
                              >
                                <span className="font-bold text-[#3D2816]">{row.label}</span>
                                <span className="font-mono-num font-black text-[#265D3F] shrink-0">
                                  %{row.chancePercent}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </article>
                    );
                  })}

                {/* Global "Tüm Sandıkları Aç" when > 3 total chests span multiple chest types */}
                {totalOwnedChests >= BULK_CHEST_MIN_COUNT &&
                  chestTypesWithInventory > 1 &&
                  onOpenAllChests && (
                    <div className="rounded-2xl border-2 border-[#265D3F] bg-[#DFEFE2] p-2.5 flex items-center justify-between gap-2 shadow-[0_2px_0_#265D3F]">
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#193F2B]">
                          Toplam {totalOwnedChests} Açılabilir Sandık
                        </p>
                        <p className="text-[10px] font-semibold text-[#2E5E44]">
                          Her sandık kendi ödül oranıyla tek tek açılır.
                        </p>
                      </div>
                      <button
                        type="button"
                        data-testid="open-all-chests-global-btn"
                        disabled={(isAdminTest && !adminSandboxFreeBuy) || chestAnimStage !== 'idle'}
                        onClick={() => handleTriggerOpenAllChests(undefined)}
                        className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border-2 border-[#26160C] px-3.5 text-xs font-black transition whitespace-nowrap ${
                          (!isAdminTest || adminSandboxFreeBuy) && chestAnimStage === 'idle'
                            ? 'bg-[#2F6A4A] text-[#FEF3C7] shadow-[0_2px_0_#1A3D2A] hover:bg-[#3A7D58] active:translate-y-[1px] cursor-pointer'
                            : 'bg-[#B5C4BA] text-[#5B6B61] opacity-70 cursor-not-allowed'
                        }`}
                      >
                        <Gift className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Tüm Sandıkları Aç</span>
                      </button>
                    </div>
                  )}
              </div>

              {/* Per-Difficulty Level 5 / 10 / 15 / 20 Milestones */}
              <section
                data-testid="milestones-section"
                className="rounded-2xl border-2 border-[#6B4423] bg-[#EBD5A6] p-3 space-y-2.5"
              >
                <div>
                  <h3 className="text-sm font-extrabold text-[#2B1B10]">
                    Seviye 5 · 10 · 15 · 20 Kilometre Taşları
                  </h3>
                  <p className="text-[11px] font-semibold text-[#5C3D24]">
                    Her zorluğun tamamlama kaydı ayrı tutulur ve her ödül tek seferliktir.
                  </p>
                </div>

                {/* 3-Difficulty Switcher */}
                <div
                  role="tablist"
                  aria-label="Kilometre taşı zorluk seçimi"
                  className="grid grid-cols-3 gap-1.5"
                >
                  {ACTIVE_DIFFICULTY_ORDER.map((diffId) => {
                    const prof = DIFFICULTY_PROFILES[diffId];
                    const selected = milestoneDiff === diffId;
                    const claimableCount = getLevelMilestonesView(progression, diffId).filter(
                      (m) => m.unlocked && !m.claimed
                    ).length;

                    return (
                      <button
                        key={diffId}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        data-testid={`milestone-diff-${diffId}`}
                        onClick={() => setMilestoneDiff(diffId)}
                        className={`relative min-h-[34px] rounded-lg border-2 border-[#26160C] px-1 text-[10px] font-extrabold transition cursor-pointer ${
                          selected
                            ? 'bg-[#2B4639] text-[#FDE68A]'
                            : 'bg-[#FAF0D7] text-[#4E3520] hover:bg-[#FFF8E6]'
                        }`}
                      >
                        <span className="truncate">{prof.label}</span>
                        {claimableCount > 0 && (
                          <span className="absolute -right-1 -top-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#EF4444] px-0.5 font-mono-num text-[8.5px] font-black text-white">
                            {claimableCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-2">
                  {milestones.map((m) => (
                    <div
                      key={`${m.difficulty}-${m.level}`}
                      data-testid={`milestone-row-${m.difficulty}-${m.level}`}
                      className={`flex items-center justify-between gap-2 rounded-xl border-2 px-2.5 py-2 ${
                        m.claimed
                          ? 'border-[#4D7C5F] bg-[#E6F1E3]'
                          : m.unlocked
                          ? 'border-[#B47A14] bg-[#FFF5D4]'
                          : 'border-[#B5986B] bg-[#F7E9C8]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-md bg-[#6B4423] px-1.5 py-0.5 font-mono-num text-[10px] font-black text-[#FDE68A]">
                            SV. {m.level}
                          </span>
                          <span className="text-xs font-extrabold text-[#2B1B10] truncate">
                            {CHEST_DEFINITIONS[m.rewardChest].name}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] font-semibold text-[#5C3D24]">
                          {m.distinctRewardNote}
                        </p>
                      </div>

                      {m.claimed ? (
                        <span
                          data-testid={`milestone-claimed-${m.difficulty}-${m.level}`}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#2D5E40] bg-[#3B7A54] px-2.5 text-[10.5px] font-extrabold text-white shrink-0"
                        >
                          <Check className="h-3 w-3" aria-hidden="true" />
                          Alındı
                        </span>
                      ) : m.unlocked ? (
                        <button
                          type="button"
                          data-testid={`milestone-claim-${m.difficulty}-${m.level}`}
                          onClick={() => {
                            const res = onClaimMilestone(m.difficulty, m.level);
                            if (res.ok) {
                              flashNotice(
                                `${DIFFICULTY_PROFILES[m.difficulty].label} Seviye ${m.level} ödülü alındı: +1 ${CHEST_DEFINITIONS[m.rewardChest].name}`
                              );
                            } else if (res.error) {
                              flashNotice(res.error);
                            }
                          }}
                          className="inline-flex min-h-[32px] items-center rounded-lg border-2 border-[#26160C] bg-[#F5B928] px-2.5 text-[10.5px] font-black text-[#26160C] shadow-[0_2px_0_#26160C] hover:bg-[#FACC15] active:translate-y-[1px] cursor-pointer shrink-0"
                        >
                          Ödülü Al
                        </button>
                      ) : (
                        <span className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#B09265] bg-[#E8D5AC] px-2 text-[10px] font-bold text-[#6E5234] shrink-0">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          Kilitli
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>

        {/* =============================================================== */}
        {/* UNLOCKED GHOST FULL DETAIL OVERLAY (REAL IN-GAME LEVEL INFO)    */}
        {/* =============================================================== */}
        {activeTab === 'collection' &&
          selectedCollectionEntry &&
          isCollectionEntryDiscovered(
            progression,
            selectedCollectionEntry,
            'all'
          ) && (() => {
            const entry = selectedCollectionEntry;
            const rec = progression.collection[entry.id];
            const caught = rec?.caughtCount ?? 0;
            const seen = rec?.encounteredCount ?? 0;
            const hasGoldCrest = Boolean(rec?.goldCrestUnlocked);
            return (
              <div
                data-testid="collection-detail-overlay"
                className="absolute inset-0 z-25 flex items-center justify-center bg-[#140C07]/75 p-4 backdrop-blur-[2px]"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setSelectedCollectionEntry(null);
                }}
              >
                <div className="w-full max-w-[330px] rounded-2xl border-[2.5px] border-[#26160C] bg-gradient-to-b from-[#FAF0D7] to-[#E9D19E] p-3.5 text-[#2B1B10] shadow-[0_18px_42px_rgba(0,0,0,0.7)]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        data-testid="collection-detail-level"
                        className={`rounded-md px-2 py-0.5 font-mono-num text-[10px] font-extrabold ${
                          entry.isBoss
                            ? 'bg-[#6F2D19] text-[#FDE68A]'
                            : 'bg-[#2B4639] text-[#ECFDF5]'
                        }`}
                      >
                        {entry.isBoss ? `Seviye ${entry.unlockLevel} · BOSS` : `Seviye ${entry.unlockLevel}`}
                      </span>
                      {hasGoldCrest && (
                        <span className="inline-flex items-center gap-0.5 rounded-md border border-[#925E0A] bg-[#FDE047] px-1.5 py-0.5 text-[9.5px] font-black text-[#452605]">
                          <Award className="h-3 w-3" aria-hidden="true" />
                          Altın Rozet
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      data-testid="collection-detail-close-btn"
                      onClick={() => setSelectedCollectionEntry(null)}
                      aria-label="Hayalet detayını kapat"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#6B4423] bg-[#E5CCA0] text-[#2B1B10] hover:bg-[#F3DFB8] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="mt-2.5 flex items-center gap-3">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border-2 border-[#B89B67] bg-[#DFC797]/75 p-1">
                      <SwampGhostSprite
                        kind={entry.kind}
                        className="h-14 w-14"
                        ariaLabel={entry.name}
                      />
                    </div>
                    <div className="min-w-0">
                      <h4
                        data-testid="collection-detail-name"
                        className="font-display text-base font-extrabold text-[#2B1B10] leading-tight"
                      >
                        {entry.name}
                      </h4>
                      <p className="mt-0.5 text-[11px] font-bold text-[#5E4226]">{entry.tapHint}</p>
                      <p className="mt-0.5 font-mono-num text-[10.5px] font-extrabold text-[#24593E]">
                        {entry.isBoss
                          ? caught > 0
                            ? `Zafer: ${caught}`
                            : 'Karşılaşıldı'
                          : `Görüldü: ${seen} · Yakalandı: ${caught}`}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 rounded-xl border border-[#C7AD7B] bg-[#FFF8E6]/85 px-3 py-2">
                    <p
                      data-testid="collection-detail-description"
                      className="text-xs font-semibold leading-relaxed text-[#3E2916]"
                    >
                      {entry.description}
                    </p>
                  </div>

                  {onSelectProfileAvatar && (() => {
                    const avatarId = makeCollectionAvatarId(entry.id);
                    const isCurrentAvatar = activeProfileAvatar.id === avatarId;
                    return (
                      <button
                        type="button"
                        data-testid="collection-detail-select-avatar-btn"
                        onClick={() => {
                          if (isCurrentAvatar) {
                            setSelectedCollectionEntry(null);
                            return;
                          }
                          setSelectedCollectionEntry(null);
                          openAvatarConfirmForCollectionEntry(entry);
                        }}
                        className={`mt-3 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border-2 px-3 text-xs font-black transition cursor-pointer ${
                          isCurrentAvatar
                            ? 'border-[#2D5E40] bg-[#3B7A54] text-white hover:brightness-105'
                            : 'border-[#26160C] bg-[#6D28D9] text-[#FEF08A] shadow-[0_3px_0_#26160C] hover:bg-[#7C3AED] active:translate-y-[1px]'
                        }`}
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {isCurrentAvatar ? 'Aktif Profil Simgesi' : 'Profil Simgesi Yap'}
                        </span>
                      </button>
                    );
                  })()}
                </div>
              </div>
            );
          })()}

        {/* =============================================================== */}
        {/* COMPACT PROFILE AVATAR CONFIRMATION DIALOG                      */}
        {/* =============================================================== */}
        {pendingAvatarConfirm && (
          <div
            data-testid="avatar-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="avatar-confirm-title"
            className="absolute inset-0 z-40 flex items-center justify-center bg-[#090512]/78 p-4 backdrop-blur-[2px]"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setPendingAvatarConfirm(null);
              }
            }}
          >
            <div className="w-full max-w-[320px] rounded-2xl border-[2.5px] border-[#E7BC5C] bg-gradient-to-b from-[#3B1E62] via-[#281344] to-[#1A0C2E] p-4 sm:p-5 text-center text-[#FAF0D7] shadow-[0_20px_48px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,232,174,0.3)]">
              <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-2xl border-2 border-[#E7BC5C]/85 bg-[radial-gradient(circle_at_50%_40%,#244F5A_0%,#152C38_65%,#0D1824_100%)] p-2 shadow-[0_8px_22px_rgba(0,0,0,0.55),inset_0_1px_8px_rgba(253,230,138,0.18)]">
                <ProfileAvatarRenderer
                  avatar={pendingAvatarConfirm.previewAvatar}
                  className="h-24 w-24"
                />
              </div>

              <h4
                id="avatar-confirm-title"
                data-testid="avatar-confirm-name"
                className="mt-3 font-display text-lg font-extrabold tracking-wide text-[#FDE68A] drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)]"
              >
                {pendingAvatarConfirm.name}
              </h4>

              <p
                data-testid="avatar-confirm-message"
                className="mt-1.5 text-xs sm:text-[13px] font-semibold leading-snug text-[#EFE3FF]"
              >
                Bu hayaleti profil resmin yapmak istiyor musun?
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="avatar-confirm-cancel-btn"
                  onClick={() => setPendingAvatarConfirm(null)}
                  className="inline-flex h-[44px] w-full items-center justify-center rounded-xl border-2 border-[#C8964C]/75 bg-gradient-to-b from-[#331A54] to-[#200E36] px-3 text-[13px] font-extrabold text-[#EFE3FF] shadow-[0_3px_0_#120720] transition hover:brightness-110 active:translate-y-[1px] cursor-pointer"
                >
                  Vazgeç
                </button>

                <SwampButton
                  variant="confirm"
                  data-testid="avatar-confirm-ok-btn"
                  onClick={() =>
                    handleChooseProfileAvatar(
                      pendingAvatarConfirm.avatarId,
                      pendingAvatarConfirm.name
                    )
                  }
                  className="w-full !min-w-0 !h-[44px]"
                  textClassName="!text-[13px]"
                >
                  Tamam
                </SwampButton>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* INTERACTIVE CHEST OPENING ANIMATION & REWARD REVEAL OVERLAY     */}
        {/* =============================================================== */}
        {chestAnimStage !== 'idle' &&
          openingChestType &&
          (lastOutcome || lastBulkOutcome || lastPremiumReveal) && (
            <div
              data-testid="chest-open-overlay"
              className="absolute inset-0 z-30 flex items-center justify-center bg-[#140C07]/88 p-4 backdrop-blur-xs"
            >
              <div className="w-full max-w-[350px] max-h-[82dvh] overflow-y-auto rounded-3xl border-[3px] border-[#26160C] bg-gradient-to-b from-[#FAF0D7] to-[#E6CE9B] p-4 sm:p-5 text-center shadow-[0_20px_50px_rgba(0,0,0,0.75)]">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#7A4E1E]">
                  {openingChestType === 'all'
                    ? 'TÜM SANDIKLAR'
                    : openingChestType === 'rare_item' || openingChestType === 'weekly_special'
                    ? lastPremiumReveal?.chestLabel ?? 'ÖZEL SANDIK'
                    : CHEST_DEFINITIONS[openingChestType].name}
                </p>

                {chestAnimStage === 'shaking' ? (
                  <div className="my-6 flex flex-col items-center">
                    <div className="swamp-chest-shake">
                      {openingChestType === 'rare_item' || openingChestType === 'weekly_special' ? (
                        <ShopChestArt chestType={openingChestType} className="h-28 w-28" />
                      ) : (
                        <TreasureChestArt
                          type={openingChestType === 'all' ? 'gold' : openingChestType}
                          opened={false}
                          className="h-28 w-28"
                        />
                      )}
                    </div>
                    <p className="mt-4 font-display text-lg font-extrabold text-[#2B1B10]">
                      {lastBulkOutcome
                        ? `${lastBulkOutcome.openedCount} Sandık Açılıyor...`
                        : 'Sandık Açılıyor...'}
                    </p>
                  </div>
                ) : lastPremiumReveal ? (
                  <div data-testid="chest-premium-reward-reveal" className="swamp-chest-reveal">
                    <div className="my-2.5 flex flex-col items-center">
                      <ShopChestArt
                        chestType={
                          openingChestType === 'weekly_special' ? 'weekly_special' : 'rare_item'
                        }
                        className="h-16 w-16"
                      />
                    </div>
                    <h3
                      data-testid="chest-reward-headline"
                      className="font-display text-lg sm:text-xl font-extrabold text-[#2B1B10]"
                    >
                      {lastPremiumReveal.chestLabel} Açıldı!
                    </h3>
                    <p className="mt-1 text-[11px] font-semibold text-[#5C3D24]">
                      {lastPremiumReveal.summary}
                    </p>
                    <div className="mt-3 space-y-2 text-left">
                      {lastPremiumReveal.goldWon > 0 && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#C4A566] bg-[#FFF8E4] px-3 py-2">
                          <div className="flex items-center gap-2">
                            <ShopGoldCoinIcon className="h-6 w-6 shrink-0" />
                            <span className="text-xs font-extrabold text-[#2B1B10]">
                              Toplam Altın
                            </span>
                          </div>
                          <span className="font-mono-num text-sm font-black text-[#9A5B06]">
                            +{formatNumber(lastPremiumReveal.goldWon)}
                          </span>
                        </div>
                      )}
                      {lastPremiumReveal.crystalsWon > 0 && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#34D399]/60 bg-[#E6F8F1] px-3 py-2">
                          <div className="flex items-center gap-2">
                            <SwampCrystalIcon className="h-6 w-6 shrink-0" />
                            <span className="text-xs font-extrabold text-[#064E3B]">
                              Bataklık Kristali
                            </span>
                          </div>
                          <span className="font-mono-num text-sm font-black text-[#047857]">
                            +{formatNumber(lastPremiumReveal.crystalsWon)}
                          </span>
                        </div>
                      )}
                      {lastPremiumReveal.itemsWon.length > 0 && (
                        <div className="rounded-xl border border-[#C4A566] bg-[#FFF8E4] p-2 space-y-1">
                          {lastPremiumReveal.itemsWon.map((it) => (
                            <div
                              key={it.name}
                              className="flex items-center justify-between gap-2 rounded-lg bg-[#F5E6C3]/80 px-2 py-1"
                            >
                              <span className="text-xs font-extrabold text-[#2B1B10] truncate">
                                {it.name}
                              </span>
                              <span className="font-mono-num text-xs font-black text-[#24593E] shrink-0">
                                x{it.count}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      data-testid="chest-reward-close-btn"
                      onClick={handleCloseChestReveal}
                      className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border-2 border-[#26160C] bg-[#F5B928] px-5 text-sm font-black text-[#26160C] shadow-[0_3px_0_#26160C] transition hover:bg-[#FACC15] active:translate-y-[1px] cursor-pointer"
                    >
                      Harika!
                    </button>
                  </div>
                ) : lastBulkOutcome ? (
                  <div data-testid="chest-bulk-reward-reveal" className="swamp-chest-reveal">
                    <div className="my-2.5 flex flex-col items-center">
                      <TreasureChestArt
                        type={
                          openingChestType === 'all' ||
                          openingChestType === 'rare_item' ||
                          openingChestType === 'weekly_special'
                            ? 'gold'
                            : openingChestType
                        }
                        opened
                        className="h-16 w-16"
                      />
                    </div>

                    <h3
                      data-testid="chest-reward-headline"
                      className="font-display text-lg sm:text-xl font-extrabold text-[#2B1B10]"
                    >
                      {lastBulkOutcome.headline}
                    </h3>
                    <p className="mt-1 text-[11px] font-semibold text-[#5C3D24]">
                      {lastBulkOutcome.subtext}
                    </p>

                    {/* Aggregated Bulk Rewards Breakdown */}
                    <div className="mt-3 space-y-2 text-left">
                      {lastBulkOutcome.totalGoldAwarded > 0 && (
                        <div
                          data-testid="bulk-reward-gold"
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#C4A566] bg-[#FFF8E4] px-3 py-2"
                        >
                          <div className="flex items-center gap-2">
                            <ShopGoldCoinIcon className="h-6 w-6 shrink-0" />
                            <span className="text-xs font-extrabold text-[#2B1B10]">
                              Toplam Altın
                            </span>
                          </div>
                          <span className="font-mono-num text-sm font-black text-[#9A5B06]">
                            +{formatNumber(lastBulkOutcome.totalGoldAwarded)}
                          </span>
                        </div>
                      )}

                      {lastBulkOutcome.itemsAwarded.length > 0 && (
                        <div
                          data-testid="bulk-reward-items"
                          className="rounded-xl border border-[#C4A566] bg-[#FFF8E4] p-2 space-y-1.5"
                        >
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#7A4E1E] px-1">
                            Kazanılan Eşyalar
                          </div>
                          {lastBulkOutcome.itemsAwarded.map(({ item, count }) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-2 rounded-lg bg-[#F5E6C3]/80 px-2 py-1"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <ShopItemArt itemId={item.id} className="h-7 w-7 shrink-0" />
                                <span className="text-xs font-extrabold text-[#2B1B10] truncate">
                                  {item.name}
                                </span>
                              </div>
                              <span className="font-mono-num text-xs font-black text-[#24593E] shrink-0">
                                x{count}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {lastBulkOutcome.collectionCrestsAwarded.length > 0 && (
                        <div className="rounded-xl border border-[#C4A566] bg-[#FFF8E4] p-2 space-y-1">
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#7A4E1E] px-1">
                            Altın Koleksiyon Rozetleri
                          </div>
                          {lastBulkOutcome.collectionCrestsAwarded.map((entry) => (
                            <div
                              key={entry.id}
                              className="flex items-center gap-2 rounded-lg bg-[#F5E6C3]/80 px-2 py-1"
                            >
                              <SwampGhostSprite
                                kind={entry.kind}
                                className="h-7 w-7 shrink-0"
                                ariaLabel={entry.name}
                              />
                              <span className="text-xs font-extrabold text-[#2B1B10] truncate">
                                {entry.name}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      data-testid="chest-reward-close-btn"
                      onClick={handleCloseChestReveal}
                      className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border-2 border-[#26160C] bg-[#F5B928] px-5 text-sm font-black text-[#26160C] shadow-[0_3px_0_#26160C] transition hover:bg-[#FACC15] active:translate-y-[1px] cursor-pointer"
                    >
                      Harika!
                    </button>
                  </div>
                ) : lastOutcome &&
                  (openingChestType === 'normal' ||
                    openingChestType === 'gold' ||
                    openingChestType === 'special') ? (
                  <div data-testid="chest-reward-reveal" className="swamp-chest-reveal">
                    <div className="my-3 flex flex-col items-center">
                      <TreasureChestArt type={openingChestType} opened className="h-20 w-20" />

                      {/* Revealed Reward Graphic */}
                      <div className="mt-2 flex h-24 w-24 items-center justify-center rounded-2xl border-2 border-[#A67827] bg-[#FFF8E4] p-2 shadow-inner">
                        {lastOutcome.itemAwarded ? (
                          <ShopItemArt itemId={lastOutcome.itemAwarded.id} className="h-20 w-20" />
                        ) : lastOutcome.collectionEntryAwarded ? (
                          <SwampGhostSprite
                            kind={lastOutcome.collectionEntryAwarded.kind}
                            className="h-20 w-20"
                            ariaLabel={lastOutcome.collectionEntryAwarded.name}
                          />
                        ) : (
                          <ShopGoldCoinIcon className="h-16 w-16" />
                        )}
                      </div>
                    </div>

                    <h3
                      data-testid="chest-reward-headline"
                      className="font-display text-xl font-extrabold text-[#2B1B10]"
                    >
                      {lastOutcome.headline}
                    </h3>
                    <p className="mt-1 text-xs font-semibold text-[#5C3D24]">
                      {lastOutcome.subtext}
                    </p>

                    <button
                      type="button"
                      data-testid="chest-reward-close-btn"
                      onClick={handleCloseChestReveal}
                      className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border-2 border-[#26160C] bg-[#F5B928] px-5 text-sm font-black text-[#26160C] shadow-[0_3px_0_#26160C] transition hover:bg-[#FACC15] active:translate-y-[1px] cursor-pointer"
                    >
                      Harika!
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          )}
      </div>
    </div>
  );
}
