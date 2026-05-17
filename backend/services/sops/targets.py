from __future__ import annotations


def resolve_well_ids(conn, tokens: list[str] | None) -> tuple[list[str], list[str]]:
    rows = conn.execute(
        "SELECT well_id, well_name FROM wells WHERE is_active = TRUE ORDER BY well_name"
    ).fetchall()
    if not tokens or _all(tokens):
        return [row[0] for row in rows], []
    by_id = {row[0].lower(): (row[0], row[1]) for row in rows}
    by_name: dict[str, list[tuple[str, str]]] = {}
    for row in rows:
        by_name.setdefault(str(row[1]).lower(), []).append((row[0], row[1]))
    selected: list[str] = []
    blockers: list[str] = []
    for token in tokens:
        current = str(token).strip()
        if not current:
            continue
        if current.lower() in by_id:
            selected.append(by_id[current.lower()][0])
            continue
        matches = by_name.get(current.lower(), [])
        if len(matches) == 1:
            selected.append(matches[0][0])
        elif len(matches) > 1:
            blockers.append(f"Well {current!r} is ambiguous; use its UUID.")
        else:
            blockers.append(f"Well {current!r} was not found in the active project.")
    return list(dict.fromkeys(selected)), blockers


def _all(tokens: list[str]) -> bool:
    return any(str(token).strip().lower() == "all" for token in tokens)
