import { Droplets } from 'lucide-react'
import type { PlotRegistration } from '../types'
import CapillaryPressurePlot from './CapillaryPressurePlot'
import CapillaryPressureProperties from './CapillaryPressureProperties'

export const CapillaryPressurePlotRegistration: PlotRegistration = {
  type: 'capillary_pressure',
  displayName: 'Capillary Pressure',
  description: 'Smart loader + visualizer for MICP, porous plate, and centrifuge capillary pressure data.',
  icon: Droplets,
  menuGroup: 'Analysis',
  component: CapillaryPressurePlot,
  propertiesComponent: CapillaryPressureProperties,
  defaultConfig: () => ({}),
  serialize: (config) => JSON.stringify(config ?? {}),
  deserialize: (data) => (typeof data === 'string' ? JSON.parse(data) : data),
  emits: ['values'],
  subscribes: ['wells'],
  node: {
    category: 'Visualization',
    color: 'var(--color-accentColor)',
    inputs: [{ id: 'well', name: 'Well', type: 'well', required: false, multiple: false }],
    outputs: [{ id: 'coverage', name: 'Capillary', type: 'table', required: false, multiple: false }],
    defaultCanvasTemplate: null,
    execute: async () => ({}),
    validate: () => ({ valid: true, errors: [] }),
  },
  agent: {
    description: 'Visualize capillary pressure (MICP/porous plate/centrifuge) raw data and plots.',
    examples: ['open capillary pressure visualizer'],
    parseIntent: () => ({}),
    describeState: () => 'Capillary Pressure visualizer',
  },
}