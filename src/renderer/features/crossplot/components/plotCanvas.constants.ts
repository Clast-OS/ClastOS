import {
  Brush, Copy, Database, Download, Hexagon, LassoSelect, MousePointer2, PlusCircle, SquareDashed, Trash2,
} from 'lucide-react';

export const PLOT_CANVAS_UI = {
  emptyIcons: { Database, PlusCircle },
  legendColors: ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#a855f7', '#06b6d4', '#ec4899', '#84cc16'],
  selectionColors: ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#3B82F6', '#6366F1', '#A855F7', '#EC4899'],
  tools: [
    { id: 'pan', icon: MousePointer2, label: 'Pan (Hand)' },
    { id: 'box', icon: SquareDashed, label: 'Box Select' },
    { id: 'brush', icon: Brush, label: 'Brush Select' },
    { id: 'polygon', icon: Hexagon, label: 'Polygon Select' },
    { id: 'lasso', icon: LassoSelect, label: 'Lasso Select' },
  ] as const,
  menuActions: { Copy, Download, Trash2 },
};
