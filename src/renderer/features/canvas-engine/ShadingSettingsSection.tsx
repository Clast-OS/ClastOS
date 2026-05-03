import React from 'react';
import type { CurveOnTrack } from './models';

interface ShadingSettingsSectionProps {
    curve: CurveOnTrack;
    onUpdateCurve: (updates: Partial<CurveOnTrack>) => void;
}

const ShadingSettingsSection: React.FC<ShadingSettingsSectionProps> = ({ curve, onUpdateCurve }) => {
    const fill = curve.fill;
    if (!fill) return null;
    return (
        <section className="space-y-3">
            <div className="text-xs tracking-[0.16em] uppercase text-text-muted font-inter">Shading Settings</div>
            <div className="space-y-3 font-jetbrains text-sm text-text-primary">
                <div>
                    <label className="block mb-1 text-[11px] text-text-secondary font-inter">Opacity {Math.round((fill.opacity ?? 0.15) * 100)}%</label>
                    <input type="range" min="0.05" max="1" step="0.05" value={fill.opacity ?? 0.15} onChange={(event) => { const v = Number.parseFloat(event.target.value); if (Number.isFinite(v)) onUpdateCurve({ fill: { ...fill, opacity: v } }); }} className="w-full" />
                </div>
                {fill.mode === 'reference' && (
                    <div>
                        <label className="block mb-1 text-[11px] text-text-secondary font-inter">Baseline Value</label>
                        <input type="number" value={fill.referenceValue ?? ''} onChange={(event) => { const v = Number.parseFloat(event.target.value); if (Number.isFinite(v)) onUpdateCurve({ fill: { ...fill, referenceValue: v } }); }} className="w-full bg-surface border border-borderColor rounded-[6px] px-3 py-2" />
                    </div>
                )}
            </div>
        </section>
    );
};

export default ShadingSettingsSection;
