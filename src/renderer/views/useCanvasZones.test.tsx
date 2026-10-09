// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import type { CanvasDocument } from '../features/canvas-engine/models';
import { useZonesTrackStore } from '../features/wellCanvas/zonesTrackStore';
import { useCanvasStore } from '../stores/canvasStore';
import { usePropertiesStore } from '../stores/propertiesStore';
import { useCanvasZones } from './useCanvasZones';

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = '';
  useCanvasStore.setState({ canvases: [], activeCanvasId: null, selectedTrackId: null, zoneCreationTrackId: null, zoneCreationExitPromptTrackId: null });
  useZonesTrackStore.setState({ datasetsByWell: {}, loadedDatasets: {} });
  usePropertiesStore.getState().clearContext();
});

it('shows first-edge state immediately when zone creation begins', async () => {
  const canvas: CanvasDocument = { canvasId: 'canvas-1', name: 'Well Canvas 1', panels: [{ panelId: 'panel-1', name: 'Panel 1', depthTrack: { width: 80 }, viewport: { depthFrom: 1000, depthTo: 1100 }, linkedToMaster: true, tracks: [{ trackId: 'track-zones', trackType: 'zones', width: 96, curves: [], label: 'Zonation', zoneDatasetId: null }] }], masterViewport: { depthFrom: 1000, depthTo: 1100 }, createdAt: '2026-04-24T00:00:00.000Z', updatedAt: '2026-04-24T00:00:00.000Z' };
  useCanvasStore.setState({ canvases: [canvas], activeCanvasId: 'canvas-1' });
  let beginZoneCreation: ((trackId: string) => void) | null = null;
  const host = document.createElement('div');
  const root = createRoot(host);
  document.body.appendChild(host);
  function Test() {
    const zones = useCanvasZones({ activeCanvas: canvas, activeCanvasId: 'canvas-1', primaryWellId: 'well-1', primaryWellName: 'Well 1', focusSurface: vi.fn(), surfaceHeight: 600, trackLayoutItems: [{ panelId: 'panel-1', trackId: 'track-zones', wellId: 'well-1', x: 80, width: 96 }], updateTrackProperties: vi.fn(), removeTrack: vi.fn(), setError: vi.fn() });
    beginZoneCreation = zones.beginZoneCreation;
    return <>{zones.zonesOverlay}</>;
  }
  await act(async () => { root.render(<Test />); });
  await act(async () => { beginZoneCreation?.('track-zones'); });
  expect(host.textContent).toContain('Click the first zone edge.');
  expect(useCanvasStore.getState().zoneCreationTrackId).toBe('track-zones');
  expect(usePropertiesStore.getState().context).toEqual({ type: 'track', canvasId: 'canvas-1', trackId: 'track-zones' });
  await act(async () => root.unmount());
});

it('captures the first edge on the first left click in zone creation mode', async () => {
  const canvas: CanvasDocument = { canvasId: 'canvas-1', name: 'Well Canvas 1', panels: [{ panelId: 'panel-1', name: 'Panel 1', depthTrack: { width: 80 }, viewport: { depthFrom: 1000, depthTo: 1100 }, linkedToMaster: true, tracks: [{ trackId: 'track-zones', trackType: 'zones', width: 96, curves: [], label: 'Zonation', zoneDatasetId: null }] }], masterViewport: { depthFrom: 1000, depthTo: 1100 }, createdAt: '2026-04-24T00:00:00.000Z', updatedAt: '2026-04-24T00:00:00.000Z' };
  useCanvasStore.setState({ canvases: [canvas], activeCanvasId: 'canvas-1' });
  let beginZoneCreation: ((trackId: string) => void) | null = null;
  const host = document.createElement('div');
  const root = createRoot(host);
  document.body.appendChild(host);
  function Test() {
    const zones = useCanvasZones({ activeCanvas: canvas, activeCanvasId: 'canvas-1', primaryWellId: 'well-1', primaryWellName: 'Well 1', focusSurface: vi.fn(), surfaceHeight: 600, trackLayoutItems: [{ panelId: 'panel-1', trackId: 'track-zones', wellId: 'well-1', x: 80, width: 96 }], updateTrackProperties: vi.fn(), removeTrack: vi.fn(), setError: vi.fn() });
    beginZoneCreation = zones.beginZoneCreation;
    return <>{zones.zonesOverlay}</>;
  }
  await act(async () => { root.render(<Test />); });
  await act(async () => { beginZoneCreation?.('track-zones'); });
  const clickable = host.querySelector('.pointer-events-auto');
  expect(clickable).not.toBeNull();
  Object.defineProperty(clickable!, 'getBoundingClientRect', { value: () => ({ top: 40, left: 0, right: 100, bottom: 540, width: 100, height: 500 }) });
  await act(async () => {
    clickable!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, clientX: 30, clientY: 140 }));
  });
  expect(host.textContent).toContain('Click the second edge to create the zone.');
  await act(async () => root.unmount());
});

it('renders draggable capture overlays for existing zone tracks', async () => {
  const canvas: CanvasDocument = { canvasId: 'canvas-1', name: 'Well Canvas 1', panels: [{ panelId: 'panel-1', name: 'Panel 1', depthTrack: { width: 80 }, viewport: { depthFrom: 1000, depthTo: 1100 }, linkedToMaster: true, tracks: [{ trackId: 'track-zones', trackType: 'zones', width: 96, curves: [], label: 'Zonation', zoneDatasetId: 'zone-dataset-1' }] }], masterViewport: { depthFrom: 1000, depthTo: 1100 }, createdAt: '2026-04-24T00:00:00.000Z', updatedAt: '2026-04-24T00:00:00.000Z' };
  useCanvasStore.setState({ canvases: [canvas], activeCanvasId: 'canvas-1' });
  useZonesTrackStore.setState({
    datasetsByWell: {},
    loadedDatasets: {
      'zone-dataset-1': {
        id: 'zone-dataset-1',
        well_id: 'well-1',
        name: 'Zonation',
        kind: 'zonation',
        envelope_top_md: 1000,
        envelope_base_md: 1100,
        description: null,
        color_palette: null,
        created_at: '2026-04-24T00:00:00.000Z',
        updated_at: '2026-04-24T00:00:00.000Z',
        seq: 1,
        slots: [
          { id: 'slot-1', dataset_id: 'zone-dataset-1', parent_slot_id: null, ord: 0, top_md: 1000, base_md: 1050, zone_name: 'Zone 1', color: '#10B981', notes: null },
          { id: 'slot-2', dataset_id: 'zone-dataset-1', parent_slot_id: null, ord: 1, top_md: 1050, base_md: 1100, zone_name: 'Zone 2', color: '#3B82F6', notes: null },
        ],
      },
    },
  });
  const host = document.createElement('div');
  const root = createRoot(host);
  document.body.appendChild(host);
  function Test() {
    const zones = useCanvasZones({ activeCanvas: canvas, activeCanvasId: 'canvas-1', primaryWellId: 'well-1', primaryWellName: 'Well 1', focusSurface: vi.fn(), surfaceHeight: 600, trackLayoutItems: [{ panelId: 'panel-1', trackId: 'track-zones', wellId: 'well-1', x: 80, width: 96 }], updateTrackProperties: vi.fn(), removeTrack: vi.fn(), setError: vi.fn() });
    return <>{zones.zonesOverlay}</>;
  }
  await act(async () => { root.render(<Test />); });
  const capture = host.querySelector('.pointer-events-auto');
  expect(capture).not.toBeNull();
  await act(async () => root.unmount());
});

it('lets non-boundary clicks bubble through existing zone tracks', async () => {
  const canvas: CanvasDocument = { canvasId: 'canvas-1', name: 'Well Canvas 1', panels: [{ panelId: 'panel-1', name: 'Panel 1', depthTrack: { width: 80 }, viewport: { depthFrom: 1000, depthTo: 1100 }, linkedToMaster: true, tracks: [{ trackId: 'track-zones', trackType: 'zones', width: 96, curves: [], label: 'Zonation', zoneDatasetId: 'zone-dataset-1' }] }], masterViewport: { depthFrom: 1000, depthTo: 1100 }, createdAt: '2026-04-24T00:00:00.000Z', updatedAt: '2026-04-24T00:00:00.000Z' };
  useCanvasStore.setState({ canvases: [canvas], activeCanvasId: 'canvas-1' });
  useZonesTrackStore.setState({
    datasetsByWell: {},
    loadedDatasets: {
      'zone-dataset-1': {
        id: 'zone-dataset-1',
        well_id: 'well-1',
        name: 'Zonation',
        kind: 'zonation',
        envelope_top_md: 1000,
        envelope_base_md: 1100,
        description: null,
        color_palette: null,
        created_at: '2026-04-24T00:00:00.000Z',
        updated_at: '2026-04-24T00:00:00.000Z',
        seq: 1,
        slots: [
          { id: 'slot-1', dataset_id: 'zone-dataset-1', parent_slot_id: null, ord: 0, top_md: 1000, base_md: 1050, zone_name: 'Zone 1', color: '#10B981', notes: null },
          { id: 'slot-2', dataset_id: 'zone-dataset-1', parent_slot_id: null, ord: 1, top_md: 1050, base_md: 1100, zone_name: 'Zone 2', color: '#3B82F6', notes: null },
        ],
      },
    },
  });
  const onMouseDown = vi.fn();
  const host = document.createElement('div');
  const root = createRoot(host);
  document.body.appendChild(host);
  function Test() {
    const zones = useCanvasZones({ activeCanvas: canvas, activeCanvasId: 'canvas-1', primaryWellId: 'well-1', primaryWellName: 'Well 1', focusSurface: vi.fn(), surfaceHeight: 600, trackLayoutItems: [{ panelId: 'panel-1', trackId: 'track-zones', wellId: 'well-1', x: 80, width: 96 }], updateTrackProperties: vi.fn(), removeTrack: vi.fn(), setError: vi.fn() });
    return <div onMouseDown={onMouseDown}>{zones.zonesOverlay}</div>;
  }
  await act(async () => { root.render(<Test />); });
  const capture = host.querySelector('.pointer-events-auto');
  expect(capture).not.toBeNull();
  Object.defineProperty(capture!, 'getBoundingClientRect', { value: () => ({ top: 40, left: 0, right: 96, bottom: 540, width: 96, height: 500 }) });
  await act(async () => {
    capture!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, clientX: 30, clientY: 120 }));
  });
  expect(onMouseDown).toHaveBeenCalledTimes(1);
  await act(async () => root.unmount());
});
