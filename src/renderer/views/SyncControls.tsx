import React from 'react';

interface SyncControlsProps {
    onRefresh: () => void;
    onSync: () => void;
    isLoadingStatus: boolean;
    isSyncing: boolean;
}

export const SyncControls: React.FC<SyncControlsProps> = ({
    onRefresh,
    onSync,
    isLoadingStatus,
    isSyncing,
}) => (
    <div className="flex gap-2">
        <button
            type="button"
            onClick={onRefresh}
            disabled={isLoadingStatus}
            className="px-4 py-2 bg-elevated hover:bg-borderColor disabled:text-text-muted border border-borderColor rounded-[6px] text-sm font-medium text-text-primary transition-colors"
        >
            Refresh
        </button>
        <button
            type="button"
            onClick={onSync}
            disabled={isSyncing}
            className="px-4 py-2 bg-accentColor hover:bg-accent-hover disabled:bg-elevated disabled:text-text-muted rounded-[6px] text-sm font-medium text-white transition-colors"
        >
            {isSyncing ? 'Syncing...' : 'Sync Now'}
        </button>
    </div>
);
