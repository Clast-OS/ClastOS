from __future__ import annotations

from typing import Any

from services.workflow_curve_output import save_curve_output
from services.workflow_ml import build_feature_table, fit_clusters, fit_pca, split_values
from workflow.defs import NodeDef, PortDef

PCA_SKILL = "Fit Principal Component Analysis over scoped feature curves."
CLUSTER_SKILL = "Fit cluster analysis over scoped feature curves."


def execute_pca(conn, config: dict[str, Any], inputs: dict[str, Any], output_config: dict[str, Any]):
    table = build_feature_table(conn, inputs["scope"], config)
    fit = fit_pca(table, config)
    base = str(config.get("curveName") or "PCA")
    components = []
    for index in range(fit["scores"].shape[1]):
        curves = split_values(table.rows, fit["scores"][:, index])
        for curve in curves:
            curve.update({"curve_name": f"{base}_PC{index + 1}", "unit": "score"})
            components.append(_persist(conn, curve, {**config, "curveName": curve["curve_name"]}, output_config))
    return {
        "components": components,
        "model": fit["model"],
        "summary": {
            "algorithm": "pca",
            "feature_names": table.feature_names,
            "component_count": int(fit["scores"].shape[1]),
            "sample_count": len(table.rows),
            "output_curve_count": len(components),
        },
    }


def execute_cluster(conn, config: dict[str, Any], inputs: dict[str, Any], output_config: dict[str, Any]):
    table = build_feature_table(conn, inputs["scope"], config)
    fit = fit_clusters(table, config)
    base = str(config.get("curveName") or "CLUSTER")
    curves = []
    for curve in split_values(table.rows, fit["labels"]):
        curve.update({"curve_name": base, "unit": "class"})
        curves.append(_persist(conn, curve, {**config, "curveName": base}, output_config))
    result = curves[0] if len(curves) == 1 else curves
    return {
        "clusters": result,
        "model": fit["model"],
        "summary": {
            "algorithm": fit["model"]["algorithm"],
            "feature_names": table.feature_names,
            "sample_count": len(table.rows),
            "output_curve_count": len(curves),
            "cluster_counts": fit["model"]["cluster_counts"],
        },
    }


def _persist(conn, curve: dict[str, Any], config: dict[str, Any], output_config: dict[str, Any]):
    if not config.get("writeEnabled", True):
        return curve
    return save_curve_output(conn, curve, config, output_config)["curve_out"]


PCA_NODE = NodeDef(
    type="ml_pca",
    inputs=(PortDef("scope", "scope"),),
    outputs=(PortDef("components", "curve_float"), PortDef("model", "model"), PortDef("summary", "run_summary")),
    default_skill=PCA_SKILL,
    execute=execute_pca,
)

CLUSTER_NODE = NodeDef(
    type="ml_cluster_analysis",
    inputs=(PortDef("scope", "scope"),),
    outputs=(PortDef("clusters", "curve_float"), PortDef("model", "model"), PortDef("summary", "run_summary")),
    default_skill=CLUSTER_SKILL,
    execute=execute_cluster,
)
