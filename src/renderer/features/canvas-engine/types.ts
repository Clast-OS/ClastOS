import type { CurveData, CurveOnTrack, Track } from './models';

export interface ViewportState {
    depthFrom: number;
    depthTo: number;
    pixelsPerUnit: number;
}

export interface RenderTrack extends Track {
    x: number;
}

export type { CurveData, CurveOnTrack };
