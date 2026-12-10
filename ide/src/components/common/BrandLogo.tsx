import React from 'react';

interface BrandLogoProps {
  size?: number;
  variant?: 'default' | 'watermark';
  className?: string;
  style?: React.CSSProperties;
  title?: string;
}

/**
 * Replicates the CircuitForge emblem (public/circuitforge.svg) as a crisp,
 * resolution-independent React SVG component for Electron and web builds.
 */
export const CircuitForgeLogo: React.FC<BrandLogoProps> = ({
  size = 24,
  variant = 'default',
  className,
  style,
  title = 'CircuitForge',
}) => {
  const isWatermark = variant === 'watermark';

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
        opacity: isWatermark ? 0.22 : 1,
        ...style,
      }}
    >
      <title>{title}</title>
      <rect
        width="64"
        height="64"
        rx="14"
        fill={isWatermark ? 'transparent' : '#17191C'}
        stroke={isWatermark ? 'currentColor' : 'none'}
        strokeWidth={isWatermark ? 2 : 0}
      />
      <path
        d="M32 8 52 19.5v25L32 56 12 44.5v-25L32 8Z"
        fill="none"
        stroke={isWatermark ? 'currentColor' : '#4F9CF9'}
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path
        d="M21 32h22M32 21v22"
        fill="none"
        stroke={isWatermark ? 'currentColor' : '#FFC66D'}
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle
        cx="32"
        cy="32"
        r="7"
        fill={isWatermark ? 'var(--bg-main, #17191C)' : '#17191C'}
        stroke={isWatermark ? 'currentColor' : '#73DCA3'}
        strokeWidth="3"
      />
      <circle
        cx="32"
        cy="32"
        r="2.2"
        fill={isWatermark ? 'currentColor' : '#73DCA3'}
      />
    </svg>
  );
};
