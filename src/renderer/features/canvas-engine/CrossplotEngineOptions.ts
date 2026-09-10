import type { CrossplotPoint, CrossplotUserNodeEndpointLine, DistributionStats, CrossplotSelectionTool } from '../crossplot/types';
import type { ViewportRange } from './ViewportRange';

export interface CrossplotEngineOptions {
    onHover?: (point: CrossplotPoint, screen: { x: number; y: number }) => void;
    onHoverOut?: () => void;
    onSelectionChange?: (ids: string[]) => void;
    onDistributionChange?: (stats: DistributionStats) => void;
    onToolChange?: (tool: CrossplotSelectionTool) => void;
    onViewportChange?: (viewport: ViewportRange) => void;
    onUserNodeEndpointDrag?: (lines: CrossplotUserNodeEndpointLine[]) => void;
    onUserNodeEndpointCommit?: (lines: CrossplotUserNodeEndpointLine[]) => void;
}
