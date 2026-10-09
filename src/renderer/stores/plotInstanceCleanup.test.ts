import { afterEach, describe, expect, it } from 'vitest';
import { usePlotInstanceStore } from './plotInstanceStore';
import { useWorkspaceStore } from './workspaceStore';
import { defaultWorkspaceState } from './workspaceState';
import { collectWorkspaceTabIds, destroyStalePlotInstances } from './plotInstanceCleanup';

function layoutWithTabs(tabs: string[], selected: number) {
  return {
    global: {},
    borders: [],
    layout: {
      type: 'row',
      children: [{
        type: 'tabset',
        active: true,
        selected,
        children: tabs.map((id) => ({ type: 'tab', id, component: 'well_canvas', config: {} })),
      }],
    },
  };
}

function seedWorkspace(tabs: string[]) {
  useWorkspaceStore.setState({
    workspaces: [{
      ...defaultWorkspaceState().workspaces[0],
      layout: layoutWithTabs(tabs, 0),
    }],
    activeWorkspaceId: defaultWorkspaceState().activeWorkspaceId as string,
  });
}

function seedInstances(ids: string[]) {
  const instances: Record<string, object> = {};
  ids.forEach((id, index) => {
    instances[id] = { documentId: id, type: 'well_canvas', config: {}, canvasId: `canvas-${index}`, mountedAt: index };
  });
  usePlotInstanceStore.setState({ hasHydrated: true, instances: instances as never });
}

describe('plotInstanceCleanup', () => {
  afterEach(() => {
    useWorkspaceStore.setState(defaultWorkspaceState());
    usePlotInstanceStore.setState({ hasHydrated: true, instances: {} });
  });

  it('destroys instances whose tabs no longer exist', () => {
    seedWorkspace(['wc-1']);
    seedInstances(['wc-1', 'wc-closed']);

    const destroyed = destroyStalePlotInstances();

    expect(destroyed).toEqual(['wc-closed']);
    expect(Object.keys(usePlotInstanceStore.getState().instances)).toEqual(['wc-1']);
  });

  it('keeps instances referenced by another workspace', () => {
    seedWorkspace(['wc-1']);
    useWorkspaceStore.setState((state) => ({
      workspaces: [
        ...state.workspaces,
        {
          id: 'ws-second',
          name: 'Second',
          layout: layoutWithTabs(['wc-2'], 0),
          createdAt: 1,
          modifiedAt: 1,
        },
      ],
    }));
    seedInstances(['wc-1', 'wc-2']);

    expect(destroyStalePlotInstances()).toEqual([]);
    expect(collectWorkspaceTabIds().has('wc-2')).toBe(true);
  });

  it('destroys the closed tab instance through updateWorkspaceLayout', () => {
    seedWorkspace(['wc-1', 'wc-2']);
    seedInstances(['wc-1', 'wc-2']);

    useWorkspaceStore.getState().updateWorkspaceLayout(
      defaultWorkspaceState().activeWorkspaceId as string,
      layoutWithTabs(['wc-1'], 0) as never,
    );

    expect(Object.keys(usePlotInstanceStore.getState().instances)).toEqual(['wc-1']);
  });

  it('destroys tab instances when their workspace is deleted', () => {
    seedWorkspace(['wc-1']);
    seedInstances(['wc-1']);

    useWorkspaceStore.getState().deleteWorkspace(defaultWorkspaceState().activeWorkspaceId as string);

    expect(usePlotInstanceStore.getState().instances).toEqual({});
  });
});
