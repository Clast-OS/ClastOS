"""Loading pipeline - combines split routes for backward compatibility.

Import routes from split modules:
- loading_routes: /analyze endpoint
- loading_commit: /commit endpoint
"""
from fastapi import APIRouter
from api.loading_routes import router as routes_router
from api.loading_commit import router as commit_router

# Combine routers
router = APIRouter(prefix="/load", tags=["loading"])
router.include_router(routes_router)
router.include_router(commit_router)

__all__ = ["router"]
