import React from 'react';
import type { CurveOnTrack } from './models';
import { TextPropertiesFields, RenderOrderButtons } from './propertiesFields';
import ShadingColorSection from './ShadingColorSection';
import ShadingSettingsSection from './ShadingSettingsSection';

interface ShadingPropertiesSectionProps {
    curve: CurveOnTrack;
    onUpdateCurve: (updates: Partial<CurveOnTrack>) => void;
    onReorderCurve?: (direction: -1 | 1) => void;
    curveIndex?: number;
    totalCurves?: number;
}

const ShadingPropertiesSection: React.FC<ShadingPropertiesSectionProps> = ({ curve, onUpdateCurve, onReorderCurve, curveIndex, totalCurves }) => {
    const fill = curve.fill;
    if (!fill || fill.mode === 'none') return null;
    return (
        <div className="p-4 space-y-6">
            <section className="space-y-3">
                <div className="text-xs tracking-[0.16em] uppercase text-text-muted font-inter">Identity</div>
                <div className="font-jetbrains text-sm text-text-primary space-y-2">
                    <div className="flex flex-col gap-1">
                        <span className="text-text-secondary text-[11px] font-inter">Display Name</span>
                        <input value={fill.displayName ?? ''} placeholder="Auto" onChange={(event) => { onUpdateCurve({ fill: { ...fill, displayName: event.target.value || undefined } }); }} className="bg-surface border border-borderColor rounded-[6px] px-2 py-1 w-full" />
                    </div>
                    <div className="pt-1">Type: {fill.mode === 'between' ? 'Between Curves' : fill.mode === 'reference' ? 'Reference Baseline' : fill.mode === 'left' ? 'Left Fill' : 'Right Fill'}</div>
                </div>
            </section>
            <ShadingColorSection curve={curve} onUpdateCurve={onUpdateCurve} isPositive={true} keyPrefix="pos-" />
            {(fill.mode === 'reference' || fill.mode === 'between') && (
                <ShadingColorSection curve={curve} onUpdateCurve={onUpdateCurve} isPositive={false} keyPrefix="neg-" />
            )}
            <ShadingSettingsSection curve={curve} onUpdateCurve={onUpdateCurve} />
            <TextPropertiesFields fontSize={fill.labelFontSize ?? 10} fontWeight={fill.labelFontWeight} fontStyle={fill.labelFontStyle} onFontSizeChange={(size) => onUpdateCurve({ fill: { ...fill, labelFontSize: size } })} onFontWeightChange={(weight) => onUpdateCurve({ fill: { ...fill, labelFontWeight: weight } })} onFontStyleChange={(style) => onUpdateCurve({ fill: { ...fill, labelFontStyle: style } })} />
            <RenderOrderButtons curveIndex={curveIndex} totalCurves={totalCurves} onReorderCurve={onReorderCurve} />
            <section className="space-y-2">
                <div className="text-xs tracking-[0.16em] uppercase text-text-muted font-inter">Actions</div>
                <button type="button" onClick={() => { onUpdateCurve({ fill: { mode: 'none' } }); }} className="w-full px-3 py-2 bg-surface border border-borderColor rounded-[6px] text-left text-[#FCA5A5] font-inter">Remove Shading</button>
            </section>
        </div>
    );
};

export default ShadingPropertiesSection;
