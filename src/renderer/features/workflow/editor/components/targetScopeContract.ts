import { getCachedUserNode } from '../../../user-nodes/userNodeRegistryCache'
import type { ScopeRequirement, ScopeV1Contract } from '../contracts/scopeV1'

const DEFAULT_VSHALE: ScopeRequirement = { axis: 'measurement', value: 'gamma_ray', source: 'vshale_hint' }

export function filterScopeContract(contract: ScopeV1Contract | undefined, nodeType: string, config: Record<string, unknown>) {
  if (!contract?.resolved?.length) return contract
  const requirements = targetRequirements(nodeType, config)
  if (requirements.length === 0) return contract
  return { ...contract, resolved: contract.resolved.filter((row) => requirements.some((item) => matches(row, item))) }
}

function targetRequirements(nodeType: string, config: Record<string, unknown>) {
  if (nodeType === 'vshale') {
    const item = (config.input_requirement ?? config.inputRequirement) as ScopeRequirement | undefined
    return [item?.value ? item : DEFAULT_VSHALE]
  }
  if (nodeType === 'phit') {
    const density = typeof config.densityFeature === 'string' && config.densityFeature.trim() ? config.densityFeature.trim() : 'bulk_density'
    const neutron = typeof config.neutronFeature === 'string' && config.neutronFeature.trim() ? config.neutronFeature.trim() : 'neutron_porosity'
    return [
      { axis: 'measurement' as const, value: density, source: 'phit_hint' as const },
      { axis: 'measurement' as const, value: neutron, source: 'phit_hint' as const },
    ]
  }
  if (!nodeType.startsWith('user_node:')) return []
  const node = getCachedUserNode(String(config.userNodeId ?? nodeType.slice('user_node:'.length)))
  if (!node) return []
  const rows = node.inputs.flatMap((input) => [
    ...input.requirements.measurements.map((value) => ({ axis: 'measurement' as const, value, source: 'user_node_hint' as const })),
    ...input.requirements.curve_names.map((value) => ({ axis: 'mnemonic' as const, value, source: 'user_node_hint' as const })),
  ])
  return rows.filter((item, index) => item.value && rows.findIndex((next) => next.axis === item.axis && next.value.toLowerCase() === item.value.toLowerCase()) === index)
}

function matches(row: ScopeV1Contract['resolved'][number], requirement: ScopeRequirement) {
  const axis = requirement.axis.toLowerCase()
  const value = requirement.value.toLowerCase()
  const item = row.requirement
  if (item && item.axis.toLowerCase() === axis && item.value.toLowerCase() === value) return true
  return axis === 'mnemonic'
    ? row.curve_name.toLowerCase() === value
    : String(row.measurement ?? '').toLowerCase() === value
}
