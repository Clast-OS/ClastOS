import uuid
from typing import Any

from database.connection import get_db


def _seed_zone_interval(data: dict[str, Any]) -> str:
    conn = get_db.get_connection()
    row = conn.execute("SELECT id FROM zone_datasets WHERE well_id = ? AND name = 'Zonation'", [data["well_id"]]).fetchone()
    if row:
        return row[0]
    dataset_id = str(uuid.uuid4())
    conn.execute("INSERT INTO zone_datasets (id, well_id, name, kind, envelope_top_md, envelope_base_md, created_at, updated_at) VALUES (?, ?, 'Zonation', 'zonation', 100.0, 102.0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", [dataset_id, data["well_id"]])
    conn.execute("INSERT INTO zone_slots (id, dataset_id, ord, zone_name, top_md, base_md, created_at, updated_at) VALUES (?, ?, 1, 'Reservoir', 100.5, 101.0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", [str(uuid.uuid4()), dataset_id])
    return dataset_id


def test_crossplot_data_respects_zone_interval(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    _seed_zone_interval(data)
    response = crossplot_client.get("/crossplot/data", params={"well_ids": data["well_id"], "x_curve": "NEU", "y_curve": "DEN", "zone_dataset_name": "Zonation", "zone_names": "Reservoir"})
    depths = [point["depth"] for point in response.json()["points"]]
    assert depths == [100.5, 101.0]


def test_trendline_respects_zone_interval(crossplot_client, seeded_crossplot_project: dict[str, Any]) -> None:
    data = seeded_crossplot_project
    _seed_zone_interval(data)
    response = crossplot_client.post("/crossplot/trendline/classical", json={"well_ids": [data["well_id"]], "x_curve": "NEU", "y_curve": "DEN", "trendline_type": "linear", "zone_dataset_name": "Zonation", "zone_names": ["Reservoir"]})
    assert response.status_code == 200
    assert response.json()["n_points"] == 2
