import * as PIXI from 'pixi.js';
import { HEADER_HEIGHT } from './DepthTrack';
import type { CurveData, RenderTrack, ViewportState } from './types';
import type { Point } from './curveTrackUtils';
import { HEADER_TEMPLATES, TRACK_TITLE_HEIGHT, panelStyle, distanceToSegment } from './curveTrackUtils';
import { renderDepthTrack } from './renderDepthTrack';
import { renderGrid } from './renderGrid';
import { renderShadingHeaders } from './renderShadingHeaders';
import { renderCurveHeaders } from './renderCurveHeaders';
import { renderCurveLines } from './renderCurveLines';
import { renderCurveFills } from './renderCurveFills';
import { cleanupOrphanedGraphics } from './cleanupGraphics';

export class CurveTrack {
    public container: PIXI.Container;
    private headerBg = new PIXI.Graphics();
    private gridGraphics = new PIXI.Graphics();
    private headerContainer = new PIXI.Container();
    private curveGraphics = new Map<string, PIXI.Graphics>();
    private fillGraphics = new Map<string, PIXI.Graphics>();
    private renderedPoints = new Map<string, Point[]>();
    private currentTrack: RenderTrack | null = null;

    constructor() {
        this.container = new PIXI.Container();
        this.container.sortableChildren = true;
        this.headerBg.zIndex = 0;
        this.gridGraphics.zIndex = 1;
        this.headerContainer.zIndex = 4;
        this.container.addChild(this.headerBg, this.gridGraphics, this.headerContainer);
    }
    public setTrack(track: RenderTrack) { this.currentTrack = track; this.container.x = track.x; }

    public hitTest(localX: number, localY: number): { curveInstanceId: string | null; trackId: string | null; subItem?: 'curve' | 'shading' } {
        if (!this.currentTrack || localX < 0 || localX > this.currentTrack.width) return { curveInstanceId: null, trackId: null };
        const template = HEADER_TEMPLATES[this.currentTrack.headerTemplate ?? 'classic'];
        if (localY <= HEADER_HEIGHT) {
            if (localY < template.rowStart) return { curveInstanceId: null, trackId: this.currentTrack.trackId };
            const activeShadings = this.currentTrack.curves.filter((c) => c.fill && c.fill.mode !== 'none' && !c.meta?.userNodeWellCanvasGuide).sort((a, b) => (a.fill?.order ?? Number.MAX_SAFE_INTEGER) - (b.fill?.order ?? Number.MAX_SAFE_INTEGER) || a.instanceId.localeCompare(b.instanceId));
            const shadingAreaHeight = activeShadings.length * 21;
            if (localY < template.rowStart + shadingAreaHeight) return { curveInstanceId: activeShadings[Math.floor((localY - template.rowStart) / 21)]?.instanceId ?? null, trackId: this.currentTrack.trackId, subItem: 'shading' };
            const headerCurves = this.currentTrack.curves.filter((curve) => !curve.meta?.userNodeWellCanvasGuide);
            return { curveInstanceId: headerCurves[Math.floor((localY - (template.rowStart + shadingAreaHeight)) / template.rowHeight)]?.instanceId ?? null, trackId: this.currentTrack.trackId, subItem: 'curve' };
        }
        let nearestCurveId: string | null = null, nearestDistance = Number.POSITIVE_INFINITY;
        this.renderedPoints.forEach((points, instanceId) => {
            for (let i = 1; i < points.length; i++) {
                const d = distanceToSegment({ x: localX, y: localY }, points[i - 1], points[i]);
                if (d < nearestDistance) { nearestDistance = d; nearestCurveId = instanceId; }
            }
        });
        return nearestCurveId && nearestDistance <= 8 ? { curveInstanceId: nearestCurveId, trackId: this.currentTrack.trackId, subItem: 'curve' } : { curveInstanceId: null, trackId: this.currentTrack.trackId };
    }

    public render(viewport: ViewportState, track: RenderTrack, curveDataMap: Map<string, CurveData>, canvasHeight: number, cursorDepth: number | null, isSelected: boolean, unitSystem: 'ft' | 'm' | null = null, selectedCurveInstanceId: string | null = null, selectedCurveInstanceIds: Set<string> | null = null) {
        this.setTrack(track);
        const template = HEADER_TEMPLATES[track.headerTemplate ?? 'classic'];
        this.headerBg.clear(); this.gridGraphics.clear();
        this.headerContainer.removeChildren().forEach((child: PIXI.DisplayObject) => child.destroy());
        this.renderedPoints.clear(); this.fillGraphics.forEach((g) => g.clear());
        if (track.trackType === 'depth') {
            renderDepthTrack(this.headerBg, this.gridGraphics, this.headerContainer, track.width, canvasHeight, viewport, isSelected, unitSystem);
            return;
        }
        this.headerBg.beginFill(0x161B22).lineStyle(1, isSelected ? 0x3B82F6 : 0x2D3748, isSelected ? 0.55 : 0.9).drawRect(0, 0, track.width, HEADER_HEIGHT).endFill();
        this.headerBg.lineStyle(1, 0x233042, 1).moveTo(0, TRACK_TITLE_HEIGHT).lineTo(track.width, TRACK_TITLE_HEIGHT);
        const panelLabel = new PIXI.Text((track.label ?? '').toUpperCase(), panelStyle);
        panelLabel.position.set(8, 5);
        this.headerContainer.addChild(panelLabel);
        const baseCurveZ = 10;
        this.headerContainer.zIndex = baseCurveZ + track.curves.length * 2 + 101;
        renderGrid(this.gridGraphics, track, viewport, canvasHeight, isSelected);
        const shadingRowY = renderShadingHeaders(this.headerContainer, track, template, template.rowStart);
        renderCurveHeaders(this.headerContainer, track, curveDataMap, template, cursorDepth, shadingRowY);
        this.renderedPoints = renderCurveLines(this.container, track, curveDataMap, viewport, canvasHeight, this.curveGraphics, selectedCurveInstanceId, selectedCurveInstanceIds, baseCurveZ);
        renderCurveFills(this.container, track, curveDataMap, viewport, canvasHeight, this.fillGraphics, this.renderedPoints, baseCurveZ);
        cleanupOrphanedGraphics(this.curveGraphics, this.container, track.curves);
        cleanupOrphanedGraphics(this.fillGraphics, this.container, track.curves.filter((c) => c.fill && c.fill.mode !== 'none'), true);
    }
}
