import React, { useState, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  Plug,
  PlugZap,
  Trash2,
  Save,
  Send,
  Clock,
  ChevronsDown,
  Pause,
  Play,
  RefreshCw,
  History,
  Zap,
} from 'lucide-react';
import { useAutoScroll } from '../../hooks/useAutoScroll';
import { useDeviceStore } from '../../stores/deviceStore';
import { usePanelStore } from '../../stores/panelStore';
import { LineEnding } from '../../types/device';
import { IconButton } from '../common/IconButton';
import { Button } from '../common/Button';
import { notificationService } from '../../services/notificationService';
import { platformioService } from '../../services/platformioService';
import { useProjectStore } from '../../stores/projectStore';
import { SERIAL_BAUD_OPTIONS } from '../../constants/esp32Tools';
import {
  DEFAULT_SERIAL_QUICK_COMMANDS,
  SerialTimestampFormat,
  useSettingsStore,
} from '../../stores/settingsStore';
import { SerialLogEntry } from '../../stores/panelStore';

function parseQuickCommands(raw: string): Array<{ command: string; label: string }> {
  const source = raw.trim() ? raw : DEFAULT_SERIAL_QUICK_COMMANDS;
  return source
    .split(/[,\n]+/)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .slice(0, 14)
    .map((command) => ({ command, label: command }));
}

function formatHexBytes(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return Array.from(bytes.slice(0, 48))
    .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
    .join(' ') + (bytes.length > 48 ? ' ...' : '');
}

function formatSerialTimestamp(
  entry: SerialLogEntry,
  prevEntry: SerialLogEntry | undefined,
  format: SerialTimestampFormat
): string {
  if (format === 'time') {
    return entry.timestamp.split('.')[0] || entry.timestamp;
  }
  if (format === 'delta') {
    if (!prevEntry) return '+0ms';
    const deltaMs = Math.max(0, (entry.epochMs ?? 0) - (prevEntry.epochMs ?? 0));
    if (deltaMs >= 1000) return `+${(deltaMs / 1000).toFixed(2)}s`;
    return `+${deltaMs}ms`;
  }
  return entry.timestamp;
}

const HISTORY_STORAGE_KEY = 'turbo-ide.serial-command-history';
const LEGACY_HISTORY_STORAGE_KEY = 'aether-studio.serial-command-history';

export const SerialMonitor: React.FC = () => {
  const { availablePorts, connection, isConnecting, scanPorts, connect, disconnect, setBaudRate, setLineEnding, setAutoScroll, toggleAutoScroll } = useDeviceStore(
    useShallow((s) => ({
      availablePorts: s.availablePorts,
      connection: s.connection,
      isConnecting: s.isConnecting,
      scanPorts: s.scanPorts,
      connect: s.connect,
      disconnect: s.disconnect,
      setBaudRate: s.setBaudRate,
      setLineEnding: s.setLineEnding,
      setAutoScroll: s.setAutoScroll,
      toggleAutoScroll: s.toggleAutoScroll,
    }))
  );
  const { serialLogs, addSerialLog, clearSerialLogs, isPaused, setIsPaused } = usePanelStore(
    useShallow((s) => ({
      serialLogs: s.serialLogs,
      addSerialLog: s.addSerialLog,
      clearSerialLogs: s.clearSerialLogs,
      isPaused: s.isSerialPaused,
      setIsPaused: s.setSerialPaused,
    }))
  );
  const selectPortWithBoardRestore = useProjectStore((state) => state.selectPortWithBoardRestore);
  const showTimestamps = useSettingsStore((s) => s.serialShowTimestamps);
  const setShowTimestamps = useSettingsStore((s) => s.setSerialShowTimestamps);
  const serialTimestampFormat = useSettingsStore((s) => s.serialTimestampFormat);
  const serialLocalEcho = useSettingsStore((s) => s.serialLocalEcho);
  const serialHexView = useSettingsStore((s) => s.serialHexView);
  const setSerialHexView = useSettingsStore((s) => s.setSerialHexView);
  const serialQuickCommandsRaw = useSettingsStore((s) => s.serialQuickCommands);
  const quickCommands = React.useMemo(
    () => parseQuickCommands(serialQuickCommandsRaw),
    [serialQuickCommandsRaw]
  );

  const [inputText, setInputText] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [showQuickCommands, setShowQuickCommands] = useState(true);
  const [isSending, setIsSending] = useState(false);

  const { containerRef: outputRef, handleScroll: handleOutputScroll } = useAutoScroll<HTMLDivElement>({
    enabled: connection.autoScroll,
    onEnabledChange: setAutoScroll,
    paused: isPaused,
    deps: [serialLogs, showTimestamps, serialHexView, showQuickCommands],
  });

  // Scan available ports on initial load
  useEffect(() => {
    scanPorts();
  }, [scanPorts]);

  useEffect(() => {
    try {
      const savedHistory =
        window.localStorage.getItem(HISTORY_STORAGE_KEY) ||
        window.localStorage.getItem(LEGACY_HISTORY_STORAGE_KEY);
      if (savedHistory) {
        const parsed = JSON.parse(savedHistory);
        if (Array.isArray(parsed)) setCommandHistory(parsed.filter((item): item is string => typeof item === 'string'));
      }
    } catch {
      // Ignore malformed local history and start with an empty list.
    }
  }, []);

  const handleManualScan = async () => {
    setIsScanning(true);
    try {
      const ports = await scanPorts();
      if (ports.length > 0) {
        notificationService.success(`Found ${ports.length} serial port${ports.length === 1 ? '' : 's'}`);
      } else {
        notificationService.warning('No serial ports detected. Check the USB connection and driver.');
      }
    } finally {
      setIsScanning(false);
    }
  };

  const handleConnect = async () => {
    const targetPort = connection.port;
    const result = await connect(targetPort, connection.baudRate);
    if (result.success) {
      const { restoredBoard } = selectPortWithBoardRestore(targetPort);
      if (restoredBoard) {
        notificationService.success(
          `Connected to ${targetPort} @ ${connection.baudRate} baud · Selected ${restoredBoard}`
        );
      } else {
        notificationService.success(`Connected to ${targetPort} @ ${connection.baudRate} baud`);
      }
    } else {
      notificationService.error(result.error || 'Could not connect to serial port');
    }
  };

  const handlePortChange = (port: string) => {
    const { restoredBoard } = selectPortWithBoardRestore(port);
    if (restoredBoard) {
      notificationService.info(`Auto-selected ${restoredBoard} for ${port}`);
    }
  };

  const handleSend = async (command = inputText) => {
    const trimmedCommand = command.trim();
    if (!trimmedCommand || isSending) return;

    if (!connection.isConnected) {
      notificationService.warning('Cannot send: Serial port is not connected');
      return;
    }

    let toSend = trimmedCommand;
    if (connection.lineEnding === 'nl') toSend += '\n';
    else if (connection.lineEnding === 'cr') toSend += '\r';
    else if (connection.lineEnding === 'both') toSend += '\r\n';

    setIsSending(true);
    try {
      const sent = await platformioService.writeSerial(toSend);
      if (!sent) {
        notificationService.error('Serial write failed. Check the connection and try again.');
        return;
      }

      if (serialLocalEcho) {
        addSerialLog(trimmedCommand, 'tx');
      }
      setCommandHistory((previous) => {
        const nextHistory = [trimmedCommand, ...previous.filter((item) => item !== trimmedCommand)].slice(0, 30);
        try {
          window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(nextHistory));
        } catch (error) {
          console.warn('Could not persist serial command history:', error);
        }
        return nextHistory;
      });
      setHistoryIndex(-1);
      if (command === inputText) setInputText('');
    } catch (error) {
      notificationService.error(`Serial write failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSend();
    } else if (e.key === 'ArrowUp' && commandHistory.length > 0) {
      e.preventDefault();
      const nextIndex = Math.min(historyIndex + 1, commandHistory.length - 1);
      setHistoryIndex(nextIndex);
      setInputText(commandHistory[nextIndex]);
    } else if (e.key === 'ArrowDown' && historyIndex >= 0) {
      e.preventDefault();
      const nextIndex = historyIndex - 1;
      setHistoryIndex(nextIndex);
      setInputText(nextIndex < 0 ? '' : commandHistory[nextIndex]);
    }
  };

  const handleSaveLog = () => {
    const content = serialLogs.map((l) => `[${l.timestamp}] ${l.text}`).join('\n');
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `serial-${connection.port}-${Date.now()}.log`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notificationService.info('Serial logs exported');
  };

  const handleClear = () => {
    clearSerialLogs();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', backgroundColor: 'var(--bg-panel)' }}>
      {/* Top Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '4px 10px',
          borderBottom: '1px solid var(--border-secondary)',
          backgroundColor: 'var(--bg-sidebar)',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', minWidth: 0 }}>
          {/* Port Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Port:</span>
            <select
              value={connection.port}
              onChange={(e) => handlePortChange(e.target.value)}
              disabled={connection.isConnected}
              style={{ height: '28px', fontSize: '12.5px', padding: '0 8px', maxWidth: '200px' }}
            >
              {!connection.port && <option value="">No serial ports detected</option>}
              {availablePorts.map((p) => (
                <option key={p.port} value={p.port} title={p.description}>
                  {p.port} {p.description ? `(${p.description.replace(`(${p.port})`, '').trim()})` : ''}
                </option>
              ))}
            </select>
            <IconButton
              size="sm"
              title="Rescan Ports"
              icon={<RefreshCw size={13} className={isScanning ? 'animate-spin' : ''} />}
              onClick={handleManualScan}
              disabled={connection.isConnected || isScanning}
            />
          </div>

          {/* Baud Rate Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Baud:</span>
            <select
              value={connection.baudRate}
              onChange={(e) => setBaudRate(Number(e.target.value))}
              disabled={connection.isConnected}
              style={{ height: '28px', fontSize: '12.5px', padding: '0 8px' }}
            >
              {SERIAL_BAUD_OPTIONS.map((b) => (
                <option key={b.value} value={b.value}>
                  {b.value}
                </option>
              ))}
            </select>
          </div>

          {/* Line Ending Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Ending:</span>
            <select
              value={connection.lineEnding}
              onChange={(e) => setLineEnding(e.target.value as LineEnding)}
              style={{ height: '28px', fontSize: '12.5px', padding: '0 8px' }}
            >
              <option value="both">Both NL & CR</option>
              <option value="nl">Newline (NL)</option>
              <option value="cr">Carriage Return (CR)</option>
              <option value="none">No line ending</option>
            </select>
          </div>

          {/* Connect / Disconnect button */}
          {connection.isConnected ? (
            <Button
              size="sm"
              variant="danger"
              icon={<PlugZap size={13} />}
              onClick={() => disconnect()}
            >
              Disconnect
            </Button>
          ) : (
            <Button
              size="sm"
              variant="primary"
              icon={<Plug size={13} />}
              onClick={handleConnect}
              disabled={!connection.port || isConnecting}
              loading={isConnecting}
            >
              {isConnecting ? 'Connecting...' : 'Connect'}
            </Button>
          )}
        </div>

        {/* Action icons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <IconButton
            size="sm"
            title={isPaused ? 'Resume Output' : 'Pause Output'}
            icon={isPaused ? <Play size={13} color="var(--warning)" /> : <Pause size={13} />}
            onClick={() => setIsPaused(!isPaused)}
          />
          <IconButton
            size="sm"
            title={showTimestamps ? 'Hide Timestamps' : 'Show Timestamps'}
            active={showTimestamps}
            icon={<Clock size={13} />}
            onClick={() => setShowTimestamps(!showTimestamps)}
          />
          <button
            type="button"
            title={serialHexView ? 'Hide HEX Byte View' : 'Show HEX Byte View'}
            onClick={() => setSerialHexView(!serialHexView)}
            style={{
              height: '22px',
              padding: '0 6px',
              borderRadius: 'var(--radius-small)',
              fontSize: '10px',
              fontWeight: 700,
              fontFamily: 'var(--font-code)',
              border: serialHexView ? '1px solid var(--accent-primary)' : '1px solid var(--border-secondary)',
              backgroundColor: serialHexView ? 'color-mix(in srgb, var(--accent-primary) 16%, transparent)' : 'transparent',
              color: serialHexView ? 'var(--accent-bright)' : 'var(--text-muted)',
              cursor: 'pointer',
            }}
          >
            HEX
          </button>
          <IconButton
            size="sm"
            title={connection.autoScroll ? 'Disable Auto-scroll' : 'Enable Auto-scroll'}
            active={connection.autoScroll}
            style={connection.autoScroll ? { color: 'var(--accent-bright)' } : undefined}
            icon={<ChevronsDown size={13} />}
            onClick={toggleAutoScroll}
          />
          <IconButton size="sm" title="Save Log" icon={<Save size={13} />} onClick={handleSaveLog} />
          <IconButton size="sm" title="Clear Monitor" icon={<Trash2 size={13} />} onClick={handleClear} />
        </div>
      </div>

      {/* Device-aware quick commands */}
      {showQuickCommands && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '5px 10px',
            borderBottom: '1px solid var(--border-secondary)',
            backgroundColor: 'var(--bg-main)',
            overflowX: 'auto',
            flexShrink: 0,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--text-muted)', fontSize: '11px', whiteSpace: 'nowrap' }}>
            <Zap size={12} />
            Quick actions
          </span>
          {quickCommands.map(({ command, label }) => (
            <button
              key={command}
              type="button"
              title={`Send "${command}"`}
              onClick={() => handleSend(command)}
              disabled={!connection.isConnected || isSending}
              style={{
                padding: '3px 8px',
                border: '1px solid var(--border-primary)',
                borderRadius: 'var(--radius-small)',
                backgroundColor: 'var(--bg-panel)',
                color: connection.isConnected ? 'var(--text-secondary)' : 'var(--text-muted)',
                fontSize: '11px',
                whiteSpace: 'nowrap',
                opacity: connection.isConnected ? 1 : 0.6,
              }}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            title="Hide quick commands"
            onClick={() => setShowQuickCommands(false)}
            style={{ marginLeft: 'auto', color: 'var(--text-muted)', fontSize: '11px', whiteSpace: 'nowrap' }}
          >
            Hide
          </button>
        </div>
      )}

      {/* Output Area */}
      <div
        ref={outputRef}
        onScroll={handleOutputScroll}
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          padding: '8px 12px',
          fontFamily: 'var(--font-code)',
          fontSize: '12px',
          lineHeight: '1.4',
          color: 'var(--text-primary)',
          userSelect: 'text',
          cursor: 'text',
        }}
      >
        {serialLogs.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '24px 12px' }}>
            Connect a board to view serial output.
          </div>
        ) : serialLogs.map((log, idx) => (
          <div
            key={idx}
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'baseline',
              gap: '8px',
              color: log.type === 'tx' ? 'var(--syntax-keyword)' : log.type === 'system' ? 'var(--syntax-comment)' : 'var(--text-primary)',
            }}
          >
            {showTimestamps && (
              <span style={{ color: 'var(--text-muted)', userSelect: 'none', flexShrink: 0 }}>
                [{formatSerialTimestamp(log, serialLogs[idx - 1], serialTimestampFormat)}]
              </span>
            )}
            <span style={{ userSelect: 'none', flexShrink: 0, color: log.type === 'tx' ? 'var(--syntax-keyword)' : 'var(--text-muted)' }}>
              {log.type === 'tx' ? '>> ' : '<< '}
            </span>
            <span style={{ wordBreak: 'break-all' }}>{log.text}</span>
            {serialHexView && log.text.length > 0 && (
              <span
                style={{
                  color: 'var(--text-muted)',
                  fontSize: '10.5px',
                  opacity: 0.85,
                  letterSpacing: '0.02em',
                }}
              >
                [{formatHexBytes(log.text)}]
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Input Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          padding: '6px 10px',
          borderTop: '1px solid var(--border-secondary)',
          backgroundColor: 'var(--bg-sidebar)',
          flexShrink: 0,
        }}
      >
        <input
          type="text"
          placeholder="Send command to device... (Enter to send)"
          value={inputText}
          onChange={(e) => {
            setInputText(e.target.value);
            setHistoryIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          disabled={!connection.isConnected}
          style={{ flex: 1, minWidth: 0, height: '26px', fontSize: '12px', fontFamily: 'var(--font-code)' }}
        />
        <IconButton
          size="sm"
          title={showQuickCommands ? 'Hide quick commands' : 'Show quick commands'}
          active={showQuickCommands}
          icon={<Zap size={13} />}
          onClick={() => setShowQuickCommands(!showQuickCommands)}
        />
        <IconButton
          size="sm"
          title="Recall command history"
          icon={<History size={13} />}
          onClick={() => {
            if (commandHistory.length > 0) {
              setHistoryIndex(0);
              setInputText(commandHistory[0]);
            }
          }}
          disabled={commandHistory.length === 0}
        />
        <Button
          size="sm"
          variant="primary"
          icon={<Send size={12} />}
          onClick={() => handleSend()}
          disabled={!connection.isConnected || !inputText.trim() || isSending}
          loading={isSending}
        >
          {isSending ? 'Sending...' : 'Send'}
        </Button>
      </div>
    </div>
  );
};
