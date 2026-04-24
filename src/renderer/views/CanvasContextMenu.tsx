import React from 'react';
import { WellContextMenu, WellContextMenuProps } from './WellContextMenu';
import { TrackContextMenu, TrackContextMenuProps } from './TrackContextMenu';
import { CurveContextMenu, CurveContextMenuProps } from './CurveContextMenu';

export interface CanvasContextMenuProps extends WellContextMenuProps, TrackContextMenuProps, CurveContextMenuProps {
    x: number;
    y: number;
}

const CanvasContextMenu: React.FC<CanvasContextMenuProps> = ({ x, y, ...props }) => {
    return (
        <div
            className="fixed z-[120] bg-[#1C2128] border border-[#30363D] rounded-[6px] shadow-2xl p-1 grid grid-cols-3 gap-1"
            style={{ left: x, top: y }}
            onClick={(event) => event.stopPropagation()}
            onContextMenu={(event) => {
                event.preventDefault();
                event.stopPropagation();
            }}
        >
            <TrackContextMenu {...props} />
            <WellContextMenu {...props} />
            <CurveContextMenu {...props} />
        </div>
    );
};

export default CanvasContextMenu;
