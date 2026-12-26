const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const AppPaths = require('./appPaths.cjs');
const ToolchainService = require('./toolchainService.cjs');

const createTempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'turbo-app-paths-test-'));

test('AppPaths resolves dedicated Turbo IDE workspace, libraries, and toolchain roots', () => {
  const winPaths = AppPaths.resolveTurboPaths({
    platform: 'win32',
    env: { LOCALAPPDATA: 'C:\\Users\\demo\\AppData\\Local' },
    homedir: 'C:\\Users\\demo',
  });
  const expectedRoot = path.join('C:\\Users\\demo\\AppData\\Local', 'Turbo IDE');
  assert.equal(winPaths.dataRoot, expectedRoot);
  assert.equal(winPaths.workspaceRoot, path.join(expectedRoot, 'workspace'));
  assert.equal(winPaths.librariesDir, path.join(expectedRoot, 'libraries'));
  assert.equal(winPaths.toolchainHome, path.join(expectedRoot, 'toolchain'));

  const linuxPaths = AppPaths.resolveTurboPaths({
    platform: 'linux',
    env: { XDG_DATA_HOME: '/home/demo/.local/share' },
    homedir: '/home/demo',
  });
  assert.equal(linuxPaths.dataRoot, path.resolve('/home/demo/.local/share', 'Turbo IDE'));

  const override = AppPaths.resolveTurboPaths({
    platform: 'win32',
    env: { TURBO_IDE_DATA_DIR: 'D:\\TurboData' },
    homedir: 'C:\\Users\\demo',
  });
  assert.equal(override.dataRoot, path.resolve('D:\\TurboData'));
  assert.equal(override.librariesDir, path.join(path.resolve('D:\\TurboData'), 'libraries'));
});

test('AppPaths.ensureTurboPaths creates all dedicated folders', (t) => {
  const root = createTempDir();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dataRoot = path.join(root, 'TurboData');

  const paths = AppPaths.ensureTurboPaths({ dataRoot });
  assert.equal(paths.dataRoot, dataRoot);
  for (const dir of [paths.dataRoot, paths.workspaceRoot, paths.librariesDir, paths.toolchainHome]) {
    assert.equal(fs.existsSync(dir), true, `${dir} should exist`);
  }
});

test('PlatformIO child environment pins PLATFORMIO_CORE_DIR to the dedicated toolchain folder', (t) => {
  const root = createTempDir();
  const prevDataDir = process.env.TURBO_IDE_DATA_DIR;
  const prevPioCoreDir = process.env.PLATFORMIO_CORE_DIR;
  t.after(() => {
    if (prevDataDir === undefined) delete process.env.TURBO_IDE_DATA_DIR;
    else process.env.TURBO_IDE_DATA_DIR = prevDataDir;
    if (prevPioCoreDir === undefined) delete process.env.PLATFORMIO_CORE_DIR;
    else process.env.PLATFORMIO_CORE_DIR = prevPioCoreDir;
    fs.rmSync(root, { recursive: true, force: true });
  });

  process.env.TURBO_IDE_DATA_DIR = path.join(root, 'TurboData');
  delete process.env.PLATFORMIO_CORE_DIR;

  const expectedPioHome = path.join(root, 'TurboData', 'toolchain');
  assert.equal(ToolchainService.getPioHomeDir(), expectedPioHome);
  const childEnv = ToolchainService.buildPioChildEnv();
  assert.equal(childEnv.PLATFORMIO_CORE_DIR, expectedPioHome);

  const customPioHome = path.join(root, 'CustomPio');
  process.env.PLATFORMIO_CORE_DIR = customPioHome;
  assert.equal(ToolchainService.getPioHomeDir(), path.resolve(customPioHome));
  assert.equal(ToolchainService.buildPioChildEnv().PLATFORMIO_CORE_DIR, path.resolve(customPioHome));
});
