import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { formationTopsApi } from '../../../lib/formationTopsApi';
import { useAppStore } from '../../../shared/stores/appStore';
import { useProjectStore } from '../../../shared/stores/projectStore';
import { CURVE_DRAG_MIME, DATASET_DRAG_MIME } from '../../../shared/types/drag';
import type { CurveDragPayload, DatasetDragPayload } from '../../../shared/types/drag';
import { fetchZoneDataset } from '../../wellCanvas/zonesApi';
import { resolveDefaultWell } from '../wellResolve';
import type { PlotComponentProps } from '../../types';
import type { FormationTopView } from '../host';
import { useCanvas1Gestures, type Canvas1MenuState } from '../hooks/useCanvas1Gestures';
import { useCanvas1Zones } from '../hooks/useCanvas1Zones';
import { PixiStaticHost } from '../render/pixiStaticHost';
import { fetchWellCurves } from '../api';
import { catalogToCurve } from '../render/builder';
import { useCanvas1Active, useCanvas1Status, useCanvas1Store } from '../store/canvas1Store';
import { parseCanvas1Config } from '../types';
import Canvas1ContextMenu from './Canvas1ContextMenu';
import Canvas1JumpDialog from './Canvas1JumpDialog';
import Canvas1Toolbar from './Canvas1Toolbar';

/**
 * Canvas_1.0 view: owns host lifecycle, gestures, drops, zones and tops.
 * The host only renders; every behavior here translates UI events into
 * store updates or backend calls.
 */
export default function Canvas1View({ config, onConfigChange }: PlotComponentProps) {
  const { canvasId, document, name } = useCanvas1Active();
  const { status, error } = useCanvas1Status();
  const loadList = useCanvas1Store((s) => s.loadList);
  const openCanvas = useCanvas1Store((s) => s.openCanvas);
  const documentsLoaded = useCanvas1Store((s) => s.documents.length > 0);
  const curveData = useCanvas1Store((s) => s.curveData);
  const viewport = useCanvas1Store((s) => s.viewport);
  const crosshairEnabled = useCanvas1Store((s) => s.crosshairEnabled);
  const missingCurveIds = useCanvas1Store((s) => s.missingCurveIds);
  const selection = useAppStore(
    useShallow((s) => ({
      depths: s.selectedDepths,
      wellId: s.selectedWellId,
      source: s.selectionSource,
    })),
  );
  const selectionColor = useAppStore((s) => s.selectionColor);
  const selectionTrackId = useCanvas1Store((s) => s.selection.trackId);
  const selectionCurveInstanceId = useCanvas1Store((s) => s.selection.curveInstanceId);
  const unitSystem = useProjectStore((s) => s.activeProject?.unit_system ?? null);

  // State (not a ref) so the Pixi host re-mounts when React swaps the
  // container node between render branches (loading → empty → main).
  const [mountEl, setMountEl] = useState<HTMLDivElement | null>(null);
  const hostRef = useRef<PixiStaticHost | null>(null);
  const [cursorDepth, setCursorDepth] = useState<number | null>(null);
  const [menu, setMenu] = useState<Canvas1MenuState | null>(null);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [dropError, setDropError] = useState<string | null>(null);
  const [dragBoundary, setDragBoundary] = useState<{ trackId: string; topId: string; bottomId: string } | null>(null);

  const zones = useCanvas1Zones(document);

  const wantedCanvasId = parseCanvas1Config(config).canvasId;

  const handleSelectCanvas = useCallback(
    (id: string) => {
      onConfigChange({ canvasId: id });
      void openCanvas(id);
    },
    [onConfigChange, openCanvas],
  );

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (wantedCanvasId && wantedCanvasId !== canvasId && status !== 'loading') {
      void openCanvas(wantedCanvasId);
    }
  }, [wantedCanvasId, canvasId, openCanvas, status]);

  const autoOpenedRef = useRef(false);
  useEffect(() => {
    // No canvas bound and none active: open straight into the obvious well
    // instead of asking. Only fires once per mount while still empty.
    if (wantedCanvasId || canvasId || status === 'loading' || autoOpenedRef.current) return;
    if (!documentsLoaded) return;
    autoOpenedRef.current = true;
    const well = resolveDefaultWell();
    if (well) {
      onConfigChange({ canvasId: null });
      void useCanvas1Store.getState().openOrBuildForWell(well.wellId, well.wellName).then(() => {
        const opened = useCanvas1Store.getState().activeCanvasId;
        if (opened) onConfigChange({ canvasId: opened });
      });
    }
  }, [wantedCanvasId, canvasId, status, documentsLoaded, onConfigChange]);

  useEffect(() => {
    const el = mountEl;
    if (!el) return;
    const host = new PixiStaticHost();
    hostRef.current = host;
    host.mount(el);
    host.setUnitSystem(useProjectStore.getState().activeProject?.unit_system ?? null);
    const unsubscribe = host.onCursorDepth(setCursorDepth);
    // A host created after documents/viewport already arrived (fast drop on
    // an empty canvas, branch swap) would render blank until the next store
    // change — push the current state into it immediately.
    const snapshot = useCanvas1Store.getState();
    if (snapshot.viewport) host.setViewport(snapshot.viewport);
    const activeDoc = snapshot.documents.find((d) => d.canvasId === snapshot.activeCanvasId) ?? null;
    if (activeDoc) host.setDocument(activeDoc, snapshot.curveData);
    host.setCrosshairEnabled(snapshot.crosshairEnabled);
    host.setUnitSystem(useProjectStore.getState().activeProject?.unit_system ?? null);
    return () => {
      unsubscribe();
      host.destroy();
      hostRef.current = null;
    };
  }, [mountEl]);

  const selectionKey = useMemo(() => selection.depths.join(','), [selection.depths]);

  useEffect(() => {
    const host = hostRef.current;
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
  }, [document, curveData, viewport, crosshairEnabled, selectionKey, selection.wellId, selection.source, selectionColor, zones.slotsByTrack]);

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
        hostRef.current?.setFormationTops(tops);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [wellId]);

  useEffect(() => {
    hostRef.current?.setUnitSystem(unitSystem);
  }, [unitSystem]);

  useEffect(() => {
    hostRef.current?.setUiSelection(selectionTrackId, selectionCurveInstanceId);
  }, [selectionTrackId, selectionCurveInstanceId]);

  useEffect(() => {
    hostRef.current?.setZoneCreationActive(zones.creation !== null);
  }, [zones.creation]);

  const handleZoneCanvasClick = useCallback(
    (depth: number, trackId: string) => zones.handleCanvasClick(depth, trackId),
    [zones],
  );
  const handleZoneEscape = useCallback(() => zones.handleEscape(), [zones]);

  const { handlePointerDown, handleContextMenu, handleKeyDown } = useCanvas1Gestures({
    container: mountEl,
    hostRef,
    onContextMenu: setMenu,
    onJumpOpen: () => setJumpOpen(true),
    onZoneCanvasClick: handleZoneCanvasClick,
    onZoneEscape: handleZoneEscape,
  });

  const handleBoundaryDown = useCallback(
    (e: React.PointerEvent) => {
      const host = hostRef.current;
      if (!host || zones.creation) return false;
      const hit = host.hitTest(e.clientX, e.clientY);
      if (!hit?.trackId || hit.depth === null) return false;
      const found = zones.findBoundary(hit.trackId, hit.depth, 6 / 96);
      if (!found) return false;
      setDragBoundary({ trackId: hit.trackId, topId: found.topId, bottomId: found.bottomId });
      return true;
    },
    [zones],
  );

  const handlePointerMove = useCallback((_e: React.PointerEvent) => {
    // Boundary drag previews live in the host once committed; while dragging
    // we only track state and commit on pointer-up (no POST-per-mousemove).
  }, []);

  const finishBoundaryDrag = useCallback(
    (e: React.PointerEvent) => {
      if (!dragBoundary) return;
      const host = hostRef.current;
      const depth = host?.depthAt(e.clientY) ?? null;
      const pending = dragBoundary;
      setDragBoundary(null);
      if (depth !== null) {
        void zones.commitBoundary(pending.trackId, pending.topId, pending.bottomId, depth);
      }
    },
    [dragBoundary, zones],
  );

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      setDropError(null);
      const host = hostRef.current;
      try {
        const curveRaw = e.dataTransfer.getData(CURVE_DRAG_MIME);
        const datasetRaw = e.dataTransfer.getData(DATASET_DRAG_MIME);
        if (curveRaw) {
          const payload = JSON.parse(curveRaw) as CurveDragPayload;
          const catalog = await fetchWellCurves(payload.wellId);
          const meta = catalog.find((c) => c.curve_id === payload.curveId);
          if (!meta) throw new Error(`${payload.curveName} is not available for this well.`);
          const curve = catalogToCurve(meta, payload.wellId, payload.wellName);
          // Always read through getState(): a snapshot taken before
          // createCanvas runs has activeCanvasId === null, so the curve
          // would land on no canvas (the invisible-first-drop bug).
          const state = useCanvas1Store.getState();
          if (!state.activeCanvasId) {
            state.createCanvas('Canvas 1.0');
            const createdId = useCanvas1Store.getState().activeCanvasId;
            if (createdId) onConfigChange({ canvasId: createdId });
          }
          const wasEmpty = !useCanvas1Store
            .getState()
            .documents.flatMap((d) => d.panels ?? [])
            .flatMap((p) => p.tracks ?? [])
            .some((t) => (t.curves ?? []).length > 0);
          const doc = useCanvas1Store.getState().documents.find((d) => d.canvasId === useCanvas1Store.getState().activeCanvasId) ?? null;
          if (!doc) return;
          const hit = host?.hitTest(e.clientX, e.clientY);
          const targetTrackId = hit?.trackId ?? doc.panels?.[0]?.tracks?.[0]?.trackId ?? null;
          const live = useCanvas1Store.getState();
          if (targetTrackId) {
            const target = doc.panels?.flatMap((p) => p.tracks ?? []).find((t) => t.trackId === targetTrackId);
            if (target && (target.trackType === 'depth' || target.trackType === 'zones')) {
              live.addTrack('curve');
              const fresh = useCanvas1Store
                .getState()
                .documents.find((d) => d.canvasId === useCanvas1Store.getState().activeCanvasId);
              const created = fresh?.panels?.flatMap((p) => p.tracks ?? []).slice(-1)[0];
              if (created) live.addCurve(created.trackId, curve);
            } else {
              live.addCurve(targetTrackId, curve);
            }
          } else {
            live.addTrack('curve');
            const fresh = useCanvas1Store
              .getState()
              .documents.find((d) => d.canvasId === useCanvas1Store.getState().activeCanvasId);
            const created = fresh?.panels?.flatMap((p) => p.tracks ?? []).slice(-1)[0];
            if (created) live.addCurve(created.trackId, curve);
          }
          await state.reloadCurveData();
          // Dropped onto an empty canvas: frame the new curve's own range so
          // the drop is visible instead of stranded off-viewport.
          if (wasEmpty && meta.depth_from != null && meta.depth_to != null && meta.depth_to > meta.depth_from) {
            useCanvas1Store.getState().setViewport({ depthFrom: meta.depth_from, depthTo: meta.depth_to });
          }
          return;
        }
        if (datasetRaw) {
          const payload = JSON.parse(datasetRaw) as DatasetDragPayload;
          if (payload.datasetType !== 'zonation') throw new Error('Only zonation datasets can be dropped on the canvas.');
          const live = useCanvas1Store.getState();
          if (!live.activeCanvasId) {
            live.createCanvas('Canvas 1.0');
          }
          live.addTrack('zones');
          const fresh = useCanvas1Store
            .getState()
            .documents.find((d) => d.canvasId === useCanvas1Store.getState().activeCanvasId);
          const created = fresh?.panels?.flatMap((p) => p.tracks ?? []).slice(-1)[0];
          if (created) {
            const ds = await fetchZoneDataset(payload.datasetId);
            live.updateTrack(created.trackId, {
              label: ds.name,
              zoneDatasetId: ds.id,
              zoneDatasetName: ds.name,
              zoneWellId: ds.well_id,
              zoneWellName: payload.wellName,
              zoneEnvelopeTopMd: ds.envelope_top_md,
              zoneEnvelopeBaseMd: ds.envelope_base_md,
            });
          }
          return;
        }
      } catch (err) {
        setDropError(err instanceof Error ? err.message : 'Could not drop here.');
      }
    },
    [],
  );

  if (status === 'loading' && !document) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-base text-sm text-slate-300">
        Loading canvas…
      </div>
    );
  }

  if (status === 'error' && !document) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-base">
        <div className="text-sm text-red-400">{error ?? 'Something went wrong.'}</div>
        <button
          type="button"
          className="rounded-[6px] border border-elevated px-3 py-1 text-sm text-white"
          onClick={() => void loadList()}
        >
          Retry
        </button>
      </div>
    );
  }

  if (!document) {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden bg-base">
        <Canvas1Toolbar onSelectCanvas={handleSelectCanvas} />
        <div
          className="relative flex flex-1 items-center justify-center overflow-hidden outline-none"
          tabIndex={0}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes(CURVE_DRAG_MIME) || e.dataTransfer.types.includes(DATASET_DRAG_MIME)) {
              e.preventDefault();
              setDragOver(true);
            }
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onKeyDown={handleKeyDown}
        >
          <div ref={setMountEl} className="absolute inset-0" />
          <div className="pointer-events-none z-10 flex flex-col items-center gap-2">
            <div className="text-sm font-semibold text-white">Empty canvas</div>
            <div className="text-xs text-slate-400">Drop curves here to start.</div>
            {dropError && <div className="text-[11px] text-red-400">{dropError}</div>}
          </div>
          {dragOver && (
            <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center border-2 border-dashed border-accentColor bg-black/30 text-sm text-white">
              Drop to add
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-base">
      <Canvas1Toolbar onSelectCanvas={handleSelectCanvas} />
      {(zones.error || dropError) && (
        <div className="shrink-0 border-b border-elevated px-2 py-1 text-[11px] text-red-400">
          {zones.error ?? dropError}
        </div>
      )}
      {missingCurveIds.length > 0 && (
        <div className="shrink-0 border-b border-elevated px-2 py-1 text-[11px] text-amber-300">
          {missingCurveIds.length === 1
            ? 'One curve no longer exists on the server and was skipped.'
            : `${missingCurveIds.length} curves no longer exist on the server and were skipped.`}{' '}
          Remove them from the tracks to stop seeing this.
        </div>
      )}
      {zones.creation && (
        <div className="flex shrink-0 items-center gap-2 border-b border-elevated px-2 py-1 text-[11px] text-emerald-300">
          <span>
            {zones.creation.pendingMd === null
              ? 'Click the first zone edge…'
              : `First edge at ${zones.creation.pendingMd.toFixed(2)} — click the second…`}
          </span>
          <button type="button" className="underline" onClick={() => zones.cancelCreation()}>
            Cancel (Esc)
          </button>
        </div>
      )}
      <div
        ref={setMountEl}
        tabIndex={0}
        className="relative flex-1 overflow-hidden outline-none"
        onPointerDown={(e) => {
          if (!handleBoundaryDown(e)) handlePointerDown(e);
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={finishBoundaryDrag}
        onContextMenu={handleContextMenu}
        onKeyDown={handleKeyDown}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes(CURVE_DRAG_MIME) || e.dataTransfer.types.includes(DATASET_DRAG_MIME)) {
            e.preventDefault();
            setDragOver(true);
          }
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        {dragOver && (
          <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center border-2 border-dashed border-accentColor bg-black/30 text-sm text-white">
            Drop to add
          </div>
        )}
        <div className="pointer-events-none absolute left-2 top-2 flex items-center gap-2">
          <div className="rounded-[6px] bg-surface/90 px-2 py-1 text-[11px] text-slate-200">
            {name ?? 'Canvas 1.0'}
          </div>
          {cursorDepth !== null && Number.isFinite(cursorDepth) && (
            <div className="rounded-[6px] bg-surface/90 px-2 py-1 font-jetbrains text-[11px] text-slate-200">
              {cursorDepth.toFixed(2)}
            </div>
          )}
        </div>
      </div>
      {menu && (
        <Canvas1ContextMenu
          menu={menu}
          onClose={() => setMenu(null)}
          onStartZoneCreation={(trackId) => zones.startCreation(trackId)}
        />
      )}
      {jumpOpen && <Canvas1JumpDialog onClose={() => setJumpOpen(false)} />}
    </div>
  );
}
