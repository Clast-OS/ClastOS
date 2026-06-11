import type { CrossplotDataset, CrossplotFilter, CrossplotIntervalMode } from '../crossplot/types';

export type HistogramNormalize = 'count' | 'percent';
export type HistogramGroupMode = 'well' | 'combined';
export type HistogramRenderMode = 'bars' | 'line';

export interface HistogramCurve {
  curveId: string;
  curveName: string;
}

export interface HistogramResolvedCurve {
  curve_id: string;
  curve_name: string;
  unit: string;
  resolved_via: string;
}

export interface HistogramRange {
  min: number | null;
  max: number | null;
}

export interface HistogramGroup {
  group_id: string;
  label: string;
  well_id: string | null;
  well_name: string | null;
  dataset_id: string | null;
  curve: HistogramResolvedCurve;
  color_assigned: string;
  sample_count: number;
}

export interface HistogramBinGroupValue {
  count: number;
  value: number;
}

export interface HistogramBin {
  bin_start: number;
  bin_end: number;
  total_count: number;
  total_value: number;
  groups: Record<string, HistogramBinGroupValue>;
}

export interface HistogramStats {
  total_points: number;
  visible_points: number;
  filtered_points: number;
  min: number | null;
  max: number | null;
  mean: number | null;
  p10: number | null;
  p50: number | null;
  p90: number | null;
  depth_range: HistogramRange;
}

export interface HistogramData {
  groups: HistogramGroup[];
  bins: HistogramBin[];
  stats: HistogramStats;
  ambiguous_matches: Array<Record<string, unknown>>;
  x_range: HistogramRange;
  domain_x_range: HistogramRange;
  depth_range: HistogramRange;
}

export interface HistogramEndpointMarker {
  id: string;
  label: string;
  paramId: string;
  sourceId: string;
  manualId: string;
  value: number;
  color: string;
  scopedRowKey?: string | null;
}

export interface HistogramUserNodeEndpointBinding {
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

export interface HistogramConfig {
  curve: HistogramCurve | null;
  datasets: CrossplotDataset[];
  filters: CrossplotFilter[];
  intervalMode: CrossplotIntervalMode;
  zoneDatasetName: string | null;
  zoneNames: string[];
  xMin: number | null;
  xMax: number | null;
  xLog: boolean;
  binCount: number;
  normalize: HistogramNormalize;
  groupMode: HistogramGroupMode;
  renderMode: HistogramRenderMode;
  userNodeEndpointMarkers?: HistogramEndpointMarker[];
  userNodeEndpointBinding?: HistogramUserNodeEndpointBinding | null;
}
