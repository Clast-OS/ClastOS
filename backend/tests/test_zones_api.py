import uuid

def test_zone_edit_keeps_journal_json_serializable(zones_client, zones_project):
    create = zones_client.post("/zones/datasets", json={
        "well_id": zones_project["well_id"],
        "name": "Zonation",
        "kind": "zonation",
        "envelope_top_md": 1000.0,
        "envelope_base_md": 1100.0,
    })
    assert create.status_code == 200
    dataset = create.json()
    slot_id = dataset["slots"][0]["id"]
    edit = zones_client.post(f"/zones/datasets/{dataset['id']}/edit", json={
        "ops": [{"op": "split", "slot_id": slot_id, "split_md": 1050.0}],
        "base_seq": dataset["seq"],
    })
    assert edit.status_code == 200
    body = edit.json()
    assert body["new_seq"] == 1
    assert len(body["slots"]) == 2


def test_zone_dataset_persists_after_connection_restart(zones_client, zones_project):
    opened = zones_client.post("/projects/open", json={"project_path": zones_project["project_path"]})
    assert opened.status_code == 200
    create = zones_client.post("/zones/datasets", json={
        "well_id": zones_project["well_id"],
        "name": "zonation_1",
        "kind": "zonation",
        "envelope_top_md": 1000.0,
        "envelope_base_md": 1100.0,
    })
    assert create.status_code == 200
    opened = zones_client.post("/projects/open", json={"project_path": zones_project["project_path"]})
    assert opened.status_code == 200
    datasets = zones_client.get(f"/zones/datasets?well_id={zones_project['well_id']}")
    assert datasets.status_code == 200
    assert [dataset["name"] for dataset in datasets.json()] == ["zonation_1"]
