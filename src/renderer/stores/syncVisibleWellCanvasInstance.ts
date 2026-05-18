import { getActiveWorkspaceTab } from '../components/activeWorkspaceTab';
import { usePlotInstanceStore } from './plotInstanceStore';
import { useWorkspaceStore } from './workspaceStore';

export function syncVisibleWellCanvasInstance(canvasId: string | null) {
    const workspace = useWorkspaceStore.getState();
    const layout = workspace.workspaces.find((item) => item.id === workspace.activeWorkspaceId)?.layout;
    const activeTab = getActiveWorkspaceTab(layout);
    if (activeTab?.component !== 'well_canvas') return;
    const current = usePlotInstanceStore.getState().instances[activeTab.documentId];
    if (!current || current.canvasId === canvasId) return;
    usePlotInstanceStore.getState().updateInstance(activeTab.documentId, { canvasId });
}
