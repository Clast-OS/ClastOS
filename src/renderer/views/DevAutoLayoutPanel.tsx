import React, { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useCanvasStore } from '../stores/canvasStore';
import { DevPanel } from './devSettingsTypes';
import type { AutoLayoutResult } from './projectSettingsTypes';
import { AutoLayoutResults } from './AutoLayoutResults';

const DevAutoLayoutPanel: React.FC = () => {
    const { activeWellId, activeWellName } = useCanvasStore(
        useShallow((s) => ({ activeWellId: s.activeWellId, activeWellName: s.activeWellName })),
    );

    const [isRunningLayout, setIsRunningLayout] = useState(false);
    const [autoLayoutResult, setAutoLayoutResult] = useState<AutoLayoutResult | null>(null);
    const [autoLayoutError, setAutoLayoutError] = useState<string | null>(null);

    const handleRunAutoLayout = async () => {
        if (!activeWellId) {
            setAutoLayoutError('Select a well in the project browser first');
            setAutoLayoutResult(null);
            return;
        }

        try {
            setIsRunningLayout(true);
            setAutoLayoutError(null);

            const port = await window.electronAPI.getBackendPort();
            const response = await fetch(`http://127.0.0.1:${port}/wells/${activeWellId}/auto-layout`);
            if (!response.ok) throw new Error('Failed to run auto-layout');

            const data = await response.json() as AutoLayoutResult;
            setAutoLayoutResult(data);
        } catch (err: unknown) {
            setAutoLayoutResult(null);
            setAutoLayoutError(err instanceof Error ? err.message : 'Failed to run auto-layout');
        } finally {
            setIsRunningLayout(false);
        }
    };

    return (
        <DevPanel title="Auto-Layout Preview">
            <div className="flex items-center justify-between gap-4">
                <div className="text-xs text-text-secondary font-inter">
                    {activeWellId
                        ? `Using active well: ${activeWellName ?? activeWellId}`
                        : 'Select a well in the project browser to test auto-layout.'}
                </div>
                <button
                    type="button"
                    onClick={handleRunAutoLayout}
                    disabled={isRunningLayout || !activeWellId}
                    className="px-4 py-2 bg-accentColor hover:bg-accent-hover disabled:bg-elevated disabled:text-text-muted rounded-[6px] text-sm font-medium text-white transition-colors"
                >
                    {isRunningLayout ? 'Running...' : 'Run Auto-Layout'}
                </button>
            </div>

            {autoLayoutError && (
                <div className="text-sm text-red-400 font-jetbrains">{autoLayoutError}</div>
            )}

            {autoLayoutResult && <AutoLayoutResults result={autoLayoutResult} />}
        </DevPanel>
    );
};

export default DevAutoLayoutPanel;
