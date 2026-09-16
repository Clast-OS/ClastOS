/**
 * Canvas_1.0 backend client. Same endpoints as the old canvas (D-05) —
 * no new API surface. Only reads in slice 1 (writes stay on the old
 * tree until persistence parity).
 */
import { fetchBackendJson } from '../../lib/backendClient';
import type { CanvasDocument } from './types';

export interface CanvasDocumentRecord {
  canvas_id: string;
  project_id: string;
  name: string;
  canvas_json: CanvasDocument;
  created_at: string | null;
  updated_at: string | null;
}

export interface CurveDataResponse {
  curve_id: string;
  curve_name: string;
  unit: string;
  depth_from: number;
  depth_to: number;
  depth: number[];
  value: (number | null)[];
  quality_flags: number[];
  min_value: number | null;
  max_value: number | null;
  null_count: number;
  point_count: number;
}

export const CANVAS1_CURVE_MAX_POINTS = 20000;

export function listCanvases(): Promise<CanvasDocumentRecord[]> {
  return fetchBackendJson<CanvasDocumentRecord[]>('/canvases');
}

export function fetchCurveData(curveId: string, maxPoints = CANVAS1_CURVE_MAX_POINTS): Promise<CurveDataResponse> {
  return fetchBackendJson<CurveDataResponse>(
    `/curve-data/${encodeURIComponent(curveId)}?max_points=${maxPoints}`,
  );
}

/**
 * Persist a canvas document.
 *
 * `create` mode POSTs directly — the canvas was generated client-side and
 * cannot exist server-side yet, so a PUT probe would 404 by construction.
 * `update` mode PUTs and self-heals to POST if the row vanished (e.g. the
 * canvas now belongs to a different project scope).
 */
export function saveCanvasRecord(
  canvasId: string,
  name: string,
  doc: CanvasDocument,
  mode: 'create' | 'update' = 'update',
): Promise<CanvasDocumentRecord> {
  if (mode === 'create') {
    return fetchBackendJson<CanvasDocumentRecord>('/canvases', {
      method: 'POST',
      body: JSON.stringify({ canvas_id: canvasId, name, canvas_json: doc }),
    });
  }
  return fetchBackendJson<CanvasDocumentRecord>(`/canvases/${encodeURIComponent(canvasId)}`, {
    method: 'PUT',
    body: JSON.stringify({ name, canvas_json: doc }),
  }).catch(() =>
    fetchBackendJson<CanvasDocumentRecord>('/canvases', {
      method: 'POST',
      body: JSON.stringify({ canvas_id: canvasId, name, canvas_json: doc }),
    }),
  );
}

export function deleteCanvasRecord(canvasId: string): Promise<{ status: string }> {
  return fetchBackendJson<{ status: string }>(`/canvases/${encodeURIComponent(canvasId)}`, {
    method: 'DELETE',
  });
}

export interface CatalogCurveResponse {
  curve_id: string;
  curve_name: string;
  unit: string;
  quantity_type?: string | null;
  depth_from?: number | null;
  depth_to?: number | null;
  display_defaults?: {
    color_hex?: string | null;
    scale_min?: number | null;
    scale_max?: number | null;
    scale_type?: 'linear' | 'log' | null;
    scale_reversed?: boolean | null;
    track_width?: number | null;
  } | null;
}

export interface DepthRangeResponse {
  well_id: string;
  well_name: string;
  depth_from: number;
  depth_to: number;
}

export interface AutoLayoutResponse {
  well_id: string;
  panels: Array<{
    panel_name: string;
    overlay_group: string;
    tracks: CatalogCurveResponse[];
  }>;
  unassigned: CatalogCurveResponse[];
}

export function fetchWellCurves(wellId: string): Promise<CatalogCurveResponse[]> {
  return fetchBackendJson<CatalogCurveResponse[]>(`/curves?well_id=${encodeURIComponent(wellId)}`);
}

export function fetchWellDepthRange(wellId: string): Promise<DepthRangeResponse> {
  return fetchBackendJson<DepthRangeResponse>(`/wells/${encodeURIComponent(wellId)}/depth-range`);
}

export function fetchWellAutoLayout(wellId: string): Promise<AutoLayoutResponse> {
  return fetchBackendJson<AutoLayoutResponse>(`/wells/${encodeURIComponent(wellId)}/auto-layout`);
}
