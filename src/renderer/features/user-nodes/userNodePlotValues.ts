import type { UserNodeParam, UserNodeRecord } from './types'

export function endpointParamsForInput(request: { node: Pick<UserNodeRecord, 'inputs' | 'params'> }, inputIdValue: string) {
  const input = request.node.inputs.find((item) => item.id === inputIdValue)
  return request.node.params.filter((param) => param.type === 'number' && matchesInputParam(param, inputIdValue, input?.label ?? inputIdValue))
}

function matchesInputParam(param: UserNodeParam, inputIdValue: string, inputLabel: string) {
  if (param.scope === `input:${inputIdValue}`) return true
  const paramTokens = tokens(`${param.id} ${param.label}`)
  const inputTokens = tokens(`${inputIdValue} ${inputLabel}`)
  return inputTokens.some((token) => paramTokens.includes(token))
}

export function paramValue(params: Record<string, unknown>, param: UserNodeParam, rowOverride: Record<string, unknown> | null = null) {
  return numberFromUnknown(rowOverride?.[param.id])
    ?? numberFromUnknown(rowOverride?.[`${param.id}_manual`])
    ?? numberFromUnknown(params[param.id])
    ?? numberFromUnknown(params[`${param.id}_manual`])
    ?? numberFromUnknown(param.default)
}

export function tokens(value: string) {
  return value.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
}

function numberFromUnknown(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

export function stringFromUnknown(value: unknown) {
  return typeof value === 'string' && value ? value : null
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value != null
}
