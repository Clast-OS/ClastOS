import React, { useEffect, useState } from 'react';
import {
    DevPanel,
    formatDateTime,
    formatNumber,
} from './settingsTypes';
import type { PwlsStatus } from './settingsTypes';

const DevPwlsSyncPanel: React.FC = () => {
    const [pwlsStatus, setPwlsStatus] = useState<PwlsStatus | null>(null);
    const [pwlsStatusError, setPwlsStatusError] = useState<string | null>(null);
    const [isLoadingPwlsStatus, setIsLoadingPwlsStatus] = useState(false);
    const [isSyncingPwls, setIsSyncingPwls] = useState(false);

    const fetchPwlsStatus = async () => {
        try {
            setIsLoadingPwlsStatus(true);
            setPwlsStatusError(null);

            const port = await window.electronAPI.getBackendPort();
            const response = await fetch(`http://127.0.0.1:${port}/admin/pwls-status`);
            if (!response.ok) {
                throw new Error('Failed to fetch PWLS status');
            }

            const data = await response.json() as PwlsStatus;
            setPwlsStatus(data);
        } catch (err: unknown) {
            setPwlsStatusError(err instanceof Error ? err.message : 'Failed to fetch PWLS status');
        } finally {
            setIsLoadingPwlsStatus(false);
        }
    };

    useEffect(() => {
        void fetchPwlsStatus();
    }, []);

    const handleSyncPwls = async () => {
        try {
            setIsSyncingPwls(true);
            setPwlsStatusError(null);

            const port = await window.electronAPI.getBackendPort();
            const response = await fetch(`http://127.0.0.1:${port}/admin/pwls-sync`, {
                method: 'POST',
            });
            if (!response.ok) {
                throw new Error('Failed to sync PWLS');
            }

            const data = await response.json() as PwlsStatus;
            setPwlsStatus(data);
        } catch (err: unknown) {
            setPwlsStatusError(err instanceof Error ? err.message : 'Failed to sync PWLS');
        } finally {
            setIsSyncingPwls(false);
        }
    };

    return (
        <DevPanel title="PWLS Sync">
            <div className="flex items-start justify-between gap-4">
                <div className="space-y-2 font-jetbrains text-sm text-[#E5E7EB]">
                    <div>PWLS Properties: {formatNumber(pwlsStatus?.properties_count)}</div>
                    <div>Aliases: {formatNumber(pwlsStatus?.aliases_count)}</div>
                    <div>Display defaults: {formatNumber(pwlsStatus?.display_defaults_count)}</div>
                    <div>Last synced: {formatDateTime(pwlsStatus?.last_synced ?? null)}</div>
                </div>
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={() => void fetchPwlsStatus()}
                        disabled={isLoadingPwlsStatus}
                        className="px-4 py-2 bg-[#21262D] hover:bg-[#30363D] disabled:text-[#64748B] border border-[#2D3748] rounded-[6px] text-sm font-medium text-[#F0F4F8] transition-colors"
                    >
                        Refresh
                    </button>
                    <button
                        type="button"
                        onClick={handleSyncPwls}
                        disabled={isSyncingPwls}
                        className="px-4 py-2 bg-[#3B82F6] hover:bg-[#2563EB] disabled:bg-[#21262D] disabled:text-[#64748B] rounded-[6px] text-sm font-medium text-white transition-colors"
                    >
                        {isSyncingPwls ? 'Syncing...' : 'Sync Now'}
                    </button>
                </div>
            </div>

            {pwlsStatusError && (
                <div className="text-sm text-red-400 font-jetbrains">{pwlsStatusError}</div>
            )}
        </DevPanel>
    );
};

export default DevPwlsSyncPanel;
