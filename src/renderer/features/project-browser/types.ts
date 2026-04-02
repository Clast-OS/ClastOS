// ── Project Browser Types ──────────────────────────────
export interface Curve {
    curve_id: string;
    name: string;
    curve_type: string;
    point_count: number;
}

export interface Dataset {
    id: string;
    name: string;
    dataset_type: string;
    curves: Curve[];
}

export interface Well {
    well_id: string;
    well_name: string;
    datasets: Dataset[];
}

export interface ContextMenuState {
    x: number;
    y: number;
    type: 'well' | 'dataset' | 'curve' | 'canvas' | 'top';
    node: Curve | Dataset | Well | { name: string; curveId: string; depth: number } | { name: string; canvasId: string };
    nodeId: string;
}

export interface DeleteConfirm {
    type: 'well' | 'dataset' | 'curve' | 'canvas' | 'top';
    name: string;
    id: string;
    nodeId: string;
    depth?: number;
}
