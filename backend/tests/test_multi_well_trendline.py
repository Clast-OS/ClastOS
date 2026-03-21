import pytest
import uuid
import numpy as np
from fastapi.testclient import TestClient
from main import app
from database.connection import get_db, set_active_project

client = TestClient(app)

@pytest.fixture
def setup_multi_well_data():
    with get_db.locked_connection() as conn:
        # Create a project
        project_id = str(uuid.uuid4())
        conn.execute("INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, 'Test Project', 'WGS84', 'KB', 'm', 'SYSTEM', '1.0')", [project_id])
        
        # Set active project
        set_active_project(project_id, ":memory:", "Test Project")
        
        # Create two wells
        well1_id = str(uuid.uuid4())
        well2_id = str(uuid.uuid4())
        conn.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'Well 1', 'SYSTEM')", [well1_id, project_id])
        conn.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'Well 2', 'SYSTEM')", [well2_id, project_id])
        
        # Create datasets
        ds1_id = str(uuid.uuid4())
        ds2_id = str(uuid.uuid4())
        conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_type, loaded_by) VALUES (?, ?, 'DS 1', 'LWD', 'MD', 'SYSTEM')", [ds1_id, well1_id])
        conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_type, loaded_by) VALUES (?, ?, 'DS 2', 'LWD', 'MD', 'SYSTEM')", [ds2_id, well2_id])
        
        # Create curves
        c1x_id = str(uuid.uuid4())
        c1y_id = str(uuid.uuid4())
        c2x_id = str(uuid.uuid4())
        c2y_id = str(uuid.uuid4())
        
        # Well 1 Curves
        conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, loaded_by) VALUES (?, ?, ?, 'GR', 'gamma_ray', 'gAPI', 100, 101, 2, 'SYSTEM')", [c1x_id, ds1_id, well1_id])
        conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, loaded_by) VALUES (?, ?, ?, 'NPHI', 'neutron_porosity', 'v/v', 100, 101, 2, 'SYSTEM')", [c1y_id, ds1_id, well1_id])
        
        # Well 2 Curves
        conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, loaded_by) VALUES (?, ?, ?, 'GR', 'gamma_ray', 'gAPI', 100, 101, 2, 'SYSTEM')", [c2x_id, ds2_id, well2_id])
        conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, loaded_by) VALUES (?, ?, ?, 'NPHI', 'neutron_porosity', 'v/v', 100, 101, 2, 'SYSTEM')", [c2y_id, ds2_id, well2_id])
        
        # Data Well 1
        # Point 1: X=10, Y=100 @ 100.0
        # Point 2: X=20, Y=200 @ 101.0
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 100.0, 100.0, 10.0, 10.0, 'gAPI', 1)", [c1x_id])
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 100.0, 100.0, 100.0, 100.0, 'v/v', 1)", [c1y_id])
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 101.0, 101.0, 20.0, 20.0, 'gAPI', 1)", [c1x_id])
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 101.0, 101.0, 200.0, 200.0, 'v/v', 1)", [c1y_id])
        
        # Data Well 2 (Distinguishable values)
        # Point 3: X=1000, Y=1000 @ 100.0
        # Point 4: X=2000, Y=2000 @ 101.0
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 100.0, 100.0, 1000.0, 1000.0, 'gAPI', 1)", [c2x_id])
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 100.0, 100.0, 1000.0, 1000.0, 'v/v', 1)", [c2y_id])
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 101.0, 101.0, 2000.0, 2000.0, 'gAPI', 1)", [c2x_id])
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 101.0, 101.0, 2000.0, 2000.0, 'v/v', 1)", [c2y_id])
        
        return {
            "well1_id": well1_id,
            "well2_id": well2_id,
            "c1x_id": c1x_id,
            "c1y_id": c1y_id,
            "c2x_id": c2x_id,
            "c2y_id": c2y_id
        }

def test_trendline_strict_multi_well_filtering(setup_multi_well_data):
    data = setup_multi_well_data
    
    # CASE: Request trendline for only Well 1, Depth 100.0
    # Equation should be based on ONLY X=10, Y=100.
    # If filtering bypass exists, it might include all of Well 2.
    
    payload = {
        "well_ids": [data["well1_id"], data["well2_id"]],
        "x_curve": "GR",
        "y_curve": "NPHI",
        "trendline_type": "linear",
        "apply_to": "selection",
        "depths": [
            f"{data['well1_id']}|100.0",
            f"{data['well1_id']}|101.0"
        ]
    }
    
    response = client.post("/crossplot/trendline/classical", json=payload)
    if response.status_code != 200:
        print(f"Error Response: {response.json()}")
    assert response.status_code == 200
    res_data = response.json()
    print(f"DEBUG: equation_str = {res_data.get('equation_str')}")
    
    # Points: (10, 100) and (20, 200)
    # Slope = (200-100)/(20-10) = 10
    # Intercept = 100 - 10*10 = 0
    # Equation format: y = 0.000 + 10.000x
    assert "0.000" in res_data["equation_str"]
    assert "10.000" in res_data["equation_str"]
    assert "1000" not in res_data["equation_str"]
    assert "2000" not in res_data["equation_str"]

if __name__ == "__main__":
    # For manual run
    pass
