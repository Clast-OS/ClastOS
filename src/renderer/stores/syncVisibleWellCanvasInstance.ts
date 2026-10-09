import { getActiveWorkspaceTab } from '../components/activeWorkspaceTab';
import { usePlotInstanceStore } from './plotInstanceStore';
import { useWorkspaceStore } from './workspaceStore';

export function syncVisibleWellCanvasInstance(canvasId: string | null, knownCanvasIds?: string[]) {
    const workspace = useWorkspaceStore.getState();
    const layout = workspace.workspaces.find((item) => item.id === workspace.activeWorkspaceId)?.layout;
    const activeTab = getActiveWorkspaceTab(layout);
    if (activeTab?.component !== 'well_canvas') return;
    const current = usePlotInstanceStore.getState().instances[activeTab.documentId];
    if (!current || current.canvasId === canvasId) return;
    // Never clobber a visible tab that is already bound to a live canvas.
    // Canvas switches go through openWellCanvasTab (new/focused tab) instead.
    if (current.canvasId && knownCanvasIds?.includes(current.canvasId)) return;
    usePlotInstanceStore.getState().updateInstance(activeTab.documentId, { canvasId });
}
