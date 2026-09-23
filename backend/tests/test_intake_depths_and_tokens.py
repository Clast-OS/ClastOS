"""Regressions for the real-archive intake crash and the output token cap."""

import pytest

from agent.model_factory import model_settings
from loaders.las_header_parser import parse_well_section
from services.archive_intake.recon import _aggregate, stages_covered_by_survey


def test_parse_well_section_coerces_depths_or_drops_them():
    good = parse_well_section(
        "~WELL INFORMATION\n"
        " STRT.M 1000.0 : START\n"
        " STOP.M 2005.5 : STOP\n"
        " NULL. -999.25 : NULL\n"
        " WELL. W : NAME\n"
    )
    assert good["STRT"] == 1000.0
    assert good["STOP"] == 2005.5
    assert good["NULL"] == -999.25
    assert good["WELL"] == "W"


def test_parse_well_section_drops_unparseable_depths():
    bad = parse_well_section(
        "~WELL INFORMATION\n"
        " STRT.M 999.25+ : START\n"
        " STOP.M  : STOP\n"
        " STEP.M x : STEP\n"
        " WELL. W : NAME\n"
    )
    assert "STRT" not in bad
    assert "STOP" not in bad
    assert "STEP" not in bad
    assert bad["WELL"] == "W"


def test_parse_las_file_coerces_embedded_unit_depths(tmp_path):
    """lasio returns 'in  78840.0' for STRT.0.1 in headers — extract the number."""
    from services.las_parser_service_parse import parse_las_file

    path = tmp_path / "embedded_unit.las"
    path.write_text(
        "~VERSION INFORMATION\n"
        " VERS. 2.0 : CWLS LOG ASCII STANDARD - VERSION 2.0\n"
        " WRAP. NO : ONE LINE PER DEPTH STEP\n"
        "~WELL INFORMATION\n"
        " STRT.0.1 in          78840.00000 : START DEPTH\n"
        " STOP.0.1 in        1388160.00000 : STOP DEPTH\n"
        " STEP.0.1 in             60.00000 : STEP\n"
        " NULL.                    -999.25 : NULL VALUE\n"
        " WELL.                   15/9-F-4 : WELL\n"
        "~CURVE INFORMATION\n"
        " DEPT.0.1 in : DEPTH\n"
        " GR  .API    : GAMMA RAY\n"
        "~A\n"
        " 78840.0 10.0\n"
        " 78900.0 11.0\n",
        encoding="utf-8",
    )
    result = parse_las_file(str(path), preview_only=True)
    assert result["well_metadata"]["STRT"] == 78840.0
    assert result["well_metadata"]["STOP"] == 1388160.0
    assert result["well_metadata"]["STEP"] == 60.0


def test_aggregate_tolerates_malformed_depth_headers(workflow_client):
    rows = [
        {"path": "weird.las", "well": "WEIRD-1", "start": "999.25+", "stop": "2000.0F", "mnemonics": ["GR"]},
        {"path": "ok.las", "well": "WEIRD-1", "start": 900.0, "stop": 1500.0, "mnemonics": ["NPHI"]},
    ]
    wells = _aggregate([], rows)
    assert len(wells) == 1
    assert wells[0]["depth_from"] == 900.0
    assert wells[0]["depth_to"] == 1500.0


def test_survey_covered_stages_prefix_only():
    assert stages_covered_by_survey(
        ["db-recon", "db-dedup", "las-headers", "curve-inventory"]
    ) == ["db-recon", "db-dedup", "las-headers"]
    assert stages_covered_by_survey(["curve-inventory", "db-recon"]) == []
    assert stages_covered_by_survey([]) == []


@pytest.mark.parametrize("raw,expected", [
    (None, 16384),
    (8192, 8192),
    ("4096", 4096),
    (0, None),
    (-5, None),
    ("abc", 16384),
])
def test_model_settings_max_tokens(raw, expected):
    settings = model_settings({"max_tokens": raw})
    assert settings.get("max_tokens") == expected
