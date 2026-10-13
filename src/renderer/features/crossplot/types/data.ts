export interface CrossplotRange { min: number | null; max: number | null; }

export interface CrossplotResolvedCurve {
  curve_id: string; curve_name: string; unit: string; resolved_via: string;
}

export interface CrossplotWellMeta {
  well_id: string; well_name: string; color_assigned: string;
  x_curve: CrossplotResolvedCurve; y_curve: CrossplotResolvedCurve;
  color_curve: CrossplotResolvedCurve | null; point_count: number;
}

export interface CrossplotPoint {
  well_id: string; dataset_id: string | null; depth: number; x: number; y: number;
  c: number | null; passes_filters: boolean; matched_filters: string[];
}

export interface MineralLine {
  name: string; color: string; label?: string; labelAt?: number; points: { x: number; y: number }[];
}

export interface CrossplotFilterStatus {
  well_id: string; filter_id: string; active: boolean;
}

export interface CrossplotData {
  wells: CrossplotWellMeta[]; points: CrossplotPoint[]; total_points: number;
  x_range: CrossplotRange; y_range: CrossplotRange; c_range: CrossplotRange;
  ambiguous_matches: Array<Record<string, unknown>>; mineral_lines?: MineralLine[];
  filter_status?: CrossplotFilterStatus[];
}

export interface DistributionStats {
  visible: number; filtered: number; outLeft: number; outRight: number;
  outTop: number; outBottom: number;
}
