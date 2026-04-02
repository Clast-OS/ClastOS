import { useCallback } from 'react';
import type { DeleteConfirm } from '../types';

export function useProjectBrowserDeleteActions(setDeleteConfirm: (v: DeleteConfirm | null) => void, setSelectedNode: (v: string | null) => void, refreshProjectBrowser: () => void) {
    const handleDelete = useCallback(async (confirm: DeleteConfirm) => {
        try {
            const port = await window.electronAPI.getBackendPort();
            let url = '';
            if (confirm.type === 'well') url = `http://127.0.0.1:${port}/projects/wells/${confirm.id}`;
            else if (confirm.type === 'dataset') url = `http://127.0.0.1:${port}/projects/datasets/${confirm.id}`;
            else if (confirm.type === 'curve') url = `http://127.0.0.1:${port}/projects/curves/${confirm.id}`;
            else if (confirm.type === 'canvas') url = `http://127.0.0.1:${port}/canvases/${confirm.id}`;
            else if (confirm.type === 'top' && confirm.depth !== undefined) url = `http://127.0.0.1:${port}/text-curve-data/${confirm.id}/${confirm.depth}`;
            const res = await fetch(url, { method: 'DELETE' });
            if (res.ok) { setDeleteConfirm(null); setSelectedNode(null); refreshProjectBrowser(); }
        } catch (err) { console.error('[DELETE] error:', err); }
    }, [setDeleteConfirm, setSelectedNode, refreshProjectBrowser]);

    return { handleDelete };
}
