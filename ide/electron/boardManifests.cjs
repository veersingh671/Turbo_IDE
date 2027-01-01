const fs = require('fs');
const path = require('path');

const PIOARDUINO_ESPRESSIF32_PLATFORM =
  'https://github.com/pioarduino/platform-espressif32/releases/download/stable/platform-espressif32.zip';

const WAVESHARE_ESP32_P4_MANIFEST = {
  arduino: {
    partitions: 'default_16MB.csv',
  },
  build: {
    chip_variant: 'esp32p4',
    core: 'esp32',
    extra_flags: [
      '-DBOARD_HAS_PSRAM',
      '-DARDUINO_WAVESHARE_P4_POE_ETH',
      '-DARDUINO_RUNNING_CORE=1',
      '-DARDUINO_EVENT_RUNNING_CORE=1',
      '-DARDUINO_USB_MODE=1',
      '-DARDUINO_USB_CDC_ON_BOOT=1',
    ],
    f_cpu: '360000000L',
    f_flash: '80000000L',
    f_psram: '200000000L',
    flash_mode: 'qio',
    mcu: 'esp32p4',
    psram_type: 'opi',
    variant: 'waveshare_p4_poe_eth',
  },
  connectivity: ['wifi', 'bluetooth', 'ethernet'],
  debug: {
    openocd_target: 'esp32p4.cfg',
  },
  frameworks: ['arduino', 'espidf'],
  name: 'Waveshare ESP32-P4',
  upload: {
    flash_size: '16MB',
    maximum_ram_size: 786432,
    maximum_size: 16777216,
    require_upload_port: true,
    speed: 921600,
    use_1200bps_touch: false,
    wait_for_upload_port: true,
  },
  url: 'https://www.waveshare.com/wiki/ESP32-P4-NANO',
  vendor: 'Waveshare',
};

const BOARD_MANIFESTS = {
  'waveshare-esp32-p4': WAVESHARE_ESP32_P4_MANIFEST,
};

function hasBoardManifest(boardId) {
  const key = String(boardId || '').trim().toLowerCase();
  return Boolean(BOARD_MANIFESTS[key]);
}

function ensureProjectBoardManifest(projectDir, boardId) {
  if (!projectDir) return false;
  const key = String(boardId || '').trim().toLowerCase();
  const manifest = BOARD_MANIFESTS[key];
  if (!manifest) return false;

  const boardsDir = path.join(projectDir, 'boards');
  fs.mkdirSync(boardsDir, { recursive: true });
  const manifestPath = path.join(boardsDir, `${key}.json`);
  const content = `${JSON.stringify(manifest, null, 2)}\n`;
  if (!fs.existsSync(manifestPath) || fs.readFileSync(manifestPath, 'utf8') !== content) {
    fs.writeFileSync(manifestPath, content, 'utf8');
  }
  return true;
}

function buildEnvConfigLines(profile, { frameworkOverride = '', extraBuildFlags = [] } = {}) {
  const framework = frameworkOverride || profile.framework || 'arduino';
  const lines = [
    `[env:${profile.board}]`,
    `platform = ${profile.platform}`,
    `board = ${profile.board}`,
    `framework = ${framework}`,
    `upload_speed = ${profile.uploadSpeed}`,
    `monitor_speed = ${profile.monitorSpeed}`,
  ];

  if (profile.mcu) lines.push(`board_build.mcu = ${profile.mcu}`);
  if (profile.variant) lines.push(`board_build.variant = ${profile.variant}`);
  if (profile.fCpu) lines.push(`board_build.f_cpu = ${profile.fCpu}`);
  if (profile.fFlash) lines.push(`board_build.f_flash = ${profile.fFlash}`);
  if (profile.flashMode) lines.push(`board_build.flash_mode = ${profile.flashMode}`);
  if (profile.flashSize) lines.push(`board_upload.flash_size = ${profile.flashSize}`);
  if (profile.partitions) lines.push(`board_build.partitions = ${profile.partitions}`);
  if (profile.memoryType && framework === 'arduino') {
    lines.push(`board_build.arduino.memory_type = ${profile.memoryType}`);
  }

  const combinedFlags = [
    '-std=gnu++17',
    '-Iinclude',
    '-Isrc',
    ...(Array.isArray(profile.extraBuildFlags) ? profile.extraBuildFlags : []),
    ...(Array.isArray(extraBuildFlags) ? extraBuildFlags : []),
  ];
  lines.push('build_flags =');
  for (const flag of combinedFlags) {
    lines.push(`    ${flag}`);
  }
  return lines;
}

module.exports = {
  PIOARDUINO_ESPRESSIF32_PLATFORM,
  WAVESHARE_ESP32_P4_MANIFEST,
  BOARD_MANIFESTS,
  hasBoardManifest,
  ensureProjectBoardManifest,
  buildEnvConfigLines,
};
