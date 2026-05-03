import React from 'react';

export interface CurveTooltipValue {
    instanceId: string;
    curveName: string;
    value: number | null;
    unit?: string;
    color: string;
}

interface CursorPosition {
    x: number;
    y: number;
}

interface CurveValueTooltipProps {
    depth: number | null;
    position: CursorPosition | null;
    values: CurveTooltipValue[];
    containerWidth: number;
    containerHeight: number;
}

const TOOLTIP_WIDTH = 188;

const formatValue = (value: number | null): string => {
    if (value === null || !Number.isFinite(value)) {
        return '---';
    }

    return Math.abs(value) >= 100
        ? value.toFixed(1)
        : value.toFixed(2);
};

const CurveValueTooltip: React.FC<CurveValueTooltipProps> = ({
    depth,
    position,
    values,
    containerWidth,
    containerHeight,
}) => {
    if (depth === null || position === null || values.length === 0) {
        return null;
    }

    const left = Math.min(position.x + 18, Math.max(containerWidth - TOOLTIP_WIDTH - 12, 12));
    const top = Math.max(84, Math.min(position.y + 12, containerHeight - (values.length * 22 + 64)));

    return (
        <div
            className="absolute z-20 pointer-events-none w-[188px] rounded-[6px] border border-borderColor bg-surface/95 px-3 py-2 shadow-2xl backdrop-blur-sm"
            style={{ left, top }}
        >
            <div className="font-jetbrains text-[11px] text-[#F8FAFC]">
                Depth: {depth.toFixed(2)}
            </div>
            <div className="my-2 h-px bg-borderColor" />
            <div className="space-y-1.5 font-jetbrains text-[10px] text-text-primary">
                {values.map((entry) => (
                    <div key={entry.instanceId} className="flex items-center gap-2">
                        <span
                            className="h-3 w-3 rounded-[2px] border border-borderColor flex-shrink-0"
                            style={{ backgroundColor: entry.color }}
                        />
                        <span className="min-w-[38px] text-text-primary">{entry.curveName}</span>
                        <span className="ml-auto text-right">
                            {formatValue(entry.value)} {entry.unit ?? ''}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default CurveValueTooltip;
