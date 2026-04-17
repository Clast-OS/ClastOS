export interface ScopeRequirement {
  axis: 'measurement' | 'mnemonic';
  value: string;
  source: 'vshale_hint' | 'manual_override' | null;
}

export interface ScopeIntervalSelection {
  mode: 'full_dataset' | 'zones';
  zonation_dataset_id: string | null;
  zone_ids: string[];
}

export interface ScopeSelection {
  well_ids: string[];
  dataset_ids: string[];
  curve_ids: string[];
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
  curve_id: string;
  curve_name: string;
  standard_mnemonic?: string;
  measurement?: string;
  point_count: number;
  depth_range_md: [number, number];
  zones: ResolvedZone[];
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
  selection: ScopeSelection;
  resolved: ResolvedScopeRow[];
  readiness: ScopeReadiness;
  summary: string;
}

export interface AnnotatedWell {
  well_id: string;
  well_name: string;
  field: string;
  operator: string;
  satisfies_requirement: boolean;
  matching_curve_count: number;
}

export interface AnnotatedDataset {
  dataset_id: string;
  dataset_name: string;
  dataset_type: string;
  well_id: string;
  satisfies_requirement: boolean;
  matching_curve_count: number;
}

export interface AnnotatedCurve {
  curve_id: string;
  curve_name: string;
  standard_mnemonic: string;
  measurement: string;
  point_count: number;
  depth_min_md: number;
  depth_max_md: number;
  well_id: string;
  dataset_id: string;
  satisfies_requirement: boolean;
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
  datasets: AnnotatedDataset[];
  curves: AnnotatedCurve[];
  zones: AnnotatedZone[];
  stats: {
    total_wells: number;
    matching_wells: number;
    total_datasets: number;
    matching_datasets: number;
    total_curves: number;
    matching_curves: number;
    total_zones: number;
    zones_with_overlap: number;
  };
}
