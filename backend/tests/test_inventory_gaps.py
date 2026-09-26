"""Regression tests for the in-ClastOS inventory gaps closed after the review.

Covers: LIS79 structure parsing (synthetic fixture, no archive dependency),
ASC probing (curve-table + listing flavors), the pressure-LAS variant probe,
per-run DLIS tool attribution, and the well-inventory agent tool wiring.
"""
from __future__ import annotations

import struct

# rep-68 words generated once from known values (round-trip verified).
W100 = bytes.fromhex("43E40000")
W50 = bytes.fromhex("43640000")
W200 = bytes.fromhex("44640000")
W60 = bytes.fromhex("43780000")
W300 = bytes.fromhex("44CB0000")
W70 = bytes.fromhex("43C60000")
ABSENT = bytes.fromhex("BA831800")


def _cb(typ: int, rc: int, size: int, mnem: bytes, units: bytes, value: bytes) -> bytes:
    assert len(mnem) == 4 and len(units) == 4 and len(value) == size
    return bytes((typ, rc, size, 0)) + mnem + units + value


def _dsb(mnem: bytes, units: bytes, rep: int = 68, size: int = 4, samples: int = 1) -> bytes:
    return struct.pack(">4s6s8s4sI2h3x2B5x", mnem, b" " * 6, b" " * 8, units,
                       0, 1, size, samples, rep)


def _eb(typ: int, size: int, rep: int, value: bytes | None = None) -> bytes:
    value = b"" if value is None else value
    assert len(value) == size
    return bytes((typ, size, rep)) + value


def _pr(body: bytes, successor: bool = False) -> bytes:
    attr = 0x0001 if successor else 0x0000
    return struct.pack(">HH", len(body) + 4, attr) + body


def _tif_set(prs: list[bytes], prev: int, start: int, nxt: int) -> tuple[bytes, int]:
    blob = b"".join(prs)
    marker = struct.pack("<III", 0, prev, nxt if nxt else 0)
    return marker + blob, start + 12 + len(blob)


def build_mini_lis() -> bytes:
    """Reel/tape/file heads, consult (well 15/9-F-99), DFSR (DEPT/GR),
    six data frames, file trailer — data PRs carry per-PR data headers."""
    lr = bytearray()
    lr += bytes((132, 0)) + b" " * 126
    lr += bytes((130, 0)) + b" " * 126
    lr += bytes((128, 0)) + b"LIS1 TEST" + b" " * 47
    lr += bytes((34, 0))
    lr += _cb(73, 65, 4, b"TYPE", b"    ", b"CONS")
    lr += _cb(0, 65, 4, b"MNEM", b"    ", b"WN  ")
    lr += _cb(69, 65, 9, b"VALU", b"    ", b"15/9-F-99")
    lr += bytes((64, 0))
    lr += _eb(4, 1, 66, b"\xff") + _eb(13, 1, 66, b"\x00") + _eb(14, 4, 65, b"M   ")
    lr += _eb(0, 0, 66)
    lr += _dsb(b"DEPT", b"M   ") + _dsb(b"GR  ", b"GAPI")
    frames = [(W100, W50), (W200, W60), (W300, W70), (ABSENT, W50), (W200, ABSENT), (W300, W70)]
    data = b"".join(dept + gr for dept, gr in frames)
    head_part = bytes(lr)
    # Layout A (as-written by Georeel-style writers): every data PR carries
    # its own 2-byte data header plus whole frames.
    data_prs = [b"\x00\x00" + data[0:16], b"\x00\x00" + data[16:32], b"\x00\x00" + data[32:48]]
    head_prs: list[bytes] = []
    pos = 0
    for size in (211, 211):
        head_prs.append(bytes(head_part[pos:pos + size]))
        pos += size
    head_prs.append(bytes(head_part[pos:]))
    lr_tails = bytes((129, 0)) + b" " * 56
    # chunk heads + tails into PRs; data PRs already framed
    prs: list[bytes] = head_prs + data_prs + [lr_tails]
    groups = [prs[:3], prs[3:]]
    # cumulative set offsets for the forward/back links, plus EOF tapemark
    blob0 = b"".join(_pr(c, False) for c in groups[0])
    blob1 = b"".join(_pr(c, False) for c in groups[1])
    s0, s1 = 0, 12 + len(blob0)
    eof = s1 + 12 + len(blob1)
    out = b""
    out += struct.pack("<III", 0, 0, s1) + blob0
    out += struct.pack("<III", 0, s0, eof) + blob1
    out += struct.pack("<III", 1, s1, eof + 12)
    return out


def test_lis_parser_reads_synthetic_file(tmp_path):
    from loaders.lis_parser import describe_lis_file
    path = tmp_path / "mini.lis"
    path.write_bytes(build_mini_lis())
    described = describe_lis_file(str(path))
    assert described["file_type"] == "lis"
    assert described["well_metadata"]["WELL"] == "15/9-F-99"
    frames = described["logical_files"][0]["frames"]
    assert len(frames) == 1
    frame = frames[0]
    assert frame["channel_count"] == 2
    assert [c["name"] for c in frame["channels"]] == ["DEPT", "GR"]
    assert frame["index_channel"] == "DEPT"
    assert frame["index_unit"] == "M"
    assert frame["depth_indexed"] is True
    assert (frame["index_min"], frame["index_max"]) == (100.0, 300.0)
    assert frame["x_span_frames"] == 6


def test_lis_probe_end_to_end(tmp_path):
    import duckdb
    from database.schema import init_schema
    from services.digital_log_inventory import probe_log_structure, persist_log_semantics
    from services.inventory_catalog import persist_probe, persist_scan
    path = tmp_path / "mini.lis"
    path.write_bytes(build_mini_lis())
    probe = probe_log_structure(str(path))
    assert probe["status"] == "probed"
    assert probe["format"] == "lis"
    assert probe["well"] == "15/9-F-99"
    assert probe["curve_count"] == 1  # DEPT is the index axis
    assert probe["mnemonics"] == ["GR"]
    with duckdb.connect(":memory:") as conn:
        init_schema(conn, lightweight=False)
        scan = persist_scan(conn, str(tmp_path), [{"path": path.name, "ext": "lis", "size": 10, "mtime": 1.0}])
        asset_id = conn.execute("SELECT asset_id FROM inventory_assets WHERE source_id = ?",
                                [scan["source_id"]]).fetchone()[0]
        persist_probe(conn, asset_id, probe)
        n = persist_log_semantics(conn, asset_id, probe)
        assert n == 1
        row = conn.execute("SELECT measurement_code FROM inventory_semantics WHERE asset_id = ?",
                           [asset_id]).fetchone()
        assert row[0] == "gamma_ray"


def test_lis_rejects_truncated_file(tmp_path):
    from loaders.lis_parser import describe_lis_file
    import pytest
    path = tmp_path / "cut.lis"
    path.write_bytes(build_mini_lis()[:400])
    with pytest.raises(Exception):
        describe_lis_file(str(path))


def test_asc_curve_table_probe(tmp_path):
    from services.tabular_probe import probe_table
    root = tmp_path / "archive" / "03.PRESSURE"
    root.mkdir(parents=True)
    asc = root / "PRESS.ASC"
    asc.write_text(
        "OPERATOR     : STATOIL\nWELL         : 15/9-F-1\n\nPRESSURE DATA:\n\n\n"
        "Curve Name\tCurve description\t        Unit\n"
        "------------------------------------------------------\n"
        "DEPTH\t        Measured Depth\t                M\n"
        "PRES_FORM\tFormation pressure\t        BAR\n"
        "PRES_QUAL\tTest Quality*\t                None\n"
    )
    probe = probe_table(str(root), asc.name)
    assert probe["format"] == "asc"
    assert probe.get("well") == "15/9-F-1"
    table = probe["tables"][0]
    assert table["classification"] == "pressure"
    by_name = {c["name"]: c for c in table["columns"]}
    assert by_name["PRES_FORM"]["description"] == "Formation pressure"
    assert by_name["PRES_FORM"]["unit"] == "BAR"
    assert by_name["PRES_QUAL"]["unit"] is None


def test_asc_listing_probe_extracts_well_and_refs(tmp_path):
    from services.tabular_probe import probe_table
    root = tmp_path / "archive"
    root.mkdir()
    asc = root / "info.asc"
    asc.write_text("OPERATOR: STATOIL\nWELL\t: 15/9-19 A\n\n01.TIF\t: COMPENSATED NEUTRON LOG\n")
    probe = probe_table(str(root), asc.name)
    assert probe.get("well") == "15/9-19 A"
    assert "01.TIF" in (probe.get("references") or [])


def test_asc_columns_resolve_with_descriptions(tmp_path):
    import duckdb
    from database.schema import init_schema
    from services.semantic_catalog import persist_table_semantics
    with duckdb.connect(":memory:") as conn:
        init_schema(conn, lightweight=False)
        rows = persist_table_semantics(
            conn, "asset-1",
            [{"table_name": "t", "columns": [
                {"name": "PRES_FORM", "description": "Formation pressure", "unit": "BAR"},
                {"name": "DEPTH", "description": "Measured Depth", "unit": "M"},
            ]}])
        by_name = {r["source_name"]: r for r in rows}
        assert by_name["PRES_FORM"]["measurement"] == "pressure"
        assert by_name["PRES_FORM"]["resolved_via"] == "description_match"


def test_pressure_las_variant_probe(tmp_path):
    from services.digital_log_inventory import probe_log_structure
    las = tmp_path / "run.LAS"
    las.write_text(
        "~Version Information\n"
        "VERS.       3.0     :LAS test\n"
        "~Well Information Block\n"
        "STRT.      00:23:28 02-Jun-09   : START INDEX\n"
        "STOP.      00:31:19 02-Jun-09   : STOP INDEX\n"
        "STEP.                  0.0625   : STEP\n"
        "NULL.                 -999.25   : NULL\n"
        "WELL.                 15/9-F-10 : Well name\n"
        "~Parameter\n"
        "MD.M             5215.00    :Measured Depth {F}\n"
        "TVD.M            2949.58    :Tvd of the test{F}\n"
        "~Phase_Definition_RMDATA\n"
        "TIME.S                      : time {AS}\n"
        "AQAP.BAR                    : FPWD Quartz Gauge Pressure Raw {AF}\n"
        "AQAT.DEGC                   : FPWD Quartz Gauge temperature {AF}\n"
    )
    probe = probe_log_structure(str(las))
    assert probe["status"] == "probed"
    assert probe.get("variant") == "time_indexed_station"
    assert probe["well"] == "15/9-F-10"
    assert probe["start"] is None and probe["stop"] is None
    assert probe.get("station_md") == 5215.0
    assert set(probe["mnemonics"]) == {"AQAP", "AQAT"}


def test_channel_tool_extraction_is_safe():
    from loaders.dlis_parser import _channel_tool

    class _Source:
        name = "ECO6"

    class _Channel:
        source = _Source()

    assert _channel_tool(_Channel()) == "ECO6"
    assert _channel_tool(object()) is None

    class _Boom:
        @property
        def source(self):
            raise RuntimeError("nope")

    assert _channel_tool(_Boom()) is None


def test_well_inventory_agent_tools_registered():
    from agent.tools import get_tools_for_domain
    from agent.tools.well_inventory import get_well_inventory_tools
    tools = get_well_inventory_tools()
    assert {t.name for t in tools} == {"scan_facies_workbooks", "build_well_inventory"}
    domain = get_tools_for_domain("data")
    assert {"scan_facies_workbooks", "build_well_inventory"} <= {t.name for t in domain}
