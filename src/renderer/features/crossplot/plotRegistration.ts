import { ScatterChart } from 'lucide-react'
import AnalysisView from '../../views/AnalysisView'
import { CROSSPLOT_STORE_DEFAULTS } from './crossplotStore.defaults'
import CrossplotPropertiesPanel from './components/CrossplotPropertiesPanel'
import type { PlotRegistration } from '../types'

export const CrossplotPlot: PlotRegistration = {
  type: 'crossplot',
  displayName: 'Crossplot',
  description: 'X-Y scatter for curve analysis',
  icon: ScatterChart,
  menuGroup: 'Analysis',
  component: AnalysisView,
  propertiesComponent: CrossplotPropertiesPanel,
  defaultConfig: () => CROSSPLOT_STORE_DEFAULTS.createDefaultChart('Crossplot'),
  serialize: (config) => JSON.stringify(config),
  deserialize: (data) => JSON.parse(data as string),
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
      const crossplot = config as { xCurve: string | null; yCurve: string | null; datasets: unknown[] }
      return `Crossplot: X=${crossplot.xCurve ?? 'none'} Y=${crossplot.yCurve ?? 'none'} wells=${crossplot.datasets.length}`
    },
  },
}
