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
  { id: 'dark', name: 'Dark Modern', note: 'Deep blue surfaces', swatches: ['#11151b', '#0d1117', '#36a3ff'], tone: 'dark' },
  { id: 'light', name: 'Light Modern', note: 'Bright workspace', swatches: ['#f7f8fa', '#eef1f5', '#0067b8'], tone: 'light' },
  { id: 'darcula', name: 'Darcula', note: 'Classic IDE contrast', swatches: ['#242424', '#313131', '#0c7d9d'], tone: 'dark' },
  { id: 'midnight', name: 'Midnight', note: 'Low-light navy', swatches: ['#0b1020', '#080d19', '#8b9cff'], tone: 'dark' },
  { id: 'nord', name: 'Nord', note: 'Cool blue-gray', swatches: ['#2e3440', '#292e39', '#88c0d0'], tone: 'dark' },
  { id: 'monokai', name: 'Monokai', note: 'High-contrast color', swatches: ['#272822', '#1e1f1c', '#a6e22e'], tone: 'dark' },
  { id: 'abyss', name: 'Abyss', note: 'Deep ocean focus', swatches: ['#0b1220', '#07101b', '#4cc9f0'], tone: 'dark' },
  { id: 'solarized', name: 'Solarized', note: 'Warm, balanced light', swatches: ['#fdf6e3', '#eee8d5', '#268bd2'], tone: 'light' },
  { id: 'forest', name: 'Forest', note: 'Calm green workspace', swatches: ['#17211b', '#101813', '#7bd88f'], tone: 'dark' },
];
