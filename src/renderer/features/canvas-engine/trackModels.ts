import type { CurveOnTrack } from './curveModels';

export interface Track {
    trackId: string;
    width: number;
    curves: CurveOnTrack[];
    trackType?: 'curve' | 'depth' | 'zones';
    grid?: {
        vertical: 'none' | 'major' | 'minor' | 'custom';
        verticalDivisions?: number;
        horizontal: boolean;
        horizontalInterval?: number | null;
        gridZOrder?: 'above' | 'below';
    };
    label?: string;
    headerTemplate?: 'classic' | 'compact';
    zoneDatasetId?: string | null;
    zoneDatasetName?: string | null;
    zoneWellId?: string | null;
    zoneWellName?: string | null;
    zoneEnvelopeTopMd?: number | null;
    zoneEnvelopeBaseMd?: number | null;
    meta?: Record<string, unknown>;
}

export interface DepthTrack {
    width: number;
}
