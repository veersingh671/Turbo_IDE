const fs = require('fs');
const os = require('os');
const path = require('path');

const APP_FOLDER_NAME = 'Turbo IDE';

function getUserHome({ env = process.env, homedir } = {}) {
  return homedir || env.USERPROFILE || env.HOME || os.homedir();
}

/**
 * Resolves the single dedicated data root owned by Turbo IDE.
 * Never points at Arduino IDE, PlatformIO, or any other application's folder.
 *
 * Override with TURBO_IDE_DATA_DIR for tests or custom installs.
 */
function getDefaultDataRoot({ env = process.env, platform = process.platform, homedir } = {}) {
  const override = String(env.TURBO_IDE_DATA_DIR || '').trim();
  if (override) return path.resolve(override);

  const home = getUserHome({ env, homedir });
  if (platform === 'win32') {
    const localAppData = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    return path.join(localAppData, APP_FOLDER_NAME);
  }
  if (platform === 'darwin') {
    return path.join(home, 'Library', 'Application Support', APP_FOLDER_NAME);
  }
  const xdgDataHome = env.XDG_DATA_HOME || path.join(home, '.local', 'share');
  return path.join(xdgDataHome, APP_FOLDER_NAME);
}

function resolveTurboPaths({ env = process.env, platform = process.platform, homedir, dataRoot } = {}) {
  const resolvedRoot = path.resolve(dataRoot || getDefaultDataRoot({ env, platform, homedir }));
  return {
    dataRoot: resolvedRoot,
    workspaceRoot: path.join(resolvedRoot, 'workspace'),
    librariesDir: path.join(resolvedRoot, 'libraries'),
    toolchainHome: path.join(resolvedRoot, 'toolchain'),
  };
}

function ensureTurboPaths(options = {}) {
  const paths = resolveTurboPaths(options);
  for (const dir of [paths.dataRoot, paths.workspaceRoot, paths.librariesDir, paths.toolchainHome]) {
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch {}
  }
  return paths;
}

module.exports = {
  APP_FOLDER_NAME,
  getDefaultDataRoot,
  resolveTurboPaths,
  ensureTurboPaths,
};
