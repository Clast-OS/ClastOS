import { ScatterChart } from 'lucide-react'
import type { WorkflowNodeRegistration } from './types'

export const WORKFLOW_CROSSPLOT_NODE_TYPE = 'plot_crossplot'

export const CrossplotNode: WorkflowNodeRegistration = {
  type: WORKFLOW_CROSSPLOT_NODE_TYPE,
  displayName: 'Crossplot',
  description: 'Opens a Crossplot view from connected X and Y curve inputs.',
  icon: ScatterChart,
  category: 'Plot',
  kind: 'view',
  color: 'var(--color-warning)',
  inputs: [
    { id: 'x', name: 'X curve', type: 'curve_float', required: true, multiple: false },
    { id: 'y', name: 'Y curve', type: 'curve_float', required: true, multiple: false },
  ],
  outputs: [],
  defaultConfig: {
    nodeLabel: 'Crossplot',
    xAxisTerm: '',
    yAxisTerm: '',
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
    hintText: 'Connect X and Y curve outputs. Scope outputs can feed either axis to seed the plot.',
  },
}
