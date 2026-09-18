import { useCallback, useState } from 'react';

import { CURVE_DRAG_MIME, DATASET_DRAG_MIME } from '../../../shared/types/drag';
import type { CurveDragPayload, DatasetDragPayload } from '../../../shared/types/drag';
import { fetchZoneDataset } from '../../wellCanvas/zonesApi';
import type { PixiStaticHost } from '../render/pixiStaticHost';
import { fetchWellCurves } from '../api';
import { catalogToCurve } from '../render/builder';
import { useCanvas1Store } from '../store/canvas1Store';
import type { CanvasDocument, CurveOnTrack, Track } from '../types';

type ConfigChange = (config: { canvasId: string | null }) => void;

function activeDocument(state: ReturnType<typeof useCanvas1Store.getState>): CanvasDocument | null {
  return state.documents.find((d) => d.canvasId === state.activeCanvasId) ?? null;
}

function ensureCanvas(onConfigChange: ConfigChange): void {
  const state = useCanvas1Store.getState();
  if (state.activeCanvasId) return;
  state.createCanvas('Canvas 1.0');
  const createdId = useCanvas1Store.getState().activeCanvasId;
  if (createdId) onConfigChange({ canvasId: createdId });
}

function lastCreatedTrack(state: ReturnType<typeof useCanvas1Store.getState>): Track | null {
  return activeDocument(state)?.panels?.flatMap((p) => p.tracks ?? []).slice(-1)[0] ?? null;
}

function addCurveToFreshTrack(state: ReturnType<typeof useCanvas1Store.getState>, curve: Omit<CurveOnTrack, 'instanceId'>): void {
  const created = lastCreatedTrack(state);
  if (created) state.addCurve(created.trackId, curve);
}

function trackById(doc: CanvasDocument, trackId: string): Track | null {
  return doc.panels?.flatMap((p) => p.tracks ?? []).find((t) => t.trackId === trackId) ?? null;
}

function dropCurve(
  payload: CurveDragPayload,
  point: { x: number; y: number },
  host: PixiStaticHost | null,
  onConfigChange: ConfigChange,
): Promise<void> {
  return (async () => {
    const catalog = await fetchWellCurves(payload.wellId);
    const meta = catalog.find((c) => c.curve_id === payload.curveId);
    if (!meta) throw new Error(`${payload.curveName} is not available for this well.`);
    const curve = catalogToCurve(meta, payload.wellId, payload.wellName);
    // Always read through getState(): a snapshot taken before
    // createCanvas runs has activeCanvasId === null, so the curve
    // would land on no canvas (the invisible-first-drop bug).
    ensureCanvas(onConfigChange);
    const state = useCanvas1Store.getState();
    const wasEmpty = !state
      .documents.flatMap((d) => d.panels ?? [])
      .flatMap((p) => p.tracks ?? [])
      .some((t) => (t.curves ?? []).length > 0);
    const doc = activeDocument(state);
    if (!doc) return;
    const hit = host?.hitTest(point.x, point.y);
    const targetTrackId = hit?.trackId ?? doc.panels?.[0]?.tracks?.[0]?.trackId ?? null;
    if (!targetTrackId) {
      addCurveToFreshTrack(state, curve);
    } else {
      const target = trackById(doc, targetTrackId);
      if (target && (target.trackType === 'depth' || target.trackType === 'zones')) {
        addCurveToFreshTrack(state, curve);
      } else {
        state.addCurve(targetTrackId, curve);
      }
    }
    await useCanvas1Store.getState().reloadCurveData();
    // Dropped onto an empty canvas: frame the new curve's own range so
    // the drop is visible instead of stranded off-viewport.
    if (wasEmpty && meta.depth_from != null && meta.depth_to != null && meta.depth_to > meta.depth_from) {
      useCanvas1Store.getState().setViewport({ depthFrom: meta.depth_from, depthTo: meta.depth_to });
    }
  })();
}

function dropZonation(payload: DatasetDragPayload): Promise<void> {
  return (async () => {
    if (payload.datasetType !== 'zonation') throw new Error('Only zonation datasets can be dropped on the canvas.');
    const live = useCanvas1Store.getState();
    if (!live.activeCanvasId) {
      live.createCanvas('Canvas 1.0');
    }
    live.addTrack('zones');
    const created = lastCreatedTrack(useCanvas1Store.getState());
    if (created) {
      const ds = await fetchZoneDataset(payload.datasetId);
      useCanvas1Store.getState().updateTrack(created.trackId, {
        label: ds.name,
        zoneDatasetId: ds.id,
        zoneDatasetName: ds.name,
        zoneWellId: ds.well_id,
        zoneWellName: payload.wellName,
        zoneEnvelopeTopMd: ds.envelope_top_md,
        zoneEnvelopeBaseMd: ds.envelope_base_md,
      });
    }
  })();
}

function hasDragPayload(e: React.DragEvent): boolean {
  return e.dataTransfer.types.includes(CURVE_DRAG_MIME) || e.dataTransfer.types.includes(DATASET_DRAG_MIME);
}

export function useCanvas1Drops(hostRef: React.RefObject<PixiStaticHost | null>, onConfigChange: ConfigChange) {
  const [dragOver, setDragOver] = useState(false);
  const [dropError, setDropError] = useState<string | null>(null);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      void (async () => {
        e.preventDefault();
        setDragOver(false);
        setDropError(null);
        try {
          const curveRaw = e.dataTransfer.getData(CURVE_DRAG_MIME);
          const datasetRaw = e.dataTransfer.getData(DATASET_DRAG_MIME);
          if (curveRaw) {
            await dropCurve(
              JSON.parse(curveRaw) as CurveDragPayload,
              { x: e.clientX, y: e.clientY },
              hostRef.current,
              onConfigChange,
            );
            return;
          }
          if (datasetRaw) {
            await dropZonation(JSON.parse(datasetRaw) as DatasetDragPayload);
            return;
          }
        } catch (err) {
          setDropError(err instanceof Error ? err.message : 'Could not drop here.');
        }
      })();
    },
    [hostRef, onConfigChange],
  );

  const dragHandlers = {
    onDragOver: useCallback((e: React.DragEvent) => {
      if (hasDragPayload(e)) {
        e.preventDefault();
        setDragOver(true);
      }
    }, []),
    onDragLeave: useCallback(() => setDragOver(false), []),
    onDrop: handleDrop,
  };

  return { dragOver, dropError, handleDrop, dragHandlers };
}
