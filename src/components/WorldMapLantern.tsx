import React from 'react';
import { Lock, Star } from 'lucide-react';

export type MapLanternTheme = 'swamp' | 'village' | 'boss';

interface WorldMapLanternProps {
  level: number;
  theme: MapLanternTheme;
  unlocked: boolean;
  isFocus: boolean;
  isCompleted: boolean;
  starsEarned: number;
  bossLabel?: string;
}

/**
 * Pixel-faithful Comic Gothic Hanging Lantern Marker matching the Swamp Ghost World Map reference:
 * - Bataklık (1–9): Dark-iron gothic lantern with spire finial, 3-pane glowing emerald-mint glass,
 *   luminous teal mist wisps, bold outlined numeral, and 3-star charcoal pill directly beneath.
 * - Gizemli Köy (11–19): Dark-bronze gothic lantern with warm glowing amber-orange flame glass,
 *   amber glow wisps, bold outlined numeral, and 3-star charcoal pill directly beneath.
 * - Boss 10: Larger golden-fire lantern crowned with an ornate 3-point royal golden crown,
 *   licking golden flame tongues on both sides, bold "10" + "BOSS", and 3-star pill.
 * - Boss 20+ (20, 30, 40, 50): Grander, even more radiant crowned golden-flame Boss lantern.
 * - Locked: Unlit dark iron silhouette with a crisp metallic padlock icon and unlit star bar.
 */
export function WorldMapLantern({
  level,
  theme,
  unlocked,
  isFocus,
  isCompleted,
  starsEarned,
  bossLabel,
}: WorldMapLanternProps) {
  const isBoss = theme === 'boss';
  const isGrandBoss = isBoss && level >= 20;
  const uid = `ln-${level}-${theme}-${unlocked ? 'u' : 'l'}`;

  // Exact visual proportions matching reference:
  // Normal lantern (60x74), Level 10 Boss (80x96), Level 20+ Grand Boss (88x104)
  const w = isGrandBoss ? 88 : isBoss ? 80 : 60;
  const h = isGrandBoss ? 104 : isBoss ? 96 : 74;

  // Luminance stops matching reference palette
  const glassCore = !unlocked
    ? '#425064'
    : isBoss
    ? '#FFFDF2'
    : theme === 'swamp'
    ? '#E2FFF4'
    : '#FFF1CC';
  const glassMid = !unlocked
    ? '#2A3546'
    : isBoss
    ? '#FDE047'
    : theme === 'swamp'
    ? '#4AE89A'
    : '#FB923C';
  const glassEdge = !unlocked
    ? '#161D29'
    : isBoss
    ? '#E5940A'
    : theme === 'swamp'
    ? '#158C68'
    : '#B84A14';
  const glassSidePane = !unlocked
    ? '#1B2432'
    : isBoss
    ? '#F59E0B'
    : theme === 'swamp'
    ? '#1B9E75'
    : '#C8581A';

  // Hand-inked comic outline & forged metal frame palette
  const inkStroke = '#10151B';
  const frameMetal = !unlocked
    ? '#3B4556'
    : isBoss
    ? '#D4941A'
    : theme === 'swamp'
    ? '#2F4D4A'
    : '#5C3C2A';
  const frameMetalDark = !unlocked
    ? '#1E2734'
    : isBoss
    ? '#8A520B'
    : theme === 'swamp'
    ? '#1C3030'
    : '#3A2317';
  const frameHighlight = !unlocked
    ? '#64748B'
    : isBoss
    ? '#FEF08A'
    : theme === 'swamp'
    ? '#6EE7D8'
    : '#FDBA74';

  const haloCenter = !unlocked
    ? 'transparent'
    : isGrandBoss
    ? 'rgba(254, 240, 138, 0.72)'
    : isBoss
    ? 'rgba(250, 204, 21, 0.64)'
    : theme === 'swamp'
    ? 'rgba(74, 232, 154, 0.56)'
    : 'rgba(251, 146, 60, 0.54)';
  const haloMid = !unlocked
    ? 'transparent'
    : isBoss
    ? 'rgba(245, 158, 11, 0.24)'
    : theme === 'swamp'
    ? 'rgba(34, 197, 142, 0.20)'
    : 'rgba(234, 88, 12, 0.20)';

  const wispColor =
    theme === 'swamp' ? '#86F7D8' : isBoss ? '#FEF08A' : '#FCD38D';

  const numberFill = !unlocked
    ? '#CBD5E1'
    : isBoss
    ? '#FFFDF0'
    : theme === 'swamp'
    ? '#F0FFF8'
    : '#FFF6E4';
  const numberStroke = !unlocked
    ? '#0F172A'
    : isBoss
    ? '#4A1F04'
    : theme === 'swamp'
    ? '#0B2F25'
    : '#381706';

  return (
    <div
      data-testid={`map-lantern-${level}`}
      data-lantern-theme={theme}
      data-lantern-unlocked={unlocked ? 'true' : 'false'}
      data-grand-boss={isGrandBoss ? 'true' : 'false'}
      className="relative flex flex-col items-center justify-center select-none"
    >
      {/* Lightweight Radial Glow Halo (zero heavy CSS blur filters -> crisp 60fps mobile rendering) */}
      {unlocked && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-[45%] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            width: isGrandBoss ? 126 : isBoss ? 112 : isFocus ? 92 : 84,
            height: isGrandBoss ? 126 : isBoss ? 112 : isFocus ? 92 : 84,
            background: `radial-gradient(circle, ${haloCenter} 0%, ${haloMid} 44%, transparent 72%)`,
          }}
        />
      )}

      {/* Subtle golden focus ring on the active playable level (lightweight static-border highlight) */}
      {unlocked && isFocus && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#FEF08A]/70 shadow-[0_0_12px_rgba(250,204,21,0.55)]"
          style={{
            width: isGrandBoss ? 86 : isBoss ? 78 : 62,
            height: isGrandBoss ? 86 : isBoss ? 78 : 62,
          }}
        />
      )}

      {/* Hand-Inked Comic Gothic Lantern SVG */}
      <svg
        width={w}
        height={h}
        viewBox={isBoss ? '0 0 96 108' : '0 0 74 88'}
        className="relative z-10 overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`${uid}-glass`} cx="50%" cy="42%" r="62%">
            <stop offset="0%" stopColor={glassCore} />
            <stop offset="52%" stopColor={glassMid} />
            <stop offset="100%" stopColor={glassEdge} />
          </radialGradient>
          <linearGradient id={`${uid}-crown`} x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor="#FFFDE6" />
            <stop offset="46%" stopColor="#FACC15" />
            <stop offset="100%" stopColor="#B86008" />
          </linearGradient>
          <linearGradient id={`${uid}-flame`} x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor="#FFFDF0" stopOpacity="0.98" />
            <stop offset="42%" stopColor="#FDE047" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.12" />
          </linearGradient>
        </defs>

        {isBoss ? (
          <>
            {/* Grounded soft drop shadow beneath lantern base */}
            <ellipse cx="48" cy="102" rx="28" ry="5" fill="#050A0E" opacity="0.58" />

            {/* Reference-Matched Lively Golden Fire Flames Wrapping Both Sides of Boss Lantern */}
            {unlocked && (
              <g opacity={isGrandBoss ? 0.98 : 0.9}>
                {/* Left flame */}
                <path
                  d="M17 92 C4 78, 5 54, 17 41 C13 55, 16 67, 23 79 Z"
                  fill={`url(#${uid}-flame)`}
                />
                <path
                  d="M19 88 C10 78, 12 63, 20 55 C17 65, 19 75, 24 83 Z"
                  fill="#FFFBEB"
                  opacity="0.72"
                />
                {/* Right flame */}
                <path
                  d="M79 92 C92 78, 91 54, 79 41 C83 55, 80 67, 73 79 Z"
                  fill={`url(#${uid}-flame)`}
                />
                <path
                  d="M77 88 C86 78, 84 63, 76 55 C79 65, 77 75, 72 83 Z"
                  fill="#FFFBEB"
                  opacity="0.72"
                />
                {isGrandBoss && (
                  <>
                    <path
                      d="M20 40 C10 29, 13 17, 22 15 C18 24, 21 32, 27 37 Z"
                      fill={`url(#${uid}-flame)`}
                    />
                    <path
                      d="M76 40 C86 29, 83 17, 74 15 C78 24, 75 32, 69 37 Z"
                      fill={`url(#${uid}-flame)`}
                    />
                  </>
                )}
              </g>
            )}

            {/* Ornate 3-Point Royal Golden Crown */}
            <path
              d="M27 27 L21 10 L36 18 L48 5 L60 18 L75 10 L69 27 Z"
              fill={unlocked ? `url(#${uid}-crown)` : '#475569'}
              stroke={inkStroke}
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <rect
              x="27"
              y="23.5"
              width="42"
              height="5.5"
              rx="2.2"
              fill={unlocked ? '#F59E0B' : '#334155'}
              stroke={inkStroke}
              strokeWidth="2.2"
            />
            <circle cx="21" cy="10" r="3.2" fill={unlocked ? '#FEF08A' : '#94A3B8'} stroke={inkStroke} strokeWidth="1.6" />
            <circle cx="48" cy="5" r="3.6" fill={unlocked ? '#FFFBEB' : '#94A3B8'} stroke={inkStroke} strokeWidth="1.6" />
            <circle cx="75" cy="10" r="3.2" fill={unlocked ? '#FEF08A' : '#94A3B8'} stroke={inkStroke} strokeWidth="1.6" />
            <circle cx="48" cy="19.5" r="2.3" fill={unlocked ? '#EF4444' : '#64748B'} />
            <circle cx="35" cy="26.2" r="1.4" fill={unlocked ? '#FEF08A' : '#64748B'} />
            <circle cx="61" cy="26.2" r="1.4" fill={unlocked ? '#FEF08A' : '#64748B'} />

            {/* Stepped Golden Lantern Hood */}
            <path
              d="M16 38 L27 29 H69 L80 38 Z"
              fill={frameMetal}
              stroke={inkStroke}
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <rect
              x="13"
              y="36.5"
              width="70"
              height="6.8"
              rx="3"
              fill={frameHighlight}
              stroke={inkStroke}
              strokeWidth="2.5"
            />

            {/* Main Radiant Golden 3-Pane Lantern Glass */}
            <path
              d="M19 43.3 H77 L70.5 91 H25.5 Z"
              fill={`url(#${uid}-glass)`}
              stroke={inkStroke}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            {/* Side bevel panes for 3D comic lantern depth */}
            <path
              d="M19.8 44 H27 L30.5 90 H26 Z"
              fill={glassSidePane}
              opacity={unlocked ? 0.34 : 0.4}
            />
            <path
              d="M76.2 44 H69 L65.5 90 H70 Z"
              fill={glassSidePane}
              opacity={unlocked ? 0.34 : 0.4}
            />
            {/* Forged Corner Mullions */}
            <path
              d="M27 44.5 L30.8 89.5 M69 44.5 L65.2 89.5"
              stroke={frameMetalDark}
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d="M28.4 45.5 L32 88.5 M67.6 45.5 L64 88.5"
              stroke={frameHighlight}
              strokeWidth="1.1"
              strokeOpacity={unlocked ? 0.72 : 0.25}
              strokeLinecap="round"
            />

            {/* Floating golden sparks */}
            {unlocked && (
              <>
                <circle cx="10" cy="56" r="2.4" fill="#FFFBEB" opacity="0.95" />
                <circle cx="86" cy="54" r="2.4" fill="#FEF08A" opacity="0.95" />
                <circle cx="13" cy="78" r="1.9" fill="#FDE047" opacity="0.9" />
                <circle cx="83" cy="78" r="1.9" fill="#FDE047" opacity="0.9" />
              </>
            )}

            {/* Heavy Stepped Pedestal Base */}
            <path
              d="M17.5 91 H78.5 L74 97.5 H22 Z"
              fill={frameMetal}
              stroke={inkStroke}
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <rect
              x="24"
              y="97.5"
              width="48"
              height="4.5"
              rx="2"
              fill={frameMetalDark}
              stroke={inkStroke}
              strokeWidth="2.2"
            />
          </>
        ) : (
          <>
            {/* Grounded soft drop shadow beneath lantern base */}
            <ellipse cx="37" cy="83.5" rx="20" ry="3.8" fill="#050A0E" opacity="0.54" />

            {/* Subtle swirling glowing mist wisps around lit lantern matching reference */}
            {unlocked && (
              <g opacity="0.72">
                <path
                  d="M13 62 C5 56, 7 44, 14 40 C10 47, 11 54, 15 59 Z"
                  fill={wispColor}
                />
                <path
                  d="M61 60 C69 54, 67 43, 60 39 C64 46, 63 53, 59 57 Z"
                  fill={wispColor}
                />
                <circle cx="8.5" cy="48" r="2.1" fill={wispColor} />
                <circle cx="65.5" cy="52" r="1.8" fill={wispColor} />
              </g>
            )}

            {/* Top Forged Hanging Loop & Pointed Gothic Finial */}
            <circle
              cx="37"
              cy="8.5"
              r="5.2"
              fill="none"
              stroke={inkStroke}
              strokeWidth="4.4"
            />
            <circle
              cx="37"
              cy="8.5"
              r="5.2"
              fill="none"
              stroke={frameHighlight}
              strokeWidth="1.9"
            />
            <path
              d="M27.5 18 Q37 11.5 46.5 18 Z"
              fill={frameMetalDark}
              stroke={inkStroke}
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            {/* Flared Gothic Lantern Roof Hood */}
            <path
              d="M15 28.5 L26.5 17.8 H47.5 L59 28.5 Z"
              fill={frameMetal}
              stroke={inkStroke}
              strokeWidth="2.7"
              strokeLinejoin="round"
            />
            {/* Roof eaves brim */}
            <rect
              x="12"
              y="27.2"
              width="50"
              height="5.6"
              rx="2.5"
              fill={frameMetalDark}
              stroke={inkStroke}
              strokeWidth="2.4"
            />
            <line
              x1="16"
              y1="29.1"
              x2="58"
              y2="29.1"
              stroke={frameHighlight}
              strokeOpacity={unlocked ? 0.65 : 0.28}
              strokeWidth="1.2"
              strokeLinecap="round"
            />

            {/* Main Illuminated 3-Pane Lantern Glass Chamber */}
            <path
              d="M17 32.8 H57 L52 72.5 H22 Z"
              fill={`url(#${uid}-glass)`}
              stroke={inkStroke}
              strokeWidth="3"
              strokeLinejoin="round"
            />
            {/* Left & Right Angled Side Glass Panes */}
            <path
              d="M17.8 33.5 H24.2 L27.2 71.5 H22.6 Z"
              fill={glassSidePane}
              opacity={unlocked ? 0.36 : 0.45}
            />
            <path
              d="M56.2 33.5 H49.8 L46.8 71.5 H51.4 Z"
              fill={glassSidePane}
              opacity={unlocked ? 0.36 : 0.45}
            />
            {/* Vertical Iron Cage Mullions */}
            <path
              d="M24.2 33.8 L27.2 71.2 M49.8 33.8 L46.8 71.2"
              stroke={frameMetalDark}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d="M25.5 34.8 L28.2 70.2 M48.5 34.8 L45.8 70.2"
              stroke={frameHighlight}
              strokeWidth="1"
              strokeOpacity={unlocked ? 0.52 : 0.2}
              strokeLinecap="round"
            />

            {/* Stepped Iron Lantern Pedestal Foot */}
            <path
              d="M15.5 72.5 H58.5 L54.5 79 H19.5 Z"
              fill={frameMetal}
              stroke={inkStroke}
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <rect
              x="22.5"
              y="79"
              width="29"
              height="4"
              rx="1.8"
              fill={frameMetalDark}
              stroke={inkStroke}
              strokeWidth="2.1"
            />
          </>
        )}
      </svg>

      {/* Bold Outlined Level Numeral (+ BOSS / Lock indicator) centered inside the glass */}
      <div
        className={`pointer-events-none absolute z-20 flex flex-col items-center justify-center leading-none ${
          isGrandBoss ? 'top-[43px]' : isBoss ? 'top-[40px]' : 'top-[30px]'
        }`}
      >
        <span
          className={`font-display font-black tabular-nums ${
            isGrandBoss ? 'text-[27px]' : isBoss ? 'text-[24px]' : 'text-[21px]'
          }`}
          style={{
            color: numberFill,
            WebkitTextStroke: `1.6px ${numberStroke}`,
            paintOrder: 'stroke fill',
            textShadow: `0 2px 3px ${numberStroke}`,
          }}
        >
          {level}
        </span>
        {isBoss && (
          <span
            className="mt-0.5 font-display text-[9.5px] font-black tracking-[0.09em] uppercase"
            style={{
              color: unlocked ? '#FFFBEB' : '#CBD5E1',
              WebkitTextStroke: unlocked ? '1px #4A1F04' : '0.8px #0F172A',
              paintOrder: 'stroke fill',
              textShadow: unlocked ? '0 1px 2px #4A1F04' : '0 1px 2px #0F172A',
            }}
          >
            {bossLabel || 'BOSS'}
          </span>
        )}
        {!unlocked && (
          <span className="mt-0.5 inline-flex items-center justify-center rounded-full bg-[#0F172A]/88 p-0.5 border border-slate-400/45">
            <Lock
              className="h-2.5 w-2.5 text-[#E2E8F0]"
              aria-hidden="true"
            />
          </span>
        )}
      </div>

      {/* Reference-Matched 3-Star Charcoal Capsule Directly Beneath Every Lantern */}
      <div
        data-testid={`map-node-stars-${level}`}
        className={`relative z-20 -mt-1 flex items-center gap-[3px] rounded-full border px-2 py-[3px] shadow-[0_3px_8px_rgba(0,0,0,0.78)] ${
          unlocked || isCompleted
            ? 'border-[#2D3E4C] bg-[#0F1720]/96'
            : 'border-white/10 bg-[#0F1720]/80 opacity-80'
        }`}
      >
        {[1, 2, 3].map((starIdx) => {
          const lit = (unlocked || isCompleted) && starsEarned >= starIdx;
          return (
            <Star
              key={starIdx}
              className={`h-[13px] w-[13px] ${
                lit
                  ? 'fill-[#FACC15] text-[#B45309]'
                  : 'fill-[#263244] text-[#475569]'
              }`}
              strokeWidth={2}
            />
          );
        })}
      </div>
    </div>
  );
}
