export type ActivityView =
  | 'explorer'
  | 'search'
  | 'git'
  | 'rtos'
  | 'boards'
  | 'libraries'
  | 'extensions'
  | 'debug'
  | 'devices'
  | 'accounts'
  | 'settings';

export type BottomPanelTab =
  | 'problems'
  | 'output'
  | 'terminal'
  | 'serial'
  | 'plotter'
  | 'build'
  | 'debug';

export type ThemeMode =
  | 'dark'
  | 'light'
  | 'darcula'
  | 'midnight'
  | 'nord'
  | 'monokai'
  | 'abyss'
  | 'solarized'
  | 'forest'
  | 'dracula'
  | 'tokyo-night'
  | 'catppuccin'
  | 'gruvbox'
  | 'signal-bloom'
  | 'github-light'
  | 'catppuccin-latte';

export type UiFontId =
  | 'segoe-variable'
  | 'inter-system'
  | 'bahnschrift'
  | 'calibri-humanist'
  | 'verdana-wide'
  | 'georgia-serif';

export type CodeFontId =
  | 'cascadia-code'
  | 'jetbrains-mono'
  | 'fira-code'
  | 'consolas'
  | 'source-code-pro'
  | 'lucida-console'
  | 'courier-new';

export interface CommandItem {
  id: string;
  title: string;
  category: string;
  shortcut?: string;
  action: () => void;
}

export type NotificationType = 'info' | 'success' | 'warning' | 'error' | 'progress';

export interface ToastNotification {
  id: string;
  type: NotificationType;
  message: string;
  detail?: string;
  timestamp: number;
  duration?: number;
  action?: {
    label: string;
    onClick: () => void;
  };
}
