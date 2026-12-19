import React, { useId } from 'react';

interface BrandLogoProps {
  size?: number;
  variant?: 'default' | 'mark' | 'watermark';
  className?: string;
  style?: React.CSSProperties;
  title?: string;
}

/**
 * Turbo IDE Emblem:
 * Embedded microcontroller IC package with copper-gold leads,
 * code-bracket traces (< >), and a central Turbo lightning bolt.
 */
export const TurboIdeLogo: React.FC<BrandLogoProps> = ({
  size = 24,
  variant = 'default',
  className,
  style,
  title = 'Turbo IDE',
}) => {
  const uid = useId().replace(/:/g, '');
  const shellId = `turbo-shell-${uid}`;
  const dieBorderId = `turbo-die-${uid}`;
  const boltId = `turbo-bolt-${uid}`;
  const pinId = `turbo-pin-${uid}`;
  const isWatermark = variant === 'watermark';
  const isMark = variant === 'mark';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role="img"
      aria-label={title}
      className={className}
      style={{
        flexShrink: 0,
        display: 'block',
        opacity: isWatermark ? 0.2 : 1,
        ...style,
      }}
    >
      <title>{title}</title>
      <defs>
        <linearGradient id={shellId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#181926" />
          <stop offset="100%" stopColor="#07080d" />
        </linearGradient>
        <linearGradient id={dieBorderId} x1="14" y1="14" x2="50" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#a78bfa" />
          <stop offset="50%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
        <linearGradient id={boltId} x1="26" y1="21" x2="38" y2="43" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="55%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
        <linearGradient id={pinId} x1="10" y1="10" x2="54" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
      </defs>

      {!isMark && (
        <rect
          x="3"
          y="3"
          width="58"
          height="58"
          rx="14"
          fill={isWatermark ? 'transparent' : `url(#${shellId})`}
          stroke={isWatermark ? 'currentColor' : '#2b2d42'}
          strokeWidth="1.6"
        />
      )}

      {/* Microcontroller IC Pins (Top, Bottom, Left, Right) */}
      <g fill={isWatermark ? 'currentColor' : `url(#${pinId})`}>
        {/* Top leads */}
        <rect x="22.5" y="9" width="3" height="5.5" rx="1.2" />
        <rect x="30.5" y="9" width="3" height="5.5" rx="1.2" />
        <rect x="38.5" y="9" width="3" height="5.5" rx="1.2" />
        {/* Bottom leads */}
        <rect x="22.5" y="49.5" width="3" height="5.5" rx="1.2" />
        <rect x="30.5" y="49.5" width="3" height="5.5" rx="1.2" />
        <rect x="38.5" y="49.5" width="3" height="5.5" rx="1.2" />
        {/* Left leads */}
        <rect x="9" y="22.5" width="5.5" height="3" rx="1.2" />
        <rect x="9" y="30.5" width="5.5" height="3" rx="1.2" />
        <rect x="9" y="38.5" width="5.5" height="3" rx="1.2" />
        {/* Right leads */}
        <rect x="49.5" y="22.5" width="5.5" height="3" rx="1.2" />
        <rect x="49.5" y="30.5" width="5.5" height="3" rx="1.2" />
        <rect x="49.5" y="38.5" width="5.5" height="3" rx="1.2" />
      </g>

      {/* Silicon IC Package Body */}
      <rect
        x="14.5"
        y="14.5"
        width="35"
        height="35"
        rx="6.5"
        fill={isWatermark ? 'transparent' : '#0b0c14'}
        stroke={isWatermark ? 'currentColor' : `url(#${dieBorderId})`}
        strokeWidth="2.2"
      />

      {/* Pin-1 / Live Hardware Telemetry Indicator */}
      <circle
        cx="19"
        cy="19"
        r="1.5"
        fill={isWatermark ? 'currentColor' : '#34d399'}
      />

      {/* Embedded Code Brackets (< >) */}
      <path
        d="M24.2 26.5L19.2 32L24.2 37.5"
        fill="none"
        stroke={isWatermark ? 'currentColor' : '#c4b5fd'}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M39.8 26.5L44.8 32L39.8 37.5"
        fill="none"
        stroke={isWatermark ? 'currentColor' : '#7dd3fc'}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Central Turbo Lightning Bolt */}
      <path
        d="M34.2 21.5L26.4 33H31.5L29.8 42.5L37.6 31H32.5L34.2 21.5Z"
        fill={isWatermark ? 'currentColor' : `url(#${boltId})`}
      />
    </svg>
  );
};
