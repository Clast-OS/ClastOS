import React from 'react';
import type { CurveOnTrack } from './models';
import { ColorPickerField, TextPropertiesFields, RenderOrderButtons } from './propertiesFields';

interface ShadingPropertiesSectionProps {
    curve: CurveOnTrack;
    onUpdateCurve: (updates: Partial<CurveOnTrack>) => void;
    onReorderCurve?: (direction: -1 | 1) => void;
    curveIndex?: number;
    totalCurves?: number;
}

const ShadingPropertiesSection: React.FC<ShadingPropertiesSectionProps> = ({
    curve,
    onUpdateCurve,
    onReorderCurve,
    curveIndex,
    totalCurves,
}) => {
    const fill = curve.fill;
    if (!fill || fill.mode === 'none') return null;

    return (
        <div className="p-4 space-y-6">
            <section className="space-y-3">
                <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Identity</div>
                <div className="font-jetbrains text-sm text-[#E5E7EB] space-y-2">
                    <div className="flex flex-col gap-1">
                        <span className="text-[#94A3B8] text-[11px] font-inter">Display Name</span>
                        <input
                            value={fill.displayName ?? ''}
                            placeholder="Auto"
                            onChange={(event) => {
                                onUpdateCurve({
                                    fill: {
                                        ...fill,
                                        displayName: event.target.value || undefined,
                                    },
                                });
                            }}
                            className="bg-[#161B22] border border-[#2D3748] rounded-[6px] px-2 py-1 w-full"
                        />
                    </div>
                    <div className="pt-1">Type: {fill.mode === 'between' ? 'Between Curves' : 'Reference Baseline'}</div>
                </div>
            </section>

            <section className="space-y-4">
                <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Left Color</div>
                <div className="space-y-3 font-jetbrains text-sm text-[#E5E7EB]">
                    <ColorPickerField
                        value={fill.positiveColor ?? fill.color ?? curve.color}
                        onChange={(color) => onUpdateCurve({ fill: { ...fill, positiveColor: color, color } })}
                        keyPrefix="pos-"
                        inputClassName="text-xs"
                    />
                </div>
            </section>

            <section className="space-y-4">
                <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Right Color</div>
                <div className="space-y-3 font-jetbrains text-sm text-[#E5E7EB]">
                    <ColorPickerField
                        value={fill.negativeColor ?? fill.color ?? curve.color}
                        onChange={(color) => onUpdateCurve({ fill: { ...fill, negativeColor: color } })}
                        keyPrefix="neg-"
                        inputClassName="text-xs"
                    />
                </div>
            </section>

            <section className="space-y-3">
                <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Shading Settings</div>
                <div className="space-y-3 font-jetbrains text-sm text-[#E5E7EB]">
                    <div>
                        <label className="block mb-1 text-[11px] text-[#94A3B8] font-inter">Opacity {Math.round((fill.opacity ?? 0.15) * 100)}%</label>
                        <input
                            type="range"
                            min="0.05"
                            max="1"
                            step="0.05"
                            value={fill.opacity ?? 0.15}
                            onChange={(event) => {
                                const parsedValue = Number.parseFloat(event.target.value);
                                if (Number.isFinite(parsedValue)) {
                                    onUpdateCurve({
                                        fill: { ...fill, opacity: parsedValue },
                                    });
                                }
                            }}
                            className="w-full"
                        />
                    </div>
                    {fill.mode === 'reference' && (
                        <div>
                            <label className="block mb-1 text-[11px] text-[#94A3B8] font-inter">Baseline Value</label>
                            <input
                                type="number"
                                value={fill.referenceValue ?? ''}
                                onChange={(event) => {
                                    const parsedValue = Number.parseFloat(event.target.value);
                                    if (Number.isFinite(parsedValue)) {
                                        onUpdateCurve({
                                            fill: { ...fill, referenceValue: parsedValue },
                                        });
                                    }
                                }}
                                className="w-full bg-[#161B22] border border-[#2D3748] rounded-[6px] px-3 py-2"
                            />
                        </div>
                    )}
                </div>
            </section>

            <TextPropertiesFields
                fontSize={fill.labelFontSize ?? 10}
                fontWeight={fill.labelFontWeight}
                fontStyle={fill.labelFontStyle}
                onFontSizeChange={(size) => onUpdateCurve({ fill: { ...fill, labelFontSize: size } })}
                onFontWeightChange={(weight) => onUpdateCurve({ fill: { ...fill, labelFontWeight: weight } })}
                onFontStyleChange={(style) => onUpdateCurve({ fill: { ...fill, labelFontStyle: style } })}
            />

            <RenderOrderButtons curveIndex={curveIndex} totalCurves={totalCurves} onReorderCurve={onReorderCurve} />

            <section className="space-y-2">
                <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Actions</div>
                <button
                    type="button"
                    onClick={() => {
                        onUpdateCurve({ fill: { mode: 'none' } });
                    }}
                    className="w-full px-3 py-2 bg-[#161B22] border border-[#2D3748] rounded-[6px] text-left text-[#FCA5A5] font-inter"
                >
                    Remove Shading
                </button>
            </section>
        </div>
    );
};

export default ShadingPropertiesSection;
