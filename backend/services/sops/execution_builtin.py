from __future__ import annotations

from services.workflow_curve_output import save_curve_output
from services.workflow_vshale import compute_vshale
from workflow.spec import OutputConfigSpec


def run_builtin_vshale(conn, scope: dict, params: dict, write_enabled: bool) -> dict:
    config = {
        "method": "linear",
        "curveName": "VSH_GR",
        "writeEnabled": write_enabled,
        "zone_clipping": "output_masked",
        **params,
    }
    results, persisted = [], []
    for result in compute_vshale(conn, {"resolved": scope["resolved"]}, config):
        results.append(result)
        if write_enabled:
            saved = save_curve_output(conn, result, config, OutputConfigSpec(target="parent", on_conflict="overwrite").model_dump())
            persisted.append(_saved(saved["curve_out"]))
    return {"status": "done", "outputs": {"summary": {"results": results}}, "persisted_outputs": persisted}


def _saved(curve: dict) -> dict:
    return {
        "type": "Curve",
        "curve_id": curve["curve_id"],
        "curve_name": curve["curve_name"],
        "well_id": curve["well_id"],
        "dataset_id": curve["dataset_id"],
    }
