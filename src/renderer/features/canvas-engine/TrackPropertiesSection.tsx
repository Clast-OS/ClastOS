import React from 'react';
import type { CurveOnTrack, Track } from './models';

const PX_PER_CM = 37.8;

interface TrackPropertiesSectionProps {
    track: Track;
    onUpdateTrack: (updates: Partial<Track>) => void;
    onRemoveTrack: () => void;
    onMoveTrackLeft?: () => void;
    onMoveTrackRight?: () => void;
    onSetTrackScaleType?: (scaleType: 'linear' | 'log') => void;
}

const TrackPropertiesSection: React.FC<TrackPropertiesSectionProps> = ({
    track,
    onUpdateTrack,
    onRemoveTrack,
    onMoveTrackLeft,
    onMoveTrackRight,
    onSetTrackScaleType,
}) => {
    const gridConfig = track.grid ?? { vertical: 'major', horizontal: true };
    const trackScaleType = track.curves.some((item: CurveOnTrack) => item.scaleType === 'log') ? 'log' : 'linear';

    return (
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
    );
};

export default TrackPropertiesSection;
