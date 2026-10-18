"""Capillary pressure parser tests."""
import os
import pytest
from loaders.capillary_pressure_parser import parse_capillary_file
from loaders.cp_detection import detect_measurement_type

EXAMPLES = os.environ.get(
    "CAPILLARY_EXAMPLES_DIR",
    "/Users/evaristo_ariza/Side_Projects/Capillary_Pressure/examples",
)

needs_examples = pytest.mark.skipif(
    not os.path.isdir(EXAMPLES), reason=f"examples dir not found: {EXAMPLES}"
)


def _p(rel):
    return os.path.join(EXAMPLES, rel)


@needs_examples
def test_parse_autopore_rpt():
    r = parse_capillary_file(_p("MICP/autopore_III_IV_example.rpt"))
    assert r["measurement_type"] == "MICP"
    assert len(r["samples"]) == 1
    s = r["samples"][0]
    assert s["row_count"] == 18
    assert s["raw_columns"] == ["Pressure (psia)", "Intrusion Volume (mL)"]
    assert s["metadata"]["hg_density_g_ml"] == "10.0"


@needs_examples
def test_parse_quantachrome():
    r = parse_capillary_file(_p("MICP/quantachrome_example.txt"))
    assert r["measurement_type"] == "MICP"
    assert len(r["samples"]) == 1
    assert r["samples"][0]["row_count"] == 16


@needs_examples
def test_parse_belpore():
    r = parse_capillary_file(_p("MICP/belpore_example.txt"))
    assert r["measurement_type"] == "MICP"
    s = r["samples"][0]
    assert s["raw_columns"] == ["Press. inc (MPa)", "Vol. inc (mm³/g)", "Press. dec (MPa)", "Vol. dec (mm³/g)"]
    assert s["row_count"] == 5


@needs_examples
def test_parse_porous_plate():
    r = parse_capillary_file(_p("porous_plate/porous_plate_example.csv"))
    assert r["measurement_type"] == "POROUS_PLATE"
    s = r["samples"][0]
    assert "Pc (psi)" in s["raw_columns"]
    assert s["row_count"] == 11
    assert "Porosity (%)" in s["metadata"]
    # data-row values must never become metadata (this fabricated
    # porosity/permeability values for files that only have measurement tables)
    assert "Step" not in s["metadata"]
    assert "Pc (psi)" not in s["metadata"]
    assert "Sw (fraction)" not in s["metadata"]


def test_xlsx_metadata_comes_from_leading_rows_only(tmp_path):
    openpyxl = pytest.importorskip("openpyxl")
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Sheet1"
    ws.append(["Well: Meta Well X"])
    ws.append(["Depth (ft)", 8200])
    ws.append(["Pc (psi)", "Sw (fraction)"])
    ws.append([1.0, 0.9])
    ws.append([10.0, 0.5])
    path = tmp_path / "synthetic.xlsx"
    wb.save(path)

    r = parse_capillary_file(str(path))
    s = r["samples"][0]
    assert s["metadata"].get("Well") == "Meta Well X"
    assert s["metadata"].get("Depth (ft)") == "8200"
    # neither the header row nor data rows leak into metadata
    assert "Pc (psi)" not in s["metadata"]
    assert "1" not in s["metadata"]
    assert s["depth_m"] == pytest.approx(2499.36, abs=0.1)


@needs_examples
def test_parse_centrifuge():
    r = parse_capillary_file(_p("centrifuge/centrifuge_example.csv"))
    assert r["measurement_type"] == "CENTRIFUGE"
    s = r["samples"][0]
    # smart loader picks the Pc/Sw table as primary
    assert "Pc (psi)" in s["raw_columns"]
    assert "Sw (fraction)" in s["raw_columns"]
    assert s["row_count"] == 8
    assert len(s["curve_points"]) == 8
    assert s["pc_col"] == 1
    assert s["sw_col"] == 2
    assert "r_top (cm)" in s["metadata"]
    # raw rpm table preserved as secondary
    assert any(t["header"] and "rpm" in t["header"] for t in s["metadata"].get("_tables", []))


@needs_examples
def test_parse_corelab_pdf():
    r = parse_capillary_file(_p("MICP/HARVEY3_report_MICP_CoreLab.pdf"))
    assert r["measurement_type"] == "MICP"
    assert len(r["samples"]) == 18
    s = r["samples"][0]
    assert s["sample_name"] == "PSSH1"
    assert s["depth_m"] == 776.0
    assert s["row_count"] == 80
    assert len(s["curve_points"]) == 80


def test_detect_measurement_type():
    assert detect_measurement_type(["Pressure (psia)", "Intrusion Volume (mL)"], "mercury intrusion")[0] == "MICP"
    assert detect_measurement_type(["Step", "Pc (psi)", "Sw (fraction)"], "porous plate produced volume")[0] == "POROUS_PLATE"
    assert detect_measurement_type(["Step", "rpm", "Produced vol (mL)"], "centrifuge")[0] == "CENTRIFUGE"