import { Layers } from 'lucide-react'
import type { WorkflowNodeRegistration } from './types'

/**
 * Polymorphic Vshale node (M5). Picks one of the registered backend methods
 * (linear / larionov_old / larionov_young / clavier / steiber) and supports
 * three zone-clipping modes. Emits a per-well `summary` (run_summary) that
 * the review node fans in.
 */
export const VshaleNode: WorkflowNodeRegistration = {
  type: 'vshale',
  displayName: 'VShale from Gamma Ray',
  description:
    'Computes Vshale from GR using a configurable equation. Honors scope interval for endpoint selection or output masking.',
  icon: Layers,
  category: 'Computation',
  kind: 'compute',
  color: 'var(--color-warning)',
  inputs: [
    { id: 'scope', name: 'Scope', type: 'scope', required: true, multiple: false },
  ],
  outputs: [
    { id: 'result', name: 'Result curve', type: 'curve_float', required: true, multiple: false },
    { id: 'summary', name: 'Run summary', type: 'run_summary', required: true, multiple: false },
  ],
  defaultConfig: {
    method: 'linear',
    curveName: 'Vsh_GR',
    writeEnabled: true,
    gr_min: null,
    gr_max: null,
    gr_min_source: 'p5',
    gr_max_source: 'p95',
    gr_min_manual: null,
    gr_max_manual: null,
    zone_clipping: 'endpoints_only',
  },
  configFields: [
    {
      key: 'method',
      label: 'Method',
      type: 'select',
      helpText: 'Vshale equation. Each method has its own default petrophysics SOP skill.',
      placeholder: null,
      required: true,
      defaultValue: 'linear',
      options: [
        { label: 'Linear (IGR)', value: 'linear' },
        { label: 'Larionov (older rocks)', value: 'larionov_old' },
        { label: 'Larionov (Tertiary / young)', value: 'larionov_young' },
        { label: 'Clavier', value: 'clavier' },
        { label: 'Steiber', value: 'steiber' },
      ],
    },
    {
      key: 'gr_min',
      label: 'GR min (clean)',
      type: 'number',
      helpText: 'Optional override. Empty = auto-pick P5 inside the scoped interval.',
      placeholder: 'Auto (P5)',
      required: false,
      defaultValue: null,
    },
    {
      key: 'gr_max',
      label: 'GR max (shale)',
      type: 'number',
      helpText: 'Optional override. Empty = auto-pick P95 inside the scoped interval.',
      placeholder: 'Auto (P95)',
      required: false,
      defaultValue: null,
    },
    {
      key: 'zone_clipping',
      label: 'Zone clipping',
      type: 'select',
      helpText:
        'endpoints_only: use the interval only for P5/P95. output_masked: also null out-of-zone samples. none: ignore the interval.',
      placeholder: null,
      required: true,
      defaultValue: 'endpoints_only',
      options: [
        { label: 'Endpoints only (default)', value: 'endpoints_only' },
        { label: 'Mask output to zone', value: 'output_masked' },
        { label: 'Ignore zone', value: 'none' },
      ],
    },
  ],
  inputBindings: {},
  customization: { config: true, inputBinding: false, outputNaming: true },
  defaultCanvasTemplate: null,
  scopeHints: {
    autoAttachScope: true,
    zoneModeDefault: 'full_dataset',
    requiredMeasurements: ['gamma_ray'],
    hintText: 'Scope resolves datasets that provide a gamma ray input.',
  },
}
