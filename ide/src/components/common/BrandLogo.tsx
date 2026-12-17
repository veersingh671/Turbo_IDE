import React, { useId } from 'react';

interface BrandLogoProps {
  size?: number;
  variant?: 'default' | 'mark' | 'watermark';
  className?: string;
  style?: React.CSSProperties;
  title?: string;
}

/**
 * Turbo IDE Precision Emblem:
 * Ultra-dark OLED obsidian housing with an electric amethyst-to-gold
 * rotary turbine and live telemetry pulse.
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
  const ringId = `turbo-ring-${uid}`;
  const coreId = `turbo-core-${uid}`;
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
          <stop offset="0%" stopColor="#1b1b21" />
          <stop offset="100%" stopColor="#09090b" />
        </linearGradient>
        <linearGradient id={ringId} x1="10" y1="10" x2="54" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#a78bfa" />
          <stop offset="55%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#fbbf24" />
        </linearGradient>
        <linearGradient id={coreId} x1="18" y1="16" x2="46" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#c4b5fd" />
          <stop offset="100%" stopColor="#7c3aed" />
        </linearGradient>
      </defs>

      {!isMark && (
        <path
          d="M16 3h26l19 19v26a13 13 0 0 1-13 13H16A13 13 0 0 1 3 48V16A13 13 0 0 1 16 3Z"
          fill={isWatermark ? 'transparent' : `url(#${shellId})`}
          stroke={isWatermark ? 'currentColor' : '#2a2a33'}
          strokeWidth="1.75"
        />
      )}

      {/* Precision calibration arc */}
      <circle
        cx="32"
        cy="32"
        r="20"
        fill="none"
        stroke={isWatermark ? 'currentColor' : `url(#${ringId})`}
        strokeWidth="2.4"
        strokeDasharray="90 16"
        strokeLinecap="round"
        transform="rotate(-35 32 32)"
      />

      {/* 3-vane rotary turbine core */}
      <g fill={isWatermark ? 'currentColor' : `url(#${coreId})`}>
        <path d="M32 15c5.8 0 10.6 4.2 10.8 9.2-3.4-1.8-7.4-1.4-10.8 1.5V15Z" />
        <path d="M46.7 40.5c-2.9 5-8.9 7.1-13.4 4.8 3.2-2.1 4.9-5.7 4.1-10l9.3 5.2Z" />
        <path d="M17.3 40.5 26.6 35.3c-.8 4.3.9 7.9 4.1 10-4.5 2.3-10.5.2-13.4-4.8Z" />
      </g>

      {/* Center axis hub */}
      <circle
        cx="32"
        cy="32"
        r="5.5"
        fill={isWatermark ? 'transparent' : '#050507'}
        stroke={isWatermark ? 'currentColor' : '#fbbf24'}
        strokeWidth="2.4"
      />
      <circle
        cx="32"
        cy="32"
        r="2"
        fill={isWatermark ? 'currentColor' : '#a78bfa'}
      />

      {/* Live status LED */}
      <circle
        cx="49.5"
        cy="14.5"
        r="2.6"
        fill={isWatermark ? 'currentColor' : '#fbbf24'}
      />
    </svg>
  );
};
