import type { ScopeQuery } from './scopeQueryTypes'

export type EndpointSource = 'p5' | 'p95' | 'min_value' | 'max_value' | 'mean' | 'median' | 'default_10' | 'default_150' | 'global_p5' | 'global_p95' | 'manual'
export interface VshaleRowOverride { [key: string]: string | number | null | undefined; method?: string; gr_min_source?: EndpointSource; gr_max_source?: EndpointSource; gr_min_manual?: number | null; gr_max_manual?: number | null }
export interface VshaleConfig { method: string; gr_min_source: EndpointSource; gr_max_source: EndpointSource; gr_min_manual: number | null; gr_max_manual: number | null; zone_clipping: string; endpoint_overrides?: Record<string, VshaleRowOverride> }
export interface VshalePreviewRow { key: string; wellId: string; wellName: string; zoneName: string; topMd: number | null; baseMd: number | null; grCurveId: string; grCurveName: string }
export const METHOD_OPTIONS = [['linear', 'Linear'], ['larionov_old', 'Larionov (older rocks)'], ['larionov_young', 'Larionov (younger rocks)'], ['clavier', 'Clavier'], ['steiber', 'Stieber']] as const
export const GR_MIN_OPTIONS = [['p5', 'P5'], ['min_value', 'Min value'], ['mean', 'Mean'], ['median', 'Median'], ['default_10', 'Default 10'], ['global_p5', 'Global P5'], ['manual', 'Manual']] as const
export const GR_MAX_OPTIONS = [['p95', 'P95'], ['max_value', 'Max value'], ['mean', 'Mean'], ['median', 'Median'], ['default_150', 'Default 150'], ['global_p95', 'Global P95'], ['manual', 'Manual']] as const
export const isScopeQuery = (value: unknown): value is ScopeQuery => Boolean(value) && typeof value === 'object'
export const methodLabel = (value: string) => ({
  linear: 'Linear',
  larionov_old: 'Larionov (older rocks)',
  larionov_young: 'Larionov (younger rocks)',
  clavier: 'Clavier',
  steiber: 'Stieber',
}[value] ?? value)
export function getVshaleConfig(config: Record<string, unknown>): VshaleConfig {
  return {
    method: typeof config.method === 'string' ? config.method : 'linear',
    gr_min_source: typeof config.gr_min_source === 'string' ? config.gr_min_source as EndpointSource : 'p5',
    gr_max_source: typeof config.gr_max_source === 'string' ? config.gr_max_source as EndpointSource : 'p95',
    gr_min_manual: typeof config.gr_min_manual === 'number' ? config.gr_min_manual : typeof config.gr_min === 'number' ? config.gr_min : null,
    gr_max_manual: typeof config.gr_max_manual === 'number' ? config.gr_max_manual : typeof config.gr_max === 'number' ? config.gr_max : null,
    zone_clipping: typeof config.zone_clipping === 'string' ? config.zone_clipping : 'endpoints_only',
    endpoint_overrides: typeof config.endpoint_overrides === 'object' && config.endpoint_overrides ? config.endpoint_overrides as Record<string, VshaleRowOverride> : {},
  }
}
export function numericFieldPatch(source: EndpointSource, manual: number | null, key: 'min' | 'max') {
  const fixed = key === 'min' ? (source === 'default_10' ? 10 : source === 'manual' ? manual : null) : (source === 'default_150' ? 150 : source === 'manual' ? manual : null)
  return key === 'min' ? { gr_min: fixed } : { gr_max: fixed }
}
export function mergeRowOverride(config: { endpoint_overrides?: Record<string, VshaleRowOverride> }, rowKey: string, patch: VshaleRowOverride) {
  const current = { ...(config.endpoint_overrides?.[rowKey] ?? {}), ...patch }
  Object.keys(current).forEach((key) => current[key as keyof VshaleRowOverride] === undefined && delete current[key as keyof VshaleRowOverride])
  const next = { ...(config.endpoint_overrides ?? {}) }
  if (Object.keys(current).length) next[rowKey] = current
  else delete next[rowKey]
  return next
}
export function rowOverrideFromConfig(config: VshaleConfig): VshaleRowOverride {
  return {
    method: config.method,
    gr_min_source: config.gr_min_source,
    gr_max_source: config.gr_max_source,
    gr_min_manual: config.gr_min_source === 'manual' ? config.gr_min_manual : undefined,
    gr_max_manual: config.gr_max_source === 'manual' ? config.gr_max_manual : undefined,
  }
}
export function applyOverrideToRows(config: { endpoint_overrides?: Record<string, VshaleRowOverride> }, rowKeys: string[], patch: VshaleRowOverride) {
  return rowKeys.reduce<Record<string, VshaleRowOverride>>((overrides, rowKey) => mergeRowOverride({ ...config, endpoint_overrides: overrides }, rowKey, patch), config.endpoint_overrides ?? {})
}
export function clearOverridesForRows(config: { endpoint_overrides?: Record<string, VshaleRowOverride> }, rowKeys: string[]) {
  const next = { ...(config.endpoint_overrides ?? {}) }
  rowKeys.forEach((rowKey) => delete next[rowKey])
  return next
}
export function rowConfig(config: VshaleConfig, rowKey: string): VshaleConfig {
  const override = config.endpoint_overrides?.[rowKey]
  return override ? { ...config, ...override } : config
}
