const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow = null;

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
  return result.filePaths[0];
});

ipcMain.handle('project:build', async (event, env) => {
  return { success: true, env: env || 'esp32dev' };
});

ipcMain.handle('project:upload', async (event, { env, port }) => {
  return { success: true, env: env || 'esp32dev', port: port || 'COM5' };
});

ipcMain.handle('project:clean', async () => {
  return { success: true };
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
