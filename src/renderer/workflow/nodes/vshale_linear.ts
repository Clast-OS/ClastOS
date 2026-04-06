import { Layers } from 'lucide-react'
import type { WorkflowNodeRegistration } from './types'

export const VshaleLinearNode: WorkflowNodeRegistration = {
  type: 'vshale_linear',
  displayName: 'Vshale Linear',
  description: 'Volume of shale from GR using linear method',
  icon: Layers,
  category: 'Computation',
  kind: 'compute',
  color: '#F59E0B',
  inputs: [
    { id: 'gr_curve', name: 'GR Curve', type: 'curve_float', required: true, multiple: false },
  ],
  outputs: [
    { id: 'vsh_curve', name: 'VSH', type: 'curve_float', required: false, multiple: false },
  ],
  defaultConfig: { gr_curve: '', gr_min: null, gr_max: null },
  configFields: [
    { key: 'gr_curve', label: 'GR curve', type: 'curve', helpText: 'Curve id or auto-mapped project curve.', placeholder: 'Auto-map from GR aliases', required: true, defaultValue: '' },
    { key: 'gr_min', label: 'GR min', type: 'number', helpText: 'Leave empty to auto-detect low percentile.', placeholder: 'Auto', required: false, defaultValue: null },
    { key: 'gr_max', label: 'GR max', type: 'number', helpText: 'Leave empty to auto-detect high percentile.', placeholder: 'Auto', required: false, defaultValue: null },
  ],
  inputBindings: {
    gr_curve: {
      mode: 'curve_match',
      aliases: ['GR', 'GAMMA', 'GAMMA RAY', 'SGR', 'CGR'],
      curveNames: ['GR', 'SGR', 'CGR', 'GAMMA_RAY'],
      quantityTypes: ['gamma_ray'],
    },
  },
  customization: { config: true, inputBinding: true, outputNaming: false },
  defaultCanvasTemplate: null,
}
