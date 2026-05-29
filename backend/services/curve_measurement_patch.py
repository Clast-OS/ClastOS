from __future__ import annotations

import uuid
from typing import Any

from services.measurement_resolver import learn_alias


def patch_curve_measurement(
    conn: Any, curve_id: str, measurement: str | None
) -> dict[str, Any]:
    row = conn.execute(
        "SELECT curve_name, measurement FROM curves WHERE curve_id = ?",
        [curve_id],
    ).fetchone()
    if not row:
        raise FileNotFoundError(f"curve {curve_id}")
    curve_name, prior_measurement = row
    conn.execute("SET enable_foreign_keys = false")
    try:
        if measurement is None:
            conn.execute(
                "UPDATE curves SET measurement = NULL, measurement_source = NULL WHERE curve_id = ?",
                [curve_id],
            )
            source = None
        else:
            conn.execute(
                "UPDATE curves SET measurement = ?, measurement_source = 'user' WHERE curve_id = ?",
                [measurement, curve_id],
            )
            source = "user"
    finally:
        conn.execute("SET enable_foreign_keys = true")
    try:
        conn.execute(
            """
            INSERT INTO correction_log (
                id, scope, entity_id, original_type, corrected_type, corrected_by
            ) VALUES (?, 'curve_measurement', ?, ?, ?, 'user')
            """,
            [str(uuid.uuid4()), curve_id, prior_measurement, measurement],
        )
    except Exception:
        pass
    if measurement and curve_name:
        try:
            learn_alias(
                conn,
                curve_name,
                measurement,
                dataset_type="las",
                added_by="user",
                source="user_correction",
            )
        except Exception:
            pass
    return {
        "curve_id": curve_id,
        "measurement": measurement,
        "measurement_source": source,
    }
