from __future__ import annotations

import json


def mapping_by_col(mapping):
    return {item.source_column: item for item in mapping}


def measurement_refs_json(mapping) -> str:
    return json.dumps({item.source_column: item.model_dump() for item in mapping})


def base_typed_row(dataset_id: str, well_id: str | None, refs_json: str) -> dict[str, object]:
    from uuid import uuid4
    return {"id": str(uuid4()), "dataset_id": dataset_id, "well_id": well_id, "measurement_refs": refs_json}


def extra_row(dataset_id, well_id, row_id, ref, value, canonical_unit, source_column):
    return {
        "id": base_typed_row(dataset_id, well_id, "")["id"],
        "dataset_id": dataset_id,
        "well_id": well_id,
        "basic_row_id": row_id,
        "scal_row_id": row_id,
        "measurement": ref.measurement,
        "value": value,
        "unit_original": ref.source_unit,
        "unit_canonical": canonical_unit,
        "pwls_guid": ref.pwls_guid,
        "source_column": source_column,
    }
