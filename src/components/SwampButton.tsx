import React, { useState } from 'react';
import {
  getSwampButtonAssetUrl,
  resolveSwampCapsuleAssetId,
  resolveSwampIconAssetId,
  resolveSwampTabAssetId,
  SWAMP_BUTTON_ASSETS,
  type SwampCapsuleVariant,
  type SwampIconVariant,
} from '../game/uiButtons';

export type SwampGoldIconKind =
  | 'back'
  | 'close'
  | 'check'
  | 'star'
  | 'coin'
  | 'shield'
  | 'magnifier'
  | 'lock'
  | 'gift'
  | 'settings'
  | 'info';

/** Crisp golden vector icons matching the purple-gold button set aesthetic */
export function SwampGoldIcon({
  kind,
  className = 'w-5 h-5',
}: {
  kind: SwampGoldIconKind;
  className?: string;
}) {
  const gradId = `swamp-gold-ic-${kind}`;
  return (
    <svg
      viewBox="0 0 24 24"
      className={`${className} shrink-0 drop-shadow-[0_1.5px_1.5px_rgba(32,12,48,0.85)]`}
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#FFF7C2" />
          <stop offset="48%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#C27803" />
        </linearGradient>
      </defs>
      {kind === 'back' && (
        <path
          d="M19 12H7m0 0l5-5m-5 5l5 5"
          stroke={`url(#${gradId})`}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {kind === 'close' && (
        <path
          d="M6.5 6.5l11 11M17.5 6.5l-11 11"
          stroke={`url(#${gradId})`}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      )}
      {kind === 'check' && (
        <path
          d="M5 12.8l4.5 4.5L19 7.5"
          stroke={`url(#${gradId})`}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {kind === 'star' && (
        <path
          d="M12 2.6l2.85 5.8 6.4.93-4.62 4.5 1.09 6.37L12 17.2l-5.72 3 1.09-6.37-4.62-4.5 6.4-.93L12 2.6z"
          fill={`url(#${gradId})`}
          stroke="#5B2C06"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}
      {kind === 'coin' && (
        <>
          <circle
            cx="12"
            cy="12"
            r="8.5"
            fill={`url(#${gradId})`}
            stroke="#5B2C06"
            strokeWidth="1.4"
          />
          <circle cx="12" cy="12" r="5.5" stroke="#FFFBEB" strokeWidth="1.2" opacity="0.7" />
        </>
      )}
      {kind === 'shield' && (
        <path
          d="M12 3l7 3v5.6c0 4.6-3 8.1-7 9.4-4-1.3-7-4.8-7-9.4V6l7-3z"
          fill={`url(#${gradId})`}
          stroke="#5B2C06"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      )}
      {kind === 'magnifier' && (
        <>
          <circle cx="10.5" cy="10.5" r="5.8" stroke={`url(#${gradId})`} strokeWidth="2.8" />
          <path d="M15 15l5 5" stroke={`url(#${gradId})`} strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      {kind === 'lock' && (
        <>
          <path
            d="M8 10V7.5a4 4 0 018 0V10"
            stroke={`url(#${gradId})`}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <rect
            x="5.5"
            y="10"
            width="13"
            height="10"
            rx="2.5"
            fill={`url(#${gradId})`}
            stroke="#5B2C06"
            strokeWidth="1.2"
          />
          <circle cx="12" cy="15" r="1.4" fill="#3B1A06" />
        </>
      )}
      {kind === 'gift' && (
        <>
          <rect
            x="4"
            y="9"
            width="16"
            height="11"
            rx="2"
            fill={`url(#${gradId})`}
            stroke="#5B2C06"
            strokeWidth="1.2"
          />
          <rect
            x="3"
            y="6.5"
            width="18"
            height="3.5"
            rx="1.2"
            fill={`url(#${gradId})`}
            stroke="#5B2C06"
            strokeWidth="1.1"
          />
          <path d="M12 6.5V20" stroke="#78350F" strokeWidth="2" />
          <path
            d="M12 6.5C10.5 3.5 7 3.5 7.5 6.5M12 6.5c1.5-3 5-3 4.5 0"
            stroke={`url(#${gradId})`}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )}
      {kind === 'settings' && (
        <>
          <circle cx="12" cy="12" r="3.4" stroke={`url(#${gradId})`} strokeWidth="2.4" />
          <path
            d="M12 3.2v2.1M12 18.7v2.1M3.2 12h2.1M18.7 12h2.1M5.8 5.8l1.5 1.5M16.7 16.7l1.5 1.5M18.2 5.8l-1.5 1.5M7.3 16.7l-1.5 1.5"
            stroke={`url(#${gradId})`}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </>
      )}
      {kind === 'info' && (
        <>
          <circle cx="12" cy="12" r="9" stroke={`url(#${gradId})`} strokeWidth="2.4" />
          <path d="M12 11v5" stroke={`url(#${gradId})`} strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="12" cy="7.6" r="1.4" fill={`url(#${gradId})`} />
        </>
      )}
    </svg>
  );
}

export interface SwampButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: SwampCapsuleVariant;
  locked?: boolean;
  label?: React.ReactNode;
  children?: React.ReactNode;
  textClassName?: string;
}

/**
 * Official Purple-Gold Capsule Button powered by the extracted transparent PNG button set.
 * Preserves aspect crispness, normal/pressed/locked/disabled sprite states, and Turkish-safe labels.
 */
export const SwampButton = React.forwardRef<HTMLButtonElement, SwampButtonProps>(
  function SwampButton(
    {
      variant = 'medium',
      locked = false,
      disabled = false,
      label,
      children,
      className = '',
      textClassName = '',
      onPointerDown,
      onPointerUp,
      onPointerLeave,
      onPointerCancel,
      type = 'button',
      ...rest
    },
    ref
  ) {
    const [pressed, setPressed] = useState(false);
    const isInactive = Boolean(disabled || locked);
    const assetId = resolveSwampCapsuleAssetId(variant, {
      pressed: pressed && !isInactive,
      locked,
      disabled,
    });
    const spec = SWAMP_BUTTON_ASSETS[assetId];
    const assetUrl = getSwampButtonAssetUrl(assetId);
    const hasEmbeddedLeftIcon = spec.hasEmbeddedLeftIcon;

    const defaultSizeClass =
      variant === 'large'
        ? 'h-[54px] min-w-[186px]'
        : variant === 'small'
        ? 'h-[42px] min-w-[122px]'
        : variant === 'mini'
        ? 'h-[36px] min-w-[96px]'
        : 'h-[48px] min-w-[148px]';

    const defaultTextSize =
      variant === 'large'
        ? 'text-[16px] sm:text-[18px]'
        : variant === 'small'
        ? 'text-[13px] sm:text-[14px]'
        : variant === 'mini'
        ? 'text-[11px] sm:text-[12px]'
        : 'text-[14px] sm:text-[15px]';

    // Exact 3-slice horizontal parameters so left/right rounded gold caps & embedded icons stay 1:1 unstretched
    const sliceSpec = (() => {
      if (assetId === 'button_state_locked') {
        return null; // centered padlock — preserve exact aspect via object-contain
      }
      if (assetId === 'button_primary_large' || assetId === 'button_primary_large_pressed') {
        return { leftSlice: 54, rightSlice: 54, leftCapPx: 27, rightCapPx: 27 };
      }
      if (assetId === 'button_primary_small' || assetId === 'button_primary_small_pressed') {
        return { leftSlice: 34, rightSlice: 34, leftCapPx: 22, rightCapPx: 22 };
      }
      if (assetId === 'button_primary_mini' || assetId === 'button_primary_mini_pressed') {
        return { leftSlice: 25, rightSlice: 25, leftCapPx: 19, rightCapPx: 19 };
      }
      if (hasEmbeddedLeftIcon) {
        return { leftSlice: 78, rightSlice: 44, leftCapPx: 44, rightCapPx: 24 };
      }
      return { leftSlice: 44, rightSlice: 44, leftCapPx: 24, rightCapPx: 24 };
    })();

    return (
      <button
        ref={ref}
        type={type}
        disabled={isInactive}
        data-swamp-button={assetId}
        onPointerDown={(e) => {
          if (!isInactive) setPressed(true);
          onPointerDown?.(e);
        }}
        onPointerUp={(e) => {
          setPressed(false);
          onPointerUp?.(e);
        }}
        onPointerLeave={(e) => {
          setPressed(false);
          onPointerLeave?.(e);
        }}
        onPointerCancel={(e) => {
          setPressed(false);
          onPointerCancel?.(e);
        }}
        className={`relative inline-flex items-center justify-center select-none bg-transparent border-0 p-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15] rounded-full transition-transform duration-100 ${
          isInactive
            ? 'cursor-not-allowed opacity-90'
            : 'cursor-pointer hover:brightness-108 active:scale-[0.97]'
        } ${defaultSizeClass} ${className}`}
        {...rest}
      >
        {sliceSpec ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 select-none"
            style={{
              borderStyle: 'solid',
              borderWidth: 0,
              borderColor: 'transparent',
              borderImageSource: `url("${assetUrl}")`,
              borderImageSlice: `0 ${sliceSpec.rightSlice} 0 ${sliceSpec.leftSlice} fill`,
              borderImageWidth: `0 ${sliceSpec.rightCapPx}px 0 ${sliceSpec.leftCapPx}px`,
              borderImageRepeat: 'stretch',
            }}
          />
        ) : (
          <img
            src={assetUrl}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full object-contain select-none"
          />
        )}
        <span
          className={`relative z-10 inline-flex items-center justify-center gap-1.5 font-display font-black uppercase tracking-[0.03em] leading-none whitespace-nowrap drop-shadow-[0_2px_2px_rgba(24,6,38,0.95)] ${
            isInactive ? 'text-[#E2E8F0]/80' : 'text-[#FFFDF5]'
          } ${
            hasEmbeddedLeftIcon ? 'pl-[48px] pr-5' : 'px-5'
          } ${pressed && !isInactive ? 'translate-y-[1px]' : ''} ${defaultTextSize} ${textClassName}`}
        >
          {label ?? children}
        </span>
      </button>
    );
  }
);

export interface SwampIconButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: SwampIconVariant;
  icon?: SwampGoldIconKind;
  sizePx?: number;
}

/** Official Purple-Gold Icon Button (Back, Close, Round, Square) */
export const SwampIconButton = React.forwardRef<HTMLButtonElement, SwampIconButtonProps>(
  function SwampIconButton(
    {
      variant = 'round',
      icon,
      sizePx,
      disabled = false,
      children,
      className = '',
      style,
      onPointerDown,
      onPointerUp,
      onPointerLeave,
      onPointerCancel,
      type = 'button',
      ...rest
    },
    ref
  ) {
    const [pressed, setPressed] = useState(false);
    const assetId = resolveSwampIconAssetId(variant, pressed && !disabled);
    const assetUrl = getSwampButtonAssetUrl(assetId);
    const dim = sizePx ?? (variant === 'close' ? 42 : 46);

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled}
        data-swamp-icon-button={assetId}
        onPointerDown={(e) => {
          if (!disabled) setPressed(true);
          onPointerDown?.(e);
        }}
        onPointerUp={(e) => {
          setPressed(false);
          onPointerUp?.(e);
        }}
        onPointerLeave={(e) => {
          setPressed(false);
          onPointerLeave?.(e);
        }}
        onPointerCancel={(e) => {
          setPressed(false);
          onPointerCancel?.(e);
        }}
        style={{ width: dim, height: dim, ...style }}
        className={`relative inline-flex shrink-0 items-center justify-center select-none bg-transparent border-0 p-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15] rounded-full transition-transform duration-100 ${
          disabled
            ? 'cursor-not-allowed opacity-60'
            : 'cursor-pointer hover:brightness-110 active:scale-[0.94]'
        } ${className}`}
        {...rest}
      >
        <img
          src={assetUrl}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full object-contain select-none"
        />
        {(icon || children) && (
          <span
            className={`relative z-10 flex items-center justify-center ${
              pressed && !disabled ? 'translate-y-[1px]' : ''
            }`}
          >
            {children ?? (icon ? <SwampGoldIcon kind={icon} className="w-[50%] h-[50%]" /> : null)}
          </span>
        )}
      </button>
    );
  }
);

export interface SwampTabButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active: boolean;
  size?: 'normal' | 'small';
  textClassName?: string;
}

/** Official Purple-Gold Tab Button (Active gold-glow vs Inactive muted purple) */
export const SwampTabButton = React.forwardRef<HTMLButtonElement, SwampTabButtonProps>(
  function SwampTabButton(
    {
      active,
      size = 'normal',
      children,
      className = '',
      textClassName = '',
      type = 'button',
      ...rest
    },
    ref
  ) {
    const assetId = resolveSwampTabAssetId(active, size);
    const assetUrl = getSwampButtonAssetUrl(assetId);
    const sizeClass =
      size === 'small' ? 'h-[38px] min-w-[84px]' : 'h-[44px] min-w-[108px]';

    const tabSlice = size === 'small' ? { sliceX: 18, capPx: 14 } : { sliceX: 22, capPx: 16 };

    return (
      <button
        ref={ref}
        type={type}
        data-swamp-tab={assetId}
        data-active={active ? 'true' : 'false'}
        className={`relative inline-flex items-center justify-center select-none bg-transparent border-0 p-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15] rounded-xl transition-transform duration-100 cursor-pointer hover:brightness-108 active:scale-[0.97] ${sizeClass} ${className}`}
        {...rest}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 select-none"
          style={{
            borderStyle: 'solid',
            borderWidth: 0,
            borderColor: 'transparent',
            borderImageSource: `url("${assetUrl}")`,
            borderImageSlice: `0 ${tabSlice.sliceX} 0 ${tabSlice.sliceX} fill`,
            borderImageWidth: `0 ${tabSlice.capPx}px 0 ${tabSlice.capPx}px`,
            borderImageRepeat: 'stretch',
          }}
        />
        <span
          className={`relative z-10 inline-flex items-center justify-center gap-1 px-2.5 font-display font-black leading-none whitespace-nowrap drop-shadow-[0_1.5px_2px_rgba(20,6,34,0.95)] ${
            active ? 'text-[#FFFDE8]' : 'text-[#D8CCF2]/85'
          } ${size === 'small' ? 'text-[11px]' : 'text-[12px] sm:text-[13px]'} ${textClassName}`}
        >
          {children}
        </span>
      </button>
    );
  }
);
