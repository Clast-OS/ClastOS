import { useCallback } from 'react';
import type { DeleteConfirm } from '../types';

export function useProjectBrowserDeleteActions(setDeleteConfirm: (v: DeleteConfirm | null) => void, setSelectedNode: (v: string | null) => void, refreshProjectBrowser: () => void) {
    const handleDelete = useCallback(async (confirm: DeleteConfirm) => {
        try {
            const port = await window.electronAPI.getBackendPort();
            let url = '';
            let body: BodyInit | undefined;
            if (confirm.type === 'well') url = `http://127.0.0.1:${port}/projects/wells/${confirm.id}`;
            else if (confirm.type === 'dataset') url = `http://127.0.0.1:${port}/projects/datasets/${confirm.id}`;
            else if (confirm.type === 'curve') url = `http://127.0.0.1:${port}/projects/curves/${confirm.id}`;
            else if (confirm.type === 'canvas') url = `http://127.0.0.1:${port}/canvases/${confirm.id}`;
            else if (confirm.type === 'top' && confirm.depth !== undefined) url = `http://127.0.0.1:${port}/text-curve-data/${confirm.id}/${confirm.depth}`;
            else if (confirm.type === 'zone' && confirm.datasetId) {
                const datasetRes = await fetch(`http://127.0.0.1:${port}/zones/datasets/${confirm.datasetId}`);
                if (!datasetRes.ok) throw new Error('Could not load the zonation dataset.');
                const dataset = await datasetRes.json();
                url = `http://127.0.0.1:${port}/zones/datasets/${confirm.datasetId}/edit`;
                body = JSON.stringify({
                    ops: [{ op: 'rename', slot_id: confirm.id, zone_name: null }],
                    base_seq: dataset.seq ?? 0,
                });
            }
            const res = await fetch(url, {
                method: confirm.type === 'zone' ? 'POST' : 'DELETE',
                body,
                headers: body ? { 'Content-Type': 'application/json' } : undefined,
            });
            if (res.ok) { setDeleteConfirm(null); setSelectedNode(null); refreshProjectBrowser(); }
        } catch (err) { console.error('[DELETE] error:', err); }
    }, [setDeleteConfirm, setSelectedNode, refreshProjectBrowser]);

    return { handleDelete };
}
