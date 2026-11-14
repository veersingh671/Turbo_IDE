#!/usr/bin/env node

const path = require('path');
const fs = require('fs');
const InoConverter = require('../ide/electron/inoConverter.cjs');
const TurboEngine = require('../ide/electron/turboEngine.cjs');
const LibraryService = require('../ide/electron/libraryService.cjs');

const args = process.argv.slice(2);
const command = args[0] || 'help';

function printBanner() {
  console.log('\x1b[38;5;39m' + '='.repeat(68) + '\x1b[0m');
  console.log('\x1b[1m\x1b[38;5;45m  AETHERFORGE COMPILER CLI \x1b[0m\x1b[90m(AetherFlow High-Speed Engine)\x1b[0m');
  console.log('\x1b[90m  Universal Microcontroller Hardware: ESP32 | STM32 | RP2040 | AVR\x1b[0m');
  console.log('\x1b[38;5;39m' + '='.repeat(68) + '\x1b[0m\n');
}

function printHelp() {
  printBanner();
  console.log('USAGE:');
  console.log('  aetherforge <command> [options]  (alias: aetherflow, turbo-embed)\n');
  console.log('COMMANDS:');
  console.log('  \x1b[33mbuild\x1b[0m   [env]                Compile firmware at flash speed (Multi-core Ninja)');
  console.log('  \x1b[33mupload\x1b[0m  [env] [port]         Upload compiled firmware to target microcontroller');
  console.log('  \x1b[33mconvert\x1b[0m <file.ino> [flags]  Convert Arduino .ino sketch into standalone project');
  console.log('                               --board <target>   (e.g., esp32dev, uno, pico, bluepill_f103c8)');
  console.log('                               --out <dir>        (create project inside specific folder)');
  console.log('                               --inplace          (transpile in current workspace)');
  console.log('  \x1b[33mrestore\x1b[0m                      Restore original multi-file firmware if archived');
  console.log('  \x1b[33mlib\x1b[0m     <list|install|zip>   Manage embedded hardware libraries with versions');
  console.log('                               lib list');
  console.log('                               lib install <name> [version]');
  console.log('                               lib zip <file.zip>');
  console.log('                               lib uninstall <name>');
  console.log('  \x1b[33mclean\x1b[0m                        Clear build artifacts and temporary objects');
  console.log('  \x1b[33mboards\x1b[0m                       List supported microcontroller targets');
  console.log('  \x1b[33minfo\x1b[0m                         Inspect installed toolchains and AetherForge engine\n');
  console.log('EXAMPLES:');
  console.log('  aetherforge build');
  console.log('  aetherforge upload esp32dev COM5');
  console.log('  aetherforge convert test_sketch.ino --board esp32dev');
}

async function main() {
  const projectDir = process.cwd();

  switch (command.toLowerCase()) {
    case 'build': {
      printBanner();
      const env = args[1] || 'esp32dev';
      console.log(`\x1b[34m[INFO]\x1b[0m Target Environment: \x1b[1m${env}\x1b[0m`);
      console.log(`\x1b[34m[INFO]\x1b[0m Project Directory: ${projectDir}\n`);

      const engine = new TurboEngine(projectDir);
      try {
        const result = await engine.build({
          onLog: (msg) => console.log(msg),
          onProgress: (pct, stage) => {
            process.stdout.write(`\r\x1b[32m[${pct}%]\x1b[0m ${stage}                             `);
          }
        });
        console.log('\n');
        console.log(`\x1b[1m\x1b[32mBUILD COMPLETE in ${result.totalTimeSeconds}s\x1b[0m 🚀`);
        console.log(`RAM:   ${result.ramUsageBytes} / ${result.ramMaxBytes} bytes`);
        console.log(`Flash: ${result.flashUsageBytes} / ${result.flashMaxBytes} bytes`);
        console.log(`Binary: ${result.binPath}`);
      } catch (err) {
        console.error('\n\x1b[31m[BUILD FAILED]\x1b[0m', err.message);
        process.exit(1);
      }
      break;
    }

    case 'upload':
    case 'flash': {
      printBanner();
      const env = args[1] || 'esp32dev';
      const port = args[2] || 'COM5';
      console.log(`\x1b[34m[INFO]\x1b[0m Uploading to ${port} for ${env}...\n`);

      const engine = new TurboEngine(projectDir);
      try {
        await engine.upload({
          port,
          onLog: (msg) => console.log(msg)
        });
        console.log(`\n\x1b[1m\x1b[32mSUCCESS: Target micro-controller flashed successfully!\x1b[0m ✨`);
      } catch (err) {
        console.error('\n\x1b[31m[UPLOAD FAILED]\x1b[0m', err.message);
        process.exit(1);
      }
      break;
    }

    case 'convert': {
      printBanner();
      const inoTarget = args[1];
      if (!inoTarget) {
        console.error('\x1b[31m[ERROR]\x1b[0m Missing Arduino sketch path. Usage: turbo-embed convert <sketch.ino> [--board <target>]');
        process.exit(1);
      }

      let selectedBoard = null;
      const boardFlagIdx = args.indexOf('--board');
      if (boardFlagIdx !== -1 && args[boardFlagIdx + 1]) {
        selectedBoard = args[boardFlagIdx + 1];
      }

      let outDir = null;
      const outFlagIdx = args.indexOf('--out');
      if (outFlagIdx !== -1 && args[outFlagIdx + 1]) {
        outDir = path.resolve(projectDir, args[outFlagIdx + 1]);
      }

      const isInplace = args.includes('--inplace');
      const asNewProject = !isInplace;

      console.log(`\x1b[34m[CONVERTER]\x1b[0m Analyzing Arduino sketch: ${inoTarget}...`);
      try {
        const fullInoPath = path.resolve(projectDir, inoTarget);
        const result = InoConverter.convert({
          inoPath: fullInoPath,
          projectDir,
          targetEnv: selectedBoard,
          overwrite: false,
          asNewProject,
          destinationDir: outDir,
          isolateSketch: isInplace,
        });

        console.log(`\x1b[32m✓ Analyzed and converted successfully!\x1b[0m`);
        console.log(`  - Target Project Directory: \x1b[1m${result.projectDir}\x1b[0m`);
        console.log(`  - Target Board Profile: \x1b[1m${result.boardProfile.name}\x1b[0m (${result.boardProfile.platform})`);
        console.log(`  - Forward Prototypes Created: \x1b[33m${result.prototypesExtracted}\x1b[0m`);
        if (result.prototypesExtracted > 0) {
          result.prototypesList.forEach(p => console.log(`      • ${p}`));
        }
        if (result.detectedLibraries && result.detectedLibraries.length > 0) {
          console.log(`  - Auto-detected Libraries (${result.detectedLibraries.length}):`);
          result.detectedLibraries.forEach(l => console.log(`      • \x1b[35m${l}\x1b[0m`));
        }
        console.log(`  - Output Source: ${result.createdMainCpp}`);
        console.log(`  - PlatformIO Config: ${result.platformioIniCreated ? 'Generated' : 'Preserved'}`);
        console.log(`  - Original Backup: ${result.backupPath}\n`);
        console.log(`\x1b[1m\x1b[32mProject is now ready for flash-speed compilation with:\x1b[0m`);
        if (asNewProject) {
          console.log(`  cd "${result.projectDir}"`);
        }
        console.log(`  \x1b[36mturbo-embed build\x1b[0m\n`);
      } catch (err) {
        console.error('\x1b[31m[CONVERSION ERROR]\x1b[0m', err.message);
        process.exit(1);
      }
      break;
    }

    case 'restore': {
      printBanner();
      console.log('\x1b[34m[RESTORE]\x1b[0m Checking for previous firmware archive...');
      try {
        const result = InoConverter.restorePreviousFirmware(projectDir);
        console.log(`\x1b[32m✓ Original multi-file firmware restored successfully!\x1b[0m`);
        console.log(`  Restored from: ${result.restoredFrom}`);
        console.log(`\nRun \x1b[36mturbo-embed build\x1b[0m to compile full firmware.`);
      } catch (err) {
        console.error('\x1b[31m[RESTORE FAILED]\x1b[0m', err.message);
        process.exit(1);
      }
      break;
    }

    case 'lib':
    case 'library': {
      printBanner();
      const subCmd = (args[1] || 'list').toLowerCase();

      if (subCmd === 'list') {
        const libs = LibraryService.getLibraries(projectDir);
        console.log('LIBRARIES & REGISTRY (ARDUINO & PLATFORMIO):\n');
        for (const l of libs) {
          const status = l.isInstalled
            ? `\x1b[32m[INSTALLED v${l.installedVersion || l.version}]\x1b[0m`
            : '\x1b[90m[Not Installed]\x1b[0m';
          const verStr = l.versions && l.versions.length > 1 ? `(available: ${l.versions.join(', ')})` : '';
          console.log(`  • \x1b[1m${l.name.padEnd(26)}\x1b[0m ${status.padEnd(26)} ${verStr}`);
          console.log(`    \x1b[90m${l.description}\x1b[0m`);
        }
        console.log('\nInstall with: turbo-embed lib install <name> [version]');
        console.log('Add ZIP with: turbo-embed lib zip <path.zip>');
      } else if (subCmd === 'install') {
        const targetLib = args[2];
        const targetVer = args[3];
        if (!targetLib) {
          console.error('\x1b[31m[ERROR]\x1b[0m Specify library name. Example: turbo-embed lib install arduinojson 6.21.4');
          process.exit(1);
        }
        try {
          const res = LibraryService.install({ projectDir, libId: targetLib, version: targetVer });
          console.log(`\x1b[32m✓ Installed ${res.packageSpec} v${res.version} into platformio.ini!\x1b[0m`);
        } catch (err) {
          console.error('\x1b[31m[INSTALL ERROR]\x1b[0m', err.message);
          process.exit(1);
        }
      } else if (subCmd === 'zip') {
        const zipTarget = args[2];
        if (!zipTarget) {
          console.error('\x1b[31m[ERROR]\x1b[0m Specify .zip path. Example: turbo-embed lib zip MySensor.zip');
          process.exit(1);
        }
        try {
          const fullZip = path.resolve(projectDir, zipTarget);
          const res = LibraryService.installZip({ projectDir, zipFilePath: fullZip });
          console.log(`\x1b[32m✓ Installed ZIP Library "${res.name}" v${res.version} into lib/${res.folderName}!\x1b[0m`);
        } catch (err) {
          console.error('\x1b[31m[ZIP ERROR]\x1b[0m', err.message);
          process.exit(1);
        }
      } else if (subCmd === 'git' || subCmd === 'github') {
        const repoUrl = args[2];
        if (!repoUrl) {
          console.error('\x1b[31m[ERROR]\x1b[0m Specify GitHub repository link. Example: turbo-embed lib git https://github.com/bblanchon/ArduinoJson');
          process.exit(1);
        }
        try {
          console.log(`\x1b[34m[GITHUB]\x1b[0m Downloading library from: ${repoUrl}...`);
          const res = LibraryService.installGit({ projectDir, repoUrl });
          console.log(`\x1b[32m✓ Installed GitHub Library "${res.name}" v${res.version} into lib/${res.folderName}!\x1b[0m`);
        } catch (err) {
          console.error('\x1b[31m[GITHUB ERROR]\x1b[0m', err.message);
          process.exit(1);
        }
      } else if (subCmd === 'uninstall' || subCmd === 'remove') {
        const targetLib = args[2];
        if (!targetLib) {
          console.error('\x1b[31m[ERROR]\x1b[0m Specify library name to uninstall.');
          process.exit(1);
        }
        try {
          LibraryService.uninstall({ projectDir, libId: targetLib, name: targetLib });
          console.log(`\x1b[32m✓ Uninstalled ${targetLib} successfully.\x1b[0m`);
        } catch (err) {
          console.error('\x1b[31m[UNINSTALL ERROR]\x1b[0m', err.message);
          process.exit(1);
        }
      }
      break;
    }

    case 'clean': {
      const engine = new TurboEngine(projectDir);
      await engine.clean();
      console.log('\x1b[32m[SUCCESS]\x1b[0m Cleaned TurboEngine build cache and ninja targets.');
      break;
    }

    case 'boards': {
      printBanner();
      console.log('SUPPORTED MICROCONTROLLER PROFILES:\n');
      for (const [key, b] of Object.entries(InoConverter.BOARD_PROFILES)) {
        console.log(`  \x1b[33m${key.padEnd(20)}\x1b[0m ${b.name.padEnd(32)} [Platform: ${b.platform}]`);
      }
      console.log('\nUse with: turbo-embed build <board_key> or in platformio.ini');
      break;
    }

    case 'info': {
      printBanner();
      const engine = new TurboEngine(projectDir);
      console.log('ENGINE STATUS:');
      console.log(`  Ninja Binary:      ${fs.existsSync(engine.ninjaExe) ? '\x1b[32mFOUND\x1b[0m (' + engine.ninjaExe + ')' : '\x1b[31mNOT FOUND\x1b[0m'}`);
      console.log(`  Xtensa G++:        ${fs.existsSync(engine.gxxExe) ? '\x1b[32mFOUND\x1b[0m' : '\x1b[31mNOT FOUND\x1b[0m'}`);
      console.log(`  Esptool:           ${fs.existsSync(engine.esptoolPy) ? '\x1b[32mFOUND\x1b[0m' : '\x1b[31mNOT FOUND\x1b[0m'}`);
      console.log(`  Project Directory: ${projectDir}`);
      break;
    }

    default:
      printHelp();
      break;
  }
}

main();
