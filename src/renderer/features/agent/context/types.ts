export type SnapshotSource = 'passive' | 'send_atomic'

export interface TrackScaleSnapshot {
  curve_id: string
  curve_name: string | null
  min: number
  max: number
  unit: string | null
  scale_type: 'linear' | 'log'
  reversed: boolean
}

export interface UIStateSnapshot {
  snapshot_version: 1
  snapshot_id: string
  created_at: string
  source: SnapshotSource
  project_context: {
    project_id: string | null
    active_project_name: string | null
    working_directory: string | null
    unit_system: 'ft' | 'm' | null
    active_view: string | null
  }
  active_hierarchy: {
    well_id: string | null
    well_name: string | null
    dataset_id: string | null
    selected_zone_id: string | null
    selected_curve_id: string | null
    selected_curve_name: string | null
    selected_workflow_node_id: string | null
    canvas_id: string | null
  }
  viewport_state: {
    active_canvas_id: string | null
    visible_curve_ids: string[]
    track_scales: Record<string, TrackScaleSnapshot>
    depth_range: { top: number | null; base: number | null; unit: string | null }
  }
  selection_context: {
    active_workflow_id: string | null
    selected_node_id: string | null
    properties_type: string | null
    properties_target_id: string | null
    selected_depth_range: { top: number | null; base: number | null; unit: string | null; source: string | null }
  }
  app_lifecycle: { is_dirty: boolean; pending_edits_exist: boolean }
}
