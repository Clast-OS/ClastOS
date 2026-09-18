import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { formationTopsApi } from '../../../lib/formationTopsApi';
import { useAppStore } from '../../../shared/stores/appStore';
import { useProjectStore } from '../../../shared/stores/projectStore';
import type { CanvasDocument } from '../types';
import type { FormationTopView, ZoneSlotView } from '../host';
import { PixiStaticHost } from '../render/pixiStaticHost';
import { useCanvas1Store } from '../store/canvas1Store';

/**
 * Owns the Pixi host lifecycle and every store→host sync effect.
 * The mount element is state (not a ref) so the host re-mounts when React
 * swaps the container node between render branches (loading → empty → main).
 */
export function useCanvas1HostSync(document: CanvasDocument | null, zones: { slotsByTrack: ReadonlyMap<string, ZoneSlotView[]>; creation: unknown }) {
  const curveData = useCanvas1Store((s) => s.curveData);
  const viewport = useCanvas1Store((s) => s.viewport);
  const crosshairEnabled = useCanvas1Store((s) => s.crosshairEnabled);
  const selectionTrackId = useCanvas1Store((s) => s.selection.trackId);
  const selectionCurveInstanceId = useCanvas1Store((s) => s.selection.curveInstanceId);
  const unitSystem = useProjectStore((s) => s.activeProject?.unit_system ?? null);
  const selection = useAppStore(
    useShallow((s) => ({
      depths: s.selectedDepths,
      wellId: s.selectedWellId,
      source: s.selectionSource,
    })),
  );
  const selectionColor = useAppStore((s) => s.selectionColor);

  const [mountEl, setMountEl] = useState<HTMLDivElement | null>(null);
  const [host, setHost] = useState<PixiStaticHost | null>(null);
  const [cursorDepth, setCursorDepth] = useState<number | null>(null);

  useEffect(() => {
    if (!mountEl) return;
    const next = new PixiStaticHost();
    next.mount(mountEl);
    next.setUnitSystem(useProjectStore.getState().activeProject?.unit_system ?? null);
    const unsubscribe = next.onCursorDepth(setCursorDepth);
    // A host created after documents/viewport already arrived (fast drop on
    // an empty canvas, branch swap) would render blank until the next store
    // change — push the current state into it immediately.
    const snapshot = useCanvas1Store.getState();
    if (snapshot.viewport) next.setViewport(snapshot.viewport);
    const activeDoc = snapshot.documents.find((d) => d.canvasId === snapshot.activeCanvasId) ?? null;
    if (activeDoc) next.setDocument(activeDoc, snapshot.curveData);
    next.setCrosshairEnabled(snapshot.crosshairEnabled);
    setHost(next);
    return () => {
      unsubscribe();
      next.destroy();
      setHost(null);
    };
  }, [mountEl]);

  const selectionKey = useMemo(() => selection.depths.join(','), [selection.depths]);

  useEffect(() => {
    if (host && document && viewport) {
      host.setDocument(document, curveData);
      host.setViewport(viewport);
      host.setCrosshairEnabled(crosshairEnabled);
      host.setSelection(
        { depths: selection.depths, wellId: selection.wellId, source: selection.source },
        selectionColor,
      );
      host.setZones(zones.slotsByTrack);
    }
  }, [document, curveData, viewport, crosshairEnabled, selectionKey, selection.wellId, selection.source, selectionColor, zones.slotsByTrack, host]);

  useEffect(() => {
    host?.setZoneCreationActive(zones.creation !== null);
  }, [host, zones.creation]);

  const wellId = useMemo(() => {
    for (const panel of document?.panels ?? []) {
      for (const track of panel.tracks ?? []) {
        for (const curve of track.curves ?? []) {
          if (curve.wellId) return curve.wellId;
        }
      }
    }
    return null;
  }, [document]);

  useEffect(() => {
    if (!wellId) return;
    let cancelled = false;
    formationTopsApi
      .getFormationTops(wellId)
      .then((res) => {
        if (cancelled) return;
        const tops: FormationTopView[] = (res.formation_tops ?? []).map((t) => ({
          depth: t.depth,
          name: t.formation_name,
          confidence: 'medium',
        }));
        host?.setFormationTops(tops);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [wellId, host]);

  useEffect(() => {
    host?.setUnitSystem(unitSystem);
  }, [host, unitSystem]);

  useEffect(() => {
    host?.setUiSelection(selectionTrackId, selectionCurveInstanceId);
  }, [host, selectionTrackId, selectionCurveInstanceId]);

  return { mountEl, setMountEl, host, cursorDepth };
}
