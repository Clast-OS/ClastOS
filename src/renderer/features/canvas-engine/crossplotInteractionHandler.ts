import * as PIXI from 'pixi.js';
import type { CrossplotSelectionTool } from '../crossplot/types';
import type { ViewportRange } from './crossplotEngineTypes';
import { drawSelectionRect, drawPolygonPreview, drawBrushCursor } from './crossplotPreviewRenderer';
import { applyBoxSelection, applyBrushSelection, applyPolygonSelection } from './crossplotSelectionTools';
import { findNearestPoint } from './crossplotSpatialIndex';

export interface InteractionState {
    activeTool: CrossplotSelectionTool;
    brushRadius: number;
    polygonVertices: { x: number; y: number }[];
    selectionStart: { x: number; y: number } | null;
    isPanning: boolean;
    isSelecting: boolean;
    lastPointer: { x: number; y: number } | null;
    selectionAction: 'add' | 'remove';
    selectionHexColor: number;
    selectionColorStr: string;
}

export interface InteractionDeps {
    viewport: ViewportRange | null;
    pointPositions: { x: number; y: number }[];
    points: Array<{ well_id: string; depth: number }>;
    gridBuckets: Map<string, number[]>;
    selectedDepths: Set<string>;
    plotBounds: { x: number; y: number; width: number; height: number };
}

export interface InteractionCallbacks {
    onZoom(factor: number, cx: number, cy: number): void;
    onPan(dx: number, dy: number): void;
    onRender(): void;
    onRenderSelection(): void;
    onSelectionChange(ids: string[]): void;
    onHover(point: { well_id: string; depth: number }, screen: { x: number; y: number }): void;
    onHoverOut(): void;
    onToolChange(tool: CrossplotSelectionTool): void;
    resetFit(): void;
    drawPoints(): void;
    setTool(tool: CrossplotSelectionTool): void;
    app: { render(): void; view: HTMLCanvasElement };
    container: HTMLDivElement;
    selectionRect: PIXI.Graphics;
}

export class CrossplotInteraction {
    constructor(
        private state: InteractionState,
        private deps: InteractionDeps,
        private cb: InteractionCallbacks,
    ) {}

    onKeyDown = (e: KeyboardEvent): void => {
        if (e.key === 'Escape') {
            this.cb.onSelectionChange([]);
            this.setTool('pan');
            this.cb.onToolChange('pan');
            this.state.polygonVertices = []; this.state.isSelecting = false;
            this.cb.selectionRect.clear(); this.state.brushRadius = 30; return;
        }
        if (this.state.activeTool === 'polygon' && this.state.polygonVertices.length > 0 && e.key === 'Enter') {
            if (this.state.polygonVertices.length >= 3) this.applyPolygon();
            this.state.polygonVertices = []; this.state.isSelecting = false; this.cb.selectionRect.clear();
        } else if (this.state.activeTool === 'brush' && ['+', '=', '-', '_'].includes(e.key)) {
            this.state.brushRadius = Math.max(5, Math.min(300, this.state.brushRadius + (e.key === '+' || e.key === '=' ? 2 : -2)));
            const p = this.state.lastPointer || { x: this.deps.plotBounds.x + this.deps.plotBounds.width / 2, y: this.deps.plotBounds.y + this.deps.plotBounds.height / 2 };
            this.drawBrushCursor(p); e.preventDefault();
        }
    };

    onDown = (e: MouseEvent): void => {
        const { x, y } = this.pos(e);
        this.state.lastPointer = { x, y };
        if (this.state.activeTool === 'pan' && !e.shiftKey) {
            this.state.isPanning = true; this.cb.app.view.style.cursor = 'grabbing'; return;
        }
        this.state.isSelecting = true;
        if (this.state.activeTool === 'box' || (this.state.activeTool === 'pan' && e.shiftKey)) {
            this.state.selectionStart = { x, y }; this.cb.selectionRect.clear();
        } else if (this.state.activeTool === 'brush') {
            this.applyBrush({ x, y }); this.drawBrushCursor({ x, y });
        } else if (this.state.activeTool === 'polygon') {
            if (this.state.polygonVertices.length >= 3 && Math.hypot(x - this.state.polygonVertices[0].x, y - this.state.polygonVertices[0].y) < 15) {
                this.applyPolygon(); this.state.polygonVertices = []; this.state.isSelecting = false; this.cb.selectionRect.clear(); return;
            }
            this.state.polygonVertices.push({ x, y }); this.drawPolygonPreview();
        } else if (this.state.activeTool === 'lasso') {
            this.state.polygonVertices = [{ x, y }]; this.cb.selectionRect.clear();
        }
    };

    onUp = (e: MouseEvent): void => {
        const { x, y } = this.pos(e);
        if (this.state.isSelecting) {
            if ((this.state.activeTool === 'box' || this.state.activeTool === 'pan') && this.state.selectionStart) {
                this.applyBox(this.state.selectionStart, { x, y }); this.cb.selectionRect.clear();
            } else if (this.state.activeTool === 'lasso') {
                this.applyPolygon(); this.cb.selectionRect.clear(); this.state.polygonVertices = [];
            }
        }
        this.state.isSelecting = false; this.state.isPanning = false;
        this.cb.setTool(this.state.activeTool);
    };

    onMove = (e: MouseEvent): void => {
        if (!this.deps.viewport) return;
        const { x, y } = this.pos(e);
        if (this.state.isPanning && this.state.lastPointer) {
            this.cb.onPan(x - this.state.lastPointer.x, y - this.state.lastPointer.y);
            this.state.lastPointer = { x, y }; return;
        }
        this.state.lastPointer = { x, y };
        if (this.state.isSelecting) {
            if ((this.state.activeTool === 'box' || this.state.activeTool === 'pan') && this.state.selectionStart)
                drawSelectionRect(this.cb.selectionRect, this.state.selectionStart, { x, y });
            else if (this.state.activeTool === 'brush') { this.applyBrush({ x, y }); this.drawBrushCursor({ x, y }); }
            else if (this.state.activeTool === 'lasso') { this.state.polygonVertices.push({ x, y }); this.drawPolygonPreview(); }
            return;
        }
        const nearest = findNearestPoint({ x, y }, this.deps.gridBuckets, this.deps.pointPositions);
        if (nearest === null) this.cb.onHoverOut();
        else this.cb.onHover(this.deps.points[nearest], this.deps.pointPositions[nearest]);
        if (this.state.activeTool === 'brush') this.drawBrushCursor({ x, y });
        else if (this.state.activeTool === 'polygon' && this.state.polygonVertices.length > 0) this.drawPolygonPreview({ x, y });
    };

    onLeave = (): void => {
        this.state.isPanning = false; this.state.isSelecting = false; this.state.lastPointer = null;
        this.cb.app.view.style.cursor = 'grab'; this.cb.onHoverOut();
    };

    onWheel = (e: WheelEvent): void => {
        if (!this.deps.viewport) return;
        e.preventDefault();
        const { x, y } = this.pos(e);
        if (e.shiftKey && this.state.activeTool === 'brush') {
            const d = (e.deltaY || e.deltaX) > 0 ? -2 : 2;
            this.state.brushRadius = Math.max(5, Math.min(300, this.state.brushRadius + d));
            this.state.lastPointer = this.state.lastPointer || { x, y };
            this.drawBrushCursor(this.state.lastPointer); e.stopPropagation(); return;
        }
        this.cb.onZoom(e.deltaY > 0 ? 1.15 : 0.87, x, y);
    };

    onDblClick = (): void => {
        if (this.state.activeTool === 'polygon' && this.state.polygonVertices.length >= 3) {
            this.applyPolygon(); this.state.polygonVertices = []; this.cb.selectionRect.clear();
        } else if (this.state.activeTool === 'polygon') {
            this.state.polygonVertices = []; this.cb.selectionRect.clear();
        } else this.cb.resetFit();
    };

    setTool(tool: CrossplotSelectionTool): void {
        this.state.activeTool = tool;
        this.cb.setTool(tool);
    }

    private pos(e: MouseEvent): { x: number; y: number } {
        const r = this.cb.container.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    private applyBox(start: { x: number; y: number }, end: { x: number; y: number }): void {
        applyBoxSelection(start, end, this.deps.pointPositions, this.deps.points as any, this.deps.selectedDepths, this.state.selectionAction);
        this.cb.onRenderSelection(); this.cb.onSelectionChange(Array.from(this.deps.selectedDepths));
    }

    private applyBrush(pos: { x: number; y: number }): void {
        if (applyBrushSelection(pos, this.state.brushRadius, this.deps.pointPositions, this.deps.points as any, this.deps.selectedDepths, this.state.selectionAction)) {
            this.cb.onRenderSelection(); this.cb.onSelectionChange(Array.from(this.deps.selectedDepths));
        }
    }

    private applyPolygon(): void {
        applyPolygonSelection(this.state.polygonVertices, this.deps.pointPositions, this.deps.points as any, this.deps.selectedDepths, this.state.selectionAction);
        this.cb.onRenderSelection(); this.cb.onSelectionChange(Array.from(this.deps.selectedDepths));
    }

    private drawPolygonPreview(cursor?: { x: number; y: number }): void {
        drawPolygonPreview(this.cb.selectionRect, this.state.polygonVertices, cursor);
    }

    private drawBrushCursor(pos: { x: number; y: number }): void {
        drawBrushCursor(this.cb.selectionRect, pos, this.state.brushRadius, this.state.selectionAction, this.state.selectionHexColor);
        this.cb.app.render();
    }
}
