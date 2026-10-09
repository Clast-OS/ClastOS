import { useMemo } from 'react';
import type { CanvasDocument, CurveOnTrack, CurveData } from '../../../canvas-engine/models';
import { findNearestDepth } from '../../../canvas-engine/viewportUtils';
import { gapThreshold } from '../../../canvas-engine/curveTrackUtils';

export function useSelectedCurveContexts(
    activeCanvas: CanvasDocument | null,
    selectedCurveInstanceIds: string[],
) {
    return useMemo(() => {
        if (!activeCanvas || selectedCurveInstanceIds.length === 0) return [] as Array<{ panelId: string; trackId: string; curve: CurveOnTrack }>;
        const contexts: Array<{ panelId: string; trackId: string; curve: CurveOnTrack }> = [];
        activeCanvas.panels.forEach((p: any) => p.tracks.forEach((t: any) => t.curves.forEach((c: any) => {
            if (selectedCurveInstanceIds.includes(c.instanceId)) contexts.push({ panelId: p.panelId, trackId: t.trackId, curve: c });
        })));
        return contexts;
    }, [activeCanvas, selectedCurveInstanceIds]);
}

export function useSelectedCurvePairForBetween(selectedCurveContexts: Array<{ panelId: string; trackId: string; curve: CurveOnTrack }>) {
    return useMemo(() => {
        if (selectedCurveContexts.length < 2) return null;
        const grouped = new Map<string, typeof selectedCurveContexts>();
        selectedCurveContexts.forEach((ctx) => {
            const key = `${ctx.panelId}:${ctx.trackId}`;
            if (!grouped.has(key)) grouped.set(key, []);
            grouped.get(key)?.push(ctx);
        });
        for (const group of grouped.values()) {
            if (group.length >= 2) return group.slice(0, 2);
        }
        return null;
    }, [selectedCurveContexts]);
}

export function useNextCanvasName(canvases: Array<{ name: string }>): string {
    return useMemo(() => {
        const usedIndexes = canvases.map((c) => {
            const m = c.name.match(/^Well Canvas (\d+)$/);
            return m ? Number.parseInt(m[1], 10) : 0;
        }).filter((i) => i > 0);
        const nextIndex = usedIndexes.length > 0 ? Math.max(...usedIndexes) + 1 : 1;
        return `Well Canvas ${nextIndex}`;
    }, [canvases]);
}

export function useTooltipValues(
    activeCanvas: CanvasDocument | null,
    cursorDepth: number | null,
    crosshairEnabled: boolean,
    curveDataMapRef: React.MutableRefObject<Map<string, CurveData>>,
    curveDataVersion: number,
) {
    return useMemo(() => {
        if (!activeCanvas || cursorDepth === null || !crosshairEnabled) return [];
        const values: Array<{ instanceId: string; curveName: string; value: number | null; unit?: string; color: string }> = [];
        const seenCurves = new Set<string>();
        activeCanvas.panels.forEach((p: any) => p.tracks.forEach((t: any) => t.curves.forEach((c: any) => {
            if (!c.visible || seenCurves.has(c.curveId)) return;
            const data = curveDataMapRef.current.get(c.curveId);
            if (!data || data.depth.length === 0) return;
            // Same gap notion as the rendered line: beyond half a gap
            // threshold from any real sample the curve is empty here, so the
            // tooltip shows '---' instead of the nearest sample's value.
            const index = findNearestDepth(data.depth, cursorDepth, gapThreshold(data.depth) / 2);
            const raw = index >= 0 ? data.value[index] : null;
            seenCurves.add(c.curveId);
            values.push({ instanceId: c.instanceId, curveName: c.curveName, value: typeof raw === 'number' && Number.isFinite(raw) ? raw : null, unit: c.unit ?? data.unit, color: c.color });
        })));
        return values;
        // curveDataVersion is intentionally included to recompute when curve data changes
    }, [activeCanvas, cursorDepth, curveDataVersion, crosshairEnabled]);
}
