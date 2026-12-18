import React, { useEffect, useState } from 'react';
import type { GhostTheme } from '../game/ghostThemes';
import {
  getGhostSpriteUrl,
  getReferenceGhostSpriteSpec,
  preloadReferenceGhostSprites,
} from '../game/referenceGhostSprites';
import type { GhostKind } from '../game/types';

export interface SwampGhostSpriteProps {
  /** Ghost archetype key selecting one of the living-swamp characters */
  kind?: GhostKind;
  /** Optional custom visual theme (retained for compatibility) */
  theme?: GhostTheme;
  /** True during the brief tap feedback pulse (never recolors original sprite) */
  hitFlash?: boolean;
  /** Optional extra CSS class */
  className?: string;
  /** Accessible label when rendered standalone */
  ariaLabel?: string;
}

/**
 * Eagerly preloads the 6 extracted transparent reference ghost PNG sprites.
 */
export function preloadGhostSprites(): void {
  preloadReferenceGhostSprites();
}

/**
 * Centralized Living Swamp Ghost color tokens synchronized with src/index.css:
 * - body: var(--color-ghost-body) (#768872 flat matte living-swamp green)
 * - edge: var(--color-ghost-edge) (#31364C crisp dark ink silhouette contour)
 * - eyeLight: var(--color-ghost-eye-light) (#CED0DC pale lavender-mist highlight)
 * - eyeCream: var(--color-ghost-eye-cream) (#F4DBC5 warm peach-cream glow)
 */
const G = {
  body: 'var(--color-ghost-body)',
  edge: 'var(--color-ghost-edge)',
  eyeLight: 'var(--color-ghost-eye-light)',
  eyeCream: 'var(--color-ghost-eye-cream)',
} as const;

/**
 * 1. NORMAL HAYALET (Top-Left reference)
 * Flowing sheet-like armless ghost with small curled upper-left hood tip, pointed irregular fabric folds,
 * large expressive glossy dark eyes with bright catchlights, soft blush cheeks, and friendly smile.
 */
function NormalGhostSvg({ hitFlash }: { hitFlash: boolean }) {
  const eyeScale = hitFlash ? 1.09 : 1;
  const bodySilhouette = `M 34 48
    C 26 44, 21 46, 20 50
    C 24 41, 31 35, 36 28
    C 42 17, 54 12, 68 12
    C 85 12, 97 25, 99 50
    C 101 80, 107 110, 114 134
    L 103 148 L 92 135 L 78 156 L 66 140 L 50 158 L 40 142 L 22 148 L 12 132
    C 24 106, 32 78, 34 48 Z`;

  return (
    <svg viewBox="0 0 136 174" className="w-full h-full block" overflow="visible">
      <path
        d={bodySilhouette}
        fill={G.body}
        stroke={G.edge}
        strokeWidth="3.2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {/* Flowing vertical sheet drapery fold lines & under-cloak depth */}
      <path d="M 18 134 Q 32 108 42 138 L 30 146 Z" fill={G.edge} opacity="0.28" />
      <path d="M 64 138 Q 76 112 88 138 L 78 154 Z" fill={G.edge} opacity="0.28" />
      <g fill="none" stroke={G.edge} strokeWidth="2.4" strokeLinecap="round">
        <path d="M 38 82 Q 30 110 22 134" />
        <path d="M 58 96 Q 52 122 48 148" />
        <path d="M 80 94 Q 86 118 92 136" />
        <path d="M 96 86 Q 103 110 109 132" />
      </g>
      {/* Soft blush cheeks */}
      <ellipse cx="47" cy="67" rx="5.0" ry="2.4" fill={G.eyeCream} />
      <ellipse cx="91" cy="66" rx="5.0" ry="2.4" fill={G.eyeCream} />
      {/* Large expressive glossy dark oval eyes & friendly curved smile */}
      <g transform={`translate(57 53) scale(${eyeScale})`}>
        <ellipse cx="0" cy="0" rx="8.4" ry="10.6" fill="#FFFDF5" />
        <ellipse cx="0" cy="0" rx="7.2" ry="9.4" fill={G.edge} />
        <circle cx="-2.1" cy="-2.6" r="3.0" fill="#FFFFFF" />
        <circle cx="2.2" cy="2.6" r="1.4" fill={G.eyeLight} />
      </g>
      <g transform={`translate(81 52) scale(${eyeScale})`}>
        <ellipse cx="0" cy="0" rx="8.2" ry="10.4" fill="#FFFDF5" />
        <ellipse cx="0" cy="0" rx="7.0" ry="9.2" fill={G.edge} />
        <circle cx="-2.0" cy="-2.6" r="2.9" fill="#FFFFFF" />
        <circle cx="2.1" cy="2.6" r="1.4" fill={G.eyeLight} />
      </g>
      <path d="M 62 66 Q 69 73 76 66" fill="none" stroke={G.edge} strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

/**
 * 2. KÜÇÜK HAYALET (Top-Middle reference)
 * Compact plump dome/bell silhouette with soft 3-lobe wavy hem, huge starry glossy eyes,
 * blush cheeks, tiny shy mouth dot, and two small curved ARMS extending from the upper-body flanks
 * and bending inward toward the front chest.
 */
function SmallGhostSvg({ hitFlash }: { hitFlash: boolean }) {
  const eyeScale = hitFlash ? 1.1 : 1;
  const silhouette = `M 24 50
    C 24 22, 40 12, 57 12
    C 74 12, 88 23, 88 52
    C 88 68, 88 81, 86 92
    C 80 100, 72 103, 66 96
    C 59 104, 48 104, 41 96
    C 32 102, 22 97, 16 90
    C 22 79, 24 66, 24 50 Z`;

  return (
    <svg viewBox="0 0 112 114" className="w-full h-full block" overflow="visible">
      <path
        d={silhouette}
        fill={G.body}
        stroke={G.edge}
        strokeWidth="3.2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {/* Soft cream blush ovals beneath the huge starry eyes */}
      <ellipse cx="37" cy="59" rx="5.2" ry="2.5" fill={G.eyeCream} />
      <ellipse cx="77" cy="58" rx="5.0" ry="2.4" fill={G.eyeCream} />
      {/* Huge starry glossy eyes */}
      <g transform={`translate(46 45) scale(${eyeScale})`}>
        <ellipse cx="0" cy="0" rx="10.8" ry="12.0" fill="#FFFDF5" />
        <ellipse cx="0" cy="0" rx="9.4" ry="10.6" fill={G.edge} />
        <circle cx="-2.6" cy="-3.0" r="4.0" fill="#FFFFFF" />
        <circle cx="3.2" cy="3.2" r="2.0" fill={G.eyeLight} />
        <circle cx="3.2" cy="-2.8" r="1.1" fill="#FFFFFF" />
      </g>
      <g transform={`translate(72 44) scale(${eyeScale})`}>
        <ellipse cx="0" cy="0" rx="10.4" ry="11.6" fill="#FFFDF5" />
        <ellipse cx="0" cy="0" rx="9.0" ry="10.2" fill={G.edge} />
        <circle cx="-2.5" cy="-2.9" r="3.8" fill="#FFFFFF" />
        <circle cx="3.0" cy="3.0" r="1.9" fill={G.eyeLight} />
        <circle cx="3.0" cy="-2.6" r="1.0" fill="#FFFFFF" />
      </g>
      {/* Tiny shy mouth dot right between cheeks */}
      <ellipse cx="59" cy="56" rx="1.6" ry="0.9" fill={G.edge} />
      {/* Two small curved ARMS growing from left & right upper-body flanks and bending inward toward front chest */}
      <ellipse cx="58" cy="79" rx="16" ry="4.2" fill={G.edge} opacity="0.2" />
      <path
        d="M 24 60 C 33 60, 44 62, 52 67 C 57 70, 56 78, 49 80 C 40 81, 31 75, 23 69"
        fill={G.body}
        stroke={G.edge}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 88 60 C 79 60, 69 62, 62 67 C 57 70, 58 78, 65 80 C 74 81, 82 75, 88 69"
        fill={G.body}
        stroke={G.edge}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * 3. UZUN HAYALET (Top-Right reference)
 * Tall, narrow, elongated vertical sheet body with curled swirl detail on top of head,
 * joyful closed crescent eyes with outer eyelash ticks, open smiling mouth with coral tongue,
 * blush cheeks, and long vertical flowing pleated fabric folds flaring at the lower hem.
 */
function TallGhostSvg({ hitFlash }: { hitFlash: boolean }) {
  const eyeScale = hitFlash ? 1.1 : 1;
  const silhouette = `M 58 26
    C 54 14, 62 6, 70 11
    C 67 16, 72 19, 76 22
    C 86 28, 91 40, 90 58
    L 88 148
    C 90 170, 98 188, 108 202
    C 100 212, 88 212, 80 205
    C 72 214, 58 215, 50 206
    C 40 214, 28 212, 20 205
    C 14 209, 10 204, 10 198
    C 20 184, 28 168, 30 148
    L 28 58
    C 28 38, 40 26, 58 26 Z`;

  return (
    <svg viewBox="0 0 118 220" className="w-full h-full block" overflow="visible">
      <path
        d={silhouette}
        fill={G.body}
        stroke={G.edge}
        strokeWidth="3.2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {/* Long vertical flowing fabric drapery folds flaring at bottom hem */}
      <g fill="none" stroke={G.edge} strokeWidth="2.2" strokeLinecap="round">
        <path d="M 38 112 Q 35 162 24 202" />
        <path d="M 52 122 Q 50 166 46 204" />
        <path d="M 68 122 Q 70 166 74 204" />
        <path d="M 80 112 Q 84 162 96 200" />
      </g>
      {/* Blush cheeks */}
      <ellipse cx="38" cy="64" rx="4.8" ry="2.3" fill={G.eyeCream} />
      <ellipse cx="80" cy="64" rx="4.8" ry="2.3" fill={G.eyeCream} />
      {/* Joyful closed crescent eyes (^ ^) with eyelash ticks, curved brows & happy open smile */}
      <g transform={`translate(59 54) scale(${eyeScale})`}>
        <path d="M -20 -11 Q -14 -15 -8 -11" fill="none" stroke={G.edge} strokeWidth="2.0" strokeLinecap="round" />
        <path d="M 8 -11 Q 14 -15 20 -11" fill="none" stroke={G.edge} strokeWidth="2.0" strokeLinecap="round" />
        <path d="M -21 2 Q -14 -8 -7 2" fill="none" stroke={G.edge} strokeWidth="2.7" strokeLinecap="round" />
        <path d="M -20 -1 L -24 -4" fill="none" stroke={G.edge} strokeWidth="2.0" strokeLinecap="round" />
        <path d="M 7 2 Q 14 -8 21 2" fill="none" stroke={G.edge} strokeWidth="2.7" strokeLinecap="round" />
        <path d="M 20 -1 L 24 -4" fill="none" stroke={G.edge} strokeWidth="2.0" strokeLinecap="round" />
        <path d="M -9 8 Q 0 10 9 8 C 9 20, 4 23, 0 23 C -4 23, -9 20, -9 8 Z" fill={G.edge} />
        <ellipse cx="0" cy="18" rx="5.2" ry="3.0" fill="#E87A7A" />
      </g>
    </svg>
  );
}

/**
 * 4. ŞİŞMAN HAYALET (Bottom-Left reference)
 * Wide, round, compact ARMLESS heavy pear silhouette with friendly expression and subtle double-chin fold.
 */
function FatGhostSvg({ hitFlash }: { hitFlash: boolean }) {
  const eyeScale = hitFlash ? 1.09 : 1;
  const silhouette = `M 78 13
    C 102 13, 117 30, 120 54
    C 136 72, 148 94, 148 114
    C 148 140, 122 154, 78 154
    C 34 154, 8 140, 8 114
    C 8 94, 20 72, 36 54
    C 39 30, 54 13, 78 13 Z`;

  return (
    <svg viewBox="0 0 156 162" className="w-full h-full block" overflow="visible">
      <path
        d={silhouette}
        fill={G.body}
        stroke={G.edge}
        strokeWidth="3.2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {/* Warm cream oval cheeks */}
      <ellipse cx="52" cy="58" rx="6.0" ry="3.1" fill={G.eyeCream} />
      <ellipse cx="104" cy="58" rx="6.0" ry="3.1" fill={G.eyeCream} />
      {/* Cozy friendly face: tiny brows, glossy cute eyes, sweet smile & plump double-chin crease */}
      <g transform={`translate(78 46) scale(${eyeScale})`}>
        <path d="M -21 -15 C -18 -19, -12 -19, -9 -15" fill="none" stroke={G.edge} strokeWidth="2.3" strokeLinecap="round" />
        <path d="M 9 -15 C 12 -19, 18 -19, 21 -15" fill="none" stroke={G.edge} strokeWidth="2.3" strokeLinecap="round" />
        <circle cx="-15" cy="-3" r="7.4" fill={G.eyeCream} />
        <circle cx="-15" cy="-3" r="6.3" fill={G.edge} />
        <circle cx="-17.0" cy="-5.2" r="2.4" fill="#FFFFFF" />
        <circle cx="-13.0" cy="-1.0" r="1.2" fill={G.eyeLight} />
        <circle cx="15" cy="-3" r="7.4" fill={G.eyeCream} />
        <circle cx="15" cy="-3" r="6.3" fill={G.edge} />
        <circle cx="13.0" cy="-5.2" r="2.4" fill="#FFFFFF" />
        <circle cx="17.0" cy="-1.0" r="1.2" fill={G.eyeLight} />
        <path d="M -9 9 C -4 15, 4 15, 9 9" fill="none" stroke={G.edge} strokeWidth="2.7" strokeLinecap="round" />
        <path d="M -14 22 Q 0 28 14 22" fill="none" stroke={G.edge} strokeWidth="2.0" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/**
 * 5. HIZLI HAYALET (Bottom-Middle reference)
 * Dynamic diagonal forward-flying silhouette with red headband + two trailing red ribbon tails,
 * aviator goggles perched on forehead, fierce angled V-brows over glossy eyes, and confident smirk.
 */
function ApproacherGhostSvg({ hitFlash }: { hitFlash: boolean }) {
  const eyeScale = hitFlash ? 1.1 : 1;
  const bodySilhouette = `M 94 28
    C 118 28, 134 42, 138 68
    C 141 88, 132 110, 114 126
    C 103 135, 94 142, 88 146
    C 85 137, 86 130, 89 124
    C 78 133, 65 138, 56 134
    C 58 125, 62 119, 65 115
    C 44 119, 28 112, 18 100
    C 38 94, 52 82, 62 64
    C 68 50, 74 38, 82 32
    C 86 29, 90 28, 94 28 Z`;

  return (
    <svg viewBox="0 0 164 156" className="w-full h-full block" overflow="visible">
      {/* Two flowing red headband ribbon tails streaming backward to the left */}
      <g fill="#B83B3B" stroke={G.edge} strokeWidth="2.6" strokeLinejoin="round">
        <path d="M 74 44 Q 44 42 16 32 Q 42 52 72 52 Z" />
        <path d="M 72 50 Q 48 58 24 62 Q 48 68 70 57 Z" />
      </g>
      {/* Dynamic forward-flying aerodynamic ghost body */}
      <path
        d={bodySilhouette}
        fill={G.body}
        stroke={G.edge}
        strokeWidth="3.2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {/* Diagonal trailing sheet drapery folds */}
      <g fill="none" stroke={G.edge} strokeWidth="2.1" strokeLinecap="round" opacity="0.72">
        <path d="M 38 108 Q 62 104 86 92" />
        <path d="M 64 124 Q 84 118 104 102" />
      </g>
      {/* Red headband wrapped across forehead */}
      <path
        d="M 70 48 Q 104 34 134 44 L 136 53 Q 106 44 68 57 Z"
        fill="#B83B3B"
        stroke={G.edge}
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      {/* Aviator goggles perched atop forehead/headband */}
      <line x1="106" y1="38" x2="128" y2="41" stroke={G.edge} strokeWidth="3.8" strokeLinecap="round" />
      <g transform="translate(105 37) rotate(6)">
        <ellipse cx="0" cy="0" rx="12" ry="8.5" fill={G.edge} />
        <ellipse cx="0" cy="0" rx="9.0" ry="5.8" fill="#CFD8E3" />
        <ellipse cx="-2.8" cy="-1.6" rx="3.5" ry="1.6" transform="rotate(-24 -2.8 -1.6)" fill="#FFFFFF" />
      </g>
      <g transform="translate(128 40) rotate(8)">
        <ellipse cx="0" cy="0" rx="10.2" ry="8.2" fill={G.edge} />
        <ellipse cx="0" cy="0" rx="7.6" ry="5.6" fill="#CFD8E3" />
        <ellipse cx="-2.2" cy="-1.5" rx="3.0" ry="1.5" transform="rotate(-24 -2.2 -1.5)" fill="#FFFFFF" />
      </g>
      {/* Soft blush cheeks */}
      <ellipse cx="97" cy="80" rx="4.6" ry="2.3" fill={G.eyeCream} />
      <ellipse cx="131" cy="79" rx="3.8" ry="2.0" fill={G.eyeCream} />
      {/* Fierce determined V-brows over glossy dark eyes + confident closed smirk */}
      <g transform={`translate(116 68) scale(${eyeScale})`}>
        <ellipse cx="-10" cy="0" rx="6.4" ry="7.4" fill="#FFFDF5" />
        <ellipse cx="-10" cy="0" rx="5.4" ry="6.4" fill={G.edge} />
        <circle cx="-11.6" cy="-1.8" r="2.2" fill="#FFFFFF" />
        <circle cx="-8.4" cy="1.8" r="1.0" fill={G.eyeLight} />
        <ellipse cx="10" cy="-1" rx="6.0" ry="7.2" fill="#FFFDF5" />
        <ellipse cx="10" cy="-1" rx="5.0" ry="6.2" fill={G.edge} />
        <circle cx="8.5" cy="-2.6" r="2.1" fill="#FFFFFF" />
        <circle cx="11.4" cy="1.0" r="1.0" fill={G.eyeLight} />
        <path d="M -18 -9 L -3 -2" fill="none" stroke={G.edge} strokeWidth="3.0" strokeLinecap="round" />
        <path d="M 18 -9 L 3 -2" fill="none" stroke={G.edge} strokeWidth="3.0" strokeLinecap="round" />
        <path d="M -5 11 Q 2 16 9 9" fill="none" stroke={G.edge} strokeWidth="2.6" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/**
 * 6. NADİR HAYALET (Bottom-Right reference — Rare Ghost Boss!)
 * Ornate 5-point dripping Swamp Crown, warm cream/peach broad muscular torso & folded buff arms
 * gripping a diagonal dark scepter topped with a dripping sprinkled dark donut, tattered swamp
 * cape featuring the iconic crimson-red circular emblem, fierce luminous angled eyes & smug smirk.
 */
function RareGhostSvg({ hitFlash }: { hitFlash: boolean }) {
  const eyeScale = hitFlash ? 1.09 : 1;
  const cloakBody = `M 40 44
    L 34 20 L 50 30 L 59 14 L 71 29 L 81 10 L 91 29 L 103 14 L 112 30 L 128 20 L 122 44
    C 126 54, 125 65, 120 76
    C 134 78, 144 90, 148 112
    L 154 162 L 136 150 L 125 170 L 108 154 L 93 172 L 81 154 L 68 170 L 55 150 L 40 168 L 30 148 L 16 158 L 22 112
    C 26 90, 36 78, 50 76
    C 43 65, 40 54, 40 44 Z`;

  return (
    <svg viewBox="0 0 166 180" className="w-full h-full block" overflow="visible">
      {/* Tattered unified swamp cloak & 5-point Swamp Crown silhouette */}
      <path
        d={cloakBody}
        fill={G.body}
        stroke={G.edge}
        strokeWidth="3.2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {/* 5-point Swamp Crown ball tips */}
      <g fill={G.body} stroke={G.edge} strokeWidth="2.8" strokeLinejoin="round">
        <circle cx="34" cy="18" r="4.0" />
        <circle cx="59" cy="13" r="4.2" />
        <circle cx="81" cy="9" r="4.8" />
        <circle cx="103" cy="13" r="4.2" />
        <circle cx="128" cy="18" r="4.0" />
      </g>
      {/* Broad muscular warm peach/cream upper torso & pectorals */}
      <path
        d="M 42 84 C 40 102, 46 124, 58 136 C 72 142, 92 142, 108 132 C 118 118, 124 100, 120 84 Z"
        fill="#E7C4A8"
        stroke={G.edge}
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <ellipse cx="66" cy="100" rx="13" ry="8.5" fill={G.eyeCream} />
      <ellipse cx="96" cy="100" rx="13" ry="8.5" fill={G.eyeCream} />
      <path d="M 52 106 Q 67 112, 81 108 Q 95 112, 110 106" fill="none" stroke={G.edge} strokeWidth="2.2" strokeLinecap="round" />
      <line x1="81" y1="94" x2="81" y2="108" stroke={G.edge} strokeWidth="2.2" strokeLinecap="round" />
      {/* Square-jawed confident king head */}
      <path
        d="M 48 45 C 45 58, 46 72, 54 81 C 64 89, 98 89, 108 81 C 116 72, 117 58, 114 45 Z"
        fill={G.eyeCream}
        stroke={G.edge}
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      {/* Dripping swamp crown brow hanging over forehead */}
      <path
        d="M 44 45 L 42 36 L 120 36 L 118 45 Q 108 46, 104 53 Q 99 46, 90 46 Q 82 47, 79 56 Q 74 47, 65 46 Q 57 46, 54 52 Q 49 46, 44 45 Z"
        fill={G.body}
        stroke={G.edge}
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      {/* Right muscular bent arm behind scepter */}
      <path
        d="M 116 86 C 132 94, 134 112, 118 118 L 98 114 L 104 98 Z"
        fill="#E7C4A8"
        stroke={G.edge}
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      {/* Diagonal dark scepter + dripping glazed dark donut with colorful sprinkles */}
      <line x1="56" y1="158" x2="132" y2="62" stroke={G.edge} strokeWidth="9.0" strokeLinecap="round" />
      <line x1="55" y1="157" x2="131" y2="61" stroke="#3B3F54" strokeWidth="2.2" strokeLinecap="round" />
      <g transform="translate(136 56)">
        <path d="M -10 10 Q -8 24, -4 11 Z M -2 12 Q 2 28, 6 12 Z M 7 9 Q 10 22, 13 8 Z" fill={G.edge} />
        <circle cx="0" cy="0" r="15" fill="#232436" stroke={G.edge} strokeWidth="2.8" />
        <circle cx="0" cy="0" r="5.2" fill="var(--color-background)" stroke={G.edge} strokeWidth="2.2" />
        <circle cx="-8" cy="-5" r="1.8" fill="#F472B6" />
        <circle cx="-3" cy="-9" r="1.8" fill="#FACC15" />
        <circle cx="5" cy="-8" r="1.8" fill="#60A5FA" />
        <circle cx="9" cy="-2" r="1.8" fill={G.eyeCream} />
        <circle cx="6" cy="7" r="1.8" fill="#F472B6" />
        <circle cx="-7" cy="6" r="1.8" fill="#60A5FA" />
      </g>
      {/* Left huge muscular flexed arm & clenched fist gripping across scepter */}
      <path
        d="M 46 86 C 28 96, 26 116, 44 124 L 82 128 C 90 124, 90 112, 80 110 L 54 108 Z"
        fill={G.eyeCream}
        stroke={G.edge}
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <line x1="72" y1="115" x2="84" y2="114" stroke={G.edge} strokeWidth="2.0" strokeLinecap="round" />
      <line x1="72" y1="120" x2="84" y2="119" stroke={G.edge} strokeWidth="2.0" strokeLinecap="round" />
      {/* Tattered right cloak drape carrying the iconic bold crimson-red circular emblem */}
      <path
        d="M 118 82 C 138 92, 146 118, 144 150 L 96 150 C 102 126, 108 106, 118 82 Z"
        fill={G.body}
        stroke={G.edge}
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <circle cx="122" cy="128" r="12.5" fill="#C83232" />
      <path d="M 124 113 Q 127 128, 123 143" fill="none" stroke={G.edge} strokeWidth="2.2" strokeLinecap="round" />
      {/* Intense confident king face: fierce large luminous angled eyes (\ /) + furrowed crease + smug smirk */}
      <g transform={`translate(81 65) scale(${eyeScale})`}>
        <path d="M -23 -7 C -15 -8, -6 -2, -5 5 C -12 9, -22 4, -23 -7 Z" fill="#CBD5E1" stroke={G.edge} strokeWidth="2.2" />
        <path d="M -20 -4.5 C -14 -5.2, -7.5 -1, -7 3.5 C -12 6, -19 2.5, -20 -4.5 Z" fill="#E2E8F0" />
        <path d="M -24 -8 L -4 2" fill="none" stroke={G.edge} strokeWidth="2.8" strokeLinecap="round" />
        <path d="M 23 -7 C 15 -8, 6 -2, 5 5 C 12 9, 22 4, 23 -7 Z" fill="#CBD5E1" stroke={G.edge} strokeWidth="2.2" />
        <path d="M 20 -4.5 C 14 -5.2, 7.5 -1, 7 3.5 C 12 6, 19 2.5, 20 -4.5 Z" fill="#E2E8F0" />
        <path d="M 24 -8 L 4 2" fill="none" stroke={G.edge} strokeWidth="2.8" strokeLinecap="round" />
        <line x1="0" y1="-5" x2="0" y2="2" stroke={G.edge} strokeWidth="2.0" strokeLinecap="round" />
        <path d="M -15 13 C -2 19, 11 16, 20 8" fill="none" stroke={G.edge} strokeWidth="2.8" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/**
 * 7. DEV HAYALET (Level 11): Compact rounded head atop huge hulking muscular arms & clenched fists,
 * glowing pale-white oval eyes, gentle sweet smile, pectoral shelf & ground rubble chunks.
 */
function GiantGhostSvg({ hitFlash }: { hitFlash: boolean }) {
  const eyeScale = hitFlash ? 1.08 : 1;
  return (
    <svg viewBox="0 0 176 184" className="w-full h-full block" overflow="visible">
      {/* Ground rubble stones beneath the hulking colossus */}
      <g fill={G.eyeLight} stroke={G.edge} strokeWidth="2.4" strokeLinejoin="round">
        <polygon points="22,166 36,154 52,164 46,172 24,172" />
        <polygon points="124,166 138,155 156,164 150,172 128,172" />
        <polygon points="58,162 66,158 72,166 60,168" />
        <polygon points="106,162 114,158 120,166 108,168" />
      </g>
      {/* Massive muscular colossus silhouette with hulking hanging arms & clenched fists */}
      <path
        d="M 88 16
           C 104 16, 114 26, 116 42
           C 138 48, 152 64, 156 88
           C 160 112, 160 132, 148 144
           C 138 152, 124 148, 122 134
           C 122 122, 126 104, 122 92
           C 122 114, 118 136, 114 148
           L 102 142 L 94 158 L 84 146 L 74 160 L 66 144 L 56 150
           C 52 136, 50 114, 50 92
           C 46 104, 50 122, 50 134
           C 48 148, 34 152, 24 144
           C 12 132, 12 112, 16 88
           C 20 64, 34 48, 56 42
           C 58 26, 72 16, 88 16 Z"
        fill={G.body}
        stroke={G.edge}
        strokeWidth="3.4"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {/* Broad muscular pectoral contour, shoulder/bicep creases & clenched fist knuckles */}
      <g fill="none" stroke={G.edge} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M 52 84 Q 70 96 88 92 Q 106 96 124 84" />
        <path d="M 48 68 C 52 84, 52 96, 48 106" />
        <path d="M 128 68 C 124 84, 124 96, 128 106" />
        <path d="M 24 92 C 32 88, 38 92, 42 100" />
        <path d="M 152 92 C 144 88, 138 92, 134 100" />
        <path d="M 28 136 C 34 134, 40 136, 42 142" />
        <path d="M 148 136 C 142 134, 136 136, 134 142" />
      </g>
      {/* Gentle glowing oval eyes, soft cheeks & sweet tiny smile */}
      <g transform={`translate(88 42) scale(${eyeScale})`}>
        <ellipse cx="-16" cy="8" rx="4.5" ry="2.2" fill={G.eyeCream} opacity="0.8" />
        <ellipse cx="16" cy="8" rx="4.5" ry="2.2" fill={G.eyeCream} opacity="0.8" />
        <ellipse cx="-10" cy="-2" rx="6.2" ry="8.0" fill={G.eyeCream} opacity="0.35" />
        <ellipse cx="-10" cy="-2" rx="4.4" ry="6.2" fill="#FFFDF5" />
        <ellipse cx="10" cy="-2" rx="6.2" ry="8.0" fill={G.eyeCream} opacity="0.35" />
        <ellipse cx="10" cy="-2" rx="4.4" ry="6.2" fill="#FFFDF5" />
        <path d="M -6 8 Q 0 13 6 8" fill="none" stroke={G.edge} strokeWidth="2.4" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/**
 * 8. KORKUNÇ HAYALET (Level 12): Hunched predator with curled left head-wisp, gnarled 3-claw hands,
 * deep dark sockets with glowing eyes & wide maniacal grin packed with upper + lower fangs.
 */
function ScaryGhostSvg({ hitFlash }: { hitFlash: boolean }) {
  const eyeScale = hitFlash ? 1.1 : 1;
  return (
    <svg viewBox="0 0 168 176" className="w-full h-full block" overflow="visible">
      {/* Right gnarled 3-finger spooky claw hand reaching out */}
      <path
        d="M 116 96 C 132 92, 146 96, 152 110 L 142 108 L 146 120 L 135 112 L 134 122 L 122 108 Z"
        fill={G.body}
        stroke={G.edge}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      {/* Hunched spooky silhouette with curled pointed left head-wisp */}
      <path
        d="M 88 18
           C 116 18, 130 38, 128 72
           C 126 106, 118 134, 102 152
           L 86 142 L 72 158 L 58 144 L 30 150
           C 44 134, 48 112, 48 84
           C 48 64, 52 46, 56 38
           C 46 38, 38 42, 34 38
           C 44 26, 66 18, 88 18 Z"
        fill={G.body}
        stroke={G.edge}
        strokeWidth="3.4"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {/* Left gnarled foreground claw hand */}
      <path
        d="M 52 96 C 68 90, 84 94, 92 108 L 80 106 L 84 120 L 72 110 L 68 122 L 56 108"
        fill={G.body}
        stroke={G.edge}
        strokeWidth="3.2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {/* Deep dark angry sockets with luminous glowing eyes + huge dual-row fanged grin */}
      <g transform={`translate(90 62) scale(${eyeScale})`}>
        <ellipse cx="-18" cy="-8" rx="12" ry="12.5" fill={G.edge} />
        <ellipse cx="-18" cy="-8" rx="6.5" ry="7.2" fill={G.eyeCream} opacity="0.35" />
        <ellipse cx="-18" cy="-8" rx="4.2" ry="5.2" fill="#FFFDF5" />

        <ellipse cx="16" cy="-8" rx="11.5" ry="12" fill={G.edge} />
        <ellipse cx="16" cy="-8" rx="6.2" ry="7.0" fill={G.eyeCream} opacity="0.35" />
        <ellipse cx="16" cy="-8" rx="4.0" ry="5.0" fill="#FFFDF5" />

        <path d="M -32 -18 Q -18 -22 -4 -8" fill="none" stroke={G.edge} strokeWidth="3.8" strokeLinecap="round" />
        <path d="M 30 -18 Q 16 -22 3 -8" fill="none" stroke={G.edge} strokeWidth="3.8" strokeLinecap="round" />

        {/* Wide maniacal upward-curving fanged grin */}
        <path d="M -30 8 Q 0 22 30 6 Q 22 38 0 36 Q -22 38 -30 8 Z" fill={G.edge} />
        {/* Upper fangs */}
        <polygon points="-24,11 -18,22 -12,14" fill="#FFFDF5" />
        <polygon points="-10,15 -4,25 2,16" fill="#FFFDF5" />
        <polygon points="4,16 10,25 16,14" fill="#FFFDF5" />
        <polygon points="18,12 23,21 27,9" fill="#FFFDF5" />
        {/* Lower fangs */}
        <polygon points="-18,31 -13,22 -8,33" fill="#FFFDF5" />
        <polygon points="-4,34 1,24 6,34" fill="#FFFDF5" />
        <polygon points="10,33 15,23 20,30" fill="#FFFDF5" />
      </g>
    </svg>
  );
}

/**
 * 9. BİLGİN HAYALET (Level 13): Mortarboard cap + hanging right tassel, crisp large glossy round glasses,
 * gesturing right hand & angled antique brown leather hardcover open book held on the left.
 */
function ScholarGhostSvg({ hitFlash }: { hitFlash: boolean }) {
  const eyeScale = hitFlash ? 1.08 : 1;
  return (
    <svg viewBox="0 0 172 180" className="w-full h-full block" overflow="visible">
      {/* Smooth studious ghost cloak */}
      <path
        d="M 96 34
           C 122 34, 134 54, 136 86
           C 138 112, 146 132, 156 142
           C 142 152, 128 152, 118 144
           C 110 156, 94 158, 84 148
           C 72 158, 56 156, 48 144
           C 50 124, 54 102, 56 78
           C 58 50, 72 34, 96 34 Z"
        fill={G.body}
        stroke={G.edge}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      {/* Mortarboard skullcap dome + wide diamond cap + right hanging tassel */}
      <path d="M 74 36 C 78 24, 114 24, 118 36 Z" fill={G.body} stroke={G.edge} strokeWidth="3.0" strokeLinejoin="round" />
      <polygon points="96,10 144,24 96,36 48,24" fill={G.edge} stroke={G.edge} strokeWidth="2.8" strokeLinejoin="round" />
      <polyline points="54,24 96,13 138,24" fill="none" stroke={G.eyeLight} strokeWidth="1.6" />
      <line x1="138" y1="26" x2="140" y2="54" stroke={G.edge} strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="140" cy="56" r="4.0" fill="#EAB308" stroke={G.edge} strokeWidth="1.8" />
      {/* Large glossy round spectacles, blush cheeks & calm gentle smile */}
      <g transform={`translate(94 68) scale(${eyeScale})`}>
        <ellipse cx="-24" cy="14" rx="5.2" ry="2.6" fill={G.eyeCream} opacity="0.85" />
        <ellipse cx="22" cy="14" rx="5.2" ry="2.6" fill={G.eyeCream} opacity="0.85" />
        <circle cx="-15" cy="0" r="12.5" fill="#F1F5F9" stroke={G.edge} strokeWidth="3.2" />
        <circle cx="15" cy="0" r="12.5" fill="#F1F5F9" stroke={G.edge} strokeWidth="3.2" />
        <ellipse cx="-19" cy="-4" rx="4.2" ry="2.2" transform="rotate(-32 -19 -4)" fill="#FFFFFF" />
        <ellipse cx="11" cy="-4" rx="4.2" ry="2.2" transform="rotate(-32 11 -4)" fill="#FFFFFF" />
        <path d="M -2.5 0 Q 0 -3 2.5 0" fill="none" stroke={G.edge} strokeWidth="3.0" />
        <line x1="27.5" y1="-2" x2="38" y2="-6" stroke={G.edge} strokeWidth="2.6" strokeLinecap="round" />
        <path d="M -6 14 Q 0 19 6 14" fill="none" stroke={G.edge} strokeWidth="2.4" strokeLinecap="round" />
      </g>
      {/* Cute gesturing right hand across chest */}
      <path
        d="M 134 94 C 118 92, 100 94, 96 102 C 94 108, 108 110, 128 114"
        fill={G.body}
        stroke={G.edge}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Angled antique brown leather open book held on the left */}
      <g>
        <polygon points="48,96 86,88 96,132 58,142" fill="#855E42" stroke={G.edge} strokeWidth="3.0" strokeLinejoin="round" />
        <polygon points="48,96 16,86 28,128 58,142" fill="#6B4932" stroke={G.edge} strokeWidth="3.0" strokeLinejoin="round" />
        <path d="M 48 96 Q 32 82 18 82 L 16 86 L 48 96 Q 66 80 82 82 L 86 88 Z" fill={G.eyeCream} stroke={G.edge} strokeWidth="2.6" strokeLinejoin="round" />
        <line x1="50" y1="100" x2="58" y2="136" stroke="#D4A574" strokeWidth="2.4" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/**
 * 10. ATEŞLİ HAYALET (Level 14): Full flickering flame aura around head & shoulders, flared stubby arms,
 * fierce angled orange-yellow half-moon eyes & clenched white-toothed angry grimace.
 */
function FieryGhostSvg({ hitFlash }: { hitFlash: boolean }) {
  const eyeScale = hitFlash ? 1.1 : 1;
  return (
    <svg viewBox="0 0 168 178" className="w-full h-full block" overflow="visible">
      {/* Enveloping fiery flame aura wrapping crown and upper flanks */}
      <path
        d="M 28 114 C 14 96, 18 72, 34 74 C 24 52, 38 30, 54 44 C 50 20, 68 8, 82 28 C 94 10, 114 20, 112 44 C 130 34, 144 52, 134 74 C 150 72, 152 98, 138 114 Z"
        fill="#F97316"
      />
      <path
        d="M 38 110 C 26 92, 32 76, 44 76 C 38 56, 52 38, 64 48 C 64 28, 80 18, 88 36 C 98 22, 112 34, 108 52 C 122 44, 132 62, 124 78 C 136 80, 136 98, 126 110 Z"
        fill="#FB923C"
      />
      <path
        d="M 54 96 C 50 64, 68 38, 84 46 C 98 34, 114 54, 112 96 Z"
        fill="#FEF08A"
      />
      {/* Agile body + flared stubby determined arms */}
      <path
        d="M 84 38
           C 108 38, 120 56, 122 80
           C 136 84, 148 94, 144 108
           C 138 114, 126 106, 120 100
           C 118 124, 104 146, 82 158
           L 78 144 L 58 156 L 60 140 L 34 148
           C 46 132, 52 116, 50 100
           C 40 102, 30 112, 22 108
           C 16 96, 28 82, 46 80
           C 48 56, 60 38, 84 38 Z"
        fill={G.body}
        stroke={G.edge}
        strokeWidth="3.4"
        strokeLinejoin="round"
      />
      {/* Fierce angry orange-yellow half-moon eyes + clenched white-toothed gritting frown */}
      <g transform={`translate(84 74) scale(${eyeScale})`}>
        <path d="M -28 -8 L -4 2 Q -10 14 -22 12 Q -30 8 -28 -8 Z" fill="#F97316" stroke={G.edge} strokeWidth="2.8" strokeLinejoin="round" />
        <ellipse cx="-16" cy="4" rx="5.5" ry="3.8" fill="#FDE047" />
        <path d="M 28 -8 L 4 2 Q 10 14 22 12 Q 30 8 28 -8 Z" fill="#F97316" stroke={G.edge} strokeWidth="2.8" strokeLinejoin="round" />
        <ellipse cx="16" cy="4" rx="5.5" ry="3.8" fill="#FDE047" />
        <path d="M -32 -12 L -3 2" stroke={G.edge} strokeWidth="3.8" strokeLinecap="round" />
        <path d="M 32 -12 L 3 2" stroke={G.edge} strokeWidth="3.8" strokeLinecap="round" />

        {/* Clenched white-toothed downward angry grimace */}
        <path d="M -18 26 Q 0 12 18 26 Q 12 34 0 28 Q -12 34 -18 26 Z" fill="#FFFDF5" stroke={G.edge} strokeWidth="2.8" strokeLinejoin="round" />
        <line x1="-6" y1="20" x2="-6" y2="28" stroke={G.edge} strokeWidth="1.8" />
        <line x1="0" y1="19" x2="0" y2="27" stroke={G.edge} strokeWidth="1.8" />
        <line x1="6" y1="20" x2="6" y2="28" stroke={G.edge} strokeWidth="1.8" />
      </g>
    </svg>
  );
}

/**
 * 11. ŞAKACI HAYALET (Level 15): Mischievous arched squinting eyes with glancing pupils, raised brows,
 * wide open laughing dark mouth with plump coral-pink sticking-out tongue & bent playful paw hands.
 */
function PranksterGhostSvg({ hitFlash }: { hitFlash: boolean }) {
  const eyeScale = hitFlash ? 1.1 : 1;
  return (
    <svg viewBox="0 0 160 172" className="w-full h-full block" overflow="visible">
      <path
        d="M 80 18
           C 108 18, 122 38, 122 70
           C 124 102, 126 128, 118 148
           C 108 158, 96 154, 88 144
           C 80 158, 66 158, 58 144
           C 48 154, 34 152, 28 140
           C 38 124, 42 100, 42 70
           C 42 38, 54 18, 80 18 Z"
        fill={G.body}
        stroke={G.edge}
        strokeWidth="3.4"
        strokeLinejoin="round"
      />
      {/* Bent playful curled-paw hands at chest level */}
      <path
        d="M 42 94 C 24 84, 14 96, 16 108 C 22 110, 26 104, 28 112 C 34 112, 38 106, 44 106"
        fill={G.body}
        stroke={G.edge}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 122 94 C 106 84, 94 94, 96 108 C 102 110, 106 104, 108 112 C 114 112, 118 106, 124 106"
        fill={G.body}
        stroke={G.edge}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Cheeky arched squinting eyes with dark pupils, raised brows, cheeks & sticking-out tongue */}
      <g transform={`translate(80 62) scale(${eyeScale})`}>
        <ellipse cx="-24" cy="12" rx="5.5" ry="2.8" fill={G.eyeCream} opacity="0.85" />
        <ellipse cx="24" cy="12" rx="5.5" ry="2.8" fill={G.eyeCream} opacity="0.85" />

        {/* Raised cheeky eyebrows */}
        <path d="M -25 -14 Q -17 -20 -10 -14" fill="none" stroke={G.edge} strokeWidth="2.8" strokeLinecap="round" />
        <path d="M 10 -14 Q 17 -20 25 -14" fill="none" stroke={G.edge} strokeWidth="2.8" strokeLinecap="round" />

        {/* Arched squinting eyes with playful pupils */}
        <path d="M -28 2 Q -17 -12 -6 2 Q -17 -1 -28 2 Z" fill="#FFFDF5" stroke={G.edge} strokeWidth="2.6" strokeLinejoin="round" />
        <circle cx="-15" cy="-1" r="4.0" fill={G.edge} />
        <path d="M 6 2 Q 17 -12 28 2 Q 17 -1 6 2 Z" fill="#FFFDF5" stroke={G.edge} strokeWidth="2.6" strokeLinejoin="round" />
        <circle cx="15" cy="-1" r="4.0" fill={G.edge} />

        {/* Big open laughing mouth + plump pink sticking-out tongue */}
        <path d="M -22 10 Q 0 16 22 10 Q 16 34 0 32 Q -16 34 -22 10 Z" fill={G.edge} />
        <path d="M -11 18 C -15 38, -4 46, 2 44 C 10 42, 14 32, 10 18 Q 0 15 -11 18 Z" fill="#EB7A7A" stroke={G.edge} strokeWidth="2.6" strokeLinejoin="round" />
        <line x1="0" y1="20" x2="1" y2="34" stroke={G.edge} strokeWidth="2.0" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/**
 * 12. ZENGİN HAYALET (Level 16): Tilted golden 3-point crown, joyful glowing white oval eyes,
 * cute arms clutching beaded golden chains + central medallion, tied '$' money sack & 4-point sparkles.
 */
function WealthyGhostSvg({ hitFlash }: { hitFlash: boolean }) {
  const eyeScale = hitFlash ? 1.08 : 1;
  return (
    <svg viewBox="0 0 176 184" className="w-full h-full block" overflow="visible">
      {/* Gleaming 4-point golden/cream star sparkles */}
      <g fill="#FEF08A">
        <path d="M 22 50 L 25 58 L 33 61 L 25 64 L 22 72 L 19 64 L 11 61 L 19 58 Z" />
        <path d="M 148 28 L 152 38 L 162 42 L 152 46 L 148 56 L 144 46 L 134 42 L 144 38 Z" />
        <path d="M 16 124 L 18 130 L 24 132 L 18 134 L 16 140 L 14 134 L 8 132 L 14 130 Z" />
      </g>
      {/* Floating '$' sign on right */}
      <text x="148" y="96" fill={G.eyeLight} stroke={G.edge} strokeWidth="1.2" fontSize="24" fontWeight="900" fontFamily="ui-sans-serif, system-ui, sans-serif">
        $
      </text>
      {/* Plump tied golden-tan money sack beside right hip */}
      <g>
        <path d="M 134 114 L 128 104 L 142 108 L 156 104 L 150 114 Z" fill="#E8C56B" stroke={G.edge} strokeWidth="2.6" strokeLinejoin="round" />
        <ellipse cx="144" cy="134" rx="18" ry="20" fill="#E8C56B" stroke={G.edge} strokeWidth="3.0" />
        <ellipse cx="142" cy="115" rx="9" ry="3.5" fill="#D97706" stroke={G.edge} strokeWidth="2.2" />
        <text x="144" y="140" textAnchor="middle" fill={G.edge} fontSize="18" fontWeight="900" fontFamily="ui-sans-serif, system-ui, sans-serif">
          $
        </text>
      </g>
      {/* Tilted golden 3-point crown perched slightly right */}
      <g transform="rotate(14 98 34)">
        <polygon
          points="74,42 70,18 88,30 100,12 112,30 130,18 126,42"
          fill="#FACC15"
          stroke={G.edge}
          strokeWidth="3.0"
          strokeLinejoin="round"
        />
        <circle cx="70" cy="16" r="3.8" fill="#FEF08A" stroke={G.edge} strokeWidth="1.8" />
        <circle cx="100" cy="10" r="4.2" fill="#FEF08A" stroke={G.edge} strokeWidth="1.8" />
        <circle cx="130" cy="16" r="3.8" fill="#FEF08A" stroke={G.edge} strokeWidth="1.8" />
      </g>
      {/* Smooth happy ghost body */}
      <path
        d="M 80 34
           C 108 34, 124 54, 126 86
           C 128 114, 134 134, 146 146
           C 132 156, 118 156, 108 148
           C 98 160, 82 162, 72 150
           C 60 162, 44 158, 36 144
           C 40 124, 42 102, 42 84
           C 42 54, 56 34, 80 34 Z"
        fill={G.body}
        stroke={G.edge}
        strokeWidth="3.4"
        strokeLinejoin="round"
      />
      {/* Cute stubby raised hands clutching beaded golden chains */}
      <path d="M 42 94 C 54 90, 68 96, 70 106 C 68 114, 52 118, 40 112" fill={G.body} stroke={G.edge} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 122 94 C 110 90, 96 96, 94 106 C 96 114, 112 118, 124 112" fill={G.body} stroke={G.edge} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      {/* Beaded golden chains draped over neck & looping over both hands */}
      <g fill="#FACC15" stroke={G.edge} strokeWidth="2.0">
        {[
          [40, 92], [48, 96], [56, 100], [64, 103], [72, 105],
          [92, 105], [100, 103], [108, 100], [116, 96], [124, 92],
          [42, 108], [40, 117], [46, 124], [55, 124], [62, 118],
          [102, 118], [109, 124], [118, 124], [124, 117], [122, 108],
        ].map(([cx, cy], idx) => (
          <circle key={idx} cx={cx} cy={cy} r="4.2" />
        ))}
        <circle cx="82" cy="106" r="7.5" fill="#FEF08A" strokeWidth="2.4" />
        <circle cx="82" cy="106" r="3.6" fill="#EAB308" stroke="none" />
      </g>
      {/* Joyful glowing white oval eyes, soft blush cheeks & sweet gentle smile */}
      <g transform={`translate(82 68) scale(${eyeScale})`}>
        <ellipse cx="-22" cy="10" rx="5.2" ry="2.6" fill={G.eyeCream} opacity="0.85" />
        <ellipse cx="22" cy="10" rx="5.2" ry="2.6" fill={G.eyeCream} opacity="0.85" />
        <ellipse cx="-14" cy="-2" rx="7.6" ry="10.2" fill="#FEF08A" opacity="0.34" />
        <ellipse cx="-14" cy="-2" rx="5.4" ry="8.0" fill="#FFFDF5" />
        <ellipse cx="14" cy="-2" rx="7.6" ry="10.2" fill="#FEF08A" opacity="0.34" />
        <ellipse cx="14" cy="-2" rx="5.4" ry="8.0" fill="#FFFDF5" />
        <path d="M -8 10 Q 0 17 8 10" fill="none" stroke={G.edge} strokeWidth="2.6" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/**
 * Reusable Swamp Ghost character component rendering all 12 distinctive living-swamp characters.
 */
export const SwampGhostSprite = React.memo(function SwampGhostSprite({
  kind = 'normal',
  hitFlash = false,
  className = '',
  ariaLabel,
}: SwampGhostSpriteProps) {
  const referenceSpec = getReferenceGhostSpriteSpec(kind);
  const resolvedUrl = referenceSpec ? getGhostSpriteUrl(kind) ?? referenceSpec.url : null;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedUrl]);

  return (
    <div
      className={`relative select-none pointer-events-none ${className}`}
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
    >
      {resolvedUrl && !imgFailed ? (
        <img
          src={resolvedUrl}
          alt={ariaLabel ?? ''}
          draggable={false}
          onError={() => setImgFailed(true)}
          className={`w-full h-full object-contain block select-none pointer-events-none ${
            hitFlash ? 'scale-105 transition-transform duration-100' : ''
          }`}
        />
      ) : kind === 'small' ? (
        <SmallGhostSvg hitFlash={hitFlash} />
      ) : kind === 'tall' ? (
        <TallGhostSvg hitFlash={hitFlash} />
      ) : kind === 'fat' ? (
        <FatGhostSvg hitFlash={hitFlash} />
      ) : kind === 'approacher' ? (
        <ApproacherGhostSvg hitFlash={hitFlash} />
      ) : kind === 'rare' ? (
        <RareGhostSvg hitFlash={hitFlash} />
      ) : kind === 'giant' ? (
        <GiantGhostSvg hitFlash={hitFlash} />
      ) : kind === 'scary' ? (
        <ScaryGhostSvg hitFlash={hitFlash} />
      ) : kind === 'scholar' ? (
        <ScholarGhostSvg hitFlash={hitFlash} />
      ) : kind === 'fiery' ? (
        <FieryGhostSvg hitFlash={hitFlash} />
      ) : kind === 'prankster' ? (
        <PranksterGhostSvg hitFlash={hitFlash} />
      ) : kind === 'wealthy' ? (
        <WealthyGhostSvg hitFlash={hitFlash} />
      ) : (
        <NormalGhostSvg hitFlash={hitFlash} />
      )}
    </div>
  );
});
