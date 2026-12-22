import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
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
  MAP_ZONES,
  type MapZoneId,
  type WorldMapProgress,
  canStartLevel,
  getAutomaticMapZone,
  getLevelNodeStatus,
  getMapZoneById,
  getZoneStarStats,
} from '../game/mapProgress';
import {
  buildUnifiedWorldMapLayout,
  resolveNextPlayableLevel,
} from '../game/worldMapPath';
import { getDragonEvolutionStage } from '../game/economyConfig';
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
  isDragonOwned?: boolean;
  dragonEvolutionLevel?: number;
  dragonDisplayPrice?: string;
  onOpenDragonInfo?: () => void;
  onActiveZoneChange?: (zoneId: MapZoneId) => void;
  onBackToTitle: () => void;
}

const MAP_ART_SRC: Partial<Record<MapZoneId, string>> = {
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
  isDragonOwned = false,
  dragonEvolutionLevel = 1,
  dragonDisplayPrice,
  onOpenDragonInfo,
  onActiveZoneChange,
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
  const zoneSectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const nodeButtonRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const noticeTimeoutRef = useRef<number | null>(null);
  const initialScrollDoneRef = useRef(false);

  const layout = useMemo(() => buildUnifiedWorldMapLayout(MAP_ZONES), []);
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

  const scrollToLevelNode = useCallback(
    (level: number, behavior: ScrollBehavior = 'smooth') => {
      const btn = nodeButtonRefs.current[level];
      if (btn) {
        btn.scrollIntoView({ behavior, block: 'center' });
      }
    },
    []
  );

  // Sync active zone on initialZoneId change or ceremony trigger
  useEffect(() => {
    if (showMap1CompletionCeremony) {
      setActiveZoneId('map1_swamp');
      setCeremonyStage('celebrate');
      return;
    }
    const targetZone = initialZoneId ?? getAutomaticMapZone(progress);
    setActiveZoneId(targetZone);
  }, [initialZoneId, progress, showMap1CompletionCeremony]);

  useEffect(() => {
    onActiveZoneChange?.(activeZoneId);
  }, [activeZoneId, onActiveZoneChange]);

  // Center the player's current playable level cleanly on mount
  useEffect(() => {
    const behavior: ScrollBehavior = initialScrollDoneRef.current ? 'smooth' : 'auto';
    const timer = window.setTimeout(() => {
      scrollToLevelNode(currentFocusLevel, behavior);
      initialScrollDoneRef.current = true;
    }, 80);
    return () => window.clearTimeout(timer);
  }, [currentFocusLevel, scrollToLevelNode]);

  // Update active zone dynamically as the player scrolls continuously across stacked maps
  const handleMapScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const containerRect = container.getBoundingClientRect();
    const viewportMidY = containerRect.top + containerRect.height * 0.5;

    let closestZone: MapZoneId | null = null;
    let closestDist = Number.POSITIVE_INFINITY;

    for (const slice of layout.zonesTopToBottom) {
      const el = zoneSectionRefs.current[slice.zone.id];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (viewportMidY >= rect.top && viewportMidY <= rect.bottom) {
        closestZone = slice.zone.id;
        break;
      }
      const sectionMid = (rect.top + rect.bottom) * 0.5;
      const dist = Math.abs(sectionMid - viewportMidY);
      if (dist < closestDist) {
        closestDist = dist;
        closestZone = slice.zone.id;
      }
    }

    if (closestZone) {
      setActiveZoneId((prev) => (prev === closestZone ? prev : closestZone));
    }
  }, [layout.zonesTopToBottom]);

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
      scrollToLevelNode(11, 'smooth');
      setCeremonyStage('arrived');
    }, 620);
  };

  const handleCloseCeremony = (launchLevel11 = false) => {
    setCeremonyStage('none');
    onDismissCeremony?.();
    if (launchLevel11) {
      onStartLevel(11);
    } else {
      scrollToLevelNode(11, 'smooth');
    }
  };

  const isSwamp = activeZoneId === 'map1_swamp';

  return (
    <div
      data-testid="world-map-view"
      data-active-zone={activeZoneId}
      data-map-layout="unified-continuous"
      className={`fixed inset-0 z-30 flex flex-col overflow-hidden transition-colors duration-500 ${
        isSwamp
          ? 'bg-gradient-to-b from-[#0C1D1A] via-[#122620] to-[#091412]'
          : 'bg-gradient-to-b from-[#13142B] via-[#1B1D3A] to-[#0D0E1F]'
      }`}
    >
      {/* Slim Top Navigation Bar (NO map switching buttons — continuous scroll updates active zone) */}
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
              {diffProfile.label}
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

      {/* SINGLE CONTINUOUS VERTICAL SCROLLABLE MULTI-MAP CANVAS (Map 1 -> Map 2 -> Future Maps) */}
      <div
        ref={scrollContainerRef}
        data-testid="world-map-scroll-container"
        onScroll={handleMapScroll}
        className="relative flex-1 overflow-y-auto overscroll-contain px-2 pt-3 pb-24 sm:pt-4 sm:pb-24"
      >
        <div
          data-testid="world-map-continuous-canvas"
          className={`relative mx-auto w-full max-w-[460px] overflow-hidden rounded-3xl border border-white/15 bg-[#121F1D] shadow-[0_24px_60px_rgba(0,0,0,0.68)] transition-all duration-500 ${
            ceremonyStage === 'transitioning'
              ? 'scale-[0.98] opacity-65'
              : 'scale-100 opacity-100'
          }`}
        >
          {/* STACKED ORIGINAL MAP ARTWORKS (Top = Highest Map, Bottom = Map 1 Level 1) */}
          <div className="relative flex w-full flex-col">
            {layout.zonesTopToBottom.map((slice) => {
              const zone = slice.zone;
              const isZoneSwamp = zone.id === 'map1_swamp';
              const artSrc = MAP_ART_SRC[zone.id];
              const hasArt = Boolean(artSrc) && !imgErrorByZone[zone.id];

              return (
                <section
                  key={zone.id}
                  ref={(el) => {
                    zoneSectionRefs.current[zone.id] = el;
                  }}
                  data-testid={`world-map-zone-${zone.id}`}
                  aria-label={zone.title}
                  className="relative w-full overflow-hidden"
                  style={{ aspectRatio: '9 / 16' }}
                >
                  {hasArt ? (
                    <img
                      src={artSrc}
                      alt={zone.title}
                      draggable={false}
                      onError={() =>
                        setImgErrorByZone((prev) => ({ ...prev, [zone.id]: true }))
                      }
                      className="pointer-events-none block h-full w-full object-cover select-none"
                    />
                  ) : (
                    <div
                      className={`pointer-events-none h-full w-full ${
                        isZoneSwamp
                          ? 'bg-gradient-to-b from-[#17302A] via-[#274636] to-[#1A2F24]'
                          : 'bg-gradient-to-b from-[#1B1D3B] via-[#2B2850] to-[#161730]'
                      }`}
                    />
                  )}

                  {/* Keep framing vignette ONLY on outer top/bottom edges so L10–L11 seam never gets a dark horizontal cut */}
                  {isZoneSwamp ? (
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/45 via-black/15 to-transparent" />
                  ) : (
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/45 via-black/15 to-transparent" />
                  )}

                  {/* Zone Signpost Banner — docked left on Map 1 (below seam) so central bridge & Node 10 Boss are 100% unobstructed */}
                  <div
                    className={`pointer-events-none absolute z-20 flex ${
                      isZoneSwamp
                        ? 'left-2.5 top-12 justify-start'
                        : 'inset-x-0 top-3 justify-center px-4'
                    }`}
                  >
                    <div
                      data-testid={
                        zone.id === activeZoneId
                          ? 'world-map-signpost'
                          : `world-map-signpost-${zone.id}`
                      }
                      className={`rounded-2xl border-2 px-3 py-1 shadow-[0_8px_22px_rgba(0,0,0,0.48)] ${
                        isZoneSwamp
                          ? 'border-[#3E2A1B] bg-gradient-to-b from-[#8A6240]/95 to-[#5F4129]/95 text-[#FDF5E6] text-left'
                          : 'border-[#5B689E]/75 bg-gradient-to-b from-[#292C52]/95 to-[#181A36]/95 text-[#E8ECFF] text-center px-4'
                      }`}
                    >
                      <div
                        data-testid={
                          zone.id === activeZoneId
                            ? 'world-map-signpost-brand'
                            : `world-map-signpost-brand-${zone.id}`
                        }
                        className="font-['Fraunces',Georgia,serif] text-[8.5px] font-black tracking-[0.22em] text-[#FDE68A] drop-shadow-[0_1px_0_rgba(0,0,0,0.55)]"
                      >
                        SWAMP GHOST
                      </div>
                      <div className="text-[8.5px] font-extrabold tracking-[0.14em] opacity-85 leading-tight">
                        HARİTA {zone.index} · {zone.subtitle.toLocaleUpperCase('tr-TR')}
                      </div>
                      <div className="font-['Fredoka',sans-serif] text-[14px] font-extrabold tracking-wide leading-tight drop-shadow-[0_2px_0_rgba(0,0,0,0.45)]">
                        {zone.shortTitle.toLocaleUpperCase('tr-TR')}
                      </div>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>

          {/* NATURAL ORGANIC L10–L11 BIOME TRANSITION SEAM (Bataklık ↔ Gizemli Köy) */}
          {layout.seams.map((seam) => (
            <div
              key={seam.id}
              data-testid={`world-map-seam-${seam.id}`}
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 z-10 -translate-y-1/2"
              style={{ top: `${seam.seamYPct}%`, height: '196px' }}
            >
              {/* Multi-stop color & light atmosphere blend: Village twilight indigo -> misty teal -> Swamp moss green */}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(24,26,56,0) 0%, rgba(25,31,58,0.42) 18%, rgba(22,40,52,0.74) 36%, rgba(19,49,44,0.88) 50%, rgba(19,47,38,0.72) 66%, rgba(19,43,34,0.34) 84%, rgba(19,43,34,0) 100%)',
                }}
              />
              {/* Organic ground, cobblestone-to-marsh trail, shoreline water, roots, foliage, mist & warm-to-cool light */}
              <svg
                viewBox="0 0 460 196"
                preserveAspectRatio="none"
                className="absolute inset-0 h-full w-full"
              >
                <defs>
                  <radialGradient id={`seamMistAqua-${seam.id}`} cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#8CF0DB" stopOpacity="0.34" />
                    <stop offset="55%" stopColor="#45B5A2" stopOpacity="0.14" />
                    <stop offset="100%" stopColor="#45B5A2" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id={`seamVillageGlow-${seam.id}`} cx="50%" cy="42%" r="50%">
                    <stop offset="0%" stopColor="#C4B5FD" stopOpacity="0.24" />
                    <stop offset="65%" stopColor="#6366F1" stopOpacity="0.08" />
                    <stop offset="100%" stopColor="#312E81" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id={`seamPathBlend-${seam.id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#646C8C" stopOpacity="0" />
                    <stop offset="22%" stopColor="#6E748B" stopOpacity="0.65" />
                    <stop offset="52%" stopColor="#5D6B5E" stopOpacity="0.82" />
                    <stop offset="78%" stopColor="#57634C" stopOpacity="0.62" />
                    <stop offset="100%" stopColor="#46553E" stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id={`seamWaterGlow-${seam.id}`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#1A423C" stopOpacity="0" />
                    <stop offset="30%" stopColor="#2F7F75" stopOpacity="0.48" />
                    <stop offset="70%" stopColor="#2B6B65" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#1A423C" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {/* Upper village lavender-moonlight wash blending downward */}
                <ellipse cx="230" cy="48" rx="220" ry="44" fill={`url(#seamVillageGlow-${seam.id})`} />

                {/* Wet marsh shallow stream crossing beneath the stepping-stone path */}
                <path
                  d="M0 118 Q85 96 175 112 T350 104 Q410 98 460 110 L460 144 Q380 132 290 142 T110 138 Q50 146 0 136 Z"
                  fill={`url(#seamWaterGlow-${seam.id})`}
                />
                <path
                  d="M42 122 Q110 115 178 122 M286 116 Q352 110 416 119"
                  stroke="#99F6E4"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  opacity="0.32"
                  fill="none"
                />

                {/* Continuous organic winding earth & mossy stone path uniting L10 (bottom) to L11 (top) */}
                <path
                  d="M214 14 C232 48, 250 74, 236 104 C224 130, 206 154, 224 184 L268 184 C252 152, 268 128, 278 102 C288 74, 272 46, 254 14 Z"
                  fill={`url(#seamPathBlend-${seam.id})`}
                />

                {/* Blended stepping stones transitioning from village slate (top) to mossy marsh rocks (bottom) */}
                <ellipse cx="236" cy="42" rx="14" ry="5.5" fill="#7D86A3" opacity="0.58" />
                <ellipse cx="254" cy="60" rx="16" ry="6" fill="#6F7A8E" opacity="0.65" />
                <ellipse cx="244" cy="82" rx="18" ry="6.5" fill="#647872" opacity="0.72" />
                <ellipse cx="258" cy="104" rx="17" ry="6.5" fill="#54705F" opacity="0.74" />
                <ellipse cx="238" cy="126" rx="16" ry="6" fill="#4E6B53" opacity="0.7" />
                <ellipse cx="248" cy="148" rx="14" ry="5.5" fill="#48634B" opacity="0.54" />

                {/* Left & right overgrown mossy banks, tangled swamp roots & village shrubbery */}
                <path
                  d="M0 90 Q46 68 104 86 Q146 98 184 88 Q166 122 128 134 Q68 148 0 132 Z"
                  fill="#152D27"
                  opacity="0.76"
                />
                <path
                  d="M460 84 Q404 66 346 86 Q306 100 284 94 Q306 126 352 136 Q412 146 460 128 Z"
                  fill="#152D27"
                  opacity="0.76"
                />
                {/* Tangled dark wood roots gripping the shoreline */}
                <path d="M10 108 Q54 96 96 112 Q128 124 156 114" stroke="#2D241C" strokeWidth="4.2" fill="none" strokeLinecap="round" opacity="0.78" />
                <path d="M304 114 Q346 100 392 114 Q428 124 452 108" stroke="#2D241C" strokeWidth="4.2" fill="none" strokeLinecap="round" opacity="0.78" />
                {/* Moss & grass blades + tiny swamp reeds */}
                <path d="M24 112 Q18 78 28 58 M36 116 Q42 82 52 66 M66 118 Q62 90 72 76" stroke="#3E7554" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.82" />
                <path d="M430 112 Q436 78 424 58 M416 116 Q408 84 400 68 M382 118 Q386 92 376 78" stroke="#3E7554" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.82" />
                {/* Shoreline boulders */}
                <ellipse cx="146" cy="116" rx="18" ry="9" fill="#2A443D" opacity="0.82" />
                <ellipse cx="152" cy="113" rx="11" ry="4.5" fill="#467264" opacity="0.6" />
                <ellipse cx="318" cy="112" rx="20" ry="9.5" fill="#2A443D" opacity="0.82" />
                <ellipse cx="313" cy="109" rx="12" ry="4.5" fill="#4C7A68" opacity="0.58" />

                {/* Layered drifting swamp-to-village mist plumes */}
                <ellipse cx="92" cy="96" rx="132" ry="38" fill={`url(#seamMistAqua-${seam.id})`} />
                <ellipse cx="238" cy="100" rx="154" ry="40" fill={`url(#seamMistAqua-${seam.id})`} />
                <ellipse cx="386" cy="94" rx="128" ry="36" fill={`url(#seamMistAqua-${seam.id})`} />

                {/* Soft glowing fireflies & twilight motes */}
                <circle cx="94" cy="82" r="2.6" fill="#7BF7E8" opacity="0.85" />
                <circle cx="174" cy="112" r="2.1" fill="#FDE68A" opacity="0.82" />
                <circle cx="294" cy="76" r="2.5" fill="#C4B5FD" opacity="0.84" />
                <circle cx="352" cy="106" r="2.2" fill="#FDE68A" opacity="0.8" />
                <circle cx="218" cy="64" r="1.9" fill="#99F6E4" opacity="0.78" />
              </svg>

              {/* Subtle side trail marker announcing biome transition */}
              <div
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-xl border border-emerald-300/35 bg-[#122424]/86 px-2.5 py-1 text-right shadow-lg backdrop-blur-xs"
              >
                <div className="text-[8.5px] font-black uppercase tracking-[0.14em] text-sky-200 leading-tight">
                  ↑ {seam.upperZoneTitle}
                </div>
                <div className="text-[8px] font-bold uppercase tracking-[0.12em] text-emerald-300/90 leading-tight">
                  ↓ {seam.lowerZoneTitle}
                </div>
              </div>
            </div>
          ))}

          {/* CONTINUOUS WINDING S-CURVE SVG TRAIL & STEPPING STONES ACROSS ALL STACKED MAPS */}
          <svg
            data-testid="world-map-winding-path-svg"
            viewBox={`0 0 ${layout.totalVirtualWidth} ${layout.totalVirtualHeight}`}
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 z-10 h-full w-full"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="unlockedTrailGlow" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#34D399" />
                <stop offset="50%" stopColor="#FDE047" />
                <stop offset="100%" stopColor="#38BDF8" />
              </linearGradient>
              <filter id="trailSoftShadow" x="-15%" y="-5%" width="130%" height="110%">
                <feDropShadow dx="0" dy="0.8" stdDeviation="0.9" floodColor="#07100E" floodOpacity="0.72" />
              </filter>
            </defs>

            {/* Full Winding Trail Ground Border & Weathered Dirt/Stone Base */}
            <path
              data-testid="world-map-full-path"
              d={layout.fullPathD}
              fill="none"
              stroke="#1A120C"
              strokeOpacity="0.62"
              strokeWidth="4.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={layout.fullPathD}
              fill="none"
              stroke="#BFA37A"
              strokeOpacity="0.58"
              strokeWidth="2.8"
              strokeDasharray="2.4 2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Per-Segment Unlocked / Completed Glowing Path + Boardwalk Bridge Across Seam */}
            {layout.segments.map((seg) => {
              const isSegUnlocked =
                isAdminPreview || canStartLevel(progress, seg.toLevel, false);
              if (!isSegUnlocked && !seg.isCrossZoneBridge) return null;

              return (
                <g key={`seg-${seg.fromLevel}-${seg.toLevel}`}>
                  {seg.isCrossZoneBridge && (
                    <path
                      d={seg.d}
                      fill="none"
                      stroke="#5C3B21"
                      strokeOpacity={isSegUnlocked ? '0.92' : '0.68'}
                      strokeWidth="5.2"
                      strokeLinecap="round"
                    />
                  )}
                  {isSegUnlocked && (
                    <path
                      d={seg.d}
                      fill="none"
                      stroke="url(#unlockedTrailGlow)"
                      strokeOpacity="0.9"
                      strokeWidth={seg.isCrossZoneBridge ? '2.4' : '1.9'}
                      strokeLinecap="round"
                      filter="url(#trailSoftShadow)"
                    />
                  )}
                </g>
              );
            })}

            {/* Organic Stepping Stones & Wooden Bridge Planks Along the Winding S-Curve */}
            {layout.steppingStones.map((stone, idx) => {
              const stoneUnlocked =
                isAdminPreview || canStartLevel(progress, stone.afterLevel + 1, false);
              if (stone.isBridgeStone) {
                return (
                  <rect
                    key={`stone-${idx}`}
                    x={stone.x - 3.2}
                    y={stone.y - 1.1}
                    width="6.4"
                    height="2.2"
                    rx="0.7"
                    transform={`rotate(${stone.angleDeg + 90} ${stone.x} ${stone.y})`}
                    fill={stoneUnlocked ? '#B8814B' : '#6A513B'}
                    stroke="#24140A"
                    strokeWidth="0.45"
                    opacity="0.95"
                  />
                );
              }
              return (
                <ellipse
                  key={`stone-${idx}`}
                  cx={stone.x}
                  cy={stone.y}
                  rx="1.65"
                  ry="1.05"
                  transform={`rotate(${stone.angleDeg} ${stone.x} ${stone.y})`}
                  fill={stoneUnlocked ? '#FDE68A' : '#8A8B9A'}
                  fillOpacity={stoneUnlocked ? '0.82' : '0.45'}
                  stroke="#1C140E"
                  strokeWidth="0.38"
                />
              );
            })}
          </svg>

          {/* ALL INTERACTIVE LEVEL NODES ACROSS THE CONTINUOUS WINDING PATH */}
          {layout.nodesByLevel.map((node) => {
            const unlocked = isAdminPreview || canStartLevel(progress, node.level, false);
            const rec = progress.completedLevels[node.level];
            const isCompleted = Boolean(rec?.completed);
            const status = getLevelNodeStatus(progress, node.level, isAdminPreview);
            const isFocusNode = node.level === currentFocusLevel;
            const showGhostMascot = unlocked && isFocusNode;
            const isNodeSwamp = node.zoneId === 'map1_swamp';
            const isBossNode = node.isBoss;
            const isLevel20Gate = node.level === 20;

            return (
              <div
                key={node.level}
                className="absolute z-20 -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${node.xPct}%`, top: `${node.globalYPct}%` }}
              >
                {/* Floating Cute Swamp Ghost Mascot on Active Playable Level */}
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
                  ref={(el) => {
                    nodeButtonRefs.current[node.level] = el;
                  }}
                  type="button"
                  data-testid={`map-node-${node.level}`}
                  data-level-status={unlocked ? status : 'locked'}
                  data-zone-id={node.zoneId}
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
                          : isNodeSwamp
                          ? 'bg-emerald-300/70'
                          : 'bg-sky-300/70'
                      }`}
                    />
                  )}

                  {/* Reference-style hanging metal lantern level marker; progression and click logic remain unchanged */}
                  <div
                    className={`relative flex flex-col items-center justify-center ${isBossNode ? 'w-[82px]' : 'w-[68px]'}`}
                    aria-hidden="true"
                  >
                    <span className={`pointer-events-none absolute -top-4 h-20 w-20 rounded-full blur-xl ${unlocked ? (isBossNode ? 'bg-amber-300/55' : isNodeSwamp ? 'bg-emerald-300/38' : 'bg-amber-300/42') : 'bg-slate-300/10'}`} />
                    <svg
                      viewBox="0 0 100 116"
                      className={`relative z-10 overflow-visible ${isBossNode ? 'h-[82px] w-[82px]' : 'h-[68px] w-[68px]'} drop-shadow-[0_6px_8px_rgba(0,0,0,0.72)]`}
                    >
                      <defs>
                        <linearGradient id={`lantern-frame-${node.level}`} x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor={unlocked ? '#F8D99A' : '#89919A'} />
                          <stop offset="38%" stopColor={unlocked ? '#80502B' : '#46505D'} />
                          <stop offset="72%" stopColor={unlocked ? '#3B2418' : '#252E3B'} />
                          <stop offset="100%" stopColor={unlocked ? '#17100C' : '#151D28'} />
                        </linearGradient>
                        <linearGradient id={`lantern-glass-${node.level}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={unlocked ? (isNodeSwamp ? '#C9FFE0' : '#FFF2B5') : '#64748B'} />
                          <stop offset="45%" stopColor={unlocked ? (isNodeSwamp ? '#57D99A' : '#F8A84B') : '#475569'} />
                          <stop offset="100%" stopColor={unlocked ? (isNodeSwamp ? '#176B4A' : '#9B4C1D') : '#263342'} />
                        </linearGradient>
                        <linearGradient id={`lantern-boss-${node.level}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#FFF5A6" />
                          <stop offset="55%" stopColor="#F5B82E" />
                          <stop offset="100%" stopColor="#A95A12" />
                        </linearGradient>
                      </defs>
                      <path d="M50 3 C42 3 37 9 37 17 L37 22 H63 V17 C63 9 58 3 50 3Z" fill="none" stroke="#21170F" strokeWidth="4" />
                      <path d="M50 20 V28" stroke="#D6B47B" strokeWidth="3" />
                      <path d="M34 27 Q50 18 66 27 L72 36 H28 Z" fill={`url(#lantern-frame-${node.level})`} stroke="#17100B" strokeWidth="2.6" />
                      <rect x="27" y="34" width="46" height="58" rx="7" fill={`url(#lantern-frame-${node.level})`} stroke="#17100B" strokeWidth="3" />
                      <rect x="33" y="39" width="34" height="47" rx="4" fill={`url(#lantern-glass-${node.level})`} stroke="#1D1712" strokeWidth="2.5" />
                      <rect x="37" y="43" width="26" height="39" rx="3" fill="#FFF8D7" fillOpacity={unlocked ? "0.16" : "0.05"} />
                      <path d="M33 41 L38 45 V81 L33 85 M67 41 L62 45 V81 L67 85" fill="none" stroke="#F0C98B" strokeWidth="2" opacity="0.72" />
                      <path d="M24 91 H76 L68 101 H32 Z" fill={`url(#lantern-frame-${node.level})`} stroke="#17100B" strokeWidth="2.6" />
                      <path d="M39 35 V91 M61 35 V91" stroke="#21170F" strokeWidth="2.4" opacity="0.8" />
                      {isBossNode && <path d="M32 25 L38 13 L50 19 L62 13 L68 25 L62 31 H38 Z" fill={`url(#lantern-boss-${node.level})`} stroke="#713F12" strokeWidth="2" />}
                      <text x="50" y="72" textAnchor="middle" fontSize={isBossNode ? "22" : "24"} fontWeight="900" fontFamily="Fredoka, sans-serif" fill="#FFF1B7" stroke="#6B3514" strokeWidth="2.2" paintOrder="stroke">{node.level}</text>
                      <text x="50" y="72" textAnchor="middle" fontSize={isBossNode ? "22" : "24"} fontWeight="900" fontFamily="Fredoka, sans-serif" fill="#FFF1B7">{node.level}</text>
                      {!unlocked && <g transform="translate(68 79)"><rect x="0" y="0" width="17" height="14" rx="3" fill="#263241" stroke="#CBD5E1" strokeWidth="1.4"/><path d="M4 6 V4 A4.5 4.5 0 0 1 13 4 V6" fill="none" stroke="#E2E8F0" strokeWidth="1.8"/></g>}
                    </svg>
                    <div className="relative z-10 -mt-0.5 flex items-center justify-center gap-0.5 rounded-full border border-[#6D4A20]/90 bg-[#17130F]/95 px-1.5 py-0.5 shadow-[0_2px_6px_rgba(0,0,0,0.7)]">
                      {[1, 2, 3].map((starIdx) => (
                        <Star key={starIdx} className={`h-3.5 w-3.5 ${(rec?.stars ?? 0) >= starIdx ? 'fill-[#FFD34E] text-[#FFF0A6] drop-shadow-[0_0_5px_rgba(250,204,21,0.8)]' : 'fill-[#514638] text-[#9A8060] opacity-90'}`} />
                      ))}
                    </div>
                    {isBossNode && (
                      <span className="relative z-10 mt-0.5 rounded-md border border-amber-300/80 bg-gradient-to-b from-[#5B3512] to-[#251407] px-1.5 py-0.5 text-[8px] font-black tracking-wider text-amber-200 shadow-[0_2px_5px_rgba(0,0,0,.65)]">
                        BOSS
                      </span>
                    )}
                  </div>
                  </div>
                </button>
              </div>
            );
          })}
        </div>

        {/* Compact Floating Legendary Phoenix & Persistent Dragon Companion Emblems (Bottom-Right — Untouched) */}
        {(onOpenPhoenixOffer || onOpenDragonInfo) && (
          <div className="pointer-events-none fixed bottom-11 right-3 z-30 flex flex-col items-end gap-1.5">
            {onOpenPhoenixOffer && (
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
            )}
            {onOpenDragonInfo && (
              <button
                type="button"
                data-testid="map-dragon-widget-btn"
                onClick={onOpenDragonInfo}
                aria-label="Ejderha Hayaleti Bilgilendirme ve Satın Alma Ekranını Aç"
                className="pointer-events-auto group flex items-center gap-1.5 rounded-2xl border-2 border-[#FB923C]/90 bg-gradient-to-b from-[#3A160E]/95 to-[#1B0A07]/95 pl-1.5 pr-2.5 py-1 shadow-[0_8px_24px_rgba(0,0,0,0.6),0_0_18px_rgba(249,115,22,0.4)] hover:brightness-110 active:scale-95 transition cursor-pointer"
              >
                <img
                  src={getDragonEvolutionStage(dragonEvolutionLevel || 1).spritePath}
                  alt="Ejderha Hayaleti"
                  className="w-9 h-9 shrink-0 -my-1 object-contain drop-shadow-[0_2px_6px_rgba(249,115,22,0.5)] select-none pointer-events-none"
                />
                <div className="text-left leading-tight">
                  <div className="text-[9px] font-black tracking-wider text-[#FDBA74]">
                    EJDERHA HAYALETİ
                  </div>
                  <div className="text-[10px] font-extrabold text-[#FFF3D1]">
                    {isDragonOwned
                      ? `Sv. ${Math.max(1, Math.min(5, dragonEvolutionLevel || 1))}/5 ✓`
                      : dragonDisplayPrice || '249,99 TL'}
                  </div>
                </div>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Slim Informational Bottom Bar */}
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
