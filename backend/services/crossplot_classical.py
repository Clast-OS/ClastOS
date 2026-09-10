from __future__ import annotations

from uuid import uuid4

import duckdb
import numpy as np

from petrophysics.trendlines import classical
from petrophysics.trendlines.trendline_metrics import calculate_r2, calculate_rmse, confidence_band

from .crossplot_trendline_data import collect_trendline_points
from .crossplot_utils import is_porosity, is_resistivity


def fit_classical_trendline(conn: duckdb.DuckDBPyConnection, well_ids: list[str], dataset_ids: list[str], x_curve: str, y_curve: str, trendline_type: str, filters: list[dict], apply_to: str, depths: list[str] | None, zone_dataset_name: str | None, zone_names: list[str], degree: int = 1, confidence_interval: float = 0.0, equation: str | None = None) -> dict:
    x, y, x_match, y_match = collect_trendline_points(conn, well_ids, dataset_ids, x_curve, y_curve, filters, apply_to, depths, zone_dataset_name, zone_names)
    if trendline_type == "pickett" and (not is_porosity(getattr(x_match, "quantity_type", None)) or not is_resistivity(getattr(y_match, "quantity_type", None))):
        raise ValueError("Pickett plot requires porosity vs resistivity")
    result = classical.fit(trendline_type, x, y, degree=degree, equation=equation)
    r2, rmse = round(calculate_r2(y, result["y_pred"]), 4), round(calculate_rmse(y, result["y_pred"]), 4)
    x_smooth = np.linspace(np.min(x), np.max(x), 200); y_smooth = classical.evaluate(trendline_type, x_smooth, result["coefficients"], degree=degree, equation=equation)
    ci_upper = ci_lower = None
    if confidence_interval > 0:
        upper, lower = confidence_band(y_smooth, confidence_interval)
        ci_upper = [{"x": float(xi), "y": float(yi)} for xi, yi in zip(x_smooth, upper)]
        ci_lower = [{"x": float(xi), "y": float(yi)} for xi, yi in zip(x_smooth, lower)]
    return {"trendline_id": str(uuid4()), "trendline_type": trendline_type, "degree": degree if trendline_type == "polynomial" else None, "equation_str": result["equation_str"], "coefficients": result["coefficients"], "r2": r2, "rmse": rmse, "n_points": len(x), "applied_to": apply_to, "curve_points": [{"x": float(xi), "y": float(yi)} for xi, yi in zip(x_smooth, y_smooth)], "ci_upper": ci_upper, "ci_lower": ci_lower}
