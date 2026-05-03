import React from 'react';
import type { Track } from './models';

interface TrackGridSectionProps {
    track: Track;
    onUpdateTrack: (updates: Partial<Track>) => void;
}

const TrackGridSection: React.FC<TrackGridSectionProps> = ({ track, onUpdateTrack }) => {
    const gridConfig = track.grid ?? { vertical: 'major', horizontal: true };
    return (
        <section className="space-y-3">
            <div className="text-xs tracking-[0.16em] uppercase text-text-muted font-inter">Grid</div>
            <div className="space-y-2 font-jetbrains text-sm text-text-primary">
                <label className="block text-[11px] text-text-secondary font-inter">Vertical lines</label>
                <select value={gridConfig.vertical} onChange={(event) => onUpdateTrack({ grid: { ...gridConfig, vertical: event.target.value as 'none' | 'major' | 'minor' | 'custom' } })} className="w-full bg-surface border border-borderColor rounded-[6px] px-3 py-2">
                    <option value="none">None</option><option value="major">Major</option><option value="minor">Major + Minor</option><option value="custom">Custom</option>
                </select>
                {gridConfig.vertical === 'custom' && <GridVerticalDivisions gridConfig={gridConfig} onUpdateTrack={onUpdateTrack} />}
                <label className="flex items-center gap-2"><input type="checkbox" checked={gridConfig.horizontal} onChange={(event) => onUpdateTrack({ grid: { ...gridConfig, horizontal: event.target.checked } })} /><span>Horizontal lines</span></label>
                {gridConfig.horizontal && <GridHorizontalSettings gridConfig={gridConfig} onUpdateTrack={onUpdateTrack} />}
                <label className="block text-[11px] text-text-secondary font-inter mt-2">Grid Layer</label>
                <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => onUpdateTrack({ grid: { ...gridConfig, gridZOrder: 'below' } })} className={`px-3 py-1 rounded-[6px] border text-xs ${gridConfig.gridZOrder !== 'above' ? 'border-accentColor text-white' : 'border-borderColor text-text-secondary hover:text-white'}`}>Below Curves</button>
                    <button type="button" onClick={() => onUpdateTrack({ grid: { ...gridConfig, gridZOrder: 'above' } })} className={`px-3 py-1 rounded-[6px] border text-xs ${gridConfig.gridZOrder === 'above' ? 'border-accentColor text-white' : 'border-borderColor text-text-secondary hover:text-white'}`}>Above Curves</button>
                </div>
            </div>
        </section>
    );
};

function GridVerticalDivisions({ gridConfig, onUpdateTrack }: { gridConfig: any; onUpdateTrack: (updates: Partial<Track>) => void }) {
    return (
        <input type="number" min={2} max={12} value={gridConfig.verticalDivisions ?? 4} onChange={(event) => { const v = Number.parseInt(event.target.value, 10); if (Number.isFinite(v)) onUpdateTrack({ grid: { ...gridConfig, verticalDivisions: Math.max(2, Math.min(12, v)) } }); }} className="w-full bg-surface border border-borderColor rounded-[6px] px-3 py-2" />
    );
}

function GridHorizontalSettings({ gridConfig, onUpdateTrack }: { gridConfig: any; onUpdateTrack: (updates: Partial<Track>) => void }) {
    return (
        <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => onUpdateTrack({ grid: { ...gridConfig, horizontalInterval: null } })} className="px-3 py-2 rounded-[6px] border text-left border-borderColor text-text-secondary hover:text-white">Auto</button>
            <input type="number" min={1} value={gridConfig.horizontalInterval ?? ''} onChange={(event) => { const v = Number.parseFloat(event.target.value); if (Number.isFinite(v)) onUpdateTrack({ grid: { ...gridConfig, horizontalInterval: v } }); }} placeholder="Interval" className="bg-surface border border-borderColor rounded-[6px] px-3 py-2" />
        </div>
    );
}

export default TrackGridSection;
