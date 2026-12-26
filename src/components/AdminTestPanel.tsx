import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  Bell,
  Database,
  Flame,
  Gauge,
  Ghost,
  Heart,
  Layers,
  Map as MapIcon,
  Play,
  ShieldCheck,
  Skull,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import type { MapZoneId } from '../game/mapProgress';
import { getBossConfig } from '../game/boss';
import {
  createDefaultDefeatedBossState,
  getCharacterDefinition,
  REGULAR_DEFEATED_BOSS_CONFIGS,
  REGULAR_DEFEATED_BOSS_KINDS,
} from '../game/characters';
import {
  DIFFICULTY_ORDER,
  DIFFICULTY_PROFILES,
  type DifficultyId,
  getBossAttackProfile,
  getComboMultiplierForStreak,
} from '../game/difficulty';
import { getLevelRequiredXp, MAX_GAME_LEVEL } from '../game/levels';
import {
  calculateBossExpGain,
  calculateGhostExpGain,
  DEFEATED_BOSS_REGULAR_DROP_RATES,
  getBossDefeatBaseXp,
  getGhostBaseXp,
  NEW_GHOST_KINDS,
  type NewGhostKind,
  SPECIAL_RARE_BASE_POINTS,
  SPECIAL_RARE_BASE_XP,
  SPECIAL_RARE_DROP_RATES,
  SPECIAL_RARE_REQUIRED_HITS,
  SPECIAL_RARE_UNLOCK_LEVEL,
} from '../game/rewards';
import type {
  AdminGhostSpawnOptions,
  AdminIntroTriggerRequest,
  DefeatedBossState,
  GhostKind,
  HudSnapshot,
} from '../game/types';
import {
  getBestScoreForDifficulty,
  type PlayerProfileData,
} from '../services/leaderboardService';
import {
  CATALOG_HELPER_DEFINITIONS,
  type CatalogHelperId,
  getSortedCatalogHelpers,
  getLegendaryPremiumPackHelpers,
} from '../game/economyConfig';
import {
  HELPER_DISPLAY_NAMES,
  HELPER_IDS,
  type HelperId,
  PHOENIX_HELPER_ID,
  PHOENIX_TAGLINE,
  SHOP_HELPER_IDS,
  getHelperSpritePath,
} from '../game/helperCompanion';
import { getShopCatalogItem } from '../game/shopCatalog';
import { PhoenixGhostArt } from './PhoenixGhostArt';
import { ShopItemArt } from './ShopItemArt';
import { SwampGhostSprite } from './SwampGhostSprite';

type AdminTabId =
  | 'levels'
  | 'helpers'
  | 'bosses'
  | 'ghosts'
  | 'exp_combo'
  | 'notifications'
  | 'player_data';

interface AdminTestPanelProps {
  open: boolean;
  hud: HudSnapshot;
  selectedDifficulty: DifficultyId;
  profile: PlayerProfileData;
  isSignedIn: boolean;
  adminEmail?: string | null;
  onLaunchLevel: (level: number) => void;
  onSpawnGhost: (kind: GhostKind, options?: AdminGhostSpawnOptions) => void;
  onSetAdminSpeedMultiplier: (multiplier: number) => void;
  onSetAdminBossHp: (hp: number) => void;
  onTriggerAdminBossEscape: () => void;
  onAddAdminExp: (amount: number) => void;
  onSetAdminLevelExp: (targetLevelXp: number) => void;
  onSetAdminComboStreak: (streak: number) => void;
  onSetAdminDifficulty: (difficulty: DifficultyId) => void;
  onTriggerAdminIntro: (req: AdminIntroTriggerRequest) => void;
  onForceAdminGhostEscape: () => void;
  onOpenAdminMapPreview?: (zoneId: MapZoneId, showCeremony?: boolean) => void;
  onAdminSetLives?: (lives: number) => void;
  onAdminSpawnLifeDrop?: () => void;
  /** Full-privilege isolated Admin Sandbox controls (strictly in-memory, never mutates normal player saves) */
  adminSandboxActive?: boolean;
  sandboxOwnedHelperIds?: readonly string[];
  sandboxEquippedHelperId?: string | null;
  sandboxHelperEnabled?: boolean;
  sandboxHelperLevels?: Readonly<Record<string, number>>;
  onToggleAdminSandbox?: (active: boolean) => void;
  onUnlockAllAdminContent?: (helperLevel?: number) => void;
  onAdminSelectHelper?: (helperId: HelperId, level?: number) => void;
  onAdminSetHelperLevel?: (helperId: HelperId, level: number) => void;
  onAdminToggleHelperEnabled?: (enabled: boolean) => void;
  onOpenAdminFreeShop?: () => void;
  onClose: () => void;
}

const QUICK_LEVEL_BUTTONS: readonly number[] = [
  1, 2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 14, 15, 19, 20, 25, 30, 35, 40, 45, 50,
];

const BOSS_TEST_ENTRIES: ReadonlyArray<{
  level: 10 | 20 | 30 | 40 | 50;
  kind: GhostKind;
}> = [
  { level: 10, kind: 'rare' },
  { level: 20, kind: 'giant' },
  { level: 30, kind: 'angry_boss' },
  { level: 40, kind: 'poison_balloon' },
  { level: 50, kind: 'swamp_monster' },
];

const ALL_NORMAL_GHOST_KINDS: readonly GhostKind[] = [
  'normal',
  'small',
  'approacher',
  'tall',
  'fat',
  'scary',
  'scholar',
  'fiery',
  'prankster',
  'wealthy',
];

const COMBO_TIER_PRESETS: ReadonlyArray<{
  label: string;
  streak: number;
  multiplier: number;
}> = [
  { label: 'Combo Kır (x1)', streak: 0, multiplier: 1 },
  { label: 'x2 (5 Seri)', streak: 5, multiplier: 2 },
  { label: 'x3 (10 Seri)', streak: 10, multiplier: 3 },
  { label: 'x4 (15 Seri)', streak: 15, multiplier: 4 },
  { label: 'x5 MAX (20 Seri)', streak: 20, multiplier: 5 },
];

const SPEED_PRESETS: readonly number[] = [0.5, 1, 1.5, 2];
const SPAWN_COUNT_PRESETS: readonly number[] = [1, 2, 3, 5];

const EARLY_INTRO_LEVELS: ReadonlyArray<{ level: 1 | 2 | 3 | 4 | 5; kind: GhostKind }> = [
  { level: 1, kind: 'normal' },
  { level: 2, kind: 'small' },
  { level: 3, kind: 'approacher' },
  { level: 4, kind: 'tall' },
  { level: 5, kind: 'fat' },
];

const SECOND_GROUP_INTRO_LEVELS: ReadonlyArray<{
  level: 11 | 12 | 13 | 14 | 15;
  kind: GhostKind;
}> = [
  { level: 11, kind: 'scholar' },
  { level: 12, kind: 'scary' },
  { level: 13, kind: 'fiery' },
  { level: 14, kind: 'prankster' },
  { level: 15, kind: 'wealthy' },
];

const EXP_PREVIEW_GHOSTS: readonly GhostKind[] = [
  'normal',
  'small',
  'tall',
  'fat',
  'scholar',
  'giant',
];

const ADMIN_TABS: ReadonlyArray<{
  id: AdminTabId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'levels', label: 'Seviye & Puan', shortLabel: 'Seviye', icon: Layers },
  { id: 'helpers', label: `Yardımcılar (${HELPER_IDS.length})`, shortLabel: 'Yardımcı', icon: Sparkles },
  { id: 'bosses', label: '5 Boss', shortLabel: 'Boss', icon: Skull },
  { id: 'ghosts', label: 'Hayaletler', shortLabel: 'Hayalet', icon: Ghost },
  { id: 'exp_combo', label: 'Puan & Combo', shortLabel: 'Combo', icon: Flame },
  { id: 'notifications', label: 'Bildirimler', shortLabel: 'Bildirim', icon: Bell },
  { id: 'player_data', label: 'Oyuncu Verisi', shortLabel: 'Veri', icon: Database },
];

function formatNum(value: number): string {
  return Math.max(0, Math.floor(value)).toLocaleString('tr-TR');
}

function readReadOnlyDefeatedBosses(): DefeatedBossState {
  const base = createDefaultDefeatedBossState();
  try {
    const raw = window.localStorage.getItem('swamp-ghost-defeated-bosses-v1');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DefeatedBossState> | null;
      if (parsed && typeof parsed === 'object') {
        base.rare = Boolean(parsed.rare);
        base.giant = Boolean(parsed.giant);
        base.angry_boss = Boolean(parsed.angry_boss);
        base.poison_balloon = Boolean(parsed.poison_balloon);
        base.swamp_monster = Boolean(parsed.swamp_monster);
      }
    }
    if (window.localStorage.getItem('swamp-ghost-dev-boss-defeated-v1') === '1') {
      base.giant = true;
    }
  } catch {
    // Ignore storage restrictions
  }
  return base;
}

export function AdminTestPanel({
  open,
  hud,
  selectedDifficulty,
  profile,
  isSignedIn,
  adminEmail,
  onLaunchLevel,
  onSpawnGhost,
  onSetAdminSpeedMultiplier,
  onSetAdminBossHp,
  onTriggerAdminBossEscape,
  onAddAdminExp,
  onSetAdminLevelExp,
  onSetAdminComboStreak,
  onSetAdminDifficulty,
  onTriggerAdminIntro,
  onForceAdminGhostEscape,
  onOpenAdminMapPreview,
  onAdminSetLives,
  onAdminSpawnLifeDrop,
  adminSandboxActive = false,
  sandboxOwnedHelperIds = [],
  sandboxEquippedHelperId = null,
  sandboxHelperEnabled = true,
  sandboxHelperLevels = {},
  onToggleAdminSandbox,
  onUnlockAllAdminContent,
  onAdminSelectHelper,
  onAdminSetHelperLevel,
  onAdminToggleHelperEnabled,
  onOpenAdminFreeShop,
  onClose,
}: AdminTestPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTabId>('levels');
  const [targetLevel, setTargetLevel] = useState<number>(() =>
    Math.min(MAX_GAME_LEVEL, Math.max(1, hud.level))
  );
  const [customExpInput, setCustomExpInput] = useState<number>(100);
  const [customBossHpInput, setCustomBossHpInput] = useState<number>(10);
  const [spawnPosMode, setSpawnPosMode] = useState<'random' | 'left' | 'center' | 'right' | 'custom'>(
    'random'
  );
  const [customSpawnNx, setCustomSpawnNx] = useState<number>(50);
  const [spawnSpeed, setSpawnSpeed] = useState<number>(1);
  const [spawnCount, setSpawnCount] = useState<number>(1);
  const [keepPanelOpen, setKeepPanelOpen] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTargetLevel(Math.min(MAX_GAME_LEVEL, Math.max(1, hud.level)));
      setSpawnSpeed(hud.adminSpeedMultiplier ?? 1);
      setStatusMessage(null);
    }
  }, [open, hud.level, hud.adminSpeedMultiplier]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const persistedDefeatedBosses = useMemo(
    () => (open ? readReadOnlyDefeatedBosses() : createDefaultDefeatedBossState()),
    [open]
  );

  if (!open) return null;

  const clampedLevel = Math.min(MAX_GAME_LEVEL, Math.max(1, Math.floor(targetLevel || 1)));
  const activeDifficulty: DifficultyId = hud.isAdminTest ? hud.difficulty : selectedDifficulty;
  const activeDiffProfile = DIFFICULTY_PROFILES[activeDifficulty];
  const activeComboMult = getComboMultiplierForStreak(hud.streak);
  const activeBoss = hud.boss;
  const isAdminTestActive = Boolean(hud.isAdminTest);

  const resolveSpawnNx = (): number | undefined => {
    if (spawnPosMode === 'random') return undefined;
    if (spawnPosMode === 'left') return 0.2;
    if (spawnPosMode === 'center') return 0.5;
    if (spawnPosMode === 'right') return 0.8;
    return Math.max(0.14, Math.min(0.86, customSpawnNx / 100));
  };

  const finishAction = (feedback: string, closeIfAllowed = true) => {
    setStatusMessage(feedback);
    if (closeIfAllowed && !keepPanelOpen) {
      onClose();
    }
  };

  const handleTriggerGhostSpawn = (kind: GhostKind) => {
    const def = getCharacterDefinition(kind);
    const nx = resolveSpawnNx();
    onSpawnGhost(kind, {
      nx,
      speedMultiplier: spawnSpeed,
      count: spawnCount,
    });
    finishAction(
      `${def.name} ×${spawnCount} çıkarıldı (Hız ${spawnSpeed}x${
        nx !== undefined ? `, X:${Math.round(nx * 100)}%` : ', Rastgele'
      }).`
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[var(--color-dark)]/85 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-panel-title"
    >
      <div
        data-testid="admin-test-panel"
        className="swamp-panel w-full max-w-3xl max-h-[calc(100dvh-1.25rem)] flex flex-col overflow-hidden rounded-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b-2 border-[var(--color-swamp)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-5 h-5 text-[var(--color-cream)] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="admin-panel-title"
                className="font-display text-lg sm:text-2xl font-bold text-[var(--color-light)] leading-tight truncate"
              >
                Admin Test Paneli
              </h2>
              <p className="font-mono-num text-[11px] text-[var(--color-cream)] truncate">
                Lv.{hud.level}/{MAX_GAME_LEVEL} · {activeDiffProfile.label} ({activeDiffProfile.shortTag}) · Combo x{activeComboMult}
                {adminEmail ? ` · ${adminEmail}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--color-light)]/90 cursor-pointer select-none">
              <input
                type="checkbox"
                data-testid="admin-keep-open-toggle"
                checked={keepPanelOpen}
                onChange={(e) => setKeepPanelOpen(e.target.checked)}
                className="accent-[var(--color-cream)] w-3.5 h-3.5 cursor-pointer"
              />
              <span>Paneli açık tut</span>
            </label>
            <button
              type="button"
              data-testid="close-admin-panel-btn"
              onClick={onClose}
              aria-label="Admin Test Panelini Kapat"
              className="swamp-icon-btn w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Admin Test Sekmeleri"
          className="grid grid-cols-4 sm:grid-cols-7 gap-1.5 px-3 sm:px-5 py-2.5 bg-[var(--color-dark)]/55 border-b border-[var(--color-swamp)] shrink-0"
        >
          {ADMIN_TABS.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                data-testid={`admin-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[36px] px-2 py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                  selected
                    ? 'bg-[var(--color-cream)] text-[var(--color-dark)] border-[var(--color-cream)]'
                    : 'bg-[var(--color-background)] text-[var(--color-light)] border-[var(--color-swamp)] hover:border-[var(--color-cream)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {/* Strict Isolation & Full-Privilege Sandbox Control Bar */}
          <div
            data-testid="admin-isolation-notice"
            className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-cream)]/60 px-3.5 py-2.5 text-xs text-[var(--color-light)] leading-snug space-y-2.5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <strong className="text-[var(--color-cream)] uppercase tracking-wider text-[10px] block mb-0.5">
                  Tam Yetkili İzole Yönetici Test Modu (Kayıt Dışı)
                </strong>
                Normal oyuncuların ekonomisi ve kalıcı kayıtları tamamen korunur. Tam Yetkili Test Modu aktifken mağaza, altın, elmas, gerçek para ürünleri, 19 yardımcı, 5 boss ve kilitli içerikler ücretsiz test edilir.
              </div>
              <label className="sm:hidden inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--color-cream)] cursor-pointer select-none shrink-0">
                <input
                  type="checkbox"
                  checked={keepPanelOpen}
                  onChange={(e) => setKeepPanelOpen(e.target.checked)}
                  className="accent-[var(--color-cream)] w-3.5 h-3.5"
                />
                <span>Paneli açık tut</span>
              </label>
            </div>

            {onToggleAdminSandbox && (
              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--color-swamp)]/70">
                <button
                  type="button"
                  data-testid="admin-sandbox-toggle-btn"
                  aria-pressed={adminSandboxActive}
                  onClick={() => {
                    const next = !adminSandboxActive;
                    onToggleAdminSandbox(next);
                    finishAction(
                      next
                        ? 'Tam Yetkili Admin Test Modu AÇILDI — tüm ürünler ücretsiz, normal kayıtlar korumada.'
                        : 'Tam Yetkili Admin Test Modu KAPATILDI — gerçek oyuncu verilerine geri dönüldü.',
                      false
                    );
                  }}
                  className={`h-8 px-3 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
                    adminSandboxActive
                      ? 'bg-[#10B981] text-[#04241B] border-[#6EE7B7]'
                      : 'bg-[var(--color-dark)] text-[var(--color-cream)] border-[var(--color-cream)]/70 hover:bg-[var(--color-swamp)]/40'
                  }`}
                >
                  {adminSandboxActive ? 'Tam Yetki Modu: AÇIK ✓' : 'Tam Yetki Modunu Aç'}
                </button>

                {onUnlockAllAdminContent && (
                  <button
                    type="button"
                    data-testid="admin-unlock-all-content-btn"
                    onClick={() => {
                      onUnlockAllAdminContent(5);
                      finishAction(
                        'Tüm 19 yardımcı (Sv.5), 5 efekt, 5 sihirli eşya (9/9), tüm sandıklar, koleksiyon avatarları ve kilitli modlar ücretsiz açıldı.',
                        false
                      );
                    }}
                    className="h-8 px-3 rounded-lg text-[11px] font-extrabold bg-[var(--color-cream)] text-[var(--color-dark)] border border-[var(--color-cream)] hover:brightness-105 transition cursor-pointer"
                  >
                    Tüm İçerikleri Ücretsiz Aç (Sv.5)
                  </button>
                )}

                {onOpenAdminFreeShop && (
                  <button
                    type="button"
                    data-testid="admin-open-free-shop-btn"
                    onClick={() => {
                      if (!adminSandboxActive) {
                        onToggleAdminSandbox(true);
                      }
                      onOpenAdminFreeShop();
                    }}
                    className="h-8 px-3 rounded-lg text-[11px] font-extrabold bg-[#12333D] text-[#A7F3D0] border border-[#34D399]/65 hover:brightness-110 transition cursor-pointer"
                  >
                    Ücretsiz Mağazayı Aç
                  </button>
                )}
              </div>
            )}
          </div>

          {statusMessage && (
            <div
              data-testid="admin-status-message"
              role="status"
              className="rounded-xl bg-[var(--color-swamp)]/45 border border-[var(--color-cream)] px-3.5 py-2 text-xs font-semibold text-[var(--color-light)]"
            >
              {statusMessage}
            </div>
          )}

          {/* TAB 1B: TÜM YARDIMCI HAYALETLER (19 TANIMLI YARDIMCI — KISITLAMASIZ TEST) */}
          {activeTab === 'helpers' && (() => {
            const ownedSet = new Set(sandboxOwnedHelperIds);
            const basicCatalog = getSortedCatalogHelpers('basic');
            const advancedCatalog = [
              ...getSortedCatalogHelpers('advanced'),
              ...getLegendaryPremiumPackHelpers(),
            ];

            const renderHelperCard = (
              helperId: HelperId,
              subtitle: string,
              renderArt: () => React.ReactNode
            ) => {
              const isOwned = ownedSet.has(helperId);
              const isEquipped = sandboxEquippedHelperId === helperId;
              const currentLvl = Math.max(1, Math.min(5, sandboxHelperLevels[helperId] ?? 1));
              const isPhoenix = helperId === PHOENIX_HELPER_ID;
              return (
                <div
                  key={helperId}
                  data-testid={`admin-helper-card-${helperId}`}
                  data-helper-equipped={isEquipped ? 'true' : 'false'}
                  className={`rounded-xl border-2 p-2.5 space-y-2 transition ${
                    isEquipped
                      ? 'bg-[#0D2E25] border-[#34D399]'
                      : 'bg-[var(--color-background)] border-[var(--color-swamp)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-11 h-11 rounded-lg bg-[var(--color-dark)] border border-[var(--color-swamp)] flex items-center justify-center p-1 shrink-0 overflow-hidden">
                      {renderArt()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-extrabold text-[var(--color-light)] truncate">
                          {HELPER_DISPLAY_NAMES[helperId]}
                        </span>
                        {isEquipped && (
                          <span className="rounded bg-[#10B981] px-1.5 py-[1px] text-[9px] font-black text-[#04241B] shrink-0">
                            AKTİF
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[var(--color-muted)] truncate mt-0.5">
                        {subtitle}
                      </div>
                      <div className="font-mono-num text-[10px] font-bold text-[var(--color-cream)] mt-0.5">
                        {isPhoenix
                          ? 'Efsanevi · 3.0 sn Otomatik'
                          : `Seviye: Sv.${currentLvl}/5 · ${isOwned ? 'Açık' : 'Ücretsiz Açılabilir'}`}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <button
                      type="button"
                      data-testid={`admin-select-helper-${helperId}`}
                      onClick={() => {
                        onAdminSelectHelper?.(helperId, currentLvl);
                        finishAction(
                          `${HELPER_DISPLAY_NAMES[helperId]} (Sv.${currentLvl}) ücretsiz aktif edildi.`,
                          false
                        );
                      }}
                      className={`h-7 px-2.5 rounded-lg text-[10.5px] font-extrabold border transition cursor-pointer ${
                        isEquipped
                          ? 'bg-[#34D399] text-[#04241B] border-[#6EE7B7]'
                          : 'bg-[var(--color-cream)] text-[var(--color-dark)] border-[var(--color-cream)] hover:brightness-105'
                      }`}
                    >
                      {isEquipped ? 'Aktif Seçili ✓' : 'Ücretsiz Seç & Aktif Et'}
                    </button>

                    {!isPhoenix && (
                      <div className="flex items-center gap-1">
                        {([1, 2, 3, 4, 5] as const).map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            data-testid={`admin-helper-level-${helperId}-${lvl}`}
                            onClick={() => {
                              onAdminSetHelperLevel?.(helperId, lvl);
                              finishAction(
                                `${HELPER_DISPLAY_NAMES[helperId]} Sv.${lvl} olarak ayarlandı.`,
                                false
                              );
                            }}
                            className={`w-6 h-7 rounded-md font-mono-num text-[10px] font-extrabold border cursor-pointer ${
                              currentLvl === lvl && isOwned
                                ? 'bg-[#34D399] text-[#04241B] border-[#6EE7B7]'
                                : 'bg-[var(--color-dark)] text-[var(--color-light)] border-[var(--color-swamp)] hover:border-[var(--color-cream)]'
                            }`}
                          >
                            {lvl}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            };

            return (
              <div data-testid="admin-helpers-tab-panel" className="space-y-4">
                <div className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] p-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)]">
                      Tüm Yardımcı Hayaletler ({HELPER_IDS.length} Tanımlı Karakter · Kısıtsız Test)
                    </div>
                    <p className="text-[11px] text-[var(--color-muted)] mt-0.5">
                      Aktif:{' '}
                      <strong className="text-[var(--color-light)]" data-testid="admin-active-helper-readout">
                        {sandboxEquippedHelperId && (HELPER_IDS as readonly string[]).includes(sandboxEquippedHelperId)
                          ? HELPER_DISPLAY_NAMES[sandboxEquippedHelperId as HelperId]
                          : 'Seçili Değil'}
                      </strong>{' '}
                      · Durum:{' '}
                      <strong className={sandboxHelperEnabled ? 'text-[#6EE7B7]' : 'text-[#FCA5A5]'}>
                        {sandboxHelperEnabled ? 'AÇIK' : 'KAPALI'}
                      </strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {onAdminToggleHelperEnabled && (
                      <button
                        type="button"
                        data-testid="admin-helper-enabled-toggle"
                        onClick={() => {
                          const next = !sandboxHelperEnabled;
                          onAdminToggleHelperEnabled(next);
                          finishAction(
                            next ? 'Yardımcı hayalet saldırıları AÇILDI.' : 'Yardımcı hayalet saldırıları KAPATILDI.',
                            false
                          );
                        }}
                        className={`h-8 px-3 rounded-lg text-[11px] font-extrabold border cursor-pointer ${
                          sandboxHelperEnabled
                            ? 'bg-[#0C362C] text-[#A7F3D0] border-[#34D399]/70'
                            : 'bg-[#3B1818] text-[#FECACA] border-[#F87171]/60'
                        }`}
                      >
                        {sandboxHelperEnabled ? 'Yardımcı: AÇIK' : 'Yardımcı: KAPALI'}
                      </button>
                    )}
                    {onUnlockAllAdminContent && (
                      <button
                        type="button"
                        data-testid="admin-unlock-all-helpers-btn"
                        onClick={() => {
                          onUnlockAllAdminContent(5);
                          finishAction('19 yardımcı hayaletin tamamı Sv.5 olarak açıldı.', false);
                        }}
                        className="h-8 px-3 rounded-lg text-[11px] font-extrabold bg-[var(--color-cream)] text-[var(--color-dark)] border border-[var(--color-cream)] cursor-pointer"
                      >
                        19 Yardımcıyı Aç (Sv.5)
                      </button>
                    )}
                  </div>
                </div>

                {/* 1. Efsanevi Anka Hayaleti */}
                <div>
                  <h3 className="text-[11px] uppercase tracking-[0.14em] font-bold text-[#FDE68A] mb-2">
                    Efsanevi Anka Hayaleti (1)
                  </h3>
                  <div className="grid grid-cols-1 gap-2">
                    {renderHelperCard(PHOENIX_HELPER_ID, PHOENIX_TAGLINE, () => (
                      <PhoenixGhostArt className="w-full h-full" />
                    ))}
                  </div>
                </div>

                {/* 2. 6 Temel Altın Katalog Yardımcıları */}
                <div>
                  <h3 className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)] mb-2">
                    Temel Altın Yardımcı Hayaletler (6)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {basicCatalog.map((def) => {
                      const lvl = Math.max(1, Math.min(5, sandboxHelperLevels[def.id] ?? 1));
                      return renderHelperCard(
                        def.id as CatalogHelperId,
                        def.tagline,
                        () => (
                          <img
                            src={getHelperSpritePath(def.id, lvl)}
                            alt={def.name}
                            className="w-full h-full object-contain"
                          />
                        )
                      );
                    })}
                  </div>
                </div>

                {/* 3. 6 Gelişmiş Kristal & Efsanevi Ejderha Yardımcıları */}
                <div>
                  <h3 className="text-[11px] uppercase tracking-[0.14em] font-bold text-[#6EE7B7] mb-2">
                    Gelişmiş Kristal &amp; Efsanevi Ejderha Yardımcıları (6)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {advancedCatalog.map((def) => {
                      const lvl = Math.max(1, Math.min(5, sandboxHelperLevels[def.id] ?? 1));
                      return renderHelperCard(
                        def.id as CatalogHelperId,
                        def.tagline,
                        () => (
                          <img
                            src={getHelperSpritePath(def.id, lvl)}
                            alt={def.name}
                            className="w-full h-full object-contain"
                          />
                        )
                      );
                    })}
                  </div>
                </div>

                {/* 4. 6 Klasik Mağaza Yardımcıları */}
                <div>
                  <h3 className="text-[11px] uppercase tracking-[0.14em] font-bold text-[#DDD6FE] mb-2">
                    Klasik Mağaza Yardımcı Hayaletleri (6)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {SHOP_HELPER_IDS.map((id) => {
                      const item = getShopCatalogItem(id);
                      return renderHelperCard(
                        id,
                        item?.description ?? 'Dokunuş destekli klasik yardımcı hayalet.',
                        () => <ShopItemArt itemId={id} className="w-full h-full" />
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* TAB 1: SEVİYE & EXP */}
          {activeTab === 'levels' && (
            <div className="space-y-4">
              {/* Live Level & EXP Bar Preview */}
              <div className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)]">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Anlık Seviye &amp; Puan İlerlemesi</span>
                  </span>
                  <span
                    data-testid="admin-live-exp-readout"
                    className="font-mono-num text-xs font-extrabold text-[var(--color-light)]"
                  >
                    Lv.{hud.level}/{MAX_GAME_LEVEL} ·{' '}
                    {hud.isMaxLevel
                      ? 'SON SEVİYE'
                      : `${formatNum(hud.levelXp)} / ${formatNum(hud.levelRequiredXp)} Puan (%${hud.levelXpPercent})`}
                  </span>
                </div>
                <div className="w-full h-3 rounded-full bg-[var(--color-dark)] border border-[var(--color-swamp)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--color-cream)] transition-[width] duration-200"
                    style={{ width: `${Math.min(100, Math.max(0, hud.levelXpPercent))}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono-num text-[11px] text-[var(--color-muted)]">
                  <span>
                    Kalan Puan:{' '}
                    <strong className="text-[var(--color-light)]">
                      {hud.isMaxLevel ? '0 (Max)' : formatNum(hud.levelXpRemaining)}
                    </strong>
                  </span>
                  <span>
                    Tur Puanı:{' '}
                    <strong className="text-[var(--color-cream)]">{formatNum(hud.runXp)}</strong>
                  </span>
                  <span>
                    Sonraki Hedef (Lv.{Math.min(MAX_GAME_LEVEL, hud.level + 1)}):{' '}
                    <strong className="text-[var(--color-light)]">
                      {formatNum(
                        getLevelRequiredXp(Math.min(MAX_GAME_LEVEL, hud.level + 1), activeDifficulty)
                      )}{' '}
                      Puan
                    </strong>
                  </span>
                </div>
              </div>

              {/* Direct Level Selector (1..50 strictly capped) */}
              <div className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="admin-level-input"
                    className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)]"
                  >
                    Seviye Seç ve Başlat (1 – {MAX_GAME_LEVEL})
                  </label>
                  <span className="font-mono-num text-xs font-bold text-[var(--color-light)]">
                    Seçili: Lv. {clampedLevel} · Hedef{' '}
                    {formatNum(getLevelRequiredXp(clampedLevel, activeDifficulty))} Puan
                  </span>
                </div>

                <div className="grid grid-cols-5 sm:grid-cols-7 gap-1.5">
                  {QUICK_LEVEL_BUTTONS.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      data-testid={`admin-quick-level-${lvl}`}
                      onClick={() => {
                        onLaunchLevel(lvl);
                        finishAction(`Seviye ${lvl} izole test modunda başlatıldı.`);
                      }}
                      className={`h-8 rounded-lg font-mono-num text-[11px] font-extrabold border transition-colors cursor-pointer ${
                        lvl % 10 === 0
                          ? 'bg-[var(--color-swamp)]/55 border-[var(--color-cream)]/70 text-[var(--color-cream)] hover:bg-[var(--color-swamp)]'
                          : 'bg-[var(--color-dark)] border-[var(--color-swamp)] text-[var(--color-light)] hover:border-[var(--color-cream)]'
                      }`}
                    >
                      {lvl % 10 === 0 ? `B${lvl}` : lvl}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Seviyeyi azalt"
                    onClick={() => setTargetLevel((v) => Math.max(1, v - 1))}
                    className="swamp-icon-btn w-10 h-10 rounded-xl font-mono-num font-extrabold text-base cursor-pointer shrink-0"
                  >
                    -
                  </button>
                  <input
                    id="admin-level-input"
                    data-testid="admin-level-input"
                    type="number"
                    min={1}
                    max={MAX_GAME_LEVEL}
                    value={targetLevel}
                    onChange={(e) => {
                      const parsed = Number.parseInt(e.target.value, 10);
                      if (Number.isNaN(parsed)) {
                        setTargetLevel(1);
                      } else {
                        setTargetLevel(Math.min(MAX_GAME_LEVEL, Math.max(1, parsed)));
                      }
                    }}
                    className="w-20 sm:w-24 text-center rounded-xl bg-[var(--color-dark)] border-2 border-[var(--color-swamp)] focus:border-[var(--color-cream)] focus:outline-none px-3 py-2 font-mono-num text-sm font-extrabold text-[var(--color-light)]"
                  />
                  <button
                    type="button"
                    aria-label="Seviyeyi artır"
                    onClick={() => setTargetLevel((v) => Math.min(MAX_GAME_LEVEL, v + 1))}
                    className="swamp-icon-btn w-10 h-10 rounded-xl font-mono-num font-extrabold text-base cursor-pointer shrink-0"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    data-testid="admin-launch-level-btn"
                    onClick={() => {
                      onLaunchLevel(clampedLevel);
                      finishAction(`Seviye ${clampedLevel} başlatıldı.`);
                    }}
                    className="swamp-btn-primary flex-1 h-10 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Level {clampedLevel} Başlat</span>
                  </button>
                </div>
              </div>

              {/* Map 1-20 Preview, Boss Speed Readout & Strict 3-Heart Life Pickup Tester */}
              <div className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)] inline-flex items-center gap-1.5">
                    <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    Harita (1–20), Boss Hızı &amp; 3-Kalp Testi
                  </span>
                  <span className="font-mono-num text-[10px] text-[var(--color-muted)]">
                    Boss Yaklaşma: {getBossAttackProfile(activeDifficulty).approachSpeedScale.toFixed(2)}x · Can: {hud.lives}/3
                  </span>
                </div>

                {onOpenAdminMapPreview && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      data-testid="admin-open-map1-btn"
                      onClick={() => {
                        onOpenAdminMapPreview('map1_swamp', false);
                        onClose();
                      }}
                      className="swamp-btn-secondary h-9 px-3 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Harita 1 (Bataklık)
                    </button>
                    <button
                      type="button"
                      data-testid="admin-open-map2-btn"
                      onClick={() => {
                        onOpenAdminMapPreview('map2_village', false);
                        onClose();
                      }}
                      className="swamp-btn-secondary h-9 px-3 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Harita 2 (Gizemli Köy)
                    </button>
                    <button
                      type="button"
                      data-testid="admin-preview-map1-ceremony-btn"
                      onClick={() => {
                        onOpenAdminMapPreview('map1_swamp', true);
                        onClose();
                      }}
                      className="swamp-btn-primary h-9 px-3 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Harita 1→2 Geçiş Önizle
                    </button>
                  </div>
                )}

                {onAdminSetLives && onAdminSpawnLifeDrop && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {([1, 2, 3] as const).map((lifeVal) => (
                      <button
                        key={lifeVal}
                        type="button"
                        data-testid={`admin-set-lives-${lifeVal}`}
                        onClick={() => {
                          onAdminSetLives(lifeVal);
                          finishAction(`Aktif can ${lifeVal}/3 olarak ayarlandı.`, false);
                        }}
                        className="swamp-btn-secondary h-9 px-2.5 rounded-xl font-mono-num text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Heart className="w-3.5 h-3.5 text-[#FB7185] fill-[#FB7185]" aria-hidden="true" />
                        <span>Can {lifeVal}/3</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      data-testid="admin-spawn-life-drop-btn"
                      onClick={() => {
                        onAdminSpawnLifeDrop();
                        finishAction('Bataklığa test Kalp nesnesi düşürüldü.');
                      }}
                      className="swamp-btn-primary h-9 px-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Heart className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Kalp Düşür</span>
                    </button>
                  </div>
                )}
              </div>

              {/* EXP Manipulation & Overflow Testing */}
              <div className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)]">
                    Test Puan Ekleme &amp; Taşan Puan Seviye Geçişi
                  </span>
                  <span className="font-mono-num text-[10px] text-[var(--color-muted)]">
                    Gerçek profil Puanı değişmez
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <button
                    type="button"
                    data-testid="admin-add-exp-25"
                    onClick={() => {
                      onAddAdminExp(25);
                      finishAction('+25 test Puanı eklendi.', false);
                    }}
                    className="swamp-btn-secondary h-9 px-2.5 rounded-xl font-mono-num text-xs font-bold cursor-pointer"
                  >
                    +25 Puan
                  </button>
                  <button
                    type="button"
                    data-testid="admin-add-exp-100"
                    onClick={() => {
                      onAddAdminExp(100);
                      finishAction('+100 test Puanı eklendi.', false);
                    }}
                    className="swamp-btn-secondary h-9 px-2.5 rounded-xl font-mono-num text-xs font-bold cursor-pointer"
                  >
                    +100 Puan
                  </button>
                  <button
                    type="button"
                    data-testid="admin-add-exp-500"
                    onClick={() => {
                      onAddAdminExp(500);
                      finishAction('+500 test Puanı eklendi.', false);
                    }}
                    className="swamp-btn-secondary h-9 px-2.5 rounded-xl font-mono-num text-xs font-bold cursor-pointer"
                  >
                    +500 Puan
                  </button>
                  <button
                    type="button"
                    data-testid="admin-exp-near-cap"
                    onClick={() => {
                      const nearTarget = Math.max(0, hud.levelRequiredXp - 10);
                      onSetAdminLevelExp(nearTarget);
                      finishAction(`Seviye Puanı hedefe 10 kala (${nearTarget}) ayarlandı.`, false);
                    }}
                    className="swamp-btn-secondary h-9 px-2.5 rounded-xl font-mono-num text-xs font-bold cursor-pointer"
                  >
                    Hedefe -10
                  </button>
                  <button
                    type="button"
                    data-testid="admin-exp-overflow-btn"
                    onClick={() => {
                      const overflowAmount = Math.max(25, hud.levelXpRemaining + 35);
                      onAddAdminExp(overflowAmount);
                      finishAction(`+${overflowAmount} Puan ile taşan seviye geçişi tetiklendi.`, false);
                    }}
                    className="swamp-btn-primary col-span-2 sm:col-span-1 h-9 px-2.5 rounded-xl font-mono-num text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    +Overflow Atla
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    data-testid="admin-exp-input"
                    min={0}
                    max={50000}
                    value={customExpInput}
                    onChange={(e) => {
                      const v = Number.parseInt(e.target.value, 10);
                      setCustomExpInput(Number.isNaN(v) ? 0 : Math.max(0, Math.min(50000, v)));
                    }}
                    aria-label="Özel test Puan miktarı"
                    className="w-28 rounded-xl bg-[var(--color-dark)] border-2 border-[var(--color-swamp)] focus:border-[var(--color-cream)] focus:outline-none px-3 py-1.5 font-mono-num text-xs font-extrabold text-[var(--color-light)]"
                  />
                  <button
                    type="button"
                    data-testid="admin-add-custom-exp-btn"
                    onClick={() => {
                      const amt = Math.max(1, customExpInput);
                      onAddAdminExp(amt);
                      finishAction(`+${amt} özel test Puanı eklendi.`, false);
                    }}
                    className="swamp-btn-secondary h-9 px-3 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Puan Ekle
                  </button>
                  <button
                    type="button"
                    data-testid="admin-set-custom-exp-btn"
                    onClick={() => {
                      onSetAdminLevelExp(customExpInput);
                      finishAction(`Seviye Puan değeri ${customExpInput} olarak ayarlandı.`, false);
                    }}
                    className="swamp-btn-secondary h-9 px-3 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Seviye Puanı Ayarla
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: 5 BOSS TESTLERİ */}
          {activeTab === 'bosses' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)]">
                  5 Boss Karşılaşması (Direkt Başlat)
                </h3>
                <span className="font-mono-num text-[11px] text-[var(--color-muted)]">
                  L10 · L20 · L30 · L40 · L50
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {BOSS_TEST_ENTRIES.map((entry) => {
                  const cfg = getBossConfig(entry.level);
                  const baseExp = getBossDefeatBaseXp(entry.level);
                  return (
                    <button
                      key={entry.level}
                      type="button"
                      data-testid={`admin-launch-boss-${entry.level}`}
                      onClick={() => {
                        onLaunchLevel(entry.level);
                        finishAction(`${cfg.name} (Seviye ${entry.level}) başlatıldı.`);
                      }}
                      className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] hover:border-[var(--color-cream)] p-2.5 flex items-center gap-3 text-left transition-colors cursor-pointer"
                    >
                      <div className="w-12 h-12 rounded-lg bg-[var(--color-swamp)]/35 border border-[var(--color-swamp)] flex items-center justify-center p-1 shrink-0">
                        <SwampGhostSprite kind={entry.kind} className="w-full h-full" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold text-[var(--color-light)] leading-tight truncate">
                          {cfg.name}
                        </div>
                        <div className="font-mono-num text-[11px] font-bold text-[var(--color-cream)] mt-0.5">
                          Lv.{entry.level} · {cfg.maxHp} HP · {formatNum(cfg.baseRewardPoints)} Puan
                        </div>
                        <div className="font-mono-num text-[10px] text-[var(--color-muted)]">
                          Taban Puan: +{baseExp} · Süre: {cfg.timeLimitSeconds}s
                        </div>
                      </div>
                      <Play className="w-4 h-4 text-[var(--color-cream)] shrink-0" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>

              {/* Active Boss Controls */}
              <div className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-cream)]/60 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)]">
                    <Skull className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Aktif Boss Kontrolü</span>
                  </span>
                  <span
                    data-testid="admin-active-boss-hp"
                    className="font-mono-num text-xs font-extrabold text-[var(--color-light)]"
                  >
                    {isAdminTestActive && activeBoss && !activeBoss.defeated
                      ? `${activeBoss.name} · ${activeBoss.hp}/${activeBoss.maxHp} HP`
                      : 'Aktif Boss yok — yukarıdan bir Boss başlat'}
                  </span>
                </div>

                {isAdminTestActive && activeBoss && !activeBoss.defeated && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        data-testid="admin-set-boss-1hp-btn"
                        onClick={() => {
                          onSetAdminBossHp(1);
                          finishAction('Boss canı 1 HP (tek vuruş) olarak ayarlandı.');
                        }}
                        className="swamp-btn-secondary min-h-[38px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Zap className="w-3.5 h-3.5 text-[var(--color-cream)]" aria-hidden="true" />
                        <span>1 HP (Son Vuruş)</span>
                      </button>
                      <button
                        type="button"
                        data-testid="admin-set-boss-3hp-btn"
                        onClick={() => {
                          onSetAdminBossHp(3);
                          finishAction('Boss canı 3 HP olarak ayarlandı.');
                        }}
                        className="swamp-btn-secondary min-h-[38px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Zap className="w-3.5 h-3.5 text-[var(--color-cream)]" aria-hidden="true" />
                        <span>Son 3 Vuruş (3 HP)</span>
                      </button>
                      <button
                        type="button"
                        data-testid="admin-boss-escape-test-btn"
                        onClick={() => {
                          onTriggerAdminBossEscape();
                          finishAction('Boss ön planda saldırı hazırlığına geçirildi (Boss Saldırı Testi).');
                        }}
                        className="swamp-btn-secondary min-h-[38px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ArrowDownToLine className="w-3.5 h-3.5 text-[var(--color-cream)]" aria-hidden="true" />
                        <span>Boss Saldırı Testi</span>
                      </button>
                    </div>

                    <div
                      data-testid="admin-boss-attack-status"
                      className="rounded-lg bg-[var(--color-dark)] border border-[var(--color-swamp)] px-3 py-2 flex flex-wrap items-center justify-between gap-2 font-mono-num text-[11px]"
                    >
                      <span className="text-[var(--color-muted)]">
                        Saldırı Fazı:{' '}
                        <strong className="text-[var(--color-cream)] uppercase">
                          {activeBoss.attackPhase ?? 'approach'}
                        </strong>
                      </span>
                      <span className="text-[var(--color-muted)]">
                        Saldırı Sayısı:{' '}
                        <strong className="text-[var(--color-light)]">
                          {activeBoss.attackCount ?? 0}
                        </strong>
                      </span>
                      <span className="text-[var(--color-muted)]">
                        Tempo ({activeDiffProfile.label}):{' '}
                        <strong className="text-[var(--color-cream)]">
                          {getBossAttackProfile(activeDifficulty).cooldownSec}s
                        </strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        data-testid="admin-custom-boss-hp-input"
                        min={1}
                        max={activeBoss.maxHp}
                        value={customBossHpInput}
                        onChange={(e) => {
                          const v = Number.parseInt(e.target.value, 10);
                          setCustomBossHpInput(
                            Number.isNaN(v) ? 1 : Math.max(1, Math.min(activeBoss.maxHp, v))
                          );
                        }}
                        aria-label="Özel Boss HP"
                        className="w-24 rounded-xl bg-[var(--color-dark)] border-2 border-[var(--color-swamp)] focus:border-[var(--color-cream)] focus:outline-none px-3 py-1.5 font-mono-num text-xs font-extrabold text-[var(--color-light)]"
                      />
                      <button
                        type="button"
                        data-testid="admin-apply-custom-boss-hp-btn"
                        onClick={() => {
                          const clamped = Math.max(1, Math.min(activeBoss.maxHp, customBossHpInput));
                          onSetAdminBossHp(clamped);
                          finishAction(`Boss canı ${clamped} HP yapıldı.`);
                        }}
                        className="swamp-btn-primary h-9 px-3.5 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        Özel HP Uygula
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: HAYALET TESTLERİ (10 NORMAL + 4 NADİR) */}
          {activeTab === 'ghosts' && (
            <div className="space-y-4">
              {/* Spawn Parameters */}
              <div className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)]">
                    <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Çıkarma Ayarları (Pozisyon · Hız · Adet)</span>
                  </span>
                  <button
                    type="button"
                    data-testid="admin-force-escape-btn"
                    onClick={() => {
                      onForceAdminGhostEscape();
                      finishAction('Normal hayalet kaçış simülasyonu tetiklendi.', false);
                    }}
                    className="swamp-btn-secondary px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
                  >
                    Kaçış Simülasyonu (+1 Kaçan)
                  </button>
                </div>

                {/* Position selector */}
                <div className="space-y-1.5">
                  <div className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-muted)]">
                    Çıkış Pozisyonu (X)
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'random', label: 'Rastgele' },
                        { id: 'left', label: 'Sol (20%)' },
                        { id: 'center', label: 'Orta (50%)' },
                        { id: 'right', label: 'Sağ (80%)' },
                        { id: 'custom', label: `Özel (${customSpawnNx}%)` },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`admin-pos-${opt.id}`}
                        onClick={() => setSpawnPosMode(opt.id)}
                        className={`h-8 px-2.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                          spawnPosMode === opt.id
                            ? 'bg-[var(--color-cream)] text-[var(--color-dark)] border-[var(--color-cream)]'
                            : 'bg-[var(--color-dark)] text-[var(--color-light)] border-[var(--color-swamp)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {spawnPosMode === 'custom' && (
                    <input
                      type="range"
                      data-testid="admin-pos-slider"
                      min={14}
                      max={86}
                      value={customSpawnNx}
                      onChange={(e) => setCustomSpawnNx(Number(e.target.value))}
                      className="w-full accent-[var(--color-cream)] cursor-pointer"
                    />
                  )}
                </div>

                {/* Speed & Count */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-muted)] mb-1">
                      Test Hız Çarpanı (Sadece Admin Testi)
                    </div>
                    <div className="flex items-center gap-1.5">
                      {SPEED_PRESETS.map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          data-testid={`admin-speed-${spd}`}
                          onClick={() => {
                            setSpawnSpeed(spd);
                            onSetAdminSpeedMultiplier(spd);
                          }}
                          className={`flex-1 h-8 rounded-lg font-mono-num text-[11px] font-extrabold border cursor-pointer ${
                            spawnSpeed === spd
                              ? 'bg-[var(--color-cream)] text-[var(--color-dark)] border-[var(--color-cream)]'
                              : 'bg-[var(--color-dark)] text-[var(--color-light)] border-[var(--color-swamp)]'
                          }`}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-muted)] mb-1">
                      Çıkış Adedi
                    </div>
                    <div className="flex items-center gap-1.5">
                      {SPAWN_COUNT_PRESETS.map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          data-testid={`admin-count-${cnt}`}
                          onClick={() => setSpawnCount(cnt)}
                          className={`flex-1 h-8 rounded-lg font-mono-num text-[11px] font-extrabold border cursor-pointer ${
                            spawnCount === cnt
                              ? 'bg-[var(--color-cream)] text-[var(--color-dark)] border-[var(--color-cream)]'
                              : 'bg-[var(--color-dark)] text-[var(--color-light)] border-[var(--color-swamp)]'
                          }`}
                        >
                          ×{cnt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* 10 Normal Ghosts */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)]">
                    Normal Hayaletler (10 Tür · Bireysel Test)
                  </h3>
                  <span className="font-mono-num text-[10px] text-[var(--color-muted)]">
                    Gerçek dayanıklılık &amp; Puan değerleri
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ALL_NORMAL_GHOST_KINDS.map((kind) => {
                    const def = getCharacterDefinition(kind);
                    const baseXp = getGhostBaseXp(kind);
                    return (
                      <button
                        key={kind}
                        type="button"
                        data-testid={`admin-spawn-normal-${kind}`}
                        onClick={() => handleTriggerGhostSpawn(kind)}
                        className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] hover:border-[var(--color-cream)] p-2.5 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                      >
                        <div className="w-11 h-11 rounded-lg bg-[var(--color-swamp)]/30 border border-[var(--color-swamp)] flex items-center justify-center p-1 shrink-0">
                          <SwampGhostSprite kind={kind} className="w-full h-full" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-extrabold text-[var(--color-light)] leading-tight truncate">
                            {def.name}
                          </div>
                          <div className="font-mono-num text-[11px] font-bold text-[var(--color-cream)] mt-0.5">
                            {def.requiredHits} Vuruş · {def.points} Skor · +{baseXp} Puan
                          </div>
                          <div className="font-mono-num text-[10px] text-[var(--color-muted)]">
                            Kilit: Lv.{def.unlockLevel} · Mod: {def.defaultMovementMode === 'approach' ? 'Yaklaşan' : 'Çıkan'}
                          </div>
                        </div>
                        <Play className="w-4 h-4 text-[var(--color-cream)] shrink-0" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Level 15+ Special 4-Tap Rare Ghost */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-[11px] uppercase tracking-[0.14em] font-bold text-[#FACC15]">
                    Seviye {SPECIAL_RARE_UNLOCK_LEVEL}+ Özel Nadir Hayalet ({SPECIAL_RARE_REQUIRED_HITS} Dokunuş)
                  </h3>
                  <span className="font-mono-num text-[10px] text-[var(--color-muted)]">
                    Altın %{Math.round(SPECIAL_RARE_DROP_RATES.goldBaseChance * 100)} · Can %
                    {(SPECIAL_RARE_DROP_RATES.lifeChance * 100).toFixed(1)}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="admin-spawn-special-rare"
                  onClick={() => {
                    const nx = resolveSpawnNx();
                    onSpawnGhost('rare', {
                      nx,
                      speedMultiplier: spawnSpeed,
                      count: spawnCount,
                      encounterCategory: 'rare_special',
                    });
                    finishAction(
                      `Özel Nadir Hayalet (${SPECIAL_RARE_REQUIRED_HITS} Dokunuş) ×${spawnCount} çıkarıldı.`
                    );
                  }}
                  className="w-full rounded-xl bg-[var(--color-background)] border-2 border-[#FACC15]/70 hover:border-[#FACC15] p-2.5 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-lg bg-[#FACC15]/15 border border-[#FACC15]/60 flex items-center justify-center p-1 shrink-0">
                    <SwampGhostSprite kind="rare" className="w-full h-full" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold text-[#FEF08A] leading-tight truncate">
                      Özel Nadir Hayalet (Seviye {SPECIAL_RARE_UNLOCK_LEVEL}+)
                    </div>
                    <div className="font-mono-num text-[11px] font-bold text-[var(--color-cream)] mt-0.5">
                      {SPECIAL_RARE_REQUIRED_HITS} Vuruş · {SPECIAL_RARE_BASE_POINTS} Skor · +
                      {SPECIAL_RARE_BASE_XP} Puan
                    </div>
                    <div className="font-mono-num text-[10px] text-[var(--color-muted)]">
                      Boss seviyesi dışı · Art arda çıkmaz · Yüksek altın/can drop şansı
                    </div>
                  </div>
                  <Play className="w-4 h-4 text-[#FACC15] shrink-0" aria-hidden="true" />
                </button>
              </div>

              {/* 4 Rare Post-Boss Regular Ghosts */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)]">
                    Boss Sonrası Nadir Normal Hayaletler (Lv.15/25/35/45+)
                  </h3>
                  <span className="font-mono-num text-[10px] text-[var(--color-muted)]">
                    Bataklık Canavarı (L50) Sadece Boss
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {REGULAR_DEFEATED_BOSS_KINDS.map((kind) => {
                    const cfg = REGULAR_DEFEATED_BOSS_CONFIGS[kind];
                    const def = getCharacterDefinition(kind);
                    const baseXp = getGhostBaseXp(kind);
                    const dropCfg = DEFEATED_BOSS_REGULAR_DROP_RATES[kind];
                    return (
                      <button
                        key={kind}
                        type="button"
                        data-testid={`admin-spawn-regular-${kind}`}
                        onClick={() => handleTriggerGhostSpawn(kind)}
                        className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] hover:border-[var(--color-cream)] p-2.5 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                      >
                        <div className="w-11 h-11 rounded-lg bg-[var(--color-swamp)]/30 border border-[var(--color-swamp)] flex items-center justify-center p-1 shrink-0">
                          <SwampGhostSprite kind={kind} className="w-full h-full" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-extrabold text-[var(--color-light)] leading-tight truncate">
                            {def.name} (Normal)
                          </div>
                          <div className="font-mono-num text-[11px] font-bold text-[var(--color-cream)] mt-0.5">
                            {cfg.requiredHits} Vuruş · {cfg.basePoints} Skor · +{baseXp} Puan
                          </div>
                          <div className="font-mono-num text-[10px] text-[var(--color-muted)]">
                            Lv.{cfg.unlockLevel}+ · Altın %{Math.round((dropCfg?.goldBaseChance ?? 0.1) * 100)} · Can %
                            {((dropCfg?.lifeChance ?? 0.015) * 100).toFixed(1)}
                          </div>
                        </div>
                        <Play className="w-4 h-4 text-[var(--color-cream)] shrink-0" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: EXP & COMBO TESTLERİ */}
          {activeTab === 'exp_combo' && (
            <div className="space-y-4">
              {/* Combo Controls */}
              <div className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)]">
                    Combo Seviyesi Testi (x1 – x5)
                  </span>
                  <span
                    data-testid="admin-live-combo-readout"
                    className="font-mono-num text-xs font-extrabold text-[var(--color-light)]"
                  >
                    Aktif: x{activeComboMult} ({hud.streak} Seri)
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {COMBO_TIER_PRESETS.map((preset) => {
                    const isCurrent = activeComboMult === preset.multiplier;
                    return (
                      <button
                        key={preset.multiplier}
                        type="button"
                        data-testid={`admin-combo-x${preset.multiplier}`}
                        onClick={() => {
                          onSetAdminComboStreak(preset.streak);
                          finishAction(
                            `Combo ${preset.label} olarak ayarlandı.`,
                            false
                          );
                        }}
                        className={`h-9 px-2 rounded-xl font-mono-num text-[11px] font-extrabold border transition-colors cursor-pointer ${
                          isCurrent
                            ? 'bg-[var(--color-cream)] text-[var(--color-dark)] border-[var(--color-cream)]'
                            : 'bg-[var(--color-dark)] text-[var(--color-light)] border-[var(--color-swamp)] hover:border-[var(--color-cream)]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Isolated Difficulty Switcher */}
              <div className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)]">
                    Test Zorluk Çarpanı (İzole Oturum)
                  </span>
                  <span
                    data-testid="admin-live-difficulty-readout"
                    className="font-mono-num text-xs font-extrabold text-[var(--color-cream)]"
                  >
                    {activeDiffProfile.label} ({activeDiffProfile.shortTag})
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {DIFFICULTY_ORDER.map((diffId) => {
                    const prof = DIFFICULTY_PROFILES[diffId];
                    const selected = activeDifficulty === diffId;
                    return (
                      <button
                        key={diffId}
                        type="button"
                        data-testid={`admin-diff-${diffId}`}
                        onClick={() => {
                          onSetAdminDifficulty(diffId);
                          finishAction(
                            `Test zorluğu ${prof.label} (${prof.shortTag}) yapıldı.`,
                            false
                          );
                        }}
                        className={`h-9 px-2 rounded-xl text-[11px] font-extrabold border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--color-cream)] text-[var(--color-dark)] border-[var(--color-cream)]'
                            : 'bg-[var(--color-dark)] text-[var(--color-light)] border-[var(--color-swamp)] hover:border-[var(--color-cream)]'
                        }`}
                      >
                        {prof.label} {prof.shortTag}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live EXP Formula Calculator Table */}
              <div className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)]">
                    Canlı Puan Çarpan Hesaplayıcı (Taban × Zorluk × Combo)
                  </span>
                  <span className="font-mono-num text-[11px] font-bold text-[var(--color-light)]">
                    Toplam Çarpan: ×
                    {Number((activeDiffProfile.multiplier * activeComboMult).toFixed(2))}
                  </span>
                </div>

                <div
                  data-testid="admin-exp-formula-table"
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono-num text-xs"
                >
                  {EXP_PREVIEW_GHOSTS.map((kind) => {
                    const def = getCharacterDefinition(kind);
                    const calc = calculateGhostExpGain(kind, activeDifficulty, hud.streak);
                    return (
                      <div
                        key={kind}
                        className="rounded-lg bg-[var(--color-dark)] border border-[var(--color-swamp)] px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <span className="font-sans font-bold text-[var(--color-light)] truncate">
                          {def.name}
                        </span>
                        <span className="text-[11px] text-[var(--color-muted)] whitespace-nowrap">
                          {calc.baseXp}×{calc.difficultyMultiplier}×{calc.comboMultiplier} ={' '}
                          <strong className="text-[var(--color-cream)]">+{calc.earnedXp}</strong>
                        </span>
                      </div>
                    );
                  })}
                  {(() => {
                    const bossCalc = calculateBossExpGain(10, activeDifficulty, hud.streak);
                    return (
                      <div className="sm:col-span-2 rounded-lg bg-[var(--color-dark)] border border-[var(--color-cream)]/50 px-3 py-2 flex items-center justify-between gap-2">
                        <span className="font-sans font-bold text-[var(--color-cream)]">
                          Lv.10 Nadir Hayalet Boss Yenilgisi
                        </span>
                        <span className="text-[11px] text-[var(--color-muted)] whitespace-nowrap">
                          {bossCalc.baseXp}×{bossCalc.difficultyMultiplier}×{bossCalc.comboMultiplier}{' '}
                          ={' '}
                          <strong className="text-[var(--color-cream)]">
                            +{bossCalc.earnedXp} Puan
                          </strong>
                        </span>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: BİLDİRİM TESTLERİ */}
          {activeTab === 'notifications' && (
            <div className="space-y-4">
              {/* Level Start & Group 11 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="admin-trigger-level-start"
                  onClick={() => {
                    onTriggerAdminIntro({ variant: 'level_start', level: clampedLevel });
                    finishAction(`Seviye ${clampedLevel} başlangıç bildirimi tetiklendi.`);
                  }}
                  className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] hover:border-[var(--color-cream)] p-3 text-left cursor-pointer"
                >
                  <div className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-cream)]">
                    Seviye Başlangıç Bildirimi
                  </div>
                  <div className="text-sm font-extrabold text-[var(--color-light)] mt-0.5">
                    YENİ SEVİYE: {clampedLevel}
                  </div>
                  <div className="font-mono-num text-[11px] text-[var(--color-muted)] mt-0.5">
                    Hedef: {formatNum(getLevelRequiredXp(clampedLevel, activeDifficulty))} Puan
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="admin-trigger-group-11"
                  onClick={() => {
                    onTriggerAdminIntro({ variant: 'group_unlock' });
                    finishAction('Seviye 11 — 2. Hayalet Grubu tanıtımı tetiklendi.');
                  }}
                  className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] hover:border-[var(--color-cream)] p-3 text-left cursor-pointer"
                >
                  <div className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-cream)]">
                    Seviye 11 Grup Bildirimi
                  </div>
                  <div className="text-sm font-extrabold text-[var(--color-light)] mt-0.5">
                    2. Hayalet Grubu Açıldı!
                  </div>
                  <div className="font-mono-num text-[11px] text-[var(--color-muted)] mt-0.5">
                    6 Özel Karakter · Canlı vuruş bilgileri
                  </div>
                </button>
              </div>

              {/* Level 1-5 Ghost Intros */}
              <div>
                <h3 className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)] mb-2">
                  Seviye 1–5 Hayalet Tanıtım Bildirimleri (1. Grup)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {EARLY_INTRO_LEVELS.map((item) => {
                    const def = getCharacterDefinition(item.kind);
                    return (
                      <button
                        key={item.level}
                        type="button"
                        data-testid={`admin-trigger-intro-l${item.level}`}
                        onClick={() => {
                          onTriggerAdminIntro({ variant: 'ghost_unlock', level: item.level });
                          finishAction(`Seviye ${item.level} (${def.name}) tanıtımı gösterildi.`);
                        }}
                        className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] hover:border-[var(--color-cream)] p-2.5 flex items-center gap-2.5 text-left cursor-pointer"
                      >
                        <div className="w-10 h-10 rounded-lg bg-[var(--color-swamp)]/30 border border-[var(--color-swamp)] flex items-center justify-center p-1 shrink-0">
                          <SwampGhostSprite kind={item.kind} className="w-full h-full" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-extrabold text-[var(--color-light)] truncate">
                            Seviye {item.level} · {def.name}
                          </div>
                          <div className="font-mono-num text-[11px] text-[var(--color-cream)]">
                            {def.requiredHits} dokunuş · Tek seferlik kilit bozulmaz
                          </div>
                        </div>
                        <Bell className="w-4 h-4 text-[var(--color-cream)] shrink-0" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Level 11-15 Gradual Second Group Ghost Intros */}
              <div>
                <h3 className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)] mb-2">
                  Seviye 11–15 Kademeli Hayalet Tanıtım Bildirimleri (2. Grup)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SECOND_GROUP_INTRO_LEVELS.map((item) => {
                    const def = getCharacterDefinition(item.kind);
                    return (
                      <button
                        key={item.level}
                        type="button"
                        data-testid={`admin-trigger-intro-l${item.level}`}
                        onClick={() => {
                          onTriggerAdminIntro({ variant: 'ghost_unlock', level: item.level });
                          finishAction(`Seviye ${item.level} (${def.name}) tanıtımı gösterildi.`);
                        }}
                        className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] hover:border-[var(--color-cream)] p-2.5 flex items-center gap-2.5 text-left cursor-pointer"
                      >
                        <div className="w-10 h-10 rounded-lg bg-[var(--color-swamp)]/30 border border-[var(--color-swamp)] flex items-center justify-center p-1 shrink-0">
                          <SwampGhostSprite kind={item.kind} className="w-full h-full" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-extrabold text-[var(--color-light)] truncate">
                            Seviye {item.level} · {def.name}
                          </div>
                          <div className="font-mono-num text-[11px] text-[var(--color-cream)]">
                            {def.requiredHits} dokunuş · Kademeli açılış
                          </div>
                        </div>
                        <Bell className="w-4 h-4 text-[var(--color-cream)] shrink-0" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Boss Encounter Intros */}
              <div>
                <h3 className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)] mb-2">
                  Boss Tanıtım Ekranları (L10 – L50)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {BOSS_TEST_ENTRIES.map((entry) => {
                    const cfg = getBossConfig(entry.level);
                    return (
                      <button
                        key={entry.level}
                        type="button"
                        data-testid={`admin-trigger-boss-intro-${entry.level}`}
                        onClick={() => {
                          onTriggerAdminIntro({ variant: 'boss_intro', level: entry.level });
                          finishAction(`Lv.${entry.level} ${cfg.name} Boss bildirimi gösterildi.`);
                        }}
                        className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] hover:border-[var(--color-cream)] p-2.5 flex items-center gap-2.5 text-left cursor-pointer"
                      >
                        <div className="w-10 h-10 rounded-lg bg-[var(--color-swamp)]/35 border border-[var(--color-swamp)] flex items-center justify-center p-1 shrink-0">
                          <SwampGhostSprite kind={entry.kind} className="w-full h-full" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-extrabold text-[var(--color-light)] truncate">
                            Lv.{entry.level} · {cfg.name}
                          </div>
                          <div className="font-mono-num text-[11px] text-[var(--color-cream)]">
                            {cfg.maxHp} HP / {cfg.maxHp} dokunuş
                          </div>
                        </div>
                        <Bell className="w-4 h-4 text-[var(--color-cream)] shrink-0" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: OYUNCU VERİLERİ (SALT OKUNUR + İZOLASYON KONTROLÜ) */}
          {activeTab === 'player_data' && (
            <div className="space-y-4">
              {/* Real Profile (Read-Only) */}
              <div
                data-testid="admin-real-player-data"
                className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-swamp)] p-3.5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)]">
                    Gerçek Oyuncu Profili (Salt Okunur)
                  </span>
                  <span className="font-mono-num text-[11px] font-bold text-[var(--color-light)]">
                    {profile.username} · {isSignedIn ? 'Online Hesap' : 'Misafir'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-num text-center">
                  <div className="rounded-lg bg-[var(--color-dark)] border border-[var(--color-swamp)] p-2">
                    <div className="text-[10px] text-[var(--color-muted)]">Toplam Puan</div>
                    <div className="text-sm font-extrabold text-[var(--color-light)]">
                      {formatNum(profile.totalXp)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--color-dark)] border border-[var(--color-swamp)] p-2">
                    <div className="text-[10px] text-[var(--color-muted)]">Toplam Coin</div>
                    <div className="text-sm font-extrabold text-[#FACC15]">
                      {formatNum(profile.totalCoins)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--color-dark)] border border-[var(--color-swamp)] p-2">
                    <div className="text-[10px] text-[var(--color-muted)]">Ekstra Can</div>
                    <div className="text-sm font-extrabold text-[#FDA4AF]">
                      {formatNum(profile.extraLives)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--color-dark)] border border-[var(--color-swamp)] p-2">
                    <div className="text-[10px] text-[var(--color-muted)]">En İyi Seviye</div>
                    <div className="text-sm font-extrabold text-[var(--color-cream)]">
                      Lv.{profile.bestLevel}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--color-dark)] border border-[var(--color-swamp)] p-2">
                    <div className="text-[10px] text-[var(--color-muted)]">En İyi Skor</div>
                    <div className="text-sm font-extrabold text-[var(--color-cream)]">
                      {formatNum(profile.bestScore)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--color-dark)] border border-[var(--color-swamp)] p-2">
                    <div className="text-[10px] text-[var(--color-muted)]">En İyi Combo</div>
                    <div className="text-sm font-extrabold text-[var(--color-light)]">
                      {profile.bestCombo}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--color-dark)] border border-[var(--color-swamp)] p-2">
                    <div className="text-[10px] text-[var(--color-muted)]">Toplam Oyun</div>
                    <div className="text-sm font-extrabold text-[var(--color-light)]">
                      {profile.totalGames}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--color-dark)] border border-[var(--color-swamp)] p-2">
                    <div className="text-[10px] text-[var(--color-muted)]">Yenilen Bosslar</div>
                    <div className="text-sm font-extrabold text-[var(--color-cream)]">
                      {Object.values(persistedDefeatedBosses).filter(Boolean).length}/5
                    </div>
                  </div>
                </div>

                {/* Per-difficulty best scores */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 font-mono-num text-[11px]">
                  {DIFFICULTY_ORDER.map((diffId) => {
                    const prof = DIFFICULTY_PROFILES[diffId];
                    return (
                      <div
                        key={diffId}
                        className="rounded-lg bg-[var(--color-dark)] border border-[var(--color-swamp)] px-2 py-1.5 flex items-center justify-between gap-1"
                      >
                        <span className="font-sans text-[10px] text-[var(--color-muted)]">
                          {prof.label}
                        </span>
                        <strong className="text-[var(--color-cream)]">
                          {formatNum(getBestScoreForDifficulty(profile, diffId))}
                        </strong>
                      </div>
                    );
                  })}
                </div>

                {/* Special Ghost Collection (Read-Only) */}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 font-mono-num text-[10px]">
                  {NEW_GHOST_KINDS.map((kind: NewGhostKind) => {
                    const def = getCharacterDefinition(kind);
                    const caughtMap: Record<NewGhostKind, number> = {
                      giant: profile.caughtGiant,
                      scary: profile.caughtScary,
                      scholar: profile.caughtScholar,
                      fiery: profile.caughtFiery,
                      prankster: profile.caughtPrankster,
                      wealthy: profile.caughtWealthy,
                    };
                    return (
                      <div
                        key={kind}
                        className="rounded-lg bg-[var(--color-dark)] border border-[var(--color-swamp)] px-2 py-1.5 text-center"
                      >
                        <div className="font-sans text-[10px] text-[var(--color-light)] truncate">
                          {def.name.replace(' Hayalet', '')}
                        </div>
                        <div className="font-bold text-[var(--color-cream)]">
                          {formatNum(caughtMap[kind])}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Isolated Admin Test Session Comparison */}
              <div
                data-testid="admin-isolated-session-data"
                className="rounded-xl bg-[var(--color-background)] border-2 border-[var(--color-cream)]/60 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-[0.14em] font-bold text-[var(--color-cream)]">
                    Aktif İzole Test Oturumu (Kalıcı Kayıt Dışı)
                  </span>
                  <span className="font-mono-num text-[11px] font-bold text-[var(--color-light)]">
                    {isAdminTestActive ? 'AKTİF · İZOLE' : 'HENÜZ BAŞLATILMADI'}
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 font-mono-num text-center text-[11px]">
                  <div className="rounded-lg bg-[var(--color-dark)] px-2 py-1.5">
                    <div className="text-[9px] text-[var(--color-muted)]">Seviye</div>
                    <div className="font-bold text-[var(--color-cream)]">Lv.{hud.level}</div>
                  </div>
                  <div className="rounded-lg bg-[var(--color-dark)] px-2 py-1.5">
                    <div className="text-[9px] text-[var(--color-muted)]">Test Puan</div>
                    <div className="font-bold text-[var(--color-light)]">
                      {formatNum(hud.runXp)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--color-dark)] px-2 py-1.5">
                    <div className="text-[9px] text-[var(--color-muted)]">Test Skor</div>
                    <div className="font-bold text-[var(--color-light)]">
                      {formatNum(hud.score)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--color-dark)] px-2 py-1.5">
                    <div className="text-[9px] text-[var(--color-muted)]">Combo</div>
                    <div className="font-bold text-[var(--color-cream)]">
                      x{activeComboMult} ({hud.streak})
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--color-dark)] px-2 py-1.5">
                    <div className="text-[9px] text-[var(--color-muted)]">Can</div>
                    <div className="font-bold text-[#FDA4AF]">
                      {hud.lives}/{hud.maxLives}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--color-dark)] px-2 py-1.5">
                    <div className="text-[9px] text-[var(--color-muted)]">Kaçan</div>
                    <div className="font-bold text-[var(--color-light)]">
                      {hud.missedCount}/{hud.maxEscapedGhosts}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
