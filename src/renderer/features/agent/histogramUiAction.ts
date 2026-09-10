import { useAppStore } from '../../shared/stores/appStore'
import { useProjectStore } from '../../shared/stores/projectStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { crossplotDatasetSelectionId } from '../crossplot/crossplotDatasetSelectionId'
import { resolveCrossplotWellColor } from '../crossplot/resolveCrossplotWellColor'
import { cloneHistogramConfig } from '../histogram/histogramConfig'
import { useHistogramStore } from '../histogram/histogramStore'
import type { HistogramConfig } from '../histogram/types'
import type { CrossplotDataset } from '../crossplot/types'
import type { AgentUiAction } from './types'

type HistogramCurvePayload = { curve_id?: string; curve_name?: string } | null | undefined
type HistogramDatasetPayload = {
  selection_id?: string
  well_id?: string
  well_name?: string
  dataset_id?: string | null
  dataset_name?: string
  visible?: boolean
}

const DUPLICATE_OPEN_WINDOW_MS = 5_000

let lastOpenedHistogram:
  | { at: number; signature: string }
  | null = null

export async function dispatchHistogramUiAction(action: AgentUiAction): Promise<boolean> {
  if (action.action === 'open_histogram') return openHistogram(action.params)
  if (action.action === 'update_histogram') return updateHistogram(action.params)
  return false
}

function openHistogram(params: Record<string, unknown>): boolean {
  const chartName = getString(params.chart_name) || 'Histogram'
  const config = createHistogramConfig(params)
  const signature = histogramOpenSignature(chartName, config)
  const now = Date.now()
  useAppStore.getState().setCurrentView('analysis')
  if (
    lastOpenedHistogram &&
    lastOpenedHistogram.signature === signature &&
    now - lastOpenedHistogram.at <= DUPLICATE_OPEN_WINDOW_MS
  ) {
    lastOpenedHistogram = { at: now, signature }
    return true
  }
  useWorkspaceStore.getState().openPlotInWorkspace('histogram', { name: chartName, config })
  lastOpenedHistogram = { at: now, signature }
  return true
}

function updateHistogram(params: Record<string, unknown>): boolean {
  const documentId = getTargetDocumentId(params)
  const document = documentId ? useHistogramStore.getState().documents[documentId] : null
  if (!documentId || !document) return false
  if (Array.isArray(params.datasets)) {
    const incoming = normalizeDatasets(params.datasets)
    const datasets = params.dataset_mode === 'append'
      ? mergeDatasets(document.config.datasets, incoming)
      : incoming
    useHistogramStore.getState().updateConfig(documentId, { datasets }, { refetch: true, silent: true })
    return true
  }
  return false
}

function createHistogramConfig(params: Record<string, unknown>): HistogramConfig {
  const curve = normalizeCurve(params.curve as HistogramCurvePayload)
  return cloneHistogramConfig({
    curve,
    datasets: Array.isArray(params.datasets) ? normalizeDatasets(params.datasets) : [],
    intervalMode: typeof params.interval_mode === 'string' ? params.interval_mode as HistogramConfig['intervalMode'] : 'full',
    zoneDatasetName: getNullableString(params.zone_dataset_name),
    zoneNames: Array.isArray(params.zone_names) ? params.zone_names.filter((value): value is string => typeof value === 'string') : [],
    binCount: typeof params.bin_count === 'number' ? params.bin_count : 50,
    normalize: typeof params.normalize === 'string' ? params.normalize as HistogramConfig['normalize'] : 'count',
    groupMode: typeof params.group_mode === 'string' ? params.group_mode as HistogramConfig['groupMode'] : 'well',
    renderMode: typeof params.render_mode === 'string' ? params.render_mode as HistogramConfig['renderMode'] : 'bars',
    xLog: typeof params.x_log === 'boolean' ? params.x_log : false,
    xMin: getNullableNumber(params.x_min),
    xMax: getNullableNumber(params.x_max),
  })
}

function normalizeDatasets(value: unknown[]): CrossplotDataset[] {
  const datasets: CrossplotDataset[] = []
  value.forEach((item) => {
    const dataset = normalizeDataset(item as HistogramDatasetPayload, datasets)
    if (dataset) datasets.push(dataset)
  })
  return datasets
}

function mergeDatasets(current: CrossplotDataset[], incoming: CrossplotDataset[]) {
  const next = new Map(current.map((dataset) => [dataset.selectionId, dataset]))
  incoming.forEach((dataset) => next.set(dataset.selectionId, dataset))
  return [...next.values()]
}

function normalizeDataset(payload: HistogramDatasetPayload | undefined, current: CrossplotDataset[]): CrossplotDataset | null {
  const wellId = getString(payload?.well_id)
  if (!wellId) return null
  const datasetId = getNullableString(payload?.dataset_id)
  const base = { datasetId, wellId }
  return {
    selectionId: getString(payload?.selection_id) || crossplotDatasetSelectionId(base),
    wellId,
    wellName: getString(payload?.well_name) || resolveWellName(wellId),
    datasetId,
    datasetName: getString(payload?.dataset_name) || resolveDatasetName(wellId, datasetId),
    color: resolveCrossplotWellColor(current, wellId),
    visible: payload?.visible !== false,
  }
}

function normalizeCurve(payload: HistogramCurvePayload) {
  const curveId = getString(payload?.curve_id)
  const curveName = getString(payload?.curve_name)
  return curveId && curveName ? { curveId, curveName } : null
}

function histogramOpenSignature(chartName: string, config: HistogramConfig) {
  return JSON.stringify({
    chartName,
    curve: config.curve,
    datasets: [...config.datasets]
      .map((dataset) => ({
        datasetId: dataset.datasetId,
        selectionId: dataset.selectionId,
        visible: dataset.visible,
        wellId: dataset.wellId,
      }))
      .sort((left, right) => left.selectionId.localeCompare(right.selectionId)),
    intervalMode: config.intervalMode,
    zoneDatasetName: config.zoneDatasetName,
    zoneNames: [...config.zoneNames],
    binCount: config.binCount,
    normalize: config.normalize,
    groupMode: config.groupMode,
    renderMode: config.renderMode,
    xLog: config.xLog,
    xMin: config.xMin,
    xMax: config.xMax,
  })
}

function getTargetDocumentId(params: Record<string, unknown>) {
  const documentId = getString(params.document_id)
  if (documentId) return documentId
  const documents = Object.keys(useHistogramStore.getState().documents)
  return documents.length === 1 ? documents[0] : ''
}

function resolveWellName(wellId: string) {
  return useProjectStore.getState().wells.find((well) => well.well_id === wellId)?.well_name || wellId
}

function resolveDatasetName(wellId: string, datasetId: string | null) {
  if (!datasetId) return 'All datasets'
  const well = useProjectStore.getState().wells.find((item) => item.well_id === wellId)
  return well?.datasets.find((dataset) => dataset.id === datasetId)?.name || datasetId
}

function getNullableNumber(value: unknown) {
  return typeof value === 'number' ? value : null
}

function getNullableString(value: unknown) {
  return typeof value === 'string' && value ? value : null
}

function getString(value: unknown) {
  return typeof value === 'string' ? value : ''
}
