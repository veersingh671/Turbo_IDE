import { ThemeMode } from '../types/workbench';

export interface ThemeDefinition {
  id: ThemeMode;
  name: string;
  note: string;
  swatches: [string, string, string];
  tone: 'light' | 'dark';
}

/** Single source of truth for the themes exposed in Preferences. */
export const THEME_DEFINITIONS: ThemeDefinition[] = [
  { id: 'dark', name: 'Void Amethyst', note: 'Ultra-dark OLED, amethyst & gold', swatches: ['#030305', '#000000', '#a78bfa'], tone: 'dark' },
  { id: 'light', name: 'Coastal Light', note: 'Airy high-clarity studio', swatches: ['#f8fafc', '#eef3f9', '#0891b2'], tone: 'light' },
  { id: 'forest', name: 'Forest', note: 'Calm emerald workspace', swatches: ['#17211b', '#101813', '#7bd88f'], tone: 'dark' },
  { id: 'monokai', name: 'Monokai', note: 'Vibrant syntax contrast', swatches: ['#272822', '#1e1f1c', '#a6e22e'], tone: 'dark' },
  { id: 'darcula', name: 'Darcula', note: 'Classic IDE contrast', swatches: ['#242424', '#313131', '#0c7d9d'], tone: 'dark' },
  { id: 'solarized', name: 'Solarized', note: 'Warm, balanced paper', swatches: ['#fdf6e3', '#eee8d5', '#268bd2'], tone: 'light' },
  { id: 'nord', name: 'Nord', note: 'Cool arctic blue-gray', swatches: ['#2e3440', '#292e39', '#88c0d0'], tone: 'dark' },
  { id: 'midnight', name: 'Midnight', note: 'Low-light indigo', swatches: ['#0b1020', '#080d19', '#8b9cff'], tone: 'dark' },
  { id: 'abyss', name: 'Abyss Ocean', note: 'Deep ocean focus', swatches: ['#0b1220', '#07101b', '#4cc9f0'], tone: 'dark' },
];
