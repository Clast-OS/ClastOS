import React from 'react';
import type { CurveData, CurveOnTrack } from './models';
import {
    CURVE_PRESETS,
    getRecommendedCurvePresetId,
    type CurvePresetId,
} from './curvePresets';
import { ColorPickerField, TextPropertiesFields, RenderOrderButtons } from './propertiesFields';

interface CurveMetadata {
    datasetName?: string;
    pointCount?: number;
    depthFrom?: number;
    depthTo?: number;
}

interface CurvePropertiesSectionProps {
    curve: CurveOnTrack;
    curveData: CurveData | null;
    curveMetadata: CurveMetadata | null;
    onUpdateCurve: (updates: Partial<CurveOnTrack>) => void;
    onApplyPreset: (presetId: CurvePresetId) => void;
    onRemoveCurve: () => void;
    onReorderCurve?: (direction: -1 | 1) => void;
    curveIndex?: number;
    totalCurves?: number;
}

const CurvePropertiesSection: React.FC<CurvePropertiesSectionProps> = ({
    curve,
    curveData,
    curveMetadata,
    onUpdateCurve,
    onApplyPreset,
    onRemoveCurve,
    onReorderCurve,
    curveIndex,
    totalCurves,
}) => {
    const recommendedPresetId = getRecommendedCurvePresetId(curve.curveName);
    const safeOpacity = Number.isFinite(curve.opacity) ? curve.opacity : 1;
    const safeScaleMin = Number.isFinite(curve.scaleMin) ? curve.scaleMin : 0;
    const safeScaleMax = Number.isFinite(curve.scaleMax) ? curve.scaleMax : 1;

    const handleScaleMinChange = (rawValue: string) => {
        const parsedValue = Number.parseFloat(rawValue);
        if (Number.isFinite(parsedValue)) {
            onUpdateCurve({ scaleMin: parsedValue });
        }
    };

    const handleScaleMaxChange = (rawValue: string) => {
        const parsedValue = Number.parseFloat(rawValue);
        if (Number.isFinite(parsedValue)) {
            onUpdateCurve({ scaleMax: parsedValue });
        }
    };

    return (
        <div className="p-4 space-y-6">
            <section className="space-y-2">
                <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Identity</div>
                <div className="font-jetbrains text-sm text-[#E5E7EB] space-y-2">
                    <div className="flex flex-col gap-1">
                        <span className="text-[#94A3B8] text-[11px] font-inter">Display Name</span>
                        <input
                            value={curve.displayName ?? curve.curveName}
                            placeholder={curve.curveName}
                            onChange={(event) => onUpdateCurve({ displayName: event.target.value })}
                            className="bg-[#161B22] border border-[#2D3748] rounded-[6px] px-2 py-1 w-full"
                        />
                    </div>
                    <div className="pt-1">Original Name: {curve.curveName}</div>
                    <div>Source: {curveMetadata?.datasetName ?? curve.wellName}</div>
                    <div>Unit: {curve.unit ?? '-'}</div>
                    <div>Points: {curveMetadata?.pointCount ?? curveData?.pointCount ?? '-'}</div>
                    <div>
                        Depth: {curveMetadata?.depthFrom ?? curveData?.depthFrom ?? '-'} - {curveMetadata?.depthTo ?? curveData?.depthTo ?? '-'}
                    </div>
                </div>
            </section>

            <section className="space-y-3">
                <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Display</div>
                <div className="space-y-3 font-jetbrains text-sm text-[#E5E7EB]">
                    <ColorPickerField
                        value={curve.color ?? '#10B981'}
                        onChange={(color) => onUpdateCurve({ color })}
                    />
                    <div className="flex items-center gap-2">
                        <span>Line width</span>
                        {[1, 2, 3].map((lineWidth) => (
                            <button
                                key={lineWidth}
                                type="button"
                                onClick={() => onUpdateCurve({ lineWidth: lineWidth as 1 | 2 | 3 })}
                                className={`px-3 py-1 rounded-[6px] border ${curve.lineWidth === lineWidth ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8]'}`}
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

            <section className="space-y-3">
                <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Scale</div>
                <div className="space-y-3 font-jetbrains text-sm text-[#E5E7EB]">
                    <select
                        value={curve.scaleType}
                        onChange={(event) => onUpdateCurve({ scaleType: event.target.value as 'linear' | 'log' })}
                        className="w-full bg-[#161B22] border border-[#2D3748] rounded-[6px] px-3 py-2"
                    >
                        <option value="linear">Linear</option>
                        <option value="log">Log</option>
                    </select>
                    <div className="grid grid-cols-2 gap-2">
                        <input
                            type="number"
                            value={safeScaleMin}
                            onChange={(event) => handleScaleMinChange(event.target.value)}
                            className="bg-[#161B22] border border-[#2D3748] rounded-[6px] px-3 py-2"
                        />
                        <input
                            type="number"
                            value={safeScaleMax}
                            onChange={(event) => handleScaleMaxChange(event.target.value)}
                            className="bg-[#161B22] border border-[#2D3748] rounded-[6px] px-3 py-2"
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
                    <div className="pt-1">
                        <div className="text-[11px] text-[#94A3B8] font-inter mb-2">Preset packs</div>
                        <div className="flex flex-wrap gap-2">
                            {CURVE_PRESETS.map((preset) => (
                                <button
                                    key={preset.id}
                                    type="button"
                                    onClick={() => onApplyPreset(preset.id)}
                                    className={`px-2 py-1 rounded-[6px] border text-[11px] font-inter ${preset.id === recommendedPresetId ? 'border-[#3B82F6] text-white bg-[#1D4ED8]/20' : 'border-[#2D3748] text-[#94A3B8] hover:text-white'}`}
                                >
                                    {preset.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            <TextPropertiesFields
                fontSize={curve.labelFontSize ?? 11}
                fontWeight={curve.labelFontWeight}
                fontStyle={curve.labelFontStyle}
                onFontSizeChange={(size) => onUpdateCurve({ labelFontSize: size })}
                onFontWeightChange={(weight) => onUpdateCurve({ labelFontWeight: weight })}
                onFontStyleChange={(style) => onUpdateCurve({ labelFontStyle: style })}
            />

            <section className="space-y-2">
                <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Data Quality</div>
                <div className="font-jetbrains text-sm text-[#E5E7EB] space-y-1">
                    <div>Valid: {(curveData?.pointCount ?? 0) - (curveData?.nullCount ?? 0)}</div>
                    <div>Null: {curveData?.nullCount ?? 0}</div>
                    <div>Suspect: {curveData?.qualityFlags.filter((flag) => flag === 1).length ?? 0}</div>
                </div>
            </section>

            <RenderOrderButtons curveIndex={curveIndex} totalCurves={totalCurves} onReorderCurve={onReorderCurve} />

            <section className="space-y-2">
                <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Actions</div>
                <button
                    type="button"
                    onClick={onRemoveCurve}
                    className="w-full px-3 py-2 bg-[#161B22] border border-[#2D3748] rounded-[6px] text-left text-[#FCA5A5] font-inter"
                >
                    Remove from track
                </button>
            </section>
        </div>
    );
};

export default CurvePropertiesSection;
