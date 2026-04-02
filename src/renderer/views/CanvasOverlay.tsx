import React from 'react';
import CanvasStatusOverlay from './CanvasStatusOverlay';
import CurveValueTooltip, { CurveTooltipValue } from '../features/canvas-engine/CurveValueTooltip';
import CanvasContextMenu from './CanvasContextMenu';
import JumpDepthDialog from './JumpDepthDialog';
import PropertiesPanel from '../features/canvas-engine/PropertiesPanel';
import type { CanvasDocument, Track, DepthTrack, CurveData, CurveOnTrack } from '../features/canvas-engine/models';
import type { CurveContext } from './useCanvasViewCurveSelectors';

interface CanvasOverlayProps {
    loading: boolean; error: string | null; cursorDepth: number;
    cursorPosition: { x: number; y: number } | null; tooltipValues: CurveTooltipValue[];
    surfaceSize: { width: number; height: number }; canvasContextMenu: { x: number; y: number } | null;
    crosshairEnabled: boolean; selectedCurveContexts: Array<{ panelId: string; trackId: string; curve: CurveOnTrack }>;
    selectedCurvePairForBetween: Array<{ panelId: string; trackId: string; curve: CurveOnTrack }> | null;
    ctxMenuHandlers: any; isJumpDepthOpen: boolean; activeCanvas: CanvasDocument | null;
    jumpDepthDraft: string; setJumpDepthDraft: (v: string) => void; submitJumpToDepth: () => void;
    isPropertiesPanelOpen: boolean; selectedCurveContext: CurveContext | null;
    selectedCurveSubItem: any | null; selectedTrack: Track | DepthTrack | null;
    selectedTrackContext: any | null; selectedCurveData: CurveData | null;
    selectedCurveMetadata: { dataset_name: string; point_count: number; depth_from: number; depth_to: number } | null;
    inspectorItem: any | null; closePropertiesPanel: () => void; ppHandlers: any;
}

export const CanvasOverlay: React.FC<CanvasOverlayProps> = (p) => (
    <>
        <CanvasStatusOverlay loading={p.loading} error={p.error} cursorDepth={p.cursorDepth} />
        <CurveValueTooltip depth={p.cursorDepth} position={p.cursorPosition} values={p.tooltipValues} containerWidth={p.surfaceSize.width} containerHeight={p.surfaceSize.height} />
        {p.canvasContextMenu && (
            <CanvasContextMenu x={p.canvasContextMenu.x} y={p.canvasContextMenu.y} crosshairEnabled={p.crosshairEnabled} showCurveFillActions={p.selectedCurveContexts.length === 1} showBetweenFillAction={p.selectedCurvePairForBetween !== null} {...p.ctxMenuHandlers} />
        )}
        {p.isJumpDepthOpen && p.activeCanvas && <JumpDepthDialog value={p.jumpDepthDraft} onChange={p.setJumpDepthDraft} onSubmit={p.submitJumpToDepth} />}
        {p.isPropertiesPanelOpen && (
            <PropertiesPanel
                curve={p.selectedCurveContext?.curve ?? null}
                subItem={p.selectedCurveSubItem}
                track={p.selectedCurveContext?.track ?? p.selectedTrack}
                curveData={p.selectedCurveData}
                curveMetadata={p.selectedCurveMetadata ? {
                    datasetName: p.selectedCurveMetadata.dataset_name, pointCount: p.selectedCurveMetadata.point_count,
                    depthFrom: p.selectedCurveMetadata.depth_from, depthTo: p.selectedCurveMetadata.depth_to
                } : null}
                projectCurve={p.inspectorItem?.type === 'projectCurve' ? p.inspectorItem.curve : null}
                projectDataset={p.inspectorItem?.type === 'projectDataset' ? p.inspectorItem.dataset : null}
                projectWell={p.inspectorItem?.type === 'projectWell' ? p.inspectorItem.well : null}
                onClose={p.closePropertiesPanel}
                {...p.ppHandlers}
                curveIndex={p.selectedCurveContext ? p.selectedCurveContext.track.curves.findIndex((c: any) => c.instanceId === p.selectedCurveContext!.curve.instanceId) : undefined}
                totalCurves={p.selectedCurveContext?.track.curves.length}
            />
        )}
    </>
);
