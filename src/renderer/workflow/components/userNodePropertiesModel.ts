import type { UserNodeInput, UserNodeMethod, UserNodeParam, UserNodeRecord } from '../../features/user-nodes/types'

export function userNodeMethods(node: UserNodeRecord): UserNodeMethod[] {
  const methods = Array.isArray(node.methods) ? node.methods : []
  if (methods.length > 0) return methods
  const method = userNodeMethodParam(node)
  return method?.options.map((id) => ({ id, label: id, params: [] })) ?? []
}

export function userNodeMethodParam(node: UserNodeRecord) {
  return userNodeParams(node).find((param) => (
    param.type === 'select'
    && (param.options ?? []).length > 1
    && /method|model/i.test(`${param.id} ${param.label}`)
  ))
}

export function userNodeInputs(node: UserNodeRecord): UserNodeInput[] {
  return Array.isArray(node.inputs) ? node.inputs : []
}

export function userNodeOutputs(node: UserNodeRecord) {
  return Array.isArray(node.outputs) ? node.outputs : []
}

export function userNodeParams(node: UserNodeRecord): UserNodeParam[] {
  return Array.isArray(node.params) ? node.params : []
}

export function defaultMethod(node: UserNodeRecord) {
  return userNodeMethods(node)[0]?.id ?? null
}

export function groupedParams(
  params: UserNodeParam[],
  inputs: UserNodeInput[],
) {
  const groups = new Map<string, UserNodeParam[]>()
  for (const param of params) {
    const label = groupLabel(param, inputs)
    groups.set(label, [...(groups.get(label) ?? []), param])
  }
  return groups
}

export function groupLabel(param: UserNodeParam, inputs: UserNodeInput[]) {
  const scope = param.scope?.trim()
  if (scope?.startsWith('input:')) return inputLabel(scope.slice(6), inputs)
  if (scope?.startsWith('pair:')) return scope.slice(5).split(',').map((id) => inputLabel(id, inputs)).join(' + ')
  if (scope === 'row') return 'Row parameters'
  const prefix = inputs.find((input) => param.id.startsWith(`${input.id}_`))
  return prefix ? inputLabel(prefix.id, inputs) : 'Shared parameters'
}

export function paramsForTab(
  node: UserNodeRecord,
  methodId: string | null,
  tab: 'models' | 'config',
) {
  const methodParam = userNodeMethodParam(node)
  const method = userNodeMethods(node).find((item) => item.id === methodId)
  const methodIds = new Set(method?.params ?? [])
  return userNodeParams(node).filter((param) => {
    if (param.id === methodParam?.id) return false
    const belongs = param.method === methodId || methodIds.has(param.id)
    if (tab === 'models') return belongs
    return !param.method || param.method === methodId
  })
}

function inputLabel(id: string, inputs: UserNodeInput[]) {
  const found = inputs.find((input) => input.id === id.trim())
  return found?.label || id.trim() || 'Input parameters'
}
