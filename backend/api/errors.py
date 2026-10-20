"""Shared HTTP error translation for thin routes.

Internal failure details (DB errors, tracebacks, file paths) must never
reach API clients: they leak implementation internals and are not
plain-English. Log the original server-side, return a generic 500.
"""
from __future__ import annotations

import logging

from fastapi import HTTPException

from database.project_db_connect import ProjectLockedError, ProjectWalRecoveryError

logger = logging.getLogger("clastos.api")


def server_error(exc: BaseException) -> HTTPException:
    """Log the real error, return a sanitized 500 for the client."""
    logger.exception("Unhandled backend error")
    return HTTPException(status_code=500, detail="Internal server error")


def project_database_error(exc: BaseException) -> HTTPException:
    """Plain-English responses for the two recoverable project DB failures.

    A project that is open in another session and a project whose write-ahead
    log cannot be replayed are both states the user can act on, so they get a
    specific, actionable message instead of a generic "Internal server
    error". These messages are written for users and leak no internals.
    Anything else stays fully sanitized.
    """
    if isinstance(exc, ProjectLockedError):
        logger.warning("Project open refused: %s", exc)
        return HTTPException(status_code=409, detail=str(exc))
    if isinstance(exc, ProjectWalRecoveryError):
        logger.exception("Project write-ahead log could not be replayed")
        return HTTPException(status_code=500, detail=str(exc))
    return server_error(exc)
