import uuid

from database.connection import get_db


def _seed_dataset_scope(data):
    conn = get_db.get_connection()
    ds_id, neu_id, den_id = str(uuid.uuid4()), str(uuid.uuid4()), str(uuid.uuid4())
    conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by) VALUES (?, ?, 'Scoped', 'raw', 100, 101, 'MD', ?)", [ds_id, data["well_id"], data["user_id"]])
    conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type, unit_original, unit, depth_from, depth_to, point_count, loaded_by) VALUES (?, ?, ?, 'NEU', 'NEU', 'raw', 'V/V', 'V/V', 100, 101, 2, ?), (?, ?, ?, 'DEN', 'DEN', 'raw', 'G/CC', 'G/CC', 100, 101, 2, ?)", [neu_id, ds_id, data["well_id"], data["user_id"], den_id, ds_id, data["well_id"], data["user_id"]])
    conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 100, 100, 0.1, 0.1, 'V/V', 0), (?, 101, 101, 0.2, 0.2, 'V/V', 0), (?, 100, 100, 2.1, 2.1, 'G/CC', 0), (?, 101, 101, 2.2, 2.2, 'G/CC', 0)", [neu_id, neu_id, den_id, den_id])
    return ds_id, neu_id


def test_resolve_curve_respects_dataset_scope(crossplot_client, seeded_crossplot_project):
    dataset_id, curve_id = _seed_dataset_scope(seeded_crossplot_project)
    response = crossplot_client.post("/crossplot/resolve-curve", json={"well_ids": [seeded_crossplot_project["well_id"]], "dataset_ids": [dataset_id], "term": "NEU"})
    assert response.status_code == 200
    assert [item["curve_id"] for item in response.json()["matches"]] == [curve_id]


def test_trendline_respects_dataset_scope(crossplot_client, seeded_crossplot_project):
    dataset_id, _ = _seed_dataset_scope(seeded_crossplot_project)
    response = crossplot_client.post("/crossplot/trendline/classical", json={"well_ids": [seeded_crossplot_project["well_id"]], "dataset_ids": [dataset_id], "x_curve": "NEU", "y_curve": "DEN", "trendline_type": "linear"})
    assert response.status_code == 200
    assert response.json()["n_points"] == 2
