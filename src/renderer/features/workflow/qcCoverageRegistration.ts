import { Flag } from 'lucide-react'
import type { PlotRegistration } from '../types'
import { QcCoverageProperties, QcCoverageView } from './editor/components/QcCoverageView'

export const QcCoveragePlotRegistration: PlotRegistration = {
  type: 'qc_coverage',
  displayName: 'QC Audit Coverage',
  description: 'Visual QC audit report: valid-sample coverage per curve with black outlier flags.',
  icon: Flag,
  menuGroup: 'Analysis',
  component: QcCoverageView,
  propertiesComponent: QcCoverageProperties,
  defaultConfig: () => ({ curves: [], title: 'QC Audit' }),
  serialize: (config) => JSON.stringify(config),
  deserialize: (data) => JSON.parse(data as string),
  emits: [],
  subscribes: [],
  node: {
    category: 'QC',
    color: 'var(--color-warning)',
    inputs: [],
    outputs: [],
    defaultCanvasTemplate: null,
    execute: async () => ({}),
    validate: () => ({ valid: true, errors: [] }),
  },
  agent: {
    description: 'Visual QC audit coverage opened from a workflow QC Audit node.',
    examples: ['show the QC audit coverage'],
    parseIntent: () => ({}),
    describeState: (config) => {
      const state = config as { title?: string; curves?: unknown[] };
      return `QC Audit Coverage: ${state.title ?? 'QC Audit'} (${Array.isArray(state.curves) ? state.curves.length : 0} curves)`;
    },
  },
}
