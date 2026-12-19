import React from 'react';

interface BrandLogoProps {
  size?: number;
  variant?: 'default' | 'mark' | 'watermark';
  className?: string;
  style?: React.CSSProperties;
  title?: string;
}

/**
 * Turbo IDE Emblem:
 * High-contrast T-bolt monogram inside a rounded obsidian badge.
 */
export const TurboIdeLogo: React.FC<BrandLogoProps> = ({
  size = 24,
  variant = 'default',
  className,
  style,
  title = 'Turbo IDE',
}) => {
  const isWatermark = variant === 'watermark';
  const isMark = variant === 'mark';
  const markFill = isWatermark || isMark ? 'currentColor' : '#ffffff';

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

      {!isMark && (
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="14"
          fill={isWatermark ? 'transparent' : '#050507'}
          stroke={isWatermark ? 'currentColor' : '#222531'}
          strokeWidth="1.6"
        />
      )}

      <polygon
        fill={markFill}
        points="15.6,16.0 55.3,16.0 48.4,22.9 35.8,22.9 23.7,35.8 28.1,22.9 8.7,22.9"
      />
      <polygon fill={markFill} points="32.3,29.0 40.3,29.0 21.1,47.9" />
    </svg>
  );
};
