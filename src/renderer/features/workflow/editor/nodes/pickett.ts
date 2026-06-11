import { CrossplotNode } from './crossplot';
import type { WorkflowNodeRegistration } from './types';

export const WORKFLOW_PICKETT_NODE_TYPE = 'plot_pickett';

export const PickettPlotNode: WorkflowNodeRegistration = {
  ...CrossplotNode,
  type: WORKFLOW_PICKETT_NODE_TYPE,
  displayName: 'Pickett Plot',
  description: 'Opens a log-log Pickett plot with Archie water saturation reference lines.',
  inputs: [
    { id: 'x', name: 'R_t curve', type: 'curve_float', required: true, multiple: false },
    { id: 'y', name: 'Porosity curve', type: 'curve_float', required: true, multiple: false },
  ],
  defaultConfig: {
    ...CrossplotNode.defaultConfig,
    nodeLabel: 'Pickett Plot',
    xAxisTerm: 'deep_resistivity',
    yAxisTerm: 'porosity',
    xLog: true,
    yLog: true,
    xMin: 0.2,
    xMax: 2000,
    yMin: null,
    yMax: null,
    showMineralLines: false,
    pickettEnabled: true,
    pickettRw: 0.1,
    pickettA: 1,
    pickettM: 2,
    pickettN: 2,
  },
  scopeHints: {
    ...CrossplotNode.scopeHints,
    requiredMeasurements: ['deep_resistivity', 'neutron_porosity', 'porosity', 'effective_porosity'],
    hintText: 'Scope resolves true resistivity and porosity curves for the Pickett plot.',
  },
};
