"""Capillary pressure file parser.

Handles Excel, CSV, TXT and PDF (text + OCR fallback) inputs and returns a
canonical preview structure. Detection of measurement type (MICP / porous plate /
centrifuge) is delegated to ``cp_detection``.
"""
from __future__ import annotations

import csv
import io
import os
import re
from typing import Any, Dict, List, Optional

try:
    import openpyxl  # type: ignore
except Exception:  # pragma: no cover
    openpyxl = None

try:
    import fitz  # type: ignore  (pymupdf)
except Exception:  # pragma: no cover
    fitz = None

from loaders.cp_detection import detect_measurement_type


def _is_number(tok: str) -> bool:
    tok = tok.strip()
    if tok == "-" or tok == "":
        return True
    try:
        float(tok)
        return True
    except (ValueError, TypeError):
        return False


def _clean_cell(v: Any) -> str:
    if v is None:
        return ""
    if isinstance(v, float):
        if v == int(v) and abs(v) < 1e12:
            return str(int(v))
        return repr(v)
    return str(v).strip()


class CapillaryParseResult:
    def __init__(self):
        self.file_type: str = ""
        self.measurement_type: Optional[str] = None
        self.confidence: float = 0.0
        self.samples: List[Dict[str, Any]] = []
        self.warnings: List[str] = []

    def to_dict(self) -> Dict[str, Any]:
        return {
            "file_type": self.file_type,
            "measurement_type": self.measurement_type,
            "confidence": self.confidence,
            "samples": self.samples,
            "warnings": self.warnings,
        }


def parse_capillary_file(full_path: str, preview_only: bool = False) -> Dict[str, Any]:
    ext = os.path.splitext(full_path)[1].lower()
    result = CapillaryParseResult()
    result.file_type = ext.lstrip(".")

    if ext in (".xlsx", ".xls"):
        _parse_xlsx(full_path, result, preview_only)
    elif ext == ".csv":
        _parse_csv(full_path, result, preview_only)
    elif ext == ".rpt":
        _parse_autopore_rpt(full_path, result, preview_only)
    elif ext in (".txt", ".dat"):
        _parse_txt(full_path, result, preview_only)
    elif ext == ".pdf":
        _parse_pdf(full_path, result, preview_only)
    else:
        result.warnings.append(f"Unsupported extension: {ext}")
        return result.to_dict()

    # Detect measurement type from aggregated headers/text
    headers: List[str] = []
    text_blob: List[str] = []
    # file-level text for detection (e.g. PDF may mention Mercury)
    try:
        if result.file_type == "pdf":
            text_blob.append(_extract_pdf_text(full_path)[:5000])
        else:
            with open(full_path, "r", encoding="utf-8-sig", errors="replace") as _f:
                text_blob.append(_f.read()[:5000])
    except Exception:
        pass
    for s in result.samples:
        headers.extend(s.get("raw_columns", []))
        for r in s.get("raw_rows", [])[:5]:
            text_blob.append(" ".join(str(x) for x in r))
        text_blob.append(s.get("sample_name", ""))
        text_blob.append(" ".join(str(v) for v in (s.get("metadata") or {}).values()))
    mtype, conf = detect_measurement_type(headers, " ".join(text_blob))
    if result.measurement_type is None:
        result.measurement_type = mtype
        result.confidence = conf
    # If detection disagrees with a per-sample hint, keep the stronger one
    if mtype and (result.measurement_type is None or conf > result.confidence):
        result.measurement_type = mtype
        result.confidence = conf

    return result.to_dict()


# ---------------------------------------------------------------------------
# CSV / TXT
# ---------------------------------------------------------------------------

def _sniff_delimiter(sample: str) -> str:
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|")
        return dialect.delimiter
    except Exception:
        # fallback: count
        counts = {d: sample.count(d) for d in (",", ";", "\t", "|")}
        return max(counts, key=counts.get) if max(counts.values()) > 0 else ","


def _parse_delimited_text(content: str, result: CapillaryParseResult, preview_only: bool) -> None:
    lines = content.splitlines()
    if not lines:
        result.warnings.append("Empty file")
        return
    delim = _sniff_delimiter("\n".join(lines[:10]))
    reader = csv.reader(io.StringIO(content), delimiter=delim)
    rows = [r for r in reader]
    rows = [r for r in rows if any(c.strip() for c in r)]
    if not rows:
        result.warnings.append("No data rows")
        return

    # find all table header rows (>=2 non-numeric, len>=3, next row numeric)
    header_indices = []
    for i, r in enumerate(rows):
        nonnum = sum(1 for c in r if c.strip() and not _is_number(c))
        next_numeric = False
        if i + 1 < len(rows):
            nr = rows[i + 1]
            next_numeric = any(_is_number(c) for c in nr)
        if nonnum >= 2 and len(r) >= 3 and next_numeric:
            header_indices.append(i)
    if not header_indices:
        header_indices = [0]

    first_hi = header_indices[0]
    leading_meta = {}
    for r in rows[:first_hi]:
        if len(r) >= 2 and not _is_number(r[0]) and r[0].strip():
            leading_meta[r[0].strip()] = r[1].strip() if len(r) > 1 else ""

    tables = []
    for ti, hi in enumerate(header_indices):
        end_i = header_indices[ti + 1] if ti + 1 < len(header_indices) else len(rows)
        header = [c.strip() for c in rows[hi]]
        while header and header[-1] == "":
            header.pop()
        data_rows = []
        for r in rows[hi + 1:end_i]:
            cells = [c.strip() for c in r]
            while len(cells) < len(header):
                cells.append("")
            cells = cells[:len(header)]
            if any(c.strip() for c in cells):
                data_rows.append(cells)
        tables.append({"header": header, "rows": data_rows})

    # choose primary table: one with both pressure-like and saturation-like column
    primary = None
    for t in tables:
        cols_l = [c.lower() for c in t["header"]]
        has_pc = any("pressure" in c or "pc" in c for c in cols_l)
        has_sw = any("sat" in c or "sw" in c for c in cols_l)
        if has_pc and has_sw:
            primary = t
            break
    if primary is None:
        primary = max(tables, key=lambda t: len(t["rows"])) if tables else tables[0]

    header = primary["header"]
    data_rows = primary["rows"]

    # sample name from metadata
    sample_name = None
    for k, v in leading_meta.items():
        if k.lower() in ("sample id", "sample", "sample name", "sample number", "sample no", "sample no."):
            sample_name = v
            break
    if sample_name is None:
        sample_name = _guess_sample_name(header, data_rows, None)

    md = _extract_metadata(header, data_rows)
    md.update(leading_meta)
    # store all tables in metadata for reference
    if len(tables) > 1:
        md["_tables"] = [{"header": t["header"], "row_count": len(t["rows"])} for t in tables]
        md["_primary_table"] = primary["header"]

    _pc, _sw = detect_pc_sw_cols(header)
    sample = {
        "sample_name": sample_name or "sample",
        "depth_m": _extract_depth(header, data_rows) or _depth_from_meta(leading_meta),
        "raw_columns": header,
        "raw_rows": data_rows if not preview_only else data_rows[:50],
        "metadata": md,
        "curve_points": _extract_curve_points(header, data_rows),
        "pc_col": _pc,
        "sw_col": _sw,
        "row_count": len(data_rows),
    }
    result.samples.append(sample)


def _parse_csv(full_path, result, preview_only):
    with open(full_path, "r", encoding="utf-8-sig", errors="replace") as f:
        content = f.read()
    _parse_delimited_text(content, result, preview_only)


def _parse_autopore_rpt(full_path, result, preview_only):
    with open(full_path, "r", encoding="utf-8-sig", errors="replace") as f:
        lines = [ln.strip() for ln in f.read().splitlines()]
    # remove trailing empty
    # Format: status, name, weight, blank, adv angle, rec angle, ST, density, blank, then pairs
    idx = 0
    status = lines[idx] if idx < len(lines) else ""
    idx += 1
    name = lines[idx].strip().strip('\"') if idx < len(lines) else "sample"
    idx += 1
    weight = lines[idx] if idx < len(lines) else ""
    idx += 1
    # skip blank
    while idx < len(lines) and lines[idx] == "":
        idx += 1
    adv = lines[idx] if idx < len(lines) else ""
    idx += 1
    rec = lines[idx] if idx < len(lines) else ""
    idx += 1
    st = lines[idx] if idx < len(lines) else ""
    idx += 1
    dens = lines[idx] if idx < len(lines) else ""
    idx += 1
    while idx < len(lines) and lines[idx] == "":
        idx += 1
    pairs = []
    for ln in lines[idx:]:
        if not ln:
            continue
        toks = ln.split()
        if len(toks) >= 2 and _is_number(toks[0]) and _is_number(toks[1]):
            pairs.append(toks[:2])
    header = ["Pressure (psia)", "Intrusion Volume (mL)"]
    meta = {
        "sample_status": status,
        "sample_weight_g": weight,
        "hg_advancing_contact_angle_deg": adv,
        "hg_receding_contact_angle_deg": rec,
        "hg_surface_tension_dyn_cm": st,
        "hg_density_g_ml": dens,
    }
    _pc, _sw = detect_pc_sw_cols(header)
    sample = {
        "sample_name": name,
        "depth_m": None,
        "raw_columns": header,
        "raw_rows": pairs if not preview_only else pairs[:50],
        "metadata": meta,
        "curve_points": [{"pressure_psia": float(p[0]), "intrusion_volume_ml": float(p[1])} for p in pairs],
        "pc_col": _pc,
        "sw_col": _sw,
        "row_count": len(pairs),
    }
    result.samples.append(sample)


def _parse_txt(full_path, result, preview_only):
    with open(full_path, "r", encoding="utf-8-sig", errors="replace") as f:
        content = f.read()
    # Try delimited first; if it looks like key;value metadata, still treat as delimited
    _parse_delimited_text(content, result, preview_only)


# ---------------------------------------------------------------------------
# XLSX
# ---------------------------------------------------------------------------

def _parse_xlsx(full_path, result, preview_only):
    if openpyxl is None:
        result.warnings.append("openpyxl not available")
        return
    wb = openpyxl.load_workbook(full_path, data_only=True)
    for ws in wb.worksheets:
        rows = list(ws.iter_rows(values_only=True))
        # find header row
        header_idx = None
        for i, r in enumerate(rows[:40]):
            cells = [_clean_cell(c) for c in r]
            nonnum = sum(1 for c in cells if c and not _is_number(c))
            next_numeric = False
            if i + 1 < len(rows):
                ncells = [_clean_cell(c) for c in rows[i+1]]
                next_numeric = any(_is_number(c) for c in ncells)
            if nonnum >= 2 and next_numeric:
                header_idx = i
                break
        if header_idx is None:
            # no tabular data; skip
            continue
        header = [_clean_cell(c) for c in rows[header_idx]]
        # trim trailing empties
        while header and header[-1] == "":
            header.pop()
        data_rows = []
        for r in rows[header_idx + 1:]:
            cells = [_clean_cell(c) for c in r][:len(header)]
            if any(c.strip() for c in cells):
                data_rows.append(cells)
        if not data_rows:
            continue
        # group by sample column if present
        sample_col = None
        for j, h in enumerate(header):
            hl = h.lower()
            if hl in ("sample", "sample name", "sample id", "sample no", "sample no.", "sample number"):
                sample_col = j
                break
            if "sample" in hl and ("id" in hl or "name" in hl or "no" in hl):
                sample_col = j
                break
        groups: Dict[str, List[List[str]]] = {}
        if sample_col is not None:
            for r in data_rows:
                key = r[sample_col].strip() if sample_col < len(r) and r[sample_col].strip() else ws.title
                groups.setdefault(key, []).append(r)
        else:
            groups[ws.title] = data_rows

        # metadata living above the table header (Well:, Depth (ft), Sample ID, ...)
        leading_kv = _extract_leading_kv(rows[:header_idx])
        leading_sample_name = None
        for k, v in leading_kv.items():
            if k.lower() in ("sample id", "sample", "sample name", "sample number", "sample no", "sample no."):
                leading_sample_name = v
                break

        for key, grows in groups.items():
            name = key if key not in ("", None) else ws.title
            if name == ws.title and leading_sample_name:
                name = leading_sample_name
            _pc, _sw = detect_pc_sw_cols(header)
            md = _extract_metadata(header, grows)
            md.update(leading_kv)
            sample = {
                "sample_name": name,
                "depth_m": _extract_depth(header, grows) or _depth_from_meta(leading_kv),
                "raw_columns": header,
                "raw_rows": grows if not preview_only else grows[:50],
                "metadata": md,
                "curve_points": _extract_curve_points(header, grows),
                "pc_col": _pc,
                "sw_col": _sw,
                "row_count": len(grows),
                "sheet": ws.title,
            }
            result.samples.append(sample)


# ---------------------------------------------------------------------------
# PDF
# ---------------------------------------------------------------------------

def _extract_pdf_text(full_path: str) -> str:
    if fitz is None:
        return ""
    try:
        d = fitz.open(full_path)
    except Exception:
        return ""
    text = ""
    for p in d:
        text += p.get_text() + "\n"
    d.close()
    return text


def _ocr_pdf(full_path: str) -> str:
    # Reuse existing OCR service if available
    try:
        from services.ocr import ocr_pdf as _ocr  # type: ignore
    except Exception:
        try:
            from services.ocr import ocr_file as _ocr  # type: ignore
        except Exception:
            _ocr = None
    if _ocr is not None:
        try:
            return _ocr(full_path) or ""
        except Exception:
            pass
    # Fallback: render pages and run rapidocr directly
    if fitz is None:
        return ""
    try:
        import numpy as np
        from rapidocr import RapidOCR
        engine = RapidOCR()
    except Exception:
        return ""
    out = []
    try:
        d = fitz.open(full_path)
        for p in d:
            pix = p.get_pixmap(dpi=200)
            img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
            if pix.n == 4:
                img = img[:, :, :3]
            res = engine(img)
            txts = getattr(res, "txts", None) or []
            out.append(" ".join(str(t) for t in txts))
        d.close()
    except Exception:
        return ""
    return "\n".join(out)


def _parse_pdf(full_path, result, preview_only):
    if fitz is None:
        result.warnings.append("pymupdf not available")
        return
    try:
        d = fitz.open(full_path)
    except Exception as exc:
        result.warnings.append(f"Could not open PDF: {exc}")
        return
    pages_text = [pg.get_text() for pg in d]
    d.close()
    full_text = "\n".join(pages_text)
    if len(full_text.strip()) < 200:
        full_text = _ocr_pdf(full_path)
        if full_text.strip():
            result.warnings.append("PDF had little text; OCR fallback used.")
        pages_text = [full_text]
    if not full_text.strip():
        result.warnings.append("No text extracted from PDF")
        return
    samples_found = 0
    grouped: dict = {}
    for pt in pages_text:
        if "Sample Identification" not in pt:
            continue
        if "Injection Pressure" not in pt and "Pore Throat" not in pt:
            continue
        toks = [ln.strip() for ln in pt.splitlines() if ln.strip()]
        num_count = sum(1 for t in toks if _is_number(t))
        if num_count < 400:
            continue
        sample = _parse_corelab_sample_block(pt, preview_only)
        if sample is None or sample.get("row_count", 0) == 0:
            continue
        name = sample["sample_name"]
        grouped.setdefault(name, []).append(sample)
    for name, samples in grouped.items():
        # merge rows across pages, dedup by first column value (pressure)
        merged_rows = []
        seen_p = set()
        meta = samples[0].get("metadata", {})
        depth = samples[0].get("depth_m")
        for s in samples:
            for r in s.get("raw_rows", []):
                key = r[0] if r else ""
                if key in seen_p:
                    continue
                seen_p.add(key)
                merged_rows.append(r)
        # sort by first column numeric
        try:
            merged_rows.sort(key=lambda r: float(r[0]))
        except Exception:
            pass
        curve_points = _extract_curve_points_from_corelab(merged_rows)
        merged_cols = samples[0].get("raw_columns", [])
        mpc, msw = detect_pc_sw_cols(merged_cols)
        sample = {
            "sample_name": name,
            "depth_m": depth,
            "raw_columns": samples[0].get("raw_columns", []),
            "raw_rows": merged_rows if not preview_only else merged_rows[:50],
            "metadata": meta,
            "curve_points": curve_points,
            "pc_col": mpc,
            "sw_col": msw,
            "row_count": len(merged_rows),
        }
        result.samples.append(sample)
        samples_found += 1
    if samples_found == 0:
        lines = full_text.splitlines()
        rows = [[ln] for ln in lines if ln.strip()]
        result.samples.append({
            "sample_name": _guess_sample_name([], [], full_path),
            "depth_m": None,
            "raw_columns": ["text"],
            "raw_rows": rows if not preview_only else rows[:100],
            "metadata": {},
            "curve_points": [],
            "row_count": len(rows),
        })


def _parse_corelab_sample_block(blk: str, preview_only: bool) -> Optional[Dict[str, Any]]:
    # blk may be a full page; locate "Sample Identification" marker
    lines = [ln.strip() for ln in blk.splitlines() if ln.strip()]
    # find marker
    start = 0
    for i, ln in enumerate(lines):
        if "Sample Identification" in ln:
            start = i + 1
            break
    lines = lines[start:]
    name = lines[0] if lines else "sample"
    meta: Dict[str, Any] = {}
    # key: value pairs
    i = 0
    # collect metadata until we hit numeric table
    meta_lines = []
    data_tokens: List[str] = []
    # longest contiguous run of numeric/'-' tokens = data table
    best_start = 0
    best_len = 0
    cur_start = None
    cur_len = 0
    for idx, ln in enumerate(lines):
        s = ln.strip()
        if s == "":
            # treat blank as separator
            if cur_len > best_len:
                best_len = cur_len
                best_start = cur_start if cur_start is not None else idx
            cur_start = None
            cur_len = 0
            continue
        if _is_number(s) or s == "-":
            if cur_start is None:
                cur_start = idx
            cur_len += 1
        else:
            if cur_len > best_len:
                best_len = cur_len
                best_start = cur_start if cur_start is not None else idx
            cur_start = None
            cur_len = 0
    if cur_len > best_len:
        best_len = cur_len
        best_start = cur_start if cur_start is not None else len(lines)
    data_tokens = [ln.strip() for ln in lines[best_start:best_start + best_len] if ln.strip() != ""]
    # remove any empty
    data_tokens = [t for t in data_tokens if t != ""]
    data_start = best_start
    for idx in range(0, data_start):
        ln = lines[idx].strip()
        if not ln or ":" not in ln or not re.match(r"^[A-Za-z]", ln):
            continue
        if re.match(r"^.+:\s*.+", ln):
            meta_lines.append(ln)
        else:
            if idx + 1 < data_start:
                meta_lines.append(ln + " " + lines[idx + 1].strip())

    # parse metadata
    for ln in meta_lines:
        m = re.match(r"^(.+?)\s*:\s*(.+)$", ln)
        if m:
            key = m.group(1).strip()
            val = m.group(2).strip()
            meta[key] = val
    depth = None
    for k, v in meta.items():
        if "depth" in k.lower():
            try:
                depth = float(v)
            except Exception:
                pass
    # group tokens into rows of 11 (CoreLab MICP) if possible; else leave as single col
    raw_rows: List[List[str]] = []
    ncols = 11
    if len(data_tokens) >= ncols and len(data_tokens) % ncols == 0:
        for i in range(0, len(data_tokens), ncols):
            raw_rows.append(data_tokens[i:i + ncols])
    elif len(data_tokens) > 0:
        # single column fallback
        raw_rows = [[t] for t in data_tokens]
    if preview_only:
        raw_rows = raw_rows[:50]
    # curve points: try to map pressure/sw if columns known
    curve_points = _extract_curve_points_from_corelab(raw_rows)
    if raw_rows and len(raw_rows[0]) == ncols:
        raw_columns = [
            "Injection Pressure (psia)",
            "Equiv. Norm. Inj. Satn (frac)",
            "Normalized Water Satn (frac)",
            "Equiv. Water Satn (frac)",
            "Height Above FWL (m)",
            "Pore Throat Radius (um)",
            "Pore Size Dist 1",
            "Pore Size Dist 2",
            "Pore Size Dist 3",
            "J-Function (Lab)",
            "J-Function (Res)",
        ]
    else:
        raw_columns = ["value"]
    pc_col, sw_col = detect_pc_sw_cols(raw_columns)
    sample = {
        "sample_name": name,
        "depth_m": depth,
        "raw_columns": raw_columns,
        "raw_rows": raw_rows,
        "metadata": meta,
        "curve_points": curve_points,
        "pc_col": pc_col,
        "sw_col": sw_col,
        "row_count": len(raw_rows),
    }
    return sample


def _extract_curve_points_from_corelab(raw_rows: List[List[str]]) -> List[Dict[str, Any]]:
    # CoreLab MICP: col0 = pressure (psia), col2 = normalized water satn (frac)
    pts = []
    for r in raw_rows:
        if len(r) < 3:
            continue
        try:
            pc = float(r[0])
            sw = float(r[2])
            pts.append({"pc_psia": pc, "sw_frac": sw})
        except (ValueError, TypeError):
            continue
    return pts


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _guess_sample_name(header, rows, full_path=None) -> str:
    # try sample column
    for j, h in enumerate(header):
        if "sample" in h.lower():
            for r in rows:
                if j < len(r) and r[j].strip():
                    return r[j].strip()
    if full_path:
        return os.path.splitext(os.path.basename(full_path))[0]
    return "sample"


def _depth_from_meta(meta: dict) -> Optional[float]:
    for k, v in (meta or {}).items():
        kl = k.lower()
        if "depth" not in kl:
            continue
        m = re.search(r"[-+]?\d*\.?\d+", str(v))
        if not m:
            continue
        val = float(m.group())
        if "(ft)" in kl or "feet" in kl or " ft" in f" {str(v).lower()}":
            val = val * 0.3048
        return round(val, 3)
    return None


def _extract_depth(header, rows) -> Optional[float]:
    for j, h in enumerate(header):
        hl = h.lower()
        if "depth" in hl:
            is_ft = "(ft)" in hl or "feet" in hl
            for r in rows:
                if j < len(r):
                    try:
                        val = float(r[j])
                    except (ValueError, TypeError):
                        continue
                    if is_ft:
                        val = val * 0.3048
                    return round(val, 3)
    return None


def _extract_metadata(header, rows) -> Dict[str, Any]:
    meta = {}
    # key/value style: only when the leading column holds text labels
    # (a 2-column measurement table's rows must not become metadata)
    if len(header) == 2 and header[0] and not _is_number(header[0]):
        for r in rows:
            if len(r) >= 2 and r[0].strip() and not _is_number(r[0]):
                meta[r[0].strip()] = r[1].strip()
    return meta


def _extract_leading_kv(rows) -> Dict[str, str]:
    """Metadata from rows above a table header (Excel sheets).

    Accepts either 'Label: value' inside a single cell or a label cell followed
    by a numeric cell. Title rows and merged header junk are ignored, and data
    values never become metadata.
    """
    kv: Dict[str, str] = {}
    for r in rows:
        cells = [_clean_cell(c) for c in r]
        cells = [c for c in cells if c]
        if not cells:
            continue
        if len(cells) >= 2 and not _is_number(cells[0]) and _is_number(cells[1]):
            kv[cells[0].rstrip(":").strip()] = cells[1].strip()
        elif ":" in cells[0] and not _is_number(cells[0]):
            key, _, val = cells[0].partition(":")
            if key.strip() and val.strip():
                kv[key.strip()] = val.strip()
    return kv


def detect_pc_sw_cols(header) -> tuple:
    pc_idx = None
    sw_idx = None
    for j, h in enumerate(header):
        hl = h.lower()
        if pc_idx is None and ("pressure" in hl or "pc" in hl):
            pc_idx = j
        if sw_idx is None and ("sat" in hl or "sw" in hl):
            sw_idx = j
    return (pc_idx if pc_idx is not None else -1, sw_idx if sw_idx is not None else -1)


def _extract_curve_points(header, rows) -> List[Dict[str, Any]]:
    pc_idx, sw_idx = detect_pc_sw_cols(header)
    if pc_idx < 0 or sw_idx < 0:
        return []
    pts = []
    for r in rows:
        if pc_idx >= len(r) or sw_idx >= len(r):
            continue
        try:
            pc = float(r[pc_idx])
            sw = float(r[sw_idx])
            pts.append({"pc": pc, "sw": sw})
        except (ValueError, TypeError):
            continue
    return pts