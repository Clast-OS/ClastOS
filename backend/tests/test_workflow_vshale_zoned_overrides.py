"""Per-zone override coverage for the Vshale node.

Runs without overrides must be numerically identical whether or not the
scope row carries zones; runs with per-zone manual overrides must apply
each zone's values to exactly that zone's depths.
"""

from __future__ import annotations

from database.connection import get_db
from services.workflow_vshale import compute_vshale
from tests.workflow_fixtures import workflow_client  # noqa: F401


def _gamma_row(zones: list[dict]) -> dict:
    with get_db.locked_connection() as conn:
        row = conn.execute(
            "SELECT c.curve_id, c.well_id, w.well_name, c.dataset_id FROM curves c "
            "JOIN wells w ON c.well_id = w.well_id "
            "WHERE c.curve_name = 'GAMMA' AND w.well_name = 'A-1' LIMIT 1"
        ).fetchone()
    return {
        "curve_id": row[0],
        "well_id": row[1],
        "well_name": row[2],
        "dataset_id": row[3],
        "curve_name": "GAMMA",
        "measurement": "gamma_ray",
        "zones": zones,
    }


ZONES = [
    {"zone_id": "z1", "zone_name": "Upper", "top_md": 1000.0, "base_md": 1001.0},
    {"zone_id": "z2", "zone_name": "Lower", "top_md": 1001.0, "base_md": 1002.0},
]


def test_zoned_run_without_overrides_matches_union(workflow_client):
    """Zones alone change nothing: the same samples, endpoints, and values
    as the unzoned run (A-1 GAMMA is 10/25/55/75/90)."""
    with get_db.locked_connection() as conn:
        zoned = compute_vshale(conn, {"resolved": [_gamma_row(ZONES)]}, {"method": "linear"})
        full = compute_vshale(conn, {"resolved": [_gamma_row([])]}, {"method": "linear"})
    assert zoned[0]["value"] == full[0]["value"]
    assert zoned[0]["summary"]["gr_min_used"] == full[0]["summary"]["gr_min_used"]
    assert zoned[0]["summary"]["zone_details"] == []


def test_per_zone_manual_overrides_apply_per_segment(workflow_client):
    """Manual endpoints on z1 (10..30) and z2 (70..90) compute each depth
    with its own zone; the shared boundary depth follows the later zone."""
    with get_db.locked_connection() as conn:
        row = _gamma_row(ZONES)
        (report,) = compute_vshale(conn, {"resolved": [row]}, {
            "method": "linear",
            "endpoint_overrides": {
                f'{row["well_id"]}:z1': {"gr_min_source": "manual", "gr_min_manual": 10.0, "gr_max_source": "manual", "gr_max_manual": 30.0},
                f'{row["well_id"]}:z2': {"gr_min_source": "manual", "gr_min_manual": 70.0, "gr_max_source": "manual", "gr_max_manual": 90.0},
            },
        })
    assert report["value"] == [0.0, 0.75, 0.0, 0.25, 1.0]
    assert report["summary"]["gr_min_used"] == 13.0
    assert report["summary"]["gr_max_used"] == 87.0
    details = {item["zone_name"]: item for item in report["summary"]["zone_details"]}
    assert details["Upper"]["gr_min_used"] == 10.0
    assert details["Upper"]["gr_max_used"] == 30.0
    assert details["Upper"]["point_count"] == 3
    assert details["Lower"]["gr_min_used"] == 70.0
    assert details["Lower"]["point_count"] == 3


def test_single_zone_override_keeps_legacy_behavior(workflow_client):
    """A single-zone scope still resolves through the well-level key, so a
    zone override behaves exactly as before the segmentation fix."""
    with get_db.locked_connection() as conn:
        row = _gamma_row(ZONES[:1])
        (report,) = compute_vshale(conn, {"resolved": [row]}, {
            "method": "linear",
            "endpoint_overrides": {
                f'{row["well_id"]}:z1': {"gr_min_source": "manual", "gr_min_manual": 10.0, "gr_max_source": "manual", "gr_max_manual": 30.0},
            },
        })
    assert report["value"] == [0.0, 0.75, 1.0, 1.0, 1.0]
    assert report["summary"]["gr_min_used"] == 10.0
    assert report["summary"]["gr_max_used"] == 30.0
