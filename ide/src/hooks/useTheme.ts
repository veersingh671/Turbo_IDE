import { useEffect } from 'react';
import { useSettingsStore } from '../stores/settingsStore';
import { THEME_DEFINITIONS } from '../themes/themeRegistry';
import { getCodeFontDefinition, getUiFontDefinition } from '../themes/fontRegistry';

export const useTheme = () => {
  const theme = useSettingsStore((state) => state.theme);
  const uiFontFamily = useSettingsStore((state) => state.uiFontFamily);
  const codeFontFamily = useSettingsStore((state) => state.codeFontFamily);
  const uiFontSize = useSettingsStore((state) => state.uiFontSize);
  const uiZoomLevel = useSettingsStore((state) => state.uiZoomLevel);
  const setTheme = useSettingsStore((state) => state.setTheme);

  useEffect(() => {
    const uiFont = getUiFontDefinition(uiFontFamily);
    const codeFont = getCodeFontDefinition(codeFontFamily);
    document.body.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.setProperty('--ui-font-size', `${uiFontSize}px`);
    document.documentElement.style.setProperty('--ui-scale', String(uiFontSize / 14));
    document.documentElement.style.setProperty('--font-ui', uiFont.stack);
    document.documentElement.style.setProperty('--font-display', uiFont.displayStack);
    document.documentElement.style.setProperty('--font-code', codeFont.stack);
    (document.documentElement.style as any).zoom = String(uiZoomLevel);
  }, [theme, uiFontFamily, codeFontFamily, uiFontSize, uiZoomLevel]);

  const toggleTheme = () => {
    const idx = THEME_DEFINITIONS.findIndex((t) => t.id === theme);
    const next = THEME_DEFINITIONS[(idx + 1) % THEME_DEFINITIONS.length];
    setTheme(next.id);
  };

  return { theme, setTheme, toggleTheme, isDark: theme === 'dark' };
};
