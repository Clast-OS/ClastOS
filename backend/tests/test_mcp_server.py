"""Tests for the read-only MCP endpoint (external agent workspace).

The in-app panel is untouched by this module; these tests pin the new `/mcp`
surface: protocol handshake, tool listing, canvas-context grounding, and
plain-English failures when no project is open.
"""
from __future__ import annotations

import json
import shutil

import pytest
from fastapi.testclient import TestClient

from database.connection import get_db
from database.connection_project import clear_active_project, set_active_project
from main import app


def _mcp_calls(client: TestClient):
    """Stateless endpoint: plain JSON-RPC posts, plain JSON replies."""

    def post(payload: dict):
        return client.post(
            "/mcp",
            json=payload,
            headers={
                "Content-Type": "application/json",
                "Accept": "application/json, text/event-stream",
                # The MCP endpoint enforces DNS-rebinding protection; the
                # TestClient default host ("testserver") is rejected.
                "Host": "127.0.0.1",
            },
        )

    init = post({
        "jsonrpc": "2.0", "id": 1, "method": "initialize",
        "params": {
            "protocolVersion": "2025-03-26", "capabilities": {},
            "clientInfo": {"name": "test", "version": "0"},
        },
    })
    assert init.status_code == 200, init.text

    def call(name: str, arguments: dict | None = None, call_id: int = 2) -> dict:
        resp = post({
            "jsonrpc": "2.0", "id": call_id, "method": "tools/call",
            "params": {"name": name, "arguments": arguments or {}},
        })
        assert resp.status_code == 200, resp.text
        message = resp.json()
        assert "error" not in message, message
        return json.loads(message["result"]["content"][0]["text"])

    listed = post(
        {"jsonrpc": "2.0", "id": 9, "method": "tools/list", "params": {}}
    )
    names = {t["name"] for t in listed.json()["result"]["tools"]}
    return call, names


@pytest.fixture()
def mcp_client(tmp_path, workflow_template_project):
    """Live TestClient (lifespan on) pointed at a real two-well project."""
    path = tmp_path / "mcp_project"
    path.mkdir()
    shutil.copy2(workflow_template_project["db_path"], path / "project.duckdb")
    with TestClient(app) as client:
        get_db.initialize(str(path / "project.duckdb"))
        set_active_project(
            workflow_template_project["project_id"], str(path), "Workflow"
        )
        yield client, workflow_template_project["project_id"]
        get_db.close()
        clear_active_project()


def test_mcp_lists_read_only_tools():
    with TestClient(app) as client:
        _, names = _mcp_calls(client)
    assert names == {
        "get_open_project", "get_canvas_context", "list_wells",
        "search_objects", "get_object_details", "list_links",
        "propose_change", "check_proposal",
    }


def test_get_open_project(mcp_client):
    client, project_id = mcp_client
    call, _ = _mcp_calls(client)
    project = call("get_open_project")
    assert project["project_id"] == project_id
    assert project["project_name"] == "Workflow"
    assert project["unit_system"] == "m"


def test_get_canvas_context_without_snapshot(mcp_client):
    client, _ = mcp_client
    call, _ = _mcp_calls(client)
    assert "error" in call("get_canvas_context")


def test_get_canvas_context_returns_live_snapshot(mcp_client):
    client, _ = mcp_client
    snapshot = {
        "snapshot_id": "snap-mcp",
        "created_at": "2026-05-18T00:00:00Z",
        "source": "passive",
        "project_context": {"active_view": "wellCanvas"},
        "active_hierarchy": {"well_name": "A-1", "selected_curve_name": "GR"},
        "viewport_state": {
            "visible_curve_ids": ["c1"],
            "depth_range": {"top": 1000.0, "base": 1002.0, "unit": "m"},
        },
        "selection_context": {},
        "app_lifecycle": {},
    }
    assert client.put("/agent/context", json=snapshot).status_code == 200
    call, _ = _mcp_calls(client)
    context = call("get_canvas_context")
    assert context["active_hierarchy"]["well_name"] == "A-1"
    assert context["viewport_state"]["depth_range"]["top"] == 1000.0


def test_list_wells_search_details_links(mcp_client):
    client, project_id = mcp_client
    call, _ = _mcp_calls(client)
    wells = call("list_wells")
    assert wells["project_id"] == project_id
    assert {w["well_name"] for w in wells["wells"]} == {"A-1", "B-1"}
    assert all(w["curve_count"] >= 1 for w in wells["wells"])

    found = call("search_objects", {"object_type": "well", "query": "A-1"})
    assert len(found["results"]) == 1
    well_id = found["results"][0]["object_id"]

    details = call(
        "get_object_details", {"object_type": "well", "object_id": well_id}
    )
    assert details["object"]["label"] == "A-1"

    links = call("list_links", {"object_type": "well", "object_id": well_id})
    assert any(
        link["link_type"] == "well-dataset" or "dataset" in link["link_type"]
        for link in links["links"]
    )


def test_unknown_object_type_is_plain_english(mcp_client):
    client, _ = mcp_client
    call, _ = _mcp_calls(client)
    result = call("search_objects", {"object_type": "nope", "query": "x"})
    assert result["error"].startswith("Unknown object type")


def test_no_project_open_is_plain_english():
    with TestClient(app) as client:
        clear_active_project()
        call, _ = _mcp_calls(client)
        assert "error" in call("list_wells")
        assert "error" in call("get_open_project")


def _propose_args(well_id: str) -> dict:
    return {
        "kind": "zones",
        "well_id": well_id,
        "title": "Terminal picks",
        "detail": "Two sands.",
        "dataset_name": "Pi picks",
        "zones": [
            {"name": "Sand A", "top_md": 1000.1, "base_md": 1000.6},
            {"name": "Shale B", "top_md": 1000.7, "base_md": 1001.2},
        ],
    }


def test_propose_change_and_check_verdict(mcp_client):
    client, _ = mcp_client
    call, _ = _mcp_calls(client)
    wells = call("list_wells")
    well_id = wells["wells"][0]["well_id"]

    proposed = call("propose_change", _propose_args(well_id))
    assert proposed["status"] == "pending"
    assert proposed["zone_count"] == 2
    proposal_id = proposed["proposal_id"]

    waiting = call("check_proposal", {"proposal_id": proposal_id, "timeout_s": 1})
    assert waiting["status"] == "pending"
    assert waiting["timed_out"] is True

    decided = client.post(
        f"/proposals/{proposal_id}/decision",
        json={"decision": "accepted", "actor": "tester"},
    )
    assert decided.status_code == 200, decided.text

    verdict = call("check_proposal", {"proposal_id": proposal_id, "timeout_s": 1})
    assert verdict["status"] == "accepted"
    assert verdict["applied_dataset_id"] == decided.json()["applied_dataset_id"]


def test_propose_change_validation(mcp_client):
    client, _ = mcp_client
    call, _ = _mcp_calls(client)
    wells = call("list_wells")
    well_id = wells["wells"][0]["well_id"]

    args = _propose_args(well_id)
    args["kind"] = "rescale"
    assert "error" in call("propose_change", args)

    args = _propose_args("missing-well")
    assert "error" in call("propose_change", args)

    assert "error" in call("check_proposal", {"proposal_id": "nope", "timeout_s": 1})
