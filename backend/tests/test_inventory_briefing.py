import duckdb

from database.schema import init_schema
from services.document_probe import probe_document
from services.inventory_briefing import build_briefing, get_briefing
from services.inventory_catalog import persist_probe, persist_scan
from services.semantic_catalog import persist_named_semantics
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_briefing_rolls_wells_readiness_and_pdf_evidence(tmp_path, workflow_client):
    root = tmp_path / "archive"
    root.mkdir()
    (root / "15_9-F-15.las").write_text("~W\n WELL . 15/9-F-15 :\n~C\n DEPT .M :\n GR .GAPI :\n DEN .G/C3 :\n NPHI .V/V :\n DT .US/F :\n RT .OHMM :\n BS .IN :\n~A\n1000 1 2 3 4 5 6\n")
    (root / "formation_tops.txt").write_text("Formation tops\n15/9-F-15 Brent top 4200 ft\n")
    with duckdb.connect(":memory:") as conn:
        init_schema(conn)
        result = persist_scan(conn, str(root), [
            {"path": "15_9-F-15.las", "ext": "las", "size": 100, "mtime": 1.0},
            {"path": "formation_tops.txt", "ext": "txt", "size": 60, "mtime": 1.0},
        ])
        las_asset = conn.execute(
            "SELECT asset_id FROM inventory_assets WHERE source_id = ? AND relative_path = ?",
            [result["source_id"], "15_9-F-15.las"],
        ).fetchone()[0]
        persist_probe(conn, las_asset, {"status": "probed", "well": "15/9-F-15", "start": 1000,
                                        "stop": 5000, "unit": "m", "mnemonics": ["GR", "DEN", "NPHI", "DT", "RT", "BS"]})
        persist_named_semantics(conn, las_asset, ["GR", "DEN", "NPHI", "DT", "RT", "BS"],
                                dataset_type="las", depth_from=1000, depth_to=5000, depth_unit="m")
        text_asset = conn.execute(
            "SELECT asset_id FROM inventory_assets WHERE source_id = ? AND relative_path = ?",
            [result["source_id"], "formation_tops.txt"],
        ).fetchone()[0]
        persist_probe(conn, text_asset, probe_document(str(root), "formation_tops.txt"))
        briefing = build_briefing(conn, source_id=result["source_id"], persist=True)
        assert briefing["well_count"] == 1
        well = briefing["wells"][0]
        assert well["well"] == "15/9-F-15"
        assert well["coverage_status"] == "measurement_coverage_present"
        assert well["depth_from"] == 1000
        assert well["document_evidence"][0]["kind"] == "formation_tops"
        assert briefing["document_candidate_count"] >= 1
        assert get_briefing(conn, briefing["briefing_id"])["briefing"]["well_count"] == 1
