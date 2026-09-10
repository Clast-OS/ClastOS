import { ScatterChart } from 'lucide-react'
import type { PlotRegistration } from '../types'
import { CROSSPLOT_STORE_DEFAULTS } from '../../features/crossplot/crossplotStore.defaults'
import CrossplotPlotComponent from './CrossplotPlotComponent'
import CrossplotProperties from './CrossplotProperties'

export const CrossplotPlot: PlotRegistration = {
  type: 'crossplot',
  displayName: 'Crossplot',
  description: 'X-Y scatter for curve analysis',
  icon: ScatterChart,
  menuGroup: 'Analysis',

  component: CrossplotPlotComponent,
  propertiesComponent: CrossplotProperties,
  defaultConfig: () => CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Crossplot'),
  serialize: (c) => JSON.stringify(c),
  deserialize: (d) => JSON.parse(d as string),

  emits: ['depths', 'values'],
  subscribes: ['depths', 'wells'],

  node: {
    category: 'Visualization',
    color: 'var(--color-accentColor)',
    inputs: [
      { id: 'well', name: 'Well', type: 'well', required: true, multiple: true },
      { id: 'x_curve', name: 'X Axis', type: 'curve_float', required: true, multiple: false },
      { id: 'y_curve', name: 'Y Axis', type: 'curve_float', required: true, multiple: false },
      { id: 'depth_selection', name: 'Depth filter', type: 'depth_selection', required: false, multiple: false },
    ],
    outputs: [
      { id: 'depth_selection', name: 'Selected points', type: 'depth_selection', required: false, multiple: false },
      { id: 'trendline_model', name: 'Trendline model', type: 'model', required: false, multiple: false },
    ],
    defaultCanvasTemplate: null,
    execute: async () => ({}),
    validate: () => ({ valid: true, errors: [] }),
  },

  agent: {
    description: 'X-Y scatter plot for petrophysical analysis. Supports multi-well overlays, filters, trendlines, and facies picking.',
    examples: ['show NEU vs DEN crossplot', 'plot neutron density for Brent formation', 'open a crossplot colored by depth'],
    parseIntent: () => ({}),
    describeState: (config) => {
      const c = config as { xCurve: string | null; yCurve: string | null; datasets: unknown[] }
      return `Crossplot: X=${c.xCurve ?? 'none'} Y=${c.yCurve ?? 'none'} wells=${c.datasets.length}`
    },
  },
}
