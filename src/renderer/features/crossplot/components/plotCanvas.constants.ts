import {
  Brush, Copy, Database, Download, Hexagon, LassoSelect, MousePointer2, PlusCircle, SquareDashed, Trash2,
} from 'lucide-react';

import { DATASET_PALETTE } from '../datasetPalette';

export const PLOT_CANVAS_UI = {
  emptyIcons: { Database, PlusCircle },
  legendColors: DATASET_PALETTE.slice(0, 8),
  selectionColors: ['var(--color-error)', 'var(--color-warning)', '#FACC15', 'var(--color-success)', 'var(--color-accentColor)', '#6366F1', 'var(--color-agent)', 'var(--color-error)'],
  tools: [
    { id: 'pan', icon: MousePointer2, label: 'Pan (Hand)' },
    { id: 'box', icon: SquareDashed, label: 'Box Select' },
    { id: 'brush', icon: Brush, label: 'Brush Select' },
    { id: 'polygon', icon: Hexagon, label: 'Polygon Select' },
    { id: 'lasso', icon: LassoSelect, label: 'Lasso Select' },
  ] as const,
  menuActions: { Copy, Download, Trash2 },
};
