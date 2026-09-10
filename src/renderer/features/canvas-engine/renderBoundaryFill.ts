import * as PIXI from 'pixi.js';
import { HEADER_HEIGHT } from './DepthTrack';
import { valueToPixel } from './viewportUtils';
import type { RenderTrack } from './types';
import type { Point } from './curveTrackUtils';
import { buildRefSegments } from './buildRefSegments';

export function renderBoundaryFill(
    g: PIXI.Graphics, curve: RenderTrack['curves'][0], track: RenderTrack,
    points: Point[], fill: NonNullable<RenderTrack['curves'][0]['fill']>,
    posColor: number, negColor: number, fillOpacity: number, canvasHeight: number,
): void {
    if (fill.mode === 'right' || fill.mode === 'left') {
        const boundaryX = fill.mode === 'right' ? track.width : 0;
        g.beginFill(posColor, fillOpacity);
        g.moveTo(boundaryX, points[0].y);
        points.forEach((pt) => g.lineTo(pt.x, pt.y));
        g.lineTo(boundaryX, points[points.length - 1].y);
        g.endFill();
    } else if (fill.mode === 'reference') {
        const boundaryX = valueToPixel(fill.referenceValue ?? 0, curve.scaleMin, curve.scaleMax, track.width, 0, curve.scaleType, curve.scaleReversed);
        if (curve.meta?.userNodeWellCanvasGuide) {
            g.lineStyle(2, posColor, 0.6).moveTo(boundaryX, HEADER_HEIGHT).lineTo(boundaryX, canvasHeight);
            return;
        }
        buildRefSegments(points, boundaryX).forEach((seg) => {
            g.beginFill(seg.positive ? posColor : negColor, fillOpacity);
            g.moveTo(boundaryX, seg.pts[0].y);
            seg.pts.forEach((pt) => g.lineTo(pt.x, pt.y));
            g.lineTo(boundaryX, seg.pts[seg.pts.length - 1].y);
            g.endFill();
        });
        g.lineStyle(2, posColor, 0.6).moveTo(boundaryX, HEADER_HEIGHT).lineTo(boundaryX, canvasHeight);
    }
}
