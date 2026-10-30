// ── Project Browser Types ──────────────────────────────
export interface Curve {
    curve_id: string;
    name: string;
    curve_type: string;
    point_count: number;
    measurement?: string | null;
    standard_mnemonic?: string | null;
    /** Named sub-folder inside the dataset (e.g. SONIC_LAB); null = ungrouped. */
    curve_group?: string | null;
}

export interface Zone {
    id: string;
    name: string;
    top_md: number | null;
    base_md: number | null;
}

export interface WaveformChannel {
    channel_name: string;
    shape: number[];
    value_dtype: string;
    n_levels: number;
}

export interface ZoneNode extends Zone {
    datasetId: string;
}

export interface Dataset {
    id: string;
    name: string;
    dataset_type: string;
    curves: Curve[];
    source?: string | null;
    zones?: Zone[];
    waveform_channels?: WaveformChannel[];
}

export interface Well {
    well_id: string;
    well_name: string;
    datasets: Dataset[];
    shiftTables?: { id: string; name: string }[];
    field?: string | null;
    operator?: string | null;
    basin?: string | null;
}

export interface SavedWorkflow {
    workflow_id: string;
    name: string;
    status: string;
    created_at?: string | null;
}

export interface ContextMenuState {
    x: number;
    y: number;
    type: 'well' | 'dataset' | 'curve' | 'canvas' | 'top' | 'zone' | 'workflow' | 'shifttable';
    node: Curve | Dataset | Well | ZoneNode | SavedWorkflow | { name: string; curveId: string; depth: number } | { name: string; canvasId: string };
    nodeId: string;
}

export interface DeleteConfirm {
    type: 'well' | 'dataset' | 'curve' | 'canvas' | 'top' | 'zone' | 'workflow' | 'shifttable';
    name: string;
    id: string;
    nodeId: string;
    datasetId?: string;
    depth?: number;
    topMd?: number | null;
    baseMd?: number | null;
}

export interface TrashItem {
    id: string;
    type: 'well' | 'dataset' | 'curve';
    name: string;
    parent: string | null;
    child_count?: number;
}
