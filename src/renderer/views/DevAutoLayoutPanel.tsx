import React, { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useCanvasStore } from '../stores/canvasStore';
import {
    ColorSwatch,
    DevPanel,
    formatScaleRange,
} from './settingsTypes';
import type { AutoLayoutResult } from './settingsTypes';

const DevAutoLayoutPanel: React.FC = () => {
    const { activeWellId, activeWellName } = useCanvasStore(useShallow((s) => ({ activeWellId: s.activeWellId, activeWellName: s.activeWellName })));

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
            if (!response.ok) {
                throw new Error('Failed to run auto-layout');
            }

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
                <div className="text-xs text-[#94A3B8] font-inter">
                    {activeWellId
                        ? `Using active well: ${activeWellName ?? activeWellId}`
                        : 'Select a well in the project browser to test auto-layout.'}
                </div>
                <button
                    type="button"
                    onClick={handleRunAutoLayout}
                    disabled={isRunningLayout || !activeWellId}
                    className="px-4 py-2 bg-[#3B82F6] hover:bg-[#2563EB] disabled:bg-[#21262D] disabled:text-[#64748B] rounded-[6px] text-sm font-medium text-white transition-colors"
                >
                    {isRunningLayout ? 'Running...' : 'Run Auto-Layout'}
                </button>
            </div>

            {autoLayoutError && (
                <div className="text-sm text-red-400 font-jetbrains">{autoLayoutError}</div>
            )}

            {autoLayoutResult && (
                <div className="space-y-4 font-jetbrains text-sm text-[#E5E7EB]">
                    {autoLayoutResult.panels.map((panel, panelIndex) => (
                        <div key={`${panel.overlay_group}-${panelIndex}`} className="bg-[#0D1117] border border-[#2D3748] rounded-[6px] p-4">
                            <div className="text-white mb-3">Panel {panelIndex + 1}: {panel.panel_name}</div>
                            <div className="space-y-2 pl-4 border-l border-[#2D3748]">
                                {panel.tracks.map((track) => (
                                    <div key={track.curve_id} className="flex flex-wrap items-center gap-2 text-[#D1D5DB]">
                                        <span>{track.curve_name}</span>
                                        <ColorSwatch color={track.color_hex} />
                                        <span>{track.color_hex}</span>
                                        <span>{track.scale_type}</span>
                                        <span>{formatScaleRange(track.scale_min, track.scale_max)}</span>
                                        {track.scale_reversed && <span>reversed</span>}
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}

                    <div className="bg-[#0D1117] border border-[#2D3748] rounded-[6px] p-4">
                        <div className="text-white mb-3">Unassigned</div>
                        {autoLayoutResult.unassigned.length > 0 ? (
                            <div className="space-y-2 pl-4 border-l border-[#2D3748]">
                                {autoLayoutResult.unassigned.map((track) => (
                                    <div key={track.curve_id} className="flex flex-wrap items-center gap-2 text-[#D1D5DB]">
                                        <span>{track.curve_name}</span>
                                        <ColorSwatch color={track.color_hex} />
                                        <span>{track.color_hex}</span>
                                        <span>{track.scale_type}</span>
                                        <span>{formatScaleRange(track.scale_min, track.scale_max)}</span>
                                        {track.scale_reversed && <span>reversed</span>}
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="text-[#94A3B8]">None</div>
                        )}
                    </div>
                </div>
            )}
        </DevPanel>
    );
};

export default DevAutoLayoutPanel;
