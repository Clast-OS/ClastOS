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
            className="px-4 py-2 bg-[#21262D] hover:bg-[#30363D] disabled:text-[#64748B] border border-[#2D3748] rounded-[6px] text-sm font-medium text-[#F0F4F8] transition-colors"
        >
            Refresh
        </button>
        <button
            type="button"
            onClick={onSync}
            disabled={isSyncing}
            className="px-4 py-2 bg-[#3B82F6] hover:bg-[#2563EB] disabled:bg-[#21262D] disabled:text-[#64748B] rounded-[6px] text-sm font-medium text-white transition-colors"
        >
            {isSyncing ? 'Syncing...' : 'Sync Now'}
        </button>
    </div>
);
