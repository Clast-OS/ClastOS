import { Droplets } from 'lucide-react'
import type { WorkflowNodeRegistration } from './types'

/**
 * PHIT from Density-Neutron (Bateman-Konen 1977). Pairs bulk density
 * with neutron porosity per well (density depths are the backbone,
 * neutron pairs by nearest depth within tolerance) and emits total
 * crossplot porosity plus apparent matrix density for lithology ID.
 */
export const PhitNode: WorkflowNodeRegistration = {
  type: 'phit',
  displayName: 'PHIT from Density-Neutron',
  description:
    'Computes total crossplot porosity (PHIT) and apparent matrix density (RHO_MA_A) from density + neutron via Bateman-Konen pseudo-minerals. Handles gas and shaly branches without a matrix preset.',
  icon: Droplets,
  category: 'Computation',
  kind: 'compute',
  color: 'var(--color-warning)',
  inputs: [
    { id: 'scope', name: 'Scope', type: 'scope', required: true, multiple: false },
  ],
  outputs: [
    { id: 'result', name: 'PHIT curve', type: 'curve_float', required: true, multiple: false },
    { id: 'matrix_density', name: 'Matrix density curve', type: 'curve_float', required: true, multiple: false },
    { id: 'summary', name: 'Run summary', type: 'run_summary', required: true, multiple: false },
  ],
  defaultConfig: {
    rhoMf: 1.0,
    densityFeature: 'bulk_density',
    neutronFeature: 'neutron_porosity',
    curveName: 'PHIT_DN',
    matrixCurveName: 'RHOMA_DN',
    writeEnabled: true,
    depthTolerance: 0.01,
  },
  configFields: [
    {
      key: 'rhoMf',
      label: 'Mud filtrate density (g/cc)',
      type: 'number',
      helpText: 'Filtrate density used for the density-porosity transform and matrix back-calculation.',
      placeholder: '1.0',
      required: true,
      defaultValue: 1.0,
    },
    {
      key: 'densityFeature',
      label: 'Density feature',
      type: 'text',
      helpText: 'Measurement or mnemonic for bulk density, such as bulk_density, DEN, or RHOB.',
      placeholder: 'e.g. bulk_density',
      required: true,
      defaultValue: 'bulk_density',
    },
    {
      key: 'neutronFeature',
      label: 'Neutron feature',
      type: 'text',
      helpText: 'Measurement or mnemonic for neutron porosity in limestone units (decimal), such as neutron_porosity, NEU, or NPHI.',
      placeholder: 'e.g. neutron_porosity',
      required: true,
      defaultValue: 'neutron_porosity',
    },
    {
      key: 'curveName',
      label: 'PHIT curve name',
      type: 'text',
      helpText: 'Output name for total porosity. Empty falls back to PHIT_DN.',
      placeholder: 'PHIT_DN',
      required: false,
      defaultValue: 'PHIT_DN',
    },
    {
      key: 'matrixCurveName',
      label: 'Matrix density curve name',
      type: 'text',
      helpText: 'Output name for apparent matrix density. Empty falls back to RHOMA_DN.',
      placeholder: 'RHOMA_DN',
      required: false,
      defaultValue: 'RHOMA_DN',
    },
    {
      key: 'depthTolerance',
      label: 'Depth tolerance',
      type: 'number',
      helpText: 'Nearest-depth tolerance in project depth units for density-neutron pairing.',
      placeholder: '0.01',
      required: true,
      defaultValue: 0.01,
    },
  ],
  inputBindings: {},
  customization: { config: true, inputBinding: false, outputNaming: true },
  defaultCanvasTemplate: null,
  scopeHints: {
    autoAttachScope: true,
    zoneModeDefault: 'full_dataset',
    requiredMeasurements: ['bulk_density', 'neutron_porosity'],
    hintText: 'Scope resolves datasets that provide bulk density and neutron porosity inputs.',
  },
}
