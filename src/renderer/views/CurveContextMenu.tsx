import React from 'react';
import { ArrowLeftToLine, ArrowRightToLine, PaintBucket, Layers } from 'lucide-react';

export interface CurveContextMenuProps {
    showCurveFillActions: boolean;
    showBetweenFillAction: boolean;
    onShadeLeft?: () => void;
    onShadeRight?: () => void;
    onSetBaseline?: () => void;
    onShadeBetween?: () => void;
    onClose: () => void;
}

const BTN_CLASS = 'w-8 h-8 flex items-center justify-center rounded-[6px] text-[#C9D1D9] hover:bg-[#21262D]';

export const CurveContextMenu: React.FC<CurveContextMenuProps> = ({
    showCurveFillActions,
    showBetweenFillAction,
    onShadeLeft,
    onShadeRight,
    onSetBaseline,
    onShadeBetween,
    onClose,
}) => {
    const handle = (action: () => void) => () => {
        action();
        onClose();
    };

    return (
        <>
            {showCurveFillActions && (
                <>
                    <button
                        type="button"
                        title="Shade to left limit"
                        onClick={handle(onShadeLeft!)}
                        className={BTN_CLASS}
                    >
                        <ArrowLeftToLine size={16} />
                    </button>
                    <button
                        type="button"
                        title="Shade to right limit"
                        onClick={handle(onShadeRight!)}
                        className={BTN_CLASS}
                    >
                        <ArrowRightToLine size={16} />
                    </button>
                    <button
                        type="button"
                        title="Set baseline (median)"
                        onClick={handle(onSetBaseline!)}
                        className={BTN_CLASS}
                    >
                        <PaintBucket size={16} />
                    </button>
                </>
            )}
            {showBetweenFillAction && (
                <>
                    <button
                        type="button"
                        title="Shade between curves"
                        onClick={handle(onShadeBetween!)}
                        className={BTN_CLASS}
                    >
                        <Layers size={16} />
                    </button>
                </>
            )}
        </>
    );
};
