from __future__ import annotations

from uuid import uuid4

import duckdb
import numpy as np

from database.connection_project import get_active_project
from petrophysics.trendlines import ml

from .crossplot_trendline_data import collect_trendline_points
from .crossplot_workflow import save_model_artifact, save_workflow_instance


def fit_ml_trendline(conn: duckdb.DuckDBPyConnection, well_ids: list[str], dataset_ids: list[str], x_curve: str, y_curve: str, filters: list[dict], apply_to: str, depths: list[str] | None, zone_dataset_name: str | None, zone_names: list[str], algorithm: str, hyperparameters: dict, cv_folds: int, save_as_workflow_node: bool) -> dict:
    x, y, _, _ = collect_trendline_points(conn, well_ids, dataset_ids, x_curve, y_curve, filters, apply_to, depths, zone_dataset_name, zone_names)
    result = ml.fit(algorithm, np.asarray(x, dtype=float).reshape(-1, 1), np.asarray(y, dtype=float), hyperparameters or {}, cv_folds)
    trendline_id, active_project = str(uuid4()), get_active_project()
    model_path = save_model_artifact(active_project.get("project_path"), trendline_id, result.get("model_bytes"))
    workflow_id = None
    if save_as_workflow_node:
        workflow_id = save_workflow_instance(conn, active_project.get("project_id"), x_curve, y_curve, algorithm, hyperparameters or {}, model_path)
    return {"trendline_id": trendline_id, "trendline_type": algorithm, "r2": result["r2"], "rmse": result["rmse"], "cv_r2_mean": round(float(np.mean(result["cv_scores"])), 4) if result["cv_scores"] else None, "cv_r2_std": round(float(np.std(result["cv_scores"])), 4) if result["cv_scores"] else None, "cv_scores": result["cv_scores"], "n_points": len(x), "curve_points": [{"x": float(xi), "y": float(yi)} for xi, yi in zip(result["curve_x"], result["curve_y"])], "ci_upper": [{"x": float(xi), "y": float(yi)} for xi, yi in zip(result["curve_x"], result["ci_upper"])], "ci_lower": [{"x": float(xi), "y": float(yi)} for xi, yi in zip(result["curve_x"], result["ci_lower"])], "workflow_instance_id": workflow_id}
