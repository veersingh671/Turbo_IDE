import {
  DebugBreakpoint,
  DebugStackFrame,
  DebugVariable,
  GpioPinState,
} from '../types/debug';

interface AstStmtNode {
  type: 'stmt';
  line: number;
  code: string;
}

interface AstIfBranch {
  cond: string | null; // null for else
  line: number;
  body: AstNode[];
}

interface AstIfNode {
  type: 'if';
  line: number;
  branches: AstIfBranch[];
}

interface AstWhileNode {
  type: 'while';
  line: number;
  cond: string;
  body: AstNode[];
}

interface AstForNode {
  type: 'for';
  line: number;
  init: string;
  cond: string;
  step: string;
  body: AstNode[];
}

interface AstReturnNode {
  type: 'return';
  line: number;
  expr: string;
}

type AstNode = AstStmtNode | AstIfNode | AstWhileNode | AstForNode | AstReturnNode;

interface ParsedFunction {
  name: string;
  returnType: string;
  params: Array<{ name: string; type: string }>;
  file: string;
  startLine: number;
  endLine: number;
  body: AstNode[];
}

interface BlockCursor {
  kind: 'fn' | 'if' | 'while' | 'for';
  stmts: AstNode[];
  idx: number;
  loopCond?: string;
  loopStep?: string;
  loopLine?: number;
  iterations?: number;
}

interface ExecutionFrame {
  id: number;
  funcName: string;
  file: string;
  line: number;
  address: string;
  locals: Record<string, any>;
  localTypes: Record<string, string>;
  argNames: string[];
  blockStack: BlockCursor[];
  assignReturnTo?: string;
  returnFrame?: boolean;
}

export interface EngineCallbacks {
  onSerialOutput: (text: string) => void;
  onLogpoint: (text: string) => void;
  onSystemLog: (text: string) => void;
}

const JS_RESERVED_WORDS = new Set([
  'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete',
  'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for', 'function', 'if',
  'import', 'in', 'instanceof', 'let', 'new', 'null', 'return', 'super', 'switch', 'this',
  'throw', 'true', 'try', 'typeof', 'var', 'void', 'while', 'with', 'yield', 'await',
  'undefined', 'NaN', 'Infinity', 'Math', 'String', 'Number', 'Boolean',
]);

const C_TYPES_REGEX =
  /^(?:const\s+|static\s+|volatile\s+|unsigned\s+|signed\s+)*(?:void|int|long|short|float|double|bool|boolean|char|byte|String|size_t|uint8_t|uint16_t|uint32_t|int8_t|int16_t|int32_t|int64_t|uint64_t)\b/;

export function normalizeDebugPath(filePath: string): string {
  return (filePath || 'src/main.cpp').replace(/\\/g, '/').replace(/^\/+/, '');
}

function stripCommentsPreserveLines(source: string): string {
  let out = '';
  let i = 0;
  let inString: string | null = null;
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    if (inString) {
      out += ch;
      if (ch === '\\' && i + 1 < source.length) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === inString) inString = null;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') {
        i++;
      }
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') out += '\n';
        i++;
      }
      i += 2;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function splitTopLevelCommas(text: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let inString: string | null = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      current += ch;
      if (ch === '\\' && i + 1 < text.length) {
        current += text[++i];
        continue;
      }
      if (ch === inString) inString = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = ch;
      current += ch;
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);

    if (ch === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function findMatchingParen(src: string, openIdx: number): number {
  let depth = 0;
  let inString: string | null = null;
  for (let i = openIdx; i < src.length; i++) {
    const ch = src[i];
    if (inString) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === inString) inString = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = ch;
      continue;
    }
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findMatchingBrace(src: string, openIdx: number): number {
  let depth = 0;
  let inString: string | null = null;
  for (let i = openIdx; i < src.length; i++) {
    const ch = src[i];
    if (inString) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === inString) inString = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = ch;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return src.length - 1;
}

function getLineNumberAt(src: string, idx: number): number {
  let line = 1;
  for (let i = 0; i < idx && i < src.length; i++) {
    if (src[i] === '\n') line++;
  }
  return line;
}

function formatPrintf(fmt: string, args: any[]): string {
  let idx = 0;
  const unescaped = fmt
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '')
    .replace(/\\t/g, '\t');
  return unescaped.replace(/%([0-9.]*[l]?[dfsuxXcb])/g, (full, spec) => {
    const val = args[idx++];
    if (val === undefined) return full;
    if (spec.endsWith('f')) {
      const precMatch = spec.match(/\.(\d+)/);
      const prec = precMatch ? parseInt(precMatch[1], 10) : 2;
      return Number(val).toFixed(prec);
    }
    if (spec.endsWith('d') || spec.endsWith('u')) return String(Math.trunc(Number(val) || 0));
    if (spec.endsWith('x') || spec.endsWith('X')) {
      const hex = Math.trunc(Number(val) || 0).toString(16);
      return spec.endsWith('X') ? hex.toUpperCase() : hex;
    }
    return String(val);
  });
}

export class FirmwareDebugEngine {
  private defines: Record<string, any> = {
    HIGH: 1,
    LOW: 0,
    INPUT: 0,
    OUTPUT: 1,
    INPUT_PULLUP: 2,
    LED_BUILTIN: 2,
    WL_CONNECTED: 3,
    PI: Math.PI,
  };
  private globals: Record<string, any> = {};
  private globalTypes: Record<string, string> = {};
  private staticLocals: Record<string, any> = {};
  private prevVarSnapshot: Record<string, string> = {};
  private functions: Map<string, ParsedFunction> = new Map();
  private frames: ExecutionFrame[] = [];
  private nextFrameId = 1;
  private gpioMap: Map<string, GpioPinState> = new Map();
  private simMillis = 120;
  private loopCount = 0;
  private stepCount = 0;
  private pendingBreakpoints = new Set<string>();
  private callbacks: EngineCallbacks;
  private primaryFile = 'src/main.cpp';
  private sensorTestMode = false;

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
  }

  loadSources(files: Array<{ path: string; content: string }>, preferredFile?: string): void {
    this.functions.clear();
    this.globals = {};
    this.globalTypes = {};
    this.staticLocals = {};
    this.prevVarSnapshot = {};
    this.gpioMap.clear();
    this.frames = [];
    this.nextFrameId = 1;
    this.simMillis = 120;
    this.loopCount = 0;
    this.stepCount = 0;

    // Reset defines to defaults
    this.defines = {
      HIGH: 1,
      LOW: 0,
      INPUT: 0,
      OUTPUT: 1,
      INPUT_PULLUP: 2,
      LED_BUILTIN: 2,
      WL_CONNECTED: 3,
      PI: Math.PI,
    };

    const cppFiles = files.filter((f) => /\.(cpp|c|ino|h|hpp)$/i.test(f.path));
    const mainFile =
      cppFiles.find((f) => normalizeDebugPath(f.path) === 'src/main.cpp') ||
      cppFiles.find((f) => normalizeDebugPath(f.path) === normalizeDebugPath(preferredFile || '')) ||
      cppFiles[0];

    if (mainFile) {
      this.primaryFile = normalizeDebugPath(mainFile.path);
    }

    for (const file of cppFiles) {
      const normPath = normalizeDebugPath(file.path);
      this._parseFile(normPath, file.content);
    }
  }

  private _parseFile(filePath: string, rawContent: string): void {
    const clean = stripCommentsPreserveLines(rawContent);
    const lines = clean.split(/\r?\n/);

    // 1. Parse #define constants
    for (const rawLine of lines) {
      const defMatch = rawLine.match(/^\s*#define\s+([A-Za-z_]\w*)\s+(.+?)\s*$/);
      if (defMatch) {
        const [, key, valExpr] = defMatch;
        const evaluated = this._evalExpr(valExpr, {});
        this.defines[key] = evaluated !== undefined ? evaluated : valExpr;
      }
    }

    // 2. Scan top-level declarations and functions
    let i = 0;
    let braceDepth = 0;
    while (i < clean.length) {
      // Skip whitespace and preprocessor lines at depth 0
      while (i < clean.length && /\s/.test(clean[i])) i++;
      if (i >= clean.length) break;

      if (clean[i] === '#') {
        while (i < clean.length && clean[i] !== '\n') i++;
        continue;
      }

      if (clean[i] === '{') {
        braceDepth++;
        i++;
        continue;
      }
      if (clean[i] === '}') {
        braceDepth = Math.max(0, braceDepth - 1);
        i++;
        continue;
      }

      if (braceDepth === 0) {
        // Read until ';' or '{'
        let j = i;
        let inStr: string | null = null;
        while (j < clean.length) {
          const c = clean[j];
          if (inStr) {
            if (c === '\\') {
              j += 2;
              continue;
            }
            if (c === inStr) inStr = null;
            j++;
            continue;
          }
          if (c === '"' || c === "'") {
            inStr = c;
            j++;
            continue;
          }
          if (c === ';' || c === '{') break;
          j++;
        }

        if (j >= clean.length) break;

        if (clean[j] === ';') {
          const decl = clean.slice(i, j).trim();
          this._parseGlobalDecl(decl);
          i = j + 1;
          continue;
        }

        if (clean[j] === '{') {
          const header = clean.slice(i, j).trim();
          const closeBrace = findMatchingBrace(clean, j);
          const fnMatch = header.match(/^([\s\S]*?\b)([A-Za-z_]\w*)\s*\(([\s\S]*)\)\s*$/);
          if (fnMatch) {
            const returnType = fnMatch[1].trim() || 'void';
            const fnName = fnMatch[2];
            const paramsRaw = fnMatch[3].trim();
            const params = this._parseParams(paramsRaw);
            const startLine = getLineNumberAt(clean, i);
            const endLine = getLineNumberAt(clean, closeBrace);
            const bodyNodes = this._parseBlock(clean, j + 1, closeBrace);

            this.functions.set(fnName, {
              name: fnName,
              returnType,
              params,
              file: filePath,
              startLine,
              endLine,
              body: bodyNodes,
            });
          }
          i = closeBrace + 1;
          continue;
        }
      }

      i++;
    }
  }

  private _parseParams(paramsRaw: string): Array<{ name: string; type: string }> {
    if (!paramsRaw || paramsRaw === 'void') return [];
    return splitTopLevelCommas(paramsRaw)
      .map((part) => {
        const cleaned = part.replace(/=.*$/, '').trim();
        const tokens = cleaned.split(/\s+/);
        const name = (tokens.pop() || '').replace(/^[*&]+/, '');
        const type = tokens.join(' ') || 'auto';
        return { name, type };
      })
      .filter((p) => Boolean(p.name));
  }

  private _parseGlobalDecl(decl: string): void {
    if (!decl || decl.startsWith('using ') || decl.startsWith('typedef ') || decl.startsWith('struct ') || decl.startsWith('class ')) {
      return;
    }
    // Skip forward declarations like void foo(int x);
    if (/\([^)]*\)\s*$/.test(decl)) return;

    // Handle object instantiation e.g. WiFiClient wifiClient; MPU6050 mpu;
    const objMatch = decl.match(/^([A-Za-z_]\w*)\s+([A-Za-z_]\w*)$/);
    if (objMatch && !C_TYPES_REGEX.test(decl)) {
      this.globals[objMatch[2]] = `<${objMatch[1]}>`;
      this.globalTypes[objMatch[2]] = objMatch[1];
      return;
    }

    this._execVarDecl(decl, this.globals, this.globalTypes);
  }

  private _parseBlock(src: string, start: number, end: number): AstNode[] {
    const nodes: AstNode[] = [];
    let i = start;

    while (i < end) {
      while (i < end && /\s/.test(src[i])) i++;
      if (i >= end) break;

      if (src[i] === '#') {
        while (i < end && src[i] !== '\n') i++;
        continue;
      }

      if (src[i] === ';') {
        i++;
        continue;
      }

      // Check control structures: if, while, for, return
      const slice = src.slice(i, end);
      if (/^if\s*\(/.test(slice)) {
        const openP = src.indexOf('(', i);
        const closeP = findMatchingParen(src, openP);
        if (closeP !== -1) {
          const branches: AstIfBranch[] = [];
          const cond = src.slice(openP + 1, closeP).trim();
          const ifLine = getLineNumberAt(src, i);
          const firstBody = this._readSubBlockOrStmt(src, closeP + 1, end);
          branches.push({ cond, line: ifLine, body: firstBody.nodes });
          let cursor = firstBody.nextIndex;

          while (cursor < end) {
            let ws = cursor;
            while (ws < end && /\s/.test(src[ws])) ws++;
            const rem = src.slice(ws, end);
            if (/^else\s+if\s*\(/.test(rem)) {
              const eOpenP = src.indexOf('(', ws);
              const eCloseP = findMatchingParen(src, eOpenP);
              const eCond = src.slice(eOpenP + 1, eCloseP).trim();
              const eLine = getLineNumberAt(src, ws);
              const eBody = this._readSubBlockOrStmt(src, eCloseP + 1, end);
              branches.push({ cond: eCond, line: eLine, body: eBody.nodes });
              cursor = eBody.nextIndex;
            } else if (/^else\b/.test(rem)) {
              const eLine = getLineNumberAt(src, ws);
              const eBody = this._readSubBlockOrStmt(src, ws + 4, end);
              branches.push({ cond: null, line: eLine, body: eBody.nodes });
              cursor = eBody.nextIndex;
              break;
            } else {
              break;
            }
          }

          nodes.push({ type: 'if', line: ifLine, branches });
          i = cursor;
          continue;
        }
      }

      if (/^while\s*\(/.test(slice)) {
        const openP = src.indexOf('(', i);
        const closeP = findMatchingParen(src, openP);
        if (closeP !== -1) {
          const cond = src.slice(openP + 1, closeP).trim();
          const line = getLineNumberAt(src, i);
          const bodyRes = this._readSubBlockOrStmt(src, closeP + 1, end);
          nodes.push({ type: 'while', line, cond, body: bodyRes.nodes });
          i = bodyRes.nextIndex;
          continue;
        }
      }

      if (/^for\s*\(/.test(slice)) {
        const openP = src.indexOf('(', i);
        const closeP = findMatchingParen(src, openP);
        if (closeP !== -1) {
          const header = src.slice(openP + 1, closeP);
          const [init = '', cond = 'true', step = ''] = header.split(';').map((s) => s.trim());
          const line = getLineNumberAt(src, i);
          const bodyRes = this._readSubBlockOrStmt(src, closeP + 1, end);
          nodes.push({ type: 'for', line, init, cond, step, body: bodyRes.nodes });
          i = bodyRes.nextIndex;
          continue;
        }
      }

      if (/^return\b/.test(slice)) {
        const semi = this._findStatementEnd(src, i, end);
        const line = getLineNumberAt(src, i);
        const expr = src.slice(i + 6, semi).trim();
        nodes.push({ type: 'return', line, expr });
        i = semi + 1;
        continue;
      }

      if (src[i] === '{') {
        const closeB = findMatchingBrace(src, i);
        const inner = this._parseBlock(src, i + 1, closeB);
        nodes.push(...inner);
        i = closeB + 1;
        continue;
      }

      const semi = this._findStatementEnd(src, i, end);
      const line = getLineNumberAt(src, i);
      const code = src.slice(i, semi).trim();
      if (code) {
        nodes.push({ type: 'stmt', line, code });
      }
      i = semi + 1;
    }

    return nodes;
  }

  private _readSubBlockOrStmt(src: string, start: number, end: number): { nodes: AstNode[]; nextIndex: number } {
    let i = start;
    while (i < end && /\s/.test(src[i])) i++;
    if (i < end && src[i] === '{') {
      const closeB = findMatchingBrace(src, i);
      return {
        nodes: this._parseBlock(src, i + 1, closeB),
        nextIndex: closeB + 1,
      };
    }
    const semi = this._findStatementEnd(src, i, end);
    const line = getLineNumberAt(src, i);
    const code = src.slice(i, semi).trim();
    return {
      nodes: code ? [{ type: 'stmt', line, code }] : [],
      nextIndex: semi + 1,
    };
  }

  private _findStatementEnd(src: string, start: number, end: number): number {
    let depth = 0;
    let inString: string | null = null;
    for (let i = start; i < end; i++) {
      const ch = src[i];
      if (inString) {
        if (ch === '\\') {
          i++;
          continue;
        }
        if (ch === inString) inString = null;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inString = ch;
        continue;
      }
      if (ch === '(' || ch === '[') depth++;
      else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
      else if (ch === ';' && depth === 0) return i;
    }
    return end;
  }

  start(): { file: string; line: number } | null {
    this.frames = [];
    this.nextFrameId = 1;
    this.stepCount = 0;

    const entryFn = this.functions.get('setup') || this.functions.get('main') || Array.from(this.functions.values())[0];
    if (!entryFn) {
      this.callbacks.onSystemLog('[Simulator] No setup() or executable function found in active source.');
      return null;
    }

    const firstLine = entryFn.body[0]?.line || entryFn.startLine;
    this.frames.push({
      id: this.nextFrameId++,
      funcName: entryFn.name,
      file: entryFn.file,
      line: firstLine,
      address: this._addrForLine(firstLine),
      locals: {},
      localTypes: {},
      argNames: [],
      blockStack: [{ kind: 'fn', stmts: entryFn.body, idx: 0 }],
    });

    return { file: entryFn.file, line: firstLine };
  }

  private _addrForLine(line: number): string {
    return `0x${(0x400d1000 + line * 16).toString(16)}`;
  }

  getLocation(): { file: string; line: number } | null {
    const top = this.frames[this.frames.length - 1];
    if (!top) return null;
    return { file: top.file, line: top.line };
  }

  getCallStack(): DebugStackFrame[] {
    const frames: DebugStackFrame[] = [];
    for (let i = this.frames.length - 1; i >= 0; i--) {
      const f = this.frames[i];
      frames.push({
        id: f.id,
        name: f.funcName,
        file: f.file,
        line: f.line,
        address: f.address,
        args: f.argNames.map((arg) => ({
          name: arg,
          value: this._formatValue(f.locals[arg]),
          type: f.localTypes[arg] || 'auto',
        })),
      });
    }
    frames.push({
      id: 0,
      name: 'app_main',
      file: this.primaryFile,
      line: 1,
      address: '0x400d0100',
    });
    return frames;
  }

  getVariables(frameId?: number, arch = 'esp32'): DebugVariable[] {
    const targetFrame =
      (frameId ? this.frames.find((f) => f.id === frameId) : undefined) ||
      this.frames[this.frames.length - 1];

    const list: DebugVariable[] = [];
    const nextSnapshot: Record<string, string> = {};

    if (targetFrame) {
      for (const [k, v] of Object.entries(targetFrame.locals)) {
        const formatted = this._formatValue(v);
        const snapKey = `local:${k}`;
        nextSnapshot[snapKey] = formatted;
        list.push({
          name: k,
          value: formatted,
          type: targetFrame.localTypes[k] || typeof v,
          scope: targetFrame.argNames.includes(k) ? 'arg' : 'local',
          editable: true,
          changed: this.prevVarSnapshot[snapKey] !== undefined && this.prevVarSnapshot[snapKey] !== formatted,
        });
      }
    }

    for (const [k, v] of Object.entries(this.globals)) {
      const formatted = this._formatValue(v);
      const snapKey = `global:${k}`;
      nextSnapshot[snapKey] = formatted;
      list.push({
        name: k,
        value: formatted,
        type: this.globalTypes[k] || typeof v,
        scope: 'global',
        editable: !String(formatted).startsWith('<'),
        changed: this.prevVarSnapshot[snapKey] !== undefined && this.prevVarSnapshot[snapKey] !== formatted,
      });
    }

    // Add simulated MCU timing/loop globals
    const millisFmt = String(this.simMillis);
    nextSnapshot['global:millis()'] = millisFmt;
    list.push({
      name: 'millis()',
      value: `${millisFmt} ms`,
      type: 'unsigned long',
      scope: 'peripheral',
      editable: false,
      changed: this.prevVarSnapshot['global:millis()'] !== millisFmt,
    });

    this.prevVarSnapshot = nextSnapshot;
    return list;
  }

  getRegisters(archLabel = 'esp32'): Array<{ name: string; value: string }> {
    const loc = this.getLocation();
    const pcVal = this._addrForLine(loc?.line || 1);
    const spVal = `0x${(0x3ffb8000 - this.frames.length * 64).toString(16)}`;
    const lower = archLabel.toLowerCase();

    if (lower.includes('avr') || lower.includes('uno') || lower.includes('nano') || lower.includes('mega')) {
      return [
        { name: 'PC', value: pcVal },
        { name: 'SP', value: `0x08f0` },
        { name: 'SREG', value: '0x02 (Z=1)' },
        { name: 'R24', value: `0x${(this.stepCount & 0xff).toString(16).padStart(2, '0')}` },
        { name: 'R25', value: `0x${(this.loopCount & 0xff).toString(16).padStart(2, '0')}` },
      ];
    }

    if (lower.includes('stm32') || lower.includes('rp2040') || lower.includes('pico')) {
      return [
        { name: 'PC', value: pcVal },
        { name: 'SP', value: spVal },
        { name: 'LR', value: '0x08001421' },
        { name: 'R0', value: `0x${(this.stepCount * 4).toString(16).padStart(8, '0')}` },
        { name: 'R1', value: `0x${(this.loopCount & 0xffff).toString(16).padStart(8, '0')}` },
        { name: 'xPSR', value: '0x61000000' },
      ];
    }

    return [
      { name: 'PC', value: pcVal },
      { name: 'A1 (SP)', value: spVal },
      { name: 'A0 (RA)', value: '0x400d1008' },
      { name: 'A2', value: `0x${(this.stepCount & 0xffff).toString(16).padStart(8, '0')}` },
      { name: 'A3', value: `0x${(this.loopCount & 0xffff).toString(16).padStart(8, '0')}` },
      { name: 'PS', value: '0x00060020' },
    ];
  }

  getGpioPins(): GpioPinState[] {
    return Array.from(this.gpioMap.values());
  }

  setGpioOverride(pin: number | string, value: number): void {
    const key = String(pin);
    const existing = this.gpioMap.get(key);
    if (existing) {
      this.gpioMap.set(key, { ...existing, value, overridden: true });
    } else {
      this.gpioMap.set(key, { pin, mode: 'INPUT', value, overridden: true });
    }
  }

  setVariable(name: string, rawValue: string, frameId?: number): { success: boolean; error?: string } {
    const frame =
      (frameId ? this.frames.find((f) => f.id === frameId) : undefined) ||
      this.frames[this.frames.length - 1];
    const parsed = this._evalExpr(rawValue, frame?.locals || {});
    const finalValue = parsed !== undefined ? parsed : rawValue;

    if (frame && Object.prototype.hasOwnProperty.call(frame.locals, name)) {
      frame.locals[name] = finalValue;
      return { success: true };
    }
    if (Object.prototype.hasOwnProperty.call(this.globals, name)) {
      this.globals[name] = finalValue;
      return { success: true };
    }
    return { success: false, error: `Variable "${name}" is not in the current scope.` };
  }

  evaluateExpression(expr: string, frameId?: number): { value?: string; type?: string; error?: string } {
    const trimmed = expr.trim();
    if (!trimmed) return { error: 'Empty expression' };

    const frame =
      (frameId ? this.frames.find((f) => f.id === frameId) : undefined) ||
      this.frames[this.frames.length - 1];
    const locals = frame?.locals || {};

    // Check assignment e.g. `tiltAngle = 25`
    const assignMatch = trimmed.match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/);
    if (assignMatch && !trimmed.includes('==')) {
      const [, varName, rhs] = assignMatch;
      const val = this._evalExpr(rhs, locals);
      if (val === undefined) return { error: `Cannot evaluate "${rhs}"` };
      if (frame && Object.prototype.hasOwnProperty.call(locals, varName)) {
        locals[varName] = val;
      } else if (Object.prototype.hasOwnProperty.call(this.globals, varName)) {
        this.globals[varName] = val;
      } else {
        this.globals[varName] = val;
      }
      return { value: this._formatValue(val), type: typeof val };
    }

    const val = this._evalExpr(trimmed, locals);
    if (val === undefined) {
      return { error: `Symbol "${trimmed}" unavailable in current scope` };
    }
    return { value: this._formatValue(val), type: typeof val };
  }

  step(
    mode: 'over' | 'into' | 'out' | 'continue',
    breakpoints: DebugBreakpoint[],
    onBreakpointHit: (bp: DebugBreakpoint) => void,
    maxSteps = 1
  ): { paused: boolean; hitBreakpoint?: DebugBreakpoint; location: { file: string; line: number } | null } {
    const startDepth = this.frames.length;
    const targetOutDepth = Math.max(1, startDepth - 1);
    let stepsDone = 0;

    while (stepsDone < maxSteps && this.frames.length > 0) {
      const frame = this.frames[this.frames.length - 1];
      const topBlock = frame.blockStack[frame.blockStack.length - 1];

      // Pop finished block
      if (!topBlock || topBlock.idx >= topBlock.stmts.length) {
        if (topBlock && (topBlock.kind === 'while' || topBlock.kind === 'for')) {
          topBlock.iterations = (topBlock.iterations || 0) + 1;
          if (topBlock.kind === 'for' && topBlock.loopStep) {
            this._execStatement(topBlock.loopStep, frame.locals, frame.localTypes);
          }
          const condOk = Boolean(this._evalExpr(topBlock.loopCond || 'false', frame.locals));
          if (condOk && topBlock.iterations < 200) {
            topBlock.idx = 0;
            frame.line = topBlock.loopLine || frame.line;
            const bpHit = this._checkBreakpoints(frame.file, frame.line, frame.locals, breakpoints);
            if (bpHit) {
              onBreakpointHit(bpHit);
              return { paused: true, hitBreakpoint: bpHit, location: this.getLocation() };
            }
            continue;
          }
        }

        frame.blockStack.pop();
        if (frame.blockStack.length === 0) {
          this._popFrame(undefined);
        }
        if (mode === 'out' && this.frames.length <= targetOutDepth) {
          return { paused: true, location: this.getLocation() };
        }
        if (mode === 'over' && this.frames.length <= startDepth) {
          const loc = this.getLocation();
          if (loc) return { paused: true, location: loc };
        }
        continue;
      }

      const node = topBlock.stmts[topBlock.idx];
      frame.line = node.line;
      frame.address = this._addrForLine(node.line);

      // Check breakpoint BEFORE executing this line (unless we just paused on it)
      const bpKey = `${frame.file}:${node.line}:${this.stepCount}`;
      if (!this.pendingBreakpoints.has(bpKey)) {
        const bpHit = this._checkBreakpoints(frame.file, node.line, frame.locals, breakpoints);
        if (bpHit) {
          this.pendingBreakpoints.add(bpKey);
          onBreakpointHit(bpHit);
          return { paused: true, hitBreakpoint: bpHit, location: { file: frame.file, line: node.line } };
        }
      }
      this.pendingBreakpoints.clear();

      topBlock.idx++;
      this.stepCount++;
      this.simMillis += 2;
      stepsDone++;

      if (node.type === 'if') {
        for (const br of node.branches) {
          if (br.cond === null || Boolean(this._evalExpr(br.cond, frame.locals))) {
            frame.blockStack.push({ kind: 'if', stmts: br.body, idx: 0 });
            break;
          }
        }
      } else if (node.type === 'while') {
        const condOk = Boolean(this._evalExpr(node.cond, frame.locals));
        if (condOk) {
          frame.blockStack.push({
            kind: 'while',
            stmts: node.body,
            idx: 0,
            loopCond: node.cond,
            loopLine: node.line,
            iterations: 0,
          });
        }
      } else if (node.type === 'for') {
        if (node.init) this._execStatement(node.init, frame.locals, frame.localTypes);
        const condOk = Boolean(this._evalExpr(node.cond || 'true', frame.locals));
        if (condOk) {
          frame.blockStack.push({
            kind: 'for',
            stmts: node.body,
            idx: 0,
            loopCond: node.cond,
            loopStep: node.step,
            loopLine: node.line,
            iterations: 0,
          });
        }
      } else if (node.type === 'return') {
        const retVal = node.expr ? this._evalExpr(node.expr, frame.locals) : undefined;
        while (frame.blockStack.length > 0) frame.blockStack.pop();
        this._popFrame(retVal);
        if (mode === 'out' && this.frames.length <= targetOutDepth) {
          return { paused: true, location: this.getLocation() };
        }
      } else if (node.type === 'stmt') {
        const userCall = this._detectUserFunctionCall(node.code, frame.locals);
        if (userCall && this.functions.has(userCall.name)) {
          const fn = this.functions.get(userCall.name)!;
          const calleeLocals: Record<string, any> = {};
          const calleeTypes: Record<string, string> = {};
          const argNames: string[] = [];
          fn.params.forEach((p, idx) => {
            calleeLocals[p.name] = userCall.args[idx];
            calleeTypes[p.name] = p.type;
            argNames.push(p.name);
          });

          const calleeLine = fn.body[0]?.line || fn.startLine;
          this.frames.push({
            id: this.nextFrameId++,
            funcName: fn.name,
            file: fn.file,
            line: calleeLine,
            address: this._addrForLine(calleeLine),
            locals: calleeLocals,
            localTypes: calleeTypes,
            argNames,
            assignReturnTo: userCall.assignTo,
            blockStack: [{ kind: 'fn', stmts: fn.body, idx: 0 }],
          });

          if (mode === 'into') {
            return { paused: true, location: this.getLocation() };
          }
          // If mode is 'over' or 'continue', we continue running inside callee until depth returns or breakpoint hits!
          if (mode === 'over') {
            maxSteps = Math.max(maxSteps, 250);
          }
        } else {
          this._execStatement(node.code, frame.locals, frame.localTypes);
        }
      }

      // Advance frame.line to next upcoming line so the editor highlight points at the NEXT statement to run!
      this._syncNextLinePointer();

      if (mode === 'over' && this.frames.length <= startDepth) {
        return { paused: true, location: this.getLocation() };
      }
      if (mode === 'into') {
        return { paused: true, location: this.getLocation() };
      }
    }

    return { paused: false, location: this.getLocation() };
  }

  private _syncNextLinePointer(): void {
    const frame = this.frames[this.frames.length - 1];
    if (!frame) return;
    for (let i = frame.blockStack.length - 1; i >= 0; i--) {
      const b = frame.blockStack[i];
      if (b.idx < b.stmts.length) {
        frame.line = b.stmts[b.idx].line;
        frame.address = this._addrForLine(frame.line);
        return;
      }
    }
  }

  private _popFrame(returnValue: any): void {
    const popped = this.frames.pop();
    if (!popped) return;

    const caller = this.frames[this.frames.length - 1];
    if (caller && popped.assignReturnTo) {
      if (Object.prototype.hasOwnProperty.call(caller.locals, popped.assignReturnTo)) {
        caller.locals[popped.assignReturnTo] = returnValue;
      } else {
        this.globals[popped.assignReturnTo] = returnValue;
      }
    }

    if (this.frames.length === 0) {
      if (popped.funcName === 'setup' && this.functions.has('loop')) {
        this._pushLoopFrame();
      } else if (popped.funcName === 'loop' && this.functions.has('loop')) {
        this.loopCount++;
        this._pushLoopFrame();
      }
    }
  }

  private _pushLoopFrame(): void {
    const loopFn = this.functions.get('loop');
    if (!loopFn) return;
    const firstLine = loopFn.body[0]?.line || loopFn.startLine;
    this.frames.push({
      id: this.nextFrameId++,
      funcName: 'loop',
      file: loopFn.file,
      line: firstLine,
      address: this._addrForLine(firstLine),
      locals: {},
      localTypes: {},
      argNames: [],
      blockStack: [{ kind: 'fn', stmts: loopFn.body, idx: 0 }],
    });
  }

  private _checkBreakpoints(
    file: string,
    line: number,
    locals: Record<string, any>,
    breakpoints: DebugBreakpoint[]
  ): DebugBreakpoint | null {
    const normFile = normalizeDebugPath(file);
    const bp = breakpoints.find(
      (b) => b.enabled && normalizeDebugPath(b.file) === normFile && b.line === line
    );
    if (!bp) return null;

    bp.hitCount = (bp.hitCount || 0) + 1;

    if (bp.condition && bp.condition.trim()) {
      const condResult = this._evalExpr(bp.condition, locals);
      if (!condResult) return null;
    }

    if (bp.hitCondition && bp.hitCondition > 0) {
      if (bp.hitCount < bp.hitCondition) return null;
    }

    if (bp.logMessage && bp.logMessage.trim()) {
      const rendered = bp.logMessage.replace(/\{([^}]+)\}/g, (_, expr) => {
        const val = this._evalExpr(expr, locals);
        return val !== undefined ? this._formatValue(val) : `{${expr}}`;
      });
      this.callbacks.onLogpoint(`[Logpoint ${normFile}:${line}] ${rendered}`);
      return null;
    }

    return bp;
  }

  private _detectUserFunctionCall(
    code: string,
    locals: Record<string, any>
  ): { name: string; args: any[]; assignTo?: string } | null {
    // Pattern 1: `Type var = fn(args)` or `var = fn(args)`
    const assignDecl = code.match(
      /^(?:(?:const|static|unsigned|long|int|float|double|bool|String|int16_t|uint8_t|uint16_t|uint32_t)\s+)*([A-Za-z_]\w*)\s*=\s*([A-Za-z_]\w*)\s*\((.*)\)\s*$/
    );
    if (assignDecl) {
      const [, varName, fnName, argsStr] = assignDecl;
      if (this.functions.has(fnName)) {
        const rawTypeMatch = code.match(C_TYPES_REGEX);
        if (rawTypeMatch) {
          const top = this.frames[this.frames.length - 1];
          if (top) top.localTypes[varName] = rawTypeMatch[0].trim();
        }
        const args = argsStr.trim() ? splitTopLevelCommas(argsStr).map((a) => this._evalExpr(a, locals)) : [];
        return { name: fnName, args, assignTo: varName };
      }
    }

    // Pattern 2: `fn(args)`
    const plainCall = code.match(/^([A-Za-z_]\w*)\s*\((.*)\)\s*$/);
    if (plainCall) {
      const [, fnName, argsStr] = plainCall;
      if (this.functions.has(fnName)) {
        const args = argsStr.trim() ? splitTopLevelCommas(argsStr).map((a) => this._evalExpr(a, locals)) : [];
        return { name: fnName, args };
      }
    }

    return null;
  }

  private _execStatement(code: string, locals: Record<string, any>, localTypes: Record<string, string>): void {
    const trimmed = code.trim();
    if (!trimmed) return;

    // Serial.print / println / printf
    if (/^Serial\.(println|print|printf)\s*\(/.test(trimmed)) {
      const openP = trimmed.indexOf('(');
      const closeP = findMatchingParen(trimmed, openP);
      const argsStr = trimmed.slice(openP + 1, closeP);
      const argParts = argsStr.trim() ? splitTopLevelCommas(argsStr) : [];
      const evalArgs = argParts.map((a) => this._evalExpr(a, locals));
      if (trimmed.startsWith('Serial.printf')) {
        const fmt = String(evalArgs[0] ?? '');
        this.callbacks.onSerialOutput(formatPrintf(fmt, evalArgs.slice(1)).replace(/\n$/, ''));
      } else {
        const out = evalArgs.map((v) => (v === undefined ? '' : String(v))).join('');
        this.callbacks.onSerialOutput(out);
      }
      return;
    }

    // pinMode(pin, mode)
    const pinModeMatch = trimmed.match(/^pinMode\s*\((.+)\)$/);
    if (pinModeMatch) {
      const [pinExpr, modeExpr] = splitTopLevelCommas(pinModeMatch[1]);
      const pin = this._evalExpr(pinExpr, locals);
      const modeVal = this._evalExpr(modeExpr, locals);
      const modeLabel = modeVal === 1 ? 'OUTPUT' : modeVal === 2 ? 'INPUT_PULLUP' : 'INPUT';
      if (pin !== undefined) {
        const key = String(pin);
        const existing = this.gpioMap.get(key);
        this.gpioMap.set(key, {
          pin,
          mode: modeLabel,
          value: existing?.value ?? 0,
          label: this._findPinLabel(pin),
          overridden: existing?.overridden,
        });
      }
      return;
    }

    // digitalWrite(pin, val)
    const digWriteMatch = trimmed.match(/^digitalWrite\s*\((.+)\)$/);
    if (digWriteMatch) {
      const [pinExpr, valExpr] = splitTopLevelCommas(digWriteMatch[1]);
      const pin = this._evalExpr(pinExpr, locals);
      const val = Number(this._evalExpr(valExpr, locals)) ? 1 : 0;
      if (pin !== undefined) {
        const key = String(pin);
        const existing = this.gpioMap.get(key);
        this.gpioMap.set(key, {
          pin,
          mode: existing?.mode || 'OUTPUT',
          value: val,
          label: existing?.label || this._findPinLabel(pin),
        });
      }
      return;
    }

    // delay(ms) / delayMicroseconds(us) / vTaskDelay
    const delayMatch = trimmed.match(/^delay\s*\((.+)\)$/);
    if (delayMatch) {
      const ms = Number(this._evalExpr(delayMatch[1], locals)) || 0;
      this.simMillis += Math.max(1, ms);
      return;
    }

    // mpu.getMotion6(&ax, &ay, &az, &gx, &gy, &gz)
    if (/^mpu\.getMotion6\s*\(/.test(trimmed)) {
      const t = (this.loopCount + this.stepCount) * 0.6;
      const ax = Math.round(Math.sin(t) * 1800);
      const ay = Math.round(Math.sin(t * 0.7) * 5200);
      const az = 16384;
      this._assignByName('ax', ax, locals);
      this._assignByName('ay', ay, locals);
      this._assignByName('az', az, locals);
      this._assignByName('gx', Math.round(Math.cos(t) * 120), locals);
      this._assignByName('gy', Math.round(Math.sin(t) * 80), locals);
      this._assignByName('gz', 12, locals);
      return;
    }

    // Variable declaration
    if (C_TYPES_REGEX.test(trimmed)) {
      this._execVarDecl(trimmed, locals, localTypes, this.frames[this.frames.length - 1]?.funcName);
      return;
    }

    // Increment / decrement `x++` or `x--`
    const incMatch = trimmed.match(/^([A-Za-z_]\w*)\s*(\+\+|--)$/);
    if (incMatch) {
      const [, name, op] = incMatch;
      const cur = Number(this._lookupVar(name, locals) ?? 0);
      this._assignByName(name, op === '++' ? cur + 1 : cur - 1, locals);
      return;
    }

    // Compound assignment `x += y`
    const compMatch = trimmed.match(/^([A-Za-z_]\w*)\s*(\+=|-=|\*=|\/=)\s*(.+)$/);
    if (compMatch) {
      const [, name, op, rhs] = compMatch;
      const cur = Number(this._lookupVar(name, locals) ?? 0);
      const val = Number(this._evalExpr(rhs, locals) ?? 0);
      const next = op === '+=' ? cur + val : op === '-=' ? cur - val : op === '*=' ? cur * val : val ? cur / val : cur;
      this._assignByName(name, next, locals);
      return;
    }

    // Simple assignment `x = expr`
    const assignMatch = trimmed.match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/);
    if (assignMatch && !trimmed.includes('==')) {
      const [, name, rhs] = assignMatch;
      const val = this._evalExpr(rhs, locals);
      if (val !== undefined) {
        this._assignByName(name, val, locals);
      }
    }
  }

  private _execVarDecl(
    decl: string,
    targetMap: Record<string, any>,
    typeMap: Record<string, string>,
    funcScope?: string
  ): void {
    const typeMatch = decl.match(C_TYPES_REGEX);
    if (!typeMatch) return;
    const varType = typeMatch[0].trim();
    const isStatic = /\bstatic\b/.test(varType) && Boolean(funcScope);
    const rest = decl.slice(typeMatch[0].length).trim();
    const items = splitTopLevelCommas(rest);

    for (const item of items) {
      const eqIdx = item.indexOf('=');
      if (eqIdx === -1) {
        const name = item.replace(/\[.*\]$/, '').replace(/^[*&]+/, '').trim();
        if (name) {
          const staticKey = `${funcScope}:${name}`;
          if (isStatic && Object.prototype.hasOwnProperty.call(this.staticLocals, staticKey)) {
            targetMap[name] = this.staticLocals[staticKey];
          } else {
            const initVal = varType.includes('String') ? '' : varType.includes('bool') ? false : 0;
            targetMap[name] = initVal;
            if (isStatic) this.staticLocals[staticKey] = initVal;
          }
          typeMap[name] = varType;
        }
      } else {
        const name = item.slice(0, eqIdx).replace(/\[.*\]$/, '').replace(/^[*&]+/, '').trim();
        const rhs = item.slice(eqIdx + 1).trim();
        if (name) {
          const staticKey = `${funcScope}:${name}`;
          if (isStatic && Object.prototype.hasOwnProperty.call(this.staticLocals, staticKey)) {
            targetMap[name] = this.staticLocals[staticKey];
          } else {
            const val = this._evalExpr(rhs, targetMap);
            const resolved = val !== undefined ? val : rhs;
            targetMap[name] = resolved;
            if (isStatic) this.staticLocals[staticKey] = resolved;
          }
          typeMap[name] = varType;
        }
      }
    }
  }

  private _findPinLabel(pin: number | string): string | undefined {
    for (const [k, v] of Object.entries(this.defines)) {
      if (v === pin && (k.includes('PIN') || k.includes('LED') || k.includes('RELAY') || k.includes('TRIG') || k.includes('ECHO'))) {
        return k;
      }
    }
    return undefined;
  }

  private _lookupVar(name: string, locals: Record<string, any>): any {
    if (Object.prototype.hasOwnProperty.call(locals, name)) return locals[name];
    if (Object.prototype.hasOwnProperty.call(this.globals, name)) return this.globals[name];
    if (Object.prototype.hasOwnProperty.call(this.defines, name)) return this.defines[name];
    return undefined;
  }

  private _assignByName(name: string, value: any, locals: Record<string, any>): void {
    const frame = this.frames[this.frames.length - 1];
    const staticKey = frame ? `${frame.funcName}:${name}` : '';
    if (staticKey && Object.prototype.hasOwnProperty.call(this.staticLocals, staticKey)) {
      this.staticLocals[staticKey] = value;
    }
    if (Object.prototype.hasOwnProperty.call(locals, name)) {
      locals[name] = value;
    } else if (Object.prototype.hasOwnProperty.call(this.globals, name)) {
      this.globals[name] = value;
    } else {
      locals[name] = value;
    }
  }

  private _evalExpr(rawExpr: string, locals: Record<string, any>): any {
    if (!rawExpr) return undefined;
    let expr = rawExpr.trim();

    // Strip simple C++ casts like (float), (long), (int)
    expr = expr.replace(/\(\s*(?:float|double|long|int|unsigned long|uint8_t|int16_t)\s*\)/g, '');

    // Replace Arduino / Embedded helper calls cleanly
    expr = expr
      .replace(/\bmillis\s*\(\s*\)/g, String(this.simMillis))
      .replace(/\bmicros\s*\(\s*\)/g, String(this.simMillis * 1000))
      .replace(/\bWiFi\.status\s*\(\s*\)/g, '3')
      .replace(/\bWiFi\.RSSI\s*\(\s*\)/g, String(-54 - (this.loopCount % 9)))
      .replace(/\bWiFi\.localIP\s*\(\s*\)\.toString\s*\(\s*\)/g, '"192.168.1.42"')
      .replace(/\bmpu\.testConnection\s*\(\s*\)/g, 'true')
      .replace(/\bFirebase\.setObject\s*\([^)]*\)/g, 'true')
      .replace(/\bFirebase\.get\s*\([^)]*\)/g, 'false')
      .replace(/\bString\s*\(/g, 'String(')
      .replace(/\bsin\s*\(/g, 'Math.sin(')
      .replace(/\bcos\s*\(/g, 'Math.cos(')
      .replace(/\batan2\s*\(/g, 'Math.atan2(')
      .replace(/\babs\s*\(/g, 'Math.abs(')
      .replace(/\bsqrt\s*\(/g, 'Math.sqrt(')
      .replace(/\bmin\s*\(/g, 'Math.min(')
      .replace(/\bmax\s*\(/g, 'Math.max(')
      .replace(/\banalogRead\s*\(\s*([^)]+)\s*\)/g, (_, pinArg) => {
        const pin = this._evalExpr(pinArg, locals);
        const gpio = this.gpioMap.get(String(pin));
        if (gpio?.overridden) return String(gpio.value);
        return String(Math.round(512 + Math.sin(this.simMillis / 1000) * 280));
      })
      .replace(/\bdigitalRead\s*\(\s*([^)]+)\s*\)/g, (_, pinArg) => {
        const pin = this._evalExpr(pinArg, locals);
        const gpio = this.gpioMap.get(String(pin));
        return String(gpio ? gpio.value : 0);
      })
      .replace(/\bpulseIn\s*\(\s*([^,]+),[^)]+\)/g, (_, pinArg) => {
        const pin = this._evalExpr(pinArg, locals);
        const gpio = this.gpioMap.get(String(pin));
        if (gpio?.overridden) return String(gpio.value);
        // Cycle distance between ~25cm and ~140cm so vehicle detection branches trigger during testing
        const cm = 30 + ((this.loopCount * 17) % 120);
        return String(Math.round((cm * 2) / 0.034));
      });

    // Replace C++ numeric suffixes like 5.0f, 1000UL outside string literals
    expr = expr.replace(
      /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(\d+(?:\.\d+)?)[fFuUlL]+\b/g,
      (match, str, num) => (str ? str : num)
    );

    // Build scope object
    const scope: Record<string, any> = {
      ...this.defines,
      ...this.globals,
      ...locals,
    };

    const keys = Object.keys(scope).filter(
      (k) => /^[A-Za-z_]\w*$/.test(k) && !JS_RESERVED_WORDS.has(k)
    );
    const values = keys.map((k) => scope[k]);

    try {
      const fn = new Function(...keys, `return (${expr});`);
      return fn(...values);
    } catch {
      return undefined;
    }
  }

  private _formatValue(val: any): string {
    if (val === undefined) return 'undefined';
    if (val === null) return 'null';
    if (typeof val === 'string') return `"${val}"`;
    if (typeof val === 'number') {
      return Number.isInteger(val) ? String(val) : val.toFixed(3).replace(/\.?0+$/, '');
    }
    return String(val);
  }
}
