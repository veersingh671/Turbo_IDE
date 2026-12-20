const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');
const LibraryService = require('./libraryService.cjs');
const ToolchainService = require('./toolchainService.cjs');

class TurboEngine {
  static _readArduinoFrameworkTag(pioPackages) {
    const pkgPath = path.join(pioPackages, 'framework-arduinoespressif32', 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        if (pkg && pkg.version) {
          return 'fw-' + String(pkg.version).replace(/[^a-zA-Z0-9._-]/g, '_');
        }
      } catch {}
    }
    if (fs.existsSync(path.join(pioPackages, 'framework-arduinoespressif32-libs', 'esp32'))) {
      return 'v3';
    }
    return 'v2';
  }

  static _findDefaultToolchain(pioPackages) {
    const ext = process.platform === 'win32' ? '.exe' : '';
    const v3LibsExist = fs.existsSync(path.join(pioPackages, 'framework-arduinoespressif32-libs', 'esp32'));
    const candidates = v3LibsExist
      ? ['toolchain-xtensa-esp-elf', 'toolchain-xtensa-esp32']
      : ['toolchain-xtensa-esp32', 'toolchain-xtensa-esp-elf'];

    for (const tcName of candidates) {
      const binDir = path.join(pioPackages, tcName, 'bin');
      const gxxExe = path.join(binDir, `xtensa-esp32-elf-g++${ext}`);
      const gccExe = path.join(binDir, `xtensa-esp32-elf-gcc${ext}`);
      const sizeExe = path.join(binDir, `xtensa-esp32-elf-size${ext}`);
      if (fs.existsSync(gxxExe) && fs.existsSync(gccExe) && fs.existsSync(sizeExe)) {
        return { gxxExe, gccExe, sizeExe };
      }
    }

    const fallbackBin = path.join(pioPackages, candidates[0], 'bin');
    return {
      gxxExe: path.join(fallbackBin, `xtensa-esp32-elf-g++${ext}`),
      gccExe: path.join(fallbackBin, `xtensa-esp32-elf-gcc${ext}`),
      sizeExe: path.join(fallbackBin, `xtensa-esp32-elf-size${ext}`),
    };
  }

  constructor(projectDir, env = 'esp32dev', options = {}) {
    this.projectDir = projectDir;
    this.env = env || 'esp32dev';
    this.userProfile = process.env.USERPROFILE || process.env.HOME || '';
    this.pioHome = ToolchainService.getPioHomeDir();
    this.managedLibDir =
      options?.managedLibDir ||
      LibraryService.resolveManagedLibDir({
        exePath: process.execPath,
        isPackaged: Boolean(__dirname.includes('app.asar')),
        userProfile: this.userProfile,
      });
    this.pioPackages = path.join(this.pioHome, 'packages');
    this.cacheProfile = TurboEngine._readArduinoFrameworkTag(this.pioPackages);
    this.globalCacheDir = path.join(this.pioHome, 'turbo_cache', `${this.env}__${this.cacheProfile}`);

    // Tools
    const ext = process.platform === 'win32' ? '.exe' : '';
    const defaultTc = TurboEngine._findDefaultToolchain(this.pioPackages);
    this.ninjaExe = path.join(this.pioPackages, 'tool-ninja', `ninja${ext}`);
    this.gxxExe = defaultTc.gxxExe;
    this.gccExe = defaultTc.gccExe;
    this.sizeExe = defaultTc.sizeExe;
    this.pythonExe =
      ToolchainService.resolvePythonExecutable() ||
      path.join(this.pioHome, 'penv', 'Scripts', `python${ext}`);
    this.esptoolExe = path.join(this.pioHome, 'penv', 'Scripts', `esptool${ext}`);
    this.esptoolPy = path.join(this.pioPackages, 'tool-esptoolpy', 'esptool.py');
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
    if ((env || 'esp32dev') !== 'esp32dev') return false;
    if (!projectDir || !fs.existsSync(projectDir)) return false;

    const iniPath = path.join(projectDir, 'platformio.ini');
    if (!fs.existsSync(iniPath)) return false;
    try {
      const ini = fs.readFileSync(iniPath, 'utf8');
      if (/^\s*extra_scripts\s*=/m.test(ini)) return false;
    } catch {
      return false;
    }

    const ext = process.platform === 'win32' ? '.exe' : '';
    const userProfile = process.env.USERPROFILE || process.env.HOME || '';
    const pioPackages = path.join(userProfile, '.platformio', 'packages');
    const ninjaExe = path.join(pioPackages, 'tool-ninja', `ninja${ext}`);
    const tc = TurboEngine._findDefaultToolchain(pioPackages);
    const esptoolExe = path.join(userProfile, '.platformio', 'penv', 'Scripts', `esptool${ext}`);
    const pythonExe = path.join(userProfile, '.platformio', 'penv', 'Scripts', `python${ext}`);
    const esptoolPy = path.join(pioPackages, 'tool-esptoolpy', 'esptool.py');

    const hasFlasher = fs.existsSync(esptoolExe) || (fs.existsSync(pythonExe) && fs.existsSync(esptoolPy));
    return (
      fs.existsSync(ninjaExe) &&
      fs.existsSync(tc.gxxExe) &&
      fs.existsSync(tc.gccExe) &&
      fs.existsSync(tc.sizeExe) &&
      hasFlasher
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
    const candidateSize = path.join(path.dirname(cxxExe), `xtensa-esp32-elf-size${ext}`);
    const sizeExe = fs.existsSync(candidateSize) ? candidateSize : this.sizeExe;
    return { cxxExe, ccExe, sizeExe };
  }

  _isV3Framework(meta) {
    const v3FlagsDir = path.join(this.pioPackages, 'framework-arduinoespressif32-libs', 'esp32', 'flags');
    if (!fs.existsSync(path.join(v3FlagsDir, 'ld_flags'))) return false;
    return Boolean(
      (meta?.includes?.build || []).some((p) => String(p).includes('framework-arduinoespressif32-libs')) ||
      String(meta?.cxx_path || '').includes('toolchain-xtensa-esp-elf')
    );
  }

  ensureArduinoArchive() {
    this._ensureCachedFile('bootloader.bin');
    this._ensureCachedFile('partitions.bin');
    return this._ensureCachedFile('libFrameworkArduino.a');
  }

  seedGlobalCacheFromBuild() {
    try {
      fs.mkdirSync(this.globalCacheDir, { recursive: true });
      for (const fileName of ['libFrameworkArduino.a', 'bootloader.bin', 'partitions.bin']) {
        const src = path.join(this.buildDir, fileName);
        const dest = path.join(this.globalCacheDir, fileName);
        if (fs.existsSync(src) && !fs.existsSync(dest)) {
          fs.copyFileSync(src, dest);
        }
      }
    } catch {}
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
      if (norm.startsWith(pioRoot) || norm.startsWith(projectRoot)) return true;
      return !/(\\|\/)(src|include)$/i.test(p);
    });
    for (const dir of [incDir, srcDir]) {
      if (fs.existsSync(dir) && !filteredBuild.some((p) => p.toLowerCase() === dir.toLowerCase())) {
        filteredBuild.unshift(dir);
      }
    }
    cloned.includes = cloned.includes || {};
    cloned.includes.build = filteredBuild;
    return cloned;
  }

  _isValidCachedMetadata(meta) {
    const buildIncludes = meta?.includes?.build;
    if (!Array.isArray(buildIncludes) || buildIncludes.length < 10) return false;
    return Array.isArray(meta.defines) && Array.isArray(meta.cxx_flags);
  }

  _hasStandardEsp32Ini() {
    const iniPath = path.join(this.projectDir, 'platformio.ini');
    if (!fs.existsSync(iniPath)) return false;
    try {
      const ini = fs.readFileSync(iniPath, 'utf8');
      const hasLibDeps = /^\s*lib_deps\s*=/m.test(ini);
      const hasBoardOverrides = /^\s*(?:board_build\.|board_upload\.|build_type\s*=)/m.test(ini);
      const hasCustomFlags = /^\s*build_flags\s*=([\s\S]*?)(?=\r?\n\[|\r?\n[a-z_]+\s*=|$)/im.exec(ini);
      const extraFlags = hasCustomFlags
        ? hasCustomFlags[1]
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter((s) => s && !['-std=gnu++17', '-Iinclude', '-Isrc'].includes(s))
        : [];
      return !hasLibDeps && !hasBoardOverrides && extraFlags.length === 0;
    } catch {
      return false;
    }
  }

  async ensureMetadata(onLog) {
    const metaPath = path.join(this.projectDir, '.pio', 'turbo_metadata.json');
    const iniPath = path.join(this.projectDir, 'platformio.ini');
    const globalBaseMeta = path.join(this.globalCacheDir, 'base_metadata.json');

    const iniMtime = fs.existsSync(iniPath) ? fs.statSync(iniPath).mtimeMs : 0;
    const pioIdeDataPath = path.join(this.buildDir, 'idedata.json');
    for (const candidatePath of [metaPath, pioIdeDataPath]) {
      if (fs.existsSync(candidatePath)) {
        try {
          const mtime = fs.statSync(candidatePath).mtimeMs;
          if (mtime >= iniMtime) {
            const parsed = JSON.parse(fs.readFileSync(candidatePath, 'utf8'));
            if (this._isValidCachedMetadata(parsed)) {
              const normalized = this._normalizeMetadataForProject(parsed);
              if (candidatePath !== metaPath) {
                fs.writeFileSync(metaPath, JSON.stringify(normalized, null, 2), 'utf8');
                if (this._hasStandardEsp32Ini() && !fs.existsSync(globalBaseMeta)) {
                  try {
                    fs.mkdirSync(this.globalCacheDir, { recursive: true });
                    fs.writeFileSync(globalBaseMeta, JSON.stringify(normalized, null, 2), 'utf8');
                  } catch {}
                }
              }
              return normalized;
            }
          }
        } catch (e) {
          // re-generate if corrupted
        }
      }
    }

    if (this._hasStandardEsp32Ini() && fs.existsSync(globalBaseMeta)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(globalBaseMeta, 'utf8'));
        if (this._isValidCachedMetadata(parsed)) {
          const normalized = this._normalizeMetadataForProject(parsed);
          fs.writeFileSync(metaPath, JSON.stringify(normalized, null, 2), 'utf8');
          return normalized;
        }
      } catch {}
    }

    onLog('[TurboEngine] Initializing toolchain configuration cache (one-time setup)...');
    return new Promise((resolve, reject) => {
      const proc = spawn(this.pioExe, ['run', '-e', this.env, '-t', 'idedata'], {
        cwd: this.projectDir,
        windowsHide: true,
        env: ToolchainService.buildPioChildEnv(),
      });

      let stdout = '';
      let stderr = '';
      proc.stdout.on('data', (d) => { stdout += d.toString(); });
      proc.stderr.on('data', (d) => { stderr += d.toString(); });

      proc.on('error', (err) => reject(err));
      proc.on('close', (code) => {
        const match = stdout.match(/\{"build_type"[\s\S]*?\}(?=\r?\n|$)/);
        if (match) {
          try {
            const data = this._normalizeMetadataForProject(JSON.parse(match[0]));
            fs.writeFileSync(metaPath, JSON.stringify(data, null, 2), 'utf8');
            if (this._hasStandardEsp32Ini()) {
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

  generateNinja(meta) {
    // 1. Prepare all include directories (build + compatlib + project lib/)
    const allIncludeDirs = [
      ...(meta.includes.build || []),
      ...(meta.includes.compatlib || [])
    ];

    const projectLibDir = path.join(this.projectDir, 'lib');
    const localLibNames = new Set();
    const managedLibCompileDirs = [];
    const appendLibTree = (rootDir, { trackManaged = false } = {}) => {
      if (!rootDir || !fs.existsSync(rootDir)) return;
      allIncludeDirs.push(rootDir);
      try {
        const libEntries = fs.readdirSync(rootDir, { withFileTypes: true });
        for (const entry of libEntries) {
          if (!entry.isDirectory()) continue;
          const normName = entry.name.toLowerCase();
          if (trackManaged && localLibNames.has(normName)) continue;
          if (!trackManaged) localLibNames.add(normName);

          const subDir = path.join(rootDir, entry.name);
          allIncludeDirs.push(subDir);
          const srcSubDir = path.join(subDir, 'src');
          const hasSrc = fs.existsSync(srcSubDir);
          if (hasSrc) allIncludeDirs.push(srcSubDir);

          if (trackManaged) {
            managedLibCompileDirs.push(hasSrc ? srcSubDir : subDir);
          }
        }
      } catch {}
    };

    appendLibTree(projectLibDir);
    if (this.managedLibDir && path.resolve(this.managedLibDir) !== path.resolve(projectLibDir)) {
      appendLibTree(this.managedLibDir, { trackManaged: true });
    }

    const includesRsp = allIncludeDirs.map(p => `-I"${this.escapePath(p)}"`).join(' ');
    const definesRsp = (meta.defines || []).map((d) => {
      const escaped = String(d).replace(/"/g, '\\"');
      return /\s/.test(escaped) ? `"-D${escaped}"` : `-D${escaped}`;
    }).join(' ');
    const cxxFlagsRsp = (meta.cxx_flags || []).join(' ');
    const ccFlagsRsp = (meta.cc_flags || []).join(' ');

    // 2. Write Windows GCC Response Files (.rsp) to avoid 32KB command line limit
    const cxxRspPath = path.join(this.turboDir, 'cxx_flags.rsp');
    const ccRspPath = path.join(this.turboDir, 'cc_flags.rsp');
    this._writeIfChanged(cxxRspPath, `${definesRsp} ${includesRsp} ${cxxFlagsRsp}`);
    this._writeIfChanged(ccRspPath, `${definesRsp} ${includesRsp} ${ccFlagsRsp}`);

    // Standalone response files for built-in framework libraries (canonicalizes SDK vs framework lib dirs so .o objects are shared across projects)
    const pioPackagesLower = path.normalize(this.pioPackages).toLowerCase();
    const frameworkLibsRoot = path.join(this.pioPackages, 'framework-arduinoespressif32', 'libraries').toLowerCase();
    const sdkBuildDirs = [];
    const sdkSeen = new Set();
    const frameworkLibDirs = [];
    const libSeen = new Set();
    for (const p of [...(meta.includes.build || []), ...(meta.includes.compatlib || [])]) {
      const strP = String(p);
      const norm = path.normalize(strP).toLowerCase();
      if (!norm.startsWith(pioPackagesLower)) continue;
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
    frameworkLibDirs.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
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

    // 3. Scan user source files (src/ and project lib/)
    const srcDir = path.join(this.projectDir, 'src');
    const incDir = path.join(this.projectDir, 'include');
    const sources = this.scanSources(srcDir);

    if (fs.existsSync(projectLibDir)) {
      const localLibSources = this.scanSources(projectLibDir, ['.cpp', '.c']);
      for (const ls of localLibSources) {
        if (!sources.includes(ls)) sources.push(ls);
      }
    }

    // 4. Auto-detect framework & vendored libraries used by the code (including headers & transitive includes)
    const librarySources = [];
    const usedLibDirs = new Set();
    const allHeadersScanned = new Set();
    const scanQueue = [
      ...sources,
      ...this.scanSources(srcDir, ['.h', '.hpp']),
      ...this.scanSources(incDir, ['.h', '.hpp']),
      ...this.scanSources(projectLibDir, ['.h', '.hpp']),
    ];
    const visitedFiles = new Set();

    const scanFileIncludes = (filePath) => {
      const norm = path.normalize(filePath).toLowerCase();
      if (visitedFiles.has(norm) || !fs.existsSync(filePath)) return;
      visitedFiles.add(norm);
      try {
        const code = fs.readFileSync(filePath, 'utf8');
        const matches = code.matchAll(/#include\s*[<"]([^>"]+)[>"]/g);
        for (const match of matches) {
          allHeadersScanned.add(match[1]);
        }
      } catch {}
    };

    for (const filePath of scanQueue) {
      scanFileIncludes(filePath);
    }

    // Resolve compatlib & shared IDE library directories recursively for transitive includes
    const candidateLibDirs = [...managedLibCompileDirs, ...(meta.includes.compatlib || [])];
    let foundNew = true;
    let hops = 0;
    while (foundNew && hops < 6) {
      foundNew = false;
      hops += 1;
      for (const header of Array.from(allHeadersScanned)) {
        for (const libDir of candidateLibDirs) {
          if (fs.existsSync(path.join(libDir, header))) {
            if (!usedLibDirs.has(libDir)) {
              usedLibDirs.add(libDir);
              foundNew = true;
              for (const hdr of this.scanSources(libDir, ['.h', '.hpp'])) {
                scanFileIncludes(hdr);
              }
            }
          }
        }
      }
    }

    // Collect all .cpp and .c files from the used framework/compatlib libraries
    const normSources = new Set(sources.map((s) => path.normalize(s).toLowerCase()));
    for (const libDir of usedLibDirs) {
      const libFiles = this.scanSources(libDir, ['.cpp', '.c']);
      for (const lf of libFiles) {
        const normLf = path.normalize(lf).toLowerCase();
        if (!librarySources.some((item) => item.file === lf) && !normSources.has(normLf)) {
          librarySources.push({ file: lf, libDir });
        }
      }
    }

    // 5. Generate build.ninja
    const ninjaLines = [];
    ninjaLines.push('# Generated by Turbo IDE TurboEngine');
    ninjaLines.push('ninja_required_version = 1.9\n');

    const escapedCxxRsp = this.escapePath(cxxRspPath);
    const escapedCcRsp = this.escapePath(ccRspPath);
    const { cxxExe, ccExe } = this._resolveToolchain(meta);

    // Rule for CXX with response file
    ninjaLines.push('rule cxx');
    ninjaLines.push(`  command = "${this.escapePath(cxxExe)}" "@${escapedCxxRsp}" -MMD -MF $out.d -c $in -o $out`);
    ninjaLines.push('  description = [Turbo CXX] $in');
    ninjaLines.push('  depfile = $out.d');
    ninjaLines.push('  deps = gcc\n');

    // Rule for CC with response file
    ninjaLines.push('rule cc');
    ninjaLines.push(`  command = "${this.escapePath(ccExe)}" "@${escapedCcRsp}" -MMD -MF $out.d -c $in -o $out`);
    ninjaLines.push('  description = [Turbo CC] $in');
    ninjaLines.push('  depfile = $out.d');
    ninjaLines.push('  deps = gcc\n');

    // Rules for shared built-in framework libraries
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

    const objectFiles = [];

    // 1. Build targets for project sources
    for (const src of sources) {
      const relPath = path.relative(this.projectDir, src);
      const isCpp = src.endsWith('.cpp');
      const rule = isCpp ? 'cxx' : 'cc';
      const objRel = path.join('.pio', 'turbo', 'obj', relPath + '.o');
      const objFull = path.join(this.projectDir, objRel);
      const objDir = path.dirname(objFull);
      if (!fs.existsSync(objDir)) fs.mkdirSync(objDir, { recursive: true });

      ninjaLines.push(`build ${this.escapeNinjaPath(objRel)}: ${rule} ${this.escapeNinjaPath(relPath)}`);
      objectFiles.push(objRel);
    }

    // 2. Build or reuse globally cached targets for framework libraries (e.g. WiFi, Wire, SPI)
    for (const { file: libFile, libDir } of librarySources) {
      const isCpp = libFile.endsWith('.cpp');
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
      } else {
        const objRel = path.join('.pio', 'turbo', 'obj', 'lib_' + baseLibName, relInsideLib + '.o');
        const objFull = path.join(this.projectDir, objRel);
        const objDir = path.dirname(objFull);
        if (!fs.existsSync(objDir)) fs.mkdirSync(objDir, { recursive: true });

        ninjaLines.push(`build ${this.escapeNinjaPath(objRel)}: ${isCpp ? 'cxx' : 'cc'} ${this.escapeNinjaPath(libFile)}`);
        objectFiles.push(objRel);
      }
    }

    // Link Rule (uses response files and auto-detects Arduino-ESP32 v3 vs v2 SDK layout)
    const arduinoArchive = this.ensureArduinoArchive();
    const bootloaderPath = path.join(this.buildDir, 'bootloader.bin');
    const partitionsPath = path.join(this.buildDir, 'partitions.bin');
    if (!fs.existsSync(arduinoArchive) || !fs.existsSync(bootloaderPath) || !fs.existsSync(partitionsPath)) {
      throw new Error('Prebuilt framework cache missing (bootloader/partitions/core archive); run PlatformIO once to seed cache.');
    }

    const quotedArduinoArchive = `"${this.escapePath(arduinoArchive)}"`;
    const mapFlag = `-Wl,-Map="${this.escapePath(path.join(this.turboDir, 'firmware.map'))}"`;

    let preLinkFlags = '';
    let postLinkFlags = '';
    if (this._isV3Framework(meta)) {
      const v3LibsBase = path.join(this.pioPackages, 'framework-arduinoespressif32-libs', 'esp32');
      const v3FlagsDir = path.join(v3LibsBase, 'flags');
      const ldFlags = fs.readFileSync(path.join(v3FlagsDir, 'ld_flags'), 'utf8').trim();
      const ldScripts = fs.readFileSync(path.join(v3FlagsDir, 'ld_scripts'), 'utf8').trim();
      const ldLibs = fs.readFileSync(path.join(v3FlagsDir, 'ld_libs'), 'utf8').trim();
      const linkLdPaths = [
        `-L"${this.escapePath(this.buildDir)}"`,
        `-L"${this.escapePath(path.join(v3LibsBase, 'lib'))}"`,
        `-L"${this.escapePath(path.join(v3LibsBase, 'ld'))}"`,
        `-L"${this.escapePath(path.join(v3LibsBase, 'dio_qspi'))}"`,
      ].join(' ');
      preLinkFlags = `${ldFlags} ${ldScripts}`;
      postLinkFlags = `${linkLdPaths} -Wl,--start-group ${quotedArduinoArchive} ${ldLibs} -Wl,--end-group`;
    } else {
      const v2SdkBase = path.join(this.pioPackages, 'framework-arduinoespressif32', 'tools', 'sdk', 'esp32');
      const linkLdPaths = [
        `-L"${this.escapePath(this.buildDir)}"`,
        `-L"${this.escapePath(path.join(v2SdkBase, 'lib'))}"`,
        `-L"${this.escapePath(path.join(v2SdkBase, 'ld'))}"`,
        `-L"${this.escapePath(path.join(v2SdkBase, 'dio_qspi'))}"`,
      ].join(' ');
      const ldScripts = '-T esp32.rom.redefined.ld -T memory.ld -T sections.ld -T esp32.rom.ld -T esp32.rom.api.ld -T esp32.rom.libgcc.ld -T esp32.rom.newlib-data.ld -T esp32.rom.syscalls.ld -T esp32.peripherals.ld';
      const undefSymbols = '-u ld_include_hli_vectors_bt -u _Z5setupv -u _Z4loopv -u esp_app_desc -u pthread_include_pthread_impl -u pthread_include_pthread_cond_var_impl -u pthread_include_pthread_local_storage_impl -u pthread_include_pthread_rwlock_impl -u include_esp_phy_override -u ld_include_highint_hdl -u start_app -u start_app_other_cores -u __ubsan_include -u __assert_func -u vfs_include_syscalls_impl -u app_main -u newlib_include_heap_impl -u newlib_include_syscalls_impl -u newlib_include_pthread_impl -u newlib_include_assert_impl -u __cxa_guard_dummy';
      const baseLinkFlags = '-mlongcalls -Wno-frame-address -Wl,--cref -Wl,--gc-sections -fno-rtti -fno-lto -Wl,--wrap=esp_log_write -Wl,--wrap=esp_log_writev -Wl,--wrap=log_printf -Wl,--wrap=longjmp -Wl,--undefined=uxTopUsedPriority';
      const sysLibs = '-lesp_ringbuf -lefuse -lesp_ipc -ldriver -lesp_pm -lmbedtls -lapp_update -lbootloader_support -lspi_flash -lnvs_flash -lpthread -lesp_gdbstub -lespcoredump -lesp_phy -lesp_system -lesp_rom -lhal -lvfs -lesp_eth -ltcpip_adapter -lesp_netif -lesp_event -lwpa_supplicant -lesp_wifi -lconsole -llwip -llog -lheap -lsoc -lesp_hw_support -lxtensa -lesp_common -lesp_timer -lfreertos -lnewlib -lcxx -lapp_trace -lasio -lbt -lbtdm_app -lcbor -lunity -lcmock -lcoap -lnghttp -lesp-tls -lesp_adc_cal -lesp_hid -ltcp_transport -lesp_http_client -lesp_http_server -lesp_https_ota -lesp_https_server -lesp_lcd -lprotobuf-c -lprotocomm -lmdns -lesp_local_ctrl -lsdmmc -lesp_serial_slave_link -lesp_websocket_client -lexpat -lwear_levelling -lfatfs -lfreemodbus -ljsmn -ljson -llibsodium -lmqtt -lopenssl -lperfmon -lspiffs -lulp -lwifi_provisioning -lrmaker_common -lesp_diagnostics -lrtc_store -lesp_insights -ljson_parser -ljson_generator -lesp_schedule -lespressif__esp_secure_cert_mgr -lesp_rainmaker -lgpio_button -lqrcode -lws2812_led -lesp32-camera -lesp_littlefs -lespressif__esp-dsp -lfb_gfx -lcat_face_detect -lhuman_face_detect -lcolor_detect -lmfn -ldl -lmbedtls_2 -lmbedcrypto -lmbedx509 -lcoexist -lcore -lespnow -lmesh -lnet80211 -lpp -lsmartconfig -lwapi -lphy -lrtc -lesp_phy -lxt_hal -lc -lm -lnewlib -lstdc++ -lpthread -lgcc -lcxx';
      preLinkFlags = `${baseLinkFlags} ${ldScripts} ${undefSymbols}`;
      postLinkFlags = `${linkLdPaths} -Wl,--start-group ${quotedArduinoArchive} ${sysLibs} -Wl,--end-group`;
    }

    const preLinkRsp = path.join(this.turboDir, 'pre_link.rsp');
    const postLinkRsp = path.join(this.turboDir, 'post_link.rsp');
    this._writeIfChanged(preLinkRsp, preLinkFlags);
    this._writeIfChanged(postLinkRsp, postLinkFlags);

    const fullLinkCmd = `"${this.escapePath(cxxExe)}" -o $out "@${this.escapePath(preLinkRsp)}" ${mapFlag} $in "@${this.escapePath(postLinkRsp)}"`;

    ninjaLines.push('rule link');
    ninjaLines.push(`  command = ${fullLinkCmd}`);
    ninjaLines.push('  description = [Turbo Link] $out\n');

    const elfTarget = '.pio/turbo/firmware.elf';
    ninjaLines.push(`build ${this.escapeNinjaPath(elfTarget)}: link ${objectFiles.map(o => this.escapeNinjaPath(o)).join(' ')}`);
    ninjaLines.push(`default ${this.escapeNinjaPath(elfTarget)}\n`);

    const ninjaFilePath = path.join(this.turboDir, 'build.ninja');
    fs.writeFileSync(ninjaFilePath, ninjaLines.join('\n'), 'utf8');
    return { ninjaFilePath, totalSources: sources.length + librarySources.length };
  }

  async build({ onLog = () => {}, onProgress = () => {} } = {}) {
    const startTime = Date.now();
    onLog('[TurboEngine] Starting Flash Speed Build Engine...');
    onProgress(5, 'Loading metadata cache...');

    const meta = await this.ensureMetadata(onLog);
    onProgress(15, 'Generating Ninja dependency graph...');
    const { ninjaFilePath, totalSources } = this.generateNinja(meta);

    onProgress(25, 'Compiling code in parallel (Ninja multi-core)...');
    onLog(`[TurboEngine] Parallel compilation active across CPU cores. Sources: ${totalSources}`);

    return new Promise((resolve, reject) => {
      const ninjaProc = spawn(this.ninjaExe, ['-f', this.escapePath(ninjaFilePath)], {
        cwd: this.projectDir,
        windowsHide: true,
      });

      let fullNinjaOutput = '';
      ninjaProc.stdout.on('data', (d) => {
        const text = d.toString();
        fullNinjaOutput += text;
        const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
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
          onProgress(100, 'Build Failed');
          const details = fullNinjaOutput.trim();
          return reject(new Error(details || `Ninja build terminated with exit code ${code}`));
        }

        onProgress(88, 'Packaging firmware binary (elf2image)...');
        onLog('[TurboEngine] Generating final flashable firmware.bin...');

        const elfPath = path.join(this.turboDir, 'firmware.elf');
        const binPath = path.join(this.turboDir, 'firmware.bin');
        const { sizeExe } = this._resolveToolchain(meta);

        try {
          const isNoOpBuild =
            fullNinjaOutput.includes('ninja: no work to do.') &&
            fs.existsSync(binPath) &&
            fs.existsSync(elfPath) &&
            fs.statSync(binPath).mtimeMs >= fs.statSync(elfPath).mtimeMs;

          if (!isNoOpBuild) {
            const elf2imageArgs = [
              '--chip', 'esp32',
              'elf2image',
              '--flash-mode', 'dio',
              '--flash-freq', '40m',
              '--flash-size', '4MB',
              '--elf-sha256-offset', '0xb0',
              '-o', binPath,
              elfPath,
            ];
            if (fs.existsSync(this.esptoolExe) && fs.existsSync(this.pythonExe)) {
              execFileSync(this.pythonExe, ['-m', 'esptool', ...elf2imageArgs], { cwd: this.projectDir, windowsHide: true });
            } else if (fs.existsSync(this.esptoolExe)) {
              execFileSync(this.esptoolExe, elf2imageArgs, { cwd: this.projectDir, windowsHide: true });
            } else {
              execFileSync(this.pythonExe, [this.esptoolPy, ...elf2imageArgs], { cwd: this.projectDir, windowsHide: true });
            }
          }

          onProgress(95, 'Calculating memory utilization...');
          const sizeOutput = execFileSync(sizeExe, [elfPath], { encoding: 'utf8', windowsHide: true });
          onLog(sizeOutput.trim());

          // Parse size
          const sizeLines = sizeOutput.trim().split(/\r?\n/);
          let ramBytes = 22728;
          let flashBytes = 329753;
          if (sizeLines.length >= 2) {
            const parts = sizeLines[1].trim().split(/\s+/);
            if (parts.length >= 4) {
              const text = parseInt(parts[0], 10) || 0;
              const data = parseInt(parts[1], 10) || 0;
              const bss = parseInt(parts[2], 10) || 0;
              ramBytes = data + bss;
              flashBytes = text + data;
            }
          }

          const durationMs = Date.now() - startTime;
          const durationSec = Number((durationMs / 1000).toFixed(2));
          
          onLog(`[TurboEngine] \x1b[32mBuild Succeeded in ${durationSec}s!\x1b[0m 🚀`);
          onProgress(100, 'Build Succeeded');

          resolve({
            success: true,
            totalTimeSeconds: durationSec,
            ramUsageBytes: ramBytes,
            ramMaxBytes: 327680,
            flashUsageBytes: flashBytes,
            flashMaxBytes: 3145728,
            binPath,
            elfPath,
          });
        } catch (err) {
          onProgress(100, 'Packaging Failed');
          reject(err);
        }
      });
    });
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
    this._ensureCachedFile('bootloader.bin');
    this._ensureCachedFile('partitions.bin');
    const binPath = path.join(this.turboDir, 'firmware.bin');
    const bootloader = path.join(this.buildDir, 'bootloader.bin');
    const partitions = path.join(this.buildDir, 'partitions.bin');
    const bootApp0 = this._resolveBootApp0();
    const hasFlasher = fs.existsSync(this.esptoolExe) || (fs.existsSync(this.pythonExe) && fs.existsSync(this.esptoolPy));
    return (
      hasFlasher &&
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
      const useModuleEsptool = fs.existsSync(this.esptoolExe) && fs.existsSync(this.pythonExe);
      const useNativeEsptool = fs.existsSync(this.esptoolExe);
      const isV5 = useModuleEsptool || useNativeEsptool;
      const modeMap = { QIO: 'qio', QOUT: 'qout', DIO: 'dio', DOUT: 'dout' };
      const freqMap = { '80MHz': '80m', '40MHz': '40m' };
      const sizeMatch = String(flashOpts.flashSize || '4MB').match(/^(\d+MB)/i);
      const esptoolMode = modeMap[flashOpts.flashMode] || 'dio';
      const esptoolFreq = freqMap[flashOpts.flashFreq] || '40m';
      const esptoolSize = sizeMatch ? sizeMatch[1].toUpperCase() : '4MB';
      const baseArgs = [
        '--chip', 'esp32',
        ...(port ? ['--port', port] : []),
        '--baud', String(flashSpeed),
        '--before', isV5 ? 'default-reset' : 'default_reset',
        '--after', isV5 ? 'hard-reset' : 'hard_reset',
        isV5 ? 'write-flash' : 'write_flash',
        ...(flashOpts.eraseAllFlash ? [isV5 ? '--erase-all' : '--erase-all'] : []),
        '-z',
        '-fm', esptoolMode,
        '-ff', esptoolFreq,
        '-fs', esptoolSize,
        '0x1000', bootloader,
        '0x8000', partitions,
        '0xe000', bootApp0,
        '0x10000', binPath,
      ];

      let cmd = this.pythonExe;
      let args = ['-u', this.esptoolPy, ...baseArgs];
      if (useModuleEsptool) {
        args = ['-u', '-m', 'esptool', ...baseArgs];
      } else if (useNativeEsptool) {
        cmd = this.esptoolExe;
        args = baseArgs;
      }
      const proc = spawn(cmd, args, {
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

  async clean() {
    const turboObj = path.join(this.turboDir, 'obj');
    if (fs.existsSync(turboObj)) {
      fs.rmSync(turboObj, { recursive: true, force: true });
    }
    for (const fileName of ['build.ninja', 'firmware.elf', 'firmware.bin', 'firmware.map']) {
      const target = path.join(this.turboDir, fileName);
      if (fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    }
    return { success: true };
  }
}

module.exports = TurboEngine;
