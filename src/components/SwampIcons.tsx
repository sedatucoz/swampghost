import React from 'react';

export function SwampTitleEmblem({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 540 168"
      className={className}
      role="img"
      aria-label="Swamp Ghost"
    >
      {/* Clean flat matte swamp flourishes legible over #30364D background */}
      <g stroke="var(--color-cream)" strokeWidth="2.4" fill="none" strokeLinecap="round">
        <path d="M 102 36 Q 180 20 240 26" />
        <path d="M 438 36 Q 360 20 300 26" />
        <path d="M 142 152 Q 270 162 398 152" stroke="var(--color-muted)" strokeWidth="2" />
      </g>

      {/* Iconic flat-vector Swamp Ghost crest strictly using centralized CSS variables (#594E4D body) */}
      <g transform="translate(270, 26)">
        {/* Asymmetric billowing silhouette with uneven melting drip tips */}
        <path
          d="M -11 -16 C -11 -27, 11 -27, 12 -14 C 14 -4, 19 4, 23 11 L 16 14 L 18 20 L 11 15 L 4 19 L 1 14 L -4 25 L -9 15 L -15 21 L -14 12 L -20 13 C -16 4, -12 -6, -11 -16 Z"
          fill="var(--color-ghost-body)"
          stroke="var(--color-ghost-edge)"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        {/* Deep flat-vector inner cloak shadow wedges matching reference art */}
        <path d="M -8 -2 L -14 12 L -9 13 Z" fill="var(--color-ghost-edge)" />
        <path d="M 0 -1 L -1 14 L 5 14 Z" fill="var(--color-ghost-edge)" />
        <path d="M 8 -4 L 14 13 L 20 11 Z" fill="var(--color-ghost-edge)" />
        {/* Two glossy oval eyes (#F4DBC5 cream rim + #1D2130 iris + #CED0DC catchlight) */}
        <ellipse cx="-4.2" cy="-11" rx="3.1" ry="4.5" transform="rotate(10 -4.2 -11)" fill="var(--color-cream)" />
        <ellipse cx="4.0" cy="-10.8" rx="3.2" ry="4.6" transform="rotate(-9 4.0 -10.8)" fill="var(--color-cream)" />
        <ellipse cx="-4.2" cy="-11" rx="2.4" ry="3.7" transform="rotate(10 -4.2 -11)" fill="var(--color-ghost-edge)" />
        <ellipse cx="4.0" cy="-10.8" rx="2.5" ry="3.8" transform="rotate(-9 4.0 -10.8)" fill="var(--color-ghost-edge)" />
        <circle cx="-5.0" cy="-12.2" r="1.1" fill="var(--color-light)" />
        <circle cx="3.2" cy="-12.0" r="1.1" fill="var(--color-light)" />
      </g>

      {/* Flat crisp editorial lockup with solid dark-navy offset & outline (zero blur filters) */}
      <g>
        <text
          x="270"
          y="102"
          textAnchor="middle"
          fontFamily="Fraunces, Georgia, serif"
          fontWeight="700"
          fontSize="60"
          letterSpacing="3"
          fill="var(--color-dark)"
          stroke="var(--color-dark)"
          strokeWidth="9"
          paintOrder="stroke fill"
        >
          SWAMP
        </text>
        <text
          x="270"
          y="97"
          textAnchor="middle"
          fontFamily="Fraunces, Georgia, serif"
          fontWeight="700"
          fontSize="60"
          letterSpacing="3"
          fill="var(--color-light)"
          stroke="var(--color-dark)"
          strokeWidth="9"
          paintOrder="stroke fill"
        >
          SWAMP
        </text>

        <text
          x="270"
          y="144"
          textAnchor="middle"
          fontFamily="Fraunces, Georgia, serif"
          fontWeight="700"
          fontSize="44"
          letterSpacing="9"
          fill="var(--color-dark)"
          stroke="var(--color-dark)"
          strokeWidth="8"
          paintOrder="stroke fill"
        >
          GHOST
        </text>
        <text
          x="270"
          y="139"
          textAnchor="middle"
          fontFamily="Fraunces, Georgia, serif"
          fontWeight="700"
          fontSize="44"
          letterSpacing="9"
          fill="var(--color-cream)"
          stroke="var(--color-dark)"
          strokeWidth="8"
          paintOrder="stroke fill"
        >
          GHOST
        </text>
      </g>
    </svg>
  );
}

export function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
      <path
        d="M4.5 9.5H8.5L13.5 5.5V18.5L8.5 14.5H4.5Z"
        fill="currentColor"
        stroke="var(--color-dark)"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {muted ? (
        <path
          d="M16.5 9.5L20.5 14.5M20.5 9.5L16.5 14.5"
          stroke="var(--color-accent)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      ) : (
        <g stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" fill="none">
          <path d="M16.5 9.2C17.7 10.6 17.7 13.4 16.5 14.8" />
          <path d="M19.2 6.8C21.4 9.5 21.4 14.5 19.2 17.2" stroke="var(--color-muted)" />
        </g>
      )}
    </svg>
  );
}

export function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
      <rect
        x="6.5"
        y="5.5"
        width="4"
        height="13"
        rx="1.2"
        fill="currentColor"
        stroke="var(--color-dark)"
        strokeWidth="1.2"
      />
      <rect
        x="13.5"
        y="5.5"
        width="4"
        height="13"
        rx="1.2"
        fill="currentColor"
        stroke="var(--color-dark)"
        strokeWidth="1.2"
      />
    </svg>
  );
}

export function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
      <path
        d="M7 5.5L19 12L7 18.5Z"
        fill="currentColor"
        stroke="var(--color-dark)"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RestartIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
      <path
        d="M18.5 12A6.5 6.5 0 1 1 16.2 7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M16.8 4.2V8.2H12.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
