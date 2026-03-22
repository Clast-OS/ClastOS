export interface ResolveCurveMatch {
  well_id: string; well_name: string; curve_id: string; curve_name: string;
  curve_name_original?: string | null; unit: string; point_count: number; resolved_via: string;
  display_name: string; pwls_property?: string | null; quantity_type?: string | null;
}
