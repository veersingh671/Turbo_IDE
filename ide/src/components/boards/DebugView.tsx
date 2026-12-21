import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bug,
  Check,
  ChevronDown,
  ChevronRight,
  Cpu,
  Edit3,
  Eye,
  Hammer,
  Layers,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Sliders,
  Square,
  StepForward,
  TerminalSquare,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { SidebarViewHeader } from '../common/SidebarViewHeader';
import { useProjectStore } from '../../stores/projectStore';
import { useEditorStore } from '../../stores/editorStore';
import { useDeviceStore } from '../../stores/deviceStore';
import { usePanelStore } from '../../stores/panelStore';
import { useAppStore } from '../../stores/appStore';
import { useDebugStore } from '../../stores/debugStore';
import { notificationService } from '../../services/notificationService';
import { DebugMode } from '../../types/debug';
import { normalizeDebugPath } from '../../services/firmwareDebugEngine';

export const DebugView: React.FC = () => {
  const { boardConfig, buildProgress, startBuild, startUpload, cleanBuild } = useProjectStore();
  const { problems, activeFilePath, cursorPosition, openFileFromDisk, openFiles, setActiveFile } = useEditorStore();
  const { resetBoard, connection } = useDeviceStore();
  const { setActiveTab } = usePanelStore();
  const { setBottomPanelVisible } = useAppStore();

  const {
    mode,
    status,
    stopOnEntry,
    forwardSerialToMonitor,
    capabilities,
    breakpoints,
    stackFrames,
    selectedFrameId,
    variables,
    registers,
    gpioPins,
    watchExpressions,
    activeLocation,
    pauseReason,
    setMode,
    setStopOnEntry,
    setForwardSerialToMonitor,
    refreshCapabilities,
    configureHardwareDebug,
    startDebugging,
    stopDebugging,
    restartDebugging,
    continueExecution,
    pauseExecution,
    stepOver,
    stepInto,
    stepOut,
    runToCursor,
    selectStackFrame,
    toggleBreakpoint,
    updateBreakpoint,
    removeBreakpoint,
    clearBreakpoints,
    toggleAllBreakpoints,
    addWatch,
    removeWatch,
    setVariableValue,
    setGpioOverride,
    appendConsole,
  } = useDebugStore();

  const [openSections, setOpenSections] = useState({
    variables: true,
    watch: true,
    callStack: true,
    gpio: true,
    breakpoints: true,
    toolchain: false,
    diagnostics: false,
  });

  const [varScopeTab, setVarScopeTab] = useState<'all' | 'locals' | 'globals' | 'registers'>('all');
  const [newWatchExpr, setNewWatchExpr] = useState('');
  const [editingVarName, setEditingVarName] = useState<string | null>(null);
  const [editingVarVal, setEditingVarVal] = useState('');
  const [editingBpId, setEditingBpId] = useState<string | null>(null);
  const [bpConditionDraft, setBpConditionDraft] = useState('');
  const [bpHitDraft, setBpHitDraft] = useState('');
  const [bpLogDraft, setBpLogDraft] = useState('');
  const [selectedProbe, setSelectedProbe] = useState('esp-prog');
  const [newPinNumber, setNewPinNumber] = useState('18');
  const [newPinValue, setNewPinValue] = useState('1500');

  const [toolBusy, setToolBusy] = useState<'ini' | 'elf' | null>(null);

  useEffect(() => {
    void refreshCapabilities();
  }, [boardConfig.environment, refreshCapabilities]);

  useEffect(() => {
    if (buildProgress.status === 'success') {
      void refreshCapabilities();
    }
  }, [buildProgress.status, refreshCapabilities]);

  useEffect(() => {
    if (capabilities?.debugTool) {
      setSelectedProbe(capabilities.debugTool);
    }
  }, [capabilities?.debugTool]);

  const errors = problems.filter((p) => p.severity === 'error');
  const warnings = problems.filter((p) => p.severity === 'warning');
  const isSessionActive = status === 'running' || status === 'paused' || status === 'starting';

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleReset = async () => {
    const res = await resetBoard();
    if (res.success) {
      notificationService.success(`Reset signal sent to ${boardConfig.port || 'target'}`);
    } else {
      notificationService.error(res.error || 'Could not reset target board');
    }
  };

  const handleRevealFileLine = async (file: string, line: number) => {
    const norm = normalizeDebugPath(file);
    const existing = openFiles.find((f) => normalizeDebugPath(f.path) === norm);
    if (existing) {
      setActiveFile(existing.path);
    } else {
      await openFileFromDisk(norm);
    }
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('editor:reveal-line', { detail: { line } }));
    }, 40);
  };

  const handleAddBreakpointAtCursor = () => {
    const targetFile = activeFilePath || 'src/main.cpp';
    const targetLine = cursorPosition.lineNumber || 1;
    toggleBreakpoint(targetFile, targetLine);
    notificationService.info(`Toggled breakpoint at ${normalizeDebugPath(targetFile)}:${targetLine}`);
  };

  const handleInspectElf = async () => {
    const ide = (window as any).ideBackend;
    if (!ide?.debug?.inspectElf) {
      notificationService.warning('ELF inspection requires the Electron backend.');
      return;
    }
    const res = await ide.debug.inspectElf(boardConfig.environment);
    setActiveTab('debug');
    setBottomPanelVisible(true);
    if (!res?.success) {
      appendConsole('error', `[ELF Inspector] ${res?.error || 'Could not inspect ELF'}`);
      notificationService.error(res?.error || 'Could not inspect firmware.elf');
      return;
    }
    const count = res.symbols?.length || 0;
    appendConsole(
      'system',
      `[ELF Inspector] ${res.elfPath} (${Math.round((res.sizeBytes || 0) / 1024)} KB) — ${count} symbols indexed.`
    );
    if (res.symbols?.length) {
      appendConsole(
        'result',
        res.symbols
          .slice(0, 15)
          .map((s: any) => `${s.address} [${s.kind}] ${s.name}`)
          .join('\n')
      );
    }
    notificationService.success(`Inspected ELF (${count} symbols)`);
  };

  const handleConfigureHardware = async () => {
    const res = await configureHardwareDebug({
      debugTool: selectedProbe,
      debugInitBreak: 'tbreak setup',
      enableDebugBuild: true,
    });
    if (res.success) {
      notificationService.success(`Configured platformio.ini with debug_tool = ${selectedProbe}`);
    } else {
      notificationService.error(res.error || 'Could not update platformio.ini');
    }
  };

  const filteredVariables = variables.filter((v) => {
    if (varScopeTab === 'locals') return v.scope === 'local' || v.scope === 'arg';
    if (varScopeTab === 'globals') return v.scope === 'global' || v.scope === 'peripheral';
    return true;
  });

  const statusLabel =
    status === 'paused'
      ? `PAUSED @ ${activeLocation ? `${activeLocation.file}:${activeLocation.line}` : ''}`
      : status.toUpperCase();

  return (
    <div className="sidebar-panel-shell">
      <SidebarViewHeader
        title="RUN AND DEBUG"
        badge={isSessionActive ? status.toUpperCase() : boardConfig.environment}
        actions={
          <button
            type="button"
            className="sidebar-icon-action"
            onClick={() => {
              setActiveTab('debug');
              setBottomPanelVisible(true);
            }}
            title="Open Debug Console"
          >
            <TerminalSquare size={13} />
          </button>
        }
      />

      <div className="sidebar-panel-scroll" style={{ gap: '0px' }}>
        {/* Launch & Debug Control Bar */}
        <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '10.5px', color: 'var(--text-muted)', fontWeight: 600 }}>
              DEBUG PROFILE
            </label>
            <select
              aria-label="Debug Profile"
              value={mode}
              disabled={isSessionActive}
              onChange={(e) => setMode(e.target.value as DebugMode)}
              style={{ width: '100%', height: '28px', fontSize: '12px' }}
            >
              <option value="simulator">Interactive Simulator (C++ Trace)</option>
              <option value="gdb-mi">Hardware GDB / OpenOCD (MI2)</option>
              <option value="platformio">PlatformIO Debug (pio debug)</option>
            </select>
          </div>

          {!isSessionActive ? (
            <button
              type="button"
              className="sidebar-btn-primary"
              onClick={() => void startDebugging()}
              style={{ width: '100%', height: '30px' }}
            >
              <Play size={13} />
              <span>Start Debugging (F5)</span>
            </button>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '4px 8px',
                  borderRadius: 'var(--radius-small)',
                  backgroundColor: status === 'paused' ? 'color-mix(in srgb, var(--warning) 12%, transparent)' : 'color-mix(in srgb, var(--success) 12%, transparent)',
                  border: `1px solid ${status === 'paused' ? 'color-mix(in srgb, var(--warning) 35%, transparent)' : 'color-mix(in srgb, var(--success) 35%, transparent)'}`,
                  fontSize: '11px',
                  fontWeight: 600,
                  color: status === 'paused' ? 'var(--warning)' : 'var(--success)',
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {statusLabel}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '4px' }}>
                {status === 'paused' ? (
                  <button
                    type="button"
                    title="Continue (F5)"
                    className="sidebar-btn-primary"
                    style={{ padding: 0, height: '26px' }}
                    onClick={continueExecution}
                  >
                    <Play size={13} />
                  </button>
                ) : (
                  <button
                    type="button"
                    title="Pause (F6)"
                    className="sidebar-btn-secondary"
                    style={{ padding: 0, height: '26px' }}
                    onClick={pauseExecution}
                  >
                    <Pause size={13} />
                  </button>
                )}
                <button
                  type="button"
                  title="Step Over (F10)"
                  disabled={status !== 'paused'}
                  className="sidebar-btn-secondary"
                  style={{ padding: 0, height: '26px', opacity: status === 'paused' ? 1 : 0.45 }}
                  onClick={stepOver}
                >
                  <StepForward size={13} />
                </button>
                <button
                  type="button"
                  title="Step Into (F11)"
                  disabled={status !== 'paused'}
                  className="sidebar-btn-secondary"
                  style={{ padding: 0, height: '26px', opacity: status === 'paused' ? 1 : 0.45 }}
                  onClick={stepInto}
                >
                  <ArrowDown size={13} />
                </button>
                <button
                  type="button"
                  title="Step Out (Shift+F11)"
                  disabled={status !== 'paused'}
                  className="sidebar-btn-secondary"
                  style={{ padding: 0, height: '26px', opacity: status === 'paused' ? 1 : 0.45 }}
                  onClick={stepOut}
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  title="Restart (Ctrl+Shift+F5)"
                  className="sidebar-btn-secondary"
                  style={{ padding: 0, height: '26px' }}
                  onClick={() => void restartDebugging()}
                >
                  <RotateCcw size={12} />
                </button>
                <button
                  type="button"
                  title="Stop (Shift+F5)"
                  className="sidebar-btn-secondary"
                  style={{ padding: 0, height: '26px', color: 'var(--error)' }}
                  onClick={() => void stopDebugging()}
                >
                  <Square size={12} />
                </button>
              </div>

              {status === 'paused' && (
                <button
                  type="button"
                  className="sidebar-btn-secondary"
                  style={{ height: '24px', fontSize: '11px', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  onClick={runToCursor}
                >
                  Run to Cursor ({normalizeDebugPath(activeFilePath || 'src/main.cpp')}:{cursorPosition.lineNumber})
                </button>
              )}
              {pauseReason && (
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Reason: {pauseReason}
                </div>
              )}
            </div>
          )}

          {/* Options row */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', fontSize: '11.5px', color: 'var(--text-secondary)' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={stopOnEntry}
                onChange={(e) => setStopOnEntry(e.target.checked)}
                style={{ width: '13px', height: '13px' }}
              />
              Stop on entry
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={forwardSerialToMonitor}
                onChange={(e) => setForwardSerialToMonitor(e.target.checked)}
                style={{ width: '13px', height: '13px' }}
              />
              Mirror Serial
            </label>
          </div>

          {/* Quick Hardware Build & Flash row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '5px' }}>
            <button
              type="button"
              className="sidebar-btn-secondary"
              style={{ height: '25px', fontSize: '11px', padding: '0 6px' }}
              onClick={() => {
                setActiveTab('build');
                setBottomPanelVisible(true);
                void startBuild();
              }}
            >
              <Hammer size={12} />
              <span>Verify</span>
            </button>
            <button
              type="button"
              className="sidebar-btn-secondary"
              style={{ height: '25px', fontSize: '11px', padding: '0 6px' }}
              onClick={() => {
                setActiveTab('build');
                setBottomPanelVisible(true);
                void startUpload();
              }}
            >
              <Upload size={12} />
              <span>Flash</span>
            </button>
            <button
              type="button"
              className="sidebar-btn-secondary"
              style={{ height: '25px', fontSize: '11px', padding: '0 6px' }}
              onClick={() => void handleReset()}
            >
              <RotateCcw size={12} />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* VARIABLES SECTION */}
        <button type="button" className="debug-accordion-header" onClick={() => toggleSection('variables')}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            {openSections.variables ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            VARIABLES
          </span>
          <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
            {varScopeTab === 'registers' ? registers.length : filteredVariables.length}
          </span>
        </button>
        {openSections.variables && (
          <div style={{ padding: '6px 10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', fontSize: '10.5px' }}>
              {(['all', 'locals', 'globals', 'registers'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setVarScopeTab(tab)}
                  style={{
                    padding: '2px 7px',
                    borderRadius: '4px',
                    backgroundColor: varScopeTab === tab ? 'var(--accent-primary)' : 'var(--bg-hover)',
                    color: varScopeTab === tab ? 'var(--on-accent, #ffffff)' : 'var(--text-secondary)',
                    fontWeight: 600,
                    textTransform: 'capitalize',
                  }}
                >
                  {tab}
                </button>
              ))}
            </div>

            {status !== 'paused' ? (
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', padding: '4px 2px' }}>
                Start and pause debugging to inspect live variables &amp; registers.
              </div>
            ) : varScopeTab === 'registers' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', fontFamily: 'var(--font-code)', fontSize: '11.5px' }}>
                {registers.map((reg) => (
                  <div key={reg.name} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 4px', borderRadius: '3px' }}>
                    <span style={{ color: 'var(--syntax-keyword)' }}>{reg.name}</span>
                    <span style={{ color: 'var(--text-primary)' }}>{reg.value}</span>
                  </div>
                ))}
              </div>
            ) : filteredVariables.length === 0 ? (
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>No variables in this scope.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', fontFamily: 'var(--font-code)', fontSize: '11.5px' }}>
                {filteredVariables.map((v) => (
                  <div
                    key={`${v.scope}:${v.name}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '6px',
                      padding: '2px 4px',
                      borderRadius: '3px',
                      backgroundColor: v.changed ? 'color-mix(in srgb, var(--info) 12%, transparent)' : 'transparent',
                    }}
                    title={`${v.type} (${v.scope})`}
                  >
                    <span style={{ color: 'var(--syntax-keyword)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {v.name}
                    </span>

                    {editingVarName === v.name ? (
                      <form
                        style={{ display: 'flex', alignItems: 'center', gap: '3px' }}
                        onSubmit={(e) => {
                          e.preventDefault();
                          const res = setVariableValue(v.name, editingVarVal);
                          if (!res.success) notificationService.error(res.error || 'Could not set value');
                          setEditingVarName(null);
                        }}
                      >
                        <input
                          autoFocus
                          value={editingVarVal}
                          onChange={(e) => setEditingVarVal(e.target.value)}
                          style={{ width: '78px', height: '20px', fontSize: '11px', padding: '0 4px' }}
                        />
                        <button type="submit" className="sidebar-icon-action" title="Apply">
                          <Check size={11} />
                        </button>
                      </form>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
                        <span style={{ color: v.changed ? 'var(--info)' : 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {v.value}
                        </span>
                        {v.editable && (
                          <button
                            type="button"
                            title={`Edit ${v.name}`}
                            className="sidebar-icon-action"
                            style={{ width: '16px', height: '16px' }}
                            onClick={() => {
                              setEditingVarName(v.name);
                              setEditingVarVal(v.value.replace(/^"|"$/g, ''));
                            }}
                          >
                            <Edit3 size={10} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* WATCH SECTION */}
        <button type="button" className="debug-accordion-header" onClick={() => toggleSection('watch')}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            {openSections.watch ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            WATCH
          </span>
          <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{watchExpressions.length}</span>
        </button>
        {openSections.watch && (
          <div style={{ padding: '6px 10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <form
              style={{ display: 'flex', gap: '4px' }}
              onSubmit={(e) => {
                e.preventDefault();
                if (!newWatchExpr.trim()) return;
                addWatch(newWatchExpr);
                setNewWatchExpr('');
              }}
            >
              <input
                type="text"
                placeholder="Add expression (e.g. tiltAngle > 15)"
                value={newWatchExpr}
                onChange={(e) => setNewWatchExpr(e.target.value)}
                style={{ flex: 1, minWidth: 0, height: '24px', fontSize: '11.5px', fontFamily: 'var(--font-code)' }}
              />
              <button type="submit" className="sidebar-btn-secondary" style={{ height: '24px', padding: '0 8px' }} title="Add Watch">
                <Plus size={12} />
              </button>
            </form>

            {watchExpressions.map((w) => (
              <div
                key={w.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '6px',
                  fontFamily: 'var(--font-code)',
                  fontSize: '11.5px',
                  padding: '2px 4px',
                }}
              >
                <span style={{ color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  <Eye size={11} style={{ display: 'inline', marginRight: '4px', verticalAlign: 'middle' }} />
                  {w.expression}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
                  <span style={{ color: w.error ? 'var(--error)' : 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {w.value}
                  </span>
                  <button
                    type="button"
                    className="sidebar-icon-action"
                    style={{ width: '16px', height: '16px' }}
                    title="Remove watch"
                    onClick={() => removeWatch(w.id)}
                  >
                    <X size={11} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* CALL STACK SECTION */}
        <button type="button" className="debug-accordion-header" onClick={() => toggleSection('callStack')}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            {openSections.callStack ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            CALL STACK
          </span>
          <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{stackFrames.length}</span>
        </button>
        {openSections.callStack && (
          <div style={{ padding: '6px 10px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
            {stackFrames.length === 0 ? (
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>Not running.</div>
            ) : (
              stackFrames.map((frame) => {
                const isSelected = frame.id === selectedFrameId;
                return (
                  <button
                    key={`${frame.id}-${frame.name}`}
                    type="button"
                    onClick={() => selectStackFrame(frame.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '6px',
                      padding: '4px 6px',
                      borderRadius: '4px',
                      backgroundColor: isSelected ? 'var(--bg-selected)' : 'transparent',
                      textAlign: 'left',
                      fontSize: '11.5px',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--text-primary)', fontWeight: isSelected ? 600 : 400 }}>
                      <Layers size={11} color={isSelected ? 'var(--accent-primary)' : 'var(--text-muted)'} />
                      {frame.name}()
                    </span>
                    <span style={{ color: 'var(--text-muted)', fontSize: '10.5px' }}>
                      {frame.file.split('/').pop()}:{frame.line}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        )}

        {/* GPIO & PERIPHERALS SECTION */}
        <button type="button" className="debug-accordion-header" onClick={() => toggleSection('gpio')}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            {openSections.gpio ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            GPIO &amp; PERIPHERALS
          </span>
          <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{gpioPins.length}</span>
        </button>
        {openSections.gpio && (
          <div style={{ padding: '6px 10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {gpioPins.length === 0 ? (
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                Pins appear automatically as firmware runs pinMode() / digitalWrite().
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px' }}>
                {gpioPins.map((pin) => (
                  <div
                    key={String(pin.pin)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '3px 6px',
                      backgroundColor: 'var(--bg-main)',
                      border: '1px solid var(--border-secondary)',
                      borderRadius: '4px',
                    }}
                  >
                    <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                      GPIO {pin.pin} {pin.label ? `(${pin.label})` : ''}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>{pin.mode}</span>
                      <span
                        style={{
                          padding: '1px 5px',
                          borderRadius: '3px',
                          fontWeight: 700,
                          backgroundColor: pin.value ? 'color-mix(in srgb, var(--success) 16%, transparent)' : 'var(--bg-hover)',
                          color: pin.value ? 'var(--success)' : 'var(--text-muted)',
                        }}
                      >
                        {pin.value === 1 ? 'HIGH' : pin.value === 0 ? 'LOW' : pin.value}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form
              style={{ display: 'flex', gap: '4px', alignItems: 'center' }}
              onSubmit={(e) => {
                e.preventDefault();
                const pin = Number(newPinNumber) || newPinNumber;
                const val = Number(newPinValue) || 0;
                setGpioOverride(pin, val);
                notificationService.info(`Injected GPIO ${pin} value = ${val}`);
              }}
            >
              <input
                type="text"
                value={newPinNumber}
                onChange={(e) => setNewPinNumber(e.target.value)}
                title="Pin number"
                placeholder="Pin"
                style={{ width: '46px', height: '22px', fontSize: '11px', padding: '0 6px' }}
              />
              <input
                type="text"
                value={newPinValue}
                onChange={(e) => setNewPinValue(e.target.value)}
                title="Simulated value (0/1 or pulse/ADC)"
                placeholder="Val"
                style={{ flex: 1, minWidth: 0, height: '22px', fontSize: '11px', padding: '0 6px' }}
              />
              <button type="submit" className="sidebar-btn-secondary" style={{ height: '22px', fontSize: '10.5px', padding: '0 7px' }}>
                Inject
              </button>
            </form>
          </div>
        )}

        {/* BREAKPOINTS SECTION */}
        <button type="button" className="debug-accordion-header" onClick={() => toggleSection('breakpoints')}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            {openSections.breakpoints ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            BREAKPOINTS
          </span>
          <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{breakpoints.length}</span>
        </button>
        {openSections.breakpoints && (
          <div style={{ padding: '6px 10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <button
                type="button"
                className="sidebar-btn-secondary"
                style={{ flex: 1, height: '23px', fontSize: '11px' }}
                onClick={handleAddBreakpointAtCursor}
              >
                <Plus size={12} />
                <span>At Cursor (F9)</span>
              </button>
              <button
                type="button"
                className="sidebar-icon-action"
                title="Enable all breakpoints"
                onClick={() => toggleAllBreakpoints(true)}
              >
                <Check size={12} />
              </button>
              <button
                type="button"
                className="sidebar-icon-action"
                title="Clear all breakpoints"
                onClick={clearBreakpoints}
              >
                <Trash2 size={12} />
              </button>
            </div>

            {breakpoints.length === 0 ? (
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                Click in the editor gutter or press F9 to toggle breakpoints.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {breakpoints.map((bp) => (
                  <div
                    key={bp.id}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                      padding: '4px 6px',
                      borderRadius: '4px',
                      backgroundColor: 'var(--bg-main)',
                      border: '1px solid var(--border-secondary)',
                      fontSize: '11.5px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <input
                        type="checkbox"
                        checked={bp.enabled}
                        onChange={(e) => updateBreakpoint(bp.id, { enabled: e.target.checked })}
                        style={{ width: '13px', height: '13px' }}
                      />
                      <button
                        type="button"
                        onClick={() => void handleRevealFileLine(bp.file, bp.line)}
                        style={{
                          flex: 1,
                          textAlign: 'left',
                          color: bp.enabled ? 'var(--text-primary)' : 'var(--text-muted)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {bp.file}:{bp.line}
                      </button>
                      {bp.hitCount > 0 && (
                        <span style={{ fontSize: '10px', color: 'var(--accent-bright)', fontWeight: 600 }}>
                          ×{bp.hitCount}
                        </span>
                      )}
                      <button
                        type="button"
                        className="sidebar-icon-action"
                        style={{ width: '18px', height: '18px' }}
                        title="Edit condition / hit count / logpoint"
                        onClick={() => {
                          if (editingBpId === bp.id) {
                            setEditingBpId(null);
                          } else {
                            setEditingBpId(bp.id);
                            setBpConditionDraft(bp.condition || '');
                            setBpHitDraft(bp.hitCondition ? String(bp.hitCondition) : '');
                            setBpLogDraft(bp.logMessage || '');
                          }
                        }}
                      >
                        <Sliders size={11} />
                      </button>
                      <button
                        type="button"
                        className="sidebar-icon-action"
                        style={{ width: '18px', height: '18px' }}
                        title="Remove breakpoint"
                        onClick={() => removeBreakpoint(bp.id)}
                      >
                        <X size={11} />
                      </button>
                    </div>

                    {(bp.condition || bp.hitCondition || bp.logMessage) && editingBpId !== bp.id && (
                      <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', paddingLeft: '19px' }}>
                        {bp.condition ? `if (${bp.condition}) ` : ''}
                        {bp.hitCondition ? `hits >= ${bp.hitCondition} ` : ''}
                        {bp.logMessage ? `log: "${bp.logMessage}"` : ''}
                      </div>
                    )}

                    {editingBpId === bp.id && (
                      <form
                        style={{ display: 'flex', flexDirection: 'column', gap: '4px', paddingTop: '4px' }}
                        onSubmit={(e) => {
                          e.preventDefault();
                          updateBreakpoint(bp.id, {
                            condition: bpConditionDraft.trim() || undefined,
                            hitCondition: bpHitDraft.trim() ? parseInt(bpHitDraft.trim(), 10) : undefined,
                            logMessage: bpLogDraft.trim() || undefined,
                          });
                          setEditingBpId(null);
                        }}
                      >
                        <input
                          type="text"
                          placeholder="Condition (e.g. tiltAngle > 15)"
                          value={bpConditionDraft}
                          onChange={(e) => setBpConditionDraft(e.target.value)}
                          style={{ height: '22px', fontSize: '11px' }}
                        />
                        <input
                          type="number"
                          placeholder="Hit count (break when >= N)"
                          value={bpHitDraft}
                          onChange={(e) => setBpHitDraft(e.target.value)}
                          style={{ height: '22px', fontSize: '11px' }}
                        />
                        <input
                          type="text"
                          placeholder="Logpoint (e.g. dist={distance})"
                          value={bpLogDraft}
                          onChange={(e) => setBpLogDraft(e.target.value)}
                          style={{ height: '22px', fontSize: '11px' }}
                        />
                        <button type="submit" className="sidebar-btn-primary" style={{ height: '22px', fontSize: '11px' }}>
                          Save Rule
                        </button>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TOOLCHAIN & HARDWARE PROBE SECTION */}
        <div className="debug-accordion-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <button
            type="button"
            onClick={() => toggleSection('toolchain')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flex: 1, textAlign: 'left', font: 'inherit', color: 'inherit' }}
          >
            {openSections.toolchain ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            TOOLCHAIN &amp; PROBE
          </button>
          <button
            type="button"
            className="sidebar-icon-action"
            title="Refresh debug toolchain capabilities"
            aria-label="Refresh debug toolchain capabilities"
            onClick={() => void refreshCapabilities()}
          >
            <RefreshCw size={11} />
          </button>
        </div>
        {openSections.toolchain && (
          <div style={{ padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div className="sidebar-kv-list">
              <div className="sidebar-kv-row">
                <span>Board</span>
                <strong>{boardConfig.board}</strong>
              </div>
              <div className="sidebar-kv-row">
                <span>Environment</span>
                <strong>{boardConfig.environment}</strong>
              </div>
              <div className="sidebar-kv-row">
                <span>Serial Port</span>
                <strong>{connection.port || boardConfig.port || 'Auto-detect'}</strong>
              </div>
              <div className="sidebar-kv-row">
                <span>Firmware ELF</span>
                <strong style={{ color: capabilities?.elfExists ? 'var(--success)' : 'var(--warning)' }}>
                  {capabilities?.elfExists
                    ? `Ready (${Math.round((capabilities.elfSizeBytes || 0) / 1024)} KB)`
                    : 'Not built yet'}
                </strong>
              </div>
              <div className="sidebar-kv-row">
                <span>GDB Binary</span>
                <strong>{capabilities?.gdbPath ? capabilities.gdbPath.split(/[/\\]/).pop() : 'Unavailable'}</strong>
              </div>
              <div className="sidebar-kv-row">
                <span>OpenOCD</span>
                <strong>{capabilities?.openocdPath ? 'Installed' : 'Not detected'}</strong>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>Hardware JTAG / SWD Probe</label>
              <select
                value={selectedProbe}
                onChange={(e) => setSelectedProbe(e.target.value)}
                style={{ height: '26px', fontSize: '11.5px' }}
              >
                {(capabilities?.supportedProbes || [
                  { id: 'esp-prog', label: 'ESP-Prog (FT2232H JTAG)' },
                  { id: 'esp-builtin', label: 'ESP USB JTAG (Built-in)' },
                  { id: 'stlink', label: 'ST-Link V2 / V3' },
                  { id: 'cmsis-dap', label: 'CMSIS-DAP / Picoprobe' },
                  { id: 'jlink', label: 'Segger J-Link' },
                  { id: 'avr-stub', label: 'AVR Serial GDBStub' },
                ]).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px' }}>
              <button
                type="button"
                disabled={toolBusy !== null}
                className="sidebar-btn-secondary"
                style={{ height: '25px', fontSize: '11px', opacity: toolBusy === 'ini' ? 0.65 : 1 }}
                onClick={async () => {
                  setToolBusy('ini');
                  try { await handleConfigureHardware(); } finally { setToolBusy(null); }
                }}
              >
                <Wrench size={11} />
                <span>{toolBusy === 'ini' ? 'Applying...' : 'Apply to .ini'}</span>
              </button>
              <button
                type="button"
                disabled={toolBusy !== null}
                className="sidebar-btn-secondary"
                style={{ height: '25px', fontSize: '11px', opacity: toolBusy === 'elf' ? 0.65 : 1 }}
                onClick={async () => {
                  setToolBusy('elf');
                  try { await handleInspectElf(); } finally { setToolBusy(null); }
                }}
              >
                <Radio size={11} />
                <span>{toolBusy === 'elf' ? 'Inspecting...' : 'Inspect ELF'}</span>
              </button>
            </div>
          </div>
        )}

        {/* DIAGNOSTICS & CACHE SECTION */}
        <button type="button" className="debug-accordion-header" onClick={() => toggleSection('diagnostics')}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            {openSections.diagnostics ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            DIAGNOSTICS &amp; CACHE
          </span>
          <span style={{ fontSize: '10px', color: errors.length > 0 ? 'var(--error)' : 'var(--text-muted)' }}>
            {errors.length}E / {warnings.length}W
          </span>
        </button>
        {openSections.diagnostics && (
          <div style={{ padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', gap: '12px', fontSize: '12px' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--error)' }}>
                <AlertCircle size={13} />
                {errors.length} Errors
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--warning)' }}>
                <AlertTriangle size={13} />
                {warnings.length} Warnings
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px' }}>
              <button
                type="button"
                className="sidebar-btn-secondary"
                style={{ height: '25px', fontSize: '11px' }}
                onClick={() => {
                  setActiveTab('problems');
                  setBottomPanelVisible(true);
                }}
              >
                <Bug size={11} />
                <span>Problems</span>
              </button>
              <button
                type="button"
                className="sidebar-btn-secondary"
                style={{ height: '25px', fontSize: '11px' }}
                onClick={() => void cleanBuild()}
              >
                <Cpu size={11} />
                <span>Clean Cache</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
