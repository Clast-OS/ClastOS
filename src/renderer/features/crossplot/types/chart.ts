import type { CrossplotFilter } from './filter';
import type { CrossplotGroup, CrossplotTrendline } from './trendline';

export type CrossplotColorBy = 'depth' | 'well' | 'curve' | 'quality';
export type CrossplotColorRamp = 'blue_red' | 'viridis' | 'grayscale' | 'diverging';
export type CrossplotIntervalMode = 'full' | 'zones';

export interface CrossplotDataset {
  selectionId: string;
  wellId: string;
  wellName: string;
  datasetId: string | null;
  datasetName: string;
  color: string;
  visible: boolean;
}

export interface CrossplotAxisConfig {
  curveId: string;
  curveName: string;
}

export interface CrossplotUserNodeEndpointHandle {
  id: string;
  axis: 'x' | 'y';
  inputId: string;
  paramId: string;
  sourceId: string;
  manualId: string;
  label: string;
}

export interface CrossplotUserNodeEndpointPoint {
  id: string;
  label: string;
  x: number;
  y: number;
  xHandle: CrossplotUserNodeEndpointHandle;
  yHandle: CrossplotUserNodeEndpointHandle;
}

export interface CrossplotUserNodeEndpointLine {
  id: string;
  label: string;
  color: string;
  scopedRowKey?: string | null;
  points: CrossplotUserNodeEndpointPoint[];
}

export interface CrossplotUserNodeEndpointBinding {
  mode: 'direct' | 'scoped';
  nodeId: string;
  params: Record<string, unknown>;
  inputs: Record<string, unknown>;
  scope: unknown;
  outputConfig: Record<string, unknown>;
  curveName: string | null;
  writeEnabled: boolean;
  workflowId: string | null;
  workflowNodeId: string | null;
  scopedRowKeys: string[];
}

export interface PickettOverlayConfig {
  enabled: boolean;
  rw: number;
  a: number;
  m: number;
  n: number;
  saturationLines: number[];
}

export interface CrossplotConfig {
  chartId: string; name: string; datasets: CrossplotDataset[];
  xCurve: CrossplotAxisConfig | null; yCurve: CrossplotAxisConfig | null;
  colorCurve: CrossplotAxisConfig | null; xLog: boolean; yLog: boolean;
  xReversed: boolean; yReversed: boolean; xMin: number | null; xMax: number | null;
  yMin: number | null; yMax: number | null; colorBy: CrossplotColorBy;
  colorRamp: CrossplotColorRamp; colorMin: number | null; colorMax: number | null;
  intervalMode?: CrossplotIntervalMode; zoneDatasetName?: string | null; zoneNames?: string[];
  filters: CrossplotFilter[]; groups: CrossplotGroup[]; trendlines: CrossplotTrendline[];
  pointSize: number; showXHist: boolean; showYHist: boolean; showMineralLines: boolean;
  hasY2: boolean; showCoreData: boolean; pointShape: string; filteredOpacity: number;
  pointBorderWidth: number; pointBorderColor: string; gridColor: string; gridWidth: number;
  gridType: 'solid' | 'dashed' | 'dotted' | 'none'; gridLines: number; lightMode: boolean;
  pickettOverlay?: PickettOverlayConfig;
  userNodeEndpointLines?: CrossplotUserNodeEndpointLine[];
  userNodeEndpointBinding?: CrossplotUserNodeEndpointBinding | null;
}
