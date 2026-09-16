/**
 * CanvasHost — the seam between Canvas_1.0 state and any renderer.
 *
 * The host owns pixels and hit-testing; it never owns document state and
 * never interprets gestures. The view attaches its own listeners, translates
 * gestures into store updates, and the host re-renders. This keeps every
 * listener pair (add/remove) in the file that created it.
 *
 * Lifecycle contract (enforced by the view, relied on by tests):
 * - mount() exactly once per container; destroy() exactly once on unmount.
 * - destroy() removes every listener it added (window included) and frees
 *   GPU resources. No fire-and-forget.
 * - Setters are idempotent and safe to call before mount completes; the
 *   host renders the latest state it has.
 */
import type { Canvas1Selection, Canvas1Viewport, CurveData } from './types';
import type { CanvasDocument } from './types';

export type CursorDepthCallback = (depth: number | null) => void;

export interface CanvasHostCapabilities {
  /** Which checklist families this host implements (grows per slice). */
  staticRender: boolean;
  navigation: boolean;
  curveInteraction: boolean;
  trackOps: boolean;
  zoneTracks: boolean;
}

/** Result of hit-testing a client point against the current layout. */
export interface CanvasHit {
  panelIndex: number;
  /** Y offset of the panel top within the canvas, for overlay alignment. */
  panelTop: number;
  trackId: string | null;
  instanceId: string | null;
  depth: number | null;
  /** Which header zone was hit: a curve row or a shading strip. */
  subItem: 'curve' | 'shading' | null;
}

/** Zone slots per track, for Pixi-rendered zone blocks. */
export interface ZoneSlotView {
  top: number;
  base: number;
  name: string | null;
  color: string | null;
}

/** Formation-top markers drawn across the full canvas width. */
export interface FormationTopView {
  depth: number;
  name: string;
  confidence: 'high' | 'medium' | 'low';
}

export interface CanvasHost {
  readonly capabilities: CanvasHostCapabilities;

  mount(container: HTMLElement): void;
  destroy(): void;

  setDocument(doc: CanvasDocument | null, data: ReadonlyMap<string, CurveData>): void;
  setViewport(viewport: Canvas1Viewport): void;
  setSelection(selection: Canvas1Selection, color: string): void;
  setCrosshairEnabled(enabled: boolean): void;
  setZones(slotsByTrackId: ReadonlyMap<string, ZoneSlotView[]>): void;
  setFormationTops(tops: FormationTopView[]): void;
  /** Project unit system driving depth ladders and the 1:N scale row. */
  setUnitSystem(unit: 'ft' | 'm' | null): void;
  /** Tints the crosshair green while a zones-creation gesture is armed. */
  setZoneCreationActive(active: boolean): void;

  /** Depth under a client Y, or null outside the plot area. */
  depthAt(clientY: number): number | null;
  /** Track/curve under a client point, or null. */
  hitTest(clientX: number, clientY: number): CanvasHit | null;

  /** Subscribe to hover-depth changes. Returns an unsubscribe function. */
  onCursorDepth(callback: CursorDepthCallback): () => void;
}
