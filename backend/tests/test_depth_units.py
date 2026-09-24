"""Depth unit conversion on load: file depths reach project units, originals stay raw."""

import numpy as np

from database.connection import get_db
from database.connection_project import get_active_project
from services.depth_units import (
    convert_depths,
    depth_conversion_factor,
    normalize_depth_unit,
)
from tests.agent_tool_runtime import invoke_tool
from tests.workflow_fixtures import workflow_client  # noqa: F401
from vault.vault_store import store_file


def test_normalize_depth_unit():
    assert normalize_depth_unit("M") == "m"
    assert normalize_depth_unit("FT") == "ft"
    assert normalize_depth_unit("F") == "ft"
    assert normalize_depth_unit("in") == "in"
    assert normalize_depth_unit("0.1 in") == "tenth_in"
    assert normalize_depth_unit(".1in") == "tenth_in"
    assert normalize_depth_unit("cm") == "cm"
    assert normalize_depth_unit("GAPI") is None
    assert normalize_depth_unit("") is None
    assert normalize_depth_unit(None) is None


def test_depth_conversion_factor():
    assert depth_conversion_factor("M", "m") == 1.0
    assert depth_conversion_factor("FT", "m") == 0.3048
    assert abs(depth_conversion_factor("m", "ft") - 3.2808399) < 1e-6
    assert abs(depth_conversion_factor("0.1 in", "ft") - 0.1 / 12.0) < 1e-9
    assert depth_conversion_factor("GAPI", "m") is None
    assert depth_conversion_factor("M", "furlongs") is None


def test_convert_depths_values():
    converted, factor = convert_depths(np.array([1000.0, 1000.5]), "FT", "m")
    assert factor == 0.3048
    assert list(converted) == [304.8, 304.9524]
    same, same_factor = convert_depths(np.array([1.0]), "M", "m")
    assert same_factor == 1.0
    assert list(same) == [1.0]


FT_LAS = """~VERSION INFORMATION
 VERS. 2.0 : X
 WRAP. NO : X
~WELL INFORMATION
 STRT.FT 1000.0 : START
 STOP.FT 1001.0 : STOP
 STEP.FT 0.5 : STEP
 NULL. -999.25 : NULL
 WELL. FT-WELL : WELL
~CURVE INFORMATION
 DEPT.FT : DEPTH
 GR .GAPI : GAMMA RAY
~A
 1000.0 50.0
 1000.5 55.0
 1001.0 60.0
"""

TENTH_INCH_LAS = """~VERSION INFORMATION
 VERS. 2.0 : X
 WRAP. NO : X
~WELL INFORMATION
 STRT.0.1 in          78840.00000 : START
 STOP.0.1 in        1388160.00000 : STOP
 STEP.0.1 in             60.00000 : STEP
 NULL.                    -999.25 : NULL
 WELL.                   TENTH-WELL : WELL
~CURVE INFORMATION
 DEPT.0.1 in : DEPTH
 GR  .API    : GAMMA RAY
~A
 78840.0 10.0
 78900.0 11.0
"""


def _commit_las(workflow_client, tmp_path, name: str, text: str) -> dict:
    src = tmp_path / name
    src.write_text(text, encoding="utf-8")
    user_id = get_db.get_connection().execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    stored = store_file(get_active_project()["project_path"], str(src), user_id)
    return invoke_tool("commit_log", {"vault_file_path": stored["file_path"], "file_name": name})


def _depths(well_name: str) -> list:
    conn = get_db.get_connection()
    return conn.execute(
        "SELECT cd.depth, cd.depth_original FROM curve_data cd"
        " JOIN curves c ON cd.curve_id = c.curve_id"
        " JOIN wells w ON c.well_id = w.well_id"
        " WHERE w.well_name = ? AND c.curve_name = 'GR' ORDER BY cd.depth_original",
        [well_name],
    ).fetchall()


def test_commit_converts_ft_depths_to_project_meters(workflow_client, tmp_path):
    result = _commit_las(workflow_client, tmp_path, "ft.las", FT_LAS)

    assert result["status"] == "complete"
    assert result["stats"]["depth_conversion_applied"] is True
    assert result["stats"]["depth_unit_original"] == "FT"
    rows = _depths("FT-WELL")
    assert [r[0] for r in rows] == [304.8, 304.9524, 305.1048]
    assert [r[1] for r in rows] == [1000.0, 1000.5, 1001.0]


def test_commit_converts_tenth_inch_depths(workflow_client, tmp_path):
    result = _commit_las(workflow_client, tmp_path, "tenth.las", TENTH_INCH_LAS)

    assert result["stats"]["depth_conversion_applied"] is True
    rows = _depths("TENTH-WELL")
    assert rows[0][0] == 78840.0 * 0.00254
    assert rows[0][1] == 78840.0


def test_commit_dlis_converts_index_units(workflow_client, tmp_path):
    import dliswriter
    import numpy as _np

    depths_ft = _np.arange(3280.84, 3284.0, 1.64042)  # ~1000-1001 m in feet
    dlis_file = dliswriter.DLISFile()
    lf = dlis_file.add_logical_file(fh_id="FT-FILE")
    lf.add_origin("FT-ORIGIN", company="ClastOS", well_name="FT-DLIS-WELL")
    ch_d = lf.add_channel("DEPT", data=_np.asarray(depths_ft, dtype=_np.float64), units="ft")
    ch_g = lf.add_channel("GR", data=_np.linspace(10.0, 90.0, len(depths_ft)), units="gAPI")
    lf.add_frame("FT-FRAME", channels=[ch_d, ch_g], index_type="BOREHOLE-DEPTH")
    dlis_file.write(str(tmp_path / "ft2.dlis"), input_chunk_size=128)

    user_id = get_db.get_connection().execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    stored = store_file(get_active_project()["project_path"], str(tmp_path / "ft2.dlis"), user_id)
    result = invoke_tool("commit_log", {"vault_file_path": stored["file_path"], "file_name": "ft2.dlis"})

    assert result["status"] == "complete"
    assert result["stats"]["depth_conversion_applied"] is True
    rows = _depths("FT-DLIS-WELL")
    assert abs(rows[0][0] - depths_ft[0] * 0.3048) < 1e-6
    assert rows[0][1] == depths_ft[0]


def _write_case(tmp_path, name: str, dept_line: str):
    path = tmp_path / name
    path.write_text(
        "~VERSION INFORMATION\n VERS. 2.0 : X\n~WELL INFORMATION\n"
        " WELL. U : W\n~CURVE INFORMATION\n"
        f" {dept_line}\n GR .GAPI : G\n~A\n 1.0 2.0\n",
        encoding="utf-8",
    )
    return str(path)


def test_file_depth_unit_ignores_value_slot_junk(tmp_path):
    from services.depth_units import file_depth_unit_las

    assert file_depth_unit_las(_write_case(tmp_path, "a.las", "DEPTH .M UNKNOWN : Measured Depth"), {}, {}) == "M"
    assert file_depth_unit_las(_write_case(tmp_path, "b.las", "DEPTH .M 00 001 00 00 : Depth"), {}, {}) == "M"
    assert file_depth_unit_las(_write_case(tmp_path, "c.las", "DEPT.0.1 in 78840.0 : D"), {}, {}) == "0.1 in"
