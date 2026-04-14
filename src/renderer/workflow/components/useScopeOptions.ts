import { useMemo } from 'react'
import type { Well } from '../../features/project-browser/types'
import { hasPick, hasText } from './scopeOptionMatchers'
import type { ScopeQuery } from './scopeQueryTypes'

const uniq = (items: string[]) => Array.from(new Set(items.filter(Boolean))).sort((a, b) => a.localeCompare(b))

export function useScopeOptions(wells: Well[], query: ScopeQuery) {
  return useMemo(() => {
    const matchedWells = wells.filter((well) =>
      (!query.wells?.ids?.length || query.wells.ids.includes(well.well_id)) &&
      (!query.wells?.name_in?.length || query.wells.name_in.includes(well.well_name)) &&
      hasPick(query.wells?.field_in, well.field) &&
      hasPick(query.wells?.operator_in, well.operator) &&
      hasPick(query.wells?.basin_in, well.basin) &&
      hasText(well.well_name, query.wells?.name_like),
    )
    const matchedDatasets = matchedWells.flatMap((well) => well.datasets).filter((dataset) =>
      (!query.datasets?.name_in?.length || query.datasets.name_in.includes(dataset.name)) &&
      hasText(dataset.name, query.datasets?.name_like),
    )
    const zoneDatasets = matchedWells.flatMap((well) => well.datasets).filter((dataset) => (dataset.zones?.length ?? 0) > 0)
    const zoneNamesByDataset = Object.fromEntries(zoneDatasets.map((dataset) => [
      dataset.name,
      uniq(dataset.zones?.map((zone) => zone.name) ?? []),
    ]))
    const zoneNames = zoneDatasets
      .filter((dataset) => !query.zone_dataset_name || dataset.name === query.zone_dataset_name)
      .flatMap((dataset) => dataset.zones?.map((zone) => zone.name) ?? [])
    const measurements = matchedDatasets.flatMap((dataset) => dataset.curves.map((curve) => curve.measurement ?? '')).filter(Boolean)
    const mnemonics = matchedDatasets.flatMap((dataset) => dataset.curves.map((curve) => curve.standard_mnemonic ?? curve.name))
    return {
      matchedWellCount: matchedWells.length,
      matchedDatasetCount: matchedDatasets.length,
      measurementOptions: uniq(measurements),
      mnemonicOptions: uniq(mnemonics),
      zoneCount: zoneNames.length,
      wellNames: uniq(wells.map((well) => well.well_name)),
      datasetNames: uniq(matchedWells.flatMap((well) => well.datasets.map((dataset) => dataset.name))),
      zoneNamesByDataset,
      zoneDatasetNames: uniq(zoneDatasets.map((dataset) => dataset.name)),
      zoneNames: uniq(zoneNames),
    }
  }, [query, wells])
}
