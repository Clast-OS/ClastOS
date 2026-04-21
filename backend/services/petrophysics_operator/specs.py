from __future__ import annotations

from workflow.spec import WorkflowSpec

from services.petrophysics_operator.models import VshaleOperatorInput


def build_vshale_spec(target: dict, data: VshaleOperatorInput, output_exists: bool) -> WorkflowSpec:
    return WorkflowSpec.model_validate(
        {
            "name": f"Operator VShale {target['well_name']}",
            "nodes": [
                {
                    "id": "scope",
                    "type": "scope",
                    "config": {
                        "selection": {
                            "well_ids": [target["well_id"]],
                            "dataset_name_filter": [target["source_dataset_name"]],
                            "curve_name_filter": [target["curve_name"]],
                            "interval": {"mode": "full_dataset"},
                        },
                        "requirement": {"axis": "measurement", "value": "gamma_ray"},
                    },
                },
                {
                    "id": "vsh",
                    "type": "vshale",
                    "config": {
                        "method": data.method,
                        "curveName": "Vsh_GR",
                        "writeEnabled": True,
                        "gr_min": data.gr_min,
                        "gr_max": data.gr_max,
                    },
                    "outputConfig": {
                        "target": "existing" if output_exists else "new",
                        "datasetName": data.output_dataset,
                        "suffix": "",
                        "onConflict": "overwrite",
                    },
                },
            ],
            "edges": [
                {
                    "sourceNodeId": "scope",
                    "sourcePortId": "scope",
                    "targetNodeId": "vsh",
                    "targetPortId": "scope",
                }
            ],
        }
    )
