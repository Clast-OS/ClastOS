import { useCallback } from 'react';
import type { DeleteConfirm } from '../types';
import { useCanvasStore } from '../../../stores/canvasStore';

export function useProjectBrowserDeleteActions(setDeleteConfirm: (v: DeleteConfirm | null) => void, setSelectedNode: (v: string | null) => void, refreshProjectBrowser: () => void, wells: Array<{ datasets: Array<{ id: string; dataset_type: string }> }>) {
    const handleDelete = useCallback(async (confirm: DeleteConfirm) => {
        try {
            const port = await window.electronAPI.getBackendPort();
            let url = '';
            let body: BodyInit | undefined;
            if (confirm.type === 'well') url = `http://127.0.0.1:${port}/projects/wells/${confirm.id}`;
            else if (confirm.type === 'dataset') {
                const isZonation = wells.some(w => w.datasets.some(d => d.id === confirm.id && d.dataset_type === 'zonation'));
                url = isZonation 
                    ? `http://127.0.0.1:${port}/zones/datasets/${confirm.id}`
                    : `http://127.0.0.1:${port}/projects/datasets/${confirm.id}`;
                if (isZonation) {
                    setTimeout(() => {
                        const store = useCanvasStore.getState();
                        for (const canvas of store.canvases) {
                            for (const panel of canvas.panels) {
                                for (const track of panel.tracks) {
                                    if (track.trackType === 'zones' && track.zoneDatasetId === confirm.id) {
                                        store.removeTrack(canvas.canvasId, panel.panelId, track.trackId);
                                    }
                                }
                            }
                        }
                    }, 100);
                }
            }
            else if (confirm.type === 'curve') url = `http://127.0.0.1:${port}/projects/curves/${confirm.id}`;
            else if (confirm.type === 'shifttable') url = `http://127.0.0.1:${port}/depth-shift/tables/${confirm.id}`;
            else if (confirm.type === 'canvas') url = `http://127.0.0.1:${port}/canvases/${confirm.id}`;
            else if (confirm.type === 'workflow') url = `http://127.0.0.1:${port}/workflow/instances/${confirm.id}`;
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
            if (res.ok || res.status === 404) { setDeleteConfirm(null); setSelectedNode(null); refreshProjectBrowser(); if (res.status === 404) console.warn('[DELETE] already gone, refreshed browser'); }
            else {
                const errText = await res.text();
                console.error('[DELETE] error:', res.status, errText);
                alert(`Delete failed: ${errText}`);
            }
        } catch (err) { console.error('[DELETE] error:', err); }
    }, [setDeleteConfirm, setSelectedNode, refreshProjectBrowser]);

    return { handleDelete };
}
