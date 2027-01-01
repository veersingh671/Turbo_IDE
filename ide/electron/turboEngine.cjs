const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile, execFileSync } = require('child_process');
const { promisify } = require('util');
const LibraryService = require('./libraryService.cjs');
const ToolchainService = require('./toolchainService.cjs');
const AppPaths = require('./appPaths.cjs');

const execFileAsync = promisify(execFile);

const ESP32_TURBO_ENVS = new Set([
  'esp32dev',
  'nodemcu-32s',
  'nodemcu32s',
  'esp32-s3-devkitc-1',
  'esp32-c3-devkitm-1',
  'waveshare-esp32-p4',
]);
const AVR_TURBO_ENVS = new Set(['uno', 'nanoatmega328', 'megaatmega2560']);
const SUPPORTED_TURBO_ENVS = new Set([...ESP32_TURBO_ENVS, ...AVR_TURBO_ENVS]);
const RISCV_ESP_CHIPS = new Set(['esp32c3', 'esp32c6', 'esp32h2', 'esp32p4']);

class TurboEngine {
  static _parseEnvOptionsFromIni(iniText, env = '') {
    const options = {};
    if (!iniText) return { hasSection: false, options };
    const target = `env:${String(env || '').trim().toLowerCase()}`;
    let currentSection = '';
    let activeKey = '';
    let hasSection = false;
    for (const rawLine of String(iniText).split(/\r?\n/)) {
      const line = rawLine.replace(/[;#].*$/, '');
      if (!line.trim()) continue;
      const secMatch = line.match(/^\s*\[([^\]]+)\]\s*$/);
      if (secMatch) {
        currentSection = secMatch[1].trim().toLowerCase();
        activeKey = '';
        if (currentSection === target) hasSection = true;
        continue;
      }
      if (currentSection !== target) continue;
      const keyMatch = line.match(/^\s*([A-Za-z0-9_.-]+)\s*=\s*(.*)$/);
      if (keyMatch) {
        activeKey = keyMatch[1].toLowerCase();
        options[activeKey] = keyMatch[2].trim();
      } else if (activeKey && /^\s+/.test(rawLine)) {
        options[activeKey] = `${options[activeKey] || ''}\n${rawLine.trim()}`.trim();
      }
    }
    return { hasSection, options };
  }

  static _readBoardManifest(projectDir, pioHome, family = 'esp32', boardId = '') {
    const cleanBoard = String(boardId || '').trim();
    if (!cleanBoard) return null;
    const platformName = family === 'avr' ? 'atmelavr' : 'espressif32';
    const candidates = [
      projectDir ? path.join(projectDir, 'boards', `${cleanBoard}.json`) : '',
      pioHome ? path.join(pioHome, 'platforms', platformName, 'boards', `${cleanBoard}.json`) : '',
    ].filter(Boolean);
    for (const candidate of candidates) {
      try {
        if (fs.existsSync(candidate)) {
          return JSON.parse(fs.readFileSync(candidate, 'utf8'));
        }
      } catch {}
    }
    return null;
  }

  static _inspectIniEnvironment(projectDir, env = 'esp32dev', pioHome = '') {
    const normalizedEnv = String(env || 'esp32dev').trim().toLowerCase();
    const iniPath = projectDir ? path.join(projectDir, 'platformio.ini') : '';
    let iniText = '';
    try {
      if (iniPath && fs.existsSync(iniPath)) {
        iniText = fs.readFileSync(iniPath, 'utf8');
      }
    } catch {
      iniText = '';
    }
    const { hasSection, options } = TurboEngine._parseEnvOptionsFromIni(iniText, normalizedEnv);
    if (options.extra_scripts || (!hasSection && /^\s*extra_scripts\s*=/m.test(iniText))) {
      return { supported: false, family: null, chip: null, board: options.board || '', options, boardManifest: null };
    }
    const framework = String(options.framework || '').trim().toLowerCase();
    if (framework && !/\barduino\b/.test(framework)) {
      return { supported: false, family: null, chip: null, board: options.board || '', options, boardManifest: null };
    }

    const platform = String(options.platform || '').trim().toLowerCase();
    let family = null;
    if (hasSection && platform) {
      if (/\batmelavr\b/.test(platform)) family = 'avr';
      else if (/\bespressif32\b/.test(platform)) family = 'esp32';
      else return { supported: false, family: null, chip: null, board: options.board || '', options, boardManifest: null };
    } else if (AVR_TURBO_ENVS.has(normalizedEnv)) {
      family = 'avr';
    } else if (ESP32_TURBO_ENVS.has(normalizedEnv)) {
      family = 'esp32';
    }

    if (!family) {
      return { supported: false, family: null, chip: null, board: options.board || '', options, boardManifest: null };
    }

    const board = String(options.board || '').trim() || normalizedEnv;
    const boardManifest = TurboEngine._readBoardManifest(projectDir, pioHome, family, board);
    const chip =
      family === 'avr'
        ? 'avr'
        : TurboEngine._resolveEspChip(
            normalizedEnv,
            options['board_build.mcu'] || boardManifest?.build?.mcu || (/\besp32\b/i.test(board) ? board : '')
          );
    return { supported: true, family, chip, board, options, boardManifest };
  }

  static _resolveEspChip(env = '', mcu = '', board = '') {
    const m = String(mcu || '').trim().toLowerCase();
    if (/^esp32[a-z0-9]*$/.test(m)) return m;
    const e = `${String(env || '')} ${String(board || '')}`.trim().toLowerCase();
    if (e.includes('esp32-p4') || e.includes('esp32p4')) return 'esp32p4';
    if (e.includes('esp32-s3') || e.includes('esp32s3')) return 'esp32s3';
    if (e.includes('esp32-s2') || e.includes('esp32s2')) return 'esp32s2';
    if (e.includes('esp32-c3') || e.includes('esp32c3')) return 'esp32c3';
    if (e.includes('esp32-c6') || e.includes('esp32c6')) return 'esp32c6';
    if (e.includes('esp32-h2') || e.includes('esp32h2')) return 'esp32h2';
    return 'esp32';
  }
  /**
   * Resolves the Arduino-ESP32 v3 / pioarduino libs directory across both
   * `framework-arduinoespressif32-<chip>-libs` (flat) and legacy
   * `framework-arduinoespressif32-libs/<chip>` layouts.
   */
  static _resolveV3LibsBase(pioPackages, chip = 'esp32') {
    const candidates = [
      path.join(pioPackages, `framework-arduinoespressif32-${chip}-libs`),
      path.join(pioPackages, `framework-arduinoespressif32-${chip}-libs`, chip),
      path.join(pioPackages, 'framework-arduinoespressif32-libs', chip),
      path.join(pioPackages, 'framework-arduinoespressif32-libs'),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(path.join(candidate, 'flags', 'ld_flags'))) {
        return candidate;
      }
    }
    for (const candidate of candidates) {
      if (fs.existsSync(path.join(candidate, 'include')) || fs.existsSync(path.join(candidate, 'lib'))) {
        return candidate;
      }
    }
    return null;
  }

  static _readArduinoFrameworkTag(pioPackages, family = 'esp32', chip = 'esp32') {
    if (family === 'avr') {
      const pkgPath = path.join(pioPackages, 'framework-arduino-avr', 'package.json');
      if (fs.existsSync(pkgPath)) {
        try {
          const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
          if (pkg && pkg.version) {
            return 'fw-' + String(pkg.version).replace(/[^a-zA-Z0-9._-]/g, '_');
          }
        } catch {}
      }
      return 'avr';
    }
    const pkgPath = path.join(pioPackages, 'framework-arduinoespressif32', 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        if (pkg && pkg.version) {
          return 'fw-' + String(pkg.version).replace(/[^a-zA-Z0-9._-]/g, '_');
        }
      } catch {}
    }
    if (TurboEngine._resolveV3LibsBase(pioPackages, chip || 'esp32')) {
      return 'v3';
    }
    return 'v2';
  }

  static _findDefaultToolchain(pioPackages, family = 'esp32', chip = 'esp32') {
    const ext = process.platform === 'win32' ? '.exe' : '';
    if (family === 'avr') {
      const binDir = path.join(pioPackages, 'toolchain-atmelavr', 'bin');
      const mk = (name) => path.join(binDir, `${name}${ext}`);
      return {
        gxxExe: mk('avr-g++'),
        gccExe: mk('avr-gcc'),
        sizeExe: mk('avr-size'),
        objcopyExe: mk('avr-objcopy'),
        arExe: mk('avr-gcc-ar'),
      };
    }
    const normalizedChip = String(chip || 'esp32').trim().toLowerCase();
    if (RISCV_ESP_CHIPS.has(normalizedChip)) {
      const binDir = path.join(pioPackages, 'toolchain-riscv32-esp', 'bin');
      return {
        gxxExe: path.join(binDir, `riscv32-esp-elf-g++${ext}`),
        gccExe: path.join(binDir, `riscv32-esp-elf-gcc${ext}`),
        sizeExe: path.join(binDir, `riscv32-esp-elf-size${ext}`),
        objcopyExe: path.join(binDir, `riscv32-esp-elf-objcopy${ext}`),
      };
    }
    const v3LibsExist = Boolean(TurboEngine._resolveV3LibsBase(pioPackages, normalizedChip));
    const candidates = v3LibsExist
      ? ['toolchain-xtensa-esp-elf', 'toolchain-xtensa-esp32']
      : ['toolchain-xtensa-esp32', 'toolchain-xtensa-esp-elf'];
    const prefixes =
      normalizedChip === 'esp32s3'
        ? ['xtensa-esp32s3-elf', 'xtensa-esp-elf']
        : normalizedChip === 'esp32s2'
          ? ['xtensa-esp32s2-elf', 'xtensa-esp-elf']
          : ['xtensa-esp32-elf', 'xtensa-esp-elf'];

    for (const tcName of candidates) {
      const binDir = path.join(pioPackages, tcName, 'bin');
      for (const prefix of prefixes) {
        const gxxExe = path.join(binDir, `${prefix}-g++${ext}`);
        const gccExe = path.join(binDir, `${prefix}-gcc${ext}`);
        const sizeExe = path.join(binDir, `${prefix}-size${ext}`);
        if (fs.existsSync(gxxExe) && fs.existsSync(gccExe) && fs.existsSync(sizeExe)) {
          return {
            gxxExe,
            gccExe,
            sizeExe,
            objcopyExe: path.join(binDir, `${prefix}-objcopy${ext}`),
          };
        }
      }
    }

    const fallbackBin = path.join(pioPackages, candidates[0], 'bin');
    return {
      gxxExe: path.join(fallbackBin, `xtensa-esp32-elf-g++${ext}`),
      gccExe: path.join(fallbackBin, `xtensa-esp32-elf-gcc${ext}`),
      sizeExe: path.join(fallbackBin, `xtensa-esp32-elf-size${ext}`),
      objcopyExe: path.join(fallbackBin, `xtensa-esp32-elf-objcopy${ext}`),
    };
  }

  static _findAvrdude(pioHome, pioPackages) {
    const names = process.platform === 'win32' ? ['avrdude.exe'] : ['avrdude'];
    const dirs = [
      path.join(pioPackages, 'tool-avrdude'),
      path.join(pioPackages, 'tool-avrdude', 'bin'),
    ];
    try {
      for (const entry of fs.readdirSync(pioPackages, { withFileTypes: true })) {
        if (entry.isDirectory() && entry.name.toLowerCase().startsWith('tool-avrdude')) {
          dirs.push(path.join(pioPackages, entry.name));
          dirs.push(path.join(pioPackages, entry.name, 'bin'));
        }
      }
    } catch {}
    const rawPath = process.env.PATH || process.env.Path || '';
    for (const dir of rawPath.split(path.delimiter).map((d) => d.trim()).filter(Boolean)) {
      dirs.push(dir);
    }

    let exe = null;
    for (const dir of dirs) {
      for (const name of names) {
        const candidate = path.join(dir, name);
        try {
          if (fs.existsSync(candidate)) {
            exe = candidate;
            break;
          }
        } catch {}
      }
      if (exe) break;
    }
    if (!exe) return null;

    const confCandidates = [
      path.join(pioPackages, 'tool-avrdude', 'avrdude.conf'),
      path.join(pioPackages, 'tool-avrdude', 'etc', 'avrdude.conf'),
      path.join(pioHome, 'packages', 'tool-avrdude', 'avrdude.conf'),
      path.join(path.dirname(exe), 'avrdude.conf'),
      path.join(path.dirname(exe), '..', 'etc', 'avrdude.conf'),
    ];
    let conf = null;
    for (const candidate of confCandidates) {
      try {
        if (fs.existsSync(candidate)) {
          conf = candidate;
          break;
        }
      } catch {}
    }
    return { exe, conf };
  }

  static _findNinjaExecutable(pioPackages) {
    const ext = process.platform === 'win32' ? '.exe' : '';
    const pioNinja = path.join(pioPackages, 'tool-ninja', `ninja${ext}`);
    if (fs.existsSync(pioNinja)) return pioNinja;

    const rawPath = process.env.PATH || process.env.Path || '';
    for (const dir of rawPath.split(path.delimiter).map((d) => d.trim()).filter(Boolean)) {
      const candidate = path.join(dir, `ninja${ext}`);
      try {
        if (fs.existsSync(candidate)) return candidate;
      } catch {}
    }
    return null;
  }

  static _readEsptoolMajorVersion(pkgJsonPath) {
    try {
      if (!fs.existsSync(pkgJsonPath)) return null;
      const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
      const ver = String(pkg?.version || '');
      const m = ver.match(/(?:^|\.)(\d+)\./);
      if (m) return parseInt(m[1], 10);
      const lead = ver.match(/^(\d+)/);
      return lead ? parseInt(lead[1], 10) : null;
    } catch {
      return null;
    }
  }

  static _findFlasher(pioHome, pioPackages, pythonExe) {
    const ext = process.platform === 'win32' ? '.exe' : '';
    const nativeEsptool = path.join(pioPackages, 'tool-esptool', `esptool${ext}`);
    const penvEsptool = path.join(pioHome, 'penv', 'Scripts', `esptool${ext}`);
    const penvPython = path.join(pioHome, 'penv', 'Scripts', `python${ext}`);
    const esptoolPyCandidates = [
      path.join(pioPackages, 'tool-esptoolpy', 'esptool.py'),
      path.join(pioPackages, 'tool-esptool', 'esptool.py'),
    ];

    if (fs.existsSync(nativeEsptool)) {
      const major = TurboEngine._readEsptoolMajorVersion(path.join(pioPackages, 'tool-esptool', 'package.json'));
      return {
        kind: 'native',
        exe: nativeEsptool,
        isV5: major === null ? false : major >= 5,
      };
    }

    if (fs.existsSync(penvEsptool)) {
      const usePenvModule = fs.existsSync(penvPython);
      return {
        kind: usePenvModule ? 'penv-module' : 'native',
        exe: penvEsptool,
        pythonExe: usePenvModule ? penvPython : pythonExe,
        isV5: true,
      };
    }

    for (const pyScript of esptoolPyCandidates) {
      if (fs.existsSync(pyScript) && pythonExe && fs.existsSync(pythonExe)) {
        return {
          kind: 'script',
          script: pyScript,
          pythonExe,
          isV5: false,
        };
      }
    }

    return null;
  }

  constructor(projectDir, env = 'esp32dev', options = {}) {
    this.projectDir = projectDir;
    this.env = env || 'esp32dev';
    const normalizedEnv = String(this.env).trim().toLowerCase();
    this.pioHome = ToolchainService.getPioHomeDir();
    const inspected = TurboEngine._inspectIniEnvironment(projectDir, this.env, this.pioHome);
    this.family = inspected.family || (AVR_TURBO_ENVS.has(normalizedEnv) ? 'avr' : 'esp32');
    this.chip =
      this.family === 'avr'
        ? 'avr'
        : inspected.chip || TurboEngine._resolveEspChip(normalizedEnv, this._readEnvOption('board_build.mcu'));
    this.boardManifest = inspected.boardManifest || null;
    const turboPaths = AppPaths.resolveTurboPaths();
    this.managedLibDir =
      options?.managedLibDir ||
      LibraryService.resolveManagedLibDir({
        dataRoot: turboPaths.dataRoot,
        workspaceRoot: turboPaths.workspaceRoot,
      });
    this.pioPackages = path.join(this.pioHome, 'packages');
    this.cacheProfile = TurboEngine._readArduinoFrameworkTag(this.pioPackages, this.family, this.chip);
    const boardId = String(inspected.board || '').trim().toLowerCase();
    const envCacheName =
      boardId && boardId !== normalizedEnv && !SUPPORTED_TURBO_ENVS.has(normalizedEnv)
        ? `${this.env}__${boardId}`
        : this.env;
    this.globalCacheDir = path.join(this.pioHome, 'turbo_cache', `${envCacheName}__${this.cacheProfile}`);
    this.libObjCacheDir = path.join(this.globalCacheDir, 'lib_obj_cache');

    // Tools
    const ext = process.platform === 'win32' ? '.exe' : '';
    const defaultTc = TurboEngine._findDefaultToolchain(this.pioPackages, this.family, this.chip);
    this.ninjaExe = TurboEngine._findNinjaExecutable(this.pioPackages);
    this.gxxExe = defaultTc.gxxExe;
    this.gccExe = defaultTc.gccExe;
    this.sizeExe = defaultTc.sizeExe;
    this.objcopyExe = defaultTc.objcopyExe;
    this.pythonExe =
      ToolchainService.resolvePythonExecutable() ||
      path.join(this.pioHome, 'penv', 'Scripts', `python${ext}`);
    const nativeEsptool = path.join(this.pioPackages, 'tool-esptool', `esptool${ext}`);
    const penvEsptool = path.join(this.pioHome, 'penv', 'Scripts', `esptool${ext}`);
    this.nativeEsptoolExe = fs.existsSync(nativeEsptool) ? nativeEsptool : null;
    this.esptoolExe = this.nativeEsptoolExe || penvEsptool;
    this.esptoolPy = fs.existsSync(path.join(this.pioPackages, 'tool-esptoolpy', 'esptool.py'))
      ? path.join(this.pioPackages, 'tool-esptoolpy', 'esptool.py')
      : path.join(this.pioPackages, 'tool-esptool', 'esptool.py');
    this.pioExe =
      ToolchainService.resolvePioExecutable() ||
      path.join(this.pioHome, 'penv', 'Scripts', `pio${ext}`);

    this.buildDir = path.join(projectDir, '.pio', 'build', this.env);
    this.turboDir = path.join(projectDir, '.pio', 'turbo');
    if (!fs.existsSync(this.turboDir)) {
      fs.mkdirSync(this.turboDir, { recursive: true });
    }
  }

  static isSupported(projectDir, env = 'esp32dev') {
    if (!projectDir || !fs.existsSync(projectDir)) return false;

    const iniPath = path.join(projectDir, 'platformio.ini');
    if (!fs.existsSync(iniPath)) return false;

    const ext = process.platform === 'win32' ? '.exe' : '';
    const pioHome = ToolchainService.getPioHomeDir();
    const inspected = TurboEngine._inspectIniEnvironment(projectDir, env, pioHome);
    if (!inspected.supported || !inspected.family) return false;
    const { family, chip } = inspected;

    const pioPackages = path.join(pioHome, 'packages');
    const tc = TurboEngine._findDefaultToolchain(pioPackages, family, chip);
    if (family === 'avr') {
      return (
        fs.existsSync(tc.gxxExe) &&
        fs.existsSync(tc.gccExe) &&
        fs.existsSync(tc.sizeExe) &&
        fs.existsSync(tc.objcopyExe)
      );
    }
    const pythonExe = ToolchainService.resolvePythonExecutable() || path.join(pioHome, 'penv', 'Scripts', `python${ext}`);
    const flasher = TurboEngine._findFlasher(pioHome, pioPackages, pythonExe);

    return (
      fs.existsSync(tc.gxxExe) &&
      fs.existsSync(tc.gccExe) &&
      fs.existsSync(tc.sizeExe) &&
      Boolean(flasher)
    );
  }

  scanSources(dir, ext = ['.cpp', '.c']) {
    let results = [];
    if (!fs.existsSync(dir)) return results;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        results = results.concat(this.scanSources(fullPath, ext));
      } else if (ext.includes(path.extname(entry.name).toLowerCase())) {
        results.push(fullPath);
      }
    }
    return results;
  }

  /**
   * Scans a library folder for source/header files while skipping examples,
   * tests, extras, docs, CI/tooling folders, hidden folders, and nested
   * generated PlatformIO projects. Following Arduino Library Spec 1.5, when
   * a library root contains a `src/` directory, only `src/` (plus root/include
   * headers when scanning headers) is searched rather than `extras/` or `tools/`.
   */
  scanLibrarySources(dir, ext = ['.cpp', '.c']) {
    const results = [];
    const ignoredDirs = new Set([
      'examples',
      'example',
      'test',
      'tests',
      'extras',
      'extra',
      'doc',
      'docs',
      'ci',
      'scripts',
      'tools',
      'bench',
      'benchmarks',
      'fuzz',
      'fuzzing',
      'node_modules',
    ]);

    const visit = (current, isRoot) => {
      if (!current || !fs.existsSync(current)) return;
      let entries;
      try {
        entries = fs.readdirSync(current, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const fullPath = path.join(current, entry.name);
        if (entry.isDirectory()) {
          const name = entry.name;
          const lower = name.toLowerCase();
          if (name.startsWith('.') || ignoredDirs.has(lower)) continue;
          if (!isRoot) {
            try {
              if (fs.existsSync(path.join(fullPath, 'platformio.ini'))) continue;
            } catch {}
          }
          visit(fullPath, false);
        } else if (ext.includes(path.extname(entry.name).toLowerCase())) {
          results.push(fullPath);
        }
      }
    };

    const srcSubDir = path.join(dir, 'src');
    if (fs.existsSync(srcSubDir) && fs.statSync(srcSubDir).isDirectory()) {
      const wantsHeaders = ext.some((e) => e === '.h' || e === '.hpp');
      if (wantsHeaders) {
        try {
          for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (entry.isFile() && ext.includes(path.extname(entry.name).toLowerCase())) {
              results.push(path.join(dir, entry.name));
            }
          }
        } catch {}
        const incSubDir = path.join(dir, 'include');
        if (fs.existsSync(incSubDir) && fs.statSync(incSubDir).isDirectory()) {
          visit(incSubDir, false);
        }
      }
      visit(srcSubDir, false);
      return results;
    }

    visit(dir, true);
    return results;
  }

  /**
   * Scans each direct library under project lib/ independently so a library root
   * with its own platformio.ini is still compiled, while nested generated projects
   * inside it are skipped.
   */
  scanProjectLibrarySources(projectLibDir, ext = ['.cpp', '.c']) {
    const results = [];
    if (!projectLibDir || !fs.existsSync(projectLibDir)) return results;
    let entries;
    try {
      entries = fs.readdirSync(projectLibDir, { withFileTypes: true });
    } catch {
      return results;
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(projectLibDir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name.startsWith('_temp_')) continue;
        results.push(...this.scanLibrarySources(fullPath, ext));
      } else if (ext.includes(path.extname(entry.name).toLowerCase())) {
        results.push(fullPath);
      }
    }
    return results;
  }

  escapePath(p) {
    return p.replace(/\\/g, '/');
  }

  escapeNinjaPath(p) {
    return p.replace(/\\/g, '/').replace(/:/g, '$:').replace(/ /g, '$ ');
  }

  _ensureCachedFile(fileName) {
    const targetFile = path.join(this.buildDir, fileName);
    if (fs.existsSync(targetFile)) return targetFile;

    const globalCacheFile = path.join(this.globalCacheDir, fileName);
    fs.mkdirSync(this.buildDir, { recursive: true });

    if (fs.existsSync(globalCacheFile)) {
      fs.copyFileSync(globalCacheFile, targetFile);
      return targetFile;
    }

    return targetFile;
  }

  _resolveToolchain(meta) {
    const ext = process.platform === 'win32' ? '.exe' : '';
    const cxxExe = meta?.cxx_path && fs.existsSync(meta.cxx_path) ? meta.cxx_path : this.gxxExe;
    const ccExe = meta?.cc_path && fs.existsSync(meta.cc_path) ? meta.cc_path : this.gccExe;
    const binDir = path.dirname(cxxExe);
    if (this.family === 'avr') {
      const avrSize = path.join(binDir, `avr-size${ext}`);
      const avrObjcopy = path.join(binDir, `avr-objcopy${ext}`);
      return {
        cxxExe,
        ccExe,
        sizeExe: fs.existsSync(avrSize) ? avrSize : this.sizeExe,
        objcopyExe: fs.existsSync(avrObjcopy) ? avrObjcopy : this.objcopyExe,
      };
    }
    const prefixMatch = path.basename(cxxExe).match(/^(.+)-(?:g\+\+|c\+\+|gcc)(?:\.exe)?$/i);
    const inferredPrefix = prefixMatch ? prefixMatch[1] : '';
    const sizeCandidates = [
      inferredPrefix ? path.join(binDir, `${inferredPrefix}-size${ext}`) : '',
      path.join(binDir, `riscv32-esp-elf-size${ext}`),
      path.join(binDir, `xtensa-esp32s3-elf-size${ext}`),
      path.join(binDir, `xtensa-esp32-elf-size${ext}`),
      path.join(binDir, `xtensa-esp-elf-size${ext}`),
      this.sizeExe,
    ].filter(Boolean);
    const sizeExe = sizeCandidates.find((p) => fs.existsSync(p)) || this.sizeExe;
    return { cxxExe, ccExe, sizeExe, objcopyExe: this.objcopyExe };
  }

  _isV3Framework(meta) {
    if (this.family !== 'esp32') return false;
    const chip = this.chip || 'esp32';
    const v3LibsBase = TurboEngine._resolveV3LibsBase(this.pioPackages, chip);
    if (!v3LibsBase) return false;
    return Boolean(
      (meta?.includes?.build || []).some((p) => /framework-arduinoespressif32(?:-[a-z0-9]+)?-libs/i.test(String(p))) ||
      String(meta?.cxx_path || '').includes('toolchain-xtensa-esp-elf') ||
      String(meta?.cxx_path || '').includes('toolchain-riscv32-esp')
    );
  }

  ensureArduinoArchive() {
    if (this.family === 'avr') {
      this._ensureCachedFile('libFrameworkArduino.a');
      this._ensureCachedFile('libFrameworkArduinoVariant.a');
      return path.join(this.buildDir, 'libFrameworkArduino.a');
    }
    this._ensureCachedFile('bootloader.bin');
    this._ensureCachedFile('partitions.bin');
    return this._ensureCachedFile('libFrameworkArduino.a');
  }

  seedGlobalCacheFromBuild() {
    try {
      fs.mkdirSync(this.globalCacheDir, { recursive: true });
      const files =
        this.family === 'avr'
          ? ['libFrameworkArduino.a', 'libFrameworkArduinoVariant.a']
          : ['libFrameworkArduino.a', 'bootloader.bin', 'partitions.bin'];
      for (const fileName of files) {
        const src = path.join(this.buildDir, fileName);
        const dest = path.join(this.globalCacheDir, fileName);
        if (fs.existsSync(src) && !fs.existsSync(dest)) {
          fs.copyFileSync(src, dest);
        }
      }
    } catch {}
  }

  /**
   * Seeds the board's core archive + bootloader + partition table by running PlatformIO
   * on a minimal stub project (no project libraries or lib_deps), so Ninja compiles all
   * heavy project libraries in parallel instead of single-process SCons.
   */
  async seedCoreCacheWithPio({ onLog = () => {}, onProgress = () => {} } = {}) {
    if (!this.pioExe || !fs.existsSync(this.pioExe)) {
      throw new Error('PlatformIO executable not found to seed framework cache.');
    }
    const seedDir = path.join(this.turboDir, `_core_seed_${Date.now()}`);
    const srcDir = path.join(seedDir, 'src');
    const includeDir = path.join(seedDir, 'include');
    fs.mkdirSync(srcDir, { recursive: true });
    fs.mkdirSync(includeDir, { recursive: true });
    const projectBoardsDir = path.join(this.projectDir, 'boards');
    if (fs.existsSync(projectBoardsDir)) {
      fs.cpSync(projectBoardsDir, path.join(seedDir, 'boards'), { recursive: true });
    }

    const opts = this._parseIniEnvOptions();
    const envLines = [`[env:${this.env}]`];
    for (const [k, v] of Object.entries(opts)) {
      if (k === 'lib_deps' || k === 'lib_extra_dirs') continue;
      const formattedVal = String(v).replace(/\r?\n/g, '\n    ');
      envLines.push(`${k} = ${formattedVal}`);
    }
    const seedIni = [
      '[platformio]',
      `default_envs = ${this.env}`,
      ...(fs.existsSync(projectBoardsDir) ? ['boards_dir = boards'] : []),
      '',
      ...envLines,
      '',
    ].join('\n');
    fs.writeFileSync(path.join(seedDir, 'platformio.ini'), seedIni, 'utf8');
    fs.writeFileSync(path.join(srcDir, 'main.cpp'), '#include <Arduino.h>\nvoid setup() {}\nvoid loop() {}\n', 'utf8');

    onLog(`[TurboEngine] One-time framework core cache setup for "${this.env}"...`);
    onProgress(12, `Caching framework core (${this.env})...`);

    const seedBuildDir = path.join(seedDir, '.pio', 'build', this.env);
    try {
      await new Promise((resolve, reject) => {
        const proc = spawn(this.pioExe, ['run', '-e', this.env], {
          cwd: seedDir,
          windowsHide: true,
          env: ToolchainService.buildPioChildEnv(),
        });
        let errOut = '';
        proc.stdout.on('data', (d) => {
          for (const l of d.toString().split(/\r?\n/)) {
            if (/Compiling .*FrameworkArduino|Archiving .*libFrameworkArduino|Building .*bootloader|Generating partitions/i.test(l)) {
              onLog(l.trim());
            }
          }
        });
        proc.stderr.on('data', (d) => {
          errOut += d.toString();
        });
        proc.on('error', reject);
        proc.on('close', (code) => {
          if (code === 0) resolve();
          else reject(new Error(errOut.trim() || `Framework seed failed (code ${code})`));
        });
      });

      const cacheFiles =
        this.family === 'avr'
          ? ['libFrameworkArduino.a', 'libFrameworkArduinoVariant.a']
          : ['libFrameworkArduino.a', 'bootloader.bin', 'partitions.bin'];
      fs.mkdirSync(this.buildDir, { recursive: true });
      fs.mkdirSync(this.globalCacheDir, { recursive: true });
      for (const fileName of cacheFiles) {
        const built = path.join(seedBuildDir, fileName);
        if (fs.existsSync(built)) {
          fs.copyFileSync(built, path.join(this.buildDir, fileName));
          fs.copyFileSync(built, path.join(this.globalCacheDir, fileName));
        }
      }
      onLog('[TurboEngine] Framework core cached! Continuing with Flash-Speed Ninja build...');
    } finally {
      try {
        fs.rmSync(seedDir, { recursive: true, force: true });
      } catch {}
    }
  }

  _parseIniEnvOptions() {
    const options = {};
    const iniPath = path.join(this.projectDir, 'platformio.ini');
    if (!fs.existsSync(iniPath)) return options;
    try {
      const target = `env:${String(this.env || '').trim().toLowerCase()}`;
      let currentSection = '';
      let activeKey = '';
      for (const rawLine of fs.readFileSync(iniPath, 'utf8').split(/\r?\n/)) {
        const line = rawLine.replace(/[;#].*$/, '');
        if (!line.trim()) continue;
        const secMatch = line.match(/^\s*\[([^\]]+)\]\s*$/);
        if (secMatch) {
          currentSection = secMatch[1].trim().toLowerCase();
          activeKey = '';
          continue;
        }
        if (currentSection !== target) continue;
        const keyMatch = line.match(/^\s*([A-Za-z0-9_.-]+)\s*=\s*(.*)$/);
        if (keyMatch) {
          activeKey = keyMatch[1].toLowerCase();
          options[activeKey] = keyMatch[2].trim();
        } else if (activeKey && /^\s+/.test(rawLine)) {
          options[activeKey] = `${options[activeKey] || ''}\n${rawLine.trim()}`.trim();
        }
      }
    } catch {}
    return options;
  }

  _readEnvOption(key, fallback = '') {
    const options = this._parseIniEnvOptions();
    const value = options[String(key).toLowerCase()];
    return value !== undefined && value !== '' ? value : fallback;
  }

  _resolveBoardId() {
    const board = this._readEnvOption('board');
    if (board) return board.trim().toLowerCase();
    const normalized = String(this.env || '').trim().toLowerCase();
    if (normalized === 'nodemcu32s') return 'nodemcu-32s';
    if (normalized === 'esp32dev') return 'esp32dev';
    return normalized;
  }

  _normalizeMetadataForProject(meta) {
    const cloned = JSON.parse(JSON.stringify(meta));
    const srcDir = path.join(this.projectDir, 'src');
    const incDir = path.join(this.projectDir, 'include');
    const pioRoot = this.pioHome.toLowerCase();
    const projectRoot = this.projectDir.toLowerCase();
    const buildIncludes = Array.isArray(cloned.includes?.build) ? cloned.includes.build : [];
    const filteredBuild = buildIncludes.filter((p) => {
      const norm = path.normalize(String(p)).toLowerCase();
      if (norm.startsWith(pioRoot)) return true;
      if (norm.startsWith(projectRoot)) return fs.existsSync(p);
      if (/(\\|\/)(src|include)$/i.test(p)) return false;
      return fs.existsSync(p);
    });
    for (const dir of [incDir, srcDir]) {
      if (fs.existsSync(dir) && !filteredBuild.some((p) => p.toLowerCase() === dir.toLowerCase())) {
        filteredBuild.unshift(dir);
      }
    }
    cloned.includes = cloned.includes || {};
    cloned.includes.build = filteredBuild;
    if (Array.isArray(cloned.includes.compatlib)) {
      cloned.includes.compatlib = cloned.includes.compatlib.filter((p) => {
        const norm = path.normalize(String(p)).toLowerCase();
        if (norm.startsWith(pioRoot) || norm.startsWith(projectRoot)) return true;
        return fs.existsSync(p);
      });
    }
    return cloned;
  }

  _isValidCachedMetadata(meta) {
    const buildIncludes = meta?.includes?.build;
    const minBuildIncludes = this.family === 'avr' ? 2 : 10;
    if (!Array.isArray(buildIncludes) || buildIncludes.length < minBuildIncludes) return false;
    if (!Array.isArray(meta.defines) || !Array.isArray(meta.cxx_flags)) return false;
    if (meta.cxx_path) {
      if (!fs.existsSync(meta.cxx_path)) return false;
      const pioHomeNorm = path.normalize(this.pioHome).toLowerCase();
      const cxxNorm = path.normalize(String(meta.cxx_path)).toLowerCase();
      if (!cxxNorm.startsWith(pioHomeNorm) && fs.existsSync(this.gxxExe)) {
        return false;
      }
    }
    return true;
  }

  /**
   * Computes a hash of only the compiler-affecting fields in platformio.ini so
   * edits to upload_speed, monitor_speed, ports, comments, or already-local
   * lib_deps never invalidate cached toolchain metadata.
   */
  _computeIniSignature() {
    const iniPath = path.join(this.projectDir, 'platformio.ini');
    if (!fs.existsSync(iniPath)) return '';
    try {
      const ini = fs.readFileSync(iniPath, 'utf8');
      const compilerKeys = new Set([
        'platform',
        'board',
        'framework',
        'build_flags',
        'build_unflags',
        'build_type',
        'src_filter',
        'build_src_filter',
        'src_dir',
        'include_dir',
        'lib_extra_dirs',
        'lib_ignore',
        'lib_ldf_mode',
        'lib_compat_mode',
        'board_upload.flash_size',
        'board_upload.maximum_size',
        'board_upload.maximum_ram_size',
      ]);
      const relevantLines = [];
      let currentSection = '';
      let activeKey = '';
      for (const rawLine of ini.split(/\r?\n/)) {
        const stripped = rawLine.replace(/[;#].*$/, '').trimEnd();
        if (!stripped.trim()) continue;
        const secMatch = stripped.match(/^\s*\[([^\]]+)\]\s*$/);
        if (secMatch) {
          currentSection = secMatch[1].trim().toLowerCase();
          activeKey = '';
          if (currentSection === 'platformio' || currentSection === `env:${this.env.toLowerCase()}`) {
            relevantLines.push(`[${currentSection}]`);
          }
          continue;
        }
        if (currentSection && currentSection !== 'platformio' && currentSection !== `env:${this.env.toLowerCase()}`) {
          continue;
        }
        const kvMatch = stripped.match(/^\s*([a-zA-Z0-9_.-]+)\s*=\s*(.*)$/);
        if (kvMatch) {
          activeKey = kvMatch[1].toLowerCase();
          if (compilerKeys.has(activeKey) || activeKey.startsWith('board_build.')) {
            relevantLines.push(`${activeKey}=${kvMatch[2].trim()}`);
          } else if (activeKey === 'lib_deps') {
            const val = kvMatch[2].trim();
            if (val && !this._isLibDepSatisfiedLocally(val)) {
              relevantLines.push(`lib_deps=${val}`);
            }
          }
        } else if (/^\s+/.test(rawLine) && activeKey) {
          if (compilerKeys.has(activeKey) || activeKey.startsWith('board_build.')) {
            relevantLines.push(stripped.trim());
          } else if (activeKey === 'lib_deps') {
            const val = stripped.trim();
            if (val && !this._isLibDepSatisfiedLocally(val)) {
              relevantLines.push(val);
            }
          }
        }
      }
      relevantLines.push(`pioHome=${path.normalize(this.pioHome).toLowerCase()}`);
      return crypto.createHash('sha1').update(relevantLines.join('\n')).digest('hex');
    } catch {
      return '';
    }
  }

  _readLibraryManifestName(folderPath) {
    try {
      const propsFile = path.join(folderPath, 'library.properties');
      if (fs.existsSync(propsFile)) {
        const m = fs.readFileSync(propsFile, 'utf8').match(/^name=(.*)$/m);
        if (m && m[1].trim()) return m[1].trim();
      }
    } catch {}
    try {
      const jsonFile = path.join(folderPath, 'library.json');
      if (fs.existsSync(jsonFile)) {
        const manifest = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
        if (manifest?.name) return String(manifest.name).trim();
      }
    } catch {}
    return '';
  }

  _collectLibraryMatchKeys(folderPath, folderName) {
    const keys = new Set();
    const addKey = (val) => {
      const norm = String(val || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (norm.length >= 2) keys.add(norm);
    };
    addKey(folderName);
    const manifestName = this._readLibraryManifestName(folderPath);
    if (manifestName) addKey(manifestName);
    return keys;
  }

  _isLibDepSatisfiedLocally(depSpec) {
    const raw = String(depSpec || '')
      .split('@')[0]
      .trim()
      .split('/')
      .pop();
    const cleaned = String(raw || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!cleaned) return false;

    const libdepsDir = path.join(this.projectDir, '.pio', 'libdeps', this.env);
    const checkDirs = [
      path.join(this.projectDir, 'lib'),
      libdepsDir,
      this.managedLibDir,
    ].filter(Boolean);

    for (const root of checkDirs) {
      if (!fs.existsSync(root)) continue;
      try {
        const entries = fs.readdirSync(root, { withFileTypes: true });
        for (const e of entries) {
          if (!e.isDirectory() || e.name.startsWith('.') || e.name.startsWith('_temp_')) continue;
          const folderPath = path.join(root, e.name);
          const keys = this._collectLibraryMatchKeys(folderPath, e.name);
          if (keys.has(cleaned)) return true;
          const dirNorm = e.name.toLowerCase().replace(/[^a-z0-9]/g, '');
          if (new RegExp(`^${cleaned}v?\\d+$`).test(dirNorm)) return true;
        }
      } catch {}
    }
    return false;
  }

  _hasStandardEsp32Ini(options = {}) {
    return this._hasStandardIni(options);
  }

  _hasStandardIni({ allowLocalLibDeps = false } = {}) {
    const iniPath = path.join(this.projectDir, 'platformio.ini');
    if (!fs.existsSync(iniPath)) return false;
    try {
      const ini = fs.readFileSync(iniPath, 'utf8');
      const hasBoardOverrides = /^\s*(?:board_build\.|board_upload\.|build_type\s*=)/m.test(ini);
      if (hasBoardOverrides) return false;

      const libDepsMatch = /^\s*lib_deps\s*=([\s\S]*?)(?=\r?\n\[|\r?\n[a-z_]+\s*=|$)/im.exec(ini);
      if (libDepsMatch) {
        if (!allowLocalLibDeps) return false;
        const deps = libDepsMatch[1]
          .split(/\r?\n/)
          .map((s) => s.replace(/[;#].*$/, '').trim())
          .filter(Boolean);
        if (deps.some((dep) => !this._isLibDepSatisfiedLocally(dep))) {
          return false;
        }
      }

      const hasCustomFlags = /^\s*build_flags\s*=([\s\S]*?)(?=\r?\n\[|\r?\n[a-z_]+\s*=|$)/im.exec(ini);
      const extraFlags = hasCustomFlags
        ? hasCustomFlags[1]
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter((s) => s && !['-std=gnu++17', '-Iinclude', '-Isrc'].includes(s))
        : [];
      return extraFlags.length === 0;
    } catch {
      return false;
    }
  }

  hasCachedMetadata() {
    const metaPath = path.join(this.projectDir, '.pio', 'turbo_metadata.json');
    const pioIdeDataPath = path.join(this.buildDir, 'idedata.json');
    const globalBaseMeta = path.join(this.globalCacheDir, 'base_metadata.json');
    for (const candidate of [metaPath, pioIdeDataPath]) {
      if (fs.existsSync(candidate)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
          if (this._isValidCachedMetadata(parsed)) return true;
        } catch {}
      }
    }
    if (this._hasStandardIni({ allowLocalLibDeps: true }) && fs.existsSync(globalBaseMeta)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(globalBaseMeta, 'utf8'));
        if (this._isValidCachedMetadata(parsed)) return true;
      } catch {}
    }
    return false;
  }

  async ensureMetadata(onLog) {
    const metaPath = path.join(this.projectDir, '.pio', 'turbo_metadata.json');
    const iniPath = path.join(this.projectDir, 'platformio.ini');
    const globalBaseMeta = path.join(this.globalCacheDir, 'base_metadata.json');

    const iniMtime = fs.existsSync(iniPath) ? fs.statSync(iniPath).mtimeMs : 0;
    const currentSig = this._computeIniSignature();
    const pioIdeDataPath = path.join(this.buildDir, 'idedata.json');
    for (const candidatePath of [metaPath, pioIdeDataPath]) {
      if (fs.existsSync(candidatePath)) {
        try {
          const mtime = fs.statSync(candidatePath).mtimeMs;
          const parsed = JSON.parse(fs.readFileSync(candidatePath, 'utf8'));
          const sigMatches =
            candidatePath === metaPath &&
            currentSig &&
            parsed._iniSignature &&
            parsed._iniSignature === currentSig;
          if ((sigMatches || mtime >= iniMtime) && this._isValidCachedMetadata(parsed)) {
            const normalized = this._normalizeMetadataForProject(parsed);
            if (candidatePath !== metaPath || (currentSig && !parsed._iniSignature)) {
              normalized._iniSignature = currentSig;
              fs.writeFileSync(metaPath, JSON.stringify(normalized, null, 2), 'utf8');
              if (this._hasStandardIni() && !fs.existsSync(globalBaseMeta)) {
                try {
                  fs.mkdirSync(this.globalCacheDir, { recursive: true });
                  fs.writeFileSync(globalBaseMeta, JSON.stringify(normalized, null, 2), 'utf8');
                } catch {}
              }
            }
            return normalized;
          }
        } catch (e) {
          // re-generate if corrupted
        }
      }
    }

    if (this._hasStandardIni({ allowLocalLibDeps: true }) && fs.existsSync(globalBaseMeta)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(globalBaseMeta, 'utf8'));
        if (this._isValidCachedMetadata(parsed)) {
          const normalized = this._normalizeMetadataForProject(parsed);
          normalized._iniSignature = currentSig;
          fs.writeFileSync(metaPath, JSON.stringify(normalized, null, 2), 'utf8');
          return normalized;
        }
      } catch {}
    }

    onLog('[TurboEngine] Initializing toolchain configuration cache (one-time setup)...');
    let tempIniPath = '';
    if (fs.existsSync(iniPath)) {
      try {
        const rawIni = fs.readFileSync(iniPath, 'utf8');
        if (/^\s*lib_deps\s*=/im.test(rawIni)) {
          // Strip locally-satisfied lib_deps on a temporary project-conf so `pio -t idedata`
          // never fails with UnknownPackageError when the library is already installed locally.
          const lines = rawIni.split(/\r?\n/);
          const filtered = [];
          let inLibDeps = false;
          let removedAny = false;
          for (const line of lines) {
            const trimmed = line.trim();
            if (/^\s*lib_deps\s*=/i.test(line) && !/^[ \t]/.test(line)) {
              inLibDeps = true;
              const inlineVal = trimmed.slice(trimmed.indexOf('=') + 1).trim();
              if (inlineVal) {
                const kept = inlineVal
                  .split(',')
                  .map((s) => s.trim())
                  .filter((s) => s && !this._isLibDepSatisfiedLocally(s));
                if (kept.length !== inlineVal.split(',').filter((s) => s.trim()).length) {
                  removedAny = true;
                }
                filtered.push(kept.length > 0 ? `lib_deps = ${kept.join(', ')}` : 'lib_deps =');
              } else {
                filtered.push(line);
              }
              continue;
            }
            if (inLibDeps) {
              if (trimmed.startsWith('[') || (line.length > 0 && !/^[ \t]/.test(line) && trimmed.includes('='))) {
                inLibDeps = false;
                filtered.push(line);
              } else if (trimmed && !trimmed.startsWith(';') && !trimmed.startsWith('#')) {
                if (this._isLibDepSatisfiedLocally(trimmed)) {
                  removedAny = true;
                } else {
                  filtered.push(line);
                }
              } else {
                filtered.push(line);
              }
              continue;
            }
            filtered.push(line);
          }
          if (removedAny) {
            tempIniPath = path.join(this.turboDir, `_idedata_${Date.now()}.ini`);
            fs.mkdirSync(this.turboDir, { recursive: true });
            fs.writeFileSync(tempIniPath, filtered.join('\n'), 'utf8');
          }
        }
      } catch {}
    }

    return new Promise((resolve, reject) => {
      const pioArgs = ['run', '-e', this.env, '-t', 'idedata'];
      if (tempIniPath) {
        pioArgs.push('--project-conf', tempIniPath);
      }
      const proc = spawn(this.pioExe, pioArgs, {
        cwd: this.projectDir,
        windowsHide: true,
        env: ToolchainService.buildPioChildEnv(),
      });

      let stdout = '';
      let stderr = '';
      proc.stdout.on('data', (d) => { stdout += d.toString(); });
      proc.stderr.on('data', (d) => { stderr += d.toString(); });

      const cleanupTempIni = () => {
        if (tempIniPath) {
          try { fs.rmSync(tempIniPath, { force: true }); } catch {}
        }
      };

      proc.on('error', (err) => {
        cleanupTempIni();
        reject(err);
      });
      proc.on('close', (code) => {
        cleanupTempIni();
        const match = stdout.match(/\{"build_type"[\s\S]*?\}(?=\r?\n|$)/);
        if (match) {
          try {
            const data = this._normalizeMetadataForProject(JSON.parse(match[0]));
            data._iniSignature = currentSig;
            fs.writeFileSync(metaPath, JSON.stringify(data, null, 2), 'utf8');
            if (this._hasStandardIni()) {
              try {
                fs.mkdirSync(this.globalCacheDir, { recursive: true });
                fs.writeFileSync(globalBaseMeta, JSON.stringify(data, null, 2), 'utf8');
              } catch {}
            }
            onLog('[TurboEngine] Toolchain and framework configuration cached successfully.');
            resolve(data);
          } catch (err) {
            reject(new Error('Failed to parse toolchain metadata: ' + err.message));
          }
        } else {
          reject(new Error(stderr.trim() || `Failed to extract toolchain configuration metadata (code ${code}).`));
        }
      });
    });
  }

  _writeIfChanged(filePath, content) {
    try {
      if (fs.existsSync(filePath) && fs.readFileSync(filePath, 'utf8') === content) return;
    } catch {}
    fs.writeFileSync(filePath, content, 'utf8');
  }

  _appendFlagIfMissing(flags, flag) {
    return flags.includes(flag) ? flags : [...flags, flag];
  }

  /**
   * Checks global content-hash object cache for a library/source file.
   * Returns the cached `.o` path only when the file hash and every `.d` header
   * dependency still match by size and mtimeMs.
   */
  _lookupGlobalObjCache(srcFile, flagsHash) {
    try {
      const srcStat = fs.statSync(srcFile);
      const srcHash = crypto
        .createHash('sha1')
        .update(fs.readFileSync(srcFile))
        .digest('hex');
      const key = crypto
        .createHash('sha1')
        .update(`${flagsHash}\0${path.normalize(srcFile).toLowerCase()}\0${srcHash}`)
        .digest('hex');
      const metaFile = path.join(this.libObjCacheDir, `${key}.json`);
      const objFile = path.join(this.libObjCacheDir, `${key}.o`);
      if (!fs.existsSync(metaFile) || !fs.existsSync(objFile)) return null;

      const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
      if (meta.srcSize !== srcStat.size || meta.srcHash !== srcHash || !Array.isArray(meta.deps)) {
        return null;
      }
      for (const dep of meta.deps) {
        if (!dep || !dep.path || !fs.existsSync(dep.path)) return null;
        const depStat = fs.statSync(dep.path);
        if (depStat.size !== dep.size || depStat.mtimeMs !== dep.mtimeMs) {
          return null;
        }
      }
      return { objFile, metaFile, key, srcHash, srcSize: srcStat.size };
    } catch {
      return null;
    }
  }

  _saveTasksToGlobalObjCache(tasks) {
    if (!Array.isArray(tasks) || tasks.length === 0) return;
    try {
      fs.mkdirSync(this.libObjCacheDir, { recursive: true });
    } catch {
      return;
    }

    for (const task of tasks) {
      if (!task.cacheable || !task.flagsHash) continue;
      const objPath = task.obj;
      const depPath = `${objPath}.d`;
      if (!fs.existsSync(objPath) || !fs.existsSync(depPath)) continue;

      try {
        const srcStat = fs.statSync(task.src);
        const srcHash = crypto
          .createHash('sha1')
          .update(fs.readFileSync(task.src))
          .digest('hex');
        const depsList = this._parseDepfile(depPath);
        if (!depsList) continue;

        const depsMeta = [];
        let valid = true;
        for (const depFile of depsList) {
          if (!fs.existsSync(depFile)) {
            valid = false;
            break;
          }
          const st = fs.statSync(depFile);
          depsMeta.push({ path: depFile, size: st.size, mtimeMs: st.mtimeMs });
        }
        if (!valid) continue;

        const key = crypto
          .createHash('sha1')
          .update(`${task.flagsHash}\0${path.normalize(task.src).toLowerCase()}\0${srcHash}`)
          .digest('hex');
        const cachedObj = path.join(this.libObjCacheDir, `${key}.o`);
        const cachedMeta = path.join(this.libObjCacheDir, `${key}.json`);
        fs.copyFileSync(objPath, cachedObj);
        fs.writeFileSync(
          cachedMeta,
          JSON.stringify({ srcSize: srcStat.size, srcHash, deps: depsMeta }),
          'utf8'
        );
      } catch {}
    }
  }

  generateNinja(meta) {
    const projectLibDir = path.join(this.projectDir, 'lib');
    const localLibdepsDir = path.join(this.projectDir, '.pio', 'libdeps', this.env);
    const pioPackagesLower = path.normalize(this.pioPackages).toLowerCase();
    const frameworkPackageName =
      this.family === 'avr' ? 'framework-arduino-avr' : 'framework-arduinoespressif32';
    const frameworkLibsRoot = path.join(this.pioPackages, frameworkPackageName, 'libraries').toLowerCase();

    // 1. Collect project-local library include dirs and track managed / libdeps dirs separately
    const projectIncludeDirs = [];
    const projectIncludeSeen = new Set();
    const addProjectInc = (dir) => {
      if (!dir) return;
      const norm = path.normalize(dir).toLowerCase();
      if (!projectIncludeSeen.has(norm)) {
        projectIncludeSeen.add(norm);
        projectIncludeDirs.push(dir);
      }
    };

    const localLibKeys = new Set();
    const projectHeaderProbeDirs = [];
    const projectLibCompileRoots = [];
    const directProjectSources = [];
    const directProjectHeaders = [];
    const managedLibCompileDirs = [];
    const managedHeaderProbeDirs = [];
    const libDirToIncludeRoot = new Map();
    const compileDirToLibRoot = new Map();

    if (fs.existsSync(projectLibDir)) {
      try {
        for (const entry of fs.readdirSync(projectLibDir, { withFileTypes: true })) {
          if (entry.name.startsWith('.') || entry.name.startsWith('_temp_')) continue;
          const full = path.join(projectLibDir, entry.name);
          if (entry.isFile()) {
            if (/\.(cpp|cc|cxx|c|s)$/i.test(entry.name)) directProjectSources.push(full);
            else if (/\.(h|hpp|hh)$/i.test(entry.name)) directProjectHeaders.push(full);
          } else if (entry.isDirectory()) {
            for (const k of this._collectLibraryMatchKeys(full, entry.name)) {
              localLibKeys.add(k);
            }
            const srcSubDir = path.join(full, 'src');
            const incSubDir = path.join(full, 'include');
            const hasSrc = fs.existsSync(srcSubDir);
            const hasInc = fs.existsSync(incSubDir);
            const includeRoots = [full];
            if (hasSrc) includeRoots.push(srcSubDir);
            if (hasInc) includeRoots.push(incSubDir);
            libDirToIncludeRoot.set(full, includeRoots);
            compileDirToLibRoot.set(full, full);
            const headerFiles = this.scanLibrarySources(full, ['.h', '.hpp', '.hh']);
            if (headerFiles.length === 0) {
              // Headerless helper folder in project/lib/: keep compiling & including it
              addProjectInc(full);
              if (hasSrc) addProjectInc(srcSubDir);
              if (hasInc) addProjectInc(incSubDir);
              for (const sf of this.scanLibrarySources(full, ['.cpp', '.cc', '.cxx', '.c', '.s'])) {
                directProjectSources.push(sf);
              }
            } else {
              projectLibCompileRoots.push(full);
              for (const probeDir of includeRoots) {
                projectHeaderProbeDirs.push({ probeDir, compileDir: full, isProjectLocal: true });
              }
            }
          }
        }
      } catch {}
    }

    const appendLibTree = (rootDir) => {
      if (!rootDir || !fs.existsSync(rootDir)) return;
      try {
        const libEntries = fs.readdirSync(rootDir, { withFileTypes: true });
        for (const entry of libEntries) {
          if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name.startsWith('_temp_')) continue;
          const subDir = path.join(rootDir, entry.name);
          const keys = this._collectLibraryMatchKeys(subDir, entry.name);
          if (Array.from(keys).some((k) => localLibKeys.has(k))) continue;

          const srcSubDir = path.join(subDir, 'src');
          const incSubDir = path.join(subDir, 'include');
          const hasSrc = fs.existsSync(srcSubDir);
          const hasInc = fs.existsSync(incSubDir);
          const compileDir = hasSrc ? srcSubDir : subDir;
          managedLibCompileDirs.push(compileDir);
          compileDirToLibRoot.set(compileDir, subDir);
          const includeRoots = [subDir];
          if (hasSrc) includeRoots.push(srcSubDir);
          if (hasInc) includeRoots.push(incSubDir);
          libDirToIncludeRoot.set(compileDir, includeRoots);
          for (const probeDir of includeRoots) {
            managedHeaderProbeDirs.push({ probeDir, compileDir, isProjectLocal: false });
          }
        }
      } catch {}
    };

    if (fs.existsSync(localLibdepsDir)) {
      appendLibTree(localLibdepsDir);
    }
    if (this.managedLibDir && path.resolve(this.managedLibDir) !== path.resolve(projectLibDir)) {
      appendLibTree(this.managedLibDir);
    }

    // Separate SDK build includes from framework library includes so unused framework libraries
    // do not bloat GCC -I search paths.
    const sdkBuildDirs = [];
    const sdkSeen = new Set();
    const frameworkLibDirs = [];
    const libSeen = new Set();
    for (const p of [...(meta.includes.build || []), ...(meta.includes.compatlib || [])]) {
      const strP = String(p);
      const norm = path.normalize(strP).toLowerCase();
      if (norm.startsWith(pioPackagesLower)) {
        if (norm.startsWith(frameworkLibsRoot)) {
          if (!libSeen.has(norm)) {
            libSeen.add(norm);
            frameworkLibDirs.push(strP);
          }
        } else if (!sdkSeen.has(norm)) {
          sdkSeen.add(norm);
          sdkBuildDirs.push(strP);
        }
      }
    }
    for (const p of meta.includes.build || []) {
      const strP = String(p);
      const norm = path.normalize(strP).toLowerCase();
      if (!norm.startsWith(pioPackagesLower)) {
        addProjectInc(strP);
      }
    }
    frameworkLibDirs.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));

    // 2. Scan user source files (src/ and used project lib/)
    const srcDir = path.join(this.projectDir, 'src');
    const incDir = path.join(this.projectDir, 'include');
    const sourceExts = ['.cpp', '.cc', '.cxx', '.c', '.s'];
    const sources = this.scanSources(srcDir, sourceExts);
    for (const ds of directProjectSources) {
      if (!sources.includes(ds)) sources.push(ds);
    }

    // 3. Auto-detect project-local, managed & framework libraries used by the code (single-pass BFS)
    const librarySources = [];
    const usedLibDirs = new Set();
    const usedProjectLibDirs = new Set();
    const pendingHeaders = new Set();
    const checkedHeaders = new Set();
    const visitedFiles = new Set();
    const projectIncludeTokens = new Set();

    const scanFileIncludes = (filePath, { recordProjectToken = false } = {}) => {
      const norm = path.normalize(filePath).toLowerCase();
      if (visitedFiles.has(norm) || !fs.existsSync(filePath)) return;
      visitedFiles.add(norm);
      try {
        const code = fs.readFileSync(filePath, 'utf8');
        const matches = code.matchAll(/(?:#include|__has_include\s*\()\s*[<"]([^>"]+)[>"]/g);
        for (const match of matches) {
          const hdr = match[1];
          if (recordProjectToken) projectIncludeTokens.add(hdr);
          if (!checkedHeaders.has(hdr)) {
            pendingHeaders.add(hdr);
          }
        }
      } catch {}
    };

    const initialScanFiles = [
      ...sources,
      ...this.scanSources(srcDir, ['.h', '.hpp']),
      ...this.scanSources(incDir, ['.h', '.hpp']),
      ...directProjectHeaders,
    ];
    for (const filePath of initialScanFiles) {
      scanFileIncludes(filePath, { recordProjectToken: true });
    }

    const candidateLibEntries = [
      ...projectHeaderProbeDirs,
      ...managedHeaderProbeDirs,
      ...(meta.includes.compatlib || []).map((libDir) => ({ probeDir: libDir, compileDir: libDir, isProjectLocal: false })),
    ];
    const dirHeaderExistsCache = new Map();
    const libHasHeader = (probeDir, header) => {
      let cache = dirHeaderExistsCache.get(probeDir);
      if (!cache) {
        cache = new Map();
        dirHeaderExistsCache.set(probeDir, cache);
      }
      if (cache.has(header)) return cache.get(header);
      const exists = fs.existsSync(path.join(probeDir, header));
      cache.set(header, exists);
      return exists;
    };

    let hops = 0;
    while (pendingHeaders.size > 0 && hops < 8) {
      hops += 1;
      const batch = Array.from(pendingHeaders);
      pendingHeaders.clear();
      for (const header of batch) {
        checkedHeaders.add(header);
        for (const { probeDir, compileDir, isProjectLocal } of candidateLibEntries) {
          if (libHasHeader(probeDir, header)) {
            const targetSet = isProjectLocal ? usedProjectLibDirs : usedLibDirs;
            if (!targetSet.has(compileDir)) {
              targetSet.add(compileDir);
              const scanRoot = compileDirToLibRoot.get(compileDir) || compileDir;
              for (const libFile of this.scanLibrarySources(scanRoot, ['.h', '.hpp', '.hh', '.cpp', '.cc', '.cxx', '.c', '.s'])) {
                scanFileIncludes(libFile);
              }
            }
          }
        }
      }
    }

    // Add only reachable project/lib/<SubLib> sources and include roots
    if (fs.existsSync(projectLibDir)) {
      addProjectInc(projectLibDir);
    }
    for (const projLibRoot of usedProjectLibDirs) {
      const extraRoots = libDirToIncludeRoot.get(projLibRoot);
      if (extraRoots) {
        for (const r of extraRoots) addProjectInc(r);
      } else {
        addProjectInc(projLibRoot);
      }
      for (const lf of this.scanLibrarySources(projLibRoot, sourceExts)) {
        if (!sources.includes(lf)) sources.push(lf);
      }
    }

    // Collect all C/C++/asm source files from the used framework/compatlib/managed libraries
    const normSources = new Set(sources.map((s) => path.normalize(s).toLowerCase()));
    for (const libDir of usedLibDirs) {
      const libFiles = this.scanLibrarySources(libDir, ['.cpp', '.cc', '.cxx', '.c', '.s']);
      for (const lf of libFiles) {
        const normLf = path.normalize(lf).toLowerCase();
        if (!librarySources.some((item) => item.file === lf) && !normSources.has(normLf)) {
          librarySources.push({ file: lf, libDir });
        }
      }
    }

    // 4. Write minimal Windows GCC Response Files (.rsp)
    const allIncludeDirs = [];
    const incSeen = new Set();
    const pushInclude = (dir) => {
      if (!dir) return;
      const norm = path.normalize(String(dir)).toLowerCase();
      if (!incSeen.has(norm)) {
        incSeen.add(norm);
        allIncludeDirs.push(dir);
      }
    };
    for (const d of projectIncludeDirs) pushInclude(d);
    for (const d of sdkBuildDirs) pushInclude(d);
    for (const usedDir of usedLibDirs) {
      const extraRoots = libDirToIncludeRoot.get(usedDir);
      if (extraRoots) {
        for (const r of extraRoots) pushInclude(r);
      } else {
        pushInclude(usedDir);
      }
    }

    const includesRsp = allIncludeDirs.map((p) => `-I"${this.escapePath(p)}"`).join(' ');
    const definesRsp = (meta.defines || [])
      .map((d) => {
        const escaped = String(d).replace(/"/g, '\\"');
        return /\s/.test(escaped) ? `"-D${escaped}"` : `-D${escaped}`;
      })
      .join(' ');
    const cxxFlagsList =
      this.family === 'avr'
        ? [...(meta.cxx_flags || [])]
        : this._appendFlagIfMissing(meta.cxx_flags || [], '-pipe');
    const ccFlagsList =
      this.family === 'avr'
        ? [...(meta.cc_flags || [])]
        : this._appendFlagIfMissing(meta.cc_flags || [], '-pipe');
    const cxxFlagsRsp = cxxFlagsList.join(' ');
    const ccFlagsRsp = ccFlagsList.join(' ');

    const cxxContent = `${definesRsp} ${includesRsp} ${cxxFlagsRsp}`;
    const ccContent = `${definesRsp} ${includesRsp} ${ccFlagsRsp}`;
    const cxxRspPath = path.join(this.turboDir, 'cxx_flags.rsp');
    const ccRspPath = path.join(this.turboDir, 'cc_flags.rsp');
    this._writeIfChanged(cxxRspPath, cxxContent);
    this._writeIfChanged(ccRspPath, ccContent);

    const projectCxxFlagsHash = crypto.createHash('sha1').update(cxxContent).digest('hex').slice(0, 12);
    const projectCcFlagsHash = crypto.createHash('sha1').update(ccContent).digest('hex').slice(0, 12);
    const projectIncludeSig = crypto
      .createHash('sha1')
      .update(Array.from(projectIncludeTokens).sort().join('\n'))
      .digest('hex')
      .slice(0, 12);
    const sdkBuildDirSet = new Set(sdkBuildDirs.map((d) => path.normalize(String(d)).toLowerCase()));
    const normSrcRoot = path.normalize(srcDir).toLowerCase();

    // Canonical response files for built-in framework libraries so .o files are shared across projects
    const compatIncludeDirs = [...sdkBuildDirs, ...frameworkLibDirs];
    const compatIncludesRsp = compatIncludeDirs.map((p) => `-I"${this.escapePath(p)}"`).join(' ');
    const compatCxxContent = `${definesRsp} ${compatIncludesRsp} ${cxxFlagsRsp}`;
    const compatCcContent = `${definesRsp} ${compatIncludesRsp} ${ccFlagsRsp}`;
    const compatHash = crypto.createHash('sha1').update(`${compatCxxContent}\n${compatCcContent}`).digest('hex').slice(0, 10);
    const sharedLibCacheBase = path.join(this.globalCacheDir, `libs_${compatHash}`);
    const compatCxxRspPath = path.join(this.turboDir, 'compatlib_cxx_flags.rsp');
    const compatCcRspPath = path.join(this.turboDir, 'compatlib_cc_flags.rsp');
    this._writeIfChanged(compatCxxRspPath, compatCxxContent);
    this._writeIfChanged(compatCcRspPath, compatCcContent);

    // 5. Generate build.ninja & parallel build plan
    const ninjaLines = [];
    ninjaLines.push('# Generated by Turbo IDE TurboEngine');
    ninjaLines.push('ninja_required_version = 1.9\n');

    const { cxxExe, ccExe } = this._resolveToolchain(meta);

    ninjaLines.push('rule cxx');
    ninjaLines.push(`  command = "${this.escapePath(cxxExe)}" "@$rsp" -MMD -MF $out.d -c $in -o $out`);
    ninjaLines.push('  description = [Turbo CXX] $in');
    ninjaLines.push('  depfile = $out.d\n');

    ninjaLines.push('rule cc');
    ninjaLines.push(`  command = "${this.escapePath(ccExe)}" "@$rsp" -MMD -MF $out.d -c $in -o $out`);
    ninjaLines.push('  description = [Turbo CC] $in');
    ninjaLines.push('  depfile = $out.d\n');

    ninjaLines.push('rule cxx_lib');
    ninjaLines.push(`  command = "${this.escapePath(cxxExe)}" "@${this.escapePath(compatCxxRspPath)}" -MMD -MF $out.d -c $in -o $out`);
    ninjaLines.push('  description = [Turbo Lib CXX] $in');
    ninjaLines.push('  depfile = $out.d');
    ninjaLines.push('  deps = gcc\n');

    ninjaLines.push('rule cc_lib');
    ninjaLines.push(`  command = "${this.escapePath(ccExe)}" "@${this.escapePath(compatCcRspPath)}" -MMD -MF $out.d -c $in -o $out`);
    ninjaLines.push('  description = [Turbo Lib CC] $in');
    ninjaLines.push('  depfile = $out.d');
    ninjaLines.push('  deps = gcc\n');

    const resolveTargetRspPath = (src, objFull, isCpp) => {
      const defaultRsp = isCpp ? cxxRspPath : ccRspPath;
      const sigPath = `${objFull}.inc_sig`;
      const depPath = `${objFull}.d`;
      if (this.family !== 'esp32' || sdkBuildDirs.length < 30) {
        return { rspPath: defaultRsp, pendingIncSig: null };
      }
      if (!fs.existsSync(depPath) || !fs.existsSync(sigPath)) {
        return { rspPath: defaultRsp, pendingIncSig: { path: sigPath, sig: projectIncludeSig } };
      }
      try {
        const storedSig = fs.readFileSync(sigPath, 'utf8').trim();
        if (storedSig !== projectIncludeSig) {
          return { rspPath: defaultRsp, pendingIncSig: { path: sigPath, sig: projectIncludeSig } };
        }
        const deps = this._parseDepfile(depPath);
        if (!deps || deps.length === 0) {
          return { rspPath: defaultRsp, pendingIncSig: { path: sigPath, sig: projectIncludeSig } };
        }
        const normDeps = deps.map((d) => path.normalize(d).toLowerCase());
        const prunedDirs = allIncludeDirs.filter((dir) => {
          const normDir = path.normalize(String(dir)).toLowerCase();
          if (!sdkBuildDirSet.has(normDir)) return true;
          if (/[/\\](cores|variants)[/\\]/i.test(normDir)) return true;
          const prefix = normDir.endsWith(path.sep) ? normDir : normDir + path.sep;
          return normDeps.some((dep) => dep.startsWith(prefix));
        });
        const prunedIncRsp = prunedDirs.map((p) => `-I"${this.escapePath(p)}"`).join(' ');
        const prunedContent = `${definesRsp} ${prunedIncRsp} ${isCpp ? cxxFlagsRsp : ccFlagsRsp}`;
        const perTargetRsp = `${objFull}.rsp`;
        this._writeIfChanged(perTargetRsp, prunedContent);
        return { rspPath: perTargetRsp, pendingIncSig: null };
      } catch {
        return { rspPath: defaultRsp, pendingIncSig: { path: sigPath, sig: projectIncludeSig } };
      }
    };

    const objectFiles = [];
    const compileTasks = [];
    const normProjectLibDir = path.normalize(projectLibDir).toLowerCase();

    // 1. Build targets for project sources (src/ and used project lib/)
    for (const src of sources) {
      const relPath = path.relative(this.projectDir, src);
      const isCpp = /\.(cpp|cc|cxx)$/i.test(src);
      const rule = isCpp ? 'cxx' : 'cc';
      const objRel = path.join('.pio', 'turbo', 'obj', relPath + '.o');
      const objFull = path.join(this.projectDir, objRel);
      const flagsHash = isCpp ? projectCxxFlagsHash : projectCcFlagsHash;
      const isProjectLibFile = path.normalize(src).toLowerCase().startsWith(normProjectLibDir);

      if (isProjectLibFile && !fs.existsSync(objFull)) {
        const cached = this._lookupGlobalObjCache(src, flagsHash);
        if (cached) {
          objectFiles.push(this.escapePath(cached.objFile));
          continue;
        }
      }

      const objDir = path.dirname(objFull);
      if (!fs.existsSync(objDir)) fs.mkdirSync(objDir, { recursive: true });

      const isUserSrcFile = path.normalize(src).toLowerCase().startsWith(normSrcRoot);
      const { rspPath: targetRspPath, pendingIncSig } = isUserSrcFile
        ? resolveTargetRspPath(src, objFull, isCpp)
        : { rspPath: isCpp ? cxxRspPath : ccRspPath, pendingIncSig: null };

      ninjaLines.push(`build ${this.escapeNinjaPath(objRel)}: ${rule} ${this.escapeNinjaPath(relPath)}`);
      ninjaLines.push(`  rsp = ${this.escapeNinjaPath(targetRspPath)}`);
      objectFiles.push(objRel);
      compileTasks.push({
        src,
        displayName: this.escapePath(relPath),
        obj: objFull,
        objRel,
        exe: isCpp ? cxxExe : ccExe,
        rspPath: targetRspPath,
        fallbackRspPath: isCpp ? cxxRspPath : ccRspPath,
        pendingIncSig,
        flagsHash,
        cacheable: isProjectLibFile,
      });
    }

    // 2. Build or reuse globally cached targets for framework & managed libraries
    for (const { file: libFile, libDir } of librarySources) {
      const isCpp = /\.(cpp|cc|cxx)$/i.test(libFile);
      const baseLibName = path.basename(libDir) === 'src'
        ? path.basename(path.dirname(libDir))
        : path.basename(libDir);
      const relInsideLib = path.relative(libDir, libFile);
      const isBuiltinFrameworkLib = path.normalize(libDir).toLowerCase().startsWith(pioPackagesLower);

      if (isBuiltinFrameworkLib) {
        const sharedObjFull = path.join(sharedLibCacheBase, 'lib_' + baseLibName, relInsideLib + '.o');
        let cacheHit = false;
        try {
          if (fs.existsSync(sharedObjFull)) {
            cacheHit = fs.statSync(sharedObjFull).mtimeMs >= fs.statSync(libFile).mtimeMs;
          }
        } catch {}

        if (cacheHit) {
          objectFiles.push(this.escapePath(sharedObjFull));
          continue;
        }

        const sharedObjDir = path.dirname(sharedObjFull);
        if (!fs.existsSync(sharedObjDir)) fs.mkdirSync(sharedObjDir, { recursive: true });
        ninjaLines.push(`build ${this.escapeNinjaPath(sharedObjFull)}: ${isCpp ? 'cxx_lib' : 'cc_lib'} ${this.escapeNinjaPath(libFile)}`);
        objectFiles.push(this.escapePath(sharedObjFull));
        compileTasks.push({
          src: libFile,
          displayName: `lib_${baseLibName}/${this.escapePath(relInsideLib)}`,
          obj: sharedObjFull,
          objRel: this.escapePath(sharedObjFull),
          exe: isCpp ? cxxExe : ccExe,
          rspPath: isCpp ? compatCxxRspPath : compatCcRspPath,
          flagsHash: null,
          cacheable: false,
        });
      } else {
        const objRel = path.join('.pio', 'turbo', 'obj', 'lib_' + baseLibName, relInsideLib + '.o');
        const objFull = path.join(this.projectDir, objRel);
        const flagsHash = isCpp ? projectCxxFlagsHash : projectCcFlagsHash;

        if (!fs.existsSync(objFull)) {
          const cached = this._lookupGlobalObjCache(libFile, flagsHash);
          if (cached) {
            objectFiles.push(this.escapePath(cached.objFile));
            continue;
          }
        }

        const objDir = path.dirname(objFull);
        if (!fs.existsSync(objDir)) fs.mkdirSync(objDir, { recursive: true });

        const targetRspPath = isCpp ? cxxRspPath : ccRspPath;
        ninjaLines.push(`build ${this.escapeNinjaPath(objRel)}: ${isCpp ? 'cxx' : 'cc'} ${this.escapeNinjaPath(libFile)}`);
        ninjaLines.push(`  rsp = ${this.escapeNinjaPath(targetRspPath)}`);
        objectFiles.push(objRel);
        compileTasks.push({
          src: libFile,
          displayName: `lib_${baseLibName}/${this.escapePath(relInsideLib)}`,
          obj: objFull,
          objRel,
          exe: isCpp ? cxxExe : ccExe,
          rspPath: targetRspPath,
          flagsHash,
          cacheable: true,
        });
      }
    }

    // Link Rule (uses response files; ESP32 auto-detects v3 vs v2 SDK layout, AVR links core/variant archives)
    const arduinoArchive = this.ensureArduinoArchive();
    const isDebugBuild = /^debug$/i.test(this._readEnvOption('build_type'));
    const mapFlag = isDebugBuild ? `-Wl,-Map="${this.escapePath(path.join(this.turboDir, 'firmware.map'))}"` : '';

    let preLinkFlags = '';
    let postLinkFlags = '';
    let extraLinkInputs = [];
    if (this.family === 'avr') {
      const variantArchive = path.join(this.buildDir, 'libFrameworkArduinoVariant.a');
      if (!fs.existsSync(arduinoArchive)) {
        throw new Error('Prebuilt AVR framework cache missing (libFrameworkArduino.a); run PlatformIO once to seed cache.');
      }

      const avrCxxFlags = Array.isArray(meta.cxx_flags) ? meta.cxx_flags.map(String) : [];
      const mcuFlag =
        avrCxxFlags.find((flag) => flag.startsWith('-mmcu=')) ||
        (this._resolveBoardId() === 'megaatmega2560' ? '-mmcu=atmega2560' : '-mmcu=atmega328p');
      const optFlag = avrCxxFlags.find((flag) => /^-O/.test(flag)) || '-Os';
      const avrLinkFlags = [mcuFlag, optFlag, '-Wl,--gc-sections'];
      if (avrCxxFlags.includes('-flto')) {
        avrLinkFlags.push('-flto', '-fuse-linker-plugin');
      }
      for (const flag of avrCxxFlags) {
        if (flag.startsWith('-Wl,') && !flag.includes('--gc-sections')) {
          avrLinkFlags.push(flag);
        }
      }
      preLinkFlags = avrLinkFlags.filter(Boolean).join(' ');
      const archivePaths = [];
      if (fs.existsSync(variantArchive)) {
        archivePaths.push(`"${this.escapePath(variantArchive)}"`);
        extraLinkInputs.push(variantArchive);
      }
      archivePaths.push(`"${this.escapePath(arduinoArchive)}"`);
      postLinkFlags = `-Wl,--start-group ${archivePaths.join(' ')} -lm -Wl,--end-group`;
    } else {
    const bootloaderPath = path.join(this.buildDir, 'bootloader.bin');
    const partitionsPath = path.join(this.buildDir, 'partitions.bin');
    if (!fs.existsSync(arduinoArchive) || !fs.existsSync(bootloaderPath) || !fs.existsSync(partitionsPath)) {
      throw new Error('Prebuilt framework cache missing (bootloader/partitions/core archive); run PlatformIO once to seed cache.');
    }

    const chip = this.chip || 'esp32';
    const quotedArduinoArchive = `"${this.escapePath(arduinoArchive)}"`;
    const v3LibsBase = this._isV3Framework(meta) ? TurboEngine._resolveV3LibsBase(this.pioPackages, chip) : null;
    if (v3LibsBase) {
      const v3FlagsDir = path.join(v3LibsBase, 'flags');
      const rawLdFlags = fs.readFileSync(path.join(v3FlagsDir, 'ld_flags'), 'utf8').trim();
      const ldFlags = isDebugBuild ? rawLdFlags : rawLdFlags.replace(/\s*-Wl,--cref\b/g, '').trim();
      const ldScripts = fs.readFileSync(path.join(v3FlagsDir, 'ld_scripts'), 'utf8').trim();
      const ldLibs = fs.readFileSync(path.join(v3FlagsDir, 'ld_libs'), 'utf8').trim();
      const linkLdPaths = [
        `-L"${this.escapePath(this.buildDir)}"`,
        `-L"${this.escapePath(path.join(v3LibsBase, 'lib'))}"`,
        `-L"${this.escapePath(path.join(v3LibsBase, 'ld'))}"`,
        `-L"${this.escapePath(path.join(v3LibsBase, 'dio_qspi'))}"`,
      ].join(' ');
      preLinkFlags = isDebugBuild ? `${ldFlags} ${ldScripts}` : `${ldFlags} -Wl,-S ${ldScripts}`;
      postLinkFlags = isDebugBuild
        ? `${linkLdPaths} -Wl,--start-group ${quotedArduinoArchive} ${ldLibs} -Wl,--end-group`
        : `${linkLdPaths} ${quotedArduinoArchive} ${ldLibs} ${quotedArduinoArchive}`;
    } else {
      const v2SdkBase = path.join(this.pioPackages, 'framework-arduinoespressif32', 'tools', 'sdk', chip);
      const linkLdPaths = [
        `-L"${this.escapePath(this.buildDir)}"`,
        `-L"${this.escapePath(path.join(v2SdkBase, 'lib'))}"`,
        `-L"${this.escapePath(path.join(v2SdkBase, 'ld'))}"`,
        `-L"${this.escapePath(path.join(v2SdkBase, 'dio_qspi'))}"`,
      ].join(' ');
      const ldScripts = `-T ${chip}.rom.redefined.ld -T memory.ld -T sections.ld -T ${chip}.rom.ld -T ${chip}.rom.api.ld -T ${chip}.rom.libgcc.ld -T ${chip}.rom.newlib-data.ld -T ${chip}.rom.syscalls.ld -T ${chip}.peripherals.ld`;
      const undefSymbols = '-u ld_include_hli_vectors_bt -u _Z5setupv -u _Z4loopv -u esp_app_desc -u pthread_include_pthread_impl -u pthread_include_pthread_cond_var_impl -u pthread_include_pthread_local_storage_impl -u pthread_include_pthread_rwlock_impl -u include_esp_phy_override -u ld_include_highint_hdl -u start_app -u start_app_other_cores -u __ubsan_include -u __assert_func -u vfs_include_syscalls_impl -u app_main -u newlib_include_heap_impl -u newlib_include_syscalls_impl -u newlib_include_pthread_impl -u newlib_include_assert_impl -u __cxa_guard_dummy';
      const baseLinkFlags = `-mlongcalls -Wno-frame-address ${isDebugBuild ? '-Wl,--cref ' : '-Wl,-S '}-Wl,--gc-sections -fno-rtti -fno-lto -Wl,--wrap=esp_log_write -Wl,--wrap=esp_log_writev -Wl,--wrap=log_printf -Wl,--wrap=longjmp -Wl,--undefined=uxTopUsedPriority`;
      const sysLibs = '-lesp_ringbuf -lefuse -lesp_ipc -ldriver -lesp_pm -lmbedtls -lapp_update -lbootloader_support -lspi_flash -lnvs_flash -lpthread -lesp_gdbstub -lespcoredump -lesp_phy -lesp_system -lesp_rom -lhal -lvfs -lesp_eth -ltcpip_adapter -lesp_netif -lesp_event -lwpa_supplicant -lesp_wifi -lconsole -llwip -llog -lheap -lsoc -lesp_hw_support -lxtensa -lesp_common -lesp_timer -lfreertos -lnewlib -lcxx -lapp_trace -lasio -lbt -lbtdm_app -lcbor -lunity -lcmock -lcoap -lnghttp -lesp-tls -lesp_adc_cal -lesp_hid -ltcp_transport -lesp_http_client -lesp_http_server -lesp_https_ota -lesp_https_server -lesp_lcd -lprotobuf-c -lprotocomm -lmdns -lesp_local_ctrl -lsdmmc -lesp_serial_slave_link -lesp_websocket_client -lexpat -lwear_levelling -lfatfs -lfreemodbus -ljsmn -ljson -llibsodium -lmqtt -lopenssl -lperfmon -lspiffs -lulp -lwifi_provisioning -lrmaker_common -lesp_diagnostics -lrtc_store -lesp_insights -ljson_parser -ljson_generator -lesp_schedule -lespressif__esp_secure_cert_mgr -lesp_rainmaker -lgpio_button -lqrcode -lws2812_led -lesp32-camera -lesp_littlefs -lespressif__esp-dsp -lfb_gfx -lcat_face_detect -lhuman_face_detect -lcolor_detect -lmfn -ldl -lmbedtls_2 -lmbedcrypto -lmbedx509 -lcoexist -lcore -lespnow -lmesh -lnet80211 -lpp -lsmartconfig -lwapi -lphy -lrtc -lesp_phy -lxt_hal -lc -lm -lnewlib -lstdc++ -lpthread -lgcc -lcxx';
      preLinkFlags = `${baseLinkFlags} ${ldScripts} ${undefSymbols}`;
      postLinkFlags = `${linkLdPaths} -Wl,--start-group ${quotedArduinoArchive} ${sysLibs} -Wl,--end-group`;
    }
    }

    const preLinkRsp = path.join(this.turboDir, 'pre_link.rsp');
    const postLinkRsp = path.join(this.turboDir, 'post_link.rsp');
    this._writeIfChanged(preLinkRsp, preLinkFlags);
    this._writeIfChanged(postLinkRsp, postLinkFlags);

    const mapArg = mapFlag ? `${mapFlag} ` : '';
    const fullLinkCmd = `"${this.escapePath(cxxExe)}" -o $out "@${this.escapePath(preLinkRsp)}" ${mapArg}"@$out.rsp" "@${this.escapePath(postLinkRsp)}"`;

    ninjaLines.push('rule link');
    ninjaLines.push(`  command = ${fullLinkCmd}`);
    ninjaLines.push('  rspfile = $out.rsp');
    ninjaLines.push('  rspfile_content = $in');
    ninjaLines.push('  description = [Turbo Link] $out\n');

    const elfTarget = '.pio/turbo/firmware.elf';
    ninjaLines.push(`build ${this.escapeNinjaPath(elfTarget)}: link ${objectFiles.map((o) => this.escapeNinjaPath(o)).join(' ')}`);
    ninjaLines.push(`default ${this.escapeNinjaPath(elfTarget)}\n`);

    const ninjaFilePath = path.join(this.turboDir, 'build.ninja');
    this._writeIfChanged(ninjaFilePath, ninjaLines.join('\n'));
    return {
      ninjaFilePath,
      totalSources: sources.length + librarySources.length,
      compileTasks,
      linkTask: {
        cxxExe,
        elfPath: path.join(this.projectDir, elfTarget),
        preLinkRsp,
        postLinkRsp,
        mapFlag,
        arduinoArchive,
        extraLinkInputs,
        objectFiles: objectFiles.map((o) => (path.isAbsolute(o) ? o : path.join(this.projectDir, o))),
      },
    };
  }

  _parseDepfile(depPath) {
    try {
      if (!fs.existsSync(depPath)) return null;
      const raw = fs.readFileSync(depPath, 'utf8').replace(/\\\r?\n/g, ' ');
      const colonIdx = raw.indexOf(':');
      if (colonIdx === -1) return null;
      // Handle Windows drive letter colons inside target path (e.g. C:/foo.o: ...)
      let splitIdx = colonIdx;
      if (colonIdx === 1 && /^[A-Za-z]:/.test(raw)) {
        splitIdx = raw.indexOf(':', 2);
        if (splitIdx === -1) return null;
      }
      const depsPart = raw.slice(splitIdx + 1).trim();
      if (!depsPart) return [];

      const deps = [];
      let current = '';
      for (let i = 0; i < depsPart.length; i += 1) {
        const ch = depsPart[i];
        if (ch === '\\' && depsPart[i + 1] === ' ') {
          current += ' ';
          i += 1;
        } else if (/\s/.test(ch)) {
          if (current) {
            deps.push(current);
            current = '';
          }
        } else {
          current += ch;
        }
      }
      if (current) deps.push(current);
      return deps;
    } catch {
      return null;
    }
  }

  _isCompileTaskUpToDate(task) {
    try {
      if (!fs.existsSync(task.obj)) return false;
      const objMtime = fs.statSync(task.obj).mtimeMs;
      const rspMtime = fs.statSync(task.rspPath).mtimeMs;
      if (objMtime < rspMtime) return false;
      const srcMtime = fs.statSync(task.src).mtimeMs;
      if (objMtime < srcMtime) return false;

      const deps = this._parseDepfile(`${task.obj}.d`);
      if (!deps || deps.length === 0) return false;
      for (const depFile of deps) {
        if (!fs.existsSync(depFile)) return false;
        if (objMtime < fs.statSync(depFile).mtimeMs) return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  _runProcess(exe, args, { cwd = this.projectDir, onLine } = {}) {
    return new Promise((resolve, reject) => {
      const proc = spawn(exe, args, {
        cwd,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let stdout = '';
      let stderr = '';
      const emit = (chunk, isErr) => {
        const text = chunk.toString();
        if (isErr) stderr += text;
        else stdout += text;
        if (onLine) {
          for (const line of text.split(/\r?\n/)) {
            if (line.trim()) onLine(line, isErr);
          }
        }
      };
      proc.stdout.on('data', (d) => emit(d, false));
      proc.stderr.on('data', (d) => emit(d, true));
      proc.on('error', (err) => reject(err));
      proc.on('close', (code) => {
        if (code === 0) resolve({ stdout, stderr });
        else {
          const msg = `${stdout}\n${stderr}`.trim();
          reject(new Error(msg || `${path.basename(exe)} exited with code ${code}`));
        }
      });
    });
  }

  /**
   * Built-in parallel incremental compiler & linker used when ninja.exe is not installed.
   */
  async _runParallelCompileAndLink(buildPlan, { onLog = () => {}, onProgress = () => {} } = {}) {
    const { compileTasks, linkTask } = buildPlan;
    const dirtyTasks = compileTasks.filter((t) => !this._isCompileTaskUpToDate(t));
    const concurrency = Math.max(2, Math.min(16, (os.cpus()?.length || 4) + 2));

    let linkNeeded = dirtyTasks.length > 0 || !fs.existsSync(linkTask.elfPath);
    if (!linkNeeded) {
      const elfMtime = fs.statSync(linkTask.elfPath).mtimeMs;
      const linkInputs = [
        linkTask.preLinkRsp,
        linkTask.postLinkRsp,
        linkTask.arduinoArchive,
        ...(linkTask.extraLinkInputs || []),
        ...linkTask.objectFiles,
      ];
      for (const inp of linkInputs) {
        if (!fs.existsSync(inp) || fs.statSync(inp).mtimeMs > elfMtime) {
          linkNeeded = true;
          break;
        }
      }
    }

    if (!linkNeeded) {
      onLog('ninja: no work to do.');
      return { noOp: true, compiledTasks: [] };
    }

    const totalSteps = dirtyTasks.length + 1;
    let completed = 0;
    let nextIndex = 0;
    let firstError = null;
    const compiledTasks = [];

    const runNext = async () => {
      while (!firstError) {
        const idx = nextIndex;
        nextIndex += 1;
        if (idx >= dirtyTasks.length) return;

        const task = dirtyTasks[idx];
        const stepNum = idx + 1;
        const label = task.src.toLowerCase().endsWith('.cpp') ? 'Turbo CXX' : 'Turbo CC';
        onLog(`[${stepNum}/${totalSteps}] [${label}] ${task.displayName}`);
        try {
          await this._runProcess(task.exe, [
            `@${task.rspPath}`,
            '-MMD',
            '-MF',
            `${task.obj}.d`,
            '-c',
            task.src,
            '-o',
            task.obj,
          ], {
            onLine: (line) => onLog(line),
          });
          compiledTasks.push(task);
          completed += 1;
          const pct = Math.min(84, Math.round(25 + (completed / totalSteps) * 58));
          onProgress(pct, `Compiling [${completed}/${totalSteps}]...`);
        } catch (err) {
          if (
            task.fallbackRspPath &&
            task.rspPath !== task.fallbackRspPath &&
            /No such file or directory/i.test(err?.message || '')
          ) {
            try {
              try { fs.rmSync(`${task.obj}.inc_sig`, { force: true }); } catch {}
              await this._runProcess(task.exe, [
                `@${task.fallbackRspPath}`,
                '-MMD',
                '-MF',
                `${task.obj}.d`,
                '-c',
                task.src,
                '-o',
                task.obj,
              ], {
                onLine: (line) => onLog(line),
              });
              compiledTasks.push(task);
              completed += 1;
              const pct = Math.min(84, Math.round(25 + (completed / totalSteps) * 58));
              onProgress(pct, `Compiling [${completed}/${totalSteps}]...`);
              continue;
            } catch (retryErr) {
              firstError = retryErr;
              return;
            }
          }
          firstError = err;
          return;
        }
      }
    };

    if (dirtyTasks.length > 0) {
      const workers = Array.from({ length: Math.min(concurrency, dirtyTasks.length) }, () => runNext());
      await Promise.all(workers);
      if (firstError) throw firstError;
    }

    const linkObjRsp = path.join(this.turboDir, 'link_objects.rsp');
    const linkObjContent = linkTask.objectFiles.map((o) => `"${this.escapePath(o)}"`).join('\n');
    this._writeIfChanged(linkObjRsp, linkObjContent);

    onLog(`[${totalSteps}/${totalSteps}] [Turbo Link] .pio/turbo/firmware.elf`);
    onProgress(85, 'Linking firmware ELF...');
    await this._runProcess(linkTask.cxxExe, [
      '-o',
      linkTask.elfPath,
      `@${linkTask.preLinkRsp}`,
      ...(linkTask.mapFlag ? [linkTask.mapFlag] : []),
      `@${linkObjRsp}`,
      `@${linkTask.postLinkRsp}`,
    ], {
      onLine: (line) => onLog(line),
    });

    return { noOp: false, compiledTasks };
  }

  _runNinjaBuild(ninjaFilePath, { onLog, onProgress }) {
    return new Promise((resolve, reject) => {
      const ninjaProc = spawn(this.ninjaExe, ['-f', this.escapePath(ninjaFilePath)], {
        cwd: this.projectDir,
        windowsHide: true,
      });

      let fullNinjaOutput = '';
      ninjaProc.stdout.on('data', (d) => {
        const text = d.toString();
        fullNinjaOutput += text;
        const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
        for (const line of lines) {
          onLog(line);
          const match = line.match(/\[(\d+)\/(\d+)\]/);
          if (match) {
            const current = parseInt(match[1], 10);
            const total = parseInt(match[2], 10);
            const pct = Math.min(85, Math.round(25 + (current / total) * 60));
            onProgress(pct, `Compiling [${current}/${total}]...`);
          }
        }
      });

      ninjaProc.stderr.on('data', (d) => {
        const text = d.toString();
        fullNinjaOutput += text;
        if (text.trim()) onLog('[stderr] ' + text.trim());
      });

      ninjaProc.on('error', (err) => reject(err));
      ninjaProc.on('close', (code) => {
        if (code !== 0) {
          const details = fullNinjaOutput.trim();
          reject(new Error(details || `Ninja build terminated with exit code ${code}`));
        } else {
          resolve({
            noOp: fullNinjaOutput.includes('ninja: no work to do.'),
            output: fullNinjaOutput,
          });
        }
      });
    });
  }

  _resolveFlashImageOptions() {
    const manifest =
      this.boardManifest || TurboEngine._readBoardManifest(this.projectDir, this.pioHome, this.family, this._resolveBoardId());
    let flashMode = String(manifest?.build?.flash_mode || 'dio').toLowerCase();
    const manifestFreq = parseInt(manifest?.build?.f_flash || 0, 10);
    let flashFreq = manifestFreq >= 80000000 ? '80m' : '40m';
    let flashSize = String(manifest?.upload?.flash_size || '4MB').toUpperCase();
    const iniPath = path.join(this.projectDir, 'platformio.ini');
    if (fs.existsSync(iniPath)) {
      try {
        const ini = fs.readFileSync(iniPath, 'utf8');
        const modeMatch = ini.match(/^\s*board_build\.flash_mode\s*=\s*(\w+)/m);
        const freqMatch = ini.match(/^\s*board_build\.f_flash\s*=\s*(\d+)/m);
        const sizeMatch = ini.match(/^\s*board_upload\.flash_size\s*=\s*(\d+MB)/im);
        if (modeMatch) flashMode = modeMatch[1].toLowerCase();
        if (freqMatch) flashFreq = parseInt(freqMatch[1], 10) >= 80000000 ? '80m' : '40m';
        if (sizeMatch) flashSize = sizeMatch[1].toUpperCase();
      } catch {}
    }
    return { flashMode, flashFreq, flashSize };
  }

  _resolveElf2ImageCommand(elf2imageArgs) {
    const flasher = TurboEngine._findFlasher(this.pioHome, this.pioPackages, this.pythonExe);
    if (!flasher) {
      throw new Error('esptool executable not found in PlatformIO toolchain packages.');
    }
    if (flasher.kind === 'native') {
      return { cmd: flasher.exe, args: elf2imageArgs };
    }
    if (flasher.kind === 'penv-module') {
      return { cmd: flasher.pythonExe, args: ['-m', 'esptool', ...elf2imageArgs] };
    }
    return { cmd: flasher.pythonExe, args: [flasher.script, ...elf2imageArgs] };
  }

  _resolveWriteFlashCommand({
    chip = 'esp32',
    port = '',
    baud,
    flashMode = 'dio',
    flashFreq = '40m',
    flashSize = '',
    eraseAllFlash = false,
    segments = [],
  } = {}) {
    const flasher = TurboEngine._findFlasher(this.pioHome, this.pioPackages, this.pythonExe);
    if (!flasher) return null;
    const isV5 = Boolean(flasher.isV5);
    const baseArgs = [
      '--chip', chip,
      ...(port ? ['--port', port] : []),
      ...(baud ? ['--baud', String(baud)] : []),
      '--before', isV5 ? 'default-reset' : 'default_reset',
      '--after', isV5 ? 'hard-reset' : 'hard_reset',
      isV5 ? 'write-flash' : 'write_flash',
      ...(eraseAllFlash ? ['--erase-all'] : []),
      '-z',
      '-fm', flashMode,
      '-ff', flashFreq,
      ...(flashSize ? ['-fs', flashSize] : []),
      ...segments,
    ];
    if (flasher.kind === 'native') {
      return { cmd: flasher.exe, args: baseArgs };
    }
    if (flasher.kind === 'penv-module') {
      return { cmd: flasher.pythonExe, args: ['-u', '-m', 'esptool', ...baseArgs] };
    }
    return { cmd: flasher.pythonExe, args: ['-u', flasher.script, ...baseArgs] };
  }

  async build({ onLog = () => {}, onProgress = () => {} } = {}) {
    const startTime = Date.now();
    onLog('[TurboEngine] Starting Flash Speed Build Engine...');
    onProgress(5, 'Loading metadata cache...');

    const meta = await this.ensureMetadata(onLog);
    onProgress(15, 'Generating dependency graph...');
    const buildPlan = this.generateNinja(meta);
    const { ninjaFilePath, totalSources, compileTasks } = buildPlan;

    const useNinja = Boolean(this.ninjaExe && fs.existsSync(this.ninjaExe));
    onProgress(25, `Compiling code in parallel (${useNinja ? 'Ninja' : 'Turbo'} multi-core)...`);
    onLog(`[TurboEngine] Parallel compilation active across CPU cores (${useNinja ? 'Ninja' : 'Native Worker Pool'}). Sources: ${totalSources}`);

    let isNoOp = false;
    let compiledTasks = compileTasks.filter((t) => t.cacheable);
    try {
      if (useNinja) {
        try {
          const res = await this._runNinjaBuild(ninjaFilePath, { onLog, onProgress });
          isNoOp = res.noOp;
        } catch (ninjaErr) {
          const missingHdr = /No such file or directory/i.test(ninjaErr?.message || '');
          const prunedTasks = compileTasks.filter((t) => t.fallbackRspPath && t.rspPath !== t.fallbackRspPath);
          if (!missingHdr || prunedTasks.length === 0) {
            throw ninjaErr;
          }
          for (const t of prunedTasks) {
            try { fs.rmSync(`${t.obj}.inc_sig`, { force: true }); } catch {}
          }
          const fullPlan = this.generateNinja(meta);
          const retryRes = await this._runNinjaBuild(fullPlan.ninjaFilePath, { onLog, onProgress });
          isNoOp = retryRes.noOp;
          compiledTasks = fullPlan.compileTasks.filter((t) => t.cacheable);
        }
      } else {
        const res = await this._runParallelCompileAndLink(buildPlan, { onLog, onProgress });
        isNoOp = res.noOp;
        compiledTasks = res.compiledTasks;
      }
    } catch (buildErr) {
      onProgress(100, 'Build Failed');
      throw buildErr;
    }

    // Persist newly compiled library objects and include signatures into caches after clean build
    if (!isNoOp && compiledTasks.length > 0) {
      this._saveTasksToGlobalObjCache(compiledTasks);
    }
    for (const task of compileTasks) {
      if (task.pendingIncSig && fs.existsSync(`${task.obj}.d`)) {
        try {
          fs.writeFileSync(task.pendingIncSig.path, task.pendingIncSig.sig, 'utf8');
        } catch {}
      }
    }

    const isAvr = this.family === 'avr';
    const firmwareName = isAvr ? 'firmware.hex' : 'firmware.bin';
    if (isAvr) {
      onProgress(88, 'Generating Intel HEX firmware...');
      onLog('[TurboEngine] Generating final flashable firmware.hex...');
    } else {
      onProgress(88, 'Packaging firmware binary (elf2image)...');
      onLog('[TurboEngine] Generating final flashable firmware.bin...');
    }

    const elfPath = path.join(this.turboDir, 'firmware.elf');
    const binPath = path.join(this.turboDir, firmwareName);
    const { sizeExe, objcopyExe } = this._resolveToolchain(meta);

    try {
      const binFresh =
        fs.existsSync(binPath) &&
        fs.existsSync(elfPath) &&
        fs.statSync(binPath).mtimeMs >= fs.statSync(elfPath).mtimeMs;
      const skipElf2Image = isNoOp && binFresh;

      const tasks = [];
      if (!skipElf2Image) {
        if (isAvr) {
          if (!objcopyExe || !fs.existsSync(objcopyExe)) {
            throw new Error('avr-objcopy executable not found in PlatformIO toolchain packages.');
          }
          tasks.push(
            execFileAsync(objcopyExe, ['-O', 'ihex', '-R', '.eeprom', elfPath, binPath], {
              cwd: this.projectDir,
              windowsHide: true,
            })
          );
        } else {
          const { flashMode, flashFreq, flashSize } = this._resolveFlashImageOptions();
          const elf2imageArgs = [
            '--chip', this.chip || 'esp32',
            'elf2image',
            '--flash-mode', flashMode,
            '--flash-freq', flashFreq,
            '--flash-size', flashSize,
            '--elf-sha256-offset', '0xb0',
            '-o', binPath,
            elfPath,
          ];
          const { cmd, args } = this._resolveElf2ImageCommand(elf2imageArgs);
          tasks.push(execFileAsync(cmd, args, { cwd: this.projectDir, windowsHide: true }));
        }
      }
      tasks.push(execFileAsync(sizeExe, [elfPath], { encoding: 'utf8', windowsHide: true }));

      onProgress(95, 'Calculating memory utilization...');
      const results = await Promise.all(tasks);
      const sizeResult = results[results.length - 1];
      const sizeOutput = sizeResult.stdout || '';
      onLog(sizeOutput.trim());

      const sizeLines = sizeOutput.trim().split(/\r?\n/);
      let ramBytes = isAvr ? 0 : 22728;
      let flashBytes = isAvr ? 0 : 329753;
      for (const line of sizeLines.slice(1)) {
        const parts = line.trim().split(/\s+/);
        if (parts.length >= 4 && /^\d+$/.test(parts[0])) {
          const text = parseInt(parts[0], 10) || 0;
          const data = parseInt(parts[1], 10) || 0;
          const bss = parseInt(parts[2], 10) || 0;
          ramBytes = data + bss;
          flashBytes = text + data;
          break;
        }
      }

      const durationMs = Date.now() - startTime;
      const durationSec = Number((durationMs / 1000).toFixed(2));
      const limits = this._resolveBoardMemoryLimits();

      onLog(`[TurboEngine] \x1b[32mBuild Succeeded in ${durationSec}s!\x1b[0m 🚀`);
      onProgress(100, 'Build Succeeded');

      return {
        success: true,
        totalTimeSeconds: durationSec,
        ramUsageBytes: ramBytes,
        ramMaxBytes: limits.ramMaxBytes,
        flashUsageBytes: flashBytes,
        flashMaxBytes: limits.flashMaxBytes,
        binPath,
        elfPath,
      };
    } catch (err) {
      onProgress(100, 'Packaging Failed');
      throw err;
    }
  }

  getFirmwareFileName() {
    return this.family === 'avr' ? 'firmware.hex' : 'firmware.bin';
  }

  _resolveBoardMemoryLimits() {
    if (this.family === 'avr') {
      const boardId = this._resolveBoardId();
      const boardJson = path.join(this.pioHome, 'platforms', 'atmelavr', 'boards', `${boardId}.json`);
      try {
        if (fs.existsSync(boardJson)) {
          const parsed = JSON.parse(fs.readFileSync(boardJson, 'utf8'));
          const flash = Number(parsed?.upload?.maximum_size);
          const ram = Number(parsed?.upload?.maximum_ram_size);
          if (flash > 0 && ram > 0) {
            return { ramMaxBytes: ram, flashMaxBytes: flash };
          }
        }
      } catch {}
      if (boardId === 'megaatmega2560') {
        return { ramMaxBytes: 8192, flashMaxBytes: 253952 };
      }
      return { ramMaxBytes: 2048, flashMaxBytes: 32256 };
    }
    const boardId = this._resolveBoardId();
    const manifest =
      this.boardManifest || TurboEngine._readBoardManifest(this.projectDir, this.pioHome, this.family, boardId);
    const flash = Number(manifest?.upload?.maximum_size);
    const ram = Number(manifest?.upload?.maximum_ram_size);
    if (flash > 0 && ram > 0) {
      return { ramMaxBytes: ram, flashMaxBytes: flash };
    }
    return { ramMaxBytes: 327680, flashMaxBytes: 3145728 };
  }

  _resolveBootloaderOffset() {
    const chip = this.chip || 'esp32';
    if (chip === 'esp32p4') return '0x2000';
    if (chip === 'esp32c3' || chip === 'esp32c6' || chip === 'esp32h2' || chip === 'esp32s3') return '0x0';
    return '0x1000';
  }

  _resolveUploadSpeed(defaultSpeed = 921600) {
    const iniPath = path.join(this.projectDir, 'platformio.ini');
    if (fs.existsSync(iniPath)) {
      try {
        const ini = fs.readFileSync(iniPath, 'utf8');
        const match = ini.match(/^\s*upload_speed\s*=\s*(\d+)/m);
        if (match) return parseInt(match[1], 10) || defaultSpeed;
      } catch {}
    }
    return defaultSpeed;
  }

  _resolveBootApp0() {
    const metaPath = path.join(this.projectDir, '.pio', 'turbo_metadata.json');
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        const images = meta?.extra?.flash_images || [];
        const match = images.find((img) => img && img.offset === '0xe000' && img.path && fs.existsSync(img.path));
        if (match) return match.path;
      } catch {}
    }
    return path.join(this.pioPackages, 'framework-arduinoespressif32', 'tools', 'partitions', 'boot_app0.bin');
  }

  canFastFlash() {
    if (this.family === 'avr') {
      const hexPath = path.join(this.turboDir, 'firmware.hex');
      const avrdude = TurboEngine._findAvrdude(this.pioHome, this.pioPackages);
      return Boolean(avrdude) && fs.existsSync(hexPath);
    }
    this._ensureCachedFile('bootloader.bin');
    this._ensureCachedFile('partitions.bin');
    const binPath = path.join(this.turboDir, 'firmware.bin');
    const bootloader = path.join(this.buildDir, 'bootloader.bin');
    const partitions = path.join(this.buildDir, 'partitions.bin');
    const bootApp0 = this._resolveBootApp0();
    const flasher = TurboEngine._findFlasher(this.pioHome, this.pioPackages, this.pythonExe);
    return (
      Boolean(flasher) &&
      fs.existsSync(binPath) &&
      fs.existsSync(bootloader) &&
      fs.existsSync(partitions) &&
      fs.existsSync(bootApp0)
    );
  }

  static _killProcessTree(proc) {
    if (!proc || proc.killed) return;
    try {
      if (process.platform === 'win32' && proc.pid) {
        execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
      } else {
        proc.kill('SIGTERM');
      }
    } catch {
      try {
        proc.kill();
      } catch {}
    }
  }

  _emitFlashProgress(line, state, onProgress) {
    if (!line || !onProgress) return;
    if (/^Connecting/i.test(line)) {
      state.pct = Math.max(state.pct, 10);
      onProgress(state.pct, 'Connecting to ESP32 bootloader...');
    } else if (/Stub flasher running|Changing baud rate/i.test(line)) {
      state.pct = Math.max(state.pct, 20);
      onProgress(state.pct, 'Connected! Negotiating flash transfer...');
    } else if (/Writing '.*bootloader\.bin'/i.test(line)) {
      state.pct = Math.max(state.pct, 22);
      onProgress(state.pct, 'Flashing bootloader...');
    } else if (/Writing '.*partitions\.bin'/i.test(line)) {
      state.pct = Math.max(state.pct, 25);
      onProgress(state.pct, 'Flashing partition table...');
    } else if (/Writing '.*boot_app0\.bin'/i.test(line)) {
      state.pct = Math.max(state.pct, 28);
      onProgress(state.pct, 'Flashing boot config...');
    } else if (/Writing '.*firmware\.bin'/i.test(line)) {
      state.writingMainFirmware = true;
      state.pct = Math.max(state.pct, 30);
      onProgress(state.pct, 'Flashing firmware (0%)...');
    } else if (state.writingMainFirmware) {
      const pctMatch = line.match(/Writing at .*?(\d+(?:\.\d+)?)%/i);
      if (pctMatch) {
        const filePct = Math.min(100, Math.max(0, parseFloat(pctMatch[1])));
        const mapped = Math.min(96, Math.round(30 + (filePct / 100) * 66));
        if (mapped > state.pct) {
          state.pct = mapped;
          onProgress(mapped, `Flashing firmware (${Math.round(filePct)}%)...`);
        }
      } else if (/Hash of data verified|Hard resetting/i.test(line)) {
        state.pct = Math.max(state.pct, 98);
        onProgress(state.pct, 'Verifying flash & resetting board...');
      }
    }
  }

  _spawnFlash(port, flashSpeed, bootloader, partitions, bootApp0, binPath, onLog, onProgress, onProcess, flashOpts = {}) {
    return new Promise((resolve, reject) => {
      const defaults = this._resolveFlashImageOptions();
      const modeMap = { QIO: 'qio', QOUT: 'qout', DIO: 'dio', DOUT: 'dout' };
      const freqMap = { '80MHz': '80m', '40MHz': '40m' };
      const sizeMatch = String(flashOpts.flashSize || defaults.flashSize || '4MB').match(/^(\d+MB)/i);
      const esptoolMode = modeMap[flashOpts.flashMode] || defaults.flashMode || 'dio';
      const esptoolFreq = freqMap[flashOpts.flashFreq] || defaults.flashFreq || '40m';
      const esptoolSize = sizeMatch ? sizeMatch[1].toUpperCase() : '4MB';

      const invocation = this._resolveWriteFlashCommand({
        chip: this.chip || 'esp32',
        port,
        baud: flashSpeed,
        flashMode: esptoolMode,
        flashFreq: esptoolFreq,
        flashSize: esptoolSize,
        eraseAllFlash: Boolean(flashOpts.eraseAllFlash),
        segments: [
          this._resolveBootloaderOffset(), bootloader,
          '0x8000', partitions,
          '0xe000', bootApp0,
          '0x10000', binPath,
        ],
      });
      if (!invocation) {
        return reject(new Error('esptool executable not found in PlatformIO toolchain packages.'));
      }

      const proc = spawn(invocation.cmd, invocation.args, {
        cwd: this.projectDir,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          ...process.env,
          PYTHONUNBUFFERED: '1',
          PYTHONIOENCODING: 'utf-8',
          NO_COLOR: '1',
        },
      });
      if (onProcess) onProcess(proc);

      let output = '';
      let stalledOut = false;
      const progressState = { writingMainFirmware: false, pct: 8 };
      const INACTIVITY_TIMEOUT_MS = 25000;
      let watchdog = setTimeout(() => {
        stalledOut = true;
        TurboEngine._killProcessTree(proc);
      }, INACTIVITY_TIMEOUT_MS);

      const bumpWatchdog = () => {
        clearTimeout(watchdog);
        watchdog = setTimeout(() => {
          stalledOut = true;
          TurboEngine._killProcessTree(proc);
        }, INACTIVITY_TIMEOUT_MS);
      };

      const handleChunk = (d, isErr = false) => {
        bumpWatchdog();
        const cleaned = d.toString().replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
        const lines = cleaned.split(/[\r\n]+/).map((s) => s.trim()).filter(Boolean);
        for (const line of lines) {
          output += line + '\n';
          onLog(isErr ? `[stderr] ${line}` : line);
          this._emitFlashProgress(line, progressState, onProgress);
        }
      };

      proc.stdout.on('data', (d) => handleChunk(d, false));
      proc.stderr.on('data', (d) => handleChunk(d, true));
      proc.on('error', (err) => {
        clearTimeout(watchdog);
        if (onProcess) onProcess(null);
        reject(err);
      });

      proc.on('close', (code) => {
        clearTimeout(watchdog);
        if (onProcess) onProcess(null);
        if (stalledOut) {
          reject(new Error(`Flash stalled (no response from ${port || 'board'} for 25s). Hold BOOT or check the USB cable and try again.`));
        } else if (code === 0) {
          if (onProgress) onProgress(100, 'Upload Complete');
          onLog('[TurboEngine] Flashing completed successfully! Board is rebooting. ✨');
          resolve({ success: true, port });
        } else {
          reject(new Error(output.trim() || `esptool flash failed with code ${code}`));
        }
      });
    });
  }

  _resolveAvrdudeCommand({ port = '', speed, hexPath } = {}) {
    const avrdude = TurboEngine._findAvrdude(this.pioHome, this.pioPackages);
    if (!avrdude) return null;
    const boardId = this._resolveBoardId();
    let mcu = 'atmega328p';
    let protocol = 'arduino';
    let boardSpeed = 115200;
    const boardJson = path.join(this.pioHome, 'platforms', 'atmelavr', 'boards', `${boardId}.json`);
    try {
      if (fs.existsSync(boardJson)) {
        const parsed = JSON.parse(fs.readFileSync(boardJson, 'utf8'));
        if (parsed?.build?.mcu) mcu = parsed.build.mcu;
        if (parsed?.upload?.protocol) protocol = parsed.upload.protocol;
        if (parsed?.upload?.speed) boardSpeed = Number(parsed.upload.speed) || boardSpeed;
      }
    } catch {}
    const iniProtocol = this._readEnvOption('upload_protocol');
    if (iniProtocol) protocol = iniProtocol.trim();
    const baud = Number(speed) || this._resolveUploadSpeed(boardSpeed) || boardSpeed;
    const args = ['-p', mcu];
    if (avrdude.conf) args.push('-C', avrdude.conf);
    args.push('-c', protocol, '-b', String(baud));
    if (port) args.push('-P', port);
    args.push('-D');
    if (protocol === 'urclock') args.push('-xnometadata');
    args.push('-U', `flash:w:${hexPath}:i`);
    return { cmd: avrdude.exe, args, mcu, protocol, baud };
  }

  async _uploadAvr({
    port = '',
    speed,
    onLog = () => {},
    onProgress = () => {},
    onProcess = () => {},
  } = {}) {
    const hexPath = path.join(this.turboDir, 'firmware.hex');
    if (!fs.existsSync(hexPath)) {
      throw new Error('Firmware HEX not found. Please build first.');
    }
    if (!port) {
      throw new Error('No upload port selected. Connect the board or select a COM port first.');
    }
    const invocation = this._resolveAvrdudeCommand({ port, speed, hexPath });
    if (!invocation) {
      throw new Error('avrdude executable not found in PlatformIO toolchain packages.');
    }

    onLog(
      `[TurboEngine] Direct high-speed flash${port ? ` to ${port}` : ''} @ ${invocation.baud} baud (${invocation.protocol})...`
    );
    onProgress(8, `Starting flash @ ${invocation.baud} baud...`);

    return new Promise((resolve, reject) => {
      const proc = spawn(invocation.cmd, invocation.args, {
        cwd: this.projectDir,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      if (onProcess) onProcess(proc);

      let output = '';
      let stalledOut = false;
      const INACTIVITY_TIMEOUT_MS = 25000;
      let watchdog = setTimeout(() => {
        stalledOut = true;
        TurboEngine._killProcessTree(proc);
      }, INACTIVITY_TIMEOUT_MS);
      const bumpWatchdog = () => {
        clearTimeout(watchdog);
        watchdog = setTimeout(() => {
          stalledOut = true;
          TurboEngine._killProcessTree(proc);
        }, INACTIVITY_TIMEOUT_MS);
      };

      const handleChunk = (data, isErr = false) => {
        bumpWatchdog();
        const cleaned = data.toString().replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
        for (const line of cleaned.split(/[\r\n]+/).map((s) => s.trim()).filter(Boolean)) {
          output += line + '\n';
          onLog(isErr ? `[stderr] ${line}` : line);
          if (/Reading|Writing|Verifying/i.test(line)) {
            onProgress(55, line.slice(0, 80));
          }
        }
      };
      proc.stdout.on('data', (d) => handleChunk(d, false));
      proc.stderr.on('data', (d) => handleChunk(d, true));
      proc.on('error', (err) => {
        clearTimeout(watchdog);
        if (onProcess) onProcess(null);
        reject(err);
      });
      proc.on('close', (code) => {
        clearTimeout(watchdog);
        if (onProcess) onProcess(null);
        if (stalledOut) {
          reject(new Error(`Flash stalled (no response from ${port || 'board'} for 25s). Check the USB cable and try again.`));
        } else if (code === 0) {
          onProgress(100, 'Upload Complete');
          onLog('[TurboEngine] Flashing completed successfully! Board is rebooting.');
          resolve({ success: true, port });
        } else {
          reject(new Error(output.trim() || `avrdude failed with code ${code}`));
        }
      });
    });
  }

  async upload({
    port = '',
    speed,
    flashMode,
    flashFreq,
    flashSize,
    eraseAllFlash = false,
    onLog = () => {},
    onProgress = () => {},
    onProcess = () => {},
  } = {}) {
    if (this.family === 'avr') {
      return this._uploadAvr({ port, speed, onLog, onProgress, onProcess });
    }
    this._ensureCachedFile('bootloader.bin');
    this._ensureCachedFile('partitions.bin');
    const binPath = path.join(this.turboDir, 'firmware.bin');
    const bootloader = path.join(this.buildDir, 'bootloader.bin');
    const partitions = path.join(this.buildDir, 'partitions.bin');
    const bootApp0 = this._resolveBootApp0();
    const flashSpeed = Number(speed) || this._resolveUploadSpeed(921600);
    const flashOpts = { flashMode, flashFreq, flashSize, eraseAllFlash };

    if (!fs.existsSync(binPath)) {
      throw new Error('Firmware binary not found. Please build first.');
    }
    if (!fs.existsSync(bootloader) || !fs.existsSync(partitions) || !fs.existsSync(bootApp0)) {
      throw new Error('ESP32 bootloader or partition image missing.');
    }

    onLog(`[TurboEngine] Direct high-speed flash${port ? ` to ${port}` : ''} @ ${flashSpeed} baud${eraseAllFlash ? ' (Full Erase)' : ''}...`);
    onProgress(8, `Starting flash @ ${flashSpeed} baud...`);

    try {
      return await this._spawnFlash(port, flashSpeed, bootloader, partitions, bootApp0, binPath, onLog, onProgress, onProcess, flashOpts);
    } catch (firstErr) {
      const msg = firstErr?.message || '';
      const isPortAccessErr = /could not open port|access is denied|filenotfounderror/i.test(msg);
      if (!isPortAccessErr && flashSpeed > 460800) {
        onLog('[TurboEngine] High-baud flash did not complete cleanly; retrying @ 460800 baud...');
        onProgress(10, 'Retrying flash @ 460800 baud...');
        return await this._spawnFlash(port, 460800, bootloader, partitions, bootApp0, binPath, onLog, onProgress, onProcess, flashOpts);
      }
      throw firstErr;
    }
  }

  _getPathSizeBytes(targetPath) {
    try {
      if (!targetPath || !fs.existsSync(targetPath)) return 0;
      const st = fs.lstatSync(targetPath);
      if (st.isSymbolicLink()) return 0;
      if (st.isFile()) return st.size;
      if (st.isDirectory()) {
        let total = 0;
        for (const entry of fs.readdirSync(targetPath)) {
          total += this._getPathSizeBytes(path.join(targetPath, entry));
        }
        return total;
      }
    } catch {}
    return 0;
  }

  _removeCacheTarget(targetPath, stats) {
    if (!targetPath || !fs.existsSync(targetPath)) return;
    const size = this._getPathSizeBytes(targetPath);
    fs.rmSync(targetPath, { recursive: true, force: true });
    stats.freedBytes += size;
    stats.clearedPaths.push(targetPath);
  }

  async clean({ includeSharedCache = false } = {}) {
    const stats = { freedBytes: 0, clearedPaths: [] };

    // 1. Clear everything inside .pio/turbo/ (obj, ninja logs/deps, rsp flags, firmware binaries)
    if (fs.existsSync(this.turboDir)) {
      for (const entry of fs.readdirSync(this.turboDir)) {
        this._removeCacheTarget(path.join(this.turboDir, entry), stats);
      }
    }

    // 2. Clear project-level PlatformIO/Turbo metadata and build artifact caches while preserving lib/ & .pio/libdeps/
    const pioRoot = path.join(this.projectDir, '.pio');
    for (const candidate of [
      path.join(pioRoot, 'build'),
      path.join(pioRoot, '.cache'),
      path.join(pioRoot, 'turbo_metadata.json'),
      path.join(this.projectDir, '.turbo-build'),
    ]) {
      this._removeCacheTarget(candidate, stats);
    }

    // 3. Optionally clear shared global object/metadata cache for this env+framework profile
    if (includeSharedCache && this.globalCacheDir && fs.existsSync(this.globalCacheDir)) {
      this._removeCacheTarget(this.globalCacheDir, stats);
    }

    return {
      success: true,
      projectDir: this.projectDir,
      env: this.env,
      freedBytes: stats.freedBytes,
      clearedPaths: stats.clearedPaths,
    };
  }
}

module.exports = TurboEngine;
