import React, { useState, useRef, useEffect } from 'react';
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
} from 'lucide-react';
import { useDeviceStore } from '../../stores/deviceStore';
import { usePanelStore } from '../../stores/panelStore';
import { LineEnding } from '../../types/device';
import { IconButton } from '../common/IconButton';
import { Button } from '../common/Button';
import { notificationService } from '../../services/notificationService';

const BAUD_RATES = [
  300, 1200, 2400, 4800, 9600, 19200, 38400, 57600, 74880, 115200, 230400, 460800, 921600,
];

export const SerialMonitor: React.FC = () => {
  const { availablePorts, connection, connect, disconnect, setBaudRate, setPort, setLineEnding } = useDeviceStore();
  const { serialLogs, addSerialLog, clearSerialLogs, addPlotDataPoint, isPlotterRunning } = usePanelStore();
  const [inputText, setInputText] = useState('');
  const [isPaused, setIsPaused] = useState(false);
  const [showTimestamps, setShowTimestamps] = useState(true);
  const [autoScroll, setAutoScroll] = useState(true);
  const outputRef = useRef<HTMLDivElement>(null);

  // Auto-scroll effect
  useEffect(() => {
    if (autoScroll && !isPaused && outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [serialLogs, autoScroll, isPaused]);

  // Telemetry stream generator when connected
  useEffect(() => {
    if (!connection.isConnected || isPaused) return;

    const interval = setInterval(() => {
      const now = Date.now();
      const temp = Number((24.5 + Math.sin(now / 2000) * 3.5).toFixed(2));
      const humidity = Number((55.0 + Math.cos(now / 3000) * 10.0).toFixed(2));
      const pressure = Number((1013.25 + Math.sin(now / 5000) * 5.0).toFixed(2));

      // Stream to serial logs
      addSerialLog(`${temp},${humidity},${pressure}`, 'rx');

      // Also stream to plotter
      if (isPlotterRunning) {
        addPlotDataPoint({
          time: now,
          values: [temp, humidity, pressure],
        });
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [connection.isConnected, isPaused, isPlotterRunning, addSerialLog, addPlotDataPoint]);

  const handleSend = () => {
    if (!inputText.trim()) return;
    addSerialLog(inputText, 'tx');
    setInputText('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSend();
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
    notificationService.info('Serial logs exported');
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Port:</span>
            <select
              value={connection.port}
              onChange={(e) => setPort(e.target.value)}
              disabled={connection.isConnected}
              style={{ height: '24px', fontSize: '11px', padding: '0 4px' }}
            >
              {availablePorts.map((p) => (
                <option key={p.port} value={p.port}>
                  {p.port}
                </option>
              ))}
            </select>
          </div>

          {/* Baud Rate Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Baud:</span>
            <select
              value={connection.baudRate}
              onChange={(e) => setBaudRate(Number(e.target.value))}
              disabled={connection.isConnected}
              style={{ height: '24px', fontSize: '11px', padding: '0 4px' }}
            >
              {BAUD_RATES.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          {/* Line Ending Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Ending:</span>
            <select
              value={connection.lineEnding}
              onChange={(e) => setLineEnding(e.target.value as LineEnding)}
              style={{ height: '24px', fontSize: '11px', padding: '0 4px' }}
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
              onClick={() => connect(connection.port, connection.baudRate)}
            >
              Connect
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
            title={autoScroll ? 'Disable Auto-scroll' : 'Enable Auto-scroll'}
            active={autoScroll}
            icon={<ArrowDownToLine size={13} />}
            onClick={() => setAutoScroll(!autoScroll)}
          />
          <IconButton size="sm" title="Save Log" icon={<Download size={13} />} onClick={handleSaveLog} />
          <IconButton size="sm" title="Clear Monitor" icon={<Trash2 size={13} />} onClick={clearSerialLogs} />
        </div>
      </div>

      {/* Output Area */}
      <div
        ref={outputRef}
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
        {serialLogs.map((log, idx) => (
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
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={handleKeyDown}
          style={{ flex: 1, height: '26px', fontSize: '12px', fontFamily: 'var(--font-code)' }}
        />
        <Button size="sm" variant="primary" icon={<Send size={12} />} onClick={handleSend}>
          Send
        </Button>
      </div>
    </div>
  );
};
