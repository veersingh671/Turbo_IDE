import React from 'react';

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: React.ReactNode;
  title: string;
  size?: 'sm' | 'md' | 'lg';
  active?: boolean;
}

export const IconButton: React.FC<IconButtonProps> = ({
  icon,
  title,
  size = 'md',
  active = false,
  disabled,
  style,
  className = '',
  ...props
}) => {
  const getDimensions = () => {
    switch (size) {
      case 'sm':
        return { width: '22px', height: '22px' };
      case 'lg':
        return { width: '32px', height: '32px' };
      case 'md':
      default:
        return { width: '26px', height: '26px' };
    }
  };

  return (
    <button
      title={title}
      disabled={disabled}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        borderRadius: 'var(--radius-small)',
        backgroundColor: active ? 'var(--bg-hover)' : 'transparent',
        color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
        border: 'none',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.4 : 1,
        transition: 'background-color 150ms ease, color 150ms ease',
        ...getDimensions(),
        ...style,
      }}
      className={`hover-highlight ${className}`}
      onMouseEnter={(e) => {
        if (!active && !disabled) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
        if (!active && !disabled) e.currentTarget.style.color = 'var(--text-primary)';
      }}
      onMouseLeave={(e) => {
        if (!active && !disabled) e.currentTarget.style.backgroundColor = 'transparent';
        if (!active && !disabled) e.currentTarget.style.color = 'var(--text-secondary)';
      }}
      {...props}
    >
      {icon}
    </button>
  );
};
