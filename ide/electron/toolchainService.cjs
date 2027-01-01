const fs = require('node:fs');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFile, execFileSync } = require('node:child_process');
const { promisify } = require('node:util');
const AppPaths = require('./appPaths.cjs');

const execFileAsync = promisify(execFile);

const ENV_PLATFORM_MAP = {
  esp32dev: 'espressif32',
  'esp32-s3-devkitc-1': 'espressif32',
  nodemcu32s: 'espressif32',
  'nodemcu-32s': 'espressif32',
  esp32c3: 'espressif32',
  'esp32-c3-devkitm-1': 'espressif32',
  'waveshare-esp32-p4': 'espressif32',
  waveshare_esp32_p4: 'espressif32',
  waveshare_p4_poe_eth: 'espressif32',
  'esp32-p4': 'espressif32',
  'esp32-p4-evboard': 'espressif32',
  esp32p4: 'espressif32',
  uno: 'atmelavr',
  nanoatmega328: 'atmelavr',
  megaatmega2560: 'atmelavr',
  pico: 'raspberrypi',
  nanorp2040connect: 'raspberrypi',
  bluepill_f103c8: 'ststm32',
};

const PLATFORM_CACHE_ENVS = {
  espressif32: ['esp32dev', 'nodemcu-32s'],
  atmelavr: ['uno', 'nanoatmega328', 'megaatmega2560'],
};

const PLATFORM_TOOLCHAIN_SPECS = {
  espressif32: {
    defaultEnv: 'esp32dev',
    platformDirs: ['espressif32'],
    frameworkDirs: ['framework-arduinoespressif32'],
    compilers: [
      { packageDir: 'toolchain-xtensa-esp-elf', binary: 'xtensa-esp32-elf-g++' },
      { packageDir: 'toolchain-xtensa-esp-elf', binary: 'xtensa-esp-elf-g++' },
      { packageDir: 'toolchain-xtensa-esp32', binary: 'xtensa-esp32-elf-g++' },
      { packageDir: 'toolchain-riscv32-esp', binary: 'riscv32-esp-elf-g++' },
      { packageDir: 'toolchain-xtensa-esp32s3', binary: 'xtensa-esp32s3-elf-g++' },
    ],
  },
  atmelavr: {
    defaultEnv: 'uno',
    platformDirs: ['atmelavr'],
    frameworkDirs: ['framework-arduino-avr'],
    compilers: [{ packageDir: 'toolchain-atmelavr', binary: 'avr-g++' }],
  },
  raspberrypi: {
    defaultEnv: 'pico',
    platformDirs: ['raspberrypi'],
    frameworkDirs: ['framework-arduinopico', 'framework-arduino-mbed'],
    compilers: [
      { packageDir: 'toolchain-rp2040-earlephilhower', binary: 'arm-none-eabi-g++' },
      { packageDir: 'toolchain-gccarmnoneeabi', binary: 'arm-none-eabi-g++' },
    ],
  },
  ststm32: {
    defaultEnv: 'bluepill_f103c8',
    platformDirs: ['ststm32'],
    frameworkDirs: ['framework-arduinoststm32'],
    compilers: [{ packageDir: 'toolchain-gccarmnoneeabi', binary: 'arm-none-eabi-g++' }],
  },
};

let activeInstallPromise = null;

function stripAnsi(text) {
  return String(text || '')
    .replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, '')
    .replace(/\r/g, '');
}

function getPioHomeDir(env = process.env) {
  if (env.PLATFORMIO_CORE_DIR && String(env.PLATFORMIO_CORE_DIR).trim()) {
    return path.resolve(String(env.PLATFORMIO_CORE_DIR).trim());
  }
  return AppPaths.resolveTurboPaths({ env }).toolchainHome;
}

function buildPioChildEnv(extraEnv = {}) {
  const mergedEnv = { ...process.env, ...extraEnv };
  return {
    ...mergedEnv,
    PLATFORMIO_CORE_DIR: getPioHomeDir(mergedEnv),
    PYTHONUNBUFFERED: '1',
    PYTHONIOENCODING: 'utf-8',
    NO_COLOR: '1',
    PLATFORMIO_SETTING_ENABLE_TELEMETRY: 'false',
    PLATFORMIO_DISABLE_PROMPTS: '1',
  };
}

function resolveBundledPythonExecutable({
  platform = process.platform,
  resourcesPath = process.resourcesPath,
  existsSync = fs.existsSync,
} = {}) {
  const exeRel = platform === 'win32'
    ? path.join('runtime', 'python', 'python.exe')
    : path.join('runtime', 'python', 'bin', 'python3');

  const candidates = [
    resourcesPath ? path.join(resourcesPath, exeRel) : '',
    path.resolve(__dirname, '..', 'build', exeRel),
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      if (existsSync(candidate)) return candidate;
    } catch {}
  }
  return null;
}

function readWindowsRegistryPath(platform = process.platform) {
  if (platform !== 'win32') return '';
  const dirs = [];
  for (const key of [
    'HKCU\\Environment',
    'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment',
  ]) {
    try {
      const out = execFileSync('reg.exe', ['query', key, '/v', 'Path'], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 3000,
      });
      const match = out.match(/Path\s+REG_(?:EXPAND_)?SZ\s+(.+)/i);
      if (match && match[1]) {
        const expanded = match[1]
          .trim()
          .replace(/%([^%]+)%/g, (_, name) => process.env[name] || `%${name}%`);
        dirs.push(expanded);
      }
    } catch {}
  }
  return dirs.join(path.delimiter);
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

  // On Windows only accept real executables (.exe). Batch shims such as pio.cmd
  // cannot be spawned directly by Node (EINVAL without a shell) and usually wrap
  // unrelated third-party installs rather than our dedicated toolchain.
  const binNames = platform === 'win32' ? ['pio.exe'] : ['pio'];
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

function resolvePythonExecutable({
  env = process.env,
  platform = process.platform,
  resourcesPath = process.resourcesPath,
  includeBundled = true,
  refreshRegistryPath = false,
  existsSync = fs.existsSync,
} = {}) {
  const pioHome = getPioHomeDir(env);
  const localAppData = env.LOCALAPPDATA || '';
  const candidates =
    platform === 'win32'
      ? [
          path.join(pioHome, 'penv', 'Scripts', 'python.exe'),
          ...(localAppData
            ? ['Python314', 'Python313', 'Python312', 'Python311', 'Python310'].map((ver) =>
                path.join(localAppData, 'Programs', 'Python', ver, 'python.exe')
              )
            : []),
          'C:\\Program Files\\Python314\\python.exe',
          'C:\\Program Files\\Python313\\python.exe',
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
  const combinedPath = [
    env.PATH || env.Path || '',
    refreshRegistryPath ? readWindowsRegistryPath(platform) : '',
  ]
    .filter(Boolean)
    .join(path.delimiter);

  for (const dir of combinedPath.split(path.delimiter).map((d) => d.trim()).filter(Boolean)) {
    if (dir.toLowerCase().includes('windowsapps')) continue;
    for (const binName of binNames) {
      const candidate = path.join(dir, binName);
      try {
        if (existsSync(candidate)) return candidate;
      } catch {}
    }
  }

  if (includeBundled) {
    const bundled = resolveBundledPythonExecutable({ platform, resourcesPath, existsSync });
    if (bundled) return bundled;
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

function hasPyserialInPython(pythonPath) {
  if (!pythonPath) return false;
  try {
    execFileSync(pythonPath, ['-c', 'import serial'], {
      stdio: 'ignore',
      timeout: 5000,
      windowsHide: true,
    });
    return true;
  } catch {
    return false;
  }
}

function normalizePlatformSpec(rawPlatform) {
  const lower = String(rawPlatform || '').trim().toLowerCase();
  if (!lower) return '';
  if (lower.includes('espressif32') || lower.includes('pioarduino')) return 'espressif32';
  if (lower.includes('espressif8266')) return 'espressif8266';
  if (lower.includes('atmelavr')) return 'atmelavr';
  if (lower.includes('raspberrypi')) return 'raspberrypi';
  if (lower.includes('ststm32')) return 'ststm32';
  return lower;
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
          if (envPlat) return normalizePlatformSpec(envPlat);
        }
        const firstPlat = iniText.match(/^\s*platform\s*=\s*([^\r\n;@]+)/im)?.[1]?.trim();
        if (firstPlat) return normalizePlatformSpec(firstPlat);
      }
    } catch {}
  }

  if (normalizedEnv && ENV_PLATFORM_MAP[normalizedEnv]) {
    return ENV_PLATFORM_MAP[normalizedEnv];
  }
  if (normalizedEnv.includes('esp32') || normalizedEnv.includes('p4')) return 'espressif32';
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
  const turboCacheDir = path.join(pioHome, 'turbo_cache');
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

  let frameworkInstalled = false;
  if (spec?.frameworkDirs?.length) {
    try {
      if (existsSync(packagesDir)) {
        const pkgEntries = readdirSync(packagesDir);
        frameworkInstalled = spec.frameworkDirs.some((fw) =>
          pkgEntries.some((entry) => entry.toLowerCase().startsWith(fw.toLowerCase()))
        );
      }
    } catch {}
  } else {
    frameworkInstalled = platformInstalled;
  }

  let turboCacheWarmed = false;
  const cacheEnvs = PLATFORM_CACHE_ENVS[normalized] || [];
  if (cacheEnvs.length > 0) {
    try {
      if (existsSync(turboCacheDir)) {
        const cacheEntries = readdirSync(turboCacheDir);
        turboCacheWarmed = cacheEntries.some((entry) => {
          if (!cacheEnvs.some((envName) => entry.startsWith(`${envName}__`))) return false;
          const dir = path.join(turboCacheDir, entry);
          return (
            existsSync(path.join(dir, 'base_metadata.json')) &&
            existsSync(path.join(dir, 'libFrameworkArduino.a')) &&
            (normalized !== 'atmelavr' || existsSync(path.join(dir, 'libFrameworkArduinoVariant.a')))
          );
        });
      }
    } catch {}
  }

  return {
    targetPlatform: normalized,
    platformInstalled,
    compilerInstalled,
    compilerPath,
    frameworkInstalled,
    turboCacheWarmed,
  };
}

function getToolchainStatus({
  projectDir = '',
  environment = '',
  env = process.env,
  platform = process.platform,
  resourcesPath = process.resourcesPath,
  includeBundledPython = true,
  checkPyserial = true,
  existsSync = fs.existsSync,
  readFileSync = fs.readFileSync,
  readdirSync = fs.readdirSync,
  pyserialProbe = hasPyserialInPython,
} = {}) {
  const pioPath = resolvePioExecutable({ env, platform, existsSync });
  const pythonPath = resolvePythonExecutable({
    env,
    platform,
    resourcesPath,
    includeBundled: includeBundledPython,
    existsSync,
  });
  const bundledPythonPath = resolveBundledPythonExecutable({ platform, resourcesPath, existsSync });
  const pyserialInstalled = checkPyserial
    ? hasPyserialInPenv({ env, platform, existsSync }) || pyserialProbe(pythonPath)
    : hasPyserialInPenv({ env, platform, existsSync });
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
    bundledPythonAvailable: Boolean(bundledPythonPath),
    pyserialInstalled,
    ...platformStatus,
  };
}

function downloadWithRedirects(url, destPath, redirectsLeft = 6) {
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
    req.setTimeout(300000, () => req.destroy(new Error(`Download timed out for ${url}`)));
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
      env: buildPioChildEnv(env),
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
  let python = resolvePythonExecutable({ refreshRegistryPath: true });
  if (python) {
    const bundled = resolveBundledPythonExecutable();
    if (bundled && path.resolve(python) === path.resolve(bundled)) {
      onProgress?.(`[Setup] Using bundled portable Python runtime (${python}).\n`);
    }
    return python;
  }

  if (process.platform !== 'win32') {
    throw new Error('Python 3 runtime not found. Install Python 3 using your package manager and retry.');
  }

  onProgress?.('[Setup] Python runtime not detected. Installing Python 3.11...\n');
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
  } catch (err) {
    onProgress?.(`[Setup] winget Python install fallback triggered (${err.message.split(/\r?\n/)[0]})...\n`);
  }

  python = resolvePythonExecutable({ refreshRegistryPath: true });
  if (python) return python;

  const installerName = process.arch === 'arm64' ? 'python-3.11.9-arm64.exe' : 'python-3.11.9-amd64.exe';
  const installerUrl = `https://www.python.org/ftp/python/3.11.9/${installerName}`;
  const installerPath = path.join(os.tmpdir(), installerName);
  onProgress?.(`[Setup] Downloading official ${installerName}...\n`);
  try {
    await downloadWithRedirects(installerUrl, installerPath);
    onProgress?.('[Setup] Running silent Python installer...\n');
    await execFileAsync(
      installerPath,
      ['/quiet', 'InstallAllUsers=0', 'PrependPath=1', 'Include_pip=1', 'Include_test=0'],
      { windowsHide: true }
    );
  } finally {
    fs.rmSync(installerPath, { force: true });
  }

  python = resolvePythonExecutable({ refreshRegistryPath: true });
  if (!python) {
    throw new Error('Python installation finished, but python.exe could not be located.');
  }
  return python;
}

function isTurboCacheEnvWarmed(pioHome, envName, family) {
  const cacheRoot = path.join(pioHome, 'turbo_cache');
  if (!fs.existsSync(cacheRoot)) return false;
  try {
    return fs.readdirSync(cacheRoot).some((entry) => {
      if (!entry.startsWith(`${envName}__`)) return false;
      const dir = path.join(cacheRoot, entry);
      return (
        fs.existsSync(path.join(dir, 'base_metadata.json')) &&
        fs.existsSync(path.join(dir, 'libFrameworkArduino.a')) &&
        (family !== 'avr' || fs.existsSync(path.join(dir, 'libFrameworkArduinoVariant.a')))
      );
    });
  } catch {
    return false;
  }
}

function prepareBootstrapProject({ bootstrapDir, targetPlatform, useEnv }) {
  const BoardManifests = require('./boardManifests.cjs');
  const InoConverter = require('./inoConverter.cjs');

  fs.mkdirSync(path.join(bootstrapDir, 'src'), { recursive: true });
  fs.mkdirSync(path.join(bootstrapDir, 'include'), { recursive: true });
  fs.mkdirSync(path.join(bootstrapDir, 'lib'), { recursive: true });

  const resolvedKey = InoConverter.resolveBoardProfileKey(useEnv);
  const profile = InoConverter.BOARD_PROFILES[resolvedKey];
  const wroteManifest = BoardManifests.ensureProjectBoardManifest(bootstrapDir, profile?.board || useEnv);

  const iniLines =
    profile && wroteManifest
      ? [
          '[platformio]',
          `default_envs = ${profile.board}`,
          'boards_dir = boards',
          '',
          ...BoardManifests.buildEnvConfigLines(profile),
          '',
        ]
      : [
          `[env:${useEnv}]`,
          `platform = ${targetPlatform}`,
          `board = ${useEnv}`,
          'framework = arduino',
          '',
        ];

  fs.writeFileSync(path.join(bootstrapDir, 'platformio.ini'), iniLines.join('\n'), 'utf8');
  fs.writeFileSync(
    path.join(bootstrapDir, 'src', 'main.cpp'),
    '#include <Arduino.h>\nvoid setup() {}\nvoid loop() {}\n',
    'utf8'
  );
}

async function seedBootstrapEnv({ pioExe, targetPlatform, useEnv, onProgress }) {
  const bootstrapDir = fs.mkdtempSync(path.join(os.tmpdir(), 'turbo-pio-seed-'));
  try {
    prepareBootstrapProject({ bootstrapDir, targetPlatform, useEnv });

    onProgress?.(`[Setup] Downloading and verifying ${targetPlatform} compiler, framework & flash tools (${useEnv})...\n`);
    await spawnLogged(pioExe, ['run', '-e', useEnv], {
      cwd: bootstrapDir,
      onProgress,
    });

    const ideDataPath = path.join(bootstrapDir, '.pio', 'build', useEnv, 'idedata.json');
    let ideDataStdout = '';
    if (!fs.existsSync(ideDataPath)) {
      try {
        const ideDataRes = await spawnLogged(pioExe, ['run', '-e', useEnv, '-t', 'idedata'], {
          cwd: bootstrapDir,
          onProgress,
        });
        ideDataStdout = ideDataRes?.output || '';
      } catch {}
    }
    try {
      const TurboEngine = require('./turboEngine.cjs');
      if (!TurboEngine.isSupported(bootstrapDir, useEnv)) {
        return false;
      }
      const engine = new TurboEngine(bootstrapDir, useEnv);
      engine.seedGlobalCacheFromBuild();
      const globalMeta = path.join(engine.globalCacheDir, 'base_metadata.json');
      if (!fs.existsSync(globalMeta)) {
        let parsed = null;
        if (fs.existsSync(ideDataPath)) {
          parsed = JSON.parse(fs.readFileSync(ideDataPath, 'utf8'));
        } else {
          const match = ideDataStdout.match(/\{"build_type"[\s\S]*?\}(?=\r?\n|$)/);
          if (match) parsed = JSON.parse(match[0]);
        }
        if (parsed && engine._isValidCachedMetadata(parsed)) {
          const normalized = engine._normalizeMetadataForProject(parsed);
          fs.mkdirSync(engine.globalCacheDir, { recursive: true });
          fs.writeFileSync(globalMeta, JSON.stringify(normalized, null, 2), 'utf8');
        }
      }
      onProgress?.(`[Setup] TurboEngine cache pre-warmed for ${useEnv} (new projects compile in ~1s).\n`);
      return true;
    } catch (cacheErr) {
      onProgress?.(`[Setup] Note: Global cache seeding skipped for ${useEnv} (${cacheErr.message}).\n`);
      return false;
    }
  } finally {
    fs.rmSync(bootstrapDir, { recursive: true, force: true });
  }
}

async function ensureExtraPlatformTools({ pioExe, targetPlatform, pioHome, onProgress, cwd }) {
  const ext = process.platform === 'win32' ? '.exe' : '';
  if (targetPlatform === 'atmelavr') {
    const avrdudeExe = path.join(pioHome, 'packages', 'tool-avrdude', `avrdude${ext}`);
    if (!fs.existsSync(avrdudeExe)) {
      try {
        onProgress?.('[Setup] Installing AVR uploader (avrdude)...\n');
        await spawnLogged(pioExe, ['pkg', 'install', '-g', '-t', 'platformio/tool-avrdude'], {
          cwd,
          onProgress,
        });
      } catch (err) {
        onProgress?.(`[Setup] Note: avrdude setup skipped (${err.message.split(/\r?\n/)[0]}).\n`);
      }
    }
  }
  const ninjaBin = path.join(pioHome, 'packages', 'tool-ninja', `ninja${ext}`);
  if (!fs.existsSync(ninjaBin)) {
    try {
      onProgress?.('[Setup] Installing Ninja parallel build tool for fastest compilation...\n');
      await spawnLogged(pioExe, ['pkg', 'install', '-g', '-t', 'platformio/tool-ninja'], {
        cwd,
        onProgress,
      });
    } catch {
      // TurboEngine falls back to built-in multi-core parallel compilation when Ninja is absent.
    }
  }
}

async function seedBootstrapProject({ pioExe, targetPlatform, environment, onProgress }) {
  const spec = PLATFORM_TOOLCHAIN_SPECS[targetPlatform] || PLATFORM_TOOLCHAIN_SPECS.espressif32;
  const normalizedEnv = String(environment || '').trim().toLowerCase();
  const mappedEnv =
    normalizedEnv === 'nodemcu32s' ? 'nodemcu-32s' : normalizedEnv;
  const useEnv =
    mappedEnv && ENV_PLATFORM_MAP[mappedEnv] === targetPlatform
      ? mappedEnv
      : spec.defaultEnv || 'esp32dev';
  const pioHome = getPioHomeDir();
  const family = targetPlatform === 'atmelavr' ? 'avr' : targetPlatform === 'espressif32' ? 'esp32' : 'other';
  const prewarmEnvs =
    targetPlatform === 'atmelavr'
      ? ['uno', 'nanoatmega328', 'megaatmega2560']
      : targetPlatform === 'espressif32'
        ? ['esp32dev', 'nodemcu-32s']
        : [];
  const envQueue = [useEnv, ...prewarmEnvs.filter((e) => e !== useEnv)];

  let anySeeded = false;
  let firstAttempt = true;
  for (const envName of envQueue) {
    const warmed = envQueue.includes(envName) && isTurboCacheEnvWarmed(pioHome, envName, family);
    if (warmed) continue;
    try {
      const seeded = await seedBootstrapEnv({ pioExe, targetPlatform, useEnv: envName, onProgress });
      if (seeded) anySeeded = true;
    } catch (err) {
      if (firstAttempt) throw err;
      onProgress?.(`[Setup] Note: cache pre-warm skipped for ${envName} (${err.message.split(/\r?\n/)[0]}).\n`);
    } finally {
      firstAttempt = false;
    }
  }
  if (anySeeded) {
    onProgress?.('[Setup] Global TurboEngine cache pre-warmed (new projects compile in ~1s).\n');
  }
}

async function runInstallToolchain({ projectDir = '', environment = '', platform = '', onProgress } = {}) {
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
    fs.mkdirSync(pioHome, { recursive: true });

    let venvInstalled = false;
    try {
      if (!fs.existsSync(penvPython)) {
        onProgress?.(`[Setup] Creating isolated PlatformIO Python environment (${penvDir})...\n`);
        await spawnLogged(pythonExe, ['-m', 'venv', penvDir], { onProgress });
      }
      if (fs.existsSync(penvPython)) {
        onProgress?.(`[Setup] Installing PlatformIO Core & pyserial into ${penvDir}...\n`);
        await spawnLogged(penvPython, ['-m', 'pip', 'install', '--upgrade', 'pip', 'platformio', 'pyserial'], {
          onProgress,
        });
        venvInstalled = Boolean(resolvePioExecutable());
      }
    } catch (venvErr) {
      onProgress?.(`[Setup] Isolated venv install fallback triggered (${venvErr.message.split(/\r?\n/)[0]})...\n`);
    }

    pioExe = resolvePioExecutable();
    if (!pioExe || !venvInstalled) {
      const getPioScript = path.join(os.tmpdir(), 'get-platformio.py');
      onProgress?.('[Setup] Running PlatformIO Core bootstrap script...\n');
      try {
        await downloadWithRedirects(
          'https://raw.githubusercontent.com/platformio/platformio-core-installer/master/get-platformio.py',
          getPioScript
        );
        await spawnLogged(pythonExe, [getPioScript], { onProgress });
      } finally {
        fs.rmSync(getPioScript, { force: true });
      }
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

  const serialPython = resolvePythonExecutable({ refreshRegistryPath: true });
  if (serialPython && !hasPyserialInPython(serialPython)) {
    onProgress?.('[Setup] Installing pyserial for integrated Serial Monitor...\n');
    try {
      await spawnLogged(serialPython, ['-m', 'pip', 'install', 'pyserial'], { onProgress });
    } catch (pyserialErr) {
      onProgress?.(
        `[Setup] Note: pyserial setup skipped (${pyserialErr.message.split(/\r?\n/)[0]}).\n`
      );
    }
  }

  const currentPlatformCheck = checkPlatformCompiler({ targetPlatform });
  if (targetPlatform && !currentPlatformCheck.platformInstalled) {
    onProgress?.(`[Setup] Installing ${targetPlatform} platform definition...\n`);
    await spawnLogged(pioExe, ['pkg', 'install', '-g', '-p', targetPlatform], {
      cwd: projectDir && fs.existsSync(projectDir) ? projectDir : os.homedir(),
      onProgress,
    });
  }

  const postPlatformCheck = checkPlatformCompiler({ targetPlatform });
  const prewarmFamily = targetPlatform === 'atmelavr' ? 'avr' : targetPlatform === 'espressif32' ? 'esp32' : 'other';
  const prewarmTargets = PLATFORM_CACHE_ENVS[targetPlatform] || [];
  const allPrewarmed =
    prewarmTargets.length === 0 ||
    prewarmTargets.every((envName) => isTurboCacheEnvWarmed(pioHome, envName, prewarmFamily));
  const turboCacheReady =
    prewarmTargets.length === 0 || postPlatformCheck.turboCacheWarmed;
  const needsBootstrapSeed =
    !postPlatformCheck.compilerInstalled ||
    !postPlatformCheck.frameworkInstalled ||
    !turboCacheReady ||
    !allPrewarmed;

  if (needsBootstrapSeed) {
    await seedBootstrapProject({
      pioExe,
      targetPlatform,
      environment,
      onProgress,
    });
  }

  await ensureExtraPlatformTools({
    pioExe,
    targetPlatform,
    pioHome,
    onProgress,
    cwd: projectDir && fs.existsSync(projectDir) ? projectDir : os.homedir(),
  });

  const status = getToolchainStatus({ projectDir, environment: environment || targetPlatform });
  onProgress?.(`[Setup] Toolchain setup finished (${status.ready ? 'Ready' : 'Partial'}).\n`);
  return {
    success: Boolean(status.pioInstalled && status.compilerInstalled),
    status,
  };
}

function installToolchain(options = {}) {
  if (activeInstallPromise) {
    return activeInstallPromise;
  }
  activeInstallPromise = runInstallToolchain(options).finally(() => {
    activeInstallPromise = null;
  });
  return activeInstallPromise;
}

module.exports = {
  ENV_PLATFORM_MAP,
  PLATFORM_TOOLCHAIN_SPECS,
  buildPioChildEnv,
  checkPlatformCompiler,
  getPioHomeDir,
  getToolchainStatus,
  hasPyserialInPenv,
  hasPyserialInPython,
  installToolchain,
  prepareBootstrapProject,
  readWindowsRegistryPath,
  resolveBundledPythonExecutable,
  resolvePioExecutable,
  resolvePythonExecutable,
  resolveTargetPlatform,
};
