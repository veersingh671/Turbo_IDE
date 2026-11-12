const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { exec, spawn } = require('child_process');
const util = require('util');
const TurboEngine = require('./turboEngine.cjs');
const InoConverter = require('./inoConverter.cjs');

const execAsync = util.promisify(exec);

let mainWindow = null;
let currentWorkspacePath = path.resolve(__dirname, '..', '..');

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1000,
    minHeight: 650,
    backgroundColor: '#1E1E1E',
    autoHideMenuBar: true,
    show: false, // Show once ready-to-show to prevent white flash
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
  });

  const distPath = path.join(__dirname, '../dist/index.html');
  const isDev = process.env.NODE_ENV === 'development';

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173').catch(() => {
      mainWindow.loadFile(distPath);
    });
  } else if (fs.existsSync(distPath)) {
    mainWindow.loadFile(distPath);
  } else {
    mainWindow.loadURL('http://localhost:5173');
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Window Controls IPC
ipcMain.on('window:minimize', () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.on('window:maximize', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  }
});

ipcMain.on('window:close', () => {
  if (mainWindow) mainWindow.close();
});

// PlatformIO & Workspace IPC Backend handlers
ipcMain.handle('project:open', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    title: 'Open PlatformIO / Arduino Project Folder',
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  currentWorkspacePath = result.filePaths[0];
  return currentWorkspacePath;
});

ipcMain.handle('project:getCurrentPath', async () => {
  return currentWorkspacePath;
});

ipcMain.handle('project:setPath', async (event, dirPath) => {
  if (dirPath && fs.existsSync(dirPath)) {
    currentWorkspacePath = dirPath;
    return { success: true, path: currentWorkspacePath };
  }
  return { success: false, error: 'Path does not exist' };
});

ipcMain.handle('project:build', async (event, env) => {
  try {
    const engine = new TurboEngine(currentWorkspacePath);
    const result = await engine.build({
      onLog: (msg) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('project:build-log', msg);
        }
      },
      onProgress: (pct, stage) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('project:build-progress', { pct, stage });
        }
      },
    });
    return { success: true, ...result, env: env || 'esp32dev' };
  } catch (err) {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('project:build-log', '[ERROR] ' + err.message);
    }
    return { success: false, error: err.message, env: env || 'esp32dev' };
  }
});

ipcMain.handle('project:upload', async (event, { env, port }) => {
  try {
    const engine = new TurboEngine(currentWorkspacePath);
    const result = await engine.upload({
      port: port || 'COM5',
      onLog: (msg) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('project:build-log', msg);
        }
      },
    });
    return { success: true, ...result };
  } catch (err) {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('project:build-log', '[UPLOAD ERROR] ' + err.message);
    }
    return { success: false, error: err.message };
  }
});

ipcMain.handle('project:clean', async () => {
  try {
    const engine = new TurboEngine(currentWorkspacePath);
    return await engine.clean();
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('serial:list', async () => {
  return [
    { port: 'COM5', manufacturer: 'Silicon Labs', description: 'CP210x USB to UART Bridge' },
    { port: 'COM3', manufacturer: 'FTDI', description: 'FT232R USB UART' },
    { port: 'COM8', manufacturer: 'Espressif', description: 'ESP32-S3 JTAG/Serial Debug Unit' },
  ];
});

ipcMain.handle('serial:connect', async (event, { port, baudRate }) => {
  return { connected: true, port, baudRate };
});

ipcMain.handle('serial:disconnect', async () => {
  return { disconnected: true };
});

ipcMain.handle('library:install', async (event, lib) => {
  return { installed: true, lib };
});

// =========================================================
// Git & GitHub Automation IPC Handlers
// =========================================================

async function runGit(cmd, targetCwd = currentWorkspacePath) {
  try {
    const { stdout, stderr } = await execAsync(`git ${cmd}`, {
      cwd: targetCwd,
      windowsHide: true,
      maxBuffer: 10 * 1024 * 1024,
    });
    return { success: true, stdout: stdout ? stdout.trim() : '', stderr: stderr ? stderr.trim() : '' };
  } catch (err) {
    return {
      success: false,
      error: err.message,
      stdout: err.stdout ? err.stdout.trim() : '',
      stderr: err.stderr ? err.stderr.trim() : '',
    };
  }
}

// 1. Git Status Summary
ipcMain.handle('git:status', async () => {
  const gitDir = path.join(currentWorkspacePath, '.git');
  const isRepo = fs.existsSync(gitDir);
  if (!isRepo) {
    return {
      isRepo: false,
      branch: '',
      remoteUrl: null,
      remoteName: null,
      ahead: 0,
      behind: 0,
      staged: [],
      unstaged: [],
      untracked: [],
      clean: true,
    };
  }

  // Get Remote URL if exists
  let remoteUrl = null;
  const remoteRes = await runGit('remote get-url origin');
  if (remoteRes.success && remoteRes.stdout) {
    remoteUrl = remoteRes.stdout.trim();
  }

  // Run status porcelain
  const statusRes = await runGit('status --porcelain=v1 -b');
  if (!statusRes.success) {
    return {
      isRepo: true,
      branch: 'unknown',
      remoteUrl,
      remoteName: 'origin',
      ahead: 0,
      behind: 0,
      staged: [],
      unstaged: [],
      untracked: [],
      clean: true,
      error: statusRes.error,
    };
  }

  const lines = statusRes.stdout.split('\n').filter(Boolean);
  let branch = 'main';
  let ahead = 0;
  let behind = 0;

  const staged = [];
  const unstaged = [];
  const untracked = [];

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (line.startsWith('## ')) {
      // Branch header line: ## main...origin/main [ahead 1, behind 2]
      const branchInfo = line.slice(3).trim();
      const branchParts = branchInfo.split('...')[0].trim();
      branch = branchParts.split(' ')[0] || 'main';

      const aheadMatch = line.match(/ahead (\d+)/);
      if (aheadMatch) ahead = parseInt(aheadMatch[1], 10);
      const behindMatch = line.match(/behind (\d+)/);
      if (behindMatch) behind = parseInt(behindMatch[1], 10);
      continue;
    }

    if (line.length < 3) continue;

    const x = line[0];
    const y = line[1];
    const filePath = line.slice(3).trim();
    const fileName = path.basename(filePath);
    const directory = path.dirname(filePath);

    if (x === '?' && y === '?') {
      untracked.push({
        path: filePath,
        name: fileName,
        directory: directory === '.' ? '' : directory,
        status: 'U',
        staged: false,
      });
      continue;
    }

    // Staged changes (X is not space)
    if (x && x !== ' ') {
      staged.push({
        path: filePath,
        name: fileName,
        directory: directory === '.' ? '' : directory,
        status: x,
        staged: true,
      });
    }

    // Unstaged changes (Y is not space)
    if (y && y !== ' ') {
      unstaged.push({
        path: filePath,
        name: fileName,
        directory: directory === '.' ? '' : directory,
        status: y,
        staged: false,
      });
    }
  }

  return {
    isRepo: true,
    branch,
    remoteUrl,
    remoteName: remoteUrl ? 'origin' : null,
    ahead,
    behind,
    staged,
    unstaged,
    untracked,
    clean: staged.length === 0 && unstaged.length === 0 && untracked.length === 0,
  };
});

// 2. Stage files
ipcMain.handle('git:stage', async (event, paths) => {
  if (!paths || paths.length === 0 || paths.includes('.') || paths.includes('*')) {
    return await runGit('add -A');
  }
  const quoted = paths.map((p) => `"${p}"`).join(' ');
  return await runGit(`add -- ${quoted}`);
});

// 3. Unstage files
ipcMain.handle('git:unstage', async (event, paths) => {
  if (!paths || paths.length === 0 || paths.includes('.') || paths.includes('*')) {
    return await runGit('reset HEAD');
  }
  const quoted = paths.map((p) => `"${p}"`).join(' ');
  return await runGit(`reset HEAD -- ${quoted}`);
});

// 4. Discard changes
ipcMain.handle('git:discard', async (event, paths) => {
  if (!paths || paths.length === 0) return { success: false, error: 'No paths provided' };
  for (const p of paths) {
    await runGit(`checkout HEAD -- "${p}"`);
    await runGit(`clean -fd -- "${p}"`);
  }
  return { success: true };
});

// 5. Commit changes
ipcMain.handle('git:commit', async (event, { message, stageAll }) => {
  if (!message || !message.trim()) {
    return { success: false, error: 'Commit message is required' };
  }
  if (stageAll) {
    const addRes = await runGit('add -A');
    if (!addRes.success) return addRes;
  }
  // Sanitize message quotes for Windows shell
  const safeMessage = message.replace(/"/g, '\\"');
  return await runGit(`commit -m "${safeMessage}"`);
});

// 6. Push to remote
ipcMain.handle('git:push', async (event, { branch }) => {
  const targetBranch = branch || 'main';
  const res = await runGit(`push -u origin ${targetBranch}`);
  if (!res.success && res.stderr && res.stderr.includes('set-upstream')) {
    return await runGit(`push origin HEAD`);
  }
  return res;
});

// 7. Pull from remote
ipcMain.handle('git:pull', async (event, { branch }) => {
  const targetBranch = branch || '';
  return await runGit(`pull origin ${targetBranch}`);
});

// 8. Fetch from remote
ipcMain.handle('git:fetch', async () => {
  return await runGit('fetch --all --prune');
});

// 9. Clone Repository from Link
ipcMain.handle('git:clone', async (event, { url, destinationPath }) => {
  if (!url || !url.trim()) {
    return { success: false, error: 'GitHub repository URL is required' };
  }

  const cleanUrl = url.trim();
  let repoName = 'project';
  const urlParts = cleanUrl.split('/');
  const lastPart = urlParts[urlParts.length - 1];
  if (lastPart) {
    repoName = lastPart.replace(/\.git$/i, '');
  }

  // Determine destination
  const targetDir = destinationPath
    ? path.resolve(destinationPath)
    : path.resolve(path.dirname(currentWorkspacePath), repoName);

  if (fs.existsSync(targetDir) && fs.readdirSync(targetDir).length > 0) {
    return { success: false, error: `Target folder already exists and is not empty: ${targetDir}` };
  }

  const cloneRes = await runGit(`clone "${cleanUrl}" "${targetDir}"`, path.dirname(targetDir));
  if (!cloneRes.success) {
    return cloneRes;
  }

  // Switch workspace to the newly cloned project
  currentWorkspacePath = targetDir;
  return { success: true, targetDir, repoName };
});

// 10. Connect / Link Current Workspace to GitHub URL
ipcMain.handle('git:connectRemote', async (event, { remoteUrl }) => {
  if (!remoteUrl || !remoteUrl.trim()) {
    return { success: false, error: 'Repository link is required' };
  }

  const cleanUrl = remoteUrl.trim();

  // If not a git repo, initialize
  const gitDir = path.join(currentWorkspacePath, '.git');
  if (!fs.existsSync(gitDir)) {
    const initRes = await runGit('init');
    if (!initRes.success) return initRes;
  }

  // Check if origin already exists
  const checkRemote = await runGit('remote get-url origin');
  if (checkRemote.success) {
    await runGit(`remote set-url origin "${cleanUrl}"`);
  } else {
    const addRemoteRes = await runGit(`remote add origin "${cleanUrl}"`);
    if (!addRemoteRes.success) return addRemoteRes;
  }

  // Ensure branch is named main
  await runGit('branch -M main');

  return { success: true, remoteUrl: cleanUrl };
});

// 11. Git Commit History Log
ipcMain.handle('git:log', async (event, { limit = 20 } = {}) => {
  const logRes = await runGit(`log -n ${limit} --pretty=format:"%H|%h|%an|%ae|%ad|%ar|%s"`);
  if (!logRes.success || !logRes.stdout) {
    return [];
  }

  const commits = [];
  const lines = logRes.stdout.split('\n').filter(Boolean);
  for (const line of lines) {
    const [hash, shortHash, author, email, date, relativeTime, ...messageParts] = line.split('|');
    if (!hash || !messageParts) continue;
    commits.push({
      hash,
      shortHash: shortHash || hash.substring(0, 7),
      author: author || 'Unknown',
      email: email || '',
      date: date || '',
      relativeTime: relativeTime || '',
      message: messageParts.join('|'),
    });
  }

  return commits;
});

// 12. List Branches
ipcMain.handle('git:branches', async () => {
  const branchRes = await runGit('branch -a');
  if (!branchRes.success || !branchRes.stdout) {
    return { current: 'main', branches: ['main'] };
  }

  const lines = branchRes.stdout.split('\n').filter(Boolean);
  let current = 'main';
  const branches = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('* ')) {
      current = line.slice(2).trim();
      branches.push(current);
    } else {
      const b = line.trim();
      if (b && !branches.includes(b)) {
        branches.push(b);
      }
    }
  }

  return { current, branches };
});

// 13. Checkout / Create Branch
ipcMain.handle('git:checkoutBranch', async (event, { branch, createNew }) => {
  if (!branch) return { success: false, error: 'Branch name is required' };
  if (createNew) {
    return await runGit(`checkout -b ${branch}`);
  }
  return await runGit(`checkout ${branch}`);
});

// =========================================================
// Real Terminal Backend Engine (Pty / ChildProcess)
// =========================================================
const activeTerminals = new Map();

ipcMain.handle('terminal:create', async (event, { id, shellType, cwd }) => {
  const terminalCwd = cwd || currentWorkspacePath;
  const isWindows = process.platform === 'win32';

  let executable = 'powershell.exe';
  let args = ['-NoLogo'];

  if (shellType === 'cmd') {
    executable = 'cmd.exe';
    args = [];
  } else if (shellType === 'bash') {
    executable = 'bash.exe';
    args = ['-i'];
  } else if (!isWindows) {
    executable = process.env.SHELL || 'bash';
    args = ['-i'];
  } else {
    // Default powershell on windows
    executable = 'powershell.exe';
    args = ['-NoLogo', '-NoExit', '-Command', '-'];
  }

  try {
    const termProc = spawn(executable, args, {
      cwd: terminalCwd,
      env: { ...process.env, TERM: 'xterm-256color' },
      windowsHide: true,
      shell: false,
    });

    activeTerminals.set(id, termProc);

    termProc.stdout.on('data', (chunk) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(`terminal:data:${id}`, chunk.toString());
      }
    });

    termProc.stderr.on('data', (chunk) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(`terminal:data:${id}`, chunk.toString());
      }
    });

    termProc.on('close', (code) => {
      activeTerminals.delete(id);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(`terminal:exit:${id}`, code);
      }
    });

    termProc.on('error', (err) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(`terminal:data:${id}`, `\r\n\x1b[31m[Terminal Error] ${err.message}\x1b[0m\r\n`);
      }
    });

    return { success: true, id, shellType, cwd: terminalCwd };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('terminal:write', async (event, { id, data }) => {
  const termProc = activeTerminals.get(id);
  if (termProc && termProc.stdin && !termProc.stdin.destroyed) {
    termProc.stdin.write(data);
    return { success: true };
  }
  return { success: false, error: 'Terminal process not active' };
});

ipcMain.handle('terminal:kill', async (event, { id }) => {
  const termProc = activeTerminals.get(id);
  if (termProc) {
    termProc.kill();
    activeTerminals.delete(id);
    return { success: true };
  }
  return { success: false };
});

app.on('will-quit', () => {
  for (const proc of activeTerminals.values()) {
    try { proc.kill(); } catch {}
  }
  activeTerminals.clear();
});
