const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ideBackend', {
  openProject: () => ipcRenderer.invoke('project:open'),
  getCurrentProjectPath: () => ipcRenderer.invoke('project:getCurrentPath'),
  setProjectPath: (path) => ipcRenderer.invoke('project:setPath', path),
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

  // Git & GitHub Automation Backend
  git: {
    getStatus: () => ipcRenderer.invoke('git:status'),
    stage: (paths) => ipcRenderer.invoke('git:stage', paths),
    unstage: (paths) => ipcRenderer.invoke('git:unstage', paths),
    discard: (paths) => ipcRenderer.invoke('git:discard', paths),
    commit: (message, stageAll) => ipcRenderer.invoke('git:commit', { message, stageAll }),
    push: (branch) => ipcRenderer.invoke('git:push', { branch }),
    pull: (branch) => ipcRenderer.invoke('git:pull', { branch }),
    fetch: () => ipcRenderer.invoke('git:fetch'),
    clone: (url, destinationPath) => ipcRenderer.invoke('git:clone', { url, destinationPath }),
    connectRemote: (remoteUrl) => ipcRenderer.invoke('git:connectRemote', { remoteUrl }),
    getLog: (limit) => ipcRenderer.invoke('git:log', { limit }),
    getBranches: () => ipcRenderer.invoke('git:branches'),
    checkoutBranch: (branch, createNew) => ipcRenderer.invoke('git:checkoutBranch', { branch, createNew }),
  },
});
