import type { CurveTrack } from './CurveTrack';
import type { InteractionHandlers } from './canvasHandleWheel';
import { HEADER_HEIGHT } from './DepthTrack';
import { computePrimaryViewport } from './ViewportCalculator';
import type { CanvasDocument } from './models';

export function handlePointerDown(
    event: PointerEvent,
    flattenedTracks: Array<{ trackId: string; x: number; width: number }>,
    curveTracks: Map<string, CurveTrack>,
    handlers: InteractionHandlers,
    zoneCreationActive?: boolean,
    onZoneSplit?: (depth: number) => void,
    canvasDocument?: CanvasDocument | null,
    screenHeight?: number,
): void {
    if (event.button !== 0) return;
    if (zoneCreationActive && onZoneSplit && canvasDocument && screenHeight) {
        const primaryViewport = computePrimaryViewport(canvasDocument, screenHeight);
        if (primaryViewport) {
            const rect = (event.target as HTMLCanvasElement).getBoundingClientRect();
            const mouseY = event.clientY - rect.top;
            if (mouseY >= HEADER_HEIGHT) {
                const depth = primaryViewport.viewport.depthFrom + (mouseY - HEADER_HEIGHT) / primaryViewport.viewport.pixelsPerUnit;
                onZoneSplit(depth);
            }
        }
        return;
    }
    const rect = (event.target as HTMLCanvasElement).getBoundingClientRect();
    const localX = event.clientX - rect.left;
    const localY = event.clientY - rect.top;
    const track = flattenedTracks.find((t) => localX >= t.x && localX <= t.x + t.width) ?? null;
    if (!track) { handlers.onTrackSelect?.(null); handlers.onCurveSelect?.(null, null, false); return; }
    const curveTrack = curveTracks.get(track.trackId);
    if (!curveTrack) return;
    const hit = curveTrack.hitTest(localX - track.x, localY);
    if (hit.curveInstanceId) handlers.onCurveSelect?.(hit.curveInstanceId, hit.subItem ?? 'curve', event.metaKey || event.ctrlKey);
    else { handlers.onTrackSelect?.(hit.trackId); handlers.onCurveSelect?.(null); }
}
