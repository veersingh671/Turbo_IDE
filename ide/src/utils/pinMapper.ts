import { BoardModelKind } from '../components/boards/boardCatalog';

export type PinRole = 'output' | 'input' | 'pwm' | 'adc' | 'bus' | 'gpio';

export interface ParsedPinBinding {
  id: string;
  /** Canonical normalized pin key used for matching against a board's physical pins (e.g. "2", "A0", "PC13", "GP15") */
  pinKey: string;
  /** Display token for the hardware pin (e.g. "GPIO2", "D13", "A0", "PC13") */
  pinDisplay: string;
  /** Macro/variable name defined in header/code (e.g. "LED_PIN", "MOTOR_PWM") */
  symbolName: string;
  /** Enclosing C++ function name where defined or used (e.g. "blinkLed", "setup") */
  functionName?: string;
  /** Label shown on the PCB callout */
  calloutLabel: string;
  role: PinRole;
  filePath: string;
  line: number;
  isHeader: boolean;
}

export interface CodeSourceInput {
  path: string;
  content: string;
}

const PIN_NAME_HINT =
  /(?:PIN|GPIO|LED|BTN|BUTTON|SW|SWITCH|RELAY|BUZZ|SERVO|MOTOR|SENSOR|DHT|TEMP|TRIG|ECHO|TX|RX|SDA|SCL|MOSI|MISO|SCK|CS|SS|PWM|ADC|DAC|IRQ|INT|RST|RESET|EN|CLK|DATA|NEOPIXEL|STRIP|FAN|PUMP|VALVE|BEEP|ALARM|LAMP|LIGHT|IR|OLED|LCD|SPI|I2C)/i;

const NON_PIN_HINT =
  /^(?:BAUD|SERIAL_BAUD|DELAY|INTERVAL|TIMEOUT|PERIOD|FREQ|HZ|WIDTH|HEIGHT|SIZE|LEN|LENGTH|COUNT|MAX|MIN|PORT|VERSION|BUF|BUFFER|ADDR|ADDRESS|CHANNEL|RES|RESOLUTION|BITS|TIMER)/i;

const stripCommentsPreservingLines = (code: string): string => {
  // Replace block comments with equivalent newlines so line indices stay exact
  const noBlock = code.replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\r\n]/g, ' '));
  return noBlock.replace(/\/\/[^\r\n]*/g, '');
};

const normalizePinToken = (rawExpr: string, modelKind: BoardModelKind): { pinKey: string; pinDisplay: string } | null => {
  const expr = rawExpr.trim().replace(/^\((.+)\)$/, '$1').trim();

  const gpioNum = expr.match(/^GPIO_NUM_(\d{1,2})$/i);
  if (gpioNum) {
    const num = String(parseInt(gpioNum[1], 10));
    return { pinKey: num, pinDisplay: `GPIO${num}` };
  }

  const stmMatch = expr.match(/^(P[A-C])(\d{1,2})$/i);
  if (stmMatch) {
    const key = `${stmMatch[1].toUpperCase()}${parseInt(stmMatch[2], 10)}`;
    return { pinKey: key, pinDisplay: key };
  }

  const picoMatch = expr.match(/^GP(\d{1,2})$/i);
  if (picoMatch) {
    const num = String(parseInt(picoMatch[1], 10));
    return { pinKey: num, pinDisplay: `GP${num}` };
  }

  const analogMatch = expr.match(/^A(\d{1,2})$/i);
  if (analogMatch) {
    const key = `A${parseInt(analogMatch[1], 10)}`;
    return { pinKey: key, pinDisplay: key };
  }

  const digitalMatch = expr.match(/^D(\d{1,2})$/i);
  if (digitalMatch) {
    const num = String(parseInt(digitalMatch[1], 10));
    return { pinKey: num, pinDisplay: `D${num}` };
  }

  const intMatch = expr.match(/^(\d{1,2})$/);
  if (intMatch) {
    const num = parseInt(intMatch[1], 10);
    if (num > 54) return null;
    const prefix =
      modelKind === 'rpi-pico'
        ? 'GP'
        : modelKind === 'arduino-uno' || modelKind === 'arduino-nano' || modelKind === 'arduino-mega'
          ? 'D'
          : 'GPIO';
    return { pinKey: String(num), pinDisplay: `${prefix}${num}` };
  }

  return null;
};

interface UsageInfo {
  role: PinRole;
  functionName?: string;
}

const inferRoleFromName = (name: string): PinRole => {
  if (/PWM|SERVO|MOTOR|FAN|DIM/i.test(name)) return 'pwm';
  if (/ADC|ANALOG|TEMP|LIGHT|POT|BATTERY|SENSE|SOIL/i.test(name)) return 'adc';
  if (/TX|RX|SDA|SCL|MOSI|MISO|SCK|CS|SS|SPI|I2C|UART/i.test(name)) return 'bus';
  if (/BTN|BUTTON|SW|IRQ|INT|ECHO|IN/i.test(name)) return 'input';
  if (/LED|RELAY|BUZZ|LAMP|TRIG|OUT|PIN/i.test(name)) return 'output';
  return 'gpio';
};

export const extractPinBindingsFromSources = (
  sources: CodeSourceInput[],
  modelKind: BoardModelKind
): ParsedPinBinding[] => {
  const symbolUsage = new Map<string, UsageInfo>();
  const directUsages: Array<{
    pinExpr: string;
    role: PinRole;
    functionName?: string;
    filePath: string;
    line: number;
  }> = [];

  // Pass 1: Collect enclosing function context + pin API usages across all files
  for (const src of sources) {
    const clean = stripCommentsPreservingLines(src.content);
    const lines = clean.split(/\r?\n/);
    let braceDepth = 0;
    let currentFn: string | undefined;

    for (let idx = 0; idx < lines.length; idx++) {
      const lineText = lines[idx];

      // Track C/C++ function headers at braceDepth === 0
      if (braceDepth === 0) {
        const fnMatch = lineText.match(
          /^\s*(?:static\s+|inline\s+|virtual\s+|IRAM_ATTR\s+)*(?:[\w:*&<>]+\s+)+([A-Za-z_]\w*)\s*\([^;{}]*\)\s*(?:const\s*)?(?:\{|$)/
        );
        if (fnMatch && !/^(?:if|for|while|switch|catch)$/.test(fnMatch[1])) {
          currentFn = fnMatch[1];
        }
      }

      const pinModeMatch = lineText.match(/\bpinMode\s*\(\s*([A-Za-z0-9_]+)\s*,\s*([A-Za-z0-9_]+)\s*\)/);
      if (pinModeMatch) {
        const arg = pinModeMatch[1];
        const mode = pinModeMatch[2].toUpperCase();
        const role: PinRole = mode.includes('INPUT') ? 'input' : 'output';
        if (/^\d+$/.test(arg) || /^(?:GPIO_NUM_\d+|D\d+|A\d+|GP\d+|P[A-C]\d+)$/i.test(arg)) {
          directUsages.push({ pinExpr: arg, role, functionName: currentFn, filePath: src.path, line: idx + 1 });
        } else if (!symbolUsage.has(arg)) {
          symbolUsage.set(arg, { role, functionName: currentFn });
        }
      }

      const ioMatch = lineText.match(
        /\b(digitalWrite|digitalRead|analogRead|analogWrite|ledcAttachPin|ledcAttach|gpio_set_direction)\s*\(\s*([A-Za-z0-9_]+)/
      );
      if (ioMatch) {
        const fn = ioMatch[1];
        const arg = ioMatch[2];
        const role: PinRole =
          fn === 'analogRead'
            ? 'adc'
            : fn === 'analogWrite' || fn.startsWith('ledc')
              ? 'pwm'
              : fn === 'digitalRead'
                ? 'input'
                : 'output';
        if (/^\d+$/.test(arg) || /^(?:GPIO_NUM_\d+|D\d+|A\d+|GP\d+|P[A-C]\d+)$/i.test(arg)) {
          directUsages.push({ pinExpr: arg, role, functionName: currentFn, filePath: src.path, line: idx + 1 });
        } else {
          const prev = symbolUsage.get(arg);
          symbolUsage.set(arg, {
            role: prev?.role || role,
            functionName: prev?.functionName || currentFn,
          });
        }
      }

      const busMatch = lineText.match(/\b(?:Wire|SPI)\.begin\s*\(\s*([A-Za-z0-9_]+)\s*,\s*([A-Za-z0-9_]+)/);
      if (busMatch) {
        [busMatch[1], busMatch[2]].forEach((arg) => {
          if (!/^\d+$/.test(arg)) {
            symbolUsage.set(arg, { role: 'bus', functionName: currentFn });
          }
        });
      }

      for (const ch of lineText) {
        if (ch === '{') braceDepth++;
        else if (ch === '}') {
          braceDepth = Math.max(0, braceDepth - 1);
          if (braceDepth === 0) currentFn = undefined;
        }
      }
    }
  }

  // Pass 2: Extract explicit #define and const/constexpr pin definitions
  const bindings: ParsedPinBinding[] = [];
  const seenKeys = new Set<string>();

  for (const src of sources) {
    const clean = stripCommentsPreservingLines(src.content);
    const lines = clean.split(/\r?\n/);
    const isHeader = /\.(?:h|hpp|hh|hxx)$/i.test(src.path);
    let braceDepth = 0;
    let currentFn: string | undefined;

    for (let idx = 0; idx < lines.length; idx++) {
      const lineText = lines[idx];

      if (braceDepth === 0) {
        const fnMatch = lineText.match(
          /^\s*(?:static\s+|inline\s+|virtual\s+|IRAM_ATTR\s+)*(?:[\w:*&<>]+\s+)+([A-Za-z_]\w*)\s*\([^;{}]*\)\s*(?:const\s*)?(?:\{|$)/
        );
        if (fnMatch && !/^(?:if|for|while|switch|catch)$/.test(fnMatch[1])) {
          currentFn = fnMatch[1];
        }
      }

      const defineMatch = lineText.match(/^\s*#define\s+([A-Za-z_]\w*)\s+([^\s\\]+)\s*$/);
      const constMatch = lineText.match(
        /^\s*(?:static\s+)?(?:constexpr|const)\s+(?:unsigned\s+)?(?:uint8_t|uint16_t|int8_t|int16_t|int|byte|gpio_num_t)\s+([A-Za-z_]\w*)\s*=\s*([^;]+?)\s*;/
      );
      const match = defineMatch || constMatch;

      if (match) {
        const symbolName = match[1];
        const rawExpr = match[2];
        const normalized = normalizePinToken(rawExpr, modelKind);
        const usage = symbolUsage.get(symbolName);
        const explicitPrefix = /^(?:GPIO_NUM_\d+|D\d+|A\d+|GP\d+|P[A-C]\d+)$/i.test(rawExpr.trim());
        const looksLikePin =
          Boolean(usage) ||
          explicitPrefix ||
          (PIN_NAME_HINT.test(symbolName) && !NON_PIN_HINT.test(symbolName));

        if (normalized && looksLikePin) {
          const dedupeKey = `${normalized.pinKey}:${symbolName}`;
          if (!seenKeys.has(dedupeKey)) {
            seenKeys.add(dedupeKey);
            const fnName = usage?.functionName || currentFn;
            bindings.push({
              id: `${src.path}:${idx + 1}:${symbolName}`,
              pinKey: normalized.pinKey,
              pinDisplay: normalized.pinDisplay,
              symbolName,
              functionName: fnName,
              calloutLabel: symbolName,
              role: usage?.role || inferRoleFromName(symbolName),
              filePath: src.path,
              line: idx + 1,
              isHeader,
            });
          }
        }
      }

      for (const ch of lineText) {
        if (ch === '{') braceDepth++;
        else if (ch === '}') {
          braceDepth = Math.max(0, braceDepth - 1);
          if (braceDepth === 0) currentFn = undefined;
        }
      }
    }
  }

  // Pass 3: Include direct literal pin calls (e.g. pinMode(2, OUTPUT) inside blinkLed()) if that pin isn't already bound
  for (const direct of directUsages) {
    const normalized = normalizePinToken(direct.pinExpr, modelKind);
    if (!normalized) continue;
    const alreadyBound = bindings.some((b) => b.pinKey === normalized.pinKey);
    if (alreadyBound) continue;

    const label = direct.functionName ? `${direct.functionName}()` : normalized.pinDisplay;
    bindings.push({
      id: `${direct.filePath}:${direct.line}:${normalized.pinKey}`,
      pinKey: normalized.pinKey,
      pinDisplay: normalized.pinDisplay,
      symbolName: label,
      functionName: direct.functionName,
      calloutLabel: label,
      role: direct.role,
      filePath: direct.filePath,
      line: direct.line,
      isHeader: /\.(?:h|hpp|hh|hxx)$/i.test(direct.filePath),
    });
  }

  return bindings.slice(0, 24);
};
