const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { buildEnvironment, initTerminalService } = require('./terminalService.cjs');
const { parseTargetArgs, readIniDefaults, isAppLaunchTarget } = require('../../bin/turbo-embed.cjs');

test('buildEnvironment returns ConPTY-safe string-only environment variables', () => {
  const env = buildEnvironment(process.cwd());
  assert.equal(env.TERM, 'xterm-256color');
  assert.equal(env.COLORTERM, 'truecolor');
  for (const [key, val] of Object.entries(env)) {
    assert.equal(typeof val, 'string', `Expected env.${key} to be string`);
  }
  const pathVal = env.Path || env.PATH;
  assert.equal(typeof pathVal, 'string');
  assert.equal(pathVal.length > 0, true);
});

test('initTerminalService registers capabilities and openExternal handlers', async () => {
  const handlers = new Map();
  const fakeIpc = {
    handle(channel, fn) {
      handlers.set(channel, fn);
    },
  };

  initTerminalService(fakeIpc, () => null, () => process.cwd());

  assert.equal(handlers.has('terminal:create'), true);
  assert.equal(handlers.has('terminal:write'), true);
  assert.equal(handlers.has('terminal:exec'), true);
  assert.equal(handlers.has('terminal:resize'), true);
  assert.equal(handlers.has('terminal:kill'), true);
  assert.equal(handlers.has('terminal:openExternal'), true);
  assert.equal(handlers.has('terminal:capabilities'), true);

  const caps = await handlers.get('terminal:capabilities')();
  assert.equal(caps.success, true);
  assert.equal(typeof caps.ptyAvailable, 'boolean');
  assert.equal(typeof caps.shellTypes.powershell, 'boolean');
  assert.equal(typeof caps.shellTypes.cmd, 'boolean');
});

test('turbo CLI parses simple port, baud, and platformio.ini defaults', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'turbo-cli-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  fs.writeFileSync(
    path.join(dir, 'platformio.ini'),
    '[env:esp32-s3-devkitc-1]\nplatform = espressif32\nupload_port = COM7\nmonitor_speed = 9600\n',
    'utf8'
  );

  const ini = readIniDefaults(dir);
  assert.equal(ini.env, 'esp32-s3-devkitc-1');
  assert.equal(ini.port, 'COM7');
  assert.equal(ini.baud, 9600);

  const p1 = parseTargetArgs(['port', 'com5'], dir);
  assert.equal(p1.port, 'COM5');
  assert.equal(p1.env, 'esp32-s3-devkitc-1');

  const p2 = parseTargetArgs(['COM3', '115200'], dir);
  assert.equal(p2.port, 'COM3');
  assert.equal(p2.baud, 115200);

  const p3 = parseTargetArgs(['--port=com9', 'uno'], dir);
  assert.equal(p3.port, 'COM9');
  assert.equal(p3.env, 'uno');

  assert.equal(isAppLaunchTarget('.', dir), true);
  assert.equal(isAppLaunchTarget('src/main.cpp', dir), true);
  assert.equal(isAppLaunchTarget('platformio.ini', dir), true);
  assert.equal(isAppLaunchTarget('build', dir), false);
  assert.equal(isAppLaunchTarget('boards', dir), false);

  fs.writeFileSync(
    path.join(dir, 'platformio.ini'),
    '[platformio]\ndefault_envs = waveshare-esp32-p4\n\n[env:esp32dev]\nplatform = espressif32\n\n[env:waveshare-esp32-p4]\nboard = waveshare-esp32-p4\n',
    'utf8'
  );
  assert.equal(readIniDefaults(dir).env, 'waveshare-esp32-p4');
});
