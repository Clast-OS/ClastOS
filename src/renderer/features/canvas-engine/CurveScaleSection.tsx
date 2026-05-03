import React from 'react';
import type { CurveOnTrack } from './models';
import type { CurvePresetId } from './curvePresetId';
import { CurvePresetButtons } from './CurvePresetButtons';

interface CurveScaleSectionProps {
    curve: CurveOnTrack;
    onUpdateCurve: (updates: Partial<CurveOnTrack>) => void;
    onApplyPreset: (presetId: CurvePresetId) => void;
}

const CurveScaleSection: React.FC<CurveScaleSectionProps> = ({ curve, onUpdateCurve, onApplyPreset }) => {
    const safeScaleMin = Number.isFinite(curve.scaleMin) ? curve.scaleMin : 0;
    const safeScaleMax = Number.isFinite(curve.scaleMax) ? curve.scaleMax : 1;

    return (
        <section className="space-y-3">
            <div className="text-xs tracking-[0.16em] uppercase text-text-muted font-inter">Scale</div>
            <div className="space-y-3 font-jetbrains text-sm text-text-primary">
                <select
                    value={curve.scaleType}
                    onChange={(event) => onUpdateCurve({ scaleType: event.target.value as 'linear' | 'log' })}
                    className="w-full bg-surface border border-borderColor rounded-[6px] px-3 py-2"
                >
                    <option value="linear">Linear</option>
                    <option value="log">Log</option>
                </select>
                <div className="grid grid-cols-2 gap-2">
                    <input
                        type="number"
                        value={safeScaleMin}
                        onChange={(event) => {
                            const v = Number.parseFloat(event.target.value);
                            if (Number.isFinite(v)) onUpdateCurve({ scaleMin: v });
                        }}
                        className="bg-surface border border-borderColor rounded-[6px] px-3 py-2"
                    />
                    <input
                        type="number"
                        value={safeScaleMax}
                        onChange={(event) => {
                            const v = Number.parseFloat(event.target.value);
                            if (Number.isFinite(v)) onUpdateCurve({ scaleMax: v });
                        }}
                        className="bg-surface border border-borderColor rounded-[6px] px-3 py-2"
                    />
                </div>
                <label className="flex items-center gap-2">
                    <input
                        type="checkbox"
                        checked={curve.scaleReversed}
                        onChange={(event) => onUpdateCurve({ scaleReversed: event.target.checked })}
                    />
                    <span>Reversed</span>
                </label>
                <CurvePresetButtons curveName={curve.curveName} onApplyPreset={onApplyPreset} />
            </div>
        </section>
    );
};

export default CurveScaleSection;
