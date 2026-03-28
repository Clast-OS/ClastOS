import * as PIXI from 'pixi.js';
import {
    HEADER_TEMPLATES,
    createCurveLabelStyle,
    createCurveMonoStyle,
    formatScaleValue,
    formatLiveValue,
    panelStyle,
    valueStyle,
} from './curveTrackUtils';
import { findNearestDepth } from './viewportUtils';
import type { CurveData, RenderTrack } from './types';

export function renderCurveHeaders(
    headerContainer: PIXI.Container,
    track: RenderTrack,
    curveDataMap: Map<string, CurveData>,
    cursorDepth: number | null,
    rowStartY: number,
) {
    const template = HEADER_TEMPLATES[track.headerTemplate ?? 'classic'];
    const panelLabel = new PIXI.Text((track.label ?? '').toUpperCase(), panelStyle);
    panelLabel.position.set(8, 5);
    headerContainer.addChild(panelLabel);

    let currentRowY = rowStartY;
    track.curves.forEach((curve) => {
        const data = curveDataMap.get(curve.curveId);
        const rowTop = currentRowY;
        currentRowY += template.rowHeight;
        const color = Number.parseInt(curve.color.replace('#', ''), 16);

        const accentFill = new PIXI.Graphics();
        accentFill.beginFill(color, 0.14);
        accentFill.drawRoundedRect(6, rowTop - 2, track.width - 12, template.rowHeight - 2, 4);
        accentFill.endFill();
        headerContainer.addChild(accentFill);

        const scaleLine = new PIXI.Graphics();
        scaleLine.lineStyle(2, color, Math.max(0.75, curve.opacity));
        scaleLine.moveTo(10, rowTop + Math.max(12, Math.floor(template.rowHeight / 2)));
        scaleLine.lineTo(track.width - 10, rowTop + Math.max(12, Math.floor(template.rowHeight / 2)));
        headerContainer.addChild(scaleLine);

        const nameText = new PIXI.Text(curve.displayName ?? curve.curveName, createCurveLabelStyle(color, curve.labelFontSize, curve.labelFontWeight, curve.labelFontStyle));
        nameText.position.set((track.width - nameText.width) / 2, rowTop - 1);
        headerContainer.addChild(nameText);

        const minText = new PIXI.Text(formatScaleValue(curve.scaleMin), createCurveMonoStyle(color));
        minText.position.set(10, rowTop + template.rowHeight - 9);
        headerContainer.addChild(minText);

        const unitText = new PIXI.Text(curve.unit ?? '', createCurveMonoStyle(color));
        unitText.position.set((track.width - unitText.width) / 2, rowTop + template.rowHeight - 9);
        headerContainer.addChild(unitText);

        const maxText = new PIXI.Text(formatScaleValue(curve.scaleMax), createCurveMonoStyle(color));
        maxText.position.set(track.width - maxText.width - 10, rowTop + template.rowHeight - 9);
        headerContainer.addChild(maxText);

        const liveValue = cursorDepth !== null && data
            ? data.value[findNearestDepth(data.depth, cursorDepth)] ?? null
            : null;
        if (template.showLiveValue && liveValue !== null && liveValue !== undefined) {
            const liveText = new PIXI.Text(
                `${Number.isFinite(liveValue) ? formatLiveValue(liveValue) : '-'}`,
                valueStyle,
            );
            liveText.position.set(track.width - liveText.width - 10, rowTop - 1);
            headerContainer.addChild(liveText);
        }
    });
}
