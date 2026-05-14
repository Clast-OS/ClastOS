import type { UserNodeInput, UserNodeRecord } from '../../features/user-nodes/types'
import type { ScopeV1Contract } from '../contracts/scopeV1'
import type { Workflow } from '../types'
import { filterScopeContract } from './targetScopeContract'

export interface UserNodeScopeRow {
  key: string
  wellId: string
  wellName: string
  zoneId: string
  zoneName: string
  topMd: number | null
  baseMd: number | null
  primaryCurveId: string | null
  curveIds: Record<string, string>
}

const lower = (value: unknown) => String(value ?? '').toLowerCase()
const oneOf = (value: unknown, options: string[]) => options.length === 0 || options.map(lower).includes(lower(value))
const matches = (input: UserNodeInput, row: ScopeV1Contract['resolved'][number]) => oneOf(row.dataset_type, input.requirements.dataset_types) && oneOf(row.measurement, input.requirements.measurements) && oneOf(row.curve_name, input.requirements.curve_names)
const getScopeNode = (workflow: Workflow | undefined, nodeId: string) => workflow?.nodes.find((node) => node.id === workflow.edges.find((edge) => edge.targetNodeId === nodeId)?.sourceNodeId && node.type === 'scope')
const sameConfig = (contract: ScopeV1Contract, scopeNode: NonNullable<ReturnType<typeof getScopeNode>>) => JSON.stringify(contract.selection) === JSON.stringify(scopeNode.config.selection) && JSON.stringify(contract.requirement) === JSON.stringify(scopeNode.config.requirement) && JSON.stringify(contract.requirements ?? []) === JSON.stringify(scopeNode.config.requirements ?? [])

export function resolveUserNodeScopeRows(workflow: Workflow | undefined, nodeId: string, node: UserNodeRecord) {
  const scopeNode = getScopeNode(workflow, nodeId)
  const targetNode = workflow?.nodes.find((item) => item.id === nodeId)
  const contract = filterScopeContract(scopeNode?.outputs?.scope as ScopeV1Contract | undefined, String(targetNode?.type ?? ''), targetNode?.config ?? {})
  if (!scopeNode || !contract?.resolved?.length || !sameConfig(contract, scopeNode)) return [defaultRow()]
  const curveInputs = node.inputs.filter((input) => input.type === 'Curve')
  const firstInputId = curveInputs[0]?.id ?? null
  const byWell = new Map<string, ScopeV1Contract['resolved']>()
  for (const row of contract.resolved) byWell.set(row.well_id, [...(byWell.get(row.well_id) ?? []), row])
  return Array.from(byWell.values()).flatMap((rows) => {
    const first = rows[0]
    const zones = first?.zones?.length ? first.zones : [{ zone_id: 'full', zone_name: 'Full interval', top_md: null, base_md: null }]
    const curveIds = Object.fromEntries(curveInputs.flatMap((input) => {
      const match = rows.find((row) => matches(input, row))
      return match ? [[input.id, match.curve_id]] : []
    }))
    const primaryCurveId = (firstInputId && curveIds[firstInputId]) || Object.values(curveIds)[0] || first?.curve_id || null
    return zones.map((zone) => ({
      key: `${first.well_id}:${zone.zone_id}`,
      wellId: first.well_id,
      wellName: first.well_name,
      zoneId: zone.zone_id,
      zoneName: zone.zone_name,
      topMd: zone.top_md,
      baseMd: zone.base_md,
      primaryCurveId,
      curveIds,
    }))
  })
}

function defaultRow() {
  return {
    key: 'default:full',
    wellId: 'default',
    wellName: 'Default',
    zoneId: 'full',
    zoneName: 'All rows',
    topMd: null,
    baseMd: null,
    primaryCurveId: null,
    curveIds: {},
  } satisfies UserNodeScopeRow
}
