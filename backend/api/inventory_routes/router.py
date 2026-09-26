from fastapi import APIRouter

from .browse_pwls_route import router as browse_router
from .catalog_route import router as catalog_router
from .get_project_coverage_route import router as coverage_router
from .get_project_inventory_route import router as inventory_router
from .learn_alias_route import router as learn_router
from .preview_project_inventory_route import router as preview_router
from .resolve_columns_route import router as resolve_router

router = APIRouter(tags=["inventory"])
for child in (inventory_router, coverage_router, preview_router, resolve_router, learn_router, browse_router, catalog_router):
    router.include_router(child)
