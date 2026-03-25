import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Folder } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useProjectStore } from '../stores/projectStore';
import { useAuthStore } from '../stores/authStore';
import { useCanvasStore } from '../stores/canvasStore';
import EPSGDropdown from '../components/EPSGDropdown';

interface DisplayDefaultsResult {
    color_hex: string;
    scale_min: number | null;
    scale_max: number | null;
    scale_type: string;
    scale_reversed: boolean;
    track_width: number;
    overlay_group: string | null;
    display_name: string;
    pwls_property_id: string | null;
    quantity_type: string | null;
    palette: string[];
}

interface AutoLayoutTrack {
    curve_id: string;
    curve_name: string;
    color_hex: string;
    scale_min: number | null;
    scale_max: number | null;
    scale_type: string;
    scale_reversed: boolean;
}

interface AutoLayoutPanel {
    panel_name: string;
    overlay_group: string;
    tracks: AutoLayoutTrack[];
}

interface AutoLayoutResult {
    well_id: string;
    panels: AutoLayoutPanel[];
    unassigned: AutoLayoutTrack[];
}

interface PwlsStatus {
    properties_count: number;
    aliases_count: number;
    display_defaults_count: number;
    last_synced: string | null;
}

interface WellSummary {
    well_id: string;
    well_name: string;
}

const formatNumber = (value: number | null | undefined): string => {
    if (value === null || value === undefined) {
        return '-';
    }

    return new Intl.NumberFormat('en-US').format(value);
};

const formatScaleValue = (value: number | null | undefined): string => {
    if (value === null || value === undefined) {
        return 'auto';
    }

    return Number.isInteger(value) ? value.toString() : value.toString();
};

const formatScaleRange = (min: number | null | undefined, max: number | null | undefined): string => {
    return `${formatScaleValue(min)} - ${formatScaleValue(max)}`;
};

const formatDateTime = (value: string | null): string => {
    if (!value) {
        return 'Never';
    }

    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
        return value;
    }

    return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    }).format(parsed);
};

const ColorSwatch: React.FC<{ color: string }> = ({ color }) => (
    <span
        className="inline-block w-6 h-4 rounded-[2px] border border-[#2D3748] align-middle"
        style={{ backgroundColor: color }}
        aria-hidden="true"
    />
);

const DevPanel: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
    <div className="bg-[#161B22] border border-[#2D3748] rounded-[6px] p-5 space-y-4">
        <div className="text-sm font-semibold text-white font-inter">{title}</div>
        {children}
    </div>
);

const SettingsView: React.FC = () => {
    const { activeProject, setActiveProject, wells } = useProjectStore(useShallow((s) => ({ activeProject: s.activeProject, setActiveProject: s.setActiveProject, wells: s.wells })));
    const { activeWellId, activeWellName } = useCanvasStore(useShallow((s) => ({ activeWellId: s.activeWellId, activeWellName: s.activeWellName })));
    const user = useAuthStore((s) => s.user);
    const wellList = wells as WellSummary[];

    const [coordSystem, setCoordSystem] = useState(activeProject?.coordinate_system || 'EPSG:4326');
    const [homePath, setHomePath] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

    const [developerOpen, setDeveloperOpen] = useState(false);
    const [mnemonicInput, setMnemonicInput] = useState('');
    const [isCheckingDefaults, setIsCheckingDefaults] = useState(false);
    const [displayDefaultsResult, setDisplayDefaultsResult] = useState<DisplayDefaultsResult | null>(null);
    const [displayDefaultsError, setDisplayDefaultsError] = useState<string | null>(null);

    const [isRunningLayout, setIsRunningLayout] = useState(false);
    const [autoLayoutResult, setAutoLayoutResult] = useState<AutoLayoutResult | null>(null);
    const [autoLayoutError, setAutoLayoutError] = useState<string | null>(null);

    const [pwlsStatus, setPwlsStatus] = useState<PwlsStatus | null>(null);
    const [pwlsStatusError, setPwlsStatusError] = useState<string | null>(null);
    const [isLoadingPwlsStatus, setIsLoadingPwlsStatus] = useState(false);
    const [isSyncingPwls, setIsSyncingPwls] = useState(false);

    const hasUnknownCurveMatch = useMemo(
        () => !!displayDefaultsResult && !displayDefaultsResult.quantity_type && !displayDefaultsResult.pwls_property_id,
        [displayDefaultsResult]
    );

    useEffect(() => {
        const loadSettings = async () => {
            const path = await window.electronAPI.storeGet('projectsHomePath');
            if (path) setHomePath(path);
        };

        void loadSettings();
    }, []);

    useEffect(() => {
        if (activeProject) {
            setCoordSystem(activeProject.coordinate_system);
        }
    }, [activeProject]);

    useEffect(() => {
        if (!developerOpen) {
            return;
        }

        void fetchPwlsStatus();
    }, [developerOpen]);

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

    const handleChangeHomePath = async () => {
        const path = await window.electronAPI.openFolder();
        if (path) {
            await window.electronAPI.storeSet('projectsHomePath', path);
            setHomePath(path);
            setMessage({ text: 'Workspace home updated', type: 'success' });
        }
    };

    const handleClearRecent = async () => {
        if (confirm('Are you sure you want to clear the recent projects list?')) {
            await window.electronAPI.storeDelete('recentProjects');
            setMessage({ text: 'Recent projects list cleared', type: 'success' });
        }
    };

    const handleSave = async () => {
        if (!activeProject || !user) return;

        try {
            setIsSaving(true);
            setMessage(null);

            const port = await window.electronAPI.getBackendPort();
            const res = await fetch(`http://127.0.0.1:${port}/projects/settings`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    project_id: activeProject.project_id,
                    user_id: user.user_id,
                    coordinate_system: coordSystem,
                }),
            });

            if (!res.ok) {
                const data = await res.json() as { detail?: string };
                throw new Error(data.detail || 'Failed to update settings');
            }

            setActiveProject({
                ...activeProject,
                coordinate_system: coordSystem,
            });

            setMessage({ text: 'Settings updated successfully', type: 'success' });
        } catch (err: unknown) {
            setMessage({ text: err instanceof Error ? err.message : 'Failed to update settings', type: 'error' });
        } finally {
            setIsSaving(false);
        }
    };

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
        <div className="flex-1 overflow-y-auto p-12 bg-[#0F1117] animate-in fade-in duration-300">
            <div className="max-w-2xl mx-auto space-y-12">
                <div className="space-y-2">
                    <h1 className="text-3xl font-bold text-white font-inter">Settings</h1>
                    <p className="text-[#94A3B8]">Manage your project and application preferences.</p>
                </div>

                <section className="space-y-6">
                    <div className="flex items-center gap-3 border-b border-[#30363D] pb-3">
                        <span className="text-xl">📁</span>
                        <h2 className="text-lg font-semibold text-white font-inter">Project</h2>
                    </div>

                    <div className="space-y-6 bg-[#161B22] border border-[#30363D] rounded-lg p-6 shadow-sm">
                        <div className="max-w-md">
                            <EPSGDropdown
                                label="Coordinate System"
                                value={coordSystem}
                                onChange={setCoordSystem}
                            />
                        </div>

                        <div className="pt-4 flex items-center gap-4">
                            <button
                                onClick={handleSave}
                                disabled={isSaving || coordSystem === activeProject?.coordinate_system}
                                className={`px-4 py-2 rounded-[6px] text-sm font-medium transition-all shadow-lg ${coordSystem === activeProject?.coordinate_system
                                    ? 'bg-[#21262D] text-[#484F58] cursor-not-allowed border border-[#30363D]'
                                    : 'bg-[#3B82F6] hover:bg-[#2563EB] text-white shadow-[#3B82F6]/20'
                                    }`}
                            >
                                {isSaving ? 'Saving...' : 'Save Changes'}
                            </button>

                            {message && (
                                <span className={`text-sm ${message.type === 'success' ? 'text-green-400' : 'text-red-400'}`}>
                                    {message.text}
                                </span>
                            )}
                        </div>
                    </div>
                </section>

                <section className="space-y-6">
                    <div className="flex items-center gap-3 border-b border-[#30363D] pb-3">
                        <Folder className="w-5 h-5 text-[#3B82F6]" />
                        <h2 className="text-lg font-semibold text-white font-inter">Workspace</h2>
                    </div>

                    <div className="space-y-6 bg-[#161B22] border border-[#30363D] rounded-lg p-6 shadow-sm">
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-[#c9d1d9]">Projects Home Folder</label>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="text"
                                        value={homePath}
                                        readOnly
                                        className="flex-1 bg-[#0D1117] border border-[#30363D] rounded-lg px-4 py-2 text-sm text-[#F0F4F8] outline-none"
                                    />
                                    <button
                                        onClick={handleChangeHomePath}
                                        className="px-4 py-2 bg-[#21262D] hover:bg-[#30363D] border border-[#30363D] rounded-lg text-sm font-medium text-[#c9d1d9] transition-colors"
                                    >
                                        Change
                                    </button>
                                </div>
                                <p className="text-[#8B949E] text-[11px] italic">
                                    This folder is scanned for ClastOS projects on startup.
                                </p>
                            </div>

                            <div className="pt-4 border-t border-[#30363D]/50">
                                <button
                                    onClick={handleClearRecent}
                                    className="px-4 py-2 bg-[#161B22] hover:bg-[#EF4444]/10 border border-[#30363D] hover:border-[#EF4444]/50 rounded-lg text-sm font-medium text-[#EF4444] transition-all"
                                >
                                    Clear Recent Projects
                                </button>
                            </div>
                        </div>
                    </div>
                </section>

                <section className="space-y-6 opacity-50">
                    <div className="flex items-center gap-3 border-b border-[#30363D] pb-3">
                        <span className="text-xl">👤</span>
                        <h2 className="text-lg font-semibold text-white font-inter">User Profile</h2>
                    </div>
                    <p className="text-sm text-[#94A3B8] italic">Coming soon...</p>
                </section>

                <section className="space-y-4">
                    <button
                        type="button"
                        onClick={() => setDeveloperOpen((isOpen) => !isOpen)}
                        className="w-full flex items-center justify-between px-5 py-4 bg-[#0D1117] border border-[#2D3748] rounded-[6px] hover:border-[#3B82F6] transition-colors"
                    >
                        <div className="flex items-center gap-3">
                            {developerOpen ? <ChevronDown className="w-4 h-4 text-[#94A3B8]" /> : <ChevronRight className="w-4 h-4 text-[#94A3B8]" />}
                            <span className="text-base font-semibold text-white font-inter">Developer</span>
                            <span className="px-2 py-0.5 text-[10px] leading-none font-semibold text-white bg-[#7C3AED] rounded-[4px]">DEV</span>
                        </div>
                        <span className="text-[11px] text-[#64748B] font-jetbrains">{developerOpen ? 'Expanded' : 'Collapsed'}</span>
                    </button>

                    {developerOpen && (
                        <div className="space-y-4 bg-[#0D1117] border border-[#2D3748] rounded-[6px] p-4">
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

                            {activeProject && wellList.length > 0 && (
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
                            )}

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
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
};

export default SettingsView;
