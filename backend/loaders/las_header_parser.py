"""Parse LAS header sections (VERSION, WELL, CURVE)."""
from typing import Dict, Any, List, Tuple
from loaders.las_header_utils import parse_header_line


def parse_version_section(section: str) -> Tuple[str, bool]:
    """Parse ~V section into (version, wrap)."""
    version = "2.0"
    wrap = False
    for line in section.splitlines():
        item = parse_header_line(line)
        if item:
            mnem, unit, val, desc = item
            if mnem == 'VERS':
                version = val
            if mnem == 'WRAP':
                wrap = 'YES' in val.upper()
    return version, wrap


def _coerce_depth(value: Any) -> Any:
    """Numeric STRT/STOP/STEP/NULL or None — never a string.

    Real-world headers occasionally read like ``STRT.M 999.25+ :``; callers
    aggregate these with min()/max(), so an unparseable value must degrade
    to None (excluded from the span), not poison the comparison.
    """
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def parse_well_section(section: str) -> Dict[str, Any]:
    """Parse ~W section into metadata dict."""
    metadata = {}
    for line in section.splitlines():
        item = parse_header_line(line)
        if item:
            mnem, unit, val, desc = item
            if mnem in ['STRT', 'STOP', 'STEP', 'NULL']:
                coerced = _coerce_depth(val)
                if coerced is not None:
                    metadata[mnem] = coerced
            else:
                metadata[mnem] = val
            if unit:
                metadata[f"{mnem}_UNIT"] = unit
    return metadata


def parse_curve_section(section: str, alias_map: Dict[str, Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Parse ~C section into curve definitions.

    Fallback ladder: aliases table → measurement_resolver (PWLS bridge +
    learned lab aliases). The resolver is only invoked for mnemonics the
    legacy alias map couldn't handle, so the hot path for well-known
    mnemonics stays untouched.
    """
    curves = []
    resolver = None
    for line in section.splitlines():
        item = parse_header_line(line)
        if item:
            mnem_orig, unit, api, desc = item
            standard = alias_map.get(
                mnem_orig.upper() if mnem_orig else "",
                {"mnemonic": mnem_orig, "id": None, "class": None, "measurement": None},
            )
            measurement = standard.get("measurement")
            measurement_source = "inferred" if measurement else None

            if not measurement and mnem_orig:
                # Layer 2 fallback — only imported lazily to avoid a
                # circular dep with the services layer at module load.
                if resolver is None:
                    try:
                        from services.measurement_resolver import resolve_column
                        from database.connection import get_db as _db
                        resolver = (resolve_column, _db.get_connection())
                    except Exception:
                        resolver = (None, None)
                fn, conn = resolver
                if fn and conn is not None:
                    try:
                        hit = fn(conn, mnem_orig, dataset_type="las")
                        if hit and hit.get("measurement"):
                            measurement = hit["measurement"]
                            via = hit.get("resolved_via", "resolver")
                            measurement_source = (
                                "pwls" if via == "pwls_bridge" else "learned"
                                if str(via).startswith("exact:learned") or str(via).startswith("norm:learned")
                                else "inferred"
                            )
                    except Exception:
                        pass

            curves.append({
                "mnemonic_original": mnem_orig,
                "mnemonic_standard": standard["mnemonic"],
                "pwls_property_id": standard["id"],
                "pwls_tool_class": standard["class"],
                "measurement": measurement,
                "measurement_source": measurement_source,
                "unit_original": unit,
                "description": desc,
            })
    return curves
