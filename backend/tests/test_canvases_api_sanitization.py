"""Tests for canvas sanitization: stale curve reference cleanup."""
import json
import uuid

from database.connection import get_db


def test_get_canvases_sanitizes_stale_curve_references(canvas_client, seeded_canvas_project, canvas_db_transaction):
    conn = canvas_db_transaction
    well_id = str(uuid.uuid4())
    dataset_id = str(uuid.uuid4())
    curve_id = str(uuid.uuid4())
    user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    conn.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'Well A', ?)", [well_id, seeded_canvas_project["project_id"], user_id])
    conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by) VALUES (?, ?, 'A.las', 'raw', 1000, 1100, 'MD', ?)", [dataset_id, well_id, user_id])
    conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type, unit_original, unit, depth_from, depth_to, point_count, min_value, max_value, mean_value, loaded_by) VALUES (?, ?, ?, 'GR', 'GR', 'raw', 'GAPI', 'GAPI', 1000, 1100, 2, 10, 20, 15, ?)", [curve_id, dataset_id, well_id, user_id])
    stale_curve_id = str(uuid.uuid4())
    canvas_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO canvas_documents (canvas_id, project_id, name, canvas_json, is_active) VALUES (?, ?, 'Stale Canvas', ?, TRUE)",
        [canvas_id, seeded_canvas_project["project_id"], '{"canvasId": "%s", "name": "Stale Canvas", "panels": [{"panelId": "panel-1", "name": "Panel 1", "depthTrack": {"width": 80}, "viewport": {"depthFrom": 1000, "depthTo": 1100}, "linkedToMaster": true, "tracks": [{"trackId": "track-1", "width": 180, "curves": [{"instanceId": "curve-valid", "curveId": "%s", "curveName": "GR", "wellId": "%s", "wellName": "Well A", "color": "#10B981", "lineWidth": 2, "opacity": 1, "scaleMin": 0, "scaleMax": 150, "scaleType": "linear", "scaleReversed": false, "visible": true}, {"instanceId": "curve-stale", "curveId": "%s", "curveName": "OLD", "wellId": "%s", "wellName": "Well A", "color": "#EF4444", "lineWidth": 2, "opacity": 1, "scaleMin": 0, "scaleMax": 150, "scaleType": "linear", "scaleReversed": false, "visible": true}]}]}], "masterViewport": {"depthFrom": 1000, "depthTo": 1100}, "createdAt": "2026-03-07T10:00:00", "updatedAt": "2026-03-07T10:00:00"}' % (canvas_id, curve_id, well_id, stale_curve_id, well_id)],
    )
    response = canvas_client.get("/canvases")
    assert response.status_code == 200
    canvases = response.json()
    assert len(canvases) == 1
    curves = canvases[0]["canvas_json"]["panels"][0]["tracks"][0]["curves"]
    assert [curve["curveId"] for curve in curves] == [curve_id]


def test_get_canvases_keeps_zone_tracks_without_curves(canvas_client, seeded_canvas_project, canvas_db_transaction):
    conn = canvas_db_transaction
    canvas_id = str(uuid.uuid4())
    user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    well_id = str(uuid.uuid4())
    zone_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'Well A', ?)",
        [well_id, seeded_canvas_project["project_id"], user_id],
    )
    conn.execute(
        "INSERT INTO zone_datasets (id, well_id, name, kind, envelope_top_md, envelope_base_md, created_at, updated_at) VALUES (?, ?, 'zonation_1', 'zonation', 1000, 1100, NOW(), NOW())",
        [zone_id, well_id],
    )
    conn.execute(
        "INSERT INTO canvas_documents (canvas_id, project_id, name, canvas_json, is_active) VALUES (?, ?, 'Zones Canvas', ?, TRUE)",
        [canvas_id, seeded_canvas_project["project_id"], '{"canvasId": "%s", "name": "Zones Canvas", "panels": [{"panelId": "panel-1", "name": "Panel 1", "depthTrack": {"width": 80}, "viewport": {"depthFrom": 1000, "depthTo": 1100}, "linkedToMaster": true, "tracks": [{"trackId": "track-zones", "trackType": "zones", "width": 96, "label": "Zonation", "curves": [], "zoneDatasetId": "%s", "zoneDatasetName": "Zonation"}]}], "masterViewport": {"depthFrom": 1000, "depthTo": 1100}}' % (canvas_id, zone_id)],
    )
    response = canvas_client.get("/canvases")
    assert response.status_code == 200
    tracks = response.json()[0]["canvas_json"]["panels"][0]["tracks"]
    assert tracks[0]["trackType"] == "zones"
    assert tracks[0]["label"] == "zonation_1"
    assert tracks[0]["zoneDatasetName"] == "zonation_1"


def test_get_canvases_preserves_user_node_output_track_during_curve_refresh(canvas_client, seeded_canvas_project, canvas_db_transaction):
    conn = canvas_db_transaction
    canvas_id = str(uuid.uuid4())
    well_id = str(uuid.uuid4())
    fresh_curve_id = str(uuid.uuid4())
    user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    conn.execute(
        "INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'Well A', ?)",
        [well_id, seeded_canvas_project["project_id"], user_id],
    )
    canvas_json = {
        "canvasId": canvas_id,
        "name": "User Node Canvas",
        "panels": [{
            "panelId": "panel-1",
            "name": "Panel 1",
            "depthTrack": {"width": 80},
            "viewport": {"depthFrom": 1000, "depthTo": 1100},
            "linkedToMaster": True,
            "tracks": [{
                "trackId": "output-track",
                "width": 180,
                "label": "VSH_SP",
                "trackType": "curve",
                "meta": {"userNodeWellCanvasOutputBinding": {"bindingId": "binding-1"}},
                "curves": [{
                    "instanceId": "output-curve",
                    "curveId": fresh_curve_id,
                    "curveName": "VSH_SP",
                    "wellId": well_id,
                    "wellName": "Well A",
                    "color": "#94A3B8",
                    "lineWidth": 2,
                    "opacity": 1,
                    "scaleMin": 0,
                    "scaleMax": 1,
                    "scaleType": "linear",
                    "scaleReversed": False,
                    "visible": True,
                }],
            }],
        }],
        "masterViewport": {"depthFrom": 1000, "depthTo": 1100},
    }
    conn.execute(
        "INSERT INTO canvas_documents (canvas_id, project_id, name, canvas_json, is_active) VALUES (?, ?, 'User Node Canvas', ?, TRUE)",
        [canvas_id, seeded_canvas_project["project_id"], json.dumps(canvas_json)],
    )

    response = canvas_client.get("/canvases")

    assert response.status_code == 200
    tracks = response.json()[0]["canvas_json"]["panels"][0]["tracks"]
    assert tracks[0]["trackId"] == "output-track"
    assert tracks[0]["curves"][0]["curveId"] == fresh_curve_id


def test_get_canvases_clears_stale_zone_dataset_links(canvas_client, seeded_canvas_project, canvas_db_transaction):
    conn = canvas_db_transaction
    canvas_id = str(uuid.uuid4())
    stale_zone_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO canvas_documents (canvas_id, project_id, name, canvas_json, is_active) VALUES (?, ?, 'Stale Zones Canvas', ?, TRUE)",
        [canvas_id, seeded_canvas_project["project_id"], '{"canvasId": "%s", "name": "Stale Zones Canvas", "panels": [{"panelId": "panel-1", "name": "Panel 1", "depthTrack": {"width": 80}, "viewport": {"depthFrom": 1000, "depthTo": 1100}, "linkedToMaster": true, "tracks": [{"trackId": "track-zones", "trackType": "zones", "width": 96, "label": "Legacy Zonation", "curves": [], "zoneDatasetId": "%s", "zoneDatasetName": "Legacy Zonation", "zoneWellId": "stale-well", "zoneWellName": "Stale Well"}]}], "masterViewport": {"depthFrom": 1000, "depthTo": 1100}}' % (canvas_id, stale_zone_id)],
    )
    response = canvas_client.get("/canvases")
    assert response.status_code == 200
    track = response.json()[0]["canvas_json"]["panels"][0]["tracks"][0]
    assert track["trackType"] == "zones"
    assert track["label"] == "Legacy Zonation"
    assert track["zoneDatasetId"] is None
    assert track["zoneWellId"] is None
    assert track["zoneWellName"] is None
