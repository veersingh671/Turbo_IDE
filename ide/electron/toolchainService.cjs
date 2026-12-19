const fs = require('node:fs');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

const ENV_PLATFORM_MAP = {
  esp32dev: 'espressif32',
  'esp32-s3-devkitc-1': 'espressif32',
  nodemcu32s: 'espressif32',
  esp32c3: 'espressif32',
  uno: 'atmelavr',
  nanoatmega328: 'atmelavr',
  megaatmega2560: 'atmelavr',
  pico: 'raspberrypi',
  nanorp2040connect: 'raspberrypi',
  bluepill_f103c8: 'ststm32',
};

const PLATFORM_TOOLCHAIN_SPECS = {
  espressif32: {
    platformDirs: ['espressif32'],
    compilers: [
      { packageDir: 'toolchain-xtensa-esp-elf', binary: 'xtensa-esp32-elf-g++' },
      { packageDir: 'toolchain-xtensa-esp32', binary: 'xtensa-esp32-elf-g++' },
      { packageDir: 'toolchain-riscv32-esp', binary: 'riscv32-esp-elf-g++' },
      { packageDir: 'toolchain-xtensa-esp32s3', binary: 'xtensa-esp32s3-elf-g++' },
    ],
  },
  atmelavr: {
    platformDirs: ['atmelavr'],
    compilers: [{ packageDir: 'toolchain-atmelavr', binary: 'avr-g++' }],
  },
  raspberrypi: {
    platformDirs: ['raspberrypi'],
    compilers: [
      { packageDir: 'toolchain-rp2040-earlephilhower', binary: 'arm-none-eabi-g++' },
      { packageDir: 'toolchain-gccarmnoneeabi', binary: 'arm-none-eabi-g++' },
    ],
  },
  ststm32: {
    platformDirs: ['ststm32'],
    compilers: [{ packageDir: 'toolchain-gccarmnoneeabi', binary: 'arm-none-eabi-g++' }],
  },
};

function stripAnsi(text) {
  return String(text || '')
    .replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, '')
    .replace(/\r/g, '');
}

function getPioHomeDir(env = process.env) {
  const userProfile = env.USERPROFILE || env.HOME || os.homedir() || '';
  return env.PLATFORMIO_CORE_DIR || path.join(userProfile, '.platformio');
}

function resolvePioExecutable({ env = process.env, platform = process.platform, existsSync = fs.existsSync } = {}) {
  const pioHome = getPioHomeDir(env);
  const candidates =
    platform === 'win32'
      ? [
          path.join(pioHome, 'penv', 'Scripts', 'pio.exe'),
          path.join(pioHome, 'penv', 'Scripts', 'platformio.exe'),
        ]
      : [
          path.join(pioHome, 'penv', 'bin', 'pio'),
          path.join(pioHome, 'penv', 'bin', 'platformio'),
          '/opt/homebrew/bin/pio',
          '/usr/local/bin/pio',
          '/usr/bin/pio',
        ];

  for (const candidate of candidates) {
    try {
      if (candidate && existsSync(candidate)) return candidate;
    } catch {}
  }

  const binNames = platform === 'win32' ? ['pio.exe', 'pio.cmd'] : ['pio'];
  const rawPath = env.PATH || env.Path || '';
  for (const dir of rawPath.split(path.delimiter).map((d) => d.trim()).filter(Boolean)) {
    for (const binName of binNames) {
      const candidate = path.join(dir, binName);
      try {
        if (existsSync(candidate)) return candidate;
      } catch {}
    }
  }
  return null;
}

function resolvePythonExecutable({ env = process.env, platform = process.platform, existsSync = fs.existsSync } = {}) {
  const pioHome = getPioHomeDir(env);
  const localAppData = env.LOCALAPPDATA || '';
  const candidates =
    platform === 'win32'
      ? [
          path.join(pioHome, 'penv', 'Scripts', 'python.exe'),
          localAppData ? path.join(localAppData, 'Programs', 'Python', 'Python312', 'python.exe') : '',
          localAppData ? path.join(localAppData, 'Programs', 'Python', 'Python311', 'python.exe') : '',
          localAppData ? path.join(localAppData, 'Programs', 'Python', 'Python310', 'python.exe') : '',
          'C:\\Program Files\\Python312\\python.exe',
          'C:\\Program Files\\Python311\\python.exe',
          'C:\\Program Files\\Python310\\python.exe',
        ]
      : [
          path.join(pioHome, 'penv', 'bin', 'python'),
          '/opt/homebrew/bin/python3',
          '/usr/local/bin/python3',
          '/usr/bin/python3',
        ];

  for (const candidate of candidates) {
    try {
      if (candidate && existsSync(candidate)) return candidate;
    } catch {}
  }

  const binNames = platform === 'win32' ? ['python.exe', 'python3.exe'] : ['python3', 'python'];
  const rawPath = env.PATH || env.Path || '';
  for (const dir of rawPath.split(path.delimiter).map((d) => d.trim()).filter(Boolean)) {
    if (dir.toLowerCase().includes('windowsapps')) continue;
    for (const binName of binNames) {
      const candidate = path.join(dir, binName);
      try {
        if (existsSync(candidate)) return candidate;
      } catch {}
    }
  }
  return null;
}

function hasPyserialInPenv({ env = process.env, platform = process.platform, existsSync = fs.existsSync } = {}) {
  const pioHome = getPioHomeDir(env);
  if (platform === 'win32') {
    return existsSync(path.join(pioHome, 'penv', 'Lib', 'site-packages', 'serial', '__init__.py'));
  }
  const libDir = path.join(pioHome, 'penv', 'lib');
  if (!existsSync(libDir)) return false;
  try {
    return fs.readdirSync(libDir).some((entry) =>
      existsSync(path.join(libDir, entry, 'site-packages', 'serial', '__init__.py'))
    );
  } catch {
    return false;
  }
}

function resolveTargetPlatform({
  projectDir,
  environment,
  existsSync = fs.existsSync,
  readFileSync = fs.readFileSync,
} = {}) {
  const normalizedEnv = String(environment || '').trim().toLowerCase();
  if (projectDir) {
    const iniPath = path.join(projectDir, 'platformio.ini');
    try {
      if (existsSync(iniPath)) {
        const iniText = readFileSync(iniPath, 'utf8');
        if (normalizedEnv) {
          const escaped = normalizedEnv.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const envBlock = iniText.match(new RegExp(`\\[env:${escaped}\\][\\s\\S]*?(?=\\r?\\n\\[|$)`, 'i'));
          const envPlat = envBlock?.[0]?.match(/^\s*platform\s*=\s*([^\r\n;@]+)/im)?.[1]?.trim();
          if (envPlat) return envPlat.toLowerCase();
        }
        const firstPlat = iniText.match(/^\s*platform\s*=\s*([^\r\n;@]+)/im)?.[1]?.trim();
        if (firstPlat) return firstPlat.toLowerCase();
      }
    } catch {}
  }

  if (normalizedEnv && ENV_PLATFORM_MAP[normalizedEnv]) {
    return ENV_PLATFORM_MAP[normalizedEnv];
  }
  if (normalizedEnv.includes('esp32')) return 'espressif32';
  if (normalizedEnv.includes('pico') || normalizedEnv.includes('rp2040')) return 'raspberrypi';
  if (normalizedEnv.includes('stm32') || normalizedEnv.includes('bluepill')) return 'ststm32';
  if (normalizedEnv.includes('uno') || normalizedEnv.includes('nano') || normalizedEnv.includes('mega')) {
    return 'atmelavr';
  }
  return 'espressif32';
}

function checkPlatformCompiler({
  targetPlatform,
  env = process.env,
  platform = process.platform,
  existsSync = fs.existsSync,
  readdirSync = fs.readdirSync,
} = {}) {
  const pioHome = getPioHomeDir(env);
  const platformsDir = path.join(pioHome, 'platforms');
  const packagesDir = path.join(pioHome, 'packages');
  const normalized = String(targetPlatform || 'espressif32').toLowerCase();
  const spec = PLATFORM_TOOLCHAIN_SPECS[normalized];
  const ext = platform === 'win32' ? '.exe' : '';

  let platformInstalled = false;
  try {
    if (existsSync(platformsDir)) {
      const entries = readdirSync(platformsDir);
      platformInstalled = entries.some((entry) => entry.toLowerCase().startsWith(normalized));
    }
  } catch {}

  let compilerInstalled = false;
  let compilerPath = null;
  if (spec) {
    for (const compiler of spec.compilers) {
      const candidate = path.join(packagesDir, compiler.packageDir, 'bin', `${compiler.binary}${ext}`);
      try {
        if (existsSync(candidate)) {
          compilerInstalled = true;
          compilerPath = candidate;
          break;
        }
      } catch {}
    }
  } else {
    compilerInstalled = platformInstalled;
  }

  return {
    targetPlatform: normalized,
    platformInstalled,
    compilerInstalled,
    compilerPath,
  };
}

function getToolchainStatus({
  projectDir = '',
  environment = '',
  env = process.env,
  platform = process.platform,
  existsSync = fs.existsSync,
  readFileSync = fs.readFileSync,
  readdirSync = fs.readdirSync,
} = {}) {
  const pioPath = resolvePioExecutable({ env, platform, existsSync });
  const pythonPath = resolvePythonExecutable({ env, platform, existsSync });
  const pyserialInstalled = hasPyserialInPenv({ env, platform, existsSync });
  const targetPlatform = resolveTargetPlatform({ projectDir, environment, existsSync, readFileSync });
  const platformStatus = checkPlatformCompiler({
    targetPlatform,
    env,
    platform,
    existsSync,
    readdirSync,
  });

  const pioInstalled = Boolean(pioPath);
  const ready = pioInstalled && platformStatus.platformInstalled && platformStatus.compilerInstalled;

  return {
    ready,
    pioInstalled,
    pioPath,
    pythonInstalled: Boolean(pythonPath),
    pythonPath,
    pyserialInstalled,
    ...platformStatus,
  };
}

function downloadWithRedirects(url, destPath, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'Turbo-IDE/1.2.0' } }, (res) => {
      const code = res.statusCode || 0;
      if (code >= 300 && code < 400 && res.headers.location && redirectsLeft > 0) {
        res.resume();
        const nextUrl = new URL(res.headers.location, url).toString();
        resolve(downloadWithRedirects(nextUrl, destPath, redirectsLeft - 1));
        return;
      }
      if (code < 200 || code >= 300) {
        res.resume();
        reject(new Error(`HTTP ${code} while downloading ${url}`));
        return;
      }
      const out = fs.createWriteStream(destPath);
      res.pipe(out);
      out.on('finish', () => out.close(() => resolve(destPath)));
      out.on('error', (err) => out.close(() => reject(err)));
      res.on('error', reject);
    });
    req.setTimeout(120000, () => req.destroy(new Error(`Download timed out for ${url}`)));
    req.on('error', reject);
  });
}

function spawnLogged(cmd, args, { cwd, env, onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: cwd || os.homedir(),
      windowsHide: true,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        ...(env || {}),
        PYTHONUNBUFFERED: '1',
        PYTHONIOENCODING: 'utf-8',
        NO_COLOR: '1',
      },
    });
    let output = '';
    const emit = (chunk) => {
      const cleaned = stripAnsi(chunk.toString());
      if (!cleaned) return;
      output += cleaned;
      onProgress?.(cleaned);
    };
    child.stdout?.on('data', emit);
    child.stderr?.on('data', emit);
    child.on('error', (err) => reject(err));
    child.on('close', (code) => {
      if (code === 0) resolve({ success: true, output });
      else reject(new Error(output.trim() || `${path.basename(cmd)} exited with code ${code}`));
    });
  });
}

async function ensurePythonRuntime(onProgress) {
  let python = resolvePythonExecutable();
  if (python) return python;

  if (process.platform !== 'win32') {
    throw new Error('Python 3 runtime not found. Install Python 3 using your package manager and retry.');
  }

  onProgress?.('[Setup] Python runtime not detected. Installing Python 3.11...\n');
  let wingetWorked = false;
  try {
    await execFileAsync('where.exe', ['winget'], { windowsHide: true });
    await spawnLogged(
      'winget',
      [
        'install',
        '--id', 'Python.Python.3.11',
        '-e',
        '--source', 'winget',
        '--silent',
        '--accept-package-agreements',
        '--accept-source-agreements',
      ],
      { onProgress }
    );
    wingetWorked = true;
  } catch (err) {
    onProgress?.(`[Setup] winget Python install fallback triggered (${err.message.split(/\r?\n/)[0]})...\n`);
  }

  python = resolvePythonExecutable();
  if (python) return python;

  if (!wingetWorked) {
    const installerName = process.arch === 'arm64' ? 'python-3.11.9-arm64.exe' : 'python-3.11.9-amd64.exe';
    const installerUrl = `https://www.python.org/ftp/python/3.11.9/${installerName}`;
    const installerPath = path.join(os.tmpdir(), installerName);
    onProgress?.(`[Setup] Downloading official ${installerName}...\n`);
    try {
      await downloadWithRedirects(installerUrl, installerPath);
      onProgress?.(`[Setup] Running silent Python installer...\n`);
      await execFileAsync(
        installerPath,
        ['/quiet', 'InstallAllUsers=0', 'PrependPath=1', 'Include_pip=1', 'Include_test=0'],
        { windowsHide: true }
      );
    } finally {
      fs.rmSync(installerPath, { force: true });
    }
  }

  python = resolvePythonExecutable();
  if (!python) {
    throw new Error('Python installation finished, but python.exe could not be located.');
  }
  return python;
}

async function installToolchain({ projectDir = '', environment = '', platform = '', onProgress } = {}) {
  const targetPlatform = platform || resolveTargetPlatform({ projectDir, environment });
  const pioHome = getPioHomeDir();
  const penvDir = path.join(pioHome, 'penv');
  const penvPython = path.join(
    penvDir,
    process.platform === 'win32' ? 'Scripts' : 'bin',
    process.platform === 'win32' ? 'python.exe' : 'python'
  );

  let pioExe = resolvePioExecutable();
  if (!pioExe) {
    const pythonExe = await ensurePythonRuntime(onProgress);
    const getPioScript = path.join(os.tmpdir(), 'get-platformio.py');
    onProgress?.('[Setup] Installing PlatformIO Core toolchain into ~/.platformio...\n');
    let installedViaScript = false;
    try {
      await downloadWithRedirects(
        'https://raw.githubusercontent.com/platformio/platformio-core-installer/master/get-platformio.py',
        getPioScript
      );
      await spawnLogged(pythonExe, [getPioScript], { onProgress });
      installedViaScript = true;
    } catch (scriptErr) {
      onProgress?.(`[Setup] Core installer script fallback triggered (${scriptErr.message.split(/\r?\n/)[0]})...\n`);
    } finally {
      fs.rmSync(getPioScript, { force: true });
    }

    pioExe = resolvePioExecutable();
    if (!pioExe || !installedViaScript) {
      fs.mkdirSync(pioHome, { recursive: true });
      if (!fs.existsSync(penvPython)) {
        onProgress?.('[Setup] Creating isolated Python virtual environment...\n');
        await spawnLogged(pythonExe, ['-m', 'venv', penvDir], { onProgress });
      }
      onProgress?.('[Setup] Installing PlatformIO Core & pyserial via pip...\n');
      await spawnLogged(penvPython, ['-m', 'pip', 'install', '--upgrade', 'pip', 'platformio', 'pyserial'], {
        onProgress,
      });
      pioExe = resolvePioExecutable();
    }
  }

  if (!pioExe) {
    throw new Error('PlatformIO CLI installation completed, but pio.exe could not be located.');
  }

  if (fs.existsSync(penvPython) && !hasPyserialInPenv()) {
    onProgress?.('[Setup] Installing pyserial for integrated Serial Monitor...\n');
    await spawnLogged(penvPython, ['-m', 'pip', 'install', 'pyserial'], { onProgress });
  }

  const currentPlatformCheck = checkPlatformCompiler({ targetPlatform });
  if (targetPlatform && (!currentPlatformCheck.platformInstalled || !currentPlatformCheck.compilerInstalled)) {
    onProgress?.(`[Setup] Installing ${targetPlatform} platform & compiler binaries...\n`);
    await spawnLogged(pioExe, ['pkg', 'install', '-g', '-p', targetPlatform], {
      cwd: projectDir && fs.existsSync(projectDir) ? projectDir : os.homedir(),
      onProgress,
    });
  }

  const status = getToolchainStatus({ projectDir, environment: environment || targetPlatform });
  onProgress?.(`[Setup] Toolchain setup finished (${status.ready ? 'Ready' : 'Partial'}).\n`);
  return {
    success: Boolean(status.pioInstalled && status.compilerInstalled),
    status,
  };
}

module.exports = {
  ENV_PLATFORM_MAP,
  PLATFORM_TOOLCHAIN_SPECS,
  checkPlatformCompiler,
  getPioHomeDir,
  getToolchainStatus,
  hasPyserialInPenv,
  installToolchain,
  resolvePioExecutable,
  resolvePythonExecutable,
  resolveTargetPlatform,
};
