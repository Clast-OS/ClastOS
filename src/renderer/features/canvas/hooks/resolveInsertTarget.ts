import type { CanvasDocument } from '../../canvas-engine/models';
import type { CurveDropTarget } from '../../canvas-engine/CanvasEngine';

export function resolveInsertTarget(
    canvas: CanvasDocument,
    dropTarget: CurveDropTarget | null,
) {
    const primaryPanel = canvas.panels[0];
    const targetPanelId = dropTarget?.panelId ?? primaryPanel.panelId;
    let insertIndex: number | undefined;
    if (dropTarget?.type === 'insert') {
        insertIndex = dropTarget.insertIndex;
    } else if (dropTarget?.type === 'track') {
        const targetPanel = canvas.panels.find(
            (p) => p.panelId === targetPanelId,
        );
        const trackIndex =
            targetPanel?.tracks.findIndex((t) => t.trackId === dropTarget.trackId) ?? -1;
        if (trackIndex >= 0) insertIndex = trackIndex + 1;
    }
    return { primaryPanel, targetPanelId, insertIndex };
}
