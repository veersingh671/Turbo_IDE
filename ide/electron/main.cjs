const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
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

const execAsync = util.promisify(exec);
const execFileAsync = util.promisify(execFile);

const UI_ZOOM_FACTOR = 1.0;

let mainWindow = null;

function isPackagedRuntime() {
  return Boolean(app.isPackaged || __dirname.includes('app.asar'));
}

function getWorkspaceStateFile() {
  return path.join(app.getPath('userData'), 'workspace.json');
}

function getDefaultWorkspaceRoot() {
  try {
    const homeDir = process.env.USERPROFILE || require('os').homedir();
    const defaultDir = path.join(homeDir, 'Turbo IDE Workspace');
    fs.mkdirSync(defaultDir, { recursive: true });
    return defaultDir;
  } catch {
    return require('os').homedir();
  }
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
  const userProfile = process.env.USERPROFILE || process.env.HOME || '';
  const candidates = [
    path.join(userProfile, '.platformio', 'penv', 'Scripts', 'pio.exe'),
    path.join(userProfile, '.platformio', 'penv', 'bin', 'pio'),
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  return process.platform === 'win32' ? 'pio.exe' : 'pio';
}

function sendBuildLog(message) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('project:build-log', message);
  }
}

let activeUploadProc = null;

function runPlatformIO(args, { onComplete, onProgress, inactivityTimeoutMs = 0, trackUpload = false } = {}) {
  const pioExe = resolvePlatformIOExecutable();
  return new Promise((resolve, reject) => {
    let output = '';
    let stalledOut = false;
    const proc = spawn(pioExe, args, {
      cwd: currentWorkspacePath,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        PYTHONUNBUFFERED: '1',
        PYTHONIOENCODING: 'utf-8',
        NO_COLOR: '1',
      },
    });
    if (trackUpload) activeUploadProc = proc;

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
      if (watchdog) clearTimeout(watchdog);
      if (trackUpload && activeUploadProc === proc) activeUploadProc = null;
      reject(new Error(`${error.message}${output ? `\n${output}` : ''}`));
    });
    proc.on('close', (code) => {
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
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1000,
    minHeight: 650,
    icon: resolveWindowIcon(),
    backgroundColor: '#000000',
    frame: false,
    autoHideMenuBar: true,
    show: false, // Show once ready-to-show to prevent flash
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

  const distPath = path.join(__dirname, '../dist/index.html');
  const isDev = !isPackagedRuntime() && process.env.NODE_ENV === 'development';

  // Automatically check if Vite HMR Dev Server is running in non-packaged prototype mode
  const loadDevOrDist = () => {
    if (isPackagedRuntime() && fs.existsSync(distPath)) {
      mainWindow.loadFile(distPath);
      return;
    }
    const req = http.get('http://127.0.0.1:5173', () => {
      mainWindow.loadURL('http://127.0.0.1:5173');
    });
    req.on('error', () => {
      if (fs.existsSync(distPath)) {
        mainWindow.loadFile(distPath);
      } else {
        mainWindow.loadURL('http://127.0.0.1:5173');
      }
    });
    req.setTimeout(1200, () => {
      req.destroy();
      if (fs.existsSync(distPath)) {
        mainWindow.loadFile(distPath);
      } else {
        mainWindow.loadURL('http://127.0.0.1:5173');
      }
    });
  };

  if (isDev) {
    mainWindow.loadURL('http://127.0.0.1:5173').catch(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.loadFile(distPath);
      }
    });
  } else {
    loadDevOrDist();
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    const startupTarget = findCliTargetFromArgs(process.argv);
    if (startupTarget) {
      setTimeout(() => openCliTarget(startupTarget), 250);
    }
  });

  mainWindow.on('unresponsive', () => {
    console.warn('[Turbo IDE] Renderer window became unresponsive');
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('[Turbo IDE] Renderer process exited:', details);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  if (!gotSingleInstanceLock) return;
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
  if (mainWindow) mainWindow.close();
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
  try {
    return fs.readdirSync(dirPath).length > 0;
  } catch {
    return false;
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
    const isCurrentWorkspaceAProject = fs.existsSync(path.join(currentWorkspacePath, 'platformio.ini'));
    const baseDir = location || (isCurrentWorkspaceAProject ? path.dirname(currentWorkspacePath) : currentWorkspacePath);
    const targetDir = path.join(baseDir, projName);

    const profile = InoConverter.BOARD_PROFILES[board] || InoConverter.BOARD_PROFILES.esp32dev;

    fs.mkdirSync(path.join(targetDir, 'src'), { recursive: true });
    fs.mkdirSync(path.join(targetDir, 'include'), { recursive: true });
    fs.mkdirSync(path.join(targetDir, 'lib'), { recursive: true });

    const templateSources = {
      blink: `/**\n * ${projName} - LED Blink\n * Target: ${profile.name}\n */\n#include <Arduino.h>\n#include "project_config.h"\n\n#ifndef LED_BUILTIN\n#define LED_BUILTIN 2\n#endif\n\nvoid setup() {\n  Serial.begin(SERIAL_BAUD_RATE);\n  pinMode(LED_BUILTIN, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(LED_BUILTIN, HIGH);\n  delay(500);\n  digitalWrite(LED_BUILTIN, LOW);\n  delay(500);\n}\n`,
      serial: `/**\n * ${projName} - Serial Console\n * Target: ${profile.name}\n */\n#include <Arduino.h>\n#include "project_config.h"\n\nvoid setup() {\n  Serial.begin(SERIAL_BAUD_RATE);\n  while (!Serial && millis() < 3000) { delay(10); }\n  Serial.println("Serial console ready");\n}\n\nvoid loop() {\n  if (Serial.available()) {\n    const String command = Serial.readStringUntil('\\n');\n    Serial.printf("RX: %s\\\\n", command.c_str());\n  }\n}\n`,
      rtos: `/**\n * ${projName} - Dual-Core RTOS Template\n * Target: ${profile.name}\n */\n#include <Arduino.h>\n#include "project_config.h"\n\n#if defined(ARDUINO_ARCH_ESP32)\nTaskHandle_t core0Task;\nTaskHandle_t core1Task;\n\nvoid core0Loop(void *parameter) {\n  for (;;) {\n    Serial.println("[CORE 0] heartbeat");\n    vTaskDelay(pdMS_TO_TICKS(1000));\n  }\n}\n\nvoid core1Loop(void *parameter) {\n  for (;;) {\n    vTaskDelay(pdMS_TO_TICKS(1500));\n  }\n}\n#endif\n\nvoid setup() {\n  Serial.begin(SERIAL_BAUD_RATE);\n#if defined(ARDUINO_ARCH_ESP32)\n  xTaskCreatePinnedToCore(core0Loop, "core0", 4096, nullptr, 1, &core0Task, 0);\n  xTaskCreatePinnedToCore(core1Loop, "core1", 4096, nullptr, 1, &core1Task, 1);\n#endif\n}\n\nvoid loop() {\n  delay(1000);\n}\n`,
      sensor: `/**\n * ${projName} - Sensor Telemetry\n * Target: ${profile.name}\n */\n#include <Arduino.h>\n#include "project_config.h"\n\nvoid setup() {\n  Serial.begin(SERIAL_BAUD_RATE);\n}\n\nvoid loop() {\n  const float sensorValue = analogRead(A0) * (5.0f / 1023.0f);\n  Serial.printf("sensor_v=%.3f\\\\n", sensorValue);\n  delay(500);\n}\n`,
      wifi: `/**\n * ${projName} - Wi-Fi / HTTP Template\n * Target: ${profile.name}\n */\n#include <Arduino.h>\n#include "project_config.h"\n\n#if defined(ARDUINO_ARCH_ESP32)\n#include <WiFi.h>\n#endif\n\nvoid setup() {\n  Serial.begin(SERIAL_BAUD_RATE);\n#if defined(ARDUINO_ARCH_ESP32)\n  Serial.println("Configure Wi-Fi credentials and call WiFi.begin(...).");\n#endif\n}\n\nvoid loop() {\n  delay(1000);\n}\n`,
      blank: `/**\n * ${projName} - Embedded Firmware\n * Target: ${profile.name}\n */\n#include <Arduino.h>\n#include "project_config.h"\n\nvoid setup() {\n  Serial.begin(SERIAL_BAUD_RATE);\n  delay(1000);\n  Serial.println("[SYSTEM] ${projName} initialized successfully.");\n}\n\nvoid loop() {\n  delay(1000);\n}\n`,
    };
    const mainCpp = templateSources[template] || templateSources.blank;
    fs.writeFileSync(path.join(targetDir, 'src', 'main.cpp'), mainCpp, 'utf8');

    const configH = `/**\n * Configuration Header\n */\n#ifndef PROJECT_CONFIG_H\n#define PROJECT_CONFIG_H\n\n#define TURBO_IDE_FIRMWARE 1\n#define SERIAL_BAUD_RATE ${profile.monitorSpeed}\n\n#endif // PROJECT_CONFIG_H\n`;
    fs.writeFileSync(path.join(targetDir, 'include', 'project_config.h'), configH, 'utf8');

    const ini = `[platformio]\ndefault_envs = ${profile.board}\nsrc_dir = src\ninclude_dir = include\n\n[env:${profile.board}]\nplatform = ${profile.platform}\nboard = ${profile.board}\nframework = ${profile.framework}\nupload_speed = ${profile.uploadSpeed}\nmonitor_speed = ${profile.monitorSpeed}\nbuild_flags = \n    -std=gnu++17\n    -Iinclude\n    -Isrc\n`;
    fs.writeFileSync(path.join(targetDir, 'platformio.ini'), ini, 'utf8');

    currentWorkspacePath = targetDir;
    hasActiveWorkspace = true;
    saveLastWorkspacePath(currentWorkspacePath);
    return {
      success: true,
      path: targetDir,
      name: projName,
      board: profile.name,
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
    const fullPath = path.isAbsolute(relativeOrAbsPath)
      ? relativeOrAbsPath
      : path.join(currentWorkspacePath, relativeOrAbsPath);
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
    const fullPath = path.isAbsolute(filePath)
      ? filePath
      : path.join(currentWorkspacePath, filePath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, content, 'utf8');
    return { success: true, path: filePath };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('fs:createFile', async (event, { path: filePath, initialContent = '' }) => {
  try {
    const fullPath = path.isAbsolute(filePath)
      ? filePath
      : path.join(currentWorkspacePath, filePath);
    if (fs.existsSync(fullPath)) {
      return { success: false, error: 'File already exists: ' + filePath };
    }
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, initialContent, 'utf8');
    return { success: true, path: filePath };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

function resolveWorkspaceEntry(entryPath) {
  const root = path.resolve(currentWorkspacePath);
  const fullPath = path.resolve(root, entryPath || '');
  if (fullPath !== root && !fullPath.startsWith(`${root}${path.sep}`)) {
    throw new Error('Path must stay inside the active workspace');
  }
  return fullPath;
}

ipcMain.handle('fs:createDirectory', async (event, dirPath) => {
  try {
    const fullPath = resolveWorkspaceEntry(dirPath);
    if (fs.existsSync(fullPath)) return { success: false, error: 'Folder already exists' };
    fs.mkdirSync(fullPath, { recursive: true });
    return { success: true, path: dirPath };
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

ipcMain.handle('project:setBoard', async (event, boardConfig) => {
  try {
    if (!boardConfig?.environment) {
      return { success: false, error: 'A target environment is required' };
    }

    const profile =
      InoConverter.BOARD_PROFILES[boardConfig.environment] ||
      Object.values(InoConverter.BOARD_PROFILES).find((p) => p.board === boardConfig.environment);
    if (!profile) {
      return { success: false, error: `Unknown board environment: ${boardConfig.environment}` };
    }

    const iniPath = path.join(currentWorkspacePath, 'platformio.ini');
    if (!fs.existsSync(iniPath)) {
      return { success: false, error: 'No platformio.ini found in the active project' };
    }

    let ini = fs.readFileSync(iniPath, 'utf8');
    if (/^\[platformio\]/m.test(ini)) {
      ini = ini.replace(
        /^default_envs\s*=.*$/m,
        `default_envs = ${profile.board}`
      );
    }

    const envHeader = `[env:${profile.board}]`;
    const envSectionRegex = new RegExp(`(\\[env:${escapeRegExp(profile.board)}\\][\\s\\S]*?(?=\\r?\\n\\[|$))`);
    const existingMatch = ini.match(envSectionRegex);
    if (existingMatch) {
      let section = existingMatch[1];
      const upsertKey = (key, value) => {
        const lineRe = new RegExp(`^\\s*${key}\\s*=.*$`, 'm');
        if (lineRe.test(section)) {
          section = section.replace(lineRe, `${key} = ${value}`);
        } else {
          section = `${section.trimEnd()}\n${key} = ${value}`;
        }
      };
      upsertKey('platform', profile.platform);
      upsertKey('board', profile.board);
      upsertKey('framework', profile.framework);
      upsertKey('upload_speed', profile.uploadSpeed);
      upsertKey('monitor_speed', profile.monitorSpeed);
      ini = ini.replace(envSectionRegex, section);
    } else {
      ini = ini.trimEnd() + '\n\n' + [
        envHeader,
        `platform = ${profile.platform}`,
        `board = ${profile.board}`,
        `framework = ${profile.framework}`,
        `upload_speed = ${profile.uploadSpeed}`,
        `monitor_speed = ${profile.monitorSpeed}`,
        'build_flags =',
        '    -std=gnu++17',
        '    -Iinclude',
        '    -Isrc',
      ].join('\n') + '\n';
    }

    fs.writeFileSync(iniPath, ini, 'utf8');
    sendBuildLog(`[Turbo IDE] Configured PlatformIO environment: ${profile.board}`);
    return { success: true, environment: profile.board, platform: profile.platform };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('project:build', async (event, env) => {
  const startedAt = Date.now();
  const selectedEnv = env || 'esp32dev';
  const sendProgress = (pct, stage) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('project:build-progress', { pct, stage });
    }
  };

  try {
    if (TurboEngine.isSupported(currentWorkspacePath, selectedEnv)) {
      const engine = new TurboEngine(currentWorkspacePath, selectedEnv);
      try {
        const turboResult = await engine.build({
          onLog: sendBuildLog,
          onProgress: sendProgress,
        });
        return { ...turboResult, env: selectedEnv, engine: 'turbo' };
      } catch (turboErr) {
        const msg = turboErr?.message || String(turboErr);
        const isUserCodeError = /:\d+:\d+:\s*(?:fatal )?error:|undefined reference to|multiple definition of/i.test(msg);
        if (isUserCodeError) {
          throw turboErr;
        }
        sendBuildLog(`[TurboEngine] Falling back to PlatformIO (${msg.split(/\r?\n/)[0]})...`);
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

ipcMain.handle('project:upload', async (event, { env, port, uploadSpeed } = {}) => {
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

    const selectedEnv = env || 'esp32dev';
    if (TurboEngine.isSupported(currentWorkspacePath, selectedEnv)) {
      const engine = new TurboEngine(currentWorkspacePath, selectedEnv);
      const turboBin = path.join(engine.turboDir, 'firmware.bin');
      const pioBin = path.join(engine.buildDir, 'firmware.bin');
      const turboIsFresh =
        fs.existsSync(turboBin) &&
        (!fs.existsSync(pioBin) || fs.statSync(turboBin).mtimeMs >= fs.statSync(pioBin).mtimeMs);

      if (turboIsFresh && engine.canFastFlash()) {
        try {
          await engine.upload({
            port: uploadPort,
            speed: uploadSpeed,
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

    sendProgress(10, `Uploading with PlatformIO${uploadPort ? ` (${uploadPort})` : ''}...`);
    sendBuildLog(`[Turbo IDE] Uploading ${selectedEnv}${uploadPort ? ` to ${uploadPort}` : ''} with PlatformIO...`);
    const args = ['run', '-e', selectedEnv, '-t', 'upload'];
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

ipcMain.handle('project:clean', async () => {
  try {
    const iniPath = path.join(currentWorkspacePath, 'platformio.ini');
    let cleanedEnv = null;
    if (fs.existsSync(iniPath)) {
      const ini = fs.readFileSync(iniPath, 'utf8');
      const defaultMatch = ini.match(/^\s*default_envs\s*=\s*([^\r\n,]+)/m);
      const envMatch = ini.match(/\[env:([^\]]+)\]/);
      const env = (defaultMatch ? defaultMatch[1] : envMatch?.[1])?.trim() || null;
      if (env) {
        cleanedEnv = env;
        sendBuildLog(`[Turbo IDE] Cleaning PlatformIO environment: ${env}`);
        await runPlatformIO(['run', '-e', env, '-t', 'clean']);
      }
    }

    const engine = new TurboEngine(currentWorkspacePath);
    const turboResult = await engine.clean();
    return { ...turboResult, env: cleanedEnv };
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

    const analysis = InoConverter.analyzeSketch(targetIno, currentWorkspacePath);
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

    const conversionResult = InoConverter.convert({
      inoPath: targetIno,
      projectDir: asNewProject ? null : currentWorkspacePath,
      targetEnv,
      overwrite: false,
      asNewProject,
      destinationDir: destinationDir || null,
      projectName: projectName || null,
      selectedLibraries: selectedLibraries || null,
      autoAddLibraries,
      autoCopyArduinoLibs,
      importAccompanyingFiles,
      isolateSketch: !asNewProject && isolateSketch,
    });

    if (asNewProject && conversionResult.projectDir) {
      currentWorkspacePath = conversionResult.projectDir;
      hasActiveWorkspace = true;
      saveLastWorkspacePath(currentWorkspacePath);
    }

    // Emit logs so beginner sees what was accomplished
    if (mainWindow && mainWindow.webContents) {
      mainWindow.webContents.send('project:build-log', `[InoConverter] Sketch transpiled: ${conversionResult.originalIno}`);
      if (conversionResult.librariesAddedToIni && conversionResult.librariesAddedToIni.length > 0) {
        mainWindow.webContents.send('project:build-log', `[InoConverter] Added ${conversionResult.librariesAddedToIni.length} libraries to platformio.ini: ${conversionResult.librariesAddedToIni.join(', ')}`);
      }
      if (conversionResult.librariesCopiedToLib && conversionResult.librariesCopiedToLib.length > 0) {
        mainWindow.webContents.send('project:build-log', `[InoConverter] Copied ${conversionResult.librariesCopiedToLib.length} local Arduino libraries to lib/: ${conversionResult.librariesCopiedToLib.join(', ')}`);
      }
    }

    return {
      success: true,
      ...conversionResult,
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

ipcMain.handle('library:list', async () => {
  try {
    const list = LibraryService.getLibraries(currentWorkspacePath);
    return { success: true, libraries: list };
  } catch (err) {
    return { success: false, error: err.message, libraries: [] };
  }
});

ipcMain.handle('library:examples', async (event, library) => {
  try {
    const examples = LibraryService.getExamples(currentWorkspacePath, library || {});
    return { success: true, examples };
  } catch (err) {
    return { success: false, error: err.message, examples: [] };
  }
});

ipcMain.handle('library:install', async (event, { libId, packageSpec, version }) => {
  try {
    const res = LibraryService.install({
      projectDir: currentWorkspacePath,
      libId,
      packageSpec,
      version,
    });
    return { success: true, ...res };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('library:uninstall', async (event, { libId, packageSpec, name }) => {
  try {
    const res = LibraryService.uninstall({
      projectDir: currentWorkspacePath,
      libId,
      packageSpec,
      name,
    });
    return { success: true, ...res };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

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
      projectDir: currentWorkspacePath,
      zipFilePath: targetZip,
    });
    return { success: true, ...res };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('library:installGit', async (event, { repoUrl, branch } = {}) => {
  try {
    const res = LibraryService.installGit({
      projectDir: currentWorkspacePath,
      repoUrl,
      branch,
    });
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


  function findGhExecutable() {
    const candidates = [
      'C:\\Program Files\\GitHub CLI\\gh.exe',
      path.join(process.env.LOCALAPPDATA || '', 'GitHubCLI', 'bin', 'gh.exe'),
    ];
    for (const candidate of candidates) {
      if (candidate && fs.existsSync(candidate)) return candidate;
    }
    return 'gh';
  }

  async function runGh(args) {
    const gh = findGhExecutable();
    try {
      const { stdout, stderr } = await execAsync(`"${gh}" ${args}`, {
        cwd: currentWorkspacePath,
        windowsHide: true,
        maxBuffer: 10 * 1024 * 1024,
        env: buildEnvironmentForGithub(),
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

  function buildEnvironmentForGithub() {
    const ghDir = 'C:\\Program Files\\GitHub CLI';
    const mergedPath = process.env.PATH ? `${ghDir};${process.env.PATH}` : ghDir;
    return { ...process.env, PATH: mergedPath, Path: mergedPath, GH_PAGER: 'cat' };
  }

  ipcMain.handle('github:status', async () => {
    const auth = await runGh('auth status');
    if (!auth.success) {
      return { success: true, connected: false, account: null };
    }

    const profile = await runGh('api user');
    if (!profile.success || !profile.stdout) {
      return { success: true, connected: true, account: { login: 'GitHub Account' } };
    }

    try {
      const user = JSON.parse(profile.stdout);
      return {
        success: true,
        connected: true,
        account: {
          login: user.login,
          name: user.name || user.login,
          avatarUrl: user.avatar_url,
          htmlUrl: user.html_url,
          publicRepos: user.public_repos,
          followers: user.followers,
        },
      };
    } catch {
      return { success: true, connected: true, account: { login: 'GitHub Account' } };
    }
  });

  ipcMain.handle('github:login', async () => {
    const gh = findGhExecutable();
    return await new Promise((resolve) => {
      const child = spawn(gh, ['auth', 'login', '--hostname', 'github.com', '--git-protocol', 'https', '--web'], {
        cwd: currentWorkspacePath,
        shell: false,
        windowsHide: false,
        env: buildEnvironmentForGithub(),
      });

      let output = '';
      const handleLoginOutput = (data) => {
        const text = data.toString()
          .replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, '')
          .replace(/\r/g, '');
        output += text;

        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('github:login-progress', text);
        }

        const deviceUrlMatch = text.match(/https:\/\/github\.com\/login\/device\b[^\s]*/i);
        if (deviceUrlMatch) {
          shell.openExternal(deviceUrlMatch[0]).catch(() => {});
        }
      };

      child.stdout?.on('data', handleLoginOutput);
      child.stderr?.on('data', handleLoginOutput);
      child.on('close', async (code) => {
        if (code === 0) {
          resolve({ success: true, output });
        } else {
          resolve({ success: false, error: output || `GitHub login exited with code ${code}` });
        }
      });
      child.on('error', (err) => resolve({ success: false, error: err.message }));
    });
  });

  ipcMain.handle('github:logout', async () => {
    return await runGh('auth logout --hostname github.com');
  });

  ipcMain.handle('github:syncSettings', async (event, settings) => {
    const account = await runGh('api user');
    if (!account.success) {
      return { success: false, error: 'Sign in to GitHub before syncing settings' };
    }

    const gistName = 'turbo-ide-settings.json';
    const listGists = await runGh('gist list --limit 100');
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
      const update = await runGh(`gist edit ${existingId} --filename "${gistName}" "${tempFile}"`);
      fs.rmSync(tempFile, { force: true });
      return update.success
        ? { success: true, gistId: existingId }
        : { success: false, error: update.stderr || update.error || 'Could not update settings gist' };
    }

    const create = await runGh(`gist create "${tempFile}" --public=false --desc "Turbo IDE synced settings"`);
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
  let remoteUrl = null;
  const remoteRes = await runGit(['remote', 'get-url', 'origin']);
  if (remoteRes.success && remoteRes.stdout) {
    remoteUrl = remoteRes.stdout.trim();
  }

  // Run status porcelain
  const statusRes = await runGit(['status', '--porcelain=v1', '-b']);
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
  if (!remoteUrl || !remoteUrl.trim()) {
    return { success: false, error: 'Repository link is required' };
  }

  const cleanUrl = remoteUrl.trim();

  // If not a git repo, initialize
  const repoCheck = await runGit(['rev-parse', '--is-inside-work-tree']);
  if (!repoCheck.success || repoCheck.stdout !== 'true') {
    const initRes = await runGit(['init']);
    if (!initRes.success) return initRes;
  }

  // Check if origin already exists
  const checkRemote = await runGit(['remote', 'get-url', 'origin']);
  if (checkRemote.success) {
    await runGit(['remote', 'set-url', 'origin', cleanUrl]);
  } else {
    const addRemoteRes = await runGit(['remote', 'add', 'origin', cleanUrl]);
    if (!addRemoteRes.success) return addRemoteRes;
  }

  // Ensure branch is named main
  await runGit(['branch', '-M', 'main']);

  return { success: true, remoteUrl: cleanUrl };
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

app.on('will-quit', () => {
  if (activeUploadProc) {
    TurboEngine._killProcessTree(activeUploadProc);
    activeUploadProc = null;
  }
  TerminalService.cleanUpTerminals();
  DebugService.stopSession();
});
