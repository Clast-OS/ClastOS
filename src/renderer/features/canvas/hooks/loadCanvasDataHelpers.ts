export function removeCurvesById(
    canvas: { canvasId: string; panels: Array<{ panelId: string; tracks: Array<{ trackId: string; curves: Array<{ curveId: string; instanceId: string }> }> }> },
    ids: Set<string> | string[],
    remove: (cid: string, pid: string, tid: string, iid: string) => void,
) {
    const idSet = ids instanceof Set ? ids : new Set(ids);
    canvas.panels.forEach((panel) =>
        panel.tracks.forEach((track) =>
            track.curves.forEach((curve) => {
                if (idSet.has(curve.curveId))
                    remove(canvas.canvasId, panel.panelId, track.trackId, curve.instanceId);
            }),
        ),
    );
}

export function removeWellsById(
    canvas: { canvasId: string; panels: Array<{ panelId: string; tracks: Array<{ trackId: string; curves: Array<{ wellId: string; instanceId: string }> }> }> },
    wellIds: Set<string>,
    remove: (cid: string, pid: string, tid: string, iid: string) => void,
) {
    canvas.panels.forEach((panel) =>
        panel.tracks.forEach((track) =>
            track.curves.forEach((curve) => {
                if (wellIds.has(curve.wellId))
                    remove(canvas.canvasId, panel.panelId, track.trackId, curve.instanceId);
            }),
        ),
    );
}
