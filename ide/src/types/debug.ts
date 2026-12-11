export type DebugMode = 'simulator' | 'gdb-mi' | 'platformio';

export type DebugSessionStatus = 'idle' | 'starting' | 'running' | 'paused' | 'stopped' | 'error';

export interface DebugBreakpoint {
  id: string;
  file: string;
  line: number;
  enabled: boolean;
  condition?: string;
  hitCondition?: number;
  hitCount: number;
  logMessage?: string;
  verified: boolean;
}

export interface DebugStackFrame {
  id: number;
  name: string;
  file: string;
  line: number;
  address: string;
  args?: Array<{ name: string; value: string; type: string }>;
}

export interface DebugVariable {
  name: string;
  value: string;
  type: string;
  scope: 'local' | 'arg' | 'global' | 'register' | 'peripheral';
  editable?: boolean;
  changed?: boolean;
}

export interface WatchExpression {
  id: string;
  expression: string;
  value: string;
  type?: string;
  error?: string;
}

export type DebugConsoleEntryKind =
  | 'system'
  | 'gdb'
  | 'target'
  | 'eval'
  | 'result'
  | 'error'
  | 'logpoint';

export interface DebugConsoleEntry {
  id: string;
  timestamp: string;
  kind: DebugConsoleEntryKind;
  text: string;
}

export interface GpioPinState {
  pin: number | string;
  mode: 'INPUT' | 'OUTPUT' | 'INPUT_PULLUP' | 'PWM';
  value: number;
  label?: string;
  overridden?: boolean;
}

export interface DebugLocation {
  file: string;
  line: number;
  column?: number;
}

export interface DebugCapabilities {
  environment: string;
  board: string;
  platform: string;
  debugTool: string;
  debugInitBreak: string;
  buildType: string;
  elfExists: boolean;
  elfPath: string | null;
  elfSizeBytes: number;
  pioPath: string | null;
  gdbPath: string | null;
  openocdPath: string | null;
  supportedProbes: Array<{ id: string; label: string; description: string }>;
}

export interface DebugBackendEvent {
  type: 'started' | 'running' | 'paused' | 'stopped' | 'error' | 'breakpoint-hit' | 'frames' | 'variables' | 'registers' | 'eval-result';
  location?: DebugLocation;
  reason?: string;
  frames?: DebugStackFrame[];
  variables?: DebugVariable[];
  registers?: Array<{ name: string; value: string }>;
  expression?: string;
  value?: string;
  error?: string;
}
