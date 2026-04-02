import type { CurvePreset } from './curvePreset';
import type { CurvePresetId } from './curvePresetId';
import { CURVE_PRESETS } from './curvePresets';

export const getCurvePreset = (presetId: CurvePresetId): CurvePreset | null => {
    return CURVE_PRESETS.find((preset: CurvePreset) => preset.id === presetId) ?? null;
};
