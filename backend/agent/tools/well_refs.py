from pydantic_ai.exceptions import ModelRetry


def resolve_well_ref(conn, ref: str | None) -> tuple[str, str]:
    text = (ref or "").strip()
    if not text:
        raise ModelRetry("Well is required.")
    row = conn.execute(
        "SELECT well_id, well_name FROM wells WHERE is_active = TRUE AND (well_id = ? OR LOWER(well_name) = LOWER(?))",
        [text, text],
    ).fetchone()
    if row:
        return str(row[0]), str(row[1])
    raise ModelRetry(f"I could not find an active well matching '{text}'.")


def resolve_well_id(conn, ref: str | None) -> str:
    return resolve_well_ref(conn, ref)[0]
