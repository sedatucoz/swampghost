import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Crown,
  Gift,
  Lock,
  Play,
  Settings,
  ShieldAlert,
  Sparkles,
  Star,
} from 'lucide-react';
import map1SwampImg from '../assets/images/map1_swamp_path_1796472864989.jpg';
import map2VillageImg from '../assets/images/map2_village_path_1796472863363.jpg';
import { type DifficultyId, getDifficultyProfile } from '../game/difficulty';
import {
  type MapZoneId,
  type WorldMapProgress,
  canStartLevel,
  getActiveLevelForZone,
  getAutomaticMapZone,
  getLevelNodeStatus,
  getMapZoneById,
  getZoneStarStats,
} from '../game/mapProgress';
import { PhoenixGhostArt } from './PhoenixGhostArt';

interface WorldMapViewProps {
  progress: WorldMapProgress;
  initialZoneId?: MapZoneId;
  difficulty: DifficultyId;
  /** When true, opened from Admin Test Panel — unlocks all 1-20 nodes for preview without mutating real player saves */
  isAdminPreview?: boolean;
  /** When true, opens with the celebratory Map 1 Completed -> Map 2 Unlocked transition sequence */
  showMap1CompletionCeremony?: boolean;
  map1RewardPoints?: number;
  onDismissCeremony?: () => void;
  onStartLevel: (level: number) => void;
  onOpenProgression?: () => void;
  progressionBadgeCount?: number;
  dailyLoginAvailable?: boolean;
  onOpenDailyLogin?: () => void;
  onOpenSettings?: () => void;
  isPhoenixOwned?: boolean;
  phoenixDisplayPrice?: string;
  onOpenPhoenixOffer?: () => void;
  onBackToTitle: () => void;
}

const MAP_ART_SRC: Record<MapZoneId, string> = {
  map1_swamp: map1SwampImg,
  map2_village: map2VillageImg,
};

export function WorldMapView({
  progress,
  initialZoneId,
  difficulty,
  isAdminPreview = false,
  showMap1CompletionCeremony = false,
  map1RewardPoints = 0,
  onDismissCeremony,
  onStartLevel,
  onOpenProgression,
  progressionBadgeCount = 0,
  dailyLoginAvailable = false,
  onOpenDailyLogin,
  onOpenSettings,
  isPhoenixOwned = false,
  phoenixDisplayPrice,
  onOpenPhoenixOffer,
  onBackToTitle,
}: WorldMapViewProps) {
  const resolvedDefaultZone: MapZoneId =
    initialZoneId ?? getAutomaticMapZone(progress);

  const [activeZoneId, setActiveZoneId] = useState<MapZoneId>(resolvedDefaultZone);
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);
  const [imgErrorByZone, setImgErrorByZone] = useState<Record<string, boolean>>({});
  const [ceremonyStage, setCeremonyStage] = useState<
    'none' | 'celebrate' | 'transitioning' | 'arrived'
  >(showMap1CompletionCeremony ? 'celebrate' : 'none');

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const focusNodeRef = useRef<HTMLButtonElement | null>(null);
  const noticeTimeoutRef = useRef<number | null>(null);

  const activeZone = useMemo(() => getMapZoneById(activeZoneId), [activeZoneId]);
  const zoneStats = useMemo(
    () => getZoneStarStats(progress, activeZoneId),
    [progress, activeZoneId]
  );
  const diffProfile = useMemo(() => getDifficultyProfile(difficulty), [difficulty]);
  const focusLevel = useMemo(
    () => getActiveLevelForZone(progress, activeZoneId, isAdminPreview),
    [progress, activeZoneId, isAdminPreview]
  );

  useEffect(() => {
    if (initialZoneId) {
      setActiveZoneId(initialZoneId);
    } else {
      setActiveZoneId(getAutomaticMapZone(progress));
    }
  }, [initialZoneId, progress]);

  useEffect(() => {
    if (showMap1CompletionCeremony) {
      setActiveZoneId('map1_swamp');
      setCeremonyStage('celebrate');
    }
  }, [showMap1CompletionCeremony]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      focusNodeRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [activeZoneId]);

  useEffect(() => {
    return () => {
      if (noticeTimeoutRef.current !== null) {
        window.clearTimeout(noticeTimeoutRef.current);
      }
    };
  }, []);

  const flashLockedNotice = (msg: string) => {
    setLockedNotice(msg);
    if (noticeTimeoutRef.current !== null) {
      window.clearTimeout(noticeTimeoutRef.current);
    }
    noticeTimeoutRef.current = window.setTimeout(() => {
      setLockedNotice(null);
    }, 2400);
  };

  /** Single-tap direct launch for unlocked levels; locked levels show feedback and never start */
  const handleNodeClick = (level: number) => {
    const allowed = isAdminPreview || canStartLevel(progress, level, false);
    if (!allowed) {
      if (level >= 11 && !progress.map2Unlocked) {
        flashLockedNotice("Gizemli Köy için önce Seviye 10 Boss'unu yen!");
      } else {
        flashLockedNotice(
          `Seviye ${level} kilitli! Önce Seviye ${Math.max(1, level - 1)}'i tamamla.`
        );
      }
      return;
    }
    onStartLevel(level);
  };

  const handleStartMap2Transition = () => {
    setCeremonyStage('transitioning');
    window.setTimeout(() => {
      setActiveZoneId('map2_village');
      setCeremonyStage('arrived');
    }, 620);
  };

  const handleCloseCeremony = (launchLevel11 = false) => {
    setCeremonyStage('none');
    onDismissCeremony?.();
    if (launchLevel11) {
      onStartLevel(11);
    }
  };

  const isSwamp = activeZoneId === 'map1_swamp';
  const canNavigateBetweenUnlockedZones = progress.map2Unlocked || isAdminPreview;

  return (
    <div
      data-testid="world-map-view"
      data-active-zone={activeZoneId}
      className={`fixed inset-0 z-30 flex flex-col overflow-hidden transition-colors duration-500 ${
        isSwamp
          ? 'bg-gradient-to-b from-[#0C1D1A] via-[#122620] to-[#091412]'
          : 'bg-gradient-to-b from-[#13142B] via-[#1B1D3A] to-[#0D0E1F]'
      }`}
    >
      {/* Slim Top Navigation Bar (NO map selection menu — automatic zone display) */}
      <header className="relative z-20 shrink-0 border-b border-white/10 bg-[#0B1218]/90 backdrop-blur-md px-3 py-2.5">
        <div className="mx-auto flex w-full max-w-[480px] items-center justify-between gap-2">
          <button
            type="button"
            data-testid="map-back-btn"
            onClick={onBackToTitle}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-bold text-[#EEF3F0] transition hover:bg-white/15 active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Ana Menü
          </button>

          <div className="flex items-center gap-1.5">
            {isAdminPreview && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-500/20 px-2 py-1 text-[10px] font-extrabold tracking-wide text-amber-200">
                <ShieldAlert className="h-3 w-3" />
                ADMIN
              </span>
            )}
            <span
              data-testid="map-difficulty-badge"
              className="rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[11px] font-extrabold text-[#EEF3F0] whitespace-nowrap"
            >
              {diffProfile.label} · {diffProfile.shortTag}
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/8 px-2 py-1 text-xs font-extrabold text-[#FDE68A] whitespace-nowrap">
              <Star className="h-3.5 w-3.5 fill-[#FBBF24] text-[#FBBF24]" />
              {zoneStats.earned}/{zoneStats.max}
            </span>
            {onOpenProgression && (
              <button
                type="button"
                data-testid="map-open-progression-btn"
                onClick={onOpenProgression}
                title="Koleksiyon, Görevler, Başarımlar ve Sandıklar"
                aria-label="Koleksiyon ve Görevleri Aç"
                className="relative inline-flex min-h-[36px] items-center justify-center rounded-xl border border-sky-300/45 bg-sky-500/20 px-2 py-1 text-[11px] font-extrabold text-sky-100 transition hover:bg-sky-500/30 active:scale-95 cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {progressionBadgeCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#EF4444] px-1 font-mono-num text-[9px] font-black text-white">
                    {progressionBadgeCount}
                  </span>
                )}
              </button>
            )}
            {onOpenDailyLogin && (
              <button
                type="button"
                data-testid="map-open-daily-login-btn"
                onClick={onOpenDailyLogin}
                title="Günlük Giriş Ödülleri"
                aria-label="Günlük Giriş Ödüllerini Aç"
                className="relative inline-flex min-h-[36px] items-center justify-center rounded-xl border border-amber-300/45 bg-amber-500/20 px-2 py-1 text-[11px] font-extrabold text-amber-200 transition hover:bg-amber-500/30 active:scale-95 cursor-pointer"
              >
                <Gift className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {dailyLoginAvailable && (
                  <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-[#EF4444] ring-2 ring-[#0B1218]" />
                )}
              </button>
            )}
            {onOpenSettings && (
              <button
                type="button"
                data-testid="map-open-settings-btn"
                onClick={onOpenSettings}
                title="Ayarlar"
                aria-label="Ayarları Aç"
                className="inline-flex min-h-[36px] items-center justify-center rounded-xl border border-white/20 bg-white/10 px-2 py-1 text-[11px] font-extrabold text-[#EEF3F0] transition hover:bg-white/20 active:scale-95 cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Locked Level Feedback Toast */}
      {lockedNotice && (
        <div
          role="status"
          data-testid="map-locked-toast"
          className="pointer-events-none fixed left-1/2 top-[68px] z-40 w-[min(74vw,340px)] min-w-[240px] max-w-[calc(100vw-24px)] -translate-x-1/2 rounded-xl border border-amber-400/45 bg-[#1B1726]/95 px-3 py-1.5 text-center text-[12px] font-bold leading-snug text-amber-200 shadow-xl backdrop-blur-md break-words"
        >
          {lockedNotice}
        </div>
      )}

      {/* Vertical Scrollable Illustrated Map Canvas */}
      <div
        ref={scrollContainerRef}
        className="relative flex-1 overflow-y-auto overscroll-contain px-2 py-3 sm:py-4"
      >
        <div
          className={`relative mx-auto w-full max-w-[460px] overflow-hidden rounded-3xl border shadow-[0_24px_60px_rgba(0,0,0,0.65)] transition-all duration-500 ${
            isSwamp
              ? 'border-emerald-400/30 bg-[#1B332A]'
              : 'border-indigo-400/35 bg-[#1B1D3B]'
          } ${ceremonyStage === 'transitioning' ? 'scale-[0.97] opacity-40 blur-[2px]' : 'scale-100 opacity-100'}`}
          style={{ aspectRatio: '9 / 16' }}
        >
          {/* Illustrated Winding Path Background (Zero-Broken-Image CSS Fallback) */}
          {!imgErrorByZone[activeZoneId] ? (
            <img
              src={MAP_ART_SRC[activeZoneId]}
              alt={activeZone.title}
              draggable={false}
              onError={() =>
                setImgErrorByZone((prev) => ({ ...prev, [activeZoneId]: true }))
              }
              className="pointer-events-none absolute inset-0 h-full w-full object-cover select-none"
            />
          ) : (
            <div
              className={`pointer-events-none absolute inset-0 ${
                isSwamp
                  ? 'bg-gradient-to-b from-[#17302A] via-[#274636] to-[#1A2F24]'
                  : 'bg-gradient-to-b from-[#1B1D3B] via-[#2B2850] to-[#161730]'
              }`}
            />
          )}

          {/* Atmospheric Framing Vignettes */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/55 via-black/20 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/55 to-transparent" />

          {/* Zone Signpost Banner */}
          <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-4">
            <div
              data-testid="world-map-signpost"
              className={`rounded-2xl border-2 px-5 py-1.5 text-center shadow-[0_8px_24px_rgba(0,0,0,0.45)] ${
                isSwamp
                  ? 'border-[#3E2A1B] bg-gradient-to-b from-[#8A6240] to-[#5F4129] text-[#FDF5E6]'
                  : 'border-[#5B689E]/70 bg-gradient-to-b from-[#292C52]/95 to-[#181A36]/95 text-[#E8ECFF]'
              }`}
            >
              <div
                data-testid="world-map-signpost-brand"
                className="font-['Fraunces',Georgia,serif] text-[10px] font-black tracking-[0.26em] text-[#FDE68A] drop-shadow-[0_1px_0_rgba(0,0,0,0.55)]"
              >
                SWAMP GHOST
              </div>
              <div className="text-[9.5px] font-extrabold tracking-[0.2em] opacity-85 leading-tight">
                HARİTA {activeZone.index} · {activeZone.subtitle.toLocaleUpperCase('tr-TR')}
              </div>
              <div className="font-['Fredoka',sans-serif] text-base font-extrabold tracking-wide leading-tight drop-shadow-[0_2px_0_rgba(0,0,0,0.45)]">
                {activeZone.shortTitle.toLocaleUpperCase('tr-TR')}
              </div>
            </div>
          </div>

          {/* Contextual Trail Return Link (ONLY visible after Map 2 is unlocked so players can replay L1-10) */}
          {canNavigateBetweenUnlockedZones && isSwamp && (
            <div className="absolute right-3 top-20 z-20">
              <button
                type="button"
                data-testid="trail-to-map2-btn"
                onClick={() => setActiveZoneId('map2_village')}
                className="inline-flex items-center gap-1 rounded-full border border-sky-300/60 bg-[#171A36]/90 px-3 py-1.5 text-[11px] font-extrabold text-sky-200 shadow-lg backdrop-blur-sm transition hover:brightness-110 active:scale-95 cursor-pointer"
              >
                <ArrowUp className="h-3.5 w-3.5" />
                Gizemli Köy (11–20)
              </button>
            </div>
          )}

          {canNavigateBetweenUnlockedZones && !isSwamp && (
            <div className="absolute left-3 top-20 z-20">
              <button
                type="button"
                data-testid="trail-to-map1-btn"
                onClick={() => setActiveZoneId('map1_swamp')}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-300/55 bg-[#0F241D]/90 px-3 py-1.5 text-[11px] font-extrabold text-emerald-200 shadow-lg backdrop-blur-sm transition hover:brightness-110 active:scale-95 cursor-pointer"
              >
                <ArrowDown className="h-3.5 w-3.5" />
                Bataklık (1–10)
              </button>
            </div>
          )}

          {/* Interactive Level Platforms Placed Along the Winding Path */}
          {activeZone.nodes.map((node) => {
            const unlocked = isAdminPreview || canStartLevel(progress, node.level, false);
            const rec = progress.completedLevels[node.level];
            const isCompleted = Boolean(rec?.completed);
            const status = getLevelNodeStatus(progress, node.level, isAdminPreview);
            const isFocusNode = node.level === focusLevel;
            const showGhostMascot = unlocked && isFocusNode;

            const isBossNode = Boolean(node.isBoss);
            const isLevel20Gate = node.level === 20;

            return (
              <div
                key={node.level}
                className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${node.xPct}%`, top: `${node.yPct}%` }}
              >
                {/* Floating Cute Swamp Ghost Mascot on Active Level */}
                {showGhostMascot && (
                  <div className="pointer-events-none absolute -top-11 left-1/2 z-20 -translate-x-1/2 animate-bounce">
                    <img
                      src="/assets/ghosts/normal.png"
                      alt="Swamp Ghost"
                      className="h-11 w-11 object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.55)]"
                    />
                  </div>
                )}

                <button
                  ref={isFocusNode ? focusNodeRef : undefined}
                  type="button"
                  data-testid={`map-node-${node.level}`}
                  data-level-status={unlocked ? status : 'locked'}
                  aria-disabled={!unlocked}
                  aria-label={
                    unlocked
                      ? `Seviye ${node.level} Başlat`
                      : `Seviye ${node.level} Kilitli`
                  }
                  onClick={() => handleNodeClick(node.level)}
                  className={`group relative flex flex-col items-center justify-center transition-transform duration-200 focus:outline-none ${
                    unlocked
                      ? 'cursor-pointer hover:scale-108 active:scale-95'
                      : 'cursor-not-allowed'
                  }`}
                >
                  {/* Glowing Pulse Ring on Active Node */}
                  {unlocked && isFocusNode && (
                    <span
                      className={`pointer-events-none absolute -inset-2 rounded-full blur-[3px] animate-pulse ${
                        isBossNode
                          ? 'bg-amber-300/65'
                          : isSwamp
                            ? 'bg-emerald-300/70'
                            : 'bg-sky-300/70'
                      }`}
                    />
                  )}

                  {/* Platform Body */}
                  {isBossNode ? (
                    <div
                      className={`relative flex flex-col items-center justify-center border-[3px] font-['Fredoka',sans-serif] font-extrabold shadow-[0_6px_0_rgba(0,0,0,0.45),0_10px_24px_rgba(0,0,0,0.55)] ${
                        isLevel20Gate
                          ? 'h-[66px] w-[76px] rounded-2xl'
                          : 'h-[66px] w-[66px] rounded-full'
                      } ${
                        !unlocked
                          ? 'border-[#1E2534] bg-gradient-to-b from-[#555E70] to-[#343B49] text-white/70'
                          : isLevel20Gate
                            ? 'border-[#1A1336] bg-gradient-to-b from-[#38BDF8] via-[#6366F1] to-[#312E81] text-white ring-2 ring-cyan-200/80'
                            : 'border-[#543208] bg-gradient-to-b from-[#FEF08A] via-[#F59E0B] to-[#B45309] text-[#3B1E04] ring-2 ring-amber-200/80'
                      }`}
                    >
                      {unlocked ? (
                        <Crown
                          className={`-mt-1 h-4 w-4 ${
                            isLevel20Gate
                              ? 'fill-cyan-200 text-cyan-100'
                              : 'fill-amber-200 text-[#78350F]'
                          }`}
                        />
                      ) : (
                        <Lock className="h-3.5 w-3.5 text-white/75" />
                      )}
                      <span className="text-xl leading-none drop-shadow-[0_1px_0_rgba(0,0,0,0.35)]">
                        {node.level}
                      </span>
                      <span className="mt-0.5 text-[9px] font-black tracking-wider opacity-90">
                        {node.bossLabel}
                      </span>
                    </div>
                  ) : (
                    <div
                      className={`relative flex h-[54px] w-[54px] flex-col items-center justify-center rounded-full border-[3px] font-['Fredoka',sans-serif] font-extrabold shadow-[0_5px_0_rgba(0,0,0,0.45),0_8px_18px_rgba(0,0,0,0.4)] ${
                        !unlocked
                          ? 'border-[#1C212C] bg-gradient-to-b from-[#596170] to-[#3A404D] text-white/75'
                          : isCompleted
                            ? isSwamp
                              ? 'border-[#143523] bg-gradient-to-b from-[#6EE7B7] via-[#22C55E] to-[#15803D] text-white'
                              : 'border-[#252452] bg-gradient-to-b from-[#FDE68A] via-[#F59E0B] to-[#B45309] text-[#2A1503]'
                            : isSwamp
                              ? 'border-[#123824] bg-gradient-to-b from-[#A7F3D0] via-[#34D399] to-[#059669] text-[#052E16] ring-2 ring-white/85'
                              : 'border-[#1A2A52] bg-gradient-to-b from-[#BAE6FD] via-[#38BDF8] to-[#0284C7] text-[#082F49] ring-2 ring-white/85'
                      }`}
                    >
                      <span className="text-lg leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]">
                        {node.level}
                      </span>
                      {!unlocked && (
                        <Lock className="mt-0.5 h-3 w-3 text-white/80" />
                      )}
                    </div>
                  )}

                  {/* Earned Stars Beneath Completed Nodes */}
                  {isCompleted && (
                    <div className="mt-1 flex items-center gap-0.5 rounded-full bg-black/55 px-1.5 py-0.5 backdrop-blur-[2px]">
                      {[1, 2, 3].map((starIdx) => (
                        <Star
                          key={starIdx}
                          className={`h-3 w-3 ${
                            (rec?.stars ?? 0) >= starIdx
                              ? 'fill-[#FBBF24] text-[#F59E0B]'
                              : 'fill-white/15 text-white/30'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* Compact Floating Legendary Phoenix Offer Emblem (re-openable anytime on World Map) */}
        {onOpenPhoenixOffer && (
          <div className="pointer-events-none fixed bottom-12 right-3 z-30">
            <button
              type="button"
              data-testid="map-phoenix-offer-btn"
              onClick={onOpenPhoenixOffer}
              aria-label="Efsanevi Anka Hayaleti Teklifini Aç"
              className="pointer-events-auto group flex items-center gap-1.5 rounded-2xl border-2 border-[#F5C95B]/90 bg-gradient-to-b from-[#3B1B0F]/95 to-[#1E0C07]/95 pl-1.5 pr-2.5 py-1 shadow-[0_8px_24px_rgba(0,0,0,0.6),0_0_18px_rgba(255,148,38,0.4)] hover:brightness-110 active:scale-95 transition cursor-pointer"
            >
              <PhoenixGhostArt className="w-9 h-9 shrink-0 -my-1" />
              <div className="text-left leading-tight">
                <div className="text-[9px] font-black tracking-wider text-[#FDE68A]">
                  EFSANEVİ ANKA
                </div>
                <div className="text-[10px] font-extrabold text-[#FFF3D1]">
                  {isPhoenixOwned ? 'Sahipsin ✓' : phoenixDisplayPrice || '₺19,99'}
                </div>
              </div>
            </button>
          </div>
        )}
      </div>

      {/* Slim Informational Bottom Bar (No extra confirmation step — tap any open node directly!) */}
      <footer className="relative z-20 shrink-0 border-t border-white/10 bg-[#0B1218]/92 px-3 py-2 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-[480px] items-center justify-between gap-2 text-xs">
          <span className="font-bold text-white/90 truncate">
            {activeZone.title} · {zoneStats.completedCount}/{zoneStats.totalCount} tamamlandı
          </span>
          <span className="shrink-0 font-semibold text-emerald-300/90">
            {progress.map2Completed && !isSwamp
              ? 'İlk Sürüm Tamamlandı ★'
              : 'Açık seviyeye dokun → Oyna'}
          </span>
        </div>
      </footer>

      {/* Map 1 Completion -> Map 2 Unlock Ceremony & Transition Overlay */}
      {ceremonyStage !== 'none' && (
        <div
          data-testid="map1-completion-ceremony"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          {ceremonyStage === 'celebrate' && (
            <div className="w-full max-w-sm rounded-3xl border border-emerald-400/45 bg-gradient-to-b from-[#132C24] to-[#0B1815] p-6 text-center shadow-2xl">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/50 bg-amber-400/20 text-amber-300">
                <Crown className="h-8 w-8 fill-amber-300/35" />
              </div>
              <div className="text-[11px] font-black uppercase tracking-[0.2em] text-emerald-300">
                HARİTA 1 TAMAMLANDI
              </div>
              <h2 className="mt-1 font-['Fredoka',sans-serif] text-2xl font-extrabold text-white">
                Bataklık Temizlendi!
              </h2>
              <p className="mt-2 text-sm text-white/80 leading-relaxed">
                Seviye 10 Nadir Hayalet Boss yenildi! Yeni bölge{' '}
                <strong className="text-sky-300">Harita 2 · Gizemli Köy</strong> artık
                açık.
              </p>
              {map1RewardPoints > 0 && (
                <div className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-amber-300/35 bg-amber-400/15 px-3 py-1.5 text-xs font-extrabold text-amber-200">
                  <Sparkles className="h-3.5 w-3.5" />
                  Boss Ödülü Alındı: +{map1RewardPoints.toLocaleString('tr-TR')} Puan
                </div>
              )}
              <div className="mt-5 flex flex-col gap-2">
                <button
                  type="button"
                  data-testid="map-transition-to-map2-btn"
                  onClick={handleStartMap2Transition}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#34D399] to-[#38BDF8] px-4 py-3 font-['Fredoka',sans-serif] text-base font-extrabold text-[#06181F] shadow-lg transition hover:brightness-110 active:scale-95 cursor-pointer"
                >
                  Harita 2&apos;ye Geç · Gizemli Köy
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {ceremonyStage === 'transitioning' && (
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="h-12 w-12 animate-spin rounded-full border-4 border-sky-400/30 border-t-sky-300" />
              <div className="font-['Fredoka',sans-serif] text-xl font-extrabold text-sky-200">
                Gizemli Köye Geçiliyor...
              </div>
            </div>
          )}

          {ceremonyStage === 'arrived' && (
            <div className="w-full max-w-sm rounded-3xl border border-sky-400/45 bg-gradient-to-b from-[#1E2144] to-[#111329] p-6 text-center shadow-2xl">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-300/45 bg-sky-400/20 text-sky-200">
                <Sparkles className="h-7 w-7" />
              </div>
              <div className="text-[11px] font-black uppercase tracking-[0.2em] text-sky-300">
                HARİTA 2 AÇILDI
              </div>
              <h2 className="mt-1 font-['Fredoka',sans-serif] text-2xl font-extrabold text-white">
                Gizemli Köy
              </h2>
              <p className="mt-2 text-sm text-white/80 leading-relaxed">
                Seviye 11–20 arasındaki 5 yeni hayalet ve Seviye 20 Dev Hayalet Boss seni
                bekliyor!
              </p>
              <div className="mt-5 flex flex-col gap-2">
                <button
                  type="button"
                  data-testid="map-start-level-11-btn"
                  onClick={() => handleCloseCeremony(true)}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#38BDF8] to-[#6366F1] px-4 py-3 font-['Fredoka',sans-serif] text-base font-extrabold text-white shadow-lg transition hover:brightness-110 active:scale-95 cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Seviye 11&apos;e Başla
                </button>
                <button
                  type="button"
                  onClick={() => handleCloseCeremony(false)}
                  className="min-h-[42px] w-full rounded-xl border border-white/15 bg-white/8 px-4 py-2 text-xs font-bold text-white/85 transition hover:bg-white/15 cursor-pointer"
                >
                  Harita 2&apos;yi Gör
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
