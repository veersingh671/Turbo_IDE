const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const debugService = require('./debugService.cjs');

const createTempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'debug-service-test-'));

test('discovers capabilities and configures platformio.ini for hardware debugging', (t) => {
  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));

  fs.writeFileSync(
    path.join(projectDir, 'platformio.ini'),
    [
      '[platformio]',
      'default_envs = esp32dev',
      '',
      '[env:esp32dev]',
      'platform = espressif32',
      'board = esp32dev',
      'framework = arduino',
      '',
    ].join('\n')
  );

  const elfDir = path.join(projectDir, '.pio', 'build', 'esp32dev');
  fs.mkdirSync(elfDir, { recursive: true });
  fs.writeFileSync(path.join(elfDir, 'firmware.elf'), 'ELF_PLACEHOLDER');

  const caps = debugService.discoverCapabilities(projectDir, 'esp32dev');
  assert.equal(caps.environment, 'esp32dev');
  assert.equal(caps.elfExists, true);
  assert.ok(caps.elfSizeBytes > 0);
  assert.ok(Array.isArray(caps.supportedProbes) && caps.supportedProbes.length >= 5);

  const configRes = debugService.configureIni(projectDir, {
    environment: 'esp32dev',
    debugTool: 'esp-prog',
    debugInitBreak: 'tbreak setup',
    enableDebugBuild: true,
  });
  assert.equal(configRes.success, true);

  const updatedIni = fs.readFileSync(path.join(projectDir, 'platformio.ini'), 'utf8');
  assert.match(updatedIni, /debug_tool = esp-prog/);
  assert.match(updatedIni, /debug_init_break = tbreak setup/);
  assert.match(updatedIni, /build_type = debug/);
});

test('parses GDB/MI2 stack frames and variables records cleanly', () => {
  const frames = debugService._parseMiFrames(
    '^done,stack=[frame={level="0",addr="0x400d1040",func="sendPoleData",file="src/main.cpp",fullname="D:\\\\IOT IDE\\\\src\\\\main.cpp",line="130"},frame={level="1",addr="0x400d1200",func="loop",file="src/main.cpp",fullname="D:\\\\IOT IDE\\\\src\\\\main.cpp",line="209"}]'
  );
  assert.equal(frames.length, 2);
  assert.equal(frames[0].name, 'sendPoleData');
  assert.equal(frames[0].line, 130);
  assert.equal(frames[1].name, 'loop');

  const vars = debugService._parseMiVariables(
    '^done,variables=[{name="distance",arg="1",value="42"},{name="tiltAngle",value="12.5"}]'
  );
  assert.equal(vars.length, 2);
  assert.equal(vars[0].name, 'distance');
  assert.equal(vars[0].scope, 'arg');
  assert.equal(vars[0].value, '42');
  assert.equal(vars[1].name, 'tiltAngle');
  assert.equal(vars[1].scope, 'local');
});

test('selects RISC-V GDB for Waveshare ESP32-P4 targets', (t) => {
  const pkgPrefixCalls = [];
  const origFinder = debugService._findExecutableInPackages;
  debugService._findExecutableInPackages = (prefix) => {
    pkgPrefixCalls.push(prefix);
    return prefix === 'tool-riscv32-esp-elf-gdb' ? '/fake/riscv32-esp-elf-gdb' : null;
  };
  try {
    const gdb = debugService._resolveGdbExecutable('espressif32', 'waveshare-esp32-p4');
    assert.equal(gdb, '/fake/riscv32-esp-elf-gdb');
    assert.ok(pkgPrefixCalls.includes('tool-riscv32-esp-elf-gdb'));
  } finally {
    debugService._findExecutableInPackages = origFinder;
  }

  const projectDir = createTempDir();
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));
  fs.writeFileSync(
    path.join(projectDir, 'platformio.ini'),
    '[env:waveshare-esp32-p4]\nplatform = https://github.com/pioarduino/platform-espressif32/releases/download/stable/platform-espressif32.zip\nboard = waveshare-esp32-p4\n',
    'utf8'
  );
  const p4Caps = debugService.discoverCapabilities(projectDir, 'waveshare-esp32-p4');
  assert.equal(p4Caps.debugTool, 'esp-builtin');
});

