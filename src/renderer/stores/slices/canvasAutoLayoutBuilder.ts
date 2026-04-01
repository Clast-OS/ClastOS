import type { CanvasDocument } from '../../features/canvas-engine/models';
import { DEFAULT_DEPTH_TRACK_WIDTH } from './canvasHelpers';
import type { AutoLayoutResponse, WellDepthRangeResponse } from './canvasLayoutTypes';

export const buildAutoLayoutCanvas = (
    wellId: string,
    wellName: string,
    autoLayout: AutoLayoutResponse,
    depthRange: WellDepthRangeResponse,
    existingCanvas?: CanvasDocument,
): CanvasDocument => {
    const timestamp = new Date().toISOString();
    const masterViewport = { depthFrom: depthRange.depth_from, depthTo: depthRange.depth_to };
    return {
        canvasId: existingCanvas?.canvasId ?? crypto.randomUUID(),
        name: `${wellName} - Auto Layout`,
        panels: autoLayout.panels.map((panel) => ({
            panelId: crypto.randomUUID(),
            name: panel.panel_name,
            depthTrack: { width: DEFAULT_DEPTH_TRACK_WIDTH },
            viewport: { ...masterViewport },
            linkedToMaster: true,
            tracks: panel.tracks.length > 0
                ? [{
                    trackId: crypto.randomUUID(),
                    width: Math.max(panel.tracks[0].track_width * 60, 120),
                    label: panel.panel_name,
                    headerTemplate: panel.tracks.length > 2 ? 'compact' : 'classic',
                    grid: { vertical: 'major', horizontal: true } as const,
                    curves: panel.tracks.map((curve) => ({
                        instanceId: crypto.randomUUID(),
                        curveId: curve.curve_id,
                        curveName: curve.curve_name,
                        wellId,
                        wellName,
                        color: curve.color_hex,
                        lineWidth: Math.max(1, Math.min(3, curve.track_width)) as 1 | 2 | 3,
                        opacity: 1,
                        scaleMin: curve.scale_min ?? 0,
                        scaleMax: curve.scale_max ?? 1,
                        scaleType: curve.scale_type,
                        scaleReversed: curve.scale_reversed,
                        visible: true,
                        unit: curve.unit,
                    })),
                }]
                : [],
        })),
        masterViewport,
        createdAt: existingCanvas?.createdAt ?? timestamp,
        updatedAt: timestamp,
    };
};
