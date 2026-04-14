from __future__ import annotations

from typing import Any, Dict, List, Optional


def build_curve(row, dataset_id: str, dataset_name: str) -> Dict[str, Any]:
    return {
        "curve_id": row[0], "well_id": row[1], "curve_name": row[2],
        "point_count": row[3], "standard_mnemonic": row[4],
        "quantity_type": row[5], "dataset_id": dataset_id, "dataset_name": dataset_name,
    }


def curve_match(row, query: Dict[str, Any]) -> bool:
    mnemonics = {item.upper() for item in query.get("mnemonics") or []}
    measures = {item.lower() for item in (query.get("measurement_in") or query.get("quantity_type_in") or [])}
    return (not mnemonics or row[4].upper() in mnemonics) and (not measures or row[5].lower() in measures)


def pick_match(options: Optional[List[str]], value: Optional[str]) -> bool:
    return not options or value in options


def text_match(value: Optional[str], query: Optional[str]) -> bool:
    return not query or query.lower() in (value or "").lower()
