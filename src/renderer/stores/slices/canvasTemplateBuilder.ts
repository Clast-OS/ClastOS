import type { CanvasDocument, CurveOnTrack, Panel } from '../../features/canvas-engine/models';
import { CANVAS_LAYOUT_TEMPLATES, type CanvasLayoutTemplateId, type PanelTemplateDefinition } from '../../features/canvas-engine/layoutTemplates';
import { DEFAULT_DEPTH_TRACK_WIDTH, DEFAULT_TRACK_WIDTH, createEmptyPanel } from './canvasHelpers';
import { pickCurveForSelector, pickTrackColor } from './canvasLayoutMatcher';
import type { CurveTemplateMetadata, WellDepthRangeResponse } from './canvasLayoutTypes';

export const buildTemplateCanvas = (
    templateId: CanvasLayoutTemplateId,
    wellId: string,
    wellName: string,
    panels: PanelTemplateDefinition[],
    curves: CurveTemplateMetadata[],
    depthRange: WellDepthRangeResponse,
): CanvasDocument => {
    const template = CANVAS_LAYOUT_TEMPLATES[templateId];
    const timestamp = new Date().toISOString();
    const viewport = { depthFrom: depthRange.depth_from, depthTo: depthRange.depth_to };
    const usedCurveIds = new Set<string>();

    const canvasPanels: Panel[] = panels.map((panel) => {
        const panelTracks = panel.tracks.map((trackTemplate) => {
            const trackCurves: CurveOnTrack[] = [];
            const trackUsedColors = new Set<string>();
            let trackWidthUnits = 3;
            trackTemplate.selectors.forEach((selector) => {
                const selected = pickCurveForSelector(curves, selector, usedCurveIds);
                if (!selected) return;
                usedCurveIds.add(selected.curve_id);
                const color = pickTrackColor(selected, trackUsedColors);
                trackUsedColors.add(color.toUpperCase());
                const defaults = selected.display_defaults;
                trackWidthUnits = Math.max(trackWidthUnits, defaults?.track_width ?? 3);
                trackCurves.push({
                    instanceId: crypto.randomUUID(),
                    curveId: selected.curve_id,
                    curveName: selected.curve_name,
                    wellId,
                    wellName,
                    color,
                    lineWidth: 2,
                    opacity: 1,
                    scaleMin: defaults?.scale_min ?? 0,
                    scaleMax: defaults?.scale_max ?? 1,
                    scaleType: defaults?.scale_type ?? 'linear',
                    scaleReversed: defaults?.scale_reversed ?? false,
                    visible: true,
                    unit: selected.unit,
                });
            });
            return {
                trackId: crypto.randomUUID(),
                width: Math.max(trackWidthUnits * 60, DEFAULT_TRACK_WIDTH),
                label: trackTemplate.label,
                trackTemplate: trackTemplate.headerTemplate ?? (trackCurves.length > 2 ? 'compact' : 'classic'),
                grid: { vertical: 'major', horizontal: true } as const,
                curves: trackCurves,
            };
        }).filter((track) => track.curves.length > 0);
        return {
            panelId: crypto.randomUUID(),
            name: panel.name,
            depthTrack: { width: DEFAULT_DEPTH_TRACK_WIDTH },
            tracks: panelTracks,
            viewport: { ...viewport },
            linkedToMaster: true,
        };
    }).filter((panel) => panel.tracks.length > 0);

    return {
        canvasId: crypto.randomUUID(),
        name: `${wellName} - ${template.label}`,
        panels: canvasPanels.length > 0 ? canvasPanels : [createEmptyPanel('Panel 1')],
        masterViewport: viewport,
        createdAt: timestamp,
        updatedAt: timestamp,
    };
};
