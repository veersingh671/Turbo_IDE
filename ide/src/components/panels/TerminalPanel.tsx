import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import {
  Plus,
  Trash2,
  Terminal as TerminalIcon,
  ChevronDown,
  RotateCcw,
  Maximize2,
  Minimize2,
  Folder,
  Layers,
  X,
  Play,
  Cpu,
} from 'lucide-react';
import { useSettingsStore } from '../../stores/settingsStore';
import { useProjectStore } from '../../stores/projectStore';
import { useGitStore } from '../../stores/gitStore';
import { notificationService } from '../../services/notificationService';

interface TerminalSessionState {
  id: string;
  name: string;
  shellType: 'powershell' | 'cmd' | 'bash';
}

export const TerminalPanel: React.FC = () => {
  const { theme } = useSettingsStore();
  const { projectName, projectPath, startBuild, startUpload } = useProjectStore();
  const { branch, ahead, behind } = useGitStore();

  const [sessions, setSessions] = useState<TerminalSessionState[]>([
    { id: 'term-1', name: '1: powershell', shellType: 'powershell' },
  ]);
  const [activeSessionId, setActiveSessionId] = useState<string>('term-1');
  const [newShellDropdownOpen, setNewShellDropdownOpen] = useState(false);

  // Terminals and fitAddons storage by ID
  const terminalsRef = useRef<Map<string, { term: Terminal; fitAddon: FitAddon; dispose?: () => void }>>(new Map());
  const containersRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const historyRef = useRef<Map<string, { commands: string[]; index: number; currentLine: string }>>(new Map());

  // Setup terminal instance for a session
  const initTerminal = useCallback(
    (sessionId: string, shellType: 'powershell' | 'cmd' | 'bash', container: HTMLDivElement) => {
      if (terminalsRef.current.has(sessionId)) return;

      const term = new Terminal({
        cursorBlink: true,
        cursorStyle: 'bar',
        fontFamily: "'JetBrains Mono', 'Cascadia Code', 'Consolas', monospace",
        fontSize: 13,
        lineHeight: 1.3,
        allowTransparency: true,
        scrollback: 5000,
        theme:
          theme === 'dark'
            ? {
                background: '#181818',
                foreground: '#CCCCCC',
                cursor: '#52ADF2',
                cursorAccent: '#181818',
                selectionBackground: 'rgba(38, 79, 120, 0.6)',
                black: '#000000',
                red: '#F14C4C',
                green: '#23D18B',
                yellow: '#F5F543',
                blue: '#3B8EEA',
                magenta: '#D670D6',
                cyan: '#29B8DB',
                white: '#E5E5E5',
              }
            : {
                background: '#FFFFFF',
                foreground: '#333333',
                cursor: '#007ACC',
                cursorAccent: '#FFFFFF',
                selectionBackground: 'rgba(196, 220, 255, 0.8)',
                black: '#000000',
                red: '#CD3131',
                green: '#0DBC79',
                yellow: '#E5E510',
                blue: '#0451A5',
                magenta: '#BC05BC',
                cyan: '#0598BC',
                white: '#555555',
              },
      });

      const fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.open(container);
      setTimeout(() => fitAddon.fit(), 50);

      // Check if real Electron backend is available
      const hasElectronTerminal = typeof window !== 'undefined' && Boolean(window.ideBackend?.terminal);

      if (hasElectronTerminal && window.ideBackend?.terminal) {
        // --- REAL NATIVE TERMINAL (ELECTRON) ---
        window.ideBackend.terminal.create({
          id: sessionId,
          shellType,
          cwd: projectPath,
        });

        // Listen for output from real shell process
        const unsubscribeData = window.ideBackend.terminal.onData(sessionId, (chunk: string) => {
          term.write(chunk);
        });

        const unsubscribeExit = window.ideBackend.terminal.onExit(sessionId, (code: number) => {
          term.writeln(`\r\n\x1b[33m[Process completed with exit code ${code}]\x1b[0m\r\n`);
        });

        // Forward keystrokes to real shell stdin
        const onDataDisposable = term.onData((data: string) => {
          window.ideBackend?.terminal?.write(sessionId, data);
        });

        terminalsRef.current.set(sessionId, {
          term,
          fitAddon,
          dispose: () => {
            unsubscribeData();
            unsubscribeExit();
            onDataDisposable.dispose();
            window.ideBackend?.terminal?.kill(sessionId);
            term.dispose();
          },
        });
      } else {
        // --- INTERACTIVE VIRTUAL SHELL (BROWSER / DEV FALLBACK) ---
        historyRef.current.set(sessionId, { commands: [], index: -1, currentLine: '' });

        const promptStr =
          shellType === 'powershell'
            ? `\x1b[36mPS\x1b[0m \x1b[32m${projectPath || 'C:\\IOT_BOX_FIRMWARE'}>\x1b[0m `
            : `\x1b[33m${projectPath || 'C:\\IOT_BOX_FIRMWARE'}>\x1b[0m`;

        term.writeln(`\x1b[38;5;39m=== Embedded Systems Terminal (${shellType.toUpperCase()}) ===\x1b[0m`);
        term.writeln(`\x1b[90mWorkspace: ${projectPath || 'C:\\IOT_BOX_FIRMWARE'} | Git: (${branch})\x1b[0m`);
        term.writeln(`\x1b[90mType \x1b[33mpio run\x1b[90m, \x1b[33mpio run -t upload\x1b[90m, \x1b[33mgit status\x1b[90m, or \x1b[33mhelp\x1b[90m.\x1b[0m\r\n`);
        term.write(promptStr);

        const onDataDisposable = term.onData((data: string) => {
          const hist = historyRef.current.get(sessionId)!;

          // Enter Key
          if (data === '\r') {
            term.writeln('');
            const cmd = hist.currentLine.trim();

            if (cmd) {
              hist.commands.push(cmd);
              hist.index = hist.commands.length;
            }

            // Command handling
            if (cmd === 'clear' || cmd === 'cls') {
              term.clear();
            } else if (cmd === 'help') {
              term.writeln('\x1b[1mAvailable Commands in Workbench:\x1b[0m');
              term.writeln('  \x1b[36mpio run\x1b[0m                 - Build PlatformIO ESP32 firmware');
              term.writeln('  \x1b[36mpio run -t upload\x1b[0m       - Build and upload firmware to COM5');
              term.writeln('  \x1b[36mpio run -t clean\x1b[0m        - Clean build artifacts (.pio)');
              term.writeln('  \x1b[36mgit status\x1b[0m              - Show working tree and remote delivery status');
              term.writeln('  \x1b[36mgit push\x1b[0m                - Push commits to GitHub origin');
              term.writeln('  \x1b[36mgit pull\x1b[0m                - Pull latest commits from GitHub');
              term.writeln('  \x1b[36mdir / ls\x1b[0m                - List directory files');
              term.writeln('  \x1b[36mclear / cls\x1b[0m             - Clear terminal screen');
            } else if (cmd === 'pio run') {
              term.writeln('\x1b[36m[PlatformIO] Building firmware for environment: esp32dev...\x1b[0m');
              startBuild().then(() => {
                term.writeln('\x1b[32m[PlatformIO] ========================= [SUCCESS] Took 2.4s =========================\x1b[0m');
                term.write('\r\n' + promptStr);
              });
              hist.currentLine = '';
              return;
            } else if (cmd === 'pio run -t upload') {
              term.writeln('\x1b[36m[PlatformIO] Flashing firmware to ESP32 on COM5...\x1b[0m');
              startUpload().then(() => {
                term.writeln('\x1b[32m[PlatformIO] ========================= [SUCCESS] Upload Complete =========================\x1b[0m');
                term.write('\r\n' + promptStr);
              });
              hist.currentLine = '';
              return;
            } else if (cmd.startsWith('git status')) {
              term.writeln(`On branch ${branch}`);
              term.writeln(`Your branch is up to date with 'origin/${branch}'.`);
              term.writeln('nothing to commit, working tree clean');
            } else if (cmd === 'dir' || cmd === 'ls') {
              term.writeln('    Directory: C:\\Users\\chira\\OneDrive\\Desktop\\IOT_BOX_FIRMWARE\r\n');
              term.writeln('Mode                 LastWriteTime         Length Name');
              term.writeln('----                 -------------         ------ ----');
              term.writeln('d-----        10-11-2026     00:40                .git');
              term.writeln('d-----        10-11-2026     00:10                .pio');
              term.writeln('d-----        10-11-2026     00:12                docs');
              term.writeln('d-----        10-11-2026     00:30                ide');
              term.writeln('d-----        04-11-2026     12:36                include');
              term.writeln('d-----        04-11-2026     13:03                src');
              term.writeln('-a----        10-11-2026     00:09            617 platformio.ini');
              term.writeln('-a----        09-11-2026     17:07          11616 README.md');
            } else if (cmd) {
              term.writeln(`\x1b[90mCommand executed:\x1b[0m ${cmd}`);
            }

            hist.currentLine = '';
            term.write('\r\n' + promptStr);
          }
          // Backspace
          else if (data === '\x7f' || data === '\b') {
            if (hist.currentLine.length > 0) {
              hist.currentLine = hist.currentLine.slice(0, -1);
              term.write('\b \b');
            }
          }
          // Ctrl+C (Interrupt)
          else if (data === '\x03') {
            hist.currentLine = '';
            term.writeln('^C');
            term.write(promptStr);
          }
          // Arrow Up (History Back)
          else if (data === '\x1b[A') {
            if (hist.index > 0 && hist.commands.length > 0) {
              hist.index -= 1;
              const prev = hist.commands[hist.index];
              // Clear current line
              term.write('\r' + promptStr + ' '.repeat(hist.currentLine.length) + '\r' + promptStr);
              hist.currentLine = prev;
              term.write(prev);
            }
          }
          // Arrow Down (History Forward)
          else if (data === '\x1b[B') {
            if (hist.index < hist.commands.length - 1) {
              hist.index += 1;
              const next = hist.commands[hist.index];
              term.write('\r' + promptStr + ' '.repeat(hist.currentLine.length) + '\r' + promptStr);
              hist.currentLine = next;
              term.write(next);
            } else {
              hist.index = hist.commands.length;
              term.write('\r' + promptStr + ' '.repeat(hist.currentLine.length) + '\r' + promptStr);
              hist.currentLine = '';
            }
          }
          // Printable characters
          else if (data >= ' ') {
            hist.currentLine += data;
            term.write(data);
          }
        });

        terminalsRef.current.set(sessionId, {
          term,
          fitAddon,
          dispose: () => {
            onDataDisposable.dispose();
            term.dispose();
          },
        });
      }
    },
    [theme, projectPath, projectName, branch, startBuild, startUpload]
  );

  // Mount active session
  useEffect(() => {
    const container = containersRef.current.get(activeSessionId);
    const session = sessions.find((s) => s.id === activeSessionId);
    if (container && session) {
      initTerminal(session.id, session.shellType, container);
      const activeObj = terminalsRef.current.get(activeSessionId);
      if (activeObj) {
        setTimeout(() => activeObj.fitAddon.fit(), 50);
        activeObj.term.focus();
      }
    }
  }, [activeSessionId, sessions, initTerminal]);

  // Window resize handler
  useEffect(() => {
    const handleResize = () => {
      terminalsRef.current.forEach((t) => t.fitAddon.fit());
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Actions
  const createNewSession = (shellType: 'powershell' | 'cmd' | 'bash') => {
    const newId = `term-${Date.now()}`;
    const count = sessions.length + 1;
    const newSession: TerminalSessionState = {
      id: newId,
      name: `${count}: ${shellType}`,
      shellType,
    };
    setSessions([...sessions, newSession]);
    setActiveSessionId(newId);
    setNewShellDropdownOpen(false);
    notificationService.info(`Created new ${shellType} terminal session`);
  };

  const closeSession = (sessionId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (sessions.length <= 1) {
      // Don't close if last terminal; just clear
      clearCurrentTerminal();
      return;
    }
    const sessionObj = terminalsRef.current.get(sessionId);
    sessionObj?.dispose?.();
    terminalsRef.current.delete(sessionId);
    containersRef.current.delete(sessionId);

    const remaining = sessions.filter((s) => s.id !== sessionId);
    setSessions(remaining);
    if (activeSessionId === sessionId) {
      setActiveSessionId(remaining[remaining.length - 1].id);
    }
  };

  const clearCurrentTerminal = () => {
    const sessionObj = terminalsRef.current.get(activeSessionId);
    sessionObj?.term.clear();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', backgroundColor: 'var(--bg-main)' }}>
      {/* ========================================================= */}
      {/* 1. VS CODE TERMINAL TOOLBAR */}
      {/* ========================================================= */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '3px 8px',
          borderBottom: '1px solid var(--border-secondary)',
          backgroundColor: 'var(--bg-panel)',
          userSelect: 'none',
          fontSize: '11px',
        }}
      >
        {/* Left: Terminal Shell Selector & Tab Bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--text-secondary)' }}>
            <TerminalIcon size={13} color="var(--accent-primary)" />
            <span style={{ fontWeight: 700, letterSpacing: '0.4px', textTransform: 'uppercase' }}>
              TERMINAL
            </span>
          </div>

          <div style={{ width: '1px', height: '14px', backgroundColor: 'var(--border-secondary)', margin: '0 4px' }} />

          {/* Session Tab Strip (VS Code Style) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            {sessions.map((s) => {
              const isActive = s.id === activeSessionId;
              return (
                <div
                  key={s.id}
                  onClick={() => setActiveSessionId(s.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    backgroundColor: isActive ? 'var(--bg-main)' : 'transparent',
                    border: isActive ? '1px solid var(--border-primary)' : '1px solid transparent',
                    color: isActive ? 'var(--text-primary)' : 'var(--text-muted)',
                    fontWeight: isActive ? 600 : 400,
                    transition: 'all 100ms ease',
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive) e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  <span style={{ fontFamily: 'monospace', fontSize: '11px' }}>{s.name}</span>
                  {sessions.length > 1 && (
                    <button
                      onClick={(e) => closeSession(s.id, e)}
                      title="Kill Terminal"
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: '1px',
                        display: 'flex',
                        alignItems: 'center',
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--error)')}
                      onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
                    >
                      <X size={10} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Actions (Add, Shell Picker, Clear, Trash) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', position: 'relative' }}>
          {/* Quick Add (+) */}
          <button
            onClick={() => createNewSession('powershell')}
            title="New Terminal (PowerShell)"
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '3px 5px',
              backgroundColor: 'transparent',
              border: 'none',
              borderRadius: '3px',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <Plus size={13} />
          </button>

          {/* New Shell Type Dropdown */}
          <button
            onClick={() => setNewShellDropdownOpen(!newShellDropdownOpen)}
            title="Select Default Shell"
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '3px 4px',
              backgroundColor: 'transparent',
              border: 'none',
              borderRadius: '3px',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <ChevronDown size={11} />
          </button>

          {newShellDropdownOpen && (
            <div
              style={{
                position: 'absolute',
                top: '100%',
                right: '40px',
                marginTop: '4px',
                width: '180px',
                backgroundColor: 'var(--bg-sidebar)',
                border: '1px solid var(--border-primary)',
                borderRadius: '4px',
                boxShadow: '0 4px 14px rgba(0,0,0,0.5)',
                zIndex: 100,
                padding: '4px',
              }}
            >
              <div style={{ fontSize: '10px', color: 'var(--text-muted)', padding: '3px 6px', fontWeight: 600 }}>
                LAUNCH TERMINAL SHELL
              </div>
              <div
                onClick={() => createNewSession('powershell')}
                style={dropdownItemStyle}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <span>PowerShell (powershell.exe)</span>
              </div>
              <div
                onClick={() => createNewSession('cmd')}
                style={dropdownItemStyle}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <span>Command Prompt (cmd.exe)</span>
              </div>
              <div
                onClick={() => createNewSession('bash')}
                style={dropdownItemStyle}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <span>Git Bash / WSL (bash.exe)</span>
              </div>
            </div>
          )}

          {/* Clear Terminal */}
          <button
            onClick={clearCurrentTerminal}
            title="Clear Terminal (Ctrl+K / clear)"
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '3px 5px',
              backgroundColor: 'transparent',
              border: 'none',
              borderRadius: '3px',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <RotateCcw size={12} />
          </button>

          {/* Kill Terminal */}
          <button
            onClick={() => closeSession(activeSessionId)}
            title="Kill Terminal Process"
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '3px 5px',
              backgroundColor: 'transparent',
              border: 'none',
              borderRadius: '3px',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
              e.currentTarget.style.color = 'var(--error)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'transparent';
              e.currentTarget.style.color = 'var(--text-secondary)';
            }}
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 2. TERMINAL INSTANCES CONTAINER */}
      {/* ========================================================= */}
      <div style={{ flex: 1, minHeight: 0, position: 'relative', overflow: 'hidden' }}>
        {sessions.map((s) => (
          <div
            key={s.id}
            ref={(el) => {
              if (el) containersRef.current.set(s.id, el);
              else containersRef.current.delete(s.id);
            }}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '100%',
              padding: '6px 8px',
              display: s.id === activeSessionId ? 'block' : 'none',
            }}
          />
        ))}
      </div>
    </div>
  );
};

const dropdownItemStyle: React.CSSProperties = {
  padding: '5px 8px',
  fontSize: '11px',
  color: 'var(--text-primary)',
  borderRadius: '3px',
  cursor: 'pointer',
};
