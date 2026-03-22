export interface TrendlineResponse {
  trendline_id: string;
  degree?: number;
  r2?: number;
  rmse?: number;
  cv_r2_mean?: number | null;
  equation_str?: string;
  curve_points?: { x: number; y: number }[];
  ci_upper?: { x: number; y: number }[] | null;
  ci_lower?: { x: number; y: number }[] | null;
  workflow_instance_id?: string | null;
}
