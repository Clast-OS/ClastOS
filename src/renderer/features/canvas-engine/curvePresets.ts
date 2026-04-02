export type { CurvePresetId } from './curvePresetId';
export type { CurvePreset } from './curvePreset';
import { CURVE_PRESETS_PETROPHYSICS } from './curvePresetsPetrophysics';
import { CURVE_PRESETS_RESISTIVITY } from './curvePresetsResistivity';
import { CURVE_PRESETS_OTHER } from './curvePresetsOther';

export const CURVE_PRESETS = [
    ...CURVE_PRESETS_PETROPHYSICS,
    ...CURVE_PRESETS_RESISTIVITY,
    ...CURVE_PRESETS_OTHER,
];

export { getRecommendedCurvePresetId } from './getRecommendedCurvePresetId';
export { getCurvePreset } from './getCurvePreset';
