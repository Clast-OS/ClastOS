import * as PIXI from 'pixi.js';
import type { CanvasDocument, CurveData } from './models';
import { CurveTrack } from './CurveTrack';
import { DepthTrack, DEPTH_TRACK_WIDTH, HEADER_HEIGHT } from './DepthTrack';
import type { RenderTrack, ViewportState } from './types';
import type { FormationTop } from '../lib/formationTopsApi';

interface CanvasEngineOptions {
    onCurveSelect?: (instanceId: string | null, subItem?: 'curve' | 'shading' | null, additive?: boolean) => void;
    onTrackSelect?: (trackId: string | null) => void;
    onViewportChange?: (panelId: string, viewport: { depthFrom: number; depthTo: number }) => void;
    onCursorDepthChange?: (depth: number | null) => void;
    onCursorPositionChange?: (position: { x: number; y: number } | null) => void;
}

interface DepthRange {
    depthFrom: number;
    depthTo: number;
}

type FlattenedTrack = RenderTrack & { panelId: string };

export type CurveDropTarget =
    | { type: 'track'; panelId: string; trackId: string }
    | { type: 'insert'; panelId: string; insertIndex: number };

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
    private flattenedTracks: FlattenedTrack[] = [];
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
    private selectionColor = 0x8B5CF6; // Agent purple
    private formationTops: FormationTop[] = [];
    private formationTopsGraphics: PIXI.Graphics;
    private formationLabelsContainer: PIXI.Container;

    constructor(container: HTMLDivElement, options: CanvasEngineOptions = {}) {
        this.container = container;
        this.options = options;
        this.app = new PIXI.Application({
            width: container.clientWidth,
            height: container.clientHeight,
            backgroundColor: 0x0F1117,
            antialias: true,
            resolution: window.devicePixelRatio || 1,
            autoDensity: true,
        });

        container.appendChild(this.app.view as HTMLCanvasElement);

        this.depthTrack = new DepthTrack();
        this.app.stage.addChild(this.depthTrack.container);

        this.selectionGraphics = new PIXI.Graphics();
        this.app.stage.addChild(this.selectionGraphics);

        this.formationTopsGraphics = new PIXI.Graphics();
        this.app.stage.addChild(this.formationTopsGraphics);

        this.formationLabelsContainer = new PIXI.Container();
        this.app.stage.addChild(this.formationLabelsContainer);

        this.crosshair = new PIXI.Graphics();
        this.app.stage.addChild(this.crosshair);

        this.setupTicker();
        this.setupResizeObserver();
        this.setupInteraction();
    }

    public getSelectionContext() {
        return {
            curveId: this.selectedCurveInstanceId,
            curveIds: this.selectedCurveInstanceIds,
            unitSystem: this.unitSystem,
        };
    }

    public setCanvas(
        canvasDocument: CanvasDocument | null,
        curveDataMap: Map<string, CurveData>,
        fullDepthRange: DepthRange | null,
        selectedTrackId: string | null,
        selectedCurveInstanceId: string | null,
        selectedCurveInstanceIds: string[],
        unitSystem: string | null,
    ) {
        this.canvasDocument = canvasDocument;
        this.curveDataMap = curveDataMap;
        this.fullDepthRange = fullDepthRange;
        this.selectedTrackId = selectedTrackId;
        this.selectedCurveInstanceId = selectedCurveInstanceId;
        this.selectedCurveInstanceIds = selectedCurveInstanceIds;
        this.unitSystem = unitSystem;
        this.rebuildTracks();
        this.setDirty();
    }

    public setDirty() {
        this.isDirty = true;
    }

    public getTrackAtX(x: number): RenderTrack | null {
        return this.flattenedTracks.find((track) => x >= track.x && x <= track.x + track.width) ?? null;
    }

    public getDropTargetAtX(x: number): CurveDropTarget | null {
        if (!this.canvasDocument || this.flattenedTracks.length === 0) {
            return null;
        }

        const tracks = this.flattenedTracks;
        const insideTrack = tracks.find((track) => x >= track.x && x <= track.x + track.width);
        if (insideTrack) {
            const panel = this.canvasDocument.panels.find((item) => item.panelId === insideTrack.panelId);
            const panelTrackIndex = panel?.tracks.findIndex((item) => item.trackId === insideTrack.trackId) ?? -1;
            const edgeThreshold = Math.max(8, Math.min(24, insideTrack.width * 0.12));
            const localX = x - insideTrack.x;

            if (panel && panelTrackIndex >= 0) {
                if (localX <= edgeThreshold) {
                    return {
                        type: 'insert',
                        panelId: insideTrack.panelId,
                        insertIndex: panelTrackIndex,
                    };
                }

                if (localX >= insideTrack.width - edgeThreshold) {
                    return {
                        type: 'insert',
                        panelId: insideTrack.panelId,
                        insertIndex: panelTrackIndex + 1,
                    };
                }
            }

            return {
                type: 'track',
                panelId: insideTrack.panelId,
                trackId: insideTrack.trackId,
            };
        }

        const firstTrack = tracks[0];
        const lastTrack = tracks[tracks.length - 1];

        if (x < firstTrack.x) {
            return {
                type: 'insert',
                panelId: firstTrack.panelId,
                insertIndex: 0,
            };
        }

        if (x > lastTrack.x + lastTrack.width) {
            const panel = this.canvasDocument.panels.find((item) => item.panelId === lastTrack.panelId);
            return {
                type: 'insert',
                panelId: lastTrack.panelId,
                insertIndex: panel?.tracks.length ?? 0,
            };
        }

        for (let index = 0; index < tracks.length - 1; index += 1) {
            const leftTrack = tracks[index];
            const rightTrack = tracks[index + 1];
            const leftEdge = leftTrack.x + leftTrack.width;

            if (x <= leftEdge || x >= rightTrack.x) {
                continue;
            }

            if (leftTrack.panelId === rightTrack.panelId) {
                const panel = this.canvasDocument.panels.find((item) => item.panelId === rightTrack.panelId);
                const insertIndex = panel?.tracks.findIndex((item) => item.trackId === rightTrack.trackId) ?? 0;
                return {
                    type: 'insert',
                    panelId: rightTrack.panelId,
                    insertIndex: Math.max(insertIndex, 0),
                };
            }

            const distanceToLeft = x - leftEdge;
            const distanceToRight = rightTrack.x - x;
            if (distanceToLeft <= distanceToRight) {
                const leftPanel = this.canvasDocument.panels.find((item) => item.panelId === leftTrack.panelId);
                return {
                    type: 'insert',
                    panelId: leftTrack.panelId,
                    insertIndex: leftPanel?.tracks.length ?? 0,
                };
            }

            return {
                type: 'insert',
                panelId: rightTrack.panelId,
                insertIndex: 0,
            };
        }

        const nearestTrack = tracks.reduce((closest, track) => {
            const closestDistance = Math.abs(x - (closest.x + closest.width / 2));
            const nextDistance = Math.abs(x - (track.x + track.width / 2));
            return nextDistance < closestDistance ? track : closest;
        }, tracks[0]);

        return {
            type: 'track',
            panelId: nearestTrack.panelId,
            trackId: nearestTrack.trackId,
        };
    }

    public destroy() {
        this.resizeObserver?.disconnect();
        this.app.destroy(true, { children: true });
    }

    public getView(): HTMLCanvasElement {
        return this.app.view as HTMLCanvasElement;
    }

    public setRenderingEnabled(enabled: boolean) {
        this.renderingEnabled = enabled;
        if (enabled) {
            const nextWidth = this.container.clientWidth;
            const nextHeight = this.container.clientHeight;
            if (nextWidth > 0 && nextHeight > 0) {
                this.app.renderer.resize(nextWidth, nextHeight);
            }
            this.setDirty();
        } else {
            this.crosshair.clear();
            this.cursorDepth = null;
            this.options.onCursorDepthChange?.(null);
            this.options.onCursorPositionChange?.(null);
        }
    }

    public setCrosshairEnabled(enabled: boolean) {
        this.crosshairEnabled = enabled;
        if (!enabled) {
            this.crosshair.clear();
            this.cursorDepth = null;
            this.options.onCursorDepthChange?.(null);
            this.options.onCursorPositionChange?.(null);
        } else {
            this.setDirty();
        }
    }

    public setSelectedDepths(depths: string[], colorHex?: string) {
        this.selectedDepths = depths;
        if (colorHex) {
            this.selectionColor = parseInt(colorHex.replace('#', ''), 16);
        }
        this.setDirty();
    }

    public setTheme(theme: any) {
        this.theme = theme;
        if (theme && theme.background && typeof theme.background === 'string') {
            try {
                const backgroundColor = parseInt(theme.background.replace('#', '0x'), 16);
                if (this.app?.renderer?.background) {
                    this.app.renderer.background.color = backgroundColor;
                }
            } catch (err) {
                console.error("Failed to parse background color", err);
            }
        }
        this.setDirty();
    }

    public getActiveTheme() {
        return this.theme;
    }

    public setFormationTops(tops: FormationTop[]) {
        this.formationTops = tops;
        this.setDirty();
    }

    private setupTicker() {
        this.app.ticker.add(() => {
            if (!this.renderingEnabled) {
                return;
            }
            if (this.isDirty) {
                this.render();
                this.isDirty = false;
            }
        });
    }

    private setupResizeObserver() {
        this.resizeObserver = new ResizeObserver(() => {
            if (!this.renderingEnabled) {
                return;
            }
            this.app.renderer.resize(this.container.clientWidth, this.container.clientHeight);
            this.setDirty();
        });
        this.resizeObserver.observe(this.container);
    }

    private setupInteraction() {
        const view = this.app.view as HTMLCanvasElement;

        view.addEventListener('wheel', (event) => this.onWheel(event), { passive: false });
        view.addEventListener('mousemove', (event) => this.onMouseMove(event));
        view.addEventListener('mouseleave', () => {
            this.crosshair.clear();
            this.cursorDepth = null;
            this.options.onCursorDepthChange?.(null);
            this.options.onCursorPositionChange?.(null);
            this.setDirty();
        });
        view.addEventListener('pointerdown', (event) => this.onPointerDown(event));
    }

    private getPrimaryViewport(): { panelId: string; viewport: ViewportState } | null {
        if (!this.canvasDocument || this.canvasDocument.panels.length === 0) {
            return null;
        }

        const primaryPanel = this.canvasDocument.panels[0];
        const depthSpan = Math.max(primaryPanel.viewport.depthTo - primaryPanel.viewport.depthFrom, 1);
        const pixelsPerUnit = Math.max((this.app.screen.height - HEADER_HEIGHT) / depthSpan, Number.MIN_VALUE);

        return {
            panelId: primaryPanel.panelId,
            viewport: {
                depthFrom: primaryPanel.viewport.depthFrom,
                depthTo: primaryPanel.viewport.depthTo,
                pixelsPerUnit,
            },
        };
    }

    private onWheel(event: WheelEvent) {
        const primaryViewport = this.getPrimaryViewport();
        if (!primaryViewport) {
            return;
        }

        event.preventDefault();
        const { panelId, viewport } = primaryViewport;
        const rect = (this.app.view as HTMLCanvasElement).getBoundingClientRect();
        const cursorY = event.clientY - rect.top;
        const visibleHeight = this.app.screen.height - HEADER_HEIGHT;
        const currentSpan = viewport.depthTo - viewport.depthFrom;

        let nextDepthFrom = viewport.depthFrom;
        let nextDepthTo = viewport.depthTo;

        if (event.metaKey || event.ctrlKey) {
            const zoomFactor = event.deltaY > 0 ? 1.1 : 0.9;
            const anchorRatio = Math.max(0, Math.min(1, (cursorY - HEADER_HEIGHT) / Math.max(visibleHeight, 1)));
            const anchorDepth = viewport.depthFrom + currentSpan * anchorRatio;
            const nextSpan = Math.max(currentSpan * zoomFactor, 1);
            nextDepthFrom = anchorDepth - nextSpan * anchorRatio;
            nextDepthTo = nextDepthFrom + nextSpan;
        } else {
            const deltaDepth = event.deltaY / viewport.pixelsPerUnit;
            nextDepthFrom += deltaDepth;
            nextDepthTo += deltaDepth;
        }

        this.options.onViewportChange?.(panelId, {
            depthFrom: nextDepthFrom,
            depthTo: nextDepthTo,
        });
    }

    private onMouseMove(event: MouseEvent) {
        if (!this.crosshairEnabled) {
            return;
        }
        const primaryViewport = this.getPrimaryViewport();
        if (!primaryViewport) {
            return;
        }

        const rect = (this.app.view as HTMLCanvasElement).getBoundingClientRect();
        const mouseY = event.clientY - rect.top;

        if (mouseY < HEADER_HEIGHT) {
            this.crosshair.clear();
            this.options.onCursorDepthChange?.(null);
            this.options.onCursorPositionChange?.(null);
            return;
        }

        const depth = primaryViewport.viewport.depthFrom
            + (mouseY - HEADER_HEIGHT) / primaryViewport.viewport.pixelsPerUnit;

        this.crosshair.clear();
        this.crosshair.lineStyle(1, 0x3B82F6, 0.5);
        this.crosshair.moveTo(0, mouseY);
        this.crosshair.lineTo(this.app.screen.width, mouseY);
        this.cursorDepth = depth;
        this.options.onCursorDepthChange?.(depth);
        this.options.onCursorPositionChange?.({
            x: event.clientX - rect.left,
            y: mouseY,
        });
        this.setDirty();
    }

    private onPointerDown(event: PointerEvent) {
        const rect = (this.app.view as HTMLCanvasElement).getBoundingClientRect();
        const localX = event.clientX - rect.left;
        const localY = event.clientY - rect.top;

        const track = this.getTrackAtX(localX);
        if (!track) {
            this.options.onTrackSelect?.(null);
            this.options.onCurveSelect?.(null, null, false);
            return;
        }

        const curveTrack = this.curveTracks.get(track.trackId);
        if (!curveTrack) {
            return;
        }

        const hit = curveTrack.hitTest(localX - track.x, localY);
        if (hit.curveInstanceId) {
            this.options.onCurveSelect?.(hit.curveInstanceId, 'curve', event.metaKey || event.ctrlKey);
        } else {
            this.options.onTrackSelect?.(hit.trackId);
            this.options.onCurveSelect?.(null);
        }
    }

    private rebuildTracks() {
        const usedTrackIds = new Set<string>();
        this.flattenedTracks = [];

        if (!this.canvasDocument) {
            return;
        }

        let currentX = DEPTH_TRACK_WIDTH;
        this.canvasDocument.panels.forEach((panel) => {
            panel.tracks.forEach((track) => {
                const renderTrack: FlattenedTrack = {
                    ...track,
                    panelId: panel.panelId,
                    x: currentX,
                };
                this.flattenedTracks.push(renderTrack);
                usedTrackIds.add(track.trackId);
                currentX += track.width;

                if (!this.curveTracks.has(track.trackId)) {
                    const curveTrack = new CurveTrack();
                    this.curveTracks.set(track.trackId, curveTrack);
                    this.app.stage.addChild(curveTrack.container);
                }
            });
        });

        this.curveTracks.forEach((track, trackId) => {
            if (!usedTrackIds.has(trackId)) {
                this.app.stage.removeChild(track.container);
                this.curveTracks.delete(trackId);
            }
        });
    }

    private render() {
        const primaryViewport = this.getPrimaryViewport();
        if (!primaryViewport) {
            this.depthTrack.render(
                { depthFrom: 0, depthTo: 1000, pixelsPerUnit: Math.max((this.app.screen.height - HEADER_HEIGHT) / 1000, 0.1) },
                this.app.screen.height,
            );
            return;
        }

        this.depthTrack.render(
            primaryViewport.viewport,
            this.app.screen.height,
            this.fullDepthRange?.depthFrom,
            this.fullDepthRange?.depthTo,
        );

        this.selectionGraphics.clear();

        this.flattenedTracks.forEach((track) => {
            const curveTrack = this.curveTracks.get(track.trackId);
            if (!curveTrack || !this.canvasDocument) {
                return;
            }

            const panel = this.canvasDocument.panels.find((item) => item.panelId === track.panelId);
            if (!panel) {
                return;
            }

            const depthSpan = Math.max(panel.viewport.depthTo - panel.viewport.depthFrom, 1);
            const viewport: ViewportState = {
                depthFrom: panel.viewport.depthFrom,
                depthTo: panel.viewport.depthTo,
                pixelsPerUnit: Math.max((this.app.screen.height - HEADER_HEIGHT) / depthSpan, Number.MIN_VALUE),
            };

            curveTrack.render(
                viewport,
                track,
                this.curveDataMap,
                this.app.screen.height,
                this.cursorDepth,
                track.trackId === this.selectedTrackId,
            );

            // Draw selection bands for this track
            this.selectionGraphics.beginFill(this.selectionColor, 0.15);
            this.selectedDepths.forEach((depthStr) => {
                const parts = depthStr.split('|');
                const depthValue = parts.length > 1 ? parseFloat(parts[1]) : parseFloat(parts[0]);
                if (!isNaN(depthValue) && depthValue >= viewport.depthFrom && depthValue <= viewport.depthTo) {
                    const y = HEADER_HEIGHT + (depthValue - viewport.depthFrom) * viewport.pixelsPerUnit;
                    const bandHeight = Math.max(1 * viewport.pixelsPerUnit, 2); // default 1m band
                    this.selectionGraphics.drawRect(track.x, y - bandHeight / 2, track.width, bandHeight);
                }
            });
            this.selectionGraphics.endFill();
        });

        // Render formation tops as horizontal lines
        this.renderFormationTops(primaryViewport);
    }

    private renderFormationTops(primaryViewport: { viewport: ViewportState } | null) {
        this.formationTopsGraphics.clear();
        this.formationLabelsContainer.removeChildren();

        if (!primaryViewport || this.formationTops.length === 0) {
            return;
        }

        const viewport = primaryViewport.viewport;
        const { depthFrom, depthTo, pixelsPerUnit } = viewport;

        // Calculate the total width of all tracks (from first to last track)
        let totalWidth = DEPTH_TRACK_WIDTH;
        if (this.flattenedTracks.length > 0) {
            const lastTrack = this.flattenedTracks[this.flattenedTracks.length - 1];
            totalWidth = lastTrack.x + lastTrack.width;
        }

        // Colors for different confidence levels
        const confidenceColors: Record<string, number> = {
            high: 0x22C55E,   // green
            medium: 0xF59E0B,  // amber
            low: 0xEF4444,     // red
        };

        // Text style for formation labels
        const labelStyle = new PIXI.TextStyle({
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: 10,
            fill: '#FFFFFF',
            fontWeight: '500',
        });

        // Draw horizontal lines for each formation top
        for (const top of this.formationTops) {
            const depth = top.top_depth_md;
            if (depth >= depthFrom && depth <= depthTo) {
                const y = HEADER_HEIGHT + (depth - depthFrom) * pixelsPerUnit;
                const color = confidenceColors[top.confidence] || 0xF59E0B;

                // Draw the horizontal line
                this.formationTopsGraphics.lineStyle(1, color, 0.8);
                this.formationTopsGraphics.moveTo(DEPTH_TRACK_WIDTH, y);
                this.formationTopsGraphics.lineTo(totalWidth, y);

                // Create text label for formation name
                const labelText = new PIXI.Text(top.formation_name, labelStyle);
                labelText.x = DEPTH_TRACK_WIDTH + 8;
                labelText.y = y - 6;
                this.formationLabelsContainer.addChild(labelText);

                // Draw depth value next to the formation name
                const depthText = new PIXI.Text(`${depth.toFixed(1)}m`, {
                    ...labelStyle,
                    fontSize: 9,
                    fill: '#94A3B8',
                });
                depthText.x = DEPTH_TRACK_WIDTH + 8 + labelText.width + 8;
                depthText.y = y - 5;
                this.formationLabelsContainer.addChild(depthText);
            }
        }
    }
}
