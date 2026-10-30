import { Waves } from 'lucide-react'

import type { PlotRegistration } from '../types'
import SonicLabProperties from './SonicLabProperties'
import SonicLabView from './SonicLabView'
import { readConfig } from './types'

export const SonicLabPlotRegistration: PlotRegistration = {
  type: 'sonic_lab',
  displayName: 'Sonic Processing Lab',
  description:
    'Open acoustic waveforms from a DLIS file or a dataset already loaded in the project, inspect the gather, and run slowness-time-coherence processing with receiver and transmitter modes.',
  icon: Waves,
  menuGroup: 'Analysis',
  component: SonicLabView,
  propertiesComponent: SonicLabProperties,
  defaultConfig: () => ({
    sourceKind: 'database',
    fileId: null,
    tempId: null,
    datasetId: null,
    frame: '60B',
    waveformChannel: 'WFA3_MONO',
    depthChannel: null,
    mode: 'RT',
    params: {},
    panelGamma: 1.8,
    writeCurves: true,
    datasetName: 'Sonic STC',
    depthWindow: null,
  }),
  serialize: (config) => JSON.stringify(config ?? {}),
  deserialize: (data) => (typeof data === 'string' ? JSON.parse(data) : data),
  emits: ['values'],
  subscribes: ['wells'],
  node: {
    category: 'Visualization',
    color: 'var(--color-accentColor)',
    inputs: [{ id: 'well', name: 'Well', type: 'well', required: false, multiple: false }],
    outputs: [
      { id: 'slowness', name: 'P slowness', type: 'curve_float', required: false, multiple: false },
      { id: 'coherence', name: 'Coherence', type: 'curve_float', required: false, multiple: false },
    ],
    defaultCanvasTemplate: null,
    execute: async () => ({}),
    validate: () => ({ valid: true, errors: [] }),
  },
  agent: {
    description:
      'Open the Sonic Processing Lab on a SonicScanner DLIS or on waveforms already loaded in the project, then compute STC slowness picks.',
    examples: [
      'Open the sonic lab',
      'Process the acoustic waveforms for this well',
      'Run STC on the waveforms already loaded in the database',
    ],
    parseIntent: () => ({}),
    describeState: (config) => {
      const parsed = readConfig(config)
      const source =
        parsed.sourceKind === 'database'
          ? `dataset ${parsed.datasetId ?? 'none'} · channel ${parsed.waveformChannel ?? 'none'}`
          : `file ${parsed.fileId ?? parsed.tempId ?? 'none'}`
      return `Sonic Lab · ${parsed.mode} mode · ${source}`
    },
  },
}
