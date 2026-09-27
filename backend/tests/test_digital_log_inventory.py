import duckdb

from database.schema import init_schema
from services.digital_log_inventory import (
    detect_well,
    persist_log_semantics,
    probe_log_structure,
)
from services.inventory_briefing import build_briefing
from services.inventory_catalog import persist_probe, persist_scan
from services.measurement_matrix import build_measurement_matrix
from tests.dlis_fixture_files import write_dlis

LAS_HEADER = (
    "~W\n"
    "STRT .s 1000 : START DATA\n"
    "STOP .s 2000 : STOP DATA\n"
    "NULL . -999.25 : NULL VALUE\n"
    "WELL . 15/9-F-1 A : WELL\n"
    "~C\n"
    "DEPT .s : Depth\n"
    "GR .GAPI : Gamma Ray\n"
    "DEN .G/C3 : Bulk Density\n"
    "~A\n"
    "1000 1 2\n"
    "1010 3 4\n"
)

def test_description_matcher_maps_measurement_and_rejects_qc():
    import duckdb
    from database.schema import init_schema
    from services.semantic_catalog import resolve_semantic
    with duckdb.connect(":memory:") as conn:
        init_schema(conn, lightweight=False)
        # genuine measurement description resolves via the description fallback.
        # The mnemonic must be one PWLS has no property for, otherwise the
        # bridge claims it first and the description step never runs.
        hit = resolve_semantic(conn, "CCLX", dataset_type="las", description="Casing Collar Locator")
        assert hit["measurement"] == "casing_collar_locator"
        assert hit["resolved_via"] == "description_match"
        # CCL itself carries a reviewed PWLS property, so it now resolves through
        # the stronger bridge path rather than the description fallback.
        ccl = resolve_semantic(conn, "CCL", dataset_type="las", description="Casing Collar Locator")
        assert ccl["measurement"] == "casing_collar_locator"
        assert ccl["resolved_via"] == "reviewed_pwls_property_alias"
        # QC / sample channel is NOT conflated into the real measurement
        qc = resolve_semantic(conn, "TICK_GR", dataset_type="las", description="ARC Gamma Ray Samples")
        assert qc.get("measurement") != "gamma_ray"
        assert qc["resolved_via"] == "pwls_native"  # uses its real PWLS property, as a native code
        # unit mismatch is rejected (mnemonic has no PWLS property -> stays unresolved)
        bad = resolve_semantic(conn, "FOO", dataset_type="las", description="Casing Collar Locator", unit="degC")
        assert bad.get("measurement") is None


def test_synthetic_prefix_and_slowness_concept_resolve():
    import duckdb
    from database.schema import init_schema
    from services.semantic_catalog import resolve_semantic
    with duckdb.connect(":memory:") as conn:
        init_schema(conn, lightweight=False)
        # synthetic LFP_ prefix strips to the base curve, unit-gated
        assert resolve_semantic(conn, "LFP_DT", dataset_type="las", unit="us/ft")["measurement"] == "sonic_dt"
        assert resolve_semantic(conn, "LFP_RHOB", dataset_type="las", unit="g/cm3")["measurement"] == "bulk_density"
        assert resolve_semantic(conn, "LFP_TEMP", dataset_type="las", unit="degC")["measurement"] == "temperature"
        # unit keeps PR a poisson ratio (dimensionless) vs PRESS a pressure (bar)
        assert resolve_semantic(conn, "LFP_PR", dataset_type="las", unit="unitless")["measurement"] == "poisson_ratio"
        assert resolve_semantic(conn, "LFP_PRESS", dataset_type="las", unit="bar")["measurement"] == "pressure"
        # "slowness"/"sonic transit" + us/ft -> compressional (default) sonic
        ac = resolve_semantic(conn, "AC", dataset_type="las", description="2 Sonic Transit Time (Slowness)", unit="us/ft")
        assert ac["measurement"] == "sonic_dt"
        # specific property wins over substring: "annulus pressure" not "pressure"
        ap = resolve_semantic(conn, "APRESM", dataset_type="las", description="Annular Pressure", unit="bar")
        assert ap["measurement"] == "annulus_pressure"
        # bit diameter -> bit size via synonym
        assert resolve_semantic(conn, "BDIA", dataset_type="las", description="Bit diameter", unit="in")["measurement"] == "bit_size"



def test_flag_attenuation_and_phase_concepts_resolve():
    import duckdb
    from database.schema import init_schema
    from services.semantic_catalog import resolve_semantic
    with duckdb.connect(":memory:") as conn:
        init_schema(conn, lightweight=False)
        # FLAG mnemonics map to the flag identity
        assert resolve_semantic(conn, "SAND_FLAG", dataset_type="las", description="5 SAND_FLAG:CPI:rC:0001", unit="unitless")["measurement"] == "flag"
        # "unflagged" must NOT match flag (word-boundary)
        assert resolve_semantic(conn, "AWBK_RF", dataset_type="las", description="Unflagged Echo Amplitude minus median amplitude", unit="dB").get("measurement") != "flag"
        # resistivity attenuation / phase -> curated PWLS measurements
        assert resolve_semantic(conn, "RAAEHM", dataset_type="las", description="Resistivity Attenuation - Apparent - CRIM - 2MHz", unit="ohm.m")["measurement"] == "attenuation_resistivity"
        assert resolve_semantic(conn, "RPCEHM", dataset_type="las", description="RPCEHM:COMPOSITE", unit="ohm.m")["measurement"] == "phase_shift_resistivity"
        # LFP_*FLAG synthetic flags
        assert resolve_semantic(conn, "LFP_DTCORFSFLAG", dataset_type="las", unit="unitless")["measurement"] == "flag"

def test_native_pwls_code_registers_as_first_class_measurement(tmp_path):
    import duckdb
    from database.schema import init_schema
    from services.digital_log_inventory import probe_log_structure, persist_log_semantics
    from services.inventory_catalog import persist_probe, persist_scan
    from services.measurement_resolver import resolve_column
    root = tmp_path / "archive"
    root.mkdir()
    las = root / "w.las"
    las.write_text("~W\nSTRT .m 100 : START\nSTOP .m 200 : STOP\nWELL . 1-1-A : WELL\n"
                   "~C\nDEPT .m : Depth\nTICK_GR . : Gamma Ray Samples\n~A\n100 1\n110 2\n")
    with duckdb.connect(":memory:") as conn:
        init_schema(conn, lightweight=False)
        scan = persist_scan(conn, str(root), [{"path": las.name, "ext": "las", "size": 10, "mtime": 1.0}])
        asset_id = conn.execute("SELECT asset_id FROM inventory_assets WHERE source_id = ?", [scan["source_id"]]).fetchone()[0]
        probe = probe_log_structure(str(las))
        persist_probe(conn, asset_id, probe)
        persist_log_semantics(conn, asset_id, probe)
        row = conn.execute(
            "SELECT internal_code, pwls_name, source FROM measurement_pwls_map "
            "WHERE internal_code = 'data_presence_flag'"
        ).fetchone()
        assert row is not None, "native PWLS code should be registered as a native measurement"
        assert row[1] == "data presence flag"
        assert row[2] == "pwls_native"
        # after registration the normal bridge resolves it (self-healing)
        hit = resolve_column(conn, "TICK_GR", dataset_type="las")
        assert hit["measurement"] == "data_presence_flag"
        assert hit["resolved_via"] == "pwls_bridge"


def test_detect_well_normalizes_path_and_header():
    assert detect_well("15_9-F-1 A") == "15/9-F-1 A"
    assert detect_well("15/9-F-15") == "15/9-F-15"
    assert detect_well("/02.LWD/15_9-F-4/run.dlis") == "15/9-F-4"
    assert detect_well(None) == "UNATTRIBUTED"
    assert detect_well("no well here") == "UNATTRIBUTED"


def test_probe_las_marks_index_and_returns_curve_detail(tmp_path):
    las = tmp_path / "w.las"
    las.write_text(LAS_HEADER)
    probe = probe_log_structure(str(las))
    assert probe["status"] == "probed"
    assert probe["format"] == "las"
    assert probe["well"] == "15/9-F-1 A"
    assert (probe["start"], probe["stop"]) == (1000.0, 2000.0)
    roles = {c["mnemonic"]: c["role"] for c in probe["curves"]}
    assert roles["DEPT"] == "index"
    assert roles["GR"] == "curve"
    gr = next(c for c in probe["curves"] if c["mnemonic"] == "GR")
    assert gr["unit"] == "GAPI" and "Gamma" in (gr["description"] or "")
    assert "DEPT" not in probe["mnemonics"]  # index axis is not a measurement


def test_probe_dlis_returns_depth_indexed_curves_with_provenance(tmp_path):
    dlis = write_dlis(tmp_path / "run.dlis", well="15/9-F-4")
    probe = probe_log_structure(dlis)
    assert probe["status"] == "probed"
    assert probe["format"] == "dlis"
    assert probe["curve_count"] == 1  # GR only; DEPT is the index axis
    gr = probe["curves"][0]
    assert gr["mnemonic"] == "GR"
    assert gr["unit"] == "gAPI"
    assert gr["frame"] == "TEST-FRAME"
    assert gr["depth_unit"] == "m"
    assert gr["depth_from"] == 100.0 and gr["depth_to"] == 104.5
    assert probe["frames"] and probe["frames"][0]["depth_indexed"] is True


def test_matrix_reports_per_well_measurements_and_unmapped(tmp_path):
    root = tmp_path / "archive"
    root.mkdir()
    las = root / "15_9-F-1 A.las"
    las.write_text(
        "~W\nSTRT .s 1000 : START DATA\nSTOP .s 2000 : STOP DATA\n"
        "WELL . 15/9-F-1 A : WELL\n"
        "~C\nDEPT .s : Depth\nGR .GAPI : Gamma Ray\nZZQQ1 .X : Mystery\n~A\n1000 1 2\n"
    )
    dlis = write_dlis(root / "15_9-F-1 A.dlis", well="15/9-F-1 A")
    with duckdb.connect(":memory:") as conn:
        init_schema(conn, lightweight=False)
        scan = persist_scan(conn, str(root), [
            {"path": las.name, "ext": "las", "size": 10, "mtime": 1.0},
            {"path": "15_9-F-1 A.dlis", "ext": "dlis", "size": 10, "mtime": 1.0},
        ])
        source_id = scan["source_id"]
        for name in (las.name, "15_9-F-1 A.dlis"):
            asset_id = conn.execute(
                "SELECT asset_id FROM inventory_assets WHERE source_id = ? AND relative_path = ?",
                [source_id, name],
            ).fetchone()[0]
            probe = probe_log_structure(str(root / name))
            probe["path"] = name
            persist_probe(conn, asset_id, probe)
            persist_log_semantics(conn, asset_id, probe)

        matrix = build_measurement_matrix(conn, source_id=source_id)
        well = next(w for w in matrix["wells"] if w["well"] == "15/9-F-1 A")
        codes = {m["measurement_code"] for m in well["measurements"]}
        assert "gamma_ray" in codes
        # GR present in both LAS and DLIS -> both formats on the measurement
        gr = next(m for m in well["measurements"] if m["measurement_code"] == "gamma_ray")
        assert set(gr["formats"]) == {"las", "dlis"}
        assert gr["load_candidate"] is True
        # Unresolved mnemonic is surfaced, not hidden
        assert "ZZQQ1" in {u["mnemonic"] for u in well["unmapped_mnemonics"]}
        assert well["unmapped_mnemonic_count"] >= 1
        assert well["source_formats"] == {"dlis": 1, "las": 1}
        # depth spans are present
        assert gr["depth"]

        briefing = build_briefing(conn, source_id=source_id, persist=False)
        card = next(w for w in briefing["wells"] if w["well"] == "15/9-F-1 A")
        assert "gamma_ray" in card["measurements"]
        assert "ZZQQ1" in card["unmapped_mnemonics"]


def test_well_inventory_summarizes_core_logs_and_special_logs(tmp_path):
    from services.well_inventory import build_well_inventory
    root = tmp_path / "archive"
    (root / "09.CORE" / "15_9-F-1 A").mkdir(parents=True)
    (root / "w.las").write_text(
        "~W\nSTRT .m 100 : S\nSTOP .m 5000 : S\nWELL . 15/9-F-1 A : W\n"
        "~C\nDEPT .m : D\nGR .GAPI : Gamma Ray\nNPHI .V/V : Neutron\nDT .US/F : Sonic\n~A\n"
        "100 1 0.2 3.4\n"
    )
    (root / "09.CORE" / "15_9-F-1 A" / "core.pdf").write_text("core report")
    with duckdb.connect(":memory:") as conn:
        init_schema(conn, lightweight=False)
        files = [
            {"path": "w.las", "ext": "las", "size": 10, "mtime": 1.0},
            {"path": "09.CORE/15_9-F-1 A/core.pdf", "ext": "pdf", "size": 10, "mtime": 1.0},
        ]
        scan = persist_scan(conn, str(root), files)
        las = conn.execute(
            "SELECT asset_id FROM inventory_assets WHERE source_id=? AND relative_path='w.las'",
            [scan["source_id"]],
        ).fetchone()[0]
        probe = probe_log_structure(str(root / "w.las"))
        persist_probe(conn, las, probe)
        persist_log_semantics(conn, las, probe)
        well = build_well_inventory(conn, source_id=scan["source_id"])["wells"][0]
        assert well["well"] == "15/9-F-1 A"
        assert well["has_core"] is True
        assert well["has_digital_logs"] is True
        assert well["measurements"]["count"] >= 3
        assert "nuclear" in well["special_logs"]       # gamma ray present
        assert "acoustic_sonic" in well["special_logs"] # sonic present
        assert "core" in well["data_categories"]
        assert well["group_kind"] == "well_with_logs"
        # interpretation/document-only groups are separated into the analysis queue
        doc_only = build_well_inventory(conn, source_id=scan["source_id"])
        assert "analysis_queue" in doc_only


def test_facies_workbook_extraction_reads_depth_intervals(tmp_path):
    from openpyxl import Workbook
    from services.facies_tops import scan_facies_workbooks
    root = tmp_path / "05.PETROPHYSICAL INTERPRETATION"
    root.mkdir(parents=True)
    wb = Workbook()
    ws = wb.active
    ws.append(["* Well UWI", "Common Well Name", "* Litho Crv Type", "* Source",
               "* Top Depth (meters)", "* Base Depth (meters)", "Litho Class", "Rock Percent (%)"])
    ws.append(["NO 1", "15/9-F-1 A", "GENETIC FACIES", "GM09", "1000.0", "1005.5", "F-TIDAL BAR", "100.0"])
    ws.append(["NO 1", "15/9-F-1 A", "GENETIC FACIES", "GM09", "1005.5", "1012.0", "F-OFFSHORE", "100.0"])
    wb.save(root / "15_9-F-1 A Facies.xlsx")
    result = scan_facies_workbooks(str(root))
    assert result["workbooks"] == 1
    assert result["total_tops"] == 2
    assert result["total_intervals"] == 2
    well = result["wells"][0]
    assert well["well"] == "15/9-F-1 A"
    assert well["depth_from"] == 1000.0
    # depth_to comes from the deepest BASE, not the deepest top
    assert well["depth_to"] == 1012.0
    assert "F-TIDAL BAR" in well["facies_classes"]


def test_detect_well_keeps_sidetracks_and_merges_spellings():
    from services.digital_log_inventory import detect_well
    # sidetracks are distinct wellbores, never merged into the parent
    assert detect_well("15_9-F-11 T2") == "15/9-F-11 T2"
    assert detect_well("15_9-19 BT2") == "15/9-19 BT2"
    assert detect_well("15_9-19 SR") == "15/9-19 SR"
    assert detect_well("15/9-19B T2") == "15/9-19 BT2"
    # spelling variants of one wellbore canonicalize together
    assert detect_well("15/9-F-1A") == "15/9-F-1 A"
    assert detect_well("15/9-F-15A") == "15/9-F-15 A"
    assert detect_well("15/9-F-1-C") == "15/9-F-1 C"
    assert detect_well("15/9-F14") == "15/9-F-14"
    assert detect_well("15/9-F-09") == "15/9-F-9"
    assert detect_well("15/9-F15") == "15/9-F-15"
    assert detect_well("NO_15/9-19_A") == "15/9-19 A"
    assert detect_well("NO_15/9-19_BT2") == "15/9-19 BT2"
    assert detect_well("15-09-19-A") == "15/9-19 A"


def test_detect_well_prefers_directories_over_filename_junk():
    from services.digital_log_inventory import detect_well
    # production filenames embed dates (2014-01-26_1-3_INF_1): the well folder wins
    assert detect_well("10.PRODUCTION LOGS/15_9-F-1 B/RAW/WL_RAW_PROD_CCL-PERF_2014-01-26_1-3_INF_1.ASC") == "15/9-F-1 B"
    # filename tags (CPI/DST/PB numbers) never outrank the directory well
    assert detect_well("05.PETROPHYSICAL INTERPRETATION/15_9-19 A/CPI/15_9-19_A_CPI.las") == "15/9-19 A"
    assert detect_well("14.DIV. REPORTS/15_9-19 A/15-9-19A_018_DST_2B.pdf") == "15/9-19 A"
    assert detect_well("14.DIV. REPORTS/15_9-19 A/15-09-19-A_PB-706-0115.PDF") == "15/9-19 A"
    assert detect_well("14.DIV. REPORTS/15_9-F-1/MUD_LOG_REPORT_15-9-F-1_15-9-F-1 A_15-9-F-1 B.pdf") == "15/9-F-1"


def test_resolve_well_prefers_more_specific_side():
    from services.digital_log_inventory import resolve_well
    # imprecise LFP-style header + precise folder -> folder sidetrack wins
    assert resolve_well("15/9-19", "06.LFP/15_9-19 BT2/159-19BT2_LFP.las") == "15/9-19 BT2"
    # junk header -> path wins; precise header beats imprecise folder
    assert resolve_well("TEST_SAMAP", "04.COMPOSITE/15_9-F-7/WLC.las") == "15/9-F-7"
    assert resolve_well("15/9-F-15 A", "05.X/15_9-F-15/geomod09/x.las") == "15/9-F-15 A"
    assert resolve_well(None, "02.LWD/15_9-F-4/run.dlis") == "15/9-F-4"


def test_persist_uses_description_before_native_identity(tmp_path):
    """A mnemonic with a PWLS-native identity but a description naming a
    curated measurement persists the curated one (single-phase resolve).

    ZZ_BOR token-matches the unmapped "borehole volume" property, so the old
    two-phase persist (mnemonic first, description only when unresolved)
    locked in the native slug and never consulted the description.
    """
    import duckdb
    from database.schema import init_schema
    from services.inventory_catalog import persist_probe, persist_scan
    root = tmp_path / "archive"
    root.mkdir()
    las = root / "w.las"
    las.write_text("~W\nSTRT .m 100 : START\nSTOP .m 200 : STOP\nWELL . 1-1-A : WELL\n"
                   "~C\nDEPT .m : Depth\nZZ_BOR . : Casing Collar Locator\n~A\n100 1\n110 2\n")
    with duckdb.connect(":memory:") as conn:
        init_schema(conn, lightweight=False)
        scan = persist_scan(conn, str(root), [{"path": las.name, "ext": "las", "size": 10, "mtime": 1.0}])
        asset_id = conn.execute("SELECT asset_id FROM inventory_assets WHERE source_id = ?", [scan["source_id"]]).fetchone()[0]
        probe = probe_log_structure(str(las))
        persist_probe(conn, asset_id, probe)
        persist_log_semantics(conn, asset_id, probe)
        row = conn.execute("SELECT measurement_code, mapping_method FROM inventory_semantics "
                           "WHERE asset_id = ? AND source_name = 'ZZ_BOR'", [asset_id]).fetchone()
        assert row[0] == "casing_collar_locator"
        assert row[1] == "description_match"


def test_qc_named_channel_never_promoted_by_terse_description():
    import duckdb
    from database.schema import init_schema
    from services.semantic_catalog import resolve_semantic
    with duckdb.connect(":memory:") as conn:
        init_schema(conn, lightweight=False)
        hit = resolve_semantic(conn, "TICK_GR", dataset_type="las", description="Gamma Ray", unit="GAPI")
        assert hit["measurement"] == "data_presence_flag"
        assert hit["measurement"] != "gamma_ray"
        # a specific quantity still wins over the generic flag word
        gas = resolve_semantic(conn, "ZZMETH", dataset_type="las", description="Methane flag", unit="concentration")
        assert gas["measurement"] == "methane"


def test_facies_join_uses_canonical_well_keys(tmp_path):
    import duckdb
    from database.schema import init_schema
    from services.inventory_catalog import persist_probe, persist_scan
    from services.well_inventory import build_well_inventory
    root = tmp_path / "archive"
    root.mkdir()
    (root / "w.las").write_text(
        "~W\nSTRT .m 100 : S\nSTOP .m 200 : S\nWELL . NO_15/9-19_BT2 : W\n"
        "~C\nDEPT .m : D\nGR .GAPI : Gamma Ray\n~A\n100 1\n"
    )
    with duckdb.connect(":memory:") as conn:
        init_schema(conn, lightweight=False)
        scan = persist_scan(conn, str(root), [{"path": "w.las", "ext": "las", "size": 10, "mtime": 1.0}])
        asset_id = conn.execute("SELECT asset_id FROM inventory_assets WHERE source_id=?",
                                [scan["source_id"]]).fetchone()[0]
        probe = probe_log_structure(str(root / "w.las"))
        persist_probe(conn, asset_id, probe)
        persist_log_semantics(conn, asset_id, probe)
        facies = {"15/9-19 BT2": {"top_count": 5, "intervals": 5, "depth_from": 100.0,
                                  "depth_to": 200.0, "facies_classes": ["F-TIDAL BAR"]}}
        inv = build_well_inventory(conn, source_id=scan["source_id"], facies=facies)
        assert inv["well_count"] == 1
        assert inv["wells"][0]["well"] == "15/9-19 BT2"
        assert inv["wells"][0]["has_tops"] is True
        assert inv["wells"][0]["facies_tops"]["kind"] == "facies_intervals_not_formation_tops"


def test_mixed_unit_depths_not_minmaxed_together(tmp_path):
    import duckdb
    from database.schema import init_schema
    from services.inventory_catalog import persist_probe, persist_scan
    from services.well_inventory import build_well_inventory
    root = tmp_path / "archive"
    root.mkdir()
    (root / "a.las").write_text(
        "~W\nSTRT .m 100 : S\nSTOP .m 200 : S\nWELL . 15/9-F-1 A : W\n"
        "~C\nDEPT .m : D\nGR .GAPI : Gamma Ray\n~A\n100 1\n"
    )
    (root / "b.las").write_text(
        "~W\nSTRT .ft 1000 : S\nSTOP .ft 2000 : S\nWELL . 15/9-F-1 A : W\n"
        "~C\nDEPT .ft : D\nGR .GAPI : Gamma Ray\n~A\n1000 1\n"
    )
    with duckdb.connect(":memory:") as conn:
        init_schema(conn, lightweight=False)
        scan = persist_scan(conn, str(root), [
            {"path": "a.las", "ext": "las", "size": 10, "mtime": 1.0},
            {"path": "b.las", "ext": "las", "size": 10, "mtime": 1.0},
        ])
        for name in ("a.las", "b.las"):
            asset_id = conn.execute("SELECT asset_id FROM inventory_assets WHERE source_id=? AND relative_path=?",
                                    [scan["source_id"], name]).fetchone()[0]
            probe = probe_log_structure(str(root / name))
            persist_probe(conn, asset_id, probe)
            persist_log_semantics(conn, asset_id, probe)
        well = build_well_inventory(conn, source_id=scan["source_id"])["wells"][0]
        assert well["depth"]["mixed_units"] is True
        assert {e["unit"] for e in well["depth"]["by_unit"]} == {"m", "ft"}
        # the legacy single envelope comes from one unit only, never min(m)+max(ft)
        assert not (well["depth"]["from"] == 100 and well["depth"]["to"] == 2000)


def test_unattributed_files_not_counted_as_well(tmp_path):
    import duckdb
    from database.schema import init_schema
    from services.inventory_catalog import persist_probe, persist_scan
    from services.well_inventory import build_well_inventory
    root = tmp_path / "archive"
    root.mkdir()
    (root / "notes.txt").write_text("regional geology with no well token xyzzy")
    with duckdb.connect(":memory:") as conn:
        init_schema(conn, lightweight=False)
        scan = persist_scan(conn, str(root), [{"path": "notes.txt", "ext": "txt", "size": 10, "mtime": 1.0}])
        asset_id = conn.execute("SELECT asset_id FROM inventory_assets WHERE source_id=?",
                                [scan["source_id"]]).fetchone()[0]
        persist_probe(conn, asset_id, {"status": "probed", "well": None, "start": None,
                                       "stop": None, "unit": None, "mnemonics": []})
        inv = build_well_inventory(conn, source_id=scan["source_id"])
        assert inv["well_count"] == 0
        assert all(w["well"] != "UNATTRIBUTED" for w in inv["wells"])
        assert inv["totals"]["unattributed_files"] == 1
        assert inv["unattributed"][0]["file_count"] == 1


def test_tool_lookup_is_deterministic(tmp_path):
    import duckdb
    from database.schema import init_schema
    from services.digital_log_inventory import _pwls_tools_bulk
    with duckdb.connect(":memory:") as conn:
        init_schema(conn, lightweight=False)
        first = _pwls_tools_bulk(conn, ["GR"])
        second = _pwls_tools_bulk(conn, ["GR"])
        assert first == second
        assert first["gr"]["tool_code"] == min(
            r[0] for r in conn.execute(
                "SELECT DISTINCT tool_code FROM pwls_curve_tool_map WHERE mnemonic_norm = 'gr'").fetchall()
        )
