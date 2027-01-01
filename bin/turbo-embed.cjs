#!/usr/bin/env node

const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const AppPaths = require('../ide/electron/appPaths.cjs');
const InoConverter = require('../ide/electron/inoConverter.cjs');
const TurboEngine = require('../ide/electron/turboEngine.cjs');
const LibraryService = require('../ide/electron/libraryService.cjs');
const serialService = require('../ide/electron/serialService.cjs');

function readIniDefaults(projectDir) {
  const defaults = { env: 'esp32dev', port: '', baud: 115200 };
  const iniPath = path.join(projectDir, 'platformio.ini');
  if (!fs.existsSync(iniPath)) return defaults;

  try {
    const raw = fs.readFileSync(iniPath, 'utf8');
    const defaultEnvsMatch = raw.match(/^\s*default_envs\s*=\s*([^\r\n;#]+)/m);
    const defaultEnv = defaultEnvsMatch
      ? defaultEnvsMatch[1].split(/[,\s]+/).map((s) => s.trim()).find(Boolean)
      : '';
    if (defaultEnv) {
      defaults.env = defaultEnv;
    } else {
      const envMatch = raw.match(/^\s*\[env:([^\]]+)\]/m);
      if (envMatch) defaults.env = envMatch[1].trim();
    }

    const portMatch = raw.match(/^\s*upload_port\s*=\s*([^\r\n;#]+)/m);
    if (portMatch) defaults.port = portMatch[1].trim();

    const baudMatch = raw.match(/^\s*monitor_speed\s*=\s*(\d+)/m);
    if (baudMatch) defaults.baud = parseInt(baudMatch[1], 10) || 115200;
  } catch {}
  return defaults;
}

const isPortToken = (token) =>
  /^(?:COM\d+|\/dev\/(?:tty|cu)[\w.-]+)$/i.test((token || '').trim());

const isBaudToken = (token) =>
  /^\d{3,7}$/.test((token || '').trim()) && Number(token) >= 300;

/**
 * Parses flexible, natural CLI syntax:
 *   turbo upload COM5
 *   turbo upload port com5
 *   turbo upload --port COM5 --env esp32dev
 *   turbo monitor port COM5 baud 115200
 *   turbo run COM5
 */
function parseTargetArgs(tokens, projectDir = process.cwd()) {
  const ini = readIniDefaults(projectDir);
  let env = ini.env;
  let port = ini.port;
  let baud = ini.baud;

  for (let i = 0; i < tokens.length; i++) {
    const raw = (tokens[i] || '').trim();
    if (!raw) continue;
    const lower = raw.toLowerCase();

    if ((lower === 'port' || lower === '--port' || lower === '-p') && tokens[i + 1]) {
      const next = tokens[++i].trim();
      port = /^com\d+$/i.test(next) ? next.toUpperCase() : next;
      continue;
    }
    if (lower.startsWith('--port=')) {
      const val = raw.slice(7).trim();
      port = /^com\d+$/i.test(val) ? val.toUpperCase() : val;
      continue;
    }
    if ((lower === 'env' || lower === '--env' || lower === '-e' || lower === 'board' || lower === '--board') && tokens[i + 1]) {
      env = tokens[++i].trim();
      continue;
    }
    if (lower.startsWith('--env=')) {
      env = raw.slice(6).trim();
      continue;
    }
    if ((lower === 'baud' || lower === '--baud' || lower === '-b') && tokens[i + 1]) {
      const parsed = parseInt(tokens[++i], 10);
      if (parsed > 0) baud = parsed;
      continue;
    }
    if (lower.startsWith('--baud=')) {
      const parsed = parseInt(raw.slice(7), 10);
      if (parsed > 0) baud = parsed;
      continue;
    }

    if (isPortToken(raw)) {
      port = /^com\d+$/i.test(raw) ? raw.toUpperCase() : raw;
      continue;
    }
    if (isBaudToken(raw)) {
      baud = parseInt(raw, 10);
      continue;
    }
    if (!raw.startsWith('-')) {
      env = raw;
    }
  }

  return { env, port, baud };
}

async function resolveTargetPort(explicitPort) {
  if (explicitPort) return explicitPort;
  const ports = await serialService.listPorts();
  const usbPort = ports.find((p) => !serialService.isBluetoothPort(p));
  return usbPort?.port || ports[0]?.port || '';
}

function resolvePioHomeDir() {
  const env = process.env;
  if (env.PLATFORMIO_CORE_DIR && String(env.PLATFORMIO_CORE_DIR).trim()) {
    return path.resolve(String(env.PLATFORMIO_CORE_DIR).trim());
  }
  return AppPaths.resolveTurboPaths({ env }).toolchainHome;
}

function resolvePioBinary() {
  const ext = process.platform === 'win32' ? '.exe' : '';
  const pioHome = resolvePioHomeDir();
  const candidates =
    process.platform === 'win32'
      ? [path.join(pioHome, 'penv', 'Scripts', `pio${ext}`)]
      : [path.join(pioHome, 'penv', 'bin', 'pio')];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return `pio${ext}`;
}

function runPioCommand(pioArgs, cwd) {
  return new Promise((resolve, reject) => {
    const pioHome = resolvePioHomeDir();
    const child = spawn(resolvePioBinary(), pioArgs, {
      cwd,
      stdio: 'inherit',
      windowsHide: false,
      env: { ...process.env, PLATFORMIO_CORE_DIR: pioHome },
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`PlatformIO exited with code ${code}`));
    });
  });
}

function launchIdeApp(targetArg, projectDir) {
  const ideDir = path.resolve(__dirname, '../ide');
  const mainProcess = path.join(ideDir, 'electron', 'main.cjs');
  const distIndex = path.join(ideDir, 'dist', 'index.html');
  const electronBinaryWin = path.join(ideDir, 'node_modules', 'electron', 'dist', 'electron.exe');
  const electronCli = path.join(ideDir, 'node_modules', 'electron', 'cli.js');
  const prototypeLauncher = path.join(ideDir, 'scripts', 'launch-prototype.cjs');

  const resolvedTarget = targetArg ? path.resolve(projectDir, targetArg) : projectDir;
  const openFlag = `--turbo-open=${resolvedTarget}`;

  if (fs.existsSync(distIndex) && (fs.existsSync(electronBinaryWin) || fs.existsSync(electronCli))) {
    const useExe = process.platform === 'win32' && fs.existsSync(electronBinaryWin);
    const cmd = useExe ? electronBinaryWin : process.execPath;
    const cmdArgs = useExe ? [mainProcess, openFlag] : [electronCli, mainProcess, openFlag];

    const child = spawn(cmd, cmdArgs, {
      cwd: ideDir,
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.unref();
    console.log(`\x1b[32m✓ Launching Turbo IDE\x1b[0m (${resolvedTarget})`);
    return;
  }

  if (fs.existsSync(prototypeLauncher)) {
    const child = spawn(process.execPath, [prototypeLauncher], {
      cwd: ideDir,
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.unref();
    console.log(`\x1b[32m✓ Starting Turbo IDE prototype\x1b[0m (${resolvedTarget})`);
    return;
  }

  throw new Error(`Could not locate Turbo IDE runtime inside ${ideDir}`);
}

const CLI_COMMANDS = new Set([
  'open',
  'ide',
  'app',
  'start',
  'build',
  'compile',
  'verify',
  'upload',
  'flash',
  'run',
  'deploy',
  'monitor',
  'serial',
  'ports',
  'port',
  'devices',
  'lsports',
  'convert',
  'restore',
  'lib',
  'library',
  'clean',
  'boards',
  'info',
  'doctor',
  'help',
  '--help',
  '-h',
]);

function isAppLaunchTarget(token, projectDir) {
  if (!token) return false;
  if (CLI_COMMANDS.has(String(token).toLowerCase())) return false;
  if (token === '.' || token === '..' || /[\\/]/.test(token)) return true;
  if (/\.(?:ino|cpp|c|h|hpp|ini|json|md)$/i.test(token)) return true;
  try {
    return fs.existsSync(path.resolve(projectDir, token));
  } catch {
    return false;
  }
}

function printBanner() {
  console.log('\x1b[38;5;43m' + '='.repeat(66) + '\x1b[0m');
  console.log('\x1b[1m\x1b[38;5;49m  TURBO CLI \x1b[0m\x1b[90m(TurboEngine + PlatformIO)\x1b[0m');
  console.log('\x1b[38;5;43m' + '='.repeat(66) + '\x1b[0m\n');
}

function printHelp() {
  printBanner();
  console.log('USAGE:');
  console.log('  turbo                        Launch Turbo IDE in the current folder');
  console.log('  turbo <folder|file>          Open a project or file in Turbo IDE (e.g. turbo .)');
  console.log('  turbo <command> [options]    Run CLI build, upload, monitor, or library tasks\n');
  console.log('SIMPLE COMMANDS:');
  console.log('  \x1b[32mturbo\x1b[0m / \x1b[32mturbo .\x1b[0m              Open Turbo IDE application in current directory');
  console.log('  \x1b[32mturbo build\x1b[0m   [env]          Compile firmware (auto-reads platformio.ini)');
  console.log('  \x1b[32mturbo upload\x1b[0m  [port]               Flash firmware (e.g. turbo upload COM5 / turbo upload port com5)');
  console.log('  \x1b[32mturbo run\x1b[0m     [port]               Build + upload in one step');
  console.log('  \x1b[32mturbo monitor\x1b[0m [port] [baud]        Open live serial monitor in terminal (Ctrl+C to exit)');
  console.log('  \x1b[32mturbo ports\x1b[0m                        List detected USB & serial COM ports');
  console.log('  \x1b[32mturbo clean\x1b[0m                        Clear build cache and artifacts');
  console.log('  \x1b[32mturbo lib\x1b[0m     <list|install|zip|git|remove>');
  console.log('  \x1b[32mturbo convert\x1b[0m <file.ino> [--board <env>] [--inplace]');
  console.log('  \x1b[32mturbo restore\x1b[0m                      Restore original archived firmware');
  console.log('  \x1b[32mturbo boards\x1b[0m                       List supported microcontroller profiles');
  console.log('  \x1b[32mturbo info\x1b[0m                         Show toolchain & engine status\n');
  console.log('EXAMPLES:');
  console.log('  turbo build');
  console.log('  turbo upload port com5');
  console.log('  turbo upload COM5');
  console.log('  turbo run COM5');
  console.log('  turbo monitor COM5 115200');
  console.log('  turbo ports\n');
}

async function runBuild(projectDir, env) {
  console.log(`\x1b[36m[BUILD]\x1b[0m Environment: \x1b[1m${env}\x1b[0m · ${projectDir}\n`);
  if (TurboEngine.isSupported(projectDir, env)) {
    const engine = new TurboEngine(projectDir, env);
    const result = await engine.build({
      onLog: (msg) => console.log(msg),
      onProgress: (pct, stage) => {
        process.stdout.write(`\r\x1b[32m[${pct}%]\x1b[0m ${stage}                             `);
      },
    });
    console.log('\n');
    console.log(`\x1b[1m\x1b[32mBUILD COMPLETE in ${result.totalTimeSeconds}s\x1b[0m`);
    console.log(`RAM:    ${result.ramUsageBytes} / ${result.ramMaxBytes} bytes`);
    console.log(`Flash:  ${result.flashUsageBytes} / ${result.flashMaxBytes} bytes`);
    console.log(`Binary: ${result.binPath}`);
    return;
  }
  await runPioCommand(['run', '-e', env], projectDir);
}

async function runUpload(projectDir, env, port) {
  const targetPort = await resolveTargetPort(port);
  if (!targetPort) {
    throw new Error('No serial COM port detected. Connect your board via USB or run "turbo ports".');
  }
  console.log(`\x1b[36m[UPLOAD]\x1b[0m Flashing ${env} -> \x1b[1m${targetPort}\x1b[0m...\n`);

  if (TurboEngine.isSupported(projectDir, env)) {
    const engine = new TurboEngine(projectDir, env);
    await engine.upload({
      port: targetPort,
      onLog: (msg) => console.log(msg),
    });
    console.log(`\n\x1b[1m\x1b[32mSUCCESS: Flashed ${targetPort} successfully!\x1b[0m`);
    return;
  }
  await runPioCommand(['run', '-t', 'upload', '-e', env, '--upload-port', targetPort], projectDir);
}

async function runMonitor(port, baud) {
  const targetPort = await resolveTargetPort(port);
  if (!targetPort) {
    throw new Error('No serial COM port detected. Connect your board via USB or specify a port (e.g. turbo monitor COM5).');
  }
  console.log(`\x1b[36m[MONITOR]\x1b[0m Listening on \x1b[1m${targetPort}\x1b[0m @ ${baud} bps (Press Ctrl+C to stop)\n`);

  await new Promise((resolve, reject) => {
    const cleanup = () => {
      serialService.disconnect();
      if (process.stdin.isTTY) {
        try {
          process.stdin.setRawMode(false);
        } catch {}
      }
      process.stdin.pause();
    };

    const onSigInt = () => {
      cleanup();
      console.log('\n\x1b[33m[MONITOR] Closed.\x1b[0m');
      resolve();
    };
    process.once('SIGINT', onSigInt);

    serialService.connect({
      port: targetPort,
      baudRate: baud,
      onData: (text) => process.stdout.write(text),
      onError: (err) => {
        console.error(`\n\x1b[31m[MONITOR ERROR]\x1b[0m ${err}`);
      },
      onClose: () => {
        process.removeListener('SIGINT', onSigInt);
        cleanup();
        resolve();
      },
    });

    if (process.stdin.isTTY) {
      try {
        process.stdin.setRawMode(true);
      } catch {}
    }
    process.stdin.resume();
    process.stdin.on('data', (chunk) => {
      const str = chunk.toString('utf8');
      if (str === '\x03') {
        onSigInt();
        return;
      }
      serialService.write(str);
    });
  });
}

async function main() {
  const args = process.argv.slice(2);
  const rawFirst = args[0];
  const projectDir = process.cwd();

  // Typing just "turbo" or "turbo ." or "turbo <path>" launches Turbo IDE directly
  if (!rawFirst || isAppLaunchTarget(rawFirst, projectDir)) {
    try {
      launchIdeApp(rawFirst || '.', projectDir);
    } catch (err) {
      console.error('\x1b[31m[LAUNCH FAILED]\x1b[0m', err.message);
      process.exit(1);
    }
    return;
  }

  const command = rawFirst.toLowerCase();
  const rest = args.slice(1);

  switch (command) {
    case 'open':
    case 'ide':
    case 'app':
    case 'start': {
      try {
        launchIdeApp(rest[0] || '.', projectDir);
      } catch (err) {
        console.error('\x1b[31m[LAUNCH FAILED]\x1b[0m', err.message);
        process.exit(1);
      }
      break;
    }
    case 'build':
    case 'compile':
    case 'verify': {
      printBanner();
      const { env } = parseTargetArgs(rest, projectDir);
      try {
        await runBuild(projectDir, env);
      } catch (err) {
        console.error('\n\x1b[31m[BUILD FAILED]\x1b[0m', err.message);
        process.exit(1);
      }
      break;
    }

    case 'upload':
    case 'flash': {
      printBanner();
      const { env, port } = parseTargetArgs(rest, projectDir);
      try {
        await runUpload(projectDir, env, port);
      } catch (err) {
        console.error('\n\x1b[31m[UPLOAD FAILED]\x1b[0m', err.message);
        process.exit(1);
      }
      break;
    }

    case 'run':
    case 'deploy': {
      printBanner();
      const { env, port } = parseTargetArgs(rest, projectDir);
      try {
        await runBuild(projectDir, env);
        await runUpload(projectDir, env, port);
      } catch (err) {
        console.error('\n\x1b[31m[RUN FAILED]\x1b[0m', err.message);
        process.exit(1);
      }
      break;
    }

    case 'monitor':
    case 'serial': {
      printBanner();
      const { port, baud } = parseTargetArgs(rest, projectDir);
      try {
        await runMonitor(port, baud);
      } catch (err) {
        console.error('\n\x1b[31m[MONITOR FAILED]\x1b[0m', err.message);
        process.exit(1);
      }
      break;
    }

    case 'ports':
    case 'port':
    case 'devices':
    case 'lsports': {
      printBanner();
      const ports = await serialService.listPorts();
      if (ports.length === 0) {
        console.log('\x1b[33mNo serial COM ports detected.\x1b[0m Connect a board via USB and try again.');
      } else {
        console.log('DETECTED SERIAL PORTS:\n');
        for (const p of ports) {
          const isBt = serialService.isBluetoothPort(p);
          const tag = isBt ? '\x1b[90m[Bluetooth]\x1b[0m' : '\x1b[32m[USB]\x1b[0m      ';
          console.log(`  \x1b[1m${p.port.padEnd(8)}\x1b[0m ${tag} ${p.description || p.manufacturer || ''}`);
        }
        console.log('\nFlash with: \x1b[36mturbo upload <PORT>\x1b[0m  (e.g. turbo upload COM5)');
      }
      break;
    }

    case 'convert': {
      printBanner();
      const inoTarget = rest[0];
      if (!inoTarget) {
        console.error('\x1b[31m[ERROR]\x1b[0m Missing sketch path. Usage: turbo convert <sketch.ino> [--board <target>]');
        process.exit(1);
      }

      let selectedBoard = null;
      const boardFlagIdx = rest.indexOf('--board');
      if (boardFlagIdx !== -1 && rest[boardFlagIdx + 1]) {
        selectedBoard = rest[boardFlagIdx + 1];
      }

      let outDir = null;
      const outFlagIdx = rest.indexOf('--out');
      if (outFlagIdx !== -1 && rest[outFlagIdx + 1]) {
        outDir = path.resolve(projectDir, rest[outFlagIdx + 1]);
      }

      const isInplace = rest.includes('--inplace');
      const asNewProject = !isInplace;

      console.log(`\x1b[36m[CONVERTER]\x1b[0m Analyzing Arduino sketch: ${inoTarget}...`);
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

        console.log('\x1b[32m✓ Converted successfully!\x1b[0m');
        console.log(`  - Project: ${result.projectDir}`);
        console.log(`  - Board:   ${result.boardProfile.name} (${result.boardProfile.platform})`);
        console.log(`  - Output:  ${result.createdMainCpp}\n`);
        console.log('Build now with: \x1b[36mturbo build\x1b[0m\n');
      } catch (err) {
        console.error('\x1b[31m[CONVERSION ERROR]\x1b[0m', err.message);
        process.exit(1);
      }
      break;
    }

    case 'restore': {
      printBanner();
      try {
        const result = InoConverter.restorePreviousFirmware(projectDir);
        console.log('\x1b[32m✓ Original firmware restored!\x1b[0m');
        console.log(`  Restored from: ${result.restoredFrom}`);
      } catch (err) {
        console.error('\x1b[31m[RESTORE FAILED]\x1b[0m', err.message);
        process.exit(1);
      }
      break;
    }

    case 'lib':
    case 'library': {
      printBanner();
      const subCmd = (rest[0] || 'list').toLowerCase();

      if (subCmd === 'list') {
        const libs = LibraryService.getLibraries(projectDir);
        console.log('LIBRARIES:\n');
        for (const l of libs) {
          const status = l.isInstalled
            ? `\x1b[32m[INSTALLED v${l.installedVersion || l.version}]\x1b[0m`
            : '\x1b[90m[Available]\x1b[0m';
          console.log(`  • \x1b[1m${l.name.padEnd(26)}\x1b[0m ${status}`);
        }
        console.log('\nInstall with: turbo lib install <name> [version]');
      } else if (subCmd === 'install') {
        const targetLib = rest[1];
        const targetVer = rest[2];
        if (!targetLib) {
          console.error('\x1b[31m[ERROR]\x1b[0m Usage: turbo lib install <name> [version]');
          process.exit(1);
        }
        try {
          const res = LibraryService.install({ projectDir, libId: targetLib, version: targetVer });
          console.log(`\x1b[32m✓ Installed ${res.packageSpec} v${res.version}\x1b[0m`);
        } catch (err) {
          console.error('\x1b[31m[INSTALL ERROR]\x1b[0m', err.message);
          process.exit(1);
        }
      } else if (subCmd === 'zip') {
        const zipTarget = rest[1];
        if (!zipTarget) {
          console.error('\x1b[31m[ERROR]\x1b[0m Usage: turbo lib zip <path.zip>');
          process.exit(1);
        }
        try {
          const res = LibraryService.installZip({ projectDir, zipFilePath: path.resolve(projectDir, zipTarget) });
          console.log(`\x1b[32m✓ Installed ZIP "${res.name}" v${res.version}\x1b[0m`);
        } catch (err) {
          console.error('\x1b[31m[ZIP ERROR]\x1b[0m', err.message);
          process.exit(1);
        }
      } else if (subCmd === 'git' || subCmd === 'github') {
        const repoUrl = rest[1];
        if (!repoUrl) {
          console.error('\x1b[31m[ERROR]\x1b[0m Usage: turbo lib git <repo-url>');
          process.exit(1);
        }
        try {
          const res = LibraryService.installGit({ projectDir, repoUrl });
          console.log(`\x1b[32m✓ Installed GitHub library "${res.name}" v${res.version}\x1b[0m`);
        } catch (err) {
          console.error('\x1b[31m[GITHUB ERROR]\x1b[0m', err.message);
          process.exit(1);
        }
      } else if (subCmd === 'uninstall' || subCmd === 'remove') {
        const targetLib = rest[1];
        if (!targetLib) {
          console.error('\x1b[31m[ERROR]\x1b[0m Usage: turbo lib remove <name>');
          process.exit(1);
        }
        try {
          LibraryService.uninstall({ projectDir, libId: targetLib, name: targetLib });
          console.log(`\x1b[32m✓ Uninstalled ${targetLib}\x1b[0m`);
        } catch (err) {
          console.error('\x1b[31m[UNINSTALL ERROR]\x1b[0m', err.message);
          process.exit(1);
        }
      }
      break;
    }

    case 'clean': {
      const { env } = parseTargetArgs(rest, projectDir);
      const engine = new TurboEngine(projectDir, env);
      await engine.clean();
      console.log('\x1b[32m[SUCCESS]\x1b[0m Cleaned TurboEngine build cache.');
      break;
    }

    case 'boards': {
      printBanner();
      console.log('SUPPORTED PROFILES:\n');
      for (const [key, b] of Object.entries(InoConverter.BOARD_PROFILES)) {
        console.log(`  \x1b[33m${key.padEnd(20)}\x1b[0m ${b.name.padEnd(32)} [${b.platform}]`);
      }
      break;
    }

    case 'info':
    case 'doctor': {
      printBanner();
      const { env, port, baud } = parseTargetArgs(rest, projectDir);
      const engine = new TurboEngine(projectDir, env);
      const ext = process.platform === 'win32' ? '.exe' : '';
      const hasFile = (p) => Boolean(p && fs.existsSync(p));
      const envLow = String(env || '').toLowerCase();
      const isP4 = /p4|c3|c5|c6|h2/.test(envLow);
      const compilerLabel = engine.family === 'avr' ? 'AVR G++' : isP4 ? 'RISC-V G++' : 'Xtensa G++';
      const compilerPath = isP4
        ? path.join(engine.pioPackages, 'toolchain-riscv32-esp', 'bin', `riscv32-esp-elf-g++${ext}`)
        : engine.gxxExe;
      const flasher = TurboEngine._findFlasher(engine.pioHome, engine.pioPackages, engine.pythonExe);
      const hasFlasher = engine.family === 'avr'
        ? Boolean(TurboEngine._findAvrdude(engine.pioHome, engine.pioPackages))
        : Boolean(flasher);
      const flasherLabel = engine.family === 'avr' ? 'AVRDUDE' : 'Esptool';
      console.log('ENGINE STATUS:');
      console.log(`  Ninja Binary:      ${hasFile(engine.ninjaExe) ? '\x1b[32mFOUND\x1b[0m' : '\x1b[31mNOT FOUND\x1b[0m'}`);
      console.log(`  ${(compilerLabel + ':').padEnd(19)}${hasFile(compilerPath) ? '\x1b[32mFOUND\x1b[0m' : '\x1b[31mNOT FOUND\x1b[0m'}`);
      console.log(`  ${(flasherLabel + ':').padEnd(19)}${hasFlasher ? '\x1b[32mFOUND\x1b[0m' : '\x1b[31mNOT FOUND\x1b[0m'}`);
      console.log(`  Default Env:       ${env}`);
      console.log(`  Configured Port:   ${port || 'Auto'} (${baud} bps)`);
      console.log(`  Project Directory: ${projectDir}`);
      break;
    }

    default:
      printHelp();
      break;
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  parseTargetArgs,
  readIniDefaults,
  isPortToken,
  isBaudToken,
  isAppLaunchTarget,
};
