const modules = import.meta.glob('./*.ts', { eager: true });
const registry = new Map<string, { color: string; degree?: number; family: 'classical' | 'ml'; id: string; label: string; trendlineType?: string; hyperparameters?: Record<string, number>; confidenceInterval?: number; saveAsWorkflowNode?: boolean }>();

for (const path in modules) {
  const mod = modules[path] as { trendline?: { color: string; degree?: number; family: 'classical' | 'ml'; id: string; label: string; trendlineType?: string; hyperparameters?: Record<string, number>; confidenceInterval?: number; saveAsWorkflowNode?: boolean } };
  if (mod.trendline) registry.set(mod.trendline.id, mod.trendline);
}

export const getAll = () => Array.from(registry.values());
export const getByFamily = (family: 'classical' | 'ml') => getAll().filter((item) => item.family === family);
export const getById = (id: string) => registry.get(id);
