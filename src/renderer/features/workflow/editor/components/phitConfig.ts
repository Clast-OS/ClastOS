export interface PhitRowOverride { rhoMf?: number | null; [key: string]: number | null | undefined }
export interface PhitConfig {
  rhoMf: number
  densityFeature: string
  neutronFeature: string
  curveName: string
  matrixCurveName: string
  depthTolerance: number
  writeEnabled: boolean
  row_overrides?: Record<string, PhitRowOverride>
}
export interface PhitPreviewRow {
  key: string
  wellId: string
  wellName: string
  zoneName: string
  topMd: number | null
  baseMd: number | null
  densityCurveId: string
  densityCurveName: string
  neutronCurveId: string
  neutronCurveName: string
}
const asNumber = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback)
const asText = (value: unknown, fallback: string) => (typeof value === 'string' && value.trim() ? value : fallback)
export function getPhitConfig(config: Record<string, unknown>): PhitConfig {
  return {
    rhoMf: asNumber(config.rhoMf, 1.0),
    densityFeature: asText(config.densityFeature, 'bulk_density'),
    neutronFeature: asText(config.neutronFeature, 'neutron_porosity'),
    curveName: asText(config.curveName, 'PHIT_DN'),
    matrixCurveName: asText(config.matrixCurveName, 'RHOMA_DN'),
    depthTolerance: asNumber(config.depthTolerance, 0.01),
    writeEnabled: typeof config.writeEnabled === 'boolean' ? config.writeEnabled : true,
    row_overrides: typeof config.row_overrides === 'object' && config.row_overrides ? config.row_overrides as Record<string, PhitRowOverride> : {},
  }
}
export function mergeRowOverride(config: { row_overrides?: Record<string, PhitRowOverride> }, rowKey: string, patch: PhitRowOverride) {
  const current = { ...(config.row_overrides?.[rowKey] ?? {}), ...patch }
  Object.keys(current).forEach((key) => current[key as keyof PhitRowOverride] === undefined && delete current[key as keyof PhitRowOverride])
  const next = { ...(config.row_overrides ?? {}) }
  if (Object.keys(current).length) next[rowKey] = current
  else delete next[rowKey]
  return next
}
export function rowOverrideFromConfig(config: PhitConfig): PhitRowOverride {
  return { rhoMf: config.rhoMf }
}
export function applyOverrideToRows(config: { row_overrides?: Record<string, PhitRowOverride> }, rowKeys: string[], patch: PhitRowOverride) {
  return rowKeys.reduce<Record<string, PhitRowOverride>>((overrides, rowKey) => mergeRowOverride({ ...config, row_overrides: overrides }, rowKey, patch), config.row_overrides ?? {})
}
export function clearOverridesForRows(config: { row_overrides?: Record<string, PhitRowOverride> }, rowKeys: string[]) {
  const next = { ...(config.row_overrides ?? {}) }
  rowKeys.forEach((rowKey) => delete next[rowKey])
  return next
}
export function rowConfig(config: PhitConfig, rowKey: string): PhitConfig {
  const override = config.row_overrides?.[rowKey]
  if (override?.rhoMf == null) return config
  return { ...config, rhoMf: override.rhoMf }
}
