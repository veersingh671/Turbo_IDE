import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Terminal, ITheme } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import {
  Plus,
  ChevronDown,
  RotateCcw,
  Maximize2,
  Minimize2,
  X,
  Copy,
  Clipboard,
  ExternalLink,
  FolderOpen,
  RefreshCw,
  Zap,
} from 'lucide-react';
import { useSettingsStore } from '../../stores/settingsStore';
import { useProjectStore } from '../../stores/projectStore';
import { useAppStore } from '../../stores/appStore';
import { usePanelStore } from '../../stores/panelStore';
import { notificationService } from '../../services/notificationService';

export type ShellType = 'powershell' | 'pwsh' | 'cmd' | 'bash' | 'wsl';

interface TerminalSessionState {
  id: string;
  name: string;
  shellType: ShellType;
  cwd: string;
  exited?: boolean;
}

const getXtermTheme = (theme: string): ITheme => {
  if (theme === 'light' || theme === 'solarized') {
    return {
      background: '#f8fafc',
      foreground: '#0f172a',
      cursor: '#0891b2',
      cursorAccent: '#ffffff',
      selectionBackground: 'rgba(8, 145, 178, 0.25)',
      selectionForeground: '#0f172a',
      black: '#0f172a',
      red: '#c50f1f',
      green: '#13a10e',
      yellow: '#c19c00',
      blue: '#0037da',
      magenta: '#881798',
      cyan: '#3a96dd',
      white: '#475569',
    };
  }
  if (theme === 'darcula') {
    return {
      background: '#242424',
      foreground: '#CCCCCC',
      cursor: '#FFFFFF',
      cursorAccent: '#242424',
      selectionBackground: '#204182CC',
      selectionForeground: '#FFFFFF',
      black: '#0C0C0C',
      red: '#C50F1F',
      green: '#13A10E',
      yellow: '#C19C00',
      blue: '#0037DA',
      magenta: '#881798',
      cyan: '#3A96DD',
      white: '#CCCCCC',
      brightBlack: '#767676',
      brightRed: '#E74856',
      brightGreen: '#16C60C',
      brightYellow: '#F9F1A5',
      brightBlue: '#3B78FF',
      brightMagenta: '#B4009E',
      brightCyan: '#61D6D6',
      brightWhite: '#F2F2F2',
    };
  }
  // Authentic Windows Terminal Campbell palette on Void Amethyst OLED canvas
  return {
    background: '#030305',
    foreground: '#f2f2f2',
    cursor: '#a78bfa',
    cursorAccent: '#030305',
    selectionBackground: 'rgba(139, 92, 246, 0.28)',
    selectionForeground: '#ffffff',
    black: '#0c0c0c',
    red: '#c50f1f',
    green: '#13a10e',
    yellow: '#c19c00',
    blue: '#0037da',
    magenta: '#881798',
    cyan: '#3a96dd',
    white: '#cccccc',
    brightBlack: '#767676',
    brightRed: '#e74856',
    brightGreen: '#16c60c',
    brightYellow: '#f9f1a5',
    brightBlue: '#3b78ff',
    brightMagenta: '#b4009e',
    brightCyan: '#61d6d6',
    brightWhite: '#f2f2f2',
  };
};

const SHELL_META: Record<ShellType, { label: string; glyph: string; color: string }> = {
  powershell: { label: 'Windows PowerShell', glyph: 'PS', color: '#3b78ff' },
  pwsh: { label: 'PowerShell 7', glyph: 'PW7', color: '#61d6d6' },
  cmd: { label: 'Command Prompt', glyph: 'C:\\', color: '#cccccc' },
  bash: { label: 'Git Bash', glyph: '$_', color: '#f97316' },
  wsl: { label: 'WSL Linux', glyph: 'WSL', color: '#34d399' },
};

const QUICK_SNIPPETS = [
  { label: 'Turbo Build', cmd: 'turbo build' },
  { label: 'Upload / Flash', cmd: 'turbo upload' },
  { label: 'Build & Upload', cmd: 'turbo run' },
  { label: 'List COM Ports', cmd: 'turbo ports' },
  { label: 'Serial Monitor', cmd: 'turbo monitor' },
  { label: 'Clean Build', cmd: 'turbo clean' },
  { label: 'Installed Libs', cmd: 'turbo lib list' },
  { label: 'Git Status', cmd: 'git status' },
  { label: 'Claude CLI', cmd: 'claude' },
  { label: 'Copilot CLI', cmd: 'copilot' },
  { label: 'Antigravity CLI', cmd: 'antigravity' },
];

export const TerminalPanel: React.FC = () => {
  const theme = useSettingsStore((s) => s.theme);
  const projectPath = useProjectStore((s) => s.projectPath);
  const bottomPanelVisible = useAppStore((s) => s.bottomPanelVisible);
  const bottomPanelMaximized = useAppStore((s) => s.bottomPanelMaximized);
  const toggleBottomPanelMaximized = useAppStore((s) => s.toggleBottomPanelMaximized);
  const activePanelTab = usePanelStore((state) => state.activeTab);

  const [sessions, setSessions] = useState<TerminalSessionState[]>([
    { id: 'term-1', name: 'Windows PowerShell', shellType: 'powershell', cwd: projectPath || '' },
  ]);
  const [activeSessionId, setActiveSessionId] = useState<string>('term-1');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [newShellDropdownOpen, setNewShellDropdownOpen] = useState(false);
  const [snippetsOpen, setSnippetsOpen] = useState(false);
  const [fontSize, setFontSize] = useState(13.5);
  const [ptyAvailable, setPtyAvailable] = useState<boolean | null>(null);
  const [wtAvailable, setWtAvailable] = useState<boolean>(false);
  const [availableShells, setAvailableShells] = useState<{
    powershell: boolean;
    pwsh?: boolean;
    cmd: boolean;
    bash: boolean;
    wsl?: boolean;
  }>({
    powershell: true,
    pwsh: false,
    cmd: true,
    bash: true,
    wsl: false,
  });

  const terminalsRef = useRef<Map<string, { term: Terminal; fitAddon: FitAddon; dispose?: () => void }>>(new Map());
  const containersRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const pendingCommandsRef = useRef<string[]>([]);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const snippetsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    window.ideBackend?.terminal
      ?.getCapabilities?.()
      .then((caps) => {
        if (caps?.success) {
          setPtyAvailable(caps.ptyAvailable);
          setWtAvailable(Boolean(caps.windowsTerminalAvailable));
          setAvailableShells(caps.shellTypes);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!newShellDropdownOpen && !snippetsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (newShellDropdownOpen && dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setNewShellDropdownOpen(false);
      }
      if (snippetsOpen && snippetsRef.current && !snippetsRef.current.contains(e.target as Node)) {
        setSnippetsOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [newShellDropdownOpen, snippetsOpen]);

  // Live-update xterm palette & font size without restarting running shells
  useEffect(() => {
    const nextTheme = getXtermTheme(theme);
    terminalsRef.current.forEach(({ term, fitAddon }, id) => {
      term.options.theme = nextTheme;
      term.options.fontSize = fontSize;
      const cont = containersRef.current.get(id);
      if (cont && cont.clientWidth >= 40 && cont.clientHeight >= 40) {
        try {
          fitAddon.fit();
          const dims = fitAddon.proposeDimensions();
          if (dims && window.ideBackend?.terminal?.resize) {
            void window.ideBackend.terminal.resize(id, dims.cols, dims.rows);
          }
        } catch {}
      }
    });
  }, [theme, fontSize]);

  const sendInput = useCallback((sessionId: string, data: string) => {
    if (window.ideBackend?.terminal?.write) {
      void window.ideBackend.terminal.write(sessionId, data);
    } else if (typeof import.meta !== 'undefined' && (import.meta as any).hot) {
      (import.meta as any).hot.send('turbo:terminal:write', { id: sessionId, data });
    }
  }, []);

  const initTerminal = useCallback(
    (sessionId: string, shellType: ShellType, cwd: string, container: HTMLDivElement) => {
      if (terminalsRef.current.has(sessionId)) return;

      const term = new Terminal({
        cursorBlink: true,
        cursorStyle: 'bar',
        cursorWidth: 2,
        fontFamily: "'Cascadia Mono', 'Cascadia Code', Consolas, 'Courier New', monospace",
        fontSize,
        lineHeight: 1.28,
        letterSpacing: 0,
        allowTransparency: false,
        scrollback: 10000,
        rightClickSelectsWord: false,
        theme: getXtermTheme(theme),
      });

      const fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.open(container);

      term.attachCustomKeyEventHandler((event: KeyboardEvent) => {
        if (event.type !== 'keydown') return true;
        const lower = event.key.toLowerCase();

        // Ctrl+Shift+C or Ctrl+C with active selection -> Copy
        if ((event.ctrlKey && event.shiftKey && lower === 'c') || (event.ctrlKey && lower === 'c' && term.hasSelection())) {
          const sel = term.getSelection();
          if (sel) {
            void navigator.clipboard.writeText(sel);
            return false;
          }
        }
        // Ctrl+Shift+V or Ctrl+V -> Paste
        if ((event.ctrlKey && event.shiftKey && lower === 'v') || (event.ctrlKey && lower === 'v')) {
          navigator.clipboard
            .readText()
            .then((clipText) => {
              if (clipText) sendInput(sessionId, clipText);
            })
            .catch(() => {});
          return false;
        }
        // Ctrl+= / Ctrl+- / Ctrl+0 -> Terminal font zoom
        if (event.ctrlKey && (event.key === '=' || event.key === '+')) {
          event.preventDefault();
          setFontSize((s) => Math.min(22, Math.round((s + 1) * 10) / 10));
          return false;
        }
        if (event.ctrlKey && event.key === '-') {
          event.preventDefault();
          setFontSize((s) => Math.max(10, Math.round((s - 1) * 10) / 10));
          return false;
        }
        if (event.ctrlKey && event.key === '0') {
          event.preventDefault();
          setFontSize(13.5);
          return false;
        }
        return true;
      });

      const fitIfVisible = () => {
        if (container.clientWidth < 40 || container.clientHeight < 40) return null;
        try {
          fitAddon.fit();
          const dims = fitAddon.proposeDimensions();
          if (dims && window.ideBackend?.terminal?.resize) {
            void window.ideBackend.terminal.resize(sessionId, dims.cols, dims.rows);
          }
          return dims || null;
        } catch {
          return null;
        }
      };

      const initialDims = fitIfVisible();
      setTimeout(fitIfVisible, 60);
      const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => fitIfVisible()) : null;
      observer?.observe(container);

      const hasElectronTerminal = typeof window !== 'undefined' && Boolean(window.ideBackend?.terminal);
      const isViteHmrAvailable = typeof import.meta !== 'undefined' && Boolean((import.meta as any).hot);

      if (hasElectronTerminal && window.ideBackend?.terminal) {
        void window.ideBackend.terminal
          .create({
            id: sessionId,
            shellType,
            cwd: cwd || projectPath,
            cols: initialDims?.cols,
            rows: initialDims?.rows,
          })
          .then((res) => {
            if (res?.cwd) {
              setSessions((prev) => prev.map((s) => (s.id === sessionId ? { ...s, cwd: res.cwd!, exited: false } : s)));
            }
          });

        const unsubscribeData = window.ideBackend.terminal.onData(sessionId, (chunk: string) => {
          term.write(chunk);
        });

        const unsubscribeExit = window.ideBackend.terminal.onExit(sessionId, (code: number) => {
          term.writeln(`\r\n[process exited with code ${code} (0x${code.toString(16).padStart(8, '0')})]`);
          setSessions((prev) => prev.map((s) => (s.id === sessionId ? { ...s, exited: true } : s)));
        });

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
            void window.ideBackend?.terminal?.kill(sessionId);
            term.dispose();
          },
        });

        if (pendingCommandsRef.current.length > 0) {
          const queued = [...pendingCommandsRef.current];
          pendingCommandsRef.current = [];
          setTimeout(() => {
            for (const cmd of queued) {
              if (window.ideBackend?.terminal?.exec) {
                void window.ideBackend.terminal.exec(sessionId, cmd);
              } else {
                void window.ideBackend?.terminal?.write(sessionId, `${cmd}\r\n`);
              }
            }
          }, 120);
        }
      } else if (isViteHmrAvailable && (import.meta as any).hot) {
        const hot = (import.meta as any).hot;
        hot.send('turbo:terminal:create', {
          id: sessionId,
          shellType,
          cwd: cwd || projectPath,
        });

        const handleData = (payload: { id: string; data: string }) => {
          if (payload && payload.id === sessionId) term.write(payload.data);
        };
        const handleExit = (payload: { id: string; code: number }) => {
          if (payload && payload.id === sessionId) {
            term.writeln(`\r\n[process exited with code ${payload.code}]`);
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
        term.writeln('[Terminal Notice] Launch with Electron or ide.cmd for live Windows Terminal access.\r\n');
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
    [fontSize, projectPath, sendInput, theme]
  );

  // Mount and fit active session whenever tab, visibility, or maximize state changes
  useEffect(() => {
    const container = containersRef.current.get(activeSessionId);
    const session = sessions.find((s) => s.id === activeSessionId);
    if (container && session) {
      initTerminal(session.id, session.shellType, session.cwd || projectPath, container);
    }

    if (bottomPanelVisible && activePanelTab === 'terminal') {
      const timer = window.setTimeout(() => {
        const activeObj = terminalsRef.current.get(activeSessionId);
        const cont = containersRef.current.get(activeSessionId);
        if (activeObj && cont && cont.clientWidth >= 40 && cont.clientHeight >= 40) {
          try {
            activeObj.fitAddon.fit();
            const dims = activeObj.fitAddon.proposeDimensions();
            if (dims && window.ideBackend?.terminal?.resize) {
              void window.ideBackend.terminal.resize(activeSessionId, dims.cols, dims.rows);
            }
            activeObj.term.focus();
          } catch {}
        }
      }, 50);
      return () => window.clearTimeout(timer);
    }
  }, [activeSessionId, sessions, initTerminal, bottomPanelVisible, activePanelTab, bottomPanelMaximized, projectPath]);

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
        void window.ideBackend.terminal.exec(targetId, cmd);
      } else {
        sendInput(targetId, `${cmd}\r\n`);
      }
      sessionObj.term.focus();
    };
    window.addEventListener('turbo:run-terminal-command', onRunCommand);
    return () => window.removeEventListener('turbo:run-terminal-command', onRunCommand);
  }, [activeSessionId, sendInput]);

  const createNewSession = (shellType: ShellType) => {
    const newId = `term-${Date.now()}`;
    const newSession: TerminalSessionState = {
      id: newId,
      name: SHELL_META[shellType].label,
      shellType,
      cwd: projectPath || '',
    };
    setSessions((prev) => [...prev, newSession]);
    setActiveSessionId(newId);
    setNewShellDropdownOpen(false);
  };

  const restartActiveSession = () => {
    const current = sessions.find((s) => s.id === activeSessionId);
    if (!current) return;
    const oldObj = terminalsRef.current.get(current.id);
    oldObj?.dispose?.();
    terminalsRef.current.delete(current.id);

    const newId = `term-${Date.now()}`;
    setSessions((prev) =>
      prev.map((s) =>
        s.id === current.id ? { ...s, id: newId, cwd: projectPath || s.cwd, exited: false } : s
      )
    );
    setActiveSessionId(newId);
  };

  const closeSession = (sessionId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (sessions.length <= 1) {
      restartActiveSession();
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
    const active = sessions.find((s) => s.id === activeSessionId);
    const sessionObj = terminalsRef.current.get(activeSessionId);
    if (!sessionObj) return;
    sessionObj.term.clear();
    const clearCmd = active?.shellType === 'bash' || active?.shellType === 'wsl' ? 'clear' : 'cls';
    if (window.ideBackend?.terminal?.exec) {
      void window.ideBackend.terminal.exec(activeSessionId, clearCmd);
    } else {
      sendInput(activeSessionId, `${clearCmd}\r\n`);
    }
    sessionObj.term.focus();
  };

  const handleCopySelection = () => {
    const sessionObj = terminalsRef.current.get(activeSessionId);
    const sel = sessionObj?.term.getSelection();
    if (sel) {
      void navigator.clipboard.writeText(sel);
      sessionObj?.term.clearSelection();
      notificationService.info('Copied selection');
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        sendInput(activeSessionId, text);
        terminalsRef.current.get(activeSessionId)?.term.focus();
      }
    } catch {
      notificationService.error('Clipboard access unavailable');
    }
  };

  const handleOpenExternalWindowsTerminal = async () => {
    const active = sessions.find((s) => s.id === activeSessionId);
    if (!window.ideBackend?.terminal?.openExternal) {
      notificationService.warning('External Windows Terminal requires the desktop Electron app.');
      return;
    }
    const res = await window.ideBackend.terminal.openExternal({
      cwd: active?.cwd || projectPath,
      shellType: active?.shellType || 'powershell',
    });
    if (res?.success) {
      notificationService.success(`Opened ${res.launcher || 'Windows Terminal'}`);
    } else {
      notificationService.error(res?.error || 'Could not launch external Windows Terminal');
    }
    setNewShellDropdownOpen(false);
  };

  const handleSyncToProjectDir = () => {
    if (!projectPath) return;
    const active = sessions.find((s) => s.id === activeSessionId);
    const command =
      active?.shellType === 'bash' || active?.shellType === 'wsl'
        ? `cd "${projectPath.replace(/\\/g, '/')}"`
        : active?.shellType === 'cmd'
          ? `cd /d "${projectPath}"`
          : `Set-Location "${projectPath}"`;
    if (window.ideBackend?.terminal?.exec) {
      void window.ideBackend.terminal.exec(activeSessionId, command);
    } else {
      sendInput(activeSessionId, `${command}\r\n`);
    }
    terminalsRef.current.get(activeSessionId)?.term.focus();
  };

  const executeCLICommand = (command: string) => {
    const sessionObj = terminalsRef.current.get(activeSessionId);
    if (!sessionObj) return;
    if (window.ideBackend?.terminal?.exec) {
      void window.ideBackend.terminal.exec(activeSessionId, command);
    } else {
      sendInput(activeSessionId, `${command}\r\n`);
    }
    setSnippetsOpen(false);
    sessionObj.term.focus();
  };

  const commitRename = (sessionId: string) => {
    const trimmed = renameDraft.trim();
    if (trimmed) {
      setSessions((prev) => prev.map((s) => (s.id === sessionId ? { ...s, name: trimmed } : s)));
    }
    setRenamingId(null);
  };

  const activeSession = sessions.find((s) => s.id === activeSessionId);
  const displayCwd = activeSession?.cwd || projectPath || '';

  return (
    <div className="wt-shell">
      {/* Authentic Windows Terminal Tab Strip */}
      <div className="wt-tabstrip">
        <div className="wt-tabs-area">
          <div className="wt-tabs-scroll">
          {sessions.map((s) => {
            const isActive = s.id === activeSessionId;
            const meta = SHELL_META[s.shellType];
            const isRenaming = renamingId === s.id;
            return (
              <div
                key={s.id}
                onClick={() => setActiveSessionId(s.id)}
                onDoubleClick={() => {
                  setRenamingId(s.id);
                  setRenameDraft(s.name);
                }}
                title={`${meta.label}${s.cwd ? ` — ${s.cwd}` : ''} (Double-click to rename)`}
                className={`wt-tab ${isActive ? 'is-active' : ''}`}
              >
                <span className="wt-shell-glyph" style={{ color: meta.color }}>
                  {meta.glyph}
                </span>
                {isRenaming ? (
                  <input
                    autoFocus
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={() => commitRename(s.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename(s.id);
                      if (e.key === 'Escape') setRenamingId(null);
                    }}
                    className="wt-tab-rename"
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : (
                  <span className="wt-tab-title">{s.name}</span>
                )}
                {s.exited && <span className="wt-tab-exited" title="Process exited" />}
                <button
                  type="button"
                  onClick={(e) => closeSession(s.id, e)}
                  title={sessions.length > 1 ? 'Close Tab' : 'Restart Session'}
                  className="wt-tab-close"
                >
                  <X size={11} />
                </button>
              </div>
            );
          })}
          </div>

          {/* Attached [+ | v] Split New Tab Capsule just like Windows Terminal */}
          <div className="wt-new-capsule" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => createNewSession(activeSession?.shellType || 'powershell')}
              title="New Tab"
              className="wt-new-btn"
            >
              <Plus size={13.5} />
            </button>
            <button
              type="button"
              onClick={() => setNewShellDropdownOpen((v) => !v)}
              title="Select Shell Profile"
              className="wt-chevron-btn"
            >
              <ChevronDown size={11.5} />
            </button>

            {newShellDropdownOpen && (
              <div className="wt-profile-menu animate-fadeIn">
                <div className="wt-menu-header">NEW TAB PROFILE</div>
                {availableShells.powershell && (
                  <button type="button" className="wt-menu-item" onClick={() => createNewSession('powershell')}>
                    <span className="wt-menu-left">
                      <span className="wt-shell-glyph" style={{ color: SHELL_META.powershell.color }}>PS</span>
                      <span>Windows PowerShell</span>
                    </span>
                    <small>powershell.exe</small>
                  </button>
                )}
                {availableShells.pwsh && (
                  <button type="button" className="wt-menu-item" onClick={() => createNewSession('pwsh')}>
                    <span className="wt-menu-left">
                      <span className="wt-shell-glyph" style={{ color: SHELL_META.pwsh.color }}>PW7</span>
                      <span>PowerShell 7</span>
                    </span>
                    <small>pwsh.exe</small>
                  </button>
                )}
                {availableShells.cmd && (
                  <button type="button" className="wt-menu-item" onClick={() => createNewSession('cmd')}>
                    <span className="wt-menu-left">
                      <span className="wt-shell-glyph" style={{ color: SHELL_META.cmd.color }}>C:\</span>
                      <span>Command Prompt</span>
                    </span>
                    <small>cmd.exe</small>
                  </button>
                )}
                {availableShells.bash && (
                  <button type="button" className="wt-menu-item" onClick={() => createNewSession('bash')}>
                    <span className="wt-menu-left">
                      <span className="wt-shell-glyph" style={{ color: SHELL_META.bash.color }}>$_</span>
                      <span>Git Bash</span>
                    </span>
                    <small>bash.exe</small>
                  </button>
                )}
                {availableShells.wsl && (
                  <button type="button" className="wt-menu-item" onClick={() => createNewSession('wsl')}>
                    <span className="wt-menu-left">
                      <span className="wt-shell-glyph" style={{ color: SHELL_META.wsl.color }}>WSL</span>
                      <span>WSL Linux</span>
                    </span>
                    <small>wsl.exe</small>
                  </button>
                )}
                <div className="wt-menu-sep" />
                <button
                  type="button"
                  className="wt-menu-item is-accent"
                  onClick={() => void handleOpenExternalWindowsTerminal()}
                >
                  <span className="wt-menu-left">
                    <ExternalLink size={12} />
                    <span>Open External Windows Terminal</span>
                  </span>
                  <small>{wtAvailable ? 'wt.exe' : 'Console'}</small>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Minimal Right-Side Terminal Utilities */}
        <div className="wt-controls">
          <span
            className={`wt-engine-pill ${ptyAvailable ? 'is-pty' : 'is-pipe'}`}
            title={ptyAvailable ? 'Native Windows ConPTY pseudo-terminal' : 'Standard pipe fallback'}
          >
            {ptyAvailable === true ? 'ConPTY' : ptyAvailable === false ? 'PIPE' : 'TERM'}
          </span>

          {displayCwd && (
            <button
              type="button"
              onClick={handleSyncToProjectDir}
              title={`Working directory: ${displayCwd} (Click to cd to active project)`}
              className="wt-cwd-btn"
            >
              <FolderOpen size={11.5} />
              <span>{displayCwd.split(/[/\\]/).pop() || displayCwd}</span>
            </button>
          )}

          <div className="wt-snippets-wrap" ref={snippetsRef}>
            <button
              type="button"
              onClick={() => setSnippetsOpen((v) => !v)}
              title="Run Embedded / AI CLI Commands"
              className={`wt-icon-btn ${snippetsOpen ? 'is-active' : ''}`}
            >
              <Zap size={12.5} />
            </button>
            {snippetsOpen && (
              <div className="wt-snippets-menu animate-fadeIn">
                <div className="wt-menu-header">QUICK COMMANDS</div>
                {QUICK_SNIPPETS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    className="wt-menu-item"
                    onClick={() => executeCLICommand(item.cmd)}
                  >
                    <span>{item.label}</span>
                    <small>{item.cmd}</small>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button type="button" onClick={handleCopySelection} title="Copy Selection (Ctrl+Shift+C)" className="wt-icon-btn">
            <Copy size={12.5} />
          </button>
          <button type="button" onClick={() => void handlePasteClipboard()} title="Paste (Ctrl+V)" className="wt-icon-btn">
            <Clipboard size={12.5} />
          </button>
          <button type="button" onClick={clearCurrentTerminal} title="Clear Screen" className="wt-icon-btn">
            <RotateCcw size={12.5} />
          </button>
          <button type="button" onClick={restartActiveSession} title="Restart Shell" className="wt-icon-btn">
            <RefreshCw size={12.5} />
          </button>
          <button
            type="button"
            onClick={() => void handleOpenExternalWindowsTerminal()}
            title="Pop out to Windows Terminal (wt.exe)"
            className="wt-icon-btn is-accent"
          >
            <ExternalLink size={12.5} />
          </button>
          <button
            type="button"
            onClick={toggleBottomPanelMaximized}
            title={bottomPanelMaximized ? 'Restore Split' : 'Maximize Terminal'}
            className={`wt-icon-btn ${bottomPanelMaximized ? 'is-active' : ''}`}
          >
            {bottomPanelMaximized ? <Minimize2 size={12.5} /> : <Maximize2 size={12.5} />}
          </button>
        </div>
      </div>

      {/* Full-Bleed Real Windows Terminal Canvas */}
      <div
        className="wt-canvas"
        onClick={() => terminalsRef.current.get(activeSessionId)?.term.focus()}
        onContextMenu={(e) => {
          e.preventDefault();
          const sessionObj = terminalsRef.current.get(activeSessionId);
          const sel = sessionObj?.term.getSelection();
          if (sel) {
            void navigator.clipboard.writeText(sel);
            sessionObj?.term.clearSelection();
            notificationService.info('Copied selection');
          } else {
            void handlePasteClipboard();
          }
        }}
      >
        {sessions.map((s) => (
          <div
            key={s.id}
            ref={(el) => {
              if (el) containersRef.current.set(s.id, el);
              else containersRef.current.delete(s.id);
            }}
            style={{
              position: 'absolute',
              inset: 0,
              padding: '8px 10px 6px 12px',
              display: s.id === activeSessionId ? 'block' : 'none',
            }}
          />
        ))}
      </div>
    </div>
  );
};
