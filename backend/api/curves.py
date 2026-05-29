"""Curves API facade."""
from __future__ import annotations

import os

from .curves_routes.router import build_router

router = build_router(os.getenv("CLASTOS_ENV") == "development")

__all__ = ["router"]
