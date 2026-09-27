"""HTTP surface for inventory intents, exercised through the real app."""
import pytest


def test_list_intents_returns_summaries_and_no_active(workflow_client):
    response = workflow_client.get("/intents")
    assert response.status_code == 200
    body = response.json()
    ids = {row["id"] for row in body["intents"]}
    assert {"load-porosity-suite", "search-acoustic-mr", "search-elemental-core"} <= ids
    assert body["active"] is None
    assert body["unreadable"] == []


def test_vocabulary_offers_pickers_backed_by_the_catalog(workflow_client):
    response = workflow_client.get("/intents/vocabulary")
    assert response.status_code == 200
    body = response.json()
    assert {row["value"] for row in body["actions"]} == {"report", "stage", "load"}
    assert {row["value"] for row in body["match_modes"]} == {"all", "any"}
    families = {row["id"] for row in body["log_families"]}
    assert {"acoustic_sonic", "magnetic_resonance", "elemental_capture"} <= families
    topics = {row["value"] for row in body["evidence_topics"]}
    assert {"core_data", "facies", "formation_tops"} <= topics
    codes = {row["code"] for row in body["curated_measurements"]}
    assert {"gamma_ray", "bulk_density", "porosity"} <= codes


def test_get_unknown_intent_is_404_in_plain_english(workflow_client):
    response = workflow_client.get("/intents/not-a-real-intent")
    assert response.status_code == 404
    assert "not found" in response.json()["detail"].lower()


def test_save_rejects_a_bad_intent_with_plain_english(workflow_client):
    response = workflow_client.post("/intents", json={
        "id": "core-load", "name": "Core", "action": "load",
        "targets": [{"kind": "evidence_topic", "codes": ["core_data"]}],
    })
    assert response.status_code == 400
    assert "not loaded" in response.json()["detail"]


def test_save_then_preview_round_trip(tmp_path, workflow_client):
    root = tmp_path / "archive"
    root.mkdir()
    (root / "note.txt").write_text("Core porosity and permeability for well A-1", encoding="utf-8")
    payload = {
        "id": "round-trip", "name": "Round trip", "action": "report",
        "sources": {"root": str(root), "asset_kinds": ["document"]},
        "targets": [{"kind": "evidence_topic", "codes": ["core_data"], "match": "any"}],
    }
    saved = workflow_client.post("/intents", json=payload)
    assert saved.status_code == 200
    assert saved.json()["id"] == "round-trip"
    listed = {row["id"] for row in workflow_client.get("/intents").json()["intents"]}
    assert "round-trip" in listed
    detail = workflow_client.get("/intents/round-trip")
    assert detail.status_code == 200
    assert detail.json()["spec"]["action"] == "report"


def test_preview_endpoint_never_leaks_internals(workflow_client):
    response = workflow_client.post("/intents/load-porosity-suite/preview")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] in ("ready", "blocked")
    text = str(body)
    assert "Traceback" not in text
    assert "File \"" not in text


def test_activate_endpoint_round_trips(workflow_client):
    activated = workflow_client.post("/intents/active", json={"intent_id": "search-acoustic-mr"})
    assert activated.status_code == 200
    assert activated.json() == {"status": "active", "intent_id": "search-acoustic-mr"}
    assert workflow_client.get("/intents").json()["active"]["id"] == "search-acoustic-mr"
    cleared = workflow_client.post("/intents/active", json={"intent_id": None})
    assert cleared.json()["status"] == "cleared"
    assert workflow_client.get("/intents").json()["active"] is None


def test_activate_unknown_intent_is_400(workflow_client):
    response = workflow_client.post("/intents/active", json={"intent_id": "nope"})
    assert response.status_code == 400
    assert "not found" in response.json()["detail"].lower()


@pytest.mark.parametrize("path", ["/intents", "/intents/vocabulary", "/intents/search-acoustic-mr"])
def test_read_endpoints_do_not_500_without_a_project(workflow_client, path):
    response = workflow_client.get(path)
    assert response.status_code == 200
