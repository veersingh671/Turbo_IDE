import { useEffect } from 'react';
import { useSettingsStore } from '../stores/settingsStore';

export const useTheme = () => {
  const theme = useSettingsStore((state) => state.theme);
  const uiFontSize = useSettingsStore((state) => state.uiFontSize);
  const uiZoomLevel = useSettingsStore((state) => state.uiZoomLevel);
  const setTheme = useSettingsStore((state) => state.setTheme);

  useEffect(() => {
    document.body.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.setProperty('--ui-font-size', `${uiFontSize}px`);
    document.documentElement.style.setProperty('--ui-scale', String(uiFontSize / 14));
    (document.documentElement.style as any).zoom = String(uiZoomLevel);
  }, [theme, uiFontSize, uiZoomLevel]);

  const toggleTheme = () => {
    setTheme(theme === 'dark' ? 'darcula' : theme === 'darcula' ? 'light' : 'dark');
  };

  return { theme, setTheme, toggleTheme, isDark: theme === 'dark' };
};
