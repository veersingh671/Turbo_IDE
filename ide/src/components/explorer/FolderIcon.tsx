import React from 'react';

interface FolderIconProps {
  name: string;
  isOpen?: boolean;
  size?: number;
}

interface FolderTheme {
  color: string;
  accent?: string;
  label: string;
}

const FOLDER_THEMES: Record<string, FolderTheme> = {
  src: { color: '#4EC9B0', accent: '#A7F3D0', label: 'Source code' },
  source: { color: '#4EC9B0', accent: '#A7F3D0', label: 'Source code' },
  include: { color: '#569CD6', accent: '#BAE6FD', label: 'Header files' },
  inc: { color: '#569CD6', accent: '#BAE6FD', label: 'Header files' },
  lib: { color: '#C586C0', accent: '#F5D0FE', label: 'Libraries' },
  libs: { color: '#C586C0', accent: '#F5D0FE', label: 'Libraries' },
  libraries: { color: '#C586C0', accent: '#F5D0FE', label: 'Libraries' },
  ide: { color: '#4F9CF9', accent: '#FFC66D', label: 'CircuitForge IDE' },
  electron: { color: '#47848F', accent: '#9FEAF9', label: 'Electron Main Process' },
  public: { color: '#4FC1FF', accent: '#E0F2FE', label: 'Public Assets' },
  assets: { color: '#4FC1FF', accent: '#E0F2FE', label: 'Assets' },
  data: { color: '#4FC1FF', accent: '#E0F2FE', label: 'Data' },
  scripts: { color: '#DCDCAA', accent: '#FEF08A', label: 'Scripts' },
  bin: { color: '#F48771', accent: '#FED7AA', label: 'Binaries' },
  build: { color: '#F48771', accent: '#FED7AA', label: 'Build output' },
  dist: { color: '#F48771', accent: '#FED7AA', label: 'Distribution build' },
  release: { color: '#F48771', accent: '#FED7AA', label: 'Release packages' },
  '.pio': { color: '#FF7F00', accent: '#FED7AA', label: 'PlatformIO build cache' },
  '.git': { color: '#F14E32', accent: '#FCA5A5', label: 'Git repository data' },
  '.github': { color: '#8B949E', accent: '#E6EDF3', label: 'GitHub workflows' },
  '.vscode': { color: '#007ACC', accent: '#93C5FD', label: 'VS Code settings' },
  '.backup_arduino': { color: '#CCA700', accent: '#FEF08A', label: 'Arduino sketch backups' },
  '.backup_firmware': { color: '#CCA700', accent: '#FEF08A', label: 'Firmware backups' },
  docs: { color: '#D7BA7D', accent: '#FEF3C7', label: 'Documentation' },
  documentation: { color: '#D7BA7D', accent: '#FEF3C7', label: 'Documentation' },
  examples: { color: '#D7BA7D', accent: '#FEF3C7', label: 'Examples' },
  extras: { color: '#9CA3AF', accent: '#E5E7EB', label: 'Extras' },
  sketches: { color: '#00BFA5', accent: '#99F6E4', label: 'Arduino Sketches' },
  'iot box firmware': { color: '#00BFA5', accent: '#99F6E4', label: 'IoT Box Firmware' },
  pcm5102a_wifi_audio_test: { color: '#00BFA5', accent: '#99F6E4', label: 'Audio Firmware Sketch' },
  node_modules: { color: '#8C96A4', accent: '#CBD5E1', label: 'Node dependencies' },
  components: { color: '#61AFEF', accent: '#BFDBFE', label: 'UI Components' },
  stores: { color: '#A78BFA', accent: '#DDD6FE', label: 'State stores' },
  services: { color: '#38BDF8', accent: '#BAE6FD', label: 'Services' },
  styles: { color: '#F472B6', accent: '#FBCFE8', label: 'Stylesheets' },
  themes: { color: '#F472B6', accent: '#FBCFE8', label: 'Themes' },
  types: { color: '#3178C6', accent: '#BFDBFE', label: 'TypeScript types' },
  utils: { color: '#E5C07B', accent: '#FEF3C7', label: 'Utilities' },
  hooks: { color: '#2DD4BF', accent: '#CCFBF1', label: 'React hooks' },
  test: { color: '#F7C948', accent: '#FEF08A', label: 'Tests' },
  tests: { color: '#F7C948', accent: '#FEF08A', label: 'Tests' },
  config: { color: '#DCDCAA', accent: '#FEF08A', label: 'Configuration' },
};

const DEFAULT_FOLDER_THEME: FolderTheme = {
  color: '#DCB67A',
  label: 'Folder',
};

/**
 * VS Code-inspired folder SVG icon with distinct open/closed geometry and
 * semantic color coding across firmware, IDE, and workspace directories.
 */
export const FolderIcon: React.FC<FolderIconProps> = ({ name, isOpen = false, size = 16 }) => {
  const normalized = name.toLowerCase();
  const theme = FOLDER_THEMES[normalized] || DEFAULT_FOLDER_THEME;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={theme.label}
      style={{ flexShrink: 0, display: 'block' }}
    >
      <title>{theme.label}</title>
      {isOpen ? (
        <>
          <path
            d="M1.5 3.2C1.5 2.54 2.04 2 2.7 2H6.1L7.3 3.3H13.3C13.96 3.3 14.5 3.84 14.5 4.5V6H3.2L1.5 12.2V3.2Z"
            fill={theme.color}
            fillOpacity="0.82"
          />
          <path
            d="M2.9 6.2H14.6C15.05 6.2 15.38 6.62 15.27 7.06L13.85 12.8C13.71 13.36 13.21 13.75 12.63 13.75H2.2C1.64 13.75 1.25 13.21 1.4 12.67L2.9 6.2Z"
            fill={theme.color}
          />
        </>
      ) : (
        <path
          d="M1.5 3.2C1.5 2.54 2.04 2 2.7 2H6.15L7.35 3.3H13.3C13.96 3.3 14.5 3.84 14.5 4.5V12.5C14.5 13.16 13.96 13.7 13.3 13.7H2.7C2.04 13.7 1.5 13.16 1.5 12.5V3.2Z"
          fill={theme.color}
        />
      )}
      {theme.accent && (
        <circle
          cx="12.2"
          cy="11.2"
          r="2.2"
          fill={theme.accent}
          stroke="var(--bg-sidebar, #0d1117)"
          strokeWidth="0.9"
        />
      )}
    </svg>
  );
};
