import type { CanvasEngine } from '../../canvas-engine/CanvasEngine';
import type { CurveOnTrack } from '../../canvas-engine/models';
import { computeWellTrackLayout } from '../../canvas-engine/wellTrackLayout';
import type { CurveDragPayload } from '../../../shared/types/drag';
import { fetchBackendJson } from '../../../lib/backendClient';
import { useCanvasStore } from '../../../stores/canvasStore';

interface CurveMetadata {
    curve_id: string;
    curve_name: string;
    unit: string;
    depth_from: number;
    depth_to: number;
    display_defaults?: { color_hex: string; scale_min: number | null; scale_max: number | null; scale_type: 'linear' | 'log'; scale_reversed: boolean };
}

interface DropParams {
    payload: CurveDragPayload;
    dropX: number;
    curveMetadataByWellRef: React.RefObject<Record<string, CurveMetadata[]>>;
    engineRef: React.RefObject<CanvasEngine | null>;
    activeCanvas: { canvasId: string; wellSeparatorWidth?: number; panels: Array<{ panelId: string; tracks: Array<{ trackId: string; trackType?: string; width: number; curves: CurveOnTrack[] }> }> } | null;
    nextCanvasName: string;
    createCanvas: (name: string) => string;
    setActiveCanvas: (canvasId: string) => void;
    setActiveWell: (wellId: string, wellName: string) => void;
    addTrack: (canvasId: string, panelId: string, insertIndex?: number) => string | null;
    addCurveToTrack: (canvasId: string, panelId: string, trackId: string, curve: Omit<CurveOnTrack, 'instanceId'>) => void;
    updatePanelViewport: (canvasId: string, panelId: string, viewport: { depthFrom: number; depthTo: number }) => void;
    onCanvasCreated?: (canvasId: string) => void;
}

const fetchCurveMetadata = async (payload: CurveDragPayload, byWell: React.RefObject<Record<string, CurveMetadata[]>>): Promise<CurveMetadata> => {
    const cached = byWell.current[payload.wellId]?.find((c) => c.curve_id === payload.curveId);
    if (cached) return cached;
    const curves = await fetchBackendJson<CurveMetadata[]>(`/curves?well_id=${payload.wellId}`);
    byWell.current[payload.wellId] = curves;
    const found = curves.find((c) => c.curve_id === payload.curveId);
    if (!found) throw new Error(`${payload.curveName} is not available for this well`);
    return found;
};

export async function handleDropCurve(params: DropParams) {
    const { payload, dropX, curveMetadataByWellRef, engineRef, activeCanvas, nextCanvasName, createCanvas, setActiveCanvas, setActiveWell, addTrack, addCurveToTrack, updatePanelViewport, onCanvasCreated } = params;
    setActiveWell(payload.wellId, payload.wellName);

    let canvas = activeCanvas;
    if (!canvas) {
        // Create canvas on first drop
        const newCanvasId = createCanvas(nextCanvasName);
        setActiveCanvas(newCanvasId);
        // Get the canvas from the store immediately after creation
        canvas = useCanvasStore.getState().canvases.find(c => c.canvasId === newCanvasId) ?? null;
        if (!canvas) {
            console.error('[drop] Failed to create canvas');
            return;
        }
        if (onCanvasCreated) onCanvasCreated(newCanvasId);
    }

    const primaryPanel = canvas.panels[0];
    if (!primaryPanel) throw new Error('Well Canvas is missing its primary panel');
    const shouldInitializeViewport = canvas.panels.every((panel) =>
        panel.tracks.every((track) => track.curves.length === 0),
    );
    const meta = await fetchCurveMetadata(payload, curveMetadataByWellRef);
    let dropTarget = engineRef.current?.getDropTargetAtX(dropX) ?? null;
    // Fallback: engine may not be synced yet; resolve target from canvas document directly.
    if (!dropTarget) {
        const layout = computeWellTrackLayout(canvas.panels, canvas.wellSeparatorWidth);
        outer: for (const item of layout.items) {
            if (dropX >= item.x && dropX < item.x + item.width) {
                const panel = canvas.panels.find((p) => p.panelId === item.panelId);
                const track = panel?.tracks.find((t) => t.trackId === item.trackId);
                const edgeThreshold = Math.max(8, Math.min(24, item.width * 0.12));
                const localX = dropX - item.x;
                const ti = panel?.tracks.findIndex((t) => t.trackId === item.trackId) ?? -1;
                if (localX <= edgeThreshold) dropTarget = { type: 'insert', panelId: item.panelId, insertIndex: ti };
                else if (localX >= item.width - edgeThreshold) dropTarget = { type: 'insert', panelId: item.panelId, insertIndex: ti + 1 };
                else if (track) dropTarget = { type: 'track', panelId: item.panelId, trackId: item.trackId };
                break outer;
            }
        }
    }
    let targetPanelId = dropTarget?.panelId ?? primaryPanel.panelId;
    let targetTrackId: string | null = dropTarget?.type === 'track' ? dropTarget.trackId : null;
    let insertIndex: number | undefined;
    if (dropTarget?.type === 'track') {
        const panel = canvas.panels.find((p) => p.panelId === dropTarget.panelId);
        const track = panel?.tracks.find((t) => t.trackId === dropTarget.trackId);
        if (track?.trackType === 'depth' || track?.trackType === 'zones') {
            targetTrackId = null;
            const ti = panel?.tracks.findIndex((t) => t.trackId === dropTarget.trackId) ?? -1;
            if (ti >= 0) insertIndex = ti + 1;
        }
    }
    if (!targetTrackId) {
        if (insertIndex === undefined && dropTarget?.type === 'insert') insertIndex = dropTarget.insertIndex;
        targetTrackId = addTrack(canvas.canvasId, targetPanelId, insertIndex);
        if (!targetTrackId && targetPanelId !== primaryPanel.panelId) { targetPanelId = primaryPanel.panelId; targetTrackId = addTrack(canvas.canvasId, targetPanelId); }
    }
    if (!targetTrackId) throw new Error('Could not determine a target track');
    const d = meta.display_defaults ?? { color_hex: 'var(--color-text-disabled)', scale_min: null, scale_max: null, scale_type: 'linear' as const, scale_reversed: false };
    addCurveToTrack(canvas.canvasId, targetPanelId, targetTrackId, { curveId: payload.curveId, curveName: payload.curveName, wellId: payload.wellId, wellName: payload.wellName, color: d.color_hex, lineWidth: 2, opacity: 1, scaleMin: d.scale_min ?? 0, scaleMax: d.scale_max ?? 1, scaleType: d.scale_type, scaleReversed: d.scale_reversed, visible: true, unit: meta.unit || payload.unit });
    if (shouldInitializeViewport && Number.isFinite(meta.depth_from) && Number.isFinite(meta.depth_to) && meta.depth_from < meta.depth_to) {
        updatePanelViewport(canvas.canvasId, primaryPanel.panelId, {
            depthFrom: meta.depth_from,
            depthTo: meta.depth_to,
        });
    }
}
