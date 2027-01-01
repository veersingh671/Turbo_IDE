const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const ToolchainService = require('./toolchainService.cjs');

const SUPPORTED_PROBES = [
  { id: 'esp-builtin', label: 'ESP USB JTAG (Built-in)', description: 'Native USB-JTAG for ESP32-S3 / ESP32-C3 / ESP32-P4' },
  { id: 'esp-prog', label: 'ESP-Prog (FT2232H JTAG)', description: 'External JTAG adapter for ESP32 / WROOM / WROVER' },
  { id: 'minimodule', label: 'FTDI Minimodule', description: 'FT2232H JTAG probe for Xtensa / ARM' },
  { id: 'stlink', label: 'ST-Link V2 / V3', description: 'SWD / JTAG probe for STM32 microcontrollers' },
  { id: 'cmsis-dap', label: 'CMSIS-DAP / Picoprobe', description: 'ARM Cortex-M & Raspberry Pi RP2040 SWD probe' },
  { id: 'jlink', label: 'Segger J-Link', description: 'High-speed JTAG/SWD probe' },
  { id: 'avr-stub', label: 'AVR Serial GDBStub', description: 'Software serial debugger for Arduino Uno / Mega' },
];

class DebugService {
  constructor() {
    this.gdbProc = null;
    this.openocdProc = null;
    this.mainWindowGetter = () => null;
    this.workspaceGetter = () => process.cwd();
    this.stdoutBuffer = '';
    this.pendingEvalExpressions = [];
    this.activeEnv = 'esp32dev';
  }

  init(ipcMain, getMainWindow, getWorkspacePath) {
    this.mainWindowGetter = getMainWindow;
    this.workspaceGetter = getWorkspacePath;

    ipcMain.handle('debug:capabilities', async (event, env) => {
      try {
        const capabilities = this.discoverCapabilities(getWorkspacePath(), env);
        return { success: true, capabilities };
      } catch (err) {
        return { success: false, error: err.message };
      }
    });

    ipcMain.handle('debug:configureIni', async (event, options = {}) => {
      try {
        return this.configureIni(getWorkspacePath(), options);
      } catch (err) {
        return { success: false, error: err.message };
      }
    });

    ipcMain.handle('debug:inspectElf', async (event, env) => {
      try {
        return this.inspectElf(getWorkspacePath(), env);
      } catch (err) {
        return { success: false, error: err.message };
      }
    });

    ipcMain.handle('debug:start', async (event, options = {}) => {
      try {
        return await this.startSession(getWorkspacePath(), options);
      } catch (err) {
        return { success: false, error: err.message };
      }
    });

    ipcMain.handle('debug:stop', async () => {
      return this.stopSession();
    });

    ipcMain.handle('debug:command', async (event, command) => {
      return this.sendMiCommand(command);
    });
  }

  _sendLog(kind, text) {
    const win = this.mainWindowGetter();
    if (win && !win.isDestroyed()) {
      win.webContents.send('debug:log', { kind, text });
    }
  }

  _sendEvent(payload) {
    const win = this.mainWindowGetter();
    if (win && !win.isDestroyed()) {
      win.webContents.send('debug:event', payload);
    }
  }

  _getPlatformioPackagesDir() {
    return path.join(ToolchainService.getPioHomeDir(), 'packages');
  }

  _findExecutableInPackages(packagePrefix, binaryNames) {
    const packagesDir = this._getPlatformioPackagesDir();
    if (!fs.existsSync(packagesDir)) return null;

    let dirs = [];
    try {
      dirs = fs.readdirSync(packagesDir).filter((d) => d.startsWith(packagePrefix));
    } catch {
      return null;
    }

    for (const dir of dirs) {
      for (const binName of binaryNames) {
        const candidate = path.join(packagesDir, dir, 'bin', binName);
        if (fs.existsSync(candidate)) return candidate;
      }
    }
    return null;
  }

  _resolvePioExecutable() {
    return ToolchainService.resolvePioExecutable();
  }

  _resolveGdbExecutable(platform = '', board = '') {
    const lower = `${platform} ${board}`.toLowerCase();
    const isWin = process.platform === 'win32';
    const ext = isWin ? '.exe' : '';

    if (lower.includes('c3') || lower.includes('c6') || lower.includes('h2') || lower.includes('p4') || lower.includes('riscv')) {
      return (
        this._findExecutableInPackages('tool-riscv32-esp-elf-gdb', [`riscv32-esp-elf-gdb${ext}`]) ||
        this._findExecutableInPackages('toolchain-riscv32-esp', [`riscv32-esp-elf-gdb${ext}`])
      );
    }
    if (lower.includes('stm32') || lower.includes('rp2040') || lower.includes('pico') || lower.includes('arm') || lower.includes('sam')) {
      return this._findExecutableInPackages('toolchain-gccarmnoneeabi', [`arm-none-eabi-gdb${ext}`]);
    }
    if (lower.includes('avr') || lower.includes('uno') || lower.includes('nano') || lower.includes('mega')) {
      return this._findExecutableInPackages('toolchain-atmelavr', [`avr-gdb${ext}`]);
    }

    return (
      this._findExecutableInPackages('tool-xtensa-esp-elf-gdb', [`xtensa-esp32-elf-gdb${ext}`, `xtensa-esp-elf-gdb${ext}`]) ||
      this._findExecutableInPackages('toolchain-xtensa-esp32', [`xtensa-esp32-elf-gdb${ext}`]) ||
      this._findExecutableInPackages('tool-riscv32-esp-elf-gdb', [`riscv32-esp-elf-gdb${ext}`])
    );
  }

  _resolveOpenOcdExecutable(platform = '') {
    const isWin = process.platform === 'win32';
    const ext = isWin ? '.exe' : '';
    const lower = platform.toLowerCase();

    if (lower.includes('esp')) {
      return this._findExecutableInPackages('tool-openocd-esp32', [`openocd${ext}`]);
    }
    return (
      this._findExecutableInPackages('tool-openocd', [`openocd${ext}`]) ||
      this._findExecutableInPackages('tool-openocd-esp32', [`openocd${ext}`])
    );
  }

  _parsePlatformioIni(workspacePath, targetEnv) {
    const iniPath = path.join(workspacePath, 'platformio.ini');
    const result = {
      exists: false,
      environment: targetEnv || 'esp32dev',
      board: targetEnv || 'esp32dev',
      platform: 'espressif32',
      debugTool: '',
      debugInitBreak: 'tbreak setup',
      buildType: 'release',
    };

    if (!fs.existsSync(iniPath)) return result;
    result.exists = true;

    const raw = fs.readFileSync(iniPath, 'utf8');
    const defaultEnvMatch = raw.match(/^\s*default_envs\s*=\s*([^\r\n]+)/m);
    if (!targetEnv && defaultEnvMatch) {
      result.environment = defaultEnvMatch[1].split(',')[0].trim();
    }

    const escapedEnv = result.environment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const sectionRegex = new RegExp(`\\[env:${escapedEnv}\\]([\\s\\S]*?)(?=\\n\\[|$)`, 'm');
    const sectionMatch = raw.match(sectionRegex) || raw.match(/\[env:([^\]]+)\]([\s\S]*?)(?=\n\[|$)/m);
    if (sectionMatch) {
      const body = sectionMatch[1] || sectionMatch[2] || '';
      const readProp = (key) => {
        const m = body.match(new RegExp(`^\\s*${key}\\s*=\\s*([^\\r\\n;#]+)`, 'm'));
        return m ? m[1].trim() : '';
      };
      result.platform = readProp('platform') || result.platform;
      result.board = readProp('board') || result.environment;
      result.debugTool = readProp('debug_tool') || '';
      result.debugInitBreak = readProp('debug_init_break') || 'tbreak setup';
      result.buildType = readProp('build_type') || 'release';
    }
    return result;
  }

  discoverCapabilities(workspacePath, requestedEnv) {
    const ini = this._parsePlatformioIni(workspacePath, requestedEnv);
    const env = requestedEnv || ini.environment || 'esp32dev';

    const elfCandidates = [
      path.join(workspacePath, '.pio', 'build', env, 'firmware.elf'),
      path.join(workspacePath, 'build', 'firmware.elf'),
    ];
    let elfPath = null;
    let elfSizeBytes = 0;

    for (const candidate of elfCandidates) {
      if (fs.existsSync(candidate)) {
        elfPath = candidate;
        elfSizeBytes = fs.statSync(candidate).size;
        break;
      }
    }

    if (!elfPath) {
      const pioBuildDir = path.join(workspacePath, '.pio', 'build');
      if (fs.existsSync(pioBuildDir)) {
        try {
          for (const sub of fs.readdirSync(pioBuildDir)) {
            const p = path.join(pioBuildDir, sub, 'firmware.elf');
            if (fs.existsSync(p)) {
              elfPath = p;
              elfSizeBytes = fs.statSync(p).size;
              break;
            }
          }
        } catch {
          // ignore
        }
      }
    }

    const lowerTarget = `${ini.platform} ${ini.board} ${env}`.toLowerCase();
    const defaultEspProbe = /esp32[-_]?(?:p4|s3|c3|c6|h2)|waveshare[-_]?esp32[-_]?p4/.test(lowerTarget)
      ? 'esp-builtin'
      : 'esp-prog';

    return {
      environment: env,
      board: ini.board,
      platform: ini.platform,
      debugTool: ini.debugTool || (ini.platform.includes('esp') ? defaultEspProbe : 'cmsis-dap'),
      debugInitBreak: ini.debugInitBreak,
      buildType: ini.buildType,
      elfExists: Boolean(elfPath),
      elfPath,
      elfSizeBytes,
      pioPath: this._resolvePioExecutable(),
      gdbPath: this._resolveGdbExecutable(ini.platform, ini.board),
      openocdPath: this._resolveOpenOcdExecutable(ini.platform),
      supportedProbes: SUPPORTED_PROBES,
    };
  }

  configureIni(workspacePath, { environment, debugTool, debugInitBreak = 'tbreak setup', enableDebugBuild = true } = {}) {
    const iniPath = path.join(workspacePath, 'platformio.ini');
    if (!fs.existsSync(iniPath)) {
      return { success: false, error: 'No platformio.ini found in the active workspace' };
    }

    const parsed = this._parsePlatformioIni(workspacePath, environment);
    const targetEnv = environment || parsed.environment || 'esp32dev';
    const raw = fs.readFileSync(iniPath, 'utf8');
    const escapedEnv = targetEnv.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const sectionRegex = new RegExp(`(\\[env:${escapedEnv}\\][\\s\\S]*?)(?=\\n\\[|$)`, 'm');
    const match = raw.match(sectionRegex);

    if (!match) {
      return { success: false, error: `Environment [env:${targetEnv}] not found in platformio.ini` };
    }

    let section = match[1];
    const upsertProp = (key, value) => {
      const lineRegex = new RegExp(`^\\s*${key}\\s*=.*$`, 'm');
      if (lineRegex.test(section)) {
        section = section.replace(lineRegex, `${key} = ${value}`);
      } else {
        section = `${section.trimEnd()}\n${key} = ${value}\n`;
      }
    };

    if (debugTool) upsertProp('debug_tool', debugTool);
    if (debugInitBreak) upsertProp('debug_init_break', debugInitBreak);
    if (enableDebugBuild) upsertProp('build_type', 'debug');

    const updated = raw.replace(sectionRegex, section);
    fs.writeFileSync(iniPath, updated, 'utf8');
    this._sendLog('system', `[PlatformIO] Updated [env:${targetEnv}] in platformio.ini (debug_tool=${debugTool || parsed.debugTool}, build_type=${enableDebugBuild ? 'debug' : parsed.buildType})`);
    return {
      success: true,
      environment: targetEnv,
      capabilities: this.discoverCapabilities(workspacePath, targetEnv),
    };
  }

  inspectElf(workspacePath, env) {
    const caps = this.discoverCapabilities(workspacePath, env);
    if (!caps.elfExists || !caps.elfPath) {
      return {
        success: false,
        error: 'firmware.elf not found. Build the project first (Verify) to generate debug symbols.',
      };
    }

    const isWin = process.platform === 'win32';
    const ext = isWin ? '.exe' : '';
    const nmPath =
      this._findExecutableInPackages('toolchain-xtensa-esp32', [`xtensa-esp32-elf-nm${ext}`]) ||
      this._findExecutableInPackages('toolchain-riscv32-esp', [`riscv32-esp-elf-nm${ext}`]) ||
      this._findExecutableInPackages('toolchain-gccarmnoneeabi', [`arm-none-eabi-nm${ext}`]);

    if (!nmPath) {
      return {
        success: true,
        elfPath: caps.elfPath,
        sizeBytes: caps.elfSizeBytes,
        symbols: [],
        note: 'ELF file located; nm symbol reader not found in toolchain.',
      };
    }

    try {
      const out = execFileSync(nmPath, ['--defined-only', '-C', '--numeric-sort', caps.elfPath], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 5000,
        maxBuffer: 4 * 1024 * 1024,
      });
      const symbols = [];
      for (const line of out.split(/\r?\n/)) {
        const m = line.match(/^([0-9a-fA-F]+)\s+([TtDdBb])\s+(.+)$/);
        if (m && symbols.length < 120) {
          const kind = m[2].toLowerCase() === 't' ? 'function' : 'data';
          if (!m[3].startsWith('_') || m[3].includes('setup') || m[3].includes('loop')) {
            symbols.push({ address: `0x${m[1]}`, kind, name: m[3].trim() });
          }
        }
      }
      return {
        success: true,
        elfPath: caps.elfPath,
        sizeBytes: caps.elfSizeBytes,
        symbols,
      };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  async startSession(workspacePath, { mode = 'gdb-mi', environment, breakpoints = [], stopOnEntry = true } = {}) {
    this.stopSession();

    const caps = this.discoverCapabilities(workspacePath, environment);
    this.activeEnv = caps.environment;

    let command = null;
    let args = [];

    if (mode === 'platformio') {
      if (!caps.pioPath) {
        return { success: false, error: 'PlatformIO CLI (pio) was not found. Install PlatformIO or use Simulator mode.' };
      }
      command = caps.pioPath;
      args = ['debug', '-e', caps.environment, '--interface=gdb', '--', '-interpreter=mi2'];
    } else {
      if (!caps.gdbPath) {
        return {
          success: false,
          error: `No hardware GDB binary found for platform "${caps.platform}". Switch to Simulator mode or install the PlatformIO toolchain.`,
        };
      }
      if (!caps.elfExists || !caps.elfPath) {
        return {
          success: false,
          error: `No firmware ELF found for [${caps.environment}]. Run Verify/Build first, or switch to Simulator mode.`,
        };
      }
      command = caps.gdbPath;
      args = ['-q', '--interpreter=mi2', caps.elfPath];
    }

    this._sendLog('system', `[DebugBackend] Launching: ${path.basename(command)} ${args.join(' ')}`);

    return new Promise((resolve) => {
      let settled = false;
      this.stdoutBuffer = '';

      const proc = spawn(command, args, {
        cwd: workspacePath,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
        env: ToolchainService.buildPioChildEnv(),
      });
      this.gdbProc = proc;

      proc.stdout.on('data', (chunk) => {
        this._handleMiChunk(chunk.toString('utf8'));
      });

      proc.stderr.on('data', (chunk) => {
        const text = chunk.toString('utf8').trim();
        if (text) this._sendLog('error', `[GDB stderr] ${text}`);
      });

      proc.on('error', (err) => {
        this._sendLog('error', `[DebugBackend] Failed to launch debugger: ${err.message}`);
        this._sendEvent({ type: 'error', error: err.message });
        this.gdbProc = null;
        if (!settled) {
          settled = true;
          resolve({ success: false, error: err.message });
        }
      });

      proc.on('close', (code) => {
        this._sendLog('system', `[DebugBackend] Debugger exited (code ${code})`);
        this.gdbProc = null;
        this._sendEvent({ type: 'stopped', reason: `Exited with code ${code}` });
      });

      setTimeout(() => {
        if (!settled && this.gdbProc) {
          settled = true;
          this._sendEvent({ type: 'started' });
          for (const bp of breakpoints) {
            if (bp && bp.enabled && bp.file && bp.line) {
              this.sendMiCommand(`-break-insert ${bp.file}:${bp.line}`);
            }
          }
          if (stopOnEntry) {
            this.sendMiCommand('-break-insert -t setup');
          }
          resolve({ success: true, pid: proc.pid, command: path.basename(command) });
        }
      }, 250);
    });
  }

  sendMiCommand(command) {
    if (!this.gdbProc || !this.gdbProc.stdin || this.gdbProc.stdin.destroyed) {
      return { success: false, error: 'No active GDB debug session' };
    }
    const trimmed = String(command || '').trim();
    if (!trimmed) return { success: false, error: 'Empty command' };

    if (trimmed.startsWith('-data-evaluate-expression ')) {
      this.pendingEvalExpressions.push(trimmed.slice('-data-evaluate-expression '.length).replace(/^"|"$/g, ''));
    }

    this._sendLog('gdb', `-> ${trimmed}`);
    this.gdbProc.stdin.write(`${trimmed}\n`);
    return { success: true };
  }

  stopSession() {
    if (this.gdbProc) {
      try {
        if (this.gdbProc.stdin && !this.gdbProc.stdin.destroyed) {
          this.gdbProc.stdin.write('-gdb-exit\n');
        }
      } catch {
        // ignore
      }
      const proc = this.gdbProc;
      this.gdbProc = null;
      setTimeout(() => {
        try {
          if (!proc.killed) proc.kill();
        } catch {
          // ignore
        }
      }, 200);
    }
    if (this.openocdProc) {
      try {
        this.openocdProc.kill();
      } catch {
        // ignore
      }
      this.openocdProc = null;
    }
    this._sendEvent({ type: 'stopped', reason: 'Session terminated' });
    return { success: true };
  }

  _unescapeMiString(str) {
    return str
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '')
      .replace(/\\t/g, '\t')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\');
  }

  _extractMiField(line, field) {
    const match = line.match(new RegExp(`${field}="([^"]*)"`));
    return match ? match[1] : undefined;
  }

  _handleMiChunk(chunk) {
    this.stdoutBuffer += chunk;
    const lines = this.stdoutBuffer.split(/\r?\n/);
    this.stdoutBuffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line === '(gdb)') continue;

      if (line.startsWith('~') || line.startsWith('@') || line.startsWith('&')) {
        const inner = this._unescapeMiString(line.slice(2, -1)).trimEnd();
        if (inner) {
          this._sendLog(line.startsWith('@') ? 'target' : 'gdb', inner);
        }
        continue;
      }

      if (line.startsWith('*running')) {
        this._sendEvent({ type: 'running' });
        continue;
      }

      if (line.startsWith('*stopped')) {
        const reason = this._extractMiField(line, 'reason') || 'paused';
        const file = this._extractMiField(line, 'fullname') || this._extractMiField(line, 'file');
        const lineStr = this._extractMiField(line, 'line');
        const func = this._extractMiField(line, 'func') || 'unknown';
        const addr = this._extractMiField(line, 'addr') || '0x0';
        const parsedLine = lineStr ? parseInt(lineStr, 10) : 1;

        this._sendEvent({
          type: 'paused',
          reason,
          location: file ? { file: file.replace(/\\/g, '/'), line: parsedLine } : undefined,
          frames: file
            ? [{ id: 0, name: func, file: file.replace(/\\/g, '/'), line: parsedLine, address: addr }]
            : undefined,
        });
        this.sendMiCommand('-stack-list-frames');
        this.sendMiCommand('-stack-list-variables --all-values');
        continue;
      }

      if (line.startsWith('^error')) {
        const msg = this._extractMiField(line, 'msg') || line;
        this._sendLog('error', `[GDB Error] ${msg}`);
        this._sendEvent({ type: 'error', error: msg });
        continue;
      }

      if (line.startsWith('^done,stack=')) {
        const frames = this._parseMiFrames(line);
        if (frames.length > 0) this._sendEvent({ type: 'frames', frames });
        continue;
      }

      if (line.startsWith('^done,variables=')) {
        const variables = this._parseMiVariables(line);
        this._sendEvent({ type: 'variables', variables });
        continue;
      }

      if (line.startsWith('^done,value=')) {
        const value = this._extractMiField(line, 'value') || '';
        const expression = this.pendingEvalExpressions.shift() || '';
        this._sendLog('result', expression ? `${expression} = ${value}` : value);
        this._sendEvent({ type: 'eval-result', expression, value });
        continue;
      }
    }
  }

  _parseMiFrames(line) {
    const frames = [];
    const frameRegex = /frame=\{([^}]+)\}/g;
    let m;
    while ((m = frameRegex.exec(line)) !== null) {
      const body = m[1];
      const level = parseInt(this._extractMiField(body, 'level') || String(frames.length), 10);
      const func = this._extractMiField(body, 'func') || 'unknown';
      const file = (this._extractMiField(body, 'fullname') || this._extractMiField(body, 'file') || '').replace(/\\/g, '/');
      const ln = parseInt(this._extractMiField(body, 'line') || '1', 10);
      const addr = this._extractMiField(body, 'addr') || '0x0';
      if (file) {
        frames.push({ id: level, name: func, file, line: ln, address: addr });
      }
    }
    return frames;
  }

  _parseMiVariables(line) {
    const vars = [];
    const varRegex = /\{name="([^"]+)"(?:,arg="1")?,value="([^"]*)"\}/g;
    let m;
    while ((m = varRegex.exec(line)) !== null) {
      vars.push({
        name: m[1],
        value: this._unescapeMiString(m[2]),
        type: 'auto',
        scope: m[0].includes('arg="1"') ? 'arg' : 'local',
        editable: true,
      });
    }
    return vars;
  }
}

module.exports = new DebugService();
