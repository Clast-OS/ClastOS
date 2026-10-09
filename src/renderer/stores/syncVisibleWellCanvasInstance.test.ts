import { afterEach, describe, expect, it } from 'vitest';
import { defaultWorkspaceState } from './workspaceState';
import { usePlotInstanceStore } from './plotInstanceStore';
import { useWorkspaceStore } from './workspaceStore';
import { syncVisibleWellCanvasInstance } from './syncVisibleWellCanvasInstance';

describe('syncVisibleWellCanvasInstance', () => {
    afterEach(() => {
        useWorkspaceStore.setState(defaultWorkspaceState());
        usePlotInstanceStore.setState({ hasHydrated: true, instances: {} });
    });

    it('rebinds the active well canvas tab to the selected canvas', () => {
        useWorkspaceStore.setState({
            workspaces: [{
                ...defaultWorkspaceState().workspaces[0],
                layout: {
                    global: {},
                    borders: [],
                    layout: {
                        type: 'row',
                        children: [{
                            type: 'tabset',
                            active: true,
                            selected: 0,
                            children: [{ type: 'tab', id: 'wc-1', component: 'well_canvas' }],
                        }],
                    },
                },
            }],
            activeWorkspaceId: defaultWorkspaceState().activeWorkspaceId,
        });
        usePlotInstanceStore.setState({
            hasHydrated: true,
            instances: {
                'wc-1': {
                    documentId: 'wc-1',
                    type: 'well_canvas',
                    config: {},
                    canvasId: 'canvas-old',
                    mountedAt: 1,
                },
            },
        });

        syncVisibleWellCanvasInstance('canvas-new');

        expect(usePlotInstanceStore.getState().instances['wc-1']?.canvasId).toBe('canvas-new');
    });

    it('does not clobber a visible tab already bound to a live canvas', () => {
        useWorkspaceStore.setState({
            workspaces: [{
                ...defaultWorkspaceState().workspaces[0],
                layout: {
                    global: {},
                    borders: [],
                    layout: {
                        type: 'row',
                        children: [{
                            type: 'tabset',
                            active: true,
                            selected: 0,
                            children: [{ type: 'tab', id: 'wc-1', component: 'well_canvas' }],
                        }],
                    },
                },
            }],
            activeWorkspaceId: defaultWorkspaceState().activeWorkspaceId,
        });
        usePlotInstanceStore.setState({
            hasHydrated: true,
            instances: {
                'wc-1': {
                    documentId: 'wc-1',
                    type: 'well_canvas',
                    config: {},
                    canvasId: 'canvas-1',
                    mountedAt: 1,
                },
            },
        });

        syncVisibleWellCanvasInstance('canvas-2', ['canvas-1', 'canvas-2']);

        expect(usePlotInstanceStore.getState().instances['wc-1']?.canvasId).toBe('canvas-1');
    });

    it('rebinds a visible tab whose canvas is gone', () => {
        useWorkspaceStore.setState({
            workspaces: [{
                ...defaultWorkspaceState().workspaces[0],
                layout: {
                    global: {},
                    borders: [],
                    layout: {
                        type: 'row',
                        children: [{
                            type: 'tabset',
                            active: true,
                            selected: 0,
                            children: [{ type: 'tab', id: 'wc-1', component: 'well_canvas' }],
                        }],
                    },
                },
            }],
            activeWorkspaceId: defaultWorkspaceState().activeWorkspaceId,
        });
        usePlotInstanceStore.setState({
            hasHydrated: true,
            instances: {
                'wc-1': {
                    documentId: 'wc-1',
                    type: 'well_canvas',
                    config: {},
                    canvasId: 'canvas-deleted',
                    mountedAt: 1,
                },
            },
        });

        syncVisibleWellCanvasInstance('canvas-2', ['canvas-2']);

        expect(usePlotInstanceStore.getState().instances['wc-1']?.canvasId).toBe('canvas-2');
    });
});
