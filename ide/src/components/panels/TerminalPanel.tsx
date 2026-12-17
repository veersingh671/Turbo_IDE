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
  X,
  Play,
  Zap,
  Radio,
  Sparkles,
  GitBranch,
  Package,
  HelpCircle,
  Copy,
  Clipboard,
} from 'lucide-react';
import { useSettingsStore } from '../../stores/settingsStore';
import { useProjectStore } from '../../stores/projectStore';
import { useGitStore } from '../../stores/gitStore';
import { useAppStore } from '../../stores/appStore';
import { notificationService } from '../../services/notificationService';

export type ShellType = 'powershell' | 'cmd' | 'bash' | 'turbo';

interface TerminalSessionState {
  id: string;
  name: string;
  shellType: ShellType;
}

export const TerminalPanel: React.FC = () => {
  const { theme } = useSettingsStore();
  const { projectName, projectPath, startBuild, startUpload } = useProjectStore();
  const { branch } = useGitStore();
  const { bottomPanelVisible, toggleBottomPanel } = useAppStore();

  const [sessions, setSessions] = useState<TerminalSessionState[]>([
    { id: 'term-1', name: '1: PowerShell', shellType: 'powershell' },
  ]);
  const [activeSessionId, setActiveSessionId] = useState<string>('term-1');
  const [newShellDropdownOpen, setNewShellDropdownOpen] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [ptyAvailable, setPtyAvailable] = useState<boolean | null>(null);
  const [availableShells, setAvailableShells] = useState({
    powershell: true,
    cmd: true,
    bash: true,
  });

  useEffect(() => {
    window.ideBackend?.terminal?.getCapabilities?.().then((caps) => {
      if (caps?.success) {
        setPtyAvailable(caps.ptyAvailable);
        setAvailableShells(caps.shellTypes);
      }
    }).catch(() => {});
  }, []);

  // Terminals and fitAddons storage by ID
  const terminalsRef = useRef<Map<string, { term: Terminal; fitAddon: FitAddon; dispose?: () => void }>>(new Map());
  const containersRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const pendingCommandsRef = useRef<string[]>([]);
  const historyRef = useRef<Map<string, { commands: string[]; index: number; currentLine: string }>>(new Map());

  // Setup terminal instance for a session
  const initTerminal = useCallback(
    (sessionId: string, shellType: ShellType, container: HTMLDivElement) => {
      if (terminalsRef.current.has(sessionId)) return;

      const isDark = theme === 'dark';
      const term = new Terminal({
        cursorBlink: true,
        cursorStyle: 'bar',
        fontFamily: "'Cascadia Code', 'Cascadia Mono', Consolas, 'Courier New', monospace",
        fontSize: 14,
        lineHeight: 1.4,
        allowTransparency: true,
        scrollback: 10000,
        theme: theme === 'darcula'
          ? {
              background: '#242424',
              foreground: '#CCCCCC',
              cursor: '#BBBBBB',
              cursorAccent: '#242424',
              selectionBackground: '#204182CC',
              selectionForeground: '#FFFFFF',
              black: '#1E1E1E',
              red: '#BC3F3C',
              green: '#6A8759',
              yellow: '#CC8242',
              blue: '#7A9EC2',
              magenta: '#9E7BB0',
              cyan: '#59A5B3',
              white: '#CCCCCC',
              brightBlack: '#707070',
              brightRed: '#E06C75',
              brightGreen: '#A5C261',
              brightYellow: '#FFC66D',
              brightBlue: '#7A9EC2',
              brightMagenta: '#BFA4D4',
              brightCyan: '#60C4D8',
              brightWhite: '#FFFFFF',
            }
          : isDark
          ? {
              background: '#141414',
              foreground: '#E0E0E0',
              cursor: '#52ADF2',
              cursorAccent: '#141414',
              selectionBackground: 'rgba(38, 79, 120, 0.65)',
              selectionForeground: '#FFFFFF',
              black: '#1E1E1E',
              red: '#F14C4C',
              green: '#23D18B',
              yellow: '#F5F543',
              blue: '#3B8EEA',
              magenta: '#D670D6',
              cyan: '#29B8DB',
              white: '#E5E5E5',
              brightBlack: '#666666',
              brightRed: '#F48771',
              brightGreen: '#4EC9B0',
              brightYellow: '#DCDCAA',
              brightBlue: '#569CD6',
              brightMagenta: '#C586C0',
              brightCyan: '#4FC1FF',
              brightWhite: '#FFFFFF',
            }
          : {
              background: '#FFFFFF',
              foreground: '#24292E',
              cursor: '#007ACC',
              cursorAccent: '#FFFFFF',
              selectionBackground: 'rgba(196, 220, 255, 0.8)',
              selectionForeground: '#000000',
              black: '#000000',
              red: '#D73A49',
              green: '#28A745',
              yellow: '#B08800',
              blue: '#0366D6',
              magenta: '#6F42C1',
              cyan: '#1B7C83',
              white: '#6A737D',
            },
      });

      const fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.open(container);

      // Handle custom keys (Copy / Paste)
      term.attachCustomKeyEventHandler((event: KeyboardEvent) => {
        // Ctrl+Shift+C or Ctrl+C when there's an active text selection -> Copy to Clipboard
        if ((event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 'c') ||
            (event.ctrlKey && event.key.toLowerCase() === 'c' && term.hasSelection())) {
          const sel = term.getSelection();
          if (sel) {
            navigator.clipboard.writeText(sel);
            return false;
          }
        }
        // Ctrl+Shift+V or Ctrl+V -> Paste from Clipboard
        if ((event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 'v') ||
            (event.ctrlKey && event.key.toLowerCase() === 'v')) {
          navigator.clipboard.readText().then((clipText) => {
            if (clipText) {
              window.ideBackend?.terminal?.write(sessionId, clipText);
            }
          }).catch(() => {});
          return false;
        }
        return true;
      });

      const fitIfVisible = () => {
        if (container.clientWidth < 40 || container.clientHeight < 40) return;
        try {
          fitAddon.fit();
          const dims = fitAddon.proposeDimensions();
          if (dims && window.ideBackend?.terminal?.resize) {
            window.ideBackend.terminal.resize(sessionId, dims.cols, dims.rows);
          }
        } catch {}
      };

      setTimeout(fitIfVisible, 60);
      const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fitIfVisible) : null;
      observer?.observe(container);

      // Check if real Electron backend or Vite Dev HMR bridge is available
      const hasElectronTerminal = typeof window !== 'undefined' && Boolean(window.ideBackend?.terminal);
      const isViteHmrAvailable = typeof import.meta !== 'undefined' && Boolean((import.meta as any).hot);

      if (hasElectronTerminal && window.ideBackend?.terminal) {
        // --- REAL NATIVE TERMINAL (ELECTRON BACKEND) ---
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
          term.writeln(`\r\n\x1b[33m[Session closed with code ${code}]\x1b[0m\r\n`);
        });

        // Forward keystrokes to real backend
        const onDataDisposable = term.onData((data: string) => {
          window.ideBackend?.terminal?.write(sessionId, data);
        });

        terminalsRef.current.set(sessionId, {
          term,
          fitAddon,
          dispose: () => {
            observer?.disconnect();
            unsubscribeData();
            unsubscribeExit();
            onDataDisposable.dispose();
            window.ideBackend?.terminal?.kill(sessionId);
            term.dispose();
          },
        });

        if (pendingCommandsRef.current.length > 0) {
          const queued = [...pendingCommandsRef.current];
          pendingCommandsRef.current = [];
          setTimeout(() => {
            for (const cmd of queued) {
              if (window.ideBackend?.terminal?.exec) {
                window.ideBackend.terminal.exec(sessionId, cmd);
              } else {
                window.ideBackend?.terminal?.write(sessionId, `${cmd}\r\n`);
              }
            }
          }, 120);
        }
      } else if (isViteHmrAvailable && (import.meta as any).hot) {
        // --- REAL SYSTEM TERMINAL VIA VITE DEV SERVER HMR BRIDGE ---
        const hot = (import.meta as any).hot;
        hot.send('turbo:terminal:create', {
          id: sessionId,
          shellType,
          cwd: projectPath,
        });

        const handleData = (payload: { id: string; data: string }) => {
          if (payload && payload.id === sessionId) {
            term.write(payload.data);
          }
        };

        const handleExit = (payload: { id: string; code: number }) => {
          if (payload && payload.id === sessionId) {
            term.writeln(`\r\n\x1b[33m[Session closed with code ${payload.code}]\x1b[0m\r\n`);
          }
        };

        hot.on('turbo:terminal:data', handleData);
        hot.on('turbo:terminal:exit', handleExit);

        const onDataDisposable = term.onData((data: string) => {
          hot.send('turbo:terminal:write', { id: sessionId, data });
        });

        terminalsRef.current.set(sessionId, {
          term,
          fitAddon,
          dispose: () => {
            observer?.disconnect();
            try {
              hot.off('turbo:terminal:data', handleData);
              hot.off('turbo:terminal:exit', handleExit);
              hot.send('turbo:terminal:kill', { id: sessionId });
            } catch {}
            onDataDisposable.dispose();
            term.dispose();
          },
        });
      } else {
        // Static preview fallback
        term.writeln('\x1b[33m[Terminal Notice] Real system terminal requires running with "ide.cmd" or Vite Dev Server.\x1b[0m\r\n');
        const onDataDisposable = term.onData((data: string) => {
          term.write(data);
        });
        terminalsRef.current.set(sessionId, {
          term,
          fitAddon,
          dispose: () => {
            observer?.disconnect();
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
      if (activeObj && container.clientWidth >= 40 && container.clientHeight >= 40) {
        setTimeout(() => {
          try {
            activeObj.fitAddon.fit();
            activeObj.term.focus();
          } catch {}
        }, 50);
      }
    }
  }, [activeSessionId, sessions, initTerminal]);

  // Window resize handler
  useEffect(() => {
    const handleResize = () => {
      terminalsRef.current.forEach((t, id) => {
        const cont = containersRef.current.get(id);
        if (!cont || cont.clientWidth < 40 || cont.clientHeight < 40) return;
        try {
          t.fitAddon.fit();
          const dims = t.fitAddon.proposeDimensions();
          if (dims) {
            if (window.ideBackend?.terminal?.resize) {
              window.ideBackend.terminal.resize(id, dims.cols, dims.rows);
            } else if (typeof import.meta !== 'undefined' && (import.meta as any).hot) {
              (import.meta as any).hot.send('turbo:terminal:resize', { id, cols: dims.cols, rows: dims.rows });
            }
          }
        } catch {}
      });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const onRunCommand = (event: Event) => {
      const cmd = (event as CustomEvent<{ command?: string }>).detail?.command;
      if (!cmd) return;
      const targetId = activeSessionId;
      const sessionObj = terminalsRef.current.get(targetId);
      if (!sessionObj) {
        pendingCommandsRef.current.push(cmd);
        return;
      }
      if (window.ideBackend?.terminal?.exec) {
        window.ideBackend.terminal.exec(targetId, cmd);
      } else if (window.ideBackend?.terminal?.write) {
        window.ideBackend.terminal.write(targetId, `${cmd}\r\n`);
      } else if (typeof import.meta !== 'undefined' && (import.meta as any).hot) {
        (import.meta as any).hot.send('turbo:terminal:exec', { id: targetId, command: cmd });
      }
      sessionObj.term.focus();
    };
    window.addEventListener('turbo:run-terminal-command', onRunCommand);
    return () => window.removeEventListener('turbo:run-terminal-command', onRunCommand);
  }, [activeSessionId]);

  // Actions
  const createNewSession = (shellType: ShellType) => {
    const newId = `term-${Date.now()}`;
    const shellNames: Record<ShellType, string> = {
      powershell: 'PowerShell',
      cmd: 'CMD',
      bash: 'Git Bash',
      turbo: 'Turbo Shell',
    };
    const count = sessions.length + 1;
    const newSession: TerminalSessionState = {
      id: newId,
      name: `${count}: ${shellNames[shellType]}`,
      shellType,
    };
    setSessions([...sessions, newSession]);
    setActiveSessionId(newId);
    setNewShellDropdownOpen(false);
    notificationService.info(`Created new ${shellNames[shellType]} terminal session`);
  };

  const closeSession = (sessionId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (sessions.length <= 1) {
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
    if (sessionObj) {
      if (window.ideBackend?.terminal?.write) {
        window.ideBackend.terminal.write(activeSessionId, 'cls\r\n');
      } else if (typeof import.meta !== 'undefined' && (import.meta as any).hot) {
        (import.meta as any).hot.send('turbo:terminal:write', { id: activeSessionId, data: 'cls\r\n' });
      } else {
        sessionObj.term.clear();
      }
    }
  };

  // Run a quick CLI command in the active terminal
  const executeCLICommand = (command: string) => {
    const sessionObj = terminalsRef.current.get(activeSessionId);
    if (!sessionObj) return;

    if (window.ideBackend?.terminal?.exec) {
      window.ideBackend.terminal.exec(activeSessionId, command);
    } else if (window.ideBackend?.terminal?.write) {
      window.ideBackend.terminal.write(activeSessionId, `${command}\r\n`);
    } else if (typeof import.meta !== 'undefined' && (import.meta as any).hot) {
      (import.meta as any).hot.send('turbo:terminal:exec', { id: activeSessionId, command });
    }
    sessionObj.term.focus();
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        backgroundColor: 'var(--bg-main)',
        position: 'relative',
      }}
    >
      {/* ========================================================= */}
      {/* 1. TOP VS CODE / ARDUINO STYLE TERMINAL TAB STRIP */}
      {/* ========================================================= */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '4px 10px',
          borderBottom: '1px solid var(--border-secondary)',
          backgroundColor: 'var(--bg-panel)',
          userSelect: 'none',
          fontSize: '12px',
          height: '34px',
        }}
      >
        {/* Left: Terminal Shell Selector & Tab Bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--text-secondary)' }}>
            <TerminalIcon size={14} color="var(--accent-primary)" />
            <span style={{ fontWeight: 700, letterSpacing: '0.5px', textTransform: 'uppercase' }}>
              TERMINAL
            </span>
            {ptyAvailable === true && (
              <span title="Native ConPTY pseudo-terminal active" style={{ color: 'var(--success)', fontSize: '10px', fontWeight: 600 }}>
                PTY
              </span>
            )}
            {ptyAvailable === false && (
              <span title="Using native process fallback until node-pty is rebuilt" style={{ color: 'var(--warning)', fontSize: '10px', fontWeight: 600 }}>
                PIPE
              </span>
            )}
          </div>

          <div style={{ width: '1px', height: '14px', backgroundColor: 'var(--border-secondary)', margin: '0 4px' }} />

          {/* Session Tab Strip */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', overflowX: 'auto' }}>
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
                    whiteSpace: 'nowrap',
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
                      title="Kill Terminal Session"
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
            title="Launch Specific Shell"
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
                width: '210px',
                backgroundColor: 'var(--bg-sidebar)',
                border: '1px solid var(--border-primary)',
                borderRadius: '4px',
                boxShadow: '0 4px 14px rgba(0,0,0,0.5)',
                zIndex: 100,
                padding: '4px',
              }}
            >
              <div style={{ fontSize: '10px', color: 'var(--text-muted)', padding: '3px 6px', fontWeight: 600 }}>
                SELECT SHELL ENVIRONMENT
              </div>
              <div
                onClick={() => createNewSession('powershell')}
                style={dropdownItemStyle}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <span>🔵 Windows PowerShell (Default)</span>
              </div>
              <div
                onClick={() => createNewSession('cmd')}
                style={dropdownItemStyle}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <span>⬛ Command Prompt (cmd.exe)</span>
              </div>
              <div
                onClick={() => createNewSession('bash')}
                style={dropdownItemStyle}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <span>🌿 Git Bash (bash.exe)</span>
              </div>
              <div
                onClick={() => createNewSession('turbo')}
                style={dropdownItemStyle}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <span>⚡ Turbo Micro Embedded Shell</span>
              </div>
            </div>
          )}

          {/* Clear Terminal */}
          <button
            onClick={clearCurrentTerminal}
            title="Clear Terminal Screen (cls / clear)"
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
            title="Close Terminal Session"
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
      {/* 2. EMBEDDED CLI QUICK-ACTION TOOLBAR */}
      {/* ========================================================= */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          padding: '3px 8px',
          backgroundColor: 'var(--bg-panel)',
          borderBottom: '1px solid var(--border-secondary)',
          fontSize: '11px',
          overflowX: 'auto',
          whiteSpace: 'nowrap',
        }}
      >
        <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 600, marginRight: '2px' }}>
          CLI TOOLS:
        </span>

        {/* Turbo Build Button */}
        <button
          onClick={() => executeCLICommand('turbo-embed build')}
          title="Run turbo-embed build (Ninja multi-core compile)"
          style={cliBtnStyle('#00979C')}
        >
          <Zap size={11} color="#4EC9B0" />
          <span>Turbo Build</span>
        </button>

        {/* Turbo Flash Button */}
        <button
          onClick={() => executeCLICommand('turbo-embed upload')}
          title="Run turbo-embed upload (Flash target microcontroller)"
          style={cliBtnStyle('#E5A93B')}
        >
          <Play size={10} color="#E5A93B" />
          <span>Flash / Upload</span>
        </button>

        {/* Serial Monitor Button */}
        <button
          onClick={() => executeCLICommand('turbo-embed monitor')}
          title="Run turbo-embed monitor (Interactive Serial Monitor)"
          style={cliBtnStyle('#569CD6')}
        >
          <Radio size={11} color="#569CD6" />
          <span>Monitor</span>
        </button>

        {/* Clean Button */}
        <button
          onClick={() => executeCLICommand('turbo-embed clean')}
          title="Run turbo-embed clean (Clear build artifacts)"
          style={cliBtnStyle('#808080')}
        >
          <RotateCcw size={10} />
          <span>Clean</span>
        </button>

        {/* Turbo IDE Build */}
        <button
          onClick={() => executeCLICommand('turbo-embed build')}
          title="Run Turbo IDE Compiler CLI: turbo-embed build"
          style={cliBtnStyle('#00B4B9')}
        >
          <Play size={10} />
          <span>turbo-embed</span>
        </button>

        {/* Claude Code CLI */}
        <button
          onClick={() => executeCLICommand('claude')}
          title="Launch Claude Code CLI in Terminal"
          style={cliBtnStyle('#D97706')}
        >
          <Sparkles size={10} color="#D97706" />
          <span>Claude</span>
        </button>

        {/* Copilot CLI */}
        <button
          onClick={() => executeCLICommand('copilot')}
          title="Launch GitHub Copilot CLI in Terminal"
          style={cliBtnStyle('#38BDF8')}
        >
          <Sparkles size={10} color="#38BDF8" />
          <span>Copilot</span>
        </button>

        {/* Antigravity CLI */}
        <button
          onClick={() => executeCLICommand('antigravity')}
          title="Launch Antigravity Agentic Assistant CLI"
          style={cliBtnStyle('#A855F7')}
        >
          <Sparkles size={10} color="#A855F7" />
          <span>Antigravity</span>
        </button>

        {/* Git Status Button */}
        <button
          onClick={() => executeCLICommand('git status')}
          title="Run git status"
          style={cliBtnStyle('#4EC9B0')}
        >
          <GitBranch size={11} color="#4EC9B0" />
          <span>Git Status</span>
        </button>

        {/* Libraries List Button */}
        <button
          onClick={() => executeCLICommand('turbo-embed lib list')}
          title="List all installed libraries"
          style={cliBtnStyle('#B5CEA8')}
        >
          <Package size={11} color="#B5CEA8" />
          <span>Libs</span>
        </button>

        {/* Help Button */}
        <button
          onClick={() => executeCLICommand('help')}
          title="Display Embedded CLI reference help"
          style={cliBtnStyle('#9CDCFE')}
        >
          <HelpCircle size={11} color="#9CDCFE" />
          <span>Help</span>
        </button>
      </div>

      {/* ========================================================= */}
      {/* 3. TERMINAL INSTANCES CONTAINER */}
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
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
};

const cliBtnStyle = (accentColor?: string): React.CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px',
  padding: '2px 7px',
  fontSize: '10.5px',
  fontWeight: 500,
  backgroundColor: 'rgba(255, 255, 255, 0.06)',
  border: '1px solid rgba(255, 255, 255, 0.12)',
  borderRadius: '3px',
  color: 'var(--text-primary)',
  cursor: 'pointer',
  transition: 'all 120ms ease',
});
