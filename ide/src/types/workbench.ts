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

export type ThemeMode = 'dark' | 'light' | 'darcula' | 'midnight' | 'nord' | 'monokai' | 'abyss' | 'solarized' | 'forest';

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
