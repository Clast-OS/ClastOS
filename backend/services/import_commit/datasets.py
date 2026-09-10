from __future__ import annotations

import uuid


def _ensure_well_id(conn, well_id: str | None) -> str:
    if well_id:
        return well_id
    project_row = conn.execute("SELECT project_id FROM projects LIMIT 1").fetchone()
    if not project_row:
        project_id = str(uuid.uuid4())
        conn.execute(
            """
            INSERT INTO projects (
                project_id, project_name, coordinate_system, depth_reference,
                unit_system, created_by, software_version
            ) VALUES (?, 'Import Project', 'WGS84', 'KB', 'ft', 'SYSTEM', '1.0')
            """,
            [project_id],
        )
    else:
        project_id = project_row[0]
    well_id = str(uuid.uuid4())
    conn.execute(
        """
        INSERT INTO wells (well_id, project_id, well_name, loaded_by)
        VALUES (?, ?, 'Import Well', 'SYSTEM')
        """,
        [well_id, project_id],
    )
    return well_id


def ensure_dataset(conn, req) -> str:
    dataset_id = str(uuid.uuid4())
    columns = {row[1] for row in conn.execute("PRAGMA table_info('datasets')").fetchall()}
    values = {
        "dataset_id": dataset_id,
        "well_id": _ensure_well_id(conn, req.well_id),
        "dataset_name": req.file_name,
        "dataset_type": req.dataset_type,
        "depth_type": "MD",
        "loaded_by": "SYSTEM",
    }
    keep = {key: value for key, value in values.items() if key in columns}
    names = ", ".join(keep.keys())
    placeholders = ", ".join(["?"] * len(keep))
    conn.execute(
        f"INSERT INTO datasets ({names}) VALUES ({placeholders})",
        list(keep.values()),
    )
    return dataset_id
