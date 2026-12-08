import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Check,
  Clock,
  Crown,
  Gift,
  Lock,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  DIFFICULTY_ORDER,
  DIFFICULTY_PROFILES,
  type DifficultyId,
} from '../game/difficulty';
import {
  CHEST_DEFINITIONS,
  CHEST_TYPE_ORDER,
  COLLECTION_CATALOG,
  COLLECTION_GROUP_LABELS,
  type ChestOpenOutcome,
  type CollectionGroupId,
  countClaimableProgressionBadges,
  getAchievementsView,
  getDailyQuestsView,
  getLevelMilestonesView,
  getReachedLevelForDifficulty,
  getUnlockedCollectionCount,
  isCollectionEntryDiscovered,
  type MilestoneLevel,
  type ProgressionState,
  type TreasureChestType,
} from '../game/progressionSystem';
import { ShopGoldCoinIcon, ShopItemArt } from './ShopItemArt';
import { SwampGhostSprite } from './SwampGhostSprite';

export type ProgressionHubTab = 'collection' | 'quests' | 'achievements' | 'chests';

interface ProgressionHubModalProps {
  open: boolean;
  initialTab?: ProgressionHubTab;
  progression: ProgressionState;
  goldBalance: number;
  selectedDifficulty: DifficultyId;
  isAdminTest?: boolean;
  onClaimDailyQuest: (questId: string) => { ok: boolean; error?: string };
  onClaimAchievement: (achievementId: string) => { ok: boolean; error?: string };
  onClaimMilestone: (
    difficulty: DifficultyId,
    level: MilestoneLevel
  ) => { ok: boolean; error?: string };
  onOpenChest: (chestType: TreasureChestType) => ChestOpenOutcome;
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
  progression,
  goldBalance,
  selectedDifficulty,
  isAdminTest = false,
  onClaimDailyQuest,
  onClaimAchievement,
  onClaimMilestone,
  onOpenChest,
  onClose,
}: ProgressionHubModalProps) {
  const [activeTab, setActiveTab] = useState<ProgressionHubTab>(initialTab);
  const [milestoneDiff, setMilestoneDiff] = useState<DifficultyId>(selectedDifficulty);
  const [collectionDiffFilter, setCollectionDiffFilter] = useState<DifficultyId | 'all'>('all');
  const [notice, setNotice] = useState<string | null>(null);
  const [chestAnimStage, setChestAnimStage] = useState<'idle' | 'shaking' | 'revealed'>('idle');
  const [openingChestType, setOpeningChestType] = useState<TreasureChestType | null>(null);
  const [lastOutcome, setLastOutcome] = useState<ChestOpenOutcome | null>(null);
  const [countdownText, setCountdownText] = useState<string>(() => getCountdownToLocalMidnight());

  const noticeTimerRef = useRef<number | null>(null);
  const chestTimerRef = useRef<number | null>(null);
  const chestOpenLockRef = useRef<boolean>(false);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setMilestoneDiff(selectedDifficulty);
      setCollectionDiffFilter('all');
      setNotice(null);
      setCountdownText(getCountdownToLocalMidnight());
      chestOpenLockRef.current = false;
    } else {
      setChestAnimStage('idle');
      setOpeningChestType(null);
      setLastOutcome(null);
      chestOpenLockRef.current = false;
    }
  }, [open, initialTab, selectedDifficulty]);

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
    };
  }, []);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 2600);
  };

  const dailyQuests = useMemo(
    () => getDailyQuestsView(progression, selectedDifficulty),
    [progression, selectedDifficulty]
  );
  const achievements = useMemo(() => getAchievementsView(progression), [progression]);
  const milestones = useMemo(
    () => getLevelMilestonesView(progression, milestoneDiff),
    [progression, milestoneDiff]
  );
  const badges = useMemo(
    () => countClaimableProgressionBadges(progression, selectedDifficulty),
    [progression, selectedDifficulty]
  );
  const unlockedCollectionCount = useMemo(
    () => getUnlockedCollectionCount(progression, collectionDiffFilter),
    [progression, collectionDiffFilter]
  );

  if (!open) return null;

  const activeDiffProfile = DIFFICULTY_PROFILES[selectedDifficulty];

  const handleTriggerOpenChest = (chestType: TreasureChestType) => {
    if (chestOpenLockRef.current || chestAnimStage !== 'idle') return;
    chestOpenLockRef.current = true;
    const outcome = onOpenChest(chestType);
    if (!outcome.ok) {
      chestOpenLockRef.current = false;
      flashNotice(outcome.error ?? 'Sandık açılamadı.');
      return;
    }
    setOpeningChestType(chestType);
    setLastOutcome(outcome);
    setChestAnimStage('shaking');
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
  };

  return (
    <div
      data-testid="progression-hub-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Koleksiyon, Görevler, Başarımlar ve Hazine Sandıkları"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-2 sm:p-4 backdrop-blur-[2px]"
    >
      <div className="relative flex h-[min(94dvh,820px)] w-full max-w-[540px] flex-col overflow-hidden rounded-[26px] border-[3px] border-[#26160C] bg-[#3B2618] shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
        {/* Top Wood Header Bar */}
        <header className="shrink-0 border-b-[3px] border-[#26160C] bg-gradient-to-b from-[#6F4829] to-[#52331C] px-3 py-2.5 sm:px-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              data-testid="progression-close-btn"
              onClick={onClose}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border-2 border-[#26160C] bg-[#8B5D36] px-2.5 py-1 text-xs font-extrabold text-[#FDF5E2] shadow-[0_2px_0_#26160C] transition hover:bg-[#9D6C41] active:translate-y-[1px] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Geri</span>
            </button>

            <div className="text-center min-w-0">
              <h2 className="font-display text-base sm:text-lg font-extrabold tracking-wide text-[#FDE68A] drop-shadow-[0_2px_0_#26160C] truncate">
                KOLEKSİYON & ÖDÜLLER
              </h2>
              <p className="text-[10px] font-bold text-[#EAD7B7] truncate">
                Seviye 1–20 İlk Sürüm Kapsamı
              </p>
            </div>

            <div
              data-testid="progression-gold-balance"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border-2 border-[#26160C] bg-[#2D1C11] px-2.5 py-1 font-mono-num text-xs font-extrabold text-[#FDE047] shadow-inner"
            >
              <ShopGoldCoinIcon className="h-4 w-4 shrink-0" />
              <span>{formatNumber(goldBalance)}</span>
            </div>
          </div>

          {/* 4 Main Tabs */}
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
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`progression-tab-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex min-h-[42px] flex-col items-center justify-center gap-0.5 rounded-xl border-2 border-[#26160C] px-1.5 py-1 text-[10px] sm:text-xs font-extrabold transition cursor-pointer ${
                    isActive
                      ? 'bg-[#F5E5C0] text-[#2C1B10] shadow-[0_2px_0_#26160C]'
                      : 'bg-[#3C2516] text-[#DFCAA8] hover:bg-[#4B2F1D]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{tab.label}</span>
                  {tab.badge > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-[#26160C] bg-[#EF4444] px-1 font-mono-num text-[9px] font-black text-white">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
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
          {/* TAB 1: HAYALET KOLEKSİYON KİTABI (LEVEL 1–20)                   */}
          {/* =============================================================== */}
          {activeTab === 'collection' && (
            <div data-testid="progression-panel-collection" className="space-y-4">
              <div className="rounded-2xl border-2 border-[#6B4423] bg-[#E8D09E] p-3 shadow-inner space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#2B1B10]">
                      Hayalet Koleksiyon Kitabı
                    </h3>
                    <p className="text-[11px] font-semibold text-[#5C3D24]">
                      Ulaştığın seviyelerin hayaletleri otomatik açılır; henüz ulaşılmamış seviyeler
                      siluet olarak kalır.
                    </p>
                  </div>
                  <span
                    data-testid="collection-progress-count"
                    className="rounded-xl border-2 border-[#2B1B10] bg-[#2A4236] px-2.5 py-1 font-mono-num text-xs font-extrabold text-[#FDE68A] whitespace-nowrap"
                  >
                    {unlockedCollectionCount} / {COLLECTION_CATALOG.length}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full border border-[#5C3D24] bg-[#D6BA82]">
                  <div
                    className="h-full bg-gradient-to-r from-[#4D8B68] to-[#2F6A4A] transition-[width] duration-300"
                    style={{
                      width: `${Math.round(
                        (unlockedCollectionCount / COLLECTION_CATALOG.length) * 100
                      )}%`,
                    }}
                  />
                </div>
                {/* Account-wide + 5-Difficulty Progress Filter */}
                <div
                  role="tablist"
                  aria-label="Koleksiyon zorluk filtresi"
                  className="grid grid-cols-3 sm:grid-cols-6 gap-1.5"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={collectionDiffFilter === 'all'}
                    data-testid="collection-filter-all"
                    onClick={() => setCollectionDiffFilter('all')}
                    className={`min-h-[34px] rounded-lg border-2 border-[#26160C] px-2 text-[10.5px] font-extrabold transition cursor-pointer ${
                      collectionDiffFilter === 'all'
                        ? 'bg-[#2B4639] text-[#FDE68A]'
                        : 'bg-[#FAF0D7] text-[#4E3520] hover:bg-[#FFF8E6]'
                    }`}
                  >
                    Tümü
                  </button>
                  {DIFFICULTY_ORDER.map((diffId) => {
                    const prof = DIFFICULTY_PROFILES[diffId];
                    const selected = collectionDiffFilter === diffId;
                    return (
                      <button
                        key={diffId}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        data-testid={`collection-filter-${diffId}`}
                        onClick={() => setCollectionDiffFilter(diffId)}
                        className={`min-h-[34px] rounded-lg border-2 border-[#26160C] px-2 text-[10.5px] font-extrabold transition cursor-pointer ${
                          selected
                            ? 'bg-[#2B4639] text-[#FDE68A]'
                            : 'bg-[#FAF0D7] text-[#4E3520] hover:bg-[#FFF8E6]'
                        }`}
                      >
                        {prof.label}
                      </button>
                    );
                  })}
                </div>
                {collectionDiffFilter !== 'all' && (
                  <p className="text-[10.5px] font-bold text-[#53381E]">
                    {DIFFICULTY_PROFILES[collectionDiffFilter].label} zorluğunda ulaşılan en yüksek
                    seviye:{' '}
                    <span className="font-mono-num font-black text-[#24593E]">
                      {getReachedLevelForDifficulty(progression, collectionDiffFilter) > 0
                        ? `Seviye ${getReachedLevelForDifficulty(progression, collectionDiffFilter)}`
                        : 'Henüz başlanmadı'}
                    </span>
                  </p>
                )}
              </div>

              {COLLECTION_GROUPS.map((groupId) => {
                const entries = COLLECTION_CATALOG.filter((e) => e.group === groupId);
                return (
                  <section key={groupId} className="space-y-2">
                    <div className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#26160C] bg-[#6B4423] px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-[#FDF2D6]">
                      {groupId === 'boss' && (
                        <Crown className="h-3.5 w-3.5 text-[#FDE047]" aria-hidden="true" />
                      )}
                      <span>{COLLECTION_GROUP_LABELS[groupId]}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      {entries.map((entry) => {
                        const rec = progression.collection[entry.id];
                        const unlocked = isCollectionEntryDiscovered(
                          progression,
                          entry,
                          collectionDiffFilter
                        );
                        const caught = rec?.caughtCount ?? 0;
                        const seen = rec?.encounteredCount ?? 0;
                        const hasGoldCrest = Boolean(rec?.goldCrestUnlocked);

                        return (
                          <article
                            key={entry.id}
                            data-testid={`collection-card-${entry.id}`}
                            data-unlocked={unlocked ? '1' : '0'}
                            className={`relative flex flex-col rounded-2xl border-2 p-2.5 transition ${
                              unlocked
                                ? entry.isBoss
                                  ? 'border-[#8C5B15] bg-gradient-to-b from-[#FFF4D6] to-[#F3DC9E] shadow-[0_3px_0_#7A4D12]'
                                  : 'border-[#754D28] bg-[#FAF0D7] shadow-[0_3px_0_#754D28]'
                                : 'border-[#8A6D48] bg-[#E5D3AC]/90'
                            }`}
                          >
                            {/* Top level / boss badge */}
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={`rounded-md px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold ${
                                  entry.isBoss
                                    ? 'bg-[#6F2D19] text-[#FDE68A]'
                                    : 'bg-[#364F43] text-[#ECFDF5]'
                                }`}
                              >
                                {entry.bossOnly
                                  ? 'SV. 20 BOSS'
                                  : entry.isBoss
                                  ? `SV. ${entry.unlockLevel} BOSS`
                                  : `SV. ${entry.unlockLevel}`}
                              </span>
                              {hasGoldCrest ? (
                                <span
                                  title="Sandıktan kazanılan Altın Koleksiyon Rozeti"
                                  className="inline-flex items-center gap-0.5 rounded-md border border-[#925E0A] bg-[#FDE047] px-1.5 py-0.5 text-[9px] font-black text-[#452605]"
                                >
                                  <Award className="h-2.5 w-2.5" aria-hidden="true" />
                                  Rozet
                                </span>
                              ) : !unlocked ? (
                                <Lock className="h-3.5 w-3.5 text-[#6F5537]" aria-hidden="true" />
                              ) : null}
                            </div>

                            {/* Original Untouched Ghost Artwork — Silhouette Shadow ONLY when locked */}
                            <div className="my-2 flex h-24 items-center justify-center rounded-xl border border-[#C7AD7B] bg-[#DFC797]/65 p-1.5">
                              <div
                                className={`h-20 w-20 flex items-center justify-center transition ${
                                  unlocked
                                    ? ''
                                    : 'brightness-0 contrast-200 opacity-70 drop-shadow-[0_3px_4px_rgba(0,0,0,0.45)]'
                                }`}
                              >
                                <SwampGhostSprite
                                  kind={entry.kind}
                                  className="h-full w-full"
                                  ariaLabel={unlocked ? entry.name : 'Kilitli hayalet silueti'}
                                />
                              </div>
                            </div>

                            {/* Name & Description */}
                            <h4 className="text-xs font-extrabold text-[#2B1B10] leading-tight">
                              {unlocked ? entry.name : '???'}
                            </h4>

                            {unlocked ? (
                              <>
                                <p className="mt-1 flex-1 text-[10.5px] leading-snug text-[#4E3520]">
                                  {entry.description}
                                </p>
                                <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-[#D3BA8A] pt-1.5 text-[10px] font-bold">
                                  <span className="text-[#5E4226]">{entry.tapHint}</span>
                                  <span className="font-mono-num text-[#24593E]">
                                    {entry.isBoss
                                      ? caught > 0
                                        ? `Zafer: ${caught}`
                                        : 'Karşılaşıldı'
                                      : `Görüldü: ${seen} · Yakalandı: ${caught}`}
                                  </span>
                                </div>
                              </>
                            ) : (
                              <>
                                <p className="mt-1 flex-1 text-[10.5px] leading-snug text-[#6F5436]">
                                  {entry.bossOnly
                                    ? 'Seviye 20 Boss bölümüne ulaştığında açılır.'
                                    : `Seviye ${entry.unlockLevel} bölümüne ulaştığında açılır.`}
                                </p>
                                <div className="mt-2 border-t border-[#C9B183] pt-1.5 text-[10px] font-bold text-[#7A5D3B]">
                                  Kilitli · Seviye {entry.unlockLevel} henüz açılmadı
                                </div>
                              </>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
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
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 3: KALICI BAŞARIMLAR (TEK SEFERLİK ÖDÜLLER)                 */}
          {/* =============================================================== */}
          {activeTab === 'achievements' && (
            <div data-testid="progression-panel-achievements" className="space-y-3">
              <div className="rounded-2xl border-2 border-[#6B4423] bg-[#E8D09E] p-3 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#2B1B10]">Kalıcı Başarımlar</h3>
                  <p className="text-[11px] font-semibold text-[#5C3D24]">
                    Hesabında kalıcı saklanır · Her başarım ödülü tek seferliktir.
                  </p>
                </div>
                <span className="rounded-xl border-2 border-[#2B1B10] bg-[#2A4236] px-2.5 py-1 font-mono-num text-xs font-extrabold text-[#FDE68A] whitespace-nowrap">
                  {achievements.filter((a) => a.completed).length} / {achievements.length}
                </span>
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
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold text-[#6F5334]">
                              {def.earnSourcesText}
                            </span>
                            <button
                              type="button"
                              data-testid={`open-chest-btn-${chestType}`}
                              disabled={owned <= 0 || isAdminTest}
                              onClick={() => handleTriggerOpenChest(chestType)}
                              className={`inline-flex min-h-[36px] items-center gap-1 rounded-xl border-2 border-[#26160C] px-3.5 text-xs font-black transition whitespace-nowrap ${
                                owned > 0 && !isAdminTest
                                  ? 'bg-[#F5B928] text-[#26160C] shadow-[0_2px_0_#26160C] hover:bg-[#FACC15] active:translate-y-[1px] cursor-pointer'
                                  : 'bg-[#D5C29B] text-[#7A6345] opacity-70 cursor-not-allowed'
                              }`}
                            >
                              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Sandığı Aç</span>
                            </button>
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

                {/* 5-Difficulty Switcher */}
                <div
                  role="tablist"
                  aria-label="Kilometre taşı zorluk seçimi"
                  className="grid grid-cols-5 gap-1"
                >
                  {DIFFICULTY_ORDER.map((diffId) => {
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
        {/* INTERACTIVE CHEST OPENING ANIMATION & REWARD REVEAL OVERLAY     */}
        {/* =============================================================== */}
        {chestAnimStage !== 'idle' && openingChestType && lastOutcome && (
          <div
            data-testid="chest-open-overlay"
            className="absolute inset-0 z-30 flex items-center justify-center bg-[#140C07]/88 p-5 backdrop-blur-xs"
          >
            <div className="w-full max-w-[340px] rounded-3xl border-[3px] border-[#26160C] bg-gradient-to-b from-[#FAF0D7] to-[#E6CE9B] p-5 text-center shadow-[0_20px_50px_rgba(0,0,0,0.75)]">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#7A4E1E]">
                {CHEST_DEFINITIONS[openingChestType].name}
              </p>

              {chestAnimStage === 'shaking' ? (
                <div className="my-6 flex flex-col items-center">
                  <div className="swamp-chest-shake">
                    <TreasureChestArt type={openingChestType} opened={false} className="h-28 w-28" />
                  </div>
                  <p className="mt-4 font-display text-lg font-extrabold text-[#2B1B10]">
                    Sandık Açılıyor...
                  </p>
                </div>
              ) : (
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
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
