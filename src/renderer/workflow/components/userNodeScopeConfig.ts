import type { UserNodeParam } from '../../features/user-nodes/types'
import type { EndpointStats } from './vshaleStats'
import { sourceValue } from './vshaleStats'
import type { EndpointSource, VshaleRowOverride } from './vshaleConfig'

export type UserNodePreviewSource = EndpointSource | 'default'
export interface UserNodeScopeField {
  param: UserNodeParam
  sourceId: string
  manualId: string
  source: UserNodePreviewSource
  manual: number | null
  defaultValue: number | null
  options: ReadonlyArray<readonly [UserNodePreviewSource, string]>
}
export interface UserNodeScopeConfig {
  method: string | null
  fields: UserNodeScopeField[]
  endpoint_overrides: Record<string, VshaleRowOverride>
}

const SOURCES = new Set<UserNodePreviewSource>(['default', 'p5', 'p95', 'min_value', 'max_value', 'mean', 'median', 'default_10', 'default_150', 'global_p5', 'global_p95', 'manual'])
const numberOrNull = (value: unknown) => typeof value === 'number' ? value : null
const overrides = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, VshaleRowOverride> : {}
const source = (value: unknown, fallback: UserNodePreviewSource, endpoint: boolean) => {
  if (typeof value !== 'string' || !SOURCES.has(value as UserNodePreviewSource)) return fallback
  const selected = value as UserNodePreviewSource
  return endpoint || selected === 'default' || selected === 'manual' ? selected : fallback
}

export function getUserNodeScopeConfig(params: UserNodeParam[], selectedMethod: string | null, values: Record<string, unknown>) {
  return {
    method: selectedMethod,
    fields: params.filter((param) => param.type === 'number').map((param) => fieldState(param, values)),
    endpoint_overrides: overrides(values.endpoint_overrides),
  } satisfies UserNodeScopeConfig
}

export function scopeValue(sourceId: UserNodePreviewSource, stats: EndpointStats | null, globalStats: EndpointStats | null, manual: number | null, fallback: number | null) {
  return sourceId === 'default' ? fallback : sourceValue(sourceId, stats, globalStats, manual)
}

export function rowOverrideFromUserNodeScope(config: UserNodeScopeConfig) {
  return config.fields.reduce<VshaleRowOverride>((patch, field) => ({
    ...patch,
    [field.sourceId]: field.source,
    [field.manualId]: field.source === 'manual' ? field.manual : undefined,
  }), config.method ? { method: config.method } : {})
}

function fieldState(param: UserNodeParam, values: Record<string, unknown>) {
  const sourceId = `${param.id}_source`
  const manualId = `${param.id}_manual`
  const defaultValue = numberOrNull(param.default)
  const current = numberOrNull(values[param.id])
  const endpoint = isEndpointParam(param)
  return {
    param,
    sourceId,
    manualId,
    source: source(values[sourceId], fallbackSource(param, defaultValue, current), endpoint),
    manual: numberOrNull(values[manualId]) ?? current ?? defaultValue,
    defaultValue,
    options: sourceOptions(param, defaultValue),
  } satisfies UserNodeScopeField
}

function fallbackSource(param: UserNodeParam, defaultValue: number | null, current: number | null): UserNodePreviewSource {
  if (endpointKind(param) === 'min') return 'min_value'
  if (endpointKind(param) === 'max') return 'max_value'
  if (defaultValue === 10) return 'default_10'
  if (defaultValue === 150) return 'default_150'
  if (defaultValue != null && defaultValue === current) return 'default'
  if (defaultValue != null) return 'default'
  return current != null ? 'manual' : 'p5'
}

function sourceOptions(param: UserNodeParam, defaultValue: number | null) {
  return [
    ...(defaultValue === 10 ? [['default_10', 'Default 10']] as const : defaultValue === 150 ? [['default_150', 'Default 150']] as const : defaultValue != null ? [['default', `Default ${defaultValue}`]] as const : []),
    ...(isEndpointParam(param) ? [
      ['p5', 'P5'],
      ['p95', 'P95'],
      ['min_value', 'Min value'],
      ['max_value', 'Max value'],
      ['mean', 'Mean'],
      ['median', 'Median'],
      ['global_p5', 'Global P5'],
      ['global_p95', 'Global P95'],
    ] as const : []),
    ['manual', 'Manual'],
  ] satisfies ReadonlyArray<readonly [UserNodePreviewSource, string]>
}

function isEndpointParam(param: UserNodeParam) {
  return endpointKind(param) != null
}

function endpointKind(param: UserNodeParam) {
  if (param.endpoint === 'min' || param.endpoint === 'max') return param.endpoint
  if (typeof param.scope === 'string' && param.scope.startsWith('input:')) {
    const text = `${param.id} ${param.label}`.toLowerCase()
    return /(max|shale|high|upper|top)/.test(text) ? 'max' : 'min'
  }
  return null
}
