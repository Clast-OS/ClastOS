import { afterEach, describe, expect, it } from 'vitest';
import { useCanvasStore } from './canvasStore';
import { usePlotInstanceStore } from './plotInstanceStore';
import {
  readTabSelectionSnapshot,
  restoreWellCanvasTabSelection,
  saveWellCanvasTabSelection,
} from './wellCanvasTabSelection';

function setCanvasSelection() {
  useCanvasStore.setState({
    selectedTrackId: 'track-1',
    selectedCurveInstanceId: 'curve-inst-1',
    selectedCurveInstanceIds: ['curve-inst-1'],
    selectedCurveSubItem: 'curve',
    cursorDepth: 2450.5,
    crosshairEnabled: false,
    isPropertiesPanelOpen: true,
  });
}

function seedInstance(documentId: string, overrides: Record<string, unknown> = {}) {
  usePlotInstanceStore.setState({
    hasHydrated: true,
    instances: {
      [documentId]: {
        documentId,
        type: 'well_canvas',
        config: {},
        canvasId: 'canvas-1',
        mountedAt: 1,
        selectedTrackId: null,
        selectedCurveInstanceId: null,
        selectedCurveInstanceIds: [],
        selectedCurveSubItem: null,
        cursorDepth: null,
        crosshairEnabled: true,
        isPropertiesPanelOpen: false,
        ...overrides,
      },
    },
  });
}

describe('wellCanvasTabSelection', () => {
  afterEach(() => {
    usePlotInstanceStore.setState({ hasHydrated: true, instances: {} });
    useCanvasStore.setState({
      selectedTrackId: null,
      selectedCurveInstanceId: null,
      selectedCurveInstanceIds: [],
      selectedCurveSubItem: null,
      cursorDepth: null,
      crosshairEnabled: true,
      isPropertiesPanelOpen: false,
    });
  });

  it('saves the live selection into the tab instance', () => {
    seedInstance('wc-1');
    setCanvasSelection();

    expect(saveWellCanvasTabSelection('wc-1')).toBe(true);

    const instance = usePlotInstanceStore.getState().instances['wc-1'];
    expect(instance?.selectedTrackId).toBe('track-1');
    expect(instance?.selectedCurveInstanceIds).toEqual(['curve-inst-1']);
    expect(instance?.crosshairEnabled).toBe(false);
    expect(instance?.isPropertiesPanelOpen).toBe(true);
  });

  it('leaves cursor depth alone unless explicitly requested', () => {
    seedInstance('wc-1', { cursorDepth: 1000 });
    setCanvasSelection();

    saveWellCanvasTabSelection('wc-1');
    expect(usePlotInstanceStore.getState().instances['wc-1']?.cursorDepth).toBe(1000);

    saveWellCanvasTabSelection('wc-1', { includeCursor: true });
    expect(usePlotInstanceStore.getState().instances['wc-1']?.cursorDepth).toBe(2450.5);
  });

  it('skips the write when nothing changed and when the tab has no instance', () => {
    seedInstance('wc-1');
    expect(saveWellCanvasTabSelection('wc-1')).toBe(false);
    expect(saveWellCanvasTabSelection('missing-tab')).toBe(false);
  });

  it('migrates legacy instances that predate per-tab selection', () => {
    usePlotInstanceStore.setState({
      hasHydrated: true,
      instances: {
        'wc-legacy': { documentId: 'wc-legacy', type: 'well_canvas', config: {}, canvasId: 'canvas-9', mountedAt: 1 },
      },
    });
    expect(readTabSelectionSnapshot('wc-legacy')).toBeNull();
    expect(restoreWellCanvasTabSelection('wc-legacy')).toBe(false);

    setCanvasSelection();
    expect(saveWellCanvasTabSelection('wc-legacy')).toBe(true);
    expect(usePlotInstanceStore.getState().instances['wc-legacy']?.selectedTrackId).toBe('track-1');
  });

  it('restores a tab snapshot into the live store', () => {
    seedInstance('wc-1', { selectedTrackId: 'track-9', cursorDepth: 1500, crosshairEnabled: false });

    expect(restoreWellCanvasTabSelection('wc-1')).toBe(true);

    const state = useCanvasStore.getState();
    expect(state.selectedTrackId).toBe('track-9');
    expect(state.cursorDepth).toBe(1500);
    expect(state.crosshairEnabled).toBe(false);
  });

  it('does not restore when the tab has no instance', () => {
    setCanvasSelection();
    expect(restoreWellCanvasTabSelection('missing-tab')).toBe(false);
    expect(useCanvasStore.getState().selectedTrackId).toBe('track-1');
  });
});
