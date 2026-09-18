import type { CrossplotAxisConfig, CrossplotColorBy, CrossplotConfig } from '../../../crossplot/types'
import type { Curve, Dataset, Well } from '../../../project-browser/types'
import type { AnnotatedZone, ResolvedScopeRow } from '../contracts/scopeV1'

export type AxisInputKey = 'x' | 'y'
export type AxisSearchKey = AxisInputKey | 'z'
export type CurveOption = { id: string; name: string; meta?: string; quantityType?: string | null }
export type CrossplotConfigKey =
  | 'xAxisTerm'
  | 'yAxisTerm'
  | 'colorAxisTerm'
  | 'xLog'
  | 'yLog'
  | 'xReversed'
  | 'yReversed'
  | 'xMin'
  | 'xMax'
  | 'yMin'
  | 'yMax'
  | 'colorBy'
  | 'colorMin'
  | 'colorMax'
  | 'showMineralLines'
  | 'pickettEnabled'
  | 'pickettRw'
  | 'pickettA'
  | 'pickettM'
  | 'pickettN'
  | 'selectedWellIds'
  | 'selectedDatasetIds'
export type AxisPanelDefaults = { log: boolean; max: number | null; min: number | null; reversed: boolean }
export const PICKETT_AXIS_PANEL_DEFAULTS: Record<AxisInputKey, AxisPanelDefaults> = {
  x: { log: true, min: 0.2, max: 2000, reversed: false },
  y: { log: true, min: 0.01, max: 1, reversed: false },
}

export function curvePanelRows(rows: ResolvedScopeRow[], wells: Well[], selectedWellIds: string[], selectedDatasetIds: string[]) {
  const projectRows = wells.flatMap((well) => well.datasets.flatMap((dataset) => dataset.curves.map((curve) => ({
    curve,
    dataset,
    well,
  }))))
    .filter(({ dataset, well }) => selectedWellIds.includes(well.well_id) && selectedDatasetIds.includes(dataset.id))
    .map(({ curve, dataset, well }) => curveOption(curve, dataset, well))
  if (projectRows.length > 0) return uniqueCurveOptions(projectRows)
  return uniqueCurveOptions(rows
    .filter((row) => selectedWellIds.includes(row.well_id) && selectedDatasetIds.includes(row.dataset_id))
    .map((row) => ({
      id: row.curve_id,
      name: row.curve_name,
      satisfies: true,
      meta: [row.measurement ?? row.standard_mnemonic ?? undefined, row.well_name, row.dataset_name].filter(Boolean).join(' / '),
      quantityType: row.measurement ?? row.requirement?.value ?? null,
    })))
}

export function curveOptionsForRows(rows: ResolvedScopeRow[]) {
  return uniqueCurveOptions(rows.map((row) => ({
    id: row.curve_id,
    name: row.curve_name,
    meta: [row.measurement ?? row.standard_mnemonic ?? undefined, row.well_name, row.dataset_name].filter(Boolean).join(' / '),
    quantityType: row.measurement ?? row.requirement?.value ?? null,
  })))
}

export function axisInputValue(configTerm: string, connectedCurves: CurveOption[]) {
  if (connectedCurves.length === 0) return configTerm
  if (connectedCurves.length === 1) return connectedCurves[0].name
  return bestCurveMatch(connectedCurves, configTerm) ? configTerm : ''
}

export function zonePanelRows(rows: ResolvedScopeRow[]): AnnotatedZone[] {
  return rows.flatMap((row) => row.zones.map((zone) => ({
    zone_id: zone.zone_id,
    zone_name: zone.zone_name,
    top_md: zone.top_md,
    base_md: zone.base_md,
    zonation_dataset_id: row.dataset_id,
    zonation_dataset_name: row.dataset_name,
    well_id: row.well_id,
    satisfies_requirement: true,
    overlapping_curve_ids: [row.curve_id],
  })))
}

export function crossplotPanelWells(wells: Well[], rows: ResolvedScopeRow[]) {
  const scopedWellIds = new Set(rows.map((row) => row.well_id).filter(Boolean))
  const scopedDatasetIds = new Set(rows.map((row) => row.dataset_id).filter(Boolean))
  const projectEntries: [string, Well][] = wells
    .filter((well) => scopedWellIds.has(well.well_id))
    .map((well): [string, Well] => [well.well_id, {
      ...well,
      datasets: well.datasets.filter((dataset) => scopedDatasetIds.has(dataset.id)),
    }])
    .filter((entry): entry is [string, Well] => entry[1].datasets.length > 0)
  const byWell = new Map(projectEntries)
  rows.forEach((row) => {
    const well: Well = byWell.get(row.well_id) ?? { well_id: row.well_id, well_name: row.well_name || row.well_id, datasets: [] }
    let dataset = well.datasets.find((item) => item.id === row.dataset_id)
    if (!dataset) {
      dataset = { id: row.dataset_id, name: row.dataset_name || row.dataset_id, dataset_type: row.dataset_type || 'workflow', curves: [] }
      well.datasets.push(dataset)
    }
    if (!dataset.curves.some((curve) => curve.curve_id === row.curve_id)) {
      dataset.curves.push({
        curve_id: row.curve_id,
        name: row.curve_name,
        curve_type: 'workflow',
        measurement: row.measurement ?? row.requirement?.value ?? null,
        point_count: row.point_count,
        standard_mnemonic: row.standard_mnemonic ?? null,
      })
    }
    byWell.set(row.well_id, well)
  })
  return [...byWell.values()].sort((left, right) => left.well_name.localeCompare(right.well_name))
}

function curveOption(curve: Curve, dataset: Dataset, well: Well): CurveOption {
  return {
    id: curve.curve_id,
    name: curve.name,
    meta: [curve.measurement ?? curve.standard_mnemonic ?? curve.curve_type, well.well_name, dataset.name].filter(Boolean).join(' / '),
    quantityType: curve.measurement ?? null,
  }
}

function uniqueCurveOptions(rows: CurveOption[]) {
  return Array.from(new Map(rows.map((row) => [row.id, row])).values()).sort((left, right) => left.name.localeCompare(right.name))
}

export function panelMatchChart(config: Record<string, unknown>, curves: CurveOption[], xAxisTerm: string, yAxisTerm: string) {
  const colorBy = colorByConfig(config.colorBy)
  const colorAxisTerm = typeof config.colorAxisTerm === 'string' ? config.colorAxisTerm : ''
  return {
    xCurve: axisConfigForTerm(curves, xAxisTerm),
    yCurve: axisConfigForTerm(curves, yAxisTerm),
    colorBy,
    colorCurve: colorBy === 'curve' ? axisConfigForTerm(curves, colorAxisTerm) : null,
  } as CrossplotConfig
}

function axisConfigForTerm(curves: CurveOption[], term: string): CrossplotAxisConfig | null {
  const curve = bestCurveMatch(curves, term)
  return curve ? { curveId: curve.id, curveName: curve.name } : null
}

export function datasetIdsForRows(rows: { datasetIds: string[]; id: string }[], rowIds: string[]) {
  const rowIdSet = new Set(rowIds)
  return uniqueStrings(rows.filter((row) => rowIdSet.has(row.id)).flatMap((row) => row.datasetIds))
}

export function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)))
}

export function stringArrayConfig(value: unknown, fallback: string[]) {
  return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : fallback
}

export function colorByConfig(value: unknown): CrossplotColorBy {
  return value === 'depth' || value === 'curve' || value === 'quality' || value === 'well' ? value : 'well'
}

export function positiveConfig(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback
}

export function swapBooleanConfig(
  config: Record<string, unknown>,
  onChange: (key: CrossplotConfigKey, value: boolean | number | string | string[] | null) => void,
  left: CrossplotConfigKey,
  right: CrossplotConfigKey,
) {
  const leftValue = typeof config[left] === 'boolean' ? Boolean(config[left]) : null
  const rightValue = typeof config[right] === 'boolean' ? Boolean(config[right]) : null
  onChange(left, rightValue)
  onChange(right, leftValue)
}

export function swapNumberConfig(
  config: Record<string, unknown>,
  onChange: (key: CrossplotConfigKey, value: boolean | number | string | string[] | null) => void,
  left: CrossplotConfigKey,
  right: CrossplotConfigKey,
) {
  const leftValue = typeof config[left] === 'number' || config[left] === null ? config[left] as number | null : null
  const rightValue = typeof config[right] === 'number' || config[right] === null ? config[right] as number | null : null
  onChange(left, rightValue)
  onChange(right, leftValue)
}

export function bestCurveMatch(curves: CurveOption[], value: string) {
  const normalizedValue = normalize(value)
  if (!normalizedValue) return undefined
  return curves.find((curve) => [curve.name, curve.meta, curve.quantityType].map(normalize).includes(normalizedValue)) ??
    curves.find((curve) => [curve.name, curve.meta, curve.quantityType].map(normalize).some((item) => item.includes(normalizedValue)))
}

export function filteredCurves(curves: CurveOption[], value: string) {
  const normalizedValue = normalize(value)
  return curves
    .filter((curve) => !normalizedValue || [curve.name, curve.meta, curve.quantityType].some((item) => normalize(item).includes(normalizedValue)))
    .slice(0, 80)
}

export function formatAxisValue(value: number | null) {
  return value == null ? 'auto' : value.toFixed(2)
}

function normalize(value: unknown) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

export function isResolvedRow(value: unknown): value is ResolvedScopeRow {
  return typeof value === 'object' && value !== null && typeof (value as { well_id?: unknown }).well_id === 'string' && typeof (value as { curve_id?: unknown }).curve_id === 'string'
}
