"""Commit service tests: well naming from metadata, reuse, and well data endpoints."""
import os
import uuid

import duckdb
import pytest

from database.schema import init_schema
from database.connection import get_db
from services.capillary_pressure_commit_service import commit_capillary_file

EXAMPLES = os.environ.get(
    "CAPILLARY_EXAMPLES_DIR",
    "/Users/evaristo_ariza/Side_Projects/Capillary_Pressure/examples",
)

needs_examples = pytest.mark.skipif(
    not os.path.isdir(EXAMPLES), reason=f"examples dir not found: {EXAMPLES}"
)


def _path(rel):
    return os.path.join(EXAMPLES, rel)


@pytest.fixture()
def db():
    conn = duckdb.connect(":memory:")
    init_schema(conn)
    project_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?,?,?,?,?,?,?)",
        [project_id, "TestProj", "WGS84", "MSL", "m", "SYSTEM", "1.0"],
    )
    previous = get_db._connection
    get_db._connection = conn
    yield conn, project_id
    get_db._connection = previous


@needs_examples
def test_commit_names_well_from_file_metadata(db):
    conn, pid = db
    result = commit_capillary_file(conn, _path("centrifuge/centrifuge_example.csv"), None, None, "centrifuge_example.csv", pid)
    assert result["well_created"] is True
    assert result["well_name"] == "Example Well 1"
    wells = conn.execute("SELECT well_name FROM wells").fetchall()
    assert wells == [("Example Well 1",)]


@needs_examples
def test_commit_reuses_existing_well_by_metadata_name(db):
    conn, pid = db
    first = commit_capillary_file(conn, _path("centrifuge/centrifuge_example.csv"), None, None, "centrifuge_example.csv", pid)
    second = commit_capillary_file(conn, _path("porous_plate/porous_plate_example.csv"), None, None, "porous_plate_example.csv", pid)
    assert second["well_created"] is False
    assert second["well_id"] == first["well_id"]
    assert conn.execute("SELECT COUNT(*) FROM wells").fetchone()[0] == 1
    assert conn.execute("SELECT COUNT(*) FROM cp_datasets").fetchone()[0] == 2


@needs_examples
def test_depth_converted_from_feet(db):
    conn, pid = db
    commit_capillary_file(conn, _path("centrifuge/centrifuge_example.csv"), None, None, "centrifuge_example.csv", pid)
    # depth metadata says 2500 ft -> ~762 m
    depth = conn.execute("SELECT depth_m FROM cp_samples").fetchone()[0]
    assert depth == pytest.approx(762.0, abs=0.5)


@needs_examples
def test_well_datasets_and_summary_endpoints(db):
    conn, pid = db
    first = commit_capillary_file(conn, _path("centrifuge/centrifuge_example.csv"), None, None, "centrifuge_example.csv", pid)
    commit_capillary_file(conn, _path("porous_plate/porous_plate_example.csv"), None, None, "porous_plate_example.csv", pid)

    from api.capillary_pressure import well_datasets, well_summary

    data = well_datasets(first["well_id"])
    assert len(data["datasets"]) == 2
    ds = data["datasets"][0]
    assert ds["measurement_type"] == "CENTRIFUGE"
    sample = ds["samples"][0]
    assert sample["sample_name"] == "Berea Sandstone Plug C"
    assert sample["porosity"] == pytest.approx(0.225)
    assert len(sample["points"]) == 8
    assert "_raw_columns" in sample["metadata"]
    assert sample["points"][0]["raw"] is not None

    summary = well_summary(first["well_id"])
    assert len(summary["datasets"]) == 2
    assert sum(d["sample_count"] for d in summary["datasets"]) == 2


def test_well_summary_empty_for_unknown_well(db):
    from api.capillary_pressure import well_summary
    summary = well_summary("no-such-well")
    assert summary["datasets"] == []


@needs_examples
def test_no_derived_dataset_when_file_has_no_poro_perm(db):
    conn, pid = db
    # HARVEY2 rawdata has sample depths but no porosity/permeability values
    result = commit_capillary_file(
        conn, _path("MICP/HARVEY2_PP_rawdata_CoreLab.xlsx"), None, None,
        "HARVEY2_PP_rawdata_CoreLab.xlsx", pid,
    )
    assert result["well_id"] is not None
    assert result["derived_dataset_id"] is None
    assert result["porosity_curve_id"] is None
    assert result["permeability_curve_id"] is None
    assert conn.execute("SELECT COUNT(*) FROM datasets WHERE dataset_type = 'capillary_derived'").fetchone()[0] == 0
    assert conn.execute("SELECT COUNT(*) FROM curves WHERE curve_name IN ('PORO_CP', 'PERM_CP')").fetchone()[0] == 0


@needs_examples
def test_derived_curves_only_for_measurements_present(db):
    conn, pid = db
    # centrifuge example carries porosity but no permeability
    result = commit_capillary_file(
        conn, _path("centrifuge/centrifuge_example.csv"), None, None,
        "centrifuge_example.csv", pid,
    )
    assert result["derived_dataset_id"] is not None
    assert result["porosity_curve_id"] is not None
    assert result["permeability_curve_id"] is None
    names = conn.execute(
        "SELECT curve_name FROM curves WHERE dataset_id = ?", [result["derived_dataset_id"]]
    ).fetchall()
    assert names == [("PORO_CP",)]
    points = conn.execute(
        "SELECT COUNT(*) FROM curve_data WHERE curve_id = ?", [result["porosity_curve_id"]]
    ).fetchone()[0]
    assert points == 1


@needs_examples
def test_delete_dataset_removes_derived_curves(db):
    conn, pid = db
    result = commit_capillary_file(
        conn, _path("porous_plate/porous_plate_example.csv"), None, None,
        "porous_plate_example.csv", pid,
    )
    assert result["derived_dataset_id"] is not None

    from api.capillary_pressure import delete_dataset
    out = delete_dataset(result["dataset_id"])
    assert out["deleted"] is True

    assert conn.execute("SELECT COUNT(*) FROM cp_datasets").fetchone()[0] == 0
    assert conn.execute("SELECT COUNT(*) FROM cp_samples").fetchone()[0] == 0
    assert conn.execute("SELECT COUNT(*) FROM cp_points").fetchone()[0] == 0
    assert conn.execute(
        "SELECT COUNT(*) FROM datasets WHERE dataset_id = ?", [result["derived_dataset_id"]]
    ).fetchone()[0] == 0
    assert conn.execute("SELECT COUNT(*) FROM curves").fetchone()[0] == 0
    assert conn.execute("SELECT COUNT(*) FROM curve_data").fetchone()[0] == 0
    # the well itself survives
    assert conn.execute("SELECT COUNT(*) FROM wells").fetchone()[0] == 1


@needs_examples
def test_commit_after_well_deleted_creates_new_active_well(db):
    from database.project_entities import soft_delete_well

    conn, pid = db
    first = commit_capillary_file(
        conn, _path("centrifuge/centrifuge_example.csv"), None, None,
        "centrifuge_example.csv", pid,
    )
    assert first["well_created"] is True
    soft_delete_well(conn, first["well_id"])

    second = commit_capillary_file(
        conn, _path("centrifuge/centrifuge_example.csv"), None, None,
        "centrifuge_example.csv", pid,
    )
    # must not reuse (and thus stay hidden behind) the soft-deleted well
    assert second["well_created"] is True
    assert second["well_id"] != first["well_id"]
    assert conn.execute("SELECT well_id FROM wells WHERE is_active = TRUE").fetchall() == [(second["well_id"],)]
    assert conn.execute("SELECT COUNT(*) FROM wells WHERE is_active = FALSE").fetchone()[0] == 1
