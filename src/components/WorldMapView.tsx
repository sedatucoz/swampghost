import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Crown,
  Flame,
  Gift,
  Lock,
  Play,
  Settings,
  ShieldAlert,
  Sparkles,
  Star,
} from 'lucide-react';
import worldMapFullImg from '../assets/images/world_map_full_1_20.jpg';
import worldMapUnlitImg from '../assets/images/world_map_unlit_1_20.jpg';
import { type DifficultyId, getDifficultyProfile } from '../game/difficulty';
import {
  type MapZoneId,
  type WorldMapProgress,
  canStartLevel,
  getAutomaticMapZone,
  getLevelNodeStatus,
  getMapZoneById,
  getMapZoneForLevel,
  getZoneStarStats,
} from '../game/mapProgress';
import { resolveNextPlayableLevel } from '../game/worldMapPath';
import {
  DARK_LANTERN_UNLIT_ASSET_PATH,
  DRAG_SCROLL_THRESHOLD_PX,
  FULL_MAP_LANTERN_HOTSPOTS,
  FULL_MAP_PLAQUE_HOTSPOTS,
  MAP_REGIONAL_GHOSTS,
  WORLD_MAP_FULL_DIMENSIONS,
  computeCenteredScrollTopForLevel,
  computeDarkLanternOverlayRect,
  isLevelLanternLit,
  isScrollDragGesture,
  resolveActiveZoneFromScroll,
} from '../game/worldMapReferenceHotspots';
import { SwampButton } from './SwampButton';

interface WorldMapViewProps {
  progress: WorldMapProgress;
  /** Real persisted levels started/played by the player on this difficulty (drives lantern lighting) */
  playedLevels?: readonly number[];
  initialZoneId?: MapZoneId;
  /** Optional explicit focus level (e.g. returning from Level Complete) that overrides stale scroll memory */
  initialFocusLevel?: number | null;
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
  isDragonOwned?: boolean;
  dragonEvolutionLevel?: number;
  dragonDisplayPrice?: string;
  onOpenDragonInfo?: () => void;
  onActiveZoneChange?: (zoneId: MapZoneId) => void;
  onBackToTitle: () => void;
}

/** Preserves the player's manual vertical scroll position across modal toggles / returns */
const savedScrollTopByDifficulty = new Map<DifficultyId, number>();

export function WorldMapView({
  progress,
  playedLevels = [],
  initialZoneId,
  initialFocusLevel = null,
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
  phoenixDisplayPrice = '₺49,99',
  onOpenPhoenixOffer,
  isDragonOwned = false,
  dragonEvolutionLevel = 1,
  dragonDisplayPrice = '249,99 TL',
  onOpenDragonInfo,
  onActiveZoneChange,
  onBackToTitle,
}: WorldMapViewProps) {
  const resolvedDefaultZone: MapZoneId =
    initialFocusLevel !== null && initialFocusLevel !== undefined
      ? getMapZoneForLevel(initialFocusLevel).id
      : initialZoneId ?? getAutomaticMapZone(progress);

  const [activeZoneId, setActiveZoneId] = useState<MapZoneId>(resolvedDefaultZone);
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);
  const [ceremonyStage, setCeremonyStage] = useState<
    'none' | 'celebrate' | 'transitioning' | 'arrived'
  >(showMap1CompletionCeremony ? 'celebrate' : 'none');

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const noticeTimeoutRef = useRef<number | null>(null);
  const hasInitializedScrollRef = useRef(false);

  // Pointer drag-scroll & tap-vs-drag guard state (prevents accidental clicks while scrolling)
  const pointerStateRef = useRef<{
    active: boolean;
    isMouse: boolean;
    startX: number;
    startY: number;
    startScrollTop: number;
    didDrag: boolean;
  }>({
    active: false,
    isMouse: false,
    startX: 0,
    startY: 0,
    startScrollTop: 0,
    didDrag: false,
  });
  const lastDragEndAtRef = useRef<number>(0);

  const activeZone = useMemo(() => getMapZoneById(activeZoneId), [activeZoneId]);
  const zoneStats = useMemo(
    () => getZoneStarStats(progress, activeZoneId),
    [progress, activeZoneId]
  );
  const diffProfile = useMemo(() => getDifficultyProfile(difficulty), [difficulty]);

  const currentFocusLevel = useMemo(() => {
    if (showMap1CompletionCeremony) return 10;
    if (isAdminPreview && initialZoneId) {
      return getMapZoneById(initialZoneId).levelStart;
    }
    return resolveNextPlayableLevel(progress);
  }, [progress, isAdminPreview, initialZoneId, showMap1CompletionCeremony]);

  const litLevelSet = useMemo(() => {
    const set = new Set<number>();
    for (const spot of FULL_MAP_LANTERN_HOTSPOTS) {
      if (isLevelLanternLit(progress, spot.level, playedLevels)) {
        set.add(spot.level);
      }
    }
    return set;
  }, [progress, playedLevels]);

  const litLanternSpots = useMemo(
    () => FULL_MAP_LANTERN_HOTSPOTS.filter((spot) => litLevelSet.has(spot.level)),
    [litLevelSet]
  );

  const unlitLanternSpots = useMemo(
    () => FULL_MAP_LANTERN_HOTSPOTS.filter((spot) => !litLevelSet.has(spot.level)),
    [litLevelSet]
  );

  const scrollToLevel = useCallback((level: number, behavior: ScrollBehavior = 'auto') => {
    const scroller = scrollContainerRef.current;
    const content = contentRef.current;
    if (!scroller || !content) return;
    const contentHeight = content.clientHeight;
    const viewportHeight = scroller.clientHeight;
    if (contentHeight <= 0 || viewportHeight <= 0) return;
    const targetTop = computeCenteredScrollTopForLevel(level, contentHeight, viewportHeight);
    scroller.scrollTo({ top: targetTop, behavior });
  }, []);

  // Initial scroll centering on current focus level (or restoring saved manual scroll)
  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      const scroller = scrollContainerRef.current;
      const content = contentRef.current;
      if (!scroller || !content) return;

      if (showMap1CompletionCeremony) {
        setActiveZoneId('map1_swamp');
        setCeremonyStage('celebrate');
        scrollToLevel(10, 'auto');
        hasInitializedScrollRef.current = true;
        return;
      }

      if (!hasInitializedScrollRef.current) {
        if (initialFocusLevel !== null && initialFocusLevel !== undefined) {
          const clampedFocus = Math.max(1, Math.min(20, Math.floor(initialFocusLevel)));
          scrollToLevel(clampedFocus, 'auto');
          setActiveZoneId(getMapZoneForLevel(clampedFocus).id);
        } else {
          const savedScroll = savedScrollTopByDifficulty.get(difficulty);
          if (savedScroll !== undefined && !isAdminPreview) {
            const maxScroll = Math.max(0, content.clientHeight - scroller.clientHeight);
            const clamped = Math.max(0, Math.min(maxScroll, savedScroll));
            scroller.scrollTop = clamped;
            setActiveZoneId(
              resolveActiveZoneFromScroll(clamped, scroller.clientHeight, content.clientHeight)
            );
          } else {
            const targetLevel =
              isAdminPreview && initialZoneId
                ? getMapZoneById(initialZoneId).levelStart
                : currentFocusLevel;
            scrollToLevel(targetLevel, 'auto');
            setActiveZoneId(getMapZoneForLevel(targetLevel).id);
          }
        }
        hasInitializedScrollRef.current = true;
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [
    difficulty,
    initialZoneId,
    initialFocusLevel,
    currentFocusLevel,
    isAdminPreview,
    showMap1CompletionCeremony,
    scrollToLevel,
  ]);

  useEffect(() => {
    onActiveZoneChange?.(activeZoneId);
  }, [activeZoneId, onActiveZoneChange]);

  useEffect(() => {
    return () => {
      if (noticeTimeoutRef.current !== null) {
        window.clearTimeout(noticeTimeoutRef.current);
      }
    };
  }, []);

  const handleScroll = useCallback(() => {
    const scroller = scrollContainerRef.current;
    const content = contentRef.current;
    if (!scroller || !content) return;

    savedScrollTopByDifficulty.set(difficulty, scroller.scrollTop);
    const nextZone = resolveActiveZoneFromScroll(
      scroller.scrollTop,
      scroller.clientHeight,
      content.clientHeight
    );
    setActiveZoneId((prev) => (prev === nextZone ? prev : nextZone));
  }, [difficulty]);

  // Smooth desktop mouse click-and-drag scrolling + touch drag detection
  const handleContainerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const scroller = scrollContainerRef.current;
    pointerStateRef.current = {
      active: true,
      isMouse: e.pointerType === 'mouse',
      startX: e.clientX,
      startY: e.clientY,
      startScrollTop: scroller?.scrollTop ?? 0,
      didDrag: false,
    };
  };

  const handleContainerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = pointerStateRef.current;
    if (!st.active) return;
    const scroller = scrollContainerRef.current;
    const currentScrollTop = scroller?.scrollTop ?? st.startScrollTop;
    const scrollDelta = currentScrollTop - st.startScrollTop;

    if (
      isScrollDragGesture(
        st.startX,
        st.startY,
        e.clientX,
        e.clientY,
        scrollDelta,
        DRAG_SCROLL_THRESHOLD_PX
      )
    ) {
      st.didDrag = true;
      lastDragEndAtRef.current = Date.now();
    }

    if (st.isMouse && st.didDrag && scroller) {
      const dy = e.clientY - st.startY;
      scroller.scrollTop = st.startScrollTop - dy;
    }
  };

  const handleContainerPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = pointerStateRef.current;
    if (!st.active) return;
    const scroller = scrollContainerRef.current;
    const scrollDelta = (scroller?.scrollTop ?? st.startScrollTop) - st.startScrollTop;
    if (
      st.didDrag ||
      isScrollDragGesture(
        st.startX,
        st.startY,
        e.clientX,
        e.clientY,
        scrollDelta,
        DRAG_SCROLL_THRESHOLD_PX
      )
    ) {
      lastDragEndAtRef.current = Date.now();
    }
    st.active = false;
  };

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
    if (Date.now() - lastDragEndAtRef.current < 260) {
      return;
    }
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
    setActiveZoneId(level >= 11 ? 'map2_village' : 'map1_swamp');
    onStartLevel(level);
  };

  const handleStartMap2Transition = () => {
    setCeremonyStage('transitioning');
    window.setTimeout(() => {
      setActiveZoneId('map2_village');
      scrollToLevel(11, 'smooth');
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

  return (
    <div
      data-testid="world-map-view"
      data-active-zone={activeZoneId}
      data-map-layout="scrollable-1-20"
      className="fixed inset-0 z-30 flex justify-center overflow-hidden bg-[#081016] select-none"
    >
      {/* Locked Level Feedback Toast */}
      {lockedNotice && (
        <div
          role="status"
          data-testid="map-locked-toast"
          className="pointer-events-none fixed left-1/2 top-[64px] z-50 w-[min(78vw,340px)] min-w-[230px] max-w-[calc(100vw-24px)] -translate-x-1/2 rounded-xl border border-amber-400/45 bg-[#1B1726]/95 px-3 py-1.5 text-center text-[12px] font-bold leading-snug text-amber-200 shadow-xl break-words"
        >
          {lockedNotice}
        </div>
      )}

      {/* Centered Mobile-Proportional Game Column: Fixed Top Bar + Scrollable 1–20 Map + Fixed Bottom Bar */}
      <div
        data-testid="world-map-stage"
        className="relative flex h-full w-full max-w-[468px] flex-col overflow-hidden bg-[#081016] shadow-[0_0_50px_rgba(0,0,0,0.85)]"
      >
        {/* FIXED TOP NAVIGATION BAR — Always Stays Pinned While Map Scrolls */}
        <header
          data-testid="world-map-top-bar"
          className="z-20 flex h-[54px] shrink-0 items-center justify-between border-b border-[#1A2D38] bg-[#081016] px-2.5"
        >
          <button
            type="button"
            data-testid="map-back-btn"
            onClick={onBackToTitle}
            aria-label="Ana Menü"
            className="inline-flex h-[38px] shrink-0 items-center gap-1.5 rounded-[11px] border border-[#314452] bg-[#101B24] px-2.5 text-[11.5px] sm:text-[12.5px] font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-[#172633] active:scale-95 transition cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-white" aria-hidden="true" />
            <span>Ana Menü</span>
          </button>

          <div className="flex h-full items-center gap-1.5 shrink-0">
            {isAdminPreview && (
              <span className="inline-flex items-center gap-0.5 rounded-lg border border-amber-400/50 bg-amber-500/20 px-1 py-0.5 text-[9px] font-extrabold tracking-wide text-amber-200">
                <ShieldAlert className="h-2.5 w-2.5" aria-hidden="true" />
                ADM
              </span>
            )}
            <span
              data-testid="map-difficulty-badge"
              className="inline-flex h-[32px] items-center rounded-[9px] border border-[#314452] bg-[#0F1A22] px-2 text-[10.5px] sm:text-[11px] font-extrabold uppercase tracking-wide text-white/95 whitespace-nowrap"
            >
              {diffProfile.label.toLocaleUpperCase('tr-TR')}
            </span>
            <span
              data-testid="map-stars-counter"
              className="inline-flex h-[32px] items-center gap-1 rounded-[9px] border border-[#314452] bg-[#0F1A22] px-2 text-[10.5px] sm:text-[11.5px] font-extrabold tabular-nums text-white whitespace-nowrap"
            >
              <Star
                className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 fill-[#FACC15] text-[#FACC15]"
                aria-hidden="true"
              />
              {zoneStats.earned}/{zoneStats.max}
            </span>
            {onOpenProgression && (
              <button
                type="button"
                data-testid="map-open-progression-btn"
                onClick={onOpenProgression}
                title="Koleksiyon, Görevler, Başarımlar ve Sandıklar"
                aria-label="Koleksiyon ve Görevleri Aç"
                className="relative flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] border-[1.5px] border-[#2CC7EE] bg-[#0D212D] text-white shadow-[0_0_10px_rgba(44,199,238,0.28)] hover:brightness-115 active:scale-95 transition cursor-pointer"
              >
                <BookOpen className="h-4 w-4 text-[#F0F9FF]" aria-hidden="true" />
                {progressionBadgeCount > 0 && (
                  <span
                    data-testid="map-progression-badge"
                    className="absolute -right-1.5 -top-1.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#F02A2A] px-1 font-mono-num text-[9.5px] font-black leading-none text-white shadow-[0_2px_6px_rgba(0,0,0,0.68)]"
                  >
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
                className="relative flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] border-[1.5px] border-[#C88A2E] bg-[#1E170D] text-[#FBBF24] shadow-[0_0_10px_rgba(200,138,46,0.2)] hover:brightness-115 active:scale-95 transition cursor-pointer"
              >
                <Gift className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
                {dailyLoginAvailable && (
                  <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#F02A2A] ring-2 ring-[#081016]" />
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
                className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] border border-[#314452] bg-[#101B24] text-white/95 hover:bg-[#172633] active:scale-95 transition cursor-pointer"
              >
                <Settings className="h-4 w-4 text-white/95" aria-hidden="true" />
              </button>
            )}
          </div>
        </header>

        {/* VERTICALLY SCROLLABLE 1–20 MAP VIEWPORT */}
        <div className="relative min-h-0 flex-1 overflow-hidden bg-[#081016]">
          <div
            ref={scrollContainerRef}
            data-testid="world-map-scroll-container"
            onScroll={handleScroll}
            onPointerDown={handleContainerPointerDown}
            onPointerMove={handleContainerPointerMove}
            onPointerUp={handleContainerPointerEnd}
            onPointerCancel={handleContainerPointerEnd}
            className="h-full w-full overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y [&::-webkit-scrollbar]:hidden"
            style={{ scrollbarWidth: 'none' }}
          >
            {/* Full Seamless 1–20 Proportional Mural Canvas (768 × 3148, exact ratio) */}
            <div
              ref={contentRef}
              data-testid="world-map-mural-canvas"
              className="relative w-full"
              style={{
                aspectRatio: `${WORLD_MAP_FULL_DIMENSIONS.width} / ${WORLD_MAP_FULL_DIMENSIONS.height}`,
              }}
            >
              {/* LAYER 1A: Seamless Ghost-Free 1–20 Map Base With Extinguished (Unlit) Lanterns */}
              <img
                data-testid="world-map-full-image"
                src={worldMapUnlitImg}
                alt="Swamp Ghost 1–20 Dünya Haritası — Bataklık ve Gizemli Köy"
                draggable={false}
                className="pointer-events-none block h-full w-full select-none"
              />

              {/* LAYER 1B: Progress-Driven Original Lit Lantern Glow Patches (Pixel-Exact Original Lit Pixels ONLY for Played/Completed Levels) */}
              {litLanternSpots.length > 0 && (
                <div
                  data-testid="world-map-lit-lanterns-layer"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-[5] overflow-hidden select-none"
                >
                  {litLanternSpots.map((spot) => {
                    const bodyH = Math.max(1.2, spot.starPillRect.topPct - spot.topPct);
                    const cxPct = spot.leftPct + spot.widthPct * 0.5;
                    const cyPct = spot.topPct + bodyH * 0.52;
                    const rxPct = spot.widthPct * 0.92;
                    const ryPct = bodyH * 0.88;
                    const bx = cxPct - rxPct;
                    const by = cyPct - ryPct;
                    const bw = rxPct * 2;
                    const bh = ryPct * 2;
                    const radialMask =
                      'radial-gradient(ellipse 50% 50% at 50% 50%, #000 0%, #000 58%, rgba(0,0,0,0.72) 82%, transparent 100%)';
                    return (
                      <div
                        key={`lit-lantern-patch-${spot.level}`}
                        data-testid={`map-lantern-lit-patch-${spot.level}`}
                        className="pointer-events-none absolute overflow-hidden"
                        style={{
                          left: `${bx}%`,
                          top: `${by}%`,
                          width: `${bw}%`,
                          height: `${bh}%`,
                          WebkitMaskImage: radialMask,
                          maskImage: radialMask,
                        }}
                      >
                        <img
                          src={worldMapFullImg}
                          alt=""
                          draggable={false}
                          className="pointer-events-none absolute block max-w-none select-none"
                          style={{
                            width: `${(100 / bw) * 100}%`,
                            height: `${(100 / bh) * 100}%`,
                            left: `${-(bx / bw) * 100}%`,
                            top: `${-(by / bh) * 100}%`,
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              {/* LAYER 1B-UNLIT: User's Dark Unlit Lantern Artwork + Separate Centered Silver-White Level Numbers for Unplayed Levels */}
              {unlitLanternSpots.length > 0 && (
                <div
                  data-testid="world-map-unlit-lanterns-layer"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-[6] overflow-hidden select-none"
                >
                  {unlitLanternSpots.map((spot) => {
                    const rect = computeDarkLanternOverlayRect(spot);
                    const isTwoDigit = spot.level >= 10;
                    const numberFontSize = spot.isBoss
                      ? '28cqw'
                      : isTwoDigit
                      ? '27cqw'
                      : '35cqw';

                    return (
                      <div
                        key={`dark-lantern-${spot.level}`}
                        data-testid={`map-lantern-dark-${spot.level}`}
                        data-boss={spot.isBoss ? 'true' : 'false'}
                        className="pointer-events-none absolute select-none"
                        style={{
                          left: `${rect.leftPct}%`,
                          top: `${rect.topPct}%`,
                          width: `${rect.widthPct}%`,
                          height: `${rect.heightPct}%`,
                          containerType: 'inline-size',
                        }}
                      >
                        {/* Soft dark ground-shadow feather behind the dark lantern to cleanly absorb underlying extinguished wisps */}
                        <div
                          className="pointer-events-none absolute -inset-x-[18%] -inset-y-[6%]"
                          style={{
                            background:
                              'radial-gradient(ellipse 50% 48% at 50% 60%, rgba(12, 18, 24, 0.94) 0%, rgba(12, 18, 24, 0.72) 56%, transparent 100%)',
                          }}
                        />

                        {/* Preserved Boss Crown Detail for Unplayed Boss Levels (10 & 20) — Weathered Antique Gold, Zero Neon Glow */}
                        {spot.isBoss && (
                          <svg
                            data-testid={`map-lantern-dark-boss-crown-${spot.level}`}
                            viewBox="0 0 64 38"
                            fill="none"
                            aria-hidden="true"
                            className="pointer-events-none absolute left-1/2 top-[-3%] z-[3] w-[62%] -translate-x-1/2 drop-shadow-[0_2px_3px_rgba(0,0,0,0.92)]"
                          >
                            <defs>
                              <linearGradient id={`bossCrownGrad-${spot.level}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#E2B94D" />
                                <stop offset="52%" stopColor="#B1842B" />
                                <stop offset="100%" stopColor="#6B4D16" />
                              </linearGradient>
                            </defs>
                            <path
                              d="M8 29L4 11L19 19L32 5L45 19L60 11L56 29H8Z"
                              fill={`url(#bossCrownGrad-${spot.level})`}
                              stroke="#11151A"
                              strokeWidth="3.4"
                              strokeLinejoin="round"
                            />
                            <rect
                              x="7"
                              y="27"
                              width="50"
                              height="7.5"
                              rx="2.8"
                              fill="#8E6820"
                              stroke="#11151A"
                              strokeWidth="3"
                            />
                            <circle cx="32" cy="4.8" r="3.2" fill="#F0CA65" stroke="#11151A" strokeWidth="2.1" />
                            <circle cx="4.8" cy="10.2" r="2.8" fill="#D4AA42" stroke="#11151A" strokeWidth="2.1" />
                            <circle cx="59.2" cy="10.2" r="2.8" fill="#D4AA42" stroke="#11151A" strokeWidth="2.1" />
                            <circle cx="32" cy="21" r="2.6" fill="#B63030" stroke="#11151A" strokeWidth="1.5" />
                          </svg>
                        )}

                        {/* User's Direct Transparent Dark Lantern Image (Exact Metal, Glass & Shadow Artwork, Zero Glow) */}
                        <img
                          src={DARK_LANTERN_UNLIT_ASSET_PATH}
                          alt=""
                          draggable={false}
                          className="pointer-events-none relative z-[1] block h-full w-full object-contain select-none"
                          style={{
                            filter: 'drop-shadow(0 3px 4px rgba(0,0,0,0.72))',
                          }}
                        />

                        {/* Separate Dynamic Silver-White Level Number Layer Centered Inside Front Glass Pane */}
                        <span
                          data-testid={`map-lantern-dark-num-${spot.level}`}
                          data-font-family="Fredoka"
                          className="pointer-events-none absolute left-1/2 z-[2] -translate-x-1/2 -translate-y-1/2 font-['Fredoka','Plus_Jakarta_Sans',sans-serif] font-bold leading-none tracking-tight select-none"
                          style={{
                            top: spot.isBoss ? '57.5%' : '64%',
                            fontSize: numberFontSize,
                            color: '#EBF1F8',
                            WebkitTextStroke: '1.35px rgba(10, 14, 19, 0.94)',
                            paintOrder: 'stroke fill',
                            textShadow: '0 2px 3px rgba(0, 0, 0, 0.9)',
                          }}
                        >
                          {spot.level}
                        </span>

                        {/* Boss Designation Label Inside Lower Front Glass Pane for Unplayed Boss Levels (10 & 20) */}
                        {spot.isBoss && (
                          <span
                            data-testid={`map-lantern-dark-boss-label-${spot.level}`}
                            className="pointer-events-none absolute left-1/2 top-[76.5%] z-[2] -translate-x-1/2 -translate-y-1/2 font-['Fredoka','Plus_Jakarta_Sans',sans-serif] font-bold uppercase leading-none tracking-[0.04em] select-none"
                            style={{
                              fontSize: '14.5cqw',
                              color: '#E7CFA0',
                              WebkitTextStroke: '1.05px rgba(10, 14, 19, 0.96)',
                              paintOrder: 'stroke fill',
                              textShadow: '0 1px 2px rgba(0, 0, 0, 0.95)',
                            }}
                          >
                            BOSS
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* LAYER 1C: Exact 12 Regional Reference Ghosts (Bataklık 1–9, LVL 10 Boss, Gizemli Köy 11–19, LVL 20 Boss) */}
              {MAP_REGIONAL_GHOSTS.map((ghost) => (
                <div
                  key={`regional-ghost-${ghost.id}`}
                  data-testid={`map-ghost-${ghost.id}`}
                  data-ghost-zone={ghost.zoneId}
                  data-ghost-bucket={ghost.regionBucket}
                  data-ghost-boss={ghost.isBoss ? 'true' : 'false'}
                  aria-hidden="true"
                  className="pointer-events-none absolute z-[7] flex flex-col items-center justify-center select-none"
                  style={{
                    left: `${ghost.leftPct}%`,
                    top: `${ghost.topPct}%`,
                    width: `${ghost.widthPct}%`,
                    height: `${ghost.heightPct}%`,
                  }}
                >
                  <div
                    className="swamp-map-ghost-float relative flex h-full w-full flex-col items-center justify-center"
                    style={{
                      animationDelay: `${ghost.floatDelaySec}s`,
                      animationDuration: `${ghost.floatDurationSec}s`,
                    }}
                  >
                    <img
                      src={ghost.spritePath}
                      alt={ghost.labelTr}
                      draggable={false}
                      className="h-full w-full object-contain select-none"
                      style={{
                        transform: ghost.flipX ? 'scaleX(-1)' : undefined,
                        filter: ghost.isBoss
                          ? 'drop-shadow(0 5px 8px rgba(0,0,0,0.75))'
                          : 'drop-shadow(0 3px 5px rgba(0,0,0,0.68))',
                      }}
                    />
                    {ghost.bossBadgeText && (
                      <span
                        data-testid={`map-boss-badge-${ghost.bossLevel}`}
                        className="-mt-1.5 inline-flex items-center justify-center rounded-md border border-[#FACC15]/85 bg-gradient-to-b from-[#3B180B]/95 to-[#1F0B06]/95 px-2 py-[1px] font-display text-[9.5px] sm:text-[10.5px] font-black tracking-wide text-[#FDE047] shadow-[0_3px_8px_rgba(0,0,0,0.88)] whitespace-nowrap"
                      >
                        {ghost.bossBadgeText}
                      </span>
                    )}
                  </div>
                </div>
              ))}

              {/* LAYER 2A: All 20 Transparent Interactive Lantern Hotspots (Zero Double Lanterns/Numbers) */}
              {FULL_MAP_LANTERN_HOTSPOTS.map((spot) => {
                const unlocked = isAdminPreview || canStartLevel(progress, spot.level, false);
                const status = getLevelNodeStatus(progress, spot.level, isAdminPreview);
                const stars = progress.completedLevels[spot.level]?.stars ?? 0;
                const isFocus = unlocked && spot.level === currentFocusLevel;
                const isLit = litLevelSet.has(spot.level);

                return (
                  <React.Fragment key={`full-lantern-${spot.level}`}>
                    <button
                      type="button"
                      data-testid={`map-node-${spot.level}`}
                      data-level-status={unlocked ? status : 'locked'}
                      data-lantern-lit={isLit ? 'true' : 'false'}
                      data-zone-id={spot.zoneId}
                      data-stars={stars}
                      data-focus={isFocus ? 'true' : 'false'}
                      aria-disabled={!unlocked}
                      aria-label={
                        unlocked
                          ? `Seviye ${spot.level}${spot.isBoss ? ' Boss' : ''} Başlat`
                          : `Seviye ${spot.level}${spot.isBoss ? ' Boss' : ''} Kilitli`
                      }
                      onClick={() => handleNodeClick(spot.level)}
                      className={`absolute z-10 rounded-xl border-0 bg-transparent p-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80 ${
                        unlocked
                          ? 'cursor-pointer active:bg-white/10'
                          : 'cursor-not-allowed active:bg-black/20'
                      }`}
                      style={{
                        left: `${spot.leftPct}%`,
                        top: `${spot.topPct}%`,
                        width: `${spot.widthPct}%`,
                        height: `${spot.heightPct}%`,
                      }}
                    />

                    {/* Single Native Real-Progress Star/Lock Capsule Aligned Directly Over Each Lantern's Star Oval */}
                    <div
                      data-testid={`map-node-stars-${spot.level}`}
                      data-unlocked={unlocked ? 'true' : 'false'}
                      data-earned-stars={stars}
                      aria-hidden="true"
                      className={`pointer-events-none absolute z-15 flex items-center justify-center gap-[2px] rounded-full bg-[#151B23] px-1 shadow-[0_2px_4px_rgba(0,0,0,0.82)] ${
                        isFocus
                          ? 'border border-[#32D5BA] shadow-[0_0_8px_rgba(50,213,186,0.55)]'
                          : unlocked
                          ? 'border border-[#2C3745]'
                          : 'border border-[#26303D]'
                      }`}
                      style={{
                        left: `${spot.starPillRect.leftPct}%`,
                        top: `${spot.starPillRect.topPct}%`,
                        width: `${spot.starPillRect.widthPct}%`,
                        height: `${spot.starPillRect.heightPct}%`,
                      }}
                    >
                      {unlocked ? (
                        [1, 2, 3].map((s) => (
                          <Star
                            key={s}
                            className={`h-[78%] w-auto shrink-0 ${
                              s <= stars
                                ? 'fill-[#FACC15] text-[#FACC15]'
                                : 'fill-[#283241] text-[#3E4C60]'
                            }`}
                          />
                        ))
                      ) : (
                        <Lock className="h-[74%] w-auto shrink-0 text-[#94A3B8]" />
                      )}
                    </div>
                  </React.Fragment>
                );
              })}

              {/* LAYER 2B: Accessible Landmark Labels Over Painted Wooden Zone Plaques */}
              {FULL_MAP_PLAQUE_HOTSPOTS.map((plaque) => (
                <div
                  key={`plaque-${plaque.zoneId}`}
                  data-testid={
                    plaque.zoneId === activeZoneId
                      ? 'world-map-signpost'
                      : `world-map-signpost-${plaque.zoneId}`
                  }
                  aria-label={plaque.label}
                  className="pointer-events-none absolute z-5"
                  style={{
                    left: `${plaque.leftPct}%`,
                    top: `${plaque.topPct}%`,
                    width: `${plaque.widthPct}%`,
                    height: `${plaque.heightPct}%`,
                  }}
                />
              ))}
            </div>
          </div>

          {/* FLOATING REFERENCE-STYLE BOTTOM-RIGHT OFFER CARDS (Always Accessible, Never Duplicated Mid-Scroll) */}
          {(onOpenPhoenixOffer || onOpenDragonInfo) && (
            <div className="pointer-events-none absolute bottom-2 right-2 z-20 flex flex-col items-end gap-1.5">
              {onOpenPhoenixOffer && (
                <button
                  type="button"
                  data-testid="map-phoenix-offer-btn"
                  onClick={onOpenPhoenixOffer}
                  aria-label="Efsanevi Anka Hayaleti Teklifini Aç"
                  className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 rounded-2xl border-[1.5px] border-[#F59E0B] bg-gradient-to-r from-[#2D1A09]/95 via-[#3D230B]/95 to-[#281507]/95 py-1 pl-1.5 pr-2.5 sm:py-1.5 sm:pl-2 sm:pr-3 text-left shadow-[0_4px_14px_rgba(0,0,0,0.72),0_0_12px_rgba(245,158,11,0.28)] hover:brightness-115 active:scale-95 transition cursor-pointer"
                >
                  <span className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-xl border border-amber-400/50 bg-gradient-to-b from-amber-500/35 to-orange-700/40 shadow-inner">
                    <Flame className="h-4 w-4 sm:h-5 sm:w-5 fill-[#FBBF24] text-[#F97316]" aria-hidden="true" />
                  </span>
                  <span className="flex flex-col leading-tight">
                    <span className="font-display text-[9.5px] sm:text-[10.5px] font-black tracking-wide text-[#FEF3C7]">
                      EFSANEVİ ANKA
                    </span>
                    <span className="text-[9.5px] sm:text-[10.5px] font-extrabold text-[#FDE68A]">
                      {isPhoenixOwned ? 'SAHİPSİN' : phoenixDisplayPrice}
                    </span>
                  </span>
                </button>
              )}

              {onOpenDragonInfo && (
                <button
                  type="button"
                  data-testid="map-dragon-widget-btn"
                  onClick={onOpenDragonInfo}
                  aria-label="Ejderha Hayaleti Bilgilendirme ve Satın Alma Ekranını Aç"
                  className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 rounded-2xl border-[1.5px] border-[#FB923C] bg-gradient-to-r from-[#2B1510]/95 via-[#3C1C14]/95 to-[#24110D]/95 py-1 pl-1.5 pr-2.5 sm:py-1.5 sm:pl-2 sm:pr-3 text-left shadow-[0_4px_14px_rgba(0,0,0,0.72),0_0_12px_rgba(251,146,60,0.25)] hover:brightness-115 active:scale-95 transition cursor-pointer"
                >
                  <img
                    src="/assets/helpers/ejderha_level_1.png"
                    alt=""
                    aria-hidden="true"
                    className="h-7 w-7 sm:h-8 sm:w-8 shrink-0 rounded-xl border border-orange-400/45 bg-black/30 object-contain p-0.5"
                  />
                  <span className="flex flex-col leading-tight">
                    <span className="font-display text-[9.5px] sm:text-[10.5px] font-black tracking-wide text-[#FFEDD5]">
                      EJDERHA HAYALETİ
                    </span>
                    <span className="text-[9.5px] sm:text-[10.5px] font-extrabold text-[#FDBA74]">
                      {isDragonOwned ? `Sv.${dragonEvolutionLevel}` : dragonDisplayPrice}
                    </span>
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* FIXED BOTTOM INFO & QUICK-LAUNCH BAR — Always Stays Pinned While Map Scrolls */}
        <footer
          data-testid="world-map-bottom-bar"
          className="z-20 flex h-[40px] shrink-0 items-center justify-between gap-1.5 border-t border-[#1A2D38] bg-[#081016] px-2 sm:px-2.5"
        >
          <span className="truncate text-[10px] sm:text-[11.5px] font-bold text-white/95">
            Harita {activeZone.index} · Bataklık &amp; Gizemli Köy · 20 Seviye
          </span>
          <button
            type="button"
            data-testid="world-map-quick-play-btn"
            onClick={() => handleNodeClick(currentFocusLevel)}
            aria-label={`Açık seviye ${currentFocusLevel} başlat`}
            className="shrink-0 bg-transparent p-0 text-[10px] sm:text-[11.5px] font-bold text-[#32D5BA] hover:brightness-125 active:scale-95 transition cursor-pointer whitespace-nowrap"
          >
            Açık seviyeye dokun → Oyna
          </button>
        </footer>
      </div>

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
              <div className="mt-5 flex flex-col items-center gap-2">
                <SwampButton
                  variant="large"
                  data-testid="map-transition-to-map2-btn"
                  onClick={handleStartMap2Transition}
                  className="w-full"
                  textClassName="text-[14px] sm:text-[15px]"
                >
                  <span>Harita 2&apos;ye Geç · Gizemli Köy</span>
                  <ArrowRight className="h-4 w-4" />
                </SwampButton>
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
              <div className="mt-5 flex flex-col items-center gap-2">
                <SwampButton
                  variant="large"
                  data-testid="map-start-level-11-btn"
                  onClick={() => handleCloseCeremony(true)}
                  className="w-full"
                  textClassName="text-[15px]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Seviye 11&apos;e Başla</span>
                </SwampButton>
                <SwampButton
                  variant="small"
                  onClick={() => handleCloseCeremony(false)}
                  className="w-[82%]"
                >
                  Harita 2&apos;yi Gör
                </SwampButton>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
