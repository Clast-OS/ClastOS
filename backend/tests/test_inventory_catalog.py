import json

from database.connection import get_db
from services.document_probe import probe_document
from services.inventory_catalog import persist_probe, persist_scan, search_assets
from services.inventory_recommendations import build_load_plan, get_manifest, persist_manifest
from services.semantic_catalog import persist_table_semantics
from services.tabular_probe import probe_table
from tests.workflow_fixtures import workflow_client  # noqa: F401
from tests.agent_tool_runtime import invoke_tool, manifest_rows
import pyarrow as pa
import pyarrow.parquet as parquet
from openpyxl import Workbook
from pypdf import PdfWriter


def test_catalog_persists_scan_search_and_manifest(tmp_path, workflow_client):
    root = tmp_path / "archive"
    root.mkdir()
    (root / "pressure_points.csv").write_text("well,depth,pressure\nA-1,1000,250\n")
    with get_db.locked_connection() as conn:
        result = persist_scan(conn, str(root), [
            {"path": "pressure_points.csv", "ext": "csv", "size": 42, "mtime": 1.0},
            {"path": "notes.txt", "ext": "txt", "size": 10, "mtime": 1.0},
        ])
        assert result["assets"] == 2
        assert search_assets(conn, query="pressure")[0]["asset_kind"] == "tabular"
        plan = persist_manifest(conn, build_load_plan(conn, domain="pressure"))
        assert plan["assets"][0]["priority"] == "P2"
        assert get_manifest(conn, plan["manifest_id"])["status"] == "proposed"


def test_table_probe_persists_pwls_and_missing_osdu_status(tmp_path, workflow_client):
    root = tmp_path / "archive"
    root.mkdir()
    (root / "curves.csv").write_text("DEN,NPHI,well\n2.2,0.18,A-1\n")
    with get_db.locked_connection() as conn:
        persist_scan(conn, str(root), [{"path": "curves.csv", "ext": "csv", "size": 40, "mtime": 1.0}])
        asset = search_assets(conn, query="curves.csv")[0]
        probe = probe_table(str(root), "curves.csv")
        persist_probe(conn, asset["asset_id"], probe)
        semantics = persist_table_semantics(conn, asset["asset_id"], probe["tables"])
    by_name = {row["source_name"]: row for row in semantics}
    with get_db.locked_connection() as conn:
        assert search_assets(conn, measurement="bulk_density")[0]["path"] == "curves.csv"
    assert by_name["DEN"]["measurement"] == "bulk_density"
    assert by_name["DEN"]["osdu"]["business_value_srn"] is None
    assert by_name["DEN"]["osdu"]["status"] == "source_missing"


def test_document_probe_mentions_and_flags_text(tmp_path, workflow_client):
    root = tmp_path / "archive"
    root.mkdir()
    (root / "tops.txt").write_text("Formation tops and pressure points for well A-1")
    result = probe_document(str(root), "tops.txt")
    assert result["text_status"] == "native_text"
    assert "formation" in result["mentions"]
    assert result["ocr_recommended"] is False


def test_document_probe_prefers_suffixed_path_well(tmp_path, workflow_client):
    root = tmp_path / "archive"
    path = root / "01.MUD_LOG" / "15_9-F-1 A"
    path.mkdir(parents=True)
    pdf = path / "MUD_LOG_MD_PLOT.PDF"
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    with pdf.open("wb") as stream:
        writer.write(stream)
    result = probe_document(str(root), "01.MUD_LOG/15_9-F-1 A/MUD_LOG_MD_PLOT.PDF")
    assert result["document_kind"] == "mudlog"
    assert result["well_candidates"] == ["15/9-F-1 A"]


def test_blank_pdf_probe_flags_ocr(tmp_path, workflow_client):
    root = tmp_path / "archive"
    root.mkdir()
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    with (root / "blank.pdf").open("wb") as stream:
        writer.write(stream)
    result = probe_document(str(root), "blank.pdf")
    assert result["text_status"] == "scanned"
    assert result["ocr_recommended"] is True


def test_inventory_tools_search_probe_and_plan(tmp_path, workflow_client):
    root = tmp_path / "archive"
    root.mkdir()
    (root / "pressure_points.csv").write_text("well,depth,pressure\nA-1,1000,250\n")
    with get_db.locked_connection() as conn:
        persist_scan(conn, str(root), [{"path": "pressure_points.csv", "ext": "csv", "size": 42, "mtime": 1.0}])
    assert {"search_inventory", "probe_table", "build_inventory_load_plan"} <= {row["name"] for row in manifest_rows()}
    result = invoke_tool("probe_table", {"root": str(root), "relative_path": "pressure_points.csv"})
    assert result["probe"]["tables"][0]["classification"] == "pressure"
    plan = invoke_tool("build_inventory_load_plan", {"domain": "pressure", "save_manifest": True})
    assert plan["status"] == "proposed"
    with get_db.locked_connection() as conn:
        assert get_manifest(conn, plan["manifest_id"])["status"] == "proposed"
    response = workflow_client.get("/inventory/catalog/assets?query=pressure")
    assert response.status_code == 200
    assert response.json()["assets"]


def test_stage_document_evidence_tool(tmp_path, workflow_client):
    root = tmp_path / "archive"
    root.mkdir()
    (root / "tops.txt").write_text("Formation tops\n15/9-F-15 Brent top 4200 ft\n")
    with get_db.locked_connection() as conn:
        persist_scan(conn, str(root), [{"path": "tops.txt", "ext": "txt", "size": 60, "mtime": 1.0}])
    result = invoke_tool("stage_document_evidence", {"root": str(root), "relative_paths": ["tops.txt"]})
    assert result["count"] == 1
    assert result["staged"][0]["probe"]["document_kind"] == "formation_tops"
    assert result["staged"][0]["semantics"] == []


def test_xlsx_and_parquet_probes(tmp_path, workflow_client):
    root = tmp_path / "archive"
    root.mkdir()
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "tops"
    sheet.append(["well", "formation", "depth"])
    sheet.append(["A-1", "Brent", 1000])
    workbook.save(root / "tops.xlsx")
    table = pa.table({"well": ["A-1"], "pressure": [250.0], "depth": [1000.0]})
    parquet.write_table(table, root / "pressure.parquet")
    assert probe_table(str(root), "tops.xlsx")["tables"][0]["classification"] == "formation_tops"
    assert probe_table(str(root), "pressure.parquet")["tables"][0]["classification"] == "pressure"
