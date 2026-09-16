import { useCallback, useEffect, useRef } from 'react';

import type { PixiStaticHost } from '../render/pixiStaticHost';
import { useCanvas1Store } from '../store/canvas1Store';
import type { Canvas1Viewport } from '../types';

export interface Canvas1MenuState {
  x: number;
  y: number;
  kind: 'track' | 'curve' | 'background';
  trackId: string | null;
  instanceId: string | null;
}

interface GesturesOptions {
  /** Live canvas container element; wheel binds to it natively (non-passive). */
  container: HTMLDivElement | null;
  hostRef: React.RefObject<PixiStaticHost | null>;
  onContextMenu: (menu: Canvas1MenuState | null) => void;
  onJumpOpen: () => void;
  onZoneCanvasClick: (depth: number, trackId: string) => boolean;
  onZoneEscape: () => boolean;
}

const MIN_SPAN = 1;

/** Pointer, wheel and keyboard handling. Translates gestures to store updates. */
export function useCanvas1Gestures(opts: GesturesOptions) {
  const zoneClickRef = useRef(opts.onZoneCanvasClick);
  zoneClickRef.current = opts.onZoneCanvasClick;
  const zoneEscapeRef = useRef(opts.onZoneEscape);
  zoneEscapeRef.current = opts.onZoneEscape;

  const zoomBy = useCallback((viewport: Canvas1Viewport, factor: number): Canvas1Viewport => {
    const mid = (viewport.depthFrom + viewport.depthTo) / 2;
    const next = Math.max(MIN_SPAN, (viewport.depthTo - viewport.depthFrom) * factor);
    return { depthFrom: mid - next / 2, depthTo: mid + next / 2 };
  }, []);

  // React attaches root-level wheel listeners as passive, so a synthetic
  // onWheel can never preventDefault (browser logs spam and the page
  // scrolls). Bind natively with { passive: false } instead.
  // Pan/zoom math matches the classic canvas (canvasHandleWheel.ts):
  // Ctrl/Cmd zooms at the cursor 1.1/0.9 with min span 1; plain wheel pans
  // 0.2× the raw pixel delta converted to depth units.
  const handleWheel = useCallback(
    (e: WheelEvent) => {
      const state = useCanvas1Store.getState();
      const viewport = state.viewport;
      const container = opts.container;
      if (!viewport || !container) return;
      e.preventDefault();
      const rect = container.getBoundingClientRect();
      const visibleHeight = Math.max(1, rect.height - 108);
      const span = viewport.depthTo - viewport.depthFrom;
      if (e.ctrlKey || e.metaKey) {
        const anchorRatio = Math.max(0, Math.min(1, (e.clientY - rect.top - 108) / visibleHeight));
        const anchorDepth = viewport.depthFrom + span * anchorRatio;
        const zoomFactor = e.deltaY > 0 ? 1.1 : 0.9;
        const nextSpan = Math.max(span * zoomFactor, 1);
        state.setViewport({
          depthFrom: anchorDepth - nextSpan * anchorRatio,
          depthTo: anchorDepth - nextSpan * anchorRatio + nextSpan,
        });
      } else {
        const deltaDepth = (e.deltaY * 0.2) / (span / visibleHeight);
        state.setViewport({ depthFrom: viewport.depthFrom + deltaDepth, depthTo: viewport.depthTo + deltaDepth });
      }
    },
    [opts.container],
  );

  useEffect(() => {
    const el = opts.container;
    if (!el) return;
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [opts.container, handleWheel]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      opts.onContextMenu(null);
      const host = opts.hostRef.current;
      if (!host || e.button === 2) return;
      if (e.button !== 0) return;
      const hit = host.hitTest(e.clientX, e.clientY);
      const state = useCanvas1Store.getState();
      if (!hit || !hit.trackId) {
        state.selectTrack(null);
        return;
      }
      if (zoneClickRef.current && hit.depth !== null && zoneClickRef.current(hit.depth, hit.trackId)) {
        return;
      }
      if (hit.instanceId) {
        const additive = e.ctrlKey || e.metaKey;
        const current = state.selection.curveInstanceId;
        // Shading strips select the fill for editing; curve rows and polylines
        // select the curve. additive currently toggles the single selection.
        state.selectCurve(
          additive && current === hit.instanceId ? null : hit.instanceId,
          hit.subItem === 'shading',
        );
        state.selectTrack(hit.trackId);
      } else {
        state.selectTrack(hit.trackId);
      }
    },
    [opts.hostRef, opts.onContextMenu],
  );

  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      const host = opts.hostRef.current;
      if (!host) return;
      const hit = host.hitTest(e.clientX, e.clientY);
      const state = useCanvas1Store.getState();
      if (hit?.instanceId && hit.trackId) {
        state.selectCurve(hit.instanceId, false);
        opts.onContextMenu({ x: e.clientX, y: e.clientY, kind: 'curve', trackId: hit.trackId, instanceId: hit.instanceId });
      } else if (hit?.trackId) {
        state.selectTrack(hit.trackId);
        opts.onContextMenu({ x: e.clientX, y: e.clientY, kind: 'track', trackId: hit.trackId, instanceId: null });
      } else {
        opts.onContextMenu({ x: e.clientX, y: e.clientY, kind: 'background', trackId: null, instanceId: null });
      }
    },
    [opts.hostRef, opts.onContextMenu],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      const state = useCanvas1Store.getState();
      const viewport = state.viewport;
      const span = viewport ? viewport.depthTo - viewport.depthFrom : 1000;
      const setVp = (v: Canvas1Viewport) => state.setViewport(v);
      switch (e.key) {
        case 'Delete':
        case 'Backspace': {
          const sel = state.selection;
          if (sel.curveInstanceId) {
            if (sel.shading) state.updateCurve(sel.curveInstanceId, { fill: { mode: 'none' } });
            else state.removeCurve(sel.curveInstanceId);
          } else if (sel.trackId) state.removeTrack(sel.trackId);
          break;
        }
        case 't':
        case 'T':
          state.addTrack('curve');
          break;
        case 'Escape':
          if (!zoneEscapeRef.current()) {
            state.selectTrack(null);
            opts.onContextMenu(null);
          }
          break;
        case 'ArrowLeft':
        case 'ArrowRight': {
          const doc = state.documents.find((d) => d.canvasId === state.activeCanvasId);
          const ids = (doc?.panels?.[0]?.tracks ?? []).map((t) => t.trackId);
          if (ids.length === 0) break;
          const cur = state.selection.trackId ? ids.indexOf(state.selection.trackId) : -1;
          const next = ids[(cur + (e.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length];
          if (next) state.selectTrack(next);
          break;
        }
        case 'ArrowUp':
        case 'ArrowDown': {
          const sel = state.selection;
          if (sel.curveInstanceId) {
            state.reorderCurve(sel.curveInstanceId, e.key === 'ArrowUp' ? -1 : 1);
          } else if (viewport) {
            const shift = span * 0.05 * (e.key === 'ArrowUp' ? -1 : 1);
            setVp({ depthFrom: viewport.depthFrom + shift, depthTo: viewport.depthTo + shift });
          }
          break;
        }
        case 'Home':
        case 'End': {
          if (!viewport) break;
          let fullMin = Number.POSITIVE_INFINITY;
          let fullMax = Number.NEGATIVE_INFINITY;
          for (const series of state.curveData.values()) {
            for (const d of series.depth) {
              if (d < fullMin) fullMin = d;
              if (d > fullMax) fullMax = d;
            }
          }
          if (!Number.isFinite(fullMin) || !Number.isFinite(fullMax)) break;
          if (e.key === 'Home') setVp({ depthFrom: fullMin, depthTo: fullMin + span });
          else setVp({ depthFrom: fullMax - span, depthTo: fullMax });
          break;
        }
        case '0': {
          let fullMin = Number.POSITIVE_INFINITY;
          let fullMax = Number.NEGATIVE_INFINITY;
          for (const series of state.curveData.values()) {
            for (const d of series.depth) {
              if (d < fullMin) fullMin = d;
              if (d > fullMax) fullMax = d;
            }
          }
          if (Number.isFinite(fullMin) && Number.isFinite(fullMax) && fullMax > fullMin) {
            setVp({ depthFrom: fullMin, depthTo: fullMax });
          }
          break;
        }
        case '+':
        case '=':
          if (viewport) setVp(zoomBy(viewport, 0.8));
          break;
        case '-':
        case '_':
          if (viewport) setVp(zoomBy(viewport, 1.25));
          break;
        case 'g':
        case 'G':
          opts.onJumpOpen();
          break;
        default:
          break;
      }
    },
    [opts.onContextMenu, opts.onJumpOpen, zoomBy],
  );

  return { handlePointerDown, handleContextMenu, handleKeyDown };
}
