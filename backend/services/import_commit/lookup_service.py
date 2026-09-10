from __future__ import annotations

from .db import run_locked
from .fingerprints import lookup_fingerprint
from .hashes import structural_hash


def lookup_fingerprint_response(columns: list[str]) -> dict[str, object]:
    return run_locked(lambda conn: lookup_fingerprint(conn, structural_hash(columns)))
