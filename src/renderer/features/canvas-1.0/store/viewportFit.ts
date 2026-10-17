import { fetchWellDepthRange } from '../api';
import type { Canvas1Viewport, CanvasDocument, CurveData } from '../types';

/** Union of the actual depth ranges of the given curve data entries. */
export function rangeFromCurveData(entries: Iterable<CurveData>): Canvas1Viewport | null {
  let from = Number.POSITIVE_INFINITY;
  let to = Number.NEGATIVE_INFINITY;
  for (const data of entries) {
    if (Number.isFinite(data.depthFrom) && Number.isFinite(data.depthTo) && data.depthFrom <= data.depthTo) {
      from = Math.min(from, data.depthFrom);
      to = Math.max(to, data.depthTo);
      continue;
    }
    for (const depth of data.depth) {
      if (!Number.isFinite(depth)) continue;
      from = Math.min(from, depth);
      to = Math.max(to, depth);
    }
  }
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return null;
  if (from === to) return { depthFrom: from - 1, depthTo: to + 1 };
  return { depthFrom: from, depthTo: to };
}

/** Union of two viewport ranges; null-safe. */
export function mergeViewportRanges(a: Canvas1Viewport | null, b: Canvas1Viewport | null): Canvas1Viewport | null {
  if (!a) return b;
  if (!b) return a;
  return { depthFrom: Math.min(a.depthFrom, b.depthFrom), depthTo: Math.max(a.depthTo, b.depthTo) };
}

/** True when the viewport already shows the complete range. */
export function viewportCovers(viewport: Canvas1Viewport | null | undefined, range: Canvas1Viewport): boolean {
  if (!viewport) return false;
  return viewport.depthFrom <= range.depthFrom && viewport.depthTo >= range.depthTo;
}

/**
 * Union of /wells/{id}/depth-range for every well on the document. The endpoint
 * spans all active datasets under the well, so shifted datasets that reach
 * beyond the original reference are included.
 */
export async function fetchDocumentWellRange(doc: CanvasDocument): Promise<Canvas1Viewport | null> {
  const wellIds = new Set<string>();
  for (const panel of doc.panels ?? []) {
    for (const track of panel.tracks ?? []) {
      for (const curve of track.curves ?? []) {
        if (curve.wellId) wellIds.add(curve.wellId);
      }
    }
  }
  if (wellIds.size === 0) return null;
  try {
    const ranges = await Promise.all([...wellIds].map((wellId) => fetchWellDepthRange(wellId)));
    let from = Number.POSITIVE_INFINITY;
    let to = Number.NEGATIVE_INFINITY;
    for (const range of ranges) {
      if (Number.isFinite(range.depth_from)) from = Math.min(from, range.depth_from);
      if (Number.isFinite(range.depth_to)) to = Math.max(to, range.depth_to);
    }
    if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to) return null;
    return { depthFrom: from, depthTo: to };
  } catch {
    return null;
  }
}

/**
 * Viewport that renders the full depth range of the shallowest-to-deepest
 * dataset under the document's wells, or null when the current viewport
 * already covers it (Fit must not be necessary).
 */
export async function resolveFitViewport(
  doc: CanvasDocument,
  entries: Iterable<CurveData>,
  current: Canvas1Viewport | null,
): Promise<Canvas1Viewport | null> {
  const range = mergeViewportRanges(rangeFromCurveData(entries), await fetchDocumentWellRange(doc));
  if (!range || viewportCovers(current, range)) return null;
  return range;
}
