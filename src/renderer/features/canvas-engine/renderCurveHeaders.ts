import * as PIXI from 'pixi.js';
import { findNearestDepth } from './viewportUtils';
import { resolveScaleEdges } from './scaleMath';
import type { CurveData, RenderTrack } from './types';
import { valueStyle, createCurveLabelStyle, createCurveMonoStyle, formatScaleValue, formatLiveValue, gapThreshold } from './curveTrackUtils';
import type { HeaderTemplateConfig } from './curveTrackUtils';

export function renderCurveHeaders(
    headerContainer: PIXI.Container,
    track: RenderTrack,
    curveDataMap: Map<string, CurveData>,
    template: HeaderTemplateConfig,
    cursorDepth: number | null,
    startRowY: number,
): number {
    if (track.meta?.hideCurveHeaders === true) return startRowY;
    let currentRowY = startRowY;
    track.curves.filter((curve) => !curve.meta?.userNodeWellCanvasGuide).forEach((curve) => {
        const data = curveDataMap.get(curve.curveId);
        const rowTop = currentRowY;
        currentRowY += template.rowHeight;
        const color = Number.parseInt(curve.color.replace('#', ''), 16);
        const accentFill = new PIXI.Graphics();
        accentFill.beginFill(color, 0.14).drawRoundedRect(6, rowTop - 2, track.width - 12, template.rowHeight - 2, 4).endFill();
        headerContainer.addChild(accentFill);
        const scaleLine = new PIXI.Graphics();
        scaleLine.lineStyle(2, color, Math.max(0.75, curve.opacity));
        scaleLine.moveTo(10, rowTop + Math.max(12, Math.floor(template.rowHeight / 2))).lineTo(track.width - 10, rowTop + Math.max(12, Math.floor(template.rowHeight / 2)));
        headerContainer.addChild(scaleLine);
        const nameText = new PIXI.Text(curve.displayName ?? curve.curveName, createCurveLabelStyle(color, curve.labelFontSize, curve.labelFontWeight, curve.labelFontStyle));
        nameText.position.set((track.width - nameText.width) / 2, rowTop - 1);
        headerContainer.addChild(nameText);
        // Edge labels follow the rendered scale: a reversed curve shows its
        // larger limit on the left (NPHI `0.45 | -0.15`, DT `140 | 40`), so
        // the header always reads the same limits the polyline is drawn with.
        const edges = resolveScaleEdges(curve.scaleMin, curve.scaleMax, curve.scaleReversed);
        const minText = new PIXI.Text(formatScaleValue(edges.left), createCurveMonoStyle(color));
        minText.position.set(10, rowTop + template.rowHeight - 9);
        headerContainer.addChild(minText);
        const unitText = new PIXI.Text(curve.unit ?? '', createCurveMonoStyle(color));
        unitText.position.set((track.width - unitText.width) / 2, rowTop + template.rowHeight - 9);
        headerContainer.addChild(unitText);
        const maxText = new PIXI.Text(formatScaleValue(edges.right), createCurveMonoStyle(color));
        maxText.position.set(track.width - maxText.width - 10, rowTop + template.rowHeight - 9);
        headerContainer.addChild(maxText);
        const nearest = cursorDepth !== null && data ? findNearestDepth(data.depth, cursorDepth, gapThreshold(data.depth) / 2) : -1;
        const raw = nearest >= 0 ? data?.value[nearest] : null;
        const liveValue = typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
        if (template.showLiveValue && liveValue !== null && liveValue !== undefined) {
            const liveText = new PIXI.Text(`${Number.isFinite(liveValue) ? formatLiveValue(liveValue) : '-'}`, valueStyle);
            liveText.position.set(track.width - liveText.width - 10, rowTop - 1);
            headerContainer.addChild(liveText);
        }
    });
    return currentRowY;
}
