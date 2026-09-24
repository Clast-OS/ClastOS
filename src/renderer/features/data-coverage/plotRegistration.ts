import { ChartNoAxesColumnIncreasing } from 'lucide-react'
import type { PlotRegistration } from '../types'
import DataCoveragePlot from './DataCoveragePlot'
import DataCoverageProperties from './DataCoverageProperties'

export const DataCoveragePlotRegistration: PlotRegistration = {
  type: 'data_coverage',
  displayName: 'Data Coverage',
  description: 'Per-well vertical coverage view for curves, validity, and formation tops.',
  icon: ChartNoAxesColumnIncreasing,
  menuGroup: 'Analysis',
  component: DataCoveragePlot,
  propertiesComponent: DataCoverageProperties,
  defaultConfig: () => ({ wellId: null, wellName: null, colorMode: 'randomized' }),
  serialize: (config) => JSON.stringify(config),
  deserialize: (data) => JSON.parse(data as string),
  emits: ['values'],
  subscribes: ['wells'],
  node: {
    category: 'Visualization',
    color: 'var(--color-accentColor)',
    inputs: [{ id: 'well', name: 'Well', type: 'well', required: true, multiple: false }],
    outputs: [{ id: 'coverage', name: 'Coverage', type: 'table', required: false, multiple: false }],
    defaultCanvasTemplate: null,
    execute: async () => ({}),
    validate: () => ({ valid: true, errors: [] }),
  },
  agent: {
    description: 'Vertical per-well view of curve depth coverage, valid samples, and formation tops.',
    examples: ['show data coverage for the selected well', 'open the coverage pane for Well A'],
    parseIntent: () => ({}),
    describeState: (config) => {
      const coverage = config as { wellName?: string | null; colorMode?: string }
      return `Data Coverage: well=${coverage.wellName ?? 'none'} colors=${coverage.colorMode ?? 'randomized'}`
    },
  },
}
