import { MoveVertical } from 'lucide-react'
import type { WorkflowNodeRegistration } from './types'

export const WORKFLOW_DEPTH_ALIGN_NODE_TYPE = 'plot_depth_align'

export const DepthAlignNode: WorkflowNodeRegistration = {
  type: WORKFLOW_DEPTH_ALIGN_NODE_TYPE,
  displayName: 'Depth Alignment',
  description: 'Opens the Depth Alignment view: pick a reference and a target curve, add tie points, and save the aligned target as a new curve.',
  icon: MoveVertical,
  category: 'Plot',
  kind: 'view',
  color: 'var(--color-warning)',
  inputs: [
    { id: 'reference', name: 'Reference curve', type: 'curve_float', required: false, multiple: false },
    { id: 'target', name: 'Target curve', type: 'curve_float', required: false, multiple: false },
  ],
  outputs: [],
  defaultConfig: {
    nodeLabel: 'Depth Alignment',
    referenceCurveId: '',
    referenceCurveName: '',
    targetCurveId: '',
    targetCurveName: '',
    selection: {
      well_ids: [],
      dataset_ids: [],
      curve_ids: [],
      interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] },
    },
    requirement: null,
  },
  configFields: [],
  inputBindings: {},
  customization: { config: true, inputBinding: false, outputNaming: false },
  defaultCanvasTemplate: null,
  scopeHints: {
    autoAttachScope: true,
    hintText: 'Connect a Scope to narrow wells and datasets, then pick the reference and target curves.',
  },
}
