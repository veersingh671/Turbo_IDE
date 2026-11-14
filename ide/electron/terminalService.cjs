/**
 * Real-Time Interactive Terminal Backend Engine
 * Supports PowerShell, Command Prompt, Git Bash, and Turbo Shell
 * Provides interactive line discipline, ANSI colors, process tree management,
 * tab completion, command history, and enhanced embedded PATH injection.
 */

const { spawn, exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

class TerminalSession {
  constructor(id, shellType, cwd, sendData, sendExit) {
    this.id = id;
    this.shellType = shellType || 'powershell';
    this.cwd = cwd && fs.existsSync(cwd) ? cwd : process.cwd();
    this.sendData = sendData;
    this.sendExit = sendExit;

    this.lineBuffer = '';
    this.cursorPos = 0;
    this.history = [];
    this.historyIndex = -1;
    this.tempBuffer = '';

    this.activeProcess = null;
    this.isExecuting = false;
    this.cols = 80;
    this.rows = 24;

    this.env = this.buildEnvironment();
    this.initBanner();
  }

  buildEnvironment() {
    const isWindows = process.platform === 'win32';
    const sep = isWindows ? ';' : ':';

    const pioScripts = path.join(os.homedir(), '.platformio', 'penv', 'Scripts');
    const pioPackages = path.join(os.homedir(), '.platformio', 'packages');
    const esptoolDir = path.join(pioPackages, 'tool-esptoolpy');
    const ninjaDir = path.join(pioPackages, 'tool-ninja');
    const binDir = path.join(this.cwd, 'bin');
    const workspaceBinDir = path.resolve(__dirname, '../../bin');
    const gitCmd = 'C:\\Program Files\\Git\\cmd';
    const gitBin = 'C:\\Program Files\\Git\\bin';

    // AI & Dev CLI Tool Directories
    const npmDir = path.join(os.homedir(), 'AppData', 'Roaming', 'npm');
    const agyDir = path.join(os.homedir(), 'AppData', 'Local', 'agy', 'bin');
    const copilotCliDir = path.join(
      os.homedir(),
      'AppData',
      'Roaming',
      'Code',
      'User',
      'globalStorage',
      'github.copilot-chat',
      'copilotCli'
    );
    const localPrograms = path.join(os.homedir(), 'AppData', 'Local', 'Programs');

    // Auto-detect Claude Native Binary from VS Code extensions
    let claudeBinDir = null;
    const vscodeExtDir = path.join(os.homedir(), '.vscode', 'extensions');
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

    const extraPaths = [
      workspaceBinDir,
      binDir,
      this.cwd,
      agyDir,
      npmDir,
      copilotCliDir,
      claudeBinDir,
      localPrograms,
      pioScripts,
      ninjaDir,
      esptoolDir,
      gitCmd,
      gitBin,
    ].filter((p) => p && fs.existsSync(p));

    const existingPath = process.env.PATH || '';
    const newPath = [...extraPaths, existingPath].join(sep);

    return {
      ...process.env,
      PATH: newPath,
      Path: newPath,
      TERM: 'xterm-256color',
      COLORTERM: 'truecolor',
      FORCE_COLOR: '1',
      PYTHONUNBUFFERED: '1',
    };
  }

  getGitBranch() {
    let cur = this.cwd;
    while (cur && cur !== path.dirname(cur)) {
      const headPath = path.join(cur, '.git', 'HEAD');
      if (fs.existsSync(headPath)) {
        try {
          const content = fs.readFileSync(headPath, 'utf8').trim();
          if (content.startsWith('ref: refs/heads/')) {
            return content.replace('ref: refs/heads/', '');
          }
          return content.slice(0, 7);
        } catch {
          break;
        }
      }
      cur = path.dirname(cur);
    }
    return null;
  }

  initBanner() {
    const shellNames = {
      powershell: 'Windows PowerShell 5.1',
      cmd: 'Command Prompt (cmd.exe)',
      bash: 'Git Bash / Unix Subsystem',
      turbo: 'AetherFlow Embedded Shell',
    };
    const shellLabel = shellNames[this.shellType] || this.shellType.toUpperCase();
    const branch = this.getGitBranch();

    let banner = '\r\n';
    banner += '\x1b[38;5;39m┌────────────────────────────────────────────────────────────────────────┐\x1b[0m\r\n';
    banner += '\x1b[38;5;39m│\x1b[0m  \x1b[1;37mAether Studio Real-Time Terminal\x1b[0m \x1b[90m(AetherFlow Reactive Shell)\x1b[0m     \x1b[38;5;39m│\x1b[0m\r\n';
    banner += `\x1b[38;5;39m│\x1b[0m  \x1b[90mShell:\x1b[0m \x1b[33m${shellLabel.padEnd(30)}\x1b[0m \x1b[90mGit Branch:\x1b[0m \x1b[35m${(branch || 'none').padEnd(16)}\x1b[0m \x1b[38;5;39m│\x1b[0m\r\n`;
    banner += '\x1b[38;5;39m│\x1b[0m  \x1b[90mAI & Compiler CLI:\x1b[0m \x1b[36maetherforge\x1b[0m • \x1b[36mclaude\x1b[0m • \x1b[36mcopilot\x1b[0m • \x1b[36mantigravity\x1b[0m • \x1b[36mgit\x1b[0m \x1b[38;5;39m│\x1b[0m\r\n';
    banner += '\x1b[38;5;39m└────────────────────────────────────────────────────────────────────────┘\x1b[0m\r\n\r\n';

    this.sendData(banner);
    this.prompt();
  }

  prompt() {
    const branch = this.getGitBranch();
    const branchStr = branch ? ` \x1b[90mon\x1b[0m \x1b[35m[${branch}]\x1b[0m` : '';

    let promptStr = '';
    if (this.shellType === 'powershell') {
      promptStr = `\x1b[36mPS\x1b[0m \x1b[32m${this.cwd}\x1b[0m${branchStr}\r\n\x1b[33m❯\x1b[0m `;
    } else if (this.shellType === 'cmd') {
      promptStr = `\x1b[33m${this.cwd}\x1b[0m${branchStr}\x1b[36m>\x1b[0m `;
    } else if (this.shellType === 'bash') {
      promptStr = `\x1b[32muser@iot-studio\x1b[0m:\x1b[34m${this.cwd}\x1b[0m${branchStr}$ `;
    } else {
      promptStr = `\x1b[36m[turbo]\x1b[0m \x1b[32m${path.basename(this.cwd)}\x1b[0m${branchStr} \x1b[33m$\x1b[0m `;
    }

    this.sendData(promptStr);
    this.lineBuffer = '';
    this.cursorPos = 0;
    this.historyIndex = -1;
  }

  handleInput(data) {
    // If a long-running command is executing, forward keystrokes directly to the child process
    if (this.isExecuting && this.activeProcess) {
      if (data === '\x03') {
        // Ctrl+C
        this.killActiveProcess();
        return;
      }
      try {
        if (this.activeProcess.stdin && !this.activeProcess.stdin.destroyed) {
          this.activeProcess.stdin.write(data);
        }
      } catch {}
      return;
    }

    // ==========================================
    // Interactive Line Editing & Control Codes
    // ==========================================

    // Bulk/Pasted input with embedded newlines
    if (data.length > 1 && (data.includes('\r') || data.includes('\n'))) {
      const parts = data.split(/\r\n|\r|\n/);
      for (let i = 0; i < parts.length; i++) {
        if (i < parts.length - 1) {
          const fullCmd = (this.lineBuffer + parts[i]).trim();
          this.sendData(parts[i] + '\r\n');
          this.lineBuffer = '';
          this.cursorPos = 0;
          if (fullCmd) {
            if (this.history[this.history.length - 1] !== fullCmd) {
              this.history.push(fullCmd);
            }
            this.executeCommand(fullCmd);
          } else {
            this.prompt();
          }
        } else {
          if (parts[i]) {
            this.lineBuffer += parts[i];
            this.cursorPos += parts[i].length;
            this.sendData(parts[i]);
          }
        }
      }
      return;
    }

    // Ctrl+C
    if (data === '\x03') {
      this.sendData('^C\r\n');
      this.lineBuffer = '';
      this.cursorPos = 0;
      this.historyIndex = -1;
      this.prompt();
      return;
    }

    // Ctrl+L (Clear screen)
    if (data === '\x0c') {
      this.sendData('\x1b[2J\x1b[3J\x1b[H');
      this.prompt();
      if (this.lineBuffer) {
        this.sendData(this.lineBuffer);
      }
      return;
    }

    // Enter / Return
    if (data === '\r' || data === '\n') {
      this.sendData('\r\n');
      const command = this.lineBuffer.trim();
      this.lineBuffer = '';
      this.cursorPos = 0;

      if (!command) {
        this.prompt();
        return;
      }

      // Add to history if non-empty and not identical to last entry
      if (this.history[this.history.length - 1] !== command) {
        this.history.push(command);
        if (this.history.length > 500) this.history.shift();
      }
      this.historyIndex = -1;

      this.executeCommand(command);
      return;
    }

    // Backspace (\x7f or \b)
    if (data === '\x7f' || data === '\b') {
      if (this.cursorPos > 0) {
        const left = this.lineBuffer.slice(0, this.cursorPos - 1);
        const right = this.lineBuffer.slice(this.cursorPos);
        this.lineBuffer = left + right;
        this.cursorPos--;

        // Move cursor back, write remainder + space to erase last char, reposition cursor
        this.sendData('\b' + right + ' ' + '\b'.repeat(right.length + 1));
      }
      return;
    }

    // Delete (\x1b[3~)
    if (data === '\x1b[3~') {
      if (this.cursorPos < this.lineBuffer.length) {
        const left = this.lineBuffer.slice(0, this.cursorPos);
        const right = this.lineBuffer.slice(this.cursorPos + 1);
        this.lineBuffer = left + right;
        this.sendData(right + ' ' + '\b'.repeat(right.length + 1));
      }
      return;
    }

    // Arrow Left (\x1b[D)
    if (data === '\x1b[D') {
      if (this.cursorPos > 0) {
        this.cursorPos--;
        this.sendData('\x1b[D');
      }
      return;
    }

    // Arrow Right (\x1b[C)
    if (data === '\x1b[C') {
      if (this.cursorPos < this.lineBuffer.length) {
        this.cursorPos++;
        this.sendData('\x1b[C');
      }
      return;
    }

    // Home (\x1b[H or \x1b[1~ or \x01)
    if (data === '\x1b[H' || data === '\x1b[1~' || data === '\x01') {
      if (this.cursorPos > 0) {
        this.sendData('\x1b[' + this.cursorPos + 'D');
        this.cursorPos = 0;
      }
      return;
    }

    // End (\x1b[F or \x1b[4~ or \x05)
    if (data === '\x1b[F' || data === '\x1b[4~' || data === '\x05') {
      const remaining = this.lineBuffer.length - this.cursorPos;
      if (remaining > 0) {
        this.sendData('\x1b[' + remaining + 'C');
        this.cursorPos = this.lineBuffer.length;
      }
      return;
    }

    // Arrow Up (History Back)
    if (data === '\x1b[A') {
      if (this.history.length === 0) return;

      if (this.historyIndex === -1) {
        this.tempBuffer = this.lineBuffer;
        this.historyIndex = this.history.length - 1;
      } else if (this.historyIndex > 0) {
        this.historyIndex--;
      } else {
        return;
      }

      this.replaceCurrentLine(this.history[this.historyIndex]);
      return;
    }

    // Arrow Down (History Forward)
    if (data === '\x1b[B') {
      if (this.historyIndex === -1) return;

      if (this.historyIndex < this.history.length - 1) {
        this.historyIndex++;
        this.replaceCurrentLine(this.history[this.historyIndex]);
      } else {
        this.historyIndex = -1;
        this.replaceCurrentLine(this.tempBuffer || '');
      }
      return;
    }

    // Tab Completion (\t)
    if (data === '\t') {
      this.handleTabCompletion();
      return;
    }

    // Regular typed text or pasted strings
    if (data.length >= 1 && !data.startsWith('\x1b')) {
      const left = this.lineBuffer.slice(0, this.cursorPos);
      const right = this.lineBuffer.slice(this.cursorPos);
      this.lineBuffer = left + data + right;
      this.cursorPos += data.length;

      if (right.length > 0) {
        this.sendData(data + right + '\b'.repeat(right.length));
      } else {
        this.sendData(data);
      }
    }
  }

  replaceCurrentLine(newLine) {
    // Erase current line from cursor
    if (this.cursorPos > 0) {
      this.sendData('\b'.repeat(this.cursorPos));
    }
    this.sendData(' '.repeat(this.lineBuffer.length) + '\b'.repeat(this.lineBuffer.length));
    this.lineBuffer = newLine;
    this.cursorPos = newLine.length;
    this.sendData(newLine);
  }

  handleTabCompletion() {
    const curLine = this.lineBuffer.slice(0, this.cursorPos);
    const tokens = curLine.split(/\s+/);
    const currentWord = tokens[tokens.length - 1] || '';

    // Standard CLI tools keywords dictionary
    const cliCandidates = [
      'aetherforge',
      'aetherforge build',
      'aetherforge upload',
      'aetherforge monitor',
      'aetherforge clean',
      'aetherforge boards',
      'aetherforge info',
      'aetherforge lib list',
      'aetherforge lib install',
      'aetherforge lib zip',
      'aetherforge lib git',
      'aetherforge convert',
      'aetherflow',
      'claude',
      'claude --help',
      'claude -p',
      'copilot',
      'copilot --help',
      'copilot suggest',
      'copilot explain',
      'antigravity',
      'antigravity --help',
      'agy',
      'turbo-embed',
      'turbo-embed build',
      'turbo-embed upload',
      'git status',
      'git diff',
      'git add .',
      'git commit -m ""',
      'git push',
      'git pull',
      'git log --oneline',
      'clear',
      'cls',
      'help',
      'dir',
      'ls',
      'cd',
    ];

    // Local directory files & folders
    let fileCandidates = [];
    try {
      const entries = fs.readdirSync(this.cwd, { withFileTypes: true });
      fileCandidates = entries.map((e) => (e.isDirectory() ? e.name + '/' : e.name));
    } catch {}

    const allCandidates = [...cliCandidates, ...fileCandidates];

    // Match by prefix
    let matches = [];
    if (tokens.length <= 1) {
      matches = allCandidates.filter((c) => c.toLowerCase().startsWith(currentWord.toLowerCase()));
    } else {
      // If after 'cd' or general command, prioritize files and directories
      matches = fileCandidates.filter((f) => f.toLowerCase().startsWith(currentWord.toLowerCase()));
    }

    if (matches.length === 1) {
      const match = matches[0];
      const addition = match.slice(currentWord.length);
      this.lineBuffer += addition;
      this.cursorPos += addition.length;
      this.sendData(addition);
    } else if (matches.length > 1) {
      this.sendData('\r\n' + matches.slice(0, 15).join('   ') + '\r\n');
      this.prompt();
      this.sendData(this.lineBuffer);
    }
  }

  executeCommand(commandLine) {
    const trimmed = commandLine.trim();

    // 1. Built-in: cd
    if (trimmed.startsWith('cd ') || trimmed === 'cd' || trimmed === 'cd..') {
      let target = '';
      if (trimmed === 'cd..') {
        target = '..';
      } else if (trimmed === 'cd') {
        target = os.homedir();
      } else {
        target = trimmed.slice(3).trim().replace(/^['"]|['"]$/g, '');
      }

      if (target === '~') {
        target = os.homedir();
      }

      const resolved = path.resolve(this.cwd, target);
      if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
        this.cwd = resolved;
        this.env = this.buildEnvironment();
      } else {
        this.sendData(`\x1b[31mThe system cannot find the path specified: ${target}\x1b[0m\r\n`);
      }
      this.prompt();
      return;
    }

    // 2. Built-in: clear / cls
    if (trimmed === 'clear' || trimmed === 'cls') {
      this.sendData('\x1b[2J\x1b[3J\x1b[H');
      this.prompt();
      return;
    }

    // 3. Built-in: exit
    if (trimmed === 'exit') {
      this.sendData('\x1b[90mSession closed.\x1b[0m\r\n');
      this.sendExit(0);
      return;
    }

    // 4. Built-in: help
    if (trimmed === 'help') {
      this.displayHelp();
      this.prompt();
      return;
    }

    // 5. System Execution via Selected Shell
    this.isExecuting = true;

    let executable = 'powershell.exe';
    let args = [];

    if (this.shellType === 'cmd') {
      executable = 'cmd.exe';
      args = ['/c', commandLine];
    } else if (this.shellType === 'bash') {
      const gitBash = 'C:\\Program Files\\Git\\bin\\bash.exe';
      executable = fs.existsSync(gitBash) ? gitBash : 'bash.exe';
      args = ['-c', commandLine];
    } else {
      // Default: PowerShell
      executable = 'powershell.exe';
      args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', commandLine];
    }

    try {
      const proc = spawn(executable, args, {
        cwd: this.cwd,
        env: this.env,
        windowsHide: true,
        shell: false,
      });

      this.activeProcess = proc;

      proc.stdout.on('data', (chunk) => {
        this.sendData(chunk.toString());
      });

      proc.stderr.on('data', (chunk) => {
        this.sendData(chunk.toString());
      });

      proc.on('close', (code) => {
        this.isExecuting = false;
        this.activeProcess = null;
        if (code !== 0 && code !== null) {
          this.sendData(`\r\n\x1b[31m[Process exited with code ${code}]\x1b[0m\r\n`);
        }
        this.prompt();
      });

      proc.on('error', (err) => {
        this.isExecuting = false;
        this.activeProcess = null;
        this.sendData(`\r\n\x1b[31m[Execution Error] ${err.message}\x1b[0m\r\n`);
        this.prompt();
      });
    } catch (err) {
      this.isExecuting = false;
      this.activeProcess = null;
      this.sendData(`\r\n\x1b[31m[Failed to start process] ${err.message}\x1b[0m\r\n`);
      this.prompt();
    }
  }

  killActiveProcess() {
    if (this.activeProcess && this.activeProcess.pid) {
      const pid = this.activeProcess.pid;
      if (process.platform === 'win32') {
        exec(`taskkill /F /T /PID ${pid}`, () => {
          this.sendData('\r\n\x1b[33m[Command aborted by Ctrl+C]\x1b[0m\r\n');
          this.isExecuting = false;
          this.activeProcess = null;
          this.prompt();
        });
      } else {
        try {
          process.kill(-pid, 'SIGINT');
        } catch {
          this.activeProcess.kill('SIGINT');
        }
        this.sendData('\r\n\x1b[33m[Command aborted by Ctrl+C]\x1b[0m\r\n');
        this.isExecuting = false;
        this.activeProcess = null;
        this.prompt();
      }
    }
  }

  dispose() {
    if (this.activeProcess) {
      try {
        if (process.platform === 'win32') {
          exec(`taskkill /F /T /PID ${this.activeProcess.pid}`);
        } else {
          this.activeProcess.kill();
        }
      } catch {}
    }
  }

  displayHelp() {
    let out = '\r\n\x1b[1;37mAether Studio - Real-Time Embedded & AI CLI Reference:\x1b[0m\r\n';
    out += '  \x1b[38;5;45maetherforge build\x1b[0m          - Compile firmware with AetherForge multi-core engine\r\n';
    out += '  \x1b[38;5;45maetherforge upload [port]\x1b[0m  - Flash firmware binary to target microcontroller\r\n';
    out += '  \x1b[38;5;45maetherforge monitor\x1b[0m        - Launch serial hardware monitor\r\n';
    out += '  \x1b[38;5;45maetherforge clean\x1b[0m          - Wipe build cache and objects\r\n';
    out += '  \x1b[38;5;45maetherforge lib list\x1b[0m       - List installed hardware libraries\r\n';
    out += '  \x1b[38;5;45maetherforge convert <.ino>\x1b[0m - Transpile Arduino sketch into standalone project\r\n';
    out += '  \x1b[33mclaude\x1b[0m                     - Launch Anthropic Claude Code AI CLI in terminal\r\n';
    out += '  \x1b[33mcopilot\x1b[0m                    - Launch GitHub Copilot CLI in terminal\r\n';
    out += '  \x1b[33mantigravity / agy\x1b[0m          - Launch Google Antigravity Agentic Assistant CLI\r\n';
    out += '  \x1b[36mgit status\x1b[0m                 - Show working directory Git status\r\n';
    out += '  \x1b[36mcd <dir>\x1b[0m                   - Change working directory\r\n';
    out += '  \x1b[36mcls / clear\x1b[0m                - Clear terminal screen (or Ctrl+L)\r\n';
    out += '  \x1b[36mCtrl+C\x1b[0m                     - Cancel current line or abort running process\r\n\r\n';
    this.sendData(out);
  }
}

// Global Terminal Session Manager
const sessions = new Map();

function initTerminalService(ipcMain, getMainWindow, getWorkspacePath) {
  // 1. Create Terminal Session
  ipcMain.handle('terminal:create', async (event, { id, shellType, cwd }) => {
    const resolvedCwd = cwd || getWorkspacePath();
    const mainWindow = getMainWindow();

    if (sessions.has(id)) {
      sessions.get(id).dispose();
      sessions.delete(id);
    }

    const sendData = (data) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(`terminal:data:${id}`, data);
      }
    };

    const sendExit = (code) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(`terminal:exit:${id}`, code);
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
      session.handleInput(data);
      return { success: true };
    }
    return { success: false, error: 'Session not found' };
  });

  // 3. Execute Command String Directly (from UI buttons or shortcuts)
  ipcMain.handle('terminal:exec', async (event, { id, command }) => {
    const session = sessions.get(id);
    if (session) {
      // Echo command as if typed
      session.sendData(`\x1b[1;33m${command}\x1b[0m\r\n`);
      session.executeCommand(command);
      return { success: true };
    }
    return { success: false, error: 'Session not found' };
  });

  // 4. Resize Terminal Dimensions
  ipcMain.handle('terminal:resize', async (event, { id, cols, rows }) => {
    const session = sessions.get(id);
    if (session) {
      session.cols = cols;
      session.rows = rows;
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
      list.push({ id, shellType: s.shellType, cwd: s.cwd, isExecuting: s.isExecuting });
    }
    return { success: true, sessions: list };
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
  initTerminalService,
  cleanUpTerminals,
};
