import React from 'react';
import { Plus } from 'lucide-react';

const CanvasEmptyState: React.FC = () => (
    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <div className="w-16 h-16 rounded-full bg-surface flex items-center justify-center mb-4">
            <Plus size={32} className="text-borderColor" />
        </div>
        <h3 className="text-text-muted font-inter text-sm mb-1">Create or open a Well Canvas</h3>
        <p className="text-text-disabled font-inter text-xs">
            Double-click a well for auto-layout, or create a new empty canvas.
        </p>
    </div>
);

export default CanvasEmptyState;
