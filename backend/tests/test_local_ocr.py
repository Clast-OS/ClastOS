import numpy as np
import pytest

from services import ocr
from tests.agent_tool_runtime import invoke_tool, manifest_rows
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_ocr_serializes_blocks_and_scores():
    class Result:
        txts = ("DEN", "NPHI")
        scores = (0.98, 0.97)
        boxes = np.array([[[0, 0], [10, 0], [10, 4], [0, 4]]], dtype=float)
        elapse = 0.25

    result = ocr._serialise_result(Result())
    assert result["text"] == "DEN\nNPHI"
    assert result["blocks"][0]["score"] == 0.98
    assert result["blocks"][0]["box"][0] == [0.0, 0.0]
    assert result["elapsed"] == 0.25


def test_ocr_asset_bounds_image_and_rejects_escape(tmp_path, monkeypatch, workflow_client):
    root = tmp_path / "archive"
    root.mkdir()
    image = root / "scan.png"
    image.write_bytes(b"not decoded by the fake probe")
    monkeypatch.setattr(ocr, "_load_image", lambda _path: np.zeros((4, 4, 3), dtype=np.uint8))
    monkeypatch.setattr(ocr, "_ocr_array", lambda _image: {
        "text": "Formation tops", "blocks": [], "elapsed": 0.1,
    })

    result = ocr.ocr_asset(str(root), "scan.png", max_pages=1, dpi=100)
    assert result["status"] == "ok"
    assert result["processed_pages"] == 1
    assert result["text"] == "Formation tops"

    with pytest.raises(ValueError):
        ocr.ocr_asset(str(root), "../outside.png")


def test_ocr_asset_rejects_unsupported_format(tmp_path, workflow_client):
    root = tmp_path / "archive"
    root.mkdir()
    (root / "report.docx").write_bytes(b"docx")
    with pytest.raises(ValueError, match="common image formats"):
        ocr.ocr_asset(str(root), "report.docx")


def test_ocr_tools_are_registered(workflow_client):
    assert invoke_tool("ocr_status", {})["backend"] == "rapidocr"
    names = {row["name"] for row in manifest_rows()}
    assert {"ocr_status", "ocr_asset"} <= names
