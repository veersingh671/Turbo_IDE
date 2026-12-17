import React from 'react';
import { BoardCatalogEntry, BoardModelKind } from './boardCatalog';
import { ParsedPinBinding, PinRole } from '../../utils/pinMapper';

interface BoardModelSvgProps {
  board: BoardCatalogEntry;
  isConnected?: boolean;
  isBusy?: boolean;
  pinBindings?: ParsedPinBinding[];
  onSelectPinBinding?: (binding: ParsedPinBinding) => void;
  className?: string;
}

interface PhysicalPinSlot {
  key: string;
  x: number;
  y: number;
  side: 'top' | 'bottom' | 'right';
}

const ROLE_COLORS: Record<PinRole, string> = {
  output: '#34d399',
  gpio: '#34d399',
  input: '#a78bfa',
  pwm: '#fbbf24',
  adc: '#fb923c',
  bus: '#38bdf8',
};

const BOARD_PIN_MAPS: Record<BoardModelKind, { top: string[]; bottom: string[]; right?: string[] }> = {
  'esp32-devkit': {
    top: ['EN', '36', '39', '34', '35', '32', '33', '25', '26', '27', '14', '12', 'GND', '13', 'VIN'],
    bottom: ['3V3', 'GND', '15', '2', '4', '16', '17', '5', '18', '19', '21', '3', '1', '22', '23'],
  },
  'esp32-s3': {
    top: ['3V3', '3V3', 'RST', '4', '5', '6', '7', '15', '16', '17', '18', '8', '3', '46', '9', '10', '11', '12'],
    bottom: ['GND', '43', '44', '1', '2', '42', '41', '40', '39', '38', '37', '36', '35', '0', '45', '48', '47', '21'],
  },
  'esp32-c3': {
    top: ['3V3', 'EN', '4', '5', '6', '7', '8', '9', '10', 'GND', '18', '19', '20', '21'],
    bottom: ['5V', 'GND', '0', '1', '2', '3', 'GND', '8', '9', '10', '20', '21', '3V3', 'GND'],
  },
  'nodemcu-32s': {
    top: ['EN', '36', '39', '34', '35', '32', '33', '25', '26', '27', '14', '12', 'GND', '13', '9', '10', '11', '5V'],
    bottom: ['3V3', 'GND', '15', '2', '4', '16', '17', '5', '18', '19', '21', '3', '1', '22', '23', 'GND', '0', '3V3'],
  },
  'arduino-uno': {
    top: ['SCL', 'SDA', 'AREF', 'GND', '13', '12', '11', '10', '9', '8', '7', '6'],
    bottom: ['RST', '3V3', '5V', 'GND', 'VIN', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'],
  },
  'arduino-mega': {
    top: ['SCL', 'SDA', 'AREF', 'GND', '13', '12', '11', '10', '9', '8', '7', '6'],
    bottom: ['RST', '3V3', '5V', 'GND', 'VIN', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'],
    right: ['22', '23', '24', '25', '26', '27', '28', '29'],
  },
  'arduino-nano': {
    top: ['12', '11', '10', '9', '8', '7', '6', '5', '4', '3', '2', 'GND', 'RST', '0', '1'],
    bottom: ['13', '3V3', 'REF', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', '5V', 'RST', 'GND', 'VIN'],
  },
  'nano-rp2040': {
    top: ['12', '11', '10', '9', '8', '7', '6', '5', '4', '3', '2', 'GND', 'RST', '0', '1'],
    bottom: ['13', '3V3', 'AREF', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', '5V', 'RST', 'GND', 'VIN'],
  },
  'stm32-bluepill': {
    top: ['PB12', 'PB13', 'PB14', 'PB15', 'PA8', 'PA9', 'PA10', 'PA11', 'PA12', 'PA15', 'PB3', 'PB4', 'PB5', 'PB6', 'PB7', 'PB8', 'PB9', '5V'],
    bottom: ['VBAT', 'PC13', 'PC14', 'PC15', 'PA0', 'PA1', 'PA2', 'PA3', 'PA4', 'PA5', 'PA6', 'PA7', 'PB0', 'PB1', 'PB10', 'PB11', '3V3', 'GND'],
  },
  'rpi-pico': {
    top: ['VBUS', 'VSYS', 'GND', '3V3E', '3V3', 'REF', '28', 'GND', '27', '26', 'RUN', '22', 'GND', '21', '20', '19', '18', 'GND', '17', '16'],
    bottom: ['0', '1', 'GND', '2', '3', '4', '5', 'GND', '6', '7', '8', '9', 'GND', '10', '11', '12', '13', 'GND', '14', '15'],
  },
};

const renderMountingHole = (cx: number, cy: number) => (
  <g key={`hole-${cx}-${cy}`}>
    <circle cx={cx} cy={cy} r="4.1" fill="#d4a74a" opacity="0.85" />
    <circle cx={cx} cy={cy} r="2.2" fill="#040406" />
  </g>
);

const truncateLabel = (label: string, max = 10) =>
  label.length > max ? `${label.slice(0, max - 1)}…` : label;

export const BoardModelSvg: React.FC<BoardModelSvgProps> = ({
  board,
  isConnected = false,
  isBusy = false,
  pinBindings = [],
  onSelectPinBinding,
  className,
}) => {
  const statusColor = isBusy ? '#fbbf24' : isConnected ? '#34d399' : '#3f3f46';
  const kind = board.modelKind;
  const pinMap = BOARD_PIN_MAPS[kind];

  const bindingByPinKey = new Map<string, ParsedPinBinding>();
  for (const b of pinBindings) {
    if (!bindingByPinKey.has(b.pinKey.toUpperCase())) {
      bindingByPinKey.set(b.pinKey.toUpperCase(), b);
    }
  }

  // Compute physical pin slots for the active board
  const slots: PhysicalPinSlot[] = [];

  if (kind === 'esp32-devkit' || kind === 'esp32-s3' || kind === 'esp32-c3' || kind === 'nodemcu-32s') {
    const step = 9.5;
    const topSpan = (pinMap.top.length - 1) * step;
    const topStart = 128 - topSpan / 2;
    pinMap.top.forEach((key, i) => slots.push({ key, x: topStart + i * step, y: 22, side: 'top' }));
    pinMap.bottom.forEach((key, i) => slots.push({ key, x: topStart + i * step, y: 110, side: 'bottom' }));
  } else if (kind === 'arduino-uno' || kind === 'arduino-mega') {
    pinMap.top.forEach((key, i) => slots.push({ key, x: 70 + i * 9.5, y: 20.5, side: 'top' }));
    pinMap.bottom.forEach((key, i) => slots.push({ key, x: 80 + i * 9.5, y: 111.5, side: 'bottom' }));
    pinMap.right?.forEach((key, i) => slots.push({ key, x: 229.5, y: 34 + i * 9, side: 'right' }));
  } else if (kind === 'arduino-nano' || kind === 'nano-rp2040' || kind === 'stm32-bluepill') {
    const isBluePill = kind === 'stm32-bluepill';
    const startX = isBluePill ? 44 : 46;
    const step = isBluePill ? 10 : 11.5;
    pinMap.top.forEach((key, i) => slots.push({ key, x: startX + i * step, y: 32, side: 'top' }));
    pinMap.bottom.forEach((key, i) => slots.push({ key, x: startX + i * step, y: 100, side: 'bottom' }));
  } else {
    pinMap.top.forEach((key, i) => slots.push({ key, x: 42 + i * 9.2, y: 29, side: 'top' }));
    pinMap.bottom.forEach((key, i) => slots.push({ key, x: 42 + i * 9.2, y: 103, side: 'bottom' }));
  }

  const matchedSlots = slots
    .map((slot) => {
      const binding = bindingByPinKey.get(slot.key.toUpperCase());
      return binding ? { slot, binding } : null;
    })
    .filter((entry): entry is { slot: PhysicalPinSlot; binding: ParsedPinBinding } => entry !== null);

  const renderInteractivePins = () =>
    slots.map((slot, idx) => {
      const binding = bindingByPinKey.get(slot.key.toUpperCase());
      const color = binding ? ROLE_COLORS[binding.role] : '#d4a74a';
      return (
        <g
          key={`${slot.side}-${slot.key}-${idx}`}
          style={{ cursor: binding && onSelectPinBinding ? 'pointer' : 'default' }}
          onClick={() => {
            if (binding && onSelectPinBinding) onSelectPinBinding(binding);
          }}
        >
          <title>
            {binding
              ? `${binding.symbolName}${binding.functionName ? ` · ${binding.functionName}()` : ''} → ${binding.pinDisplay} (${binding.filePath}:${binding.line})`
              : slot.key}
          </title>
          {binding && (
            <circle
              cx={slot.x}
              cy={slot.y}
              r="5"
              fill={color}
              fillOpacity="0.26"
              stroke={color}
              strokeWidth="1.2"
            />
          )}
          <circle cx={slot.x} cy={slot.y} r={binding ? 2.9 : 2.5} fill={color} />
          <circle cx={slot.x} cy={slot.y} r="1.15" fill="#060608" />
        </g>
      );
    });

  // Render leader lines + pill callouts in top & bottom gutters so labels remain legible
  const renderCallouts = () => {
    let topLane = 0;
    let botLane = 0;

    return matchedSlots.map(({ slot, binding }, idx) => {
      const color = ROLE_COLORS[binding.role];
      const text = truncateLabel(binding.calloutLabel, 10);
      const pillWidth = Math.max(36, text.length * 4.9 + 10);
      const clampedX = Math.min(Math.max(pillWidth / 2 + 4, slot.x), 256 - pillWidth / 2 - 4);

      if (slot.side === 'top') {
        const yPill = topLane % 2 === 0 ? -15 : -3;
        topLane++;
        return (
          <g
            key={`call-${binding.id}-${idx}`}
            style={{ cursor: onSelectPinBinding ? 'pointer' : 'default' }}
            onClick={() => onSelectPinBinding?.(binding)}
          >
            <title>
              {`${binding.symbolName}${binding.functionName ? ` (${binding.functionName})` : ''} on ${binding.pinDisplay}`}
            </title>
            <line
              x1={slot.x}
              y1={slot.y - 4}
              x2={clampedX}
              y2={yPill + 11}
              stroke={color}
              strokeWidth="1"
              strokeOpacity="0.85"
            />
            <rect
              x={clampedX - pillWidth / 2}
              y={yPill}
              width={pillWidth}
              height="12"
              rx="3.5"
              fill="#07080c"
              stroke={color}
              strokeWidth="1"
            />
            <text
              x={clampedX}
              y={yPill + 8.3}
              textAnchor="middle"
              fill={color}
              fontSize="6.4"
              fontFamily="var(--font-code)"
              fontWeight="700"
            >
              {text}
            </text>
          </g>
        );
      }

      if (slot.side === 'bottom') {
        const yPill = botLane % 2 === 0 ? 123 : 136;
        botLane++;
        return (
          <g
            key={`call-${binding.id}-${idx}`}
            style={{ cursor: onSelectPinBinding ? 'pointer' : 'default' }}
            onClick={() => onSelectPinBinding?.(binding)}
          >
            <title>
              {`${binding.symbolName}${binding.functionName ? ` (${binding.functionName})` : ''} on ${binding.pinDisplay}`}
            </title>
            <line
              x1={slot.x}
              y1={slot.y + 4}
              x2={clampedX}
              y2={yPill}
              stroke={color}
              strokeWidth="1"
              strokeOpacity="0.85"
            />
            <rect
              x={clampedX - pillWidth / 2}
              y={yPill}
              width={pillWidth}
              height="12"
              rx="3.5"
              fill="#07080c"
              stroke={color}
              strokeWidth="1"
            />
            <text
              x={clampedX}
              y={yPill + 8.3}
              textAnchor="middle"
              fill={color}
              fontSize="6.4"
              fontFamily="var(--font-code)"
              fontWeight="700"
            >
              {text}
            </text>
          </g>
        );
      }

      return null;
    });
  };

  const renderBoardBody = () => {
    if (kind === 'esp32-devkit' || kind === 'esp32-s3' || kind === 'esp32-c3' || kind === 'nodemcu-32s') {
      const isS3 = kind === 'esp32-s3';
      const isC3 = kind === 'esp32-c3';
      return (
        <>
          <rect
            x="18"
            y="14"
            width="224"
            height="104"
            rx="9"
            fill={board.pcbColor}
            stroke="#2c3340"
            strokeWidth="1.5"
          />
          {renderMountingHole(27, 23)}
          {renderMountingHole(27, 109)}
          {renderMountingHole(233, 23)}
          {renderMountingHole(233, 109)}

          <rect x="20" y="38" width="24" height="56" rx="3" fill="#090b0f" stroke="#232833" strokeWidth="1" />
          <path
            d="M25 84V46h6v30h6V46h5"
            fill="none"
            stroke="#d4a74a"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          <rect
            x="45"
            y="34"
            width={isC3 ? '52' : '64'}
            height="64"
            rx="4"
            fill="#22262e"
            stroke="#525a68"
            strokeWidth="1.3"
          />
          <rect x="49" y="38" width={isC3 ? '44' : '56'} height="56" rx="2.5" fill="#181b21" />
          <text
            x={isC3 ? 71 : 77}
            y="63"
            textAnchor="middle"
            fill="#e4e4e7"
            fontSize="6.7"
            fontFamily="var(--font-code)"
            fontWeight="700"
          >
            {isS3 ? 'ESP32-S3' : isC3 ? 'ESP32-C3' : 'ESP-WROOM'}
          </text>
          <text
            x={isC3 ? 71 : 77}
            y="73"
            textAnchor="middle"
            fill="#9ca3af"
            fontSize="5.5"
            fontFamily="var(--font-code)"
          >
            {isS3 ? 'WROOM-1' : isC3 ? 'MINI-1' : '32'}
          </text>

          <rect x="124" y="38" width="14" height="12" rx="2.5" fill="#2b2f3a" stroke="#525866" strokeWidth="1" />
          <circle cx="131" cy="44" r="3" fill="#e4e4e7" />
          <text x="131" y="57" textAnchor="middle" fill="#71717a" fontSize="5" fontFamily="var(--font-code)">
            RST
          </text>

          <rect x="124" y="80" width="14" height="12" rx="2.5" fill="#2b2f3a" stroke="#525866" strokeWidth="1" />
          <circle cx="131" cy="86" r="3" fill="#e4e4e7" />
          <text x="131" y="77" textAnchor="middle" fill="#71717a" fontSize="5" fontFamily="var(--font-code)">
            BOOT
          </text>

          <rect x="150" y="55" width="22" height="22" rx="2" fill="#090a0d" stroke="#303642" strokeWidth="1" />
          <text x="161" y="68" textAnchor="middle" fill="#9ca3af" fontSize="5" fontFamily="var(--font-code)">
            {isS3 ? 'RGB' : 'UART'}
          </text>

          <rect x="180" y="42" width="18" height="12" rx="1.5" fill="#0b0c10" stroke="#303642" strokeWidth="1" />
          <rect x="183" y="39" width="12" height="3" fill="#a1a1aa" />

          <circle cx="195" cy="86" r="2.6" fill="#34d399" />
          <circle cx="195" cy="76" r="2.6" fill={statusColor} />

          {isS3 ? (
            <>
              <rect x="220" y="40" width="26" height="18" rx="4" fill="#9ca3af" stroke="#525866" strokeWidth="1" />
              <rect x="226" y="44" width="17" height="10" rx="2" fill="#18181b" />
              <rect x="220" y="74" width="26" height="18" rx="4" fill="#9ca3af" stroke="#525866" strokeWidth="1" />
              <rect x="226" y="78" width="17" height="10" rx="2" fill="#18181b" />
            </>
          ) : (
            <>
              <rect x="222" y="54" width="24" height="24" rx="3" fill="#a1a1aa" stroke="#525866" strokeWidth="1" />
              <rect x="228" y="59" width="15" height="14" rx="1.5" fill="#18181b" />
            </>
          )}
        </>
      );
    }

    if (kind === 'arduino-uno' || kind === 'arduino-mega') {
      const isMega = kind === 'arduino-mega';
      return (
        <>
          <path
            d={
              isMega
                ? 'M20 12h192l10 10h20v88h-20l-10 10H20V12Z'
                : 'M24 12h168l10 10h26v88h-26l-10 10H24V12Z'
            }
            fill={board.pcbColor}
            stroke="#196b70"
            strokeWidth="1.5"
          />
          {renderMountingHole(33, 21)}
          {renderMountingHole(33, 111)}
          {renderMountingHole(isMega ? 204 : 184, 21)}

          <rect x="12" y="24" width="32" height="26" rx="2.5" fill="#b8bec8" stroke="#64748b" strokeWidth="1" />
          <rect x="16" y="29" width="20" height="16" rx="1.5" fill="#1e242c" />

          <rect x="14" y="80" width="30" height="24" rx="2.5" fill="#18181b" stroke="#3f3f46" strokeWidth="1" />
          <circle cx="24" cy="92" r="5" fill="#09090b" stroke="#52525b" strokeWidth="1" />

          <rect x="64" y="16" width="116" height="9" rx="1.5" fill="#111216" stroke="#2e3440" strokeWidth="1" />
          <rect x="74" y="107" width="106" height="9" rx="1.5" fill="#111216" stroke="#2e3440" strokeWidth="1" />
          {isMega && <rect x="224" y="28" width="11" height="76" rx="1.5" fill="#111216" stroke="#2e3440" strokeWidth="1" />}

          <rect x="52" y="18" width="10" height="10" rx="2" fill="#cbd5e1" />
          <circle cx="57" cy="23" r="2.6" fill="#f43f5e" />
          <rect x="66" y="54" width="18" height="8" rx="4" fill="#cbd5e1" stroke="#64748b" strokeWidth="0.8" />

          {isMega ? (
            <g>
              <rect x="120" y="42" width="44" height="44" rx="3" fill="#141418" stroke="#52525b" strokeWidth="1.2" />
              <text x="142" y="63" textAnchor="middle" fill="#e4e4e7" fontSize="6.2" fontFamily="var(--font-code)" fontWeight="700">
                ATmega
              </text>
              <text x="142" y="72" textAnchor="middle" fill="#9ca3af" fontSize="6" fontFamily="var(--font-code)">
                2560
              </text>
            </g>
          ) : (
            <g>
              <rect x="92" y="72" width="94" height="22" rx="2" fill="#141418" stroke="#52525b" strokeWidth="1.1" />
              <circle cx="97" cy="83" r="2.4" fill="#27272f" />
              <text x="141" y="85.5" textAnchor="middle" fill="#e4e4e7" fontSize="7" fontFamily="var(--font-code)" fontWeight="700">
                ATMEGA328P
              </text>
            </g>
          )}

          <text x="132" y="45" textAnchor="middle" fill="#e2f8f8" fontSize="8" fontFamily="var(--font-ui)" fontWeight="700">
            {isMega ? 'ARDUINO MEGA' : 'ARDUINO UNO'}
          </text>
          <circle cx="176" cy="56" r="2.6" fill="#34d399" />
          <circle cx="176" cy="64" r="2.6" fill={statusColor} />

          <rect x="192" y="54" width="14" height="20" rx="1.5" fill="#111216" stroke="#2e3440" />
        </>
      );
    }

    if (kind === 'arduino-nano' || kind === 'nano-rp2040' || kind === 'stm32-bluepill') {
      const isBluePill = kind === 'stm32-bluepill';
      const isNanoRp = kind === 'nano-rp2040';
      return (
        <>
          <rect
            x="22"
            y="24"
            width="216"
            height="84"
            rx={isBluePill ? '6' : '5'}
            fill={board.pcbColor}
            stroke={isBluePill ? '#2a5896' : '#1b6d73'}
            strokeWidth="1.5"
          />

          <rect x="14" y="52" width="22" height="28" rx="3" fill="#b4bac4" stroke="#525866" strokeWidth="1" />
          <rect x="16" y="57" width="14" height="18" rx="1.5" fill="#18181b" />

          {isNanoRp ? (
            <>
              <rect x="46" y="46" width="44" height="40" rx="3" fill="#252a34" stroke="#64748b" strokeWidth="1.2" />
              <text x="68" y="68" textAnchor="middle" fill="#e4e4e7" fontSize="6" fontFamily="var(--font-code)" fontWeight="700">
                NINA-W102
              </text>
              <rect x="116" y="48" width="36" height="36" rx="2.5" fill="#141418" stroke="#52525b" strokeWidth="1.2" />
              <text x="134" y="68" textAnchor="middle" fill="#e4e4e7" fontSize="6.5" fontFamily="var(--font-code)" fontWeight="700">
                RP2040
              </text>
            </>
          ) : (
            <g transform="translate(128, 66) rotate(45)">
              <rect x="-20" y="-20" width="40" height="40" rx="3" fill="#141418" stroke="#64748b" strokeWidth="1.2" />
              <text
                x="0"
                y="2"
                textAnchor="middle"
                fill="#e4e4e7"
                fontSize="5.8"
                fontFamily="var(--font-code)"
                fontWeight="700"
                transform="rotate(-45)"
              >
                {isBluePill ? 'STM32F103' : 'ATmega328P'}
              </text>
            </g>
          )}

          {isBluePill && (
            <g>
              <rect x="52" y="48" width="16" height="10" rx="1.5" fill="#eab308" />
              <rect x="52" y="74" width="16" height="10" rx="1.5" fill="#eab308" />
            </g>
          )}

          <rect x="180" y="59" width="13" height="14" rx="2.5" fill="#cbd5e1" />
          <circle cx="186.5" cy="66" r="3" fill="#18181b" />
          <circle cx="212" cy="56" r="2.6" fill="#34d399" />
          <circle cx="212" cy="76" r="2.6" fill={statusColor} />
          <rect x="223" y="52" width="10" height="28" rx="1.5" fill="#111216" stroke="#2e3440" />
        </>
      );
    }

    return (
      <>
        <rect
          x="24"
          y="22"
          width="212"
          height="88"
          rx="6"
          fill={board.pcbColor}
          stroke="#1b6b47"
          strokeWidth="1.5"
        />
        {renderMountingHole(34, 34)}
        {renderMountingHole(34, 98)}
        {renderMountingHole(226, 34)}
        {renderMountingHole(226, 98)}

        <rect x="16" y="52" width="22" height="28" rx="3" fill="#b4bac4" stroke="#525866" strokeWidth="1" />
        <rect x="18" y="57" width="14" height="18" rx="1.5" fill="#18181b" />

        <rect x="58" y="57" width="18" height="18" rx="3" fill="#e4e4e7" stroke="#64748b" strokeWidth="1" />
        <circle cx="67" cy="66" r="4.5" fill="#f8fafc" stroke="#94a3b8" />
        <text x="67" y="84" textAnchor="middle" fill="#a7f3d0" fontSize="4.8" fontFamily="var(--font-code)">
          BOOTSEL
        </text>

        <rect x="114" y="48" width="36" height="36" rx="3" fill="#141418" stroke="#64748b" strokeWidth="1.2" />
        <text x="132" y="65" textAnchor="middle" fill="#f4f4f5" fontSize="6.8" fontFamily="var(--font-code)" fontWeight="700">
          RP2040
        </text>
        <text x="132" y="75" textAnchor="middle" fill="#34d399" fontSize="5" fontFamily="var(--font-code)">
          M0+ DUAL
        </text>

        <rect x="168" y="56" width="20" height="20" rx="2" fill="#0d0e12" stroke="#3f3f46" />
        <circle cx="50" cy="48" r="2.6" fill="#34d399" />
        <circle cx="50" cy="84" r="2.6" fill={statusColor} />
      </>
    );
  };

  const hasCallouts = matchedSlots.length > 0;

  return (
    <svg
      viewBox={hasCallouts ? '0 -18 260 168' : '0 4 260 124'}
      className={className}
      role="img"
      aria-label={board.name}
    >
      {renderBoardBody()}
      {renderInteractivePins()}
      {hasCallouts && renderCallouts()}
    </svg>
  );
};
