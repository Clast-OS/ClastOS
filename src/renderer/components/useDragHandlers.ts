import { useCallback } from 'react';
import type { Well, Curve, Dataset } from '../features/project-browser/types';
import { CURVE_DRAG_MIME, DATASET_DRAG_MIME, WELL_DRAG_MIME, type CurveDragPayload, type DatasetDragPayload, type WellDragPayload } from '../shared/types/drag';

export function useDragHandlers(projectUnit: string) {
    const handleCurveDragStart = useCallback((event: React.DragEvent<HTMLDivElement>, well: Well, curve: Curve) => {
        const payload: CurveDragPayload = { curveId: curve.curve_id, curveName: curve.name, unit: curve.curve_type === 'text' ? 'text' : projectUnit, wellId: well.well_id, wellName: well.well_name };
        event.dataTransfer.effectAllowed = 'copy';
        event.dataTransfer.setData(CURVE_DRAG_MIME, JSON.stringify(payload));
        event.dataTransfer.setData('text/plain', curve.name);
    }, [projectUnit]);

    const handleDatasetDragStart = useCallback((event: React.DragEvent<HTMLDivElement>, well: Well, dataset: Dataset) => {
        const payload: DatasetDragPayload = { datasetId: dataset.id, datasetName: dataset.name, wellId: well.well_id, wellName: well.well_name };
        event.dataTransfer.effectAllowed = 'copy';
        event.dataTransfer.setData(DATASET_DRAG_MIME, JSON.stringify(payload));
        event.dataTransfer.setData('text/plain', dataset.name);
    }, []);

    const handleWellDragStart = useCallback((event: React.DragEvent<HTMLDivElement>, well: Well) => {
        const payload: WellDragPayload = { wellId: well.well_id, wellName: well.well_name };
        event.dataTransfer.effectAllowed = 'copy';
        event.dataTransfer.setData(WELL_DRAG_MIME, JSON.stringify(payload));
        event.dataTransfer.setData('text/plain', well.well_name);
    }, []);

    return { handleCurveDragStart, handleDatasetDragStart, handleWellDragStart };
}
