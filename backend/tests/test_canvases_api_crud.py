"""Tests for canvas CRUD endpoints: POST/GET/PUT/DELETE /canvases."""
import uuid


def test_canvas_crud_round_trip(canvas_client, canvas_db_transaction):
    canvas_id = str(uuid.uuid4())
    payload = {
        "canvas_id": canvas_id, "name": "Well Canvas 1",
        "canvas_json": {
            "canvasId": canvas_id, "name": "Well Canvas 1", "panels": [],
            "masterViewport": {"depthFrom": 1000, "depthTo": 2000},
            "createdAt": "2026-03-07T10:00:00", "updatedAt": "2026-03-07T10:00:00",
        },
    }
    create_response = canvas_client.post("/canvases", json=payload)
    assert create_response.status_code == 200
    created = create_response.json()
    assert created["canvas_id"] == canvas_id
    assert created["name"] == "Well Canvas 1"
    list_response = canvas_client.get("/canvases")
    assert list_response.status_code == 200
    listed = list_response.json()
    assert len(listed) == 1
    assert listed[0]["canvas_json"]["masterViewport"]["depthFrom"] == 1000
    update_response = canvas_client.put(
        f"/canvases/{canvas_id}",
        json={"name": "Renamed Canvas", "canvas_json": {**payload["canvas_json"], "name": "Renamed Canvas", "masterViewport": {"depthFrom": 1500, "depthTo": 2500}}},
    )
    assert update_response.status_code == 200
    updated = update_response.json()
    assert updated["name"] == "Renamed Canvas"
    assert updated["canvas_json"]["masterViewport"]["depthFrom"] == 1500
    delete_response = canvas_client.delete(f"/canvases/{canvas_id}")
    assert delete_response.status_code == 200
    empty_response = canvas_client.get("/canvases")
    assert empty_response.status_code == 200
    assert empty_response.json() == []
