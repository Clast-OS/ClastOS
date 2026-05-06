import type { UserNodeRecord } from '../../features/user-nodes/types'
import { defaultMethod } from './userNodePropertiesModel'
import { sourceLabel, sourceValue, type EndpointStats } from './vshaleStats'
import type { EndpointSource, VshaleConfig, VshaleRowOverride } from './vshaleConfig'

const SOURCES = new Set<EndpointSource>(['p5', 'p95', 'min_value', 'max_value', 'mean', 'median', 'default_10', 'default_150', 'global_p5', 'global_p95', 'manual'])
const PARAMS = new Set(['gr_min', 'gr_max', 'gr_min_source', 'gr_max_source', 'gr_min_manual', 'gr_max_manual'])
export interface UserNodeEndpointConfig { method: string; gr_min_source: EndpointSource; gr_max_source: EndpointSource; gr_min_manual: number | null; gr_max_manual: number | null; endpoint_overrides: Record<string, VshaleRowOverride> }

const source = (value: unknown, fallback: EndpointSource) => typeof value === 'string' && SOURCES.has(value as EndpointSource) ? value as EndpointSource : fallback
const manual = (value: unknown) => typeof value === 'number' ? value : null
const overrides = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, VshaleRowOverride> : {}
const inferred = (value: unknown, fallback: EndpointSource) => typeof value === 'number' ? value === 10 ? 'default_10' : value === 150 ? 'default_150' : 'manual' : fallback

export function hasUserNodeEndpointPreview(node: UserNodeRecord) {
  const ids = new Set(node.params.map((param) => param.id))
  return (ids.has('gr_min_source') && ids.has('gr_max_source')) || (ids.has('gr_min') && ids.has('gr_max'))
}

export function getUserNodeEndpointConfig(node: UserNodeRecord, selectedMethod: string | null, values: Record<string, unknown>): UserNodeEndpointConfig {
  return {
    method: selectedMethod ?? defaultMethod(node) ?? 'linear',
    gr_min_source: source(values.gr_min_source, inferred(values.gr_min, 'p5')),
    gr_max_source: source(values.gr_max_source, inferred(values.gr_max, 'p95')),
    gr_min_manual: manual(values.gr_min_manual ?? values.gr_min),
    gr_max_manual: manual(values.gr_max_manual ?? values.gr_max),
    endpoint_overrides: overrides(values.endpoint_overrides),
  }
}

export function isUserNodeEndpointParam(id: string) {
  return PARAMS.has(id)
}

export function rowOverrideFromUserNodeConfig(config: UserNodeEndpointConfig): VshaleRowOverride {
  return {
    method: config.method,
    gr_min_source: config.gr_min_source,
    gr_max_source: config.gr_max_source,
    gr_min_manual: config.gr_min_source === 'manual' ? config.gr_min_manual : undefined,
    gr_max_manual: config.gr_max_source === 'manual' ? config.gr_max_manual : undefined,
  }
}

export function asVshaleConfig(config: UserNodeEndpointConfig): VshaleConfig {
  return { ...config, zone_clipping: 'endpoints_only' }
}

export function endpointNumericParams(config: UserNodeEndpointConfig, globalStats: EndpointStats | null, values: Record<string, unknown>) {
  return {
    gr_min: sourceValue(config.gr_min_source, globalStats, globalStats, config.gr_min_manual) ?? values.gr_min ?? null,
    gr_max: sourceValue(config.gr_max_source, globalStats, globalStats, config.gr_max_manual) ?? values.gr_max ?? null,
  }
}

export function userNodeOptionLabel(option: string) {
  return SOURCES.has(option as EndpointSource) ? sourceLabel(option as EndpointSource) : option
}
