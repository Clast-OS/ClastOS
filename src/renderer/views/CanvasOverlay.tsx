// src/renderer/views/CanvasOverlay.tsx
import React from 'react';
import CanvasStatusOverlay from './CanvasStatusOverlay';
import CurveValueTooltip, { CurveTooltipValue } from '../features/canvas-engine/CurveValueTooltip';
import CanvasContextMenu from './CanvasContextMenu';
import JumpDepthDialog from './JumpDepthDialog';
import type { CanvasDocument, CurveOnTrack } from '../features/canvas-engine/models';

interface CanvasOverlayProps {
    loading: boolean; error: string | null; cursorDepth: number;
    cursorPosition: { x: number; y: number } | null; tooltipValues: CurveTooltipValue[];
    surfaceSize: { width: number; height: number }; canvasContextMenu: { x: number; y: number } | null;
    crosshairEnabled: boolean;
    selectedCurveContexts: Array<{ panelId: string; trackId: string; curve: CurveOnTrack }>;
    selectedCurvePairForBetween: Array<{ panelId: string; trackId: string; curve: CurveOnTrack }> | null;
    ctxMenuHandlers: any; isJumpDepthOpen: boolean; activeCanvas: CanvasDocument | null;
    jumpDepthDraft: string; setJumpDepthDraft: (v: string) => void; submitJumpToDepth: () => void;
    zoneCreationMode?: boolean;
}

export const CanvasOverlay: React.FC<CanvasOverlayProps> = (p) => (
    <>
        {p.zoneCreationMode && (
            <div className="absolute inset-0 cursor-crosshair pointer-events-none z-10"
                style={{ borderTop: '2px solid #10B981', opacity: 0.4 }} />
        )}
        <CanvasStatusOverlay loading={p.loading} error={p.error} cursorDepth={p.cursorDepth} />
        <CurveValueTooltip depth={p.cursorDepth} position={p.cursorPosition} values={p.tooltipValues} containerWidth={p.surfaceSize.width} containerHeight={p.surfaceSize.height} />
        {p.canvasContextMenu && !p.zoneCreationMode && (
            <CanvasContextMenu x={p.canvasContextMenu.x} y={p.canvasContextMenu.y} crosshairEnabled={p.crosshairEnabled} showCurveFillActions={p.selectedCurveContexts.length === 1} showBetweenFillAction={p.selectedCurvePairForBetween !== null} {...p.ctxMenuHandlers} />
        )}
        {p.isJumpDepthOpen && p.activeCanvas && <JumpDepthDialog value={p.jumpDepthDraft} onChange={p.setJumpDepthDraft} onSubmit={p.submitJumpToDepth} />}
    </>
);
