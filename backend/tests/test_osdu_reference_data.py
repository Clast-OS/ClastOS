import duckdb

from database.schema import init_schema
from services.osdu_reference_data import MANIFESTS, OSDU_SOURCE_ID, sync_osdu_m27
from services.semantic_catalog import resolve_semantic


def _record(kind, code, name, template):
    return {"id": template, "data": {"Code": code, "Name": name, "Description": name}}


def test_sync_osdu_imports_values_and_seeds_template_crosswalk(monkeypatch, tmp_path):
    def fake_read(kind, _cache):
        if kind == "LogCurveMainFamily":
            return [_record(kind, "Density", "Density", "{{NAMESPACE}}:reference-data--LogCurveMainFamily:Density")], b"main", "LogCurveMainFamily.1.json"
        if kind == "LogCurveBusinessValue":
            return [_record(kind, "High", "High", "{{NAMESPACE}}:reference-data--LogCurveBusinessValue:High")], b"business", "LogCurveBusinessValue.1.json"
        return [], b"empty", f"{kind}.1.json"

    monkeypatch.setattr("services.osdu_reference_data._read_manifest", fake_read)
    conn = duckdb.connect(":memory:")
    init_schema(conn)
    result = sync_osdu_m27(conn, cache_dir=tmp_path)
    assert result["source_id"] == OSDU_SOURCE_ID
    assert result["values_imported"] == 2
    assert conn.execute("SELECT COUNT(*) FROM osdu_reference_values WHERE is_active").fetchone()[0] == 2
    assert conn.execute("SELECT COUNT(*) FROM semantic_crosswalk WHERE source_id = ?", [OSDU_SOURCE_ID]).fetchone()[0] > 0
    resolved = resolve_semantic(conn, "DEN")
    assert resolved["osdu"]["status"] == "template_only"
    assert resolved["osdu"]["main_family_srn"].endswith("LogCurveMainFamily:Density")
    assert "{{NAMESPACE}}" in resolved["osdu"]["main_family_srn"]
    conn.close()


def test_sync_osdu_can_instantiate_namespace(monkeypatch, tmp_path):
    def fake_read(kind, _cache):
        if kind == "LogCurveMainFamily":
            return [_record(kind, "Density", "Density", "{{NAMESPACE}}:reference-data--LogCurveMainFamily:Density")], b"main", "LogCurveMainFamily.1.json"
        return [], b"empty", f"{kind}.1.json"

    monkeypatch.setattr("services.osdu_reference_data._read_manifest", fake_read)
    conn = duckdb.connect(":memory:")
    init_schema(conn)
    result = sync_osdu_m27(conn, cache_dir=tmp_path, namespace="opdu:project:clastos")
    assert result["status"] == "instantiated"
    assert conn.execute(
        "SELECT COUNT(*) FROM semantic_crosswalk WHERE osdu_main_family_srn LIKE 'opdu:project:clastos:%'"
    ).fetchone()[0] > 0
    conn.close()
