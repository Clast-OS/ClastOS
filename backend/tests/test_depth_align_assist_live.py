"""Live-model integration smoke for the depth-align assist.

These tests exercise the REAL round-trip: agent profile -> llama-server
(text and, when the profile has a vision projector, mmproj image input).
They are opt-in: skipped unless

    CLASTOS_LIVE_MODEL_TESTS=1

is set AND a default agent profile exists. Servers auto-start through
the normal ``ensure_local_server`` path, so running these on a development
machine with a configured profile is:

    cd backend && CLASTOS_LIVE_MODEL_TESTS=1 python -m pytest tests/test_depth_align_assist_live.py -v

Without a profile, or when the server cannot be brought up, they SKIP and
never fail — CI without local models stays green.

Curves are seeded in an in-memory project database via the depth-align
fixtures, so no real LAS data is touched.
"""
from __future__ import annotations

import asyncio
import os

import numpy as np
import pytest

pytestmark = [pytest.mark.live_model]

LIVE_ENV = "CLASTOS_LIVE_MODEL_TESTS"


def _live_requested() -> bool:
    return os.getenv(LIVE_ENV) == "1"


def _has_profile() -> bool:
    try:
        from agent.store import get_default_profile

        return get_default_profile() is not None
    except Exception:
        return False


@pytest.fixture(scope="module")
def _live_guard():
    if not _live_requested():
        pytest.skip(f"set {LIVE_ENV}=1 to run live-model tests")
    if not _has_profile():
        pytest.skip("no default agent profile configured")
    yield


@pytest.fixture
def _live_project(_live_guard, tmp_path) -> dict[str, str]:
    """A real temp project DuckDB so live calls resolve curves like the app."""
    import uuid

    import duckdb

    from database.connection import get_db
    from database.connection_project import set_active_project
    from database.schema import init_schema

    project_path = tmp_path / "live_depth_align"; project_path.mkdir()
    db_path = project_path / "project.duckdb"
    conn = duckdb.connect(str(db_path)); init_schema(conn, lightweight=True)
    user_id, project_id = str(uuid.uuid4()), str(uuid.uuid4())
    conn.execute(
        "INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'tester', 'machine', 'admin')",
        [user_id],
    )
    conn.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) "
        "VALUES (?, 'Live Depth Align', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')",
        [project_id, user_id],
    )
    conn.close()
    get_db.initialize(str(db_path))
    set_active_project(project_id, str(project_path), "Live Depth Align")
    yield {"project_id": project_id, "user_id": user_id}
    get_db.close()


def _seed_pair(conn, project_id: str, user_id: str):
    """Seed one well with a reference curve and a shifted duplicate target."""
    import uuid

    well_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO wells (well_id, project_id, well_name, is_active, loaded_by) VALUES (?, ?, ?, TRUE, ?)",
        [well_id, project_id, "LIVE-TEST-WELL", user_id],
    )
    rng = np.random.default_rng(11)
    depth = np.arange(1000.0, 1010.0, 0.1)  # 100 samples, 10-unit band
    base = np.sin(depth / 1.5) + 0.3 * np.sin(depth / 0.6) + 0.02 * rng.normal(size=depth.size)
    shift = 0.6  # target lags reference by 0.6 units
    tgt_depth = depth - shift

    curve_ids = {}
    for kind, ds_depths, vals in (
        ("ref", depth, base),
        ("tgt", tgt_depth, base),
    ):
        curve_id = str(uuid.uuid4())
        dataset_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO datasets (dataset_id, dataset_name, well_id, dataset_type, depth_type, is_active, loaded_by) "
            "VALUES (?, ?, ?, 'log', 'MD', TRUE, ?)",
            [dataset_id, f"LIVE-{kind}", well_id, user_id],
        )
        conn.execute(
            "INSERT INTO curves (curve_id, dataset_id, curve_name, curve_name_original, well_id, curve_type, unit, "
            "unit_conversion_applied, depth_from, depth_to, point_count, version_number, is_active, loaded_by) "
            "VALUES (?, ?, ?, ?, ?, 'raw', 'gAPI', FALSE, ?, ?, ?, 1, TRUE, ?)",
            [
                curve_id, dataset_id, f"GR_{kind.upper()}", f"GR_{kind.upper()}", well_id,
                float(ds_depths.min()), float(ds_depths.max()), int(ds_depths.size), user_id,
            ],
        )
        rows = [
            (curve_id, float(d), float(d), None if not np.isfinite(v) else float(v), None if not np.isfinite(v) else float(v))
            for d, v in zip(ds_depths, vals)
        ]
        conn.executemany(
            "INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) "
            "VALUES (?, ?, ?, ?, ?, 'gAPI', 0)",
            rows,
        )
        curve_ids[kind] = curve_id
    return well_id, curve_ids["ref"], curve_ids["tgt"]


def _make_profile():
    """Import the local test profile from ~/.clastos if callable, else reuse the default."""
    from agent.store import get_default_profile

    profile = get_default_profile()
    assert profile is not None
    return profile


def test_live_text_assist_roundtrip(_live_project):
    """Real llama-server round-trip: text-only assist proposal path."""
    from database.connection import get_db
    from services.depth_align_assist import suggest_anchors
    from services.local_assist import resolve_profile

    profile = _make_profile()

    with get_db.locked_connection() as conn:
        well_id, ref_id, tgt_id = _seed_pair(conn, _live_project["project_id"], _live_project["user_id"])
        seed_anchor = [{"refDepth": 1001.0, "tgtDepth": 1001.6, "id": "seed-1"}]
        result = asyncio.get_event_loop().run_until_complete(
            suggest_anchors(
                conn, ref_id, tgt_id, seed_anchor,
                profile_id=profile.get("id"),
            )
        )
    assert result["anchors"], "live text assist returned no anchors"
    assert result["anchors"][0]["refDepth"] >= 1000.0
    assert result["model"] == profile.get("model")


def test_live_vision_assist_roundtrip(_live_project):
    """Real mmproj round-trip: one 1:100 chunk, image attached, guarded merge."""
    pytest.importorskip("matplotlib")

    from agent.local_server import is_server_up
    from services.local_assist import resolve_profile

    profile = _make_profile()
    if not profile.get("local_mmproj_path"):
        pytest.skip("default profile has no vision projector (local_mmproj_path); vision round-trip needs mmproj")
    if not profile.get("auto_start") and not is_server_up(str(profile.get("base_url") or "")):
        pytest.skip("local server not running and auto_start disabled; start it or enable auto_start")

    from database.connection import get_db
    from services.depth_align_assist import suggest_anchors

    with get_db.locked_connection() as conn:
        well_id, ref_id, tgt_id = _seed_pair(conn, _live_project["project_id"], _live_project["user_id"])

        anchors_in = [{"refDepth": 1001.0, "tgtDepth": 1001.6, "id": "seed-1"}]
        result = asyncio.get_event_loop().run_until_complete(
            suggest_anchors(
                conn, ref_id, tgt_id, anchors_in,
                profile_id=profile.get("id"),
                vision=True,
                interval={"from": 1000.0, "to": 1010.0},
                chunk_units=10.0,
                max_chunks=2,
            )
        )
    assert result["chunks"] == 1
    assert result["anchors"], "live vision assist returned no anchors"
    assert isinstance(result["score_after"], float)
