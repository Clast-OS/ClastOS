from __future__ import annotations

from typing import Any

from fastapi import APIRouter, File, HTTPException, Request, UploadFile

from services.import_commit.xlsx import parse_xlsx_bytes

router = APIRouter()

try:
    import python_multipart  # type: ignore  # noqa: F401
    _HAS_MULTIPART = True
except Exception:
    try:
        import multipart  # type: ignore  # noqa: F401
        _HAS_MULTIPART = True
    except Exception:
        _HAS_MULTIPART = False


if _HAS_MULTIPART:
    @router.post("/import/parse-xlsx")
    async def parse_xlsx_upload(file: UploadFile = File(...)) -> dict[str, Any]:
        try:
            return parse_xlsx_bytes(await file.read())
        except ModuleNotFoundError as exc:
            raise HTTPException(501, "openpyxl is not installed in the backend environment") from exc
        except Exception as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
else:
    @router.post("/import/parse-xlsx")
    async def parse_xlsx_upload(_request: Request) -> dict[str, Any]:
        raise HTTPException(
            status_code=501,
            detail="python-multipart is not installed in the backend environment",
        )
