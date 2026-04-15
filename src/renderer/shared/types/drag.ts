export const CURVE_DRAG_MIME = 'application/x-clastos-curve';
export const WELL_DRAG_MIME = 'application/x-clastos-well';
export const DATASET_DRAG_MIME = 'application/x-clastos-dataset';
export const CANVAS_DRAG_MIME = 'application/x-clastos-canvas-document';

export interface CurveDragPayload {
    curveId: string;
    curveName: string;
    unit: string;
    wellId: string;
    wellName: string;
}

export interface WellDragPayload {
    wellId: string;
    wellName: string;
}

export interface DatasetDragPayload {
    datasetId: string;
    datasetName: string;
    datasetType: string;
    wellId: string;
    wellName: string;
}

export interface CanvasDragPayload {
    canvasId: string;
    canvasName: string;
}
