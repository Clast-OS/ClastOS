import { create } from 'zustand';
import { getThemeById, getDefaultThemeId } from '../lib/themes';
import type { ClastosTheme } from '../lib/themes/tokens';

interface ThemeState {
  activeThemeId: string;
  theme: ClastosTheme;
  setTheme: (id: string) => void;
}

export const useThemeStore = create<ThemeState>((set) => {
  const initialId = getDefaultThemeId();
  return {
    activeThemeId: initialId,
    theme: getThemeById(initialId).theme,
    setTheme: (id: string) => {
      const def = getThemeById(id);
      set({ activeThemeId: def.id, theme: def.theme });
    },
  };
});