import type { StateCreator } from 'zustand';
import { CANVAS_LAYOUT_TEMPLATES, type CanvasLayoutTemplateId } from '../../features/canvas-engine/layoutTemplates';
import { fetchBackendJson } from '../../lib/backendClient';
import type { CanvasState } from './canvasStore.types';
import { nextDefaultCanvasName, persistCanvasDocument } from './canvasHelpers';
import { buildTemplateCanvas } from './canvasTemplateBuilder';
import type { CurveTemplateMetadata, WellDepthRangeResponse } from './canvasLayoutTypes';

export type { AutoLayoutResponse, WellDepthRangeResponse, CurveTemplateMetadata } from './canvasLayoutTypes';
export { buildAutoLayoutCanvas } from './canvasAutoLayoutBuilder';
export { buildTemplateCanvas } from './canvasTemplateBuilder';
export { pickCurveForSelector } from './canvasLayoutMatcher';

export type TemplateSlice = Pick<CanvasState, 'createCanvasFromTemplate'>;

export const createTemplateSlice: StateCreator<CanvasState, [], [], TemplateSlice> = (_set, get) => ({
    createCanvasFromTemplate: async (templateId: CanvasLayoutTemplateId, wellId?: string, wellName?: string) => {
        const template = CANVAS_LAYOUT_TEMPLATES[templateId];
        if (!template) throw new Error('Unknown canvas template');

        if (templateId === 'empty') return get().createCanvas(nextDefaultCanvasName(get().canvases));
        if (!wellId || !wellName) throw new Error('Open a well before using this template');
        if (templateId === 'auto_layout') return get().openWellCanvasForWell(wellId, wellName);

        const [curves, depthRange] = await Promise.all([
            fetchBackendJson<CurveTemplateMetadata[]>(`/curves?well_id=${wellId}`),
            fetchBackendJson<WellDepthRangeResponse>(`/wells/${wellId}/depth-range`),
        ]);

        const canvas = buildTemplateCanvas(templateId, wellId, wellName, template.panels, curves, depthRange);

        _set((state) => ({
            canvases: [...state.canvases, canvas],
            activeCanvasId: canvas.canvasId,
            activeWellId: wellId,
            activeWellName: wellName,
            selectedTrackId: null,
            selectedCurveInstanceId: null,
            selectedCurveInstanceIds: [],
            isPropertiesPanelOpen: false,
        }));

        await persistCanvasDocument(canvas.canvasId, get);
        return canvas.canvasId;
    },
});
