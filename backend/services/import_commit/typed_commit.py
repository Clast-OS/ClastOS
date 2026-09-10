from __future__ import annotations

from services.unit_conversion import convert_value

from .db import table_columns
from .mappings import base_typed_row, extra_row
from .writers import insert_row

CORE_TYPED_FIELDS = {"id", "dataset_id", "well_id", "measurement_refs"}


def commit_typed_rows(conn, table, slots, extra_table, columns, mapping_by_source, rows, dataset_id, well_id, refs_json, row_flags=None):
    typed_count = 0
    extra_count = 0
    typed_cols = table_columns(conn, table)
    extra_cols = table_columns(conn, extra_table)
    for index, row in enumerate(rows):
        typed = base_typed_row(dataset_id, well_id, refs_json)
        if row_flags and index < len(row_flags) and row_flags[index] and "quality_flag" in typed_cols:
            typed["quality_flag"] = "suspect"
        extras = []
        for source in columns:
            ref = mapping_by_source.get(source)
            if not ref or not ref.measurement or row.get(source) in (None, ""):
                continue
            converted = convert_value(conn, row[source], measurement=ref.measurement, source_unit=ref.source_unit)
            slot = slots.get(ref.measurement)
            if slot:
                typed[slot] = converted["value"]
                continue
            extras.append(extra_row(dataset_id, well_id, typed["id"], ref, converted["value"], converted["canonical_unit"], source))
        if set(typed) - CORE_TYPED_FIELDS:
            insert_row(conn, table, typed, typed_cols)
            typed_count += 1
        for extra in extras:
            insert_row(conn, extra_table, extra, extra_cols)
            extra_count += 1
    return {"typed_rows": typed_count, "sidecar_values": extra_count}
