import type { Well } from '../../features/project-browser/types'
import type { UserNodeInput, UserNodeRecord } from '../../features/user-nodes/types'
import type { ScopeV1Contract } from '../contracts/scopeV1'
import type { Workflow } from '../types'
import type { VshalePreviewRow } from './vshaleConfig'
import { resolveVshaleRows } from './resolveVshaleRows'
import type { UserNodeEndpointDescriptor } from './userNodeEndpointConfig'

const lower = (value: unknown) => String(value ?? '').toLowerCase()
const oneOf = (value: unknown, options: string[]) => options.length === 0 || options.map(lower).includes(lower(value))
const getScopeNode = (workflow: Workflow | undefined, nodeId: string) => workflow?.nodes.find((node) => node.id === workflow.edges.find((edge) => edge.targetNodeId === nodeId)?.sourceNodeId && node.type === 'scope')
const sameConfig = (contract: ScopeV1Contract, scopeNode: NonNullable<ReturnType<typeof getScopeNode>>) => JSON.stringify(contract.selection) === JSON.stringify(scopeNode.config.selection) && JSON.stringify(contract.requirement) === JSON.stringify(scopeNode.config.requirement) && JSON.stringify(contract.requirements ?? []) === JSON.stringify(scopeNode.config.requirements ?? [])
const targetInput = (node: UserNodeRecord, descriptor: UserNodeEndpointDescriptor) => node.inputs.find((input) => input.type === 'Curve' && input.id === (descriptor.min.inputId ?? descriptor.max.inputId)) ?? node.inputs.find((input) => input.type === 'Curve')
const matches = (input: UserNodeInput, row: ScopeV1Contract['resolved'][number]) => oneOf(row.dataset_type, input.requirements.dataset_types) && oneOf(row.measurement, input.requirements.measurements) && oneOf(row.curve_name, input.requirements.curve_names)

function rows(resolved: ScopeV1Contract['resolved']) {
  const first = new Map<string, ScopeV1Contract['resolved'][number]>()
  for (const row of resolved) if (!first.has(row.well_id)) first.set(row.well_id, row)
  return Array.from(first.values()).flatMap<VshalePreviewRow>((row) => (row.zones?.length ? row.zones : [{ zone_id: 'full', zone_name: 'Full interval', top_md: null, base_md: null }]).map((zone) => ({ key: `${row.well_id}:${zone.zone_id}`, wellId: row.well_id, wellName: row.well_name, zoneName: zone.zone_name, topMd: zone.top_md, baseMd: zone.base_md, grCurveId: row.curve_id, grCurveName: row.curve_name })))
}

export function resolveUserNodeEndpointRows(workflow: Workflow | undefined, nodeId: string, wells: Well[], node: UserNodeRecord, descriptor: UserNodeEndpointDescriptor) {
  const scopeNode = getScopeNode(workflow, nodeId)
  const contract = scopeNode?.outputs?.scope as ScopeV1Contract | undefined
  const input = targetInput(node, descriptor)
  if (!scopeNode || !contract?.resolved?.length || !sameConfig(contract, scopeNode) || !input) return resolveVshaleRows(workflow, nodeId, wells)
  const resolved = contract.resolved.filter((row) => matches(input, row))
  return resolved.length ? rows(resolved) : resolveVshaleRows(workflow, nodeId, wells)
}
