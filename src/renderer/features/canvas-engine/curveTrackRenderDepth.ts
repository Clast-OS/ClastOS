import * as PIXI from 'pixi.js';
import { HEADER_HEIGHT } from './DepthTrack';
import { createCurveLabelStyle, createCurveMonoStyle, panelStyle, resolveGridInterval } from './curveTrackUtils';
import type { ViewportState, RenderTrack } from './types';

export function renderDepthTrack(
    headerBg: PIXI.Graphics,
    gridGraphics: PIXI.Graphics,
    headerContainer: PIXI.Container,
    viewport: ViewportState,
    track: RenderTrack,
    canvasHeight: number,
    isSelected: boolean,
    unitSystem: 'ft' | 'm' | null,
) {
    const headerWidth = track.width;
    const titleHeight = 32;
    const scaleHeight = 24;

    gridGraphics.beginFill(0x0F172A, 0.95);
    gridGraphics.drawRect(0, HEADER_HEIGHT, track.width, canvasHeight - HEADER_HEIGHT);
    gridGraphics.endFill();

    headerBg.beginFill(0x121826);
    headerBg.lineStyle(1, isSelected ? 0x3B82F6 : 0x2D3748, isSelected ? 0.6 : 1);
    headerBg.drawRect(0, 0, track.width, HEADER_HEIGHT);
    headerBg.endFill();
    headerBg.beginFill(0x0F172A);
    headerBg.drawRect(0, 0, headerWidth, titleHeight);
    headerBg.endFill();
    headerBg.beginFill(0x111827);
    headerBg.drawRect(0, titleHeight, headerWidth, scaleHeight);
    headerBg.endFill();
    headerBg.lineStyle(1, 0x233042, 1);
    headerBg.moveTo(0, titleHeight);
    headerBg.lineTo(track.width, titleHeight);
    headerBg.moveTo(0, titleHeight + scaleHeight);
    headerBg.lineTo(track.width, titleHeight + scaleHeight);

    const titleText = new PIXI.Text('REFERENCE', panelStyle);
    titleText.position.set(8, 8);
    headerContainer.addChild(titleText);

    const unitText = new PIXI.Text(unitSystem ? `(${unitSystem.toUpperCase()})` : '(--)', createCurveMonoStyle(0x94A3B8));
    unitText.position.set(titleText.x + titleText.width + 6, 10);
    headerContainer.addChild(unitText);

    const pixelsPerInch = 96;
    const pixelsPerCm = pixelsPerInch / 2.54;
    const pixelsPerReference = unitSystem === 'm' ? pixelsPerCm : pixelsPerInch;
    const unitsPerReference = unitSystem === 'm' ? 100 : unitSystem === 'ft' ? 12 : 1;
    const rawScale = (pixelsPerReference / Math.max(viewport.pixelsPerUnit, 0.001)) * unitsPerReference;
    const roundedScale = rawScale < 10 ? Math.round(rawScale) : Math.round(rawScale / 10) * 10;
    const scaleRatio = Math.max(1, roundedScale);
    const scaleText = new PIXI.Text(`1:${scaleRatio}`, createCurveMonoStyle(0xE2E8F0));
    scaleText.position.set(8, titleHeight + 6);
    headerContainer.addChild(scaleText);

    const depthLabel = new PIXI.Text('DEPTH', createCurveLabelStyle(0x94A3B8, 10, '600'));
    depthLabel.position.set(Math.max(0, (headerWidth - depthLabel.width) / 2), titleHeight + scaleHeight + 10);
    headerContainer.addChild(depthLabel);

    const interval = resolveGridInterval(viewport.pixelsPerUnit);
    let depth = Math.ceil(viewport.depthFrom / interval) * interval;
    while (depth <= viewport.depthTo) {
        const y = HEADER_HEIGHT + (depth - viewport.depthFrom) * viewport.pixelsPerUnit;
        if (y > HEADER_HEIGHT && y < canvasHeight) {
            gridGraphics.lineStyle(1, 0x233042, 1);
            gridGraphics.moveTo(40, y);
            gridGraphics.lineTo(track.width - 6, y);
            const label = new PIXI.Text(depth.toFixed(0), createCurveMonoStyle(0xE2E8F0));
            label.position.set(Math.max(0, (track.width - label.width) / 2), y - 6);
            headerContainer.addChild(label);
        }
        depth += interval;
    }
}
