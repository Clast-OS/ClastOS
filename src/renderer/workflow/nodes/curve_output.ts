import { Save } from 'lucide-react'
import type { WorkflowNodeRegistration } from './types'

export const CurveOutputNode: WorkflowNodeRegistration = {
  type: 'curve_output',
  displayName: 'Curve Output',
  description: 'Writes computed curves to project datasets using node output policy.',
  icon: Save,
  category: 'Output',
  kind: 'output',
  color: '#14B8A6',
  inputs: [
    { id: 'well', name: 'Well', type: 'well', required: false, multiple: false },
    { id: 'curve', name: 'Curve', type: 'curve_float', required: true, multiple: false },
  ],
  outputs: [
    { id: 'well_out', name: 'Well', type: 'well', required: false, multiple: false },
    { id: 'curve_out', name: 'Saved Curve', type: 'curve_float', required: false, multiple: false },
  ],
  defaultConfig: { curveName: 'VSH', writeEnabled: true },
  configFields: [
    { key: 'curveName', label: 'Curve name', type: 'text', helpText: 'Mnemonic used when saving the output curve.', placeholder: 'VSH', required: true, defaultValue: 'VSH' },
    { key: 'writeEnabled', label: 'Write to project', type: 'toggle', helpText: 'Allows this node to act as a save step in the workflow.', placeholder: null, required: false, defaultValue: true },
  ],
  inputBindings: {},
  customization: { config: true, inputBinding: false, outputNaming: true },
  defaultCanvasTemplate: null,
}
