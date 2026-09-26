"""Bounded table probes for CSV, XLSX, Parquet, and ASC inventory assets."""
from __future__ import annotations

import csv
import io
import json
import re
from pathlib import Path
from typing import Any

from services.archive_intake.scan import resolve_root

MAX_SAMPLE_ROWS = 20
MAX_SAMPLE_BYTES = 256 * 1024


def _path(root: str, relative_path: str) -> Path:
    base = resolve_root(root)
    path = (base / relative_path).resolve()
    if not path.is_relative_to(base) or not path.is_file():
        raise ValueError("Table asset must be a file inside the selected archive root.")
    return path


def _norm(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", (value or "").lower())


def _column_type(values: list[str]) -> str:
    non_empty = [value.strip() for value in values if value and value.strip()]
    if not non_empty:
        return "empty"
    numeric = 0
    for value in non_empty:
        try:
            float(value.replace(",", ""))
            numeric += 1
        except ValueError:
            pass
    if numeric == len(non_empty):
        return "number"
    if all(re.fullmatch(r"\d{4}-\d{2}-\d{2}(?:[ T].*)?", value) for value in non_empty):
        return "date"
    return "text"


def _columns(names: list[str], rows: list[list[str]]) -> list[dict[str, Any]]:
    result = []
    for index, name in enumerate(names):
        values = [row[index] if index < len(row) else "" for row in rows]
        result.append({"name": name, "type": _column_type(values),
                       "sample": values[:3], "empty_sample": not any(values)})
    return result


def _key_columns(columns: list[dict[str, Any]]) -> list[str]:
    terms = ("well", "depth", "md", "tvd", "time", "date", "pressure", "temperature",
             "formation", "top", "sample", "api")
    return [column["name"] for column in columns
            if any(term in _norm(column["name"]) for term in terms)]


def _classify(columns: list[dict[str, Any]], path: Path) -> str:
    haystack = " ".join([str(path), *(column["name"] for column in columns)]).lower()
    if any(term in haystack for term in ("pressure", "hpt", "drawdown")):
        return "pressure"
    if any(term in haystack for term in ("formation top", "formation_tops", "tops", "zonation")):
        return "formation_tops"
    if "core" in haystack:
        return "core"
    if "mudlog" in haystack or "drilling" in haystack:
        return "mudlog"
    if any(term in haystack for term in ("cpi", "computed", "interpretation")):
        return "interpreted"
    if "production" in haystack or "prod" in haystack:
        return "production"
    return "tabular"


def _probe_csv(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8-sig", errors="replace", newline="") as handle:
        sample_text = handle.read(MAX_SAMPLE_BYTES)
        handle.seek(0)
        reader = csv.reader(handle)
        rows = []
        for _ in range(MAX_SAMPLE_ROWS + 1):
            try:
                rows.append(next(reader))
            except StopIteration:
                break
    names = rows.pop(0) if rows else []
    columns = _columns(names, rows)
    return {"table_name": path.stem, "columns": columns,
            "row_estimate": max(0, path.stat().st_size // max(1, len(sample_text.encode()) // max(1, len(rows)))) if rows else None,
            "key_columns": _key_columns(columns), "sample_rows": rows}


def _probe_xlsx(path: Path) -> dict[str, Any]:
    try:
        from openpyxl import load_workbook
    except ImportError as exc:
        raise RuntimeError("XLSX probe requires openpyxl") from exc
    workbook = load_workbook(path, read_only=True, data_only=True)
    tables = []
    try:
        for sheet in workbook.worksheets:
            rows = []
            for row in sheet.iter_rows(values_only=True):
                rows.append(["" if value is None else str(value) for value in row])
                if len(rows) > MAX_SAMPLE_ROWS:
                    break
            names = rows.pop(0) if rows else []
            columns = _columns(names, rows)
            tables.append({"table_name": sheet.title, "columns": columns,
                           "row_estimate": max(0, (sheet.max_row or 1) - 1),
                           "key_columns": _key_columns(columns), "sample_rows": rows})
    finally:
        workbook.close()
    return {"tables": tables}


def _probe_parquet(path: Path) -> dict[str, Any]:
    try:
        import pyarrow.parquet as parquet
    except ImportError as exc:
        raise RuntimeError("Parquet probe requires pyarrow") from exc
    parquet_file = parquet.ParquetFile(path)
    names = parquet_file.schema_arrow.names
    columns = [{"name": str(name), "type": str(parquet_file.schema_arrow.field(name).type),
                "sample": [], "empty_sample": False} for name in names]
    return {"table_name": path.stem, "columns": columns,
            "row_estimate": parquet_file.metadata.num_rows,
            "key_columns": _key_columns(columns), "sample_rows": []}


def _probe_parquet(path: Path) -> dict[str, Any]:
    try:
        import pyarrow.parquet as parquet
    except ImportError as exc:
        raise RuntimeError("Parquet probe requires pyarrow") from exc
    parquet_file = parquet.ParquetFile(path)
    names = parquet_file.schema_arrow.names
    columns = [{"name": str(name), "type": str(parquet_file.schema_arrow.field(name).type),
                "sample": [], "empty_sample": False} for name in names]
    return {"table_name": path.stem, "columns": columns,
            "row_estimate": parquet_file.metadata.num_rows,
            "key_columns": _key_columns(columns), "sample_rows": []}


_CURVE_TABLE_HEADER = re.compile(r"curve\s*name", re.I)
_WELL_LINE = re.compile(r"^\s*WELL\s*[:=]\s*(\S.{0,60}?)\s*$", re.I | re.M)
_FILE_REF = re.compile(r"\b[\w][\w.~/-]*\.(?:TIF|TIFF|LIR|LAS|DLIS|LIS|DAT|TAR)\b", re.I)


def _split_asc_row(line: str) -> list[str]:
    if "\t" in line:
        return [cell.strip() for cell in line.split("\t")]
    return [cell.strip() for cell in re.split(r" {2,}|\t", line)]


def _probe_asc(path: Path) -> dict[str, Any]:
    """Probe an .ASC text asset.

    Two flavors exist in the wild: report-style files carrying a
    ``Curve Name / description / Unit`` definition table (e.g. formation
    pressure reports — the columns become resolvable semantics with their
    descriptions and units), and listing-style files (optical-scan catalogs)
    that name a well and reference data files. Header-only: no bulk data.
    """
    text = path.read_text(encoding="utf-8-sig", errors="replace")
    lines = text.splitlines()
    header_idx: int | None = None
    for i, line in enumerate(lines):
        cells = _split_asc_row(line)
        if len(cells) >= 2 and _CURVE_TABLE_HEADER.search(cells[0]):
            header_idx = i
            break
    tables: list[dict[str, Any]] = []
    if header_idx is not None:
        columns: list[dict[str, Any]] = []
        sample_rows: list[list[str]] = []
        for line in lines[header_idx + 1:]:
            if not line.strip():
                break
            cells = [c for c in _split_asc_row(line) if c != ""]
            if len(cells) < 2 or set(line.strip()) <= set("-–—"):
                continue
            name = re.sub(r"\s+", " ", cells[0]).strip()
            if not name or len(name) > 64:
                continue
            description = re.sub(r"\s+", " ", cells[1]).strip() or None
            unit = re.sub(r"\s+", " ", cells[2]).strip() if len(cells) > 2 else None
            if unit and unit.lower() in {"none", "-", "–", "—", "n/a"}:
                unit = None
            columns.append({"name": name, "type": "number",
                            "sample": [], "empty_sample": True,
                            "description": description, "unit": unit})
            sample_rows.append([name, description or "", unit or ""])
            if len(columns) >= 200:
                break
        if columns:
            tables.append({"table_name": f"{path.stem}_curves", "columns": columns,
                           "row_estimate": None, "key_columns": _key_columns(columns),
                           "sample_rows": sample_rows})
    well_match = _WELL_LINE.search(text)
    well = well_match.group(1).strip().rstrip(".,;") if well_match else None
    references = sorted({m.upper() for m in _FILE_REF.findall(text)})
    return {"tables": tables, "status": "probed" if tables or well else "empty",
            "well": well, "references": references,
            "curve_table": bool(tables)}


def probe_table(root: str, relative_path: str) -> dict[str, Any]:
    path = _path(root, relative_path)
    suffix = path.suffix.lower()
    if suffix == ".csv":
        result = _probe_csv(path)
    elif suffix == ".xlsx":
        result = _probe_xlsx(path)
    elif suffix == ".parquet":
        result = _probe_parquet(path)
    elif suffix == ".asc":
        result = _probe_asc(path)
    else:
        raise ValueError("Table probe supports CSV, XLSX, Parquet, and ASC only.")
    tables = result.pop("tables", [result])
    for table in tables:
        table["classification"] = _classify(table["columns"], path)
    out = {"path": relative_path, "format": suffix.lstrip("."), "tables": tables,
           "probe_json": json.dumps(tables, ensure_ascii=False)}
    for key in ("status", "well", "references", "curve_table"):
        if key in result:
            out[key] = result[key]
    return out
