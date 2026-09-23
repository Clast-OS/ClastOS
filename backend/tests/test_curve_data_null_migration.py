"""Legacy project DBs carry NOT NULL on curve_data values; the loader stores
nulls as NULL, so every null-bearing commit failed until migration drops it."""

import duckdb
import numpy as np

from database.schema import init_schema
from services.commit_helpers import bulk_insert_curve_data
from services.migration import run_migration


def test_migration_drops_legacy_not_null_allowing_null_curves():
    conn = duckdb.connect(":memory:")
    init_schema(conn, lightweight=True)
    # Simulate a pre-null-pipeline project database.
    conn.execute('ALTER TABLE curve_data ALTER "value" SET NOT NULL')
    conn.execute('ALTER TABLE curve_data ALTER value_original SET NOT NULL')

    run_migration(conn)

    conn.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system,"
        " depth_reference, unit_system, created_by, software_version)"
        " VALUES ('p1', 'P', 'EPSG:4326', 'MD', 'm', 'SYSTEM', 'test')"
    )
    conn.execute(
        "INSERT INTO wells (well_id, project_id, well_name, loaded_by)"
        " VALUES ('w1', 'p1', 'W', 'SYSTEM')"
    )
    conn.execute(
        "INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type,"
        " depth_type, loaded_by)"
        " VALUES ('d1', 'w1', 'Raw LAS', 'LAS', 'MD', 'SYSTEM')"
    )
    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name,"
        " curve_type, unit, depth_from, depth_to, point_count, loaded_by)"
        " VALUES ('curve-1', 'd1', 'w1', 'GR', 'GR', 'API', 1.0, 3.0, 3, 'SYSTEM')"
    )
    depths = np.array([1.0, 2.0, 3.0])
    values = np.array([10.0, np.nan, 30.0])
    flags = np.array([0, 3, 0], dtype=np.int32)
    bulk_insert_curve_data(conn, "curve-1", depths, values, flags, "API")
    count = conn.execute("SELECT COUNT(*) FROM curve_data").fetchone()[0]
    assert count == 3
