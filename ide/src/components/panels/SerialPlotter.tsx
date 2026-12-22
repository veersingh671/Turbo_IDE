import React, { useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import uPlot from 'uplot';
import { usePanelStore } from '../../stores/panelStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { getThemeDefinition } from '../../themes/themeRegistry';
import { Play, Pause, Trash2, Download } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { notificationService } from '../../services/notificationService';

function formatTimeLabel(epochMs: number): string {
  const d = new Date(epochMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export const SerialPlotter: React.FC = () => {
  const { plotData, plotChannels, isPlotterRunning, setIsPlotterRunning, clearPlotData } = usePanelStore(
    useShallow((s) => ({
      plotData: s.plotData,
      plotChannels: s.plotChannels,
      isPlotterRunning: s.isPlotterRunning,
      setIsPlotterRunning: s.setIsPlotterRunning,
      clearPlotData: s.clearPlotData,
    }))
  );
  const theme = useSettingsStore((s) => s.theme);
  const isLightTheme = getThemeDefinition(theme).tone === 'light';
  const containerRef = useRef<HTMLDivElement>(null);
  const uplotInstance = useRef<uPlot | null>(null);
  const [visibleChannels, setVisibleChannels] = useState<{ [key: number]: boolean }>({
    0: true,
    1: true,
    2: true,
  });

  const colors = isLightTheme
    ? ['#0369a1', '#b45309', '#15803d', '#be123c', '#7e22ce']
    : ['#38bdf8', '#fbbf24', '#34d399', '#fb7185', '#c084fc'];

  useEffect(() => {
    if (!containerRef.current) return;

    const width = containerRef.current.clientWidth || 600;
    const height = containerRef.current.clientHeight || 180;
    const computed = getComputedStyle(document.documentElement);
    const axisStroke = computed.getPropertyValue('--text-muted').trim() || (isLightTheme ? '#475569' : '#9D9D9D');
    const gridStroke = isLightTheme ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.07)';

    const seriesConfig: uPlot.Series[] = [
      { label: 'Time', value: (_u, v) => (v == null ? '-' : formatTimeLabel(v)) },
      ...plotChannels.map((name, i) => ({
        label: name,
        stroke: colors[i % colors.length],
        width: 1.5,
        show: visibleChannels[i] ?? true,
      })),
    ];

    const opts: uPlot.Options = {
      width,
      height,
      cursor: { show: true },
      scales: {
        x: { time: false },
        y: { auto: true },
      },
      series: seriesConfig,
      axes: [
        {
          scale: 'x',
          stroke: axisStroke,
          grid: { stroke: gridStroke },
          ticks: { stroke: axisStroke },
          values: (_u, vals) => vals.map((v) => (v == null ? '' : formatTimeLabel(v))),
        },
        {
          scale: 'y',
          stroke: axisStroke,
          grid: { stroke: gridStroke },
          ticks: { stroke: axisStroke },
        },
      ],
    };

    // Format data matrix: [timestamps, channel1, channel2, channel3]
    const timestamps = plotData.map((d) => d.time);
    const channelValues = plotChannels.map((_, i) =>
      plotData.map((d) => (d.values[i] !== undefined ? d.values[i] : 0))
    );
    const data: uPlot.AlignedData = [timestamps, ...channelValues];

    const u = new uPlot(opts, data, containerRef.current);
    uplotInstance.current = u;

    const handleResize = () => {
      if (containerRef.current && uplotInstance.current) {
        const nextWidth = Math.max(200, containerRef.current.clientWidth);
        const nextHeight = Math.max(100, containerRef.current.clientHeight);
        uplotInstance.current.setSize({ width: nextWidth, height: nextHeight });
      }
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(containerRef.current);

    return () => {
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      u.destroy();
      uplotInstance.current = null;
    };
  }, [theme]); // Re-sync axis & series contrast whenever theme changes

  // Update uPlot with new streaming data
  useEffect(() => {
    if (!uplotInstance.current || !isPlotterRunning) return;

    const timestamps = plotData.map((d) => d.time);
    const channelValues = plotChannels.map((_, i) =>
      plotData.map((d) => (d.values[i] !== undefined ? d.values[i] : 0))
    );
    const data: uPlot.AlignedData = [timestamps, ...channelValues];

    if (timestamps.length > 0) {
      uplotInstance.current.setData(data);
    }
  }, [plotData, isPlotterRunning, plotChannels]);

  const toggleChannel = (idx: number) => {
    const next = !visibleChannels[idx];
    setVisibleChannels((prev) => ({ ...prev, [idx]: next }));
    if (uplotInstance.current) {
      uplotInstance.current.setSeries(idx + 1, { show: next });
    }
  };

  const handleExportCSV = () => {
    if (plotData.length === 0) {
      notificationService.warning('No data to export');
      return;
    }
    const headers = ['Timestamp', ...plotChannels].join(',');
    const rows = plotData.map(
      (d) => `${new Date(d.time).toISOString()},${d.values.join(',')}`
    );
    const csv = [headers, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `plotter-data-${Date.now()}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notificationService.success('Plot data exported as CSV');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', backgroundColor: 'var(--bg-panel)' }}>
      {/* Plotter Header Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          padding: '4px 10px',
          borderBottom: '1px solid var(--border-secondary)',
          backgroundColor: 'var(--bg-sidebar)',
          gap: '8px',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', minWidth: 0 }}>
          <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600 }}>
            SERIAL PLOTTER (uPlot Engine)
          </span>

          {/* Channel Legend & Toggles */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            {plotChannels.map((name, i) => (
              <div
                key={name}
                onClick={() => toggleChannel(i)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '2px 6px',
                  borderRadius: '3px',
                  backgroundColor: visibleChannels[i] ? 'var(--bg-hover)' : 'transparent',
                  cursor: 'pointer',
                  fontSize: '11px',
                  opacity: visibleChannels[i] ? 1 : 0.4,
                }}
              >
                <div
                  style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    backgroundColor: colors[i % colors.length],
                  }}
                />
                <span style={{ color: 'var(--text-primary)' }}>{name}</span>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <IconButton
            size="sm"
            title={isPlotterRunning ? 'Pause Stream' : 'Resume Stream'}
            icon={isPlotterRunning ? <Pause size={13} /> : <Play size={13} color="var(--warning)" />}
            onClick={() => setIsPlotterRunning(!isPlotterRunning)}
          />
          <IconButton size="sm" title="Export CSV" icon={<Download size={13} />} onClick={handleExportCSV} />
          <IconButton size="sm" title="Clear Graph" icon={<Trash2 size={13} />} onClick={clearPlotData} />
        </div>
      </div>

      {/* Chart Canvas */}
      <div
        ref={containerRef}
        style={{
          flex: 1,
          width: '100%',
          minHeight: 0,
          position: 'relative',
          padding: '4px',
          overflow: 'hidden',
        }}
      />
    </div>
  );
};
