import { fetchCurveData, fetchWellCurves, type CurveDataResponse } from '../api';
import type { CanvasDocument, CurveData } from '../types';

function toCurveData(res: CurveDataResponse): CurveData {
  return {
    curveId: res.curve_id,
    curveName: res.curve_name,
    unit: res.unit,
    depthFrom: res.depth_from,
    depthTo: res.depth_to,
    depth: res.depth,
    value: res.value,
    qualityFlags: res.quality_flags,
    minValue: res.min_value,
    maxValue: res.max_value,
    nullCount: res.null_count,
    pointCount: res.point_count,
  };
}

export async function loadDocumentCurveData(doc: CanvasDocument): Promise<{
  curveData: Map<string, CurveData>;
  missingCurveIds: string[];
}> {
  const curveIds = new Set<string>();
  const wellIds = new Set<string>();
  for (const panel of doc.panels ?? []) {
    for (const track of panel.tracks ?? []) {
      for (const curve of track.curves ?? []) {
        if (curve.curveId) curveIds.add(curve.curveId);
        if (curve.wellId) wellIds.add(curve.wellId);
      }
    }
  }
  if (curveIds.size === 0) return { curveData: new Map(), missingCurveIds: [] };
  const catalogs = await Promise.allSettled([...wellIds].map((id) => fetchWellCurves(id)));
  const known = new Set<string>();
  for (const result of catalogs) {
    if (result.status !== 'fulfilled') continue;
    for (const curve of result.value) known.add(curve.curve_id);
  }
  const ids = [...curveIds].filter((id) => known.has(id));
  const missingCurveIds = [...curveIds].filter((id) => !known.has(id));
  const settled = await Promise.allSettled(
    ids.map(async (id) => [id, toCurveData(await fetchCurveData(id))] as const),
  );
  const curveData = new Map<string, CurveData>();
  settled.forEach((result, index) => {
    const id = ids[index];
    if (!id) return;
    if (result.status === 'fulfilled') curveData.set(id, result.value[1]);
    else missingCurveIds.push(id);
  });
  return { curveData, missingCurveIds };
}
