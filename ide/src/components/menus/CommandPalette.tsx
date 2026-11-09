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
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        zIndex: 9999,
        display: 'flex',
        justifyContent: 'center',
        paddingTop: '60px',
      }}
      onClick={() => setCommandPaletteOpen(false)}
    >
      <div
        style={{
          width: '600px',
          maxHeight: '420px',
          backgroundColor: 'var(--bg-sidebar)',
          border: '1px solid var(--border-primary)',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.6)',
          borderRadius: 'var(--radius-medium)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
        className="animate-fadeIn"
      >
        {/* Search header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            padding: '8px 12px',
            borderBottom: '1px solid var(--border-primary)',
            gap: '8px',
          }}
        >
          <Search size={16} color="var(--text-secondary)" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a command or search..."
            style={{
              flex: 1,
              backgroundColor: 'transparent',
              border: 'none',
              outline: 'none',
              fontSize: '13px',
              color: 'var(--text-primary)',
            }}
          />
        </div>

        {/* Command list */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '4px' }}>
          {filteredCommands.length === 0 ? (
            <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-muted)' }}>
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
                    padding: '6px 12px',
                    borderRadius: 'var(--radius-small)',
                    backgroundColor: isSelected ? 'var(--bg-selected)' : 'transparent',
                    color: isSelected ? '#ffffff' : 'var(--text-primary)',
                    cursor: 'pointer',
                    fontSize: '13px',
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span
                      style={{
                        fontSize: '11px',
                        color: isSelected ? 'rgba(255, 255, 255, 0.7)' : 'var(--text-muted)',
                        textTransform: 'uppercase',
                        fontWeight: 600,
                      }}
                    >
                      {cmd.category}
                    </span>
                    <span>{cmd.title}</span>
                  </div>
                  {cmd.shortcut && (
                    <span
                      style={{
                        fontSize: '11px',
                        color: isSelected ? 'rgba(255, 255, 255, 0.8)' : 'var(--text-muted)',
                        backgroundColor: isSelected ? 'rgba(255, 255, 255, 0.15)' : 'var(--bg-hover)',
                        padding: '2px 6px',
                        borderRadius: '3px',
                      }}
                    >
                      {cmd.shortcut}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
