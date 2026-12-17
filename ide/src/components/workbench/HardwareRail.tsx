import React, { useEffect, useState } from 'react';
import {
  Activity,
  Cpu,
  HardDrive,
  Layers,
  Play,
  Plug,
  PlugZap,
  RotateCcw,
  SlidersHorizontal,
  Upload,
  Zap,
} from 'lucide-react';
import { useProjectStore } from '../../stores/projectStore';
import { useDeviceStore } from '../../stores/deviceStore';
import { usePanelStore } from '../../stores/panelStore';
import { useAppStore } from '../../stores/appStore';
import { useRTOSStore } from '../../stores/rtosStore';
import { useEditorStore } from '../../stores/editorStore';
import { FileTreeItemData } from '../../types/editor';
import { notificationService } from '../../services/notificationService';
import { resolveBoardEntry } from '../boards/boardCatalog';
import { BoardModelSvg } from '../boards/BoardModelSvg';
import { CodeSourceInput, extractPinBindingsFromSources, ParsedPinBinding, PinRole } from '../../utils/pinMapper';

const ROLE_COLOR: Record<PinRole, string> = {
  output: '#34d399',
  gpio: '#34d399',
  input: '#a78bfa',
  pwm: '#fbbf24',
  adc: '#fb923c',
  bus: '#38bdf8',
};

const formatKb = (bytes?: number) => {
  if (!bytes || bytes <= 0) return '—';
  return `${Math.round(bytes / 1024)} KB`;
};

const collectHeaderPaths = (items: FileTreeItemData[], acc: string[] = []): string[] => {
  for (const item of items) {
    if (acc.length >= 10) break;
    if (item.isDirectory) {
      if (/^(?:\.pio|\.git|node_modules|build|dist)$/i.test(item.name)) continue;
      if (item.children) collectHeaderPaths(item.children, acc);
    } else if (/\.(?:h|hpp|hh)$/i.test(item.name)) {
      acc.push(item.path);
    }
  }
  return acc;
};

export const HardwareRail: React.FC = () => {
  const { boardConfig, buildProgress, fileTree, projectPath, startBuild, startUpload } = useProjectStore();
  const { availablePorts, connection, isConnecting, connect, disconnect, resetBoard } = useDeviceStore();
  const { serialLogs, plotData, setActiveTab } = usePanelStore();
  const { setActiveView, setSidebarVisible, setBottomPanelVisible } = useAppStore();
  const { tasks, queues, mutexes } = useRTOSStore();
  const { openFiles, openFileFromDisk } = useEditorStore();
  const [diskSources, setDiskSources] = useState<CodeSourceInput[]>([]);

  const spec = resolveBoardEntry(boardConfig.board, boardConfig.environment);
  const isBusy = buildProgress.status === 'building' || buildProgress.status === 'uploading';
  const activePort = connection.port || boardConfig.port || availablePorts[0]?.port || '';

  // Load unopened header files in parallel so header pin macros appear without disk churn
  useEffect(() => {
    let cancelled = false;
    const ide = (window as any).ideBackend;
    if (!ide?.fs?.readFile) return;

    const candidatePaths = collectHeaderPaths(fileTree);
    if (candidatePaths.length === 0) {
      setDiskSources([]);
      return;
    }

    const loadHeaders = async () => {
      const results = await Promise.all(
        candidatePaths.map(async (filePath) => {
          try {
            const res = await ide.fs.readFile(filePath);
            if (res?.success && typeof res.content === 'string') {
              return { path: filePath, content: res.content } as CodeSourceInput;
            }
          } catch {
            // Ignore unreadable entries
          }
          return null;
        })
      );
      if (!cancelled) {
        setDiskSources(results.filter((entry): entry is CodeSourceInput => entry !== null));
      }
    };

    void loadHeaders();
    return () => {
      cancelled = true;
    };
  }, [fileTree, projectPath]);

  const [pinBindings, setPinBindings] = useState<ParsedPinBinding[]>([]);

  // Debounce parsing during rapid keystrokes so Monaco typing stays 60/120fps
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const mergedByPath = new Map<string, CodeSourceInput>();
      for (const src of diskSources) {
        mergedByPath.set(src.path.replace(/\\/g, '/').toLowerCase(), src);
      }
      for (const f of openFiles) {
        if (/\.(?:h|hpp|hh|ino|cpp|c)$/i.test(f.name) && !f.isPlaceholder) {
          mergedByPath.set(f.path.replace(/\\/g, '/').toLowerCase(), { path: f.path, content: f.content });
        }
      }
      setPinBindings(extractPinBindingsFromSources(Array.from(mergedByPath.values()), spec.modelKind));
    }, 180);

    return () => window.clearTimeout(timer);
  }, [diskSources, openFiles, spec.modelKind]);

  const handleJumpToPin = (binding: ParsedPinBinding) => {
    void openFileFromDisk(binding.filePath, { workspacePath: projectPath }).then(() => {
      window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent('editor:reveal-line', { detail: { line: binding.line, column: 1 } }));
      }, 50);
    });
  };

  const ramPct =
    buildProgress.ramUsageBytes && buildProgress.ramMaxBytes
      ? Math.min(100, Math.round((buildProgress.ramUsageBytes / buildProgress.ramMaxBytes) * 100))
      : 0;
  const flashPct =
    buildProgress.flashUsageBytes && buildProgress.flashMaxBytes
      ? Math.min(100, Math.round((buildProgress.flashUsageBytes / buildProgress.flashMaxBytes) * 100))
      : 0;

  const recentSamples = plotData.slice(-28).map((p) => p.values[0] ?? 0);
  const minSample = recentSamples.length > 0 ? Math.min(...recentSamples) : 0;
  const maxSample = recentSamples.length > 0 ? Math.max(...recentSamples) : 1;
  const span = maxSample - minSample || 1;
  const sparkPoints =
    recentSamples.length > 1
      ? recentSamples
          .map((val, idx) => {
            const x = (idx / (recentSamples.length - 1)) * 220;
            const y = 34 - ((val - minSample) / span) * 26;
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ')
      : '0,20 35,20 55,12 75,26 95,18 125,20 155,10 175,28 195,20 220,20';

  const handleToggleSerial = async () => {
    if (isConnecting) return;
    if (connection.isConnected) {
      await disconnect();
      notificationService.info('Serial port disconnected');
      return;
    }
    if (!activePort) {
      setActiveView('devices');
      setSidebarVisible(true);
      notificationService.warning('No serial port selected. Scan or pick a port in Devices.');
      return;
    }
    const res = await connect(activePort, connection.baudRate);
    if (res.success) {
      notificationService.success(`Connected to ${activePort} @ ${connection.baudRate} bps`);
    } else {
      notificationService.error(res.error || `Failed to open ${activePort}`);
    }
  };

  return (
    <aside className="hardware-hud-surface" aria-label="Hardware Telemetry HUD">
      <header className="sidebar-view-header">
        <div className="sidebar-view-header-title">
          <span className="sidebar-view-header-pip" />
          <span>SILICON HUD</span>
          <span className={`hud-status-chip ${connection.isConnected ? 'is-live' : ''}`}>
            {connection.isConnected ? 'LIVE' : 'STANDBY'}
          </span>
        </div>
        <button
          type="button"
          className="sidebar-icon-action"
          onClick={() => {
            setActiveView('boards');
            setSidebarVisible(true);
          }}
          title="Configure Target Board"
        >
          <SlidersHorizontal size={13} />
        </button>
      </header>

      <div className="hardware-hud-scroll">
        {/* 1. Interactive Board PCB & Live Pin Callouts */}
        <section className="hud-card">
          <div className="hud-card-head">
            <div>
              <div className="hud-eyebrow">TARGET SILICON</div>
              <strong className="hud-title">{boardConfig.board}</strong>
            </div>
            <span className="hud-env-badge">{boardConfig.environment}</span>
          </div>

          <div className="hud-chip-stage">
            <BoardModelSvg
              board={spec}
              isConnected={connection.isConnected}
              isBusy={isBusy}
              pinBindings={pinBindings}
              onSelectPinBinding={handleJumpToPin}
              className="hud-chip-svg"
            />
          </div>

          <div className="hud-spec-grid">
            <div className="hud-spec-pill">
              <span>MCU · CLOCK</span>
              <strong>{spec.chipLabel} · {spec.clock}</strong>
            </div>
            <div className="hud-spec-pill">
              <span>SPEC</span>
              <strong>{spec.flashSpec} · {spec.logicVoltage}</strong>
            </div>
            <div className="hud-spec-pill">
              <span>ARCH</span>
              <strong>{spec.arch}</strong>
            </div>
            <div className="hud-spec-pill">
              <span>INTERFACE</span>
              <strong>{spec.radios}</strong>
            </div>
          </div>

          {/* Live Code/Header Pin Bindings */}
          <div className="hud-pinmap-box">
            <div className="hud-card-head">
              <span className="hud-eyebrow">ACTIVE CODE PINS</span>
              <span className="hud-rx-count">{pinBindings.length} mapped</span>
            </div>
            {pinBindings.length > 0 ? (
              <div className="hud-pin-list">
                {pinBindings.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className="hud-pin-row"
                    onClick={() => handleJumpToPin(b)}
                    title={`Jump to ${b.filePath}:${b.line}`}
                  >
                    <span className="hud-pin-dot" style={{ backgroundColor: ROLE_COLOR[b.role] }} />
                    <span className="hud-pin-symbol">{b.symbolName}</span>
                    {b.functionName && (
                      <span className="hud-pin-fn">{b.functionName}()</span>
                    )}
                    <span className="hud-pin-num">{b.pinDisplay}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="hud-pin-empty">
                Define pins in code or headers (e.g. <code>#define LED_PIN 2</code>) to highlight them on the board.
              </div>
            )}
          </div>
        </section>

        {/* 2. Firmware Footprint & Quick Flash Card */}
        <section className="hud-card">
          <div className="hud-card-head">
            <span className="hud-eyebrow">FIRMWARE FOOTPRINT</span>
            <span className={`hud-build-tag is-${buildProgress.status}`}>
              {buildProgress.status === 'success' && buildProgress.totalTimeSeconds
                ? `${buildProgress.totalTimeSeconds.toFixed(1)}s`
                : buildProgress.status.toUpperCase()}
            </span>
          </div>

          <div className="hud-meter-block">
            <div className="hud-meter-label">
              <span>
                <Cpu size={11.5} style={{ color: '#34d399' }} /> SRAM
              </span>
              <strong>
                {formatKb(buildProgress.ramUsageBytes)} / {formatKb(buildProgress.ramMaxBytes)} ({ramPct}%)
              </strong>
            </div>
            <div className="hud-meter-track">
              <div className="hud-meter-fill is-mint" style={{ width: `${ramPct}%` }} />
            </div>
          </div>

          <div className="hud-meter-block">
            <div className="hud-meter-label">
              <span>
                <HardDrive size={11.5} style={{ color: '#fbbf24' }} /> FLASH
              </span>
              <strong>
                {formatKb(buildProgress.flashUsageBytes)} / {formatKb(buildProgress.flashMaxBytes)} ({flashPct}%)
              </strong>
            </div>
            <div className="hud-meter-track">
              <div className="hud-meter-fill is-amber" style={{ width: `${flashPct}%` }} />
            </div>
          </div>

          <div className="hud-action-pair">
            <button
              type="button"
              className="hud-btn is-primary"
              disabled={isBusy}
              onClick={() => {
                setActiveTab('build');
                setBottomPanelVisible(true);
                void startBuild();
              }}
            >
              <Play size={12} />
              <span>Verify</span>
            </button>
            <button
              type="button"
              className="hud-btn"
              disabled={isBusy}
              onClick={() => {
                setActiveTab('build');
                setBottomPanelVisible(true);
                void startUpload();
              }}
            >
              <Upload size={12} />
              <span>Flash</span>
            </button>
          </div>
        </section>

        {/* 3. Live Serial Link & Signal Sparkline */}
        <section className="hud-card">
          <div className="hud-card-head">
            <div>
              <div className="hud-eyebrow">TELEMETRY BUS</div>
              <strong className="hud-title">
                {activePort || 'No Port'} · {connection.baudRate}
              </strong>
            </div>
            <span className="hud-rx-count">{serialLogs.length} pkt</span>
          </div>

          <button
            type="button"
            className="hud-sparkline-box"
            onClick={() => {
              setActiveTab('plotter');
              setBottomPanelVisible(true);
            }}
            title="Open Full Serial Plotter"
          >
            <svg viewBox="0 0 220 40" className="hud-sparkline-svg" preserveAspectRatio="none">
              <polyline
                fill="none"
                stroke={recentSamples.length > 1 ? '#34d399' : '#27272f'}
                strokeWidth="1.8"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={sparkPoints}
              />
            </svg>
            <span className="hud-sparkline-caption">
              <Activity size={11} style={{ color: '#34d399' }} />
              {recentSamples.length > 1 ? 'Live Signal Active' : 'Open Plotter'}
            </span>
          </button>

          <div className="hud-action-pair">
            <button
              type="button"
              className={`hud-btn ${connection.isConnected ? 'is-live' : ''}`}
              disabled={isConnecting}
              onClick={() => void handleToggleSerial()}
            >
              {connection.isConnected ? <PlugZap size={12} /> : <Plug size={12} />}
              <span>{connection.isConnected ? 'Disconnect' : 'Connect'}</span>
            </button>
            <button
              type="button"
              className="hud-btn"
              onClick={async () => {
                const res = await resetBoard();
                if (res.success) notificationService.info('Hardware reset pulse sent');
                else notificationService.warning(res.error || 'Connect or select a port first');
              }}
              title="Reset Microcontroller"
            >
              <RotateCcw size={12} />
              <span>Reset</span>
            </button>
          </div>
        </section>

        {/* 4. FreeRTOS Kernel Summary */}
        <section className="hud-card hud-rtos-card">
          <div className="hud-card-head">
            <span className="hud-eyebrow">
              <Layers size={11} /> RTOS KERNEL
            </span>
            <button
              type="button"
              className="hud-link-btn"
              onClick={() => {
                setActiveView('rtos');
                setSidebarVisible(true);
              }}
            >
              <Zap size={11} /> Open Studio
            </button>
          </div>
          <div className="hud-rtos-stats">
            <div>
              <strong>{tasks.length}</strong>
              <span>Tasks</span>
            </div>
            <div>
              <strong>{queues.length}</strong>
              <span>Queues</span>
            </div>
            <div>
              <strong>{mutexes.length}</strong>
              <span>Mutexes</span>
            </div>
          </div>
        </section>
      </div>
    </aside>
  );
};
