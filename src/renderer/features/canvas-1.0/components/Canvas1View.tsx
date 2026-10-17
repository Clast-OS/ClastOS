import { useCallback, useEffect, useRef, useState } from 'react';

import { resolveDefaultWell } from '../wellResolve';
import type { PlotComponentProps } from '../../types';
import { useCanvas1Gestures, type Canvas1MenuState } from '../hooks/useCanvas1Gestures';
import { useCanvas1Zones } from '../hooks/useCanvas1Zones';
import { useCanvas1HostSync } from '../hooks/useCanvas1HostSync';
import { useCanvas1Drops } from '../hooks/useCanvas1Drops';
import { useCanvas1Active, useCanvas1Status, useCanvas1Store } from '../store/canvas1Store';
import { usePropertiesStore } from '../../../stores/propertiesStore';
import { parseCanvas1Config } from '../types';
import Canvas1ContextMenu from './Canvas1ContextMenu';
import Canvas1JumpDialog from './Canvas1JumpDialog';
import Canvas1Toolbar from './Canvas1Toolbar';

/**
 * Canvas_1.0 view: composes host sync, gestures, drops, zones and tops.
 * The host only renders; every behavior here translates UI events into
 * store updates or backend calls.
 */
export default function Canvas1View({ config, onConfigChange }: PlotComponentProps) {
  const { canvasId, document, name } = useCanvas1Active();
  const { status, error } = useCanvas1Status();
  const loadList = useCanvas1Store((s) => s.loadList);
  const openCanvas = useCanvas1Store((s) => s.openCanvas);
  const documentsLoaded = useCanvas1Store((s) => s.documents.length > 0);
  const missingCurveIds = useCanvas1Store((s) => s.missingCurveIds);

  const hostRef = useRef<ReturnType<typeof useCanvas1HostSync>['host']>(null);
  const [menu, setMenu] = useState<Canvas1MenuState | null>(null);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [dragBoundary, setDragBoundary] = useState<{ trackId: string; topId: string; bottomId: string } | null>(null);

  const zones = useCanvas1Zones(document);
  const { mountEl, setMountEl, host, cursorDepth } = useCanvas1HostSync(document, zones);
  const { dragOver, dropError, dragHandlers } = useCanvas1Drops(hostRef, onConfigChange);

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
    hostRef.current = host;
  }, [host]);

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
      if (!host || zones.creation) return false;
      const hit = host.hitTest(e.clientX, e.clientY);
      if (!hit?.trackId || hit.depth === null) return false;
      const found = zones.findBoundary(hit.trackId, hit.depth, 6 / 96);
      if (!found) return false;
      setDragBoundary({ trackId: hit.trackId, topId: found.topId, bottomId: found.bottomId });
      return true;
    },
    [host, zones],
  );

  const finishBoundaryDrag = useCallback(
    (e: React.PointerEvent) => {
      if (!dragBoundary) return;
      const depth = host?.depthAt(e.clientY) ?? null;
      const pending = dragBoundary;
      setDragBoundary(null);
      if (depth !== null) {
        void zones.commitBoundary(pending.trackId, pending.topId, pending.bottomId, depth);
      }
    },
    [dragBoundary, host, zones],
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
      <div className="flex h-full w-full flex-col overflow-hidden bg-base" onClick={() => usePropertiesStore.getState().clearContext()}>
        <Canvas1Toolbar onSelectCanvas={handleSelectCanvas} />
        <div
          className="relative flex flex-1 items-center justify-center overflow-hidden outline-none"
          tabIndex={0}
          {...dragHandlers}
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
        onPointerUp={finishBoundaryDrag}
        onContextMenu={handleContextMenu}
        onKeyDown={handleKeyDown}
        {...dragHandlers}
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
