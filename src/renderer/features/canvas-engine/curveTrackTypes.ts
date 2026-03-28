// Internal types used by fill-rendering helpers in CurveTrack.

export interface PairedSample {
    xPrimary: number;
    xTarget: number;
    y: number;
}

export interface PolySegment {
    points: Array<{ xA: number; xB: number; y: number }>;
    positive: boolean;
}

export interface RefSegment {
    pts: Array<{ x: number; y: number }>;
    positive: boolean;
}
