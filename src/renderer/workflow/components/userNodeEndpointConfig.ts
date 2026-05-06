import type { UserNodeRecord } from '../../features/user-nodes/types'
import { defaultMethod } from './userNodePropertiesModel'
import { sourceLabel, sourceValue, type EndpointStats } from './vshaleStats'
import { GR_MAX_OPTIONS, GR_MIN_OPTIONS, type EndpointSource, type VshaleConfig, type VshaleRowOverride } from './vshaleConfig'

const SOURCES = new Set<EndpointSource>(['p5', 'p95', 'min_value', 'max_value', 'mean', 'median', 'default_10', 'default_150', 'global_p5', 'global_p95', 'manual'])
const GENERIC = [['p5', 'P5'], ['p95', 'P95'], ['min_value', 'Min value'], ['max_value', 'Max value'], ['mean', 'Mean'], ['median', 'Median'], ['global_p5', 'Global P5'], ['global_p95', 'Global P95'], ['manual', 'Manual']] as const
export interface UserNodeEndpointField { id: string; label: string; inputId: string | null; sourceId: string; manualId: string; fallback: EndpointSource; defaultValue: number | null; options: ReadonlyArray<readonly [EndpointSource, string]> }
export interface UserNodeEndpointDescriptor { min: UserNodeEndpointField; max: UserNodeEndpointField; hiddenIds: Set<string> }
export interface UserNodeEndpointConfig { method: string; min: UserNodeEndpointField & { source: EndpointSource; manual: number | null }; max: UserNodeEndpointField & { source: EndpointSource; manual: number | null }; endpoint_overrides: Record<string, VshaleRowOverride> }

const source = (value: unknown, fallback: EndpointSource) => typeof value === 'string' && SOURCES.has(value as EndpointSource) ? value as EndpointSource : fallback
const manual = (value: unknown) => typeof value === 'number' ? value : null
const overrides = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, VshaleRowOverride> : {}
const inferred = (value: unknown, fallback: EndpointSource, legacy: boolean) => typeof value === 'number' ? (legacy && value === 10 ? 'default_10' : legacy && value === 150 ? 'default_150' : 'manual') : fallback
const role = (text: string) => /\b(min|clean|low)\b/.test(text) || /_min\b/.test(text) ? 'min' : /\b(max|shale|high)\b/.test(text) || /_max\b/.test(text) ? 'max' : null
const numberOrNull = (value: unknown) => typeof value === 'number' ? value : null
const inputId = (value: string | null | undefined) => value?.trim().startsWith('input:') ? value.trim().slice(6) : null
const field = (id: string, label: string, scope: string | null | undefined, fallback: EndpointSource, defaultValue: unknown, options: ReadonlyArray<readonly [EndpointSource, string]>) => ({ id, label, inputId: inputId(scope), sourceId: `${id}_source`, manualId: `${id}_manual`, fallback, defaultValue: numberOrNull(defaultValue), options })
const state = (item: UserNodeEndpointField, values: Record<string, unknown>, legacy: boolean) => { const value = values[item.id] ?? item.defaultValue; return { ...item, source: source(values[item.sourceId], inferred(value, item.fallback, legacy)), manual: manual(values[item.manualId] ?? value) } }

export function getUserNodeEndpointDescriptor(node: UserNodeRecord): UserNodeEndpointDescriptor | null {
  const params = new Map(node.params.map((param) => [param.id, param]))
  if (params.has('gr_min') && params.has('gr_max')) return { min: field('gr_min', 'GR MIN (CLEAN)', params.get('gr_min')?.scope, 'p5', params.get('gr_min')?.default, GR_MIN_OPTIONS), max: field('gr_max', 'GR MAX (SHALE)', params.get('gr_max')?.scope, 'p95', params.get('gr_max')?.default, GR_MAX_OPTIONS), hiddenIds: new Set(['gr_min', 'gr_max', 'gr_min_source', 'gr_max_source', 'gr_min_manual', 'gr_max_manual']) }
  const match = (kind: 'min' | 'max') => node.params.find((param) => param.type === 'number' && role(`${param.id} ${param.label}`.toLowerCase()) === kind)
  const min = match('min'); const max = match('max')
  return min && max ? { min: field(min.id, min.label || min.id, min.scope, 'p5', min.default, GENERIC), max: field(max.id, max.label || max.id, max.scope, 'p95', max.default, GENERIC), hiddenIds: new Set([min.id, max.id, `${min.id}_source`, `${max.id}_source`, `${min.id}_manual`, `${max.id}_manual`]) } : null
}

export function getUserNodeEndpointConfig(node: UserNodeRecord, selectedMethod: string | null, values: Record<string, unknown>, descriptor = getUserNodeEndpointDescriptor(node)): UserNodeEndpointConfig {
  if (!descriptor) throw new Error('Endpoint descriptor is required.')
  const legacy = descriptor.min.id === 'gr_min' && descriptor.max.id === 'gr_max'
  return {
    method: selectedMethod ?? defaultMethod(node) ?? 'linear',
    min: state(descriptor.min, values, legacy),
    max: state(descriptor.max, values, legacy),
    endpoint_overrides: overrides(values.endpoint_overrides),
  }
}

export function rowOverrideFromUserNodeConfig(config: UserNodeEndpointConfig): VshaleRowOverride {
  return { method: config.method, [config.min.sourceId]: config.min.source, [config.max.sourceId]: config.max.source, [config.min.manualId]: config.min.source === 'manual' ? config.min.manual : undefined, [config.max.manualId]: config.max.source === 'manual' ? config.max.manual : undefined }
}

export function asVshaleConfig(config: UserNodeEndpointConfig): VshaleConfig {
  return { method: config.method, gr_min_source: config.min.source, gr_max_source: config.max.source, gr_min_manual: config.min.manual, gr_max_manual: config.max.manual, zone_clipping: 'endpoints_only', endpoint_overrides: config.endpoint_overrides }
}

export function endpointNumericParams(config: UserNodeEndpointConfig, globalStats: EndpointStats | null, values: Record<string, unknown>) {
  return { [config.min.id]: sourceValue(config.min.source, globalStats, globalStats, config.min.manual) ?? values[config.min.id] ?? null, [config.max.id]: sourceValue(config.max.source, globalStats, globalStats, config.max.manual) ?? values[config.max.id] ?? null }
}

export function userNodeOptionLabel(option: string) {
  return SOURCES.has(option as EndpointSource) ? sourceLabel(option as EndpointSource) : option
}
