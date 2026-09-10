import { ChartColumn } from 'lucide-react';

import type { PlotRegistration } from '../types';
import { createDefaultHistogramConfig } from './histogramConfig';
import HistogramView from './HistogramView';
import HistogramPropertiesPanel from './components/HistogramPropertiesPanel';

export const HistogramPlot: PlotRegistration = {
  type: 'histogram',
  displayName: 'Histogram',
  description: 'Single-variable distribution plot derived from crossplot.',
  icon: ChartColumn,
  menuGroup: 'Analysis',
  component: HistogramView,
  propertiesComponent: HistogramPropertiesPanel,
  defaultConfig: createDefaultHistogramConfig,
  serialize: (config) => JSON.stringify(config),
  deserialize: (data) => JSON.parse(data as string),
  emits: ['values'],
  subscribes: ['wells'],
  node: {
    category: 'Visualization',
    color: 'var(--color-accentColor)',
    inputs: [
      { id: 'well', name: 'Well', type: 'well', required: true, multiple: true },
      { id: 'value_curve', name: 'Value Curve', type: 'curve_float', required: true, multiple: false },
    ],
    outputs: [
      { id: 'value_distribution', name: 'Distribution', type: 'table', required: false, multiple: false },
    ],
    defaultCanvasTemplate: null,
    execute: async () => ({}),
    validate: () => ({ valid: true, errors: [] }),
  },
  agent: {
    description: 'Histogram view for a single resolved curve across one or more wells.',
    examples: ['show a GR histogram', 'open neutron porosity histogram for selected wells'],
    parseIntent: () => ({}),
    describeState: (config) => {
      const histogram = config as { curve: { curveName: string } | null; datasets: unknown[] };
      return `Histogram: curve=${histogram.curve?.curveName ?? 'none'} wells=${histogram.datasets.length}`;
    },
  },
}
