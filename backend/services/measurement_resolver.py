"""Layer 2 — measurement resolver service.

Given a raw column name (from an RCA/SCAL/CSV header or a LAS mnemonic),
return the internal measurement code + provenance. This is the engine
behind the ImportWizard column-mapping grid and the LAS loader's
auto-detect step.

Resolver cascade (highest confidence first):
  1. exact match in lab_column_aliases         (source='seed' or 'learned')
  2. normalised match in lab_column_aliases    (punctuation/case-insensitive)
  3. PWLS bridge: pwls_curve_aliases → pwls_properties → measurement_pwls_map
  4. token heuristic on pwls_properties tree walk (substring on property_name)
  5. unresolved — confidence 0, pwls_guid/unit null

Every resolved row includes a `resolved_via` tag so the UI can render the
right badge ("learned from you", "PWLS match", "guess") and the audit
trail can explain how the mapping was chosen.
"""
from __future__ import annotations

import re
import uuid
from typing import Any, Dict, Iterable, List, Optional, Tuple


def norm(raw: Optional[str]) -> str:
    """Collapse punctuation + case so K_inf, K-inf, KINF all align."""
    return re.sub(r"[^a-z0-9]+", "", (raw or "").lower())


def _pick_alias_row(
    rows: Iterable[tuple], lab_vendor: Optional[str] = None
) -> Optional[tuple]:
    """Order alias hits by vendor-specificity.

    Preference:
    1. exact vendor match
    2. generic row (NULL vendor)
    3. any other vendor
    """
    best = None
    best_rank = 99
    want = (lab_vendor or "").strip().lower()
    for row in rows:
        vendor = (row[3] or "").strip().lower() if len(row) > 3 else ""
        if want and vendor == want:
            rank = 0
        elif not vendor:
            rank = 1
        else:
            rank = 2
        if rank < best_rank:
            best = row
            best_rank = rank
    return best


def _step1_exact_alias(
    conn, raw_name: str, dataset_type: Optional[str], lab_vendor: Optional[str]
) -> Optional[Dict[str, Any]]:
    rows = conn.execute(
        """
        SELECT raw_name, measurement, pwls_guid, lab_vendor, canonical_unit, source
          FROM lab_column_aliases
         WHERE raw_name = ?
           AND (? IS NULL OR dataset_type = ? OR dataset_type IS NULL)
        """,
        [raw_name, dataset_type, dataset_type],
    ).fetchall()
    hit = _pick_alias_row(rows, lab_vendor)
    if not hit:
        return None
    return {
        "source_column": raw_name,
        "measurement": hit[1],
        "pwls_guid": hit[2],
        "canonical_unit": hit[4],
        "confidence": 1.0,
        "resolved_via": f"exact:{hit[5] or 'seed'}",
    }


def _step2_norm_alias(
    conn, raw_name: str, dataset_type: Optional[str], lab_vendor: Optional[str]
) -> Optional[Dict[str, Any]]:
    rows = conn.execute(
        """
        SELECT raw_name, measurement, pwls_guid, lab_vendor, canonical_unit, source
          FROM lab_column_aliases
         WHERE raw_name_norm = ?
           AND (? IS NULL OR dataset_type = ? OR dataset_type IS NULL)
        """,
        [norm(raw_name), dataset_type, dataset_type],
    ).fetchall()
    hit = _pick_alias_row(rows, lab_vendor)
    if not hit:
        return None
    return {
        "source_column": raw_name,
        "measurement": hit[1],
        "pwls_guid": hit[2],
        "canonical_unit": hit[4],
        "confidence": 0.95,
        "resolved_via": f"norm:{hit[5] or 'seed'}",
    }


def _step3_pwls_bridge(conn, raw_name: str) -> Optional[Dict[str, Any]]:
    row = conn.execute(
        """
        SELECT a.property_name,
               p.property_id,
               m.internal_code,
               m.canonical_unit
          FROM pwls_curve_aliases a
          LEFT JOIN pwls_properties p
            ON LOWER(p.property_name) = LOWER(a.property_name)
          LEFT JOIN measurement_pwls_map m
            ON LOWER(m.pwls_name) = LOWER(a.property_name)
         WHERE a.mnemonic_norm = ?
         ORDER BY a.company_code NULLS LAST
         LIMIT 1
        """,
        [norm(raw_name)],
    ).fetchone()
    if not row:
        return None
    measurement = row[2]
    if measurement:
        return {
            "source_column": raw_name,
            "measurement": measurement,
            "pwls_guid": row[1],
            "canonical_unit": row[3],
            "confidence": 0.85,
            "resolved_via": "pwls_bridge",
            "pwls_name": row[0],
        }
    return {
        "source_column": raw_name,
        "measurement": None,
        "pwls_guid": row[1],
        "canonical_unit": None,
        "confidence": 0.85,
        "resolved_via": "pwls_unmapped",
        "pwls_name": row[0],
    }


def _tokenize(raw_name: str) -> List[str]:
    parts = re.split(r"[^a-z0-9]+", (raw_name or "").lower())
    stop = {
        "and",
        "the",
        "for",
        "from",
        "with",
        "value",
        "values",
        "fraction",
        "ratio",
    }
    return [p for p in parts if p and len(p) > 2 and p not in stop]


def _step4_token_guess(conn, raw_name: str) -> Optional[Dict[str, Any]]:
    tokens = _tokenize(raw_name)
    if not tokens:
        return None
    rows = conn.execute(
        """
        SELECT p.property_name,
               p.property_id,
               m.internal_code,
               m.canonical_unit
          FROM pwls_properties p
          LEFT JOIN measurement_pwls_map m
            ON LOWER(m.pwls_name) = LOWER(p.property_name)
         WHERE p.property_name IS NOT NULL
        """
    ).fetchall()
    for prop_name, guid, internal_code, canonical_unit in rows:
        hay = (prop_name or "").lower()
        if all(t in hay for t in tokens):
            if internal_code:
                return {
                    "source_column": raw_name,
                    "measurement": internal_code,
                    "pwls_guid": guid,
                    "canonical_unit": canonical_unit,
                    "confidence": 0.45,
                    "resolved_via": "token_guess",
                    "pwls_name": prop_name,
                }
            return {
                "source_column": raw_name,
                "measurement": None,
                "pwls_guid": guid,
                "canonical_unit": None,
                "confidence": 0.45,
                "resolved_via": "token_pwls_unmapped",
                "pwls_name": prop_name,
            }
    return None


def resolve_column(
    conn,
    raw_name: str,
    *,
    dataset_type: Optional[str] = None,
    lab_vendor: Optional[str] = None,
) -> Dict[str, Any]:
    """Resolve one source column into the canonical measurement identity."""
    for step in (
        _step1_exact_alias,
        _step2_norm_alias,
        _step3_pwls_bridge,
        _step4_token_guess,
    ):
        try:
            hit = (
                step(conn, raw_name, dataset_type, lab_vendor)
                if step in (_step1_exact_alias, _step2_norm_alias)
                else step(conn, raw_name)
            )
        except TypeError:
            hit = step(conn, raw_name)  # defensive fallback
        if hit:
            return hit
    return {
        "source_column": raw_name,
        "measurement": None,
        "pwls_guid": None,
        "canonical_unit": None,
        "confidence": 0.0,
        "resolved_via": "unresolved",
    }


def resolve_columns(
    conn,
    raw_names: Iterable[str],
    *,
    dataset_type: Optional[str] = None,
    lab_vendor: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Batch wrapper — preserves input order for the mapping grid."""
    return [
        resolve_column(
            conn,
            raw,
            dataset_type=dataset_type,
            lab_vendor=lab_vendor,
        )
        for raw in raw_names
    ]


def learn_alias(
    conn,
    raw_name: str,
    measurement: str,
    *,
    dataset_type: Optional[str] = None,
    lab_vendor: Optional[str] = None,
    added_by: Optional[str] = None,
    source: str = "learned",
) -> Dict[str, Any]:
    """Persist a user-confirmed mapping back into lab_column_aliases."""
    n = norm(raw_name)
    row = conn.execute(
        """
        SELECT id, uses_count, canonical_unit, pwls_guid
          FROM lab_column_aliases
         WHERE raw_name_norm = ?
           AND COALESCE(dataset_type, '') = COALESCE(?, '')
           AND COALESCE(lab_vendor, '') = COALESCE(?, '')
         LIMIT 1
        """,
        [n, dataset_type, lab_vendor],
    ).fetchone()

    if row:
        conn.execute(
            """
            UPDATE lab_column_aliases
               SET raw_name = ?,
                   measurement = ?,
                   source = ?,
                   uses_count = COALESCE(uses_count, 0) + 1,
                   last_used = CURRENT_TIMESTAMP,
                   added_by = COALESCE(?, added_by)
             WHERE id = ?
            """,
            [raw_name, measurement, source, added_by, row[0]],
        )
        return {
            "status": "updated",
            "id": row[0],
            "raw_name": raw_name,
            "measurement": measurement,
            "uses_count": int(row[1] or 0) + 1,
        }

    meta = conn.execute(
        """
        SELECT pwls_guid, canonical_unit
          FROM measurement_pwls_map
         WHERE internal_code = ?
         LIMIT 1
        """,
        [measurement],
    ).fetchone()
    alias_id = str(uuid.uuid4())
    conn.execute(
        """
        INSERT INTO lab_column_aliases (
            id, raw_name, raw_name_norm, measurement, pwls_guid,
            canonical_unit, lab_vendor, dataset_type, source,
            confidence, uses_count, last_used, added_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1.0, 1, CURRENT_TIMESTAMP, ?)
        """,
        [
            alias_id,
            raw_name,
            n,
            measurement,
            meta[0] if meta else None,
            meta[1] if meta else None,
            lab_vendor,
            dataset_type,
            source,
            added_by,
        ],
    )
    return {
        "status": "inserted",
        "id": alias_id,
        "raw_name": raw_name,
        "measurement": measurement,
        "uses_count": 1,
    }
