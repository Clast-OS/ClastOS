import React from 'react';
import type { CurveOnTrack } from './models';
import { ColorPickerField } from './propertiesFields';

interface CurveDisplaySectionProps {
    curve: CurveOnTrack;
    onUpdateCurve: (updates: Partial<CurveOnTrack>) => void;
}

const CurveDisplaySection: React.FC<CurveDisplaySectionProps> = ({ curve, onUpdateCurve }) => {
    const safeOpacity = Number.isFinite(curve.opacity) ? curve.opacity : 1;
    return (
        <section className="space-y-3">
            <div className="text-xs tracking-[0.16em] uppercase text-text-muted font-inter">Display</div>
            <div className="space-y-3 font-jetbrains text-sm text-text-primary">
                <ColorPickerField
                    value={curve.color ?? 'var(--color-success)'}
                    onChange={(color) => onUpdateCurve({ color })}
                />
                <div className="flex items-center gap-2">
                    <span>Line width</span>
                    {[1, 2, 3].map((lineWidth) => (
                        <button
                            key={lineWidth}
                            type="button"
                            onClick={() => onUpdateCurve({ lineWidth: lineWidth as 1 | 2 | 3 })}
                            className={`px-3 py-1 rounded-[6px] border ${curve.lineWidth === lineWidth ? 'border-accentColor text-white' : 'border-borderColor text-text-secondary'}`}
                        >
                            {lineWidth}
                        </button>
                    ))}
                </div>
                <div>
                    <label className="block mb-1">Opacity {Math.round(safeOpacity * 100)}%</label>
                    <input
                        type="range"
                        min="0.05"
                        max="1"
                        step="0.05"
                        value={safeOpacity}
                        onChange={(event) => {
                            const parsedValue = Number.parseFloat(event.target.value);
                            if (Number.isFinite(parsedValue)) {
                                onUpdateCurve({ opacity: parsedValue });
                            }
                        }}
                        className="w-full"
                    />
                </div>
            </div>
        </section>
    );
};

export default CurveDisplaySection;
