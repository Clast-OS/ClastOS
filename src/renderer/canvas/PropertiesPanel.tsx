import React from 'react';
import { ArrowLeftToLine } from 'lucide-react';
import type { CurveData, CurveOnTrack, Track } from './models';
import {
    CURVE_PRESETS,
    getRecommendedCurvePresetId,
    type CurvePresetId,
} from './curvePresets';

interface CurveMetadata {
    datasetName?: string;
    pointCount?: number;
    depthFrom?: number;
    depthTo?: number;
}

export interface ProjectCurveInspector {
    curveName: string;
    curveId: string;
    wellId: string;
    wellName: string;
    unit: string;
    datasetName?: string;
    pointCount?: number;
    depthFrom?: number;
    depthTo?: number;
    minValue?: number | null;
    maxValue?: number | null;
    meanValue?: number | null;
    statsLoading?: boolean;
    category?: string;
}

export interface ProjectDatasetInspector {
    datasetId: string;
    datasetName: string;
    wellId: string;
    wellName: string;
    curveCount: number;
}

export interface ProjectWellInspector {
    wellId: string;
    wellName: string;
    datasetCount: number;
    curveCount: number;
    unitSystem?: 'ft' | 'm';
}

interface PropertiesPanelProps {
    curve: CurveOnTrack | null;
    track: Track | null;
    curveData: CurveData | null;
    subItem?: 'curve' | 'shading' | null;
    curveMetadata: CurveMetadata | null;
    projectCurve?: ProjectCurveInspector | null;
    projectDataset?: ProjectDatasetInspector | null;
    projectWell?: ProjectWellInspector | null;
    onClose: () => void;
    onUpdateCurve: (updates: Partial<CurveOnTrack>) => void;
    onUpdateTrack: (updates: Partial<Track>) => void;
    onApplyPreset: (presetId: CurvePresetId) => void;
    onRemoveCurve: () => void;
    onRemoveTrack: () => void;
    onMoveTrackLeft?: () => void;
    onMoveTrackRight?: () => void;
    onSetTrackScaleType?: (scaleType: 'linear' | 'log') => void;
    onReorderCurve?: (direction: -1 | 1) => void;
    curveIndex?: number;
    totalCurves?: number;
}

const PRESET_COLORS = ['#10B981', '#F59E0B', '#3B82F6', '#EF4444', '#F97316', '#EAB308', '#8B5CF6', '#94A3B8'];
const PX_PER_CM = 37.8;

const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
    curve,
    track,
    curveData,
    curveMetadata,
    projectCurve,
    projectDataset,
    projectWell,
    subItem,
    onClose,
    onUpdateCurve,
    onUpdateTrack,
    onApplyPreset,
    onRemoveCurve,
    onRemoveTrack,
    onMoveTrackLeft,
    onMoveTrackRight,
    onSetTrackScaleType,
    onReorderCurve,
    curveIndex,
    totalCurves,
}) => {
    if (!curve && !track && !projectCurve && !projectDataset && !projectWell) {
        return null;
    }

    const recommendedPresetId = curve ? getRecommendedCurvePresetId(curve.curveName) : null;
    const safeOpacity = curve ? (Number.isFinite(curve.opacity) ? curve.opacity : 1) : 1;
    const safeScaleMin = curve ? (Number.isFinite(curve.scaleMin) ? curve.scaleMin : 0) : 0;
    const safeScaleMax = curve ? (Number.isFinite(curve.scaleMax) ? curve.scaleMax : 1) : 1;
    const gridConfig = track?.grid ?? { vertical: 'major', horizontal: true };
    const trackScaleType = track?.curves.some((item: CurveOnTrack) => item.scaleType === 'log') ? 'log' : 'linear';

    const handleScaleMinChange = (rawValue: string) => {
        const parsedValue = Number.parseFloat(rawValue);
        if (Number.isFinite(parsedValue)) {
            onUpdateCurve({ scaleMin: parsedValue });
        }
    };

    const handleScaleMaxChange = (rawValue: string) => {
        const parsedValue = Number.parseFloat(rawValue);
        if (Number.isFinite(parsedValue)) {
            onUpdateCurve({ scaleMax: parsedValue });
        }
    };

    return (
        <div className="absolute inset-y-0 right-0 w-[320px] bg-[#0D1117]/95 border-l border-[#2D3748] backdrop-blur-sm z-20 overflow-y-auto">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#2D3748]">
                <div className="text-white font-semibold font-inter">
                    {curve && subItem === 'shading' ? `${curve.fill?.displayName ?? 'Shading'} Properties` : curve ? `${curve.displayName ?? curve.curveName} Properties` : (projectCurve ? `${projectCurve.curveName} Properties` : (projectDataset ? `${projectDataset.datasetName} Properties` : (projectWell ? `${projectWell.wellName} Properties` : 'Track Properties')))}
                </div>
                <button type="button" onClick={onClose} className="text-[#94A3B8] hover:text-white">
                    Close
                </button>
            </div>

            {!curve && !track && projectCurve && (
                <div className="p-4 space-y-6">
                    <section className="space-y-2">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Identity</div>
                        <div className="font-jetbrains text-sm text-[#E5E7EB] space-y-1">
                            <div>Name: {projectCurve.curveName}</div>
                            <div>Well: {projectCurve.wellName}</div>
                            <div>Dataset: {projectCurve.datasetName ?? '-'}</div>
                            <div>Unit: {projectCurve.unit ?? '-'}</div>
                            <div>Points: {projectCurve.pointCount ?? '-'}</div>
                            <div>
                                Depth: {projectCurve.depthFrom ?? '-'} - {projectCurve.depthTo ?? '-'}
                            </div>
                            <div>Category: {projectCurve.category ?? '-'}</div>
                        </div>
                    </section>
                    <section className="space-y-2">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Statistics</div>
                        {projectCurve.statsLoading ? (
                            <div className="space-y-2">
                                <div className="h-3 w-32 rounded-[6px] bg-[#1F2937] animate-pulse" />
                                <div className="h-3 w-28 rounded-[6px] bg-[#1F2937] animate-pulse" />
                                <div className="h-3 w-36 rounded-[6px] bg-[#1F2937] animate-pulse" />
                            </div>
                        ) : (
                            <div className="font-jetbrains text-sm text-[#E5E7EB] space-y-1">
                                <div>Min: {projectCurve.minValue ?? '-'}</div>
                                <div>Max: {projectCurve.maxValue ?? '-'}</div>
                                <div>Mean: {projectCurve.meanValue ?? '-'}</div>
                            </div>
                        )}
                    </section>
                </div>
            )}

            {!curve && !track && projectDataset && (
                <div className="p-4 space-y-6">
                    <section className="space-y-2">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Dataset</div>
                        <div className="font-jetbrains text-sm text-[#E5E7EB] space-y-1">
                            <div>Name: {projectDataset.datasetName}</div>
                            <div>Well: {projectDataset.wellName}</div>
                            <div>Curves: {projectDataset.curveCount}</div>
                        </div>
                    </section>
                </div>
            )}

            {!curve && !track && projectWell && (
                <div className="p-4 space-y-6">
                    <section className="space-y-2">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Well</div>
                        <div className="font-jetbrains text-sm text-[#E5E7EB] space-y-1">
                            <div>Name: {projectWell.wellName}</div>
                            <div>Datasets: {projectWell.datasetCount}</div>
                            <div>Curves: {projectWell.curveCount}</div>
                            <div>Unit system: {projectWell.unitSystem ?? '-'}</div>
                        </div>
                    </section>
                </div>
            )}

            {curve && subItem !== 'shading' && (
                <div className="p-4 space-y-6">
                    <section className="space-y-2">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Identity</div>
                        <div className="font-jetbrains text-sm text-[#E5E7EB] space-y-2">
                            <div className="flex flex-col gap-1">
                                <span className="text-[#94A3B8] text-[11px] font-inter">Display Name</span>
                                <input
                                    value={curve.displayName ?? curve.curveName}
                                    placeholder={curve.curveName}
                                    onChange={(event) => onUpdateCurve({ displayName: event.target.value })}
                                    className="bg-[#161B22] border border-[#2D3748] rounded-[6px] px-2 py-1 w-full"
                                />
                            </div>
                            <div className="pt-1">Original Name: {curve.curveName}</div>
                            <div>Source: {curveMetadata?.datasetName ?? curve.wellName}</div>
                            <div>Unit: {curve.unit ?? '-'}</div>
                            <div>Points: {curveMetadata?.pointCount ?? curveData?.pointCount ?? '-'}</div>
                            <div>
                                Depth: {curveMetadata?.depthFrom ?? curveData?.depthFrom ?? '-'} - {curveMetadata?.depthTo ?? curveData?.depthTo ?? '-'}
                            </div>
                        </div>
                    </section>

                    <section className="space-y-3">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Display</div>
                        <div className="space-y-3 font-jetbrains text-sm text-[#E5E7EB]">
                            <div className="flex items-center gap-2">
                                <input
                                    type="color"
                                    value={curve.color ?? '#10B981'}
                                    onChange={(event) => onUpdateCurve({ color: event.target.value })}
                                    className="w-8 h-8 rounded-[6px] border border-[#2D3748] bg-transparent cursor-pointer p-0"
                                />
                                <input
                                    value={curve.color ?? ''}
                                    onChange={(event) => onUpdateCurve({ color: event.target.value })}
                                    className="flex-1 bg-[#161B22] border border-[#2D3748] rounded-[6px] px-3 py-2"
                                />
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {PRESET_COLORS.map((color) => (
                                    <button
                                        key={color}
                                        type="button"
                                        onClick={() => onUpdateCurve({ color })}
                                        className="w-6 h-6 rounded-[6px] border border-[#2D3748]"
                                        style={{ backgroundColor: color }}
                                    />
                                ))}
                            </div>
                            <div className="flex items-center gap-2">
                                <span>Line width</span>
                                {[1, 2, 3].map((lineWidth) => (
                                    <button
                                        key={lineWidth}
                                        type="button"
                                        onClick={() => onUpdateCurve({ lineWidth: lineWidth as 1 | 2 | 3 })}
                                        className={`px-3 py-1 rounded-[6px] border ${curve.lineWidth === lineWidth ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8]'}`}
                                    >
                                        {lineWidth}
                                    </button>
                                ))}
                            </div>
                            <div>
                                <label className="block mb-1">Opacity {Math.round(safeOpacity * 100)}%</label>
                                <input
                                    type="range"
                                    min="0.05"
                                    max="1"
                                    step="0.05"
                                    value={safeOpacity}
                                    onChange={(event) => {
                                        const parsedValue = Number.parseFloat(event.target.value);
                                        if (Number.isFinite(parsedValue)) {
                                            onUpdateCurve({ opacity: parsedValue });
                                        }
                                    }}
                                    className="w-full"
                                />
                            </div>
                        </div>
                    </section>

                    <section className="space-y-3">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Scale</div>
                        <div className="space-y-3 font-jetbrains text-sm text-[#E5E7EB]">
                            <select
                                value={curve.scaleType}
                                onChange={(event) => onUpdateCurve({ scaleType: event.target.value as 'linear' | 'log' })}
                                className="w-full bg-[#161B22] border border-[#2D3748] rounded-[6px] px-3 py-2"
                            >
                                <option value="linear">Linear</option>
                                <option value="log">Log</option>
                            </select>
                            <div className="grid grid-cols-2 gap-2">
                                <input
                                    type="number"
                                    value={safeScaleMin}
                                    onChange={(event) => handleScaleMinChange(event.target.value)}
                                    className="bg-[#161B22] border border-[#2D3748] rounded-[6px] px-3 py-2"
                                />
                                <input
                                    type="number"
                                    value={safeScaleMax}
                                    onChange={(event) => handleScaleMaxChange(event.target.value)}
                                    className="bg-[#161B22] border border-[#2D3748] rounded-[6px] px-3 py-2"
                                />
                            </div>
                            <label className="flex items-center gap-2">
                                <input
                                    type="checkbox"
                                    checked={curve.scaleReversed}
                                    onChange={(event) => onUpdateCurve({ scaleReversed: event.target.checked })}
                                />
                                <span>Reversed</span>
                            </label>
                            <div className="pt-1">
                                <div className="text-[11px] text-[#94A3B8] font-inter mb-2">Preset packs</div>
                                <div className="flex flex-wrap gap-2">
                                    {CURVE_PRESETS.map((preset) => (
                                        <button
                                            key={preset.id}
                                            type="button"
                                            onClick={() => onApplyPreset(preset.id)}
                                            className={`px-2 py-1 rounded-[6px] border text-[11px] font-inter ${preset.id === recommendedPresetId ? 'border-[#3B82F6] text-white bg-[#1D4ED8]/20' : 'border-[#2D3748] text-[#94A3B8] hover:text-white'}`}
                                        >
                                            {preset.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </section>

                    <section className="space-y-3">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Text Properties</div>
                        <div className="space-y-3 font-jetbrains text-sm text-[#E5E7EB]">
                            <div className="flex items-center gap-2">
                                <span className="text-[11px] text-[#94A3B8] font-inter w-14">Size</span>
                                <select
                                    value={curve.labelFontSize ?? 11}
                                    onChange={(event) => onUpdateCurve({ labelFontSize: Number.parseInt(event.target.value, 10) })}
                                    className="flex-1 bg-[#161B22] border border-[#2D3748] rounded-[6px] px-2 py-1"
                                >
                                    <option value={9}>9</option>
                                    <option value={10}>10</option>
                                    <option value={11}>11</option>
                                    <option value={12}>12</option>
                                    <option value={13}>13</option>
                                    <option value={14}>14</option>
                                </select>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-[11px] text-[#94A3B8] font-inter w-14">Weight</span>
                                <div className="flex gap-1">
                                    <button type="button" onClick={() => onUpdateCurve({ labelFontWeight: 'normal' })} className={`px-3 py-1 rounded-[6px] border text-xs ${curve.labelFontWeight !== 'bold' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8]'}`}>Normal</button>
                                    <button type="button" onClick={() => onUpdateCurve({ labelFontWeight: 'bold' })} className={`px-3 py-1 rounded-[6px] border text-xs ${curve.labelFontWeight === 'bold' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8]'}`}>Bold</button>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-[11px] text-[#94A3B8] font-inter w-14">Style</span>
                                <div className="flex gap-1">
                                    <button type="button" onClick={() => onUpdateCurve({ labelFontStyle: 'normal' })} className={`px-3 py-1 rounded-[6px] border text-xs ${curve.labelFontStyle !== 'italic' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8]'}`}>Normal</button>
                                    <button type="button" onClick={() => onUpdateCurve({ labelFontStyle: 'italic' })} className={`px-3 py-1 rounded-[6px] border text-xs ${curve.labelFontStyle === 'italic' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8]'}`}>Italic</button>
                                </div>
                            </div>
                        </div>
                    </section>

                    <section className="space-y-2">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Data Quality</div>
                        <div className="font-jetbrains text-sm text-[#E5E7EB] space-y-1">
                            <div>Valid: {(curveData?.pointCount ?? 0) - (curveData?.nullCount ?? 0)}</div>
                            <div>Null: {curveData?.nullCount ?? 0}</div>
                            <div>Suspect: {curveData?.qualityFlags.filter((flag) => flag === 1).length ?? 0}</div>
                        </div>
                    </section>

                    <section className="space-y-2">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Render Order</div>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                disabled={curveIndex === 0}
                                onClick={() => onReorderCurve?.(-1)}
                                className="px-3 py-2 rounded-[6px] border border-[#2D3748] text-[#94A3B8] hover:text-white disabled:opacity-30 font-inter text-xs flex items-center justify-center gap-2"
                            >
                                <ArrowLeftToLine size={14} className="rotate-90" />
                                Up
                            </button>
                            <button
                                type="button"
                                disabled={curveIndex === (totalCurves ?? 1) - 1}
                                onClick={() => onReorderCurve?.(1)}
                                className="px-3 py-2 rounded-[6px] border border-[#2D3748] text-[#94A3B8] hover:text-white disabled:opacity-30 font-inter text-xs flex items-center justify-center gap-2"
                            >
                                <ArrowLeftToLine size={14} className="-rotate-90" />
                                Down
                            </button>
                        </div>
                    </section>

                    <section className="space-y-2">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Actions</div>
                        <button
                            type="button"
                            onClick={onRemoveCurve}
                            className="w-full px-3 py-2 bg-[#161B22] border border-[#2D3748] rounded-[6px] text-left text-[#FCA5A5] font-inter"
                        >
                            Remove from track
                        </button>
                    </section>
                </div>
            )}

            {curve && subItem === 'shading' && curve.fill && curve.fill.mode !== 'none' && (
                <div className="p-4 space-y-6">
                    <section className="space-y-3">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Identity</div>
                        <div className="font-jetbrains text-sm text-[#E5E7EB] space-y-2">
                            <div className="flex flex-col gap-1">
                                <span className="text-[#94A3B8] text-[11px] font-inter">Display Name</span>
                                <input
                                    value={curve.fill.displayName ?? ''}
                                    placeholder="Auto"
                                    onChange={(event) => {
                                        if (!curve.fill) return;
                                        onUpdateCurve({
                                            fill: {
                                                ...curve.fill,
                                                displayName: event.target.value || undefined,
                                            },
                                        });
                                    }}
                                    className="bg-[#161B22] border border-[#2D3748] rounded-[6px] px-2 py-1 w-full"
                                />
                            </div>
                            <div className="pt-1">Type: {curve.fill.mode === 'between' ? 'Between Curves' : 'Reference Baseline'}</div>
                        </div>
                    </section>

                    <section className="space-y-4">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Left Color</div>
                        <div className="space-y-3 font-jetbrains text-sm text-[#E5E7EB]">
                            <div className="flex items-center gap-2">
                                <input
                                    type="color"
                                    value={curve.fill.positiveColor ?? curve.fill.color ?? curve.color}
                                    onChange={(event) => {
                                        if (!curve.fill) return;
                                        onUpdateCurve({ fill: { ...curve.fill, positiveColor: event.target.value, color: event.target.value } });
                                    }}
                                    className="w-8 h-8 rounded-[6px] border border-[#2D3748] bg-transparent cursor-pointer p-0"
                                />
                                <input
                                    value={curve.fill.positiveColor ?? curve.fill.color ?? curve.color}
                                    onChange={(event) => {
                                        if (!curve.fill) return;
                                        onUpdateCurve({ fill: { ...curve.fill, positiveColor: event.target.value, color: event.target.value } });
                                    }}
                                    className="flex-1 bg-[#161B22] border border-[#2D3748] rounded-[6px] px-3 py-2 text-xs"
                                />
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {PRESET_COLORS.map((color) => (
                                    <button
                                        key={`pos-${color}`}
                                        type="button"
                                        onClick={() => {
                                            if (!curve.fill) return;
                                            onUpdateCurve({ fill: { ...curve.fill, positiveColor: color, color } });
                                        }}
                                        className="w-6 h-6 rounded-[6px] border border-[#2D3748]"
                                        style={{ backgroundColor: color }}
                                    />
                                ))}
                            </div>
                        </div>
                    </section>

                    <section className="space-y-4">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Right Color</div>
                        <div className="space-y-3 font-jetbrains text-sm text-[#E5E7EB]">
                            <div className="flex items-center gap-2">
                                <input
                                    type="color"
                                    value={curve.fill.negativeColor ?? curve.fill.color ?? curve.color}
                                    onChange={(event) => {
                                        if (!curve.fill) return;
                                        onUpdateCurve({ fill: { ...curve.fill, negativeColor: event.target.value } });
                                    }}
                                    className="w-8 h-8 rounded-[6px] border border-[#2D3748] bg-transparent cursor-pointer p-0"
                                />
                                <input
                                    value={curve.fill.negativeColor ?? curve.fill.color ?? curve.color}
                                    onChange={(event) => {
                                        if (!curve.fill) return;
                                        onUpdateCurve({ fill: { ...curve.fill, negativeColor: event.target.value } });
                                    }}
                                    className="flex-1 bg-[#161B22] border border-[#2D3748] rounded-[6px] px-3 py-2 text-xs"
                                />
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {PRESET_COLORS.map((color) => (
                                    <button
                                        key={`neg-${color}`}
                                        type="button"
                                        onClick={() => {
                                            if (!curve.fill) return;
                                            onUpdateCurve({ fill: { ...curve.fill, negativeColor: color } });
                                        }}
                                        className="w-6 h-6 rounded-[6px] border border-[#2D3748]"
                                        style={{ backgroundColor: color }}
                                    />
                                ))}
                            </div>
                        </div>
                    </section>

                    <section className="space-y-3">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Shading Settings</div>
                        <div className="space-y-3 font-jetbrains text-sm text-[#E5E7EB]">
                            <div>
                                <label className="block mb-1 text-[11px] text-[#94A3B8] font-inter">Opacity {Math.round((curve.fill.opacity ?? 0.15) * 100)}%</label>
                                <input
                                    type="range"
                                    min="0.05"
                                    max="1"
                                    step="0.05"
                                    value={curve.fill.opacity ?? 0.15}
                                    onChange={(event) => {
                                        const parsedValue = Number.parseFloat(event.target.value);
                                        if (Number.isFinite(parsedValue) && curve.fill) {
                                            onUpdateCurve({
                                                fill: { ...curve.fill, opacity: parsedValue },
                                            });
                                        }
                                    }}
                                    className="w-full"
                                />
                            </div>
                            {curve.fill.mode === 'reference' && (
                                <div>
                                    <label className="block mb-1 text-[11px] text-[#94A3B8] font-inter">Baseline Value</label>
                                    <input
                                        type="number"
                                        value={curve.fill.referenceValue ?? ''}
                                        onChange={(event) => {
                                            const parsedValue = Number.parseFloat(event.target.value);
                                            if (Number.isFinite(parsedValue) && curve.fill) {
                                                onUpdateCurve({
                                                    fill: { ...curve.fill, referenceValue: parsedValue },
                                                });
                                            }
                                        }}
                                        className="w-full bg-[#161B22] border border-[#2D3748] rounded-[6px] px-3 py-2"
                                    />
                                </div>
                            )}
                        </div>
                    </section>

                    <section className="space-y-3">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Text Properties</div>
                        <div className="space-y-3 font-jetbrains text-sm text-[#E5E7EB]">
                            <div className="flex items-center gap-2">
                                <span className="text-[11px] text-[#94A3B8] font-inter w-14">Size</span>
                                <select
                                    value={curve.fill.labelFontSize ?? 10}
                                    onChange={(event) => {
                                        if (!curve.fill) return;
                                        onUpdateCurve({ fill: { ...curve.fill, labelFontSize: Number.parseInt(event.target.value, 10) } });
                                    }}
                                    className="flex-1 bg-[#161B22] border border-[#2D3748] rounded-[6px] px-2 py-1"
                                >
                                    <option value={9}>9</option>
                                    <option value={10}>10</option>
                                    <option value={11}>11</option>
                                    <option value={12}>12</option>
                                    <option value={13}>13</option>
                                    <option value={14}>14</option>
                                </select>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-[11px] text-[#94A3B8] font-inter w-14">Weight</span>
                                <div className="flex gap-1">
                                    <button type="button" onClick={() => { if (!curve.fill) return; onUpdateCurve({ fill: { ...curve.fill, labelFontWeight: 'normal' } }); }} className={`px-3 py-1 rounded-[6px] border text-xs ${curve.fill.labelFontWeight !== 'bold' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8]'}`}>Normal</button>
                                    <button type="button" onClick={() => { if (!curve.fill) return; onUpdateCurve({ fill: { ...curve.fill, labelFontWeight: 'bold' } }); }} className={`px-3 py-1 rounded-[6px] border text-xs ${curve.fill.labelFontWeight === 'bold' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8]'}`}>Bold</button>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-[11px] text-[#94A3B8] font-inter w-14">Style</span>
                                <div className="flex gap-1">
                                    <button type="button" onClick={() => { if (!curve.fill) return; onUpdateCurve({ fill: { ...curve.fill, labelFontStyle: 'normal' } }); }} className={`px-3 py-1 rounded-[6px] border text-xs ${curve.fill.labelFontStyle !== 'italic' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8]'}`}>Normal</button>
                                    <button type="button" onClick={() => { if (!curve.fill) return; onUpdateCurve({ fill: { ...curve.fill, labelFontStyle: 'italic' } }); }} className={`px-3 py-1 rounded-[6px] border text-xs ${curve.fill.labelFontStyle === 'italic' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8]'}`}>Italic</button>
                                </div>
                            </div>
                        </div>
                    </section>

                    <section className="space-y-2">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Render Order</div>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                disabled={curveIndex === 0}
                                onClick={() => onReorderCurve?.(-1)}
                                className="px-3 py-2 rounded-[6px] border border-[#2D3748] text-[#94A3B8] hover:text-white disabled:opacity-30 font-inter text-xs flex items-center justify-center gap-2"
                            >
                                <ArrowLeftToLine size={14} className="rotate-90" />
                                Up
                            </button>
                            <button
                                type="button"
                                disabled={curveIndex === (totalCurves ?? 1) - 1}
                                onClick={() => onReorderCurve?.(1)}
                                className="px-3 py-2 rounded-[6px] border border-[#2D3748] text-[#94A3B8] hover:text-white disabled:opacity-30 font-inter text-xs flex items-center justify-center gap-2"
                            >
                                <ArrowLeftToLine size={14} className="-rotate-90" />
                                Down
                            </button>
                        </div>
                    </section>

                    <section className="space-y-2">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Actions</div>
                        <button
                            type="button"
                            onClick={() => {
                                if (!curve.fill) return;
                                onUpdateCurve({ fill: { mode: 'none' } });
                            }}
                            className="w-full px-3 py-2 bg-[#161B22] border border-[#2D3748] rounded-[6px] text-left text-[#FCA5A5] font-inter"
                        >
                            Remove Shading
                        </button>
                    </section>
                </div>
            )}

            {!curve && track && (
                <div className="p-4 space-y-6">
                    <section className="space-y-3">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Width</div>
                        <div className="space-y-2">
                            <input
                                type="number"
                                step="0.1"
                                value={Number.isFinite(track.width) ? (track.width / PX_PER_CM) : ''}
                                onChange={(event) => {
                                    const nextValue = Number.parseFloat(event.target.value);
                                    if (Number.isFinite(nextValue)) {
                                        onUpdateTrack({ width: Math.max(0.1, nextValue) * PX_PER_CM });
                                    }
                                }}
                                className="w-full bg-[#161B22] border border-[#2D3748] rounded-[6px] px-3 py-2 text-sm text-white font-jetbrains"
                            />
                        </div>
                    </section>
                    <section className="space-y-3">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Scale Type</div>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => onSetTrackScaleType?.('linear')}
                                className={`px-3 py-2 rounded-[6px] border text-left ${trackScaleType === 'linear' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8] hover:text-white'}`}
                            >
                                Linear
                            </button>
                            <button
                                type="button"
                                onClick={() => onSetTrackScaleType?.('log')}
                                className={`px-3 py-2 rounded-[6px] border text-left ${trackScaleType === 'log' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8] hover:text-white'}`}
                            >
                                Log
                            </button>
                        </div>
                    </section>
                    <section className="space-y-3">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Grid</div>
                        <div className="space-y-2 font-jetbrains text-sm text-[#E5E7EB]">
                            <label className="block text-[11px] text-[#94A3B8] font-inter">Vertical lines</label>
                            <select
                                value={gridConfig.vertical}
                                onChange={(event) => onUpdateTrack({ grid: { ...gridConfig, vertical: event.target.value as 'none' | 'major' | 'minor' | 'custom' } })}
                                className="w-full bg-[#161B22] border border-[#2D3748] rounded-[6px] px-3 py-2"
                            >
                                <option value="none">None</option>
                                <option value="major">Major</option>
                                <option value="minor">Major + Minor</option>
                                <option value="custom">Custom</option>
                            </select>
                            {gridConfig.vertical === 'custom' && (
                                <input
                                    type="number"
                                    min={2}
                                    max={12}
                                    value={gridConfig.verticalDivisions ?? 4}
                                    onChange={(event) => {
                                        const nextValue = Number.parseInt(event.target.value, 10);
                                        if (Number.isFinite(nextValue)) {
                                            onUpdateTrack({ grid: { ...gridConfig, verticalDivisions: Math.max(2, Math.min(12, nextValue)) } });
                                        }
                                    }}
                                    className="w-full bg-[#161B22] border border-[#2D3748] rounded-[6px] px-3 py-2"
                                />
                            )}
                            <label className="flex items-center gap-2">
                                <input
                                    type="checkbox"
                                    checked={gridConfig.horizontal}
                                    onChange={(event) => onUpdateTrack({ grid: { ...gridConfig, horizontal: event.target.checked } })}
                                />
                                <span>Horizontal lines</span>
                            </label>
                            {gridConfig.horizontal && (
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => onUpdateTrack({ grid: { ...gridConfig, horizontalInterval: null } })}
                                        className="px-3 py-2 rounded-[6px] border text-left border-[#2D3748] text-[#94A3B8] hover:text-white"
                                    >
                                        Auto
                                    </button>
                                    <input
                                        type="number"
                                        min={1}
                                        value={gridConfig.horizontalInterval ?? ''}
                                        onChange={(event) => {
                                            const nextValue = Number.parseFloat(event.target.value);
                                            if (Number.isFinite(nextValue)) {
                                                onUpdateTrack({ grid: { ...gridConfig, horizontalInterval: nextValue } });
                                            }
                                        }}
                                        placeholder="Interval"
                                        className="bg-[#161B22] border border-[#2D3748] rounded-[6px] px-3 py-2"
                                    />
                                </div>
                            )}
                            <label className="block text-[11px] text-[#94A3B8] font-inter mt-2">Grid Layer</label>
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => onUpdateTrack({ grid: { ...gridConfig, gridZOrder: 'below' } })}
                                    className={`px-3 py-1 rounded-[6px] border text-xs ${gridConfig.gridZOrder !== 'above' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8] hover:text-white'}`}
                                >
                                    Below Curves
                                </button>
                                <button
                                    type="button"
                                    onClick={() => onUpdateTrack({ grid: { ...gridConfig, gridZOrder: 'above' } })}
                                    className={`px-3 py-1 rounded-[6px] border text-xs ${gridConfig.gridZOrder === 'above' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8] hover:text-white'}`}
                                >
                                    Above Curves
                                </button>
                            </div>
                        </div>
                    </section>
                    <section className="space-y-3">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Header Template</div>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => onUpdateTrack({ headerTemplate: 'classic' })}
                                className={`px-3 py-2 rounded-[6px] border text-left ${track.headerTemplate !== 'compact' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8]'}`}
                            >
                                Classic
                            </button>
                            <button
                                type="button"
                                onClick={() => onUpdateTrack({ headerTemplate: 'compact' })}
                                className={`px-3 py-2 rounded-[6px] border text-left ${track.headerTemplate === 'compact' ? 'border-[#3B82F6] text-white' : 'border-[#2D3748] text-[#94A3B8]'}`}
                            >
                                Compact
                            </button>
                        </div>
                    </section>
                    <section className="space-y-3">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Reorder</div>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={onMoveTrackLeft}
                                disabled={!onMoveTrackLeft}
                                className="px-3 py-2 rounded-[6px] border text-left border-[#2D3748] text-[#94A3B8] hover:text-white disabled:opacity-50"
                            >
                                Move Left
                            </button>
                            <button
                                type="button"
                                onClick={onMoveTrackRight}
                                disabled={!onMoveTrackRight}
                                className="px-3 py-2 rounded-[6px] border text-left border-[#2D3748] text-[#94A3B8] hover:text-white disabled:opacity-50"
                            >
                                Move Right
                            </button>
                        </div>
                    </section>
                    <section className="space-y-2">
                        <div className="text-xs tracking-[0.16em] uppercase text-[#64748B] font-inter">Curves on this track</div>
                        <div className="space-y-2 font-jetbrains text-sm text-[#E5E7EB]">
                            {track.curves.map((curveOnTrack: CurveOnTrack) => (
                                <div key={curveOnTrack.instanceId} className="flex items-center gap-2">
                                    <span className="w-3 h-3 rounded-[2px] border border-[#2D3748]" style={{ backgroundColor: curveOnTrack.color }} />
                                    <span>{curveOnTrack.curveName}</span>
                                </div>
                            ))}
                        </div>
                    </section>
                    <button
                        type="button"
                        onClick={onRemoveTrack}
                        className="w-full px-3 py-2 bg-[#161B22] border border-[#2D3748] rounded-[6px] text-left text-[#FCA5A5] font-inter"
                    >
                        Delete track
                    </button>
                </div>
            )}
        </div>
    );
};

export default PropertiesPanel;
