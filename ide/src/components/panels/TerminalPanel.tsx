import React, { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { Plus, Trash2 } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { useProjectStore } from '../../stores/projectStore';
import { useSettingsStore } from '../../stores/settingsStore';

export const TerminalPanel: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const currentLineRef = useRef<string>('');
  const { startBuild, startUpload } = useProjectStore();
  const { theme } = useSettingsStore();

  useEffect(() => {
    if (!containerRef.current) return;

    const term = new Terminal({
      cursorBlink: true,
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: 13,
      lineHeight: 1.3,
      theme:
        theme === 'dark'
          ? {
              background: '#181818',
              foreground: '#d4d4d4',
              cursor: '#007acc',
              selectionBackground: '#264f78',
            }
          : {
              background: '#f8f8f8',
              foreground: '#333333',
              cursor: '#007acc',
              selectionBackground: '#c4dcff',
            },
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(containerRef.current);
    fitAddon.fit();

    termRef.current = term;
    fitAddonRef.current = fitAddon;

    term.writeln('\x1b[38;5;39mPlatformIO Interactive Terminal v6.1.16\x1b[0m');
    term.writeln('Type \x1b[33mpio run\x1b[0m to build, or \x1b[33mpio run -t upload\x1b[0m to upload.');
    term.write('\r\n\x1b[32mPS C:\\Users\\chira\\IOT_BOX_FIRMWARE>\x1b[0m ');

    term.onData((data) => {
      // Enter key
      if (data === '\r') {
        const cmd = currentLineRef.current.trim();
        term.writeln('');

        if (cmd === 'pio run') {
          term.writeln('\x1b[36m[PlatformIO] Starting build for esp32dev...\x1b[0m');
          startBuild().then(() => {
            term.writeln('\x1b[32m[PlatformIO] Build Succeeded (2.4s)\x1b[0m');
            term.write('\r\n\x1b[32mPS C:\\Users\\chira\\IOT_BOX_FIRMWARE>\x1b[0m ');
          });
        } else if (cmd === 'pio run -t upload') {
          term.writeln('\x1b[36m[PlatformIO] Flashing firmware to ESP32...\x1b[0m');
          startUpload().then(() => {
            term.writeln('\x1b[32m[PlatformIO] Flashed successfully!\x1b[0m');
            term.write('\r\n\x1b[32mPS C:\\Users\\chira\\IOT_BOX_FIRMWARE>\x1b[0m ');
          });
        } else if (cmd === 'clear' || cmd === 'cls') {
          term.clear();
          term.write('\x1b[32mPS C:\\Users\\chira\\IOT_BOX_FIRMWARE>\x1b[0m ');
        } else if (cmd.length > 0) {
          term.writeln(`Executed: ${cmd}`);
          term.write('\r\n\x1b[32mPS C:\\Users\\chira\\IOT_BOX_FIRMWARE>\x1b[0m ');
        } else {
          term.write('\x1b[32mPS C:\\Users\\chira\\IOT_BOX_FIRMWARE>\x1b[0m ');
        }
        currentLineRef.current = '';
      }
      // Backspace
      else if (data === '\x7f' || data === '\b') {
        if (currentLineRef.current.length > 0) {
          currentLineRef.current = currentLineRef.current.slice(0, -1);
          term.write('\b \b');
        }
      }
      // Printable char
      else if (data >= ' ') {
        currentLineRef.current += data;
        term.write(data);
      }
    });

    const handleResize = () => fitAddon.fit();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      term.dispose();
    };
  }, [theme]);

  const handleClear = () => {
    termRef.current?.clear();
    termRef.current?.write('\x1b[32mPS C:\\Users\\chira\\IOT_BOX_FIRMWARE>\x1b[0m ');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '2px 10px',
          borderBottom: '1px solid var(--border-secondary)',
          backgroundColor: 'var(--bg-panel)',
        }}
      >
        <div style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600 }}>
          TERMINAL: 1: powershell (PlatformIO CLI)
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <IconButton size="sm" title="New Terminal" icon={<Plus size={13} />} onClick={() => {}} />
          <IconButton size="sm" title="Clear Terminal" icon={<Trash2 size={13} />} onClick={handleClear} />
        </div>
      </div>
      <div ref={containerRef} style={{ flex: 1, minHeight: 0, padding: '4px' }} />
    </div>
  );
};
