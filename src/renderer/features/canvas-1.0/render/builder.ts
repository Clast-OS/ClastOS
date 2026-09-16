/**
 * Canvas builders owned by Canvas_1.0: auto-layout and template canvases
 * from backend catalog data. Curves resolve through the matcher, styling
 * through presets with backend display-defaults preferred.
 */
import type { CatalogCurveResponse } from '../api';
import { getCurvePreset, getRecommendedPresetId } from '../render/presets';
import { matchCurveSelector, type LayoutTemplateDefinition } from '../render/templates';
import type { CanvasDocument, CurveOnTrack, Panel, Track } from '../types';

function newId(): string {
  return crypto.randomUUID();
}

export function catalogToCurve(
  meta: CatalogCurveResponse,
  wellId: string,
  wellName: string,
): Omit<CurveOnTrack, 'instanceId'> {
  const recommended = getRecommendedPresetId(meta.curve_name);
  const preset = recommended ? getCurvePreset(recommended) : null;
  const defaults = meta.display_defaults ?? {};
  return {
    curveId: meta.curve_id,
    curveName: meta.curve_name,
    wellId,
    wellName,
    color: defaults.color_hex ?? preset?.updates.color ?? '#6B7280',
    lineWidth: 2,
    opacity: 1,
    scaleMin: defaults.scale_min ?? preset?.updates.scaleMin ?? 0,
    scaleMax: defaults.scale_max ?? preset?.updates.scaleMax ?? 1,
    scaleType: defaults.scale_type ?? preset?.updates.scaleType ?? 'linear',
    scaleReversed: defaults.scale_reversed ?? preset?.updates.scaleReversed ?? false,
    visible: true,
    unit: meta.unit,
  };
}

function makeTrack(label: string, curves: Array<Omit<CurveOnTrack, 'instanceId'>>, compact: boolean): Track {
  return {
    trackId: newId(),
    label,
    width: 180,
    curves: curves.map((c) => ({ ...c, instanceId: newId() })),
    trackType: 'curve',
    headerTemplate: compact ? 'compact' : 'classic',
  };
}

function makePanel(name: string, tracks: Track[], depthFrom: number, depthTo: number): Panel {
  return {
    panelId: newId(),
    name,
    depthTrack: { width: 80 },
    tracks,
    viewport: { depthFrom, depthTo },
    linkedToMaster: true,
  };
}

export function buildAutoLayoutCanvas(
  name: string,
  layout: { panels: Array<{ panel_name: string; tracks: CatalogCurveResponse[] }> },
  depthFrom: number,
  depthTo: number,
  wellId: string,
  wellName: string,
): CanvasDocument {
  const now = new Date().toISOString();
  const panels = layout.panels.map((p) => {
    const seen = new Set<string>();
    const curves: Array<Omit<CurveOnTrack, 'instanceId'>> = [];
    for (const m of p.tracks ?? []) {
      if (seen.has(m.curve_id)) continue;
      seen.add(m.curve_id);
      curves.push(catalogToCurve(m, wellId, wellName));
    }
    return makePanel(p.panel_name, curves.length > 0 ? [makeTrack(p.panel_name, curves, curves.length > 2)] : [], depthFrom, depthTo);
  });
  return {
    canvasId: newId(),
    name,
    panels,
    masterViewport: { depthFrom, depthTo },
    createdAt: now,
    updatedAt: now,
  };
}

export function buildTemplateCanvas(
  template: LayoutTemplateDefinition,
  wellId: string,
  wellName: string,
  catalog: CatalogCurveResponse[],
  depthFrom: number,
  depthTo: number,
): CanvasDocument {
  const now = new Date().toISOString();
  const used = new Set<string>();
  const panels = template.panels
    .map((pt) => {
      const tracks = pt.tracks
        .map((tt) => {
          const curves = tt.selectors
            .map((sel) => matchCurveSelector(sel, catalog, used))
            .filter((m): m is CatalogCurveResponse => m !== null)
            .filter((m) => !used.has(m.curve_id));
          curves.forEach((m) => used.add(m.curve_id));
          if (curves.length === 0) return null;
          return makeTrack(
            tt.label,
            curves.map((m) => catalogToCurve(m, wellId, wellName)),
            (tt.headerTemplate ?? (curves.length > 2 ? 'compact' : 'classic')) === 'compact',
          );
        })
        .filter((t): t is Track => t !== null);
      return makePanel(pt.name, tracks, depthFrom, depthTo);
    })
    .filter((p) => p.tracks.length > 0);
  return {
    canvasId: newId(),
    name: `${wellName} - ${template.label}`,
    panels: panels.length > 0 ? panels : [makePanel('Panel 1', [], depthFrom, depthTo)],
    masterViewport: { depthFrom, depthTo },
    createdAt: now,
    updatedAt: now,
  };
}
