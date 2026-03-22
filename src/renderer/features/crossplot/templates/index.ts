const modules = import.meta.glob('./*.ts', { eager: true });
const registry = new Map<string, { id: string; name: string; xQuantityType: string; yQuantityType: string; referenceLines: { color: string; name: string; points: { x: number; y: number }[] }[] }>();

for (const path in modules) {
  const mod = modules[path] as { template?: { id: string; name: string; xQuantityType: string; yQuantityType: string; referenceLines: { color: string; name: string; points: { x: number; y: number }[] }[] } };
  if (mod.template) registry.set(mod.template.id, mod.template);
}

export const getAll = () => Array.from(registry.values());
export const getForAxes = (xQuantityType: string, yQuantityType: string) => getAll().find((item) => item.xQuantityType === xQuantityType && item.yQuantityType === yQuantityType);
