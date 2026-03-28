import React from 'react';
import CanvasContextMenu from '../../views/CanvasContextMenu';
import type { CurveDropTarget } from './CanvasEngine';

interface ContextMenuState {
    x: number;
    y: number;
    dropTarget: CurveDropTarget | null;
}

interface CanvasContextMenuContainerProps {
    canvasContextMenu: ContextMenuState | null;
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

const CanvasContextMenuContainer: React.FC<CanvasContextMenuContainerProps> = ({
    canvasContextMenu,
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
    if (!canvasContextMenu) return null;
    return (
        <CanvasContextMenu
            x={canvasContextMenu.x}
            y={canvasContextMenu.y}
            crosshairEnabled={crosshairEnabled}
            showCurveFillActions={showCurveFillActions}
            showBetweenFillAction={showBetweenFillAction}
            onAddTrack={onAddTrack}
            onSave={onSave}
            onAddDepthTrack={onAddDepthTrack}
            onToggleCrosshair={onToggleCrosshair}
            onZoomIn={onZoomIn}
            onZoomOut={onZoomOut}
            onResetZoom={onResetZoom}
            onShadeLeft={onShadeLeft}
            onShadeRight={onShadeRight}
            onSetBaseline={onSetBaseline}
            onShadeBetween={onShadeBetween}
            onClose={onClose}
        />
    );
};

export default CanvasContextMenuContainer;
