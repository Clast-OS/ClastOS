import React from 'react';
import type { CurveOnTrack } from './models';
import { ColorPickerField } from './propertiesFields';

interface ShadingColorSectionProps {
    curve: CurveOnTrack;
    onUpdateCurve: (updates: Partial<CurveOnTrack>) => void;
    isPositive: boolean;
    keyPrefix: string;
}

const ShadingColorSection: React.FC<ShadingColorSectionProps> = ({ curve, onUpdateCurve, isPositive, keyPrefix }) => {
    const fill = curve.fill;
    if (!fill) return null;
    const color = isPositive ? (fill.positiveColor ?? fill.color ?? curve.color) : (fill.negativeColor ?? fill.color ?? curve.color);
    const title = isPositive
        ? (fill.mode === 'reference' ? 'Above Baseline' : fill.mode === 'between' ? 'Left Color' : 'Fill Color')
        : (fill.mode === 'reference' ? 'Below Baseline' : 'Right Color');
    return (
        <section className="space-y-4">
            <div className="text-xs tracking-[0.16em] uppercase text-text-muted font-inter">{title}</div>
            <div className="space-y-3 font-jetbrains text-sm text-text-primary">
                <ColorPickerField value={color} onChange={(c) => onUpdateCurve({ fill: { ...fill, [isPositive ? 'positiveColor' : 'negativeColor']: c, ...(isPositive ? { color: c } : {}) } })} keyPrefix={keyPrefix} inputClassName="text-xs" />
            </div>
        </section>
    );
};

export default ShadingColorSection;
