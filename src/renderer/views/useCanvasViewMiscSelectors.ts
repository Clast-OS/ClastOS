import { useMemo } from 'react';
import type { CurveOnTrack } from '../features/canvas-engine/models';
import { findNearestDepth } from '../features/canvas-engine/viewportUtils';
import { gapThreshold } from '../features/canvas-engine/curveTrackUtils';

interface CanvasWithPanels {
    panels: Array<{
        panelId: string;
        tracks: Array<{ trackId: string; curves: CurveOnTrack[] }>;
    }>;
}

export function useNextCanvasName(canvases: Array<{ name: string }>): string {
    return useMemo(() => {
        const usedIndexes = canvases.map((c) => {
            const match = c.name.match(/^Well Canvas (\d+)$/);
            return match ? Number.parseInt(match[1], 10) : 0;
        }).filter((i) => i > 0);
        const nextIndex = usedIndexes.length > 0 ? Math.max(...usedIndexes) + 1 : 1;
        return `Well Canvas ${nextIndex}`;
    }, [canvases]);
}

interface CurveDataEntry { depth: number[]; value: (number | null)[]; unit?: string; }

export function useTooltipValues(
    activeCanvas: CanvasWithPanels | null,
    cursorDepth: number | null,
    crosshairEnabled: boolean,
    curveDataMapRef: React.MutableRefObject<Map<string, CurveDataEntry>>,
    curveDataVersion: number,
): Array<{ instanceId: string; curveName: string; value: number | null; unit?: string; color: string }> {
    return useMemo(() => {
        if (!activeCanvas || cursorDepth === null || !crosshairEnabled) return [];
        const values: Array<{ instanceId: string; curveName: string; value: number | null; unit?: string; color: string }> = [];
        const seenCurves = new Set<string>();
        activeCanvas.panels.forEach((panel) => {
            panel.tracks.forEach((track) => {
                track.curves.forEach((curve) => {
                    if (!curve.visible || seenCurves.has(curve.curveId)) return;
                    const data = curveDataMapRef.current.get(curve.curveId);
                    if (!data || data.depth.length === 0) return;
                    // Same gap notion as the rendered line: beyond half a gap
                    // threshold from any real sample the curve is empty here.
                    const index = findNearestDepth(data.depth, cursorDepth, gapThreshold(data.depth) / 2);
                    const raw = index >= 0 ? data.value[index] : null;
                    seenCurves.add(curve.curveId);
                    values.push({ instanceId: curve.instanceId, curveName: curve.curveName, value: typeof raw === 'number' && Number.isFinite(raw) ? raw : null, unit: curve.unit ?? data.unit, color: curve.color });
                });
            });
        });
        return values;
    }, [activeCanvas, cursorDepth, curveDataVersion, crosshairEnabled]);
}
