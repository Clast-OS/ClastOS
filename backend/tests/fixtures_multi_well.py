"""Shared fixtures for multi-well trendline tests."""
import pytest
import uuid
import numpy as np
from database.connection import get_db
from database.connection_project import set_active_project


@pytest.fixture
def setup_multi_well_data():
    with get_db.locked_connection() as conn:
        project_id = str(uuid.uuid4())
        conn.execute("INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, 'Test Project', 'WGS84', 'KB', 'm', 'SYSTEM', '1.0')", [project_id])
        set_active_project(project_id, ":memory:", "Test Project")

        well1_id = str(uuid.uuid4())
        well2_id = str(uuid.uuid4())
        conn.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'Well 1', 'SYSTEM')", [well1_id, project_id])
        conn.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'Well 2', 'SYSTEM')", [well2_id, project_id])

        ds1_id = str(uuid.uuid4())
        ds2_id = str(uuid.uuid4())
        conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_type, loaded_by) VALUES (?, ?, 'DS 1', 'LWD', 'MD', 'SYSTEM')", [ds1_id, well1_id])
        conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_type, loaded_by) VALUES (?, ?, 'DS 2', 'LWD', 'MD', 'SYSTEM')", [ds2_id, well2_id])

        c1x_id = str(uuid.uuid4())
        c1y_id = str(uuid.uuid4())
        c2x_id = str(uuid.uuid4())
        c2y_id = str(uuid.uuid4())

        conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, loaded_by) VALUES (?, ?, ?, 'GR', 'gamma_ray', 'gAPI', 100, 101, 2, 'SYSTEM')", [c1x_id, ds1_id, well1_id])
        conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, loaded_by) VALUES (?, ?, ?, 'NPHI', 'neutron_porosity', 'v/v', 100, 101, 2, 'SYSTEM')", [c1y_id, ds1_id, well1_id])
        conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, loaded_by) VALUES (?, ?, ?, 'GR', 'gamma_ray', 'gAPI', 100, 101, 2, 'SYSTEM')", [c2x_id, ds2_id, well2_id])
        conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, loaded_by) VALUES (?, ?, ?, 'NPHI', 'neutron_porosity', 'v/v', 100, 101, 2, 'SYSTEM')", [c2y_id, ds2_id, well2_id])

        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 100.0, 100.0, 10.0, 10.0, 'gAPI', 1)", [c1x_id])
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 100.0, 100.0, 100.0, 100.0, 'v/v', 1)", [c1y_id])
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 101.0, 101.0, 20.0, 20.0, 'gAPI', 1)", [c1x_id])
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 101.0, 101.0, 200.0, 200.0, 'v/v', 1)", [c1y_id])

        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 100.0, 100.0, 1000.0, 1000.0, 'gAPI', 1)", [c2x_id])
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 100.0, 100.0, 1000.0, 1000.0, 'v/v', 1)", [c2y_id])
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 101.0, 101.0, 2000.0, 2000.0, 'gAPI', 1)", [c2x_id])
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 101.0, 101.0, 2000.0, 2000.0, 'v/v', 1)", [c2y_id])

        return {"well1_id": well1_id, "well2_id": well2_id, "c1x_id": c1x_id, "c1y_id": c1y_id, "c2x_id": c2x_id, "c2y_id": c2y_id}
