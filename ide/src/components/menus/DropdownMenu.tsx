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
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        style={{
          padding: '4px 9px',
          fontSize: '12.5px',
          fontWeight: isOpen ? 600 : 500,
          color: isOpen ? 'var(--text-primary)' : 'var(--text-secondary)',
          backgroundColor: isOpen ? 'var(--bg-hover)' : 'transparent',
          borderRadius: '7px',
          height: '27px',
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
            top: '33px',
            left: '0px',
            minWidth: '248px',
            maxWidth: 'calc(100vw - 16px)',
            maxHeight: 'calc(100vh - 56px)',
            overflowY: 'auto',
            backgroundColor: 'var(--bg-panel)',
            border: '1px solid var(--border-primary)',
            boxShadow: '0 16px 42px rgba(0, 0, 0, 0.48)',
            borderRadius: '10px',
            zIndex: 1000,
            padding: '5px',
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
                    margin: '4px 6px',
                  }}
                />
              );
            }

            return (
              <button
                key={idx}
                type="button"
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
                  padding: '6px 10px',
                  borderRadius: '6px',
                  fontSize: '12.5px',
                  color: item.disabled ? 'var(--text-disabled)' : 'var(--text-primary)',
                  backgroundColor: 'transparent',
                  cursor: item.disabled ? 'not-allowed' : 'pointer',
                  textAlign: 'left',
                  gap: '14px',
                }}
                onMouseEnter={(e) => {
                  if (!item.disabled) {
                    e.currentTarget.style.backgroundColor = 'var(--bg-selected)';
                    e.currentTarget.style.color = 'var(--text-selected, var(--text-primary))';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!item.disabled) {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.color = 'var(--text-primary)';
                  }
                }}
              >
                <span>{item.label}</span>
                {item.shortcut && (
                  <kbd
                    style={{
                      fontFamily: 'var(--font-ui)',
                      fontSize: '10.5px',
                      color: 'var(--text-muted)',
                      backgroundColor: 'var(--bg-main)',
                      border: '1px solid var(--border-secondary)',
                      borderRadius: '4px',
                      padding: '1px 5px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.shortcut}
                  </kbd>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
