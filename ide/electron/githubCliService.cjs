const fs = require('node:fs');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');
const { spawn, exec, execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execAsync = promisify(exec);
const execFileAsync = promisify(execFile);

function stripAnsi(text) {
  return String(text || '')
    .replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, '')
    .replace(/\r/g, '');
}

function getDefaultWindowsGhCandidates(env = process.env, extraUserDataDir = '') {
  const localAppData = env.LOCALAPPDATA || '';
  const userProfile = env.USERPROFILE || os.homedir() || '';
  const chocoBase = env.ChocolateyInstall || 'C:\\ProgramData\\chocolatey';
  return [
    'C:\\Program Files\\GitHub CLI\\gh.exe',
    'C:\\Program Files (x86)\\GitHub CLI\\gh.exe',
    localAppData ? path.join(localAppData, 'GitHubCLI', 'bin', 'gh.exe') : '',
    localAppData ? path.join(localAppData, 'Programs', 'GitHub CLI', 'gh.exe') : '',
    userProfile ? path.join(userProfile, 'scoop', 'shims', 'gh.exe') : '',
    path.join(chocoBase, 'bin', 'gh.exe'),
    extraUserDataDir ? path.join(extraUserDataDir, 'GitHubCLI', 'bin', 'gh.exe') : '',
  ].filter(Boolean);
}

function findGhExecutable({
  env = process.env,
  platform = process.platform,
  existsSync = fs.existsSync,
  extraUserDataDir = '',
} = {}) {
  const binNames = platform === 'win32' ? ['gh.exe', 'gh.cmd'] : ['gh'];

  if (platform === 'win32') {
    for (const candidate of getDefaultWindowsGhCandidates(env, extraUserDataDir)) {
      try {
        if (existsSync(candidate)) return candidate;
      } catch {}
    }
  } else {
    for (const candidate of ['/opt/homebrew/bin/gh', '/usr/local/bin/gh', '/usr/bin/gh']) {
      try {
        if (existsSync(candidate)) return candidate;
      } catch {}
    }
  }

  const rawPath = env.PATH || env.Path || '';
  for (const dir of rawPath.split(path.delimiter).map((d) => d.trim()).filter(Boolean)) {
    for (const name of binNames) {
      const candidate = path.join(dir, name);
      try {
        if (existsSync(candidate)) return candidate;
      } catch {}
    }
  }

  return null;
}

function buildGithubEnv(baseEnv = process.env, extraUserDataDir = '') {
  const detected = findGhExecutable({ env: baseEnv, extraUserDataDir });
  const extraDirs = [
    detected ? path.dirname(detected) : '',
    'C:\\Program Files\\GitHub CLI',
    baseEnv.LOCALAPPDATA ? path.join(baseEnv.LOCALAPPDATA, 'GitHubCLI', 'bin') : '',
    baseEnv.LOCALAPPDATA ? path.join(baseEnv.LOCALAPPDATA, 'Programs', 'GitHub CLI') : '',
    extraUserDataDir ? path.join(extraUserDataDir, 'GitHubCLI', 'bin') : '',
  ].filter(Boolean);

  const existing = (baseEnv.PATH || baseEnv.Path || '').split(path.delimiter).filter(Boolean);
  const merged = Array.from(new Set([...extraDirs, ...existing])).join(path.delimiter);
  return {
    ...baseEnv,
    PATH: merged,
    Path: merged,
    GH_PAGER: 'cat',
  };
}

async function runGh(args, { cwd, env = process.env, extraUserDataDir = '' } = {}) {
  const gh = findGhExecutable({ env, extraUserDataDir });
  if (!gh) {
    return {
      success: false,
      needsGhInstall: true,
      error: 'GitHub CLI (gh) is not installed on this system.',
      stdout: '',
      stderr: '',
    };
  }
  try {
    const { stdout, stderr } = await execAsync(`"${gh}" ${args}`, {
      cwd,
      windowsHide: true,
      maxBuffer: 10 * 1024 * 1024,
      env: buildGithubEnv(env, extraUserDataDir),
    });
    return {
      success: true,
      stdout: stdout ? stdout.trim() : '',
      stderr: stderr ? stderr.trim() : '',
    };
  } catch (err) {
    return {
      success: false,
      error: err.message,
      stdout: err.stdout ? err.stdout.trim() : '',
      stderr: err.stderr ? err.stderr.trim() : '',
    };
  }
}

async function getStatus({ cwd, extraUserDataDir = '' } = {}) {
  const gh = findGhExecutable({ extraUserDataDir });
  if (!gh) {
    return {
      success: true,
      ghInstalled: false,
      ghPath: null,
      connected: false,
      account: null,
    };
  }

  const auth = await runGh('auth status', { cwd, extraUserDataDir });
  if (!auth.success) {
    return {
      success: true,
      ghInstalled: true,
      ghPath: gh,
      connected: false,
      account: null,
    };
  }

  const profile = await runGh('api user', { cwd, extraUserDataDir });
  if (!profile.success || !profile.stdout) {
    return {
      success: true,
      ghInstalled: true,
      ghPath: gh,
      connected: true,
      account: { login: 'GitHub Account' },
    };
  }

  try {
    const user = JSON.parse(profile.stdout);
    return {
      success: true,
      ghInstalled: true,
      ghPath: gh,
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
    return {
      success: true,
      ghInstalled: true,
      ghPath: gh,
      connected: true,
      account: { login: 'GitHub Account' },
    };
  }
}

async function login({ cwd, extraUserDataDir = '', onProgress, onDeviceUrl } = {}) {
  const gh = findGhExecutable({ extraUserDataDir });
  if (!gh) {
    return {
      success: false,
      needsGhInstall: true,
      error: 'GitHub CLI (gh) is not installed on this system.',
    };
  }

  return await new Promise((resolve) => {
    const child = spawn(gh, ['auth', 'login', '--hostname', 'github.com', '--git-protocol', 'https', '--web'], {
      cwd,
      shell: false,
      windowsHide: false,
      env: buildGithubEnv(process.env, extraUserDataDir),
    });

    let output = '';
    const handleOutput = (data) => {
      const text = stripAnsi(data.toString());
      output += text;
      onProgress?.(text);
      const deviceUrlMatch = text.match(/https:\/\/github\.com\/login\/device\b[^\s]*/i);
      if (deviceUrlMatch) {
        onDeviceUrl?.(deviceUrlMatch[0]);
      }
    };

    child.stdout?.on('data', handleOutput);
    child.stderr?.on('data', handleOutput);
    child.on('close', (code) => {
      if (code === 0) {
        resolve({ success: true, output });
      } else {
        resolve({ success: false, error: output || `GitHub login exited with code ${code}` });
      }
    });
    child.on('error', (err) => {
      resolve({
        success: false,
        needsGhInstall: err.code === 'ENOENT',
        error: err.message,
      });
    });
  });
}

function selectGhReleaseAsset(releaseJson, arch = process.arch) {
  const assets = Array.isArray(releaseJson?.assets) ? releaseJson.assets : [];
  const pattern = arch === 'arm64' ? /windows_arm64\.zip$/i : /windows_amd64\.zip$/i;
  return assets.find((asset) => asset?.name && pattern.test(asset.name) && asset.browser_download_url) || null;
}

function requestWithRedirects(url, { asJson = false, destPath = null, redirectsLeft = 5 } = {}) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': 'Turbo-IDE/1.2.1',
          Accept: asJson ? 'application/vnd.github+json' : '*/*',
        },
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location && redirectsLeft > 0) {
          res.resume();
          const nextUrl = new URL(res.headers.location, url).toString();
          resolve(requestWithRedirects(nextUrl, { asJson, destPath, redirectsLeft: redirectsLeft - 1 }));
          return;
        }
        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`HTTP ${status} while fetching ${url}`));
          return;
        }
        if (destPath) {
          const out = fs.createWriteStream(destPath);
          res.pipe(out);
          out.on('finish', () => {
            out.close(() => resolve(destPath));
          });
          out.on('error', (err) => {
            out.close(() => reject(err));
          });
          res.on('error', reject);
          return;
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => {
          if (asJson) {
            try {
              resolve(JSON.parse(body));
            } catch (err) {
              reject(err);
            }
          } else {
            resolve(body);
          }
        });
        res.on('error', reject);
      }
    );
    req.setTimeout(60000, () => {
      req.destroy(new Error(`Request timed out for ${url}`));
    });
    req.on('error', reject);
  });
}

async function runWingetInstall(onProgress) {
  try {
    await execFileAsync('where.exe', ['winget'], { windowsHide: true });
  } catch {
    return { available: false, success: false, error: 'winget is not available on this system.' };
  }

  onProgress?.('Installing GitHub CLI via Windows Package Manager (winget)...\n');
  return await new Promise((resolve) => {
    const child = spawn(
      'winget',
      [
        'install',
        '--id', 'GitHub.cli',
        '-e',
        '--source', 'winget',
        '--accept-package-agreements',
        '--accept-source-agreements',
      ],
      { windowsHide: true, shell: false }
    );

    let output = '';
    const emit = (chunk) => {
      const cleaned = stripAnsi(chunk.toString());
      if (!cleaned.trim()) return;
      output += cleaned;
      onProgress?.(cleaned.endsWith('\n') ? cleaned : `${cleaned}\n`);
    };

    child.stdout?.on('data', emit);
    child.stderr?.on('data', emit);
    child.on('error', (err) => resolve({ available: true, success: false, error: err.message, output }));
    child.on('close', (code) => {
      const alreadyPresent = /already installed/i.test(output);
      resolve({
        available: true,
        success: code === 0 || alreadyPresent,
        code,
        output,
      });
    });
  });
}

async function persistWindowsBinToUserPath(binDir) {
  try {
    const safeDir = binDir.replace(/'/g, "''");
    const script = [
      `$current = [Environment]::GetEnvironmentVariable('Path', 'User')`,
      `if ([string]::IsNullOrWhiteSpace($current)) { [Environment]::SetEnvironmentVariable('Path', '${safeDir}', 'User') }`,
      `elseif (($current -split ';') -notcontains '${safeDir}') { [Environment]::SetEnvironmentVariable('Path', ($current.TrimEnd(';') + ';${safeDir}'), 'User') }`,
    ].join('; ');
    await execFileAsync('powershell.exe', ['-NoProfile', '-Command', script], { windowsHide: true });
  } catch {
    // Non-fatal: Turbo IDE still resolves gh.exe directly from LocalAppData\GitHubCLI\bin
  }
}

async function installGhCli({ extraUserDataDir = '', tempDir = os.tmpdir(), onProgress } = {}) {
  const existing = findGhExecutable({ extraUserDataDir });
  if (existing) {
    return { success: true, alreadyInstalled: true, ghPath: existing };
  }

  if (process.platform !== 'win32') {
    if (process.platform === 'darwin') {
      try {
        await execFileAsync('which', ['brew']);
        onProgress?.('Installing GitHub CLI via Homebrew (brew install gh)...\n');
        await execFileAsync('brew', ['install', 'gh']);
        const installed = findGhExecutable({ extraUserDataDir });
        if (installed) {
          return { success: true, method: 'homebrew', ghPath: installed };
        }
      } catch (err) {
        return { success: false, error: `Could not install GitHub CLI automatically: ${err.message}` };
      }
    }
    return {
      success: false,
      error: 'Automatic GitHub CLI installation is supported on Windows (winget / official release). Install `gh` using your system package manager.',
    };
  }

  const wingetResult = await runWingetInstall(onProgress);
  if (wingetResult.success) {
    const detected = findGhExecutable({ extraUserDataDir });
    if (detected) {
      let version = '';
      try {
        const res = await execFileAsync(detected, ['--version'], { windowsHide: true });
        version = (res.stdout || '').split(/\r?\n/)[0]?.trim() || '';
      } catch {}
      onProgress?.(`GitHub CLI installed at ${detected}\n`);
      return { success: true, method: 'winget', ghPath: detected, version };
    }
  } else if (wingetResult.available) {
    onProgress?.(`winget install did not complete cleanly; falling back to official GitHub CLI release...\n`);
  } else {
    onProgress?.('winget not detected; downloading official GitHub CLI release...\n');
  }

  const releaseJson = await requestWithRedirects('https://api.github.com/repos/cli/cli/releases/latest', { asJson: true });
  const asset = selectGhReleaseAsset(releaseJson, process.arch);
  if (!asset) {
    throw new Error('Could not locate a Windows ZIP release asset for GitHub CLI.');
  }

  const zipPath = path.join(tempDir, asset.name);
  const installDir = path.join(process.env.LOCALAPPDATA || extraUserDataDir || os.homedir(), 'GitHubCLI');
  fs.mkdirSync(installDir, { recursive: true });

  onProgress?.(`Downloading ${asset.name}...\n`);
  await requestWithRedirects(asset.browser_download_url, { destPath: zipPath });

  onProgress?.(`Extracting ${asset.name} into ${installDir}...\n`);
  try {
    await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        `Expand-Archive -Path '${zipPath.replace(/'/g, "''")}' -DestinationPath '${installDir.replace(/'/g, "''")}' -Force`,
      ],
      { windowsHide: true }
    );
  } finally {
    fs.rmSync(zipPath, { force: true });
  }

  const binDir = path.join(installDir, 'bin');
  await persistWindowsBinToUserPath(binDir);

  const installed = findGhExecutable({ extraUserDataDir });
  if (!installed) {
    throw new Error(`GitHub CLI extracted to ${installDir}, but gh.exe was not found.`);
  }

  let version = '';
  try {
    const res = await execFileAsync(installed, ['--version'], { windowsHide: true });
    version = (res.stdout || '').split(/\r?\n/)[0]?.trim() || '';
  } catch {}
  onProgress?.(`GitHub CLI ready (${version || installed})\n`);

  return {
    success: true,
    method: 'github-release-zip',
    ghPath: installed,
    version,
  };
}

module.exports = {
  buildGithubEnv,
  findGhExecutable,
  getDefaultWindowsGhCandidates,
  getStatus,
  installGhCli,
  login,
  runGh,
  selectGhReleaseAsset,
};
