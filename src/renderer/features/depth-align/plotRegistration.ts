import { MoveVertical } from 'lucide-react'
import type { PlotRegistration } from '../types'
import DepthAlignPlot from './DepthAlignPlot'
import DepthAlignProperties from './DepthAlignProperties'

export const DepthAlignPlotRegistration: PlotRegistration = {
  type: 'depth_align',
  displayName: 'Depth Alignment',
  description: 'Manual tie-point depth alignment of a target log against a reference log, with live warped preview.',
  icon: MoveVertical,
  menuGroup: 'Analysis',
  component: DepthAlignPlot,
  propertiesComponent: DepthAlignProperties,
  defaultConfig: () => ({ anchors: [], reference: null, target: null }),
  serialize: (config) => JSON.stringify(config),
  deserialize: (data) => JSON.parse(data as string),
  emits: ['depths'],
  subscribes: ['wells'],
  node: {
    category: 'QC',
    color: 'var(--color-accentColor)',
    inputs: [
      { id: 'well', name: 'Well', type: 'well', required: true, multiple: false },
      { id: 'reference', name: 'Reference curve', type: 'curve_float', required: true, multiple: false },
      { id: 'target', name: 'Target curve', type: 'curve_float', required: true, multiple: false },
    ],
    outputs: [{ id: 'aligned', name: 'Aligned curve', type: 'curve_float', required: false, multiple: false }],
    defaultCanvasTemplate: null,
    execute: async () => ({}),
    validate: () => ({ valid: true, errors: [] }),
  },
  agent: {
    description: 'Manual depth alignment: tie points map target depths onto reference depths; saving writes the warped target as a new curve.',
    examples: ['align GR from MWD to the wireline GR', 'open depth alignment for well WP-1'],
    parseIntent: () => ({}),
    describeState: (config) => {
      const state = config as { reference?: { curveName?: string } | null; target?: { curveName?: string } | null; anchors?: unknown[] }
      return `Depth Alignment: reference=${state.reference?.curveName ?? 'none'} target=${state.target?.curveName ?? 'none'} tie_points=${state.anchors?.length ?? 0}`
    },
  },
}
