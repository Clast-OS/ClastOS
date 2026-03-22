export interface CrossplotRange {
    min: number | null;
    max: number | null;
}

export interface CrossplotResolvedCurve {
    curve_id: string;
    curve_name: string;
    unit: string;
    resolved_via: string;
}

export interface CrossplotWellMeta {
    well_id: string;
    well_name: string;
    color_assigned: string;
    x_curve: CrossplotResolvedCurve;
    y_curve: CrossplotResolvedCurve;
    color_curve: CrossplotResolvedCurve | null;
    point_count: number;
}

export interface CrossplotPoint {
    well_id: string;
    dataset_id: string | null;
    depth: number;
    x: number;
    y: number;
    c: number | null;
    passes_filters: boolean;
    matched_filters: string[];
}

export interface MineralLine {
    name: string;
    color: string;
    points: { x: number; y: number }[];
}

export interface CrossplotData {
    wells: CrossplotWellMeta[];
    points: CrossplotPoint[];
    total_points: number;
    x_range: CrossplotRange;
    y_range: CrossplotRange;
    c_range: CrossplotRange;
    ambiguous_matches: Array<Record<string, unknown>>;
    mineral_lines?: MineralLine[];
}

export interface DistributionStats {
    visible: number;
    filtered: number;
    outLeft: number;
    outRight: number;
    outTop: number;
    outBottom: number;
}

export type CrossplotColorBy = 'depth' | 'well' | 'curve' | 'quality';

export type CrossplotSelectionTool = 'pan' | 'box' | 'brush' | 'polygon' | 'lasso';

export interface CrossplotGroup {
    groupId: string;
    name: string;
    depths: string[]; // Stores "wellId|depth" strings for multi-well uniqueness
    color: string;
    visible: boolean;
}

export type CrossplotColorRamp = 'blue_red' | 'viridis' | 'grayscale' | 'diverging';

export interface CrossplotFilterCondition {
    operator: '>' | '<' | '>=' | '<=' | '=' | '!=' | 'between';
    value: number;
    value2?: number;
    logic: 'AND' | 'OR';
}

export interface CrossplotFilter {
    filterId: string;
    type: 'depth_range' | 'formation' | 'cluster' | 'curve_expression' | 'well';
    label: string;
    enabled: boolean;
    logic: 'AND' | 'OR';
    inverted: boolean;
    color: string | null;
    depthFrom?: number;
    depthTo?: number;
    formationNames?: string[];
    clusterCurveId?: string;
    clusterIds?: number[];
    expressionCurveId?: string;
    expressionCurveName?: string;
    conditions?: CrossplotFilterCondition[];
    wellIds?: string[];
}

export interface CrossplotTrendline {
    trendlineId: string;
    label: string;
    type: string;
    algorithm?: string;
    degree?: number;
    applyTo: 'all' | 'filtered' | 'selection' | string; // string is groupId
    visible: boolean;
    color: string;
    r2?: number;
    rmse?: number;
    cvR2Mean?: number | null;
    equationStr?: string;
    curvePoints?: { x: number; y: number }[];
    ciUpper?: { x: number; y: number }[];
    ciLower?: { x: number; y: number }[];
    workflowInstanceId?: string | null;
}

export interface CrossplotDataset {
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
    chartId: string;
    name: string;
    datasets: CrossplotDataset[];
    xCurve: CrossplotAxisConfig | null;
    yCurve: CrossplotAxisConfig | null;
    colorCurve: CrossplotAxisConfig | null;
    xLog: boolean;
    yLog: boolean;
    xReversed: boolean;
    yReversed: boolean;
    xMin: number | null;
    xMax: number | null;
    yMin: number | null;
    yMax: number | null;
    colorBy: CrossplotColorBy;
    colorRamp: CrossplotColorRamp;
    colorMin: number | null;
    colorMax: number | null;
    filters: CrossplotFilter[];
    groups: CrossplotGroup[];
    trendlines: CrossplotTrendline[];
    pointSize: number;
    showXHist: boolean;
    showYHist: boolean;
    showMineralLines: boolean;
    hasY2: boolean;
    showCoreData: boolean;
    pointShape: string;
    filteredOpacity: number;
    pointBorderWidth: number;
    pointBorderColor: string;
    gridColor: string;
    gridWidth: number;
    gridType: 'solid' | 'dashed' | 'dotted' | 'none';
    gridLines: number;
    lightMode: boolean;
}

export interface CanvasTheme {
    id: string;
    name: string;
    background: string;
    gridLines: string;
    wellPalette: string[];      // 8 distinct colors
    gammaRay: string;
    bulkDensity: string;
    neutronPorosity: string;
    deepResistivity: string;
    mediumResistivity: string;
    shallowResistivity: string;
    sonic: string;
    caliper: string;
    fluidOil: string;
    fluidGas: string;
    fluidWater: string;
    fluidTransition: string;
    sandstone: string;
    limestone: string;
    dolomite: string;
    selection: string;
    depthBand: string;
    agentPurple: '#8B5CF6';     // LOCKED — never changes in any theme
}
