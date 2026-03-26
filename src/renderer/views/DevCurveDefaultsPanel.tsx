import React, { useMemo, useState } from 'react';
import {
    ColorSwatch,
    DevPanel,
    formatScaleRange,
} from './settingsTypes';
import type { DisplayDefaultsResult } from './settingsTypes';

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

            if (!response.ok) {
                throw new Error('Failed to check display defaults');
            }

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
            <div className="space-y-3">
                <label className="block text-xs text-[#94A3B8] font-inter">Curve mnemonic</label>
                <div className="flex items-center gap-2">
                    <input
                        type="text"
                        value={mnemonicInput}
                        onChange={(event) => setMnemonicInput(event.target.value.toUpperCase())}
                        placeholder="e.g. GR, RHOB, RDEP, NPHI"
                        className="flex-1 bg-[#0D1117] border border-[#2D3748] rounded-[6px] px-3 py-2 text-sm text-[#F0F4F8] outline-none font-jetbrains"
                    />
                    <button
                        type="button"
                        onClick={handleCheckDisplayDefaults}
                        disabled={isCheckingDefaults}
                        className="px-4 py-2 bg-[#3B82F6] hover:bg-[#2563EB] disabled:bg-[#21262D] disabled:text-[#64748B] rounded-[6px] text-sm font-medium text-white transition-colors"
                    >
                        {isCheckingDefaults ? 'Checking...' : 'Check'}
                    </button>
                </div>
            </div>

            {displayDefaultsError && (
                <div className="text-sm text-red-400 font-jetbrains">{displayDefaultsError}</div>
            )}

            {hasUnknownCurveMatch && (
                <div className="text-sm text-amber-300 font-jetbrains">Warning: Unknown curve - no PWLS match found</div>
            )}

            {displayDefaultsResult && !hasUnknownCurveMatch && (
                <div className="bg-[#0D1117] border border-[#2D3748] rounded-[6px] p-4 space-y-2 font-jetbrains text-sm text-[#E5E7EB]">
                    <div className="font-semibold text-white">{mnemonicInput.trim().toUpperCase()} -&gt; {displayDefaultsResult.display_name}</div>
                    <div className="flex items-center gap-2">
                        <ColorSwatch color={displayDefaultsResult.color_hex} />
                        <span>Color: {displayDefaultsResult.color_hex}</span>
                    </div>
                    <div>Scale: {formatScaleRange(displayDefaultsResult.scale_min, displayDefaultsResult.scale_max)} ({displayDefaultsResult.scale_type})</div>
                    <div>Reversed: {displayDefaultsResult.scale_reversed ? 'Yes' : 'No'}</div>
                    <div>Track width: {displayDefaultsResult.track_width}</div>
                    <div>Overlay group: {displayDefaultsResult.overlay_group ?? '-'}</div>
                    <div>PWLS ID: {displayDefaultsResult.pwls_property_id ?? '-'}</div>
                </div>
            )}
        </DevPanel>
    );
};

export default DevCurveDefaultsPanel;
