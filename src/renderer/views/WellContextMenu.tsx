import React from 'react';
import { Save, Crosshair, ZoomIn, ZoomOut, RefreshCw } from 'lucide-react';

export interface WellContextMenuProps {
    crosshairEnabled: boolean;
    onSave: () => void;
    onToggleCrosshair: () => void;
    onZoomIn: () => void;
    onZoomOut: () => void;
    onResetZoom: () => void;
    onClose: () => void;
}

const BTN_CLASS = 'w-8 h-8 flex items-center justify-center rounded-[6px] text-[#C9D1D9] hover:bg-[#21262D]';

export const WellContextMenu: React.FC<WellContextMenuProps> = ({
    crosshairEnabled,
    onSave,
    onToggleCrosshair,
    onZoomIn,
    onZoomOut,
    onResetZoom,
    onClose,
}) => {
    const handle = (action: () => void) => () => {
        action();
        onClose();
    };

    return (
        <>
            <button type="button" title="Save canvas" onClick={handle(onSave)} className={BTN_CLASS}>
                <Save size={16} />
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
        </>
    );
};
