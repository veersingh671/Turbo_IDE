const fs = require('fs');
const http = require('http');
const net = require('net');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const ideDir = path.resolve(__dirname, '..');
const viteScript = path.join(ideDir, 'node_modules', 'vite', 'bin', 'vite.js');
const electronCli = path.join(ideDir, 'node_modules', 'electron', 'cli.js');
const mainProcess = path.join(ideDir, 'electron', 'main.cjs');

let viteProcess;
let electronProcess;
let shuttingDown = false;

function cleanupStaleViteTempDirs() {
  const viteCacheDir = path.join(ideDir, 'node_modules', '.vite');
  try {
    if (!fs.existsSync(viteCacheDir)) return;
    const now = Date.now();
    for (const entry of fs.readdirSync(viteCacheDir, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name.startsWith('deps_temp_')) {
        const fullPath = path.join(viteCacheDir, entry.name);
        const stat = fs.statSync(fullPath);
        if (now - stat.mtimeMs > 60000) {
          fs.rmSync(fullPath, { recursive: true, force: true });
        }
      }
    }
  } catch {
    // Ignore cache cleanup errors
  }
}

function canBindPort(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.once('error', () => resolve(false));
    server.listen(port, '127.0.0.1', () => {
      server.close(() => resolve(true));
    });
  });
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 5173;
      server.close(() => resolve(port));
    });
  });
}

async function resolveDevPort() {
  if (await canBindPort(5173)) {
    return 5173;
  }
  return findFreePort();
}

function isViteReady(viteUrl) {
  return new Promise((resolve) => {
    const request = http.get(viteUrl, (response) => {
      response.resume();
      resolve(response.statusCode === 200);
    });
    request.setTimeout(1000, () => {
      request.destroy();
      resolve(false);
    });
    request.on('error', () => resolve(false));
  });
}

async function waitForVite(viteUrl) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (await isViteReady(viteUrl)) return;
    if (viteProcess && viteProcess.exitCode !== null) {
      throw new Error(`Vite exited with code ${viteProcess.exitCode}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('Vite did not become ready within 30 seconds');
}

function terminateProcessTree(proc) {
  if (!proc || proc.exitCode !== null || !proc.pid) return;
  if (process.platform === 'win32') {
    try {
      execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore',
      });
      return;
    } catch {
      // Fallback to proc.kill below
    }
  }
  try {
    proc.kill();
  } catch {
    // Ignore already exited processes
  }
}

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  terminateProcessTree(electronProcess);
  terminateProcessTree(viteProcess);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

async function main() {
  cleanupStaleViteTempDirs();
  const port = await resolveDevPort();
  const viteUrl = `http://127.0.0.1:${port}`;
  if (port !== 5173) {
    console.log(`Port 5173 is busy; starting Turbo IDE dev server on ${viteUrl}...`);
  }

  viteProcess = spawn(
    process.execPath,
    [viteScript, '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    {
      cwd: ideDir,
      stdio: 'inherit',
      windowsHide: false,
    }
  );
  viteProcess.on('error', (error) => {
    console.error(`Could not start Vite: ${error.message}`);
    shutdown();
  });

  await waitForVite(viteUrl);
  // Warm module transform/dependency optimization immediately while Electron boots.
  http.get(`${viteUrl}/src/main.tsx`, (res) => res.resume()).on('error', () => {});
  console.log('Turbo IDE prototype is ready. Starting the desktop workbench...');

  electronProcess = spawn(process.execPath, [electronCli, mainProcess], {
    cwd: ideDir,
    stdio: 'inherit',
    windowsHide: false,
    env: { ...process.env, NODE_ENV: 'development', TURBO_DEV_URL: viteUrl },
  });

  const exitCode = await new Promise((resolve, reject) => {
    electronProcess.once('error', reject);
    electronProcess.once('exit', (code) => resolve(code ?? 0));
  });
  process.exitCode = exitCode;
}

main()
  .catch((error) => {
    console.error(`Turbo IDE prototype failed to start: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(shutdown);
