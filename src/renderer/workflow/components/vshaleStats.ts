import type { EndpointSource } from './vshaleConfig'

export interface EndpointStats { p5: number; p95: number; min_value: number; max_value: number; mean: number; median: number }
const at = (values: number[], ratio: number) => values[Math.max(0, Math.min(values.length - 1, Math.round((values.length - 1) * ratio)))]
const round = (value: number) => Math.round(value * 10) / 10
export function computeEndpointStats(values: number[]) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b)
  if (!sorted.length) return null
  const mid = Math.floor(sorted.length / 2)
  return {
    p5: round(at(sorted, 0.05)), p95: round(at(sorted, 0.95)),
    min_value: round(sorted[0]), max_value: round(sorted[sorted.length - 1]),
    mean: round(sorted.reduce((sum, value) => sum + value, 0) / sorted.length),
    median: round(sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2),
  } satisfies EndpointStats
}
export function sourceLabel(source: EndpointSource) {
  return { p5: 'P5', p95: 'P95', min_value: 'Min value', max_value: 'Max value', mean: 'Mean', median: 'Median', default_10: 'Default 10', default_150: 'Default 150', global_p5: 'Global P5', global_p95: 'Global P95', manual: 'Manual' }[source]
}
export function sourceValue(source: EndpointSource, stats: EndpointStats | null, globalStats: EndpointStats | null, manual: number | null) {
  if (source === 'manual') return manual
  if (source === 'default_10') return 10
  if (source === 'default_150') return 150
  if (source === 'global_p5') return globalStats?.p5 ?? null
  if (source === 'global_p95') return globalStats?.p95 ?? null
  return stats?.[source as keyof EndpointStats] ?? null
}
