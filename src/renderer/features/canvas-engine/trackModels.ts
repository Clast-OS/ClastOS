import type { CurveOnTrack } from './curveModels';

export interface Track {
    trackId: string;
    width: number;
    curves: CurveOnTrack[];
    trackType?: 'curve' | 'depth';
    grid?: {
        vertical: 'none' | 'major' | 'minor' | 'custom';
        verticalDivisions?: number;
        horizontal: boolean;
        horizontalInterval?: number | null;
        gridZOrder?: 'above' | 'below';
    };
    label?: string;
    headerTemplate?: 'classic' | 'compact';
}

export interface DepthTrack {
    width: number;
}
