"""ImportWizard commit endpoint — Layer 6.

Takes a parsed dataset (header + rows) plus a per-column mapping produced
by the resolver and writes it into the appropriate Layer 1 typed table:

- rca           → rca_basic_properties (+ rca_extra_measurements)
- scal_relperm  → scal_relative_permeability (+ scal_extra_measurements)
- scal_curve    → scal_curve_data (+ scal_extra_measurements)

Every typed column we recognise via `measurement` gets routed into its
slot; everything else falls into the sidecar table so no data is dropped
on import. Each commit also writes a single `measurement_refs` JSON blob
per row that records the full provenance from the resolver.

This endpoint is intentionally minimal — it does NOT yet handle:
  * unit conversion (uses values as-is, leaves canonical_unit empty)
  * cross-row validation beyond required columns
  * correction learning / fingerprinting (Layer 8)
"""
from __future__ import annotations

import hashlib
import json
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Request, UploadFile, File
from pydantic import BaseModel

from database.connection import get_db
from services.unit_conversion import convert_value
from services.dataset_validation import validate_rows

router = APIRouter(tags=["import"])


def _db(fn, *a, **kw):
    with get_db.locked_connection() as _:
        return fn(get_db.get_connection(), *a, **kw)


class ImportColumnRef(BaseModel):
    source_column: str
    measurement: Optional[str] = None
    pwls_guid: Optional[str] = None
    canonical_unit: Optional[str] = None
    source_unit: Optional[str] = None
    confidence: float = 0.0
    resolved_via: str = "unresolved"


class ImportCommitRequest(BaseModel):
    dataset_type: str
    file_name: str
    lab_vendor: Optional[str] = None
    well_id: Optional[str] = None
    columns: List[str]
    mapping: List[ImportColumnRef]
    rows: List[Dict[str, Any]]
    force: bool = False


RCA_SLOTS = {
    "sample_number": "sample_number",
    "sample_depth": "depth",
    "depth": "depth",
    "klinkenberg_permeability": "klinkenberg_perm",
    "air_permeability": "air_perm",
    "brine_permeability": "brine_perm",
    "porosity": "porosity",
    "grain_density": "grain_density",
    "length": "length_cm",
    "diameter": "diameter_cm",
    "area": "area_cm2",
    "pore_volume": "pore_volume_cm3",
    "net_confining_stress": "net_confining_stress",
    "plug_type": "plug_type",
    "stratigraphic_unit": "stratigraphic_unit",
    "comments": "comments",
}

SCAL_RELPERM_SLOTS = {
    "sample_number": "sample_number",
    "sample_depth": "sample_depth",
    "temperature": "temperature_c",
    "pore_pressure": "pore_pressure_psi",
    "net_confining_stress": "net_confining_stress_psi",
    "porosity": "porosity",
    "klinkenberg_permeability": "klinkenberg_perm_md",
    "brine_saturation": "initial_brine_sat",
    "specific_permeability_to_brine": "specific_perm_brine_md",
    "co2_saturation": "co2_saturation",
    "co2_brine_kr_ratio": "co2_brine_kr_ratio",
    "kr_co2": "kr_co2",
    "kr_brine": "kr_brine",
    "fractional_flow_co2": "fractional_flow_co2",
    "co2_recovery_pore_space": "co2_recovery_pore_space",
    "co2_recovery_gip": "co2_recovery_gip",
}

SCAL_CURVE_SLOTS = {
    "sample_number": "sample_id",
    "injection_pressure": "injection_pressure_psia",
    "mercury_saturation": "mercury_saturation_vp",
    "equiv_water_saturation": "equiv_water_saturation_vp",
    "pore_throat_radius": "pore_throat_radius_microns",
    "normalized_pore_size_distribution": "norm_pore_size_dist_fn",
    "j_function": "j_function",
    "normalized_permeability_distribution": "norm_perm_dist_fn",
    "height_above_fwl": "height_above_fwl_m",
}

SLOT_TABLE = {
    "rca": ("rca_basic_properties", RCA_SLOTS, "rca_extra_measurements"),
    "scal_relperm": (
        "scal_relative_permeability",
        SCAL_RELPERM_SLOTS,
        "scal_extra_measurements",
    ),
    "scal_curve": ("scal_curve_data", SCAL_CURVE_SLOTS, "scal_extra_measurements"),
}


def structural_hash(columns: List[str]) -> str:
    key = "|".join((c or "").strip().lower() for c in columns)
    return hashlib.sha1(key.encode("utf-8")).hexdigest()


def content_hash(rows: List[Dict[str, Any]]) -> str:
    body = json.dumps(rows, sort_keys=True, default=str)
    return hashlib.sha1(body.encode("utf-8")).hexdigest()


def _ensure_dataset(conn, req: ImportCommitRequest) -> str:
    dataset_id = str(uuid.uuid4())
    row = conn.execute(
        "PRAGMA table_info('datasets')"
    ).fetchall()
    cols = {r[1] for r in row}
    values = {
        "dataset_id": dataset_id,
        "well_id": req.well_id,
        "dataset_name": req.file_name,
        "dataset_type": req.dataset_type,
        "loaded_by": "SYSTEM",
    }
    keep = {k: v for k, v in values.items() if k in cols}
    names = ", ".join(keep.keys())
    qs = ", ".join(["?"] * len(keep))
    conn.execute(
        f"INSERT INTO datasets ({names}) VALUES ({qs})",
        list(keep.values()),
    )
    return dataset_id


def _table_columns(conn, table: str) -> set[str]:
    return {r[1] for r in conn.execute(f"PRAGMA table_info('{table}')").fetchall()}


def _upsert_fingerprint(
    conn,
    s_hash: str,
    c_hash: str,
    dataset_type: str,
    columns: List[str],
    mapping: List[ImportColumnRef],
    lab_vendor: Optional[str] = None,
) -> None:
    payload = json.dumps(
        {
            "columns": columns,
            "mapping": [m.model_dump() for m in mapping],
            "lab_vendor": lab_vendor,
        }
    )
    row = conn.execute(
        "SELECT id, import_count FROM file_fingerprints WHERE structural_hash = ?",
        [s_hash],
    ).fetchone()
    if row:
        conn.execute(
            """
            UPDATE file_fingerprints
               SET import_count = COALESCE(import_count, 0) + 1,
                   last_used = CURRENT_TIMESTAMP,
                   dataset_type = ?,
                   column_mapping = ?
             WHERE id = ?
            """,
            [dataset_type, payload, row[0]],
        )
        return
    conn.execute(
        """
        INSERT INTO file_fingerprints (
            id, structural_hash, dataset_type, column_mapping, import_count, last_used
        ) VALUES (?, ?, ?, ?, 1, CURRENT_TIMESTAMP)
        """,
        [str(uuid.uuid4()), s_hash, dataset_type, payload],
    )


def _commit_typed(
    conn,
    table: str,
    slots: Dict[str, str],
    extra_table: str,
    columns: List[str],
    mapping_by_col: Dict[str, ImportColumnRef],
    rows: List[Dict[str, Any]],
    dataset_id: str,
    well_id: Optional[str],
    measurement_refs_json: str,
    row_flags: Optional[List[bool]] = None,
) -> Dict[str, int]:
    typed_count = 0
    extra_count = 0
    table_cols = _table_columns(conn, table)
    for ridx, row in enumerate(rows):
        typed: Dict[str, Any] = {
            "id": str(uuid.uuid4()),
            "dataset_id": dataset_id,
            "well_id": well_id,
            "measurement_refs": measurement_refs_json,
        }
        extras: list[tuple[str, Any, Optional[str], Optional[str], Optional[str], str]] = []
        if row_flags and ridx < len(row_flags) and row_flags[ridx] and "quality_flag" in table_cols:
            typed["quality_flag"] = "suspect"
        for src in columns:
            ref = mapping_by_col.get(src)
            if not ref or not ref.measurement:
                continue
            value = row.get(src)
            if value in (None, ""):
                continue
            slot = slots.get(ref.measurement)
            conv = convert_value(
                conn,
                value,
                measurement=ref.measurement,
                source_unit=ref.source_unit,
            )
            if slot:
                typed[slot] = conv["value"]
            else:
                extras.append(
                    (
                        ref.measurement,
                        conv["value"],
                        ref.source_unit,
                        conv["canonical_unit"],
                        ref.pwls_guid,
                        src,
                    )
                )

        if any(k for k in typed.keys() if k not in {"id", "dataset_id", "well_id", "measurement_refs"}):
            keep = {k: v for k, v in typed.items() if k in table_cols}
            names = ", ".join(keep.keys())
            qs = ", ".join(["?"] * len(keep))
            conn.execute(f"INSERT INTO {table} ({names}) VALUES ({qs})", list(keep.values()))
            typed_count += 1
        for measurement, value, unit_original, unit_canonical, pwls_guid, src in extras:
            extra_cols = _table_columns(conn, extra_table)
            extra = {
                "id": str(uuid.uuid4()),
                "measurement": measurement,
                "value": value,
                "unit_original": unit_original,
                "unit_canonical": unit_canonical,
                "pwls_guid": pwls_guid,
                "source_column": src,
            }
            if "dataset_id" in extra_cols:
                extra["dataset_id"] = dataset_id
            if "well_id" in extra_cols:
                extra["well_id"] = well_id
            if "basic_row_id" in extra_cols:
                extra["basic_row_id"] = typed.get("id")
            if "scal_row_id" in extra_cols:
                extra["scal_row_id"] = typed.get("id")
            keep = {k: v for k, v in extra.items() if k in extra_cols}
            names = ", ".join(keep.keys())
            qs = ", ".join(["?"] * len(keep))
            conn.execute(
                f"INSERT INTO {extra_table} ({names}) VALUES ({qs})",
                list(keep.values()),
            )
            extra_count += 1
    return {"typed_rows": typed_count, "sidecar_values": extra_count}


class FingerprintLookupRequest(BaseModel):
    columns: List[str]


@router.post("/import/fingerprint")
def lookup_fingerprint(req: FingerprintLookupRequest) -> Dict[str, Any]:
    def fetch(conn) -> Dict[str, Any]:
        s_hash = structural_hash(req.columns)
        row = conn.execute(
            """
            SELECT dataset_type, column_mapping, import_count
            FROM file_fingerprints
            WHERE structural_hash = ?
            """,
            [s_hash],
        ).fetchone()
        if not row:
            return {"hit": False, "structural_hash": s_hash}
        payload = json.loads(row[1]) if row[1] else {}
        return {
            "hit": True,
            "structural_hash": s_hash,
            "dataset_type": row[0],
            "stored_mapping": payload.get("mapping") or [],
            "import_count": int(row[2] or 0),
        }

    try:
        return _db(fetch)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


try:
    import python_multipart as multipart  # type: ignore  # noqa: F401
    _HAS_MULTIPART = True
except Exception:
    try:
        import multipart  # type: ignore  # noqa: F401
        _HAS_MULTIPART = True
    except Exception:
        _HAS_MULTIPART = False


if _HAS_MULTIPART:
    @router.post("/import/parse-xlsx")
    async def parse_xlsx_upload(file: UploadFile = File(...)) -> Dict[str, Any]:
        """Parse the first sheet of an XLSX file into {columns, rows}."""
        try:
            from openpyxl import load_workbook  # type: ignore
        except Exception as exc:
            raise HTTPException(
                status_code=501,
                detail="openpyxl is not installed in the backend environment",
            ) from exc

        try:
            data = await file.read()
            from io import BytesIO
            wb = load_workbook(filename=BytesIO(data), read_only=True, data_only=True)
            ws = wb[wb.sheetnames[0]]
            rows_iter = ws.iter_rows(values_only=True)
            header = None
            body: list[dict[str, Any]] = []
            for raw in rows_iter:
                vals = ["" if v is None else str(v).strip() for v in raw]
                if header is None:
                    if any(vals):
                        header = vals
                    continue
                if not any(vals):
                    continue
                rec = {}
                for idx, col in enumerate(header):
                    val = raw[idx] if idx < len(raw) else None
                    rec[col or f"col_{idx+1}"] = val
                body.append(rec)
                if len(body) >= 500:
                    break
            if not header:
                return {"columns": [], "rows": [], "sheet": ws.title}
            return {"columns": header, "rows": body, "sheet": ws.title}
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
else:
    @router.post("/import/parse-xlsx")
    async def parse_xlsx_upload(_request: Request) -> Dict[str, Any]:
        raise HTTPException(
            status_code=501,
            detail="python-multipart is not installed in the backend environment",
        )


@router.post("/import/validate")
def validate_import(req: ImportCommitRequest) -> Dict[str, Any]:
    """Run the Layer 6.6 validation pass without writing any rows."""

    def fetch(conn) -> Dict[str, Any]:
        mapping_by_col = {m.source_column: m for m in req.mapping}
        report = validate_rows(conn, req.columns, mapping_by_col, req.rows)
        return {
            "per_column": report["per_column"],
            "suspect_rows": report["suspect_rows"],
            "total_rows": len(req.rows),
        }

    try:
        return _db(fetch)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/import/commit")
def commit_import(req: ImportCommitRequest) -> Dict[str, Any]:
    """Commit a parsed + mapped dataset into the Layer 1 discrete tables."""

    if req.dataset_type not in SLOT_TABLE:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported import dataset_type: {req.dataset_type}",
        )

    table, slots, extra_table = SLOT_TABLE[req.dataset_type]

    def fetch(conn) -> Dict[str, Any]:
        s_hash = structural_hash(req.columns)
        c_hash = content_hash(req.rows)
        if not req.force:
            dup = conn.execute(
                """
                SELECT id, dataset_type, import_count, last_used
                FROM file_fingerprints
                WHERE structural_hash = ? AND content_hash = ?
                """,
                [s_hash, c_hash],
            ).fetchone()
            if dup:
                return {
                    "duplicate": True,
                    "fingerprint_id": dup[0],
                    "dataset_type": dup[1],
                    "import_count": int(dup[2] or 0),
                    "last_used": str(dup[3]) if dup[3] is not None else None,
                }

        dataset_id = _ensure_dataset(conn, req)
        mapping_by_col = {m.source_column: m for m in req.mapping}
        measurement_refs_json = json.dumps(
            {m.source_column: m.model_dump() for m in req.mapping}
        )
        report = validate_rows(conn, req.columns, mapping_by_col, req.rows)
        stats = _commit_typed(
            conn,
            table,
            slots,
            extra_table,
            req.columns,
            mapping_by_col,
            req.rows,
            dataset_id,
            req.well_id,
            measurement_refs_json,
            row_flags=report.get("row_flags"),
        )
        _upsert_fingerprint(
            conn,
            s_hash,
            c_hash,
            req.dataset_type,
            req.columns,
            req.mapping,
            req.lab_vendor,
        )
        return {
            "dataset_id": dataset_id,
            "dataset_type": req.dataset_type,
            "table": table,
            "typed_rows": stats["typed_rows"],
            "sidecar_values": stats["sidecar_values"],
            "suspect_rows": int(report.get("suspect_rows") or 0),
            "fingerprint": {
                "structural_hash": s_hash,
                "content_hash": c_hash,
            },
        }

    try:
        return _db(fetch)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
