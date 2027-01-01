const { contextBridge, ipcRenderer, clipboard } = require('electron');

contextBridge.exposeInMainWorld('ideBackend', {
  clipboard: {
    writeText: (text) => {
      clipboard.writeText(String(text ?? ''));
      return true;
    },
    readText: () => clipboard.readText(),
  },
  openProject: () => ipcRenderer.invoke('project:open'),
  openFile: () => ipcRenderer.invoke('project:openFile'),
  createProject: (params) => ipcRenderer.invoke('project:create', params),
  getCurrentProjectPath: () => ipcRenderer.invoke('project:getCurrentPath'),
  getWorkspaceInfo: () => ipcRenderer.invoke('project:getWorkspaceInfo'),
  closeWorkspace: () => ipcRenderer.invoke('project:closeWorkspace'),
  setProjectPath: (path) => ipcRenderer.invoke('project:setPath', path),
  getBoardConfig: (options) => ipcRenderer.invoke('project:getBoardConfig', options || {}),
  setBoardConfig: (config) => ipcRenderer.invoke('project:setBoard', config),
  onCliOpenTarget: (callback) => {
    const listener = (event, target) => callback(target);
    ipcRenderer.on('cli:open-target', listener);
    return () => ipcRenderer.removeListener('cli:open-target', listener);
  },
  buildProject: (env) => ipcRenderer.invoke('project:build', env),
  uploadFirmware: (env, port, uploadSpeed, options) =>
    ipcRenderer.invoke('project:upload', { env, port, uploadSpeed, ...(options || {}) }),
  cleanProject: (options) => ipcRenderer.invoke('project:clean', options || {}),
  archiveSketch: () => ipcRenderer.invoke('project:archiveSketch'),
  getBoardInfo: (port) => ipcRenderer.invoke('serial:boardInfo', port),
  uploadSslCert: () => ipcRenderer.invoke('project:uploadSslCert'),
  burnBootloader: (env, port, protocol) =>
    ipcRenderer.invoke('project:burnBootloader', { env, port, protocol }),
  exportBinary: (env) => ipcRenderer.invoke('project:exportBinary', env),
  showProjectFolder: () => ipcRenderer.invoke('project:showFolder'),
  addExistingFile: () => ipcRenderer.invoke('project:addFile'),
  convertIno: (params) => {
    // Support both legacy (inoPath, targetEnv) and modern object config
    if (typeof params === 'string') {
      return ipcRenderer.invoke('project:convertIno', { inoPath: params });
    }
    return ipcRenderer.invoke('project:convertIno', params || {});
  },
  analyzeIno: (params) => {
    if (typeof params === 'string') {
      return ipcRenderer.invoke('project:analyzeIno', { inoPath: params });
    }
    return ipcRenderer.invoke('project:analyzeIno', params || {});
  },
  openSketchDialog: () => ipcRenderer.invoke('project:openSketchDialog'),
  restoreFirmware: () => ipcRenderer.invoke('project:restoreFirmware'),
  fs: {
    readTree: (customPath) => ipcRenderer.invoke('fs:readTree', customPath),
    readDirectory: (dirPath) => ipcRenderer.invoke('fs:readDirectory', dirPath),
    readFile: (path) => ipcRenderer.invoke('fs:readFile', path),
    writeFile: (path, content) => ipcRenderer.invoke('fs:writeFile', { path, content }),
    createFile: (path, initialContent) => ipcRenderer.invoke('fs:createFile', { path, initialContent }),
    createDirectory: (path) => ipcRenderer.invoke('fs:createDirectory', path),
    rename: (from, to) => ipcRenderer.invoke('fs:rename', { from, to }),
    delete: (path) => ipcRenderer.invoke('fs:delete', path),
    reveal: (path) => ipcRenderer.invoke('fs:reveal', path),
  },
  onBuildLog: (callback) => {
    const listener = (event, data) => callback(data);
    ipcRenderer.on('project:build-log', listener);
    return () => ipcRenderer.removeListener('project:build-log', listener);
  },
  onBuildProgress: (callback) => {
    const listener = (event, data) => callback(data);
    ipcRenderer.on('project:build-progress', listener);
    return () => ipcRenderer.removeListener('project:build-progress', listener);
  },
  listSerialPorts: () => ipcRenderer.invoke('serial:list'),
  connectSerial: (port, baudRate) => ipcRenderer.invoke('serial:connect', { port, baudRate }),
  disconnectSerial: () => ipcRenderer.invoke('serial:disconnect'),
  writeSerial: (data) => ipcRenderer.invoke('serial:write', data),
  resetBoard: (port) => ipcRenderer.invoke('serial:reset', port),
  onSerialData: (callback) => {
    const listener = (event, data) => callback(data);
    ipcRenderer.on('serial:data', listener);
    return () => ipcRenderer.removeListener('serial:data', listener);
  },
  onSerialStatus: (callback) => {
    const listener = (event, status) => callback(status);
    ipcRenderer.on('serial:status', listener);
    return () => ipcRenderer.removeListener('serial:status', listener);
  },
  onSerialError: (callback) => {
    const listener = (event, err) => callback(err);
    ipcRenderer.on('serial:error', listener);
    return () => ipcRenderer.removeListener('serial:error', listener);
  },
  library: {
    list: () => ipcRenderer.invoke('library:list'),
    getFolder: () => ipcRenderer.invoke('library:getFolder'),
    openFolder: () => ipcRenderer.invoke('library:openFolder'),
    versions: (params) => ipcRenderer.invoke('library:versions', params || {}),
    searchOnline: (params) => ipcRenderer.invoke('library:searchOnline', params || {}),
    examples: (params) => ipcRenderer.invoke('library:examples', params),
    install: (params) => ipcRenderer.invoke('library:install', params),
    uninstall: (params) => ipcRenderer.invoke('library:uninstall', params),
    installZip: (params) => ipcRenderer.invoke('library:installZip', params),
    installGit: (params) => ipcRenderer.invoke('library:installGit', params),
  },
  installLibrary: (lib) => ipcRenderer.invoke('library:install', lib),
  windowMinimize: () => ipcRenderer.send('window:minimize'),
  windowMaximize: () => ipcRenderer.send('window:maximize'),
  windowResize: (widthDelta, heightDelta) => ipcRenderer.send('window:resize', { widthDelta, heightDelta }),
  windowResetSize: () => ipcRenderer.send('window:reset-size'),
  windowClose: () => ipcRenderer.send('window:close'),
  windowCloseAck: () => ipcRenderer.send('window:close-ack'),
  confirmWindowClose: () => ipcRenderer.send('window:confirm-close'),
  onWindowCloseRequested: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('window:close-requested', listener);
    return () => ipcRenderer.removeListener('window:close-requested', listener);
  },

  github: {
    status: () => ipcRenderer.invoke('github:status'),
    login: () => ipcRenderer.invoke('github:login'),
    installCli: () => ipcRenderer.invoke('github:installCli'),
    logout: () => ipcRenderer.invoke('github:logout'),
    syncSettings: (settings) => ipcRenderer.invoke('github:syncSettings', settings),
    onLoginProgress: (callback) => {
      const listener = (event, text) => callback(text);
      ipcRenderer.on('github:login-progress', listener);
      return () => ipcRenderer.removeListener('github:login-progress', listener);
    },
    onInstallProgress: (callback) => {
      const listener = (event, text) => callback(text);
      ipcRenderer.on('github:install-progress', listener);
      return () => ipcRenderer.removeListener('github:install-progress', listener);
    },
  },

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
    disconnectRemote: () => ipcRenderer.invoke('git:disconnectRemote'),
    getLog: (limit) => ipcRenderer.invoke('git:log', { limit }),
    getBranches: () => ipcRenderer.invoke('git:branches'),
    checkoutBranch: (branch, createNew) => ipcRenderer.invoke('git:checkoutBranch', { branch, createNew }),
  },

  // Fully Functional Terminal Engine
  terminal: {
    create: (options) => ipcRenderer.invoke('terminal:create', options),
    write: (id, data) => ipcRenderer.invoke('terminal:write', { id, data }),
    exec: (id, command) => ipcRenderer.invoke('terminal:exec', { id, command }),
    resize: (id, cols, rows) => ipcRenderer.invoke('terminal:resize', { id, cols, rows }),
    kill: (id) => ipcRenderer.invoke('terminal:kill', { id }),
    openExternal: (options) => ipcRenderer.invoke('terminal:openExternal', options),
    listSessions: () => ipcRenderer.invoke('terminal:listSessions'),
    getCapabilities: () => ipcRenderer.invoke('terminal:capabilities'),
    onData: (id, callback) => {
      const channel = `terminal:data:${id}`;
      const listener = (event, data) => callback(data);
      ipcRenderer.on(channel, listener);
      return () => ipcRenderer.removeListener(channel, listener);
    },
    onExit: (id, callback) => {
      const channel = `terminal:exit:${id}`;
      const listener = (event, code) => callback(code);
      ipcRenderer.on(channel, listener);
      return () => ipcRenderer.removeListener(channel, listener);
    },
  },

  // Hardware & Firmware Debug Engine
  debug: {
    getCapabilities: (env) => ipcRenderer.invoke('debug:capabilities', env),
    configureIni: (options) => ipcRenderer.invoke('debug:configureIni', options),
    inspectElf: (env) => ipcRenderer.invoke('debug:inspectElf', env),
    startSession: (options) => ipcRenderer.invoke('debug:start', options),
    stopSession: () => ipcRenderer.invoke('debug:stop'),
    sendCommand: (command) => ipcRenderer.invoke('debug:command', command),
    onEvent: (callback) => {
      const listener = (event, payload) => callback(payload);
      ipcRenderer.on('debug:event', listener);
      return () => ipcRenderer.removeListener('debug:event', listener);
    },
    onLog: (callback) => {
      const listener = (event, entry) => callback(entry);
      ipcRenderer.on('debug:log', listener);
      return () => ipcRenderer.removeListener('debug:log', listener);
    },
  },

  toolchain: {
    status: (environment) => ipcRenderer.invoke('toolchain:status', { environment }),
    install: (options) => ipcRenderer.invoke('toolchain:install', options || {}),
    onProgress: (callback) => {
      const listener = (event, text) => callback(text);
      ipcRenderer.on('toolchain:setup-progress', listener);
      return () => ipcRenderer.removeListener('toolchain:setup-progress', listener);
    },
  },

  usbDriver: {
    scan: () => ipcRenderer.invoke('usbDriver:scan'),
    install: (driverId) => ipcRenderer.invoke('usbDriver:install', { driverId }),
    onProgress: (callback) => {
      const listener = (event, text) => callback(text);
      ipcRenderer.on('usbDriver:install-progress', listener);
      return () => ipcRenderer.removeListener('usbDriver:install-progress', listener);
    },
  },
});
