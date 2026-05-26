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
}
