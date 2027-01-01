import React, { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useProjectStore } from '../../stores/projectStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { Hammer, AlertCircle, ChevronsDown, Copy } from 'lucide-react';
import { Button } from '../common/Button';
import { IconButton } from '../common/IconButton';
import { useAutoScroll } from '../../hooks/useAutoScroll';
import { notificationService } from '../../services/notificationService';
import { writeClipboardText } from '../../utils/clipboard';

export const BuildMonitor: React.FC = () => {
  const { buildProgress, boardConfig, startBuild, cleanBuild } = useProjectStore(
    useShallow((s) => ({
      buildProgress: s.buildProgress,
      boardConfig: s.boardConfig,
      startBuild: s.startBuild,
      cleanBuild: s.cleanBuild,
    }))
  );
  const ramWarningThreshold = useSettingsStore((s) => s.ramWarningThreshold);
  const flashWarningThreshold = useSettingsStore((s) => s.flashWarningThreshold);
  const buildAutoScrollDefault = useSettingsStore((s) => s.buildAutoScrollDefault);
  const [autoScroll, setAutoScroll] = useState(buildAutoScrollDefault);

  const { containerRef: logsRef, handleScroll: handleLogScroll } = useAutoScroll<HTMLDivElement>({
    enabled: autoScroll,
    onEnabledChange: setAutoScroll,
    deps: [buildProgress.logs],
  });

  useEffect(() => {
    setAutoScroll(buildAutoScrollDefault);
  }, [buildAutoScrollDefault]);

  useEffect(() => {
    if (buildProgress.status === 'building') {
      setAutoScroll(buildAutoScrollDefault);
    }
  }, [buildProgress.status, buildAutoScrollDefault]);

  const ramPercent = buildProgress.ramUsageBytes && buildProgress.ramMaxBytes
    ? Math.round((buildProgress.ramUsageBytes / buildProgress.ramMaxBytes) * 100)
    : 0;

  const flashPercent = buildProgress.flashUsageBytes && buildProgress.flashMaxBytes
    ? Math.round((buildProgress.flashUsageBytes / buildProgress.flashMaxBytes) * 100)
    : 0;

  const ramHigh = ramPercent >= ramWarningThreshold;
  const ramCritical = ramPercent >= 95;
  const flashHigh = flashPercent >= flashWarningThreshold;
  const flashCritical = flashPercent >= 95;

  const handleCopyLogs = async () => {
    const text = buildProgress.logs.join('\n');
    if (!text) {
      notificationService.info('No build logs to copy');
      return;
    }
    const ok = await writeClipboardText(text);
    if (ok) notificationService.success('Build logs copied to clipboard');
    else notificationService.error('Could not copy build logs');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, overflowY: 'auto', padding: '10px', gap: '10px' }}>
      {/* Top summary header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          paddingBottom: '8px',
          borderBottom: '1px solid var(--border-secondary)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', minWidth: 0 }}>
          <Hammer size={16} color="var(--accent-primary)" />
          <span style={{ fontWeight: 600, fontSize: '13px' }}>
            {boardConfig.board
              ? `BUILD MONITOR: ${boardConfig.environment || 'default'} (${boardConfig.board})`
              : 'BUILD MONITOR: No board selected'}
          </span>
          <span
            style={{
              fontSize: '10.5px',
              padding: '2px 8px',
              borderRadius: '999px',
              backgroundColor:
                buildProgress.status === 'success'
                  ? 'color-mix(in srgb, var(--success) 16%, transparent)'
                  : buildProgress.status === 'failed'
                  ? 'color-mix(in srgb, var(--error) 16%, transparent)'
                  : buildProgress.status === 'building'
                  ? 'color-mix(in srgb, var(--accent-bright) 16%, transparent)'
                  : 'var(--bg-hover)',
              color:
                buildProgress.status === 'success'
                  ? 'var(--success)'
                  : buildProgress.status === 'failed'
                  ? 'var(--error)'
                  : buildProgress.status === 'building'
                  ? 'var(--accent-bright)'
                  : 'var(--text-secondary)',
              fontWeight: 600,
              letterSpacing: '0.03em',
            }}
          >
            {buildProgress.status.toUpperCase()}
          </span>
        </div>

        <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
          <Button
            size="sm"
            variant="secondary"
            title="Clear cache memory of the opened project"
            onClick={async () => {
              const res = await cleanBuild();
              if (res.success) {
                notificationService.success(
                  `Cleared project cache memory (${(res.freedBytes || 0) > 0 ? `${res.formattedSize} freed` : 'already clean'})`
                );
              } else {
                notificationService.error(res.error || 'Failed to clear cache memory');
              }
            }}
          >
            Clear Cache
          </Button>
          <Button
            size="sm"
            variant="primary"
            loading={buildProgress.status === 'building'}
            onClick={startBuild}
          >
            Rebuild
          </Button>
        </div>
      </div>

      {/* Progress Bar & Stage */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
          <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
            {buildProgress.stage}
          </span>
          <span style={{ color: 'var(--text-muted)' }}>{buildProgress.percentage}%</span>
        </div>
        <div
          style={{
            height: '6px',
            backgroundColor: 'var(--bg-main)',
            borderRadius: '3px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${buildProgress.percentage}%`,
              backgroundColor:
                buildProgress.status === 'failed'
                  ? 'var(--error)'
                  : buildProgress.status === 'success'
                  ? 'var(--success)'
                  : 'var(--accent-primary)',
              transition: 'width 200ms ease',
            }}
          />
        </div>
      </div>

      {buildProgress.failureExplanation && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
            padding: '9px 10px',
            border: '1px solid rgba(244, 67, 54, 0.35)',
            borderRadius: 'var(--radius-small)',
            backgroundColor: 'rgba(244, 67, 54, 0.08)',
            color: 'var(--text-primary)',
          }}
        >
          <AlertCircle size={15} color="var(--error)" style={{ flexShrink: 0, marginTop: '1px' }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px' }}>
            <strong>{buildProgress.failureExplanation.title}</strong>
            <span>{buildProgress.failureExplanation.reason}</span>
            {buildProgress.failureExplanation.detail && (
              <span style={{ color: 'var(--text-muted)' }}>
                Location: {buildProgress.failureExplanation.detail}
              </span>
            )}
            <span style={{ color: 'var(--text-secondary)' }}>
              Suggested fix: {buildProgress.failureExplanation.nextStep}
            </span>
          </div>
        </div>
      )}

      {/* Hardware Memory Gauges (RAM & Flash) */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', padding: '6px 0', flexShrink: 0 }}>
        {/* RAM usage */}
        <div style={{ flex: 1, minWidth: '180px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', gap: '6px' }}>
            <span style={{ color: ramCritical ? 'var(--error)' : ramHigh ? 'var(--warning)' : 'var(--text-secondary)', fontWeight: ramHigh ? 600 : 400 }}>
              RAM: {ramPercent}%
              {ramHigh && ` (>${ramWarningThreshold}% limit)`}
            </span>
            <span style={{ color: 'var(--text-muted)' }}>
              {Math.round((buildProgress.ramUsageBytes || 0) / 1024)} KB / {Math.round((buildProgress.ramMaxBytes || 0) / 1024)} KB
            </span>
          </div>
          <div style={{ height: '4px', backgroundColor: 'var(--bg-main)', borderRadius: '2px', overflow: 'hidden' }}>
            <div
              style={{
                height: '100%',
                width: `${Math.min(100, ramPercent)}%`,
                backgroundColor: ramCritical ? 'var(--error)' : ramHigh ? 'var(--warning)' : 'var(--accent-primary)',
                transition: 'width 200ms ease, background-color 200ms ease',
              }}
            />
          </div>
        </div>

        {/* Flash usage */}
        <div style={{ flex: 1, minWidth: '180px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', gap: '6px' }}>
            <span style={{ color: flashCritical ? 'var(--error)' : flashHigh ? 'var(--warning)' : 'var(--text-secondary)', fontWeight: flashHigh ? 600 : 400 }}>
              Flash: {flashPercent}%
              {flashHigh && ` (>${flashWarningThreshold}% limit)`}
            </span>
            <span style={{ color: 'var(--text-muted)' }}>
              {Math.round((buildProgress.flashUsageBytes || 0) / 1024)} KB / {Math.round((buildProgress.flashMaxBytes || 0) / 1024)} KB
            </span>
          </div>
          <div style={{ height: '4px', backgroundColor: 'var(--bg-main)', borderRadius: '2px', overflow: 'hidden' }}>
            <div
              style={{
                height: '100%',
                width: `${Math.min(100, flashPercent)}%`,
                backgroundColor: flashCritical ? 'var(--error)' : flashHigh ? 'var(--warning)' : 'var(--success)',
                transition: 'width 200ms ease, background-color 200ms ease',
              }}
            />
          </div>
        </div>
      </div>

      {/* Build Logs console */}
      <div style={{ flex: 1, minHeight: '90px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '11px' }}>
          <span>BUILD OUTPUT</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <IconButton
              size="sm"
              title="Copy Build Logs"
              disabled={buildProgress.logs.length === 0}
              icon={<Copy size={13} />}
              onClick={() => void handleCopyLogs()}
            />
            <IconButton
              size="sm"
              title={autoScroll ? 'Disable build log auto-scroll' : 'Enable build log auto-scroll'}
              active={autoScroll}
              style={autoScroll ? { color: 'var(--accent-bright)' } : undefined}
              icon={<ChevronsDown size={13} />}
              onClick={() => setAutoScroll((enabled) => !enabled)}
            />
          </div>
        </div>
        <div
          ref={logsRef}
          onScroll={handleLogScroll}
          style={{ flex: 1, minHeight: 0, backgroundColor: 'var(--bg-main)', border: '1px solid var(--border-secondary)', borderRadius: 'var(--radius-small)', padding: '8px 10px', overflowY: 'auto', fontFamily: 'var(--font-code)', fontSize: '11px', lineHeight: '1.4', color: 'var(--text-primary)', whiteSpace: 'pre-wrap', wordBreak: 'break-word', userSelect: 'text', cursor: 'text' }}
        >
          {buildProgress.logs.map((l, idx) => (
            <div key={idx} style={{ color: l.includes('SUCCESS') ? 'var(--success)' : 'inherit' }}>
              {l}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
