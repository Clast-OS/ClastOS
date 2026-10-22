import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, RotateCcw, Trash2 } from 'lucide-react';
import { BackendRequestError } from '../../../lib/backendClient';
import type { TrashItem } from '../types';
import { emptyTrash, getTrashItems, restoreTrashItem } from '../trashApi';

interface Props {
    activeProjectId?: string;
    refreshToken: number;
    onRestored: () => void;
}

const TrashSection: React.FC<Props> = ({ activeProjectId, refreshToken, onRestored }) => {
    const [expanded, setExpanded] = useState(false);
    const [items, setItems] = useState<TrashItem[]>([]);
    const [message, setMessage] = useState<string | null>(null);
    const load = useCallback(async () => {
        if (!activeProjectId) {
            setItems([]);
            return;
        }
        try {
            setItems(await getTrashItems());
        } catch {
            setItems([]);
        }
    }, [activeProjectId]);

    useEffect(() => { void load(); }, [load, refreshToken]);

    const restore = useCallback(async (item: TrashItem) => {
        await restoreTrashItem(item);
        setMessage(`Restored ${item.name}`);
        await load();
        onRestored();
    }, [load, onRestored]);

    const empty = useCallback(async () => {
        try {
            const purged = await emptyTrash();
            const retained = purged.retained;
            const retainedNote = retained && retained.wells + retained.datasets + retained.curves > 0
                ? ` — retained (still referenced by active curves): ${retained.wells} well(s),`
                    + ` ${retained.datasets} dataset(s), ${retained.curves} curve(s)`
                : '';
            setMessage(`Purged ${purged.wells} wells, ${purged.datasets} datasets, ${purged.curves} curves${retainedNote}`);
            await load();
            onRestored();
        } catch (error) {
            const fallback = 'Empty Trash failed.';
            setMessage(error instanceof BackendRequestError ? error.message : fallback);
        }
    }, [load, onRestored]);
    const labelFor = (item: TrashItem) => item.type === 'dataset' && item.child_count !== undefined
        ? `${item.type} · ${item.child_count} curves`
        : item.type;

    return (
        <div className="border-t border-elevated py-1">
            <button onClick={() => setExpanded(!expanded)} className="flex h-[28px] w-full items-center px-2 text-left hover:bg-surface">
                {expanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
                <Trash2 size={14} className="ml-1 mr-2 text-text-muted" />
                <span className="text-[12px] font-inter text-text-secondary">Trash</span>
                <span className="ml-auto font-mono text-[10px] text-text-muted">{items.length}</span>
            </button>
            {expanded && (
                <div className="px-2 pb-2">
                    <button onClick={empty} className="mb-1 text-[10px] text-text-muted hover:text-text-primary">Empty Trash</button>
                    {message && <div className="mb-1 text-[10px] text-text-secondary">{message}</div>}
                    {items.length === 0 && <div className="px-2 py-2 text-[10px] italic text-text-disabled">Trash is empty</div>}
                    {items.map((item) => (
                        <div key={`${item.type}-${item.id}`} className="flex items-center gap-1 rounded-[6px] px-2 py-1 hover:bg-surface">
                            <div className="min-w-0 flex-1">
                                <div className="truncate text-[11px] text-text-primary">{item.name}</div>
                                <div className="truncate text-[9px] text-text-muted">{item.parent ?? 'Project'} · {labelFor(item)}</div>
                            </div>
                            <button title="Restore" onClick={() => void restore(item)} className="text-text-muted hover:text-accentColor">
                                <RotateCcw size={12} />
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default React.memo(TrashSection);
