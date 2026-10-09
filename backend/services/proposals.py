"""Agent proposal queue: external workspaces propose, the app disposes.

A proposal is a durable record of something an agent wants to change
(currently: zone intervals for a well). The user accepts, modifies, or
rejects it in place on the canvas; the terminal workspace learns the verdict
by polling. Nothing here executes model calls — this is storage plus the
zone-apply replay used on accept.
"""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from database.audit import log_action
from database.project_entities import get_current_user
from ontology import service as ontology
from services.zones import ZoneOpError, apply_ops
from services.zones.zone_crud import create_dataset, get_dataset

KINDS = ("zones",)
STATUSES = ("pending", "accepted", "rejected", "failed")
_EPS = 1e-6
_MAX_ZONES = 50


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _row_to_dict(row) -> dict[str, Any]:
    return {
        "proposal_id": row[0],
        "well_id": row[1],
        "kind": row[2],
        "title": row[3],
        "detail": row[4],
        "payload": json.loads(row[5]),
        "status": row[6],
        "source": row[7],
        "created_at": row[8].isoformat() if row[8] is not None else None,
        "decided_at": row[9].isoformat() if row[9] is not None else None,
        "decision_note": row[10],
        "applied_dataset_id": row[11],
    }


def _validate_zones(zones: Any) -> list[dict[str, Any]]:
    if not isinstance(zones, list) or not zones:
        raise ValueError("A zones proposal needs at least one zone.")
    if len(zones) > _MAX_ZONES:
        raise ValueError(f"A zones proposal holds at most {_MAX_ZONES} zones.")
    clean = []
    for zone in zones:
        if not isinstance(zone, dict):
            raise ValueError("Each zone needs a name, top_md, and base_md.")
        name = str(zone.get("name") or "").strip()
        if not name:
            raise ValueError("Each zone needs a name.")
        if len(name) > 128:
            raise ValueError(f"Zone name is too long: {name[:40]}…")
        try:
            top = float(zone["top_md"])
            base = float(zone["base_md"])
        except (KeyError, TypeError, ValueError):
            raise ValueError(f"Zone {name!r} needs numeric top_md and base_md.")
        if not (top == top and base == base):
            raise ValueError(f"Zone {name!r} depths must be real numbers.")
        if top >= base:
            raise ValueError(f"Zone {name!r} has top at or below its base.")
        clean.append({"name": name, "top_md": top, "base_md": base})
    clean.sort(key=lambda z: z["top_md"])
    for prev, nxt in zip(clean, clean[1:]):
        if nxt["top_md"] < prev["base_md"] - _EPS:
            raise ValueError(
                f"Zones {prev['name']!r} and {nxt['name']!r} overlap."
            )
    return clean


def _well_name(conn, well_id: str, project_id: str | None) -> str:
    if project_id:
        row = conn.execute(
            "SELECT well_name FROM wells WHERE well_id = ? AND project_id = ? AND is_active = TRUE",
            [well_id, project_id],
        ).fetchone()
    else:
        row = conn.execute(
            "SELECT well_name FROM wells WHERE well_id = ? AND is_active = TRUE",
            [well_id],
        ).fetchone()
    if not row:
        raise ValueError("That well is not in the open project.")
    return row[0]


def create_proposal(
    conn,
    well_id: str,
    kind: str,
    title: str,
    detail: str,
    payload: dict[str, Any],
    source: str = "mcp",
    project_id: str | None = None,
) -> dict[str, Any]:
    """Store a proposal. Only 'zones' is supported for now."""
    if kind not in KINDS:
        raise ValueError(f"Unsupported proposal kind. Choose one of: {', '.join(KINDS)}.")
    pid = None
    if project_id:
        pid = ontology.resolve_project_id(conn, project_id)
    _well_name(conn, well_id, pid)
    if not isinstance(payload, dict):
        raise ValueError("A zones proposal needs a payload with zones.")
    zones = _validate_zones(payload.get("zones"))
    proposal_id = str(uuid.uuid4())
    stored = {"dataset_name": payload.get("dataset_name"), "zones": zones}
    conn.execute(
        "INSERT INTO agent_proposals (proposal_id, well_id, kind, title, detail,"
        " payload, status, source, created_at, is_active)"
        " VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, TRUE)",
        [proposal_id, well_id, kind, (title or "").strip()[:200],
         (detail or "").strip()[:2000], json.dumps(stored), source, _now()],
    )
    _audit(conn, "agent_proposal_created", "agent_proposal", proposal_id,
           (title or "").strip()[:200] or kind,
           f"Agent proposed {len(zones)} zone(s); awaiting review.",
           agent_action=True)
    return get_proposal(conn, proposal_id)


def list_pending(
    conn, project_id: str | None = None, well_id: str | None = None
) -> list[dict[str, Any]]:
    """Pending proposals, optionally scoped to a project or well."""
    pid = ontology.resolve_project_id(conn, project_id) if project_id else None
    query = (
        "SELECT p.proposal_id, p.well_id, p.kind, p.title, p.detail, p.payload,"
        " p.status, p.source, p.created_at, p.decided_at, p.decision_note,"
        " p.applied_dataset_id FROM agent_proposals p"
    )
    where = ["p.is_active = TRUE", "p.status = 'pending'"]
    args: list[Any] = []
    if pid:
        query += " JOIN wells w ON w.well_id = p.well_id"
        where.append("w.project_id = ?")
        args.append(pid)
    if well_id:
        where.append("p.well_id = ?")
        args.append(well_id)
    query += " WHERE " + " AND ".join(where) + " ORDER BY p.created_at DESC"
    return [_row_to_dict(row) for row in conn.execute(query, args).fetchall()]


def get_proposal(conn, proposal_id: str) -> dict[str, Any]:
    """One proposal by id. Raises KeyError when missing or withdrawn."""
    row = conn.execute(
        "SELECT proposal_id, well_id, kind, title, detail, payload, status,"
        " source, created_at, decided_at, decision_note, applied_dataset_id"
        " FROM agent_proposals WHERE proposal_id = ? AND is_active = TRUE",
        [proposal_id],
    ).fetchone()
    if not row:
        raise KeyError(f"No proposal found with id {proposal_id}.")
    return _row_to_dict(row)


def decide_proposal(
    conn,
    proposal_id: str,
    decision: str,
    note: str | None = None,
    zones: list[dict[str, Any]] | None = None,
    actor: str = "app",
) -> dict[str, Any]:
    """Accept, modify-accept, or reject. Accepting a zones proposal writes a
    real zone dataset via the same op language the canvas uses.

    `zones` replaces the proposed intervals (the modify path): they are
    validated and applied as given.
    """
    if decision not in ("accepted", "rejected"):
        raise ValueError("Decision must be 'accepted' or 'rejected'.")
    proposal = get_proposal(conn, proposal_id)
    if proposal["status"] != "pending":
        raise ValueError(f"That proposal is already {proposal['status']}.")
    clean_note = (note or "").strip()[:500] or None
    if decision == "rejected":
        _settle(conn, proposal_id, "rejected", clean_note, None)
        _audit(conn, "agent_proposal_rejected", "agent_proposal", proposal_id,
               proposal["title"] or proposal["kind"],
               clean_note or "Proposal rejected.", agent_action=False)
        return get_proposal(conn, proposal_id)
    use_zones = _validate_zones(zones) if zones is not None else proposal["payload"]["zones"]
    try:
        dataset_id = _apply_zones(conn, proposal, use_zones, actor)
    except (ZoneOpError, ValueError) as exc:
        raise ValueError(f"Could not apply the zones: {exc}") from exc
    if zones is not None:
        stored = dict(proposal["payload"])
        stored["zones"] = use_zones
        conn.execute(
            "UPDATE agent_proposals SET payload = ? WHERE proposal_id = ?",
            [json.dumps(stored), proposal_id],
        )
        clean_note = (clean_note + " " if clean_note else "") + "(intervals modified on accept)"
        clean_note = clean_note.strip()
    _settle(conn, proposal_id, "accepted", clean_note or None, dataset_id)
    _audit(conn, "agent_proposal_accepted", "agent_proposal", proposal_id,
           proposal["title"] or proposal["kind"],
           f"Applied {len(use_zones)} zone(s) to dataset {dataset_id}.",
           agent_action=False)
    return get_proposal(conn, proposal_id)


def _settle(conn, proposal_id: str, status: str, note: str | None, dataset_id: str | None) -> None:
    conn.execute(
        "UPDATE agent_proposals SET status = ?, decided_at = ?, decision_note = ?,"
        " applied_dataset_id = ? WHERE proposal_id = ?",
        [status, _now(), note, dataset_id, proposal_id],
    )


def _apply_zones(conn, proposal: dict[str, Any], zones: list[dict[str, Any]], actor: str) -> str:
    """Create a zone dataset and replay one zone-creation per interval.

    Mirrors the canvas createZone flow (split boundaries, merge contained,
    rename) through the same op language, so accepted proposals produce
    exactly what drawing the zones by hand would.
    """
    well_id = proposal["well_id"]
    payload = proposal["payload"]
    name = str(payload.get("dataset_name") or "").strip() or f"Agent proposal {proposal['proposal_id'][:8]}"
    env_top = min(z["top_md"] for z in zones)
    env_base = max(z["base_md"] for z in zones)
    dataset = create_dataset(conn, well_id, name, "zonation", env_top, env_base,
                             f"Accepted from agent proposal {proposal['proposal_id']}")
    dataset_id = dataset["id"]
    seq = dataset.get("seq", 0)
    for zone in zones:
        current = get_dataset(conn, dataset_id)
        slots = [s for s in current["slots"] if s.get("parent_slot_id") is None]
        ops: list[dict[str, Any]] = []
        for md in (zone["top_md"], zone["base_md"]):
            holder = _containing(slots, md)
            if holder is not None and not _same(md, holder["top_md"]) and not _same(md, holder["base_md"]):
                ops.append({"op": "split", "slot_id": holder["id"], "split_md": md})
        if ops:
            seq = apply_ops(conn, dataset_id, ops, seq, actor)["new_seq"]
            current = get_dataset(conn, dataset_id)
            slots = [s for s in current["slots"] if s.get("parent_slot_id") is None]
        contained = [
            s for s in slots
            if s["top_md"] >= zone["top_md"] - _EPS and s["base_md"] <= zone["base_md"] + _EPS
        ]
        if not contained:
            raise ZoneOpError(f"No interval covers zone {zone['name']!r}.", 0, "accept")
        named = [s for s in contained if s.get("zone_name")]
        if named and not (
            len(contained) == 1 and _same(contained[0]["top_md"], zone["top_md"])
            and _same(contained[0]["base_md"], zone["base_md"])
        ):
            raise ZoneOpError(f"Zone {zone['name']!r} overlaps an existing zone.", 0, "accept")
        tail: list[dict[str, Any]] = []
        if len(contained) > 1:
            ordered = sorted(contained, key=lambda s: s["top_md"])
            tail.append({"op": "merge", "slot_ids": [s["id"] for s in ordered]})
        # Merge changes which slot survives; resolve the exact interval after.
        if tail:
            seq = apply_ops(conn, dataset_id, tail, seq, actor)["new_seq"]
            current = get_dataset(conn, dataset_id)
            slots = [s for s in current["slots"] if s.get("parent_slot_id") is None]
        target = next(
            (s for s in slots
             if _same(s["top_md"], zone["top_md"]) and _same(s["base_md"], zone["base_md"])),
            None,
        )
        if target is None:
            raise ZoneOpError(f"Could not resolve the interval for zone {zone['name']!r}.", 0, "accept")
        seq = apply_ops(
            conn, dataset_id,
            [{"op": "rename", "slot_id": target["id"], "zone_name": zone["name"]}],
            seq, actor,
        )["new_seq"]
    return dataset_id


def _containing(slots: list[dict[str, Any]], md: float) -> dict[str, Any] | None:
    for slot in slots:
        if slot["top_md"] - _EPS <= md <= slot["base_md"] + _EPS:
            return slot
    return None


def _same(a: float, b: float) -> bool:
    return abs(a - b) <= _EPS


def _audit(conn, action: str, obj_type: str, obj_id: str, obj_name: str,
           description: str, agent_action: bool) -> None:
    current = get_current_user(conn) or ("SYSTEM", "SYSTEM")
    log_action(
        conn,
        user_id=current[0],
        username=current[1],
        action_type=action,
        object_type=obj_type,
        object_id=obj_id,
        object_name=obj_name,
        description=description,
        agent_action=agent_action,
        agent_confidence=1.0 if agent_action else None,
    )
