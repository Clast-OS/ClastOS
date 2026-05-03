import type { ClastosTheme } from './tokens';

interface ThemeDef {
  id: string;
  name: string;
  description: string;
  theme: ClastosTheme;
}

const modules = import.meta.glob<{ id?: string; name?: string; description?: string; theme?: ClastosTheme }>('./*.ts', { eager: true });

const registry = new Map<string, ThemeDef>();

for (const path in modules) {
  const mod = modules[path];
  if (mod.id && mod.theme) {
    registry.set(mod.id, {
      id: mod.id,
      name: mod.name ?? mod.id,
      description: mod.description ?? '',
      theme: mod.theme,
    });
  }
}

export const getAllThemes = () => Array.from(registry.values());
export const getThemeById = (id: string) => registry.get(id) ?? registry.get('dark')!;
export const getDefaultThemeId = () => 'dark';