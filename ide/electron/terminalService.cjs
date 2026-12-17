/**
 * Turbo IDE Real-Time Interactive Terminal Backend Engine
 * Supports PowerShell, Command Prompt, Git Bash, and Turbo Shell.
 *
 * Features:
 * - Real, persistent interactive shell process per session (no ephemeral commands)
 * - Full system execution with live interactive stdio (supports agy, claude, copilot, python, git, etc.)
 * - Automatic PATH recovery from Windows Registry (HKCU + HKLM) ensuring newly installed CLI tools are always detected
 * - Seamless integration with node-pty (ConPTY) when available, with native persistent process fallback
 * - Full ANSI color, escape sequence, line editing, and history support
 */

const { spawn, exec, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

// Optional native pseudo-terminal support (ConPTY)
let pty = null;
try {
  pty = require('node-pty');
} catch {
  pty = null;
}

/**
 * Builds an enhanced environment with fresh PATH pulled directly
 * from Windows Registry + project dirs + standard AI/embedded tool locations.
 */
function buildEnvironment(cwd) {
  const isWindows = process.platform === 'win32';
  const sep = isWindows ? ';' : ':';

  const home = os.homedir();
  const pioScripts = path.join(home, '.platformio', 'penv', 'Scripts');
  const pioPackages = path.join(home, '.platformio', 'packages');
  const esptoolDir = path.join(pioPackages, 'tool-esptoolpy');
  const ninjaDir = path.join(pioPackages, 'tool-ninja');
  const binDir = path.join(cwd || process.cwd(), 'bin');
  const rawWorkspaceBinDir = path.resolve(__dirname, '../../bin');
  const workspaceBinDir = !rawWorkspaceBinDir.includes('app.asar') && fs.existsSync(rawWorkspaceBinDir)
    ? rawWorkspaceBinDir
    : null;
  const gitCmd = 'C:\\Program Files\\Git\\cmd';
  const gitBin = 'C:\\Program Files\\Git\\bin';

  // AI & Dev CLI Tool Directories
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

  // Detect Claude Code CLI from VS Code extensions directory if available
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

  // Pull fresh User & System PATH from Windows Registry (bypasses stale process.env)
  let regUserPath = '';
  let regSysPath = '';
  if (isWindows) {
    try {
      const uOut = execSync('reg query "HKCU\\Environment" /v Path', { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
      const m = uOut.match(/Path\s+REG_\w+\s+(.*)/i);
      if (m) regUserPath = m[1].trim();
    } catch {}

    try {
      const sOut = execSync('reg query "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment" /v Path', { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
      const m = sOut.match(/Path\s+REG_\w+\s+(.*)/i);
      if (m) regSysPath = m[1].trim();
    } catch {}
  }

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

  return {
    ...process.env,
    PATH: mergedPath,
    Path: mergedPath,
    TERM: 'xterm-256color',
    COLORTERM: 'truecolor',
    FORCE_COLOR: '1',
    PYTHONUNBUFFERED: '1',
  };
}

class TerminalSession {
  constructor(id, shellType, cwd, sendData, sendExit) {
    this.id = id;
    this.shellType = shellType || 'powershell';
    this.cwd = cwd && fs.existsSync(cwd) ? cwd : process.cwd();
    this.sendData = sendData;
    this.sendExit = sendExit;

    this.cols = 100;
    this.rows = 28;

    this.ptyProcess = null;
    this.childProcess = null;
    this.env = buildEnvironment(this.cwd);

    this.spawnShell();
  }

  spawnShell() {
    const isWindows = process.platform === 'win32';
    let executable = 'powershell.exe';
    let args = [];

    if (this.shellType === 'cmd') {
      executable = isWindows ? 'cmd.exe' : 'sh';
      args = isWindows ? ['/k'] : [];
    } else if (this.shellType === 'bash') {
      const gitBash = 'C:\\Program Files\\Git\\bin\\bash.exe';
      const gitBashUsr = 'C:\\Program Files\\Git\\usr\\bin\\bash.exe';
      if (fs.existsSync(gitBash)) {
        executable = gitBash;
      } else if (fs.existsSync(gitBashUsr)) {
        executable = gitBashUsr;
      } else {
        executable = 'bash.exe';
      }
      args = ['--login', '-i'];
    } else {
      // Default: PowerShell / Turbo Shell
      executable = isWindows ? 'powershell.exe' : 'bash';
      args = isWindows ? ['-NoLogo', '-NoExit', '-ExecutionPolicy', 'Bypass'] : [];
    }

    // 1. If node-pty is available, spawn true ConPTY terminal
    if (pty) {
      try {
        this.ptyProcess = pty.spawn(executable, args, {
          name: 'xterm-256color',
          cols: this.cols,
          rows: this.rows,
          cwd: this.cwd,
          env: this.env,
        });

        this.ptyProcess.onData((data) => {
          this.sendData(data);
        });

        this.ptyProcess.onExit(({ exitCode }) => {
          this.sendExit(exitCode || 0);
        });

        return;
      } catch (err) {
        console.warn('node-pty spawn failed, falling back to persistent process engine:', err);
        this.ptyProcess = null;
      }
    }

    // 2. Persistent Process Engine (Native Node.js / Electron fallback)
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
        // cmd.exe requires CRLF for newline execution
        let payload = data;
        if (this.shellType === 'cmd' && payload === '\r') {
          payload = '\r\n';
        }
        this.childProcess.stdin.write(payload);
      } catch {}
    }
  }

  // Backwards compatibility alias for previous handleInput
  handleInput(data) {
    this.write(data);
  }

  exec(command) {
    const eol = process.platform === 'win32' ? '\r\n' : '\n';
    this.write(command + eol);
  }

  // Backwards compatibility alias for previous executeCommand
  executeCommand(command) {
    this.exec(command);
  }

  resize(cols, rows) {
    this.cols = cols || 80;
    this.rows = rows || 24;

    if (this.ptyProcess) {
      try {
        this.ptyProcess.resize(this.cols, this.rows);
      } catch {}
      return;
    }

    // For PowerShell in child_process mode, adjust window size if feasible
    if (this.shellType === 'powershell' && this.childProcess && this.childProcess.stdin && !this.childProcess.stdin.destroyed) {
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

// Global Terminal Sessions Map
const sessions = new Map();

function initTerminalService(ipcMain, getMainWindow, getWorkspacePath) {
  // 1. Create Terminal Session
  ipcMain.handle('terminal:create', async (event, { id, shellType, cwd }) => {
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

    const sendExit = (code) => {
      const win = getMainWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send(`terminal:exit:${id}`, code);
      }
      sessions.delete(id);
    };

    const session = new TerminalSession(id, shellType, resolvedCwd, sendData, sendExit);
    sessions.set(id, session);

    return { success: true, id, shellType: session.shellType, cwd: session.cwd };
  });

  // 2. Write Data / Keystrokes to Terminal
  ipcMain.handle('terminal:write', async (event, { id, data }) => {
    const session = sessions.get(id);
    if (session) {
      session.write(data);
      return { success: true };
    }
    return { success: false, error: 'Session not found' };
  });

  // 3. Execute Command String Directly (from UI buttons or shortcuts)
  ipcMain.handle('terminal:exec', async (event, { id, command }) => {
    const session = sessions.get(id);
    if (session) {
      session.exec(command);
      return { success: true };
    }
    return { success: false, error: 'Session not found' };
  });

  // 4. Resize Terminal Dimensions
  ipcMain.handle('terminal:resize', async (event, { id, cols, rows }) => {
    const session = sessions.get(id);
    if (session) {
      session.resize(cols, rows);
      return { success: true };
    }
    return { success: false };
  });

  // 5. Kill Terminal Session
  ipcMain.handle('terminal:kill', async (event, { id }) => {
    const session = sessions.get(id);
    if (session) {
      session.dispose();
      sessions.delete(id);
      return { success: true };
    }
    return { success: false };
  });

  // 6. List Active Sessions
  ipcMain.handle('terminal:listSessions', async () => {
    const list = [];
    for (const [id, s] of sessions.entries()) {
      list.push({ id, shellType: s.shellType, cwd: s.cwd, pid: s.childProcess?.pid || s.ptyProcess?.pid });
    }
    return { success: true, sessions: list };
  });

  ipcMain.handle('terminal:capabilities', async () => {
    return {
      success: true,
      ptyAvailable: Boolean(pty),
      platform: process.platform,
      shellTypes: isWindowsShellAvailable()
    };
  });
}

function isWindowsShellAvailable() {
  if (process.platform !== 'win32') {
    return { powershell: true, cmd: true, bash: true };
  }
  return {
    powershell: fs.existsSync('C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe') ||
      fs.existsSync('C:\\Windows\\System32\\PowerShell\\7\\pwsh.exe'),
    cmd: fs.existsSync('C:\\Windows\\System32\\cmd.exe'),
    bash: fs.existsSync('C:\\Program Files\\Git\\bin\\bash.exe') ||
      fs.existsSync('C:\\Program Files\\Git\\usr\\bin\\bash.exe')
  };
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
