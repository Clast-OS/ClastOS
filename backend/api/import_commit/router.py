from fastapi import APIRouter

from .commit_route import router as commit_router
from .fingerprint_route import router as fingerprint_router
from .parse_xlsx_route import router as parse_router
from .validate_route import router as validate_router

router = APIRouter(tags=["import"])
for child in (fingerprint_router, parse_router, validate_router, commit_router):
    router.include_router(child)

__all__ = ["router"]
