import React from 'react';
import {
    ArrowLeftToLine,
    ArrowRightToLine,
    Crosshair,
    Layers,
    PaintBucket,
    Plus,
    RefreshCw,
    Ruler,
    Save,
    ZoomIn,
    ZoomOut,
} from 'lucide-react';

export interface CanvasContextMenuProps {
    x: number;
    y: number;
    crosshairEnabled: boolean;
    showCurveFillActions: boolean;
    showBetweenFillAction: boolean;
    onAddTrack: () => void;
    onSave: () => void;
    onAddDepthTrack: () => void;
    onToggleCrosshair: () => void;
    onZoomIn: () => void;
    onZoomOut: () => void;
    onResetZoom: () => void;
    onShadeLeft?: () => void;
    onShadeRight?: () => void;
    onSetBaseline?: () => void;
    onShadeBetween?: () => void;
    onClose: () => void;
}

const BTN_CLASS =
    'w-8 h-8 flex items-center justify-center rounded-[6px] text-[#C9D1D9] hover:bg-[#21262D]';

const CanvasContextMenu: React.FC<CanvasContextMenuProps> = ({
    x,
    y,
    crosshairEnabled,
    showCurveFillActions,
    showBetweenFillAction,
    onAddTrack,
    onSave,
    onAddDepthTrack,
    onToggleCrosshair,
    onZoomIn,
    onZoomOut,
    onResetZoom,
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
        <div
            className="fixed z-[120] bg-[#1C2128] border border-[#30363D] rounded-[6px] shadow-2xl p-1 flex flex-col gap-1"
            style={{ left: x, top: y }}
            onClick={(event) => event.stopPropagation()}
        >
            <button type="button" title="Add track" onClick={handle(onAddTrack)} className={BTN_CLASS}>
                <Plus size={16} />
            </button>
            <button type="button" title="Save canvas" onClick={handle(onSave)} className={BTN_CLASS}>
                <Save size={16} />
            </button>
            <button type="button" title="Add depth track" onClick={handle(onAddDepthTrack)} className={BTN_CLASS}>
                <Ruler size={16} />
            </button>
            <button
                type="button"
                title={crosshairEnabled ? 'Disable crosshair' : 'Enable crosshair'}
                onClick={handle(onToggleCrosshair)}
                className={BTN_CLASS}
            >
                <Crosshair size={16} />
            </button>
            <button type="button" title="Zoom in" onClick={handle(onZoomIn)} className={BTN_CLASS}>
                <ZoomIn size={16} />
            </button>
            <button type="button" title="Zoom out" onClick={handle(onZoomOut)} className={BTN_CLASS}>
                <ZoomOut size={16} />
            </button>
            <button type="button" title="Reset zoom" onClick={handle(onResetZoom)} className={BTN_CLASS}>
                <RefreshCw size={16} />
            </button>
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
        </div>
    );
};

export default CanvasContextMenu;
