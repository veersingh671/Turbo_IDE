const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const ideDir = path.resolve(__dirname, '..');
const viteUrl = 'http://127.0.0.1:5173';
const viteScript = path.join(ideDir, 'node_modules', 'vite', 'bin', 'vite.js');
const electronCli = path.join(ideDir, 'node_modules', 'electron', 'cli.js');
const mainProcess = path.join(ideDir, 'electron', 'main.cjs');

let viteProcess;
let electronProcess;
let shuttingDown = false;

function isViteReady() {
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

async function waitForVite() {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (await isViteReady()) return;
    if (viteProcess.exitCode !== null) {
      throw new Error(`Vite exited with code ${viteProcess.exitCode}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('Vite did not become ready within 30 seconds');
}

function stopVite() {
  if (viteProcess && viteProcess.exitCode === null) {
    viteProcess.kill();
  }
}

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  if (electronProcess && electronProcess.exitCode === null) {
    electronProcess.kill();
  }
  stopVite();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

async function main() {
  viteProcess = spawn(process.execPath, [viteScript, '--host', '127.0.0.1'], {
    cwd: ideDir,
    stdio: 'inherit',
    windowsHide: false,
  });
  viteProcess.on('error', (error) => {
    console.error(`Could not start Vite: ${error.message}`);
    shutdown();
  });

  await waitForVite();
  console.log('CircuitForge prototype is ready. Starting the desktop workbench...');

  electronProcess = spawn(process.execPath, [electronCli, mainProcess], {
    cwd: ideDir,
    stdio: 'inherit',
    windowsHide: false,
    env: { ...process.env, NODE_ENV: 'development' },
  });

  const exitCode = await new Promise((resolve, reject) => {
    electronProcess.once('error', reject);
    electronProcess.once('exit', (code) => resolve(code ?? 0));
  });
  process.exitCode = exitCode;
}

main()
  .catch((error) => {
    console.error(`CircuitForge prototype failed to start: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(shutdown);
