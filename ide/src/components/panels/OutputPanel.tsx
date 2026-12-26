import React, { useState } from 'react';
import { usePanelStore } from '../../stores/panelStore';
import { Trash2, Copy, Download, Search, ChevronsDown } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { notificationService } from '../../services/notificationService';
import { useAutoScroll } from '../../hooks/useAutoScroll';
import { writeClipboardText } from '../../utils/clipboard';

export const OutputPanel: React.FC = () => {
  const outputLogs = usePanelStore((s) => s.outputLogs);
  const clearOutput = usePanelStore((s) => s.clearOutput);
  const [filterQuery, setFilterQuery] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);

  const filteredLogs = outputLogs.filter((log) =>
    log.toLowerCase().includes(filterQuery.toLowerCase())
  );

  const { containerRef: logsContainerRef, handleScroll: handleOutputScroll } = useAutoScroll<HTMLDivElement>({
    enabled: autoScroll,
    onEnabledChange: setAutoScroll,
    deps: [outputLogs, filterQuery],
  });

  const handleCopy = async () => {
    const ok = await writeClipboardText(outputLogs.join('\n'));
    if (ok) notificationService.success('Logs copied to clipboard');
    else notificationService.error('Could not copy logs');
  };

  const handleExport = () => {
    const blob = new Blob([outputLogs.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `turbo-ide-output-${Date.now()}.log`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notificationService.info('Exported output logs');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          padding: '4px 10px',
          borderBottom: '1px solid var(--border-secondary)',
          backgroundColor: 'var(--bg-panel)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', minWidth: 0 }}>
          <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600 }}>
            CHANNEL: Turbo IDE Build Core
          </span>
          <div style={{ position: 'relative' }}>
            <input
              type="text"
              placeholder="Filter logs..."
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              style={{
                height: '22px',
                padding: '2px 6px 2px 22px',
                fontSize: '11px',
                width: 'min(180px, 100%)',
              }}
            />
            <Search
              size={12}
              color="var(--text-muted)"
              style={{ position: 'absolute', left: '6px', top: '5px' }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <IconButton
            size="sm"
            title={autoScroll ? 'Disable Auto-scroll' : 'Enable Auto-scroll'}
            active={autoScroll}
            style={autoScroll ? { color: 'var(--accent-bright)' } : undefined}
            icon={<ChevronsDown size={13} />}
            onClick={() => setAutoScroll((enabled) => !enabled)}
          />
          <IconButton size="sm" title="Copy All" icon={<Copy size={13} />} onClick={handleCopy} />
          <IconButton size="sm" title="Export Log File" icon={<Download size={13} />} onClick={handleExport} />
          <IconButton size="sm" title="Clear Output" icon={<Trash2 size={13} />} onClick={clearOutput} />
        </div>
      </div>

      {/* Log lines */}
      <div
        ref={logsContainerRef}
        onScroll={handleOutputScroll}
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          padding: '8px 12px',
          fontFamily: 'var(--font-code)',
          fontSize: '12px',
          lineHeight: '1.5',
          color: 'var(--text-primary)',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-all',
          userSelect: 'text',
          cursor: 'text',
        }}
      >
        {filteredLogs.map((log, idx) => (
          <div key={idx} style={{ opacity: log.startsWith('[PlatformIO]') ? 0.8 : 1 }}>
            {log}
          </div>
        ))}
      </div>
    </div>
  );
};
