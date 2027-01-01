const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { exec, execFile, spawn } = require('child_process');
const util = require('util');
const TurboEngine = require('./turboEngine.cjs');
const InoConverter = require('./inoConverter.cjs');
const LibraryService = require('./libraryService.cjs');
const TerminalService = require('./terminalService.cjs');
const SerialService = require('./serialService.cjs');
const DebugService = require('./debugService.cjs');
const GithubCliService = require('./githubCliService.cjs');
const ToolchainService = require('./toolchainService.cjs');
const UsbDriverService = require('./usbDriverService.cjs');
const GitRemoteService = require('./gitRemoteService.cjs');
const BoardConfigService = require('./boardConfig.cjs');
const BoardManifests = require('./boardManifests.cjs');
const AppPaths = require('./appPaths.cjs');
const WorkspacePathUtils = require('./workspacePathUtils.cjs');
const { buildContextMenuTemplate } = require('./contextMenu.cjs');

const execAsync = util.promisify(exec);
const execFileAsync = util.promisify(execFile);

const UI_ZOOM_FACTOR = 1.0;

// Dedicated Turbo IDE data root (never shares Arduino IDE, PlatformIO CLI, or other apps' folders).
const dedicatedPaths = AppPaths.ensureTurboPaths();
process.env.TURBO_IDE_DATA_DIR = dedicatedPaths.dataRoot;
process.env.PLATFORMIO_CORE_DIR = dedicatedPaths.toolchainHome;
try {
  app.setPath('userData', dedicatedPaths.dataRoot);
} catch {
  // Keep Electron's default app-specific userData if it cannot be relocated.
}

let mainWindow = null;
let allowWindowClose = false;
let closeAckTimer = null;

function isPackagedRuntime() {
  return Boolean(app.isPackaged || __dirname.includes('app.asar'));
}

function getWorkspaceStateFile() {
  return path.join(app.getPath('userData'), 'workspace.json');
}

function getDefaultWorkspaceRoot() {
  try {
    fs.mkdirSync(dedicatedPaths.workspaceRoot, { recursive: true });
    return dedicatedPaths.workspaceRoot;
  } catch {
    return require('os').homedir();
  }
}

function getManagedLibraryDir() {
  return LibraryService.resolveManagedLibDir({
    dataRoot: dedicatedPaths.dataRoot,
    workspaceRoot: getDefaultWorkspaceRoot(),
  });
}

function getCurrentExeStamp() {
  try {
    return Math.round(fs.statSync(process.execPath).mtimeMs);
  } catch {
    return 0;
  }
}

function saveLastWorkspacePath(dirPath) {
  if (!dirPath || !isPackagedRuntime()) return;
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(
      getWorkspaceStateFile(),
      JSON.stringify({ lastWorkspacePath: dirPath, exeStamp: getCurrentExeStamp() }, null, 2),
      'utf8'
    );
  } catch {
    // Ignore persistence errors
  }
}

function clearLastWorkspacePath() {
  if (!isPackagedRuntime()) return;
  try {
    const stateFile = getWorkspaceStateFile();
    if (fs.existsSync(stateFile)) {
      fs.unlinkSync(stateFile);
    }
  } catch {
    // Ignore cleanup errors
  }
}

function findCliTargetFromArgs(argv) {
  for (const arg of argv) {
    if (arg.startsWith('--turbo-open=')) {
      return arg.slice('--turbo-open='.length);
    }
    if (arg.startsWith('--aether-open=')) {
      return arg.slice('--aether-open='.length);
    }
  }
  return null;
}

function resolveInitialWorkspaceState() {
  const defaultRoot = getDefaultWorkspaceRoot();
  const cliArg = findCliTargetFromArgs(process.argv);
  if (cliArg) {
    const resolvedCli = path.resolve(cliArg);
    if (fs.existsSync(resolvedCli)) {
      const cliDir = fs.statSync(resolvedCli).isDirectory() ? resolvedCli : path.dirname(resolvedCli);
      return { workspacePath: cliDir, hasWorkspace: true };
    }
  }

  if (isPackagedRuntime()) {
    try {
      const stateFile = getWorkspaceStateFile();
      if (fs.existsSync(stateFile)) {
        const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
        const saved = parsed?.lastWorkspacePath;
        const sameBinaryInstall = parsed?.exeStamp && parsed.exeStamp === getCurrentExeStamp();
        if (
          sameBinaryInstall &&
          saved &&
          fs.existsSync(saved) &&
          path.resolve(saved) !== path.resolve(defaultRoot)
        ) {
          return { workspacePath: saved, hasWorkspace: true };
        }
      }
    } catch {
      // Fall back to fresh welcome workspace
    }
  }

  return { workspacePath: defaultRoot, hasWorkspace: false };
}

const initialWorkspaceState = resolveInitialWorkspaceState();
let currentWorkspacePath = initialWorkspaceState.workspacePath;
let hasActiveWorkspace = initialWorkspaceState.hasWorkspace;

function resolvePlatformIOExecutable() {
  return ToolchainService.resolvePioExecutable() || (process.platform === 'win32' ? 'pio.exe' : 'pio');
}

function sendBuildLog(message) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('project:build-log', message);
  }
}

let activeUploadProc = null;

function preparePlatformIOProjectConf(projectDir, managedLibDir) {
  if (!projectDir || !fs.existsSync(projectDir)) return { tempIniPath: '' };
  const iniPath = path.join(projectDir, 'platformio.ini');
  if (!fs.existsSync(iniPath)) return { tempIniPath: '' };

  const projectLibRoot = path.join(projectDir, 'lib');
  if (managedLibDir && fs.existsSync(managedLibDir)) {
    try {
      const managedIndex = LibraryService._indexLibraryFoldersForResolution(managedLibDir);
      const projIndex = LibraryService._indexLibraryFoldersForResolution(projectLibRoot);

      // Copy any managed libraries matching lib_deps entries into project lib/
      const rawIni = fs.readFileSync(iniPath, 'utf8');
      const depLines = [];
      let inDeps = false;
      for (const line of rawIni.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (LibraryService._isLibDepsHeaderLine(line) && !/^[ \t]/.test(line)) {
          inDeps = true;
          const inlineVal = trimmed.slice(trimmed.indexOf('=') + 1).trim();
          if (inlineVal) depLines.push(...inlineVal.split(',').map((s) => s.trim()).filter(Boolean));
          continue;
        }
        if (inDeps) {
          if (trimmed.startsWith('[') || (line.length > 0 && !/^[ \t]/.test(line) && trimmed.includes('='))) {
            inDeps = false;
          } else if (trimmed && !trimmed.startsWith(';') && !trimmed.startsWith('#')) {
            depLines.push(trimmed);
          }
        }
      }
      for (const dep of depLines) {
        const cleanLeaf = dep.split('@')[0].trim().split('/').pop();
        const key = LibraryService._normalizeLibraryKey(cleanLeaf);
        if (!key || projIndex.byNormName.has(key)) continue;
        const match = managedIndex.byNormName.get(key);
        if (match) {
          fs.mkdirSync(projectLibRoot, { recursive: true });
          LibraryService._copyLocalLibraryToProject(match.folderPath, projectLibRoot, match.libName);
        }
      }

      // Also copy any managed libraries directly #included in src/ or include/
      for (const scanRoot of [path.join(projectDir, 'src'), path.join(projectDir, 'include')]) {
        if (!fs.existsSync(scanRoot)) continue;
        const stack = [scanRoot];
        while (stack.length > 0) {
          const dir = stack.pop();
          for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
              stack.push(full);
            } else if (/\.(cpp|c|h|hpp|ino)$/i.test(entry.name)) {
              const code = fs.readFileSync(full, 'utf8');
              for (const m of code.matchAll(/^[ \t]*#include[ \t]+[<"]([^>"]+)[>"]/gm)) {
                const hdr = m[1].trim().toLowerCase();
                const updatedProjIndex = LibraryService._indexLibraryFoldersForResolution(projectLibRoot);
                if (updatedProjIndex.byHeader.has(hdr)) continue;
                const managedMatch =
                  managedIndex.byHeader.get(hdr) ||
                  managedIndex.byHeader.get(path.basename(hdr));
                if (managedMatch) {
                  fs.mkdirSync(projectLibRoot, { recursive: true });
                  LibraryService._copyLocalLibraryToProject(managedMatch.folderPath, projectLibRoot, managedMatch.libName);
                }
              }
            }
          }
        }
      }
    } catch {}
  }

  // Strip lib_deps entries already satisfied in project lib/ on a temp conf so
  // PlatformIO builds offline/cleanly without hitting UnknownPackageError.
  try {
    const projIndex = LibraryService._indexLibraryFoldersForResolution(projectLibRoot);
    if (projIndex.byNormName.size === 0) return { tempIniPath: '' };
    const isSatisfiedInProject = (spec) => {
      const cleanLeaf = String(spec || '').split('@')[0].trim().split('/').pop();
      const key = LibraryService._normalizeLibraryKey(cleanLeaf);
      return Boolean(key && projIndex.byNormName.has(key));
    };

    const rawIni = fs.readFileSync(iniPath, 'utf8');
    const lines = rawIni.split(/\r?\n/);
    const filtered = [];
    let inLibDeps = false;
    let removedAny = false;
    for (const line of lines) {
      const trimmed = line.trim();
      if (LibraryService._isLibDepsHeaderLine(line) && !/^[ \t]/.test(line)) {
        inLibDeps = true;
        const inlineVal = trimmed.slice(trimmed.indexOf('=') + 1).trim();
        if (inlineVal) {
          const parts = inlineVal.split(',').map((s) => s.trim()).filter(Boolean);
          const kept = parts.filter((s) => !isSatisfiedInProject(s));
          if (kept.length !== parts.length) removedAny = true;
          filtered.push(kept.length > 0 ? `lib_deps = ${kept.join(', ')}` : 'lib_deps =');
        } else {
          filtered.push(line);
        }
        continue;
      }
      if (inLibDeps) {
        if (trimmed.startsWith('[') || (line.length > 0 && !/^[ \t]/.test(line) && trimmed.includes('='))) {
          inLibDeps = false;
          filtered.push(line);
        } else if (trimmed && !trimmed.startsWith(';') && !trimmed.startsWith('#')) {
          if (isSatisfiedInProject(trimmed)) removedAny = true;
          else filtered.push(line);
        } else {
          filtered.push(line);
        }
        continue;
      }
      filtered.push(line);
    }
    if (!removedAny) return { tempIniPath: '' };
    const turboTmpDir = path.join(projectDir, '.pio', 'turbo');
    fs.mkdirSync(turboTmpDir, { recursive: true });
    const tempIniPath = path.join(turboTmpDir, `_pio_conf_${Date.now()}.ini`);
    fs.writeFileSync(tempIniPath, filtered.join('\n'), 'utf8');
    return { tempIniPath };
  } catch {
    return { tempIniPath: '' };
  }
}

function runPlatformIO(args, { onComplete, onProgress, inactivityTimeoutMs = 0, trackUpload = false } = {}) {
  const pioExe = resolvePlatformIOExecutable();
  const hasExplicitConf = args.includes('-c') || args.includes('--project-conf');
  const { tempIniPath } = hasExplicitConf
    ? { tempIniPath: '' }
    : preparePlatformIOProjectConf(currentWorkspacePath, getManagedLibraryDir());
  const finalArgs = tempIniPath ? [...args, '--project-conf', tempIniPath] : args;

  return new Promise((resolve, reject) => {
    let output = '';
    let stalledOut = false;
    const proc = spawn(pioExe, finalArgs, {
      cwd: currentWorkspacePath,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: ToolchainService.buildPioChildEnv(),
    });
    if (trackUpload) activeUploadProc = proc;

    const cleanupTempIni = () => {
      if (tempIniPath) {
        try { fs.rmSync(tempIniPath, { force: true }); } catch {}
      }
    };

    let watchdog = null;
    const resetWatchdog = () => {
      if (watchdog) clearTimeout(watchdog);
      if (inactivityTimeoutMs > 0) {
        watchdog = setTimeout(() => {
          stalledOut = true;
          TurboEngine._killProcessTree(proc);
        }, inactivityTimeoutMs);
      }
    };
    resetWatchdog();

    let sawMainFirmware = false;
    let lastPct = 10;
    const handleStream = (data) => {
      resetWatchdog();
      const raw = data.toString().replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
      output += raw;
      sendBuildLog(raw);
      if (onProgress) {
        for (const line of raw.split(/[\r\n]+/)) {
          const t = line.trim();
          if (!t) continue;
          if (/Writing '.*firmware\.bin'/i.test(t)) {
            sawMainFirmware = true;
            lastPct = Math.max(lastPct, 30);
            onProgress(lastPct, 'Flashing firmware...');
          } else if (sawMainFirmware) {
            const m = t.match(/Writing at .*?(\d+(?:\.\d+)?)%/i);
            if (m) {
              const p = Math.min(96, Math.round(30 + (parseFloat(m[1]) / 100) * 66));
              if (p > lastPct) {
                lastPct = p;
                onProgress(p, `Flashing firmware (${Math.round(parseFloat(m[1]))}%)...`);
              }
            }
          } else if (/Connecting/i.test(t) && lastPct < 15) {
            lastPct = 15;
            onProgress(15, 'Connecting to board...');
          }
        }
      }
    };

    proc.stdout.on('data', handleStream);
    proc.stderr.on('data', handleStream);
    proc.on('error', (error) => {
      cleanupTempIni();
      if (watchdog) clearTimeout(watchdog);
      if (trackUpload && activeUploadProc === proc) activeUploadProc = null;
      reject(new Error(`${error.message}${output ? `\n${output}` : ''}`));
    });
    proc.on('close', (code) => {
      cleanupTempIni();
      if (watchdog) clearTimeout(watchdog);
      if (trackUpload && activeUploadProc === proc) activeUploadProc = null;
      if (stalledOut) {
        reject(new Error('Upload stalled with no output from flasher. Check the USB cable or hold the BOOT button and try again.'));
        return;
      }
      if (code !== 0) {
        const details = output.trim();
        reject(new Error(details || `PlatformIO exited with code ${code}`));
        return;
      }
      if (onComplete) onComplete(output);
      resolve({ success: true, output });
    });
  });
}

function parsePlatformIOMetrics(output) {
  if (!output) return {};
  const ramMatch = output.match(/RAM:\s*\[[^\]]*\]\s*[\d.]+%\s*\(used\s+(\d+)\s+bytes\s+from\s+(\d+)\s+bytes\)/i);
  const flashMatch = output.match(/Flash:\s*\[[^\]]*\]\s*[\d.]+%\s*\(used\s+(\d+)\s+bytes\s+from\s+(\d+)\s+bytes\)/i);
  const timeMatch = output.match(/Took\s+([\d.]+)\s+seconds/i);
  return {
    ...(timeMatch ? { totalTimeSeconds: Number(timeMatch[1]) } : {}),
    ...(ramMatch ? { ramUsageBytes: parseInt(ramMatch[1], 10), ramMaxBytes: parseInt(ramMatch[2], 10) } : {}),
    ...(flashMatch ? { flashUsageBytes: parseInt(flashMatch[1], 10), flashMaxBytes: parseInt(flashMatch[2], 10) } : {}),
  };
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

function resolveCliTarget(targetArg) {
  if (!targetArg) return null;
  const resolved = path.resolve(targetArg);
  if (!fs.existsSync(resolved)) return null;
  return {
    path: resolved,
    isDirectory: fs.statSync(resolved).isDirectory(),
  };
}

function openCliTarget(targetArg) {
  const target = resolveCliTarget(targetArg);
  if (!target) return;

  if (target.isDirectory) {
    currentWorkspacePath = target.path;
    hasActiveWorkspace = true;
    saveLastWorkspacePath(currentWorkspacePath);
  }

  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    mainWindow.webContents.send('cli:open-target', target);
  }
}

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (event, argv) => {
    const cliTarget = findCliTargetFromArgs(argv);
    if (cliTarget) {
      openCliTarget(cliTarget);
    } else if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function resolveWindowIcon() {
  if (process.platform === 'win32') {
    const winIcon = path.join(__dirname, '../build/icon.ico');
    if (fs.existsSync(winIcon)) return winIcon;
  }
  return path.join(__dirname, '../public/turbo-ide.svg');
}

function createWindow() {
  allowWindowClose = false;
  if (closeAckTimer) {
    clearTimeout(closeAckTimer);
    closeAckTimer = null;
  }
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1000,
    minHeight: 650,
    icon: resolveWindowIcon(),
    backgroundColor: '#000000',
    frame: false,
    autoHideMenuBar: true,
    show: false, // Show once ready-to-show (with a short fallback so dev startup never hangs invisibly)
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
  });
  mainWindow.webContents.setZoomFactor(UI_ZOOM_FACTOR);
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('context-menu', (_event, params) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const template = buildContextMenuTemplate(params);
    if (!template.length) return;
    Menu.buildFromTemplate(template).popup({ window: mainWindow });
  });

  const distPath = path.join(__dirname, '../dist/index.html');
  const devServerUrl = process.env.TURBO_DEV_URL || 'http://127.0.0.1:5173';
  const isDev = !isPackagedRuntime() && process.env.NODE_ENV === 'development';
  let devRetriesLeft = 6;
  let startupTargetHandled = false;

  const showMainWindow = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (!mainWindow.isVisible()) {
      mainWindow.show();
    }
    if (!startupTargetHandled) {
      startupTargetHandled = true;
      const startupTarget = findCliTargetFromArgs(process.argv);
      if (startupTarget) {
        setTimeout(() => openCliTarget(startupTarget), 250);
      }
    }
  };

  // Ensure the window always appears promptly even if Vite dev server takes a few seconds to warm up.
  const showFallbackTimer = setTimeout(showMainWindow, isDev ? 1200 : 1800);

  const loadDistFallback = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (fs.existsSync(distPath)) {
      mainWindow.loadFile(distPath).catch(() => {});
    }
  };

  // Automatically check if Vite HMR Dev Server is running in non-packaged prototype mode
  const loadDevOrDist = () => {
    if (isPackagedRuntime() && fs.existsSync(distPath)) {
      mainWindow.loadFile(distPath);
      return;
    }
    let settled = false;
    const finish = (useDev) => {
      if (settled || !mainWindow || mainWindow.isDestroyed()) return;
      settled = true;
      if (useDev) {
        mainWindow.loadURL(devServerUrl).catch(() => loadDistFallback());
      } else if (fs.existsSync(distPath)) {
        mainWindow.loadFile(distPath);
      } else {
        mainWindow.loadURL(devServerUrl).catch(() => {});
      }
    };

    const req = http.get(devServerUrl, (res) => {
      res.resume();
      finish(res.statusCode === 200);
    });
    req.on('error', () => finish(false));
    req.setTimeout(800, () => {
      req.destroy();
      finish(false);
    });
  };

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, _errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3 || !mainWindow || mainWindow.isDestroyed()) return;
    if (isDev && validatedURL.startsWith(devServerUrl) && devRetriesLeft > 0) {
      devRetriesLeft -= 1;
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.loadURL(devServerUrl).catch(() => loadDistFallback());
        }
      }, 500);
      return;
    }
    if (!validatedURL.startsWith('file://') && fs.existsSync(distPath)) {
      loadDistFallback();
    }
  });

  if (isDev) {
    mainWindow.loadURL(devServerUrl).catch(() => loadDistFallback());
  } else {
    loadDevOrDist();
  }

  mainWindow.once('ready-to-show', () => {
    clearTimeout(showFallbackTimer);
    showMainWindow();
  });

  mainWindow.on('unresponsive', () => {
    console.warn('[Turbo IDE] Renderer window became unresponsive');
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('[Turbo IDE] Renderer process exited:', details);
    allowWindowClose = true;
  });

  mainWindow.on('close', (event) => {
    if (allowWindowClose) return;
    if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) return;
    if (mainWindow.webContents.isLoading()) return;

    event.preventDefault();
    if (closeAckTimer) {
      clearTimeout(closeAckTimer);
      closeAckTimer = null;
    }
    closeAckTimer = setTimeout(() => {
      closeAckTimer = null;
      allowWindowClose = true;
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.close();
      }
    }, 1500);

    mainWindow.webContents.send('window:close-requested');
  });

  mainWindow.on('closed', () => {
    clearTimeout(showFallbackTimer);
    if (closeAckTimer) {
      clearTimeout(closeAckTimer);
      closeAckTimer = null;
    }
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  if (!gotSingleInstanceLock) return;
  getManagedLibraryDir();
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

ipcMain.on('window:resize', (event, { widthDelta = 0, heightDelta = 0 } = {}) => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  const [width, height] = mainWindow.getSize();
  mainWindow.setSize(
    Math.max(1000, Math.min(1920, width + Number(widthDelta))),
    Math.max(650, Math.min(1200, height + Number(heightDelta))),
    true
  );
});

ipcMain.on('window:reset-size', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  mainWindow.setSize(1280, 800, true);
  mainWindow.center();
});

ipcMain.on('window:close', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.close();
  }
});

ipcMain.on('window:close-ack', () => {
  if (closeAckTimer) {
    clearTimeout(closeAckTimer);
    closeAckTimer = null;
  }
});

ipcMain.on('window:confirm-close', () => {
  if (closeAckTimer) {
    clearTimeout(closeAckTimer);
    closeAckTimer = null;
  }
  allowWindowClose = true;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.close();
  }
});

// Helper: Directory Tree Walker for Workspace Explorer
const LAZY_DIRECTORIES = new Set([
  'node_modules',
  'dist',
  'release',
  '.git',
  '.pio',
  '.backup_firmware',
  '.backup_arduino',
]);

function sortDirectoryEntries(entries) {
  return [...entries].sort((a, b) => {
    if (a.isDirectory() && !b.isDirectory()) return -1;
    if (!a.isDirectory() && b.isDirectory()) return 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
  });
}

function directoryHasEntries(dirPath) {
  let dir = null;
  try {
    dir = fs.opendirSync(dirPath);
    return dir.readSync() !== null;
  } catch {
    return false;
  } finally {
    if (dir) {
      try {
        dir.closeSync();
      } catch {}
    }
  }
}

function readDirectoryTree(dirPath, rootDir = dirPath, depth = 0, { maxDepth = 3 } = {}) {
  if (!fs.existsSync(dirPath)) return [];
  let entries;
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return [];
  }

  const sorted = sortDirectoryEntries(entries);
  const result = [];

  for (const entry of sorted) {
    const fullPath = path.join(dirPath, entry.name);
    const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');

    if (entry.isDirectory()) {
      const shouldDefer = LAZY_DIRECTORIES.has(entry.name) || depth >= maxDepth;
      const hasChildren = directoryHasEntries(fullPath);
      const children = shouldDefer
        ? []
        : readDirectoryTree(fullPath, rootDir, depth + 1, { maxDepth });
      result.push({
        name: entry.name,
        path: relPath,
        isDirectory: true,
        hasChildren,
        isLazy: shouldDefer && hasChildren,
        children,
      });
    } else {
      result.push({
        name: entry.name,
        path: relPath,
        isDirectory: false,
      });
    }
  }

  return result;
}

// PlatformIO & Workspace IPC Backend handlers
ipcMain.handle('project:open', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    title: 'Open PlatformIO / Arduino Project Folder',
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  currentWorkspacePath = result.filePaths[0];
  hasActiveWorkspace = true;
  saveLastWorkspacePath(currentWorkspacePath);
  return {
    success: true,
    path: currentWorkspacePath,
    name: path.basename(currentWorkspacePath),
  };
});

ipcMain.handle('project:openFile', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    title: 'Open File or Arduino Sketch',
    filters: [
      {
        name: 'All Supported (*.ino, *.cpp, *.h, *.ini, *.json)',
        extensions: ['ino', 'cpp', 'c', 'h', 'hpp', 'ini', 'json', 'md', 'txt'],
      },
      { name: 'Arduino Sketches (*.ino)', extensions: ['ino'] },
      { name: 'C/C++ Files (*.cpp, *.h)', extensions: ['cpp', 'c', 'h', 'hpp'] },
      { name: 'All Files (*.*)', extensions: ['*'] },
    ],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const filePath = result.filePaths[0];
  const isIno = filePath.endsWith('.ino');
  const content = fs.readFileSync(filePath, 'utf8');
  return {
    success: true,
    path: filePath,
    name: path.basename(filePath),
    isIno,
    content,
    dir: path.dirname(filePath),
  };
});

ipcMain.handle('project:create', async (event, { name, board, framework, template = 'blank', location } = {}) => {
  try {
    const projName = (name || 'My_Embedded_Project').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    const targetDir = WorkspacePathUtils.resolveNewProjectDir({
      currentWorkspacePath,
      hasActiveWorkspace,
      projName,
      location,
    });

    const resolvedBoardKey = InoConverter.resolveBoardProfileKey(board);
    const profile = InoConverter.BOARD_PROFILES[resolvedBoardKey] || InoConverter.BOARD_PROFILES.esp32dev;

    fs.mkdirSync(path.join(targetDir, 'src'), { recursive: true });
    fs.mkdirSync(path.join(targetDir, 'include'), { recursive: true });
    fs.mkdirSync(path.join(targetDir, 'lib'), { recursive: true });

    const frameworkLower = String(framework || '').trim().toLowerCase();
    const isEspIdf = frameworkLower === 'esp-idf' || frameworkLower === 'espidf';
    const isBaremetal = frameworkLower === 'baremetal';

    const templateSources = isEspIdf
      ? {
          blink: `/**\n * ${projName} - ESP-IDF LED Blink\n * Target: ${profile.name}\n */\n#include <stdio.h>\n#include "freertos/FreeRTOS.h"\n#include "freertos/task.h"\n#include "driver/gpio.h"\n#include "project_config.h"\n\nextern "C" void app_main(void) {\n  printf("[ESP-IDF] ${projName} started\\n");\n  while (true) {\n    vTaskDelay(pdMS_TO_TICKS(500));\n  }\n}\n`,
          blank: `/**\n * ${projName} - ESP-IDF Firmware\n * Target: ${profile.name}\n */\n#include <stdio.h>\n#include "freertos/FreeRTOS.h"\n#include "freertos/task.h"\n#include "project_config.h"\n\nextern "C" void app_main(void) {\n  printf("[SYSTEM] ${projName} initialized successfully.\\n");\n  while (true) {\n    vTaskDelay(pdMS_TO_TICKS(1000));\n  }\n}\n`,
        }
      : {
          blink: `/**\n * ${projName} - LED Blink\n * Target: ${profile.name}\n */\n#include <Arduino.h>\n#include "project_config.h"\n\n#ifndef LED_BUILTIN\n#define LED_BUILTIN 2\n#endif\n\nvoid setup() {\n  Serial.begin(SERIAL_BAUD_RATE);\n  pinMode(LED_BUILTIN, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(LED_BUILTIN, HIGH);\n  delay(500);\n  digitalWrite(LED_BUILTIN, LOW);\n  delay(500);\n}\n`,
          serial: `/**\n * ${projName} - Serial Console\n * Target: ${profile.name}\n */\n#include <Arduino.h>\n#include "project_config.h"\n\nvoid setup() {\n  Serial.begin(SERIAL_BAUD_RATE);\n  while (!Serial && millis() < 3000) { delay(10); }\n  Serial.println("Serial console ready");\n}\n\nvoid loop() {\n  if (Serial.available()) {\n    const String command = Serial.readStringUntil('\\n');\n    Serial.printf("RX: %s\\n", command.c_str());\n  }\n}\n`,
          rtos: `/**\n * ${projName} - Dual-Core RTOS Template\n * Target: ${profile.name}\n */\n#include <Arduino.h>\n#include "project_config.h"\n\n#if defined(ARDUINO_ARCH_ESP32)\nTaskHandle_t core0Task;\nTaskHandle_t core1Task;\n\nvoid core0Loop(void *parameter) {\n  for (;;) {\n    Serial.println("[CORE 0] heartbeat");\n    vTaskDelay(pdMS_TO_TICKS(1000));\n  }\n}\n\nvoid core1Loop(void *parameter) {\n  for (;;) {\n    vTaskDelay(pdMS_TO_TICKS(1500));\n  }\n}\n#endif\n\nvoid setup() {\n  Serial.begin(SERIAL_BAUD_RATE);\n#if defined(ARDUINO_ARCH_ESP32)\n  xTaskCreatePinnedToCore(core0Loop, "core0", 4096, nullptr, 1, &core0Task, 0);\n  xTaskCreatePinnedToCore(core1Loop, "core1", 4096, nullptr, 1, &core1Task, 1);\n#endif\n}\n\nvoid loop() {\n  delay(1000);\n}\n`,
          sensor: `/**\n * ${projName} - Sensor Telemetry\n * Target: ${profile.name}\n */\n#include <Arduino.h>\n#include "project_config.h"\n\nvoid setup() {\n  Serial.begin(SERIAL_BAUD_RATE);\n}\n\nvoid loop() {\n  const float sensorValue = analogRead(A0) * (5.0f / 1023.0f);\n  Serial.printf("sensor_v=%.3f\\n", sensorValue);\n  delay(500);\n}\n`,
          wifi: `/**\n * ${projName} - Wi-Fi / HTTP Template\n * Target: ${profile.name}\n */\n#include <Arduino.h>\n#include "project_config.h"\n\n#if defined(ARDUINO_ARCH_ESP32)\n#include <WiFi.h>\n#endif\n\nvoid setup() {\n  Serial.begin(SERIAL_BAUD_RATE);\n#if defined(ARDUINO_ARCH_ESP32)\n  Serial.println("Configure Wi-Fi credentials and call WiFi.begin(...).");\n#endif\n}\n\nvoid loop() {\n  delay(1000);\n}\n`,
          blank: `/**\n * ${projName} - Embedded Firmware\n * Target: ${profile.name}\n */\n#include <Arduino.h>\n#include "project_config.h"\n\nvoid setup() {\n  Serial.begin(SERIAL_BAUD_RATE);\n  delay(1000);\n  Serial.println("[SYSTEM] ${projName} initialized successfully.");\n}\n\nvoid loop() {\n  delay(1000);\n}\n`,
        };
    const mainCpp = isBaremetal
      ? `/**\n * ${projName} - Bare-metal Firmware\n * Target: ${profile.name}\n */\n#include <stdint.h>\n#include "project_config.h"\n\nint main(void) {\n  for (;;) {\n  }\n  return 0;\n}\n`
      : templateSources[template] || templateSources.blank;
    fs.writeFileSync(path.join(targetDir, 'src', 'main.cpp'), mainCpp, 'utf8');

    const configH = `/**\n * Configuration Header\n */\n#ifndef PROJECT_CONFIG_H\n#define PROJECT_CONFIG_H\n\n#define TURBO_IDE_FIRMWARE 1\n#define SERIAL_BAUD_RATE ${profile.monitorSpeed}\n\n#endif // PROJECT_CONFIG_H\n`;
    fs.writeFileSync(path.join(targetDir, 'include', 'project_config.h'), configH, 'utf8');

    const wroteManifest = BoardManifests.ensureProjectBoardManifest(targetDir, profile.board);
    const frameworkOverride = isEspIdf ? 'espidf' : '';
    const iniLines = [
      '[platformio]',
      `default_envs = ${profile.board}`,
      'src_dir = src',
      'include_dir = include',
      ...(wroteManifest ? ['boards_dir = boards'] : []),
      '',
      ...BoardManifests.buildEnvConfigLines(profile, { frameworkOverride }),
      '',
    ];
    if (isBaremetal) {
      const idx = iniLines.findIndex((l) => /^framework\s*=/.test(l));
      if (idx !== -1) iniLines.splice(idx, 1);
    }
    const ini = iniLines.join('\n');
    fs.writeFileSync(path.join(targetDir, 'platformio.ini'), ini, 'utf8');

    currentWorkspacePath = targetDir;
    hasActiveWorkspace = true;
    saveLastWorkspacePath(currentWorkspacePath);
    return {
      success: true,
      path: targetDir,
      name: projName,
      board: profile.name,
      platform: profile.platformShort || profile.platform,
      framework: frameworkOverride || profile.framework,
      environment: profile.board,
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// File System Workspace IPC Handlers
ipcMain.handle('fs:readTree', async (event, customPath) => {
  try {
    if (!customPath && !hasActiveWorkspace) {
      return { success: true, tree: [], rootPath: '', rootName: 'Welcome' };
    }
    const target = customPath && fs.existsSync(customPath) ? customPath : currentWorkspacePath;
    if (!fs.existsSync(target)) {
      return { success: false, error: 'Directory does not exist' };
    }
    const tree = readDirectoryTree(target, target);
    return { success: true, tree, rootPath: target, rootName: path.basename(target) };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('fs:readDirectory', async (event, dirPath) => {
  try {
    const targetDir = resolveWorkspaceEntry(dirPath);
    if (!fs.existsSync(targetDir)) {
      return { success: false, error: 'Directory does not exist' };
    }
    const children = readDirectoryTree(targetDir, currentWorkspacePath, 0, { maxDepth: 1 });
    return { success: true, children };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('fs:readFile', async (event, relativeOrAbsPath) => {
  try {
    const fullPath = WorkspacePathUtils.resolveFileOperationPath(currentWorkspacePath, relativeOrAbsPath);
    if (!fs.existsSync(fullPath)) {
      return { success: false, error: 'File does not exist: ' + relativeOrAbsPath };
    }
    const content = fs.readFileSync(fullPath, 'utf8');
    return { success: true, content, path: relativeOrAbsPath };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('fs:writeFile', async (event, { path: filePath, content }) => {
  try {
    const fullPath = WorkspacePathUtils.resolveFileOperationPath(currentWorkspacePath, filePath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, content, 'utf8');
    return { success: true, path: filePath };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('fs:createFile', async (event, { path: filePath, initialContent = '' }) => {
  try {
    if (!hasActiveWorkspace) {
      return { success: false, error: 'Open or create a project folder first.' };
    }
    const fullPath = resolveWorkspaceEntry(filePath);
    if (fs.existsSync(fullPath)) {
      return { success: false, error: 'File already exists: ' + filePath };
    }
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, initialContent, 'utf8');
    return { success: true, path: path.relative(currentWorkspacePath, fullPath).replace(/\\/g, '/') };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

function resolveWorkspaceEntry(entryPath) {
  return WorkspacePathUtils.resolveWorkspaceEntry(currentWorkspacePath, entryPath);
}

ipcMain.handle('fs:createDirectory', async (event, dirPath) => {
  try {
    if (!hasActiveWorkspace) {
      return { success: false, error: 'Open or create a project folder first.' };
    }
    const fullPath = resolveWorkspaceEntry(dirPath);
    if (fs.existsSync(fullPath)) return { success: false, error: 'Folder already exists' };
    fs.mkdirSync(fullPath, { recursive: true });
    return { success: true, path: path.relative(currentWorkspacePath, fullPath).replace(/\\/g, '/') };
  } catch (err) { return { success: false, error: err.message }; }
});

ipcMain.handle('fs:rename', async (event, { from, to }) => {
  try {
    const source = resolveWorkspaceEntry(from);
    const target = resolveWorkspaceEntry(to);
    if (!fs.existsSync(source)) return { success: false, error: 'Source does not exist' };
    if (fs.existsSync(target)) return { success: false, error: 'A file or folder with that name already exists' };
    fs.renameSync(source, target);
    return { success: true, path: to };
  } catch (err) { return { success: false, error: err.message }; }
});

ipcMain.handle('fs:delete', async (event, entryPath) => {
  try {
    const fullPath = resolveWorkspaceEntry(entryPath);
    if (!fs.existsSync(fullPath)) return { success: false, error: 'Entry does not exist' };
    if (fullPath === path.resolve(currentWorkspacePath)) return { success: false, error: 'Cannot delete the active workspace' };
    fs.rmSync(fullPath, { recursive: true, force: true });
    return { success: true };
  } catch (err) { return { success: false, error: err.message }; }
});

ipcMain.handle('fs:reveal', async (event, entryPath) => {
  try {
    const fullPath = resolveWorkspaceEntry(entryPath);
    shell.showItemInFolder(fullPath);
    return { success: true };
  } catch (err) { return { success: false, error: err.message }; }
});

ipcMain.handle('project:getCurrentPath', async () => {
  return currentWorkspacePath;
});

ipcMain.handle('project:getBoardConfig', async (event, options = {}) => {
  const requestedPath = typeof options?.path === 'string' ? options.path : '';
  const targetDir =
    requestedPath && fs.existsSync(requestedPath) ? requestedPath : currentWorkspacePath;
  return BoardConfigService.parseProjectBoardConfig(targetDir, options?.env);
});

ipcMain.handle('project:getWorkspaceInfo', async () => {
  return {
    hasWorkspace: hasActiveWorkspace,
    path: hasActiveWorkspace ? currentWorkspacePath : '',
    name: hasActiveWorkspace ? path.basename(currentWorkspacePath) : 'Welcome',
    defaultBasePath: getDefaultWorkspaceRoot(),
  };
});

ipcMain.handle('project:closeWorkspace', async () => {
  hasActiveWorkspace = false;
  currentWorkspacePath = getDefaultWorkspaceRoot();
  clearLastWorkspacePath();
  return { success: true };
});

ipcMain.handle('project:setPath', async (event, dirPath) => {
  if (dirPath && fs.existsSync(dirPath)) {
    currentWorkspacePath = dirPath;
    hasActiveWorkspace = true;
    saveLastWorkspacePath(currentWorkspacePath);
    return { success: true, path: currentWorkspacePath };
  }
  return { success: false, error: 'Path does not exist' };
});

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function resolveWorkspaceEnvironment(explicitEnv) {
  const trimmed = String(explicitEnv || '').trim();
  const iniPath = path.join(currentWorkspacePath, 'platformio.ini');
  let ini = '';
  try {
    if (fs.existsSync(iniPath)) {
      ini = fs.readFileSync(iniPath, 'utf8');
    }
  } catch {
    ini = '';
  }

  if (trimmed) {
    const mappedBoard = InoConverter.BOARD_PROFILES[trimmed]?.board;
    if (mappedBoard && mappedBoard !== trimmed && ini) {
      const hasRaw = new RegExp(`^\\s*\\[env:${escapeRegExp(trimmed)}\\]`, 'm').test(ini);
      const hasMapped = new RegExp(`^\\s*\\[env:${escapeRegExp(mappedBoard)}\\]`, 'm').test(ini);
      if (!hasRaw && hasMapped) return mappedBoard;
    }
    return trimmed;
  }

  if (ini) {
    const defaultMatch = ini.match(/^\s*default_envs\s*=\s*([^\r\n,]+)/m);
    if (defaultMatch?.[1]?.trim()) return defaultMatch[1].trim();
    const envMatch = ini.match(/^\s*\[env:([^\]]+)\]/m);
    if (envMatch?.[1]?.trim()) return envMatch[1].trim();
  }
  return 'esp32dev';
}

ipcMain.handle('project:setBoard', async (event, boardConfig) => {
  try {
    const targetEnv = boardConfig?.environment || resolveWorkspaceEnvironment();
    if (!targetEnv) {
      return { success: false, error: 'A target environment is required' };
    }

    const resolvedBoardKey = InoConverter.resolveBoardProfileKey(targetEnv);
    const profile =
      InoConverter.BOARD_PROFILES[resolvedBoardKey] ||
      InoConverter.BOARD_PROFILES[targetEnv] ||
      Object.values(InoConverter.BOARD_PROFILES).find((p) => p.board === targetEnv);
    if (!profile) {
      return { success: false, error: `Unknown board environment: ${targetEnv}` };
    }

    const iniPath = path.join(currentWorkspacePath, 'platformio.ini');
    if (!fs.existsSync(iniPath)) {
      return { success: false, error: 'No platformio.ini found in the active project' };
    }

    const wroteManifest = BoardManifests.ensureProjectBoardManifest(currentWorkspacePath, profile.board);
    let ini = fs.readFileSync(iniPath, 'utf8');
    if (/^\[platformio\]/m.test(ini)) {
      ini = ini.replace(
        /^default_envs\s*=.*$/m,
        `default_envs = ${profile.board}`
      );
      if (wroteManifest && !/^\s*boards_dir\s*=/m.test(ini)) {
        ini = ini.replace(/^(\[platformio\][^\r\n]*)/m, '$1\nboards_dir = boards');
      }
    }

    const isEsp32Profile =
      profile.platform === 'espressif32' ||
      profile.platformShort === 'espressif32' ||
      String(profile.platform || '').toLowerCase().includes('espressif32');
    const envHeader = `[env:${profile.board}]`;
    const envSectionRegex = new RegExp(`(\\[env:${escapeRegExp(profile.board)}\\][\\s\\S]*?(?=\\r?\\n\\[|$))`);
    const existingMatch = ini.match(envSectionRegex);
    const applyBoardToolsOptions = (sectionText) => {
      let section = sectionText;
      const upsertKey = (key, value) => {
        const lineRe = new RegExp(`^\\s*${escapeRegExp(key)}\\s*=.*$`, 'm');
        if (lineRe.test(section)) {
          section = section.replace(lineRe, `${key} = ${value}`);
        } else {
          section = `${section.trimEnd()}\n${key} = ${value}`;
        }
      };
      const removeKey = (key) => {
        section = section.replace(new RegExp(`^\\s*${escapeRegExp(key)}\\s*=.*(?:\\r?\\n)?`, 'gm'), '');
      };

      upsertKey('platform', profile.platform);
      upsertKey('board', profile.board);
      upsertKey('framework', profile.framework);
      upsertKey('upload_speed', Number(boardConfig.uploadSpeed) || profile.uploadSpeed);
      upsertKey('monitor_speed', profile.monitorSpeed);
      if (profile.mcu) upsertKey('board_build.mcu', profile.mcu);
      if (profile.variant) upsertKey('board_build.variant', profile.variant);
      if (boardConfig.uploadProtocol) {
        upsertKey('upload_protocol', boardConfig.uploadProtocol);
      }

      if (isEsp32Profile) {
        const cpuMap = {
          '400MHz (ESP32-P4)': '400000000L',
          '360MHz (ESP32-P4)': '360000000L',
          '240MHz (WiFi/BT)': '240000000L',
          '160MHz (WiFi/BT)': '160000000L',
          '80MHz (WiFi/BT)': '80000000L',
          '40MHz': '40000000L',
          '20MHz': '20000000L',
          '10MHz': '10000000L',
        };
        if (boardConfig.cpuFreq && cpuMap[boardConfig.cpuFreq]) {
          upsertKey('board_build.f_cpu', cpuMap[boardConfig.cpuFreq]);
        }

        const fFlashMap = { '80MHz': '80000000L', '40MHz': '40000000L' };
        if (boardConfig.flashFreq && fFlashMap[boardConfig.flashFreq]) {
          upsertKey('board_build.f_flash', fFlashMap[boardConfig.flashFreq]);
        }

        if (boardConfig.flashMode) {
          upsertKey('board_build.flash_mode', String(boardConfig.flashMode).toLowerCase());
        }

        const flashSizeMatch = String(boardConfig.flashSize || '').match(/^(\d+MB)/i);
        if (flashSizeMatch) {
          upsertKey('board_upload.flash_size', flashSizeMatch[1].toUpperCase());
        }

        const partScheme = String(boardConfig.partitionScheme || '');
        if (partScheme.includes('Minimal SPIFFS')) upsertKey('board_build.partitions', 'min_spiffs.csv');
        else if (partScheme.includes('No OTA')) upsertKey('board_build.partitions', 'no_ota.csv');
        else if (partScheme.includes('Huge APP')) upsertKey('board_build.partitions', 'huge_app.csv');
        else if (partScheme.includes('8MB')) upsertKey('board_build.partitions', 'default_8MB.csv');
        else if (partScheme.includes('16MB')) upsertKey('board_build.partitions', 'default_16MB.csv');
        else if (partScheme.includes('32MB')) upsertKey('board_build.partitions', 'default_32MB.csv');
        else if (partScheme.includes('Default 4MB')) upsertKey('board_build.partitions', 'default.csv');

        if (boardConfig.psram === 'OPI PSRAM') {
          upsertKey('board_build.arduino.memory_type', 'qio_opi');
          removeKey('build_unflags');
        } else if (boardConfig.psram === 'Enabled') {
          upsertKey('board_build.arduino.memory_type', 'qio_qspi');
          removeKey('build_unflags');
        } else if (boardConfig.psram === 'Disabled') {
          if (profile.memoryType) {
            removeKey('board_build.arduino.memory_type');
          }
          if (profile.extraBuildFlags?.includes('-DBOARD_HAS_PSRAM')) {
            upsertKey('build_unflags', '-DBOARD_HAS_PSRAM');
          }
        }

        const jtagMap = {
          'Built-in USB JTAG': 'esp-builtin',
          'ESP-Prog': 'esp-prog',
          'FT2232H': 'ft2232h',
          'J-Link': 'jlink',
        };
        if (boardConfig.jtagAdapter && jtagMap[boardConfig.jtagAdapter]) {
          upsertKey('debug_tool', jtagMap[boardConfig.jtagAdapter]);
        } else if (boardConfig.jtagAdapter === 'Disabled') {
          removeKey('debug_tool');
        }
      }

      if (boardConfig.optimizeForDebugging === true) {
        upsertKey('build_type', 'debug');
      } else if (boardConfig.optimizeForDebugging === false) {
        removeKey('build_type');
      }

      const debugFlagPattern = /^\s*(?:-Og|-g3)\s*$/;
      if (boardConfig.optimizeForDebugging === true || boardConfig.optimizeForDebugging === false) {
        const flagsBlockRe = /^(\s*build_flags\s*=[^\r\n]*(?:\r?\n[ \t]+[^\r\n]*)*)/m;
        const optFlags = boardConfig.optimizeForDebugging ? ['-Og', '-g3'] : [];
        if (flagsBlockRe.test(section)) {
          section = section.replace(flagsBlockRe, (block) => {
            const lines = block.split(/\r?\n/);
            const header = lines[0];
            const kept = lines.slice(1).filter((line) => !debugFlagPattern.test(line));
            const combined = [...kept, ...optFlags.map((flag) => `    ${flag}`)];
            return combined.length > 0 ? `${header}\n${combined.join('\n')}` : header;
          });
        } else if (optFlags.length > 0) {
          section = `${section.trimEnd()}\nbuild_flags =\n${optFlags.map((flag) => `    ${flag}`).join('\n')}`;
        }
      }

      if (isEsp32Profile) {

        // Update managed ESP32 compile flags inside build_flags cleanly
        const debugLevelMap = { None: 0, Error: 1, Warn: 2, Info: 3, Debug: 4, Verbose: 5 };
        const managedFlags = [];
        if (boardConfig.coreDebugLevel && boardConfig.coreDebugLevel in debugLevelMap) {
          managedFlags.push(`-DCORE_DEBUG_LEVEL=${debugLevelMap[boardConfig.coreDebugLevel]}`);
        }
        if (boardConfig.arduinoRunsOn) {
          managedFlags.push(`-DARDUINO_RUNNING_CORE=${boardConfig.arduinoRunsOn === 'Core 0' ? 0 : 1}`);
        }
        if (boardConfig.eventsRunOn) {
          managedFlags.push(`-DARDUINO_EVENT_RUNNING_CORE=${boardConfig.eventsRunOn === 'Core 0' ? 0 : 1}`);
        }
        if (boardConfig.psram && boardConfig.psram !== 'Disabled') {
          managedFlags.push('-DBOARD_HAS_PSRAM');
        }
        if (boardConfig.zigbeeMode === 'Zigbee ED (End Device)') {
          managedFlags.push('-DZIGBEE_MODE_ED');
        } else if (boardConfig.zigbeeMode === 'Zigbee ZCZR (Coordinator/Router)') {
          managedFlags.push('-DZIGBEE_MODE_ZCZR');
        }

        if (managedFlags.length > 0 || boardConfig.psram === 'Disabled' || boardConfig.zigbeeMode === 'Disabled') {
          const flagsBlockRe = /^(\s*build_flags\s*=[^\r\n]*(?:\r?\n[ \t]+[^\r\n]*)*)/m;
          const managedFlagPattern = /^\s*-D(?:CORE_DEBUG_LEVEL|ARDUINO_RUNNING_CORE|ARDUINO_EVENT_RUNNING_CORE|BOARD_HAS_PSRAM|ZIGBEE_MODE_ED|ZIGBEE_MODE_ZCZR)(?:=[^\s]*)?\s*$/;
          if (flagsBlockRe.test(section)) {
            section = section.replace(flagsBlockRe, (block) => {
              const lines = block.split(/\r?\n/);
              const header = lines[0];
              const kept = lines.slice(1).filter((line) => !managedFlagPattern.test(line));
              const combined = [...kept, ...managedFlags.map((flag) => `    ${flag}`)];
              return combined.length > 0 ? `${header}\n${combined.join('\n')}` : header;
            });
          } else if (managedFlags.length > 0) {
            section = `${section.trimEnd()}\nbuild_flags =\n${managedFlags.map((flag) => `    ${flag}`).join('\n')}`;
          }
        }
      }
      return section;
    };

    if (existingMatch) {
      ini = ini.replace(envSectionRegex, applyBoardToolsOptions(existingMatch[1]));
    } else {
      const createdSection = BoardManifests.buildEnvConfigLines(profile).join('\n');
      ini = `${ini.trimEnd()}\n\n${applyBoardToolsOptions(createdSection)}\n`;
    }

    fs.writeFileSync(iniPath, ini, 'utf8');
    sendBuildLog(`[Turbo IDE] Configured PlatformIO environment: ${profile.board}`);
    return { success: true, environment: profile.board, platform: profile.platformShort || profile.platform };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('project:build', async (event, env) => {
  const startedAt = Date.now();
  const selectedEnv = resolveWorkspaceEnvironment(env);
  const sendProgress = (pct, stage) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('project:build-progress', { pct, stage });
    }
  };

  try {
    const toolchain = ToolchainService.getToolchainStatus({
      projectDir: hasActiveWorkspace ? currentWorkspacePath : '',
      environment: selectedEnv,
      checkPyserial: false,
    });
    const turboSupported = TurboEngine.isSupported(currentWorkspacePath, selectedEnv);
    const engine = turboSupported
      ? new TurboEngine(currentWorkspacePath, selectedEnv, {
          managedLibDir: getManagedLibraryDir(),
        })
      : null;
    const canBypassPioForTurbo =
      Boolean(engine) &&
      toolchain.compilerInstalled &&
      toolchain.frameworkInstalled &&
      engine.hasCachedMetadata();

    if ((!toolchain.ready || toolchain.frameworkInstalled === false) && !canBypassPioForTurbo) {
      const msg = !toolchain.pioInstalled
        ? 'Compiler toolchain (PlatformIO) is not installed on this system.'
        : `Board platform, framework, or compiler binaries for "${toolchain.targetPlatform}" are not installed yet.`;
      sendBuildLog(`[ERROR] ${msg}`);
      return {
        success: false,
        needsToolchainInstall: true,
        missingPlatform: toolchain.targetPlatform,
        toolchainStatus: toolchain,
        env: selectedEnv,
        error: msg,
      };
    }

    if (engine) {
      try {
        const turboResult = await engine.build({
          onLog: sendBuildLog,
          onProgress: sendProgress,
        });
        return { ...turboResult, env: selectedEnv, engine: 'turbo' };
      } catch (turboErr) {
        const msg = turboErr?.message || String(turboErr);
        const isUserCodeError = /:\d+:\d+:\s*(?:fatal )?error:|undefined reference to|multiple definition of/i.test(msg);
        if (isUserCodeError || !toolchain.pioInstalled) {
          throw turboErr;
        }
        if (/Prebuilt (?:AVR )?framework cache missing/i.test(msg)) {
          try {
            await engine.seedCoreCacheWithPio({
              onLog: sendBuildLog,
              onProgress: sendProgress,
            });
            const seededResult = await engine.build({
              onLog: sendBuildLog,
              onProgress: sendProgress,
            });
            return { ...seededResult, env: selectedEnv, engine: 'turbo' };
          } catch (seedErr) {
            const seedMsg = seedErr?.message || String(seedErr);
            sendBuildLog(`[TurboEngine] Falling back to PlatformIO (${seedMsg.split(/\r?\n/)[0]})...`);
          }
        } else {
          sendBuildLog(`[TurboEngine] Falling back to PlatformIO (${msg.split(/\r?\n/)[0]})...`);
        }
      }
    }

    sendBuildLog(`[Turbo IDE] Building PlatformIO environment: ${selectedEnv}`);
    sendProgress(10, 'Resolving PlatformIO toolchain...');
    const result = await runPlatformIO(['run', '-e', selectedEnv]);
    if (TurboEngine.isSupported(currentWorkspacePath, selectedEnv)) {
      new TurboEngine(currentWorkspacePath, selectedEnv).seedGlobalCacheFromBuild();
    }
    const metrics = parsePlatformIOMetrics(result.output);
    const elapsed = Number(((Date.now() - startedAt) / 1000).toFixed(2));
    sendProgress(100, 'Build Succeeded');
    return {
      success: true,
      env: selectedEnv,
      engine: 'platformio',
      totalTimeSeconds: metrics.totalTimeSeconds ?? elapsed,
      ramUsageBytes: metrics.ramUsageBytes,
      ramMaxBytes: metrics.ramMaxBytes,
      flashUsageBytes: metrics.flashUsageBytes,
      flashMaxBytes: metrics.flashMaxBytes,
    };
  } catch (err) {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('project:build-log', '[ERROR] ' + err.message);
    }
    return { success: false, error: err.message, env: selectedEnv };
  }
});

ipcMain.handle('project:upload', async (event, {
  env,
  port,
  uploadSpeed,
  flashMode,
  flashFreq,
  flashSize,
  eraseAllFlash,
  useProgrammer,
  programmer,
} = {}) => {
  const sendProgress = (pct, stage) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('project:build-progress', { pct, stage });
    }
  };

  try {
    if (activeUploadProc) {
      TurboEngine._killProcessTree(activeUploadProc);
      activeUploadProc = null;
      await new Promise((r) => setTimeout(r, 200));
    }

    let uploadPort = port || '';
    if (!uploadPort) {
      const detectedPorts = await SerialService.listPorts();
      const preferred = detectedPorts.find((p) => !SerialService.isBluetoothPort(p));
      if (preferred?.port) {
        uploadPort = preferred.port;
      }
    }

    // Disconnect active serial monitor cleanly and wait for COM handle release before flashing
    const wasConnected =
      SerialService.isActive() &&
      (!uploadPort || SerialService.getActivePort() === uploadPort);
    if (wasConnected) {
      const prevPort = SerialService.getActivePort();
      await SerialService.disconnectAsync();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('serial:status', { disconnected: true, port: prevPort || uploadPort });
      }
    }

    const selectedEnv = resolveWorkspaceEnvironment(env);
    if (!useProgrammer && TurboEngine.isSupported(currentWorkspacePath, selectedEnv)) {
      const engine = new TurboEngine(currentWorkspacePath, selectedEnv, {
        managedLibDir: getManagedLibraryDir(),
      });
      const firmwareName = engine.getFirmwareFileName();
      const turboBin = path.join(engine.turboDir, firmwareName);
      const pioBin = path.join(engine.buildDir, firmwareName);
      const turboIsFresh =
        fs.existsSync(turboBin) &&
        (!fs.existsSync(pioBin) || fs.statSync(turboBin).mtimeMs >= fs.statSync(pioBin).mtimeMs);

      if (turboIsFresh && engine.canFastFlash()) {
        try {
          await engine.upload({
            port: uploadPort,
            speed: uploadSpeed,
            flashMode,
            flashFreq,
            flashSize,
            eraseAllFlash: Boolean(eraseAllFlash),
            onLog: sendBuildLog,
            onProgress: sendProgress,
            onProcess: (p) => { activeUploadProc = p; },
          });
          sendProgress(100, 'Upload Complete');
          return { success: true, env: selectedEnv, port: uploadPort, engine: 'turbo' };
        } catch (turboUploadErr) {
          const msg = turboUploadErr?.message || String(turboUploadErr);
          const isPortAccessErr = /could not open port|access is denied|filenotfounderror/i.test(msg);
          if (isPortAccessErr) {
            throw turboUploadErr;
          }
          sendBuildLog(`[TurboEngine] Falling back to PlatformIO uploader (${msg.split(/\r?\n/)[0]})...`);
        }
      }
    }

    const toolchain = ToolchainService.getToolchainStatus({
      projectDir: hasActiveWorkspace ? currentWorkspacePath : '',
      environment: selectedEnv,
      checkPyserial: false,
    });
    if (!toolchain.ready || toolchain.frameworkInstalled === false) {
      const msg = !toolchain.pioInstalled
        ? 'Compiler toolchain (PlatformIO) is not installed on this system.'
        : `Board platform, framework, or compiler binaries for "${toolchain.targetPlatform}" are not installed yet.`;
      return {
        success: false,
        needsToolchainInstall: true,
        missingPlatform: toolchain.targetPlatform,
        toolchainStatus: toolchain,
        error: msg,
      };
    }

    if (eraseAllFlash) {
      sendProgress(8, `Erasing all flash memory${uploadPort ? ` on ${uploadPort}` : ''}...`);
      sendBuildLog('[Turbo IDE] Erase All Flash Before Upload enabled — erasing flash...');
      const eraseArgs = ['run', '-e', selectedEnv, '-t', 'erase'];
      if (uploadPort) eraseArgs.push('--upload-port', uploadPort);
      await runPlatformIO(eraseArgs, { onProgress: sendProgress, inactivityTimeoutMs: 45000 });
    }

    sendProgress(10, `${useProgrammer ? 'Programming via external programmer' : 'Uploading with PlatformIO'}${uploadPort ? ` (${uploadPort})` : ''}...`);
    sendBuildLog(`[Turbo IDE] ${useProgrammer ? 'Programming' : 'Uploading'} ${selectedEnv}${uploadPort ? ` to ${uploadPort}` : ''} with PlatformIO...`);
    const args = ['run', '-e', selectedEnv, '-t', useProgrammer ? 'program' : 'upload'];
    if (useProgrammer && programmer) {
      args.push('--upload-protocol', programmer);
    }
    if (uploadPort) args.push('--upload-port', uploadPort);
    await runPlatformIO(args, { onProgress: sendProgress, inactivityTimeoutMs: 45000, trackUpload: true });
    if (TurboEngine.isSupported(currentWorkspacePath, selectedEnv)) {
      new TurboEngine(currentWorkspacePath, selectedEnv).seedGlobalCacheFromBuild();
    }
    sendProgress(100, 'Upload Complete');
    sendBuildLog(`[Turbo IDE] Upload completed successfully${uploadPort ? ` on ${uploadPort}` : ''}.`);
    return { success: true, env: selectedEnv, port: uploadPort, engine: 'platformio' };
  } catch (err) {
    sendProgress(100, 'Upload Failed');
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('project:build-log', '[UPLOAD ERROR] ' + err.message);
    }
    return { success: false, error: err.message };
  }
});

ipcMain.handle('project:clean', async (event, { env, includeSharedCache } = {}) => {
  try {
    if (!hasActiveWorkspace || !currentWorkspacePath || !fs.existsSync(currentWorkspacePath)) {
      return { success: false, error: 'Open a project folder before clearing cache memory.' };
    }

    const selectedEnv = resolveWorkspaceEnvironment(env);
    sendBuildLog(`[Turbo IDE] Clearing cache memory for project "${path.basename(currentWorkspacePath)}" (${selectedEnv})...`);
    const engine = new TurboEngine(currentWorkspacePath, selectedEnv || 'esp32dev', {
      managedLibDir: getManagedLibraryDir(),
    });
    const turboResult = await engine.clean({ includeSharedCache: Boolean(includeSharedCache) });
    const mb = (turboResult.freedBytes / (1024 * 1024)).toFixed(2);
    sendBuildLog(`[Turbo IDE] Cleared ${mb} MB (${turboResult.freedBytes} bytes) of project cache memory.`);
    return { ...turboResult, env: selectedEnv };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('project:archiveSketch', async () => {
  try {
    if (!hasActiveWorkspace || !currentWorkspacePath || !fs.existsSync(currentWorkspacePath)) {
      return { success: false, error: 'Open or create a project folder before archiving.' };
    }
    const baseName = path.basename(currentWorkspacePath) || 'sketch';
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
    const saveResult = await dialog.showSaveDialog(mainWindow, {
      title: 'Archive Sketch Snapshot',
      defaultPath: path.join(path.dirname(currentWorkspacePath), `${baseName}-${stamp}.zip`),
      filters: [{ name: 'ZIP Archive (*.zip)', extensions: ['zip'] }],
    });
    if (saveResult.canceled || !saveResult.filePath) {
      return { canceled: true };
    }

    const entries = fs
      .readdirSync(currentWorkspacePath)
      .filter((name) => !['.pio', '.turbo-build', 'node_modules', '.git'].includes(name))
      .map((name) => path.join(currentWorkspacePath, name));
    if (entries.length === 0) {
      return { success: false, error: 'No source files found in workspace to archive.' };
    }

    if (fs.existsSync(saveResult.filePath)) {
      fs.rmSync(saveResult.filePath, { force: true });
    }
    const psPaths = entries.map((p) => `'${p.replace(/'/g, "''")}'`).join(', ');
    const dest = saveResult.filePath.replace(/'/g, "''");
    await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-Command', `Compress-Archive -Path ${psPaths} -DestinationPath '${dest}' -Force`],
      { windowsHide: true }
    );
    shell.showItemInFolder(saveResult.filePath);
    return { success: true, path: saveResult.filePath };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('serial:boardInfo', async (event, port) => {
  try {
    const ports = await SerialService.listPorts();
    const target =
      ports.find((p) => p.port === port) ||
      ports.find((p) => !SerialService.isBluetoothPort(p)) ||
      ports[0];
    if (!target) {
      return { success: false, error: 'No serial port connected to inspect.' };
    }

    const info = {
      success: true,
      port: target.port,
      description: target.description || 'USB Serial Device',
      manufacturer: target.manufacturer || 'Unknown',
      vendorId: target.vendorId || '',
      productId: target.productId || '',
      chip: '',
      mac: '',
      flashSize: '',
    };

    // Query esptool chip/flash metadata when port is not locked by Serial Monitor
    const pioHome = ToolchainService.getPioHomeDir();
    const pythonExe = ToolchainService.resolvePythonExecutable();
    const flasher = TurboEngine._findFlasher(pioHome, path.join(pioHome, 'packages'), pythonExe);
    const portBusyInMonitor = SerialService.isActive() && SerialService.getActivePort() === target.port;
    if (portBusyInMonitor) {
      info.note = 'Disconnect Serial Monitor temporarily to probe ESP32 Chip ID & MAC.';
    } else if (flasher) {
      try {
        const subCmd = flasher.isV5 ? 'flash-id' : 'flash_id';
        const probeCmd = flasher.kind === 'native' ? flasher.exe : flasher.pythonExe;
        const probeArgs =
          flasher.kind === 'native'
            ? ['--port', target.port, subCmd]
            : flasher.kind === 'penv-module'
              ? ['-m', 'esptool', '--port', target.port, subCmd]
              : [flasher.script, '--port', target.port, subCmd];
        const { stdout } = await execFileAsync(probeCmd, probeArgs, {
          timeout: 6500,
          windowsHide: true,
        });
        const chipMatch = stdout.match(/Detecting chip type\.\.\.\s*([^\r\n]+)|Chip is\s+([^\r\n]+)/i);
        const macMatch = stdout.match(/MAC:\s*([0-9a-f:]{17})/i);
        const flashMatch = stdout.match(/Detected flash size:\s*([^\r\n]+)/i);
        if (chipMatch) info.chip = (chipMatch[2] || chipMatch[1] || '').trim();
        if (macMatch) info.mac = macMatch[1].trim();
        if (flashMatch) info.flashSize = flashMatch[1].trim();
      } catch {
        // Fallback cleanly to USB descriptor info when non-ESP32 or bootloader isn't triggered
      }
    }

    return info;
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('project:uploadSslCert', async () => {
  try {
    if (!hasActiveWorkspace || !currentWorkspacePath || !fs.existsSync(currentWorkspacePath)) {
      return { success: false, error: 'Open or create a project folder before adding SSL root certificates.' };
    }
    const picked = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Root Certificate (.pem / .crt / .cer)',
      properties: ['openFile'],
      filters: [{ name: 'TLS/SSL Certificates', extensions: ['pem', 'crt', 'cer', 'der'] }],
    });
    if (picked.canceled || picked.filePaths.length === 0) {
      return { canceled: true };
    }
    const src = picked.filePaths[0];
    const certsDir = path.join(currentWorkspacePath, 'data', 'certs');
    fs.mkdirSync(certsDir, { recursive: true });
    const dest = path.join(certsDir, path.basename(src));
    fs.copyFileSync(src, dest);
    return { success: true, targetPath: dest };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('project:burnBootloader', async (event, { env, port, protocol, baudRate } = {}) => {
  try {
    if (!hasActiveWorkspace || !currentWorkspacePath || !fs.existsSync(currentWorkspacePath)) {
      return { success: false, error: 'Open or create a project folder before burning the bootloader.' };
    }
    const selectedEnv = resolveWorkspaceEnvironment(env);

    let targetPort = port || '';
    if (!targetPort) {
      const ports = await SerialService.listPorts();
      const usablePorts = (ports || []).filter((p) => !SerialService.isBluetoothPort(p));
      if (usablePorts.length > 0) targetPort = usablePorts[0].port || usablePorts[0].path || '';
    }

    const activeSerialPort = SerialService.getActivePort();
    if (SerialService.isActive() && activeSerialPort && (!targetPort || activeSerialPort.toUpperCase() === targetPort.toUpperCase())) {
      if (!targetPort) targetPort = activeSerialPort;
      sendBuildLog(`[Turbo IDE] Released Serial Monitor on ${activeSerialPort} before bootloader programming...`);
      await SerialService.disconnectAsync();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('serial:status', { disconnected: true, port: activeSerialPort });
      }
    }

    const iniPath = path.join(currentWorkspacePath, 'platformio.ini');
    const iniText = fs.existsSync(iniPath) ? fs.readFileSync(iniPath, 'utf8') : '';
    const profile = InoConverter?.BOARD_PROFILES?.[selectedEnv];
    const isEsp32 =
      selectedEnv.toLowerCase().includes('esp32') ||
      profile?.platform === 'espressif32' ||
      profile?.platformShort === 'espressif32' ||
      String(profile?.platform || '').toLowerCase().includes('espressif32') ||
      /^\s*platform\s*=\s*(?:espressif32|[^\r\n]*espressif32)/im.test(iniText);

    if (!isEsp32) {
      const args = ['run', '-e', selectedEnv, '-t', 'bootloader'];
      if (targetPort) args.push('--upload-port', targetPort);
      if (protocol) args.push('--upload-protocol', protocol);
      sendBuildLog(`[Turbo IDE] Burning bootloader for ${selectedEnv}${targetPort ? ` on ${targetPort}` : ''}...`);
      await runPlatformIO(args, { inactivityTimeoutMs: 45000 });
      sendBuildLog(`[Turbo IDE] Bootloader programming finished for ${selectedEnv}.`);
      return { success: true, port: targetPort, env: selectedEnv };
    }

    if (!targetPort) {
      return { success: false, error: 'No ESP32 serial port detected. Connect your board or select a COM port first.' };
    }

    const engine = new TurboEngine(currentWorkspacePath, selectedEnv);
    engine._ensureCachedFile('bootloader.bin');
    engine._ensureCachedFile('partitions.bin');

    const bootloaderPath = path.join(engine.buildDir, 'bootloader.bin');
    const partitionsPath = path.join(engine.buildDir, 'partitions.bin');
    let bootApp0Path = engine._resolveBootApp0();

    if (!fs.existsSync(bootloaderPath) || !fs.existsSync(partitionsPath)) {
      sendBuildLog(`[Turbo IDE] Building bootloader & partition images for ${selectedEnv}...`);
      await runPlatformIO(['run', '-e', selectedEnv], { inactivityTimeoutMs: 60000 });
      if (TurboEngine.isSupported(currentWorkspacePath, selectedEnv)) {
        engine.seedGlobalCacheFromBuild();
      }
      bootApp0Path = engine._resolveBootApp0();
    }

    if (!fs.existsSync(bootloaderPath)) {
      return { success: false, error: `bootloader.bin not found in ${engine.buildDir}.` };
    }

    const envAndIni = `${selectedEnv}\n${iniText}`.toLowerCase();
    let chip = 'esp32';
    if (/esp32[-_]?p4/.test(envAndIni)) chip = 'esp32p4';
    else if (/esp32[-_]?s3/.test(envAndIni)) chip = 'esp32s3';
    else if (/esp32[-_]?s2/.test(envAndIni)) chip = 'esp32s2';
    else if (/esp32[-_]?c3/.test(envAndIni)) chip = 'esp32c3';
    else if (/esp32[-_]?c6/.test(envAndIni)) chip = 'esp32c6';
    else if (/esp32[-_]?h2/.test(envAndIni)) chip = 'esp32h2';
    const bootloaderOffset =
      chip === 'esp32p4'
        ? '0x2000'
        : ['esp32s3', 'esp32c3', 'esp32c6', 'esp32h2'].includes(chip)
          ? '0x0'
          : '0x1000';

    const modeMatch = iniText.match(/^\s*board_build\.flash_mode\s*=\s*(\w+)/m);
    const freqMatch = iniText.match(/^\s*board_build\.f_flash\s*=\s*(\d+)/m);
    const flashMode = modeMatch ? modeMatch[1].toLowerCase() : 'dio';
    const flashFreq = freqMatch && parseInt(freqMatch[1], 10) >= 80000000 ? '80m' : '40m';
    const flashSpeed = Number(baudRate) || engine._resolveUploadSpeed(460800) || 460800;

    const flashSegments = [bootloaderOffset, bootloaderPath];
    if (fs.existsSync(partitionsPath)) {
      flashSegments.push('0x8000', partitionsPath);
    }
    if (bootApp0Path && fs.existsSync(bootApp0Path)) {
      flashSegments.push('0xe000', bootApp0Path);
    }

    const flashInvocation = engine._resolveWriteFlashCommand({
      chip,
      port: targetPort,
      baud: flashSpeed,
      flashMode,
      flashFreq,
      segments: flashSegments,
    });
    if (!flashInvocation) {
      return { success: false, error: 'esptool executable not found in PlatformIO toolchain packages.' };
    }
    const { cmd, args: cmdArgs } = flashInvocation;

    sendBuildLog(`[Turbo IDE] Flashing ${chip.toUpperCase()} bootloader & partition table to ${targetPort} @ ${flashSpeed} baud...`);
    const { stdout, stderr } = await execFileAsync(cmd, cmdArgs, {
      cwd: currentWorkspacePath,
      windowsHide: true,
      env: { ...process.env, PYTHONUNBUFFERED: '1' },
    });
    for (const line of `${stdout || ''}\n${stderr || ''}`.split(/\r?\n/)) {
      if (line.trim()) sendBuildLog(line);
    }
    sendBuildLog(`[Turbo IDE] Bootloader programming finished for ${selectedEnv} on ${targetPort}.`);
    return { success: true, port: targetPort, env: selectedEnv, chip };
  } catch (err) {
    const details = [err?.message, err?.stderr, err?.stdout].filter(Boolean).join('\n').trim();
    sendBuildLog(`[BOOTLOADER ERROR] ${details || 'Bootloader programming failed'}`);
    return { success: false, error: err?.message || 'Bootloader programming failed' };
  }
});

ipcMain.handle('project:exportBinary', async (event, env) => {
  try {
    if (!hasActiveWorkspace || !currentWorkspacePath || !fs.existsSync(currentWorkspacePath)) {
      return { success: false, error: 'Open or create a project folder before exporting binaries.' };
    }
    const selectedEnv = resolveWorkspaceEnvironment(env);
    const candidateDirs = [
      path.join(currentWorkspacePath, '.pio', 'turbo'),
      path.join(currentWorkspacePath, '.pio', 'build', selectedEnv),
    ];
    const artifactNames = ['firmware.bin', 'firmware.hex', 'firmware.elf', 'bootloader.bin', 'partitions.bin'];
    const foundFiles = [];

    for (const name of artifactNames) {
      for (const dir of candidateDirs) {
        const candidate = path.join(dir, name);
        if (fs.existsSync(candidate)) {
          foundFiles.push({ name, src: candidate });
          break;
        }
      }
    }

    if (foundFiles.length === 0) {
      return { success: false, error: `No compiled binaries found for "${selectedEnv}". Verify / Compile first.` };
    }

    const picked = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Destination Folder for Exported Binaries',
      defaultPath: currentWorkspacePath,
      properties: ['openDirectory', 'createDirectory'],
    });
    if (picked.canceled || picked.filePaths.length === 0) {
      return { canceled: true };
    }

    const exportDir = picked.filePaths[0];
    const projectPrefix = (path.basename(currentWorkspacePath) || 'firmware').replace(/[^a-zA-Z0-9._-]/g, '_');
    const exported = [];
    for (const item of foundFiles) {
      const destName = item.name.startsWith('firmware.')
        ? `${projectPrefix}-${selectedEnv}-${item.name}`
        : `${selectedEnv}-${item.name}`;
      const dest = path.join(exportDir, destName);
      fs.copyFileSync(item.src, dest);
      exported.push(dest);
    }

    if (exported[0]) {
      shell.showItemInFolder(exported[0]);
    }
    return { success: true, exportDir, files: exported };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('project:showFolder', async () => {
  try {
    if (!hasActiveWorkspace || !currentWorkspacePath || !fs.existsSync(currentWorkspacePath)) {
      return { success: false, error: 'Open or create a project folder first.' };
    }
    const errMsg = await shell.openPath(currentWorkspacePath);
    if (errMsg) return { success: false, error: errMsg };
    return { success: true, path: currentWorkspacePath };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('project:addFile', async () => {
  try {
    if (!hasActiveWorkspace || !currentWorkspacePath || !fs.existsSync(currentWorkspacePath)) {
      return { success: false, error: 'Open or create a project folder before adding files.' };
    }
    const picked = await dialog.showOpenDialog(mainWindow, {
      title: 'Add Existing Source, Header, or Data File to Project',
      properties: ['openFile'],
      filters: [
        { name: 'Firmware & Project Files', extensions: ['cpp', 'c', 'h', 'hpp', 'ino', 'S', 'json', 'txt', 'md'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    if (picked.canceled || picked.filePaths.length === 0) {
      return { canceled: true };
    }

    const src = picked.filePaths[0];
    const fileName = path.basename(src);
    const ext = path.extname(fileName).toLowerCase();
    const targetFolder = ['.h', '.hpp'].includes(ext)
      ? 'include'
      : ['.c', '.cpp', '.cc', '.cxx', '.ino', '.s'].includes(ext)
        ? 'src'
        : 'data';
    const destDir = path.join(currentWorkspacePath, targetFolder);
    fs.mkdirSync(destDir, { recursive: true });
    const dest = path.join(destDir, fileName);
    if (path.resolve(src) !== path.resolve(dest)) {
      fs.copyFileSync(src, dest);
    }
    return {
      success: true,
      relativePath: `${targetFolder}/${fileName}`,
      fileName,
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('project:openSketchDialog', async () => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      title: 'Select Arduino .ino Sketch',
      filters: [{ name: 'Arduino Sketch (*.ino)', extensions: ['ino'] }],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { canceled: true };
    }
    return { success: true, filePath: result.filePaths[0] };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

function resolveInoInputPath(rawInoPath) {
  const clean = String(rawInoPath || '').trim().replace(/^["']|["']$/g, '');
  if (!clean) return '';
  return path.isAbsolute(clean) ? clean : path.resolve(currentWorkspacePath, clean);
}

ipcMain.handle('project:analyzeIno', async (event, { inoPath } = {}) => {
  try {
    let targetIno = resolveInoInputPath(inoPath);
    if (!targetIno) {
      const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openFile'],
        title: 'Select Arduino .ino Sketch to Analyze',
        filters: [{ name: 'Arduino Sketch (*.ino)', extensions: ['ino'] }],
      });
      if (result.canceled || result.filePaths.length === 0) {
        return { canceled: true };
      }
      targetIno = result.filePaths[0];
    }

    const analysis = InoConverter.analyzeSketch(targetIno, currentWorkspacePath, {
      managedLibDir: getManagedLibraryDir(),
    });
    return {
      success: true,
      ...analysis,
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('project:convertIno', async (event, {
  inoPath,
  targetEnv,
  asNewProject = false,
  destinationDir,
  projectName,
  selectedLibraries,
  autoAddLibraries = true,
  autoCopyArduinoLibs = true,
  importAccompanyingFiles = true,
  isolateSketch = false,
} = {}) => {
  try {
    let targetIno = resolveInoInputPath(inoPath);
    if (!targetIno) {
      const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openFile'],
        title: 'Select Arduino .ino Sketch to Convert into Project',
        filters: [{ name: 'Arduino Sketch (*.ino)', extensions: ['ino'] }],
      });
      if (result.canceled || result.filePaths.length === 0) {
        return { canceled: true };
      }
      targetIno = result.filePaths[0];
    }

    const managedLibDir = getManagedLibraryDir();
    const shouldCreateNewProject = Boolean(asNewProject || !hasActiveWorkspace);
    const effectiveDestDir =
      shouldCreateNewProject && !destinationDir && !hasActiveWorkspace
        ? getDefaultWorkspaceRoot()
        : destinationDir || null;
    const conversionResult = InoConverter.convert({
      inoPath: targetIno,
      projectDir: shouldCreateNewProject ? null : currentWorkspacePath,
      targetEnv,
      overwrite: false,
      asNewProject: shouldCreateNewProject,
      destinationDir: effectiveDestDir,
      projectName: projectName || null,
      selectedLibraries: selectedLibraries || null,
      managedLibDir,
      autoAddLibraries,
      autoCopyArduinoLibs,
      importAccompanyingFiles,
      isolateSketch: !shouldCreateNewProject && isolateSketch,
    });

    if ((shouldCreateNewProject || !hasActiveWorkspace) && conversionResult.projectDir) {
      currentWorkspacePath = conversionResult.projectDir;
      hasActiveWorkspace = true;
      saveLastWorkspacePath(currentWorkspacePath);
    }

    let depInstallRes = { installed: [], copied: [], failed: [], clearedIniSpecs: [] };
    if (autoAddLibraries && conversionResult.projectDir) {
      try {
        depInstallRes = await LibraryService.resolveAndInstallSketchDependencies({
          projectDir: conversionResult.projectDir,
          managedLibDir,
          cacheDir: app.getPath('userData'),
          packageSpecs: conversionResult.librariesAddedToIni || [],
          unknownHeaders: conversionResult.unknownHeaders || [],
          builtinHeaders: InoConverter.BUILTIN_HEADERS,
          targetPlatform: conversionResult.boardProfile?.platform || '',
          onLog: sendBuildLog,
        });
      } catch (depErr) {
        sendBuildLog(`[InoConverter] Dependency resolution warning: ${depErr.message}`);
      }
    }

    const clearedSet = new Set(depInstallRes.clearedIniSpecs || []);
    const remainingIniLibs = (conversionResult.librariesAddedToIni || []).filter((s) => !clearedSet.has(s));
    const combinedCopiedLibs = Array.from(
      new Set([...(conversionResult.librariesCopiedToLib || []), ...(depInstallRes.copied || [])])
    );

    // Emit logs so beginner sees what was accomplished
    if (mainWindow && mainWindow.webContents) {
      mainWindow.webContents.send('project:build-log', `[InoConverter] Sketch transpiled: ${conversionResult.originalIno}`);
      if (depInstallRes.installed.length > 0) {
        mainWindow.webContents.send('project:build-log', `[InoConverter] Auto-installed ${depInstallRes.installed.length} libraries into lib/: ${depInstallRes.installed.join(', ')}`);
      }
      if (remainingIniLibs.length > 0) {
        mainWindow.webContents.send('project:build-log', `[InoConverter] Added ${remainingIniLibs.length} libraries to platformio.ini: ${remainingIniLibs.join(', ')}`);
      }
      if (combinedCopiedLibs.length > 0) {
        mainWindow.webContents.send('project:build-log', `[InoConverter] Copied ${combinedCopiedLibs.length} Turbo IDE libraries to lib/: ${combinedCopiedLibs.join(', ')}`);
      }
      if (depInstallRes.failed.length > 0) {
        mainWindow.webContents.send('project:build-log', `[InoConverter] Could not auto-install: ${depInstallRes.failed.join(', ')}`);
      }
    }

    return {
      success: true,
      ...conversionResult,
      librariesAddedToIni: remainingIniLibs,
      librariesCopiedToLib: combinedCopiedLibs,
      librariesInstalledToLib: depInstallRes.installed,
      libraryInstallWarnings: depInstallRes.failed,
      currentWorkspacePath,
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('project:restoreFirmware', async () => {
  try {
    const restoreResult = InoConverter.restorePreviousFirmware(currentWorkspacePath);
    return { success: true, ...restoreResult };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('serial:list', async () => {
  return SerialService.listPorts();
});

ipcMain.handle('serial:connect', async (event, { port, baudRate }) => {
  try {
    if (!port) {
      return { success: false, error: 'Select a detected serial port before connecting' };
    }

    const result = SerialService.connect({
      port,
      baudRate: baudRate || 115200,
      onData: (chunk) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('serial:data', chunk);
        }
      },
      onError: (err) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('serial:error', err);
        }
      },
      onClose: (status) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('serial:status', { disconnected: true, ...status });
        }
      },
    });
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('serial:status', { connected: true, port, baudRate: baudRate || 115200 });
    }
    return { success: true, ...result };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('serial:disconnect', async () => {
  const result = SerialService.disconnect();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('serial:status', { disconnected: true });
  }
  return { success: true, ...result };
});

ipcMain.handle('serial:write', async (event, data) => {
  const ok = SerialService.write(data);
  return { success: ok };
});

ipcMain.handle('serial:reset', async (event, port) => {
  return SerialService.resetBoard(port);
});

ipcMain.handle('library:getFolder', async () => {
  try {
    const dir = getManagedLibraryDir();
    return { success: true, path: dir };
  } catch (err) {
    return { success: false, error: err.message, path: '' };
  }
});

ipcMain.handle('library:openFolder', async () => {
  try {
    const dir = getManagedLibraryDir();
    const openErr = await shell.openPath(dir);
    if (openErr) {
      return { success: false, error: openErr, path: dir };
    }
    return { success: true, path: dir };
  } catch (err) {
    return { success: false, error: err.message, path: '' };
  }
});

ipcMain.handle('library:list', async () => {
  try {
    const list = LibraryService.getLibraries(hasActiveWorkspace ? currentWorkspacePath : '', {
      cacheDir: app.getPath('userData'),
      managedLibDir: getManagedLibraryDir(),
    });
    return { success: true, libraries: list, managedLibDir: getManagedLibraryDir() };
  } catch (err) {
    return { success: false, error: err.message, libraries: [] };
  }
});

ipcMain.handle('library:versions', async (event, { packageSpec, name } = {}) => {
  try {
    return await LibraryService.getVersions({
      packageSpec,
      name,
      cacheDir: app.getPath('userData'),
    });
  } catch (err) {
    return { success: false, error: err.message, versions: [], versionUrls: {} };
  }
});

ipcMain.handle('library:examples', async (event, library) => {
  try {
    const examples = LibraryService.getExamples(hasActiveWorkspace ? currentWorkspacePath : '', {
      ...(library || {}),
      managedLibDir: getManagedLibraryDir(),
    });
    return { success: true, examples };
  } catch (err) {
    return { success: false, error: err.message, examples: [] };
  }
});

ipcMain.handle('library:searchOnline', async (event, { query, source, limit, forceRefresh } = {}) => {
  try {
    return await LibraryService.searchOnline({
      projectDir: hasActiveWorkspace ? currentWorkspacePath : '',
      query,
      source,
      limit,
      cacheDir: app.getPath('userData'),
      managedLibDir: getManagedLibraryDir(),
      forceRefresh: Boolean(forceRefresh),
    });
  } catch (err) {
    return { success: false, error: err.message, libraries: [], warnings: [err.message] };
  }
});

ipcMain.handle('library:install', async (event, { libId, name, packageSpec, itemVersion, version, downloadUrl, versionUrls, registrySource, installedPath } = {}) => {
  try {
    const res = await LibraryService.installOnline({
      projectDir: hasActiveWorkspace ? currentWorkspacePath : '',
      managedLibDir: getManagedLibraryDir(),
      libId,
      name,
      packageSpec,
      itemVersion,
      version,
      downloadUrl,
      versionUrls,
      registrySource,
      installedPath,
      cacheDir: app.getPath('userData'),
    });
    return { success: true, ...res };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('library:uninstall', async (event, { libId, packageSpec, name, installedPath } = {}) => {
  try {
    const res = LibraryService.uninstall({
      projectDir: hasActiveWorkspace ? currentWorkspacePath : '',
      managedLibDir: getManagedLibraryDir(),
      libId,
      packageSpec,
      name,
      installedPath,
    });
    return res;
  } catch (err) {
    return { success: false, error: err.message };
  }
});

async function resolveInstalledLibraryDependenciesNonFatal() {
  if (!hasActiveWorkspace || !currentWorkspacePath) return;
  if (!fs.existsSync(path.join(currentWorkspacePath, 'platformio.ini'))) return;
  try {
    await LibraryService.resolveAndInstallSketchDependencies({
      projectDir: currentWorkspacePath,
      managedLibDir: getManagedLibraryDir(),
      cacheDir: app.getPath('userData'),
    });
  } catch (err) {
    console.warn('[LibraryService] Non-fatal transitive dependency resolution warning:', err?.message || err);
  }
}

ipcMain.handle('library:installZip', async (event, { zipFilePath } = {}) => {
  try {
    let targetZip = zipFilePath;
    if (!targetZip) {
      const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openFile'],
        title: 'Select Arduino Library ZIP Archive',
        filters: [{ name: 'Arduino Library (*.zip)', extensions: ['zip'] }],
      });
      if (result.canceled || result.filePaths.length === 0) {
        return { canceled: true };
      }
      targetZip = result.filePaths[0];
    }

    const res = LibraryService.installZip({
      projectDir: hasActiveWorkspace ? currentWorkspacePath : '',
      managedLibDir: getManagedLibraryDir(),
      zipFilePath: targetZip,
    });
    await resolveInstalledLibraryDependenciesNonFatal();
    return { success: true, ...res };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('library:installGit', async (event, { repoUrl, branch } = {}) => {
  try {
    const res = await LibraryService.installGit({
      projectDir: hasActiveWorkspace ? currentWorkspacePath : '',
      managedLibDir: getManagedLibraryDir(),
      repoUrl,
      branch,
    });
    await resolveInstalledLibraryDependenciesNonFatal();
    return { success: true, ...res };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// =========================================================
// Git & GitHub Automation IPC Handlers
// =========================================================

async function runGit(argsOrCmd, targetCwd = currentWorkspacePath) {
  try {
    const execPromise = Array.isArray(argsOrCmd)
      ? execFileAsync('git', argsOrCmd, {
          cwd: targetCwd,
          windowsHide: true,
          maxBuffer: 10 * 1024 * 1024,
        })
      : execAsync(`git ${argsOrCmd}`, {
          cwd: targetCwd,
          windowsHide: true,
          maxBuffer: 10 * 1024 * 1024,
        });
    const { stdout, stderr } = await execPromise;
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


  const getGithubContext = () => ({
    cwd: currentWorkspacePath,
    extraUserDataDir: app.getPath('userData'),
  });

  ipcMain.handle('github:status', async () => {
    return await GithubCliService.getStatus(getGithubContext());
  });

  ipcMain.handle('github:login', async () => {
    return await GithubCliService.login({
      ...getGithubContext(),
      onProgress: (text) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('github:login-progress', text);
        }
      },
      onDeviceUrl: (url) => {
        shell.openExternal(url).catch(() => {});
      },
    });
  });

  ipcMain.handle('github:installCli', async () => {
    try {
      return await GithubCliService.installGhCli({
        extraUserDataDir: app.getPath('userData'),
        tempDir: app.getPath('temp'),
        onProgress: (text) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('github:install-progress', text);
          }
        },
      });
    } catch (err) {
      return {
        success: false,
        error: err?.message || 'GitHub CLI installation failed.',
      };
    }
  });

  ipcMain.handle('github:logout', async () => {
    return await GithubCliService.runGh('auth logout --hostname github.com', getGithubContext());
  });

  ipcMain.handle('github:syncSettings', async (event, settings) => {
    const ghCtx = getGithubContext();
    const account = await GithubCliService.runGh('api user', ghCtx);
    if (!account.success) {
      return {
        success: false,
        needsGhInstall: Boolean(account.needsGhInstall),
        error: account.needsGhInstall ? account.error : 'Sign in to GitHub before syncing settings',
      };
    }

    const gistName = 'turbo-ide-settings.json';
    const listGists = await GithubCliService.runGh('gist list --limit 100', ghCtx);
    if (!listGists.success) {
      return { success: false, error: listGists.error || 'Could not access GitHub Gists' };
    }

    const existingLine = listGists.stdout
      .split('\n')
      .find((line) => line.toLowerCase().includes(gistName));
    const existingId = existingLine ? existingLine.split(/\s+/)[0] : null;
    const tempFile = path.join(app.getPath('temp'), gistName);
    fs.writeFileSync(tempFile, JSON.stringify(settings, null, 2), 'utf8');

    if (existingId) {
      const update = await GithubCliService.runGh(`gist edit ${existingId} --filename "${gistName}" "${tempFile}"`, ghCtx);
      fs.rmSync(tempFile, { force: true });
      return update.success
        ? { success: true, gistId: existingId }
        : { success: false, error: update.stderr || update.error || 'Could not update settings gist' };
    }

    const create = await GithubCliService.runGh(`gist create "${tempFile}" --public=false --desc "Turbo IDE synced settings"`, ghCtx);
    fs.rmSync(tempFile, { force: true });
    if (!create.success) {
      return { success: false, error: create.stderr || create.error || 'Could not create settings gist' };
    }
    const gistIdMatch = (create.stdout || '').match(/gist.github.com\/([a-zA-Z0-9]+)/);
    return { success: true, gistId: gistIdMatch ? gistIdMatch[1] : null };
  });

function parsePorcelainPath(rawPath) {
  let clean = rawPath.trim();
  if (clean.includes(' -> ')) {
    clean = clean.split(' -> ').pop().trim();
  }
  if (clean.startsWith('"') && clean.endsWith('"')) {
    clean = clean.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  return clean;
}

// 1. Git Status Summary
ipcMain.handle('git:status', async () => {
  const repoCheck = await runGit(['rev-parse', '--is-inside-work-tree']);
  const isRepo = repoCheck.success && repoCheck.stdout === 'true';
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
  const primaryRemote = await GitRemoteService.getPrimaryRemote(runGit);
  const remoteUrl = primaryRemote.remoteUrl;
  const remoteName = primaryRemote.remoteName;

  // Run status porcelain
  const statusRes = await runGit(['status', '--porcelain=v1', '-b']);
  if (!statusRes.success) {
    return {
      isRepo: true,
      branch: 'unknown',
      remoteUrl,
      remoteName,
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
    const filePath = parsePorcelainPath(line.slice(3));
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
    remoteName,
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
    return await runGit(['add', '-A']);
  }
  return await runGit(['add', '--', ...paths]);
});

// 3. Unstage files
ipcMain.handle('git:unstage', async (event, paths) => {
  if (!paths || paths.length === 0 || paths.includes('.') || paths.includes('*')) {
    return await runGit(['reset', 'HEAD']);
  }
  return await runGit(['reset', 'HEAD', '--', ...paths]);
});

// 4. Discard changes
ipcMain.handle('git:discard', async (event, paths) => {
  if (!paths || paths.length === 0) return { success: false, error: 'No paths provided' };
  for (const p of paths) {
    await runGit(['checkout', 'HEAD', '--', p]);
    await runGit(['clean', '-fd', '--', p]);
  }
  return { success: true };
});

// 5. Commit changes
ipcMain.handle('git:commit', async (event, { message, stageAll }) => {
  if (!message || !message.trim()) {
    return { success: false, error: 'Commit message is required' };
  }
  if (stageAll) {
    const addRes = await runGit(['add', '-A']);
    if (!addRes.success) return addRes;
  }
  return await runGit(['commit', '-m', message.trim()]);
});

// 6. Push to remote
ipcMain.handle('git:push', async (event, { branch }) => {
  const targetBranch = branch || 'main';
  const res = await runGit(['push', '-u', 'origin', targetBranch]);
  if (!res.success && res.stderr && res.stderr.includes('set-upstream')) {
    return await runGit(['push', 'origin', 'HEAD']);
  }
  return res;
});

// 7. Pull from remote
ipcMain.handle('git:pull', async (event, { branch }) => {
  const args = ['pull', 'origin'];
  if (branch) args.push(branch);
  return await runGit(args);
});

// 8. Fetch from remote
ipcMain.handle('git:fetch', async () => {
  return await runGit(['fetch', '--all', '--prune']);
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

  const cloneRes = await runGit(['clone', cleanUrl, targetDir], path.dirname(targetDir));
  if (!cloneRes.success) {
    return cloneRes;
  }

  // Switch workspace to the newly cloned project
  currentWorkspacePath = targetDir;
  hasActiveWorkspace = true;
  saveLastWorkspacePath(currentWorkspacePath);
  return { success: true, targetDir, repoName };
});

// 10. Connect / Link Current Workspace to GitHub URL
ipcMain.handle('git:connectRemote', async (event, { remoteUrl }) => {
  return GitRemoteService.connectRemote(runGit, remoteUrl);
});

// 10b. Disconnect Current Workspace from Remote
ipcMain.handle('git:disconnectRemote', async () => {
  return GitRemoteService.disconnectRemote(runGit);
});

// 11. Git Commit History Log
ipcMain.handle('git:log', async (event, { limit = 20 } = {}) => {
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 20));
  const logRes = await runGit(['log', '-n', String(safeLimit), '--pretty=format:%H|%h|%an|%ae|%ad|%ar|%s']);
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
  const branchRes = await runGit(['branch', '-a']);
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
    return await runGit(['checkout', '-b', branch]);
  }
  return await runGit(['checkout', branch]);
});

// =========================================================
// Real Terminal Backend Engine (TerminalService)
// =========================================================
TerminalService.initTerminalService(
  ipcMain,
  () => mainWindow,
  () => currentWorkspacePath
);

DebugService.init(
  ipcMain,
  () => mainWindow,
  () => currentWorkspacePath
);

// =========================================================
// Compiler Toolchain & USB Driver Setup Service
// =========================================================
ipcMain.handle('toolchain:status', async (event, { environment } = {}) => {
  return ToolchainService.getToolchainStatus({
    projectDir: hasActiveWorkspace ? currentWorkspacePath : '',
    environment: environment || resolveWorkspaceEnvironment(undefined),
  });
});

ipcMain.handle('toolchain:install', async (event, { environment, platform } = {}) => {
  try {
    const result = await ToolchainService.installToolchain({
      projectDir: hasActiveWorkspace ? currentWorkspacePath : '',
      environment: environment || resolveWorkspaceEnvironment(undefined),
      platform,
      onProgress: (text) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('toolchain:setup-progress', text);
        }
      },
    });
    SerialService.pythonExe = SerialService._resolvePython();
    return result;
  } catch (err) {
    return {
      success: false,
      error: err?.message || 'Toolchain installation failed.',
      status: ToolchainService.getToolchainStatus({
        projectDir: hasActiveWorkspace ? currentWorkspacePath : '',
        environment,
      }),
    };
  }
});

ipcMain.handle('usbDriver:scan', async () => {
  return await UsbDriverService.scanUsbHardwareDevices();
});

ipcMain.handle('usbDriver:install', async (event, { driverId } = {}) => {
  try {
    return await UsbDriverService.installUsbDriver({
      driverId,
      onProgress: (text) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('usbDriver:install-progress', text);
        }
      },
    });
  } catch (err) {
    return {
      success: false,
      error: err?.message || 'USB driver installation failed.',
    };
  }
});

app.on('will-quit', () => {
  if (activeUploadProc) {
    TurboEngine._killProcessTree(activeUploadProc);
    activeUploadProc = null;
  }
  TerminalService.cleanUpTerminals();
  DebugService.stopSession();
});
