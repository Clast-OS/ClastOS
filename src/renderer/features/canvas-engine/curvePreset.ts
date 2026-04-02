import type { CurveOnTrack } from './models';
import type { CurvePresetId } from './curvePresetId';

export interface CurvePreset {
    id: CurvePresetId;
    label: string;
    updates: Partial<CurveOnTrack>;
}
