const fs = require('fs');
const path = require('path');

/**
 * Strips accidental duplicated workspace-root prefixes (for example when a full
 * path inside the workspace is joined onto the workspace root or a relative
 * subfolder) while preserving legitimate relative segments.
 */
function stripDuplicatedWorkspacePrefix(rawPath, workspaceRoot) {
  const input = String(rawPath ?? '').trim().replace(/\\/g, '/');
  if (!input) return '';

  const rootNorm = path
    .resolve(workspaceRoot || '.')
    .replace(/\\/g, '/')
    .replace(/\/+$/, '');

  const isWin = process.platform === 'win32';
  const haystack = isWin ? input.toLowerCase() : input;
  const needle = isWin ? rootNorm.toLowerCase() : rootNorm;

  if (needle) {
    let lastMatch = -1;
    let searchFrom = 0;
    while (true) {
      const idx = haystack.indexOf(needle, searchFrom);
      if (idx === -1) break;
      const after = haystack[idx + needle.length];
      if (after === undefined || after === '/') {
        lastMatch = idx;
      }
      searchFrom = idx + needle.length;
    }
    if (lastMatch !== -1) {
      return input
        .slice(lastMatch + rootNorm.length)
        .replace(/^\/+/, '');
    }
  }

  return input;
}

function isTrueAbsolutePath(candidate) {
  if (process.platform === 'win32') {
    return /^[a-zA-Z]:[\\/]|^\\\\/.test(candidate);
  }
  return path.isAbsolute(candidate);
}

/**
 * Resolves a path strictly inside `workspaceRoot`, preventing path escapes and
 * duplicated workspace-root segments.
 */
function resolveWorkspaceEntry(workspaceRoot, entryPath) {
  const root = path.resolve(workspaceRoot);
  const cleaned = stripDuplicatedWorkspacePrefix(entryPath, root);

  if (isTrueAbsolutePath(cleaned)) {
    const resolvedAbs = path.resolve(cleaned);
    if (resolvedAbs !== root && !resolvedAbs.startsWith(`${root}${path.sep}`)) {
      throw new Error('Path must stay inside the active workspace');
    }
    return resolvedAbs;
  }

  const relative = cleaned.replace(/^\/+/, '');
  const fullPath = path.resolve(root, relative);
  if (fullPath !== root && !fullPath.startsWith(`${root}${path.sep}`)) {
    throw new Error('Path must stay inside the active workspace');
  }
  return fullPath;
}

/**
 * Resolves a file path for read/write operations: external absolute paths (such
 * as standalone .ino files or library examples) are preserved, while relative or
 * workspace-duplicated paths stay anchored cleanly inside `workspaceRoot`.
 */
function resolveFileOperationPath(workspaceRoot, rawFilePath) {
  const root = path.resolve(workspaceRoot);
  const input = String(rawFilePath ?? '').trim();
  if (!input) {
    throw new Error('File path is required');
  }

  const cleaned = stripDuplicatedWorkspacePrefix(input, root);
  if (cleaned !== input.replace(/\\/g, '/')) {
    return resolveWorkspaceEntry(root, cleaned);
  }
  if (isTrueAbsolutePath(input)) {
    return path.resolve(input);
  }
  return resolveWorkspaceEntry(root, cleaned);
}

/**
 * Resolves the target directory for creating a new project without nesting
 * `<projName>/<projName>` when the base folder is already an empty folder of
 * that name.
 */
function resolveNewProjectDir({
  currentWorkspacePath,
  hasActiveWorkspace,
  projName,
  location,
  existsSync = fs.existsSync,
  readdirSync = fs.readdirSync,
}) {
  const isEmptyOrMissing = (dir) => {
    try {
      return !existsSync(dir) || readdirSync(dir).length === 0;
    } catch {
      return false;
    }
  };

  if (location) {
    const base = path.resolve(location);
    if (
      path.basename(base).toLowerCase() === projName.toLowerCase() &&
      isEmptyOrMissing(base)
    ) {
      return base;
    }
    return path.join(base, projName);
  }

  const current = path.resolve(currentWorkspacePath);
  if (!hasActiveWorkspace) {
    return path.join(current, projName);
  }

  if (
    path.basename(current).toLowerCase() === projName.toLowerCase() &&
    isEmptyOrMissing(current)
  ) {
    return current;
  }

  const isCurrentWorkspaceAProject = existsSync(path.join(current, 'platformio.ini'));
  const baseDir = isCurrentWorkspaceAProject ? path.dirname(current) : current;
  return path.join(baseDir, projName);
}

module.exports = {
  stripDuplicatedWorkspacePrefix,
  resolveWorkspaceEntry,
  resolveFileOperationPath,
  resolveNewProjectDir,
};
