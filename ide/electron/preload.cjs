const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ideBackend', {
  openProject: () => ipcRenderer.invoke('project:open'),
  buildProject: (env) => ipcRenderer.invoke('project:build', env),
  uploadFirmware: (env, port) => ipcRenderer.invoke('project:upload', { env, port }),
  cleanProject: () => ipcRenderer.invoke('project:clean'),
  listSerialPorts: () => ipcRenderer.invoke('serial:list'),
  connectSerial: (port, baudRate) => ipcRenderer.invoke('serial:connect', { port, baudRate }),
  disconnectSerial: () => ipcRenderer.invoke('serial:disconnect'),
  installLibrary: (lib) => ipcRenderer.invoke('library:install', lib),
  windowMinimize: () => ipcRenderer.send('window:minimize'),
  windowMaximize: () => ipcRenderer.send('window:maximize'),
  windowClose: () => ipcRenderer.send('window:close'),
});
