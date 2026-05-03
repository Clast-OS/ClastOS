import React from 'react';
import { CURVE_PRESETS, getRecommendedCurvePresetId, type CurvePresetId } from './curvePresets';

interface CurvePresetButtonsProps {
    curveName: string;
    onApplyPreset: (presetId: CurvePresetId) => void;
}

export const CurvePresetButtons: React.FC<CurvePresetButtonsProps> = ({ curveName, onApplyPreset }) => {
    const recommended = getRecommendedCurvePresetId(curveName);
    return (
        <div className="pt-1">
            <div className="text-[11px] text-text-secondary font-inter mb-2">Preset packs</div>
            <div className="flex flex-wrap gap-2">
                {CURVE_PRESETS.map((preset) => (
                    <button
                        key={preset.id}
                        type="button"
                        onClick={() => onApplyPreset(preset.id)}
                        className={`px-2 py-1 rounded-[6px] border text-[11px] font-inter ${preset.id === recommended ? 'border-accentColor text-white bg-[#1D4ED8]/20' : 'border-borderColor text-text-secondary hover:text-white'}`}
                    >
                        {preset.label}
                    </button>
                ))}
            </div>
        </div>
    );
};
