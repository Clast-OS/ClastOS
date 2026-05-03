import { BarChart2 } from 'lucide-react'
import type { PlotRegistration } from '../types'
import WellCanvasPlotComponent from './WellCanvasPlotComponent'
import WellCanvasProperties from './WellCanvasProperties'

export const WellCanvasPlot: PlotRegistration = {
  type: 'well_canvas',
  displayName: 'Well Canvas',
  description: 'Vertical well log display',
  icon: BarChart2,
  menuGroup: 'Logs',

  component: WellCanvasPlotComponent,
  propertiesComponent: WellCanvasProperties,
  defaultConfig: () => ({ canvasId: null }),
  serialize: (c) => JSON.stringify(c),
  deserialize: (d) => JSON.parse(d as string),

  emits: ['depths'],
  subscribes: ['depths'],

  node: {
    category: 'Visualization',
    color: 'var(--color-success)',
    inputs: [
      { id: 'well', name: 'Well', type: 'well', required: true, multiple: false },
      { id: 'depth_selection', name: 'Highlight depths', type: 'depth_selection', required: false, multiple: false },
    ],
    outputs: [
      { id: 'well', name: 'Well', type: 'well', required: true, multiple: false },
      { id: 'depth_selection', name: 'Selected interval', type: 'depth_selection', required: false, multiple: false },
    ],
    defaultCanvasTemplate: null,
    execute: async () => ({}),
    validate: () => ({ valid: true, errors: [] }),
  },

  agent: {
    description: 'Interactive vertical log display showing depth-indexed curves such as GR, resistivity, density, neutron, and sonic.',
    examples: ['show logs for well 15/9-19', 'open a log display for the Brent interval', 'display GR and resistivity for this well'],
    parseIntent: () => ({}),
    describeState: (config) => `Well Canvas showing canvas ${(config as { canvasId: string | null }).canvasId ?? 'none'}`,
  },
}
