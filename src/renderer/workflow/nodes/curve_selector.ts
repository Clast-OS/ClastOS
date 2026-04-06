import { Binary } from 'lucide-react'
import type { WorkflowNodeRegistration } from './types'

export const CurveSelectorNode: WorkflowNodeRegistration = {
  type: 'curve_selector',
  displayName: 'Curve Selector',
  description: 'Selects a curve explicitly for downstream compute or view nodes.',
  icon: Binary,
  category: 'Selection',
  kind: 'selection',
  color: '#0EA5E9',
  inputs: [{ id: 'well', name: 'Well', type: 'well', required: false, multiple: false }],
  outputs: [{ id: 'curve', name: 'Curve', type: 'curve_float', required: true, multiple: false }],
  defaultConfig: { curveId: '', preferredAliases: '', preferredNames: '', quantityType: '' },
  configFields: [
    { key: 'curveId', label: 'Curve id', type: 'curve', helpText: 'Manual curve selection for this workflow edge.', placeholder: 'Select or paste curve id', required: false, defaultValue: '' },
    { key: 'preferredAliases', label: 'Preferred aliases', type: 'text', helpText: 'Comma-separated aliases to help future auto-matching.', placeholder: 'GR, SGR, CGR', required: false, defaultValue: '' },
    { key: 'preferredNames', label: 'Preferred names', type: 'text', helpText: 'Comma-separated curve names or mnemonics.', placeholder: 'Gamma Ray, GR', required: false, defaultValue: '' },
    { key: 'quantityType', label: 'Quantity type', type: 'text', helpText: 'Optional PWLS / quantity-type hint.', placeholder: 'gamma_ray', required: false, defaultValue: '' },
  ],
  inputBindings: {},
  customization: { config: true, inputBinding: false, outputNaming: false },
  defaultCanvasTemplate: null,
}
