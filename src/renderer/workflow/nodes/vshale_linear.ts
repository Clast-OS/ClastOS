import { Layers } from 'lucide-react'
import type { WorkflowNodeRegistration } from './types'

export const VshaleLinearNode: WorkflowNodeRegistration = {
  type: 'vshale_linear',
  displayName: 'Vshale Linear',
  description: 'Volume of shale from GR using linear method',
  icon: Layers,
  category: 'Computation',
  color: '#F59E0B',
  inputs: [
    { id: 'gr_curve', name: 'GR Curve', type: 'curve_float', required: true, multiple: false },
  ],
  outputs: [
    { id: 'vsh_curve', name: 'VSH', type: 'curve_float', required: false, multiple: false },
  ],
  defaultConfig: { gr_curve: '', gr_min: null, gr_max: null },
}
