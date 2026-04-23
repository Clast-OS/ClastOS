import type { CanvasDocument, CurveData } from './models';
import type { FormationTop } from '../../lib/formationTopsApi';
import type { InteractionHandlers } from './CanvasInteractions';
import { setupCanvasPixi } from './setupCanvasPixi';
import * as Core from './CanvasEngineCore';
import type { CanvasTheme } from '../crossplot/types/theme';

type CanvasEngineOptions = InteractionHandlers;
interface DepthRange { depthFrom: number; depthTo: number; }

export type { CurveDropTarget } from './CanvasEngineCore';

export class CanvasEngine {
    private state: Core.CanvasEngineInternals;

    constructor(container: HTMLDivElement, options: CanvasEngineOptions = {}) {
        const pixi = setupCanvasPixi(container);
        this.state = {
            app: pixi.app,
            container,
            depthTrackContainer: pixi.depthTrackContainer,
            curveTracks: new Map(),
            crosshair: pixi.crosshair,
            options,
            canvasDocument: null,
            curveDataMap: new Map(),
            flattenedTracks: [],
            wellGroups: [],
            fullDepthRange: null,
            cursorDepth: null,
            renderingEnabled: true,
            crosshairEnabled: true,
            selectedTrackId: null,
            selectedCurveInstanceId: null,
            selectedCurveInstanceIds: [],
            unitSystem: null,
            selectionGraphics: pixi.selectionGraphics,
            selectedDepths: [],
            selectionColor: 0x8B5CF6,
            formationTops: [],
            formationTopsGraphics: pixi.formationTopsGraphics,
            formationLabelsContainer: pixi.formationLabelsContainer,
            theme: null,
            isDirty: true,
            resizeObserver: null,
        };
        this.state.app.ticker.add(() => {
            if (this.state.renderingEnabled && this.state.isDirty) {
                Core.engineRender(this.state);
                this.state.isDirty = false;
            }
        });
        this.state.resizeObserver = new ResizeObserver(() => {
            const w = this.state.container.clientWidth;
            const h = this.state.container.clientHeight;
            if (w > 0 && h > 0 && this.state.renderingEnabled) {
                this.state.app.renderer.resize(w, h);
                Core.engineSetDirty(this.state);
            }
        });
        this.state.resizeObserver.observe(container);
        const view = this.state.app.view as HTMLCanvasElement;
        view.addEventListener('wheel', (e) => Core.engineOnWheel(this.state, e), { passive: false });
        view.addEventListener('mousemove', (e) => Core.engineOnMouseMove(this.state, e));
        view.addEventListener('mouseleave', () => Core.engineOnMouseLeave(this.state));
        view.addEventListener('pointerdown', (e) => Core.engineOnPointerDown(this.state, e));
    }

    public getSelectionContext() { return Core.engineGetSelectionContext(this.state); }
    public setCanvas(doc: CanvasDocument | null, data: Map<string, CurveData>, range: DepthRange | null, trackId: string | null, curveId: string | null, curveIds: string[], unit: string | null) {
        Core.engineSetCanvas(this.state, doc, data, range, trackId, curveId, curveIds, unit);
    }
    public setDirty() { Core.engineSetDirty(this.state); }
    public getTrackAtX(x: number) { return Core.engineGetTrackAtX(this.state, x); }
    public getDropTargetAtX(x: number) { return Core.engineGetDropTargetAtX(this.state, x); }
    public destroy() { Core.engineDestroy(this.state); }
    public getView(): HTMLCanvasElement { return this.state.app.view as HTMLCanvasElement; }
    public setRenderingEnabled(enabled: boolean) { Core.engineSetRenderingEnabled(this.state, enabled); }
    public setCrosshairEnabled(enabled: boolean) { Core.engineSetCrosshairEnabled(this.state, enabled); }
    public setSelectedDepths(depths: string[], colorHex?: string) { Core.engineSetSelectedDepths(this.state, depths, colorHex); }
    public setTheme(theme: CanvasTheme | null) { Core.engineSetTheme(this.state, theme); }
    public getActiveTheme() { return this.state.theme; }
    public setFormationTops(tops: FormationTop[]) { Core.engineSetFormationTops(this.state, tops); }
}
