import React, { useEffect, useState } from 'react';
import { DevPanel } from './devSettingsTypes';
import type { PwlsStatus } from './devSettingsTypes';
import { PWLSStatus } from './PWLSStatus';
import { SyncControls } from './SyncControls';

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
            if (!response.ok) throw new Error('Failed to fetch PWLS status');
            const data = await response.json() as PwlsStatus;
            setPwlsStatus(data);
        } catch (err: unknown) {
            setPwlsStatusError(err instanceof Error ? err.message : 'Failed to fetch PWLS status');
        } finally {
            setIsLoadingPwlsStatus(false);
        }
    };

    useEffect(() => { void fetchPwlsStatus(); }, []);

    const handleSyncPwls = async () => {
        try {
            setIsSyncingPwls(true);
            setPwlsStatusError(null);
            const port = await window.electronAPI.getBackendPort();
            const response = await fetch(`http://127.0.0.1:${port}/admin/pwls-sync`, { method: 'POST' });
            if (!response.ok) throw new Error('Failed to sync PWLS');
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
                <PWLSStatus pwlsStatus={pwlsStatus} />
                <SyncControls onRefresh={() => void fetchPwlsStatus()} onSync={handleSyncPwls} isLoadingStatus={isLoadingPwlsStatus} isSyncing={isSyncingPwls} />
            </div>
            {pwlsStatusError && <div className="text-sm text-red-400 font-jetbrains">{pwlsStatusError}</div>}
        </DevPanel>
    );
};

export default DevPwlsSyncPanel;
