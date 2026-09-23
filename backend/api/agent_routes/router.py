from fastapi import APIRouter

from .approvals_route import router as approvals_router
from .chat_route import router as chat_router
from .events_route import router as events_router
from .local_server_route import router as local_server_router
from .models_route import router as models_router
from .oauth_route import router as oauth_router
from .profiles_route import router as profiles_router
from .provider_route import router as provider_router
from .threads_route import router as threads_router

router = APIRouter()
for child in (
    provider_router,
    profiles_router,
    models_router,
    local_server_router,
    oauth_router,
    chat_router,
    threads_router,
    events_router,
    approvals_router,
):
    router.include_router(child)
