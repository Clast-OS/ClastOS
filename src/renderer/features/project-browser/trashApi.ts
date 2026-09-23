import { fetchBackendJson, fetchBackend } from '../../lib/backendClient';
import type { TrashItem } from './types';

export const getTrashItems = async (): Promise<TrashItem[]> => {
    const data = await fetchBackendJson<{ items?: TrashItem[] }>('/projects/trash');
    return data.items ?? [];
};

export const restoreTrashItem = async (item: TrashItem): Promise<void> => {
    await fetchBackend(`/projects/trash/${item.type}/${item.id}/restore`, {
        method: 'POST',
    });
};

export interface EmptyTrashResult {
    wells: number;
    datasets: number;
    curves: number;
    data_rows: number;
    retained?: { wells: number; datasets: number; curves: number };
}

export const emptyTrash = async (): Promise<EmptyTrashResult> => {
    const data = await fetchBackendJson<{ purged?: EmptyTrashResult }>('/projects/trash/empty', { method: 'POST' });
    return data.purged ?? { wells: 0, datasets: 0, curves: 0, data_rows: 0 };
};
