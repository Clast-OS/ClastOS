import type { CrossplotSelectionTool } from '../crossplot/types';

export interface CrossplotInteractionCallbacks {
    zoom(factor: number, cx: number, cy: number): void;
    pan(dx: number, dy: number): void;
    applyBoxSelection(start: { x: number; y: number }, end: { x: number; y: number }): void;
    applyBrushSelection(pos: { x: number; y: number }): void;
    applyPolygonSelection(vertices: { x: number; y: number }[]): void;
    resetFit(): void;
    drawSelectionRect(start: { x: number; y: number }, end: { x: number; y: number }): void;
    drawPolygonPreview(cursor?: { x: number; y: number }): void;
    drawBrushCursor(pos: { x: number; y: number }): void;
    clearSelectionPreview(): void;
    onToolChange?(tool: CrossplotSelectionTool): void;
    onSelectionChange?(ids: string[]): void;
    clearSelection(): void;
}

export class CrossplotInteraction {
    public activeTool: CrossplotSelectionTool = 'pan';
    public brushRadius = 30;
    public polygonVertices: { x: number; y: number }[] = [];
    private isPanning = false;
    private isSelecting = false;
    private lastPointer: { x: number; y: number } | null = null;
    private selectionStart: { x: number; y: number } | null = null;
    private cb: CrossplotInteractionCallbacks;

    constructor(cb: CrossplotInteractionCallbacks) {
        this.cb = cb;
    }

    setup(view: HTMLCanvasElement, container: HTMLDivElement): void {
        view.addEventListener('mousemove', e => this.onMove(e, container));
        view.addEventListener('mouseleave', () => this.onLeave(view));
        view.addEventListener('mousedown', e => this.onDown(e, container));
        view.addEventListener('mouseup', e => this.onUp(e, container));
        view.addEventListener('wheel', e => this.onWheel(e, container));
        view.addEventListener('dblclick', () => this.onDblClick());
        window.addEventListener('keydown', e => this.onKeyDown(e));
        new ResizeObserver(() => this.cb.zoom(1, 0, 0)).observe(container);
    }

    setTool(tool: CrossplotSelectionTool, view: HTMLCanvasElement): void {
        const changing = this.activeTool !== tool;
        this.activeTool = tool;
        if (changing) { this.polygonVertices = []; this.isSelecting = false; this.cb.clearSelectionPreview(); }
        const cursors: Record<CrossplotSelectionTool, string> = {
            pan: 'grab', box: 'crosshair', polygon: 'crosshair', lasso: 'crosshair', brush: 'none',
        };
        view.style.cursor = cursors[tool];
    }

    private pos(e: MouseEvent, c: HTMLDivElement) {
        const r = c.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    private onDown(e: MouseEvent, c: HTMLDivElement): void {
        const { x, y } = this.pos(e, c);
        this.lastPointer = { x, y };
        if (this.activeTool === 'pan' && !e.shiftKey) { this.isPanning = true; return; }
        this.isSelecting = true;
        if (this.activeTool === 'box' || (this.activeTool === 'pan' && e.shiftKey)) {
            this.selectionStart = { x, y };
        } else if (this.activeTool === 'brush') {
            this.cb.applyBrushSelection({ x, y }); this.cb.drawBrushCursor({ x, y });
        } else if (this.activeTool === 'polygon') {
            if (this.polygonVertices.length >= 3) {
                const s = this.polygonVertices[0];
                if (Math.hypot(x - s.x, y - s.y) < 15) {
                    this.cb.applyPolygonSelection(this.polygonVertices);
                    this.polygonVertices = []; this.isSelecting = false; this.cb.clearSelectionPreview(); return;
                }
            }
            this.polygonVertices.push({ x, y }); this.cb.drawPolygonPreview();
        } else if (this.activeTool === 'lasso') {
            this.polygonVertices = [{ x, y }]; this.cb.clearSelectionPreview();
        }
    }

    private onUp(e: MouseEvent, c: HTMLDivElement): void {
        const { x, y } = this.pos(e, c);
        if (this.isSelecting) {
            if ((this.activeTool === 'box' || this.activeTool === 'pan') && this.selectionStart) {
                this.cb.applyBoxSelection(this.selectionStart, { x, y }); this.cb.clearSelectionPreview();
            } else if (this.activeTool === 'lasso') {
                this.cb.applyPolygonSelection(this.polygonVertices);
                this.cb.clearSelectionPreview(); this.polygonVertices = [];
            }
        }
        this.isSelecting = false; this.isPanning = false;
    }

    private onMove(e: MouseEvent, c: HTMLDivElement): void {
        const { x, y } = this.pos(e, c);
        if (this.isPanning && this.lastPointer) {
            this.cb.pan(x - this.lastPointer.x, y - this.lastPointer.y);
            this.lastPointer = { x, y }; return;
        }
        this.lastPointer = { x, y };
        if (this.isSelecting) {
            if ((this.activeTool === 'box' || this.activeTool === 'pan') && this.selectionStart)
                this.cb.drawSelectionRect(this.selectionStart, { x, y });
            else if (this.activeTool === 'brush') { this.cb.applyBrushSelection({ x, y }); this.cb.drawBrushCursor({ x, y }); }
            else if (this.activeTool === 'lasso') { this.polygonVertices.push({ x, y }); this.cb.drawPolygonPreview(); }
        } else if (this.activeTool === 'brush') {
            this.cb.drawBrushCursor({ x, y });
        } else if (this.activeTool === 'polygon' && this.polygonVertices.length > 0) {
            this.cb.drawPolygonPreview({ x, y });
        }
    }

    private onLeave(view: HTMLCanvasElement): void {
        this.isPanning = false; this.isSelecting = false; this.lastPointer = null;
        view.style.cursor = 'grab';
    }

    private onWheel(e: WheelEvent, c: HTMLDivElement): void {
        e.preventDefault();
        const { x, y } = this.pos(e, c);
        if (e.shiftKey && this.activeTool === 'brush') {
            const d = (e.deltaY || e.deltaX) > 0 ? -2 : 2;
            this.brushRadius = Math.max(5, Math.min(300, this.brushRadius + d));
            this.cb.drawBrushCursor(this.lastPointer ?? { x, y }); e.stopPropagation(); return;
        }
        this.cb.zoom(e.deltaY > 0 ? 1.15 : 0.87, x, y);
    }

    private onDblClick(): void {
        if (this.activeTool === 'polygon' && this.polygonVertices.length >= 3) {
            this.cb.applyPolygonSelection(this.polygonVertices);
            this.polygonVertices = []; this.cb.clearSelectionPreview();
        } else { this.cb.resetFit(); }
    }

    private onKeyDown(e: KeyboardEvent): void {
        if (e.key === 'Escape') {
            this.cb.clearSelection(); this.polygonVertices = []; this.isSelecting = false;
            this.cb.clearSelectionPreview(); this.brushRadius = 30; return;
        }
        if (this.activeTool === 'polygon' && e.key === 'Enter' && this.polygonVertices.length >= 3) {
            this.cb.applyPolygonSelection(this.polygonVertices);
            this.polygonVertices = []; this.isSelecting = false; this.cb.clearSelectionPreview();
        } else if (this.activeTool === 'brush' && (e.key === '+' || e.key === '=' || e.key === '-' || e.key === '_')) {
            this.brushRadius = Math.max(5, Math.min(300, this.brushRadius + (e.key === '+' || e.key === '=' ? 2 : -2)));
            this.cb.drawBrushCursor(this.lastPointer ?? { x: 0, y: 0 }); e.preventDefault();
        }
    }
}
