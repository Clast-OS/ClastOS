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
  const projectUnit = useProjectStore(s => s.activeProject?.unit_system) ?? 'm'
  const [curveMeta, setCurveMeta] = useState<CurveMeta | null>(null)
  const [statsLoading, setStatsLoading] = useState(false)
  const [wellInfo, setWellInfo] = useState<{ well_id: string; well_name: string; datasets: Array<{ id: string; name: string; curves: Array<{ curve_id: string }> }> } | null>(null)

  // Fetch well info for all project browser item types
  useEffect(() => {
    if (!context) return
    let wellId: string | undefined

    if (context.type === 'well') wellId = context.wellId
    else if (context.type === 'dataset') {
      // Need to find which well this dataset belongs to
      const wells = useProjectStore.getState().wells
      for (const w of wells) {
        if (w.datasets.some(d => d.id === context.datasetId)) {
          wellId = w.well_id
          break
        }
      }
    } else if (context.type === 'db_curve') {
      const wells = useProjectStore.getState().wells
      for (const w of wells) {
        for (const d of w.datasets) {
          if (d.curves.some(c => c.curve_id === context.curveId)) {
            wellId = w.well_id
            break
          }
        }
        if (wellId) break
      }
    }

    if (wellId) {
      fetchBackendJson<Array<{ well_id: string; well_name: string; datasets: Array<{ id: string; name: string; curves: Array<{ curve_id: string }> }> }>>('/projects/wells')
        .then(allWells => {
          const found = allWells.find(w => w.well_id === wellId)
          if (found) setWellInfo(found)
        })
        .catch(() => {})
    }
  }, [context])

  // Fetch curve metadata for db_curve type
  useEffect(() => {
    if (context?.type !== 'db_curve' || !wellInfo) return
    setStatsLoading(true)
    fetchBackendJson<CurveMeta[]>(`/curves?well_id=${wellInfo.well_id}`)
      .then(metas => {
        const found = metas.find(m => m.curve_id === context.curveId)
        if (found) setCurveMeta(found)
      })
      .catch(() => {})
      .finally(() => setStatsLoading(false))
  }, [context?.type, context?.type === 'db_curve' && (context as any)?.curveId, wellInfo?.well_id])

  // Build inspector objects from context
  let projectCurve: ProjectCurveInspector | null = null
  let projectDataset: ProjectDatasetInspector | null = null
  let projectWell: ProjectWellInspector | null = null

  if (context?.type === 'well' && wellInfo) {
    projectWell = {
      wellId: context.wellId,
      wellName: wellInfo.well_name,
      datasetCount: wellInfo.datasets.length,
      curveCount: wellInfo.datasets.reduce((t, d) => t + d.curves.length, 0),
      unitSystem: projectUnit as 'ft' | 'm' | undefined,
    }
  }

  if (context?.type === 'dataset' && wellInfo) {
    const ds = wellInfo.datasets.find(d => d.id === context.datasetId)
    if (ds) {
      projectDataset = {
        datasetId: context.datasetId,
        datasetName: ds.name,
        wellId: wellInfo.well_id,
        wellName: wellInfo.well_name,
        curveCount: ds.curves.length,
      }
    }
  }

  if (context?.type === 'db_curve' && wellInfo && curveMeta) {
    const ds = wellInfo.datasets.find(d => d.curves.some(c => c.curve_id === context.curveId))
    projectCurve = {
      curveId: context.curveId,
      curveName: curveMeta.name,
      wellId: wellInfo.well_id,
      wellName: wellInfo.well_name,
      datasetName: ds?.name,
      unit: curveMeta.unit ?? projectUnit,
      pointCount: curveMeta.point_count,
      depthFrom: curveMeta.depth_from,
      depthTo: curveMeta.depth_to,
      minValue: curveMeta.min_value,
      maxValue: curveMeta.max_value,
      meanValue: curveMeta.mean_value,
      statsLoading,
      category: curveMeta.curve_type ?? 'float',
    }
  }

  if (!projectCurve && !projectDataset && !projectWell) {
    return (
      <div className="p-4 text-xs text-slate-600 text-center">
        Loading project data...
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
