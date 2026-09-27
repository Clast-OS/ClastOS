"""Ontology read facade over real DuckDB. No mocks for persistence."""
import duckdb
import pytest

from database.schema import init_schema
from ontology.service import describe, get_object, list_links, search_objects


@pytest.fixture
def conn() -> duckdb.DuckDBPyConnection:
    c = duckdb.connect()
    init_schema(c, lightweight=True)
    c.execute(
        "INSERT INTO users (user_id, username, machine_name, role)"
        " VALUES ('tester', 'test', 'test-mach', 'admin')"
    )
    c.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system,"
        " depth_reference, unit_system, created_by, software_version)"
        " VALUES ('p1', 'P1', 'EPSG:4326', 'KB', 'm', 'tester', '0.1.0')"
    )
    c.execute(
        "INSERT INTO wells (well_id, well_name, project_id, loaded_by, is_active)"
        " VALUES ('w1', 'Well-A', 'p1', 'tester', TRUE)"
    )
    c.execute(
        "INSERT INTO wells (well_id, well_name, project_id, loaded_by, is_active)"
        " VALUES ('w2', 'Well-B', 'p1', 'tester', TRUE)"
    )
    c.execute(
        "INSERT INTO datasets (dataset_id, dataset_name, dataset_type, well_id,"
        " depth_type, loaded_by) VALUES ('d1', 'Raw', 'las', 'w1', 'MD', 'tester')"
    )
    c.execute(
        "INSERT INTO curves (curve_id, curve_name, curve_type, unit, depth_from,"
        " depth_to, point_count, well_id, dataset_id, measurement, loaded_by)"
        " VALUES ('c1', 'GR', 'raw', 'GAPI', 100.0, 200.0, 10, 'w1', 'd1',"
        " 'gamma_ray', 'tester')"
    )
    c.execute(
        "INSERT INTO curves (curve_id, curve_name, curve_type, unit, depth_from,"
        " depth_to, point_count, well_id, dataset_id, measurement, loaded_by,"
        " parent_curve_id) VALUES ('c2', 'GR', 'processed', 'GAPI', 100.0, 200.0,"
        " 10, 'w1', 'd1', 'gamma_ray', 'tester', 'c1')"
    )
    c.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system,"
        " depth_reference, unit_system, created_by, software_version)"
        " VALUES ('p2', 'P2', 'EPSG:4326', 'KB', 'm', 'tester', '0.1.0')"
    )
    c.execute(
        "INSERT INTO wells (well_id, well_name, project_id, loaded_by, is_active)"
        " VALUES ('w9', 'Well-Z', 'p2', 'tester', TRUE)"
    )
    c.execute(
        "INSERT INTO datasets (dataset_id, dataset_name, dataset_type, well_id,"
        " depth_type, loaded_by) VALUES ('d9', 'Foreign', 'las', 'w9', 'MD', 'tester')"
    )
    c.execute(
        "INSERT INTO curves (curve_id, curve_name, curve_type, unit, depth_from,"
        " depth_to, point_count, well_id, dataset_id, measurement, loaded_by)"
        " VALUES ('c9', 'GR', 'raw', 'GAPI', 100.0, 200.0, 10, 'w9', 'd9',"
        " 'gamma_ray', 'tester')"
    )
    c.execute(
        "INSERT INTO formation_tops (top_id, well_id, formation_name, top_depth_md,"
        " interpreter, interpretation_date, is_active)"
        " VALUES ('t1', 'w1', 'Brent', 150.0, 'tester', CURRENT_DATE, TRUE)"
    )
    c.execute(
        "INSERT INTO formation_tops (top_id, well_id, formation_name, top_depth_md,"
        " interpreter, interpretation_date, is_active)"
        " VALUES ('t2', 'w1', 'OldPick', 160.0, 'tester', CURRENT_DATE, FALSE)"
    )
    c.execute(
        "INSERT INTO formation_tops (top_id, well_id, formation_name, top_depth_md,"
        " interpreter, interpretation_date, is_active)"
        " VALUES ('t9', 'w9', 'Brent', 150.0, 'tester', CURRENT_DATE, TRUE)"
    )
    c.execute(
        "INSERT INTO zone_datasets (id, well_id, name, kind, envelope_top_md,"
        " envelope_base_md, created_at, updated_at)"
        " VALUES ('z1', 'w1', 'Zonation', 'custom', 100.0, 200.0,"
        " CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
    )
    c.execute(
        "INSERT INTO zone_datasets (id, well_id, name, kind, envelope_top_md,"
        " envelope_base_md, created_at, updated_at)"
        " VALUES ('z9', 'w9', 'Zonation', 'custom', 100.0, 200.0,"
        " CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
    )
    c.execute(
        "INSERT INTO workflows (workflow_id, project_id, workflow_name, created_by,"
        " definition) VALUES ('wf1', 'p1', 'Eval', 'tester', '{}')"
    )
    c.execute(
        "INSERT INTO workflows (workflow_id, project_id, workflow_name, created_by,"
        " definition) VALUES ('wf9', 'p2', 'Eval', 'tester', '{}')"
    )
    c.execute(
        "INSERT INTO vault_files (file_id, project_id, well_id, file_name, file_path,"
        " file_type, file_size_bytes, checksum_sha256, loaded_by)"
        " VALUES ('f1', 'p1', 'w1', 'run1.las', 'vault/run1.las', 'las', 10, 'abc',"
        " 'tester')"
    )
    c.execute(
        "INSERT INTO vault_files (file_id, project_id, well_id, file_name, file_path,"
        " file_type, file_size_bytes, checksum_sha256, loaded_by)"
        " VALUES ('f0', 'p1', NULL, 'loose.las', 'vault/loose.las', 'las', 10, 'def',"
        " 'tester')"
    )
    c.execute(
        "INSERT INTO vault_files (file_id, project_id, well_id, file_name, file_path,"
        " file_type, file_size_bytes, checksum_sha256, loaded_by)"
        " VALUES ('f9', 'p2', 'w9', 'other.las', 'vault/other.las', 'las', 10, 'ghi',"
        " 'tester')"
    )
    c.execute(
        "INSERT INTO vault_files (file_id, project_id, well_id, file_name, file_path,"
        " file_type, file_size_bytes, checksum_sha256, loaded_by)"
        " VALUES ('f8', 'p2', NULL, 'loose2.las', 'vault/loose2.las', 'las', 10,"
        " 'jkl', 'tester')"
    )
    yield c
    c.close()


def test_describe_lists_types_links_interfaces() -> None:
    manifest = describe()
    assert "well" in [t["name"] for t in manifest["object_types"]]  # type: ignore[index]
    assert "well-has-dataset" in [t["name"] for t in manifest["link_types"]]  # type: ignore[index]
    assert "Measurable" in manifest["interfaces"]  # type: ignore[index]


def test_get_well_is_project_scoped(conn: duckdb.DuckDBPyConnection) -> None:
    found = get_object(conn, "p1", "well", "w1")
    assert found is not None and found["label"] == "Well-A"
    assert get_object(conn, "other", "well", "w1") is None


def test_get_curve_carries_family(conn: duckdb.DuckDBPyConnection) -> None:
    found = get_object(conn, "p1", "curve", "c1")
    assert found is not None and found["measurement"] == "gamma_ray"
    assert "Measurable" in (found.get("interfaces") or [])


def test_search_wells(conn: duckdb.DuckDBPyConnection) -> None:
    rows = search_objects(conn, "p1", "well", "well-", 10)
    assert {r["object_id"] for r in rows} == {"w1", "w2"}
    rows = search_objects(conn, "p1", "well", "Well-A", 10)
    assert [r["object_id"] for r in rows] == ["w1"]


def test_links_cover_dataset_and_lineage(conn: duckdb.DuckDBPyConnection) -> None:
    well_links = list_links(conn, "p1", "well", "w1")
    assert ("well-has-dataset", "d1") in {(l["link_type"], l["to_id"]) for l in well_links}
    ds_links = list_links(conn, "p1", "dataset", "d1")
    assert {l["to_id"] for l in ds_links} == {"c1", "c2"}
    lineage = list_links(conn, "p1", "curve", "c1")
    assert ("curve-derived-from-curve", "c2") in {
        (l["link_type"], l["to_id"]) for l in lineage
    }


def test_unknown_type_is_plain_english(conn: duckdb.DuckDBPyConnection) -> None:
    with pytest.raises(ValueError, match="Unknown object type"):
        search_objects(conn, "p1", "nope", "x", 5)


def test_top_get_is_project_scoped(conn: duckdb.DuckDBPyConnection) -> None:
    found = get_object(conn, "p1", "formation_top", "t1")
    assert found is not None and found["label"] == "Brent"
    assert "Interpretable" in (found.get("interfaces") or [])
    assert get_object(conn, "p2", "formation_top", "t1") is None
    assert get_object(conn, "p1", "formation_top", "t2") is None  # inactive
    assert get_object(conn, "p1", "formation_top", "t9") is None  # other project


def test_well_links_cover_tops_and_zones(conn: duckdb.DuckDBPyConnection) -> None:
    pairs = {(l["link_type"], l["to_id"]) for l in list_links(conn, "p1", "well", "w1")}
    assert ("well-has-formation-top", "t1") in pairs
    assert ("well-has-formation-top", "t2") not in pairs
    assert ("well-has-formation-top", "t9") not in pairs
    assert ("well-has-zone-dataset", "z1") in pairs
    assert ("well-has-zone-dataset", "z9") not in pairs


def test_search_datasets_and_tops_are_project_scoped(
    conn: duckdb.DuckDBPyConnection,
) -> None:
    assert {r["object_id"] for r in search_objects(conn, "p1", "dataset", "", 10)} == {"d1"}
    assert {r["object_id"] for r in search_objects(conn, "p2", "dataset", "", 10)} == {"d9"}
    assert [r["object_id"] for r in search_objects(conn, "p1", "formation_top", "Brent", 10)] == ["t1"]
    assert [r["object_id"] for r in search_objects(conn, "p2", "formation_top", "Brent", 10)] == ["t9"]


def test_zone_get_and_search_are_project_scoped(conn: duckdb.DuckDBPyConnection) -> None:
    assert get_object(conn, "p1", "zone_dataset", "z1") is not None
    assert get_object(conn, "p2", "zone_dataset", "z1") is None
    assert [r["object_id"] for r in search_objects(conn, "p1", "zone_dataset", "", 10)] == ["z1"]
    assert [r["object_id"] for r in search_objects(conn, "p2", "zone_dataset", "", 10)] == ["z9"]


def test_workflow_get_and_search_are_project_scoped(
    conn: duckdb.DuckDBPyConnection,
) -> None:
    assert get_object(conn, "p1", "workflow", "wf1") is not None
    assert get_object(conn, "p2", "workflow", "wf1") is None
    assert [r["object_id"] for r in search_objects(conn, "p1", "workflow", "", 10)] == ["wf1"]
    assert [r["object_id"] for r in search_objects(conn, "p2", "workflow", "", 10)] == ["wf9"]


def test_vault_visibility(conn: duckdb.DuckDBPyConnection) -> None:
    assert get_object(conn, "p1", "vault_file", "f1") is not None  # linked in project
    assert get_object(conn, "p1", "vault_file", "f0") is not None  # unlinked, same project
    assert get_object(conn, "p1", "vault_file", "f9") is None  # linked elsewhere
    assert get_object(conn, "p1", "vault_file", "f8") is None  # unlinked elsewhere
    assert get_object(conn, "p2", "vault_file", "f9") is not None
    assert {r["object_id"] for r in search_objects(conn, "p1", "vault_file", ".las", 10)} == {"f1", "f0"}
    assert {r["object_id"] for r in search_objects(conn, "p2", "vault_file", ".las", 10)} == {"f9", "f8"}
