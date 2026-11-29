import React, { useState, useRef, useEffect } from 'react';

export interface MenuItemConfig {
  label?: string;
  shortcut?: string;
  isSeparator?: boolean;
  disabled?: boolean;
  action?: () => void;
}

interface DropdownMenuProps {
  label: string;
  items: MenuItemConfig[];
}

export const DropdownMenu: React.FC<DropdownMenuProps> = ({ label, items }) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  return (
    <div ref={menuRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        style={{
          padding: '4px 10px',
          fontSize: '13px',
          color: isOpen ? 'var(--text-primary)' : 'var(--text-secondary)',
          backgroundColor: isOpen ? 'var(--bg-hover)' : 'transparent',
          borderRadius: 'var(--radius-small)',
          height: '28px',
          display: 'inline-flex',
          alignItems: 'center',
          transition: 'all 120ms ease',
        }}
        onMouseEnter={(e) => {
          if (!isOpen) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
        }}
        onMouseLeave={(e) => {
          if (!isOpen) e.currentTarget.style.backgroundColor = 'transparent';
        }}
      >
        {label}
      </button>

      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: '32px',
            left: '0px',
            minWidth: '220px',
            backgroundColor: 'var(--bg-sidebar)',
            border: '1px solid var(--border-primary)',
            boxShadow: '0 6px 20px rgba(0, 0, 0, 0.45)',
            borderRadius: 'var(--radius-small)',
            zIndex: 1000,
            padding: '5px 0',
          }}
          className="animate-fadeIn"
        >
          {items.map((item, idx) => {
            if (item.isSeparator) {
              return (
                <div
                  key={idx}
                  style={{
                    height: '1px',
                    backgroundColor: 'var(--border-secondary)',
                    margin: '4px 0',
                  }}
                />
              );
            }

            return (
              <button
                key={idx}
                disabled={item.disabled}
                onClick={() => {
                  setIsOpen(false);
                  if (item.action) item.action();
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 14px',
                  fontSize: '13px',
                  color: item.disabled ? 'var(--text-disabled)' : 'var(--text-primary)',
                  backgroundColor: 'transparent',
                  cursor: item.disabled ? 'not-allowed' : 'pointer',
                  textAlign: 'left',
                }}
                onMouseEnter={(e) => {
                  if (!item.disabled) e.currentTarget.style.backgroundColor = 'var(--accent-primary)';
                }}
                onMouseLeave={(e) => {
                  if (!item.disabled) e.currentTarget.style.backgroundColor = 'transparent';
                }}
              >
                <span>{item.label}</span>
                {item.shortcut && (
                  <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginLeft: '16px' }}>
                    {item.shortcut}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
