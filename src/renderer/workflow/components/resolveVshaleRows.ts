import type { Well, Dataset, Curve } from '../../features/project-browser/types'
import type { Workflow } from '../types'
import type { ScopeQuery } from './scopeQueryTypes'
import { hasPick, hasText } from './scopeOptionMatchers'
import type { VshalePreviewRow } from './vshaleConfig'

const curveOk = (curve: Curve) => ['gamma_ray', 'gr', 'sgr', 'cgr', 'gamma', 'gamma ray'].includes((curve.measurement ?? curve.standard_mnemonic ?? curve.name).toLowerCase())
const pickCurve = (datasets: Dataset[]) => datasets.filter((d) => d.source !== 'zone').flatMap((d) => d.curves.map((curve) => ({ dataset: d, curve }))).find(({ curve }) => curveOk(curve))
const getScopeQuery = (workflow: Workflow | undefined, nodeId: string) => {
  const scopeNode = workflow?.nodes.find((node) => node.id === workflow.edges.find((edge) => edge.targetNodeId === nodeId)?.sourceNodeId && node.type === 'scope')
  return scopeNode?.config.query as ScopeQuery | undefined
}

export function resolveVshaleRows(workflow: Workflow | undefined, nodeId: string, wells: Well[]): VshalePreviewRow[] {
  const query = getScopeQuery(workflow, nodeId)
  const matched = wells.filter((well) =>
    (!query?.wells?.name_in?.length || query.wells.name_in.includes(well.well_name)) &&
    hasPick(query?.wells?.field_in, well.field) && hasPick(query?.wells?.operator_in, well.operator) &&
    hasPick(query?.wells?.basin_in, well.basin) && hasText(well.well_name, query?.wells?.name_like))
  return matched.flatMap<VshalePreviewRow>((well) => {
    const picked = pickCurve(well.datasets)
    if (!picked) return []
    if (query?.zone_mode !== 'zones') return [{ key: `${well.well_id}:full`, wellId: well.well_id, wellName: well.well_name, zoneName: 'Full interval', topMd: null, baseMd: null, grCurveId: picked.curve.curve_id, grCurveName: picked.curve.name }]
    const zoneDataset = well.datasets.find((dataset) => (dataset.zones?.length ?? 0) > 0 && (!query.zone_dataset_name || dataset.name === query.zone_dataset_name))
    const zones = zoneDataset?.zones?.filter((zone) => !query.zone_names?.length || query.zone_names.includes(zone.name)) ?? []
    return zones.map((zone) => ({ key: `${well.well_id}:${zone.id}`, wellId: well.well_id, wellName: well.well_name, zoneName: zone.name, topMd: zone.top_md, baseMd: zone.base_md, grCurveId: picked.curve.curve_id, grCurveName: picked.curve.name }))
  })
}
