import React, { useState, useEffect, useRef } from 'react';
import { Search } from 'lucide-react';
import { useAppStore } from '../../stores/appStore';
import { getCommandRegistry } from '../../services/commandService';
import { CommandItem } from '../../types/workbench';

export const CommandPalette: React.FC = () => {
  const { commandPaletteOpen, setCommandPaletteOpen } = useAppStore();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const commands = getCommandRegistry();

  const filteredCommands = commands.filter((cmd) => {
    const q = query.toLowerCase().trim();
    return (
      cmd.title.toLowerCase().includes(q) ||
      cmd.category.toLowerCase().includes(q) ||
      (cmd.shortcut && cmd.shortcut.toLowerCase().includes(q))
    );
  });

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [commandPaletteOpen]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const executeSelected = (cmd: CommandItem) => {
    setCommandPaletteOpen(false);
    cmd.action();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setCommandPaletteOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, filteredCommands.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        prev === 0 ? filteredCommands.length - 1 : prev - 1
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredCommands[selectedIndex]) {
        executeSelected(filteredCommands[selectedIndex]);
      }
    }
  };

  if (!commandPaletteOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(4, 6, 10, 0.78)',
        zIndex: 9999,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
        paddingTop: '68px',
      }}
      onClick={() => setCommandPaletteOpen(false)}
    >
      <div
        style={{
          width: 'min(640px, calc(100vw - 32px))',
          maxHeight: 'min(460px, calc(100vh - 96px))',
          backgroundColor: 'var(--bg-panel)',
          border: '1px solid var(--border-primary)',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.6)',
          borderRadius: '14px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
        className="animate-fadeIn"
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            padding: '12px 16px',
            borderBottom: '1px solid var(--border-secondary)',
            gap: '10px',
            backgroundColor: 'var(--bg-sidebar)',
          }}
        >
          <Search size={17} style={{ color: 'var(--accent-bright)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a command or search actions..."
            style={{
              flex: 1,
              minWidth: 0,
              backgroundColor: 'transparent',
              border: 'none',
              outline: 'none',
              fontSize: '14px',
              color: 'var(--text-primary)',
            }}
          />
          <span
            style={{
              fontSize: '10.5px',
              fontWeight: 600,
              color: 'var(--text-muted)',
              backgroundColor: 'var(--bg-main)',
              border: '1px solid var(--border-secondary)',
              borderRadius: '999px',
              padding: '2px 7px',
              whiteSpace: 'nowrap',
            }}
          >
            {filteredCommands.length}
          </span>
          <kbd
            style={{
              fontFamily: 'var(--font-ui)',
              fontSize: '10.5px',
              color: 'var(--text-muted)',
              backgroundColor: 'var(--bg-main)',
              border: '1px solid var(--border-secondary)',
              borderRadius: '5px',
              padding: '2px 6px',
            }}
          >
            ESC
          </kbd>
        </div>

        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '6px' }}>
          {filteredCommands.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13.5px' }}>
              No commands found matching "{query}"
            </div>
          ) : (
            filteredCommands.map((cmd, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <div
                  key={cmd.id}
                  onClick={() => executeSelected(cmd)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    backgroundColor: isSelected
                      ? 'color-mix(in srgb, var(--accent-bright) 15%, var(--bg-selected))'
                      : 'transparent',
                    border: isSelected
                      ? '1px solid color-mix(in srgb, var(--accent-bright) 38%, transparent)'
                      : '1px solid transparent',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    fontSize: '13px',
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                    <span
                      style={{
                        fontSize: '10px',
                        color: isSelected ? 'var(--accent-bright)' : 'var(--text-muted)',
                        backgroundColor: 'var(--bg-main)',
                        border: '1px solid var(--border-secondary)',
                        borderRadius: '999px',
                        padding: '1px 7px',
                        textTransform: 'uppercase',
                        fontWeight: 700,
                        letterSpacing: '0.05em',
                        flexShrink: 0,
                      }}
                    >
                      {cmd.category}
                    </span>
                    <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cmd.title}</span>
                  </div>
                  {cmd.shortcut && (
                    <kbd
                      style={{
                        fontFamily: 'var(--font-ui)',
                        fontSize: '11px',
                        color: 'var(--text-secondary)',
                        backgroundColor: 'var(--bg-main)',
                        border: '1px solid var(--border-secondary)',
                        padding: '2px 7px',
                        borderRadius: '5px',
                        fontWeight: 500,
                        flexShrink: 0,
                      }}
                    >
                      {cmd.shortcut}
                    </kbd>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '7px 14px',
            borderTop: '1px solid var(--border-secondary)',
            backgroundColor: 'var(--bg-sidebar)',
            color: 'var(--text-muted)',
            fontSize: '11px',
          }}
        >
          <span>↑↓ Navigate · ↵ Execute · Esc Dismiss</span>
          <span>Turbo Command Deck</span>
        </div>
      </div>
    </div>
  );
};
