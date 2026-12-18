import React from 'react';
import {
  HELPER_DISPLAY_NAMES,
  HELPER_SPRITE_PATHS,
  isHelperId,
} from '../game/helperCompanion';

interface ShopItemArtProps {
  itemId: string;
  dimmed?: boolean;
  className?: string;
}

const INK = '#26180E';

/** Reusable cartoon gold coin icon matching the Hayalet Dükkânı reference */
export function ShopGoldCoinIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      className={className}
      fill="none"
      aria-hidden="true"
    >
      <circle cx="14" cy="14" r="12" fill="#F6C844" stroke={INK} strokeWidth="2.4" />
      <circle cx="14" cy="14" r="8.2" fill="#FDE47B" stroke="#C5881E" strokeWidth="1.6" />
      <path
        d="M11.4 9.5C13.2 8.1 16.2 8.2 17.8 9.8"
        stroke="#FFF8D2"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="14" cy="14" r="2.2" fill="#E39B24" />
    </svg>
  );
}

function renderHelperArt(itemId: string) {
  if (!isHelperId(itemId)) return null;
  return (
    <img
      src={HELPER_SPRITE_PATHS[itemId]}
      alt={HELPER_DISPLAY_NAMES[itemId]}
      draggable={false}
      decoding="async"
      className="w-full h-full object-contain select-none drop-shadow-[0_4px_4px_rgba(38,24,14,0.28)]"
    />
  );
}

/** 5 hand-drawn cartoon Swamp Ghost ability icons (matching #26180E ink & wood/swamp palette) */
function renderAbilityArt(itemId: string) {
  switch (itemId) {
    // 1. Sihirli Fener — glowing frost-cyan swamp lantern on wooden handle
    case 'ability_magic_lantern':
      return (
        <svg viewBox="0 0 96 96" className="w-full h-full overflow-visible" fill="none" aria-hidden="true">
          <ellipse cx="48" cy="84" rx="26" ry="5.5" fill={INK} opacity="0.22" />
          {/* Soft frost aura */}
          <circle cx="48" cy="52" r="28" fill="#67E8F9" opacity="0.24" />
          {/* Top carrying ring */}
          <path d="M38 20 C38 11, 58 11, 58 20" stroke="#7A5635" strokeWidth="4.2" strokeLinecap="round" />
          <path d="M38 20 C38 11, 58 11, 58 20" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
          {/* Lantern peaked roof */}
          <path
            d="M27 33 L48 18 L69 33 Z"
            fill="#6E4B2B"
            stroke={INK}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <rect x="29" y="32" width="38" height="6" rx="3" fill="#9B6E43" stroke={INK} strokeWidth="2.6" />
          {/* Glowing frost glass chamber */}
          <path
            d="M33 38 L63 38 L60 72 L36 72 Z"
            fill="#A5F3FC"
            stroke={INK}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path d="M38 42 L58 42 L56 67 L40 67 Z" fill="#ECFEFF" opacity="0.72" />
          {/* Inner crystal flame / snowflake core */}
          <path
            d="M48 44 L51 51 L58 54 L51 57 L48 64 L45 57 L38 54 L45 51 Z"
            fill="#38BDF8"
            stroke="#0369A1"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Metal side ribs */}
          <path d="M40 38 L41 72 M56 38 L55 72" stroke={INK} strokeWidth="2" opacity="0.55" />
          {/* Wooden base */}
          <rect x="28" y="71" width="40" height="9" rx="4" fill="#8B5E36" stroke={INK} strokeWidth="3" />
          {/* Tiny frost sparkles */}
          <circle cx="22" cy="46" r="2.8" fill="#BAE6FD" stroke={INK} strokeWidth="1.2" />
          <circle cx="75" cy="42" r="2.4" fill="#E0F2FE" stroke={INK} strokeWidth="1.2" />
        </svg>
      );

    // 2. Zaman Kum Saati — carved wood & brass hourglass with glowing turquoise sand
    case 'ability_hourglass':
      return (
        <svg viewBox="0 0 96 96" className="w-full h-full overflow-visible" fill="none" aria-hidden="true">
          <ellipse cx="48" cy="84" rx="26" ry="5.5" fill={INK} opacity="0.22" />
          <circle cx="48" cy="48" r="28" fill="#5EEAD4" opacity="0.2" />
          {/* Glass bulbs */}
          <path
            d="M30 22 C30 39, 43 44, 45 48 C43 52, 30 57, 30 74 L66 74 C66 57, 53 52, 51 48 C53 44, 66 39, 66 22 Z"
            fill="#E0F7F4"
            stroke={INK}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {/* Top sand pool */}
          <path d="M35 30 C37 38, 44 42, 48 45 C52 42, 59 38, 61 30 Z" fill="#2DD4BF" />
          {/* Falling sand stream */}
          <path d="M48 46 L48 64" stroke="#14B8A6" strokeWidth="3.2" strokeLinecap="round" strokeDasharray="3 3" />
          {/* Bottom sand mound */}
          <path d="M34 72 C37 64, 43 61, 48 61 C53 61, 59 64, 62 72 Z" fill="#F6C844" stroke="#B47A14" strokeWidth="1.5" />
          {/* Glass highlight */}
          <path d="M35 27 C36 33, 39 38, 43 41" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" opacity="0.9" />
          {/* Side brass pillars */}
          <rect x="25" y="21" width="5" height="54" rx="2" fill="#C99A4E" stroke={INK} strokeWidth="2.2" />
          <rect x="66" y="21" width="5" height="54" rx="2" fill="#C99A4E" stroke={INK} strokeWidth="2.2" />
          {/* Top & bottom carved wooden caps */}
          <rect x="21" y="14" width="54" height="9" rx="4" fill="#8B5E36" stroke={INK} strokeWidth="3" />
          <rect x="21" y="73" width="54" height="9" rx="4" fill="#8B5E36" stroke={INK} strokeWidth="3" />
        </svg>
      );

    // 3. Sihirli Ağ — charming wooden handle ghost-catching net with lavender-blue shimmer mesh
    case 'ability_magic_net':
      return (
        <svg viewBox="0 0 96 96" className="w-full h-full overflow-visible" fill="none" aria-hidden="true">
          <ellipse cx="48" cy="84" rx="26" ry="5.5" fill={INK} opacity="0.22" />
          {/* Wooden handle */}
          <path
            d="M22 77 L46 53"
            stroke="#8B5E36"
            strokeWidth="8.5"
            strokeLinecap="round"
          />
          <path
            d="M22 77 L46 53"
            stroke={INK}
            strokeWidth="12"
            strokeLinecap="round"
            opacity="0.95"
          />
          <path
            d="M22 77 L46 53"
            stroke="#A57343"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          {/* Flowing mesh sack */}
          <path
            d="M42 35 C46 21, 66 15, 76 26 C84 35, 81 55, 67 61 C56 66, 44 60, 44 51 Z"
            fill="#C4B5FD"
            fillOpacity="0.65"
            stroke={INK}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {/* Mesh crosshatch lines */}
          <path
            d="M48 31 L74 49 M55 24 L78 39 M46 43 L68 58 M69 22 L48 53 M78 31 L56 60"
            stroke="#6D28D9"
            strokeWidth="1.9"
            strokeLinecap="round"
            opacity="0.72"
          />
          {/* Wooden net hoop */}
          <ellipse
            cx="50"
            cy="42"
            rx="11"
            ry="18"
            transform="rotate(-38 50 42)"
            fill="none"
            stroke={INK}
            strokeWidth="7.5"
          />
          <ellipse
            cx="50"
            cy="42"
            rx="11"
            ry="18"
            transform="rotate(-38 50 42)"
            fill="none"
            stroke="#D4A359"
            strokeWidth="3.8"
          />
          {/* Magic sparkle */}
          <path d="M74 16 L76 20 L80 22 L76 24 L74 28 L72 24 L68 22 L72 20 Z" fill="#EDE9FE" stroke={INK} strokeWidth="1.2" />
        </svg>
      );

    // 4. Bataklık Kalkanı — emerald-moss wooden swamp buckler with vine crest
    case 'ability_swamp_shield':
      return (
        <svg viewBox="0 0 96 96" className="w-full h-full overflow-visible" fill="none" aria-hidden="true">
          <ellipse cx="48" cy="84" rx="26" ry="5.5" fill={INK} opacity="0.22" />
          <circle cx="48" cy="48" r="30" fill="#4ADE80" opacity="0.22" />
          {/* Outer wooden shield rim */}
          <path
            d="M48 14 L76 24 C76 52, 66 70, 48 82 C30 70, 20 52, 20 24 Z"
            fill="#8B5E36"
            stroke={INK}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          {/* Inner glowing swamp emerald plate */}
          <path
            d="M48 21 L69 29 C69 50, 61 65, 48 74 C35 65, 27 50, 27 29 Z"
            fill="#34A867"
            stroke={INK}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Gloss highlight */}
          <path d="M33 32 C34 45, 39 56, 46 64" stroke="#A7F3D0" strokeWidth="3.2" strokeLinecap="round" opacity="0.7" />
          {/* Center swamp leaf/shield emblem */}
          <circle cx="48" cy="46" r="10.5" fill="#F6C844" stroke={INK} strokeWidth="2.4" />
          <path
            d="M48 39 C53 42, 54 48, 48 53 C42 48, 43 42, 48 39 Z"
            fill="#166534"
            stroke={INK}
            strokeWidth="1.6"
          />
          {/* Cute vine leaves on top rim */}
          <ellipse cx="32" cy="20" rx="6" ry="3.2" transform="rotate(-24 32 20)" fill="#629452" stroke={INK} strokeWidth="1.8" />
          <ellipse cx="64" cy="20" rx="6" ry="3.2" transform="rotate(24 64 20)" fill="#76AA61" stroke={INK} strokeWidth="1.8" />
        </svg>
      );

    // 5. Altın Mıknatısı — classic cartoon horseshoe magnet pulling tiny gold coins
    case 'ability_gold_magnet':
      return (
        <svg viewBox="0 0 96 96" className="w-full h-full overflow-visible" fill="none" aria-hidden="true">
          <ellipse cx="48" cy="84" rx="26" ry="5.5" fill={INK} opacity="0.22" />
          <circle cx="48" cy="48" r="28" fill="#FACC15" opacity="0.22" />
          {/* Horseshoe U-body */}
          <path
            d="M27 32 L27 52 C27 65, 36.5 74, 48 74 C59.5 74, 69 65, 69 52 L69 32 L57 32 L57 52 C57 58.2, 53 62, 48 62 C43 62, 39 58.2, 39 52 L39 32 Z"
            fill="#D94E48"
            stroke={INK}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          {/* Metallic tips */}
          <rect x="27" y="23" width="12" height="11" rx="2.5" fill="#E5D5B5" stroke={INK} strokeWidth="2.8" />
          <rect x="57" y="23" width="12" height="11" rx="2.5" fill="#E5D5B5" stroke={INK} strokeWidth="2.8" />
          {/* Magnetic wave arcs */}
          <path d="M40 16 C44 12, 52 12, 56 16" stroke="#F6C844" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M43 22 C46 19, 50 19, 53 22" stroke="#FEF08A" strokeWidth="2.2" strokeLinecap="round" />
          {/* Floating attracted mini gold coins */}
          <circle cx="48" cy="34" r="6.5" fill="#F6C844" stroke={INK} strokeWidth="2.2" />
          <circle cx="48" cy="34" r="3" fill="#FFF7D0" />
          <circle cx="21" cy="20" r="4.5" fill="#FDE047" stroke={INK} strokeWidth="1.8" />
          <circle cx="75" cy="19" r="4.2" fill="#FDE047" stroke={INK} strokeWidth="1.8" />
        </svg>
      );

    default:
      return null;
  }
}

function renderEffectArt(itemId: string) {
  switch (itemId) {
    case 'fx_golden_sparkle':
      return (
        <svg viewBox="0 0 280 78" className="w-full h-full" fill="none">
          <rect x="2" y="2" width="276" height="74" rx="14" fill="#46596E" stroke={INK} strokeWidth="2.2" />
          <path
            d="M24 54 C74 16 146 66 226 42"
            stroke="#FDE68A"
            strokeWidth="13"
            strokeLinecap="round"
            opacity="0.28"
          />
          <path
            d="M24 54 C74 16 146 66 226 42"
            stroke="#F7C948"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <path
            d="M28 52 C74 18 146 64 224 41"
            stroke="#FFF7D0"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path d="M74 22 L76 26 L80 28 L76 30 L74 34 L72 30 L68 28 L72 26 Z" fill="#FFF2A6" />
          <path d="M138 56 L139.5 59 L142.5 60.5 L139.5 62 L138 65 L136.5 62 L133.5 60.5 L136.5 59 Z" fill="#FFE478" />
          <path d="M188 29 L190 33 L194 35 L190 37 L188 41 L186 37 L182 35 L186 33 Z" fill="#FFF2A6" />
          <circle cx="52" cy="48" r="2.2" fill="#FFF7D0" />
          <circle cx="112" cy="36" r="2.4" fill="#FFE478" />
          <circle cx="164" cy="49" r="2.1" fill="#FFF7D0" />
          <circle cx="238" cy="39" r="21" fill="#FDE047" opacity="0.25" />
          <path
            d="M238 17 L243.5 31 L258 32.5 L247 42.5 L250 57 L238 49.5 L226 57 L229 42.5 L218 32.5 L232.5 31 Z"
            fill="#FBE16C"
            stroke="#C98A1B"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M238 24 L241 33 L250 34 L243 40 L245 49 L238 44.5 L231 49 L233 40 L226 34 L235 33 Z"
            fill="#FFFCE0"
          />
        </svg>
      );

    case 'fx_blue_magic':
      return (
        <svg viewBox="0 0 280 78" className="w-full h-full" fill="none">
          <rect x="2" y="2" width="276" height="74" rx="14" fill="#46596E" stroke={INK} strokeWidth="2.2" />
          <path
            d="M22 46 C48 16 64 20 74 44 C84 67 116 64 134 38 C152 14 184 18 182 40 C180 58 158 58 160 44 C162 28 192 24 222 38"
            stroke="#60A5FA"
            strokeWidth="12"
            strokeLinecap="round"
            opacity="0.25"
          />
          <path
            d="M22 46 C48 16 64 20 74 44 C84 67 116 64 134 38 C152 14 184 18 182 40 C180 58 158 58 160 44 C162 28 192 24 222 38"
            stroke="#1D4ED8"
            strokeWidth="8.5"
            strokeLinecap="round"
          />
          <path
            d="M22 46 C48 16 64 20 74 44 C84 67 116 64 134 38 C152 14 184 18 182 40 C180 58 158 58 160 44 C162 28 192 24 222 38"
            stroke="#60C5FF"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <circle cx="238" cy="39" r="20" stroke="#93C5FD" strokeWidth="7" opacity="0.25" />
          <path d="M222 27 C231 16 250 18 256 31 M256 46 C249 60 229 61 221 48" stroke="#60C5FF" strokeWidth="4.2" strokeLinecap="round" />
          <path d="M227 32 C233 24 246 25 250 35" stroke="#E0F4FF" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="62" cy="24" r="2" fill="#BAE6FD" />
          <circle cx="118" cy="56" r="2.2" fill="#E0F2FE" />
          <circle cx="204" cy="24" r="2" fill="#93C5FD" />
        </svg>
      );

    case 'fx_purple_star':
      return (
        <svg viewBox="0 0 280 78" className="w-full h-full" fill="none">
          <rect x="2" y="2" width="276" height="74" rx="14" fill="#46596E" stroke={INK} strokeWidth="2.2" />
          <path
            d="M20 50 C58 14 82 64 132 54 C162 47 180 22 224 41"
            stroke="#C084FC"
            strokeWidth="14"
            strokeLinecap="round"
            opacity="0.28"
          />
          <path
            d="M20 50 C58 14 82 64 132 54 C162 47 180 22 224 41"
            stroke="#6B21A8"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <path
            d="M22 49 C58 15 82 62 132 52 C162 46 180 23 224 41"
            stroke="#C084FC"
            strokeWidth="4.6"
            strokeLinecap="round"
          />
          <path d="M74 28 L76 32 L80 33 L76 35 L74 39 L72 35 L68 33 L72 32 Z" fill="#F5D0FE" />
          <path d="M126 52 L127.5 55 L130.5 56 L127.5 57.5 L126 60.5 L124.5 57.5 L121.5 56 L124.5 55 Z" fill="#F5D0FE" />
          <circle cx="164" cy="36" r="2.4" fill="#E9D5FF" />
          <path
            d="M238 18 L243 31 L257 32.5 L246.5 42 L249.5 56 L238 48.5 L226.5 56 L229.5 42 L219 32.5 L233 31 Z"
            fill="#D88CFF"
            stroke="#4C1D95"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M238 25 L241 33 L249 34 L243 39.5 L244.5 47.5 L238 43 L231.5 47.5 L233 39.5 L227 34 L235 33 Z" fill="#F5D0FE" />
        </svg>
      );

    case 'fx_green_nature':
      return (
        <svg viewBox="0 0 280 78" className="w-full h-full" fill="none">
          <rect x="2" y="2" width="276" height="74" rx="14" fill="#46596E" stroke={INK} strokeWidth="2.2" />
          <path
            d="M22 52 C68 18 118 28 164 49 C190 60 212 50 228 38"
            stroke="#4ADE80"
            strokeWidth="12"
            strokeLinecap="round"
            opacity="0.24"
          />
          <path
            d="M22 52 C68 18 118 28 164 49 C190 60 212 50 228 38"
            stroke="#166534"
            strokeWidth="8.2"
            strokeLinecap="round"
          />
          <path
            d="M24 51 C68 19 118 29 164 49 C190 59 212 49 228 38"
            stroke="#6EE7B7"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <ellipse cx="96" cy="48" rx="6" ry="3.2" transform="rotate(28 96 48)" fill="#4ADE80" stroke={INK} strokeWidth="1.6" />
          <ellipse cx="176" cy="34" rx="5.5" ry="3" transform="rotate(-14 176 34)" fill="#86EFAC" stroke={INK} strokeWidth="1.6" />
          <ellipse cx="228" cy="24" rx="6.5" ry="3.4" transform="rotate(-55 228 24)" fill="#4ADE80" stroke={INK} strokeWidth="1.7" />
          <ellipse cx="247" cy="27" rx="7" ry="3.6" transform="rotate(-22 247 27)" fill="#86EFAC" stroke={INK} strokeWidth="1.7" />
          <ellipse cx="254" cy="44" rx="6.5" ry="3.4" transform="rotate(20 254 44)" fill="#4ADE80" stroke={INK} strokeWidth="1.7" />
          <ellipse cx="240" cy="57" rx="6.5" ry="3.4" transform="rotate(60 240 57)" fill="#6EE7B7" stroke={INK} strokeWidth="1.7" />
          <ellipse cx="224" cy="54" rx="5.5" ry="3" transform="rotate(120 224 54)" fill="#4ADE80" stroke={INK} strokeWidth="1.7" />
          <circle cx="238" cy="39" r="3" fill="#ECFDF5" />
        </svg>
      );

    case 'fx_rainbow_trail':
      return (
        <svg viewBox="0 0 280 78" className="w-full h-full" fill="none">
          <rect x="2" y="2" width="276" height="74" rx="14" fill="#46596E" stroke={INK} strokeWidth="2.2" />
          <path d="M22 46 C78 14 142 62 224 40" stroke="#F87171" strokeWidth="18" strokeLinecap="round" />
          <path d="M22 47 C78 15 142 63 224 41" stroke="#FBBF24" strokeWidth="14" strokeLinecap="round" />
          <path d="M22 48 C78 16 142 64 224 42" stroke="#4ADE80" strokeWidth="10.2" strokeLinecap="round" />
          <path d="M22 49 C78 17 142 65 224 43" stroke="#38BDF8" strokeWidth="6.6" strokeLinecap="round" />
          <path d="M22 50 C78 18 142 66 224 44" stroke="#A78BFA" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="234" cy="26" r="8" fill="#F87171" stroke={INK} strokeWidth="1.8" />
          <circle cx="247" cy="27" r="8" fill="#FBBF24" stroke={INK} strokeWidth="1.8" />
          <circle cx="254" cy="39" r="8" fill="#4ADE80" stroke={INK} strokeWidth="1.8" />
          <circle cx="248" cy="51" r="8" fill="#38BDF8" stroke={INK} strokeWidth="1.8" />
          <circle cx="235" cy="52" r="8" fill="#C084FC" stroke={INK} strokeWidth="1.8" />
          <circle cx="241" cy="39" r="9.5" fill="#46596E" />
          <path d="M132 23 L134 27 L138 29 L134 31 L132 35 L130 31 L126 29 L130 27 Z" fill="#FFFDF5" />
          <path d="M74 44 L75.5 47 L78.5 48.5 L75.5 50 L74 53 L72.5 50 L69.5 48.5 L72.5 47 Z" fill="#FFFDF5" />
        </svg>
      );

    default:
      return null;
  }
}

export function ShopItemArt({ itemId, dimmed = false, className = '' }: ShopItemArtProps) {
  const art = itemId.startsWith('helper_')
    ? renderHelperArt(itemId)
    : itemId.startsWith('ability_')
    ? renderAbilityArt(itemId)
    : renderEffectArt(itemId);

  return (
    <div
      className={`select-none transition-all duration-200 ${
        dimmed ? 'saturate-[0.85] opacity-95' : ''
      } ${className}`}
    >
      {art}
    </div>
  );
}

/** Bright glowing emerald Bataklık Kristali icon — visually unmistakable from Gold */
export function SwampCrystalIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      className={className}
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="swampCrystalMain" x1="5" y1="2" x2="23" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A7F3D0" />
          <stop offset="45%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
      </defs>
      <circle cx="14" cy="14" r="12" fill="#10B981" opacity="0.22" />
      <path
        d="M14 2.5 L22.5 9.8 L19.2 24.5 L14 26 L8.8 24.5 L5.5 9.8 Z"
        fill="url(#swampCrystalMain)"
        stroke="#052E24"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M14 2.5 L18.2 10.6 L14 25.5 L9.8 10.6 Z"
        fill="#6EE7B7"
        opacity="0.55"
      />
      <path
        d="M14 2.5 L10 10.6 L5.8 9.8 Z"
        fill="#ECFDF5"
        opacity="0.72"
      />
      <path
        d="M14 5.5 L15.5 9.5 L14 14 L12.5 9.5 Z"
        fill="#FFFFFF"
        opacity="0.75"
      />
    </svg>
  );
}

/** Tiered glowing crystal bundle illustration for Kristal Mağazası */
export function CrystalPackArt({
  tier,
  className = 'w-14 h-14',
}: {
  tier: 'small' | 'medium' | 'large' | 'giant';
  className?: string;
}) {
  const count = tier === 'small' ? 1 : tier === 'medium' ? 2 : tier === 'large' ? 3 : 4;
  return (
    <svg viewBox="0 0 88 88" className={className} fill="none" aria-hidden="true">
      <ellipse cx="44" cy="74" rx="28" ry="6" fill="#042F2E" opacity="0.45" />
      <circle cx="44" cy="46" r={tier === 'giant' ? 34 : 28} fill="#10B981" opacity="0.18" />
      {count >= 2 && (
        <path
          d="M25 28 L35 39 L31 67 L22 65 L17 42 Z"
          fill="#059669"
          stroke="#052E24"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      )}
      {count >= 3 && (
        <path
          d="M64 25 L72 39 L67 66 L58 65 L54 40 Z"
          fill="#34D399"
          stroke="#052E24"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      )}
      {count >= 4 && (
        <>
          <path
            d="M17 44 L25 50 L23 68 L13 65 Z"
            fill="#6EE7B7"
            stroke="#052E24"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M72 43 L77 54 L73 68 L64 66 Z"
            fill="#10B981"
            stroke="#052E24"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </>
      )}
      {/* Hero center crystal */}
      <path
        d="M44 12 L59 31 L53 69 L44 73 L35 69 L29 31 Z"
        fill="#10B981"
        stroke="#052E24"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <path d="M44 12 L51 33 L44 72 L37 33 Z" fill="#6EE7B7" opacity="0.72" />
      <path d="M44 12 L37 33 L29 31 Z" fill="#ECFDF5" opacity="0.82" />
      <path d="M44 21 L47 30 L44 41 L41 30 Z" fill="#FFFFFF" opacity="0.8" />
      {/* Sparkles */}
      <path d="M18 22 L20 26 L24 28 L20 30 L18 34 L16 30 L12 28 L16 26 Z" fill="#A7F3D0" />
      <path d="M70 16 L71.8 19.2 L75 21 L71.8 22.8 L70 26 L68.2 22.8 L65 21 L68.2 19.2 Z" fill="#D1FAE5" />
    </svg>
  );
}

/** Hand-drawn Swamp Ghost chest illustrations for Sandıklar tab */
export function ShopChestArt({
  chestType,
  className = 'w-14 h-14',
}: {
  chestType: 'gold' | 'special' | 'rare_item' | 'weekly_special';
  className?: string;
}) {
  const palette =
    chestType === 'gold'
      ? { glow: '#FACC15', body: '#854D0E', lid: '#A16207', trim: '#F6C844', gem: '#FEF08A' }
      : chestType === 'special'
      ? { glow: '#C084FC', body: '#3B0764', lid: '#581C87', trim: '#F6C844', gem: '#E879F9' }
      : chestType === 'rare_item'
      ? { glow: '#34D399', body: '#064E3B', lid: '#047857', trim: '#E5B95C', gem: '#6EE7B7' }
      : { glow: '#38BDF8', body: '#0F2B46', lid: '#164E63', trim: '#F6C844', gem: '#67E8F9' };

  return (
    <svg viewBox="0 0 88 88" className={className} fill="none" aria-hidden="true">
      <ellipse cx="44" cy="74" rx="28" ry="6" fill="#061216" opacity="0.45" />
      <circle cx="44" cy="46" r="30" fill={palette.glow} opacity="0.18" />
      {/* Chest lid */}
      <path
        d="M17 40 C19 25, 30 20, 44 20 C58 20, 69 25, 71 40 Z"
        fill={palette.lid}
        stroke={INK}
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      {/* Chest lower box */}
      <rect
        x="17"
        y="40"
        width="54"
        height="29"
        rx="6"
        fill={palette.body}
        stroke={INK}
        strokeWidth="2.8"
      />
      {/* Gold metal straps */}
      <rect x="25" y="22" width="6" height="47" rx="2" fill={palette.trim} stroke={INK} strokeWidth="2" />
      <rect x="57" y="22" width="6" height="47" rx="2" fill={palette.trim} stroke={INK} strokeWidth="2" />
      <rect x="16" y="37" width="56" height="7" rx="2.5" fill={palette.trim} stroke={INK} strokeWidth="2.2" />
      {/* Center lock clasp & crystal/gem */}
      <rect x="37" y="34" width="14" height="17" rx="4" fill={palette.trim} stroke={INK} strokeWidth="2.2" />
      <path d="M44 37 L48 42.5 L44 48 L40 42.5 Z" fill={palette.gem} stroke={INK} strokeWidth="1.4" />
      <path d="M22 28 C29 24, 38 23, 44 23" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.35" />
    </svg>
  );
}

/** Permanent +1 Can Paketi heart emblem with gold frame */
export function PermanentExtraLifeArt({ className = 'w-14 h-14' }: { className?: string }) {
  return (
    <svg viewBox="0 0 88 88" className={className} fill="none" aria-hidden="true">
      <ellipse cx="44" cy="76" rx="24" ry="5" fill="#061216" opacity="0.4" />
      <circle cx="44" cy="44" r="32" fill="#FB7185" opacity="0.2" />
      {/* Metallic gold outer halo */}
      <circle cx="44" cy="44" r="28" stroke="#E5B95C" strokeWidth="2.5" strokeDasharray="4 4" opacity="0.7" />
      {/* Swamp Heart */}
      <path
        d="M44 68 C44 68, 17 51, 17 33 C17 22, 26 16, 35 19 C39.5 20.5, 42.5 24, 44 27 C45.5 24, 48.5 20.5, 53 19 C62 16, 71 22, 71 33 C71 51, 44 68, 44 68 Z"
        fill="#EF4444"
        stroke="#450A0A"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M27 29 C28 24, 33 22, 37 24"
        stroke="#FECDD3"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {/* +1 badge */}
      <circle cx="62" cy="59" r="13" fill="#F6C844" stroke="#26180E" strokeWidth="2.4" />
      <path d="M56.5 59 H62.5 M59.5 56 V62" stroke="#26180E" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M65.5 55.5 V62.5" stroke="#26180E" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

