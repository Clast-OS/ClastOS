import React, { useMemo, useState } from 'react';
import { DevPanel } from './devSettingsTypes';
import type { DisplayDefaultsResult } from './devSettingsTypes';
import { CurveDefaultsForm } from './CurveDefaultsForm';
import { DisplayPreview } from './DisplayPreview';

const DevCurveDefaultsPanel: React.FC = () => {
    const [mnemonicInput, setMnemonicInput] = useState('');
    const [isCheckingDefaults, setIsCheckingDefaults] = useState(false);
    const [displayDefaultsResult, setDisplayDefaultsResult] = useState<DisplayDefaultsResult | null>(null);
    const [displayDefaultsError, setDisplayDefaultsError] = useState<string | null>(null);

    const hasUnknownCurveMatch = useMemo(
        () => !!displayDefaultsResult && !displayDefaultsResult.quantity_type && !displayDefaultsResult.pwls_property_id,
        [displayDefaultsResult]
    );

    const handleCheckDisplayDefaults = async () => {
        const mnemonic = mnemonicInput.trim().toUpperCase();
        if (!mnemonic) {
            setDisplayDefaultsError('Enter a curve mnemonic first');
            setDisplayDefaultsResult(null);
            return;
        }

        try {
            setIsCheckingDefaults(true);
            setDisplayDefaultsError(null);
            const port = await window.electronAPI.getBackendPort();
            const response = await fetch(`http://127.0.0.1:${port}/curves/display-defaults`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ curve_name: mnemonic, existing_colors: [] }),
            });
            if (!response.ok) throw new Error('Failed to check display defaults');
            const data = await response.json() as DisplayDefaultsResult;
            setDisplayDefaultsResult(data);
        } catch (err: unknown) {
            setDisplayDefaultsResult(null);
            setDisplayDefaultsError(err instanceof Error ? err.message : 'Failed to check display defaults');
        } finally {
            setIsCheckingDefaults(false);
        }
    };

    return (
        <DevPanel title="Curve Display Defaults">
            <CurveDefaultsForm mnemonicInput={mnemonicInput} onMnemonicChange={setMnemonicInput} onCheck={handleCheckDisplayDefaults} isLoading={isCheckingDefaults} />
            {displayDefaultsError && <div className="text-sm text-red-400 font-jetbrains">{displayDefaultsError}</div>}
            {hasUnknownCurveMatch && <div className="text-sm text-amber-300 font-jetbrains">Warning: Unknown curve - no PWLS match found</div>}
            {displayDefaultsResult && !hasUnknownCurveMatch && <DisplayPreview displayDefaultsResult={displayDefaultsResult} mnemonicInput={mnemonicInput} />}
        </DevPanel>
    );
};

export default DevCurveDefaultsPanel;
