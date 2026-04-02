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
    let boundaryX = 0;
    if (fill.mode === 'right') { boundaryX = track.width; g.beginFill(posColor, fillOpacity); }
    else if (fill.mode === 'left') { boundaryX = 0; g.beginFill(posColor, fillOpacity); }
    else if (fill.mode === 'reference') {
        boundaryX = valueToPixel(fill.referenceValue ?? 0, curve.scaleMin, curve.scaleMax, track.width, 0, curve.scaleType, curve.scaleReversed);
        buildRefSegments(points, boundaryX).forEach((seg) => {
            g.beginFill(seg.positive ? posColor : negColor, fillOpacity);
            g.moveTo(boundaryX, seg.pts[0].y);
            seg.pts.forEach((pt) => g.lineTo(pt.x, pt.y));
            g.lineTo(boundaryX, seg.pts[seg.pts.length - 1].y);
            g.endFill();
        });
        g.lineStyle(2, posColor, 0.6).moveTo(boundaryX, HEADER_HEIGHT).lineTo(boundaryX, canvasHeight);
    } else {
        g.moveTo(boundaryX, points[0].y);
        points.forEach((pt) => g.lineTo(pt.x, pt.y));
        g.lineTo(boundaryX, points[points.length - 1].y);
        g.endFill();
    }
}
