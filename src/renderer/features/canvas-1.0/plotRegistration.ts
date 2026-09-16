import { Layers } from 'lucide-react';

import type { PlotRegistration } from '../types';
import Canvas1View from './components/Canvas1View';
import Canvas1Properties from './components/Canvas1Properties';
import { DEFAULT_CANVAS1_CONFIG } from './types';

export const Canvas1Plot: PlotRegistration = {
  type: 'canvas_1_0',
  displayName: 'Canvas 1.0',
  description: 'Next-generation well log display (preview — see parity checklist).',
  icon: Layers,
  menuGroup: 'Logs',
  component: Canvas1View,
  propertiesComponent: Canvas1Properties,
  defaultConfig: () => ({ ...DEFAULT_CANVAS1_CONFIG }),
  serialize: (config) => JSON.stringify(config),
  deserialize: (data) => JSON.parse(data as string),
  emits: ['depths'],
  subscribes: ['depths'],
  node: {
    category: 'Visualization',
    color: 'var(--color-success)',
    inputs: [
      { id: 'well', name: 'Well', type: 'well', required: true, multiple: false },
    ],
    outputs: [],
    defaultCanvasTemplate: null,
    execute: async () => ({}),
    validate: () => ({ valid: true, errors: [] }),
  },
  agent: {
    description: 'Preview build of the next-generation log display. Opens existing well canvases read-only.',
    examples: ['open the logs in Canvas 1.0'],
    parseIntent: () => ({}),
    describeState: (config) => {
      const canvasId = (config as { canvasId?: string | null })?.canvasId ?? null;
      return `Canvas 1.0: canvas=${canvasId ?? 'none'}`;
    },
  },
};
