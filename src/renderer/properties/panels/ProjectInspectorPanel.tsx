import { useEffect, useState } from 'react'
import type { PropertiesContext } from '../types'
import { fetchBackendJson } from '../../lib/backendClient'
import { useProjectStore } from '../../shared/stores/projectStore'
import ProjectInspectorSection from '../../features/canvas-engine/ProjectInspectorSection'
import type { ProjectCurveInspector, ProjectDatasetInspector, ProjectWellInspector } from '../../features/canvas-engine/PropertiesPanel'

interface CurveMeta {
  curve_id: string
  name: string
  unit?: string
  curve_type?: string
  point_count?: number
  depth_from?: number
  depth_to?: number
  min_value?: number
  max_value?: number
  mean_value?: number
}

export default function ProjectInspectorPanel({ context }: { context: PropertiesContext }) {
  const wells = useProjectStore(s => s.wells)
  const projectUnit = useProjectStore(s => s.activeProject?.unit_system) ?? 'm'
  const [curveMeta, setCurveMeta] = useState<CurveMeta | null>(null)
  const [statsLoading, setStatsLoading] = useState(false)

  // Find well/dataset/curve from project store
  const well = context?.type === 'well'
    ? wells.find(w => w.well_id === context.wellId) ?? null
    : context?.type === 'dataset'
      ? wells.find(w => w.datasets.some(d => d.id === context.datasetId)) ?? null
      : context?.type === 'db_curve'
        ? wells.find(w => w.datasets.some(d => d.curves.some(c => c.curve_id === context.curveId))) ?? null
        : null

  const dataset = well && context?.type === 'dataset'
    ? well.datasets.find(d => d.id === context.datasetId) ?? null
    : null

  const curve = well && context?.type === 'db_curve'
    ? well.datasets.flatMap(d => d.curves).find(c => c.curve_id === context.curveId) ?? null
    : null

  // Fetch curve metadata for db_curve type
  useEffect(() => {
    if (context?.type !== 'db_curve' || !well) return
    setStatsLoading(true)
    fetchBackendJson<CurveMeta[]>(`/curves?well_id=${well.well_id}`)
      .then(metas => {
        const found = metas.find(m => m.curve_id === context.curveId)
        if (found) setCurveMeta(found)
      })
      .catch(() => {})
      .finally(() => setStatsLoading(false))
  }, [context?.type, context?.type === 'db_curve' ? context.curveId : undefined, well?.well_id])

  // Build inspector objects
  let projectCurve: ProjectCurveInspector | null = null
  let projectDataset: ProjectDatasetInspector | null = null
  let projectWell: ProjectWellInspector | null = null

  if (context?.type === 'well' && well) {
    projectWell = {
      wellId: well.well_id,
      wellName: well.well_name,
      datasetCount: well.datasets.length,
      curveCount: well.datasets.reduce((t, d) => t + d.curves.length, 0),
      unitSystem: projectUnit as 'ft' | 'm' | undefined,
    }
  }

  if (context?.type === 'dataset' && well && dataset) {
    projectDataset = {
      datasetId: context.datasetId,
      datasetName: dataset.name,
      wellId: well.well_id,
      wellName: well.well_name,
      curveCount: dataset.curves.length,
    }
  }

  if (context?.type === 'db_curve' && well && curve) {
    projectCurve = {
      curveId: context.curveId,
      curveName: curve.name,
      wellId: well.well_id,
      wellName: well.well_name,
      datasetName: dataset?.name,
      unit: curveMeta?.unit ?? projectUnit,
      pointCount: curveMeta?.point_count ?? curve.point_count,
      depthFrom: curveMeta?.depth_from,
      depthTo: curveMeta?.depth_to,
      minValue: curveMeta?.min_value,
      maxValue: curveMeta?.max_value,
      meanValue: curveMeta?.mean_value,
      statsLoading,
      category: curveMeta?.curve_type ?? curve.curve_type,
    }
  }

  if (!projectCurve && !projectDataset && !projectWell) {
    return (
      <div className="p-4 text-xs text-slate-600 text-center">
        No data available
      </div>
    )
  }

  return (
    <ProjectInspectorSection
      projectCurve={projectCurve}
      projectDataset={projectDataset}
      projectWell={projectWell}
    />
  )
}
