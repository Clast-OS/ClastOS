from __future__ import annotations

from database.connection import get_db
from services.workflow_phit import compute_phit
from tests.test_workflow_regressor import _seed_regressor_features
from tests.workflow_fixtures import workflow_client  # noqa: F401


def _phit_scope_config(well_ids: list[str]) -> dict:
    return {
        "requirements": [
            {"axis": "measurement", "value": "bulk_density", "source": "phit_hint"},
            {"axis": "measurement", "value": "neutron_porosity", "source": "phit_hint"},
        ],
        "selection": {
            "well_ids": well_ids,
            "dataset_name_filter": ["FINAL"],
            "curve_name_filter": ["RHOB", "NPHI"],
            "interval": {"mode": "full_dataset", "zonation_dataset_id": None, "zone_ids": []},
        },
    }


def _phit_spec(well_ids: list[str], config: dict) -> dict:
    return {
        "name": "PHIT Workflow",
        "nodes": [
            {"id": "scope", "type": "scope", "config": _phit_scope_config(well_ids)},
            {"id": "phit", "type": "phit", "config": config},
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "phit", "targetPortId": "scope"},
        ],
    }


def test_phit_run_writes_porosity_and_matrix_curves(workflow_client):
    """Scope-matched density + neutron pairs yield PHIT_DN and RHOMA_DN
    curves per well with fully paired frames."""
    wells = _seed_regressor_features()
    spec = _phit_spec([w["id"] for w in wells], {"rhoMf": 1.0})

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    outputs = data["nodes"][1]["outputs"]
    assert outputs["summary"]["total_wells"] == 2
    for well_summary in outputs["summary"]["wells"]:
        assert well_summary["method"] == "bateman_konen"
        assert well_summary["rho_mf_used"] == 1.0
        assert well_summary["point_count"] == 10
        assert well_summary["matrix_point_count"] == 10
    assert outputs["result"][0]["curve_name"] == "PHIT_DN"
    assert outputs["result"][0]["unit"] == "v/v"
    assert outputs["matrix_density"][0]["curve_name"] == "RHOMA_DN"
    assert outputs["matrix_density"][0]["unit"] == "g/cc"

    with get_db.locked_connection() as conn:
        rows = conn.execute(
            "SELECT COUNT(*) FROM curves WHERE curve_name IN ('PHIT_DN', 'RHOMA_DN') AND is_active = TRUE"
        ).fetchone()
    assert rows[0] == 4


def test_phit_missing_neutron_fails_clearly(workflow_client):
    """A scope without a neutron curve refuses with guidance, not a KeyError."""
    wells = _seed_regressor_features()
    config = _phit_scope_config([w["id"] for w in wells])
    config["requirements"] = [
        {"axis": "measurement", "value": "bulk_density", "source": "phit_hint"},
    ]
    config["selection"]["curve_name_filter"] = ["RHOB"]
    spec = {
        "name": "PHIT No Neutron",
        "nodes": [
            {"id": "scope", "type": "scope", "config": config},
            {"id": "phit", "type": "phit", "config": {}},
        ],
        "edges": [
            {"sourceNodeId": "scope", "sourcePortId": "scope", "targetNodeId": "phit", "targetPortId": "scope"},
        ],
    }

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "error", data
    assert "neutron" in data["nodes"][1]["error"]["message"]


def test_phit_rejects_non_positive_filtrate(workflow_client):
    """A non-physical mud filtrate density fails fast with plain English."""
    wells = _seed_regressor_features()
    spec = _phit_spec([w["id"] for w in wells], {"rhoMf": 0.0})

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "error", data
    assert "filtrate" in data["nodes"][1]["error"]["message"]


def test_phit_write_disabled_returns_curves_without_persisting(workflow_client):
    """writeEnabled off still computes both outputs but writes no curves."""
    wells = _seed_regressor_features()
    spec = _phit_spec([wells[0]["id"]], {"rhoMf": 1.0, "writeEnabled": False})

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    outputs = data["nodes"][1]["outputs"]
    assert outputs["summary"]["point_count"] == 10
    assert outputs["result"]["curve_name"] == "PHIT_DN"
    assert outputs["matrix_density"]["curve_name"] == "RHOMA_DN"

    with get_db.locked_connection() as conn:
        rows = conn.execute(
            "SELECT COUNT(*) FROM curves WHERE curve_name IN ('PHIT_DN', 'RHOMA_DN') AND is_active = TRUE"
        ).fetchone()
    assert rows[0] == 0


def test_phit_row_override_changes_filtrate_per_well(workflow_client):
    """A row_overrides entry swaps rhoMf for one well while the other well
    keeps the global value."""
    wells = _seed_regressor_features()
    first, second = wells[0]["id"], wells[1]["id"]
    spec = _phit_spec(
        [first, second],
        {"rhoMf": 1.0, "row_overrides": {f"{first}:full": {"rhoMf": 1.2}}},
    )

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "done", data
    by_well = {item["well_id"]: item for item in data["nodes"][1]["outputs"]["summary"]["wells"]}
    assert by_well[first]["rho_mf_used"] == 1.2
    assert by_well[second]["rho_mf_used"] == 1.0


def test_phit_row_override_with_bad_filtrate_fails_clearly(workflow_client):
    """An invalid per-row filtrate fails with the same plain-English error
    as a bad global one."""
    assert response.status_code == 200
    assert data["status"] == "error", data
    assert "filtrate" in data["nodes"][1]["error"]["message"]


def test_phit_row_override_with_bad_filtrate_fails_clearly(workflow_client):
    """An invalid per-row filtrate fails with the same plain-English error
    as a bad global one."""
    wells = _seed_regressor_features()
    spec = _phit_spec(
        [wells[0]["id"]],
        {"rhoMf": 1.0, "row_overrides": {f'{wells[0]["id"]}:full': {"rhoMf": -2.0}}},
    )

    response = workflow_client.post("/workflow/run", json={"spec": spec})
    data = response.json()

    assert response.status_code == 200
    assert data["status"] == "error", data
    assert "filtrate" in data["nodes"][1]["error"]["message"]


def _phit_pair_rows(zones: list[dict]) -> tuple[dict, dict]:
    with get_db.locked_connection() as conn:
        rows = conn.execute(
            "SELECT c.curve_id, c.curve_name, c.well_id, w.well_name, c.dataset_id "
            "FROM curves c JOIN wells w ON c.well_id = w.well_id "
            "WHERE w.well_name = 'A-1' AND c.curve_name IN ('RHOB', 'NPHI')"
        ).fetchall()
    by_name = {row[1]: row for row in rows}
    density = by_name["RHOB"]
    neutron = by_name["NPHI"]
    base = {"well_id": density[2], "well_name": density[3], "dataset_id": density[4], "zones": zones}
    return (
        {**base, "curve_id": density[0], "curve_name": "RHOB", "measurement": "bulk_density"},
        {**base, "curve_id": neutron[0], "curve_name": "NPHI", "measurement": "neutron_porosity"},
    )


PHIT_ZONES = [
    {"zone_id": "z1", "zone_name": "Upper", "top_md": 1000.0, "base_md": 1002.0},
    {"zone_id": "z2", "zone_name": "Lower", "top_md": 1002.0, "base_md": 1004.5},
]


def test_phit_zoned_run_without_overrides_matches_union(workflow_client):
    """Zones alone change nothing: identical PHIT with or without zones."""
    _seed_regressor_features()
    with get_db.locked_connection() as conn:
        density, neutron = _phit_pair_rows(PHIT_ZONES)
        zoned = compute_phit(conn, {"resolved": [density, neutron]}, {"rhoMf": 1.0})
        plain_density = {**density, "zones": []}
        plain_neutron = {**neutron, "zones": []}
        full = compute_phit(conn, {"resolved": [plain_density, plain_neutron]}, {"rhoMf": 1.0})
    assert zoned[0]["phit"]["value"] == full[0]["phit"]["value"]
    assert zoned[0]["summary"]["zone_details"] == []


def test_phit_per_zone_filtrate_override_applies_per_segment(workflow_client):
    """A rhoMf override on the upper zone changes exactly that zone's
    depths; the lower zone matches the global-filtrate run."""
    _seed_regressor_features()
    with get_db.locked_connection() as conn:
        density, neutron = _phit_pair_rows(PHIT_ZONES)
        well_id = density["well_id"]
        (overridden,) = compute_phit(conn, {"resolved": [density, neutron]}, {
            "rhoMf": 1.0,
            "row_overrides": {f"{well_id}:z1": {"rhoMf": 1.2}},
        })
        plain_density = {**density, "zones": []}
        plain_neutron = {**neutron, "zones": []}
        (baseline,) = compute_phit(conn, {"resolved": [plain_density, plain_neutron]}, {"rhoMf": 1.0})
    depths = overridden["depth"]
    upper = [i for i, depth in enumerate(depths) if depth <= 1002.0]
    lower = [i for i, depth in enumerate(depths) if depth > 1002.0]
    assert upper and lower
    assert any(overridden["phit"]["value"][i] != baseline["phit"]["value"][i] for i in upper)
    assert all(overridden["phit"]["value"][i] == baseline["phit"]["value"][i] for i in lower)
    (detail,) = overridden["summary"]["zone_details"]
    assert detail["zone_name"] == "Upper"
    assert detail["rho_mf_used"] == 1.2
    assert overridden["summary"]["rho_mf_used"] == 1.0
