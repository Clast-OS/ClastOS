import type { CrossplotPoint, DistributionStats, CrossplotSelectionTool } from '../crossplot/types';

export interface CrossplotEngineOptions {
    onHover?: (point: CrossplotPoint, screen: { x: number; y: number }) => void;
    onHoverOut?: () => void;
    onSelectionChange?: (ids: string[]) => void;
    onDistributionChange?: (stats: DistributionStats) => void;
    onToolChange?: (tool: CrossplotSelectionTool) => void;
}

export interface PlotBounds {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface ViewportRange {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
}

export const MARGINS = {
    left: 70,
    right: 80,
    top: 80,
    bottom: 60,
};

export const CELL_SIZE = 50;
