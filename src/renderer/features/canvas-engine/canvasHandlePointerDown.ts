import type { CurveTrack } from './CurveTrack';
import type { InteractionHandlers } from './canvasHandleWheel';

export function handlePointerDown(
    event: PointerEvent,
    flattenedTracks: Array<{ trackId: string; x: number; width: number }>,
    curveTracks: Map<string, CurveTrack>,
    handlers: InteractionHandlers,
): void {
    const rect = (event.target as HTMLCanvasElement).getBoundingClientRect();
    const localX = event.clientX - rect.left;
    const localY = event.clientY - rect.top;
    const track = flattenedTracks.find((t) => localX >= t.x && localX <= t.x + t.width) ?? null;
    if (!track) {
        handlers.onTrackSelect?.(null);
        handlers.onCurveSelect?.(null, null, false);
        return;
    }
    const curveTrack = curveTracks.get(track.trackId);
    if (!curveTrack) return;
    const hit = curveTrack.hitTest(localX - track.x, localY);
    if (hit.curveInstanceId) handlers.onCurveSelect?.(hit.curveInstanceId, 'curve', event.metaKey || event.ctrlKey);
    else { handlers.onTrackSelect?.(hit.trackId); handlers.onCurveSelect?.(null); }
}
