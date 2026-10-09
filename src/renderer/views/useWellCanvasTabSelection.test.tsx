import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useCanvasStore } from '../stores/canvasStore';
import { usePlotInstanceStore } from '../stores/plotInstanceStore';
import { useWorkspaceStore } from '../stores/workspaceStore';
import { defaultWorkspaceState } from '../stores/workspaceState';
import { useWellCanvasTabSelection } from './useWellCanvasTabSelection';

function layoutWithTabs(selected: number) {
  return {
    global: {},
    borders: [],
    layout: {
      type: 'row',
      children: [{
        type: 'tabset',
        active: true,
        selected,
        children: [
          { type: 'tab', id: 'wc-1', component: 'well_canvas', config: { canvasId: 'canvas-1' } },
          { type: 'tab', id: 'wc-2', component: 'well_canvas', config: { canvasId: 'canvas-2' } },
        ],
      }],
    },
  };
}

function seedAll(selected: number) {
  useWorkspaceStore.setState({
    workspaces: [{
      ...defaultWorkspaceState().workspaces[0],
      layout: layoutWithTabs(selected),
    }],
    activeWorkspaceId: defaultWorkspaceState().activeWorkspaceId,
  });
  usePlotInstanceStore.setState({
    hasHydrated: true,
    instances: {
      'wc-1': {
        documentId: 'wc-1', type: 'well_canvas', config: {}, canvasId: 'canvas-1', mountedAt: 1,
        selectedTrackId: 'track-A', selectedCurveInstanceId: null, selectedCurveInstanceIds: [],
        selectedCurveSubItem: null, cursorDepth: 1000, crosshairEnabled: true, isPropertiesPanelOpen: true,
      },
      'wc-2': {
        documentId: 'wc-2', type: 'well_canvas', config: {}, canvasId: 'canvas-2', mountedAt: 2,
        selectedTrackId: 'track-B', selectedCurveInstanceId: null, selectedCurveInstanceIds: [],
        selectedCurveSubItem: null, cursorDepth: 2000, crosshairEnabled: false, isPropertiesPanelOpen: false,
      },
    },
  });
  useCanvasStore.setState({
    selectedTrackId: null,
    selectedCurveInstanceId: null,
    selectedCurveInstanceIds: [],
    selectedCurveSubItem: null,
    cursorDepth: null,
    crosshairEnabled: true,
    isPropertiesPanelOpen: false,
  });
}

describe('useWellCanvasTabSelection', () => {
  afterEach(() => {
    useWorkspaceStore.setState(defaultWorkspaceState());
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

  it('restores the active tab snapshot on mount', () => {
    seedAll(0);

    renderHook(() => useWellCanvasTabSelection('wc-1'));

    const state = useCanvasStore.getState();
    expect(state.selectedTrackId).toBe('track-A');
    expect(state.cursorDepth).toBe(1000);
  });

  it('keeps each tab selection separate across switches', () => {
    seedAll(0);
    const hookA = renderHook(() => useWellCanvasTabSelection('wc-1'));
    const hookB = renderHook(() => useWellCanvasTabSelection('wc-2'));
    expect(useCanvasStore.getState().selectedTrackId).toBe('track-A');

    act(() => {
      const workspace = useWorkspaceStore.getState();
      const current = workspace.workspaces[0];
      useWorkspaceStore.setState({
        workspaces: [{ ...current, layout: layoutWithTabs(1) }],
      });
    });

    expect(useCanvasStore.getState().selectedTrackId).toBe('track-B');
    expect(useCanvasStore.getState().crosshairEnabled).toBe(false);
    expect(usePlotInstanceStore.getState().instances['wc-1']?.selectedTrackId).toBe('track-A');

    act(() => {
      useCanvasStore.getState().selectTrack('track-B2');
    });
    expect(usePlotInstanceStore.getState().instances['wc-2']?.selectedTrackId).toBe('track-B2');
    expect(usePlotInstanceStore.getState().instances['wc-1']?.selectedTrackId).toBe('track-A');

    hookA.unmount();
    hookB.unmount();
  });

  it('saves cursor depth when the active tab unmounts', () => {
    seedAll(0);
    const hook = renderHook(() => useWellCanvasTabSelection('wc-1'));
    act(() => {
      useCanvasStore.setState({ cursorDepth: 1234 });
    });

    hook.unmount();

    expect(usePlotInstanceStore.getState().instances['wc-1']?.cursorDepth).toBe(1234);
  });
});
