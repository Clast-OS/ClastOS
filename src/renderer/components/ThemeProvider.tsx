import { useEffect, type ReactNode } from 'react';
import { useThemeStore } from '../stores/themeStore';
import { uiTokensToCssVars } from '../lib/themes/tokens';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useThemeStore((s) => s.theme);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', useThemeStore.getState().activeThemeId);
    const vars = uiTokensToCssVars(theme);
    for (const [name, value] of Object.entries(vars)) {
      root.style.setProperty(name, value);
    }
  }, [theme]);

  return <>{children}</>;
}