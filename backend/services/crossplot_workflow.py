from __future__ import annotations

import json
import os
from uuid import uuid4

import duckdb


def save_model_artifact(project_path: str | None, trendline_id: str, model_bytes: bytes | None) -> str | None:
    if not project_path or not model_bytes:
        return None
    model_dir = os.path.join(project_path, "models"); os.makedirs(model_dir, exist_ok=True)
    model_path = os.path.join(model_dir, f"{trendline_id}.joblib")
    with open(model_path, "wb") as handle:
        handle.write(model_bytes)
    return model_path


def save_workflow_instance(conn: duckdb.DuckDBPyConnection, project_id: str | None, x_curve: str, y_curve: str, algorithm: str, hyperparameters: dict, model_path: str | None) -> str:
    workflow_id = str(uuid4())
    workflow_json = {"nodes": [{"node_id": "n1", "node_type": "feature_builder", "config": {"input_curves": [x_curve]}, "position": {"x": 100, "y": 200}}, {"node_id": "n2", "node_type": "model_trainer", "config": {"algorithm": algorithm, "hyperparameters": hyperparameters, "target_curve_id": y_curve, "model_bytes_key": model_path}, "position": {"x": 400, "y": 200}}], "edges": [{"from": "n1.output", "to": "n2.feature_matrix"}]}
    conn.execute("INSERT INTO workflow_instances (workflow_id, project_id, name, workflow_json, scope, template_only, created_by, created_at, status) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)", [workflow_id, project_id, f"ML Trendline: {x_curve} vs {y_curve}", json.dumps(workflow_json), "project", False, project_id or "system", "complete"])
    return workflow_id
