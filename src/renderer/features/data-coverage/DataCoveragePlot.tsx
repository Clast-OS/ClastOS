import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, BarChart3, Database, Ruler } from 'lucide-react'
import { fetchBackendJson } from '../../lib/backendClient'
import { formationTopsApi } from '../../lib/formationTopsApi'
import { fetchZoneDataset } from '../wellCanvas/zonesApi'
import type { ZoneDataset } from '../wellCanvas/types/zoneTypes'
import { DATASET_PALETTE } from '../crossplot/datasetPalette'
import type { PlotComponentProps } from '../types'
import { usePlotInstance } from '../../hooks/usePlotInstance'
import { usePropertiesStore } from '../../stores/propertiesStore'

interface CoverageFamily {
  family: string
  curves: number
  depth_from: number | null
  depth_to: number | null
  valid: number
  total: number
  pct_valid: number
}

interface CoverageCurve {
  curve_name: string
  family: string
  unit: string | null
  depth_from: number | null
  depth_to: number | null
  point_count: number
  valid: number
  total: number
  pct_valid: number
  valid_intervals?: Array<[number, number]>
  dataset_name?: string
  source_file?: string
  file_type?: string | null
}

interface CoverageDataset {
  dataset_id: string
  dataset_name: string
  dataset_type: string
  depth_from: number | null
  depth_to: number | null
}

interface CoverageResponse {
  wells: Array<{
    well_id: string
    well_name: string
    curve_count: number
    depth_from: number | null
    depth_to: number | null
    families: CoverageFamily[]
    datasets?: CoverageDataset[]
  }>
  curves?: CoverageCurve[]
}

interface FormationTop {
  depth: number
  formation_name: string
}

type CoverageColorMode = 'randomized' | 'monochrome' | 'coverage'

interface CoverageConfig {
  wellId?: string | null
  wellName?: string | null
  wellIds?: string[]
  wellNames?: string[]
  wellFilterIds?: string[]
  datasetNameFilter?: string[]
  curveNameFilter?: string[]
  zoneDatasetId?: string | null
  zoneIds?: string[]
  colorMode?: CoverageColorMode
}

interface CoverageScope {
  datasetNameFilter?: string[]
  curveNameFilter?: string[]
  zoneDataset: ZoneDataset | null
  zoneIds: string[]
}
interface CoveragePanelData {
  id: string
  name: string
  coverage: CoverageResponse
  tops: FormationTop[]
}

interface Track {
  label: string
  color: string
  segments: CoverageCurve[]
  dlisOnly: boolean
}

const CHART_HEIGHT = 430
const PLOT_TOP = 24
const PLOT_BOTTOM = 16
const AXIS_WIDTH = 46
const STRAT_WIDTH = 46
const TRACK_WIDTH = 22
const TRACK_GAP = 2
const FORMATION_COLORS = ['#0f766e', '#b45309', '#2563eb', '#be123c', '#4d7c0f', '#0891b2', '#7c3aed', '#a16207']
const COVERAGE_COLORS = [
  { max: 25, color: '#EF4444' },
  { max: 50, color: '#F97316' },
  { max: 75, color: '#EAB308' },
  { max: 90, color: '#84CC16' },
  { max: 100, color: '#22C55E' },
]
const MONOCHROME_COLOR = '#64748B'

function randomizedColor(index: number): string {
  const paletteColor = DATASET_PALETTE[index]
  if (paletteColor) return paletteColor
  const hue = (index * 137.508) % 360
  return `hsl(${hue.toFixed(1)} 70% 50%)`
}

function coverageColor(pctValid: number): string {
  const pct = Math.max(0, Math.min(100, pctValid))
  return COVERAGE_COLORS.find((stop) => pct <= stop.max)?.color ?? '#22C55E'
}

function formationColor(name: string): string {
  const hash = Array.from(name).reduce((total, char) => total + char.charCodeAt(0), 0)
  return FORMATION_COLORS[hash % FORMATION_COLORS.length]
}

function formatDepth(value: number): string {
  return value >= 1000 ? `${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k` : `${Math.round(value)}`
}

function isDlis(segment: CoverageCurve): boolean {
  const fileType = segment.file_type?.toLowerCase()
  return fileType === 'dlis' || fileType === 'lis'
}

function curveIntervals(segment: CoverageCurve, zoneRanges: Array<[number, number]> = []): Array<[number, number]> {
  const baseIntervals = segment.valid_intervals ?? (
    segment.pct_valid >= 100 && segment.depth_from !== null && segment.depth_to !== null
      ? [[Math.min(segment.depth_from, segment.depth_to), Math.max(segment.depth_from, segment.depth_to)]]
      : []
  )
  if (zoneRanges.length === 0) return baseIntervals
  return baseIntervals.flatMap(([start, end]) => zoneRanges.flatMap(([zoneStart, zoneEnd]) => {
    const clippedStart = Math.max(start, zoneStart)
    const clippedEnd = Math.min(end, zoneEnd)
    return clippedEnd > clippedStart ? [[clippedStart, clippedEnd] as [number, number]] : []
  }))
}

function groupTracks(curves: CoverageCurve[], families: CoverageFamily[], colorMode: CoverageColorMode, colorMap: Map<string, string>): Track[] {
  const source = curves.length > 0
    ? curves
    : families.map((family) => ({
        curve_name: family.family,
        family: family.family,
        unit: null,
        depth_from: family.depth_from,
        depth_to: family.depth_to,
        point_count: 0,
        valid: family.valid,
        total: family.total,
        pct_valid: family.pct_valid,
        file_type: null,
      }))
  const grouped = new Map<string, CoverageCurve[]>()
  for (const segment of source) {
    const label = segment.curve_name
    grouped.set(label, [...(grouped.get(label) ?? []), segment])
  }
  return Array.from(grouped, ([label, segments], index) => {
    const total = segments.reduce((sum, segment) => sum + segment.total, 0)
    const valid = segments.reduce((sum, segment) => sum + segment.valid, 0)
    const pct = total > 0 ? (valid / total) * 100 : 0
    return {
      label,
      color: colorMode === 'coverage' ? coverageColor(pct) : colorMode === 'monochrome' ? MONOCHROME_COLOR : colorMap.get(label) ?? randomizedColor(index),
      segments,
      dlisOnly: segments.length > 0 && segments.every(isDlis),
    }
  })
}

function mergeIntervals(intervals: Array<[number, number]>): Array<[number, number]> {
  const sorted = intervals
    .map(([start, end]) => [Math.min(start, end), Math.max(start, end)] as [number, number])
    .sort((a, b) => a[0] - b[0])
  return sorted.reduce<Array<[number, number]>>((merged, interval) => {
    const previous = merged[merged.length - 1]
    if (previous && interval[0] <= previous[1]) previous[1] = Math.max(previous[1], interval[1])
    else merged.push([...interval])
    return merged
  }, [])
}

function getExtras(tracks: Track[], datasets: CoverageDataset[]) {
  const names = tracks.flatMap((track) => track.segments.map((segment) => segment.curve_name.toLowerCase()))
  const types = datasets.map((dataset) => dataset.dataset_type.toLowerCase())
  return {
    core: names.some((name) => name.includes('core')) || types.some((type) => type.includes('core')),
    mudlog: names.some((name) => name.includes('mud')) || types.some((type) => type.includes('mud')),
    pressure: names.some((name) => name.includes('pres')) || types.some((type) => type.includes('pressure')),
    image: names.some((name) => name.includes('image') || name.includes('img')) || types.some((type) => type.includes('image')),
    geochem: names.some((name) => name.includes('geo')) || types.some((type) => type.includes('geo')),
  }
}

function CoveragePanel({ panel, colorMode, colorMap, scope }: { panel: CoveragePanelData; colorMode: CoverageColorMode; colorMap: Map<string, string>; scope: CoverageScope }) {
  const { coverage, tops, id, name } = panel
  const well = coverage.wells.find((item) => item.well_id === id) ?? coverage.wells[0]
  const curves = (coverage.curves ?? []).filter((curve) => (
    (scope.datasetNameFilter === undefined || scope.datasetNameFilter.includes(curve.dataset_name ?? ''))
    && (scope.curveNameFilter === undefined || scope.curveNameFilter.includes(curve.curve_name))
  ))
  const allCurves = coverage.curves ?? []
  const families = well?.families ?? []
  const datasets = well?.datasets ?? []
  const zoneRanges = scope.zoneDataset?.well_id === id && scope.zoneIds.length > 0
    ? scope.zoneDataset.slots.filter((slot) => scope.zoneIds.includes(slot.id)).map((slot) => [slot.top_md, slot.base_md] as [number, number])
    : []
  const tracks = groupTracks(curves, allCurves.length === 0 ? families : [], colorMode, colorMap)
  const curveDepthValues = allCurves.flatMap((curve) => [curve.depth_from, curve.depth_to]).filter((value): value is number => value !== null)
  const datasetDepthValues = datasets.flatMap((dataset) => [dataset.depth_from, dataset.depth_to]).filter((value): value is number => value !== null)
  const allDepthValues = datasetDepthValues.length > 0 ? datasetDepthValues : curveDepthValues
  const axisMin = allDepthValues.length > 0 ? Math.min(...allDepthValues) : 0
  const axisMax = allDepthValues.length > 0 ? Math.max(...allDepthValues) : axisMin + 1000
  const plotHeight = CHART_HEIGHT - PLOT_TOP - PLOT_BOTTOM
  const y = (depth: number) => PLOT_TOP + ((depth - axisMin) / Math.max(axisMax - axisMin, 1)) * plotHeight
  const intervals = tops
    .map((top, index) => ({ ...top, base: tops[index + 1]?.depth ?? axisMax }))
    .filter((top) => top.base > Math.max(top.depth, axisMin) && top.depth < axisMax)
    .map((top) => ({ ...top, topDepth: Math.max(top.depth, axisMin), baseDepth: Math.min(top.base, axisMax) }))
  const logUnion = mergeIntervals(tracks.flatMap((track) => track.segments.flatMap((segment) => curveIntervals(segment))))
  const displayName = well?.well_name ?? name
  const totalValid = tracks.reduce((sum, track) => sum + track.segments.reduce((inner, segment) => inner + segment.valid, 0), 0)
  const totalSamples = tracks.reduce((sum, track) => sum + track.segments.reduce((inner, segment) => inner + segment.total, 0), 0)
  const validPercent = totalSamples > 0 ? Math.round((totalValid / totalSamples) * 100) : 0
  const width = AXIS_WIDTH + STRAT_WIDTH + Math.max(tracks.length * (TRACK_WIDTH + TRACK_GAP), 1)
  const tickDepths = [0, 0.25, 0.5, 0.75, 1].map((fraction) => axisMin + (axisMax - axisMin) * fraction)
  const chip = (label: string, active: boolean) => <span className={`rounded-[6px] px-1.5 py-0.5 text-[10px] ${active ? 'bg-[#2e5d3a] text-[#a5d6a7]' : 'bg-[#37474f] text-[#607d8b]'}`}>{label}</span>
  const extras = getExtras(tracks, datasets)

  return (
    <section className="min-w-max rounded-[6px] bg-[#1c262b] p-2 shadow-lg">
      <div className="mb-2 flex items-center justify-between px-1">
        <div>
          <div className="text-xs font-semibold text-white">{displayName}</div>
          <div className="mt-0.5 text-[10px] text-text-secondary">{tracks.length} measurement tracks · depth {Math.round(axisMin)}–{Math.round(axisMax)}</div>
        </div>
        <div className="text-[10px] font-jetbrains text-text-secondary">{validPercent}% valid</div>
      </div>
      <svg width={width + 12} height={CHART_HEIGHT} role="img" aria-label={`Data coverage for ${displayName}`}>
        {tickDepths.map((depth) => <g key={depth}><line x1={AXIS_WIDTH} y1={y(depth)} x2={width} y2={y(depth)} stroke="#37474f" strokeWidth="0.5" /><text x={AXIS_WIDTH - 5} y={y(depth) + 3} textAnchor="end" fontSize="8" fill="#78909c" fontFamily="JetBrains Mono, monospace">{formatDepth(depth)}</text></g>)}
        <rect x={AXIS_WIDTH} y={0} width={STRAT_WIDTH} height={CHART_HEIGHT} fill="#11171c" rx="3" />
        {intervals.map((top) => <rect key={`${top.formation_name}-${top.depth}`} x={AXIS_WIDTH + 2} y={y(top.topDepth)} width={STRAT_WIDTH - 4} height={Math.max(y(top.baseDepth) - y(top.topDepth), 1.5)} fill={formationColor(top.formation_name)} fillOpacity="0.85"><title>{`${displayName} · ${top.formation_name} | ${Math.round(top.topDepth)}–${Math.round(top.baseDepth)} depth`}</title></rect>)}
        {logUnion.map(([start, end]) => <line key={`${start}-${end}`} x1={AXIS_WIDTH + STRAT_WIDTH / 2} y1={y(start)} x2={AXIS_WIDTH + STRAT_WIDTH / 2} y2={y(end)} stroke="#fff" strokeWidth="2.2" strokeDasharray="2,3"><title>{`${displayName} · log coverage ${Math.round(start)}–${Math.round(end)}`}</title></line>)}
        <line x1={AXIS_WIDTH} y1={y(axisMax)} x2={width} y2={y(axisMax)} stroke="#ff7043" strokeDasharray="4,3" />
        <text x={width + 2} y={y(axisMax) + 3} fontSize="8" fill="#ff7043" fontFamily="JetBrains Mono, monospace">TD {Math.round(axisMax)}</text>
        {tracks.map((track, index) => {
          const x = AXIS_WIDTH + STRAT_WIDTH + index * (TRACK_WIDTH + TRACK_GAP)
          return <g key={track.label} transform={`translate(${x},0)`}>
            <text x={TRACK_WIDTH / 2} y={PLOT_TOP - 8} textAnchor="middle" fontSize="7.5" fill="#b0bec5" fontFamily="Inter, sans-serif">{track.label.slice(0, 4)}<title>{track.label}</title></text>
            {track.segments.map((segment, segmentIndex) => curveIntervals(segment, zoneRanges).map(([intervalTop, intervalBottom], intervalIndex) => {
              const top = Math.max(Math.min(intervalTop, intervalBottom), axisMin)
              const bottom = Math.min(Math.max(intervalTop, intervalBottom), axisMax)
              if (bottom <= top) return null
              const dlis = isDlis(segment)
              const opacity = dlis ? 0.3 : Math.max(0.25, segment.total > 0 ? segment.pct_valid / 100 : 0.3)
              const segmentColor = colorMode === 'coverage' ? coverageColor(segment.pct_valid) : track.color
              return <rect key={`${segment.dataset_name ?? 'curve'}-${segmentIndex}-${intervalIndex}`} x={3} y={y(top)} width={TRACK_WIDTH - 6} height={Math.max(y(bottom) - y(top), 3)} rx="2" fill={segmentColor} fillOpacity={opacity} stroke={dlis ? segmentColor : undefined} strokeWidth={dlis ? 1 : undefined} strokeDasharray={dlis ? '3,2' : undefined}><title>{`${displayName} · ${track.label} | ${segment.source_file ?? segment.dataset_name ?? 'committed curves'} | ${Math.round(top)}–${Math.round(bottom)} · ${segment.pct_valid}% valid`}</title></rect>
            }))}
          </g>
        })}
      </svg>
      <div className="mt-2 flex flex-wrap gap-1">{chip('CORE', extras.core)}{chip('MUD', extras.mudlog)}{chip('PRES', extras.pressure)}{chip('IMG', extras.image)}{chip('GEO', extras.geochem)}</div>
    </section>
  )
}

export default function DataCoveragePlot({ documentId, config, onConfigChange }: PlotComponentProps) {
  const { instance } = usePlotInstance({ documentId, config, onConfigChange }, 'data_coverage')
  const activeConfig = (instance?.config ?? config) as CoverageConfig
  const wellIds = activeConfig.wellIds?.length ? activeConfig.wellIds : [activeConfig.wellId].filter((id): id is string => Boolean(id))
  const visibleWellIds = activeConfig.wellFilterIds === undefined ? wellIds : activeConfig.wellFilterIds.filter((id) => wellIds.includes(id))
  const [zoneDataset, setZoneDataset] = useState<ZoneDataset | null>(null)
  useEffect(() => {
    if (!activeConfig.zoneDatasetId) {
      setZoneDataset(null)
      return
    }
    void fetchZoneDataset(activeConfig.zoneDatasetId).then(setZoneDataset).catch(() => setZoneDataset(null))
  }, [activeConfig.zoneDatasetId])
  const wellNames = activeConfig.wellNames ?? []
  const wellKey = wellIds.join('|')
  const [panels, setPanels] = useState<Record<string, CoveragePanelData>>({})
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(false)
  const colorMap = useMemo(() => {
    const labels = new Set<string>()
    for (const panel of Object.values(panels)) {
      for (const curve of panel.coverage.curves ?? []) labels.add(curve.curve_name)
      for (const family of panel.coverage.wells[0]?.families ?? []) labels.add(family.family)
    }
    return new Map(Array.from(labels).sort().map((label, index) => [label, randomizedColor(index)]))
  }, [panels])

  useEffect(() => {
    if (wellIds.length === 0) {
      setPanels({})
      return
    }
    const controller = new AbortController()
    setLoading(true)
    setError(false)
    void Promise.all(wellIds.map(async (id, index) => {
      const coverageData = await fetchBackendJson<CoverageResponse>(`/project/coverage?well_id=${encodeURIComponent(id)}`, { signal: controller.signal })
      let formationTops: FormationTop[] = []
      try {
        formationTops = (await formationTopsApi.getFormationTops(id, controller.signal)).formation_tops ?? []
      } catch {
        formationTops = []
      }
      return { id, name: wellNames[index] ?? coverageData.wells[0]?.well_name ?? id, coverage: coverageData, tops: formationTops }
    }))
      .then((results) => {
        if (controller.signal.aborted) return
        setPanels(Object.fromEntries(results.map((panel) => [panel.id, panel])))
        setLoading(false)
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError(true)
          setLoading(false)
        }
      })
    return () => controller.abort()
  }, [wellKey])

  if (wellIds.length === 0) return <div className="flex h-full items-center justify-center text-sm text-text-secondary">Select a well to view data coverage.</div>
  if (loading && Object.keys(panels).length === 0) return <div className="flex h-full items-center justify-center text-sm text-text-secondary">Loading coverage for {wellIds.length} well{wellIds.length === 1 ? '' : 's'}…</div>
  if (error && Object.keys(panels).length === 0) return <div className="flex h-full items-center justify-center gap-2 text-sm text-[#FCA5A5]"><AlertTriangle size={15} />Coverage is unavailable for this well.</div>

  return (
    <div className="flex h-full min-h-0 flex-col bg-base text-white" onClick={() => usePropertiesStore.getState().clearContext()}>
      <div className="flex items-center justify-between border-b border-borderColor px-4 py-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold"><BarChart3 size={15} className="text-accentColor" />Data Coverage</div>
          <div className="mt-1 text-xs text-text-secondary">{visibleWellIds.length} well{visibleWellIds.length === 1 ? '' : 's'} · side-by-side comparison</div>
        </div>
        <div className="text-[11px] text-text-secondary">{colorModeLabel(activeConfig.colorMode)}</div>
      </div>
      <div className="custom-scrollbar min-h-0 flex-1 overflow-auto p-4">
        <div className="flex items-start gap-4">
          {visibleWellIds.map((id) => panels[id] ? <CoveragePanel key={id} panel={panels[id]} colorMode={activeConfig.colorMode ?? 'randomized'} colorMap={colorMap} scope={{ datasetNameFilter: activeConfig.datasetNameFilter, curveNameFilter: activeConfig.curveNameFilter, zoneDataset, zoneIds: activeConfig.zoneIds ?? [] }} /> : <div key={id} className="flex h-[470px] w-64 items-center justify-center rounded-[6px] bg-[#1c262b] text-xs text-text-secondary">Loading {wellNames[wellIds.indexOf(id)] ?? id}…</div>)}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-text-secondary">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px] bg-white" />Dashed white = log coverage union</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px] bg-[#0f766e]" />Stratigraphy</span>
          <span className="flex items-center gap-1.5"><Database size={12} />LAS opacity = valid samples</span>
          <span className="flex items-center gap-1.5"><Ruler size={12} />Depth axis bounded by all active datasets</span>
        </div>
      </div>
    </div>
  )
}

function colorModeLabel(mode: CoverageColorMode | undefined): string {
  if (mode === 'monochrome') return 'Monochrome bars'
  if (mode === 'coverage') return 'Coverage heatmap'
  return 'Randomized bars'
}
