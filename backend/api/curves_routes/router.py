from fastapi import APIRouter

from .data_route import router as data_router
from .dev_route import router as dev_router
from .display_route import router as display_router
from .measurement_route import router as measurement_router


def build_router(include_dev: bool) -> APIRouter:
    router = APIRouter()
    for child in (data_router, display_router, measurement_router):
        router.include_router(child)
    if include_dev:
        router.include_router(dev_router)
    return router
