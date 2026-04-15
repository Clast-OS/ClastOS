import React from 'react';
import { Plus, Ruler, Layers } from 'lucide-react';

export interface TrackContextMenuProps {
    onAddTrack: () => void;
    onAddDepthTrack: () => void;
    onCreateZones?: () => void;
    onClose: () => void;
}

const BTN_CLASS = 'w-8 h-8 flex items-center justify-center rounded-[6px] text-[#C9D1D9] hover:bg-[#21262D]';

export const TrackContextMenu: React.FC<TrackContextMenuProps> = ({
    onAddTrack,
    onAddDepthTrack,
    onCreateZones,
    onClose,
}) => {
    const handle = (action: () => void) => () => {
        action();
        onClose();
    };

    return (
        <>
            <button type="button" title="Add track" onClick={handle(onAddTrack)} className={BTN_CLASS}>
                <Plus size={16} />
            </button>
            <button type="button" title="Add depth track" onClick={handle(onAddDepthTrack)} className={BTN_CLASS}>
                <Ruler size={16} />
            </button>
            {onCreateZones && (
                <button type="button" title="Create Zones" onClick={handle(onCreateZones)}
                    className={`${BTN_CLASS} text-emerald-400 hover:text-emerald-300`}>
                    <Layers size={16} />
                </button>
            )}
        </>
    );
};
