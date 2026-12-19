import React, { useState, useRef, useEffect } from 'react';
import { Check, ChevronRight } from 'lucide-react';

export interface MenuItemConfig {
  label?: string;
  shortcut?: string;
  hint?: string;
  checked?: boolean;
  isSeparator?: boolean;
  disabled?: boolean;
  action?: () => void;
  children?: MenuItemConfig[];
}

interface DropdownMenuProps {
  label: string;
  items: MenuItemConfig[];
}

export const DropdownMenu: React.FC<DropdownMenuProps> = ({ label, items }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [openSubIndex, setOpenSubIndex] = useState<number | null>(null);
  const [subPos, setSubPos] = useState<{ top: number; left: number }>({ top: 40, left: 260 });
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setOpenSubIndex(null);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const closeAll = () => {
    setIsOpen(false);
    setOpenSubIndex(null);
  };

  const openSubmenuAtElement = (idx: number, rowEl: HTMLElement) => {
    const rect = rowEl.getBoundingClientRect();
    const estimatedWidth = 280;
    const estimatedMaxHeight = Math.min(420, window.innerHeight - 24);
    const fitsRight = rect.right + 4 + estimatedWidth <= window.innerWidth - 8;
    const left = fitsRight
      ? rect.right + 4
      : Math.max(8, rect.left - estimatedWidth - 4);
    const top = Math.max(8, Math.min(rect.top - 4, window.innerHeight - estimatedMaxHeight - 8));
    setSubPos({ top, left });
    setOpenSubIndex(idx);
  };

  const renderItemRow = (
    item: MenuItemConfig,
    idx: number,
    options?: { isRootLevel?: boolean }
  ) => {
    if (item.isSeparator) {
      return (
        <div
          key={`sep-${idx}`}
          style={{
            height: '1px',
            backgroundColor: 'var(--border-secondary)',
            margin: '4px 6px',
          }}
        />
      );
    }

    const hasChildren = Boolean(item.children && item.children.length > 0);
    const isSubOpen = Boolean(options?.isRootLevel && hasChildren && openSubIndex === idx);

    return (
      <div
        key={`${item.label}-${idx}`}
        style={{ position: 'relative' }}
        onMouseEnter={(e) => {
          if (options?.isRootLevel) {
            if (hasChildren && !item.disabled) {
              openSubmenuAtElement(idx, e.currentTarget);
            } else {
              setOpenSubIndex(null);
            }
          }
        }}
      >
        <button
          type="button"
          disabled={item.disabled}
          onClick={(e) => {
            if (hasChildren) {
              if (options?.isRootLevel) {
                if (openSubIndex === idx) {
                  setOpenSubIndex(null);
                } else {
                  openSubmenuAtElement(idx, e.currentTarget.parentElement || e.currentTarget);
                }
              }
              return;
            }
            closeAll();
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
            color: item.disabled
              ? 'var(--text-disabled)'
              : isSubOpen
                ? 'var(--text-selected, var(--text-primary))'
                : 'var(--text-primary)',
            backgroundColor: isSubOpen ? 'var(--bg-selected)' : 'transparent',
            cursor: item.disabled ? 'not-allowed' : 'pointer',
            textAlign: 'left',
            gap: '12px',
          }}
          onMouseEnter={(e) => {
            if (!item.disabled) {
              e.currentTarget.style.backgroundColor = 'var(--bg-selected)';
              e.currentTarget.style.color = 'var(--text-selected, var(--text-primary))';
            }
          }}
          onMouseLeave={(e) => {
            if (!item.disabled && !isSubOpen) {
              e.currentTarget.style.backgroundColor = 'transparent';
              e.currentTarget.style.color = 'var(--text-primary)';
            }
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              minWidth: 0,
              flex: 1,
            }}
          >
            {item.checked !== undefined && (
              <span
                style={{
                  width: '14px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--accent-bright)',
                  flexShrink: 0,
                }}
              >
                {item.checked ? <Check size={13} strokeWidth={2.5} /> : null}
              </span>
            )}
            <span
              style={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {item.label}
            </span>
          </span>

          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
            {item.hint && (
              <span
                style={{
                  fontSize: '11px',
                  color: 'var(--text-muted)',
                  maxWidth: '120px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {item.hint}
              </span>
            )}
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
            {hasChildren && <ChevronRight size={13} style={{ color: 'var(--text-muted)' }} />}
          </span>
        </button>

        {isSubOpen && item.children && (
          <div
            style={{
              position: 'fixed',
              top: `${subPos.top}px`,
              left: `${subPos.left}px`,
              minWidth: '240px',
              maxWidth: '340px',
              maxHeight: 'min(420px, calc(100vh - 24px))',
              overflowY: 'auto',
              backgroundColor: 'var(--bg-panel)',
              border: '1px solid var(--border-primary)',
              boxShadow: '0 16px 42px rgba(0, 0, 0, 0.45)',
              borderRadius: '10px',
              zIndex: 1010,
              padding: '5px',
            }}
            className="animate-fadeIn"
          >
            {item.children.map((subItem, subIdx) => renderItemRow(subItem, subIdx))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div ref={menuRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev);
          setOpenSubIndex(null);
        }}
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
            minWidth: '278px',
            maxWidth: 'calc(100vw - 16px)',
            maxHeight: 'calc(100vh - 56px)',
            overflowY: 'auto',
            overflowX: 'visible',
            backgroundColor: 'var(--bg-panel)',
            border: '1px solid var(--border-primary)',
            boxShadow: '0 16px 42px rgba(0, 0, 0, 0.48)',
            borderRadius: '10px',
            zIndex: 1000,
            padding: '5px',
          }}
          className="animate-fadeIn"
        >
          {items.map((item, idx) => renderItemRow(item, idx, { isRootLevel: true }))}
        </div>
      )}
    </div>
  );
};
