import uuid

import duckdb
import pytest
from fastapi.testclient import TestClient

from database.connection import get_db, set_active_project
from database.schema import init_schema
from main import app


@pytest.fixture
def seeded_project(tmp_path):
    project_path = tmp_path / "canvas_project"
    project_path.mkdir()
    db_path = project_path / "project.duckdb"

    conn = duckdb.connect(str(db_path))
    init_schema(conn)
    get_db.initialize(str(db_path))

    user_id = str(uuid.uuid4())
    project_id = str(uuid.uuid4())

    conn.execute(
        "INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'tester', 'machine', 'admin')",
        [user_id],
    )
    conn.execute(
        """
        INSERT INTO projects (
            project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version
        )
        VALUES (?, 'Canvas Project', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')
        """,
        [project_id, user_id],
    )

    set_active_project(project_id, str(project_path), "Canvas Project")

    yield {
        "db_path": str(db_path),
        "project_id": project_id,
        "project_path": str(project_path),
    }

    conn.close()
    get_db.close()


@pytest.fixture
def client(seeded_project):
    with TestClient(app) as test_client:
        get_db.initialize(seeded_project["db_path"])
        set_active_project(
            seeded_project["project_id"],
            seeded_project["project_path"],
            "Canvas Project",
        )
        yield test_client


def test_canvas_crud_round_trip(client):
    canvas_id = str(uuid.uuid4())
    payload = {
        "canvas_id": canvas_id,
        "name": "Well Canvas 1",
        "canvas_json": {
            "canvasId": canvas_id,
            "name": "Well Canvas 1",
            "panels": [],
            "masterViewport": {"depthFrom": 1000, "depthTo": 2000},
            "createdAt": "2026-03-07T10:00:00",
            "updatedAt": "2026-03-07T10:00:00",
        },
    }

    create_response = client.post("/canvases", json=payload)
    assert create_response.status_code == 200
    created = create_response.json()
    assert created["canvas_id"] == canvas_id
    assert created["name"] == "Well Canvas 1"

    list_response = client.get("/canvases")
    assert list_response.status_code == 200
    listed = list_response.json()
    assert len(listed) == 1
    assert listed[0]["canvas_json"]["masterViewport"]["depthFrom"] == 1000

    update_response = client.put(
        f"/canvases/{canvas_id}",
        json={
            "name": "Renamed Canvas",
            "canvas_json": {
                **payload["canvas_json"],
                "name": "Renamed Canvas",
                "masterViewport": {"depthFrom": 1500, "depthTo": 2500},
            },
        },
    )
    assert update_response.status_code == 200
    updated = update_response.json()
    assert updated["name"] == "Renamed Canvas"
    assert updated["canvas_json"]["masterViewport"]["depthFrom"] == 1500

    delete_response = client.delete(f"/canvases/{canvas_id}")
    assert delete_response.status_code == 200

    empty_response = client.get("/canvases")
    assert empty_response.status_code == 200
    assert empty_response.json() == []


def test_get_canvases_sanitizes_stale_curve_references(client, seeded_project):
    conn = get_db.get_connection()
    well_id = str(uuid.uuid4())
    dataset_id = str(uuid.uuid4())
    curve_id = str(uuid.uuid4())
    user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]

    conn.execute(
        """
        INSERT INTO wells (well_id, project_id, well_name, loaded_by)
        VALUES (?, ?, 'Well A', ?)
        """,
        [well_id, seeded_project["project_id"], user_id],
    )
    conn.execute(
        """
        INSERT INTO datasets (
            dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by
        )
        VALUES (?, ?, 'A.las', 'raw', 1000, 1100, 'MD', ?)
        """,
        [dataset_id, well_id, user_id],
    )
    conn.execute(
        """
        INSERT INTO curves (
            curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type, unit_original, unit,
            depth_from, depth_to, point_count, min_value, max_value, mean_value, loaded_by
        )
        VALUES (?, ?, ?, 'GR', 'GR', 'raw', 'GAPI', 'GAPI', 1000, 1100, 2, 10, 20, 15, ?)
        """,
        [curve_id, dataset_id, well_id, user_id],
    )

    stale_curve_id = str(uuid.uuid4())
    canvas_id = str(uuid.uuid4())
    conn.execute(
        """
        INSERT INTO canvas_documents (canvas_id, project_id, name, canvas_json, is_active)
        VALUES (?, ?, 'Stale Canvas', ?, TRUE)
        """,
        [
            canvas_id,
            seeded_project["project_id"],
            """
            {
                "canvasId": "%s",
                "name": "Stale Canvas",
                "panels": [{
                    "panelId": "panel-1",
                    "name": "Panel 1",
                    "depthTrack": {"width": 80},
                    "viewport": {"depthFrom": 1000, "depthTo": 1100},
                    "linkedToMaster": true,
                    "tracks": [{
                        "trackId": "track-1",
                        "width": 180,
                        "curves": [
                            {"instanceId": "curve-valid", "curveId": "%s", "curveName": "GR", "wellId": "%s", "wellName": "Well A", "color": "#10B981", "lineWidth": 2, "opacity": 1, "scaleMin": 0, "scaleMax": 150, "scaleType": "linear", "scaleReversed": false, "visible": true},
                            {"instanceId": "curve-stale", "curveId": "%s", "curveName": "OLD", "wellId": "%s", "wellName": "Well A", "color": "#EF4444", "lineWidth": 2, "opacity": 1, "scaleMin": 0, "scaleMax": 150, "scaleType": "linear", "scaleReversed": false, "visible": true}
                        ]
                    }]
                }],
                "masterViewport": {"depthFrom": 1000, "depthTo": 1100},
                "createdAt": "2026-03-07T10:00:00",
                "updatedAt": "2026-03-07T10:00:00"
            }
            """ % (canvas_id, curve_id, well_id, stale_curve_id, well_id),
        ],
    )

    response = client.get("/canvases")
    assert response.status_code == 200
    canvases = response.json()
    assert len(canvases) == 1
    curves = canvases[0]["canvas_json"]["panels"][0]["tracks"][0]["curves"]
    assert [curve["curveId"] for curve in curves] == [curve_id]
