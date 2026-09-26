from __future__ import annotations

from pydantic import BaseModel, Field
from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from services.inventory_catalog import get_asset, persist_probe, search_assets
from services.ocr import ocr_asset, ocr_status

from ._common import conn, tool


class OcrAssetInput(BaseModel):
    root: str
    relative_path: str
    max_pages: int = Field(default=10, ge=1, le=20)
    dpi: int = Field(default=180, ge=100, le=300)


def _data(params):
    return params.model_dump() if hasattr(params, "model_dump") else params


async def ocr_asset_tool(_ctx: RunContext[AgentDeps], params: OcrAssetInput) -> dict:
    data = _data(params)
    try:
        connection = conn()
        assets = search_assets(connection, query=data["relative_path"], limit=200)
        asset = next((row for row in assets if row["root"] == data["root"]
                      and row["path"] == data["relative_path"]), None)
        if not asset:
            raise ValueError("OCR asset is not in the active project inventory; run reconnaissance first.")
        probe = ocr_asset(data["root"], data["relative_path"],
                         max_pages=data.get("max_pages", 10), dpi=data.get("dpi", 180))
        persist_probe(connection, asset["asset_id"], probe)
        return {"asset": get_asset(connection, asset["asset_id"]), "ocr": probe}
    except (ValueError, RuntimeError, ImportError) as exc:
        raise ModelRetry(str(exc)) from exc


async def ocr_status_tool(_ctx: RunContext[AgentDeps]) -> dict:
    return ocr_status()


def get_ocr_tools() -> list:
    return [
        tool(ocr_asset_tool, name="ocr_asset", kind="operator"),
        tool(ocr_status_tool, name="ocr_status"),
    ]
