import { HEADER_HEIGHT } from '../../features/canvas-engine/DepthTrack';
import type { MouseEvent as ReactMouseEvent } from 'react';
import type { ZoneState } from './types';

interface Props {
    cursorDepthLabel: string | null;
    cursorLineY: number | null;
    dragBoundaryY: number | null;
    handleCanvasClick: (event: ReactMouseEvent<HTMLDivElement>) => void;
    handleCanvasContextMenu: (event: ReactMouseEvent<HTMLDivElement>) => void;
    handleCanvasMove: (event: ReactMouseEvent<HTMLDivElement>) => void;
    pendingY: number | null;
    setState: React.Dispatch<React.SetStateAction<ZoneState>>;
    surfaceHeight: number;
}

export function ZoneCreationLayer(props: Props) {
    return <div
        className="absolute bottom-0 left-0 right-0 z-20 pointer-events-auto"
        style={{ top: HEADER_HEIGHT, cursor: 'crosshair' }}
        onMouseMove={props.handleCanvasMove}
        onMouseLeave={() => props.setState((current) => ({ ...current, cursorMd: null, hoverBoundary: null, snapMd: null }))}
        onClick={props.handleCanvasClick}
        onContextMenu={props.handleCanvasContextMenu}
    >
        {props.cursorLineY !== null && <div className="absolute left-0 right-0 border-t border-[#34D399]/70" style={{ top: `${props.cursorLineY}px` }} />}
        {props.cursorLineY !== null && props.cursorDepthLabel !== null && <div
            className="absolute right-2 rounded-[6px] border border-[#34D399]/60 bg-[#052E2B]/90 px-2 py-1 text-[11px] font-jetbrains text-[#D1FAE5]"
            style={{ top: `${Math.min(Math.max(props.cursorLineY - 12, 4), Math.max(props.surfaceHeight - HEADER_HEIGHT - 28, 4))}px` }}>{props.cursorDepthLabel}</div>}
        {props.pendingY !== null && <div className="absolute left-0 right-0 border-t border-dashed border-[#34D399]" style={{ top: `${props.pendingY}px` }} />}
        {props.dragBoundaryY !== null && <div className="absolute left-0 right-0 border-t-2 border-warning" style={{ top: `${props.dragBoundaryY}px` }} />}
    </div>;
}
