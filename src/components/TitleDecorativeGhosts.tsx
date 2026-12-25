import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ActiveDifficultyId } from '../game/difficulty';
import {
  computeDecorativeGhostTransition,
  getDecorativeGhostEdgeTransform,
  isDecorativeGhostVisibleForDifficulty,
  resolveDecorativeGhostPlacement,
  TITLE_DECORATIVE_GHOST_SPRITES,
  type DecorativeGhostAuraTone,
  type DecorativeGhostId,
} from '../game/titleDecorativeGhosts';

interface TitleDecorativeGhostsProps {
  difficulty: ActiveDifficultyId;
  /** Pauses continuous float & Master atmosphere animations when leaving Title Screen */
  animationsActive?: boolean;
  /** Disables heavy CSS drop-shadow filters on low-end Android devices for silky FPS */
  lowPerformanceMode?: boolean;
}

interface MasterMoteSpec {
  readonly id: string;
  readonly leftPct: number;
  readonly bottomPct: number;
  readonly sizePx: number;
  readonly durationSec: number;
  readonly delaySec: number;
  readonly tone: 'violet' | 'cyan';
}

const MASTER_ENERGY_MOTES: readonly MasterMoteSpec[] = [
  { id: 'm1', leftPct: 10, bottomPct: 40, sizePx: 5, durationSec: 5.4, delaySec: -0.6, tone: 'violet' },
  { id: 'm2', leftPct: 22, bottomPct: 44, sizePx: 4, durationSec: 4.8, delaySec: -2.1, tone: 'cyan' },
  { id: 'm3', leftPct: 33, bottomPct: 42, sizePx: 4, durationSec: 5.9, delaySec: -3.4, tone: 'violet' },
  { id: 'm4', leftPct: 67, bottomPct: 41, sizePx: 5, durationSec: 5.1, delaySec: -1.4, tone: 'cyan' },
  { id: 'm5', leftPct: 78, bottomPct: 45, sizePx: 4, durationSec: 4.6, delaySec: -2.9, tone: 'violet' },
  { id: 'm6', leftPct: 90, bottomPct: 39, sizePx: 5, durationSec: 5.7, delaySec: -0.9, tone: 'cyan' },
  { id: 'm7', leftPct: 18, bottomPct: 58, sizePx: 3.5, durationSec: 6.2, delaySec: -4.1, tone: 'violet' },
  { id: 'm8', leftPct: 82, bottomPct: 57, sizePx: 3.5, durationSec: 5.5, delaySec: -1.9, tone: 'cyan' },
];

function getGhostGlowFilter(
  auraTone: DecorativeGhostAuraTone,
  isMaster: boolean,
  lowPerformanceMode: boolean
): string | undefined {
  if (lowPerformanceMode) {
    return undefined;
  }
  const baseShadow = 'drop-shadow(0 5px 8px rgba(4, 12, 20, 0.68))';
  if (!isMaster && auraTone === 'none') {
    return baseShadow;
  }
  switch (auraTone) {
    case 'cyan':
      return isMaster
        ? `${baseShadow} drop-shadow(0 0 10px rgba(103, 232, 249, 0.52))`
        : `${baseShadow} drop-shadow(0 0 5px rgba(103, 232, 249, 0.24))`;
    case 'violet':
      return isMaster
        ? `${baseShadow} drop-shadow(0 0 11px rgba(192, 132, 252, 0.58))`
        : `${baseShadow} drop-shadow(0 0 5px rgba(192, 132, 252, 0.24))`;
    case 'amber':
      return isMaster
        ? `${baseShadow} drop-shadow(0 0 10px rgba(251, 191, 36, 0.50))`
        : `${baseShadow} drop-shadow(0 0 5px rgba(251, 191, 36, 0.24))`;
    case 'emerald':
      return isMaster
        ? `${baseShadow} drop-shadow(0 0 9px rgba(52, 211, 153, 0.44))`
        : `${baseShadow} drop-shadow(0 0 5px rgba(52, 211, 153, 0.22))`;
    case 'none':
    default:
      return isMaster
        ? `${baseShadow} drop-shadow(0 0 9px rgba(167, 139, 250, 0.44))`
        : baseShadow;
  }
}

/**
 * Purely decorative Title Screen ghost system mounted strictly BEHIND the Swamp Mage hero cutout.
 * - Completely isolated from in-game ghost spawning and gameplay mechanics.
 * - Central roster: Kolay (10) · Normal (15) · Usta (20 across 13 Master characters).
 * - Staying Core 5 ghosts stay mounted (never recreated) and smoothly glide to brand-new
 *   coordinates & scales on every difficulty switch so the entire scene transforms.
 * - Smooth staggered off-screen entrances and exits with rapid-switch collision safety.
 * - Subtle dark mist, cool violet/cyan energy glow, and rising motes strictly in Master mode.
 * - Pauses all continuous animations automatically when leaving the Title Screen.
 */
export const TitleDecorativeGhosts: React.FC<TitleDecorativeGhostsProps> = React.memo(({
  difficulty,
  animationsActive = true,
  lowPerformanceMode = false,
}) => {
  const isMaster = difficulty === 'master';
  const prevDifficultyRef = useRef<ActiveDifficultyId>(difficulty);
  const pulseTimerRef = useRef<number | null>(null);
  const [pageVisible, setPageVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : !document.hidden
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const effectiveAnimationsActive = animationsActive && pageVisible;

  const [transitionPulse, setTransitionPulse] = useState<{
    readonly generation: number;
    readonly entering: ReadonlySet<DecorativeGhostId>;
    readonly exiting: ReadonlySet<DecorativeGhostId>;
    readonly repositioning: ReadonlySet<DecorativeGhostId>;
  }>({
    generation: 0,
    entering: new Set<DecorativeGhostId>(),
    exiting: new Set<DecorativeGhostId>(),
    repositioning: new Set<DecorativeGhostId>(),
  });

  useEffect(() => {
    const prev = prevDifficultyRef.current;
    if (prev === difficulty) return;
    prevDifficultyRef.current = difficulty;

    const diff = computeDecorativeGhostTransition(prev, difficulty);

    if (pulseTimerRef.current !== null) {
      window.clearTimeout(pulseTimerRef.current);
      pulseTimerRef.current = null;
    }

    setTransitionPulse((curr) => ({
      generation: curr.generation + 1,
      entering: new Set(diff.enteringIds),
      exiting: new Set(diff.exitingIds),
      repositioning: new Set(diff.stayingIds),
    }));

    pulseTimerRef.current = window.setTimeout(() => {
      pulseTimerRef.current = null;
      setTransitionPulse((curr) => ({
        generation: curr.generation,
        entering: new Set<DecorativeGhostId>(),
        exiting: new Set<DecorativeGhostId>(),
        repositioning: new Set<DecorativeGhostId>(),
      }));
    }, 1550);
  }, [difficulty]);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
        pulseTimerRef.current = null;
      }
    };
  }, []);

  const visibleCount = useMemo(
    () =>
      TITLE_DECORATIVE_GHOST_SPRITES.filter((g) =>
        isDecorativeGhostVisibleForDifficulty(g, difficulty)
      ).length,
    [difficulty]
  );

  const masterFxRunning = effectiveAnimationsActive && isMaster;
  const activeMotes = lowPerformanceMode ? MASTER_ENERGY_MOTES.slice(0, 4) : MASTER_ENERGY_MOTES;

  return (
    <div
      aria-hidden="true"
      data-testid="title-decorative-ghost-layer"
      data-ghost-tier={difficulty}
      data-ghost-count={visibleCount}
      data-animations-active={effectiveAnimationsActive ? 'true' : 'false'}
      className="swamp-home-ghost-stage pointer-events-none absolute left-1/2 z-[5] -translate-x-1/2 select-none"
    >
      {/* ================================================================= */}
      {/* MASTER-ONLY SUBTLE ATMOSPHERE (Strictly below SWAMP GHOST title)  */}
      {/* ================================================================= */}
      <div
        aria-hidden="true"
        data-testid="title-master-atmosphere"
        data-active={isMaster ? 'true' : 'false'}
        className="pointer-events-none absolute inset-x-0 top-[28%] bottom-[30%] overflow-hidden transition-opacity duration-700 ease-out"
        style={{
          opacity: isMaster ? 1 : 0,
          maskImage: 'linear-gradient(to bottom, transparent 0%, black 22%, black 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 22%, black 100%)',
        }}
      >
        {/* Subtle dark smoky mist band drifting gently behind the Master ghost lineup */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-[14%] bottom-0 h-[62%]"
          style={{
            background:
              'radial-gradient(ellipse 70% 56% at 24% 72%, rgba(10, 6, 28, 0.44) 0%, rgba(22, 12, 48, 0.22) 56%, rgba(12, 8, 28, 0) 100%), radial-gradient(ellipse 68% 54% at 78% 68%, rgba(8, 12, 34, 0.42) 0%, rgba(34, 14, 68, 0.20) 55%, rgba(10, 14, 34, 0) 100%)',
            animationName: lowPerformanceMode ? 'none' : 'swampMasterMistDriftA',
            animationDuration: '11s',
            animationTimingFunction: 'ease-in-out',
            animationIterationCount: 'infinite',
            animationPlayState: masterFxRunning ? 'running' : 'paused',
          }}
        />

        {/* Secondary cool purple & icy cyan mystical energy glow along the forest flanks */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-[8%] inset-y-0"
          style={{
            background:
              'radial-gradient(ellipse 44% 58% at 14% 48%, rgba(147, 51, 234, 0.24) 0%, rgba(56, 189, 248, 0.10) 54%, transparent 100%), radial-gradient(ellipse 44% 58% at 86% 48%, rgba(56, 189, 248, 0.20) 0%, rgba(168, 85, 247, 0.12) 54%, transparent 100%), radial-gradient(ellipse 56% 36% at 50% 24%, rgba(168, 85, 247, 0.20) 0%, transparent 100%)',
            animationName: lowPerformanceMode ? 'none' : 'swampMasterMistDriftB',
            animationDuration: '8.5s',
            animationTimingFunction: 'ease-in-out',
            animationIterationCount: 'infinite',
            animationPlayState: masterFxRunning ? 'running' : 'paused',
          }}
        />

        {/* Delicate floating violet & cool-cyan atmospheric energy sparks */}
        {activeMotes.map((mote) => (
          <span
            key={mote.id}
            aria-hidden="true"
            className="pointer-events-none absolute rounded-full"
            style={{
              left: `${mote.leftPct}%`,
              bottom: `${mote.bottomPct}%`,
              width: `${mote.sizePx}px`,
              height: `${mote.sizePx}px`,
              background:
                mote.tone === 'violet'
                  ? 'radial-gradient(circle, rgba(233, 213, 255, 0.95) 0%, rgba(168, 85, 247, 0.55) 55%, transparent 100%)'
                  : 'radial-gradient(circle, rgba(207, 250, 254, 0.95) 0%, rgba(56, 189, 248, 0.55) 55%, transparent 100%)',
              boxShadow: lowPerformanceMode
                ? undefined
                : mote.tone === 'violet'
                  ? '0 0 8px rgba(192, 132, 252, 0.7)'
                  : '0 0 8px rgba(103, 232, 249, 0.7)',
              animationName: 'swampMasterMoteRise',
              animationDuration: `${mote.durationSec}s`,
              animationTimingFunction: 'ease-in-out',
              animationIterationCount: 'infinite',
              animationDelay: `${mote.delaySec}s`,
              animationPlayState: masterFxRunning ? 'running' : 'paused',
            }}
          />
        ))}
      </div>

      {/* ================================================================= */}
      {/* DECORATIVE GHOST SPRITES (Pure 2D glide & opacity — zero 3D flip) */}
      {/* ================================================================= */}
      {TITLE_DECORATIVE_GHOST_SPRITES.map((ghost, index) => {
        const isVisible = isDecorativeGhostVisibleForDifficulty(ghost, difficulty);
        const placement = resolveDecorativeGhostPlacement(ghost, difficulty);
        const isEnteringNow = isVisible && transitionPulse.entering.has(ghost.id);
        const isExitingNow = !isVisible && transitionPulse.exiting.has(ghost.id);
        const isRepositioningNow = isVisible && transitionPulse.repositioning.has(ghost.id);
        const isActiveOnStage = isVisible || isExitingNow;

        const hiddenTransform = isExitingNow
          ? getDecorativeGhostEdgeTransform(ghost.exitTo)
          : getDecorativeGhostEdgeTransform(ghost.enterFrom);

        // Pure 2D translation only (zero horizontal flipping, 3D turning, or width narrowing)
        const transformValue = isVisible
          ? 'translate3d(0px, 0px, 0px)'
          : hiddenTransform;

        const transitionTiming = isVisible
          ? `${ghost.enterDurationMs}ms cubic-bezier(0.22, 1, 0.36, 1) ${ghost.enterDelayMs}ms`
          : `${ghost.exitDurationMs}ms cubic-bezier(0.42, 0, 0.85, 0.55) ${ghost.exitDelayMs}ms`;

        const opacityTiming = isVisible
          ? `${Math.round(ghost.enterDurationMs * 0.68)}ms ease-out ${ghost.enterDelayMs}ms`
          : `${Math.round(ghost.exitDurationMs * 0.74)}ms ease-in ${ghost.exitDelayMs}ms`;

        const visibilityDelayMs = isVisible ? 0 : ghost.exitDelayMs + ghost.exitDurationMs + 30;
        const repositionDurationMs = ghost.repositionDurationMs ?? 800;
        const repositionDelayMs = ghost.repositionDelayMs ?? 60;

        const positionTransition =
          ghost.group === 'core'
            ? `left ${repositionDurationMs}ms cubic-bezier(0.22, 1, 0.36, 1) ${repositionDelayMs}ms, top ${repositionDurationMs}ms cubic-bezier(0.22, 1, 0.36, 1) ${repositionDelayMs}ms, width ${repositionDurationMs}ms ease-out ${repositionDelayMs}ms, height ${repositionDurationMs}ms ease-out ${repositionDelayMs}ms, visibility 0ms linear ${visibilityDelayMs}ms`
            : `visibility 0ms linear ${visibilityDelayMs}ms`;

        const floatAnimationName =
          index % 2 === 0 ? 'swampTitleGhostFloatA' : 'swampTitleGhostFloatB';

        const depthOpacity =
          placement.depthTier === 'far' ? 0.86 : placement.depthTier === 'mid' ? 0.95 : 1;

        const transitionState = isEnteringNow
          ? 'entering'
          : isExitingNow
            ? 'exiting'
            : isRepositioningNow
              ? 'repositioning'
              : isVisible
                ? 'steady'
                : 'hidden';

        return (
          <div
            key={ghost.id}
            data-testid={`title-decorative-ghost-${ghost.id}`}
            data-ghost-id={ghost.id}
            data-ghost-kind={ghost.characterKind}
            data-ghost-group={ghost.group}
            data-ghost-depth={placement.depthTier}
            data-ghost-label={ghost.label}
            data-ghost-visible={isVisible ? 'true' : 'false'}
            data-ghost-transition={transitionState}
            data-ghost-pos={`${placement.xPct},${placement.yPct}`}
            data-enter-edge={ghost.enterFrom}
            data-exit-edge={ghost.exitTo}
            style={{
              left: `${placement.xPct}%`,
              top: `${placement.yPct}%`,
              width: `${placement.widthPct}%`,
              height: `${placement.heightPct}%`,
              zIndex: ghost.zIndex,
              transform: 'translate(-50%, -50%)',
              visibility: isActiveOnStage ? 'visible' : 'hidden',
              transition: positionTransition,
            }}
            className="pointer-events-none absolute flex items-center justify-center"
          >
            {/* Entrance / Exit smooth 2D off-screen glide & opacity wrapper */}
            <div
              className={`pointer-events-none relative flex h-full w-full items-center justify-center ${
                isEnteringNow || isExitingNow ? 'will-change-transform' : ''
              }`}
              style={{
                opacity: isVisible ? depthOpacity : 0,
                transform: transformValue,
                transition: `transform ${transitionTiming}, opacity ${opacityTiming}`,
              }}
            >
              {/* Brief subtle mist/energy entry flash as a newly arriving ghost settles into position */}
              {isEnteringNow && !lowPerformanceMode && (
                <span
                  key={`spark-${transitionPulse.generation}-${ghost.id}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-[-12%] rounded-full"
                  style={{
                    background: isMaster
                      ? 'radial-gradient(circle, rgba(192, 132, 252, 0.44) 0%, rgba(56, 189, 248, 0.22) 48%, transparent 74%)'
                      : 'radial-gradient(circle, rgba(167, 243, 208, 0.30) 0%, rgba(103, 232, 249, 0.14) 52%, transparent 74%)',
                    animationName: 'swampGhostEntrySpark',
                    animationDuration: `${Math.max(650, ghost.enterDurationMs)}ms`,
                    animationTimingFunction: 'ease-out',
                    animationDelay: `${ghost.enterDelayMs}ms`,
                    animationFillMode: 'both',
                    animationPlayState: effectiveAnimationsActive ? 'running' : 'paused',
                  }}
                />
              )}

              {/* Individual organic floating / bobbing wrapper (never resets for staying Core 5) */}
              <div
                className="pointer-events-none flex h-full w-full items-center justify-center"
                style={
                  {
                    '--ghost-float-y': `${-ghost.floatAmplitudePx}px`,
                    '--ghost-sway-deg': `${ghost.swayDeg}deg`,
                    animationName: isActiveOnStage ? floatAnimationName : 'none',
                    animationDuration: `${ghost.floatDurationSec}s`,
                    animationTimingFunction: 'ease-in-out',
                    animationIterationCount: 'infinite',
                    animationDelay: `${ghost.floatPhaseDelaySec}s`,
                    animationPlayState:
                      effectiveAnimationsActive && isVisible ? 'running' : 'paused',
                  } as React.CSSProperties
                }
              >
                <img
                  src={ghost.spriteSrc}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  decoding="async"
                  loading="lazy"
                  style={{
                    filter: getGhostGlowFilter(ghost.auraTone, isMaster, lowPerformanceMode),
                  }}
                  className="pointer-events-none h-full w-full object-contain select-none"
                />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
});

TitleDecorativeGhosts.displayName = 'TitleDecorativeGhosts';
