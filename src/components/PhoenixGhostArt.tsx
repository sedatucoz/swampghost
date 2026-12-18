import React from 'react';

export interface PhoenixGhostArtProps {
  className?: string;
  /** True when player toggled the helper OFF (dimmed sleeping look) */
  dimmed?: boolean;
  /** True briefly when Phoenix executes a 3-second real auto-attack */
  attacking?: boolean;
}

/**
 * Custom animated Legendary Phoenix Ghost character matching the user's reference artwork:
 * - Warm golden-orange cute ghost silhouette
 * - Luminous spread phoenix wings with layered fire feathers
 * - Ornate golden flame crown with crimson ruby jewel on head
 * - Golden chain necklace with glowing chest ruby amulet
 * - Flowing flame tail feathers and floating ember sparks
 * Transparent background so it sits naturally over the swamp dock & cards.
 */
export function PhoenixGhostArt({
  className = 'w-14 h-14',
  dimmed = false,
  attacking = false,
}: PhoenixGhostArtProps) {
  return (
    <svg
      width="56"
      height="56"
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} shrink-0 select-none transition-all duration-200 ${
        dimmed ? 'opacity-45 grayscale-[0.55]' : 'opacity-100'
      } ${attacking ? 'scale-110' : ''}`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="phoenixGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFE082" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#FF8A1E" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FF5500" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="phoenixBodyGrad" x1="60" y1="30" x2="60" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE27A" />
          <stop offset="45%" stopColor="#FFA938" />
          <stop offset="100%" stopColor="#F26419" />
        </linearGradient>
        <linearGradient id="phoenixWingGrad" x1="12" y1="24" x2="54" y2="78" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF099" />
          <stop offset="42%" stopColor="#FF9E2C" />
          <stop offset="100%" stopColor="#E64B17" />
        </linearGradient>
        <linearGradient id="phoenixWingRightGrad" x1="108" y1="24" x2="66" y2="78" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF099" />
          <stop offset="42%" stopColor="#FF9E2C" />
          <stop offset="100%" stopColor="#E64B17" />
        </linearGradient>
        <linearGradient id="phoenixFlameGrad" x1="60" y1="10" x2="60" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF6B8" />
          <stop offset="55%" stopColor="#FF9F1C" />
          <stop offset="100%" stopColor="#E63917" />
        </linearGradient>
        <linearGradient id="phoenixTailGrad" x1="60" y1="84" x2="60" y2="115" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF6B1A" />
          <stop offset="55%" stopColor="#FFB627" />
          <stop offset="100%" stopColor="#FFF2A6" />
        </linearGradient>
        <radialGradient id="phoenixRubyGrad" cx="42%" cy="35%" r="60%">
          <stop offset="0%" stopColor="#FFD1D1" />
          <stop offset="45%" stopColor="#FF3B30" />
          <stop offset="100%" stopColor="#991B1B" />
        </radialGradient>
      </defs>

      {/* Radiant fiery aura */}
      {!dimmed && (
        <circle
          cx="60"
          cy="60"
          r={attacking ? '56' : '50'}
          fill="url(#phoenixGlow)"
          className="animate-pulse"
        />
      )}

      {/* Flowing Phoenix Flame Tail Feathers */}
      <g>
        <path
          d="M54 84 C47 96, 36 104, 29 109 C42 108, 51 102, 57 93 Z"
          fill="url(#phoenixTailGrad)"
          stroke="#9A3412"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path
          d="M66 84 C73 96, 84 103, 91 108 C79 108, 69 102, 63 93 Z"
          fill="url(#phoenixTailGrad)"
          stroke="#9A3412"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path
          d="M60 85 C56 97, 57 108, 61 115 C66 106, 68 97, 63 85 Z"
          fill="#FF9F1C"
          stroke="#9A3412"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </g>

      {/* Left Spread Phoenix Wing */}
      <g>
        <path
          d="M44 58 C28 52, 16 36, 11 22 C21 29, 30 33, 39 39 C26 37, 17 33, 10 31 C19 42, 27 47, 37 51 C26 50, 19 49, 13 48 C22 57, 31 61, 41 64 C32 65, 25 65, 20 65 C28 71, 37 72, 46 69 Z"
          fill="url(#phoenixWingGrad)"
          stroke="#8C2D12"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path
          d="M39 46 C29 41, 22 34, 16 26"
          stroke="#FFF5B8"
          strokeWidth="1.5"
          strokeLinecap="round"
          opacity="0.85"
        />
        <path
          d="M41 57 C31 54, 24 51, 18 47"
          stroke="#FFE082"
          strokeWidth="1.3"
          strokeLinecap="round"
          opacity="0.8"
        />
      </g>

      {/* Right Spread Phoenix Wing */}
      <g>
        <path
          d="M76 58 C92 52, 104 36, 109 22 C99 29, 90 33, 81 39 C94 37, 103 33, 110 31 C101 42, 93 47, 83 51 C94 50, 101 49, 107 48 C98 57, 89 61, 79 64 C88 65, 95 65, 100 65 C92 71, 83 72, 74 69 Z"
          fill="url(#phoenixWingRightGrad)"
          stroke="#8C2D12"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path
          d="M81 46 C91 41, 98 34, 104 26"
          stroke="#FFF5B8"
          strokeWidth="1.5"
          strokeLinecap="round"
          opacity="0.85"
        />
        <path
          d="M79 57 C89 54, 96 51, 102 47"
          stroke="#FFE082"
          strokeWidth="1.3"
          strokeLinecap="round"
          opacity="0.8"
        />
      </g>

      {/* Flame Plume Behind Crown */}
      <path
        d="M52 34 C49 23, 55 15, 60 8 C64 15, 67 19, 66 25 C71 21, 74 16, 75 13 C77 21, 74 30, 68 35 Z"
        fill="url(#phoenixFlameGrad)"
        stroke="#A13612"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M57 31 C56 24, 59 19, 61 15 C64 20, 65 25, 63 31 Z"
        fill="#FFF7C2"
        opacity="0.9"
      />

      {/* Cute Golden-Orange Ghost Body + Raised Little Arms */}
      <path
        d="M60 31 C72 31, 79 40, 80 54 C84 52, 88 53, 89 56 C90 60, 85 64, 79 64 C79 74, 82 82, 83 87 C77 88, 72 86, 68 90 C64 93, 57 93, 52 89 C48 86, 42 88, 37 86 C39 80, 41 72, 41 64 C35 64, 30 60, 31 56 C32 53, 36 52, 40 54 C41 40, 48 31, 60 31 Z"
        fill="url(#phoenixBodyGrad)"
        stroke="#7C2D12"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />

      {/* Soft Warm Top Highlight */}
      <ellipse cx="56" cy="41" rx="11" ry="6" fill="#FFF4BD" opacity="0.48" />

      {/* Golden Flame Tiara Crown + Ruby Gem */}
      <path
        d="M47 36 L52 29 L56 33 L60 25 L64 33 L68 29 L73 36 C68 38.5, 52 38.5, 47 36 Z"
        fill="#FACC15"
        stroke="#7C2D12"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M60 28.5 L62.6 32.5 L60 36 L57.4 32.5 Z"
        fill="url(#phoenixRubyGrad)"
        stroke="#7C2D12"
        strokeWidth="0.9"
      />

      {/* Cute Expressive Eyes & Happy Smile */}
      <ellipse cx="52.5" cy="51.5" rx="3.4" ry="4.4" fill="#2A1208" />
      <circle cx="51.3" cy="50" r="1.35" fill="#FFFFFF" />
      <circle cx="53.6" cy="53" r="0.65" fill="#FFE8A3" />

      <ellipse cx="67.5" cy="51.5" rx="3.4" ry="4.4" fill="#2A1208" />
      <circle cx="66.3" cy="50" r="1.35" fill="#FFFFFF" />
      <circle cx="68.6" cy="53" r="0.65" fill="#FFE8A3" />

      {/* Rosy Cheeks */}
      <ellipse cx="46.5" cy="56" rx="2.6" ry="1.4" fill="#FF6B35" opacity="0.48" />
      <ellipse cx="73.5" cy="56" rx="2.6" ry="1.4" fill="#FF6B35" opacity="0.48" />

      {/* Cute Open Smile */}
      <path
        d="M57 56.5 Q60 62.5 63 56.5 Z"
        fill="#4A170A"
        stroke="#4A170A"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M58.4 58.6 Q60 60.4 61.6 58.6" stroke="#FF8552" strokeWidth="1" strokeLinecap="round" />

      {/* Golden Chain Necklace & Radiant Chest Ruby Amulet */}
      <path
        d="M44 63 Q60 73 76 63"
        stroke="#FDE047"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeDasharray="2.5 2"
      />
      <circle cx="60" cy="73.5" r="7.2" fill="#FACC15" stroke="#854D0E" strokeWidth="1.4" />
      <circle cx="60" cy="73.5" r="4.6" fill="url(#phoenixRubyGrad)" stroke="#FEF08A" strokeWidth="1" />
      <circle cx="58.6" cy="72" r="1.4" fill="#FFF5F5" opacity="0.9" />

      {/* Floating Fire Spark Embers */}
      {!dimmed && (
        <g>
          <circle cx="24" cy="78" r="2.2" fill="#FFD166" />
          <circle cx="96" cy="78" r="2" fill="#FF9E2C" />
          <circle cx="34" cy="24" r="1.7" fill="#FFF099" />
          <circle cx="88" cy="22" r="1.9" fill="#FFD166" />
          <circle cx="19" cy="54" r="1.4" fill="#FFF7C2" />
          <circle cx="101" cy="54" r="1.4" fill="#FFF7C2" />
        </g>
      )}
    </svg>
  );
}
