import React, { useMemo, useRef } from 'react';
import { applyViewportAtClientY } from './MinimapHelpers';

interface MinimapProps {
    depthFrom: number;
    depthTo: number;
    viewportFrom: number;
    viewportTo: number;
    flaggedDepths?: number[];
    onViewportChange: (depthFrom: number, depthTo: number) => void;
}

const Minimap: React.FC<MinimapProps> = ({
    depthFrom, depthTo, viewportFrom, viewportTo, flaggedDepths = [], onViewportChange,
}) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const depthSpan = Math.max(depthTo - depthFrom, 1);
    const viewportSpan = Math.max(viewportTo - viewportFrom, 1);

    const uniqueFlaggedDepths = useMemo(() => {
        const unique = [...new Set(flaggedDepths.map((d) => Number(d.toFixed(2))))];
        return unique.slice(0, 80);
    }, [flaggedDepths]);

    const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
        const element = containerRef.current;
        if (!element) return;
        const rect = element.getBoundingClientRect();
        const viewTop = ((viewportFrom - depthFrom) / depthSpan) * rect.height;
        const viewHeight = Math.max((viewportSpan / depthSpan) * rect.height, 18);
        const anchorRatio = event.clientY >= rect.top + viewTop && event.clientY <= rect.top + viewTop + viewHeight
            ? Math.min(Math.max((event.clientY - rect.top - viewTop) / viewHeight, 0), 1)
            : 0.5;
        element.setPointerCapture(event.pointerId);
        applyViewportAtClientY(event.clientY, anchorRatio, viewportSpan, depthFrom, depthSpan, depthTo, element, onViewportChange);
    };

    const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
        const element = containerRef.current;
        if (!element?.hasPointerCapture(event.pointerId) || event.buttons === 0) return;
        const rect = element.getBoundingClientRect();
        const viewTop = ((viewportFrom - depthFrom) / depthSpan) * rect.height;
        const viewHeight = Math.max((viewportSpan / depthSpan) * rect.height, 18);
        const anchorRatio = Math.min(Math.max((event.clientY - rect.top - viewTop) / viewHeight, 0), 1);
        applyViewportAtClientY(event.clientY, anchorRatio, viewportSpan, depthFrom, depthSpan, depthTo, element, onViewportChange);
    };

    const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
        if (containerRef.current?.hasPointerCapture(event.pointerId)) containerRef.current.releasePointerCapture(event.pointerId);
    };

    const topRatio = Math.min(Math.max((viewportFrom - depthFrom) / depthSpan, 0), 1);
    const heightRatio = Math.min(Math.max(viewportSpan / depthSpan, 0), 1);

    return (
        <div ref={containerRef} className="absolute left-[72px] top-[72px] bottom-0 w-[8px] rounded-[4px] border border-[#2D3748] bg-[#111827] z-10 cursor-row-resize" onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp}>
            {uniqueFlaggedDepths.map((depth, index) => (
                <div key={`${depth}-${index}`} className="absolute left-1/2 h-[4px] w-[4px] -translate-x-1/2 rounded-full bg-[#F59E0B]" style={{ top: `${Math.min(Math.max(((depth - depthFrom) / depthSpan) * 100, 0), 100)}%` }} />
            ))}
            <div className="absolute left-0 right-0 rounded-[4px] border border-[#60A5FA] bg-[#3B82F6]/60" style={{ top: `${topRatio * 100}%`, height: `${Math.max(heightRatio * 100, 4)}%` }} />
        </div>
    );
};

export default Minimap;
