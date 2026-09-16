import type { Canvas1MenuState } from '../hooks/useCanvas1Gestures';
import { useCanvas1Store } from '../store/canvas1Store';

interface Props {
  menu: Canvas1MenuState;
  onClose: () => void;
  onStartZoneCreation: (trackId: string) => void;
}

function Item({ label, onClick, accent }: { label: string; onClick: () => void; accent?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full rounded-[4px] px-2 py-1 text-left text-xs hover:bg-elevated ${
        accent ? 'text-emerald-300' : 'text-slate-200'
      }`}
    >
      {label}
    </button>
  );
}

export default function Canvas1ContextMenu({ menu, onClose, onStartZoneCreation }: Props) {
  const run = (fn: () => void) => () => {
    fn();
    onClose();
  };
  const state = useCanvas1Store.getState();

  return (
    <div
      className="fixed z-50 w-48 rounded-[6px] border border-elevated bg-surface p-1 shadow-xl"
      style={{ left: menu.x, top: menu.y }}
      onMouseLeave={onClose}
    >
      {menu.kind === 'track' && menu.trackId && (
        <>
          <Item label="Add track" onClick={run(() => state.addTrack('curve'))} />
          <Item label="Add depth track" onClick={run(() => state.addTrack('depth'))} />
          <Item label="Add zones track" onClick={run(() => state.addTrack('zones'))} />
          <Item label="Create zones here" accent onClick={run(() => onStartZoneCreation(menu.trackId ?? ''))} />
          <Item label="Move left" onClick={run(() => menu.trackId && state.moveTrack(menu.trackId, -1))} />
          <Item label="Move right" onClick={run(() => menu.trackId && state.moveTrack(menu.trackId, 1))} />
          <Item label="Delete track" onClick={run(() => menu.trackId && state.removeTrack(menu.trackId))} />
        </>
      )}
      {menu.kind === 'curve' && menu.instanceId && (
        <>
          <Item label="Shade left" onClick={run(() => menu.instanceId && state.updateCurve(menu.instanceId, { fill: { mode: 'left' } }))} />
          <Item label="Shade right" onClick={run(() => menu.instanceId && state.updateCurve(menu.instanceId, { fill: { mode: 'right' } }))} />
          <Item label="Shade at median" onClick={run(() => menu.instanceId && state.updateCurve(menu.instanceId, { fill: { mode: 'reference' } }))} />
          <Item label="Clear shading" onClick={run(() => menu.instanceId && state.updateCurve(menu.instanceId, { fill: { mode: 'none' } }))} />
          <Item label="Delete curve" onClick={run(() => menu.instanceId && state.removeCurve(menu.instanceId))} />
        </>
      )}
      {menu.kind === 'background' && (
        <>
          <Item label="New canvas" onClick={run(() => state.createCanvas('Canvas 1.0'))} />
          <Item label="Add track" onClick={run(() => state.addTrack('curve'))} />
          <Item label="Zoom in" onClick={run(() => zoomBy(0.8))} />
          <Item label="Zoom out" onClick={run(() => zoomBy(1.25))} />
          <Item label="Save now" onClick={run(() => state.saveNow())} />
        </>
      )}
    </div>
  );

  function zoomBy(factor: number): void {
    const viewport = state.viewport;
    if (!viewport) return;
    const mid = (viewport.depthFrom + viewport.depthTo) / 2;
    const span = Math.max(1, (viewport.depthTo - viewport.depthFrom) * factor);
    state.setViewport({ depthFrom: mid - span / 2, depthTo: mid + span / 2 });
  }
}
