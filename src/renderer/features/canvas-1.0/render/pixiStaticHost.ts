/**
 * Pixi host — Canvas_1.0 renderer with classic-canvas visual parity.
 *
 * Layout (left → right, one block per distinct wellId in first-appearance
 * order, exactly like the classic engine's rebuildTracks):
 *   [DepthTrack 80px][Track …][Track …] ←separatorGap→ [DepthTrack 80px][Track …]
 *
 * Every visual constant is lifted from the classic tree so the same canvas
 * opens identically in both engines (checklist R-1…R-9).
 */
import * as PIXI from 'pixi.js';

import type {
  CanvasHit,
  CanvasHost,
  CanvasHostCapabilities,
  CursorDepthCallback,
  FormationTopView,
  ZoneSlotView,
} from '../host';
import type {
  Canvas1Selection,
  Canvas1Viewport,
  CanvasDocument,
  CurveData,
} from '../types';
import { distanceToSegment } from './fillSegments';
import {
  BACKGROUND,
  CURVE_HIT_DISTANCE,
  HEADER_HEIGHT,
  SELECTION_COLOR_FALLBACK,
  SHADING_ROW_HEIGHT,
  headerTemplate,
  type CurvePoints,
  type PanelLayout,
  type RenderContext,
} from './pixiHostContext';
import { drawDepthTracks } from './pixiDepthTrack';
import { layoutPanelWells } from './pixiWellLayout';
import {
  drawCurveTrack,
  drawZoneTrack,
} from './pixiTracks';
import {
  drawCrosshair,
  drawTops,
  drawWellSeparators,
} from './pixiOverlays';

const CAPABILITIES: CanvasHostCapabilities = {
  staticRender: true,
  navigation: true,
  curveInteraction: true,
  trackOps: true,
  zoneTracks: true,
};

export class PixiStaticHost implements CanvasHost {
  readonly capabilities = CAPABILITIES;

  private app: PIXI.Application | null = null;
  private container: HTMLElement | null = null;
  private root = new PIXI.Container();
  private doc: CanvasDocument | null = null;
  private data: ReadonlyMap<string, CurveData> = new Map();
  private viewport: Canvas1Viewport = { depthFrom: 0, depthTo: 1000 };
  private selection: Canvas1Selection = { depths: [], wellId: null, source: null };
  /** Track/curve selection mirrored from the store for borders and hit styling. */
  private selectionTrackId: string | null = null;
  private selectionCurveInstanceId: string | null = null;
  private selectionColor = SELECTION_COLOR_FALLBACK;
  private crosshairEnabled = true;
  private hoverDepth: number | null = null;
  private zones: ReadonlyMap<string, ZoneSlotView[]> = new Map();
  private tops: FormationTopView[] = [];
  private unitSystem: 'ft' | 'm' | null = null;
  private zoneCreationActive = false;
  private cursorCallbacks = new Set<CursorDepthCallback>();
  private resizeObserver: ResizeObserver | null = null;
  private onPointerMove: ((e: PointerEvent) => void) | null = null;
  private onPointerLeave: (() => void) | null = null;
  private layouts: PanelLayout[] = [];
  private curvePoints: CurvePoints[] = [];

  mount(container: HTMLElement): void {
    if (this.app) return;
    this.container = container;
    this.app = new PIXI.Application({
      width: container.clientWidth,
      height: container.clientHeight,
      backgroundColor: BACKGROUND,
      antialias: true,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
    });
    const view = this.app.view as HTMLCanvasElement;
    view.style.position = 'absolute';
    view.style.inset = '0';
    view.style.width = '100%';
    view.style.height = '100%';
    view.style.display = 'block';
    container.appendChild(view);
    this.app.stage.addChild(this.root);

    this.onPointerMove = (e: PointerEvent) => {
      this.hoverDepth = this.depthAt(e.clientY);
      for (const cb of this.cursorCallbacks) cb(this.hoverDepth);
      this.render();
    };
    this.onPointerLeave = () => {
      this.hoverDepth = null;
      for (const cb of this.cursorCallbacks) cb(null);
      this.render();
    };
    view.addEventListener('pointermove', this.onPointerMove);
    view.addEventListener('pointerleave', this.onPointerLeave);

    this.resizeObserver = new ResizeObserver(() => this.render());
    this.resizeObserver.observe(container);
    this.render();
  }

  destroy(): void {
    if (this.app && this.container) {
      const view = this.app.view as HTMLCanvasElement;
      if (this.onPointerMove) view.removeEventListener('pointermove', this.onPointerMove);
      if (this.onPointerLeave) view.removeEventListener('pointerleave', this.onPointerLeave);
      this.onPointerMove = null;
      this.onPointerLeave = null;
      if (view.parentElement === this.container) this.container.removeChild(view);
      this.app.destroy(true, { children: true, texture: true, baseTexture: true });
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.cursorCallbacks.clear();
    this.layouts = [];
    this.curvePoints = [];
    this.app = null;
    this.container = null;
  }

  setDocument(doc: CanvasDocument | null, data: ReadonlyMap<string, CurveData>): void {
    this.doc = doc;
    this.data = data;
    this.render();
  }

  setViewport(viewport: Canvas1Viewport): void {
    this.viewport = viewport;
    this.render();
  }

  setSelection(selection: Canvas1Selection, color: string): void {
    this.selection = selection;
    this.selectionColor = color;
    this.render();
  }

  /** Mirror the store's track/curve selection for header borders + line width. */
  setUiSelection(trackId: string | null, curveInstanceId: string | null): void {
    this.selectionTrackId = trackId;
    this.selectionCurveInstanceId = curveInstanceId;
    this.render();
  }

  setCrosshairEnabled(enabled: boolean): void {
    this.crosshairEnabled = enabled;
    this.render();
  }

  setZones(slotsByTrackId: ReadonlyMap<string, ZoneSlotView[]>): void {
    this.zones = slotsByTrackId;
    this.render();
  }

  setFormationTops(tops: FormationTopView[]): void {
    this.tops = tops;
    this.render();
  }

  setUnitSystem(unit: 'ft' | 'm' | null): void {
    this.unitSystem = unit;
    this.render();
  }

  setZoneCreationActive(active: boolean): void {
    this.zoneCreationActive = active;
    this.render();
  }

  onCursorDepth(callback: CursorDepthCallback): () => void {
    this.cursorCallbacks.add(callback);
    return () => {
      this.cursorCallbacks.delete(callback);
    };
  }

  depthAt(clientY: number): number | null {
    const view = this.app?.view as HTMLCanvasElement | undefined;
    if (!view) return null;
    const rect = view.getBoundingClientRect();
    const y = clientY - rect.top;
    for (const layout of this.layouts) {
      if (y >= layout.top + HEADER_HEIGHT && y <= layout.top + HEADER_HEIGHT + layout.plotHeight) {
        const span = layout.depthTo - layout.depthFrom;
        if (span <= 0) return null;
        return layout.depthFrom + ((y - layout.top - HEADER_HEIGHT) / layout.plotHeight) * span;
      }
    }
    return null;
  }

  hitTest(clientX: number, clientY: number): CanvasHit | null {
    const view = this.app?.view as HTMLCanvasElement | undefined;
    if (!view) return null;
    const rect = view.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    for (const layout of this.layouts) {
      if (y < layout.top || y > layout.top + HEADER_HEIGHT + layout.plotHeight) continue;
      const localY = y - layout.top;
      const depth =
        localY >= HEADER_HEIGHT
          ? layout.depthFrom + ((localY - HEADER_HEIGHT) / layout.plotHeight) * (layout.depthTo - layout.depthFrom)
          : null;
      let trackId: string | null = null;
      let instanceId: string | null = null;
      let subItem: CanvasHit['subItem'] = null;

      // In-plot: nearest polyline across every track wins (legacy hit rule).
      if (localY > HEADER_HEIGHT) {
        let best = CURVE_HIT_DISTANCE;
        for (const cp of this.curvePoints) {
          if (cp.panelIndex !== layout.panelIndex) continue;
          for (let i = 1; i < cp.points.length; i += 1) {
            const a = cp.points[i - 1];
            const b = cp.points[i];
            if (!a || !b) continue;
            const d = distanceToSegment({ x, y: localY }, a, b);
            if (d < best) {
              best = d;
              trackId = cp.trackId;
              instanceId = cp.instanceId;
              subItem = 'curve';
            }
          }
        }
        if (!trackId) {
          // Fall back to the track under the cursor so empty areas still select.
          for (const t of layout.tracks) {
            if (t.isDepthTrack) continue;
            if (x >= t.x && x <= t.x + t.width) {
              trackId = t.trackId;
              break;
            }
          }
        }
      } else {
        // Header area: shading strips sit between rowStart and rowStart+N*21.
        for (const t of layout.tracks) {
          if (t.isDepthTrack) continue;
          if (x < t.x || x > t.x + t.width) continue;
          trackId = t.trackId;
          const doc = this.doc;
          const track = doc?.panels?.[layout.panelIndex]?.tracks?.find((tt) => tt.trackId === t.trackId);
          if (!track) break;
          const template = headerTemplate(track.headerTemplate);
          const curves = track.curves ?? [];
          const activeShadings = curves
            .filter((c) => c.fill && c.fill.mode !== 'none')
            .sort((a, b) => (a.fill?.order ?? Number.MAX_SAFE_INTEGER) - (b.fill?.order ?? Number.MAX_SAFE_INTEGER));
          if (localY >= template.rowStart && localY < template.rowStart + activeShadings.length * SHADING_ROW_HEIGHT) {
            const idx = Math.floor((localY - template.rowStart) / SHADING_ROW_HEIGHT);
            instanceId = activeShadings[idx]?.instanceId ?? null;
            subItem = instanceId ? 'shading' : null;
          } else if (localY >= template.rowStart + activeShadings.length * SHADING_ROW_HEIGHT) {
            const headerCurves = curves;
            const idx = Math.floor((localY - (template.rowStart + activeShadings.length * SHADING_ROW_HEIGHT)) / template.rowHeight);
            instanceId = headerCurves[idx]?.instanceId ?? null;
            subItem = instanceId ? 'curve' : null;
          }
          break;
        }
      }
      if (!trackId && depth === null && localY > HEADER_HEIGHT) return null;
      return { panelIndex: layout.panelIndex, panelTop: layout.top, trackId, instanceId, depth, subItem };
    }
    return null;
  }

  // -- render ---------------------------------------------------------------

  private render(): void {
    const app = this.app;
    const container = this.container;
    if (!app || !container) return;
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width <= 0 || height <= 0) return;
    app.renderer.resize(width, height);
    this.root.removeChildren();
    this.layouts = [];
    this.curvePoints = [];

    const panels = this.doc?.panels ?? [];
    if (panels.length === 0) return;
    const panelHeight = Math.max(200, height / panels.length);
    panels.forEach((panel, panelIndex) => {
      const top = panelIndex * panelHeight;
      const viewport = panel.linkedToMaster ? this.viewport : (panel.viewport ?? this.viewport);
      const plotHeight = Math.max(0, Math.min(panelHeight, height - top) - HEADER_HEIGHT);
      if (plotHeight <= 0) return;
      const span = Math.max(1, viewport.depthTo - viewport.depthFrom);
      const pixelsPerUnit = plotHeight / span;
      const layout: PanelLayout = {
        panelIndex,
        top,
        height: HEADER_HEIGHT + plotHeight,
        plotHeight,
        depthFrom: viewport.depthFrom,
        depthTo: viewport.depthTo,
        pixelsPerUnit,
        tracks: [],
        wells: [],
      };
      this.layouts.push(layout);
      layoutPanelWells(this.doc, layout, panel.tracks ?? []);
      const ctx: RenderContext = {
        root: this.root,
        doc: this.doc,
        data: this.data,
        selection: this.selection,
        selectionTrackId: this.selectionTrackId,
        selectionCurveInstanceId: this.selectionCurveInstanceId,
        selectionColor: this.selectionColor,
        crosshairEnabled: this.crosshairEnabled,
        hoverDepth: this.hoverDepth,
        zones: this.zones,
        tops: this.tops,
        unitSystem: this.unitSystem,
        zoneCreationActive: this.zoneCreationActive,
        containerWidth: width,
      };
      drawDepthTracks(ctx, layout, height);
      for (const track of panel.tracks ?? []) {
        const tl = layout.tracks.find((t) => t.trackId === track.trackId);
        if (!tl || tl.isDepthTrack) continue;
        if (track.trackType === 'zones') drawZoneTrack(ctx, layout, tl, track);
        else drawCurveTrack(ctx, layout, tl, track, this.curvePoints);
      }
      drawTops(ctx, layout);
      drawCrosshair(ctx, layout);
      drawWellSeparators(ctx, layout, height);
    });
  }

}
