import React from 'react';
import { Plus, Ruler } from 'lucide-react';

export interface TrackContextMenuProps {
    onAddTrack: () => void;
    onAddDepthTrack: () => void;
    onClose: () => void;
}

const BTN_CLASS = 'w-8 h-8 flex items-center justify-center rounded-[6px] text-[#C9D1D9] hover:bg-[#21262D]';

export const TrackContextMenu: React.FC<TrackContextMenuProps> = ({
    onAddTrack,
    onAddDepthTrack,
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
        </>
    );
};
