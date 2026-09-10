"""Best-effort audit logging for zone mutations.

Audit must never break the mutation it records, so failures are printed,
not raised and not swallowed silently.
"""
from __future__ import annotations

import logging

logger = logging.getLogger(__name__)


def audit_zone(conn, action_type: str, object_id: str, object_name: str = "", description: str = "") -> None:
    try:
        from database.audit import log_action
        from database.project_service import get_current_user
        user = get_current_user(conn)
        if not user:
            return
        log_action(
            conn, user_id=user[0], username=user[1], action_type=action_type,
            object_type="zone_dataset", object_id=object_id,
            object_name=object_name or object_id, description=description,
        )
    except Exception as exc:
        logger.warning("Zone %s audit log failed for %s: %s", action_type, object_id, exc)
