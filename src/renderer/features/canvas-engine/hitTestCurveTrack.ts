import { HEADER_HEIGHT } from './DepthTrack';
import { CURVE_HIT_DISTANCE, HEADER_TEMPLATES, distanceToSegment, type Point } from './curveTrackUtils';
import type { RenderTrack } from './types';
import type { HitTestResult } from './HitTestResult';

export function hitTestCurveTrack(
    localX: number,
    localY: number,
    currentTrack: RenderTrack | null,
    renderedPoints: Map<string, Point[]>,
): HitTestResult {
    if (!currentTrack) {
        return { curveInstanceId: null, trackId: null };
    }
    const template = HEADER_TEMPLATES[currentTrack.headerTemplate ?? 'classic'];

    if (localX < 0 || localX > currentTrack.width) {
        return { curveInstanceId: null, trackId: null };
    }

    if (localY <= HEADER_HEIGHT) {
        if (localY < template.rowStart) {
            return { curveInstanceId: null, trackId: currentTrack.trackId };
        }

        const activeShadings = currentTrack.curves
            .filter((c) => c.fill && c.fill.mode !== 'none' && !c.meta?.userNodeWellCanvasGuide)
            .sort((a, b) => {
                const diff = (a.fill?.order ?? Number.MAX_SAFE_INTEGER) - (b.fill?.order ?? Number.MAX_SAFE_INTEGER);
                return diff !== 0 ? diff : a.instanceId.localeCompare(b.instanceId);
            });
        const shadingAreaHeight = activeShadings.length * 21;

        if (localY < template.rowStart + shadingAreaHeight) {
            const targetShade = activeShadings[Math.floor((localY - template.rowStart) / 21)];
            return { curveInstanceId: targetShade?.instanceId ?? null, trackId: currentTrack.trackId, subItem: 'shading' };
        }

        const headerCurves = currentTrack.curves.filter((curve) => !curve.meta?.userNodeWellCanvasGuide);
        const targetCurve = headerCurves[Math.floor((localY - (template.rowStart + shadingAreaHeight)) / template.rowHeight)];
        return { curveInstanceId: targetCurve?.instanceId ?? null, trackId: currentTrack.trackId, subItem: 'curve' };
    }

    const point = { x: localX, y: localY };
    let nearestCurveId: string | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;

    renderedPoints.forEach((points, instanceId) => {
        for (let index = 1; index < points.length; index += 1) {
            const distance = distanceToSegment(point, points[index - 1], points[index]);
            if (distance < nearestDistance) {
                nearestDistance = distance;
                nearestCurveId = instanceId;
            }
        }
    });

    if (nearestCurveId && nearestDistance <= CURVE_HIT_DISTANCE)
        return { curveInstanceId: nearestCurveId, trackId: currentTrack.trackId, subItem: 'curve' };

    return { curveInstanceId: null, trackId: currentTrack.trackId };
}
