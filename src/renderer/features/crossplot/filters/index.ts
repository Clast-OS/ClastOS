const modules = import.meta.glob('./*.ts', { eager: true });
const registry = new Map<string, { buttonLabel: string; id: string; label: string; menu: boolean }>();

for (const path in modules) {
  const mod = modules[path] as { filter?: { buttonLabel: string; id: string; label: string; menu: boolean } };
  if (mod.filter) registry.set(mod.filter.id, mod.filter);
}

export const getAll = () => Array.from(registry.values());
