import React from 'react';
import { formatDateTime } from './devSettingsTypes';
import { formatNumber } from './projectSettingsTypes';
import type { PwlsStatus as PwlsStatusType } from './devSettingsTypes';

interface PWLSStatusProps {
    pwlsStatus: PwlsStatusType | null;
}

export const PWLSStatus: React.FC<PWLSStatusProps> = ({ pwlsStatus }) => (
    <div className="space-y-2 font-jetbrains text-sm text-text-primary">
        <div>PWLS Properties: {formatNumber(pwlsStatus?.properties_count)}</div>
        <div>Aliases: {formatNumber(pwlsStatus?.aliases_count)}</div>
        <div>Display defaults: {formatNumber(pwlsStatus?.display_defaults_count)}</div>
        <div>Last synced: {formatDateTime(pwlsStatus?.last_synced ?? null)}</div>
    </div>
);
