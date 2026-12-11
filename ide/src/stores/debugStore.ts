import { create } from 'zustand';
import {
  DebugBreakpoint,
  DebugCapabilities,
  DebugConsoleEntry,
  DebugConsoleEntryKind,
  DebugLocation,
  DebugMode,
  DebugSessionStatus,
  DebugStackFrame,
  DebugVariable,
  GpioPinState,
  WatchExpression,
} from '../types/debug';
import { FirmwareDebugEngine, normalizeDebugPath } from '../services/firmwareDebugEngine';
import { useEditorStore } from './editorStore';
import { useProjectStore } from './projectStore';
import { usePanelStore } from './panelStore';
import { useAppStore } from './appStore';
import { notificationService } from '../services/notificationService';

interface DebugStore {
  mode: DebugMode;
  status: DebugSessionStatus;
  stopOnEntry: boolean;
  forwardSerialToMonitor: boolean;
  capabilities: DebugCapabilities | null;
  breakpoints: DebugBreakpoint[];
  stackFrames: DebugStackFrame[];
  selectedFrameId: number;
  variables: DebugVariable[];
  registers: Array<{ name: string; value: string }>;
  gpioPins: GpioPinState[];
  watchExpressions: WatchExpression[];
  consoleLogs: DebugConsoleEntry[];
  activeLocation: DebugLocation | null;
  pauseReason: string | null;

  setMode: (mode: DebugMode) => void;
  setStopOnEntry: (stop: boolean) => void;
  setForwardSerialToMonitor: (forward: boolean) => void;
  refreshCapabilities: () => Promise<void>;
  configureHardwareDebug: (options: {
    debugTool?: string;
    debugInitBreak?: string;
    enableDebugBuild?: boolean;
  }) => Promise<{ success: boolean; error?: string }>;

  startDebugging: () => Promise<void>;
  stopDebugging: () => Promise<void>;
  restartDebugging: () => Promise<void>;
  continueExecution: () => void;
  pauseExecution: () => void;
  stepOver: () => void;
  stepInto: () => void;
  stepOut: () => void;
  runToCursor: () => void;
  selectStackFrame: (frameId: number) => void;

  toggleBreakpoint: (file: string, line: number) => void;
  updateBreakpoint: (id: string, patch: Partial<DebugBreakpoint>) => void;
  removeBreakpoint: (id: string) => void;
  clearBreakpoints: () => void;
  toggleAllBreakpoints: (enabled: boolean) => void;

  addWatch: (expression: string) => void;
  updateWatch: (id: string, expression: string) => void;
  removeWatch: (id: string) => void;
  refreshWatches: () => void;

  setVariableValue: (name: string, newValue: string) => { success: boolean; error?: string };
  setGpioOverride: (pin: number | string, value: number) => void;
  evaluateConsoleCommand: (input: string) => void;
  appendConsole: (kind: DebugConsoleEntryKind, text: string) => void;
  clearConsole: () => void;
}

let simRunnerTimer: number | null = null;
let backendUnsubEvent: (() => void) | null = null;
let backendUnsubLog: (() => void) | null = null;

function nowTimestamp(): string {
  const d = new Date();
  return `${d.toTimeString().split(' ')[0]}.${String(d.getMilliseconds()).padStart(3, '0')}`;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

async function revealLocationInEditor(location: DebugLocation | null): Promise<void> {
  if (!location || !location.file) return;
  const editor = useEditorStore.getState();
  const normTarget = normalizeDebugPath(location.file);
  const existing = editor.openFiles.find((f) => normalizeDebugPath(f.path) === normTarget);
  if (existing) {
    if (editor.activeFilePath !== existing.path) {
      editor.setActiveFile(existing.path);
    }
  } else {
    await editor.openFileFromDisk(normTarget);
  }
  window.setTimeout(() => {
    window.dispatchEvent(new CustomEvent('editor:reveal-line', { detail: { line: location.line } }));
  }, 40);
}

function stopSimTimer(): void {
  if (simRunnerTimer !== null) {
    window.clearInterval(simRunnerTimer);
    simRunnerTimer = null;
  }
}

function cleanupBackendListeners(): void {
  if (backendUnsubEvent) {
    backendUnsubEvent();
    backendUnsubEvent = null;
  }
  if (backendUnsubLog) {
    backendUnsubLog();
    backendUnsubLog = null;
  }
}

const simEngine = new FirmwareDebugEngine({
  onSerialOutput: (text) => {
    useDebugStore.getState().appendConsole('target', `[Target Serial] ${text}`);
    if (useDebugStore.getState().forwardSerialToMonitor) {
      usePanelStore.getState().addSerialLog(text, 'rx');
    }
  },
  onLogpoint: (text) => {
    useDebugStore.getState().appendConsole('logpoint', text);
  },
  onSystemLog: (text) => {
    useDebugStore.getState().appendConsole('system', text);
  },
});

function syncSimulatorSnapshot(pausedLocation: DebugLocation | null, reason?: string): void {
  const board = useProjectStore.getState().boardConfig;
  const archLabel = `${board.platform} ${board.board} ${board.environment}`;
  const selectedId = useDebugStore.getState().selectedFrameId;
  const frames = simEngine.getCallStack();
  const validSelectedId = frames.some((f) => f.id === selectedId) ? selectedId : (frames[0]?.id ?? 0);
  const variables = simEngine.getVariables(validSelectedId || undefined, archLabel);
  const registers = simEngine.getRegisters(archLabel);
  const gpioPins = simEngine.getGpioPins();

  useDebugStore.setState({
    stackFrames: frames,
    selectedFrameId: validSelectedId,
    variables,
    registers,
    gpioPins,
    activeLocation: pausedLocation,
    pauseReason: reason || null,
  });

  useDebugStore.getState().refreshWatches();
  if (pausedLocation) {
    void revealLocationInEditor(pausedLocation);
  }
}

export const useDebugStore = create<DebugStore>((set, get) => ({
  mode: 'simulator',
  status: 'idle',
  stopOnEntry: true,
  forwardSerialToMonitor: false,
  capabilities: null,
  breakpoints: [],
  stackFrames: [],
  selectedFrameId: 0,
  variables: [],
  registers: [],
  gpioPins: [],
  watchExpressions: [
    { id: 'w-1', expression: 'millis()', value: '—' },
  ],
  consoleLogs: [
    {
      id: 'init-1',
      timestamp: nowTimestamp(),
      kind: 'system',
      text: '[Turbo Debug] Ready. Set breakpoints in the editor gutter (or press F9) and press F5 or "Start Debugging".',
    },
  ],
  activeLocation: null,
  pauseReason: null,

  setMode: (mode) => set({ mode }),
  setStopOnEntry: (stopOnEntry) => set({ stopOnEntry }),
  setForwardSerialToMonitor: (forwardSerialToMonitor) => set({ forwardSerialToMonitor }),

  appendConsole: (kind, text) =>
    set((state) => ({
      consoleLogs: [
        ...state.consoleLogs.slice(-399),
        { id: makeId('log'), timestamp: nowTimestamp(), kind, text },
      ],
    })),

  clearConsole: () => set({ consoleLogs: [] }),

  refreshCapabilities: async () => {
    const env = useProjectStore.getState().boardConfig.environment;
    const ide = (window as any).ideBackend;
    if (ide?.debug?.getCapabilities) {
      try {
        const res = await ide.debug.getCapabilities(env);
        if (res?.success && res.capabilities) {
          set({ capabilities: res.capabilities });
        }
      } catch (err) {
        console.warn('Failed to fetch debug capabilities:', err);
      }
    }
  },

  configureHardwareDebug: async (options) => {
    const env = useProjectStore.getState().boardConfig.environment;
    const ide = (window as any).ideBackend;
    if (!ide?.debug?.configureIni) {
      return { success: false, error: 'Hardware configuration requires the Electron backend.' };
    }
    const res = await ide.debug.configureIni({ environment: env, ...options });
    if (res?.success && res.capabilities) {
      set({ capabilities: res.capabilities });
      get().appendConsole('system', `[PlatformIO] Configured [env:${env}] for hardware debugging (${options.debugTool || res.capabilities.debugTool}).`);
    }
    return res;
  },

  startDebugging: async () => {
    const state = get();
    stopSimTimer();
    cleanupBackendListeners();

    // Open Debug Console so user immediately sees debug activity
    usePanelStore.getState().setActiveTab('debug');
    useAppStore.getState().setBottomPanelVisible(true);

    const project = useProjectStore.getState();
    const editor = useEditorStore.getState();

    if (state.mode === 'simulator') {
      set({ status: 'starting', pauseReason: null });
      // Gather all open workspace files + ensure src/main.cpp is loaded if on disk
      const sourceFiles = [...editor.openFiles.map((f) => ({ path: f.path, content: f.content }))];
      const ide = (window as any).ideBackend;
      if (ide?.fs?.readFile && !sourceFiles.some((f) => normalizeDebugPath(f.path) === 'src/main.cpp')) {
        try {
          const diskMain = await ide.fs.readFile('src/main.cpp');
          if (diskMain?.success && typeof diskMain.content === 'string') {
            sourceFiles.unshift({ path: 'src/main.cpp', content: diskMain.content });
          }
        } catch {
          // ignore
        }
      }

      simEngine.loadSources(sourceFiles, editor.activeFilePath || undefined);
      // Reset breakpoint hit counts for the new session
      set((s) => ({
        breakpoints: s.breakpoints.map((b) => ({ ...b, hitCount: 0, verified: true })),
      }));

      const entryLoc = simEngine.start();
      if (!entryLoc) {
        set({ status: 'error', activeLocation: null });
        notificationService.error('No debuggable C/C++ entry function (setup/main) found in open files.');
        return;
      }

      get().appendConsole(
        'system',
        `[Simulator] Started ${project.boardConfig.board} (${project.boardConfig.environment}) firmware trace at ${entryLoc.file}:${entryLoc.line}`
      );

      if (state.stopOnEntry) {
        set({ status: 'paused' });
        syncSimulatorSnapshot(entryLoc, 'Paused on entry (setup)');
        notificationService.info(`Debugger paused on entry at ${entryLoc.file}:${entryLoc.line}`);
      } else {
        set({ status: 'running' });
        get().continueExecution();
      }
      return;
    }

    // Real GDB/MI2 or PlatformIO Debug session
    const ide = (window as any).ideBackend;
    if (!ide?.debug?.startSession) {
      get().appendConsole('error', '[DebugBackend] Electron debug backend is unavailable in browser preview mode. Switch to Interactive Simulator mode.');
      set({ status: 'error' });
      return;
    }

    set({ status: 'starting', pauseReason: null });
    get().appendConsole('system', `[DebugBackend] Starting ${state.mode === 'platformio' ? 'PlatformIO Debug (pio debug)' : 'GDB/MI2'} for [${project.boardConfig.environment}]...`);

    backendUnsubLog = ide.debug.onLog((entry: { kind: DebugConsoleEntryKind; text: string }) => {
      get().appendConsole(entry.kind || 'gdb', entry.text);
    });

    backendUnsubEvent = ide.debug.onEvent((ev: any) => {
      if (ev.type === 'running') {
        set({ status: 'running', pauseReason: null });
      } else if (ev.type === 'paused') {
        set({
          status: 'paused',
          activeLocation: ev.location || get().activeLocation,
          pauseReason: ev.reason || 'Paused',
          ...(ev.frames ? { stackFrames: ev.frames, selectedFrameId: ev.frames[0]?.id ?? 0 } : {}),
        });
        if (ev.location) void revealLocationInEditor(ev.location);
        get().refreshWatches();
      } else if (ev.type === 'frames' && Array.isArray(ev.frames)) {
        set({ stackFrames: ev.frames, selectedFrameId: ev.frames[0]?.id ?? 0 });
      } else if (ev.type === 'variables' && Array.isArray(ev.variables)) {
        set({ variables: ev.variables });
      } else if (ev.type === 'stopped') {
        cleanupBackendListeners();
        set({
          status: 'stopped',
          activeLocation: null,
          stackFrames: [],
          variables: [],
          pauseReason: ev.reason || 'Session ended',
        });
      } else if (ev.type === 'error') {
        set({ status: 'error', pauseReason: ev.error || 'Debugger error' });
      }
    });

    const res = await ide.debug.startSession({
      mode: state.mode,
      environment: project.boardConfig.environment,
      breakpoints: state.breakpoints,
      stopOnEntry: state.stopOnEntry,
    });

    if (!res?.success) {
      cleanupBackendListeners();
      set({ status: 'error', pauseReason: res?.error || 'Failed to start debug session' });
      get().appendConsole('error', `[DebugBackend] ${res?.error || 'Failed to launch debugger'}`);
      notificationService.error(res?.error || 'Failed to launch hardware debugger');
      return;
    }

    set({ status: 'running' });
    if (state.mode === 'gdb-mi') {
      await ide.debug.sendCommand('-exec-run');
    }
  },

  stopDebugging: async () => {
    stopSimTimer();
    const state = get();
    if (state.mode !== 'simulator') {
      const ide = (window as any).ideBackend;
      await ide?.debug?.stopSession?.();
      cleanupBackendListeners();
    }
    set({
      status: 'idle',
      activeLocation: null,
      stackFrames: [],
      variables: [],
      registers: [],
      pauseReason: null,
    });
    get().appendConsole('system', '[Debugger] Session stopped.');
  },

  restartDebugging: async () => {
    await get().stopDebugging();
    await get().startDebugging();
  },

  continueExecution: () => {
    const state = get();
    if (state.status !== 'paused' && state.status !== 'running' && state.status !== 'starting') return;

    if (state.mode !== 'simulator') {
      (window as any).ideBackend?.debug?.sendCommand?.('-exec-continue');
      return;
    }

    stopSimTimer();
    set({ status: 'running', pauseReason: null });
    get().appendConsole('gdb', '[Simulator] Continuing execution...');

    simRunnerTimer = window.setInterval(() => {
      const current = get();
      if (current.status !== 'running') {
        stopSimTimer();
        return;
      }

      const res = simEngine.step(
        'continue',
        current.breakpoints,
        (bp) => {
          // Update hit count in store
          set((s) => ({
            breakpoints: s.breakpoints.map((item) =>
              item.id === bp.id ? { ...item, hitCount: bp.hitCount } : item
            ),
          }));
          get().appendConsole(
            'gdb',
            `[Breakpoint] Hit ${bp.file}:${bp.line} (hit #${bp.hitCount}${bp.condition ? `, cond: ${bp.condition}` : ''})`
          );
        },
        4
      );

      if (res.paused) {
        stopSimTimer();
        set({ status: 'paused' });
        syncSimulatorSnapshot(
          res.location,
          res.hitBreakpoint ? `Breakpoint hit at ${res.hitBreakpoint.file}:${res.hitBreakpoint.line}` : 'Paused'
        );
      } else {
        // Keep GPIO & millis updated while running in background
        set({ gpioPins: simEngine.getGpioPins() });
      }
    }, 90);
  },

  pauseExecution: () => {
    const state = get();
    if (state.status !== 'running') return;
    if (state.mode !== 'simulator') {
      (window as any).ideBackend?.debug?.sendCommand?.('-exec-interrupt');
      return;
    }
    stopSimTimer();
    const loc = simEngine.getLocation();
    set({ status: 'paused' });
    syncSimulatorSnapshot(loc, 'Paused by user');
    get().appendConsole('gdb', `[Simulator] Target paused at ${loc ? `${loc.file}:${loc.line}` : 'unknown location'}.`);
  },

  stepOver: () => {
    const state = get();
    if (state.status !== 'paused') return;
    if (state.mode !== 'simulator') {
      (window as any).ideBackend?.debug?.sendCommand?.('-exec-next');
      return;
    }

    const res = simEngine.step(
      'over',
      state.breakpoints,
      (bp) => {
        set((s) => ({
          breakpoints: s.breakpoints.map((item) =>
            item.id === bp.id ? { ...item, hitCount: bp.hitCount } : item
          ),
        }));
      },
      250
    );
    syncSimulatorSnapshot(res.location, 'Step Over');
  },

  stepInto: () => {
    const state = get();
    if (state.status !== 'paused') return;
    if (state.mode !== 'simulator') {
      (window as any).ideBackend?.debug?.sendCommand?.('-exec-step');
      return;
    }

    const res = simEngine.step(
      'into',
      state.breakpoints,
      (bp) => {
        set((s) => ({
          breakpoints: s.breakpoints.map((item) =>
            item.id === bp.id ? { ...item, hitCount: bp.hitCount } : item
          ),
        }));
      },
      1
    );
    syncSimulatorSnapshot(res.location, 'Step Into');
  },

  stepOut: () => {
    const state = get();
    if (state.status !== 'paused') return;
    if (state.mode !== 'simulator') {
      (window as any).ideBackend?.debug?.sendCommand?.('-exec-finish');
      return;
    }

    const res = simEngine.step(
      'out',
      state.breakpoints,
      (bp) => {
        set((s) => ({
          breakpoints: s.breakpoints.map((item) =>
            item.id === bp.id ? { ...item, hitCount: bp.hitCount } : item
          ),
        }));
      },
      400
    );
    syncSimulatorSnapshot(res.location, 'Step Out');
  },

  runToCursor: () => {
    const state = get();
    if (state.status !== 'paused') return;
    const editor = useEditorStore.getState();
    const targetFile = editor.activeFilePath;
    const targetLine = editor.cursorPosition.lineNumber;
    if (!targetFile || !targetLine) return;

    if (state.mode !== 'simulator') {
      (window as any).ideBackend?.debug?.sendCommand?.(`-exec-until ${normalizeDebugPath(targetFile)}:${targetLine}`);
      return;
    }

    const tempBp: DebugBreakpoint = {
      id: '__run_to_cursor__',
      file: normalizeDebugPath(targetFile),
      line: targetLine,
      enabled: true,
      hitCount: 0,
      verified: true,
    };

    const res = simEngine.step(
      'continue',
      [...state.breakpoints, tempBp],
      () => {},
      600
    );
    if (res.paused) {
      syncSimulatorSnapshot(res.location, `Stopped at cursor (${tempBp.file}:${tempBp.line})`);
    } else {
      get().appendConsole('system', `[Simulator] Cursor target ${tempBp.file}:${tempBp.line} was not reached within 600 steps.`);
      syncSimulatorSnapshot(simEngine.getLocation(), 'Paused');
    }
  },

  selectStackFrame: (frameId) => {
    const frame = get().stackFrames.find((f) => f.id === frameId);
    if (!frame) return;
    set({ selectedFrameId: frameId });
    if (get().mode === 'simulator') {
      const board = useProjectStore.getState().boardConfig;
      const variables = simEngine.getVariables(frameId, `${board.platform} ${board.board}`);
      set({ variables });
      get().refreshWatches();
    } else {
      (window as any).ideBackend?.debug?.sendCommand?.(`-stack-select-frame ${frameId}`);
      (window as any).ideBackend?.debug?.sendCommand?.('-stack-list-variables --all-values');
    }
    void revealLocationInEditor({ file: frame.file, line: frame.line });
  },

  toggleBreakpoint: (file, line) => {
    const norm = normalizeDebugPath(file);
    const existing = get().breakpoints.find((b) => normalizeDebugPath(b.file) === norm && b.line === line);
    if (existing) {
      get().removeBreakpoint(existing.id);
      return;
    }

    const bp: DebugBreakpoint = {
      id: makeId('bp'),
      file: norm,
      line,
      enabled: true,
      hitCount: 0,
      verified: true,
    };
    set((s) => ({
      breakpoints: [...s.breakpoints, bp].sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line),
    }));

    if (get().mode !== 'simulator' && (get().status === 'running' || get().status === 'paused')) {
      (window as any).ideBackend?.debug?.sendCommand?.(`-break-insert ${norm}:${line}`);
    }
  },

  updateBreakpoint: (id, patch) =>
    set((s) => ({
      breakpoints: s.breakpoints.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    })),

  removeBreakpoint: (id) => {
    set((s) => ({
      breakpoints: s.breakpoints.filter((b) => b.id !== id),
    }));
  },

  clearBreakpoints: () => set({ breakpoints: [] }),

  toggleAllBreakpoints: (enabled) =>
    set((s) => ({
      breakpoints: s.breakpoints.map((b) => ({ ...b, enabled })),
    })),

  addWatch: (expression) => {
    const trimmed = expression.trim();
    if (!trimmed) return;
    const item: WatchExpression = {
      id: makeId('watch'),
      expression: trimmed,
      value: '—',
    };
    set((s) => ({ watchExpressions: [...s.watchExpressions, item] }));
    get().refreshWatches();
  },

  updateWatch: (id, expression) => {
    set((s) => ({
      watchExpressions: s.watchExpressions.map((w) => (w.id === id ? { ...w, expression } : w)),
    }));
    get().refreshWatches();
  },

  removeWatch: (id) =>
    set((s) => ({
      watchExpressions: s.watchExpressions.filter((w) => w.id !== id),
    })),

  refreshWatches: () => {
    const state = get();
    if (state.status !== 'paused') return;

    if (state.mode === 'simulator') {
      const updated = state.watchExpressions.map((w) => {
        const res = simEngine.evaluateExpression(w.expression, state.selectedFrameId || undefined);
        return res.error
          ? { ...w, value: res.error, error: res.error, type: undefined }
          : { ...w, value: res.value ?? 'undefined', type: res.type, error: undefined };
      });
      set({ watchExpressions: updated });
    } else {
      for (const w of state.watchExpressions) {
        (window as any).ideBackend?.debug?.sendCommand?.(`-data-evaluate-expression "${w.expression.replace(/"/g, '\\"')}"`);
      }
    }
  },

  setVariableValue: (name, newValue) => {
    const state = get();
    if (state.status !== 'paused') {
      return { success: false, error: 'Target must be paused to modify variables.' };
    }
    if (state.mode === 'simulator') {
      const res = simEngine.setVariable(name, newValue, state.selectedFrameId || undefined);
      if (res.success) {
        syncSimulatorSnapshot(state.activeLocation, state.pauseReason || undefined);
        get().appendConsole('result', `[Watch/Var] Set ${name} = ${newValue}`);
      }
      return res;
    }
    (window as any).ideBackend?.debug?.sendCommand?.(`-gdb-set var ${name}=${newValue}`);
    return { success: true };
  },

  setGpioOverride: (pin, value) => {
    simEngine.setGpioOverride(pin, value);
    set({ gpioPins: simEngine.getGpioPins() });
    get().appendConsole('system', `[GPIO] Override pin ${pin} -> ${value}`);
  },

  evaluateConsoleCommand: (rawInput) => {
    const input = rawInput.trim();
    if (!input) return;

    const state = get();
    state.appendConsole('eval', `> ${input}`);

    const lower = input.toLowerCase();

    if (lower === 'help' || lower === '?') {
      state.appendConsole(
        'result',
        [
          'Available Debug Console commands:',
          '  c | continue        Resume execution',
          '  n | next            Step over',
          '  s | step            Step into',
          '  finish | out        Step out',
          '  pause               Pause running target',
          '  bt | backtrace      Print current call stack',
          '  info locals         List variables in scope',
          '  info registers      Show CPU register snapshot',
          '  info breakpoints    List active breakpoints',
          '  gpio                Show GPIO / peripheral pin table',
          '  b <line|file:line>  Toggle breakpoint',
          '  p <expr> | <expr>   Evaluate or assign C++ expression (e.g. tiltAngle = 25)',
          '  clear               Clear Debug Console',
        ].join('\n')
      );
      return;
    }

    if (lower === 'clear' || lower === 'cls') {
      state.clearConsole();
      return;
    }

    if (lower === 'c' || lower === 'continue') {
      state.continueExecution();
      return;
    }
    if (lower === 'n' || lower === 'next') {
      state.stepOver();
      return;
    }
    if (lower === 's' || lower === 'step') {
      state.stepInto();
      return;
    }
    if (lower === 'finish' || lower === 'out') {
      state.stepOut();
      return;
    }
    if (lower === 'pause' || lower === 'interrupt') {
      state.pauseExecution();
      return;
    }

    const bpCmd = input.match(/^b(?:reak)?\s+(?:([^:\s]+):)?(\d+)$/i);
    if (bpCmd) {
      const file = bpCmd[1] || useEditorStore.getState().activeFilePath || 'src/main.cpp';
      const line = parseInt(bpCmd[2], 10);
      state.toggleBreakpoint(file, line);
      state.appendConsole('result', `Toggled breakpoint at ${normalizeDebugPath(file)}:${line}`);
      return;
    }

    if (lower === 'bt' || lower === 'backtrace') {
      if (state.stackFrames.length === 0) {
        state.appendConsole('result', 'No active call stack (start or pause debugging first).');
      } else {
        state.appendConsole(
          'result',
          state.stackFrames.map((f, idx) => `#${idx}  ${f.address} in ${f.name}() at ${f.file}:${f.line}`).join('\n')
        );
      }
      return;
    }

    if (lower === 'info locals' || lower === 'locals') {
      const locals = state.variables.filter((v) => v.scope === 'local' || v.scope === 'arg');
      state.appendConsole(
        'result',
        locals.length > 0 ? locals.map((v) => `${v.name} (${v.type}) = ${v.value}`).join('\n') : 'No local variables in current frame.'
      );
      return;
    }

    if (lower === 'info globals' || lower === 'globals') {
      const globals = state.variables.filter((v) => v.scope === 'global');
      state.appendConsole(
        'result',
        globals.length > 0 ? globals.map((v) => `${v.name} (${v.type}) = ${v.value}`).join('\n') : 'No global variables.'
      );
      return;
    }

    if (lower === 'info registers' || lower === 'registers') {
      state.appendConsole(
        'result',
        state.registers.length > 0 ? state.registers.map((r) => `${r.name.padEnd(8)} ${r.value}`).join('\n') : 'Registers unavailable until paused.'
      );
      return;
    }

    if (lower === 'info breakpoints' || lower === 'breakpoints') {
      state.appendConsole(
        'result',
        state.breakpoints.length > 0
          ? state.breakpoints
              .map((b, i) => `#${i + 1} ${b.enabled ? '[ON ]' : '[OFF]'} ${b.file}:${b.line} hits=${b.hitCount}${b.condition ? ` if (${b.condition})` : ''}`)
              .join('\n')
          : 'No breakpoints set.'
      );
      return;
    }

    if (lower === 'gpio') {
      state.appendConsole(
        'result',
        state.gpioPins.length > 0
          ? state.gpioPins.map((g) => `GPIO ${String(g.pin).padEnd(3)} ${g.label ? `(${g.label}) ` : ''}${g.mode.padEnd(12)} val=${g.value}`).join('\n')
          : 'No GPIO pins configured yet.'
      );
      return;
    }

    if (state.mode !== 'simulator') {
      if (input.startsWith('-')) {
        (window as any).ideBackend?.debug?.sendCommand?.(input);
      } else {
        const expr = input.replace(/^p(?:rint)?\s+/i, '');
        (window as any).ideBackend?.debug?.sendCommand?.(`-data-evaluate-expression "${expr.replace(/"/g, '\\"')}"`);
      }
      return;
    }

    if (state.status !== 'paused') {
      state.appendConsole('error', 'Target is not paused. Pause or hit a breakpoint to evaluate expressions.');
      return;
    }

    const expr = input.replace(/^(?:p|print|set)\s+/i, '');
    const res = simEngine.evaluateExpression(expr, state.selectedFrameId || undefined);
    if (res.error) {
      state.appendConsole('error', res.error);
    } else {
      state.appendConsole('result', `${res.value} (${res.type || 'auto'})`);
      syncSimulatorSnapshot(state.activeLocation, state.pauseReason || undefined);
    }
  },
}));
