import type { CrossplotConfig, CrossplotData, CrossplotPoint, CrossplotSelectionTool } from '../crossplot/types';
import type { PlotBounds, ViewportRange } from './crossplotEngineTypes';

export interface EngineState {
    data: CrossplotData | null;
    config: CrossplotConfig | null;
    points: CrossplotPoint[];
    viewport: ViewportRange | null;
    plotBounds: PlotBounds;
    hasAutoFit: boolean;
    depthRange: { min: number; max: number } | null;
    pointPositions: { x: number; y: number }[];
    gridBuckets: Map<string, number[]>;
    selectedDepths: Set<string>;
    hoverIndex: number | null;
    activeTool: CrossplotSelectionTool;
    brushRadius: number;
    polygonVertices: { x: number; y: number }[];
    selectionStart: { x: number; y: number } | null;
    isPanning: boolean;
    isSelecting: boolean;
    lastPointer: { x: number; y: number } | null;
    selectionHexColor: number;
    selectionColorStr: string;
    selectionAction: 'add' | 'remove';
    currentPointSize: number;
    currentPointShape: string;
    currentPointBorderWidth: number;
    currentPointBorderColor: string;
}
