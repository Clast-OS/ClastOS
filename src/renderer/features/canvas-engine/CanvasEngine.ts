import * as PIXI from 'pixi.js';
import type { CanvasDocument, CurveData } from './models';
import { CurveTrack } from './CurveTrack';
import { DepthTrack, DEPTH_TRACK_WIDTH } from './DepthTrack';
import type { RenderTrack } from './types';
import type { FormationTop } from '../../lib/formationTopsApi';
import { resolveDropTarget, type CurveDropTarget } from './DropTargetResolver';
import { renderCanvas } from './CanvasRenderer';
import { handleWheel, handleMouseMove, handlePointerDown, handleMouseLeave, type InteractionHandlers } from './CanvasInteractions';
import { setupCanvasPixi } from './CanvasPixiSetup';

type CanvasEngineOptions = InteractionHandlers;
interface DepthRange { depthFrom: number; depthTo: number; }

export type { CurveDropTarget } from './DropTargetResolver';

export class CanvasEngine {
    private app: PIXI.Application;
    private container: HTMLDivElement;
    private depthTrack: DepthTrack;
    private curveTracks = new Map<string, CurveTrack>();
    private crosshair: PIXI.Graphics;
    private isDirty = true;
    private resizeObserver: ResizeObserver | null = null;
    private options: CanvasEngineOptions;
    private canvasDocument: CanvasDocument | null = null;
    private curveDataMap = new Map<string, CurveData>();
    private flattenedTracks: Array<RenderTrack & { panelId: string }> = [];
    private fullDepthRange: DepthRange | null = null;
    private cursorDepth: number | null = null;
    private renderingEnabled = true;
    private theme: any = null;
    private crosshairEnabled = true;
    private selectedTrackId: string | null = null;
    private selectedCurveInstanceId: string | null = null;
    private selectedCurveInstanceIds: string[] = [];
    private unitSystem: string | null = null;
    private selectionGraphics: PIXI.Graphics;
    private selectedDepths: string[] = [];
    private selectionColor = 0x8B5CF6;
    private formationTops: FormationTop[] = [];
    private formationTopsGraphics: PIXI.Graphics;
    private formationLabelsContainer: PIXI.Container;

    constructor(container: HTMLDivElement, options: CanvasEngineOptions = {}) {
        this.container = container; this.options = options;
        const pixi = setupCanvasPixi(container);
        this.app = pixi.app;
        this.crosshair = pixi.crosshair;
        this.selectionGraphics = pixi.selectionGraphics;
        this.formationTopsGraphics = pixi.formationTopsGraphics;
        this.formationLabelsContainer = pixi.formationLabelsContainer;
        this.depthTrack = new DepthTrack();
        pixi.depthTrackContainer.addChild(this.depthTrack.container);
        this.app.ticker.add(() => { if (this.renderingEnabled && this.isDirty) { this.render(); this.isDirty = false; } });
        this.resizeObserver = new ResizeObserver(() => { if (this.renderingEnabled) { this.app.renderer.resize(this.container.clientWidth, this.container.clientHeight); this.setDirty(); } });
        this.resizeObserver.observe(this.container);
        const view = this.app.view as HTMLCanvasElement;
        view.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
        view.addEventListener('mousemove', (e) => this.onMouseMove(e));
        view.addEventListener('mouseleave', () => { handleMouseLeave(this.crosshair, this.options); this.setDirty(); });
        view.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    }

    public getSelectionContext() { return { curveId: this.selectedCurveInstanceId, curveIds: this.selectedCurveInstanceIds, unitSystem: this.unitSystem }; }
    public setCanvas(doc: CanvasDocument | null, data: Map<string, CurveData>, range: DepthRange | null, trackId: string | null, curveId: string | null, curveIds: string[], unit: string | null) {
        this.canvasDocument = doc; this.curveDataMap = data; this.fullDepthRange = range;
        this.selectedTrackId = trackId; this.selectedCurveInstanceId = curveId; this.selectedCurveInstanceIds = curveIds; this.unitSystem = unit;
        this.rebuildTracks(); this.setDirty();
    }
    public setDirty() { this.isDirty = true; }
    public getTrackAtX(x: number) { return this.flattenedTracks.find((t) => x >= t.x && x <= t.x + t.width) ?? null; }
    public getDropTargetAtX(x: number): CurveDropTarget | null { return resolveDropTarget(x, this.flattenedTracks, this.canvasDocument); }
    public destroy() { this.resizeObserver?.disconnect(); this.app.destroy(true, { children: true }); }
    public getView(): HTMLCanvasElement { return this.app.view as HTMLCanvasElement; }
    public setRenderingEnabled(enabled: boolean) {
        this.renderingEnabled = enabled;
        if (enabled) { const w = this.container.clientWidth, h = this.container.clientHeight; if (w > 0 && h > 0) this.app.renderer.resize(w, h); this.setDirty(); }
        else { this.crosshair.clear(); this.cursorDepth = null; this.options.onCursorDepthChange?.(null); this.options.onCursorPositionChange?.(null); }
    }
    public setCrosshairEnabled(enabled: boolean) {
        this.crosshairEnabled = enabled;
        if (!enabled) { this.crosshair.clear(); this.cursorDepth = null; this.options.onCursorDepthChange?.(null); this.options.onCursorPositionChange?.(null); } else this.setDirty();
    }
    public setSelectedDepths(depths: string[], colorHex?: string) { this.selectedDepths = depths; if (colorHex) this.selectionColor = parseInt(colorHex.replace('#', ''), 16); this.setDirty(); }
    public setTheme(theme: any) { this.theme = theme; if (theme?.background && typeof theme.background === 'string') { try { const bg = parseInt(theme.background.replace('#', '0x'), 16); if (this.app?.renderer?.background) this.app.renderer.background.color = bg; } catch { /* ignore */ } } this.setDirty(); }
    public getActiveTheme() { return this.theme; }
    public setFormationTops(tops: FormationTop[]) { this.formationTops = tops; this.setDirty(); }
    private render() { renderCanvas(this.depthTrack, this.curveTracks, this.flattenedTracks, this.canvasDocument, this.curveDataMap, this.fullDepthRange, this.cursorDepth, this.selectedTrackId, this.selectionGraphics, this.selectionColor, this.selectedDepths, this.formationTopsGraphics, this.formationLabelsContainer, this.formationTops, this.app.screen.height); }
    private rebuildTracks() {
        const used = new Set<string>(); this.flattenedTracks = [];
        if (!this.canvasDocument) return;
        let cx = DEPTH_TRACK_WIDTH;
        this.canvasDocument.panels.forEach((panel) => { panel.tracks.forEach((track) => { this.flattenedTracks.push({ ...track, panelId: panel.panelId, x: cx }); used.add(track.trackId); cx += track.width; if (!this.curveTracks.has(track.trackId)) { const ct = new CurveTrack(); this.curveTracks.set(track.trackId, ct); this.app.stage.addChild(ct.container); } }); });
        this.curveTracks.forEach((track, id) => { if (!used.has(id)) { this.app.stage.removeChild(track.container); this.curveTracks.delete(id); } });
    }
    private onWheel(e: WheelEvent) { handleWheel(e, this.canvasDocument, this.app.screen.height, this.options); }
    private onMouseMove(e: MouseEvent) { const r = handleMouseMove(e, this.crosshair, this.crosshairEnabled, this.canvasDocument, this.app.screen.height, this.options); if (r.dirty) { this.cursorDepth = r.cursorDepth; this.setDirty(); } }
    private onPointerDown(e: PointerEvent) { handlePointerDown(e, this.flattenedTracks, this.curveTracks, this.options); }
}
