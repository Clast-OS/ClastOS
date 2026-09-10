"""Shared HTTP error translation for thin routes.

Internal failure details (DB errors, tracebacks, file paths) must never
reach API clients: they leak implementation internals and are not
plain-English. Log the original server-side, return a generic 500.
"""
from __future__ import annotations

import logging

from fastapi import HTTPException

logger = logging.getLogger("clastos.api")


def server_error(exc: BaseException) -> HTTPException:
    """Log the real error, return a sanitized 500 for the client."""
    logger.exception("Unhandled backend error")
    return HTTPException(status_code=500, detail="Internal server error")
