const fs = require('fs');
const path = require('path');

class InoConverter {
  /**
   * Universal Board profiles for automated platformio.ini generation
   */
  static BOARD_PROFILES = {
    esp32dev: {
      name: 'ESP32 Dev Module',
      platform: 'espressif32',
      board: 'esp32dev',
      framework: 'arduino',
      uploadSpeed: 921600,
      monitorSpeed: 115200,
      keywords: ['esp32', 'wroom', 'wifi', 'bluetooth', 'freertos', 'esp_now', 'espnow']
    },
    'esp32-s3-devkitc-1': {
      name: 'ESP32-S3 DevKitC-1',
      platform: 'espressif32',
      board: 'esp32-s3-devkitc-1',
      framework: 'arduino',
      uploadSpeed: 921600,
      monitorSpeed: 115200,
      keywords: ['esp32s3', 'esp32-s3', 'usb cdc', 'tinyml']
    },
    uno: {
      name: 'Arduino Uno (ATmega328P)',
      platform: 'atmelavr',
      board: 'uno',
      framework: 'arduino',
      uploadSpeed: 115200,
      monitorSpeed: 9600,
      keywords: ['atmega328p', 'uno', 'avr']
    },
    nanoatmega328: {
      name: 'Arduino Nano (ATmega328P)',
      platform: 'atmelavr',
      board: 'nanoatmega328',
      framework: 'arduino',
      uploadSpeed: 115200,
      monitorSpeed: 9600,
      keywords: ['nano', 'atmega328']
    },
    megaatmega2560: {
      name: 'Arduino Mega 2560',
      platform: 'atmelavr',
      board: 'megaatmega2560',
      framework: 'arduino',
      uploadSpeed: 115200,
      monitorSpeed: 9600,
      keywords: ['mega', 'atmega2560', 'arduino mega']
    },
    nodemcu32s: {
      name: 'NodeMCU-32S',
      platform: 'espressif32',
      board: 'nodemcu-32s',
      framework: 'arduino',
      uploadSpeed: 921600,
      monitorSpeed: 115200,
      keywords: ['nodemcu', '32s', 'esp32']
    },
    esp32c3: {
      name: 'ESP32-C3 DevKitM-1',
      platform: 'espressif32',
      board: 'esp32-c3-devkitm-1',
      framework: 'arduino',
      uploadSpeed: 460800,
      monitorSpeed: 115200,
      keywords: ['esp32-c3', 'c3', 'risc-v']
    },
    nanorp2040connect: {
      name: 'Arduino Nano RP2040 Connect',
      platform: 'raspberrypi',
      board: 'nanorp2040connect',
      framework: 'arduino',
      uploadSpeed: 115200,
      monitorSpeed: 115200,
      keywords: ['nano rp2040', 'rp2040 connect', 'raspberry pi pico']
    },
    bluepill_f103c8: {
      name: 'STM32 BluePill (F103C8)',
      platform: 'ststm32',
      board: 'bluepill_f103c8',
      framework: 'arduino',
      uploadSpeed: 115200,
      monitorSpeed: 115200,
      keywords: ['stm32', 'f103', 'bluepill', 'cortex-m3', 'stlink']
    },
    pico: {
      name: 'Raspberry Pi Pico (RP2040)',
      platform: 'raspberrypi',
      board: 'pico',
      framework: 'arduino',
      uploadSpeed: 115200,
      monitorSpeed: 115200,
      keywords: ['rp2040', 'pico', 'raspberry pi pico']
    }
  };

  /**
   * Library catalog for automated lib_deps dependency resolution
   */
  static KNOWN_LIBRARIES = {
    'ArduinoJson.h': 'bblanchon/ArduinoJson @ ^6.21.4',
    'PubSubClient.h': 'knolleary/PubSubClient @ ^2.8',
    'Adafruit_NeoPixel.h': 'adafruit/Adafruit NeoPixel @ ^1.12.0',
    'DHT.h': 'adafruit/DHT sensor library @ ^1.4.6',
    'Adafruit_Sensor.h': 'adafruit/Adafruit Unified Sensor @ ^1.1.14',
    'Adafruit_GFX.h': 'adafruit/Adafruit GFX Library @ ^1.11.9',
    'Adafruit_SSD1306.h': 'adafruit/Adafruit SSD1306 @ ^2.5.9',
    'FastLED.h': 'fastled/FastLED @ ^3.6.0',
    'LiquidCrystal_I2C.h': 'marcoschwartz/LiquidCrystal_I2C @ ^1.1.4',
    'ESPAsyncWebServer.h': 'me-no-dev/ESP Async WebServer @ ^1.2.3',
    'AsyncTCP.h': 'me-no-dev/AsyncTCP @ ^1.1.1',
    'TFT_eSPI.h': 'bodmer/TFT_eSPI @ ^2.5.43',
  };

  /**
   * Detects target microcontroller board from source code comments and includes
   */
  static detectBoardFromCode(code) {
    const lower = code.toLowerCase();
    for (const [envKey, profile] of Object.entries(this.BOARD_PROFILES)) {
      for (const kw of profile.keywords) {
        if (lower.includes(kw)) {
          return envKey;
        }
      }
    }
    return 'esp32dev'; // Default modern embedded target
  }

  /**
   * Extracts function signatures and generates C++ forward declarations
   */
  static extractFunctionPrototypes(code) {
    // Strip string literals and comments to avoid false positives
    const cleanCode = code
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '')
      .replace(/"(?:[^"\\]|\\.)*"/g, '""');

    // Regex for function definitions (excluding control structures and setup/loop)
    const funcRegex = /^[ \t]*([a-zA-Z_][a-zA-Z0-9_:*&<> ]*?\*?)[ \t]+([a-zA-Z_][a-zA-Z0-9_]*)[ \t]*\(([^)]*)\)[ \t]*(?:const)?[ \t]*\{/gm;
    const reserved = new Set(['if', 'while', 'for', 'switch', 'catch', 'setup', 'loop']);
    const prototypes = [];
    let match;

    while ((match = funcRegex.exec(cleanCode)) !== null) {
      const returnTypePart = match[1].trim();
      const funcName = match[2].trim();
      const params = match[3].trim();

      if (reserved.has(funcName)) continue;
      if (returnTypePart.includes('class') || returnTypePart.includes('struct') || returnTypePart.includes('namespace') || returnTypePart.includes('return')) continue;

      prototypes.push(`${returnTypePart} ${funcName}(${params});`);
    }

    return prototypes;
  }

  /**
   * Backs up existing multi-file firmware if present, allowing clean standalone sketch testing
   */
  static backupExistingFirmware(targetDir) {
    const srcDir = path.join(targetDir, 'src');
    if (!fs.existsSync(srcDir)) return false;

    const files = fs.readdirSync(srcDir);
    // Check if there are other files besides main.cpp
    const hasOtherFiles = files.some(f => f !== 'main.cpp');
    if (!hasOtherFiles) return false;

    const backupBase = path.join(targetDir, '.backup_firmware');
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupDir = path.join(backupBase, `firmware_${timestamp}`);
    fs.mkdirSync(backupDir, { recursive: true });

    // Copy entire src/ to backup
    this.copyRecursiveSync(srcDir, path.join(backupDir, 'src'));

    // Move non-main files out so the sketch is isolated
    for (const f of files) {
      if (f !== 'main.cpp') {
        const fullPath = path.join(srcDir, f);
        fs.rmSync(fullPath, { recursive: true, force: true });
      }
    }

    // Save latest backup marker
    fs.writeFileSync(path.join(backupBase, 'latest_backup.txt'), backupDir, 'utf8');
    return backupDir;
  }

  /**
   * Restores the previous multi-file firmware
   */
  static restorePreviousFirmware(targetDir) {
    const backupBase = path.join(targetDir, '.backup_firmware');
    const markerFile = path.join(backupBase, 'latest_backup.txt');
    if (!fs.existsSync(markerFile)) {
      throw new Error('No previous firmware backup found to restore.');
    }

    const latestDir = fs.readFileSync(markerFile, 'utf8').trim();
    const backupSrc = path.join(latestDir, 'src');
    if (!fs.existsSync(backupSrc)) {
      throw new Error('Backup source directory does not exist.');
    }

    const targetSrc = path.join(targetDir, 'src');
    // Clear current src and copy back
    fs.rmSync(targetSrc, { recursive: true, force: true });
    this.copyRecursiveSync(backupSrc, targetSrc);
    return { success: true, restoredFrom: latestDir };
  }

  static copyRecursiveSync(src, dest) {
    const exists = fs.existsSync(src);
    const stats = exists && fs.statSync(src);
    const isDirectory = exists && stats.isDirectory();
    if (isDirectory) {
      if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
      fs.readdirSync(src).forEach((childItemName) => {
        this.copyRecursiveSync(path.join(src, childItemName), path.join(dest, childItemName));
      });
    } else {
      fs.copyFileSync(src, dest);
    }
  }

  /**
   * Converts a single .ino file or Arduino sketch directory into a Turbo IDE project
   */
  static convert({
    inoPath,
    projectDir = null,
    targetEnv = null,
    overwrite = false,
    isolateSketch = false,
    asNewProject = true,
    destinationDir = null,
    projectName = null,
  }) {
    if (!fs.existsSync(inoPath)) {
      throw new Error(`Arduino file not found: ${inoPath}`);
    }

    const stats = fs.statSync(inoPath);
    let mainInoFile = inoPath;
    let sketchDir = path.dirname(inoPath);

    if (stats.isDirectory()) {
      sketchDir = inoPath;
      const files = fs.readdirSync(sketchDir).filter((f) => f.endsWith('.ino'));
      if (files.length === 0) {
        throw new Error(`No .ino files found in directory: ${sketchDir}`);
      }
      const dirName = path.basename(sketchDir);
      const matchDir = files.find((f) => f === `${dirName}.ino`);
      mainInoFile = path.join(sketchDir, matchDir || files[0]);
    }

    const sketchBaseName = projectName || path.basename(mainInoFile, '.ino');

    // Determine target project directory
    let targetDir;
    if (asNewProject) {
      if (destinationDir) {
        targetDir = path.join(destinationDir, sketchBaseName);
      } else {
        // Create an independent project folder right next to the sketch folder
        targetDir = path.join(sketchDir, `${sketchBaseName}_project`);
      }
    } else {
      targetDir = projectDir || sketchDir;
    }

    // Read sketch content. Support multi-ino concatenation (Arduino IDE standard)
    let inoContent = fs.readFileSync(mainInoFile, 'utf8');
    try {
      const parentDir = path.dirname(mainInoFile);
      const siblingInos = fs
        .readdirSync(parentDir)
        .filter((f) => f.endsWith('.ino') && path.join(parentDir, f) !== mainInoFile)
        .sort();
      for (const sib of siblingInos) {
        inoContent += '\n\n' + fs.readFileSync(path.join(parentDir, sib), 'utf8');
      }
    } catch {}

    // 1. Isolate sketch if requested on existing workspace
    let backupDir = null;
    if (!asNewProject && isolateSketch) {
      backupDir = this.backupExistingFirmware(targetDir);
    }

    // 2. Auto-detect board
    const envKey =
      targetEnv && this.BOARD_PROFILES[targetEnv]
        ? targetEnv
        : this.detectBoardFromCode(inoContent);
    const profile = this.BOARD_PROFILES[envKey] || this.BOARD_PROFILES.esp32dev;

    // 3. Extract includes, custom types/structs/enums, and forward prototypes
    const prototypes = this.extractFunctionPrototypes(inoContent);

    // Collect all #include directives
    const includeLines = [];
    const structOrTypeDefLines = [];
    const otherLines = [];
    const lines = inoContent.split(/\r?\n/);

    let insideStructOrEnum = false;
    let structBuffer = '';

    for (const line of lines) {
      if (/^[ \t]*#include[ \t]+[<"][^>"]+[>"]/.test(line)) {
        if (!line.includes('Arduino.h')) {
          includeLines.push(line.trim());
        }
        continue;
      }

      // Check if line starts a struct, enum, or typedef definition
      if (/^[ \t]*(?:typedef\s+)?(?:struct|enum)\b/.test(line) && !insideStructOrEnum) {
        insideStructOrEnum = true;
        structBuffer = line;
        if (/\}\s*[a-zA-Z0-9_]*\s*;/.test(line)) {
          insideStructOrEnum = false;
          structOrTypeDefLines.push(structBuffer);
          structBuffer = '';
        }
        continue;
      }

      if (insideStructOrEnum) {
        structBuffer += '\n' + line;
        if (/\}\s*[a-zA-Z0-9_]*\s*;/.test(line)) {
          insideStructOrEnum = false;
          structOrTypeDefLines.push(structBuffer);
          structBuffer = '';
        }
        continue;
      }

      otherLines.push(line);
    }

    if (insideStructOrEnum && structBuffer) {
      otherLines.push(structBuffer);
    }

    // 4. Construct modern C++ source for src/main.cpp
    let cppOutput = '';
    cppOutput += '/**\n';
    cppOutput += ` * Generated by IoT Micro Studio Turbo Engine - Arduino to C++ Transpiler\n`;
    cppOutput += ` * Target Board: ${profile.name} [${profile.platform}]\n`;
    cppOutput += ` * Source Sketch: ${path.basename(mainInoFile)}\n`;
    cppOutput += ' */\n\n';

    // 4a. Includes Section (Always First)
    cppOutput += '// ==============================================================================\n';
    cppOutput += '// Framework & Sketch Includes\n';
    cppOutput += '// ==============================================================================\n';
    cppOutput += '#include <Arduino.h>\n';
    cppOutput += '#include "project_config.h"\n';
    for (const inc of includeLines) {
      cppOutput += `${inc}\n`;
    }
    cppOutput += '\n';

    // 4b. Compatibility Shims for Arduino / ESP-IDF versions
    if (inoContent.includes('esp_now') || inoContent.includes('esp_now_register_recv_cb')) {
      cppOutput += '// ==============================================================================\n';
      cppOutput += '// Universal ESP-NOW Compatibility Shim (ESP32 Core v2 and v3)\n';
      cppOutput += '// ==============================================================================\n';
      cppOutput += '#if !defined(ESP_IDF_VERSION_VAL) || (ESP_IDF_VERSION < ESP_IDF_VERSION_VAL(5, 0, 0))\n';
      cppOutput += '#ifndef ESP_NOW_RECV_INFO_T_COMPAT\n';
      cppOutput += '#define ESP_NOW_RECV_INFO_T_COMPAT\n';
      cppOutput += 'typedef struct {\n';
      cppOutput += '  const uint8_t *src_addr;\n';
      cppOutput += '  const uint8_t *des_addr;\n';
      cppOutput += '} esp_now_recv_info_t;\n';
      cppOutput += '#define esp_now_register_recv_cb(fn) esp_now_register_recv_cb((esp_now_recv_cb_t)(fn))\n';
      cppOutput += '#endif\n';
      cppOutput += '#endif\n\n';
    }

    // 4c. Custom Types & Structs (Placed BEFORE forward prototypes so prototypes know the types)
    if (structOrTypeDefLines.length > 0) {
      cppOutput += '// ==============================================================================\n';
      cppOutput += '// Custom Data Structures & Type Definitions\n';
      cppOutput += '// ==============================================================================\n';
      for (const st of structOrTypeDefLines) {
        cppOutput += `${st}\n\n`;
      }
    }

    // 4d. Forward Prototypes Section
    if (prototypes.length > 0) {
      cppOutput += '// ==============================================================================\n';
      cppOutput += '// Forward Function Declarations (Auto-Generated for Standard C++ Compiler)\n';
      cppOutput += '// ==============================================================================\n';
      for (const proto of prototypes) {
        cppOutput += `${proto}\n`;
      }
      cppOutput += '\n';
    }

    // 4e. Sketch Implementation
    cppOutput += '// ==============================================================================\n';
    cppOutput += '// Original Sketch Implementation\n';
    cppOutput += '// ==============================================================================\n';
    cppOutput += otherLines.join('\n').trim() + '\n';

    // 5. Create Directory Structure
    const srcDir = path.join(targetDir, 'src');
    const includeDir = path.join(targetDir, 'include');
    const libDir = path.join(targetDir, 'lib');
    const backupArduino = path.join(targetDir, '.backup_arduino');

    fs.mkdirSync(srcDir, { recursive: true });
    fs.mkdirSync(includeDir, { recursive: true });
    fs.mkdirSync(libDir, { recursive: true });
    fs.mkdirSync(backupArduino, { recursive: true });

    // 6. Write src/main.cpp
    const mainCppPath = path.join(srcDir, 'main.cpp');
    fs.writeFileSync(mainCppPath, cppOutput, 'utf8');

    // 7. Write include/project_config.h if not exists
    const configHPath = path.join(includeDir, 'project_config.h');
    if (!fs.existsSync(configHPath)) {
      const configHeader = `/**\n * Project Configuration Header\n * Microcontroller: ${profile.name}\n */\n#ifndef PROJECT_CONFIG_H\n#define PROJECT_CONFIG_H\n\n#define TURBO_IDE_FIRMWARE 1\n#define SERIAL_BAUD_RATE ${profile.monitorSpeed}\n\n#endif // PROJECT_CONFIG_H\n`;
      fs.writeFileSync(configHPath, configHeader, 'utf8');
    }

    // 8. Auto-detect library dependencies
    const detectedLibs = [];
    for (const inc of includeLines) {
      const match = inc.match(/#include\s+[<"]([^>"]+)[>"]/);
      if (match) {
        const header = match[1];
        if (this.KNOWN_LIBRARIES[header]) {
          detectedLibs.push(this.KNOWN_LIBRARIES[header]);
        }
      }
    }

    // 9. Write or update platformio.ini
    const iniPath = path.join(targetDir, 'platformio.ini');
    let iniCreated = false;
    if (!fs.existsSync(iniPath) || overwrite) {
      let iniContent =
        `; ==============================================================================\n` +
        `; Universal Microcontroller Configuration (IoT Micro Studio Turbo Engine)\n` +
        `; Auto-generated from ${path.basename(mainInoFile)}\n` +
        `; ==============================================================================\n\n` +
        `[platformio]\n` +
        `default_envs = ${profile.board}\n` +
        `src_dir = src\n` +
        `include_dir = include\n\n` +
        `[env:${profile.board}]\n` +
        `platform = ${profile.platform}\n` +
        `board = ${profile.board}\n` +
        `framework = ${profile.framework}\n` +
        `upload_speed = ${profile.uploadSpeed}\n` +
        `monitor_speed = ${profile.monitorSpeed}\n` +
        `build_flags = \n` +
        `    -std=gnu++17\n` +
        `    -Iinclude\n` +
        `    -Isrc\n`;

      if (detectedLibs.length > 0) {
        iniContent += `lib_deps = \n    ${detectedLibs.join('\n    ')}\n`;
      }

      fs.writeFileSync(iniPath, iniContent, 'utf8');
      iniCreated = true;
    }

    // 10. Backup/preserve original .ino safely
    const originalBackup = path.join(backupArduino, `${path.basename(mainInoFile)}.original`);
    fs.copyFileSync(mainInoFile, originalBackup);

    return {
      success: true,
      projectName: sketchBaseName,
      projectDir: targetDir,
      originalIno: mainInoFile,
      createdMainCpp: mainCppPath,
      platformioIniCreated: iniCreated,
      boardProfile: profile,
      prototypesExtracted: prototypes.length,
      prototypesList: prototypes,
      detectedLibraries: detectedLibs,
      backupPath: originalBackup,
      firmwareArchivedTo: backupDir,
      isNewProject: asNewProject,
    };
  }
}

module.exports = InoConverter;
