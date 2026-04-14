/**
 * Wire types for the ImportWizard ↔ backend Layer 5 + Layer 2 contract.
 *
 * The `Resolved*` shapes mirror the dicts returned by
 * backend/services/measurement_resolver.py — keep them in sync.
 */

export type ResolverVia =
  | 'exact:seed'
  | 'exact:learned'
  | 'exact:user_correction'
  | 'norm:seed'
  | 'norm:learned'
  | 'norm:user_correction'
  | 'pwls_bridge'
  | 'pwls_unmapped'
  | 'token_guess'
  | 'token_pwls_unmapped'
  | 'unresolved'
  | string; // tolerate forward-compatible new tags

export interface ResolvedColumn {
  source_column: string;
  measurement: string | null;
  pwls_name?: string | null;
  pwls_guid: string | null;
  canonical_unit: string | null;
  confidence: number;
  resolved_via: ResolverVia;
}

export interface ResolveColumnsResponse {
  dataset_type: DatasetType | null;
  lab_vendor: string | null;
  results: ResolvedColumn[];
}

export interface MeasurementOption {
  measurement: string;
  internal_code?: string;
  display_name?: string;
  pwls_name?: string | null;
  pwls_guid?: string | null;
  unit?: string | null;
  quantity?: string | null;
  description?: string | null;
  wired?: boolean;
}

export interface InventoryCounts {
  wells: number;
  datasets: number;
  curves: number;
  curves_with_measurement?: number;
  rca_rows?: number;
  scal_relperm_rows?: number;
  scal_curve_rows?: number;
  formation_tops?: number;
  fields?: number;
  pwls_properties?: number;
  measurement_pwls_map?: number;
  lab_column_aliases?: number;
}

export interface PwlsBrowseItem {
  name: string;
  parent?: string | null;
  quantity?: string | null;
  base_unit?: string | null;
  description?: string | null;
  is_abstract: boolean;
  wired: boolean;
  has_children: boolean;
}

export interface PwlsBrowseResponse {
  parent?: string | null;
  search?: string | null;
  items: PwlsBrowseItem[];
}

export interface MappingRow extends ResolvedColumn {
  user_choice?: string | null;
  approved?: boolean;
  rejected?: boolean;
}

export type DatasetType =
  | 'rca'
  | 'scal_relperm'
  | 'scal_curve'
  | 'las'
  | 'csv';
