import type { CrossplotPoint, DistributionStats, CrossplotSelectionTool } from '../crossplot/types';

export interface CrossplotEngineOptions {
    onHover?: (point: CrossplotPoint, screen: { x: number; y: number }) => void;
    onHoverOut?: () => void;
    onSelectionChange?: (ids: string[]) => void;
    onDistributionChange?: (stats: DistributionStats) => void;
    onToolChange?: (tool: CrossplotSelectionTool) => void;
}
