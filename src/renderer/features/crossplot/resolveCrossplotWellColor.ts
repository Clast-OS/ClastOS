import { CROSSPLOT_STORE_DEFAULTS } from './crossplotStore.defaults';
import type { CrossplotDataset } from './types';

export function resolveCrossplotWellColor(datasets: CrossplotDataset[], wellId: string) {
  const existing = datasets.find((dataset) => dataset.wellId === wellId)?.color;
  if (existing) return existing;
  const usedByWell = new Map(datasets.map((dataset) => [dataset.wellId, dataset.color]));
  const usedColors = new Set([...usedByWell.values()].filter(Boolean));
  const next = CROSSPLOT_STORE_DEFAULTS.wellPalette.find((color) => !usedColors.has(color));
  if (next) return next;
  return CROSSPLOT_STORE_DEFAULTS.wellPalette[usedByWell.size % CROSSPLOT_STORE_DEFAULTS.wellPalette.length];
}
