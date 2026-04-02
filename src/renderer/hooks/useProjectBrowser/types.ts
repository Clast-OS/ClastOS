export interface InspectCurvePayload {
    curveId: string;
    curveName: string;
    unit: string;
    wellId: string;
    wellName: string;
    datasetName: string;
    pointCount: number;
    depthFrom?: number;
    depthTo?: number;
    minValue?: number | null;
    maxValue?: number | null;
    meanValue?: number | null;
    statsLoading: boolean;
    category: string;
}

export interface InspectDatasetPayload {
    datasetId: string;
    datasetName: string;
    wellId: string;
    wellName: string;
    curveCount: number;
}

export interface InspectWellPayload {
    wellId: string;
    wellName: string;
    datasetCount: number;
    curveCount: number;
    unitSystem?: 'ft' | 'm';
}
