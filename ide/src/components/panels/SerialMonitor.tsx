import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import {
  Plug,
  PlugZap,
  Trash2,
  Download,
  Send,
  Clock,
  ArrowDownToLine,
  Pause,
  Play,
  RefreshCw,
  History,
  Zap,
} from 'lucide-react';
import { useDeviceStore } from '../../stores/deviceStore';
import { usePanelStore } from '../../stores/panelStore';
import { LineEnding } from '../../types/device';
import { IconButton } from '../common/IconButton';
import { Button } from '../common/Button';
import { notificationService } from '../../services/notificationService';
import { platformioService } from '../../services/platformioService';
import { useProjectStore } from '../../stores/projectStore';

const BAUD_RATES = [
  300, 1200, 2400, 4800, 9600, 19200, 38400, 57600, 74880, 115200, 230400, 460800, 921600,
];

const QUICK_COMMANDS = [
  { command: 'status', label: 'Status' },
  { command: 'csq', label: 'Signal' },
  { command: 'net', label: 'Network' },
  { command: 'test', label: 'Diagnostics' },
  { command: 'play', label: 'Play chime' },
  { command: 'vol 80', label: 'Volume 80' },
  { command: 'mute', label: 'Mute' },
  { command: 'unmute', label: 'Unmute' },
];

const HISTORY_STORAGE_KEY = 'aether-studio.serial-command-history';

export const SerialMonitor: React.FC = () => {
  const { availablePorts, connection, isConnecting, scanPorts, connect, disconnect, markDisconnected, setBaudRate, setPort, setLineEnding, toggleAutoScroll } = useDeviceStore();
  const { serialLogs, addSerialLog, clearSerialLogs, addPlotDataPoint, isPlotterRunning } = usePanelStore();
  const setProjectBoardConfig = useProjectStore((state) => state.setBoardConfig);
  const [inputText, setInputText] = useState('');
  const [isPaused, setIsPaused] = useState(false);
  const [showTimestamps, setShowTimestamps] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [showQuickCommands, setShowQuickCommands] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const outputRef = useRef<HTMLDivElement>(null);
  const rxBufferRef = useRef<string>('');
  const pausedLinesRef = useRef<string[]>([]);

  // Scan available ports on initial load
  useEffect(() => {
    scanPorts();
  }, [scanPorts]);

  useEffect(() => {
    try {
      const savedHistory = window.localStorage.getItem(HISTORY_STORAGE_KEY);
      if (savedHistory) {
        const parsed = JSON.parse(savedHistory);
        if (Array.isArray(parsed)) setCommandHistory(parsed.filter((item): item is string => typeof item === 'string'));
      }
    } catch {
      // Ignore malformed local history and start with an empty list.
    }
  }, []);

  // Follow incoming output after React has committed the new rows. The extra
  // animation frame also handles bursts of serial data and panel resizes.
  useLayoutEffect(() => {
    if (!connection.autoScroll || isPaused || !outputRef.current) return;
    const frame = window.requestAnimationFrame(() => {
      if (outputRef.current) {
        outputRef.current.scrollTo({ top: outputRef.current.scrollHeight, behavior: 'auto' });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [serialLogs, connection.autoScroll, isPaused, showTimestamps]);

  const handleOutputScroll = () => {
    const output = outputRef.current;
    if (!output || !connection.autoScroll) return;
    const distanceFromBottom = output.scrollHeight - output.scrollTop - output.clientHeight;
    // Manual scrolling up should stop following the stream until the user
    // explicitly enables auto-scroll again.
    if (distanceFromBottom > 24) toggleAutoScroll();
  };

  const processReceivedLines = useCallback((lines: string[]) => {
    for (const line of lines) {
      if (!line && lines.length > 1) continue;
      addSerialLog(line, 'rx');

      if (isPlotterRunning) {
        const numbers = line
          .trim()
          .split(/[,;\t ]+/)
          .map((value) => parseFloat(value))
          .filter((value) => !isNaN(value));
        if (numbers.length > 0) {
          addPlotDataPoint({ time: Date.now(), values: numbers });
        }
      }
    }
  }, [addSerialLog, addPlotDataPoint, isPlotterRunning]);

  useEffect(() => {
    if (!isPaused && pausedLinesRef.current.length > 0) {
      processReceivedLines(pausedLinesRef.current);
      pausedLinesRef.current = [];
    }
  }, [isPaused, processReceivedLines]);

  // Real Hardware Serial Data Listener
  useEffect(() => {
    const unsubData = platformioService.onSerialData?.((chunk) => {
      rxBufferRef.current += chunk;
      const lines = rxBufferRef.current.split(/\r\n|\n|\r/);

      // Keep whatever incomplete fragment remains at the end
      rxBufferRef.current = lines.pop() || '';

      if (isPaused) {
        pausedLinesRef.current = [...pausedLinesRef.current, ...lines].slice(-2000);
      } else {
        processReceivedLines(lines);
      }

    });

    const flushReceiveBuffer = () => {
      if (!rxBufferRef.current) return;
      if (isPaused) {
        pausedLinesRef.current = [...pausedLinesRef.current, rxBufferRef.current].slice(-2000);
      } else {
        processReceivedLines([rxBufferRef.current]);
      }
      rxBufferRef.current = '';
    };

    const unsubStatus = platformioService.onSerialStatus?.((status) => {
      if (status?.disconnected) {
        flushReceiveBuffer();
        markDisconnected();
        notificationService.info(`Serial port ${status.port || connection.port} disconnected`);
      }
    });

    const unsubError = platformioService.onSerialError?.((err) => {
      notificationService.error(`Serial Error: ${err}`);
    });

    return () => {
      if (unsubData) unsubData();
      if (unsubStatus) unsubStatus();
      if (unsubError) unsubError();
    };
  }, [isPaused, processReceivedLines, markDisconnected, connection.port]);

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
    const result = await connect(connection.port, connection.baudRate);
    if (result.success) {
      notificationService.success(`Connected to ${connection.port} @ ${connection.baudRate} baud`);
    } else {
      notificationService.error(result.error || 'Could not connect to serial port');
    }
  };

  const handlePortChange = (port: string) => {
    setPort(port);
    setProjectBoardConfig({ port });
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

      addSerialLog(trimmedCommand, 'tx');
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
    rxBufferRef.current = '';
    pausedLinesRef.current = [];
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
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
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
              {BAUD_RATES.map((b) => (
                <option key={b} value={b}>
                  {b}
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
          <IconButton
            size="sm"
            title={connection.autoScroll ? 'Disable Auto-scroll' : 'Enable Auto-scroll'}
            active={connection.autoScroll}
            icon={<ArrowDownToLine size={13} />}
            onClick={toggleAutoScroll}
          />
          <IconButton size="sm" title="Save Log" icon={<Download size={13} />} onClick={handleSaveLog} />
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
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--text-muted)', fontSize: '11px', whiteSpace: 'nowrap' }}>
            <Zap size={12} />
            Quick actions
          </span>
          {QUICK_COMMANDS.map(({ command, label }) => (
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
          overflowY: 'auto',
          padding: '8px 12px',
          fontFamily: 'var(--font-code)',
          fontSize: '12px',
          lineHeight: '1.4',
          color: 'var(--text-primary)',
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
              gap: '8px',
              color: log.type === 'tx' ? 'var(--syntax-keyword)' : log.type === 'system' ? 'var(--syntax-comment)' : 'var(--text-primary)',
            }}
          >
            {showTimestamps && (
              <span style={{ color: 'var(--text-muted)', userSelect: 'none' }}>
                [{log.timestamp}]
              </span>
            )}
            <span style={{ userSelect: 'none', color: log.type === 'tx' ? 'var(--syntax-keyword)' : 'var(--text-muted)' }}>
              {log.type === 'tx' ? '>> ' : '<< '}
            </span>
            <span style={{ wordBreak: 'break-all' }}>{log.text}</span>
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
          style={{ flex: 1, height: '26px', fontSize: '12px', fontFamily: 'var(--font-code)' }}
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
