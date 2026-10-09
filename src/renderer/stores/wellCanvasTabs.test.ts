import { afterEach, describe, expect, it } from 'vitest';
import { defaultWorkspaceState } from './workspaceState';
import { useCanvasStore } from './canvasStore';
import { usePlotInstanceStore } from './plotInstanceStore';
import { useWorkspaceStore } from './workspaceStore';
import { bindCanvasToWellCanvasTab, findWellCanvasDocumentId, openWellCanvasTab } from './wellCanvasTabs';

function canvasDoc(canvasId: string, name: string) {
    return {
        canvasId,
        name,
        panels: [],
        masterViewport: { depthFrom: 1000, depthTo: 1100 },
        createdAt: '',
        updatedAt: '',
    };
}

function layoutWithTabs(tabs: Array<{ id: string; selected?: boolean }>, selected: number) {
    return {
        global: {},
        borders: [],
        layout: {
            type: 'row',
            children: [{
                type: 'tabset',
                active: true,
                selected,
                children: tabs.map((tab) => ({ type: 'tab', id: tab.id, component: 'well_canvas', config: {} })),
            }],
        },
    };
}

function setWorkspaceTabs(tabs: Array<{ id: string }>, selected: number) {
    useWorkspaceStore.setState({
        workspaces: [{
            ...defaultWorkspaceState().workspaces[0],
            layout: layoutWithTabs(tabs, selected),
        }],
        activeWorkspaceId: defaultWorkspaceState().activeWorkspaceId,
    });
}

describe('wellCanvasTabs', () => {
    afterEach(() => {
        useWorkspaceStore.setState(defaultWorkspaceState());
        usePlotInstanceStore.setState({ hasHydrated: true, instances: {} });
        useCanvasStore.setState({ canvases: [], activeCanvasId: null });
    });

    it('opens a second tab instead of rebinding the first', () => {
        useCanvasStore.setState({ canvases: [canvasDoc('canvas-1', 'Canvas 1'), canvasDoc('canvas-2', 'Canvas 2')], activeCanvasId: 'canvas-1' });
        setWorkspaceTabs([{ id: 'wc-1' }], 0);
        usePlotInstanceStore.setState({
            hasHydrated: true,
            instances: {
                'wc-1': { documentId: 'wc-1', type: 'well_canvas', config: {}, canvasId: 'canvas-1', mountedAt: 1 },
            },
        });

        const next = openWellCanvasTab('canvas-2', 'Canvas 2');

        expect(next).not.toBe('wc-1');
        expect(usePlotInstanceStore.getState().instances['wc-1']?.canvasId).toBe('canvas-1');
        expect(next ? usePlotInstanceStore.getState().instances[next]?.canvasId : null).toBe('canvas-2');
    });

    it('focuses the existing tab instead of opening a duplicate', () => {
        useCanvasStore.setState({ canvases: [canvasDoc('canvas-1', 'Canvas 1'), canvasDoc('canvas-2', 'Canvas 2')], activeCanvasId: 'canvas-1' });
        setWorkspaceTabs([{ id: 'wc-1' }, { id: 'wc-2' }], 0);
        usePlotInstanceStore.setState({
            hasHydrated: true,
            instances: {
                'wc-1': { documentId: 'wc-1', type: 'well_canvas', config: {}, canvasId: 'canvas-1', mountedAt: 1 },
                'wc-2': { documentId: 'wc-2', type: 'well_canvas', config: {}, canvasId: 'canvas-2', mountedAt: 2 },
            },
        });

        const focused = openWellCanvasTab('canvas-2', 'Canvas 2');

        expect(focused).toBe('wc-2');
        const tabset = (useWorkspaceStore.getState().workspaces[0]?.layout.layout as { children: Array<{ children: unknown[]; selected: number }> }).children[0];
        expect(tabset?.children).toHaveLength(2);
        expect(tabset?.selected).toBe(1);
        expect(usePlotInstanceStore.getState().instances['wc-1']?.canvasId).toBe('canvas-1');
    });

    it('reuses an unbound visible tab instead of opening a new one', () => {
        useCanvasStore.setState({ canvases: [canvasDoc('canvas-1', 'Canvas 1')], activeCanvasId: null });
        setWorkspaceTabs([{ id: 'wc-1' }], 0);
        usePlotInstanceStore.setState({
            hasHydrated: true,
            instances: {
                'wc-1': { documentId: 'wc-1', type: 'well_canvas', config: {}, canvasId: null, mountedAt: 1 },
            },
        });

        const reused = openWellCanvasTab('canvas-1', 'Canvas 1');

        expect(reused).toBe('wc-1');
        expect(usePlotInstanceStore.getState().instances['wc-1']?.canvasId).toBe('canvas-1');
    });

    it('dual-writes the binding to layout config and plot instance', () => {
        useCanvasStore.setState({ canvases: [canvasDoc('canvas-1', 'Canvas 1')], activeCanvasId: null });
        setWorkspaceTabs([{ id: 'wc-1' }], 0);
        usePlotInstanceStore.setState({ hasHydrated: true, instances: {} });

        bindCanvasToWellCanvasTab('wc-1', 'canvas-1');

        expect(usePlotInstanceStore.getState().instances['wc-1']?.canvasId).toBe('canvas-1');
        expect(findWellCanvasDocumentId('canvas-1')).toBe('wc-1');
        const tabset = (useWorkspaceStore.getState().workspaces[0]?.layout.layout as { children: Array<{ children: Array<{ config: unknown }> }> }).children[0];
        expect(tabset?.children[0]?.config).toEqual({ canvasId: 'canvas-1' });
    });
});
