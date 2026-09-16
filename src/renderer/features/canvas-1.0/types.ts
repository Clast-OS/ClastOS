/**
 * Canvas_1.0 shared model.
 *
 * The persisted document shape is owned by the backend (`canvas_documents`)
 * and shared with the old canvas on purpose (D-05): both versions open the
 * same canvases. Only the view-local types (viewport, selection) are new.
 */
import type {
  CanvasDocument,
  CurveData,
  CurveOnTrack,
  Panel,
  Track,
} from '../canvas-engine/models';

export type { CanvasDocument, CurveData, CurveOnTrack, Panel, Track };

export interface Canvas1Viewport {
  depthFrom: number;
  depthTo: number;
}

export type Canvas1SelectionSource = 'canvas' | 'crossplot' | 'agent' | null;

export interface Canvas1Selection {
  /** "wellId|depth" identifiers, same encoding as the shared app selection. */
  depths: string[];
  wellId: string | null;
  source: Canvas1SelectionSource;
}

/** Plot config persisted per workspace pane. */
export interface Canvas1Config {
  canvasId: string | null;
}

export const DEFAULT_CANVAS1_CONFIG: Canvas1Config = { canvasId: null };

export function parseCanvas1Config(raw: unknown): Canvas1Config {
  if (typeof raw !== 'object' || raw === null) return { ...DEFAULT_CANVAS1_CONFIG };
  const canvasId = (raw as { canvasId?: unknown }).canvasId;
  return { canvasId: typeof canvasId === 'string' ? canvasId : null };
}
