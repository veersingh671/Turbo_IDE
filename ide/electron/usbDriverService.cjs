const fs = require('node:fs');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

const USB_CHIP_CATALOG = [
  {
    driverId: 'silabs-cp210x',
    driverName: 'Silicon Labs CP210x USB-to-UART VCP Driver',
    chipFamily: 'CP210x USB-UART Bridge',
    suggestedBoard: 'ESP32 Dev Module',
    vids: ['10C4'],
    pids: ['EA60', 'EA70', 'EA71'],
    downloadUrl: 'https://www.silabs.com/documents/public/software/CP210x_Universal_Windows_Driver.zip',
    manualUrl: 'https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers',
    infPattern: /silabser\.inf$/i,
  },
  {
    driverId: 'wch-ch34x',
    driverName: 'WCH CH340 / CH341 / CH9102 USB-Serial Driver',
    chipFamily: 'CH340 / CH341 / CH9102',
    suggestedBoard: 'ESP32 Dev Module',
    vids: ['1A86'],
    pids: ['7523', '55D4', '5523', 'E010', '7522'],
    downloadUrl: 'https://www.wch-ic.com/downloads/file/65.html',
    manualUrl: 'https://www.wch-ic.com/downloads/CH341SER_ZIP.html',
    infPattern: /ch341.*\.inf$|ch343.*\.inf$/i,
  },
  {
    driverId: 'ftdi-vcp',
    driverName: 'FTDI USB Serial / JTAG VCP Driver',
    chipFamily: 'FT232R / FT2232H',
    suggestedBoard: 'ESP32 Dev Module',
    vids: ['0403'],
    pids: ['6001', '6010', '6011', '6014', '6015'],
    downloadUrl: 'https://ftdichip.com/wp-content/uploads/2023/09/CDM-v2.12.36.4-for-ARM64-Signed-Setup.zip',
    manualUrl: 'https://ftdichip.com/drivers/vcp-drivers/',
    infPattern: /ftdiport\.inf$|ftdibus\.inf$/i,
  },
  {
    driverId: 'espressif-usb',
    driverName: 'Espressif Native USB JTAG / Serial Driver',
    chipFamily: 'ESP32-S2 / S3 / C3 / C6 / P4 Native USB',
    suggestedBoard: 'ESP32-S3 DevKitC-1',
    vids: ['303A'],
    pids: ['1001', '0002', '1002', '4001', '80D1'],
    manualUrl: 'https://docs.espressif.com/projects/esp-idf/en/latest/esp32s3/api-guides/jtag-debugging/configure-builtin-jtag.html',
  },
  {
    driverId: 'arduino-cdc',
    driverName: 'Arduino USB Serial Driver',
    chipFamily: 'Arduino USB CDC / 16U2',
    suggestedBoard: 'Arduino Uno (ATmega328P)',
    vids: ['2341', '2A03'],
    manualUrl: 'https://support.arduino.cc/hc/en-us/articles/4411305694610',
  },
  {
    driverId: 'rp2040-usb',
    driverName: 'Raspberry Pi Pico / RP2040 USB Driver',
    chipFamily: 'RP2040 UF2 / CDC',
    suggestedBoard: 'Raspberry Pi Pico (RP2040)',
    vids: ['2E8A'],
    manualUrl: 'https://www.raspberrypi.com/documentation/microcontrollers/c_sdk.html',
  },
  {
    driverId: 'stm32-usb',
    driverName: 'STMicroelectronics STM32 ST-Link / VCP Driver',
    chipFamily: 'STM32 USB / ST-Link',
    suggestedBoard: 'STM32 BluePill (F103C8)',
    vids: ['0483'],
    manualUrl: 'https://www.st.com/en/development-tools/stsw-stm32102.html',
  },
];

function extractVidPid(rawHardwareId) {
  const text = Array.isArray(rawHardwareId) ? rawHardwareId.join(' ') : String(rawHardwareId || '');
  const vidMatch = text.match(/VID_([0-9A-F]{4})/i);
  const pidMatch = text.match(/PID_([0-9A-F]{4})/i);
  return {
    vid: vidMatch ? vidMatch[1].toUpperCase() : '',
    pid: pidMatch ? pidMatch[1].toUpperCase() : '',
  };
}

function classifyPnpDevice(raw) {
  const name = String(raw?.Name || raw?.Caption || '').trim();
  const deviceId = String(raw?.DeviceID || raw?.PNPDeviceID || '').trim();
  const hardwareIds = raw?.HardwareID;
  const { vid, pid } = extractVidPid(`${deviceId} ${Array.isArray(hardwareIds) ? hardwareIds.join(' ') : hardwareIds || ''}`);
  if (!vid) return null;

  const catalogEntry =
    USB_CHIP_CATALOG.find(
      (entry) =>
        entry.vids.includes(vid) &&
        (!entry.pids || entry.pids.length === 0 || !pid || entry.pids.includes(pid))
    ) || USB_CHIP_CATALOG.find((entry) => entry.vids.includes(vid));

  if (!catalogEntry) return null;

  const comMatch = name.match(/\((COM\d+)\)/i);
  const comPort = comMatch ? comMatch[1].toUpperCase() : null;
  const errorCode = Number(raw?.ConfigManagerErrorCode ?? 0) || 0;
  const statusText = String(raw?.Status || '').trim().toUpperCase();
  const isUnknownUartName = /unknown device|usb\s*2\.0[-\s]?serial|cp210|uart bridge/i.test(name) && !comPort;
  const needsDriver =
    errorCode !== 0 ||
    (statusText !== '' && statusText !== 'OK') ||
    (['10C4', '1A86', '0403'].includes(vid) && isUnknownUartName);

  return {
    name: name || catalogEntry.chipFamily,
    vid,
    pid,
    hardwareId: `VID_${vid}${pid ? `&PID_${pid}` : ''}`,
    instanceId: deviceId,
    comPort,
    errorCode,
    status: statusText || (errorCode === 0 ? 'OK' : 'ERROR'),
    driverId: catalogEntry.driverId,
    driverName: catalogEntry.driverName,
    chipFamily: catalogEntry.chipFamily,
    suggestedBoard: catalogEntry.suggestedBoard,
    manualUrl: catalogEntry.manualUrl,
    needsDriver,
  };
}

function summarizeUsbHardware(rawEntities) {
  const devices = [];
  const missingMap = new Map();

  for (const raw of Array.isArray(rawEntities) ? rawEntities : []) {
    const classified = classifyPnpDevice(raw);
    if (!classified) continue;
    devices.push(classified);
    if (classified.needsDriver && !missingMap.has(classified.driverId)) {
      missingMap.set(classified.driverId, classified);
    }
  }

  return {
    devices,
    missingDrivers: Array.from(missingMap.values()),
  };
}

async function scanUsbHardwareDevices() {
  if (process.platform !== 'win32') {
    return { success: true, supported: false, devices: [], missingDrivers: [] };
  }

  const psScript = [
    '$items = Get-CimInstance Win32_PnPEntity | Where-Object { $_.PNPDeviceID -match "VID_[0-9A-F]{4}" } | Select-Object Name,DeviceID,Status,ConfigManagerErrorCode,HardwareID',
    '$items | ConvertTo-Json -Compress -Depth 3',
  ].join('; ');

  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-Command', psScript],
      { windowsHide: true, encoding: 'utf8', maxBuffer: 5 * 1024 * 1024, timeout: 6000 }
    );
    const trimmed = (stdout || '').trim();
    if (!trimmed) {
      return { success: true, supported: true, devices: [], missingDrivers: [] };
    }
    const parsed = JSON.parse(trimmed);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    const summary = summarizeUsbHardware(list);
    return { success: true, supported: true, ...summary };
  } catch (err) {
    return {
      success: false,
      supported: true,
      devices: [],
      missingDrivers: [],
      error: err.message,
    };
  }
}

function downloadFile(url, destPath, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'Turbo-IDE/1.2.1' } }, (res) => {
      const code = res.statusCode || 0;
      if (code >= 300 && code < 400 && res.headers.location && redirectsLeft > 0) {
        res.resume();
        resolve(downloadFile(new URL(res.headers.location, url).toString(), destPath, redirectsLeft - 1));
        return;
      }
      if (code < 200 || code >= 300) {
        res.resume();
        reject(new Error(`HTTP ${code} downloading ${url}`));
        return;
      }
      const out = fs.createWriteStream(destPath);
      res.pipe(out);
      out.on('finish', () => out.close(() => resolve(destPath)));
      out.on('error', (err) => out.close(() => reject(err)));
      res.on('error', reject);
    });
    req.setTimeout(90000, () => req.destroy(new Error(`Driver download timed out: ${url}`)));
    req.on('error', reject);
  });
}

function findMatchingFiles(dir, pattern, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) findMatchingFiles(full, pattern, acc);
    else if (pattern.test(entry.name)) acc.push(full);
  }
  return acc;
}

async function installUsbDriver({ driverId, onProgress } = {}) {
  if (process.platform !== 'win32') {
    return { success: false, error: 'Automatic USB driver setup is only supported on Windows.' };
  }

  const catalog = USB_CHIP_CATALOG.find((item) => item.driverId === driverId);
  if (!catalog) {
    return { success: false, error: `Unknown USB driver identifier: ${driverId}` };
  }

  onProgress?.(`[Driver Setup] Scanning Windows PnP devices for ${catalog.driverName}...\n`);
  try {
    await execFileAsync('pnputil.exe', ['/scan-devices'], { windowsHide: true, timeout: 15000 });
  } catch {}

  const afterPnp = await scanUsbHardwareDevices();
  if (!afterPnp.missingDrivers.some((d) => d.driverId === driverId)) {
    onProgress?.(`[Driver Setup] ${catalog.driverName} is now active.\n`);
    return { success: true, method: 'windows-pnp', scan: afterPnp };
  }

  if (!catalog.downloadUrl) {
    return {
      success: false,
      manualUrl: catalog.manualUrl,
      error: `${catalog.driverName} could not be bound automatically. Download the official driver from ${catalog.manualUrl}`,
    };
  }

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), `turbo-drv-${driverId}-`));
  const archivePath = path.join(workDir, `${driverId}.zip`);
  const extractDir = path.join(workDir, 'extracted');

  try {
    onProgress?.(`[Driver Setup] Downloading ${catalog.driverName}...\n`);
    await downloadFile(catalog.downloadUrl, archivePath);

    fs.mkdirSync(extractDir, { recursive: true });
    onProgress?.('[Driver Setup] Extracting driver package...\n');
    await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        `Expand-Archive -Path '${archivePath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`,
      ],
      { windowsHide: true }
    );

    const infFiles = findMatchingFiles(extractDir, catalog.infPattern || /\.inf$/i);
    if (infFiles.length === 0) {
      return {
        success: false,
        manualUrl: catalog.manualUrl,
        error: `No INF driver package found inside archive for ${catalog.driverName}. Please install from ${catalog.manualUrl}`,
      };
    }

    onProgress?.(`[Driver Setup] Requesting administrator permission to install ${path.basename(infFiles[0])}...\n`);
    const infArg = infFiles[0].replace(/'/g, "''");
    const elevateCmd = `$p = Start-Process -FilePath 'pnputil.exe' -ArgumentList '/add-driver', '${infArg}', '/install' -Verb RunAs -Wait -PassThru; exit $p.ExitCode`;
    await execFileAsync('powershell.exe', ['-NoProfile', '-Command', elevateCmd], { windowsHide: true });
    await execFileAsync('pnputil.exe', ['/scan-devices'], { windowsHide: true, timeout: 15000 }).catch(() => {});

    const verifiedScan = await scanUsbHardwareDevices();
    const stillMissing = verifiedScan.missingDrivers.some((d) => d.driverId === driverId);
    onProgress?.(
      stillMissing
        ? `[Driver Setup] Driver package registered. Unplug and reconnect your board if the COM port does not appear.\n`
        : `[Driver Setup] ${catalog.driverName} installed and verified successfully!\n`
    );

    return {
      success: true,
      method: 'pnputil',
      scan: verifiedScan,
    };
  } catch (err) {
    return {
      success: false,
      manualUrl: catalog.manualUrl,
      error: err?.message || `Driver installation failed for ${catalog.driverName}`,
    };
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

module.exports = {
  USB_CHIP_CATALOG,
  classifyPnpDevice,
  extractVidPid,
  installUsbDriver,
  scanUsbHardwareDevices,
  summarizeUsbHardware,
};
