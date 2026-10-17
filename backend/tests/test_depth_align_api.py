"""Manual depth alignment API tests (POST /depth-align/save)."""
import pytest
from fastapi.testclient import TestClient

from database.connection import get_db


def _save(client: TestClient, project: dict[str, str], anchors: list[dict[str, float]], output: dict | None = None):
    body: dict = {
        "reference_curve_id": project["gr_wl"],
        "target_curve_id": project["gr_mwd"],
        "anchors": anchors,
    }
    if output is not None:
        body["output"] = output
    return client.post("/depth-align/save", json=body)


def test_save_alignment_warps_full_resolution_target_onto_reference_grid(
    depth_align_client: TestClient, depth_align_project: dict[str, str],
):
    response = _save(depth_align_client, depth_align_project, [
        {"ref_depth": 1000.0, "tgt_depth": 1000.0},
        {"ref_depth": 1003.0, "tgt_depth": 1003.0},
    ])
    assert response.status_code == 200
    body = response.json()
    assert body["curve"]["curve_name"] == "GR_MWD_ALIGNED"
    assert body["curve"]["dataset_name"] == "Aligned Logs"
    assert body["curve"]["unit"] == "GAPI"
    assert body["curve"]["version_number"] == 1
    assert body["curve"]["point_count"] == 6
    assert body["summary"] == {
        "tie_points": 2, "matched_points": 6, "null_points": 0,
        "mean_abs_shift": 0.0, "max_abs_shift": 0.0,
    }

    data = depth_align_client.get(f"/curve-data/{body['curve']['curve_id']}").json()
    assert data["depth"] == [1000.0, 1001.0, 1002.0, 1003.0, 1004.0, 1005.0]
    # 1001 and 1002 sit against the target's null sample: the non-null
    # neighbour is used (prototype semantics, mirrored by the TS preview).
    assert data["value"] == [20.0, 40.0, 60.0, 60.0, 70.0, 80.0]

    conn = get_db.get_connection()
    parent_row = conn.execute(
        "SELECT parent_curve_id FROM curves WHERE curve_id = ?", [body["curve"]["curve_id"]],
    ).fetchone()
    assert parent_row[0] == depth_align_project["gr_mwd"]
    audit_row = conn.execute(
        "SELECT action_type, object_type, object_name FROM audit_log ORDER BY timestamp DESC LIMIT 1",
    ).fetchone()
    assert audit_row == ("depth_align", "curve", "GR_MWD_ALIGNED")


def test_save_alignment_marks_samples_outside_target_range_as_nulls(
    depth_align_client: TestClient, depth_align_project: dict[str, str],
):
    response = _save(depth_align_client, depth_align_project, [
        {"ref_depth": 1000.0, "tgt_depth": 1000.0},
        {"ref_depth": 1005.0, "tgt_depth": 1008.0},
    ])
    assert response.status_code == 200
    body = response.json()
    assert body["summary"]["matched_points"] == 4
    assert body["summary"]["null_points"] == 2
    assert body["summary"]["mean_abs_shift"] == pytest.approx(1.5)
    assert body["summary"]["max_abs_shift"] == pytest.approx(3.0)

    data = depth_align_client.get(f"/curve-data/{body['curve']['curve_id']}").json()
    values = data["value"]
    assert values[:4] == pytest.approx([20.0, 40.0, 62.0, 78.0])
    assert values[4:] == [None, None]


def test_save_alignment_extends_the_saved_grid_to_the_shifted_target_extent(
    depth_align_client: TestClient, depth_align_project: dict[str, str],
):
    # A single +2 shift: the target's top (1000) maps back to reference 998,
    # so the saved curve extends two units shallower instead of cutting the
    # target data off at the reference range.
    response = _save(depth_align_client, depth_align_project, [
        {"ref_depth": 1000.0, "tgt_depth": 1002.0},
    ])
    assert response.status_code == 200
    body = response.json()
    assert body["curve"]["depth_from"] == 998.0
    assert body["curve"]["depth_to"] == 1005.0
    assert body["summary"]["matched_points"] == 6
    assert body["summary"]["null_points"] == 2

    data = depth_align_client.get(f"/curve-data/{body['curve']['curve_id']}").json()
    assert data["depth"] == [998.0, 999.0, 1000.0, 1001.0, 1002.0, 1003.0, 1004.0, 1005.0]
    assert data["value"][:4] == pytest.approx([20.0, 40.0, 60.0, 60.0])
    assert data["value"][4:6] == [70.0, 80.0]
    assert data["value"][6:] == [None, None]


def test_save_alignment_extends_the_saved_grid_below_for_a_shallower_target(
    depth_align_client: TestClient, depth_align_project: dict[str, str],
):
    # A single -5 shift: the target displays 1005..1010, so the saved grid
    # extends five units deeper instead of cutting the data off.
    response = _save(depth_align_client, depth_align_project, [
        {"ref_depth": 1000.0, "tgt_depth": 995.0},
    ])
    assert response.status_code == 200
    body = response.json()
    assert body["curve"]["depth_from"] == 1000.0
    assert body["curve"]["depth_to"] == 1010.0
    assert body["summary"]["matched_points"] == 6
    assert body["summary"]["null_points"] == 5

    data = depth_align_client.get(f"/curve-data/{body['curve']['curve_id']}").json()
    assert data["depth"] == [1000.0, 1001.0, 1002.0, 1003.0, 1004.0, 1005.0, 1006.0, 1007.0, 1008.0, 1009.0, 1010.0]
    assert data["value"][:5] == [None, None, None, None, None]
    assert data["value"][5:] == pytest.approx([20.0, 40.0, 60.0, 60.0, 70.0, 80.0])


def test_resaving_the_same_alignment_overwrites_and_bumps_the_version(
    depth_align_client: TestClient, depth_align_project: dict[str, str],
):
    anchors = [{"ref_depth": 1000.0, "tgt_depth": 1000.0}, {"ref_depth": 1003.0, "tgt_depth": 1003.0}]
    first = _save(depth_align_client, depth_align_project, anchors).json()
    second = _save(depth_align_client, depth_align_project, anchors).json()
    assert second["curve"]["version_number"] == 2
    assert second["curve"]["curve_id"] != first["curve"]["curve_id"]

    curves = depth_align_client.get(f"/curves?well_id={depth_align_project['well_a']}").json()
    saved = [curve for curve in curves if curve["curve_name"] == "GR_MWD_ALIGNED"]
    assert len(saved) == 1
    conn = get_db.get_connection()
    old_active = conn.execute(
        "SELECT is_active FROM curves WHERE curve_id = ?", [first["curve"]["curve_id"]],
    ).fetchone()
    assert old_active[0] is False


def test_save_alignment_can_keep_both_versions(
    depth_align_client: TestClient, depth_align_project: dict[str, str],
):
    anchors = [{"ref_depth": 1000.0, "tgt_depth": 1000.0}]
    _save(depth_align_client, depth_align_project, anchors, output={"on_conflict": "version"})
    second = _save(depth_align_client, depth_align_project, anchors, output={"on_conflict": "version"}).json()
    assert second["curve"]["curve_name"] == "GR_MWD_ALIGNED"

    curves = depth_align_client.get(f"/curves?well_id={depth_align_project['well_a']}").json()
    names = sorted(curve["curve_name"] for curve in curves if "ALIGNED" in curve["curve_name"])
    assert names == ["GR_MWD_ALIGNED", "GR_MWD_ALIGNED"]


def test_save_alignment_rejects_cross_well_curves(
    depth_align_client: TestClient, depth_align_project: dict[str, str],
):
    response = depth_align_client.post("/depth-align/save", json={
        "reference_curve_id": depth_align_project["gr_wl"],
        "target_curve_id": depth_align_project["gr_b"],
        "anchors": [{"ref_depth": 1000.0, "tgt_depth": 1000.0}],
    })
    assert response.status_code == 400
    assert "same well" in response.json()["detail"]


def test_save_alignment_rejects_same_curve_and_invalid_anchors(
    depth_align_client: TestClient, depth_align_project: dict[str, str],
):
    same = depth_align_client.post("/depth-align/save", json={
        "reference_curve_id": depth_align_project["gr_wl"],
        "target_curve_id": depth_align_project["gr_wl"],
        "anchors": [{"ref_depth": 1000.0, "tgt_depth": 1000.0}],
    })
    assert same.status_code == 200

    folded = _save(depth_align_client, depth_align_project, [
        {"ref_depth": 1000.0, "tgt_depth": 1000.5},
        {"ref_depth": 1003.0, "tgt_depth": 1000.0},
    ])
    assert folded.status_code == 400
    assert "strictly increasing target" in folded.json()["detail"]

    empty = _save(depth_align_client, depth_align_project, [])
    assert empty.status_code == 422

    missing = depth_align_client.post("/depth-align/save", json={
        "reference_curve_id": "00000000-0000-0000-0000-000000000000",
        "target_curve_id": depth_align_project["gr_mwd"],
        "anchors": [{"ref_depth": 1000.0, "tgt_depth": 1000.0}],
    })
    assert missing.status_code == 404
