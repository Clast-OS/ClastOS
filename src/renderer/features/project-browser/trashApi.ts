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

export const emptyTrash = async (): Promise<void> => {
    await fetchBackend('/projects/trash/empty', { method: 'POST' });
};
