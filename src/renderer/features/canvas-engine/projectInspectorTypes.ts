export interface ProjectCurveInspector {
    curveName: string;
    curveId: string;
    wellId: string;
    wellName: string;
    unit: string;
    datasetName?: string;
    pointCount?: number;
    depthFrom?: number;
    depthTo?: number;
    minValue?: number | null;
    maxValue?: number | null;
    meanValue?: number | null;
    statsLoading?: boolean;
    category?: string;
}

export interface ProjectDatasetInspector {
    datasetId: string;
    datasetName: string;
    wellId: string;
    wellName: string;
    curveCount: number;
}

export interface ProjectWellInspector {
    wellId: string;
    wellName: string;
    datasetCount: number;
    curveCount: number;
    unitSystem?: 'ft' | 'm';
}
