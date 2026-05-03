import React from 'react';
import { ArrowLeftToLine } from 'lucide-react';

interface RenderOrderButtonsProps {
    curveIndex?: number;
    totalCurves?: number;
    onReorderCurve?: (direction: -1 | 1) => void;
}

export const RenderOrderButtons: React.FC<RenderOrderButtonsProps> = ({ curveIndex, totalCurves, onReorderCurve }) => (
    <section className="space-y-2">
        <div className="text-xs tracking-[0.16em] uppercase text-text-muted font-inter">Render Order</div>
        <div className="grid grid-cols-2 gap-2">
            <button
                type="button"
                disabled={curveIndex === 0}
                onClick={() => onReorderCurve?.(-1)}
                className="px-3 py-2 rounded-[6px] border border-borderColor text-text-secondary hover:text-white disabled:opacity-30 font-inter text-xs flex items-center justify-center gap-2"
            >
                <ArrowLeftToLine size={14} className="rotate-90" />
                Up
            </button>
            <button
                type="button"
                disabled={curveIndex === (totalCurves ?? 1) - 1}
                onClick={() => onReorderCurve?.(1)}
                className="px-3 py-2 rounded-[6px] border border-borderColor text-text-secondary hover:text-white disabled:opacity-30 font-inter text-xs flex items-center justify-center gap-2"
            >
                <ArrowLeftToLine size={14} className="-rotate-90" />
                Down
            </button>
        </div>
    </section>
);
