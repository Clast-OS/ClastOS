export interface ScopeRequirement {
  axis: 'measurement' | 'mnemonic';
  value: string;
  source: 'vshale_hint' | 'phit_hint' | 'user_node_hint' | 'ml_hint' | 'manual_override' | null;
}

export interface ScopeIntervalSelection {
  mode: 'full_dataset' | 'zones';
  zonation_dataset_id: string | null;
  zone_ids: string[];
}

export interface ScopeSelection {
  well_ids: string[];
  /** Explicit list of dataset names to include. Empty = no datasets selected. */
  dataset_name_filter: string[];
  /** Explicit list of curve names to include. Empty = no curves selected. */
  curve_name_filter: string[];
  interval: ScopeIntervalSelection;
}

export interface ResolvedZone {
  zone_id: string;
  zone_name: string;
  top_md: number;
  base_md: number;
}

export interface ResolvedScopeRow {
  well_id: string;
  well_name: string;
  dataset_id: string;
  dataset_name: string;
  dataset_type?: string;
  curve_id: string;
  curve_name: string;
  standard_mnemonic?: string;
  measurement?: string;
  point_count: number;
  depth_range_md: [number, number];
  zones: ResolvedZone[];
  requirement?: ScopeRequirement;
  requirement_index?: number;
}

export interface ScopeReadiness {
  status: 'ready' | 'warning' | 'blocked';
  blockers: string[];
  warnings: string[];
}

export interface ScopeV1Contract {
  contract_version: string;
  node: 'scope';
  emitted_at: string; // ISO8601
  requirement: ScopeRequirement;
  requirements?: ScopeRequirement[];
  selection: ScopeSelection;
  resolved: ResolvedScopeRow[];
  readiness: ScopeReadiness;
  summary: string;
}

// --- Oracle universe types ---

export interface AnnotatedWell {
  well_id: string;
  well_name: string;
  field: string;
  operator: string;
  satisfies_requirement: boolean;
  matching_curve_count: number;
}

/** One curve instance within a CurveGroup (carries the info needed for resolved rows). */
export interface CurveInstance {
  curve_id: string;
  well_id: string;
  dataset_id: string;
  dataset_name: string;
  point_count: number;
  depth_min_md: number;
  depth_max_md: number;
}

/** All curves sharing the same name, aggregated across wells/datasets. */
export interface AnnotatedCurveGroup {
  curve_name: string;
  measurement: string;
  instance_count: number;
  well_count: number;
  satisfies_requirement: boolean;
  instances: CurveInstance[];
}

/** One dataset instance within a DatasetGroup. */
export interface DatasetInstance {
  dataset_id: string;
  well_id: string;
}

/** All datasets sharing the same name, aggregated across wells. */
export interface AnnotatedDatasetGroup {
  dataset_name: string;
  dataset_type: string;
  well_count: number;
  satisfies_requirement: boolean;
  instances: DatasetInstance[];
}

export interface AnnotatedZone {
  zone_id: string;
  zone_name: string;
  top_md: number;
  base_md: number;
  zonation_dataset_id: string;
  zonation_dataset_name: string;
  well_id: string;
  satisfies_requirement: boolean;
  overlapping_curve_ids: string[];
}

export interface OracleUniverse {
  requirement: { axis: 'measurement' | 'mnemonic'; value: string };
  fetched_at: string;
  wells: AnnotatedWell[];
  dataset_groups: AnnotatedDatasetGroup[];
  curve_groups: AnnotatedCurveGroup[];
  zones: AnnotatedZone[];
  stats: {
    total_wells: number;
    matching_wells: number;
    total_dataset_groups: number;
    matching_dataset_groups: number;
    total_curve_groups: number;
    matching_curve_groups: number;
    total_zones: number;
    zones_with_overlap: number;
  };
}
