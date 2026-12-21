import React from 'react';

export function HudLevelShield({ level }: { level: number }) {
  return (
    <div
      className="relative z-10 -mr-2.5 flex h-[40px] w-[36px] sm:h-[44px] sm:w-[40px] shrink-0 flex-col items-center justify-center select-none"
      aria-hidden="false"
    >
      <svg
        viewBox="0 0 40 44"
        className="absolute inset-0 h-full w-full drop-shadow-[0_3px_3px_rgba(0,0,0,0.65)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="hudShieldOuter" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9A948D" />
            <stop offset="50%" stopColor="#6E6762" />
            <stop offset="100%" stopColor="#4A433F" />
          </linearGradient>
          <linearGradient id="hudShieldInner" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7C7670" />
            <stop offset="100%" stopColor="#4F4844" />
          </linearGradient>
        </defs>
        <path
          d="M20 2 L36 7.5 L35 25.5 C34.5 33.5 27.5 39 20 42 C12.5 39 5.5 33.5 5 25.5 L4 7.5 Z"
          fill="url(#hudShieldOuter)"
          stroke="#1B130E"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M20 5.5 L32.5 9.8 L31.7 24.8 C31.2 31.2 25.7 35.8 20 38.3 C14.3 35.8 8.8 31.2 8.3 24.8 L7.5 9.8 Z"
          fill="url(#hudShieldInner)"
          stroke="#B5ACA4"
          strokeOpacity="0.45"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        {/* Subtle stone notch */}
        <path d="M9 17 L12.5 18.5" stroke="#2D2623" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />
      </svg>
      <span className="relative z-10 mt-0.5 text-[7.5px] sm:text-[8.5px] font-black tracking-[0.12em] text-[#EDE3D5] leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)]">
        LVL
      </span>
      <span
        data-testid="hud-level"
        className="relative z-10 font-mono-num text-[15px] sm:text-[17px] font-black text-[#FFF7E8] leading-none drop-shadow-[0_1.5px_2px_rgba(0,0,0,0.9)]"
      >
        {level}
      </span>
    </div>
  );
}

export function HudHourglassIcon({ className = 'w-3.5 h-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {/* Top & bottom caps */}
      <rect x="4" y="2" width="16" height="3" rx="1.2" fill="#E3B36B" stroke="#26160C" strokeWidth="1.6" />
      <rect x="4" y="19" width="16" height="3" rx="1.2" fill="#E3B36B" stroke="#26160C" strokeWidth="1.6" />
      {/* Glass bulbs */}
      <path
        d="M6.5 5 L17.5 5 C17.5 9.5 13.8 11 12 12 C13.8 13 17.5 14.5 17.5 19 L6.5 19 C6.5 14.5 10.2 13 12 12 C10.2 11 6.5 9.5 6.5 5 Z"
        fill="#E5F4FA"
        fillOpacity="0.88"
        stroke="#26160C"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Warm sand */}
      <path d="M8.5 6.8 L15.5 6.8 C15 9 13 10.4 12 11 C11 10.4 9 9 8.5 6.8 Z" fill="#F2B84B" />
      <path d="M8 18 L16 18 C15.2 15.8 13.4 14.7 12 14 C10.6 14.7 8.8 15.8 8 18 Z" fill="#E89D32" />
      <line x1="12" y1="11.5" x2="12" y2="15.2" stroke="#F4C760" strokeWidth="1.2" />
    </svg>
  );
}

export function HudHeartIcon({
  full,
  className = 'w-4 h-4 sm:w-[18px] sm:h-[18px]',
}: {
  full: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 22"
      className={`${className} shrink-0 drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.65)]`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="hudHeartGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FF6B74" />
          <stop offset="48%" stopColor="#EE3240" />
          <stop offset="100%" stopColor="#A91224" />
        </linearGradient>
      </defs>
      <path
        d="M12 20.2 C12 20.2 2.2 14.2 2.2 7.4 C2.2 4 4.8 1.8 7.8 1.8 C9.8 1.8 11.2 2.8 12 4.2 C12.8 2.8 14.2 1.8 16.2 1.8 C19.2 1.8 21.8 4 21.8 7.4 C21.8 14.2 12 20.2 12 20.2 Z"
        fill={full ? 'url(#hudHeartGrad)' : '#3E272B'}
        stroke="#220C10"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      {full && (
        <ellipse
          cx="7.4"
          cy="6.3"
          rx="2.3"
          ry="1.35"
          transform="rotate(-25 7.4 6.3)"
          fill="#FFD4D8"
          opacity="0.82"
        />
      )}
    </svg>
  );
}

export function HudMiniMushroom({
  flip = false,
  className = 'w-4 h-4',
}: {
  flip?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 20 20"
      className={`${className} pointer-events-none select-none`}
      style={flip ? { transform: 'scaleX(-1)' } : undefined}
      aria-hidden="true"
    >
      <path d="M8.5 11 L11.5 11 L12 17.5 L8 17.5 Z" fill="#E6D5F5" stroke="#24132E" strokeWidth="1.3" />
      <path
        d="M3 11.5 C3 6.2 6.2 3.2 10 3.2 C13.8 3.2 17 6.2 17 11.5 Z"
        fill="#B05CFF"
        stroke="#24132E"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="7.4" cy="7.5" r="1.2" fill="#F3D9FF" />
      <circle cx="12.2" cy="6.6" r="0.95" fill="#F3D9FF" />
      <circle cx="13.5" cy="9.4" r="0.8" fill="#E2B3FF" />
    </svg>
  );
}

export function HudGoldPouchIcon({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={`${className} shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.65)]`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="hudPouchBody" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#B87D4B" />
          <stop offset="55%" stopColor="#86522A" />
          <stop offset="100%" stopColor="#583318" />
        </linearGradient>
        <linearGradient id="hudGoldCoin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF08A" />
          <stop offset="50%" stopColor="#F8BE32" />
          <stop offset="100%" stopColor="#C97E12" />
        </linearGradient>
      </defs>
      {/* Coins peeking from pouch neck */}
      <ellipse cx="13" cy="6.5" rx="4.2" ry="2.2" fill="url(#hudGoldCoin)" stroke="#2A1609" strokeWidth="1.4" />
      <ellipse cx="18.5" cy="7.2" rx="4.2" ry="2.2" fill="url(#hudGoldCoin)" stroke="#2A1609" strokeWidth="1.4" />
      <ellipse cx="15.8" cy="5.4" rx="4.2" ry="2.2" fill="url(#hudGoldCoin)" stroke="#2A1609" strokeWidth="1.4" />
      {/* Pouch leather body */}
      <path
        d="M10.5 11.2 C6.2 14.2 5 20.4 6.8 25.4 C8.2 28.4 12 29.6 16 29.6 C20 29.6 23.8 28.4 25.2 25.4 C27 20.4 25.8 14.2 21.5 11.2 Z"
        fill="url(#hudPouchBody)"
        stroke="#231208"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Rope tie */}
      <rect x="9.5" y="9.4" width="13" height="3.2" rx="1.5" fill="#D9A05B" stroke="#231208" strokeWidth="1.5" />
      {/* Front embossed gold coin */}
      <circle cx="16.5" cy="21" r="5.5" fill="url(#hudGoldCoin)" stroke="#2A1609" strokeWidth="1.6" />
      <circle cx="16.5" cy="21" r="3.4" fill="none" stroke="#FFF4B8" strokeWidth="1" opacity="0.8" />
    </svg>
  );
}

export function HudCuteSwampGhost({
  variant = 'full',
  className = 'w-9 h-9',
}: {
  variant?: 'full' | 'peeking';
  className?: string;
}) {
  if (variant === 'peeking') {
    return (
      <svg
        viewBox="0 0 64 42"
        className={`${className} drop-shadow-[0_2px_3px_rgba(0,0,0,0.65)]`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="hudGhostPeek" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#B8F6C8" />
            <stop offset="65%" stopColor="#7FDAA2" />
            <stop offset="100%" stopColor="#5BB683" />
          </linearGradient>
        </defs>
        {/* Ghost dome body peeking over combo plaque */}
        <path
          d="M12 38 C12 18 18 7 32 7 C46 7 52 18 52 38 Z"
          fill="url(#hudGhostPeek)"
          stroke="#15211A"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        {/* Cute top wisp */}
        <path
          d="M27 8 C29 3 34 3 36 8"
          fill="#B8F6C8"
          stroke="#15211A"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Sparkling eyes */}
        <ellipse cx="25.5" cy="21.5" rx="3.8" ry="4.4" fill="#121B1D" />
        <ellipse cx="38.5" cy="21.5" rx="3.8" ry="4.4" fill="#121B1D" />
        <circle cx="24.2" cy="19.8" r="1.4" fill="#FFFFFF" />
        <circle cx="37.2" cy="19.8" r="1.4" fill="#FFFFFF" />
        <circle cx="26.8" cy="23.2" r="0.7" fill="#A5F3FC" />
        <circle cx="39.8" cy="23.2" r="0.7" fill="#A5F3FC" />
        {/* Rosy cheeks */}
        <ellipse cx="19.5" cy="25.5" rx="2.3" ry="1.3" fill="#FF9AA8" opacity="0.7" />
        <ellipse cx="44.5" cy="25.5" rx="2.3" ry="1.3" fill="#FF9AA8" opacity="0.7" />
        {/* Tiny smile */}
        <path
          d="M29.5 26.2 Q32 28.4 34.5 26.2"
          fill="none"
          stroke="#15211A"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        {/* Little hands gripping the top rim */}
        <ellipse cx="15" cy="36.5" rx="5.5" ry="3.6" fill="#9CEEB8" stroke="#15211A" strokeWidth="2.4" />
        <ellipse cx="49" cy="36.5" rx="5.5" ry="3.6" fill="#9CEEB8" stroke="#15211A" strokeWidth="2.4" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 42 48"
      className={`${className} drop-shadow-[0_2px_3px_rgba(0,0,0,0.65)]`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="hudGhostFull" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#B8F6C8" />
          <stop offset="60%" stopColor="#7FDAA2" />
          <stop offset="100%" stopColor="#58B07E" />
        </linearGradient>
      </defs>
      <path
        d="M21 4 C12 4 7 11.5 7 22.5 L5.5 39.5 C7.8 42.5 11.5 41.5 13.8 39.2 C16 42.8 19.5 43.2 22 40.2 C24.5 43.2 28 42.5 30.2 39.2 C32.5 41.5 35.5 42 37 38.8 L35 22.5 C35 11.5 30 4 21 4 Z"
        fill="url(#hudGhostFull)"
        stroke="#15211A"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      <ellipse cx="16.5" cy="18.5" rx="2.8" ry="3.4" fill="#121B1D" />
      <ellipse cx="26" cy="18.5" rx="2.8" ry="3.4" fill="#121B1D" />
      <circle cx="15.5" cy="17.2" r="1.1" fill="#FFFFFF" />
      <circle cx="25" cy="17.2" r="1.1" fill="#FFFFFF" />
      <ellipse cx="12.5" cy="22" rx="1.8" ry="1.0" fill="#FF9AA8" opacity="0.65" />
      <ellipse cx="30" cy="22" rx="1.8" ry="1.0" fill="#FF9AA8" opacity="0.65" />
      <path d="M19.2 22.5 Q21.2 24.4 23.2 22.5" fill="none" stroke="#15211A" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function HudPauseGlyph({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect x="6" y="4.5" width="4.4" height="15" rx="1.8" fill="#F8EEFF" stroke="#311258" strokeWidth="1.4" />
      <rect x="13.6" y="4.5" width="4.4" height="15" rx="1.8" fill="#F8EEFF" stroke="#311258" strokeWidth="1.4" />
    </svg>
  );
}

export function HudSoundGlyph({
  muted,
  className = 'w-4 h-4',
}: {
  muted: boolean;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M4.5 9.2 H8.3 L13.4 5 V19 L8.3 14.8 H4.5 C3.8 14.8 3.3 14.3 3.3 13.6 V10.4 C3.3 9.7 3.8 9.2 4.5 9.2 Z"
        fill="#F8EEFF"
        stroke="#311258"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {muted ? (
        <path
          d="M16.2 9.2 L20.6 14.8 M20.6 9.2 L16.2 14.8"
          stroke="#FFD2D8"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      ) : (
        <>
          <path
            d="M16.2 9.2 C17.6 10.6 17.6 13.4 16.2 14.8"
            fill="none"
            stroke="#F8EEFF"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M18.6 6.8 C21.2 9.6 21.2 14.4 18.6 17.2"
            fill="none"
            stroke="#F8EEFF"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}
