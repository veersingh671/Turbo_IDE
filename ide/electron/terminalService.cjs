/**
 * Turbo IDE Real-Time Interactive Terminal Backend Engine
 * Supports Windows PowerShell, PowerShell 7 (pwsh), Command Prompt (cmd.exe),
 * Git Bash, WSL, and launching external Windows Terminal (wt.exe).
 */

const { spawn, exec, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const ToolchainService = require('./toolchainService.cjs');

// Optional native pseudo-terminal support (ConPTY)
let pty = null;
try {
  pty = require('node-pty');
} catch {
  pty = null;
}

function findFirstExisting(candidates) {
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {}
  }
  return null;
}

function getWindowsShellPaths() {
  if (process.platform !== 'win32') {
    return {
      powershell: 'bash',
      pwsh: 'pwsh',
      cmd: 'sh',
      bash: 'bash',
      wsl: null,
      wt: null,
    };
  }

  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
  const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const winDir = process.env.SystemRoot || 'C:\\Windows';

  return {
    powershell:
      findFirstExisting([path.join(winDir, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')]) ||
      'powershell.exe',
    pwsh: findFirstExisting([
      path.join(programFiles, 'PowerShell', '7', 'pwsh.exe'),
      path.join(programFiles, 'PowerShell', '7-preview', 'pwsh.exe'),
      path.join(localAppData, 'Microsoft', 'WindowsApps', 'pwsh.exe'),
    ]),
    cmd: findFirstExisting([path.join(winDir, 'System32', 'cmd.exe')]) || 'cmd.exe',
    bash: findFirstExisting([
      path.join(programFiles, 'Git', 'bin', 'bash.exe'),
      path.join(programFiles, 'Git', 'usr', 'bin', 'bash.exe'),
      path.join(programFilesX86, 'Git', 'bin', 'bash.exe'),
    ]),
    wsl: findFirstExisting([path.join(winDir, 'System32', 'wsl.exe')]),
    wt: findFirstExisting([path.join(localAppData, 'Microsoft', 'WindowsApps', 'wt.exe')]),
  };
}

const ENV_DISCOVERY_CACHE_TTL_MS = 60000;
let cachedEnvDiscovery = null;

function getCachedWindowsEnvDiscovery(home) {
  const now = Date.now();
  if (cachedEnvDiscovery && now - cachedEnvDiscovery.timestamp < ENV_DISCOVERY_CACHE_TTL_MS) {
    return cachedEnvDiscovery;
  }

  let claudeBinDir = null;
  const vscodeExtDir = path.join(home, '.vscode', 'extensions');
  if (fs.existsSync(vscodeExtDir)) {
    try {
      const matches = fs.readdirSync(vscodeExtDir).filter((d) => d.startsWith('anthropic.claude-code-'));
      for (const match of matches) {
        const candidate = path.join(vscodeExtDir, match, 'resources', 'native-binary');
        if (fs.existsSync(path.join(candidate, 'claude.exe'))) {
          claudeBinDir = candidate;
          break;
        }
      }
    } catch {}
  }

  let regUserPath = '';
  let regSysPath = '';
  if (process.platform === 'win32') {
    try {
      const uOut = execSync('reg query "HKCU\\Environment" /v Path', {
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'ignore'],
      });
      const m = uOut.match(/Path\s+REG_\w+\s+(.*)/i);
      if (m) regUserPath = m[1].trim();
    } catch {}

    try {
      const sOut = execSync(
        'reg query "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment" /v Path',
        { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] }
      );
      const m = sOut.match(/Path\s+REG_\w+\s+(.*)/i);
      if (m) regSysPath = m[1].trim();
    } catch {}
  }

  cachedEnvDiscovery = { timestamp: now, claudeBinDir, regUserPath, regSysPath };
  return cachedEnvDiscovery;
}

/**
 * Builds an enhanced environment with fresh PATH pulled directly
 * from Windows Registry + project dirs + standard AI/embedded tool locations.
 */
function buildEnvironment(cwd) {
  const isWindows = process.platform === 'win32';
  const sep = isWindows ? ';' : ':';

  const home = os.homedir();
  const pioHome = ToolchainService.getPioHomeDir();
  const pioScripts = path.join(pioHome, 'penv', 'Scripts');
  const pioPackages = path.join(pioHome, 'packages');
  const esptoolDir = path.join(pioPackages, 'tool-esptool');
  const esptoolPyDir = path.join(pioPackages, 'tool-esptoolpy');
  const ninjaDir = path.join(pioPackages, 'tool-ninja');
  const binDir = path.join(cwd || process.cwd(), 'bin');
  const rawWorkspaceBinDir = path.resolve(__dirname, '../../bin');
  const workspaceBinDir =
    !rawWorkspaceBinDir.includes('app.asar') && fs.existsSync(rawWorkspaceBinDir)
      ? rawWorkspaceBinDir
      : null;
  const gitCmd = 'C:\\Program Files\\Git\\cmd';
  const gitBin = 'C:\\Program Files\\Git\\bin';

  const npmDir = path.join(home, 'AppData', 'Roaming', 'npm');
  const agyDir = path.join(home, 'AppData', 'Local', 'agy', 'bin');
  const copilotCliDir = path.join(
    home,
    'AppData',
    'Roaming',
    'Code',
    'User',
    'globalStorage',
    'github.copilot-chat',
    'copilotCli'
  );
  const localPrograms = path.join(home, 'AppData', 'Local', 'Programs');
  const antigravityIdeBin = path.join(home, 'AppData', 'Local', 'Programs', 'Antigravity IDE', 'bin');
  const pythonScripts = path.join(home, 'AppData', 'Local', 'Programs', 'Python');

  const { claudeBinDir, regUserPath, regSysPath } = getCachedWindowsEnvDiscovery(home);

  const extraPaths = [
    workspaceBinDir,
    binDir,
    cwd,
    agyDir,
    npmDir,
    copilotCliDir,
    claudeBinDir,
    antigravityIdeBin,
    localPrograms,
    pythonScripts,
    pioScripts,
    ninjaDir,
    esptoolDir,
    esptoolPyDir,
    gitCmd,
    gitBin,
  ];

  const rawEntries = [
    ...extraPaths,
    ...(regUserPath ? regUserPath.split(';') : []),
    ...(regSysPath ? regSysPath.split(';') : []),
    ...(process.env.PATH ? process.env.PATH.split(sep) : []),
    ...(process.env.Path ? process.env.Path.split(sep) : []),
  ];

  const seen = new Set();
  const cleanPaths = [];
  for (const entry of rawEntries) {
    const trimmed = (entry || '').trim().replace(/^"|"$/g, '');
    if (!trimmed) continue;
    const key = isWindows ? trimmed.toLowerCase() : trimmed;
    if (!seen.has(key)) {
      seen.add(key);
      cleanPaths.push(trimmed);
    }
  }

  const mergedPath = cleanPaths.join(sep);

  // Sanitize env so every value is a plain string (required by ConPTY)
  const sanitizedEnv = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (typeof v === 'string') {
      sanitizedEnv[k] = v;
    }
  }
  if (isWindows) {
    delete sanitizedEnv.PATH;
    sanitizedEnv.Path = mergedPath;
  } else {
    sanitizedEnv.PATH = mergedPath;
  }

  sanitizedEnv.TERM = 'xterm-256color';
  sanitizedEnv.COLORTERM = 'truecolor';
  sanitizedEnv.FORCE_COLOR = '1';
  sanitizedEnv.PYTHONUNBUFFERED = '1';
  sanitizedEnv.PLATFORMIO_CORE_DIR = pioHome;
  if (process.env.TURBO_IDE_DATA_DIR) {
    sanitizedEnv.TURBO_IDE_DATA_DIR = process.env.TURBO_IDE_DATA_DIR;
  }
  return sanitizedEnv;
}

class TerminalSession {
  constructor(id, shellType, cwd, sendData, sendExit, dims = {}) {
    this.id = id;
    this.shellType = shellType || 'powershell';
    this.cwd = cwd && fs.existsSync(cwd) ? cwd : os.homedir();
    this.sendData = sendData;
    this.sendExit = sendExit;

    this.cols = Number(dims.cols) > 10 ? Number(dims.cols) : 100;
    this.rows = Number(dims.rows) > 4 ? Number(dims.rows) : 28;

    this.ptyProcess = null;
    this.childProcess = null;
    this.ptyActive = false;
    this.env = buildEnvironment(this.cwd);

    this.spawnShell();
  }

  spawnShell() {
    const isWindows = process.platform === 'win32';
    const shells = getWindowsShellPaths();
    let executable = shells.powershell;
    let args = [];

    if (this.shellType === 'cmd') {
      executable = shells.cmd;
      args = isWindows ? ['/K'] : [];
    } else if (this.shellType === 'pwsh') {
      executable = shells.pwsh || shells.powershell;
      args = isWindows ? ['-NoLogo', '-NoExit', '-ExecutionPolicy', 'Bypass'] : [];
    } else if (this.shellType === 'bash') {
      executable = shells.bash || (isWindows ? 'bash.exe' : 'bash');
      args = ['--login', '-i'];
    } else if (this.shellType === 'wsl') {
      executable = shells.wsl || 'wsl.exe';
      args = ['--cd', this.cwd];
    } else {
      executable = shells.powershell;
      args = isWindows ? ['-NoLogo', '-NoExit', '-ExecutionPolicy', 'Bypass'] : [];
    }

    if (pty) {
      try {
        this.ptyProcess = pty.spawn(executable, args, {
          name: 'xterm-256color',
          cols: this.cols,
          rows: this.rows,
          cwd: this.cwd,
          env: this.env,
          ...(isWindows ? { useConpty: true } : {}),
        });
        this.ptyActive = true;

        this.ptyProcess.onData((data) => {
          this.sendData(data);
        });

        this.ptyProcess.onExit(({ exitCode }) => {
          this.ptyActive = false;
          this.sendExit(exitCode || 0);
        });

        return;
      } catch (err) {
        console.warn('node-pty spawn failed, falling back to persistent process engine:', err);
        this.ptyProcess = null;
        this.ptyActive = false;
      }
    }

    try {
      this.childProcess = spawn(executable, args, {
        cwd: this.cwd,
        env: this.env,
        windowsHide: true,
        shell: false,
      });

      this.childProcess.stdout.on('data', (chunk) => {
        this.sendData(chunk.toString());
      });

      this.childProcess.stderr.on('data', (chunk) => {
        this.sendData(chunk.toString());
      });

      this.childProcess.on('close', (code) => {
        this.sendExit(code || 0);
      });

      this.childProcess.on('error', (err) => {
        this.sendData(`\r\n\x1b[31m[Terminal Process Error: ${err.message}]\x1b[0m\r\n`);
      });
    } catch (err) {
      this.sendData(`\r\n\x1b[31m[Failed to launch ${executable}: ${err.message}]\x1b[0m\r\n`);
    }
  }

  write(data) {
    if (this.ptyProcess) {
      try {
        this.ptyProcess.write(data);
      } catch {}
      return;
    }

    if (this.childProcess && this.childProcess.stdin && !this.childProcess.stdin.destroyed) {
      try {
        let payload = data;
        if (this.shellType === 'cmd' && payload === '\r') {
          payload = '\r\n';
        }
        this.childProcess.stdin.write(payload);
      } catch {}
    }
  }

  handleInput(data) {
    this.write(data);
  }

  exec(command) {
    const eol = this.ptyProcess ? '\r' : process.platform === 'win32' ? '\r\n' : '\n';
    this.write(command + eol);
  }

  executeCommand(command) {
    this.exec(command);
  }

  resize(cols, rows) {
    this.cols = Math.max(20, cols || 80);
    this.rows = Math.max(4, rows || 24);

    if (this.ptyProcess) {
      try {
        this.ptyProcess.resize(this.cols, this.rows);
      } catch {}
      return;
    }

    if (
      (this.shellType === 'powershell' || this.shellType === 'pwsh') &&
      this.childProcess &&
      this.childProcess.stdin &&
      !this.childProcess.stdin.destroyed
    ) {
      try {
        this.childProcess.stdin.write(
          `try { $Host.UI.RawUI.WindowSize = New-Object Management.Automation.Host.Size(${Math.min(this.cols, 200)}, ${Math.min(this.rows, 80)}) } catch {}\r\n`
        );
      } catch {}
    }
  }

  dispose() {
    if (this.ptyProcess) {
      try {
        this.ptyProcess.kill();
      } catch {}
      this.ptyProcess = null;
      this.ptyActive = false;
    }

    if (this.childProcess && this.childProcess.pid) {
      const pid = this.childProcess.pid;
      try {
        if (process.platform === 'win32') {
          exec(`taskkill /F /T /PID ${pid}`);
        } else {
          this.childProcess.kill('SIGTERM');
        }
      } catch {}
      this.childProcess = null;
    }
  }
}

const sessions = new Map();

function initTerminalService(ipcMain, getMainWindow, getWorkspacePath) {
  ipcMain.handle('terminal:create', async (event, { id, shellType, cwd, cols, rows }) => {
    const resolvedCwd = cwd || getWorkspacePath();

    if (sessions.has(id)) {
      sessions.get(id).dispose();
      sessions.delete(id);
    }

    const sendData = (data) => {
      const win = getMainWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send(`terminal:data:${id}`, data);
      }
    };

    let session = null;
    const sendExit = (code) => {
      if (!session || sessions.get(id) !== session) return;
      sessions.delete(id);
      const win = getMainWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send(`terminal:exit:${id}`, code);
      }
    };

    session = new TerminalSession(id, shellType, resolvedCwd, sendData, sendExit, { cols, rows });
    sessions.set(id, session);

    return {
      success: true,
      id,
      shellType: session.shellType,
      cwd: session.cwd,
      ptyActive: session.ptyActive,
      pid: session.ptyProcess?.pid || session.childProcess?.pid,
    };
  });

  ipcMain.handle('terminal:write', async (event, { id, data }) => {
    const session = sessions.get(id);
    if (session) {
      session.write(data);
      return { success: true };
    }
    return { success: false, error: 'Session not found' };
  });

  ipcMain.handle('terminal:exec', async (event, { id, command }) => {
    const session = sessions.get(id);
    if (session) {
      session.exec(command);
      return { success: true };
    }
    return { success: false, error: 'Session not found' };
  });

  ipcMain.handle('terminal:resize', async (event, { id, cols, rows }) => {
    const session = sessions.get(id);
    if (session) {
      session.resize(cols, rows);
      return { success: true };
    }
    return { success: false };
  });

  ipcMain.handle('terminal:kill', async (event, { id }) => {
    const session = sessions.get(id);
    if (session) {
      session.dispose();
      sessions.delete(id);
      return { success: true };
    }
    return { success: false };
  });

  ipcMain.handle('terminal:openExternal', async (event, { cwd, shellType } = {}) => {
    if (process.platform !== 'win32') {
      return { success: false, error: 'External Windows Terminal is only available on Windows' };
    }
    const targetCwd = cwd && fs.existsSync(cwd) ? cwd : getWorkspacePath() || os.homedir();
    const shells = getWindowsShellPaths();

    try {
      if (shells.wt) {
        const wtArgs = ['-d', targetCwd];
        if (shellType === 'cmd') wtArgs.push('cmd.exe');
        else if (shellType === 'pwsh' && shells.pwsh) wtArgs.push(shells.pwsh);
        else if (shellType === 'bash' && shells.bash) wtArgs.push(shells.bash, '--login', '-i');
        else if (shellType === 'wsl' && shells.wsl) wtArgs.push(shells.wsl, '--cd', targetCwd);

        const child = spawn(shells.wt, wtArgs, {
          cwd: targetCwd,
          env: buildEnvironment(targetCwd),
          detached: true,
          stdio: 'ignore',
        });
        child.unref();
        return { success: true, launcher: 'wt.exe', cwd: targetCwd };
      }

      // Fallback to native console window if wt.exe is missing
      const fallbackShell =
        shellType === 'cmd'
          ? shells.cmd
          : shellType === 'pwsh' && shells.pwsh
            ? shells.pwsh
            : shells.powershell;
      const child = spawn('cmd.exe', ['/c', 'start', '""', '/D', targetCwd, fallbackShell], {
        cwd: targetCwd,
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
      return { success: true, launcher: path.basename(fallbackShell), cwd: targetCwd };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('terminal:listSessions', async () => {
    const list = [];
    for (const [id, s] of sessions.entries()) {
      list.push({
        id,
        shellType: s.shellType,
        cwd: s.cwd,
        ptyActive: s.ptyActive,
        pid: s.childProcess?.pid || s.ptyProcess?.pid,
      });
    }
    return { success: true, sessions: list };
  });

  ipcMain.handle('terminal:capabilities', async () => {
    const shells = getWindowsShellPaths();
    return {
      success: true,
      ptyAvailable: Boolean(pty),
      platform: process.platform,
      windowsTerminalAvailable: Boolean(shells.wt),
      shellTypes: {
        powershell: Boolean(shells.powershell),
        pwsh: Boolean(shells.pwsh),
        cmd: Boolean(shells.cmd),
        bash: Boolean(shells.bash),
        wsl: Boolean(shells.wsl),
      },
    };
  });
}

function cleanUpTerminals() {
  for (const session of sessions.values()) {
    try {
      session.dispose();
    } catch {}
  }
  sessions.clear();
}

module.exports = {
  TerminalSession,
  buildEnvironment,
  initTerminalService,
  cleanUpTerminals,
};
