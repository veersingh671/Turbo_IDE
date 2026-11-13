const fs = require('fs');
const path = require('path');
const { spawn, execSync } = require('child_process');

class TurboEngine {
  constructor(projectDir) {
    this.projectDir = projectDir;
    this.userProfile = process.env.USERPROFILE || process.env.HOME || '';
    this.pioPackages = path.join(this.userProfile, '.platformio', 'packages');
    
    // Tools
    this.ninjaExe = path.join(this.pioPackages, 'tool-ninja', 'ninja.exe');
    this.gxxExe = path.join(this.pioPackages, 'toolchain-xtensa-esp32', 'bin', 'xtensa-esp32-elf-g++.exe');
    this.gccExe = path.join(this.pioPackages, 'toolchain-xtensa-esp32', 'bin', 'xtensa-esp32-elf-gcc.exe');
    this.sizeExe = path.join(this.pioPackages, 'toolchain-xtensa-esp32', 'bin', 'xtensa-esp32-elf-size.exe');
    this.pythonExe = path.join(this.userProfile, '.platformio', 'penv', 'Scripts', 'python.exe');
    this.esptoolPy = path.join(this.pioPackages, 'tool-esptoolpy', 'esptool.py');
    this.pioExe = path.join(this.userProfile, '.platformio', 'penv', 'Scripts', 'pio.exe');

    this.buildDir = path.join(projectDir, '.pio', 'build', 'esp32dev');
    this.turboDir = path.join(projectDir, '.pio', 'turbo');
    if (!fs.existsSync(this.turboDir)) {
      fs.mkdirSync(this.turboDir, { recursive: true });
    }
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

  ensureArduinoArchive() {
    const targetArchive = path.join(this.buildDir, 'libFrameworkArduino.a');
    if (fs.existsSync(targetArchive)) return targetArchive;

    const globalCacheDir = path.join(this.userProfile, '.platformio', 'turbo_cache', 'esp32dev');
    const globalCacheArchive = path.join(globalCacheDir, 'libFrameworkArduino.a');
    const rootWsArchive = 'C:/Users/chira/OneDrive/Desktop/IOT_BOX_FIRMWARE/.pio/build/esp32dev/libFrameworkArduino.a';

    fs.mkdirSync(this.buildDir, { recursive: true });

    if (fs.existsSync(globalCacheArchive)) {
      fs.copyFileSync(globalCacheArchive, targetArchive);
      return targetArchive;
    }

    if (fs.existsSync(rootWsArchive)) {
      fs.mkdirSync(globalCacheDir, { recursive: true });
      fs.copyFileSync(rootWsArchive, globalCacheArchive);
      fs.copyFileSync(rootWsArchive, targetArchive);
      return targetArchive;
    }

    return targetArchive;
  }

  async ensureMetadata(onLog) {
    const metaPath = path.join(this.projectDir, '.pio', 'turbo_metadata.json');
    if (fs.existsSync(metaPath)) {
      try {
        return JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      } catch (e) {
        // re-generate if corrupted
      }
    }

    onLog('[TurboEngine] Initializing toolchain configuration cache (one-time setup)...');
    return new Promise((resolve, reject) => {
      const proc = spawn(this.pioExe, ['run', '-t', 'idedata'], {
        cwd: this.projectDir,
        windowsHide: true,
      });

      let stdout = '';
      proc.stdout.on('data', (d) => { stdout += d.toString(); });
      proc.stderr.on('data', () => {});

      proc.on('close', (code) => {
        const match = stdout.match(/\{"build_type"[\s\S]*?\}(?=\r?\n|$)/);
        if (match) {
          try {
            const data = JSON.parse(match[0]);
            fs.writeFileSync(metaPath, JSON.stringify(data, null, 2), 'utf8');
            onLog('[TurboEngine] Toolchain and framework configuration cached successfully.');
            resolve(data);
          } catch (err) {
            reject(new Error('Failed to parse toolchain metadata: ' + err.message));
          }
        } else {
          reject(new Error('Failed to extract toolchain configuration metadata.'));
        }
      });
    });
  }

  generateNinja(meta) {
    // 1. Prepare all include directories (build + compatlib + project lib/)
    const allIncludeDirs = [
      ...(meta.includes.build || []),
      ...(meta.includes.compatlib || [])
    ];

    const projectLibDir = path.join(this.projectDir, 'lib');
    if (fs.existsSync(projectLibDir)) {
      allIncludeDirs.push(projectLibDir);
      try {
        const libEntries = fs.readdirSync(projectLibDir, { withFileTypes: true });
        for (const entry of libEntries) {
          if (entry.isDirectory()) {
            const subDir = path.join(projectLibDir, entry.name);
            allIncludeDirs.push(subDir);
            const srcSubDir = path.join(subDir, 'src');
            if (fs.existsSync(srcSubDir)) allIncludeDirs.push(srcSubDir);
          }
        }
      } catch {}
    }

    const includesRsp = allIncludeDirs.map(p => `-I"${this.escapePath(p)}"`).join(' ');
    const definesRsp = meta.defines.map(d => `-D${d}`).join(' ');
    const cxxFlagsRsp = (meta.cxx_flags || []).join(' ');
    const ccFlagsRsp = (meta.cc_flags || []).join(' ');

    // 2. Write Windows GCC Response Files (.rsp) to avoid 32KB command line limit
    const cxxRspPath = path.join(this.turboDir, 'cxx_flags.rsp');
    const ccRspPath = path.join(this.turboDir, 'cc_flags.rsp');
    fs.writeFileSync(cxxRspPath, `${definesRsp} ${includesRsp} ${cxxFlagsRsp}`, 'utf8');
    fs.writeFileSync(ccRspPath, `${definesRsp} ${includesRsp} ${ccFlagsRsp}`, 'utf8');

    // 3. Scan user source files (src/ and project lib/)
    const srcDir = path.join(this.projectDir, 'src');
    const sources = this.scanSources(srcDir);

    if (fs.existsSync(projectLibDir)) {
      const localLibSources = this.scanSources(projectLibDir, ['.cpp', '.c']);
      for (const ls of localLibSources) {
        if (!sources.includes(ls)) sources.push(ls);
      }
    }

    // 4. Auto-detect framework & vendored libraries used by the code
    const librarySources = [];
    const usedLibDirs = new Set();
    const allHeadersScanned = new Set();

    for (const src of sources) {
      if (!fs.existsSync(src)) continue;
      const code = fs.readFileSync(src, 'utf8');
      const matches = code.matchAll(/#include\s*[<"]([^>"]+)[>"]/g);
      for (const match of matches) {
        allHeadersScanned.add(match[1]);
      }
    }

    // Resolve which compatlib directories match the scanned headers
    for (const header of allHeadersScanned) {
      for (const libDir of (meta.includes.compatlib || [])) {
        if (fs.existsSync(path.join(libDir, header))) {
          usedLibDirs.add(libDir);
        }
      }
    }

    // Collect all .cpp and .c files from the used framework libraries
    const normSources = new Set(sources.map((s) => path.normalize(s).toLowerCase()));
    for (const libDir of usedLibDirs) {
      const libFiles = this.scanSources(libDir, ['.cpp', '.c']);
      for (const lf of libFiles) {
        const normLf = path.normalize(lf).toLowerCase();
        if (!librarySources.includes(lf) && !normSources.has(normLf)) {
          librarySources.push(lf);
        }
      }
    }

    // 5. Generate build.ninja
    const ninjaLines = [];
    ninjaLines.push('# Generated by IoT Micro Studio Turbo Engine');
    ninjaLines.push('ninja_required_version = 1.9\n');

    const escapedCxxRsp = this.escapePath(cxxRspPath);
    const escapedCcRsp = this.escapePath(ccRspPath);

    // Rule for CXX with response file
    ninjaLines.push('rule cxx');
    ninjaLines.push(`  command = "${this.escapePath(this.gxxExe)}" "@${escapedCxxRsp}" -MMD -MF $out.d -c $in -o $out`);
    ninjaLines.push('  description = [Turbo CXX] $in');
    ninjaLines.push('  depfile = $out.d');
    ninjaLines.push('  deps = gcc\n');

    // Rule for CC with response file
    ninjaLines.push('rule cc');
    ninjaLines.push(`  command = "${this.escapePath(this.gccExe)}" "@${escapedCcRsp}" -MMD -MF $out.d -c $in -o $out`);
    ninjaLines.push('  description = [Turbo CC] $in');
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

    // 2. Build targets for used framework libraries (e.g. WiFi, Wire, SPI)
    for (const libFile of librarySources) {
      const isCpp = libFile.endsWith('.cpp');
      const rule = isCpp ? 'cxx' : 'cc';
      const baseLibName = path.basename(path.dirname(libFile)) === 'src'
        ? path.basename(path.dirname(path.dirname(libFile)))
        : path.basename(path.dirname(libFile));
      const objRel = path.join('.pio', 'turbo', 'obj', 'lib_' + baseLibName, path.basename(libFile) + '.o');
      const objFull = path.join(this.projectDir, objRel);
      const objDir = path.dirname(objFull);
      if (!fs.existsSync(objDir)) fs.mkdirSync(objDir, { recursive: true });

      ninjaLines.push(`build ${this.escapeNinjaPath(objRel)}: ${rule} ${this.escapeNinjaPath(libFile)}`);
      objectFiles.push(objRel);
    }

    // Link Rule
    const linkLdPaths = [
      `-L"${this.escapePath(this.buildDir)}"`,
      `-L"${this.escapePath(path.join(this.pioPackages, 'framework-arduinoespressif32', 'tools', 'sdk', 'esp32', 'lib'))}"`,
      `-L"${this.escapePath(path.join(this.pioPackages, 'framework-arduinoespressif32', 'tools', 'sdk', 'esp32', 'ld'))}"`,
      `-L"${this.escapePath(path.join(this.pioPackages, 'framework-arduinoespressif32', 'tools', 'sdk', 'esp32', 'dio_qspi'))}"`
    ].join(' ');

    const ldScripts = '-T esp32.rom.redefined.ld -T memory.ld -T sections.ld -T esp32.rom.ld -T esp32.rom.api.ld -T esp32.rom.libgcc.ld -T esp32.rom.newlib-data.ld -T esp32.rom.syscalls.ld -T esp32.peripherals.ld';
    const undefSymbols = '-u ld_include_hli_vectors_bt -u _Z5setupv -u _Z4loopv -u esp_app_desc -u pthread_include_pthread_impl -u pthread_include_pthread_cond_var_impl -u pthread_include_pthread_local_storage_impl -u pthread_include_pthread_rwlock_impl -u include_esp_phy_override -u ld_include_highint_hdl -u start_app -u start_app_other_cores -u __ubsan_include -u __assert_func -u vfs_include_syscalls_impl -u app_main -u newlib_include_heap_impl -u newlib_include_syscalls_impl -u newlib_include_pthread_impl -u newlib_include_assert_impl -u __cxa_guard_dummy';
    const baseLinkFlags = '-mlongcalls -Wno-frame-address -Wl,--cref -Wl,--gc-sections -fno-rtti -fno-lto -Wl,--wrap=esp_log_write -Wl,--wrap=esp_log_writev -Wl,--wrap=log_printf -Wl,--wrap=longjmp -Wl,--undefined=uxTopUsedPriority';
    const mapFlag = `-Wl,-Map="${this.escapePath(path.join(this.turboDir, 'firmware.map'))}"`;

    this.ensureArduinoArchive();
    const arduinoArchive = `"${this.escapePath(path.join(this.buildDir, 'libFrameworkArduino.a'))}"`;
    const sysLibs = '-lesp_ringbuf -lefuse -lesp_ipc -ldriver -lesp_pm -lmbedtls -lapp_update -lbootloader_support -lspi_flash -lnvs_flash -lpthread -lesp_gdbstub -lespcoredump -lesp_phy -lesp_system -lesp_rom -lhal -lvfs -lesp_eth -ltcpip_adapter -lesp_netif -lesp_event -lwpa_supplicant -lesp_wifi -lconsole -llwip -llog -lheap -lsoc -lesp_hw_support -lxtensa -lesp_common -lesp_timer -lfreertos -lnewlib -lcxx -lapp_trace -lasio -lbt -lbtdm_app -lcbor -lunity -lcmock -lcoap -lnghttp -lesp-tls -lesp_adc_cal -lesp_hid -ltcp_transport -lesp_http_client -lesp_http_server -lesp_https_ota -lesp_https_server -lesp_lcd -lprotobuf-c -lprotocomm -lmdns -lesp_local_ctrl -lsdmmc -lesp_serial_slave_link -lesp_websocket_client -lexpat -lwear_levelling -lfatfs -lfreemodbus -ljsmn -ljson -llibsodium -lmqtt -lopenssl -lperfmon -lspiffs -lulp -lwifi_provisioning -lrmaker_common -lesp_diagnostics -lrtc_store -lesp_insights -ljson_parser -ljson_generator -lesp_schedule -lespressif__esp_secure_cert_mgr -lesp_rainmaker -lgpio_button -lqrcode -lws2812_led -lesp32-camera -lesp_littlefs -lespressif__esp-dsp -lfb_gfx -lcat_face_detect -lhuman_face_detect -lcolor_detect -lmfn -ldl -lmbedtls_2 -lmbedcrypto -lmbedx509 -lcoexist -lcore -lespnow -lmesh -lnet80211 -lpp -lsmartconfig -lwapi -lphy -lrtc -lesp_phy -lxt_hal -lc -lm -lnewlib -lstdc++ -lpthread -lgcc -lcxx';

    const fullLinkCmd = `"${this.escapePath(this.gxxExe)}" -o $out ${baseLinkFlags} ${ldScripts} ${undefSymbols} ${mapFlag} $in ${linkLdPaths} -Wl,--start-group ${arduinoArchive} ${sysLibs} -Wl,--end-group`;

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

      ninjaProc.stdout.on('data', (d) => {
        const text = d.toString();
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
        onLog('[stderr] ' + d.toString().trim());
      });

      ninjaProc.on('close', (code) => {
        if (code !== 0) {
          onProgress(100, 'Build Failed');
          return reject(new Error(`Ninja build terminated with exit code ${code}`));
        }

        onProgress(88, 'Packaging firmware binary (elf2image)...');
        onLog('[TurboEngine] Generating final flashable firmware.bin...');

        const elfPath = path.join(this.turboDir, 'firmware.elf');
        const binPath = path.join(this.turboDir, 'firmware.bin');

        try {
          execSync(`"${this.pythonExe}" "${this.esptoolPy}" --chip esp32 elf2image --flash_mode dio --flash_freq 40m --flash_size 4MB --elf-sha256-offset 0xb0 -o "${binPath}" "${elfPath}"`, {
            cwd: this.projectDir,
            windowsHide: true,
          });

          onProgress(95, 'Calculating memory utilization...');
          const sizeOutput = execSync(`"${this.sizeExe}" "${elfPath}"`, { encoding: 'utf8' });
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

  async upload({ port = 'COM5', speed = 921600, onLog = () => {} } = {}) {
    const binPath = path.join(this.turboDir, 'firmware.bin');
    const bootloader = path.join(this.buildDir, 'bootloader.bin');
    const partitions = path.join(this.buildDir, 'partitions.bin');
    const bootApp0 = path.join(this.pioPackages, 'framework-arduinoespressif32', 'tools', 'partitions', 'boot_app0.bin');

    if (!fs.existsSync(binPath)) {
      throw new Error('Firmware binary not found. Please build first.');
    }

    onLog(`[TurboEngine] Flashing firmware to ${port} @ ${speed} baud...`);
    
    return new Promise((resolve, reject) => {
      const uploadArgs = [
        this.esptoolPy,
        '--chip', 'esp32',
        '--port', port,
        '--baud', speed.toString(),
        '--before', 'default_reset',
        '--after', 'hard_reset',
        'write_flash',
        '-z',
        '--flash_mode', 'dio',
        '--flash_freq', '40m',
        '--flash_size', '4MB',
        '0x1000', bootloader,
        '0x8000', partitions,
        '0xe000', bootApp0,
        '0x10000', binPath,
      ];

      const proc = spawn(this.pythonExe, uploadArgs, {
        cwd: this.projectDir,
        windowsHide: true,
      });

      proc.stdout.on('data', (d) => onLog(d.toString().trim()));
      proc.stderr.on('data', (d) => onLog('[stderr] ' + d.toString().trim()));

      proc.on('close', (code) => {
        if (code === 0) {
          onLog('[TurboEngine] Flashing completed successfully! Board is rebooting. ✨');
          resolve({ success: true, port });
        } else {
          reject(new Error(`esptool flash failed with code ${code}`));
        }
      });
    });
  }

  async clean() {
    const turboObj = path.join(this.turboDir, 'obj');
    if (fs.existsSync(turboObj)) {
      fs.rmSync(turboObj, { recursive: true, force: true });
    }
    const ninjaFile = path.join(this.turboDir, 'build.ninja');
    if (fs.existsSync(ninjaFile)) {
      fs.unlinkSync(ninjaFile);
    }
    return { success: true };
  }
}

module.exports = TurboEngine;
