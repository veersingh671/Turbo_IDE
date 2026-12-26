import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronsDown,
  Copy,
  Download,
  Pause,
  Play,
  RotateCcw,
  Search,
  Send,
  Square,
  StepForward,
  Trash2,
} from 'lucide-react';
import { Button } from '../common/Button';
import { IconButton } from '../common/IconButton';
import { useDebugStore } from '../../stores/debugStore';
import { notificationService } from '../../services/notificationService';
import { DebugConsoleEntryKind } from '../../types/debug';
import { useAutoScroll } from '../../hooks/useAutoScroll';
import { writeClipboardText } from '../../utils/clipboard';

const QUICK_COMMANDS = [
  'help',
  'bt',
  'info locals',
  'info registers',
  'info breakpoints',
  'gpio',
];

function colorForKind(kind: DebugConsoleEntryKind): string {
  switch (kind) {
    case 'error':
      return 'var(--error)';
    case 'target':
      return 'var(--success)';
    case 'eval':
      return 'var(--accent-bright)';
    case 'result':
      return 'var(--warning)';
    case 'logpoint':
      return 'var(--info)';
    case 'gdb':
      return 'var(--text-primary)';
    case 'system':
    default:
      return 'var(--text-secondary)';
  }
}

export const DebugConsole: React.FC = () => {
  const {
    mode,
    status,
    activeLocation,
    consoleLogs,
    startDebugging,
    stopDebugging,
    restartDebugging,
    continueExecution,
    pauseExecution,
    stepOver,
    stepInto,
    stepOut,
    evaluateConsoleCommand,
    clearConsole,
  } = useDebugStore();

  const [input, setInput] = useState('');
  const [filter, setFilter] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [autoScroll, setAutoScroll] = useState(true);

  const isSessionActive = status === 'running' || status === 'paused' || status === 'starting';

  const filteredLogs = consoleLogs.filter(
    (l) => !filter.trim() || l.text.toLowerCase().includes(filter.toLowerCase())
  );

  const { containerRef: logsRef, handleScroll: handleLogScroll } = useAutoScroll<HTMLDivElement>({
    enabled: autoScroll,
    onEnabledChange: setAutoScroll,
    deps: [consoleLogs, filter],
  });

  const submitCommand = (cmdText = input) => {
    const trimmed = cmdText.trim();
    if (!trimmed) return;
    evaluateConsoleCommand(trimmed);
    setHistory((prev) => [trimmed, ...prev.filter((h) => h !== trimmed)].slice(0, 40));
    setHistoryIdx(-1);
    if (cmdText === input) setInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitCommand();
    } else if (e.key === 'ArrowUp' && history.length > 0) {
      e.preventDefault();
      const next = Math.min(historyIdx + 1, history.length - 1);
      setHistoryIdx(next);
      setInput(history[next]);
    } else if (e.key === 'ArrowDown' && historyIdx >= 0) {
      e.preventDefault();
      const next = historyIdx - 1;
      setHistoryIdx(next);
      setInput(next < 0 ? '' : history[next]);
    }
  };

  const handleCopy = async () => {
    const ok = await writeClipboardText(consoleLogs.map((l) => `[${l.timestamp}] ${l.text}`).join('\n'));
    if (ok) notificationService.success('Debug console copied to clipboard');
    else notificationService.error('Could not copy debug console');
  };

  const handleExport = () => {
    const blob = new Blob(
      [consoleLogs.map((l) => `[${l.timestamp}] ${l.text}`).join('\n')],
      { type: 'text/plain' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `turbo-debug-${Date.now()}.log`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notificationService.info('Debug logs exported');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Debug Console Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '5px 10px',
          borderBottom: '1px solid var(--border-secondary)',
          backgroundColor: 'var(--bg-sidebar)',
          gap: '8px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 700 }}>
            DEBUG CONSOLE ({mode === 'simulator' ? 'SIMULATOR' : mode.toUpperCase()})
          </span>

          <span
            style={{
              fontSize: '10.5px',
              fontWeight: 700,
              padding: '1px 7px',
              borderRadius: '999px',
              backgroundColor:
                status === 'paused'
                  ? 'color-mix(in srgb, var(--warning) 16%, transparent)'
                  : status === 'running'
                    ? 'color-mix(in srgb, var(--success) 16%, transparent)'
                    : status === 'error'
                      ? 'color-mix(in srgb, var(--error) 16%, transparent)'
                      : 'var(--bg-hover)',
              color:
                status === 'paused'
                  ? 'var(--warning)'
                  : status === 'running'
                    ? 'var(--success)'
                    : status === 'error'
                      ? 'var(--error)'
                      : 'var(--text-muted)',
            }}
          >
            {status === 'paused' && activeLocation
              ? `PAUSED @ ${activeLocation.file}:${activeLocation.line}`
              : status.toUpperCase()}
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
            {!isSessionActive ? (
              <Button size="sm" variant="primary" icon={<Play size={12} />} onClick={() => void startDebugging()}>
                Start (F5)
              </Button>
            ) : (
              <>
                {status === 'paused' ? (
                  <Button size="sm" variant="primary" icon={<Play size={12} />} onClick={continueExecution}>
                    Continue
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" icon={<Pause size={12} />} onClick={pauseExecution}>
                    Pause
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<StepForward size={12} />}
                  disabled={status !== 'paused'}
                  onClick={stepOver}
                >
                  Step Over
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<ArrowDown size={12} />}
                  disabled={status !== 'paused'}
                  onClick={stepInto}
                >
                  Step Into
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<ArrowUp size={12} />}
                  disabled={status !== 'paused'}
                  onClick={stepOut}
                >
                  Step Out
                </Button>
                <IconButton
                  size="sm"
                  title="Restart Debugging (Ctrl+Shift+F5)"
                  icon={<RotateCcw size={13} />}
                  onClick={() => void restartDebugging()}
                />
                <IconButton
                  size="sm"
                  title="Stop Debugging (Shift+F5)"
                  icon={<Square size={13} color="var(--error)" />}
                  onClick={() => void stopDebugging()}
                />
              </>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative' }}>
            <input
              type="text"
              placeholder="Filter..."
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              style={{ height: '22px', padding: '2px 6px 2px 22px', fontSize: '11px', width: '140px' }}
            />
            <Search size={12} color="var(--text-muted)" style={{ position: 'absolute', left: '6px', top: '5px' }} />
          </div>
          <IconButton
            size="sm"
            title={autoScroll ? 'Disable Auto-scroll' : 'Enable Auto-scroll'}
            active={autoScroll}
            style={autoScroll ? { color: 'var(--accent-bright)' } : undefined}
            icon={<ChevronsDown size={13} />}
            onClick={() => setAutoScroll((enabled) => !enabled)}
          />
          <IconButton size="sm" title="Copy Logs" icon={<Copy size={13} />} onClick={handleCopy} />
          <IconButton size="sm" title="Export Logs" icon={<Download size={13} />} onClick={handleExport} />
          <IconButton size="sm" title="Clear Console" icon={<Trash2 size={13} />} onClick={clearConsole} />
        </div>
      </div>

      {/* Quick REPL command bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '5px',
          padding: '4px 10px',
          borderBottom: '1px solid var(--border-secondary)',
          backgroundColor: 'var(--bg-main)',
          overflowX: 'auto',
          flexShrink: 0,
        }}
      >
        <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Commands:</span>
        {QUICK_COMMANDS.map((cmd) => (
          <button
            key={cmd}
            type="button"
            onClick={() => submitCommand(cmd)}
            style={{
              padding: '2px 7px',
              borderRadius: '4px',
              border: '1px solid var(--border-primary)',
              backgroundColor: 'var(--bg-panel)',
              color: 'var(--text-secondary)',
              fontSize: '10.5px',
              fontFamily: 'var(--font-code)',
              whiteSpace: 'nowrap',
            }}
          >
            {cmd}
          </button>
        ))}
      </div>

      {/* Console Log Stream */}
      <div
        ref={logsRef}
        onScroll={handleLogScroll}
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          padding: '8px 12px',
          fontFamily: 'var(--font-code)',
          fontSize: '12px',
          lineHeight: '1.45',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          userSelect: 'text',
        }}
      >
        {filteredLogs.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: '11.5px' }}>
            No debug console messages yet. Type `help` below or start a debug session.
          </div>
        ) : (
          filteredLogs.map((entry) => (
            <div key={entry.id} style={{ display: 'flex', gap: '8px', color: colorForKind(entry.kind) }}>
              <span style={{ color: 'var(--text-muted)', userSelect: 'none', flexShrink: 0 }}>
                [{entry.timestamp}]
              </span>
              <span>{entry.text}</span>
            </div>
          ))
        )}
      </div>

      {/* Interactive Expression / GDB REPL Input */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          padding: '6px 10px',
          borderTop: '1px solid var(--border-secondary)',
          backgroundColor: 'var(--bg-sidebar)',
        }}
      >
        <span style={{ fontFamily: 'var(--font-code)', fontSize: '12px', color: 'var(--accent-bright)', fontWeight: 700 }}>
          &gt;
        </span>
        <input
          type="text"
          placeholder="Evaluate expression or GDB command (e.g. distance, tiltAngle = 20, bt, info locals, help)"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setHistoryIdx(-1);
          }}
          onKeyDown={handleKeyDown}
          style={{ flex: 1, minWidth: 0, height: '26px', fontSize: '12px', fontFamily: 'var(--font-code)' }}
        />
        <Button
          size="sm"
          variant="primary"
          icon={<Send size={12} />}
          disabled={!input.trim()}
          onClick={() => submitCommand()}
        >
          Eval
        </Button>
      </div>
    </div>
  );
};
