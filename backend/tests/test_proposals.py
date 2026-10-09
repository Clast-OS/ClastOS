"""Tests for the agent proposal queue (propose/list/decide + zone apply)."""
from __future__ import annotations

from typing import Any

ZONES = [
    {"name": "Sand A", "top_md": 1000.1, "base_md": 1000.6},
    {"name": "Shale B", "top_md": 1000.7, "base_md": 1001.2},
]

_UNSET: Any = object()


def _proposal(client, well_id: str, zones=_UNSET, **overrides):
    body = {
        "well_id": well_id,
        "kind": "zones",
        "title": "Terminal proposal",
        "detail": "From pi.",
        "payload": {"dataset_name": "Pi picks", "zones": ZONES if zones is _UNSET else zones},
        "source": "mcp",
    }
    body.update(overrides)
    return client.post("/proposals", json=body)


def _first_well_id(client) -> str:
    listed = client.post(
        "/mcp",
        json={"jsonrpc": "2.0", "id": 1, "method": "tools/call",
              "params": {"name": "list_wells", "arguments": {}}},
        headers={"Content-Type": "application/json",
                 "Accept": "application/json, text/event-stream",
                 "Host": "127.0.0.1"},
    )
    import json as _json
    text = listed.json()["result"]["content"][0]["text"]
    wells = _json.loads(text)["wells"]
    return wells[0]["well_id"]


def test_propose_and_list_pending(workflow_client):
    well_id = _first_well_id(workflow_client)
    res = _proposal(workflow_client, well_id)
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["status"] == "pending"
    assert [z["name"] for z in data["payload"]["zones"]] == ["Sand A", "Shale B"]

    pending = workflow_client.get("/proposals/pending").json()
    assert [p["proposal_id"] for p in pending] == [data["proposal_id"]]
    assert workflow_client.get("/proposals/pending", params={"well_id": "nope"}).json() == []


def test_propose_validation(workflow_client):
    well_id = _first_well_id(workflow_client)
    overlap = [
        {"name": "X", "top_md": 1000.1, "base_md": 1000.8},
        {"name": "Y", "top_md": 1000.5, "base_md": 1001.0},
    ]
    assert _proposal(workflow_client, well_id, overlap).status_code == 422
    assert _proposal(workflow_client, "missing-well").status_code == 422
    assert _proposal(workflow_client, well_id, None, kind="rescale").status_code == 422
    assert _proposal(workflow_client, well_id, []).status_code == 422


def test_accept_applies_zone_dataset(workflow_client):
    client = workflow_client
    well_id = _first_well_id(client)
    proposal_id = _proposal(client, well_id).json()["proposal_id"]

    decided = client.post(
        f"/proposals/{proposal_id}/decision",
        json={"decision": "accepted", "actor": "tester"},
    )
    assert decided.status_code == 200, decided.text
    data = decided.json()
    assert data["status"] == "accepted"
    assert data["applied_dataset_id"]

    datasets = client.get("/zones/datasets", params={"well_id": well_id}).json()
    names = [d["name"] for d in datasets]
    assert "Pi picks" in names
    detail = client.get(f"/zones/datasets/{data['applied_dataset_id']}").json()
    named = {s["zone_name"]: (s["top_md"], s["base_md"]) for s in detail["slots"]}
    assert named["Sand A"] == (1000.1, 1000.6)
    assert named["Shale B"] == (1000.7, 1001.2)

    # Deciding twice is rejected.
    again = client.post(f"/proposals/{proposal_id}/decision", json={"decision": "rejected"})
    assert again.status_code == 422
    assert client.get("/proposals/pending").json() == []


def test_reject_and_modify(workflow_client):
    client = workflow_client
    well_id = _first_well_id(client)
    rejected_id = _proposal(client, well_id).json()["proposal_id"]
    rejected = client.post(
        f"/proposals/{rejected_id}/decision",
        json={"decision": "rejected", "note": "Not this time."},
    ).json()
    assert rejected["status"] == "rejected"
    assert rejected["decision_note"] == "Not this time."

    modified_id = _proposal(client, well_id).json()["proposal_id"]
    edited = [{"name": "Sand A*", "top_md": 1000.2, "base_md": 1000.5}]
    decided = client.post(
        f"/proposals/{modified_id}/decision",
        json={"decision": "accepted", "zones": edited, "actor": "tester"},
    )
    assert decided.status_code == 200, decided.text
    data = decided.json()
    assert data["status"] == "accepted"
    assert "modified" in (data["decision_note"] or "")
    detail = client.get(f"/zones/datasets/{data['applied_dataset_id']}").json()
    assert {s["zone_name"] for s in detail["slots"] if s["zone_name"]} == {"Sand A*"}


def test_unknown_proposal_is_404(workflow_client):
    res = workflow_client.get("/proposals/does-not-exist")
    assert res.status_code == 404
