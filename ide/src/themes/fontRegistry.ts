import { CodeFontId, UiFontId } from '../types/workbench';

export interface UiFontDefinition {
  id: UiFontId;
  name: string;
  note: string;
  sample: string;
  stack: string;
  displayStack: string;
}

export interface CodeFontDefinition {
  id: CodeFontId;
  name: string;
  note: string;
  sample: string;
  stack: string;
  ligatures: boolean;
}

export const UI_FONT_DEFINITIONS: UiFontDefinition[] = [
  {
    id: 'segoe-variable',
    name: 'Segoe UI Variable',
    note: 'Crisp modern Windows UI',
    sample: 'Turbo IDE · ESP32',
    stack: "'Segoe UI Variable Text', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif",
    displayStack: "'Segoe UI Variable Display', 'Bahnschrift', 'Segoe UI', sans-serif",
  },
  {
    id: 'inter-system',
    name: 'Inter / Aptos',
    note: 'Geometric clean studio',
    sample: 'Build · Flash · Observe',
    stack: "'Inter', 'Aptos', 'Segoe UI', system-ui, sans-serif",
    displayStack: "'Inter', 'Aptos Display', 'Segoe UI', sans-serif",
  },
  {
    id: 'bahnschrift',
    name: 'Bahnschrift',
    note: 'Condensed hardware precision',
    sample: 'GPIO 18 · 115200 bps',
    stack: "'Bahnschrift', 'DIN Alternate', 'Segoe UI', sans-serif",
    displayStack: "'Bahnschrift', 'Segoe UI Variable Display', sans-serif",
  },
  {
    id: 'calibri-humanist',
    name: 'Calibri / Humanist',
    note: 'Soft readable proportions',
    sample: 'FreeRTOS Dual-Core',
    stack: "'Calibri', 'Candara', 'Segoe UI', sans-serif",
    displayStack: "'Calibri', 'Segoe UI', sans-serif",
  },
  {
    id: 'verdana-wide',
    name: 'Verdana',
    note: 'Wide-tracked high clarity',
    sample: 'Serial Telemetry',
    stack: "'Verdana', 'Geneva', 'Tahoma', sans-serif",
    displayStack: "'Verdana', 'Segoe UI', sans-serif",
  },
  {
    id: 'georgia-serif',
    name: 'Georgia Serif',
    note: 'Classic editorial contrast',
    sample: 'Firmware Docs',
    stack: "'Georgia', 'Cambria', 'Times New Roman', serif",
    displayStack: "'Georgia', 'Cambria', serif",
  },
];

export const CODE_FONT_DEFINITIONS: CodeFontDefinition[] = [
  {
    id: 'cascadia-code',
    name: 'Cascadia Code',
    note: 'Ligature-ready terminal & code',
    sample: 'if (val >= 0xFF) => ok();',
    stack: "'Cascadia Code', 'Cascadia Mono', Consolas, 'Courier New', monospace",
    ligatures: true,
  },
  {
    id: 'jetbrains-mono',
    name: 'JetBrains Mono',
    note: 'Tall x-height with ligatures',
    sample: 'pinMode(LED_PIN, OUTPUT);',
    stack: "'JetBrains Mono', 'Cascadia Code', Consolas, monospace",
    ligatures: true,
  },
  {
    id: 'fira-code',
    name: 'Fira Code',
    note: 'Expressive coding ligatures',
    sample: 'xTaskCreatePinnedToCore();',
    stack: "'Fira Code', 'Cascadia Code', Consolas, monospace",
    ligatures: true,
  },
  {
    id: 'consolas',
    name: 'Consolas',
    note: 'Sharp ClearType classic',
    sample: 'Serial.begin(115200);',
    stack: "'Consolas', 'Cascadia Mono', 'Courier New', monospace",
    ligatures: false,
  },
  {
    id: 'source-code-pro',
    name: 'Source Code Pro',
    note: 'Clean technical monospace',
    sample: 'uint32_t baud = 921600;',
    stack: "'Source Code Pro', 'IBM Plex Mono', Consolas, monospace",
    ligatures: false,
  },
  {
    id: 'lucida-console',
    name: 'Lucida Console',
    note: 'Compact classic terminal',
    sample: 'while (WiFi.status()) {}',
    stack: "'Lucida Console', 'DejaVu Sans Mono', Monaco, monospace",
    ligatures: false,
  },
  {
    id: 'courier-new',
    name: 'Courier New',
    note: 'Traditional slab monospace',
    sample: '#include <Arduino.h>',
    stack: "'Courier New', Courier, monospace",
    ligatures: false,
  },
];

export function getUiFontDefinition(fontId: string): UiFontDefinition {
  return UI_FONT_DEFINITIONS.find((f) => f.id === fontId) || UI_FONT_DEFINITIONS[0];
}

export function getCodeFontDefinition(fontId: string): CodeFontDefinition {
  return CODE_FONT_DEFINITIONS.find((f) => f.id === fontId) || CODE_FONT_DEFINITIONS[0];
}
