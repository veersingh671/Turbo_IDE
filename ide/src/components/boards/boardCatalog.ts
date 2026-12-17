export type BoardModelKind =
  | 'esp32-devkit'
  | 'esp32-s3'
  | 'arduino-uno'
  | 'arduino-nano'
  | 'arduino-mega'
  | 'nodemcu-32s'
  | 'esp32-c3'
  | 'rpi-pico'
  | 'nano-rp2040'
  | 'stm32-bluepill';

export interface BoardCatalogEntry {
  name: string;
  platform: string;
  framework: string;
  env: string;
  modelKind: BoardModelKind;
  chipLabel: string;
  arch: string;
  clock: string;
  flashSpec: string;
  ramSpec: string;
  logicVoltage: string;
  radios: string;
  pcbColor: string;
}

export const BOARD_CATALOG: BoardCatalogEntry[] = [
  {
    name: 'ESP32 Dev Module',
    platform: 'Espressif 32',
    framework: 'Arduino',
    env: 'esp32dev',
    modelKind: 'esp32-devkit',
    chipLabel: 'ESP-WROOM-32',
    arch: 'Dual Xtensa LX6',
    clock: '240 MHz',
    flashSpec: '4 MB',
    ramSpec: '520 KB',
    logicVoltage: '3.3V',
    radios: 'Wi-Fi · BT 4.2',
    pcbColor: '#11161d',
  },
  {
    name: 'ESP32-S3 DevKitC-1',
    platform: 'Espressif 32',
    framework: 'Arduino',
    env: 'esp32-s3-devkitc-1',
    modelKind: 'esp32-s3',
    chipLabel: 'ESP32-S3-WROOM-1',
    arch: 'Dual Xtensa LX7',
    clock: '240 MHz',
    flashSpec: '8 MB',
    ramSpec: '512 KB',
    logicVoltage: '3.3V',
    radios: 'Wi-Fi · BLE 5',
    pcbColor: '#12171e',
  },
  {
    name: 'Arduino Uno (ATmega328P)',
    platform: 'Atmel AVR',
    framework: 'Arduino',
    env: 'uno',
    modelKind: 'arduino-uno',
    chipLabel: 'ATmega328P',
    arch: '8-bit AVR',
    clock: '16 MHz',
    flashSpec: '32 KB',
    ramSpec: '2 KB',
    logicVoltage: '5.0V',
    radios: 'USB-B UART',
    pcbColor: '#0c3b3e',
  },
  {
    name: 'Arduino Nano (ATmega328P)',
    platform: 'Atmel AVR',
    framework: 'Arduino',
    env: 'nanoatmega328',
    modelKind: 'arduino-nano',
    chipLabel: 'ATmega328P',
    arch: '8-bit AVR',
    clock: '16 MHz',
    flashSpec: '32 KB',
    ramSpec: '2 KB',
    logicVoltage: '5.0V',
    radios: 'Mini-USB UART',
    pcbColor: '#0d363b',
  },
  {
    name: 'Arduino Mega 2560',
    platform: 'Atmel AVR',
    framework: 'Arduino',
    env: 'megaatmega2560',
    modelKind: 'arduino-mega',
    chipLabel: 'ATmega2560',
    arch: '8-bit AVR',
    clock: '16 MHz',
    flashSpec: '256 KB',
    ramSpec: '8 KB',
    logicVoltage: '5.0V',
    radios: '54 Digital · 16 ADC',
    pcbColor: '#0c3b3e',
  },
  {
    name: 'NodeMCU-32S',
    platform: 'Espressif 32',
    framework: 'Arduino',
    env: 'nodemcu32s',
    modelKind: 'nodemcu-32s',
    chipLabel: 'ESP-WROOM-32S',
    arch: 'Dual Xtensa LX6',
    clock: '240 MHz',
    flashSpec: '4 MB',
    ramSpec: '520 KB',
    logicVoltage: '3.3V',
    radios: 'Wi-Fi · BLE',
    pcbColor: '#13161b',
  },
  {
    name: 'ESP32-C3 DevKitM-1',
    platform: 'Espressif 32',
    framework: 'Arduino',
    env: 'esp32c3',
    modelKind: 'esp32-c3',
    chipLabel: 'ESP32-C3-MINI',
    arch: 'RISC-V 32-bit',
    clock: '160 MHz',
    flashSpec: '4 MB',
    ramSpec: '400 KB',
    logicVoltage: '3.3V',
    radios: 'Wi-Fi · BLE 5',
    pcbColor: '#13171d',
  },
  {
    name: 'Raspberry Pi Pico (RP2040)',
    platform: 'Raspberry Pi RP2040',
    framework: 'Arduino',
    env: 'pico',
    modelKind: 'rpi-pico',
    chipLabel: 'RP2040',
    arch: 'Dual Cortex-M0+',
    clock: '133 MHz',
    flashSpec: '2 MB',
    ramSpec: '264 KB',
    logicVoltage: '3.3V',
    radios: 'PIO · USB 1.1',
    pcbColor: '#0b2b1e',
  },
  {
    name: 'Arduino Nano RP2040 Connect',
    platform: 'Raspberry Pi RP2040',
    framework: 'Arduino',
    env: 'nanorp2040connect',
    modelKind: 'nano-rp2040',
    chipLabel: 'RP2040 + NINA',
    arch: 'Dual Cortex-M0+',
    clock: '133 MHz',
    flashSpec: '16 MB',
    ramSpec: '264 KB',
    logicVoltage: '3.3V',
    radios: 'Wi-Fi · BLE · IMU',
    pcbColor: '#0e363c',
  },
  {
    name: 'STM32 BluePill (F103C8)',
    platform: 'ST STM32',
    framework: 'Arduino',
    env: 'bluepill_f103c8',
    modelKind: 'stm32-bluepill',
    chipLabel: 'STM32F103C8T6',
    arch: 'ARM Cortex-M3',
    clock: '72 MHz',
    flashSpec: '64 KB',
    ramSpec: '20 KB',
    logicVoltage: '3.3V',
    radios: 'CAN · SWD · USB',
    pcbColor: '#102744',
  },
];

export const resolveBoardEntry = (boardName: string, env: string): BoardCatalogEntry => {
  const exact = BOARD_CATALOG.find(
    (b) => b.name.toLowerCase() === boardName.toLowerCase() || b.env.toLowerCase() === env.toLowerCase()
  );
  if (exact) return exact;

  const key = `${boardName} ${env}`.toLowerCase();
  if (key.includes('s3')) return BOARD_CATALOG[1];
  if (key.includes('uno')) return BOARD_CATALOG[2];
  if (key.includes('nano') && key.includes('2040')) return BOARD_CATALOG[8];
  if (key.includes('nano')) return BOARD_CATALOG[3];
  if (key.includes('mega')) return BOARD_CATALOG[4];
  if (key.includes('nodemcu')) return BOARD_CATALOG[5];
  if (key.includes('c3')) return BOARD_CATALOG[6];
  if (key.includes('pico') || key.includes('rp2040')) return BOARD_CATALOG[7];
  if (key.includes('stm32') || key.includes('bluepill')) return BOARD_CATALOG[9];
  return BOARD_CATALOG[0];
};
