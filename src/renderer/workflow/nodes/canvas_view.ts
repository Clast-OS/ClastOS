import { PanelsTopLeft } from 'lucide-react'
import type { WorkflowNodeRegistration } from './types'

export const CanvasViewNode: WorkflowNodeRegistration = {
  type: 'canvas_view',
  displayName: 'Canvas View',
  description: 'Configures how workflow results should be shown on a well canvas.',
  icon: PanelsTopLeft,
  category: 'Visualization',
  kind: 'view',
  color: '#6366F1',
  inputs: [
    { id: 'well', name: 'Well', type: 'well', required: false, multiple: false },
    { id: 'reference_curve', name: 'Reference Curve', type: 'curve_float', required: false, multiple: false },
    { id: 'result_curve', name: 'Result Curve', type: 'curve_float', required: true, multiple: false },
  ],
  outputs: [],
  defaultConfig: { canvasMode: 'new_canvas', canvasName: '', includeReference: true },
  configFields: [
    { key: 'canvasMode', label: 'Canvas mode', type: 'select', helpText: 'Open a new canvas or reuse the current workflow canvas.', placeholder: null, required: true, defaultValue: 'new_canvas', options: [{ label: 'New canvas', value: 'new_canvas' }, { label: 'Reuse current canvas', value: 'reuse_current' }] },
    { key: 'canvasName', label: 'Canvas name', type: 'text', helpText: 'Optional title for the result canvas.', placeholder: 'Vshale Review', required: false, defaultValue: '' },
    { key: 'includeReference', label: 'Include reference curve', type: 'toggle', helpText: 'Show the input/reference curve beside the result when available.', placeholder: null, required: false, defaultValue: true },
  ],
  inputBindings: {},
  customization: { config: true, inputBinding: false, outputNaming: false },
  defaultCanvasTemplate: null,
}
