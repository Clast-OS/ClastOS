export interface ViewportState {
    depthFrom: number;
    depthTo: number;
    pixelsPerUnit: number;
}

export interface ProjectCurveInspector {
    curveId: string;
    curveName: string;
    unit: string;
    wellId: string;
    wellName: string;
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

export type InspectorItem =
    | { type: 'projectCurve'; curve: ProjectCurveInspector }
    | { type: 'projectDataset'; dataset: ProjectDatasetInspector }
    | { type: 'projectWell'; well: ProjectWellInspector }
    | null;

export interface LinkedSelectionState {
    sourceCanvasId: string | null;
    depthFrom: number | null;
    depthTo: number | null;
    curveInstanceIds: string[];
    updatedAt: string | null;
}
